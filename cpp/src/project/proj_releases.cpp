// K10 / K11 Knowledge Releases, Outputs, Batch Provider & Metrics.
// Private controller ports. Always acquire knowledge-v1 lock before project lock.
#include "project/project_internal.hpp"

#include "base/crypto.hpp"
#include "base/fs_util.hpp"
#include "base/json.hpp"
#include "contracts/hash.hpp"
#include "knowledge/knowledge.hpp"
#include "knowledge/time_util.hpp"

#include <windows.h>

#include <algorithm>
#include <array>
#include <cstdint>
#include <filesystem>
#include <functional>
#include <limits>
#include <map>
#include <optional>
#include <set>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

namespace kaiwu::project {

using kaiwu::base::Json;
using kaiwu::contracts::sha256_hex;

namespace releases {

v37::Id roster_grant(const v37::Hash& key) {
    return v37::Id{"knowledge.roster." + key.value};
}

v37::Id approval_grant(const v37::Hash& key) {
    return v37::Id{"knowledge.approval." + key.value};
}

Json to_json(const Change& c) {
    if (c.kind == Change::Kind::Publish) {
        return Json::object({
            {"publish", Json::object({
                {"event", v37::to_json(c.event)},
                {"audience", detail::v37_json_array(c.audience)},
            })},
        });
    }
    return Json::object({
        {"withdraw", Json::object({
            {"claim", v37::to_json(c.claim)},
            {"version", v37::to_json(c.version)},
            {"reason", v37::to_json(c.reason)},
        })},
    });
}

Json to_json(const Request& r) {
    return Json::object({
        {"project", v37::to_json(r.project)},
        {"revision", v37::to_json(r.revision)},
        {"request", v37::to_json(r.request)},
        {"parent", v37::to_json(r.parent)},
        {"reviewer", kb::releases::to_json(r.reviewer)},
        {"change", to_json(r.change)},
    });
}

Json to_json(const Plan& p) {
    return Json::object({
        {"binding", v37::to_json(p.binding)},
        {"entry", kb::releases::to_json(p.entry)},
        {"report", detail::json_array_of(p.report, [](uint8_t b) { return Json(static_cast<uint64_t>(b)); })},
        {"shadow", p.shadow},
    });
}

Json to_json(const Receipt& r) {
    return Json::object({
        {"project", v37::to_json(r.project)},
        {"request", v37::to_json(r.request)},
        {"revision", v37::to_json(r.revision)},
        {"reviewer", kb::releases::to_json(r.reviewer)},
        {"binding", v37::to_json(r.binding)},
        {"sequence", v37::to_json(r.sequence)},
        {"epoch", v37::to_json(r.epoch)},
        {"at", v37::to_json(r.at)},
        {"claim", v37::to_json(r.claim)},
        {"version", v37::to_json(r.version)},
        {"withdrawn", Json(r.withdrawn)},
        {"affectedPending", Json(static_cast<uint64_t>(r.affected_pending))},
        {"deliveredAdvisories", Json(static_cast<uint64_t>(r.delivered_advisories))},
        {"historicalHints", Json(static_cast<uint64_t>(r.historical_hints))},
    });
}

Json to_json(const Output& o) {
    return Json::object({
        {"project", v37::to_json(o.project)},
        {"revision", v37::to_json(o.revision)},
        {"pin", v37::to_json(o.pin)},
        {"job", v37::to_json(o.job)},
        {"member", v37::to_json(o.member)},
        {"timeline", Json(o.timeline)},
    });
}

Json to_json(const Manifest& m) {
    return Json::object({
        {"sequence", v37::to_json(m.sequence)},
        {"epoch", v37::to_json(m.epoch)},
        {"claims", detail::v37_json_array(m.claims)},
    });
}

v37::Result<Receipt> receipt_from_json(const Json& j) {
    auto rd = detail::ProjJsonReader::exact(j, 14);
    Receipt r;
    rd.str("project", r.project.value);
    rd.str("request", r.request.value);
    rd.u64("revision", r.revision.value);
    rd.custom("reviewer", r.reviewer, kb::releases::reviewer_from_json);
    rd.str("binding", r.binding.value);
    rd.u64("sequence", r.sequence.value);
    rd.u64("epoch", r.epoch.value);
    rd.str("at", r.at.value);
    rd.str("claim", r.claim.value);
    rd.u64("version", r.version.value);
    rd.boolean("withdrawn", r.withdrawn);
    rd.size("affectedPending", r.affected_pending);
    rd.size("deliveredAdvisories", r.delivered_advisories);
    rd.size("historicalHints", r.historical_hints);
    return rd.finish(std::move(r));
}

v37::Result<Output> output_from_json(const Json& j) {
    auto rd = detail::ProjJsonReader::exact(j, 6);
    Output o;
    rd.str("project", o.project.value);
    rd.u64("revision", o.revision.value);
    rd.str("pin", o.pin.value);
    rd.str("job", o.job.value);
    rd.str("member", o.member.value);
    rd.boolean("timeline", o.timeline);
    return rd.finish(std::move(o));
}

namespace metrics {

v37::Result<v37::Id> version_grant(const Receipt& published, const Receipt* stopped) {
    auto h = digest_json(Json::array({
        to_json(published),
        stopped ? to_json(*stopped) : Json::null(),
    }));
    if (!h) return v37::Result<v37::Id>::err(h.error());
    return v37::Result<v37::Id>::ok(v37::Id{"knowledge.metrics." + h.value().value});
}

v37::Id cohort_grant(std::string_view bytes) {
    return v37::Id{"knowledge.cohort." + sha256_hex(bytes)};
}

v37::Result<v37::Id> archive_grant(
    std::string_view project,
    const v37::Hash& backup,
    const v37::Hash& index) {
    auto h = digest_json(Json::array({Json(project), v37::to_json(backup), v37::to_json(index)}));
    if (!h) return v37::Result<v37::Id>::err(h.error());
    return v37::Result<v37::Id>::ok(v37::Id{"knowledge.archive." + h.value().value});
}

} // namespace metrics

} // namespace releases

namespace {

constexpr Actor W = Actor::Workbench;
using detail::bytes_to_sv;
using detail::contains_action;
using detail::contains_id;
using detail::is_valid_utf8;
using detail::make_empty_scope;

v37::Result<void> require_perm(const Access& a, std::string_view permission) {
    if (a.actor != W ||
        !contains_action(a.actions, v37::Action::QueryKnowledge) ||
        !a.allows(v37::Purpose::Permission, permission)) {
        return v37::Result<void>::err("DENIED");
    }
    return v37::Result<void>::ok();
}

v37::Result<void> check_live(const detail::State& state, const v37::Time& now) {
    if (!state.graphic.has_value()) return v37::Result<void>::err("NEED_EVIDENCE");
    const auto& h = *state.graphic;
    auto acc = state.policy.access_for(W);
    if (!acc) return v37::Result<void>::err(acc.error());
    auto head = h.head(state);
    if (!head) return v37::Result<void>::err(head.error());
    return h.verify(state, *acc.value(), *head.value(), now);
}

v37::Result<void> check_request(const detail::State& state, const releases::Request& r) {
    auto acc = state.policy.access_for(W);
    if (!acc) return v37::Result<void>::err(acc.error());
    const Access* a = acc.value();
    if (auto rp = require_perm(*a, "knowledge.release"); !rp) return rp;
    if (r.change.kind == releases::Change::Kind::Publish &&
        (!contains_action(a->actions, v37::Action::Propose) ||
         !contains_action(a->actions, v37::Action::LogIncident))) {
        return v37::Result<void>::err("DENIED");
    }
    if (!contains_action(a->actions, v37::Action::Commit)) {
        return v37::Result<void>::err("DENIED");
    }
    v37::Scope s = make_empty_scope(state);
    if (auto v = detail::validate_many(s, r.request, r.parent); !v) return v;
    if (auto v = r.reviewer.check(s, {}); !v) return v;

    auto req_d = digest_json(v37::to_json(r.request));
    if (!req_d) return v37::Result<void>::err(req_d.error());
    std::string kb_req_key = "knowledge-" + req_d.value().value;
    bool reused = std::any_of(state.events.begin(), state.events.end(),
                              [&](const Event& e) { return e.command.request_id == r.request; }) ||
                  state.incidents.workflow.requests.find(kb_req_key) !=
                      state.incidents.workflow.requests.end();
    if (reused) return v37::Result<void>::err("ID_REUSE");
    if (r.revision != state.project.identity.revision) {
        return v37::Result<void>::err("STALE_BASE");
    }
    return v37::Result<void>::ok();
}

// --- Internal Book / Record / Job / Dependency ---

struct Dependency {
    v37::Id claim;
    v37::Nat version;
    bool blocked = false;
    std::vector<v37::Id> hints;
    Json affected;
    bool full = false;
};

Json dependency_to_json(const Dependency& d) {
    return Json::object({
        {"claim", v37::to_json(d.claim)},
        {"version", v37::to_json(d.version)},
        {"blocked", Json(d.blocked)},
        {"hints", detail::v37_json_array(d.hints)},
        {"affected", d.affected},
        {"full", Json(d.full)},
    });
}

v37::Result<Dependency> dependency_from_json(const Json& j) {
    auto r = detail::ProjJsonReader::open(j, "CORRUPT_INDEX");
    Dependency d;
    r.str("claim", d.claim.value);
    r.u64("version", d.version.value);
    r.boolean("blocked", d.blocked);
    r.raw_id_vec("hints", d.hints);
    r.any("affected", d.affected);
    r.boolean("full", d.full);
    return r.finish(std::move(d));
}

struct BookJob {
    releases::Output output;
    v37::Nat pin_epoch;
    v37::Hash graph;
    std::vector<Dependency> dependencies;
    v37::Time started;
    std::optional<std::pair<v37::Hash, v37::Time>> delivered;
    std::vector<v37::Nat> recheck;
    std::vector<v37::Nat> advisory;
    std::vector<v37::Nat> hint_history;
};

Json job_to_json(const BookJob& j) {
    Json del = j.delivered.has_value()
        ? Json::array({v37::to_json(j.delivered->first), v37::to_json(j.delivered->second)})
        : Json::null();
    return Json::object({
        {"output", releases::to_json(j.output)},
        {"pinEpoch", v37::to_json(j.pin_epoch)},
        {"graph", v37::to_json(j.graph)},
        {"dependencies", detail::json_array_of(j.dependencies, dependency_to_json)},
        {"started", v37::to_json(j.started)},
        {"delivered", std::move(del)},
        {"recheck", detail::v37_json_array(j.recheck)},
        {"advisory", detail::v37_json_array(j.advisory)},
        {"hintHistory", detail::v37_json_array(j.hint_history)},
    });
}

v37::Result<BookJob> job_from_json(const Json& j) {
    auto r = detail::ProjJsonReader::exact(j, 9, "CORRUPT_INDEX");
    BookJob job;
    r.custom("output", job.output, releases::output_from_json);
    r.u64("pinEpoch", job.pin_epoch.value);
    r.str("graph", job.graph.value);
    r.vec("dependencies", job.dependencies, dependency_from_json);
    r.str("started", job.started.value);
    const Json* del_j = r.get("delivered");
    if (!del_j) {
        r.fail();
    } else if (!del_j->is_null()) {
        if (!del_j->is_array() || del_j->size() != 2 ||
            !del_j->at(0).is_string() || !del_j->at(1).is_string()) {
            r.fail();
        } else {
            job.delivered = std::make_pair(
                v37::Hash{del_j->at(0).as_string()},
                v37::Time{del_j->at(1).as_string()});
        }
    }
    r.raw_nat_vec("recheck", job.recheck);
    r.raw_nat_vec("advisory", job.advisory);
    r.raw_nat_vec("hintHistory", job.hint_history);
    return r.finish(std::move(job));
}

struct BookRecord {
    releases::Receipt receipt;
    v37::Hash input;
    Json statement;
    releases::Entry entry;
    std::string report;
    Json shadow;
};

Json record_to_json(const BookRecord& r) {
    return Json::object({
        {"receipt", releases::to_json(r.receipt)},
        {"input", v37::to_json(r.input)},
        {"statement", r.statement},
        {"entry", kb::releases::to_json(r.entry)},
        {"report", Json(r.report)},
        {"shadow", r.shadow},
    });
}

v37::Result<BookRecord> record_from_json(const Json& j) {
    auto r = detail::ProjJsonReader::exact(j, 6, "CORRUPT_INDEX");
    BookRecord out;
    r.custom("receipt", out.receipt, releases::receipt_from_json);
    r.str("input", out.input.value);
    r.any("statement", out.statement);
    r.custom("entry", out.entry, kb::releases::entry_from_json);
    r.str("report", out.report);
    r.any("shadow", out.shadow);
    return r.finish(std::move(out));
}

struct Book {
    std::vector<BookRecord> records;
    std::vector<BookJob> jobs;

