mod disk;

use std::{
    fs,
    path::{Path, PathBuf},
};

use kaiwu_contracts::{
    AdmissionStatus, BranchId, DomainId, EUContractGraph, EngineeringVerdict, EvidenceEntry,
    EvidenceKind, KaiwuPermissions, PolicyId, RuntimeObservation, SchemaVersion,
    ScopedProofWitness, VisualReviewRecord, VisualReviewStatus,
    compute_observation_core_hash_value, hash_canonical, hash_canonical_value, is_valid_project_id,
    sha256_hex,
};
use serde::{Deserialize, Serialize};

pub use disk::RevisionWriteGuard;
use disk::{
    atomic_write, ensure_directory, io_error, is_directory, read_file, read_json, write_json,
};

use crate::{
    KernelError, PatchOutput, SCOPED_CSS_EVIDENCE_ID, SCOPED_CSS_SOURCE_REF,
    error::{REVISION_CONFLICT, SCOPED_CSS_DIGEST_MISMATCH, VISUAL_REVIEW_SCOPE_MISMATCH},
    model::{confirmed_at_revision, digest_hex, matching_review, now, nullable},
    operators::{
        patch::{opaque_violation, scoped_css_binding_allowed},
        verify_witness::blocked_permissions,
    },
    visual_contract_hash,
};

