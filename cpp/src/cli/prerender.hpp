#pragma once

#include <string>
#include <string_view>

namespace kaiwu::cli::prerender {

// Renders the single-file HTML in an isolated headless Chromium instance,
// captures the rendered #root innerHTML, and wraps it inside a <noscript>
// snapshot immediately before <div id="root"></div>.
// Throws std::runtime_error on failure or 20s timeout.
std::string render(std::string_view html);

} // namespace kaiwu::cli::prerender
