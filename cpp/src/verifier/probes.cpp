#include "verifier/probes.hpp"
#include "verifier/cdp.hpp"
#include "verifier/error.hpp"
#include "verifier/interactions.hpp"
#include "verifier/verifier.hpp"

#include "base/fs_util.hpp"
#include "base/json.hpp"
#include "contracts/contract.hpp"
#include "contracts/epistemic.hpp"
#include "contracts/hash.hpp"
#include "contracts/witness.hpp"

#include <algorithm>
#include <cmath>
#include <map>
#include <optional>
#include <set>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

namespace kaiwu::verifier::probes {
namespace {

using kaiwu::base::Json;
using kaiwu::contracts::CausalEdgeType;
using kaiwu::contracts::DomainId;
using kaiwu::contracts::EUContractGraph;
using kaiwu::contracts::KitSliderMeasurement;
using kaiwu::contracts::KitSliderProbeResult;
using kaiwu::contracts::LockedGeometrySnapshot;
using kaiwu::contracts::MotionCraftProbe;
using kaiwu::contracts::Mutability;
using kaiwu::contracts::OptionalNullable;
using kaiwu::contracts::RuntimeObservation;
using kaiwu::contracts::ScrollProbeResult;
using kaiwu::contracts::ScrollSample;
using kaiwu::contracts::SliderExtremum;
using kaiwu::contracts::SpatialTier;
using kaiwu::contracts::Viewport;
using kaiwu::contracts::ViewportMeasurement;
using kaiwu::contracts::VisualCompositionProbe;
using kaiwu::contracts::VisualContrastProbe;
using kaiwu::contracts::WebGLProbeResult;

template <typename Fn>
auto record(RuntimeObservation& observation, std::string_view capability, Fn&& fn)
    -> std::optional<decltype(fn())> {
    try {
        auto sample = fn();
        mark_executed(observation, capability);
        return sample;
    } catch (const std::exception& ex) {
        mark_missing(observation, capability, ex.what());
        return std::nullopt;
    }
}

struct ViewportArgs {
    Json css_vars;
    Json roles;
    Json forbidden_copy;

    explicit ViewportArgs(const EUContractGraph& contract) {
        std::set<std::string> vars;
        auto collect_section = [&](const std::map<std::string, kaiwu::contracts::AtomEntry>& sec) {
            for (const auto& [_, atom] : sec) {
                if (atom.css_var.has_value()) {
                    vars.insert(*atom.css_var);
                }
            }
        };
        collect_section(contract.atoms.surface);
        collect_section(contract.atoms.typography);
        collect_section(contract.atoms.layout);
        collect_section(contract.atoms.motion);
        collect_section(contract.atoms.spatial3d);
        collect_section(contract.atoms.narrative);

        css_vars = Json::array({});
        for (const auto& v : vars) css_vars.push_back(v);

        roles = Json::array({});
        for (const auto& node : contract.nodes) {
            roles.push_back(Json::array({node.id, node.role}));
        }

        forbidden_copy = Json::array({});
        for (std::string_view item : kaiwu::contracts::FORBIDDEN_DEFENSIVE_MICROCOPY) {
            forbidden_copy.push_back(std::string(item));
        }
    }

