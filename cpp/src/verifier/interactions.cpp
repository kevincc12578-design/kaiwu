#include "verifier/interactions.hpp"
#include "verifier/error.hpp"

#include "base/json.hpp"
#include "contracts/epistemic.hpp"

#include <algorithm>
#include <array>
#include <charconv>
#include <chrono>
#include <cmath>
#include <optional>
#include <set>
#include <string>
#include <string_view>
#include <vector>

namespace kaiwu::verifier::interactions {
namespace {

using kaiwu::base::Json;
using kaiwu::contracts::AssertionValue;
using kaiwu::contracts::CausalEdge;
using kaiwu::contracts::CausalEdgeType;
using kaiwu::contracts::EUContractGraph;
using kaiwu::contracts::InteractionReplayResult;
using kaiwu::contracts::ParamValue;
using kaiwu::contracts::ReplayAction;
using kaiwu::contracts::ReplayPlanStep;

constexpr std::string_view kControls =
    R"(button,a[href],input,select,textarea,[role="button"],[role="tab"],[role="switch"],[tabindex])";
constexpr std::string_view kEditable =
    R"(input,textarea,[contenteditable]:not([contenteditable="false"]))";
constexpr auto kActionTimeout = std::chrono::milliseconds(1200);
constexpr auto kReadbackTimeout = std::chrono::milliseconds(650);

void mouse(Cdp& page, std::string_view event, std::array<double, 2> pt, uint8_t buttons) {
    bool is_move = (event == "mouseMoved");
    page.call(
        "Input.dispatchMouseEvent",
        Json::object({
            {"type", std::string(event)},
            {"x", pt[0]},
            {"y", pt[1]},
            {"buttons", static_cast<uint64_t>(buttons)},
            {"button", is_move ? "none" : "left"},
            {"clickCount", static_cast<uint64_t>(is_move ? 0 : 1)},
        }));
}

struct Snapshot {
    bool visible = false;
    bool focused = false;
    bool intersects_viewport = false;
    std::optional<std::string> state;
    std::optional<std::string> text;
    std::string content;
    std::string transforms;
};

std::optional<Snapshot> take_snapshot(Cdp& page, const Element& element) {
    Json val = element.eval(
        page,
        R"JS(el => {
            if (!el) return null;
            const rect = el.getBoundingClientRect();
            const visible = rect.width > 0 && rect.height > 0 && el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true});
            const attributes = ['aria-expanded','aria-hidden','aria-selected','aria-checked','aria-pressed',
                'aria-current','aria-disabled','aria-valuenow','aria-valuetext','data-state','data-kaiwu-state','open','hidden'];
            const scope = [el, ...el.querySelectorAll('button,input,select,[role],[data-state],[data-kaiwu-state]')];
            const accessibility = scope.map(node => attributes.map(name => node.getAttribute(name)));
            return {
                visible, focused: el.contains(document.activeElement),
                intersectsViewport: visible && rect.bottom > 0 && rect.top < innerHeight && rect.right > 0 && rect.left < innerWidth,
                state: el.getAttribute('data-state') ?? el.getAttribute('data-kaiwu-state'), text: el.textContent,
                content: JSON.stringify([visible, visible && (el.innerText ?? el.textContent), accessibility,
                    visible && el.querySelectorAll('*').length]),
                transforms: [el, ...el.querySelectorAll('*')].slice(0, 150).map(node => {
                    const style = getComputedStyle(node);
                    return [style.transform,style.scale,style.translate,style.rotate].join('|');
                }).join('\n'),
            };
        })JS",
        Json::array({}));
    if (val.is_null()) return std::nullopt;
    if (!val.is_object()) {
        throw VerifierError::json("Snapshot did not return an object");
    }
    Snapshot s;
    s.visible = val["visible"].bool_or(false);
    s.focused = val["focused"].bool_or(false);
    s.intersects_viewport = val["intersectsViewport"].bool_or(false);
    if (const Json* st = val.get("state"); st && st->is_string()) s.state = st->as_string();
    if (const Json* tx = val.get("text"); tx && tx->is_string()) s.text = tx->as_string();
    s.content = val["content"].string_or("");
    s.transforms = val["transforms"].string_or("");
    return s;
}

std::map<std::string, ParamValue> json_to_metrics(const Json& obj) {
    std::map<std::string, ParamValue> out;
    if (!obj.is_object()) return out;
    for (const auto& [k, v] : obj.as_object()) {
        out.emplace(k, kaiwu::contracts::from_json<ParamValue>(v));
    }
    return out;
}

InteractionReplayResult make_outcome(
    const CausalEdge& edge,
    bool passed,
    std::string detail,
    const Json& metrics_json) {
    InteractionReplayResult res = skipped(edge, std::move(detail));
    res.executed = true;
    res.passed = passed;
    res.metrics = json_to_metrics(metrics_json);
    return res;
}

