use std::collections::{HashMap, HashSet};
use std::fmt::Write as _;

use serde_json::{Map, Value};

use crate::spatial_renderer::{is_webgl_node, render_prism_stage, render_spatial_showcase_body};
use crate::{
    BridgeMode, build_recipe_css, build_sandbox_bridge_script, build_token_css, escape_attr,
    escape_text, number_string, patch_style, selected_mode, style_text, text,
};

const PREVIEW_CSS: &str = include_str!("preview.css");

pub fn render_component_preview_html(
    component_manifest: &Value,
    recipe: &Value,
    control_origin: &str,
    mode: &str,
    param_overrides: Option<&Map<String, Value>>,
) -> String {
    let revision = format!("comp-{}", text(&component_manifest["version"]));
    render_component_preview_html_with_revision(
        component_manifest,
        recipe,
        control_origin,
        mode,
        param_overrides,
        &revision,
    )
}

pub fn render_component_preview_html_with_revision(
    component_manifest: &Value,
    recipe: &Value,
    control_origin: &str,
    mode: &str,
    param_overrides: Option<&Map<String, Value>>,
    revision: &str,
) -> String {
    let manifest = component_manifest;
    let mut params = Map::new();
    let mut controls = String::new();
    for control in manifest["controls"].as_array().into_iter().flatten() {
        let key = text(&control["key"]);
        let value = param_overrides
            .and_then(|params| params.get(key))
            .filter(|v| !v.is_null())
            .unwrap_or(&control["defaultValue"]);
        render_control(&mut controls, control, key, value);
        params.insert(key.to_owned(), value.clone());
    }

    let name = text(&manifest["name"]);
    let eu_id = escape_attr(&format!("eu-comp-{}", text(&manifest["slug"])));
    let body = format!(
        r#"
<main class="comp-stage-root" data-eu-id="{eu_id}" data-component-id="{component_id}">
  <header class="comp-stage-head">
    <div class="sp-kicker">{id_label} · {tier}</div>
    <h1>{name}</h1>
    <p>{description}</p>
  </header>
  <section class="comp-live-box" id="kw-comp-live" data-eu-id="{eu_id}-surface">
    {showcase}
    <div class="param-grid" id="kw-comp-params">{controls}</div>
  </section>
  <section class="comp-degrade-grid">
    <div class="panel-card"><strong>Reduced Motion 降级策略</strong><p>{reduced_motion}</p></div>
    <div class="panel-card"><strong>Low GPU 降级策略</strong><p>{low_gpu}</p></div>
  </section>
</main>"#,
        component_id = escape_attr(text(&manifest["id"])),
        id_label = escape_text(text(&manifest["id"])),
        tier = escape_text(text(&manifest["spatialTier"])),
        name = escape_text(name),
        description = escape_text(text(&manifest["description"])),
        showcase = render_component_showcase(manifest, &Value::Object(params)),
        reduced_motion = escape_text(text(&manifest["degradation"]["reducedMotion"])),
        low_gpu = escape_text(text(&manifest["degradation"]["lowGpu"])),
    );
    let css = build_recipe_css(recipe, mode);
    wrap_preview_document(
        &format!("{name} · 开物活体组件预览"),
        selected_mode(recipe, mode),
        &css,
        "",
        &body,
        revision,
        control_origin,
    )
}

