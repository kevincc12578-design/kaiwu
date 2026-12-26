#include "editorial.hpp"
#include "editorial_v2.hpp"
#include "png_codec.hpp"

#include "base/crypto.hpp"
#include "base/fs_util.hpp"

#ifndef NOMINMAX
#define NOMINMAX
#endif
#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#include <windows.h>

#include <algorithm>
#include <array>
#include <cctype>
#include <cmath>
#include <cstdio>
#include <cstdint>
#include <deque>
#include <fstream>
#include <limits>
#include <string>
#include <string_view>
#include <tuple>
#include <vector>

namespace kaiwu::cli::editorial {

namespace {

using kaiwu::base::Json;
using detail::decode_next_utf8;
using detail::get_bool_or;
using detail::get_double;
using detail::get_field;
using detail::get_str;
using detail::get_u64;
using detail::is_valid_hex_color;
using detail::round_clamp_u8;
using detail::try_i64;
using detail::try_u64;

constexpr std::array<const char*, 8> kCommonPrimitives = {
    "DepthStack",
    "HalftoneMatrix",
    "GlitchSlice",
    "StrokedBackdropType",
    "EditorialSerifLockup",
    "LuminousStickerField",
    "InvertedPolarityTheme",
    "SubjectLockZone",
};

constexpr std::array<const char*, 4> kExtraPrimitives = {
    "AstrolabeDial",
    "VerticalCalligraphy",
    "GlassCardOverlay",
    "DualityStateSwitch",
};

constexpr std::array<const char*, 4> kAspects = {"3:4", "16:9", "1:1", "9:16"};
constexpr std::array<const char*, 3> kModes = {"dark", "vivid", "inverted"};
constexpr std::array<const char*, 5> kRoles = {
    "backdrop",
    "bgTypography",
    "midSubject",
    "fgAccent",
    "fgTypography",
};

struct TemplateSpec {
    std::string_view id;
    const char* name;
    const char* family;
    const char* note;
    const char* asset;
    std::size_t extra_offset;
    std::size_t extra_count;
    std::array<const char*, 5> labels;
    std::array<const char*, 6> default_copy;
};

constexpr std::array<TemplateSpec, 3> kTemplateSpecs = {{
    {
        "ark-chronos",
        "时序·流转",
        "舟式美学",
        "章章晴子《时序·流转》",
        "chronos-wings",
        0,
        2,
        {"暗底与天文星盘", "倾斜色块卡片", "透明主体锁区", "飞鸟与星芒装饰", "前景标尺与竖排字"},
        {"时序", "流转", "CHRONOS", "TIME HAS ITS ORDER", "TIME IS A CIRCLE\n日月往复 · 四时有序\nORBITAL STUDIES", "ARK-01 // 05.30"},
    },
    {
        "kinetic-collage",
        "失真重构",
        "故障拼贴",
        "《构成与概念拼贴》图 4/5/7",
        "fracture-bust",
        2,
        1,
        {"撞色网点与黑胶底", "后景穿插巨字", "透明主体锁区", "毛玻璃卡与故障饰件", "前景大字与条码"},
        {"SOLAR FRACTURE", "失真重构", "FRACTURE", "CONCEPT COLLAGE 05", "SIGNAL LOSS\nRECONSTRUCTED", "KINETIC-05"},
    },
    {
        "anime-duality",
        "甜蜜的偏执",
        "二次元双态 KV",
        "道晨光《CHERRY KISS》",
        "duality-sweet",
        3,
        1,
        {"暖晕纹理与光环底", "后景描边巨字与暗心", "双态角色锁区", "前景发光果冻心", "衬线主标与手写副标"},
        {"CHERRY KISS", "Sweet Obsession", "チュッ", "SWEET OBSESSION", "恋の予感", "NO.03 // DUALITY"},
    },
}};

const TemplateSpec& find_template_spec(std::string_view id) noexcept {
    for (const auto& t : kTemplateSpecs) {
        if (t.id == id) return t;
    }
    return kTemplateSpecs[2];
}

std::vector<std::string_view> split_lines_rust(std::string_view text) {
    std::vector<std::string_view> out;
    if (text.empty()) return out;
    for (std::size_t pos = 0; pos < text.size();) {
        const std::size_t nl = text.find('\n', pos);
        if (nl == std::string_view::npos) {
            out.push_back(text.substr(pos));
            break;
        }
        std::size_t end = (nl > pos && text[nl - 1] == '\r') ? (nl - 1) : nl;
        out.push_back(text.substr(pos, end - pos));
        pos = nl + 1;
    }
    return out;
}

std::vector<std::string_view> split_ascii_whitespace(std::string_view text) {
    std::vector<std::string_view> out;
    for (std::size_t i = 0; i < text.size();) {
        while (i < text.size() && std::isspace(static_cast<unsigned char>(text[i]))) ++i;
        if (i >= text.size()) break;
        const std::size_t start = i;
        while (i < text.size() && !std::isspace(static_cast<unsigned char>(text[i]))) ++i;
        out.push_back(text.substr(start, i - start));
    }
    return out;
}

Json string_array(const char* const* items, std::size_t count) {
    Json::Array arr;
    arr.reserve(count);
    for (std::size_t i = 0; i < count; ++i) arr.emplace_back(items[i]);
    return Json(std::move(arr));
}

template <std::size_t N>
Json string_array(const std::array<const char*, N>& items) {
    return string_array(items.data(), N);
}

void validate_against_schema(const Json& value, const Json& schema, const std::string& path) {
    auto invalid = [&]() { return EditorialError::invalid("Invalid value for " + path + "."); };

    auto matches_type = [&](std::string_view kind) -> bool {
        if (kind == "object") return value.is_object();
        if (kind == "array") return value.is_array();
        if (kind == "string") return value.is_string();
        if (kind == "boolean") return value.is_bool();
        if (kind == "number") return value.is_number();
        if (kind == "integer") return try_i64(value).has_value();
        if (kind == "null") return value.is_null();
        return false;
    };

    if (const Json* type_field = get_field(schema, "type")) {
        if (auto kind = type_field->try_string()) {
            if (!matches_type(*kind)) throw invalid();
        } else if (type_field->is_array()) {
            const auto& arr = type_field->as_array();
            bool ok = std::any_of(arr.begin(), arr.end(), [&](const Json& item) {
                auto k = item.try_string();
                return k && matches_type(*k);
            });
            if (!ok) throw invalid();
        }
    }

    if (const Json* enum_field = get_field(schema, "enum"); enum_field && enum_field->is_array()) {
        const auto& arr = enum_field->as_array();
        if (std::find(arr.begin(), arr.end(), value) == arr.end()) throw invalid();
    }

    if (const Json* const_field = get_field(schema, "const"); const_field && *const_field != value) {
        throw invalid();
    }

    if (auto text = value.try_string()) {
        const auto len = static_cast<std::uint64_t>(detail::utf16_codeunit_count(*text));
        if (auto min_len = get_u64(schema, "minLength"); min_len && len < *min_len) throw invalid();
        if (auto max_len = get_u64(schema, "maxLength"); max_len && len > *max_len) throw invalid();
    }

    if (auto num = try_i64(value)) {
        if (const Json* min_v = get_field(schema, "minimum")) {
            if (auto min_i = try_i64(*min_v); min_i && *num < *min_i) throw invalid();
        }
        if (const Json* max_v = get_field(schema, "maximum")) {
            if (auto max_i = try_i64(*max_v); max_i && *num > *max_i) throw invalid();
        }
    }

    if (value.is_array()) {
        if (const Json* item_schema = get_field(schema, "items")) {
            const auto& arr = value.as_array();
            for (std::size_t idx = 0; idx < arr.size(); ++idx) {
                validate_against_schema(arr[idx], *item_schema, path + "[" + std::to_string(idx) + "]");
            }
        }
    }

    if (value.is_object()) {
        const auto& obj = value.as_object();
        if (const Json* req = get_field(schema, "required"); req && req->is_array()) {
            for (const auto& req_key : req->as_array()) {
                if (auto k = req_key.try_string(); k && !obj.contains(*k)) {
                    throw EditorialError::invalid("Missing required argument " + path + "." + std::string(*k) + ".");
                }
            }
        }
        const Json* props = get_field(schema, "properties");
        const Json* add_props = get_field(schema, "additionalProperties");
        for (const auto& [k, item] : obj) {
            if (const Json* field = (props && props->is_object()) ? props->get(k) : nullptr) {
                validate_against_schema(item, *field, path + "." + k);
            } else if (add_props && add_props->is_bool() && !add_props->as_bool()) {
                throw EditorialError::invalid("Unknown argument " + path + "." + k + ".");
            } else if (add_props && add_props->is_object()) {
                validate_against_schema(item, *add_props, path + "." + k);
            }
        }
    }
}

Json metadata(std::string_view id) {
    const auto& spec = find_template_spec(id);
    const bool dual = (id == "anime-duality");

    auto make_node = [](std::string node_id, const char* level, const char* disp, const char* mut, const char* role) {
        return Json::object({
            {"id", Json(std::move(node_id))},
            {"level", Json(level)},
            {"displayName", Json(disp)},
            {"mutable", Json(mut)},
            {"layerRole", Json(role)},
        });
    };

    Json::Array nodes;
    nodes.reserve(kRoles.size() + 2);
    nodes.push_back(make_node(std::string(id), "L0", spec.name, "OPEN", "backdrop"));
    for (std::size_t i = 0; i < kRoles.size(); ++i) {
        const char* role = kRoles[i];
        nodes.push_back(make_node(
            std::string(id) + "." + role,
            "L1",
            spec.labels[i],
            std::string_view(role) == "midSubject" ? "LOCKED" : "OPEN",
            role));
    }
    nodes.push_back(make_node(std::string(id) + ".midSubject.artwork", "L2", "主体图像", "LOCKED", "midSubject"));

    Json::Array primitives;
    primitives.reserve(kCommonPrimitives.size() + spec.extra_count);
    for (const char* p : kCommonPrimitives) primitives.emplace_back(p);
    for (std::size_t i = 0; i < spec.extra_count; ++i) {
        primitives.emplace_back(kExtraPrimitives[spec.extra_offset + i]);
    }

    Json meta = Json::object({
        {"id", Json(id)},
        {"name", Json(spec.name)},
        {"styleFamily", Json(spec.family)},
        {"referenceNote", Json(spec.note)},
        {"defaultAspect", Json(dual ? "16:9" : "3:4")},
        {"supportedAspects", string_array(kAspects)},
        {"supportsDuality", Json(dual)},
        {"supportsPolarity", string_array(kModes)},
        {"primitives", Json(std::move(primitives))},
        {"defaultPrimaryAsset", Json(spec.asset)},
        {"euNodes", Json(std::move(nodes))},
    });
    if (dual) meta["defaultSecondaryAsset"] = Json("duality-obsess");
    return meta;
}

Json palette(std::string_view id, std::string_view polarity, std::optional<std::string_view> accent) {
    std::array<const char*, 7> c = {"#070B19", "#122B68", "#1356FF", "#59F9DA", "#FFFFFF", "#7998FF", "#B3DFFF"};
    if (polarity == "inverted") {
        c = {"#F5F7FB", "#E1E4FA", "#1E3CFF", "#7B2EFF", "#0E1118", "#637295", "#FFFFFF"};
    } else if (id == "ark-chronos" && polarity == "dark") {
        c = {"#07090F", "#0D1324", "#1B3BFF", "#46D6FF", "#F2F5FA", "#3A4B6E", "#D5E3FF"};
    } else if (id == "kinetic-collage" && polarity == "vivid") {
        c = {"#0A0B0D", "#1C1D21", "#FFD400", "#FFE64D", "#FFFFFF", "#858587", "#0A0B0D"};
    } else if (id == "anime-duality" && polarity == "vivid") {
        c = {"#1E0905", "#9C3B14", "#FF4F8B", "#FFB347", "#FFFDF9", "#EE966B", "#FFF5EA"};
    } else if (polarity == "dark") {
        c = {"#06081D", "#362784", "#5636FF", "#73E9FF", "#F3F6FF", "#8F9DE5", "#E2ECFF"};
    }
    return Json::object({
        {"backdrop", Json(c[0])},
        {"backdropAlt", Json(c[1])},
        {"accent", Json(accent ? std::string(*accent) : std::string(c[2]))},
        {"accentSecondary", Json(c[3])},
        {"ink", Json(c[4])},
        {"inkMuted", Json(c[5])},
        {"stroke", Json(c[6])},
    });
}

bool is_known_role(std::string_view s) noexcept {
    return std::any_of(kRoles.begin(), kRoles.end(), [&](const char* r) { return s == r; });
}

Json make_spec(const Json& input) {
    if (const Json* order = get_field(input, "layerOrder")) {
        bool valid_order = order->is_array() && order->as_array().size() == kRoles.size() &&
            std::all_of(kRoles.begin(), kRoles.end(), [&](const char* role) {
                return std::any_of(order->as_array().begin(), order->as_array().end(), [&](const Json& item) {
                    auto s = item.try_string();
                    return s && *s == role;
                });
            });
        if (!valid_order) throw EditorialError::invalid("INVALID_LAYER_ORDER");
    }

    if (const Json* hidden = get_field(input, "hiddenLayers")) {
        bool valid_hidden = hidden->is_array() &&
            std::all_of(hidden->as_array().begin(), hidden->as_array().end(), [](const Json& item) {
                auto s = item.try_string();
                return s && *s != "midSubject" && is_known_role(*s);
            });
        if (!valid_hidden) throw EditorialError::invalid("LOCKED_LAYER_HIDDEN");
    }

    validate_editorial(input);

    const std::string id(get_str(input, "templateId").value());
    const auto& tpl = find_template_spec(id);
    const Json meta = metadata(id);
    const bool dual = get_bool_or(meta, "supportsDuality", false);
    const bool kinetic = (id == "kinetic-collage");
    const auto accent = get_str(input, "accentColor");
    if (accent && !is_valid_hex_color(*accent)) {
        throw EditorialError::invalid("accentColor must be #RRGGBB");
    }
    const std::string mode(get_str(input, "polarity").value_or(id == "ark-chronos" ? "dark" : "vivid"));

    constexpr std::array<const char*, 6> kBaseCopyKeys = {
        "primaryTitle", "secondaryTitle", "backdropDisplay", "tagline", "microNote", "stampCode",
    };

    std::vector<std::pair<const char*, const char*>> copy_pairs;
    for (std::size_t i = 0; i < kBaseCopyKeys.size(); ++i) {
        copy_pairs.emplace_back(kBaseCopyKeys[i], tpl.default_copy[i]);
    }
    for (const char* opt_key : {"coordLabel", "footerCode"}) {
        if (get_field(input, opt_key) != nullptr) copy_pairs.emplace_back(opt_key, "");
    }

    Json copy = Json::object();
    for (const auto& [key, def_val] : copy_pairs) {
        const std::string value(get_str(input, key).value_or(def_val));
        const std::string_view key_sv(key);
        if (key_sv == "coordLabel" || key_sv == "footerCode" || key_sv == "stampCode") {
            const std::string text = kaiwu::base::to_lower_ascii(kaiwu::base::trim_ascii(value));
            bool bad_offline = text.empty();
            for (const char* scheme : {"http:", "https:", "ftp:", "file:"}) {
                if (text.find(scheme) != std::string::npos) {
                    bad_offline = true;
                    break;
                }
            }
            if (!bad_offline) {
                for (const auto tok : split_ascii_whitespace(text)) {
                    if (kaiwu::base::starts_with(tok, "//") && tok.find('.') != std::string_view::npos) {
                        bad_offline = true;
                        break;
                    }
                }
            }
            if (bad_offline) throw EditorialError::invalid(std::string("Expected offline text in ") + key);
        }
        if (detail::has_invalid_xml_char(value)) {
            throw EditorialError::invalid(std::string("Invalid XML character in ") + key);
        }
        copy[key] = Json(value);
    }

    const Json* aspect_in = get_field(input, "aspect");
    Json spec = Json::object({
        {"schemaVersion", Json("3.7.0")},
        {"templateId", Json(id)},
        {"aspect", aspect_in ? *aspect_in : meta.at("defaultAspect")},
        {"polarity", Json(mode)},
        {"dualityState", Json(get_str(input, "dualityState").value_or("sweet"))},
        {"palette", palette(id, mode, accent)},
        {"copy", std::move(copy)},
        {"knobs", Json::object({
            {"halftoneDensity", Json(get_double(input, "halftoneDensity").value_or(kinetic ? 0.78 : 0.0))},
            {"glitchIntensity", Json(get_double(input, "glitchIntensity").value_or(kinetic ? 0.66 : 0.0))},
            {"dialOpacity", Json(id == "ark-chronos" ? 0.87 : 0.0)},
            {"stickerCount", Json(get_u64(input, "stickerCount").value_or(dual ? 15u : 12u))},
            {"backdropTypeScale", Json(1.0)},
            {"subjectScale", Json(1.0)},
            {"seed", Json(static_cast<std::uint64_t>(3701))},
        })},
        {"glassCard", Json::object({
            {"enabled", Json(kinetic)},
            {"label", Json("NOW PLAYING")},
            {"title", Json("Love Me · Soft Spot")},
            {"subtitle", Json("01:42 / 03:28")},
        })},
        {"subjectPrimaryRef", meta.at("defaultPrimaryAsset")},
        {"primitives", meta.at("primitives")},
        {"euNodes", meta.at("euNodes")},
    });

    for (const char* key : {"layerOrder", "hiddenLayers"}) {
        if (const Json* v = get_field(input, key)) spec[key] = *v;
    }
    if (dual || get_field(input, "secondarySubjectImagePath") != nullptr) {
        const Json* sec = get_field(meta, "defaultSecondaryAsset");
        spec["subjectSecondaryRef"] = sec ? *sec : Json::null();
    }
    return spec;
}

double border_ratio(const RgbaRaster& img) {
    std::size_t total = 0;
    std::size_t transparent = 0;
    for (std::size_t y = 0; y < img.height; ++y) {
        for (std::size_t x = 0; x < img.width; ++x) {
            if (x < 2 || y < 2 || x + 2 >= img.width || y + 2 >= img.height) {
                ++total;
                if (img.data[(y * img.width + x) * 4 + 3] < 240) ++transparent;
            }
        }
    }
    return static_cast<double>(transparent) / static_cast<double>(total);
}

double mix(double a, double b, double t) noexcept { return a + (b - a) * t; }
double luma(double r, double g, double b) noexcept { return 0.2126 * r + 0.7152 * g + 0.0722 * b; }

double median_u8(std::vector<std::uint8_t>& values) {
    if (values.empty()) return 0.0;
    std::sort(values.begin(), values.end());
    const std::size_t n = values.size();
    return (static_cast<double>(values[(n - 1) / 2]) + static_cast<double>(values[n / 2])) / 2.0;
}

struct BackgroundModel {
    std::size_t w = 0;
    std::size_t h = 0;
    std::array<std::array<double, 8>, 3> channels{};

