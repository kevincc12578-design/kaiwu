#include "cli/ops/ops_jobs.hpp"

#include "base/crypto.hpp"

#include <algorithm>
#include <array>
#include <limits>
#include <set>

namespace kaiwu::cli::ops {

using kaiwu::base::Json;
using namespace kaiwu::contracts::v37;
using namespace kaiwu::server::security;

namespace {

constexpr std::array<std::pair<Charge, std::string_view>, 3> kChargeTable{{
    {Charge::Unknown, "UNKNOWN"},
    {Charge::Charged, "CHARGED"},
    {Charge::NotCharged, "NOT_CHARGED"},
}};

constexpr std::array<std::pair<JobState, std::string_view>, 11> kJobStateTable{{
    {JobState::Draft, "DRAFT"},
    {JobState::Authorized, "AUTHORIZED"},
    {JobState::Queued, "QUEUED"},
    {JobState::Sent, "SENT"},
    {JobState::Reconcile, "RECONCILE"},
    {JobState::Received, "RECEIVED"},
    {JobState::Checked, "CHECKED"},
    {JobState::Adopted, "ADOPTED"},
    {JobState::Quarantined, "QUARANTINED"},
    {JobState::Cancelled, "CANCELLED"},
    {JobState::Failed, "FAILED"},
}};

JobState parse_job_state(const Json& j) {
    ensure_op(j.is_string(), "INVALID_WIRE");
    for (const auto& [st, name] : kJobStateTable) {
        if (j.as_string() == name) return st;
    }
    throw_op("INVALID_WIRE");
}

Json to_json_binding(const StudioLedger::AssetBinding& b) {
    return Json::object({
        {"projectId", to_json(b.project_id)},
        {"asset", to_json(b.asset)},
    });
}

StudioLedger::AssetBinding binding_from_json(const Json& j) {
    const auto& obj = op_exact_keys(j, {"projectId", "asset"});
    return StudioLedger::AssetBinding{
        op_wire_field<Id>(obj, "projectId"),
        op_wire_field<Asset>(obj, "asset"),
    };
}

Json to_json_index(const StudioLedger::Index& idx) {
    Json::Object obj;
    obj.insert_or_assign("records", op_to_json_array(idx.records));
    obj.insert_or_assign("assets", op_map_json_array(idx.assets, to_json_binding));
    if (!idx.outbound.empty()) {
        obj.insert_or_assign("outbound", op_to_json_array(idx.outbound));
    }
    return Json(std::move(obj));
}

StudioLedger::Index index_from_json(const Json& j) {
    const auto& obj = op_obj(j, "LEDGER_CORRUPT");
    op_allow_keys(obj, {"records", "assets", "outbound"}, 2, "LEDGER_CORRUPT");

    StudioLedger::Index idx;
    for (const auto& r : op_arr(obj, "records", "LEDGER_CORRUPT")) {
        idx.records.push_back(job_record_from_json(r));
    }
    for (const auto& a : op_arr(obj, "assets", "LEDGER_CORRUPT")) {
        idx.assets.push_back(binding_from_json(a));
    }
    if (const Json* ob_p = obj.get("outbound")) {
        ensure_op(ob_p->is_array(), "LEDGER_CORRUPT");
        for (const auto& e : ob_p->as_array()) {
            idx.outbound.push_back(outbound_event_from_json(e));
        }
    }
    return idx;
}

struct LedgerSnapshot {
    std::string schema_version;
    Hash checksum;
    StudioLedger::Index index;
};

LedgerSnapshot parse_snapshot_bytes(const std::vector<uint8_t>& bytes, std::string_view corrupt_code) {
    Json parsed = op_parse_json_bytes(bytes, corrupt_code);
    const auto& obj = op_exact_keys(parsed, {"schemaVersion", "checksum", "index"}, corrupt_code);
    std::string sv = op_str(obj, "schemaVersion", corrupt_code);
    ensure_op(sv == "3.7.0", corrupt_code);
    std::string cs = op_str(obj, "checksum", corrupt_code);
    const Json& idx_j = op_field(obj, "index", corrupt_code);
    ensure_op(idx_j.is_object(), corrupt_code);

    StudioLedger::Index idx;
    try {
        idx = index_from_json(idx_j);
    } catch (const StudioOpError&) {
        throw_op(corrupt_code);
    }
    return LedgerSnapshot{std::move(sv), Hash{std::move(cs)}, std::move(idx)};
}

void asset_permitted(const Asset& asset, const Scope& scope) {
    require_op_ok(validate(asset, scope));
    if (asset.retention_until.has_value()) {
        auto exp = parse_rfc3339(asset.retention_until->value);
        ensure_op(exp.has_value(), "INVALID_WIRE");
        ensure_op(*exp > utc_now_rfc3339_time(), "DENIED");
    }
}

bool is_unresolved(const JobRecord& r) noexcept {
    return r.job.state == JobState::Sent ||
           r.job.state == JobState::Reconcile ||
           r.charge() == Charge::Unknown;
}

} // namespace

// --- JSON Serializers / Deserializers ---

Json to_json(Charge c) {
    for (const auto& [val, name] : kChargeTable) {
        if (val == c) return Json(name);
    }
    return Json("UNKNOWN");
}

std::optional<Charge> charge_from_json(const Json& j) {
    if (!j.is_string()) return std::nullopt;
    for (const auto& [val, name] : kChargeTable) {
        if (j.as_string() == name) return val;
    }
    return std::nullopt;
}

Json to_json(const JobRequest& r) {
    return Json::object({
        {"command", to_json(r.command)},
        {"provider", Json(r.provider)},
        {"model", Json(r.model)},
        {"accountRef", to_json(r.account_ref)},
        {"scopeRef", to_json(r.scope_ref)},
        {"budgetRef", to_json(r.budget_ref)},
        {"inputs", op_to_json_array(r.inputs)},
    });
}

JobRequest job_request_from_json(const Json& j) {
    const auto& obj = op_exact_keys(
        j, {"command", "provider", "model", "accountRef", "scopeRef", "budgetRef", "inputs"});
    return JobRequest{
        op_wire_field<Command>(obj, "command"),
        op_str(obj, "provider"),
        op_str(obj, "model"),
        op_wire_field<Id>(obj, "accountRef"),
        op_wire_field<Id>(obj, "scopeRef"),
        op_wire_field<Id>(obj, "budgetRef"),
        op_wire_vec<Id>(op_field(obj, "inputs")),
    };
}

Json to_json(const JobUsage& u) {
    return Json::object({
        {"reference", to_json(u.reference)},
        {"inputUnits", to_json(u.input_units)},
        {"outputUnits", to_json(u.output_units)},
        {"imageCount", to_json(u.image_count)},
        {"charge", to_json(u.charge)},
    });
}

JobUsage job_usage_from_json(const Json& j) {
    const auto& obj = op_exact_keys(
        j, {"reference", "inputUnits", "outputUnits", "imageCount", "charge"});
    auto ch = charge_from_json(op_field(obj, "charge"));
    ensure_op(ch.has_value(), "INVALID_WIRE");
    return JobUsage{
        op_wire_field<Id>(obj, "reference"),
        op_wire_field<Nat>(obj, "inputUnits"),
        op_wire_field<Nat>(obj, "outputUnits"),
        op_wire_field<Nat>(obj, "imageCount"),
        *ch,
    };
}

Json to_json(const JobReceipt& r) {
    return Json::object({
        {"providerId", Json(r.provider_id)},
        {"mediaIds", op_to_json_array(r.media_ids)},
    });
}

JobReceipt job_receipt_from_json(const Json& j) {
    const auto& obj = op_exact_keys(j, {"providerId", "mediaIds"});
    return JobReceipt{
        op_str(obj, "providerId"),
        op_wire_vec<Id>(op_field(obj, "mediaIds")),
    };
}

Json to_json(const JobRecord& r) {
    return Json::object({
        {"request", to_json(r.request)},
        {"job", to_json(r.job)},
        {"mediaIds", op_to_json_array(r.media_ids)},
        {"outputs", op_to_json_array(r.outputs)},
        {"usage", r.usage.has_value() ? to_json(*r.usage) : Json(nullptr)},
        {"history", op_to_json_array(r.history)},
        {"reasons", op_to_json_array(r.reasons)},
    });
}

JobRecord job_record_from_json(const Json& j) {
    const auto& obj = op_exact_keys(
        j, {"request", "job", "mediaIds", "outputs", "usage", "history", "reasons"});
    const Json& usage_j = op_field(obj, "usage");
    std::optional<JobUsage> usage;
    if (!usage_j.is_null()) {
        usage = job_usage_from_json(usage_j);
    }
    const auto& hist_arr = op_arr(obj, "history");
    std::vector<JobState> history;
    history.reserve(hist_arr.size());
    for (const auto& item : hist_arr) history.push_back(parse_job_state(item));

    return JobRecord{
        job_request_from_json(op_field(obj, "request")),
        op_wire_field<Job>(obj, "job"),
        op_wire_vec<Id>(op_field(obj, "mediaIds")),
        op_wire_vec<Id>(op_field(obj, "outputs")),
        std::move(usage),
        std::move(history),
        op_wire_vec<Id>(op_field(obj, "reasons")),
    };
}

Json to_json(const OutboundEvent& e) {
    Json dec = e.decision.is_granted
        ? Json::object({
              {"GRANTED", Json::array({to_json(e.decision.request), to_json(e.decision.terms)})},
          })
        : Json("REVOKED");
    return Json::object({
        {"projectId", to_json(e.project_id)},
        {"approvalRef", to_json(e.approval_ref)},
        {"at", Json(e.at)},
        {"decision", std::move(dec)},
    });
}

OutboundEvent outbound_event_from_json(const Json& j) {
    const auto& obj = op_exact_keys(j, {"projectId", "approvalRef", "at", "decision"});
    const Json& dec_j = op_field(obj, "decision");
    OutboundDecision dec;
    if (dec_j.is_string() && dec_j.as_string() == "REVOKED") {
        dec = OutboundDecision::revoked();
    } else if (dec_j.is_object() && dec_j.size() == 1 && dec_j.contains("GRANTED")) {
        const Json& pair = dec_j.at("GRANTED");
        ensure_op(pair.is_array() && pair.size() == 2, "INVALID_WIRE");
        auto terms_res = outbound_terms_from_json(pair.at(1));
        ensure_op(terms_res.is_ok(), "INVALID_WIRE");
        dec = OutboundDecision::granted(job_request_from_json(pair.at(0)), std::move(terms_res.value()));
    } else {
        throw_op("INVALID_WIRE");
    }

    return OutboundEvent{
        op_wire_field<Id>(obj, "projectId"),
        op_wire_field<Id>(obj, "approvalRef"),
        op_str(obj, "at"),
        std::move(dec),
    };
}

void validate_v37_ids(const std::vector<Id>& ids, const Scope& scope) {
    std::set<std::string> seen;
    for (const auto& id : ids) {
        require_op_ok(validate(id, scope));
        ensure_op(seen.insert(id.value).second, "DUPLICATE_ID");
    }
}

void check_outbound_terms(
    const Scope& scope,
    const JobRequest& req,
    const OutboundTerms& terms,
    const Asset* input) {
    require_op_ok(terms.validate_grant(scope, req.command, req.scope_ref, input));
    validate_v37_ids(req.inputs, scope);
    validate_all_op(scope, req.account_ref, req.budget_ref, Id{req.provider}, Id{req.model});

    if (input == nullptr) {
        ensure_op(req.inputs.empty(), "DENIED");
    } else {
        ensure_op(req.inputs.size() == 1 && req.inputs[0] == input->id, "DENIED");
    }

    auto expiry = parse_rfc3339(terms.retention_until.value);
    ensure_op(expiry.has_value(), "INVALID_WIRE");
    ensure_op(*expiry > utc_now_rfc3339_time(), "DENIED");
    if (input != nullptr && input->retention_until.has_value()) {
        auto limit = parse_rfc3339(input->retention_until->value);
        ensure_op(limit.has_value(), "INVALID_WIRE");
        ensure_op(*expiry <= *limit, "DENIED");
    }

    if (req.command.action == Action::MediaAnalyze) {
        ensure_op(
            req.command.payload_ref.value == canonical_digest_hex(to_json(terms.delivery)),
            "DENIED");
    } else if (req.command.action == Action::ImageGenerate) {
        ensure_op(req.provider == "gflow" && req.model == "nano3", "DENIED");
    } else {
        throw_op("DENIED");
    }
}

// --- StudioLedger::Index methods ---

void StudioLedger::Index::check_pending(const JobRequest& req, const Hash& input) const {
    for (const auto& r : records) {
        if (r.job.provider != req.provider) continue;
        const bool same_account = (r.request.account_ref == req.account_ref);
        if (same_account && r.job.state == JobState::Sent) {
            throw_op("ACCOUNT_BUSY");
        }
        const bool same_work =
            (r.job.project_id == req.command.project_id &&
             r.job.base_rev == req.command.base_rev &&
             r.job.model == req.model &&
             r.job.input_hash == input);
        if ((same_account || same_work) && is_unresolved(r)) {
            throw_op("RECONCILE");
        }
    }
}

Hash StudioLedger::Index::input_hash(const JobRequest& req) const {
    const auto& cmd = req.command;
    Json hashes = op_map_json_array(req.inputs, [&](const Id& id) {
        const Asset* a = asset(cmd.project_id.value, id);
        ensure_op(a != nullptr, "NEED_EVIDENCE");
        return to_json(a->sha256);
    });
    return Hash{canonical_digest_hex(Json::array({
        to_json(cmd.action),
        to_json(cmd.payload_ref),
        std::move(hashes),
    }))};
}

std::vector<uint8_t> StudioLedger::Index::encode() const {
    Json idx_j = to_json_index(*this);
    std::string checksum = canonical_digest_hex(idx_j);
    Json snap = Json::object({
        {"schemaVersion", Json("3.7.0")},
        {"checksum", Json(std::move(checksum))},
        {"index", std::move(idx_j)},
    });
    return op_str_bytes(kaiwu::base::dump_json(snap));
}

std::optional<size_t> StudioLedger::Index::find(std::string_view project_id, const Id& request_id) const {
    for (size_t i = 0; i < records.size(); ++i) {
        if (records[i].job.project_id.value == project_id &&
            records[i].job.request_id == request_id) {
            return i;
        }
    }
    return std::nullopt;
}

const Asset* StudioLedger::Index::asset(std::string_view project_id, const Id& asset_id) const {
    for (const auto& b : assets) {
        if (b.project_id.value == project_id && b.asset.id == asset_id) {
            return &b.asset;
        }
    }
    return nullptr;
}

const OutboundDecision* StudioLedger::Index::decision(
    std::string_view project_id,
    const Id& approval_ref) const {
    for (auto it = outbound.rbegin(); it != outbound.rend(); ++it) {
        if (it->project_id.value == project_id && it->approval_ref == approval_ref) {
            return &it->decision;
        }
    }
    return nullptr;
}

std::pair<OutboundTerms, uint64_t> StudioLedger::Index::outbound_gate(const JobRequest& req) const {
    const std::string& project = req.command.project_id.value;
    ensure_op(req.command.approval_ref.has_value(), "DENIED");
    const OutboundDecision* dec = decision(project, *req.command.approval_ref);
    ensure_op(dec != nullptr && dec->is_granted && dec->request == req, "DENIED");

    uint64_t used = 0;
    for (const auto& prior : records) {
        if (prior.job.project_id.value != project || prior.job.budget_ref != req.budget_ref) {
            continue;
        }
        ensure_op(!is_unresolved(prior), "RECONCILE");
        if (prior.charge() == Charge::NotCharged) continue;

        std::optional<uint64_t> cost;
        for (const auto& ev : outbound) {
            if (ev.decision.is_granted && ev.decision.request == prior.request) {
                cost = ev.decision.terms.max_cost.value;
                break;
            }
        }
        ensure_op(cost.has_value(), "RECONCILE");
        ensure_op(*cost <= (std::numeric_limits<uint64_t>::max() - used), "BUDGET_REQUIRED");
        used += *cost;
    }
    return {dec->terms, used};
}

const JobRequest* StudioLedger::Index::reviewed(const Scope& scope, const Command& cmd) const {
    const OutboundDecision* found = nullptr;
    for (const auto& ev : outbound) {
        if (!ev.decision.is_granted) continue;
        if (ev.project_id == cmd.project_id &&
            ev.decision.request.command.request_id == cmd.request_id) {
            const OutboundDecision* latest = decision(scope.project_id, ev.approval_ref);
            if (latest != nullptr && latest->is_granted) {
                ensure_op(found == nullptr, "ID_REUSE");
                found = &ev.decision;
            }
        }
    }
    ensure_op(found != nullptr, "DENIED");
    const JobRequest& req = found->request;
    Command pub = req.command;
    ensure_op(pub.approval_ref.has_value(), "DENIED");
    Id approval = *pub.approval_ref;
    pub.approval_ref.reset();
    ensure_op(pub == cmd, "ID_REUSE");

    Scope reviewed_scope = scope_with_approval(scope, std::move(approval));
    reviewed_scope.revision = cmd.base_rev.value;

    const Asset* inp = req.inputs.empty() ? nullptr : asset(scope.project_id, req.inputs[0]);
    try {
        check_outbound_terms(reviewed_scope, req, found->terms, inp);
    } catch (const StudioOpError&) {
        throw_op("DENIED");
    }
    return &req;
}

// --- StudioLedger public methods ---

StudioLedger StudioLedger::open(const std::filesystem::path& root) {
    Index empty_index;
    AssetStore store = AssetStore::open(root, empty_index.encode());
    LedgerSnapshot snap = parse_snapshot_bytes(store.read(), "LEDGER_CORRUPT");
    ensure_op(
        snap.checksum.value == canonical_digest_hex(to_json_index(snap.index)),
        "LEDGER_CORRUPT");

    std::vector<std::pair<std::string, const Asset*>> binding_ptrs;
    binding_ptrs.reserve(snap.index.assets.size());
    for (const auto& b : snap.index.assets) {
        binding_ptrs.emplace_back(b.project_id.value, &b.asset);
    }
    size_t unref = store.count_unreferenced(binding_ptrs);

    bool interrupted = false;
    for (auto& record : snap.index.records) {
        if (record.job.state == JobState::Sent) {
            record.transition(JobState::Reconcile);
            record.reasons.push_back(Id{"INTERRUPTED"});
            interrupted = true;
        }
    }
    if (interrupted) {
        store.commit(snap.index.encode());
    }

    StudioLedger ledger;
    ledger.store_ = std::move(store);
    ledger.index_ = std::move(snap.index);
    ledger.poisoned_ = false;
    ledger.unreferenced_on_open = unref;
    return ledger;
}

void StudioLedger::commit(Index next) {
    ensure_op(!poisoned_, "REOPEN_REQUIRED");
    auto bytes = next.encode();
    poisoned_ = true;
    store_.commit(bytes);
    index_ = std::move(next);
    poisoned_ = false;
}

void StudioLedger::stage_into(
    Index& next,
    const Scope& scope,
    const Asset& asset,
    const uint8_t* data,
    size_t len) const {
    Id pid{scope.project_id};
    require_op_ok(validate(pid, scope));
    asset_permitted(asset, scope);
    if (const Asset* existing = next.asset(scope.project_id, asset.id)) {
        ensure_op(*existing == asset, "ID_REUSE");
    } else {
        next.assets.push_back(AssetBinding{std::move(pid), asset});
    }
    store_.stage(scope.project_id, asset, data, len);
}

void StudioLedger::import_asset(
    const Scope& scope,
    const Asset& asset,
    const uint8_t* data,
    size_t len) {
    Index next = index_;
    stage_into(next, scope, asset, data, len);
    commit(std::move(next));
}

std::pair<const Asset*, std::vector<uint8_t>> StudioLedger::read_asset(
    const Scope& scope,
    const Id& asset_id) const {
    ensure_op(!poisoned_, "REOPEN_REQUIRED");
    const Asset* a = index_.asset(scope.project_id, asset_id);
    ensure_op(a != nullptr, "NEED_EVIDENCE");
    asset_permitted(*a, scope);
    return {a, store_.verified_bytes(scope.project_id, *a)};
}

size_t StudioLedger::locate(const Scope& scope, const Id& request_id) const {
    ensure_op(!poisoned_, "REOPEN_REQUIRED");
    auto idx = index_.find(scope.project_id, request_id);
    ensure_op(idx.has_value(), "NEED_EVIDENCE");
    require_op_ok(validate(index_.records[*idx].job, scope));
    return *idx;
}

const JobRecord& StudioLedger::inspect(const Scope& scope, const Id& request_id) const {
    return index_.records[locate(scope, request_id)];
}

std::vector<const JobRecord*> StudioLedger::pending(const Scope& scope) const {
    ensure_op(!poisoned_, "REOPEN_REQUIRED");
    std::vector<const JobRecord*> out;
    for (const auto& r : index_.records) {
        if (r.job.project_id.value == scope.project_id &&
            r.job.base_rev.value == scope.revision &&
            is_unresolved(r)) {
            out.push_back(&r);
        }
    }
    return out;
}

JobDispatch StudioLedger::submit(
    const Scope& scope,
    const JobRequest& req,
    const std::function<void(const Job&)>& approve) {
    ensure_op(!poisoned_, "REOPEN_REQUIRED");
    const auto& cmd = req.command;
    ensure_op(cmd.project_id.value == scope.project_id, "DENIED");

    auto previous = index_.find(scope.project_id, cmd.request_id);
    if (previous.has_value()) {
        ensure_op(index_.records[*previous].request == req, "ID_REUSE");
    }

    require_op_ok(validate(cmd, scope));
    ensure_op(cmd.action == Action::ImageGenerate || cmd.action == Action::MediaAnalyze, "DENIED");
    validate_v37_ids(req.inputs, scope);
    require_op_ok(validate(req.account_ref, scope));
    ensure_op(!is_blank_utf8(req.provider) && !is_blank_utf8(req.model), "INVALID_WIRE");

    if (previous.has_value()) {
        const JobRecord& prior = index_.records[*previous];
        for (const auto& oid : prior.outputs) (void)read_asset(scope, oid);
        return JobDispatch{false, {}, prior};
    }

    for (const auto& iid : req.inputs) (void)read_asset(scope, iid);

    Job job;
    job.id = Id{canonical_digest_hex(Json::array({to_json(cmd.project_id), to_json(cmd.request_id)}))};
    job.project_id = cmd.project_id;
    job.request_id = cmd.request_id;
    job.base_rev = cmd.base_rev;
    job.input_hash = index_.input_hash(req);
    job.provider = req.provider;
    job.model = req.model;
    job.scope_ref = req.scope_ref;
    job.budget_ref = req.budget_ref;
    job.state = JobState::Draft;

    require_op_ok(validate(job, scope));
    index_.check_pending(req, job.input_hash);
    approve(job);

    JobRecord record;
    record.request = req;
    record.job = std::move(job);
    record.history.push_back(JobState::Draft);
    record.transition(JobState::Authorized);
    record.transition(JobState::Queued);
    record.transition(JobState::Sent);
    Job sent = record.job;

    Index next = index_;
    next.records.push_back(std::move(record));
    commit(std::move(next));
    return JobDispatch{true, std::move(sent), {}};
}

void StudioLedger::acknowledge(const Scope& scope, const Id& request_id, const JobReceipt& receipt) {
    size_t i = locate(scope, request_id);
    ensure_op(!is_blank_utf8(receipt.provider_id), "NEED_EVIDENCE");
    validate_v37_ids(receipt.media_ids, scope);
    Index next = index_;
    JobRecord& r = next.records[i];
    ensure_op(!r.job.provider_id.has_value() || *r.job.provider_id == receipt.provider_id, "ID_REUSE");
    ensure_op(r.media_ids.empty() || r.media_ids == receipt.media_ids, "ID_REUSE");
    r.job.provider_id = receipt.provider_id;
    r.media_ids = receipt.media_ids;
    commit(std::move(next));
}

void StudioLedger::interrupt(const Scope& scope, const Id& request_id, const Id& reason) {
    size_t i = locate(scope, request_id);
    require_op_ok(validate(reason, scope));
    Index next = index_;
    JobRecord& r = next.records[i];
    ensure_op(r.job.state == JobState::Sent || r.job.state == JobState::Reconcile, "INVALID_STATE");
    r.transition(JobState::Reconcile);
    if (std::find(r.reasons.begin(), r.reasons.end(), reason) == r.reasons.end()) {
        r.reasons.push_back(reason);
    }
    commit(std::move(next));
}

void StudioLedger::confirmed_failure(const Scope& scope, const Id& request_id, const Id& reason) {
    size_t i = locate(scope, request_id);
    require_op_ok(validate(reason, scope));
    Index next = index_;
    JobRecord& r = next.records[i];
    ensure_op(r.job.state == JobState::Sent || r.job.state == JobState::Reconcile, "INVALID_STATE");
    r.transition(JobState::Failed);
    r.reasons.push_back(reason);
    commit(std::move(next));
}

void StudioLedger::receive(
    const Scope& scope,
    const Id& request_id,
    const std::vector<std::pair<Asset, std::vector<uint8_t>>>& outputs) {
    size_t i = locate(scope, request_id);
    const JobRecord& prior = index_.records[i];
    ensure_op(prior.job.state == JobState::Sent || prior.job.state == JobState::Reconcile, "INVALID_STATE");
    ensure_op(!outputs.empty(), "NEED_EVIDENCE");

    Index next = index_;
    std::vector<Id> ids;
    std::vector<Hash> hashes;
    for (const auto& [asset, data] : outputs) {
        ensure_op(std::find(ids.begin(), ids.end(), asset.id) == ids.end(), "DUPLICATE_ID");
        stage_into(next, scope, asset, data.data(), data.size());
        ids.push_back(asset.id);
        hashes.push_back(asset.sha256);
    }
    JobRecord& r = next.records[i];
    r.outputs = std::move(ids);
    r.job.output_hashes = std::move(hashes);
    r.transition(JobState::Received);
    commit(std::move(next));
}

void StudioLedger::account(const Scope& scope, const Id& request_id, const JobUsage& usage) {
    size_t i = locate(scope, request_id);
    validate_all_op(scope, usage.reference, usage.input_units, usage.output_units, usage.image_count);

    for (size_t other = 0; other < index_.records.size(); ++other) {
        if (other == i) continue;
        const auto& r = index_.records[other];
        if (r.job.project_id.value == scope.project_id &&
            r.job.usage_ref.has_value() &&
            *r.job.usage_ref == usage.reference) {
            throw_op("ID_REUSE");
        }
    }

    Index next = index_;
    JobRecord& r = next.records[i];
    ensure_op(
        r.charge() == Charge::Unknown || (r.usage.has_value() && *r.usage == usage),
        "ID_REUSE");
    r.job.usage_ref = usage.reference;
    r.usage = usage;
    commit(std::move(next));
}

std::vector<const OutboundEvent*> StudioLedger::outbound_history(std::string_view project_id) const {
    std::vector<const OutboundEvent*> out;
    for (const auto& e : index_.outbound) {
        if (e.project_id.value == project_id) out.push_back(&e);
    }
    return out;
}

void StudioLedger::grant_outbound(
    OutboundOrigin origin,
    const Scope& scope,
    const JobRequest& req,
    OutboundTerms terms) {
    require_op_ok(require_operator(origin));
    ensure_op(req.command.approval_ref.has_value(), "DENIED");
    const Id& approval = *req.command.approval_ref;

    const Asset* input = nullptr;
    if (req.inputs.size() == 1) {
        input = read_asset(scope, req.inputs[0]).first;
    } else {
        ensure_op(req.inputs.empty(), "DENIED");
    }

    check_outbound_terms(scope, req, terms, input);

    if (const OutboundDecision* previous = index_.decision(scope.project_id, approval)) {
        ensure_op(previous->is_granted && previous->request == req && previous->terms == terms, "ID_REUSE");
        return;
    }

    ensure_op(!index_.find(scope.project_id, req.command.request_id).has_value(), "ID_REUSE");

    for (const OutboundEvent* ev : outbound_history(scope.project_id)) {
        if (!ev->decision.is_granted) continue;
        if (ev->decision.request.budget_ref == req.budget_ref) {
            ensure_op(ev->decision.terms.budget_limit == terms.budget_limit, "BUDGET_REQUIRED");
        }
        if (ev->decision.request.command.request_id == req.command.request_id) {
            const OutboundDecision* latest = index_.decision(scope.project_id, ev->approval_ref);
            ensure_op(latest != nullptr && !latest->is_granted, "ID_REUSE");
        }
    }

    Index next = index_;
    next.outbound.push_back(OutboundEvent{
        req.command.project_id,
        approval,
        rfc3339_utc_now(),
        OutboundDecision::granted(req, std::move(terms)),
    });
    commit(std::move(next));
}

void StudioLedger::revoke_outbound(
    OutboundOrigin origin,
    const Id& project_id,
    const Id* approval) {
    require_op_ok(require_operator(origin));
    if (approval != nullptr) {
        ensure_op(index_.decision(project_id.value, *approval) != nullptr, "NEED_EVIDENCE");
    }
    Index next = index_;
    for (const OutboundEvent* ev : outbound_history(project_id.value)) {
        if (!ev->decision.is_granted) continue;
        if (approval != nullptr && !(ev->approval_ref == *approval)) continue;
        const OutboundDecision* latest = index_.decision(project_id.value, ev->approval_ref);
        if (latest != nullptr && latest->is_granted) {
            next.outbound.push_back(OutboundEvent{
                project_id,
                ev->approval_ref,
                rfc3339_utc_now(),
                OutboundDecision::revoked(),
            });
        }
    }
    if (next.outbound.size() != index_.outbound.size()) {
        commit(std::move(next));
    }
}

std::pair<OutboundTerms, uint64_t> StudioLedger::outbound_gate_checked(const JobRequest& req) const {
    ensure_op(!poisoned_, "REOPEN_REQUIRED");
    return index_.outbound_gate(req);
}

JobRecord StudioLedger::send_media(
    OutboundOrigin origin,
    const Scope& scope,
    const JobRequest& req,
    const std::vector<uint8_t>& clip,
    std::optional<Nat> quote,
    const std::function<JobReceipt(const Job&, const OutboundTerms&, const std::vector<uint8_t>&)>& send_fn) {
    require_op_ok(require_operator(origin));
    ensure_op(req.command.action == Action::MediaAnalyze, "DENIED");
    const Id& req_id = req.command.request_id;

    std::optional<std::pair<OutboundTerms, uint64_t>> gate_ok;
    std::string gate_err;
    try {
        gate_ok = outbound_gate_checked(req);
    } catch (const StudioOpError& e) {
        gate_err = e.code;
    }

    std::optional<Asset> input_copy;
    if (!req.inputs.empty()) {
        if (const Asset* a = index_.asset(scope.project_id, req.inputs[0])) {
            input_copy = *a;
        }
    }

    JobDispatch dispatch = submit(scope, req, [&](const Job&) {
        ensure_op(gate_ok.has_value(), gate_err.empty() ? "DENIED" : gate_err);
        const auto& [terms, used] = *gate_ok;
        check_outbound_terms(scope, req, terms, input_copy ? &(*input_copy) : nullptr);
        ensure_op(terms.delivery.kind == Delivery::Kind::Clip, "DENIED");
        ensure_op(
            !clip.empty() && kaiwu::base::sha256_hex(clip) == terms.delivery.clip_hash.value,
            "DENIED");
        require_op_ok(terms.check_budget(used, quote));
    });

    if (!dispatch.is_send_once) {
        return dispatch.existing_record;
    }

    ensure_op(gate_ok.has_value(), gate_err.empty() ? "DENIED" : gate_err);
    try {
        acknowledge(scope, req_id, send_fn(dispatch.sent_job, gate_ok->first, clip));
    } catch (const StudioOpError& err) {
        interrupt(scope, req_id, Id{err.code == "ACCOUNT_EXPIRED" ? "ACCOUNT_EXPIRED" : "UNCONFIRMED"});
        throw_op("RECONCILE");
    } catch (...) {
        interrupt(scope, req_id, Id{"UNCONFIRMED"});
        throw_op("RECONCILE");
    }
    return inspect(scope, req_id);
}

std::pair<Id, Json> studio_job(
    const std::filesystem::path& root,
    const Scope& scope,
    const Command& cmd,
    bool inspect) {
    std::vector<uint8_t> bytes;
    try {
        bytes = AssetStore::published(root);
    } catch (const StudioOpError&) {
        throw_op("LEDGER_UNAVAILABLE");
    }

    LedgerSnapshot snap = parse_snapshot_bytes(bytes, "CORRUPT_INDEX");
    const StudioLedger::Index& index = snap.index;
    ensure_op(
        canonical_digest_hex(to_json_index(index)) == snap.checksum.value,
        "CORRUPT_INDEX");

    const JobRequest* req = index.reviewed(scope, cmd);
    Id job_id{canonical_digest_hex(Json::array({to_json(cmd.project_id), to_json(cmd.request_id)}))};

    if (auto i = index.find(scope.project_id, cmd.request_id)) {
        const JobRecord& r = index.records[*i];
        ensure_op(r.request == *req && r.job.id == job_id, "ID_REUSE");
        Json usage_j = Json(nullptr);
        if (r.usage.has_value()) {
            JobUsage u = *r.usage;
            u.reference = Id{canonical_digest_hex(Json::array({to_json(job_id), to_json(u.reference)}))};
            usage_j = to_json(u);
        }
        return {
            job_id,
            Json::object({
                {"jobId", to_json(job_id)},
                {"state", to_json(r.job.state)},
                {"usage", std::move(usage_j)},
                {"outputHashes", op_to_json_array(r.job.output_hashes)},
            }),
        };
    }

    if (!inspect) {
        index.check_pending(*req, index.input_hash(*req));
        auto [terms, used] = index.outbound_gate(*req);
        require_op_ok(terms.check_reservation(used));
    }
    return {
        job_id,
        Json::object({
            {"jobId", to_json(job_id)},
            {"state", Json("DRAFT")},
            {"usage", Json(nullptr)},
            {"outputHashes", Json::array()},
        }),
    };
}

} // namespace kaiwu::cli::ops