std::string replay_action_debug_name(ReplayAction action) {
    switch (action) {
        case ReplayAction::Click: return "Click";
        case ReplayAction::Hover: return "Hover";
        case ReplayAction::Input: return "Input";
        case ReplayAction::Keypress: return "Keypress";
        case ReplayAction::Drag: return "Drag";
    }
    return "Unknown";
}

void replay_step(Cdp& page, const Element& source, const Element& target, const ReplayPlanStep& step) {
    Element control = step.selector.has_value()
        ? source.with_selector(*step.selector)
        : source.preferred(step.action == ReplayAction::Input ? kEditable : kControls, true);

    auto before = take_snapshot(page, target);
    switch (step.action) {
        case ReplayAction::Click:
            control.click(page);
            break;
        case ReplayAction::Hover:
            control.hover(page);
            break;
        case ReplayAction::Input:
            control.fill(page, step.input_value.value_or(""));
            break;
        case ReplayAction::Keypress:
            control.focus(page);
            press(page, step.key.value_or("Enter"));
            break;
        case ReplayAction::Drag: {
            auto [x, y] = control.hover(page);
            double dx = step.drag_delta ? step.drag_delta->dx : 40.0;
            double dy = step.drag_delta ? step.drag_delta->dy : 0.0;
            mouse(page, "mousePressed", {x, y}, 1);
            std::exception_ptr move_ex;
            try {
                for (int i = 1; i <= 6; ++i) {
                    double frac = static_cast<double>(i) / 6.0;
                    mouse(page, "mouseMoved", {x + dx * frac, y + dy * frac}, 1);
                }
            } catch (...) {
                move_ex = std::current_exception();
            }
            std::exception_ptr release_ex;
            try {
                mouse(page, "mouseReleased", {x + dx, y + dy}, 0);
            } catch (...) {
                release_ex = std::current_exception();
            }
            if (move_ex) std::rethrow_exception(move_ex);
            if (release_ex) std::rethrow_exception(release_ex);
            break;
        }
    }

    page.frames(3);
    auto after = take_snapshot(page, target);

    if (step.expect_attr.has_value()) {
        constexpr std::string_view kMatches =
            "(el, name, expected) => !!el && el.hasAttribute(name) && (expected === null || el.getAttribute(name) === expected)";
        Json expected_val = step.expect_attr_value.has_value()
            ? Json(*step.expect_attr_value)
            : Json::null();
        Json args = Json::array({*step.expect_attr, expected_val});
        bool t_match = target.eval(page, kMatches, args).bool_or(false);
        bool c_match = t_match ? true : control.eval(page, kMatches, args).bool_or(false);
        if (!c_match) {
            throw VerifierError::probe(
                "Expected attribute " + *step.expect_attr + " was missing or mismatched");
        }
    }

    if (step.expect_text_delta == true) {
        std::string before_text = (before && before->text) ? *before->text : "";
        std::string after_text = (after && after->text) ? *after->text : "";
        if (!after || after_text == before_text) {
            throw VerifierError::probe("Target EU text did not change");
        }
    } else if (!step.expect_attr.has_value()) {
        bool same_tuple = false;
        if (!before.has_value() && !after.has_value()) {
            same_tuple = true;
        } else if (before.has_value() && after.has_value()) {
            same_tuple = (before->visible == after->visible &&
                          before->content == after->content &&
                          before->transforms == after->transforms);
        }
        if (same_tuple) {
            throw VerifierError::probe("Target EU visibility, content, and transform did not change");
        }
    }
}

bool operate(Cdp& page, const Element& source, std::string_view raw_event) {
    std::string event;
    for (char c : raw_event) {
        if (c == ' ' || c == '\t' || c == '\r' || c == '\n' || c == '-' || c == '_') continue;
        if (c >= 'A' && c <= 'Z') event.push_back(static_cast<char>(c - 'A' + 'a'));
        else event.push_back(c);
    }
    Element control = source.preferred(kControls, true);
    if (event == "click" || event == "activate" || event == "toggle" ||
        event == "openpalette" || event == "submit") {
        control.click(page);
        return true;
    }
    if (event == "hover" || event == "mouseenter" || event == "pointerenter" ||
        event == "pointermove" || event == "mousemove") {
        control.hover(page);
        return true;
    }
    if (event == "change" || event == "input" || event == "filter" ||
        event == "filterquery" || event == "clearfilter") {
        Element input = source.preferred("select,textarea,input", false);
        Json kind_val = input.eval(page, "el => el ? (el.type || el.tagName.toLowerCase()) : null", Json::array({}));
        if (kind_val.is_null()) {
            control.click(page);
            return true;
        }
        std::string kind = kind_val.string_or("");
        if (kind == "select-one" || kind == "select-multiple") {
            return input.eval(
                page,
                R"JS(el => {
                    const option = [...el.options].find(option => !option.matches(':disabled') && option.value !== el.value);
                    if (!option || el.matches(':disabled')) return false;
                    el.selectedIndex = option.index;
                    el.dispatchEvent(new Event('input', {bubbles:true,composed:true}));
                    el.dispatchEvent(new Event('change', {bubbles:true}));
                    return true;
                })JS",
                Json::array({})).bool_or(false);
        }
        if (kind == "checkbox" || kind == "radio") {
            input.click(page);
            return true;
        }
        input.fill(page, event == "clearfilter" ? "" : "kaiwu-filter-unmatched");
        return true;
    }
    if (event == "escape" || event == "esc" || event == "escapeclose") {
        press(page, "Escape");
        return true;
    }
    if (event == "tab") {
        press(page, "Tab");
        return true;
    }
    if (event == "shifttab") {
        press(page, "Shift+Tab");
        return true;
    }
    if (event == "enter" || event == "space" || event == "arrowleft" ||
        event == "arrowright" || event == "arrowup" || event == "arrowdown") {
        std::string_view key = "ArrowDown";
        if (event == "enter") key = "Enter";
        else if (event == "space") key = "Space";
        else if (event == "arrowleft") key = "ArrowLeft";
        else if (event == "arrowright") key = "ArrowRight";
        else if (event == "arrowup") key = "ArrowUp";
        control.focus(page);
        press(page, key);
        return true;
    }
    return false;
}

