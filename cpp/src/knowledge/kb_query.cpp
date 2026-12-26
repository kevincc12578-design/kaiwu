#include "knowledge/knowledge.hpp"
#include "knowledge/time_util.hpp"

#include "contracts/hash.hpp"

#include <algorithm>
#include <map>
#include <set>
#include <tuple>

namespace kaiwu::knowledge::query {

namespace {

using kaiwu::base::Json;
using namespace kaiwu::knowledge::detail;

v37::Hash digest_json_val(const Json& v) {
    std::string h = kaiwu::contracts::hash_canonical_value(v);
    if (h.rfind("sha256:", 0) == 0) {
        h.erase(0, 7);
    }
    return v37::Hash{std::move(h)};
}

std::set<std::string> tokenize(std::string_view s) {
    std::set<std::string> set;
    std::vector<uint32_t> word;

    auto flush_word = [&]() {
        if (word.empty()) return;
        size_t i = 0;
        while (i < word.size()) {
            bool ascii = word[i] < 0x80;
            size_t j = i + 1;
            while (j < word.size() && (word[j] < 0x80) == ascii) {
                ++j;
            }
            size_t run_len = j - i;
            if (ascii || run_len == 1) {
                std::string tok;
                for (size_t k = i; k < j; ++k) {
                    uint32_t cp = word[k];
                    if (cp >= 'A' && cp <= 'Z') cp += ('a' - 'A');
                    append_utf8_char(tok, cp);
                }
                set.insert(std::move(tok));
            } else {
                for (size_t k = i; k + 1 < j; ++k) {
                    std::string bi;
                    append_utf8_char(bi, word[k]);
                    append_utf8_char(bi, word[k + 1]);
                    set.insert(std::move(bi));
                }
            }
            i = j;
        }
        word.clear();
    };

    size_t pos = 0;
    uint32_t cp = 0;
    while (decode_utf8_char(s, pos, cp)) {
        if (is_unicode_alphanumeric(cp)) {
            word.push_back(cp);
        } else {
            flush_word();
        }
    }
    flush_word();
    return set;
}

using RowKey = std::pair<uint8_t, std::string>;

struct EphemeralIndex {
    std::vector<std::pair<RowKey, Hit>> rows;
    std::map<std::string, std::vector<std::pair<size_t, bool>>> postings;

    void add(RowKey key, Hit hit, const Entry& entry) {
        std::set<std::string> tags;
        for (std::string_view t : entry.tags) {
            auto toks = tokenize(t);
            tags.insert(toks.begin(), toks.end());
        }
        if (entry.source_kind == Entry::SourceKind::Claim && entry.claim) {
            auto toks = tokenize(entry.claim->domain.value);
            tags.insert(toks.begin(), toks.end());
        } else if (entry.source_kind == Entry::SourceKind::Incident && entry.incident) {
            for (std::string_view part : {
                     std::string_view(entry.incident->incident.domain),
                     std::string_view(entry.incident->pattern.code),
                     std::string_view(entry.incident->incident.assertion_id),
                 }) {
                auto toks = tokenize(part);
                tags.insert(toks.begin(), toks.end());
            }
        }
        std::set<std::string> text = tokenize(entry.text);
        std::set<std::string> all = tags;
        all.insert(text.begin(), text.end());
        size_t row_idx = rows.size();
        for (const auto& term : all) {
            postings[term].emplace_back(row_idx, tags.count(term) > 0);
        }
        rows.emplace_back(std::move(key), std::move(hit));
    }

