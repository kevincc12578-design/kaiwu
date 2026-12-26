#pragma once

#include <array>
#include <cstdint>
#include <optional>
#include <string>
#include <string_view>
#include <utility>
#include <variant>
#include <vector>

#include "base/json.hpp"
#include "contracts/contracts.hpp"
#include "kernel/error.hpp"

namespace kaiwu::kernel {

inline constexpr std::array<std::string_view, 8> GRAPHIC_RULE_IDS = {
    "GD01", "GD02", "GD03", "GD04", "GD05", "GD06", "GD07", "GD08",
};

struct RuleThresholdDefault {
    std::string_view key;
    bool is_flag = false;
    double numeric_value = 0.0;
    bool flag_value = false;

    static constexpr RuleThresholdDefault numeric(std::string_view k, double v) noexcept {
        return RuleThresholdDefault{k, false, v, false};
    }
    static constexpr RuleThresholdDefault flag(std::string_view k, bool v) noexcept {
        return RuleThresholdDefault{k, true, 0.0, v};
    }
};

struct RegisteredRule {
    std::string_view id;
    std::string_view name;
    kaiwu::contracts::RuleDomain domain = kaiwu::contracts::RuleDomain::General;
    kaiwu::contracts::RuleSeverity severity = kaiwu::contracts::RuleSeverity::Blocker;
    bool requires_runtime_observation = false;
    std::vector<std::string_view> required_probes;
    std::vector<RuleThresholdDefault> defaults;

    std::vector<std::string_view> threshold_keys() const {
        std::vector<std::string_view> keys;
        keys.reserve(defaults.size());
        for (const auto& d : defaults) {
            keys.push_back(d.key);
        }
        return keys;
    }
};

const std::vector<RegisteredRule>& all_rules();

std::vector<std::string> active_rule_ids(const kaiwu::contracts::EUContractGraph& contract);

using kaiwu::contracts::compute_rule_set_rev;

std::string compute_locked_digest(const kaiwu::contracts::EUContractGraph& contract);

std::vector<std::string_view> defensive_microcopy_hits(
    const std::vector<std::string>& text_blocks);

std::vector<std::string_view> defensive_microcopy_hits(
    const std::vector<std::string_view>& text_blocks);

std::optional<std::string> protected_baseline_for_proof(
    const std::vector<kaiwu::contracts::RuleEvaluationResult>& results);

std::vector<kaiwu::contracts::RuleEvaluationResult> evaluate_rules(
    const kaiwu::contracts::EUContractGraph& contract,
    const kaiwu::contracts::RuntimeObservation* observation,
    const kaiwu::contracts::KaiwuPolicy& policy,
    std::optional<std::string_view> expected_base_locked_digest,
    std::string_view observation_gap);

// --- Studio v3.7 Graphic Design Rules (GD01..GD08, E06) ---
namespace graphic {

using Rect = std::array<double, 4>;

struct Layout {
    kaiwu::contracts::v37::Hash font_hash;
    std::vector<std::string> lines;
    bool vertical = false;

    bool operator==(const Layout& other) const = default;
};

struct Lock {
    kaiwu::contracts::v37::Hash locked;
    std::array<double, 6> matrix{1.0, 0.0, 0.0, 1.0, 0.0, 0.0};
    Rect bounds{0.0, 0.0, 0.0, 0.0};

    bool operator==(const Lock& other) const = default;
};

struct Logo {
    kaiwu::contracts::v37::Id id;
    kaiwu::contracts::v37::Nat version;
    kaiwu::contracts::v37::Id logo_id;
    kaiwu::contracts::v37::Hash logo_hash;
    std::array<uint8_t, 3> primary{0, 0, 0};

    bool operator==(const Logo& other) const = default;
};

struct Brand {
    Logo logo;
    double min_width_px = 0.0;
    double clear_space_px = 0.0;

    bool operator==(const Brand& other) const = default;
};

struct Page {
    Rect trim{0.0, 0.0, 0.0, 0.0};
    std::array<double, 4> bleed{0.0, 0.0, 0.0, 0.0};
    std::array<double, 4> safe{0.0, 0.0, 0.0, 0.0};
    Rect crop{0.0, 0.0, 0.0, 0.0};
    kaiwu::contracts::v37::Hash icc;
    kaiwu::contracts::v37::Hash embedded_fonts;

