#include "cli/ops/ops_asset_tray.hpp"

#include "cli/ops/ops_util.hpp"
#include "contracts/hash.hpp"

#include <algorithm>

namespace kaiwu::cli::ops {

namespace fs = std::filesystem;
using kaiwu::base::Json;
using namespace kaiwu::contracts::v37;

namespace {

constexpr uint64_t kMaxTrayImageBytes = 50ull * 1024ull * 1024ull;
constexpr uint64_t kMaxTrayDecodeBytes = 128ull * 1024ull * 1024ull;

std::vector<uint8_t> encode_manifest(const std::vector<TrayVersion>& versions) {
    Json::Array varr;
    varr.reserve(versions.size());
    for (const auto& v : versions) varr.push_back(to_json(v));
    Json vj(std::move(varr));
    // Matches hash_canonical(&versions) -> "sha256:<hex>"
    std::string checksum = kaiwu::contracts::hash_canonical_value(vj);
    Json manifest = Json::object({
        {"schema", Json("asset-tray/1")},
        {"versions", std::move(vj)},
        {"checksum", std::move(checksum)},
    });
    std::string s = kaiwu::base::dump_json(manifest);
    return std::vector<uint8_t>(
        reinterpret_cast<const uint8_t*>(s.data()),
        reinterpret_cast<const uint8_t*>(s.data()) + s.size());
}

std::pair<uint32_t, uint32_t> verify_tray_png(const Asset& asset, const std::vector<uint8_t>& bytes) {
    ensure_op(asset.mime == "image/png" && asset.bytes.value <= kMaxTrayImageBytes, "INVALID_IMAGE");
    PngDecodeOptions opts;
    opts.reject_apng = true;
    opts.verify_checksums = true;
    opts.max_output_bytes = kMaxTrayDecodeBytes;
    PngDecodeResult decoded = decode_png_strict(bytes.data(), bytes.size(), opts);
    return {decoded.info.width, decoded.info.height};
}

} // namespace

Json to_json(const TraySelection& s) {
    Json::Object obj;
    obj.insert_or_assign("projectId", to_json(s.project_id));
    obj.insert_or_assign("baseRev", to_json(s.base_rev));
    obj.insert_or_assign("requestId", to_json(s.request_id));
    obj.insert_or_assign("asset", to_json(s.asset));
    obj.insert_or_assign("width", Json(static_cast<uint64_t>(s.width)));
    obj.insert_or_assign("height", Json(static_cast<uint64_t>(s.height)));
    if (s.replaces.has_value()) {
        obj.insert_or_assign("replaces", to_json(*s.replaces));
    }
    return Json(std::move(obj));
}

TraySelection tray_selection_from_json(const Json& j) {
    ensure_op(j.is_object(), "INVALID_MANIFEST");
    const auto& obj = j.as_object();
    for (const auto& [k, _] : obj) {
        ensure_op(
            k == "projectId" || k == "baseRev" || k == "requestId" ||
                k == "asset" || k == "width" || k == "height" || k == "replaces",
            "INVALID_MANIFEST");
    }
    auto get_req = [&](std::string_view k) -> const Json& {
        const Json* p = obj.get(k);
        ensure_op(p != nullptr, "INVALID_MANIFEST");
        return *p;
    };
    auto pid = from_wire_json<Id>(get_req("projectId"));
    auto rev = from_wire_json<Nat>(get_req("baseRev"));
    auto rid = from_wire_json<Id>(get_req("requestId"));
    auto ast = from_wire_json<Asset>(get_req("asset"));
    auto w = get_req("width").try_uint64();
    auto h = get_req("height").try_uint64();
    ensure_op(
        pid.is_ok() && rev.is_ok() && rid.is_ok() && ast.is_ok() &&
            w.has_value() && h.has_value() && *w <= UINT32_MAX && *h <= UINT32_MAX,
        "INVALID_MANIFEST");

    std::optional<Id> replaces;
    if (const Json* rp = obj.get("replaces")) {
        if (!rp->is_null()) {
            auto r = from_wire_json<Id>(*rp);
            ensure_op(r.is_ok(), "INVALID_MANIFEST");
            replaces = std::move(r.value());
        }
    }
    return TraySelection{
        std::move(pid.value()),
        rev.value(),
        std::move(rid.value()),
        std::move(ast.value()),
        static_cast<uint32_t>(*w),
        static_cast<uint32_t>(*h),
        std::move(replaces),
    };
}

Json to_json(const TrayVersion& v) {
    return Json::object({
        {"selection", to_json(v.selection)},
        {"approvalRef", to_json(v.approval_ref)},
    });
}

TrayVersion tray_version_from_json(const Json& j) {
    ensure_op(j.is_object(), "INVALID_MANIFEST");
    const auto& obj = j.as_object();
    ensure_op(obj.size() == 2 && obj.contains("selection") && obj.contains("approvalRef"), "INVALID_MANIFEST");
    auto ap = from_wire_json<Id>(obj.at("approvalRef"));
    ensure_op(ap.is_ok(), "INVALID_MANIFEST");
    return TrayVersion{
        tray_selection_from_json(obj.at("selection")),
        std::move(ap.value()),
    };
}

void asset_tray_permitted(const Scope& scope, const Asset& asset) {
    auto vr = validate(asset, scope);
    if (!vr.is_ok()) throw_op(vr.error());
    ensure_op(!asset.scope.empty(), "DENIED");
    for (const auto& s : asset.scope) {
        ensure_op(scope.authorize && scope.authorize(Purpose::Permission, s.value), "DENIED");
    }
    if (asset.retention_until.has_value()) {
        auto exp = parse_rfc3339(asset.retention_until->value);
        ensure_op(exp.has_value(), "INVALID_WIRE");
        ensure_op(*exp > utc_now_rfc3339_time(), "DENIED");
    }
}

AssetTray AssetTray::open(const fs::path& service_root) {
    std::error_code ec;
    fs::create_directories(service_root, ec);
    ensure_op(!ec, "STORE_IO");
    fs::path canon = fs::canonical(service_root, ec);
    ensure_op(!ec, "STORE_IO");

    AssetTray tray;
    tray.store_ = AssetStore::open(canon / "adopted-v37", encode_manifest({}));
    (void)tray.load();
    return tray;
}

std::vector<TrayVersion> AssetTray::load() const {
    auto bytes = store_.read();
    auto parsed = kaiwu::base::try_parse_json(
        std::string_view(reinterpret_cast<const char*>(bytes.data()), bytes.size()));
    ensure_op(parsed.has_value() && parsed->is_object(), "INVALID_MANIFEST");
    const auto& obj = parsed->as_object();
    ensure_op(
        obj.size() == 3 && obj.contains("schema") && obj.contains("versions") && obj.contains("checksum"),
        "INVALID_MANIFEST");
    ensure_op(
        obj.at("schema").is_string() && obj.at("schema").as_string() == "asset-tray/1" &&
            obj.at("versions").is_array() && obj.at("checksum").is_string(),
        "INVALID_MANIFEST");

    std::vector<TrayVersion> versions;
    for (const auto& item : obj.at("versions").as_array()) {
        versions.push_back(tray_version_from_json(item));
    }
    Json::Array varr;
    varr.reserve(versions.size());
    for (const auto& v : versions) varr.push_back(to_json(v));
    ensure_op(
        obj.at("checksum").as_string() == kaiwu::contracts::hash_canonical_value(Json(std::move(varr))),
        "INVALID_MANIFEST");
    return versions;
}

std::vector<TrayVersion> AssetTray::list(const Scope& scope) const {
    auto versions = load();
    std::vector<TrayVersion> local;
    for (auto& v : versions) {
        if (v.selection.project_id.value == scope.project_id) {
            ensure_op(v.selection.base_rev.value <= scope.revision, "STALE_BASE");
            asset_tray_permitted(scope, v.selection.asset);
            local.push_back(std::move(v));
        }
    }
    return local;
}

std::vector<uint8_t> AssetTray::read(const Scope& scope, const Id& asset_id) const {
    auto versions = list(scope);
    const TraySelection* found = nullptr;
    for (const auto& v : versions) {
        if (v.selection.asset.id == asset_id) {
            found = &v.selection;
            break;
        }
    }
    ensure_op(found != nullptr, "NEED_EVIDENCE");
    auto bytes = store_.verified_bytes(scope.project_id, found->asset);
    auto [w, h] = verify_tray_png(found->asset, bytes);
    ensure_op(w == found->width && h == found->height, "ASSET_MISMATCH");
    return bytes;
}

std::pair<TrayPreview, std::vector<uint8_t>> AssetTray::preview(
    const StudioLedger& ledger,
    const Scope& scope,
    const Id& request_id,
    const Id& output_id,
    std::optional<Id> replaces) const {
    const JobRecord& record = ledger.inspect(scope, request_id);
    ensure_op(
        record.request.command.action == Action::ImageGenerate &&
            (record.job.state == JobState::Received || record.job.state == JobState::Checked),
        "INVALID_STATE");

    std::optional<size_t> idx;
    for (size_t i = 0; i < record.outputs.size(); ++i) {
        if (record.outputs[i] == output_id) {
            idx = i;
            break;
        }
    }
    ensure_op(idx.has_value(), "NEED_EVIDENCE");

    auto [asset_ptr, bytes] = ledger.read_asset(scope, output_id);
    ensure_op(
        *idx < record.job.output_hashes.size() &&
            record.job.output_hashes[*idx] == asset_ptr->sha256,
        "ASSET_MISMATCH");

    asset_tray_permitted(scope, *asset_ptr);
    auto [width, height] = verify_tray_png(*asset_ptr, bytes);

    TraySelection selection{
        record.job.project_id,
        record.job.base_rev,
        request_id,
        *asset_ptr,
        width,
        height,
        std::move(replaces),
    };
    return {TrayPreview(std::move(selection)), std::move(bytes)};
}

TrayVersion AssetTray::confirm(
    const StudioLedger& ledger,
    const Scope& scope,
    const TrayPreview& preview_obj,
    const std::function<Id(const TraySelection&)>& approval) {
    const TraySelection& s = preview_obj.selection();
    ensure_op(s.project_id.value == scope.project_id && s.base_rev.value == scope.revision, "STALE_BASE");

    auto [current, bytes] = preview(ledger, scope, s.request_id, s.asset.id, s.replaces);
    ensure_op(current.selection() == s, "ASSET_MISMATCH");

    Id approval_ref = approval(s);
    auto vr = validate(approval_ref, scope);
    if (!vr.is_ok()) throw_op(vr.error());
    ensure_op(scope.authorize && scope.authorize(Purpose::Approval, approval_ref.value), "DENIED");

    TrayVersion version{s, approval_ref};
    auto versions = load();
    auto local = list(scope);

    for (const auto& old : local) {
        if (old.selection.asset.id == s.asset.id || old.approval_ref == version.approval_ref) {
            ensure_op(old == version, "ID_REUSE");
            (void)store_.verified_bytes(scope.project_id, s.asset);
            return version;
        }
    }

    if (s.replaces.has_value()) {
        const Id& prev = *s.replaces;
        bool has_prev = false;
        bool already_replaced = false;
        for (const auto& v : local) {
            if (v.selection.asset.id == prev) has_prev = true;
            if (v.selection.replaces.has_value() && *v.selection.replaces == prev) already_replaced = true;
        }
        ensure_op(has_prev && !already_replaced, "STALE_BASE");
    }

    store_.stage(scope.project_id, s.asset, bytes);
    (void)store_.verified_bytes(scope.project_id, s.asset);

    versions.push_back(version);
    auto data = encode_manifest(versions);
    asset_tray_permitted(scope, s.asset);
    ensure_op(scope.authorize && scope.authorize(Purpose::Approval, version.approval_ref.value), "DENIED");
    store_.commit(data);
    return version;
}

} // namespace kaiwu::cli::ops
