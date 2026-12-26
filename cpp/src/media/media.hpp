#pragma once

#include "base/json.hpp"
#include "contracts/v37.hpp"
#include "media/embedded_scripts.hpp"

#include <array>
#include <cstdint>
#include <filesystem>
#include <optional>
#include <string>
#include <string_view>
#include <vector>

namespace kaiwu::media {

namespace v37 = kaiwu::contracts::v37;

// Embedded Python stateless Responses client used by the trusted B07 bridge.
inline constexpr std::string_view RESPONSES_CLIENT = detail::RESPONSES_PY;

namespace audio {

// Maximum complete PCM16 sample frames fitting within context and inline WAV transport limits.
v37::Result<uint64_t> budget(uint64_t history_bytes, uint32_t rate, uint32_t channels);

struct Segment {
    size_t index = 0;
    std::array<uint64_t, 2> span_us{0, 0};
    uint64_t decoded_bytes = 0;
    uint64_t first_sample = 0;
    std::string key;

    bool operator==(const Segment& other) const = default;
};

enum class Tone {
    Statement,
    Negation,
    Correction,
    Uncertain,
};

std::string_view to_string(Tone t);
kaiwu::base::Json to_json(Tone t);
v37::Result<Tone> tone_from_json(const kaiwu::base::Json& j);

struct Annotation {
    size_t index = 0;
    std::string key;
    std::array<v37::Nat, 2> local_us{v37::Nat{0}, v37::Nat{0}};
    v37::Id target;
    std::string quote;
    std::optional<std::string> value; // Required key, nullable
    Tone tone = Tone::Statement;

    bool operator==(const Annotation& other) const = default;
};

struct Opinion {
    v37::Id asset_id;
    v37::Id source_id;
    v37::Hash sha256;
    std::array<uint64_t, 2> span_us{0, 0};
    std::vector<size_t> indices;
    v37::Id target;
    std::string quote;
    std::optional<std::string> value;
    Tone tone = Tone::Statement;

    bool operator==(const Opinion& other) const = default;
};

kaiwu::base::Json to_json(const Segment& seg);
kaiwu::base::Json to_json(const Opinion& op);
v37::Result<Annotation> annotation_from_json(const kaiwu::base::Json& j);

class Recording {
public:
    const std::vector<Segment>& segments() const noexcept { return segments_; }

    // I03 transport frame: little-endian channels (u16), rate (u32), interleaved PCM16.
    v37::Result<std::vector<uint8_t>> transport_segment(size_t index) const;

    // Build an uncompressed PCM16 WAV for exact sample range [a, b).
    v37::Result<std::vector<uint8_t>> replay(std::array<uint64_t, 2> span) const;

    // Merge segment-local annotations into timeline opinions without choosing winners.
    v37::Result<std::vector<Opinion>> merge(
        const v37::Scope& scope,
        std::vector<Annotation> notes) const;

private:
    friend v37::Result<Recording> read(
        const std::filesystem::path& python,
        const v37::Scope& scope,
        const v37::Asset& asset,
        const v37::Source& source,
        const std::vector<uint8_t>& bytes,
        uint64_t history_bytes,
        uint64_t overlap_us);

    v37::Result<std::pair<size_t, size_t>> sample_byte_range(std::array<uint64_t, 2> span) const;

    v37::Id asset_id_;
    v37::Id source_id_;
    v37::Hash sha256_;
    uint32_t rate_ = 0;
    uint32_t channels_ = 0;
    std::vector<uint8_t> pcm_;
    std::vector<Segment> segments_;
};

v37::Result<Recording> read(
    const std::filesystem::path& python,
    const v37::Scope& scope,
    const v37::Asset& asset,
    const v37::Source& source,
    const std::vector<uint8_t>& bytes,
    uint64_t history_bytes,
    uint64_t overlap_us);

} // namespace audio

namespace video {

struct Input {
    const v37::Asset* asset = nullptr;
    const v37::Source* video = nullptr;
    const v37::Source* audio = nullptr;
    const std::vector<uint8_t>* bytes = nullptr;
};

enum class Modalities {
    Video,
    Audio,
    Both,
};

std::string_view to_string(Modalities m);
kaiwu::base::Json to_json(Modalities m);
v37::Result<Modalities> modalities_from_json(const kaiwu::base::Json& j);

struct Request {
    enum class Kind { Metadata, Clip };
    Kind kind = Kind::Metadata;
    double start_seconds = 0.0;
    double end_seconds = 0.0;
    std::array<double, 4> region{0.0, 0.0, 0.0, 0.0};
    uint32_t max_edge = 0;
    Modalities modalities = Modalities::Video;

    bool operator==(const Request& other) const = default;
};

struct Call {
    v37::Id call_id;
    v37::Id video_id;
    Request request;

    bool operator==(const Call& other) const = default;
};

struct Metadata {
    std::optional<double> source_fps;
    uint32_t width = 0;
    uint32_t height = 0;
    uint16_t rotation = 0;
    int64_t origin_us = 0;
    std::optional<v37::Nat> duration_us;
    bool has_audio = false;

    bool operator==(const Metadata& other) const = default;
};

struct Clip {
    std::array<v37::Nat, 2> span_us{v37::Nat{0}, v37::Nat{0}};
    Modalities modalities = Modalities::Video;
    std::array<double, 4> region{0.0, 0.0, 0.0, 0.0};
    std::array<uint32_t, 4> original_pixels{0, 0, 0, 0};
    uint32_t max_edge = 0;
    uint8_t png_compression = 0;

    bool operator==(const Clip& other) const = default;
};

struct Frame {
    v37::Nat pts_us;
    std::string data_url;

    bool operator==(const Frame& other) const = default;
};

struct Audio {
    v37::Nat start_us;
    v37::Nat first_sample;
    v37::Nat padded_samples;
    v37::Nat samples;
    uint32_t sample_rate = 0;
    uint8_t channels = 0;
    std::string data_url;

    bool operator==(const Audio& other) const = default;
};

struct Decoded {
    Metadata metadata;
    std::vector<Frame> frames;
    std::optional<Clip> clip;
    std::optional<Audio> audio;

    bool operator==(const Decoded& other) const = default;
};

struct Output {
    std::string kind = "video_read_call_output"; // JSON key "type"
    v37::Id call_id;
    v37::Id video_id;
    v37::Hash sha256;
    Decoded output;

    bool operator==(const Output& other) const = default;
};

v37::Result<Call> call_from_json(const kaiwu::base::Json& j);
v37::Result<Decoded> decoded_from_json(const kaiwu::base::Json& j);
kaiwu::base::Json to_json(const Metadata& m);
kaiwu::base::Json to_json(const Clip& c);
kaiwu::base::Json to_json(const Frame& f);
kaiwu::base::Json to_json(const Audio& a);
kaiwu::base::Json to_json(const Decoded& d);
kaiwu::base::Json to_json(const Output& o);

v37::Result<Output> read(
    const std::filesystem::path& python,
    const v37::Scope& scope,
    const Input& input,
    Call call);

} // namespace video

} // namespace kaiwu::media
