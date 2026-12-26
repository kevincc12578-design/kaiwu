#include "cli/ops/ops_studio_handlers.hpp"

#include "base/crypto.hpp"
#include "base/fs_util.hpp"
#include "cli/ops/ops_asset_tray.hpp"
#include "cli/ops/ops_batch.hpp"
#include "cli/ops/ops_util.hpp"
#include "contracts/protocol.hpp"

#include <algorithm>
#include <chrono>
#include <cstdio>
#include <memory>
#include <mutex>
#include <set>
#include <vector>

namespace kaiwu::cli::ops {

namespace fs = std::filesystem;
using kaiwu::base::Json;
using kaiwu::project::Access;
using kaiwu::project::Actor;
using kaiwu::project::Service;
using namespace kaiwu::contracts::v37;
namespace pb = kaiwu::project::brand;

namespace {

constexpr const char* kSafeBatchCodes[] = {
    "DENIED",         "INVALID_WIRE",     "ID_REUSE",          "RECHECK_REQUIRED",
    "NEED_EVIDENCE",  "INVALID_BRAND",    "INVALID_TEXT",      "NEED_THREE_ROWS",
    "STALE_BASE",     "BRAND_CLEARANCE",  "LOGO_CHANGED",      "INVALID_IMAGE",
    "DUPLICATE_ID",   "INVALID_SIZE",     "INVALID_ID",        "REOPEN_REQUIRED",
    "ASSET_MISMATCH", "RECONCILE",        "STORE_IO",
};

const char* safe_batch_code(std::string_view msg) noexcept {
    return sanitize_op_code(msg, kSafeBatchCodes);
}

template <typename Fn>
decltype(auto) with_safe_batch(Fn&& fn) {
    try {
        return fn();
    } catch (const StudioOpError& e) {
        throw_op(safe_batch_code(e.code));
    }
}

struct BatchRights {
    std::string basis;
    Time expires_at;

