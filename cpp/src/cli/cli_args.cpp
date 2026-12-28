#include "cli/cli_args.hpp"

#ifndef NOMINMAX
#define NOMINMAX
#endif
#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#include <windows.h>
#include <shellapi.h>

#include <algorithm>
#include <cmath>
#include <limits>
#include <stdexcept>

#include "base/fs_util.hpp"

namespace kaiwu::cli {

base::Json CmdSceneMotion::to_tool_input() const {
    base::Json obj = base::Json::object();
    obj["action"] = action;
    if (project_path.has_value()) {
        if (action == "nb3-split") {
            obj["project"] = *project_path;
        } else {
            obj["projectPath"] = *project_path;
        }
    }
    if (profile.has_value()) obj["profile"] = *profile;
    obj["resume"] = resume;
    if (stage.has_value()) obj["stage"] = *stage;
    if (image_path.has_value()) obj["imagePath"] = *image_path;
    if (prompt.has_value()) obj["prompt"] = *prompt;
    if (preset.has_value()) obj["preset"] = *preset;
    if (provider.has_value()) obj["provider"] = *provider;
    if (seed.has_value()) obj["seed"] = *seed;
    if (hair.has_value()) obj["hair"] = *hair;
    obj["dryRun"] = dry_run;
    obj["noRearHair"] = no_rear_hair;
    obj["runAudit"] = run_audit;
    obj["skipEyeKit"] = skip_eye_kit;
    if (width.has_value()) obj["width"] = static_cast<uint64_t>(*width);
    if (height.has_value()) obj["height"] = static_cast<uint64_t>(*height);
    if (click_through) obj["clickThrough"] = true;
    if (out_path.has_value()) obj["outPath"] = *out_path;
    if (out_dir.has_value()) obj["outDir"] = *out_dir;
    if (times.has_value()) obj["times"] = *times;
    if (fps.has_value()) obj["fps"] = static_cast<uint64_t>(*fps);
    obj["pointerOrbit"] = pointer_orbit;
    if (mode.has_value()) obj["mode"] = *mode;
    obj["forceWarp"] = force_warp;
    return obj;
}

base::Json EditorialRender::to_input_json() const {
    base::Json obj = base::Json::object();
    obj["templateId"] = template_id;
    if (aspect.has_value()) obj["aspect"] = *aspect;
    if (polarity.has_value()) obj["polarity"] = *polarity;
    if (duality_state.has_value()) obj["dualityState"] = *duality_state;
    if (primary_title.has_value()) obj["primaryTitle"] = *primary_title;
    if (secondary_title.has_value()) obj["secondaryTitle"] = *secondary_title;
    if (backdrop_display.has_value()) obj["backdropDisplay"] = *backdrop_display;
    if (tagline.has_value()) obj["tagline"] = *tagline;
    if (micro_note.has_value()) obj["microNote"] = *micro_note;
    if (stamp_code.has_value()) obj["stampCode"] = *stamp_code;
    if (coord_label.has_value()) obj["coordLabel"] = *coord_label;
    if (footer_code.has_value()) obj["footerCode"] = *footer_code;
    obj["autoMatte"] = auto_matte;
    if (accent_color.has_value()) obj["accentColor"] = *accent_color;
    if (halftone_density.has_value()) obj["halftoneDensity"] = *halftone_density;
    if (glitch_intensity.has_value()) obj["glitchIntensity"] = *glitch_intensity;
    if (sticker_count.has_value()) obj["stickerCount"] = static_cast<uint64_t>(*sticker_count);
    if (subject_image_path.has_value()) obj["subjectImagePath"] = *subject_image_path;
    if (secondary_subject_image_path.has_value()) obj["secondarySubjectImagePath"] = *secondary_subject_image_path;
    if (out_dir.has_value()) obj["outDir"] = *out_dir;
    if (interactive_controls.has_value()) obj["interactiveControls"] = *interactive_controls;
    return obj;
}

namespace {

constexpr const char* kUsageText =
    "Kaiwu workbench, artifact tools, and MCP server\n\n"
    "Usage: kaiwu [OPTIONS] [COMMAND]\n\n"
    "Commands:\n"
    "  scene-motion     Drive the local C++ motion engine\n"
    "  editorial        List or compile self-contained editorial posters\n"
    "  eu               Inspect EU 3.0 archetypes or verify/compile EU assembly documents\n"
    "  cubism-preview   Preview one parameter on a licensed local Cubism model copy\n"
    "  workbench        Start dual-origin Kaiwu workbench servers\n"
    "  daemon           Run the shared loopback MCP daemon\n"
    "  mcp              Run the MCP JSON-RPC stdio server or daemon proxy [--legacy]\n"
    "  registry         Inspect living component registry (registry list)\n"
    "  templates        List built-in templates (templates list)\n"
    "  add              Export a living component into a directory\n"
    "  verify           Verify a local contract and artifact directory\n"
    "  audit-semantics  Audit semantic health of all v36-dual templates\n"
    "  verify-witness   Verify an offline Ed25519 witness bundle\n"
    "  migrate          Offline copy rehearsal (backup|migrate|replay|rollback)\n\n"
    "Options:\n"
    "  --repo-root <PATH>  Repository root override\n"
    "  --data-dir <PATH>   Data store directory override\n"
    "  -h, --help          Print help\n"
    "  -V, --version       Print version\n";

struct Cursor {
    const std::vector<std::string>& args;
    size_t idx = 0;

