#include "kernel/operators.hpp"
#include "kernel/model.hpp"

#include <algorithm>
#include <cmath>
#include <unordered_map>
#include <unordered_set>

namespace kaiwu::kernel {

using namespace kaiwu::contracts;
using kaiwu::base::Json;

Json to_json(const PatchOutput& out) {
    auto str_arr = [](const std::vector<std::string>& vec) {
        Json::Array a;
        a.reserve(vec.size());
        for (const auto& s : vec) a.emplace_back(s);
        return Json(std::move(a));
    };
    Json obj = Json::object({
        {"nextContract", kaiwu::contracts::to_json(out.next_contract)},
        {"deltaLedger", kaiwu::contracts::to_json(out.delta_ledger)},
        {"impactedNodeIds", str_arr(out.impacted_node_ids)},
        {"invalidatedAssumptionIds", str_arr(out.invalidated_assumption_ids)},
    });
    if (out.scoped_patch_css.has_value()) {
        obj["scopedPatchCss"] = *out.scoped_patch_css;
    }
    if (out.scoped_patch_digest.has_value()) {
        obj["scopedPatchDigest"] = *out.scoped_patch_digest;
    }
    return obj;
}

namespace detail {

KernelError opaque_violation(const std::vector<std::string>& ids) {
    return KernelError(OPAQUE_REGION_VIOLATION, "Opaque artifact references are protected.")
        .with_ids(ids);
}

bool scoped_css_binding_allowed(const EUContractGraph& contract) {
    for (const auto& ref : contract.opaque_artifact_refs) {
        if (ref == SCOPED_CSS_EVIDENCE_ID || ref == SCOPED_CSS_SOURCE_REF) {
            return false;
        }
    }
    for (const auto& node : contract.nodes) {
        if (node.mutable_policy == Mutability::Locked) {
            for (const auto& ref : node.atom_refs) {
                if (ref == SCOPED_CSS_EVIDENCE_ID) return false;
            }
        }
    }
    auto it = contract.atoms.evidence.find(std::string(SCOPED_CSS_EVIDENCE_ID));
    if (it != contract.atoms.evidence.end()) {
        const auto& ev = it->second;
        if (!(ev.atom_id == SCOPED_CSS_EVIDENCE_ID &&
              ev.source_ref == SCOPED_CSS_SOURCE_REF &&
              ev.kind == EvidenceKind::AstStatic &&
              ev.used_by.empty())) {
            return false;
        }
    }
    return true;
}

} // namespace detail

namespace {

KernelError locked_violation(const std::vector<std::string>& ids) {
    return KernelError(LOCKED_NODE_VIOLATION, "The change would modify a protected EU field.")
        .with_ids(ids);
}

KernelError scope_violation(std::string message, const std::vector<std::string>& ids) {
    return KernelError(WRITE_SET_OUT_OF_BOUNDS, std::move(message)).with_ids(ids);
}

void downgrade(EpistemicState& epistemic) {
    if (epistemic.validation == EpistemicValidation::Verified) {
        epistemic.validation = EpistemicValidation::Pending;
    }
}

std::vector<std::string>* atom_uses_mut(AtomRegistry& atoms, const std::string& reference) {
    if (auto it = atoms.evidence.find(reference); it != atoms.evidence.end()) {
        return &it->second.used_by;
    }
    std::array<std::map<std::string, AtomEntry>*, 6> sections = {
        &atoms.narrative,
        &atoms.spatial3d,
        &atoms.motion,
        &atoms.layout,
        &atoms.typography,
        &atoms.surface,
    };
    for (auto* sec : sections) {
        if (auto it = sec->find(reference); it != sec->end()) {
            return &it->second.used_by;
        }
    }
    return nullptr;
}

std::vector<std::string> opaque_refs(
    const std::unordered_set<std::string_view>& opaque,
    const EUContractNode& node) {
    std::vector<std::string> refs;
    if (opaque.count(node.id) > 0) refs.push_back(node.id);
    for (const auto& r : node.atom_refs) {
        if (opaque.count(r) > 0) refs.push_back(r);
    }
    for (const auto& r : node.epistemic.lineage.source_refs) {
        if (opaque.count(r) > 0) refs.push_back(r);
    }
    return refs;
}

void reject_opaque_node(
    const std::unordered_set<std::string_view>& opaque,
    const EUContractNode& node) {
    auto refs = opaque_refs(opaque, node);
    if (!refs.empty()) {
        std::vector<std::string> ids;
        ids.push_back(node.id);
        ids.insert(ids.end(), refs.begin(), refs.end());
        throw detail::opaque_violation(ids);
    }
}

bool slot_only_update(const EUContractNode& node, const NodePartialPatch& patch) {
    if (patch.name.has_value() || patch.role.has_value() || patch.fsm.has_value() ||
        patch.spatial.has_value() || patch.assertions.has_value()) {
        return false;
    }
    if (!patch.component_ref.has_value()) return true;
    if (!node.component_ref.has_value()) return false;
    ComponentRefContract a = *patch.component_ref;
    ComponentRefContract b = *node.component_ref;
    a.param_overrides.clear();
    b.param_overrides.clear();
    return a == b;
}

void update_node(EUContractNode& node, const NodePartialPatch& patch) {
    if (patch.name.has_value()) node.name = *patch.name;
    if (patch.role.has_value()) node.role = *patch.role;
    if (patch.component_ref.has_value()) node.component_ref = *patch.component_ref;
    if (patch.fsm.has_value()) node.fsm = *patch.fsm;
    if (patch.spatial.has_value()) node.spatial = *patch.spatial;
    if (patch.assertions.has_value()) node.assertions = *patch.assertions;
    if (patch.atom_refs.has_value()) node.atom_refs = *patch.atom_refs;
}

bool valid_node_fields(const EUContractNode& node) {
    if (node.name.empty() || node.role.empty() || node.node_kind.empty()) return false;
    if (node.component_ref.has_value()) {
        const auto& c = *node.component_ref;
        if (c.registry_id.empty() || c.version_range.empty() || c.variant.empty()) return false;
    }
    if (node.fsm.has_value()) {
        const auto& f = *node.fsm;
        if (f.initial.empty() || f.states.empty()) return false;
        for (const auto& s : f.states) {
            if (s.empty()) return false;
        }
        for (const auto& tr : f.transitions) {
            if (tr.on.empty() || tr.target.empty() || tr.target_eu_id.empty()) return false;
        }
    }
    if (node.spatial.has_value()) {
        const auto& sp = *node.spatial;
        if (sp.max_draw_calls == 0 || sp.max_triangles == 0) return false;
        if (sp.max_sync_drift_px.has_value() &&
            (!std::isfinite(*sp.max_sync_drift_px) || *sp.max_sync_drift_px <= 0.0)) {
            return false;
        }
        if (sp.scroll_anchor.has_value()) {
            const auto& anc = *sp.scroll_anchor;
            if (anc.chapter_id.empty()) return false;
            for (double v : anc.range) {
                if (!(v >= 0.0 && v <= 1.0)) return false;
            }
        }
    }
    for (const auto& a : node.assertions) {
        if (a.rule_id.empty()) return false;
    }
    return true;
}

bool valid_edge_fields(const CausalEdge& edge) {
    if (edge.label.empty()) return false;
    if (edge.replay_plan.has_value()) {
        const auto& steps = edge.replay_plan->steps;
        if (steps.empty() || steps.size() > 8) return false;
        for (const auto& step : steps) {
            if (step.selector.has_value() && step.selector->empty()) return false;
            if (step.expect_attr.has_value() && step.expect_attr->empty()) return false;
        }
    }
    return true;
}

struct Ids {
    std::vector<std::string> ordered;
    std::unordered_set<std::string> set;

