#pragma once

#include <cstdint>
#include <filesystem>
#include <memory>
#include <optional>
#include <string>
#include <string_view>
#include <vector>

#include "base/json.hpp"
#include "contracts/contracts.hpp"
#include "kernel/error.hpp"

namespace kaiwu::kernel {

struct PatchOutput;

class RevisionWriteGuard {
public:
    ~RevisionWriteGuard();
    RevisionWriteGuard(const RevisionWriteGuard&) = delete;
    RevisionWriteGuard& operator=(const RevisionWriteGuard&) = delete;
    RevisionWriteGuard(RevisionWriteGuard&&) noexcept;
    RevisionWriteGuard& operator=(RevisionWriteGuard&&) noexcept;

    const std::filesystem::path& project() const noexcept;
    void ensure_owned() const;

    static RevisionWriteGuard acquire(std::filesystem::path project);

private:
    struct Impl;
    explicit RevisionWriteGuard(std::unique_ptr<Impl> impl);
    std::unique_ptr<Impl> impl_;
};

struct ProjectSummary {
    std::string project_id;
    std::string title;
    std::string revision;
    kaiwu::contracts::BranchId primary_branch = kaiwu::contracts::BranchId::AppWorkbench;
    std::vector<kaiwu::contracts::DomainId> active_domains;
    kaiwu::contracts::AdmissionStatus admission = kaiwu::contracts::AdmissionStatus::Blocked;
    uint64_t open_assumptions = 0;
    std::string updated_at;
    std::optional<std::string> content_digest;
    kaiwu::contracts::EngineeringVerdict engineering = kaiwu::contracts::EngineeringVerdict::Unknown;
    kaiwu::contracts::VisualReviewStatus visual = kaiwu::contracts::VisualReviewStatus::Pending;
    kaiwu::contracts::KaiwuPermissions permissions;
    kaiwu::contracts::PolicyId policy_id = kaiwu::contracts::PolicyId::StandardV36;

    bool operator==(const ProjectSummary& other) const = default;
};

struct LatestRevision {
    kaiwu::contracts::EUContractGraph contract;
    std::optional<kaiwu::contracts::ScopedProofWitness> witness;
    std::optional<kaiwu::contracts::VisualReviewRecord> visual_review;

    bool operator==(const LatestRevision& other) const = default;
};

struct SavedObservation {
    std::string observation_hash;
    std::filesystem::path path;

    bool operator==(const SavedObservation& other) const = default;
};

kaiwu::base::Json to_json(const ProjectSummary& v);
kaiwu::base::Json to_json(const LatestRevision& v);
kaiwu::base::Json to_json(const SavedObservation& v);
ProjectSummary project_summary_from_json(const kaiwu::base::Json& j);
LatestRevision latest_revision_from_json(const kaiwu::base::Json& j);

namespace detail {
struct StoreIndex {
    ProjectSummary summary;
    std::string contract_hash;
    std::optional<std::string> witness_hash;
    std::optional<std::string> witness_invalidation_reason;
    std::optional<kaiwu::contracts::VisualReviewRecord> visual_review;
};

std::optional<kaiwu::contracts::RuntimeObservation> read_observation_from_project(
    const std::filesystem::path& project,
    std::string_view hash);

void publish_witness(
    const RevisionWriteGuard& guard,
    StoreIndex index,
    const kaiwu::contracts::ScopedProofWitness& witness,
    std::optional<kaiwu::contracts::VisualReviewRecord> review,
    std::string_view updated_at);

void publish_contract(
    const RevisionWriteGuard& guard,
    const kaiwu::contracts::EUContractGraph& contract,
    const StoreIndex* previous,
    const kaiwu::contracts::ScopedProofWitness* witness,
    std::optional<kaiwu::contracts::VisualReviewRecord> review,
    std::string_view updated_at);
} // namespace detail

class RevisionStore {
public:
    explicit RevisionStore(std::filesystem::path root) : root_(std::move(root)) {}

    const std::filesystem::path& root() const noexcept { return root_; }

    RevisionWriteGuard lock_project(std::string_view project_id) const;
    std::vector<ProjectSummary> list_summaries() const;
    std::optional<LatestRevision> get_latest(std::string_view project_id) const;

    std::string save_contract_atomic(
        const kaiwu::contracts::EUContractGraph& contract,
        std::optional<std::string_view> expected_base = std::nullopt) const;

    kaiwu::contracts::EUContractGraph save_patch_atomic(const PatchOutput& patch) const;

    void save_witness_atomic(const kaiwu::contracts::ScopedProofWitness& witness) const;

    SavedObservation save_observation_atomic(
        std::string_view project_id,
        const kaiwu::contracts::RuntimeObservation& observation) const;

    std::optional<kaiwu::contracts::RuntimeObservation> read_observation_by_hash(
        std::string_view project_id,
        std::string_view observation_hash) const;

    void save_content_digest(std::string_view project_id, std::string_view digest) const;
    void invalidate_witness_atomic(std::string_view project_id, std::string_view reason) const;

    std::string write_scoped_css(std::string_view css) const;
    std::optional<std::string> read_scoped_css(std::string_view digest) const;
    std::optional<std::string> read_contract_scoped_css(
        const kaiwu::contracts::EUContractGraph& contract) const;
    std::string bind_scoped_css(
        kaiwu::contracts::EUContractGraph& contract,
        std::string_view css) const;

    struct CurrentSnapshot {
        RevisionWriteGuard guard;
        detail::StoreIndex index;
        LatestRevision latest;
    };
    CurrentSnapshot current(std::string_view project_id, std::string_view expected) const;

private:
    std::filesystem::path project_path(std::string_view project_id) const;
    std::filesystem::path scoped_css_path(std::string_view digest) const;

    std::filesystem::path root_;
};

} // namespace kaiwu::kernel
