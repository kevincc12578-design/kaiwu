use std::collections::{HashMap, HashSet};

use kaiwu_contracts::{
    AtomRegistry, CausalEdge, ChangeInputEU, ComponentRefContract, EUContractGraph, EUContractNode,
    EpistemicOrigin, EpistemicState, EpistemicValidation, Mutability, NodePartialPatch,
    PatchActorRole,
    PatchOperation::{Add, Remove, Update},
    SparseDeltaLedger, hash_canonical, hash_canonical_value,
};
use serde::Serialize;
use serde_json::{Map, json};

use crate::{
    KernelError,
    error::{
        ASSERTION_TAMPER_FORBIDDEN, LOCKED_NODE_VIOLATION, OPAQUE_REGION_VIOLATION,
        REVISION_CONFLICT, WRITE_SET_OUT_OF_BOUNDS,
    },
    model::{atom_section_mut, atom_sections, confirmed_at_revision, unique, utf16_sort},
};

use super::{PatchCircuitBreaker, audit_and_scope_style_patch};

pub const SCOPED_CSS_EVIDENCE_ID: &str = "kaiwu-workbench-scoped-css";
pub const SCOPED_CSS_SOURCE_REF: &str = "workbench:scoped-css";

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PatchOutput {
    pub next_contract: EUContractGraph,
    pub delta_ledger: SparseDeltaLedger,
    pub impacted_node_ids: Vec<String>,
    pub invalidated_assumption_ids: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub scoped_patch_css: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub scoped_patch_digest: Option<String>,
    #[serde(skip)]
    pub(crate) base_contract_hash: String,
}

pub fn apply_patch(
    contract: &EUContractGraph,
    change: &ChangeInputEU,
    breaker: &mut PatchCircuitBreaker,
) -> Result<PatchOutput, KernelError> {
    if contract.project_id != change.project_id
        || contract.revision != change.expected_base_revision
    {
        return Err(KernelError::new(
            REVISION_CONFLICT,
            "The change does not match the current project and revision.",
        )
        .with_ids([&change.expected_base_revision]));
    }
    breaker.check_base(contract)?;
    let result = Patch::new(contract, change).and_then(Patch::apply);
    result.map_err(|error| breaker.record_patch_error(contract, error))
}

#[derive(Default)]
struct Ids {
    ordered: Vec<String>,
    set: HashSet<String>,
}

impl Ids {
    fn add(&mut self, id: &str) -> bool {
        if self.set.insert(id.to_owned()) {
            self.ordered.push(id.to_owned());
            true
        } else {
            false
        }
    }

    fn contains(&self, id: &str) -> bool {
        self.set.contains(id)
    }
}

struct Patch<'a> {
    base: &'a EUContractGraph,
    change: &'a ChangeInputEU,
    before: HashMap<&'a str, &'a EUContractNode>,
    write_set: HashSet<&'a str>,
    opaque: HashSet<&'a str>,
    next: EUContractGraph,
    nodes: HashMap<String, EUContractNode>,
    order: Vec<String>,
    writes: Ids,
    added: Ids,
    removed: Ids,
    parents: Ids,
    edited_atoms: Ids,
    impacted: Ids,
    changed: Ids,
    derived: Ids,
    css: Vec<String>,
}

impl<'a> Patch<'a> {
    fn new(base: &'a EUContractGraph, change: &'a ChangeInputEU) -> Result<Self, KernelError> {
        if change.extensions.contains_key("opaqueArtifactRefs") {
            return Err(opaque_violation(["opaqueArtifactRefs"]));
        }
        let before: HashMap<_, _> = base
            .nodes
            .iter()
            .map(|node| (node.id.as_str(), node))
            .collect();
        if before.len() != base.nodes.len() {
            return Err(scope_violation(
                "Duplicate EU identifiers prevent a scoped update.",
                [] as [&str; 0],
            ));
        }
        let mut next = base.clone();
        let nodes = std::mem::take(&mut next.nodes)
            .into_iter()
            .map(|node| (node.id.clone(), node))
            .collect();
        Ok(Self {
            base,
            change,
            before,
            next,
            nodes,
            write_set: change.write_set.iter().map(String::as_str).collect(),
            opaque: base
                .opaque_artifact_refs
                .iter()
                .map(String::as_str)
                .collect(),
            order: base.nodes.iter().map(|node| node.id.clone()).collect(),
            writes: Ids::default(),
            added: Ids::default(),
            removed: Ids::default(),
            parents: Ids::default(),
            edited_atoms: Ids::default(),
            impacted: Ids::default(),
            changed: Ids::default(),
            derived: Ids::default(),
            css: Vec::new(),
        })
    }

