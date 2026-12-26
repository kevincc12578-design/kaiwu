#include "media/media.hpp"

#include "base/crypto.hpp"
#include "base/proc.hpp"
#include "knowledge/time_util.hpp"

#include <algorithm>
#include <cstring>

namespace kaiwu::media::audio {

namespace {

using kaiwu::base::Json;

constexpr uint64_t kUs = 1'000'000ULL;
constexpr uint64_t kContext = uint64_t{64} << 20;

uint64_t div_ceil_u64(uint64_t a, uint64_t b) noexcept {
    return (a == 0) ? 0 : (1 + (a - 1) / b);
}

// Compute ceil((a * b) / kUs) safely without overflow using 128-bit split.
uint64_t mul_div_ceil_us(uint64_t a, uint64_t b) noexcept {
    // a <= MAX_NAT (2^53), b <= 192000 (2^18), product <= 2^71 > 2^64.
    // Split a = q * kUs + r so q * b + ceil(r * b / kUs).
    uint64_t q = a / kUs;
    uint64_t r = a % kUs;
    uint64_t rem_prod = r * b; // < 1e6 * 192000 = 1.92e11 < 2^38
    return q * b + div_ceil_u64(rem_prod, kUs);
}

// Compute floor((sample * kUs) / hz) safely without overflow.
uint64_t sample_to_us(uint64_t sample, uint64_t hz) noexcept {
    uint64_t q = sample / hz;
    uint64_t r = sample % hz;
    return q * kUs + (r * kUs) / hz;
}

void push_u16_le(std::vector<uint8_t>& out, uint16_t v) {
    out.push_back(static_cast<uint8_t>(v & 0xFF));
    out.push_back(static_cast<uint8_t>((v >> 8) & 0xFF));
}

void push_u32_le(std::vector<uint8_t>& out, uint32_t v) {
    out.push_back(static_cast<uint8_t>(v & 0xFF));
    out.push_back(static_cast<uint8_t>((v >> 8) & 0xFF));
    out.push_back(static_cast<uint8_t>((v >> 16) & 0xFF));
    out.push_back(static_cast<uint8_t>((v >> 24) & 0xFF));
}

uint32_t read_u32_le(const uint8_t* p) noexcept {
    return static_cast<uint32_t>(p[0]) |
           (static_cast<uint32_t>(p[1]) << 8) |
           (static_cast<uint32_t>(p[2]) << 16) |
           (static_cast<uint32_t>(p[3]) << 24);
}

} // namespace

v37::Result<uint64_t> budget(uint64_t history_bytes, uint32_t rate, uint32_t channels) {
    if (rate < 8000 || rate > 192000 || (channels != 1 && channels != 2)) {
        return v37::Result<uint64_t>::err("UNSUPPORTED_MEDIA");
    }
    constexpr uint64_t kPrefixLen = 22; // strlen("data:audio/wav;base64,")
    uint64_t inline_cap = ((uint64_t{50} << 20) - kPrefixLen) / 4 * 3 - 44;
    uint64_t avail = (history_bytes >= kContext) ? 0 : (kContext - history_bytes);
    uint64_t frames = std::min(avail, inline_cap) / (2ULL * static_cast<uint64_t>(channels));
    if (frames == 0) {
        return v37::Result<uint64_t>::err("MEDIA_LIMIT");
    }
    return v37::Result<uint64_t>::ok(std::min(frames, 1200ULL * static_cast<uint64_t>(rate)));
}

std::string_view to_string(Tone t) {
    switch (t) {
        case Tone::Statement: return "statement";
        case Tone::Negation: return "negation";
        case Tone::Correction: return "correction";
        case Tone::Uncertain: return "uncertain";
    }
    return "statement";
}

Json to_json(Tone t) { return Json(to_string(t)); }

v37::Result<Tone> tone_from_json(const Json& j) {
    auto s = j.try_string();
    if (!s) return v37::Result<Tone>::err("INVALID_WIRE");
    if (*s == "statement") return v37::Result<Tone>::ok(Tone::Statement);
    if (*s == "negation") return v37::Result<Tone>::ok(Tone::Negation);
    if (*s == "correction") return v37::Result<Tone>::ok(Tone::Correction);
    if (*s == "uncertain") return v37::Result<Tone>::ok(Tone::Uncertain);
    return v37::Result<Tone>::err("INVALID_WIRE");
}

Json to_json(const Segment& seg) {
    return Json::object({
        {"index", Json(static_cast<uint64_t>(seg.index))},
        {"spanUs", Json::array({Json(seg.span_us[0]), Json(seg.span_us[1])})},
        {"decodedBytes", Json(seg.decoded_bytes)},
        {"firstSample", Json(seg.first_sample)},
        {"key", Json(seg.key)},
    });
}

Json to_json(const Opinion& op) {
    Json::Array idx_arr;
    idx_arr.reserve(op.indices.size());
    for (size_t idx : op.indices) {
        idx_arr.push_back(Json(static_cast<uint64_t>(idx)));
    }
    return Json::object({
        {"assetId", v37::to_json(op.asset_id)},
        {"sourceId", v37::to_json(op.source_id)},
        {"sha256", v37::to_json(op.sha256)},
        {"spanUs", Json::array({Json(op.span_us[0]), Json(op.span_us[1])})},
        {"indices", Json(std::move(idx_arr))},
        {"target", v37::to_json(op.target)},
        {"quote", Json(op.quote)},
        {"value", op.value.has_value() ? Json(*op.value) : Json::null()},
        {"tone", to_json(op.tone)},
    });
}

v37::Result<Annotation> annotation_from_json(const Json& j) {
    if (!j.is_object()) return v37::Result<Annotation>::err("INVALID_WIRE");
    const auto& obj = j.as_object();
    // 6 or 7 keys: "value" may be null or omitted (serde Option<String> accepts both, deny_unknown_fields).
    size_t expected = obj.contains("value") ? 7 : 6;
    if (obj.size() != expected) return v37::Result<Annotation>::err("INVALID_WIRE");

    const Json* j_idx = obj.get("index");
    const Json* j_key = obj.get("key");
    const Json* j_local = obj.get("localUs");
    const Json* j_target = obj.get("target");
    const Json* j_quote = obj.get("quote");
    const Json* j_tone = obj.get("tone");
    if (!j_idx || !j_key || !j_local || !j_target || !j_quote || !j_tone) {
        return v37::Result<Annotation>::err("INVALID_WIRE");
    }
    auto idx = j_idx->try_uint64();
    auto key = j_key->try_string();
    auto quote = j_quote->try_string();
    if (!idx || !key || !quote || !j_local->is_array() || j_local->size() != 2) {
        return v37::Result<Annotation>::err("INVALID_WIRE");
    }
    auto n0 = v37::from_wire_json<v37::Nat>((*j_local)[0]);
    auto n1 = v37::from_wire_json<v37::Nat>((*j_local)[1]);
    auto target = v37::from_wire_json<v37::Id>(*j_target);
    auto tone = tone_from_json(*j_tone);
    if (!n0.is_ok() || !n1.is_ok() || !target.is_ok() || !tone.is_ok()) {
        return v37::Result<Annotation>::err("INVALID_WIRE");
    }
    std::optional<std::string> val;
    if (const Json* j_val = obj.get("value")) {
        if (!j_val->is_null()) {
            auto sv = j_val->try_string();
            if (!sv) return v37::Result<Annotation>::err("INVALID_WIRE");
            val = std::string(*sv);
        }
    }
    Annotation out;
    out.index = static_cast<size_t>(*idx);
    out.key = std::string(*key);
    out.local_us = {n0.value(), n1.value()};
    out.target = std::move(target.value());
    out.quote = std::string(*quote);
    out.value = std::move(val);
    out.tone = tone.value();
    return v37::Result<Annotation>::ok(std::move(out));
}

v37::Result<Recording> read(
    const std::filesystem::path& python,
    const v37::Scope& scope,
    const v37::Asset& asset,
    const v37::Source& source,
    const std::vector<uint8_t>& bytes,
    uint64_t history_bytes,
    uint64_t overlap_us) {
    if (auto r = v37::validate(asset, scope); !r.is_ok()) {
        return v37::Result<Recording>::err(r.error());
    }
    if (auto r = v37::validate(source, scope); !r.is_ok()) {
        return v37::Result<Recording>::err(r.error());
    }
    if (source.track != v37::Medium::Audio || source.asset_id != asset.id ||
        source.region.has_value()) {
        return v37::Result<Recording>::err("DENIED");
    }
    std::string fmt;
    if (asset.mime == "audio/wav" || asset.mime == "audio/x-wav") {
        fmt = "wav";
    } else if (asset.mime == "audio/mpeg" || asset.mime == "audio/mp3") {
        fmt = "mp3";
    } else {
        return v37::Result<Recording>::err("UNSUPPORTED_MEDIA");
    }
    if (bytes.size() > (size_t{100} << 20) || history_bytes >= kContext) {
        return v37::Result<Recording>::err("MEDIA_LIMIT");
    }
    if (asset.bytes.value != static_cast<uint64_t>(bytes.size()) ||
        asset.sha256.value != kaiwu::base::sha256_hex(bytes)) {
        return v37::Result<Recording>::err("NEED_EVIDENCE");
    }
    if (!python.is_absolute()) {
        return v37::Result<Recording>::err("CAPABILITY_GAP");
    }

    kaiwu::base::ProcessOptions opts;
    opts.executable = python;
    opts.args = {"-I", "-B", "-c", std::string(detail::DECODE_AUDIO_PY), fmt};
    opts.stdin_data.assign(reinterpret_cast<const char*>(bytes.data()), bytes.size());
    auto res = kaiwu::base::run_process(opts);
    if (!res.spawned || res.timed_out) {
        return v37::Result<Recording>::err("CAPABILITY_GAP");
    }
    if (res.exit_code == 4) return v37::Result<Recording>::err("MEDIA_LIMIT");
    if (res.exit_code == 5) return v37::Result<Recording>::err("DECODE_FAILED");
    if (res.exit_code == 6) return v37::Result<Recording>::err("UNSUPPORTED_MEDIA");
    if (res.exit_code != 0 || res.stdout_str.size() <= 8) {
        return v37::Result<Recording>::err("CAPABILITY_GAP");
    }

    const auto* raw = reinterpret_cast<const uint8_t*>(res.stdout_str.data());
    uint32_t rate = read_u32_le(raw);
    uint32_t channels = read_u32_le(raw + 4);
    auto limit_res = budget(history_bytes, rate, channels);
    if (!limit_res.is_ok()) return v37::Result<Recording>::err(limit_res.error());
    uint64_t limit = limit_res.value();

    uint64_t stride = 2ULL * static_cast<uint64_t>(channels);
    std::vector<uint8_t> pcm(raw + 8, raw + res.stdout_str.size());
    if (pcm.size() % stride != 0) {
        return v37::Result<Recording>::err("DECODE_FAILED");
    }
    uint64_t total = static_cast<uint64_t>(pcm.size()) / stride;
    uint64_t hz = static_cast<uint64_t>(rate);
    uint64_t total_us = sample_to_us(total, hz);
    auto span_nat = source.span_us.value_or(
        std::array<v37::Nat, 2>{v37::Nat{0}, v37::Nat{total_us}});
    uint64_t a = span_nat[0].value;
    uint64_t b = span_nat[1].value;
    if (b > total_us || a >= b) {
        return v37::Result<Recording>::err("INVALID_SPAN");
    }
    uint64_t start = mul_div_ceil_us(a, hz);
    uint64_t end = mul_div_ceil_us(b, hz);
    if (start >= end || overlap_us > 1200ULL * kUs) {
        return v37::Result<Recording>::err("INVALID_SPAN");
    }
    uint64_t overlap = mul_div_ceil_us(overlap_us, hz);
    if (overlap >= limit) {
        return v37::Result<Recording>::err("MEDIA_LIMIT");
    }

    std::vector<Segment> segments;
    for (;;) {
        if (segments.size() >= 4096) {
            return v37::Result<Recording>::err("MEDIA_LIMIT");
        }
        uint64_t stop = std::min(end, start + limit);
        std::array<uint64_t, 2> span_us{
            sample_to_us(start, hz),
            std::min(sample_to_us(stop, hz), b),
        };
        Json key_tuple = Json::array({
            v37::to_json(asset.id),
            v37::to_json(asset.sha256),
            v37::to_json(source.id),
            Json::array({Json(span_us[0]), Json(span_us[1])}),
            Json(static_cast<uint64_t>(rate)),
            Json(static_cast<uint64_t>(channels)),
        });
        std::string key = kaiwu::base::sha256_hex(kaiwu::base::dump_json(key_tuple));
        segments.push_back(Segment{
            segments.size(),
            span_us,
            (stop - start) * stride,
            start,
            std::move(key),
        });
        if (stop == end) break;
        start = stop - overlap;
    }

    Recording rec;
    rec.asset_id_ = asset.id;
    rec.source_id_ = source.id;
    rec.sha256_ = asset.sha256;
    rec.rate_ = rate;
    rec.channels_ = channels;
    rec.pcm_ = std::move(pcm);
    rec.segments_ = std::move(segments);
    return v37::Result<Recording>::ok(std::move(rec));
}

v37::Result<std::pair<size_t, size_t>> Recording::sample_byte_range(
    std::array<uint64_t, 2> span) const {
    uint64_t stride = static_cast<uint64_t>(channels_) * 2ULL;
    uint64_t hz = static_cast<uint64_t>(rate_);
    uint64_t off_a = mul_div_ceil_us(span[0], hz) * stride;
    uint64_t off_b = mul_div_ceil_us(span[1], hz) * stride;
    if (off_a >= off_b || off_b > pcm_.size()) {
        return v37::Result<std::pair<size_t, size_t>>::err("INVALID_SPAN");
    }
    return v37::Result<std::pair<size_t, size_t>>::ok(
        {static_cast<size_t>(off_a), static_cast<size_t>(off_b)});
}

v37::Result<std::vector<uint8_t>> Recording::transport_segment(size_t index) const {
    if (index >= segments_.size()) {
        return v37::Result<std::vector<uint8_t>>::err("INVALID_SPAN");
    }
    auto range = sample_byte_range(segments_[index].span_us);
    if (!range.is_ok()) return v37::Result<std::vector<uint8_t>>::err(range.error());
    auto [lo, hi] = range.value();
    std::vector<uint8_t> frame;
    frame.reserve(6 + (hi - lo));
    push_u16_le(frame, static_cast<uint16_t>(channels_));
    push_u32_le(frame, rate_);
    frame.insert(frame.end(), pcm_.begin() + lo, pcm_.begin() + hi);
    return v37::Result<std::vector<uint8_t>>::ok(std::move(frame));
}

v37::Result<std::vector<uint8_t>> Recording::replay(std::array<uint64_t, 2> span) const {
    uint64_t a = span[0];
    uint64_t b = span[1];
    if (segments_.empty() || a >= b || a < segments_.front().span_us[0] ||
        b > segments_.back().span_us[1]) {
        return v37::Result<std::vector<uint8_t>>::err("INVALID_SPAN");
    }
    auto range = sample_byte_range(span);
    if (!range.is_ok()) return v37::Result<std::vector<uint8_t>>::err(range.error());
    auto [lo, hi] = range.value();
    uint32_t data_len = static_cast<uint32_t>(hi - lo);
    uint32_t stride = channels_ * 2U;

    std::vector<uint8_t> wav;
    wav.reserve(44 + data_len);
    const char riff[4] = {'R', 'I', 'F', 'F'};
    const char wavefmt[8] = {'W', 'A', 'V', 'E', 'f', 'm', 't', ' '};
    const char data_tag[4] = {'d', 'a', 't', 'a'};
    wav.insert(wav.end(), riff, riff + 4);
    push_u32_le(wav, 36U + data_len);
    wav.insert(wav.end(), wavefmt, wavefmt + 8);
    push_u32_le(wav, 16U);
    push_u16_le(wav, 1U);
    push_u16_le(wav, static_cast<uint16_t>(channels_));
    push_u32_le(wav, rate_);
    push_u32_le(wav, rate_ * stride);
    push_u16_le(wav, static_cast<uint16_t>(stride));
    push_u16_le(wav, 16U);
    wav.insert(wav.end(), data_tag, data_tag + 4);
    push_u32_le(wav, data_len);
    wav.insert(wav.end(), pcm_.begin() + lo, pcm_.begin() + hi);
    return v37::Result<std::vector<uint8_t>>::ok(std::move(wav));
}

v37::Result<std::vector<Opinion>> Recording::merge(
    const v37::Scope& scope,
    std::vector<Annotation> notes) const {
    std::vector<Opinion> rows;
    rows.reserve(notes.size());
    for (auto& n : notes) {
        if (auto r = v37::validate(n.target, scope); !r.is_ok()) {
            return v37::Result<std::vector<Opinion>>::err(r.error());
        }
        if (n.index >= segments_.size()) {
            return v37::Result<std::vector<Opinion>>::err("INVALID_SPAN");
        }
        const auto& seg = segments_[n.index];
        if (seg.key != n.key) {
            return v37::Result<std::vector<Opinion>>::err("NEED_EVIDENCE");
        }
        uint64_t a = n.local_us[0].value;
        uint64_t b = n.local_us[1].value;
        uint64_t base = seg.span_us[0];
        uint64_t end = seg.span_us[1];
        if (a >= b || b > end - base) {
            return v37::Result<std::vector<Opinion>>::err("INVALID_SPAN");
        }
        if (auto r = sample_byte_range({base + a, base + b}); !r.is_ok()) {
            return v37::Result<std::vector<Opinion>>::err(r.error());
        }
        if (kaiwu::knowledge::detail::trim_unicode(n.quote).empty()) {
            return v37::Result<std::vector<Opinion>>::err("INVALID_WIRE");
        }
        rows.push_back(Opinion{
            asset_id_,
            source_id_,
            sha256_,
            {base + a, base + b},
            {n.index},
            std::move(n.target),
            std::move(n.quote),
            std::move(n.value),
            n.tone,
        });
    }
    std::stable_sort(rows.begin(), rows.end(), [](const Opinion& x, const Opinion& y) {
        if (x.span_us != y.span_us) return x.span_us < y.span_us;
        return x.indices[0] < y.indices[0];
    });
    std::vector<Opinion> merged;
    for (auto& row : rows) {
        Opinion* found = nullptr;
        for (auto it = merged.rbegin(); it != merged.rend(); ++it) {
            if (it->span_us[1] > row.span_us[0] &&
                it->target == row.target &&
                it->value == row.value &&
                it->tone == row.tone &&
                kaiwu::knowledge::detail::trim_unicode(it->quote) ==
                    kaiwu::knowledge::detail::trim_unicode(row.quote)) {
                found = &(*it);
                break;
            }
        }
        if (found) {
            found->span_us[1] = std::max(found->span_us[1], row.span_us[1]);
            if (std::find(found->indices.begin(), found->indices.end(), row.indices[0]) ==
                found->indices.end()) {
                found->indices.push_back(row.indices[0]);
            }
        } else {
            merged.push_back(std::move(row));
        }
    }
    return v37::Result<std::vector<Opinion>>::ok(std::move(merged));
}

} // namespace kaiwu::media::audio
