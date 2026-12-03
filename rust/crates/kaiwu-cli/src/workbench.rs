use std::fmt::Write as _;

use kaiwu_contracts::{ChangeInputEU, KAIWU_VERSION, PolicyId, VisualReviewStatus};
use kaiwu_server::{BoxFuture, RenderedPreview, ServerApiError, WorkbenchBackend};
use serde::Deserialize;
use serde_json::{Value, json};

use crate::{
    engine::{DOMAINS, KaiwuEngine, Surface},
    error::{EngineError, parse},
    project::{ReviewRequest, proof_fields},
};

type ApiResult<T = Value> = std::result::Result<T, ServerApiError>;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ReviewBody {
    expected_revision: String,
    status: VisualReviewStatus,
    reviewer: String,
    notes: Option<String>,
}

impl WorkbenchBackend for KaiwuEngine {
    fn health<'a>(
        &'a self,
        control_port: u16,
        preview_origin: &'a str,
    ) -> BoxFuture<'a, ApiResult> {
        Box::pin(async move {
            Ok(
                json!({"version": KAIWU_VERSION, "controlPort": control_port, "previewOrigin": preview_origin,
                "activeDomains": DOMAINS, "registeredRules": kaiwu_kernel::all_rules().len(), "registryCount": self.registry_count()?,
                "policyIds": [PolicyId::StandardV36, PolicyId::FlagshipStrictV36], "trustRootKeyId": self.signing_root()?.key_id}),
            )
        })
    }

    fn list_projects(&self) -> BoxFuture<'_, ApiResult> {
        Box::pin(async { Ok(self.projects_list().await?) })
    }

    fn get_project<'a>(
        &'a self,
        project_id: &'a str,
        preview_origin: &'a str,
    ) -> BoxFuture<'a, ApiResult> {
        Box::pin(async move {
            let _writer = self.project_writer(project_id).await;
            let project = self.resolve_project(project_id, Surface::Workbench)?;
            let proof = self.project_proof(&project, None);
            let witness = proof.as_ref().map(|proof| &proof.witness);
            Ok(
                json!({"contract": project.contract(), "latestWitness": witness, "previewUrl": format!("{preview_origin}/preview/{project_id}"),
                "witnessVerifiedOffline": witness.is_some(), "format": project.format(), "policyId": witness.and_then(|witness| witness.policy_id).unwrap_or_default()}),
            )
        })
    }

    fn patch_project<'a>(
        &'a self,
        project_id: &'a str,
        body: Value,
        preview_origin: &'a str,
    ) -> BoxFuture<'a, ApiResult> {
        Box::pin(async move {
            let change: ChangeInputEU = parse(body)?;
            let patched = self
                .apply_project_patch(project_id, change, Surface::Workbench)
                .await?;
            let revision = query_escape(&patched.project.contract().revision);
            let preview = patched
                .preview
                .ok_or_else(|| EngineError::internal("Patch preview was not rendered."))?;
            Ok(
                json!({"contract": patched.project.contract(), "deltaLedger": patched.delta,
                "previewUrl": format!("{preview_origin}/preview/{project_id}?rev={revision}"), "artifactHash": preview.hash}),
            )
        })
    }

    fn verify_project<'a>(&'a self, project_id: &'a str, body: Value) -> BoxFuture<'a, ApiResult> {
        Box::pin(async move {
            let verified = self
                .verify_project_proof(project_id, parse(body)?, Surface::Workbench)
                .await?;
            let observation = verified.proof.observation.as_ref();
            Ok(
                json!({"witness": verified.proof.witness, "witnessVerifiedOffline": true, "observationSummary": {
                    "executedProbes": observation.map_or(&[][..], |result| &result.executed_probes), "durationMs": verified.duration_ms,
                    "consoleErrorCount": observation.map_or(0, |result| result.console_errors.len()),
                }}),
            )
        })
    }

    fn manage_assumptions<'a>(
        &'a self,
        project_id: &'a str,
        body: Value,
    ) -> BoxFuture<'a, ApiResult> {
        Box::pin(async move {
            let updated = self
                .update_assumptions(project_id, parse(body)?, Surface::Workbench)
                .await?;
            let mut output = proof_fields(updated.witness.as_ref());
            output.remove("policyId");
            output.extend([
                ("revision".into(), json!(updated.contract.revision)),
                ("assumptions".into(), json!(updated.contract.assumptions)),
                ("witness".into(), json!(updated.witness)),
            ]);
            Ok(Value::Object(output))
        })
    }

    fn signoff_visual_review<'a>(
        &'a self,
        project_id: &'a str,
        body: Value,
    ) -> BoxFuture<'a, ApiResult> {
        Box::pin(async move {
            let body: ReviewBody = parse(body)?;
            let updated = self
                .review_project(
                    project_id,
                    ReviewRequest {
                        expected_revision: Some(&body.expected_revision),
                        status: body.status,
                        reviewer: &body.reviewer,
                        notes: body.notes.as_deref(),
                        shots_checked: &[],
                    },
                    Surface::Workbench,
                )
                .await?;
            let witness = updated
                .witness
                .ok_or_else(|| EngineError::internal("Visual review did not produce a witness."))?;
            Ok(
                json!({"contract": updated.contract, "witness": witness, "permissions": witness.permissions, "witnessVerifiedOffline": true,
                "revision": updated.contract.revision, "engineering": witness.engineering, "visual": witness.visual}),
            )
        })
    }

    fn search_registry(
        &self,
        category: Option<String>,
        tier: Option<String>,
        q: Option<String>,
    ) -> BoxFuture<'_, ApiResult> {
        Box::pin(async move {
            serde_json::to_value(self.registry(
                category.as_deref(),
                tier.as_deref(),
                q.as_deref(),
            )?)
            .map_err(|error| EngineError::from(error).into())
        })
    }

    fn export_registry(&self, body: Value) -> BoxFuture<'_, ApiResult> {
        Box::pin(async move {
            let output = self.export(parse(body)?, Surface::Workbench).await?;
            Ok(serde_json::to_value(output).map_err(EngineError::from)?)
        })
    }

    fn render_preview<'a>(
        &'a self,
        id: &'a str,
        mode: Option<String>,
        _rev: Option<String>,
        control_origin: &'a str,
    ) -> BoxFuture<'a, ApiResult<RenderedPreview>> {
        Box::pin(async move { Ok(self.preview(id, mode.as_deref(), control_origin).await?) })
    }
}

fn query_escape(text: &str) -> String {
    let mut escaped = String::new();
    for byte in text.bytes() {
        if byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'_' | b'.' | b'~') {
            escaped.push(char::from(byte));
        } else {
            write!(&mut escaped, "%{byte:02X}").expect("write to String");
        }
    }
    escaped
}