InteractionReplayResult state_transition(
    Cdp& page,
    const CausalEdge& edge,
    const EUContractGraph& contract,
    const Element& source,
    const Element& target) {
    const kaiwu::contracts::FSMTransition* transition = nullptr;
    for (const auto& node : contract.nodes) {
        if (node.id == edge.source_eu_id && node.fsm.has_value()) {
            for (const auto& tr : node.fsm->transitions) {
                if (tr.causal_edge == edge.edge_type && tr.target_eu_id == edge.target_eu_id) {
                    transition = &tr;
                    break;
                }
            }
            break;
        }
    }
    std::string event = transition
        ? transition->on
        : (edge.edge_type == CausalEdgeType::FiltersView ? "change" : "click");

    source.scroll_into_view(page);
    auto start_source = take_snapshot(page, source);
    auto start_target = take_snapshot(page, target);
    if (!operate(page, source, event)) {
        return skipped(edge, "Could not dispatch declared event: " + event);
    }

    auto end = std::chrono::steady_clock::now() + kReadbackTimeout;
    bool passed = false;
    for (;;) {
        auto after_target = take_snapshot(page, target);
        auto after_source = take_snapshot(page, source);
        auto content_of = [](const std::optional<Snapshot>& s) -> std::optional<std::string> {
            return s ? std::optional<std::string>(s->content) : std::nullopt;
        };
        bool target_changed = content_of(after_target) != content_of(start_target);
        bool source_changed = content_of(after_source) != content_of(start_source);
        bool same = (edge.source_eu_id == edge.target_eu_id);
        std::optional<std::string> target_state = after_target ? after_target->state : std::nullopt;
        std::optional<std::string> source_state = after_source ? after_source->state : std::nullopt;

        bool success = false;
        if (!start_target.has_value() && !after_target.has_value()) {
            success = false;
        } else if (edge.edge_type == CausalEdgeType::FiltersView) {
            success = target_changed;
        } else if (transition && (target_state.has_value() || source_state.has_value())) {
            success = (target_changed && target_state == transition->target) ||
                      (source_changed && source_state == transition->target);
        } else {
            bool focus_or_view = !same && after_target.has_value() &&
                ((after_target->focused && !(start_target && start_target->focused)) ||
                 (after_target->intersects_viewport && !(start_target && start_target->intersects_viewport)));
            success = target_changed || source_changed || focus_or_view;
        }
        if (success || std::chrono::steady_clock::now() >= end) {
            passed = success;
            break;
        }
        page.frames(2);
    }

    Json metrics = Json::object({{"event", event}});
    if (transition) {
        metrics["expectedState"] = transition->target;
    }
    return make_outcome(
        edge,
        passed,
        event + " followed by a causal DOM/ARIA state readback",
        metrics);
}