    fn apply(mut self) -> Result<PatchOutput, KernelError> {
        self.protect_expectations()?;
        self.update_nodes()?;
        self.reconcile_parents()?;
        self.update_atom_values()?;
        self.reconcile_atom_usage()?;
        self.mark_node_impacts()?;
        self.update_edges()?;
        self.apply_styles()?;
        self.next.nodes = self
            .order
            .iter()
            .filter_map(|id| self.nodes.remove(id))
            .collect();
        self.finish()
    }

    fn protect_expectations(&self) -> Result<(), KernelError> {
        if self
            .change
            .actor_role
            .is_some_and(|role| role != PatchActorRole::PatchAgent)
        {
            return Ok(());
        }
        let tamper = |id: &str| {
            KernelError::new(
                ASSERTION_TAMPER_FORBIDDEN,
                "Only the gate administrator or a human may edit existing gate expectations.",
            )
            .with_ids([id])
        };
        let mut removing = HashSet::new();
        for edit in &self.change.node_patches {
            if edit.op == Update
                && edit
                    .partial
                    .as_ref()
                    .is_some_and(|patch| patch.assertions.is_some() || patch.fsm.is_some())
            {
                return Err(tamper(&edit.node_id));
            }
            if edit.op == Remove {
                if self
                    .before
                    .get(edit.node_id.as_str())
                    .is_some_and(|node| !node.assertions.is_empty() || node.fsm.is_some())
                {
                    return Err(tamper(&edit.node_id));
                }
                removing.insert(&edit.node_id);
            }
        }
        if let Some(edit) = self
            .change
            .edge_patches
            .as_deref()
            .unwrap_or_default()
            .iter()
            .find(|edit| edit.op != Add)
        {
            return Err(tamper(&edit.edge_id));
        }
        if let Some(edge) = self.base.edges.iter().find(|edge| {
            removing.contains(&edge.source_eu_id) || removing.contains(&edge.target_eu_id)
        }) {
            return Err(tamper(&edge.edge_id));
        }
        Ok(())
    }

    fn update_nodes(&mut self) -> Result<(), KernelError> {
        for edit in &self.change.node_patches {
            let id = &edit.node_id;
            let existing = self.nodes.get(id);
            let protected: Vec<_> = existing
                .into_iter()
                .flat_map(|node| opaque_refs(&self.opaque, node))
                .collect();
            if id == "opaqueArtifactRefs"
                || self.opaque.contains(id.as_str())
                || !protected.is_empty()
                || edit.extensions.contains_key("opaqueArtifactRefs")
                || edit
                    .node
                    .as_ref()
                    .is_some_and(|node| node.extensions.contains_key("opaqueArtifactRefs"))
            {
                return Err(opaque_violation(
                    std::iter::once(id.as_str()).chain(protected),
                ));
            }
            if let Some(node) = existing {
                if node.mutable == Mutability::Locked
                    || (node.mutable == Mutability::SlotOnly
                        && !(edit.op == Update
                            && edit
                                .partial
                                .as_ref()
                                .is_some_and(|partial| slot_only_update(node, partial))))
                {
                    return Err(locked_violation([id]));
                }
            }
            if id.is_empty() || !self.write_set.contains(id.as_str()) || !self.writes.add(id) {
                return Err(scope_violation(
                    "Each edited EU must appear once in the change and belong to its writeSet.",
                    [id],
                ));
            }
            match edit.op {
                Add => {
                    let Some(mut node) = edit
                        .node
                        .as_ref()
                        .filter(|node| {
                            existing.is_none()
                                && node.id == *id
                                && node.parent_id.is_some()
                                && valid_node_fields(node)
                        })
                        .cloned()
                    else {
                        return Err(scope_violation(
                            "An added EU requires valid fields, a new matching ID, and an explicit parent.",
                            [id],
                        ));
                    };
                    reject_opaque_node(&self.opaque, &node)?;
                    self.added.add(id);
                    self.derived.add(id);
                    self.order.push(id.clone());
                    downgrade(&mut node.epistemic);
                    self.nodes.insert(id.clone(), node);
                }
                Remove => {
                    if existing.is_none() || *id == self.base.root_id {
                        return Err(scope_violation(
                            "Only existing non-root EUs can be removed.",
                            [id],
                        ));
                    }
                    self.removed.add(id);
                    self.nodes.remove(id);
                }
                Update => {
                    let Some((existing, partial)) = existing.zip(edit.partial.as_ref()) else {
                        return Err(scope_violation(
                            "An update requires an existing EU and permitted fields.",
                            [id],
                        ));
                    };
                    let mut replacement = existing.clone();
                    update_node(&mut replacement, partial);
                    if !valid_node_fields(&replacement) {
                        return Err(scope_violation(
                            "The patch would produce invalid EU fields.",
                            [id],
                        ));
                    }
                    reject_opaque_node(&self.opaque, &replacement)?;
                    self.nodes.insert(id.clone(), replacement);
                }
            }
        }
        Ok(())
    }