    ViewportMeasurement sample(Cdp& page, Viewport viewport) const {
        Json val = page.probe(
            "measureViewport",
            Json::array({
                std::string(kaiwu::contracts::to_string(viewport)),
                css_vars,
                roles,
                forbidden_copy,
            }));
        return kaiwu::contracts::from_json<ViewportMeasurement>(val);
    }
};

LockedGeometrySnapshot measure_geometry(
    Cdp& page,
    Viewport viewport,
    const std::vector<std::string>& ids) {
    Json id_arr = Json::array({});
    for (const auto& id : ids) id_arr.push_back(id);
    Json val = page.probe(
        "measureLockedGeometry",
        Json::array({std::string(kaiwu::contracts::to_string(viewport)), std::move(id_arr)}));
    if (!val.is_object()) {
        throw VerifierError::probe("Locked geometry did not return an object");
    }
    std::string digest = kaiwu::contracts::hash_canonical_value(val);
    val["sentinelDigest"] = std::move(digest);
    return kaiwu::contracts::from_json<LockedGeometrySnapshot>(val);
}

struct WebGlSample {
    uint64_t active_contexts = 0;
    uint64_t webgl_contexts = 0;
    uint64_t webgpu_contexts = 0;
    uint64_t unmonitored_canvases = 0;
    uint64_t max_draw_calls_per_frame = 0;
    uint64_t max_triangles_per_frame = 0;
    uint64_t draw_calls = 0;
    int64_t outstanding_resources = 0;
    int64_t detached_resources = 0;
    std::string renderer;
    std::vector<double> frame_times_ms;
};

WebGlSample read_webgl(Cdp& page) {
    Json val = page.probe("webglSnapshot", Json::array({}));
    if (!val.is_object()) {
        throw VerifierError::json("webglSnapshot did not return an object");
    }
    WebGlSample s;
    s.active_contexts = val["activeContexts"].uint64_or(0);
    s.webgl_contexts = val["webglContexts"].uint64_or(0);
    s.webgpu_contexts = val["webgpuContexts"].uint64_or(0);
    s.unmonitored_canvases = val["unmonitoredCanvases"].uint64_or(0);
    s.max_draw_calls_per_frame = val["maxDrawCallsPerFrame"].uint64_or(0);
    s.max_triangles_per_frame = val["maxTrianglesPerFrame"].uint64_or(0);
    s.draw_calls = val["drawCalls"].uint64_or(0);
    s.outstanding_resources = val["outstandingResources"].int64_or(0);
    s.detached_resources = val["detachedResources"].int64_or(0);
    s.renderer = val["renderer"].string_or("");
    if (const Json* ft = val.get("frameTimesMs"); ft && ft->is_array()) {
        for (const auto& item : ft->as_array()) {
            if (item.is_number()) s.frame_times_ms.push_back(item.as_double());
        }
    }
    return s;
}

struct Scene {
    std::vector<WebGlSample> stats;
    std::set<std::string> sampled_proxies;
    std::optional<std::string> projection_error;
    double max_drift = 0.0;

    void projection(Cdp& page) {
        try {
            Json values = page.probe("measureProjection", Json::array({}));
            if (!values.is_array()) {
                throw VerifierError::json("measureProjection did not return an array");
            }
            for (const auto& item : values.as_array()) {
                if (!item.is_object()) continue;
                std::string id = item["id"].string_or("");
                const Json* drift_val = item.get("drift");
                if (drift_val && drift_val->is_number()) {
                    double d = drift_val->as_double();
                    if (d > max_drift) max_drift = d;
                    sampled_proxies.insert(id);
                } else {
                    if (!projection_error.has_value()) {
                        projection_error = "Invalid or missing data-3d-projected-rect for " + id;
                    }
                }
            }
        } catch (const std::exception& ex) {
            if (!projection_error.has_value()) {
                projection_error = ex.what();
            }
        }
    }

    std::optional<WebGlSample> webgl(Cdp& page, RuntimeObservation& observation) {
        auto sample = record(observation, "webgl-budget", [&]() { return read_webgl(page); });
        if (!sample.has_value()) return std::nullopt;
        if (!sample->renderer.empty()) {
            observation.env.webgl_renderer = sample->renderer;
        }
        stats.push_back(*sample);
        return sample;
    }