InteractionReplayResult restore_focus(
    Cdp& page,
    const CausalEdge& edge,
    const EUContractGraph& contract,
    const Element& source,
    const Element& target) {
    auto initial_src = take_snapshot(page, source);
    if (!initial_src || !initial_src->visible) {
        std::string opener_id = edge.target_eu_id;
        for (const auto& candidate : contract.edges) {
            if (candidate.edge_type == CausalEdgeType::TriggersState &&
                candidate.target_eu_id == edge.source_eu_id) {
                opener_id = candidate.source_eu_id;
                break;
            }
        }
        Element opener = Element::bound(opener_id);
        if (!opener.exists(page)) {
            return skipped(edge, "No uniquely bound control opens the focus scope");
        }
        operate(page, opener, "click");
    }

    auto end = std::chrono::steady_clock::now() + kReadbackTimeout;
    bool stayed_inside = false;
    bool opened = false;
    for (;;) {
        auto sample = take_snapshot(page, source);
        if (sample && sample->visible) {
            stayed_inside = sample->focused;
            opened = true;
            break;
        }
        if (std::chrono::steady_clock::now() >= end) {
            break;
        }
        page.frames(2);
    }
    if (!opened) {
        return skipped(edge, "The source focus scope did not open");
    }

    for (std::string_view key : {"Tab", "Tab", "Shift+Tab"}) {
        press(page, key);
        auto sample = take_snapshot(page, source);
        stayed_inside = stayed_inside && (sample && sample->focused);
    }
    press(page, "Escape");

    auto restore_end = std::chrono::steady_clock::now() + kReadbackTimeout;
    bool restored = false;
    for (;;) {
        auto t_snap = take_snapshot(page, target);
        auto s_snap = take_snapshot(page, source);
        restored = (t_snap && t_snap->focused) && !(s_snap && s_snap->visible);
        if (restored || std::chrono::steady_clock::now() >= restore_end) {
            break;
        }
        page.frames(2);
    }
    return make_outcome(
        edge,
        stayed_inside && restored,
        "Native Tab traversal followed by Escape and target focus readback",
        Json::object({{"focusStayedInside", stayed_inside}, {"focusRestored", restored}}));
}

Element make_scroller(const Element& element, const Element* exclude, bool fallback) {
    std::string omit = exclude ? exclude->expr() : "null";
    std::string expr = "((el, omit) => el && ([el, ...el.querySelectorAll('*')].find(candidate => {"
        "if (omit?.contains(candidate)) return false;"
        "const style = getComputedStyle(candidate);"
        "const scrollable = axis => ['auto','scroll','overlay'].includes(axis);"
        "return (scrollable(style.overflowX) && candidate.scrollWidth > candidate.clientWidth) ||"
        " (scrollable(style.overflowY) && candidate.scrollHeight > candidate.clientHeight);"
        "}) ";
    if (fallback) expr += "?? el";
    expr += "))(" + element.expr() + ", " + omit + ")";
    return Element::expression(std::move(expr));
}

std::array<double, 2> json_to_pair(const Json& arr) {
    if (!arr.is_array() || arr.size() < 2) return {0.0, 0.0};
    return {arr[0].double_or(0.0), arr[1].double_or(0.0)};
}

std::array<double, 4> json_to_quad(const Json& arr) {
    if (!arr.is_array() || arr.size() < 4) return {0.0, 0.0, 0.0, 0.0};
    return {arr[0].double_or(0.0), arr[1].double_or(0.0), arr[2].double_or(0.0), arr[3].double_or(0.0)};
}

InteractionReplayResult independent_scroll(
    Cdp& page,
    const CausalEdge& edge,
    const Element& source_el,
    const Element& target_el) {
    Element source = make_scroller(source_el, nullptr, false);
    if (!source.exists(page)) {
        return skipped(edge, "Source has no scrollable region");
    }
    Element target = make_scroller(target_el, &source, true);
    if (!target.exists(page)) {
        return skipped(edge, "Neighbor EU is missing or has duplicate bindings");
    }
    auto [cx, cy] = source.hover(page);
    auto [x, y, max_x, max_y] = json_to_quad(source.eval(
        page,
        "el => [el.scrollLeft,el.scrollTop,el.scrollWidth-el.clientWidth,el.scrollHeight-el.clientHeight]",
        Json::array({})));
    constexpr std::string_view kOffsets = "el => [el.scrollLeft,el.scrollTop,scrollX,scrollY]";
    auto baseline = json_to_quad(target.eval(page, kOffsets, Json::array({})));

    bool vertical = max_y > 1.0;
    double offset = vertical ? y : x;
    double max_val = vertical ? max_y : max_x;
    double room = max_val - std::fabs(offset);
    double amount = (room > 1.0) ? (std::min)(room, 100.0) : -(std::min)(std::fabs(offset), 100.0);
    double dx = vertical ? 0.0 : amount;
    double dy = vertical ? amount : 0.0;

    page.call(
        "Input.dispatchMouseEvent",
        Json::object({
            {"type", "mouseWheel"},
            {"x", cx},
            {"y", cy},
            {"deltaX", dx},
            {"deltaY", dy},
        }));

    auto delta_pair = [](std::array<double, 2> a, std::array<double, 2> b) {
        return (std::max)(std::fabs(a[0] - b[0]), std::fabs(a[1] - b[1]));
    };

    auto end = std::chrono::steady_clock::now() + kReadbackTimeout;
    for (;;) {
        auto after = json_to_pair(source.eval(page, "el => [el.scrollLeft,el.scrollTop]", Json::array({})));
        if (delta_pair(after, {x, y}) > 0.0 || std::chrono::steady_clock::now() >= end) {
            break;
        }
        page.frames(2);
    }
    page.frames(4);
    auto final_src = json_to_pair(source.eval(page, "el => [el.scrollLeft,el.scrollTop]", Json::array({})));
    double source_delta = delta_pair(final_src, {x, y});
    auto after_target = json_to_quad(target.eval(page, kOffsets, Json::array({})));
    double target_delta = 0.0;
    for (size_t i = 0; i < 4; ++i) {
        target_delta = (std::max)(target_delta, std::fabs(after_target[i] - baseline[i]));
    }
    return make_outcome(
        edge,
        source_delta > 0.0 && target_delta == 0.0,
        "Trusted wheel input and independent source, neighbor and document scroll offsets",
        Json::object({{"sourceDelta", source_delta}, {"targetDelta", target_delta}}));
}