    double eval(std::size_t x, std::size_t y, std::size_t k) const noexcept {
        const double u = static_cast<double>(x) / static_cast<double>(std::max<std::size_t>(w > 0 ? w - 1 : 0, 1));
        const double v = static_cast<double>(y) / static_cast<double>(std::max<std::size_t>(h > 0 ? h - 1 : 0, 1));
        const auto& ch = channels[k];
        auto curve = [](double n) noexcept { return std::clamp(n, -24.0, 24.0); };
        const double t = curve(ch[4] - (ch[0] + ch[1]) / 2.0);
        const double s = curve(ch[5] - (ch[2] + ch[3]) / 2.0);
        const double l = curve(ch[6] - (ch[0] + ch[2]) / 2.0);
        const double r = curve(ch[7] - (ch[1] + ch[3]) / 2.0);
        return mix(mix(ch[0], ch[1], u), mix(ch[2], ch[3], u), v) +
               4.0 * u * (1.0 - u) * mix(t, s, v) +
               4.0 * v * (1.0 - v) * mix(l, r, u);
    }
};

BackgroundModel compute_background(const RgbaRaster& img) {
    BackgroundModel model{img.width, img.height, {}};
    const std::size_t w = img.width;
    const std::size_t h = img.height;
    const std::size_t radius = std::min<std::size_t>(8, std::min(w, h) / 64);
    const std::array<std::pair<std::size_t, std::size_t>, 8> samples = {{
        {0, 0}, {w - 1, 0}, {0, h - 1}, {w - 1, h - 1},
        {w / 2, 0}, {w / 2, h - 1}, {0, h / 2}, {w - 1, h / 2},
    }};

    for (std::size_t k = 0; k < 3; ++k) {
        std::vector<std::uint8_t> values;
        values.reserve(2 * w + 2 * h);
        auto sample = [&](std::size_t x, std::size_t y) {
            const std::size_t p = 4 * (y * w + x);
            if (img.data[p + 3] >= 240) values.push_back(img.data[p + k]);
        };
        for (std::size_t x = 0; x < w; ++x) { sample(x, 0); sample(x, h - 1); }
        for (std::size_t y = 1; y + 1 < h; ++y) { sample(0, y); sample(w - 1, y); }

        const double center = median_u8(values);
        const double n = static_cast<double>(std::max<std::size_t>(values.size(), 1));
        double sum = 0.0;
        for (const std::uint8_t val : values) sum += static_cast<double>(val);
        const double mean = sum / n;
        double sq_sum = 0.0;
        for (const std::uint8_t val : values) {
            const double diff = static_cast<double>(val) - mean;
            sq_sum += diff * diff;
        }
        const double sigma = std::sqrt(sq_sum / n);

        for (std::size_t si = 0; si < samples.size(); ++si) {
            const auto [sx, sy] = samples[si];
            std::vector<std::uint8_t> local;
            const std::size_t v_lo = (sy > radius) ? (sy - radius) : 0;
            const std::size_t v_hi = std::min(sy + radius, h - 1);
            const std::size_t u_lo = (sx > radius) ? (sx - radius) : 0;
            const std::size_t u_hi = std::min(sx + radius, w - 1);
            for (std::size_t v = v_lo; v <= v_hi; ++v) {
                for (std::size_t u = u_lo; u <= u_hi; ++u) {
                    const std::size_t p = 4 * (v * w + u);
                    if (img.data[p + 3] >= 240) local.push_back(img.data[p + k]);
                }
            }
            const double value = median_u8(local);
            model.channels[k][si] =
                (local.empty() || std::abs(value - center) > std::max(32.0, 2.6 * sigma)) ? center : value;
        }
    }
    return model;
}

double sobel_at(const std::vector<std::uint8_t>& light, std::size_t i, std::size_t w) noexcept {
    const std::size_t l = (i % w != 0) ? 1 : 0;
    const std::size_t r = (i % w < w - 1) ? 1 : 0;
    const std::size_t a = (i < w) ? i : (i - w);
    const std::size_t b = (i + w >= light.size()) ? i : (i + w);
    auto val = [&](std::size_t j) noexcept { return static_cast<int>(light[j]); };
    const int dx = val(a + r) - val(a - l) + 2 * (val(i + r) - val(i - l)) + val(b + r) - val(b - l);
    const int dy = val(b - l) - val(a - l) + 2 * (val(b) - val(a)) + val(b + r) - val(a + r);
    return std::sqrt(static_cast<double>(dx * dx + dy * dy)) / 4.0;
}

void flood_border(std::size_t w, std::size_t h, std::vector<std::uint8_t>& pass) {
    std::deque<std::size_t> queue;
    auto visit = [&](std::size_t i) {
        if (pass[i] == 1) {
            pass[i] = 2;
            queue.push_back(i);
        }
    };
    for (std::size_t x = 0; x < w; ++x) { visit(x); visit((h - 1) * w + x); }
    for (std::size_t y = 0; y < h; ++y) { visit(y * w); visit((y + 1) * w - 1); }
    while (!queue.empty()) {
        const std::size_t i = queue.front();
        queue.pop_front();
        if (i % w != 0) visit(i - 1);
        if (i % w < w - 1) visit(i + 1);
        if (i >= w) visit(i - w);
        if (i + w < w * h) visit(i + w);
    }
}

std::uint8_t pixel_chroma(const std::uint8_t* p) noexcept {
    return static_cast<std::uint8_t>(std::max({p[0], p[1], p[2]}) - std::min({p[0], p[1], p[2]}));
}

void strip_floor_shadow(
    const RgbaRaster& img,
    const std::vector<std::uint8_t>& light,
    std::vector<std::uint8_t>& pass) {
    const std::size_t w = img.width;
    const std::size_t h = img.height;
    for (std::size_t x = 0; x < w; ++x) {
        std::size_t y = h - 1;
        while (static_cast<double>(y) >= static_cast<double>(h) * 0.55 && pass[y * w + x] == 2) {
            if (y == 0) break;
            --y;
        }
        if (y + 2 >= h || static_cast<double>(y) < static_cast<double>(h) * 0.55) continue;
        const int floor_val = static_cast<int>(light[(y + 2) * w + x]);
        if (floor_val < 100) continue;

        int previous = floor_val;
        int minimum = floor_val;
        bool rising = false;
        std::size_t end = y;
        const std::size_t span = static_cast<std::size_t>(std::ceil(static_cast<double>(h) * 0.09));
        const std::size_t j_min = (y > span) ? (y - span) : 0;
        for (std::size_t j = y + 1; j-- > j_min;) {
            const std::size_t i = j * w + x;
            const int value = static_cast<int>(light[i]);
            if (pixel_chroma(&img.data[i * 4]) > 28 || std::abs(value - previous) > 45 ||
                (rising && previous - value > 4) || value > floor_val + 5) {
                break;
            }
            minimum = std::min(minimum, value);
            rising = rising || (value > minimum + 6);
            previous = value;
            if (floor_val - minimum > 145 && rising) break;
            end = j;
        }
        if (y - end >= 3 && floor_val - minimum >= 8) {
            for (std::size_t j = end; j <= y; ++j) pass[j * w + x] = 2;
        }
    }
}

RgbaRaster crop_raster(RgbaRaster img) {
    const std::size_t w = img.width;
    const std::size_t h = img.height;
    std::size_t left = w, top = h, right = 0, bottom = 0;
    for (std::size_t i = 0, count = w * h; i < count; ++i) {
        if (img.data[i * 4 + 3] < 16) continue;
        left = std::min(left, i % w);
        top = std::min(top, i / w);
        right = std::max(right, i % w + 1);
        bottom = std::max(bottom, i / w + 1);
    }
    if (right == 0) return img;
    const std::size_t dx = (w + 24) / 25;
    const std::size_t dy = (h + 24) / 25;
    left = (left > dx) ? (left - dx) : 0;
    top = (top > dy) ? (top - dy) : 0;
    right = std::min(w, right + dx);
    bottom = std::min(h, bottom + dy);

    RgbaRaster out{right - left, bottom - top, {}};
    out.data.reserve(out.width * out.height * 4);
    for (std::size_t y = top; y < bottom; ++y) {
        const auto* begin = img.data.data() + (y * w + left) * 4;
        out.data.insert(out.data.end(), begin, begin + out.width * 4);
    }
    return out;
}

RgbaRaster auto_matte(RgbaRaster img) {
    constexpr double kFeather = 0.28;
    constexpr double kHard = 7.0 + 44.0 * 0.34;
    constexpr double kSoft = kHard * (1.0 + 0.55 * (0.4 + kFeather));

    const std::size_t w = img.width;
    const std::size_t h = img.height;
    const std::size_t count = w * h;
    const BackgroundModel bg = compute_background(img);

    std::vector<std::uint8_t> light(count);
    for (std::size_t i = 0; i < count; ++i) {
        const std::uint8_t* p = &img.data[i * 4];
        light[i] = round_clamp_u8(luma(p[0], p[1], p[2]));
    }

    std::vector<std::uint8_t> pass(count, 0);
    std::vector<std::uint8_t> ramp(count, 0);
    for (std::size_t i = 0; i < count; ++i) {
        const std::uint8_t* p = &img.data[i * 4];
        const std::size_t x = i % w;
        const std::size_t y = i / w;
        const double dr = static_cast<double>(p[0]) - bg.eval(x, y, 0);
        const double dg = static_cast<double>(p[1]) - bg.eval(x, y, 1);
        const double db = static_cast<double>(p[2]) - bg.eval(x, y, 2);
        const double dl = luma(dr, dg, db);
        const bool shadow = pixel_chroma(p) < 18 && dl >= -42.0 && dl <= -10.0;
        const double dist = std::sqrt(dl * dl + (dr - dg) * (dr - dg) + (db - dg) * (db - dg)) *
                            (shadow ? 0.5 : 1.0);
        const double t = std::clamp((dist - kHard) / (kSoft - kHard), 0.0, 1.0);
        ramp[i] = round_clamp_u8(255.0 * t * t * (3.0 - 2.0 * t));
        if (p[3] == 0 || (dist < kHard && sobel_at(light, i, w) < 2.6 + 4.0 * 0.34)) {
            pass[i] = 1;
        }
    }

    flood_border(w, h, pass);
    strip_floor_shadow(img, light, pass);

    if (count > 2 * (w + 1)) {
        for (std::size_t i = w + 1; i < count - (w + 1); ++i) {
            if (pass[i] == 2 || i % w == 0 || i % w == w - 1) continue;
            std::size_t neighbors = 0;
            for (std::size_t j : {i - w, i, i + w}) {
                for (std::size_t k = j - 1; k <= j + 1; ++k) {
                    if (pass[k] == 2) ++neighbors;
                }
            }
            if (neighbors >= 5 || (neighbors > 0 && ramp[i] == 0)) pass[i] = 3;
        }
    }

    std::vector<std::uint8_t> alpha = std::move(light);
    for (std::size_t i = 0; i < count; ++i) {
        const std::uint8_t a = img.data[4 * i + 3];
        const bool adjacent =
            (i % w != 0 && pass[i - 1] >= 2) ||
            (i % w < w - 1 && pass[i + 1] >= 2) ||
            (i >= w && pass[i - w] >= 2) ||
            (i + w < count && pass[i + w] >= 2);
        if (pass[i] >= 2) alpha[i] = 0;
        else if (adjacent) alpha[i] = round_clamp_u8(static_cast<double>(a) * static_cast<double>(ramp[i]) / 255.0);
        else alpha[i] = a;
    }

    const double blend_weight = 1.0 - std::pow(1.0 - kFeather, 4);
    for (std::size_t i = 0; i < count; ++i) {
        std::uint8_t* p = &img.data[i * 4];
        const std::size_t x = i % w;
        const std::size_t y = i / w;
        const std::size_t l = (x != 0) ? 1 : 0;
        const std::size_t r = (x < w - 1) ? 1 : 0;
        const std::size_t u = (y > 0) ? (i - w) : i;
        const std::size_t d = (y < h - 1) ? (i + w) : i;
        auto row = [&](std::size_t j) noexcept {
            return static_cast<double>(alpha[j - l]) + 2.0 * static_cast<double>(alpha[j]) +
                   static_cast<double>(alpha[j + r]);
        };
        const double blurred = (row(u) + 2.0 * row(i) + row(d)) / 16.0;
        const std::uint8_t a = std::min(p[3], round_clamp_u8(mix(static_cast<double>(alpha[i]), blurred, blend_weight)));
        if (a > 0 && a <= 245 && a < p[3]) {
            const double opacity = static_cast<double>(a) / 255.0;
            const double denom = std::max(opacity, 0.22);
            for (std::size_t k = 0; k < 3; ++k) {
                p[k] = round_clamp_u8((static_cast<double>(p[k]) - (1.0 - opacity) * bg.eval(x, y, k)) / denom);
            }
        }
        p[3] = a;
    }

    return crop_raster(std::move(img));
}

std::vector<std::uint8_t> read_bounded_file(const std::filesystem::path& path, std::uint64_t limit) {
    std::vector<std::uint8_t> data;
    switch (detail::read_file_bounded_bytes(path, limit, data)) {
        case detail::BoundedReadStatus::Ok:
            return data;
        case detail::BoundedReadStatus::Unavailable:
            throw EditorialError::invalid("Subject file unavailable");
        case detail::BoundedReadStatus::NotRegularOrTooLarge:
            throw EditorialError::invalid("Subject must be a file of at most 20 MiB");
        case detail::BoundedReadStatus::ExceededDuringRead:
            throw EditorialError::invalid("Subject exceeds 20 MiB");
        case detail::BoundedReadStatus::IoFailed:
            throw EditorialError::internal("Failed reading subject file");
    }
    return data;
}

std::optional<std::string> load_asset(
    const std::filesystem::path& root,
    std::optional<std::string_view> custom,
    Json& key,
    bool enabled,
    bool& opaque) {
    constexpr std::uint64_t kLimit = 20ULL * 1024ULL * 1024ULL;
    std::filesystem::path path;
    if (custom) {
        path = detail::resolve_local_path_checked(*custom, "Linked path traversal is not allowed");
    } else {
        path = root / "assets" / "v37" / "editorial" / (std::string(key.try_string().value_or("")) + ".png");
        std::error_code ec;
        if (!std::filesystem::exists(path, ec) || ec) {
            key = Json("vector-fallback");
            return std::nullopt;
        }
    }

    std::vector<std::uint8_t> data = read_bounded_file(path, kLimit);
    std::string ext = kaiwu::base::to_lower_ascii(kaiwu::base::path_to_utf8(path.extension()));
    if (!ext.empty() && ext[0] == '.') ext.erase(ext.begin());

    std::string kind;
    if (ext == "png" && is_png_signature_and_iend(data)) {
        kind = "png";
    } else if ((ext == "jpg" || ext == "jpeg") && is_jpeg_signature_and_eoi(data)) {
        kind = "jpeg";
    } else {
        throw EditorialError::invalid("Expected local PNG or JPEG image");
    }

    if (custom) {
        if (kind == "jpeg" && !enabled) {
            opaque = true;
        } else {
            RgbaRaster image;
            std::string err;
            if (kind == "jpeg") {
                if (!decode_jpeg_rgba(data, image, err)) throw EditorialError::invalid("Cannot decode subject JPEG");
            } else if (!decode_png_rgba(data, image, err)) {
                if (err == "Subject must contain 1 to 8,000,000 pixels" || err == "Expected static PNG") {
                    throw EditorialError::invalid(err);
                }
                throw EditorialError::invalid("Cannot decode subject PNG");
            }
            double ratio = border_ratio(image);
            if (enabled && ratio < 0.8) {
                RgbaRaster cutout = auto_matte(std::move(image));
                ratio = border_ratio(cutout);
                std::vector<std::uint8_t> encoded;
                if (!encode_png_rgba(cutout, encoded, err)) {
                    throw EditorialError::internal("Failed to encode matted PNG: " + err);
                }
                data = std::move(encoded);
                kind = "png";
            }
            opaque = opaque || (ratio < 0.25);
        }
        key = Json("sha256:" + kaiwu::base::sha256_hex(data));
    }

    return "data:image/" + kind + ";base64," + kaiwu::base::base64_encode(data);
}

std::string label_xml(const Json& v) { return detail::xml_escape_no_colon(v.as_string()); }

double luminance_hex(std::string_view hex) {
    constexpr std::array<double, 3> kWeights = {0.2126, 0.7152, 0.0722};
    auto nibble = [](char c) -> int {
        if (c >= '0' && c <= '9') return c - '0';
        if (c >= 'a' && c <= 'f') return c - 'a' + 10;
        if (c >= 'A' && c <= 'F') return c - 'A' + 10;
        return 0;
    };
    double sum = 0.0;
    for (std::size_t i = 0; i < 3; ++i) {
        const double x = static_cast<double>((nibble(hex[1 + 2 * i]) << 4) | nibble(hex[2 + 2 * i])) / 255.0;
        const double lin = (x <= 0.04045) ? (x / 12.92) : std::pow((x + 0.055) / 1.055, 2.4);
        sum += kWeights[i] * lin;
    }
    return sum;
}

std::string theme_css(const Json& p, std::string_view mode) {
    const std::string& base = p.at("backdrop").as_string();
    const std::string& alt = p.at("backdropAlt").as_string();
    const std::string& ink = p.at("ink").as_string();
    const std::string& muted = p.at("inkMuted").as_string();
    const std::string& accent = p.at("accent").as_string();
    const std::string& second = p.at("accentSecondary").as_string();
    const std::string& stroke = p.at("stroke").as_string();
    const char* on_accent = (luminance_hex(accent) > 0.179) ? "#07080A" : "#FFFFFF";

    std::string s;
    s.reserve(512);
    if (mode != "inverted") s += ".arkSubject{filter:drop-shadow(0 18px 28px rgba(0,0,0,0.68))}";
    s += ".paper{fill:" + base + "}.ink{fill:" + ink + "}.hair{stroke:" + muted + "}.line{stroke:" + ink + "}\n";
    s += " .accent{fill:" + accent + "}.edge{stroke:" + accent + "}.second{fill:" + second +
         "}.key{stroke:" + stroke + "}.outline{stroke:" + base + "}\n";
    s += " .onAccent{fill:" + std::string(on_accent) + ";color:" + std::string(on_accent) +
         "}.shade{stop-color:" + base + "}.light{stop-color:" + alt + "}.tint{stop-color:" + accent + "}";
    return s;
}

std::string dial_svg(double opacity) {
    std::string s;
    s.reserve(16384);
    s += "<g opacity=\"" + detail::fmt_num(opacity) + "\" fill=\"none\" class=\"line\">\n";
    s += " <circle r=\"370\"/><circle r=\"414\"/><circle r=\"425\" stroke-dasharray=\"1 5\"/>\n";
    s += " <circle r=\"319\" opacity=\".48\"/><ellipse rx=\"450\" ry=\"213\" transform=\"rotate(-32)\" opacity=\".5\"/>\n";
    s += " <path d=\"M-440 0H440M0-440V440\" stroke-dasharray=\"5 8\" opacity=\".5\"/>";
    for (int i = 0; i < 180; ++i) {
        const int len = (i % 15 == 0) ? 26 : ((i % 5 == 0) ? 15 : 6);
        s += "<path transform=\"rotate(" + std::to_string(2 * i) + ")\" d=\"M0 -414v" + std::to_string(len) + "\"/>";
    }
    constexpr std::array<const char*, 12> kNumerals = {
        "XII", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI",
    };
    for (int i = 0; i < 12; ++i) {
        s += "<text class=\"ink\" stroke=\"none\" font-family=\"Georgia,serif\" font-size=\"27\" transform=\"rotate(" +
             std::to_string(i * 30) + ")\" y=\"-336\">" + kNumerals[static_cast<std::size_t>(i)] + "</text>";
    }
    constexpr std::array<std::tuple<int, int, int>, 4> kSights = {{
        {0, -248, -248}, {90, 248, -248}, {180, 248, 248}, {270, -248, 248},
    }};
    for (const auto& [angle, x, y] : kSights) {
        char deg[16]{};
        std::snprintf(deg, sizeof(deg), "%03d", angle);
        s += "<g transform=\"translate(" + std::to_string(x) + " " + std::to_string(y) + ")\">\n";
        s += "        <path d=\"M-26 0h52M0 -5v10\"/><circle r=\"4\"/>\n";
        s += "        <text x=\"0\" y=\"" + std::to_string((y < 0) ? -10 : 18) +
             "\" class=\"ink\" stroke=\"none\" font-family=\"Consolas,monospace\" font-size=\"10\" "
             "textLength=\"44\" lengthAdjust=\"spacingAndGlyphs\">+" +
             std::string(deg) + "°</text></g>";
    }
    s += "</g>";
    return s;
}

struct Canvas {
    double x = 0.0;
    double y = 0.0;
    std::uint32_t width = 0;
    std::uint32_t height = 0;

