#include "cli/ops/ops_studio_handlers.hpp"

#include "base/crypto.hpp"
#include "base/fs_util.hpp"
#include "cli/ops/ops_asset_tray.hpp"
#include "cli/ops/ops_gflow.hpp"
#include "cli/ops/ops_native_media.hpp"
#include "cli/ops/ops_util.hpp"
#include "contracts/protocol.hpp"

#include <algorithm>
#include <array>
#include <chrono>
#include <cstdio>
#include <memory>
#include <mutex>
#include <vector>

namespace kaiwu::cli::ops {

namespace fs = std::filesystem;
using kaiwu::base::Json;
using kaiwu::project::Access;
using kaiwu::project::Actor;
using kaiwu::project::Service;
using namespace kaiwu::contracts::v37;
using namespace kaiwu::server::security;

namespace {

constexpr const char* kSafeProviderCodes[] = {
    "DENIED",           "ID_REUSE",      "RECHECK_REQUIRED",   "STALE_BASE",
    "NEED_EVIDENCE",    "RECONCILE",     "BUDGET_REQUIRED",    "INVALID_SPAN",
    "INVALID_WIRE",     "MEDIA_LIMIT",   "DECODE_FAILED",      "INVALID_IMAGE",
    "CAPABILITY_GAP",   "ACCOUNT_BUSY",  "REOPEN_REQUIRED",    "STORE_IO",
    "CORRUPT_INDEX",    "LEDGER_UNAVAILABLE",
};

const char* safe_provider_code(std::string_view msg) noexcept {
    return sanitize_op_code(msg, kSafeProviderCodes);
}

// --- Staging (studio_provider/staging.rs) ---

struct StagingDecision {
    bool is_grant = true;
    Hash grant_hash;
    std::unique_ptr<GflowCandidate> adopt_candidate;

    static StagingDecision make_grant(Hash h) {
        return StagingDecision{true, std::move(h), nullptr};
    }

