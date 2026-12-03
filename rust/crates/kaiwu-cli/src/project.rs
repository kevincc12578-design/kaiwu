use std::{collections::HashMap, fs, io, path::Path, time::Instant};

use http::StatusCode;
use kaiwu_contracts::{
    AdjudicationTier, AdmissionStatus, AssumptionStatus, ChangeInputEU, EUContractGraph,
    EngineeringVerdict, EvidenceEntry, EvidenceKind, Mutability, PatchActorRole, PolicyId,
    ScopedProofWitness, TemplateFormat, TemplateManifestEntry, TemplateTier, VisualReviewStatus,
    audit_contract_semantics, hash_canonical, hash_canonical_value, is_valid_project_id,
};
use kaiwu_kernel::{
    AssumptionAction, LatestRevision, PatchCircuitBreaker, ProjectSummary, RevisionStore,
    SCOPED_CSS_EVIDENCE_ID, SCOPED_CSS_SOURCE_REF, apply_patch, compare_locked_geometry,
    locked_geometry, manage_assumptions, signoff_visual_review, visual_contract_hash,
};
use serde::Deserialize;
use serde_json::{Value, json};

use crate::{
    artifact::Artifact,
    engine::{KaiwuEngine, Surface},
    error::{EngineError, Result},
    proof::VerifiedProof,
};

pub struct Project {
    pub latest: LatestRevision,
    pub entry: Option<TemplateManifestEntry>,
    pub digest: Option<String>,
    pub stored: bool,
}

impl Project {
    pub fn contract(&self) -> &EUContractGraph {
        &self.latest.contract
    }

    pub fn format(&self) -> TemplateFormat {
        self.entry
            .as_ref()
            .map_or(TemplateFormat::V36Dual, |entry| entry.format)
    }

    fn template_backed_dual(&self) -> bool {
        self.entry
            .as_ref()
            .is_some_and(|entry| entry.format == TemplateFormat::V36Dual)
    }
}

#[derive(Default, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct ProjectVerifyOptions {
    #[serde(default)]
    pub force_rebuild: bool,
    #[serde(default)]
    pub policy_id: PolicyId,
    pub shots_dir: Option<std::path::PathBuf>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct AssumptionRequest {
    pub action: AssumptionAction,
    pub assumption_id: Option<String>,
    pub expected_revision: String,
}

pub struct ReviewRequest<'a> {
    pub expected_revision: Option<&'a str>,
    pub status: VisualReviewStatus,
    pub reviewer: &'a str,
    pub notes: Option<&'a str>,
    pub shots_checked: &'a [String],
}

pub struct ProjectVerification {
    pub proof: VerifiedProof,
    pub duration_ms: u128,
}

pub struct ProjectPatch {
    pub project: Project,
    pub delta: Value,
    pub preview: Option<Artifact>,
}

impl KaiwuEngine {
    pub fn resolve_project(&self, id: &str, surface: Surface) -> Result<Project> {
        if !is_valid_project_id(id) {
            return Err(EngineError::invalid("Invalid project ID."));
        }
        let entry = self
            .templates()
            .entries()?
            .into_iter()
            .find(|entry| entry.project_id == id);
        let summary = self
            .store()
            .list_summaries()?
            .into_iter()
            .find(|summary| summary.project_id == id);
        self.resolve_known(id, entry, summary.as_ref(), surface)
    }

    fn resolve_known(
        &self,
        id: &str,
        entry: Option<TemplateManifestEntry>,
        summary: Option<&ProjectSummary>,
        surface: Surface,
    ) -> Result<Project> {
        let store = self.store();
        if let Some(mut latest) = store.get_latest(id)? {
            let mut digest = summary.and_then(|summary| summary.content_digest.clone());
            if let Some(entry) = &entry
                && surface == Surface::Workbench
            {
                let (mut seed, next_digest) = self.templates().contract(entry)?;
                if digest.as_ref() != Some(&next_digest) {
                    let base = &latest.contract.revision;
                    seed.revision = hash_canonical_value(
                        &json!({"baseRevision": base, "contentDigest": next_digest}),
                    );
                    for assumption in &mut seed.assumptions {
                        assumption.bound_snapshot_rev.clone_from(&seed.revision);
                    }
                    store.save_contract_atomic(&seed, Some(base))?;
                    store.save_content_digest(id, &next_digest)?;
                    latest = store.get_latest(id)?.ok_or_else(|| project_not_found(id))?;
                    digest = Some(next_digest);
                    self.clear_circuit(id);
                }
            }
            return Ok(Project {
                latest,
                entry,
                digest,
                stored: true,
            });
        }
        let entry = entry.ok_or_else(|| project_not_found(id))?;
        let (contract, digest) = self.templates().contract(&entry)?;
        Ok(Project {
            latest: LatestRevision {
                contract,
                witness: None,
                visual_review: None,
            },
            entry: Some(entry),
            digest: Some(digest),
            stored: false,
        })
    }

