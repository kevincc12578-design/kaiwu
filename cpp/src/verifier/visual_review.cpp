#include "verifier/visual_review.hpp"
#include "verifier/error.hpp"
#include "verifier/interactions.hpp"

#include "base/crypto.hpp"
#include "base/fs_util.hpp"
#include "base/json.hpp"
#include "contracts/hash.hpp"

#include <windows.h>

#include <array>
#include <filesystem>
#include <fstream>
#include <string>
#include <string_view>
#include <utility>
#include <vector>

namespace kaiwu::verifier::visual_review {
namespace {

using kaiwu::base::Json;
using kaiwu::contracts::RuntimeObservation;
using kaiwu::contracts::VisualShot;

bool click_first(Cdp& page, const std::vector<std::string>& selectors) {
    for (const auto& selector : selectors) {
        Json candidates = page.js(
            R"JS(selector => [...document.querySelectorAll(selector)].slice(0,12)
                .flatMap((el,index) => el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}) &&
                    !el.matches(':disabled,[aria-disabled="true"]') ? [index] : []))JS",
            Json::array({std::string(selector)}));
        if (!candidates.is_array()) continue;
        for (const auto& idx_val : candidates.as_array()) {
            size_t idx = static_cast<size_t>(idx_val.uint64_or(0));
            auto element = interactions::Element::expression(
                "document.querySelectorAll(" + kaiwu::base::escape_json_string(selector) +
                ")[" + std::to_string(idx) + "]");
            try {
                element.click(page);
                return true;
            } catch (const VerifierError& ex) {
                if (ex.kind() != VerifierError::Kind::Probe) throw;
            }
        }
    }
    return false;
}

enum class Activation { None, Generic, Detail, Fallback };

Activation activate_control(Cdp& page) {
    std::vector<std::string> selectors = {
        R"(button[aria-expanded="false"],[role="button"][aria-expanded="false"])",
        R"([data-layout-choice][aria-pressed="false"],[role="tab"][aria-selected="false"])",
        R"(button:not([type="submit"]),[role="button"],input[type="checkbox"])",
    };
    const auto mode = page.js(R"JS(() => {
        if (!document.querySelector('.kwb-assembly-stage[data-assembly-id]')) return 'generic';
        const detail = '[data-eu-component="DetailDrawer"][role="dialog"]';
        return document.querySelector(detail + '[aria-hidden="true"]')
            && !document.querySelector(detail + '[aria-hidden="false"]') ? 'detail' : 'fallback';
    })JS", Json::array({})).as_string();
    if (mode == "generic") {
        return click_first(page, selectors) ? Activation::Generic : Activation::None;
    }
    constexpr auto available = R"CSS(:not([aria-pressed="true"], [aria-selected="true"], :checked, [inert], [inert] *))CSS";
    if (mode == "detail" && click_first(page, {
        std::string(".kwb-assembly-stage[data-assembly-id] :is(tr.kwb-tr--clickable, button.kwb-board-card)") + available
    })) return Activation::Detail;
    for (auto& selector : selectors) selector = ":is(" + selector + ")" + available;
    return click_first(page, selectors) ? Activation::Fallback : Activation::None;
}

bool detail_visible(Cdp& page) {
    return page.js(R"JS(() =>
        [...document.querySelectorAll('[data-eu-component="DetailDrawer"][role="dialog"][aria-hidden="false"]')]
          .some(drawer => {
            const rect = drawer.getBoundingClientRect();
            return drawer.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})
              && rect.width > 0 && rect.height > 0 && rect.left < innerWidth && rect.top < innerHeight
              && rect.right > 0 && rect.bottom > 0 && !drawer.closest('[inert]');
          }))JS", Json::array({})).as_bool();
}

struct PublishLock {
    std::filesystem::path dir;
    ~PublishLock() {
        std::error_code ec;
        std::filesystem::remove(dir, ec);
    }
};

void write_bytes_file(const std::filesystem::path& path, const uint8_t* data, size_t len) {
    std::ofstream ofs(path, std::ios::binary | std::ios::trunc);
    if (!ofs) {
        throw VerifierError::path_io(path, "failed to open file for writing");
    }
    if (len > 0) {
        ofs.write(reinterpret_cast<const char*>(data), static_cast<std::streamsize>(len));
    }
    if (!ofs.good()) {
        throw VerifierError::path_io(path, "failed writing file");
    }
}

void move_replace(const std::filesystem::path& from, const std::filesystem::path& to) {
    if (!MoveFileExW(from.c_str(), to.c_str(), MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH)) {
        throw VerifierError::path_io(to, "MoveFileExW failed (" + std::to_string(GetLastError()) + ")");
    }
}

