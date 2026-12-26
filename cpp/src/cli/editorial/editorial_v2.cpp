#include "editorial.hpp"
#include "editorial_v2.hpp"
#include "png_codec.hpp"

#include "base/crypto.hpp"
#include "base/fs_util.hpp"
#include "base/proc.hpp"

#include <algorithm>
#include <array>
#include <cctype>
#include <cmath>
#include <cstdio>
#include <cstdint>
#include <initializer_list>
#include <limits>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

namespace kaiwu::cli::editorial {

namespace {

using kaiwu::base::Json;
using detail::get_double;
using detail::get_field;
using detail::get_i64;
using detail::get_str;
using detail::get_u64;
using detail::is_false;
using detail::is_hex_digit;
using detail::is_null_or_missing;
using detail::is_true;
using detail::round_clamp_u8;
using detail::valid_color;

using FeatureVec = std::array<double, 12>;
using Color = std::array<double, 3>;

struct Prototype {
    const char* id;
    const char* title;
    const char* skeleton;
    const char* motif;
    FeatureVec vec;
};

constexpr std::array<Prototype, 16> kPacks = {{
    {"ark-chronos", "时序流转", "central-symmetrical", "astrolabe-dial",
     {0.04, 0.22, 0.9, 0.86, 0.12, 0.42, 0.27, 0.14, 0.02, 0.55, 0.05, 0.0}},
    {"ark-crow-spire", "鸦守孤堡", "framed-editorial", "mountain-silhouette",
     {0.12, 0.12, 0.34, 0.5, 0.14, 0.75, 0.13, 0.03, 0.01, 0.13, 0.0, 0.0}},
    {"ark-seashell", "拾贝", "framed-editorial", "path-ring-text",
     {0.98, 0.08, 0.95, 0.24, 0.06, 0.93, 0.04, 0.02, 0.0, 0.08, 0.02, 0.0}},
    {"ark-branch-bird", "枝头鸟", "diagonal-split", "vertical-calligraphy",
     {0.93, 0.15, 1.0, 0.12, 0.78, 0.8, 0.09, 0.05, 0.0, 0.04, 0.02, 0.0}},
    {"collage-crimson-shrine", "朱砂双联", "band-collage", "palace-wave-motif",
     {0.29, 0.76, 0.96, 0.64, 0.12, 0.45, 0.17, 0.12, 0.03, 0.12, 0.0, 1.0}},
    {"collage-cobalt-cosmos", "钴蓝星轨", "central-symmetrical", "orbit-stars",
     {0.04, 0.42, 1.0, 0.22, 0.04, 0.37, 0.56, 0.53, 0.0, 0.95, 0.03, 0.0}},
    {"collage-scarlet-hands", "猩红电青", "diagonal-split", "split-plane",
     {0.16, 0.91, 0.99, 0.15, 0.62, 0.36, 0.38, 0.41, 0.12, 0.05, 0.0, 0.0}},
    {"collage-twin-landscape", "双生山水", "central-symmetrical", "wave-landscape",
     {0.31, 0.69, 0.92, 0.82, 0.2, 0.42, 0.31, 0.28, 0.55, 0.02, 0.0, 0.0}},
    {"collage-win95-cyber", "弹窗瀑布", "depth-character-kv", "win95-cascade",
     {0.25, 0.48, 0.86, 0.12, 0.11, 0.26, 0.48, 0.37, 0.88, 0.37, 0.0, 0.0}},
    {"collage-yellow-vinyl", "明黄黑胶", "diagonal-split", "vinyl-disc",
     {0.8, 0.79, 0.94, 0.2, 0.78, 0.61, 0.14, 0.22, 0.04, 0.03, 0.0, 0.0}},
    {"collage-duotone-fish", "双色月相", "band-collage", "glitch-bands",
     {0.72, 0.5, 0.91, 0.19, 0.19, 0.66, 0.13, 0.26, 0.35, 0.05, 0.0, 1.0}},
    {"collage-guoshi-palace", "国士无双", "central-symmetrical", "palace-wave-motif",
     {0.4, 0.9, 0.99, 0.9, 0.11, 0.62, 0.21, 0.2, 0.01, 0.18, 0.05, 0.0}},
    {"collage-mono-dove-grid", "白鸽星图", "band-collage", "grid-mesh",
     {0.12, 0.04, 0.08, 0.42, 0.1, 0.69, 0.12, 0.18, 0.0, 0.37, 0.02, 1.0}},
    {"collage-mobius-invert", "反相莫比乌斯", "band-collage", "mobius-ribbon",
     {0.75, 0.0, 0.02, 0.91, 0.24, 0.79, 0.12, 0.05, 0.0, 0.0, 0.0, 1.0}},
    {"collage-pop-rays", "波普放射", "radial-burst", "pop-rays",
     {0.24, 0.62, 0.99, 0.64, 0.39, 0.39, 0.29, 0.1, 0.01, 0.0, 1.0, 0.0}},
    {"live2d-cherry-kiss", "甜蜜偏执", "depth-character-kv", "stroked-display-type",
     {0.71, 0.37, 0.76, 0.33, 0.31, 0.3, 0.39, 0.14, 0.03, 0.03, 0.03, 0.0}},
}};

const char* pack_family(std::string_view id) noexcept {
    if (kaiwu::base::starts_with(id, "ark-")) return "ark";
    if (kaiwu::base::starts_with(id, "live2d-")) return "live2d";
    return "collage";
}

std::string_view trim_start_ascii_sv(std::string_view s) noexcept {
    std::size_t i = 0;
    while (i < s.size() && std::isspace(static_cast<unsigned char>(s[i]))) ++i;
    return s.substr(i);
}

bool in_list(std::string_view s, std::initializer_list<std::string_view> allowed) noexcept {
    return std::find(allowed.begin(), allowed.end(), s) != allowed.end();
}

bool safe_text(std::string_view text) {
    if (detail::has_invalid_xml_char(text)) return false;
    const std::string lower = kaiwu::base::to_lower_ascii(text);
    for (const char* forbidden : {
             "https:", "http:", "file:", "ftp:", "wss:", "ws:",
             "blob:", "javascript:", "vbscript:", "@import",
         }) {
        if (lower.find(forbidden) != std::string::npos) return false;
    }

    for (std::size_t lt = lower.find('<'); lt != std::string::npos; lt = lower.find('<', lt + 1)) {
        std::string_view after = trim_start_ascii_sv(std::string_view(lower).substr(lt + 1));
        if (kaiwu::base::starts_with(after, "script") ||
            kaiwu::base::starts_with(after, "iframe") ||
            kaiwu::base::starts_with(after, "foreignobject")) {
            return false;
        }
    }

    std::string compact;
    compact.reserve(lower.size());
    for (const char ch : lower) {
        if (!std::isspace(static_cast<unsigned char>(ch))) compact.push_back(ch);
    }
    return compact.find("url(") == std::string::npos;
}

bool offline_data(const Json& d, std::size_t depth) {
    if (depth > 14) return false;
    if (d.is_object()) {
        for (const auto& [k, v] : d.as_object()) {
            if (!safe_text(k) || !offline_data(v, depth + 1)) return false;
        }
        return true;
    }
    if (d.is_array()) {
        return std::all_of(d.as_array().begin(), d.as_array().end(),
            [&](const Json& item) { return offline_data(item, depth + 1); });
    }
    if (auto s = d.try_string()) return safe_text(*s);
    return true;
}

EditorialError bad_image() {
    return EditorialError(
        400,
        "INVALID_IMAGE",
        "Expected a readable static local PNG up to 20 MiB and 8 million pixels");
}

struct LoadedPng {
    std::size_t width = 0;
    std::size_t height = 0;
    std::vector<std::uint8_t> rgba;
    std::string hash;
};

LoadedPng read_png_image(std::string_view raw) {
    constexpr std::uint64_t kLimit = 20ULL * 1024ULL * 1024ULL;
    const std::filesystem::path path =
        detail::resolve_local_path_checked(raw, "Linked paths are not allowed");
    if (kaiwu::base::to_lower_ascii(kaiwu::base::path_to_utf8(path.extension())) != ".png") {
        throw bad_image();
    }

    std::vector<std::uint8_t> bytes;
    if (detail::read_file_bounded_bytes(path, kLimit, bytes) != detail::BoundedReadStatus::Ok ||
        !is_png_signature_and_iend(bytes)) {
        throw bad_image();
    }

    RgbaRaster raster;
    std::string err;
    if (!decode_png_rgba(bytes, raster, err)) throw bad_image();

    bool any_visible = false;
    for (std::size_t i = 3; i < raster.data.size(); i += 4) {
        if (raster.data[i] > 0) {
            any_visible = true;
            break;
        }
    }
    if (!any_visible) throw bad_image();

    return LoadedPng{raster.width, raster.height, std::move(raster.data), kaiwu::base::sha256_hex(bytes)};
}

double light_color(Color c) noexcept { return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
double chroma_color(Color c) noexcept { return std::max({c[0], c[1], c[2]}) - std::min({c[0], c[1], c[2]}); }
double sat_color(Color c) noexcept { return chroma_color(c) / std::max(std::max({c[0], c[1], c[2]}), 1.0); }

std::string hex_color(Color c) {
    char buf[16]{};
    std::snprintf(
        buf, sizeof(buf), "#%02X%02X%02X",
        static_cast<unsigned>(std::clamp(c[0], 0.0, 255.0)),
        static_cast<unsigned>(std::clamp(c[1], 0.0, 255.0)),
        static_cast<unsigned>(std::clamp(c[2], 0.0, 255.0)));
    return std::string(buf);
}

double distance_sq(Color a, Color b) noexcept {
    const double d0 = a[0] - b[0], d1 = a[1] - b[1], d2 = a[2] - b[2];
    return d0 * d0 + d1 * d1 + d2 * d2;
}

double round6(double x) noexcept {
    const double r = std::round(x * 1e6) / 1e6;
    return (r == 0.0) ? 0.0 : r;
}

double unit_clamp(double x) noexcept { return std::clamp(x, 0.0, 1.0); }

struct SampledImage {
    std::size_t w = 0;
    std::size_t h = 0;
    std::vector<Color> colors;
    double vivid_area = 0.0;
};

SampledImage sample_image(const LoadedPng& img) {
    const std::size_t width = img.width;
    const std::size_t height = img.height;
    const double scale = std::min(160.0 / static_cast<double>(std::max(width, height)), 1.0);
    const std::size_t w = std::max<std::size_t>(static_cast<std::size_t>(std::round(static_cast<double>(width) * scale)), 1);
    const std::size_t h = std::max<std::size_t>(static_cast<std::size_t>(std::round(static_cast<double>(height) * scale)), 1);

    double vivid_pixels = 0.0;
    std::vector<Color> colors;
    colors.reserve(w * h);

    for (std::size_t y = 0; y < h; ++y) {
        const std::size_t j_start = y * height / h, j_end = (y + 1) * height / h;
        for (std::size_t x = 0; x < w; ++x) {
            const std::size_t i_start = x * width / w, i_end = (x + 1) * width / w;
            Color sum = {0.0, 0.0, 0.0};
            double n = 0.0;
            for (std::size_t j = j_start; j < j_end; ++j) {
                for (std::size_t i = i_start; i < i_end; ++i) {
                    const std::uint8_t* p = &img.rgba[4 * (j * width + i)];
                    const double alpha = static_cast<double>(p[3]);
                    const std::uint8_t peak = std::max({p[0], p[1], p[2]});
                    const auto range = static_cast<std::uint8_t>(peak - std::min({p[0], p[1], p[2]}));
                    if (range > 50 && static_cast<double>(range) > 0.45 * static_cast<double>(peak)) {
                        vivid_pixels += alpha;
                    }
                    for (std::size_t k = 0; k < 3; ++k) {
                        sum[k] += alpha * static_cast<double>(p[k]) + (255.0 - alpha) * 255.0;
                    }
                    n += 255.0;
                }
            }
            colors.push_back(Color{std::round(sum[0] / n), std::round(sum[1] / n), std::round(sum[2] / n)});
        }
    }
    return SampledImage{w, h, std::move(colors), vivid_pixels / (255.0 * static_cast<double>(width) * static_cast<double>(height))};
}

std::vector<std::pair<Color, std::size_t>> cluster_colors(const std::vector<Color>& colors) {
    std::uint32_t state = 37u;
    auto random = [&]() -> double {
        state = state * 1664525u + 1013904223u;
        return static_cast<double>(state) / 4294967296.0;
    };

    const std::size_t first_idx = std::min(
        static_cast<std::size_t>(random() * static_cast<double>(colors.size())),
        colors.size() - 1);
    std::vector<std::pair<Color, std::size_t>> bins = {{colors[first_idx], 0}};
    std::vector<double> weights(colors.size(), std::numeric_limits<double>::infinity());

    while (bins.size() < 6) {
        double total = 0.0;
        const Color last_c = bins.back().first;
        for (std::size_t i = 0; i < colors.size(); ++i) {
            weights[i] = std::min(weights[i], distance_sq(colors[i], last_c));
            total += weights[i];
        }
        if (total == 0.0) break;
        double pick = random() * total;
        std::optional<std::size_t> chosen;
        for (std::size_t i = 0; i < weights.size(); ++i) {
            pick -= weights[i];
            if (pick < 0.0) {
                chosen = i;
                break;
            }
        }
        if (!chosen) break;
        bins.push_back({colors[*chosen], 0});
    }

    for (int iter = 0; iter < 18; ++iter) {
        std::array<Color, 6> sums{};
        for (auto& b : bins) b.second = 0;
        for (const auto& c : colors) {
            std::size_t at = 0;
            double best = std::numeric_limits<double>::infinity();
            for (std::size_t j = 0; j < bins.size(); ++j) {
                if (const double d = distance_sq(c, bins[j].first); d < best) {
                    best = d;
                    at = j;
                }
            }
            bins[at].second += 1;
            for (std::size_t k = 0; k < 3; ++k) sums[at][k] += c[k];
        }
        bool moved = false;
        for (std::size_t i = 0; i < bins.size(); ++i) {
            if (bins[i].second == 0) continue;
            const double cnt = static_cast<double>(bins[i].second);
            const Color next = {
                std::round(sums[i][0] / cnt),
                std::round(sums[i][1] / cnt),
                std::round(sums[i][2] / cnt),
            };
            if (next != bins[i].first) moved = true;
            bins[i].first = next;
        }
        if (!moved) break;
    }

    bins.erase(std::remove_if(bins.begin(), bins.end(), [](const auto& b) { return b.second == 0; }), bins.end());
    std::stable_sort(bins.begin(), bins.end(), [](const auto& a, const auto& b) { return a.second > b.second; });
    return bins;
}

double row_correlation(const double* a, const double* b, std::size_t len, int shift) noexcept {
    const std::size_t a_skip = (shift < 0) ? static_cast<std::size_t>(-shift) : 0;
    const std::size_t b_skip = (shift > 0) ? static_cast<std::size_t>(shift) : 0;
    if (a_skip >= len || b_skip >= len) return 0.0;
    const std::size_t count = std::min(len - a_skip, len - b_skip);
    double x = 0.0, y = 0.0, xx = 0.0, yy = 0.0, xy = 0.0;
    for (std::size_t i = 0; i < count; ++i) {
        const double u = a[a_skip + i], v = b[b_skip + i];
        x += u; y += v; xx += u * u; yy += v * v; xy += u * v;
    }
    const double n = static_cast<double>(count);
    const double variance = (n * xx - x * x) * (n * yy - y * y);
    return (variance > 1e-6) ? ((n * xy - x * y) / std::sqrt(variance)) : 0.0;
}

double projection_score(const std::vector<double>& lines) {
    if (lines.empty()) return 0.0;
    const double n = static_cast<double>(lines.size());
    double sum = 0.0;
    for (const double v : lines) sum += v;
    const double mean = sum / n;
    auto moment = [&](int p) {
        double acc = 0.0;
        for (const double v : lines) {
            const double d = v - mean;
            acc += (p == 2) ? (d * d) : (d * d * d * d);
        }
        return acc / n;
    };
    const double second = moment(2);
    if (second < 1e-5) return 0.0;
    std::size_t peaks = 0;
    const double thresh = std::max(mean * 1.2, 0.025);
    for (std::size_t i = 0; i < lines.size(); ++i) {
        const double next_val = (i + 1 < lines.size()) ? lines[i + 1] : 0.0;
        if (lines[i] > thresh && (i == 0 || lines[i] > lines[i - 1]) && lines[i] >= next_val) ++peaks;
    }
    return unit_clamp((static_cast<double>(peaks) - 2.0) / 5.0) *
           unit_clamp(moment(4) / (2.0 * second * second));
}

std::pair<Json, Json> analyze_structure(
    std::size_t w,
    std::size_t h,
    const std::vector<Color>& colors,
    FeatureVec& v) {
    std::vector<double> a(colors.size());
    double low = 255.0, high = 0.0;
    for (std::size_t i = 0; i < colors.size(); ++i) {
        a[i] = light_color(colors[i]);
        low = std::min(low, a[i]);
        high = std::max(high, a[i]);
    }
    const double gain = (high > low) ? std::min(255.0 / (high - low), 8.0) : 8.0;
    for (double& val : a) val = (val - low) * gain;

    std::vector<double> rows(h, 0.0), cols(w, 0.0);
    const double n = static_cast<double>(a.size());
    double energy = 0.0, diagonal = 0.0, radial = 0.0, cx = 0.0, cy = 0.0;
    double edges = 0.0, flips = 0.0, quiet = 0.0, border = 0.0;
    double sum = 0.0, squares = 0.0, mirror = 0.0, shift = 0.0, shift2 = 0.0;
    double axis_x = 0.0, axis_y = 0.0, last = -3.0, prev_mean = 0.0, prev_sd = 0.0;
    int jumps = 0, major = 0;
    const double sqrt3 = std::sqrt(3.0);

    for (std::size_t y = 0; y < h; ++y) {
        const double* row = &a[y * w];
        double mean = 0.0, sq = 0.0;
        for (std::size_t x = 0; x < w; ++x) {
            const std::size_t i = y * w + x;
            const double p = a[i];
            const std::size_t l = (x > 0) ? 1 : 0;
            const std::size_t r = (x + 1 < w) ? 1 : 0;
            const std::size_t t = (y > 0) ? (i - w) : i;
            const std::size_t b = (y + 1 < h) ? (i + w) : i;
            mean += p;
            sq += p * p;
            mirror += p * row[w - 1 - x];

            const double gx = (a[t + r] - a[t - l] + 2.0 * (a[i + r] - a[i - l]) + a[b + r] - a[b - l]) / 4.0;
            const double gy = (a[b - l] - a[t - l] + 2.0 * (a[b] - a[t]) + a[b + r] - a[t + r]) / 4.0;
            const double e = std::hypot(gx, gy);
            const double u = (static_cast<double>(x) + 0.5) / static_cast<double>(w);
            const double z = (static_cast<double>(y) + 0.5) / static_cast<double>(h);

            if (std::max(std::abs(u - 0.5), std::abs(z - 0.5)) > 0.25) {
                border += 1.0;
                if (e < 6.0 && std::abs(a[i - l] - p) + std::abs(a[t] - p) < 10.0) quiet += 1.0;
            }
            if ((p - a[i - l]) * (p - a[i + r]) > 225.0 || (p - a[t]) * (p - a[b]) > 225.0) flips += 1.0;
            if (e < 8.0) continue;

            edges += 1.0;
            energy += e;
            cx += e * u;
            cy += e * z;
            if (std::min(std::abs(gx), std::abs(gy)) * sqrt3 >= std::max(std::abs(gx), std::abs(gy))) diagonal += e;
            if (std::abs(gx) > 3.0 * std::abs(gy)) cols[x] += e / (255.0 * static_cast<double>(h));
            if (std::abs(gy) > 3.0 * std::abs(gx)) rows[y] += e / (255.0 * static_cast<double>(w));
            const double dx = static_cast<double>(x) + 0.5 - static_cast<double>(w) / 2.0;
            const double dy = static_cast<double>(y) + 0.5 - static_cast<double>(h) / 2.0;
            if (std::abs(dx * gx + dy * gy) < 0.24 * e * std::hypot(dx, dy)) {
                radial += e;
                axis_x += (gx * gx - gy * gy) / e;
                axis_y += 2.0 * gx * gy / e;
            }
        }

        sum += mean;
        squares += sq;
        mean /= static_cast<double>(w);
        const double sd = std::sqrt(std::max(sq / static_cast<double>(w) - mean * mean, 0.0));
        if (y > 0) {
            if (std::abs(sd - prev_sd) + std::abs(mean - prev_mean) > 42.0 &&
                static_cast<double>(y) - last >= std::max(3.0, static_cast<double>(h) * 0.09)) {
                jumps += 1;
                last = static_cast<double>(y);
                std::size_t diff_cnt = 0;
                const double* prev_row = &a[(y - 1) * w];
                for (std::size_t x = 0; x < w; ++x) {
                    if (std::abs(row[x] - prev_row[x]) > 30.0) ++diff_cnt;
                }
                if (static_cast<double>(diff_cnt) > static_cast<double>(w) * 0.6) major += 1;
            }
            const double* prev = &a[(y - 1) * w];
            double best = row_correlation(prev, row, w, 0) + 0.08;
            double offset = 0.0;
            const int max_d = std::min(8, static_cast<int>(w) / 4);
            for (int d = 1; d <= max_d; ++d) {
                for (int s : {-d, d}) {
                    if (const double score = row_correlation(prev, row, w, s); score > best && score > 0.55) {
                        best = score;
                        offset = static_cast<double>(s);
                    }
                }
            }
            shift += offset;
            shift2 += offset * offset;
        }
        prev_sd = sd;
        prev_mean = mean;
    }

    const double variance = squares - sum * sum / n;
    v[3] = round6((variance < 1e-6) ? 1.0 : unit_clamp((mirror - sum * sum / n) / variance));
    v[4] = round6(diagonal / std::max(energy, 1.0));
    v[5] = round6(quiet / std::max(border, 1.0));
    v[6] = round6(edges / n);
    v[7] = round6(unit_clamp(2.0 * flips / n));
    const double mean_shift = shift / static_cast<double>(h);
    v[8] = round6(unit_clamp((shift2 / static_cast<double>(h) - mean_shift * mean_shift) / 5.0));
    v[9] = round6(std::sqrt(projection_score(rows) * projection_score(cols)));
    v[10] = unit_clamp((radial / std::max(energy, 1.0) - 0.23) * 2.2) *
            unit_clamp(1.0 - std::hypot(axis_x, axis_y) / std::max(radial, 1.0));
    v[11] = ((jumps >= 3 || major >= 2) && jumps <= 8 && v[9] < 0.25 && v[6] < 0.26) ? 1.0 : 0.0;

    std::array<std::pair<const char*, double>, 6> scores = {{
        {"central-symmetrical", 0.35 + 0.42 * v[3] + 0.6 * v[9]},
        {"framed-editorial", v[5] * (1.0 - v[6])},
        {"diagonal-split", 1.36 * v[4]},
        {"band-collage", 1.18 * v[11]},
        {"radial-burst", 1.6 * v[10]},
        {"depth-character-kv", 0.28 + 0.48 * (1.0 - v[3]) + 0.15 * (1.0 - v[5])},
    }};
    std::stable_sort(scores.begin(), scores.end(), [](const auto& lhs, const auto& rhs) {
        return lhs.second > rhs.second;
    });

    auto focal = [&](double z) { return (energy > 0.0) ? round6(z / energy) : 0.5; };
    Json composition = Json::object({
        {"skeleton", Json(scores[0].first)},
        {"symmetryScore", Json(v[3])},
        {"diagonalEnergy", Json(v[4])},
        {"whitespaceRatio", Json(v[5])},
        {"focalPoint", Json::object({{"x", Json(focal(cx))}, {"y", Json(focal(cy))}})},
    });
    Json texture = Json::object({
        {"edgeDensity", Json(v[6])},
        {"halftoneScore", Json(v[7])},
        {"glitchRowVariance", Json(v[8])},
        {"gridLineScore", Json(v[9])},
    });
    return {std::move(composition), std::move(texture)};
}

std::pair<std::string, bool> v2_subject(std::string_view raw, bool matte) {
    LoadedPng loaded = read_png_image(raw);
    const std::size_t w = loaded.width;
    const std::size_t h = loaded.height;
    auto& rgba = loaded.rgba;

    std::vector<std::size_t> border;
    border.reserve(2 * w + 2 * h);
    for (std::size_t i = 0; i < w * h; ++i) {
        if (i < w || i >= w * (h - 1) || i % w == 0 || i % w == w - 1) border.push_back(i);
    }

    auto ratio = [&](const std::vector<std::uint8_t>& data) -> double {
        std::size_t transparent = 0;
        for (const std::size_t idx : border) {
            if (data[4 * idx + 3] < 240) ++transparent;
        }
        return static_cast<double>(transparent) / static_cast<double>(border.size());
    };

    if (matte && ratio(rgba) < 0.8) {
        Color bg = {0.0, 0.0, 0.0};
        for (std::size_t k = 0; k < 3; ++k) {
            std::vector<std::uint8_t> values;
            values.reserve(border.size());
            for (const std::size_t idx : border) {
                if (rgba[4 * idx + 3] >= 240) values.push_back(rgba[4 * idx + k]);
            }
            if (!values.empty()) {
                std::sort(values.begin(), values.end());
                bg[k] = static_cast<double>(values[values.size() / 2]);
            }
        }

        std::vector<bool> visited(w * h, false);
        std::vector<std::size_t> queue = border;
        while (!queue.empty()) {
            const std::size_t i = queue.back();
            queue.pop_back();
            if (visited[i]) continue;
            visited[i] = true;
            std::uint8_t* p = &rgba[4 * i];
            const double d = std::sqrt(distance_sq(
                Color{static_cast<double>(p[0]), static_cast<double>(p[1]), static_cast<double>(p[2])}, bg));
            if (p[3] > 0 && d > 52.0) continue;
            const double a = unit_clamp((d - 26.0) / 26.0);
            p[3] = round_clamp_u8(static_cast<double>(p[3]) * a);
            if (a > 0.0) {
                for (std::size_t k = 0; k < 3; ++k) {
                    p[k] = round_clamp_u8((static_cast<double>(p[k]) - (1.0 - a) * bg[k]) / a);
                }
            }
            if (i % w > 0) queue.push_back(i - 1);
            if (i % w + 1 < w) queue.push_back(i + 1);
            if (i >= w) queue.push_back(i - w);
            if (i + w < w * h) queue.push_back(i + w);
        }
    }

    const bool opaque = ratio(rgba) < 0.25;
    if (matte && opaque) {
        throw EditorialError(400, "OPAQUE_SUBJECT_BOX", "Supply a transparent subject or disable autoMatte");
    }
    bool any_fg = false;
    for (std::size_t i = 3; i < rgba.size(); i += 4) {
        if (rgba[i] > 15) { any_fg = true; break; }
    }
    if (!any_fg) throw EditorialError(400, "EMPTY_SUBJECT", "No foreground after matting");

    RgbaRaster out_raster{w, h, std::move(rgba)};
    std::vector<std::uint8_t> encoded;
    std::string err;
    if (!encode_png_rgba(out_raster, encoded, err)) {
        throw EditorialError::internal("Failed to encode v2 subject PNG: " + err);
    }
    return {"data:image/png;base64," + kaiwu::base::base64_encode(encoded), opaque};
}

Json export_v2(const Json& input, Json spec, Json audit, std::string svg, std::string html) {
    Json result = Json::object({
        {"ok", Json(true)},
        {"templateId", spec.at("templateId")},
        {"width", spec.at("width")},
        {"height", spec.at("height")},
        {"aspect", spec.at("aspect")},
        {"audit", std::move(audit)},
        {"svgSha256", Json(kaiwu::base::sha256_hex(svg))},
        {"htmlSha256", Json(kaiwu::base::sha256_hex(html))},
    });

    if (auto raw = get_str(input, "outDir")) {
        const std::filesystem::path dir =
            detail::resolve_local_path_checked(*raw, "Linked paths are not allowed");
        const std::string doc = kaiwu::base::dump_json(spec, 2);
        result["writtenFiles"] = detail::write_output_bundle_noclobber(
            dir,
            {
                {"docJson", "doc.json", doc},
                {"svg", "poster.svg", svg},
                {"html", "poster.html", html},
            },
            "Use a fresh output directory");
        result["docSha256"] = Json(kaiwu::base::sha256_hex(doc));
    } else {
        result["svg"] = Json(std::move(svg));
        result["html"] = Json(std::move(html));
    }

    if (get_str(spec, "templateId").value_or("") == "custom-style-created") {
        result["docId"] = spec.at("docId");
        result["styleDna"] = spec.at("sourceStyleDna");
    } else {
        result["spec"] = std::move(spec);
    }
    return result;
}

const Prototype* validate_dna(const Json& d) {
    auto req_dna = [](bool cond) {
        if (!cond) throw EditorialError::invalid("INVALID_STYLE_DNA");
    };
    auto fraction = [](const Json* x) noexcept {
        auto v = x ? x->try_double() : std::nullopt;
        return v.has_value() && std::isfinite(*v) && *v >= 0.0 && *v <= 1.0;
    };
    auto req_obj = [&](const Json& parent, std::string_view key) -> const Json& {
        const Json* p = get_field(parent, key);
        req_dna(p != nullptr && p->is_object());
        return *p;
    };

    req_dna(d.is_object() && offline_data(d, 0));
    const Json& syn = req_obj(d, "synthesis");
    const Json& dim = req_obj(d, "sourceDimensions");
    const Json& pal = req_obj(d, "palette");
    const Json& comp = req_obj(d, "composition");
    const Json& tex = req_obj(d, "texture");

    const Json* top_matches = get_field(syn, "topMatches");
    req_dna(top_matches && top_matches->is_array() && top_matches->as_array().size() == 3);
    const auto& matches = top_matches->as_array();

    req_dna(get_str(d, "schemaVersion").value_or("") == "3.7.2");
    auto sha = get_str(d, "sourceSha256");
    req_dna(sha && sha->size() == 64 && std::all_of(sha->begin(), sha->end(), is_hex_digit));
    auto dna_id = get_str(d, "dnaId");
    req_dna(dna_id && !dna_id->empty() && dna_id->size() <= 128);

    for (const char* k : {"width", "height"}) req_dna(get_u64(dim, k).value_or(0) > 0);
    auto hint = get_str(dim, "aspectHint");
    req_dna(hint && in_list(*hint, {"3:4", "9:16", "16:9", "1:1"}));

    for (const char* k : {"dominantBackdrop", "secondaryBackdrop", "primaryAccent", "secondaryAccent", "ink"}) {
        req_dna(valid_color(get_field(pal, k)));
    }
    auto pol = get_str(pal, "polarity");
    req_dna(pol && in_list(*pol, {"dark", "vivid", "inverted"}));
    auto cr = get_double(pal, "contrastRatio");
    req_dna(cr && std::isfinite(*cr) && *cr >= 1.0 && *cr <= 21.0);
    req_dna(fraction(get_field(pal, "saturationScore")));

    const Json& focal = req_obj(comp, "focalPoint");
    req_dna(fraction(get_field(focal, "x")) && fraction(get_field(focal, "y")));
    auto skel = get_str(comp, "skeleton");
    req_dna(skel && std::any_of(kPacks.begin(), kPacks.end(), [&](const Prototype& p) { return *skel == p.skeleton; }));
    for (const char* k : {"symmetryScore", "diagonalEnergy", "whitespaceRatio"}) req_dna(fraction(get_field(comp, k)));
    for (const char* k : {"edgeDensity", "halftoneScore", "glitchRowVariance", "gridLineScore"}) {
        req_dna(fraction(get_field(tex, k)));
    }

    auto blend = get_str(syn, "recommendedBlendMode");
    req_dna(blend && in_list(*blend, {"difference", "screen", "normal", "multiply", "overlay", "exclusion", "color-dodge"}));
    const Json* prims = get_field(syn, "recommendedPrimitives");
    req_dna(prims && prims->is_array() &&
            std::all_of(prims->as_array().begin(), prims->as_array().end(), [](const Json& x) { return x.is_string(); }));

    for (const auto& m : matches) {
        auto tid = get_str(m, "templateId");
        auto fam = get_str(m, "family");
        bool matched = tid && fam && std::any_of(kPacks.begin(), kPacks.end(), [&](const Prototype& p) {
            return *tid == p.id && *fam == pack_family(p.id);
        });
        const Json* reason = get_field(m, "reason");
        req_dna(matched && fraction(get_field(m, "similarity")) && reason && reason->is_string());
    }

    auto top_id = get_str(matches[0], "templateId");
    for (const auto& pack : kPacks) {
        if (top_id && *top_id == pack.id) return &pack;
    }
    throw EditorialError::invalid("INVALID_STYLE_DNA");
}

std::string draw_v2_svg(const Json& doc) {
    const double width = doc.at("width").as_double();
    const double height = doc.at("height").as_double();
    const std::string w_str = detail::fmt_num(width);
    const std::string h_str = detail::fmt_num(height);

    std::string svg;
    svg.reserve(32768);
    svg += "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"" + w_str + "\" height=\"" + h_str +
           "\" viewBox=\"0 0 " + w_str + " " + h_str + "\" style=\"isolation:isolate\">";

    for (const auto& l : doc.at("layers").as_array()) {
        const Json& p = l.at("props");
        const Json& t = l.at("transform");
        const std::string& kind = l.at("kind").as_string();
        const std::string& id = l.at("id").as_string();
        const double x = t.at("x").as_double() * width;
        const double y = t.at("y").as_double() * height;
        const double w = t.at("width").as_double() * width;
        const double h = t.at("height").as_double() * height;
        const std::string color(get_str(p, "color").value_or("none"));
        const std::string text = detail::xml_escape_basic(get_str(p, "text").value_or(""));
        const std::uint64_t font = get_u64(p, "fontSize").value_or(32);

        svg += "<g data-layer-id=\"" + id + "\" data-layer-kind=\"" + kind + "\" data-eu-role=\"" +
               l.at("euRole").as_string() + "\" data-locked=\"" +
               std::string(l.at("locked").as_bool() ? "true" : "false") +
               "\" style=\"mix-blend-mode:" + l.at("blendMode").as_string() + ";opacity:" +
               detail::fmt_num(l.at("opacity").as_double()) + "\" transform=\"translate(" +
               detail::fmt_num(x) + " " + detail::fmt_num(y) + ") rotate(" +
               detail::fmt_num(t.at("rotation").as_double()) + ")\" fill=\"" + color + "\" color=\"" +
               color + "\">";

        if (kind == "subject-image") {
            svg += "<image href=\"" + doc.at("assets").at("subject").as_string() + "\" x=\"" +
                   detail::fmt_num(-w / 2.0) + "\" y=\"" + detail::fmt_num(-h / 2.0) + "\" width=\"" +
                   detail::fmt_num(w) + "\" height=\"" + detail::fmt_num(h) +
                   "\" preserveAspectRatio=\"xMidYMid meet\"/>";
        } else if (kind == "text-block" || kind == "stroked-display-type" || kind == "vertical-calligraphy") {
            const char* style = (kind == "stroked-display-type")
                ? "fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\""
                : ((kind == "vertical-calligraphy") ? "writing-mode=\"vertical-rl\"" : "");
            svg += "<text " + std::string(style) +
                   " text-anchor=\"middle\" dominant-baseline=\"central\" font-size=\"" +
                   std::to_string(font) + "\" font-family=\"serif\" font-weight=\"900\">" + text + "</text>";
        } else {
            svg += "<g transform=\"scale(" + detail::fmt_num(w / 1000.0) + " " +
                   detail::fmt_num(h / 1000.0) + ")\">";
            auto state = static_cast<std::uint32_t>(get_u64(p, "seed").value_or(1));
            auto random = [&]() -> std::uint32_t {
                state = state * 1664525u + 1013904223u;
                return state % 1000u;
            };

            if (kind == "backdrop-gradient" || kind == "accent-plate") {
                svg += "<rect x=\"-500\" y=\"-500\" width=\"1000\" height=\"1000\"/>";
            } else if (kind == "mobius-ribbon") {
                for (int j = 0; j < 19; ++j) {
                    const std::string ds = std::to_string(220 + j * 12);
                    svg += "<path d=\"M0 0C-" + ds + " -500 -560 -60 -380 160S-" + ds +
                           " 290 0 0C" + ds + " -500 560 -60 380 160S" + ds +
                           " 290 0 0\" stroke=\"currentColor\" stroke-width=\"4\" fill=\"none\" transform=\"rotate(" +
                           std::to_string(j - 23) + ")\"/>";
                }
            } else if (kind == "path-ring-text") {
                std::string repeated;
                const std::string unit_txt = text + " · ";
                repeated.reserve(unit_txt.size() * 14);
                for (int r = 0; r < 14; ++r) repeated += unit_txt;
                svg += "<defs><path id=\"ring_" + id +
                       "\" d=\"M-420 0A420 420 0 1 1 420 0A420 420 0 1 1 -420 0\"/></defs><text font-size=\"" +
                       detail::fmt_num(static_cast<double>(font) * 1000.0 / w) +
                       "\" letter-spacing=\"6\"><textPath href=\"#ring_" + id + "\">" + repeated +
                       "</textPath></text>";
            } else if (kind == "orbit-stars" || kind == "astrolabe-dial" || kind == "vinyl-disc") {
                const int rings = (kind == "vinyl-disc") ? 32 : 3;
                for (int j = 0; j < rings; ++j) {
                    svg += "<circle r=\"" + std::to_string(448 - 11 * j) +
                           "\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\"/>";
                }
                const std::uint64_t count = get_u64(p, "count").value_or(60);
                for (std::uint64_t j = 0; j < count; ++j) {
                    const char* mark = (kind == "orbit-stars")
                        ? "M0-490 Q4-451 38-450 Q3-448 0-410 Q-3-448 -38-450 Q-4-451 0-490"
                        : ((j % 5 == 0) ? "M-5-448h10v72h-10z" : "M-2-448h4v30h-4z");
                    svg += "<path transform=\"rotate(" + std::to_string(j * 360 / count) + ")\" d=\"" + mark + "\"/>";
                }
            } else if (kind == "grid-mesh") {
                for (int j = -500; j <= 500; j += 50) {
                    const std::string js = std::to_string(j);
                    svg += "<path stroke=\"currentColor\" d=\"M-500 " + js + "h1000M" + js + " -500v1000\"/>";
                }
            } else if (kind == "particle-flock") {
                const std::uint64_t count = get_u64(p, "count").value_or(18);
                for (std::uint64_t j = 0; j < count; ++j) {
                    const int px = static_cast<int>(random()) - 500;
                    const int py = static_cast<int>(random()) - 500;
                    const std::uint32_t pr = random() % 8 + 1;
                    svg += "<circle cx=\"" + std::to_string(px) + "\" cy=\"" + std::to_string(py) +
                           "\" r=\"" + std::to_string(pr) + "\"/>";
                }
            } else if (kind == "halftone-field") {
                for (int j = 0; j < 40; ++j) {
                    for (int k = 0; k < 40; ++k) {
                        svg += "<circle cx=\"" + std::to_string(j * 25 - 488) + "\" cy=\"" +
                               std::to_string(k * 25 - 488) + "\" r=\"" + std::to_string(2 + k / 6) + "\"/>";
                    }
                }
            } else if (kind == "glitch-bands") {
                for (int j = 0; j < 28; ++j) {
                    const int rx = static_cast<int>(random()) - 550;
                    const int ry = static_cast<int>(random()) - 500;
                    const std::uint32_t rw = random() / 3;
                    const std::uint32_t rh = random() % 11 + 2;
                    svg += "<rect x=\"" + std::to_string(rx) + "\" y=\"" + std::to_string(ry) +
                           "\" width=\"" + std::to_string(rw) + "\" height=\"" + std::to_string(rh) + "\"/>";
                }
            } else if (kind == "split-plane") {
                svg += "<path d=\"M-500-500H500L-500 500Z\"/>";
            } else if (kind == "pop-rays") {
                for (int j = 0; j < 24; ++j) {
                    svg += "<path transform=\"rotate(" + std::to_string(j * 15) + ")\" d=\"M0 0L-30-750H30Z\"/>";
                }
            } else if (kind == "win95-cascade") {
                for (int j = 0; j < 9; ++j) {
                    svg += "<g transform=\"translate(" + std::to_string(-490 + 62 * j) + " " +
                           std::to_string(-480 + 88 * j) +
                           ")\"><rect width=\"450\" height=\"230\" stroke=\"currentColor\" stroke-width=\"4\" fill=\"white\"/>"
                           "<rect width=\"450\" height=\"42\"/><text x=\"32\" y=\"145\" font-size=\"32\">" +
                           text + "</text></g>";
                }
            } else if (kind == "mountain-silhouette") {
                svg += "<path d=\"M-500 320L-330-94 -220 30 -55-340 110-118 180-154 500 310V480H-500Z\"/>";
            } else if (kind == "wave-landscape" || kind == "palace-wave-motif") {
                for (int j = 0; j < 28; ++j) {
                    svg += "<path transform=\"translate(0 " + std::to_string(j * 23 - 320) +
                           ")\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"4\" "
                           "d=\"M-500 0Q-380 -290 -250 0T0 0T250 0T500 0\"/>";
                }
            } else {
                throw EditorialError::invalid("Unsupported style primitive");
            }
            svg += "</g>";
        }
        svg += "</g>";
    }
    svg += "</svg>";
    return svg;
}

bool has_nb3_options(const Json& input) noexcept {
    if (is_true(input, "noRearHair") || is_true(input, "resume")) return true;
    for (const char* k : {"project", "profile", "stage"}) {
        if (!is_null_or_missing(input, k)) return true;
    }
    return false;
}

Json run_auto_rig(const std::filesystem::path& repo, const Json& input, std::string_view action) {
    const char* script = (action == "nb3-split")
        ? "nb3-gflow-split.py"
        : ((action == "headrig-generate") ? "auto-rig-headrig.py" : "auto-rig-scene.py");

    kaiwu::base::ProcessOptions opts;
    opts.executable = kaiwu::base::find_executable_in_path("python").value_or(std::filesystem::path("python"));
    opts.env_overrides["PYTHONUTF8"] = "1";
    opts.args = {
        "-B",
        kaiwu::base::path_to_utf8(repo / "scripts" / "v37" / "motion" / script),
        "--json",
    };

    if (action == "nb3-split") {
        for (const char* key : {"project", "profile", "stage"}) {
            if (auto val = get_str(input, key)) opts.args.push_back(std::string("--") + key + "=" + std::string(*val));
        }
        if (is_true(input, "resume")) opts.args.push_back("--resume");
    }

    constexpr std::array<std::pair<const char*, const char*>, 7> kFlagMap = {{
        {"imagePath", "image"}, {"outDir", "out-dir"}, {"prompt", "prompt"},
        {"provider", "provider"}, {"mode", "mode"}, {"preset", "preset"}, {"hair", "hair"},
    }};
    for (const auto& [key, flag] : kFlagMap) {
        if (action == "nb3-split" && std::string_view(key) == "provider") continue;
        if (auto val = get_str(input, key)) opts.args.push_back(std::string("--") + flag + "=" + std::string(*val));
    }
    if (auto seed = get_i64(input, "seed")) opts.args.push_back("--seed=" + std::to_string(*seed));

    for (const auto& [key, flag] : {
             std::pair{"dryRun", "--dry-run"},
             std::pair{"runAudit", "--run-audit"},
             std::pair{"skipEyeKit", "--skip-eye-kit"},
             std::pair{"noRearHair", "--no-rear-hair"},
         }) {
        if (is_true(input, key)) opts.args.push_back(flag);
    }

    const auto proc = kaiwu::base::run_process(opts);
    if (!proc.spawned) {
        throw EditorialError::internal("Failed to spawn python auto-rig process: " + proc.error);
    }
    if (proc.ok()) {
        auto parsed = kaiwu::base::try_parse_json(proc.stdout_str);
        if (!parsed) throw EditorialError::internal("Invalid JSON from auto-rig script");
        if (is_true(*parsed, "ok") && (!is_true(input, "dryRun") || is_true(*parsed, "dryRun"))) {
            return std::move(*parsed);
        }
    }

    detail::throw_process_json_error(
        proc.stderr_str,
        "AUTO_RIG_FAILED",
        "Invalid auto-rig response",
        {
            {"INVALID_IMAGE", 400},
            {"INVALID_ARGUMENT", 400},
            {"SIFT_LOW_INLIERS", 422},
            {"REAR_HAIR_GAP_BLOCKED", 422},
            {"GFLOW_NOT_FOUND", 503},
            {"GFLOW_AUTH_EXPIRED", 502},
            {"NB3_LAYER_COUNT_MISMATCH", 502},
            {"OUTPUT_CONFLICT", 409},
        },
        false);
}

} // namespace

Json v2_template_ids() {
    Json::Array ids;
    ids.reserve(kPacks.size() + 2);
    for (const auto& p : kPacks) ids.emplace_back(p.id);
    ids.emplace_back(kLegacyEditorialIds[1]);
    ids.emplace_back(kLegacyEditorialIds[2]);
    return Json::object({{"type", Json("string")}, {"enum", Json(std::move(ids))}});
}

Json v2_render_properties() {
    Json props = render_properties();
    props["templateId"] = v2_template_ids();
    props["includePacks"] = Json::object({{"type", Json("boolean")}});
    props["aspect"]["enum"] = Json::array({"3:4", "1:1", "16:9", "9:16", "21:9"});
    return props;
}

bool v2_is_pack(const Json& input) {
    const std::string_view id = get_str(input, "templateId").value_or("");
    bool in_packs = std::any_of(kPacks.begin(), kPacks.end(), [&](const Prototype& p) { return id == p.id; });
    return in_packs && (id != "ark-chronos" || is_true(input, "includePacks"));
}

Json v2_list(const Json& input) {
    const auto filter_sv = get_str(input, "templateId");
    const std::optional<std::string> filter = filter_sv ? std::optional<std::string>(*filter_sv) : std::nullopt;
    Json catalog = list_templates(filter);
    if (is_true(input, "includePacks") || v2_is_pack(input)) {
        Json::Array packs;
        for (const auto& p : kPacks) {
            if (!filter || *filter == p.id) {
                packs.push_back(Json::object({
                    {"id", Json(p.id)},
                    {"title", Json(p.title)},
                    {"family", Json(pack_family(p.id))},
                }));
            }
        }
        catalog["packs"] = Json(std::move(packs));
    }
    return catalog;
}

Json v2_analyze(const std::string& image_path) {
    const LoadedPng img = read_png_image(image_path);
    const SampledImage sampled = sample_image(img);
    const auto bins = cluster_colors(sampled.colors);
    const Color bg = bins[0].first;
    const Color alt = (bins.size() > 1) ? bins[1].first : bg;

    std::vector<std::pair<Color, std::size_t>> accents;
    if (bins.size() > 1) accents.assign(bins.begin() + 1, bins.end());
    std::stable_sort(accents.begin(), accents.end(), [&](const auto& a, const auto& b) {
        const double sa = sat_color(a.first), sb = sat_color(b.first);
        return (sb != sa) ? (sb < sa) : (distance_sq(a.first, bg) > distance_sq(b.first, bg));
    });
    const Color accent = accents.empty() ? bg : accents[0].first;
    const Color second = (accents.size() > 1) ? accents[1].first : accent;

    auto lin = [](double n) {
        return (n <= 10.0) ? (n / 3294.6) : std::pow((n / 255.0 + 0.055) / 1.055, 2.4);
    };
    const double lum = light_color(Color{lin(bg[0]), lin(bg[1]), lin(bg[2])});
    const double black = (lum + 0.05) / 0.05;
    const double white = 1.05 / (lum + 0.05);
    const char* ink = (black > white) ? "#000000" : "#FFFFFF";

    FeatureVec v{};
    v[0] = light_color(bg) / 255.0;
    double sat_weighted = 0.0;
    for (const auto& b : bins) sat_weighted += sat_color(b.first) * static_cast<double>(b.second);
    v[1] = round6(sat_weighted / static_cast<double>(sampled.colors.size()));
    v[2] = sat_color(accent);

    const char* polarity = "dark";
    const char* surface = "深色底面";
    if (v[0] > 0.65) {
        polarity = "inverted"; surface = "明亮底面";
    } else if (sat_color(bg) > 0.45 || sampled.vivid_area > 0.25) {
        polarity = "vivid"; surface = "高饱和色域";
    }

    auto [composition, texture] = analyze_structure(sampled.w, sampled.h, sampled.colors, v);

    constexpr std::array<std::tuple<std::size_t, double, const char*>, 7> kDetailRules = {{
        {9, 0.3, "正交细网格"},
        {11, 0.0, "横向分栏"},
        {10, 0.4, "中心放射"},
        {4, 0.5, "对角切分"},
        {5, 0.7, "大面积留白"},
        {8, 0.3, "扫描错位"},
        {3, 0.55, "中轴对称"},
    }};
    const char* detail_txt = "偏心重心";
    for (const auto& [idx, thresh, label] : kDetailRules) {
        if (v[idx] > thresh) {
            detail_txt = label;
            break;
        }
    }

    auto dot = [](const FeatureVec& a, const FeatureVec& b) {
        double acc = 0.0;
        for (std::size_t i = 0; i < 12; ++i) acc += a[i] * b[i];
        return acc;
    };
    const double vv = dot(v, v);
    std::vector<std::pair<const Prototype*, double>> ranked;
    ranked.reserve(kPacks.size());
    for (const auto& p : kPacks) {
        const double denom = std::max(std::sqrt(vv * dot(p.vec, p.vec)), 1e-12);
        ranked.emplace_back(&p, round6(unit_clamp(dot(v, p.vec) / denom)));
    }
    std::stable_sort(ranked.begin(), ranked.end(), [](const auto& a, const auto& b) { return a.second > b.second; });

    const std::string accent_hex = hex_color(accent);
    const std::string& skel_str = composition.at("skeleton").as_string();
    Json::Array matches;
    for (std::size_t i = 0; i < 3 && i < ranked.size(); ++i) {
        const Prototype* p = ranked[i].first;
        const char* color_desc = (v[2] > 0.45) ? "撞色" : "灰阶过渡";
        const char* relation = (skel_str == p->skeleton) ? "构图及色调" : "色彩和纹理";
        matches.push_back(Json::object({
            {"templateId", Json(p->id)},
            {"family", Json(pack_family(p->id))},
            {"similarity", Json(ranked[i].second)},
            {"reason", Json(std::string(surface) + "、" + detail_txt + "，" + accent_hex + " " +
                            color_desc + "，与《" + p->title + "》的" + relation + "相近")},
        }));
    }

    std::vector<std::string> kinds = {ranked[0].first->motif, "accent-plate", "particle-flock"};
    for (const auto& [idx, thresh, kind] : {
             std::tuple{std::size_t{9}, 0.22, "grid-mesh"},
             std::tuple{std::size_t{7}, 0.25, "halftone-field"},
             std::tuple{std::size_t{8}, 0.25, "glitch-bands"},
         }) {
        if (v[idx] > thresh && std::find(kinds.begin(), kinds.end(), kind) == kinds.end()) {
            kinds.emplace_back(kind);
        }
    }
    Json::Array kinds_json;
    for (const auto& k : kinds) kinds_json.emplace_back(k);

    const char* blend = "normal";
    if (chroma_color(bg) < 26.0 && chroma_color(alt) < 26.0 && std::abs(light_color(bg) - light_color(alt)) > 108.0) {
        blend = "difference";
    } else if (light_color(bg) < 100.0 && v[2] > 0.55) {
        blend = "screen";
    }

    const double ratio = static_cast<double>(img.width) / static_cast<double>(img.height);
    std::array<std::pair<const char*, double>, 4> hints = {{
        {"3:4", 0.75}, {"16:9", 16.0 / 9.0}, {"1:1", 1.0}, {"9:16", 9.0 / 16.0},
    }};
    std::stable_sort(hints.begin(), hints.end(), [&](const auto& a, const auto& b) {
        return std::abs(std::log(ratio / a.second)) < std::abs(std::log(ratio / b.second));
    });

    return Json::object({
        {"schemaVersion", Json("3.7.2")},
        {"dnaId", Json("dna_" + img.hash.substr(0, 24))},
        {"sourceSha256", Json(img.hash)},
        {"sourceDimensions", Json::object({
            {"width", Json(static_cast<std::uint64_t>(img.width))},
            {"height", Json(static_cast<std::uint64_t>(img.height))},
            {"aspectHint", Json(hints[0].first)},
        })},
        {"palette", Json::object({
            {"dominantBackdrop", Json(hex_color(bg))},
            {"secondaryBackdrop", Json(hex_color(alt))},
            {"primaryAccent", Json(accent_hex)},
            {"secondaryAccent", Json(hex_color(second))},
            {"ink", Json(ink)},
            {"polarity", Json(polarity)},
            {"contrastRatio", Json(round6(std::max(black, white)))},
            {"saturationScore", Json(v[1])},
        })},
        {"composition", std::move(composition)},
        {"texture", std::move(texture)},
        {"synthesis", Json::object({
            {"topMatches", Json(std::move(matches))},
            {"recommendedPrimitives", Json(std::move(kinds_json))},
            {"recommendedBlendMode", Json(blend)},
        })},
    });
}

Json v2_create(const Json& input) {
    for (const char* k : {"title", "subtitle", "backdropWord"}) {
        if (auto s = get_str(input, k); s && !safe_text(*s)) {
            throw EditorialError::invalid("UNSAFE_CONTENT");
        }
    }

    const Json* dna_in = get_field(input, "styleDna");
    const auto ref_path = get_str(input, "referenceImagePath");
    if ((dna_in != nullptr) == ref_path.has_value()) {
        throw EditorialError::invalid("Provide exactly one referenceImagePath or styleDna");
    }
    Json dna = dna_in ? *dna_in : v2_analyze(std::string(*ref_path));
    const Prototype* p = validate_dna(dna);

    const auto title_opt = get_str(input, "title");
    if (!title_opt || kaiwu::base::trim_ascii(*title_opt).empty()) {
        throw EditorialError::invalid("Missing title");
    }
    const std::string title(*title_opt);

    const std::uint64_t seed = get_u64(input, "seed").value_or(1);
    if (seed > 9007199254740991ULL) throw EditorialError::invalid("Invalid seed");

    const std::string aspect(
        get_str(input, "aspect").value_or(dna.at("sourceDimensions").at("aspectHint").as_string()));
    const auto dims = detail::aspect_dimensions(aspect, true);
    if (!dims) throw EditorialError::invalid("Unknown aspect");
    const std::uint64_t width = dims->first;
    const std::uint64_t height = dims->second;

    Json assets = Json::object();
    Json::Array issues;
    if (auto path = get_str(input, "subjectImagePath")) {
        auto [uri, opaque] = v2_subject(*path, !is_false(input, "autoMatte"));
        assets["subject"] = Json(std::move(uri));
        if (opaque) {
            issues.push_back(Json::object({
                {"code", Json("OPAQUE_SUBJECT_BOX")},
                {"message", Json("主体四周有不透明底板")},
            }));
        }
    }

    const Json& pal = dna.at("palette");
    const Json& ink = pal.at("ink");
    const Json& bg = pal.at("dominantBackdrop");
    const Json& accent = pal.at("primaryAccent");
    const Json& secondary = pal.at("secondaryAccent");
    const Json& color = (accent == bg) ? ink : accent;

    const Json& syn = dna.at("synthesis");
    const std::string& blend = syn.at("recommendedBlendMode").as_string();
    const auto variant = static_cast<std::size_t>(seed % 3);
    const double side = (variant == 2) ? -1.0 : 1.0;
    const Json& focal = dna.at("composition").at("focalPoint");

    double x = 0.5, y = 0.5, w = 0.8, h = 0.74, angle = 0.0;
    const std::string_view skel(p->skeleton);
    if (skel == "framed-editorial") { x = 0.5; y = 0.46; w = 0.68; h = 0.56; }
    else if (skel == "diagonal-split") { x = 0.5 + 0.08 * side; y = 0.51; w = 1.24; h = 0.63; angle = -22.0 * side; }
    else if (skel == "band-collage") { x = 0.5; y = 0.5; w = 1.0; h = 0.32; }
    else if (skel == "radial-burst") { x = 0.5; y = 0.5; w = 1.42; h = 1.42; angle = static_cast<double>(seed % 30); }
    else if (skel == "depth-character-kv") { x = 0.5 + 0.09 * side; y = 0.55; w = 0.88; h = 0.94; }

    constexpr std::array<double, 3> kVarShift = {0.0, 0.055, -0.055};
    x += kVarShift[variant] + (focal.at("x").as_double() - 0.5) * 0.14;
    y += (focal.at("y").as_double() - 0.5) * 0.1;

    Json::Array layers;
    auto add_layer = [&](const std::string& id,
                         const std::string& name,
                         const std::string& kind,
                         const std::string& role,
                         std::array<double, 4> rect,
                         Json props,
                         double opacity,
                         double rotation,
                         const std::string& layer_blend) {
        layers.push_back(Json::object({
            {"id", Json(id)},
            {"name", Json(name)},
            {"kind", Json(kind)},
            {"euRole", Json(role)},
            {"visible", Json(true)},
            {"locked", Json(role == "midSubject")},
            {"opacity", Json(opacity)},
            {"blendMode", Json(layer_blend)},
            {"props", std::move(props)},
            {"transform", Json::object({
                {"x", Json(rect[0])},
                {"y", Json(rect[1])},
                {"width", Json(rect[2])},
                {"height", Json(rect[3])},
                {"rotation", Json(rotation)},
                {"scaleX", Json(1)},
                {"scaleY", Json(1)},
            })},
        }));
    };

    const std::array<double, 4> full = {0.5, 0.5, 1.0, 1.0};
    add_layer("paper", "底色", "backdrop-gradient", "backdrop", full,
              Json::object({{"color", bg}, {"color2", bg}}), 1.0, 0.0, "normal");

    if (skel == "band-collage") {
        for (int k : {1, 2}) {
            add_layer("panel_" + std::to_string(k), "分栏色面", "accent-plate", "backdrop",
                      {0.5, static_cast<double>(k) / 3.0 - 0.16, 1.0, 0.31},
                      Json::object({{"color", k == 1 ? pal.at("secondaryBackdrop") : color}}),
                      0.35, 0.0, "normal");
        }
    }

    const auto& rec_prims = syn.at("recommendedPrimitives").as_array();
    for (const char* kind : {"grid-mesh", "halftone-field", "glitch-bands"}) {
        if (std::string_view(p->motif) != kind &&
            std::any_of(rec_prims.begin(), rec_prims.end(), [&](const Json& rp) {
                auto s = rp.try_string();
                return s && *s == kind;
            })) {
            add_layer(std::string("texture_") + kind, "底纹", kind, "backdrop", full,
                      Json::object({{"seed", Json(seed)}, {"color", color}, {"density", Json(0.32)}}),
                      0.23, 0.0, blend);
        }
    }

    const std::string text(get_str(input, "backdropWord").value_or(title));
    auto font_size = [&](std::string_view s, double ratio, double max_ratio) -> std::uint64_t {
        const auto chars = std::max<std::size_t>(detail::utf8_codepoint_count(s), 1);
        const double sz = std::max(
            std::min(static_cast<double>(height) * max_ratio,
                     static_cast<double>(width) * ratio / static_cast<double>(chars)),
            8.0);
        return static_cast<std::uint64_t>(sz);
    };

    constexpr std::array<double, 3> kDisplayY = {0.62, 0.26, 0.42};
    add_layer("display", "后景字", "stroked-display-type", "bgTypography",
              {0.5, kDisplayY[variant], 1.0, 0.28},
              Json::object({{"text", Json(text)}, {"color", ink}, {"fontSize", Json(font_size(text, 0.96, 0.23))}}),
              0.26, variant == 0 ? 0.0 : -6.0 * side, "normal");

    const std::array<double, 4> plate_rect = (variant == 0)
        ? std::array<double, 4>{0.2, 0.69, 0.35, 0.19}
        : std::array<double, 4>{0.5 + 0.27 * side, 0.31, 0.35, 0.19};
    add_layer("plate", "撞色色块", "accent-plate", "bgTypography", plate_rect,
              Json::object({{"color", color}}), 0.85, angle - 12.0 * side, "normal");

    add_layer("motif", "构图主纹", p->motif, "bgTypography", {x, y, w, h},
              Json::object({
                  {"text", Json(text)},
                  {"seed", Json(seed)},
                  {"color", blend == "difference" ? Json("#FFFFFF") : color},
                  {"fontSize", Json(font_size(text, 0.7, 0.08))},
              }),
              0.81, angle, blend);

    const bool has_subject = get_str(assets, "subject").has_value();
    Json hero_props = !has_subject
        ? Json::object({{"color", ink}, {"seed", Json(seed)}})
        : (issues.empty()
            ? Json::object({{"assetKey", Json("subject")}})
            : Json::object({
                  {"assetKey", Json("subject")},
                  {"likelyOpaqueBox", Json(true)},
                  {"warning", Json("OPAQUE_SUBJECT_BOX")},
              }));
    add_layer("hero",
              has_subject ? "主体" : "中心图形",
              has_subject ? "subject-image" : "mobius-ribbon",
              "midSubject",
              {x, y, skel == "framed-editorial" ? 0.46 : 0.61, skel == "band-collage" ? 0.42 : 0.62},
              std::move(hero_props),
              1.0, 0.0, "normal");

    constexpr std::array<const char*, 3> kOrnaments = {"orbit-stars", "particle-flock", "path-ring-text"};
    add_layer("ornament", "环绕装饰", kOrnaments[variant], "fgAccent",
              {x, y, 0.83, 0.73},
              Json::object({
                  {"seed", Json(seed)},
                  {"color", secondary},
                  {"text", Json(text)},
                  {"fontSize", Json(font_size(text, 0.55, 0.037))},
                  {"count", Json(static_cast<std::uint64_t>(9 + variant * 7))},
              }),
              0.84, side * 9.0, blend);

    add_layer("particles", "星尘", "particle-flock", "fgAccent",
              {0.5, 0.5, 0.94, 0.93},
              Json::object({
                  {"color", ink},
                  {"count", Json(static_cast<std::uint64_t>(8 + variant * 11))},
                  {"seed", Json(seed % 2147483647ULL + 37ULL)},
              }),
              0.66, 0.0, "normal");

    constexpr std::array<double, 3> kTx = {0.5, 0.32, 0.68};
    const double tx = kTx[variant];
    const double ty = (variant == 2) ? 0.13 : 0.84;
    const double span = (variant == 0) ? 0.9 : 0.55;
    add_layer("title", "主标题", "text-block", "fgTypography",
              {tx, ty, span, 0.14},
              Json::object({{"text", Json(title)}, {"color", ink}, {"fontSize", Json(font_size(title, span, 0.12))}}),
              1.0, 0.0, "normal");

    if (auto sub = get_str(input, "subtitle"); sub && !sub->empty()) {
        add_layer("subtitle", "副标题", "text-block", "fgTypography",
                  {tx, ty + 0.094, span, 0.06},
                  Json::object({{"text", Json(*sub)}, {"color", ink}, {"fontSize", Json(font_size(*sub, span, 0.036))}}),
                  1.0, 0.0, "normal");
    }

    const Json* subtitle_val = get_field(input, "subtitle");
    const Json* backdrop_val = get_field(input, "backdropWord");
    const Json key = Json::array({
        dna.at("dnaId"), Json(seed), Json(title),
        subtitle_val ? *subtitle_val : Json::null(),
        backdrop_val ? *backdrop_val : Json::null(),
        Json(aspect), assets,
    });
    const std::string doc_id = "style_" + kaiwu::base::sha256_hex(kaiwu::base::dump_json(key)).substr(0, 24);
    const std::size_t layer_count = layers.size();

    Json doc = Json::object({
        {"schemaVersion", Json("3.7.2")},
        {"docId", Json(doc_id)},
        {"templateId", Json("custom-style-created")},
        {"family", Json(pack_family(p->id))},
        {"title", Json(title)},
        {"aspect", Json(aspect)},
        {"width", Json(width)},
        {"height", Json(height)},
        {"polarity", pal.at("polarity")},
        {"palette", Json::object({
            {"backdrop", bg},
            {"backdropAlt", pal.at("secondaryBackdrop")},
            {"accent", accent},
            {"accentSecondary", secondary},
            {"ink", ink},
            {"inkMuted", ink},
            {"stroke", secondary},
        })},
        {"layers", Json(std::move(layers))},
        {"sourceStyleDna", std::move(dna)},
        {"assets", std::move(assets)},
    });

    std::string svg = draw_v2_svg(doc);
    std::string html =
        "<!doctype html><html lang=\"zh-CN\"><meta charset=\"utf-8\"><title>" +
        detail::xml_escape_basic(title) +
        "</title><style>body{margin:0;background:#16171a;display:grid;place-items:center;min-height:100vh}"
        "svg{max-width:100vw;max-height:100vh;height:auto}</style><body>" +
        svg + "</body></html>";

    Json audit = Json::object({
        {"warnings", Json(std::move(issues))},
        {"layerCount", Json(static_cast<std::uint64_t>(layer_count))},
        {"lockedLayerIds", Json::array({"hero"})},
    });
    return export_v2(input, std::move(doc), std::move(audit), std::move(svg), std::move(html));
}

Json v2_render_pack(const std::filesystem::path& repo_root, const Json& input) {
    auto unavailable = []() {
        return EditorialError(503, "CAPABILITY_GAP", "The local registered V2 pack renderer and Node/tsx are required");
    };

    std::error_code ec;
    if (!std::filesystem::is_regular_file(
            repo_root / "packages" / "graphic-engine" / "src" / "editorial" / "index-v2.ts", ec) || ec) {
        throw unavailable();
    }
    if (const Json* accent = get_field(input, "accentColor"); accent && !valid_color(accent)) {
        throw EditorialError::invalid("Invalid accent color");
    }

    Json options = input;
    if (auto path = get_str(input, "subjectImagePath")) {
        auto [uri, opaque] = v2_subject(*path, !is_false(input, "autoMatte"));
        options["uri"] = Json(std::move(uri));
        options["opaque"] = Json(opaque);
    }

    static constexpr const char* kScript = R"JS(
        import {createEditorialDocV2,auditEditorialDocV2,renderEditorialDocSvg,renderEditorialDocHtml}
            from './packages/graphic-engine/src/editorial.ts';
        import {readFileSync} from 'node:fs';
        const args=JSON.parse(readFileSync(0,'utf8'));
        const doc=createEditorialDocV2(args.templateId,args.aspect?{aspect:args.aspect}:{});
        if(args.accentColor) doc.palette.accent=args.accentColor;
        if(args.primaryTitle) {
            doc.title=args.primaryTitle;
            const label=doc.layers.find(l=>l.euRole==='fgTypography'&&typeof l.props.text==='string');
            if(label) label.props.text=args.primaryTitle;
        }
        if(args.uri) {
            const hero=doc.layers.find(l=>l.kind==='subject-image'&&l.euRole==='midSubject');
            if(!hero) throw Error('Pack lacks a subject image slot');
            doc.assets.subject=args.uri;
            hero.props.assetKey='subject';
            hero.props.likelyOpaqueBox=args.opaque;
        }
        const audit=auditEditorialDocV2(doc);
        if(!audit.ok) throw Error('Document audit rejected pack');
        process.stdout.write(JSON.stringify({doc,audit,svg:renderEditorialDocSvg(doc),
            html:renderEditorialDocHtml(doc,{interactive:args.interactiveControls!==false})}));
    )JS";