bool wait_for_transform(Cdp& page, const Element& element, const std::string& baseline, bool equal) {
    auto end = std::chrono::steady_clock::now() + kReadbackTimeout;
    for (;;) {
        auto snap = take_snapshot(page, element);
        if (snap && ((snap->transforms == baseline) == equal)) {
            return true;
        }
        if (std::chrono::steady_clock::now() >= end) {
            return false;
        }
        page.frames(2);
    }
}

InteractionReplayResult modulate_neighbor(
    Cdp& page,
    const CausalEdge& edge,
    const Element& source,
    const Element& target) {
    source.scroll_into_view(page);
    auto [left, right, top, bottom] = json_to_quad(source.eval(
        page,
        "el => {const r=el.getBoundingClientRect(); return [r.left,r.right,r.top,r.bottom];}",
        Json::array({})));
    double width = static_cast<double>(kViewports[0].width - 1);
    double height = static_cast<double>(kViewports[0].height - 1);
    std::array<std::array<double, 2>, 4> candidates = {{{width, height}, {0.0, 0.0}, {0.0, height}, {width, 0.0}}};
    std::optional<std::array<double, 2>> outside;
    for (const auto& pt : candidates) {
        if (pt[0] < left || pt[0] >= right || pt[1] < top || pt[1] >= bottom) {
            outside = pt;
            break;
        }
    }
    if (!outside.has_value()) {
        return skipped(edge, "No pointer position is outside the hover source");
    }
    mouse(page, "mouseMoved", *outside, 0);
    page.frames(3);
    auto before = take_snapshot(page, target);
    if (!before || !before->visible) {
        return skipped(edge, "Neighbor is not rendered");
    }
    source.hover(page);
    bool modulated = wait_for_transform(page, target, before->transforms, false);
    mouse(page, "mouseMoved", *outside, 0);
    bool reset = wait_for_transform(page, target, before->transforms, true);
    return make_outcome(
        edge,
        modulated && reset,
        "Computed transform changes on pointer entry and returns on pointer exit",
        Json::object({{"modulated", modulated}, {"reset", reset}}));
}

} // namespace

Element Element::expression(std::string expr) {
    return Element(std::move(expr));
}

Element Element::bound(std::string_view id) {
    std::string quoted = kaiwu::base::escape_json_string(id);
    return Element(
        "(() => { const matches = document.querySelectorAll('[data-eu-id=\"' + CSS.escape(" +
        quoted + ") + '\"]'); return matches.length === 1 ? matches[0] : null; })()");
}

Element Element::preferred(std::string_view selectors, bool fallback) const {
    std::string quoted = kaiwu::base::escape_json_string(selectors);
    return Element(
        "((el) => el && (el.matches(" + quoted + ") ? el : el.querySelector(" + quoted + ") " +
        (fallback ? "?? el" : "") + "))(" + expr_ + ")");
}

Element Element::with_selector(std::string_view selectors) const {
    std::string quoted = kaiwu::base::escape_json_string(selectors);
    return Element(
        "((el) => { const scoped = el?.querySelectorAll(" + quoted +
        "); const matches = scoped?.length ? scoped : document.querySelectorAll(" + quoted +
        "); return matches.length === 1 ? matches[0] : null; })(" + expr_ + ")");
}

Element Element::nth(std::string_view selector, size_t index) const {
    return Element(
        "(" + expr_ + ")?.querySelectorAll(" + kaiwu::base::escape_json_string(selector) +
        ")[" + std::to_string(index) + "]");
}

Json Element::eval(Cdp& page, std::string_view fn_src, const Json& args_array) const {
    std::string expr = "(";
    expr.append(fn_src);
    expr += ")(" + expr_ + ", ..." + kaiwu::base::dump_json(args_array) + ")";
    return page.eval_js(expr, true);
}

bool Element::exists(Cdp& page) const {
    return eval(page, "el => !!el", Json::array({})).bool_or(false);
}

void Element::focus(Cdp& page) const {
    eval(
        page,
        R"JS(el => {
            if (!el || typeof el.focus !== 'function' || el.matches(':disabled')) throw Error('Control cannot receive focus');
            el.focus();
            if (el.ownerDocument.activeElement !== el) throw Error('Focus did not reach the control');
        })JS",
        Json::array({}));
}

