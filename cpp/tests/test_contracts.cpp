#include "base/crypto.hpp"
#include "base/fs_util.hpp"
#include "base/json.hpp"
#include "base/proc.hpp"
#include "contracts/contracts.hpp"
#include "fonts/fonts.hpp"
#include "preview/preview.hpp"
#include "template_public_key.hpp"

#include <cmath>
#include <cstring>
#include <filesystem>
#include <functional>
#include <iostream>
#include <map>
#include <set>
#include <sstream>
#include <stdexcept>
#include <string>
#include <string_view>
#include <thread>
#include <vector>

using namespace kaiwu::base;
using namespace kaiwu::contracts;
using namespace kaiwu::fonts;
using namespace kaiwu::preview;

namespace {

int g_passed = 0;
int g_failed = 0;

struct TestFailure : std::runtime_error {
    using std::runtime_error::runtime_error;
};

#define KW_ASSERT(cond) \
    do { \
        if (!(cond)) { \
            throw TestFailure(std::string("Assertion failed at line ") + std::to_string(__LINE__) + ": " #cond); \
        } \
    } while (false)

#define KW_ASSERT_EQ(a, b) \
    do { \
        const auto& _a = (a); \
        const auto& _b = (b); \
        if (!(_a == _b)) { \
            std::ostringstream _oss; \
            _oss << "Assertion failed at line " << __LINE__ << ": " #a " != " #b; \
            throw TestFailure(_oss.str()); \
        } \
    } while (false)

#define KW_ASSERT_STR_EQ(a, b) \
    do { \
        std::string _a = std::string(a); \
        std::string _b = std::string(b); \
        if (_a != _b) { \
            throw TestFailure("Assertion failed at line " + std::to_string(__LINE__) + ": got [" + _a + "] expected [" + _b + "]"); \
        } \
    } while (false)

void run_test(const char* name, const std::function<void()>& fn) {
    try {
        fn();
        ++g_passed;
        std::cout << "[PASS] " << name << "\n";
    } catch (const std::exception& err) {
        ++g_failed;
        std::cerr << "[FAIL] " << name << ": " << err.what() << "\n";
    }
}

std::filesystem::path find_repo_root() {
    auto cur = std::filesystem::current_path();
    for (int i = 0; i < 6; ++i) {
        if (std::filesystem::exists(cur / "apps" / "workbench" / "templates" / "v34" / "manifest.json")) {
            return cur;
        }
        if (!cur.has_parent_path() || cur.parent_path() == cur) break;
        cur = cur.parent_path();
    }
    auto exe = current_executable_path().parent_path();
    for (int i = 0; i < 6; ++i) {
        if (std::filesystem::exists(exe / "apps" / "workbench" / "templates" / "v34" / "manifest.json")) {
            return exe;
        }
        if (!exe.has_parent_path() || exe.parent_path() == exe) break;
        exe = exe.parent_path();
    }
    throw TestFailure("Could not locate repo root containing apps/workbench/templates/v34/manifest.json");
}

Json read_canonical_json_file(const std::filesystem::path& p) {
    std::string err;
    auto text = read_file_text(p, &err);
    if (!text.has_value()) {
        throw TestFailure("Failed reading " + path_to_utf8(p) + ": " + err);
    }
    return kaiwu::contracts::parse_canonical_json(*text);
}

// Simple RFC 6901 JSON Pointer navigation for mutable Json tree (supports objects & arrays).
Json* json_pointer_mut(Json& root, std::string_view pointer) {
    if (pointer.empty()) return &root;
    if (pointer[0] != '/') return nullptr;
    Json* cur = &root;
    size_t pos = 1;
    while (pos <= pointer.size()) {
        size_t next = pointer.find('/', pos);
        std::string_view raw_tok = (next == std::string_view::npos)
            ? pointer.substr(pos)
            : pointer.substr(pos, next - pos);
        std::string tok;
        for (size_t i = 0; i < raw_tok.size(); ++i) {
            if (raw_tok[i] == '~' && i + 1 < raw_tok.size()) {
                if (raw_tok[i + 1] == '1') { tok.push_back('/'); ++i; continue; }
                if (raw_tok[i + 1] == '0') { tok.push_back('~'); ++i; continue; }
            }
            tok.push_back(raw_tok[i]);
        }
        if (cur->is_object()) {
            cur = cur->get(tok);
            if (!cur) return nullptr;
        } else if (cur->is_array()) {
            size_t idx = std::stoull(tok);
            cur = cur->get(idx);
            if (!cur) return nullptr;
        } else {
            return nullptr;
        }
        if (next == std::string_view::npos) break;
        pos = next + 1;
    }
    return cur;
}

std::pair<std::string_view, std::string_view> rsplit_slash(std::string_view p) {
    size_t pos = p.rfind('/');
    KW_ASSERT(pos != std::string_view::npos);
    return {p.substr(0, pos), p.substr(pos + 1)};
}

// ============================================================
// 1. Hash & Canonical JSON Tests
// ============================================================

void test_canonical_numbers_v8_boundaries() {
    double min_sub = 0.0;
    uint64_t one_bit = 1;
    std::memcpy(&min_sub, &one_bit, sizeof(double));

    struct Case { Json val; const char* expected; };
    std::vector<Case> cases = {
        {Json(-0.0), "0"},
        {Json(1.0), "1"},
        {Json(1e-6), "0.000001"},
        {Json(1e-7), "1e-7"},
        {Json(1e20), "100000000000000000000"},
        {Json(1e21), "1e+21"},
        {Json(9.999999999999997e20), "999999999999999700000"},
        {Json(1000000000000000128.0), "1000000000000000100"},
        {Json(0.30000000000000004), "0.30000000000000004"},
        {Json(min_sub), "5e-324"},
        {Json(std::numeric_limits<double>::max()), "1.7976931348623157e+308"},
        {Json(std::numeric_limits<uint64_t>::max()), "18446744073709552000"},
        {Json(static_cast<int64_t>(-9007199254740993LL)), "-9007199254740992"},
    };
    for (const auto& c : cases) {
        KW_ASSERT_STR_EQ(kaiwu::contracts::canonical_json(c.val), c.expected);
    }
}

void test_canonical_numbers_v8_reference_digest() {
    uint64_t bits = 0x7eccaaef21062f01ULL;
    Json::Array numbers;
    numbers.reserve(16384);
    for (int i = 0; i < 16384; ++i) {
        bits ^= bits << 13;
        bits ^= bits >> 7;
        bits ^= bits << 17;
        double d = 0.0;
        std::memcpy(&d, &bits, sizeof(double));
        if (std::isfinite(d)) {
            numbers.emplace_back(d);
        }
    }
    KW_ASSERT_EQ(numbers.size(), static_cast<size_t>(16374));
    KW_ASSERT_STR_EQ(
        hash_canonical_value(Json(std::move(numbers))),
        "sha256:5b16733c2bb0687624190c3fb48ed637616b5a62e290cb40c002fc97ca02ffd3");
}

void test_canonical_objects_utf16_order() {
    Json val = Json::object({
        {"\xEE\x80\x80", Json(2)}, // U+E000
        {"\xF0\x9F\x98\x80", Json::array({ // U+1F600 (surrogate pair D83D DE00 < E000!)
            Json(true),
            Json::null(),
            Json::object({
                {"\n", Json("\xE2\x80\xA8")},
                {"a", Json(-0.0)},
            }),
        })},
    });
    KW_ASSERT_STR_EQ(
        kaiwu::contracts::canonical_json(val),
        "{\"\xF0\x9F\x98\x80\":[true,null,{\"\\n\":\"\xE2\x80\xA8\",\"a\":0}],\"\xEE\x80\x80\":2}");
}

void test_parse_canonical_json_precision_and_malformed() {
    const char* input = R"({"ratio":0.11255924170616113,"a":"n123","b":"the \"number\" 1.1e4","c":[1.0,1e2,-0,1e400],"123":0,"\u0073":1})";
    const char* expected = R"({"123":0,"a":"n123","b":"the \"number\" 1.1e4","c":[1,100,0,null],"ratio":0.11255924170616113,"s":1})";
    KW_ASSERT_STR_EQ(kaiwu::contracts::canonical_json(kaiwu::contracts::parse_canonical_json(input)), expected);

    for (const char* bad : {"{1:true}", "[01]", "[1e]", "[1.]", "[-.1]", "[1true]", "\"unclosed"}) {
        bool threw = false;
        try {
            (void)kaiwu::contracts::parse_canonical_json(bad);
        } catch (...) {
            threw = true;
        }
        KW_ASSERT(threw);
    }
}

// ============================================================
// 2. Protocol & Policy Tests
// ============================================================

void test_project_id_validation() {
    std::string max_valid(64, 'a');
    std::string too_long(65, 'a');
    for (const std::string& id : std::vector<std::string>{"aa", "0_", "a-b_1", max_valid}) {
        KW_ASSERT(is_valid_project_id(id));
    }
    for (const std::string& id : std::vector<std::string>{"", "a", "_a", "Ab", "a.b", "a/1", "aa\n", "a\xE7\x94\xB2", too_long}) {
        KW_ASSERT(!is_valid_project_id(id));
    }
}

