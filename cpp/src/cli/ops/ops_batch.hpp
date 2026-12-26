#pragma once

#include "base/json.hpp"
#include "cli/ops/ops_jobs.hpp"
#include "contracts/v37.hpp"

#include <array>
#include <cstdint>
#include <functional>
#include <optional>
#include <string>
#include <vector>

namespace kaiwu::cli::ops {

// Mirrors batch::Brand
struct BatchBrand {
    kaiwu::contracts::v37::Id id;
    kaiwu::contracts::v37::Nat version{0};
    kaiwu::contracts::v37::Id logo_id;
    kaiwu::contracts::v37::Hash logo_hash;
    std::string primary;
    std::string font;
    kaiwu::contracts::v37::Id license_ref;
    double min_width_px = 0.0;
    double clear_space_px = 0.0;

    bool operator==(const BatchBrand& other) const = default;
};

// Mirrors batch::Row
struct BatchRow {
    uint32_t line = 0;
    kaiwu::contracts::v37::Id sku;
    std::string name;
    std::string model;
    std::string date;
    std::string parameter;
    kaiwu::contracts::v37::Id photo_id;
    kaiwu::contracts::v37::Id qr_id;

    bool operator==(const BatchRow& other) const = default;
};

// Mirrors batch::Size
struct BatchSize {
    kaiwu::contracts::v37::Id id;
    uint32_t width = 0;
    uint32_t height = 0;

    bool operator==(const BatchSize& other) const = default;
};

// Mirrors batch::Plan
struct BatchPlan {
    kaiwu::contracts::v37::Id project_id;
    kaiwu::contracts::v37::Nat base_rev{0};
    kaiwu::contracts::v37::Id batch_id;
    kaiwu::contracts::v37::Id source_ref;
    kaiwu::contracts::v37::Id approval_ref;
    BatchBrand brand;
    std::vector<BatchRow> rows;
    std::array<BatchSize, 3> sizes;

    bool operator==(const BatchPlan& other) const = default;
};

// Mirrors batch::Item
struct BatchItem {
    uint32_t line = 0;
    kaiwu::contracts::v37::Id sku;
    BatchSize size;
    kaiwu::contracts::v37::Id request_id;
    uint8_t retries = 0;
    std::string state; // "MISSING_PARAMETER", "QUEUED", "DONE", "RECONCILE"
    std::optional<kaiwu::contracts::v37::Asset> output;
};

kaiwu::base::Json to_json(const BatchBrand& b);
BatchBrand batch_brand_from_json(const kaiwu::base::Json& j);

kaiwu::base::Json to_json(const BatchRow& r);
BatchRow batch_row_from_json(const kaiwu::base::Json& j);

kaiwu::base::Json to_json(const BatchSize& z);
BatchSize batch_size_from_json(const kaiwu::base::Json& j);

kaiwu::base::Json to_json(const BatchPlan& p);
BatchPlan batch_plan_from_json(const kaiwu::base::Json& j);

kaiwu::base::Json to_json(const BatchItem& item);

// Mirrors batch::reopen / samples / run_registered
BatchPlan batch_reopen(
    const StudioLedger& ledger,
    const kaiwu::contracts::v37::Scope& scope,
    const kaiwu::contracts::v37::Id& batch_id);

std::vector<std::vector<uint8_t>> batch_samples(
    const StudioLedger& ledger,
    const kaiwu::contracts::v37::Scope& scope,
    const BatchPlan& plan,
    const std::function<void(const BatchPlan&)>& permit_preview);

std::vector<BatchItem> batch_run_registered(
    StudioLedger& ledger,
    const kaiwu::contracts::v37::Scope& scope,
    const BatchPlan& plan,
    size_t limit,
    const std::function<void(const BatchPlan&)>& authorize,
    const std::function<void(const kaiwu::contracts::v37::Id&, const kaiwu::contracts::v37::Hash*)>& register_fn);

} // namespace kaiwu::cli::ops