    fn reconcile_parents(&mut self) -> Result<(), KernelError> {
        for id in self.added.ordered.iter().chain(&self.removed.ordered) {
            let removing = self.removed.contains(id);
            let node = self
                .nodes
                .get(id)
                .or_else(|| self.before.get(id.as_str()).copied())
                .expect("a structural operation identifies either the edited or original node");
            let Some(parent_id) = node.parent_id.clone() else {
                return Err(scope_violation(
                    "A structural edit requires a parent.",
                    [id],
                ));
            };
            let Some(parent) = self.nodes.get_mut(&parent_id) else {
                if removing && self.removed.contains(&parent_id) {
                    continue;
                }
                return Err(scope_violation(
                    "The structural edit requires an existing parent.",
                    [id, &parent_id],
                ));
            };
            reject_opaque_node(&self.opaque, parent)?;
            if self
                .before
                .get(parent_id.as_str())
                .is_some_and(|parent| parent.mutable != Mutability::Open)
            {
                return Err(locked_violation([&parent_id]));
            }
            if !self.write_set.contains(parent_id.as_str()) {
                return Err(scope_violation(
                    "The structural edit also writes to its parent.",
                    [&parent_id],
                ));
            }
            if removing {
                parent.children_ids.retain(|child| child != id);
            } else if !parent.children_ids.contains(id) {
                parent.children_ids.push(id.clone());
            }
            self.parents.add(&parent_id);
        }
        for id in &self.removed.ordered {
            let remaining: Vec<_> = self.before[id.as_str()]
                .children_ids
                .iter()
                .filter(|child| self.nodes.contains_key(*child))
                .collect();
            if !remaining.is_empty() {
                return Err(scope_violation(
                    "Removing a parent requires removing its children in scope.",
                    remaining,
                ));
            }
        }
        for id in &self.added.ordered {
            let node = &self.nodes[id];
            if unique(&node.children_ids).len() != node.children_ids.len()
                || node.children_ids.iter().any(|child| {
                    self.nodes
                        .get(child)
                        .and_then(|node| node.parent_id.as_ref())
                        != Some(id)
                })
            {
                return Err(scope_violation(
                    "An added EU must agree with the parent links of its children.",
                    [id],
                ));
            }
            let mut ancestors = HashSet::from([id.as_str()]);
            let mut parent = node.parent_id.as_deref();
            while let Some(next) = parent.filter(|parent| self.added.contains(parent)) {
                if !ancestors.insert(next) {
                    return Err(scope_violation(
                        "Added EUs cannot form a cycle.",
                        [id.as_str(), next],
                    ));
                }
                parent = self.nodes[next].parent_id.as_deref();
            }
        }
        for node in self.order.iter().filter_map(|id| self.nodes.get(id)) {
            if let Some(transition) = node.fsm.as_ref().and_then(|fsm| {
                fsm.transitions.iter().find(|transition| {
                    self.removed.contains(&transition.target_eu_id)
                        || (self.writes.contains(&node.id)
                            && !self.nodes.contains_key(&transition.target_eu_id))
                })
            }) {
                return Err(scope_violation(
                    "An FSM transition must retain its target EU.",
                    [&node.id, &transition.target_eu_id],
                ));
            }
        }
        Ok(())
    }