void test_policy_rule_set_rev_matches_node() {
    auto std_policy = load_kaiwu_policy(PolicyId::StandardV36);
    auto flagship_policy = load_kaiwu_policy("flagship_strict_v36");
    std::vector<std::string_view> ids = {
        "X\xEE\x80\x80",       // X\u{e000}
        "X\xF0\x9F\x98\x80",   // X😀
        "A",
        "A",
    };
    KW_ASSERT_STR_EQ(
        compute_rule_set_rev(ids, std_policy),
        "sha256:1a51ff1155130f1d292233f2686a180975a7f56901eb29c13079fbfb12f8156d");
    KW_ASSERT_STR_EQ(
        compute_rule_set_rev(ids, flagship_policy),
        "sha256:9f8d089781e69d17a308e31f01b3606b4c1af64bd48f2272690d68885ea72cea");

    // Verify deny_unknown_fields on NodePartialPatch and SpatialBudgetsByTier
    bool threw_patch = false;
    try {
        (void)from_json<NodePartialPatch>(Json::object({{"name", Json("ok")}, {"extra", Json(1)}}));
    } catch (...) {
        threw_patch = true;
    }
    KW_ASSERT(threw_patch);

    bool threw_spatial = false;
    try {
        Json j = to_json(std_policy.spatial_budgets_by_tier);
        j.as_object().insert_or_assign("extraTier", Json::null());
        (void)from_json<SpatialBudgetsByTier>(j);
    } catch (...) {
        threw_spatial = true;
    }
    KW_ASSERT(threw_spatial);
}

// ============================================================
// 3. Signing & Trust Root Tests
// ============================================================

void test_signing_matches_node_71_byte_hash() {
    const std::string node_pub =
        "-----BEGIN PUBLIC KEY-----\n"
        "MCowBQYDK2VwAyEA6kpsY+KcUgq+9VB7Ey7F+ZVHdq6+vnuSQh7qaRRG0iw=\n"
        "-----END PUBLIC KEY-----\n";
    const std::string node_sig =
        "BcpJ2n1cJcuIXy3SFTZZDsU9UNH5aSBaAk3yT9I5hW-V3RpwfNu7bHjzqJUhpZR-Fkin2MiGjIplqr2zqjmQBQ";

    Ed25519Seed seed{};
    seed.fill(7);
    TrustRootMaterial mat;
    mat.key_id = "5cc558a6d81dbb98";
    mat.public_key_pem = node_pub;
    mat.private_key_pem = ed25519_private_key_to_pkcs8_pem(seed);

    Json payload = Json::object({{"z", Json(-0.0)}, {"a", Json(1)}});
    auto signed_att = sign_payload_value(payload, mat, "2026-12-02T00:00:00.000Z");
    KW_ASSERT_STR_EQ(
        signed_att.payload_hash,
        "sha256:b55af27c4bd5f02ebeca8f901b84d2940b22e7bea7230e4d06f275d903bfdd72");
    KW_ASSERT_EQ(signed_att.payload_hash.size(), static_cast<size_t>(71));
    KW_ASSERT_STR_EQ(signed_att.signature, node_sig);
    verify_payload_signature(payload, signed_att, node_pub);

    for (const std::string& bad : std::vector<std::string>{
        node_sig + "=",
        node_sig.substr(0, 85) + "R",
        "AA",
        "A" + node_sig.substr(1),
    }) {
        auto mod = signed_att;
        mod.signature = bad;
        bool threw = false;
        try { verify_payload_signature(payload, mod, node_pub); } catch (...) { threw = true; }
        KW_ASSERT(threw);
    }

    // CRLF PEM changes keyId -> must fail
    std::string crlf_pub;
    for (char c : node_pub) {
        if (c == '\n') crlf_pub += "\r\n";
        else crlf_pub.push_back(c);
    }
    bool threw_crlf = false;
    try { verify_payload_signature(payload, signed_att, crlf_pub); } catch (...) { threw_crlf = true; }
    KW_ASSERT(threw_crlf);
}

void test_trust_root_concurrent_and_repair() {
    auto root = create_temp_dir("kaiwu-contracts-test-");
    struct Guard {
        std::filesystem::path p;
        ~Guard() { remove_all_safe(p); }
    } guard{root};

    std::vector<std::string> ids(4);
    std::vector<std::thread> threads;
    for (int i = 0; i < 4; ++i) {
        threads.emplace_back([&, i]() {
            ids[i] = load_or_create_trust_root(root).key_id;
        });
    }
    for (auto& t : threads) t.join();
    for (int i = 1; i < 4; ++i) {
        KW_ASSERT_STR_EQ(ids[i], ids[0]);
    }
    auto pub = load_public_trust_root(root);
    KW_ASSERT_STR_EQ(pub.key_id, ids[0]);
    KW_ASSERT(!pub.private_key_pem.has_value());
    KW_ASSERT(pub.public_key_pem.find('\r') == std::string::npos);

    auto priv_text = read_file_text(root / "verifier-private.pem");
    KW_ASSERT(priv_text.has_value());
    KW_ASSERT(priv_text->find('\r') == std::string::npos);

    std::filesystem::remove(root / "verifier-public.pem");
    auto recovered = load_or_create_trust_root(root);
    KW_ASSERT_STR_EQ(recovered.public_key_pem, pub.public_key_pem);
    KW_ASSERT_STR_EQ(*recovered.private_key_pem, *priv_text);

    // Public key without private key must fail and preserve public key
    auto root2 = create_temp_dir("kaiwu-contracts-pubonly-");
    Guard guard2{root2};
    const std::string node_pub =
        "-----BEGIN PUBLIC KEY-----\n"
        "MCowBQYDK2VwAyEA6kpsY+KcUgq+9VB7Ey7F+ZVHdq6+vnuSQh7qaRRG0iw=\n"
        "-----END PUBLIC KEY-----\n";
    KW_ASSERT(write_file_atomic(root2 / "verifier-public.pem", node_pub));
    bool threw = false;
    try { (void)load_or_create_trust_root(root2); } catch (...) { threw = true; }
    KW_ASSERT(threw);
    KW_ASSERT_STR_EQ(*read_file_text(root2 / "verifier-public.pem"), node_pub);
    KW_ASSERT(!std::filesystem::exists(root2 / "verifier-private.pem"));
    KW_ASSERT_STR_EQ(load_public_trust_root(root2).key_id, "5cc558a6d81dbb98");
}

// ============================================================
// 4. Real 31 Templates, Semantics, EU Hierarchy, Witnesses
// ============================================================

void test_real_31_templates_contracts_and_semantics() {
    auto root = find_repo_root();
    auto templates_dir = root / "apps" / "workbench" / "templates" / "v34";
    auto manifest_json = read_canonical_json_file(templates_dir / "manifest.json");
    auto manifest = from_json<TemplateManifest>(manifest_json);
    KW_ASSERT_EQ(manifest.count, static_cast<size_t>(31));
    KW_ASSERT_EQ(manifest.templates.size(), static_cast<size_t>(31));

    std::set<std::string> ids;
    for (const auto& entry : manifest.templates) {
        ids.insert(entry.project_id);
        auto original = read_canonical_json_file(templates_dir / entry.project_id / "contract.json");
        auto graph = from_json<EUContractGraph>(original);
        KW_ASSERT_STR_EQ(graph.project_id, entry.project_id);
        auto errs = graph.validate();
        KW_ASSERT(errs.empty());
        KW_ASSERT(find_eu_level_violations(graph).empty());
        KW_ASSERT(find_raw_eu_display_name_violations(graph).empty());
        auto audit = audit_contract_semantics(graph, true);
        KW_ASSERT(audit.ok && audit.score == 100);
        KW_ASSERT_STR_EQ(
            kaiwu::contracts::canonical_json(original),
            kaiwu::contracts::canonical_json(to_json(graph)));
    }
    KW_ASSERT_EQ(ids.size(), static_cast<size_t>(31));
}

