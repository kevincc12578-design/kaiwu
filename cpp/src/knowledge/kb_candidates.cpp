#include "knowledge/knowledge.hpp"
#include "knowledge/time_util.hpp"

#include "base/fs_util.hpp"
#include "contracts/hash.hpp"

#include <algorithm>
#include <filesystem>

namespace kaiwu::knowledge::candidates {

namespace {

using kaiwu::base::Json;

v37::Hash digest_val(const Json& v) {
    std::string h = kaiwu::contracts::hash_canonical_value(v);
    if (h.rfind("sha256:", 0) == 0) h.erase(0, 7);
    return v37::Hash{std::move(h)};
}

v37::Hash manifest_of(const v37::KnowledgePin& p) {
    return digest_val(Json::array({
        Json("kaiwu.inputs.v1"),
        v37::to_json(p.input_root),
        v37::to_json(p.kb_root),
        v37::to_json(p.rule_set_hash),
        v37::to_json(p.engine_hash),
        v37::to_json(p.validator_hash),
        v37::to_json(p.font_set_hash),
        v37::to_json(p.compiler_hash),
        v37::to_json(p.asset_root),
    }));
}

v37::Result<const ledger::Record*> authorize(const Access& a, const v37::Id& event, Right right) {
    if (!a.scope || !a.actor || !a.now || !a.rows) {
        return v37::Result<const ledger::Record*>::err("DENIED");
    }
    if (auto r = v37::validate(*a.actor, *a.scope); !r.is_ok()) {
        return v37::Result<const ledger::Record*>::err(r.error());
    }
    if (auto r = v37::validate(a.epoch, *a.scope); !r.is_ok()) {
        return v37::Result<const ledger::Record*>::err(r.error());
    }
    if (auto r = v37::validate(*a.now, *a.scope); !r.is_ok()) {
        return v37::Result<const ledger::Record*>::err(r.error());
    }
    size_t n = std::min(a.row_count(), a.rows->size());
    const ledger::Record* row = nullptr;
    for (size_t i = 0; i < n; ++i) {
        if ((*a.rows)[i].incident.event_id == event.value) {
            row = &(*a.rows)[i];
            break;
        }
    }
    if (!row) return v37::Result<const ledger::Record*>::err("DENIED");
    for (size_t i = 0; i < n; ++i) {
        const auto& r = (*a.rows)[i];
        if (r.incident.issue_id == row->incident.issue_id) {
            if (r.incident.scope != a.scope->project_id ||
                !a.permit ||
                !a.permit(right, r) ||
                !a.scope->authorize ||
                !a.scope->authorize(v37::Purpose::Evidence, r.incident.evidence_ref)) {
                return v37::Result<const ledger::Record*>::err("DENIED");
            }
        }
    }
    return v37::Result<const ledger::Record*>::ok(row);
}

struct Draft {
    v37::KnowledgeClaim claim;
    v37::KnowledgePin fork;
    Rule rule;
    std::array<Probe, 3> probes;
    std::vector<uint8_t> bytes;
};

v37::Result<Draft> derive(const Access& a, const Request& r) {
    Right right = Right::trial(r.mode);
    auto row_r = authorize(a, r.event_id, right);
    if (!row_r.is_ok()) return v37::Result<Draft>::err(row_r.error());
    const auto& row = *row_r.value();

    if (!a.snapshot.project || !a.snapshot.pin || !a.snapshot.claims) {
        return v37::Result<Draft>::err("RECHECK_REQUIRED");
    }
    const auto& project = *a.snapshot.project;
    const auto& pin = *a.snapshot.pin;
    const auto& claims = *a.snapshot.claims;
    if (auto v = v37::validate(pin, *a.scope); !v.is_ok()) {
        return v37::Result<Draft>::err(v.error());
    }
    Json::Array claims_json;
    claims_json.reserve(claims.size());
    for (const auto& c : claims) claims_json.push_back(v37::to_json(c));
    if (pin.epoch != a.epoch ||
        digest_val(v37::to_json(pin)) != project.pin_hash ||
        pin.input_root != project.identity.input_root ||
        digest_val(Json(claims_json)) != pin.kb_root ||
        manifest_of(pin) != pin.manifest_hash) {
        return v37::Result<Draft>::err("RECHECK_REQUIRED");
    }

    size_t n = std::min(a.row_count(), a.rows->size());
    std::vector<ledger::Record> rows_slice(a.rows->begin(), a.rows->begin() + static_cast<std::ptrdiff_t>(n));
    auto ext = repro::extract(
        *a.scope,
        project,
        rows_slice,
        r.event_id.value,
        [&](const ledger::Record& rec) { return a.permit(right, rec); });
    if (!ext.is_ok()) {
        const char* code = "NEED_EVIDENCE";
        if (ext.error() == repro::Error::Denied) code = "DENIED";
        else if (ext.error() == repro::Error::Stale) code = "STALE_BASE";
        else if (ext.error() == repro::Error::Invalid) code = "CORRUPT_INDEX";
        return v37::Result<Draft>::err(code);
    }
    auto bytes = std::move(ext.value());
    std::string_view sv(reinterpret_cast<const char*>(bytes.data()), bytes.size());
    auto ex_r = shadow_examples(sv);
    if (!ex_r.is_ok()) return v37::Result<Draft>::err(ex_r.error());
    auto [rule, probes] = std::move(ex_r.value());

    v37::Id source{kaiwu::contracts::sha256_hex(bytes)};
    v37::Id claim_id{digest_val(Json::array({
        Json("kaiwu.candidate.v1"),
        Json(a.scope->project_id),
        v37::to_json(r.event_id),
    })).value};

    v37::KnowledgeClaim claim;
    claim.id = claim_id;
    claim.version = v37::Nat{1};
    claim.domain = v37::Id{row.incident.domain};
    claim.owner = *a.actor;
    claim.scope = project.identity.project_id;
    claim.audience = {project.identity.project_id};
    claim.valid_from = *a.now;
    claim.kind = v37::ClaimKind::Conditional;
    claim.when = digest_val(Json(rule.when));
    claim.assertion = digest_val(Json(rule.assertion));
    claim.exceptions = {digest_val(Json(rule.exception))};
    claim.source_refs = {source};
    claim.positive_refs = {v37::Id{digest_val(to_json(probes[0])).value}};
    claim.negative_refs = {v37::Id{digest_val(to_json(probes[1])).value}};
    claim.status = v37::ClaimStatus::Candidate;

    v37::Id object{row.incident.object_ref};
    std::vector<v37::KnowledgeClaim> catalog = claims;
    catalog.push_back(claim);
    Json::Array cat_json;
    cat_json.reserve(catalog.size());
    for (const auto& c : catalog) cat_json.push_back(v37::to_json(c));

    v37::KnowledgePin fork = pin;
    fork.parent_pin = project.pin_hash;
    fork.kb_root = digest_val(Json(std::move(cat_json)));
    fork.uses.push_back(v37::KnowledgeUse{claim.id, claim.version, object, r.mode});
    if (r.mode == v37::UseMode::Premise) {
        fork.rule_set_hash = digest_val(Json::array({
            Json("kaiwu.shadow.v1"),
            v37::to_json(pin.rule_set_hash),
            v37::to_json(claim),
            v37::to_json(r.mode),
        }));
    }
    fork.manifest_hash = manifest_of(fork);
    return v37::Result<Draft>::ok(Draft{
        std::move(claim),
        std::move(fork),
        std::move(rule),
        probes,
        std::move(bytes),
    });
}

v37::Result<Observation> shadow_run_one(
    const v37::Id& object,
    const v37::KnowledgeClaim& rule,
    const Probe& probe,
    const v37::KnowledgePin& pin,
    const std::vector<v37::KnowledgeClaim>& claims) {
    std::optional<v37::UseMode> mode;
    for (const auto& edge : pin.uses) {
        if (edge.object_id != object) continue;
        const v37::KnowledgeClaim* c = nullptr;
        for (const auto& item : claims) {
            if (item.id == edge.claim_id && item.version == edge.version) {
                c = &item;
                break;
            }
        }
        if (!c) return v37::Result<Observation>::err("NEED_EVIDENCE");
        if (c->status != v37::ClaimStatus::Published && *c != rule) {
            return v37::Result<Observation>::err("RECHECK_REQUIRED");
        }
        if (c->assertion != rule.assertion) continue;
        if (c->when != rule.when || c->exceptions != rule.exceptions || c->kind != rule.kind) {
            return v37::Result<Observation>::err("NEED_EVIDENCE");
        }
        if (mode != v37::UseMode::Premise) {
            mode = edge.mode;
        }
    }
    if (!mode.has_value()) {
        return v37::Result<Observation>::ok(Observation::Unbound);
    }
    bool valid = false;
    if (probe.kind == Probe::Kind::Text) {
        if (!probe.visible) return v37::Result<Observation>::ok(Observation::Exempt);
        valid = probe.anchor_px[0] >= 0 && probe.anchor_px[0] < probe.board_px[0] &&
                probe.anchor_px[1] >= 0 && probe.anchor_px[1] < probe.board_px[1];
    } else {
        if (!probe.designated) return v37::Result<Observation>::ok(Observation::Exempt);
        uint64_t diff = (probe.marker_us >= probe.accent_us)
            ? static_cast<uint64_t>(probe.marker_us - probe.accent_us)
            : static_cast<uint64_t>(probe.accent_us - probe.marker_us);
        valid = diff <= 80'000ULL;
    }
    if (*mode == v37::UseMode::Hint) return v37::Result<Observation>::ok(Observation::Hint);
    return v37::Result<Observation>::ok(valid ? Observation::Pass : Observation::Fail);
}

// --- store.rs Entry ---
struct StoreEntry {
    v37::Id actor;
    v37::Time at;
    v37::Command command;
    v37::Id event_id;
    v37::Nat epoch;
    Receipt receipt;
    std::optional<Card> card;
};

Json entry_to_json(const StoreEntry& e) {
    Json::Object obj;
    obj.emplace("actor", v37::to_json(e.actor));
    obj.emplace("at", v37::to_json(e.at));
    obj.emplace("command", v37::to_json(e.command));
    obj.emplace("eventId", v37::to_json(e.event_id));
    obj.emplace("epoch", v37::to_json(e.epoch));
    obj.emplace("receipt", to_json(e.receipt));
    if (e.card.has_value()) {
        obj.emplace("card", to_json(*e.card));
    }
    return Json(std::move(obj));
}

v37::Result<StoreEntry> entry_from_json(const Json& j) {
    if (!j.is_object()) return v37::Result<StoreEntry>::err("CORRUPT_INDEX");
    const auto& obj = j.as_object();
    bool has_card = obj.contains("card");
    if (obj.size() != (has_card ? 7U : 6U)) return v37::Result<StoreEntry>::err("CORRUPT_INDEX");
    const Json* jact = obj.get("actor");
    const Json* jat = obj.get("at");
    const Json* jcmd = obj.get("command");
    const Json* jev = obj.get("eventId");
    const Json* jep = obj.get("epoch");
    const Json* jrec = obj.get("receipt");
    if (!jact || !jat || !jcmd || !jev || !jep || !jrec) {
        return v37::Result<StoreEntry>::err("CORRUPT_INDEX");
    }
    auto actor = v37::from_wire_json<v37::Id>(*jact);
    auto at = v37::from_wire_json<v37::Time>(*jat);
    auto cmd = v37::from_wire_json<v37::Command>(*jcmd);
    auto ev = v37::from_wire_json<v37::Id>(*jev);
    auto ep = v37::from_wire_json<v37::Nat>(*jep);
    auto rec = receipt_from_json(*jrec);
    if (!actor.is_ok() || !at.is_ok() || !cmd.is_ok() || !ev.is_ok() || !ep.is_ok() || !rec.is_ok()) {
        return v37::Result<StoreEntry>::err("CORRUPT_INDEX");
    }
    std::optional<Card> card;
    if (has_card) {
        const Json* jc = obj.get("card");
        if (!jc || jc->is_null()) {
            // If serde serialized null for Option<Card>, treat as absent; otherwise parse Card.
        } else {
            auto c = card_from_json(*jc);
            if (!c.is_ok()) return v37::Result<StoreEntry>::err("CORRUPT_INDEX");
            card = std::move(c.value());
        }
    }
    return v37::Result<StoreEntry>::ok(StoreEntry{
        std::move(actor.value()),
        std::move(at.value()),
        std::move(cmd.value()),
        std::move(ev.value()),
        ep.value(),
        std::move(rec.value()),
        std::move(card),
    });
}

v37::Result<std::vector<StoreEntry>> store_load(
    const std::filesystem::path& root,
    const v37::Scope& scope,
    const Head* head) {
    if (!head) return v37::Result<std::vector<StoreEntry>>::ok({});
    if (auto r = v37::validate(head->sha256, scope); !r.is_ok()) {
        return v37::Result<std::vector<StoreEntry>>::err(r.error());
    }
    if (auto r = v37::validate(head->sequence, scope); !r.is_ok()) {
        return v37::Result<std::vector<StoreEntry>>::err(r.error());
    }
    std::filesystem::path path = root / head->sha256.value;
    std::error_code ec;
    auto st = std::filesystem::symlink_status(path, ec);
    if (ec || !std::filesystem::is_regular_file(st)) {
        return v37::Result<std::vector<StoreEntry>>::err("CORRUPT_INDEX");
    }
    auto bytes = kaiwu::base::read_file_text(path);
    if (!bytes.has_value()) {
        return v37::Result<std::vector<StoreEntry>>::err("STORE_IO");
    }
    if (kaiwu::contracts::sha256_hex(*bytes) != head->sha256.value) {
        return v37::Result<std::vector<StoreEntry>>::err("CORRUPT_INDEX");
    }
    auto parsed = kaiwu::base::try_parse_json(*bytes);
    if (!parsed.has_value() || !parsed->is_array()) {
        return v37::Result<std::vector<StoreEntry>>::err("CORRUPT_INDEX");
    }
    std::vector<StoreEntry> rows;
    rows.reserve(parsed->size());
    for (const auto& item : parsed->as_array()) {
        auto ent = entry_from_json(item);
        if (!ent.is_ok()) return v37::Result<std::vector<StoreEntry>>::err("CORRUPT_INDEX");
        rows.push_back(std::move(ent.value()));
    }
    if (rows.empty() || static_cast<uint64_t>(rows.size()) != head->sequence.value) {
        return v37::Result<std::vector<StoreEntry>>::err("CORRUPT_INDEX");
    }
    for (const auto& r : rows) {
        if (r.command.project_id.value != scope.project_id) {
            return v37::Result<std::vector<StoreEntry>>::err("DENIED");
        }
    }
    return v37::Result<std::vector<StoreEntry>>::ok(std::move(rows));
}

v37::Result<Head> store_persist(
    const std::filesystem::path& root,
    const v37::Scope& scope,
    const std::vector<StoreEntry>& rows) {
    Json::Array arr;
    arr.reserve(rows.size());
    for (const auto& r : rows) arr.push_back(entry_to_json(r));
    std::string bytes = kaiwu::base::dump_json(Json(std::move(arr)));
    Head head{
        v37::Nat{static_cast<uint64_t>(rows.size())},
        v37::Hash{kaiwu::contracts::sha256_hex(bytes)},
    };
    if (auto r = v37::validate(head.sequence, scope); !r.is_ok()) {
        return v37::Result<Head>::err(r.error());
    }
    bool existed = false;
    std::string err;
    bool ok = kaiwu::base::publish_file_exclusive(root / head.sha256.value, bytes, &existed, &err);
    if (!ok && !existed) {
        return v37::Result<Head>::err("STORE_IO");
    }
    if (auto chk = store_load(root, scope, &head); !chk.is_ok()) {
        return v37::Result<Head>::err(chk.error());
    }
    return v37::Result<Head>::ok(std::move(head));
}

} // namespace

v37::Result<void> Change::validate(const v37::Scope& scope) const {
    if (auto r = v37::validate(sequence, scope); !r.is_ok()) return r;
    if (auto r = v37::validate(epoch, scope); !r.is_ok()) return r;
    if (operation.kind == Operation::Kind::Trial) {
        return v37::validate(operation.trial.event_id, scope);
    }
    return v37::validate(operation.withdraw_event, scope);
}

std::string_view to_string(Case c) {
    switch (c) {
        case Case::Positive: return "POSITIVE";
        case Case::Negative: return "NEGATIVE";
        case Case::Exception: return "EXCEPTION";
    }
    return "POSITIVE";
}

std::string_view to_string(Observation o) {
    switch (o) {
        case Observation::Unbound: return "UNBOUND";
        case Observation::Exempt: return "EXEMPT";
        case Observation::Hint: return "HINT";
        case Observation::Pass: return "PASS";
        case Observation::Fail: return "FAIL";
    }
    return "UNBOUND";
}

Json to_json(Case c) { return Json(to_string(c)); }
Json to_json(Observation o) { return Json(to_string(o)); }

Json to_json(const Request& r) {
    return Json::object({
        {"eventId", v37::to_json(r.event_id)},
        {"mode", v37::to_json(r.mode)},
    });
}

Json to_json(const Operation& o) {
    if (o.kind == Operation::Kind::Trial) {
        return Json::object({{"TRIAL", to_json(o.trial)}});
    }
    return Json::object({{"WITHDRAW", v37::to_json(o.withdraw_event)}});
}

Json to_json(const Change& c) {
    return Json::object({
        {"sequence", v37::to_json(c.sequence)},
        {"epoch", v37::to_json(c.epoch)},
        {"operation", to_json(c.operation)},
    });
}

Json to_json(const Rule& r) {
    return Json::object({
        {"when", Json(r.when)},
        {"assertion", Json(r.assertion)},
        {"exception", Json(r.exception)},
    });
}

Json to_json(const Probe& p) {
    if (p.kind == Probe::Kind::Text) {
        return Json::object({
            {"TEXT", Json::object({
                {"boardPx", Json::array({Json(p.board_px[0]), Json(p.board_px[1])})},
                {"anchorPx", Json::array({Json(p.anchor_px[0]), Json(p.anchor_px[1])})},
                {"visible", Json(p.visible)},
            })},
        });
    }
    return Json::object({
        {"ACCENT", Json::object({
            {"markerUs", Json(p.marker_us)},
            {"accentUs", Json(p.accent_us)},
            {"designated", Json(p.designated)},
        })},
    });
}

Json to_json(const Delta& d) {
    return Json::object({
        {"case", to_json(d.case_kind)},
        {"probe", to_json(d.probe)},
        {"before", to_json(d.before)},
        {"after", to_json(d.after)},
        {"changed", Json(d.changed)},
    });
}

Json to_json(const Card& c) {
    return Json::object({
        {"claim", v37::to_json(c.claim)},
        {"rule", to_json(c.rule)},
        {"sample", Json(c.sample)},
        {"shadowPin", v37::to_json(c.shadow_pin)},
        {"shadowHash", v37::to_json(c.shadow_hash)},
        {"differences", Json::array({
            to_json(c.differences[0]),
            to_json(c.differences[1]),
            to_json(c.differences[2]),
        })},
    });
}

Json to_json(const Head& h) {
    return Json::object({
        {"sequence", v37::to_json(h.sequence)},
        {"sha256", v37::to_json(h.sha256)},
    });
}

Json to_json(const Receipt& r) {
    return Json::object({
        {"sequence", v37::to_json(r.sequence)},
        {"claimId", v37::to_json(r.claim_id)},
        {"withdrawn", Json(r.withdrawn)},
    });
}

Json to_json(const View& v) {
    return Json::object({
        {"card", to_json(v.card)},
        {"withdrawn", Json(v.withdrawn)},
    });
}

v37::Result<Request> request_from_json(const Json& j) {
    if (!j.is_object() || j.as_object().size() != 2) {
        return v37::Result<Request>::err("INVALID_WIRE");
    }
    const auto& obj = j.as_object();
    const Json* je = obj.get("eventId");
    const Json* jm = obj.get("mode");
    if (!je || !jm || !jm->is_string()) return v37::Result<Request>::err("INVALID_WIRE");
    auto id = v37::from_wire_json<v37::Id>(*je);
    if (!id.is_ok()) return v37::Result<Request>::err("INVALID_WIRE");
    v37::UseMode mode;
    if (jm->as_string() == "HINT") mode = v37::UseMode::Hint;
    else if (jm->as_string() == "PREMISE") mode = v37::UseMode::Premise;
    else return v37::Result<Request>::err("INVALID_WIRE");
    return v37::Result<Request>::ok(Request{std::move(id.value()), mode});
}

v37::Result<Operation> operation_from_json(const Json& j) {
    if (!j.is_object() || j.as_object().size() != 1) {
        return v37::Result<Operation>::err("INVALID_WIRE");
    }
    const auto& [k, v] = *j.as_object().begin();
    if (k == "TRIAL") {
        auto r = request_from_json(v);
        if (!r.is_ok()) return v37::Result<Operation>::err(r.error());
        return v37::Result<Operation>::ok(Operation::make_trial(std::move(r.value())));
    }
    if (k == "WITHDRAW") {
        auto id = v37::from_wire_json<v37::Id>(v);
        if (!id.is_ok()) return v37::Result<Operation>::err("INVALID_WIRE");
        return v37::Result<Operation>::ok(Operation::make_withdraw(std::move(id.value())));
    }
    return v37::Result<Operation>::err("INVALID_WIRE");
}

v37::Result<Change> change_from_json(const Json& j) {
    if (!j.is_object() || j.as_object().size() != 3) {
        return v37::Result<Change>::err("INVALID_WIRE");
    }
    const auto& obj = j.as_object();
    const Json* js = obj.get("sequence");
    const Json* je = obj.get("epoch");
    const Json* jo = obj.get("operation");
    if (!js || !je || !jo) return v37::Result<Change>::err("INVALID_WIRE");
    auto seq = v37::from_wire_json<v37::Nat>(*js);
    auto ep = v37::from_wire_json<v37::Nat>(*je);
    auto op = operation_from_json(*jo);
    if (!seq.is_ok() || !ep.is_ok() || !op.is_ok()) {
        return v37::Result<Change>::err("INVALID_WIRE");
    }
    return v37::Result<Change>::ok(Change{seq.value(), ep.value(), std::move(op.value())});
}

v37::Result<Rule> rule_from_json(const Json& j) {
    if (!j.is_object() || j.as_object().size() != 3) {
        return v37::Result<Rule>::err("INVALID_WIRE");
    }
    const auto& obj = j.as_object();
    const Json* jw = obj.get("when");
    const Json* ja = obj.get("assertion");
    const Json* je = obj.get("exception");
    if (!jw || !ja || !je) return v37::Result<Rule>::err("INVALID_WIRE");
    auto w = jw->try_string();
    auto a = ja->try_string();
    auto e = je->try_string();
    if (!w || !a || !e) return v37::Result<Rule>::err("INVALID_WIRE");
    return v37::Result<Rule>::ok(Rule{std::string(*w), std::string(*a), std::string(*e)});
}

v37::Result<Probe> probe_from_json(const Json& j) {
    if (!j.is_object() || j.as_object().size() != 1) {
        return v37::Result<Probe>::err("INVALID_WIRE");
    }
    const auto& [k, v] = *j.as_object().begin();
    if (!v.is_object() || v.as_object().size() != 3) {
        return v37::Result<Probe>::err("INVALID_WIRE");
    }
    const auto& obj = v.as_object();
    if (k == "TEXT") {
        const Json* jb = obj.get("boardPx");
        const Json* ja = obj.get("anchorPx");
        const Json* jv = obj.get("visible");
        if (!jb || !ja || !jv || !jb->is_array() || jb->size() != 2 ||
            !ja->is_array() || ja->size() != 2) {
            return v37::Result<Probe>::err("INVALID_WIRE");
        }
        auto b0 = (*jb)[0].try_int64();
        auto b1 = (*jb)[1].try_int64();
        auto a0 = (*ja)[0].try_int64();
        auto a1 = (*ja)[1].try_int64();
        auto vis = jv->try_bool();
        if (!b0 || !b1 || !a0 || !a1 || !vis) return v37::Result<Probe>::err("INVALID_WIRE");
        return v37::Result<Probe>::ok(Probe::make_text({*b0, *b1}, {*a0, *a1}, *vis));
    }
    if (k == "ACCENT") {
        const Json* jm = obj.get("markerUs");
        const Json* ja = obj.get("accentUs");
        const Json* jd = obj.get("designated");
        if (!jm || !ja || !jd) return v37::Result<Probe>::err("INVALID_WIRE");
        auto m = jm->try_int64();
        auto a = ja->try_int64();
        auto d = jd->try_bool();
        if (!m || !a || !d) return v37::Result<Probe>::err("INVALID_WIRE");
        return v37::Result<Probe>::ok(Probe::make_accent(*m, *a, *d));
    }
    return v37::Result<Probe>::err("INVALID_WIRE");
}

v37::Result<Delta> delta_from_json(const Json& j) {
    if (!j.is_object() || j.as_object().size() != 5) {
        return v37::Result<Delta>::err("INVALID_WIRE");
    }
    const auto& obj = j.as_object();
    const Json* jc = obj.get("case");
    const Json* jp = obj.get("probe");
    const Json* jb = obj.get("before");
    const Json* ja = obj.get("after");
    const Json* jch = obj.get("changed");
    if (!jc || !jp || !jb || !ja || !jch) return v37::Result<Delta>::err("INVALID_WIRE");
    auto cs = jc->try_string();
    auto bs = jb->try_string();
    auto as = ja->try_string();
    auto ch = jch->try_bool();
    auto pr = probe_from_json(*jp);
    if (!cs || !bs || !as || !ch || !pr.is_ok()) return v37::Result<Delta>::err("INVALID_WIRE");

    Case ck = Case::Positive;
    if (*cs == "POSITIVE") ck = Case::Positive;
    else if (*cs == "NEGATIVE") ck = Case::Negative;
    else if (*cs == "EXCEPTION") ck = Case::Exception;
    else return v37::Result<Delta>::err("INVALID_WIRE");

    auto parse_obs = [](std::string_view s) -> std::optional<Observation> {
        if (s == "UNBOUND") return Observation::Unbound;
        if (s == "EXEMPT") return Observation::Exempt;
        if (s == "HINT") return Observation::Hint;
        if (s == "PASS") return Observation::Pass;
        if (s == "FAIL") return Observation::Fail;
        return std::nullopt;
    };
    auto bo = parse_obs(*bs);
    auto ao = parse_obs(*as);
    if (!bo || !ao) return v37::Result<Delta>::err("INVALID_WIRE");
    return v37::Result<Delta>::ok(Delta{ck, pr.value(), *bo, *ao, *ch});
}

v37::Result<Card> card_from_json(const Json& j) {
    if (!j.is_object() || j.as_object().size() != 6) {
        return v37::Result<Card>::err("INVALID_WIRE");
    }
    const auto& obj = j.as_object();
    const Json* jcl = obj.get("claim");
    const Json* jr = obj.get("rule");
    const Json* js = obj.get("sample");
    const Json* jsp = obj.get("shadowPin");
    const Json* jsh = obj.get("shadowHash");
    const Json* jd = obj.get("differences");
    if (!jcl || !jr || !js || !jsp || !jsh || !jd || !jd->is_array() || jd->size() != 3) {
        return v37::Result<Card>::err("INVALID_WIRE");
    }
    auto claim = v37::from_wire_json<v37::KnowledgeClaim>(*jcl);
    auto rule = rule_from_json(*jr);
    auto sample = js->try_string();
    auto spin = v37::from_wire_json<v37::KnowledgePin>(*jsp);
    auto shash = v37::from_wire_json<v37::Hash>(*jsh);
    auto d0 = delta_from_json((*jd)[0]);
    auto d1 = delta_from_json((*jd)[1]);
    auto d2 = delta_from_json((*jd)[2]);
    if (!claim.is_ok() || !rule.is_ok() || !sample || !spin.is_ok() || !shash.is_ok() ||
        !d0.is_ok() || !d1.is_ok() || !d2.is_ok()) {
        return v37::Result<Card>::err("INVALID_WIRE");
    }
    return v37::Result<Card>::ok(Card{
        std::move(claim.value()),
        std::move(rule.value()),
        std::string(*sample),
        std::move(spin.value()),
        std::move(shash.value()),
        {d0.value(), d1.value(), d2.value()},
    });
}

v37::Result<Head> head_from_json(const Json& j) {
    if (!j.is_object() || j.as_object().size() != 2) {
        return v37::Result<Head>::err("INVALID_WIRE");
    }
    const auto& obj = j.as_object();
    const Json* js = obj.get("sequence");
    const Json* jh = obj.get("sha256");
    if (!js || !jh) return v37::Result<Head>::err("INVALID_WIRE");
    auto seq = v37::from_wire_json<v37::Nat>(*js);
    auto h = v37::from_wire_json<v37::Hash>(*jh);
    if (!seq.is_ok() || !h.is_ok()) return v37::Result<Head>::err("INVALID_WIRE");
    return v37::Result<Head>::ok(Head{seq.value(), std::move(h.value())});
}

v37::Result<Receipt> receipt_from_json(const Json& j) {
    if (!j.is_object() || j.as_object().size() != 3) {
        return v37::Result<Receipt>::err("INVALID_WIRE");
    }
    const auto& obj = j.as_object();
    const Json* js = obj.get("sequence");
    const Json* jc = obj.get("claimId");
    const Json* jw = obj.get("withdrawn");
    if (!js || !jc || !jw) return v37::Result<Receipt>::err("INVALID_WIRE");
    auto seq = v37::from_wire_json<v37::Nat>(*js);
    auto cid = v37::from_wire_json<v37::Id>(*jc);
    auto w = jw->try_bool();
    if (!seq.is_ok() || !cid.is_ok() || !w) return v37::Result<Receipt>::err("INVALID_WIRE");
    return v37::Result<Receipt>::ok(Receipt{seq.value(), std::move(cid.value()), *w});
}

v37::Result<std::pair<Rule, std::array<Probe, 3>>> shadow_examples(std::string_view bytes) {
    auto rep = repro::replay(bytes);
    if (!rep.is_ok()) {
        return v37::Result<std::pair<Rule, std::array<Probe, 3>>>::err("NEED_EVIDENCE");
    }
    auto parsed = kaiwu::base::try_parse_json(bytes);
    if (!parsed.has_value()) {
        return v37::Result<std::pair<Rule, std::array<Probe, 3>>>::err("INVALID_WIRE");
    }
    const auto& sample = *parsed;
    std::string_view assertion = repro::failure_assertion(rep.value());
    if (assertion == repro::ANCHOR) {
        const Json* jbp = sample.get("boardPx");
        const Json* jap = sample.get("anchorPx");
        if (!jbp || !jap || !jbp->is_array() || jbp->size() != 2 ||
            !jap->is_array() || jap->size() != 2) {
            return v37::Result<std::pair<Rule, std::array<Probe, 3>>>::err("NEED_EVIDENCE");
        }
        auto bx = (*jbp)[0].try_int64();
        auto by = (*jbp)[1].try_int64();
        auto ax = (*jap)[0].try_int64();
        auto ay = (*jap)[1].try_int64();
        if (!bx || !by || !ax || !ay) {
            return v37::Result<std::pair<Rule, std::array<Probe, 3>>>::err("NEED_EVIDENCE");
        }
        std::array<int64_t, 2> board_px{*bx, *by};
        std::array<int64_t, 2> outside{*ax, *ay};
        std::array<int64_t, 2> inside{
            std::clamp<int64_t>(outside[0], 0, board_px[0] - 1),
            std::clamp<int64_t>(outside[1], 0, board_px[1] - 1),
        };
        Rule rule{
            "top-level text on pixel board / v1",
            "TEXT_ANCHOR_ON_BOARD: 0 <= x < width and 0 <= y < height",
            "invisible text",
        };
        std::array<Probe, 3> probes{
            Probe::make_text(board_px, inside, true),
            Probe::make_text(board_px, outside, true),
            Probe::make_text(board_px, outside, false),
        };
        return v37::Result<std::pair<Rule, std::array<Probe, 3>>>::ok(
            {std::move(rule), probes});
    }
    if (assertion == repro::ACCENT) {
        const Json* jt = sample.get("timing");
        if (!jt || !jt->is_object()) {
            return v37::Result<std::pair<Rule, std::array<Probe, 3>>>::err("NEED_EVIDENCE");
        }
        const Json* jm = jt->get("markerUs");
        const Json* ja = jt->get("accentUs");
        if (!jm || !ja) {
            return v37::Result<std::pair<Rule, std::array<Probe, 3>>>::err("NEED_EVIDENCE");
        }
        auto m = jm->try_int64();
        auto late_or_early = ja->try_int64();
        if (!m || !late_or_early) {
            return v37::Result<std::pair<Rule, std::array<Probe, 3>>>::err("NEED_EVIDENCE");
        }
        int64_t diff = *late_or_early - *m;
        int64_t signum = (diff > 0) ? 1 : (diff < 0 ? -1 : 0);
        int64_t limit = *m + signum * 80'000;
        Rule rule{
            "date text visual step pulse / v1",
            "DATE_ACCENT_SYNC: abs(accentUs - markerUs) <= 80000",
            "marker not designated for date",
        };
        std::array<Probe, 3> probes{
            Probe::make_accent(*m, limit, true),
            Probe::make_accent(*m, *late_or_early, true),
            Probe::make_accent(*m, *late_or_early, false),
        };
        return v37::Result<std::pair<Rule, std::array<Probe, 3>>>::ok(
            {std::move(rule), probes});
    }
    return v37::Result<std::pair<Rule, std::array<Probe, 3>>>::err("NEED_EVIDENCE");
}

v37::Result<std::array<Delta, 3>> shadow_compare(
    const v37::Id& object,
    const v37::KnowledgeClaim& claim,
    const std::array<Probe, 3>& probes,
    const v37::KnowledgePin& base_pin,
    const std::vector<v37::KnowledgeClaim>& base_claims,
    const v37::KnowledgePin& fork_pin,
    const std::vector<v37::KnowledgeClaim>& fork_claims) {
    const Case cases[3] = {Case::Positive, Case::Negative, Case::Exception};
    std::array<Delta, 3> out;
    for (size_t i = 0; i < 3; ++i) {
        auto b = shadow_run_one(object, claim, probes[i], base_pin, base_claims);
        if (!b.is_ok()) return v37::Result<std::array<Delta, 3>>::err(b.error());
        auto a = shadow_run_one(object, claim, probes[i], fork_pin, fork_claims);
        if (!a.is_ok()) return v37::Result<std::array<Delta, 3>>::err(a.error());
        out[i] = Delta{
            cases[i],
            probes[i],
            b.value(),
            a.value(),
            b.value() != a.value(),
        };
    }
    return v37::Result<std::array<Delta, 3>>::ok(std::move(out));
}

v37::Result<GrantKeys> preview(const Access& a, const Request& r) {
    auto d = derive(a, r);
    if (!d.is_ok()) return v37::Result<GrantKeys>::err(d.error());
    const auto& draft = d.value();
    if (draft.fork.uses.empty()) return v37::Result<GrantKeys>::err("NEED_EVIDENCE");
    const auto& edge = draft.fork.uses.back();
    const std::string& project = a.scope->project_id;
    GrantKeys keys;
    keys.claim = kaiwu::contracts::hash_canonical_value(
        Json::array({Json(project), v37::to_json(draft.claim)}));
    keys.edge = kaiwu::contracts::hash_canonical_value(
        Json::array({Json(project), v37::to_json(edge)}));
    keys.pin = kaiwu::contracts::hash_canonical_value(
        Json::array({Json(project), v37::to_json(draft.fork)}));
    keys.origin = draft.claim.source_refs[0];
    keys.evidence = {draft.claim.positive_refs[0], draft.claim.negative_refs[0]};
    return v37::Result<GrantKeys>::ok(std::move(keys));
}

v37::Result<Card> trial(const Access& a, const Request& r) {
    auto d = derive(a, r);
    if (!d.is_ok()) return v37::Result<Card>::err(d.error());
    auto draft = std::move(d.value());
    if (draft.fork.uses.empty()) return v37::Result<Card>::err("NEED_EVIDENCE");
    const auto& object = draft.fork.uses.back().object_id;

    std::vector<v37::KnowledgeClaim> catalog = *a.snapshot.claims;
    catalog.push_back(draft.claim);
    std::set<v37::Id> claim_keys;
    for (const auto& c : catalog) {
        if (auto v = v37::validate(c, *a.scope); !v.is_ok()) {
            return v37::Result<Card>::err(v.error());
        }
        if (!claim_keys.insert(c.id).second) {
            return v37::Result<Card>::err("DUPLICATE_ID");
        }
    }
    if (auto v = v37::validate(draft.fork, *a.scope); !v.is_ok()) {
        return v37::Result<Card>::err(v.error());
    }
    auto diffs = shadow_compare(
        object,
        draft.claim,
        draft.probes,
        *a.snapshot.pin,
        *a.snapshot.claims,
        draft.fork,
        catalog);
    if (!diffs.is_ok()) return v37::Result<Card>::err(diffs.error());

    std::string sample_str(reinterpret_cast<const char*>(draft.bytes.data()), draft.bytes.size());
    v37::Hash shash = digest_val(v37::to_json(draft.fork));
    return v37::Result<Card>::ok(Card{
        std::move(draft.claim),
        std::move(draft.rule),
        std::move(sample_str),
        std::move(draft.fork),
        std::move(shash),
        std::move(diffs.value()),
    });
}

v37::Result<View> read(
    const std::filesystem::path& root,
    const Head& head,
    const Access& a,
    const v37::Id& claim_id) {
    if (!a.scope) return v37::Result<View>::err("DENIED");
    auto rows_r = store_load(root, *a.scope, &head);
    if (!rows_r.is_ok()) return v37::Result<View>::err(rows_r.error());
    auto& rows = rows_r.value();

    bool withdrawn = false;
    StoreEntry* found = nullptr;
    for (auto& r : rows) {
        if (r.receipt.claim_id == claim_id) {
            if (r.receipt.withdrawn) withdrawn = true;
            if (!found) found = &r;
        }
    }
    if (!found) return v37::Result<View>::err("DENIED");
    if (auto auth = authorize(a, found->event_id, Right::read()); !auth.is_ok()) {
        return v37::Result<View>::err(auth.error());
    }
    if (!found->card.has_value()) {
        return v37::Result<View>::err("CORRUPT_INDEX");
    }
    Card card = std::move(*found->card);
    if (auto v = v37::validate(card.claim, *a.scope); !v.is_ok()) {
        return v37::Result<View>::err(v.error());
    }
    v37::Scope hist_scope = *a.scope;
    hist_scope.revision = found->command.base_rev.value;
    if (auto v = v37::validate(card.shadow_pin, hist_scope); !v.is_ok()) {
        return v37::Result<View>::err(v.error());
    }
    return v37::Result<View>::ok(View{std::move(card), withdrawn});
}

v37::Result<std::pair<Head, Receipt>> stage(
    const std::filesystem::path& root,
    const Head* head,
    const Access& a,
    const v37::Command& cmd,
    const Change& change) {
    if (!a.scope || !a.actor || !a.now) {
        return v37::Result<std::pair<Head, Receipt>>::err("DENIED");
    }
    if (cmd.action != v37::Action::Propose ||
        cmd.approval_ref.has_value() ||
        cmd.project_id.value != a.scope->project_id) {
        return v37::Result<std::pair<Head, Receipt>>::err("DENIED");
    }
    if (auto v = change.validate(*a.scope); !v.is_ok()) {
        return v37::Result<std::pair<Head, Receipt>>::err(v.error());
    }
    if (cmd.payload_ref != digest_val(to_json(change))) {
        return v37::Result<std::pair<Head, Receipt>>::err("INVALID_WIRE");
    }
    const v37::Id& event = (change.operation.kind == Operation::Kind::Trial)
        ? change.operation.trial.event_id
        : change.operation.withdraw_event;
    Right right = (change.operation.kind == Operation::Kind::Trial)
        ? Right::trial(change.operation.trial.mode)
        : Right::withdraw();
    if (auto auth = authorize(a, event, right); !auth.is_ok()) {
        return v37::Result<std::pair<Head, Receipt>>::err(auth.error());
    }
    auto rows_r = store_load(root, *a.scope, head);
    if (!rows_r.is_ok()) {
        return v37::Result<std::pair<Head, Receipt>>::err(rows_r.error());
    }
    auto& rows = rows_r.value();
    for (const auto& old : rows) {
        if (old.command.request_id == cmd.request_id) {
            if (old.actor != *a.actor) {
                return v37::Result<std::pair<Head, Receipt>>::err("DENIED");
            }
            if (old.command != cmd) {
                return v37::Result<std::pair<Head, Receipt>>::err("ID_REUSE");
            }
            if (!head) {
                return v37::Result<std::pair<Head, Receipt>>::err("CORRUPT_INDEX");
            }
            return v37::Result<std::pair<Head, Receipt>>::ok({*head, old.receipt});
        }
    }
    if (auto v = v37::validate(cmd, *a.scope); !v.is_ok()) {
        return v37::Result<std::pair<Head, Receipt>>::err(v.error());
    }
    if (change.sequence.value != static_cast<uint64_t>(rows.size())) {
        return v37::Result<std::pair<Head, Receipt>>::err("STALE_BASE");
    }
    if (change.epoch != a.epoch) {
        return v37::Result<std::pair<Head, Receipt>>::err("RECHECK_REQUIRED");
    }

    const StoreEntry* last = nullptr;
    for (auto it = rows.rbegin(); it != rows.rend(); ++it) {
        if (it->event_id == event) {
            last = &(*it);
            break;
        }
    }
    v37::Id claim_id;
    std::optional<Card> card;
    if (change.operation.kind == Operation::Kind::Trial) {
        if (last != nullptr) {
            return v37::Result<std::pair<Head, Receipt>>::err("ID_REUSE");
        }
        auto card_r = trial(a, change.operation.trial);
        if (!card_r.is_ok()) {
            return v37::Result<std::pair<Head, Receipt>>::err(card_r.error());
        }
        claim_id = card_r.value().claim.id;
        card = std::move(card_r.value());
    } else {
        if (!last) {
            return v37::Result<std::pair<Head, Receipt>>::err("NEED_EVIDENCE");
        }
        if (last->receipt.withdrawn) {
            return v37::Result<std::pair<Head, Receipt>>::err("STALE_BASE");
        }
        claim_id = last->receipt.claim_id;
    }

    Receipt receipt{
        v37::Nat{change.sequence.value + 1},
        std::move(claim_id),
        !card.has_value(),
    };
    rows.push_back(StoreEntry{
        *a.actor,
        *a.now,
        cmd,
        event,
        a.epoch,
        receipt,
        std::move(card),
    });
    auto next_head = store_persist(root, *a.scope, rows);
    if (!next_head.is_ok()) {
        return v37::Result<std::pair<Head, Receipt>>::err(next_head.error());
    }
    return v37::Result<std::pair<Head, Receipt>>::ok({std::move(next_head.value()), std::move(receipt)});
}

} // namespace kaiwu::knowledge::candidates
