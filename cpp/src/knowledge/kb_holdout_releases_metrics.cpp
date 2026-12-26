#include "knowledge/knowledge.hpp"
#include "knowledge/time_util.hpp"

#include "base/fs_util.hpp"
#include "contracts/hash.hpp"

#include <algorithm>
#include <map>
#include <set>

namespace kaiwu::knowledge {

namespace {

using kaiwu::base::Json;
using namespace kaiwu::knowledge::detail;

v37::Hash digest_val(const Json& v) {
    std::string h = kaiwu::contracts::hash_canonical_value(v);
    if (h.rfind("sha256:", 0) == 0) h.erase(0, 7);
    return v37::Hash{std::move(h)};
}

bool eq_ignore_ascii_case(std::string_view a, std::string_view b) noexcept {
    if (a.size() != b.size()) return false;
    for (size_t i = 0; i < a.size(); ++i) {
        char ca = a[i];
        char cb = b[i];
        if (ca >= 'A' && ca <= 'Z') ca += ('a' - 'A');
        if (cb >= 'A' && cb <= 'Z') cb += ('a' - 'A');
        if (ca != cb) return false;
    }
    return true;
}

} // namespace

// ============================================================================
// holdout (K09)
// ============================================================================
namespace holdout {

std::string_view to_string(Group g) {
    switch (g) {
        case Group::OldPositive: return "OLD_POSITIVE";
        case Group::Original: return "ORIGINAL";
        case Group::Unseen: return "UNSEEN";
        case Group::OtherChannel: return "OTHER_CHANNEL";
    }
    return "UNSEEN";
}

std::string_view to_string(Label l) {
    switch (l) {
        case Label::Allow: return "ALLOW";
        case Label::Block: return "BLOCK";
        case Label::Unreviewed: return "UNREVIEWED";
    }
    return "UNREVIEWED";
}

Json to_json(Group g) { return Json(to_string(g)); }
Json to_json(Label l) { return Json(to_string(l)); }

Json to_json(const Lineage& l) {
    return Json::object({
        {"project", v37::to_json(l.project)},
        {"master", v37::to_json(l.master)},
        {"customer", v37::to_json(l.customer)},
        {"characterFamily", v37::to_json(l.character_family)},
        {"channel", v37::to_json(l.channel)},
    });
}

Json to_json(const Sample& s) {
    return Json::object({
        {"content", v37::to_json(s.content)},
        {"lineage", to_json(s.lineage)},
        {"group", to_json(s.group)},
        {"synthetic", Json(s.synthetic)},
        {"label", to_json(s.label)},
        {"probe", candidates::to_json(s.probe)},
    });
}

Json to_json(const Batch& b) {
    Json::Array dev;
    dev.reserve(b.development.size());
    for (const auto& l : b.development) dev.push_back(to_json(l));
    Json::Array samples;
    samples.reserve(b.samples.size());
    for (const auto& s : b.samples) samples.push_back(to_json(s));
    return Json::object({
        {"development", Json(std::move(dev))},
        {"samples", Json(std::move(samples))},
    });
}

std::optional<double> Counts::miss_rate() const noexcept {
    if (unreviewed == 0 && negatives > 0) {
        return static_cast<double>(missed) / static_cast<double>(negatives);
    }
    return std::nullopt;
}

std::optional<double> Counts::false_block_rate() const noexcept {
    if (unreviewed == 0 && positives > 0) {
        return static_cast<double>(false_blocks) / static_cast<double>(positives);
    }
    return std::nullopt;
}

Json to_json(const Counts& c) {
    auto mr = c.miss_rate();
    auto fbr = c.false_block_rate();
    return Json::object({
        {"positives", Json(static_cast<uint64_t>(c.positives))},
        {"negatives", Json(static_cast<uint64_t>(c.negatives))},
        {"missed", Json(static_cast<uint64_t>(c.missed))},
        {"falseBlocks", Json(static_cast<uint64_t>(c.false_blocks))},
        {"unreviewed", Json(static_cast<uint64_t>(c.unreviewed))},
        {"missRate", mr.has_value() ? Json(*mr) : Json::null()},
        {"falseBlockRate", fbr.has_value() ? Json(*fbr) : Json::null()},
    });
}

Json to_json(const Comparison& c) {
    return Json::object({
        {"baseline", to_json(c.baseline)},
        {"candidate", to_json(c.candidate)},
        {"regressions", Json(static_cast<uint64_t>(c.regressions))},
    });
}

Json to_json(const Summary& s) {
    Json::Object by_group;
    for (const auto& [k, v] : s.by_group) {
        by_group.emplace(std::string(to_string(k)), to_json(v));
    }
    Json::Object by_master;
    for (const auto& [k, v] : s.by_master) by_master.emplace(k, to_json(v));
    Json::Object by_project;
    for (const auto& [k, v] : s.by_project) by_project.emplace(k, to_json(v));
    Json::Object by_channel;
    for (const auto& [k, v] : s.by_channel) by_channel.emplace(k, to_json(v));
    Json::Array unseen_masters;
    for (const auto& m : s.unseen_masters) unseen_masters.push_back(Json(m));
    return Json::object({
        {"total", to_json(s.total)},
        {"byGroup", Json(std::move(by_group))},
        {"byMaster", Json(std::move(by_master))},
        {"byProject", Json(std::move(by_project))},
        {"byChannel", Json(std::move(by_channel))},
        {"unseenMasters", Json(std::move(unseen_masters))},
        {"unseenPositives", Json(static_cast<uint64_t>(s.unseen_positives))},
        {"unseenNegatives", Json(static_cast<uint64_t>(s.unseen_negatives))},
    });
}

Json to_json(const Row& r) {
    return Json::object({
        {"content", v37::to_json(r.content)},
        {"lineage", to_json(r.lineage)},
        {"group", to_json(r.group)},
        {"synthetic", Json(r.synthetic)},
        {"label", to_json(r.label)},
        {"baseline", candidates::to_json(r.baseline)},
        {"candidate", candidates::to_json(r.candidate)},
        {"regression", Json(r.regression)},
    });
}

Json to_json(const Review& r) {
    Json::Array rows;
    rows.reserve(r.rows.size());
    for (const auto& row : r.rows) rows.push_back(to_json(row));
    Json::Array blockers;
    blockers.reserve(r.blockers.size());
    for (const auto& b : r.blockers) blockers.push_back(Json(b));
    return Json::object({
        {"roster", v37::to_json(r.roster)},
        {"baseline", v37::to_json(r.baseline)},
        {"candidate", v37::to_json(r.candidate)},
        {"domain", v37::to_json(r.domain)},
        {"engine", v37::to_json(r.engine)},
        {"validator", v37::to_json(r.validator)},
        {"replay", Json(r.replay)},
        {"real", to_json(r.real)},
        {"synthetic", to_json(r.synthetic)},
        {"rows", Json(std::move(rows))},
        {"blockers", Json(std::move(blockers))},
    });
}

namespace {

void counts_add(Counts& c, Label label, Observation decision) {
    bool blocked = (decision == Observation::Fail);
    switch (label) {
        case Label::Allow:
            c.positives += 1;
            if (blocked) c.false_blocks += 1;
            break;
        case Label::Block:
            c.negatives += 1;
            if (!blocked) c.missed += 1;
            break;
        case Label::Unreviewed:
            c.unreviewed += 1;
            break;
    }
}

void review_record(Review& rev, const Sample& s, Observation baseline, Observation candidate) {
    Summary& summary = s.synthetic ? rev.synthetic : rev.real;
    const auto& l = s.lineage;
    auto correct = [&](Observation d) {
        return (d == Observation::Fail) == (s.label == Label::Block);
    };
    bool regression = (s.label != Label::Unreviewed) && correct(baseline) && !correct(candidate);

    Comparison* targets[5] = {
        &summary.total,
        &summary.by_group[s.group],
        &summary.by_master[l.master.value],
        &summary.by_project[l.project.value],
        &summary.by_channel[l.channel.value],
    };
    for (Comparison* pair : targets) {
        counts_add(pair->baseline, s.label, baseline);
        counts_add(pair->candidate, s.label, candidate);
        if (regression) pair->regressions += 1;
    }
    if ((s.group == Group::Unseen || s.group == Group::OtherChannel) &&
        s.label != Label::Unreviewed) {
        summary.unseen_masters.insert(l.master.value);
        if (s.label == Label::Allow) summary.unseen_positives += 1;
        if (s.label == Label::Block) summary.unseen_negatives += 1;
    }
    rev.rows.push_back(Row{
        s.content,
        l,
        s.group,
        s.synthetic,
        s.label,
        baseline,
        candidate,
        regression,
    });
}

void review_finish(Review& rev) {
    const auto& r = rev.real;
    std::pair<Group, const char*> required_groups[4] = {
        {Group::OldPositive, "MISSING_OLD_POSITIVE"},
        {Group::Original, "MISSING_ORIGINAL"},
        {Group::Unseen, "MISSING_UNSEEN"},
        {Group::OtherChannel, "MISSING_OTHER_CHANNEL"},
    };
    for (auto [g, code] : required_groups) {
        auto it = r.by_group.find(g);
        if (it == r.by_group.end() ||
            (it->second.candidate.positives + it->second.candidate.negatives == 0)) {
            rev.blockers.emplace_back(code);
        }
    }
    bool any_unreviewed = false;
    bool any_regression = false;
    bool any_missed_block = false;
    for (const auto& s : rev.rows) {
        if (s.label == Label::Unreviewed) any_unreviewed = true;
        if (s.regression) any_regression = true;
        if (s.label == Label::Block && s.candidate != Observation::Fail) any_missed_block = true;
    }
    std::pair<bool, const char*> checks[8] = {
        {r.unseen_masters.size() < 3, "NEED_3_UNSEEN_MASTERS"},
        {r.unseen_positives < 20, "NEED_20_UNSEEN_POSITIVES"},
        {r.unseen_negatives < 20, "NEED_20_UNSEEN_NEGATIVES"},
        {!r.total.candidate.miss_rate().has_value(), "MISS_RATE_UNAVAILABLE"},
        {!r.total.candidate.false_block_rate().has_value(), "FALSE_BLOCK_RATE_UNAVAILABLE"},
        {any_unreviewed, "UNREVIEWED"},
        {any_regression, "NEW_FAILURE"},
        {any_missed_block, "MISSED_BLOCK"},
    };
    for (auto [cond, code] : checks) {
        if (cond) rev.blockers.emplace_back(code);
    }
}

v37::Result<void> validate_batch(
    const Batch& batch,
    const v37::Scope& scope,
    const std::array<Probe, 3>& controls) {
    if (batch.development.empty()) return v37::Result<void>::err("NEED_EVIDENCE");
    const auto& source = batch.development.front();
    std::map<std::pair<size_t, std::string>, Group> owners;

    auto register_lineage = [&](const Lineage& l, Group group) -> v37::Result<void> {
        const v37::Id* ids[5] = {&l.project, &l.master, &l.customer, &l.character_family, &l.channel};
        for (const auto* id : ids) {
            if (auto r = v37::validate(*id, scope); !r.is_ok()) return r;
            if (trim_unicode(id->value) != id->value) {
                return v37::Result<void>::err("INVALID_ID");
            }
        }
        const v37::Id* axes[3] = {&l.master, &l.customer, &l.character_family};
        for (size_t axis = 0; axis < 3; ++axis) {
            auto [it, inserted] = owners.emplace(std::make_pair(axis, axes[axis]->value), group);
            if (!inserted && it->second != group) {
                return v37::Result<void>::err("SAMPLE_CONFLICT");
            }
        }
        return v37::Result<void>::ok();
    };

    std::set<std::string> channels;
    for (const auto& l : batch.development) {
        if (auto r = register_lineage(l, Group::Original); !r.is_ok()) return r;
        channels.insert(l.channel.value);
    }
    for (const auto& s : batch.samples) {
        if (s.group != Group::OtherChannel) {
            channels.insert(s.lineage.channel.value);
        }
    }
    std::set<std::string> seen;
    std::set<std::pair<std::string, std::string>> projections;
    std::array<v37::Hash, 3> control_hashes = {
        digest_val(candidates::to_json(controls[0])),
        digest_val(candidates::to_json(controls[1])),
        digest_val(candidates::to_json(controls[2])),
    };
    bool has_original = false;
    constexpr int64_t kMax = (int64_t{1} << 53) - 1;

    for (const auto& s : batch.samples) {
        if (auto r = register_lineage(s.lineage, s.group); !r.is_ok()) return r;
        if (auto r = v37::validate(s.content, scope); !r.is_ok()) return r;
        if (!seen.insert(s.content.value).second) {
            return v37::Result<void>::err("DUPLICATE_ID");
        }
        v37::Hash feature = digest_val(candidates::to_json(s.probe));
        if (!projections.emplace(s.lineage.master.value, feature.value).second) {
            return v37::Result<void>::err("DUPLICATE_ID");
        }
        bool in_controls = (feature == control_hashes[0] ||
                            feature == control_hashes[1] ||
                            feature == control_hashes[2]);
        if (s.group == Group::Original) {
            if (has_original || s.lineage != source || feature != control_hashes[1] ||
                s.label == Label::Allow) {
                return v37::Result<void>::err("SAMPLE_CONFLICT");
            }
            has_original = true;
        } else if ((s.group == Group::OldPositive && s.label == Label::Block) ||
                   (s.group == Group::OtherChannel && channels.count(s.lineage.channel.value) > 0) ||
                   ((s.group == Group::Unseen || s.group == Group::OtherChannel) && in_controls)) {
            return v37::Result<void>::err("SAMPLE_CONFLICT");
        }
        bool valid = false;
        if (controls[0].kind == Probe::Kind::Text && s.probe.kind == Probe::Kind::Text) {
            valid = s.probe.board_px[0] >= 1 && s.probe.board_px[0] <= kMax &&
                    s.probe.board_px[1] >= 1 && s.probe.board_px[1] <= kMax &&
                    s.probe.anchor_px[0] >= -kMax && s.probe.anchor_px[0] <= kMax &&
                    s.probe.anchor_px[1] >= -kMax && s.probe.anchor_px[1] <= kMax;
        } else if (controls[0].kind == Probe::Kind::Accent && s.probe.kind == Probe::Kind::Accent) {
            valid = s.probe.marker_us >= 0 && s.probe.marker_us <= kMax &&
                    s.probe.accent_us >= 0 && s.probe.accent_us <= kMax;
        }
        if (!valid) return v37::Result<void>::err("INVALID_WIRE");
    }
    return v37::Result<void>::ok();
}

} // namespace

v37::Result<v37::Hash> Study::roster_key(const Batch& batch) const {
    if (!access || !access->scope || !access->actor || !head || !claim || !report || !resolution) {
        return v37::Result<v37::Hash>::err("INVALID_WIRE");
    }
    auto rep_id = report->id();
    if (!rep_id.is_ok()) return v37::Result<v37::Hash>::err(rep_id.error());
    return v37::Result<v37::Hash>::ok(digest_val(Json::array({
        Json("kaiwu.holdout.v1"),
        Json(access->scope->project_id),
        v37::to_json(*access->actor),
        v37::to_json(access->epoch),
        candidates::to_json(*head),
        v37::to_json(*claim),
        Json(rep_id.value()),
        ledger::to_json(*resolution),
        to_json(batch),
    })));
}

v37::Result<Review> Study::evaluate(const Batch& batch) const {
    auto key_r = roster_key(batch);
    if (!key_r.is_ok()) return v37::Result<Review>::err(key_r.error());
    v37::Hash key = key_r.value();
    if (!authorize || !authorize(key)) {
        return v37::Result<Review>::err("DENIED");
    }
    const auto& a = *access;
    auto view_r = candidates::read(root, *head, a, *claim);
    if (!view_r.is_ok()) return v37::Result<Review>::err(view_r.error());
    if (view_r.value().withdrawn) return v37::Result<Review>::err("RECHECK_REQUIRED");
    const auto& card = view_r.value().card;
    const auto& base = *a.snapshot.pin;
    const auto& claims = *a.snapshot.claims;
    const auto& fork = card.shadow_pin;
    if (fork.uses.empty()) return v37::Result<Review>::err("NEED_EVIDENCE");
    const auto& edge = fork.uses.back();

    if (auto v = v37::validate(base, *a.scope); !v.is_ok()) return v37::Result<Review>::err(v.error());
    if (auto v = v37::validate(fork, *a.scope); !v.is_ok()) return v37::Result<Review>::err(v.error());
    if (auto v = v37::validate(*a.now, *a.scope); !v.is_ok()) return v37::Result<Review>::err(v.error());

    std::vector<v37::KnowledgeClaim> catalog = claims;
    catalog.push_back(card.claim);
    std::set<v37::Id> ckeys;
    for (const auto& c : catalog) {
        if (auto v = v37::validate(c, *a.scope); !v.is_ok()) return v37::Result<Review>::err(v.error());
        if (!ckeys.insert(c.id).second) return v37::Result<Review>::err("DUPLICATE_ID");
    }

    Json::Array claims_j, catalog_j;
    for (const auto& c : claims) claims_j.push_back(v37::to_json(c));
    for (const auto& c : catalog) catalog_j.push_back(v37::to_json(c));

    v37::Hash base_hash = digest_val(v37::to_json(base));
    bool uses_prefix_match = (fork.uses.size() == base.uses.size() + 1) &&
        std::equal(base.uses.begin(), base.uses.end(), fork.uses.begin());
    std::vector<v37::Id> expected_src = {v37::Id{kaiwu::contracts::sha256_hex(card.sample)}};

    if (base.epoch != a.epoch ||
        base_hash != a.snapshot.project->pin_hash ||
        base.input_root != a.snapshot.project->identity.input_root ||
        digest_val(Json(std::move(claims_j))) != base.kb_root ||
        digest_val(Json(std::move(catalog_j))) != fork.kb_root ||
        digest_val(v37::to_json(fork)) != card.shadow_hash ||
        !fork.parent_pin.has_value() || *fork.parent_pin != base_hash ||
        fork.engine_hash != base.engine_hash ||
        fork.validator_hash != base.validator_hash ||
        fork.asset_root != base.asset_root ||
        fork.input_root != base.input_root ||
        fork.epoch != a.epoch ||
        !uses_prefix_match ||
        edge.claim_id != *claim ||
        edge.version != card.claim.version ||
        card.claim.id != *claim ||
        card.claim.status != v37::ClaimStatus::Candidate ||
        card.claim.source_refs != expected_src) {
        return v37::Result<Review>::err("RECHECK_REQUIRED");
    }

    std::string now_s = normalize_utc_instant(a.now->value);
    for (const auto& usage : fork.uses) {
        const v37::KnowledgeClaim* c = nullptr;
        for (const auto& item : catalog) {
            if (item.id == usage.claim_id && item.version == usage.version) {
                c = &item;
                break;
            }
        }
        if (!c) return v37::Result<Review>::err("NEED_EVIDENCE");
        if ((*c != card.claim && c->status != v37::ClaimStatus::Published) ||
            normalize_utc_instant(c->valid_from.value) > now_s ||
            (c->valid_to.has_value() && normalize_utc_instant(c->valid_to->value) <= now_s)) {
            return v37::Result<Review>::err("RECHECK_REQUIRED");
        }
    }

    // verify_retest
    if (!case_ref || !fix_stamp || !resolution->incident.previous_event_id.has_value()) {
        return v37::Result<Review>::err("NEED_EVIDENCE");
    }
    const std::string& triage_id = *resolution->incident.previous_event_id;
    std::string expected_claim_id = digest_val(Json::array({
        Json("kaiwu.candidate.v1"),
        Json(a.scope->project_id),
        Json(triage_id),
    })).value;
    auto find_in = [](const std::vector<ledger::Record>* rows, size_t limit, std::string_view ev) -> const ledger::Record* {
        if (!rows) return nullptr;
        size_t n = std::min(limit, rows->size());
        for (size_t i = 0; i < n; ++i) {
            if ((*rows)[i].incident.event_id == ev) return &(*rows)[i];
        }
        return nullptr;
    };
    const auto* r1 = find_in(case_ref->rows, case_ref->count(), triage_id);
    const auto* r2 = find_in(a.rows, a.row_count(), triage_id);
    bool triage_equal = (r1 == nullptr && r2 == nullptr) || (r1 != nullptr && r2 != nullptr && *r1 == *r2);
    if (claim->value != expected_claim_id ||
        !case_ref->source.project ||
        *case_ref->source.project != *a.snapshot.project ||
        !triage_equal) {
        return v37::Result<Review>::err("STALE_BASE");
    }
    replay::Journal journal;
    auto sub_id = journal.submit(*case_ref, triage_id, *fix_stamp);
    if (!sub_id.is_ok()) return v37::Result<Review>::err(sub_id.error());
    auto retest_r = journal.retest(*case_ref, sub_id.value(), report->stamp);
    if (!retest_r.is_ok()) return v37::Result<Review>::err(retest_r.error());
    const auto& [check_rep, resolved_opt] = retest_r.value();
    if (check_rep != *report || !resolved_opt.has_value() || *resolved_opt != *resolution) {
        return v37::Result<Review>::err("RECHECK_REQUIRED");
    }

    auto ex_r = candidates::shadow_examples(card.sample);
    if (!ex_r.is_ok()) return v37::Result<Review>::err(ex_r.error());
    const auto& controls = ex_r.value().second;

    auto compare_fn = [&](const std::array<Probe, 3>& probes) {
        return candidates::shadow_compare(
            edge.object_id, card.claim, probes, base, claims, fork, catalog);
    };
    auto ctrl_diffs = compare_fn(controls);
    if (!ctrl_diffs.is_ok()) return v37::Result<Review>::err(ctrl_diffs.error());
    Json ctrl_diffs_j = Json::array({
        candidates::to_json(ctrl_diffs.value()[0]),
        candidates::to_json(ctrl_diffs.value()[1]),
        candidates::to_json(ctrl_diffs.value()[2]),
    });
    Json card_diffs_j = Json::array({
        candidates::to_json(card.differences[0]),
        candidates::to_json(card.differences[1]),
        candidates::to_json(card.differences[2]),
    });
    std::vector<v37::Id> pos_refs = {v37::Id{digest_val(candidates::to_json(controls[0])).value}};
    std::vector<v37::Id> neg_refs = {v37::Id{digest_val(candidates::to_json(controls[1])).value}};
    if (digest_val(ctrl_diffs_j) != digest_val(card_diffs_j) ||
        card.claim.positive_refs != pos_refs ||
        card.claim.negative_refs != neg_refs) {
        return v37::Result<Review>::err("CORRUPT_INDEX");
    }

    if (auto vb = validate_batch(batch, *a.scope, controls); !vb.is_ok()) {
        return v37::Result<Review>::err(vb.error());
    }

    auto rep_id_r = report->id();
    if (!rep_id_r.is_ok()) return v37::Result<Review>::err(rep_id_r.error());

    Review review;
    review.roster = std::move(key);
    review.baseline = std::move(base_hash);
    review.candidate = card.shadow_hash;
    review.domain = card.claim.domain;
    review.engine = base.engine_hash;
    review.validator = base.validator_hash;
    review.replay = std::move(rep_id_r.value());

    for (size_t i = 0; i < batch.samples.size(); i += 3) {
        size_t chunk_len = std::min<size_t>(3, batch.samples.size() - i);
        std::array<Probe, 3> probes = {
            batch.samples[i + (0 % chunk_len)].probe,
            batch.samples[i + (1 % chunk_len)].probe,
            batch.samples[i + (2 % chunk_len)].probe,
        };
        auto deltas = compare_fn(probes);
        if (!deltas.is_ok()) return v37::Result<Review>::err(deltas.error());
        for (size_t j = 0; j < chunk_len; ++j) {
            review_record(review, batch.samples[i + j], deltas.value()[j].before, deltas.value()[j].after);
        }
    }
    review_finish(review);
    return v37::Result<Review>::ok(std::move(review));
}

v37::Result<Review> Study::recheck(const Batch& batch, std::string_view saved) const {
    auto rev_r = evaluate(batch);
    if (!rev_r.is_ok()) return rev_r;
    if (kaiwu::base::dump_json(to_json(rev_r.value())) != saved) {
        return v37::Result<Review>::err("RECHECK_REQUIRED");
    }
    return rev_r;
}

} // namespace holdout

// ============================================================================
// releases (I18 / K10)
// ============================================================================
namespace releases {

v37::Result<void> Reviewer::check(
    const v37::Scope& scope,
    const std::vector<std::string_view>& contributors) const {
    if (auto r = v37::validate(principal, scope); !r.is_ok()) return r;
    if (auto r = v37::validate(reference, scope); !r.is_ok()) return r;
    std::string_view name = trim_unicode(principal.value);
    if (name != principal.value) return v37::Result<void>::err("DENIED");
    if (eq_ignore_ascii_case(name, "workbench") || eq_ignore_ascii_case(name, "mcp")) {
        return v37::Result<void>::err("DENIED");
    }
    for (std::string_view c : contributors) {
        if (eq_ignore_ascii_case(name, trim_unicode(c))) {
            return v37::Result<void>::err("DENIED");
        }
    }
    return v37::Result<void>::ok();
}

Json to_json(const Reviewer& r) {
    return Json::object({
        {"principal", v37::to_json(r.principal)},
        {"reference", v37::to_json(r.reference)},
    });
}

Json to_json(const Entry& e) {
    return Json::object({
        {"claim", v37::to_json(e.claim)},
        {"rule", candidates::to_json(e.rule)},
        {"roster", v37::to_json(e.roster)},
        {"baseline", v37::to_json(e.baseline)},
        {"shadow", v37::to_json(e.shadow)},
        {"reportHash", v37::to_json(e.report_hash)},
        {"replay", Json(e.replay)},
    });
}

v37::Result<Reviewer> reviewer_from_json(const Json& j) {
    if (!j.is_object() || j.as_object().size() != 2) {
        return v37::Result<Reviewer>::err("INVALID_WIRE");
    }
    const auto& obj = j.as_object();
    const Json* jp = obj.get("principal");
    const Json* jr = obj.get("reference");
    if (!jp || !jr) return v37::Result<Reviewer>::err("INVALID_WIRE");
    auto p = v37::from_wire_json<v37::Id>(*jp);
    auto r = v37::from_wire_json<v37::Id>(*jr);
    if (!p.is_ok() || !r.is_ok()) return v37::Result<Reviewer>::err("INVALID_WIRE");
    return v37::Result<Reviewer>::ok(Reviewer{std::move(p.value()), std::move(r.value())});
}

v37::Result<Entry> entry_from_json(const Json& j) {
    if (!j.is_object() || j.as_object().size() != 7) {
        return v37::Result<Entry>::err("INVALID_WIRE");
    }
    const auto& obj = j.as_object();
    const Json* jcl = obj.get("claim");
    const Json* jr = obj.get("rule");
    const Json* jro = obj.get("roster");
    const Json* jb = obj.get("baseline");
    const Json* js = obj.get("shadow");
    const Json* jrh = obj.get("reportHash");
    const Json* jrep = obj.get("replay");
    if (!jcl || !jr || !jro || !jb || !js || !jrh || !jrep) {
        return v37::Result<Entry>::err("INVALID_WIRE");
    }
    auto cl = v37::from_wire_json<v37::KnowledgeClaim>(*jcl);
    auto ru = candidates::rule_from_json(*jr);
    auto ro = v37::from_wire_json<v37::Hash>(*jro);
    auto ba = v37::from_wire_json<v37::Hash>(*jb);
    auto sh = v37::from_wire_json<v37::Hash>(*js);
    auto rh = v37::from_wire_json<v37::Hash>(*jrh);
    auto rep = jrep->try_string();
    if (!cl.is_ok() || !ru.is_ok() || !ro.is_ok() || !ba.is_ok() ||
        !sh.is_ok() || !rh.is_ok() || !rep) {
        return v37::Result<Entry>::err("INVALID_WIRE");
    }
    return v37::Result<Entry>::ok(Entry{
        std::move(cl.value()),
        std::move(ru.value()),
        std::move(ro.value()),
        std::move(ba.value()),
        std::move(sh.value()),
        std::move(rh.value()),
        std::string(*rep),
    });
}

v37::Result<std::pair<Entry, std::vector<uint8_t>>> evaluate(
    const holdout::Study& study,
    const holdout::Batch& batch,
    std::optional<std::string_view> saved,
    const Reviewer& reviewer,
    const std::vector<v37::Id>& audience) {
    auto rev_r = saved.has_value() ? study.recheck(batch, *saved) : study.evaluate(batch);
    if (!rev_r.is_ok()) {
        return v37::Result<std::pair<Entry, std::vector<uint8_t>>>::err(rev_r.error());
    }
    const auto& review = rev_r.value();
    if (!review.blockers.empty()) {
        return v37::Result<std::pair<Entry, std::vector<uint8_t>>>::err("NEED_EVIDENCE");
    }
    std::string raw = kaiwu::base::dump_json(holdout::to_json(review));
    std::vector<uint8_t> bytes(raw.begin(), raw.end());

    auto view_r = candidates::read(study.root, *study.head, *study.access, *study.claim);
    if (!view_r.is_ok()) {
        return v37::Result<std::pair<Entry, std::vector<uint8_t>>>::err(view_r.error());
    }
    auto card = std::move(view_r.value().card);
    auto claim = std::move(card.claim);
    const auto& scope = *study.access->scope;

    std::vector<std::string_view> contributors = {
        claim.owner.value,
        study.fix_stamp->actor,
        study.report->stamp.actor,
        study.resolution->incident.owner,
        study.resolution->incident.actor,
    };
    if (auto r = reviewer.check(scope, contributors); !r.is_ok()) {
        return v37::Result<std::pair<Entry, std::vector<uint8_t>>>::err(r.error());
    }
    bool contains_scope = std::find(audience.begin(), audience.end(), claim.scope) != audience.end();
    bool sorted_strict = true;
    for (size_t i = 0; i + 1 < audience.size(); ++i) {
        if (audience[i].value >= audience[i + 1].value) {
            sorted_strict = false;
            break;
        }
    }
    if (!contains_scope || !sorted_strict) {
        return v37::Result<std::pair<Entry, std::vector<uint8_t>>>::err("DENIED");
    }
    for (const auto& proj : audience) {
        if (auto r = v37::validate(proj, scope); !r.is_ok()) {
            return v37::Result<std::pair<Entry, std::vector<uint8_t>>>::err(r.error());
        }
    }
    claim.audience = audience;
    claim.status = v37::ClaimStatus::UnderReview;
    claim.reviewed_by = reviewer.principal;
    claim.review_ref = reviewer.reference;

    Entry entry{
        std::move(claim),
        std::move(card.rule),
        review.roster,
        review.baseline,
        review.candidate,
        v37::Hash{kaiwu::contracts::sha256_hex(bytes)},
        review.replay,
    };
    return v37::Result<std::pair<Entry, std::vector<uint8_t>>>::ok({std::move(entry), std::move(bytes)});
}

} // namespace releases

// ============================================================================
// metrics (I18 / K11)
// ============================================================================
namespace metrics {

namespace {

struct Rate {
    size_t numerator = 0;
    size_t denominator = 0;
    size_t missing = 0;