void test_real_62_witnesses_and_tampering() {
    auto root = find_repo_root();
    auto templates_dir = root / "apps" / "workbench" / "templates" / "v34";
    auto manifest = from_json<TemplateManifest>(read_canonical_json_file(templates_dir / "manifest.json"));

    auto aurora_witness = read_canonical_json_file(templates_dir / "v34-defined-aurora" / "witness.json");

    // Typed WitnessBundle extension & missing-vs-null round-trip (always runs)
    {
        Json original = aurora_witness;
        original.as_object().insert_or_assign("newBundleField", Json::object({
            {"probeVersion", Json::array({Json(1), Json::null(), Json("v4")})},
        }));
        original["contract"]["nodes"][0].as_object().insert_or_assign("newNodeField", Json::null());
        original["observation"]["viewports"][0].as_object().insert_or_assign("newProbeField", Json::object({
            {"raw", Json::array({Json(0.1), Json("0.10")})},
        }));
        original["observation"].as_object().insert_or_assign("visualContrast", Json::null());
        original["observation"]["collectorAttestation"].as_object().insert_or_assign("newAttestationField", Json(42));
        original["witness"]["collectorAttestation"].as_object().insert_or_assign("newAttestationField", Json(42));
        original["witness"].as_object().insert_or_assign("newWitnessField", Json::object({{"metadata", Json::null()}}));
        original["react"].as_object().insert_or_assign("newReactField", Json::null());
        original["react"]["observation"].as_object().erase("visualContrast");
        original["react"]["witness"].as_object().erase("visualReview");

        auto typed = from_json<WitnessBundle>(original);
        KW_ASSERT_STR_EQ(
            kaiwu::contracts::canonical_json(to_json(typed)),
            kaiwu::contracts::canonical_json(original));
    }

    // Original repository signatures must verify without access to a user's trust root.
    const auto tr = kaiwu::tests::template_public_key(root);
    KW_ASSERT_STR_EQ(tr.key_id, "80da72038b31e779");
    int primary_ok = 0, react_ok = 0;
    for (const auto& entry : manifest.templates) {
        auto dir = templates_dir / entry.project_id;
        auto wjson = read_canonical_json_file(dir / "witness.json");
        auto cjson = read_canonical_json_file(dir / "contract.json");
        KW_ASSERT_STR_EQ(
            kaiwu::contracts::canonical_json(wjson["contract"]),
            kaiwu::contracts::canonical_json(cjson));
        auto summary = verify_witness_bundle_offline_value(wjson, tr.public_key_pem);
        KW_ASSERT_STR_EQ(summary.project_id, entry.project_id);
        KW_ASSERT_STR_EQ(summary.key_id, "80da72038b31e779");
        KW_ASSERT_STR_EQ(summary.primary.witness_id, wjson["witness"]["witnessId"].as_string());
        KW_ASSERT(summary.react.has_value());
        KW_ASSERT_STR_EQ(summary.react->witness_id, wjson["react"]["witness"]["witnessId"].as_string());
        ++primary_ok;
        ++react_ok;

        auto typed = from_json<WitnessBundle>(wjson);
        KW_ASSERT_STR_EQ(
            kaiwu::contracts::canonical_json(wjson),
            kaiwu::contracts::canonical_json(to_json(typed)));
    }
    KW_ASSERT_EQ(primary_ok, 31);
    KW_ASSERT_EQ(react_ok, 31);

    // Single-character tampering checks
    const std::vector<std::pair<std::string, std::string>> tamper_cases = {
        {"/contract/title", "contractHash"},
        {"/contract/nodes/0/name", "visualContractHash"},
        {"/artifactHash", "artifactHash"},
        {"/observation/collectorAttestation/signature", "collector attestation"},
        {"/witness/ruleSetRev", "ruleSetRev"},
        {"/witness/witnessAttestation/signature", "witness attestation"},
        {"/react/witness/witnessAttestation/signature", "witness attestation"},
    };
    for (const auto& [ptr, expected] : tamper_cases) {
        Json mod = aurora_witness;
        Json* field = json_pointer_mut(mod, ptr);
        KW_ASSERT(field && field->is_string());
        std::string val = field->as_string();
        std::string changed;
        if (ends_with(ptr, "/signature")) {
            char rep = (!val.empty() && val[0] == 'A') ? 'B' : 'A';
            changed = std::string(1, rep) + val.substr(1);
        } else {
            char rep = (!val.empty() && val.back() == 'a') ? 'b' : 'a';
            changed = val.substr(0, val.size() - 1) + rep;
        }
        *field = Json(changed);
        bool caught = false;
        try {
            (void)verify_witness_bundle_offline_value(mod, tr.public_key_pem);
        } catch (const ContractError& err) {
            KW_ASSERT(std::string(err.what()).find(expected) != std::string::npos);
            caught = true;
        }
        KW_ASSERT(caught);
    }

    // Primary without react vs react: null
    {
        Json no_react = aurora_witness;
        no_react.as_object().erase("react");
        auto s = verify_witness_bundle_offline_value(no_react, tr.public_key_pem);
        KW_ASSERT(!s.react.has_value());
        no_react.as_object().insert_or_assign("react", Json::null());
        bool threw = false;
        try { (void)verify_witness_bundle_offline_value(no_react, tr.public_key_pem); }
        catch (...) { threw = true; }
        KW_ASSERT(threw);
    }
    std::cout << "  verified 62/62 Ed25519 proofs + 7 tamper rejections\n";
}

void test_semantic_buckets_and_graph_invariants() {
    auto root = find_repo_root();
    auto aurora = read_canonical_json_file(root / "apps" / "workbench" / "templates" / "v34" / "v34-defined-aurora" / "contract.json");
    auto graph = from_json<EUContractGraph>(aurora);

    using ChangeFn = std::function<void(EUContractGraph&)>;
    std::vector<std::pair<std::string, ChangeFn>> changes = {
        {"SCHEMA_VERSION", [](EUContractGraph& g) { g.schema_version = SchemaVersion::V35; }},
        {"MISSING_VISUAL_DOMAIN", [](EUContractGraph& g) {
            g.active_domains.erase(
                std::remove(g.active_domains.begin(), g.active_domains.end(), DomainId::Visual),
                g.active_domains.end());
        }},
        {"MISSING_FLAGSHIP_SEMANTICS", [](EUContractGraph& g) { g.flagship_semantics = std::nullopt; }},
        {"DISALLOWED_LEGACY_NODE_KIND", [](EUContractGraph& g) { g.nodes[0].node_kind = "region"; }},
        {"MISSING_CONTENT_BRIEF", [](EUContractGraph& g) {
            for (auto& n : g.nodes) {
                if (n.rendered && n.mutable_policy != Mutability::Locked) {
                    n.content_brief = std::nullopt;
                    break;
                }
            }
        }},
        {"MISSING_LOCK_RATIONALE", [](EUContractGraph& g) {
            for (auto& n : g.nodes) {
                if (n.mutable_policy == Mutability::Locked) {
                    n.content_brief->lock_rationale = std::nullopt;
                    break;
                }
            }
        }},
        {"REPLAYABLE_EDGE_COUNT", [](EUContractGraph& g) {
            for (auto& e : g.edges) e.replay_plan = std::nullopt;
        }},
        {"MISSING_RENDER_BUDGET_TIER", [](EUContractGraph& g) {
            for (auto& n : g.nodes) {
                if (n.rendered && n.spatial.has_value() && n.spatial->render_budget_tier.has_value()) {
                    n.spatial->render_budget_tier = std::nullopt;
                    break;
                }
            }
        }},
    };

    for (const auto& [code, fn] : changes) {
        auto mod = graph;
        fn(mod);
        for (bool strict : {false, true}) {
            auto audit = audit_contract_semantics(mod, strict);
            KW_ASSERT_EQ(audit.score, static_cast<uint8_t>(88));
            KW_ASSERT_EQ(audit.ok, !strict);
            KW_ASSERT_EQ(audit.issues.size(), static_cast<size_t>(1));
            KW_ASSERT_STR_EQ(audit.issues[0].code, code);
            KW_ASSERT_EQ(audit.issues[0].severity, strict ? SemanticSeverity::Error : SemanticSeverity::Warning);
        }
    }

    auto wrong_level = graph;
    wrong_level.nodes[0].level = EULevel::L1;
    auto audit = audit_contract_semantics(wrong_level, false);
    KW_ASSERT_EQ(audit.score, static_cast<uint8_t>(99));
    KW_ASSERT(!audit.ok);
    KW_ASSERT_STR_EQ(audit.issues[0].path, "nodes.0.level");
    KW_ASSERT_STR_EQ(audit.issues[0].message, "The root EU must have level L0.");

    // Graph invariants
    auto bad = graph;
    bad.nodes[0].parent_id = "detached";
    bad.nodes[0].rendered = false;
    bad.nodes[0].children_ids.resize(8);
    bad.nodes[0].atom_refs.push_back("missing-atom");
    bad.atoms.narrative.begin()->second.used_by.push_back("missing-eu");
    for (auto& n : bad.nodes) {
        if (n.fsm.has_value() && !n.fsm->transitions.empty()) {
            n.fsm->transitions[0].causal_edge = CausalEdgeType::DrivesScrollProgress;
            break;
        }
    }
    bad.edges[0].source_eu_id = "missing-eu";
    bad.edges[0].target_eu_id = "missing-eu";
    auto issues = bad.validate();
    for (const char* frag : {
        "rootId:", "nodes.0.childrenIds:", "nodes.0.atomRefs.",
        "atoms.narrative.", "causalEdge: Scroll progress",
        "edges.0.sourceEuId:", "edges.0.targetEuId:",
        "flagshipSemantics.slotComposition.0.slotEuId:",
    }) {
        bool found = false;
        for (const auto& s : issues) {
            if (s.find(frag) != std::string::npos) { found = true; break; }
        }
        KW_ASSERT(found);
    }

    // Raw EU names
    auto rn = graph;
    rn.nodes[0].name = "\xEF\xBB\xBF\t";
    rn.nodes[1].name = "\xE4\xB8\xAD\xE6\x96\x87" "eu_L2_toolbar"; // 中文eu_L2_toolbar
    rn.nodes[2].name = "x_eu_L2_toolbar";
    rn.nodes[3].name = "eu_L\xEF\xBC\x92_toolbar"; // fullwidth digit ２
    auto rvs = find_raw_eu_display_name_violations(rn);
    KW_ASSERT_EQ(rvs.size(), static_cast<size_t>(2));
    KW_ASSERT_STR_EQ(rvs[0].eu_id, rn.nodes[0].id);
    KW_ASSERT_STR_EQ(rvs[1].eu_id, rn.nodes[1].id);
}