    fn update_atom_values(&mut self) -> Result<(), KernelError> {
        for edit in &self.change.atom_patches {
            let id = &edit.atom_id;
            if self.opaque.contains(id.as_str())
                || id == "opaqueArtifactRefs"
                || id == SCOPED_CSS_EVIDENCE_ID
            {
                return Err(opaque_violation([id]));
            }
            if !self.write_set.contains(id.as_str()) || !self.edited_atoms.add(id) {
                return Err(scope_violation(
                    "Each atom value write must target an allowed section and belong to the writeSet.",
                    [id],
                ));
            }
            let Some(atom) = atom_section_mut(&mut self.next.atoms, edit.section).get_mut(id)
            else {
                return Err(scope_violation(
                    "The atom value write targets an unknown atom.",
                    [id],
                ));
            };
            let users: Vec<_> = self
                .base
                .nodes
                .iter()
                .filter(|node| node.atom_refs.contains(id) || atom.used_by.contains(&node.id))
                .collect();
            let locked: Vec<_> = users
                .iter()
                .filter(|node| node.mutable == Mutability::Locked)
                .map(|node| &node.id)
                .collect();
            if !locked.is_empty() {
                return Err(locked_violation(locked));
            }
            let protected: Vec<_> = users
                .iter()
                .flat_map(|node| opaque_refs(&self.opaque, node))
                .collect();
            if !protected.is_empty() {
                return Err(opaque_violation(
                    std::iter::once(id.as_str()).chain(protected),
                ));
            }
            if hash_canonical(&atom.value)? != hash_canonical(&edit.value)? {
                atom.value = edit.value.clone();
                downgrade(&mut atom.epistemic);
                self.changed.add(id);
            }
        }
        Ok(())
    }

    fn reconcile_atom_usage(&mut self) -> Result<(), KernelError> {
        for id in &self.writes.ordered {
            let mut old = self
                .before
                .get(id.as_str())
                .map_or_else(Vec::new, |node| node.atom_refs.clone());
            if self.removed.contains(id) {
                old.extend(
                    self.next
                        .atoms
                        .evidence
                        .iter()
                        .filter(|(_, atom)| atom.used_by.contains(id))
                        .map(|(id, _)| id.clone()),
                );
            }
            let new = self
                .nodes
                .get(id)
                .map_or(&[][..], |node| node.atom_refs.as_slice());
            if unique(new).len() != new.len() {
                return Err(scope_violation(
                    "Duplicate atom references in an edited EU.",
                    [id],
                ));
            }
            for reference in unique(old.iter().chain(new)) {
                let adding = new.contains(reference);
                if old.contains(reference) == adding {
                    continue;
                }
                if self.opaque.contains(reference.as_str()) || reference == SCOPED_CSS_EVIDENCE_ID {
                    return Err(opaque_violation([id, reference]));
                }
                if let Some(uses) = atom_uses_mut(&mut self.next.atoms, reference) {
                    uses.retain(|eu| eu != id);
                    if adding {
                        uses.push(id.clone());
                    }
                    self.derived.add(reference);
                } else if adding {
                    return Err(scope_violation(
                        "New EU atom references must resolve.",
                        [id, reference],
                    ));
                }
            }
        }
        Ok(())
    }

    fn mark_node_impacts(&mut self) -> Result<(), KernelError> {
        for id in unique(self.writes.ordered.iter().chain(&self.parents.ordered)) {
            if self.added.contains(id) || self.removed.contains(id) {
                self.impacted.add(id);
            } else if let Some(node) = self.nodes.get_mut(id)
                && hash_canonical(self.before[id.as_str()])? != hash_canonical(node)?
            {
                downgrade(&mut node.epistemic);
                self.changed.add(id);
                self.impacted.add(id);
            }
        }
        for node in self
            .base
            .nodes
            .iter()
            .chain(self.order.iter().filter_map(|id| self.nodes.get(id)))
        {
            if node.atom_refs.iter().any(|reference| {
                self.edited_atoms.contains(reference) && self.changed.contains(reference)
            }) {
                self.impacted.add(&node.id);
            }
        }
        Ok(())
    }

