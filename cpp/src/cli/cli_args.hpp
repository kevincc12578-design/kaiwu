#pragma once

#include <cstdint>
#include <filesystem>
#include <optional>
#include <string>
#include <variant>
#include <vector>

#include "base/json.hpp"
#include "cli/config.hpp"

namespace kaiwu::cli {

struct CmdSceneMotion {
    std::string action;
    std::optional<std::string> project_path;
    std::optional<std::string> profile;
    bool resume = false;
    std::optional<std::string> stage;
    std::optional<std::string> image_path;
    std::optional<std::string> prompt;
    std::optional<std::string> preset;
    std::optional<std::string> provider;
    std::optional<int64_t> seed;
    std::optional<std::string> hair;
    bool dry_run = false;
    bool no_rear_hair = false;
    bool run_audit = false;
    bool skip_eye_kit = false;
    std::optional<uint16_t> width;
    std::optional<uint16_t> height;
    bool click_through = false;
    std::optional<std::string> out_path;
    std::optional<std::string> out_dir;
    std::optional<std::string> times;
    std::optional<uint16_t> fps;
    bool pointer_orbit = false;
    std::optional<std::string> mode;
    bool force_warp = false;
    bool json_compact = false;

    base::Json to_tool_input() const;
};

struct EditorialDecomposeLive2d {
    std::string image;
    std::string out_dir;
    std::string gpu = "L4";
    std::string depth_provider = "auto";
    bool include_depth = true;
    bool depth_only = false;
    bool dry_run = false;
    bool json_compact = false;
};

struct EditorialList {
    std::optional<std::string> template_id;
    bool json_compact = false;
};

struct EditorialRender {
    std::string template_id;
    std::optional<std::string> aspect;
    std::optional<std::string> polarity;
    std::optional<std::string> duality_state;
    std::optional<std::string> primary_title;
    std::optional<std::string> secondary_title;
    std::optional<std::string> backdrop_display;
    std::optional<std::string> tagline;
    std::optional<std::string> micro_note;
    std::optional<std::string> stamp_code;
    std::optional<std::string> coord_label;
    std::optional<std::string> footer_code;
    bool auto_matte = true;
    std::optional<std::string> accent_color;
    std::optional<double> halftone_density;
    std::optional<double> glitch_intensity;
    std::optional<uint8_t> sticker_count;
    std::optional<std::string> subject_image_path;
    std::optional<std::string> secondary_subject_image_path;
    std::optional<std::string> out_dir;
    std::optional<bool> interactive_controls;
    bool json_compact = false;

    base::Json to_input_json() const;
};

struct EditorialAnalyzeStyle {
    std::string image;
    bool json_compact = false;
};

struct EditorialCreateFromStyle {
    std::string reference;
    std::string title;
    std::string out_dir;
    std::optional<std::string> subject;
    uint64_t seed = 1;
    bool json_compact = false;
};

using EditorialAction = std::variant<
    EditorialDecomposeLive2d,
    EditorialList,
    EditorialRender,
    EditorialAnalyzeStyle,
    EditorialCreateFromStyle>;

struct CmdEditorial {
    EditorialAction action;
};

struct EuArchetypes {
    std::optional<std::string> meta_slot;
    std::optional<std::string> media_family;
};

struct EuVerify {
    std::filesystem::path file;
};

struct EuCompile {
    std::filesystem::path file;
    std::string target = "dual";
    std::optional<std::filesystem::path> out;
    std::string font_mode = "inline";
    std::string render_mode = "prerender";
    std::optional<std::string> skin;
    std::optional<std::string> theme;
    bool reg_in_workbench = false;
    std::optional<std::string> expected_base_revision;
    std::optional<std::string> expected_content_digest;
    std::optional<std::string> control_origin;
    std::optional<std::filesystem::path> data_dir;
    bool run_verify = false;
    std::optional<std::filesystem::path> shots_dir;
};

using EuAction = std::variant<EuArchetypes, EuVerify, EuCompile>;

struct CmdEu {
    EuAction action;
};

struct CmdCubismPreview {
    uint16_t port = 0;
};

struct CmdWorkbench {
    std::optional<uint16_t> control_port;
    std::optional<uint16_t> preview_port;
};

struct CmdDaemon {
    std::optional<uint16_t> port;
    std::optional<uint64_t> idle_timeout;
};

struct CmdMcp {
    bool standalone = false;
    bool use_daemon = false;
    bool legacy = false;
};

struct CmdRegistryList {};
struct CmdTemplatesList {};

struct CmdAdd {
    std::string slug;
    std::filesystem::path out;
};

struct CmdVerify {
    std::filesystem::path contract;
    std::filesystem::path artifact;
    std::optional<std::filesystem::path> source;
    std::optional<std::string> policy; // "standard_v36" | "flagship_strict_v36"
    std::optional<std::filesystem::path> shots_dir;
};

struct CmdAuditSemantics {
    bool strict = false;
};

struct CmdVerifyWitness {
    std::filesystem::path bundle_path;
};

struct CmdMigrate {
    std::string action; // "backup" | "migrate" | "replay" | "rollback"
    std::filesystem::path source;
    std::filesystem::path run;
    std::string pin;
    bool interrupt = false;
    std::optional<std::string> project;
    std::optional<std::filesystem::path> inbox;
};

struct CmdHelp {
    std::string text;
};

struct CmdVersion {};

using CliCommand = std::variant<
    CmdSceneMotion,
    CmdEditorial,
    CmdEu,
    CmdCubismPreview,
    CmdWorkbench,
    CmdDaemon,
    CmdMcp,
    CmdRegistryList,
    CmdTemplatesList,
    CmdAdd,
    CmdVerify,
    CmdAuditSemantics,
    CmdVerifyWitness,
    CmdMigrate,
    CmdHelp,
    CmdVersion>;

struct ParsedCli {
    Paths paths;
    bool desktop_default = false;
    CliCommand command = CmdWorkbench{};
};

// Parses UTF-8 command-line arguments (argv[1..argc-1]). Throws std::runtime_error on invalid args.
ParsedCli parse_cli_args(const std::vector<std::string>& args);

// Retrieves UTF-8 argv from Windows CommandLineToArgvW (safe for Chinese paths).
std::vector<std::string> get_process_utf8_args();

} // namespace kaiwu::cli