    bool add(const std::string& id) {
        if (set.insert(id).second) {
            ordered.push_back(id);
            return true;
        }
        return false;
    }

    bool contains(const std::string& id) const {
        return set.find(id) != set.end();
    }
};

struct PatchState {
    const EUContractGraph& base;
    const ChangeInputEU& change;
    std::unordered_map<std::string_view, const EUContractNode*> before;
    std::unordered_set<std::string_view> write_set;
    std::unordered_set<std::string_view> opaque;
    EUContractGraph next;
    std::unordered_map<std::string, EUContractNode> nodes;
    std::vector<std::string> order;
    Ids writes;
    Ids added;
    Ids removed;
    Ids parents;
    Ids edited_atoms;
    Ids impacted;
    Ids changed;
    Ids derived;
    std::vector<std::string> css;

    PatchState(const EUContractGraph& b, const ChangeInputEU& c)
        : base(b), change(c), next(b) {
        if (c.extensions.contains("opaqueArtifactRefs")) {
            throw detail::opaque_violation({"opaqueArtifactRefs"});
        }
        for (const auto& node : base.nodes) {
            before[node.id] = &node;
        }
        if (before.size() != base.nodes.size()) {
            throw scope_violation("Duplicate EU identifiers prevent a scoped update.", {});
        }
        for (const auto& w : change.write_set) write_set.insert(w);
        for (const auto& o : base.opaque_artifact_refs) opaque.insert(o);
        order.reserve(base.nodes.size());
        for (auto& node : next.nodes) {
            order.push_back(node.id);
            nodes.emplace(node.id, std::move(node));
        }
        next.nodes.clear();
    }