    void validate(const EUContractGraph& contract, RuntimeObservation& observation) const {
        std::set<std::string> missing;
        for (const auto& node : contract.nodes) {
            if (node.rendered && node.spatial.has_value() && node.spatial->tier == SpatialTier::DomSynced3d) {
                if (sampled_proxies.find(node.id) == sampled_proxies.end()) {
                    missing.insert(node.id);
                }
            }
        }
        for (const auto& edge : contract.edges) {
            if (edge.edge_type == CausalEdgeType::Syncs3dProxy) {
                if (sampled_proxies.find(edge.target_eu_id) == sampled_proxies.end()) {
                    missing.insert(edge.target_eu_id);
                }
            }
        }
        if (projection_error.has_value()) {
            mark_missing(observation, "webgl-projection", *projection_error);
        }
        if (!missing.empty()) {
            std::string joined;
            for (const auto& id : missing) {
                if (!joined.empty()) joined += ", ";
                joined += id;
            }
            mark_missing(observation, "webgl-projection", "No measured projection for " + joined);
        }
        for (const auto& st : stats) {
            if (st.webgpu_contexts > 0) {
                mark_missing(
                    observation,
                    "webgl-budget",
                    "WebGPU contexts are counted, but WebGL hooks cannot measure their draw budgets");
                break;
            }
        }
        for (const auto& st : stats) {
            if (st.unmonitored_canvases > 0) {
                mark_missing(
                    observation,
                    "webgl-budget",
                    "Transferred canvases require an observable rendering context");
                break;
            }
        }
    }
};

void replay_interactions(
    Cdp& page,
    const EUContractGraph& contract,
    RuntimeObservation& observation,
    Scene* scene) {
    bool focus_loop = false;
    for (const auto& edge : contract.edges) {
        if (!interactions::replayable(edge)) continue;
        bool measures_focus =
            edge.edge_type == CausalEdgeType::RestoresFocus && !interactions::has_plan(edge);
        focus_loop = focus_loop || measures_focus;
        try {
            page.reload();
            auto res = interactions::replay(page, edge, contract);
            mark_executed(observation, "fsm-replay");
            if (measures_focus) mark_executed(observation, "keyboard-focus");
            observation.interactions.push_back(std::move(res));
            if (scene != nullptr) {
                scene->webgl(page, observation);
            }
        } catch (const std::exception& ex) {
            mark_missing(observation, "fsm-replay", ex.what());
            if (measures_focus) mark_missing(observation, "keyboard-focus", ex.what());
            observation.interactions.push_back(interactions::skipped(edge, ex.what()));
        }
    }
    if (!focus_loop) {
        try {
            page.reload();
            auto results = interactions::keyboard(page, contract);
            if (!results.empty()) {
                for (auto& r : results) observation.interactions.push_back(std::move(r));
                mark_executed(observation, "keyboard-focus");
            }
        } catch (const std::exception& ex) {
            mark_missing(observation, "keyboard-focus", ex.what());
        }
    }
}

std::optional<double> percentile95(std::vector<double> samples) {
    if (samples.empty()) return std::nullopt;
    std::sort(samples.begin(), samples.end());
    size_t idx = ((samples.size() * 95) + 99) / 100;
    if (idx == 0) idx = 1;
    if (idx > samples.size()) idx = samples.size();
    return samples[idx - 1];
}

ScrollProbeResult measure_scroll(Cdp& page, const EUContractGraph& contract, Scene& scene) {
    std::set<std::string> expected;
    for (const auto& node : contract.nodes) {
        if (node.spatial && node.spatial->scroll_anchor) {
            expected.insert(node.spatial->scroll_anchor->chapter_id);
        }
    }

    std::vector<ScrollSample> samples;
    double extent = 0.0;
    for (double fraction : {0.0, 0.25, 0.5, 0.75, 1.0}) {
        page.js(
            R"JS(fraction => {
                const root = document.scrollingElement ?? document.documentElement;
                window.scrollTo({left:0,top:Math.max(0,root.scrollHeight-root.clientHeight)*fraction,behavior:'instant'});
            })JS",
            Json::array({fraction}));
        page.frames(5);

