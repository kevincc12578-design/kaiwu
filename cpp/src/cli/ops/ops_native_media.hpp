#pragma once

#include "cli/ops/ops_jobs.hpp"
#include "contracts/v37.hpp"
#include "server/security.hpp"

#include <array>
#include <cstdint>
#include <filesystem>
#include <optional>
#include <string>
#include <utility>
#include <vector>

namespace kaiwu::cli::ops {

// Mirrors native_media::Review
struct MediaReview {
    kaiwu::contracts::v37::media_brief::BusinessField field;
    std::optional<kaiwu::contracts::v37::Source> picture;
    std::optional<kaiwu::contracts::v37::Source> sound;
    std::array<kaiwu::contracts::v37::Nat, 2> span{
        kaiwu::contracts::v37::Nat{0},
        kaiwu::contracts::v37::Nat{0},
    };
    uint8_t rounds = 1;

    void check(const kaiwu::contracts::v37::Scope& scope) const;
};

// Mirrors native_media::Prepared
class MediaPrepared {
public:
    kaiwu::server::security::Delivery delivery() const { return delivery_; }
    kaiwu::contracts::v37::Hash payload_ref() const;
    const std::vector<uint8_t>& preview() const noexcept { return data_; }

private:
    friend MediaPrepared media_prepare(
        const StudioLedger&,
        const kaiwu::contracts::v37::Scope&,
        const std::filesystem::path&,
        MediaReview);
    friend JobRecord media_send(
        StudioLedger&,
        kaiwu::server::security::OutboundOrigin,
        const kaiwu::contracts::v37::Scope&,
        const JobRequest&,
        const MediaPrepared&,
        const struct MediaAccount&);

    MediaReview review_;
    kaiwu::contracts::v37::Asset asset_;
    std::vector<uint8_t> data_;
    uint16_t rotation_ = 0;
    kaiwu::server::security::Delivery delivery_;
};

// Mirrors native_media::Account
struct MediaAccount {
    kaiwu::contracts::v37::Id id;
    std::filesystem::path python;
    std::string bearer;
    std::optional<kaiwu::contracts::v37::Nat> quote;
};

MediaPrepared media_prepare(
    const StudioLedger& ledger,
    const kaiwu::contracts::v37::Scope& scope,
    const std::filesystem::path& python,
    MediaReview review);

JobRecord media_send(
    StudioLedger& ledger,
    kaiwu::server::security::OutboundOrigin origin,
    const kaiwu::contracts::v37::Scope& scope,
    const JobRequest& req,
    const MediaPrepared& prepared,
    const MediaAccount& account);

std::pair<
    std::vector<kaiwu::contracts::v37::media_brief::Observation>,
    std::vector<kaiwu::contracts::v37::media_brief::BriefReceipt>>
media_reopen(
    const StudioLedger& ledger,
    const kaiwu::contracts::v37::Scope& scope,
    const JobRequest& req);

} // namespace kaiwu::cli::ops