    PatchOutput apply() {
        protect_expectations();
        update_nodes();
        reconcile_parents();
        update_atom_values();
        reconcile_atom_usage();
        mark_node_impacts();
        update_edges();
        apply_styles();
        next.nodes.clear();
        for (const auto& id : order) {
            auto it = nodes.find(id);
            if (it != nodes.end()) {
                next.nodes.push_back(std::move(it->second));
                nodes.erase(it);
            }
        }
        return finish();
    }

    void protect_expectations() {
        if (change.actor_role.has_value() && *change.actor_role != PatchActorRole::PatchAgent) {
            return;
        }
        auto tamper = [](const std::string& id) {
            return KernelError(
                       ASSERTION_TAMPER_FORBIDDEN,
                       "Only the gate administrator or a human may edit existing gate expectations.")
                .with_ids({id});
        };
        std::unordered_set<std::string_view> removing;
        for (const auto& edit : change.node_patches) {
            if (edit.op == PatchOperation::Update && edit.partial.has_value() &&
                (edit.partial->assertions.has_value() || edit.partial->fsm.has_value())) {
                throw tamper(edit.node_id);
            }
            if (edit.op == PatchOperation::Remove) {
                auto bit = before.find(edit.node_id);
                if (bit != before.end() &&
                    (!bit->second->assertions.empty() || bit->second->fsm.has_value())) {
                    throw tamper(edit.node_id);
                }
                removing.insert(edit.node_id);
            }
        }
        if (change.edge_patches.has_value()) {
            for (const auto& edit : *change.edge_patches) {
                if (edit.op != PatchOperation::Add) {
                    throw tamper(edit.edge_id);
                }
            }
        }
        for (const auto& edge : base.edges) {
            if (removing.count(edge.source_eu_id) > 0 || removing.count(edge.target_eu_id) > 0) {
                throw tamper(edge.edge_id);
            }
        }
    }

    void update_nodes() {
        for (const auto& edit : change.node_patches) {
            const std::string& id = edit.node_id;
            auto existing_it = nodes.find(id);
            const EUContractNode* existing = (existing_it != nodes.end()) ? &existing_it->second : nullptr;
            std::vector<std::string> protected_refs;
            if (existing) {
                protected_refs = opaque_refs(opaque, *existing);
            }
            if (id == "opaqueArtifactRefs" ||
                opaque.count(id) > 0 ||
                !protected_refs.empty() ||
                edit.extensions.contains("opaqueArtifactRefs") ||
                (edit.node.has_value() && edit.node->extensions.contains("opaqueArtifactRefs"))) {
                std::vector<std::string> ids;
                ids.push_back(id);
                ids.insert(ids.end(), protected_refs.begin(), protected_refs.end());
                throw detail::opaque_violation(ids);
            }
            if (existing) {
                bool forbidden_lock =
                    existing->mutable_policy == Mutability::Locked ||
                    (existing->mutable_policy == Mutability::SlotOnly &&
                     !(edit.op == PatchOperation::Update &&
                       edit.partial.has_value() &&
                       slot_only_update(*existing, *edit.partial)));
                if (forbidden_lock) {
                    throw locked_violation({id});
                }
            }
            if (id.empty() || write_set.count(id) == 0 || !writes.add(id)) {
                throw scope_violation(
                    "Each edited EU must appear once in the change and belong to its writeSet.",
                    {id});
            }
            switch (edit.op) {
                case PatchOperation::Add: {
                    if (existing != nullptr || !edit.node.has_value() ||
                        edit.node->id != id || !edit.node->parent_id.has_value() ||
                        !valid_node_fields(*edit.node)) {
                        throw scope_violation(
                            "An added EU requires valid fields, a new matching ID, and an explicit parent.",
                            {id});
                    }
                    EUContractNode node = *edit.node;
                    reject_opaque_node(opaque, node);
                    added.add(id);
                    derived.add(id);
                    order.push_back(id);
                    downgrade(node.epistemic);
                    nodes.emplace(id, std::move(node));
                    break;
                }
                case PatchOperation::Remove: {
                    if (existing == nullptr || id == base.root_id) {
                        throw scope_violation("Only existing non-root EUs can be removed.", {id});
                    }
                    removed.add(id);
                    nodes.erase(id);
                    break;
                }
                case PatchOperation::Update: {
                    if (existing == nullptr || !edit.partial.has_value()) {
                        throw scope_violation(
                            "An update requires an existing EU and permitted fields.", {id});
                    }
                    EUContractNode replacement = *existing;
                    update_node(replacement, *edit.partial);
                    if (!valid_node_fields(replacement)) {
                        throw scope_violation("The patch would produce invalid EU fields.", {id});
                    }
                    reject_opaque_node(opaque, replacement);
                    nodes[id] = std::move(replacement);
                    break;
                }
            }
        }
    }