    bool operator==(const Page& other) const = default;
};

struct RequirementBounds {
    Rect safe{0.0, 0.0, 0.0, 0.0};
    std::optional<Rect> background_bleed;
};
struct RequirementText {
    Layout layout;
};
struct RequirementProtected {
    Lock lock;
    std::optional<Brand> brand;
};
struct RequirementImage {
    kaiwu::contracts::v37::Hash original;
    double min_ppi = 0.0;
};
struct RequirementField {
    std::string value;
};
struct RequirementQr {
    std::string target;
    bool print = false;
};
struct RequirementPrint {
    Page page;
};
struct RequirementOffline {
    kaiwu::contracts::v37::Hash archive;
    kaiwu::contracts::v37::Hash rgba;
};

struct Requirement {
    using Variant = std::variant<
        RequirementBounds,
        RequirementText,
        RequirementProtected,
        RequirementImage,
        RequirementField,
        RequirementQr,
        RequirementPrint,
        RequirementOffline>;
    Variant data;

    static Requirement bounds(Rect safe, std::optional<Rect> background_bleed = std::nullopt) {
        return Requirement{RequirementBounds{safe, background_bleed}};
    }
    static Requirement text(Layout layout) {
        return Requirement{RequirementText{std::move(layout)}};
    }
    static Requirement protected_item(Lock lock, std::optional<Brand> brand = std::nullopt) {
        return Requirement{RequirementProtected{std::move(lock), std::move(brand)}};
    }
    static Requirement image(kaiwu::contracts::v37::Hash original, double min_ppi) {
        return Requirement{RequirementImage{std::move(original), min_ppi}};
    }
    static Requirement field(std::string value) {
        return Requirement{RequirementField{std::move(value)}};
    }
    static Requirement qr(std::string target, bool print) {
        return Requirement{RequirementQr{std::move(target), print}};
    }
    static Requirement print(Page page) {
        return Requirement{RequirementPrint{std::move(page)}};
    }
    static Requirement offline(kaiwu::contracts::v37::Hash archive, kaiwu::contracts::v37::Hash rgba) {
        return Requirement{RequirementOffline{std::move(archive), std::move(rgba)}};
    }

    size_t index() const noexcept { return data.index(); }
    std::string_view id() const noexcept { return GRAPHIC_RULE_IDS[data.index()]; }
};

struct MeasurementBounds {
    Rect visible{0.0, 0.0, 0.0, 0.0};
    uint32_t occluded_px = 0;
};
struct MeasurementText {
    Layout layout;
    uint32_t missing_glyphs = 0;
    uint32_t clipped_glyphs = 0;
};
struct MeasurementProtected {
    Lock lock;
    std::optional<std::pair<Logo, double>> logo;
};
struct MeasurementImage {
    kaiwu::contracts::v37::Hash original;
    std::array<uint32_t, 2> pixels{0, 0};
    std::array<double, 2> inches{0.0, 0.0};
};
struct MeasurementField {
    std::string value;
};
struct MeasurementQr {
    std::string decoded;
    std::optional<std::string> paper;
};
struct MeasurementPrint {
    Page page;
    std::optional<kaiwu::contracts::v37::Id> signed_sample;
};
struct MeasurementOffline {
    kaiwu::contracts::v37::Hash archive;
    kaiwu::contracts::v37::Hash rebuilt_rgba;
    uint32_t external_refs = 0;
};
struct MeasurementBrokenLink {};
struct MeasurementEnvironment {};

struct Measurement {
    using Variant = std::variant<
        MeasurementBounds,
        MeasurementText,
        MeasurementProtected,
        MeasurementImage,
        MeasurementField,
        MeasurementQr,
        MeasurementPrint,
        MeasurementOffline,
        MeasurementBrokenLink,
        MeasurementEnvironment>;
    Variant data;