        Json raw = page.js(
            R"JS(() => {
                const root = document.scrollingElement ?? document.documentElement;
                return [Math.max(0,scrollY), Math.max(0,root.scrollHeight-root.clientHeight),
                    [...document.querySelectorAll('[data-scroll-chapter]')].map(el => [
                        el.getAttribute('data-scroll-chapter') || el.closest('[data-eu-id]')?.getAttribute('data-eu-id') || null,
                        el.getAttribute('data-scroll-progress')?.trim() ? Number(el.getAttribute('data-scroll-progress')) : null,
                    ])];
            })JS",
            Json::array({}));

        if (!raw.is_array() || raw.size() < 3) {
            throw VerifierError::probe("Scroll probe returned invalid payload");
        }
        double scroll_y = raw[0].double_or(0.0);
        extent = raw[1].double_or(0.0);

        std::map<std::string, double> chapters;
        if (raw[2].is_array()) {
            for (const auto& entry : raw[2].as_array()) {
                if (!entry.is_array() || entry.size() < 2) continue;
                const Json& ch_val = entry[0];
                const Json& prog_val = entry[1];
                std::string ch_dbg = ch_val.is_string() ? ch_val.as_string() : "null";
                if (!prog_val.is_number()) {
                    throw VerifierError::probe("Unmeasurable data-scroll-progress at chapter " + ch_dbg);
                }
                double progress = prog_val.as_double();
                if (!std::isfinite(progress) || progress < 0.0 || progress > 1.0) {
                    throw VerifierError::probe("Unmeasurable data-scroll-progress at chapter " + ch_dbg);
                }
                if (!ch_val.is_string() || ch_val.as_string().empty()) {
                    throw VerifierError::probe("Missing data-scroll-chapter ID");
                }
                const std::string& id = ch_val.as_string();
                expected.insert(id);
                if (!chapters.emplace(id, progress).second) {
                    throw VerifierError::probe("Duplicate scroll chapter " + id);
                }
            }
        }
        ScrollSample sample;
        sample.scroll_y = scroll_y;
        sample.chapters = std::move(chapters);
        samples.push_back(std::move(sample));
        scene.projection(page);
    }

    bool has_scroll_edge = false;
    for (const auto& edge : contract.edges) {
        if (edge.edge_type == CausalEdgeType::DrivesScrollProgress) {
            has_scroll_edge = true;
            break;
        }
    }
    if (expected.empty() && has_scroll_edge) {
        throw VerifierError::probe("No scroll progress chapters were available");
    }
    for (const auto& id : expected) {
        for (const auto& sample : samples) {
            if (sample.chapters.find(id) == sample.chapters.end()) {
                throw VerifierError::probe("Scroll chapter is missing from one or more samples: " + id);
            }
        }
    }

    bool monotonic = true;
    for (size_t i = 1; i < samples.size(); ++i) {
        if (samples[i].scroll_y < samples[i - 1].scroll_y) {
            monotonic = false;
            break;
        }
        for (const auto& id : expected) {
            if (samples[i].chapters.at(id) < samples[i - 1].chapters.at(id)) {
                monotonic = false;
                break;
            }
        }
        if (!monotonic) break;
    }

    const ScrollSample& last = samples.back();
    bool chapters_at_end = true;
    for (const auto& id : expected) {
        if (last.chapters.at(id) < 0.995) {
            chapters_at_end = false;
            break;
        }
    }
    bool reached_end = last.scroll_y >= extent - 1.0 &&
        (expected.empty() || (extent > 0.0 && chapters_at_end));

    ScrollProbeResult out;
    out.samples = std::move(samples);
    out.monotonic = monotonic;
    out.reached_end = reached_end;
    out.detail = "Document offsets and data-scroll-progress at 0/25/50/75/100%";
    return out;
}

bool measure_hidden_draws(Cdp& page) {
    bool result = false;
    std::exception_ptr err;
    try {
        page.probe("setStageHidden", Json::array({true}));
        page.frames(5);
        uint64_t before = read_webgl(page).draw_calls;
        page.frames(8);
        uint64_t after = read_webgl(page).draw_calls;
        result = (before == after);
    } catch (...) {
        err = std::current_exception();
    }
    std::exception_ptr reset_err;
    try {
        page.probe("setStageHidden", Json::array({false}));
    } catch (...) {
        reset_err = std::current_exception();
    }
    if (err) std::rethrow_exception(err);
    if (reset_err) std::rethrow_exception(reset_err);
    return result;
}

