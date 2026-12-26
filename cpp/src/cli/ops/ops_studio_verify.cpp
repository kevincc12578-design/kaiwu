#include "cli/ops/ops_studio_handlers.hpp"

#include "base/crypto.hpp"
#include "base/fs_util.hpp"
#include "base/proc.hpp"
#include "cli/ops/ops_util.hpp"
#include "contracts/protocol.hpp"
#include "kernel/rules.hpp"

#include <algorithm>
#include <array>
#include <cmath>
#include <cstdlib>
#include <map>
#include <set>
#include <string>
#include <utility>
#include <vector>

namespace kaiwu::cli::ops {

namespace fs = std::filesystem;
using kaiwu::base::Json;
using kaiwu::project::Access;
using kaiwu::project::Actor;
using kaiwu::project::GraphicSnapshot;
using kaiwu::project::Service;
using namespace kaiwu::contracts::v37;
namespace g = kaiwu::kernel::graphic;

namespace {

// Stable versioned digest seed for the C++ SVG verifier ruleset (mirrors include_bytes!("studio_verify/svg.rs")).
constexpr std::string_view kVerifySvgRulesVersion = "kaiwu-cpp-studio-verify-svg-c07-v1";

struct VerifyInput {
    Nat base_rev{0};
    Id board_id;
    std::string format;
    std::string content;
};

VerifyInput parse_verify_input(const Json& j) {
    ensure_op(j.is_object() && j.size() == 4, "INVALID_WIRE");
    const auto& obj = j.as_object();
    auto req = [&](std::string_view k) -> const Json& {
        const Json* p = obj.get(k);
        ensure_op(p != nullptr, "INVALID_WIRE");
        return *p;
    };
    auto rev = from_wire_json<Nat>(req("baseRev"));
    auto bid = from_wire_json<Id>(req("boardId"));
    ensure_op(rev.is_ok() && bid.is_ok() && req("format").is_string() && req("content").is_string(), "INVALID_WIRE");
    return VerifyInput{
        rev.value(),
        std::move(bid.value()),
        req("format").as_string(),
        req("content").as_string(),
    };
}

Json unknown_checks(std::string_view reason) {
    Json::Array arr;
    for (std::string_view rule_id : kaiwu::kernel::GRAPHIC_RULE_IDS) {
        arr.push_back(Json::object({
            {"id", Json(rule_id)},
            {"verdict", Json("UNKNOWN")},
            {"reason", Json(reason)},
            {"evidence", Json::array()},
        }));
    }
    return Json(std::move(arr));
}

Hash compute_reader_hash(const fs::path& exe) {
    auto sz = plain_file_size(exe);
    ensure_op(sz.has_value(), "CAPABILITY_GAP");
    std::string err;
    auto bin = kaiwu::base::read_file_bytes(exe, &err);
    ensure_op(bin.has_value(), "CAPABILITY_GAP");
    return Hash{kaiwu::base::sha256_hex(*bin)};
}

std::pair<g::Readback, Json> decode_with_readback_exe(
    const fs::path& exe,
    const g::Binding& b,
    const std::vector<uint8_t>& bytes,
    const std::string& format) {
    fs::path sys_tmp = fs::temp_directory_path();
    ScopedTempDir dir = ScopedTempDir::create_in(sys_tmp, "kw-verify-", "STORE_IO");
    std::string file = "output." + format;
    fs::path path = dir.path() / kaiwu::base::path_from_utf8(file);
    create_new_and_sync(path, bytes.data(), bytes.size(), "STORE_IO");

    Json input = Json::object({
        {"file", Json(file)},
        {"mime", Json(b.mime)},
        {"width", Json(static_cast<uint64_t>(b.width))},
        {"height", Json(static_cast<uint64_t>(b.height))},
        {"outputHash", to_json(b.output_hash)},
    });

    kaiwu::base::ProcessOptions opts;
    opts.executable = exe;
    opts.args = {kaiwu::base::path_to_utf8(dir.path())};
    opts.stdin_data = kaiwu::base::dump_json(input);
    opts.inherit_env = true;
    opts.hide_window = true;
    auto res = kaiwu::base::run_process(opts);
    ensure_op(res.spawned && !res.timed_out, "CAPABILITY_GAP");

    std::string err;
    auto read_back = kaiwu::base::read_file_bytes(path, &err);
    ensure_op(read_back.has_value() && *read_back == bytes, "RECHECK_REQUIRED");
    ensure_op(compute_reader_hash(exe) == b.validator_hash, "RECHECK_REQUIRED");

    auto reply_opt = kaiwu::base::try_parse_json(res.stdout_str);
    ensure_op(reply_opt.has_value() && reply_opt->is_object(), "CAPABILITY_GAP");
    const Json& r = *reply_opt;

    const Json* code_p = r.get("code");
    ensure_op(code_p && code_p->is_string(), "CAPABILITY_GAP");
    const std::string& code = code_p->as_string();

    if (res.exit_code == 0 && code == "OK") {
        auto rw = r.get("width") ? r.at("width").try_uint64() : std::nullopt;
        auto rh = r.get("height") ? r.at("height").try_uint64() : std::nullopt;
        auto rbytes = r.get("bytes") ? r.at("bytes").try_uint64() : std::nullopt;
        const Json* rmime = r.get("mime");
        const Json* rohash = r.get("outputHash");
        const Json* rrgba = r.get("rgbaHash");
        ensure_op(
            rw == static_cast<uint64_t>(b.width) &&
                rh == static_cast<uint64_t>(b.height) &&
                rmime && rmime->is_string() && rmime->as_string() == b.mime &&
                rbytes == static_cast<uint64_t>(bytes.size()) &&
                rohash && rohash->is_string() && rohash->as_string() == b.output_hash.value &&
                rrgba && rrgba->is_string() && is_lower_sha256_hex(rrgba->as_string()),
            "CAPABILITY_GAP");
    } else if (res.exit_code == 1 &&
               (code == "DENIED" || code == "INVALID_IMAGE" || code == "SIZE_MISMATCH" ||
                code == "RECHECK_REQUIRED" || code == "NEED_EVIDENCE" || code == "CAPABILITY_GAP")) {
        // Known negative readback verdict.
    } else {
        throw_op("CAPABILITY_GAP");
    }

    return {g::Readback::from_process(res.exit_code, res.stdout_str), r};
}

std::optional<std::string> find_pinned_output(const Access& access, std::string_view slot) {
    std::optional<std::string> found;
    for (const auto& d : access.decisions) {
        if (kaiwu::base::starts_with(d.value, slot)) {
            std::string rest = d.value.substr(slot.size());
            ensure_op(is_lower_sha256_hex(rest) && !found.has_value(), "RECHECK_REQUIRED");
            found = std::move(rest);
        }
    }
    return found;
}

void ensure_verify_allowed(const Access& access) {
    ensure_op(
        std::find(access.actions.begin(), access.actions.end(), Action::Verify) != access.actions.end(),
        "DENIED");
}

// ============================================================================
// studio_verify/svg.rs faithful port (flat C07 SVG subset measurement)
// ============================================================================

using AttrMap = std::map<std::string, std::string>;
using XmlFrame = std::pair<std::string, AttrMap>;

struct SvgImage {
    Hash hash;
    std::optional<std::string> label;
    std::array<uint32_t, 2> pixels{0, 0};
    std::array<double, 2> placed{0.0, 0.0};
};
using SvgImages = std::map<std::string, SvgImage>;

std::optional<double> parse_finite_double(std::string_view s) {
    if (s.empty()) return std::nullopt;
    std::string buf(s);
    char* end = nullptr;
    double v = std::strtod(buf.c_str(), &end);
    if (!end || static_cast<size_t>(end - buf.c_str()) != buf.size() || !std::isfinite(v)) {
        return std::nullopt;
    }
    return v;
}

template <size_t N>
std::optional<std::array<double, N>> parse_svg_numbers(std::string_view s) {
    std::array<double, N> vals{};
    size_t idx = 0;
    size_t pos = 0;
    while (pos < s.size()) {
        while (pos < s.size() && (s[pos] == ' ' || s[pos] == '\t' || s[pos] == '\r' || s[pos] == '\n')) {
            ++pos;
        }
        if (pos >= s.size()) break;
        if (idx >= N) return std::nullopt;
        size_t start = pos;
        while (pos < s.size() && !(s[pos] == ' ' || s[pos] == '\t' || s[pos] == '\r' || s[pos] == '\n')) {
            ++pos;
        }
        auto num = parse_finite_double(s.substr(start, pos - start));
        if (!num.has_value()) return std::nullopt;
        vals[idx++] = *num;
    }
    if (idx != N) return std::nullopt;
    return vals;
}

std::optional<std::array<double, 2>> parse_svg_size(const AttrMap& attrs) {
    auto wit = attrs.find("width");
    auto hit = attrs.find("height");
    if (wit == attrs.end() || hit == attrs.end()) return std::nullopt;
    auto w = parse_finite_double(wit->second);
    auto h = parse_finite_double(hit->second);
    if (!w || !h || *w <= 0.0 || *h <= 0.0) return std::nullopt;
    return std::array<double, 2>{*w, *h};
}

std::optional<std::pair<std::string, SvgImage>> parse_svg_image_elem(
    const std::vector<XmlFrame>& stack,
    const AttrMap& a) {
    if (stack.size() < 2) return std::nullopt;
    const auto& [tag, group] = stack[1];
    auto op_it = group.find("opacity");
    if (op_it == group.end()) return std::nullopt;
    auto opacity = parse_finite_double(op_it->second);
    if (tag != "g" || group.size() != 4 || group.find("data-eu-id") == group.end() ||
        !opacity.has_value() || *opacity <= 0.0 || *opacity > 1.0) {
        return std::nullopt;
    }
    auto lid_it = group.find("data-layer");
    auto tr_it = group.find("transform");
    if (lid_it == group.end() || tr_it == group.end()) return std::nullopt;
    std::string_view tr = tr_it->second;
    if (!kaiwu::base::starts_with(tr, "matrix(") || tr.empty() || tr.back() != ')') {
        return std::nullopt;
    }
    auto mat = parse_svg_numbers<6>(tr.substr(7, tr.size() - 8));
    if (!mat.has_value()) return std::nullopt;
    double xx = (*mat)[0], xy = (*mat)[1], yx = (*mat)[2], yy = (*mat)[3];
    double det = xx * yy - xy * yx;
    if (!std::isfinite(det) || det == 0.0) return std::nullopt;

    auto href_it = a.find("href");
    if (href_it == a.end()) return std::nullopt;
    std::string_view href = href_it->second;
    constexpr std::string_view kPrefix = "data:image/png;base64,";
    if (!kaiwu::base::starts_with(href, kPrefix)) return std::nullopt;
    auto png_bytes = kaiwu::base::base64_decode(href.substr(kPrefix.size()), false);
    if (!png_bytes.has_value()) return std::nullopt;

    PngInfo png_info;
    try {
        png_info = inspect_png_header(png_bytes->data(), png_bytes->size(), false);
    } catch (...) {
        return std::nullopt;
    }
    uint32_t w = png_info.width;
    uint32_t h = png_info.height;
    std::array<uint32_t, 2> pixels{w, h};

    auto sz = parse_svg_size(a);
    if (!sz.has_value()) return std::nullopt;
    double width = (*sz)[0];
    double height = (*sz)[1];

    auto asp_it = a.find("preserveAspectRatio");
    std::optional<std::string_view> aspect;
    if (asp_it != a.end()) aspect = asp_it->second;

    if (stack.size() == 3 && stack[2].first == "svg") {
        const AttrMap& crop = stack[2].second;
        auto ov_it = crop.find("overflow");
        auto ca_it = crop.find("preserveAspectRatio");
        auto vb_it = crop.find("viewBox");
        if (crop.size() != 5 ||
            ov_it == crop.end() || ov_it->second != "hidden" ||
            ca_it == crop.end() || ca_it->second != "none" ||
            vb_it == crop.end() ||
            aspect != std::optional<std::string_view>("none") ||
            width != static_cast<double>(w) ||
            height != static_cast<double>(h)) {
            return std::nullopt;
        }
        auto vb = parse_svg_numbers<4>(vb_it->second);
        if (!vb.has_value()) return std::nullopt;
        double x = (*vb)[0], y = (*vb)[1], cw = (*vb)[2], ch = (*vb)[3];
        if (x < 0.0 || y < 0.0 || cw < 1.0 || ch < 1.0 ||
            x + cw > width || y + ch > height ||
            std::floor(cw) != cw || std::floor(ch) != ch) {
            return std::nullopt;
        }
        pixels = {static_cast<uint32_t>(cw), static_cast<uint32_t>(ch)};
        auto crop_sz = parse_svg_size(crop);
        if (!crop_sz.has_value()) return std::nullopt;
        width = (*crop_sz)[0];
        height = (*crop_sz)[1];
    } else if (stack.size() != 2) {
        return std::nullopt;
    } else if (aspect == std::optional<std::string_view>("xMidYMid meet")) {
        double scale = std::min(width / static_cast<double>(w), height / static_cast<double>(h));
        width = scale * static_cast<double>(w);
        height = scale * static_cast<double>(h);
    } else if (aspect.has_value() && *aspect != "none") {
        return std::nullopt;
    }

    std::optional<std::string> label;
    if (auto lit = a.find("aria-label"); lit != a.end()) {
        label = lit->second;
    }
    if (!label.has_value() && !aspect.has_value()) return std::nullopt;

    std::array<double, 2> placed{width * std::hypot(xx, xy), height * std::hypot(yx, yy)};
    if (!std::isfinite(placed[0]) || placed[0] <= 0.0 ||
        !std::isfinite(placed[1]) || placed[1] <= 0.0) {
        return std::nullopt;
    }

    return std::make_pair(
        lid_it->second,
        SvgImage{
            Hash{kaiwu::base::sha256_hex(*png_bytes)},
            std::move(label),
            pixels,
            placed,
        });
}

std::optional<SvgImages> parse_svg_images(const std::vector<uint8_t>& bytes, const Board& board) {
    StrictXmlReader reader(std::string_view(reinterpret_cast<const char*>(bytes.data()), bytes.size()));
    std::vector<XmlFrame> stack;
    std::set<std::string> seen;
    SvgImages out;

    for (;;) {
        auto ev_opt = reader.next_event();
        if (!ev_opt.has_value()) return std::nullopt;
        const XmlEvent& ev = *ev_opt;

        if (ev.kind == XmlEvent::Kind::Start || ev.kind == XmlEvent::Kind::Empty) {
            const bool empty = (ev.kind == XmlEvent::Kind::Empty);
            if (stack.size() > 16) return std::nullopt;

            AttrMap a;
            for (const auto& attr : ev.attributes) {
                const std::string& key = attr.key;
                if (key == "style" || key == "mask" || key == "clip-path" ||
                    key == "display" || key == "visibility" || key == "filter" ||
                    key.find(':') != std::string::npos) {
                    return std::nullopt;
                }
                a[key] = attr.value;
            }

            if (stack.empty()) {
                auto xmlns_it = a.find("xmlns");
                auto vb_it = a.find("viewBox");
                if (ev.name != "svg" || a.size() != 4 ||
                    xmlns_it == a.end() || xmlns_it->second != "http://www.w3.org/2000/svg" ||
                    vb_it == a.end() ||
                    a.find("width") == a.end() || a.find("height") == a.end()) {
                    return std::nullopt;
                }
                auto vb = parse_svg_numbers<4>(vb_it->second);
                if (!vb.has_value() ||
                    (*vb)[0] != 0.0 || (*vb)[1] != 0.0 ||
                    (*vb)[2] != board.width || (*vb)[3] != board.height) {
                    return std::nullopt;
                }
            }

            if (auto lit = a.find("data-layer"); lit != a.end()) {
                if (!seen.insert(lit->second).second) return std::nullopt;
            }

            if (ev.name == "image") {
                if (!empty) return std::nullopt;
                for (const auto& [k, _] : a) {
                    if (k != "width" && k != "height" && k != "href" &&
                        k != "aria-label" && k != "preserveAspectRatio") {
                        return std::nullopt;
                    }
                }
                if (auto parsed_img = parse_svg_image_elem(stack, a)) {
                    if (!out.emplace(std::move(parsed_img->first), std::move(parsed_img->second)).second) {
                        return std::nullopt;
                    }
                }
            }

            if (!empty) {
                stack.emplace_back(ev.name, std::move(a));
            }
        } else if (ev.kind == XmlEvent::Kind::End) {
            if (stack.empty()) return std::nullopt;
            stack.pop_back();
        } else if (ev.kind == XmlEvent::Kind::Eof) {
            return stack.empty() ? std::optional<SvgImages>(std::move(out)) : std::nullopt;
        } else {
            return std::nullopt;
        }
    }
}

Json measure_svg(
    const Scope& scope,
    const GraphicSnapshot& snap,
    const Board& board,
    const SvgImages& images,
    g::Plan& plan,
    g::Observations& obs) {
    const Project& p = snap.document.project;
    Json::Array rows;
    double scale = (board.unit == Unit::Mm) ? (1.0 / 25.4) : (1.0 / board.dpi);

    for (const Layer& layer : p.layers) {
        if (!(layer.board_id == board.id && layer.visible)) continue;
        const Id& lid = layer.id;
        auto img_it = images.find(lid.value);
        const SvgImage* actual = (img_it != images.end()) ? &img_it->second : nullptr;

        if (layer.kind == LayerKind::Text) {
            auto pay_it = snap.payloads.find(layer.payload_ref.value);
            ensure_op(pay_it != snap.payloads.end(), "NEED_EVIDENCE");
            const auto& raw = pay_it->second;
            std::optional<std::string> text;
            if (p.eu_root.value == "eu.manual.poster.v1") {
                text = std::string(reinterpret_cast<const char*>(raw.data()), raw.size());
            } else {
                auto parsed = kaiwu::base::try_parse_json(
                    std::string_view(reinterpret_cast<const char*>(raw.data()), raw.size()));
                if (parsed && parsed->is_object()) {
                    const Json* src = parsed->get("source");
                    const Json* txt = (src && src->is_object()) ? src->get("text") : nullptr;
                    if (txt && txt->is_string()) text = txt->as_string();
                }
            }
            ensure_op(text.has_value(), "NEED_EVIDENCE");

            std::optional<g::Measurement> seen;
            if (actual != nullptr) {
                Hash plate{canonical_digest_hex(Json::array({
                    Json("VERIFY-plate/1"),
                    to_json(p.identity),
                    to_json(p.pin_hash),
                    to_json(plan.binding.epoch),
                    to_json(board.id),
                    to_json(lid),
                    to_json(layer.payload_ref),
                    to_json(actual->hash),
                }))};
                bool trusted = scope.authorize && scope.authorize(Purpose::Decision, plate.value);
                bool same = (actual->label.has_value() && *actual->label == *text);
                rows.push_back(Json::object({
                    {"id", to_json(lid)},
                    {"labelMatch", Json(same)},
                    {"plateRef", to_json(plate)},
                    {"plateApproved", Json(trusted)},
                }));
                if (actual->label.has_value() && (!same || trusted)) {
                    seen = g::Measurement::field(*actual->label);
                }
            }

            g::Requirement expected = g::Requirement::field(*text);
            if (seen.has_value()) {
                obs.probes.push_back(g::ProbeObservation{
                    std::string(expected.id()),
                    lid,
                    std::move(*seen),
                });
            }
            plan.targets.emplace_back(lid, std::move(expected));
        } else if (layer.kind == LayerKind::Bitmap) {
            const Asset* asset = nullptr;
            for (const auto& a : p.assets) {
                if (layer.asset_ids.size() == 1 && layer.asset_ids[0] == a.id) {
                    asset = &a;
                    break;
                }
            }
            ensure_op(asset != nullptr, "NEED_EVIDENCE");

            std::optional<g::Measurement> seen;
            if (actual != nullptr && !actual->label.has_value()) {
                std::array<double, 2> inches{actual->placed[0] * scale, actual->placed[1] * scale};
                rows.push_back(Json::object({
                    {"id", to_json(lid)},
                    {"sameOriginal", Json(actual->hash == asset->sha256)},
                    {"pixels", Json::array({
                        Json(static_cast<uint64_t>(actual->pixels[0])),
                        Json(static_cast<uint64_t>(actual->pixels[1])),
                    })},
                    {"inches", Json::array({Json(inches[0]), Json(inches[1])})},
                    {"minPpi", Json(board.dpi)},
                }));
                seen = g::Measurement::image(actual->hash, actual->pixels, inches);
            }

            g::Requirement expected = g::Requirement::image(asset->sha256, board.dpi);
            if (seen.has_value()) {
                obs.probes.push_back(g::ProbeObservation{
                    std::string(expected.id()),
                    lid,
                    std::move(*seen),
                });
            }
            plan.targets.emplace_back(lid, std::move(expected));
        }
    }

    return Json(std::move(rows));
}

} // namespace

Json handle_studio_verify(
    const Service& s,
    Actor actor,
    const std::string& id,
    const Json& body) {
    ensure_op(
        actor == Actor::Workbench && body.is_object() &&
            body.contains("projectId") && body.at("projectId").is_string() &&
            body.at("projectId").as_string() == id &&
            kaiwu::contracts::is_valid_project_id(id),
        "DENIED");
    ensure_op(
        body.size() == 2 && body.contains("graphicVerify") && body.at("graphicVerify").is_object(),
        "INVALID_WIRE");

    VerifyInput req = parse_verify_input(body.at("graphicVerify"));
    std::string mime;
    if (req.format == "png") mime = "image/png";
    else if (req.format == "jpg") mime = "image/jpeg";
    else if (req.format == "svg") mime = "image/svg+xml";
    else throw_op("INVALID_WIRE");

    ensure_op(!req.content.empty() && req.content.size() <= 2000000u, "INVALID_WIRE");
    auto bytes_opt = kaiwu::base::base64_decode(req.content, false);
    ensure_op(bytes_opt.has_value(), "INVALID_WIRE");
    const std::vector<uint8_t>& bytes = *bytes_opt;

    Nat base = req.base_rev;
    auto ep_res = s.with_provider<Nat>(
        actor,
        id,
        base,
        [&](const Scope& scope, const Access& access, Nat e, const fs::path&) -> Result<Nat> {
            if (std::find(access.actions.begin(), access.actions.end(), Action::Verify) == access.actions.end()) {
                return Result<Nat>::err("DENIED");
            }
            auto vr = validate(req.board_id, scope);
            if (!vr.is_ok()) return Result<Nat>::err(vr.error());
            return Result<Nat>::ok(e);
        });
    if (!ep_res.is_ok()) throw_op(ep_res.error());
    Nat epoch = ep_res.value();

    Hash output{kaiwu::base::sha256_hex(bytes)};
    Json result = Json::object({
        {"projectId", Json(id)},
        {"revision", to_json(base)},
        {"boardId", to_json(req.board_id)},
        {"epoch", to_json(epoch)},
        {"outputHash", to_json(output)},
        {"mime", Json(mime)},
        {"code", Json("NEED_EVIDENCE")},
        {"checks", unknown_checks("NEED_EVIDENCE")},
    });

    auto view_res = s.graphic_snapshot(actor, id, base.value);
    if (!view_res.is_ok()) {
        if (std::string_view(view_res.error()) == "NEED_EVIDENCE") {
            return result;
        }
        throw_op(view_res.error());
    }
    const auto& view = view_res.value();
    const auto& snap = view.snapshot;
    const auto& p = snap.document.project;
    result["pinHash"] = to_json(p.pin_hash);

    if ((p.eu_root.value != "eu.manual.poster.v1" && p.eu_root.value != "eu.manual.standard.v1") ||
        !p.unresolved.empty()) {
        return result;
    }

    const Board* board = nullptr;
    for (const auto& b : p.boards) {
        if (b.id == req.board_id) {
            board = &b;
            break;
        }
    }
    ensure_op(board != nullptr, "INVALID_WIRE");

    double scale = (board->unit == Unit::Mm) ? (board->dpi / 25.4) : 1.0;
    uint32_t width = static_cast<uint32_t>(std::llround(board->width * scale));
    uint32_t height = static_cast<uint32_t>(std::llround(board->height * scale));

    auto make_gap = [&](Json v) -> Json {
        v["code"] = Json("CAPABILITY_GAP");
        v["checks"] = unknown_checks("CAPABILITY_GAP");
        return v;
    };

    fs::path self_exe = kaiwu::base::current_executable_path();
    ensure_op(!self_exe.empty(), "CAPABILITY_GAP");
    fs::path readback_exe = self_exe.parent_path() / "kaiwu-readback.exe";

    Hash validator_hash;
    try {
        validator_hash = compute_reader_hash(readback_exe);
    } catch (...) {
        return make_gap(std::move(result));
    }

    g::Binding binding;
    binding.project_id = Id{id};
    binding.board_id = req.board_id;
    binding.revision = base;
    binding.pin_hash = p.pin_hash;
    binding.epoch = epoch;
    binding.validator_hash = std::move(validator_hash);
    binding.output_hash = output;
    binding.mime = mime;
    binding.width = width;
    binding.height = height;

    Hash slot{canonical_digest_hex(Json::array({
        Json("VERIFY-output/1"),
        Json(id),
        to_json(base),
        to_json(p.pin_hash),
        to_json(epoch),
        to_json(board->id),
        Json(mime),
    }))};

    g::Readback readback;
    Json reply;
    try {
        auto dec = decode_with_readback_exe(readback_exe, binding, bytes, req.format);
        readback = std::move(dec.first);
        reply = std::move(dec.second);
    } catch (const StudioOpError& e) {
        if (e.code == "CAPABILITY_GAP") {
            return make_gap(std::move(result));
        }
        throw;
    }

    SvgImages images;
    if (req.format == "svg" && reply.is_object() && reply.contains("code") &&
        reply.at("code").is_string() && reply.at("code").as_string() == "OK") {
        if (auto imgs = parse_svg_images(bytes, *board)) {
            images = std::move(*imgs);
        }
    }

    std::optional<Json> final_out;
    std::string caught;
    auto pres = s.with_provider<int>(
        actor,
        id,
        base,
        [&](const Scope& scope, const Access& access, Nat live, const fs::path&) -> Result<int> {
            try {
                ensure_verify_allowed(access);
                ensure_op(
                    epoch == live && snap.catalog.pin.epoch == live &&
                        scope.eu != nullptr && view.eu == *scope.eu,
                    "RECHECK_REQUIRED");
                auto expected = find_pinned_output(access, slot.value);
                Hash env_hash{canonical_digest_hex(Json::array({
                    Json("VERIFY/1"),
                    kaiwu::project::to_json(view.digests),
                    to_json(binding.validator_hash),
                    Json(kaiwu::base::sha256_hex(kVerifySvgRulesVersion)),
                }))};

                g::Plan plan;
                plan.binding = binding;
                plan.environment_hash = env_hash;

                g::Observations obs;
                obs.binding = binding;
                obs.environment_hash = env_hash;
                obs.readback = readback;

                result["readback"] = reply;
                result["binding"] = g::to_json(plan.binding);
                result["outputRef"] = Json(slot.value + plan.binding.output_hash.value);

                try {
                    result["measurements"] = measure_svg(scope, snap, *board, images, plan, obs);
                } catch (const StudioOpError& e) {
                    if (e.code == "NEED_EVIDENCE") {
                        final_out = result;
                        return Result<int>::ok(0);
                    }
                    throw;
                }

                auto dec_res = plan.decision_id();
                if (!dec_res.is_ok()) throw_op(dec_res.error());
                auto ev_res = obs.evidence_id(plan);
                if (!ev_res.is_ok()) throw_op(ev_res.error());

                result["decisionId"] = to_json(dec_res.value());
                result["evidenceId"] = to_json(ev_res.value());

                std::string reason;
                if (!expected.has_value()) {
                    reason = "OUTPUT_UNBOUND";
                } else if (*expected != plan.binding.output_hash.value) {
                    reason = "RECHECK_REQUIRED";
                } else if (!(scope.authorize && scope.authorize(Purpose::Decision, dec_res.value().value))) {
                    reason = "NEED_DECISION";
                } else if (!(scope.authorize && scope.authorize(Purpose::Evidence, ev_res.value().value))) {
                    reason = "NEED_EVIDENCE";
                } else {
                    auto proof_res = g::verify_graphic(scope, plan, &obs);
                    if (!proof_res.is_ok()) throw_op(proof_res.error());
                    Json::Array chk_arr;
                    for (const auto& c : proof_res.value().checks) {
                        chk_arr.push_back(to_json(c));
                    }
                    result["checks"] = Json(std::move(chk_arr));
                    result["code"] = Json("MEASURED");
                    final_out = result;
                    return Result<int>::ok(0);
                }

                result["code"] = Json(reason);
                result["checks"] = unknown_checks(reason);
                final_out = result;
                return Result<int>::ok(0);
            } catch (const StudioOpError& e) {
                caught = e.code;
                return Result<int>::err("DENIED");
            }
        });

    if (!caught.empty()) throw_op(caught);
    if (!pres.is_ok()) throw_op(pres.error());
    ensure_op(final_out.has_value(), "DENIED");
    return std::move(*final_out);
}

} // namespace kaiwu::cli::ops