    static StagingDecision make_adopt(GflowCandidate c) {
        return StagingDecision{false, {}, std::make_unique<GflowCandidate>(std::move(c))};
    }
};

struct ProviderTicket {
    fs::path root;
    std::string project;
    Hash binding;
    std::string key;
    std::string code;
    std::chrono::steady_clock::time_point issued;
    StagingDecision decision;
};

std::mutex& provider_tickets_mutex() {
    static std::mutex m;
    return m;
}
std::vector<ProviderTicket>& provider_tickets() {
    static std::vector<ProviderTicket> v;
    return v;
}

std::string staging_issue(
    const fs::path& root,
    const std::string& project,
    const Hash& binding,
    StagingDecision decision) {
    std::string key = kaiwu::base::uuid_v4();
    std::string code = uuid_v4_simple_10();

    std::lock_guard<std::mutex> lock(provider_tickets_mutex());
    auto& tickets = provider_tickets();
    auto now = std::chrono::steady_clock::now();
    tickets.erase(
        std::remove_if(tickets.begin(), tickets.end(), [&](const ProviderTicket& t) {
            return (now - t.issued) >= std::chrono::seconds(300);
        }),
        tickets.end());
    ensure_op(tickets.size() < 64, "RECHECK_REQUIRED");

    Hash fp = decision.is_grant
        ? decision.grant_hash
        : Hash{canonical_digest_hex(to_json(decision.adopt_candidate->selection()))};
    std::printf(
        "Studio %s %s ticket=%s digest=%s code=%s\n",
        project.c_str(),
        decision.is_grant ? "GRANT" : "ADOPT",
        key.c_str(),
        fp.value.c_str(),
        code.c_str());
    std::fflush(stdout);

    tickets.push_back(ProviderTicket{root, project, binding, key, std::move(code), now, std::move(decision)});
    return key;
}

StagingDecision staging_consume(
    const fs::path& root,
    const std::string& project,
    const Hash& binding,
    const std::string& key,
    const std::string& code) {
    std::lock_guard<std::mutex> lock(provider_tickets_mutex());
    auto& tickets = provider_tickets();
    auto it = std::find_if(tickets.begin(), tickets.end(), [&](const ProviderTicket& t) {
        return t.key == key && t.root == root && t.project == project;
    });
    ensure_op(it != tickets.end(), "RECHECK_REQUIRED");
    ProviderTicket t = std::move(*it);
    *it = std::move(tickets.back());
    tickets.pop_back();
    ensure_op(
        (std::chrono::steady_clock::now() - t.issued) < std::chrono::seconds(300) &&
            t.code == code &&
            t.binding == binding,
        "DENIED");
    return std::move(t.decision);
}

void staging_invalidate(const fs::path& root, const std::string& project) {
    std::lock_guard<std::mutex> lock(provider_tickets_mutex());
    auto& tickets = provider_tickets();
    tickets.erase(
        std::remove_if(tickets.begin(), tickets.end(), [&](const ProviderTicket& t) {
            return t.root == root && t.project == project;
        }),
        tickets.end());
}

struct ChunkUpload {
    Hash key;
    std::vector<uint8_t> bytes;
    std::chrono::steady_clock::time_point updated;
};

std::mutex& provider_imports_mutex() {
    static std::mutex m;
    return m;
}
std::vector<ChunkUpload>& provider_imports() {
    static std::vector<ChunkUpload> v;
    return v;
}

std::optional<std::vector<uint8_t>> staging_append(
    const fs::path& root,
    const Hash& binding,
    const std::string& upload,
    size_t offset,
    const std::string& mime,
    const std::string& data,
    bool last) {
    ensure_op(
        mime == "video/mp4" || mime == "audio/wav" || mime == "audio/mpeg" || mime == "image/png",
        "CAPABILITY_GAP");
    ensure_op(is_valid_uuid_str(upload) && !data.empty() && data.size() <= 1536u * 1024u, "INVALID_WIRE");
    auto bytes = kaiwu::base::hex_decode(data);
    ensure_op(bytes.has_value(), "INVALID_WIRE");

    Hash key{canonical_digest_hex(Json::array({
        Json(kaiwu::base::path_to_utf8(root)),
        to_json(binding),
        Json(upload),
        Json(mime),
    }))};

    std::lock_guard<std::mutex> lock(provider_imports_mutex());
    auto& imports = provider_imports();
    auto now = std::chrono::steady_clock::now();
    imports.erase(
        std::remove_if(imports.begin(), imports.end(), [&](const ChunkUpload& u) {
            return (now - u.updated) >= std::chrono::seconds(120);
        }),
        imports.end());

    auto it = std::find_if(imports.begin(), imports.end(), [&](const ChunkUpload& u) {
        return u.key == key;
    });
    ChunkUpload u;
    if (it != imports.end()) {
        u = std::move(*it);
        *it = std::move(imports.back());
        imports.pop_back();
    } else if (offset == 0) {
        u.key = std::move(key);
        u.updated = now;
    } else {
        throw_op("RECHECK_REQUIRED");
    }

    ensure_op(u.bytes.size() == offset, "ID_REUSE");
    size_t other_total = 0;
    for (const auto& o : imports) other_total += o.bytes.size();
    ensure_op(
        imports.size() < 8 && u.bytes.size() + bytes->size() + other_total <= (64u << 20),
        "MEDIA_LIMIT");

    u.bytes.insert(u.bytes.end(), bytes->begin(), bytes->end());
    u.updated = now;
    if (last) return u.bytes;
    imports.push_back(std::move(u));
    return std::nullopt;
}

// --- Supply (studio_provider/supply.rs) ---

fs::path supply_python() {
    auto env = kaiwu::base::get_env_utf8("MEDIA_PYTHON");
    ensure_op(env.has_value(), "CAPABILITY_GAP");
    fs::path p = kaiwu::base::path_from_utf8(*env);
    std::error_code ec;
    ensure_op(p.is_absolute() && fs::is_regular_file(p, ec) && !ec, "CAPABILITY_GAP");
    return p;
}

Json supply_read_json(const std::string& project, const std::string& name) {
    auto root_env = kaiwu::base::get_env_utf8("KAIWU_PROVIDER_ROOT");
    ensure_op(root_env.has_value(), "CAPABILITY_GAP");
    fs::path root = kaiwu::base::path_from_utf8(*root_env);
    ensure_op(root.is_absolute(), "CAPABILITY_GAP");

    fs::path path = root / kaiwu::base::sha256_hex(project) / kaiwu::base::path_from_utf8(name);
    ensure_op(path_exists_no_follow(path), "NEED_EVIDENCE");
    auto sz = plain_file_size(path);
    ensure_op(sz.has_value() && *sz <= 65536u, "DENIED");
    std::string err;
    auto raw = kaiwu::base::read_file_text(path, &err);
    ensure_op(raw.has_value(), "NEED_EVIDENCE");
    auto parsed = kaiwu::base::try_parse_json(*raw);
    ensure_op(parsed.has_value(), "NEED_EVIDENCE");
    return std::move(*parsed);
}

struct FlowConfig {
    fs::path executable;
    Hash binary_sha256;
    std::string profile;
    Id account_ref;
    fs::path home;
    fs::path work_root;
    std::string model;
    std::string model_name_type;

    static FlowConfig load(const std::string& project) {
        Json j = supply_read_json(project, "gflow.json");
        const auto& obj = op_exact_obj(j, 8, "NEED_EVIDENCE");
        FlowConfig f{
            kaiwu::base::path_from_utf8(op_str(obj, "executable", "NEED_EVIDENCE")),
            op_wire_field<Hash>(obj, "binarySha256", "NEED_EVIDENCE"),
            op_str(obj, "profile", "NEED_EVIDENCE"),
            op_wire_field<Id>(obj, "accountRef", "NEED_EVIDENCE"),
            kaiwu::base::path_from_utf8(op_str(obj, "home", "NEED_EVIDENCE")),
            kaiwu::base::path_from_utf8(op_str(obj, "workRoot", "NEED_EVIDENCE")),
            op_str(obj, "model", "NEED_EVIDENCE"),
            op_str(obj, "modelNameType", "NEED_EVIDENCE"),
        };
        ensure_op(
            f.model == kGflowNano3Model &&
                f.model_name_type == kGflowNano3Model &&
                f.account_ref == Id{"gflow.studio"},
            "CAPABILITY_GAP");
        return f;
    }

