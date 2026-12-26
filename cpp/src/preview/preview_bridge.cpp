#include "preview/preview.hpp"
#include "preview/preview_embedded_assets.hpp"
#include "preview/preview_helpers.hpp"
#include "base/fs_util.hpp"

namespace kaiwu::preview {

using namespace detail;

namespace {

constexpr std::string_view kProtocol = "kaiwu-3.6";

std::string trim_end_whitespace(std::string_view s) {
    while (!s.empty() && std::isspace(static_cast<unsigned char>(s.back()))) {
        s.remove_suffix(1);
    }
    return std::string(s);
}

std::string script_literal(std::string_view value) {
    std::string s = kaiwu::base::escape_json_string(value);
    s = replace_all(s, "<", "\\u003c");
    s = replace_all(s, "\xE2\x80\xA8", "\\u2028"); // U+2028
    s = replace_all(s, "\xE2\x80\xA9", "\\u2029"); // U+2029
    return s;
}

} // namespace

std::string build_sandbox_bridge_script(
    std::string_view revision,
    std::string_view control_origin,
    BridgeMode mode) {
    std::string_view runtime;
    std::string_view telemetry;
    std::string_view scroll_highlight;
    std::string_view simulation;
    std::string_view params;

    if (mode == BridgeMode::Full) {
        runtime = assets::kBridgeFullJs();
        telemetry = "activeWebGLContexts";
        scroll_highlight = "";
        simulation = "applySpatialSimulation(msg);";
        params = " else if (msg.type === 'SET_PARAMS' && msg.euId && msg.params) {\n"
                 "        applyParams(msg.euId, msg.params);\n"
                 "      }";
    } else {
        runtime = assets::kBridgeTemplateJs();
        telemetry = "readActiveWebGLContexts()";
        scroll_highlight = "found.scrollIntoView({ behavior: 'auto', block: 'center' });";
        simulation = "document.documentElement.setAttribute('data-low-gpu', msg.lowGpu ? 'true' : 'false');\n"
                     "        setTimeout(postTelemetry, 30);";
        params = "";
    }

    std::string bridge(assets::kBridgeJs());
    bridge = replace_all(bridge, "__ACTIVE_CONTEXTS__", telemetry);
    bridge = replace_all(bridge, "          /* KAIWU_SCROLL_HIGHLIGHT */", scroll_highlight);
    bridge = replace_all(bridge, "/* KAIWU_SIMULATION */", simulation);
    bridge = replace_all(bridge, "/* KAIWU_PARAMS */", params);
    bridge = replace_all(bridge, "/* KAIWU_RUNTIME */", trim_end_whitespace(runtime));

    std::string trimmed_origin = kaiwu::base::trim_ascii(control_origin);
    std::string_view effective_origin = (trimmed_origin == "*" || trimmed_origin == "null")
        ? std::string_view{}
        : control_origin;

    std::string out;
    out.reserve(bridge.size() + 256);
    out += "<script>\n(function () {\n  var CONTROL_ORIGIN = ";
    out += script_literal(effective_origin);
    out += ";\n  var CURRENT_REV = ";
    out += script_literal(revision);
    out += ";\n  var PROTO = ";
    out += script_literal(kProtocol);
    out += ";\n  if (!CONTROL_ORIGIN) return;\n";
    out += bridge;
    out += "})();\n</script>";
    return out;
}

} // namespace kaiwu::preview
