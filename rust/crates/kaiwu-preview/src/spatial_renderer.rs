use serde_json::Value;

use crate::shell_renderer::{bool_param, get_node_params, num_param, signed_number};
use crate::{escape_attr, escape_text, text};

pub(crate) fn is_webgl_node(node: &Value) -> bool {
    matches!(
        text(&node["spatial"]["tier"]),
        "DOM_SYNCED_3D" | "SCROLL_STAGE_3D"
    )
}

struct PrismParams {
    metalness: f64,
    roughness: f64,
    rotation_speed: f64,
    wireframe: bool,
}

impl PrismParams {
    fn from_json(params: &Value) -> Self {
        Self {
            metalness: num_param(&params["metalness"], 0.65),
            roughness: num_param(&params["roughness"], 0.25),
            rotation_speed: num_param(&params["rotationSpeed"], 0.6),
            wireframe: bool_param(&params["wireframe"], false),
        }
    }
}

pub(crate) fn render_spatial_showcase_body(contract: &Value) -> String {
    let hero = get_node_params(contract, "eu-sp-hero");
    let prism = PrismParams::from_json(get_node_params(contract, "eu-sp-prism-stage"));
    let deck = get_node_params(contract, "eu-sp-bookmark-deck");
    let bento = get_node_params(contract, "eu-sp-bento-grid");
    let dial = get_node_params(contract, "eu-sp-dial");
    let gain_db = num_param(&dial["gainDb"], 3.0);
    format!(
        include_str!("spatial_showcase.html"),
        title = escape_text(text(&contract["title"])),
        parallax_depth = num_param(&hero["parallaxDepth"], 24.0),
        metalness = prism.metalness,
        roughness = prism.roughness,
        rotation_speed = prism.rotation_speed,
        wireframe = prism.wireframe,
        hover_lift = num_param(&deck["hoverLift"], 14.0),
        rotate_x = num_param(&deck["rotateX"], 8.0),
        columns = num_param(&bento["columns"], 3.0),
        gap_px = num_param(&bento["gapPx"], 16.0),
        aura_intensity = num_param(&dial["auraIntensity"], 0.65),
        gain_display = signed_number(gain_db),
        gain_db = gain_db,
        gain_degrees = gain_db * 10.0,
    )
}

pub(crate) fn render_prism_stage(params: &Value, proxy_for: Option<&str>) -> String {
    let prism = PrismParams::from_json(params);
    let proxy = proxy_for.map(|id| format!(
        r#"<div class="prism-stage-proxy" id="kw-prism-stage-proxy" data-eu-3d-proxy="{}" data-3d-projected-rect="[0,0,0,0]" aria-hidden="true"></div>"#,
        escape_attr(id),
    )).unwrap_or_default();
    format!(
        r#"<div class="prism-viewport" id="kw-prism-stage" data-metalness="{}" data-roughness="{}" data-rotation-speed="{}" data-wireframe="{}">
    <canvas id="kw-prism-canvas" width="520" height="240" aria-label="单 Canvas 3D 棱镜舞台"></canvas>
    {proxy}
    <div class="prism-fallback" id="kw-prism-fallback" data-kaiwu-fallback="true" hidden>
      <svg viewBox="0 0 240 140" class="fallback-svg" role="img" aria-label="2D 矢量棱镜降级图">
        <polygon points="120,16 196,56 120,124 44,56" fill="var(--kw-accent)" fill-opacity="0.32" stroke="var(--kw-accent)" stroke-width="2" />
      </svg>
      <div class="fallback-meta">低 GPU / WebGL 失联 2D 矢量棱镜回退层</div>
    </div>
  </div>"#,
        prism.metalness, prism.roughness, prism.rotation_speed, prism.wireframe
    )
}
