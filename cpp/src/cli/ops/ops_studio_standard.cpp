#include "cli/ops/ops_studio_handlers.hpp"

#include "base/crypto.hpp"
#include "cli/ops/ops_util.hpp"
#include "contracts/protocol.hpp"

#include <algorithm>
#include <chrono>
#include <cstdio>
#include <mutex>
#include <vector>

namespace kaiwu::cli::ops {

using kaiwu::base::Json;
using kaiwu::project::Actor;
using kaiwu::project::Service;
using namespace kaiwu::contracts::v37;
namespace inc = kaiwu::project::incremental;

namespace {

struct StandardInput {
    enum class Kind { Motion, Save, Svg };
    Kind kind = Kind::Svg;
    Nat base_rev{0};
    // Motion
    Hash pin_hash;
    Hash snapshot_hash;
    Hash source_hash;
    Hash timeline_hash;
    std::string board_id;
    std::string format;
    Hash output_hash;
    // Save
    Json draft;
    // Svg
    Hash sha256;
    // Shared Save/Svg
    bool licensed = false;
};

struct StandardRequest {
    enum class Kind { View, Preview, Approve, Download };
    Kind kind = Kind::View;
    StandardInput input;
    std::string ticket;
    std::string code;
    bool confirmed = false;
    // Download
    Nat base_rev{0};
    Hash pin_hash;
    Hash output_hash;
    std::string format;
};

Json to_json_std_input(const StandardInput& in) {
    switch (in.kind) {
        case StandardInput::Kind::Motion:
            return Json::object({
                {"type", Json("motion")},
                {"baseRev", to_json(in.base_rev)},
                {"pinHash", to_json(in.pin_hash)},
                {"snapshotHash", to_json(in.snapshot_hash)},
                {"sourceHash", to_json(in.source_hash)},
                {"timelineHash", to_json(in.timeline_hash)},
                {"boardId", Json(in.board_id)},
                {"format", Json(in.format)},
                {"outputHash", to_json(in.output_hash)},
            });
        case StandardInput::Kind::Save:
            return Json::object({
                {"type", Json("save")},
                {"baseRev", to_json(in.base_rev)},
                {"draft", in.draft},
                {"licensed", Json(in.licensed)},
            });
        case StandardInput::Kind::Svg:
            return Json::object({
                {"type", Json("svg")},
                {"baseRev", to_json(in.base_rev)},
                {"sha256", to_json(in.sha256)},
                {"licensed", Json(in.licensed)},
            });
    }
    return Json::object();
}

StandardInput parse_std_input(const Json& j) {
    ensure_op(j.is_object() && j.contains("type") && j.at("type").is_string(), "INVALID_WIRE");
    const auto& obj = j.as_object();
    const std::string& type = obj.at("type").as_string();
    auto req = [&](std::string_view k) -> const Json& {
        const Json* p = obj.get(k);
        ensure_op(p != nullptr, "INVALID_WIRE");
        return *p;
    };

    StandardInput out;
    if (type == "motion") {
        ensure_op(obj.size() == 9, "INVALID_WIRE");
        auto rev = from_wire_json<Nat>(req("baseRev"));
        auto pin = from_wire_json<Hash>(req("pinHash"));
        auto snp = from_wire_json<Hash>(req("snapshotHash"));
        auto src = from_wire_json<Hash>(req("sourceHash"));
        auto tl = from_wire_json<Hash>(req("timelineHash"));
        auto oh = from_wire_json<Hash>(req("outputHash"));
        ensure_op(
            rev.is_ok() && pin.is_ok() && snp.is_ok() && src.is_ok() && tl.is_ok() && oh.is_ok() &&
                req("boardId").is_string() && req("format").is_string(),
            "INVALID_WIRE");
        out.kind = StandardInput::Kind::Motion;
        out.base_rev = rev.value();
        out.pin_hash = std::move(pin.value());
        out.snapshot_hash = std::move(snp.value());
        out.source_hash = std::move(src.value());
        out.timeline_hash = std::move(tl.value());
        out.board_id = req("boardId").as_string();
        out.format = req("format").as_string();
        out.output_hash = std::move(oh.value());
    } else if (type == "save") {
        ensure_op(obj.size() == 4, "INVALID_WIRE");
        auto rev = from_wire_json<Nat>(req("baseRev"));
        ensure_op(rev.is_ok() && req("licensed").is_bool(), "INVALID_WIRE");
        out.kind = StandardInput::Kind::Save;
        out.base_rev = rev.value();
        out.draft = req("draft");
        out.licensed = req("licensed").as_bool();
    } else if (type == "svg") {
        ensure_op(obj.size() == 4, "INVALID_WIRE");
        auto rev = from_wire_json<Nat>(req("baseRev"));
        auto sha = from_wire_json<Hash>(req("sha256"));
        ensure_op(rev.is_ok() && sha.is_ok() && req("licensed").is_bool(), "INVALID_WIRE");
        out.kind = StandardInput::Kind::Svg;
        out.base_rev = rev.value();
        out.sha256 = std::move(sha.value());
        out.licensed = req("licensed").as_bool();
    } else {
        throw_op("INVALID_WIRE");
    }
    return out;
}

StandardRequest parse_std_request(const Json& j) {
    ensure_op(j.is_object() && j.contains("type") && j.at("type").is_string(), "INVALID_WIRE");
    const auto& obj = j.as_object();
    const std::string& type = obj.at("type").as_string();
    auto req = [&](std::string_view k) -> const Json& {
        const Json* p = obj.get(k);
        ensure_op(p != nullptr, "INVALID_WIRE");
        return *p;
    };

    StandardRequest out;
    if (type == "view") {
        ensure_op(obj.size() == 1, "INVALID_WIRE");
        out.kind = StandardRequest::Kind::View;
    } else if (type == "preview") {
        ensure_op(obj.size() == 2, "INVALID_WIRE");
        out.kind = StandardRequest::Kind::Preview;
        out.input = parse_std_input(req("input"));
    } else if (type == "approve") {
        ensure_op(obj.size() == 5, "INVALID_WIRE");
        ensure_op(req("ticket").is_string() && req("code").is_string() && req("confirmed").is_bool(), "INVALID_WIRE");
        out.kind = StandardRequest::Kind::Approve;
        out.input = parse_std_input(req("input"));
        out.ticket = req("ticket").as_string();
        out.code = req("code").as_string();
        out.confirmed = req("confirmed").as_bool();
    } else if (type == "download") {
        ensure_op(obj.size() == 5, "INVALID_WIRE");
        auto rev = from_wire_json<Nat>(req("baseRev"));
        auto pin = from_wire_json<Hash>(req("pinHash"));
        auto oh = from_wire_json<Hash>(req("outputHash"));
        ensure_op(rev.is_ok() && pin.is_ok() && oh.is_ok() && req("format").is_string(), "INVALID_WIRE");
        out.kind = StandardRequest::Kind::Download;
        out.base_rev = rev.value();
        out.pin_hash = std::move(pin.value());
        out.output_hash = std::move(oh.value());
        out.format = req("format").as_string();
    } else {
        throw_op("INVALID_WIRE");
    }
    return out;
}

struct StdReview {
    std::chrono::steady_clock::time_point issued;
    std::string key;
    std::string code;
    Hash input;
    Hash payload;
    Time expires;
};

std::mutex& std_reviews_mutex() {
    static std::mutex m;
    return m;
}
std::vector<StdReview>& std_reviews() {
    static std::vector<StdReview> v;
    return v;
}

inc::Build build_records(const Service& s, const std::string& id, Nat base) {
    static std::mutex cache_mutex;
    static inc::Cache cache;
    std::lock_guard<std::mutex> lock(cache_mutex);
    inc::SceneCompiler compiler;
    auto r = s.compile_incremental(Actor::Workbench, id, base, cache, compiler);
    if (!r.is_ok()) throw_op(r.error());
    return std::move(r.value());
}

Json build_stats(const inc::Build& build) {
    uint64_t hits = 0;
    for (const auto& t : build.trace) {
        if (t.hit) ++hits;
    }
    Json::Array unk;
    for (const auto& u : build.graph.unknown) unk.push_back(Json(u));
    return Json::object({
        {"records", Json(static_cast<uint64_t>(build.trace.size()))},
        {"hits", Json(hits)},
        {"unknown", Json(std::move(unk))},
    });
}

Json run_std_input(
    const Service& s,
    const std::string& id,
    const StandardInput& in,
    const Time& expires,
    const std::optional<std::pair<Hash, std::string>>& approval) {
    if (in.kind == StandardInput::Kind::Motion) {
        bool hashes_ok = is_lower_sha256_hex(in.source_hash.value) &&
                         is_lower_sha256_hex(in.timeline_hash.value) &&
                         is_lower_sha256_hex(in.output_hash.value) &&
                         is_lower_sha256_hex(in.snapshot_hash.value) &&
                         is_lower_sha256_hex(in.pin_hash.value);
        bool pair_ok =
            (in.format == "poster" && in.board_id == "story") ||
            ((in.format == "motion" || in.format == "screen") && in.board_id == "wide") ||
            (in.format == "hero" && in.board_id == "cover");
        ensure_op(hashes_ok && pair_ok, "INVALID_WIRE");

        inc::Build build = build_records(s, id, in.base_rev);
        auto exp_res = s.standard_export<Json>(
            id,
            in.base_rev,
            in.pin_hash,
            build.graph.epoch,
            [&](const Json& v) -> Result<Json> {
                const Json* doc = v.is_object() ? v.get("doc") : nullptr;
                const Json* p = (doc && doc->is_object()) ? doc->get("project") : nullptr;
                const Json* pref = v.is_object() ? v.get("payloadRef") : nullptr;
                const Json* res_j = v.is_object() ? v.get("resources") : nullptr;
                const Json* ext = (res_j && res_j->is_object()) ? res_j->get("extension") : nullptr;
                const Json* var = (ext && ext->is_object()) ? ext->get("variants") : nullptr;
                const Json* sch = (var && var->is_object()) ? var->get("schema") : nullptr;
                const Json* boards = (p && p->is_object()) ? p->get("boards") : nullptr;

                bool board_ok = false;
                if (boards && boards->is_array()) {
                    for (const auto& b : boards->as_array()) {
                        if (b.is_object() && b.contains("id") && b.at("id").is_string() &&
                            b.at("id").as_string() == in.board_id) {
                            board_ok = true;
                            break;
                        }
                    }
                }
                if (!pref || !pref->is_string() || pref->as_string() != in.snapshot_hash.value ||
                    !sch || !sch->is_string() || sch->as_string() != "kw37.manual-date.1" ||
                    !board_ok) {
                    return Result<Json>::err("RECHECK_REQUIRED");
                }

                Hash payload{canonical_digest_hex(Json::array({
                    Json("local.review.motion.1"),
                    Json(id),
                    to_json(in.base_rev),
                    to_json(in.pin_hash),
                    to_json(in.snapshot_hash),
                    to_json(build.graph.epoch),
                    to_json(in.source_hash),
                    to_json(in.timeline_hash),
                    Json(in.board_id),
                    Json(in.format),
                    to_json(in.output_hash),
                }))};
                if (approval.has_value() && approval->first != payload) {
                    return Result<Json>::err("RECHECK_REQUIRED");
                }
                return Result<Json>::ok(Json::object({
                    {"payloadRef", to_json(payload)},
                    {"outputHash", to_json(in.output_hash)},
                    {"localOnly", Json(true)},
                    {"build", build_stats(build)},
                }));
            });
        if (!exp_res.is_ok()) throw_op(exp_res.error());
        return std::move(exp_res.value());
    }

    if (in.kind == StandardInput::Kind::Save && in.licensed) {
        auto r = s.standard_plan(id, in.base_rev, in.draft, expires, approval);
        if (!r.is_ok()) throw_op(r.error());
        return std::move(r.value());
    }

    if (in.kind == StandardInput::Kind::Svg && in.licensed && is_lower_sha256_hex(in.sha256.value)) {
        auto vr = s.standard_view(id);
        if (!vr.is_ok()) throw_op(vr.error());
        const Json& view = vr.value();
        const Json* rev_j = nullptr;
        if (const Json* doc = view.get("doc"); doc && doc->is_object()) {
            if (const Json* proj = doc->get("project"); proj && proj->is_object()) {
                if (const Json* ident = proj->get("identity"); ident && ident->is_object()) {
                    rev_j = ident->get("revision");
                }
            }
        }
        ensure_op(rev_j && rev_j->try_uint64() == in.base_rev.value, "STALE_BASE");
        Json vpref = view.contains("payloadRef") ? view.at("payloadRef") : Json(nullptr);
        Hash payload{canonical_digest_hex(Json::array({
            Json(id),
            to_json(in.base_rev),
            to_json(in.sha256),
            std::move(vpref),
        }))};
        if (approval.has_value()) {
            ensure_op(approval->first == payload, "RECHECK_REQUIRED");
            return Json::object({
                {"kind", Json("svg")},
                {"projectId", Json(id)},
                {"revision", to_json(in.base_rev)},
                {"sha256", to_json(in.sha256)},
                {"approval", Json("svg-" + approval->second)},
                {"sourceRef", Json("local.original")},
                {"licenseRef", Json("local.art")},
                {"usage", Json("local.edit")},
            });
        }
        return Json::object({
            {"payloadRef", to_json(payload)},
            {"sha256", to_json(in.sha256)},
        });
    }

    throw_op("DENIED");
}

} // namespace

Json handle_studio_standard(
    const Service& s,
    Actor actor,
    const std::string& id,
    const Json& body) {
    ensure_op(
        actor == Actor::Workbench &&
            body.is_object() &&
            body.contains("projectId") && body.at("projectId").is_string() &&
            body.at("projectId").as_string() == id &&
            kaiwu::contracts::is_valid_project_id(id) &&
            body.size() == 2 && body.contains("standard"),
        "DENIED");

    StandardRequest req = parse_std_request(body.at("standard"));

    switch (req.kind) {
        case StandardRequest::Kind::View: {
            auto r = s.standard_view(id);
            if (!r.is_ok()) throw_op(r.error());
            return std::move(r.value());
        }
        case StandardRequest::Kind::Download: {
            ensure_op(
                is_lower_sha256_hex(req.output_hash.value) &&
                    (req.format == "png" || req.format == "jpg" ||
                     req.format == "svg" || req.format == "zip"),
                "RECHECK_REQUIRED");
            inc::Build build = build_records(s, id, req.base_rev);
            auto exp_res = s.standard_export<Json>(
                id,
                req.base_rev,
                req.pin_hash,
                build.graph.epoch,
                [&](const Json&) -> Result<Json> {
                    return Result<Json>::ok(Json::object({
                        {"projectId", Json(id)},
                        {"revision", to_json(req.base_rev)},
                        {"pinHash", to_json(req.pin_hash)},
                        {"outputHash", to_json(req.output_hash)},
                        {"format", Json(req.format)},
                        {"build", build_stats(build)},
                    }));
                });
            if (!exp_res.is_ok()) throw_op(exp_res.error());
            return std::move(exp_res.value());
        }
        case StandardRequest::Kind::Preview: {
            Hash fingerprint{canonical_digest_hex(Json::array({Json(id), to_json_std_input(req.input)}))};
            const char* action = "SAVE";
            if (req.input.kind == StandardInput::Kind::Svg) action = "SVG";
            else if (req.input.kind == StandardInput::Kind::Motion) action = "MOTION";

            Time expires{rfc3339_utc_plus_days(365)};
            Json result = run_std_input(s, id, req.input, expires, std::nullopt);
            ensure_op(result.is_object() && result.contains("payloadRef"), "INVALID_WIRE");
            auto payload_r = from_wire_json<Hash>(result.at("payloadRef"));
            ensure_op(payload_r.is_ok(), "INVALID_WIRE");

            std::string key = kaiwu::base::uuid_v4();
            std::string code = uuid_v4_simple_10();
            {
                std::lock_guard<std::mutex> lock(std_reviews_mutex());
                auto& reviews = std_reviews();
                auto now = std::chrono::steady_clock::now();
                reviews.erase(
                    std::remove_if(reviews.begin(), reviews.end(), [&](const StdReview& r) {
                        return (now - r.issued) >= std::chrono::seconds(300);
                    }),
                    reviews.end());
                ensure_op(reviews.size() < 64, "RECHECK_REQUIRED");

                std::printf(
                    "Standard %s %s rev=%llu digest=%s code=%s\n",
                    id.c_str(),
                    action,
                    static_cast<unsigned long long>(req.input.base_rev.value),
                    payload_r.value().value.c_str(),
                    code.c_str());
                std::fflush(stdout);

                reviews.push_back(StdReview{
                    now,
                    key,
                    std::move(code),
                    std::move(fingerprint),
                    std::move(payload_r.value()),
                    std::move(expires),
                });
            }
            result["ticket"] = Json(std::move(key));
            return result;
        }
        case StandardRequest::Kind::Approve: {
            ensure_op(req.confirmed, "DENIED");
            StdReview r;
            {
                std::lock_guard<std::mutex> lock(std_reviews_mutex());
                auto& reviews = std_reviews();
                auto it = std::find_if(reviews.begin(), reviews.end(), [&](const StdReview& item) {
                    return item.key == req.ticket;
                });
                ensure_op(it != reviews.end(), "RECHECK_REQUIRED");
                r = std::move(*it);
                *it = std::move(reviews.back());
                reviews.pop_back();
            }
            Hash fp{canonical_digest_hex(Json::array({Json(id), to_json_std_input(req.input)}))};
            ensure_op(
                (std::chrono::steady_clock::now() - r.issued) < std::chrono::seconds(300) &&
                    req.code == r.code &&
                    r.input == fp,
                "DENIED");
            return run_std_input(s, id, req.input, r.expires, std::make_pair(r.payload, r.key));
        }
    }
    throw_op("DENIED");
}

} // namespace kaiwu::cli::ops