    fn writable_project(&self, id: &str, surface: Surface) -> Result<Project> {
        let mut project = self.resolve_project(id, surface)?;
        if project.stored {
            return Ok(project);
        }
        let store = self.store();
        fs::create_dir_all(store.root())?;
        let staging = tempfile::Builder::new()
            .prefix(".mount-")
            .tempdir_in(store.root())?;
        let staged = RevisionStore::new(staging.path());
        staged.save_contract_atomic(project.contract(), None)?;
        if let Some(digest) = &project.digest {
            staged.save_content_digest(id, digest)?;
        }
        if let Some(proof) = project
            .entry
            .as_ref()
            .and_then(|entry| self.template_proof(entry, project.contract()))
        {
            if let Some(observation) = &proof.observation {
                staged.save_observation_atomic(id, observation)?;
            }
            staged.save_witness_atomic(&proof.witness)?;
            project.latest.visual_review = proof.witness.visual_review.clone().flatten();
            project.latest.witness = Some(proof.witness);
        }
        if let Err(error) = fs::rename(staging.path().join(id), store.root().join(id)) {
            if store.get_latest(id)?.is_some() {
                return self.resolve_project(id, surface);
            }
            return Err(error.into());
        }
        project.stored = true;
        Ok(project)
    }

    pub async fn projects_list(&self) -> Result<Value> {
        let mut summaries: HashMap<_, _> = self
            .store()
            .list_summaries()?
            .into_iter()
            .map(|summary| (summary.project_id.clone(), summary))
            .collect();
        let entries = self.templates().entries()?;
        let mut projects = Vec::with_capacity(entries.len() + summaries.len());
        for entry in entries {
            let id = entry.project_id.clone();
            let _writer = self.project_writer(&id).await;
            let summary = summaries.remove(&id);
            let project =
                self.resolve_known(&id, Some(entry), summary.as_ref(), Surface::Workbench)?;
            let previous =
                summary.filter(|summary| summary.revision == project.contract().revision);
            projects.push(self.project_summary(&project, previous.as_ref())?);
        }
        for (id, summary) in summaries {
            if matches!(
                id.as_str(),
                "kaiwu-pro-workbench" | "kaiwu-spatial-showcase"
            ) {
                continue;
            }
            if summary.revision == "unavailable" {
                let mut row = serde_json::to_value(summary)?;
                row.as_object_mut()
                    .expect("summary object")
                    .extend(metadata(None));
                row["witnessVerifiedOffline"] = json!(false);
                projects.push(row);
            } else {
                let _writer = self.project_writer(&id).await;
                let project = self.resolve_known(&id, None, Some(&summary), Surface::Workbench)?;
                projects.push(self.project_summary(&project, Some(&summary))?);
            }
        }
        projects.sort_by(|left, right| {
            left["sortOrder"]
                .as_u64()
                .cmp(&right["sortOrder"].as_u64())
                .then_with(|| left["projectId"].as_str().cmp(&right["projectId"].as_str()))
        });
        Ok(json!(projects))
    }