    v37::Nat epoch() const noexcept {
        return records.empty() ? v37::Nat{0} : records.back().receipt.epoch;
    }

    const BookRecord* last(const v37::Id& id, v37::Nat v) const {
        for (auto it = records.rbegin(); it != records.rend(); ++it) {
            if (it->receipt.claim == id && it->receipt.version == v) return &*it;
        }
        return nullptr;
    }

    v37::Result<void> verify_impacts() const {
        std::map<uint64_t, std::pair<const releases::Receipt*, std::array<size_t, 3>>> tally;
        std::set<std::pair<std::string, std::string>> seen;
        for (const auto& row : records) {
            const auto& r = row.receipt;
            if (r.withdrawn) {
                tally[r.epoch.value] = {&r, {0, 0, 0}};
            } else if (r.affected_pending != 0 || r.delivered_advisories != 0 || r.historical_hints != 0) {
                return v37::Result<void>::err("CORRUPT_INDEX");
            }
        }
        for (const auto& job : jobs) {
            if (!seen.emplace(job.output.project.value, job.output.job.value).second) {
                return v37::Result<void>::err("CORRUPT_INDEX");
            }
            const std::array<const std::vector<v37::Nat>*, 3> mark_lists = {
                &job.recheck, &job.advisory, &job.hint_history
            };
            for (size_t kind = 0; kind < 3; ++kind) {
                const auto& marks = *mark_lists[kind];
                for (size_t i = 1; i < marks.size(); ++i) {
                    if (marks[i - 1] >= marks[i]) return v37::Result<void>::err("CORRUPT_INDEX");
                }
                for (const auto& ep : marks) {
                    auto tit = tally.find(ep.value);
                    if (tit == tally.end()) return v37::Result<void>::err("CORRUPT_INDEX");
                    const releases::Receipt* r = tit->second.first;
                    const Dependency* dep = nullptr;
                    for (const auto& d : job.dependencies) {
                        if (d.claim == r->claim && d.version == r->version) { dep = &d; break; }
                    }
                    if (!dep) return v37::Result<void>::err("CORRUPT_INDEX");
                    bool bad = (kind == 0) ? (!dep->blocked || job.delivered.has_value())
                             : (kind == 1) ? (!dep->blocked || !job.delivered.has_value())
                                           : dep->hints.empty();
                    if (bad) return v37::Result<void>::err("CORRUPT_INDEX");
                    tit->second.second[kind] += 1;
                }
            }
        }
        for (const auto& [_, val] : tally) {
            const releases::Receipt* r = val.first;
            const auto& counts = val.second;
            if (counts[0] != r->affected_pending ||
                counts[1] != r->delivered_advisories ||
                counts[2] != r->historical_hints) {
                return v37::Result<void>::err("CORRUPT_INDEX");
            }
        }
        return v37::Result<void>::ok();
    }

    v37::Result<void> verify() const {
        std::optional<v37::Hash> previous;
        v37::Nat cur_epoch{0};
        for (size_t i = 0; i < records.size(); ++i) {
            const auto& row = records[i];
            const auto& r = row.receipt;
            const Json& stmt = row.statement;
            if (!stmt.is_array() || stmt.as_array().size() < 7) {
                return v37::Result<void>::err("CORRUPT_INDEX");
            }
            const Json& req = stmt[1];
            const auto& claim = row.entry.claim;
            Json reviewed = kb::releases::to_json(row.entry);
            Json* rev_claim = reviewed.get("claim");
            if (!rev_claim || !rev_claim->is_object()) {
                return v37::Result<void>::err("CORRUPT_INDEX");
            }

            if (r.withdrawn) {
                const Json* ch = req.get("change");
                const Json* wd = ch ? ch->get("withdraw") : nullptr;
                const Json* wd_cl = wd ? wd->get("claim") : nullptr;
                const Json* wd_ver = wd ? wd->get("version") : nullptr;
                if (claim.status != v37::ClaimStatus::Revoked ||
                    !claim.revoked_at.has_value() || !(*claim.revoked_at == r.at) ||
                    !row.report.empty() ||
                    r.epoch <= cur_epoch ||
                    !wd_cl || *wd_cl != Json(claim.id.value) ||
                    !wd_ver || *wd_ver != v37::to_json(claim.version)) {
                    return v37::Result<void>::err("CORRUPT_INDEX");
                }
                (*rev_claim)["status"] = Json("PUBLISHED");
                rev_claim->erase("revokedAt");
            } else {
                const Json* ch = req.get("change");
                const Json* pub = ch ? ch->get("publish") : nullptr;
                const Json* pub_aud = pub ? pub->get("audience") : nullptr;
                if (claim.status != v37::ClaimStatus::Published ||
                    row.entry.report_hash.value != sha256_hex(row.report) ||
                    !claim.reviewed_by.has_value() || !(*claim.reviewed_by == r.reviewer.principal) ||
                    !claim.review_ref.has_value() || !(*claim.review_ref == r.reviewer.reference) ||
                    !pub_aud || *pub_aud != detail::v37_json_array(claim.audience)) {
                    return v37::Result<void>::err("CORRUPT_INDEX");
                }
                (*rev_claim)["status"] = Json("UNDER_REVIEW");
            }

            auto stmt_d = digest_json(stmt);
            if (!stmt_d) return v37::Result<void>::err("CORRUPT_INDEX");

            const Json* req_proj = req.get("project");
            const Json* req_req = req.get("request");
            const Json* req_par = req.get("parent");
            const Json* req_rev = req.get("revision");
            const Json* req_revr = req.get("reviewer");
            Json prev_j = previous.has_value() ? v37::to_json(*previous) : Json::null();

            if (r.sequence.value != static_cast<uint64_t>(i) + 1 ||
                r.epoch < cur_epoch ||
                r.claim != claim.id ||
                r.version != claim.version ||
                r.project != claim.scope ||
                !req_proj || *req_proj != Json(r.project.value) ||
                !req_req || *req_req != Json(r.request.value) ||
                !req_par || *req_par != Json(static_cast<uint64_t>(i)) ||
                !req_rev || *req_rev != v37::to_json(r.revision) ||
                !req_revr || *req_revr != kb::releases::to_json(r.reviewer) ||
                stmt[0] != Json("kaiwu.release.v1") ||
                stmt[4] != reviewed ||
                stmt[5] != row.shadow ||
                stmt[6] != prev_j ||
                stmt_d.value() != r.binding) {
                return v37::Result<void>::err("CORRUPT_INDEX");
            }
            previous = r.binding;
            cur_epoch = r.epoch;
        }
        return verify_impacts();
    }