    fn protect_edge(&self, edge: &CausalEdge) -> Result<(), KernelError> {
        let endpoints = [&edge.source_eu_id, &edge.target_eu_id]
            .into_iter()
            .filter_map(|id| {
                self.nodes
                    .get(id)
                    .or_else(|| self.before.get(id.as_str()).copied())
            })
            .collect::<Vec<_>>();
        if let Some(node) = endpoints
            .iter()
            .find(|node| node.mutable != Mutability::Open)
        {
            return Err(locked_violation([&node.id]));
        }
        let protected: Vec<_> = endpoints
            .into_iter()
            .flat_map(|node| opaque_refs(&self.opaque, node))
            .collect();
        if !protected.is_empty()
            || self.opaque.contains(edge.edge_id.as_str())
            || edge
                .evidence_ref
                .as_deref()
                .is_some_and(|reference| self.opaque.contains(reference))
        {
            return Err(opaque_violation(
                std::iter::once(edge.edge_id.as_str()).chain(protected),
            ));
        }
        Ok(())
    }

    fn update_edges(&mut self) -> Result<(), KernelError> {
        let mut edited = HashSet::new();
        for edit in self.change.edge_patches.as_deref().unwrap_or_default() {
            let id = &edit.edge_id;
            if self.opaque.contains(id.as_str())
                || id == "opaqueArtifactRefs"
                || edit.extensions.contains_key("opaqueArtifactRefs")
            {
                return Err(opaque_violation([id]));
            }
            let mut existing = self
                .next
                .edges
                .iter()
                .enumerate()
                .filter(|(_, edge)| edge.edge_id == *id);
            let previous = existing.next();
            if id.is_empty()
                || !self.write_set.contains(id.as_str())
                || !edited.insert(id)
                || existing.next().is_some()
            {
                return Err(scope_violation(
                    "Each edited edge must have a unique ID in the writeSet.",
                    [id],
                ));
            }
            if (edit.op == Add) == previous.is_some() {
                return Err(scope_violation(
                    "The edge operation conflicts with an existing edge ID.",
                    [id],
                ));
            }
            if let Some((_, previous)) = previous {
                self.protect_edge(previous)?;
            }
            if edit.op == Remove {
                let index = previous.expect("remove requires an existing edge").0;
                let removed = self.next.edges.remove(index);
                mark_edge_impact(&mut self.impacted, &removed);
                continue;
            }
            let Some(replacement) = edit.edge.as_ref().filter(|edge| {
                edge.edge_id == *id
                    && valid_edge_fields(edge)
                    && self.nodes.contains_key(&edge.source_eu_id)
                    && self.nodes.contains_key(&edge.target_eu_id)
            }) else {
                return Err(scope_violation(
                    "An edge write requires a matching ID and two existing EUs.",
                    [id],
                ));
            };
            self.protect_edge(replacement)?;
            if let Some((index, previous)) = previous {
                if hash_canonical(previous)? != hash_canonical(replacement)? {
                    mark_edge_impact(&mut self.impacted, previous);
                    mark_edge_impact(&mut self.impacted, replacement);
                    self.next.edges[index] = replacement.clone();
                    self.changed.add(id);
                }
            } else {
                self.next.edges.push(replacement.clone());
                mark_edge_impact(&mut self.impacted, replacement);
                self.derived.add(id);
            }
        }
        for edge in &self.next.edges {
            if !self.removed.contains(&edge.source_eu_id)
                && !self.removed.contains(&edge.target_eu_id)
            {
                continue;
            }
            self.protect_edge(edge)?;
            if !self.write_set.contains(edge.edge_id.as_str()) {
                return Err(scope_violation(
                    "Deleting an EU also removes its edges from the writeSet.",
                    [&edge.edge_id],
                ));
            }
            mark_edge_impact(&mut self.impacted, edge);
        }
        self.next.edges.retain(|edge| {
            !self.removed.contains(&edge.source_eu_id) && !self.removed.contains(&edge.target_eu_id)
        });
        Ok(())
    }

