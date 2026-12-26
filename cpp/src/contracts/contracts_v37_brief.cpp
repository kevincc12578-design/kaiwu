#include "contracts/v37.hpp"
#include "contracts/v37_internal.hpp"
#include "base/fs_util.hpp"

#include <algorithm>
#include <set>
#include <unordered_map>

namespace kaiwu::contracts::v37 {

using namespace detail;

namespace {

constexpr auto kBusinessFieldSchema = [](auto& io, auto& v) {
    io.req("id", v.id)
      .req("objectId", v.object_id)
      .req_null("current", v.current)
      .req_null("allowedValues", v.allowed_values);
};

constexpr auto kMediaContentSchema = [](auto& io, auto& v) {
    io.req("assetId", v.asset_id)
      .req("sourceId", v.source_id)
      .req("sha256", v.sha256)
      .req("spanUs", v.span_us)
      .req("target", v.target)
      .req("quote", v.quote)
      .req_null("value", v.value)
      .req("tone", v.tone)
      .opt("indices", v.indices)
      .opt("region", v.region);
};

constexpr auto kObservationSchema = [](auto& io, auto& v) {
    io.req("id", v.id).req("content", v.content);
};

constexpr auto kBriefRequestSchema = [](auto& io, auto& v) {
    io.req("identity", v.identity).req("observations", v.observations);
};

constexpr auto kBriefReceiptSchema = [](auto& io, auto& v) {
    io.req("id", v.id)
      .req("target", v.target)
      .req("sourceId", v.source_id)
      .req("assetId", v.asset_id)
      .req("sha256", v.sha256)
      .req("spanUs", v.span_us)
      .req("canSuggest", v.can_suggest)
      .req("framePtsUs", v.frame_pts_us)
      .req("hasAudio", v.has_audio)
      .opt("region", v.region)
      .opt("opinion", v.opinion);
};

constexpr auto kBriefCatalogSchema = [](auto& io, auto& v) {
    io.req("identity", v.identity)
      .req("pin", v.pin)
      .req("assets", v.assets)
      .req("sources", v.sources)
      .req("fields", v.fields)
      .req("receipts", v.receipts);
};

constexpr auto kSuggestionSchema = [](auto& io, auto& v) {
    io.req("id", v.id)
      .req("objectId", v.object_id)
      .req("sourceIds", v.source_ids)
      .req_null("current", v.current)
      .req_null("candidate", v.candidate)
      .req("decision", v.decision);
};

constexpr auto kMediaBriefSchema = [](auto& io, auto& v) {
    io.req("request", v.request)
      .req("pinHash", v.pin_hash)
      .req("sources", v.sources)
      .req("findings", v.findings)
      .req("suggestions", v.suggestions)
      .req("unresolved", v.unresolved);
};

} // namespace

namespace media_brief {

namespace {

bool inside_rect(const std::array<double, 4>& inner, const std::array<double, 4>& outer) noexcept {
    const auto [x, y, w, h] = inner;
    const auto [a, b, c, d] = outer;
    return x >= a && y >= b && (x + w > x) && (y + h > y) && (x + w <= a + c) && (y + h <= b + d);
}

bool is_trimmed_nonempty(std::string_view s) noexcept {
    return std::any_of(s.begin(), s.end(), [](unsigned char c) { return c > 0x20; });
}

Result<Source> excerpt(
    const Observation& o,
    const BriefReceipt& r,
    const Source& src,
    const Asset& asset,
    const Scope& s) {
    const auto& v = o.content;
    if (!(r.target == v.target
        && r.source_id == v.source_id
        && src.asset_id == v.asset_id
        && r.asset_id == asset.id
        && r.sha256 == asset.sha256
        && v.sha256 == asset.sha256)) {
        return Result<Source>::err("NEED_EVIDENCE");
    }
    if (auto g = scope_grant(s, Purpose::Evidence, r.id); !g.is_ok()) {
        return Result<Source>::err(g.error());
    }

    const auto [a, b] = v.span_us;
    const auto [start, end] = r.span_us;
    if (!(start <= a && a < b && b <= end)) return Result<Source>::err("INVALID_SPAN");
    if (src.span_us.has_value()) {
        const auto [l, h] = *src.span_us;
        if (!(l <= start && end <= h)) return Result<Source>::err("DENIED");
    }

    switch (src.track) {
        case Medium::Video: {
            bool has_pts = std::any_of(
                r.frame_pts_us.begin(),
                r.frame_pts_us.end(),
                [&](const Nat& p) { return a <= p && p < b; });
            if (!(kaiwu::base::starts_with(asset.mime, "video/")
                && !r.opinion.has_value()
                && !v.indices.has_value()
                && has_pts
                && r.region.has_value())) {
                return Result<Source>::err("NEED_EVIDENCE");
            }
            std::array<double, 4> parent_roi = src.region.value_or(std::array<double, 4>{0.0, 0.0, 1.0, 1.0});
            if (!inside_rect(*r.region, parent_roi)) return Result<Source>::err("DENIED");
            if (!v.region.has_value() || !inside_rect(*v.region, *r.region)) {
                return Result<Source>::err("INVALID_REGION");
            }
            if (v.tone != Tone::Statement && v.tone != Tone::Uncertain) {
                return Result<Source>::err("INVALID_WIRE");
            }
            break;
        }
        case Medium::Audio: {
            if (!(r.has_audio && !src.region.has_value() && !v.region.has_value() && !r.region.has_value())) {
                return Result<Source>::err("NEED_EVIDENCE");
            }
            bool audio_ok = kaiwu::base::starts_with(asset.mime, "audio/")
                ? (r.opinion.has_value() && *r.opinion == v && v.indices.has_value() && !v.indices->empty())
                : (kaiwu::base::starts_with(asset.mime, "video/") && !r.opinion.has_value() && !v.indices.has_value());
            if (!audio_ok) return Result<Source>::err("NEED_EVIDENCE");
            break;
        }
        default:
            return Result<Source>::err("NEED_EVIDENCE");
    }

    Source out = src;
    out.id = o.id;
    out.span_us = v.span_us;
    out.region = v.region;
    return Result<Source>::ok(std::move(out));
}

struct Review {
    std::vector<Id> ids;
    std::set<std::string> values;
    std::set<std::string> corrections;
    std::set<std::string> statements;
    std::set<std::string> excluded;
    bool conflict = false;