#[derive(Debug, Clone)]
pub struct RevisionStore {
    root: PathBuf,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectSummary {
    pub project_id: String,
    pub title: String,
    pub revision: String,
    pub primary_branch: BranchId,
    pub active_domains: Vec<DomainId>,
    pub admission: AdmissionStatus,
    pub open_assumptions: u64,
    pub updated_at: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub content_digest: Option<String>,
    #[serde(default = "unknown_engineering")]
    pub engineering: EngineeringVerdict,
    #[serde(default = "pending_visual")]
    pub visual: VisualReviewStatus,
    #[serde(default = "blocked_permissions")]
    pub permissions: KaiwuPermissions,
    #[serde(default)]
    pub policy_id: PolicyId,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LatestRevision {
    pub contract: EUContractGraph,
    pub witness: Option<ScopedProofWitness>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub visual_review: Option<VisualReviewRecord>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SavedObservation {
    pub observation_hash: String,
    pub path: PathBuf,
}

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Index {
    #[serde(flatten)]
    summary: ProjectSummary,
    contract_hash: String,
    #[serde(deserialize_with = "Option::deserialize")]
    witness_hash: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    witness_invalidation_reason: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    visual_review: Option<VisualReviewRecord>,
}

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Snapshot {
    contract: EUContractGraph,
    #[serde(deserialize_with = "Option::deserialize")]
    base_revision: Option<String>,
}

impl RevisionStore {
    pub fn new(root: impl Into<PathBuf>) -> Self {
        Self { root: root.into() }
    }

    pub fn root(&self) -> &Path {
        &self.root
    }

    fn project_path(&self, project_id: &str) -> Result<PathBuf, KernelError> {
        if !is_valid_project_id(project_id) {
            return Err(KernelError::new(
                "INVALID_PROJECT_ID",
                "Invalid project ID.",
            ));
        }
        Ok(self.root.join(project_id))
    }

    pub fn lock_project(&self, project_id: &str) -> Result<RevisionWriteGuard, KernelError> {
        let path = self.project_path(project_id)?;
        ensure_directory(&self.root)?;
        RevisionWriteGuard::acquire(path)
    }

    pub fn list_summaries(&self) -> Result<Vec<ProjectSummary>, KernelError> {
        if !is_directory(&self.root)? {
            return Ok(Vec::new());
        }
        let mut ids = Vec::new();
        for entry in fs::read_dir(&self.root).map_err(|error| io_error(&self.root, error))? {
            let entry = entry.map_err(|error| io_error(&self.root, error))?;
            let kind = entry
                .file_type()
                .map_err(|error| io_error(&entry.path(), error))?;
            if kind.is_dir()
                && let Ok(id) = entry.file_name().into_string()
                && is_valid_project_id(&id)
            {
                ids.push(id);
            }
        }
        ids.sort_unstable();
        Ok(ids
            .into_iter()
            .filter_map(|id| match read_index(&self.root.join(&id), &id) {
                Ok(index) => index.map(|index| index.summary),
                Err(_) => Some(ProjectSummary {
                    project_id: id,
                    title: "项目索引损坏".into(),
                    revision: "unavailable".into(),
                    primary_branch: BranchId::AppWorkbench,
                    active_domains: Vec::new(),
                    admission: AdmissionStatus::Blocked,
                    open_assumptions: 0,
                    updated_at: "1970-01-01T00:00:00.000Z".into(),
                    content_digest: None,
                    engineering: unknown_engineering(),
                    visual: pending_visual(),
                    permissions: blocked_permissions(),
                    policy_id: PolicyId::default(),
                }),
            })
            .collect())
    }

    pub fn get_latest(&self, project_id: &str) -> Result<Option<LatestRevision>, KernelError> {
        let project = self.project_path(project_id)?;
        if !is_directory(&self.root)? {
            return Ok(None);
        }
        read_index(&project, project_id)?
            .map(|index| read_latest(&project, &index))
            .transpose()
    }

    pub fn save_contract_atomic(
        &self,
        contract: &EUContractGraph,
        expected_base: Option<&str>,
    ) -> Result<String, KernelError> {
        validate_contract(contract)?;
        let guard = self.lock_project(&contract.project_id)?;
        let index = read_index(guard.project(), &contract.project_id)?;
        if index.as_ref().map(|index| index.summary.revision.as_str()) != expected_base {
            return Err(KernelError::new(
                REVISION_CONFLICT,
                format!(
                    "Expected revision {} for {}.",
                    expected_base.unwrap_or("(new project)"),
                    contract.project_id
                ),
            ));
        }
        let hash = hash_canonical(contract)?;
        if index.as_ref().is_some_and(|index| {
            index.summary.revision == contract.revision && index.contract_hash == hash
        }) {
            return Ok(contract.revision.clone());
        }
        self.read_contract_scoped_css(contract)?;
        publish_contract(&guard, contract, index.as_ref(), None, None, &now())?;
        Ok(contract.revision.clone())
    }

    /// Publish the sidecar before the immutable revision and its index pointer.
    pub fn save_patch_atomic(&self, patch: &PatchOutput) -> Result<EUContractGraph, KernelError> {
        let next = &patch.next_contract;
        let (guard, index, latest) =
            self.current(&next.project_id, &patch.delta_ledger.base_revision)?;
        if index.contract_hash != patch.base_contract_hash
            || next.revision != patch.delta_ledger.next_revision
        {
            return Err(KernelError::new(
                REVISION_CONFLICT,
                "The patch does not identify the saved base and its derived revision.",
            ));
        }
        let mut next = next.clone();
        let baseline = self.read_contract_scoped_css(&latest.contract)?;
        match (
            patch.scoped_patch_css.as_ref(),
            patch.scoped_patch_digest.as_deref(),
        ) {
            (Some(fragment), Some(digest)) if hash_canonical(fragment)? == digest => {
                let css = baseline.map_or_else(
                    || fragment.clone(),
                    |baseline| format!("{baseline}\n{fragment}"),
                );
                self.bind_scoped_css(&mut next, &css)?;
            }
            (None, None) => {}
            _ => {
                return Err(css_mismatch(
                    "The scoped CSS fragment does not match its digest.",
                ));
            }
        }
        validate_contract(&next)?;
        if next != latest.contract {
            publish_contract(&guard, &next, Some(&index), None, None, &now())?;
        }
        Ok(next)
    }

    pub fn save_witness_atomic(&self, witness: &ScopedProofWitness) -> Result<(), KernelError> {
        let (guard, index, latest) =
            self.current(&witness.project_id, &witness.snapshot_revision)?;
        if !bound_witness(witness, &latest.contract, &index.contract_hash)? {
            return Err(KernelError::new(
                REVISION_CONFLICT,
                "Witness assumption revision or contract scope is stale.",
            ));
        }
        let visual_hash = witness.visual_contract_hash.as_deref().unwrap_or_default();
        let keep = matching_review(
            index.visual_review.as_ref(),
            &witness.artifact_hash,
            visual_hash,
        );
        if let Some(review) = keep
            && (nullable(&witness.visual_review) != Some(review)
                || witness.visual != Some(review.status)
                || (review.status == VisualReviewStatus::Rejected
                    && witness
                        .permissions
                        .as_ref()
                        .is_some_and(|p| p.production_export)))
        {
            return Err(KernelError::new(
                VISUAL_REVIEW_SCOPE_MISMATCH,
                "The witness does not carry the current visual review.",
            ));
        }
        let review = matching_review(
            nullable(&witness.visual_review),
            &witness.artifact_hash,
            visual_hash,
        )
        .cloned();
        publish_witness(&guard, index, witness, review, &now())
    }

    pub fn save_observation_atomic(
        &self,
        project_id: &str,
        observation: &RuntimeObservation,
    ) -> Result<SavedObservation, KernelError> {
        let hash = compute_observation_core_hash_value(&serde_json::to_value(observation)?)?;
        if observation.observation_hash.is_some()
            && nullable(&observation.observation_hash) != Some(&hash)
        {
            return Err(KernelError::new(
                "OBSERVATION_HASH_MISMATCH",
                "The supplied observation hash does not match its measurements.",
            ));
        }
        let mut snapshot = observation.clone();
        snapshot.observation_hash = Some(Some(hash.clone()));
        let guard = self.lock_project(project_id)?;
        ensure_directory(&guard.project().join("observations"))?;
        let path = observation_path(guard.project(), &hash)?;
        let saved = read_observation(guard.project(), &hash)?;
        if let Some(saved) = saved {
            if hash_canonical(&saved)? != hash_canonical(&snapshot)? {
                return Err(KernelError::new(
                    "OBSERVATION_CONFLICT",
                    "The observation address already contains a different attestation.",
                ));
            }
        } else {
            guard.ensure_owned()?;
            write_json(&path, &snapshot)?;
        }
        Ok(SavedObservation {
            observation_hash: hash,
            path,
        })
    }

    pub fn read_observation_by_hash(
        &self,
        project_id: &str,
        observation_hash: &str,
    ) -> Result<Option<RuntimeObservation>, KernelError> {
        let project = self.project_path(project_id)?;
        observation_path(&project, observation_hash)?;
        if !is_directory(&self.root)? || !is_directory(&project)? {
            return Ok(None);
        }
        read_observation(&project, observation_hash)
    }

    pub fn save_content_digest(&self, project_id: &str, digest: &str) -> Result<(), KernelError> {
        if digest_hex(digest).is_none() {
            return Err(KernelError::new(
                "INVALID_CONTENT_DIGEST",
                "Expected a SHA-256 content digest.",
            ));
        }
        let guard = self.lock_project(project_id)?;
        let mut index = read_index(guard.project(), project_id)?.ok_or_else(|| {
            KernelError::new(
                "PROJECT_NOT_FOUND",
                "Save the project before its content digest.",
            )
        })?;
        if index.summary.content_digest.as_deref() != Some(digest) {
            index.summary.content_digest = Some(digest.into());
            write_index(&guard, &index)?;
        }
        Ok(())
    }

    pub fn invalidate_witness_atomic(
        &self,
        project_id: &str,
        reason: &str,
    ) -> Result<(), KernelError> {
        let project = self.project_path(project_id)?;
        if !is_directory(&self.root)? || !is_directory(&project)? {
            return Ok(());
        }
        let guard = self.lock_project(project_id)?;
        if let Some(mut index) = read_index(guard.project(), project_id)? {
            clear_witness(&mut index);
            index.visual_review = None;
            index.witness_invalidation_reason = Some(reason.into());
            index.summary.updated_at = now();
            write_index(&guard, &index)?;
        }
        Ok(())
    }

    pub fn write_scoped_css(&self, css: &str) -> Result<String, KernelError> {
        let digest = hash_canonical(&css)?;
        ensure_directory(&self.root)?;
        let path = self.scoped_css_path(&digest)?;
        let folder = self.root.join(".scoped-css");
        ensure_directory(&folder)?;
        if self.read_scoped_css(&digest)?.is_none() {
            atomic_write(&path, css.as_bytes())?;
        }
        Ok(digest)
    }

    pub fn read_scoped_css(&self, digest: &str) -> Result<Option<String>, KernelError> {
        let path = self.scoped_css_path(digest)?;
        if !is_directory(&self.root)? || !is_directory(&self.root.join(".scoped-css"))? {
            return Ok(None);
        }
        let Some(bytes) = read_file(&path)? else {
            return Ok(None);
        };
        let css =
            String::from_utf8(bytes).map_err(|_| css_mismatch("The stored CSS is not UTF-8."))?;
        if hash_canonical(&css)? != digest {
            return Err(css_mismatch(
                "Stored scoped CSS does not match its contract evidence.",
            ));
        }
        Ok(Some(css))
    }

    pub fn read_contract_scoped_css(
        &self,
        contract: &EUContractGraph,
    ) -> Result<Option<String>, KernelError> {
        let Some(evidence) = contract
            .atoms
            .evidence
            .get(SCOPED_CSS_EVIDENCE_ID)
            .filter(|evidence| evidence.source_ref == SCOPED_CSS_SOURCE_REF)
        else {
            return Ok(None);
        };
        self.read_scoped_css(&evidence.digest)?
            .ok_or_else(|| css_mismatch("The contract references a missing scoped CSS sidecar."))
            .map(Some)
    }

    pub fn bind_scoped_css(
        &self,
        contract: &mut EUContractGraph,
        css: &str,
    ) -> Result<String, KernelError> {
        if !scoped_css_binding_allowed(contract) {
            return Err(opaque_violation([SCOPED_CSS_EVIDENCE_ID]));
        }
        let digest = self.write_scoped_css(css)?;
        contract.atoms.evidence.insert(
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
        Ok(digest)
    }

    fn scoped_css_path(&self, digest: &str) -> Result<PathBuf, KernelError> {
        let hex = digest_hex(digest)
            .ok_or_else(|| css_mismatch("Expected a scoped CSS SHA-256 digest."))?;
        Ok(self.root.join(".scoped-css").join(format!("{hex}.css")))
    }

    pub(crate) fn current(
        &self,
        project_id: &str,
        expected: &str,
    ) -> Result<(RevisionWriteGuard, Index, LatestRevision), KernelError> {
        let guard = self.lock_project(project_id)?;
        let index = read_index(guard.project(), project_id)?
            .filter(|index| index.summary.revision == expected)
            .ok_or_else(|| {
                KernelError::new(
                    REVISION_CONFLICT,
                    "The operation requires the current saved revision.",
                )
            })?;
        let latest = read_latest(guard.project(), &index)?;
        Ok((guard, index, latest))
    }
}

fn unknown_engineering() -> EngineeringVerdict {
    EngineeringVerdict::Unknown
}
fn pending_visual() -> VisualReviewStatus {
    VisualReviewStatus::Pending
}

fn css_mismatch(message: &str) -> KernelError {
    KernelError::new(SCOPED_CSS_DIGEST_MISMATCH, message)
}

fn validate_contract(contract: &EUContractGraph) -> Result<(), KernelError> {
    if contract.revision.is_empty() || contract.title.is_empty() {
        return Err(KernelError::new(
            "SCHEMA_INVALID",
            "Revision and title are required.",
        ));
    }
    contract.validate().map_err(|errors| {
        KernelError::new("SCHEMA_INVALID", "Invalid EU contract graph.")
            .with_details(serde_json::json!(errors))
    })
}

fn revision_path(project: &Path, revision: &str) -> PathBuf {
    project
        .join("revisions")
        .join(format!("{}.json", sha256_hex(revision.as_bytes())))
}

fn witness_path(project: &Path, hash: &str) -> PathBuf {
    project
        .join("revisions")
        .join(format!("witness-{}.json", sha256_hex(hash.as_bytes())))
}

fn observation_path(project: &Path, hash: &str) -> Result<PathBuf, KernelError> {
    let hex = digest_hex(hash).ok_or_else(|| {
        KernelError::new(
            "INVALID_OBSERVATION_HASH",
            "Expected an observation SHA-256 digest.",
        )
    })?;
    Ok(project.join("observations").join(format!("obs-{hex}.json")))
}

fn read_index(project: &Path, id: &str) -> Result<Option<Index>, KernelError> {
    if !is_directory(project)? {
        return Ok(None);
    }
    let Some(raw) = read_json(&project.join("index.json"))? else {
        return Ok(None);
    };
    let index: Index = serde_json::from_value(raw)
        .map_err(|error| KernelError::new("CORRUPT_INDEX", error.to_string()))?;
    let summary = &index.summary;
    if summary.project_id != id
        || summary.title.is_empty()
        || summary.revision.is_empty()
        || summary.updated_at.is_empty()
        || digest_hex(&index.contract_hash).is_none()
        || index
            .witness_hash
            .as_deref()
            .is_some_and(|hash| digest_hex(hash).is_none())
        || summary
            .content_digest
            .as_deref()
            .is_some_and(|hash| digest_hex(hash).is_none())
    {
        return Err(KernelError::new(
            "CORRUPT_INDEX",
            format!("Invalid index for {id}."),
        ));
    }
    Ok(Some(index))
}

pub(crate) fn read_observation(
    project: &Path,
    hash: &str,
) -> Result<Option<RuntimeObservation>, KernelError> {
    if !is_directory(&project.join("observations"))? {
        return Ok(None);
    }
    let Some(raw) = read_json(&observation_path(project, hash)?)? else {
        return Ok(None);
    };
    if raw["observationHash"].as_str() != Some(hash)
        || compute_observation_core_hash_value(&raw)? != hash
    {
        return Err(KernelError::new(
            "CORRUPT_OBSERVATION",
            "Stored observation does not match its content address.",
        ));
    }
    let observation = serde_json::from_value(raw)
        .map_err(|error| KernelError::new("CORRUPT_OBSERVATION", error.to_string()))?;
    Ok(Some(observation))
}

fn bound_witness(
    witness: &ScopedProofWitness,
    contract: &EUContractGraph,
    contract_hash: &str,
) -> Result<bool, KernelError> {
    Ok(witness.project_id == contract.project_id
        && witness.snapshot_revision == contract.revision
        && witness.contract_hash == contract_hash
        && witness.assumption_rev == hash_canonical(&contract.assumptions)?
        && (witness.schema_version == SchemaVersion::V35
            || witness.visual_contract_hash.as_deref() == Some(&visual_contract_hash(contract)?)))
}

fn read_latest(project: &Path, index: &Index) -> Result<LatestRevision, KernelError> {
    let corrupt = || {
        KernelError::new(
            "CORRUPT_INDEX",
            format!(
                "Index and snapshot differ for {}.",
                index.summary.project_id
            ),
        )
    };
    if !is_directory(&project.join("revisions"))? {
        return Err(corrupt());
    }
    let raw = read_json(&revision_path(project, &index.summary.revision))?.ok_or_else(corrupt)?;
    if hash_canonical_value(&raw["contract"]) != index.contract_hash {
        return Err(corrupt());
    }
    let Snapshot { contract, .. } = serde_json::from_value(raw).map_err(|_| corrupt())?;
    if contract.project_id != index.summary.project_id
        || contract.revision != index.summary.revision
        || validate_contract(&contract).is_err()
    {
        return Err(corrupt());
    }
    let review = index.visual_review.as_ref();
    if let Some(review) = review
        && review.visual_contract_hash != visual_contract_hash(&contract)?
    {
        return Err(KernelError::new(
            "CORRUPT_INDEX",
            "The visual review is not scoped to the saved visual contract.",
        ));
    }
    let witness = if let Some(hash) = &index.witness_hash {
        let corrupt = || {
            KernelError::new(
                "CORRUPT_WITNESS",
                format!(
                    "Witness is not bound to {} at {}.",
                    index.summary.project_id, index.summary.revision
                ),
            )
        };
        let raw = read_json(&witness_path(project, hash))?.ok_or_else(corrupt)?;
        if hash_canonical_value(&raw) != *hash {
            return Err(corrupt());
        }
        let witness: ScopedProofWitness = serde_json::from_value(raw).map_err(|_| corrupt())?;
        if !bound_witness(&witness, &contract, &index.contract_hash)?
            || review.is_some_and(|review| {
                review.artifact_hash != witness.artifact_hash
                    || nullable(&witness.visual_review) != Some(review)
            })
        {
            return Err(corrupt());
        }
        Some(witness)
    } else {
        None
    };
    Ok(LatestRevision {
        contract,
        witness,
        visual_review: review.cloned(),
    })
}

fn write_index(guard: &RevisionWriteGuard, index: &Index) -> Result<(), KernelError> {
    guard.ensure_owned()?;
    write_json(&guard.project().join("index.json"), index)
}

fn clear_witness(index: &mut Index) {
    index.witness_hash = None;
    index.summary.admission = AdmissionStatus::Blocked;
    index.summary.engineering = unknown_engineering();
    index.summary.visual = pending_visual();
    index.summary.permissions = blocked_permissions();
}

fn write_witness(
    guard: &RevisionWriteGuard,
    index: &mut Index,
    witness: &ScopedProofWitness,
) -> Result<(), KernelError> {
    let hash = hash_canonical(witness)?;
    let path = witness_path(guard.project(), &hash);
    if let Some(raw) = read_json(&path)? {
        if hash_canonical_value(&raw) != hash {
            return Err(KernelError::new(
                "CORRUPT_WITNESS",
                "The witness does not match its content address.",
            ));
        }
    } else {
        guard.ensure_owned()?;
        write_json(&path, witness)?;
    }
    index.witness_hash = Some(hash);
    index.witness_invalidation_reason = None;
    index.summary.admission = witness.admission;
    index.summary.engineering = witness.engineering.unwrap_or_else(unknown_engineering);
    index.summary.visual = witness.visual.unwrap_or_else(pending_visual);
    index.summary.permissions = witness
        .permissions
        .clone()
        .unwrap_or_else(blocked_permissions);
    index.summary.policy_id = witness.policy_id.unwrap_or_default();
    Ok(())
}

pub(crate) fn publish_witness(
    guard: &RevisionWriteGuard,
    mut index: Index,
    witness: &ScopedProofWitness,
    review: Option<VisualReviewRecord>,
    updated_at: &str,
) -> Result<(), KernelError> {
    write_witness(guard, &mut index, witness)?;
    index.visual_review = review;
    index.summary.updated_at = updated_at.into();
    write_index(guard, &index)
}

pub(crate) fn publish_contract(
    guard: &RevisionWriteGuard,
    contract: &EUContractGraph,
    previous: Option<&Index>,
    witness: Option<&ScopedProofWitness>,
    review: Option<VisualReviewRecord>,
    updated_at: &str,
) -> Result<(), KernelError> {
    let project = guard.project();
    ensure_directory(&project.join("revisions"))?;
    let target = revision_path(project, &contract.revision);
    let snapshot = Snapshot {
        contract: contract.clone(),
        base_revision: previous.map(|index| index.summary.revision.clone()),
    };
    if let Some(stored) = read_json(&target)? {
        if hash_canonical_value(&stored) != hash_canonical(&snapshot)? {
            return Err(KernelError::new(
                REVISION_CONFLICT,
                format!(
                    "Revision {} already identifies another snapshot.",
                    contract.revision
                ),
            ));
        }
    } else {
        guard.ensure_owned()?;
        write_json(&target, &snapshot)?;
    }
    let mut index = Index {
        summary: ProjectSummary {
            project_id: contract.project_id.clone(),
            title: contract.title.clone(),
            revision: contract.revision.clone(),
            primary_branch: contract.primary_branch,
            active_domains: contract.active_domains.clone(),
            admission: AdmissionStatus::Blocked,
            updated_at: updated_at.into(),
            engineering: unknown_engineering(),
            visual: pending_visual(),
            permissions: blocked_permissions(),
            open_assumptions: contract
                .assumptions
                .iter()
                .filter(|item| !confirmed_at_revision(item, &contract.revision))
                .count() as u64,
            content_digest: previous.and_then(|index| index.summary.content_digest.clone()),
            policy_id: previous.map_or_else(PolicyId::default, |index| index.summary.policy_id),
        },
        contract_hash: hash_canonical(contract)?,
        witness_hash: None,
        witness_invalidation_reason: None,
        visual_review: review,
    };
    if let Some(witness) = witness {
        write_witness(guard, &mut index, witness)?;
    }
    if let Some(review) = &index.visual_review {
        index.summary.visual = review.status;
    }
    write_index(guard, &index)
}