    v37::Result<void> invalidate(releases::Receipt& r) {
        for (const auto& job : jobs) {
            if (job.pin_epoch > r.epoch) r.epoch = job.pin_epoch;
        }
        if (r.epoch.value == std::numeric_limits<uint64_t>::max()) {
            return v37::Result<void>::err("INVALID_WIRE");
        }
        r.epoch = v37::Nat{r.epoch.value + 1};
        for (auto& job : jobs) {
            for (const auto& d : job.dependencies) {
                if (d.claim != r.claim || d.version != r.version) continue;
                if (!d.hints.empty()) {
                    r.historical_hints += 1;
                    job.hint_history.push_back(r.epoch);
                }
                if (d.blocked) {
                    if (job.delivered.has_value()) {
                        r.delivered_advisories += 1;
                        job.advisory.push_back(r.epoch);
                    } else {
                        r.affected_pending += 1;
                        job.recheck.push_back(r.epoch);
                    }
                }
            }
        }
        return v37::Result<void>::ok();
    }

    v37::Result<std::vector<Dependency>> check_graph(
        const incremental::Graph& g,
        const releases::Output& out) const {
        incremental::Node node = out.timeline
                                     ? incremental::Node::timeline(out.member.value)
                                     : incremental::Node::board(out.member.value);
        bool has_node = std::any_of(g.steps.begin(), g.steps.end(),
                                    [&](const incremental::Step& s) { return s.node == node; });
        if (g.project != out.project || g.revision != out.revision || g.pin != out.pin || !has_node) {
            return v37::Result<std::vector<Dependency>>::err("RECHECK_REQUIRED");
        }
        std::vector<Dependency> deps;
        std::set<std::pair<std::string, uint64_t>> seen;
        for (const auto& edge : g.uses) {
            if (!seen.emplace(edge.claim_id.value, edge.version.value).second) continue;
            const BookRecord* record = last(edge.claim_id, edge.version);
            const BookRecord* revoked = (record && record->receipt.withdrawn) ? record : nullptr;
            if (g.epoch.value == std::numeric_limits<uint64_t>::max()) {
                return v37::Result<std::vector<Dependency>>::err("INVALID_WIRE");
            }
            v37::Nat ep{g.epoch.value + 1};
            if (revoked && revoked->receipt.epoch > ep) ep = revoked->receipt.epoch;

            auto imp_res = g.withdrawal(edge.claim_id, edge.version, ep);
            if (!imp_res) return v37::Result<std::vector<Dependency>>::err(imp_res.error());
            const auto& imp = imp_res.value();
            bool blocked = imp.check_pending(node).is_err();
            if (blocked && revoked != nullptr) {
                return v37::Result<std::vector<Dependency>>::err("RECHECK_REQUIRED");
            }
            deps.push_back(Dependency{
                edge.claim_id,
                edge.version,
                blocked,
                imp.hints,
                detail::json_array_of(imp.affected, [](const auto& n) { return incremental::to_json(n); }),
                imp.full,
            });
        }
        return v37::Result<std::vector<Dependency>>::ok(std::move(deps));
    }
};

Json book_to_json(const Book& b) {
    return Json::object({
        {"records", detail::json_array_of(b.records, record_to_json)},
        {"jobs", detail::json_array_of(b.jobs, job_to_json)},
    });
}

v37::Result<Book> book_from_json(const Json& j) {
    auto r = detail::ProjJsonReader::exact(j, 2, "CORRUPT_INDEX");
    Book b;
    r.vec("records", b.records, record_from_json);
    r.vec("jobs", b.jobs, job_from_json);
    return r.finish(std::move(b));
}

// --- Cross-project Writer (releases/store.rs) ---

class BookWriter {
public:
    static v37::Result<std::pair<BookWriter, Book>> open(const Service& s) {
        using Ret = v37::Result<std::pair<BookWriter, Book>>;
        if (auto c = detail::check_plain_path(s.root(), true); !c) return Ret::err(c.error());
        auto dir = s.root() / "knowledge-v1";
        if (auto c = detail::check_plain_path(dir, true); !c) return Ret::err(c.error());
        auto lock_path = dir / "writer.lock";
        if (auto c = detail::check_plain_path(lock_path, false); !c) return Ret::err(c.error());

        auto lock = kaiwu::base::FileLock::acquire(
            lock_path, kaiwu::base::FileLock::Mode::Exclusive, -1);
        if (!lock.has_value()) return Ret::err("STORE_IO");

        auto book_path = dir / "book";
        if (auto c = detail::check_plain_path(book_path, false); !c) return Ret::err(c.error());
        auto raw_bytes = kaiwu::base::read_file_bytes(book_path);
        if (!raw_bytes.has_value() || !is_valid_utf8(raw_bytes->data(), raw_bytes->size())) {
            return Ret::err("STORE_IO");
        }
        std::string_view data = bytes_to_sv(*raw_bytes);
        size_t nl = data.find('\n');
        if (nl == std::string_view::npos) return Ret::err("CORRUPT_INDEX");
        std::string_view sum = data.substr(0, nl);
        std::string_view raw = data.substr(nl + 1);
        if (sha256_hex(raw) != sum) return Ret::err("CORRUPT_INDEX");

        auto parsed = kaiwu::base::try_parse_json(raw);
        if (!parsed.has_value()) return Ret::err("CORRUPT_INDEX");
        auto book_res = book_from_json(*parsed);
        if (!book_res || !book_res.value().verify()) return Ret::err("CORRUPT_INDEX");

        return Ret::ok({BookWriter(std::move(dir), std::move(*lock)), std::move(book_res.value())});
    }

    v37::Result<void> save(const Book& book) const {
        std::string data = kaiwu::base::dump_json(book_to_json(book));
        std::string content;
        content.reserve(65 + data.size());
        content += sha256_hex(data);
        content.push_back('\n');
        content += data;
        if (!kaiwu::base::write_file_atomic(dir_ / "book", content)) {
            return v37::Result<void>::err("STORE_IO");
        }
        return v37::Result<void>::ok();
    }

