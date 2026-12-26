#include "cli/ops/ops_gflow_layers.hpp"

#include "base/crypto.hpp"
#include "base/fs_util.hpp"
#include "cli/ops/ops_util.hpp"

#include <algorithm>
#include <cstdio>

namespace kaiwu::cli::ops {

namespace fs = std::filesystem;
using kaiwu::base::Json;
using namespace kaiwu::contracts::v37;

namespace {

constexpr uint64_t kMaxLayerFile = 50ull << 20;
constexpr uint64_t kMaxLayerPixels = 16ull << 20;

std::vector<uint8_t> read_local_layer_file(const fs::path& root, std::string_view name, uint64_t limit) {
    ensure_op(root.is_absolute(), "DENIED");
    fs::path path = root / kaiwu::base::path_from_utf8(name);
    check_plain_path(root, true, "INVALID_FILE", "INVALID_FILE");
    check_plain_path(path, false, "INVALID_FILE", "INVALID_FILE");
    auto sz = plain_file_size(path);
    ensure_op(sz.has_value() && *sz <= limit, "INVALID_FILE");
    return read_file_bounded(path, limit, "SIZE_LIMIT", "INVALID_FILE");
}

std::pair<std::array<uint32_t, 2>, std::vector<uint8_t>> decode_layer_png(
    const std::vector<uint8_t>& bytes,
    std::optional<std::array<uint32_t, 2>> expected) {
    PngDecodeOptions opts;
    opts.reject_apng = true;
    opts.require_8bit = true;
    opts.reject_trns = true;
    opts.require_rgb_or_rgba = true;
    opts.require_rgba = expected.has_value();
    opts.verify_checksums = true;
    opts.max_pixels = kMaxLayerPixels;
    opts.max_output_bytes = kMaxLayerPixels * 4u;
    opts.output_rgba = true;

    // Inspect header first to check canvas mismatch before ALPHA_REQUIRED (matches Rust order).
    PngInfo info = inspect_png_header(bytes.data(), bytes.size(), true);
    std::array<uint32_t, 2> size{info.width, info.height};
    ensure_op(static_cast<uint64_t>(info.width) * static_cast<uint64_t>(info.height) <= kMaxLayerPixels, "SIZE_LIMIT");
    ensure_op(!info.has_actl && info.bit_depth == 8 && !info.has_trns, "INVALID_IMAGE");
    if (expected.has_value()) {
        ensure_op(*expected == size, "CANVAS_MISMATCH");
        ensure_op(info.color_type == 6, "ALPHA_REQUIRED");
    }
    ensure_op(info.color_type == 2 || info.color_type == 6, "INVALID_IMAGE");

    auto res = decode_png_strict(bytes.data(), bytes.size(), opts);
    return {size, std::move(res.rgba)};
}

void verify_layer_asset_bytes(const Asset& asset, const std::vector<uint8_t>& bytes) {
    ensure_op(
        asset.bytes.value == static_cast<uint64_t>(bytes.size()) &&
            asset.sha256.value == kaiwu::base::sha256_hex(bytes),
        "NEED_EVIDENCE");
}

std::array<uint32_t, 4> overlay_plane(LayersComparison& cmp, const std::vector<uint8_t>& rgba) {
    uint32_t w = cmp.size[0];
    uint32_t h = cmp.size[1];
    std::array<uint32_t, 4> bounds{w, h, 0, 0};
    bool transparent = false;
    const size_t total = static_cast<size_t>(w) * static_cast<size_t>(h);

    for (size_t i = 0; i < total; ++i) {
        const uint8_t* src = rgba.data() + i * 4;
        uint8_t* dst = cmp.composite_rgba.data() + i * 4;
        uint32_t a = src[3];
        if (a < 255u) transparent = true;
        if (a == 0u) continue;

        uint32_t x = static_cast<uint32_t>(i % w);
        uint32_t y = static_cast<uint32_t>(i / w);
        bounds[0] = std::min(bounds[0], x);
        bounds[1] = std::min(bounds[1], y);
        bounds[2] = std::max(bounds[2], x + 1u);
        bounds[3] = std::max(bounds[3], y + 1u);

        if (a == 255u && dst[3] > 0u && cmp.review_rgba[i * 4 + 2] == 0u) {
            cmp.review_rgba[i * 4 + 2] = 255u;
            cmp.review_rgba[i * 4 + 3] = 255u;
            cmp.occluded += 1;
        }

        uint32_t back = static_cast<uint32_t>(dst[3]) * (255u - a);
        uint32_t alpha = a * 255u + back;
        for (int c = 0; c < 3; ++c) {
            uint32_t num = static_cast<uint32_t>(src[c]) * a * 255u +
                           static_cast<uint32_t>(dst[c]) * back + alpha / 2u;
            dst[c] = static_cast<uint8_t>(num / alpha);
        }
        dst[3] = static_cast<uint8_t>((alpha + 127u) / 255u);
    }
    ensure_op(bounds[2] != 0u, "EMPTY_LAYER");
    ensure_op(cmp.layers.empty() || transparent, "OPAQUE_OVERLAY");
    return bounds;
}

LayersComparison compare_layers(
    const StudioLedger& ledger,
    const Scope& scope,
    const LayersGrant& grant,
    const LayersInput& input,
    const Asset& original,
    std::array<uint32_t, 2> size,
    const std::vector<uint8_t>& orig_rgba) {
    std::vector<uint8_t> file_buf;
    const uint8_t* mbytes = nullptr;
    size_t mlen = 0;
    if (input.is_directory) {
        file_buf = read_local_layer_file(input.directory, "layers.json", 1ull << 20);
        mbytes = file_buf.data();
        mlen = file_buf.size();
    } else {
        mbytes = input.received_manifest_bytes;
        mlen = input.received_manifest_len;
    }

    ensure_op(
        mlen <= (1u << 20) &&
            kaiwu::base::sha256_hex(mbytes, mlen) == grant.manifest_hash.value,
        "NEED_EVIDENCE");

    auto parsed = kaiwu::base::try_parse_json(
        std::string_view(reinterpret_cast<const char*>(mbytes), mlen));
    ensure_op(parsed.has_value() && parsed->is_object(), "INVALID_WIRE");
    const auto& obj = parsed->as_object();
    ensure_op(obj.size() == 7, "INVALID_WIRE");
    for (const auto& [k, _] : obj) {
        ensure_op(
            k == "schema" || k == "origin" || k == "projectId" || k == "revision" ||
                k == "source" || k == "sourceHash" || k == "layers",
            "INVALID_WIRE");
    }

    auto get_f = [&](std::string_view k) -> const Json& {
        const Json* p = obj.get(k);
        ensure_op(p != nullptr, "INVALID_WIRE");
        return *p;
    };

    const Json& schema_j = get_f("schema");
    const Json& origin_j = get_f("origin");
    auto pid = from_wire_json<Id>(get_f("projectId"));
    auto rev_opt = get_f("revision").try_uint64();
    auto src_id = from_wire_json<Id>(get_f("source"));
    auto src_hash = from_wire_json<Hash>(get_f("sourceHash"));
    const Json& layers_j = get_f("layers");

    ensure_op(
        schema_j.is_string() && schema_j.as_string() == "kaiwu.layers.v1" &&
            pid.is_ok() && pid.value().value == scope.project_id &&
            rev_opt.has_value() &&
            src_id.is_ok() && src_id.value() == original.id &&
            src_hash.is_ok() && src_hash.value() == original.sha256 &&
            layers_j.is_array(),
        "INVALID_WIRE");

    // Parse origin: "local" or {"job": "<id>"}
    bool origin_is_local = false;
    Id origin_job_id;
    if (origin_j.is_string() && origin_j.as_string() == "local") {
        origin_is_local = true;
    } else if (origin_j.is_object() && origin_j.size() == 1 && origin_j.contains("job")) {
        auto jid = from_wire_json<Id>(origin_j.at("job"));
        ensure_op(jid.is_ok(), "INVALID_WIRE");
        origin_is_local = false;
        origin_job_id = std::move(jid.value());
    } else {
        throw_op("INVALID_WIRE");
    }

    struct ManifestEntry {
        size_t order = 0;
        Asset asset;
    };
    std::vector<ManifestEntry> entries;
    for (const auto& ej : layers_j.as_array()) {
        ensure_op(ej.is_object() && ej.size() == 2 && ej.contains("order") && ej.contains("asset"), "INVALID_WIRE");
        auto ord = ej.at("order").try_uint64();
        auto ast = from_wire_json<Asset>(ej.at("asset"));
        ensure_op(ord.has_value() && ast.is_ok(), "INVALID_WIRE");
        entries.push_back(ManifestEntry{static_cast<size_t>(*ord), std::move(ast.value())});
    }

    ensure_op(*rev_opt == scope.revision, "STALE_BASE");
    ensure_op(entries.size() >= 2 && entries.size() <= 64, "INVALID_COUNT");

    if (!input.is_directory) {
        ensure_op(input.received_request != nullptr, "DENIED");
        const JobRequest& req = *input.received_request;
        ensure_op(!origin_is_local && origin_job_id == req.command.request_id, "DENIED");
        const JobRecord& r = ledger.inspect(scope, req.command.request_id);
        ensure_op(r.request == req, "ID_REUSE");

        auto history = ledger.outbound_history(scope.project_id);
        const OutboundEvent* ev = nullptr;
        for (auto it = history.rbegin(); it != history.rend(); ++it) {
            if (req.command.approval_ref.has_value() && (*it)->approval_ref == *req.command.approval_ref) {
                ev = *it;
                break;
            }
        }
        ensure_op(ev != nullptr && ev->decision.is_granted, "DENIED");
        const auto& review_req = ev->decision.request;
        const auto& review_terms = ev->decision.terms;
        auto exp = parse_rfc3339(review_terms.retention_until.value);
        ensure_op(review_req == req && exp.has_value() && *exp > utc_now_rfc3339_time(), "DENIED");

        auto vgrant = review_terms.validate_grant(scope, req.command, req.scope_ref, &original);
        if (!vgrant.is_ok()) throw_op(vgrant.error());

        ensure_op(
            req.provider == "gflow" &&
                req.command.action == Action::ImageGenerate &&
                req.inputs.size() == 1 && req.inputs[0] == original.id,
            "DENIED");
        ensure_op(r.job.state == JobState::Received && r.charge() != Charge::Unknown, "RECONCILE");
        ensure_op(
            r.job.provider_id.has_value() && !r.media_ids.empty() &&
                r.outputs.size() == entries.size() &&
                r.job.output_hashes.size() == entries.size(),
            "NEED_EVIDENCE");
        for (size_t i = 0; i < entries.size(); ++i) {
            ensure_op(
                r.outputs[i] == entries[i].asset.id &&
                    r.job.output_hashes[i] == entries[i].asset.sha256,
                "NEED_EVIDENCE");
        }
    } else {
        ensure_op(origin_is_local, "DENIED");
    }

    LayersComparison result;
    result.size = size;
    result.composite_rgba.assign(orig_rgba.size(), 0);
    result.review_rgba.assign(orig_rgba.size(), 0);

    uint64_t remaining = 128ull << 20;
    for (size_t i = 0; i < entries.size(); ++i) {
        ensure_op(i == entries[i].order, "INVALID_ORDER");
        const Asset& asset = entries[i].asset;
        auto vr = validate(asset, scope);
        if (!vr.is_ok()) throw_op(vr.error());
        ensure_op(
            std::find(asset.scope.begin(), asset.scope.end(), grant.usage_scope) != asset.scope.end(),
            "DENIED");
        if (asset.retention_until.has_value()) {
            auto exp = parse_rfc3339(asset.retention_until->value);
            ensure_op(exp.has_value() && *exp > utc_now_rfc3339_time(), "DENIED");
        }
        ensure_op(asset.id != original.id, "DUPLICATE_ID");
        for (const auto& p : result.layers) {
            ensure_op(p.asset.id != asset.id, "DUPLICATE_ID");
        }
        ensure_op(asset.mime == "image/png", "INVALID_IMAGE");
        ensure_op(asset.bytes.value <= kMaxLayerFile && asset.bytes.value <= remaining, "SIZE_LIMIT");
        remaining -= asset.bytes.value;

        std::vector<uint8_t> png;
        if (input.is_directory) {
            char fname[32];
            std::snprintf(fname, sizeof(fname), "%03zu.png", i);
            png = read_local_layer_file(input.directory, fname, asset.bytes.value);
        } else {
            auto [bound_ptr, bytes] = ledger.read_asset(scope, asset.id);
            ensure_op(*bound_ptr == asset, "NEED_EVIDENCE");
            ensure_op(static_cast<uint64_t>(bytes.size()) <= asset.bytes.value, "SIZE_LIMIT");
            png = std::move(bytes);
        }
        verify_layer_asset_bytes(asset, png);
        auto [_, rgba] = decode_layer_png(png, size);
        auto bounds = overlay_plane(result, rgba);
        result.layers.push_back(LayerPlane{asset, std::move(png), bounds});
    }

    const size_t total = orig_rgba.size() / 4;
    for (size_t i = 0; i < total; ++i) {
        const uint8_t* a = orig_rgba.data() + i * 4;
        const uint8_t* b = result.composite_rgba.data() + i * 4;
        if (a[3] != b[3] ||
            (a[3] != 0 && (a[0] != b[0] || a[1] != b[1] || a[2] != b[2]))) {
            result.changed += 1;
            result.review_rgba[i * 4 + 0] = 255u;
            result.review_rgba[i * 4 + 3] = 255u;
        }
    }
    return result;
}

} // namespace

LayersPreview import_layers(
    const StudioLedger& ledger,
    const Scope& scope,
    const LayersGrant& grant,
    const LayersInput& input) {
    auto vr = validate(grant.approval, scope);
    if (!vr.is_ok()) throw_op(vr.error());
    ensure_op(
        scope.authorize &&
            scope.authorize(Purpose::Approval, grant.approval.value) &&
            scope.authorize(Purpose::Permission, grant.usage_scope.value),
        "DENIED");

    auto [orig_ptr, orig_png] = ledger.read_asset(scope, grant.source);
    ensure_op(
        std::find(orig_ptr->scope.begin(), orig_ptr->scope.end(), grant.usage_scope) != orig_ptr->scope.end(),
        "DENIED");
    ensure_op(orig_ptr->mime == "image/png" && orig_ptr->bytes.value <= kMaxLayerFile, "INVALID_IMAGE");
    ensure_op(static_cast<uint64_t>(orig_png.size()) <= kMaxLayerFile, "SIZE_LIMIT");
    verify_layer_asset_bytes(*orig_ptr, orig_png);
    auto [size, orig_rgba] = decode_layer_png(orig_png, std::nullopt);

    LayersPreview preview;
    preview.original = *orig_ptr;
    preview.original_png = std::move(orig_png);
    try {
        preview.split = compare_layers(ledger, scope, grant, input, preview.original, size, orig_rgba);
    } catch (const StudioOpError& e) {
        preview.split_error = e.code;
    } catch (const std::exception& e) {
        preview.split_error = e.what();
    }
    return preview;
}

} // namespace kaiwu::cli::ops
