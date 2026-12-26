#include "cli/ops/ops_studio_handlers.hpp"

#include "base/crypto.hpp"
#include "base/fs_util.hpp"
#include "cli/ops/ops_util.hpp"
#include "contracts/protocol.hpp"
#include "media/media.hpp"

#include <algorithm>
#include <array>
#include <chrono>
#include <cstdio>
#include <mutex>
#include <vector>

namespace kaiwu::cli::ops {

namespace fs = std::filesystem;
using kaiwu::base::Json;
using kaiwu::project::Actor;
using kaiwu::project::Service;
using namespace kaiwu::contracts::v37;

namespace {

struct StagePlan {
    Hash wav_sha256;
    std::string license;
    std::array<std::array<Nat, 2>, 2> windows;
    bool local_demo = false;
};

struct StageOp {
    enum class Kind { Preview, Approve, Check, Revoke };
    Kind kind = Kind::Check;
    StagePlan plan;
    std::string ticket;
    std::string code;
    std::string wav_hex;
};

struct StageRequest {
    Nat base_rev{0};
    StageOp op;
};

Json to_json_stage_plan(const StagePlan& p) {
    return Json::object({
        {"wavSha256", to_json(p.wav_sha256)},
        {"license", Json(p.license)},
        {"windows", Json::array({
            Json::array({to_json(p.windows[0][0]), to_json(p.windows[0][1])}),
            Json::array({to_json(p.windows[1][0]), to_json(p.windows[1][1])}),
        })},
        {"localDemo", Json(p.local_demo)},
    });
}

Json to_json_stage_request(const StageRequest& r) {
    Json op_j;
    switch (r.op.kind) {
        case StageOp::Kind::Preview:
            op_j = Json::object({
                {"type", Json("preview")},
                {"plan", to_json_stage_plan(r.op.plan)},
            });
            break;
        case StageOp::Kind::Approve:
            op_j = Json::object({
                {"type", Json("approve")},
                {"ticket", Json(r.op.ticket)},
                {"code", Json(r.op.code)},
                {"plan", to_json_stage_plan(r.op.plan)},
                {"wavHex", Json(r.op.wav_hex)},
            });
            break;
        case StageOp::Kind::Check:
            op_j = Json::object({
                {"type", Json("check")},
                {"ticket", Json(r.op.ticket)},
            });
            break;
        case StageOp::Kind::Revoke:
            op_j = Json::object({
                {"type", Json("revoke")},
                {"ticket", Json(r.op.ticket)},
            });
            break;
    }
    return Json::object({
        {"baseRev", to_json(r.base_rev)},
        {"op", std::move(op_j)},
    });
}

StagePlan parse_stage_plan(const Json& j) {
    ensure_op(j.is_object() && j.size() == 4, "INVALID_WIRE");
    const auto& obj = j.as_object();
    auto req = [&](std::string_view k) -> const Json& {
        const Json* p = obj.get(k);
        ensure_op(p != nullptr, "INVALID_WIRE");
        return *p;
    };
    auto wh = from_wire_json<Hash>(req("wavSha256"));
    ensure_op(wh.is_ok() && req("license").is_string() && req("localDemo").is_bool(), "INVALID_WIRE");
    const Json& w = req("windows");
    ensure_op(w.is_array() && w.size() == 2, "INVALID_WIRE");
    StagePlan out;
    out.wav_sha256 = std::move(wh.value());
    out.license = req("license").as_string();
    out.local_demo = req("localDemo").as_bool();
    for (size_t i = 0; i < 2; ++i) {
        ensure_op(w.at(i).is_array() && w.at(i).size() == 2, "INVALID_WIRE");
        auto n0 = from_wire_json<Nat>(w.at(i).at(0));
        auto n1 = from_wire_json<Nat>(w.at(i).at(1));
        ensure_op(n0.is_ok() && n1.is_ok(), "INVALID_WIRE");
        out.windows[i] = {n0.value(), n1.value()};
    }
    return out;
}

StageRequest parse_stage_request(const Json& j) {
    ensure_op(j.is_object() && j.size() == 2 && j.contains("baseRev") && j.contains("op"), "INVALID_WIRE");
    auto rev = from_wire_json<Nat>(j.at("baseRev"));
    ensure_op(rev.is_ok(), "INVALID_WIRE");
    const Json& op_j = j.at("op");
    ensure_op(op_j.is_object() && op_j.contains("type") && op_j.at("type").is_string(), "INVALID_WIRE");
    const auto& o = op_j.as_object();
    const std::string& type = o.at("type").as_string();
    auto req = [&](std::string_view k) -> const Json& {
        const Json* p = o.get(k);
        ensure_op(p != nullptr, "INVALID_WIRE");
        return *p;
    };

    StageRequest out;
    out.base_rev = rev.value();
    if (type == "preview") {
        ensure_op(o.size() == 2, "INVALID_WIRE");
        out.op.kind = StageOp::Kind::Preview;
        out.op.plan = parse_stage_plan(req("plan"));
    } else if (type == "approve") {
        ensure_op(o.size() == 5, "INVALID_WIRE");
        ensure_op(req("ticket").is_string() && req("code").is_string() && req("wavHex").is_string(), "INVALID_WIRE");
        out.op.kind = StageOp::Kind::Approve;
        out.op.ticket = req("ticket").as_string();
        out.op.code = req("code").as_string();
        out.op.plan = parse_stage_plan(req("plan"));
        out.op.wav_hex = req("wavHex").as_string();
    } else if (type == "check") {
        ensure_op(o.size() == 2 && req("ticket").is_string(), "INVALID_WIRE");
        out.op.kind = StageOp::Kind::Check;
        out.op.ticket = req("ticket").as_string();
    } else if (type == "revoke") {
        ensure_op(o.size() == 2 && req("ticket").is_string(), "INVALID_WIRE");
        out.op.kind = StageOp::Kind::Revoke;
        out.op.ticket = req("ticket").as_string();
    } else {
        throw_op("INVALID_WIRE");
    }
    ensure_op(to_json_stage_request(out) == j, "INVALID_WIRE");
    return out;
}

struct StageEntry {
    std::string id;
    std::string project;
    Hash binding;
    std::chrono::steady_clock::time_point deadline;
    std::optional<std::pair<Hash, std::string>> challenge;
};

std::mutex& stage_entries_mutex() {
    static std::mutex m;
    return m;
}
std::vector<StageEntry>& stage_entries() {
    static std::vector<StageEntry> v;
    return v;
}

void purge_expired(std::vector<StageEntry>& entries) {
    auto now = std::chrono::steady_clock::now();
    entries.erase(
        std::remove_if(entries.begin(), entries.end(), [&](const StageEntry& e) {
            return e.deadline <= now;
        }),
        entries.end());
}

std::string issue_stage_entry(
    const std::string& project,
    Hash binding,
    std::optional<std::pair<Hash, std::string>> challenge,
    uint64_t seconds) {
    std::lock_guard<std::mutex> lock(stage_entries_mutex());
    auto& entries = stage_entries();
    purge_expired(entries);
    ensure_op(entries.size() < 64, "RECHECK_REQUIRED");
    std::string id = kaiwu::base::uuid_v4();
    entries.push_back(StageEntry{
        id,
        project,
        std::move(binding),
        std::chrono::steady_clock::now() + std::chrono::seconds(seconds),
        std::move(challenge),
    });
    return id;
}

Json decode_stage_audio(
    const Scope& scope,
    const StagePlan& plan,
    const std::string& wav_hex,
    const std::string& ticket) {
    ensure_op(wav_hex.size() <= 2000000u, "MEDIA_LIMIT");
    auto bytes = kaiwu::base::hex_decode(wav_hex);
    ensure_op(bytes.has_value(), "INVALID_WIRE");
    ensure_op(kaiwu::base::sha256_hex(*bytes) == plan.wav_sha256.value, "NEED_EVIDENCE");

    auto py_env = kaiwu::base::get_env_utf8("MEDIA_PYTHON");
    ensure_op(py_env.has_value(), "CAPABILITY_GAP");
    fs::path python = kaiwu::base::path_from_utf8(*py_env);
    std::error_code ec;
    ensure_op(python.is_absolute() && fs::is_regular_file(python, ec) && !ec, "CAPABILITY_GAP");

    Asset asset;
    asset.id = Id{"stage.wav"};
    asset.sha256 = plan.wav_sha256;
    asset.bytes = Nat{static_cast<uint64_t>(bytes->size())};
    asset.mime = "audio/wav";
    asset.source_ref = Id{"wav-" + ticket};
    asset.license_ref = Id{"license-" + ticket};
    asset.scope = {Id{"local-read"}};

    Source source;
    source.id = Id{"stage.voice"};
    source.asset_id = asset.id;
    source.track = Medium::Audio;
    source.permission_ref = Id{"play-" + ticket};

    Scope audio_scope = scope;
    audio_scope.authorize = [&asset, &source](Purpose purpose, std::string_view ref) -> bool {
        if (purpose == Purpose::Origin) return ref == asset.source_ref.value;
        if (purpose == Purpose::License) return ref == asset.license_ref.value;
        if (purpose == Purpose::Permission) return ref == source.permission_ref.value;
        return false;
    };

    auto rec_res = kaiwu::media::audio::read(python, audio_scope, asset, source, *bytes, 0, 0);
    if (!rec_res.is_ok()) throw_op(rec_res.error());
    const auto& recording = rec_res.value();
    ensure_op(!recording.segments().empty(), "DECODE_FAILED");
    auto span = recording.segments()[0].span_us;
    ensure_op(recording.segments().size() == 1 && plan.windows[1][1].value <= span[1], "INVALID_SPAN");

    auto replay_res = recording.replay(span);
    if (!replay_res.is_ok()) throw_op(replay_res.error());
    const auto& replay = replay_res.value();

    Source out_source = source;
    out_source.span_us = std::array<Nat, 2>{Nat{span[0]}, Nat{span[1]}};

    return Json::object({
        {"asset", to_json(asset)},
        {"source", to_json(out_source)},
        {"replaySha256", Json(kaiwu::base::sha256_hex(replay))},
        {"replayHex", Json(kaiwu::base::hex_encode(replay))},
    });
}

Json dispatch_stage(
    const std::string& id,
    const Identity& identity,
    const Scope& scope,
    const std::vector<const Finding*>& lines,
    const Hash& binding,
    const StageOp& op) {
    switch (op.kind) {
        case StageOp::Kind::Preview: {
            auto vr = validate(op.plan.wav_sha256, scope);
            if (!vr.is_ok()) throw_op(vr.error());
            Nat a = op.plan.windows[0][0];
            Nat b = op.plan.windows[0][1];
            Nat c = op.plan.windows[1][0];
            Nat d = op.plan.windows[1][1];
            ensure_op(a < b && b <= c && c < d && d.value <= 1200000000ull, "INVALID_SPAN");
            ensure_op(
                !is_blank_utf8(op.plan.license) &&
                    utf8_char_count(op.plan.license) <= 100 &&
                    !utf8_has_control(op.plan.license),
                "DENIED");

            Hash plan_hash{canonical_digest_hex(Json::array({to_json(binding), to_json_stage_plan(op.plan)}))};
            std::string code = uuid_v4_simple_10();
            std::string ticket = issue_stage_entry(
                id,
                binding,
                std::make_pair(plan_hash, code),
                300);

            std::printf(
                "Studio %s STAGE LOCAL ONLY rev=%llu wav=%s license=%s windowsUs=[[%llu, %llu], [%llu, %llu]] "
                "xiaoheDemo=%s digest=%s code=%s\n",
                id.c_str(),
                static_cast<unsigned long long>(identity.revision.value),
                op.plan.wav_sha256.value.c_str(),
                kaiwu::base::escape_json_string(op.plan.license).c_str(),
                static_cast<unsigned long long>(a.value),
                static_cast<unsigned long long>(b.value),
                static_cast<unsigned long long>(c.value),
                static_cast<unsigned long long>(d.value),
                op.plan.local_demo ? "true" : "false",
                plan_hash.value.c_str(),
                code.c_str());
            std::fflush(stdout);

            return Json::object({
                {"ticket", Json(std::move(ticket))},
                {"digest", to_json(plan_hash)},
                {"wavSha256", to_json(op.plan.wav_sha256)},
            });
        }
        case StageOp::Kind::Approve: {
            std::pair<Hash, std::string> challenge;
            {
                std::lock_guard<std::mutex> lock(stage_entries_mutex());
                auto& entries = stage_entries();
                purge_expired(entries);
                auto it = std::find_if(entries.begin(), entries.end(), [&](const StageEntry& e) {
                    return e.id == op.ticket && e.project == id &&
                           e.binding == binding && e.challenge.has_value();
                });
                ensure_op(it != entries.end(), "RECHECK_REQUIRED");
                challenge = std::move(*it->challenge);
                *it = std::move(entries.back());
                entries.pop_back();
            }

            Hash expected_hash{canonical_digest_hex(Json::array({to_json(binding), to_json_stage_plan(op.plan)}))};
            ensure_op(op.code == challenge.second && challenge.first == expected_hash, "DENIED");

            Json audio = decode_stage_audio(scope, op.plan, op.wav_hex, op.ticket);
            std::string lease = issue_stage_entry(id, binding, std::nullopt, 600);

            Json::Array lines_j;
            for (const Finding* f : lines) lines_j.push_back(to_json(*f));

            return Json::object({
                {"ticket", Json(std::move(lease))},
                {"approvalRef", Json(op.ticket)},
                {"identity", to_json(identity)},
                {"lines", Json(std::move(lines_j))},
                {"windows", Json::array({
                    Json::array({to_json(op.plan.windows[0][0]), to_json(op.plan.windows[0][1])}),
                    Json::array({to_json(op.plan.windows[1][0]), to_json(op.plan.windows[1][1])}),
                })},
                {"localDemo", Json(op.plan.local_demo)},
                {"audio", std::move(audio)},
                {"expiresAt", Json(kaiwu::base::unix_epoch_ms() + 600000LL)},
            });
        }
        case StageOp::Kind::Check:
        case StageOp::Kind::Revoke: {
            std::lock_guard<std::mutex> lock(stage_entries_mutex());
            auto& entries = stage_entries();
            purge_expired(entries);
            auto it = std::find_if(entries.begin(), entries.end(), [&](const StageEntry& e) {
                return e.id == op.ticket && e.project == id && e.binding == binding;
            });
            ensure_op(it != entries.end(), "DENIED");
            bool is_revoke = (op.kind == StageOp::Kind::Revoke);
            if (is_revoke) {
                *it = std::move(entries.back());
                entries.pop_back();
            } else {
                ensure_op(!it->challenge.has_value(), "DENIED");
            }
            return Json::object({{"active", Json(!is_revoke)}});
        }
    }
    throw_op("DENIED");
}

} // namespace

Json handle_studio_stage(
    const Service& s,
    Actor actor,
    const std::string& id,
    const Json& body) {
    ensure_op(
        actor == Actor::Workbench && body.is_object() &&
            body.contains("projectId") && body.at("projectId").is_string() &&
            body.at("projectId").as_string() == id,
        "DENIED");
    ensure_op(
        kaiwu::contracts::is_valid_project_id(id) &&
            body.size() == 2 && body.contains("stage"),
        "INVALID_WIRE");

    StageRequest req = parse_stage_request(body.at("stage"));

    auto proj_res = s.snapshot(actor, id);
    if (!proj_res.is_ok()) throw_op(proj_res.error());
    const Project& project = proj_res.value();
    ensure_op(project.identity.revision == req.base_rev, "STALE_BASE");

    std::vector<const Finding*> lines;
    for (std::string_view target : {"event.title", "event.date"}) {
        std::string expected_id = "confirmed." + std::string(target);
        const Finding* found = nullptr;
        for (const auto& f : project.findings) {
            if (f.target.value == target && f.kind == FindingKind::Confirmed && f.id.value == expected_id) {
                found = &f;
                break;
            }
        }
        ensure_op(found != nullptr, "NEED_EVIDENCE");
        bool is_unresolved = std::any_of(project.unresolved.begin(), project.unresolved.end(), [&](const Id& u) {
            return u == found->target;
        });
        ensure_op(!is_unresolved && found->value.has_value() && !is_blank_utf8(*found->value), "NEED_EVIDENCE");

        std::string val_hash = kaiwu::base::sha256_hex(*found->value);
        bool layer_ok = std::any_of(project.layers.begin(), project.layers.end(), [&](const Layer& l) {
            return l.id == found->target &&
                   std::find(l.business_refs.begin(), l.business_refs.end(), found->id) != l.business_refs.end() &&
                   l.payload_ref.value == val_hash;
        });
        ensure_op(layer_ok, "NEED_EVIDENCE");
        lines.push_back(found);
    }

    if (req.op.kind == StageOp::Kind::Preview || req.op.kind == StageOp::Kind::Approve) {
        auto pv = s.poster_view(id, req.base_rev);
        if (!pv.is_ok()) throw_op(pv.error());
        const Json& view = pv.value().first;
        ensure_op(
            view.is_object() && view.contains("pending") &&
                view.at("pending").is_array() && view.at("pending").empty(),
            "RECHECK_REQUIRED");
    }

    std::optional<Json> reply_out;
    std::string caught;
    auto pres = s.with_provider<int>(
        actor,
        id,
        req.base_rev,
        [&](const Scope& scope, const kaiwu::project::Access& access, Nat epoch, const fs::path& root) -> Result<int> {
            for (const Finding* f : lines) {
                if (!f->decision_ref.has_value()) {
                    return Result<int>::err("NEED_EVIDENCE");
                }
                if (std::find(access.decisions.begin(), access.decisions.end(), *f->decision_ref) ==
                    access.decisions.end()) {
                    return Result<int>::err("DENIED");
                }
            }
            Json::Array lines_j;
            for (const Finding* f : lines) lines_j.push_back(to_json(*f));
            Hash binding{canonical_digest_hex(Json::array({
                Json(kaiwu::base::path_to_utf8(root)),
                to_json(project.identity),
                Json(std::move(lines_j)),
                to_json(epoch),
                kaiwu::project::to_json(access),
            }))};
            try {
                reply_out = dispatch_stage(id, project.identity, scope, lines, binding, req.op);
            } catch (const StudioOpError& e) {
                caught = e.code;
                return Result<int>::err("DENIED");
            }
            return Result<int>::ok(0);
        });

    if (!caught.empty()) throw_op(caught);
    if (!pres.is_ok()) throw_op(pres.error());
    ensure_op(reply_out.has_value(), "DENIED");
    return std::move(*reply_out);
}

} // namespace kaiwu::cli::ops