fn render_control(html: &mut String, control: &Value, key: &str, value: &Value) {
    let label = control["label"]
        .as_str()
        .filter(|label| !label.is_empty())
        .unwrap_or(key);
    let value_text = param_string(value);
    let key = escape_attr(key);
    let label_attr = escape_attr(label);
    write!(html, r#"<label class="param-pill" data-param-key="{key}"><span class="param-head"><span>{}</span><strong data-param-val="{key}">{}</strong></span>"#,
        escape_text(label), escape_text(&value_text)).unwrap();
    match text(&control["type"]) {
        "range" => write!(html, r#"<input type="range" class="param-input" data-kaiwu-param="{key}" min="{}" max="{}" step="{}" value="{}" aria-label="{label_attr}" />"#,
            num_param(&control["min"], 0.0), num_param(&control["max"], 100.0),
            num_param(&control["step"], 1.0), escape_attr(&value_text)).unwrap(),
        "boolean" => {
            let checked = if bool_param(value, false) { "checked" } else { "" };
            write!(html, r#"<input type="checkbox" class="param-check" data-kaiwu-param="{key}" {checked} aria-label="{label_attr}" />"#).unwrap();
        }
        "select" => {
            if let Some(options) = control["options"].as_array().filter(|options| !options.is_empty()) {
                write!(html, r#"<select class="param-select" data-kaiwu-param="{key}" aria-label="{label_attr}">"#).unwrap();
                for option in options.iter().filter_map(Value::as_str) {
                    let selected = if value_text == option { "selected" } else { "" };
                    write!(html, r#"<option value="{}" {selected}>{}</option>"#,
                        escape_attr(option), escape_text(option)).unwrap();
                }
                html.push_str("</select>");
            }
        }
        _ => {}
    }
    html.push_str("</label>\n");
}

pub fn render_contract_preview_html(
    contract: &Value,
    recipe: &Value,
    control_origin: &str,
    mode: &str,
    scoped_patch_css: Option<&str>,
) -> String {
    let body = match text(&contract["projectId"]) {
        "kaiwu-pro-workbench" => render_pro_workbench_body(contract),
        "kaiwu-spatial-showcase" => render_spatial_showcase_body(contract),
        _ => render_generic_body(contract),
    };
    let css = format!(
        "{}\n{}",
        build_token_css(contract, mode),
        build_recipe_css(recipe, mode)
    );
    wrap_preview_document(
        &format!("{} · 开物隔离预览", text(&contract["title"])),
        selected_mode(recipe, mode),
        &css,
        &patch_style(scoped_patch_css),
        &body,
        text(&contract["revision"]),
        control_origin,
    )
}

fn wrap_preview_document(
    title: &str,
    mode: &str,
    tokens: &str,
    patch: &str,
    body: &str,
    revision: &str,
    control_origin: &str,
) -> String {
    let bridge = build_sandbox_bridge_script(revision, control_origin, BridgeMode::Full);
    format!(
        r#"<!doctype html>
<html lang="zh-CN" data-theme="{mode}">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ccircle cx='16' cy='16' r='10' fill='%23C84B31'/%3E%3C/svg%3E" />
<title>{title}</title>
<style>
{tokens}
{PREVIEW_CSS}</style>
{patch}</head>
<body>
{body}
{bridge}
</body>
</html>"#,
        title = escape_text(title),
        tokens = style_text(tokens)
    )
}

pub(crate) fn get_node_params<'a>(contract: &'a Value, eu_id: &str) -> &'a Value {
    contract["nodes"]
        .as_array()
        .into_iter()
        .flatten()
        .find(|node| node["id"] == eu_id)
        .map(|node| &node["componentRef"]["paramOverrides"])
        .unwrap_or(&Value::Null)
}

pub(crate) fn num_param(value: &Value, fallback: f64) -> f64 {
    let converted = match value {
        Value::Number(number) => number.as_f64(),
        Value::String(string) if string.trim().is_empty() => Some(0.0),
        Value::String(string) => string.trim().parse().ok(),
        Value::Bool(boolean) => Some(f64::from(*boolean)),
        _ => None,
    };
    converted
        .filter(|value| value.is_finite())
        .unwrap_or(fallback)
}

pub(crate) fn bool_param(value: &Value, fallback: bool) -> bool {
    match value {
        Value::Bool(boolean) => *boolean,
        Value::Number(number) => number.as_f64().is_some_and(|value| value != 0.0),
        Value::String(string) => !string.is_empty(),
        Value::Null => fallback,
        _ => true,
    }
}

fn param_string(value: &Value) -> String {
    match value {
        Value::String(string) => string.clone(),
        Value::Number(number) => number_string(number),
        _ => value.to_string(),
    }
}

pub(crate) fn signed_number(number: f64) -> String {
    if number > 0.0 {
        format!("+{number}")
    } else {
        number.to_string()
    }
}

