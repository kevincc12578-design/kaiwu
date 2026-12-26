#include "base/crypto.hpp"
#include "base/fs_util.hpp"
#include "base/json.hpp"
#include "contracts/contract.hpp"
#include "contracts/hash.hpp"
#include "contracts/v37.hpp"
#include "knowledge/knowledge.hpp"
#include "media/media.hpp"
#include "motion/motion.hpp"
#include "project/project.hpp"

#ifndef NOMINMAX
#define NOMINMAX
#endif
#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#include <windows.h>

#include <algorithm>
#include <cmath>
#include <filesystem>
#include <functional>
#include <iostream>
#include <map>
#include <sstream>
#include <stdexcept>
#include <string>
#include <thread>
#include <vector>

namespace {

using kaiwu::base::Json;
namespace v37 = kaiwu::contracts::v37;
namespace kb = kaiwu::knowledge;
namespace proj = kaiwu::project;

int g_passed = 0;
int g_failed = 0;

struct TestFailure : std::runtime_error {
    using std::runtime_error::runtime_error;
};

#define KW_CHECK(cond)                                                                             \
    do {                                                                                           \
        if (!(cond)) {                                                                             \
            std::ostringstream oss_;                                                               \
            oss_ << "CHECK FAILED at line " << __LINE__ << ": " #cond;                             \
            throw TestFailure(oss_.str());                                                         \
        }                                                                                          \
    } while (0)

#define KW_CHECK_EQ(a, b)                                                                          \
    do {                                                                                           \
        auto va_ = (a);                                                                            \
        auto vb_ = (b);                                                                            \
        if (!(va_ == vb_)) {                                                                       \
            std::ostringstream oss_;                                                               \
            oss_ << "CHECK_EQ FAILED at line " << __LINE__ << ": " #a " != " #b;                   \
            throw TestFailure(oss_.str());                                                         \
        }                                                                                          \
    } while (0)

#define KW_CHECK_ERR(res, expected_code)                                                           \
    do {                                                                                           \
        const auto& r_ = (res);                                                                    \
        if (!r_.is_err() || std::string_view(r_.error()) != (expected_code)) {                     \
            std::ostringstream oss_;                                                               \
            oss_ << "CHECK_ERR FAILED at line " << __LINE__ << ": expected " << (expected_code)    \
                 << ", got " << (r_.is_err() ? r_.error() : "<OK>");                               \
            throw TestFailure(oss_.str());                                                         \
        }                                                                                          \
    } while (0)

struct TempDirGuard {
    std::filesystem::path path;
    explicit TempDirGuard(std::string_view prefix = "kw-v37-test-")
        : path(kaiwu::base::create_temp_dir(prefix)) {}
    ~TempDirGuard() { kaiwu::base::remove_all_safe(path); }
};

std::filesystem::path repo_root() {
    std::filesystem::path cur = std::filesystem::current_path();
    for (int i = 0; i < 6; ++i) {
        if (std::filesystem::exists(cur / "tests" / "v37" / "R01" / "cases.json")) {
            return cur;
        }
        if (!cur.has_parent_path()) break;
        cur = cur.parent_path();
    }
    return kaiwu::base::path_from_utf8("D:\\orca库\\开物v3.7");
}

std::string read_repo_text(std::string_view rel) {
    auto full = repo_root() / kaiwu::base::path_from_utf8(rel);
    auto txt = kaiwu::base::read_file_text(full);
    if (!txt.has_value()) {
        throw TestFailure("Failed to read fixture: " + std::string(rel));
    }
    std::string s = std::move(*txt);
    if (s.size() >= 3 && static_cast<uint8_t>(s[0]) == 0xEF &&
        static_cast<uint8_t>(s[1]) == 0xBB && static_cast<uint8_t>(s[2]) == 0xBF) {
        s.erase(0, 3);
    }
    return s;
}

std::vector<uint8_t> read_repo_bytes(std::string_view rel) {
    auto full = repo_root() / kaiwu::base::path_from_utf8(rel);
    auto b = kaiwu::base::read_file_bytes(full);
    if (!b.has_value()) {
        throw TestFailure("Failed to read binary fixture: " + std::string(rel));
    }
    return std::move(*b);
}

Json parse_repo_json(std::string_view rel) {
    return kaiwu::base::parse_json(read_repo_text(rel));
}

kaiwu::contracts::EUContractGraph load_aurora_eu() {
    Json j = parse_repo_json("apps/workbench/templates/v34/v34-defined-aurora/contract.json");
    return kaiwu::contracts::from_json<kaiwu::contracts::EUContractGraph>(j);
}

// JSON Pointer mutation helper (RFC 6901 subset for MX02 vectors)
Json& json_pointer_mut(Json& root, std::string_view ptr) {
    Json* cur = &root;
    size_t i = 0;
    while (i < ptr.size()) {
        KW_CHECK(ptr[i] == '/');
        ++i;
        size_t next = ptr.find('/', i);
        std::string_view tok = (next == std::string_view::npos) ? ptr.substr(i) : ptr.substr(i, next - i);
        i = (next == std::string_view::npos) ? ptr.size() : next;
        if (cur->is_array()) {
            size_t idx = std::stoull(std::string(tok));
            cur = &(*cur)[idx];
        } else {
            cur = &(*cur)[tok];
        }
    }
    return *cur;
}

v37::Id mkid(std::string_view s) { return v37::Id{std::string(s)}; }

// ============================================================================
// Suite 1: kaiwu::motion (MX02, MX03, MX07)
// ============================================================================
void test_motion_vectors_and_mx03_mx07() {
    auto eu = load_aurora_eu();
    Json f = parse_repo_json("tests/v37/MX02/fixture.json");

    auto open_motion = [&](const Json& input) -> v37::Result<kaiwu::motion::Motion> {
        v37::Scope scope{"mx02", 1, [](v37::Purpose, std::string_view) { return false; }, &eu};
        auto tl = v37::decode<v37::Timeline>(kaiwu::base::dump_json(input["timeline"]), scope);
        if (!tl.is_ok()) return v37::Result<kaiwu::motion::Motion>::err(tl.error());
        auto sp = kaiwu::motion::springs_from_json(input["springs"]);
        if (!sp.is_ok()) return v37::Result<kaiwu::motion::Motion>::err("INVALID_SPRING");
        return kaiwu::motion::Motion::create(std::move(tl.value()), std::move(sp.value()), scope);
    };

    // 1. All reject vectors
    const auto& rejects = f["rejects"].as_array();
    KW_CHECK(!rejects.empty());
    for (const auto& c : rejects) {
        Json input = f;
        json_pointer_mut(input, c[0].as_string()) = c[1];
        auto res = open_motion(input);
        KW_CHECK_ERR(res, c[2].as_string());
    }

    // 2. Exact 128-bit products & empty timeline
    {
        Json f2 = f;
        constexpr uint64_t kMax = (uint64_t{1} << 53) - 1;
        f2["timeline"]["durationUs"] = Json(kMax);
        f2["timeline"]["fps"] = Json::object({{"num", Json(kMax)}, {"den", Json(kMax)}});
        auto m_r = open_motion(f2);
        KW_CHECK(m_r.is_ok());
        auto& m = m_r.value();
        KW_CHECK_EQ(m.frame_count(), 9007199255ULL);
        auto fu = m.frame_us(9007199254ULL);
        KW_CHECK(fu.is_ok());
        KW_CHECK_EQ(fu.value(), 9007199254000000ULL);
        KW_CHECK_ERR(m.frame_us(UINT64_MAX), "INVALID_FRAME");
        KW_CHECK_ERR(m.sample(kMax - 1), "CHECKPOINT_LIMIT");

        v37::Timeline empty_tl = m.timeline();
        empty_tl.tracks.clear();
        empty_tl.markers.clear();
        empty_tl.duration_us = v37::Nat{0};
        Json empty_in = Json::object({
            {"timeline", v37::to_json(empty_tl)},
            {"springs", Json::object()},
        });
        auto empty_r = open_motion(empty_in);
        KW_CHECK(empty_r.is_ok());
        KW_CHECK_EQ(empty_r.value().frame_count(), 0ULL);
        KW_CHECK_ERR(empty_r.value().sample(0), "INVALID_TIME");
    }

    // 3. Reopen & scrub determinism (30/1 and 30000/1001)
    {
        std::pair<std::pair<uint64_t, uint64_t>, uint64_t> cases[2] = {
            {{30, 1}, 5966666},
            {{30000, 1001}, 5972633},
        };
        for (auto [fps_pair, last_us] : cases) {
            Json f3 = f;
            f3["timeline"]["fps"] = Json::object({
                {"num", Json(fps_pair.first)},
                {"den", Json(fps_pair.second)},
            });
            auto m_r = open_motion(f3);
            KW_CHECK(m_r.is_ok());
            auto& m = m_r.value();
            Json saved = Json::object({
                {"timeline", v37::to_json(m.timeline())},
                {"springs", kaiwu::motion::to_json(m.springs())},
            });
            auto restored_r = open_motion(kaiwu::base::parse_json(kaiwu::base::dump_json(saved)));
            KW_CHECK(restored_r.is_ok());
            auto& restored = restored_r.value();

            KW_CHECK_EQ(m.frame_count(), 180ULL);
            KW_CHECK_EQ(m.frame_us(0).value(), 0ULL);
            KW_CHECK_EQ(m.frame_us(179).value(), last_us);
            KW_CHECK_ERR(m.frame_us(180), "INVALID_FRAME");
            KW_CHECK_ERR(m.sample(6000000), "INVALID_TIME");

            for (uint64_t n = 0; n < 180; ++n) {
                uint64_t us = m.frame_us(n).value();
                auto st = m.sample(us).value();
                KW_CHECK_EQ(st[2].checkpoint_us.value(), (us / 256000ULL) * 256000ULL);
                KW_CHECK(std::abs(st[4].value - static_cast<double>(us) / 100000.0) < 1e-10);
            }
            const auto& jumps = f["jumps"].as_array();
            for (int rep = 0; rep < 20; ++rep) {
                for (auto it = jumps.rbegin(); it != jumps.rend(); ++it) {
                    uint64_t t = it->as_uint64();
                    KW_CHECK(restored.sample(t).value() == m.sample(t).value());
                }
            }
            for (int n = 179; n >= 0; --n) {
                uint64_t us = restored.frame_us(static_cast<uint64_t>(n)).value();
                KW_CHECK(restored.sample(us).value() == m.sample(us).value());
            }
        }
    }

    // 4. MX03 clipped_frame
    {
        Json saved = parse_repo_json("docs/v37/evidence/MX03/source.json");
        v37::Scope scope{"v34-defined-aurora", 9, [](v37::Purpose, std::string_view) { return false; }, &eu};
        const Json& data = saved["motion"];
        std::map<std::string, std::array<uint64_t, 2>> clips;
        for (const auto& [k, v] : data["clips"].as_object()) {
            clips[k] = {v[0].as_uint64(), v[1].as_uint64()};
        }
        std::pair<uint64_t, uint64_t> rates[2] = {{30, 1}, {30000, 1001}};
        for (auto [num, den] : rates) {
            Json raw = saved["doc"]["project"]["timelines"][0];
            raw["fps"] = Json::object({{"num", Json(num)}, {"den", Json(den)}});
            auto tl = v37::decode<v37::Timeline>(kaiwu::base::dump_json(raw), scope);
            KW_CHECK(tl.is_ok());
            auto sp = kaiwu::motion::springs_from_json(data["springs"]);
            KW_CHECK(sp.is_ok());
            auto m_r = kaiwu::motion::Motion::create(std::move(tl.value()), std::move(sp.value()), scope);
            KW_CHECK(m_r.is_ok());
            auto& m = m_r.value();
            KW_CHECK_EQ(m.frame_count(), 180ULL);

            auto bad = clips;
            bad["missing"] = {1, 2};
            KW_CHECK_ERR(m.clipped_frame(0, bad), "INVALID_CLIP");
            for (auto span : std::array<std::array<uint64_t, 2>, 2>{{{1, 1}, {1, 6000001}}}) {
                auto b2 = clips;
                b2.begin()->second = span;
                KW_CHECK_ERR(m.clipped_frame(0, b2), "INVALID_CLIP");
            }
            KW_CHECK_ERR(m.clipped_frame(180, clips), "INVALID_FRAME");

            std::vector<std::vector<std::optional<kaiwu::motion::Sample>>> states;
            for (uint64_t i = 0; i < 180; ++i) {
                uint64_t us = m.frame_us(i).value();
                auto vals = m.clipped_frame(i, clips).value();
                KW_CHECK_EQ(vals[1].has_value(), (us >= 400000ULL && us < 5000000ULL));
                states.push_back(std::move(vals));
            }
            for (int r = 0; r < 5; ++r) {
                for (int i = 179; i >= 0; --i) {
                    KW_CHECK(m.clipped_frame(static_cast<uint64_t>(i), clips).value() ==
                             states[static_cast<size_t>(i)]);
                }
            }
        }
    }

    // 5. MX07 sync::Mixer & date_offset
    {
        using namespace kaiwu::motion::sync;
        uint64_t expected = 3'200'000ULL;
        std::pair<uint64_t, bool> pairs[4] = {
            {3'440'000ULL, false},
            {3'200'000ULL, true},
            {3'120'000ULL, true},
            {3'280'001ULL, false},
        };
        for (auto [actual, pass] : pairs) {
            auto r = date_offset(expected, actual).value().value();
            KW_CHECK_EQ(r.first, static_cast<int64_t>(actual) - static_cast<int64_t>(expected));
            KW_CHECK_EQ(r.second, pass);
        }
        KW_CHECK(!date_offset(expected, std::nullopt).value().has_value());
        KW_CHECK(date_offset(expected, UINT64_MAX).is_err());

        Manual patch{100, 200, 0.0};
        auto mix = Mixer::create(300, {patch}).value();
        for (uint64_t t : {100ULL, 199ULL, 200ULL, 99ULL, 100ULL}) {
            auto playing = mix.sample(t, true, 0.6).value();
            if (t >= 100 && t < 200) {
                KW_CHECK_EQ(playing.first, Writer::Manual);
                KW_CHECK_EQ(playing.second, 0.0);
            } else {
                KW_CHECK_EQ(playing.first, Writer::Audio);
                KW_CHECK_EQ(playing.second, 0.6);
            }
            auto paused = mix.sample(t, false, 0.6).value();
            KW_CHECK_EQ(paused.first, Writer::Rest);
            KW_CHECK_EQ(paused.second, 0.0);
        }
        KW_CHECK_EQ(mix.sample(300, true, 0.6).value().first, Writer::Rest);
        KW_CHECK(mix.sample(301, true, 0.6).is_err());
        KW_CHECK(Mixer::create(300, {patch, patch}).is_err());
        KW_CHECK(Mixer::create(300, {Manual{100, 200, std::numeric_limits<double>::quiet_NaN()}}).is_err());
    }
}

// ============================================================================
// Suite 2: kaiwu::media (audio & video boundaries + embedded scripts)
// ============================================================================
void test_media_boundaries() {
    using namespace kaiwu::media;
    KW_CHECK(RESPONSES_CLIENT.find("def run(") != std::string_view::npos);
    KW_CHECK(RESPONSES_CLIENT.find("gpt-6.3-astra") != std::string_view::npos);

    // Audio budget boundary checks (B03 context_exhausted)
    KW_CHECK_ERR(audio::budget(uint64_t{64} << 20, 16000, 1), "MEDIA_LIMIT");
    KW_CHECK_EQ(audio::budget((uint64_t{64} << 20) - 7, 48000, 2).value(), 1ULL);
    KW_CHECK_EQ(audio::budget(0, 8000, 1).value(), 1200ULL * 8000ULL);
    uint64_t wav_size = audio::budget(0, 48000, 2).value() * 4 + 44;
    uint64_t b64_size = ((wav_size + 2) / 3) * 4 + 22;
    KW_CHECK(b64_size <= (uint64_t{50} << 20));
    KW_CHECK_ERR(audio::budget(0, 4000, 1), "UNSUPPORTED_MEDIA");
    KW_CHECK_ERR(audio::budget(0, 48000, 3), "UNSUPPORTED_MEDIA");

    // Audio & Video authorization boundaries
    auto eu = load_aurora_eu();
    v37::Scope scope{
        "B03", 1,
        [](v37::Purpose, std::string_view id) {
            return id == "fixture" || id == "local" || id == "sound" || id == "local-read";
        },
        &eu,
    };
    std::vector<uint8_t> bytes = {1, 2, 3, 4};
    v37::Asset asset;
    asset.id = mkid("voice-01");
    asset.sha256 = v37::Hash{kaiwu::base::sha256_hex(bytes)};
    asset.bytes = v37::Nat{bytes.size()};
    asset.mime = "audio/wav";
    asset.source_ref = mkid("fixture");
    asset.license_ref = mkid("local");
    asset.scope = {mkid("local-read")};

    v37::Source src;
    src.id = mkid("a");
    src.asset_id = asset.id;
    src.track = v37::Medium::Audio;
    src.permission_ref = mkid("sound");

    // Relative python path -> CAPABILITY_GAP
    KW_CHECK_ERR(audio::read("python.exe", scope, asset, src, bytes, 0, 0), "CAPABILITY_GAP");
    // Tampered bytes -> NEED_EVIDENCE
    std::vector<uint8_t> bad_bytes = {1, 2, 3, 5};
    KW_CHECK_ERR(audio::read("C:\\nonexistent\\python.exe", scope, asset, src, bad_bytes, 0, 0), "NEED_EVIDENCE");
    // Wrong mime -> UNSUPPORTED_MEDIA
    v37::Asset bad_mime = asset;
    bad_mime.mime = "video/mp4";
    KW_CHECK_ERR(audio::read("C:\\nonexistent\\python.exe", scope, bad_mime, src, bytes, 0, 0), "UNSUPPORTED_MEDIA");
    // Mismatched source asset -> DENIED
    v37::Source bad_src = src;
    bad_src.asset_id = mkid("other");
    KW_CHECK_ERR(audio::read("C:\\nonexistent\\python.exe", scope, asset, bad_src, bytes, 0, 0), "DENIED");

    // Video strict call parse & region/size/span boundaries
    Json clip_call = Json::object({
        {"call_id", Json("c1")},
        {"video_id", Json("vid-1")},
        {"request", Json::object({
            {"kind", Json("clip")},
            {"start_seconds", Json(0.5)},
            {"end_seconds", Json(1.5)},
            {"region", Json::array({Json(0.0), Json(0.0), Json(0.5), Json(0.5)})},
            {"max_edge", Json(1024)},
            {"modalities", Json("both")},
        })},
    });
    auto parsed_call = video::call_from_json(clip_call);
    KW_CHECK(parsed_call.is_ok());
    Json bad_call = clip_call;
    bad_call["extra"] = Json(1);
    KW_CHECK_ERR(video::call_from_json(bad_call), "INVALID_WIRE");

    v37::Asset vasset = asset;
    vasset.id = mkid("vid-1");
    vasset.mime = "video/mp4";
    v37::Source vsrc = src;
    vsrc.id = mkid("v");
    vsrc.asset_id = vasset.id;
    vsrc.track = v37::Medium::Video;
    vsrc.span_us = std::array<v37::Nat, 2>{v37::Nat{0}, v37::Nat{1'000'000}};

    // Exceeds video grant span -> DENIED
    video::Input vin{&vasset, &vsrc, nullptr, &bytes};
    KW_CHECK_ERR(video::read("C:\\python.exe", scope, vin, parsed_call.value()), "DENIED");

    // Invalid region -> INVALID_REGION
    vsrc.span_us = std::array<v37::Nat, 2>{v37::Nat{0}, v37::Nat{5'000'000}};
    auto bad_reg = parsed_call.value();
    bad_reg.request.region = {0.6, 0.0, 0.5, 0.5};
    KW_CHECK_ERR(video::read("C:\\python.exe", scope, vin, bad_reg), "INVALID_REGION");

    // Invalid max_edge -> INVALID_SIZE
    auto bad_sz = parsed_call.value();
    bad_sz.request.max_edge = 9000;
    KW_CHECK_ERR(video::read("C:\\python.exe", scope, vin, bad_sz), "INVALID_SIZE");
}

// ============================================================================
// Suite 3: kaiwu::knowledge (ledger, triage, repro, query, candidates, metrics)
// ============================================================================
kb::ledger::Record make_seed_record(size_t n) {
    Json seeds = parse_repo_json("开物v3.7_知识与错题本_种子库.json");
    const Json& seed = seeds["issues"][n - 1];
    char path_buf[128];
    std::snprintf(path_buf, sizeof(path_buf), "tests/v37/fixtures/notebook/WK-%03zu.json", n);
    Json input = parse_repo_json(path_buf);

    kb::ledger::Pattern pat{
        input["code"].as_string(),
        "3.6",
        "count",
        0,
    };
    kb::ledger::Incident inc;
    inc.event_id = "fixture-" + std::to_string(n);
    inc.issue_id = seed["id"].as_string();
    inc.at = "2026-12-12T00:00:00Z";
    inc.actor = "fixture";
    inc.project_rev = 0;
    inc.pin_hash = kaiwu::contracts::sha256_hex(kaiwu::contracts::canonical_json(input));
    inc.scope = "isolated";
    inc.domain = "engineering";
    inc.object_ref = seed["id"].as_string();
    inc.environment_hash = kaiwu::contracts::sha256_hex(kaiwu::contracts::canonical_json(Json::array({
        seeds["baseline"], Json("Windows"), Json("msvc 19"), Json("Node 24"),
    })));
    inc.evidence_ref = "seed-" + kaiwu::contracts::sha256_hex(kaiwu::contracts::canonical_json(seed));
    inc.expected = input["expected"].as_string();
    inc.actual = seed["actual"].as_string();
    inc.steps = {seed["steps"].as_string(), "python -B tests/v37/K01/run.py"};
    inc.assertion_id = pat.code;
    inc.cause_class = kb::ledger::Cause::Unresolved;
    inc.owner = "audit";
    inc.state = kb::ledger::State::Open;
    inc.fingerprint = pat.fingerprint(inc);
    return kb::ledger::Record{std::move(inc), std::move(pat)};
}

void test_kb_ledger_and_triage() {
    // 1. Seed reopen, recurrence, privacy, and 6-thread concurrent append
    {
        TempDirGuard dir;
        auto book = kb::ledger::Ledger::open(dir.path).value();
        for (size_t n = 1; n <= 3; ++n) {
            auto row = make_seed_record(n);
            KW_CHECK(book.append(row).value() == true);
            KW_CHECK(book.append(row).value() == false); // idempotent
        }
        auto reopened = kb::ledger::Ledger::open(dir.path).value().records().value();
        KW_CHECK_EQ(reopened.size(), 3ULL);
        for (size_t n = 1; n <= 3; ++n) {
            KW_CHECK(reopened[n - 1] == make_seed_record(n));
        }

        // Strict wire privacy: reject explicit null on optional present fields & unknown fields
        auto r1 = make_seed_record(1);
        Json w1 = kb::ledger::to_json(r1);
        w1["incident"]["ruleRef"] = Json::null();
        KW_CHECK(kb::ledger::record_from_json(w1).is_err());
        Json w2 = kb::ledger::to_json(r1);
        w2["incident"]["unknown"] = Json(1);
        KW_CHECK(kb::ledger::record_from_json(w2).is_err());

        // Concurrent append race (6 threads, exactly 1 wins)
        TempDirGuard dir2;
        auto cbook = kb::ledger::Ledger::open(dir2.path).value();
        auto row = make_seed_record(1);
        std::vector<std::thread> threads;
        std::vector<int> wins(6, 0);
        for (int i = 0; i < 6; ++i) {
            threads.emplace_back([&, i]() {
                auto res = cbook.append(row);
                if (res.is_ok() && res.value()) wins[static_cast<size_t>(i)] = 1;
            });
        }
        for (auto& t : threads) t.join();
        int sum = 0;
        for (int w : wins) sum += w;
        KW_CHECK_EQ(sum, 1);
        KW_CHECK_EQ(cbook.records().value().size(), 1ULL);
    }

    // 2. K03 triage 5-route matrix + scope isolation
    {
        Json cases = parse_repo_json("tests/v37/K03/cases.json");
        TempDirGuard dir;
        kb::triage::Access auth{"operator", "private", [](std::string_view) { return true; }};
        std::set<std::string> routes;
        for (const auto& c : cases.as_array()) {
            std::string code = c[0].as_string();
            std::string expected = c[1].as_string();
            std::string actual = c[2].as_string();
            auto cause = kb::ledger::cause_from_string(c[3].as_string()).value();
            std::string route_s = c[4].as_string();
            std::string rule_s = c[5].as_string();

            auto book = kb::ledger::Ledger::open(dir.path).value();
            kb::ledger::Pattern pat{code, "3.7", "count", 0};
            kb::ledger::Incident inc;
            inc.event_id = code + "-original";
            inc.issue_id = code;
            inc.at = "2026-12-13T00:00:00Z";
            inc.actor = "reporter";
            inc.project_rev = 7;
            inc.pin_hash = kaiwu::contracts::sha256_hex("pin");
            inc.scope = "private";
            inc.domain = "fixture";
            inc.object_ref = "board";
            inc.environment_hash = kaiwu::contracts::sha256_hex("env");
            inc.evidence_ref = "proof-" + code;
            inc.expected = expected;
            inc.actual = actual;
            inc.steps = {"replay-" + code};
            inc.assertion_id = code;
            inc.cause_class = kb::ledger::Cause::Unresolved;
            inc.owner = "support";
            inc.state = kb::ledger::State::Open;
            inc.fingerprint = pat.fingerprint(inc);
            kb::ledger::Record row{std::move(inc), std::move(pat)};
            KW_CHECK(book.append(row).value());

            auto rows = book.records().value();
            auto before = kb::triage::status(rows, auth, code).value();
            KW_CHECK_EQ(before.route, kb::triage::Route::AwaitAttribution);

            kb::triage::Request req{
                row.incident.event_id + "-triage",
                row.incident.event_id,
                "2026-12-13T00:01:00Z",
                cause,
                "maintainer",
                "assessment-" + code,
            };
            auto next = kb::triage::plan(rows, auth, req).value();
            KW_CHECK(next.has_value());
            KW_CHECK(book.append(*next).value());
            rows = kb::ledger::Ledger::open(dir.path).value().records().value();
            // Idempotent re-plan returns nullopt
            KW_CHECK(!kb::triage::plan(rows, auth, req).value().has_value());
            auto after = kb::triage::status(rows, auth, code).value();
            KW_CHECK_EQ(kb::triage::to_string(after.route), route_s);
            KW_CHECK_EQ(kb::triage::to_string(after.rule_state), rule_s);
            routes.insert(route_s);
        }
        KW_CHECK_EQ(routes.size(), 5ULL);
    }
}

void test_kb_repro_query_candidates_metrics() {
    auto eu = load_aurora_eu();
    const std::string proj_id = "v34-defined-aurora";
    v37::Scope scope{proj_id, 7, [](v37::Purpose, std::string_view) { return true; }, &eu};

    // 1. K06 Repro extract & strict byte-exact replay (ANCHOR & ACCENT)
    {
        Json r01 = parse_repo_json("tests/v37/R01/cases.json");
        auto still = read_repo_bytes("tests/v37/K06/still.png");
        auto audio = read_repo_bytes("tests/v37/K06/voice.wav");

        auto build_repro = [&](std::string_view assertion, kb::ledger::Cause cause) {
            Json doc = r01["docs"]["Project"];
            doc["assets"][0]["sha256"] = Json(kaiwu::contracts::sha256_hex(still));
            doc["assets"][0]["bytes"] = Json(static_cast<uint64_t>(still.size()));
            doc["assets"].push_back(Json::object({
                {"id", Json("voice.wav")},
                {"sha256", Json(kaiwu::contracts::sha256_hex(audio))},
                {"bytes", Json(static_cast<uint64_t>(audio.size()))},
                {"mime", Json("audio/wav")},
                {"sourceRef", Json("microphone")},
                {"licenseRef", Json("private-license")},
                {"scope", Json::array({Json("local")})},
            }));
            doc["sources"].push_back(Json::object({
                {"id", Json("speech")},
                {"assetId", Json("voice.wav")},
                {"track", Json("audio")},
                {"permissionRef", Json("private-audio")},
            }));
            doc["findings"][0]["value"] = Json("SECRET_NAME C:\\private\\portrait.jpg");
            doc["findings"][0]["sourceIds"] = Json::array({Json("src"), Json("speech")});
            doc["boards"][0]["layerIds"][1] = Json("date");
            Json& layer = doc["layers"][1];
            layer["id"] = Json("date");
            layer["kind"] = Json("text");
            layer["assetIds"] = Json::array();
            layer["matrix"] = Json::array({Json(1), Json(0), Json(0), Json(1), Json(1378.567), Json(600)});
            layer["parentId"] = Json::null();
            doc["timelines"] = Json::array({Json::object({
                {"id", Json("private-timeline")},
                {"durationUs", Json(8'000'000ULL)},
                {"clock", Json("audio")},
                {"fps", Json::object({{"num", Json(30)}, {"den", Json(1)}})},
                {"markers", Json::array({Json::object({
                    {"id", Json("date")},
                    {"atUs", Json(1'600'000ULL)},
                    {"source", Json("audio")},
                    {"sourceRef", Json("speech")},
                })})},
                {"tracks", Json::array({Json::object({
                    {"id", Json("private-track")},
                    {"target", Json("date")},
                    {"property", Json("accent")},
                    {"channel", Json("visual")},
                    {"priority", Json(0)},
                    {"onReduce", Json("still")},
                    {"interpolation", Json("step")},
                    {"keys", Json::array({
                        Json::object({{"t", Json(0)}, {"v", Json(0)}}),
                        Json::object({{"t", Json(1'840'000ULL)}, {"v", Json(1)}}),
                        Json::object({{"t", Json(4'900'000ULL)}, {"v", Json(0)}}),
                    })},
                })})},
            })});
            auto project = v37::from_wire_json<v37::Project>(doc).value();
            bool is_acc = (assertion == kb::repro::ACCENT);
            kb::ledger::Pattern pat{
                std::string(assertion), "3.7", is_acc ? "ms" : "px", is_acc ? 80ULL : 0ULL};
            kb::ledger::Incident inc;
            inc.event_id = "original-private";
            inc.issue_id = "private-issue";
            inc.at = "2026-12-13T00:00:00Z";
            inc.actor = "SECRET_ACTOR";
            inc.project_rev = 7;
            inc.pin_hash = project.pin_hash.value;
            inc.scope = proj_id;
            inc.domain = is_acc ? "motion" : "graphic";
            inc.object_ref = "date";
            inc.environment_hash = std::string(64, 'd');
            inc.evidence_ref = "portrait.jpg";
            inc.expected = "pass";
            inc.actual = "SECRET_DATA";
            inc.steps = {"SECRET_STEP"};
            inc.assertion_id = std::string(assertion);
            inc.cause_class = kb::ledger::Cause::Unresolved;
            inc.owner = "private-owner";
            inc.state = kb::ledger::State::Open;
            inc.fingerprint = pat.fingerprint(inc);
            std::vector<kb::ledger::Record> rows{kb::ledger::Record{inc, pat}};
            kb::triage::Access ta{"reviewer", proj_id, [](std::string_view) { return true; }};
            auto next = kb::triage::plan(rows, ta, kb::triage::Request{
                "classified-private", "original-private", "2026-12-13T00:00:01Z",
                cause, "private-owner", "diagnosis"
            }).value().value();
            rows.push_back(std::move(next));
            return std::make_pair(std::move(project), std::move(rows));
        };

        auto [p1, r1] = build_repro(kb::repro::ANCHOR, kb::ledger::Cause::Knowledge);
        auto b1 = kb::repro::extract(scope, p1, r1, "classified-private", [](const auto&) { return true; });
        KW_CHECK(b1.is_ok());
        std::string s1(b1.value().begin(), b1.value().end());
        KW_CHECK(s1.find("SECRET") == std::string::npos);
        KW_CHECK_EQ(kb::repro::replay(s1).value(), kb::repro::Failure::Right);

        auto [p2, r2] = build_repro(kb::repro::ACCENT, kb::ledger::Cause::Knowledge);
        auto b2 = kb::repro::extract(scope, p2, r2, "classified-private", [](const auto&) { return true; });
        KW_CHECK(b2.is_ok());
        std::string s2(b2.value().begin(), b2.value().end());
        KW_CHECK_EQ(kb::repro::replay(s2).value(), kb::repro::Failure::Late);
        // Reject trailing space, duplicate key, perturbed timestamp
        KW_CHECK_EQ(kb::repro::replay(s2 + " ").error(), kb::repro::Error::InvalidSample);
        auto dup = s2;
        dup.replace(dup.find("\"version\":"), 10, "\"version\":1,\"version\":");
        KW_CHECK_EQ(kb::repro::replay(dup).error(), kb::repro::Error::InvalidSample);

        // Non-knowledge stays private
        auto [p3, r3] = build_repro(kb::repro::ANCHOR, kb::ledger::Cause::Preference);
        KW_CHECK_EQ(
            kb::repro::extract(scope, p3, r3, "classified-private", [](const auto&) { return true; }).error(),
            kb::repro::Error::PrivateOnly);
    }

    // 2. K04 Query: permission before condition + Chinese bigram + top-3 display vs premises
    {
        Json r01 = parse_repo_json("tests/v37/R01/cases.json");
        Json k02 = parse_repo_json("tests/v37/K02/cases.json");
        auto project = v37::from_wire_json<v37::Project>(r01["docs"]["Project"]).value();
        auto base_claim = v37::from_wire_json<v37::KnowledgeClaim>(k02["docs"]["b"]).value();
        base_claim.audience = {mkid(proj_id)};

        std::vector<v37::KnowledgeClaim> claims;
        for (int i = 0; i < 5; ++i) {
            auto c = base_claim;
            c.id = mkid("c" + std::to_string(i));
            claims.push_back(std::move(c));
        }
        auto pin = v37::from_wire_json<v37::KnowledgePin>(k02["docs"]["p"]).value();
        pin.uses.clear();
        Json::Array claims_j;
        for (const auto& c : claims) {
            pin.uses.push_back(v37::KnowledgeUse{c.id, c.version, mkid("leaf"), v37::UseMode::Premise});
            claims_j.push_back(v37::to_json(c));
        }
        pin.kb_root = proj::digest_json(Json(claims_j)).value();
        pin.input_root = project.identity.input_root;
        project.pin_hash = proj::digest_json(v37::to_json(pin)).value();

        v37::Time now{"2026-12-13T00:00:00Z"};
        v37::Id obj_id{"leaf"};
        v37::Id purp{"design"};
        kb::query::Facts req_f{"F1", "print", "m1"};
        kb::query::Snapshot snap{&project, &pin, &claims};
        int cond_calls = 0;
        kb::query::Access qa;
        qa.scope = &scope;
        qa.now = &now;
        qa.epoch = pin.epoch;
        qa.object = &obj_id;
        qa.purpose = &purp;
        qa.family = "3.7";
        qa.facts = req_f;
        qa.permits = [](const kb::query::Entry& e) { return e.text != "hidden-secret"; };
        qa.condition = [&](const v37::Hash& h) -> std::optional<bool> {
            ++cond_calls;
            return !h.value.empty() && h.value[0] == '1';
        };

        std::vector<kb::query::Entry> hidden_entries{
            kb::query::Entry::from_claim(proj_id, "leaf", "design", &claims[0], req_f, "hidden-secret", {"海报"}),
            kb::query::Entry::from_claim("other", "leaf", "design", &claims[0], req_f, "x", {"海报"}),
        };
        auto hidden_res = kb::query::search(snap, qa, hidden_entries, kb::query::Request{obj_id, "hidden"}).value();
        KW_CHECK(hidden_res.display(true).empty());
        KW_CHECK_EQ(cond_calls, 0);

        std::vector<kb::query::Entry> entries;
        for (size_t i = 0; i < claims.size(); ++i) {
            std::vector<std::string_view> tags = (i == 4)
                ? std::vector<std::string_view>{"海报", "字体"}
                : std::vector<std::string_view>{"海报"};
            entries.push_back(kb::query::Entry::from_claim(
                proj_id, "leaf", "design", &claims[i], req_f, "私有标题", tags));
        }
        auto res = kb::query::search(snap, qa, entries, kb::query::Request{obj_id, "海报字体"}).value();
        KW_CHECK_EQ(res.display(false).size(), 3ULL);
        KW_CHECK_EQ(res.display(true).size(), 5ULL);
        KW_CHECK_EQ(res.display(false)[0].citation.claim_id.value, "c4");
        auto none = kb::query::search(snap, qa, entries, kb::query::Request{obj_id, "unrelated"}).value();
        KW_CHECK(none.display(true).empty());
        KW_CHECK_EQ(none.premises.size(), 5ULL);
    }

    // 3. K07 Candidates shadow trial + withdraw + corruption check
    {
        Json r01 = parse_repo_json("tests/v37/R01/cases.json");
        Json k02 = parse_repo_json("tests/v37/K02/cases.json");
        Json doc = r01["docs"]["Project"];
        doc["boards"][0]["layerIds"][1] = Json("date");
        doc["layers"][1]["id"] = Json("date");
        doc["layers"][1]["kind"] = Json("text");
        doc["layers"][1]["assetIds"] = Json::array();
        doc["layers"][1]["matrix"] = Json::array({Json(1), Json(0), Json(0), Json(1), Json(-45), Json(16)});
        doc["layers"][1]["parentId"] = Json::null();
        doc["timelines"] = Json::array({Json::object({
            {"id", Json("clip")},
            {"durationUs", Json(3'000'000ULL)},
            {"clock", Json("offline")},
            {"fps", Json::object({{"num", Json(30)}, {"den", Json(1)}})},
            {"markers", Json::array({Json::object({
                {"id", Json("date")},
                {"atUs", Json(1'000'000ULL)},
                {"source", Json("manual")},
            })})},
            {"tracks", Json::array({Json::object({
                {"id", Json("pulse")},
                {"target", Json("date")},
                {"property", Json("accent")},
                {"channel", Json("visual")},
                {"priority", Json(0)},
                {"onReduce", Json("still")},
                {"interpolation", Json("step")},
                {"keys", Json::array({
                    Json::object({{"t", Json(0)}, {"v", Json(0)}}),
                    Json::object({{"t", Json(820'000ULL)}, {"v", Json(1)}}),
                    Json::object({{"t", Json(2'000'000ULL)}, {"v", Json(0)}}),
                })},
            })})},
        })});
        auto project = v37::from_wire_json<v37::Project>(doc).value();
        auto pin = v37::from_wire_json<v37::KnowledgePin>(k02["docs"]["p"]).value();
        pin.input_root = project.identity.input_root;
        pin.uses.clear();
        pin.kb_root = proj::digest_json(Json::array()).value();
        pin.manifest_hash = proj::manifest_digest(pin).value();
        project.pin_hash = proj::digest_json(v37::to_json(pin)).value();

        kb::ledger::Pattern pat{std::string(kb::repro::ANCHOR), "3.7", "px", 0};
        kb::ledger::Incident inc;
        inc.event_id = "opened";
        inc.issue_id = "issue";
        inc.at = "2026-12-13T00:00:00Z";
        inc.actor = "local";
        inc.project_rev = 7;
        inc.pin_hash = project.pin_hash.value;
        inc.scope = proj_id;
        inc.domain = "graphic";
        inc.object_ref = "date";
        inc.environment_hash = std::string(64, 'd');
        inc.evidence_ref = "private-source";
        inc.expected = "ok";
        inc.actual = "PRIVATE.jpg";
        inc.steps = {"view"};
        inc.assertion_id = std::string(kb::repro::ANCHOR);
        inc.cause_class = kb::ledger::Cause::Unresolved;
        inc.owner = "local";
        inc.state = kb::ledger::State::Open;
        inc.fingerprint = pat.fingerprint(inc);
        std::vector<kb::ledger::Record> rows{kb::ledger::Record{inc, pat}};
        rows.push_back(kb::triage::plan(
            rows,
            kb::triage::Access{"local", proj_id, [](std::string_view) { return true; }},
            kb::triage::Request{
                "triaged", "opened", "2026-12-13T00:00:01Z",
                kb::ledger::Cause::Knowledge, "local", "analysis"
            }).value().value());

        std::vector<v37::KnowledgeClaim> empty_claims;
        v37::Id actor{"local"};
        v37::Time now{"2026-12-13T00:00:02Z"};
        kb::candidates::Access ca;
        ca.scope = &scope;
        ca.actor = &actor;
        ca.epoch = pin.epoch;
        ca.now = &now;
        ca.snapshot = kb::query::Snapshot{&project, &pin, &empty_claims};
        ca.rows = &rows;
        ca.permit = [](kb::candidates::Right, const kb::ledger::Record&) { return true; };

        TempDirGuard dir;
        kb::candidates::Change ch{
            v37::Nat{0},
            pin.epoch,
            kb::candidates::Operation::make_trial(kb::candidates::Request{mkid("triaged"), v37::UseMode::Premise}),
        };
        v37::Command cmd{
            mkid(proj_id), v37::Nat{7}, mkid("trial"), v37::Action::Propose,
            proj::digest_json(kb::candidates::to_json(ch)).value(), std::nullopt,
        };
        auto [head, rec] = kb::candidates::stage(dir.path, nullptr, ca, cmd, ch).value();
        auto view = kb::candidates::read(dir.path, head, ca, rec.claim_id).value();
        KW_CHECK(!view.withdrawn);
        KW_CHECK_EQ(view.card.differences[0].after, kb::candidates::Observation::Pass);
        KW_CHECK_EQ(view.card.differences[1].after, kb::candidates::Observation::Fail);
        KW_CHECK_EQ(view.card.differences[2].after, kb::candidates::Observation::Exempt);

        kb::candidates::Change wch{
            v37::Nat{1},
            pin.epoch,
            kb::candidates::Operation::make_withdraw(mkid("triaged")),
        };
        v37::Command wcmd{
            mkid(proj_id), v37::Nat{7}, mkid("stop"), v37::Action::Propose,
            proj::digest_json(kb::candidates::to_json(wch)).value(), std::nullopt,
        };
        auto [next_head, wrec] = kb::candidates::stage(dir.path, &head, ca, wcmd, wch).value();
        KW_CHECK(wrec.withdrawn);
        KW_CHECK(kb::candidates::read(dir.path, next_head, ca, rec.claim_id).value().withdrawn);
        // Tamper stored file -> CORRUPT_INDEX
        kaiwu::base::write_file_atomic(dir.path / next_head.sha256.value, "[]");
        KW_CHECK_ERR(kb::candidates::read(dir.path, next_head, ca, rec.claim_id), "CORRUPT_INDEX");
    }

    // 4. K11 Metrics 30-day window & holdout hash
    {
        v37::Time now{"2026-12-31T00:00:00Z"};
        Json cohort_j = Json::object({
            {"project", Json(proj_id)},
            {"binding", Json(std::string(64, 'a'))},
            {"baseline", Json(std::string(64, 'b'))},
            {"candidate", Json(std::string(64, 'c'))},
            {"reviewer", Json::object({{"principal", Json("alice")}, {"reference", Json("rev-1")}})},
            {"tasks", Json::array({Json::object({
                {"key", Json(std::string(64, '1'))},
                {"baseline", Json::object({{"rank", Json(4)}, {"presented", Json(true)}, {"adopted", Json(false)}})},
                {"candidate", Json::object({{"rank", Json(1)}, {"presented", Json(true)}, {"adopted", Json(true)}})},
            })})},
            {"clusters", Json::array({Json::object({
                {"key", Json(std::string(64, '2'))},
                {"baseline", Json::object({
                    {"closed", Json("2026-11-01T00:00:00Z")},
                    {"through", Json("2026-12-01T00:00:00Z")},
                    {"firstReopen", Json("2026-11-15T00:00:00Z")},
                })},
                {"candidate", Json::object({
                    {"closed", Json("2026-11-01T00:00:00Z")},
                    {"through", Json("2026-12-01T00:00:00Z")},
                    {"firstReopen", Json::null()},
                })},
            })})},
        });
        auto cohort = kb::metrics::cohort_from_json(cohort_j).value();
        auto out = kb::metrics::field(&cohort, now, scope).value();
        KW_CHECK_EQ(out["baseline"]["recall"]["numerator"].as_uint64(), 0ULL);
        KW_CHECK_EQ(out["candidate"]["recall"]["numerator"].as_uint64(), 1ULL);
        KW_CHECK_EQ(out["baseline"]["recurrence"]["numerator"].as_uint64(), 1ULL);
        KW_CHECK_EQ(out["candidate"]["recurrence"]["numerator"].as_uint64(), 0ULL);
        KW_CHECK_EQ(out["candidate"]["recurrence"]["status"].as_string(), "MEASURED");
    }
}

// ============================================================================
// Suite 4: kaiwu::project (R01, I17, R03, C04, E02, R05, Authoring, Standard, K10)
// ============================================================================
constexpr const char* kProjId = "v34-defined-aurora";
const std::vector<uint8_t> kSmallPng = {
    137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 2, 0, 0, 0, 1, 8, 2, 0,
    0, 0, 123, 64, 232, 221, 0, 0, 0, 15, 73, 68, 65, 84, 120, 156, 99, 168, 102, 98, 102, 97, 101,
    3, 0, 3, 27, 0, 144, 6, 84, 164, 188, 0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130,
};

proj::Service mk_service(const std::filesystem::path& dir) {
    return proj::Service(dir).with_clock([]() { return v37::Time{"2026-12-13T14:00:00Z"}; });
}

proj::Policy mk_r03_policy() {
    auto mk_acc = [](proj::Actor actor) {
        return proj::Access{
            actor,
            {v37::Action::Propose, v37::Action::Commit, v37::Action::LogIncident, v37::Action::QueryKnowledge},
            {mkid("origin"), mkid("brief-a")},
            {mkid("license")},
            {mkid("permit"), mkid("campaign-a")},
            {},
            {mkid("obs"), mkid("red"), mkid("blue")},
            {mkid("leaf")},
        };
    };
    return proj::Policy{
        mkid(kProjId),
        v37::Nat{3},
        {mk_acc(proj::Actor::Workbench), mk_acc(proj::Actor::Mcp)},
        {},
    };
}

proj::GraphicSnapshot mk_r03_fixture() {
    auto eu = load_aurora_eu();
    Json r01 = parse_repo_json("tests/v37/R01/cases.json");
    Json k02 = parse_repo_json("tests/v37/K02/cases.json");
    auto p = v37::from_wire_json<v37::Project>(r01["docs"]["Project"]).value();
    auto c = v37::from_wire_json<v37::KnowledgeClaim>(k02["docs"]["a"]).value();
    c.audience = {mkid(kProjId)};
    c.status = v37::ClaimStatus::Published;
    c.reviewed_by = mkid("reviewer");
    c.review_ref = mkid("review");
    std::vector<v37::KnowledgeClaim> claims{c};

    auto pin = v37::from_wire_json<v37::KnowledgePin>(k02["docs"]["p"]).value();
    pin.parent_pin = std::nullopt;
    pin.epoch = v37::Nat{3};
    pin.uses = {v37::KnowledgeUse{c.id, v37::Nat{1}, mkid("leaf"), v37::UseMode::Hint}};

    std::string sha = kaiwu::contracts::sha256_hex("clip");
    p.identity.input_root = v37::Hash{sha};
    v37::Asset asset{
        mkid("clip"), v37::Hash{sha}, v37::Nat{4}, "video/mp4",
        mkid("origin"), mkid("license"), {mkid("local")}, std::nullopt,
    };
    std::vector<v37::Asset> assets{asset};
    pin.asset_root = proj::digest_json(Json::array({v37::to_json(asset)})).value();
    pin.kb_root = proj::digest_json(Json::array({v37::to_json(c)})).value();
    pin.input_root = p.identity.input_root;
    pin.manifest_hash = proj::manifest_digest(pin).value();

    std::string original = kaiwu::base::dump_json(Json::object({
        {"identity", v37::to_json(p.identity)},
        {"observations", Json::array({Json::object({
            {"id", Json("obs")},
            {"content", Json::object({
                {"assetId", Json("clip")},
                {"sourceId", Json("audio")},
                {"target", Json("event.date")},
                {"sha256", Json(sha)},
                {"spanUs", Json::array({Json(1), Json(10)})},
                {"tone", Json("statement")},
                {"quote", Json("05.29")},
                {"value", Json("05.29")},
            })},
        })})},
    }));

    Json cat_j = Json::object({
        {"identity", v37::to_json(p.identity)},
        {"pin", v37::to_json(pin)},
        {"assets", Json::array({v37::to_json(asset)})},
        {"sources", Json::array({Json::object({
            {"id", Json("audio")},
            {"assetId", Json("clip")},
            {"track", Json("audio")},
            {"permissionRef", Json("permit")},
        })})},
        {"fields", Json::array({Json::object({
            {"id", Json("event.date")},
            {"objectId", Json("event")},
            {"current", Json("05.28")},
            {"allowedValues", Json::null()},
        })})},
        {"receipts", Json::array({Json::object({
            {"id", Json("obs")},
            {"target", Json("event.date")},
            {"sourceId", Json("audio")},
            {"assetId", Json("clip")},
            {"sha256", Json(sha)},
            {"spanUs", Json::array({Json(0), Json(20)})},
            {"canSuggest", Json(true)},
            {"framePtsUs", Json::array()},
            {"hasAudio", Json(true)},
        })})},
    });
    auto catalog = v37::from_wire_json<v37::media_brief::BriefCatalog>(cat_j).value();
    v37::Scope scope{kProjId, 7, [](v37::Purpose, std::string_view) { return true; }, &eu};
    auto brief = v37::media_brief::build(original, catalog, scope).value();
    p.pin_hash = brief.pin_hash;
    p.assets = assets;
    p.findings = brief.findings;
    p.sources = brief.sources;
    p.unresolved = brief.unresolved;

    std::map<std::string, std::vector<uint8_t>> payloads;
    std::vector<std::vector<uint8_t>> raw_p = {
        {'g', 'r', 'o', 'u', 'p'},
        {'b', 'i', 't', 'm', 'a', 'p'},
    };
    for (size_t i = 0; i < 2; ++i) {
        std::string h = kaiwu::contracts::sha256_hex(raw_p[i]);
        p.layers[i].payload_ref = v37::Hash{h};
        payloads[h] = raw_p[i];
    }
    p.layers[1].asset_ids = {mkid("clip")};
    p.layers[1].business_refs = {p.findings[0].id};
    std::vector<v37::FieldBinding> bindings{
        v37::FieldBinding{mkid("event.date"), mkid("event"), p.layers[1].eu_id},
    };
    return proj::GraphicSnapshot{
        v37::GraphicProject{v37::GraphicDomain::Graphic, std::move(p), bindings},
        bindings,
        std::move(original),
        std::move(catalog),
        std::move(claims),
        std::move(payloads),
    };
}

proj::GraphicGrant mk_r03_grant(
    const proj::GraphicSnapshot& s,
    const kaiwu::contracts::EUContractGraph& eu,
    proj::Actor actor = proj::Actor::Workbench) {
    proj::GraphicGrant g;
    g.actor = actor;
    g.project_id = mkid(kProjId);
    g.revision = s.document.project.identity.revision;
    g.epoch = v37::Nat{3};
    g.expires = v37::Time{"2027-01-03T00:00:00Z"};
    g.expected = s.digests(eu).value();
    g.pin = kaiwu::contracts::hash_canonical_value(Json::array({Json(kProjId), v37::to_json(s.catalog.pin)}));
    for (const auto& u : s.catalog.pin.uses) {
        g.uses.push_back(kaiwu::contracts::hash_canonical_value(Json::array({Json(kProjId), v37::to_json(u)})));
    }
    for (const auto& c : s.claims) {
        g.claims.push_back(kaiwu::contracts::hash_canonical_value(Json::array({Json(kProjId), v37::to_json(c)})));
    }
    g.reviews = {mkid("review")};
    return g;
}

void test_project_incidents_and_r03_snapshots() {
    auto eu = load_aurora_eu();

    // 1. I17 project incidents + interrupted projection recovery
    {
        TempDirGuard dir;
        Json r01 = parse_repo_json("tests/v37/R01/cases.json");
        auto project = v37::from_wire_json<v37::Project>(r01["docs"]["Project"]).value();
        auto pol = mk_r03_policy();
        pol.access[0].evidence = {mkid("obs"), mkid("diagnosis")};
        pol.access[1].evidence = {mkid("obs"), mkid("diagnosis")};
        proj::Service s(dir.path);
        KW_CHECK(s.provision(project, eu, pol).is_ok());

        kb::ledger::Pattern pat{"EXPORT", "3.7", "files", 1};
        kb::ledger::Incident inc;
        inc.event_id = "initial";
        inc.issue_id = "source";
        inc.at = "2026-12-13T00:00:00Z";
        inc.actor = "untrusted";
        inc.scope = "other";
        inc.domain = "export";
        inc.object_ref = "leaf";
        inc.environment_hash = kaiwu::contracts::sha256_hex("env");
        inc.evidence_ref = "obs";
        inc.expected = "full";
        inc.actual = "partial";
        inc.steps = {"download"};
        inc.assertion_id = "files";
        inc.cause_class = kb::ledger::Cause::Unresolved;
        inc.owner = "test";
        inc.state = kb::ledger::State::Open;

        auto key = s.stage_report(proj::Actor::Mcp, kProjId, kb::ledger::Record{inc, pat}).value();
        Json cmd = Json::object({
            {"projectId", Json(kProjId)},
            {"requestId", Json("report")},
            {"baseRev", Json(7)},
            {"action", Json("LOG_INCIDENT")},
            {"payloadRef", v37::to_json(key)},
        });
        KW_CHECK_ERR(s.command(proj::Actor::Workbench, kProjId, cmd), "DENIED");
        auto reply = s.command(proj::Actor::Mcp, kProjId, cmd).value();
        KW_CHECK_EQ(reply.status, v37::Status::Ok);

        // Interrupt incident projection & self-heal
        auto inc_dir = dir.path / "projects-v37" / kaiwu::contracts::sha256_hex(kProjId) / "incidents";
        std::filesystem::rename(inc_dir, dir.path / "interrupted");
        KW_CHECK_EQ(s.project_incidents(kProjId).value(), 1ULL);
        KW_CHECK_EQ(s.project_incidents(kProjId).value(), 0ULL);
    }

    // 2. R03 Graphic snapshot upgrade, replay, query & drift tamper detection
    {
        TempDirGuard dir;
        auto s = mk_service(dir.path);
        auto base = mk_r03_fixture();
        auto pol = mk_r03_policy();

        auto pin2 = base.catalog.pin;
        pin2.parent_pin = base.document.project.pin_hash;
        pin2.project_rev = v37::Nat{8};
        auto claims2 = base.claims;
        claims2[0].version = v37::Nat{2};
        claims2[0].assertion = v37::Hash{kaiwu::contracts::sha256_hex("revised hint")};
        pin2.uses[0].version = v37::Nat{2};
        pin2.kb_root = proj::digest_json(Json::array({v37::to_json(claims2[0])})).value();
        pin2.manifest_hash = proj::manifest_digest(pin2).value();
        auto next = base.upgraded(pin2, claims2).value();

        auto g1 = mk_r03_grant(base, eu);
        auto g2 = mk_r03_grant(next, eu);
        KW_CHECK(s.provision_graphic(base, eu, pol, {g1, g2}).is_ok());

        // K04 query_knowledge
        Json qbody = Json::object({
            {"projectId", Json(kProjId)},
            {"baseRev", Json(7)},
            {"queryKnowledge", Json::object({{"objectId", Json("leaf")}, {"text", Json("")}})},
        });
        auto qres = s.query_knowledge(proj::Actor::Workbench, kProjId, qbody).value();
        KW_CHECK_EQ(qres["hits"][0]["citation"]["claimId"].as_string(), base.claims[0].id.value);

        // Stage upgrade -> Propose -> Approve -> Commit
        auto ukey = s.stage_upgrade(kProjId, next.catalog.pin, next.claims).value();
        Json propose = Json::object({
            {"projectId", Json(kProjId)}, {"requestId", Json("p")},
            {"action", Json("PROPOSE")}, {"baseRev", Json(7)}, {"payloadRef", v37::to_json(ukey)},
        });
        Json commit = Json::object({
            {"projectId", Json(kProjId)}, {"requestId", Json("c")},
            {"action", Json("COMMIT")}, {"baseRev", Json(7)},
            {"payloadRef", v37::to_json(ukey)}, {"approvalRef", Json("human")},
        });
        KW_CHECK_EQ(s.command(proj::Actor::Workbench, kProjId, propose).value().status, v37::Status::Ok);
        KW_CHECK_ERR(s.command(proj::Actor::Workbench, kProjId, commit), "DENIED");
        pol.approved.push_back(v37::from_wire_json<v37::Command>(commit).value());
        KW_CHECK(s.set_policy(pol).is_ok());
        auto rec = s.command(proj::Actor::Workbench, kProjId, commit).value();
        KW_CHECK_EQ(rec.status, v37::Status::Ok);
        KW_CHECK_EQ(rec.revision.value, 8ULL);

        // Reopen & idempotent retry
        auto s2 = mk_service(dir.path);
        KW_CHECK(s2.command(proj::Actor::Workbench, kProjId, commit).value() == rec);
        auto v7 = s2.graphic_snapshot(proj::Actor::Workbench, kProjId, 7).value();
        auto v8 = s2.graphic_snapshot(proj::Actor::Workbench, kProjId, 8).value();
        KW_CHECK(v7.digests.original == v8.digests.original);
        KW_CHECK(v7.digests.document != v8.digests.document);

        // Drift detection even with recomputed store checksum
        auto spath = dir.path / "projects-v37" / kaiwu::contracts::sha256_hex(kProjId) / "state";
        std::string raw = kaiwu::base::read_file_text(spath).value();
        size_t nl = raw.find('\n');
        Json st_j = kaiwu::base::parse_json(raw.substr(nl + 1));
        st_j["graphic"]["revisions"][1]["bindings"][0]["objectId"] = Json("tampered");
        std::string tampered = kaiwu::base::dump_json(st_j);
        kaiwu::base::write_file_atomic(
            spath, kaiwu::contracts::sha256_hex(tampered) + "\n" + tampered);
        auto drifted = s2.snapshot_value(proj::Actor::Workbench, kProjId);
        KW_CHECK(drifted.is_err());
        std::string_view err = drifted.error();
        KW_CHECK(err == "RECHECK_REQUIRED" || err == "CORRUPT_INDEX");
    }
}

void test_project_scene_store_io_and_brand_and_r05() {
    auto eu = load_aurora_eu();

    // 1. C04 Scene Move + Windows STORE_IO torn-replace immunity
    {
        TempDirGuard dir;
        auto s = mk_service(dir.path);
        auto b = mk_r03_fixture();
        auto pol = mk_r03_policy();
        KW_CHECK(s.provision_graphic(b, eu, pol, {mk_r03_grant(b, eu)}).is_ok());

        auto cand = b.document;
        cand.project.layers[1].matrix[4] += 9.0;
        cand.project.layers[1].matrix[5] -= 2.0;
        Json body = Json::object({
            {"base", v37::to_json(b.document)},
            {"candidate", v37::to_json(cand)},
            {"boardId", Json("main")},
            {"operation", Json::object({
                {"type", Json("move")},
                {"ids", Json::array({Json("leaf")})},
                {"dx", Json(9)},
                {"dy", Json(-2)},
            })},
        });
        auto plan = s.preview_scene(proj::Actor::Workbench, kProjId, body).value();
        KW_CHECK_EQ(plan.writes().size(), 1ULL);
        KW_CHECK_EQ(plan.writes()[0].field, proj::SceneField::Matrix);
        KW_CHECK(s.set_graphic_grants(kProjId, {mk_r03_grant(b, eu), mk_r03_grant(plan.snapshot, eu)}).is_ok());
        auto key = s.stage_scene(proj::Actor::Workbench, kProjId, body, {plan.writes()[0]}).value();

        Json propose = Json::object({
            {"action", Json("PROPOSE")}, {"baseRev", Json(7)}, {"projectId", Json(kProjId)},
            {"requestId", Json("p7")}, {"payloadRef", v37::to_json(key)},
        });
        Json commit = Json::object({
            {"action", Json("COMMIT")}, {"baseRev", Json(7)}, {"projectId", Json(kProjId)},
            {"requestId", Json("c7")}, {"payloadRef", v37::to_json(key)}, {"approvalRef", Json("rev7")},
        });
        pol.approved.push_back(v37::from_wire_json<v37::Command>(commit).value());
        KW_CHECK(s.set_policy(pol).is_ok());
        KW_CHECK_EQ(s.command(proj::Actor::Workbench, kProjId, propose).value().status, v37::Status::Ok);

        // Hold state file open without FILE_SHARE_DELETE -> triggers STORE_IO on MoveFileExW
        auto spath = dir.path / "projects-v37" / kaiwu::contracts::sha256_hex(kProjId) / "state";
        std::string before_bytes = kaiwu::base::read_file_text(spath).value();
        HANDLE guard = CreateFileW(
            spath.c_str(), GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE,
            nullptr, OPEN_EXISTING, FILE_ATTRIBUTE_NORMAL, nullptr);
        KW_CHECK(guard != INVALID_HANDLE_VALUE);
        KW_CHECK_ERR(s.command(proj::Actor::Workbench, kProjId, commit), "STORE_IO");
        CloseHandle(guard);
        KW_CHECK_EQ(kaiwu::base::read_file_text(spath).value(), before_bytes);

        // Reopen & retry succeeds cleanly to rev 8
        auto s2 = mk_service(dir.path);
        KW_CHECK_EQ(s2.command(proj::Actor::Workbench, kProjId, commit).value().revision.value, 8ULL);
        KW_CHECK(s2.snapshot_value(proj::Actor::Workbench, kProjId).value() == v37::to_json(plan.snapshot.document));
    }

    // 2. E02 Brand Install -> Upgrade -> Restore
    {
        TempDirGuard dir;
        auto s = mk_service(dir.path);
        auto b = mk_r03_fixture();
        auto pol = mk_r03_policy();
        pol.access[0].targets.push_back(mkid("accent"));
        pol.access[0].targets.push_back(mkid("path"));
        auto& p = b.document.project;
        const char* names[4] = {"accent", "path", "locked", "child"};
        for (size_t i = 0; i < 4; ++i) {
            auto layer = p.layers[0];
            layer.id = mkid(names[i]);
            layer.kind = v37::LayerKind::Path;
            layer.order = v37::Nat{i + 3};
            layer.locked = (i == 2);
            if (i == 3) layer.parent_id = mkid("locked");
            auto& board = p.boards[i == 0 ? 0 : 1];
            layer.board_id = board.id;
            board.layer_ids.push_back(layer.id);
            std::string raw_s = (i == 1)
                ? kaiwu::contracts::canonical_json(Json::object({
                    {"version", Json(1)}, {"kind", Json("path")}, {"shape", Json("rect")},
                    {"width", Json(64)}, {"height", Json(24)}, {"fill", Json("#1358b3")},
                    {"stroke", Json("none")}, {"strokeWidth", Json(0)},
                }))
                : std::string("#1358b3");
            std::vector<uint8_t> bytes(raw_s.begin(), raw_s.end());
            layer.payload_ref = v37::Hash{kaiwu::contracts::sha256_hex(bytes)};
            b.payloads[layer.payload_ref.value] = std::move(bytes);
            p.layers.push_back(std::move(layer));
        }
        KW_CHECK(s.provision_graphic(b, eu, pol, {mk_r03_grant(b, eu)}).is_ok());

        proj::brand::Adoption adop;
        adop.selection.project_id = mkid(kProjId);
        adop.selection.base_rev = v37::Nat{1};
        adop.selection.request_id = mkid("adopt");
        adop.selection.asset = v37::Asset{
            mkid("mark"), v37::Hash{kaiwu::contracts::sha256_hex(kSmallPng)},
            v37::Nat{kSmallPng.size()}, "image/png", mkid("origin"), mkid("license"),
            {mkid("permit")}, std::nullopt,
        };
        adop.selection.width = 2;
        adop.selection.height = 1;
        adop.approval_ref = mkid("adoption-review");

        auto mk_kit = [&](uint64_t ver) {
            proj::brand::BrandVersion bv;
            bv.id = mkid("mist");
            bv.name = "Mist";
            bv.logo_id = mkid("mark");
            bv.logo_hash = v37::Hash{kaiwu::contracts::sha256_hex(kSmallPng)};
            bv.min_width_px = 24.0;
            bv.clear_space_px = 5.25;
            bv.primary = (ver == 1) ? "#1358b3" : (ver == 2 ? "#aa2211" : "#331144");
            bv.font = "Example";
            bv.license_ref = mkid("license");
            bv.usage = "internal";
            bv.expires_at = v37::Time{"2027-01-01T00:00:00Z"};
            bv.version = v37::Nat{ver};
            bv.project_id = mkid(kProjId);
            bv.base_rev = v37::Nat{7};
            bv.logo_license_ref = mkid("license");
            bv.logo_width = v37::Nat{2};
            bv.logo_height = v37::Nat{1};
            bv.asset_digest = proj::digest_json(v37::to_json(adop.selection.asset)).value();
            return bv;
        };

        struct TestBrandAuth : proj::brand::BrandAuthority {
            proj::brand::Adoption adop;
            std::optional<v37::Command> approved_cmd;
            v37::Result<std::pair<proj::brand::Adoption, std::vector<uint8_t>>> logo(
                const v37::Scope& sc, const v37::Id& id) const override {
                return proj::brand::resolve_logo(
                    sc, id, {proj::brand::to_json(adop)},
                    [](const v37::Id&) { return v37::Result<std::vector<uint8_t>>::ok(kSmallPng); });
            }
            bool permits(const v37::Scope&, const proj::brand::BrandVersion& kit, const proj::brand::Adoption&) const override {
                return kit.font == "Example" && kit.usage == "internal";
            }
            bool approved(const v37::Command& cmd, const proj::brand::BrandPreview& prev) const override {
                return approved_cmd.has_value() && *approved_cmd == cmd && cmd.payload_ref == prev.payload_ref;
            }
        };

        auto apply_brand = [&](uint64_t base_r, const proj::brand::BrandChange& ch) {
            TestBrandAuth auth;
            auth.adop = adop;
            auto prev = s.preview_brand(proj::Actor::Workbench, kProjId, v37::Nat{base_r}, ch, auth).value();
            v37::Command cmd{
                mkid(kProjId), v37::Nat{base_r}, mkid("brand-" + std::to_string(base_r)),
                v37::Action::Commit, prev.payload_ref, mkid("signed-" + std::to_string(base_r)),
            };
            auth.approved_cmd = cmd;
            auto rep = s.install_brand(proj::Actor::Workbench, cmd, ch, auth).value();
            KW_CHECK_EQ(rep.revision.value, base_r + 1);
            KW_CHECK(s.install_brand(proj::Actor::Workbench, cmd, ch, auth).value() == rep);
        };

        auto inst = proj::brand::BrandChange::make_install(
            mk_kit(1), {mkid("accent"), mkid("path"), mkid("locked"), mkid("child")});
        apply_brand(7, inst);
        apply_brand(8, proj::brand::BrandChange::make_upgrade(mk_kit(2)));
        auto rec9 = s.brand_at(proj::Actor::Workbench, kProjId, v37::Nat{9}).value().value();
        KW_CHECK_EQ(rec9.impacts.size(), 4ULL);
        KW_CHECK_EQ(rec9.impacts[0].reason, "PRIMARY");
        KW_CHECK_EQ(rec9.impacts[1].reason, "PRIMARY");
        KW_CHECK_EQ(rec9.impacts[2].reason, "LOCKED_TARGET");
        KW_CHECK_EQ(rec9.impacts[3].reason, "LOCKED_TARGET");

        apply_brand(9, proj::brand::BrandChange::make_restore(mkid("mist"), v37::Nat{1}));
        auto restored = s.graphic_snapshot(proj::Actor::Workbench, kProjId, 10).value().snapshot;
        KW_CHECK(restored.payloads == b.payloads);
    }

    // 3. R05 Incremental cache + Authoring poster + Notebook kbwire red/green/close/reopen
    {
        TempDirGuard dir;
        auto s = mk_service(dir.path);
        const char* pname = "poster-local";
        Json form = Json::object({
            {"title", Json("Original")}, {"date", Json("1")}, {"mark", Json("M")},
            {"booth", Json("B")}, {"license", Json("test")},
            {"titleNote", Json("Updated")}, {"dateNote", Json("2")},
        });
        KW_CHECK(s.create_poster(pname, form, kSmallPng, v37::Time{"2027-01-01T00:00:00Z"}).is_ok());
        KW_CHECK_ERR(s.create_poster(pname, form, kSmallPng, v37::Time{"2027-01-01T00:00:00Z"}), "PROJECT_EXISTS");

        // Incremental SceneCompiler cache test
        proj::incremental::Cache cache;
        proj::incremental::SceneCompiler comp;
        auto b1 = s.compile_incremental(proj::Actor::Workbench, pname, v37::Nat{1}, cache, comp).value();
        KW_CHECK(!b1.trace.empty());
        for (const auto& t : b1.trace) KW_CHECK(!t.hit);

        auto edit_poster = [&](uint64_t r, const Json& change) {
            v37::Id rev_id{"review-" + std::to_string(r)};
            auto pv = s.preview_poster(pname, v37::Nat{r}, change, rev_id).value();
            v37::Hash pref = v37::from_wire_json<v37::Hash>(pv["payloadRef"]).value();
            v37::Command commit{
                mkid(pname), v37::Nat{r}, mkid("commit-" + std::to_string(r)),
                v37::Action::Commit, pref, rev_id,
            };
            v37::Command propose = commit;
            propose.action = v37::Action::Propose;
            propose.request_id = mkid("propose-" + std::to_string(r));
            propose.approval_ref = std::nullopt;
            KW_CHECK(s.approve_poster(v37::Nat{1}, commit, change).is_ok());
            KW_CHECK_EQ(s.command(proj::Actor::Workbench, pname, v37::to_json(propose)).value().status, v37::Status::Ok);
            auto rec = s.command(proj::Actor::Workbench, pname, v37::to_json(commit)).value();
            KW_CHECK_EQ(rec.revision.value, r + 1);
        };

        // Revise only title -> cache hits on unchanged layers!
        edit_poster(1, Json::object({
            {"type", Json("revise")}, {"title", Json("Updated")}, {"date", Json("1")},
            {"color", Json("#1358b3")}, {"confirm", Json::array()},
        }));
        auto b2 = s.compile_incremental(proj::Actor::Workbench, pname, v37::Nat{2}, cache, comp).value();
        size_t hits = 0;
        for (const auto& t : b2.trace) if (t.hit) ++hits;
        KW_CHECK(hits >= 4); // unchanged layers hit cache!

        // Notebook: posterCheck -> stageReport -> LOG_INCIDENT -> triage -> fix -> retest -> green
        auto call_nb = [&](uint64_t r, std::string_view key, const Json& v) {
            return s.poster_notebook(proj::Actor::Workbench, pname, Json::object({
                {"projectId", Json(pname)}, {"baseRev", Json(r)}, {std::string(key), v},
            })).value();
        };
        auto chk = call_nb(2, "posterCheck", Json::object({{"target", Json("event.title")}}));
        auto stg = call_nb(2, "stageReport", chk["candidate"]);
        auto log_rep = s.command(proj::Actor::Workbench, pname, Json::object({
            {"projectId", Json(pname)}, {"baseRev", Json(2)}, {"action", Json("LOG_INCIDENT")},
            {"requestId", stg["requestId"]}, {"payloadRef", stg["payloadRef"]},
        })).value();
        KW_CHECK_EQ(log_rep.status, v37::Status::Ok);

        std::string ev_id = stg["eventId"].as_string();
        auto tri = s.knowledge(proj::Actor::Workbench, pname, Json::object({
            {"baseRev", Json(2)}, {"requestId", Json("triage")}, {"eventId", Json(ev_id)},
            {"operation", Json::object({{"triage", Json("KNOWLEDGE")}})},
        })).value();
        std::string tri_ev = tri["successor"].as_string();

        // Confirm title + date at rev 3
        edit_poster(2, Json::object({
            {"type", Json("revise")}, {"title", Json("Updated")}, {"date", Json("2")},
            {"color", Json("#1358b3")}, {"confirm", Json::array({Json("event.title"), Json("event.date")})},
        }));
        auto fix = s.knowledge(proj::Actor::Workbench, pname, Json::object({
            {"baseRev", Json(3)}, {"requestId", Json("fix")}, {"eventId", Json(tri_ev)},
            {"operation", Json("fix")},
        })).value();
        KW_CHECK_EQ(fix["oldFailure"].as_string(), "UNCONFIRMED_FIELD");
        auto green = s.knowledge(proj::Actor::Workbench, pname, Json::object({
            {"baseRev", Json(3)}, {"requestId", Json("retest")}, {"eventId", Json(tri_ev)},
            {"operation", Json::object({{"retest", fix["fixRef"]}})},
        })).value();
        KW_CHECK_EQ(green["positivePassed"].as_bool(), true);
        KW_CHECK_EQ(green["state"].as_string(), "RESOLVED");
        KW_CHECK_EQ(green["negativeFailure"].as_string(), "UNCONFIRMED_FIELD");
    }

    // 4. Standard Graphics + Release Book provisioning
    {
        TempDirGuard dir;
        auto s = mk_service(dir.path);
        const char* std_proj = "standard-local";
        std::string img_hex = kaiwu::base::hex_encode(kSmallPng);
        std::string img_sha = kaiwu::contracts::sha256_hex(kSmallPng);
        std::string font_sha = kaiwu::contracts::sha256_hex("font-bytes");
        Json bmp_payload = Json::object({
            {"kind", Json("bitmap")}, {"version", Json(1)},
            {"assetId", Json("img1")}, {"sha256", Json(img_sha)},
        });
        std::string bmp_hash = kaiwu::contracts::sha256_hex(kaiwu::contracts::canonical_json(bmp_payload));
        Json draft = Json::object({
            {"resources", Json::object({
                {"license", Json("local-ok")},
                {"fontHash", Json(font_sha)},
                {"images", Json::object({{img_sha, Json(img_hex)}})},
                {"extension", Json::object()},
            })},
            {"boards", Json::array({Json::object({
                {"id", Json("b1")}, {"width", Json(100)}, {"height", Json(100)},
                {"unit", Json("px")}, {"dpi", Json(96)},
                {"safe", Json::array({Json(0), Json(0), Json(0), Json(0)})},
                {"bleed", Json::array({Json(0), Json(0), Json(0), Json(0)})},
                {"layerIds", Json::array({Json("l1")})},
            })})},
            {"layers", Json::array({Json::object({
                {"id", Json("l1")}, {"euId", Json("eu.manual.standard.v1")},
                {"boardId", Json("b1")}, {"parentId", Json::null()},
                {"order", Json(0)}, {"kind", Json("bitmap")},
                {"matrix", Json::array({Json(1), Json(0), Json(0), Json(1), Json(0), Json(0)})},
                {"opacity", Json(1)}, {"visible", Json(true)}, {"locked", Json(false)},
                {"payloadRef", Json(bmp_hash)},
                {"assetIds", Json::array({Json("img1")})},
                {"businessRefs", Json::array()},
            })})},
            {"assets", Json::array({Json::object({
                {"id", Json("img1")}, {"sha256", Json(img_sha)},
                {"bytes", Json(static_cast<uint64_t>(kSmallPng.size()))},
                {"mime", Json("image/png")}, {"sourceRef", Json("local.original")},
                {"licenseRef", Json("local.art")},
                {"scope", Json::array({Json("local.edit")})},
            })})},
            {"payloads", Json::object({{bmp_hash, bmp_payload}})},
        });
        v37::Time expires{"2027-01-01T00:00:00Z"};
        auto prev = s.standard_plan(std_proj, v37::Nat{0}, draft, expires, std::nullopt).value();
        v37::Hash pref = v37::from_wire_json<v37::Hash>(prev["payloadRef"]).value();
        auto committed = s.standard_plan(
            std_proj, v37::Nat{0}, draft, expires,
            std::make_pair(pref, std::string("init-1"))).value();
        KW_CHECK_EQ(committed["doc"]["project"]["identity"]["revision"].as_uint64(), 1ULL);
        auto viewed = s.standard_view(std_proj).value();
        KW_CHECK_EQ(viewed["payloadRef"].as_string(), pref.value);

        // Provision release book & verify idempotent reject on double provision
        KW_CHECK(s.provision_release_book().is_ok());
        KW_CHECK_ERR(s.provision_release_book(), "PROJECT_EXISTS");
    }
}

void test_kb_holdout_releases_and_project_recovery() {
    auto eu = load_aurora_eu();

    // 1. K08/K09/K10/K11 End-to-End: replay -> candidates -> holdout::Study -> releases::evaluate -> metrics::holdout
    {
        v37::Scope scope{kProjId, 7, [](v37::Purpose, std::string_view) { return true; }, &eu};
        Json r01 = parse_repo_json("tests/v37/R01/cases.json");
        Json k02 = parse_repo_json("tests/v37/K02/cases.json");
        Json doc = r01["docs"]["Project"];
        doc["boards"][0]["layerIds"][1] = Json("date");
        doc["layers"][1]["id"] = Json("date");
        doc["layers"][1]["kind"] = Json("text");
        doc["layers"][1]["assetIds"] = Json::array();
        doc["layers"][1]["matrix"] = Json::array({Json(1), Json(0), Json(0), Json(1), Json(-45), Json(16)});
        doc["layers"][1]["parentId"] = Json::null();
        doc["timelines"] = Json::array({Json::object({
            {"id", Json("clip")},
            {"durationUs", Json(3'000'000ULL)},
            {"clock", Json("offline")},
            {"fps", Json::object({{"num", Json(30)}, {"den", Json(1)}})},
            {"markers", Json::array({Json::object({
                {"id", Json("date")}, {"atUs", Json(1'000'000ULL)}, {"source", Json("manual")},
            })})},
            {"tracks", Json::array({Json::object({
                {"id", Json("pulse")}, {"target", Json("date")}, {"property", Json("accent")},
                {"channel", Json("visual")}, {"priority", Json(0)},
                {"onReduce", Json("still")}, {"interpolation", Json("step")},
                {"keys", Json::array({
                    Json::object({{"t", Json(0)}, {"v", Json(0)}}),
                    Json::object({{"t", Json(820'000ULL)}, {"v", Json(1)}}),
                    Json::object({{"t", Json(2'000'000ULL)}, {"v", Json(0)}}),
                })},
            })})},
        })});
        auto project = v37::from_wire_json<v37::Project>(doc).value();
        auto pin = v37::from_wire_json<v37::KnowledgePin>(k02["docs"]["p"]).value();
        pin.input_root = project.identity.input_root;
        pin.uses.clear();
        pin.kb_root = proj::digest_json(Json::array()).value();
        pin.manifest_hash = proj::manifest_digest(pin).value();
        project.pin_hash = proj::digest_json(v37::to_json(pin)).value();

        // Build ledger rows: open -> triaged (KNOWLEDGE)
        kb::ledger::Pattern pat{std::string(kb::repro::ANCHOR), "3.7", "px", 0};
        kb::ledger::Incident inc;
        inc.event_id = "opened";
        inc.issue_id = "issue";
        inc.at = "2026-12-13T00:00:00Z";
        inc.actor = "local";
        inc.project_rev = 7;
        inc.pin_hash = project.pin_hash.value;
        inc.scope = kProjId;
        inc.domain = "graphic";
        inc.object_ref = "date";
        inc.environment_hash = std::string(64, 'd');
        inc.evidence_ref = "private-source";
        inc.expected = "ok";
        inc.actual = "PRIVATE.jpg";
        inc.steps = {"view"};
        inc.assertion_id = std::string(kb::repro::ANCHOR);
        inc.cause_class = kb::ledger::Cause::Unresolved;
        inc.owner = "local";
        inc.state = kb::ledger::State::Open;
        inc.fingerprint = pat.fingerprint(inc);
        std::vector<kb::ledger::Record> rows{kb::ledger::Record{inc, pat}};
        rows.push_back(kb::triage::plan(
            rows,
            kb::triage::Access{"local", kProjId, [](std::string_view) { return true; }},
            kb::triage::Request{
                "triaged", "opened", "2026-12-13T00:00:01Z",
                kb::ledger::Cause::Knowledge, "local", "analysis"
            }).value().value());

        // K07 shadow trial
        std::vector<v37::KnowledgeClaim> empty_claims;
        v37::Id actor{"local"};
        v37::Time now{"2026-12-13T00:00:02Z"};
        kb::candidates::Access ca;
        ca.scope = &scope;
        ca.actor = &actor;
        ca.epoch = pin.epoch;
        ca.now = &now;
        ca.snapshot = kb::query::Snapshot{&project, &pin, &empty_claims};
        ca.rows = &rows;
        ca.permit = [](kb::candidates::Right, const kb::ledger::Record&) { return true; };

        TempDirGuard cand_dir;
        kb::candidates::Change ch{
            v37::Nat{0},
            pin.epoch,
            kb::candidates::Operation::make_trial(kb::candidates::Request{mkid("triaged"), v37::UseMode::Premise}),
        };
        v37::Command cmd{
            mkid(kProjId), v37::Nat{7}, mkid("trial-k09"), v37::Action::Propose,
            proj::digest_json(kb::candidates::to_json(ch)).value(), std::nullopt,
        };
        auto [head, rec] = kb::candidates::stage(cand_dir.path, nullptr, ca, cmd, ch).value();
        auto card_view = kb::candidates::read(cand_dir.path, head, ca, rec.claim_id).value();

        // K08 replay fix + green retest
        auto fixed_project = project;
        fixed_project.identity.revision = v37::Nat{8};
        fixed_project.layers[1].matrix[4] = 80.0; // inside 1080x1920
        v37::Scope head_scope{kProjId, 8, [](v37::Purpose, std::string_view) { return true; }, &eu};
        kb::replay::Case rcase;
        rcase.rows = &rows;
        rcase.source = kb::replay::Snapshot{&project, &scope};
        rcase.head = kb::replay::Snapshot{&fixed_project, &head_scope};
        rcase.permit = [](const kb::ledger::Record&) { return true; };

        kb::replay::Stamp fix_stamp{"dev-author", "2026-12-13T00:00:05Z", "fix-proof"};
        kb::replay::Stamp ret_stamp{"tester", "2026-12-13T00:00:06Z", "retest-proof"};
        kb::replay::Journal journal;
        auto fix_id = journal.submit(rcase, "triaged", fix_stamp).value();
        auto [rep_report, resolved_opt] = journal.retest(rcase, fix_id, ret_stamp).value();
        KW_CHECK(resolved_opt.has_value());
        KW_CHECK_EQ(resolved_opt->incident.state, kb::ledger::State::Resolved);

        // K09 holdout::Batch (OldPositive + Original + >=3 unseen masters + >=20 unseen allow + >=20 unseen block + OtherChannel)
        kb::holdout::Batch batch;
        kb::holdout::Lineage dev_lin{mkid("proj-dev"), mkid("m-dev"), mkid("cust-dev"), mkid("fam-dev"), mkid("print")};
        batch.development.push_back(dev_lin);

        auto add_sample = [&](const std::string& tag, kb::holdout::Lineage lin, kb::holdout::Group grp,
                              kb::holdout::Label lab, kb::candidates::Probe probe) {
            batch.samples.push_back(kb::holdout::Sample{
                v37::Hash{kaiwu::contracts::sha256_hex(tag)},
                std::move(lin), grp, false, lab, probe,
            });
        };
        // Original control[1] = negative text probe from shadow card
        add_sample("orig", dev_lin, kb::holdout::Group::Original, kb::holdout::Label::Block,
                   card_view.card.differences[1].probe);
        // OldPositive (allow)
        add_sample("oldpos",
                   kb::holdout::Lineage{mkid("proj-old"), mkid("m-old"), mkid("cust-old"), mkid("fam-old"), mkid("print")},
                   kb::holdout::Group::OldPositive, kb::holdout::Label::Allow,
                   kb::candidates::Probe::make_text({320, 180}, {40, 40}, true));
        // Unseen: 3 masters, 20 allow (inside board) + 20 block (outside board)
        for (int i = 0; i < 20; ++i) {
            int m = (i % 3) + 1;
            kb::holdout::Lineage lin{
                mkid("proj-u" + std::to_string(m)),
                mkid("master-u" + std::to_string(m)),
                mkid("cust-u" + std::to_string(m)),
                mkid("fam-u" + std::to_string(m)),
                mkid("print"),
            };
            add_sample("u-allow-" + std::to_string(i), lin, kb::holdout::Group::Unseen, kb::holdout::Label::Allow,
                       kb::candidates::Probe::make_text({320, 180}, {10 + i, 20 + i}, true));
            add_sample("u-block-" + std::to_string(i), lin, kb::holdout::Group::Unseen, kb::holdout::Label::Block,
                       kb::candidates::Probe::make_text({320, 180}, {-2 - i, 20 + i}, true));
        }
        // OtherChannel (different channel "social")
        add_sample("other-ch",
                   kb::holdout::Lineage{mkid("proj-ch"), mkid("m-ch"), mkid("cust-ch"), mkid("fam-ch"), mkid("social")},
                   kb::holdout::Group::OtherChannel, kb::holdout::Label::Allow,
                   kb::candidates::Probe::make_text({320, 180}, {50, 60}, true));

        kb::holdout::Study study;
        study.root = cand_dir.path;
        study.head = &head;
        study.access = &ca;
        study.claim = &rec.claim_id;
        study.case_ref = &rcase;
        study.fix_stamp = &fix_stamp;
        study.report = &rep_report;
        study.resolution = &(*resolved_opt);
        study.authorize = [](const v37::Hash&) { return true; };

        auto review = study.evaluate(batch).value();
        KW_CHECK(review.blockers.empty());
        KW_CHECK_EQ(review.real.unseen_positives, 21ULL);
        KW_CHECK_EQ(review.real.unseen_negatives, 20ULL);

        // K10 releases::evaluate: contributor reviewer rejected, independent reviewer accepted
        kb::releases::Reviewer bad_rev{mkid("local"), mkid("rev-bad")};
        KW_CHECK_ERR(
            kb::releases::evaluate(study, batch, std::nullopt, bad_rev, {mkid(kProjId)}),
            "DENIED");
        kb::releases::Reviewer good_rev{mkid("independent-alice"), mkid("rev-good")};
        auto [rel_entry, rel_bytes] = kb::releases::evaluate(
            study, batch, std::nullopt, good_rev, {mkid(kProjId)}).value();
        KW_CHECK_EQ(rel_entry.claim.status, v37::ClaimStatus::UnderReview);

        // Re-check saved report bytes succeeds
        std::string saved_str(rel_bytes.begin(), rel_bytes.end());
        auto [rel_entry2, _bytes2] = kb::releases::evaluate(
            study, batch, saved_str, good_rev, {mkid(kProjId)}).value();
        KW_CHECK(rel_entry == rel_entry2);

        // K11 metrics::holdout on review JSON
        auto m_hold = kb::metrics::holdout(kb::holdout::to_json(review), v37::Hash{std::string(64, 'a')}).value();
        KW_CHECK_EQ(m_hold["real"]["candidate"]["numerator"].as_uint64(), 0ULL);
    }

    // 2. K10 Service release book: begin_output -> finish_output -> release_history -> release_manifest -> knowledge_metrics
    {
        TempDirGuard dir;
        auto s = mk_service(dir.path);
        auto b = mk_r03_fixture();
        auto pol = mk_r03_policy();
        pol.access[0].actions.push_back(v37::Action::RequestExport);
        pol.access[0].permissions.push_back(mkid("knowledge.release"));
        pol.access[0].permissions.push_back(mkid("knowledge.history"));
        pol.access[0].permissions.push_back(mkid("knowledge.metrics"));
        pol.access[0].targets.push_back(mkid("main"));
        KW_CHECK(s.provision_graphic(b, eu, pol, {mk_r03_grant(b, eu)}).is_ok());
        KW_CHECK(s.provision_release_book().is_ok());

        auto manifest = s.release_manifest(proj::Actor::Workbench, kProjId).value();
        KW_CHECK_EQ(manifest.sequence.value, 0ULL);
        auto hist = s.release_history(proj::Actor::Workbench, kProjId).value();
        KW_CHECK(hist["history"].is_array());
        KW_CHECK_EQ(hist["history"].size(), 0ULL);

        proj::releases::Output out{
            mkid(kProjId),
            v37::Nat{7},
            b.document.project.pin_hash,
            mkid("job-1"),
            mkid("main"),
            false,
        };
        auto r_beg = s.begin_output(proj::Actor::Workbench, out);
        KW_CHECK_EQ(r_beg.is_ok() ? std::string("OK") : std::string(r_beg.error()), std::string("OK"));
        auto r_fin = s.finish_output(proj::Actor::Workbench, out, "rendered-output-bytes");
        KW_CHECK_EQ(r_fin.is_ok() ? std::string("OK") : std::string(r_fin.error()), std::string("OK"));
        auto hist2 = s.release_history(proj::Actor::Workbench, kProjId);
        KW_CHECK_EQ(hist2.is_ok() ? std::string("OK") : std::string(hist2.error()), std::string("OK"));
        KW_CHECK_EQ(hist2.value()["jobs"].size(), 1ULL);
        auto met = s.knowledge_metrics(proj::Actor::Workbench, kProjId, v37::Nat{7});
        KW_CHECK_EQ(met.is_ok() ? std::string("OK") : std::string(met.error()), std::string("OK"));
        KW_CHECK(met.value().is_object());
    }

    // 3. AR03 Offline Recovery: proj::recovery::index on restored package + idempotent re-run + tamper rejection
    {
        TempDirGuard live_dir;
        auto s = mk_service(live_dir.path);
        const char* pname = "poster-ar03";
        Json form = Json::object({
            {"title", Json("AR03 Title")}, {"date", Json("2026.12.24")}, {"mark", Json("M")},
            {"booth", Json("B1")}, {"license", Json("test")},
            {"titleNote", Json("AR03 Title")}, {"dateNote", Json("2026.12.24")},
        });
        KW_CHECK(s.create_poster(pname, form, kSmallPng, v37::Time{"2027-01-01T00:00:00Z"}).is_ok());

        // Assemble AR03 backup package under run_dir/restored/
        TempDirGuard run_dir;
        TempDirGuard out_parent;
        auto out_dir = out_parent.path / "recovery-out";
        auto restored_root = run_dir.path / "restored";
        std::string proj_hash = kaiwu::contracts::sha256_hex(pname);
        auto src_proj_dir = live_dir.path / "projects-v37" / proj_hash;
        auto dst_proj_dir = restored_root / "projects-v37" / proj_hash;
        std::filesystem::create_directories(dst_proj_dir);
        std::filesystem::copy_file(src_proj_dir / "state", dst_proj_dir / "state");
        std::filesystem::copy_file(src_proj_dir / "graphic-v1", dst_proj_dir / "graphic-v1");

        auto state_bytes = kaiwu::base::read_file_bytes(dst_proj_dir / "state").value();
        auto gv1_bytes = kaiwu::base::read_file_bytes(dst_proj_dir / "graphic-v1").value();
        std::string prefix = "projects-v37/" + proj_hash;
        Json files_j = Json::object({
            {prefix + "/state", Json::object({
                {"bytes", Json(static_cast<uint64_t>(state_bytes.size()))},
                {"sha256", Json(kaiwu::contracts::sha256_hex(state_bytes))},
            })},
            {prefix + "/graphic-v1", Json::object({
                {"bytes", Json(static_cast<uint64_t>(gv1_bytes.size()))},
                {"sha256", Json(kaiwu::contracts::sha256_hex(gv1_bytes))},
            })},
        });
        std::string files_str = kaiwu::base::dump_json(files_j);
        std::string pin = kaiwu::contracts::sha256_hex(files_str);
        kaiwu::base::write_file_atomic(run_dir.path / "f07.lock", "");
        kaiwu::base::write_file_atomic(run_dir.path / "disabled", "1");
        kaiwu::base::write_file_atomic(run_dir.path / "files.json", files_str);
        kaiwu::base::write_file_atomic(run_dir.path / "backup.sha256", pin);

        auto fixed_clock = []() { return v37::Time{"2026-12-24T12:00:00Z"}; };
        auto r1 = proj::recovery::index(run_dir.path, pin, pname, out_dir, fixed_clock, false);
        KW_CHECK_EQ(r1.is_ok() ? std::string("OK") : std::string(r1.error()), std::string("OK"));
        const auto& res1 = r1.value();
        KW_CHECK_EQ(res1["mode"].as_string(), "read-only");
        KW_CHECK_EQ(res1["restored"].as_bool(), true);
        KW_CHECK_EQ(res1["revisions"].as_uint64(), 1ULL);
        KW_CHECK_EQ(res1["release"].as_bool(), false);
        KW_CHECK_EQ(res1["dispatch"].as_bool(), false);
        KW_CHECK_EQ(res1["action"].as_string(), "created");

        // Idempotent replay with same identity
        auto r2 = proj::recovery::index(run_dir.path, pin, pname, out_dir, fixed_clock, false);
        KW_CHECK_EQ(r2.is_ok() ? std::string("OK") : std::string(r2.error()), std::string("OK"));
        const auto& res2 = r2.value();
        KW_CHECK_EQ(res2["action"].as_string(), "unchanged");
        KW_CHECK_EQ(res2["indexSha256"].as_string(), res1["indexSha256"].as_string());

        // Tampered pin -> STALE_BASE
        KW_CHECK_ERR(
            proj::recovery::index(run_dir.path, std::string(64, '0'), pname, out_dir, fixed_clock, false),
            "STALE_BASE");
    }
}

void run_test(const char* name, const std::function<void()>& fn) {
    try {
        fn();
        ++g_passed;
        std::cout << "[PASS] " << name << "\n";
    } catch (const std::exception& e) {
        ++g_failed;
        std::cerr << "[FAIL] " << name << ": " << e.what() << "\n";
    }
}

} // namespace

int main() {
    run_test("motion_vectors_mx03_mx07", test_motion_vectors_and_mx03_mx07);
    run_test("media_boundaries", test_media_boundaries);
    run_test("kb_ledger_and_triage", test_kb_ledger_and_triage);
    run_test("kb_repro_query_candidates_metrics", test_kb_repro_query_candidates_metrics);
    run_test("project_incidents_and_r03_snapshots", test_project_incidents_and_r03_snapshots);
    run_test("project_scene_store_io_brand_r05_authoring_standard", test_project_scene_store_io_and_brand_and_r05);
    run_test("kb_holdout_releases_and_project_recovery", test_kb_holdout_releases_and_project_recovery);

    std::cout << "test_v37_domain summary: " << g_passed << " passed, " << g_failed << " failed\n";
    return g_failed == 0 ? 0 : 1;
}