// ============================================================
// 5. v37 Strict Wire Contract Tests (R01, K02, C01, generated.ts)
// ============================================================

void test_v37_r01_shared_cases() {
    auto root = find_repo_root();
    auto f = read_canonical_json_file(root / "tests" / "v37" / "R01" / "cases.json");
    auto graph_json = read_canonical_json_file(root / "apps" / "workbench" / "templates" / "v34" / "v34-defined-aurora" / "contract.json");
    KW_ASSERT_STR_EQ(hash_canonical_value(graph_json), f["legacyHash"].as_string());
    auto eu = from_json<EUContractGraph>(graph_json);
    KW_ASSERT(eu.validate().empty());

    const auto& ctx = f["scope"];
    v37::Scope scope;
    scope.project_id = ctx["projectId"].as_string();
    scope.revision = ctx["revision"].as_uint64();
    scope.eu = &eu;
    scope.authorize = [&](v37::Purpose p, std::string_view id) {
        const Json* arr = ctx["grants"].get(v37::purpose_name(p));
        if (!arr || !arr->is_array()) return false;
        for (const auto& v : arr->as_array()) {
            if (v.is_string() && v.as_string() == id) return true;
        }
        return false;
    };

    size_t count = 0;
    for (const auto& c : f["cases"].as_array()) {
        std::string kind = c["kind"].as_string();
        Json doc = f["docs"][kind];
        if (const Json* patch = c.get("patch"); patch && patch->is_object()) {
            for (const auto& [path, val] : patch->as_object()) {
                auto [parent_ptr, key] = rsplit_slash(path);
                Json* parent = json_pointer_mut(doc, parent_ptr);
                KW_ASSERT(parent && parent->is_object());
                parent->as_object().insert_or_assign(std::string(key), val);
            }
        }
        if (const Json* rem = c.get("remove"); rem && rem->is_string()) {
            auto [parent_ptr, key] = rsplit_slash(rem->as_string());
            Json* parent = json_pointer_mut(doc, parent_ptr);
            KW_ASSERT(parent && parent->is_object());
            KW_ASSERT(parent->as_object().erase(key));
        }
        std::string raw = kaiwu::contracts::canonical_json(doc);
        if (const Json* raw_ov = c.get("raw"); raw_ov && raw_ov->is_string()) {
            raw = raw_ov->as_string();
        }
        auto actual = v37::replay_wire_record(kind, raw, scope);
        std::string got = actual.is_ok() ? "OK" : actual.error();
        std::string expect = c["expect"].as_string();
        if (got != expect) {
            throw TestFailure("R01 case [" + c["name"].as_string() + "]: got=" + got + " expect=" + expect);
        }
        ++count;
    }
    KW_ASSERT(count >= 60);

    // Legacy EU depth & orphan rejection
    auto check_invalid_eu = [&](const EUContractGraph& g) {
        v37::Scope s = scope;
        s.project_id = g.project_id;
        s.revision = 7;
        s.eu = &g;
        auto res = v37::decode<v37::Project>(dump_json(f["docs"]["Project"]), s);
        KW_ASSERT(!res.is_ok());
        KW_ASSERT_STR_EQ(res.error(), "INVALID_EU");
    };
    auto eu_bad = eu;
    eu_bad.nodes[1].level = EULevel::L5;
    check_invalid_eu(eu_bad);
    eu_bad = eu;
    eu_bad.nodes[0].children_ids.clear();
    check_invalid_eu(eu_bad);

    // Revision successor
    auto before_res = v37::from_wire_json<v37::Identity>(f["docs"]["Project"]["identity"]);
    KW_ASSERT(before_res.is_ok());
    const auto& before = before_res.value();
    for (uint64_t n : {6ULL, 7ULL, 8ULL, 9007199254740992ULL}) {
        auto next = before;
        next.revision = v37::Nat{n};
        KW_ASSERT_EQ(v37::successor(before, next).is_ok(), n == 8ULL);
    }
}

void test_v37_k02_project_reads() {
    auto root = find_repo_root();
    auto graph_json = read_canonical_json_file(root / "apps" / "workbench" / "templates" / "v34" / "v34-defined-aurora" / "contract.json");
    auto eu = from_json<EUContractGraph>(graph_json);
    auto f = read_canonical_json_file(root / "tests" / "v37" / "K02" / "cases.json");

    size_t count = 0;
    for (const auto& c : f["cases"].as_array()) {
        std::string project = c["project"].as_string();
        std::string key = c["doc"].as_string();
        std::string kind = f["kinds"][key].as_string();
        Json doc = f["docs"][key];
        if (const Json* patch = c.get("patch"); patch && patch->is_object()) {
            for (const auto& [k, v] : patch->as_object()) {
                doc.as_object().insert_or_assign(k, v);
            }
        }
        if (const Json* rem = c.get("remove"); rem && rem->is_string()) {
            KW_ASSERT(doc.as_object().erase(rem->as_string()));
        }
        v37::Scope scope;
        scope.project_id = project;
        scope.revision = c.contains("revision") ? c["revision"].as_uint64() : 7ULL;
        scope.eu = &eu;
        scope.authorize = [&](v37::Purpose p, std::string_view id) {
            if (const Json* aa = c.get("allowAll"); aa && aa->is_bool() && aa->as_bool()) {
                return true;
            }
            std::string_view pname = v37::purpose_name(p);
            if (const Json* dn = c.get("deny"); dn && dn->is_string() && dn->as_string() == pname) {
                return false;
            }
            const Json* grants = f["projects"][project].get(pname);
            if (!grants || !grants->is_array()) return false;
            for (const auto& g : grants->as_array()) {
                if (!g.is_string()) continue;
                if (starts_with(pname, "Knowledge")) {
                    const Json& record = f["docs"][g.as_string()];
                    Json pair = Json::array({Json(project), record});
                    if (hash_canonical_value(pair) == id) return true;
                } else {
                    if (g.as_string() == id) return true;
                }
            }
            return false;
        };

        auto actual = v37::replay_wire_record(kind, dump_json(doc), scope);
        std::string got = actual.is_ok() ? "OK" : actual.error();
        std::string expect = c["expect"].as_string();
        if (got != expect) {
            throw TestFailure("K02 case [" + c["name"].as_string() + "]: got=" + got + " expect=" + expect);
        }
        ++count;
    }
    KW_ASSERT(count >= 50);
}

