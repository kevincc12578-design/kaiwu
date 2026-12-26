#include "cli/ops/ops_gflow.hpp"

#include "base/crypto.hpp"
#include "base/fs_util.hpp"
#include "base/proc.hpp"
#include "cli/ops/ops_util.hpp"

#include <algorithm>
#include <array>
#include <cmath>

namespace kaiwu::cli::ops {

namespace fs = std::filesystem;
using kaiwu::base::Json;
using namespace kaiwu::contracts::v37;
using namespace kaiwu::server::security;

namespace {

constexpr uint64_t kGflowLimit = 50ull * 1024ull * 1024ull;
constexpr const char* kGflowOutput = "result.png";
constexpr const char* kGflowInput = "reference.png";

// Embedded verbatim from scripts/v37/providers/catalog_match.py
constexpr const char* kCatalogMatchPy = R"PY("""Embedded in kaiwu-cli. Compare one local gflow 0.117 output, never infer a charge."""
import json
import os
from pathlib import Path
import sqlite3
import sys


def lookup(db, profile, project, media, mode, model, aspect, prompt_hash):
    # Do not open paths recorded by the provider or select prompts, URLs or metadata.
    with sqlite3.connect(db.as_uri() + "?mode=ro", uri=True, timeout=2) as conn:
        conn.execute("PRAGMA query_only = ON")
        conn.execute("PRAGMA trusted_schema = OFF")
        rows = conn.execute("""
            SELECT o.command, o.mode, o.model, o.aspect_ratio, o.prompt_hash,
                   o.prompt_redacted, o.status, a.kind, a.status, a.model,
                   a.aspect_ratio, a.width, a.height, f.sha256, f.bytes,
                   (SELECT count(*) FROM operation_assets x
                    WHERE x.operation_id=o.id AND x.role='output')
            FROM operations o
            JOIN operation_assets link ON link.operation_id=o.id AND link.role='output'
            JOIN assets a ON a.id=link.asset_id AND a.profile_name=o.profile_name
                         AND a.flow_project_id=o.flow_project_id
            JOIN local_files f ON f.asset_id=a.id AND f.profile_name=a.profile_name
            WHERE o.profile_name=? AND o.flow_project_id=? AND a.flow_media_id=?
              AND f.superseded_at IS NULL
            LIMIT 2
        """, (profile, project, media)).fetchall()
        if len(rows) != 1:
            return None
        row = rows[0]
        if (row[:9] != ("image " + mode, mode, model, aspect, prompt_hash,
                        1, "succeeded", "image", "ready")
                or row[10] != aspect or row[15] != 1):
            return None
        return dict(model_observed=row[9] == model, width=row[11], height=row[12],
                    sha256=row[13], size=row[14])


if __name__ == "__main__":
    path = Path(os.environ["GFLOW_CLI_DB_PATH"])
    if not path.is_file() or path.is_symlink():
        sys.exit(1)
    print(json.dumps(lookup(path, *sys.argv[1:])))
)PY";

std::pair<uint32_t, uint32_t> decode_gflow_png(const std::vector<uint8_t>& data) {
    PngDecodeOptions opts;
    opts.reject_apng = true;
    opts.verify_checksums = true;
    opts.max_output_bytes = 128ull * 1024ull * 1024ull;
    auto res = decode_png_strict(data.data(), data.size(), opts);
    return {res.info.width, res.info.height};
}

struct GflowReplyImage {
    std::string media_name;
    std::string prompt;
    std::optional<std::string> model_name_type;
    std::string aspect_ratio;
    uint32_t width = 0;
    uint32_t height = 0;
    std::string local_path;

    std::vector<uint8_t> read_verified(const fs::path& cwd, const GflowParams& params) const {
        fs::path path = cwd / kGflowOutput;
        ensure_op(
            local_path == kGflowOutput || local_path == kaiwu::base::path_to_utf8(path),
            "INVALID_IMAGE");
        auto sz = plain_file_size(path);
        ensure_op(sz.has_value() && *sz >= 8192 && *sz <= kGflowLimit, "INVALID_IMAGE");
        auto data = read_file_bounded(path, kGflowLimit, "INVALID_IMAGE", "INVALID_IMAGE");
        std::pair<uint32_t, uint32_t> dims;
        try {
            dims = decode_gflow_png(data);
        } catch (...) {
            throw_op("INVALID_IMAGE");
        }
        auto [x, y, _] = params.ratio();
        uint64_t lhs = static_cast<uint64_t>(dims.first) * y;
        uint64_t rhs = static_cast<uint64_t>(dims.second) * x;
        uint64_t diff = (lhs >= rhs) ? (lhs - rhs) : (rhs - lhs);
        ensure_op(dims.first == width && dims.second == height && diff * 100u <= rhs, "INVALID_IMAGE");
        return data;
    }
};

struct GflowReply {
    std::string status;
    std::string command;
    std::string mode;
    std::string project_id;
    std::string model;
    uint32_t count = 0;
    std::vector<GflowReplyImage> images;
    std::optional<uint32_t> ref_count;
    bool retried = false;
};

GflowReply parse_gflow_reply(const std::vector<uint8_t>& raw) {
    Json parsed = op_parse_json_bytes(raw, "INVALID_RESPONSE");
    const auto& obj = op_obj(parsed, "INVALID_RESPONSE");
    op_allow_keys(
        obj,
        {"status", "command", "mode", "project_id", "model", "count", "images",
         "ref_count", "retried", "route", "visibility"},
        7,
        "INVALID_RESPONSE");

    GflowReply reply;
    reply.status = op_str(obj, "status", "INVALID_RESPONSE");
    reply.command = op_str(obj, "command", "INVALID_RESPONSE");
    reply.mode = op_str(obj, "mode", "INVALID_RESPONSE");
    reply.project_id = op_str(obj, "project_id", "INVALID_RESPONSE");
    reply.model = op_str(obj, "model", "INVALID_RESPONSE");
    reply.count = op_u32(obj, "count", "INVALID_RESPONSE");
    reply.retried = op_bool(obj, "retried", "INVALID_RESPONSE");
    reply.ref_count = op_opt_u32(obj, "ref_count", "INVALID_RESPONSE");

    for (const auto& ij : op_arr(obj, "images", "INVALID_RESPONSE")) {
        const auto& iobj = op_obj(ij, "INVALID_RESPONSE");
        op_allow_keys(
            iobj,
            {"media_name", "prompt", "model_name_type", "aspect_ratio", "dimensions", "local_path",
             "workflow_id", "seed", "fife_url", "is_signed_url"},
            5,
            "INVALID_RESPONSE");
        const auto& dims = op_exact_keys(op_field(iobj, "dimensions", "INVALID_RESPONSE"), {"width", "height"}, "INVALID_RESPONSE");
        reply.images.push_back(GflowReplyImage{
            op_str(iobj, "media_name", "INVALID_RESPONSE"),
            op_str(iobj, "prompt", "INVALID_RESPONSE"),
            op_opt_str(iobj, "model_name_type", "INVALID_RESPONSE"),
            op_str(iobj, "aspect_ratio", "INVALID_RESPONSE"),
            op_u32(dims, "width", "INVALID_RESPONSE"),
            op_u32(dims, "height", "INVALID_RESPONSE"),
            op_str(iobj, "local_path", "INVALID_RESPONSE"),
        });
    }
    return reply;
}

const char* gflow_interrupt_reason(std::string_view code) noexcept {
    if (code == "INTERRUPTED") return "GFLOW_INTERRUPTED";
    if (code == "COMMAND_FAILED") return "GFLOW_EXIT";
    if (code == "INVALID_IMAGE" || code == "ECHOED_REFERENCE") return "GFLOW_IMAGE";
    if (code == "INVALID_RESPONSE") return "GFLOW_MISMATCH";
    if (code == "MODEL_UNVERIFIED") return "GFLOW_MODEL_UNVERIFIED";
    return "GFLOW_UNVERIFIED";
}

} // namespace

// --- GflowParams ---

std::tuple<uint64_t, uint64_t, const char*> GflowParams::ratio() const {
    struct AspectSpec {
        std::string_view key;
        uint64_t w;
        uint64_t h;
        const char* proto;
    };
    static constexpr AspectSpec kAspects[] = {
        {"16:9", 16, 9, "IMAGE_ASPECT_RATIO_LANDSCAPE"},
        {"9:16", 9, 16, "IMAGE_ASPECT_RATIO_PORTRAIT"},
        {"1:1", 1, 1, "IMAGE_ASPECT_RATIO_SQUARE"},
        {"4:3", 4, 3, "IMAGE_ASPECT_RATIO_LANDSCAPE_FOUR_THREE"},
        {"3:4", 3, 4, "IMAGE_ASPECT_RATIO_PORTRAIT_THREE_FOUR"},
    };
    for (const auto& a : kAspects) {
        if (aspect == a.key) return {a.w, a.h, a.proto};
    }
    throw_op("INVALID_WIRE");
}

Hash GflowParams::payload() const {
    (void)ratio();
    std::string trimmed = trim_utf8_whitespace(prompt);
    ensure_op(
        !trimmed.empty() &&
            prompt.size() <= 8192 &&
            trimmed.front() != '-' &&
            prompt.find('@') == std::string::npos &&
            !utf8_has_control(prompt),
        "INVALID_WIRE");
    return Hash{canonical_digest_hex(to_json(*this))};
}

Json to_json(const GflowParams& p) {
    return Json::object({{"prompt", Json(p.prompt)}, {"aspect", Json(p.aspect)}});
}

GflowParams gflow_params_from_json(const Json& j) {
    const auto& obj = op_exact_keys(j, {"prompt", "aspect"});
    return GflowParams{op_str(obj, "prompt"), op_str(obj, "aspect")};
}

// --- GflowRights ---

void GflowRights::check(const Scope& s) const {
    validate_all_op(s, source_ref, license_ref);
    validate_v37_ids(scope, s);
    ensure_op(
        !scope.empty() &&
            s.authorize &&
            s.authorize(Purpose::Origin, source_ref.value) &&
            s.authorize(Purpose::License, license_ref.value),
        "DENIED");
    if (retention_until.has_value()) {
        require_op_ok(validate(*retention_until, s));
        auto exp = parse_rfc3339(retention_until->value);
        ensure_op(exp.has_value(), "INVALID_WIRE");
        ensure_op(*exp > utc_now_rfc3339_time(), "DENIED");
    }
}

// --- GflowInstallation ---

std::vector<std::string> GflowInstallation::argv_for(const GflowParams& params, bool has_reference) const {
    (void)params.payload();
    ensure_op(is_gflow_token(profile), "DENIED");
    std::vector<std::string> args = {
        "image", "gen", params.prompt,
        "--model", "nano3",
        "--aspect", params.aspect,
        "--count", "1",
        "--profile", profile,
        "--out-file", kGflowOutput,
        "--json",
    };
    if (has_reference) {
        args.emplace_back("--ref");
        args.emplace_back(kGflowInput);
    }
    return args;
}

void GflowInstallation::verify_install() const {
    std::error_code ec;
    std::string fname = kaiwu::base::to_lower_ascii(kaiwu::base::path_to_utf8(executable.filename()));
    ensure_op(
        executable.is_absolute() && fs::is_regular_file(executable, ec) && !ec &&
            (fname == "gflow.exe" || fname == "gflow") &&
            home.is_absolute() && fs::is_directory(home, ec) && !ec,
        "CAPABILITY_GAP");
    std::string err;
    auto bin = kaiwu::base::read_file_bytes(executable, &err);
    ensure_op(bin.has_value() && kaiwu::base::sha256_hex(*bin) == binary_sha256.value, "CAPABILITY_GAP");
}

fs::path GflowInstallation::python_path() const {
    return executable.parent_path() / "python.exe";
}

std::vector<uint8_t> GflowInstallation::execute(
    const fs::path& program,
    const fs::path& cwd,
    const std::vector<std::string>& args,
    int timeout_ms) const {
    kaiwu::base::ProcessOptions opts;
    opts.executable = program;
    opts.args = args;
    opts.cwd = cwd;
    opts.inherit_env = false;
    opts.timeout_ms = timeout_ms;
    opts.hide_window = true;

    for (std::string_view key : {"SystemRoot", "WINDIR", "PATH"}) {
        if (auto v = kaiwu::base::get_env_utf8(key)) opts.env_overrides[std::string(key)] = *v;
    }
    std::string home_u8 = kaiwu::base::path_to_utf8(home);
    std::string cwd_u8 = kaiwu::base::path_to_utf8(cwd);
    for (std::string_view key : {"HOME", "USERPROFILE", "APPDATA", "LOCALAPPDATA", "XDG_CONFIG_HOME", "XDG_DATA_HOME"}) {
        opts.env_overrides[std::string(key)] = home_u8;
    }
    for (std::string_view key : {"TMP", "TEMP", "TMPDIR"}) {
        opts.env_overrides[std::string(key)] = cwd_u8;
    }
    opts.env_overrides["GFLOW_CLI_HOME"] = home_u8;
    opts.env_overrides["GFLOW_CLI_DB_PATH"] = kaiwu::base::path_to_utf8(home / "gflow.db");
    opts.env_overrides["GFLOW_CLI_HISTORY_PROMPTS"] = "redacted";
    opts.env_overrides["GFLOW_CLI_INCIDENT_CAPTURE"] = "0";
    opts.env_overrides["GFLOW_CLI_UPDATE_CHECK"] = "0";
    opts.env_overrides["GFLOW_CLI_TELEMETRY"] = "0";
    opts.env_overrides["GFLOW_CLI_TRANSPORT"] = "direct_http";
    opts.env_overrides["PYTHONUTF8"] = "1";
    opts.env_overrides["PYTHONDONTWRITEBYTECODE"] = "1";
    opts.env_overrides["NO_COLOR"] = "1";

    auto res = kaiwu::base::run_process(opts);
    ensure_op(res.spawned && !res.timed_out && res.stdout_str.size() <= (1024u * 1024u), "INTERRUPTED");
    ensure_op(res.exit_code == 0, "COMMAND_FAILED");
    return op_str_bytes(res.stdout_str);
}

std::vector<uint8_t> GflowInstallation::run_gflow(
    const fs::path& cwd,
    const std::vector<std::string>& args,
    int timeout_ms) const {
    verify_install();
    return execute(executable, cwd, args, timeout_ms);
}

void GflowInstallation::check_version(const fs::path& cwd) const {
    auto raw = run_gflow(cwd, {"--version"}, 15000);
    std::string text = kaiwu::base::to_lower_ascii(kaiwu::base::trim_ascii(op_bytes_view(raw)));
    ensure_op(
        text == "gflow, version 0.117.0" || text == "gflow.exe, version 0.117.0",
        "CAPABILITY_GAP");
}

JobRecord GflowInstallation::submit_nano3(
    OutboundOrigin origin,
    StudioLedger& ledger,
    const Scope& scope,
    const JobRequest& req,
    const GflowParams& params,
    const std::function<std::pair<std::optional<Nat>, GflowRights>(
        const Job&, const Asset*, const OutboundTerms&)>& entitlement) const {
    return ledger.generate_image(
        origin,
        scope,
        req,
        *this,
        params,
        [&](const Job& job, const Asset* input, const OutboundTerms& terms) {
            auto [quote, rights] = entitlement(job, input, terms);
            for (const auto& s : rights.scope) {
                ensure_op(scope.authorize && scope.authorize(Purpose::Permission, s.value), "DENIED");
            }
            return std::make_pair(quote, std::move(rights));
        });
}

JobRecord GflowInstallation::generate(
    StudioLedger& ledger,
    const Scope& scope,
    const JobRequest& req,
    const GflowParams& params,
    const std::function<GflowRights(const Job&, const Asset*)>& approve) const {
    ensure_op(
        req.command.action == Action::ImageGenerate &&
            req.provider == "gflow" &&
            req.model == "nano3" &&
            req.inputs.size() <= 1 &&
            req.command.payload_ref == params.payload(),
        "INVALID_WIRE");
    ensure_op(req.command.approval_ref.has_value() && req.account_ref == account_ref, "DENIED");

    const Id& req_id = req.command.request_id;
    bool exists = false;
    try {
        (void)ledger.inspect(scope, req_id);
        exists = true;
    } catch (...) {}
    if (exists) {
        JobDispatch d = ledger.submit(scope, req, [](const Job&) { throw_op("DENIED"); });
        ensure_op(!d.is_send_once, "RECONCILE");
        return d.existing_record;
    }

    auto args = argv_for(params, !req.inputs.empty());
    ensure_op(is_gflow_token(model) && is_gflow_token(model_name_type), "CAPABILITY_GAP");

    std::optional<std::pair<Asset, std::vector<uint8_t>>> input_pair;
    if (!req.inputs.empty()) {
        auto [asset_ptr, data] = ledger.read_asset(scope, req.inputs[0]);
        ensure_op(asset_ptr->mime == "image/png" && asset_ptr->bytes.value <= kGflowLimit, "INVALID_IMAGE");
        ensure_op(data.size() <= kGflowLimit, "SIZE_LIMIT");
        ensure_op(kaiwu::base::sha256_hex(data) == asset_ptr->sha256.value, "NEED_EVIDENCE");
        try {
            (void)decode_gflow_png(data);
        } catch (...) {
            throw_op("INVALID_IMAGE");
        }
        input_pair = std::make_pair(*asset_ptr, std::move(data));
    }

    ensure_op(work_root.is_absolute(), "DENIED");
    ScopedTempDir tmp = ScopedTempDir::create_in(work_root, ".gflow-work-");
    const fs::path& cwd = tmp.path();

    std::optional<GflowRights> rights;
    JobDispatch dispatch = ledger.submit(scope, req, [&](const Job& job) {
        GflowRights grant = approve(job, input_pair ? &input_pair->first : nullptr);
        grant.check(scope);
        try {
            ensure_op(model == kGflowNano3Model && model_name_type == kGflowNano3Model, "CAPABILITY_GAP");
            check_version(cwd);
            (void)execute(python_path(), cwd, {"-I", "-S", "-B", "-c", "import sqlite3"}, 10000);
        } catch (...) {
            throw_op("CAPABILITY_GAP");
        }
        rights = std::move(grant);
    });

    if (!dispatch.is_send_once) {
        return dispatch.existing_record;
    }

    const Job& job = dispatch.sent_job;
    try {
        if (input_pair.has_value()) {
            (void)ledger.read_asset(scope, input_pair->first.id);
            create_new_and_sync(cwd / kGflowInput, input_pair->second.data(), input_pair->second.size(), "STORE_IO");
        }
        ensure_op(!path_exists_no_follow(cwd / kGflowOutput), "NEED_EVIDENCE");
        GflowReply reply = parse_gflow_reply(run_gflow(cwd, args, 300000));

        const std::string expected_mode = input_pair.has_value() ? "i2i" : "t2i";
        ensure_op(
            reply.status == "ok" &&
                reply.mode == expected_mode &&
                reply.command == ("image " + expected_mode) &&
                reply.model == model &&
                is_gflow_token(reply.project_id) &&
                reply.count == 1 &&
                reply.images.size() == 1 &&
                reply.ref_count == (input_pair.has_value() ? std::optional<uint32_t>(1u) : std::nullopt) &&
                !reply.retried,
            "INVALID_RESPONSE");

        const GflowReplyImage& img = reply.images[0];
        const char* aspect_enum = std::get<2>(params.ratio());
        ensure_op(
            is_gflow_token(img.media_name) &&
                img.prompt == params.prompt &&
                img.aspect_ratio == aspect_enum,
            "INVALID_RESPONSE");

        ledger.acknowledge(scope, req_id, JobReceipt{reply.project_id, {Id{img.media_name}}});
        ensure_op(img.model_name_type == model_name_type, "MODEL_UNVERIFIED");

        auto data = img.read_verified(cwd, params);
        Hash out_hash{kaiwu::base::sha256_hex(data)};
        ensure_op(!input_pair.has_value() || input_pair->first.sha256 != out_hash, "ECHOED_REFERENCE");

        ensure_op(rights.has_value(), "DENIED");
        rights->check(scope);
        Asset out_asset{
            Id{"gflow-" + job.id.value},
            std::move(out_hash),
            Nat{static_cast<uint64_t>(data.size())},
            "image/png",
            rights->source_ref,
            rights->license_ref,
            rights->scope,
            rights->retention_until,
        };
        ledger.receive(scope, req_id, {{std::move(out_asset), std::move(data)}});
    } catch (const StudioOpError& err) {
        ledger.interrupt(scope, req_id, Id{gflow_interrupt_reason(err.code)});
        throw_op("RECONCILE");
    } catch (...) {
        ledger.interrupt(scope, req_id, Id{"GFLOW_UNVERIFIED"});
        throw_op("RECONCILE");
    }

    return ledger.inspect(scope, req_id);
}

GflowLocalObservation GflowInstallation::inspect_local(
    OutboundOrigin origin,
    const StudioLedger& ledger,
    const Scope& scope,
    const Id& request_id,
    const GflowParams& params) const {
    require_op_ok(require_operator(origin));
    const JobRecord& record = ledger.inspect(scope, request_id);
    ensure_op(record.request.command.payload_ref == params.payload(), "ID_REUSE");
    return lookup(record, kaiwu::base::sha256_hex(params.prompt), std::get<2>(params.ratio()));
}

void GflowInstallation::check_local(
    const StudioLedger& ledger,
    const Scope& scope,
    const GflowCandidate& candidate) const {
    const TraySelection& selected = candidate.selection();
    ensure_op(
        selected.project_id.value == scope.project_id && selected.base_rev.value == scope.revision,
        "STALE_BASE");
    const JobRecord& record = ledger.inspect(scope, selected.request_id);
    const Asset& asset = selected.asset;
    ensure_op(
        record.outputs.size() == 1 && record.outputs[0] == asset.id &&
            record.job.output_hashes.size() == 1 && record.job.output_hashes[0] == asset.sha256,
        "DENIED");
    GflowLocalObservation local = lookup(record, candidate.prompt_hash_, candidate.aspect_);
    ensure_op(
        local.model_observed &&
            local.sha256 == asset.sha256 &&
            local.size == asset.bytes.value &&
            local.width == selected.width &&
            local.height == selected.height,
        "RECONCILE");
}

GflowLocalObservation GflowInstallation::lookup(
    const JobRecord& record,
    const std::string& prompt_hash,
    const char* aspect_enum) const {
    ensure_op(
        record.request.command.action == Action::ImageGenerate &&
            record.request.provider == "gflow" &&
            record.request.model == "nano3" &&
            record.request.account_ref == account_ref &&
            is_gflow_token(profile),
        "DENIED");
    ensure_op(record.media_ids.size() == 1 && record.job.provider_id.has_value(), "RECONCILE");
    const std::string& project = *record.job.provider_id;
    const std::string& media = record.media_ids[0].value;
    ensure_op(is_gflow_token(project) && is_gflow_token(media), "RECONCILE");

    verify_install();
    fs::path py = python_path();
    std::error_code ec;
    ensure_op(fs::is_regular_file(py, ec) && !ec && work_root.is_absolute(), "CAPABILITY_GAP");

    ScopedTempDir tmp = ScopedTempDir::create_in(work_root, ".gflow-cat-");
    std::vector<std::string> args = {
        "-I", "-S", "-B", "-c", kCatalogMatchPy,
        profile, project, media,
        record.request.inputs.empty() ? "t2i" : "i2i",
        kGflowNano3Model, aspect_enum, prompt_hash,
    };

    std::vector<uint8_t> raw;
    try {
        raw = execute(py, tmp.path(), args, 10000);
    } catch (...) {
        throw_op("RECONCILE");
    }

    Json parsed = op_parse_json_bytes(raw, "RECONCILE");
    const auto& obj = op_exact_keys(
        parsed, {"model_observed", "width", "height", "sha256", "size"}, "RECONCILE");
    bool mo = op_bool(obj, "model_observed", "RECONCILE");
    uint32_t w = op_u32(obj, "width", "RECONCILE");
    uint32_t h = op_u32(obj, "height", "RECONCILE");
    uint64_t sz = op_u64(obj, "size", "RECONCILE");
    std::string sha = op_str(obj, "sha256", "RECONCILE");
    ensure_op(w > 0 && h > 0 && sz >= 8192 && sz <= kGflowLimit && is_lower_sha256_hex(sha), "RECONCILE");

    return GflowLocalObservation{mo, w, h, Hash{std::move(sha)}, sz};
}

std::pair<GflowCandidate, std::vector<uint8_t>> GflowInstallation::preview_nano3(
    const StudioLedger& ledger,
    const AssetTray& tray,
    const Scope& scope,
    const Id& request_id,
    const GflowParams& params,
    std::optional<Id> replaces) const {
    const JobRecord& record = ledger.inspect(scope, request_id);
    ensure_op(params.payload() == record.request.command.payload_ref, "ID_REUSE");
    ensure_op(record.outputs.size() == 1, "RECONCILE");

    auto [prev, bytes] = tray.preview(ledger, scope, request_id, record.outputs[0], std::move(replaces));
    GflowCandidate candidate(std::move(prev), kaiwu::base::sha256_hex(params.prompt), std::get<2>(params.ratio()));
    check_local(ledger, scope, candidate);
    return {std::move(candidate), std::move(bytes)};
}

TrayVersion GflowInstallation::adopt_nano3(
    OutboundOrigin origin,
    const StudioLedger& ledger,
    AssetTray& tray,
    const Scope& scope,
    const GflowCandidate& candidate,
    const std::function<Id(const TraySelection&)>& approval) const {
    require_op_ok(require_operator(origin));
    check_local(ledger, scope, candidate);
    return tray.confirm(ledger, scope, candidate.preview_, [&](const TraySelection& sel) -> Id {
        Id decision = approval(sel);
        const JobRecord& sent = ledger.inspect(scope, sel.request_id);
        ensure_op(sent.request.command.approval_ref != decision, "DENIED");
        return decision;
    });
}

// --- StudioLedger::generate_image implementation ---

JobRecord StudioLedger::generate_image(
    OutboundOrigin origin,
    const Scope& scope,
    const JobRequest& req,
    const GflowInstallation& install,
    const GflowParams& params,
    const std::function<std::pair<std::optional<Nat>, GflowRights>(
        const Job&, const Asset*, const OutboundTerms&)>& entitlement) {
    require_op_ok(require_operator(origin));

    std::optional<std::pair<OutboundTerms, uint64_t>> gate_ok;
    std::string gate_err;
    try {
        gate_ok = outbound_gate_checked(req);
    } catch (const StudioOpError& e) {
        gate_err = e.code;
    }

    return install.generate(
        *this,
        scope,
        req,
        params,
        [&](const Job& job, const Asset* input) -> GflowRights {
            ensure_op(gate_ok.has_value(), gate_err.empty() ? "DENIED" : gate_err);
            const auto& [terms, used] = *gate_ok;
            check_outbound_terms(scope, req, terms, input);
            require_op_ok(terms.check_reservation(used));
            auto [quote, rights] = entitlement(job, input, terms);
            require_op_ok(terms.check_budget(used, quote));
            return rights;
        });
}

} // namespace kaiwu::cli::ops