    static Canvas create(std::string_view aspect) {
        const auto [w, h] = detail::aspect_dimensions(aspect, false).value_or(std::pair{1080u, 1080u});
        const double k = 450.0 / static_cast<double>(std::min(w, h));
        return Canvas{k * static_cast<double>(w), k * static_cast<double>(h), w, h};
    }

    std::string background(const Json& spec) const {
        const double w = 2.0 * x;
        const double h = 2.0 * y;
        const double density = spec.at("knobs").at("halftoneDensity").as_double();
        const std::string& id = spec.at("templateId").as_string();
        std::string s = "<rect x=\"-" + detail::fmt_num(x) + "\" y=\"-" + detail::fmt_num(y) +
                        "\" width=\"" + detail::fmt_num(w) + "\" height=\"" + detail::fmt_num(h) +
                        "\" fill=\"url(#sky)\"/>";
        if (id == "ark-chronos") {
            s += "<rect x=\"-" + detail::fmt_num(x) + "\" y=\"-" + detail::fmt_num(y) +
                 "\" width=\"" + detail::fmt_num(w) + "\" height=\"" + detail::fmt_num(h) +
                 "\" fill=\"url(#grid)\"/>";
            for (double sign : {-1.0, 1.0}) {
                s += "<path class=\"line\" d=\"M-" + detail::fmt_num(x - 40.0) + " " +
                     detail::fmt_num(sign * (y - 83.0)) + "h" + detail::fmt_num(w - 80.0) +
                     "\" stroke-width=\"8\" stroke-dasharray=\"1 9\"/>";
            }
            s += dial_svg(spec.at("knobs").at("dialOpacity").as_double());
        } else if (id == "kinetic-collage") {
            s += "<path class=\"accent\" d=\"M-" + detail::fmt_num(x) + " -" + detail::fmt_num(y) +
                 "h" + detail::fmt_num(w) + "v" + detail::fmt_num(0.55 * y) + "L-" + detail::fmt_num(x) +
                 " " + detail::fmt_num(-0.2 * y) + "Z\"/><g class=\"hair\" opacity=\".75\">";
            for (int i = -14; i <= 14; ++i) {
                s += "<path d=\"M0 55L" + std::to_string(i * 145) + " " + detail::fmt_num(y) + "\"/>";
            }
            for (int i = 0; i <= 10; ++i) {
                const double py = 55.0 + static_cast<double>(i * i) * (y - 55.0) / 100.0;
                s += "<path d=\"M-" + detail::fmt_num(x) + " " + detail::fmt_num(py) + "h" + detail::fmt_num(w) + "\"/>";
            }
            s += "</g>";
        }
        if (density > 0.0) {
            s += "<circle cx=\"" + detail::fmt_num(x * 0.68) + "\" cy=\"-80\" r=\"394\" fill=\"url(#dots)\" opacity=\"" +
                 detail::fmt_num(density) + "\"/>";
        }
        return s;
    }