void Element::scroll_into_view(Cdp& page) const {
    eval(
        page,
        R"JS(el => {
            if (!el) throw Error('Missing or ambiguous control');
            const box = el.getBoundingClientRect();
            if (box.left < 0 || box.top < 0 || box.right > innerWidth || box.bottom > innerHeight) {
                el.scrollIntoView({block:'center', inline:'center', behavior:'instant'});
            }
        })JS",
        Json::array({}));
}

std::array<double, 2> Element::point(Cdp& page) const {
    scroll_into_view(page);
    auto end = std::chrono::steady_clock::now() + kActionTimeout;
    std::optional<std::array<double, 2>> previous;
    for (;;) {
        Json val = eval(
            page,
            R"JS(el => {
                if (!el || el.matches(':disabled,[aria-disabled="true"]') ||
                    !el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})) return null;
                const rect = el.getBoundingClientRect();
                const left = Math.max(0, rect.left), right = Math.min(innerWidth, rect.right);
                const top = Math.max(0, rect.top), bottom = Math.min(innerHeight, rect.bottom);
                if (right <= left || bottom <= top) return null;
                const x = (left + right) / 2, y = (top + bottom) / 2;
                return el.contains(document.elementFromPoint(x, y)) ? [x, y] : null;
            })JS",
            Json::array({}));
        std::optional<std::array<double, 2>> current;
        if (val.is_array() && val.size() == 2 && val[0].is_number() && val[1].is_number()) {
            current = std::array<double, 2>{val[0].as_double(), val[1].as_double()};
        }
        if (current.has_value() && previous == current) {
            return *current;
        }
        if (std::chrono::steady_clock::now() >= end) {
            throw VerifierError::probe("Control has no stable, unobstructed pointer target");
        }
        previous = current;
        page.frames(1);
    }
}

std::array<double, 2> Element::hover(Cdp& page) const {
    auto pt = point(page);
    mouse(page, "mouseMoved", pt, 0);
    return pt;
}

void Element::click(Cdp& page) const {
    auto pt = hover(page);
    mouse(page, "mousePressed", pt, 1);
    mouse(page, "mouseReleased", pt, 0);
}

void Element::fill(Cdp& page, std::string_view value) const {
    focus(page);
    eval(
        page,
        R"JS(el => {
            if (!(el.isContentEditable || el.matches('input,textarea')) || el.readOnly) throw Error('Control cannot be filled');
        })JS",
        Json::array({}));
    press(page, "Control+a");
    if (value.empty()) {
        press(page, "Backspace");
    } else {
        page.call("Input.insertText", Json::object({{"text", std::string(value)}}));
    }
    bool applied = eval(
        page,
        "(el, expected) => (el.isContentEditable ? el.textContent : el.value) === expected",
        Json::array({std::string(value)})).bool_or(false);
    if (!applied) {
        throw VerifierError::probe("Input control did not retain its replay value");
    }
}