    void reconcile_parents() {
        std::vector<std::string> structural = added.ordered;
        structural.insert(structural.end(), removed.ordered.begin(), removed.ordered.end());
        for (const auto& id : structural) {
            bool is_removing = removed.contains(id);
            const EUContractNode* node = nullptr;
            if (auto it = nodes.find(id); it != nodes.end()) {
                node = &it->second;
            } else if (auto bit = before.find(id); bit != before.end()) {
                node = bit->second;
            }
            if (!node || !node->parent_id.has_value()) {
                throw scope_violation("A structural edit requires a parent.", {id});
            }
            std::string parent_id = *node->parent_id;
            auto pit = nodes.find(parent_id);
            if (pit == nodes.end()) {
                if (is_removing && removed.contains(parent_id)) {
                    continue;
                }
                throw scope_violation("The structural edit requires an existing parent.", {id, parent_id});
            }
            EUContractNode& parent = pit->second;
            reject_opaque_node(opaque, parent);
            if (auto bpit = before.find(parent_id);
                bpit != before.end() && bpit->second->mutable_policy != Mutability::Open) {
                throw locked_violation({parent_id});
            }
            if (write_set.count(parent_id) == 0) {
                throw scope_violation("The structural edit also writes to its parent.", {parent_id});
            }
            if (is_removing) {
                parent.children_ids.erase(
                    std::remove(parent.children_ids.begin(), parent.children_ids.end(), id),
                    parent.children_ids.end());
            } else if (std::find(parent.children_ids.begin(), parent.children_ids.end(), id) ==
                       parent.children_ids.end()) {
                parent.children_ids.push_back(id);
            }
            parents.add(parent_id);
        }

        for (const auto& id : removed.ordered) {
            std::vector<std::string> remaining;
            for (const auto& child : before.at(id)->children_ids) {
                if (nodes.find(child) != nodes.end()) {
                    remaining.push_back(child);
                }
            }
            if (!remaining.empty()) {
                throw scope_violation(
                    "Removing a parent requires removing its children in scope.", remaining);
            }
        }

        for (const auto& id : added.ordered) {
            const auto& node = nodes.at(id);
            bool bad_children = detail::unique_preserve(node.children_ids).size() != node.children_ids.size();
            if (!bad_children) {
                for (const auto& cid : node.children_ids) {
                    auto cit = nodes.find(cid);
                    if (cit == nodes.end() || !cit->second.parent_id.has_value() ||
                        *cit->second.parent_id != id) {
                        bad_children = true;
                        break;
                    }
                }
            }
            if (bad_children) {
                throw scope_violation(
                    "An added EU must agree with the parent links of its children.", {id});
            }
            std::unordered_set<std::string_view> ancestors = {id};
            const std::string* p = node.parent_id.has_value() ? &(*node.parent_id) : nullptr;
            while (p && added.contains(*p)) {
                if (!ancestors.insert(*p).second) {
                    throw scope_violation("Added EUs cannot form a cycle.", {id, *p});
                }
                const auto& pnode = nodes.at(*p);
                p = pnode.parent_id.has_value() ? &(*pnode.parent_id) : nullptr;
            }
        }

        for (const auto& id : order) {
            auto it = nodes.find(id);
            if (it == nodes.end() || !it->second.fsm.has_value()) continue;
            const auto& node = it->second;
            for (const auto& tr : node.fsm->transitions) {
                if (removed.contains(tr.target_eu_id) ||
                    (writes.contains(node.id) && nodes.find(tr.target_eu_id) == nodes.end())) {
                    throw scope_violation(
                        "An FSM transition must retain its target EU.",
                        {node.id, tr.target_eu_id});
                }
            }
        }
    }