struct MotionSample {
    bool enabled = false;
    uint64_t animated = 0;
    std::vector<std::string> styles;
};

MotionSample read_motion(Cdp& page) {
    Json val = page.probe("measureMotion", Json::array({}));
    MotionSample m;
    m.enabled = val["enabled"].bool_or(false);
    m.animated = val["animated"].uint64_or(0);
    if (const Json* st = val.get("styles"); st && st->is_array()) {
        for (const auto& item : st->as_array()) {
            m.styles.push_back(item.string_or(""));
        }
    }
    return m;
}

bool measure_reduced_motion(Cdp& page) {
    page.reduced_motion(true);
    bool still = false;
    std::exception_ptr err;
    try {
        page.reload();
        size_t canvas_count = static_cast<size_t>(
            page.js("() => document.querySelectorAll('canvas').length", Json::array({})).uint64_or(0));
        bool canvas_moved = false;
        for (size_t idx = 0; idx < canvas_count; ++idx) {
            Json clip = page.js(
                R"JS(index => {
                    const canvas = document.querySelectorAll('canvas')[index];
                    if (!canvas?.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})) return null;
                    canvas.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
                    const {x,y,width,height} = canvas.getBoundingClientRect();
                    if (width <= 0 || height <= 0) return null;
                    const left = Math.max(x+scrollX,0), top = Math.max(y+scrollY,0);
                    return {x:left, y:top, width:width-Math.max(0,left-x-scrollX),
                        height:height-Math.max(0,top-y-scrollY),scale:1};
                })JS",
                Json::array({static_cast<uint64_t>(idx)}));
            if (clip.is_object()) {
                page.frames(4);
                auto before_png = page.screenshot(clip);
                page.frames(4);
                auto after_png = page.screenshot(clip);
                if (before_png != after_png) {
                    canvas_moved = true;
                    break;
                }
            }
        }
        if (!canvas_moved) {
            MotionSample before = read_motion(page);
            still = before.enabled && before.animated == 0;
            for (int i = 0; i < 3; ++i) {
                page.frames(4);
                MotionSample after = read_motion(page);
                still = still && after.enabled && after.animated == 0 && after.styles == before.styles;
            }
        }
    } catch (...) {
        err = std::current_exception();
    }
    std::exception_ptr reset_err;
    try {
        page.reduced_motion(false);
    } catch (...) {
        reset_err = std::current_exception();
    }
    if (err) std::rethrow_exception(err);
    if (reset_err) std::rethrow_exception(reset_err);
    return still;
}

struct ContextLoss {
    uint64_t observed_events = 0;
    bool fallback_visible = false;
    std::optional<double> fallback_ms;
};

