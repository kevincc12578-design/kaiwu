#pragma once

#include "project/project_internal.hpp"

#include <cstddef>
#include <cstdint>
#include <string_view>
#include <utility>
#include <vector>

namespace kaiwu::project::detail::authoring {

inline constexpr std::string_view ROOT = "eu.manual.poster.v1";
inline constexpr std::string_view TITLE = "event.title";
inline constexpr std::string_view DATE = "event.date";
inline constexpr std::string_view SHAPE = "accent";
inline constexpr std::string_view PRODUCT = "product.hero";
inline constexpr std::string_view MARK = "brand.mark";
inline constexpr std::string_view BOOTH = "event.booth";
inline constexpr Actor W = Actor::Workbench;

using detail::contains_action;
using detail::contains_id;
using detail::is_valid_utf8;
using detail::make_id;
using detail::make_ids;

v37::Result<void> validate_text(std::string_view s, size_t max_chars);
v37::Result<const v37::Layer*> find_layer(const GraphicSnapshot& s, std::string_view key);
v37::Result<const std::vector<uint8_t>*> layer_bytes(const GraphicSnapshot& s, std::string_view key);
v37::Result<std::string_view> layer_value(const GraphicSnapshot& s, std::string_view key);
v37::Result<std::pair<const History*, const GraphicSnapshot*>> check_local(
    const State& state,
    v37::Rev base,
    const v37::Time& now);

} // namespace kaiwu::project::detail::authoring