fn render_pro_workbench_body(contract: &Value) -> String {
    let shell = get_node_params(contract, "eu-pro-shell");
    let folder = get_node_params(contract, "eu-pro-folder-shelf");
    let table = get_node_params(contract, "eu-pro-data-panel");
    let metric = get_node_params(contract, "eu-pro-metric-throughput");
    let command = get_node_params(contract, "eu-pro-cmd-palette");
    format!(
        include_str!("pro_workbench.html"),
        title = escape_text(text(&contract["title"])),
        revision = escape_text(text(&contract["revision"])),
        rail_width = num_param(&shell["railExpandedPx"], 220.0),
        proximity_gain = num_param(&shell["proximityGain"], 0.24),
        flap_tilt = num_param(&folder["flapTilt"], -20.0),
        sheet_lift = num_param(&folder["sheetLift"], 20.0),
        density = escape_attr(table["density"].as_str().unwrap_or("default")),
        blur_px = num_param(&command["blurPx"], 10.0),
        compact_class = if bool_param(&metric["compact"], false) {
            "is-compact"
        } else {
            ""
        },
    )
}

fn render_generic_body(contract: &Value) -> String {
    let mut nodes = HashMap::new();
    let mut ids = Vec::new();
    for node in contract["nodes"].as_array().into_iter().flatten() {
        let id = text(&node["id"]);
        if !id.is_empty() && !nodes.contains_key(id) {
            nodes.insert(id, node);
            ids.push(id);
        }
    }
    let root = text(&contract["rootId"]);
    let children = child_index(root, &ids, &nodes);
    let mut body = String::from("<main class=\"generic-root\"");
    if !root.is_empty() {
        write!(body, " data-eu-id=\"{}\"", escape_attr(root)).unwrap();
    }
    write!(body, "><h1>{}</h1>", escape_text(text(&contract["title"]))).unwrap();

    let canvas_node = ids.iter().copied().find(|id| is_webgl_node(nodes[id]));
    if canvas_node == Some(root) {
        body.push_str(&render_prism_stage(
            &nodes[root]["componentRef"]["paramOverrides"],
            Some(root),
        ));
    }
    body.push_str("<div class=\"generic-grid\">");
    let mut seen = HashSet::from([root]);
    let nested: HashSet<_> = children.values().flatten().copied().collect();
    let forest = children
        .get(root)
        .into_iter()
        .flatten()
        .copied()
        .chain(ids.iter().copied().filter(|id| !nested.contains(id)));
    // A malformed cycle can have no root. Render it after the rooted trees.
    for id in forest.chain(ids.iter().copied()) {
        if !seen.contains(id) {
            render_tree(&mut body, id, &nodes, &children, &mut seen, canvas_node);
        }
    }
    body.push_str("</div></main>");
    body
}

fn child_index<'a>(
    root: &'a str,
    ids: &[&'a str],
    nodes: &HashMap<&'a str, &'a Value>,
) -> HashMap<&'a str, Vec<&'a str>> {
    let mut parents = HashMap::new();
    for &id in ids.iter().filter(|&&id| id != root) {
        let parent = text(&nodes[id]["parentId"]);
        if !parent.is_empty() && parent != id && (parent == root || nodes.contains_key(parent)) {
            parents.insert(id, parent);
        }
    }
    let mut children: HashMap<&str, Vec<&str>> = HashMap::new();
    let mut listed = HashSet::new();
    for &id in ids {
        for child in nodes[id]["childrenIds"]
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(Value::as_str)
        {
            if child == root || child == id || !nodes.contains_key(child) {
                continue;
            }
            if *parents.entry(child).or_insert(id) == id && listed.insert(child) {
                children.entry(id).or_default().push(child);
            }
        }
    }
    for &child in ids {
        if !listed.contains(child) {
            if let Some(&parent) = parents.get(child) {
                children.entry(parent).or_default().push(child);
            }
        }
    }
    children
}