    void add(const Observation& o, bool can_suggest) {
        const auto& v = o.content;
        ids.push_back(o.id);
        conflict = conflict || (v.tone != Tone::Statement) || !v.value.has_value();
        if (!v.value.has_value()) return;
        const std::string& val = *v.value;
        values.insert(val);
        if (v.tone == Tone::Negation) excluded.insert(val);
        else if (v.tone == Tone::Correction && can_suggest) corrections.insert(val);
        else if (v.tone == Tone::Statement && can_suggest) statements.insert(val);
    }

    std::optional<std::string> candidate() const {
        if (conflict && corrections.empty()) return std::nullopt;
        const auto& options = corrections.empty() ? statements : corrections;
        if (options.size() != 1) return std::nullopt;
        const auto& only = *options.begin();
        return excluded.count(only) ? std::nullopt : std::optional<std::string>(only);
    }
};

Finding make_finding(
    FindingKind kind,
    const Id& target,
    const std::vector<Id>& ids,
    std::optional<std::string> value) {
    Json tuple = Json::array({Json("B04"), to_json(kind), to_json(target), vec_to_json(ids)});
    return Finding{Id{hash_canonical_value(tuple)}, target, ids, kind, std::move(value), std::nullopt};
}

template <typename Vec>
auto index_by_id(const Vec& items) {
    using Elem = typename Vec::value_type;
    std::unordered_map<std::string_view, const Elem*> map;
    map.reserve(items.size());
    for (const auto& item : items) map.emplace(item.id.value, &item);
    return map;
}

} // namespace

std::string_view to_string(Tone v) { return enum_str(v); }
std::string_view to_string(Decision v) { return enum_str(v); }
Json to_json(Tone v) { return Json(to_string(v)); }
Json to_json(Decision v) { return Json(to_string(v)); }

Json to_json(const BusinessField& v) { return encode_wire(v, kBusinessFieldSchema); }
Json to_json(const MediaContent& v) { return encode_wire(v, kMediaContentSchema); }
Json to_json(const Observation& v) { return encode_wire(v, kObservationSchema); }
Json to_json(const BriefRequest& v) { return encode_wire(v, kBriefRequestSchema); }
Json to_json(const BriefReceipt& v) { return encode_wire(v, kBriefReceiptSchema); }
Json to_json(const BriefCatalog& v) { return encode_wire(v, kBriefCatalogSchema); }
Json to_json(const Suggestion& v) { return encode_wire(v, kSuggestionSchema); }
Json to_json(const MediaBrief& v) { return encode_wire(v, kMediaBriefSchema); }

Result<MediaBrief> build(std::string_view raw, const BriefCatalog& catalog, const Scope& s) {
    auto req_res = decode<BriefRequest>(raw, s);
    if (!req_res.is_ok()) return Result<MediaBrief>::err(req_res.error());
    BriefRequest request = std::move(req_res.value());

    if (auto cat_ok = validate(catalog, s); !cat_ok.is_ok()) {
        return Result<MediaBrief>::err(cat_ok.error());
    }
    if (!(request.identity == catalog.identity && catalog.pin.input_root == request.identity.input_root)) {
        return Result<MediaBrief>::err("RECHECK_REQUIRED");
    }
    if (request.observations.empty() || request.observations.size() != catalog.receipts.size()) {
        return Result<MediaBrief>::err("NEED_EVIDENCE");
    }

    const auto fields = index_by_id(catalog.fields);
    const auto assets = index_by_id(catalog.assets);
    const auto grants = index_by_id(catalog.sources);
    const auto receipts = index_by_id(catalog.receipts);

    std::unordered_map<std::string_view, Review> reviews;
    std::vector<Source> sources;
    std::vector<Finding> findings;

    for (const auto& o : request.observations) {
        const auto& v = o.content;
        auto fit = fields.find(v.target.value);
        auto rit = receipts.find(o.id.value);
        auto sit = grants.find(v.source_id.value);
        auto ait = assets.find(v.asset_id.value);
        if (fit == fields.end() || rit == receipts.end() || sit == grants.end() || ait == assets.end()) {
            return Result<MediaBrief>::err("DANGLING_REF");
        }
        if (grants.count(o.id.value) != 0) return Result<MediaBrief>::err("DUPLICATE_ID");

        auto ex_res = excerpt(o, *rit->second, *sit->second, *ait->second, s);
        if (!ex_res.is_ok()) return Result<MediaBrief>::err(ex_res.error());
        sources.push_back(std::move(ex_res.value()));

        if (!is_trimmed_nonempty(v.quote)
            || (v.value.has_value() && !is_trimmed_nonempty(*v.value))) {
            return Result<MediaBrief>::err("INVALID_WIRE");
        }
        if (fit->second->allowed_values.has_value() && v.value.has_value()) {
            const auto& opts = *fit->second->allowed_values;
            if (std::find(opts.begin(), opts.end(), *v.value) == opts.end()) {
                return Result<MediaBrief>::err("INVALID_BUSINESS_VALUE");
            }
        }
        std::optional<std::string> observed =
            (v.tone == Tone::Statement || v.tone == Tone::Correction) ? v.value : std::nullopt;
        findings.push_back(make_finding(FindingKind::Observed, v.target, {o.id}, std::move(observed)));
        reviews[v.target.value].add(o, rit->second->can_suggest && sit->second->track == Medium::Audio);
    }

    std::vector<Suggestion> suggestions;
    std::vector<Id> unresolved;
    for (const auto& f : catalog.fields) {
        auto it = reviews.find(f.id.value);
        if (it == reviews.end()) continue;
        Review review = std::move(it->second);
        reviews.erase(it);
        if (f.current.has_value()) review.values.insert(*f.current);
        auto candidate = review.candidate();
        findings.push_back(make_finding(FindingKind::Inferred, f.id, review.ids, candidate));
        if (review.conflict || review.values.size() > 1) {
            findings.push_back(make_finding(FindingKind::Conflict, f.id, review.ids, std::nullopt));
        }
        unresolved.push_back(f.id);
        suggestions.push_back(Suggestion{
            f.id, f.object_id, std::move(review.ids), f.current, std::move(candidate), Decision::Pending,
        });
    }

    std::string pin_digest = hash_canonical_value(to_json(catalog.pin));
    Hash pin_hash{pin_digest.substr(std::string_view("sha256:").size())};

    MediaBrief brief{
        std::move(request), std::move(pin_hash), std::move(sources),
        std::move(findings), std::move(suggestions), std::move(unresolved),
    };
    if (auto brief_ok = validate(brief, s); !brief_ok.is_ok()) {
        return Result<MediaBrief>::err(brief_ok.error());
    }
    return Result<MediaBrief>::ok(std::move(brief));
}

Result<MediaBrief> reopen(
    std::string_view saved,
    std::string_view original,
    const BriefCatalog& catalog,
    const Scope& scope) {
    auto expected = build(original, catalog, scope);
    if (!expected.is_ok()) return expected;
    auto actual = decode<MediaBrief>(saved, scope);
    if (!actual.is_ok()) return actual;
    return (actual.value() == expected.value())
        ? expected
        : Result<MediaBrief>::err("RECHECK_REQUIRED");
}

} // namespace media_brief

template <> Result<media_brief::BusinessField> from_wire_json<media_brief::BusinessField>(const Json& j) { return decode_wire<media_brief::BusinessField>(j, kBusinessFieldSchema); }
template <> Result<media_brief::MediaContent> from_wire_json<media_brief::MediaContent>(const Json& j) { return decode_wire<media_brief::MediaContent>(j, kMediaContentSchema); }
template <> Result<media_brief::Observation> from_wire_json<media_brief::Observation>(const Json& j) { return decode_wire<media_brief::Observation>(j, kObservationSchema); }
template <> Result<media_brief::BriefRequest> from_wire_json<media_brief::BriefRequest>(const Json& j) { return decode_wire<media_brief::BriefRequest>(j, kBriefRequestSchema); }
template <> Result<media_brief::BriefReceipt> from_wire_json<media_brief::BriefReceipt>(const Json& j) { return decode_wire<media_brief::BriefReceipt>(j, kBriefReceiptSchema); }
template <> Result<media_brief::BriefCatalog> from_wire_json<media_brief::BriefCatalog>(const Json& j) { return decode_wire<media_brief::BriefCatalog>(j, kBriefCatalogSchema); }
template <> Result<media_brief::Suggestion> from_wire_json<media_brief::Suggestion>(const Json& j) { return decode_wire<media_brief::Suggestion>(j, kSuggestionSchema); }
template <> Result<media_brief::MediaBrief> from_wire_json<media_brief::MediaBrief>(const Json& j) { return decode_wire<media_brief::MediaBrief>(j, kMediaBriefSchema); }

template <>
Result<void> validate<media_brief::BusinessField>(const media_brief::BusinessField& v, const Scope& s) {
    return validate_fields(s, v.id, v.object_id);
}

template <>
Result<void> validate<media_brief::MediaContent>(const media_brief::MediaContent& v, const Scope& s) {
    return validate_fields(s, v.asset_id, v.source_id, v.sha256, v.span_us, v.target, v.indices, v.region);
}

template <>
Result<void> validate<media_brief::Observation>(const media_brief::Observation& v, const Scope& s) {
    return validate_fields(s, v.id, v.content);
}

template <>
Result<void> validate<media_brief::BriefRequest>(const media_brief::BriefRequest& v, const Scope& s) {
    if (auto r = validate(v.identity, s); !r) return r;
    return validate_vec_keyed(v.observations, s, [](const media_brief::Observation& o) -> const Id& { return o.id; });
}

template <>
Result<void> validate<media_brief::BriefReceipt>(const media_brief::BriefReceipt& v, const Scope& s) {
    return validate_fields(
        s, v.id, v.target, v.source_id, v.asset_id, v.sha256,
        v.span_us, v.frame_pts_us, v.region, v.opinion);
}

template <>
Result<void> validate<media_brief::BriefCatalog>(const media_brief::BriefCatalog& v, const Scope& s) {
    auto id_of = [](const auto& a) -> const Id& { return a.id; };
    if (auto r = validate_fields(s, v.identity, v.pin); !r) return r;
    if (auto r = validate_vec_keyed(v.assets, s, id_of); !r) return r;
    if (auto r = validate_vec_keyed(v.sources, s, id_of); !r) return r;
    if (auto r = validate_vec_keyed(v.fields, s, id_of); !r) return r;
    return validate_vec_keyed(v.receipts, s, id_of);
}

template <>
Result<void> validate<media_brief::Suggestion>(const media_brief::Suggestion& v, const Scope& s) {
    if (auto r = validate_fields(s, v.id, v.object_id); !r) return r;
    return validate_id_vec(v.source_ids, s);
}

template <>
Result<void> validate<media_brief::MediaBrief>(const media_brief::MediaBrief& v, const Scope& s) {
    auto id_of = [](const auto& a) -> const Id& { return a.id; };
    if (auto r = validate_fields(s, v.request, v.pin_hash); !r) return r;
    if (auto r = validate_vec_keyed(v.sources, s, id_of); !r) return r;
    if (auto r = validate_vec_keyed(v.findings, s, id_of); !r) return r;
    if (auto r = validate_vec_keyed(v.suggestions, s, id_of); !r) return r;
    return validate_id_vec(v.unresolved, s);
}

Result<GraphicProject> GraphicProject::reopen_brief(
    std::string_view raw,
    std::string_view original,
    const media_brief::BriefCatalog& catalog,
    const std::vector<FieldBinding>& bindings,
    const Scope& scope) {
    auto doc_res = decode<GraphicProject>(raw, scope);
    if (!doc_res.is_ok()) return doc_res;
    GraphicProject doc = std::move(doc_res.value());

    auto brief_res = media_brief::build(original, catalog, scope);
    if (!brief_res.is_ok()) return Result<GraphicProject>::err(brief_res.error());
    const auto& brief = brief_res.value();

    const auto& p = doc.project;
    std::unordered_map<std::string_view, std::string_view> owners;
    for (const auto& f : catalog.fields) owners.emplace(f.id.value, f.object_id.value);

    bool bindings_match_owners = std::all_of(
        bindings.begin(),
        bindings.end(),
        [&](const FieldBinding& b) {
            auto it = owners.find(b.id.value);
            return it != owners.end() && it->second == b.object_id.value;
        });

    if (!(doc.bindings == bindings
        && bindings_match_owners
        && p.identity == brief.request.identity
        && p.pin_hash == brief.pin_hash
        && p.assets == catalog.assets
        && p.sources == brief.sources
        && p.findings == brief.findings
        && p.unresolved == brief.unresolved)) {
        return Result<GraphicProject>::err("RECHECK_REQUIRED");
    }
    return Result<GraphicProject>::ok(std::move(doc));
}

} // namespace kaiwu::contracts::v37