    void update_atom_values() {
        for (const auto& edit : change.atom_patches) {
            const std::string& id = edit.atom_id;
            if (opaque.count(id) > 0 || id == "opaqueArtifactRefs" || id == SCOPED_CSS_EVIDENCE_ID) {
                throw detail::opaque_violation({id});
            }
            if (write_set.count(id) == 0 || !edited_atoms.add(id)) {
                throw scope_violation(
                    "Each atom value write must target an allowed section and belong to the writeSet.",
                    {id});
            }
            auto& sec = detail::atom_section_mut(next.atoms, edit.section);
            auto ait = sec.find(id);
            if (ait == sec.end()) {
                throw scope_violation("The atom value write targets an unknown atom.", {id});
            }
            AtomEntry& atom = ait->second;
            std::vector<const EUContractNode*> users;
            for (const auto& node : base.nodes) {
                bool uses_atom =
                    std::find(node.atom_refs.begin(), node.atom_refs.end(), id) != node.atom_refs.end() ||
                    std::find(atom.used_by.begin(), atom.used_by.end(), node.id) != atom.used_by.end();
                if (uses_atom) users.push_back(&node);
            }
            std::vector<std::string> locked;
            for (const auto* u : users) {
                if (u->mutable_policy == Mutability::Locked) locked.push_back(u->id);
            }
            if (!locked.empty()) throw locked_violation(locked);
            std::vector<std::string> prot;
            for (const auto* u : users) {
                auto r = opaque_refs(opaque, *u);
                prot.insert(prot.end(), r.begin(), r.end());
            }
            if (!prot.empty()) {
                std::vector<std::string> ids = {id};
                ids.insert(ids.end(), prot.begin(), prot.end());
                throw detail::opaque_violation(ids);
            }
            if (hash_canonical(atom.value) != hash_canonical(edit.value)) {
                atom.value = edit.value;
                downgrade(atom.epistemic);
                changed.add(id);
            }
        }
    }

    void reconcile_atom_usage() {
        for (const auto& id : writes.ordered) {
            std::vector<std::string> old_refs;
            if (auto bit = before.find(id); bit != before.end()) {
                old_refs = bit->second->atom_refs;
            }
            if (removed.contains(id)) {
                for (const auto& [ev_id, ev] : next.atoms.evidence) {
                    if (std::find(ev.used_by.begin(), ev.used_by.end(), id) != ev.used_by.end()) {
                        old_refs.push_back(ev_id);
                    }
                }
            }
            std::vector<std::string> empty_vec;
            auto nit = nodes.find(id);
            const auto& new_refs = (nit != nodes.end()) ? nit->second.atom_refs : empty_vec;
            if (detail::unique_preserve(new_refs).size() != new_refs.size()) {
                throw scope_violation("Duplicate atom references in an edited EU.", {id});
            }
            std::vector<std::string> combined = old_refs;
            combined.insert(combined.end(), new_refs.begin(), new_refs.end());
            for (const auto& ref : detail::unique_preserve(combined)) {
                bool adding = std::find(new_refs.begin(), new_refs.end(), ref) != new_refs.end();
                bool had = std::find(old_refs.begin(), old_refs.end(), ref) != old_refs.end();
                if (had == adding) continue;
                if (opaque.count(ref) > 0 || ref == SCOPED_CSS_EVIDENCE_ID) {
                    throw detail::opaque_violation({id, ref});
                }
                if (auto* uses = atom_uses_mut(next.atoms, ref)) {
                    uses->erase(std::remove(uses->begin(), uses->end(), id), uses->end());
                    if (adding) uses->push_back(id);
                    derived.add(ref);
                } else if (adding) {
                    throw scope_violation("New EU atom references must resolve.", {id, ref});
                }
            }
        }
    }