    GflowInstallation adapter() const {
        return GflowInstallation{
            executable, binary_sha256, account_ref, profile, home, work_root, model, model_name_type};
    }
};

struct QuoteConfig {
    Hash grant_hash;
    std::string model;
    Id account_ref;
    Time expires;
    Nat upper_bound{0};
};

QuoteConfig parse_quote(const Json& j) {
    const auto& obj = op_exact_obj(j, 5, "NEED_EVIDENCE");
    return QuoteConfig{
        op_wire_field<Hash>(obj, "grantHash", "NEED_EVIDENCE"),
        op_str(obj, "model", "NEED_EVIDENCE"),
        op_wire_field<Id>(obj, "accountRef", "NEED_EVIDENCE"),
        op_wire_field<Time>(obj, "expires", "NEED_EVIDENCE"),
        op_wire_field<Nat>(obj, "upperBound", "NEED_EVIDENCE"),
    };
}

struct BillConfig {
    Hash receipt_hash;
    JobUsage usage;
    bool confirmed_failure = false;
};

BillConfig parse_bill(const Json& j) {
    const auto& obj = op_exact_obj(j, 3, "NEED_EVIDENCE");
    Hash rh = op_wire_field<Hash>(obj, "receiptHash", "NEED_EVIDENCE");
    bool failed = op_bool(obj, "confirmedFailure", "NEED_EVIDENCE");
    const Json& usage_j = op_field(obj, "usage", "NEED_EVIDENCE");
    JobUsage usage;
    try {
        usage = job_usage_from_json(usage_j);
    } catch (...) {
        throw_op("NEED_EVIDENCE");
    }
    return BillConfig{std::move(rh), std::move(usage), failed};
}

struct ProviderPayload {
    bool is_image = true;
    GflowParams image_params;
    std::unique_ptr<MediaPrepared> media_prepared;
};

Hash compute_receipt_hash(const JobRecord& r) {
    return Hash{canonical_digest_hex(Json::array({
        to_json(r.request),
        r.job.provider_id.has_value() ? Json(*r.job.provider_id) : Json(nullptr),
        op_to_json_array(r.media_ids),
    }))};
}

void supply_send(
    StudioLedger& ledger,
    const Scope& scope,
    const JobRequest& req,
    const OutboundTerms& terms,
    ProviderPayload& payload) {
    Hash grant{canonical_digest_hex(Json::array({to_json(req), to_json(terms)}))};
    QuoteConfig quote = parse_quote(supply_read_json(scope.project_id, "quote-" + grant.value + ".json"));
    ensure_op(
        quote.grant_hash == grant && quote.account_ref == req.account_ref && quote.model == req.model,
        "CAPABILITY_GAP");
    auto exp = parse_rfc3339(quote.expires.value);
    ensure_op(exp.has_value() && *exp > utc_now_rfc3339_time(), "BUDGET_REQUIRED");

    std::optional<Nat> bound = quote.upper_bound;
    require_op_ok(terms.check_budget(0, bound));

    if (payload.is_image) {
        ensure_op(scope.authorize && scope.authorize(Purpose::Permission, "provider.use"), "DENIED");
        GflowInstallation adapter = FlowConfig::load(scope.project_id).adapter();
        (void)ledger.generate_image(
            OutboundOrigin::Operator,
            scope,
            req,
            adapter,
            payload.image_params,
            [&](const Job&, const Asset*, const OutboundTerms&) {
                return std::make_pair(
                    bound,
                    GflowRights{
                        Id{"provider.output"},
                        Id{"provider.use"},
                        {Id{"provider.use"}},
                        terms.retention_until,
                    });
            });
    } else {
        auto token = kaiwu::base::get_env_utf8("KAIWU_MEDIA_TOKEN");
        ensure_op(token.has_value(), "CAPABILITY_GAP");
        MediaAccount acc{req.account_ref, supply_python(), *token, bound};
        (void)media_send(ledger, OutboundOrigin::Operator, scope, req, *payload.media_prepared, acc);
    }
}

Json supply_receipt(const StudioLedger& ledger, const Scope& scope, const Id& request_id) {
    const JobRecord& r = ledger.inspect(scope, request_id);
    const Job& j = r.job;

    Json usage_j = r.usage.has_value()
        ? Json::object({
              {"inputUnits", to_json(r.usage->input_units)},
              {"outputUnits", to_json(r.usage->output_units)},
              {"imageCount", to_json(r.usage->image_count)},
          })
        : Json(nullptr);

    Json view = Json::object({
        {"jobId", to_json(j.id)},
        {"requestId", to_json(request_id)},
        {"state", to_json(j.state)},
        {"model", Json(j.model)},
        {"receiptHash", to_json(compute_receipt_hash(r))},
        {"acknowledged", Json(j.provider_id.has_value())},
        {"usage", std::move(usage_j)},
        {"charge", to_json(r.charge())},
        {"outputs", op_to_json_array(r.outputs)},
        {"outputHashes", op_to_json_array(j.output_hashes)},
        {"reasons", op_to_json_array(r.reasons)},
    });

    if (j.model == "gpt-6.3-astra" &&
        scope.authorize && scope.authorize(Purpose::Permission, r.request.scope_ref.value) &&
        r.request.command.approval_ref.has_value()) {
        Scope trusted = scope_with_approval(scope, *r.request.command.approval_ref);
        try {
            auto [obs, rcpts] = media_reopen(ledger, trusted, r.request);
            view["observations"] = op_to_json_array(obs);
            view["evidence"] = op_to_json_array(rcpts);
        } catch (...) {
            // Optional reopen enrichment.
        }
    }
    return view;
}

Json supply_reconcile(
    StudioLedger& ledger,
    const Scope& scope,
    const Id& request_id,
    const std::optional<GflowParams>& params) {
    const JobRecord& r = ledger.inspect(scope, request_id);
    Hash key = compute_receipt_hash(r);

    Json local_j = Json(nullptr);
    if (params.has_value()) {
        GflowLocalObservation obs = FlowConfig::load(scope.project_id).adapter().inspect_local(
            OutboundOrigin::Operator, ledger, scope, request_id, *params);
        local_j = Json::object({
            {"modelObserved", Json(obs.model_observed)},
            {"sha256", to_json(obs.sha256)},
            {"width", Json(static_cast<uint64_t>(obs.width))},
            {"height", Json(static_cast<uint64_t>(obs.height))},
            {"size", Json(obs.size)},
        });
    }

    try {
        BillConfig b = parse_bill(supply_read_json(scope.project_id, "bill-" + key.value + ".json"));
        ensure_op(b.receipt_hash == key && b.usage.charge != Charge::Unknown, "DENIED");
        bool pending = (r.job.state == JobState::Sent || r.job.state == JobState::Reconcile);
        ensure_op(!b.confirmed_failure || pending || r.job.state == JobState::Failed, "DENIED");
        ledger.account(scope, request_id, b.usage);
        if (pending && b.confirmed_failure) {
            ledger.confirmed_failure(scope, request_id, Id{"PROVIDER_CONFIRMED"});
        }
    } catch (const StudioOpError& e) {
        if (e.code != "NEED_EVIDENCE" && e.code != "CAPABILITY_GAP") throw;
    }

    Json result = supply_receipt(ledger, scope, request_id);
    result["catalog"] = std::move(local_j);
    return result;
}

// --- Wire structs (studio_provider.rs) ---

struct ProviderTask {
    bool is_image = true;
    GflowParams params;
    std::optional<Id> reference;
    Id asset_id;
    std::array<Nat, 2> span_us{Nat{0}, Nat{0}};
    bool audio = false;
    Id field;
};

struct ProviderPlan {
    Id request_id;
    Nat max_cost{0};
    Nat budget_limit{0};
    Time retention_until;
    ProviderTask task;
};

struct ProviderOp {
    enum class Kind {
        Status,
        Import,
        Review,
        Grant,
        Send,
        Revoke,
        Receipt,
        Reconcile,
        List,
        Read,
        Preview,
        Confirm,
    };
    Kind kind = Kind::Status;
    std::string upload;
    size_t offset = 0;
    std::string data;
    std::string mime;
    bool licensed = false;
    bool last = false;
    ProviderPlan plan;
    std::string ticket;
    std::string code;
    Id approval;
    std::optional<Id> revoke_approval;
    Id request_id;
    std::optional<GflowParams> reconcile_params;
    Id asset_id;
    Id output_id;
    GflowParams preview_params;
    std::optional<Id> replaces;
};

struct ProviderEnvelope {
    Nat base_rev{0};
    ProviderOp op;
};

ProviderTask parse_provider_task(const Json& j) {
    const auto& obj = op_obj(j);
    std::string sku = op_str(obj, "sku");

    ProviderTask out;
    if (sku == "gflow/nano3") {
        op_allow_keys(obj, {"sku", "params", "reference"}, 2);
        out.is_image = true;
        out.params = gflow_params_from_json(op_field(obj, "params"));
        out.reference = op_opt_wire_field<Id>(obj, "reference");
    } else if (sku == "openai/gpt-6.3-astra") {
        ensure_op(obj.size() == 5, "INVALID_WIRE");
        const auto& sp = op_arr(obj, "spanUs");
        ensure_op(sp.size() == 2, "INVALID_WIRE");
        out.is_image = false;
        out.asset_id = op_wire_field<Id>(obj, "assetId");
        out.span_us = {op_wire<Nat>(sp[0]), op_wire<Nat>(sp[1])};
        out.audio = op_bool(obj, "audio");
        out.field = op_wire_field<Id>(obj, "field");
    } else {
        throw_op("INVALID_WIRE");
    }
    return out;
}

ProviderPlan parse_provider_plan(const Json& j) {
    const auto& obj = op_exact_obj(j, 5);
    return ProviderPlan{
        op_wire_field<Id>(obj, "requestId"),
        op_wire_field<Nat>(obj, "maxCost"),
        op_wire_field<Nat>(obj, "budgetLimit"),
        op_wire_field<Time>(obj, "retentionUntil"),
        parse_provider_task(op_field(obj, "task")),
    };
}

ProviderEnvelope parse_provider_envelope(const Json& j) {
    const auto& env_obj = op_exact_keys(j, {"baseRev", "op"});
    ProviderEnvelope env;
    env.base_rev = op_wire_field<Nat>(env_obj, "baseRev");

    const auto& o = op_obj(op_field(env_obj, "op"));
    std::string type = op_str(o, "type");

    if (type == "status") {
        ensure_op(o.size() == 1, "INVALID_WIRE");
        env.op.kind = ProviderOp::Kind::Status;
    } else if (type == "import") {
        ensure_op(o.size() == 7, "INVALID_WIRE");
        env.op.kind = ProviderOp::Kind::Import;
        env.op.upload = op_str(o, "upload");
        env.op.offset = static_cast<size_t>(op_u64(o, "offset"));
        env.op.data = op_str(o, "data");
        env.op.mime = op_str(o, "mime");
        env.op.licensed = op_bool(o, "licensed");
        env.op.last = op_bool(o, "last");
    } else if (type == "review") {
        ensure_op(o.size() == 2, "INVALID_WIRE");
        env.op.kind = ProviderOp::Kind::Review;
        env.op.plan = parse_provider_plan(op_field(o, "plan"));
    } else if (type == "grant") {
        ensure_op(o.size() == 4, "INVALID_WIRE");
        env.op.kind = ProviderOp::Kind::Grant;
        env.op.plan = parse_provider_plan(op_field(o, "plan"));
        env.op.ticket = op_str(o, "ticket");
        env.op.code = op_str(o, "code");
    } else if (type == "send") {
        ensure_op(o.size() == 3, "INVALID_WIRE");
        env.op.kind = ProviderOp::Kind::Send;
        env.op.plan = parse_provider_plan(op_field(o, "plan"));
        env.op.approval = op_wire_field<Id>(o, "approval");
    } else if (type == "revoke") {
        op_allow_keys(o, {"type", "approval"}, 1);
        env.op.kind = ProviderOp::Kind::Revoke;
        env.op.revoke_approval = op_opt_wire_field<Id>(o, "approval");
    } else if (type == "receipt") {
        ensure_op(o.size() == 2, "INVALID_WIRE");
        env.op.kind = ProviderOp::Kind::Receipt;
        env.op.request_id = op_wire_field<Id>(o, "requestId");
    } else if (type == "reconcile") {
        op_allow_keys(o, {"type", "requestId", "params"}, 2);
        env.op.kind = ProviderOp::Kind::Reconcile;
        env.op.request_id = op_wire_field<Id>(o, "requestId");
        if (const Json* pp = o.get("params"); pp && !pp->is_null()) {
            env.op.reconcile_params = gflow_params_from_json(*pp);
        }
    } else if (type == "list") {
        ensure_op(o.size() == 1, "INVALID_WIRE");
        env.op.kind = ProviderOp::Kind::List;
    } else if (type == "read") {
        ensure_op(o.size() == 2, "INVALID_WIRE");
        env.op.kind = ProviderOp::Kind::Read;
        env.op.asset_id = op_wire_field<Id>(o, "assetId");
    } else if (type == "preview") {
        op_allow_keys(o, {"type", "requestId", "outputId", "params", "replaces"}, 4);
        env.op.kind = ProviderOp::Kind::Preview;
        env.op.request_id = op_wire_field<Id>(o, "requestId");
        env.op.output_id = op_wire_field<Id>(o, "outputId");
        env.op.preview_params = gflow_params_from_json(op_field(o, "params"));
        env.op.replaces = op_opt_wire_field<Id>(o, "replaces");
    } else if (type == "confirm") {
        ensure_op(o.size() == 3, "INVALID_WIRE");
        env.op.kind = ProviderOp::Kind::Confirm;
        env.op.ticket = op_str(o, "ticket");
        env.op.code = op_str(o, "code");
    } else {
        throw_op("INVALID_WIRE");
    }
    return env;
}

Scope resolve_receipt_scope(const Scope& live, const StudioLedger& ledger, const Id& request_id) {
    auto history = ledger.outbound_history(live.project_id);
    for (auto it = history.rbegin(); it != history.rend(); ++it) {
        if ((*it)->decision.is_granted &&
            (*it)->decision.request.command.request_id == request_id &&
            (*it)->decision.request.command.base_rev.value <= live.revision) {
            Scope historical = live;
            historical.revision = (*it)->decision.request.command.base_rev.value;
            ensure_op(ledger.inspect(historical, request_id).request == (*it)->decision.request, "ID_REUSE");
            return historical;
        }
    }
    throw_op("NEED_EVIDENCE");
}

struct ProviderContext {
    const Scope* scope = nullptr;
    const Access* access = nullptr;
    Nat epoch{0};
    fs::path root;
    StudioLedger* ledger = nullptr;