    bool operator==(const BatchRights& other) const = default;
};

struct BatchDraft {
    BatchPlan plan;
    BatchRights rights;
    uint32_t limit = 0;
};

struct BrandIntent {
    enum class Kind { Install, Upgrade, Restore };
    Kind kind = Kind::Install;
    BatchBrand brand;
    std::vector<Id> fills;
};

struct BatchOp {
    enum class Kind {
        Import,
        Directory,
        Kit,
        Review,
        Execute,
        Reopen,
        Read,
        BrandReview,
        BrandApply,
    };
    Kind kind = Kind::Directory;
    std::string png;
    bool licensed = false;
    Id kit_id;
    Nat kit_version{0};
    BatchDraft draft;
    std::string ticket;
    std::string code;
    Id batch_id;
    Id output_id;
    BrandIntent brand_change;
};

struct BatchEnvelope {
    Nat base_rev{0};
    BatchOp op;
};

Json to_json_rights(const BatchRights& r) {
    return Json::object({
        {"basis", Json(r.basis)},
        {"expiresAt", to_json(r.expires_at)},
    });
}

BatchRights parse_rights(const Json& j) {
    const auto& obj = op_exact_keys(j, {"basis", "expiresAt"});
    return BatchRights{op_str(obj, "basis"), op_wire_field<Time>(obj, "expiresAt")};
}

Json to_json_draft(const BatchDraft& d) {
    return Json::object({
        {"plan", to_json(d.plan)},
        {"rights", to_json_rights(d.rights)},
        {"limit", Json(static_cast<uint64_t>(d.limit))},
    });
}

BatchDraft parse_draft(const Json& j) {
    const auto& obj = op_exact_keys(j, {"plan", "rights", "limit"});
    return BatchDraft{
        batch_plan_from_json(op_field(obj, "plan")),
        parse_rights(op_field(obj, "rights")),
        op_u32(obj, "limit"),
    };
}

Json to_json_intent(const BrandIntent& intent) {
    switch (intent.kind) {
        case BrandIntent::Kind::Install:
            return Json::object({
                {"type", Json("install")},
                {"brand", to_json(intent.brand)},
                {"fills", op_to_json_array(intent.fills)},
            });
        case BrandIntent::Kind::Upgrade:
            return Json::object({{"type", Json("upgrade")}, {"brand", to_json(intent.brand)}});
        case BrandIntent::Kind::Restore:
            return Json::object({{"type", Json("restore")}, {"brand", to_json(intent.brand)}});
    }
    return Json::object();
}

BrandIntent parse_intent(const Json& j) {
    const auto& obj = op_obj(j);
    std::string t = op_str(obj, "type");
    BrandIntent out;
    out.brand = batch_brand_from_json(op_field(obj, "brand"));
    if (t == "install") {
        ensure_op(obj.size() == 3, "INVALID_WIRE");
        out.kind = BrandIntent::Kind::Install;
        out.fills = op_wire_vec<Id>(op_field(obj, "fills"));
    } else if (t == "upgrade" || t == "restore") {
        ensure_op(obj.size() == 2, "INVALID_WIRE");
        out.kind = (t == "upgrade") ? BrandIntent::Kind::Upgrade : BrandIntent::Kind::Restore;
    } else {
        throw_op("INVALID_WIRE");
    }
    return out;
}

BatchEnvelope parse_envelope(const Json& j) {
    const auto& env_obj = op_exact_keys(j, {"baseRev", "op"});
    BatchEnvelope env;
    env.base_rev = op_wire_field<Nat>(env_obj, "baseRev");

    const auto& o = op_obj(op_field(env_obj, "op"));
    std::string type = op_str(o, "type");

    if (type == "import") {
        ensure_op(o.size() == 3, "INVALID_WIRE");
        env.op.kind = BatchOp::Kind::Import;
        env.op.png = op_str(o, "png");
        env.op.licensed = op_bool(o, "licensed");
    } else if (type == "directory") {
        ensure_op(o.size() == 1, "INVALID_WIRE");
        env.op.kind = BatchOp::Kind::Directory;
    } else if (type == "kit") {
        ensure_op(o.size() == 3, "INVALID_WIRE");
        env.op.kind = BatchOp::Kind::Kit;
        env.op.kit_id = op_wire_field<Id>(o, "id");
        env.op.kit_version = op_wire_field<Nat>(o, "version");
    } else if (type == "review") {
        ensure_op(o.size() == 2, "INVALID_WIRE");
        env.op.kind = BatchOp::Kind::Review;
        env.op.draft = parse_draft(op_field(o, "draft"));
    } else if (type == "execute") {
        ensure_op(o.size() == 4, "INVALID_WIRE");
        env.op.kind = BatchOp::Kind::Execute;
        env.op.draft = parse_draft(op_field(o, "draft"));
        env.op.ticket = op_str(o, "ticket");
        env.op.code = op_str(o, "code");
    } else if (type == "reopen") {
        ensure_op(o.size() == 2, "INVALID_WIRE");
        env.op.kind = BatchOp::Kind::Reopen;
        env.op.batch_id = op_wire_field<Id>(o, "batchId");
    } else if (type == "read") {
        ensure_op(o.size() == 3, "INVALID_WIRE");
        env.op.kind = BatchOp::Kind::Read;
        env.op.batch_id = op_wire_field<Id>(o, "batchId");
        env.op.output_id = op_wire_field<Id>(o, "output");
    } else if (type == "brandReview") {
        ensure_op(o.size() == 2, "INVALID_WIRE");
        env.op.kind = BatchOp::Kind::BrandReview;
        env.op.brand_change = parse_intent(op_field(o, "change"));
    } else if (type == "brandApply") {
        ensure_op(o.size() == 4, "INVALID_WIRE");
        env.op.kind = BatchOp::Kind::BrandApply;
        env.op.brand_change = parse_intent(op_field(o, "change"));
        env.op.ticket = op_str(o, "ticket");
        env.op.code = op_str(o, "code");
    } else {
        throw_op("INVALID_WIRE");
    }
    return env;
}

// --- Batch one-shot ticket store ---

struct BatchTicket {
    std::string key;
    std::string code;
    Hash hash;
    std::chrono::steady_clock::time_point created;
};

std::mutex& batch_tickets_mutex() {
    static std::mutex m;
    return m;
}
std::vector<BatchTicket>& batch_tickets() {
    static std::vector<BatchTicket> v;
    return v;
}

Json issue_batch_ticket(const std::string& project, const Hash& hash, Json view) {
    std::lock_guard<std::mutex> lock(batch_tickets_mutex());
    auto& tickets = batch_tickets();
    auto now = std::chrono::steady_clock::now();
    tickets.erase(
        std::remove_if(tickets.begin(), tickets.end(), [&](const BatchTicket& t) {
            return (now - t.created) >= std::chrono::seconds(300);
        }),
        tickets.end());
    ensure_op(tickets.size() < 64, "RECHECK_REQUIRED");

    std::string key = kaiwu::base::uuid_v4();
    std::string code = uuid_v4_simple_10();
    std::printf(
        "Studio %s BATCH ticket=%s digest=%s code=%s\n",
        project.c_str(),
        key.c_str(),
        hash.value.c_str(),
        code.c_str());
    std::fflush(stdout);

    view["ticket"] = Json(key);
    view["digest"] = to_json(hash);
    tickets.push_back(BatchTicket{std::move(key), std::move(code), hash, now});
    return view;
}

Hash consume_batch_ticket(const std::string& key, const std::string& code) {
    std::lock_guard<std::mutex> lock(batch_tickets_mutex());
    auto& tickets = batch_tickets();
    auto it = std::find_if(tickets.begin(), tickets.end(), [&](const BatchTicket& t) {
        return t.key == key;
    });
    ensure_op(it != tickets.end(), "RECHECK_REQUIRED");
    BatchTicket t = std::move(*it);
    *it = std::move(tickets.back());
    tickets.pop_back();
    ensure_op(
        t.code == code && (std::chrono::steady_clock::now() - t.created) < std::chrono::seconds(300),
        "DENIED");
    return t.hash;
}

Asset make_local_batch_asset(Id key, std::string_view mime, const std::vector<uint8_t>& data) {
    return Asset{
        std::move(key),
        Hash{kaiwu::base::sha256_hex(data)},
        Nat{static_cast<uint64_t>(data.size())},
        std::string(mime),
        Id{"local.attachment"},
        Id{"local.use"},
        {Id{"local.edit"}},
        std::nullopt,
    };
}

void verify_batch_png(const std::vector<uint8_t>& data) {
    PngDecodeOptions opts;
    opts.reject_apng = true;
    opts.verify_checksums = true;
    opts.max_output_bytes = 32ull << 20;
    try {
        (void)decode_png_strict(data.data(), data.size(), opts);
    } catch (...) {
        throw_op("INVALID_IMAGE");
    }
}

Id kit_storage_key(const Id& key, Nat version) {
    return Id{"kit-" + canonical_digest_hex(Json::array({to_json(key), to_json(version)}))};
}

Id batch_approval_ref(const Scope& s, const Id& batch) {
    return Id{"decision-" + canonical_digest_hex(Json::array({
        Json(s.project_id),
        Json(s.revision),
        to_json(batch),
    }))};
}

void validate_rights(const BatchRights& rights, const Scope& s) {
    require_op_ok(validate(rights.expires_at, s));
    auto until = parse_rfc3339(rights.expires_at.value);
    ensure_op(until.has_value(), "INVALID_WIRE");
    ensure_op(
        *until > utc_now_rfc3339_time() &&
            !is_blank_utf8(rights.basis) &&
            rights.basis.size() <= 1024 &&
            !utf8_has_control(rights.basis),
        "DENIED");
}

Result<std::pair<pb::Adoption, std::vector<uint8_t>>> resolve_tray_logo(
    const AssetTray& tray,
    const Scope& s,
    const Id& key) {
    using LogoResult = Result<std::pair<pb::Adoption, std::vector<uint8_t>>>;
    constexpr const char* kListErrs[] = {"DENIED", "STALE_BASE", "NEED_EVIDENCE", "STORE_IO"};
    constexpr const char* kReadErrs[] = {"DENIED", "STALE_BASE", "NEED_EVIDENCE", "ASSET_MISMATCH", "INVALID_IMAGE"};

    std::vector<TrayVersion> list;
    try {
        list = tray.list(s);
    } catch (const StudioOpError& e) {
        return LogoResult::err(sanitize_op_code(safe_batch_code(e.code), kListErrs));
    }
    std::vector<Json> versions_json;
    versions_json.reserve(list.size());
    for (const auto& v : list) versions_json.push_back(to_json(v));

    return pb::resolve_logo(
        s,
        key,
        versions_json,
        [&tray, &s, &kReadErrs](const Id& id) -> Result<std::vector<uint8_t>> {
            try {
                return Result<std::vector<uint8_t>>::ok(tray.read(s, id));
            } catch (const StudioOpError& e) {
                return Result<std::vector<uint8_t>>::err(
                    sanitize_op_code(safe_batch_code(e.code), kReadErrs));
            }
        });
}

// --- Brand migration authority (studio_batch/migration.rs) ---

struct PreparedBrand final : public pb::BrandAuthority {
    AssetTray tray;
    Hash binding;
    BrandIntent intent;
    BatchRights rights;
    std::optional<std::pair<Command, Hash>> approved_cmd;