void collect_scene(
    Cdp& page,
    const EUContractGraph& contract,
    RuntimeObservation& observation,
    Scene& scene) {
    page.reload();
    auto baseline = scene.webgl(page, observation);
    observation.scroll = record(
        observation, "scroll-monotonic", [&]() { return measure_scroll(page, contract, scene); });
    auto after_scroll = scene.webgl(page, observation);
    page.eval_js("window.scrollTo({top:0,left:0,behavior:'instant'})", true);
    page.frames(4);
    auto hidden = record(observation, "webgl-budget", [&]() { return measure_hidden_draws(page); });
    page.frames(4);
    auto before_loss = scene.webgl(page, observation);

    bool needs_webgl = false;
    for (const auto& node : contract.nodes) {
        if (node.rendered && node.spatial.has_value() &&
            (node.spatial->tier == SpatialTier::DomSynced3d ||
             node.spatial->tier == SpatialTier::ScrollStage3d)) {
            needs_webgl = true;
            break;
        }
    }

    auto lost = record(observation, "webgl-context-loss", [&]() -> ContextLoss {
        Json val = page.probe("triggerContextLost", Json::array({}));
        ContextLoss ev;
        ev.observed_events = val["observedEvents"].uint64_or(0);
        ev.fallback_visible = val["fallbackVisible"].bool_or(false);
        if (const Json* ms = val.get("fallbackMs"); ms && ms->is_number()) {
            ev.fallback_ms = ms->as_double();
        }
        if (before_loss.has_value() && before_loss->webgl_contexts > ev.observed_events) {
            throw VerifierError::probe("WebGL context did not deliver a context-loss event");
        }
        if (needs_webgl && ev.observed_events == 0) {
            throw VerifierError::probe("No live WebGL context to lose");
        }
        return ev;
    });

    auto reduced = record(
        observation, "reduced-motion", [&]() { return measure_reduced_motion(page); });

    bool needs_motion_craft =
        std::find(contract.active_domains.begin(), contract.active_domains.end(), DomainId::Motion) !=
        contract.active_domains.end();
    if (!needs_motion_craft) {
        for (const auto& node : contract.nodes) {
            for (const auto& a : node.assertions) {
                if (kaiwu::base::starts_with(a.rule_id, "M-")) {
                    needs_motion_craft = true;
                    break;
                }
            }
            if (needs_motion_craft) break;
        }
    }
    if (needs_motion_craft) {
        auto mc = record(observation, "motion-craft", [&]() -> MotionCraftProbe {
            page.reload();
            Json val = page.probe("measureMotionCraft", Json::array({}));
            MotionCraftProbe sample = kaiwu::contracts::from_json<MotionCraftProbe>(val);
            sample.reduced_motion_settled = reduced.value_or(false);
            return sample;
        });
        observation.motion_craft = mc.has_value()
            ? OptionalNullable<MotionCraftProbe>::present(std::move(*mc))
            : OptionalNullable<MotionCraftProbe>::null_val();
    }

    scene.validate(contract, observation);
    if (baseline.has_value() && after_scroll.has_value() && before_loss.has_value()) {
        WebGLProbeResult w;
        for (const auto& st : scene.stats) {
            w.active_contexts = (std::max)(w.active_contexts, st.active_contexts);
            w.max_draw_calls_per_frame = (std::max)(w.max_draw_calls_per_frame, st.max_draw_calls_per_frame);
            w.max_triangles_per_frame = (std::max)(w.max_triangles_per_frame, st.max_triangles_per_frame);
            w.undisposed_resources_delta = (std::max)(w.undisposed_resources_delta, st.detached_resources);
        }
        w.undisposed_resources_delta = (std::max)(
            w.undisposed_resources_delta,
            after_scroll->outstanding_resources - baseline->outstanding_resources);
        w.undisposed_resources_delta = (std::max)(
            w.undisposed_resources_delta,
            before_loss->outstanding_resources - baseline->outstanding_resources);
        w.paused_when_hidden = hidden.value_or(false);
        w.max_dom_sync_drift_px = scene.max_drift;
        w.context_lost_fallback_ms = lost.has_value() ? lost->fallback_ms : std::nullopt;
        w.context_lost_fallback_visible = lost.has_value() && lost->fallback_visible;
        w.reduced_motion_zeroed = reduced.value_or(false);
        w.telemetry_p95_frame_ms = percentile95(before_loss->frame_times_ms);
        observation.webgl = std::move(w);
    }
}

constexpr std::string_view kParameters =
    R"(input[type="range"],input[data-kaiwu-param],select[data-kaiwu-param])";
constexpr std::string_view kOutsideStyles = R"JS(scope => {
    if (!scope) throw Error('Missing or ambiguous component scope');
    return [...document.querySelectorAll('*')].filter(el => !scope.contains(el)).map(el =>
        Array.from(el.computedStyleMap(), ([name, values]) => [name, ...Array.from(values, String)].join('\0')).join('\n'));
})JS";

std::vector<std::string> json_to_strings(const Json& arr) {
    std::vector<std::string> out;
    if (arr.is_array()) {
        out.reserve(arr.size());
        for (const auto& item : arr.as_array()) {
            out.push_back(item.string_or(""));
        }
    }
    return out;
}

