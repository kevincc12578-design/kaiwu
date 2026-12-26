#include "contracts/v37.hpp"
#include "contracts/v37_internal.hpp"

#include <algorithm>
#include <set>
#include <unordered_map>
#include <unordered_set>

namespace kaiwu::contracts::v37 {

using namespace detail;

namespace {

constexpr uint64_t kMaxSafeInt = 9'007'199'254'740'991ULL;

uint32_t next_utf8_cp(std::string_view s, size_t& pos) {
    unsigned char b0 = static_cast<unsigned char>(s[pos]);
    if (b0 < 0x80) {
        ++pos;
        return b0;
    }
    auto cont = [&](size_t off) -> int {
        unsigned char b = static_cast<unsigned char>(s[pos + off]);
        return ((b & 0xC0) == 0x80) ? (b & 0x3F) : -1;
    };
    if ((b0 & 0xE0) == 0xC0 && pos + 1 < s.size()) {
        int c1 = cont(1);
        if (c1 < 0) { ++pos; return 0xFFFFFFFFu; }
        pos += 2;
        return ((b0 & 0x1Fu) << 6) | static_cast<uint32_t>(c1);
    }
    if ((b0 & 0xF0) == 0xE0 && pos + 2 < s.size()) {
        int c1 = cont(1), c2 = cont(2);
        if (c1 < 0 || c2 < 0) { ++pos; return 0xFFFFFFFFu; }
        pos += 3;
        return ((b0 & 0x0Fu) << 12) | (static_cast<uint32_t>(c1) << 6) | static_cast<uint32_t>(c2);
    }
    if ((b0 & 0xF8) == 0xF0 && pos + 3 < s.size()) {
        int c1 = cont(1), c2 = cont(2), c3 = cont(3);
        if (c1 < 0 || c2 < 0 || c3 < 0) { ++pos; return 0xFFFFFFFFu; }
        pos += 4;
        return ((b0 & 0x07u) << 18) | (static_cast<uint32_t>(c1) << 12)
             | (static_cast<uint32_t>(c2) << 6) | static_cast<uint32_t>(c3);
    }
    ++pos;
    return 0xFFFFFFFFu;
}

bool is_unicode_whitespace(uint32_t cp) noexcept {
    return (cp >= 0x0009 && cp <= 0x000D) || cp == 0x0020 || cp == 0x0085 || cp == 0x00A0
        || cp == 0x1680 || (cp >= 0x2000 && cp <= 0x200A) || cp == 0x2028 || cp == 0x2029
        || cp == 0x202F || cp == 0x205F || cp == 0x3000;
}

bool is_unicode_control(uint32_t cp) noexcept {
    return (cp <= 0x001F) || (cp >= 0x007F && cp <= 0x009F);
}

bool is_valid_rfc3339_utc(std::string_view s) noexcept {
    if (s.size() < 20) return false;
    auto parse_n = [&](size_t i, size_t n) -> int {
        int acc = 0;
        for (size_t k = 0; k < n; ++k) {
            char c = s[i + k];
            if (c < '0' || c > '9') return -1;
            acc = acc * 10 + (c - '0');
        }
        return acc;
    };
    if (s[4] != '-' || s[7] != '-' || s[10] != 'T' || s[13] != ':' || s[16] != ':') {
        return false;
    }
    int year = parse_n(0, 4), month = parse_n(5, 2), day = parse_n(8, 2);
    int hour = parse_n(11, 2), minute = parse_n(14, 2), second = parse_n(17, 2);
    if (year < 0 || month < 1 || month > 12 || day < 1
        || hour < 0 || hour > 23 || minute < 0 || minute > 59 || second < 0 || second > 59) {
        return false;
    }
    static constexpr int kDays[12] = {31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31};
    bool leap = (year % 4 == 0 && year % 100 != 0) || (year % 400 == 0);
    if (day > kDays[month - 1] + (month == 2 && leap ? 1 : 0)) return false;

    size_t pos = 19;
    if (pos < s.size() && s[pos] == '.') {
        ++pos;
        size_t frac_start = pos;
        while (pos < s.size() && s[pos] >= '0' && s[pos] <= '9') ++pos;
        if (pos == frac_start) return false;
    }
    std::string_view tz = s.substr(pos);
    return tz == "Z" || tz == "+00:00";
}

std::string_view instant(const Time& t) noexcept {
    std::string_view utc = t.value;
    if (!utc.empty() && utc.back() == 'Z') {
        utc.remove_suffix(1);
    } else if (utc.size() >= 6 && utc.substr(utc.size() - 6) == "+00:00") {
        utc.remove_suffix(6);
    }
    if (utc.find('.') != std::string_view::npos) {
        while (!utc.empty() && utc.back() == '0') utc.remove_suffix(1);
        if (!utc.empty() && utc.back() == '.') utc.remove_suffix(1);
    }
    return utc;
}

template <typename T>
Result<void> knowledge_grant(const Scope& s, Purpose purpose, const T& v) {
    std::string key = hash_canonical_value(Json::array({Json(s.project_id), to_json(v)}));
    return require(s.authorize && s.authorize(purpose, key), "DENIED");
}

Result<void> scope_grant_all(const Scope& s, Purpose p, const std::vector<Id>& ids) {
    for (const auto& id : ids) {
        if (auto r = scope_grant(s, p, id); !r.is_ok()) return r;
    }
    return Result<void>::ok();
}

Result<std::unordered_set<std::string_view>> eu_tree(const EUContractGraph* eu, const Id& root) {
    if (!eu) return Result<std::unordered_set<std::string_view>>::err("INVALID_EU");
    std::unordered_map<std::string_view, const EUContractNode*> nodes;
    nodes.reserve(eu->nodes.size());
    for (const auto& n : eu->nodes) nodes.emplace(n.id, &n);
    if (eu->root_id != root.value || nodes.size() != eu->nodes.size() || !eu->validate().empty()) {
        return Result<std::unordered_set<std::string_view>>::err("INVALID_EU");
    }
    std::unordered_set<std::string_view> seen;
    seen.reserve(nodes.size());
    std::vector<std::pair<std::string_view, std::optional<std::string_view>>> stack;
    stack.emplace_back(eu->root_id, std::nullopt);
    while (!stack.empty()) {
        auto [id, parent] = stack.back();
        stack.pop_back();
        auto it = nodes.find(id);
        if (it == nodes.end()) return Result<std::unordered_set<std::string_view>>::err("INVALID_EU");
        const auto* node = it->second;
        bool parent_eq = (!parent.has_value() && !node->parent_id.has_value())
            || (parent.has_value() && node->parent_id.has_value() && *parent == *node->parent_id);
        if (!seen.insert(id).second || !parent_eq) {
            return Result<std::unordered_set<std::string_view>>::err("INVALID_EU");
        }
        for (const auto& child : node->children_ids) {
            stack.emplace_back(child, std::optional<std::string_view>(id));
        }
    }
    if (seen.size() != nodes.size()) {
        return Result<std::unordered_set<std::string_view>>::err("INVALID_EU");
    }
    return Result<std::unordered_set<std::string_view>>::ok(std::move(seen));
}

template <typename T>
Result<T> parse_string_wrapper(const Json& j) {
    if (!j.is_string()) return Result<T>::err("INVALID_WIRE");
    return Result<T>::ok(T{j.as_string()});
}

} // namespace

// --- Enum & primitive to_string / to_json / from_wire_json / validate ---

std::string_view purpose_name(Purpose p) { return enum_str(p); }
std::string_view to_string(ClaimKind v) { return enum_str(v); }
std::string_view to_string(ClaimStatus v) { return enum_str(v); }
std::string_view to_string(UseMode v) { return enum_str(v); }
std::string_view to_string(Version v) { return enum_str(v); }
std::string_view to_string(Branch v) { return enum_str(v); }
std::string_view to_string(GraphicDomain v) { return enum_str(v); }
std::string_view to_string(Medium v) { return enum_str(v); }
std::string_view to_string(FindingKind v) { return enum_str(v); }
std::string_view to_string(Unit v) { return enum_str(v); }
std::string_view to_string(LayerKind v) { return enum_str(v); }
std::string_view to_string(Clock v) { return enum_str(v); }
std::string_view to_string(Interpolation v) { return enum_str(v); }
std::string_view to_string(OnReduce v) { return enum_str(v); }
std::string_view to_string(MarkerSource v) { return enum_str(v); }
std::string_view to_string(Action v) { return enum_str(v); }
std::string_view to_string(Status v) { return enum_str(v); }
std::string_view to_string(JobState v) { return enum_str(v); }
std::string_view to_string(Verdict v) { return enum_str(v); }

Json to_json(const Id& v) { return Json(v.value); }
Json to_json(const Hash& v) { return Json(v.value); }
Json to_json(const Time& v) { return Json(v.value); }
Json to_json(const Nat& v) { return Json(v.value); }
Json to_json(ClaimKind v) { return Json(to_string(v)); }
Json to_json(ClaimStatus v) { return Json(to_string(v)); }
Json to_json(UseMode v) { return Json(to_string(v)); }
Json to_json(Version v) { return Json(to_string(v)); }
Json to_json(Branch v) { return Json(to_string(v)); }
Json to_json(GraphicDomain v) { return Json(to_string(v)); }
Json to_json(Medium v) { return Json(to_string(v)); }
Json to_json(FindingKind v) { return Json(to_string(v)); }
Json to_json(Unit v) { return Json(to_string(v)); }
Json to_json(LayerKind v) { return Json(to_string(v)); }
Json to_json(Clock v) { return Json(to_string(v)); }
Json to_json(Interpolation v) { return Json(to_string(v)); }
Json to_json(OnReduce v) { return Json(to_string(v)); }
Json to_json(MarkerSource v) { return Json(to_string(v)); }
Json to_json(Action v) { return Json(to_string(v)); }
Json to_json(Status v) { return Json(to_string(v)); }
Json to_json(JobState v) { return Json(to_string(v)); }
Json to_json(Verdict v) { return Json(to_string(v)); }

template <> Result<Id> from_wire_json<Id>(const Json& j) { return parse_string_wrapper<Id>(j); }
template <> Result<Hash> from_wire_json<Hash>(const Json& j) { return parse_string_wrapper<Hash>(j); }
template <> Result<Time> from_wire_json<Time>(const Json& j) { return parse_string_wrapper<Time>(j); }

template <>
Result<Nat> from_wire_json<Nat>(const Json& j) {
    if (j.is_uint64()) return Result<Nat>::ok(Nat{j.as_uint64()});
    if (j.is_int64() && j.as_int64() >= 0) {
        return Result<Nat>::ok(Nat{static_cast<uint64_t>(j.as_int64())});
    }
    return Result<Nat>::err("INVALID_WIRE");
}

template <>
Result<void> validate<Id>(const Id& v, const Scope&) {
    std::string_view s = v.value;
    if (s.empty() || s == "." || s == "..") return Result<void>::err("INVALID_ID");
    unsigned char b0 = static_cast<unsigned char>(s[0]);
    bool ascii_alpha = (b0 >= 'a' && b0 <= 'z') || (b0 >= 'A' && b0 <= 'Z');
    if (ascii_alpha && s.size() >= 2 && s[1] == ':') return Result<void>::err("INVALID_ID");

    size_t cp_count = 0;
    bool all_ws = true;
    size_t pos = 0;
    while (pos < s.size()) {
        uint32_t cp = next_utf8_cp(s, pos);
        if (cp == 0xFFFFFFFFu || ++cp_count > 128 || cp == '/' || cp == '\\' || is_unicode_control(cp)) {
            return Result<void>::err("INVALID_ID");
        }
        if (!is_unicode_whitespace(cp)) all_ws = false;
    }
    return require(!all_ws, "INVALID_ID");
}

template <>
Result<void> validate<Nat>(const Nat& v, const Scope&) {
    return require(v.value <= kMaxSafeInt, "INVALID_WIRE");
}

template <>
Result<void> validate<Hash>(const Hash& v, const Scope&) {
    bool ok = v.value.size() == 64 && std::all_of(v.value.begin(), v.value.end(), [](unsigned char c) {
        return (c >= '0' && c <= '9') || (c >= 'a' && c <= 'f');
    });
    return require(ok, "INVALID_WIRE");
}

template <>
Result<void> validate<Time>(const Time& v, const Scope&) {
    return require(is_valid_rfc3339_utc(v.value), "INVALID_WIRE");
}

// ============================================================
// 24 Core Records: symmetric wire schemas + validation
// ============================================================

namespace {

constexpr auto kKnowledgeClaimSchema = [](auto& io, auto& v) {
    io.req("id", v.id)
      .req("version", v.version)
      .req("domain", v.domain)
      .req("owner", v.owner)
      .req("scope", v.scope)
      .req("audience", v.audience)
      .req("validFrom", v.valid_from)
      .req("kind", v.kind)
      .req("when", v.when)
      .req("assertion", v.assertion)
      .req("exceptions", v.exceptions)
      .req("sourceRefs", v.source_refs)
      .req("positiveRefs", v.positive_refs)
      .req("negativeRefs", v.negative_refs)
      .req("status", v.status)
      .opt("validTo", v.valid_to)
      .opt("reviewedBy", v.reviewed_by)
      .opt("reviewRef", v.review_ref)
      .opt("supersedes", v.supersedes)
      .opt("revokedAt", v.revoked_at);
};

constexpr auto kKnowledgeUseSchema = [](auto& io, auto& v) {
    io.req("claimId", v.claim_id)
      .req("version", v.version)
      .req("objectId", v.object_id)
      .req("mode", v.mode);
};

constexpr auto kKnowledgePinSchema = [](auto& io, auto& v) {
    io.req("projectRev", v.project_rev)
      .req("inputRoot", v.input_root)
      .req("kbRoot", v.kb_root)
      .req("ruleSetHash", v.rule_set_hash)
      .req("engineHash", v.engine_hash)
      .req("validatorHash", v.validator_hash)
      .req("fontSetHash", v.font_set_hash)
      .req("compilerHash", v.compiler_hash)
      .req("assetRoot", v.asset_root)
      .req("epoch", v.epoch)
      .req("manifestHash", v.manifest_hash)
      .req("uses", v.uses)
      .opt("parentPin", v.parent_pin);
};

constexpr auto kIdentitySchema = [](auto& io, auto& v) {
    io.req("projectId", v.project_id)
      .req("revision", v.revision)
      .req("schemaVersion", v.schema_version)
      .req("inputRoot", v.input_root);
};

constexpr auto kAssetSchema = [](auto& io, auto& v) {
    io.req("id", v.id)
      .req("sha256", v.sha256)
      .req("bytes", v.bytes)
      .req("mime", v.mime)
      .req("sourceRef", v.source_ref)
      .req("licenseRef", v.license_ref)
      .req("scope", v.scope)
      .opt("retentionUntil", v.retention_until);
};

constexpr auto kSourceSchema = [](auto& io, auto& v) {
    io.req("id", v.id)
      .req("assetId", v.asset_id)
      .req("track", v.track)
      .req("permissionRef", v.permission_ref)
      .opt("spanUs", v.span_us)
      .opt("region", v.region);
};

constexpr auto kFindingSchema = [](auto& io, auto& v) {
    io.req("id", v.id)
      .req("target", v.target)
      .req("sourceIds", v.source_ids)
      .req("kind", v.kind)
      .req_null("value", v.value)
      .opt("decisionRef", v.decision_ref);
};

constexpr auto kBoardSchema = [](auto& io, auto& v) {
    io.req("id", v.id)
      .req("width", v.width)
      .req("height", v.height)
      .req("unit", v.unit)
      .req("dpi", v.dpi)
      .req("safe", v.safe)
      .req("bleed", v.bleed)
      .req("layerIds", v.layer_ids);
};

constexpr auto kLayerSchema = [](auto& io, auto& v) {
    io.req("id", v.id)
      .req("euId", v.eu_id)
      .req("boardId", v.board_id)
      .req_null("parentId", v.parent_id)
      .req("order", v.order)
      .req("kind", v.kind)
      .req("matrix", v.matrix)
      .req("opacity", v.opacity)
      .req("visible", v.visible)
      .req("locked", v.locked)
      .req("payloadRef", v.payload_ref)
      .req("assetIds", v.asset_ids)
      .req("businessRefs", v.business_refs);
};

constexpr auto kFpsSchema = [](auto& io, auto& v) {
    io.req("num", v.num).req("den", v.den);
};

constexpr auto kKeySchema = [](auto& io, auto& v) {
    io.req("t", v.t)
      .req("v", v.v)
      .opt("in", v.in_tangent)
      .opt("out", v.out_tangent);
};

constexpr auto kTrackSchema = [](auto& io, auto& v) {
    io.req("id", v.id)
      .req("target", v.target)
      .req("property", v.property)
      .req("keys", v.keys)
      .req("channel", v.channel)
      .req("interpolation", v.interpolation)
      .req("onReduce", v.on_reduce)
      .req("priority", v.priority);
};

constexpr auto kMarkerSchema = [](auto& io, auto& v) {
    io.req("id", v.id)
      .req("atUs", v.at_us)
      .req("source", v.source)
      .opt("sourceRef", v.source_ref);
};

constexpr auto kTimelineSchema = [](auto& io, auto& v) {
    io.req("id", v.id)
      .req("durationUs", v.duration_us)
      .req("fps", v.fps)
      .req("clock", v.clock)
      .req("tracks", v.tracks)
      .req("markers", v.markers);
};

constexpr auto kProjectSchema = [](auto& io, auto& v) {
    io.req("identity", v.identity)
      .req("branch", v.branch)
      .req("euRoot", v.eu_root)
      .req("assets", v.assets)
      .req("sources", v.sources)
      .req("findings", v.findings)
      .req("boards", v.boards)
      .req("layers", v.layers)
      .req("timelines", v.timelines)
      .req("pinHash", v.pin_hash)
      .req("unresolved", v.unresolved);
};

constexpr auto kFieldBindingSchema = [](auto& io, auto& v) {
    io.req("id", v.id).req("objectId", v.object_id).req("euId", v.eu_id);
};

constexpr auto kGraphicProjectSchema = [](auto& io, auto& v) {
    io.req("ruleDomain", v.rule_domain)
      .req("project", v.project)
      .req("bindings", v.bindings);
};

constexpr auto kCommandSchema = [](auto& io, auto& v) {
    io.req("projectId", v.project_id)
      .req("baseRev", v.base_rev)
      .req("requestId", v.request_id)
      .req("action", v.action)
      .req("payloadRef", v.payload_ref)
      .opt("approvalRef", v.approval_ref);
};

constexpr auto kOperationSchema = [](auto& io, auto& v) {
    io.req("target", v.target).req("from", v.from).req("to", v.to);
};

constexpr auto kDraftSchema = [](auto& io, auto& v) {
    io.req("id", v.id)
      .req("projectId", v.project_id)
      .req("baseRev", v.base_rev)
      .req("writeSet", v.write_set)
      .req("ops", v.ops)
      .req("preserve", v.preserve)
      .req("evidenceRefs", v.evidence_refs)
      .req("openQuestions", v.open_questions);
};

constexpr auto kReplySchema = [](auto& io, auto& v) {
    io.req("requestId", v.request_id)
      .req("revision", v.revision)
      .req("status", v.status)
      .req("code", v.code)
      .req("refs", v.refs);
};

constexpr auto kJobSchema = [](auto& io, auto& v) {
    io.req("id", v.id)
      .req("projectId", v.project_id)
      .req("baseRev", v.base_rev)
      .req("requestId", v.request_id)
      .req("inputHash", v.input_hash)
      .req("provider", v.provider)
      .req("model", v.model)
      .req("scopeRef", v.scope_ref)
      .req("budgetRef", v.budget_ref)
      .req("state", v.state)
      .req("outputHashes", v.output_hashes)
      .opt("providerId", v.provider_id)
      .opt("usageRef", v.usage_ref);
};

constexpr auto kCheckSchema = [](auto& io, auto& v) {
    io.req("id", v.id)
      .req("verdict", v.verdict)
      .req("evidence", v.evidence)
      .req("reason", v.reason);
};

constexpr auto kProofSchema = [](auto& io, auto& v) {
    io.req("revision", v.revision)
      .req("pinHash", v.pin_hash)
      .req("epoch", v.epoch)
      .req("outputHash", v.output_hash)
      .req("validatorHash", v.validator_hash)
      .req("checks", v.checks)
      .opt("reviewRef", v.review_ref);
};

} // namespace

Json to_json(const KnowledgeClaim& v) { return encode_wire(v, kKnowledgeClaimSchema); }
Json to_json(const KnowledgeUse& v) { return encode_wire(v, kKnowledgeUseSchema); }
Json to_json(const KnowledgePin& v) { return encode_wire(v, kKnowledgePinSchema); }
Json to_json(const Identity& v) { return encode_wire(v, kIdentitySchema); }
Json to_json(const Asset& v) { return encode_wire(v, kAssetSchema); }
Json to_json(const Source& v) { return encode_wire(v, kSourceSchema); }
Json to_json(const Finding& v) { return encode_wire(v, kFindingSchema); }
Json to_json(const Board& v) { return encode_wire(v, kBoardSchema); }
Json to_json(const Layer& v) { return encode_wire(v, kLayerSchema); }
Json to_json(const Fps& v) { return encode_wire(v, kFpsSchema); }
Json to_json(const Key& v) { return encode_wire(v, kKeySchema); }
Json to_json(const Track& v) { return encode_wire(v, kTrackSchema); }
Json to_json(const Marker& v) { return encode_wire(v, kMarkerSchema); }
Json to_json(const Timeline& v) { return encode_wire(v, kTimelineSchema); }
Json to_json(const Project& v) { return encode_wire(v, kProjectSchema); }
Json to_json(const FieldBinding& v) { return encode_wire(v, kFieldBindingSchema); }
Json to_json(const GraphicProject& v) { return encode_wire(v, kGraphicProjectSchema); }
Json to_json(const Command& v) { return encode_wire(v, kCommandSchema); }
Json to_json(const Operation& v) { return encode_wire(v, kOperationSchema); }
Json to_json(const Draft& v) { return encode_wire(v, kDraftSchema); }
Json to_json(const Reply& v) { return encode_wire(v, kReplySchema); }
Json to_json(const Job& v) { return encode_wire(v, kJobSchema); }
Json to_json(const Check& v) { return encode_wire(v, kCheckSchema); }
Json to_json(const Proof& v) { return encode_wire(v, kProofSchema); }

template <> Result<KnowledgeClaim> from_wire_json<KnowledgeClaim>(const Json& j) { return decode_wire<KnowledgeClaim>(j, kKnowledgeClaimSchema); }
template <> Result<KnowledgeUse> from_wire_json<KnowledgeUse>(const Json& j) { return decode_wire<KnowledgeUse>(j, kKnowledgeUseSchema); }
template <> Result<KnowledgePin> from_wire_json<KnowledgePin>(const Json& j) { return decode_wire<KnowledgePin>(j, kKnowledgePinSchema); }
template <> Result<Identity> from_wire_json<Identity>(const Json& j) { return decode_wire<Identity>(j, kIdentitySchema); }
template <> Result<Asset> from_wire_json<Asset>(const Json& j) { return decode_wire<Asset>(j, kAssetSchema); }
template <> Result<Source> from_wire_json<Source>(const Json& j) { return decode_wire<Source>(j, kSourceSchema); }
template <> Result<Finding> from_wire_json<Finding>(const Json& j) { return decode_wire<Finding>(j, kFindingSchema); }
template <> Result<Board> from_wire_json<Board>(const Json& j) { return decode_wire<Board>(j, kBoardSchema); }
template <> Result<Layer> from_wire_json<Layer>(const Json& j) { return decode_wire<Layer>(j, kLayerSchema); }
template <> Result<Fps> from_wire_json<Fps>(const Json& j) { return decode_wire<Fps>(j, kFpsSchema); }
template <> Result<Key> from_wire_json<Key>(const Json& j) { return decode_wire<Key>(j, kKeySchema); }
template <> Result<Track> from_wire_json<Track>(const Json& j) { return decode_wire<Track>(j, kTrackSchema); }
template <> Result<Marker> from_wire_json<Marker>(const Json& j) { return decode_wire<Marker>(j, kMarkerSchema); }
template <> Result<Timeline> from_wire_json<Timeline>(const Json& j) { return decode_wire<Timeline>(j, kTimelineSchema); }
template <> Result<Project> from_wire_json<Project>(const Json& j) { return decode_wire<Project>(j, kProjectSchema); }
template <> Result<FieldBinding> from_wire_json<FieldBinding>(const Json& j) { return decode_wire<FieldBinding>(j, kFieldBindingSchema); }
template <> Result<GraphicProject> from_wire_json<GraphicProject>(const Json& j) { return decode_wire<GraphicProject>(j, kGraphicProjectSchema); }
template <> Result<Command> from_wire_json<Command>(const Json& j) { return decode_wire<Command>(j, kCommandSchema); }
template <> Result<Operation> from_wire_json<Operation>(const Json& j) { return decode_wire<Operation>(j, kOperationSchema); }
template <> Result<Draft> from_wire_json<Draft>(const Json& j) { return decode_wire<Draft>(j, kDraftSchema); }
template <> Result<Reply> from_wire_json<Reply>(const Json& j) { return decode_wire<Reply>(j, kReplySchema); }
template <> Result<Job> from_wire_json<Job>(const Json& j) { return decode_wire<Job>(j, kJobSchema); }
template <> Result<Check> from_wire_json<Check>(const Json& j) { return decode_wire<Check>(j, kCheckSchema); }
template <> Result<Proof> from_wire_json<Proof>(const Json& j) { return decode_wire<Proof>(j, kProofSchema); }

// --- Validations ---

template <>
Result<void> validate<KnowledgeClaim>(const KnowledgeClaim& v, const Scope& s) {
    if (auto r = validate_fields(s, v.id, v.version, v.domain, v.owner, v.scope); !r) return r;
    if (auto r = validate_id_vec(v.audience, s); !r) return r;
    if (auto r = validate_fields(s, v.valid_from, v.when, v.assertion, v.exceptions); !r) return r;
    if (auto r = validate_id_vec(v.source_refs, s); !r) return r;
    if (auto r = validate_id_vec(v.positive_refs, s); !r) return r;
    if (auto r = validate_id_vec(v.negative_refs, s); !r) return r;
    if (auto r = validate_fields(s, v.valid_to, v.reviewed_by, v.review_ref, v.supersedes, v.revoked_at); !r) return r;

    bool in_audience = std::any_of(v.audience.begin(), v.audience.end(),
        [&](const Id& id) { return id.value == s.project_id; });
    if (auto r = require(in_audience, "DENIED"); !r) return r;
    if (auto r = knowledge_grant(s, Purpose::KnowledgeClaim, v); !r) return r;
    if (auto r = scope_grant(s, Purpose::Permission, v.scope); !r) return r;
    if (auto r = scope_grant_all(s, Purpose::Origin, v.source_refs); !r) return r;
    if (auto r = scope_grant_all(s, Purpose::Evidence, v.positive_refs); !r) return r;
    if (auto r = scope_grant_all(s, Purpose::Evidence, v.negative_refs); !r) return r;
    if (v.review_ref.has_value()) {
        if (auto r = scope_grant(s, Purpose::Review, *v.review_ref); !r) return r;
    }
    if (v.valid_to.has_value()) {
        if (auto r = require(instant(v.valid_from) < instant(*v.valid_to), "INVALID_SPAN"); !r) return r;
    }
    std::set<std::string_view> ex_set;
    for (const auto& h : v.exceptions) {
        if (!ex_set.insert(h.value).second) return Result<void>::err("DUPLICATE_ID");
    }
    std::set<std::string_view> pos_set;
    for (const auto& id : v.positive_refs) pos_set.insert(id.value);
    for (const auto& id : v.negative_refs) {
        if (pos_set.count(id.value) != 0) return Result<void>::err("SAMPLE_CONFLICT");
    }
    if (v.source_refs.empty() || v.reviewed_by.has_value() != v.review_ref.has_value()) {
        return Result<void>::err("NEED_EVIDENCE");
    }
    if (v.reviewed_by.has_value() && *v.reviewed_by == v.owner) {
        return Result<void>::err("DENIED");
    }
    if (v.status == ClaimStatus::Published &&
        (!v.review_ref.has_value() || pos_set.empty() || v.negative_refs.empty())) {
        return Result<void>::err("NEED_EVIDENCE");
    }
    return require((v.status == ClaimStatus::Revoked) == v.revoked_at.has_value(), "INVALID_STATUS");
}

template <>
Result<void> validate<KnowledgeUse>(const KnowledgeUse& v, const Scope& s) {
    if (auto r = validate_fields(s, v.claim_id, v.version, v.object_id); !r) return r;
    return knowledge_grant(s, Purpose::KnowledgeUse, v);
}

template <>
Result<void> validate<KnowledgePin>(const KnowledgePin& v, const Scope& s) {
    if (auto r = validate_fields(
            s, v.project_rev, v.input_root, v.kb_root, v.rule_set_hash,
            v.engine_hash, v.validator_hash, v.font_set_hash, v.compiler_hash,
            v.asset_root, v.epoch, v.manifest_hash, v.uses, v.parent_pin); !r) {
        return r;
    }
    if (auto r = knowledge_grant(s, Purpose::KnowledgePin, v); !r) return r;
    if (auto r = require(v.project_rev.value == s.revision, "STALE_BASE"); !r) return r;
    std::set<std::pair<std::string_view, std::string_view>> uses_set;
    for (const auto& item : v.uses) {
        if (!uses_set.emplace(item.claim_id.value, item.object_id.value).second) {
            return Result<void>::err("DUPLICATE_ID");
        }
    }
    return Result<void>::ok();
}

template <>
Result<void> validate<Identity>(const Identity& v, const Scope& s) {
    if (auto r = validate_fields(s, v.project_id, v.revision, v.input_root); !r) return r;
    return scope_base(s, v.project_id, v.revision);
}

template <>
Result<void> validate<Asset>(const Asset& v, const Scope& s) {
    if (auto r = validate_fields(s, v.id, v.sha256, v.bytes, v.source_ref, v.license_ref); !r) return r;
    if (auto r = validate_id_vec(v.scope, s); !r) return r;
    if (auto r = validate_fields(s, v.retention_until); !r) return r;
    if (auto r = scope_grant(s, Purpose::Origin, v.source_ref); !r) return r;
    return scope_grant(s, Purpose::License, v.license_ref);
}

template <>
Result<void> validate<Source>(const Source& v, const Scope& s) {
    if (auto r = validate_fields(s, v.id, v.asset_id, v.permission_ref, v.span_us, v.region); !r) return r;
    if (auto r = scope_grant(s, Purpose::Permission, v.permission_ref); !r) return r;
    if (v.span_us.has_value() && !((*v.span_us)[0] < (*v.span_us)[1])) {
        return Result<void>::err("INVALID_SPAN");
    }
    if (v.region.has_value()) {
        const auto [x, y, w, h] = *v.region;
        if (!(x >= 0.0 && y >= 0.0 && w > 0.0 && h > 0.0 && x + w <= 1.0 && y + h <= 1.0)) {
            return Result<void>::err("INVALID_REGION");
        }
    }
    return Result<void>::ok();
}

template <>
Result<void> validate<Finding>(const Finding& v, const Scope& s) {
    if (auto r = validate_fields(s, v.id, v.target); !r) return r;
    if (auto r = validate_id_vec(v.source_ids, s); !r) return r;
    if (auto r = validate_fields(s, v.decision_ref); !r) return r;
    if (v.decision_ref.has_value()) {
        if (auto r = scope_grant(s, Purpose::Decision, *v.decision_ref); !r) return r;
    }
    return require(v.kind != FindingKind::Confirmed || v.decision_ref.has_value(), "NEED_EVIDENCE");
}

template <>
Result<void> validate<Board>(const Board& v, const Scope& s) {
    if (auto r = validate_fields(s, v.id, v.width, v.height, v.dpi, v.safe, v.bleed); !r) return r;
    if (auto r = validate_id_vec(v.layer_ids, s); !r) return r;
    return require(v.width > 0.0 && v.height > 0.0 && v.dpi > 0.0, "INVALID_SIZE");
}

template <>
Result<void> validate<Layer>(const Layer& v, const Scope& s) {
    if (auto r = validate_fields(
            s, v.id, v.eu_id, v.board_id, v.parent_id, v.order, v.matrix, v.opacity, v.payload_ref); !r) {
        return r;
    }
    if (auto r = validate_id_vec(v.asset_ids, s); !r) return r;
    if (auto r = validate_id_vec(v.business_refs, s); !r) return r;
    return require(v.opacity >= 0.0 && v.opacity <= 1.0, "INVALID_OPACITY");
}

template <>
Result<void> validate<Fps>(const Fps& v, const Scope& s) {
    if (auto r = validate_fields(s, v.num, v.den); !r) return r;
    return require(v.num.value > 0 && v.den.value > 0, "INVALID_FPS");
}

template <>
Result<void> validate<Key>(const Key& v, const Scope& s) {
    return validate_fields(s, v.t, v.v, v.in_tangent, v.out_tangent);
}

template <>
Result<void> validate<Track>(const Track& v, const Scope& s) {
    if (auto r = validate_fields(s, v.id, v.target, v.keys, v.channel, v.priority); !r) return r;
    for (size_t i = 1; i < v.keys.size(); ++i) {
        if (!(v.keys[i - 1].t < v.keys[i].t)) return Result<void>::err("INVALID_TIME");
    }
    return Result<void>::ok();
}

template <>
Result<void> validate<Marker>(const Marker& v, const Scope& s) {
    return validate_fields(s, v.id, v.at_us, v.source_ref);
}

template <>
Result<void> validate<Timeline>(const Timeline& v, const Scope& s) {
    if (auto r = validate_fields(s, v.id, v.duration_us, v.fps); !r) return r;
    if (auto r = validate_vec_keyed(v.tracks, s, [](const Track& t) -> const Id& { return t.id; }); !r) return r;
    if (auto r = validate_vec_keyed(v.markers, s, [](const Marker& m) -> const Id& { return m.id; }); !r) return r;
    for (const auto& t : v.tracks) {
        for (const auto& k : t.keys) {
            if (!(k.t <= v.duration_us)) return Result<void>::err("INVALID_TIME");
        }
    }
    for (const auto& m : v.markers) {
        if (!(m.at_us <= v.duration_us)) return Result<void>::err("INVALID_TIME");
    }
    return Result<void>::ok();
}

template <>
Result<void> validate<Project>(const Project& v, const Scope& s) {
    auto id_of = [](const auto& item) -> const Id& { return item.id; };
    if (auto r = validate_fields(s, v.identity, v.eu_root); !r) return r;
    if (auto r = validate_vec_keyed(v.assets, s, id_of); !r) return r;
    if (auto r = validate_vec_keyed(v.sources, s, id_of); !r) return r;
    if (auto r = validate_vec_keyed(v.findings, s, id_of); !r) return r;
    if (auto r = validate_vec_keyed(v.boards, s, id_of); !r) return r;
    if (auto r = validate_vec_keyed(v.layers, s, id_of); !r) return r;
    if (auto r = validate_vec_keyed(v.timelines, s, id_of); !r) return r;
    if (auto r = validate_fields(s, v.pin_hash); !r) return r;
    if (auto r = validate_id_vec(v.unresolved, s); !r) return r;

    if (!s.eu || s.eu->project_id != s.project_id) return Result<void>::err("DENIED");
    auto eu_res = eu_tree(s.eu, v.eu_root);
    if (!eu_res.is_ok()) return Result<void>::err(eu_res.error());
    const auto& eu = eu_res.value();

    auto collect_ids = [](const auto& vec) {
        std::unordered_set<std::string_view> out;
        out.reserve(vec.size());
        for (const auto& x : vec) out.insert(x.id.value);
        return out;
    };
    const auto assets = collect_ids(v.assets);
    const auto sources = collect_ids(v.sources);
    const auto findings = collect_ids(v.findings);

    for (const auto& src : v.sources) {
        if (!assets.count(src.asset_id.value)) return Result<void>::err("DANGLING_REF");
    }
    for (const auto& f : v.findings) {
        for (const auto& id : f.source_ids) {
            if (!sources.count(id.value)) return Result<void>::err("DANGLING_REF");
        }
    }

    std::unordered_map<std::string_view, const Layer*> layers;
    layers.reserve(v.layers.size());
    for (const auto& l : v.layers) layers.emplace(l.id.value, &l);

    std::unordered_set<std::string_view> listed;
    for (const auto& b : v.boards) {
        for (const auto& id : b.layer_ids) {
            auto lit = layers.find(id.value);
            if (lit == layers.end() || lit->second->board_id != b.id) {
                return Result<void>::err("DANGLING_REF");
            }
            listed.insert(id.value);
        }
    }
    if (listed.size() != layers.size()) return Result<void>::err("DANGLING_REF");

    std::unordered_set<std::string_view> done;
    for (const auto& l : v.layers) {
        if (!eu.count(l.eu_id.value)) return Result<void>::err("DANGLING_REF");
        for (const auto& id : l.asset_ids) {
            if (!assets.count(id.value)) return Result<void>::err("DANGLING_REF");
        }
        for (const auto& id : l.business_refs) {
            if (!findings.count(id.value)) return Result<void>::err("DANGLING_REF");
        }
        std::unordered_set<std::string_view> path;
        const Layer* cursor = &l;
        while (!done.count(cursor->id.value)) {
            if (!path.insert(cursor->id.value).second) return Result<void>::err("LAYER_CYCLE");
            if (!cursor->parent_id.has_value()) break;
            auto pit = layers.find(cursor->parent_id->value);
            if (pit == layers.end()) return Result<void>::err("DANGLING_REF");
            cursor = pit->second;
            if (cursor->board_id != l.board_id) return Result<void>::err("CROSS_BOARD");
        }
        done.insert(path.begin(), path.end());
    }

    for (const auto& t : v.timelines) {
        for (const auto& tr : t.tracks) {
            if (!layers.count(tr.target.value) && !eu.count(tr.target.value)) {
                return Result<void>::err("DANGLING_REF");
            }
        }
        for (const auto& m : t.markers) {
            if (m.source_ref.has_value() && !sources.count(m.source_ref->value)) {
                return Result<void>::err("DANGLING_REF");
            }
        }
    }
    return Result<void>::ok();
}

template <>
Result<void> validate<FieldBinding>(const FieldBinding& v, const Scope& s) {
    return validate_fields(s, v.id, v.object_id, v.eu_id);
}

template <>
Result<void> validate<GraphicProject>(const GraphicProject& v, const Scope& s) {
    if (auto r = validate(v.project, s); !r) return r;
    if (auto r = validate_vec_keyed(v.bindings, s, [](const FieldBinding& b) -> const Id& { return b.id; }); !r) {
        return r;
    }

    const auto& p = v.project;
    std::unordered_set<std::string_view> eu;
    for (const auto& n : s.eu->nodes) eu.insert(n.id);

    std::unordered_map<std::string_view, std::string_view> fields;
    for (const auto& b : v.bindings) {
        if (!eu.count(b.eu_id.value)) return Result<void>::err("DANGLING_REF");
        fields.emplace(b.id.value, b.eu_id.value);
    }

    std::unordered_set<std::string_view> pending;
    for (const auto& id : p.unresolved) pending.insert(id.value);

    std::unordered_set<std::string_view> targets;
    std::unordered_map<std::string_view, std::string_view> findings;
    for (const auto& f : p.findings) {
        auto fit = fields.find(f.target.value);
        if (fit == fields.end()) return Result<void>::err("DANGLING_REF");
        targets.insert(f.target.value);
        findings.emplace(f.id.value, fit->second);
        if (f.kind == FindingKind::Conflict && !pending.count(f.target.value)) {
            return Result<void>::err("NEED_EVIDENCE");
        }
    }
    for (auto pid : pending) {
        if (!targets.count(pid)) return Result<void>::err("DANGLING_REF");
    }

    using PosKey = std::tuple<std::string_view, bool, std::string_view, uint64_t>;
    std::set<PosKey> positions;
    for (const auto& l : p.layers) {
        if (eu.count(l.id.value)) return Result<void>::err("DUPLICATE_ID");
        PosKey pk{
            l.board_id.value,
            l.parent_id.has_value(),
            l.parent_id.has_value() ? std::string_view(l.parent_id->value) : std::string_view{},
            l.order.value,
        };
        if (!positions.insert(pk).second) return Result<void>::err("DUPLICATE_ORDER");
        for (const auto& id : l.business_refs) {
            auto fit = findings.find(id.value);
            if (fit == findings.end() || fit->second != l.eu_id.value) {
                return Result<void>::err("BUSINESS_MISMATCH");
            }
        }
    }
    return Result<void>::ok();
}

template <>
Result<void> validate<Command>(const Command& v, const Scope& s) {
    if (auto r = validate_fields(s, v.project_id, v.base_rev, v.request_id, v.payload_ref, v.approval_ref); !r) {
        return r;
    }
    if (auto r = scope_base(s, v.project_id, v.base_rev); !r) return r;
    if (v.approval_ref.has_value()) {
        if (auto r = scope_grant(s, Purpose::Approval, *v.approval_ref); !r) return r;
    }
    bool needs_approval = (v.action == Action::Commit || v.action == Action::RequestExport);
    return require(!needs_approval || v.approval_ref.has_value(), "NEED_EVIDENCE");
}

template <>
Result<void> validate<Operation>(const Operation& v, const Scope& s) {
    return validate_fields(s, v.target, v.from, v.to);
}

template <>
Result<void> validate<Draft>(const Draft& v, const Scope& s) {
    if (auto r = validate_fields(s, v.id, v.project_id, v.base_rev); !r) return r;
    if (auto r = validate_id_vec(v.write_set, s); !r) return r;
    if (auto r = validate_fields(s, v.ops); !r) return r;
    if (auto r = validate_id_vec(v.preserve, s); !r) return r;
    if (auto r = validate_id_vec(v.evidence_refs, s); !r) return r;
    if (auto r = validate_id_vec(v.open_questions, s); !r) return r;

    if (auto r = scope_base(s, v.project_id, v.base_rev); !r) return r;
    if (auto r = scope_grant_all(s, Purpose::Evidence, v.evidence_refs); !r) return r;

    std::unordered_set<std::string_view> writes;
    for (const auto& id : v.write_set) writes.insert(id.value);
    for (const auto& id : v.preserve) {
        if (writes.count(id.value)) return Result<void>::err("LOCKED_TARGET");
    }
    for (const auto& op : v.ops) {
        if (!writes.count(op.target.value)) return Result<void>::err("DENIED");
    }
    return Result<void>::ok();
}

template <>
Result<void> validate<Reply>(const Reply& v, const Scope& s) {
    if (auto r = validate_fields(s, v.request_id, v.revision); !r) return r;
    return validate_id_vec(v.refs, s);
}

template <>
Result<void> validate<Job>(const Job& v, const Scope& s) {
    if (auto r = validate_fields(
            s, v.id, v.project_id, v.base_rev, v.request_id, v.input_hash,
            v.scope_ref, v.budget_ref, v.output_hashes, v.usage_ref); !r) {
        return r;
    }
    return scope_base(s, v.project_id, v.base_rev);
}

template <>
Result<void> validate<Check>(const Check& v, const Scope& s) {
    if (auto r = validate(v.id, s); !r) return r;
    if (auto r = validate_id_vec(v.evidence, s); !r) return r;
    if (auto r = scope_grant_all(s, Purpose::Evidence, v.evidence); !r) return r;
    return require(v.verdict != Verdict::Pass || !v.evidence.empty(), "NEED_EVIDENCE");
}

template <>
Result<void> validate<Proof>(const Proof& v, const Scope& s) {
    if (auto r = validate_fields(s, v.revision, v.pin_hash, v.epoch, v.output_hash, v.validator_hash); !r) {
        return r;
    }
    if (auto r = validate_vec_keyed(v.checks, s, [](const Check& c) -> const Id& { return c.id; }); !r) return r;
    if (auto r = validate_fields(s, v.review_ref); !r) return r;
    if (auto r = require(v.revision.value == s.revision, "STALE_BASE"); !r) return r;
    if (v.review_ref.has_value()) {
        if (auto r = scope_grant(s, Purpose::Review, *v.review_ref); !r) return r;
    }
    return Result<void>::ok();
}

Result<void> successor(const Identity& previous, const Identity& next) {
    if (auto r = require(previous.project_id == next.project_id, "DENIED"); !r) return r;
    return require(next.revision > previous.revision && next.revision.value <= kMaxSafeInt, "STALE_BASE");
}

namespace {

template <typename T>
Result<std::string> reopen_record(std::string_view raw, const Scope& s) {
    auto val = decode<T>(raw, s);
    if (!val.is_ok()) return Result<std::string>::err(val.error());
    std::string digest = hash_canonical_value(parse_canonical_json(raw));
    std::string saved = kaiwu::base::dump_json(to_json(val.value()));
    auto reopened = decode<T>(saved, s);
    if (!reopened.is_ok()) return Result<std::string>::err(reopened.error());
    if (hash_canonical_value(to_json(reopened.value())) != digest) {
        return Result<std::string>::err("INVALID_WIRE");
    }
    return Result<std::string>::ok(std::move(digest));
}

} // namespace

Result<std::string> replay_wire_record(std::string_view kind, std::string_view raw, const Scope& scope) {
    using ReopenFn = Result<std::string> (*)(std::string_view, const Scope&);
    static constexpr std::pair<std::string_view, ReopenFn> kDispatches[] = {
        {"KnowledgeClaim", &reopen_record<KnowledgeClaim>},
        {"KnowledgeUse", &reopen_record<KnowledgeUse>},
        {"KnowledgePin", &reopen_record<KnowledgePin>},
        {"Identity", &reopen_record<Identity>},
        {"Asset", &reopen_record<Asset>},
        {"Source", &reopen_record<Source>},
        {"Finding", &reopen_record<Finding>},
        {"Board", &reopen_record<Board>},
        {"Layer", &reopen_record<Layer>},
        {"Fps", &reopen_record<Fps>},
        {"Key", &reopen_record<Key>},
        {"Track", &reopen_record<Track>},
        {"Marker", &reopen_record<Marker>},
        {"Timeline", &reopen_record<Timeline>},
        {"Project", &reopen_record<Project>},
        {"FieldBinding", &reopen_record<FieldBinding>},
        {"GraphicProject", &reopen_record<GraphicProject>},
        {"Command", &reopen_record<Command>},
        {"Operation", &reopen_record<Operation>},
        {"Draft", &reopen_record<Draft>},
        {"Reply", &reopen_record<Reply>},
        {"Job", &reopen_record<Job>},
        {"Check", &reopen_record<Check>},
        {"Proof", &reopen_record<Proof>},
        {"BusinessField", &reopen_record<media_brief::BusinessField>},
        {"MediaContent", &reopen_record<media_brief::MediaContent>},
        {"Observation", &reopen_record<media_brief::Observation>},
        {"BriefRequest", &reopen_record<media_brief::BriefRequest>},
        {"BriefReceipt", &reopen_record<media_brief::BriefReceipt>},
        {"BriefCatalog", &reopen_record<media_brief::BriefCatalog>},
        {"Suggestion", &reopen_record<media_brief::Suggestion>},
        {"MediaBrief", &reopen_record<media_brief::MediaBrief>},
    };
    for (const auto& [name, fn] : kDispatches) {
        if (name == kind) return fn(raw, scope);
    }
    return Result<std::string>::err("INVALID_WIRE");
}

} // namespace kaiwu::contracts::v37