void test_v37_c01_graphic_project_and_b04() {
    auto root = find_repo_root();
    auto r01 = read_canonical_json_file(root / "tests" / "v37" / "R01" / "cases.json");
    auto graph_json = read_canonical_json_file(root / "apps" / "workbench" / "templates" / "v34" / "v34-defined-aurora" / "contract.json");
    auto eu = from_json<EUContractGraph>(graph_json);
    auto k02 = read_canonical_json_file(root / "tests" / "v37" / "K02" / "cases.json");

    Json p = r01["docs"]["Project"];
    Json pin = k02["docs"]["p"];
    p["identity"].as_object().insert_or_assign("inputRoot", pin["inputRoot"]);
    std::string project = eu.project_id;

    auto base_grant = [&](v37::Purpose purp, std::string_view id) {
        if (purp == v37::Purpose::KnowledgePin) {
            return id == hash_canonical_value(Json::array({Json(project), pin}));
        }
        if (purp == v37::Purpose::KnowledgeUse) {
            return id == hash_canonical_value(Json::array({Json(project), pin["uses"][0]}));
        }
        const Json* arr = r01["scope"]["grants"].get(v37::purpose_name(purp));
        if (!arr || !arr->is_array()) return false;
        for (const auto& v : arr->as_array()) {
            if (v.is_string() && v.as_string() == id) return true;
        }
        return false;
    };

    v37::Scope scope{project, 7, base_grant, &eu};

    Json sha = p["assets"][0]["sha256"];
    Json original = Json::object({
        {"identity", p["identity"]},
        {"observations", Json::array({
            Json::object({
                {"id", Json("obs")},
                {"content", Json::object({
                    {"assetId", Json("clip")},
                    {"sourceId", Json("audio")},
                    {"target", Json("event.date")},
                    {"sha256", sha},
                    {"spanUs", Json::array({Json(1), Json(10)})},
                    {"tone", Json("statement")},
                    {"quote", Json("05.29")},
                    {"value", Json("05.29")},
                })},
            }),
        })},
    });

    Json catalog_json = Json::object({
        {"identity", p["identity"]},
        {"pin", pin},
        {"assets", Json::array({
            Json::object({
                {"id", Json("clip")}, {"sha256", sha}, {"bytes", Json(120)},
                {"mime", Json("video/mp4")}, {"sourceRef", Json("origin")},
                {"licenseRef", Json("license")}, {"scope", Json::array({Json("local")})},
            }),
        })},
        {"sources", Json::array({
            Json::object({
                {"id", Json("audio")}, {"assetId", Json("clip")},
                {"track", Json("audio")}, {"permissionRef", Json("permit")},
            }),
        })},
        {"fields", Json::array({
            Json::object({
                {"id", Json("event.date")}, {"objectId", Json("event")},
                {"current", Json("05.28")}, {"allowedValues", Json::null()},
            }),
        })},
        {"receipts", Json::array({
            Json::object({
                {"id", Json("obs")}, {"target", Json("event.date")},
                {"sourceId", Json("audio")}, {"assetId", Json("clip")},
                {"sha256", sha}, {"spanUs", Json::array({Json(0), Json(20)})},
                {"canSuggest", Json(true)}, {"framePtsUs", Json::array()},
                {"hasAudio", Json(true)},
            }),
        })},
    });

    auto cat_res = v37::decode<v37::media_brief::BriefCatalog>(dump_json(catalog_json), scope);
    KW_ASSERT(cat_res.is_ok());
    const auto& catalog = cat_res.value();

    std::string raw_orig = dump_json(original);
    auto brief_res = v37::media_brief::build(raw_orig, catalog, scope);
    KW_ASSERT(brief_res.is_ok());
    const auto& brief = brief_res.value();

    // B04 reopen & forged suggestion rejection
    {
        auto saved_brief = dump_json(v37::media_brief::to_json(brief));
        auto reopened = v37::media_brief::reopen(saved_brief, raw_orig, catalog, scope);
        KW_ASSERT(reopened.is_ok());
        KW_ASSERT(reopened.value() == brief);

        const char* forged = R"({"id":"event.date","objectId":"event","sourceIds":["s"],"current":null,"candidate":"05.26","decision":"confirmed"})";
        auto f_res = v37::replay_wire_record("Suggestion", forged, scope);
        KW_ASSERT(!f_res.is_ok());
        KW_ASSERT_STR_EQ(f_res.error(), "INVALID_WIRE");
    }

    Json business = Json::array({v37::to_json(brief.findings[0].id)});
    Json::Array findings_arr;
    for (const auto& fi : brief.findings) findings_arr.push_back(v37::to_json(fi));
    Json::Array sources_arr;
    for (const auto& sr : brief.sources) sources_arr.push_back(v37::to_json(sr));
    Json::Array unres_arr;
    for (const auto& u : brief.unresolved) unres_arr.push_back(v37::to_json(u));

    p.as_object().insert_or_assign("findings", Json(std::move(findings_arr)));
    p.as_object().insert_or_assign("assets", catalog_json["assets"]);
    p.as_object().insert_or_assign("sources", Json(std::move(sources_arr)));
    p.as_object().insert_or_assign("pinHash", v37::to_json(brief.pin_hash));
    p.as_object().insert_or_assign("unresolved", Json(std::move(unres_arr)));

    Json anchor = p["layers"][1]["euId"];
    Json::Array layers;
    for (int board = 0; board < 2; ++board) {
        std::vector<std::string> ids;
        Json::Array ids_json;
        for (int i = 0; i < 100; ++i) {
            Json l = p["layers"][static_cast<size_t>(i >= 10 ? 1 : 0)];
            std::string id = "draw-" + std::to_string(board) + "-" + std::to_string(i);
            ids.push_back(id);
            ids_json.emplace_back(id);
            l.as_object().insert_or_assign("id", Json(id));
            l.as_object().insert_or_assign("boardId", p["boards"][static_cast<size_t>(board)]["id"]);
            l.as_object().insert_or_assign("order", Json(i));
            if (i > 0) {
                l.as_object().insert_or_assign("parentId", Json(ids[static_cast<size_t>(std::min(i - 1, 9))]));
            }
            if (i >= 10) {
                l.as_object().insert_or_assign("kind", Json(i == 10 ? "text" : "path"));
                l.as_object().insert_or_assign("businessRefs", business);
                l.as_object().insert_or_assign("assetIds", Json::array({Json("clip")}));
            }
            layers.push_back(std::move(l));
        }
        p["boards"][static_cast<size_t>(board)].as_object().insert_or_assign("layerIds", Json(std::move(ids_json)));
    }
    p.as_object().insert_or_assign("layers", Json(std::move(layers)));
    p["timelines"][0]["tracks"][0].as_object().insert_or_assign("target", Json("draw-0-10"));

    Json doc = Json::object({
        {"project", p},
        {"ruleDomain", Json("graphic")},
        {"bindings", Json::array({
            Json::object({
                {"id", Json("event.date")},
                {"objectId", Json("event")},
                {"euId", anchor},
            }),
        })},
    });
    std::vector<v37::FieldBinding> bindings = {
        v37::FieldBinding{v37::Id{"event.date"}, v37::Id{"event"}, v37::Id{anchor.as_string()}},
    };

    KW_ASSERT(!v37::decode<v37::Project>(dump_json(doc), scope).is_ok());
    KW_ASSERT(!v37::decode<v37::GraphicProject>(dump_json(p), scope).is_ok());

    auto c01 = read_canonical_json_file(root / "tests" / "v37" / "C01" / "cases.json");
    size_t count = 0;
    for (const auto& c : c01.as_array()) {
        Json val = doc;
        for (const auto& [ptr, change] : c["patch"].as_object()) {
            Json* target = json_pointer_mut(val, ptr);
            KW_ASSERT(target != nullptr);
            *target = change;
        }
        v37::Scope scoped = scope;
        scoped.authorize = [&](v37::Purpose purp, std::string_view id) {
            if (const Json* dn = c.get("deny"); dn && dn->is_string() && dn->as_string() == v37::purpose_name(purp)) {
                return false;
            }
            return base_grant(purp, id);
        };
        auto res = v37::GraphicProject::reopen_brief(dump_json(val), raw_orig, catalog, bindings, scoped);
        if (res.is_ok()) {
            auto reopened = v37::GraphicProject::reopen_brief(
                dump_json(v37::to_json(res.value())), raw_orig, catalog, bindings, scoped);
            KW_ASSERT(reopened.is_ok());
            KW_ASSERT(res.value() == reopened.value());
            KW_ASSERT_EQ(reopened.value().project.layers.size(), static_cast<size_t>(200));
            KW_ASSERT_STR_EQ(
                hash_canonical_value(v37::to_json(reopened.value())),
                hash_canonical_value(val));
        }
        std::string got = res.is_ok() ? "OK" : res.error();
        std::string expect = c["expect"].as_string();
        if (got != expect) {
            throw TestFailure("C01 case [" + c["name"].as_string() + "]: got=" + got + " expect=" + expect);
        }
        ++count;
    }
    KW_ASSERT(count >= 25);
}