void set_extreme(Cdp& page, const interactions::Element& control, bool max) {
    std::string kind = control.eval(
        page,
        "el => el instanceof HTMLInputElement ? el.type : el.tagName.toLowerCase()",
        Json::array({})).string_or("");
    bool applied = false;
    if (kind == "range") {
        control.focus(page);
        interactions::press(page, max ? "End" : "Home");
        applied = control.eval(
            page,
            R"JS((input,max) => {
                const reference = input.cloneNode();
                reference.value = max ? input.max || '100' : input.min || '0';
                return input.valueAsNumber === reference.valueAsNumber;
            })JS",
            Json::array({max})).bool_or(false);
    } else if (kind == "checkbox") {
        if (!control.eval(page, "(el,max) => el.checked === max", Json::array({max})).bool_or(false)) {
            control.click(page);
        }
        applied = control.eval(page, "(el,max) => el.checked === max", Json::array({max})).bool_or(false);
    } else if (kind == "select") {
        applied = control.eval(
            page,
            R"JS((el,max) => {
                const enabled = [...el.options].filter(option => !option.matches(':disabled'));
                const option = enabled.at(max ? -1 : 0);
                if (!option || el.matches(':disabled')) return false;
                el.selectedIndex = option.index;
                el.dispatchEvent(new Event('input',{bubbles:true,composed:true}));
                el.dispatchEvent(new Event('change',{bubbles:true}));
                return el.selectedIndex === option.index;
            })JS",
            Json::array({max})).bool_or(false);
    } else {
        throw VerifierError::probe("Unsupported parameter control: " + kind);
    }
    if (!applied) {
        throw VerifierError::probe(kind + " did not reach its requested extremum");
    }
}

KitSliderProbeResult measure_kit(
    Cdp& page,
    const ViewportArgs& viewport_args,
    std::string_view id,
    std::string_view component_id) {
    auto scope = interactions::Element::bound(id);
    std::vector<KitSliderMeasurement> extremes_tested;
    uint64_t global_style_leaks = 0;

    for (SliderExtremum preset : {SliderExtremum::Default, SliderExtremum::Min, SliderExtremum::Max}) {
        size_t error_start = page.console_errors.size();
        page.reload();
        auto baseline = json_to_strings(scope.eval(page, kOutsideStyles, Json::array({})));
        size_t controls = static_cast<size_t>(scope.eval(
            page,
            "(scope,selector) => scope.querySelectorAll(selector).length",
            Json::array({std::string(kParameters)})).uint64_or(0));
        if (controls == 0) {
            throw VerifierError::probe("Component exposes no runtime parameter controls: " + std::string(id));
        }
        if (preset != SliderExtremum::Default) {
            for (size_t i = 0; i < controls; ++i) {
                set_extreme(page, scope.nth(kParameters, i), preset == SliderExtremum::Max);
            }
        }
        page.frames(5);
        auto styles = json_to_strings(scope.eval(page, kOutsideStyles, Json::array({})));
        size_t common = (std::min)(styles.size(), baseline.size());
        size_t changes = (styles.size() > baseline.size())
            ? (styles.size() - baseline.size())
            : (baseline.size() - styles.size());
        for (size_t i = 0; i < common; ++i) {
            if (styles[i] != baseline[i]) ++changes;
        }
        global_style_leaks = (std::max)(global_style_leaks, static_cast<uint64_t>(changes));
        auto viewport = viewport_args.sample(page, Viewport::Mobile);
        uint64_t errors = static_cast<uint64_t>(page.console_errors.size() - error_start);

        KitSliderMeasurement m;
        m.preset = preset;
        m.console_errors = errors;
        m.overflow_px = viewport.horizontal_overflow_px;
        m.passed = viewport.horizontal_overflow_px == 0.0 &&
            viewport.defensive_microcopy_hits.empty() &&
            changes == 0 &&
            errors == 0;
        extremes_tested.push_back(std::move(m));
    }

    KitSliderProbeResult res;
    res.component_id = std::string(component_id);
    res.extremes_tested = std::move(extremes_tested);
    res.global_style_leaks = global_style_leaks;
    return res;
}

