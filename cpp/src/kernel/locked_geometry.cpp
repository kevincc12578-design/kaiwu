#include "kernel/operators.hpp"
#include "kernel/model.hpp"

#include <algorithm>
#include <cmath>

namespace kaiwu::kernel {

using namespace kaiwu::contracts;
using kaiwu::base::Json;

std::string_view to_string(LockedDriftCode c) {
    switch (c) {
        case LockedDriftCode::LockedRectDrift: return "LOCKED_RECT_DRIFT";
        case LockedDriftCode::LockedStyleDrift: return "LOCKED_STYLE_DRIFT";
        case LockedDriftCode::LockedOccluded: return "LOCKED_OCCLUDED";
        case LockedDriftCode::LockedMissing: return "LOCKED_MISSING";
    }
    return "LOCKED_MISSING";
}

Json to_json(LockedDriftCode c) {
    return Json(std::string(to_string(c)));
}

Json to_json(const LockedDrift& d) {
    Json obj = Json::object({
        {"viewport", to_json(d.viewport)},
        {"euId", d.eu_id},
        {"code", to_json(d.code)},
        {"detail", d.detail},
    });
    if (d.delta_px.has_value()) {
        obj["deltaPx"] = *d.delta_px;
    }
    return obj;
}

Json to_json(const LockedDriftResult& r) {
    Json::Array arr;
    arr.reserve(r.drifts.size());
    for (const auto& d : r.drifts) arr.push_back(to_json(d));
    return Json::object({
        {"ok", r.ok},
        {"maxDriftPx", r.max_drift_px},
        {"drifts", Json(std::move(arr))},
    });
}

const std::vector<LockedGeometrySnapshot>* locked_geometry(
    const RuntimeObservation* observation,
    const std::vector<std::string>& locked_ids) {
    if (!observation) return nullptr;
    if (!observation->collector_attestation.is_present()) return nullptr;
    if (!detail::has_probe(observation, "locked-geometry")) return nullptr;
    if (!observation->locked_geometry.has_value()) return nullptr;
    const auto& snapshots = *observation->locked_geometry;
    if (snapshots.size() != detail::VIEWPORTS.size()) return nullptr;
    for (Viewport vp : detail::VIEWPORTS) {
        bool found = std::any_of(snapshots.begin(), snapshots.end(), [&](const LockedGeometrySnapshot& s) {
            return s.viewport == vp;
        });
        if (!found) return nullptr;
    }
    for (const auto& sample : snapshots) {
        for (const auto& id : locked_ids) {
            auto cnt = std::count_if(
                sample.locked_nodes.begin(), sample.locked_nodes.end(),
                [&](const LockedNodeSentinel& node) { return node.eu_id == id; });
            if (cnt != 1) return nullptr;
        }
    }
    return &snapshots;
}

LockedDriftResult evaluate_locked_geometry_drift(
    const std::vector<LockedGeometrySnapshot>& baseline,
    const std::vector<LockedGeometrySnapshot>& candidate,
    double tolerance_px) {
    std::vector<LockedDrift> drifts;
    double maximum = 0.0;

    for (const auto& previous : baseline) {
        const LockedGeometrySnapshot* measured = nullptr;
        for (const auto& snap : candidate) {
            if (snap.viewport == previous.viewport) {
                measured = &snap;
                break;
            }
        }
        for (const auto& node : previous.locked_nodes) {
            auto report = [&](LockedDriftCode code, const char* detail_msg, std::optional<double> delta_px) {
                drifts.push_back(LockedDrift{
                    previous.viewport,
                    node.eu_id,
                    code,
                    detail_msg,
                    delta_px,
                });
            };
            const LockedNodeSentinel* current = nullptr;
            if (measured) {
                for (const auto& c : measured->locked_nodes) {
                    if (c.eu_id == node.eu_id) {
                        current = &c;
                        break;
                    }
                }
            }
            if (!current) {
                report(LockedDriftCode::LockedMissing, "No measurement for this locked EU.", std::nullopt);
                continue;
            }
            double delta = std::max({
                std::abs(node.rect.x - current->rect.x),
                std::abs(node.rect.y - current->rect.y),
                std::abs(node.rect.width - current->rect.width),
                std::abs(node.rect.height - current->rect.height),
            });
            maximum = std::max(maximum, delta);
            if (delta > tolerance_px) {
                report(
                    LockedDriftCode::LockedRectDrift,
                    "The rectangle exceeded its drift tolerance.",
                    delta);
            }
            if (node.style_signature != current->style_signature) {
                report(
                    LockedDriftCode::LockedStyleDrift,
                    "The computed style signature changed.",
                    std::nullopt);
            }
            if (node.hit_testable && !current->hit_testable) {
                report(
                    LockedDriftCode::LockedOccluded,
                    "The center is no longer hit-testable.",
                    std::nullopt);
            }
        }
    }

    return LockedDriftResult{drifts.empty(), maximum, std::move(drifts)};
}

void compare_locked_geometry(
    const std::vector<LockedGeometrySnapshot>* baseline,
    const std::vector<LockedGeometrySnapshot>* candidate) {
    if (!baseline || !candidate) {
        throw KernelError(
            LOCKED_GEOMETRY_UNVERIFIED,
            "The locked geometry lacks complete isolated measurements.")
            .with_details(Json::object({
                {"baselineComplete", baseline != nullptr},
                {"candidateComplete", candidate != nullptr},
            }));
    }
    auto drift = evaluate_locked_geometry_drift(*baseline, *candidate, 0.5);
    if (drift.ok) return;
    throw KernelError(
        LOCKED_GEOMETRY_DRIFT,
        "The patch changes locked geometry or availability.")
        .with_details(to_json(drift));
}

} // namespace kaiwu::kernel
