#pragma once

#include "cli/ops/ops_jobs.hpp"
#include "contracts/v37.hpp"

#include <array>
#include <cstdint>
#include <filesystem>
#include <optional>
#include <string>
#include <vector>

namespace kaiwu::cli::ops {

// Mirrors gflow_layers::Grant
struct LayersGrant {
    kaiwu::contracts::v37::Id source;
    kaiwu::contracts::v37::Id approval;
    kaiwu::contracts::v37::Id usage_scope;
    kaiwu::contracts::v37::Hash manifest_hash;
};

// Mirrors gflow_layers::Input
struct LayersInput {
    bool is_directory = true;
    std::filesystem::path directory;
    const JobRequest* received_request = nullptr;
    const uint8_t* received_manifest_bytes = nullptr;
    size_t received_manifest_len = 0;

    static LayersInput from_directory(std::filesystem::path dir) {
        LayersInput i;
        i.is_directory = true;
        i.directory = std::move(dir);
        return i;
    }

    static LayersInput from_received(const JobRequest* req, const uint8_t* data, size_t len) {
        LayersInput i;
        i.is_directory = false;
        i.received_request = req;
        i.received_manifest_bytes = data;
        i.received_manifest_len = len;
        return i;
    }
};

// Mirrors gflow_layers::Plane
struct LayerPlane {
    kaiwu::contracts::v37::Asset asset;
    std::vector<uint8_t> png;
    // Nonzero-alpha bounds [left, top, right exclusive, bottom exclusive].
    std::array<uint32_t, 4> bounds{0, 0, 0, 0};
};

// Mirrors gflow_layers::Comparison
struct LayersComparison {
    std::array<uint32_t, 2> size{0, 0};
    std::vector<LayerPlane> layers;
    std::vector<uint8_t> composite_rgba;
    std::vector<uint8_t> review_rgba;
    size_t changed = 0;
    size_t occluded = 0;
};

// Mirrors gflow_layers::Preview
struct LayersPreview {
    kaiwu::contracts::v37::Asset original;
    std::vector<uint8_t> original_png;
    std::optional<LayersComparison> split;
    std::string split_error; // Non-empty when split failed (original stays available)
};

// Mirrors gflow_layers::import_layers
LayersPreview import_layers(
    const StudioLedger& ledger,
    const kaiwu::contracts::v37::Scope& scope,
    const LayersGrant& grant,
    const LayersInput& input);

} // namespace kaiwu::cli::ops