    const BatchBrand& brand() const noexcept { return intent.brand; }

    Result<std::pair<pb::Adoption, std::vector<uint8_t>>> logo(
        const Scope& s,
        const Id& key) const override {
        return resolve_tray_logo(tray, s, key);
    }

    bool permits(const Scope& s, const pb::BrandVersion& k, const pb::Adoption& a) const override {
        const BatchBrand& b = brand();
        if (!(k.id == b.id &&
              k.version == b.version &&
              k.primary == b.primary &&
              k.logo_hash == b.logo_hash &&
              k.logo_id == b.logo_id &&
              k.min_width_px == b.min_width_px &&
              k.clear_space_px == b.clear_space_px &&
              k.font == "system-ui" &&
              k.usage == "local.edit" &&
              k.license_ref == Id{"local.use"} &&
              s.authorize && s.authorize(Purpose::Permission, "local.edit") &&
              k.expires_at == rights.expires_at &&
              a.selection.asset.sha256 == b.logo_hash)) {
            return false;
        }
        try {
            validate_rights(rights, s);
            return true;
        } catch (...) {
            return false;
        }
    }

    bool approved(const Command& c, const pb::BrandPreview& p) const override {
        if (!approved_cmd.has_value()) return false;
        auto pd = kaiwu::project::digest(p);
        return pd.is_ok() && approved_cmd->first == c && approved_cmd->second == pd.value();
    }