std::array<Json, 2> key_events(std::string_view chord) {
    constexpr uint8_t kShift = 8;
    uint8_t modifiers = 0;

    std::vector<std::string_view> parts;
    size_t pos = 0;
    for (;;) {
        size_t plus = chord.find('+', pos);
        if (plus == std::string_view::npos) {
            parts.push_back(chord.substr(pos));
            break;
        }
        parts.push_back(chord.substr(pos, plus - pos));
        pos = plus + 1;
    }

    for (size_t i = 0; i + 1 < parts.size(); ++i) {
        std::string_view mod = parts[i];
        if (mod == "Alt") modifiers |= 1;
        else if (mod == "Control" || mod == "Ctrl") modifiers |= 2;
        else if (mod == "Meta") modifiers |= 4;
        else if (mod == "Shift") modifiers |= kShift;
        else throw VerifierError::probe("Unsupported key modifier: " + std::string(mod));
    }

    std::string_view raw_key = parts.empty() ? std::string_view{} : parts.back();
    std::string key;
    std::string code;
    uint32_t vkey = 0;
    std::string text;

    if (raw_key == "Enter") { key = "Enter"; code = "Enter"; vkey = 13; text = "\r"; }
    else if (raw_key == "Space" || raw_key == " ") { key = " "; code = "Space"; vkey = 32; text = " "; }
    else if (raw_key == "Tab") { key = "Tab"; code = "Tab"; vkey = 9; }
    else if (raw_key == "Shift") { key = "Shift"; code = "ShiftLeft"; vkey = 16; }
    else if (raw_key == "Escape" || raw_key == "Esc") { key = "Escape"; code = "Escape"; vkey = 27; }
    else if (raw_key == "Backspace") { key = "Backspace"; code = "Backspace"; vkey = 8; }
    else if (raw_key == "PageUp") { key = "PageUp"; code = "PageUp"; vkey = 33; }
    else if (raw_key == "PageDown") { key = "PageDown"; code = "PageDown"; vkey = 34; }
    else if (raw_key == "End") { key = "End"; code = "End"; vkey = 35; }
    else if (raw_key == "Home") { key = "Home"; code = "Home"; vkey = 36; }
    else if (raw_key == "ArrowLeft") { key = "ArrowLeft"; code = "ArrowLeft"; vkey = 37; }
    else if (raw_key == "ArrowUp") { key = "ArrowUp"; code = "ArrowUp"; vkey = 38; }
    else if (raw_key == "ArrowRight") { key = "ArrowRight"; code = "ArrowRight"; vkey = 39; }
    else if (raw_key == "ArrowDown") { key = "ArrowDown"; code = "ArrowDown"; vkey = 40; }
    else if (raw_key == "Insert") { key = "Insert"; code = "Insert"; vkey = 45; }
    else if (raw_key == "Delete") { key = "Delete"; code = "Delete"; vkey = 46; }
    else if (raw_key.size() == 1 &&
             ((raw_key[0] >= '0' && raw_key[0] <= '9') ||
              (raw_key[0] >= 'a' && raw_key[0] <= 'z') ||
              (raw_key[0] >= 'A' && raw_key[0] <= 'Z'))) {
        char ch = raw_key[0];
        char upper = (ch >= 'a' && ch <= 'z') ? static_cast<char>(ch - 'a' + 'A') : ch;
        bool is_digit = (upper >= '0' && upper <= '9');
        key = std::string(raw_key);
        code = (is_digit ? std::string("Digit") : std::string("Key")) + upper;
        vkey = static_cast<uint32_t>(static_cast<unsigned char>(upper));
        text = std::string(raw_key);
    } else if (raw_key.size() >= 2 && raw_key[0] == 'F') {
        uint32_t fnum = 0;
        auto [ptr, ec] = std::from_chars(raw_key.data() + 1, raw_key.data() + raw_key.size(), fnum);
        if (ec == std::errc{} && ptr == raw_key.data() + raw_key.size() && fnum >= 1 && fnum <= 12) {
            key = std::string(raw_key);
            code = std::string(raw_key);
            vkey = 111 + fnum;
        } else {
            throw VerifierError::probe("Unsupported key: " + std::string(raw_key));
        }
    } else {
        throw VerifierError::probe("Unsupported key: " + std::string(raw_key));
    }

    Json up = Json::object({
        {"type", "keyUp"},
        {"key", key},
        {"code", code},
        {"modifiers", static_cast<uint64_t>(modifiers)},
        {"windowsVirtualKeyCode", static_cast<uint64_t>(vkey)},
    });
    if (key == "Shift") {
        up["location"] = static_cast<uint64_t>(1);
        up["modifiers"] = static_cast<uint64_t>(modifiers & ~kShift);
    }
    Json down = up;
    down["type"] = "rawKeyDown";
    if (key == "Shift") {
        down["modifiers"] = static_cast<uint64_t>(modifiers | kShift);
    } else if (!text.empty() && (modifiers & ~kShift) == 0) {
        down["type"] = "keyDown";
        down["text"] = text;
        down["unmodifiedText"] = text;
    }
    return {std::move(down), std::move(up)};
}

void press(Cdp& page, std::string_view chord) {
    auto events = key_events(chord);
    for (const auto& ev : events) {
        page.call("Input.dispatchKeyEvent", ev);
    }
}

bool has_plan(const CausalEdge& edge) {
    return edge.replay_plan.has_value() && !edge.replay_plan->steps.empty();
}

bool replayable(const CausalEdge& edge) {
    return has_plan(edge) ||
        edge.edge_type == CausalEdgeType::TriggersState ||
        edge.edge_type == CausalEdgeType::FiltersView ||
        edge.edge_type == CausalEdgeType::RestoresFocus ||
        edge.edge_type == CausalEdgeType::ScrollsIndependently ||
        edge.edge_type == CausalEdgeType::ModulatesNeighbor;
}

InteractionReplayResult skipped(const CausalEdge& edge, std::string detail) {
    InteractionReplayResult res;
    res.edge_id = edge.edge_id;
    res.edge_type = edge.edge_type;
    res.executed = false;
    res.passed = false;
    res.detail = std::move(detail);
    return res;
}