    std::vector<Hit> rank(std::string_view query_text) {
        std::vector<std::pair<size_t, size_t>> scores(rows.size(), {0, 0});
        for (const auto& tok : tokenize(query_text)) {
            auto it = postings.find(tok);
            if (it != postings.end()) {
                for (auto [row, is_tag] : it->second) {
                    if (is_tag) scores[row].first += 1;
                    else scores[row].second += 1;
                }
            }
        }
        bool empty_query = trim_unicode(query_text).empty();
        struct RankedItem {
            size_t score;
            bool other;
            bool has_pending;
            RowKey key;
            Hit hit;
        };
        std::vector<RankedItem> ranked;
        for (size_t i = 0; i < rows.size(); ++i) {
            auto [tag_hits, word_hits] = scores[i];
            if (tag_hits + word_hits == 0 && !empty_query) {
                continue;
            }
            auto& [key, hit] = rows[i];
            bool other = (!hit.reasons.empty() && hit.reasons[0] == Reason::SimilarObject);
            if (tag_hits > 0) hit.reasons.push_back(Reason::Tag);
            if (word_hits > 0) hit.reasons.push_back(Reason::FullText);
            bool has_pending = !hit.pending.empty();
            ranked.push_back(RankedItem{
                tag_hits * 3 + word_hits,
                other,
                has_pending,
                std::move(key),
                std::move(hit),
            });
        }
        std::sort(ranked.begin(), ranked.end(), [](const RankedItem& a, const RankedItem& b) {
            if (a.score != b.score) return a.score > b.score; // Reverse(tags*3 + words)
            if (a.other != b.other) return a.other < b.other;
            if (a.has_pending != b.has_pending) return a.has_pending < b.has_pending;
            return a.key < b.key;
        });
        std::vector<Hit> out;
        out.reserve(ranked.size());
        for (auto& item : ranked) {
            out.push_back(std::move(item.hit));
        }
        return out;
    }
};

v37::Result<void> check_snapshot(const Snapshot& s, const Access& a, const Request& q) {
    if (!s.project || !s.pin || !s.claims || !a.scope || !a.now || !a.object || !a.purpose) {
        return v37::Result<void>::err("DENIED");
    }
    if (auto r = validate_request(q, *a.scope); !r.is_ok()) return r;
    if (q.object_id != *a.object || trim_unicode(a.family).empty()) {
        return v37::Result<void>::err("DENIED");
    }
    if (auto r = v37::validate(*a.purpose, *a.scope); !r.is_ok()) return r;
    if (auto r = v37::validate(s.project->identity, *a.scope); !r.is_ok()) return r;
    if (auto r = v37::validate(*a.now, *a.scope); !r.is_ok()) return r;
    if (auto r = v37::validate(*s.pin, *a.scope); !r.is_ok()) return r;

    Json::Array claims_arr;
    claims_arr.reserve(s.claims->size());
    for (const auto& c : *s.claims) claims_arr.push_back(v37::to_json(c));
    if (s.pin->epoch != a.epoch ||
        s.pin->input_root != s.project->identity.input_root ||
        digest_json_val(v37::to_json(*s.pin)) != s.project->pin_hash ||
        digest_json_val(Json(std::move(claims_arr))) != s.pin->kb_root) {
        return v37::Result<void>::err("RECHECK_REQUIRED");
    }
    return v37::Result<void>::ok();
}

std::optional<std::vector<Pending>> check_requirements(Facts required, Facts actual) {
    std::vector<Pending> pending;
    struct Pair {
        std::optional<std::string_view> need;
        std::optional<std::string_view> fact;
        Pending reason;
    };
    Pair checks[3] = {
        {required.font, actual.font, Pending::Font},
        {required.channel, actual.channel, Pending::Channel},
        {required.model, actual.model, Pending::Model},
    };
    for (const auto& c : checks) {
        if (c.need.has_value()) {
            bool has_fact = c.fact.has_value() && !trim_unicode(*c.fact).empty();
            if (has_fact) {
                if (*c.fact != *c.need) return std::nullopt;
            } else {
                pending.push_back(c.reason);
            }
        }
    }
    return pending;
}

std::optional<Hit> check_eligible(
    const Entry& entry,
    const Access& a,
    const v37::Hash& pin_hash,
    const std::map<std::string_view, const v37::KnowledgeClaim*>& pinned,
    const std::map<std::string_view, const v37::KnowledgeUse*>& uses) {
    if (entry.project != a.scope->project_id ||
        entry.target != a.object->value ||
        entry.purpose != a.purpose->value ||
        !a.permits ||
        !a.permits(entry)) {
        return std::nullopt;
    }
    auto pending_opt = check_requirements(entry.requires_facts, a.facts);
    if (!pending_opt.has_value()) return std::nullopt;
    std::vector<Pending> pending = std::move(*pending_opt);

    if (entry.source_kind == Entry::SourceKind::Claim) {
        const auto* c = entry.claim;
        if (!c) return std::nullopt;
        auto pit = pinned.find(c->id.value);
        if (pit == pinned.end() || pit->second != c) return std::nullopt;
        if (c->status != v37::ClaimStatus::Published) return std::nullopt;
        if (!v37::validate(*c, *a.scope).is_ok()) return std::nullopt;
        std::string now_s = normalize_utc_instant(a.now->value);
        if (now_s < normalize_utc_instant(c->valid_from.value)) return std::nullopt;
        if (c->valid_to.has_value() && now_s >= normalize_utc_instant(c->valid_to->value)) {
            return std::nullopt;
        }
        v37::UseMode mode = v37::UseMode::Hint;
        auto uit = uses.find(c->id.value);
        if (uit != uses.end()) {
            const auto* u = uit->second;
            if (u->version != c->version) return std::nullopt;
            if (u->mode == v37::UseMode::Premise && c->kind == v37::ClaimKind::Hint) {
                return std::nullopt;
            }
            mode = u->mode;
        }
        auto cond_when = a.condition ? a.condition(c->when) : std::nullopt;
        if (cond_when.has_value() && !(*cond_when)) return std::nullopt;
        if (!cond_when.has_value()) pending.push_back(Pending::Condition);
        for (const auto& exc : c->exceptions) {
            auto cond_exc = a.condition ? a.condition(exc) : std::nullopt;
            if (cond_exc.has_value() && *cond_exc) return std::nullopt;
            if (!cond_exc.has_value() &&
                std::find(pending.begin(), pending.end(), Pending::Exception) == pending.end()) {
                pending.push_back(Pending::Exception);
            }
        }
        Citation cit;
        cit.type = Citation::Type::Claim;
        cit.claim_id = c->id;
        cit.version = c->version;
        cit.kind = c->kind;
        cit.mode = mode;
        return Hit{std::move(cit), {Reason::Object}, std::move(pending)};
    } else {
        const auto* row = entry.incident;
        if (!row) return std::nullopt;
        const auto& e = row->incident;
        if (e.scope != a.scope->project_id ||
            e.project_rev > a.scope->revision ||
            (e.project_rev == a.scope->revision && e.pin_hash != pin_hash.value) ||
            row->pattern.version_family != a.family ||
            !a.scope->authorize ||
            !a.scope->authorize(v37::Purpose::Evidence, e.evidence_ref) ||
            !row->validate().is_ok()) {
            return std::nullopt;
        }
        Reason reason = (e.object_ref == a.object->value) ? Reason::Object : Reason::SimilarObject;
        Citation cit;
        cit.type = Citation::Type::Incident;
        cit.issue_id = e.issue_id;
        cit.event_id = e.event_id;
        cit.state = e.state;
        return Hit{std::move(cit), {reason}, std::move(pending)};
    }
}

} // namespace

v37::Result<void> validate_request(const Request& req, const v37::Scope& scope) {
    if (auto r = v37::validate(req.object_id, scope); !r.is_ok()) return r;
    if (utf8_char_count(req.text) > 512 || has_control_char(req.text)) {
        return v37::Result<void>::err("INVALID_WIRE");
    }
    return v37::Result<void>::ok();
}

Json to_json(const Request& req) {
    return Json::object({
        {"objectId", v37::to_json(req.object_id)},
        {"text", Json(req.text)},
    });
}

v37::Result<Request> request_from_json(const Json& j) {
    if (!j.is_object()) return v37::Result<Request>::err("INVALID_WIRE");
    const auto& obj = j.as_object();
    if (obj.size() != 2) return v37::Result<Request>::err("INVALID_WIRE");
    const Json* jid = obj.get("objectId");
    const Json* jtxt = obj.get("text");
    if (!jid || !jtxt) return v37::Result<Request>::err("INVALID_WIRE");
    auto id = v37::from_wire_json<v37::Id>(*jid);
    auto txt = jtxt->try_string();
    if (!id.is_ok() || !txt) return v37::Result<Request>::err("INVALID_WIRE");
    return v37::Result<Request>::ok(Request{std::move(id.value()), std::string(*txt)});
}

std::string_view to_string(Pending p) {
    switch (p) {
        case Pending::Font: return "FONT";
        case Pending::Channel: return "CHANNEL";
        case Pending::Model: return "MODEL";
        case Pending::Condition: return "CONDITION";
        case Pending::Exception: return "EXCEPTION";
    }
    return "CONDITION";
}

std::string_view to_string(Reason r) {
    switch (r) {
        case Reason::Object: return "OBJECT";
        case Reason::SimilarObject: return "SIMILAR_OBJECT";
        case Reason::Tag: return "TAG";
        case Reason::FullText: return "FULL_TEXT";
    }
    return "OBJECT";
}

Json to_json(Pending p) { return Json(to_string(p)); }
Json to_json(Reason r) { return Json(to_string(r)); }

Json to_json(const Citation& c) {
    if (c.type == Citation::Type::Claim) {
        return Json::object({
            {"type", Json("CLAIM")},
            {"claimId", v37::to_json(c.claim_id)},
            {"version", v37::to_json(c.version)},
            {"kind", v37::to_json(c.kind)},
            {"mode", v37::to_json(c.mode)},
        });
    }
    return Json::object({
        {"type", Json("INCIDENT")},
        {"issueId", Json(c.issue_id)},
        {"eventId", Json(c.event_id)},
        {"state", ledger::to_json(c.state)},
    });
}

Json to_json(const Hit& h) {
    Json::Array reasons;
    reasons.reserve(h.reasons.size());
    for (auto r : h.reasons) reasons.push_back(to_json(r));
    Json::Array pending;
    pending.reserve(h.pending.size());
    for (auto p : h.pending) pending.push_back(to_json(p));
    return Json::object({
        {"citation", to_json(h.citation)},
        {"reasons", Json(std::move(reasons))},
        {"pending", Json(std::move(pending))},
    });
}

v37::Result<Results> search(
    const Snapshot& s,
    const Access& a,
    const std::vector<Entry>& entries,
    const Request& q) {
    if (auto r = check_snapshot(s, a, q); !r.is_ok()) {
        return v37::Result<Results>::err(r.error());
    }
    std::map<std::string_view, const v37::KnowledgeClaim*> pinned;
    for (const auto& c : *s.claims) {
        pinned[c.id.value] = &c;
    }
    std::map<std::string_view, const v37::KnowledgeUse*> uses;
    for (const auto& u : s.pin->uses) {
        if (u.object_id == q.object_id) {
            uses[u.claim_id.value] = &u;
        }
    }

    EphemeralIndex index;
    std::vector<Hit> premises;
    std::set<RowKey> seen;
    for (const auto& entry : entries) {
        auto hit_opt = check_eligible(entry, a, s.project->pin_hash, pinned, uses);
        if (!hit_opt.has_value()) continue;
        Hit hit = std::move(*hit_opt);
        RowKey key;
        if (hit.citation.type == Citation::Type::Claim) {
            if (hit.citation.mode == v37::UseMode::Premise) {
                premises.push_back(hit);
            }
            key = RowKey{uint8_t{0}, hit.citation.claim_id.value};
        } else {
            key = RowKey{uint8_t{1}, hit.citation.issue_id};
        }
        if (!seen.insert(key).second) {
            return v37::Result<Results>::err("DUPLICATE_ID");
        }
        index.add(std::move(key), std::move(hit), entry);
    }

    Results out;
    out.ranked = index.rank(q.text);
    out.premises = std::move(premises);
    return v37::Result<Results>::ok(std::move(out));
}

} // namespace kaiwu::knowledge::query
