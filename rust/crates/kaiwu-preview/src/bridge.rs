const PROTOCOL: &str = "kaiwu-3.6";
const SHARED_BRIDGE: &str = include_str!("bridge.js");
const FULL_RUNTIME: &str = include_str!("bridge_full.js");
const TEMPLATE_RUNTIME: &str = include_str!("bridge_template.js");

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum BridgeMode {
    Full,
    Template,
}

pub fn build_sandbox_bridge_script(
    revision: &str,
    control_origin: &str,
    mode: BridgeMode,
) -> String {
    let (runtime, telemetry, scroll_highlight, simulation, params) = match mode {
        BridgeMode::Full => (
            FULL_RUNTIME,
            "activeWebGLContexts",
            "",
            "applySpatialSimulation(msg);",
            r#" else if (msg.type === 'SET_PARAMS' && msg.euId && msg.params) {
        applyParams(msg.euId, msg.params);
      }"#,
        ),
        BridgeMode::Template => (
            TEMPLATE_RUNTIME,
            "readActiveWebGLContexts()",
            "found.scrollIntoView({ behavior: 'auto', block: 'center' });",
            "document.documentElement.setAttribute('data-low-gpu', msg.lowGpu ? 'true' : 'false');\n        setTimeout(postTelemetry, 30);",
            "",
        ),
    };
    let bridge = SHARED_BRIDGE
        .replace("__ACTIVE_CONTEXTS__", telemetry)
        .replace("          /* KAIWU_SCROLL_HIGHLIGHT */", scroll_highlight)
        .replace("/* KAIWU_SIMULATION */", simulation)
        .replace("/* KAIWU_PARAMS */", params)
        .replace("/* KAIWU_RUNTIME */", runtime.trim_end());

    // postMessage treats an asterisk as an instruction to deliver to any origin.
    let control_origin = match control_origin.trim() {
        "*" | "null" => "",
        _ => control_origin,
    };
    format!(
        "<script>\n(function () {{\n  var CONTROL_ORIGIN = {};\n  var CURRENT_REV = {};\n  var PROTO = {};\n  if (!CONTROL_ORIGIN) return;\n{bridge}}})();\n</script>",
        script_literal(control_origin),
        script_literal(revision),
        script_literal(PROTOCOL),
    )
}

fn script_literal(value: &str) -> String {
    serde_json::to_string(value)
        .expect("serialize a string")
        .replace('<', "\\u003c")
        .replace('\u{2028}', "\\u2028")
        .replace('\u{2029}', "\\u2029")
}