    void mark_node_impacts() {
        std::vector<std::string> touched = writes.ordered;
        touched.insert(touched.end(), parents.ordered.begin(), parents.ordered.end());
        for (const auto& id : detail::unique_preserve(touched)) {
            if (added.contains(id) || removed.contains(id)) {
                impacted.add(id);
            } else if (auto it = nodes.find(id); it != nodes.end()) {
                if (hash_canonical(*before.at(id)) != hash_canonical(it->second)) {
                    downgrade(it->second.epistemic);
                    changed.add(id);
                    impacted.add(id);
                }
            }
        }
        auto check_node = [&](const EUContractNode& node) {
            for (const auto& ref : node.atom_refs) {
                if (edited_atoms.contains(ref) && changed.contains(ref)) {
                    impacted.add(node.id);
                    break;
                }
            }
        };
        for (const auto& node : base.nodes) check_node(node);
        for (const auto& id : order) {
            if (auto it = nodes.find(id); it != nodes.end()) check_node(it->second);
        }
    }

    void protect_edge(const CausalEdge& edge) {
        std::vector<const EUContractNode*> endpoints;
        for (const std::string* ep : {&edge.source_eu_id, &edge.target_eu_id}) {
            if (auto it = nodes.find(*ep); it != nodes.end()) {
                endpoints.push_back(&it->second);
            } else if (auto bit = before.find(*ep); bit != before.end()) {
                endpoints.push_back(bit->second);
            }
        }
        for (const auto* n : endpoints) {
            if (n->mutable_policy != Mutability::Open) {
                throw locked_violation({n->id});
            }
        }
        std::vector<std::string> prot;
        for (const auto* n : endpoints) {
            auto r = opaque_refs(opaque, *n);
            prot.insert(prot.end(), r.begin(), r.end());
        }
        if (!prot.empty() ||
            opaque.count(edge.edge_id) > 0 ||
            (edge.evidence_ref.has_value() && opaque.count(*edge.evidence_ref) > 0)) {
            std::vector<std::string> ids = {edge.edge_id};
            ids.insert(ids.end(), prot.begin(), prot.end());
            throw detail::opaque_violation(ids);
        }
    }

    void mark_edge_impact(const CausalEdge& edge) {
        impacted.add(edge.source_eu_id);
        impacted.add(edge.target_eu_id);
    }

    void update_edges() {
        std::unordered_set<std::string_view> edited;
        if (change.edge_patches.has_value()) {
            for (const auto& edit : *change.edge_patches) {
                const std::string& id = edit.edge_id;
                if (opaque.count(id) > 0 || id == "opaqueArtifactRefs" ||
                    edit.extensions.contains("opaqueArtifactRefs")) {
                    throw detail::opaque_violation({id});
                }
                std::vector<size_t> matches;
                for (size_t i = 0; i < next.edges.size(); ++i) {
                    if (next.edges[i].edge_id == id) matches.push_back(i);
                }
                if (id.empty() || write_set.count(id) == 0 || !edited.insert(id).second ||
                    matches.size() > 1) {
                    throw scope_violation(
                        "Each edited edge must have a unique ID in the writeSet.", {id});
                }
                std::optional<size_t> prev_idx = matches.empty() ? std::nullopt : std::optional<size_t>(matches[0]);
                if ((edit.op == PatchOperation::Add) == prev_idx.has_value()) {
                    throw scope_violation(
                        "The edge operation conflicts with an existing edge ID.", {id});
                }
                if (prev_idx.has_value()) {
                    protect_edge(next.edges[*prev_idx]);
                }
                if (edit.op == PatchOperation::Remove) {
                    CausalEdge rem = std::move(next.edges[*prev_idx]);
                    next.edges.erase(next.edges.begin() + static_cast<ptrdiff_t>(*prev_idx));
                    mark_edge_impact(rem);
                    continue;
                }
                if (!edit.edge.has_value() || edit.edge->edge_id != id ||
                    !valid_edge_fields(*edit.edge) ||
                    nodes.find(edit.edge->source_eu_id) == nodes.end() ||
                    nodes.find(edit.edge->target_eu_id) == nodes.end()) {
                    throw scope_violation(
                        "An edge write requires a matching ID and two existing EUs.", {id});
                }
                const CausalEdge& replacement = *edit.edge;
                protect_edge(replacement);
                if (prev_idx.has_value()) {
                    if (hash_canonical(next.edges[*prev_idx]) != hash_canonical(replacement)) {
                        mark_edge_impact(next.edges[*prev_idx]);
                        mark_edge_impact(replacement);
                        next.edges[*prev_idx] = replacement;
                        changed.add(id);
                    }
                } else {
                    next.edges.push_back(replacement);
                    mark_edge_impact(replacement);
                    derived.add(id);
                }
            }
        }
        for (const auto& edge : next.edges) {
            if (!removed.contains(edge.source_eu_id) && !removed.contains(edge.target_eu_id)) {
                continue;
            }
            protect_edge(edge);
            if (write_set.count(edge.edge_id) == 0) {
                throw scope_violation(
                    "Deleting an EU also removes its edges from the writeSet.", {edge.edge_id});
            }
            mark_edge_impact(edge);
        }
        next.edges.erase(
            std::remove_if(next.edges.begin(), next.edges.end(), [&](const CausalEdge& edge) {
                return removed.contains(edge.source_eu_id) || removed.contains(edge.target_eu_id);
            }),
            next.edges.end());
    }

