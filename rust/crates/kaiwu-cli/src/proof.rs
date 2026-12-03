use std::{
    fs,
    path::{Path, PathBuf},
};

use http::StatusCode;
use kaiwu_contracts::{
    DomainId, EUContractGraph, PolicyId, RuntimeObservation, ScopedProofWitness,
    TemplateManifestEntry, TrustRootMaterial, VisualReviewRecord, WitnessBundle, hash_canonical,
    load_or_create_trust_root, load_public_trust_root,
};
use kaiwu_kernel::{
    AdmitInput, LatestRevision, VerifyWitnessInput, VerifyWitnessReport, admit,
    verify_witness_offline,
};
use kaiwu_verifier::{VerifierError, VerifyRunOptions, verify_run};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

use crate::{
    artifact::Artifact,
    engine::KaiwuEngine,
    error::{EngineError, Result},
    project::{Project, read_json_file},
};

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct LocalVerifyOptions {
    pub contract: EUContractGraph,
    pub artifact_dir: PathBuf,
    pub artifact_hash: Option<String>,
    pub source_dir: Option<PathBuf>,
    pub policy_id: Option<PolicyId>,
    pub timeout_ms: Option<u64>,
    #[serde(default)]
    pub include_kit_slider_extremes: bool,
    pub shots_dir: Option<PathBuf>,
}

pub struct VerifiedProof {
    pub witness: ScopedProofWitness,
    pub observation: Option<RuntimeObservation>,
}

impl KaiwuEngine {
    pub fn signing_root(&self) -> Result<TrustRootMaterial> {
        load_or_create_trust_root(Some(&self.config.trust_root_dir)).map_err(trust_error)
    }

    fn public_root(&self) -> Result<TrustRootMaterial> {
        load_public_trust_root(Some(&self.config.trust_root_dir)).map_err(trust_error)
    }

    pub fn template_proof(
        &self,
        entry: &TemplateManifestEntry,
        contract: &EUContractGraph,
    ) -> Option<VerifiedProof> {
        let bundle = self.templates().witness(entry).ok().flatten()?;
        let root = self.public_root().ok()?;
        let report = verify_witness_offline(VerifyWitnessInput {
            witness: &bundle.witness,
            contract,
            artifact_hash: bundle
                .artifact_hash
                .as_deref()
                .unwrap_or(&bundle.witness.artifact_hash),
            public_key_pem: &root.public_key_pem,
            expected_policy_id: bundle.expected_policy_id,
            observation: bundle.observation.as_ref().and_then(Option::as_ref),
        });
        report.ok.then(|| VerifiedProof {
            witness: bundle.witness,
            observation: bundle.observation.flatten(),
        })
    }

    pub fn stored_proof(
        &self,
        latest: &LatestRevision,
        expected_hash: Option<&str>,
    ) -> Option<VerifiedProof> {
        let witness = latest.witness.as_ref()?;
        witness.witness_attestation.as_ref()?.as_ref()?;
        let observation = match witness.observation_hash.as_ref().and_then(Option::as_deref) {
            Some(hash) => Some(
                self.store()
                    .read_observation_by_hash(&latest.contract.project_id, hash)
                    .ok()
                    .flatten()?,
            ),
            None => None,
        };
        let root = self.public_root().ok()?;
        let report = verify_witness_offline(VerifyWitnessInput {
            witness,
            contract: &latest.contract,
            artifact_hash: expected_hash.unwrap_or(&witness.artifact_hash),
            public_key_pem: &root.public_key_pem,
            expected_policy_id: None,
            observation: observation.as_ref(),
        });
        report.ok.then(|| VerifiedProof {
            witness: witness.clone(),
            observation,
        })
    }

    pub fn project_proof(
        &self,
        project: &Project,
        expected_hash: Option<&str>,
    ) -> Option<VerifiedProof> {
        if project.stored {
            return self.stored_proof(&project.latest, expected_hash);
        }
        let proof = self.template_proof(project.entry.as_ref()?, project.contract())?;
        expected_hash
            .is_none_or(|hash| hash == proof.witness.artifact_hash)
            .then_some(proof)
    }