    bool at_end() const { return idx >= args.size(); }
    const std::string& peek() const { return args[idx]; }
    const std::string& next() { return args[idx++]; }

    // Splits "--flag=value" into flag and inline value if present.
    static std::pair<std::string, std::optional<std::string>> split_opt(const std::string& token) {
        if (token.size() > 2 && token[0] == '-' && token[1] == '-') {
            auto eq = token.find('=');
            if (eq != std::string::npos) {
                return {token.substr(0, eq), token.substr(eq + 1)};
            }
        }
        return {token, std::nullopt};
    }

    std::string take_value(const std::string& flag, const std::optional<std::string>& inline_val) {
        if (inline_val.has_value()) {
            return *inline_val;
        }
        if (at_end()) {
            throw std::runtime_error("missing value for " + flag);
        }
        return next();
    }
};

bool parse_bool_str(const std::string& s, const std::string& flag) {
    std::string low = base::to_lower_ascii(s);
    if (low == "true" || low == "1") return true;
    if (low == "false" || low == "0") return false;
    throw std::runtime_error("invalid boolean for " + flag + ": " + s);
}

uint16_t parse_u16(const std::string& s, const std::string& flag, uint16_t min_v = 0) {
    try {
        size_t pos = 0;
        unsigned long v = std::stoul(s, &pos, 10);
        if (pos != s.size() || v < min_v || v > 65535UL) {
            throw std::runtime_error("");
        }
        return static_cast<uint16_t>(v);
    } catch (...) {
        throw std::runtime_error("invalid value for " + flag + ": " + s);
    }
}

uint8_t parse_u8(const std::string& s, const std::string& flag) {
    try {
        size_t pos = 0;
        unsigned long v = std::stoul(s, &pos, 10);
        if (pos != s.size() || v > 255UL) {
            throw std::runtime_error("");
        }
        return static_cast<uint8_t>(v);
    } catch (...) {
        throw std::runtime_error("invalid value for " + flag + ": " + s);
    }
}

uint64_t parse_u64(const std::string& s, const std::string& flag, uint64_t min_v = 0) {
    try {
        if (!s.empty() && s[0] == '-') throw std::runtime_error("");
        size_t pos = 0;
        unsigned long long v = std::stoull(s, &pos, 10);
        if (pos != s.size() || v < min_v) {
            throw std::runtime_error("");
        }
        return static_cast<uint64_t>(v);
    } catch (...) {
        throw std::runtime_error("invalid value for " + flag + ": " + s);
    }
}

int64_t parse_i64(const std::string& s, const std::string& flag) {
    try {
        size_t pos = 0;
        long long v = std::stoll(s, &pos, 10);
        if (pos != s.size()) {
            throw std::runtime_error("");
        }
        return static_cast<int64_t>(v);
    } catch (...) {
        throw std::runtime_error("invalid integer for " + flag + ": " + s);
    }
}

double parse_f64(const std::string& s, const std::string& flag) {
    try {
        size_t pos = 0;
        double v = std::stod(s, &pos);
        if (pos != s.size()) {
            throw std::runtime_error("");
        }
        return v;
    } catch (...) {
        throw std::runtime_error("invalid number for " + flag + ": " + s);
    }
}

void check_one_of(const std::string& v, std::initializer_list<const char*> allowed, const std::string& label) {
    for (const char* a : allowed) {
        if (v == a) return;
    }
    throw std::runtime_error("invalid value for " + label + ": " + v);
}

bool consume_global_opt(Cursor& cur, Paths& paths, bool allow_data_dir = true) {
    auto [flag, inline_val] = Cursor::split_opt(cur.peek());
    if (flag == "--repo-root") {
        cur.next();
        paths.repo_root = base::path_from_utf8(cur.take_value(flag, inline_val));
        return true;
    }
    if (allow_data_dir && flag == "--data-dir") {
        cur.next();
        paths.data_dir = base::path_from_utf8(cur.take_value(flag, inline_val));
        return true;
    }
    return false;
}

CmdSceneMotion parse_scene_motion(Cursor& cur, Paths& paths) {
    CmdSceneMotion opt;
    bool got_action = false;
    while (!cur.at_end()) {
        if (consume_global_opt(cur, paths)) continue;
        auto [flag, inline_val] = Cursor::split_opt(cur.peek());
        if (!flag.empty() && flag[0] != '-') {
            if (!got_action) {
                opt.action = cur.next();
                got_action = true;
                continue;
            }
            throw std::runtime_error("unexpected argument for scene-motion: " + flag);
        }
        cur.next();
        if (flag == "--project" || flag == "--project-path") {
            opt.project_path = cur.take_value(flag, inline_val);
        } else if (flag == "--profile") {
            opt.profile = cur.take_value(flag, inline_val);
        } else if (flag == "--resume") {
            opt.resume = true;
        } else if (flag == "--stage") {
            std::string v = cur.take_value(flag, inline_val);
            check_one_of(v, {"all", "p1_body", "p2_face", "p3_hair", "p4_eyes"}, flag);
            opt.stage = std::move(v);
        } else if (flag == "--image" || flag == "--image-path") {
            opt.image_path = cur.take_value(flag, inline_val);
        } else if (flag == "--prompt") {
            opt.prompt = cur.take_value(flag, inline_val);
        } else if (flag == "--preset") {
            opt.preset = cur.take_value(flag, inline_val);
        } else if (flag == "--provider") {
            std::string v = cur.take_value(flag, inline_val);
            check_one_of(v, {"auto", "gflow-nano3", "gflow-nano-pro", "offline-local"}, flag);
            opt.provider = std::move(v);
        } else if (flag == "--seed") {
            opt.seed = parse_i64(cur.take_value(flag, inline_val), flag);
        } else if (flag == "--hair") {
            opt.hair = cur.take_value(flag, inline_val);
        } else if (flag == "--dry-run") {
            opt.dry_run = true;
        } else if (flag == "--no-rear-hair") {
            opt.no_rear_hair = true;
        } else if (flag == "--run-audit") {
            opt.run_audit = true;
        } else if (flag == "--skip-eye-kit") {
            opt.skip_eye_kit = true;
        } else if (flag == "--width") {
            opt.width = parse_u16(cur.take_value(flag, inline_val), flag);
        } else if (flag == "--height") {
            opt.height = parse_u16(cur.take_value(flag, inline_val), flag);
        } else if (flag == "--click-through") {
            opt.click_through = true;
        } else if (flag == "--out" || flag == "--out-path") {
            opt.out_path = cur.take_value(flag, inline_val);
        } else if (flag == "--out-dir") {
            opt.out_dir = cur.take_value(flag, inline_val);
        } else if (flag == "--times") {
            opt.times = cur.take_value(flag, inline_val);
        } else if (flag == "--fps") {
            opt.fps = parse_u16(cur.take_value(flag, inline_val), flag);
        } else if (flag == "--pointer-orbit") {
            opt.pointer_orbit = true;
        } else if (flag == "--mode") {
            std::string v = cur.take_value(flag, inline_val);
            check_one_of(v, {"all", "face", "gaze", "parallax", "auto", "portrait", "landscape"}, flag);
            opt.mode = std::move(v);
        } else if (flag == "--force-warp") {
            opt.force_warp = true;
        } else if (flag == "--json") {
            opt.json_compact = true;
        } else {
            throw std::runtime_error("unknown option for scene-motion: " + flag);
        }
    }
    if (!got_action) {
        throw std::runtime_error("scene-motion requires an action");
    }
    check_one_of(opt.action, {
        "inspect", "render-frames", "render-video", "audit-sheet", "gen-depth",
        "wallpaper-dry-run", "pet-dry-run", "auto-generate", "headrig-generate",
        "headrig-audit", "nb3-split",
    }, "scene-motion action");
    return opt;
}

CmdEditorial parse_editorial(Cursor& cur, Paths& paths) {
    while (!cur.at_end() && consume_global_opt(cur, paths)) {}
    if (cur.at_end()) {
        throw std::runtime_error("editorial requires a subcommand (list|render|analyze-style|create-from-style|decompose-live2d)");
    }
    std::string sub = cur.next();
    if (sub == "list") {
        EditorialList act;
        while (!cur.at_end()) {
            if (consume_global_opt(cur, paths)) continue;
            auto [flag, inline_val] = Cursor::split_opt(cur.next());
            if (flag == "--template") act.template_id = cur.take_value(flag, inline_val);
            else if (flag == "--json") act.json_compact = true;
            else throw std::runtime_error("unknown option for editorial list: " + flag);
        }
        return CmdEditorial{std::move(act)};
    }
    if (sub == "render") {
        EditorialRender act;
        bool got_template = false;
        while (!cur.at_end()) {
            if (consume_global_opt(cur, paths)) continue;
            auto [flag, inline_val] = Cursor::split_opt(cur.next());
            if (flag == "--template") { act.template_id = cur.take_value(flag, inline_val); got_template = true; }
            else if (flag == "--aspect") act.aspect = cur.take_value(flag, inline_val);
            else if (flag == "--polarity") act.polarity = cur.take_value(flag, inline_val);
            else if (flag == "--duality") act.duality_state = cur.take_value(flag, inline_val);
            else if (flag == "--title") act.primary_title = cur.take_value(flag, inline_val);
            else if (flag == "--secondary-title") act.secondary_title = cur.take_value(flag, inline_val);
            else if (flag == "--backdrop-display") act.backdrop_display = cur.take_value(flag, inline_val);
            else if (flag == "--tagline") act.tagline = cur.take_value(flag, inline_val);
            else if (flag == "--micro-note") act.micro_note = cur.take_value(flag, inline_val);
            else if (flag == "--stamp-code") act.stamp_code = cur.take_value(flag, inline_val);
            else if (flag == "--coord-label") act.coord_label = cur.take_value(flag, inline_val);
            else if (flag == "--footer-code") act.footer_code = cur.take_value(flag, inline_val);
            else if (flag == "--auto-matte" || flag == "--autoMatte") {
                act.auto_matte = parse_bool_str(cur.take_value(flag, inline_val), flag);
            } else if (flag == "--accent") act.accent_color = cur.take_value(flag, inline_val);
            else if (flag == "--halftone-density") act.halftone_density = parse_f64(cur.take_value(flag, inline_val), flag);
            else if (flag == "--glitch-intensity") act.glitch_intensity = parse_f64(cur.take_value(flag, inline_val), flag);
            else if (flag == "--sticker-count") act.sticker_count = parse_u8(cur.take_value(flag, inline_val), flag);
            else if (flag == "--subject-image") act.subject_image_path = cur.take_value(flag, inline_val);
            else if (flag == "--secondary-subject-image") act.secondary_subject_image_path = cur.take_value(flag, inline_val);
            else if (flag == "--out-dir") act.out_dir = cur.take_value(flag, inline_val);
            else if (flag == "--interactive-controls") act.interactive_controls = parse_bool_str(cur.take_value(flag, inline_val), flag);
            else if (flag == "--json") act.json_compact = true;
            else throw std::runtime_error("unknown option for editorial render: " + flag);
        }
        if (!got_template) throw std::runtime_error("editorial render requires --template");
        return CmdEditorial{std::move(act)};
    }
    if (sub == "analyze-style") {
        EditorialAnalyzeStyle act;
        bool got_image = false;
        while (!cur.at_end()) {
            if (consume_global_opt(cur, paths)) continue;
            auto [flag, inline_val] = Cursor::split_opt(cur.next());
            if (flag == "--image") { act.image = cur.take_value(flag, inline_val); got_image = true; }
            else if (flag == "--json") act.json_compact = true;
            else throw std::runtime_error("unknown option for editorial analyze-style: " + flag);
        }
        if (!got_image) throw std::runtime_error("editorial analyze-style requires --image");
        return CmdEditorial{std::move(act)};
    }
    if (sub == "create-from-style") {
        EditorialCreateFromStyle act;
        bool got_ref = false, got_title = false, got_out = false;
        while (!cur.at_end()) {
            if (consume_global_opt(cur, paths)) continue;
            auto [flag, inline_val] = Cursor::split_opt(cur.next());
            if (flag == "--reference") { act.reference = cur.take_value(flag, inline_val); got_ref = true; }
            else if (flag == "--title") { act.title = cur.take_value(flag, inline_val); got_title = true; }
            else if (flag == "--out-dir") { act.out_dir = cur.take_value(flag, inline_val); got_out = true; }
            else if (flag == "--subject") act.subject = cur.take_value(flag, inline_val);
            else if (flag == "--seed") act.seed = parse_u64(cur.take_value(flag, inline_val), flag);
            else if (flag == "--json") act.json_compact = true;
            else throw std::runtime_error("unknown option for editorial create-from-style: " + flag);
        }
        if (!got_ref || !got_title || !got_out) {
            throw std::runtime_error("editorial create-from-style requires --reference, --title, and --out-dir");
        }
        return CmdEditorial{std::move(act)};
    }
    if (sub == "decompose-live2d") {
        EditorialDecomposeLive2d act;
        bool got_image = false, got_out = false;
        while (!cur.at_end()) {
            if (consume_global_opt(cur, paths)) continue;
            auto [flag, inline_val] = Cursor::split_opt(cur.next());
            if (flag == "--image") { act.image = cur.take_value(flag, inline_val); got_image = true; }
            else if (flag == "--out-dir") { act.out_dir = cur.take_value(flag, inline_val); got_out = true; }
            else if (flag == "--gpu") {
                act.gpu = cur.take_value(flag, inline_val);
                check_one_of(act.gpu, {"L4", "A100", "T4"}, flag);
            } else if (flag == "--depth-provider") {
                act.depth_provider = cur.take_value(flag, inline_val);
                check_one_of(act.depth_provider, {"auto", "gflow-nano-pro", "colab-depth-anything"}, flag);
            } else if (flag == "--include-depth") {
                if (inline_val.has_value()) {
                    act.include_depth = parse_bool_str(*inline_val, flag);
                } else if (!cur.at_end() && (cur.peek() == "true" || cur.peek() == "false" || cur.peek() == "1" || cur.peek() == "0")) {
                    act.include_depth = parse_bool_str(cur.next(), flag);
                } else {
                    act.include_depth = true;
                }
            } else if (flag == "--depth-only") act.depth_only = true;
            else if (flag == "--dry-run") act.dry_run = true;
            else if (flag == "--json") act.json_compact = true;
            else throw std::runtime_error("unknown option for editorial decompose-live2d: " + flag);
        }
        if (!got_image || !got_out) {
            throw std::runtime_error("editorial decompose-live2d requires --image and --out-dir");
        }
        return CmdEditorial{std::move(act)};
    }
    throw std::runtime_error("unknown editorial subcommand: " + sub);
}

CmdEu parse_eu(Cursor& cur, Paths& paths) {
    while (!cur.at_end() && consume_global_opt(cur, paths)) {}
    if (cur.at_end()) {
        throw std::runtime_error("eu requires a subcommand (archetypes|verify|compile)");
    }
    std::string sub = cur.next();
    if (sub == "archetypes") {
        EuArchetypes act;
        while (!cur.at_end()) {
            if (consume_global_opt(cur, paths)) continue;
            auto [flag, inline_val] = Cursor::split_opt(cur.next());
            if (flag == "--meta-slot") act.meta_slot = cur.take_value(flag, inline_val);
            else if (flag == "--media-family") act.media_family = cur.take_value(flag, inline_val);
            else throw std::runtime_error("unknown option for eu archetypes: " + flag);
        }
        return CmdEu{std::move(act)};
    }
    if (sub == "verify") {
        EuVerify act;
        bool got_file = false;
        while (!cur.at_end()) {
            if (consume_global_opt(cur, paths)) continue;
            auto [flag, inline_val] = Cursor::split_opt(cur.next());
            if (flag == "--file") { act.file = base::path_from_utf8(cur.take_value(flag, inline_val)); got_file = true; }
            else throw std::runtime_error("unknown option for eu verify: " + flag);
        }
        if (!got_file) throw std::runtime_error("eu verify requires --file");
        return CmdEu{std::move(act)};
    }
    if (sub == "compile") {
        EuCompile act;
        bool got_file = false;
        while (!cur.at_end()) {
            if (consume_global_opt(cur, paths, /*allow_data_dir=*/false)) continue;
            auto [flag, inline_val] = Cursor::split_opt(cur.next());
            if (flag == "--file") { act.file = base::path_from_utf8(cur.take_value(flag, inline_val)); got_file = true; }
            else if (flag == "--target") act.target = cur.take_value(flag, inline_val);
            else if (flag == "--out") act.out = base::path_from_utf8(cur.take_value(flag, inline_val));
            else if (flag == "--font-mode") act.font_mode = cur.take_value(flag, inline_val);
            else if (flag == "--render-mode") act.render_mode = cur.take_value(flag, inline_val);
            else if (flag == "--skin") act.skin = cur.take_value(flag, inline_val);
            else if (flag == "--theme") act.theme = cur.take_value(flag, inline_val);
            else if (flag == "--register") act.reg_in_workbench = true;
            else if (flag == "--expected-base-revision") act.expected_base_revision = cur.take_value(flag, inline_val);
            else if (flag == "--expected-content-digest") act.expected_content_digest = cur.take_value(flag, inline_val);
            else if (flag == "--control-origin") act.control_origin = cur.take_value(flag, inline_val);
            else if (flag == "--data-dir") act.data_dir = base::path_from_utf8(cur.take_value(flag, inline_val));
            else if (flag == "--verify") act.run_verify = true;
            else if (flag == "--shots-dir") act.shots_dir = base::path_from_utf8(cur.take_value(flag, inline_val));
            else throw std::runtime_error("unknown option for eu compile: " + flag);
        }
        if (!got_file) throw std::runtime_error("eu compile requires --file");
        return CmdEu{std::move(act)};
    }
    throw std::runtime_error("unknown eu subcommand: " + sub);
}

} // namespace

ParsedCli parse_cli_args(const std::vector<std::string>& args) {
    ParsedCli parsed;
    Cursor cur{args, 0};

    while (!cur.at_end()) {
        if (consume_global_opt(cur, parsed.paths)) continue;
        const std::string& tok = cur.peek();
        if (tok == "-h" || tok == "--help") {
            parsed.command = CmdHelp{kUsageText};
            return parsed;
        }
        if (tok == "-V" || tok == "--version") {
            parsed.command = CmdVersion{};
            return parsed;
        }
        break;
    }

    if (cur.at_end()) {
        parsed.desktop_default = true;
        parsed.command = CmdWorkbench{kDefaultControlPort, kDefaultPreviewPort};
        return parsed;
    }

    std::string cmd = cur.next();
    if (cmd == "scene-motion") {
        parsed.command = parse_scene_motion(cur, parsed.paths);
        return parsed;
    }
    if (cmd == "editorial") {
        parsed.command = parse_editorial(cur, parsed.paths);
        return parsed;
    }
    if (cmd == "eu") {
        parsed.command = parse_eu(cur, parsed.paths);
        return parsed;
    }
    if (cmd == "cubism-preview") {
        CmdCubismPreview act;
        bool got_port = false;
        while (!cur.at_end()) {
            if (consume_global_opt(cur, parsed.paths)) continue;
            auto [flag, inline_val] = Cursor::split_opt(cur.next());
            if (flag == "--port") {
                act.port = parse_u16(cur.take_value(flag, inline_val), flag, 1);
                got_port = true;
            } else {
                throw std::runtime_error("unknown option for cubism-preview: " + flag);
            }
        }
        if (!got_port) throw std::runtime_error("cubism-preview requires --port");
        parsed.command = act;
        return parsed;
    }
    if (cmd == "workbench") {
        CmdWorkbench act;
        while (!cur.at_end()) {
            if (consume_global_opt(cur, parsed.paths)) continue;
            auto [flag, inline_val] = Cursor::split_opt(cur.next());
            if (flag == "--control-port") act.control_port = parse_u16(cur.take_value(flag, inline_val), flag);
            else if (flag == "--preview-port") act.preview_port = parse_u16(cur.take_value(flag, inline_val), flag);
            else throw std::runtime_error("unknown option for workbench: " + flag);
        }
        parsed.command = act;
        return parsed;
    }
    if (cmd == "daemon") {
        CmdDaemon act;
        while (!cur.at_end()) {
            if (consume_global_opt(cur, parsed.paths)) continue;
            auto [flag, inline_val] = Cursor::split_opt(cur.next());
            if (flag == "--port") act.port = parse_u16(cur.take_value(flag, inline_val), flag);
            else if (flag == "--idle-timeout") act.idle_timeout = parse_u64(cur.take_value(flag, inline_val), flag, 1);
            else throw std::runtime_error("unknown option for daemon: " + flag);
        }
        parsed.command = act;
        return parsed;
    }
    if (cmd == "mcp") {
        CmdMcp act;
        while (!cur.at_end()) {
            if (consume_global_opt(cur, parsed.paths)) continue;
            auto [flag, _] = Cursor::split_opt(cur.next());
            if (flag == "--standalone") act.standalone = true;
            else if (flag == "--use-daemon") act.use_daemon = true;
            else if (flag == "--legacy") act.legacy = true;
            else throw std::runtime_error("unknown option for mcp: " + flag);
        }
        if (act.standalone && act.use_daemon) {
            throw std::runtime_error("--standalone cannot be combined with --use-daemon");
        }
        parsed.command = act;
        return parsed;
    }
    if (cmd == "registry") {
        while (!cur.at_end() && consume_global_opt(cur, parsed.paths)) {}
        if (cur.at_end() || cur.next() != "list") {
            throw std::runtime_error("registry requires subcommand 'list'");
        }
        while (!cur.at_end()) {
            if (consume_global_opt(cur, parsed.paths)) continue;
            throw std::runtime_error("unexpected argument for registry list: " + cur.peek());
        }
        parsed.command = CmdRegistryList{};
        return parsed;
    }
    if (cmd == "templates") {
        while (!cur.at_end() && consume_global_opt(cur, parsed.paths)) {}
        if (cur.at_end() || cur.next() != "list") {
            throw std::runtime_error("templates requires subcommand 'list'");
        }
        while (!cur.at_end()) {
            if (consume_global_opt(cur, parsed.paths)) continue;
            throw std::runtime_error("unexpected argument for templates list: " + cur.peek());
        }
        parsed.command = CmdTemplatesList{};
        return parsed;
    }
    if (cmd == "add") {
        CmdAdd act;
        bool got_slug = false, got_out = false;
        while (!cur.at_end()) {
            if (consume_global_opt(cur, parsed.paths)) continue;
            auto [flag, inline_val] = Cursor::split_opt(cur.peek());
            if (!flag.empty() && flag[0] != '-') {
                if (!got_slug) {
                    act.slug = cur.next();
                    got_slug = true;
                    continue;
                }
                throw std::runtime_error("unexpected argument for add: " + flag);
            }
            cur.next();
            if (flag == "--out") {
                act.out = base::path_from_utf8(cur.take_value(flag, inline_val));
                got_out = true;
            } else {
                throw std::runtime_error("unknown option for add: " + flag);
            }
        }
        if (!got_slug || !got_out) throw std::runtime_error("add requires <slug> and --out <dir>");
        parsed.command = std::move(act);
        return parsed;
    }
    if (cmd == "verify") {
        CmdVerify act;
        bool got_contract = false, got_artifact = false;
        while (!cur.at_end()) {
            if (consume_global_opt(cur, parsed.paths)) continue;
            auto [flag, inline_val] = Cursor::split_opt(cur.next());
            if (flag == "--contract") { act.contract = base::path_from_utf8(cur.take_value(flag, inline_val)); got_contract = true; }
            else if (flag == "--artifact") { act.artifact = base::path_from_utf8(cur.take_value(flag, inline_val)); got_artifact = true; }
            else if (flag == "--source") act.source = base::path_from_utf8(cur.take_value(flag, inline_val));
            else if (flag == "--policy") {
                std::string v = cur.take_value(flag, inline_val);
                if (v != "standard_v36" && v != "flagship_strict_v36") {
                    throw std::runtime_error("expected standard_v36 or flagship_strict_v36");
                }
                act.policy = std::move(v);
            } else if (flag == "--shots-dir") act.shots_dir = base::path_from_utf8(cur.take_value(flag, inline_val));
            else throw std::runtime_error("unknown option for verify: " + flag);
        }
        if (!got_contract || !got_artifact) {
            throw std::runtime_error("verify requires --contract and --artifact");
        }
        parsed.command = std::move(act);
        return parsed;
    }
    if (cmd == "audit-semantics") {
        CmdAuditSemantics act;
        while (!cur.at_end()) {
            if (consume_global_opt(cur, parsed.paths)) continue;
            auto [flag, _] = Cursor::split_opt(cur.next());
            if (flag == "--strict") act.strict = true;
            else throw std::runtime_error("unknown option for audit-semantics: " + flag);
        }
        parsed.command = act;
        return parsed;
    }
    if (cmd == "verify-witness") {
        CmdVerifyWitness act;
        bool got_path = false;
        while (!cur.at_end()) {
            if (consume_global_opt(cur, parsed.paths)) continue;
            if (!got_path && !cur.peek().empty() && cur.peek()[0] != '-') {
                act.bundle_path = base::path_from_utf8(cur.next());
                got_path = true;
            } else {
                throw std::runtime_error("unexpected argument for verify-witness: " + cur.peek());
            }
        }
        if (!got_path) throw std::runtime_error("verify-witness requires <bundle_path>");
        parsed.command = std::move(act);
        return parsed;
    }
    if (cmd == "migrate") {
        CmdMigrate act;
        if (cur.at_end()) throw std::runtime_error("migrate requires subcommand (backup|migrate|replay|rollback)");
        act.action = cur.next();
        std::vector<std::string> pos;
        while (!cur.at_end()) {
            if (consume_global_opt(cur, parsed.paths)) continue;
            auto [flag, inline_val] = Cursor::split_opt(cur.peek());
            if (!flag.empty() && flag[0] != '-') {
                pos.push_back(cur.next());
                continue;
            }
            cur.next();
            if (flag == "--interrupt") act.interrupt = true;
            else if (flag == "--project") act.project = cur.take_value(flag, inline_val);
            else if (flag == "--inbox") act.inbox = base::path_from_utf8(cur.take_value(flag, inline_val));
            else throw std::runtime_error("unknown option for migrate: " + flag);
        }
        if (act.action == "backup") {
            if (pos.size() != 2) throw std::runtime_error("migrate backup requires <source> <run>");
            act.source = base::path_from_utf8(pos[0]);
            act.run = base::path_from_utf8(pos[1]);
        } else if (act.action == "migrate" || act.action == "replay" || act.action == "rollback") {
            if (pos.size() != 2) throw std::runtime_error("migrate " + act.action + " requires <run> <pin>");
            act.run = base::path_from_utf8(pos[0]);
            act.pin = pos[1];
        } else {
            throw std::runtime_error("unknown migrate subcommand: " + act.action);
        }
        parsed.command = std::move(act);
        return parsed;
    }

    throw std::runtime_error("unrecognized subcommand: " + cmd);
}

std::vector<std::string> get_process_utf8_args() {
    int argc = 0;
    LPWSTR* argv = CommandLineToArgvW(GetCommandLineW(), &argc);
    std::vector<std::string> out;
    if (!argv) {
        return out;
    }
    if (argc > 1) {
        out.reserve(static_cast<size_t>(argc - 1));
        for (int i = 1; i < argc; ++i) {
            out.push_back(base::wide_to_utf8(argv[i]));
        }
    }
    LocalFree(argv);
    return out;
}

} // namespace kaiwu::cli
