//! Kaiwu v3.6 native Rust isolated Chromium CDP verifier, loopback blackhole server, and static auditor.

use std::{
    collections::BTreeSet,
    io,
    path::{Path, PathBuf},
    time::Duration,
};

use chrono::{SecondsFormat, Utc};
use kaiwu_contracts::{
    AstAudit, ContractError, EUContractGraph, ExtensibleAttestation, RuntimeEnvironment,
    RuntimeObservation, SchemaVersion, TrustRootMaterial, compute_observation_core_hash_value,
    compute_visual_contract_hash_value, hash_canonical_value, load_or_create_trust_root,
    resolve_trust_root_dir, sign_payload_value, verify_collector_attestation_value,
};
use serde_json::{json, to_value};
use thiserror::Error;
use tokio::time::timeout;
use uuid::Uuid;

pub mod artifact_server;
pub mod chromium;
pub mod static_audit;

mod cdp;
mod interactions;
mod probes;
mod reuse;
mod visual_review;

pub use artifact_server::LoopbackArtifactServer;
pub use chromium::{BrowserProcess, discover_chromium_executable};
pub use static_audit::{AstAuditResult, run_static_ast_audit};

pub const BROWSER_PROBE_JS: &str = include_str!("../../../assets/browser-probe.js");
pub const VERIFIER_REV: &str = "kaiwu-verifier@3.6.0-p2";
pub const DEFAULT_TIMEOUT_MS: u64 = 45_000;