    Json apply(
        const Service& service,
        const std::string& project,
        Nat base,
        std::optional<Hash> decision) {
        const BatchBrand& b = brand();
        const Actor actor = Actor::Workbench;

        pb::BrandChange change;
        if (intent.kind == BrandIntent::Kind::Restore) {
            change = pb::BrandChange::make_restore(b.id, b.version);
        } else {
            pb::BrandVersion kit = unwrap_op(service.with_provider<pb::BrandVersion>(
                actor,
                project,
                base,
                [&](const Scope& s, const Access&, Nat, const fs::path&) -> Result<pb::BrandVersion> {
                    auto lres = logo(s, b.logo_id);
                    if (!lres.is_ok()) return Result<pb::BrandVersion>::err(lres.error());
                    const auto& a = lres.value().first.selection;
                    pb::BrandVersion bv;
                    bv.project_id = Id{project};
                    bv.base_rev = base;
                    bv.id = b.id;
                    bv.name = b.id.value;
                    bv.version = b.version;
                    bv.primary = b.primary;
                    bv.font = b.font;
                    bv.logo_id = b.logo_id;
                    bv.logo_hash = b.logo_hash;
                    bv.min_width_px = b.min_width_px;
                    bv.clear_space_px = b.clear_space_px;
                    bv.license_ref = b.license_ref;
                    bv.logo_license_ref = a.asset.license_ref;
                    bv.logo_width = Nat{static_cast<uint64_t>(a.width)};
                    bv.logo_height = Nat{static_cast<uint64_t>(a.height)};
                    bv.asset_digest = Hash{canonical_digest_hex(to_json(a.asset))};
                    bv.usage = "local.edit";
                    bv.expires_at = rights.expires_at;
                    return Result<pb::BrandVersion>::ok(std::move(bv));
                }));
            change = (intent.kind == BrandIntent::Kind::Install)
                ? pb::BrandChange::make_install(std::move(kit), intent.fills)
                : pb::BrandChange::make_upgrade(std::move(kit));
        }

        pb::BrandPreview preview = unwrap_op(service.preview_brand(actor, project, base, change, *this));
        Json preview_j = pb::to_json(preview);

        Command cmd{
            Id{project},
            base,
            Id{canonical_digest_hex(Json::array({Json("brand.write"), preview_j}))},
            Action::Commit,
            preview.payload_ref,
            Id{canonical_digest_hex(Json::array({Json("brand.approve"), preview_j}))},
        };

        Hash exact{canonical_digest_hex(Json::array({
            Json("brand"),
            to_json(binding),
            to_json_intent(intent),
            to_json_rights(rights),
            preview_j,
            to_json(cmd),
        }))};

        if (!decision.has_value()) {
            return issue_batch_ticket(
                project,
                exact,
                Json::object({
                    {"preview", preview_j},
                    {"command", to_json(cmd)},
                    {"rights", to_json_rights(rights)},
                }));
        }

        ensure_op(*decision == exact, "DENIED");
        approved_cmd = std::make_pair(cmd, Hash{canonical_digest_hex(preview_j)});
        auto inst = unwrap_op(service.install_brand(actor, cmd, change, *this));
        return Json::object({{"revision", to_json(inst.revision)}});
    }
};

// --- Batch execution context (studio_batch/local.rs) ---

struct BatchContext {
    const Scope* scope = nullptr;
    StudioLedger* ledger = nullptr;
    const std::function<Result<void>(const Id&, const Hash*)>* register_fn = nullptr;
    fs::path root;
    Hash binding;