void collect_kit(
    Cdp& page,
    const EUContractGraph& contract,
    RuntimeObservation& observation,
    const ViewportArgs& viewport_args) {
    page.reduced_motion(true);
    page.resize(kViewports[2]);
    bool sampled = false;
    std::exception_ptr err;
    try {
        for (const auto& node : contract.nodes) {
            if (!node.rendered || !node.component_ref.has_value()) continue;
            sampled = true;
            if (auto res = record(observation, "kit-extremes", [&]() {
                    return measure_kit(page, viewport_args, node.id, node.component_ref->registry_id);
                })) {
                observation.kit_probes.push_back(std::move(*res));
            }
        }
        if (!sampled) {
            mark_missing(
                observation, "kit-extremes", "No rendered component references for parameter extremes");
        }
    } catch (...) {
        err = std::current_exception();
    }
    page.reduced_motion(false);
    if (err) std::rethrow_exception(err);
}

} // namespace

void exercise(
    Cdp& page,
    const VerifyRunOptions& options,
    RuntimeObservation& observation,
    const reuse::ReusePlan* plan) {
    const EUContractGraph& contract = options.contract;
    ViewportArgs viewport_args(contract);

    std::vector<std::string> locked_ids;
    std::vector<std::string> required_locked_ids;
    for (const auto& node : contract.nodes) {
        if (node.mutable_policy == Mutability::Locked) {
            locked_ids.push_back(node.id);
            if (node.rendered) required_locked_ids.push_back(node.id);
        }
    }

    Scene scene;
    page.reload();
    observation.visual_composition = std::vector<VisualCompositionProbe>{};
    observation.locked_geometry = std::vector<LockedGeometrySnapshot>{};

    for (const Breakpoint& viewport : kViewports) {
        page.resize(viewport);
        page.frames(4);
        try {
            auto measured = viewport_args.sample(page, viewport.name);
            mark_executed(observation, "viewport-layout");
            mark_executed(observation, "token-computed");
            observation.viewports.push_back(std::move(measured));
        } catch (const std::exception& ex) {
            mark_missing(observation, "viewport-layout", ex.what());
            mark_missing(observation, "token-computed", ex.what());
        }

        if (auto comp = record(observation, "visual-composition", [&]() {
                Json val = page.probe(
                    "measureVisualComposition",
                    Json::array({std::string(kaiwu::contracts::to_string(viewport.name))}));
                return kaiwu::contracts::from_json<VisualCompositionProbe>(val);
            })) {
            observation.visual_composition->push_back(std::move(*comp));
        }

        if (auto geom = record(observation, "locked-geometry", [&]() {
                return measure_geometry(page, viewport.name, locked_ids);
            })) {
            observation.locked_geometry->push_back(std::move(*geom));
        }

        if (viewport.name == Viewport::Desktop) {
            auto vc = record(observation, "visual-contrast", [&]() {
                Json val = page.probe("measureVisualContrast", Json::array({}));
                return kaiwu::contracts::from_json<VisualContrastProbe>(val);
            });
            observation.visual_contrast = vc.has_value()
                ? OptionalNullable<VisualContrastProbe>::present(std::move(*vc))
                : OptionalNullable<VisualContrastProbe>::null_val();
        }

        if (plan == nullptr) {
            scene.webgl(page, observation);
            scene.projection(page);
        }
    }

    bool reused = (plan != nullptr) && reuse::apply(observation, *plan, required_locked_ids);
    if (plan != nullptr && !reused) {
        page.resize(kViewports[0]);
        page.reload();
        for (const Breakpoint& viewport : kViewports) {
            page.resize(viewport);
            page.frames(4);
            scene.webgl(page, observation);
            scene.projection(page);
        }
    }

    page.resize(kViewports[0]);
    if (!reused || (plan != nullptr && plan->replay_interactions)) {
        replay_interactions(page, contract, observation, reused ? nullptr : &scene);
    }
    if (!reused) {
        collect_scene(page, contract, observation, scene);
    }
    if (options.include_kit_slider_extremes) {
        collect_kit(page, contract, observation, viewport_args);
    }
}

} // namespace kaiwu::verifier::probes
