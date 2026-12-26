#include "kernel/rules.hpp"

#include <algorithm>
#include <cmath>
#include <map>
#include <set>
#include <string>
#include <unordered_map>
#include <unordered_set>

namespace kaiwu::kernel::graphic {

using namespace kaiwu::contracts::v37;
using kaiwu::base::Json;

namespace {

bool is_valid_hash(const Hash& h) {
    if (h.value.size() != 64) return false;
    for (char c : h.value) {
        if (!((c >= '0' && c <= '9') || (c >= 'a' && c <= 'f'))) return false;
    }
    return true;
}

bool is_positive(double n) {
    return std::isfinite(n) && n > 0.0;
}

bool is_valid_rect(const Rect& r) {
    return is_positive(r[2]) && is_positive(r[3]) &&
           std::isfinite(r[0] + r[2]) && std::isfinite(r[1] + r[3]);
}

bool rect_contains(const Rect& outer, const Rect& inner) {
    return inner[0] >= outer[0] && inner[1] >= outer[1] &&
           inner[0] + inner[2] <= outer[0] + outer[2] &&
           inner[1] + inner[3] <= outer[1] + outer[3];
}

bool is_valid_page(const Page& p) {
    if (!is_valid_rect(p.trim) || !is_valid_rect(p.crop) ||
        !is_valid_hash(p.icc) || !is_valid_hash(p.embedded_fonts)) {
        return false;
    }
    for (double v : p.safe) {
        if (!std::isfinite(v) || v < 0.0) return false;
    }
    for (double v : p.bleed) {
        if (!std::isfinite(v) || v < 0.0) return false;
    }
    return p.safe[1] + p.safe[3] < p.trim[2] && p.safe[0] + p.safe[2] < p.trim[3];
}

template <size_t N>
Json doubles_to_json(const std::array<double, N>& arr) {
    Json::Array a;
    a.reserve(N);
    for (double v : arr) a.emplace_back(v);
    return Json(std::move(a));
}

Json strings_to_json(const std::vector<std::string>& vec) {
    Json::Array a;
    a.reserve(vec.size());
    for (const auto& s : vec) a.emplace_back(s);
    return Json(std::move(a));
}

} // namespace

Json to_json(const Layout& v) {
    return Json::object({
        {"fontHash", kaiwu::contracts::v37::to_json(v.font_hash)},
        {"lines", strings_to_json(v.lines)},
        {"vertical", v.vertical},
    });
}

Json to_json(const Lock& v) {
    return Json::object({
        {"locked", kaiwu::contracts::v37::to_json(v.locked)},
        {"matrix", doubles_to_json(v.matrix)},
        {"bounds", doubles_to_json(v.bounds)},
    });
}

Json to_json(const Logo& v) {
    Json::Array rgb;
    for (uint8_t c : v.primary) rgb.emplace_back(static_cast<uint64_t>(c));
    return Json::object({
        {"id", kaiwu::contracts::v37::to_json(v.id)},
        {"version", kaiwu::contracts::v37::to_json(v.version)},
        {"logoId", kaiwu::contracts::v37::to_json(v.logo_id)},
        {"logoHash", kaiwu::contracts::v37::to_json(v.logo_hash)},
        {"primary", Json(std::move(rgb))},
    });
}

Json to_json(const Brand& v) {
    return Json::object({
        {"logo", to_json(v.logo)},
        {"minWidthPx", v.min_width_px},
        {"clearSpacePx", v.clear_space_px},
    });
}

Json to_json(const Page& v) {
    return Json::object({
        {"trim", doubles_to_json(v.trim)},
        {"bleed", doubles_to_json(v.bleed)},
        {"safe", doubles_to_json(v.safe)},
        {"crop", doubles_to_json(v.crop)},
        {"icc", kaiwu::contracts::v37::to_json(v.icc)},
        {"embeddedFonts", kaiwu::contracts::v37::to_json(v.embedded_fonts)},
    });
}

Json to_json(const Requirement& v) {
    return std::visit(
        [](const auto& item) -> Json {
            using T = std::decay_t<decltype(item)>;
            if constexpr (std::is_same_v<T, RequirementBounds>) {
                return Json::object({{"bounds", Json::object({
                    {"safe", doubles_to_json(item.safe)},
                    {"backgroundBleed",
                     item.background_bleed.has_value() ? doubles_to_json(*item.background_bleed) : Json::null()},
                })}});
            } else if constexpr (std::is_same_v<T, RequirementText>) {
                return Json::object({{"text", to_json(item.layout)}});
            } else if constexpr (std::is_same_v<T, RequirementProtected>) {
                return Json::object({{"protected", Json::object({
                    {"lock", to_json(item.lock)},
                    {"brand", item.brand.has_value() ? to_json(*item.brand) : Json::null()},
                })}});
            } else if constexpr (std::is_same_v<T, RequirementImage>) {
                return Json::object({{"image", Json::object({
                    {"original", kaiwu::contracts::v37::to_json(item.original)},
                    {"minPpi", item.min_ppi},
                })}});
            } else if constexpr (std::is_same_v<T, RequirementField>) {
                return Json::object({{"field", item.value}});
            } else if constexpr (std::is_same_v<T, RequirementQr>) {
                return Json::object({{"qr", Json::object({
                    {"target", item.target},
                    {"print", item.print},
                })}});
            } else if constexpr (std::is_same_v<T, RequirementPrint>) {
                return Json::object({{"print", to_json(item.page)}});
            } else {
                return Json::object({{"offline", Json::object({
                    {"archive", kaiwu::contracts::v37::to_json(item.archive)},
                    {"rgba", kaiwu::contracts::v37::to_json(item.rgba)},
                })}});
            }
        },
        v.data);
}

Json to_json(const Measurement& v) {
    return std::visit(
        [](const auto& item) -> Json {
            using T = std::decay_t<decltype(item)>;
            if constexpr (std::is_same_v<T, MeasurementBounds>) {
                return Json::object({{"bounds", Json::object({
                    {"visible", doubles_to_json(item.visible)},
                    {"occludedPx", static_cast<uint64_t>(item.occluded_px)},
                })}});
            } else if constexpr (std::is_same_v<T, MeasurementText>) {
                return Json::object({{"text", Json::object({
                    {"layout", to_json(item.layout)},
                    {"missingGlyphs", static_cast<uint64_t>(item.missing_glyphs)},
                    {"clippedGlyphs", static_cast<uint64_t>(item.clipped_glyphs)},
                })}});
            } else if constexpr (std::is_same_v<T, MeasurementProtected>) {
                Json logo_j = Json::null();
                if (item.logo.has_value()) {
                    logo_j = Json::array({to_json(item.logo->first), Json(item.logo->second)});
                }
                return Json::object({{"protected", Json::object({
                    {"lock", to_json(item.lock)},
                    {"logo", std::move(logo_j)},
                })}});
            } else if constexpr (std::is_same_v<T, MeasurementImage>) {
                Json::Array px;
                px.emplace_back(static_cast<uint64_t>(item.pixels[0]));
                px.emplace_back(static_cast<uint64_t>(item.pixels[1]));
                return Json::object({{"image", Json::object({
                    {"original", kaiwu::contracts::v37::to_json(item.original)},
                    {"pixels", Json(std::move(px))},
                    {"inches", doubles_to_json(item.inches)},
                })}});
            } else if constexpr (std::is_same_v<T, MeasurementField>) {
                return Json::object({{"field", item.value}});
            } else if constexpr (std::is_same_v<T, MeasurementQr>) {
                return Json::object({{"qr", Json::object({
                    {"decoded", item.decoded},
                    {"paper", item.paper.has_value() ? Json(*item.paper) : Json::null()},
                })}});
            } else if constexpr (std::is_same_v<T, MeasurementPrint>) {
                return Json::object({{"print", Json::object({
                    {"page", to_json(item.page)},
                    {"signedSample",
                     item.signed_sample.has_value()
                         ? kaiwu::contracts::v37::to_json(*item.signed_sample)
                         : Json::null()},
                })}});
            } else if constexpr (std::is_same_v<T, MeasurementOffline>) {
                return Json::object({{"offline", Json::object({
                    {"archive", kaiwu::contracts::v37::to_json(item.archive)},
                    {"rebuiltRgba", kaiwu::contracts::v37::to_json(item.rebuilt_rgba)},
                    {"externalRefs", static_cast<uint64_t>(item.external_refs)},
                })}});
            } else if constexpr (std::is_same_v<T, MeasurementBrokenLink>) {
                return Json("brokenLink");
            } else {
                return Json("environment");
            }
        },
        v.data);
}

Json to_json(const Binding& v) {
    return Json::object({
        {"projectId", kaiwu::contracts::v37::to_json(v.project_id)},
        {"boardId", kaiwu::contracts::v37::to_json(v.board_id)},
        {"revision", kaiwu::contracts::v37::to_json(v.revision)},
        {"pinHash", kaiwu::contracts::v37::to_json(v.pin_hash)},
        {"epoch", kaiwu::contracts::v37::to_json(v.epoch)},
        {"validatorHash", kaiwu::contracts::v37::to_json(v.validator_hash)},
        {"outputHash", kaiwu::contracts::v37::to_json(v.output_hash)},
        {"mime", v.mime},
        {"width", static_cast<uint64_t>(v.width)},
        {"height", static_cast<uint64_t>(v.height)},
    });
}

Json to_json(const Plan& v) {
    Json::Array targets;
    targets.reserve(v.targets.size());
    for (const auto& [tid, req] : v.targets) {
        targets.push_back(Json::array({kaiwu::contracts::v37::to_json(tid), to_json(req)}));
    }
    return Json::object({
        {"binding", to_json(v.binding)},
        {"environmentHash", kaiwu::contracts::v37::to_json(v.environment_hash)},
        {"targets", Json(std::move(targets))},
    });
}

Json to_json(const Readback& v) {
    return Json::object({
        {"exit", v.exit_code.has_value() ? Json(static_cast<int64_t>(*v.exit_code)) : Json::null()},
        {"reply", v.reply},
    });
}

Json to_json(const Observations& v) {
    Json::Array probes;
    probes.reserve(v.probes.size());
    for (const auto& p : v.probes) {
        probes.push_back(Json::array({
            Json(p.rule_id),
            kaiwu::contracts::v37::to_json(p.target_id),
            to_json(p.measurement),
        }));
    }
    return Json::object({
        {"binding", to_json(v.binding)},
        {"environmentHash", kaiwu::contracts::v37::to_json(v.environment_hash)},
        {"readback", to_json(v.readback)},
        {"probes", Json(std::move(probes))},
    });
}

Result<void> compare(const Requirement& expected, const Measurement& actual) {
    if (std::holds_alternative<MeasurementEnvironment>(actual.data)) {
        return Result<void>::err("CAPABILITY_GAP");
    }
    if (std::holds_alternative<MeasurementBrokenLink>(actual.data)) {
        return Result<void>::err("BROKEN_LINK");
    }
    if (const auto* r = std::get_if<RequirementBounds>(&expected.data)) {
        const auto* m = std::get_if<MeasurementBounds>(&actual.data);
        if (!m) return Result<void>::err("WRONG_PROBE");
        Rect limit = r->background_bleed.value_or(r->safe);
        if (!is_valid_rect(r->safe) || !is_valid_rect(limit) ||
            !rect_contains(limit, r->safe) || !is_valid_rect(m->visible)) {
            return Result<void>::err("NEED_EVIDENCE");
        }
        if (!rect_contains(limit, m->visible)) return Result<void>::err("OUT_OF_BOUNDS");
        if (m->occluded_px > 0) return Result<void>::err("OCCLUSION");
        return Result<void>::ok();
    }
    if (const auto* r = std::get_if<RequirementText>(&expected.data)) {
        const auto* m = std::get_if<MeasurementText>(&actual.data);
        if (!m) return Result<void>::err("WRONG_PROBE");
        if (m->missing_glyphs > 0) return Result<void>::err("MISSING_GLYPH");
        if (m->clipped_glyphs > 0) return Result<void>::err("CLIPPED_TEXT");
        bool all_empty = std::all_of(
            r->layout.lines.begin(), r->layout.lines.end(),
            [](const std::string& s) { return s.empty(); });
        if (!is_valid_hash(r->layout.font_hash) || !is_valid_hash(m->layout.font_hash) || all_empty) {
            return Result<void>::err("NEED_EVIDENCE");
        }
        if (r->layout.font_hash != m->layout.font_hash) return Result<void>::err("FONT_CHANGED");
        if (r->layout != m->layout) return Result<void>::err("LINE_BREAK");
        return Result<void>::ok();
    }
    if (const auto* r = std::get_if<RequirementProtected>(&expected.data)) {
        const auto* m = std::get_if<MeasurementProtected>(&actual.data);
        if (!m) return Result<void>::err("WRONG_PROBE");
        const auto& mat = r->lock.matrix;
        bool all_finite = std::all_of(mat.begin(), mat.end(), [](double n) { return std::isfinite(n); });
        if (!is_valid_hash(r->lock.locked) || !is_valid_rect(r->lock.bounds) ||
            !all_finite || !is_positive(std::abs(mat[0] * mat[3] - mat[1] * mat[2]))) {
            return Result<void>::err("NEED_EVIDENCE");
        }
        if (r->lock != m->lock) return Result<void>::err("LOCK_DRIFT");
        if (r->brand.has_value() && m->logo.has_value()) {
            const auto& profile = *r->brand;
            const auto& [actual_logo, space] = *m->logo;
            if (!is_valid_hash(profile.logo.logo_hash) || profile.logo.version.value == 0 ||
                !is_positive(profile.min_width_px) || !is_positive(profile.clear_space_px) ||
                !std::isfinite(space)) {
                return Result<void>::err("NEED_EVIDENCE");
            }
            if (profile.logo != actual_logo ||
                m->lock.bounds[2] < profile.min_width_px ||
                space < profile.clear_space_px) {
                return Result<void>::err("BRAND_DRIFT");
            }
        } else if (r->brand.has_value() && !m->logo.has_value()) {
            return Result<void>::err("NEED_EVIDENCE");
        } else if (!r->brand.has_value() && m->logo.has_value()) {
            return Result<void>::err("UNEXPECTED_LOGO");
        }
        return Result<void>::ok();
    }
    if (const auto* r = std::get_if<RequirementImage>(&expected.data)) {
        const auto* m = std::get_if<MeasurementImage>(&actual.data);
        if (!m) return Result<void>::err("WRONG_PROBE");
        if (!is_valid_hash(r->original) || !is_valid_hash(m->original) ||
            !is_positive(r->min_ppi) || !is_positive(m->inches[0]) || !is_positive(m->inches[1])) {
            return Result<void>::err("NEED_EVIDENCE");
        }
        if (r->original != m->original) return Result<void>::err("ASSET_CHANGED");
        for (size_t i = 0; i < 2; ++i) {
            double ppi = static_cast<double>(m->pixels[i]) / m->inches[i];
            if (!std::isfinite(ppi)) return Result<void>::err("NEED_EVIDENCE");
            if (ppi < r->min_ppi) return Result<void>::err("LOW_PPI");
        }
        return Result<void>::ok();
    }
    if (const auto* r = std::get_if<RequirementField>(&expected.data)) {
        const auto* m = std::get_if<MeasurementField>(&actual.data);
        if (!m) return Result<void>::err("WRONG_PROBE");
        if (r->value.empty()) return Result<void>::err("NEED_EVIDENCE");
        if (r->value != m->value) return Result<void>::err("FIELD_MISMATCH");
        return Result<void>::ok();
    }
    if (const auto* r = std::get_if<RequirementQr>(&expected.data)) {
        const auto* m = std::get_if<MeasurementQr>(&actual.data);
        if (!m) return Result<void>::err("WRONG_PROBE");
        if (r->target.empty()) return Result<void>::err("NEED_EVIDENCE");
        if (m->decoded.empty()) return Result<void>::err("UNREADABLE_QR");
        if (m->decoded != r->target) return Result<void>::err("QR_TARGET");
        if (r->print) {
            if (!m->paper.has_value()) return Result<void>::err("NEED_EVIDENCE");
            if (*m->paper != r->target) return Result<void>::err("PAPER_QR");
        }
        return Result<void>::ok();
    }
    if (const auto* r = std::get_if<RequirementPrint>(&expected.data)) {
        const auto* m = std::get_if<MeasurementPrint>(&actual.data);
        if (!m) return Result<void>::err("WRONG_PROBE");
        if (!is_valid_page(r->page) || !is_valid_page(m->page)) {
            return Result<void>::err("NEED_EVIDENCE");
        }
        if (m->page != r->page) return Result<void>::err("PRINT_PROFILE");
        if (!m->signed_sample.has_value()) return Result<void>::err("NEED_EVIDENCE");
        return Result<void>::ok();
    }
    if (const auto* r = std::get_if<RequirementOffline>(&expected.data)) {
        const auto* m = std::get_if<MeasurementOffline>(&actual.data);
        if (!m) return Result<void>::err("WRONG_PROBE");
        if (!is_valid_hash(r->archive) || !is_valid_hash(r->rgba)) {
            return Result<void>::err("NEED_EVIDENCE");
        }
        if (m->external_refs != 0) return Result<void>::err("EXTERNAL_RESOURCE");
        if (r->archive != m->archive || r->rgba != m->rebuilt_rgba) {
            return Result<void>::err("REBUILD_MISMATCH");
        }
        return Result<void>::ok();
    }
    return Result<void>::err("WRONG_PROBE");
}

Readback Readback::from_process(std::optional<int32_t> exit_code, std::string_view stdout_bytes) {
    Readback rb;
    rb.exit_code = exit_code;
    auto parsed = kaiwu::base::try_parse_json(stdout_bytes);
    rb.reply = parsed.value_or(Json::null());
    return rb;
}

Result<Hash> Readback::pixels(const Binding& b) const {
    const auto* code_ptr = reply.is_object() ? reply.get("code") : nullptr;
    std::optional<std::string_view> code = code_ptr ? code_ptr->try_string() : std::nullopt;
    if (exit_code == 0 && code == "OK") {
        // pass
    } else if (exit_code == 1 && code == "DENIED") {
        return Result<Hash>::err("DENIED");
    } else if (exit_code == 1 && code == "RECHECK_REQUIRED") {
        return Result<Hash>::err("RECHECK_REQUIRED");
    } else if (exit_code == 1 && (code == "INVALID_IMAGE" || code == "SIZE_MISMATCH")) {
        return Result<Hash>::err("INVALID_IMAGE");
    } else if (exit_code == 1 && code == "NEED_EVIDENCE") {
        return Result<Hash>::err("NEED_EVIDENCE");
    } else if ((exit_code == 1 && code == "CAPABILITY_GAP") || !exit_code.has_value()) {
        return Result<Hash>::err("CAPABILITY_GAP");
    } else {
        return Result<Hash>::err("INVALID_READBACK");
    }

    auto rgba_sv = reply.get("rgbaHash") ? reply.get("rgbaHash")->try_string() : std::nullopt;
    if (!rgba_sv.has_value()) return Result<Hash>::err("NEED_EVIDENCE");
    Hash rgba{std::string(*rgba_sv)};
    auto bytes_opt = reply.get("bytes") ? reply.get("bytes")->try_uint64() : std::nullopt;
    if (!is_valid_hash(rgba) || !bytes_opt.has_value() || *bytes_opt < 1 || *bytes_opt > 33554432ULL) {
        return Result<Hash>::err("NEED_EVIDENCE");
    }
    auto out_hash = reply.get("outputHash") ? reply.get("outputHash")->try_string() : std::nullopt;
    auto mime = reply.get("mime") ? reply.get("mime")->try_string() : std::nullopt;
    auto width = reply.get("width") ? reply.get("width")->try_uint64() : std::nullopt;
    auto height = reply.get("height") ? reply.get("height")->try_uint64() : std::nullopt;
    if (!out_hash.has_value() || !mime.has_value() || !width.has_value() || !height.has_value()) {
        return Result<Hash>::err("NEED_EVIDENCE");
    }
    if (*out_hash != b.output_hash.value || *mime != b.mime ||
        *width != static_cast<uint64_t>(b.width) || *height != static_cast<uint64_t>(b.height)) {
        return Result<Hash>::err("RECHECK_REQUIRED");
    }
    return Result<Hash>::ok(std::move(rgba));
}

Result<Id> Plan::decision_id() const {
    try {
        Json arr = Json::array({Json("E06-plan/1"), to_json(*this)});
        return Result<Id>::ok(Id{kaiwu::contracts::hash_canonical_value(arr)});
    } catch (...) {
        return Result<Id>::err("INVALID_WIRE");
    }
}

Result<Id> Observations::evidence_id(const Plan& plan) const {
    auto dec = plan.decision_id();
    if (!dec.is_ok()) return dec;
    try {
        Json arr = Json::array({
            Json("E06-observations/1"),
            kaiwu::contracts::v37::to_json(dec.value()),
            to_json(*this),
        });
        return Result<Id>::ok(Id{kaiwu::contracts::hash_canonical_value(arr)});
    } catch (...) {
        return Result<Id>::err("INVALID_WIRE");
    }
}

Result<Proof> verify_graphic(
    const Scope& scope,
    const Plan& plan,
    const Observations* observations) {
    const Binding& b = plan.binding;
    if (auto r = validate(b.project_id, scope); !r.is_ok()) return Result<Proof>::err(r.error());
    if (auto r = validate(b.board_id, scope); !r.is_ok()) return Result<Proof>::err(r.error());
    if (auto r = validate(plan.environment_hash, scope); !r.is_ok()) return Result<Proof>::err(r.error());
    if (b.project_id.value != scope.project_id) return Result<Proof>::err("DENIED");
    if (b.revision.value != scope.revision) return Result<Proof>::err("STALE_BASE");
    if ((b.mime != "image/png" && b.mime != "image/jpeg" && b.mime != "image/svg+xml") ||
        b.width == 0 || b.height == 0 || std::max(b.width, b.height) > 16384u ||
        static_cast<uint64_t>(b.width) * static_cast<uint64_t>(b.height) > 40000000ULL) {
        return Result<Proof>::err("INVALID_WIRE");
    }
    auto decision = plan.decision_id();
    if (!decision.is_ok()) return Result<Proof>::err(decision.error());
    if (!scope.authorize || !scope.authorize(Purpose::Decision, decision.value().value)) {
        return Result<Proof>::err("DENIED");
    }

    std::set<std::pair<std::string_view, std::string_view>> required;
    for (const auto& [tid, rule] : plan.targets) {
        if (auto r = validate(tid, scope); !r.is_ok()) return Result<Proof>::err(r.error());
        if (const auto* prot = std::get_if<RequirementProtected>(&rule.data);
            prot && prot->brand.has_value()) {
            if (auto r = validate(prot->brand->logo.id, scope); !r.is_ok()) return Result<Proof>::err(r.error());
            if (auto r = validate(prot->brand->logo.logo_id, scope); !r.is_ok()) return Result<Proof>::err(r.error());
            if (auto r = validate(prot->brand->logo.version, scope); !r.is_ok()) return Result<Proof>::err(r.error());
        }
        if (!required.emplace(rule.id(), std::string_view(tid.value)).second) {
            return Result<Proof>::err("DUPLICATE_ID");
        }
    }

    std::map<std::pair<std::string_view, std::string_view>, const Measurement*> measured;
    std::vector<Id> evidence;
    Result<Hash> readback = Result<Hash>::err("NEED_EVIDENCE");
    if (observations) {
        if (observations->binding.project_id != b.project_id) {
            return Result<Proof>::err("DENIED");
        }
        if (observations->binding != b) {
            return Result<Proof>::err("RECHECK_REQUIRED");
        }
        if (auto r = validate(observations->environment_hash, scope); !r.is_ok()) {
            return Result<Proof>::err(r.error());
        }
        auto key = observations->evidence_id(plan);
        if (!key.is_ok()) return Result<Proof>::err(key.error());
        if (!scope.authorize || !scope.authorize(Purpose::Evidence, key.value().value)) {
            return Result<Proof>::err("DENIED");
        }
        evidence.push_back(key.value());
        for (const auto& probe : observations->probes) {
            std::pair<std::string_view, std::string_view> pkey{probe.rule_id, probe.target_id.value};
            if (required.find(pkey) == required.end()) {
                return Result<Proof>::err("UNEXPECTED_TARGET");
            }
            if (!measured.emplace(pkey, &probe.measurement).second) {
                return Result<Proof>::err("DUPLICATE_ID");
            }
            if (const auto* pm = std::get_if<MeasurementPrint>(&probe.measurement.data);
                pm && pm->signed_sample.has_value()) {
                if (auto r = validate(*pm->signed_sample, scope); !r.is_ok()) {
                    return Result<Proof>::err(r.error());
                }
                if (!scope.authorize || !scope.authorize(Purpose::Review, pm->signed_sample->value)) {
                    return Result<Proof>::err("DENIED");
                }
            }
        }
        auto px = observations->readback.pixels(b);
        if (px.is_ok()) {
            if (observations->environment_hash != plan.environment_hash) {
                readback = Result<Hash>::err("ENVIRONMENT_CHANGED");
            } else {
                readback = std::move(px);
            }
        } else {
            readback = std::move(px);
        }
    }

    std::vector<Check> checks;
    checks.reserve(GRAPHIC_RULE_IDS.size());
    for (std::string_view rule : GRAPHIC_RULE_IDS) {
        Check check;
        check.id = Id{std::string(rule)};
        check.verdict = Verdict::Unknown;
        check.evidence = evidence;
        check.reason = "NEED_EVIDENCE";

        if (!readback.is_ok()) {
            std::string_view code = readback.error();
            check.reason = std::string(code);
            if (rule == "GD08" &&
                (code == "RECHECK_REQUIRED" || code == "DENIED" || code == "INVALID_IMAGE")) {
                check.verdict = Verdict::Fail;
            }
        } else {
            std::vector<std::string> problems;
            size_t count = 0;
            bool failed = false;
            for (const auto& [tid, expected] : plan.targets) {
                if (expected.id() != rule) continue;
                ++count;
                auto mit = measured.find({rule, tid.value});
                Result<void> res = Result<void>::err("NEED_EVIDENCE");
                if (mit != measured.end()) {
                    res = compare(expected, *mit->second);
                    if (res.is_ok()) {
                        if (const auto* off = std::get_if<RequirementOffline>(&expected.data)) {
                            if (readback.value() != off->rgba) {
                                res = Result<void>::err("PIXELS_CHANGED");
                            }
                        }
                    }
                }
                if (!res.is_ok()) {
                    std::string_view code = res.error();
                    if (code != "NEED_EVIDENCE" && code != "CAPABILITY_GAP") {
                        failed = true;
                    }
                    problems.push_back(b.board_id.value + ":" + tid.value + ":" + std::string(code));
                }
            }
            if (!problems.empty()) {
                if (failed) check.verdict = Verdict::Fail;
                std::string joined;
                for (size_t i = 0; i < problems.size(); ++i) {
                    if (i > 0) joined += ", ";
                    joined += problems[i];
                }
                check.reason = std::move(joined);
            } else if (count > 0) {
                check.verdict = Verdict::Pass;
                check.reason = "OK";
            }
        }
        checks.push_back(std::move(check));
    }

    Proof proof;
    proof.revision = b.revision;
    proof.pin_hash = b.pin_hash;
    proof.epoch = b.epoch;
    proof.output_hash = b.output_hash;
    proof.validator_hash = b.validator_hash;
    proof.checks = std::move(checks);
    proof.review_ref = std::nullopt;
    if (auto r = validate(proof, scope); !r.is_ok()) return Result<Proof>::err(r.error());
    return Result<Proof>::ok(std::move(proof));
}

} // namespace kaiwu::kernel::graphic