    std::pair<BatchBrand, BatchRights> load_kit(const Id& key, Nat version) const {
        auto bytes = with_safe_batch([&] {
            return ledger->read_asset(*scope, kit_storage_key(key, version)).second;
        });
        Json parsed = op_parse_json_bytes(bytes, "RECHECK_REQUIRED");
        ensure_op(parsed.is_array() && parsed.size() == 2, "RECHECK_REQUIRED");
        BatchBrand stored;
        BatchRights rights;
        try {
            stored = batch_brand_from_json(parsed.at(0));
            rights = parse_rights(parsed.at(1));
        } catch (...) {
            throw_op("RECHECK_REQUIRED");
        }
        validate_rights(rights, *scope);
        ensure_op(stored.id == key && stored.version == version, "DENIED");
        return {std::move(stored), std::move(rights)};
    }

    BatchRights verify_kit(const BatchBrand& b) const {
        auto [stored, rights] = load_kit(b.id, b.version);
        ensure_op(stored == b, "ID_REUSE");
        return rights;
    }

    Hash verify_inputs(const BatchPlan& p) const {
        std::set<std::string> ids{p.brand.logo_id.value};
        for (const auto& r : p.rows) {
            ids.insert(r.photo_id.value);
            ids.insert(r.qr_id.value);
        }
        Json::Array assets;
        std::optional<AssetTray> tray;
        uint64_t total = 0;

        for (const auto& key : ids) {
            auto [a, bytes] = with_safe_batch([&] {
                auto pair = ledger->read_asset(*scope, Id{key});
                asset_tray_permitted(*scope, *pair.first);
                return pair;
            });
            total += a->bytes.value;
            ensure_op(
                a->mime == "image/png" && a->bytes.value <= (2ull << 20) && total <= (48ull << 20),
                "INVALID_IMAGE");
            if (key == ("png-" + a->sha256.value)) {
                ensure_op(
                    a->source_ref == Id{"local.attachment"} &&
                        a->license_ref == Id{"local.use"} &&
                        a->scope.size() == 1 && a->scope[0] == Id{"local.edit"},
                    "DENIED");
                verify_batch_png(bytes);
            } else {
                if (!tray.has_value()) {
                    tray = with_safe_batch([&] { return AssetTray::open(root); });
                }
                auto resolved = unwrap_op(resolve_tray_logo(*tray, *scope, a->id));
                ensure_op(resolved.first.selection.asset == *a, "DENIED");
            }
            assets.push_back(to_json(*a));
        }
        return Hash{canonical_digest_hex(Json(std::move(assets)))};
    }

