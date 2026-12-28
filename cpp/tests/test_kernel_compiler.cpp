#include <algorithm>
#include <barrier>
#include <chrono>
#include <cmath>
#include <cstdio>
#include <filesystem>
#include <fstream>
#include <functional>
#include <iostream>
#include <map>
#include <optional>
#include <stdexcept>
#include <string>
#include <string_view>
#include <thread>
#include <vector>

#ifndef NOMINMAX
#define NOMINMAX
#endif
#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#include <windows.h>

#include "base/crypto.hpp"
#include "base/fs_util.hpp"
#include "base/json.hpp"
#include "base/proc.hpp"
#include "compiler/bundle.hpp"
#include "compiler/compiler.hpp"
#include "contracts/contracts.hpp"
#include "fonts/fonts.hpp"
#include "kernel/kernel.hpp"
#include "template_public_key.hpp"

using namespace kaiwu::base;
using namespace kaiwu::contracts;
using namespace kaiwu::kernel;
using namespace kaiwu::compiler;

namespace {

int g_passed = 0;
int g_failed = 0;

struct TestFailure : std::runtime_error {
    using std::runtime_error::runtime_error;
};

#define KW_ASSERT(cond, msg) \
    do { \
        if (!(cond)) { \
            throw TestFailure(std::string(__FILE__) + ":" + std::to_string(__LINE__) + " " + (msg)); \
        } \
    } while (false)

#define KW_ASSERT_EQ(a, b, msg) \
    do { \
        if (!((a) == (b))) { \
            throw TestFailure(std::string(__FILE__) + ":" + std::to_string(__LINE__) + " " + (msg)); \
        } \
    } while (false)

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

struct TempDirGuard {
    std::filesystem::path path;
    explicit TempDirGuard(std::string_view prefix = "kaiwu-kc-")
        : path(create_temp_dir(prefix)) {}
    ~TempDirGuard() { remove_all_safe(path); }
};

std::filesystem::path find_repo_root() {
    auto cur = std::filesystem::current_path();
    for (int i = 0; i < 8; ++i) {
        if (std::filesystem::is_regular_file(cur / L"apps" / L"workbench" / L"templates" / L"v34" / L"manifest.json")) {
            return cur;
        }
        if (cur == cur.parent_path()) break;
        cur = cur.parent_path();
    }
    auto exe = current_executable_path().parent_path();
    for (int i = 0; i < 8; ++i) {
        if (std::filesystem::is_regular_file(exe / L"apps" / L"workbench" / L"templates" / L"v34" / L"manifest.json")) {
            return exe;
        }
        if (exe == exe.parent_path()) break;
        exe = exe.parent_path();
    }
    throw std::runtime_error("Could not locate Kaiwu repository root");
}

std::string read_repo_file(const std::filesystem::path& p) {
    auto text = read_file_text(p);
    KW_ASSERT(text.has_value(), "failed to read " + path_to_utf8(p));
    return *text;
}

WitnessBundle load_aurora_bundle(const std::filesystem::path& repo) {
    auto raw = read_repo_file(
        repo / L"apps" / L"workbench" / L"templates" / L"v34" / L"v34-defined-aurora" / L"witness.json");
    return from_json<WitnessBundle>(kaiwu::contracts::parse_canonical_json(raw));
}

EUContractGraph load_aurora_contract(const std::filesystem::path& repo) {
    auto raw = read_repo_file(
        repo / L"apps" / L"workbench" / L"templates" / L"v34" / L"v34-defined-aurora" / L"contract.json");
    return from_json<EUContractGraph>(kaiwu::contracts::parse_canonical_json(raw));
}

void sign_observation(
    RuntimeObservation& obs,
    const EUContractGraph& contract,
    const TrustRootMaterial& root) {
    std::string hash = compute_observation_core_hash_value(to_json(obs));
    obs.observation_hash = OptionalNullable<std::string>::present(hash);
    Json payload = Json::object({
        {"observationId", obs.observation_id},
        {"observationHash", hash},
        {"visualContractHash", visual_contract_hash(contract)},
        {"artifactHash", obs.artifact_hash},
        {"verifierRev", obs.verifier_rev},
        {"observedAt", obs.observed_at},
    });
    ExtensibleAttestation ext;
    ext.attestation = sign_payload_value(payload, root, obs.observed_at);
    obs.collector_attestation = OptionalNullable<ExtensibleAttestation>::present(std::move(ext));
}

RuntimeObservation observation_for(
    const WitnessBundle& bundle,
    const EUContractGraph& contract,
    const TrustRootMaterial& root,
    std::vector<std::string> console_errors = {}) {
    KW_ASSERT(bundle.observation.is_present(), "bundle observation missing");
    RuntimeObservation obs = bundle.observation.value();
    obs.contract_hash = hash_canonical(contract);
    obs.console_errors = std::move(console_errors);
    sign_observation(obs, contract, root);
    return obs;
}

ScopedProofWitness admit_again(
    const EUContractGraph& contract,
    const RuntimeObservation& obs,
    const TrustRootMaterial& root) {
    auto in = AdmitInput::create(contract, obs.artifact_hash);
    in.observation = &obs;
    in.trust_root = &root;
    return admit(in);
}

VerifyWitnessReport verify_again(
    const EUContractGraph& contract,
    const ScopedProofWitness& witness,
    const RuntimeObservation& obs,
    const TrustRootMaterial& root) {
    VerifyWitnessInput vin;
    vin.witness = &witness;
    vin.contract = &contract;
    vin.artifact_hash = obs.artifact_hash;
    vin.public_key_pem = root.public_key_pem;
    vin.expected_policy_id = witness.policy_id;
    vin.observation = &obs;
    return verify_witness_offline(vin);
}

std::pair<EUContractGraph, RuntimeObservation> rules_fixture(const std::filesystem::path& repo) {
    auto bundle = load_aurora_bundle(repo);
    auto graph = bundle.contract;
    auto obs = bundle.observation.value();
    graph.active_domains.push_back(DomainId::Kit);
    graph.active_domains.push_back(DomainId::Motion);
    obs.executed_probes.push_back("kit-extremes");
    obs.executed_probes.push_back("motion-craft");

    MotionCraftProbe mc;
    mc.transition_all_count = 0;
    mc.interaction_p95_frame_ms = 16.6;
    mc.max_neighbor_jitter_px = 0.2;
    mc.first_response_ms = 24.0;
    mc.max_settle_ms = 360.0;
    mc.interruptible_passed = true;
    mc.stuck_animations_count = 0;
    mc.reduced_motion_settled = true;
    mc.sampled_controls = 4;
    obs.motion_craft = OptionalNullable<MotionCraftProbe>::present(std::move(mc));

    std::vector<std::string> comps;
    for (const auto& node : graph.nodes) {
        if (node.rendered && node.component_ref.has_value()) {
            comps.push_back(node.component_ref->registry_id);
        }
    }
    comps = kaiwu::kernel::detail::unique_preserve(comps);
    if (comps.empty()) comps.push_back("sample-widget");
    obs.kit_probes.clear();
    for (const auto& cid : comps) {
        KitSliderProbeResult k;
        k.component_id = cid;
        k.global_style_leaks = 0;
        for (SliderExtremum preset : {SliderExtremum::Min, SliderExtremum::Default, SliderExtremum::Max}) {
            KitSliderMeasurement m;
            m.preset = preset;
            m.console_errors = 0;
            m.overflow_px = 0.0;
            m.passed = true;
            k.extremes_tested.push_back(std::move(m));
        }
        obs.kit_probes.push_back(std::move(k));
    }
    return {std::move(graph), std::move(obs)};
}

const RuleEvaluationResult& find_rule(const std::vector<RuleEvaluationResult>& rules, std::string_view id) {
    for (const auto& r : rules) {
        if (r.rule_id == id) return r;
    }
    throw TestFailure("Missing rule " + std::string(id));
}

ChangeInputEU make_style_change(const EUContractGraph& c, std::string_view target, std::string_view css) {
    return from_json<ChangeInputEU>(Json::object({
        {"projectId", c.project_id},
        {"expectedBaseRevision", c.revision},
        {"writeSet", Json::array({Json(std::string(target))})},
        {"impactRefs", Json::array()},
        {"advisoryReferences", Json::array()},
        {"nodePatches", Json::array()},
        {"atomPatches", Json::array()},
        {"stylePatches", Json::array({Json::object({
            {"targetEuId", std::string(target)},
            {"css", std::string(css)},
        })})},
    }));
}

void assert_exportable(const std::vector<ExportedFile>& files) {
    for (const auto& f : files) {
        KW_ASSERT(!ends_with(f.path, "/manifest.ts"), "manifest.ts leaked: " + f.path);
        kaiwu::compiler::detail::assert_no_workspace_imports(f.path, f.content);
    }
}

Json parse_bootstrap(std::string_view html) {
    constexpr std::string_view marker = "<script id=\"kaiwu-bootstrap\" type=\"application/json\">";
    auto pos = html.find(marker);
    KW_ASSERT(pos != std::string_view::npos, "missing bootstrap script");
    auto start = pos + marker.size();
    auto end = html.find("</script>", start);
    KW_ASSERT(end != std::string_view::npos, "unterminated bootstrap script");
    return parse_json(html.substr(start, end - start));
}

} // namespace