    void apply_styles() {
        if (!change.style_patches.has_value() || change.style_patches->empty()) {
            return;
        }
        if (!detail::scoped_css_binding_allowed(base)) {
            throw detail::opaque_violation({std::string(SCOPED_CSS_EVIDENCE_ID)});
        }
        next.nodes.clear();
        for (const auto& id : order) {
            if (auto it = nodes.find(id); it != nodes.end()) {
                next.nodes.push_back(it->second);
            }
        }
        for (const auto& style : *change.style_patches) {
            const std::string& target = style.target_eu_id;
            std::string scoped = audit_and_scope_style_patch(next, target, style.css);
            EUContractNode& node = nodes.at(target);
            reject_opaque_node(opaque, node);
            if (write_set.count(target) == 0) {
                throw scope_violation("A style patch target must belong to the writeSet.", {target});
            }
            css.push_back(std::move(scoped));
            impacted.add(target);
            changed.add(target);
            downgrade(node.epistemic);
        }
    }

    void expand_impacts() {
        std::unordered_map<std::string, std::vector<std::string>> links;
        auto link = [&](const std::string& from, const std::string& to) {
            links[from].push_back(to);
        };
        for (const auto& ref : change.impact_refs) {
            bool in_nodes = before.count(ref) > 0 ||
                            std::any_of(next.nodes.begin(), next.nodes.end(),
                                        [&](const EUContractNode& n) { return n.id == ref; });
            if (in_nodes) impacted.add(ref);

            const std::vector<std::string>* atom_users = nullptr;
            for (const auto& [_, section] : detail::atom_sections(next.atoms)) {
                auto ait = section->find(ref);
                if (ait != section->end()) {
                    atom_users = &ait->second.used_by;
                    break;
                }
            }
            if (!atom_users) {
                if (auto eit = next.atoms.evidence.find(ref); eit != next.atoms.evidence.end()) {
                    atom_users = &eit->second.used_by;
                }
            }
            if (atom_users) {
                for (const auto& id : *atom_users) impacted.add(id);
            }
        }
        auto process_edge = [&](const CausalEdge& edge) {
            link(edge.source_eu_id, edge.target_eu_id);
            link(edge.target_eu_id, edge.source_eu_id);
            if (std::find(change.impact_refs.begin(), change.impact_refs.end(), edge.edge_id) !=
                change.impact_refs.end()) {
                mark_edge_impact(edge);
            }
        };
        for (const auto& e : base.edges) process_edge(e);
        for (const auto& e : next.edges) process_edge(e);

        auto process_node = [&](const EUContractNode& node) {
            if (node.fsm.has_value()) {
                for (const auto& tr : node.fsm->transitions) {
                    link(node.id, tr.target_eu_id);
                    link(tr.target_eu_id, node.id);
                }
            }
            for (const auto& p : node.epistemic.lineage.parent_refs) {
                link(p, node.id);
            }
        };
        for (const auto& n : base.nodes) process_node(n);
        for (const auto& n : next.nodes) process_node(n);

        for (size_t idx = 0; idx < impacted.ordered.size(); ++idx) {
            std::string cur = impacted.ordered[idx];
            if (auto it = links.find(cur); it != links.end()) {
                for (const auto& nb : it->second) {
                    impacted.add(nb);
                }
            }
        }
    }