    fn project_summary(
        &self,
        project: &Project,
        summary: Option<&ProjectSummary>,
    ) -> Result<Value> {
        let contract = project.contract();
        let proof = self.project_proof(project, None);
        let witness = proof.as_ref().map(|proof| &proof.witness);
        let mut output = json!({
            "projectId": contract.project_id, "title": contract.title, "revision": contract.revision,
            "primaryBranch": contract.primary_branch, "activeDomains": contract.active_domains,
            "openAssumptions": open_assumptions(contract),
            "updatedAt": summary.map(|summary| summary.updated_at.as_str())
                .or_else(|| witness.map(|witness| witness.issued_at.as_str())).unwrap_or("1970-01-01T00:00:00.000Z"),
        });
        if let Some(digest) = &project.digest {
            output["contentDigest"] = json!(digest);
        }
        let fields = output.as_object_mut().expect("summary object");
        fields.extend(metadata(project.entry.as_ref()));
        fields.extend(proof_fields(witness));
        Ok(output)
    }

    pub fn inspect(&self, id: &str) -> Result<Value> {
        let project = self.resolve_project(id, Surface::Mcp)?;
        let contract = project.contract();
        let proof = self.project_proof(&project, None);
        let witness = proof.as_ref().map(|proof| &proof.witness);
        let format = self.effective_format(&project, contract)?;
        let mut result = json!({
            "version": kaiwu_contracts::KAIWU_VERSION, "source": if project.stored { "stored" } else { "template" },
            "projectId": id, "revision": contract.revision, "format": format, "title": contract.title,
            "primaryBranch": contract.primary_branch, "activeDomains": contract.active_domains,
            "lockedEuIds": locked_ids(contract, false), "euCount": contract.nodes.len(),
            "openAssumptionsCount": open_assumptions(contract),
            "semanticHealth": audit_contract_semantics(contract, format == TemplateFormat::V36Dual),
            "latestWitness": witness, "witnessVerifiedOffline": witness.is_some(), "permissions": permissions(witness),
            "capabilities": { "totalRules": kaiwu_kernel::all_rules().len(), "registryCount": self.registry_count()?,
                "supportsScopedCssPatch": true, "supportsVisualReviewSignoff": true },
        });
        if let Some(digest) = project.digest {
            result["contentDigest"] = json!(digest);
        }
        Ok(result)
    }

    fn clear_circuit(&self, id: &str) {
        self.circuits
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
            .remove(id);
    }