void publish(
    const std::filesystem::path& dir,
    const std::vector<std::pair<VisualShot, std::vector<uint8_t>>>& captures,
    const std::string& report) {
    std::error_code ec;
    std::filesystem::create_directories(dir, ec);
    if (ec) {
        throw VerifierError::path_io(dir, ec.message());
    }
    std::filesystem::path staging = dir / (".visual-" + kaiwu::base::uuid_v4());
    std::filesystem::create_directory(staging, ec);
    if (ec) {
        throw VerifierError::path_io(staging, ec.message());
    }
    struct StageCleanup {
        std::filesystem::path path;
        ~StageCleanup() { kaiwu::base::remove_all_safe(path); }
    } stage_guard{staging};

    for (const auto& [shot, bytes] : captures) {
        auto path = staging / kaiwu::base::path_from_utf8(shot.file);
        write_bytes_file(path, bytes.data(), bytes.size());
    }

    const std::string report_file = "visual-report.json";
    auto staged_report = staging / kaiwu::base::path_from_utf8(report_file);
    write_bytes_file(
        staged_report,
        reinterpret_cast<const uint8_t*>(report.data()),
        report.size());

    auto lock_dir = dir / L".visual-publish";
    if (!std::filesystem::create_directory(lock_dir, ec) || ec) {
        throw VerifierError::path_io(lock_dir, ec ? ec.message() : "visual review publish lock already exists");
    }
    PublishLock lock_guard{lock_dir};

    auto report_dest = dir / kaiwu::base::path_from_utf8(report_file);
    std::filesystem::remove(report_dest, ec);
    if (ec && std::filesystem::exists(report_dest)) {
        throw VerifierError::path_io(report_dest, ec.message());
    }

    for (const auto& [shot, _] : captures) {
        auto src = staging / kaiwu::base::path_from_utf8(shot.file);
        auto dst = dir / kaiwu::base::path_from_utf8(shot.file);
        move_replace(src, dst);
    }
    move_replace(staged_report, report_dest);
}

} // namespace

std::vector<VisualShot> capture(
    Cdp& page,
    const std::filesystem::path& dir,
    const RuntimeObservation& observation,
    std::string_view visual_hash) {
    const Breakpoint& desktop = kViewports[0];
    const Breakpoint& tablet = kViewports[1];
    const Breakpoint& mobile = kViewports[2];

    const std::array<std::pair<const char*, Breakpoint>, 5> targets = {{
        {"1440_default", desktop},
        {"1440_interactive", desktop},
        {"1440_alt_theme", desktop},
        {"768_tablet", tablet},
        {"390_mobile", mobile},
    }};

    std::vector<std::pair<VisualShot, std::vector<uint8_t>>> captured(targets.size());
    Activation action = Activation::None;

    // Match visual-review.ts: reload each view, probe theme and then interact last.
    // A control can persist a theme choice across navigations. Keep the evidence order unchanged.
    for (const size_t index : {0u, 3u, 4u, 2u, 1u}) {
        const auto& [label, vp] = targets[index];
        page.resize(vp);
        page.reload();
        if (std::string_view(label) == "1440_interactive") {
            action = activate_control(page);
            page.settle(650);
        } else if (std::string_view(label) == "1440_alt_theme") {
            page.js(
                R"JS(() => {
                    const toggle = document.querySelector('.kwb-topbar button[data-kw-theme-toggle]');
                    if (toggle && !toggle.disabled) { toggle.click(); return; }
                    const scopes = [...document.querySelectorAll('[data-theme], [data-kw-mode]')];
                    const current = scopes.flatMap(el => [el.getAttribute('data-theme'), el.getAttribute('data-kw-mode')])
                        .find(value => value === 'light' || value === 'dark');
                    const alternate = current === 'light' ? 'dark' : 'light';
                    document.documentElement.setAttribute('data-theme', alternate);
                    for (const el of scopes) {
                        if (el.hasAttribute('data-theme')) el.setAttribute('data-theme', alternate);
                        if (el.hasAttribute('data-kw-mode')) el.setAttribute('data-kw-mode', alternate);
                    }
                })JS",
                Json::array({}));
            page.settle(650);
        }
        auto png = page.screenshot(std::nullopt);
        VisualShot shot;
        shot.label = label;
        shot.file = std::string(label) + ".png";
        shot.sha256 = kaiwu::contracts::sha256_hex(png);
        captured[index] = {std::move(shot), std::move(png)};
    }

    std::vector<VisualShot> shots;
    Json shots_json = Json::array({});
    shots.reserve(captured.size());
    for (const auto& [shot, _] : captured) {
        shots.push_back(shot);
        shots_json.push_back(kaiwu::contracts::to_json(shot));
    }

    const bool control_activated = action == Activation::Generic || (action != Activation::None
        && shots[0].sha256 != shots[1].sha256
        && (action != Activation::Detail || detail_visible(page)));
    Json report_obj = Json::object({
        {"artifactHash", observation.artifact_hash},
        {"visualContractHash", std::string(visual_hash)},
        {"observedAt", observation.observed_at},
        {"controlActivated", control_activated},
        {"shots", std::move(shots_json)},
    });
    std::string report = kaiwu::base::dump_json(report_obj, 2) + "\n";
    publish(dir, captured, report);
    return shots;
}

} // namespace kaiwu::verifier::visual_review