InteractionReplayResult replay(
    Cdp& page,
    const CausalEdge& edge,
    const EUContractGraph& contract) {
    Element source = Element::bound(edge.source_eu_id);
    Element target = Element::bound(edge.target_eu_id);
    if (edge.replay_plan.has_value() && !edge.replay_plan->steps.empty()) {
        const auto& steps = edge.replay_plan->steps;
        for (size_t i = 0; i < steps.size(); ++i) {
            try {
                replay_step(page, source, target, steps[i]);
            } catch (const std::exception& ex) {
                return make_outcome(
                    edge,
                    false,
                    "Replay step " + std::to_string(i + 1) + " (" +
                        replay_action_debug_name(steps[i].action) + "): " + ex.what(),
                    Json::object({
                        {"planSteps", static_cast<uint64_t>(steps.size())},
                        {"stepsPassed", static_cast<uint64_t>(i)},
                        {"failedStep", static_cast<uint64_t>(i + 1)},
                    }));
            }
        }
        return make_outcome(
            edge,
            true,
            "All replay plan steps passed",
            Json::object({
                {"planSteps", static_cast<uint64_t>(steps.size())},
                {"stepsPassed", static_cast<uint64_t>(steps.size())},
            }));
    }

    if (edge.edge_type == CausalEdgeType::RestoresFocus) {
        return restore_focus(page, edge, contract, source, target);
    }
    if (!source.exists(page)) {
        return skipped(edge, "Source EU is missing or has duplicate bindings: " + edge.source_eu_id);
    }
    switch (edge.edge_type) {
        case CausalEdgeType::ScrollsIndependently:
            return independent_scroll(page, edge, source, target);
        case CausalEdgeType::ModulatesNeighbor:
            return modulate_neighbor(page, edge, source, target);
        default:
            return state_transition(page, edge, contract, source, target);
    }
}

std::vector<InteractionReplayResult> keyboard(Cdp& page, const EUContractGraph& contract) {
    Json slots_json = Json::array({});
    std::vector<std::string> slots;
    for (const auto& node : contract.nodes) {
        if (!node.rendered) continue;
        bool need = node.template_slot.has_value();
        if (!need) {
            for (const auto& a : node.assertions) {
                if (a.rule_id != "UI-03") continue;
                for (const char* param : {"requireKeyboardFocus", "requireFocusRing"}) {
                    auto it = a.params.find(param);
                    if (it != a.params.end() &&
                        it->second.kind == AssertionValue::Kind::Scalar &&
                        it->second.scalar.kind == ParamValue::Kind::Boolean &&
                        it->second.scalar.bool_val) {
                        need = true;
                        break;
                    }
                }
                if (need) break;
            }
        }
        if (need) {
            slots.push_back(node.id);
            slots_json.push_back(node.id);
        }
    }

    Json res = page.js(
        R"JS(([slots, selector]) => {
            const controls = [...document.querySelectorAll(selector)];
            const candidates = controls.flatMap(el => {
                if (el.tabIndex < 0 || el.matches(':disabled') || !el.checkVisibility({checkVisibilityCSS:true})) return [];
                const scope = el.closest('[data-eu-id]');
                for (let parent=scope; parent; parent=parent.parentElement?.closest('[data-eu-id]')) {
                    if (slots.includes(parent.getAttribute('data-eu-id'))) return [parent.getAttribute('data-eu-id')];
                }
                return scope && slots.length === 0 ? [scope.getAttribute('data-eu-id')] : [];
            });
            return [[...new Set(candidates)], controls.length + 2];
        })JS",
        Json::array({Json::array({slots_json, std::string(kControls)})}));

    std::vector<std::string> candidates;
    size_t limit = 2;
    if (res.is_array() && res.size() >= 2) {
        if (res[0].is_array()) {
            for (const auto& item : res[0].as_array()) {
                if (item.is_string()) candidates.push_back(item.as_string());
            }
        }
        limit = static_cast<size_t>(res[1].uint64_or(2));
    }

    std::set<std::string> observed;
    for (size_t step = 0; step < limit; ++step) {
        bool all_seen = true;
        for (const auto& cid : candidates) {
            if (observed.find(cid) == observed.end()) {
                all_seen = false;
                break;
            }
        }
        if (all_seen) break;
        press(page, "Tab");
        Json ids = page.js(
            R"JS(() => {
                const ids = [];
                for (let el=document.activeElement; el; el=el.parentElement) {
                    const id = el.getAttribute('data-eu-id');
                    if (id) ids.push(id);
                }
                return ids;
            })JS",
            Json::array({}));
        if (ids.is_array()) {
            for (const auto& item : ids.as_array()) {
                if (item.is_string()) observed.insert(item.as_string());
            }
        }
    }

    std::vector<InteractionReplayResult> out;
    const auto& targets = slots.empty() ? candidates : slots;
    for (const auto& eu_id : targets) {
        bool reached = observed.find(eu_id) != observed.end();
        InteractionReplayResult item;
        item.edge_id = "keyboard-focus:" + eu_id;
        item.edge_type = CausalEdgeType::RestoresFocus;
        item.executed = true;
        item.passed = reached;
        item.detail = "Native Tab traversal to the rendered EU";
        item.metrics.emplace("euId", ParamValue::from_text(eu_id));
        item.metrics.emplace("focusReached", ParamValue::from_bool(reached));
        out.push_back(std::move(item));
    }
    return out;
}

} // namespace kaiwu::verifier::interactions