void test_v37_generated_ts_parity() {
    auto root = find_repo_root();
    auto parse_ts_schemas = [](const std::string& content) {
        std::map<std::string, std::set<std::string>> schemas;
        size_t pos = 0;
        while (true) {
            size_t found = content.find("  const ", pos);
            if (found == std::string::npos) break;
            size_t line_end = content.find('\n', found);
            size_t eq = content.find(" = z.object({", found);
            if (eq == std::string::npos) break;
            if (line_end != std::string::npos && eq > line_end) {
                pos = line_end + 1;
                continue;
            }
            std::string name = content.substr(found + 8, eq - (found + 8));
            size_t close = content.find("  }).strict()", eq);
            KW_ASSERT(close != std::string::npos);
            std::string body = content.substr(eq + 13, close - (eq + 13));
            std::set<std::string> fields;
            std::istringstream iss(body);
            std::string line;
            while (std::getline(iss, line)) {
                auto trimmed = trim_ascii(line);
                if (trimmed.empty()) continue;
                size_t colon = trimmed.find(':');
                if (colon != std::string::npos) {
                    fields.insert(trim_ascii(std::string_view(trimmed).substr(0, colon)));
                }
            }
            schemas.emplace(std::move(name), std::move(fields));
            pos = close + 13;
        }
        return schemas;
    };

    auto ts_main = read_file_text(root / "packages" / "core-contracts" / "src" / "v37" / "generated.ts");
    auto ts_brief = read_file_text(root / "packages" / "core-contracts" / "src" / "v37" / "media-brief.generated.ts");
    KW_ASSERT(ts_main.has_value() && ts_brief.has_value());
    auto schemas_main = parse_ts_schemas(*ts_main);
    auto schemas_brief = parse_ts_schemas(*ts_brief);
    KW_ASSERT_EQ(schemas_main.size(), static_cast<size_t>(24));
    KW_ASSERT_EQ(schemas_brief.size(), static_cast<size_t>(8));

    auto keys_of = [](const Json& j) {
        std::set<std::string> out;
        for (const auto& [k, _] : j.as_object()) out.insert(k);
        return out;
    };

    v37::Id id{"id"};
    v37::Hash h{std::string(64, 'a')};
    v37::Time tm{"2026-01-01T00:00:00Z"};
    v37::Nat n{1};
    std::map<std::string, Json> cpp_full;
    { v37::KnowledgeClaim x{}; x.valid_to = tm; x.reviewed_by = id; x.review_ref = id; x.supersedes = id; x.revoked_at = tm; cpp_full["KnowledgeClaim"] = v37::to_json(x); }
    { v37::KnowledgeUse x{}; cpp_full["KnowledgeUse"] = v37::to_json(x); }
    { v37::KnowledgePin x{}; x.parent_pin = h; cpp_full["KnowledgePin"] = v37::to_json(x); }
    { v37::Identity x{}; cpp_full["Identity"] = v37::to_json(x); }
    { v37::Asset x{}; x.retention_until = tm; cpp_full["Asset"] = v37::to_json(x); }
    { v37::Source x{}; x.span_us = std::array<v37::Nat, 2>{n, n}; x.region = std::array<double, 4>{0, 0, 1, 1}; cpp_full["Source"] = v37::to_json(x); }
    { v37::Finding x{}; x.decision_ref = id; cpp_full["Finding"] = v37::to_json(x); }
    { v37::Board x{}; cpp_full["Board"] = v37::to_json(x); }
    { v37::Layer x{}; cpp_full["Layer"] = v37::to_json(x); }
    { v37::Fps x{}; cpp_full["Fps"] = v37::to_json(x); }
    { v37::Key x{}; x.in_tangent = std::array<double, 2>{0, 0}; x.out_tangent = std::array<double, 2>{1, 1}; cpp_full["Key"] = v37::to_json(x); }
    { v37::Track x{}; cpp_full["Track"] = v37::to_json(x); }
    { v37::Marker x{}; x.source_ref = id; cpp_full["Marker"] = v37::to_json(x); }
    { v37::Timeline x{}; cpp_full["Timeline"] = v37::to_json(x); }
    { v37::Project x{}; cpp_full["Project"] = v37::to_json(x); }
    { v37::FieldBinding x{}; cpp_full["FieldBinding"] = v37::to_json(x); }
    { v37::GraphicProject x{}; cpp_full["GraphicProject"] = v37::to_json(x); }
    { v37::Command x{}; x.approval_ref = id; cpp_full["Command"] = v37::to_json(x); }
    { v37::Operation x{}; cpp_full["Operation"] = v37::to_json(x); }
    { v37::Draft x{}; cpp_full["Draft"] = v37::to_json(x); }
    { v37::Reply x{}; cpp_full["Reply"] = v37::to_json(x); }
    { v37::Job x{}; x.provider_id = "p"; x.usage_ref = id; cpp_full["Job"] = v37::to_json(x); }
    { v37::Check x{}; cpp_full["Check"] = v37::to_json(x); }
    { v37::Proof x{}; x.review_ref = id; cpp_full["Proof"] = v37::to_json(x); }
    { v37::media_brief::BusinessField x{}; cpp_full["BusinessField"] = v37::media_brief::to_json(x); }
    { v37::media_brief::MediaContent x{}; x.indices = std::vector<v37::Nat>{n}; x.region = std::array<double, 4>{0, 0, 1, 1}; cpp_full["MediaContent"] = v37::media_brief::to_json(x); }
    { v37::media_brief::Observation x{}; cpp_full["Observation"] = v37::media_brief::to_json(x); }
    { v37::media_brief::BriefRequest x{}; cpp_full["BriefRequest"] = v37::media_brief::to_json(x); }
    { v37::media_brief::BriefReceipt x{}; x.region = std::array<double, 4>{0, 0, 1, 1}; x.opinion = v37::media_brief::MediaContent{}; cpp_full["BriefReceipt"] = v37::media_brief::to_json(x); }
    { v37::media_brief::BriefCatalog x{}; cpp_full["BriefCatalog"] = v37::media_brief::to_json(x); }
    { v37::media_brief::Suggestion x{}; cpp_full["Suggestion"] = v37::media_brief::to_json(x); }
    { v37::media_brief::MediaBrief x{}; cpp_full["MediaBrief"] = v37::media_brief::to_json(x); }

    auto r01 = read_canonical_json_file(root / "tests" / "v37" / "R01" / "cases.json");
    auto graph_json = read_canonical_json_file(root / "apps" / "workbench" / "templates" / "v34" / "v34-defined-aurora" / "contract.json");
    auto eu = from_json<EUContractGraph>(graph_json);
    v37::Scope allow_all{
        r01["scope"]["projectId"].as_string(),
        r01["scope"]["revision"].as_uint64(),
        [](v37::Purpose, std::string_view) { return true; },
        &eu,
    };

    for (const auto& [name, ts_fields] : schemas_main) {
        KW_ASSERT(cpp_full.count(name) != 0);
        KW_ASSERT(keys_of(cpp_full.at(name)) == ts_fields);
        Json mutated = cpp_full.at(name);
        mutated.as_object().insert_or_assign("__unknownField__", Json(1));
        auto res = v37::replay_wire_record(name, dump_json(mutated), allow_all);
        KW_ASSERT(!res.is_ok());
        KW_ASSERT_STR_EQ(res.error(), "INVALID_WIRE");
    }
    for (const auto& [name, ts_fields] : schemas_brief) {
        KW_ASSERT(cpp_full.count(name) != 0);
        KW_ASSERT(keys_of(cpp_full.at(name)) == ts_fields);
        Json mutated = cpp_full.at(name);
        mutated.as_object().insert_or_assign("__unknownField__", Json(1));
        auto res = v37::replay_wire_record(name, dump_json(mutated), allow_all);
        KW_ASSERT(!res.is_ok());
        KW_ASSERT_STR_EQ(res.error(), "INVALID_WIRE");
    }

    // Typed RegistryCatalogSnapshot round-trip on real cpp/assets/registry-catalog.json
    auto catalog_json = read_canonical_json_file(root / "cpp" / "assets" / "registry-catalog.json");
    auto typed_catalog = from_json<RegistryCatalogSnapshot>(catalog_json);
    KW_ASSERT_EQ(typed_catalog.components.size(), static_cast<size_t>(88));
    KW_ASSERT_EQ(typed_catalog.recipes.size(), static_cast<size_t>(2));
    KW_ASSERT_STR_EQ(
        kaiwu::contracts::canonical_json(catalog_json),
        kaiwu::contracts::canonical_json(to_json(typed_catalog)));

    // Protocol messages round-trip
    ParentToPreviewMessage pm;
    pm.type = ParentToPreviewMessage::Type::SetParams;
    pm.rev = "rev-1";
    pm.eu_id = "eu-root";
    pm.params.emplace("blurPx", ParamValue::from_int(12));
    KW_ASSERT(from_json<ParentToPreviewMessage>(to_json(pm)) == pm);

    PreviewToParentMessage rm;
    rm.type = PreviewToParentMessage::Type::RuntimeTelemetry;
    rm.rev = "rev-1";
    rm.active_webgl_contexts = 1;
    rm.scroll_progress = 0.5;
    KW_ASSERT(from_json<PreviewToParentMessage>(to_json(rm)) == rm);
    rm.skin = "linear-obsidian";
    rm.theme = PreviewTheme::Dark;
    KW_ASSERT(from_json<PreviewToParentMessage>(to_json(rm)) == rm);

    std::cout << "  verified 32/32 v37 TS<->C++ schema field parity + RegistryCatalogSnapshot(88) round-trip\n";
}

// ============================================================
// 6. Fonts Tests
// ============================================================