    std::string backdrop_type(const Json& spec) const {
        const std::string& id = spec.at("templateId").as_string();
        const std::string title = label_xml(spec.at("copy").at("backdropDisplay"));
        const double w = 1.91 * x * spec.at("knobs").at("backdropTypeScale").as_double();
        const char* cls = "key";
        const char* fill = "#120B0A";
        int stroke = 6;
        double alpha = 1.0;
        int size = 340;
        if (id == "ark-chronos") {
            cls = "line"; fill = "none"; stroke = 1; alpha = 0.5; size = 175;
        } else if (id == "kinetic-collage") {
            cls = "onAccent"; fill = "none"; stroke = 0; alpha = 1.0; size = 210;
        }
        const double py = -y * (id == "kinetic-collage" ? 0.43 : 0.10);
        std::string s = "<g transform=\"rotate(-8)\" font-family=\"Impact,Arial Black,Microsoft YaHei,sans-serif\" "
                        "font-weight=\"1000\" font-size=\"" +
                        std::to_string(size) + "\" opacity=\"" + detail::fmt_num(alpha) + "\">";
        if (id == "anime-duality") {
            s += "<text x=\"16\" y=\"" + detail::fmt_num(py + 19.0) + "\" textLength=\"" + detail::fmt_num(w) +
                 "\" lengthAdjust=\"spacingAndGlyphs\" fill=\"#3D1106\" stroke=\"#3D1106\" stroke-width=\"21\">" +
                 title + "</text>";
        }
        s += "<text y=\"" + detail::fmt_num(py) + "\" textLength=\"" + detail::fmt_num(w) +
             "\" lengthAdjust=\"spacingAndGlyphs\" class=\"" + cls + "\" fill=\"" + fill +
             "\" stroke-width=\"" + std::to_string(stroke) + "\">" + title + "</text></g>";
        if (id == "kinetic-collage") {
            s += "<g transform=\"translate(-" + detail::fmt_num(x * 0.68) + " " + detail::fmt_num(y * 0.39) +
                 ")\"><circle r=\"207\" fill=\"#08090b\"/><circle class=\"accent\" r=\"72\"/><circle class=\"paper\" r=\"12\"/>";
            for (int r = 85; r < 205; r += 7) {
                s += "<circle r=\"" + std::to_string(r) + "\" stroke=\"white\" stroke-opacity=\".24\" fill=\"none\"/>";
            }
            s += "</g>";
        }
        return s;
    }