    fn apply_styles(&mut self) -> Result<(), KernelError> {
        let styles = self.change.style_patches.as_deref().unwrap_or_default();
        if styles.is_empty() {
            return Ok(());
        }
        if !scoped_css_binding_allowed(self.base) {
            return Err(opaque_violation([SCOPED_CSS_EVIDENCE_ID]));
        }
        self.next.nodes = self
            .order
            .iter()
            .filter_map(|id| self.nodes.get(id).cloned())
            .collect();
        for style in styles {
            let target = &style.target_eu_id;
            let css = audit_and_scope_style_patch(&self.next, target, &style.css)?;
            let node = self.nodes.get_mut(target).expect("validated style target");
            reject_opaque_node(&self.opaque, node)?;
            if !self.write_set.contains(target.as_str()) {
                return Err(scope_violation(
                    "A style patch target must belong to the writeSet.",
                    [target],
                ));
            }
            self.css.push(css);
            self.impacted.add(target);
            self.changed.add(target);
            downgrade(&mut node.epistemic);
        }
        Ok(())
    }

    fn finish(mut self) -> Result<PatchOutput, KernelError> {
        if let Err(issues) = self.next.validate() {
            return Err(scope_violation(issues.join(" "), &self.impacted.ordered));
        }
        let scoped_patch_css = (!self.css.is_empty()).then(|| self.css.join("\n"));
        let scoped_patch_digest = scoped_patch_css.as_ref().map(hash_canonical).transpose()?;
        let mut invalidated_assumption_ids = Vec::new();
        if !self.impacted.ordered.is_empty() || !self.changed.ordered.is_empty() {
            self.expand_impacts();
            let mut impacted = self.impacted.ordered.clone();
            utf16_sort(&mut impacted);
            let mut revision_inputs = Map::from_iter([
                ("contract".into(), serde_json::to_value(&self.next)?),
                ("impacted".into(), json!(impacted)),
            ]);
            if let Some(css) = &scoped_patch_css {
                revision_inputs.insert("scopedPatchCss".into(), json!(css));
            }
            self.next.revision = hash_canonical_value(&revision_inputs.into());
            for assumption in &mut self.next.assumptions {
                let reset = self.impacted.contains(&assumption.eu_id)
                    || !confirmed_at_revision(assumption, &self.base.revision);
                if reset {
                    if assumption.status == kaiwu_contracts::AssumptionStatus::Confirmed {
                        invalidated_assumption_ids.push(assumption.assumption_id.clone());
                    }
                    assumption.status = kaiwu_contracts::AssumptionStatus::Open;
                    assumption.confirmed_at = None;
                }
                assumption.bound_snapshot_rev = self.next.revision.clone();
            }
        }
        let retained_edges: HashSet<_> = self.next.edges.iter().map(|edge| &edge.edge_id).collect();
        let lost_ids = self
            .removed
            .ordered
            .into_iter()
            .chain(
                self.base
                    .edges
                    .iter()
                    .filter(|edge| !retained_edges.contains(&edge.edge_id))
                    .map(|edge| edge.edge_id.clone()),
            )
            .collect();
        let unresolved_ids = unique(
            self.next
                .unresolved_regions
                .iter()
                .map(|region| region.region_id.clone())
                .chain(
                    self.next
                        .nodes
                        .iter()
                        .filter(|node| {
                            node.epistemic.origin == EpistemicOrigin::Unknown
                                || node.epistemic.validation == EpistemicValidation::Unknown
                        })
                        .map(|node| node.id.clone()),
                ),
        );
        let delta_ledger = SparseDeltaLedger {
            base_revision: self.base.revision.clone(),
            next_revision: self.next.revision.clone(),
            lost_ids,
            derived_ids: self
                .derived
                .ordered
                .into_iter()
                .filter(|id| !self.changed.contains(id))
                .collect(),
            changed_ids: self.changed.ordered,
            preserved_locked_ids: self
                .base
                .nodes
                .iter()
                .filter(|node| {
                    node.mutable == Mutability::Locked && !unresolved_ids.contains(&node.id)
                })
                .map(|node| node.id.clone())
                .collect(),
            unresolved_ids,
            opaque_preserved_refs: self.next.opaque_artifact_refs.clone(),
            extensions: Default::default(),
        };
        Ok(PatchOutput {
            next_contract: self.next,
            delta_ledger,
            impacted_node_ids: self.impacted.ordered,
            invalidated_assumption_ids,
            scoped_patch_css,
            scoped_patch_digest,
            base_contract_hash: hash_canonical(self.base)?,
        })
    }