    void save_json_asset(Id key, const Json& data) {
        auto bytes = op_str_bytes(kaiwu::base::dump_json(data));
        with_safe_batch([&] {
            ledger->import_asset(*scope, make_local_batch_asset(std::move(key), "application/json", bytes), bytes);
        });
    }

    enum class Mode { Preview, Execute, Reopen };

    Json process_draft(BatchDraft d, Mode mode, const Hash* approved_hash, const Id* read_output) {
        const Scope& s = *scope;
        BatchPlan& p = d.plan;
        ensure_op(p.rows.size() <= 100 && (mode == Mode::Reopen || (d.limit >= 1 && d.limit <= 300)), "INVALID_SIZE");
        ensure_op(
            p.brand.font == "system-ui" &&
                p.brand.license_ref == Id{"local.use"} &&
                p.source_ref == Id{"local.attachment"},
            "DENIED");
        validate_rights(d.rights, s);

        Id reference = batch_approval_ref(s, p.batch_id);
        if (p.approval_ref.value.empty() && mode != Mode::Reopen) {
            p.approval_ref = reference;
        }
        ensure_op(p.approval_ref == reference, "DENIED");
        Scope auth_scope = scope_with_approval(s, reference);

        Hash inputs = verify_inputs(p);
        auto samples = with_safe_batch([&] {
            return batch_samples(*ledger, auth_scope, p, [](const BatchPlan&) {});
        });

        Hash proof{canonical_digest_hex(Json::array({
            Json("batch-svg-v1"),
            to_json(binding),
            to_json(p),
            to_json_rights(d.rights),
            to_json(inputs),
            op_map_json_array(samples, [](const auto& sv) { return Json(kaiwu::base::sha256_hex(sv)); }),
        }))};
        Id review_key{"review-" + proof.value};
        Hash exact{canonical_digest_hex(Json::array({
            Json(kaiwu::base::path_to_utf8(root)),
            to_json(proof),
            Json(static_cast<uint64_t>(d.limit)),
        }))};

        try {
            ensure_op(verify_kit(p.brand) == d.rights, "ID_REUSE");
        } catch (const StudioOpError& e) {
            if (!(e.code == "NEED_EVIDENCE" && mode != Mode::Reopen)) throw;
        }

        if (mode != Mode::Reopen) {
            try {
                BatchPlan old = batch_reopen(*ledger, auth_scope, p.batch_id);
                if (old.rows.size() == p.rows.size()) {
                    for (size_t i = 0; i < old.rows.size(); ++i) {
                        if (old.rows[i].parameter.empty()) old.rows[i].parameter = p.rows[i].parameter;
                    }
                }
                ensure_op(old == p, "ID_REUSE");
            } catch (const StudioOpError& e) {
                if (e.code != "NEED_EVIDENCE") throw_op(safe_batch_code(e.code));
            }

            if (mode == Mode::Execute) {
                ensure_op(approved_hash != nullptr && *approved_hash == exact, "DENIED");
                save_json_asset(
                    kit_storage_key(p.brand.id, p.brand.version),
                    Json::array({to_json(p.brand), to_json_rights(d.rights)}));
                save_json_asset(
                    Id{"approved-" + exact.value},
                    Json::object({
                        {"approvalRef", to_json(reference)},
                        {"proof", to_json(proof)},
                        {"limit", Json(static_cast<uint64_t>(d.limit))},
                        {"digest", to_json(exact)},
                    }));
                save_json_asset(review_key, to_json(proof));
            } else {
                return issue_batch_ticket(
                    s.project_id,
                    exact,
                    Json::object({
                        {"samples", op_map_json_array(samples, [](const auto& sv) { return Json(op_bytes_view(sv)); })},
                        {"draft", to_json_draft(d)},
                    }));
            }
        } else {
            auto rbytes = with_safe_batch([&] { return ledger->read_asset(s, review_key).second; });
            Json rp = op_parse_json_bytes(rbytes, "RECHECK_REQUIRED");
            ensure_op(op_wire<Hash>(rp, "DENIED") == proof, "DENIED");
        }

        auto items = with_safe_batch([&] {
            return batch_run_registered(
                *ledger,
                auth_scope,
                p,
                static_cast<size_t>(d.limit),
                [&](const BatchPlan& candidate) {
                    bool allowed = (candidate == p) &&
                        ((mode == Mode::Execute && approved_hash && *approved_hash == exact) ||
                         (mode == Mode::Reopen && d.limit == 0));
                    ensure_op(allowed, "DENIED");
                    validate_rights(d.rights, s);
                },
                [&](const Id& req_id, const Hash* h) {
                    require_op_ok((*register_fn)(req_id, h));
                });
        });

        if (mode == Mode::Reopen && read_output != nullptr) {
            bool found = std::any_of(items.begin(), items.end(), [&](const BatchItem& i) {
                return i.output.has_value() && i.output->id == *read_output;
            });
            ensure_op(found, "DENIED");
            auto obytes = with_safe_batch([&] { return ledger->read_asset(s, *read_output).second; });
            return Json::object({{"svg", Json(op_bytes_view(obytes))}});
        }

        return Json::object({
            {"plan", to_json(p)},
            {"rights", to_json_rights(d.rights)},
            {"items", op_to_json_array(items)},
            {"proof", to_json(proof)},
        });
    }