    auto node = kaiwu::base::find_executable_in_path("node");
    if (!node) throw unavailable();

    kaiwu::base::ProcessOptions opts;
    opts.executable = *node;
    opts.cwd = repo_root;
    opts.args = {"--import", "tsx", "--input-type=module", "-e", kScript};
    opts.stdin_data = kaiwu::base::dump_json(options);

    const auto proc = kaiwu::base::run_process(opts);
    if (!proc.spawned) throw unavailable();
    if (!proc.ok()) throw EditorialError::invalid("V2 pack rendering or document audit failed");

    auto parsed = kaiwu::base::try_parse_json(proc.stdout_str);
    if (!parsed || !parsed->is_object()) {
        throw EditorialError::internal("Invalid JSON returned by V2 pack renderer");
    }
    auto svg_sv = get_str(*parsed, "svg");
    auto html_sv = get_str(*parsed, "html");
    if (!svg_sv || !html_sv) throw unavailable();

    Json doc = get_field(*parsed, "doc") ? *get_field(*parsed, "doc") : Json::null();
    Json audit = get_field(*parsed, "audit") ? *get_field(*parsed, "audit") : Json::null();
    return export_v2(input, std::move(doc), std::move(audit), std::string(*svg_sv), std::string(*html_sv));
}

Json v2_scene_motion(const std::filesystem::path& repo_root, const Json& input) {
    const std::string action(get_str(input, "action").value_or(""));

    auto required = [&](const char* key) -> std::string {
        auto val = get_str(input, key);
        if (!val || kaiwu::base::trim_ascii(*val).empty() ||
            kaiwu::base::starts_with(trim_start_ascii_sv(*val), "--") ||
            val->find('\0') != std::string_view::npos) {
            throw EditorialError::invalid(action + " requires " + key);
        }
        return std::string(*val);
    };

    if (action == "nb3-split") {
        (void)required("imagePath");
        for (const char* key : {"project", "profile"}) {
            if (!is_null_or_missing(input, key)) (void)required(key);
        }
        if (!is_null_or_missing(input, "stage")) {
            auto st = get_str(input, "stage");
            if (!st || !in_list(*st, {"all", "p1_body", "p2_face", "p3_hair", "p4_eyes"})) {
                throw EditorialError::invalid("Invalid nb3-split stage");
            }
        }
        if (auto prov = get_str(input, "provider")) {
            if (!in_list(*prov, {"auto", "gflow-nano3"})) {
                throw EditorialError::invalid("nb3-split requires gflow-nano3");
            }
        } else if (!is_null_or_missing(input, "provider")) {
            throw EditorialError::invalid("nb3-split requires gflow-nano3");
        }
    } else if (has_nb3_options(input)) {
        throw EditorialError::invalid("Flow split options require nb3-split");
    }

    if (in_list(action, {"auto-generate", "headrig-generate", "nb3-split"})) {
        (void)required("outDir");
        return run_auto_rig(repo_root, input, action);
    }

    if (action != "pet-dry-run" &&
        (!is_null_or_missing(input, "width") ||
         !is_null_or_missing(input, "height") ||
         !is_null_or_missing(input, "clickThrough"))) {
        throw EditorialError::invalid("Pet host options require pet-dry-run");
    }
    if (is_true(input, "dryRun") && !in_list(action, {"wallpaper-dry-run", "pet-dry-run"})) {
        throw EditorialError::invalid("dryRun requires a generation action");
    }
    if (auto mode = get_str(input, "mode"); mode && in_list(*mode, {"auto", "portrait", "landscape"})) {
        throw EditorialError::invalid("Scene mode requires auto-generate");
    }

    const char* key = (action == "gen-depth") ? "imagePath" : "projectPath";
    const std::string source = required(key);

    std::vector<std::string> args;
    if (action == "inspect") {
        args = {"inspect", "--project", source};
    } else if (action == "headrig-audit") {
        args = {"headrig-audit-sheet", "--project", source, "--out", required("outPath")};
    } else if (action == "render-frames") {
        args = {"render-frames", "--project", source, "--out-dir", required("outDir"),
                "--times", std::string(get_str(input, "times").value_or("0"))};
    } else if (action == "render-video") {
        args = {"render-video", "--project", source, "--out", required("outPath")};
    } else if (action == "audit-sheet") {
        args = {"audit-sheet", "--project", source, "--out", required("outPath"),
                "--mode", std::string(get_str(input, "mode").value_or("all"))};
    } else if (action == "gen-depth") {
        args = {"gen-depth", "--image", source, "--out", required("outPath")};
    } else if (action == "wallpaper-dry-run") {
        args = {"wallpaper", "--project", source, "--dry-run"};
    } else if (action == "pet-dry-run") {
        args = {"pet", "--project", source, "--dry-run"};
        if (auto w = get_u64(input, "width")) { args.push_back("--width"); args.push_back(std::to_string(*w)); }
        if (auto h = get_u64(input, "height")) { args.push_back("--height"); args.push_back(std::to_string(*h)); }
        if (is_true(input, "clickThrough")) args.push_back("--click-through");
    } else {
        throw EditorialError::invalid("Unsupported motion action");
    }

    if (action == "render-video") {
        args.push_back("--fps");
        args.push_back(std::to_string(get_u64(input, "fps").value_or(60)));
        if (is_true(input, "pointerOrbit")) args.push_back("--pointer-orbit");
    }
    if (in_list(action, {"inspect", "render-frames", "render-video", "audit-sheet", "headrig-audit", "pet-dry-run"}) &&
        is_true(input, "forceWarp")) {
        args.push_back("--force-warp");
    }

    std::vector<std::filesystem::path> candidates;
    if (auto env_bin = kaiwu::base::get_env_utf8("KAIWU_MOTION_BIN"); env_bin && !env_bin->empty()) {
        candidates.push_back(kaiwu::base::path_from_utf8(*env_bin));
    }
    candidates.push_back(repo_root / "native" / "kaiwu-motion-engine" / "bin" / "kaiwu_motion.exe");
    candidates.push_back(repo_root / "build" / "Kaiwu-Motion-Engine-P1" / "kaiwu_motion.exe");
    candidates.push_back(repo_root / ".." / "build" / "Kaiwu-Motion-Engine-P1" / "kaiwu_motion.exe");

    std::optional<std::filesystem::path> binary;
    for (const auto& cand : candidates) {
        std::error_code ec;
        if (std::filesystem::is_regular_file(cand, ec) && !ec) {
            binary = cand;
            break;
        }
    }
    if (!binary) {
        throw EditorialError(404, "CPP_ENGINE_NOT_FOUND", "Set KAIWU_MOTION_BIN to the location of kaiwu_motion.exe.");
    }

    std::error_code ec;
    if (!std::filesystem::is_regular_file(kaiwu::base::path_from_utf8(source), ec) || ec) {
        throw EditorialError(404, "INPUT_NOT_FOUND", std::string("Missing ") + key + ": " + source);
    }

    auto failed = [](std::string msg, std::optional<Json> det = std::nullopt) {
        return EditorialError(502, "CPP_ENGINE_FAILED", std::move(msg), std::move(det));
    };

    std::error_code abs_ec;
    const std::filesystem::path abs_bin = std::filesystem::absolute(*binary, abs_ec);
    if (abs_ec) throw failed("Failed to resolve motion binary path: " + abs_ec.message());

    kaiwu::base::ProcessOptions opts;
    opts.executable = abs_bin;
    opts.args = std::move(args);

    const auto proc = kaiwu::base::run_process(opts);
    if (!proc.spawned) throw failed(proc.error.empty() ? "Failed to launch kaiwu_motion" : proc.error);
    if (!proc.ok()) {
        throw failed(kaiwu::base::trim_ascii(proc.stderr_str), Json::object({{"exitCode", Json(proc.exit_code)}}));
    }

    auto reply = kaiwu::base::try_parse_json(proc.stdout_str);
    if (!reply || !reply->is_object()) throw failed("Invalid JSON from kaiwu_motion");

    const bool bad_reply =
        !is_true(*reply, "ok") ||
        (action == "wallpaper-dry-run" && !is_true(*reply, "dryRun")) ||
        (action == "pet-dry-run" &&
         (!is_true(*reply, "dryRun") || get_str(*reply, "mode").value_or("") != "pet" || !is_false(*reply, "windowCreated")));
    if (bad_reply) throw failed("Invalid motion response");
    return std::move(*reply);
}

Json v2_decompose_live2d(const std::filesystem::path& repo_root, const Json& input) {
    if (get_str(input, "action").value_or("") == "nb3-split" ||
        get_str(input, "provider").value_or("") == "gflow-nano3") {
        const auto depth_prov = get_str(input, "depthProvider");
        const bool bad_depth_prov =
            !is_null_or_missing(input, "depthProvider") && (!depth_prov || *depth_prov != "auto");
        if (is_true(input, "depthOnly") || !is_null_or_missing(input, "gpu") || bad_depth_prov) {
            throw EditorialError::invalid("nb3-split cannot use GPU or depth options");
        }
        Json request = input;
        request["action"] = Json("nb3-split");
        return v2_scene_motion(repo_root, request);
    }
    if (has_nb3_options(input)) throw EditorialError::invalid("Flow split options require nb3-split");

    kaiwu::base::ProcessOptions opts;
    opts.executable = kaiwu::base::find_executable_in_path("node").value_or(std::filesystem::path("node"));
    opts.args = {
        kaiwu::base::path_to_utf8(repo_root / "scripts" / "v37" / "colab" / "decompose-seethrough.mjs"),
        "--input=" + std::string(get_str(input, "imagePath").value_or("")),
        "--out=" + std::string(get_str(input, "outDir").value_or("")),
        "--gpu=" + std::string(get_str(input, "gpu").value_or("L4")),
        "--depth-provider=" + std::string(get_str(input, "depthProvider").value_or("auto")),
        is_false(input, "includeDepthMap") ? "--no-include-depth" : "--include-depth",
        "--json",
    };
    if (is_true(input, "depthOnly")) opts.args.push_back("--depth-only");
    if (is_true(input, "dryRun")) opts.args.push_back("--dry-run");

    const auto proc = kaiwu::base::run_process(opts);
    if (!proc.spawned) {
        throw EditorialError::internal("Failed to spawn node decompose script: " + proc.error);
    }
    if (proc.ok()) {
        auto parsed = kaiwu::base::try_parse_json(proc.stdout_str);
        if (!parsed) throw EditorialError::internal("Invalid JSON from decompose-seethrough.mjs");
        return std::move(*parsed);
    }

    detail::throw_process_json_error(
        proc.stderr_str,
        "DECOMPOSE_FAILED",
        "Cannot run the Colab decomposition script.",
        {
            {"INVALID_IMAGE", 400},
            {"INVALID_DEPTH_MAP", 400},
            {"INVALID_ARGUMENT", 400},
            {"COLAB_AUTH_REQUIRED", 401},
            {"OUTPUT_CONFLICT", 409},
        },
        true);
}

} // namespace kaiwu::cli::editorial
