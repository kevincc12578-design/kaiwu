#pragma once

#include "base/json.hpp"
#include "contracts/contract.hpp"
#include "contracts/witness.hpp"
#include "verifier/cdp.hpp"

#include <array>
#include <string>
#include <string_view>
#include <vector>

namespace kaiwu::verifier::interactions {

class Element {
public:
    static Element expression(std::string expr);
    static Element bound(std::string_view id);

    Element preferred(std::string_view selectors, bool fallback) const;
    Element with_selector(std::string_view selectors) const;
    Element nth(std::string_view selector, size_t index) const;

    kaiwu::base::Json eval(Cdp& page, std::string_view fn_src, const kaiwu::base::Json& args_array) const;
    bool exists(Cdp& page) const;
    void focus(Cdp& page) const;
    void scroll_into_view(Cdp& page) const;
    std::array<double, 2> point(Cdp& page) const;
    std::array<double, 2> hover(Cdp& page) const;
    void click(Cdp& page) const;
    void fill(Cdp& page, std::string_view value) const;

    const std::string& expr() const noexcept { return expr_; }

private:
    explicit Element(std::string expr) : expr_(std::move(expr)) {}
    std::string expr_;
};

// Pure key chord -> [keyDown/rawKeyDown, keyUp] CDP Input.dispatchKeyEvent payloads.
std::array<kaiwu::base::Json, 2> key_events(std::string_view chord);

void press(Cdp& page, std::string_view chord);

bool has_plan(const kaiwu::contracts::CausalEdge& edge);
bool replayable(const kaiwu::contracts::CausalEdge& edge);

kaiwu::contracts::InteractionReplayResult skipped(
    const kaiwu::contracts::CausalEdge& edge,
    std::string detail);

kaiwu::contracts::InteractionReplayResult replay(
    Cdp& page,
    const kaiwu::contracts::CausalEdge& edge,
    const kaiwu::contracts::EUContractGraph& contract);

std::vector<kaiwu::contracts::InteractionReplayResult> keyboard(
    Cdp& page,
    const kaiwu::contracts::EUContractGraph& contract);

} // namespace kaiwu::verifier::interactions