    Json reopen_batch(const Id& batch, const Id* output) {
        require_op_ok(validate(batch, *scope));
        Scope auth_scope = scope_with_approval(*scope, batch_approval_ref(*scope, batch));
        BatchPlan plan = with_safe_batch([&] { return batch_reopen(*ledger, auth_scope, batch); });
        BatchRights rights = verify_kit(plan.brand);
        return process_draft(BatchDraft{std::move(plan), std::move(rights), 0}, Mode::Reopen, nullptr, output);
    }

    Json run_local(BatchOp& op, const Hash* decision) {
        const Scope& s = *scope;
        switch (op.kind) {
            case BatchOp::Kind::Kit: {
                auto [brand, rights] = load_kit(op.kit_id, op.kit_version);
                return Json::object({{"brand", to_json(brand)}, {"rights", to_json_rights(rights)}});
            }
            case BatchOp::Kind::Directory: {
                auto [tray, versions] = with_safe_batch([&] {
                    AssetTray t = AssetTray::open(root);
                    auto v = t.list(s);
                    return std::make_pair(std::move(t), std::move(v));
                });
                Json::Array assets;
                for (const auto& v : versions) {
                    const Asset& a = v.selection.asset;
                    if (a.bytes.value > (2ull << 20)) continue;
                    try {
                        if (*ledger->read_asset(s, a.id).first == a) {
                            (void)tray.read(s, a.id);
                            assets.push_back(to_json(a));
                        }
                    } catch (...) {}
                }
                return Json::object({{"assets", Json(std::move(assets))}});
            }
            case BatchOp::Kind::Import: {
                ensure_op(op.licensed, "DENIED");
                ensure_op(op.png.size() <= 2000000u, "INVALID_IMAGE");
                auto bytes = kaiwu::base::hex_decode(op.png);
                ensure_op(bytes.has_value(), "INVALID_IMAGE");
                verify_batch_png(*bytes);
                Asset a = make_local_batch_asset(
                    Id{"png-" + kaiwu::base::sha256_hex(*bytes)}, "image/png", *bytes);
                with_safe_batch([&] { ledger->import_asset(s, a, *bytes); });
                return Json::object({{"asset", to_json(a)}});
            }
            case BatchOp::Kind::Review:
                return process_draft(std::move(op.draft), Mode::Preview, nullptr, nullptr);
            case BatchOp::Kind::Execute:
                ensure_op(decision != nullptr, "DENIED");
                return process_draft(std::move(op.draft), Mode::Execute, decision, nullptr);
            case BatchOp::Kind::Reopen:
                return reopen_batch(op.batch_id, nullptr);
            case BatchOp::Kind::Read:
                return reopen_batch(op.batch_id, &op.output_id);
            default:
                throw_op("INVALID_WIRE");
        }
    }