    pub fn adjudicate(
        &self,
        contract: &EUContractGraph,
        observation: &RuntimeObservation,
        artifact_hash: &str,
        policy: Option<PolicyId>,
        review: Option<&VisualReviewRecord>,
    ) -> Result<ScopedProofWitness> {
        let root = self.signing_root()?;
        let mut input = AdmitInput::new(contract, artifact_hash);
        input.observation = Some(observation);
        input.policy_id = policy;
        input.visual_review = review;
        input.trust_root = Some(&root);
        let witness = admit(input)?;
        let report = verify_witness_offline(VerifyWitnessInput {
            witness: &witness,
            contract,
            artifact_hash,
            public_key_pem: &root.public_key_pem,
            expected_policy_id: policy,
            observation: witness
                .observation_hash
                .as_ref()
                .and_then(Option::as_ref)
                .map(|_| observation),
        });
        if !report.ok {
            return Err(EngineError::new(
                StatusCode::UNPROCESSABLE_ENTITY,
                "WITNESS_VERIFICATION_FAILED",
                "Offline Witness verification failed.",
            )
            .details(serde_json::to_value(report.errors)?));
        }
        Ok(witness)
    }

    pub async fn observe(
        &self,
        contract: &EUContractGraph,
        artifact: &Artifact,
        shots_dir: Option<PathBuf>,
    ) -> Result<RuntimeObservation> {
        let directory = tempfile::Builder::new().prefix("kaiwu-verify-").tempdir()?;
        fs::write(directory.path().join("index.html"), &artifact.html)?;
        verify_run(VerifyRunOptions {
            contract: contract.clone(),
            artifact_dir: directory.path().into(),
            source_dir: None,
            artifact_hash: artifact.hash.clone(),
            trust_root_dir: Some(self.config.trust_root_dir.clone()),
            timeout_ms: None,
            executable_path: None,
            include_kit_slider_extremes: contract.active_domains.contains(&DomainId::Kit),
            shots_dir,
            selected_probes: None,
            base_observation: None,
        })
        .await
        .map_err(verification_error)
    }

    pub async fn verify_local(&self, input: LocalVerifyOptions) -> Result<ScopedProofWitness> {
        input
            .contract
            .validate()
            .map_err(|issues| EngineError::invalid(issues.join("\n")))?;
        let artifact_dir = local_directory(&input.artifact_dir)?;
        let artifact_hash = match input.artifact_hash {
            Some(hash) => hash,
            None => hash_artifact_directory(&artifact_dir)?,
        };
        let output = verify_run(VerifyRunOptions {
            contract: input.contract.clone(),
            artifact_dir,
            source_dir: input
                .source_dir
                .as_deref()
                .map(local_directory)
                .transpose()?,
            artifact_hash: artifact_hash.clone(),
            trust_root_dir: Some(self.config.trust_root_dir.clone()),
            timeout_ms: input.timeout_ms,
            executable_path: None,
            include_kit_slider_extremes: input.include_kit_slider_extremes,
            shots_dir: input.shots_dir,
            selected_probes: None,
            base_observation: None,
        })
        .await
        .map_err(verification_error)?;
        self.adjudicate(
            &input.contract,
            &output,
            &artifact_hash,
            input.policy_id,
            None,
        )
    }

    pub fn verify_bundle(&self, bundle: &WitnessBundle) -> Result<VerifyWitnessReport> {
        let root = self.public_root()?;
        Ok(verify_witness_offline(VerifyWitnessInput {
            witness: &bundle.witness,
            contract: &bundle.contract,
            artifact_hash: bundle
                .artifact_hash
                .as_deref()
                .unwrap_or(&bundle.witness.artifact_hash),
            public_key_pem: &root.public_key_pem,
            expected_policy_id: bundle.expected_policy_id,
            observation: bundle.observation.as_ref().and_then(Option::as_ref),
        }))
    }

    pub fn verify_react_bundle(
        &self,
        bundle: &WitnessBundle,
    ) -> Result<Option<VerifyWitnessReport>> {
        let Some(react) = bundle.react.as_ref().and_then(Option::as_ref) else {
            return Ok(None);
        };
        let root = self.public_root()?;
        Ok(Some(verify_witness_offline(VerifyWitnessInput {
            witness: &react.witness,
            contract: &bundle.contract,
            artifact_hash: react
                .artifact_hash
                .as_deref()
                .unwrap_or(&react.witness.artifact_hash),
            public_key_pem: &root.public_key_pem,
            expected_policy_id: None,
            observation: react.observation.as_ref().and_then(Option::as_ref),
        })))
    }
}