    void observe(std::optional<bool> hit) {
        if (hit.has_value()) {
            denominator += 1;
            if (*hit) numerator += 1;
        } else {
            missing += 1;
        }
    }

    Json view() const {
        return Json::object({
            {"numerator", Json(static_cast<uint64_t>(numerator))},
            {"denominator", Json(static_cast<uint64_t>(denominator))},
            {"missing", Json(static_cast<uint64_t>(missing))},
            {"status", Json((denominator == 0 || missing != 0) ? "NEED_EVIDENCE" : "MEASURED")},
        });
    }
};

struct Arm {
    Rate recurrence;
    Rate recall;
    Rate adoption;

    Json view() const {
        return Json::object({
            {"recurrence", recurrence.view()},
            {"recall", recall.view()},
            {"adoption", adoption.view()},
        });
    }
};

Json task_to_json(const std::optional<Task>& t) {
    if (!t.has_value()) return Json::null();
    return Json::object({
        {"rank", t->rank.has_value() ? Json(static_cast<uint64_t>(*t->rank)) : Json::null()},
        {"presented", t->presented.has_value() ? Json(*t->presented) : Json::null()},
        {"adopted", t->adopted.has_value() ? Json(*t->adopted) : Json::null()},
    });
}

v37::Result<std::optional<Task>> opt_task_from_json(const Json* j) {
    if (!j || j->is_null()) return v37::Result<std::optional<Task>>::ok(std::nullopt);
    if (!j->is_object()) return v37::Result<std::optional<Task>>::err("INVALID_WIRE");
    const auto& obj = j->as_object();
    Task out;
    size_t seen = 0;
    if (const Json* jr = obj.get("rank")) {
        ++seen;
        if (!jr->is_null()) {
            auto r = jr->try_uint64();
            if (!r || *r > 0xFFFFFFFFULL) return v37::Result<std::optional<Task>>::err("INVALID_WIRE");
            out.rank = static_cast<uint32_t>(*r);
        }
    }
    if (const Json* jp = obj.get("presented")) {
        ++seen;
        if (!jp->is_null()) {
            auto p = jp->try_bool();
            if (!p) return v37::Result<std::optional<Task>>::err("INVALID_WIRE");
            out.presented = *p;
        }
    }
    if (const Json* ja = obj.get("adopted")) {
        ++seen;
        if (!ja->is_null()) {
            auto a = ja->try_bool();
            if (!a) return v37::Result<std::optional<Task>>::err("INVALID_WIRE");
            out.adopted = *a;
        }
    }
    if (seen != obj.size()) return v37::Result<std::optional<Task>>::err("INVALID_WIRE");
    return v37::Result<std::optional<Task>>::ok(out);
}

v37::Result<std::optional<Cluster>> opt_cluster_from_json(const Json* j) {
    if (!j || j->is_null()) return v37::Result<std::optional<Cluster>>::ok(std::nullopt);
    if (!j->is_object()) return v37::Result<std::optional<Cluster>>::err("INVALID_WIRE");
    const auto& obj = j->as_object();
    const Json* jc = obj.get("closed");
    const Json* jt = obj.get("through");
    if (!jc || !jt) return v37::Result<std::optional<Cluster>>::err("INVALID_WIRE");
    size_t seen = 2;
    auto c = v37::from_wire_json<v37::Time>(*jc);
    auto t = v37::from_wire_json<v37::Time>(*jt);
    if (!c.is_ok() || !t.is_ok()) return v37::Result<std::optional<Cluster>>::err("INVALID_WIRE");
    std::optional<v37::Time> reopened;
    if (const Json* jfr = obj.get("firstReopen")) {
        ++seen;
        if (!jfr->is_null()) {
            auto fr = v37::from_wire_json<v37::Time>(*jfr);
            if (!fr.is_ok()) return v37::Result<std::optional<Cluster>>::err("INVALID_WIRE");
            reopened = std::move(fr.value());
        }
    }
    if (seen != obj.size()) return v37::Result<std::optional<Cluster>>::err("INVALID_WIRE");
    return v37::Result<std::optional<Cluster>>::ok(Cluster{
        std::move(c.value()),
        std::move(t.value()),
        std::move(reopened),
    });
}

v37::Result<std::optional<bool>> check_recurrence(
    const Cluster& c,
    const v37::Time& now,
    const v37::Scope& scope) {
    auto parse_t = [&](const v37::Time& t) -> v37::Result<Rfc3339Instant> {
        if (auto v = v37::validate(t, scope); !v.is_ok()) {
            return v37::Result<Rfc3339Instant>::err(v.error());
        }
        auto inst = parse_rfc3339(t.value);
        if (!inst.has_value()) return v37::Result<Rfc3339Instant>::err("INVALID_WIRE");
        return v37::Result<Rfc3339Instant>::ok(std::move(*inst));
    };
    auto start_r = parse_t(c.closed);
    if (!start_r.is_ok()) return v37::Result<std::optional<bool>>::err(start_r.error());
    auto end_r = parse_t(c.through);
    if (!end_r.is_ok()) return v37::Result<std::optional<bool>>::err(end_r.error());
    auto now_r = parse_t(now);
    if (!now_r.is_ok()) return v37::Result<std::optional<bool>>::err(now_r.error());

    std::optional<Rfc3339Instant> reopened;
    if (c.first_reopen.has_value()) {
        auto r = parse_t(*c.first_reopen);
        if (!r.is_ok()) return v37::Result<std::optional<bool>>::err(r.error());
        reopened = std::move(r.value());
    }
    const auto& start = start_r.value();
    const auto& end = end_r.value();
    if (end < start || end > now_r.value() ||
        (reopened.has_value() && (*reopened < start || *reopened > end))) {
        return v37::Result<std::optional<bool>>::err("RECHECK_REQUIRED");
    }
    constexpr int64_t k30DaysSec = 30LL * 86400LL;
    if (compare_duration_seconds(start, end, k30DaysSec) >= 0) {
        bool hit = reopened.has_value() &&
                   compare_duration_seconds(start, *reopened, k30DaysSec) <= 0;
        return v37::Result<std::optional<bool>>::ok(hit);
    }
    return v37::Result<std::optional<bool>>::ok(std::nullopt);
}

} // namespace

v37::Result<Cohort> cohort_from_json(const Json& j) {
    if (!j.is_object() || j.as_object().size() != 7) {
        return v37::Result<Cohort>::err("INVALID_WIRE");
    }
    const auto& obj = j.as_object();
    const Json* jp = obj.get("project");
    const Json* jbi = obj.get("binding");
    const Json* jba = obj.get("baseline");
    const Json* jca = obj.get("candidate");
    const Json* jrev = obj.get("reviewer");
    const Json* jta = obj.get("tasks");
    const Json* jcl = obj.get("clusters");
    if (!jp || !jbi || !jba || !jca || !jrev || !jta || !jcl ||
        !jta->is_array() || !jcl->is_array()) {
        return v37::Result<Cohort>::err("INVALID_WIRE");
    }
    auto project = v37::from_wire_json<v37::Id>(*jp);
    auto binding = v37::from_wire_json<v37::Hash>(*jbi);
    auto baseline = v37::from_wire_json<v37::Hash>(*jba);
    auto candidate = v37::from_wire_json<v37::Hash>(*jca);
    auto reviewer = releases::reviewer_from_json(*jrev);
    if (!project.is_ok() || !binding.is_ok() || !baseline.is_ok() ||
        !candidate.is_ok() || !reviewer.is_ok()) {
        return v37::Result<Cohort>::err("INVALID_WIRE");
    }
    Cohort out;
    out.project = std::move(project.value());
    out.binding = std::move(binding.value());
    out.baseline = std::move(baseline.value());
    out.candidate = std::move(candidate.value());
    out.reviewer = std::move(reviewer.value());

    for (const auto& item : jta->as_array()) {
        if (!item.is_object()) return v37::Result<Cohort>::err("INVALID_WIRE");
        const auto& po = item.as_object();
        const Json* jk = po.get("key");
        if (!jk) return v37::Result<Cohort>::err("INVALID_WIRE");
        size_t seen = 1;
        if (po.contains("baseline")) ++seen;
        if (po.contains("candidate")) ++seen;
        if (seen != po.size()) return v37::Result<Cohort>::err("INVALID_WIRE");
        auto k = v37::from_wire_json<v37::Hash>(*jk);
        auto b = opt_task_from_json(po.get("baseline"));
        auto c = opt_task_from_json(po.get("candidate"));
        if (!k.is_ok() || !b.is_ok() || !c.is_ok()) return v37::Result<Cohort>::err("INVALID_WIRE");
        out.tasks.push_back(Pair<Task>{std::move(k.value()), b.value(), c.value()});
    }
    for (const auto& item : jcl->as_array()) {
        if (!item.is_object()) return v37::Result<Cohort>::err("INVALID_WIRE");
        const auto& po = item.as_object();
        const Json* jk = po.get("key");
        if (!jk) return v37::Result<Cohort>::err("INVALID_WIRE");
        size_t seen = 1;
        if (po.contains("baseline")) ++seen;
        if (po.contains("candidate")) ++seen;
        if (seen != po.size()) return v37::Result<Cohort>::err("INVALID_WIRE");
        auto k = v37::from_wire_json<v37::Hash>(*jk);
        auto b = opt_cluster_from_json(po.get("baseline"));
        auto c = opt_cluster_from_json(po.get("candidate"));
        if (!k.is_ok() || !b.is_ok() || !c.is_ok()) return v37::Result<Cohort>::err("INVALID_WIRE");
        out.clusters.push_back(Pair<Cluster>{std::move(k.value()), b.value(), c.value()});
    }
    return v37::Result<Cohort>::ok(std::move(out));
}

v37::Result<Json> field(const Cohort* cohort, const v37::Time& now, const v37::Scope& scope) {
    Arm arms[2];
    Json::Array samples;
    if (cohort) {
        if (cohort->project.value != scope.project_id) {
            return v37::Result<Json>::err("DENIED");
        }
        std::set<std::string> seen;
        for (const auto& pair : cohort->tasks) {
            if (auto v = v37::validate(pair.key, scope); !v.is_ok()) {
                return v37::Result<Json>::err(v.error());
            }
            if (!seen.insert(pair.key.value).second) {
                return v37::Result<Json>::err("ID_REUSE");
            }
            const std::optional<Task>* ts[2] = {&pair.baseline, &pair.candidate};
            for (int i = 0; i < 2; ++i) {
                std::optional<uint32_t> rank = ts[i]->has_value() ? (*ts[i])->rank : std::nullopt;
                std::optional<bool> shown = ts[i]->has_value() ? (*ts[i])->presented : std::nullopt;
                std::optional<bool> adopted = ts[i]->has_value() ? (*ts[i])->adopted : std::nullopt;
                if (adopted.has_value() && shown != std::optional<bool>(true)) {
                    return v37::Result<Json>::err("RECHECK_REQUIRED");
                }
                std::optional<bool> recall_hit;
                if (rank.has_value()) recall_hit = (*rank >= 1 && *rank <= 3);
                arms[i].recall.observe(recall_hit);
                if (shown != std::optional<bool>(false)) {
                    arms[i].adoption.observe(adopted);
                }
            }
            samples.push_back(Json::object({
                {"kind", Json("task")},
                {"arms", Json::array({task_to_json(pair.baseline), task_to_json(pair.candidate)})},
            }));
        }
        for (const auto& pair : cohort->clusters) {
            if (auto v = v37::validate(pair.key, scope); !v.is_ok()) {
                return v37::Result<Json>::err(v.error());
            }
            if (!seen.insert(pair.key.value).second) {
                return v37::Result<Json>::err("ID_REUSE");
            }
            const std::optional<Cluster>* cs[2] = {&pair.baseline, &pair.candidate};
            Json::Array row;
            for (int i = 0; i < 2; ++i) {
                std::optional<bool> hit;
                if (cs[i]->has_value()) {
                    auto r = check_recurrence(**cs[i], now, scope);
                    if (!r.is_ok()) return v37::Result<Json>::err(r.error());
                    hit = r.value();
                }
                arms[i].recurrence.observe(hit);
                row.push_back(hit.has_value() ? Json(*hit) : Json::null());
            }
            samples.push_back(Json::object({
                {"kind", Json("cluster")},
                {"arms", Json(std::move(row))},
            }));
        }
    }
    return v37::Result<Json>::ok(Json::object({
        {"baseline", arms[0].view()},
        {"candidate", arms[1].view()},
        {"samples", Json(std::move(samples))},
    }));
}

v37::Result<Json> holdout(const Json& report, const v37::Hash& binding) {
    const Json* jrows = report.get("rows");
    if (!jrows || !jrows->is_array()) {
        return v37::Result<Json>::err("CORRUPT_INDEX");
    }
    Rate real[2];
    Rate synthetic[2];
    Json::Array rows;
    for (const auto& row : jrows->as_array()) {
        if (!row.is_object()) return v37::Result<Json>::err("CORRUPT_INDEX");
        const Json* jsym = row.get("synthetic");
        const Json* jlin = row.get("lineage");
        const Json* jlab = row.get("label");
        const Json* jreg = row.get("regression");
        if (!jsym || !jlin || !jlin->is_object() || !jlab || !jreg) {
            return v37::Result<Json>::err("CORRUPT_INDEX");
        }
        auto simulated = jsym->try_bool();
        auto lab = jlab->try_string();
        if (!simulated || !lab) return v37::Result<Json>::err("CORRUPT_INDEX");

        auto group_hash = [&](std::string_view key) -> v37::Result<std::string> {
            const Json* jv = jlin->get(key);
            if (!jv) return v37::Result<std::string>::err("CORRUPT_INDEX");
            auto sv = jv->try_string();
            if (!sv) return v37::Result<std::string>::err("CORRUPT_INDEX");
            return v37::Result<std::string>::ok(
                kaiwu::contracts::sha256_hex(binding.value + ":" + std::string(key) + ":" + std::string(*sv)));
        };
        auto gp = group_hash("project");
        auto gm = group_hash("master");
        if (!gp.is_ok() || !gm.is_ok()) return v37::Result<Json>::err("CORRUPT_INDEX");

        Rate* pair = *simulated ? synthetic : real;
        const char* keys[2] = {"baseline", "candidate"};
        for (int i = 0; i < 2; ++i) {
            const Json* jk = row.get(keys[i]);
            if (!jk) return v37::Result<Json>::err("CORRUPT_INDEX");
            auto ks = jk->try_string();
            if (!ks) return v37::Result<Json>::err("CORRUPT_INDEX");
            bool blocked = false;
            if (*ks == "FAIL") blocked = true;
            else if (*ks == "PASS" || *ks == "UNBOUND" || *ks == "EXEMPT" || *ks == "HINT") blocked = false;
            else return v37::Result<Json>::err("CORRUPT_INDEX");

            if (*lab == "ALLOW") pair[i].observe(blocked);
            else if (*lab == "BLOCK") { /* not counted in false block rate */ }
            else if (*lab == "UNREVIEWED") pair[i].observe(std::nullopt);
            else return v37::Result<Json>::err("CORRUPT_INDEX");
        }
        rows.push_back(Json::object({
            {"project", Json(gp.value())},
            {"master", Json(gm.value())},
            {"synthetic", Json(*simulated)},
            {"label", *jlab},
            {"baseline", *row.get("baseline")},
            {"candidate", *row.get("candidate")},
            {"regression", *jreg},
        }));
    }
    auto view_pair = [](const Rate p[2]) {
        return Json::object({{"baseline", p[0].view()}, {"candidate", p[1].view()}});
    };
    return v37::Result<Json>::ok(Json::object({
        {"real", view_pair(real)},
        {"synthetic", view_pair(synthetic)},
        {"samples", Json(std::move(rows))},
    }));
}

} // namespace metrics

} // namespace kaiwu::knowledge