int main() {
    auto repo = find_repo_root();
    std::cout << "Repo root: " << path_to_utf8(repo) << "\n";

    // 1. 31-template semantic audit (100/100) & TemplateLoader full check
    run_test("templates_loader_and_31_semantics_100_of_100", [&]() {
        auto loader = TemplateLoader::from_repo_root(repo);
        auto all = loader.list_templates();
        KW_ASSERT_EQ(all.total_count, 31u, "expected 31 templates");
        KW_ASSERT_EQ(all.templates[0].project_id, "v34-defined-aurora", "first template");
        for (size_t i = 1; i < all.templates.size(); ++i) {
            KW_ASSERT(all.templates[i - 1].sort_order < all.templates[i].sort_order, "sort order");
        }
        auto filtered = loader.list_templates("v36-dual", "chief_flagship", "NARRATIVE_SITE", "  AURORA  ");
        KW_ASSERT_EQ(filtered.total_count, 1u, "filtered count");
        KW_ASSERT_EQ(filtered.templates[0].project_id, "v34-defined-aurora", "filtered id");

        bool threw_unsafe = false;
        try { (void)loader.load_template_html("../v34-defined-aurora"); } catch (const CompilerError&) { threw_unsafe = true; }
        KW_ASSERT(threw_unsafe, "traversal should fail");

        bool threw_missing = false;
        try { (void)loader.load_template_contract("missing-project"); } catch (const CompilerError&) { threw_missing = true; }
        KW_ASSERT(threw_missing, "missing template should fail");

        for (const auto& entry : all.templates) {
            auto loaded = loader.load_template_contract(entry.project_id);
            KW_ASSERT_EQ(loaded.graph.project_id, entry.project_id, "project id match");

            auto audit = audit_contract_semantics(loaded.graph, true);
            KW_ASSERT(audit.ok && audit.score == 100,
                      "template " + entry.project_id + " semantic score=" + std::to_string(audit.score));

            auto dir = repo / L"apps" / L"workbench" / L"templates" / L"v34" / path_from_utf8(entry.project_id);
            auto raw_disk = read_repo_file(dir / L"contract.json");
            KW_ASSERT_EQ(loaded.raw_json, raw_disk, "raw contract exact bytes");
            auto html = loader.load_template_html(entry.project_id);
            KW_ASSERT_EQ(html, read_repo_file(dir / L"template.html"), "html exact bytes");
            auto wb = loader.load_template_witness_bundle(entry.project_id);
            KW_ASSERT(wb.has_value(), "witness bundle present");
            KW_ASSERT_EQ((*wb)["contract"]["projectId"].as_string(), entry.project_id, "witness projectId");

            std::string expected_dual = "sha256:" + kaiwu::base::sha256_hex("v36-dual\n" + loaded.raw_json);
            KW_ASSERT_EQ(loader.compute_template_content_digest(entry), expected_dual, "dual digest");

            auto legacy = entry;
            legacy.format = TemplateFormat::LegacyHtml;
            std::string expected_legacy = "sha256:" + kaiwu::base::sha256_hex(loaded.raw_json + "\n" + html);
            KW_ASSERT_EQ(loader.compute_template_content_digest(legacy), expected_legacy, "legacy digest");
        }
    });

    // 2. 6 domains, 24 rules activation, positive pass, and 24 counterexample falsifications
    run_test("rules_24_activation_pass_and_counterevidence", [&]() {
        const std::vector<std::string> expected = {
            "GN-01", "GN-02", "GN-03", "GN-04", "GN-05",
            "UI-01", "UI-02", "UI-03", "UI-04",
            "WB-01", "WB-02",
            "S3D-01", "S3D-02", "S3D-03", "S3D-04",
            "KT-01", "KT-02",
            "V-01", "V-02", "V-03",
            "M-01", "M-02", "M-03", "M-04",
        };
        std::vector<std::string> registered;
        for (const auto& r : all_rules()) registered.emplace_back(r.id);
        KW_ASSERT_EQ(registered, expected, "all 24 registered rules order");

        auto [graph, obs] = rules_fixture(repo);
        auto policy = load_kaiwu_policy(PolicyId::FlagshipStrictV36);

        // Domain activation combos
        struct Combo { std::vector<DomainId> domains; size_t start; bool motion; };
        std::vector<Combo> combos = {
            {{DomainId::Uiux, DomainId::Visual}, 9, false},
            {{DomainId::Uiux, DomainId::Web, DomainId::Visual}, 11, false},
            {{DomainId::Uiux, DomainId::Web, DomainId::ThreeD, DomainId::Visual}, 15, false},
            {{DomainId::Uiux, DomainId::Web, DomainId::ThreeD, DomainId::Kit, DomainId::Visual}, 17, false},
            {{DomainId::Uiux, DomainId::Web, DomainId::ThreeD, DomainId::Kit, DomainId::Visual, DomainId::Motion}, 17, true},
        };
        for (const auto& c : combos) {
            auto g = graph;
            g.active_domains = c.domains;
            std::vector<std::string> want(expected.begin(), expected.begin() + static_cast<ptrdiff_t>(c.start));
            if (c.motion) {
                want.insert(want.end(), expected.begin() + 17, expected.end());
            } else {
                want.insert(want.end(), expected.begin() + 17, expected.begin() + 20);
            }
            KW_ASSERT_EQ(active_rule_ids(g), want, "active_rule_ids mismatch");
        }

        auto positive = evaluate_rules(graph, &obs, policy, std::nullopt, "");
        KW_ASSERT_EQ(positive.size(), 24u, "24 rule results");
        for (const auto& r : positive) {
            KW_ASSERT_EQ(r.verdict, RuleVerdict::Pass, "rule " + r.rule_id + " failed: " + r.detail);
        }

        using Falsifier = std::function<void(EUContractGraph&, RuntimeObservation&)>;
        std::vector<std::pair<std::string, Falsifier>> cases = {
            {"GN-01", [](EUContractGraph& g, RuntimeObservation&) { g.nodes[1].level = EULevel::L5; }},
            {"GN-02", [](EUContractGraph& g, RuntimeObservation&) {
                g.nodes[1].template_slot = "duplicate";
                g.nodes[2].template_slot = "duplicate";
            }},
            {"GN-03", [](EUContractGraph& g, RuntimeObservation&) {
                g.nodes[1].epistemic.validation = EpistemicValidation::Falsified;
            }},
            {"GN-04", [](EUContractGraph& g, RuntimeObservation&) {
                UnresolvedRegion r;
                r.region_id = "unresolved";
                r.source_ref = "source";
                r.reason = "Missing evidence";
                r.blocks_release = true;
                g.unresolved_regions.push_back(std::move(r));
            }},
            {"GN-05", [](EUContractGraph&, RuntimeObservation& o) { o.console_errors.push_back("fixture error"); }},
            {"UI-01", [](EUContractGraph&, RuntimeObservation& o) { o.viewports[2].horizontal_overflow_px = 1.0; }},
            {"UI-02", [](EUContractGraph&, RuntimeObservation& o) {
                for (auto& [_, tok] : o.viewports[0].computed_tokens) tok.referenced = false;
            }},
            {"UI-03", [](EUContractGraph&, RuntimeObservation& o) {
                for (auto& s : o.interactions) s.passed = false;
            }},
            {"UI-04", [](EUContractGraph&, RuntimeObservation& o) {
                o.viewports[2].defensive_microcopy_hits.push_back("仅供演示");
            }},
            {"WB-01", [](EUContractGraph&, RuntimeObservation& o) { o.scroll->samples[1].scroll_y = -1.0; }},
            {"WB-02", [](EUContractGraph&, RuntimeObservation& o) { o.viewports[2].text_node_count = 0; }},
            {"S3D-01", [](EUContractGraph&, RuntimeObservation& o) { o.webgl->active_contexts = 2; }},
            {"S3D-02", [](EUContractGraph&, RuntimeObservation& o) { o.webgl->max_draw_calls_per_frame += 1; }},
            {"S3D-03", [](EUContractGraph&, RuntimeObservation& o) { o.webgl->max_dom_sync_drift_px = 3.0; }},
            {"S3D-04", [](EUContractGraph&, RuntimeObservation& o) { o.webgl->context_lost_fallback_visible = false; }},
            {"KT-01", [](EUContractGraph&, RuntimeObservation& o) { o.kit_probes[0].extremes_tested[0].overflow_px = 1.0; }},
            {"KT-02", [](EUContractGraph&, RuntimeObservation& o) { o.kit_probes[0].global_style_leaks = 1; }},
            {"V-01", [](EUContractGraph&, RuntimeObservation& o) { (*o.visual_composition)[0].header_ratio = 0.3; }},
            {"V-02", [](EUContractGraph&, RuntimeObservation& o) {
                ContrastViolation v;
                v.eu_id = "text";
                v.text_preview = "Text";
                v.ratio = 3.0;
                v.required = 4.5;
                v.is_large_text = false;
                v.foreground = "#888";
                v.background = "#ccc";
                o.visual_contrast.value().violations.push_back(std::move(v));
            }},
            {"V-03", [](EUContractGraph&, RuntimeObservation& o) { (*o.visual_composition)[2].zero_size_interactive_count = 1; }},
            {"M-01", [](EUContractGraph&, RuntimeObservation& o) {
                auto& m = o.motion_craft.value();
                m.layout_thrash_properties.push_back("width");
                m.transition_all_count = 1;
            }},
            {"M-02", [](EUContractGraph&, RuntimeObservation& o) { o.motion_craft.value().max_neighbor_jitter_px = 5.5; }},
            {"M-03", [](EUContractGraph&, RuntimeObservation& o) {
                auto& m = o.motion_craft.value();
                m.interruptible_passed = false;
                m.stuck_animations_count = 1;
            }},
            {"M-04", [](EUContractGraph&, RuntimeObservation& o) { o.motion_craft.value().first_response_ms = 180.0; }},
        };
        for (const auto& [id, falsify] : cases) {
            auto g = graph;
            auto o = obs;
            falsify(g, o);
            auto res = evaluate_rules(g, &o, policy, std::nullopt, "");
            const auto& r = find_rule(res, id);
            KW_ASSERT_EQ(r.verdict, RuleVerdict::Fail, "counterexample for " + id + " did not fail");
        }
    });

    // 3. Policy budgets, defensive microcopy 12 phrases, MX01 shared vectors
    run_test("policy_budgets_microcopy_and_mx01_vectors", [&]() {
        auto [graph, obs] = rules_fixture(repo);
        graph.primary_branch = BranchId::AppWorkbench;
        for (auto& s : *obs.visual_composition) {
            if (s.viewport == Viewport::Desktop) {
                s.header_ratio = 0.09;
                s.first_fold_doc_ratio = 1.35;
            }
        }
        for (auto& n : graph.nodes) {
            if (n.spatial.has_value()) {
                n.spatial->render_budget_tier = RenderBudgetTier::InstancedMesh;
                n.spatial->max_draw_calls = std::nullopt;
                n.spatial->max_triangles = std::nullopt;
            }
        }
        obs.webgl->max_draw_calls_per_frame = 30;
        auto std_pol = load_kaiwu_policy(PolicyId::StandardV36);
        auto str_pol = load_kaiwu_policy(PolicyId::FlagshipStrictV36);
        auto std_res = evaluate_rules(graph, &obs, std_pol, std::nullopt, "");
        auto str_res = evaluate_rules(graph, &obs, str_pol, std::nullopt, "");
        KW_ASSERT_EQ(find_rule(std_res, "V-01").verdict, RuleVerdict::Pass, "std V-01");
        KW_ASSERT_EQ(find_rule(str_res, "V-01").verdict, RuleVerdict::Fail, "strict V-01");
        KW_ASSERT_EQ(find_rule(std_res, "S3D-02").verdict, RuleVerdict::Pass, "std S3D-02");
        KW_ASSERT_EQ(find_rule(str_res, "S3D-02").verdict, RuleVerdict::Fail, "strict S3D-02");

        graph.primary_branch = BranchId::NarrativeSite;
        for (auto& n : graph.nodes) {
            if (n.spatial.has_value()) {
                n.spatial->max_draw_calls = 29;
                break;
            }
        }
        std_res = evaluate_rules(graph, &obs, std_pol, std::nullopt, "");
        str_res = evaluate_rules(graph, &obs, str_pol, std::nullopt, "");
        KW_ASSERT_EQ(find_rule(str_res, "V-01").verdict, RuleVerdict::Pass, "narrative V-01");
        KW_ASSERT_EQ(find_rule(std_res, "S3D-02").verdict, RuleVerdict::Fail, "node cap S3D-02");
        KW_ASSERT(find_rule(std_res, "S3D-02").metric.find("draw_calls=30/29") != std::string::npos, "draw_calls metric");

        for (auto& n : graph.nodes) {
            if (n.spatial.has_value() && n.spatial->tier == SpatialTier::DomSynced3d) {
                n.spatial->tier = SpatialTier::ScrollStage3d;
            }
        }
        std_res = evaluate_rules(graph, &obs, std_pol, std::nullopt, "");
        KW_ASSERT_EQ(find_rule(std_res, "S3D-03").verdict, RuleVerdict::NotApplicable, "S3D-03 NA");

        // 12 defensive microcopy phrases
        std::vector<std::string_view> blocks = {
            "不会丢失，仍可用，仍然可用。仅供演示，仅供参考，仅作示意。请放心，无需担心。温馨提示，本页面仅展示以下内容仅作示意。"};
        auto hits = defensive_microcopy_hits(blocks);
        KW_ASSERT_EQ(hits.size(), 12u, "all 12 microcopy phrases");
        KW_ASSERT(defensive_microcopy_hits(std::vector<std::string_view>{"请选择项目"}).empty(), "clean text");

        // MX01 shared vectors
        auto mx_raw = read_repo_file(repo / L"tests" / L"v37" / L"MX01" / L"vectors.json");
        auto vectors = parse_json(mx_raw);
        auto bundle = load_aurora_bundle(repo);
        auto mg = bundle.contract;
        mg.active_domains.push_back(DomainId::Motion);
        auto mo = bundle.observation.value();
        mo.executed_probes = {"motion-craft", "reduced-motion"};
        for (const auto& c : vectors["cases"].as_array()) {
            Json motion = vectors["base"];
            for (const auto& [k, v] : c[1].as_object()) {
                motion[k] = v;
            }
            mo.motion_craft = OptionalNullable<MotionCraftProbe>::present(
                from_json<MotionCraftProbe>(motion));
            mo.missing_probes.clear();
            if (c.size() > 3 && c[3].is_string()) {
                mo.missing_probes.push_back(c[3].as_string());
            }
            auto res = evaluate_rules(mg, &mo, str_pol, std::nullopt, "");
            std::string actual;
            for (const auto& r : res) {
                if (starts_with(r.rule_id, "M-")) {
                    actual.push_back(to_string(r.verdict)[0]);
                }
            }
            KW_ASSERT_EQ(actual, c[2].as_string(), "MX01 vector " + c[0].as_string());
        }
    });

    // 4. Graphic rules GD01..GD08 (E06)
    run_test("graphic_rules_gd01_to_gd08_e06", [&]() {
        using namespace kaiwu::kernel::graphic;
        using namespace kaiwu::contracts::v37;

        auto c07 = parse_json(read_repo_file(repo / L"docs" / L"v37" / L"evidence" / L"E06" / L"readback.json"));
        auto aurora = load_aurora_bundle(repo);
        auto synthetic = [](uint8_t n) {
            char buf[3];
            std::snprintf(buf, sizeof(buf), "%02x", n);
            std::string s;
            for (int i = 0; i < 32; ++i) s += buf;
            return Hash{s};
        };
        auto receipt = [&](const std::string& name) {
            const auto& run = c07[name];
            return Readback::from_process(
                static_cast<int32_t>(run["exit"].as_int64()),
                dump_json(run["reply"]));
        };
        auto sample = [&](const std::string& name) -> std::pair<Plan, Observations> {
            const auto& r = c07[name]["reply"];
            Binding b;
            b.project_id = Id{"v34-defined-aurora"};
            b.board_id = Id{"main"};
            b.revision = Nat{7};
            b.pin_hash = synthetic(187);
            b.epoch = Nat{2};
            b.validator_hash = Hash{c07["reader"].as_string()};
            b.output_hash = Hash{r["outputHash"].as_string()};
            b.mime = r["mime"].as_string();
            b.width = 640;
            b.height = 320;
            return {
                Plan{b, synthetic(9), {}},
                Observations{b, synthetic(9), receipt(name), {}},
            };
        };
        auto verify_fn = [&](const Plan& p, const Observations* obs, const Observations* grant, bool rev) {
            auto pid = p.decision_id().value();
            std::optional<Id> evid;
            if (grant) evid = grant->evidence_id(p).value();
            Scope scope;
            scope.project_id = "v34-defined-aurora";
            scope.revision = 7;
            scope.eu = &aurora.contract;
            scope.authorize = [&](Purpose purpose, std::string_view key) {
                if (purpose == Purpose::Decision) return key == pid.value;
                if (purpose == Purpose::Evidence) return evid.has_value() && key == evid->value;
                if (purpose == Purpose::Review) return rev && key == "fixture-review";
                return false;
            };
            return verify_graphic(scope, p, obs);
        };
        auto run_ok = [&](const Plan& p, const Observations& o) {
            auto r = verify_fn(p, &o, &o, true);
            KW_ASSERT(r.is_ok(), std::string("verify_graphic failed: ") + r.error());
            return r.value();
        };

        Layout text_layout{synthetic(1), {"新品，", "KT-318"}, true};
        Lock lock_val{Hash{"27202fc494d362975c2c0f2406d279bd331df27693e74a234fea8c1206da366f"},
                      {1., 0., 0., 1., 30., 60.}, {30., 60., 200., 200.}};
        Logo logo_val{Id{"kit"}, Nat{1}, Id{"still"}, Hash{c07["original"].as_string()}, {21, 88, 163}};
        Page page_val{{3., 3., 160., 80.}, {3., 3., 3., 3.}, {5., 5., 5., 5.}, {0., 0., 166., 86.},
                      synthetic(2), synthetic(3)};
        Logo wrong_logo = logo_val;
        wrong_logo.primary[0] += 1;
        Page no_bleed = page_val;
        no_bleed.bleed[0] = 0.0;
        Hash archive_h{c07["archive"].as_string()};
        Hash rgba_h{c07["png"]["reply"]["rgbaHash"].as_string()};
        std::array<uint32_t, 2> px{
            static_cast<uint32_t>(c07["pixels"][0].as_uint64()),
            static_cast<uint32_t>(c07["pixels"][1].as_uint64()),
        };

        struct GCase { std::string target; Requirement req; Measurement good; Measurement bad; std::string err; };
        std::vector<GCase> gcases = {
            {"title", Requirement::bounds({4., 1., 634., 316.}),
             Measurement::bounds({270., 35., 250., 60.}, 0),
             Measurement::bounds({3., 35., 250., 60.}, 0), "OUT_OF_BOUNDS"},
            {"title", Requirement::text(text_layout),
             Measurement::text(text_layout, 0, 0),
             Measurement::text(text_layout, 1, 0), "MISSING_GLYPH"},
            {"leaf", Requirement::protected_item(lock_val, Brand{logo_val, 180., 12.}),
             Measurement::protected_item(lock_val, std::make_pair(logo_val, 20.)),
             Measurement::protected_item(lock_val, std::make_pair(wrong_logo, 20.)), "BRAND_DRIFT"},
            {"still", Requirement::image(Hash{c07["original"].as_string()}, 96.),
             Measurement::image(Hash{c07["original"].as_string()}, px, {200. / 96., 200. / 96.}),
             Measurement::image(Hash{c07["original"].as_string()}, px, {200. / 96., 3.}), "LOW_PPI"},
            {"sku", Requirement::field("KT-318"),
             Measurement::field("KT-318"), Measurement::field("KT-319"), "FIELD_MISMATCH"},
            {"leaf", Requirement::qr("KW37-C07", false),
             Measurement::qr(c07["target"].as_string()),
             Measurement::qr(c07["blurTarget"].as_string()), "UNREADABLE_QR"},
            {"sheet", Requirement::print(page_val),
             Measurement::print(page_val, Id{"fixture-review"}),
             Measurement::print(no_bleed, Id{"fixture-review"}), "PRINT_PROFILE"},
            {"source", Requirement::offline(archive_h, rgba_h),
             Measurement::offline(archive_h, rgba_h, 0),
             Measurement::offline(synthetic(5), rgba_h, 0), "REBUILD_MISMATCH"},
        };

        for (size_t i = 0; i < gcases.size(); ++i) {
            const auto& gc = gcases[i];
            std::string code(gc.req.id());
            KW_ASSERT_EQ(code, std::string(GRAPHIC_RULE_IDS[i]), "rule id match");
            for (int mode = 0; mode < 2; ++mode) {
                const Measurement& val = (mode == 0) ? gc.good : gc.bad;
                Verdict want_v = (mode == 0) ? Verdict::Pass : Verdict::Fail;
                std::string want_suffix = (mode == 0) ? "OK" : gc.err;
                auto [p, o] = sample((mode == 1 && gc.err == "UNREADABLE_QR") ? "blur" : "png");
                p.targets.emplace_back(Id{gc.target}, gc.req);
                auto missing_proof = run_ok(p, o);
                for (const auto& ch : missing_proof.checks) {
                    KW_ASSERT_EQ(ch.verdict, Verdict::Unknown, "missing probe unknown");
                }
                o.probes.push_back(ProbeObservation{code, Id{gc.target}, val});
                auto proof = run_ok(p, o);
                KW_ASSERT_EQ(proof.checks.size(), 8u, "8 checks");
                KW_ASSERT_EQ(proof.checks[i].verdict, want_v, "verdict mismatch for " + code);
                KW_ASSERT(ends_with(proof.checks[i].reason, want_suffix), "reason mismatch: " + proof.checks[i].reason);
            }
        }

        // Scope drift & self attestation
        auto [p, o] = sample("png");
        p.targets.emplace_back(Id{"sheet"}, Requirement::print(page_val));
        o.probes.push_back(ProbeObservation{"GD07", Id{"sheet"}, Measurement::print(page_val, Id{"fixture-review"})});
        KW_ASSERT_EQ(std::string(verify_fn(p, &o, &o, false).error()), "DENIED", "unapproved sample review");
        auto fake = o;
        fake.environment_hash = synthetic(10);
        auto env_proof = run_ok(p, fake);
        for (const auto& ch : env_proof.checks) {
            KW_ASSERT_EQ(ch.verdict, Verdict::Unknown, "env drift unknown");
            KW_ASSERT_EQ(ch.reason, "ENVIRONMENT_CHANGED", "env drift reason");
        }
        fake.readback = receipt("jpg");
        KW_ASSERT_EQ(std::string(verify_fn(p, &fake, &o, true).error()), "DENIED", "forged readback denied");
        KW_ASSERT_EQ(run_ok(p, fake).checks[7].verdict, Verdict::Fail, "GD08 fail on jpg swap");
    });

    // 5. Locked geometry drift
    run_test("locked_geometry_drift_and_unverified", [&]() {
        auto make_snap = [](std::string_view vp) {
            return from_json<LockedGeometrySnapshot>(Json::object({
                {"viewport", std::string(vp)},
                {"docWidth", 1440},
                {"docHeight", 900},
                {"scrollAnchors", Json::array()},
                {"proxies", Json::array()},
                {"sentinelDigest", "baseline"},
                {"lockedNodes", Json::array({Json::object({
                    {"euId", "locked"},
                    {"rect", Json::object({{"x", 3}, {"y", 5}, {"width", 20}, {"height", 10}})},
                    {"styleSignature", "baseline"},
                    {"hitTestable", true},
                })})},
            }));
        };
        std::vector<LockedGeometrySnapshot> baseline = {
            make_snap("1440x900"), make_snap("768x1024"), make_snap("390x844"),
        };
        std::vector<LockedGeometrySnapshot> candidate = {baseline[0], baseline[1]};
        candidate[0].locked_nodes[0].rect.height -= 1.25;
        candidate[0].locked_nodes[0].style_signature = "different";
        candidate[0].locked_nodes[0].hit_testable = false;

        try {
            compare_locked_geometry(nullptr, &candidate);
            KW_ASSERT(false, "expected LOCKED_GEOMETRY_UNVERIFIED");
        } catch (const KernelError& e) {
            KW_ASSERT_EQ(e.code, "LOCKED_GEOMETRY_UNVERIFIED", "incomplete code");
        }
        try {
            compare_locked_geometry(&baseline, &candidate);
            KW_ASSERT(false, "expected LOCKED_GEOMETRY_DRIFT");
        } catch (const KernelError& e) {
            KW_ASSERT_EQ(e.code, "LOCKED_GEOMETRY_DRIFT", "drift code");
            KW_ASSERT(e.details.has_value(), "drift details");
            KW_ASSERT_EQ((*e.details)["maxDriftPx"].as_double(), 1.25, "maxDriftPx");
            const auto& drifts = (*e.details)["drifts"].as_array();
            KW_ASSERT_EQ(drifts.size(), 4u, "4 drifts");
            KW_ASSERT_EQ(drifts[0]["code"].as_string(), "LOCKED_RECT_DRIFT", "d0");
            KW_ASSERT_EQ(drifts[1]["code"].as_string(), "LOCKED_STYLE_DRIFT", "d1");
            KW_ASSERT_EQ(drifts[2]["code"].as_string(), "LOCKED_OCCLUDED", "d2");
            KW_ASSERT_EQ(drifts[3]["code"].as_string(), "LOCKED_MISSING", "d3");
        }
        compare_locked_geometry(&baseline, &baseline);
    });

    // 6. Style guard, Patch ledger, Circuit breaker (2-repeat & 3-distinct)
    run_test("style_guard_patch_and_circuit_breaker", [&]() {
        auto contract = load_aurora_contract(repo);
        std::string target = contract.nodes[1].id;
        contract.nodes[1].mutable_policy = Mutability::Locked;
        auto breaker = PatchCircuitBreaker::create(contract);
        auto change = make_style_change(contract, target, ":scope { position: fixed; }");
        try {
            (void)apply_patch(contract, change, breaker);
            KW_ASSERT(false, "first should fail");
        } catch (const KernelError& e) {
            KW_ASSERT_EQ(e.code, "STYLE_PATCH_FORBIDDEN", "first error");
        }
        try {
            (void)apply_patch(contract, change, breaker);
            KW_ASSERT(false, "second should halt");
        } catch (const KernelError& e) {
            KW_ASSERT_EQ(e.code, "CIRCUIT_BREAKER_REPEATED_SIGNATURE", "repeated signature halt");
        }
        KW_ASSERT_EQ(breaker.last_passed_revision.value(), contract.revision, "rollback rev");

        // 8 escaped/forbidden style attacks
        contract.nodes[1].mutable_policy = Mutability::Open;
        std::vector<std::pair<std::string, std::string>> attacks = {
            {R"(.outer { & > b\6f dy { color: red; } })", "FORBIDDEN_GLOBAL_SELECTOR"},
            {R"(.card { color: red ! \69 mportant; })", "FORBIDDEN_IMPORTANT"},
            {R"(.card { --\6b w-accent: red; })", "FORBIDDEN_SHARED_TOKEN_OVERRIDE"},
            {R"(.card { background: u\72 l(//example.invalid/bg); })", "FORBIDDEN_EXTERNAL_URL"},
            {R"([data-eu-id="outside"] { inset: 0; })", "FORBIDDEN_GLOBAL_SELECTOR"},
            {R"([data-eu-mutable="LOCKED"] { inset: 0; })", "LOCKED_TARGET"},
            {R"(.card { content: "</style>"; })", "FORBIDDEN_SCRIPT_INJECTION"},
            {"@layer anywhere { .card { color: red; } }", "FORBIDDEN_AT_RULE"},
        };
        for (const auto& [css, violation] : attacks) {
            try {
                (void)audit_and_scope_style_patch(contract, target, css);
                KW_ASSERT(false, "attack passed: " + css);
            } catch (const KernelError& e) {
                KW_ASSERT_EQ(e.code, "STYLE_PATCH_FORBIDDEN", "attack code");
                KW_ASSERT(e.message.find(violation) != std::string::npos, "attack violation: " + e.message);
            }
        }
        std::string scoped = audit_and_scope_style_patch(
            contract, target,
            R"(/*! not a rule </style> */ @keyframes reveal { to { opacity: 1; } }
               @media (min-width: 20px) { .card { animation: 2s ease reveal; animation-name: reveal,other; content: "reveal"; } })");
        auto kpos = scoped.find("@keyframes ");
        KW_ASSERT(kpos != std::string::npos, "keyframes present");
        auto bpos = scoped.find('{', kpos);
        std::string kname = scoped.substr(kpos + 11, bpos - (kpos + 11));
        KW_ASSERT(starts_with(kname, "reveal_"), "renamed keyframe: " + kname);
        KW_ASSERT(scoped.find("animation:2s ease " + kname) != std::string::npos, "animation shorthand");
        KW_ASSERT(scoped.find("animation-name:" + kname + ",other") != std::string::npos, "animation-name");
        KW_ASSERT(scoped.find("content:\"reveal\"") != std::string::npos, "string preserved");

        // 3 distinct failures halt
        auto b3 = PatchCircuitBreaker::create(contract);
        auto c1 = make_style_change(contract, target, ":root { color:red }");
        try { (void)apply_patch(contract, c1, b3); KW_ASSERT(false, "c1"); } catch (const KernelError& e) {
            KW_ASSERT_EQ(e.code, "STYLE_PATCH_FORBIDDEN", "c1 code");
        }
        auto c2 = make_style_change(contract, target, ".card { color:red }");
        c2.write_set.clear();
        try { (void)apply_patch(contract, c2, b3); KW_ASSERT(false, "c2"); } catch (const KernelError& e) {
            KW_ASSERT_EQ(e.code, "WRITE_SET_OUT_OF_BOUNDS", "c2 code");
        }
        auto c3 = make_style_change(contract, target, ".card { color:red }");
        c3.extensions.insert_or_assign("opaqueArtifactRefs", Json::null());
        try { (void)apply_patch(contract, c3, b3); KW_ASSERT(false, "c3"); } catch (const KernelError& e) {
            KW_ASSERT_EQ(e.code, "CIRCUIT_BREAKER_MAX_ROUNDS", "c3 max rounds");
            KW_ASSERT_EQ((*e.details)["rollbackRevision"].as_string(), contract.revision, "c3 rollback");
        }
    });

    // 7. RevisionStore atomic snapshots, cumulative CSS, concurrent writers, stale lock reclaim, tamper check
    run_test("revision_store_atomic_css_concurrency_and_stale_lock", [&]() {
        TempDirGuard tmp;
        RevisionStore store(tmp.path);
        auto base = load_aurora_contract(repo);
        base.nodes[1].mutable_policy = Mutability::Open;
        std::string target = base.nodes[1].id;
        store.save_contract_atomic(base, std::nullopt);

        auto breaker = PatchCircuitBreaker::create(base);
        auto patch1 = apply_patch(base, make_style_change(base, target, ".card { color: blue; }"), breaker);
        std::string expected_css =
            "@layer patch-eu {\n@scope ([data-eu-id=\"" + target + "\"]) to ([data-eu-mutable=\"LOCKED\"]) {\n.card{color:blue}\n}\n}";
        KW_ASSERT_EQ(patch1.scoped_patch_css.value(), expected_css, "scoped css exact");
        auto next = store.save_patch_atomic(patch1);
        KW_ASSERT_EQ(store.read_contract_scoped_css(next).value(), expected_css, "read back css 1");

        auto patch2 = apply_patch(next, make_style_change(next, target, ".card { color: red; }"), breaker);
        auto latest = store.save_patch_atomic(patch2);
        KW_ASSERT_EQ(store.read_contract_scoped_css(latest).value(),
                     expected_css + "\n" + patch2.scoped_patch_css.value(), "cumulative css");
        KW_ASSERT_EQ(store.get_latest(base.project_id).value().contract, latest, "latest matches");

        // Tampered scoped CSS sidecar rejected
        std::string dig = store.write_scoped_css(".tamper{color:green}");
        auto css_file = tmp.path / L".scoped-css" / path_from_utf8(dig.substr(7) + ".css");
        write_file_atomic(css_file, ".tamper{color:red}");
        try { (void)store.read_scoped_css(dig); KW_ASSERT(false, "tamper must fail"); } catch (const KernelError& e) {
            KW_ASSERT_EQ(e.code, "SCOPED_CSS_DIGEST_MISMATCH", "tamper code");
        }

        // Concurrent writers against same base: 1 wins, 1 REVISION_CONFLICT
        TempDirGuard tmp2;
        RevisionStore store2(tmp2.path);
        store2.save_contract_atomic(base, std::nullopt);
        auto cand1 = base; cand1.revision = "first-candidate";
        auto cand2 = base; cand2.revision = "second-candidate";
        std::barrier sync_point(2);
        std::string r1, r2, e1, e2;
        std::thread t1([&]() {
            sync_point.arrive_and_wait();
            try { r1 = store2.save_contract_atomic(cand1, base.revision); } catch (const KernelError& e) { e1 = e.code; }
        });
        std::thread t2([&]() {
            sync_point.arrive_and_wait();
            try { r2 = store2.save_contract_atomic(cand2, base.revision); } catch (const KernelError& e) { e2 = e.code; }
        });
        t1.join();
        t2.join();
        KW_ASSERT((!r1.empty() && e2 == "REVISION_CONFLICT") || (!r2.empty() && e1 == "REVISION_CONFLICT"),
                  "expected one winner and one REVISION_CONFLICT");

        // Stale lock reclamation
        TempDirGuard tmp3;
        RevisionStore store3(tmp3.path);
        auto lock_dir = tmp3.path / path_from_utf8(base.project_id) / L".write-lock";
        std::filesystem::create_directories(lock_dir);
        auto owner = lock_dir / L".write-lock-Expired1.owner";
        { std::ofstream ofs(owner); }
        FILETIME ft{};
        GetSystemTimeAsFileTime(&ft);
        ULARGE_INTEGER uli;
        uli.LowPart = ft.dwLowDateTime;
        uli.HighPart = ft.dwHighDateTime;
        uli.QuadPart -= 35ULL * 10'000'000ULL;
        ft.dwLowDateTime = uli.LowPart;
        ft.dwHighDateTime = uli.HighPart;
        auto set_old_time = [&](const std::filesystem::path& p, bool dir) {
            HANDLE h = CreateFileW(p.c_str(), FILE_WRITE_ATTRIBUTES,
                                   FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE,
                                   nullptr, OPEN_EXISTING,
                                   dir ? FILE_FLAG_BACKUP_SEMANTICS : FILE_ATTRIBUTE_NORMAL, nullptr);
            if (h != INVALID_HANDLE_VALUE) {
                SetFileTime(h, nullptr, nullptr, &ft);
                CloseHandle(h);
            }
        };
        set_old_time(owner, false);
        set_old_time(lock_dir, true);
        store3.save_contract_atomic(base, std::nullopt);
        KW_ASSERT(!std::filesystem::exists(lock_dir), "stale lock reclaimed");
    });

    // 8. Lift, Tier 0 Assumptions & Visual Review, Forged Witness Rejection, Tier 1 Partial
    run_test("lift_tier0_readjudicate_forged_witness_and_tier1_partial", [&]() {
        TempDirGuard tmp;
        auto root = load_or_create_trust_root(tmp.path / L"key");
        RevisionStore store(tmp.path / L".kaiwu-data");
        auto bundle = load_aurora_bundle(repo);

        // Failed baseline reproducible
        {
            auto obs = observation_for(bundle, bundle.contract, root);
            std::string baseline = "sha256:" + std::string(64, '0');
            auto in = AdmitInput::create(bundle.contract, obs.artifact_hash);
            in.observation = &obs;
            in.trust_root = &root;
            in.expected_base_locked_digest = baseline;
            auto failed = admit(in);
            const auto& gn04 = find_rule(failed.rule_results, "GN-04");
            KW_ASSERT_EQ(gn04.verdict, RuleVerdict::Fail, "GN-04 fail");
            KW_ASSERT(gn04.detail.find(baseline) != std::string::npos, "GN-04 detail baseline");
            KW_ASSERT(!failed.permissions->production_export, "no export");
            KW_ASSERT(verify_again(bundle.contract, failed, obs, root).ok, "reproducible failed baseline");
        }

        // Tier 0 assumptions + visual review
        auto contract = bundle.contract;
        contract.assumptions.push_back(from_json<AssumptionRecord>(Json::object({
            {"assumptionId", "manual-check"},
            {"euId", contract.nodes[1].id},
            {"title", "Manual evidence check"},
            {"category", "scope_boundary"},
            {"assumedValue", "Ready"},
            {"evidenceGap", "Signoff still open"},
            {"boundRuleId", "GN-03"},
            {"status", "open"},
            {"confirmedAt", Json::null()},
            {"boundSnapshotRev", contract.revision},
        })));
        auto obs = observation_for(bundle, contract, root);
        auto witness = admit_again(contract, obs, root);
        store.save_contract_atomic(contract, std::nullopt);
        auto saved_obs = store.save_observation_atomic(contract.project_id, obs);
        store.save_witness_atomic(witness);
        KW_ASSERT_EQ(witness.admission, AdmissionStatus::Provisional, "open assumption provisional");
        KW_ASSERT(!witness.permissions->production_export, "open assumption no export");

        auto confirmed = manage_assumptions(
            store, contract.project_id, contract.revision,
            AssumptionAction::Confirm, "manual-check", root);
        KW_ASSERT_EQ(confirmed.contract.assumptions[0].status, AssumptionStatus::Confirmed, "confirmed");
        KW_ASSERT_EQ(confirmed.witness->adjudication_tier.value(), AdjudicationTier::Tier0Readjudicate, "tier0");
        KW_ASSERT(confirmed.witness->permissions->production_export, "export unlocked");
        KW_ASSERT(verify_again(confirmed.contract, *confirmed.witness, obs, root).ok, "tier0 verified");

        auto rejected = signoff_visual_review(
            store, contract.project_id, confirmed.contract.revision,
            VisualReviewStatus::Rejected, "reviewer", "Review completed", {"1440x900"}, root);
        KW_ASSERT_EQ(rejected.witness->visual.value(), VisualReviewStatus::Rejected, "rejected");
        KW_ASSERT(!rejected.witness->permissions->production_export, "rejected blocks export");
        KW_ASSERT(verify_again(rejected.contract, *rejected.witness, obs, root).ok, "rejected verified");

        auto approved = signoff_visual_review(
            store, contract.project_id, confirmed.contract.revision,
            VisualReviewStatus::SignedOff, "reviewer", std::nullopt, {"1440x900"}, root);
        KW_ASSERT(approved.witness->permissions->production_export, "approved unlocks export");
        KW_ASSERT(verify_again(approved.contract, *approved.witness, obs, root).ok, "approved verified");

        // Forged authentic signature cannot override recomputed rules
        auto good = observation_for(bundle, bundle.contract, root, {});
        auto failing = observation_for(bundle, bundle.contract, root, {"fixture error"});
        auto pass_w = admit_again(bundle.contract, good, root);
        auto forged = admit_again(bundle.contract, failing, root);
        forged.rule_results = pass_w.rule_results;
        forged.summary = pass_w.summary;
        forged.permissions = pass_w.permissions;
        forged.engineering = pass_w.engineering;
        forged.admission = pass_w.admission;
        auto payload = kaiwu::kernel::detail::witness_signing_payload(forged);
        forged.witness_id = hash_canonical_value(payload);
        ExtensibleAttestation att;
        att.attestation = sign_payload_value(payload, root, "2026-12-03T00:00:00.000Z");
        forged.witness_attestation = OptionalNullable<ExtensibleAttestation>::present(std::move(att));
        auto report = verify_again(bundle.contract, forged, failing, root);
        KW_ASSERT(!report.ok, "forged must fail");
        bool has_rule_mismatch = false, has_verdict_mismatch = false;
        for (const auto& err : report.errors) {
            if (err.code == "RULE_RESULT_MISMATCH") has_rule_mismatch = true;
            if (err.code == "VERDICT_OR_PERMISSION_MISMATCH") has_verdict_mismatch = true;
        }
        KW_ASSERT(has_rule_mismatch && has_verdict_mismatch, "expected rule & verdict mismatch");

        // Tier 1 partial
        auto partial = observation_for(bundle, bundle.contract, root);
        auto parent_h = partial.observation_hash;
        partial.observation_id += "-tier1";
        partial.executed_probes.erase(
            std::remove(partial.executed_probes.begin(), partial.executed_probes.end(), "fsm-replay"),
            partial.executed_probes.end());
        partial.reused_probes = std::vector<std::string>{"fsm-replay"};
        partial.reused_from_observation_hash = parent_h;
        sign_observation(partial, bundle.contract, root);
        auto t1_in = AdmitInput::create(bundle.contract, partial.artifact_hash);
        t1_in.observation = &partial;
        t1_in.trust_root = &root;
        t1_in.adjudication_tier = AdjudicationTier::Tier1Partial;
        auto t1_w = admit(t1_in);
        KW_ASSERT_EQ(t1_w.admission, AdmissionStatus::Provisional, "tier1 provisional");
        KW_ASSERT(!t1_w.permissions->production_export, "tier1 no production export");
        KW_ASSERT(verify_again(bundle.contract, t1_w, partial, root).ok, "tier1 verified");

        // Lift
        auto lg = bundle.contract;
        lg.nodes[1].epistemic.lineage.source_refs.push_back("manifest#observed");
        auto manifest = from_json<SourceManifest>(Json::object({
            {"manifestId", "manifest"},
            {"modality", "web"},
            {"sourceHash", "sha256:" + std::string(64, 'a')},
            {"frozenAt", "2026-12-03T00:00:00.000Z"},
            {"partitions", Json::array({
                Json::object({{"partitionId", "observed"}, {"label", "Observed"}, {"anchor", "fixture:observed"}, {"required", true}}),
                Json::object({{"partitionId", "missing"}, {"label", "Missing"}, {"anchor", "fixture:missing"}, {"required", true}}),
            })},
            {"obligations", Json::array({
                Json::object({{"obligationId", "valid-rule"}, {"ruleId", "UI-01"}, {"targetRole", lg.nodes[1].role}, {"mandatory", true}}),
                Json::object({{"obligationId", "absent-role"}, {"ruleId", "UI-02"}, {"targetRole", "missing-role"}, {"mandatory", true}}),
                Json::object({{"obligationId", "optional-role"}, {"ruleId", "UI-02"}, {"targetRole", "missing-role"}, {"mandatory", false}}),
            })},
        }));
        auto lifted = lift_contract(manifest, lg);
        KW_ASSERT_EQ(lifted.coverage.covered_partition_ids.size(), 1u, "1 covered");
        KW_ASSERT_EQ(lifted.coverage.uncovered_partition_ids.size(), 1u, "1 uncovered");
        KW_ASSERT_EQ(lifted.obligations_missing.size(), 1u, "1 missing obligation");
    });

    // 9. Verify the original 62 proofs, then replay their observations under a disposable key.
    run_test("all_31_templates_witness_verify_and_readjudicate", [&]() {
        auto loader = TemplateLoader::from_repo_root(repo);
        auto all = loader.list_templates();
        const auto published = kaiwu::tests::template_public_key(repo);
        KW_ASSERT_EQ(published.key_id, "80da72038b31e779", "repository template signing key");
        TempDirGuard replay_dir;
        const auto replay_root = load_or_create_trust_root(replay_dir.path / L"trust");
        KW_ASSERT(replay_root.key_id != published.key_id, "replay trust must be independent");

        int verified_repo_proofs = 0;
        for (const auto& entry : all.templates) {
            auto wb_json = loader.load_template_witness_bundle(entry.project_id).value();
            auto bundle = from_json<WitnessBundle>(wb_json);
            KW_ASSERT(bundle.react.is_present(), "react witness present for " + entry.project_id);
            const auto& react = bundle.react.value();

            struct ProofRef {
                const ScopedProofWitness* witness;
                const std::optional<std::string>* artifact_hash;
                const OptionalNullable<RuntimeObservation>* obs;
            };
            std::array<ProofRef, 2> proofs = {{
                {&bundle.witness, &bundle.artifact_hash, &bundle.observation},
                {&react.witness, &react.artifact_hash, &react.observation},
            }};
            for (size_t idx = 0; idx < 2; ++idx) {
                const auto& pr = proofs[idx];
                auto report = verify_witness_offline(VerifyWitnessInput{
                    pr.witness,
                    &bundle.contract,
                    pr.artifact_hash->value(),
                    published.public_key_pem,
                    pr.witness->policy_id,
                    pr.obs->ptr(),
                });
                KW_ASSERT(report.ok,
                          entry.project_id + " proof " + std::to_string(idx) +
                              " verify failed: " +
                              (report.errors.empty() ? "" : report.errors[0].code + ":" + report.errors[0].detail));

                // Copy the authenticated observation verbatim, replacing only the attestation.
                // The original evidence and its provenance must remain intact.
                KW_ASSERT(pr.obs->is_present(), entry.project_id + " missing original observation");
                auto replay = pr.obs->value();
                sign_observation(replay, bundle.contract, replay_root);
                KW_ASSERT_EQ(replay.observation_hash, pr.obs->value().observation_hash,
                             entry.project_id + " observation content changed during replay");
                auto in = AdmitInput::create(bundle.contract, pr.artifact_hash->value());
                in.observation = &replay;
                in.policy_id = pr.witness->policy_id;
                in.trust_root = &replay_root;
                auto fresh = admit(in);
                KW_ASSERT_EQ(fresh.engineering, pr.witness->engineering, entry.project_id + " engineering");
                KW_ASSERT_EQ(fresh.admission, pr.witness->admission, entry.project_id + " admission");
                KW_ASSERT_EQ(fresh.permissions, pr.witness->permissions, entry.project_id + " permissions");
                KW_ASSERT_EQ(fresh.rule_results, pr.witness->rule_results, entry.project_id + " rule_results");
                KW_ASSERT(verify_again(bundle.contract, fresh, replay, replay_root).ok,
                          entry.project_id + " replay proof " + std::to_string(idx) + " failed offline verification");
                ++verified_repo_proofs;
            }
        }
        KW_ASSERT_EQ(verified_repo_proofs, 62, "62/62 repository proofs");
        std::cout << "  -> 62/62 original proofs verified; isolated re-adjudication and verification passed (31 primary + 31 React)\n";

        // Second: always re-sign & offline verify all 31 templates with an isolated temp trust root
        TempDirGuard tmp;
        auto isolated_root = load_or_create_trust_root(tmp.path / L"trust");
        int isolated_count = 0;
        for (const auto& entry : all.templates) {
            auto wb_json = loader.load_template_witness_bundle(entry.project_id).value();
            auto bundle = from_json<WitnessBundle>(wb_json);
            auto obs = bundle.observation.value();
            sign_observation(obs, bundle.contract, isolated_root);
            auto in = AdmitInput::create(bundle.contract, obs.artifact_hash);
            in.observation = &obs;
            in.policy_id = bundle.witness.policy_id;
            in.trust_root = &isolated_root;
            auto fresh = admit(in);
            auto report = verify_again(bundle.contract, fresh, obs, isolated_root);
            KW_ASSERT(report.ok, "isolated verify failed for " + entry.project_id);
            KW_ASSERT_EQ(fresh.rule_results, bundle.witness.rule_results,
                         "isolated rule_results parity for " + entry.project_id);
            ++isolated_count;
        }
        KW_ASSERT_EQ(isolated_count, 31, "31/31 isolated proofs");
        std::cout << "  -> 31/31 independent primary proofs verified with a second temporary key\n";
    });

    // 10. Compiler: Catalog (68/2/31), Source Collector (all 68 components), Installer, Dual-track Scaffold & Single-File HTML
    run_test("compiler_catalog_source_collector_installer_and_dual_track", [&]() {
        auto catalog = CatalogLoader::from_repo_root(repo);
        auto all = catalog.search_registry();
        KW_ASSERT_EQ(all.components.size(), 68u, "68 components");
        KW_ASSERT_EQ(all.recipes.size(), 2u, "2 recipes");
        size_t shell_count = 0;
        for (const auto& c : all.components) {
            if (catalog.get_shell_style(c.id).has_value()) ++shell_count;
        }
        KW_ASSERT_EQ(shell_count, 31u, "31 shell styles");

        auto found = catalog.search_registry("primitives", "2D", "  EXACT GLYPH  ");
        KW_ASSERT_EQ(found.components.size(), 1u, "search exact glyph");
        KW_ASSERT_EQ(found.components[0].id, "@kaiwu/exact-glyph-reel", "exact glyph id");
        KW_ASSERT(catalog.is_self_contained_shell("defined-aurora-stage"), "aurora self contained");

        // All 68 component dependency graphs close with zero @kaiwu/* imports
        for (const auto& c : all.components) {
            auto files = collect_component_source_files(repo, catalog, c.id);
            assert_exportable(files);
            std::string entry = "components/" + c.slug + "/" + c.entry_file;
            bool has_entry = std::any_of(files.begin(), files.end(),
                                         [&](const ExportedFile& f) { return f.path == entry; });
            KW_ASSERT(has_entry, "missing entry " + entry);
        }

        // Installer with param_overrides & path safety
        TempDirGuard tmp_inst;
        InstallOptions iopt;
        iopt.component_ids = {"@kaiwu/exact-glyph-reel"};
        iopt.recipe_id = RecipeId::ProWorkbench;
        iopt.out_dir = tmp_inst.path;
        iopt.param_overrides = std::map<std::string, ParamValue>{
            {"value", ParamValue::from_text("KAIWU")},
        };
        auto installed = install_components(repo, catalog, iopt);
        assert_exportable(installed.files);
        bool has_override = std::any_of(installed.files.begin(), installed.files.end(), [](const ExportedFile& f) {
            return f.path == "components/index.ts" && f.content.find("\"value\":\"KAIWU\"") != std::string::npos;
        });
        KW_ASSERT(has_override, "param override emitted");

        // Path traversal guard before any write
        TempDirGuard tmp_bad;
        auto bad_root = tmp_bad.path / L"export";
        for (std::string_view bad : {"../escaped", "folder/../escaped", "folder\\escaped", "C:/escaped", "NUL.css"}) {
            std::vector<ExportedFile> bad_files = {
                {"components/index.ts", "export {};"},
                {std::string(bad), ""},
            };
            bool threw = false;
            try {
                kaiwu::compiler::detail::write_export(bad_root, bad_files);
            } catch (const CompilerError& e) {
                threw = (e.kind == CompilerErrorKind::UnsafePath);
            }
            KW_ASSERT(threw && !std::filesystem::exists(bad_root), "unsafe path must reject cleanly");
        }

        // Track 1: React Source Scaffold for both flagships
        auto templates = TemplateLoader::from_repo_root(repo);
        for (auto [id, css, shell] : std::array<std::tuple<const char*, const char*, const char*>, 2>{{
                 {"v34-defined-aurora", "aurora.css", "DefinedAuroraStage"},
                 {"v34-amie-collab", "amie.css", "AmieCollabWorkspace"},
             }}) {
            auto loaded = templates.load_template_contract(id);
            ScaffoldOptions sopt;
            sopt.scoped_patch_css = "@layer patch-eu { .kw-root { opacity: 1; } }";
            sopt.include_bridge = true;
            sopt.control_origin = "http://127.0.0.1:4370";
            auto out = compile_project_scaffold(repo, catalog, loaded.graph, sopt);
            KW_ASSERT_EQ(out.target, "react-source", "react-source target");
            assert_exportable(out.files);
            std::map<std::string_view, std::string_view> fmap;
            for (const auto& f : out.files) fmap[f.path] = f.content;
            for (const char* req : {
                     "package.json", "tsconfig.json", "vite.config.ts", "index.html",
                     "src/main.tsx", "src/App.tsx", "src/styles/kaiwu-tokens.css",
                     "src/styles/kaiwu-patch.css", "src/lib/preview-bridge.ts",
                     "src/lib/semantic-content.ts", "src/lib/semantic-content-payload.ts",
                 }) {
                KW_ASSERT(fmap.count(req) > 0, std::string(id) + " missing " + req);
            }
            KW_ASSERT(fmap.count(std::string("src/styles/") + css) > 0, "shell css");
            KW_ASSERT(fmap["src/App.tsx"].find(std::string("<") + shell + " ") != std::string_view::npos, "shell JSX");
            KW_ASSERT(fmap["src/lib/preview-bridge.ts"].find("http://127.0.0.1:4370") != std::string_view::npos, "bridge origin");
            KW_ASSERT(fmap["src/styles/kaiwu-tokens.css"].find("@layer tokens") != std::string_view::npos, "layered tokens");
        }

        // Bundle disk cache unit check
        TempDirGuard tmp_bcache;
        auto cold = kaiwu::compiler::detail::load_bundle_cache_entry(
            tmp_bcache.path, "fixture", []() { return std::string("(()=>{})();"); });
        KW_ASSERT(!cold.from_cache, "cold build");
        auto warm = kaiwu::compiler::detail::load_bundle_cache_entry(
            tmp_bcache.path, "fixture", []() -> std::string { throw std::runtime_error("should not rebuild"); });
        KW_ASSERT(warm.from_cache && *warm.script == *cold.script, "disk cache hit");

        // Track 2: Single-File HTML (Inline / Link / None font modes + Tier 0 hash stability)
        auto fonts = kaiwu::fonts::FontRegistry::from_repo_root(repo);
        TempDirGuard tmp_cache;
        for (auto [id, comp, style_id, mode] : std::array<std::tuple<const char*, const char*, const char*, const char*>, 2>{{
                 {"v34-defined-aurora", "@kaiwu/defined-aurora-stage", "kaiwu-aurora-styles", "dark"},
                 {"v34-amie-collab", "@kaiwu/amie-collab-workspace", "kaiwu-amie-styles", "light"},
             }}) {
            auto contract = templates.load_template_contract(id).graph;
            SingleFileOptions opt;
            opt.font_mode = FontMode::Inline;
            opt.bundle_cache_dir = tmp_cache.path;
            auto first = build_single_file_html(repo, catalog, fonts, contract, opt);
            KW_ASSERT(!first.from_cache, "first build not cached");
            KW_ASSERT_EQ(first.component_ids.size(), 1u, "1 component");
            KW_ASSERT_EQ(first.component_ids[0], comp, "component id");
            KW_ASSERT(first.html.find("<div id=\"root\"></div>") != std::string::npos, "root div");
            KW_ASSERT(first.html.find(std::string("<style id=\"") + style_id + "\">") != std::string::npos, "shell style");
            KW_ASSERT(first.html.find("data-kaiwu-fonts=\"inline\"") != std::string::npos, "inline fonts");
            KW_ASSERT(first.html.find("data:font/woff2;base64,") != std::string::npos, "woff2 base64");
            KW_ASSERT(first.html.find("<script src=") == std::string::npos, "zero external script");
            KW_ASSERT(first.html.find("<link rel=") == std::string::npos, "zero external link");
            auto bs = parse_bootstrap(first.html);
            KW_ASSERT_EQ(bs["mode"].as_string(), mode, "bootstrap mode");
            KW_ASSERT_EQ(bs["contract"]["revision"].as_string(),
                         normalize_artifact_contract(contract).revision, "normalized visual rev");

            // Tier 0 stability under revision/assumption mutation
            contract.revision = "tier-zero-review";
            contract.assumptions.push_back(from_json<AssumptionRecord>(Json::object({
                {"assumptionId", "a-test"},
                {"euId", contract.root_id},
                {"title", "Assumption"},
                {"category", "scope_boundary"},
                {"assumedValue", "In scope"},
                {"evidenceGap", "Needs review"},
                {"boundRuleId", "GN-01"},
                {"status", "open"},
                {"confirmedAt", Json::null()},
                {"boundSnapshotRev", contract.revision},
            })));
            auto second = build_single_file_html(repo, catalog, fonts, contract, opt);
            KW_ASSERT(second.from_cache, "second from cache");
            KW_ASSERT_EQ(second.artifact_hash, first.artifact_hash, "tier0 hash stable");
            KW_ASSERT_EQ(second.html, first.html, "tier0 html identical");

            opt.font_mode = FontMode::Link;
            auto link_out = build_single_file_html(repo, catalog, fonts, contract, opt);
            KW_ASSERT(link_out.from_cache, "link from cache");
            KW_ASSERT(link_out.html.find("href=\"/fonts/kaiwu-fonts.css\" data-kaiwu-fonts=\"link\"") != std::string::npos, "link font tag");

            SingleFileOptions none_opt;
            none_opt.font_mode = FontMode::None;
            none_opt.include_bridge = true;
            none_opt.control_origin = "http://127.0.0.1:4370";
            none_opt.scoped_patch_css = "@layer patch-eu { .kw-root { opacity: 1; } }";
            none_opt.bundle_cache_dir = tmp_cache.path;
            auto none_out = build_single_file_html(repo, catalog, fonts, contract, none_opt);
            KW_ASSERT(none_out.from_cache, "none from cache");
            KW_ASSERT(none_out.html.find("<style id=\"kaiwu-patch-eu\">") != std::string::npos, "patch style");
            KW_ASSERT(none_out.html.find("data-kaiwu-fonts=") == std::string::npos, "no font tag");
            auto bs_none = parse_bootstrap(none_out.html);
            KW_ASSERT_EQ(bs_none["contract"]["revision"].as_string(), "tier-zero-review", "bridge keeps live rev");
            KW_ASSERT_EQ(bs_none["controlOrigin"].as_string(), "http://127.0.0.1:4370", "bridge origin");
        }
    });

    // 11. Patch node/atom/assertion/edge protection, SlotOnly, implicit parent scope & lock timeout
    run_test("patch_protects_node_atom_assertion_edges_and_lock_timeout", [&]() {
        auto graph = load_aurora_contract(repo);
        std::string id = graph.nodes[1].id;
        auto make_change = [&](const std::vector<std::string>& ws, Json node_patches) {
            Json::Array ws_arr;
            for (const auto& s : ws) ws_arr.emplace_back(s);
            return from_json<ChangeInputEU>(Json::object({
                {"projectId", graph.project_id},
                {"expectedBaseRevision", graph.revision},
                {"writeSet", Json(std::move(ws_arr))},
                {"advisoryReferences", Json::array()},
                {"impactRefs", Json::array()},
                {"atomPatches", Json::array()},
                {"nodePatches", std::move(node_patches)},
            }));
        };
        Json update = Json::array({Json::object({
            {"op", "update"},
            {"nodeId", id},
            {"partial", Json::object({{"name", "Updated name"}})},
        })});

        // Locked node violation
        graph.nodes[1].mutable_policy = Mutability::Locked;
        auto b1 = PatchCircuitBreaker::create(graph);
        try { (void)apply_patch(graph, make_change({id}, update), b1); KW_ASSERT(false, "locked"); }
        catch (const KernelError& e) { KW_ASSERT_EQ(e.code, "LOCKED_NODE_VIOLATION", "locked code"); }

        // Opaque region violation
        graph.nodes[1].mutable_policy = Mutability::Open;
        graph.opaque_artifact_refs.push_back(id);
        auto b2 = PatchCircuitBreaker::create(graph);
        try { (void)apply_patch(graph, make_change({id}, update), b2); KW_ASSERT(false, "opaque"); }
        catch (const KernelError& e) { KW_ASSERT_EQ(e.code, "OPAQUE_REGION_VIOLATION", "opaque code"); }
        graph.opaque_artifact_refs.pop_back();

        // Out of writeSet
        auto b3 = PatchCircuitBreaker::create(graph);
        try { (void)apply_patch(graph, make_change({}, update), b3); KW_ASSERT(false, "scope"); }
        catch (const KernelError& e) { KW_ASSERT_EQ(e.code, "WRITE_SET_OUT_OF_BOUNDS", "scope code"); }

        // Assertion tamper forbidden for PatchAgent, allowed for GateAdmin
        Json tamper = Json::array({Json::object({
            {"op", "update"},
            {"nodeId", id},
            {"partial", Json::object({{"assertions", Json::array()}})},
        })});
        auto b4 = PatchCircuitBreaker::create(graph);
        try { (void)apply_patch(graph, make_change({id}, tamper), b4); KW_ASSERT(false, "tamper"); }
        catch (const KernelError& e) { KW_ASSERT_EQ(e.code, "ASSERTION_TAMPER_FORBIDDEN", "tamper code"); }

        auto admin_change = make_change({id}, tamper);
        admin_change.actor_role = PatchActorRole::GateAdmin;
        auto b4b = PatchCircuitBreaker::create(graph);
        auto admin_out = apply_patch(graph, admin_change, b4b);
        KW_ASSERT(admin_out.next_contract.nodes[1].assertions.empty(), "GateAdmin cleared assertions");

        // Implicit parent write rejected when adding child
        std::string new_id = "new-test-unit";
        graph.nodes[0].mutable_policy = Mutability::Open;
        auto child = graph.nodes[1];
        child.id = new_id;
        child.children_ids.clear();
        child.atom_refs.clear();
        Json add = Json::array({Json::object({
            {"op", "add"},
            {"nodeId", new_id},
            {"node", to_json(child)},
        })});
        auto b5 = PatchCircuitBreaker::create(graph);
        try { (void)apply_patch(graph, make_change({new_id}, add), b5); KW_ASSERT(false, "parent scope"); }
        catch (const KernelError& e) {
            KW_ASSERT_EQ(e.code, "WRITE_SET_OUT_OF_BOUNDS", "parent scope code");
            KW_ASSERT(e.message.find("parent") != std::string::npos, "mentions parent");
        }

        // Including parent in writeSet succeeds and links parent->childrenIds
        auto b6 = PatchCircuitBreaker::create(graph);
        auto added_out = apply_patch(graph, make_change({new_id, graph.nodes[0].id}, add), b6);
        const auto& root_children = added_out.next_contract.nodes[0].children_ids;
        KW_ASSERT(std::find(root_children.begin(), root_children.end(), new_id) != root_children.end(),
                  "parent linked new child");

        // Write lock timeout & release
        TempDirGuard tmp;
        RevisionStore store(tmp.path);
        auto guard = store.lock_project(graph.project_id);
        auto started = std::chrono::steady_clock::now();
        try {
            (void)store.save_contract_atomic(graph, std::nullopt);
            KW_ASSERT(false, "expected WRITE_LOCK_TIMEOUT");
        } catch (const KernelError& e) {
            KW_ASSERT_EQ(e.code, "WRITE_LOCK_TIMEOUT", "lock timeout code");
        }
        auto elapsed = std::chrono::steady_clock::now() - started;
        KW_ASSERT(elapsed >= std::chrono::seconds(5), "waited at least 5s");
        { auto release = std::move(guard); }
        KW_ASSERT_EQ(store.save_contract_atomic(graph, std::nullopt), graph.revision, "save after release");
    });

    // 12. Brand migrate (E02): BrandVersion::check & migrate
    run_test("brand_migrate_check_and_migrate_e02", [&]() {
        using namespace kaiwu::kernel::brand_migrate;
        using namespace kaiwu::contracts::v37;

        auto aurora = load_aurora_contract(repo);
        // Minimal 1x1 PNG header + IHDR (24 bytes sufficient for header check)
        std::vector<uint8_t> png = {
            0x89, 'P', 'N', 'G', '\r', '\n', 0x1A, '\n',
            0x00, 0x00, 0x00, 0x0D, 'I', 'H', 'D', 'R',
            0x00, 0x00, 0x00, 0x40, // width 64
            0x00, 0x00, 0x00, 0x20, // height 32
        };
        std::string png_sha = kaiwu::base::sha256_hex(png);
        std::string zero_hash(64, '0');

        Asset logo_asset;
        logo_asset.id = Id{"logo-asset"};
        logo_asset.sha256 = Hash{png_sha};
        logo_asset.bytes = Nat{static_cast<uint64_t>(png.size())};
        logo_asset.mime = "image/png";
        logo_asset.source_ref = Id{"orig-1"};
        logo_asset.license_ref = Id{"lic-logo"};
        logo_asset.scope = {Id{"perm-1"}};

        std::string asset_dig = hash_canonical_value(kaiwu::contracts::v37::to_json(logo_asset)).substr(7);

        BrandVersion target;
        target.id = Id{"brand-2"};
        target.name = "Kaiwu Brand";
        target.logo_id = Id{"logo-asset"};
        target.logo_hash = Hash{png_sha};
        target.min_width_px = 48.0;
        target.clear_space_px = 8.0;
        target.primary = "#112233";
        target.font = "NotoSansSC";
        target.license_ref = Id{"lic-brand"};
        target.usage = "campaign";
        target.expires_at = Time{"2030-01-01T00:00:00.000Z"};
        target.version = Nat{2};
        target.project_id = Id{aurora.project_id};
        target.base_rev = Rev{1};
        target.logo_license_ref = Id{"lic-logo"};
        target.logo_width = Nat{64};
        target.logo_height = Nat{32};
        target.asset_digest = Hash{asset_dig};

        Adoption adoption;
        adoption.selection.project_id = Id{aurora.project_id};
        adoption.selection.base_rev = Rev{1};
        adoption.selection.request_id = Id{"req-1"};
        adoption.selection.asset = logo_asset;
        adoption.selection.width = 64;
        adoption.selection.height = 32;
        adoption.approval_ref = Id{"appr-1"};

        Scope scope;
        scope.project_id = aurora.project_id;
        scope.revision = 1;
        scope.eu = &aurora;
        scope.authorize = [](Purpose, std::string_view) { return true; };

        auto check_ok = target.check(scope, adoption, png.data(), png.size(), Time{"2026-12-24T00:00:00.000Z"});
        KW_ASSERT(check_ok.is_ok(), std::string("brand check ok failed: ") + check_ok.error());
        auto check_exp = target.check(scope, adoption, png.data(), png.size(), Time{"2031-01-01T00:00:00.000Z"});
        KW_ASSERT(!check_exp.is_ok() && std::string(check_exp.error()) == "RECHECK_REQUIRED", "expired brand");

        // Build minimal v37 Project for migrate()
        std::string flat_old = "#0055aa";
        std::vector<uint8_t> flat_bytes(flat_old.begin(), flat_old.end());
        std::string flat_sha = kaiwu::base::sha256_hex(flat_bytes);

        Project proj;
        proj.identity.project_id = Id{aurora.project_id};
        proj.identity.revision = Rev{1};
        proj.identity.input_root = Hash{zero_hash};
        proj.eu_root = Id{aurora.root_id};
        proj.pin_hash = Hash{zero_hash};
        proj.assets.push_back(logo_asset);

        Board board;
        board.id = Id{"board-1"};
        board.width = 1080;
        board.height = 1080;
        board.unit = Unit::Px;
        board.dpi = 72;
        board.safe = {10, 10, 10, 10};
        board.bleed = {0, 0, 0, 0};
        board.layer_ids = {Id{"layer-bg"}, Id{"layer-logo"}};
        proj.boards.push_back(board);

        std::string open_eu_id = aurora.root_id;
        for (const auto& n : aurora.nodes) {
            if (n.mutable_policy == Mutability::Open) {
                open_eu_id = n.id;
                break;
            }
        }
        auto editable_aurora = aurora;
        for (auto& n : editable_aurora.nodes) n.mutable_policy = Mutability::Open;
        scope.eu = &editable_aurora;

        Layer l_bg;
        l_bg.id = Id{"layer-bg"};
        l_bg.eu_id = Id{open_eu_id};
        l_bg.board_id = Id{"board-1"};
        l_bg.order = Nat{0};
        l_bg.kind = LayerKind::Path;
        l_bg.payload_ref = Hash{flat_sha};

        Layer l_logo;
        l_logo.id = Id{"layer-logo"};
        l_logo.eu_id = Id{open_eu_id};
        l_logo.board_id = Id{"board-1"};
        l_logo.order = Nat{1};
        l_logo.kind = LayerKind::Bitmap;
        l_logo.payload_ref = Hash{png_sha};
        l_logo.asset_ids = {Id{"logo-asset"}};

        proj.layers = {l_bg, l_logo};
        std::map<std::string, std::vector<uint8_t>> payloads = {
            {flat_sha, flat_bytes},
            {png_sha, png},
        };

        auto mig = migrate(proj, payloads, scope, {Id{"layer-bg"}}, std::nullopt, target);
        KW_ASSERT(mig.is_ok(), std::string("migrate failed: ") + mig.error());
        KW_ASSERT_EQ(mig.value().size(), 2u, "2 impacts (PRIMARY + PRESERVE_LOGO)");
        KW_ASSERT_EQ(mig.value()[0].reason, "PRIMARY", "primary migrated");
        KW_ASSERT_EQ(mig.value()[1].reason, "PRESERVE_LOGO", "logo preserved");
        std::string new_sha = kaiwu::base::sha256_hex("#112233");
        KW_ASSERT_EQ(proj.layers[0].payload_ref.value, new_sha, "updated payload_ref");
        KW_ASSERT(payloads.count(new_sha) == 1 && payloads.count(flat_sha) == 0, "gc old payload");
    });

    // 13. Production Statement (F03) & Character Bundle (L11)
    run_test("production_statement_f03_and_character_bundle_l11", [&]() {
        using namespace kaiwu::compiler::character_bundle;
        using namespace kaiwu::contracts::v37;

        // Character bundle manifest verify (Static route)
        std::string zero_hash(64, 'a');
        Identity ident{Id{"char-proj"}, Rev{1}, Version::V37, Hash{zero_hash}};
        Store store;
        auto add_blob = [&](std::string_view path, Role role, std::string_view content) {
            std::vector<uint8_t> bytes(content.begin(), content.end());
            std::string h = kaiwu::base::sha256_hex(bytes);
            store[h] = bytes;
            return Item{std::string(path), role, Id{"src-1"}, Id{"lic-1"}, Hash{h}, Nat{bytes.size()}};
        };
        Manifest m;
        m.identity = ident;
        m.channel = Channel::OfflineDelivery;
        m.recipient = Id{"client-a"};
        m.route = Route::Static;
        m.entry = "index.html";
        m.files = {
            add_blob("standby.png", Role::Still, "png-bytes"),
            add_blob("guide.vtt", Role::Captions, "WEBVTT\n"),
            add_blob("product.txt", Role::Copy, "product copy"),
            add_blob("performance.json", Role::Performance, "{}"),
        };
        std::string raw_json = kaiwu::contracts::canonical_json(to_json(m));
        std::string m_sha = kaiwu::base::sha256_hex(raw_json);

        auto now = std::chrono::system_clock::now();
        Review rev;
        rev.identity = &ident;
        rev.manifest_sha256 = m_sha;
        rev.channel = Channel::OfflineDelivery;
        rev.recipient = "client-a";
        rev.route = Route::Static;
        rev.resolve = [&](std::string_view path) -> Result<Grant> {
            for (const auto& f : m.files) {
                if (f.path == path) {
                    return Result<Grant>::ok(Grant{
                        f,
                        std::string(role_usage(f.role)),
                        Id{"rev-ok"},
                        now - std::chrono::hours(1),
                        now + std::chrono::hours(1),
                    });
                }
            }
            return Result<Grant>::err("DENIED");
        };
        auto verified = Manifest::verify(
            reinterpret_cast<const uint8_t*>(raw_json.data()), raw_json.size(), rev, store);
        KW_ASSERT(verified.is_ok(), std::string("manifest verify failed: ") + verified.error());
        KW_ASSERT_EQ(verified.value(), m, "verified manifest matches");

        // Tampered hash fails with RECHECK_REQUIRED
        std::string tampered = raw_json + " ";
        auto bad_m = Manifest::verify(
            reinterpret_cast<const uint8_t*>(tampered.data()), tampered.size(), rev, store);
        KW_ASSERT(!bad_m.is_ok() && std::string(bad_m.error()) == "RECHECK_REQUIRED", "tampered rejected");

        // F03 Production Statement verification
        TempDirGuard tmp_key;
        auto root = load_or_create_trust_root(tmp_key.path / L"root");
        auto aurora = load_aurora_bundle(repo);
        auto c07 = parse_json(read_repo_file(repo / L"docs" / L"v37" / L"evidence" / L"E06" / L"readback.json"));
        auto synthetic = [](uint8_t n) {
            char buf[3];
            std::snprintf(buf, sizeof(buf), "%02x", n);
            std::string s;
            for (int i = 0; i < 32; ++i) s += buf;
            return Hash{s};
        };
        std::string out_bytes = "mock-export-bytes";
        std::string out_sha = kaiwu::base::sha256_hex(out_bytes);
        std::string rgba_sha = c07["png"]["reply"]["rgbaHash"].as_string();
        Json custom_reply = c07["png"]["reply"];
        custom_reply["outputHash"] = out_sha;

        graphic::Binding b;
        b.project_id = Id{"v34-defined-aurora"};
        b.board_id = Id{"main"};
        b.revision = Nat{7};
        b.pin_hash = synthetic(187);
        b.epoch = Nat{2};
        b.validator_hash = Hash{c07["reader"].as_string()};
        b.output_hash = Hash{out_sha};
        b.mime = custom_reply["mime"].as_string();
        b.width = 640;
        b.height = 320;

        graphic::Layout text_l{synthetic(1), {"OK"}, false};
        graphic::Lock lock_v{synthetic(2), {1., 0., 0., 1., 0., 0.}, {0., 0., 100., 100.}};
        graphic::Page page_v{{3., 3., 160., 80.}, {3., 3., 3., 3.}, {5., 5., 5., 5.}, {0., 0., 166., 86.},
                             synthetic(3), synthetic(4)};
        Hash orig_h{c07["original"].as_string()};
        Hash arch_h{c07["archive"].as_string()};

        graphic::Plan plan{b, synthetic(9), {
            {Id{"t1"}, graphic::Requirement::bounds({0., 0., 640., 320.})},
            {Id{"t2"}, graphic::Requirement::text(text_l)},
            {Id{"t3"}, graphic::Requirement::protected_item(lock_v)},
            {Id{"t4"}, graphic::Requirement::image(orig_h, 72.0)},
            {Id{"t5"}, graphic::Requirement::field("A1")},
            {Id{"t6"}, graphic::Requirement::qr("KW", false)},
            {Id{"t7"}, graphic::Requirement::print(page_v)},
            {Id{"t8"}, graphic::Requirement::offline(arch_h, Hash{rgba_sha})},
        }};
        graphic::Observations obs{
            b, synthetic(9),
            graphic::Readback::from_process(0, dump_json(custom_reply)),
            {
                {"GD01", Id{"t1"}, graphic::Measurement::bounds({10., 10., 100., 50.}, 0)},
                {"GD02", Id{"t2"}, graphic::Measurement::text(text_l, 0, 0)},
                {"GD03", Id{"t3"}, graphic::Measurement::protected_item(lock_v)},
                {"GD04", Id{"t4"}, graphic::Measurement::image(orig_h, {200, 200}, {1.0, 1.0})},
                {"GD05", Id{"t5"}, graphic::Measurement::field("A1")},
                {"GD06", Id{"t6"}, graphic::Measurement::qr("KW")},
                {"GD07", Id{"t7"}, graphic::Measurement::print(page_v, Id{"sample-rev"})},
                {"GD08", Id{"t8"}, graphic::Measurement::offline(arch_h, Hash{rgba_sha}, 0)},
            },
        };

        Project proj;
        proj.identity = Identity{b.project_id, b.revision, Version::V37, synthetic(11)};
        proj.eu_root = Id{aurora.contract.root_id};
        proj.pin_hash = b.pin_hash;
        Board brd;
        brd.id = b.board_id;
        brd.width = 640; brd.height = 320; brd.dpi = 72;
        proj.boards.push_back(brd);

        KnowledgePin pin;
        pin.project_rev = b.revision;
        pin.input_root = synthetic(11);
        pin.kb_root = synthetic(12);
        pin.rule_set_hash = synthetic(13);
        pin.engine_hash = synthetic(14);
        pin.validator_hash = b.validator_hash;
        pin.font_set_hash = synthetic(15);
        pin.compiler_hash = synthetic(16);
        pin.asset_root = synthetic(17);
        pin.epoch = b.epoch;
        pin.manifest_hash = synthetic(18);

        std::string signed_at = format_iso8601_utc_ms(unix_epoch_ms() - 5000, true);
        std::string expires_at = format_iso8601_utc_ms(unix_epoch_ms() + 3600000, true);

        production::Output prod_out;
        prod_out.variant = Id{"var-1"};
        prod_out.review = Id{"rev-1"};
        prod_out.signed_at = Time{signed_at};
        prod_out.expires_at = Time{expires_at};
        prod_out.plan = &plan;
        prod_out.observations = &obs;
        prod_out.bytes_ptr = reinterpret_cast<const uint8_t*>(out_bytes.data());
        prod_out.bytes_len = out_bytes.size();

        std::string approved_id;
        auto plan_id = plan.decision_id().value().value;
        auto ev_id = obs.evidence_id(plan).value().value;
        Scope scope;
        scope.project_id = b.project_id.value;
        scope.revision = b.revision.value;
        scope.eu = &aurora.contract;
        scope.authorize = [&](Purpose purpose, std::string_view key) {
            if (purpose == Purpose::Decision) return key == plan_id;
            if (purpose == Purpose::Evidence) return key == ev_id;
            if (purpose == Purpose::Review) return key == "sample-rev" || key == "rev-1";
            if (purpose == Purpose::Approval) return !approved_id.empty() && key == approved_id;
            return false;
        };

        auto stmt_res = production::statement(scope, proj, pin, synthetic(19), b.epoch, prod_out);
        KW_ASSERT(stmt_res.is_ok(), std::string("production::statement failed: ") + stmt_res.error());
        auto& stmt = stmt_res.value();
        approved_id = stmt.approval_id().value;
        production::SignedOutput receipt{
            stmt.payload(),
            sign_payload_value(stmt.payload(), root, signed_at),
        };
        auto ver_ok = stmt.verify(scope, receipt, root.public_key_pem);
        KW_ASSERT(ver_ok.is_ok(), std::string("production::Statement::verify failed: ") + ver_ok.error());
        approved_id.clear();
        auto ver_denied = stmt.verify(scope, receipt, root.public_key_pem);
        KW_ASSERT(!ver_denied.is_ok() && std::string(ver_denied.error()) == "DENIED", "unapproved denied");
    });

    // 14. All 31 templates compile cleanly to react-source with zero @kaiwu/* imports
    run_test("all_31_templates_react_source_scaffold_zero_workspace_imports", [&]() {
        auto catalog = CatalogLoader::from_repo_root(repo);
        auto templates = TemplateLoader::from_repo_root(repo);
        auto all = templates.list_templates();
        KW_ASSERT_EQ(all.total_count, 31u, "31 templates");
        for (const auto& entry : all.templates) {
            auto loaded = templates.load_template_contract(entry.project_id);
            auto scaffold = compile_project_scaffold(repo, catalog, loaded.graph);
            KW_ASSERT_EQ(scaffold.target, "react-source", entry.project_id + " target");
            KW_ASSERT(starts_with(scaffold.artifact_hash, "sha256:"), entry.project_id + " hash");
            assert_exportable(scaffold.files);
            bool has_app = std::any_of(scaffold.files.begin(), scaffold.files.end(),
                                       [](const ExportedFile& f) { return f.path == "src/App.tsx"; });
            bool has_pkg = std::any_of(scaffold.files.begin(), scaffold.files.end(),
                                       [](const ExportedFile& f) { return f.path == "package.json"; });
            KW_ASSERT(has_app && has_pkg, entry.project_id + " missing App.tsx or package.json");
        }
    });

    std::cout << "\nSummary: " << g_passed << " passed, " << g_failed << " failed\n";
    return g_failed == 0 ? 0 : 1;
}