    fn expand_impacts(&mut self) {
        let mut links = HashMap::new();
        fn link<'a>(links: &mut HashMap<&'a str, Vec<&'a str>>, from: &'a str, to: &'a str) {
            links.entry(from).or_default().push(to);
        }
        for reference in &self.change.impact_refs {
            if self.before.contains_key(reference.as_str())
                || self.next.nodes.iter().any(|node| node.id == *reference)
            {
                self.impacted.add(reference);
            }
            let atoms = atom_sections(&self.next.atoms)
                .into_iter()
                .find_map(|(_, atoms)| atoms.get(reference).map(|atom| &atom.used_by))
                .or_else(|| {
                    self.next
                        .atoms
                        .evidence
                        .get(reference)
                        .map(|atom| &atom.used_by)
                });
            for id in atoms.into_iter().flatten() {
                self.impacted.add(id);
            }
        }
        for edge in self.base.edges.iter().chain(&self.next.edges) {
            link(&mut links, &edge.source_eu_id, &edge.target_eu_id);
            link(&mut links, &edge.target_eu_id, &edge.source_eu_id);
            if self.change.impact_refs.contains(&edge.edge_id) {
                mark_edge_impact(&mut self.impacted, edge);
            }
        }
        for node in self.base.nodes.iter().chain(&self.next.nodes) {
            for transition in node.fsm.iter().flat_map(|fsm| &fsm.transitions) {
                link(&mut links, &node.id, &transition.target_eu_id);
                link(&mut links, &transition.target_eu_id, &node.id);
            }
            for parent in &node.epistemic.lineage.parent_refs {
                link(&mut links, parent, &node.id);
            }
        }
        let mut index = 0;
        while let Some(id) = self.impacted.ordered.get(index) {
            if let Some(neighbors) = links.get(id.as_str()) {
                for neighbor in neighbors {
                    self.impacted.add(neighbor);
                }
            }
            index += 1;
        }
    }
}

fn mark_edge_impact(impacted: &mut Ids, edge: &CausalEdge) {
    impacted.add(&edge.source_eu_id);
    impacted.add(&edge.target_eu_id);
}

fn atom_uses_mut<'a>(atoms: &'a mut AtomRegistry, reference: &str) -> Option<&'a mut Vec<String>> {
    if let Some(atom) = atoms.evidence.get_mut(reference) {
        return Some(&mut atom.used_by);
    }
    [
        &mut atoms.surface,
        &mut atoms.typography,
        &mut atoms.layout,
        &mut atoms.motion,
        &mut atoms.spatial3d,
        &mut atoms.narrative,
    ]
    .into_iter()
    .rev()
    .find_map(|section| section.get_mut(reference).map(|atom| &mut atom.used_by))
}

fn opaque_refs<'a>(opaque: &HashSet<&str>, node: &'a EUContractNode) -> Vec<&'a str> {
    std::iter::once(&node.id)
        .chain(&node.atom_refs)
        .chain(&node.epistemic.lineage.source_refs)
        .map(String::as_str)
        .filter(|reference| opaque.contains(reference))
        .collect()
}

fn reject_opaque_node(opaque: &HashSet<&str>, node: &EUContractNode) -> Result<(), KernelError> {
    let refs = opaque_refs(opaque, node);
    if refs.is_empty() {
        Ok(())
    } else {
        Err(opaque_violation(
            std::iter::once(node.id.as_str()).chain(refs),
        ))
    }
}

pub(crate) fn scoped_css_binding_allowed(contract: &EUContractGraph) -> bool {
    !contract
        .opaque_artifact_refs
        .iter()
        .any(|reference| reference == SCOPED_CSS_EVIDENCE_ID || reference == SCOPED_CSS_SOURCE_REF)
        && !contract.nodes.iter().any(|node| {
            node.mutable == Mutability::Locked
                && node
                    .atom_refs
                    .iter()
                    .any(|reference| reference == SCOPED_CSS_EVIDENCE_ID)
        })
        && contract
            .atoms
            .evidence
            .get(SCOPED_CSS_EVIDENCE_ID)
            .is_none_or(|evidence| {
                evidence.atom_id == SCOPED_CSS_EVIDENCE_ID
                    && evidence.source_ref == SCOPED_CSS_SOURCE_REF
                    && evidence.kind == kaiwu_contracts::EvidenceKind::AstStatic
                    && evidence.used_by.is_empty()
            })
}

