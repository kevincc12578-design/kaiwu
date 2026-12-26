#include "preview/preview.hpp"
#include "preview/preview_embedded_assets.hpp"
#include "preview/preview_helpers.hpp"
#include "base/fs_util.hpp"

#include <algorithm>
#include <charconv>
#include <cmath>
#include <unordered_map>
#include <unordered_set>
#include <vector>

namespace kaiwu::preview {

using namespace detail;

namespace {

const Json* get_node_params(const Json& contract, std::string_view eu_id) {
    const Json* nodes = json_field(&contract, "nodes");
    if (!nodes || !nodes->is_array()) return nullptr;
    for (const auto& node : nodes->as_array()) {
        if (json_text(json_field(&node, "id")) == eu_id) {
            return json_field(json_field(&node, "componentRef"), "paramOverrides");
        }
    }
    return nullptr;
}

double num_param(const Json* value, double fallback) {
    if (!value) return fallback;
    double result = fallback;
    bool ok = false;
    if (value->is_number()) {
        result = value->double_or(fallback);
        ok = true;
    } else if (value->is_string()) {
        std::string trimmed = kaiwu::base::trim_ascii(value->as_string());
        if (trimmed.empty()) {
            result = 0.0;
            ok = true;
        } else {
            try {
                size_t idx = 0;
                double d = std::stod(trimmed, &idx);
                if (idx == trimmed.size()) {
                    result = d;
                    ok = true;
                }
            } catch (...) {
            }
        }
    } else if (value->is_bool()) {
        result = value->as_bool() ? 1.0 : 0.0;
        ok = true;
    }
    return (ok && std::isfinite(result)) ? result : fallback;
}

bool bool_param(const Json* value, bool fallback) {
    if (!value || value->is_null()) return fallback;
    if (value->is_bool()) return value->as_bool();
    if (value->is_number()) return value->double_or(0.0) != 0.0;
    if (value->is_string()) return !value->as_string().empty();
    return true;
}

std::string param_string(const Json* value) {
    if (!value) return "null";
    if (value->is_string()) return value->as_string();
    if (value->is_number()) return number_string(*value);
    return kaiwu::base::dump_json(*value);
}

std::string signed_number(double number) {
    if (number > 0.0) return "+" + format_f64_clean(number);
    return format_f64_clean(number);
}

bool is_webgl_node(const Json& node) {
    auto tier = json_text(json_field(json_field(&node, "spatial"), "tier"));
    return tier == "DOM_SYNCED_3D" || tier == "SCROLL_STAGE_3D";
}

struct PrismParams {
    double metalness = 0.65;
    double roughness = 0.25;
    double rotation_speed = 0.6;
    bool wireframe = false;

