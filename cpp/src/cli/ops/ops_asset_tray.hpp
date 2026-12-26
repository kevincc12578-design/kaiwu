#pragma once

#include "base/json.hpp"
#include "cli/ops/ops_asset_store.hpp"
#include "cli/ops/ops_jobs.hpp"
#include "contracts/v37.hpp"

#include <cstdint>
#include <filesystem>
#include <functional>
#include <optional>
#include <utility>
#include <vector>

namespace kaiwu::cli::ops {

// Mirrors asset_tray::Selection
struct TraySelection {
    kaiwu::contracts::v37::Id project_id;
    kaiwu::contracts::v37::Nat base_rev{0};
    kaiwu::contracts::v37::Id request_id;
    kaiwu::contracts::v37::Asset asset;
    uint32_t width = 0;
    uint32_t height = 0;
    std::optional<kaiwu::contracts::v37::Id> replaces;

    bool operator==(const TraySelection& other) const = default;
};

// Mirrors asset_tray::Version
struct TrayVersion {
    TraySelection selection;
    kaiwu::contracts::v37::Id approval_ref;

    bool operator==(const TrayVersion& other) const = default;
};

// Mirrors asset_tray::Preview (never deserialized from client).
class TrayPreview {
public:
    const TraySelection& selection() const noexcept { return selection_; }

private:
    friend class AssetTray;
    explicit TrayPreview(TraySelection sel) : selection_(std::move(sel)) {}
    TraySelection selection_;
};

kaiwu::base::Json to_json(const TraySelection& s);
TraySelection tray_selection_from_json(const kaiwu::base::Json& j);

kaiwu::base::Json to_json(const TrayVersion& v);
TrayVersion tray_version_from_json(const kaiwu::base::Json& j);

// Mirrors asset_tray::permitted(scope, asset)
void asset_tray_permitted(
    const kaiwu::contracts::v37::Scope& scope,
    const kaiwu::contracts::v37::Asset& asset);

// Mirrors asset_tray::Tray
class AssetTray {
public:
    AssetTray() = default;
    ~AssetTray() = default;
    AssetTray(const AssetTray&) = delete;
    AssetTray& operator=(const AssetTray&) = delete;
    AssetTray(AssetTray&&) noexcept = default;
    AssetTray& operator=(AssetTray&&) noexcept = default;

    static AssetTray open(const std::filesystem::path& service_root);

    std::vector<TrayVersion> list(const kaiwu::contracts::v37::Scope& scope) const;

    std::vector<uint8_t> read(
        const kaiwu::contracts::v37::Scope& scope,
        const kaiwu::contracts::v37::Id& asset_id) const;

    std::pair<TrayPreview, std::vector<uint8_t>> preview(
        const StudioLedger& ledger,
        const kaiwu::contracts::v37::Scope& scope,
        const kaiwu::contracts::v37::Id& request_id,
        const kaiwu::contracts::v37::Id& output_id,
        std::optional<kaiwu::contracts::v37::Id> replaces) const;

    TrayVersion confirm(
        const StudioLedger& ledger,
        const kaiwu::contracts::v37::Scope& scope,
        const TrayPreview& preview,
        const std::function<kaiwu::contracts::v37::Id(const TraySelection&)>& approval);

private:
    std::vector<TrayVersion> load() const;

    AssetStore store_;
};

} // namespace kaiwu::cli::ops
