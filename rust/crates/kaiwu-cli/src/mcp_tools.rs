use std::{path::PathBuf, sync::LazyLock};

use http::StatusCode;
use kaiwu_contracts::{
    ChangeInputEU, EUContractGraph, PROJECT_ID_REGEX, SourceManifest, VisualReviewStatus,
    is_valid_project_id,
};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json, to_value};

use crate::{
    engine::{KaiwuEngine, Surface},
    error::{EngineError, Result, parse},
    project::{AssumptionRequest, ReviewRequest, permissions},
    proof::witness_bundle_file,
};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ToolDefinition {
    name: &'static str,
    description: &'static str,
    input_schema: Value,
    #[serde(skip_serializing_if = "Option::is_none")]
    annotations: Option<Value>,
}

fn object(properties: Value, required: &[&str]) -> Value {
    let mut schema =
        json!({"type": "object", "properties": properties, "additionalProperties": false});
    if !required.is_empty() {
        schema["required"] = json!(required);
    }
    schema
}

fn names(values: &[&str]) -> Value {
    json!({"type": "string", "enum": values})
}
fn text() -> Value {
    json!({"type": "string", "minLength": 1})
}
fn array(items: Value) -> Value {
    json!({"type": "array", "items": items})
}
fn project_id() -> Value {
    json!({"type": "string", "pattern": PROJECT_ID_REGEX})
}
fn policy_id() -> Value {
    names(&["standard_v36", "flagship_strict_v36"])
}