    static Measurement bounds(Rect visible, uint32_t occluded_px) {
        return Measurement{MeasurementBounds{visible, occluded_px}};
    }
    static Measurement text(Layout layout, uint32_t missing_glyphs, uint32_t clipped_glyphs) {
        return Measurement{MeasurementText{std::move(layout), missing_glyphs, clipped_glyphs}};
    }
    static Measurement protected_item(Lock lock, std::optional<std::pair<Logo, double>> logo = std::nullopt) {
        return Measurement{MeasurementProtected{std::move(lock), std::move(logo)}};
    }
    static Measurement image(kaiwu::contracts::v37::Hash original,
                             std::array<uint32_t, 2> pixels,
                             std::array<double, 2> inches) {
        return Measurement{MeasurementImage{std::move(original), pixels, inches}};
    }
    static Measurement field(std::string value) {
        return Measurement{MeasurementField{std::move(value)}};
    }
    static Measurement qr(std::string decoded, std::optional<std::string> paper = std::nullopt) {
        return Measurement{MeasurementQr{std::move(decoded), std::move(paper)}};
    }
    static Measurement print(Page page, std::optional<kaiwu::contracts::v37::Id> signed_sample) {
        return Measurement{MeasurementPrint{std::move(page), std::move(signed_sample)}};
    }
    static Measurement offline(kaiwu::contracts::v37::Hash archive,
                               kaiwu::contracts::v37::Hash rebuilt_rgba,
                               uint32_t external_refs) {
        return Measurement{MeasurementOffline{std::move(archive), std::move(rebuilt_rgba), external_refs}};
    }
    static Measurement broken_link() { return Measurement{MeasurementBrokenLink{}}; }
    static Measurement environment() { return Measurement{MeasurementEnvironment{}}; }
};

struct Binding {
    kaiwu::contracts::v37::Id project_id;
    kaiwu::contracts::v37::Id board_id;
    kaiwu::contracts::v37::Nat revision;
    kaiwu::contracts::v37::Hash pin_hash;
    kaiwu::contracts::v37::Nat epoch;
    kaiwu::contracts::v37::Hash validator_hash;
    kaiwu::contracts::v37::Hash output_hash;
    std::string mime;
    uint32_t width = 0;
    uint32_t height = 0;

    bool operator==(const Binding& other) const = default;
};

struct Plan {
    Binding binding;
    kaiwu::contracts::v37::Hash environment_hash;
    std::vector<std::pair<kaiwu::contracts::v37::Id, Requirement>> targets;

    kaiwu::contracts::v37::Result<kaiwu::contracts::v37::Id> decision_id() const;
};

struct Readback {
    std::optional<int32_t> exit_code;
    kaiwu::base::Json reply;

    static Readback from_process(std::optional<int32_t> exit_code, std::string_view stdout_bytes);
    kaiwu::contracts::v37::Result<kaiwu::contracts::v37::Hash> pixels(const Binding& b) const;
};

struct ProbeObservation {
    std::string rule_id;
    kaiwu::contracts::v37::Id target_id;
    Measurement measurement;
};

struct Observations {
    Binding binding;
    kaiwu::contracts::v37::Hash environment_hash;
    Readback readback;
    std::vector<ProbeObservation> probes;

    kaiwu::contracts::v37::Result<kaiwu::contracts::v37::Id> evidence_id(const Plan& plan) const;
};

kaiwu::base::Json to_json(const Layout& v);
kaiwu::base::Json to_json(const Lock& v);
kaiwu::base::Json to_json(const Logo& v);
kaiwu::base::Json to_json(const Brand& v);
kaiwu::base::Json to_json(const Page& v);
kaiwu::base::Json to_json(const Requirement& v);
kaiwu::base::Json to_json(const Measurement& v);
kaiwu::base::Json to_json(const Binding& v);
kaiwu::base::Json to_json(const Plan& v);
kaiwu::base::Json to_json(const Readback& v);
kaiwu::base::Json to_json(const Observations& v);

kaiwu::contracts::v37::Result<void> compare(const Requirement& expected, const Measurement& actual);

kaiwu::contracts::v37::Result<kaiwu::contracts::v37::Proof> verify_graphic(
    const kaiwu::contracts::v37::Scope& scope,
    const Plan& plan,
    const Observations* observations);

} // namespace graphic

} // namespace kaiwu::kernel
