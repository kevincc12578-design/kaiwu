#pragma once

#include "base/json.hpp"
#include "contracts/v37.hpp"

#include <cstddef>
#include <cstdint>
#include <array>
#include <filesystem>
#include <optional>
#include <string>
#include <string_view>

namespace kaiwu::server {

inline constexpr size_t MAX_BODY_BYTES = 2 * 1024 * 1024;

inline constexpr std::string_view HTML_CONTENT_TYPE = "text/html; charset=utf-8";
inline constexpr std::string_view JSON_CONTENT_TYPE = "application/json; charset=utf-8";
inline constexpr std::string_view TEXT_CONTENT_TYPE = "text/plain; charset=utf-8";

// Generates a 64-character lowercase hex cryptographic session token (32 random bytes).
std::string generate_session_token();

// Constant-time byte comparison when inputs have equal length.
bool constant_time_eq(std::string_view a, std::string_view b) noexcept;
bool constant_time_eq(const uint8_t* a, size_t a_len, const uint8_t* b, size_t b_len) noexcept;

bool is_allowed_control_host(std::string_view host, uint16_t control_port);
bool is_allowed_origin(std::string_view origin, std::string_view control_origin);

std::string inject_index_meta(
    std::string_view html,
    std::string_view session_token,
    std::string_view preview_origin);

// Validates and resolves req_path strictly inside dist_dir; rejects percent-encoding errors,
// backslashes, NUL bytes, drive/colon separators, ".." segments, and symlinks/junctions escaping dist_dir.
std::optional<std::filesystem::path> resolve_safe_static_path(
    const std::filesystem::path& dist_dir,
    std::string_view req_path);

// Validates a raw URL path segment for safe decoding (used before FontRegistry allowlist lookup).
std::optional<std::string> decode_safe_url_path(std::string_view path);

// Private control-plane values. These are never part of studio Command or
// derived from provider output, transcripts, media metadata, or tool arguments.
namespace security {

enum class OutboundOrigin {
    Operator,
    Media,
    Model,
    Automation,
};

inline kaiwu::contracts::v37::Result<void> require_operator(OutboundOrigin origin) {
    if (origin == OutboundOrigin::Operator) {
        return kaiwu::contracts::v37::Result<void>::ok();
    }
    return kaiwu::contracts::v37::Result<void>::err("DENIED");
}

struct Delivery {
    enum class Kind {
        Clip,
        Reference,
        Prompt,
    };

    Kind kind = Kind::Prompt;
    // Clip & Reference
    kaiwu::contracts::v37::Hash source_hash;
    // Clip only
    std::array<kaiwu::contracts::v37::Nat, 2> span_us{
        kaiwu::contracts::v37::Nat{0},
        kaiwu::contracts::v37::Nat{0},
    };
    kaiwu::contracts::v37::Hash clip_hash;
    kaiwu::contracts::v37::Nat quantity{0};
    kaiwu::contracts::v37::Hash parameters_hash;

    static Delivery make_clip(
        kaiwu::contracts::v37::Hash src_hash,
        std::array<kaiwu::contracts::v37::Nat, 2> span,
        kaiwu::contracts::v37::Hash clip,
        kaiwu::contracts::v37::Nat qty,
        kaiwu::contracts::v37::Hash params_hash) {
        Delivery d;
        d.kind = Kind::Clip;
        d.source_hash = std::move(src_hash);
        d.span_us = span;
        d.clip_hash = std::move(clip);
        d.quantity = qty;
        d.parameters_hash = std::move(params_hash);
        return d;
    }

    static Delivery make_reference(kaiwu::contracts::v37::Hash src_hash) {
        Delivery d;
        d.kind = Kind::Reference;
        d.source_hash = std::move(src_hash);
        return d;
    }

    static Delivery make_prompt() {
        Delivery d;
        d.kind = Kind::Prompt;
        return d;
    }

    kaiwu::contracts::v37::Result<void> validate_input(
        const kaiwu::contracts::v37::Scope& scope,
        kaiwu::contracts::v37::Action action,
        const kaiwu::contracts::v37::Asset* asset) const;

    bool operator==(const Delivery& other) const = default;
};

struct OutboundTerms {
    Delivery delivery;
    kaiwu::contracts::v37::Time retention_until;
    kaiwu::contracts::v37::Nat max_cost{0};
    kaiwu::contracts::v37::Nat budget_limit{0};

    kaiwu::contracts::v37::Result<void> validate_grant(
        const kaiwu::contracts::v37::Scope& scope,
        const kaiwu::contracts::v37::Command& command,
        const kaiwu::contracts::v37::Id& scope_ref,
        const kaiwu::contracts::v37::Asset* input) const;

    kaiwu::contracts::v37::Result<void> check_budget(
        uint64_t used,
        std::optional<kaiwu::contracts::v37::Nat> quote) const;

    kaiwu::contracts::v37::Result<void> check_reservation(uint64_t used) const;

    bool operator==(const OutboundTerms& other) const = default;
};

kaiwu::base::Json to_json(const Delivery& d);
kaiwu::base::Json to_json(const OutboundTerms& t);
kaiwu::contracts::v37::Result<Delivery> delivery_from_json(const kaiwu::base::Json& j);
kaiwu::contracts::v37::Result<OutboundTerms> outbound_terms_from_json(const kaiwu::base::Json& j);

} // namespace security
} // namespace kaiwu::server
