#include "cli/ops/studio_ops.hpp"

#include "cli/ops/ops_studio_handlers.hpp"
#include "project/project.hpp"

namespace kaiwu::cli::ops {

namespace fs = std::filesystem;
using kaiwu::base::Json;
using kaiwu::project::Actor;
using kaiwu::project::SceneField;
using kaiwu::project::Service;
using namespace kaiwu::contracts::v37;

namespace {

Json handle_scene_request(
    const Service& service,
    Actor actor,
    const std::string& id,
    const Json& body) {
    ensure_op(body.is_object() && body.contains("sceneChange"), "INVALID_WIRE");
    const Json& change = body.at("sceneChange");

    Json envelope = Json::object({
        {"projectId", Json(id)},
        {"sceneChange", change},
    });
    const Json* key_ptr = body.get("payloadRef");
    if (key_ptr != nullptr) {
        ensure_op(key_ptr->is_string(), "INVALID_WIRE");
        envelope["payloadRef"] = *key_ptr;
    }
    ensure_op(body == envelope, "INVALID_WIRE");

    auto plan_res = service.preview_scene(actor, id, change);
    if (!plan_res.is_ok()) throw_op(plan_res.error());
    const auto& plan = plan_res.value();

    auto read_doc_field = [](const Json& doc, const kaiwu::project::SceneWrite& w, std::string_view field_name) -> Json {
        const char* collection = (w.field == SceneField::LayerIds) ? "boards" : "layers";
        const Json* proj = doc.is_object() ? doc.get("project") : nullptr;
        const Json* arr = (proj && proj->is_object()) ? proj->get(collection) : nullptr;
        if (!arr || !arr->is_array()) return Json(nullptr);
        for (const auto& item : arr->as_array()) {
            if (item.is_object() && item.contains("id") && item.at("id").is_string() &&
                item.at("id").as_string() == w.target.value) {
                if (w.field == SceneField::Group) {
                    return item;
                }
                const Json* fv = item.get(field_name);
                return fv ? *fv : Json(nullptr);
            }
        }
        return Json(nullptr);
    };

    const Json base_doc = (change.is_object() && change.contains("base")) ? change.at("base") : Json(nullptr);
    const Json cand_doc = (change.is_object() && change.contains("candidate")) ? change.at("candidate") : Json(nullptr);

    Json::Array diff;
    for (const auto& w : plan.writes()) {
        Json field_j = kaiwu::project::to_json(w.field);
        ensure_op(field_j.is_string(), "INVALID_WIRE");
        const std::string& field_name = field_j.as_string();
        diff.push_back(Json::object({
            {"target", to_json(w.target)},
            {"field", field_j},
            {"before", read_doc_field(base_doc, w, field_name)},
            {"after", read_doc_field(cand_doc, w, field_name)},
        }));
    }

    const bool staged = (key_ptr != nullptr);
    if (staged) {
        ensure_op(key_ptr->as_string() == plan.payload_ref.value, "RECHECK_REQUIRED");
        auto st_res = service.stage_reviewed_scene(actor, id, change, plan.payload_ref);
        if (!st_res.is_ok()) throw_op(st_res.error());
    }

    Json base_rev = Json(nullptr);
    if (base_doc.is_object()) {
        const Json* proj = base_doc.get("project");
        const Json* ident = (proj && proj->is_object()) ? proj->get("identity") : nullptr;
        const Json* rev = (ident && ident->is_object()) ? ident->get("revision") : nullptr;
        if (rev) base_rev = *rev;
    }

    return Json::object({
        {"projectId", Json(id)},
        {"baseRev", std::move(base_rev)},
        {"payloadRef", to_json(plan.payload_ref)},
        {"staged", Json(staged)},
        {"diff", Json(std::move(diff))},
    });
}

} // namespace

int studio_error_http_status(std::string_view code) noexcept {
    if (code == "DENIED") return 403;
    if (code == "ID_REUSE" || code == "STALE_BASE") return 409;
    if (code == "STORE_IO" || code == "CORRUPT_INDEX" || code == "LEDGER_UNAVAILABLE") return 503;
    return 400;
}

fs::path resolve_studio_root(const fs::path& repo_root, const fs::path& store_dir) {
    fs::path data = repo_root / ".kaiwu-data";
    if (store_dir == (data / "workbench-store") || store_dir == (data / "mcp-store")) {
        return data / "studio";
    }
    return store_dir;
}

Json handle_studio_request(
    const fs::path& studio_root,
    StudioSurface surface,
    const std::string& project_id,
    const std::optional<Json>& body,
    std::mutex& ledger_mutex,
    std::unique_ptr<StudioLedger>& ledger_slot) {
    Service service = Service(studio_root).with_clock(
        []() { return Time{rfc3339_utc_now()}; });
    Actor actor = (surface == StudioSurface::Workbench) ? Actor::Workbench : Actor::Mcp;

    auto has_field = [](const std::optional<Json>& b, std::string_view key) -> bool {
        return b.has_value() && b->is_object() && b->contains(key);
    };

    if (has_field(body, "graphicVerify")) {
        return handle_studio_verify(service, actor, project_id, *body);
    }
    if (has_field(body, "stage")) {
        return handle_studio_stage(service, actor, project_id, *body);
    }
    if (has_field(body, "standard")) {
        return handle_studio_standard(service, actor, project_id, *body);
    }
    if (has_field(body, "knowledge")) {
        return handle_studio_knowledge(service, actor, project_id, *body);
    }
    if (has_field(body, "authoring")) {
        return handle_studio_local(service, actor, project_id, *body);
    }
    if (has_field(body, "stageReport") ||
        has_field(body, "incidentList") ||
        has_field(body, "posterCheck") ||
        has_field(body, "inspectIncident")) {
        auto r = service.poster_notebook(actor, project_id, *body);
        if (!r.is_ok()) throw_op(r.error());
        return std::move(r.value());
    }
    // Resolve a read against current project grants even on retries.
    // It must neither acquire the job lease nor mutate the outbox.
    if (has_field(body, "queryKnowledge")) {
        auto r = service.query_knowledge(actor, project_id, *body);
        if (!r.is_ok()) throw_op(r.error());
        return std::move(r.value());
    }

    // Only the controlling workbench holds the B01 lease. A separate
    // stdio or daemon process never opens another ledger.
    if (actor == Actor::Workbench && body.has_value()) {
        std::lock_guard<std::mutex> lock(ledger_mutex);
        if (!ledger_slot) {
            auto snap_res = service.snapshot(actor, project_id);
            if (!snap_res.is_ok()) throw_op(snap_res.error());
            try {
                ledger_slot = std::make_unique<StudioLedger>(StudioLedger::open(studio_root));
            } catch (...) {
                throw_op("LEDGER_UNAVAILABLE");
            }
        }
    }

    if (has_field(body, "provider") || has_field(body, "batch")) {
        ensure_op(actor == Actor::Workbench, "DENIED");
        std::lock_guard<std::mutex> lock(ledger_mutex);
        ensure_op(ledger_slot != nullptr, "LEDGER_UNAVAILABLE");
        if (has_field(body, "batch")) {
            return handle_studio_batch(service, actor, project_id, *body, *ledger_slot);
        }
        return handle_studio_provider(service, actor, project_id, *body, *ledger_slot);
    }

    if (!body.has_value()) {
        auto r = service.snapshot_value(actor, project_id);
        if (!r.is_ok()) throw_op(r.error());
        return std::move(r.value());
    }

    if (has_field(body, "sceneChange")) {
        return handle_scene_request(service, actor, project_id, *body);
    }

    if (has_field(body, "jobId")) {
        const Json& job_j = body->at("jobId");
        ensure_op(job_j.is_string(), "INVALID_WIRE");
        const std::string& job_str = job_j.as_string();
        Json expected = Json::object({
            {"projectId", Json(project_id)},
            {"jobId", Json(job_str)},
        });
        ensure_op(*body == expected, "INVALID_WIRE");

        auto r = service.inspect_job<Json>(
            actor,
            project_id,
            Id{job_str},
            [&studio_root](const Scope& scope, const Command& cmd) -> Result<Json> {
                try {
                    auto [_, view] = studio_job(studio_root, scope, cmd, true);
                    return Result<Json>::ok(std::move(view));
                } catch (const StudioOpError& e) {
                    if (e.code == "LEDGER_UNAVAILABLE") return Result<Json>::err("LEDGER_UNAVAILABLE");
                    if (e.code == "CORRUPT_INDEX") return Result<Json>::err("CORRUPT_INDEX");
                    if (e.code == "ID_REUSE") return Result<Json>::err("ID_REUSE");
                    if (e.code == "INVALID_WIRE") return Result<Json>::err("INVALID_WIRE");
                    if (e.code == "DENIED") return Result<Json>::err("DENIED");
                    if (e.code == "RECONCILE") return Result<Json>::err("RECONCILE");
                    if (e.code == "ACCOUNT_BUSY") return Result<Json>::err("ACCOUNT_BUSY");
                    if (e.code == "BUDGET_REQUIRED") return Result<Json>::err("BUDGET_REQUIRED");
                    if (e.code == "NEED_EVIDENCE") return Result<Json>::err("NEED_EVIDENCE");
                    return Result<Json>::err("DENIED");
                }
            });
        if (!r.is_ok()) throw_op(r.error());
        return std::move(r.value());
    }

    auto cmd_res = service.command_with_jobs(
        actor,
        project_id,
        *body,
        [&studio_root](const Scope& scope, const Command& cmd, bool retry) -> Result<Id> {
            try {
                auto [job_id, _] = studio_job(studio_root, scope, cmd, retry);
                return Result<Id>::ok(std::move(job_id));
            } catch (const StudioOpError& e) {
                if (e.code == "LEDGER_UNAVAILABLE") return Result<Id>::err("LEDGER_UNAVAILABLE");
                if (e.code == "CORRUPT_INDEX") return Result<Id>::err("CORRUPT_INDEX");
                if (e.code == "ID_REUSE") return Result<Id>::err("ID_REUSE");
                if (e.code == "INVALID_WIRE") return Result<Id>::err("INVALID_WIRE");
                if (e.code == "DENIED") return Result<Id>::err("DENIED");
                if (e.code == "RECONCILE") return Result<Id>::err("RECONCILE");
                if (e.code == "ACCOUNT_BUSY") return Result<Id>::err("ACCOUNT_BUSY");
                if (e.code == "BUDGET_REQUIRED") return Result<Id>::err("BUDGET_REQUIRED");
                if (e.code == "NEED_EVIDENCE") return Result<Id>::err("NEED_EVIDENCE");
                return Result<Id>::err("DENIED");
            }
        });
    if (!cmd_res.is_ok()) throw_op(cmd_res.error());
    return to_json(cmd_res.value());
}

} // namespace kaiwu::cli::ops