    pub async fn apply_project_patch(
        &self,
        id: &str,
        mut change: ChangeInputEU,
        surface: Surface,
    ) -> Result<ProjectPatch> {
        if change.project_id != id {
            return Err(EngineError::new(
                StatusCode::BAD_REQUEST,
                "PROJECT_MISMATCH",
                "The patch projectId does not match the path.",
            ));
        }
        let _writer = self.project_writer(id).await;
        let mut project = self.writable_project(id, surface)?;
        let base = project.contract();
        change.actor_role = Some(PatchActorRole::PatchAgent);
        let patch = {
            let mut circuits = self
                .circuits
                .lock()
                .unwrap_or_else(std::sync::PoisonError::into_inner);
            let breaker = circuits
                .entry(id.into())
                .or_insert_with(|| PatchCircuitBreaker::new(base));
            apply_patch(base, &change, breaker)?
        };
        let dual_http = surface == Surface::Workbench && project.template_backed_dual();
        if surface == Surface::Workbench && !dual_http && patch.scoped_patch_css.is_some() {
            return Err(EngineError::new(
                StatusCode::UNPROCESSABLE_ENTITY,
                "STYLE_PATCH_UNSUPPORTED",
                "Scoped CSS requires a dual-artifact project.",
            ));
        }
        let baseline_css = self.store().read_contract_scoped_css(base)?;
        let mut next = patch.next_contract.clone();
        let css = patch.scoped_patch_css.as_ref().map(|fragment| {
            baseline_css.as_ref().map_or_else(
                || fragment.clone(),
                |baseline| format!("{baseline}\n{fragment}"),
            )
        });
        let digest = css.as_ref().map(hash_canonical).transpose()?;
        if let Some(digest) = &digest {
            next.atoms.evidence.insert(
                SCOPED_CSS_EVIDENCE_ID.into(),
                EvidenceEntry {
                    atom_id: SCOPED_CSS_EVIDENCE_ID.into(),
                    source_ref: SCOPED_CSS_SOURCE_REF.into(),
                    kind: EvidenceKind::AstStatic,
                    digest: digest.clone(),
                    used_by: Vec::new(),
                    extensions: Default::default(),
                },
            );
        }
        let ids = locked_ids(base, true);
        let check_geometry = !ids.is_empty() && (dual_http || css.is_some());
        let changed = next.revision != base.revision;
        let effective_css = css.as_deref().or(baseline_css.as_deref());
        if changed && (dual_http || check_geometry) {
            let candidate = self.standalone(&project, &next, effective_css)?;
            let observation = self.observe(&next, &candidate, None).await?;
            let baseline_artifact = self.standalone(&project, base, baseline_css.as_deref())?;
            let prior = self.project_proof(&project, Some(&baseline_artifact.hash));
            let mut issue = None;
            if check_geometry {
                let baseline = match prior.as_ref().and_then(|proof| proof.observation.as_ref()) {
                    Some(observation) if locked_geometry(Some(observation), &ids).is_some() => {
                        observation.clone()
                    }
                    _ => self.observe(base, &baseline_artifact, None).await?,
                };
                issue = compare_locked_geometry(
                    locked_geometry(Some(&baseline), &ids),
                    locked_geometry(Some(&observation), &[]),
                )
                .err()
                .map(Into::into);
            }
            if dual_http || issue.is_some() {
                let policy = prior.as_ref().and_then(|proof| proof.witness.policy_id);
                let witness =
                    self.adjudicate(&next, &observation, &candidate.hash, policy, None)?;
                if dual_http && witness.engineering != Some(EngineeringVerdict::Pass) {
                    issue.get_or_insert_with(|| {
                        EngineError::new(
                            StatusCode::UNPROCESSABLE_ENTITY,
                            "PATCH_VERIFICATION_FAILED",
                            "The patch failed engineering verification.",
                        )
                        .details(json!(
                            witness
                                .rule_results
                                .iter()
                                .filter(|rule| matches!(
                                    rule.verdict,
                                    kaiwu_contracts::RuleVerdict::Fail
                                        | kaiwu_contracts::RuleVerdict::Unknown
                                ))
                                .collect::<Vec<_>>()
                        ))
                    });
                }
                if let Some(error) = issue {
                    return Err(self.record_failed_patch(base, &next, &witness, error)?);
                }
            }
        }
        let preview = if surface == Surface::Workbench {
            Some(self.preview_project(
                &project,
                &next,
                effective_css,
                self.control_origin(),
                None,
            )?)
        } else {
            None
        };
        if dual_http {
            self.resolve_project(id, surface)?;
        }
        let saved = self.store().save_patch_atomic(&patch)?;
        if changed {
            self.clear_circuit(id);
        }
        let mut delta = serde_json::to_value(patch.delta_ledger)?;
        if let Some(digest) = digest {
            delta["scopedPatchDigest"] = json!(digest);
            if check_geometry {
                delta["lockedGeometryVerified"] = json!(true);
            }
        }
        project.latest.contract = saved;
        Ok(ProjectPatch {
            project,
            delta,
            preview,
        })
    }

    fn record_failed_patch(
        &self,
        base: &EUContractGraph,
        next: &EUContractGraph,
        witness: &ScopedProofWitness,
        error: EngineError,
    ) -> Result<EngineError> {
        let mut circuits = self
            .circuits
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        let state = circuits
            .entry(base.project_id.clone())
            .or_insert_with(|| PatchCircuitBreaker::new(base));
        let mut codes = vec![error.body.code.clone()];
        if let Some(drifts) = error
            .body
            .details
            .as_ref()
            .and_then(|details| details.get("drifts"))
            .and_then(Value::as_array)
        {
            codes.extend(
                drifts.iter().map(|drift| {
                    format!("{}:{}:{}", drift["code"], drift["viewport"], drift["euId"])
                }),
            );
        }
        state.record_verification_attempt(next, witness, &codes)?;
        if let Some(reason) = state.halt_reason {
            Ok(EngineError::new(StatusCode::UNPROCESSABLE_ENTITY, reason, "The patch circuit halted and retained the current revision.")
                .details(json!({"failure": error.body.code, "details": error.body.details, "rollbackRevision": base.revision, "circuitBreakerHalted": true})))
        } else {
            Ok(error)
        }
    }