pub fn definitions() -> &'static [ToolDefinition] {
    static TOOLS: LazyLock<Vec<ToolDefinition>> = LazyLock::new(|| {
        let format = names(&["legacy-html", "v36-dual"]);
        let branch = names(&[
            "APP_WORKBENCH",
            "NARRATIVE_SITE",
            "SPATIAL_3D",
            "WIDGET_ASSET",
        ]);
        let graph = open_object(
            json!({
                "schemaVersion": names(&["3.5.0", "3.6.0"]), "projectId": project_id(), "revision": text(), "title": text(),
                "activeDomains": array(names(&["uiux", "web", "3d", "kit", "visual", "motion"])), "primaryBranch": branch,
                "recipeId": names(&["pro-workbench", "tactile-editorial"]), "rootId": text(),
                "nodes": array(json!({"type": "object"})), "edges": array(json!({"type": "object"})), "atoms": {"type": "object"},
                "opaqueArtifactRefs": array(text()), "unresolvedRegions": array(json!({"type": "object"})),
                "assumptions": array(json!({"type": "object"})), "flagshipSemantics": {"type": "object"},
            }),
            &[
                "schemaVersion",
                "projectId",
                "revision",
                "title",
                "activeDomains",
                "primaryBranch",
                "recipeId",
                "rootId",
                "nodes",
                "edges",
                "atoms",
                "opaqueArtifactRefs",
                "unresolvedRegions",
                "assumptions",
            ],
        );
        let source = open_object(
            json!({
                "manifestId": text(), "modality": names(&["requirement", "web", "image", "video"]), "sourceHash": text(), "frozenAt": text(),
                "partitions": array(open_object(json!({"partitionId": text(), "label": text(), "anchor": text(), "required": {"type": "boolean"}}), &["partitionId", "label", "anchor", "required"])),
                "obligations": array(open_object(json!({"obligationId": text(), "ruleId": text(), "targetRole": text(), "mandatory": {"type": "boolean"}}), &["obligationId", "ruleId", "targetRole", "mandatory"])),
            }),
            &[
                "manifestId",
                "modality",
                "sourceHash",
                "frozenAt",
                "partitions",
                "obligations",
            ],
        );
        let ops = names(&["add", "update", "remove"]);
        vec![
            tool(
                "kaiwu_artifact_export",
                "Export a project or component as React source or an offline single-file HTML artifact.",
                false,
                json!({
                    "projectId": project_id(), "componentId": text(), "target": names(&["react-source", "single-file-html"]),
                    "paramOverrides": {"type": "object", "additionalProperties": {"type": ["string", "number", "boolean"]}},
                    "renderMode": names(&["csr", "prerender"]), "fontMode": names(&["inline", "link", "none"]),
                }),
                &["target"],
            ),
            tool(
                "kaiwu_assumptions_manage",
                "Confirm or reset assumptions against the expected project revision.",
                false,
                json!({
                    "projectId": project_id(), "expectedRevision": text(), "action": names(&["confirm", "confirm_all", "reset"]), "assumptionId": text(),
                }),
                &["projectId", "expectedRevision", "action"],
            ),
            tool(
                "kaiwu_contract_lift",
                "Lift a draft EU contract against a source manifest and return coverage and activated rules.",
                false,
                json!({"manifest": source, "draftContract": graph}),
                &["manifest", "draftContract"],
            ),
            tool(
                "kaiwu_contract_patch",
                "Apply a revision-scoped ChangeInputEU and return the sparse delta ledger.",
                false,
                json!({
                    "projectId": project_id(), "expectedBaseRevision": text(), "writeSet": array(text()),
                    "impactRefs": array(json!({"type": "string"})),
                    "advisoryReferences": array(open_object(json!({"refId": text(), "role": names(&["style_example", "motion_example", "layout_hint"]), "binding": {"const": "advisory"}}), &["refId", "role", "binding"])),
                    "nodePatches": array(open_object(json!({"op": ops, "nodeId": text(), "node": {"type": "object"}, "partial": {"type": "object"}}), &["op", "nodeId"])),
                    "atomPatches": array(open_object(json!({"section": names(&["surface", "typography", "layout", "motion", "spatial3d", "narrative"]), "atomId": text(), "value": {"type": ["string", "number", "boolean", "object"]}}), &["section", "atomId", "value"])),
                    "actorRole": {"type": "string", "enum": ["patch_agent", "gate_admin", "human"], "default": "patch_agent"},
                    "stylePatches": {"type": "array", "default": [], "items": open_object(json!({"targetEuId": text(), "css": {"type": "string", "minLength": 1, "maxLength": 32768}}), &["targetEuId", "css"])},
                    "edgePatches": {"type": "array", "default": [], "items": open_object(json!({"op": ops, "edgeId": text(), "edge": {"type": "object"}}), &["op", "edgeId"])},
                }),
                &[
                    "projectId",
                    "expectedBaseRevision",
                    "writeSet",
                    "impactRefs",
                    "advisoryReferences",
                    "nodePatches",
                    "atomPatches",
                ],
            ),
            tool(
                "kaiwu_project_inspect",
                "Inspect the current project or built-in template for semantic health and offline-verified proof.",
                true,
                json!({"projectId": project_id()}),
                &["projectId"],
            ),
            tool(
                "kaiwu_registry_search",
                "Search living components and art direction recipes by query, category, or spatial tier.",
                true,
                json!({
                    "category": names(&["primitives", "tactile-3d", "narrative-blocks", "shell-patterns"]),
                    "spatialTier": names(&["2D", "CSS_3D", "DOM_SYNCED_3D", "SCROLL_STAGE_3D"]), "query": text(),
                }),
                &[],
            ),
            tool(
                "kaiwu_templates_list",
                "List built-in templates, with optional format, tier, branch, and text filters.",
                true,
                json!({
                    "format": format, "tier": names(&["chief_flagship", "original_flagship", "classic_flagship", "sample"]), "primaryBranch": branch, "query": text(),
                }),
                &[],
            ),
            tool(
                "kaiwu_verify_run",
                "Run the isolated browser verifier and return a scoped witness. Pass shotsDir to collect five visual review screenshots.",
                false,
                json!({
                    "projectId": project_id(), "forceRebuild": {"type": "boolean"}, "policyId": policy_id(), "shotsDir": text(),
                    "contract": graph, "artifactDir": text(), "artifactHash": text(), "sourceDir": text(),
                    "timeoutMs": {"type": "integer", "minimum": 1, "maximum": 2147483647}, "includeKitSliderExtremes": {"type": "boolean"},
                }),
                &[],
            ),
            tool(
                "kaiwu_visual_review_signoff",
                "Sign off or reject a visual review using the latest verified runtime observation.",
                false,
                json!({
                    "projectId": project_id(), "reviewer": text(), "decision": names(&["approved", "rejected"]), "notes": {"type": "string"}, "shotsChecked": array(text()),
                }),
                &["projectId", "reviewer", "decision", "shotsChecked"],
            ),
            tool(
                "kaiwu_witness_verify",
                "Verify the Ed25519 proof offline. Supply bundlePath or inline witness and contract evidence.",
                true,
                json!({
                    "bundlePath": text(), "witness": {"type": "object"}, "contract": graph, "observation": {"type": ["object", "null"]},
                    "artifactHash": text(), "expectedPolicyId": policy_id(),
                }),
                &[],
            ),
        ]
    });
    &TOOLS
}

