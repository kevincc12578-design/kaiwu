#include "server/payload.hpp"
#include "server/backend.hpp"

#include "base/json.hpp"
#include "contracts/contract.hpp"
#include "contracts/epistemic.hpp"
#include "contracts/eu_level.hpp"
#include "contracts/policy.hpp"
#include "contracts/protocol.hpp"
#include "contracts/semantics.hpp"

#include <cmath>
#include <cstdint>
#include <limits>
#include <optional>
#include <set>
#include <string>
#include <string_view>

namespace kaiwu::server::payload {
namespace {

using kaiwu::base::Json;

// Match JS String.prototype.trim() (including UTF-8 BOM U+FEFF and Unicode whitespace, excluding U+0085).
bool is_js_trim_cp(uint32_t cp) {
    if (cp == 0xFEFF) return true;
    if (cp == 0x09 || cp == 0x0A || cp == 0x0B || cp == 0x0C || cp == 0x0D || cp == 0x20) return true;
    if (cp == 0xA0 || cp == 0x1680 || (cp >= 0x2000 && cp <= 0x200A) ||
        cp == 0x2028 || cp == 0x2029 || cp == 0x202F || cp == 0x205F || cp == 0x3000) {
        return true;
    }
    return false;
}

std::pair<uint32_t, size_t> decode_utf8_at(std::string_view s, size_t i) {
    unsigned char c = static_cast<unsigned char>(s[i]);
    if (c < 0x80) return {c, 1};
    if ((c & 0xE0) == 0xC0 && i + 1 < s.size()) {
        uint32_t cp = ((c & 0x1Fu) << 6) | (static_cast<unsigned char>(s[i + 1]) & 0x3Fu);
        return {cp, 2};
    }
    if ((c & 0xF0) == 0xE0 && i + 2 < s.size()) {
        uint32_t cp = ((c & 0x0Fu) << 12) |
                      ((static_cast<unsigned char>(s[i + 1]) & 0x3Fu) << 6) |
                      (static_cast<unsigned char>(s[i + 2]) & 0x3Fu);
        return {cp, 3};
    }
    if ((c & 0xF8) == 0xF0 && i + 3 < s.size()) {
        uint32_t cp = ((c & 0x07u) << 18) |
                      ((static_cast<unsigned char>(s[i + 1]) & 0x3Fu) << 12) |
                      ((static_cast<unsigned char>(s[i + 2]) & 0x3Fu) << 6) |
                      (static_cast<unsigned char>(s[i + 3]) & 0x3Fu);
        return {cp, 4};
    }
    return {0xFFFD, 1};
}

std::string_view trim_js(std::string_view s) {
    size_t start = 0;
    while (start < s.size()) {
        auto [cp, len] = decode_utf8_at(s, start);
        if (!is_js_trim_cp(cp)) break;
        start += len;
    }
    size_t end = s.size();
    while (end > start) {
        // Walk back to UTF-8 lead byte.
        size_t lead = end - 1;
        while (lead > start && (static_cast<unsigned char>(s[lead]) & 0xC0) == 0x80) {
            --lead;
        }
        auto [cp, len] = decode_utf8_at(s, lead);
        if (lead + len != end || !is_js_trim_cp(cp)) break;
        end = lead;
    }
    return s.substr(start, end - start);
}

size_t utf16_code_units(std::string_view utf8) {
    size_t units = 0;
    size_t i = 0;
    while (i < utf8.size()) {
        auto [cp, len] = decode_utf8_at(utf8, i);
        units += (cp > 0xFFFF) ? 2 : 1;
        i += len;
    }
    return units;
}

Json parse_body_json(std::string_view raw_body) {
    std::string_view trimmed = trim_js(raw_body);
    if (trimmed.empty()) {
        return Json::object({});
    }
    std::string err;
    auto parsed = kaiwu::base::try_parse_json(trimmed, &err);
    if (!parsed.has_value()) {
        throw ServerApiError(400, "INVALID_JSON", "Request body must be valid JSON.");
    }
    return std::move(*parsed);
}

struct ValidationFail {};

[[noreturn]] void fail() {
    throw ValidationFail{};
}

const kaiwu::base::JsonObject& require_object(const Json& j) {
    if (!j.is_object()) fail();
    return j.as_object();
}

void deny_unknown(const kaiwu::base::JsonObject& obj, const std::set<std::string_view>& allowed) {
    for (const auto& [k, _] : obj) {
        if (allowed.find(k) == allowed.end()) fail();
    }
}

std::string require_text(const Json& j, size_t min_u16, size_t max_u16 = (std::numeric_limits<size_t>::max)()) {
    if (!j.is_string()) fail();
    size_t len = utf16_code_units(j.as_string());
    if (len < min_u16 || len > max_u16) fail();
    return j.as_string();
}

std::string require_field_text(
    const kaiwu::base::JsonObject& obj,
    std::string_view key,
    size_t min_u16,
    size_t max_u16 = (std::numeric_limits<size_t>::max)()) {
    const Json* v = obj.get(key);
    if (!v) fail();
    return require_text(*v, min_u16, max_u16);
}

bool require_field_bool(const kaiwu::base::JsonObject& obj, std::string_view key) {
    const Json* v = obj.get(key);
    if (!v || !v->is_bool()) fail();
    return v->as_bool();
}

Json require_nullable_string(const kaiwu::base::JsonObject& obj, std::string_view key) {
    const Json* v = obj.get(key);
    if (!v) fail();
    if (v->is_null()) return Json::null();
    if (v->is_string()) return *v;
    fail();
}

Json validate_string_array(const Json& j, size_t min_u16 = 0, size_t min_items = 0, size_t max_items = (std::numeric_limits<size_t>::max)()) {
    if (!j.is_array()) fail();
    if (j.size() < min_items || j.size() > max_items) fail();
    Json out = Json::array({});
    for (const auto& item : j.as_array()) {
        out.push_back(require_text(item, min_u16));
    }
    return out;
}

Json validate_param_value(const Json& j) {
    if (j.is_string() || j.is_bool() || j.is_number()) return j;
    fail();
}

Json validate_param_map(const Json& j) {
    const auto& obj = require_object(j);
    Json out = Json::object({});
    for (const auto& [k, v] : obj) {
        out[k] = validate_param_value(v);
    }
    return out;
}

Json validate_atom_value(const Json& j) {
    if (j.is_string() || j.is_bool() || j.is_number() || j.is_object()) return j;
    fail();
}

Json validate_assertion_value(const Json& j) {
    if (j.is_string() || j.is_bool() || j.is_number()) return j;
    if (j.is_array()) {
        Json out = Json::array({});
        for (const auto& item : j.as_array()) {
            if (!item.is_string()) fail();
            out.push_back(item);
        }
        return out;
    }
    fail();
}

template <typename EnumT>
Json validate_enum(const Json& j) {
    try {
        EnumT v = kaiwu::contracts::from_json<EnumT>(j);
        return kaiwu::contracts::to_json(v);
    } catch (...) {
        fail();
    }
}

Json validate_positive_number(const Json& j) {
    if (!j.is_number()) fail();
    double d = j.as_double();
    if (!(d > 0.0) || !std::isfinite(d)) fail();
    return j;
}

Json validate_positive_integer(const Json& j) {
    validate_positive_number(j);
    if (j.is_uint64()) return j;
    if (j.is_int64()) {
        int64_t v = j.as_int64();
        if (v <= 0) fail();
        return Json(static_cast<uint64_t>(v));
    }
    double d = j.as_double();
    if (std::floor(d) != d) fail();
    if (d < static_cast<double>((std::numeric_limits<uint64_t>::max)())) {
        return Json(static_cast<uint64_t>(d));
    }
    return j;
}

Json validate_unit_interval(const Json& j) {
    if (!j.is_number()) fail();
    double d = j.as_double();
    if (!std::isfinite(d) || d < 0.0 || d > 1.0) fail();
    return j;
}

Json validate_epistemic_lineage(const Json& j) {
    const auto& obj = require_object(j);
    if (!obj.contains("sourceRefs") || !obj.contains("parentRefs") || !obj.contains("ruleRevRefs")) fail();
    return Json::object({
        {"sourceRefs", validate_string_array(obj.at("sourceRefs"))},
        {"parentRefs", validate_string_array(obj.at("parentRefs"))},
        {"operatorRef", require_field_text(obj, "operatorRef", 1)},
        {"ruleRevRefs", validate_string_array(obj.at("ruleRevRefs"))},
        {"baseSnapshotRev", require_field_text(obj, "baseSnapshotRev", 1)},
    });
}

Json validate_epistemic(const Json& j) {
    const auto& obj = require_object(j);
    if (!obj.contains("origin") || !obj.contains("validation") || !obj.contains("lineage")) fail();
    return Json::object({
        {"origin", validate_enum<kaiwu::contracts::EpistemicOrigin>(obj.at("origin"))},
        {"validation", validate_enum<kaiwu::contracts::EpistemicValidation>(obj.at("validation"))},
        {"lineage", validate_epistemic_lineage(obj.at("lineage"))},
    });
}

Json validate_fsm(const Json& j) {
    const auto& obj = require_object(j);
    if (!obj.contains("states") || !obj.contains("transitions")) fail();
    const Json& trans_j = obj.at("transitions");
    if (!trans_j.is_array()) fail();
    Json transitions = Json::array({});
    for (const auto& item : trans_j.as_array()) {
        const auto& to = require_object(item);
        if (!to.contains("causalEdge")) fail();
        Json tr = Json::object({
            {"on", require_field_text(to, "on", 1)},
            {"target", require_field_text(to, "target", 1)},
            {"causalEdge", validate_enum<kaiwu::contracts::CausalEdgeType>(to.at("causalEdge"))},
            {"targetEuId", require_field_text(to, "targetEuId", 1)},
        });
        if (const Json* guard = to.get("guard")) {
            if (!guard->is_string()) fail();
            tr["guard"] = *guard;
        }
        transitions.push_back(std::move(tr));
    }
    return Json::object({
        {"initial", require_field_text(obj, "initial", 1)},
        {"states", validate_string_array(obj.at("states"), 1, 1)},
        {"transitions", std::move(transitions)},
    });
}

Json validate_scroll_anchor(const Json& j) {
    const auto& obj = require_object(j);
    if (!obj.contains("range") || !obj.contains("drive")) fail();
    const Json& rng = obj.at("range");
    if (!rng.is_array() || rng.size() != 2) fail();
    return Json::object({
        {"chapterId", require_field_text(obj, "chapterId", 1)},
        {"range", Json::array({validate_unit_interval(rng[0]), validate_unit_interval(rng[1])})},
        {"drive", validate_enum<kaiwu::contracts::ScrollDrive>(obj.at("drive"))},
    });
}

Json validate_spatial(const Json& j) {
    const auto& obj = require_object(j);
    if (!obj.contains("tier")) fail();
    Json out = Json::object({
        {"tier", validate_enum<kaiwu::contracts::SpatialTier>(obj.at("tier"))},
        {"a11yMirror", require_field_bool(obj, "a11yMirror")},
    });
    if (const Json* sa = obj.get("scrollAnchor")) out["scrollAnchor"] = validate_scroll_anchor(*sa);
    if (const Json* md = obj.get("maxDrawCalls")) out["maxDrawCalls"] = validate_positive_integer(*md);
    if (const Json* mt = obj.get("maxTriangles")) out["maxTriangles"] = validate_positive_integer(*mt);
    if (const Json* ms = obj.get("maxSyncDriftPx")) out["maxSyncDriftPx"] = validate_positive_number(*ms);
    if (const Json* rt = obj.get("renderBudgetTier")) {
        out["renderBudgetTier"] = validate_enum<kaiwu::contracts::RenderBudgetTier>(*rt);
    }
    return out;
}

Json validate_component_ref(const Json& j) {
    const auto& obj = require_object(j);
    if (!obj.contains("paramOverrides")) fail();
    return Json::object({
        {"registryId", require_field_text(obj, "registryId", 1)},
        {"versionRange", require_field_text(obj, "versionRange", 1)},
        {"variant", require_field_text(obj, "variant", 1)},
        {"paramOverrides", validate_param_map(obj.at("paramOverrides"))},
    });
}

Json validate_assertions(const Json& j) {
    if (!j.is_array()) fail();
    Json out = Json::array({});
    for (const auto& item : j.as_array()) {
        const auto& obj = require_object(item);
        if (!obj.contains("params")) fail();
        const auto& pm = require_object(obj.at("params"));
        Json params = Json::object({});
        for (const auto& [k, v] : pm) {
            params[k] = validate_assertion_value(v);
        }
        out.push_back(Json::object({
            {"ruleId", require_field_text(obj, "ruleId", 1)},
            {"params", std::move(params)},
        }));
    }
    return out;
}

Json validate_content_brief(const Json& j) {
    const auto& obj = require_object(j);
    Json out = Json::object({
        {"intent", require_field_text(obj, "intent", 4)},
        {"domainEntities", obj.contains("domainEntities")
            ? validate_string_array(obj.at("domainEntities"), 1)
            : Json::array({})},
        {"density", obj.contains("density")
            ? validate_enum<kaiwu::contracts::ContentDensity>(obj.at("density"))
            : Json("editorial")},
        {"visualPriority", obj.contains("visualPriority")
            ? validate_enum<kaiwu::contracts::VisualPriority>(obj.at("visualPriority"))
            : Json("primary")},
    });
    if (const Json* dbk = obj.get("dataBindingKey")) out["dataBindingKey"] = require_text(*dbk, 1);
    if (const Json* lr = obj.get("lockRationale")) out["lockRationale"] = require_text(*lr, 4);
    if (const Json* un = obj.get("upgradeNotes")) out["upgradeNotes"] = require_text(*un, 4);
    return out;
}

Json validate_node(const Json& j) {
    const auto& obj = require_object(j);
    if (!obj.contains("level") || !obj.contains("childrenIds") || !obj.contains("mutable") ||
        !obj.contains("atomRefs") || !obj.contains("epistemic") || !obj.contains("assertions")) {
        fail();
    }
    Json out = Json::object({
        {"id", require_field_text(obj, "id", 1)},
        {"name", require_field_text(obj, "name", 1)},
        {"level", validate_enum<kaiwu::contracts::EULevel>(obj.at("level"))},
        {"parentId", require_nullable_string(obj, "parentId")},
        {"childrenIds", validate_string_array(obj.at("childrenIds"))},
        {"nodeKind", require_field_text(obj, "nodeKind", 1)},
        {"role", require_field_text(obj, "role", 1)},
        {"templateSlot", require_nullable_string(obj, "templateSlot")},
        {"rendered", require_field_bool(obj, "rendered")},
        {"mutable", validate_enum<kaiwu::contracts::Mutability>(obj.at("mutable"))},
        {"atomRefs", validate_string_array(obj.at("atomRefs"))},
        {"epistemic", validate_epistemic(obj.at("epistemic"))},
        {"assertions", validate_assertions(obj.at("assertions"))},
    });
    if (const Json* fsm = obj.get("fsm")) out["fsm"] = validate_fsm(*fsm);
    if (const Json* sp = obj.get("spatial")) out["spatial"] = validate_spatial(*sp);
    if (const Json* cr = obj.get("componentRef")) out["componentRef"] = validate_component_ref(*cr);
    if (const Json* cb = obj.get("contentBrief")) out["contentBrief"] = validate_content_brief(*cb);
    return out;
}

Json validate_node_partial(const Json& j) {
    const auto& obj = require_object(j);
    deny_unknown(obj, {"name", "role", "componentRef", "fsm", "spatial", "assertions", "atomRefs"});
    Json out = Json::object({});
    if (const Json* v = obj.get("name")) out["name"] = require_text(*v, 1);
    if (const Json* v = obj.get("role")) out["role"] = require_text(*v, 1);
    if (const Json* v = obj.get("componentRef")) out["componentRef"] = validate_component_ref(*v);
    if (const Json* v = obj.get("fsm")) out["fsm"] = validate_fsm(*v);
    if (const Json* v = obj.get("spatial")) out["spatial"] = validate_spatial(*v);
    if (const Json* v = obj.get("assertions")) out["assertions"] = validate_assertions(*v);
    if (const Json* v = obj.get("atomRefs")) out["atomRefs"] = validate_string_array(*v);
    return out;
}

Json validate_replay_step(const Json& j) {
    const auto& obj = require_object(j);
    if (!obj.contains("action")) fail();
    Json out = Json::object({
        {"action", validate_enum<kaiwu::contracts::ReplayAction>(obj.at("action"))},
    });
    if (const Json* v = obj.get("selector")) out["selector"] = require_text(*v, 1);
    if (const Json* v = obj.get("inputValue")) {
        if (!v->is_string()) fail();
        out["inputValue"] = *v;
    }
    if (const Json* v = obj.get("key")) {
        if (!v->is_string()) fail();
        out["key"] = *v;
    }
    if (const Json* v = obj.get("dragDelta")) {
        const auto& dd = require_object(*v);
        const Json* dx = dd.get("dx");
        const Json* dy = dd.get("dy");
        if (!dx || !dy || !dx->is_number() || !dy->is_number()) fail();
        out["dragDelta"] = Json::object({{"dx", *dx}, {"dy", *dy}});
    }
    if (const Json* v = obj.get("expectAttr")) out["expectAttr"] = require_text(*v, 1);
    if (const Json* v = obj.get("expectAttrValue")) {
        if (!v->is_string()) fail();
        out["expectAttrValue"] = *v;
    }
    if (const Json* v = obj.get("expectTextDelta")) {
        if (!v->is_bool()) fail();
        out["expectTextDelta"] = *v;
    }
    return out;
}

Json validate_replay_plan(const Json& j) {
    const auto& obj = require_object(j);
    const Json* steps_j = obj.get("steps");
    if (!steps_j || !steps_j->is_array() || steps_j->size() < 1 || steps_j->size() > 8) fail();
    Json steps = Json::array({});
    for (const auto& s : steps_j->as_array()) {
        steps.push_back(validate_replay_step(s));
    }
    return Json::object({{"steps", std::move(steps)}});
}

Json validate_edge(const Json& j) {
    const auto& obj = require_object(j);
    if (!obj.contains("edgeType")) fail();
    Json out = Json::object({
        {"edgeId", require_field_text(obj, "edgeId", 1)},
        {"edgeType", validate_enum<kaiwu::contracts::CausalEdgeType>(obj.at("edgeType"))},
        {"sourceEuId", require_field_text(obj, "sourceEuId", 1)},
        {"targetEuId", require_field_text(obj, "targetEuId", 1)},
        {"label", require_field_text(obj, "label", 1)},
        {"evidenceRef", require_nullable_string(obj, "evidenceRef")},
    });
    if (const Json* rp = obj.get("replayPlan")) {
        out["replayPlan"] = validate_replay_plan(*rp);
    }
    return out;
}

} // namespace

Json parse_verify_body(std::string_view raw_body) {
    Json val = parse_body_json(raw_body);
    try {
        const auto& obj = require_object(val);
        deny_unknown(obj, {"forceRebuild", "policyId"});
        Json out = Json::object({});
        if (const Json* fr = obj.get("forceRebuild")) {
            if (!fr->is_bool()) fail();
            out["forceRebuild"] = *fr;
        }
        if (const Json* pid = obj.get("policyId")) {
            out["policyId"] = validate_enum<kaiwu::contracts::PolicyId>(*pid);
        }
        return out;
    } catch (const ValidationFail&) {
        throw ServerApiError(400, "INVALID_VERIFY_BODY", "Verify payload failed validation.");
    }
}

Json parse_visual_review_body(std::string_view raw_body) {
    Json val = parse_body_json(raw_body);
    try {
        const auto& obj = require_object(val);
        deny_unknown(obj, {"expectedRevision", "status", "reviewer", "notes"});
        std::string exp_rev = require_field_text(obj, "expectedRevision", 1);
        const Json* st = obj.get("status");
        if (!st || !st->is_string() ||
            (st->as_string() != "SIGNED_OFF" && st->as_string() != "REJECTED")) {
            fail();
        }
        std::string reviewer = require_field_text(obj, "reviewer", 1, 64);
        std::string notes;
        if (const Json* n = obj.get("notes")) {
            notes = require_text(*n, 0, 500);
        }
        return Json::object({
            {"expectedRevision", std::move(exp_rev)},
            {"status", st->as_string()},
            {"reviewer", std::move(reviewer)},
            {"notes", std::move(notes)},
        });
    } catch (const ValidationFail&) {
        throw ServerApiError(
            400,
            "INVALID_VISUAL_REVIEW_BODY",
            "Visual review request body failed schema validation.");
    }
}

Json parse_assumptions_body(std::string_view raw_body) {
    Json val = parse_body_json(raw_body);
    try {
        const auto& obj = require_object(val);
        deny_unknown(obj, {"action", "assumptionId", "expectedRevision"});
        const Json* act = obj.get("action");
        if (!act || !act->is_string() ||
            (act->as_string() != "confirm" && act->as_string() != "confirm_all" && act->as_string() != "reset")) {
            fail();
        }
        std::string exp_rev = require_field_text(obj, "expectedRevision", 1);
        Json out = Json::object({
            {"action", act->as_string()},
            {"expectedRevision", std::move(exp_rev)},
        });
        if (const Json* aid = obj.get("assumptionId")) {
            out["assumptionId"] = require_text(*aid, 1);
        }
        return out;
    } catch (const ValidationFail&) {
        throw ServerApiError(
            400,
            "INVALID_ASSUMPTION_BODY",
            "Assumption request body failed validation.");
    }
}

Json parse_export_body(std::string_view raw_body) {
    Json val = parse_body_json(raw_body);
    try {
        const auto& obj = require_object(val);
        deny_unknown(obj, {"projectId", "componentId", "paramOverrides", "target"});
        const Json* target = obj.get("target");
        if (!target || !target->is_string() ||
            (target->as_string() != "react-source" && target->as_string() != "single-file-html")) {
            fail();
        }
        Json out = Json::object({});
        if (const Json* pid = obj.get("projectId")) out["projectId"] = require_text(*pid, 1);
        if (const Json* cid = obj.get("componentId")) out["componentId"] = require_text(*cid, 1);
        if (const Json* po = obj.get("paramOverrides")) out["paramOverrides"] = validate_param_map(*po);
        out["target"] = target->as_string();
        return out;
    } catch (const ValidationFail&) {
        throw ServerApiError(
            400,
            "INVALID_EXPORT_INPUT",
            "Export request body failed schema validation.");
    }
}

Json parse_patch_body(std::string_view raw_body) {
    Json val = parse_body_json(raw_body);
    try {
        const auto& obj = require_object(val);
        std::string pid = require_field_text(obj, "projectId", 1);
        if (!kaiwu::contracts::is_valid_project_id(pid)) fail();

        std::string exp_rev = require_field_text(obj, "expectedBaseRevision", 1);
        if (!obj.contains("writeSet") || !obj.contains("impactRefs") ||
            !obj.contains("advisoryReferences") || !obj.contains("nodePatches") ||
            !obj.contains("atomPatches")) {
            fail();
        }

        Json write_set = validate_string_array(obj.at("writeSet"), 1);
        Json impact_refs = validate_string_array(obj.at("impactRefs"), 0);

        const Json& adv_j = obj.at("advisoryReferences");
        if (!adv_j.is_array()) fail();
        Json adv_out = Json::array({});
        for (const auto& item : adv_j.as_array()) {
            const auto& ao = require_object(item);
            if (!ao.contains("role") || !ao.contains("binding")) fail();
            adv_out.push_back(Json::object({
                {"refId", require_field_text(ao, "refId", 1)},
                {"role", validate_enum<kaiwu::contracts::AdvisoryRole>(ao.at("role"))},
                {"binding", validate_enum<kaiwu::contracts::ReferenceBinding>(ao.at("binding"))},
            }));
        }

        const Json& np_j = obj.at("nodePatches");
        if (!np_j.is_array()) fail();
        Json np_out = Json::array({});
        for (const auto& item : np_j.as_array()) {
            const auto& no = require_object(item);
            if (!no.contains("op")) fail();
            Json np = Json::object({
                {"op", validate_enum<kaiwu::contracts::PatchOperation>(no.at("op"))},
                {"nodeId", require_field_text(no, "nodeId", 1)},
            });
            if (const Json* node = no.get("node")) np["node"] = validate_node(*node);
            if (const Json* partial = no.get("partial")) np["partial"] = validate_node_partial(*partial);
            np_out.push_back(std::move(np));
        }

        const Json& ap_j = obj.at("atomPatches");
        if (!ap_j.is_array()) fail();
        Json ap_out = Json::array({});
        for (const auto& item : ap_j.as_array()) {
            const auto& ao = require_object(item);
            if (!ao.contains("section") || !ao.contains("value")) fail();
            ap_out.push_back(Json::object({
                {"section", validate_enum<kaiwu::contracts::AtomSection>(ao.at("section"))},
                {"atomId", require_field_text(ao, "atomId", 1)},
                {"value", validate_atom_value(ao.at("value"))},
            }));
        }

        Json style_out = Json::array({});
        if (const Json* sp_j = obj.get("stylePatches")) {
            if (!sp_j->is_array()) fail();
            for (const auto& item : sp_j->as_array()) {
                const auto& so = require_object(item);
                style_out.push_back(Json::object({
                    {"targetEuId", require_field_text(so, "targetEuId", 1)},
                    {"css", require_field_text(so, "css", 1, 32768)},
                }));
            }
        }

        Json edge_out = Json::array({});
        if (const Json* ep_j = obj.get("edgePatches")) {
            if (!ep_j->is_array()) fail();
            for (const auto& item : ep_j->as_array()) {
                const auto& eo = require_object(item);
                if (!eo.contains("op")) fail();
                Json ep = Json::object({
                    {"op", validate_enum<kaiwu::contracts::PatchOperation>(eo.at("op"))},
                    {"edgeId", require_field_text(eo, "edgeId", 1)},
                });
                if (const Json* edge = eo.get("edge")) ep["edge"] = validate_edge(*edge);
                edge_out.push_back(std::move(ep));
            }
        }

        Json out = Json::object({
            {"projectId", std::move(pid)},
            {"expectedBaseRevision", std::move(exp_rev)},
            {"writeSet", std::move(write_set)},
            {"impactRefs", std::move(impact_refs)},
            {"advisoryReferences", std::move(adv_out)},
            {"nodePatches", std::move(np_out)},
            {"atomPatches", std::move(ap_out)},
            {"stylePatches", std::move(style_out)},
            {"edgePatches", std::move(edge_out)},
        });
        if (const Json* role = obj.get("actorRole")) {
            out["actorRole"] = validate_enum<kaiwu::contracts::PatchActorRole>(*role);
        }
        return out;
    } catch (const ValidationFail&) {
        throw ServerApiError(400, "INVALID_PATCH_BODY", "ChangeInputEU failed validation.");
    }
}

} // namespace kaiwu::server::payload