    static PrismParams from_json(const Json* params) {
        PrismParams p;
        p.metalness = num_param(json_field(params, "metalness"), 0.65);
        p.roughness = num_param(json_field(params, "roughness"), 0.25);
        p.rotation_speed = num_param(json_field(params, "rotationSpeed"), 0.6);
        p.wireframe = bool_param(json_field(params, "wireframe"), false);
        return p;
    }
};

std::string render_prism_stage(const Json* params, std::optional<std::string_view> proxy_for) {
    auto prism = PrismParams::from_json(params);
    std::string proxy;
    if (proxy_for.has_value()) {
        proxy = "<div class=\"prism-stage-proxy\" id=\"kw-prism-stage-proxy\" data-eu-3d-proxy=\""
            + escape_attr(*proxy_for)
            + "\" data-3d-projected-rect=\"[0,0,0,0]\" aria-hidden=\"true\"></div>";
    }
    return "<div class=\"prism-viewport\" id=\"kw-prism-stage\" data-metalness=\""
        + format_f64_clean(prism.metalness) + "\" data-roughness=\""
        + format_f64_clean(prism.roughness) + "\" data-rotation-speed=\""
        + format_f64_clean(prism.rotation_speed) + "\" data-wireframe=\""
        + (prism.wireframe ? "true" : "false") + "\">\n"
        "    <canvas id=\"kw-prism-canvas\" width=\"520\" height=\"240\" aria-label=\"单 Canvas 3D 棱镜舞台\"></canvas>\n"
        "    " + proxy + "\n"
        "    <div class=\"prism-fallback\" id=\"kw-prism-fallback\" data-kaiwu-fallback=\"true\" hidden>\n"
        "      <svg viewBox=\"0 0 240 140\" class=\"fallback-svg\" role=\"img\" aria-label=\"2D 矢量棱镜降级图\">\n"
        "        <polygon points=\"120,16 196,56 120,124 44,56\" fill=\"var(--kw-accent)\" fill-opacity=\"0.32\" stroke=\"var(--kw-accent)\" stroke-width=\"2\" />\n"
        "      </svg>\n"
        "      <div class=\"fallback-meta\">低 GPU / WebGL 失联 2D 矢量棱镜回退层</div>\n"
        "    </div>\n"
        "  </div>";
}

std::string render_spatial_showcase_body(const Json& contract) {
    const Json* hero = get_node_params(contract, "eu-sp-hero");
    auto prism = PrismParams::from_json(get_node_params(contract, "eu-sp-prism-stage"));
    const Json* deck = get_node_params(contract, "eu-sp-bookmark-deck");
    const Json* bento = get_node_params(contract, "eu-sp-bento-grid");
    const Json* dial = get_node_params(contract, "eu-sp-dial");
    double gain_db = num_param(json_field(dial, "gainDb"), 3.0);

    std::string out(assets::kSpatialShowcaseHtml());
    out = replace_all(out, "{title}", escape_text(json_text(json_field(&contract, "title"))));
    out = replace_all(out, "{parallax_depth}", format_f64_clean(num_param(json_field(hero, "parallaxDepth"), 24.0)));
    out = replace_all(out, "{metalness:.2}", format_f64_fixed(prism.metalness, 2));
    out = replace_all(out, "{roughness:.2}", format_f64_fixed(prism.roughness, 2));
    out = replace_all(out, "{rotation_speed:.1}", format_f64_fixed(prism.rotation_speed, 1));
    out = replace_all(out, "{metalness}", format_f64_clean(prism.metalness));
    out = replace_all(out, "{roughness}", format_f64_clean(prism.roughness));
    out = replace_all(out, "{rotation_speed}", format_f64_clean(prism.rotation_speed));
    out = replace_all(out, "{wireframe}", prism.wireframe ? "true" : "false");
    out = replace_all(out, "{hover_lift}", format_f64_clean(num_param(json_field(deck, "hoverLift"), 14.0)));
    out = replace_all(out, "{rotate_x}", format_f64_clean(num_param(json_field(deck, "rotateX"), 8.0)));
    out = replace_all(out, "{columns}", format_f64_clean(num_param(json_field(bento, "columns"), 3.0)));
    out = replace_all(out, "{gap_px}", format_f64_clean(num_param(json_field(bento, "gapPx"), 16.0)));
    out = replace_all(out, "{aura_intensity}", format_f64_clean(num_param(json_field(dial, "auraIntensity"), 0.65)));
    out = replace_all(out, "{gain_display}", signed_number(gain_db));
    out = replace_all(out, "{gain_db}", format_f64_clean(gain_db));
    out = replace_all(out, "{gain_degrees}", format_f64_clean(gain_db * 10.0));
    return out;
}

std::string render_pro_workbench_body(const Json& contract) {
    const Json* shell = get_node_params(contract, "eu-pro-shell");
    const Json* folder = get_node_params(contract, "eu-pro-folder-shelf");
    const Json* table = get_node_params(contract, "eu-pro-data-panel");
    const Json* metric = get_node_params(contract, "eu-pro-metric-throughput");
    const Json* command = get_node_params(contract, "eu-pro-cmd-palette");

    std::string_view density = json_text(json_field(table, "density"));
    if (density.empty()) density = "default";

    std::string out(assets::kProWorkbenchHtml());
    out = replace_all(out, "{title}", escape_text(json_text(json_field(&contract, "title"))));
    out = replace_all(out, "{revision}", escape_text(json_text(json_field(&contract, "revision"))));
    out = replace_all(out, "{rail_width}", format_f64_clean(num_param(json_field(shell, "railExpandedPx"), 220.0)));
    out = replace_all(out, "{proximity_gain}", format_f64_clean(num_param(json_field(shell, "proximityGain"), 0.24)));
    out = replace_all(out, "{flap_tilt}", format_f64_clean(num_param(json_field(folder, "flapTilt"), -20.0)));
    out = replace_all(out, "{sheet_lift}", format_f64_clean(num_param(json_field(folder, "sheetLift"), 20.0)));
    out = replace_all(out, "{density}", escape_attr(density));
    out = replace_all(out, "{blur_px}", format_f64_clean(num_param(json_field(command, "blurPx"), 10.0)));
    out = replace_all(out, "{compact_class}", bool_param(json_field(metric, "compact"), false) ? "is-compact" : "");
    return out;
}

std::unordered_map<std::string_view, std::vector<std::string_view>> build_child_index(
    std::string_view root,
    const std::vector<std::string_view>& ids,
    const std::unordered_map<std::string_view, const Json*>& nodes) {
    std::unordered_map<std::string_view, std::string_view> parents;
    for (auto id : ids) {
        if (id == root) continue;
        auto parent = json_text(json_field(nodes.at(id), "parentId"));
        if (!parent.empty() && parent != id && (parent == root || nodes.count(parent))) {
            parents.emplace(id, parent);
        }
    }

    std::unordered_map<std::string_view, std::vector<std::string_view>> children;
    std::unordered_set<std::string_view> listed;
    for (auto id : ids) {
        const Json* ch_arr = json_field(nodes.at(id), "childrenIds");
        if (!ch_arr || !ch_arr->is_array()) continue;
        for (const auto& item : ch_arr->as_array()) {
            if (!item.is_string()) continue;
            std::string_view child = item.as_string();
            if (child == root || child == id || !nodes.count(child)) continue;
            auto [pit, inserted] = parents.emplace(child, id);
            (void)inserted;
            if (pit->second == id && listed.insert(child).second) {
                children[id].push_back(child);
            }
        }
    }
    for (auto child : ids) {
        if (!listed.count(child)) {
            if (auto pit = parents.find(child); pit != parents.end()) {
                children[pit->second].push_back(child);
            }
        }
    }
    return children;
}

void render_tree(
    std::string& body,
    std::string_view start_id,
    const std::unordered_map<std::string_view, const Json*>& nodes,
    const std::unordered_map<std::string_view, std::vector<std::string_view>>& children,
    std::unordered_set<std::string_view>& seen,
    std::optional<std::string_view> canvas_node) {
    struct Item {
        bool is_close = false;
        std::string_view id_or_tag;
    };
    std::vector<Item> stack;
    stack.push_back(Item{false, start_id});
    while (!stack.empty()) {
        Item cur = stack.back();
        stack.pop_back();
        if (cur.is_close) {
            body += cur.id_or_tag;
            continue;
        }
        std::string_view id = cur.id_or_tag;
        if (!seen.insert(id).second) continue;

        const Json* node = nodes.at(id);
        body += "<article class=\"generic-node\" data-eu-id=\"";
        body += escape_attr(id);
        body += "\"><div class=\"generic-node-head\"><span class=\"badge-neutral\">";
        body += escape_text(json_text(json_field(node, "level")));
        body += "</span><strong>";
        body += escape_text(json_text(json_field(node, "name")));
        body += "</strong><code>";
        body += escape_text(id);
        body += "</code></div><div class=\"generic-node-meta\">role: ";
        body += escape_text(json_text(json_field(node, "role")));
        body += " · mutable: ";
        body += escape_text(json_text(json_field(node, "mutable")));
        body += "</div>";

        if (canvas_node.has_value() && *canvas_node == id) {
            body += render_prism_stage(json_field(json_field(node, "componentRef"), "paramOverrides"), id);
        }
        stack.push_back(Item{true, "</article>"});
        if (auto cit = children.find(id); cit != children.end()) {
            body += "<div class=\"generic-children\">";
            stack.push_back(Item{true, "</div>"});
            for (auto it = cit->second.rbegin(); it != cit->second.rend(); ++it) {
                stack.push_back(Item{false, *it});
            }
        }
    }
}

std::string render_generic_body(const Json& contract) {
    std::unordered_map<std::string_view, const Json*> nodes;
    std::vector<std::string_view> ids;
    if (const Json* arr = json_field(&contract, "nodes"); arr && arr->is_array()) {
        for (const auto& node : arr->as_array()) {
            auto id = json_text(json_field(&node, "id"));
            if (!id.empty() && !nodes.count(id)) {
                nodes.emplace(id, &node);
                ids.push_back(id);
            }
        }
    }

    std::string_view root = json_text(json_field(&contract, "rootId"));
    auto children = build_child_index(root, ids, nodes);

    std::string body = "<main class=\"generic-root\"";
    if (!root.empty()) {
        body += " data-eu-id=\"" + escape_attr(root) + "\"";
    }
    body += "><h1>" + escape_text(json_text(json_field(&contract, "title"))) + "</h1>";

    std::optional<std::string_view> canvas_node;
    for (auto id : ids) {
        if (is_webgl_node(*nodes.at(id))) {
            canvas_node = id;
            break;
        }
    }
    if (canvas_node.has_value() && *canvas_node == root) {
        body += render_prism_stage(json_field(json_field(nodes.at(root), "componentRef"), "paramOverrides"), root);
    }

    body += "<div class=\"generic-grid\">";
    std::unordered_set<std::string_view> seen;
    seen.insert(root);
    std::unordered_set<std::string_view> nested;
    for (const auto& [_, vec] : children) {
        for (auto c : vec) nested.insert(c);
    }

    std::vector<std::string_view> order;
    if (auto it = children.find(root); it != children.end()) {
        order.insert(order.end(), it->second.begin(), it->second.end());
    }
    for (auto id : ids) {
        if (!nested.count(id)) order.push_back(id);
    }
    for (auto id : ids) order.push_back(id);

    for (auto id : order) {
        if (!seen.count(id)) {
            render_tree(body, id, nodes, children, seen, canvas_node);
        }
    }
    body += "</div></main>";
    return body;
}

std::string render_component_showcase(const Json& manifest, const Json& params) {
    std::string_view slug = json_text(json_field(&manifest, "slug"));
    if (slug == "synced-prism-stage") {
        return render_prism_stage(&params, std::nullopt);
    }
    if (slug == "command-palette") {
        std::string blur_px = format_f64_clean(num_param(json_field(&params, "blurPx"), 10.0));
        bool show_shortcuts = bool_param(json_field(&params, "showShortcuts"), true);
        std::string_view shortcuts = show_shortcuts ? "" : "hidden";
        return "<div class=\"comp-showcase-frame comp-cmd-stage\" id=\"kw-comp-demo\" style=\"--kw-cmd-blur:" + blur_px + "px;\">\n"
            "        <div class=\"comp-cmd-shell\">\n"
            "          <div class=\"comp-cmd-input-row\">\n"
            "            <span class=\"comp-demo-badge\">⌘K</span>\n"
            "            <input type=\"text\" class=\"kw-input\" id=\"kw-comp-cmd-filter\" placeholder=\"输入命令过滤（如 门禁 / 导出 / 主题）…\" aria-label=\"命令面板实时过滤\" />\n"
            "          </div>\n"
            "          <div class=\"comp-cmd-items\" id=\"kw-comp-cmd-list\">\n"
            "            <button type=\"button\" class=\"comp-cmd-row\" data-cmd=\"门禁 证伪 verify\"><span>运行隔离实机门禁</span><kbd class=\"comp-kbd\" " + std::string(shortcuts) + ">⌘⇧V</kbd></button>\n"
            "            <button type=\"button\" class=\"comp-cmd-row\" data-cmd=\"主题 宣纸 炭墨 theme\"><span>切换宣纸 / 炭墨双模</span><kbd class=\"comp-kbd\" " + std::string(shortcuts) + ">⌘J</kbd></button>\n"
            "            <button type=\"button\" class=\"comp-cmd-row\" data-cmd=\"导出 单文件 html export\"><span>导出离线单文件 HTML</span><kbd class=\"comp-kbd\" " + std::string(shortcuts) + ">⌘E</kbd></button>\n"
            "          </div>\n"
            "        </div>\n"
            "      </div>";
    }
    if (slug == "data-metric-card") {
        std::string_view compact_class = bool_param(json_field(&params, "compact"), false) ? "is-compact" : "";
        return "<div class=\"comp-showcase-frame\" id=\"kw-comp-demo\">\n"
            "        <div class=\"comp-metric-grid\">\n"
            "          <article class=\"metric-card " + std::string(compact_class) + "\">\n"
            "            <div class=\"metric-head\"><span>契约吞吐率</span><span class=\"badge-pass\">+14.2%</span></div>\n"
            "            <div class=\"metric-value\">1,284 <small>ops/min</small></div>\n"
            "            <svg viewBox=\"0 0 180 42\" class=\"sparkline\" aria-hidden=\"true\">\n"
            "              <polyline fill=\"none\" stroke=\"var(--kw-accent)\" stroke-width=\"2\" points=\"4,34 32,28 60,30 92,18 124,22 152,10 176,8\" />\n"
            "            </svg>\n"
            "          </article>\n"
            "          <article class=\"metric-card " + std::string(compact_class) + "\">\n"
            "            <div class=\"metric-head\"><span>证伪 P95 耗时</span><span class=\"badge-neutral\">确定性</span></div>\n"
            "            <div class=\"metric-value\">412 <small>ms</small></div>\n"
            "            <svg viewBox=\"0 0 180 42\" class=\"sparkline\" aria-hidden=\"true\">\n"
            "              <polyline fill=\"none\" stroke=\"var(--kw-pass)\" stroke-width=\"2\" points=\"4,12 32,16 60,14 92,20 124,18 152,24 176,22\" />\n"
            "            </svg>\n"
            "          </article>\n"
            "        </div>\n"
            "      </div>";
    }
    if (slug == "filter-table-panel") {
        std::string_view density = json_text(json_field(&params, "density"));
        if (density.empty()) density = "default";
        return "<div class=\"comp-showcase-frame\" id=\"kw-comp-demo\" data-density=\"" + escape_attr(density) + "\">\n"
            "        <div class=\"panel-head\" style=\"margin-bottom:8px;\">\n"
            "          <strong style=\"font-size:13px;\">规则门禁台账</strong>\n"
            "          <input type=\"search\" id=\"kw-table-filter\" class=\"kw-input\" style=\"max-width:190px;\" placeholder=\"实时检索行…\" aria-label=\"过滤组件表格\" />\n"
            "        </div>\n"
            "        <div class=\"table-wrap\" style=\"margin-top:0;\">\n"
            "          <table class=\"kw-table\">\n"
            "            <thead><tr><th>规则</th><th>领域</th><th>裁决</th></tr></thead>\n"
            "            <tbody id=\"kw-table-body\">\n"
            "              <tr data-row-key=\"ui-01 响应式 溢出\"><td><code>UI-01</code></td><td>uiux</td><td><span class=\"tag-pass\">PASS</span></td></tr>\n"
            "              <tr data-row-key=\"s3d-03 投影 对齐\"><td><code>S3D-03</code></td><td>3d</td><td><span class=\"tag-accent\">≤ 2px</span></td></tr>\n"
            "              <tr data-row-key=\"kt-02 样式 泄漏\"><td><code>KT-02</code></td><td>kit</td><td><span class=\"tag-pass\">0 Leaks</span></td></tr>\n"
            "            </tbody>\n"
            "          </table>\n"
            "        </div>\n"
            "      </div>";
    }
    if (slug == "kinetic-micro-pack") {
        return "<div class=\"comp-showcase-frame comp-kinetic-stage\" id=\"kw-comp-demo\">\n"
            "        <div class=\"comp-kinetic-row\">\n"
            "          <button type=\"button\" class=\"kw-btn kw-btn-primary comp-mag-btn\" id=\"kw-mag-btn\">磁吸主按钮 · 按压回弹</button>\n"
            "          <button type=\"button\" class=\"kw-btn comp-toggle-btn\" id=\"kw-kinetic-toggle\" role=\"switch\" aria-checked=\"true\">弹性开关：开</button>\n"
            "        </div>\n"
            "        <div class=\"comp-kinetic-hint\">支持 Snappy / Heavy-Glass / Silk 三档弹簧预设与零抖动降级</div>\n"
            "      </div>";
    }
    if (slug == "halo-gain-dial") {
        double gain_db = num_param(json_field(&params, "gainDb"), 3.0);
        double aura_intensity = num_param(json_field(&params, "auraIntensity"), 0.65);
        std::string gain_degrees = format_f64_clean(gain_db * 10.0);
        std::string gain_display = signed_number(gain_db);
        return "<div class=\"comp-showcase-frame comp-dial-stage\" id=\"kw-comp-demo\" style=\"--kw-aura:" + format_f64_clean(aura_intensity) + ";\">\n"
            "        <div class=\"halo-dial\" id=\"kw-halo-dial\" role=\"slider\" tabindex=\"0\" aria-label=\"Halo 增益分贝\" aria-valuemin=\"-12\" aria-valuemax=\"12\" aria-valuenow=\"" + format_f64_clean(gain_db) + "\">\n"
            "          <div class=\"halo-knob\" id=\"kw-halo-knob\" style=\"transform:rotate(" + gain_degrees + "deg);\"></div>\n"
            "        </div>\n"
            "        <div class=\"comp-dial-readout\">\n"
            "          <strong id=\"kw-dial-val\">" + gain_display + " dB</strong>\n"
            "          <span>支持方向键 ±1 dB 调节与光晕强度联动</span>\n"
            "        </div>\n"
            "      </div>";
    }
    if (slug == "magnetic-folder-card") {
        std::string flap_tilt = format_f64_clean(num_param(json_field(&params, "flapTilt"), -20.0));
        std::string sheet_lift = format_f64_clean(num_param(json_field(&params, "sheetLift"), 20.0));
        return "<div class=\"comp-showcase-frame\" id=\"kw-comp-demo\">\n"
            "        <div class=\"panel-card folder-card\" id=\"kw-comp-folder\" style=\"--kw-flap-tilt:" + flap_tilt + "deg;--kw-sheet-lift:" + sheet_lift + "px;margin:0 auto;max-width:340px;\" tabindex=\"0\" role=\"button\" aria-pressed=\"false\">\n"
            "          <div class=\"folder-stage\">\n"
            "            <div class=\"folder-sheet\">契约快照 #05 · CSS 3D 磁吸插页</div>\n"
            "            <div class=\"folder-flap\">\n"
            "              <span>悬停或点击展开磁吸归档夹</span>\n"
            "              <small>倾角 " + flap_tilt + "° · 抬升 " + sheet_lift + "px</small>\n"
            "            </div>\n"
            "          </div>\n"
            "        </div>\n"
            "      </div>";
    }
    if (slug == "lifting-bookmark-deck") {
        std::string hover_lift = format_f64_clean(num_param(json_field(&params, "hoverLift"), 14.0));
        std::string rotate_x = format_f64_clean(num_param(json_field(&params, "rotateX"), 8.0));
        return "<div class=\"comp-showcase-frame\" id=\"kw-comp-demo\">\n"
            "        <div class=\"bookmark-deck\" id=\"kw-comp-deck\" style=\"--kw-hover-lift:" + hover_lift + "px;--kw-rotate-x:" + rotate_x + "deg;margin-bottom:0;\">\n"
            "          <article class=\"bookmark-card\" tabindex=\"0\"><strong>书签 · 01</strong><span>悬停浮升 " + hover_lift + "px</span></article>\n"
            "          <article class=\"bookmark-card\" tabindex=\"0\"><strong>书签 · 02</strong><span>透视倾角 " + rotate_x + "°</span></article>\n"
            "          <article class=\"bookmark-card\" tabindex=\"0\"><strong>书签 · 03</strong><span>键盘焦点可达</span></article>\n"
            "        </div>\n"
            "      </div>";
    }
    if (slug == "cylinder-3d-carousel") {
        double radius_px = num_param(json_field(&params, "radiusPx"), 220.0);
        double active_deg = num_param(json_field(&params, "activeIndex"), 0.0) * -90.0;
        double cyl_r = std::clamp(std::round(radius_px * 0.45), 70.0, 130.0);
        return "<div class=\"comp-showcase-frame comp-cyl-stage\" id=\"kw-comp-demo\" style=\"--kw-cyl-r:" + format_f64_clean(cyl_r) + "px;\">\n"
            "        <div class=\"comp-cyl-ring\" id=\"kw-cyl-ring\" style=\"transform:rotateY(" + format_f64_clean(active_deg) + "deg);\">\n"
            "          <div class=\"comp-cyl-face\" style=\"transform:rotateY(0deg) translateZ(var(--kw-cyl-r));\">幕 01 · 语义骨架</div>\n"
            "          <div class=\"comp-cyl-face\" style=\"transform:rotateY(90deg) translateZ(var(--kw-cyl-r));\">幕 02 · 物理弹簧</div>\n"
            "          <div class=\"comp-cyl-face\" style=\"transform:rotateY(180deg) translateZ(var(--kw-cyl-r));\">幕 03 · 实机证伪</div>\n"
            "          <div class=\"comp-cyl-face\" style=\"transform:rotateY(270deg) translateZ(var(--kw-cyl-r));\">幕 04 · 离线交付</div>\n"
            "        </div>\n"
            "        <div class=\"comp-cyl-controls\">\n"
            "          <button type=\"button\" class=\"kw-btn\" id=\"kw-cyl-prev\">上一面</button>\n"
            "          <button type=\"button\" class=\"kw-btn\" id=\"kw-cyl-next\">下一面</button>\n"
            "        </div>\n"
            "      </div>";
    }
    if (slug == "scroll-story-hero") {
        std::string pd = format_f64_clean(num_param(json_field(&params, "parallaxDepth"), 24.0));
        return "<div class=\"comp-showcase-frame comp-story-stage\" id=\"kw-comp-demo\" style=\"--kw-parallax:" + pd + "px;\">\n"
            "        <div class=\"sp-kicker\">SCROLL STORY HERO · DEPTH " + pd + "PX</div>\n"
            "        <h2 style=\"margin:6px 0;font-size:20px;\">单调滚动驱动 · 多幕叙事主视觉</h2>\n"
            "        <div class=\"sp-chapters\" style=\"margin-bottom:0;\">\n"
            "          <div class=\"sp-chapter-card\"><strong>第一幕</strong><p>0% → 45% 锚点推进</p></div>\n"
            "          <div class=\"sp-chapter-card\"><strong>第二幕</strong><p>45% → 100% 棱镜接管</p></div>\n"
            "        </div>\n"
            "      </div>";
    }
    if (slug == "bento-reveal-grid") {
        std::string cols = format_f64_clean(num_param(json_field(&params, "columns"), 3.0));
        std::string gap = format_f64_clean(num_param(json_field(&params, "gapPx"), 16.0));
        return "<div class=\"comp-showcase-frame\" id=\"kw-comp-demo\">\n"
            "        <div class=\"bento-grid\" id=\"kw-comp-bento\" style=\"--kw-bento-cols:" + cols + ";--kw-bento-gap:" + gap + "px;\">\n"
            "          <article class=\"bento-card\"><h3>模块 A</h3><p>响应式网格自适应</p></article>\n"
            "          <article class=\"bento-card\"><h3>模块 B</h3><p>Token 双向绑定</p></article>\n"
            "          <article class=\"bento-card\"><h3>模块 C</h3><p>零横向溢出保障</p></article>\n"
            "        </div>\n"
            "      </div>";
    }
    if (slug == "adaptive-workbench-shell") {
        double rail_px = num_param(json_field(&params, "railExpandedPx"), 220.0);
        double rail_width = std::clamp(std::round(rail_px * 0.7), 64.0, 180.0);
        return "<div class=\"comp-showcase-frame comp-mini-shell\" id=\"kw-comp-demo\" style=\"--kw-mini-rail:" + format_f64_clean(rail_width) + "px;\">\n"
            "        <aside class=\"comp-mini-rail\">\n"
            "          <strong>导轨</strong>\n"
            "          <button type=\"button\" class=\"rail-item is-active\">总览</button>\n"
            "          <button type=\"button\" class=\"rail-item\">契约</button>\n"
            "          <button type=\"button\" class=\"rail-item\">门禁</button>\n"
            "        </aside>\n"
            "        <div class=\"comp-mini-main\">\n"
            "          <strong>自适应工作台外壳</strong>\n"
            "          <span>导轨宽 " + format_f64_clean(rail_px) + "px · 锁定基线外壳 + 独立主舞台滚动</span>\n"
            "        </div>\n"
            "      </div>";
    }
    return "<div class=\"comp-tactile-demo\" id=\"kw-comp-demo\" tabindex=\"0\">\n"
        "        <div class=\"comp-demo-badge\">" + escape_text(json_text(json_field(&manifest, "category"))) + "</div>\n"
        "        <div class=\"comp-demo-title\">" + escape_text(json_text(json_field(&manifest, "defaultEuRole"))) + "</div>\n"
        "      </div>";
}

void render_control(std::string& html, const Json& control, std::string_view key, const Json* value) {
    std::string_view label = json_text(json_field(&control, "label"));
    if (label.empty()) label = key;
    std::string value_text = param_string(value);
    std::string esc_key = escape_attr(key);
    std::string esc_label_attr = escape_attr(label);

    html += "<label class=\"param-pill\" data-param-key=\"" + esc_key + "\"><span class=\"param-head\"><span>"
        + escape_text(label) + "</span><strong data-param-val=\"" + esc_key + "\">"
        + escape_text(value_text) + "</strong></span>";

    std::string_view ctype = json_text(json_field(&control, "type"));
    if (ctype == "range") {
        html += "<input type=\"range\" class=\"param-input\" data-kaiwu-param=\"" + esc_key
            + "\" min=\"" + format_f64_clean(num_param(json_field(&control, "min"), 0.0))
            + "\" max=\"" + format_f64_clean(num_param(json_field(&control, "max"), 100.0))
            + "\" step=\"" + format_f64_clean(num_param(json_field(&control, "step"), 1.0))
            + "\" value=\"" + escape_attr(value_text)
            + "\" aria-label=\"" + esc_label_attr + "\" />";
    } else if (ctype == "boolean") {
        std::string_view checked = bool_param(value, false) ? "checked" : "";
        html += "<input type=\"checkbox\" class=\"param-check\" data-kaiwu-param=\"" + esc_key
            + "\" " + std::string(checked) + " aria-label=\"" + esc_label_attr + "\" />";
    } else if (ctype == "select") {
        const Json* opts = json_field(&control, "options");
        if (opts && opts->is_array() && !opts->as_array().empty()) {
            html += "<select class=\"param-select\" data-kaiwu-param=\"" + esc_key
                + "\" aria-label=\"" + esc_label_attr + "\">";
            for (const auto& opt : opts->as_array()) {
                if (!opt.is_string()) continue;
                std::string_view os = opt.as_string();
                std::string_view sel = (value_text == os) ? "selected" : "";
                html += "<option value=\"" + escape_attr(os) + "\" " + std::string(sel) + ">"
                    + escape_text(os) + "</option>";
            }
            html += "</select>";
        }
    }
    html += "</label>\n";
}

std::string wrap_preview_document(
    std::string_view title,
    std::string_view mode,
    std::string_view tokens,
    std::string_view patch,
    std::string_view body,
    std::string_view revision,
    std::string_view control_origin) {
    std::string bridge = build_sandbox_bridge_script(revision, control_origin, BridgeMode::Full);
    std::string_view preview_css = assets::kPreviewCss();
    std::string out;
    out.reserve(tokens.size() + preview_css.size() + patch.size() + body.size() + bridge.size() + 512);
    out += "<!doctype html>\n<html lang=\"zh-CN\" data-theme=\"";
    out += mode;
    out += "\">\n<head>\n<meta charset=\"UTF-8\" />\n"
           "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0\" />\n"
           "<link rel=\"icon\" type=\"image/svg+xml\" href=\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ccircle cx='16' cy='16' r='10' fill='%23C84B31'/%3E%3C/svg%3E\" />\n"
           "<title>";
    out += escape_text(title);
    out += "</title>\n<style>\n";
    out += style_text(tokens);
    out += "\n";
    out += preview_css;
    out += "</style>\n";
    out += patch;
    out += "</head>\n<body>\n";
    out += body;
    out += "\n";
    out += bridge;
    out += "\n</body>\n</html>";
    return out;
}

} // namespace

std::string render_component_preview_html(
    const Json& component_manifest,
    const Json& recipe,
    std::string_view control_origin,
    std::string_view mode,
    const kaiwu::base::JsonObject* param_overrides) {
    std::string revision = "comp-" + std::string(json_text(json_field(&component_manifest, "version")));
    return render_component_preview_html_with_revision(
        component_manifest,
        recipe,
        control_origin,
        mode,
        param_overrides,
        revision);
}

std::string render_component_preview_html_with_revision(
    const Json& component_manifest,
    const Json& recipe,
    std::string_view control_origin,
    std::string_view mode,
    const kaiwu::base::JsonObject* param_overrides,
    std::string_view revision) {
    kaiwu::base::JsonObject params_obj;
    std::string controls;
    if (const Json* ctrls = json_field(&component_manifest, "controls"); ctrls && ctrls->is_array()) {
        for (const auto& control : ctrls->as_array()) {
            std::string_view key = json_text(json_field(&control, "key"));
            const Json* value = nullptr;
            if (param_overrides) {
                if (const Json* ov = param_overrides->get(key); ov && !ov->is_null()) {
                    value = ov;
                }
            }
            if (!value) {
                value = json_field(&control, "defaultValue");
            }
            render_control(controls, control, key, value);
            params_obj.insert_or_assign(std::string(key), value ? *value : Json::null());
        }
    }

    Json params_val(std::move(params_obj));
    std::string_view name = json_text(json_field(&component_manifest, "name"));
    std::string eu_id = escape_attr("eu-comp-" + std::string(json_text(json_field(&component_manifest, "slug"))));
    const Json* degradation = json_field(&component_manifest, "degradation");

    std::string body = "\n<main class=\"comp-stage-root\" data-eu-id=\"" + eu_id
        + "\" data-component-id=\"" + escape_attr(json_text(json_field(&component_manifest, "id"))) + "\">\n"
        "  <header class=\"comp-stage-head\">\n"
        "    <div class=\"sp-kicker\">" + escape_text(json_text(json_field(&component_manifest, "id")))
        + " · " + escape_text(json_text(json_field(&component_manifest, "spatialTier"))) + "</div>\n"
        "    <h1>" + escape_text(name) + "</h1>\n"
        "    <p>" + escape_text(json_text(json_field(&component_manifest, "description"))) + "</p>\n"
        "  </header>\n"
        "  <section class=\"comp-live-box\" id=\"kw-comp-live\" data-eu-id=\"" + eu_id + "-surface\">\n"
        "    " + render_component_showcase(component_manifest, params_val) + "\n"
        "    <div class=\"param-grid\" id=\"kw-comp-params\">" + controls + "</div>\n"
        "  </section>\n"
        "  <section class=\"comp-degrade-grid\">\n"
        "    <div class=\"panel-card\"><strong>Reduced Motion 降级策略</strong><p>"
        + escape_text(json_text(json_field(degradation, "reducedMotion"))) + "</p></div>\n"
        "    <div class=\"panel-card\"><strong>Low GPU 降级策略</strong><p>"
        + escape_text(json_text(json_field(degradation, "lowGpu"))) + "</p></div>\n"
        "  </section>\n"
        "</main>";

    std::string css = build_recipe_css(recipe, mode);
    return wrap_preview_document(
        std::string(name) + " · 开物活体组件预览",
        selected_mode(recipe, mode),
        css,
        "",
        body,
        revision,
        control_origin);
}

std::string render_contract_preview_html(
    const Json& contract,
    const Json& recipe,
    std::string_view control_origin,
    std::string_view mode,
    std::optional<std::string_view> scoped_patch_css) {
    std::string_view project_id = json_text(json_field(&contract, "projectId"));
    std::string body;
    if (project_id == "kaiwu-pro-workbench") {
        body = render_pro_workbench_body(contract);
    } else if (project_id == "kaiwu-spatial-showcase") {
        body = render_spatial_showcase_body(contract);
    } else {
        body = render_generic_body(contract);
    }

    std::string css = build_token_css(contract, mode) + "\n" + build_recipe_css(recipe, mode);
    std::string patch = patch_style(scoped_patch_css);
    return wrap_preview_document(
        std::string(json_text(json_field(&contract, "title"))) + " · 开物隔离预览",
        selected_mode(recipe, mode),
        css,
        patch,
        body,
        json_text(json_field(&contract, "revision")),
        control_origin);
}

} // namespace kaiwu::preview
