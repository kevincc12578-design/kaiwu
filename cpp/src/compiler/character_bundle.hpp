#pragma once

#include <chrono>
#include <cstdint>
#include <functional>
#include <map>
#include <optional>
#include <string>
#include <string_view>
#include <vector>

#include "base/json.hpp"
#include "contracts/v37.hpp"

namespace kaiwu::compiler::character_bundle {

enum class Channel {
    LocalDemo,
    OfflineDelivery,
};

enum class Route {
    Source,
    Static,
    Cubism,
};

enum class Role {
    Source,
    Still,
    Captions,
    Copy,
    Performance,
    Voice,
    Material,
    Model,
    Texture,
    Sound,
    Sdk,
    Core,
};

std::string_view to_string(Channel c);
std::string_view to_string(Route r);
std::string_view to_string(Role r);
std::string_view role_usage(Role r);
std::optional<std::string_view> role_cubism_kind(Role r);

struct Item {
    std::string path;
    Role role = Role::Source;
    kaiwu::contracts::v37::Id source_ref;
    kaiwu::contracts::v37::Id license_ref;
    kaiwu::contracts::v37::Hash sha256;
    kaiwu::contracts::v37::Nat bytes;

    bool operator==(const Item& other) const = default;
};

struct Manifest {
    kaiwu::contracts::v37::Identity identity;
    Channel channel = Channel::LocalDemo;
    kaiwu::contracts::v37::Id recipient;
    Route route = Route::Source;
    std::string entry;
    std::vector<Item> files;

    bool operator==(const Manifest& other) const = default;

    static kaiwu::contracts::v37::Result<Manifest> verify(
        const uint8_t* raw,
        size_t raw_len,
        const struct Review& review,
        const std::map<std::string, std::vector<uint8_t>>& store);
};

struct Grant {
    Item item;
    std::string usage;
    kaiwu::contracts::v37::Id review_ref;
    std::chrono::system_clock::time_point valid_from;
    std::chrono::system_clock::time_point valid_to;
};

struct Review {
    const kaiwu::contracts::v37::Identity* identity = nullptr;
    std::string_view manifest_sha256;
    Channel channel = Channel::LocalDemo;
    std::string_view recipient;
    Route route = Route::Source;
    std::function<kaiwu::contracts::v37::Result<Grant>(std::string_view)> resolve;

    kaiwu::contracts::v37::Result<void> permit(const Item& item) const;
};

using Store = std::map<std::string, std::vector<uint8_t>>;

kaiwu::base::Json to_json(Channel c);
kaiwu::base::Json to_json(Route r);
kaiwu::base::Json to_json(Role r);
kaiwu::base::Json to_json(const Item& v);
kaiwu::base::Json to_json(const Manifest& v);

} // namespace kaiwu::compiler::character_bundle
