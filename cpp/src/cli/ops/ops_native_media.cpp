#include "cli/ops/ops_native_media.hpp"

#include "base/crypto.hpp"
#include "base/proc.hpp"
#include "cli/ops/ops_util.hpp"
#include "media/media.hpp"

#include <algorithm>
#include <cmath>
#include <set>

namespace kaiwu::cli::ops {

namespace fs = std::filesystem;
using kaiwu::base::Json;
using namespace kaiwu::contracts::v37;
using namespace kaiwu::contracts::v37::media_brief;
using namespace kaiwu::server::security;

namespace {

template <typename T>
void check_v37(const Result<T>& r) {
    if (!r.is_ok()) throw_op(r.error());
}

Json to_json_review(const MediaReview& r) {
    return Json::object({
        {"field", to_json(r.field)},
        {"picture", r.picture.has_value() ? to_json(*r.picture) : Json(nullptr)},
        {"sound", r.sound.has_value() ? to_json(*r.sound) : Json(nullptr)},
        {"span", Json::array({to_json(r.span[0]), to_json(r.span[1])})},
        {"rounds", Json(static_cast<uint64_t>(r.rounds))},
    });
}

struct MediaTurn {
    std::string id;
    Nat input{0};
    Nat output{0};
    Hash request;
    Hash response;
};

struct MediaReadProof {
    std::array<Nat, 2> span{Nat{0}, Nat{0}};
    std::vector<Nat> pts;
    bool audio = false;
    std::optional<std::array<double, 4>> region;
    std::optional<Json> call;
};

struct MediaReply {
    std::vector<MediaReadProof> reads;
    std::string answer;
};

struct MediaNote {
    Medium track = Medium::Video;
    std::array<Nat, 2> span_us{Nat{0}, Nat{0}};
    std::optional<std::array<double, 4>> region;
    std::string quote;
    std::optional<std::string> value;
    Tone tone = Tone::Statement;
};

struct MediaAudit {
    Id job;
    std::vector<MediaTurn> turns;
    std::vector<MediaReadProof> reads;
    std::vector<BriefReceipt> receipts;
};

Json to_json_turn(const MediaTurn& t) {
    return Json::object({
        {"id", Json(t.id)},
        {"input", to_json(t.input)},
        {"output", to_json(t.output)},
        {"request", to_json(t.request)},
        {"response", to_json(t.response)},
    });
}

MediaTurn parse_turn(const Json& j) {
    ensure_op(j.is_object(), "RECONCILE");
    const auto& obj = j.as_object();
    auto req = [&](std::string_view k) -> const Json& {
        const Json* p = obj.get(k);
        ensure_op(p != nullptr, "RECONCILE");
        return *p;
    };
    ensure_op(req("id").is_string(), "RECONCILE");
    auto in = from_wire_json<Nat>(req("input"));
    auto out = from_wire_json<Nat>(req("output"));
    auto rqh = from_wire_json<Hash>(req("request"));
    auto rsh = from_wire_json<Hash>(req("response"));
    ensure_op(in.is_ok() && out.is_ok() && rqh.is_ok() && rsh.is_ok(), "RECONCILE");
    return MediaTurn{
        req("id").as_string(),
        in.value(),
        out.value(),
        std::move(rqh.value()),
        std::move(rsh.value()),
    };
}

Json to_json_read_proof(const MediaReadProof& r) {
    Json::Array pts;
    pts.reserve(r.pts.size());
    for (const auto& p : r.pts) pts.push_back(to_json(p));
    Json reg = Json(nullptr);
    if (r.region.has_value()) {
        reg = Json::array({
            Json((*r.region)[0]),
            Json((*r.region)[1]),
            Json((*r.region)[2]),
            Json((*r.region)[3]),
        });
    }
    return Json::object({
        {"span", Json::array({to_json(r.span[0]), to_json(r.span[1])})},
        {"pts", Json(std::move(pts))},
        {"audio", Json(r.audio)},
        {"region", std::move(reg)},
        {"call", r.call.has_value() ? *r.call : Json(nullptr)},
    });
}

MediaReadProof parse_read_proof(const Json& j) {
    ensure_op(j.is_object(), "RECONCILE");
    const auto& obj = j.as_object();
    const Json* sp = obj.get("span");
    const Json* pt = obj.get("pts");
    const Json* au = obj.get("audio");
    ensure_op(sp && sp->is_array() && sp->size() == 2 && pt && pt->is_array() && au && au->is_bool(), "RECONCILE");
    auto s0 = from_wire_json<Nat>(sp->at(0));
    auto s1 = from_wire_json<Nat>(sp->at(1));
    ensure_op(s0.is_ok() && s1.is_ok(), "RECONCILE");

    MediaReadProof out;
    out.span = {s0.value(), s1.value()};
    out.audio = au->as_bool();
    for (const auto& p : pt->as_array()) {
        auto pn = from_wire_json<Nat>(p);
        ensure_op(pn.is_ok(), "RECONCILE");
        out.pts.push_back(pn.value());
    }
    if (const Json* rg = obj.get("region"); rg && !rg->is_null()) {
        ensure_op(rg->is_array() && rg->size() == 4, "RECONCILE");
        std::array<double, 4> arr{};
        for (size_t i = 0; i < 4; ++i) {
            auto d = rg->at(i).try_double();
            ensure_op(d.has_value() && std::isfinite(*d), "RECONCILE");
            arr[i] = *d;
        }
        out.region = arr;
    }
    if (const Json* cl = obj.get("call"); cl && !cl->is_null()) {
        out.call = *cl;
    }
    return out;
}

MediaReply parse_reply(const Json& j) {
    ensure_op(j.is_object(), "RECONCILE");
    const Json* rds = j.get("reads");
    const Json* ans = j.get("answer");
    ensure_op(rds && rds->is_array() && ans && ans->is_string(), "RECONCILE");
    MediaReply r;
    for (const auto& item : rds->as_array()) {
        r.reads.push_back(parse_read_proof(item));
    }
    r.answer = ans->as_string();
    return r;
}

Json to_json_audit(const MediaAudit& a) {
    Json::Array turns, reads, receipts;
    for (const auto& t : a.turns) turns.push_back(to_json_turn(t));
    for (const auto& r : a.reads) reads.push_back(to_json_read_proof(r));
    for (const auto& c : a.receipts) receipts.push_back(to_json(c));
    return Json::object({
        {"job", to_json(a.job)},
        {"turns", Json(std::move(turns))},
        {"reads", Json(std::move(reads))},
        {"receipts", Json(std::move(receipts))},
    });
}

MediaAudit parse_audit(const Json& j) {
    ensure_op(j.is_object(), "NEED_EVIDENCE");
    const auto& obj = j.as_object();
    const Json* jp = obj.get("job");
    const Json* tp = obj.get("turns");
    const Json* rp = obj.get("reads");
    const Json* cp = obj.get("receipts");
    ensure_op(jp && tp && tp->is_array() && rp && rp->is_array() && cp && cp->is_array(), "NEED_EVIDENCE");
    auto jid = from_wire_json<Id>(*jp);
    ensure_op(jid.is_ok(), "NEED_EVIDENCE");
    MediaAudit a;
    a.job = std::move(jid.value());
    for (const auto& t : tp->as_array()) a.turns.push_back(parse_turn(t));
    for (const auto& r : rp->as_array()) a.reads.push_back(parse_read_proof(r));
    for (const auto& c : cp->as_array()) {
        auto cr = from_wire_json<BriefReceipt>(c);
        ensure_op(cr.is_ok(), "NEED_EVIDENCE");
        a.receipts.push_back(std::move(cr.value()));
    }
    return a;
}

Medium parse_medium(const Json& j) {
    ensure_op(j.is_string(), "INVALID_WIRE");
    const auto& s = j.as_string();
    if (s == "video") return Medium::Video;
    if (s == "audio") return Medium::Audio;
    if (s == "image") return Medium::Image;
    if (s == "text") return Medium::Text;
    throw_op("INVALID_WIRE");
}

Tone parse_tone(const Json& j) {
    ensure_op(j.is_string(), "INVALID_WIRE");
    const auto& s = j.as_string();
    if (s == "statement") return Tone::Statement;
    if (s == "negation") return Tone::Negation;
    if (s == "correction") return Tone::Correction;
    if (s == "uncertain") return Tone::Uncertain;
    throw_op("INVALID_WIRE");
}

MediaNote parse_note(const Json& j) {
    ensure_op(j.is_object(), "INVALID_WIRE");
    const auto& obj = j.as_object();
    static const std::set<std::string_view> kAllowed = {
        "track", "spanUs", "region", "quote", "value", "tone"};
    for (const auto& [k, _] : obj) {
        ensure_op(kAllowed.count(k) != 0, "INVALID_WIRE");
    }
    auto req = [&](std::string_view k) -> const Json& {
        const Json* p = obj.get(k);
        ensure_op(p != nullptr, "INVALID_WIRE");
        return *p;
    };
    MediaNote n;
    n.track = parse_medium(req("track"));
    const Json& sp = req("spanUs");
    ensure_op(sp.is_array() && sp.size() == 2, "INVALID_WIRE");
    auto s0 = from_wire_json<Nat>(sp.at(0));
    auto s1 = from_wire_json<Nat>(sp.at(1));
    ensure_op(s0.is_ok() && s1.is_ok(), "INVALID_WIRE");
    n.span_us = {s0.value(), s1.value()};

    if (const Json* rg = obj.get("region"); rg && !rg->is_null()) {
        ensure_op(rg->is_array() && rg->size() == 4, "INVALID_WIRE");
        std::array<double, 4> arr{};
        for (size_t i = 0; i < 4; ++i) {
            auto d = rg->at(i).try_double();
            ensure_op(d.has_value() && std::isfinite(*d), "INVALID_WIRE");
            arr[i] = *d;
        }
        n.region = arr;
    }

    const Json& qj = req("quote");
    ensure_op(qj.is_string(), "INVALID_WIRE");
    n.quote = qj.as_string();

    const Json& vj = req("value");
    if (!vj.is_null()) {
        ensure_op(vj.is_string(), "INVALID_WIRE");
        n.value = vj.as_string();
    }
    n.tone = parse_tone(req("tone"));
    return n;
}

std::array<double, 4> rotate_region_original(std::array<double, 4> region, uint16_t rotation) {
    for (uint16_t step = 0; step < rotation / 90u; ++step) {
        double x = region[0];
        double y = region[1];
        double w = region[2];
        double h = region[3];
        region = {1.0 - (y + h), x, h, w};
    }
    return region;
}

bool region_inside(std::array<double, 4> inner, std::array<double, 4> bounds) {
    double x = inner[0], y = inner[1], w = inner[2], h = inner[3];
    double a = bounds[0], b = bounds[1], c = bounds[2], d = bounds[3];
    return x >= a && y >= b && x + w > x && y + h > y && x + w <= a + c && y + h <= b + d;
}

Id native_audit_id(const Id& job_id) {
    return Id{"native-" + job_id.value};
}

MediaReply run_exchange(
    const MediaAccount& account,
    const Json& header,
    const std::vector<uint8_t>& data,
    std::vector<MediaTurn>& turns) {
    kaiwu::base::ProcessOptions opts;
    opts.executable = account.python;
    opts.args = {"-I", "-B", "-c", std::string(kaiwu::media::RESPONSES_CLIENT)};
    opts.inherit_env = true;
    opts.timeout_ms = 120000;
    opts.hide_window = true;

    std::string header_line = kaiwu::base::dump_json(header) + "\n";
    opts.stdin_data.reserve(header_line.size() + data.size());
    opts.stdin_data.append(header_line);
    opts.stdin_data.append(reinterpret_cast<const char*>(data.data()), data.size());

    auto res = kaiwu::base::run_process(opts);
    const bool ok = res.ok();
    const std::string& out = res.stdout_str;
    ensure_op(out.size() <= (16u << 20), "RECONCILE");

    std::vector<std::string_view> lines;
    size_t pos = 0;
    while (pos < out.size()) {
        size_t nl = out.find('\n', pos);
        size_t end = (nl == std::string::npos) ? out.size() : nl;
        std::string_view line(out.data() + pos, end - pos);
        if (!line.empty() && line.back() == '\r') line.remove_suffix(1);
        lines.push_back(line);
        if (nl == std::string::npos) break;
        pos = nl + 1;
    }

    for (size_t i = 0; i < lines.size(); ++i) {
        auto parsed = kaiwu::base::try_parse_json(lines[i]);
        ensure_op(parsed.has_value(), "RECONCILE");
        if (ok && i + 1 == lines.size()) {
            ensure_op(!turns.empty(), "NEED_EVIDENCE");
            return parse_reply(*parsed);
        }
        turns.push_back(parse_turn(*parsed));
    }
    throw_op("RECONCILE");
}

std::pair<std::vector<Observation>, std::vector<BriefReceipt>> map_media_answer(
    const MediaReview& r,
    const Asset& asset,
    uint16_t rotation,
    const Id& job_id,
    const MediaReply& reply,
    const Scope& scope) {
    const bool standalone = !r.picture.has_value();
    auto parsed = kaiwu::base::try_parse_json(reply.answer);
    ensure_op(parsed.has_value() && parsed->is_array(), "INVALID_WIRE");
    const auto& arr = parsed->as_array();
    ensure_op(!arr.empty() && arr.size() <= 128, "NEED_EVIDENCE");

    std::vector<Observation> observations;
    std::vector<BriefReceipt> receipts;
    std::set<std::string> seen_obs_ids;
    std::set<std::string> seen_rcpt_ids;

    for (const auto& item : arr) {
        MediaNote note = parse_note(item);
        check_v37(validate(note.span_us[0], scope));
        check_v37(validate(note.span_us[1], scope));

        uint64_t offset = standalone ? r.span[0].value : 0u;
        Nat a{note.span_us[0].value + offset};
        Nat b{note.span_us[1].value + offset};
        ensure_op(r.span[0] <= a && a < b && b <= r.span[1], "INVALID_SPAN");

        bool value_ok = !note.value.has_value() ||
            (!is_blank_utf8(*note.value) &&
             (!r.field.allowed_values.has_value() ||
              std::find(r.field.allowed_values->begin(), r.field.allowed_values->end(), *note.value) !=
                  r.field.allowed_values->end()));
        ensure_op(!is_blank_utf8(note.quote) && value_ok, "INVALID_WIRE");

        bool visual = (note.track == Medium::Video);
        const Source* src = nullptr;
        if (note.track == Medium::Video &&
            (note.tone == Tone::Statement || note.tone == Tone::Uncertain) &&
            r.picture.has_value()) {
            src = &(*r.picture);
        } else if (note.track == Medium::Audio && !note.region.has_value() && r.sound.has_value()) {
            src = &(*r.sound);
        }
        ensure_op(src != nullptr, "DENIED");

        const MediaReadProof* matched_read = nullptr;
        for (const auto& rd : reply.reads) {
            if (!(rd.span[0] <= a && b <= rd.span[1])) continue;
            if (visual) {
                bool has_pts = std::any_of(rd.pts.begin(), rd.pts.end(), [&](const Nat& t) {
                    return a <= t && t < b;
                });
                bool reg_ok = note.region.has_value() && rd.region.has_value() &&
                              region_inside(*note.region, *rd.region);
                if (has_pts && reg_ok) {
                    matched_read = &rd;
                    break;
                }
            } else if (rd.audio) {
                matched_read = &rd;
                break;
            }
        }
        ensure_op(matched_read != nullptr, "NEED_EVIDENCE");

        MediaContent content;
        content.asset_id = asset.id;
        content.source_id = src->id;
        content.sha256 = asset.sha256;
        content.span_us = {a, b};
        content.target = r.field.id;
        content.quote = std::move(note.quote);
        content.value = std::move(note.value);
        content.tone = note.tone;
        if (standalone) {
            content.indices = std::vector<Nat>{Nat{0}};
        }
        if (note.region.has_value()) {
            content.region = rotate_region_original(*note.region, rotation);
        }

        bool dup = std::any_of(observations.begin(), observations.end(), [&](const Observation& o) {
            return o.content == content;
        });
        if (dup) continue;

        Id id{canonical_digest_hex(Json::array({to_json(job_id), to_json(content)}))};

        BriefReceipt rcpt;
        rcpt.id = id;
        rcpt.target = content.target;
        rcpt.source_id = src->id;
        rcpt.asset_id = asset.id;
        rcpt.sha256 = asset.sha256;
        rcpt.span_us = matched_read->span;
        rcpt.can_suggest = standalone;
        rcpt.frame_pts_us = matched_read->pts;
        rcpt.has_audio = matched_read->audio;
        if (visual && matched_read->region.has_value()) {
            rcpt.region = rotate_region_original(*matched_read->region, rotation);
        }
        if (standalone) {
            rcpt.opinion = content;
        }

        Observation obs{id, std::move(content)};
        check_v37(validate(obs, scope));
        check_v37(validate(rcpt, scope));
        ensure_op(seen_obs_ids.insert(obs.id.value).second, "DUPLICATE_ID");
        ensure_op(seen_rcpt_ids.insert(rcpt.id.value).second, "DUPLICATE_ID");
        observations.push_back(std::move(obs));
        receipts.push_back(std::move(rcpt));
    }

    return {std::move(observations), std::move(receipts)};
}

} // namespace

void MediaReview::check(const Scope& scope) const {
    check_v37(validate(span[0], scope));
    check_v37(validate(span[1], scope));
    check_v37(validate(field, scope));
    if (picture.has_value()) check_v37(validate(*picture, scope));
    if (sound.has_value()) check_v37(validate(*sound, scope));
    ensure_op(span[0] < span[1], "INVALID_SPAN");
    ensure_op(rounds >= 1 && rounds <= 8, "MEDIA_LIMIT");
    if (!picture.has_value()) {
        ensure_op(rounds == 1 && sound.has_value(), "INVALID_WIRE");
    }
    if (picture.has_value() && sound.has_value()) {
        ensure_op(picture->id != sound->id && picture->asset_id == sound->asset_id, "DENIED");
    }
    for (const auto* src : {picture ? &(*picture) : nullptr, sound ? &(*sound) : nullptr}) {
        if (!src) continue;
        if (src->span_us.has_value()) {
            ensure_op((*src->span_us)[0] <= span[0] && span[1] <= (*src->span_us)[1], "DENIED");
        }
    }
}

Hash MediaPrepared::payload_ref() const {
    return Hash{canonical_digest_hex(to_json(delivery_))};
}

MediaPrepared media_prepare(
    const StudioLedger& ledger,
    const Scope& scope,
    const fs::path& python,
    MediaReview review) {
    review.check(scope);
    const Source* src = review.picture ? &(*review.picture)
                                       : (review.sound ? &(*review.sound) : nullptr);
    ensure_op(src != nullptr, "DENIED");

    auto [asset_ptr, bytes] = ledger.read_asset(scope, src->asset_id);
    uint64_t a = review.span[0].value;
    uint64_t b = review.span[1].value;

    std::vector<uint8_t> data;
    Nat quantity{0};
    uint16_t rotation = 0;

    if (review.picture.has_value()) {
        auto do_video_read = [&](kaiwu::media::video::Request req) -> kaiwu::media::video::Decoded {
            kaiwu::media::video::Input vin;
            vin.asset = asset_ptr;
            vin.video = &(*review.picture);
            vin.audio = review.sound ? &(*review.sound) : nullptr;
            vin.bytes = &bytes;

            kaiwu::media::video::Call call;
            call.call_id = Id{"review"};
            call.video_id = asset_ptr->id;
            call.request = std::move(req);

            auto res = kaiwu::media::video::read(python, scope, vin, std::move(call));
            if (!res.is_ok()) throw_op(res.error());
            return std::move(res.value().output);
        };

        kaiwu::media::video::Request meta_req;
        meta_req.kind = kaiwu::media::video::Request::Kind::Metadata;
        auto meta = do_video_read(std::move(meta_req)).metadata;
        ensure_op(
            meta.source_fps.has_value() && std::isfinite(*meta.source_fps) && *meta.source_fps > 0.0 &&
                std::max(meta.width, meta.height) <= 8192u,
            "CAPABILITY_GAP");
        ensure_op(meta.duration_us.has_value() && b <= meta.duration_us->value, "INVALID_SPAN");

        kaiwu::media::video::Request clip_req;
        clip_req.kind = kaiwu::media::video::Request::Kind::Clip;
        clip_req.start_seconds = static_cast<double>(a) / 1e6;
        clip_req.end_seconds = static_cast<double>(b) / 1e6;
        clip_req.region = {0.0, 0.0, 1.0, 1.0};
        clip_req.max_edge = 8192u;
        clip_req.modalities = review.sound.has_value()
            ? kaiwu::media::video::Modalities::Both
            : kaiwu::media::video::Modalities::Video;

        auto clip = do_video_read(std::move(clip_req));
        ensure_op(
            !clip.frames.empty() && clip.clip.has_value() && clip.clip->span_us == review.span,
            "INVALID_SPAN");
        rotation = meta.rotation;
        clip.metadata = meta;
        uint64_t count = static_cast<uint64_t>(clip.frames.size()) + (clip.audio.has_value() ? 1u : 0u);
        std::string s = kaiwu::base::dump_json(kaiwu::media::video::to_json(clip));
        data.assign(
            reinterpret_cast<const uint8_t*>(s.data()),
            reinterpret_cast<const uint8_t*>(s.data()) + s.size());
        quantity = Nat{count};
    } else {
        Source granted = *src;
        granted.span_us = review.span;
        auto rec_res = kaiwu::media::audio::read(python, scope, *asset_ptr, granted, bytes, 0, 0);
        if (!rec_res.is_ok()) throw_op(rec_res.error());
        const auto& rec = rec_res.value();
        ensure_op(rec.segments().size() == 1, "MEDIA_LIMIT");
        review.span = {Nat{rec.segments()[0].span_us[0]}, Nat{rec.segments()[0].span_us[1]}};
        auto pcm_res = rec.transport_segment(0);
        if (!pcm_res.is_ok()) throw_op(pcm_res.error());
        data = std::move(pcm_res.value());
        quantity = Nat{1};
    }

    Hash params_hash{canonical_digest_hex(Json::array({
        Json("MEDIA-1"),
        to_json_review(review),
        Json(kaiwu::base::sha256_hex(kaiwu::media::RESPONSES_CLIENT)),
    }))};

    Delivery delivery = Delivery::make_clip(
        asset_ptr->sha256,
        review.span,
        Hash{kaiwu::base::sha256_hex(data)},
        quantity,
        std::move(params_hash));

    MediaPrepared out;
    out.review_ = std::move(review);
    out.asset_ = *asset_ptr;
    out.data_ = std::move(data);
    out.rotation_ = rotation;
    out.delivery_ = std::move(delivery);
    return out;
}

JobRecord media_send(
    StudioLedger& ledger,
    OutboundOrigin origin,
    const Scope& scope,
    const JobRequest& req,
    const MediaPrepared& p,
    const MediaAccount& account) {
    check_v37(require_operator(origin));
    ensure_op(
        req.provider == "openai" && req.model == "gpt-6.3-astra" && req.account_ref == account.id,
        "CAPABILITY_GAP");
    bool bearer_ok = !account.bearer.empty();
    for (unsigned char c : account.bearer) {
        if (c < 0x21 || c > 0x7E) bearer_ok = false;
    }
    ensure_op(account.python.is_absolute() && bearer_ok, "CAPABILITY_GAP");
    p.review_.check(scope);
    ensure_op(
        req.inputs.size() == 1 && req.inputs[0] == p.asset_.id &&
            *ledger.read_asset(scope, p.asset_.id).first == p.asset_ &&
            req.command.payload_ref == p.payload_ref(),
        "DENIED");

    const Id& req_id = req.command.request_id;
    std::vector<MediaTurn> turns;
    std::optional<MediaReply> reply;
    std::optional<Time> expiry;

    bool sent_ok = false;
    std::optional<JobRecord> sent_record;
    std::string sent_err;

    try {
        sent_record = ledger.send_media(
            origin,
            scope,
            req,
            p.data_,
            account.quote,
            [&](const Job& job, const OutboundTerms& terms, const std::vector<uint8_t>& bytes) -> JobReceipt {
                ensure_op(terms.delivery == p.delivery_, "DENIED");
                expiry = terms.retention_until;
                ensure_op(terms.delivery.kind == Delivery::Kind::Clip, "DENIED");
                auto exp = parse_rfc3339(terms.retention_until.value);
                ensure_op(exp.has_value(), "INVALID_WIRE");

                Json header = Json::object({
                    {"job", to_json(job.id)},
                    {"span", Json::array({to_json(p.review_.span[0]), to_json(p.review_.span[1])})},
                    {"quantity", to_json(terms.delivery.quantity)},
                    {"video", Json(p.review_.picture.has_value())},
                    {"key", Json(account.bearer)},
                    {"rounds", Json(static_cast<uint64_t>(p.review_.rounds))},
                    {"target", to_json(p.review_.field.id)},
                    {"expires", Json(exp->unix_seconds)},
                });
                reply = run_exchange(account, header, bytes, turns);
                ensure_op(!turns.empty(), "NEED_EVIDENCE");
                return JobReceipt{turns.back().id, {}};
            });
        sent_ok = true;
    } catch (const StudioOpError& e) {
        sent_err = e.code;
    }

    if (turns.empty()) {
        if (sent_ok && sent_record.has_value()) return std::move(*sent_record);
        throw_op(sent_err.empty() ? "RECONCILE" : sent_err);
    }

    JobRecord record = ledger.inspect(scope, req_id);
    const Id& job_id = record.job.id;

    auto make_derived = [&](Id id, const std::vector<uint8_t>& bytes) -> Asset {
        Asset a = p.asset_;
        a.id = std::move(id);
        a.bytes = Nat{static_cast<uint64_t>(bytes.size())};
        a.sha256 = Hash{kaiwu::base::sha256_hex(bytes)};
        a.mime = "application/json";
        a.scope = {req.scope_ref};
        a.retention_until = expiry;
        return a;
    };

    std::vector<Observation> observations;
    std::vector<BriefReceipt> receipts;
    if (reply.has_value()) {
        try {
            auto mapped = map_media_answer(p.review_, p.asset_, p.rotation_, job_id, *reply, scope);
            observations = std::move(mapped.first);
            receipts = std::move(mapped.second);
        } catch (...) {
            observations.clear();
            receipts.clear();
        }
    }

    try {
        uint64_t in_total = 0;
        uint64_t out_total = 0;
        for (const auto& t : turns) {
            in_total += t.input.value;
            out_total += t.output.value;
        }
        Nat input_units{in_total};
        Nat output_units{out_total};
        check_v37(validate(input_units, scope));
        check_v37(validate(output_units, scope));

        MediaAudit audit;
        audit.job = job_id;
        audit.turns = std::move(turns);
        audit.reads = reply.has_value() ? std::move(reply->reads) : std::vector<MediaReadProof>{};
        audit.receipts = std::move(receipts);

        std::string proof_str = kaiwu::base::dump_json(to_json_audit(audit));
        std::vector<uint8_t> proof(
            reinterpret_cast<const uint8_t*>(proof_str.data()),
            reinterpret_cast<const uint8_t*>(proof_str.data()) + proof_str.size());
        Asset audit_asset = make_derived(native_audit_id(job_id), proof);
        Id ref_id{audit_asset.sha256.value};

        ledger.import_asset(scope, audit_asset, proof);
        ledger.account(
            scope,
            req_id,
            JobUsage{ref_id, input_units, output_units, Nat{0}, Charge::Unknown});

        ensure_op(sent_ok && !observations.empty(), "RECONCILE");
        Json::Array obs_arr;
        for (const auto& o : observations) obs_arr.push_back(to_json(o));
        std::string obs_str = kaiwu::base::dump_json(Json(std::move(obs_arr)));
        std::vector<uint8_t> obs_bytes(
            reinterpret_cast<const uint8_t*>(obs_str.data()),
            reinterpret_cast<const uint8_t*>(obs_str.data()) + obs_str.size());
        Asset obs_asset = make_derived(Id{"observations-" + job_id.value}, obs_bytes);
        ledger.receive(scope, req_id, {{std::move(obs_asset), std::move(obs_bytes)}});
    } catch (...) {
        ledger.interrupt(scope, req_id, Id{"UNVERIFIED_OUTPUT"});
        throw_op("RECONCILE");
    }

    return ledger.inspect(scope, req_id);
}

std::pair<std::vector<Observation>, std::vector<BriefReceipt>> media_reopen(
    const StudioLedger& ledger,
    const Scope& scope,
    const JobRequest& req) {
    check_v37(validate(req.command, scope));
    ensure_op(req.command.approval_ref.has_value(), "DENIED");
    const Id& approval = *req.command.approval_ref;

    auto hist = ledger.outbound_history(scope.project_id);
    const OutboundEvent* grant = nullptr;
    for (auto it = hist.rbegin(); it != hist.rend(); ++it) {
        if ((*it)->approval_ref == approval) {
            grant = *it;
            break;
        }
    }
    ensure_op(grant != nullptr && grant->decision.is_granted, "DENIED");
    ensure_op(
        grant->decision.request == req &&
            req.inputs.size() == 1 &&
            canonical_digest_hex(to_json(grant->decision.terms.delivery)) == req.command.payload_ref.value,
        "DENIED");

    const Asset* source = ledger.read_asset(scope, req.inputs[0]).first;
    check_v37(grant->decision.terms.validate_grant(scope, req.command, req.scope_ref, source));

    const JobRecord& r = ledger.inspect(scope, req.command.request_id);
    ensure_op(
        r.request == req &&
            r.job.state == JobState::Received &&
            r.outputs.size() == 1 &&
            req.provider == "openai" &&
            req.model == "gpt-6.3-astra",
        "NEED_EVIDENCE");

    auto [audit_asset, audit_bytes] = ledger.read_asset(scope, native_audit_id(r.job.id));
    auto audit_j = kaiwu::base::try_parse_json(
        std::string_view(reinterpret_cast<const char*>(audit_bytes.data()), audit_bytes.size()));
    ensure_op(audit_j.has_value(), "NEED_EVIDENCE");
    MediaAudit audit = parse_audit(*audit_j);

    auto [out_asset, out_bytes] = ledger.read_asset(scope, r.outputs[0]);
    auto obs_j = kaiwu::base::try_parse_json(
        std::string_view(reinterpret_cast<const char*>(out_bytes.data()), out_bytes.size()));
    ensure_op(obs_j.has_value() && obs_j->is_array(), "NEED_EVIDENCE");

    std::vector<Observation> observations;
    std::set<std::string> seen_obs;
    for (const auto& item : obs_j->as_array()) {
        auto or_res = from_wire_json<Observation>(item);
        ensure_op(or_res.is_ok(), "NEED_EVIDENCE");
        check_v37(validate(or_res.value(), scope));
        ensure_op(seen_obs.insert(or_res.value().id.value).second, "DUPLICATE_ID");
        observations.push_back(std::move(or_res.value()));
    }

    std::set<std::string> seen_rcpt;
    for (const auto& rcpt : audit.receipts) {
        check_v37(validate(rcpt, scope));
        ensure_op(seen_rcpt.insert(rcpt.id.value).second, "DUPLICATE_ID");
    }

    ensure_op(
        r.job.output_hashes.size() == 1 && r.job.output_hashes[0] == out_asset->sha256 &&
            audit.job == r.job.id &&
            !audit.turns.empty() && r.job.provider_id.has_value() &&
            audit.turns.back().id == *r.job.provider_id &&
            r.usage.has_value() &&
            (r.usage->charge != Charge::Unknown || r.usage->reference.value == audit_asset->sha256.value) &&
            !observations.empty() &&
            observations.size() == audit.receipts.size(),
        "NEED_EVIDENCE");

    for (size_t i = 0; i < observations.size(); ++i) {
        ensure_op(observations[i].id == audit.receipts[i].id, "NEED_EVIDENCE");
    }

    return {std::move(observations), std::move(audit.receipts)};
}

} // namespace kaiwu::cli::ops