    PatchOutput finish() {
        auto issues = next.validate();
        if (!issues.empty()) {
            std::string joined;
            for (size_t i = 0; i < issues.size(); ++i) {
                if (i > 0) joined += ' ';
                joined += issues[i];
            }
            throw scope_violation(std::move(joined), impacted.ordered);
        }
        std::optional<std::string> scoped_patch_css;
        if (!css.empty()) {
            std::string joined;
            for (size_t i = 0; i < css.size(); ++i) {
                if (i > 0) joined.push_back('\n');
                joined += css[i];
            }
            scoped_patch_css = std::move(joined);
        }
        std::optional<std::string> scoped_patch_digest;
        if (scoped_patch_css.has_value()) {
            scoped_patch_digest = hash_canonical_value(Json(*scoped_patch_css));
        }

        std::vector<std::string> invalidated_assumption_ids;
        if (!impacted.ordered.empty() || !changed.ordered.empty()) {
            expand_impacts();
            std::vector<std::string> imp_sorted = impacted.ordered;
            detail::utf16_sort(imp_sorted);
            Json::Array imp_arr;
            imp_arr.reserve(imp_sorted.size());
            for (const auto& s : imp_sorted) imp_arr.emplace_back(s);
            Json rev_inputs = Json::object({
                {"contract", kaiwu::contracts::to_json(next)},
                {"impacted", Json(std::move(imp_arr))},
            });
            if (scoped_patch_css.has_value()) {
                rev_inputs["scopedPatchCss"] = *scoped_patch_css;
            }
            next.revision = hash_canonical_value(rev_inputs);
            for (auto& assumption : next.assumptions) {
                bool should_reset =
                    impacted.contains(assumption.eu_id) ||
                    !detail::confirmed_at_revision(assumption, base.revision);
                if (should_reset) {
                    if (assumption.status == AssumptionStatus::Confirmed) {
                        invalidated_assumption_ids.push_back(assumption.assumption_id);
                    }
                    assumption.status = AssumptionStatus::Open;
                    assumption.confirmed_at = std::nullopt;
                }
                assumption.bound_snapshot_rev = next.revision;
            }
        }

        std::unordered_set<std::string_view> retained_edges;
        for (const auto& e : next.edges) retained_edges.insert(e.edge_id);
        std::vector<std::string> lost_ids = std::move(removed.ordered);
        for (const auto& e : base.edges) {
            if (retained_edges.find(e.edge_id) == retained_edges.end()) {
                lost_ids.push_back(e.edge_id);
            }
        }

        std::vector<std::string> unresolved_raw;
        for (const auto& reg : next.unresolved_regions) {
            unresolved_raw.push_back(reg.region_id);
        }
        for (const auto& n : next.nodes) {
            if (n.epistemic.origin == EpistemicOrigin::Unknown ||
                n.epistemic.validation == EpistemicValidation::Unknown) {
                unresolved_raw.push_back(n.id);
            }
        }
        auto unresolved_ids = detail::unique_preserve(unresolved_raw);

        std::vector<std::string> derived_filtered;
        for (auto& id : derived.ordered) {
            if (!changed.contains(id)) derived_filtered.push_back(std::move(id));
        }

        std::vector<std::string> preserved_locked;
        for (const auto& n : base.nodes) {
            if (n.mutable_policy == Mutability::Locked &&
                std::find(unresolved_ids.begin(), unresolved_ids.end(), n.id) ==
                    unresolved_ids.end()) {
                preserved_locked.push_back(n.id);
            }
        }

        SparseDeltaLedger ledger;
        ledger.base_revision = base.revision;
        ledger.next_revision = next.revision;
        ledger.lost_ids = std::move(lost_ids);
        ledger.derived_ids = std::move(derived_filtered);
        ledger.changed_ids = std::move(changed.ordered);
        ledger.preserved_locked_ids = std::move(preserved_locked);
        ledger.unresolved_ids = std::move(unresolved_ids);
        ledger.opaque_preserved_refs = next.opaque_artifact_refs;

        return PatchOutput{
            std::move(next),
            std::move(ledger),
            std::move(impacted.ordered),
            std::move(invalidated_assumption_ids),
            std::move(scoped_patch_css),
            std::move(scoped_patch_digest),
            hash_canonical(base),
        };
    }
};

} // namespace

PatchOutput apply_patch(
    const EUContractGraph& contract,
    const ChangeInputEU& change,
    PatchCircuitBreaker& breaker) {
    if (contract.project_id != change.project_id ||
        contract.revision != change.expected_base_revision) {
        throw KernelError(
            REVISION_CONFLICT,
            "The change does not match the current project and revision.")
            .with_ids({change.expected_base_revision});
    }
    breaker.check_base(contract);
    try {
        PatchState state(contract, change);
        return state.apply();
    } catch (KernelError& err) {
        throw breaker.record_patch_error(contract, std::move(err));
    }
}

} // namespace kaiwu::kernel