pub fn witness_bundle_file(path: &Path) -> Result<WitnessBundle> {
    let error = |details: String| {
        EngineError::new(
            StatusCode::BAD_REQUEST,
            "INVALID_WITNESS_BUNDLE",
            "Expected a local JSON file containing a Witness bundle.",
        )
        .details(serde_json::json!(details))
    };
    if !local_path(path) || !fs::symlink_metadata(path).is_ok_and(|item| item.is_file()) {
        return Err(error("Expected a regular local file.".into()));
    }
    let resolved = fs::canonicalize(path).map_err(|cause| error(cause.to_string()))?;
    if !local_path(&resolved) {
        return Err(error("Expected a local file.".into()));
    }
    let value = read_json_file(&resolved).map_err(|cause| error(cause.to_string()))?;
    serde_json::from_value(value).map_err(|cause| error(cause.to_string()))
}

fn local_path(path: &Path) -> bool {
    !matches!(path.components().next(), Some(std::path::Component::Prefix(prefix))
        if matches!(prefix.kind(), std::path::Prefix::UNC(..) | std::path::Prefix::VerbatimUNC(..) | std::path::Prefix::DeviceNS(..)))
}

fn local_directory(path: &Path) -> Result<PathBuf> {
    let invalid = || {
        EngineError::new(
            StatusCode::BAD_REQUEST,
            "INVALID_ARTIFACT",
            format!("Expected a local artifact directory: {}", path.display()),
        )
    };
    if !local_path(path) || !fs::symlink_metadata(path).is_ok_and(|item| item.is_dir()) {
        return Err(invalid());
    }
    let resolved = fs::canonicalize(path).map_err(|_| invalid())?;
    if !local_path(&resolved) {
        return Err(invalid());
    }
    Ok(resolved)
}

#[derive(Serialize)]
struct ArtifactFileDigest {
    path: String,
    sha256: String,
}

fn hash_artifact_directory(root: &Path) -> Result<String> {
    let mut files = Vec::new();
    let mut pending = vec![root.to_path_buf()];
    while let Some(directory) = pending.pop() {
        for child in fs::read_dir(directory)? {
            let entry = child?;
            let kind = entry.file_type()?;
            let location = entry.path();
            if kind.is_dir() {
                pending.push(location);
            } else if kind.is_file() {
                let path = location
                    .strip_prefix(root)
                    .expect("artifact descendant")
                    .components()
                    .map(|segment| {
                        segment.as_os_str().to_str().ok_or_else(|| {
                            EngineError::invalid("Artifact filenames must be UTF-8.")
                        })
                    })
                    .collect::<Result<Vec<_>>>()?
                    .join("/");
                let mut digest = Sha256::new();
                std::io::copy(&mut fs::File::open(location)?, &mut digest)?;
                files.push(ArtifactFileDigest {
                    path,
                    sha256: hex::encode(digest.finalize()),
                });
            }
        }
    }
    files.sort_by(|a, b| a.path.encode_utf16().cmp(b.path.encode_utf16()));
    Ok(hash_canonical(&files)?)
}

fn trust_error(error: kaiwu_contracts::ContractError) -> EngineError {
    EngineError::new(
        StatusCode::UNPROCESSABLE_ENTITY,
        "TRUST_ROOT_UNAVAILABLE",
        "The local Ed25519 trust root is unavailable.",
    )
    .details(serde_json::json!(error.to_string()))
}

pub fn verification_error(error: VerifierError) -> EngineError {
    let (status, code) = match error {
        VerifierError::Input(_) => (StatusCode::BAD_REQUEST, "INVALID_ARGUMENT"),
        VerifierError::Timeout(_) => (StatusCode::GATEWAY_TIMEOUT, "VERIFICATION_TIMEOUT"),
        _ => (StatusCode::UNPROCESSABLE_ENTITY, "VERIFICATION_FAILED"),
    };
    EngineError::new(status, code, error.to_string())
}