    pub async fn verify_project_proof(
        &self,
        id: &str,
        input: ProjectVerifyOptions,
        surface: Surface,
    ) -> Result<ProjectVerification> {
        let _writer = self.project_writer(id).await;
        let project = self.writable_project(id, surface)?;
        let contract = project.contract();
        let css = self.store().read_contract_scoped_css(contract)?;
        let started = Instant::now();
        let artifact = self.standalone(&project, contract, css.as_deref())?;
        if !input.force_rebuild
            && input.shots_dir.is_none()
            && let Some(proof) = self.project_proof(&project, Some(&artifact.hash))
            && proof.observation.is_some()
            && proof.witness.policy_id == Some(input.policy_id)
            && proof.witness.adjudication_tier != Some(AdjudicationTier::Tier1Partial)
        {
            if proof.witness.engineering == Some(EngineeringVerdict::Pass) {
                self.clear_circuit(id);
            }
            return Ok(ProjectVerification {
                proof,
                duration_ms: 0,
            });
        }
        let observation = self.observe(contract, &artifact, input.shots_dir).await?;
        let review = project
            .latest
            .visual_review
            .as_ref()
            .filter(|review| review.artifact_hash == artifact.hash);
        let witness = self.adjudicate(
            contract,
            &observation,
            &artifact.hash,
            Some(input.policy_id),
            review,
        )?;
        if surface == Surface::Workbench {
            self.resolve_project(id, surface)?;
        }
        if witness
            .observation_hash
            .as_ref()
            .and_then(Option::as_ref)
            .is_some()
        {
            self.store().save_observation_atomic(id, &observation)?;
        }
        self.store().save_witness_atomic(&witness)?;
        if witness.engineering == Some(EngineeringVerdict::Pass) {
            self.clear_circuit(id);
        }
        Ok(ProjectVerification {
            proof: VerifiedProof {
                witness,
                observation: Some(observation),
            },
            duration_ms: started.elapsed().as_millis(),
        })
    }

    pub async fn update_assumptions(
        &self,
        id: &str,
        input: AssumptionRequest,
        surface: Surface,
    ) -> Result<LatestRevision> {
        if input.action == AssumptionAction::Confirm && input.assumption_id.is_none() {
            return Err(EngineError::invalid(
                "assumptionId is required for action confirm",
            ));
        }
        let _writer = self.project_writer(id).await;
        let project = self.writable_project(id, surface)?;
        let mut updated = manage_assumptions(
            self.store(),
            id,
            &input.expected_revision,
            input.action,
            input.assumption_id.as_deref(),
            &self.signing_root()?,
        )?;
        if updated.contract.revision != project.contract().revision {
            self.clear_circuit(id);
        }
        updated.witness = self.stored_proof(&updated, None).map(|proof| proof.witness);
        Ok(updated)
    }

    pub async fn review_project(
        &self,
        id: &str,
        input: ReviewRequest<'_>,
        surface: Surface,
    ) -> Result<LatestRevision> {
        let _writer = self.project_writer(id).await;
        let project = self.writable_project(id, surface)?;
        let current = &project.contract().revision;
        let expected = input.expected_revision.unwrap_or(current);
        if expected != current {
            return Err(EngineError::new(
                StatusCode::CONFLICT,
                "REVISION_CONFLICT",
                "The visual review revision is stale.",
            ));
        }
        let requires_witness = || {
            EngineError::new(
                StatusCode::UNPROCESSABLE_ENTITY,
                if surface == Surface::Mcp {
                    "WITNESS_REQUIRED"
                } else {
                    "VISUAL_REVIEW_REQUIRES_WITNESS"
                },
                "Visual review requires the current verified full observation.",
            )
        };
        if surface == Surface::Workbench && project.template_backed_dual() {
            let css = self.store().read_contract_scoped_css(project.contract())?;
            let artifact = self.standalone(&project, project.contract(), css.as_deref())?;
            if self.project_proof(&project, Some(&artifact.hash)).is_none() {
                return Err(requires_witness());
            }
        }
        signoff_visual_review(
            self.store(),
            id,
            expected,
            input.status,
            input.reviewer,
            input.notes,
            input.shots_checked,
            &self.signing_root()?,
        )
        .map_err(|error| {
            if error.code == "VISUAL_REVIEW_REQUIRES_WITNESS" {
                requires_witness()
            } else {
                error.into()
            }
        })
    }

