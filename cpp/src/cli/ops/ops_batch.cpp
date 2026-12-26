#include "cli/ops/ops_batch.hpp"

#include "base/crypto.hpp"
#include "cli/ops/ops_util.hpp"

#include <algorithm>
#include <cmath>
#include <set>

namespace kaiwu::cli::ops {

using kaiwu::base::Json;
using namespace kaiwu::contracts::v37;

namespace {

Hash batch_digest(const Json& v) {
    return Hash{canonical_digest_hex(v)};
}

Id batch_key(const Json& v) {
    return Id{"batch-" + canonical_digest_hex(v)};
}

Id batch_plan_id(std::string_view project_id, const Id& batch_id) {
    return batch_key(Json::array({Json("import"), Json(project_id), to_json(batch_id)}));
}

Id batch_fill_id(const BatchPlan& p, uint32_t line) {
    return batch_key(Json::array({
        Json("fill"),
        to_json(p.project_id),
        to_json(p.batch_id),
        Json(static_cast<uint64_t>(line)),
    }));
}

void check_batch_text(std::string_view v) {
    ensure_op(
        !is_blank_utf8(v) && utf8_char_count(v) <= 256 && !utf8_has_control_or_nonchar(v),
        "INVALID_TEXT");
}

bool is_hex_color_7(std::string_view s) noexcept {
    if (s.size() != 7 || s[0] != '#') return false;
    for (size_t i = 1; i < 7; ++i) {
        char c = s[i];
        if (!((c >= '0' && c <= '9') || (c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F'))) {
            return false;
        }
    }
    return true;
}

void check_batch_plan(const BatchPlan& p, const Scope& s) {
    ensure_op(p.project_id.value == s.project_id, "DENIED");
    ensure_op(p.base_rev.value == s.revision, "STALE_BASE");
    const BatchBrand& b = p.brand;

    validate_all_op(
        s, p.project_id, p.batch_id, p.source_ref, p.approval_ref, b.id, b.logo_id, b.license_ref);
    ensure_op(
        s.authorize &&
            s.authorize(Purpose::Origin, p.source_ref.value) &&
            s.authorize(Purpose::License, b.license_ref.value) &&
            s.authorize(Purpose::Approval, p.approval_ref.value),
        "DENIED");

    validate_all_op(s, b.logo_hash, b.version, p.base_rev);
    ensure_op(
        b.version.value > 0 && is_hex_color_7(b.primary) &&
            b.min_width_px > 0.0 && b.clear_space_px > 0.0,
        "INVALID_BRAND");
    check_batch_text(b.font);

    ensure_op(!p.rows.empty(), "EMPTY_BATCH");
    std::set<uint32_t> lines;
    std::set<std::string> skus;
    for (const auto& r : p.rows) {
        ensure_op(r.line > 0 && lines.insert(r.line).second && skus.insert(r.sku.value).second, "DUPLICATE_ID");
        validate_all_op(s, r.sku, r.photo_id, r.qr_id);
        check_batch_text(r.sku.value);
        check_batch_text(r.name);
        check_batch_text(r.model);
        check_batch_text(r.date);
        if (!r.parameter.empty()) check_batch_text(r.parameter);
    }

    std::set<std::string> size_ids;
    std::set<std::pair<uint32_t, uint32_t>> dims;
    for (const auto& z : p.sizes) {
        require_op_ok(validate(z.id, s));
        ensure_op(size_ids.insert(z.id.value).second && dims.emplace(z.width, z.height).second, "DUPLICATE_ID");
        ensure_op(
            z.width >= 256 && z.width <= 16384 && z.height >= 256 && z.height <= 16384,
            "INVALID_SIZE");
    }
}

Asset make_batch_asset(const BatchPlan& p, Id id, std::string_view mime, const std::vector<uint8_t>& data) {
    return Asset{
        std::move(id),
        Hash{kaiwu::base::sha256_hex(data)},
        Nat{static_cast<uint64_t>(data.size())},
        std::string(mime),
        p.source_ref,
        p.brand.license_ref,
        {p.batch_id},
        std::nullopt,
    };
}

JobRequest build_batch_request(const BatchPlan& p, const BatchRow& r, const BatchSize& z, const Id& req_id) {
    std::vector<Id> inputs = {p.brand.logo_id};
    for (const Id* extra : {&r.photo_id, &r.qr_id}) {
        if (std::find(inputs.begin(), inputs.end(), *extra) == inputs.end()) {
            inputs.push_back(*extra);
        }
    }
    Command cmd{
        p.project_id,
        p.base_rev,
        req_id,
        Action::ImageGenerate,
        batch_digest(Json::array({Json("local-svg-v1"), to_json(p.brand), to_json(r), to_json(z)})),
        p.approval_ref,
    };
    return JobRequest{
        std::move(cmd),
        "kaiwu-local",
        "batch-svg-v1",
        batch_key(Json::array({Json("local"), to_json(p.project_id)})),
        p.batch_id,
        p.approval_ref,
        std::move(inputs),
    };
}

std::string svg_escape(std::string_view s) {
    std::string out;
    out.reserve(s.size());
    for (char c : s) {
        switch (c) {
            case '&': out += "&amp;"; break;
            case '<': out += "&lt;"; break;
            case '>': out += "&gt;"; break;
            case '"': out += "&quot;"; break;
            default: out.push_back(c); break;
        }
    }
    return out;
}

std::string fmt_num(double v) {
    return kaiwu::base::format_ecmascript_number(v);
}

std::pair<std::string, double> batch_png_data(
    const StudioLedger& ledger,
    const Scope& scope,
    const Id& id,
    const Hash* expected_logo_hash) {
    auto [a, data] = ledger.read_asset(scope, id);
    ensure_op(expected_logo_hash == nullptr || *expected_logo_hash == a->sha256, "LOGO_CHANGED");
    ensure_op(a->mime == "image/png" && a->bytes.value <= 16ull * 1024ull * 1024ull, "INVALID_IMAGE");

    PngDecodeOptions opts;
    opts.reject_apng = false;
    opts.verify_checksums = false;
    opts.max_output_bytes = 64ull * 1024ull * 1024ull;
    PngDecodeResult decoded;
    try {
        decoded = decode_png_strict(data.data(), data.size(), opts);
    } catch (...) {
        throw_op("INVALID_IMAGE");
    }

    return {
        "data:image/png;base64," + kaiwu::base::base64_encode(data),
        static_cast<double>(decoded.info.height) / static_cast<double>(decoded.info.width),
    };
}

std::vector<uint8_t> render_batch_svg(
    const StudioLedger& ledger,
    const Scope& scope,
    const BatchPlan& p,
    const BatchRow& r,
    const BatchSize& z) {
    const BatchBrand& b = p.brand;
    auto [logo, ratio] = batch_png_data(ledger, scope, b.logo_id, &b.logo_hash);
    auto photo = batch_png_data(ledger, scope, r.photo_id, nullptr).first;
    auto qr = batch_png_data(ledger, scope, r.qr_id, nullptr).first;

    double w = static_cast<double>(z.width);
    double h = static_cast<double>(z.height);
    double u = std::min(w, h);
    double margin = u * 0.06;
    double lw = std::min(w * 0.35, h * 0.12 / ratio);
    ensure_op(lw >= b.min_width_px && u * 0.04 >= b.clear_space_px, "BRAND_CLEARANCE");
    double lh = lw * ratio;

    const bool landscape = (w > h);
    const double x = landscape ? (w * 0.54) : margin;
    const double y = landscape ? (h * 0.12) : (h * 0.22);
    const double pw = landscape ? (w * 0.40) : (w - 2.0 * margin);
    const double ph = landscape ? (h * 0.76) : (h * 0.32);
    const double tx = margin;
    const double ty = landscape ? (h * 0.32) : (h * 0.63);
    const double tw = landscape ? (w * 0.43) : (w * 0.62);

    std::string svg;
    svg.reserve(logo.size() + photo.size() + qr.size() + 1024);
    svg += "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"" + fmt_num(w) +
           "\" height=\"" + fmt_num(h) +
           "\" viewBox=\"0 0 " + fmt_num(w) + " " + fmt_num(h) +
           "\" data-line=\"" + std::to_string(r.line) +
           "\" data-size=\"" + svg_escape(z.id.value) + "\">\n"
           " <rect width=\"100%\" height=\"100%\" fill=\"white\"/>\n"
           " <rect width=\"100%\" height=\"" + fmt_num(u * 0.009) + "\" fill=\"" + b.primary + "\"/>\n"
           " <image id=\"logo\" x=\"" + fmt_num(margin) + "\" y=\"" + fmt_num(margin) +
           "\" width=\"" + fmt_num(lw) + "\" height=\"" + fmt_num(lh) + "\" href=\"" + logo + "\"/>\n"
           " <image id=\"photo\" x=\"" + fmt_num(x) + "\" y=\"" + fmt_num(y) +
           "\" width=\"" + fmt_num(pw) + "\" height=\"" + fmt_num(ph) + "\" href=\"" + photo + "\"/>\n"
           " <g font-family=\"" + svg_escape(b.font) + "\" fill=\"rgb(24,34,48)\">";

    const std::pair<const char*, const std::string*> fields[5] = {
        {"name", &r.name},
        {"model", &r.model},
        {"parameter", &r.parameter},
        {"date", &r.date},
        {"sku", &r.sku.value},
    };
    for (int i = 0; i < 5; ++i) {
        const auto& val = *fields[i].second;
        double fs = std::min(u * (i == 0 ? 0.06 : 0.035), tw / static_cast<double>(utf8_char_count(val)));
        double fy = ty + static_cast<double>(i) * u * 0.068;
        svg += "<text id=\"";
        svg += fields[i].first;
        svg += "\" x=\"" + fmt_num(tx) + "\" y=\"" + fmt_num(fy) +
               "\" font-size=\"" + fmt_num(fs) + "\">" + svg_escape(val) + "</text>";
    }

    double q = u * 0.16;
    double qx = landscape ? margin : (w - margin - q);
    svg += "</g><image id=\"qr\" x=\"" + fmt_num(qx) + "\" y=\"" + fmt_num(h - margin - q) +
           "\" width=\"" + fmt_num(q) + "\" height=\"" + fmt_num(q) + "\" href=\"" + qr + "\"/></svg>";

    return op_str_bytes(svg);
}

} // namespace

// --- JSON Conversions ---

Json to_json(const BatchBrand& b) {
    return Json::object({
        {"id", to_json(b.id)},
        {"version", to_json(b.version)},
        {"logoId", to_json(b.logo_id)},
        {"logoHash", to_json(b.logo_hash)},
        {"primary", Json(b.primary)},
        {"font", Json(b.font)},
        {"licenseRef", to_json(b.license_ref)},
        {"minWidthPx", Json(b.min_width_px)},
        {"clearSpacePx", Json(b.clear_space_px)},
    });
}

BatchBrand batch_brand_from_json(const Json& j) {
    const auto& obj = op_exact_obj(j, 9);
    return BatchBrand{
        op_wire_field<Id>(obj, "id"),
        op_wire_field<Nat>(obj, "version"),
        op_wire_field<Id>(obj, "logoId"),
        op_wire_field<Hash>(obj, "logoHash"),
        op_str(obj, "primary"),
        op_str(obj, "font"),
        op_wire_field<Id>(obj, "licenseRef"),
        op_finite_double(obj, "minWidthPx"),
        op_finite_double(obj, "clearSpacePx"),
    };
}

Json to_json(const BatchRow& r) {
    return Json::object({
        {"line", Json(static_cast<uint64_t>(r.line))},
        {"sku", to_json(r.sku)},
        {"name", Json(r.name)},
        {"model", Json(r.model)},
        {"date", Json(r.date)},
        {"parameter", Json(r.parameter)},
        {"photoId", to_json(r.photo_id)},
        {"qrId", to_json(r.qr_id)},
    });
}

BatchRow batch_row_from_json(const Json& j) {
    const auto& obj = op_exact_obj(j, 8);
    return BatchRow{
        op_u32(obj, "line"),
        op_wire_field<Id>(obj, "sku"),
        op_str(obj, "name"),
        op_str(obj, "model"),
        op_str(obj, "date"),
        op_str(obj, "parameter"),
        op_wire_field<Id>(obj, "photoId"),
        op_wire_field<Id>(obj, "qrId"),
    };
}

Json to_json(const BatchSize& z) {
    return Json::object({
        {"id", to_json(z.id)},
        {"width", Json(static_cast<uint64_t>(z.width))},
        {"height", Json(static_cast<uint64_t>(z.height))},
    });
}

BatchSize batch_size_from_json(const Json& j) {
    const auto& obj = op_exact_obj(j, 3);
    return BatchSize{
        op_wire_field<Id>(obj, "id"),
        op_u32(obj, "width"),
        op_u32(obj, "height"),
    };
}

Json to_json(const BatchPlan& p) {
    return Json::object({
        {"projectId", to_json(p.project_id)},
        {"baseRev", to_json(p.base_rev)},
        {"batchId", to_json(p.batch_id)},
        {"sourceRef", to_json(p.source_ref)},
        {"approvalRef", to_json(p.approval_ref)},
        {"brand", to_json(p.brand)},
        {"rows", op_to_json_array(p.rows)},
        {"sizes", op_to_json_array(p.sizes)},
    });
}

BatchPlan batch_plan_from_json(const Json& j) {
    const auto& obj = op_exact_obj(j, 8);
    const auto& rows_j = op_arr(obj, "rows");
    const auto& sizes_j = op_arr(obj, "sizes");
    ensure_op(sizes_j.size() == 3, "INVALID_WIRE");

    std::vector<BatchRow> rows;
    rows.reserve(rows_j.size());
    for (const auto& rj : rows_j) rows.push_back(batch_row_from_json(rj));

    return BatchPlan{
        op_wire_field<Id>(obj, "projectId"),
        op_wire_field<Nat>(obj, "baseRev"),
        op_wire_field<Id>(obj, "batchId"),
        op_wire_field<Id>(obj, "sourceRef"),
        op_wire_field<Id>(obj, "approvalRef"),
        batch_brand_from_json(op_field(obj, "brand")),
        std::move(rows),
        {batch_size_from_json(sizes_j[0]), batch_size_from_json(sizes_j[1]), batch_size_from_json(sizes_j[2])},
    };
}

Json to_json(const BatchItem& item) {
    Json::Object obj;
    obj.insert_or_assign("line", Json(static_cast<uint64_t>(item.line)));
    obj.insert_or_assign("sku", to_json(item.sku));
    obj.insert_or_assign("size", to_json(item.size));
    obj.insert_or_assign("requestId", to_json(item.request_id));
    obj.insert_or_assign("retries", Json(static_cast<uint64_t>(item.retries)));
    obj.insert_or_assign("state", Json(item.state));
    if (item.output.has_value()) {
        obj.insert_or_assign("output", to_json(*item.output));
    }
    return Json(std::move(obj));
}

// --- Core Batch Functions ---

BatchPlan batch_reopen(const StudioLedger& ledger, const Scope& scope, const Id& batch_id) {
    auto bytes = ledger.read_asset(scope, batch_plan_id(scope.project_id, batch_id)).second;
    BatchPlan p = batch_plan_from_json(op_parse_json_bytes(bytes));
    ensure_op(p.batch_id == batch_id, "ID_REUSE");
    check_batch_plan(p, scope);

    for (auto& row : p.rows) {
        if (row.parameter.empty()) {
            try {
                auto fbytes = ledger.read_asset(scope, batch_fill_id(p, row.line)).second;
                Json fp = op_parse_json_bytes(fbytes);
                ensure_op(fp.is_string(), "INVALID_WIRE");
                row.parameter = fp.as_string();
            } catch (const StudioOpError& e) {
                if (e.code != "NEED_EVIDENCE") throw;
            }
        }
    }
    check_batch_plan(p, scope);
    return p;
}

std::vector<std::vector<uint8_t>> batch_samples(
    const StudioLedger& ledger,
    const Scope& scope,
    const BatchPlan& p,
    const std::function<void(const BatchPlan&)>& permit_preview) {
    check_batch_plan(p, scope);
    permit_preview(p);

    std::vector<const BatchRow*> complete;
    for (const auto& r : p.rows) {
        if (!r.parameter.empty()) complete.push_back(&r);
    }
    std::vector<std::vector<uint8_t>> out;
    out.reserve(3);
    for (size_t i = 0; i < 3; ++i) {
        ensure_op(i < complete.size(), "NEED_THREE_ROWS");
        out.push_back(render_batch_svg(ledger, scope, p, *complete[i], p.sizes[i]));
    }
    return out;
}

std::vector<BatchItem> batch_run_registered(
    StudioLedger& ledger,
    const Scope& scope,
    const BatchPlan& p,
    size_t limit,
    const std::function<void(const BatchPlan&)>& authorize,
    const std::function<void(const Id&, const Hash*)>& register_fn) {
    check_batch_plan(p, scope);
    authorize(p);
    ensure_op(ledger.read_asset(scope, p.brand.logo_id).first->sha256 == p.brand.logo_hash, "LOGO_CHANGED");

    Id pid = batch_plan_id(scope.project_id, p.batch_id);
    std::vector<std::pair<Id, std::vector<uint8_t>>> fills;
    bool is_new_plan = false;

    try {
        BatchPlan old = batch_reopen(ledger, scope, p.batch_id);
        ensure_op(old.rows.size() == p.rows.size(), "ID_REUSE");
        for (size_t i = 0; i < old.rows.size(); ++i) {
            if (old.rows[i].parameter.empty() && !p.rows[i].parameter.empty()) {
                old.rows[i].parameter = p.rows[i].parameter;
                fills.emplace_back(batch_fill_id(p, p.rows[i].line), op_str_bytes(kaiwu::base::dump_json(Json(p.rows[i].parameter))));
            }
        }
        ensure_op(old == p, "ID_REUSE");
    } catch (const StudioOpError& e) {
        if (e.code == "NEED_EVIDENCE") {
            is_new_plan = true;
            fills.emplace_back(pid, op_str_bytes(kaiwu::base::dump_json(to_json(p))));
        } else {
            throw;
        }
    }

    BatchPlan original = is_new_plan
        ? p
        : batch_plan_from_json(op_parse_json_bytes(ledger.read_asset(scope, pid).second));

    for (const auto& [k, data] : fills) {
        ledger.import_asset(scope, make_batch_asset(p, k, "application/json", data), data);
    }

    std::vector<BatchItem> items;
    for (size_t row_idx = 0; row_idx < p.rows.size(); ++row_idx) {
        const BatchRow& r = p.rows[row_idx];
        const BatchRow& initial = original.rows[row_idx];
        for (const BatchSize& z : p.sizes) {
            BatchItem item{
                r.line,
                r.sku,
                z,
                batch_key(Json::array({
                    to_json(p.project_id),
                    to_json(p.batch_id),
                    Json(static_cast<uint64_t>(r.line)),
                    to_json(z.id),
                })),
                0,
                "MISSING_PARAMETER",
                std::nullopt,
            };

            if (!r.parameter.empty()) {
                JobRequest req = build_batch_request(p, r, z, item.request_id);
                std::optional<JobRecord> existing;
                try {
                    const JobRecord& rec = ledger.inspect(scope, item.request_id);
                    ensure_op(rec.request == req, "ID_REUSE");
                    existing = rec;
                } catch (const StudioOpError& e) {
                    if (e.code != "NEED_EVIDENCE") throw;
                }

                if (existing.has_value()) {
                    item.retries = initial.parameter.empty() ? 1 : 0;
                    if (existing->charge() == Charge::Unknown || existing->job.state != JobState::Received) {
                        item.state = "RECONCILE";
                    } else {
                        for (const auto& inp : req.inputs) (void)ledger.read_asset(scope, inp);
                        Id output_id = batch_key(Json::array({Json("svg"), to_json(item.request_id)}));
                        const Asset* out_ptr = ledger.read_asset(scope, output_id).first;
                        ensure_op(
                            existing->outputs.size() == 1 && existing->outputs[0] == output_id &&
                                existing->job.output_hashes.size() == 1 &&
                                existing->job.output_hashes[0] == out_ptr->sha256 &&
                                out_ptr->mime == "image/svg+xml",
                            "ASSET_MISMATCH");
                        register_fn(item.request_id, nullptr);
                        register_fn(item.request_id, &out_ptr->sha256);
                        item.output = *out_ptr;
                        item.state = "DONE";
                    }
                } else if (limit == 0) {
                    item.state = "QUEUED";
                } else {
                    register_fn(item.request_id, nullptr);
                    auto bytes = render_batch_svg(ledger, scope, p, r, z);
                    Asset out = make_batch_asset(
                        p, batch_key(Json::array({Json("svg"), to_json(item.request_id)})), "image/svg+xml", bytes);
                    try {
                        JobDispatch d = ledger.submit(scope, req, [&](const Job&) { authorize(p); });
                        ensure_op(d.is_send_once, "REOPEN_REQUIRED");
                        item.retries = initial.parameter.empty() ? 1 : 0;
                        ledger.receive(scope, item.request_id, {{out, bytes}});
                        ledger.account(
                            scope,
                            item.request_id,
                            JobUsage{
                                batch_key(Json::array({Json("local"), to_json(item.request_id)})),
                                Nat{0},
                                Nat{0},
                                Nat{1},
                                Charge::NotCharged,
                            });
                        register_fn(item.request_id, &out.sha256);
                        item.output = std::move(out);
                        item.state = "DONE";
                        limit -= 1;
                    } catch (const StudioOpError& e) {
                        if (e.code == "ACCOUNT_BUSY" || e.code == "RECONCILE") {
                            item.state = "RECONCILE";
                        } else {
                            throw;
                        }
                    }
                }
            }
            items.push_back(std::move(item));
        }
    }
    return items;
}

} // namespace kaiwu::cli::ops