void test_fonts_registry_and_inline() {
    // Unicode ranges & wildcards
    {
        std::vector<uint32_t> pts = {0x20, 0x21, 0x22, 0x301, 0x30f, 0x310, 0x4e00};
        auto hit = intersect_code_points(pts, std::string_view("U+4E00, u+30?, U+20-21"));
        std::vector<uint32_t> expected = {0x20, 0x21, 0x301, 0x30f, 0x4e00};
        KW_ASSERT(hit == expected);
        bool threw = false;
        try { (void)parse_unicode_ranges("U+ZZZ"); } catch (...) { threw = true; }
        KW_ASSERT(threw);
    }

    // Detection & CJK fallback
    {
        using enum KaiwuFontId;
        KW_ASSERT((detect_referenced_font_ids("internals x-Inter JetBrains Mono-more") == std::vector<KaiwuFontId>{Inter, JetBrainsMono}));
        KW_ASSERT((detect_referenced_font_ids("<p>开物</p>") == std::vector<KaiwuFontId>{Inter, JetBrainsMono, NotoSansSc}));
        KW_ASSERT((detect_referenced_font_ids("<p>Noto\xEF\xBB\xBFSerif\tSC / space  GROTESK / Instrument Serif / 汉字</p>")
            == std::vector<KaiwuFontId>{SpaceGrotesk, InstrumentSerif, NotoSerifSc}));
        KW_ASSERT((detect_referenced_font_ids("排版Inter文字") == std::vector<KaiwuFontId>{Inter, NotoSansSc}));
    }

    // Link injection & escaping
    {
        std::string out = inject_fonts_link("<HTML><HEAD></HEAD ></HTML>", "/fonts/local.css?x=1&y=\"<");
        KW_ASSERT_STR_EQ(
            out,
            "<HTML><HEAD><link rel=\"stylesheet\" href=\"/fonts/local.css?x=1&amp;y=&quot;&lt;\" data-kaiwu-fonts=\"link\"></HEAD ></HTML>");
        for (const char* bad : {"https://other", " javascript:alert(1)", "  //other", "/local\\x", "/local\n", "/local\x7f"}) {
            bool threw = false;
            try { (void)inject_fonts_link("<head></head>", bad); } catch (...) { threw = true; }
            KW_ASSERT(threw);
        }
    }

    // Real installed 6 font packages in repo
    auto root = find_repo_root();
    auto registry = FontRegistry::from_repo_root(root);

    auto stylesheet = registry.resolve_font_asset("/fonts/kaiwu-fonts.css");
    KW_ASSERT(stylesheet.has_value());
    std::string css(stylesheet->content.begin(), stylesheet->content.end());
    KW_ASSERT_STR_EQ(stylesheet->content_type, "text/css; charset=utf-8");
    KW_ASSERT_STR_EQ(stylesheet->cache_control, "public, max-age=86400");
    KW_ASSERT_EQ(kaiwu_font_catalog().size(), static_cast<size_t>(6));

    for (const auto& font : kaiwu_font_catalog()) {
        KW_ASSERT(css.find("font-family: '" + std::string(font.family) + "';") != std::string::npos);
        const auto& faces = registry.get_font_faces(font.id);
        KW_ASSERT(!faces.empty());
        std::string path = "/fonts/" + std::string(to_string(font.id)) + "/" + faces[0].filename;
        KW_ASSERT(css.find("url(" + path + ")") != std::string::npos);
        auto asset = registry.resolve_font_asset(path);
        KW_ASSERT(asset.has_value());
        KW_ASSERT_STR_EQ(asset->content_type, "font/woff2");
        KW_ASSERT_STR_EQ(asset->cache_control, "public, max-age=31536000, immutable");
        KW_ASSERT(asset->content.size() >= 4
            && asset->content[0] == 'w' && asset->content[1] == 'O'
            && asset->content[2] == 'F' && asset->content[3] == '2');
    }

    // Local path enforcement
    for (const char* bad_base : {"//elsewhere", "https://elsewhere", "/fonts?q=1", "/font assets", "/\xC3\xA9"}) {
        bool threw = false;
        try { (void)registry.get_fonts_css(bad_base); } catch (...) { threw = true; }
        KW_ASSERT(threw);
    }
    auto custom_css = registry.get_fonts_css("/assets/a.%20_b~c-///");
    KW_ASSERT(custom_css.find("url(/assets/a.%20_b~c-/inter/") != std::string::npos);

    for (const char* bad_asset : {
        "/fonts/inter/../../package.json",
        "/fonts/inter/%2e%2e.woff2",
        "/fonts/inter/..anything.woff2",
        "/fonts/inter/no-such-font.woff2",
        "/fonts/inter/package.json",
        "/fonts/not-a-font/a.woff2",
    }) {
        KW_ASSERT(!registry.resolve_font_asset(bad_asset).has_value());
    }

    // Inline font shards & original WOFF2 bytes match
    std::string html = std::string("<html><head>") + std::string(KAIWU_FONTS_ANCHOR) + "</head><body>开物 + 42</body></html>";
    std::vector<KaiwuFontId> fams = {KaiwuFontId::NotoSansSc, KaiwuFontId::NotoSansSc};
    auto [inlined, stats] = registry.inject_inline_fonts(html, fams);
    KW_ASSERT((stats.families == std::vector<KaiwuFontId>{KaiwuFontId::NotoSansSc}));
    KW_ASSERT(inlined.find("<style data-kaiwu-fonts=\"inline\">") != std::string::npos);
    KW_ASSERT(inlined.find(KAIWU_FONTS_ANCHOR) == std::string::npos);
    const auto& all_faces = registry.get_font_faces(KaiwuFontId::NotoSansSc);
    KW_ASSERT(stats.face_count >= 2 && stats.face_count < all_faces.size());

    size_t pos = 0;
    size_t block_count = 0;
    size_t total = 0;
    while (true) {
        size_t start = stats.css.find("@font-face {", pos);
        if (start == std::string::npos) break;
        size_t end = stats.css.find('}', start);
        KW_ASSERT(end != std::string::npos);
        std::string_view block(stats.css.data() + start, end - start);
        pos = end + 1;
        ++block_count;

        size_t dpos = block.find("data:font/woff2;base64,");
        KW_ASSERT(dpos != std::string_view::npos);
        dpos += 23;
        size_t dend = block.find(')', dpos);
        auto bytes = base64_decode(block.substr(dpos, dend - dpos));
        KW_ASSERT(bytes.has_value());

        size_t ur_pos = block.find("unicode-range: ");
        KW_ASSERT(ur_pos != std::string_view::npos);
        ur_pos += 15;
        size_t ur_end = block.find(';', ur_pos);
        std::string_view ur = block.substr(ur_pos, ur_end - ur_pos);

        const FontFace* matched_face = nullptr;
        for (const auto& f : all_faces) {
            if (f.unicode_range.has_value() && *f.unicode_range == ur) {
                matched_face = &f;
                break;
            }
        }
        KW_ASSERT(matched_face != nullptr);
        auto asset = registry.resolve_font_asset("/fonts/noto-sans-sc/" + matched_face->filename);
        KW_ASSERT(asset.has_value());
        KW_ASSERT(*bytes == asset->content);
        total += bytes->size();
    }
    KW_ASSERT_EQ(block_count, stats.face_count);
    KW_ASSERT_EQ(total, stats.total_bytes);
    // Verify cache hit returns identical result
    KW_ASSERT(stats == registry.build_inline_fonts_style_tag(html, fams));
}

// ============================================================
// 7. Preview Tests
// ============================================================