fn slot_only_update(node: &EUContractNode, patch: &NodePartialPatch) -> bool {
    let identity = |reference: &ComponentRefContract| {
        let mut identity = reference.clone();
        identity.param_overrides.clear();
        identity
    };
    patch.name.is_none()
        && patch.role.is_none()
        && patch.fsm.is_none()
        && patch.spatial.is_none()
        && patch.assertions.is_none()
        && patch.component_ref.as_ref().is_none_or(|reference| {
            Some(identity(reference)) == node.component_ref.as_ref().map(identity)
        })
}

fn update_node(node: &mut EUContractNode, patch: &NodePartialPatch) {
    if let Some(name) = &patch.name {
        node.name.clone_from(name);
    }
    if let Some(role) = &patch.role {
        node.role.clone_from(role);
    }
    if let Some(component) = &patch.component_ref {
        node.component_ref = Some(component.clone());
    }
    if let Some(fsm) = &patch.fsm {
        node.fsm = Some(fsm.clone());
    }
    if let Some(spatial) = &patch.spatial {
        node.spatial = Some(spatial.clone());
    }
    if let Some(assertions) = &patch.assertions {
        node.assertions.clone_from(assertions);
    }
    if let Some(refs) = &patch.atom_refs {
        node.atom_refs.clone_from(refs);
    }
}

fn valid_node_fields(node: &EUContractNode) -> bool {
    !node.name.is_empty()
        && !node.role.is_empty()
        && !node.node_kind.is_empty()
        && node.component_ref.as_ref().is_none_or(|component| {
            !component.registry_id.is_empty()
                && !component.version_range.is_empty()
                && !component.variant.is_empty()
        })
        && node.fsm.as_ref().is_none_or(|fsm| {
            !fsm.initial.is_empty()
                && !fsm.states.is_empty()
                && !fsm.states.iter().any(String::is_empty)
                && fsm.transitions.iter().all(|transition| {
                    !transition.on.is_empty()
                        && !transition.target.is_empty()
                        && !transition.target_eu_id.is_empty()
                })
        })
        && node.spatial.as_ref().is_none_or(|spatial| {
            spatial.max_draw_calls != Some(0)
                && spatial.max_triangles != Some(0)
                && spatial
                    .max_sync_drift_px
                    .is_none_or(|px| px.is_finite() && px > 0.0)
                && spatial.scroll_anchor.as_ref().is_none_or(|anchor| {
                    !anchor.chapter_id.is_empty()
                        && anchor.range.iter().all(|value| (0.0..=1.0).contains(value))
                })
        })
        && node
            .assertions
            .iter()
            .all(|assertion| !assertion.rule_id.is_empty())
}

fn valid_edge_fields(edge: &CausalEdge) -> bool {
    !edge.label.is_empty()
        && edge.replay_plan.as_ref().is_none_or(|plan| {
            (1..=8).contains(&plan.steps.len())
                && plan.steps.iter().all(|step| {
                    step.selector.as_ref().is_none_or(|value| !value.is_empty())
                        && step
                            .expect_attr
                            .as_ref()
                            .is_none_or(|value| !value.is_empty())
                })
        })
}

fn downgrade(epistemic: &mut EpistemicState) {
    if epistemic.validation == EpistemicValidation::Verified {
        epistemic.validation = EpistemicValidation::Pending;
    }
}

pub(crate) fn opaque_violation(ids: impl IntoIterator<Item = impl AsRef<str>>) -> KernelError {
    KernelError::new(
        OPAQUE_REGION_VIOLATION,
        "Opaque artifact references are protected.",
    )
    .with_ids(ids)
}

fn locked_violation(ids: impl IntoIterator<Item = impl AsRef<str>>) -> KernelError {
    KernelError::new(
        LOCKED_NODE_VIOLATION,
        "The change would modify a protected EU field.",
    )
    .with_ids(ids)
}

fn scope_violation(
    message: impl Into<String>,
    ids: impl IntoIterator<Item = impl AsRef<str>>,
) -> KernelError {
    KernelError::new(WRITE_SET_OUT_OF_BOUNDS, message).with_ids(ids)
}