    std::pair<double, double> subject_size(const Json& spec) const {
        const bool dual = (spec.at("templateId").as_string() == "anime-duality");
        const double scale = std::clamp(spec.at("knobs").at("subjectScale").as_double(), 0.7, 1.35);
        double h = std::min(y * (dual ? 1.68 : 1.76) * scale, y * 1.9);
        if (dual) h = std::min(h, x * 2.03);
        const double w = std::min(x * 1.9, h * (dual ? (960.0 / 536.0) : 1.0));
        return {w, h};
    }
};

std::string artwork_svg(std::optional<std::string_view> asset_uri, double w, double h, bool wide) {
    if (asset_uri) {
        const double width = wide ? (h * 960.0 / 536.0) : w;
        return "<image x=\"-" + detail::fmt_num(width / 2.0) + "\" y=\"-" + detail::fmt_num(h / 2.0) +
               "\" width=\"" + detail::fmt_num(width) + "\" height=\"" + detail::fmt_num(h) +
               "\" preserveAspectRatio=\"xMidYMid meet\" href=\"" + std::string(*asset_uri) + "\"/>";
    }
    return "<g transform=\"scale(" + detail::fmt_num(std::min(w / 410.0, h / 640.0)) +
           ")\"><path d=\"M0-320 205-50 143 214 0 320-143 214-205-50Z\" class=\"ink\"/>"
           "<path class=\"accent\" d=\"M0-320 205-50 0 56-143 214Z\"/>"
           "<path class=\"paper\" d=\"M0 56 205-50 0 320Z\"/></g>";
}

std::string subject_svg(
    const Canvas& c,
    const Json& spec,
    std::optional<std::string_view> primary,
    std::optional<std::string_view> secondary,
    double w,
    double h) {
    const bool both = spec.contains("subjectSecondaryRef");
    const bool intense = (spec.at("dualityState").as_string() == "intense") && both;
    const auto primary_ref = get_str(spec, "subjectPrimaryRef").value_or("");
    const auto secondary_ref = get_str(spec, "subjectSecondaryRef").value_or("");

    std::string portrait;
    if (primary_ref == "chronos-wings" && spec.at("aspect").as_string() != "16:9") {
        const double top = std::max(177.0 - c.y, -h / 2.0);
        const double height = h / 2.0 - top;
        portrait = "<g transform=\"translate(0 " + detail::fmt_num(top + height / 2.0) + ")\">" +
                   artwork_svg(primary, w, height, false) + "</g>";
    } else {
        portrait = artwork_svg(primary, w, h, primary_ref == "duality-sweet");
    }

    std::string s = "<g id=\"art\"><g id=\"sweet\" opacity=\"" + std::string(intense ? "0" : "1") + "\">" +
                    portrait + "</g>";
    if (both) {
        s += "<g id=\"intense\" opacity=\"" + std::string(intense ? "1" : "0") + "\">" +
             artwork_svg(secondary, w, h, secondary_ref == "duality-obsess") + "</g>";
    }
    s += "</g>";

    const double intensity = spec.at("knobs").at("glitchIntensity").as_double();
    const std::uint64_t seed = try_u64(spec.at("knobs").at("seed")).value_or(3701);
    const auto count = static_cast<std::uint64_t>(std::ceil(intensity * 28.0));
    constexpr std::array<const char*, 3> kSliceColors = {"#1EEFFF", "#FFD400", "#FF325D"};
    const bool kinetic = (spec.at("templateId").as_string() == "kinetic-collage");
    for (std::uint64_t i = 0; i < count; ++i) {
        const double y = (static_cast<double>((seed + 389 * i) % 953) / 953.0 - 0.5) * h * 0.85;
        const double dx = ((i % 2 == 0) ? 1.0 : -1.0) * (18.0 + static_cast<double>((i * 43) % 88)) * intensity;
        const std::uint64_t dy = 3 + (i * 11) % 25;
        if (kinetic && y + static_cast<double>(dy) > -0.48 * c.y && y < 0.24 * c.y) continue;
        s += "<clipPath id=\"slice" + std::to_string(i) + "\"><rect x=\"-" + detail::fmt_num(w / 2.0) +
             "\" y=\"" + detail::fmt_num(y) + "\" width=\"" + detail::fmt_num(w) + "\" height=\"" +
             std::to_string(dy) + "\"/></clipPath>\n";
        s += " <g clip-path=\"url(#slice" + std::to_string(i) +
             ")\"><use href=\"#art\" transform=\"translate(" + detail::fmt_num(dx) +
             " 0)\"/><path stroke=\"" + kSliceColors[static_cast<std::size_t>(i % 3)] +
             "\" opacity=\".85\" d=\"M" + detail::fmt_num(dx * 2.0) +
             " " + detail::fmt_num(y) + "h" + detail::fmt_num(dx * 2.5) + "\" stroke-width=\"3\"/></g>";
    }
    return s;
}

std::string plate_svg(const Canvas& c, const Json& spec) {
    const double x = c.x - (c.x > c.y ? 342.0 : 319.5);
    const double y = 122.4 - c.y;
    const Json& copy = spec.at("copy");
    std::string s = "<g data-plate=\"ark\" transform=\"translate(" + detail::fmt_num(x) + " " +
                    detail::fmt_num(y) + ") rotate(-8)\" text-anchor=\"start\" font-family=\"Consolas,monospace\">\n";
    s += "        <rect width=\"288\" height=\"158\" class=\"accent\"/>\n";
    s += "        <g class=\"onAccent\"><text x=\"24\" y=\"27\" font-size=\"14\" textLength=\"142\" "
         "lengthAdjust=\"spacingAndGlyphs\">" + label_xml(copy.at("stampCode")) + "</text>\n";
    s += "        <path d=\"M24 38H266M244 14h22v16m-23 0 23 -16\" stroke=\"currentColor\" fill=\"none\" stroke-width=\"2\"/>";

    const auto lines = split_lines_rust(copy.at("microNote").as_string());
    const double row = std::min(70.0 / static_cast<double>(std::max<std::size_t>(lines.size(), 1)), 18.0);
    for (std::size_t i = 0; i < lines.size(); ++i) {
        const double size = row / 1.3;
        const double width = std::min(size * 0.61 * static_cast<double>(detail::utf8_codepoint_count(lines[i])), 240.0);
        s += "<text x=\"24\" y=\"" + detail::fmt_num(44.0 + size + row * static_cast<double>(i)) +
             "\" font-size=\"" + detail::fmt_num(size) + "\" textLength=\"" + detail::fmt_num(width) +
             "\" lengthAdjust=\"spacingAndGlyphs\">" + detail::xml_escape_no_colon(lines[i]) + "</text>";
    }
    s += "</g></g>";
    return s;
}

std::string hearts_svg(const Canvas& c, const Json& spec, bool front) {
    const auto count = static_cast<std::size_t>(try_u64(spec.at("knobs").at("stickerCount")).value_or(0));
    const auto back_est = static_cast<std::size_t>(std::round(static_cast<double>(count) * 0.62));
    const std::size_t rem = (count > back_est) ? (count - back_est) : 0;
    const std::size_t highlights = std::min(std::clamp<std::size_t>(rem, 1, 6), count);
    const auto [_, h] = c.subject_size(spec);

    constexpr std::array<std::pair<double, double>, 5> kNear = {{
        {0.354, 0.59}, {0.678, 0.55}, {0.235, 0.765}, {0.74, 0.185}, {0.285, 0.15},
    }};
    constexpr std::array<std::pair<double, double>, 18> kFar = {{
        {0.11, 0.18}, {0.865, 0.146}, {0.173, 0.65}, {0.762, 0.668}, {0.37, 0.245}, {0.95, 0.53},
        {0.071, 0.82}, {0.634, 0.202}, {0.37, 0.71}, {0.123, 0.453}, {0.87, 0.90}, {0.812, 0.372},
        {0.38, 0.087}, {0.62, 0.633}, {0.055, 0.32}, {0.938, 0.72}, {0.238, 0.10}, {0.71, 0.085},
    }};

    std::string s;
    for (std::size_t i = front ? 0 : highlights, end = front ? highlights : count; i < end; ++i) {
        double hx = 0.0, hy = 0.0, size = 0.0, angle = 0.0;
        if (i == 0) {
            hx = h * 0.005;
            hy = h * 0.216;
            size = std::min(h * 0.049 / 50.0, 1.026);
            angle = -5.0;
        } else {
            const auto [u, v] = front ? kNear[i - 1] : kFar[i - highlights];
            size = 0.39 + static_cast<double>((i * 17) % 29) * (front ? 0.012 : 0.019);
            hx = (2.0 * u - 1.0) * c.x;
            hy = (2.0 * v - 1.0) * c.y;
            const double rx = h * 0.175 + 60.0 * size;
            if (std::hypot(hx / rx, (hy + h * 0.079) / (h * 0.189 + 60.0 * size)) < 1.0) {
                hx = std::copysign(1.0, hx) * rx;
            }
            angle = static_cast<double>((i * 43) % 72) - 36.0;
        }
        s += "<g data-heart=\"" + std::to_string(i) + "\" transform=\"translate(" +
             detail::fmt_fixed(hx, 2) + " " + detail::fmt_fixed(hy, 2) + ") rotate(" +
             detail::fmt_fixed(angle, 2) + ") scale(" + detail::fmt_fixed(size, 3) + ")\">";
        if (front) {
            s += "<use href=\"#heart\" class=\"accent\" filter=\"url(#glow)\"/>"
                 "<use href=\"#heart\" fill=\"url(#jelly)\" opacity=\".91\" stroke=\"#FFE1EB\" stroke-width=\"2\"/>"
                 "<ellipse cx=\"-21\" cy=\"-23\" rx=\"13\" ry=\"6\" fill=\"white\" transform=\"rotate(-27 -21 -23)\"/>";
        } else {
            constexpr std::array<const char*, 3> kTints = {"#864125", "#DC8645", "#FFF1D8"};
            s += "<use href=\"#heart\" x=\"6\" y=\"9\" fill=\"#421408\" opacity=\".8\"/>"
                 "<use href=\"#heart\" fill=\"" + std::string(kTints[i % 3]) +
                 "\" fill-opacity=\"" + detail::fmt_num((i % 3 == 2) ? 0.7 : 0.96) +
                 "\" stroke=\"#FFD29B\" stroke-width=\"2\"/>";
        }
        s += "</g>";
    }
    return s;
}

std::string particles_svg(const Canvas& c, const Json& spec) {
    std::string s;
    const Json& knobs = spec.at("knobs");
    const bool ark = (spec.at("templateId").as_string() == "ark-chronos");
    std::uint64_t seed = try_u64(knobs.at("seed")).value_or(3701);
    auto random = [&]() -> double {
        seed = (seed * 48271ULL) % 2147483647ULL;
        return static_cast<double>(seed) / 2147483647.0;
    };
    const double cx = ark ? 0.0 : -0.12;
    const double cy = ark ? 0.02 : -0.12;
    const double radius = ark ? 0.57 : 0.36;
    const std::uint64_t count = try_u64(knobs.at("stickerCount")).value_or(0);

    for (std::uint64_t i = 0; i < count; ++i) {
        double x = ((i % 2 == 0) ? -1.0 : 1.0) * (0.52 + random() * 0.35) * c.x;
        double y = (random() * 1.34 - 0.72) * c.y;
        const double size = 0.44 + random() * 0.90;
        const double angle = random() * 64.0 - 32.0;
        const double pad = size * 26.0;
        const double dx = std::max(std::abs(x - cx * c.x) - pad, 0.0);
        const double dy = std::max(std::abs(y - cy * c.y) - pad, 0.0);
        if (std::hypot(dx / c.x, dy / c.y) < radius ||
            (ark && x > c.x - 342.0 - pad && y < 281.0 + pad - c.y)) {
            if (i % 3 == 0) { x = (-0.55 + random() * 0.42) * c.x; y = (-0.82 + random() * 0.08) * c.y; }
            else if (i % 3 == 1) { x = (0.68 + random() * 0.2) * c.x; y = (-0.19 + random() * 0.37) * c.y; }
            else { x = (-0.82 + random() * 0.33) * c.x; y = (0.65 + random() * 0.15) * c.y; }
        }
        const char* mark = !ark
            ? "<path class=\"second\" d=\"M-18-1H-1V-18H1V-1H18V1H1V18H-1V1H-18Z\"/>"
            : ((i % 5 == 0)
                ? "<path class=\"second\" d=\"M0 -23Q2 -2 14 0Q2 2 0 23Q-2 2 -14 0Q-2 -2 0 -23Z\"/>"
                : "<path class=\"ink\" d=\"M-23-9Q-4-7 0 2Q6-7 19-4Q8-3 0 8Q-8-3-23-9\"/>");
        s += "<g data-particle=\"" + std::to_string(i) + "\" transform=\"translate(" +
             detail::fmt_fixed(x, 2) + " " + detail::fmt_fixed(y, 2) + ") rotate(" +
             detail::fmt_fixed(angle, 2) + ") scale(" + detail::fmt_fixed(size, 3) + ")\">" + mark + "</g>";
    }
    return s;
}

std::string decorations_svg(const Canvas& c, const Json& spec) {
    const std::string& id = spec.at("templateId").as_string();
    if (id == "ark-chronos") return particles_svg(c, spec);
    const bool kinetic = (id == "kinetic-collage");
    std::string s = kinetic ? particles_svg(c, spec) : hearts_svg(c, spec, true);

    const auto lines = split_lines_rust(spec.at("copy").at("microNote").as_string());
    const double row = std::min(108.0 / static_cast<double>(std::max<std::size_t>(lines.size(), 1)), 27.0);
    s += "<g transform=\"translate(" + detail::fmt_num(-c.x + 167.0) + " " +
         detail::fmt_num(-c.y * (kinetic ? 0.10 : 0.72)) + ") rotate(-10)\">";
    for (std::size_t i = 0; i < lines.size(); ++i) {
        const auto char_cnt = std::max<std::size_t>(detail::utf8_codepoint_count(lines[i]), 1);
        const double size = std::min(row * 0.74, 210.0 / static_cast<double>(char_cnt));
        s += "<text y=\"" + detail::fmt_num(static_cast<double>(i) * row + 6.0) +
             "\" class=\"ink outline\" style=\"paint-order:stroke\" stroke-width=\"3\" font-size=\"" +
             detail::fmt_num(size) + "\" font-weight=\"bold\">" +
             detail::xml_escape_no_colon(lines[i]) + "</text>";
    }
    s += "</g>";

    const Json& card = spec.at("glassCard");
    if (get_bool_or(card, "enabled", false)) {
        s += "<g transform=\"translate(" + detail::fmt_num(c.x - 336.0) + " " + detail::fmt_num(c.y * 0.08) +
             ")\" text-anchor=\"start\" fill=\"white\">\n"
             " <rect width=\"303\" height=\"167\" rx=\"25\" fill=\"url(#glass)\" stroke=\"white\" "
             "stroke-opacity=\".55\" style=\"backdrop-filter:blur(14px)\"/>\n"
             " <text x=\"25\" y=\"37\" font-size=\"14\" letter-spacing=\"3\">" + label_xml(card.at("label")) +
             "</text><text x=\"25\" y=\"78\" font-weight=\"bold\" font-size=\"25\">" + label_xml(card.at("title")) +
             "</text>\n"
             " <path stroke=\"white\" stroke-opacity=\".4\" d=\"M25 100H275\"/>"
             "<path class=\"edge\" stroke-width=\"5\" d=\"M25 100H151\"/>\n"
             " <text x=\"25\" y=\"138\" font-size=\"17\">" + label_xml(card.at("subtitle")) +
             "</text><path d=\"M225 121v21h6v-21zm12 0v21h6v-21zM260 121v21l16-11Z\"/></g>";
    }
    return s;
}

std::string typography_svg(const Canvas& c, const Json& spec) {
    const Json& copy = spec.at("copy");
    const double x = c.x - 42.0;
    const double y = c.y - 45.0;
    const std::string& id = spec.at("templateId").as_string();
    const bool kinetic = (id == "kinetic-collage");
    const bool ark = (id == "ark-chronos");
    const char* header = kinetic ? "onAccent" : "ink";
    const std::string coord = ark
        ? detail::xml_escape_no_colon(get_str(copy, "coordLabel").value_or("N  35°41′   /   E  139°41′"))
        : std::string("KAIWU / 37");

    std::string s = "<g font-family=\"Consolas,monospace\" font-size=\"17\" letter-spacing=\"2\">\n"
                    "    <text x=\"-" + detail::fmt_num(x) + "\" y=\"-" + detail::fmt_num(y) +
                    "\" text-anchor=\"start\" class=\"" + header + "\">" + label_xml(copy.at("stampCode")) + "</text>\n"
                    "    <text x=\"" + detail::fmt_num(x) + "\" y=\"-" + detail::fmt_num(y) +
                    "\" text-anchor=\"end\" class=\"" + header + "\">" + coord + "</text>\n"
                    "    <path class=\"hair\" d=\"M-" + detail::fmt_num(x) + " " + detail::fmt_num(y - 27.0) + "H" +
                    detail::fmt_num(x) + "\"/><text y=\"" + detail::fmt_num(y) + "\">" + label_xml(copy.at("tagline")) +
                    "</text></g>";

    constexpr const char* kSerif = "Bodoni MT,Georgia,Times New Roman,STSong,SimSun,serif";
    if (ark) {
        const std::string footer = detail::xml_escape_no_colon(
            get_str(copy, "footerCode").value_or("01  —  XII     +     00:00:00"));
        s += "<text x=\"" + detail::fmt_num(x) + "\" y=\"" + detail::fmt_num(y) +
             "\" text-anchor=\"end\" font-family=\"Consolas,monospace\" font-size=\"11\" "
             "textLength=\"196\" lengthAdjust=\"spacingAndGlyphs\">" + footer + "</text>";
        for (const auto& [sign, key] : {std::pair{-1.0, "primaryTitle"}, std::pair{1.0, "secondaryTitle"}}) {
            const std::string& text = copy.at(key).as_string();
            const double n = static_cast<double>(std::max<std::size_t>(detail::utf8_codepoint_count(text), 1));
            const double size = std::min(c.y * 0.84 / n, 145.0);
            s += "<g transform=\"translate(" + detail::fmt_num(sign * (x - 77.0)) + " " +
                 detail::fmt_num(sign * c.y * 0.34 - (n - 1.0) * size * 0.54) +
                 ")\" font-family=\"" + kSerif + "\" font-size=\"" + detail::fmt_num(size) +
                 "\" style=\"paint-order:stroke\" stroke-width=\"3\" stroke=\"black\">";
            std::size_t pos = 0, idx = 0, clen = 0;
            char32_t cp = 0;
            while (decode_next_utf8(text, pos, cp, clen)) {
                s += "<text y=\"" + detail::fmt_num(static_cast<double>(idx++) * size * 1.08 + size * 0.34) +
                     "\">" + detail::xml_escape_no_colon(std::string_view(text.data() + pos - clen, clen)) + "</text>";
            }
            s += "</g>";
        }
    } else {
        s += "<g transform=\"translate(0 " + detail::fmt_num(c.y * 0.68) + ")\">\n"
             "        <text class=\"outline\" textLength=\"" + detail::fmt_num(c.x * 1.80) +
             "\" lengthAdjust=\"spacingAndGlyphs\" font-size=\"" + std::to_string(kinetic ? 144 : 157) +
             "\" font-family=\"" + (kinetic ? "Impact,Arial Black,sans-serif" : kSerif) +
             "\" font-weight=\"" + std::to_string(kinetic ? 1000 : 700) +
             "\" stroke-width=\"7\" style=\"paint-order:stroke\">" + label_xml(copy.at("primaryTitle")) + "</text>\n"
             "        <text class=\"second outline\" x=\"" + detail::fmt_num(c.x * 0.35) +
             "\" y=\"58\" transform=\"rotate(-5)\" font-family=\"Edwardian Script ITC,Brush Script MT,Segoe Script,KaiTi,cursive\" "
             "stroke-width=\"3\" style=\"paint-order:stroke\" font-size=\"64\" font-style=\"italic\" textLength=\"" +
             detail::fmt_num(c.x * 0.87) + "\" lengthAdjust=\"spacingAndGlyphs\">" +
             label_xml(copy.at("secondaryTitle")) + "</text>";
        if (!kinetic) {
            s += "<path class=\"line\" fill=\"none\" stroke-width=\"2\" "
                 "d=\"M-391 28Q-312 60-204 28T-74 30Q-57 46-74 45Q-98 47-76 21Q-49 7-31 31M-248 33q-32-34-51 3t-46 0\"/>"
                 "<path class=\"accent\" d=\"M-213 12l5 17 17 5-17 5-5 17-5-17-17-5 17-5Z\"/>";
        }
        s += "</g>";
    }
    return s;
}

constexpr const char* kDefs =
    "<radialGradient id=\"sky\"><stop class=\"light\"/><stop offset=\"1\" class=\"shade\"/></radialGradient>\n"
    "<pattern id=\"grid\" width=\"52\" height=\"52\" patternUnits=\"userSpaceOnUse\"><path d=\"M52 0H0V52\" fill=\"none\" class=\"hair\" opacity=\".56\"/></pattern>\n"
    "<pattern id=\"dots\" width=\"12\" height=\"12\" patternUnits=\"userSpaceOnUse\"><circle cx=\"6\" cy=\"6\" r=\"3.7\" class=\"ink\"/></pattern>\n"
    "<linearGradient id=\"glass\" x2=\"1\" y2=\"1\"><stop stop-color=\"#596275\" stop-opacity=\".78\"/><stop offset=\"1\" stop-color=\"#10121B\" stop-opacity=\".88\"/></linearGradient>\n"
    "<path id=\"heart\" d=\"M0-17C-27-65-91-11 0 47C91-11 27-65 0-17Z\"/>\n"
    "<radialGradient id=\"jelly\" cx=\".34\" cy=\".26\" r=\".79\"><stop stop-color=\"#FFF1EF\"/><stop offset=\".32\" stop-color=\"#FF99C2\"/><stop offset=\".77\" class=\"tint\"/><stop offset=\"1\" stop-color=\"#B40B4D\"/></radialGradient>\n"
    "<filter id=\"glow\" x=\"-80%\" y=\"-80%\" width=\"260%\" height=\"260%\"><feGaussianBlur stdDeviation=\"13\"/></filter>";

std::string eu_attrs(const Json& node) {
    return "data-eu-id=\"" + label_xml(node.at("id")) + "\" data-eu-mutable=\"" +
           label_xml(node.at("mutable")) + "\" data-layer-role=\"" + label_xml(node.at("layerRole")) + "\"";
}

std::string svg_document(
    const Canvas& c,
    const Json& spec,
    std::optional<std::string_view> primary,
    std::optional<std::string_view> secondary) {
    const auto& nodes = spec.at("euNodes").as_array();
    const auto [w, h] = c.subject_size(spec);
    const std::string cx_s = detail::fmt_num(c.x);
    const std::string cy_s = detail::fmt_num(c.y);
    const std::string cw_s = detail::fmt_num(c.x * 2.0);
    const std::string ch_s = detail::fmt_num(c.y * 2.0);

    std::string s;
    s.reserve(32768);
    s += "<svg xmlns=\"http:&#47;&#47;www.w3.org/2000/svg\" width=\"" + std::to_string(c.width) +
         "\" height=\"" + std::to_string(c.height) + "\" viewBox=\"-" + cx_s + " -" + cy_s + " " +
         cw_s + " " + ch_s + "\" " + eu_attrs(nodes[0]) +
         " text-anchor=\"middle\" font-family=\"Arial,Microsoft YaHei,sans-serif\" class=\"ink\">\n"
         "    <title>" + label_xml(spec.at("copy").at("primaryTitle")) +
         "</title><defs><style id=\"theme\">" + theme_css(spec.at("palette"), spec.at("polarity").as_string()) +
         "</style>" + kDefs + "\n"
         "    <clipPath id=\"page\"><rect x=\"-" + cx_s + "\" y=\"-" + cy_s + "\" width=\"" + cw_s +
         "\" height=\"" + ch_s + "\"/></clipPath>\n"
         "    <clipPath id=\"lock\"><rect x=\"-" + detail::fmt_num(w / 2.0) + "\" y=\"-" +
         detail::fmt_num(h / 2.0) + "\" width=\"" + detail::fmt_num(w) + "\" height=\"" +
         detail::fmt_num(h) + "\"/></clipPath></defs>";

    const Json default_order = string_array(kRoles);
    const Json* order_ptr = get_field(spec, "layerOrder");
    const auto& order = (order_ptr && order_ptr->is_array()) ? order_ptr->as_array() : default_order.as_array();
    const Json* hidden_ptr = get_field(spec, "hiddenLayers");

    auto is_hidden = [&](const Json& role_val) -> bool {
        if (!hidden_ptr || !hidden_ptr->is_array()) return false;
        const auto& arr = hidden_ptr->as_array();
        return std::find(arr.begin(), arr.end(), role_val) != arr.end();
    };

    const std::string& tid = spec.at("templateId").as_string();
    for (const auto& role_val : order) {
        const std::string& role = role_val.as_string();
        if (role != "midSubject" && is_hidden(role_val)) continue;
        std::size_t role_idx = 0;
        for (std::size_t i = 0; i < kRoles.size(); ++i) {
            if (role == kRoles[i]) { role_idx = i; break; }
        }
        std::string content;
        if (role == "backdrop") {
            content = c.background(spec);
        } else if (role == "bgTypography") {
            content = c.backdrop_type(spec);
            if (tid == "ark-chronos") content += plate_svg(c, spec);
            else if (tid == "anime-duality") content += hearts_svg(c, spec, false);
        } else if (role == "midSubject") {
            content = "<g class=\"" + std::string(tid == "ark-chronos" ? "arkSubject" : "subject") + "\" " +
                      eu_attrs(nodes[6]) + " clip-path=\"url(#lock)\">" +
                      subject_svg(c, spec, primary, secondary, w, h) + "</g>";
        } else if (role == "fgAccent") {
            content = decorations_svg(c, spec);
        } else {
            content = typography_svg(c, spec);
        }
        s += "<g " + eu_attrs(nodes[role_idx + 1]) + " clip-path=\"url(#page)\">" + content + "</g>";
    }
    s += "</svg>";
    return s;
}

std::string html_document(
    const Json& spec,
    const std::string& svg,
    bool interactive,
    std::optional<std::string_view> accent) {
    std::string html;
    html.reserve(svg.size() + 4096);
    html += "<!doctype html><html lang=\"zh-CN\"><head><meta charset=\"utf-8\">\n"
            "<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\n"
            "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'\">\n"
            "<title>" + label_xml(spec.at("copy").at("primaryTitle")) +
            "</title><style>\n"
            "body{background:#111215;color:white;margin:0;display:flex;flex-direction:column;height:100dvh;align-items:center}\n"
            "svg{display:block;min-height:0;flex:1;width:100%}nav{display:flex;gap:6px;padding:12px;flex-wrap:wrap;justify-content:center}\n"
            "button{cursor:pointer;color:#ededef;font:14px system-ui;background:#292a30;padding:7px 14px;border:none;border-radius:20px}\n"
            "button[aria-pressed=true]{background:#ededef;color:#1b1b20}#sweet,#intense{transition:opacity .18s}\n"
            "@media(prefers-reduced-motion:reduce){#sweet,#intense{transition:none}}\n"
            "</style></head><body>" + svg;
    if (interactive) {
        html += "<nav aria-label=\"海报预览\">";
        const std::string& id = spec.at("templateId").as_string();
        const std::string& polarity = spec.at("polarity").as_string();
        Json themes = Json::object();
        for (const auto& [key, text] : {
                 std::pair{"dark", "暗色"},
                 std::pair{"vivid", "鲜明"},
                 std::pair{"inverted", "反相"},
             }) {
            themes[key] = Json(theme_css(palette(id, key, accent), key));
            html += "<button data-mode=\"" + std::string(key) + "\" aria-pressed=\"" +
                    std::string(polarity == key ? "true" : "false") + "\">" + text + "</button>";
        }
        if (spec.contains("subjectSecondaryRef")) {
            const std::string& duality = spec.at("dualityState").as_string();
            for (const auto& [key, text] : {std::pair{"sweet", "甜美"}, std::pair{"intense", "偏执"}}) {
                html += "<button data-state=\"" + std::string(key) + "\" aria-pressed=\"" +
                        std::string(duality == key ? "true" : "false") + "\">" + text + "</button>";
            }
        }
        html += "</nav><script>const themes=" + kaiwu::base::dump_json(themes) + ";"
                "for(const key of ['mode','state']){\n"
                "const buttons=document.querySelectorAll('button[data-'+key+']');\n"
                "for(const btn of buttons) btn.onclick=()=>{\n"
                "  for(const b of buttons)b.setAttribute('aria-pressed',String(b===btn));\n"
                "  if(key==='mode')document.getElementById('theme').textContent=themes[btn.dataset.mode];\n"
                "  else for(const state of ['sweet','intense'])document.getElementById(state).setAttribute('opacity',state===btn.dataset.state?'1':'0');\n"
                "};\n"
                "}</script>";
    }
    html += "</body></html>";
    return html;
}

std::size_t count_occurrences(std::string_view haystack, std::string_view needle) noexcept {
    if (needle.empty()) return 0;
    std::size_t count = 0;
    for (std::size_t pos = 0; (pos = haystack.find(needle, pos)) != std::string_view::npos; pos += needle.size()) {
        ++count;
    }
    return count;
}

Json audit_editorial(const Canvas& c, const Json& spec, const std::string& svg, const std::string& html) {
    Json::Array locked;
    for (const auto& node : spec.at("euNodes").as_array()) {
        if (get_str(node, "mutable").value_or("") == "LOCKED") locked.push_back(node.at("id"));
    }
    const std::size_t ext_count = count_occurrences(html, "http://") + count_occurrences(html, "https://");
    const auto [w, h] = c.subject_size(spec);
    const std::string lock_rect = "<clipPath id=\"lock\"><rect x=\"-" + detail::fmt_num(w / 2.0) +
                                  "\" y=\"-" + detail::fmt_num(h / 2.0) + "\" width=\"" + detail::fmt_num(w) +
                                  "\" height=\"" + detail::fmt_num(h) + "\"/>";
    const Json& p = spec.at("palette");
    const double ink_l = luminance_hex(p.at("ink").as_string()) + 0.05;
    bool contrast = true;
    for (const char* key : {"backdrop", "backdropAlt"}) {
        const double base_l = luminance_hex(p.at(key).as_string()) + 0.05;
        if (std::max(ink_l, base_l) / std::min(ink_l, base_l) < 3.0) {
            contrast = false;
            break;
        }
    }
    bool all_locked_present = std::all_of(locked.begin(), locked.end(), [&](const Json& id) {
        return svg.find("data-eu-id=\"" + label_xml(id) + "\" data-eu-mutable=\"LOCKED\"") != std::string::npos;
    });

    if (!contrast || ext_count != 0 || locked.empty() ||
        svg.find(lock_rect) == std::string::npos ||
        svg.find("clip-path=\"url(#lock)\"") == std::string::npos ||
        w > 1.91 * c.x || h > 1.91 * c.y || !all_locked_present) {
        throw EditorialError::internal("Editorial lock, contrast or offline audit failed");
    }

    return Json::object({
        {"ok", Json(true)},
        {"templateId", spec.at("templateId")},
        {"aspect", spec.at("aspect")},
        {"width", Json(static_cast<std::uint64_t>(c.width))},
        {"height", Json(static_cast<std::uint64_t>(c.height))},
        {"externalUrlCount", Json(static_cast<std::uint64_t>(ext_count))},
        {"lockedEuIds", Json(std::move(locked))},
        {"primitiveCount", Json(static_cast<std::uint64_t>(spec.at("primitives").as_array().size()))},
        {"issues", Json::array()},
    });
}

std::string xml_escape_impl(std::string_view input, bool escape_colon) {
    std::string out;
    out.reserve(input.size() + 16);
    for (const char ch : input) {
        switch (ch) {
            case '&': out += "&amp;"; break;
            case '<': out += "&lt;"; break;
            case '>': out += "&gt;"; break;
            case '"': out += "&quot;"; break;
            case '\'': out += "&apos;"; break;
            case ':':
                if (escape_colon) { out += "&#58;"; break; }
                [[fallthrough]];
            default: out.push_back(ch); break;
        }
    }
    return out;
}

} // namespace

namespace detail {

bool decode_next_utf8(
    std::string_view s,
    std::size_t& pos,
    char32_t& cp,
    std::size_t& char_len) noexcept {
    if (pos >= s.size()) return false;
    const auto b0 = static_cast<std::uint8_t>(s[pos]);
    if (b0 < 0x80) {
        cp = b0; char_len = 1; pos += 1; return true;
    }
    if ((b0 & 0xE0) == 0xC0 && pos + 1 < s.size()) {
        cp = ((b0 & 0x1F) << 6) | (static_cast<std::uint8_t>(s[pos + 1]) & 0x3F);
        char_len = 2; pos += 2; return true;
    }
    if ((b0 & 0xF0) == 0xE0 && pos + 2 < s.size()) {
        cp = ((b0 & 0x0F) << 12) | ((static_cast<std::uint8_t>(s[pos + 1]) & 0x3F) << 6)
            | (static_cast<std::uint8_t>(s[pos + 2]) & 0x3F);
        char_len = 3; pos += 3; return true;
    }
    if ((b0 & 0xF8) == 0xF0 && pos + 3 < s.size()) {
        cp = ((b0 & 0x07) << 18) | ((static_cast<std::uint8_t>(s[pos + 1]) & 0x3F) << 12)
            | ((static_cast<std::uint8_t>(s[pos + 2]) & 0x3F) << 6)
            | (static_cast<std::uint8_t>(s[pos + 3]) & 0x3F);
        char_len = 4; pos += 4; return true;
    }
    cp = 0xFFFD; char_len = 1; pos += 1;
    return true;
}

std::string xml_escape_basic(std::string_view input) { return xml_escape_impl(input, false); }
std::string xml_escape_no_colon(std::string_view input) { return xml_escape_impl(input, true); }

std::size_t utf8_codepoint_count(std::string_view input) {
    std::size_t pos = 0, count = 0, clen = 0;
    char32_t cp = 0;
    while (decode_next_utf8(input, pos, cp, clen)) ++count;
    return count;
}

std::size_t utf16_codeunit_count(std::string_view input) {
    std::size_t pos = 0, units = 0, clen = 0;
    char32_t cp = 0;
    while (decode_next_utf8(input, pos, cp, clen)) units += (cp > 0xFFFF) ? 2 : 1;
    return units;
}

bool has_invalid_xml_char(std::string_view input) {
    std::size_t pos = 0, clen = 0;
    char32_t cp = 0;
    while (decode_next_utf8(input, pos, cp, clen)) {
        if ((cp < 0x20 && cp != '\r' && cp != '\n' && cp != '\t') || cp == 0xFFFE || cp == 0xFFFF) {
            return true;
        }
    }
    return false;
}

BoundedReadStatus read_file_bounded_bytes(
    const std::filesystem::path& path,
    std::uint64_t limit,
    std::vector<std::uint8_t>& out) {
    std::error_code ec;
    const auto status = std::filesystem::status(path, ec);
    if (ec || !std::filesystem::exists(status)) return BoundedReadStatus::Unavailable;
    const auto fsize = std::filesystem::file_size(path, ec);
    if (ec || !std::filesystem::is_regular_file(status) || fsize > limit) {
        return BoundedReadStatus::NotRegularOrTooLarge;
    }
    std::ifstream ifs(path, std::ios::binary);
    if (!ifs) return BoundedReadStatus::Unavailable;
    out.clear();
    out.reserve(static_cast<std::size_t>(fsize));
    std::array<char, 65536> buf{};
    while (ifs) {
        ifs.read(buf.data(), static_cast<std::streamsize>(buf.size()));
        const std::streamsize got = ifs.gcount();
        if (got > 0) {
            if (out.size() + static_cast<std::size_t>(got) > static_cast<std::size_t>(limit)) {
                return BoundedReadStatus::ExceededDuringRead;
            }
            out.insert(out.end(),
                       reinterpret_cast<const std::uint8_t*>(buf.data()),
                       reinterpret_cast<const std::uint8_t*>(buf.data() + got));
        }
    }
    return ifs.bad() ? BoundedReadStatus::IoFailed : BoundedReadStatus::Ok;
}

[[noreturn]] void throw_process_json_error(
    std::string_view stderr_str,
    std::string_view default_code,
    std::string_view default_msg,
    std::initializer_list<std::pair<std::string_view, int>> status_map,
    bool include_details) {
    const Json reply = kaiwu::base::try_parse_json(stderr_str).value_or(Json::null());
    const Json* err_obj = get_field(reply, "error");
    const std::string code((err_obj ? get_str(*err_obj, "code") : std::nullopt).value_or(default_code));
    const std::string message((err_obj ? get_str(*err_obj, "message") : std::nullopt).value_or(default_msg));
    int status = 502;
    for (const auto& [err_code, st] : status_map) {
        if (code == err_code) {
            status = st;
            break;
        }
    }
    std::optional<Json> details;
    if (include_details && err_obj) {
        if (const Json* det = get_field(*err_obj, "details")) details = *det;
    }
    throw EditorialError(status, code, message, std::move(details));
}

std::filesystem::path resolve_local_path_checked(
    std::string_view raw,
    std::string_view symlink_error_message) {
    const std::string trimmed = kaiwu::base::trim_ascii(raw);
    std::string slashed(raw);
    std::replace(slashed.begin(), slashed.end(), '\\', '/');

    bool has_dotdot = false;
    for (std::size_t start = 0; start <= slashed.size();) {
        const std::size_t sep = slashed.find('/', start);
        const std::string_view part = (sep == std::string::npos)
            ? std::string_view(slashed).substr(start)
            : std::string_view(slashed).substr(start, sep - start);
        if (part == "..") {
            has_dotdot = true;
            break;
        }
        if (sep == std::string::npos) break;
        start = sep + 1;
    }

    if (trimmed.empty() || kaiwu::base::starts_with(slashed, "//") ||
        raw.find("://") != std::string_view::npos || has_dotdot ||
        raw.find('\0') != std::string_view::npos) {
        throw EditorialError::invalid("Expected a local path without traversal");
    }

    std::error_code ec;
    const std::filesystem::path path = std::filesystem::absolute(kaiwu::base::path_from_utf8(raw), ec);
    if (ec) throw EditorialError::internal("Failed to resolve local path: " + ec.message());

    for (std::filesystem::path cur = path; !cur.empty();) {
        const DWORD attrs = GetFileAttributesW(cur.c_str());
        if (attrs != INVALID_FILE_ATTRIBUTES && (attrs & FILE_ATTRIBUTE_REPARSE_POINT) != 0) {
            throw EditorialError::invalid(std::string(symlink_error_message));
        }
        const std::filesystem::path parent = cur.parent_path();
        if (parent == cur) break;
        cur = parent;
    }
    return path;
}

Json write_output_bundle_noclobber(
    const std::filesystem::path& dir,
    const std::vector<std::tuple<std::string, std::string, std::string>>& files,
    std::string_view overwrite_error_message) {
    std::error_code ec;
    std::filesystem::create_directories(dir, ec);
    if (ec) throw EditorialError::internal("Failed to create output directory: " + ec.message());

    struct Pending {
        std::filesystem::path tmp;
        std::filesystem::path dest;
    };
    std::vector<Pending> pending;
    pending.reserve(files.size());
    Json result = Json::object();

    auto cleanup_temps = [&]() {
        for (const auto& p : pending) {
            if (!p.tmp.empty()) {
                std::error_code del_ec;
                std::filesystem::remove(p.tmp, del_ec);
            }
        }
    };

    try {
        for (const auto& [key, filename, data] : files) {
            const std::filesystem::path dest = dir / kaiwu::base::path_from_utf8(filename);
            if (GetFileAttributesW(dest.c_str()) != INVALID_FILE_ATTRIBUTES) {
                throw EditorialError::invalid(std::string(overwrite_error_message));
            }
            const std::filesystem::path tmp =
                dir / kaiwu::base::path_from_utf8(".kw_tmp_" + kaiwu::base::uuid_v4() + "_" + filename);
            std::ofstream ofs(tmp, std::ios::binary | std::ios::trunc);
            if (!ofs) throw EditorialError::internal("Failed to create temporary output file");
            if (!data.empty()) ofs.write(data.data(), static_cast<std::streamsize>(data.size()));
            ofs.flush();
            if (!ofs.good()) throw EditorialError::internal("Failed to write temporary output file");
            ofs.close();
            result[key] = Json(kaiwu::base::path_to_utf8(dest));
            pending.push_back(Pending{tmp, dest});
        }

        for (auto& p : pending) {
            if (!MoveFileExW(p.tmp.c_str(), p.dest.c_str(), 0)) {
                const DWORD err = GetLastError();
                if (err == ERROR_ALREADY_EXISTS || err == ERROR_FILE_EXISTS) {
                    throw EditorialError::invalid(std::string(overwrite_error_message));
                }
                throw EditorialError::internal(
                    "Failed to persist output file (win32 error " + std::to_string(err) + ")");
            }
            p.tmp.clear();
        }
    } catch (...) {
        cleanup_temps();
        throw;
    }

    return result;
}

std::string fmt_num(double v) {
    return (v == 0.0) ? "0" : kaiwu::base::format_ecmascript_number(v);
}

std::string fmt_fixed(double v, int decimals) {
    char buf[64]{};
    std::snprintf(buf, sizeof(buf), "%.*f", decimals, v);
    return std::string(buf);
}

} // namespace detail

Json render_properties() {
    const Json text = Json::object({{"type", Json("string")}});
    const Json path = Json::object({{"type", Json("string")}, {"minLength", Json(1)}});
    const Json unit = Json::object({{"type", Json("number")}, {"minimum", Json(0)}, {"maximum", Json(1)}});
    return Json::object({
        {"templateId", Json::object({{"type", Json("string")}, {"enum", string_array(kLegacyEditorialIds, 3)}})},
        {"aspect", Json::object({{"type", Json("string")}, {"enum", string_array(kAspects)}})},
        {"polarity", Json::object({{"type", Json("string")}, {"enum", string_array(kModes)}})},
        {"dualityState", Json::object({{"type", Json("string")}, {"enum", Json::array({"sweet", "intense"})}})},
        {"layerOrder", Json::object({
            {"type", Json("array")},
            {"items", Json::object({{"type", Json("string")}, {"enum", string_array(kRoles)}})},
            {"minItems", Json(5)},
            {"maxItems", Json(5)},
            {"uniqueItems", Json(true)},
        })},
        {"hiddenLayers", Json::object({
            {"type", Json("array")},
            {"items", Json::object({
                {"type", Json("string")},
                {"enum", Json::array({"backdrop", "bgTypography", "fgAccent", "fgTypography"})},
            })},
        })},
        {"primaryTitle", text},
        {"secondaryTitle", text},
        {"backdropDisplay", text},
        {"tagline", text},
        {"microNote", text},
        {"stampCode", text},
        {"coordLabel", text},
        {"footerCode", text},
        {"autoMatte", Json::object({{"type", Json("boolean")}, {"default", Json(true)}})},
        {"accentColor", Json::object({{"type", Json("string")}, {"pattern", Json("^#[0-9A-Fa-f]{6}$")}})},
        {"halftoneDensity", unit},
        {"glitchIntensity", unit},
        {"stickerCount", Json::object({{"type", Json("integer")}, {"minimum", Json(0)}, {"maximum", Json(24)}})},
        {"subjectImagePath", path},
        {"secondarySubjectImagePath", path},
        {"outDir", path},
        {"interactiveControls", Json::object({{"type", Json("boolean")}, {"default", Json(true)}})},
    });
}

void validate_editorial(const Json& input) {
    const Json schema = Json::object({
        {"type", Json("object")},
        {"properties", render_properties()},
        {"additionalProperties", Json(false)},
        {"required", Json::array({"templateId"})},
    });
    validate_against_schema(input, schema, "arguments");
    for (const char* key : {"halftoneDensity", "glitchIntensity"}) {
        if (auto n = get_double(input, key); n && (!std::isfinite(*n) || *n < 0.0 || *n > 1.0)) {
            throw EditorialError::invalid(std::string(key) + " must be in 0..1");
        }
    }
}

Json list_templates(const std::optional<std::string>& template_id) {
    Json::Array templates;
    for (const char* id : kLegacyEditorialIds) {
        if (!template_id || *template_id == id) templates.push_back(metadata(id));
    }
    Json::Array catalog;
    catalog.reserve(kCommonPrimitives.size() + kExtraPrimitives.size());
    for (const char* p : kCommonPrimitives) catalog.emplace_back(p);
    for (const char* p : kExtraPrimitives) catalog.emplace_back(p);
    return Json::object({
        {"version", Json("3.7.0")},
        {"primitiveCatalog", Json(std::move(catalog))},
        {"templates", Json(std::move(templates))},
    });
}

Json render_editorial(const std::filesystem::path& repo_root, Json input) {
    Json spec = make_spec(input);
    const Canvas c = Canvas::create(spec.at("aspect").as_string());
    const bool enabled = get_bool_or(input, "autoMatte", true);
    bool opaque = false;

    const auto primary = load_asset(
        repo_root, get_str(input, "subjectImagePath"), spec["subjectPrimaryRef"], enabled, opaque);
    std::optional<std::string> secondary;
    if (spec.contains("subjectSecondaryRef")) {
        secondary = load_asset(
            repo_root, get_str(input, "secondarySubjectImagePath"), spec["subjectSecondaryRef"], enabled, opaque);
    }

    const std::string svg = svg_document(
        c,
        spec,
        primary ? std::optional<std::string_view>(*primary) : std::nullopt,
        secondary ? std::optional<std::string_view>(*secondary) : std::nullopt);
    const std::string html = html_document(
        spec, svg, get_bool_or(input, "interactiveControls", true), get_str(input, "accentColor"));

    Json audit = audit_editorial(c, spec, svg, html);
    if (opaque) {
        const std::string message =
            "主体图四边为实心不透明底板，贴入母版会产生矩形方框，请先开启智能去背或提供透明 RGBA 素材";
        audit["subjectOpaqueBoxWarning"] = Json(message);
        audit["ok"] = Json(false);
        audit["issues"] = Json::array({Json::object({
            {"code", Json("OPAQUE_SUBJECT_BOX")},
            {"message", Json(message)},
        })});
    }

    Json result = Json::object({
        {"ok", Json(true)},
        {"templateId", spec.at("templateId")},
        {"aspect", spec.at("aspect")},
        {"width", Json(static_cast<std::uint64_t>(c.width))},
        {"height", Json(static_cast<std::uint64_t>(c.height))},
        {"polarity", spec.at("polarity")},
        {"dualityState", spec.at("dualityState")},
        {"spec", spec},
        {"audit", std::move(audit)},
        {"svgSha256", Json(kaiwu::base::sha256_hex(svg))},
        {"htmlSha256", Json(kaiwu::base::sha256_hex(html))},
        {"htmlPreviewChars", Json(static_cast<std::uint64_t>(detail::utf8_codepoint_count(html)))},
    });

    if (auto dir_str = get_str(input, "outDir")) {
        const std::filesystem::path dir =
            detail::resolve_local_path_checked(*dir_str, "Linked path traversal is not allowed");
        const std::string spec_json = kaiwu::base::dump_json(spec, 2);
        result["writtenFiles"] = detail::write_output_bundle_noclobber(
            dir,
            {
                {"svg", "poster.svg", svg},
                {"html", "poster.html", html},
                {"specJson", "spec.json", spec_json},
            },
            "Use a new output directory to avoid overwriting existing files");
    } else {
        result["svg"] = Json(svg);
        result["html"] = Json(html);
    }
    return result;
}

} // namespace kaiwu::cli::editorial