    pub fn effective_format(
        &self,
        project: &Project,
        contract: &EUContractGraph,
    ) -> Result<TemplateFormat> {
        if project.format() != TemplateFormat::LegacyHtml
            || (!project.stored && contract == project.contract())
        {
            return Ok(project.format());
        }
        let entry = project
            .entry
            .as_ref()
            .expect("legacy projects have a template");
        let (seed, _) = self.templates().contract(entry)?;
        let markup_hash = |mut contract: EUContractGraph| {
            contract.atoms.evidence.remove(SCOPED_CSS_EVIDENCE_ID);
            for node in &mut contract.nodes {
                node.epistemic.validation = kaiwu_contracts::EpistemicValidation::Unknown;
            }
            visual_contract_hash(&contract)
        };
        Ok(if markup_hash(seed)? == markup_hash(contract.clone())? {
            TemplateFormat::LegacyHtml
        } else {
            TemplateFormat::V36Dual
        })
    }
}

pub fn project_not_found(id: &str) -> EngineError {
    EngineError::new(
        StatusCode::NOT_FOUND,
        "PROJECT_NOT_FOUND",
        format!("Project not found: {id}"),
    )
}

fn open_assumptions(contract: &EUContractGraph) -> usize {
    contract
        .assumptions
        .iter()
        .filter(|assumption| {
            assumption.status != AssumptionStatus::Confirmed
                || assumption
                    .confirmed_at
                    .as_deref()
                    .is_none_or(|time| time.trim().is_empty())
                || assumption.bound_snapshot_rev != contract.revision
        })
        .count()
}

fn locked_ids(contract: &EUContractGraph, rendered: bool) -> Vec<String> {
    contract
        .nodes
        .iter()
        .filter(|node| node.mutable == Mutability::Locked && (!rendered || node.rendered))
        .map(|node| node.id.clone())
        .collect()
}

fn metadata(entry: Option<&TemplateManifestEntry>) -> serde_json::Map<String, Value> {
    serde_json::Map::from_iter([
        (
            "group".into(),
            json!(entry.map_or("项目", |entry| &entry.group)),
        ),
        (
            "tier".into(),
            json!(entry.map_or(TemplateTier::Sample, |entry| entry.tier)),
        ),
        (
            "sortOrder".into(),
            json!(entry.map_or(9_007_199_254_740_991, |entry| entry.sort_order)),
        ),
        (
            "format".into(),
            json!(entry.map_or(TemplateFormat::V36Dual, |entry| entry.format)),
        ),
    ])
}

pub fn permissions(witness: Option<&ScopedProofWitness>) -> Value {
    witness
        .and_then(|witness| witness.permissions.as_ref())
        .map_or_else(
            || json!({"preview": false, "stagingShare": false, "productionExport": false}),
            |permissions| json!(permissions),
        )
}

pub fn proof_fields(witness: Option<&ScopedProofWitness>) -> serde_json::Map<String, Value> {
    serde_json::Map::from_iter([
        (
            "admission".into(),
            json!(witness.map_or(AdmissionStatus::Blocked, |witness| witness.admission)),
        ),
        (
            "engineering".into(),
            json!(
                witness
                    .and_then(|witness| witness.engineering)
                    .unwrap_or(EngineeringVerdict::Unknown)
            ),
        ),
        (
            "visual".into(),
            json!(
                witness
                    .and_then(|witness| witness.visual)
                    .unwrap_or(VisualReviewStatus::Pending)
            ),
        ),
        (
            "policyId".into(),
            json!(
                witness
                    .and_then(|witness| witness.policy_id)
                    .unwrap_or_default()
            ),
        ),
        ("permissions".into(), permissions(witness)),
        ("witnessVerifiedOffline".into(), json!(witness.is_some())),
    ])
}

pub fn read_json_file(path: &Path) -> Result<Value> {
    let raw = fs::read_to_string(path)
        .map_err(|error| io::Error::new(error.kind(), format!("{}: {error}", path.display())))?;
    Ok(kaiwu_contracts::parse_canonical_json(
        raw.trim_start_matches('\u{feff}'),
    )?)
}