    explicit BookWriter(std::filesystem::path dir, kaiwu::base::FileLock lock)
        : dir_(std::move(dir)), lock_(std::move(lock)) {}

private:
    std::filesystem::path dir_;
    kaiwu::base::FileLock lock_;
};

// --- Study adapter (releases/study.rs) ---

template <typename T>
v37::Result<T> with_study(
    const detail::State& state,
    const detail::Transaction& tx,
    const v37::Time& now,
    const v37::Id& event,
    const std::function<v37::Result<T>(const kb::holdout::Study&)>& run) {
    auto acc_res = state.policy.access_for(W);
    if (!acc_res) return v37::Result<T>::err(acc_res.error());
    const Access* a = acc_res.value();

    const auto& book = state.incidents;
    const auto& flow = book.workflow;
    auto trial_it = flow.cards.find(event.value);
    if (trial_it == flow.cards.end()) return v37::Result<T>::err("NEED_EVIDENCE");
    const auto& trial = trial_it->second;

    const kb::ledger::Record* row = nullptr;
    for (const auto& r : book.rows) {
        if (r.incident.event_id == event.value) { row = &r; break; }
    }
    if (!row) return v37::Result<T>::err("DENIED");

    auto same = [row](const kb::ledger::Record& r) {
        return r.incident.issue_id == row->incident.issue_id;
    };
    auto permit = [a, same](const kb::ledger::Record& r) {
        return same(r) &&
               contains_id(a->targets, r.incident.object_ref) &&
               a->allows(v37::Purpose::Evidence, r.incident.evidence_ref);
    };

    size_t res_idx = book.rows.size();
    const kb::ledger::Record* resolved = nullptr;
    for (size_t i = 0; i < book.rows.size(); ++i) {
        const auto& r = book.rows[i];
        if (same(r) &&
            r.incident.state == kb::ledger::State::Resolved &&
            r.incident.previous_event_id == event.value) {
            res_idx = i;
            resolved = &r;
            break;
        }
    }
    if (!resolved) return v37::Result<T>::err("NEED_EVIDENCE");

    bool later_non_close = std::any_of(
        book.rows.begin() + static_cast<std::ptrdiff_t>(res_idx + 1),
        book.rows.end(),
        [&](const kb::ledger::Record& r) { return same(r) && r.incident.state != kb::ledger::State::Closed; });
    if (trial.receipt.withdrawn || later_non_close) {
        return v37::Result<T>::err("RECHECK_REQUIRED");
    }

    uint64_t rev = resolved->incident.project_rev;
    auto fix_it = flow.fixes.find(std::to_string(rev) + ":" + event.value);
    if (fix_it == flow.fixes.end()) return v37::Result<T>::err("NEED_EVIDENCE");
    const auto& fix = fix_it->second;

    auto rep_it = flow.reports.find(fix.key);
    if (rep_it == flow.reports.end()) return v37::Result<T>::err("NEED_EVIDENCE");
    const auto& report = rep_it->second;

    if (fix.revision.value != rev ||
        !a->allows(v37::Purpose::Evidence, fix.stamp.evidence) ||
        !a->allows(v37::Purpose::Evidence, report.stamp.evidence)) {
        return v37::Result<T>::err("DENIED");
    }

    if (!state.graphic.has_value()) return v37::Result<T>::err("NEED_EVIDENCE");
    const auto& h = *state.graphic;
    auto source_res = h.verified_at(state, *a, row->incident.project_rev, now);
    if (!source_res) return v37::Result<T>::err(source_res.error());
    auto fixed_res = h.verified_at(state, *a, rev, now);
    if (!fixed_res) return v37::Result<T>::err(fixed_res.error());

    const v37::Id& project = state.policy.project_id;
    const GraphicGrant* grant = nullptr;
    for (const auto& g : h.grants) {
        if (g.revision.value == row->incident.project_rev && g.project_id == project && g.actor == W) {
            grant = &g;
            break;
        }
    }
    if (!grant) return v37::Result<T>::err("DENIED");
    if (trial.keys.size() != 6) return v37::Result<T>::err("CORRUPT_INDEX");

    auto base_auth = [a](v37::Purpose p, std::string_view key) { return a->allows(p, key); };
    auto allow = [&, base_auth, grant](v37::Purpose p, std::string_view key) -> bool {
        if (base_auth(p, key)) return true;
        switch (p) {
            case v37::Purpose::KnowledgeClaim:
                return trial.keys[0] == key ||
                       std::find(grant->claims.begin(), grant->claims.end(), key) != grant->claims.end();
            case v37::Purpose::KnowledgeUse:
                return trial.keys[1] == key ||
                       std::find(grant->uses.begin(), grant->uses.end(), key) != grant->uses.end();
            case v37::Purpose::KnowledgePin:
                return trial.keys[2] == key || grant->pin == key;
            case v37::Purpose::Review:
                return contains_id(grant->reviews, key);
            case v37::Purpose::Origin:
                return trial.keys[3] == key;
            case v37::Purpose::Evidence:
                return trial.keys[4] == key || trial.keys[5] == key;
            case v37::Purpose::Permission:
                return project.value == key;
            default:
                return false;
        }
    };

    v37::Scope src_scope = detail::make_scope(project.value, row->incident.project_rev, state.eu, base_auth);
    v37::Scope head_scope = src_scope;
    head_scope.revision = rev;

    kb::replay::Case c;
    c.rows = &book.rows;
    c.rows_len = res_idx;
    c.use_prefix = true;
    c.permit = permit;
    c.rejection = std::nullopt;
    c.source = kb::replay::Snapshot{&source_res.value()->document.project, &src_scope};
    c.head = kb::replay::Snapshot{&fixed_res.value()->document.project, &head_scope};

    kb::replay::Journal copy = book.journal;
    auto sub_id = copy.submit(c, event.value, fix.stamp);
    if (!sub_id) return v37::Result<T>::err(sub_id.error());
    auto ret = copy.retest(c, fix.key, report.stamp);
    if (!ret) return v37::Result<T>::err(ret.error());
    auto d1 = digest_json(kb::replay::to_json(copy));
    auto d2 = digest_json(kb::replay::to_json(book.journal));
    if (!d1 || !d2) return v37::Result<T>::err("INVALID_WIRE");
    if (sub_id.value() != fix.key ||
        !(ret.value().first == report) ||
        !ret.value().second.has_value() ||
        !(*ret.value().second == *resolved) ||
        !(d1.value() == d2.value())) {
        return v37::Result<T>::err("CORRUPT_INDEX");
    }

    v37::Scope trial_scope = src_scope;
    trial_scope.authorize = allow;

    v37::Id actor_id{"workbench"};
    kb::candidates::Access cand_access;
    cand_access.actor = &actor_id;
    cand_access.rows = &book.rows;
    cand_access.rows_len = 0;
    cand_access.use_prefix = false;
    cand_access.permit = [permit](kb::candidates::Right, const kb::ledger::Record& r) { return permit(r); };
    cand_access.scope = &trial_scope;
    cand_access.epoch = state.policy.epoch;
    cand_access.now = &now;
    cand_access.snapshot = kb::query::Snapshot{
        &source_res.value()->document.project,
        &source_res.value()->catalog.pin,
        &source_res.value()->claims,
    };

    auto inc_dir = tx.incident_dir();
    if (!inc_dir) return v37::Result<T>::err(inc_dir.error());
    if (!flow.candidates.has_value()) return v37::Result<T>::err("NEED_EVIDENCE");

    kb::holdout::Study study{
        inc_dir.value(),
        &*flow.candidates,
        &cand_access,
        &trial.receipt.claim_id,
        &c,
        &fix.stamp,
        &report,
        resolved,
        [a](const v37::Hash& key) {
            return contains_id(a->permissions, releases::roster_grant(key).value);
        },
    };
    return run(study);
}

// --- Service private helpers ---

template <typename T>
v37::Result<std::tuple<std::unique_ptr<detail::Transaction>, detail::State, T>> release_checked(
    const Service& self,
    Actor actor,
    std::string_view project,
    const std::function<v37::Result<T>()>& probe) {
    using Ret = v37::Result<std::tuple<std::unique_ptr<detail::Transaction>, detail::State, T>>;
    if (actor != W) return Ret::err("DENIED");

    v37::Hash before;
    {
        auto first = detail::ServiceAccess::open(self, project);
        if (!first) return Ret::err(first.error());
        auto d = digest_json(detail::to_json(first.value().second));
        if (!d) return Ret::err(d.error());
        before = std::move(d.value());
    }
    auto val = probe();
    if (!val) return Ret::err(val.error());

    auto second = detail::ServiceAccess::open(self, project);
    if (!second) return Ret::err(second.error());
    auto& [tx, state] = second.value();

    auto after = digest_json(detail::to_json(state));
    if (!after) return Ret::err(after.error());
    if (after.value() != before) return Ret::err("RECHECK_REQUIRED");

    auto now_res = detail::ServiceAccess::now(self);
    if (!now_res) return Ret::err(now_res.error());
    if (auto lv = check_live(state, now_res.value()); !lv) return Ret::err(lv.error());

    return Ret::ok(std::make_tuple(std::move(tx), std::move(state), std::move(val.value())));
}

v37::Result<void> save_output_impl(
    const Service& self,
    const BookWriter& writer,
    Book& book,
    const detail::State& state,
    const incremental::Graph& g,
    const releases::Output& out,
    std::optional<v37::Hash> file) {
    auto acc_res = state.policy.access_for(W);
    if (!acc_res) return v37::Result<void>::err(acc_res.error());
    const Access* a = acc_res.value();

    if (!contains_action(a->actions, v37::Action::RequestExport) ||
        !contains_id(a->targets, out.member.value)) {
        return v37::Result<void>::err("DENIED");
    }
    if (state.project.identity.revision != out.revision) {
        return v37::Result<void>::err("STALE_BASE");
    }
    if (auto v = v37::validate(out.job, make_empty_scope(state)); !v) return v;

    auto deps_res = book.check_graph(g, out);
    if (!deps_res) return v37::Result<void>::err(deps_res.error());

    if (!state.graphic.has_value()) return v37::Result<void>::err("NEED_EVIDENCE");
    auto head_res = state.graphic->head(state);
    if (!head_res) return v37::Result<void>::err(head_res.error());

    for (const auto& c : head_res.value()->claims) {
        for (const auto& row : book.records) {
            if (row.receipt.claim == c.id && row.receipt.version == c.version) {
                if (!(row.entry.claim == c)) return v37::Result<void>::err("RECHECK_REQUIRED");
                break;
            }
        }
    }

    auto graph_d = digest_json(incremental::to_json(g));
    if (!graph_d) return v37::Result<void>::err(graph_d.error());
    auto now_res = detail::ServiceAccess::now(self);
    if (!now_res) return v37::Result<void>::err(now_res.error());

    auto jit = std::find_if(book.jobs.begin(), book.jobs.end(), [&](const BookJob& j) {
        return j.output.project == out.project && j.output.job == out.job;
    });
    if (jit != book.jobs.end()) {
        if (!(jit->output == out)) return v37::Result<void>::err("ID_REUSE");
        if (jit->graph != graph_d.value() || !jit->recheck.empty()) {
            return v37::Result<void>::err("RECHECK_REQUIRED");
        }
        if (!file.has_value()) return v37::Result<void>::ok();
        if (jit->delivered.has_value()) {
            return (jit->delivered->first == *file)
                       ? v37::Result<void>::ok()
                       : v37::Result<void>::err("ID_REUSE");
        }
        jit->delivered = std::make_pair(*file, now_res.value());
    } else if (file.has_value()) {
        return v37::Result<void>::err("NEED_EVIDENCE");
    } else {
        book.jobs.push_back(BookJob{
            out, g.epoch, graph_d.value(), std::move(deps_res.value()), now_res.value(),
            std::nullopt, {}, {}, {},
        });
    }

    auto now2 = detail::ServiceAccess::now(self);
    if (!now2) return v37::Result<void>::err(now2.error());
    if (auto lv = check_live(state, now2.value()); !lv) return lv;
    return writer.save(book);
}

v37::Result<void> output_boundary_impl(
    const Service& self,
    Actor actor,
    const releases::Output& out,
    std::optional<v37::Hash> file) {
    if (actor != W) return v37::Result<void>::err("DENIED");
    auto opened_book = BookWriter::open(self);
    if (!opened_book) return v37::Result<void>::err(opened_book.error());
    auto& [writer, book] = opened_book.value();

    const std::string& project = out.project.value;
    auto checked = release_checked<incremental::Graph>(
        self, actor, project,
        [&]() { return self.dependency_graph(actor, project, out.revision); });
    if (!checked) return v37::Result<void>::err(checked.error());
    return save_output_impl(
        self, writer, book, std::get<1>(checked.value()), std::get<2>(checked.value()), out, std::move(file));
}

// --- Metrics helpers (releases/metrics.rs) ---

v37::Result<std::optional<kb::metrics::Cohort>> read_cohort(
    const Service& s,
    const detail::State& state,
    const Access& access,
    const BookRecord& row) {
    using Ret = v37::Result<std::optional<kb::metrics::Cohort>>;
    const auto& r = row.receipt;
    auto path = s.root() / "knowledge-v1" / ("metrics-" + r.binding.value + ".json");

    WIN32_FILE_ATTRIBUTE_DATA attr{};
    if (!GetFileAttributesExW(path.c_str(), GetFileExInfoStandard, &attr)) {
        DWORD err = GetLastError();
        if (err == ERROR_FILE_NOT_FOUND || err == ERROR_PATH_NOT_FOUND) {
            return Ret::ok(std::nullopt);
        }
        return Ret::err("STORE_IO");
    }
    if ((attr.dwFileAttributes & (FILE_ATTRIBUTE_REPARSE_POINT | FILE_ATTRIBUTE_DIRECTORY)) != 0) {
        return Ret::err("DENIED");
    }
    uint64_t fsize = (static_cast<uint64_t>(attr.nFileSizeHigh) << 32) |
                     static_cast<uint64_t>(attr.nFileSizeLow);
    if (fsize > (8u << 20)) return Ret::err("DENIED");

    auto raw_bytes = kaiwu::base::read_file_bytes(path);
    if (!raw_bytes.has_value()) return Ret::err("STORE_IO");
    std::string_view raw_sv = bytes_to_sv(*raw_bytes);
    if (!contains_id(access.permissions, releases::metrics::cohort_grant(raw_sv).value)) {
        return Ret::err("DENIED");
    }
    auto parsed = kaiwu::base::try_parse_json(raw_sv);
    if (!parsed.has_value()) return Ret::err("CORRUPT_INDEX");
    auto c_res = kb::metrics::cohort_from_json(*parsed);
    if (!c_res) return Ret::err("CORRUPT_INDEX");
    const auto& c = c_res.value();

    v37::Scope sc = make_empty_scope(state);
    if (auto rc = c.reviewer.check(sc, {row.entry.claim.owner.value, r.reviewer.principal.value}); !rc) {
        return Ret::err(rc.error());
    }
    if (c.binding != r.binding ||
        c.baseline != row.entry.baseline ||
        c.candidate != row.entry.shadow ||
        c.project != r.project ||
        c.reviewer.reference == r.reviewer.reference) {
        return Ret::err("RECHECK_REQUIRED");
    }
    return Ret::ok(std::move(c_res.value()));
}

v37::Result<void> authorize_metrics(const detail::State& state, v37::Rev rev, const v37::Time& now) {
    auto acc = state.policy.access_for(W);
    if (!acc) return v37::Result<void>::err(acc.error());
    if (auto r = require_perm(*acc.value(), "knowledge.history"); !r) return r;
    if (auto r = require_perm(*acc.value(), "knowledge.metrics"); !r) return r;
    if (auto lv = check_live(state, now); !lv) return lv;
    if (state.project.identity.revision != rev) {
        return v37::Result<void>::err("STALE_BASE");
    }
    return v37::Result<void>::ok();
}

v37::Result<void> verify_revision_pin(
    const detail::State& state,
    v37::Rev rev,
    const Json& pin,
    const v37::Time& now) {
    if (!state.graphic.has_value()) return v37::Result<void>::err("NEED_EVIDENCE");
    auto acc = state.policy.access_for(W);
    if (!acc) return v37::Result<void>::err(acc.error());
    auto snap = state.graphic->verified_at(state, *acc.value(), rev.value, now);
    if (!snap) return v37::Result<void>::err(snap.error());
    if (pin != Json(snap.value()->document.project.pin_hash.value)) {
        return v37::Result<void>::err("RECHECK_REQUIRED");
    }
    return v37::Result<void>::ok();
}

struct VerifiedHistoryContext {
    BookWriter writer;
    Book book;
    std::unique_ptr<detail::Transaction> tx;
    detail::State state;
    const Access* access = nullptr;
    v37::Time now;
};

v37::Result<VerifiedHistoryContext> open_verified_history(
    const Service& self,
    Actor actor,
    std::string_view project) {
    using Ret = v37::Result<VerifiedHistoryContext>;
    if (actor != W) return Ret::err("DENIED");
    auto opened_book = BookWriter::open(self);
    if (!opened_book) return Ret::err(opened_book.error());

    auto opened = detail::ServiceAccess::open(self, project);
    if (!opened) return Ret::err(opened.error());

    auto now_res = detail::ServiceAccess::now(self);
    if (!now_res) return Ret::err(now_res.error());
    if (auto lv = check_live(opened.value().second, now_res.value()); !lv) {
        return Ret::err(lv.error());
    }
    auto acc_res = opened.value().second.policy.access_for(actor);
    if (!acc_res) return Ret::err(acc_res.error());
    if (auto rp = require_perm(*acc_res.value(), "knowledge.history"); !rp) {
        return Ret::err(rp.error());
    }
    return Ret::ok(VerifiedHistoryContext{
        std::move(opened_book.value().first),
        std::move(opened_book.value().second),
        std::move(opened.value().first),
        std::move(opened.value().second),
        acc_res.value(),
        std::move(now_res.value()),
    });
}

} // namespace

// ============================================================================
// Service methods
// ============================================================================

v37::Result<void> Service::provision_release_book() const {
    if (auto c = detail::check_plain_path(root_, true); !c) return c;
    auto path = root_ / "knowledge-v1";
    std::error_code ec;
    auto st = std::filesystem::symlink_status(path, ec);
    if (ec && ec != std::errc::no_such_file_or_directory) {
        return v37::Result<void>::err("STORE_IO");
    }
    if (!ec && st.type() != std::filesystem::file_type::not_found) {
        return v37::Result<void>::err("PROJECT_EXISTS");
    }

    auto tmp_dir = root_ / (".tmp-knowledge-" + kaiwu::base::hex_encode(kaiwu::base::random_bytes(12)));
    if (!std::filesystem::create_directory(tmp_dir, ec) || ec) {
        return v37::Result<void>::err("STORE_IO");
    }
    auto cleanup = [&]() {
        std::error_code del_ec;
        std::filesystem::remove_all(tmp_dir, del_ec);
    };

    {
        auto lock_path = tmp_dir / "writer.lock";
        HANDLE h = CreateFileW(
            lock_path.c_str(), GENERIC_WRITE, 0, nullptr, CREATE_NEW, FILE_ATTRIBUTE_NORMAL, nullptr);
        if (h == INVALID_HANDLE_VALUE) {
            cleanup();
            return v37::Result<void>::err("STORE_IO");
        }
        bool flushed = FlushFileBuffers(h) != 0;
        CloseHandle(h);
        if (!flushed) {
            cleanup();
            return v37::Result<void>::err("STORE_IO");
        }
        BookWriter w(tmp_dir, kaiwu::base::FileLock{});
        if (auto sv = w.save(Book{}); !sv) {
            cleanup();
            return sv;
        }
    }

    std::filesystem::rename(tmp_dir, path, ec);
    if (ec) {
        cleanup();
        return v37::Result<void>::err("STORE_IO");
    }
    return v37::Result<void>::ok();
}

v37::Result<v37::Hash> Service::release_roster(
    Actor actor,
    const releases::Request& r,
    const releases::Batch& batch) const {
    if (r.change.kind != releases::Change::Kind::Publish) {
        return v37::Result<v37::Hash>::err("INVALID_WIRE");
    }
    const v37::Id& event = r.change.event;
    auto checked = release_checked<incremental::ShadowImpact>(
        *this, actor, r.project.value,
        [&]() { return this->candidate_impact(actor, r.project.value, r.revision, event, r.request); });
    if (!checked) return v37::Result<v37::Hash>::err(checked.error());
    const auto& [tx, state, _] = checked.value();

    if (auto cr = check_request(state, r); !cr) return v37::Result<v37::Hash>::err(cr.error());
    auto now_res = this->now();
    if (!now_res) return v37::Result<v37::Hash>::err(now_res.error());
    return with_study<v37::Hash>(
        state, *tx, now_res.value(), event,
        [&](const kb::holdout::Study& s) { return s.roster_key(batch); });
}

v37::Result<releases::Plan> Service::prepare_release(
    Actor actor,
    const releases::Request& r,
    const releases::Batch* batch) const {
    auto op = this->release_operation(actor, r, batch, std::nullopt);
    if (!op) return v37::Result<releases::Plan>::err(op.error());
    return v37::Result<releases::Plan>::ok(std::move(op.value().first));
}

v37::Result<releases::Receipt> Service::commit_release(
    Actor actor,
    const releases::Request& r,
    const releases::Batch* batch,
    std::string_view saved) const {
    auto op = this->release_operation(actor, r, batch, saved);
    if (!op) return v37::Result<releases::Receipt>::err(op.error());
    if (!op.value().second.has_value()) {
        return v37::Result<releases::Receipt>::err("NEED_EVIDENCE");
    }
    return v37::Result<releases::Receipt>::ok(std::move(*op.value().second));
}

v37::Result<std::pair<releases::Plan, std::optional<releases::Receipt>>> Service::release_operation(
    Actor actor,
    const releases::Request& r,
    const releases::Batch* batch,
    std::optional<std::string_view> saved) const {
    using Ret = v37::Result<std::pair<releases::Plan, std::optional<releases::Receipt>>>;
    if (actor != W) return Ret::err("DENIED");

    auto opened_book = BookWriter::open(*this);
    if (!opened_book) return Ret::err(opened_book.error());
    auto& [writer, book] = opened_book.value();

    const std::string& project = r.project.value;
    auto checked = release_checked<std::optional<incremental::ShadowImpact>>(
        *this, actor, project,
        [&]() -> v37::Result<std::optional<incremental::ShadowImpact>> {
            if (r.change.kind == releases::Change::Kind::Publish) {
                auto ci = this->candidate_impact(actor, project, r.revision, r.change.event, r.request);
                if (!ci) return v37::Result<std::optional<incremental::ShadowImpact>>::err(ci.error());
                return v37::Result<std::optional<incremental::ShadowImpact>>::ok(std::move(ci.value()));
            }
            return v37::Result<std::optional<incremental::ShadowImpact>>::ok(std::nullopt);
        });
    if (!checked) return Ret::err(checked.error());
    const auto& [tx, state, impact_opt] = checked.value();

    if (auto cr = check_request(state, r); !cr) return Ret::err(cr.error());
    auto acc_res = state.policy.access_for(W);
    if (!acc_res) return Ret::err(acc_res.error());
    const Access* a = acc_res.value();

    auto now_res = this->now();
    if (!now_res) return Ret::err(now_res.error());
    const v37::Time now = std::move(now_res.value());

    auto input_res = digest_json(Json::array({
        releases::to_json(r),
        batch ? kb::holdout::to_json(*batch) : Json::null(),
        saved.has_value() ? Json(sha256_hex(*saved)) : Json::null(),
    }));
    if (!input_res) return Ret::err(input_res.error());
    const v37::Hash input = std::move(input_res.value());

    const BookRecord* retry = nullptr;
    for (const auto& rec : book.records) {
        if (rec.receipt.project == r.project && rec.receipt.request == r.request) {
            retry = &rec;
            break;
        }
    }
    if (retry) {
        if (retry->input != input) return Ret::err("ID_REUSE");
    } else if (r.parent.value != static_cast<uint64_t>(book.records.size())) {
        return Ret::err("STALE_BASE");
    }

    releases::Entry entry;
    std::vector<uint8_t> report;
    Json shadow;

    if (r.change.kind == releases::Change::Kind::Publish) {
        if (!impact_opt.has_value() || !batch) return Ret::err("NEED_EVIDENCE");
        const auto& impact = *impact_opt;
        if (impact.withdrawn || impact.edge.mode != v37::UseMode::Premise) {
            return Ret::err("RECHECK_REQUIRED");
        }
        auto eval_res = with_study<std::pair<releases::Entry, std::vector<uint8_t>>>(
            state, *tx, now, r.change.event,
            [&](const kb::holdout::Study& s) {
                return kb::releases::evaluate(s, *batch, saved, r.reviewer, r.change.audience);
            });
        if (!eval_res) return Ret::err(eval_res.error());
        entry = std::move(eval_res.value().first);
        report = std::move(eval_res.value().second);

        if (impact.shadow != entry.shadow ||
            impact.edge.claim_id != entry.claim.id ||
            impact.edge.version != entry.claim.version) {
            return Ret::err("RECHECK_REQUIRED");
        }
        if (!retry && book.last(entry.claim.id, entry.claim.version) != nullptr) {
            return Ret::err("ID_REUSE");
        }
        shadow = incremental::to_json(impact);
    } else {
        if (batch != nullptr || (saved.has_value() && !saved->empty())) {
            return Ret::err("INVALID_WIRE");
        }
        v37::Scope sc = make_empty_scope(state);
        if (auto v = v37::validate(r.change.reason, sc); !v) return Ret::err(v.error());

        size_t limit = std::min<size_t>(static_cast<size_t>(r.parent.value), book.records.size());
        const BookRecord* original = nullptr;
        for (size_t i = limit; i-- > 0;) {
            const auto& rec = book.records[i];
            if (rec.receipt.project == r.project &&
                rec.receipt.claim == r.change.claim &&
                rec.receipt.version == r.change.version) {
                original = &rec;
                break;
            }
        }
        if (!original) return Ret::err("NEED_EVIDENCE");
        if (original->receipt.withdrawn) return Ret::err("RECHECK_REQUIRED");

        auto e_res = kb::releases::entry_from_json(kb::releases::to_json(original->entry));
        if (!e_res) return Ret::err("CORRUPT_INDEX");
        entry = std::move(e_res.value());
        if (auto rc = r.reviewer.check(sc, {entry.claim.owner.value}); !rc) {
            return Ret::err(rc.error());
        }
        shadow = v37::to_json(original->receipt.binding);
    }

    Json parent_binding = Json::null();
    if (r.parent.value > 0) {
        size_t pidx = static_cast<size_t>(r.parent.value - 1);
        if (pidx >= book.records.size()) return Ret::err("STALE_BASE");
        parent_binding = v37::to_json(book.records[pidx].receipt.binding);
    }

    Json statement = Json::array({
        Json("kaiwu.release.v1"),
        releases::to_json(r),
        v37::to_json(state.project.pin_hash),
        v37::to_json(state.policy.epoch),
        kb::releases::to_json(entry),
        shadow,
        std::move(parent_binding),
    });
    auto binding_res = digest_json(statement);
    if (!binding_res) return Ret::err(binding_res.error());

    releases::Plan plan{std::move(binding_res.value()), std::move(entry), std::move(report), std::move(shadow)};

    if (!saved.has_value()) {
        return Ret::ok({std::move(plan), std::nullopt});
    }
    if (!contains_id(a->permissions, releases::approval_grant(plan.binding).value)) {
        return Ret::err("DENIED");
    }
    if (retry) {
        if (retry->receipt.binding != plan.binding) return Ret::err("RECHECK_REQUIRED");
        return Ret::ok({std::move(plan), retry->receipt});
    }

    bool ref_reused = std::any_of(book.records.begin(), book.records.end(), [&](const BookRecord& v) {
        return v.receipt.reviewer.reference == r.reviewer.reference;
    });
    if (ref_reused) return Ret::err("ID_REUSE");

    bool withdrawn = (r.change.kind == releases::Change::Kind::Withdraw);
    releases::Receipt receipt{
        r.project,
        r.request,
        r.revision,
        r.reviewer,
        plan.binding,
        v37::Nat{r.parent.value + 1},
        std::max(book.epoch(), state.policy.epoch),
        now,
        plan.entry.claim.id,
        plan.entry.claim.version,
        withdrawn,
        0,
        0,
        0,
    };

    if (withdrawn) {
        if (auto inv = book.invalidate(receipt); !inv) return Ret::err(inv.error());
    }
    v37::Scope sc = make_empty_scope(state);
    if (auto v = detail::validate_many(sc, receipt.sequence, receipt.epoch); !v) {
        return Ret::err(v.error());
    }

    auto saved_entry_res = kb::releases::entry_from_json(kb::releases::to_json(plan.entry));
    if (!saved_entry_res) return Ret::err("CORRUPT_INDEX");
    releases::Entry saved_entry = std::move(saved_entry_res.value());
    if (withdrawn) {
        saved_entry.claim.status = v37::ClaimStatus::Revoked;
        saved_entry.claim.revoked_at = receipt.at;
    } else {
        saved_entry.claim.status = v37::ClaimStatus::Published;
    }

    if (!is_valid_utf8(plan.report.data(), plan.report.size())) {
        return Ret::err("INVALID_WIRE");
    }

    book.records.push_back(BookRecord{
        receipt,
        input,
        std::move(statement),
        std::move(saved_entry),
        std::string(bytes_to_sv(plan.report)),
        plan.shadow,
    });

    auto now2 = this->now();
    if (!now2) return Ret::err(now2.error());
    if (auto lv = check_live(state, now2.value()); !lv) return Ret::err(lv.error());
    if (auto sv = writer.save(book); !sv) return Ret::err(sv.error());

    return Ret::ok({std::move(plan), std::move(receipt)});
}

v37::Result<Json> Service::release_history(Actor actor, std::string_view project) const {
    auto ctx_res = open_verified_history(*this, actor, project);
    if (!ctx_res) return v37::Result<Json>::err(ctx_res.error());
    const auto& ctx = ctx_res.value();

    Json::Array history;
    for (const auto& row : ctx.book.records) {
        if (row.receipt.project.value != project) continue;
        Json counts = Json::null();
        if (!row.receipt.withdrawn) {
            auto review = kaiwu::base::try_parse_json(row.report);
            if (!review.has_value()) return v37::Result<Json>::err("CORRUPT_INDEX");
            const Json* real_j = review->get("real");
            const Json* synth_j = review->get("synthetic");
            counts = Json::object({
                {"real", (real_j && real_j->get("total")) ? *real_j->get("total") : Json::null()},
                {"synthetic", (synth_j && synth_j->get("total")) ? *synth_j->get("total") : Json::null()},
            });
        }
        history.push_back(Json::object({
            {"receipt", releases::to_json(row.receipt)},
            {"entry", kb::releases::to_json(row.entry)},
            {"shadow", row.shadow},
            {"counts", std::move(counts)},
        }));
    }

    Json::Array jobs;
    bool can_export = contains_action(ctx.access->actions, v37::Action::RequestExport);
    for (const auto& j : ctx.book.jobs) {
        if (j.output.project.value == project &&
            contains_id(ctx.access->targets, j.output.member.value) &&
            can_export) {
            jobs.push_back(job_to_json(j));
        }
    }

    return v37::Result<Json>::ok(Json::object({
        {"sequence", Json(static_cast<uint64_t>(ctx.book.records.size()))},
        {"epoch", v37::to_json(ctx.book.epoch())},
        {"history", Json(std::move(history))},
        {"jobs", Json(std::move(jobs))},
    }));
}

v37::Result<releases::Manifest> Service::release_manifest(
    Actor actor,
    std::string_view project) const {
    auto ctx_res = open_verified_history(*this, actor, project);
    if (!ctx_res) return v37::Result<releases::Manifest>::err(ctx_res.error());
    const auto& ctx = ctx_res.value();

    std::string now_inst = kb::detail::normalize_utc_instant(ctx.now.value);
    auto all_permitted = [](const std::vector<v37::Id>& refs, const std::vector<v37::Id>& granted) {
        return std::all_of(refs.begin(), refs.end(),
                           [&](const v37::Id& v) { return contains_id(granted, v.value); });
    };

    std::vector<v37::KnowledgeClaim> claims;
    for (const auto& row : ctx.book.records) {
        const auto& c = row.entry.claim;
        const BookRecord* latest = ctx.book.last(c.id, c.version);
        bool active_ok = !row.receipt.withdrawn &&
                         contains_id(c.audience, ctx.state.policy.project_id.value) &&
                         latest != nullptr && !latest->receipt.withdrawn &&
                         now_inst >= kb::detail::normalize_utc_instant(c.valid_from.value) &&
                         (!c.valid_to.has_value() ||
                          now_inst < kb::detail::normalize_utc_instant(c.valid_to->value));
        if (!active_ok) continue;

        if (c.scope != ctx.state.policy.project_id &&
            (!contains_id(ctx.access->permissions, c.scope.value) ||
             !all_permitted(c.source_refs, ctx.access->origins) ||
             !all_permitted(c.positive_refs, ctx.access->evidence) ||
             !all_permitted(c.negative_refs, ctx.access->evidence))) {
            continue;
        }
        claims.push_back(c);
    }

    return v37::Result<releases::Manifest>::ok(releases::Manifest{
        v37::Nat{static_cast<uint64_t>(ctx.book.records.size())},
        ctx.book.epoch(),
        std::move(claims),
    });
}

v37::Result<void> Service::begin_output(Actor actor, const releases::Output& out) const {
    return output_boundary_impl(*this, actor, out, std::nullopt);
}

v37::Result<void> Service::finish_output(
    Actor actor,
    const releases::Output& out,
    std::string_view bytes) const {
    if (bytes.empty()) return v37::Result<void>::err("NEED_EVIDENCE");
    return output_boundary_impl(*this, actor, out, v37::Hash{sha256_hex(bytes)});
}

v37::Result<void> Service::with_batch_provider_impl(
    Actor actor,
    std::string_view project,
    v37::Rev base,
    const std::function<v37::Result<void>(
        const v37::Scope&,
        const Access&,
        v37::Nat,
        const std::filesystem::path&,
        const std::function<v37::Result<void>(const v37::Id&, const v37::Hash*)>&)>& run) const {
    if (actor != W) return v37::Result<void>::err("DENIED");

    bool tracked = false;
    {
        auto first = this->open(project);
        if (!first) return v37::Result<void>::err(first.error());
        const auto& st = first.value().second;
        if (!st.graphic.has_value()) return v37::Result<void>::err("NEED_EVIDENCE");
        auto h = st.graphic->head(st);
        if (!h) return v37::Result<void>::err(h.error());
        tracked = !h.value()->catalog.pin.uses.empty();
    }

    std::optional<std::pair<BookWriter, Book>> journal;
    if (tracked) {
        auto bw = BookWriter::open(*this);
        if (!bw) return v37::Result<void>::err(bw.error());
        journal.emplace(std::move(bw.value()));
    }

    auto opened = this->open(project);
    if (!opened) return v37::Result<void>::err(opened.error());
    const auto& state = opened.value().second;

    auto acc_res = state.policy.access_for(actor);
    if (!acc_res) return v37::Result<void>::err(acc_res.error());
    const Access* access = acc_res.value();

    auto now_res = this->now();
    if (!now_res) return v37::Result<void>::err(now_res.error());

    auto chk = detail::incremental_checked(state, actor, base, now_res.value(), false);
    if (!chk) return v37::Result<void>::err(chk.error());
    const auto& [head, graph] = chk.value();

    if (tracked != !graph.uses.empty()) {
        return v37::Result<void>::err("RECHECK_REQUIRED");
    }

    v37::Scope scope = detail::make_scope(
        project, base.value, state.eu,
        [access](v37::Purpose p, std::string_view r) { return access->allows(p, r); });

    auto reg_fn = [&](const v37::Id& request, const v37::Hash* hash) -> v37::Result<void> {
        if (!journal.has_value()) return v37::Result<void>::ok();
        const auto& boards = head->document.project.boards;
        if (boards.empty()) return v37::Result<void>::err("NEED_EVIDENCE");
        for (const auto& board : boards) {
            auto job_h = digest_json(Json::array({
                Json("batch.output.v1"),
                v37::to_json(request),
                v37::to_json(board.id),
            }));
            if (!job_h) return v37::Result<void>::err(job_h.error());
            releases::Output out{
                graph.project,
                base,
                graph.pin,
                v37::Id{"batch-" + job_h.value().value},
                board.id,
                false,
            };
            std::optional<v37::Hash> opt_h = hash ? std::optional<v37::Hash>(*hash) : std::nullopt;
            if (auto sv = save_output_impl(
                    *this, journal->first, journal->second, state, graph, out, std::move(opt_h));
                !sv) {
                return sv;
            }
        }
        return v37::Result<void>::ok();
    };

    auto parent = root_.parent_path();
    if (parent.empty()) return v37::Result<void>::err("STORE_IO");
    return run(scope, *access, state.policy.epoch, parent, reg_fn);
}

v37::Result<Json> Service::knowledge_metrics(
    Actor actor,
    std::string_view project,
    v37::Rev rev) const {
    return this->read_metrics(actor, project, rev, std::nullopt);
}

v37::Result<Json> Service::check_metric_recovery(
    Actor actor,
    std::string_view project,
    v37::Rev rev,
    const v37::Hash& backup,
    const v37::Hash& index,
    std::string_view bytes) const {
    if (actor != W || index.value != sha256_hex(bytes)) {
        return v37::Result<Json>::err("DENIED");
    }
    auto parsed = kaiwu::base::try_parse_json(bytes);
    if (!parsed.has_value()) return v37::Result<Json>::err("CORRUPT_INDEX");
    const Json& view = *parsed;

    auto field_eq = [&](std::string_view k, const Json& expected) {
        const Json* p = view.get(k);
        return p != nullptr && *p == expected;
    };
    if (!field_eq("kind", Json("kaiwu-recovery-v1")) ||
        !field_eq("projectId", Json(project)) ||
        !field_eq("backupSha256", Json(backup.value)) ||
        !field_eq("mode", Json("read-only")) ||
        !field_eq("dispatch", Json(false)) ||
        !field_eq("release", Json(false))) {
        return v37::Result<Json>::err("DENIED");
    }
    auto ag = releases::metrics::archive_grant(project, backup, index);
    if (!ag) return v37::Result<Json>::err(ag.error());
    return this->read_metrics(
        actor, project, rev, std::make_pair(std::move(ag.value()), std::move(*parsed)));
}

v37::Result<Json> Service::read_metrics(
    Actor actor,
    std::string_view project,
    v37::Rev rev,
    std::optional<std::pair<v37::Id, Json>> archive) const {
    if (actor != W) return v37::Result<Json>::err("DENIED");

    {
        auto first = this->open(project);
        if (!first) return v37::Result<Json>::err(first.error());
        auto n = this->now();
        if (!n) return v37::Result<Json>::err(n.error());
        if (auto auth = authorize_metrics(first.value().second, rev, n.value()); !auth) {
            return v37::Result<Json>::err(auth.error());
        }
    }

    auto view_res = this->release_history(actor, project);
    if (!view_res) return v37::Result<Json>::err(view_res.error());
    const Json& view = view_res.value();

    // Reacquire in K10 order: knowledge-v1 lock before project lock.
    auto opened_book = BookWriter::open(*this);
    if (!opened_book) return v37::Result<Json>::err(opened_book.error());
    const auto& book = opened_book.value().second;

    auto opened = this->open(project);
    if (!opened) return v37::Result<Json>::err(opened.error());
    const auto& state = opened.value().second;

    auto now_res = this->now();
    if (!now_res) return v37::Result<Json>::err(now_res.error());
    const v37::Time& now = now_res.value();
    if (auto auth = authorize_metrics(state, rev, now); !auth) {
        return v37::Result<Json>::err(auth.error());
    }

    auto acc_res = state.policy.access_for(W);
    if (!acc_res) return v37::Result<Json>::err(acc_res.error());
    const Access* access = acc_res.value();
    auto permitted = [access](const v37::Id& id) {
        return contains_id(access->permissions, id.value);
    };

    std::vector<const BookRecord*> records;
    for (const auto& rec : book.records) {
        if (rec.receipt.project.value == project) records.push_back(&rec);
    }

    const Json* hist_j = view.get("history");
    if (!hist_j || !hist_j->is_array()) return v37::Result<Json>::err("CORRUPT_INDEX");
    const auto& history = hist_j->as_array();
    if (history.size() != records.size()) {
        return v37::Result<Json>::err("RECHECK_REQUIRED");
    }
    for (size_t i = 0; i < history.size(); ++i) {
        const Json* hr = history[i].get("receipt");
        const Json* he = history[i].get("entry");
        if (!hr || *hr != releases::to_json(records[i]->receipt) ||
            !he || *he != kb::releases::to_json(records[i]->entry)) {
            return v37::Result<Json>::err("RECHECK_REQUIRED");
        }
    }

    Json::Array trace;
    if (archive.has_value()) {
        const auto& [grant, idx] = *archive;
        if (!permitted(grant)) return v37::Result<Json>::err("DENIED");
        const Json* kb_j = idx.get("knowledge");
        const Json* kb_hist = kb_j ? kb_j->get("history") : nullptr;
        if (!kb_hist || *kb_hist != *hist_j) {
            return v37::Result<Json>::err("RECHECK_REQUIRED");
        }
        const Json* revs_j = idx.get("revisions");
        if (!revs_j || !revs_j->is_array() || revs_j->as_array().empty()) {
            return v37::Result<Json>::err("NEED_EVIDENCE");
        }
        for (const auto& item : revs_j->as_array()) {
            const Json* rev_field = item.get("revision");
            if (!rev_field) return v37::Result<Json>::err("CORRUPT_INDEX");
            auto rev_parsed = v37::from_wire_json<v37::Rev>(*rev_field);
            if (!rev_parsed) return v37::Result<Json>::err("CORRUPT_INDEX");
            const Json* pin_field = item.get("pinHash");
            Json pin_val = pin_field ? *pin_field : Json::null();
            if (auto vr = verify_revision_pin(state, rev_parsed.value(), pin_val, now); !vr) {
                return v37::Result<Json>::err(vr.error());
            }
            trace.push_back(Json::object({
                {"revision", v37::to_json(rev_parsed.value())},
                {"pinHash", std::move(pin_val)},
            }));
        }
    }

    v37::Scope empty_sc = make_empty_scope(state);
    Json::Array versions;
    for (const BookRecord* row : records) {
        if (row->receipt.withdrawn) continue;
        const auto& r = row->receipt;
        const BookRecord* latest = book.last(r.claim, r.version);
        const BookRecord* stop = (latest && latest->receipt.withdrawn) ? latest : nullptr;
        const releases::Receipt* withdrawn = stop ? &stop->receipt : nullptr;

        auto vg = releases::metrics::version_grant(r, withdrawn);
        if (!vg) return v37::Result<Json>::err(vg.error());
        bool allow_row = permitted(vg.value()) &&
                         permitted(releases::roster_grant(row->entry.roster)) &&
                         permitted(releases::approval_grant(r.binding)) &&
                         (!withdrawn || permitted(releases::approval_grant(withdrawn->binding)));
        if (!allow_row) {
            if (archive.has_value()) return v37::Result<Json>::err("DENIED");
            continue;
        }

        for (const BookRecord* rec : {row, stop}) {
            if (!rec) continue;
            Json pin_val = (rec->statement.is_array() && rec->statement.as_array().size() > 2)
                               ? rec->statement[2]
                               : Json::null();
            if (auto vr = verify_revision_pin(state, rec->receipt.revision, pin_val, now); !vr) {
                return v37::Result<Json>::err(vr.error());
            }
            if (auto rc = rec->receipt.reviewer.check(empty_sc, {row->entry.claim.owner.value}); !rc) {
                return v37::Result<Json>::err(rc.error());
            }
        }

        if (stop &&
            (stop->receipt.project != r.project ||
             stop->shadow != v37::to_json(r.binding) ||
             stop->entry.report_hash != row->entry.report_hash)) {
            return v37::Result<Json>::err("CORRUPT_INDEX");
        }

        auto rev_parsed = kaiwu::base::try_parse_json(row->report);
        if (!rev_parsed.has_value()) return v37::Result<Json>::err("CORRUPT_INDEX");
        const Json& review = *rev_parsed;
        const Json* r_roster = review.get("roster");
        const Json* r_base = review.get("baseline");
        const Json* r_cand = review.get("candidate");
        const Json* r_blk = review.get("blockers");
        if (!r_roster || *r_roster != Json(row->entry.roster.value) ||
            !r_base || *r_base != Json(row->entry.baseline.value) ||
            !r_cand || *r_cand != Json(row->entry.shadow.value) ||
            !r_blk || *r_blk != Json::array()) {
            return v37::Result<Json>::err("CORRUPT_INDEX");
        }

        auto sample_res = read_cohort(*this, state, *access, *row);
        if (!sample_res) return v37::Result<Json>::err(sample_res.error());
        const auto& sample = sample_res.value();

        auto field_res = kb::metrics::field(sample ? &*sample : nullptr, now, empty_sc);
        if (!field_res) return v37::Result<Json>::err(field_res.error());
        auto holdout_res = kb::metrics::holdout(review, r.binding);
        if (!holdout_res) return v37::Result<Json>::err(holdout_res.error());

        Json wd_json = withdrawn
            ? Json::object({
                  {"sequence", v37::to_json(withdrawn->sequence)},
                  {"epoch", v37::to_json(withdrawn->epoch)},
                  {"review", v37::to_json(withdrawn->reviewer.reference)},
                  {"binding", v37::to_json(withdrawn->binding)},
                  {"pending", Json(static_cast<uint64_t>(withdrawn->affected_pending))},
                  {"delivered", Json(static_cast<uint64_t>(withdrawn->delivered_advisories))},
                  {"hints", Json(static_cast<uint64_t>(withdrawn->historical_hints))},
              })
            : Json::null();

        versions.push_back(Json::object({
            {"claim", v37::to_json(r.claim)},
            {"version", v37::to_json(r.version)},
            {"revision", v37::to_json(r.revision)},
            {"binding", v37::to_json(r.binding)},
            {"baseline", v37::to_json(row->entry.baseline)},
            {"candidate", v37::to_json(row->entry.shadow)},
            {"report", v37::to_json(row->entry.report_hash)},
            {"review", v37::to_json(r.reviewer.reference)},
            {"fieldReview", sample ? v37::to_json(sample->reviewer.reference) : Json::null()},
            {"withdrawal", std::move(wd_json)},
            {"field", std::move(field_res.value())},
            {"holdout", std::move(holdout_res.value())},
        }));
    }

    return v37::Result<Json>::ok(Json::object({
        {"projectId", Json(project)},
        {"revision", v37::to_json(rev)},
        {"versions", Json(std::move(versions))},
        {"trace", Json(std::move(trace))},
    }));
}

} // namespace kaiwu::project