    bool allowed(Action action) const {
        return std::find(access->actions.begin(), access->actions.end(), action) != access->actions.end() &&
               scope->authorize && scope->authorize(Purpose::Permission, "provider.send");
    }

    Hash binding() const {
        return Hash{canonical_digest_hex(Json::array({
            Json(scope->project_id),
            Json(scope->revision),
            to_json(epoch),
            kaiwu::project::to_json(*access),
        }))};
    }

    std::tuple<JobRequest, OutboundTerms, ProviderPayload> build_plan(const ProviderPlan& plan) const {
        Action action = Action::ImageGenerate;
        std::string provider;
        std::string model;
        std::optional<Id> input_id;
        Hash payload_ref;
        Delivery delivery;
        ProviderPayload payload;

        if (plan.task.is_image) {
            if (plan.task.reference.has_value()) {
                const Asset* a = ledger->read_asset(*scope, *plan.task.reference).first;
                ensure_op(a->mime == "image/png", "INVALID_IMAGE");
                delivery = Delivery::make_reference(a->sha256);
            } else {
                delivery = Delivery::make_prompt();
            }
            action = Action::ImageGenerate;
            provider = "gflow";
            model = "nano3";
            input_id = plan.task.reference;
            payload_ref = plan.task.params.payload();
            payload.is_image = true;
            payload.image_params = plan.task.params;
        } else {
            ensure_op(
                plan.task.field.value == "event.date" || plan.task.field.value == "event.title",
                "INVALID_WIRE");
            const Asset* a = ledger->read_asset(*scope, plan.task.asset_id).first;
            bool video = (a->mime == "video/mp4");
            ensure_op(video || plan.task.audio, "INVALID_WIRE");

            bool has_prov = std::find(a->scope.begin(), a->scope.end(), Id{"provider.send"}) != a->scope.end();
            Id perm_ref{has_prov ? "provider.send" : "local.edit"};
            auto make_src = [&](const char* name, Medium track) {
                Source src;
                src.id = Id{name};
                src.asset_id = plan.task.asset_id;
                src.track = track;
                src.span_us = plan.task.span_us;
                src.permission_ref = perm_ref;
                return src;
            };

            MediaReview rev;
            rev.field = media_brief::BusinessField{plan.task.field, Id{"event"}, std::nullopt, std::nullopt};
            if (video) rev.picture = make_src("picture", Medium::Video);
            if (plan.task.audio) rev.sound = make_src("sound", Medium::Audio);
            rev.span = plan.task.span_us;
            rev.rounds = video ? 3 : 1;

            MediaPrepared p = media_prepare(*ledger, *scope, supply_python(), std::move(rev));
            action = Action::MediaAnalyze;
            provider = "openai";
            model = "gpt-6.3-astra";
            input_id = plan.task.asset_id;
            payload_ref = p.payload_ref();
            delivery = p.delivery();
            payload.is_image = false;
            payload.media_prepared = std::make_unique<MediaPrepared>(std::move(p));
        }

        Command cmd{Id{scope->project_id}, Nat{scope->revision}, plan.request_id, action, std::move(payload_ref), std::nullopt};
        require_op_ok(validate(cmd, *scope));

        OutboundTerms terms{std::move(delivery), plan.retention_until, plan.max_cost, plan.budget_limit};
        require_op_ok(terms.check_reservation(0));
        ensure_op(terms.max_cost.value > 0, "BUDGET_REQUIRED");

        JobRequest req;
        req.command = std::move(cmd);
        req.provider = provider;
        req.model = std::move(model);
        if (input_id.has_value()) req.inputs.push_back(*input_id);
        req.account_ref = Id{provider + ".studio"};
        req.scope_ref = Id{"provider.send"};
        req.budget_ref = Id{"studio"};
        req.command.approval_ref = Id{canonical_digest_hex(Json::array({
            to_json(binding()),
            to_json(req),
            to_json(terms),
        }))};

        return {std::move(req), std::move(terms), std::move(payload)};
    }