#[derive(Debug, Error)]
pub enum VerifierError {
    #[error("{path}: {source}")]
    PathIo { path: PathBuf, source: io::Error },
    #[error(transparent)]
    Io(#[from] io::Error),
    #[error(transparent)]
    Json(#[from] serde_json::Error),
    #[error(transparent)]
    Contract(#[from] ContractError),
    #[error(transparent)]
    WebSocket(#[from] tokio_websockets::Error),
    #[error("Invalid verifier input: {0}")]
    Input(String),
    #[error("Static audit: {0}")]
    Audit(String),
    #[error("Artifact: {0}")]
    Artifact(String),
    #[error("Chromium: {0}")]
    Browser(String),
    #[error("CDP: {0}")]
    Cdp(String),
    #[error("Probe: {0}")]
    Probe(String),
    #[error("Verifier deadline exceeded during {0}")]
    Timeout(String),
}

impl VerifierError {
    fn io(path: impl Into<PathBuf>, source: io::Error) -> Self {
        Self::PathIo {
            path: path.into(),
            source,
        }
    }
}

pub struct VerifyRunOptions {
    pub contract: EUContractGraph,
    pub artifact_dir: PathBuf,
    pub source_dir: Option<PathBuf>,
    pub artifact_hash: String,
    pub trust_root_dir: Option<PathBuf>,
    pub timeout_ms: Option<u64>,
    pub executable_path: Option<PathBuf>,
    pub include_kit_slider_extremes: bool,
    pub shots_dir: Option<PathBuf>,
    pub selected_probes: Option<Vec<String>>,
    pub base_observation: Option<RuntimeObservation>,
}

pub async fn verify_run(options: VerifyRunOptions) -> Result<RuntimeObservation, VerifierError> {
    if options.artifact_hash.is_empty() {
        return Err(VerifierError::Input("artifactHash is required".into()));
    }
    options
        .contract
        .validate()
        .map_err(|issues| VerifierError::Input(issues.join("\n")))?;
    let millis = options.timeout_ms.unwrap_or(DEFAULT_TIMEOUT_MS);
    if !(1..=i32::MAX as u64).contains(&millis) {
        return Err(VerifierError::Input(
            "timeoutMs must be a positive timer duration in milliseconds".into(),
        ));
    }
    let deadline = Duration::from_millis(millis);
    timeout(deadline, collect(options, deadline))
        .await
        .map_err(|_| VerifierError::Timeout(format!("verification ({millis} ms)")))?
}

async fn collect(
    options: VerifyRunOptions,
    deadline: Duration,
) -> Result<RuntimeObservation, VerifierError> {
    let contract_value = to_value(&options.contract)?;
    let visual_hash = compute_visual_contract_hash_value(&contract_value)?;
    let mut observation = new_observation(
        &options,
        &visual_hash,
        hash_canonical_value(&contract_value),
    );
    let artifact = options.artifact_dir.clone();
    let source = options
        .source_dir
        .clone()
        .unwrap_or_else(|| artifact.clone());
    let audit = tokio::task::spawn_blocking(move || run_static_ast_audit(&source, &artifact))
        .await
        .map_err(|error| VerifierError::Audit(error.to_string()))?;
    observation.ast_audit = audit?;
    mark_executed(&mut observation, "static-ast");

    let root_path = resolve_trust_root_dir(options.trust_root_dir.as_deref());
    let artifact = canonical_destination(&options.artifact_dir)?;
    let trust_directory = canonical_destination(&root_path)?;
    if overlaps(&artifact, &trust_directory) {
        return Err(VerifierError::Input(
            "The artifact directory overlaps the trust root".into(),
        ));
    }
    let trust_root = load_or_create_trust_root(Some(&trust_directory))?;
    let shots_dir = options
        .shots_dir
        .as_deref()
        .map(canonical_destination)
        .transpose()?;
    if shots_dir
        .as_deref()
        .is_some_and(|dir| overlaps(dir, &trust_directory))
    {
        return Err(VerifierError::Input(
            "The screenshot directory overlaps the trust root".into(),
        ));
    }

    let server = LoopbackArtifactServer::start(artifact).await?;
    let executable = discover_chromium_executable(options.executable_path.as_deref())?;
    let browser = BrowserProcess::launch(
        &executable,
        server.origin(),
        server.host(),
        deadline.min(Duration::from_secs(8)),
    )
    .await?;
    let mut page = cdp::Cdp::connect(
        browser.endpoint().clone(),
        server.origin(),
        server.host(),
        deadline,
    )
    .await?;
    observation.env.chromium_version = page.chromium_version().await?;
    let reuse = reuse::plan(&options, &trust_root.public_key_pem);
    probes::exercise(&mut page, &options, &mut observation, reuse.as_ref()).await?;
    if let Some(dir) = shots_dir {
        observation.visual_shots =
            Some(visual_review::capture(&mut page, &dir, &observation, &visual_hash).await?);
    }
    observation.console_errors.append(&mut page.console_errors);
    deduplicate(&mut observation.console_errors);
    observation
        .external_requests_blocked
        .extend(std::mem::take(&mut page.external_requests_blocked));
    observation.external_requests_blocked.sort();
    observation.external_requests_blocked.dedup();
    drop(page);
    browser.shutdown()?;
    drop(server);
    attest(&mut observation, &visual_hash, &trust_root)?;
    Ok(observation)
}

fn new_observation(
    options: &VerifyRunOptions,
    visual_hash: &str,
    contract_hash: String,
) -> RuntimeObservation {
    let platform = match std::env::consts::OS {
        "windows" => "win32",
        "macos" => "darwin",
        other => other,
    };
    RuntimeObservation {
        schema_version: SchemaVersion::V36,
        observation_id: format!(
            "{}/{}@{visual_hash}",
            options.contract.project_id,
            Uuid::new_v4()
        ),
        observed_at: Utc::now().to_rfc3339_opts(SecondsFormat::Millis, true),
        contract_hash,
        artifact_hash: options.artifact_hash.clone(),
        verifier_rev: VERIFIER_REV.into(),
        env: RuntimeEnvironment {
            chromium_version: String::new(),
            platform: platform.into(),
            webgl_renderer: String::new(),
            headless: true,
            extensions: Default::default(),
        },
        executed_probes: Vec::new(),
        missing_probes: Vec::new(),
        console_errors: Vec::new(),
        external_requests_blocked: Vec::new(),
        ast_audit: AstAudit {
            passed: false,
            static_trace_ids: Vec::new(),
            forbidden_patterns_found: Vec::new(),
            has_reduced_motion_query: false,
            extensions: Default::default(),
        },
        viewports: Vec::new(),
        interactions: Vec::new(),
        scroll: None,
        webgl: None,
        kit_probes: Vec::new(),
        visual_composition: None,
        visual_contrast: None,
        motion_craft: None,
        locked_geometry: None,
        reused_probes: None,
        reused_from_observation_hash: None,
        visual_shots: None,
        observation_hash: None,
        collector_attestation: None,
        extensions: Default::default(),
    }
}

fn attest(
    observation: &mut RuntimeObservation,
    visual_hash: &str,
    trust: &TrustRootMaterial,
) -> Result<(), VerifierError> {
    let observation_hash = compute_observation_core_hash_value(&to_value(&*observation)?)?;
    let payload = json!({
        "observationId": observation.observation_id,
        "observationHash": observation_hash,
        "visualContractHash": visual_hash,
        "artifactHash": observation.artifact_hash,
        "verifierRev": observation.verifier_rev,
        "observedAt": observation.observed_at,
    });
    let attestation = sign_payload_value(&payload, trust, &observation.observed_at)?;
    observation.observation_hash = Some(Some(observation_hash));
    observation.collector_attestation = Some(Some(ExtensibleAttestation {
        attestation,
        extensions: Default::default(),
    }));
    verify_collector_attestation_value(
        &to_value(&*observation)?,
        visual_hash,
        &observation.artifact_hash,
        &trust.public_key_pem,
    )?;
    Ok(())
}

fn canonical_destination(path: &Path) -> Result<PathBuf, VerifierError> {
    let absolute = std::path::absolute(path).map_err(|error| VerifierError::io(path, error))?;
    let mut ancestor = absolute.as_path();
    let mut missing = Vec::new();
    let mut canonical = loop {
        match std::fs::canonicalize(ancestor) {
            Ok(canonical) => break canonical,
            Err(error) if error.kind() == io::ErrorKind::NotFound => {
                let (Some(parent), Some(name)) = (ancestor.parent(), ancestor.file_name()) else {
                    return Err(VerifierError::io(ancestor, error));
                };
                missing.push(name);
                ancestor = parent;
            }
            Err(error) => return Err(VerifierError::io(ancestor, error)),
        }
    };
    canonical.extend(missing.into_iter().rev());
    Ok(canonical)
}

fn overlaps(left: &Path, right: &Path) -> bool {
    #[cfg(windows)]
    {
        // Paths for newly created destinations may still use caller-supplied casing.
        let left = left.to_string_lossy().to_lowercase();
        let right = right.to_string_lossy().to_lowercase();
        Path::new(&left).starts_with(&right) || Path::new(&right).starts_with(&left)
    }
    #[cfg(not(windows))]
    {
        left.starts_with(right) || right.starts_with(left)
    }
}

fn mark_executed(observation: &mut RuntimeObservation, probe: &str) {
    if !observation.missing_probes.iter().any(|name| name == probe)
        && !observation.executed_probes.iter().any(|name| name == probe)
    {
        observation.executed_probes.push(probe.into());
    }
}

fn mark_missing(observation: &mut RuntimeObservation, probe: &str, error: impl std::fmt::Display) {
    observation.executed_probes.retain(|name| name != probe);
    if !observation.missing_probes.iter().any(|name| name == probe) {
        observation.missing_probes.push(probe.into());
    }
    observation.console_errors.push(format!("{probe}: {error}"));
}

fn deduplicate(items: &mut Vec<String>) {
    let mut seen = BTreeSet::new();
    items.retain(|item| seen.insert(item.clone()));
}