fn render_tree<'a>(
    body: &mut String,
    id: &'a str,
    nodes: &HashMap<&'a str, &'a Value>,
    children: &HashMap<&'a str, Vec<&'a str>>,
    seen: &mut HashSet<&'a str>,
    canvas_node: Option<&'a str>,
) {
    enum Item<'a> {
        Node(&'a str),
        Close(&'static str),
    }
    let mut stack = vec![Item::Node(id)];
    while let Some(item) = stack.pop() {
        let id = match item {
            Item::Node(id) if seen.insert(id) => id,
            Item::Node(_) => continue,
            Item::Close(tag) => {
                body.push_str(tag);
                continue;
            }
        };
        let node = nodes[id];
        write!(body, r#"<article class="generic-node" data-eu-id="{}"><div class="generic-node-head"><span class="badge-neutral">{}</span><strong>{}</strong><code>{}</code></div><div class="generic-node-meta">role: {} · mutable: {}</div>"#,
            escape_attr(id), escape_text(text(&node["level"])), escape_text(text(&node["name"])),
            escape_text(id), escape_text(text(&node["role"])), escape_text(text(&node["mutable"]))).unwrap();
        if canvas_node == Some(id) {
            body.push_str(&render_prism_stage(
                &node["componentRef"]["paramOverrides"],
                Some(id),
            ));
        }
        stack.push(Item::Close("</article>"));
        if let Some(children) = children.get(id) {
            body.push_str("<div class=\"generic-children\">");
            stack.push(Item::Close("</div>"));
            stack.extend(children.iter().rev().map(|child| Item::Node(child)));
        }
    }
}

fn render_component_showcase(manifest: &Value, params: &Value) -> String {
    match text(&manifest["slug"]) {
        "synced-prism-stage" => render_prism_stage(params, None),
        "command-palette" => {
            let blur_px = num_param(&params["blurPx"], 10.0);
            let show_shortcuts = bool_param(&params["showShortcuts"], true);
            let shortcuts = if show_shortcuts { "" } else { "hidden" };
            format!(r#"<div class="comp-showcase-frame comp-cmd-stage" id="kw-comp-demo" style="--kw-cmd-blur:{blur_px}px;">
        <div class="comp-cmd-shell">
          <div class="comp-cmd-input-row">
            <span class="comp-demo-badge">⌘K</span>
            <input type="text" class="kw-input" id="kw-comp-cmd-filter" placeholder="输入命令过滤（如 门禁 / 导出 / 主题）…" aria-label="命令面板实时过滤" />
          </div>
          <div class="comp-cmd-items" id="kw-comp-cmd-list">
            <button type="button" class="comp-cmd-row" data-cmd="门禁 证伪 verify"><span>运行隔离实机门禁</span><kbd class="comp-kbd" {shortcuts}>⌘⇧V</kbd></button>
            <button type="button" class="comp-cmd-row" data-cmd="主题 宣纸 炭墨 theme"><span>切换宣纸 / 炭墨双模</span><kbd class="comp-kbd" {shortcuts}>⌘J</kbd></button>
            <button type="button" class="comp-cmd-row" data-cmd="导出 单文件 html export"><span>导出离线单文件 HTML</span><kbd class="comp-kbd" {shortcuts}>⌘E</kbd></button>
          </div>
        </div>
      </div>"#)
        }
        "data-metric-card" => {
            let compact = bool_param(&params["compact"], false);
            let compact_class = if compact { "is-compact" } else { "" };
            format!(r#"<div class="comp-showcase-frame" id="kw-comp-demo">
        <div class="comp-metric-grid">
          <article class="metric-card {compact_class}">
            <div class="metric-head"><span>契约吞吐率</span><span class="badge-pass">+14.2%</span></div>
            <div class="metric-value">1,284 <small>ops/min</small></div>
            <svg viewBox="0 0 180 42" class="sparkline" aria-hidden="true">
              <polyline fill="none" stroke="var(--kw-accent)" stroke-width="2" points="4,34 32,28 60,30 92,18 124,22 152,10 176,8" />
            </svg>
          </article>
          <article class="metric-card {compact_class}">
            <div class="metric-head"><span>证伪 P95 耗时</span><span class="badge-neutral">确定性</span></div>
            <div class="metric-value">412 <small>ms</small></div>
            <svg viewBox="0 0 180 42" class="sparkline" aria-hidden="true">
              <polyline fill="none" stroke="var(--kw-pass)" stroke-width="2" points="4,12 32,16 60,14 92,20 124,18 152,24 176,22" />
            </svg>
          </article>
        </div>
      </div>"#)
        }
        "filter-table-panel" => {
            let density = escape_attr(params["density"].as_str().unwrap_or("default"));
            format!(r#"<div class="comp-showcase-frame" id="kw-comp-demo" data-density="{density}">
        <div class="panel-head" style="margin-bottom:8px;">
          <strong style="font-size:13px;">规则门禁台账</strong>
          <input type="search" id="kw-table-filter" class="kw-input" style="max-width:190px;" placeholder="实时检索行…" aria-label="过滤组件表格" />
        </div>
        <div class="table-wrap" style="margin-top:0;">
          <table class="kw-table">
            <thead><tr><th>规则</th><th>领域</th><th>裁决</th></tr></thead>
            <tbody id="kw-table-body">
              <tr data-row-key="ui-01 响应式 溢出"><td><code>UI-01</code></td><td>uiux</td><td><span class="tag-pass">PASS</span></td></tr>
              <tr data-row-key="s3d-03 投影 对齐"><td><code>S3D-03</code></td><td>3d</td><td><span class="tag-accent">≤ 2px</span></td></tr>
              <tr data-row-key="kt-02 样式 泄漏"><td><code>KT-02</code></td><td>kit</td><td><span class="tag-pass">0 Leaks</span></td></tr>
            </tbody>
          </table>
        </div>
      </div>"#)
        }
        "kinetic-micro-pack" => {
            r#"<div class="comp-showcase-frame comp-kinetic-stage" id="kw-comp-demo">
        <div class="comp-kinetic-row">
          <button type="button" class="kw-btn kw-btn-primary comp-mag-btn" id="kw-mag-btn">磁吸主按钮 · 按压回弹</button>
          <button type="button" class="kw-btn comp-toggle-btn" id="kw-kinetic-toggle" role="switch" aria-checked="true">弹性开关：开</button>
        </div>
        <div class="comp-kinetic-hint">支持 Snappy / Heavy-Glass / Silk 三档弹簧预设与零抖动降级</div>
      </div>"#.into()
        }
        "halo-gain-dial" => {
            let gain_db = num_param(&params["gainDb"], 3.0);
            let aura_intensity = num_param(&params["auraIntensity"], 0.65);
            let gain_degrees = gain_db * 10.0;
            let gain_display = signed_number(gain_db);
            format!(r#"<div class="comp-showcase-frame comp-dial-stage" id="kw-comp-demo" style="--kw-aura:{aura_intensity};">
        <div class="halo-dial" id="kw-halo-dial" role="slider" tabindex="0" aria-label="Halo 增益分贝" aria-valuemin="-12" aria-valuemax="12" aria-valuenow="{gain_db}">
          <div class="halo-knob" id="kw-halo-knob" style="transform:rotate({gain_degrees}deg);"></div>
        </div>
        <div class="comp-dial-readout">
          <strong id="kw-dial-val">{gain_display} dB</strong>
          <span>支持方向键 ±1 dB 调节与光晕强度联动</span>
        </div>
      </div>"#)
        }
        "magnetic-folder-card" => {
            let flap_tilt = num_param(&params["flapTilt"], -20.0);
            let sheet_lift = num_param(&params["sheetLift"], 20.0);
            format!(r#"<div class="comp-showcase-frame" id="kw-comp-demo">
        <div class="panel-card folder-card" id="kw-comp-folder" style="--kw-flap-tilt:{flap_tilt}deg;--kw-sheet-lift:{sheet_lift}px;margin:0 auto;max-width:340px;" tabindex="0" role="button" aria-pressed="false">
          <div class="folder-stage">
            <div class="folder-sheet">契约快照 #05 · CSS 3D 磁吸插页</div>
            <div class="folder-flap">
              <span>悬停或点击展开磁吸归档夹</span>
              <small>倾角 {flap_tilt}° · 抬升 {sheet_lift}px</small>
            </div>
          </div>
        </div>
      </div>"#)
        }
        "lifting-bookmark-deck" => {
            let hover_lift = num_param(&params["hoverLift"], 14.0);
            let rotate_x = num_param(&params["rotateX"], 8.0);
            format!(r#"<div class="comp-showcase-frame" id="kw-comp-demo">
        <div class="bookmark-deck" id="kw-comp-deck" style="--kw-hover-lift:{hover_lift}px;--kw-rotate-x:{rotate_x}deg;margin-bottom:0;">
          <article class="bookmark-card" tabindex="0"><strong>书签 · 01</strong><span>悬停浮升 {hover_lift}px</span></article>
          <article class="bookmark-card" tabindex="0"><strong>书签 · 02</strong><span>透视倾角 {rotate_x}°</span></article>
          <article class="bookmark-card" tabindex="0"><strong>书签 · 03</strong><span>键盘焦点可达</span></article>
        </div>
      </div>"#)
        }
        "cylinder-3d-carousel" => {
            let radius_px = num_param(&params["radiusPx"], 220.0);
            let active_deg = num_param(&params["activeIndex"], 0.0) * -90.0;
            let cylinder_radius = (radius_px * 0.45).round().clamp(70.0, 130.0);
            format!(r#"<div class="comp-showcase-frame comp-cyl-stage" id="kw-comp-demo" style="--kw-cyl-r:{cylinder_radius}px;">
        <div class="comp-cyl-ring" id="kw-cyl-ring" style="transform:rotateY({active_deg}deg);">
          <div class="comp-cyl-face" style="transform:rotateY(0deg) translateZ(var(--kw-cyl-r));">幕 01 · 语义骨架</div>
          <div class="comp-cyl-face" style="transform:rotateY(90deg) translateZ(var(--kw-cyl-r));">幕 02 · 物理弹簧</div>
          <div class="comp-cyl-face" style="transform:rotateY(180deg) translateZ(var(--kw-cyl-r));">幕 03 · 实机证伪</div>
          <div class="comp-cyl-face" style="transform:rotateY(270deg) translateZ(var(--kw-cyl-r));">幕 04 · 离线交付</div>
        </div>
        <div class="comp-cyl-controls">
          <button type="button" class="kw-btn" id="kw-cyl-prev">上一面</button>
          <button type="button" class="kw-btn" id="kw-cyl-next">下一面</button>
        </div>
      </div>"#)
        }
        "scroll-story-hero" => {
            let parallax_depth = num_param(&params["parallaxDepth"], 24.0);
            format!(r#"<div class="comp-showcase-frame comp-story-stage" id="kw-comp-demo" style="--kw-parallax:{parallax_depth}px;">
        <div class="sp-kicker">SCROLL STORY HERO · DEPTH {parallax_depth}PX</div>
        <h2 style="margin:6px 0;font-size:20px;">单调滚动驱动 · 多幕叙事主视觉</h2>
        <div class="sp-chapters" style="margin-bottom:0;">
          <div class="sp-chapter-card"><strong>第一幕</strong><p>0% → 45% 锚点推进</p></div>
          <div class="sp-chapter-card"><strong>第二幕</strong><p>45% → 100% 棱镜接管</p></div>
        </div>
      </div>"#)
        }
        "bento-reveal-grid" => {
            let columns = num_param(&params["columns"], 3.0);
            let gap_px = num_param(&params["gapPx"], 16.0);
            format!(r#"<div class="comp-showcase-frame" id="kw-comp-demo">
        <div class="bento-grid" id="kw-comp-bento" style="--kw-bento-cols:{columns};--kw-bento-gap:{gap_px}px;">
          <article class="bento-card"><h3>模块 A</h3><p>响应式网格自适应</p></article>
          <article class="bento-card"><h3>模块 B</h3><p>Token 双向绑定</p></article>
          <article class="bento-card"><h3>模块 C</h3><p>零横向溢出保障</p></article>
        </div>
      </div>"#)
        }
        "adaptive-workbench-shell" => {
            let rail_px = num_param(&params["railExpandedPx"], 220.0);
            let rail_width = (rail_px * 0.7).round().clamp(64.0, 180.0);
            format!(r#"<div class="comp-showcase-frame comp-mini-shell" id="kw-comp-demo" style="--kw-mini-rail:{rail_width}px;">
        <aside class="comp-mini-rail">
          <strong>导轨</strong>
          <button type="button" class="rail-item is-active">总览</button>
          <button type="button" class="rail-item">契约</button>
          <button type="button" class="rail-item">门禁</button>
        </aside>
        <div class="comp-mini-main">
          <strong>自适应工作台外壳</strong>
          <span>导轨宽 {rail_px}px · 锁定基线外壳 + 独立主舞台滚动</span>
        </div>
      </div>"#)
        }
        _ => format!(r#"<div class="comp-tactile-demo" id="kw-comp-demo" tabindex="0">
        <div class="comp-demo-badge">{}</div>
        <div class="comp-demo-title">{}</div>
      </div>"#, escape_text(text(&manifest["category"])), escape_text(text(&manifest["defaultEuRole"]))),
    }
}
