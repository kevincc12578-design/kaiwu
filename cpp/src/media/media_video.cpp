#include "media/media.hpp"

#include "base/crypto.hpp"
#include "base/proc.hpp"

#include <cmath>

namespace kaiwu::media::video {

namespace {

using kaiwu::base::Json;

v37::Result<uint64_t> micros(double seconds) {
    double us = std::round(seconds * 1e6);
    if (seconds < 0.0 || !std::isfinite(us) || us > 9'007'199'254'740'991.0) {
        return v37::Result<uint64_t>::err("INVALID_SPAN");
    }
    return v37::Result<uint64_t>::ok(static_cast<uint64_t>(us));
}

bool permits(const v37::Source& source, uint64_t start, uint64_t end) noexcept {
    if (!source.span_us.has_value()) return true;
    auto [a, b] = *source.span_us;
    return a.value <= start && end <= b.value;
}

v37::Result<Decoded> decode_video(
    const std::filesystem::path& python,
    const Json& options,
    const std::vector<uint8_t>& bytes) {
    if (!python.is_absolute()) {
        return v37::Result<Decoded>::err("CAPABILITY_GAP");
    }
    kaiwu::base::ProcessOptions opts;
    opts.executable = python;
    opts.args = {"-I", "-B", "-c", std::string(detail::DECODE_PY)};
    std::string header = kaiwu::base::dump_json(options);
    header.push_back('\n');
    opts.stdin_data.reserve(header.size() + bytes.size());
    opts.stdin_data.append(header);
    opts.stdin_data.append(reinterpret_cast<const char*>(bytes.data()), bytes.size());

    auto res = kaiwu::base::run_process(opts);
    if (!res.spawned || res.timed_out) {
        return v37::Result<Decoded>::err("CAPABILITY_GAP");
    }
    switch (res.exit_code) {
        case 0: {
            auto parsed = kaiwu::base::try_parse_json(res.stdout_str);
            if (!parsed.has_value()) {
                return v37::Result<Decoded>::err("DECODE_FAILED");
            }
            auto dec = decoded_from_json(*parsed);
            if (!dec.is_ok()) return v37::Result<Decoded>::err("DECODE_FAILED");
            return dec;
        }
        case 2: return v37::Result<Decoded>::err("INVALID_SPAN");
        case 3: return v37::Result<Decoded>::err("DENIED");
        case 4: return v37::Result<Decoded>::err("MEDIA_LIMIT");
        case 5: return v37::Result<Decoded>::err("DECODE_FAILED");
        case 6: return v37::Result<Decoded>::err("UNSUPPORTED_MEDIA");
        default: return v37::Result<Decoded>::err("CAPABILITY_GAP");
    }
}

} // namespace

std::string_view to_string(Modalities m) {
    switch (m) {
        case Modalities::Video: return "video";
        case Modalities::Audio: return "audio";
        case Modalities::Both: return "both";
    }
    return "video";
}

Json to_json(Modalities m) { return Json(to_string(m)); }

v37::Result<Modalities> modalities_from_json(const Json& j) {
    auto s = j.try_string();
    if (!s) return v37::Result<Modalities>::err("INVALID_WIRE");
    if (*s == "video") return v37::Result<Modalities>::ok(Modalities::Video);
    if (*s == "audio") return v37::Result<Modalities>::ok(Modalities::Audio);
    if (*s == "both") return v37::Result<Modalities>::ok(Modalities::Both);
    return v37::Result<Modalities>::err("INVALID_WIRE");
}

v37::Result<Call> call_from_json(const Json& j) {
    if (!j.is_object()) return v37::Result<Call>::err("INVALID_WIRE");
    const auto& obj = j.as_object();
    if (obj.size() != 3) return v37::Result<Call>::err("INVALID_WIRE");
    const Json* j_cid = obj.get("call_id");
    const Json* j_vid = obj.get("video_id");
    const Json* j_req = obj.get("request");
    if (!j_cid || !j_vid || !j_req || !j_req->is_object()) {
        return v37::Result<Call>::err("INVALID_WIRE");
    }
    auto cid = v37::from_wire_json<v37::Id>(*j_cid);
    auto vid = v37::from_wire_json<v37::Id>(*j_vid);
    if (!cid.is_ok() || !vid.is_ok()) return v37::Result<Call>::err("INVALID_WIRE");

    const auto& robj = j_req->as_object();
    const Json* j_kind = robj.get("kind");
    if (!j_kind || !j_kind->is_string()) return v37::Result<Call>::err("INVALID_WIRE");
    Request req;
    if (j_kind->as_string() == "metadata") {
        if (robj.size() != 1) return v37::Result<Call>::err("INVALID_WIRE");
        req.kind = Request::Kind::Metadata;
    } else if (j_kind->as_string() == "clip") {
        if (robj.size() != 6) return v37::Result<Call>::err("INVALID_WIRE");
        const Json* j_s = robj.get("start_seconds");
        const Json* j_e = robj.get("end_seconds");
        const Json* j_reg = robj.get("region");
        const Json* j_me = robj.get("max_edge");
        const Json* j_mod = robj.get("modalities");
        if (!j_s || !j_e || !j_reg || !j_me || !j_mod || !j_reg->is_array() || j_reg->size() != 4) {
            return v37::Result<Call>::err("INVALID_WIRE");
        }
        auto s = j_s->try_double();
        auto e = j_e->try_double();
        auto me = j_me->try_uint64();
        auto mod = modalities_from_json(*j_mod);
        if (!s || !e || !me || *me > 0xFFFFFFFFULL || !mod.is_ok()) {
            return v37::Result<Call>::err("INVALID_WIRE");
        }
        std::array<double, 4> reg{};
        for (size_t i = 0; i < 4; ++i) {
            auto d = (*j_reg)[i].try_double();
            if (!d) return v37::Result<Call>::err("INVALID_WIRE");
            reg[i] = *d;
        }
        req.kind = Request::Kind::Clip;
        req.start_seconds = *s;
        req.end_seconds = *e;
        req.region = reg;
        req.max_edge = static_cast<uint32_t>(*me);
        req.modalities = mod.value();
    } else {
        return v37::Result<Call>::err("INVALID_WIRE");
    }

    return v37::Result<Call>::ok(Call{std::move(cid.value()), std::move(vid.value()), req});
}

v37::Result<Decoded> decoded_from_json(const Json& j) {
    if (!j.is_object()) return v37::Result<Decoded>::err("DECODE_FAILED");
    const auto& obj = j.as_object();
    const Json* j_meta = obj.get("metadata");
    const Json* j_frames = obj.get("frames");
    if (!j_meta || !j_meta->is_object() || !j_frames || !j_frames->is_array()) {
        return v37::Result<Decoded>::err("DECODE_FAILED");
    }
    Decoded out;
    {
        const auto& m = j_meta->as_object();
        const Json* jw = m.get("width");
        const Json* jh = m.get("height");
        const Json* jrot = m.get("rotation");
        const Json* jorig = m.get("originUs");
        const Json* jha = m.get("hasAudio");
        if (!jw || !jh || !jrot || !jorig || !jha) {
            return v37::Result<Decoded>::err("DECODE_FAILED");
        }
        auto w = jw->try_uint64();
        auto h = jh->try_uint64();
        auto rot = jrot->try_uint64();
        auto orig = jorig->try_int64();
        auto ha = jha->try_bool();
        if (!w || !h || !rot || !orig || !ha || *w > 0xFFFFFFFFULL || *h > 0xFFFFFFFFULL ||
            *rot > 0xFFFFULL) {
            return v37::Result<Decoded>::err("DECODE_FAILED");
        }
        out.metadata.width = static_cast<uint32_t>(*w);
        out.metadata.height = static_cast<uint32_t>(*h);
        out.metadata.rotation = static_cast<uint16_t>(*rot);
        out.metadata.origin_us = *orig;
        out.metadata.has_audio = *ha;
        if (const Json* jfps = m.get("sourceFps"); jfps && !jfps->is_null()) {
            auto fps = jfps->try_double();
            if (!fps) return v37::Result<Decoded>::err("DECODE_FAILED");
            out.metadata.source_fps = *fps;
        }
        if (const Json* jdur = m.get("durationUs"); jdur && !jdur->is_null()) {
            auto dur = v37::from_wire_json<v37::Nat>(*jdur);
            if (!dur.is_ok()) return v37::Result<Decoded>::err("DECODE_FAILED");
            out.metadata.duration_us = dur.value();
        }
    }
    for (const auto& jf : j_frames->as_array()) {
        if (!jf.is_object()) return v37::Result<Decoded>::err("DECODE_FAILED");
        const Json* jpts = jf.get("ptsUs");
        const Json* jurl = jf.get("dataUrl");
        if (!jpts || !jurl) return v37::Result<Decoded>::err("DECODE_FAILED");
        auto pts = v37::from_wire_json<v37::Nat>(*jpts);
        auto url = jurl->try_string();
        if (!pts.is_ok() || !url) return v37::Result<Decoded>::err("DECODE_FAILED");
        out.frames.push_back(Frame{pts.value(), std::string(*url)});
    }
    if (const Json* j_clip = obj.get("clip"); j_clip && !j_clip->is_null()) {
        if (!j_clip->is_object()) return v37::Result<Decoded>::err("DECODE_FAILED");
        const auto& c = j_clip->as_object();
        const Json* jspan = c.get("spanUs");
        const Json* jmod = c.get("modalities");
        const Json* jreg = c.get("region");
        const Json* jpix = c.get("originalPixels");
        const Json* jme = c.get("maxEdge");
        const Json* jpng = c.get("pngCompression");
        if (!jspan || !jmod || !jreg || !jpix || !jme || !jpng ||
            !jspan->is_array() || jspan->size() != 2 ||
            !jreg->is_array() || jreg->size() != 4 ||
            !jpix->is_array() || jpix->size() != 4) {
            return v37::Result<Decoded>::err("DECODE_FAILED");
        }
        Clip clip;
        auto s0 = v37::from_wire_json<v37::Nat>((*jspan)[0]);
        auto s1 = v37::from_wire_json<v37::Nat>((*jspan)[1]);
        auto mod = modalities_from_json(*jmod);
        auto me = jme->try_uint64();
        auto png = jpng->try_uint64();
        if (!s0.is_ok() || !s1.is_ok() || !mod.is_ok() || !me || !png ||
            *me > 0xFFFFFFFFULL || *png > 0xFFULL) {
            return v37::Result<Decoded>::err("DECODE_FAILED");
        }
        clip.span_us = {s0.value(), s1.value()};
        clip.modalities = mod.value();
        clip.max_edge = static_cast<uint32_t>(*me);
        clip.png_compression = static_cast<uint8_t>(*png);
        for (size_t i = 0; i < 4; ++i) {
            auto r = (*jreg)[i].try_double();
            auto p = (*jpix)[i].try_uint64();
            if (!r || !p || *p > 0xFFFFFFFFULL) return v37::Result<Decoded>::err("DECODE_FAILED");
            clip.region[i] = *r;
            clip.original_pixels[i] = static_cast<uint32_t>(*p);
        }
        out.clip = clip;
    }
    if (const Json* j_aud = obj.get("audio"); j_aud && !j_aud->is_null()) {
        if (!j_aud->is_object()) return v37::Result<Decoded>::err("DECODE_FAILED");
        const auto& a = j_aud->as_object();
        const Json* jsu = a.get("startUs");
        const Json* jfs = a.get("firstSample");
        const Json* jps = a.get("paddedSamples");
        const Json* js = a.get("samples");
        const Json* jsr = a.get("sampleRate");
        const Json* jch = a.get("channels");
        const Json* jurl = a.get("dataUrl");
        if (!jsu || !jfs || !jps || !js || !jsr || !jch || !jurl) {
            return v37::Result<Decoded>::err("DECODE_FAILED");
        }
        auto su = v37::from_wire_json<v37::Nat>(*jsu);
        auto fs = v37::from_wire_json<v37::Nat>(*jfs);
        auto ps = v37::from_wire_json<v37::Nat>(*jps);
        auto sm = v37::from_wire_json<v37::Nat>(*js);
        auto sr = jsr->try_uint64();
        auto ch = jch->try_uint64();
        auto url = jurl->try_string();
        if (!su.is_ok() || !fs.is_ok() || !ps.is_ok() || !sm.is_ok() || !sr || !ch || !url ||
            *sr > 0xFFFFFFFFULL || *ch > 0xFFULL) {
            return v37::Result<Decoded>::err("DECODE_FAILED");
        }
        out.audio = Audio{
            su.value(),
            fs.value(),
            ps.value(),
            sm.value(),
            static_cast<uint32_t>(*sr),
            static_cast<uint8_t>(*ch),
            std::string(*url),
        };
    }
    return v37::Result<Decoded>::ok(std::move(out));
}

Json to_json(const Metadata& m) {
    Json::Object obj;
    if (m.source_fps.has_value()) obj.emplace("sourceFps", Json(*m.source_fps));
    obj.emplace("width", Json(static_cast<uint64_t>(m.width)));
    obj.emplace("height", Json(static_cast<uint64_t>(m.height)));
    obj.emplace("rotation", Json(static_cast<uint64_t>(m.rotation)));
    obj.emplace("originUs", Json(m.origin_us));
    if (m.duration_us.has_value()) obj.emplace("durationUs", v37::to_json(*m.duration_us));
    obj.emplace("hasAudio", Json(m.has_audio));
    return Json(std::move(obj));
}

Json to_json(const Clip& c) {
    return Json::object({
        {"spanUs", Json::array({v37::to_json(c.span_us[0]), v37::to_json(c.span_us[1])})},
        {"modalities", to_json(c.modalities)},
        {"region", Json::array({Json(c.region[0]), Json(c.region[1]), Json(c.region[2]), Json(c.region[3])})},
        {"originalPixels", Json::array({
            Json(static_cast<uint64_t>(c.original_pixels[0])),
            Json(static_cast<uint64_t>(c.original_pixels[1])),
            Json(static_cast<uint64_t>(c.original_pixels[2])),
            Json(static_cast<uint64_t>(c.original_pixels[3])),
        })},
        {"maxEdge", Json(static_cast<uint64_t>(c.max_edge))},
        {"pngCompression", Json(static_cast<uint64_t>(c.png_compression))},
    });
}

Json to_json(const Frame& f) {
    return Json::object({
        {"ptsUs", v37::to_json(f.pts_us)},
        {"dataUrl", Json(f.data_url)},
    });
}

Json to_json(const Audio& a) {
    return Json::object({
        {"startUs", v37::to_json(a.start_us)},
        {"firstSample", v37::to_json(a.first_sample)},
        {"paddedSamples", v37::to_json(a.padded_samples)},
        {"samples", v37::to_json(a.samples)},
        {"sampleRate", Json(static_cast<uint64_t>(a.sample_rate))},
        {"channels", Json(static_cast<uint64_t>(a.channels))},
        {"dataUrl", Json(a.data_url)},
    });
}

Json to_json(const Decoded& d) {
    Json::Object obj;
    obj.emplace("metadata", to_json(d.metadata));
    Json::Array frames;
    frames.reserve(d.frames.size());
    for (const auto& f : d.frames) frames.push_back(to_json(f));
    obj.emplace("frames", Json(std::move(frames)));
    if (d.clip.has_value()) obj.emplace("clip", to_json(*d.clip));
    if (d.audio.has_value()) obj.emplace("audio", to_json(*d.audio));
    return Json(std::move(obj));
}

Json to_json(const Output& o) {
    return Json::object({
        {"type", Json(o.kind)},
        {"call_id", v37::to_json(o.call_id)},
        {"video_id", v37::to_json(o.video_id)},
        {"sha256", v37::to_json(o.sha256)},
        {"output", to_json(o.output)},
    });
}

v37::Result<Output> read(
    const std::filesystem::path& python,
    const v37::Scope& scope,
    const Input& input,
    Call call) {
    if (!input.asset || !input.video || !input.bytes) {
        return v37::Result<Output>::err("DENIED");
    }
    const auto& asset = *input.asset;
    const auto& video = *input.video;
    const auto& bytes = *input.bytes;

    if (auto r = v37::validate(call.call_id, scope); !r.is_ok()) {
        return v37::Result<Output>::err(r.error());
    }
    if (auto r = v37::validate(asset, scope); !r.is_ok()) {
        return v37::Result<Output>::err(r.error());
    }
    if (auto r = v37::validate(video, scope); !r.is_ok()) {
        return v37::Result<Output>::err(r.error());
    }
    if (video.asset_id != asset.id || call.video_id != asset.id ||
        video.track != v37::Medium::Video) {
        return v37::Result<Output>::err("DENIED");
    }
    std::string format;
    if (asset.mime == "video/mp4") {
        format = "mov";
    } else if (asset.mime == "video/webm") {
        format = "matroska";
    } else {
        return v37::Result<Output>::err("UNSUPPORTED_MEDIA");
    }

    Json options = Json::object({{"format", Json(format)}});
    if (call.request.kind == Request::Kind::Clip) {
        auto start_r = micros(call.request.start_seconds);
        if (!start_r.is_ok()) return v37::Result<Output>::err(start_r.error());
        auto end_r = micros(call.request.end_seconds);
        if (!end_r.is_ok()) return v37::Result<Output>::err(end_r.error());
        uint64_t start = start_r.value();
        uint64_t end = end_r.value();
        if (start >= end) {
            return v37::Result<Output>::err("INVALID_SPAN");
        }
        if (!permits(video, start, end)) {
            return v37::Result<Output>::err("DENIED");
        }
        const auto& reg = call.request.region;
        double x = reg[0], y = reg[1], w = reg[2], h = reg[3];
        if (!std::isfinite(x) || !std::isfinite(y) || !std::isfinite(w) || !std::isfinite(h) ||
            x < 0.0 || y < 0.0 || w <= 0.0 || h <= 0.0 ||
            x + w > 1.0 || y + h > 1.0 || x + w <= x || y + h <= y) {
            return v37::Result<Output>::err("INVALID_REGION");
        }
        if (call.request.max_edge < 1 || call.request.max_edge > 8192) {
            return v37::Result<Output>::err("INVALID_SIZE");
        }
        bool sound = false;
        if (call.request.modalities != Modalities::Video && input.audio != nullptr) {
            const auto& a = *input.audio;
            if (auto r = v37::validate(a, scope); !r.is_ok()) {
                return v37::Result<Output>::err(r.error());
            }
            if (a.track != v37::Medium::Audio || a.asset_id != asset.id ||
                a.region.has_value() || !permits(a, start, end)) {
                return v37::Result<Output>::err("DENIED");
            }
            sound = true;
        }
        auto limit = video.region.value_or(std::array<double, 4>{0.0, 0.0, 1.0, 1.0});
        options["clip"] = Json::object({
            {"span", Json::array({Json(start), Json(end)})},
            {"region", Json::array({Json(reg[0]), Json(reg[1]), Json(reg[2]), Json(reg[3])})},
            {"limit", Json::array({Json(limit[0]), Json(limit[1]), Json(limit[2]), Json(limit[3])})},
            {"maxEdge", Json(static_cast<uint64_t>(call.request.max_edge))},
            {"modalities", to_json(call.request.modalities)},
            {"audioGranted", Json(sound)},
        });
    }

    if (asset.bytes.value != static_cast<uint64_t>(bytes.size()) ||
        asset.sha256.value != kaiwu::base::sha256_hex(bytes)) {
        return v37::Result<Output>::err("NEED_EVIDENCE");
    }

    auto dec = decode_video(python, options, bytes);
    if (!dec.is_ok()) return v37::Result<Output>::err(dec.error());

    Output out;
    out.kind = "video_read_call_output";
    out.call_id = std::move(call.call_id);
    out.video_id = std::move(call.video_id);
    out.sha256 = asset.sha256;
    out.output = std::move(dec.value());
    return v37::Result<Output>::ok(std::move(out));
}

} // namespace kaiwu::media::video
