#include "cli/mcp_schema.hpp"

#include <algorithm>
#include <array>
#include <cmath>

#include "cli/config.hpp"
#include "cli/error.hpp"

namespace kaiwu::cli {

namespace {

base::Json schema_object(base::Json properties, std::initializer_list<const char*> required = {}) {
    base::Json s = base::Json::object({
        {"type", "object"},
        {"properties", std::move(properties)},
        {"additionalProperties", false},
    });
    if (required.size() > 0) {
        base::Json req = base::Json::array();
        for (const char* r : required) {
            req.push_back(std::string(r));
        }
        s["required"] = std::move(req);
    }
    return s;
}

base::Json schema_open_object(base::Json properties, std::initializer_list<const char*> required = {}) {
    base::Json s = schema_object(std::move(properties), required);
    s["additionalProperties"] = true;
    return s;
}

base::Json schema_names(std::initializer_list<const char*> values) {
    base::Json arr = base::Json::array();
    for (const char* v : values) {
        arr.push_back(std::string(v));
    }
    return base::Json::object({{"type", "string"}, {"enum", std::move(arr)}});
}

base::Json schema_text() {
    return base::Json::object({{"type", "string"}, {"minLength", 1}});
}

base::Json schema_array(base::Json items) {
    return base::Json::object({{"type", "array"}, {"items", std::move(items)}});
}

base::Json schema_project_id() {
    return base::Json::object({{"type", "string"}, {"pattern", std::string(kProjectIdRegex)}});
}

base::Json schema_policy_id() {
    return schema_names({"standard_v36", "flagship_strict_v36"});
}

ToolDefinition make_tool(
    std::string name,
    std::string description,
    bool read_only,
    base::Json properties,
    std::initializer_list<const char*> required) {
    ToolDefinition def;
    def.name = std::move(name);
    def.description = std::move(description);
    def.input_schema = schema_object(std::move(properties), required);
    if (read_only) {
        def.annotations = base::Json::object({{"readOnlyHint", true}});
    }
    return def;
}

} // namespace

base::Json ToolDefinition::to_json() const {
    base::Json obj = base::Json::object({
        {"name", name},
        {"description", description},
        {"inputSchema", input_schema},
    });
    if (annotations.has_value()) {
        obj["annotations"] = *annotations;
    }
    return obj;
}

bool is_legacy_blocked_tool(std::string_view name) {
    return name == "kaiwu_media_analyze" || name == "kaiwu_image_generate" ||
           name == "kaiwu_job_inspect" || name == "kaiwu_editorial_list" ||
           name == "kaiwu_editorial_render" || name == "kaiwu_style_analyze" ||
           name == "kaiwu_style_create" || name == "kaiwu_live2d_decompose" ||
           name == "kaiwu_scene_motion_render" ||
           name == "kaiwu_eu_archetypes_list" ||
           name == "kaiwu_eu_assembly_verify" ||
           name == "kaiwu_eu_assembly_compile";
}

std::vector<ToolDefinition> build_tool_definitions(
    const base::Json& editorial_template_ids,
    const base::Json& editorial_render_props) {
    base::Json format = schema_names({"legacy-html", "v36-dual"});
    base::Json branch = schema_names({"APP_WORKBENCH", "NARRATIVE_SITE", "SPATIAL_3D", "WIDGET_ASSET"});
    base::Json graph = schema_open_object(
        base::Json::object({
            {"schemaVersion", schema_names({"3.5.0", "3.6.0"})},
            {"projectId", schema_project_id()},
            {"revision", schema_text()},
            {"title", schema_text()},
            {"activeDomains", schema_array(schema_names({"uiux", "web", "3d", "kit", "visual", "motion"}))},
            {"primaryBranch", branch},
            {"recipeId", schema_names({"pro-workbench", "tactile-editorial"})},
            {"rootId", schema_text()},
            {"nodes", schema_array(base::Json::object({{"type", "object"}}))},
            {"edges", schema_array(base::Json::object({{"type", "object"}}))},
            {"atoms", base::Json::object({{"type", "object"}})},
            {"opaqueArtifactRefs", schema_array(schema_text())},
            {"unresolvedRegions", schema_array(base::Json::object({{"type", "object"}}))},
            {"assumptions", schema_array(base::Json::object({{"type", "object"}}))},
            {"flagshipSemantics", base::Json::object({{"type", "object"}})},
        }),
        {
            "schemaVersion", "projectId", "revision", "title", "activeDomains",
            "primaryBranch", "recipeId", "rootId", "nodes", "edges", "atoms",
            "opaqueArtifactRefs", "unresolvedRegions", "assumptions",
        });

    base::Json source = schema_open_object(
        base::Json::object({
            {"manifestId", schema_text()},
            {"modality", schema_names({"requirement", "web", "image", "video"})},
            {"sourceHash", schema_text()},
            {"frozenAt", schema_text()},
            {"partitions", schema_array(schema_open_object(
                base::Json::object({
                    {"partitionId", schema_text()},
                    {"label", schema_text()},
                    {"anchor", schema_text()},
                    {"required", base::Json::object({{"type", "boolean"}})},
                }),
                {"partitionId", "label", "anchor", "required"}))},
            {"obligations", schema_array(schema_open_object(
                base::Json::object({
                    {"obligationId", schema_text()},
                    {"ruleId", schema_text()},
                    {"targetRole", schema_text()},
                    {"mandatory", base::Json::object({{"type", "boolean"}})},
                }),
                {"obligationId", "ruleId", "targetRole", "mandatory"}))},
        }),
        {"manifestId", "modality", "sourceHash", "frozenAt", "partitions", "obligations"});

    base::Json ops = schema_names({"add", "update", "remove"});

    std::vector<ToolDefinition> tools;
    tools.reserve(22);

    // 1..10: Legacy v3.6 core tools
    tools.push_back(make_tool(
        "kaiwu_artifact_export",
        "Export a project or component as React source or offline single-file HTML. Standalone works only support single-file-html.",
        false,
        base::Json::object({
            {"projectId", schema_project_id()},
            {"componentId", schema_text()},
            {"target", schema_names({"react-source", "single-file-html"})},
            {"paramOverrides", base::Json::object({
                {"type", "object"},
                {"additionalProperties", base::Json::object({
                    {"type", base::Json::array({"string", "number", "boolean"})},
                })},
            })},
            {"renderMode", schema_names({"csr", "prerender"})},
            {"fontMode", schema_names({"inline", "link", "none"})},
        }),
        {"target"}));

    tools.push_back(make_tool(
        "kaiwu_assumptions_manage",
        "Confirm or reset assumptions against the expected project revision.",
        false,
        base::Json::object({
            {"projectId", schema_project_id()},
            {"expectedRevision", schema_text()},
            {"action", schema_names({"confirm", "confirm_all", "reset"})},
            {"assumptionId", schema_text()},
        }),
        {"projectId", "expectedRevision", "action"}));

    tools.push_back(make_tool(
        "kaiwu_contract_lift",
        "Lift a draft EU contract against a source manifest and return coverage and activated rules.",
        false,
        base::Json::object({
            {"manifest", source},
            {"draftContract", graph},
        }),
        {"manifest", "draftContract"}));

    tools.push_back(make_tool(
        "kaiwu_contract_patch",
        "Apply ChangeInputEU or submit {command: Command | {projectId,sceneChange,payloadRef?}} to the studio project service. MCP cannot approve.",
        false,
        base::Json::object({
            {"projectId", schema_project_id()},
            {"expectedBaseRevision", schema_text()},
            {"writeSet", schema_array(schema_text())},
            {"impactRefs", schema_array(base::Json::object({{"type", "string"}}))},
            {"advisoryReferences", schema_array(schema_open_object(
                base::Json::object({
                    {"refId", schema_text()},
                    {"role", schema_names({"style_example", "motion_example", "layout_hint"})},
                    {"binding", base::Json::object({{"const", "advisory"}})},
                }),
                {"refId", "role", "binding"}))},
            {"nodePatches", schema_array(schema_open_object(
                base::Json::object({
                    {"op", ops},
                    {"nodeId", schema_text()},
                    {"node", base::Json::object({{"type", "object"}})},
                    {"partial", base::Json::object({{"type", "object"}})},
                }),
                {"op", "nodeId"}))},
            {"atomPatches", schema_array(schema_open_object(
                base::Json::object({
                    {"section", schema_names({"surface", "typography", "layout", "motion", "spatial3d", "narrative"})},
                    {"atomId", schema_text()},
                    {"value", base::Json::object({
                        {"type", base::Json::array({"string", "number", "boolean", "object"})},
                    })},
                }),
                {"section", "atomId", "value"}))},
            {"actorRole", base::Json::object({
                {"type", "string"},
                {"enum", base::Json::array({"patch_agent", "gate_admin", "human"})},
                {"default", "patch_agent"},
            })},
            {"stylePatches", base::Json::object({
                {"type", "array"},
                {"default", base::Json::array()},
                {"items", schema_open_object(
                    base::Json::object({
                        {"targetEuId", schema_text()},
                        {"css", base::Json::object({
                            {"type", "string"},
                            {"minLength", 1},
                            {"maxLength", 32768},
                        })},
                    }),
                    {"targetEuId", "css"})},
            })},
            {"edgePatches", base::Json::object({
                {"type", "array"},
                {"default", base::Json::array()},
                {"items", schema_open_object(
                    base::Json::object({
                        {"op", ops},
                        {"edgeId", schema_text()},
                        {"edge", base::Json::object({{"type", "object"}})},
                    }),
                    {"op", "edgeId"})},
            })},
        }),
        {
            "projectId", "expectedBaseRevision", "writeSet", "impactRefs",
            "advisoryReferences", "nodePatches", "atomPatches",
        }));

    tools.push_back(make_tool(
        "kaiwu_project_inspect",
        "Inspect a project, template or HTML work. Standalone works report a checked preview link and no editable graph or proof.",
        true,
        base::Json::object({{"projectId", schema_project_id()}}),
        {"projectId"}));

    tools.push_back(make_tool(
        "kaiwu_registry_search",
        "Search components and recipes. A text query without category or spatial tier also returns original HTML pages in works.",
        true,
        base::Json::object({
            {"category", schema_names({"primitives", "tactile-3d", "narrative-blocks", "shell-patterns"})},
            {"spatialTier", schema_names({"2D", "CSS_3D", "DOM_SYNCED_3D", "SCROLL_STAGE_3D"})},
            {"query", schema_text()},
        }),
        {}));

    tools.push_back(make_tool(
        "kaiwu_templates_list",
        "List editable templates and a separate works collection of standalone HTML originals. Use query alone to search both.",
        true,
        base::Json::object({
            {"format", format},
            {"tier", schema_names({"chief_flagship", "original_flagship", "classic_flagship", "sample"})},
            {"primaryBranch", branch},
            {"query", schema_text()},
        }),
        {}));

    tools.push_back(make_tool(
        "kaiwu_verify_run",
        "Run the isolated browser verifier and return a scoped witness. Pass shotsDir to collect five visual review screenshots.",
        false,
        base::Json::object({
            {"projectId", schema_project_id()},
            {"forceRebuild", base::Json::object({{"type", "boolean"}})},
            {"policyId", schema_policy_id()},
            {"shotsDir", schema_text()},
            {"contract", graph},
            {"artifactDir", schema_text()},
            {"artifactHash", schema_text()},
            {"sourceDir", schema_text()},
            {"timeoutMs", base::Json::object({{"type", "integer"}, {"minimum", 1}, {"maximum", 2147483647}})},
            {"includeKitSliderExtremes", base::Json::object({{"type", "boolean"}})},
        }),
        {}));

    tools.push_back(make_tool(
        "kaiwu_visual_review_signoff",
        "Sign off or reject a visual review using the latest verified runtime observation.",
        false,
        base::Json::object({
            {"projectId", schema_project_id()},
            {"reviewer", schema_text()},
            {"decision", schema_names({"approved", "rejected"})},
            {"notes", base::Json::object({{"type", "string"}})},
            {"shotsChecked", schema_array(schema_text())},
        }),
        {"projectId", "reviewer", "decision", "shotsChecked"}));

    tools.push_back(make_tool(
        "kaiwu_witness_verify",
        "Verify the Ed25519 proof offline. Supply bundlePath or inline witness and contract evidence.",
        true,
        base::Json::object({
            {"bundlePath", schema_text()},
            {"witness", base::Json::object({{"type", "object"}})},
            {"contract", graph},
            {"observation", base::Json::object({{"type", base::Json::array({"object", "null"})}})},
            {"artifactHash", schema_text()},
            {"expectedPolicyId", schema_policy_id()},
        }),
        {}));

    // 11..13: v3.7 studio job tools
    constexpr int64_t kMaxSafeInt = 9007199254740991LL;
    for (const auto& [tname, action] : std::array<std::pair<const char*, const char*>, 2>{{
             {"kaiwu_media_analyze", "MEDIA_ANALYZE"},
             {"kaiwu_image_generate", "IMAGE_GENERATE"},
         }}) {
        tools.push_back(make_tool(
            tname,
            "Request a reviewed local job. No dispatch or approval.",
            false,
            base::Json::object({
                {"projectId", schema_project_id()},
                {"baseRev", base::Json::object({{"type", "integer"}, {"minimum", 0}, {"maximum", kMaxSafeInt}})},
                {"action", base::Json::object({{"const", action}})},
                {"requestId", schema_text()},
                {"payloadRef", schema_text()},
            }),
            {"projectId", "baseRev", "requestId", "payloadRef"}));
    }

    tools.push_back(make_tool(
        "kaiwu_job_inspect",
        "Read a project job, usage and output hashes.",
        true,
        base::Json::object({
            {"projectId", schema_project_id()},
            {"jobId", schema_text()},
        }),
        {"projectId", "jobId"}));

    // 14..15: Editorial tools
    tools.push_back(make_tool(
        "kaiwu_editorial_list",
        "List offline editorial poster templates, locked layers and composition primitives.",
        true,
        base::Json::object({
            {"templateId", editorial_template_ids},
            {"includePacks", base::Json::object({{"type", "boolean"}})},
        }),
        {}));

    {
        auto render = make_tool(
            "kaiwu_editorial_render",
            "Compile an offline poster with locked artwork. Optionally write HTML, SVG and spec.json into outDir.",
            false,
            editorial_render_props,
            {"templateId"});
        render.annotations = base::Json::object({{"readOnlyHint", false}});
        tools.push_back(std::move(render));
    }

    // 16: Live2D decompose
    {
        auto decompose = make_tool(
            "kaiwu_live2d_decompose",
            "Upload authorized art to paid Colab for PSD/parts and depth, or gflow for depth. L4/A100 stay allocated. action=nb3-split or provider=gflow-nano3 selects four gflow extraction rounds without Colab. noRearHair bypasses the gap gate. Use dryRun for an offline plan.",
            false,
            base::Json::object({
                {"imagePath", schema_text()},
                {"outDir", schema_text()},
                {"gpu", schema_names({"L4", "A100", "T4"})},
                {"action", schema_names({"nb3-split"})},
                {"provider", schema_names({"gflow-nano3"})},
                {"noRearHair", base::Json::object({{"type", "boolean"}})},
                {"project", schema_text()},
                {"profile", schema_text()},
                {"resume", base::Json::object({{"type", "boolean"}})},
                {"stage", schema_names({"all", "p1_body", "p2_face", "p3_hair", "p4_eyes"})},
                {"dryRun", base::Json::object({{"type", "boolean"}})},
                {"includeDepthMap", base::Json::object({{"type", "boolean"}, {"default", true}})},
                {"depthProvider", base::Json::object({
                    {"type", "string"},
                    {"enum", base::Json::array({"auto", "gflow-nano-pro", "colab-depth-anything"})},
                    {"default", "auto"},
                })},
                {"depthOnly", base::Json::object({{"type", "boolean"}, {"default", false}})},
            }),
            {"imagePath", "outDir"});
        decompose.annotations = base::Json::object({{"readOnlyHint", false}, {"openWorldHint", true}});
        tools.push_back(std::move(decompose));
    }

    // 17: Scene motion render
    {
        auto motion = make_tool(
            "kaiwu_scene_motion_render",
            "Inspect/render projectPath or gen-depth from imagePath. Frames and generation require outDir. Auto sends scene and HeadRig prompts to gflow nano3. Explicit gflow uploads references. nb3-split uploads authorized imagePath to gflow for four extraction rounds unless dryRun. noRearHair bypasses the gap gate. Video, depth, audit-sheet and headrig-audit need outPath. Wallpaper and pet are dry-run only.",
            false,
            base::Json::object({
                {"action", schema_names({
                    "inspect", "render-frames", "render-video", "audit-sheet", "gen-depth",
                    "wallpaper-dry-run", "pet-dry-run", "auto-generate", "headrig-generate",
                    "headrig-audit", "nb3-split",
                })},
                {"mode", schema_names({"all", "face", "gaze", "parallax", "auto", "portrait", "landscape"})},
                {"prompt", schema_text()},
                {"preset", schema_names({"bald-studio", "silver-frost", "cherry-vamp"})},
                {"provider", schema_names({"auto", "gflow-nano3", "gflow-nano-pro", "offline-local"})},
                {"seed", base::Json::object({{"type", "integer"}})},
                {"noRearHair", base::Json::object({{"type", "boolean"}})},
                {"project", schema_text()},
                {"profile", schema_text()},
                {"resume", base::Json::object({{"type", "boolean"}})},
                {"stage", schema_names({"all", "p1_body", "p2_face", "p3_hair", "p4_eyes"})},
                {"hair", schema_names({"bald", "short-bob", "twin-side"})},
                {"dryRun", base::Json::object({{"type", "boolean"}})},
                {"runAudit", base::Json::object({{"type", "boolean"}})},
                {"skipEyeKit", base::Json::object({{"type", "boolean"}})},
                {"width", base::Json::object({{"type", "integer"}, {"minimum", 128}, {"maximum", 2048}})},
                {"height", base::Json::object({{"type", "integer"}, {"minimum", 128}, {"maximum", 2048}})},
                {"clickThrough", base::Json::object({{"type", "boolean"}})},
                {"projectPath", schema_text()},
                {"imagePath", schema_text()},
                {"outPath", schema_text()},
                {"outDir", schema_text()},
                {"times", schema_text()},
                {"fps", base::Json::object({{"type", "integer"}, {"minimum", 15}, {"maximum", 120}, {"default", 60}})},
                {"pointerOrbit", base::Json::object({{"type", "boolean"}, {"default", false}})},
                {"forceWarp", base::Json::object({{"type", "boolean"}, {"default", false}})},
            }),
            {"action"});
        motion.annotations = base::Json::object({{"readOnlyHint", false}});
        tools.push_back(std::move(motion));
    }

    // 18..19: Style DNA tools
    tools.push_back(make_tool(
        "kaiwu_style_analyze",
        "Analyze a local reference PNG and return its style DNA and three nearest templates.",
        true,
        base::Json::object({{"imagePath", schema_text()}}),
        {"imagePath"}));

    {
        auto create = make_tool(
            "kaiwu_style_create",
            "Supply either referenceImagePath or styleDna to write doc.json, poster.svg and poster.html.",
            false,
            base::Json::object({
                {"referenceImagePath", schema_text()},
                {"styleDna", base::Json::object({{"type", "object"}})},
                {"subjectImagePath", schema_text()},
                {"title", schema_text()},
                {"subtitle", base::Json::object({{"type", "string"}})},
                {"backdropWord", base::Json::object({{"type", "string"}})},
                {"aspect", schema_names({"3:4", "16:9", "9:16", "1:1", "21:9"})},
                {"autoMatte", base::Json::object({{"type", "boolean"}})},
                {"seed", base::Json::object({{"type", "integer"}, {"minimum", 0}, {"maximum", kMaxSafeInt}})},
                {"outDir", schema_text()},
            }),
            {"title", "outDir"});
        create.annotations = base::Json::object({{"readOnlyHint", false}});
        tools.push_back(std::move(create));
    }

    // 20..22: EU 3.0 assembly tools
    tools.push_back(make_tool(
        "kaiwu_eu_archetypes_list",
        "List the 16 closed EU 3.0 baseline archetypes, density limits (EU_BASELINE_LIMITS), 3 frozen skins catalog, and 5 edge kinds / 7 deterministic edge bindings.",
        true,
        base::Json::object({
            {"mediaFamily", schema_names({
                "APP_WORKBENCH", "NARRATIVE_SITE", "SPATIAL_3D", "GRAPHIC_DESIGN",
                "EDITORIAL", "MOTION", "LIVE2D",
            })},
            {"metaSlot", schema_names({"work", "surface", "region", "subject", "content", "decorator"})},
            {"includeSkinCatalog", base::Json::object({{"type", "boolean"}})},
            {"includeLimits", base::Json::object({{"type", "boolean"}})},
            {"includeEdgeBindings", base::Json::object({{"type", "boolean"}})},
        }),
        {}));

    tools.push_back(make_tool(
        "kaiwu_eu_assembly_verify",
        "Verify a pure JSON EU 3.0 assembly document (inline document or assemblyPath) using the single-source joint verifier and return exact ⊥_D / ⊥_A / H_cut / H_bind attributions and Eu3Projection summary.",
        true,
        base::Json::object({
            {"document", base::Json::object({{"type", "object"}})},
            {"assemblyPath", schema_text()},
        }),
        {}));

    {
        auto eu_compile = make_tool(
            "kaiwu_eu_assembly_compile",
            "Verify and compile an EU 3.0 assembly to standalone React, offline HTML or dual tracks. Invalid input returns EU_ASSEMBLY_REJECTED without writing. Use registerInWorkbench for projectId, revision, contentDigest and checkedWorkbenchPath. Pass expectedBaseRevision and expectedContentDigest from kaiwu_project_inspect when updating. runVerify checks the HTML before publication. With shotsDir it returns verification.bundlePath for offline witness verification.",
            false,
            base::Json::object({
                {"document", base::Json::object({{"type", "object"}})},
                {"assemblyPath", schema_text()},
                {"target", base::Json::object({
                    {"type", "string"},
                    {"enum", base::Json::array({"react-source", "single-file-html", "dual"})},
                    {"default", "dual"},
                })},
                {"outDir", schema_text()},
                {"fontMode", base::Json::object({
                    {"type", "string"},
                    {"enum", base::Json::array({"inline", "link", "external", "none"})},
                    {"default", "inline"},
                })},
                {"renderMode", base::Json::object({
                    {"type", "string"},
                    {"enum", base::Json::array({"csr", "prerender"})},
                    {"default", "prerender"},
                })},
                {"includeBridge", base::Json::object({{"type", "boolean"}})},
                {"controlOrigin", schema_text()},
                {"skin", schema_names({"kaiwu-paper", "linear-obsidian", "daylight-ink"})},
                {"theme", schema_names({"light", "dark"})},
                {"runVerify", base::Json::object({{"type", "boolean"}})},
                {"shotsDir", schema_text()},
                {"registerInWorkbench", base::Json::object({{"type", "boolean"}})},
                {"expectedBaseRevision", schema_text()},
                {"expectedContentDigest", base::Json::object({{"type", "string"}, {"pattern", "^sha256:[0-9a-f]{64}$"}})},
                {"dataDir", schema_text()},
            }),
            {});
        eu_compile.annotations = base::Json::object({{"readOnlyHint", false}});
        tools.push_back(std::move(eu_compile));
    }

    // Wrap kaiwu_contract_patch / kaiwu_verify_run / kaiwu_artifact_export with v3.7 studio command oneOf.
    base::Json command = schema_object(
        base::Json::object({
            {"projectId", schema_project_id()},
            {"baseRev", base::Json::object({{"type", "integer"}, {"minimum", 0}, {"maximum", kMaxSafeInt}})},
            {"requestId", schema_text()},
            {"action", schema_names({
                "PROPOSE", "COMMIT", "VERIFY", "REQUEST_EXPORT", "MEDIA_ANALYZE",
                "IMAGE_GENERATE", "LOG_INCIDENT", "REPLAY", "QUERY_KNOWLEDGE",
            })},
            {"payloadRef", base::Json::object({{"type", "string"}, {"pattern", "^[0-9a-f]{64}$"}})},
            {"approvalRef", schema_text()},
        }),
        {"projectId", "baseRev", "requestId", "action", "payloadRef"});

    for (auto& t : tools) {
        base::Json studio = command;
        if (t.name == "kaiwu_contract_patch") {
            base::Json query = schema_object(
                base::Json::object({
                    {"projectId", schema_project_id()},
                    {"baseRev", command["properties"]["baseRev"]},
                    {"queryKnowledge", schema_object(
                        base::Json::object({
                            {"objectId", schema_text()},
                            {"text", base::Json::object({{"type", "string"}, {"maxLength", 512}})},
                        }),
                        {"objectId", "text"})},
                }),
                {"projectId", "baseRev", "queryKnowledge"});
            base::Json scene_cmd = schema_object(
                base::Json::object({
                    {"projectId", schema_project_id()},
                    {"sceneChange", base::Json::object({{"type", "object"}})},
                    {"payloadRef", schema_text()},
                }),
                {"projectId", "sceneChange"});
            studio = base::Json::object({
                {"oneOf", base::Json::array({command, std::move(query), std::move(scene_cmd)})},
            });
        } else if (t.name == "kaiwu_verify_run") {
            studio["properties"]["action"] = schema_names({"VERIFY"});
        } else if (t.name == "kaiwu_artifact_export") {
            studio["properties"]["action"] = schema_names({"REQUEST_EXPORT"});
        } else {
            continue;
        }

        base::Json legacy = base::Json::object({
            {"not", base::Json::object({{"required", base::Json::array({"command"})}})},
        });
        if (const base::Json* req = t.input_schema.get("required")) {
            legacy["required"] = *req;
            t.input_schema.erase("required");
        }
        t.input_schema["properties"]["command"] = std::move(studio);
        t.input_schema["oneOf"] = base::Json::array({
            std::move(legacy),
            base::Json::object({
                {"required", base::Json::array({"command"})},
                {"maxProperties", 1},
            }),
        });
    }

    return tools;
}

base::Json build_tool_discovery(bool legacy, const std::vector<ToolDefinition>& all_tools) {
    base::Json arr = base::Json::array();
    for (const auto& def : all_tools) {
        if (legacy && is_legacy_blocked_tool(def.name)) continue;
        base::Json item = def.to_json();
        if (legacy) {
            base::Json* schema = item.get("inputSchema");
            if (schema && schema->is_object()) {
                bool has_command = false;
                if (const base::Json* props = schema->get("properties");
                    props && props->is_object() && props->contains("command")) {
                    has_command = true;
                }
                if (has_command) {
                    std::optional<base::Json> req_copy;
                    if (const base::Json* one_of = schema->get("oneOf");
                        one_of && one_of->is_array() && !one_of->empty()) {
                        if (const base::Json* req = (*one_of)[0].get("required")) {
                            req_copy = *req;
                        }
                    }
                    if (req_copy.has_value()) {
                        (*schema)["required"] = std::move(*req_copy);
                    }
                    schema->erase("oneOf");
                    if (base::Json* props = schema->get("properties"); props && props->is_object()) {
                        props->erase("command");
                    }
                }
            }
        }
        arr.push_back(std::move(item));
    }
    return base::Json::object({{"tools", std::move(arr)}});
}

void validate_tool_schema(const base::Json& value, const base::Json& schema, std::string_view path) {
    auto invalid = [&]() {
        return EngineError::invalid("Invalid value for " + std::string(path) + ".");
    };

    auto matches_type = [&](std::string_view kind) -> bool {
        if (kind == "object") return value.is_object();
        if (kind == "array") return value.is_array();
        if (kind == "string") return value.is_string();
        if (kind == "boolean") return value.is_bool();
        if (kind == "number") return value.is_number();
        if (kind == "integer") {
            if (value.is_int64()) return true;
            if (value.is_uint64()) return value.as_uint64() <= static_cast<uint64_t>(INT64_MAX);
            return false;
        }
        if (kind == "null") return value.is_null();
        return false;
    };

    if (const base::Json* t = schema.get("type")) {
        if (t->is_string()) {
            if (!matches_type(t->as_string())) throw invalid();
        } else if (t->is_array()) {
            bool any = false;
            for (const auto& k : t->as_array()) {
                if (k.is_string() && matches_type(k.as_string())) {
                    any = true;
                    break;
                }
            }
            if (!any) throw invalid();
        }
    }

    if (const base::Json* allowed = schema.get("enum"); allowed && allowed->is_array()) {
        bool found = false;
        for (const auto& item : allowed->as_array()) {
            if (item == value) {
                found = true;
                break;
            }
        }
        if (!found) throw invalid();
    }
    if (const base::Json* literal = schema.get("const")) {
        if (*literal != value) throw invalid();
    }

    if (value.is_string()) {
        const std::string& text = value.as_string();
        uint64_t len = static_cast<uint64_t>(utf16_code_unit_length(text));
        if (const base::Json* min_l = schema.get("minLength"); min_l && min_l->is_integer()) {
            if (len < min_l->uint64_or(0)) throw invalid();
        }
        if (const base::Json* max_l = schema.get("maxLength"); max_l && max_l->is_integer()) {
            if (len > max_l->uint64_or(UINT64_MAX)) throw invalid();
        }
        if (const base::Json* pat = schema.get("pattern"); pat && pat->is_string()) {
            if (pat->as_string() == kProjectIdRegex && !is_valid_project_id_local(text)) {
                throw invalid();
            }
        }
    }

    if (value.is_int64() || (value.is_uint64() && value.as_uint64() <= static_cast<uint64_t>(INT64_MAX))) {
        int64_t num = value.as_int64();
        if (const base::Json* mn = schema.get("minimum"); mn && mn->is_integer()) {
            if (num < mn->as_int64()) throw invalid();
        }
        if (const base::Json* mx = schema.get("maximum"); mx && mx->is_integer()) {
            if (num > mx->as_int64()) throw invalid();
        }
    }

    if (value.is_array()) {
        if (const base::Json* item_schema = schema.get("items"); item_schema && item_schema->is_object()) {
            const auto& arr = value.as_array();
            for (size_t i = 0; i < arr.size(); ++i) {
                validate_tool_schema(arr[i], *item_schema, std::string(path) + "[" + std::to_string(i) + "]");
            }
        }
    }

    if (value.is_object()) {
        const auto& obj = value.as_object();
        if (const base::Json* req = schema.get("required"); req && req->is_array()) {
            for (const auto& r : req->as_array()) {
                if (r.is_string() && !obj.contains(r.as_string())) {
                    throw EngineError::invalid(
                        "Missing required argument " + std::string(path) + "." + r.as_string() + ".");
                }
            }
        }
        const base::Json* props = schema.get("properties");
        const base::Json* addl = schema.get("additionalProperties");
        for (const auto& [k, item] : obj) {
            std::string sub_path = std::string(path) + "." + k;
            if (props && props->is_object() && props->contains(k)) {
                validate_tool_schema(item, props->at(k), sub_path);
            } else if (addl && addl->is_bool() && !addl->as_bool()) {
                throw EngineError::invalid("Unknown argument " + sub_path + ".");
            } else if (addl && addl->is_object()) {
                validate_tool_schema(item, *addl, sub_path);
            }
        }
    }
}

} // namespace kaiwu::cli