fn open_object(properties: Value, required: &[&str]) -> Value {
    let mut schema = object(properties, required);
    schema["additionalProperties"] = json!(true);
    schema
}

fn tool(
    name: &'static str,
    description: &'static str,
    read_only: bool,
    properties: Value,
    required: &[&str],
) -> ToolDefinition {
    ToolDefinition {
        name,
        description,
        input_schema: object(properties, required),
        annotations: read_only.then(|| json!({"readOnlyHint": true})),
    }
}

fn validate(value: &Value, schema: &Value, path: &str) -> Result<()> {
    let invalid = || EngineError::invalid(format!("Invalid value for {path}."));
    let matches_type = |kind: &str| match kind {
        "object" => value.is_object(),
        "array" => value.is_array(),
        "string" => value.is_string(),
        "boolean" => value.is_boolean(),
        "number" => value.is_number(),
        "integer" => value.as_i64().is_some(),
        "null" => value.is_null(),
        _ => false,
    };
    if let Some(kind) = schema["type"].as_str()
        && !matches_type(kind)
    {
        return Err(invalid());
    }
    if let Some(kinds) = schema["type"].as_array()
        && !kinds
            .iter()
            .any(|kind| kind.as_str().is_some_and(matches_type))
    {
        return Err(invalid());
    }
    if schema["enum"]
        .as_array()
        .is_some_and(|allowed| !allowed.contains(value))
        || schema.get("const").is_some_and(|literal| literal != value)
    {
        return Err(invalid());
    }
    if let Some(text) = value.as_str() {
        let len = text.encode_utf16().count() as u64;
        if schema["minLength"].as_u64().is_some_and(|min| len < min)
            || schema["maxLength"].as_u64().is_some_and(|max| len > max)
            || (schema["pattern"] == PROJECT_ID_REGEX && !is_valid_project_id(text))
        {
            return Err(invalid());
        }
    }
    if let Some(num) = value.as_i64()
        && (schema["minimum"].as_i64().is_some_and(|min| num < min)
            || schema["maximum"].as_i64().is_some_and(|max| num > max))
    {
        return Err(invalid());
    }
    if let Some(items) = value.as_array()
        && let Some(item_schema) = schema.get("items")
    {
        for (index, item) in items.iter().enumerate() {
            validate(item, item_schema, &format!("{path}[{index}]"))?;
        }
    }
    if let Some(values) = value.as_object() {
        if let Some(required) = schema["required"].as_array() {
            for required in required.iter().filter_map(Value::as_str) {
                if !values.contains_key(required) {
                    return Err(EngineError::invalid(format!(
                        "Missing required argument {path}.{required}."
                    )));
                }
            }
        }
        for (key, item) in values {
            if let Some(field) = schema["properties"].get(key) {
                validate(item, field, &format!("{path}.{key}"))?;
            } else if schema["additionalProperties"] == false {
                return Err(EngineError::invalid(format!(
                    "Unknown argument {path}.{key}."
                )));
            } else if schema["additionalProperties"].is_object() {
                validate(
                    item,
                    &schema["additionalProperties"],
                    &format!("{path}.{key}"),
                )?;
            }
        }
    }
    Ok(())
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct LiftRequest {
    manifest: SourceManifest,
    draft_contract: EUContractGraph,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct McpReview {
    project_id: String,
    reviewer: String,
    decision: Decision,
    notes: Option<String>,
    shots_checked: Vec<String>,
}

#[derive(Clone, Copy, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
enum Decision {
    Approved,
    Rejected,
}

impl From<Decision> for VisualReviewStatus {
    fn from(decision: Decision) -> Self {
        match decision {
            Decision::Approved => Self::SignedOff,
            Decision::Rejected => Self::Rejected,
        }
    }
}

impl KaiwuEngine {
    pub async fn call_tool(&self, name: &str, mut input: Value) -> Result<Value> {
        let definition = definitions()
            .iter()
            .find(|tool| tool.name == name)
            .ok_or_else(|| {
                EngineError::new(
                    StatusCode::NOT_FOUND,
                    "UNKNOWN_TOOL",
                    format!("Unknown tool: {name}"),
                )
            })?;
        validate(&input, &definition.input_schema, "arguments")?;
        let string = |key| input[key].as_str();
        let project_id = || string("projectId").expect("validated project ID");
        Ok(match definition.name {
            "kaiwu_registry_search" => to_value(self.registry(
                string("category"),
                string("spatialTier"),
                string("query"),
            )?)?,
            "kaiwu_templates_list" => to_value(self.templates().list(
                string("format"),
                string("tier"),
                string("primaryBranch"),
                string("query"),
            )?)?,
            "kaiwu_project_inspect" => self.inspect(project_id())?,
            "kaiwu_contract_lift" => {
                let input: LiftRequest = parse(input)?;
                input
                    .draft_contract
                    .validate()
                    .map_err(|issues| EngineError::invalid(issues.join("\n")))?;
                to_value(kaiwu_kernel::lift_contract(
                    &input.manifest,
                    &input.draft_contract,
                )?)?
            }
            "kaiwu_contract_patch" => {
                let change: ChangeInputEU = parse(input)?;
                self.apply_project_patch(&change.project_id.clone(), change, Surface::Mcp)
                    .await?
                    .delta
            }
            "kaiwu_artifact_export" => to_value(self.export(parse(input)?, Surface::Mcp).await?)?,
            "kaiwu_assumptions_manage" => {
                let id = take_project_id(&mut input);
                let request: AssumptionRequest = parse(input)?;
                if request.action == kaiwu_kernel::AssumptionAction::Confirm
                    && request.assumption_id.is_none()
                {
                    return Err(EngineError::invalid(
                        "assumptionId is required for action confirm",
                    ));
                }
                let updated = self.update_assumptions(&id, request, Surface::Mcp).await?;
                json!({"assumptions": updated.contract.assumptions, "admission": updated.witness.as_ref().map_or(kaiwu_contracts::AdmissionStatus::Blocked, |witness| witness.admission), "witness": updated.witness})
            }
            "kaiwu_verify_run" => {
                let witness = if input.get("projectId").is_some() {
                    let id = take_project_id(&mut input);
                    self.verify_project_proof(&id, parse(input)?, Surface::Mcp)
                        .await?
                        .proof
                        .witness
                } else {
                    self.verify_local(parse(input)?).await?
                };
                to_value(witness)?
            }
            "kaiwu_visual_review_signoff" => {
                let input: McpReview = parse(input)?;
                let result = self
                    .review_project(
                        &input.project_id,
                        ReviewRequest {
                            expected_revision: None,
                            status: input.decision.into(),
                            reviewer: &input.reviewer,
                            notes: input.notes.as_deref(),
                            shots_checked: &input.shots_checked,
                        },
                        Surface::Mcp,
                    )
                    .await?;
                let witness = result.witness.ok_or_else(|| {
                    EngineError::internal("Visual review did not produce a witness.")
                })?;
                let mut review = to_value(result.visual_review)?;
                review["decision"] = json!(input.decision);
                review["shotsChecked"] = json!(input.shots_checked);
                json!({"visualReview": review, "admission": witness.admission, "witness": witness, "witnessVerifiedOffline": true, "permissions": permissions(Some(&witness))})
            }
            "kaiwu_witness_verify" => {
                let bundle = if let Some(path) = string("bundlePath") {
                    if input.as_object().expect("validated arguments").len() != 1 {
                        return Err(EngineError::invalid(
                            "Provide bundlePath or inline witness and contract evidence.",
                        ));
                    }
                    witness_bundle_file(&PathBuf::from(path))?
                } else {
                    parse(input)?
                };
                to_value(self.verify_bundle(&bundle)?)?
            }
            _ => unreachable!("registered tool has a dispatch arm"),
        })
    }
}

fn take_project_id(input: &mut Value) -> String {
    input
        .as_object_mut()
        .and_then(|args| args.remove("projectId"))
        .and_then(|value| value.as_str().map(str::to_owned))
        .expect("validated project ID")
}