    Json run(ProviderOp& op) {
        const std::string& project = scope->project_id;
        Hash bind = binding();

        switch (op.kind) {
            case ProviderOp::Kind::Revoke: {
                ledger->revoke_outbound(
                    OutboundOrigin::Operator,
                    Id{project},
                    op.revoke_approval ? &(*op.revoke_approval) : nullptr);
                staging_invalidate(root, project);
                return Json::object({{"revoked", Json(true)}});
            }
            case ProviderOp::Kind::Status: {
                Json events = op_map_json_array(ledger->outbound_history(project), [](const OutboundEvent* e) {
                    if (!e->decision.is_granted) {
                        return Json::object({
                            {"approval", to_json(e->approval_ref)},
                            {"at", Json(e->at)},
                            {"revoked", Json(true)},
                        });
                    }
                    return Json::object({
                        {"approval", to_json(e->approval_ref)},
                        {"at", Json(e->at)},
                        {"requestId", to_json(e->decision.request.command.request_id)},
                        {"baseRev", to_json(e->decision.request.command.base_rev)},
                        {"model", Json(e->decision.request.model)},
                        {"terms", to_json(e->decision.terms)},
                    });
                });
                bool has_decoder = false;
                try {
                    (void)supply_python();
                    has_decoder = true;
                } catch (...) {}
                return Json::object({
                    {"events", std::move(events)},
                    {"media", Json(allowed(Action::MediaAnalyze))},
                    {"image", Json(allowed(Action::ImageGenerate))},
                    {"decoder", Json(has_decoder)},
                });
            }
            case ProviderOp::Kind::Import: {
                ensure_op(op.licensed, "DENIED");
                auto maybe_bytes = staging_append(root, bind, op.upload, op.offset, op.mime, op.data, op.last);
                if (!maybe_bytes.has_value()) return Json::object({{"pending", Json(true)}});
                const auto& bytes = *maybe_bytes;
                bool external = allowed(op.mime == "image/png" ? Action::ImageGenerate : Action::MediaAnalyze);
                std::string sha = kaiwu::base::sha256_hex(bytes);
                std::string perm = external ? "provider.send" : "local.edit";

                Asset a{
                    Id{canonical_digest_hex(Json::array({Json(sha), Json(op.mime), Json(perm)}))},
                    Hash{std::move(sha)},
                    Nat{static_cast<uint64_t>(bytes.size())},
                    op.mime,
                    Id{external ? "provider.input" : "local.attachment"},
                    Id{external ? "provider.use" : "local.use"},
                    {Id{std::move(perm)}},
                    std::nullopt,
                };
                asset_tray_permitted(*scope, a);
                ledger->import_asset(*scope, a, bytes);
                return Json::object({{"asset", to_json(a)}});
            }
            case ProviderOp::Kind::Review: {
                auto [req, terms, _] = build_plan(op.plan);
                Hash grant_hash{canonical_digest_hex(Json::array({to_json(req), to_json(terms)}))};
                Json ticket_j = allowed(req.command.action)
                    ? Json(staging_issue(root, project, bind, StagingDecision::make_grant(grant_hash)))
                    : Json(nullptr);
                return Json::object({
                    {"ticket", std::move(ticket_j)},
                    {"command", to_json(req.command)},
                    {"terms", to_json(terms)},
                    {"model", Json(req.model)},
                    {"accountRef", to_json(req.account_ref)},
                    {"budgetRef", to_json(req.budget_ref)},
                    {"grantHash", to_json(grant_hash)},
                });
            }
            case ProviderOp::Kind::Grant: {
                StagingDecision dec = staging_consume(root, project, bind, op.ticket, op.code);
                ensure_op(dec.is_grant, "DENIED");
                auto [req, terms, _] = build_plan(op.plan);
                Hash grant_hash{canonical_digest_hex(Json::array({to_json(req), to_json(terms)}))};
                ensure_op(
                    allowed(req.command.action) && dec.grant_hash == grant_hash && req.command.approval_ref.has_value(),
                    "DENIED");
                Id approval = *req.command.approval_ref;
                ledger->grant_outbound(
                    OutboundOrigin::Operator,
                    scope_with_approval(*scope, approval),
                    req,
                    std::move(terms));
                return Json::object({{"approval", to_json(approval)}});
            }
            case ProviderOp::Kind::Send: {
                auto [req, terms, payload] = build_plan(op.plan);
                ensure_op(
                    allowed(req.command.action) &&
                        req.command.approval_ref.has_value() &&
                        *req.command.approval_ref == op.approval,
                    "DENIED");
                Command pub = req.command;
                pub.approval_ref.reset();
                (void)studio_job(root, *scope, pub, false);

                bool has_prior = false;
                try {
                    ensure_op(ledger->inspect(*scope, pub.request_id).request == req, "ID_REUSE");
                    has_prior = true;
                } catch (const StudioOpError& e) {
                    if (e.code != "NEED_EVIDENCE") throw;
                }
                if (!has_prior) {
                    supply_send(*ledger, scope_with_approval(*scope, op.approval), req, terms, payload);
                }
                return supply_receipt(*ledger, *scope, pub.request_id);
            }
            case ProviderOp::Kind::Receipt:
                return supply_receipt(*ledger, resolve_receipt_scope(*scope, *ledger, op.request_id), op.request_id);
            case ProviderOp::Kind::Reconcile:
                return supply_reconcile(
                    *ledger,
                    resolve_receipt_scope(*scope, *ledger, op.request_id),
                    op.request_id,
                    op.reconcile_params);
            case ProviderOp::Kind::List:
                return op_to_json_array(AssetTray::open(root).list(*scope));
            case ProviderOp::Kind::Read:
                return Json::object({{"png", Json(kaiwu::base::hex_encode(AssetTray::open(root).read(*scope, op.asset_id)))}});
            case ProviderOp::Kind::Preview: {
                auto [candidate, bytes] = FlowConfig::load(project).adapter().preview_nano3(
                    *ledger, AssetTray::open(root), *scope, op.request_id, op.preview_params, op.replaces);
                TraySelection sel = candidate.selection();
                ensure_op(sel.asset.id == op.output_id, "DENIED");
                std::string ticket = staging_issue(root, project, bind, StagingDecision::make_adopt(std::move(candidate)));
                return Json::object({
                    {"ticket", Json(std::move(ticket))},
                    {"png", Json(kaiwu::base::hex_encode(bytes))},
                    {"selection", to_json(sel)},
                });
            }
            case ProviderOp::Kind::Confirm: {
                StagingDecision dec = staging_consume(root, project, bind, op.ticket, op.code);
                ensure_op(!dec.is_grant && dec.adopt_candidate != nullptr, "DENIED");
                Id approval{canonical_digest_hex(Json::array({
                    Json("adopt"),
                    to_json(bind),
                    Json(op.ticket),
                    to_json(dec.adopt_candidate->selection()),
                }))};
                AssetTray tray = AssetTray::open(root);
                TrayVersion v = FlowConfig::load(project).adapter().adopt_nano3(
                    OutboundOrigin::Operator,
                    *ledger,
                    tray,
                    scope_with_approval(*scope, approval),
                    *dec.adopt_candidate,
                    [&](const TraySelection&) { return approval; });
                return to_json(v);
            }
        }
        throw_op("INVALID_WIRE");
    }
};

} // namespace

Json handle_studio_provider(
    const Service& s,
    Actor actor,
    const std::string& project,
    const Json& body,
    StudioLedger& ledger) {
    ensure_op(
        actor == Actor::Workbench && body.is_object() &&
            body.contains("projectId") && body.at("projectId").is_string() &&
            body.at("projectId").as_string() == project,
        "DENIED");
    ensure_op(
        kaiwu::contracts::is_valid_project_id(project) &&
            body.size() == 2 && body.contains("provider"),
        "INVALID_WIRE");

    const Json& wire = body.at("provider");
    if (wire.is_object()) {
        const Json* op_p = wire.get("op");
        const Json* pl_p = (op_p && op_p->is_object()) ? op_p->get("plan") : nullptr;
        const Json* tk_p = (pl_p && pl_p->is_object()) ? pl_p->get("task") : nullptr;
        const Json* sku_p = (tk_p && tk_p->is_object()) ? tk_p->get("sku") : nullptr;
        if (sku_p && sku_p->is_string()) {
            const std::string& sku = sku_p->as_string();
            ensure_op(sku == "openai/gpt-6.3-astra" || sku == "gflow/nano3", "CAPABILITY_GAP");
        }
    }

    ProviderEnvelope env = parse_provider_envelope(wire);
    std::optional<Json> reply_out;
    std::string caught;

    auto wres = s.with_provider<int>(
        actor,
        project,
        env.base_rev,
        [&](const Scope& live, const Access& access, Nat epoch, const fs::path& root) -> Result<int> {
            if (std::find(access.actions.begin(), access.actions.end(), Action::Commit) == access.actions.end()) {
                return Result<int>::err("DENIED");
            }
            Scope scope = live;
            scope.authorize = [&live](Purpose p, std::string_view r) -> bool {
                if (p == Purpose::Origin && r == "local.attachment") {
                    return live.authorize ? live.authorize(Purpose::Permission, "local.edit") : false;
                }
                return live.authorize ? live.authorize(p, r) : false;
            };

            ProviderContext ctx{&scope, &access, epoch, root, &ledger};
            try {
                reply_out = ctx.run(env.op);
                return Result<int>::ok(0);
            } catch (const StudioOpError& e) {
                caught = safe_provider_code(e.code);
                return Result<int>::err("RECHECK_REQUIRED");
            } catch (...) {
                caught = "RECHECK_REQUIRED";
                return Result<int>::err("RECHECK_REQUIRED");
            }
        });

    if (!caught.empty()) throw_op(caught);
    require_op_ok(wres);
    ensure_op(reply_out.has_value(), "RECHECK_REQUIRED");
    return std::move(*reply_out);
}

} // namespace kaiwu::cli::ops