void test_preview_bridge_and_renderers() {
    constexpr std::string_view kOrigin = "http://127.0.0.1:4360";
    constexpr std::string_view kBridgeAnchor = "<!-- KAIWU_V35_BRIDGE_SCRIPT -->";

    // Bridge modes & escaping
    for (auto mode : {BridgeMode::Full, BridgeMode::Template}) {
        auto script = build_sandbox_bridge_script("rev-</script>", kOrigin, mode);
        KW_ASSERT(script.find("var CURRENT_REV = \"rev-\\u003c/script>\";") != std::string::npos);
        KW_ASSERT(script.find("var PROTO = \"kaiwu-3.6\";") != std::string::npos);
        KW_ASSERT(script.find("event.origin !== CONTROL_ORIGIN") != std::string::npos);
        KW_ASSERT(script.find("window.origin === 'null'") != std::string::npos);
        KW_ASSERT(script.find("attempt < 5") != std::string::npos);
        KW_ASSERT(script.find("channelPort.onmessage") != std::string::npos);
        KW_ASSERT(script.find("CONTROL_ORIGIN,\n        [ch.port2]") != std::string::npos);
        for (const char* msg : {
            "HANDSHAKE_INIT", "HANDSHAKE_ACK", "HIGHLIGHT_EU",
            "SET_SIMULATION", "SELECT_EU", "RUNTIME_TELEMETRY",
        }) {
            KW_ASSERT(script.find(msg) != std::string::npos);
        }
        // Only one closing </script>
        size_t first_close = script.find("</script>");
        KW_ASSERT(first_close != std::string::npos);
        KW_ASSERT(script.find("</script>", first_close + 9) == std::string::npos);
        KW_ASSERT_EQ(script.find("msg.type === 'SET_PARAMS'") != std::string::npos, mode == BridgeMode::Full);
    }
    auto star_script = build_sandbox_bridge_script("rev", "*", BridgeMode::Template);
    KW_ASSERT(star_script.find("var CONTROL_ORIGIN = \"*\"") == std::string::npos);

    // 88 catalog components
    auto root = find_repo_root();
    auto catalog_path = root / "cpp" / "assets" / "registry-catalog.json";
    auto catalog = read_canonical_json_file(catalog_path);
    const auto& components = catalog["components"].as_array();
    const auto& recipes = catalog["recipes"].as_object();
    const auto& styles = catalog["shellStyleBundles"].as_object();
    const auto& ids = catalog["selfContainedShellIds"].as_array();
    KW_ASSERT_STR_EQ(catalog["schemaVersion"].as_string(), "3.6.0");
    KW_ASSERT_STR_EQ(catalog["kaiwuVersion"].as_string(), std::string(KAIWU_VERSION));
    KW_ASSERT_EQ(components.size(), static_cast<size_t>(88));
    KW_ASSERT_EQ(recipes.size(), static_cast<size_t>(2));
    KW_ASSERT_EQ(styles.size(), static_cast<size_t>(31));
    KW_ASSERT_EQ(ids.size(), static_cast<size_t>(31));
    for (const auto& sid : ids) {
        KW_ASSERT(!styles.at(sid.as_string()).as_string().empty());
    }
    for (const auto& manifest : components) {
        auto slug = manifest["slug"].as_string();
        auto version = manifest["version"].as_string();
        auto html = render_component_preview_html(manifest, recipes.at("pro-workbench"), kOrigin, "dark");
        KW_ASSERT(html.find("data-theme=\"dark\"") != std::string::npos);
        KW_ASSERT(html.find("data-eu-id=\"eu-comp-" + slug + "\"") != std::string::npos);
        KW_ASSERT(html.find("var CURRENT_REV = \"comp-" + version + "\";") != std::string::npos);
        for (const auto& ctrl : manifest["controls"].as_array()) {
            KW_ASSERT(html.find("data-param-val=\"" + ctrl["key"].as_string() + "\"") != std::string::npos);
        }
    }

    // Component parameter overrides & explicit revision
    {
        const auto& control = components[0];
        KW_ASSERT_STR_EQ(control["slug"].as_string(), "command-palette");
        JsonObject overrides;
        overrides.insert_or_assign("blurPx", Json(14));
        overrides.insert_or_assign("showShortcuts", Json(false));
        overrides.insert_or_assign("unknown", Json("unused"));
        auto html = render_component_preview_html_with_revision(
            control, recipes.at("pro-workbench"), kOrigin, "light", &overrides, "export-rev");
        KW_ASSERT(html.find("--kw-cmd-blur:14px;") != std::string::npos);
        KW_ASSERT(html.find("data-kaiwu-param=\"showShortcuts\"  aria-label=") != std::string::npos);
        KW_ASSERT(html.find("var CURRENT_REV = \"export-rev\";") != std::string::npos);
        KW_ASSERT(html.find("data-param-val=\"unknown\"") == std::string::npos);
    }

    // Token & Recipe CSS
    {
        Json contract = Json::object({
            {"atoms", Json::object({
                {"layout", Json::object({{"cols", Json::object({{"cssVar", Json("--kw-count")}, {"value", Json(3)}, {"unit", Json::null()}})}})},
                {"surface", Json::object({{"radius", Json::object({{"cssVar", Json("--kw-radius")}, {"value", Json(8.0)}, {"unit", Json("px")}})}})},
                {"motion", Json::object({{"spring", Json::object({{"cssVar", Json("--kw-curve")}, {"value", Json::object({{"stiffness", Json(370)}, {"damping", Json(31)}})}, {"unit", Json("spring")}})}})},
                {"spatial3d", Json::object({{"visible", Json::object({{"cssVar", Json("--kw-visible")}, {"value", Json(true)}})}})},
                {"evidence", Json::object({{"no", Json::object({{"cssVar", Json("--kw-evidence")}, {"value", Json("none")}})}})},
            })},
        });
        auto css = build_token_css(contract, "light");
        for (const char* tok : {
            "--kw-count: 3;",
            "--kw-radius: 8px;",
            "--kw-curve: cubic-bezier(0.22, 1, 0.36, 1);",
            "--kw-visible: 1;",
        }) {
            KW_ASSERT(css.find(tok) != std::string::npos);
        }
        KW_ASSERT(css.find("--kw-evidence") == std::string::npos);

        Json recipe = Json::object({
            {"modes", Json::object({
                {"light", Json::object({{"--kw-bg", Json("#123456")}})},
                {"dark", Json::object({{"--kw-bg", Json("#010203")}})},
            })},
            {"motion", Json::object({
                {"durationFastMs", Json(123)},
                {"easingStandard", Json("ease-out")},
            })},
        });
        auto rcss = build_recipe_css(recipe, "dark");
        KW_ASSERT(starts_with(rcss, ":root {\n  --kw-bg: #010203;"));
        KW_ASSERT(rcss.find("--kw-dur-fast: 123ms;") != std::string::npos);
        KW_ASSERT(rcss.find("[data-kw-mode=\"light\"]") != std::string::npos);
        KW_ASSERT(rcss.find("[data-theme=\"light\"]") != std::string::npos);
        KW_ASSERT(rcss.find("--kw-bg: #123456;") != std::string::npos);
    }

    // Generic contract tree with orphans, cycles & escaping
    {
        Json contract = parse_json(R"({
            "title": "<unsafe>", "revision": "rev-12", "rootId": "root", "nodes": [
                {"id": "grandchild", "parentId": "child"},
                {"id": "child", "name": "<label>", "parentId": "root"},
                {"id": "root", "parentId": null, "childrenIds": ["from-list", "child", "child"]},
                {"id": "from-list"},
                {"id": "orphan-child", "parentId": "orphan"},
                {"id": "orphan", "parentId": "missing"},
                {"id": "cycle-1", "parentId": "cycle-2"},
                {"id": "cycle-2", "parentId": "cycle-1"},
                {"id": "child", "name": "duplicate"}
            ]
        })");
        auto html = render_contract_preview_html(contract, Json::object(), kOrigin, "light", ".probe{color:teal}");
        for (const char* id : {"root", "child", "grandchild", "from-list", "orphan", "orphan-child", "cycle-1", "cycle-2"}) {
            std::string needle = std::string("data-eu-id=\"") + id + "\"";
            size_t first = html.find(needle);
            KW_ASSERT(first != std::string::npos);
            KW_ASSERT(html.find(needle, first + needle.size()) == std::string::npos);
        }
        size_t child_pos = html.find("data-eu-id=\"child\"");
        size_t child_end = html.find("</article>", child_pos);
        KW_ASSERT(html.substr(child_pos, child_end - child_pos).find("data-eu-id=\"grandchild\"") != std::string::npos);
        size_t orphan_pos = html.find("data-eu-id=\"orphan\"");
        size_t orphan_end = html.find("</article>", orphan_pos);
        KW_ASSERT(html.substr(orphan_pos, orphan_end - orphan_pos).find("data-eu-id=\"orphan-child\"") != std::string::npos);
        KW_ASSERT(html.find("&lt;label&gt;") != std::string::npos);
        KW_ASSERT(html.find("<style id=\"kaiwu-patch-eu\">.probe{color:teal}</style>") != std::string::npos);
        KW_ASSERT(html.find("var CURRENT_REV = \"rev-12\";") != std::string::npos);
    }

    // Spatial showcase
    {
        Json contract = Json::object({
            {"projectId", Json("kaiwu-spatial-showcase")},
            {"title", Json("棱镜")},
            {"revision", Json("sp-1")},
        });
        auto html = render_contract_preview_html(contract, Json::object(), kOrigin, "dark");
        KW_ASSERT(html.find("<canvas id=\"kw-prism-canvas\"") != std::string::npos);
        KW_ASSERT(html.find("data-eu-3d-proxy=\"eu-sp-prism-stage\"") != std::string::npos);
        KW_ASSERT(html.find("id=\"kw-prism-fallback\"") != std::string::npos);
    }

    // Legacy template injection (real template untouched on disk + fallback without anchor)
    {
        auto tpl_path = root / "apps" / "workbench" / "templates" / "v34" / "flagship-atelier-os" / "template.html";
        auto before = read_file_text(tpl_path);
        KW_ASSERT(before.has_value());
        auto fonts = FontRegistry::from_repo_root(root);
        auto html = render_legacy_template_html(*before, "template-1", kOrigin, ".probe{color:red}", &fonts);
        KW_ASSERT(html.find(kBridgeAnchor) == std::string::npos);
        KW_ASSERT(html.find(KAIWU_FONTS_ANCHOR) == std::string::npos);
        KW_ASSERT(html.find("href=\"/fonts/kaiwu-fonts.css\" data-kaiwu-fonts=\"link\"") != std::string::npos);
        KW_ASSERT(html.find("<style id=\"kaiwu-patch-eu\">.probe{color:red}</style>") != std::string::npos);
        KW_ASSERT(html.find("var CURRENT_REV = \"template-1\";") != std::string::npos);
        KW_ASSERT_STR_EQ(*before, *read_file_text(tpl_path));

        auto no_anchor = render_legacy_template_html("<HTML><HEAD></HEAD><BODY><p>art</p></BODY></HTML>", "rev", kOrigin);
        KW_ASSERT(no_anchor.find("</script>\n</BODY>") != std::string::npos);
        KW_ASSERT(no_anchor.find("data-kaiwu-fonts=") == std::string::npos);
    }
}

} // namespace

int main() {
    run_test("canonical_numbers_v8_boundaries", test_canonical_numbers_v8_boundaries);
    run_test("canonical_numbers_v8_reference_digest", test_canonical_numbers_v8_reference_digest);
    run_test("canonical_objects_utf16_order", test_canonical_objects_utf16_order);
    run_test("parse_canonical_json_precision_and_malformed", test_parse_canonical_json_precision_and_malformed);
    run_test("project_id_validation", test_project_id_validation);
    run_test("policy_rule_set_rev_matches_node", test_policy_rule_set_rev_matches_node);
    run_test("signing_matches_node_71_byte_hash", test_signing_matches_node_71_byte_hash);
    run_test("trust_root_concurrent_and_repair", test_trust_root_concurrent_and_repair);
    run_test("real_31_templates_contracts_and_semantics", test_real_31_templates_contracts_and_semantics);
    run_test("real_62_witnesses_and_tampering", test_real_62_witnesses_and_tampering);
    run_test("semantic_buckets_and_graph_invariants", test_semantic_buckets_and_graph_invariants);
    run_test("v37_r01_shared_cases", test_v37_r01_shared_cases);
    run_test("v37_k02_project_reads", test_v37_k02_project_reads);
    run_test("v37_c01_graphic_project_and_b04", test_v37_c01_graphic_project_and_b04);
    run_test("v37_generated_ts_parity", test_v37_generated_ts_parity);
    run_test("fonts_registry_and_inline", test_fonts_registry_and_inline);
    run_test("preview_bridge_and_renderers", test_preview_bridge_and_renderers);

    std::cout << "\n=== test_contracts summary: " << g_passed << " passed, " << g_failed << " failed ===\n";
    return g_failed == 0 ? 0 : 1;
}