    std::unique_ptr<PreparedBrand> prepare_brand(BrandIntent intent) const {
        BatchRights rights = verify_kit(intent.brand);
        AssetTray tray = with_safe_batch([&] { return AssetTray::open(root); });
        require_op_ok(resolve_tray_logo(tray, *scope, intent.brand.logo_id));

        auto prep = std::make_unique<PreparedBrand>();
        prep->tray = std::move(tray);
        prep->binding = Hash{canonical_digest_hex(Json::array({
            Json(kaiwu::base::path_to_utf8(root)),
            to_json(binding),
        }))};
        prep->intent = std::move(intent);
        prep->rights = std::move(rights);
        return prep;
    }
};

} // namespace

Json handle_studio_batch(
    const Service& service,
    Actor actor,
    const std::string& project,
    const Json& body,
    StudioLedger& ledger) {
    ensure_op(
        actor == Actor::Workbench && body.is_object() &&
            body.contains("projectId") && body.at("projectId").is_string() &&
            body.at("projectId").as_string() == project,
        "DENIED");
    ensure_op(
        kaiwu::contracts::is_valid_project_id(project) &&
            body.size() == 2 && body.contains("batch"),
        "INVALID_WIRE");

    BatchEnvelope env = parse_envelope(body.at("batch"));
    std::optional<Hash> decision;
    if (env.op.kind == BatchOp::Kind::Execute || env.op.kind == BatchOp::Kind::BrandApply) {
        decision = consume_batch_ticket(env.op.ticket, env.op.code);
    }

    std::optional<Json> local_reply;
    std::unique_ptr<PreparedBrand> prepared_brand;
    std::string caught;

    auto wres = service.with_batch_provider<int>(
        actor,
        project,
        env.base_rev,
        [&](const Scope& live,
            const Access& access,
            Nat epoch,
            const fs::path& root,
            const std::function<Result<void>(const Id&, const Hash*)>& reg) -> Result<int> {
            try {
                bool perms_ok =
                    std::find(access.actions.begin(), access.actions.end(), Action::Commit) != access.actions.end() &&
                    std::find(access.actions.begin(), access.actions.end(), Action::Propose) != access.actions.end() &&
                    live.authorize &&
                    live.authorize(Purpose::Permission, "local.edit") &&
                    live.authorize(Purpose::License, "local.use");
                ensure_op(perms_ok, "DENIED");

                Scope scope = live;
                scope.authorize = [&live](Purpose p, std::string_view r) -> bool {
                    if (p == Purpose::Origin && r == "local.attachment") return true;
                    return live.authorize ? live.authorize(p, r) : false;
                };

                BatchContext ctx{
                    &scope,
                    &ledger,
                    &reg,
                    root,
                    Hash{canonical_digest_hex(Json::array({
                        Json("batch.app.v1"),
                        Json(project),
                        to_json(env.base_rev),
                        to_json(epoch),
                        kaiwu::project::to_json(access),
                    }))},
                };

                if (env.op.kind == BatchOp::Kind::BrandReview || env.op.kind == BatchOp::Kind::BrandApply) {
                    prepared_brand = ctx.prepare_brand(std::move(env.op.brand_change));
                } else {
                    local_reply = ctx.run_local(env.op, decision ? &(*decision) : nullptr);
                }
                return Result<int>::ok(0);
            } catch (const StudioOpError& e) {
                caught = e.code;
                return Result<int>::err("DENIED");
            }
        });

    if (!caught.empty()) throw_op(caught);
    require_op_ok(wres);
    if (local_reply.has_value()) return std::move(*local_reply);
    ensure_op(prepared_brand != nullptr, "DENIED");
    return prepared_brand->apply(service, project, env.base_rev, decision);
}

} // namespace kaiwu::cli::ops
