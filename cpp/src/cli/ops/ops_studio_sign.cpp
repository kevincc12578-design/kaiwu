#include "cli/ops/ops_studio_sign.hpp"

namespace kaiwu::cli::ops {

using namespace kaiwu::contracts::v37;
namespace prod = kaiwu::kernel::production;

namespace {

template <typename Fn>
auto with_current_statement(
    const ProductionSigner& self,
    const prod::Output& output,
    Fn&& run) -> decltype(run(std::declval<const Scope&>(), std::declval<const prod::Statement&>())) {
    ensure_op(
        self.service != nullptr &&
            self.actor == kaiwu::project::Actor::Workbench &&
            production_allowed(self.permissions),
        "DENIED");
    ensure_op(output.plan != nullptr, "INVALID_WIRE");
    const auto& b = output.plan->binding;
    ensure_op(b.project_id.value == self.project, "DENIED");
    ensure_op(b.revision == self.revision, "STALE_BASE");
    ensure_op(
        b.mime == "image/png" || b.mime == "image/jpeg" || b.mime == "image/svg+xml",
        "INVALID_WIRE");

    using Ret = decltype(run(std::declval<const Scope&>(), std::declval<const prod::Statement&>()));
    std::optional<Ret> out_val;
    std::string caught_code;

    auto res = self.service->with_reviewed_graphic<int>(
        self.actor,
        self.project,
        self.revision,
        [&](const Scope& live, const kaiwu::project::GraphicSnapshot& snapshot, Nat epoch) -> Result<int> {
            const auto& proj = snapshot.document.project;
            if (proj.pin_hash != b.pin_hash) {
                return Result<int>::err("RECHECK_REQUIRED");
            }
            Scope scope = live;
            scope.authorize = self.authorize;

            auto dig_res = snapshot.digests(*live.eu);
            if (!dig_res.is_ok()) return Result<int>::err(dig_res.error());
            auto snap_hash_res = kaiwu::project::digest(dig_res.value());
            if (!snap_hash_res.is_ok()) return Result<int>::err(snap_hash_res.error());

            auto st_res = prod::statement(
                scope,
                proj,
                snapshot.catalog.pin,
                snap_hash_res.value(),
                epoch,
                output);
            if (!st_res.is_ok()) return Result<int>::err(st_res.error());

            try {
                out_val.emplace(run(scope, st_res.value()));
            } catch (const StudioOpError& e) {
                caught_code = e.code;
                return Result<int>::err("DENIED");
            }
            return Result<int>::ok(0);
        });

    if (!caught_code.empty()) {
        throw_op(caught_code);
    }
    if (!res.is_ok()) {
        throw_op(res.error());
    }
    ensure_op(out_val.has_value(), "DENIED");
    return std::move(*out_val);
}

} // namespace

Id ProductionSigner::approval_id(const prod::Output& output) const {
    return with_current_statement(*this, output, [](const Scope&, const prod::Statement& candidate) -> Id {
        return candidate.approval_id();
    });
}

prod::SignedOutput ProductionSigner::sign(
    const prod::Output& output,
    const kaiwu::contracts::TrustRootMaterial& root) const {
    return with_current_statement(
        *this,
        output,
        [&](const Scope& scope, const prod::Statement& candidate) -> prod::SignedOutput {
            auto req_res = candidate.require_approval(scope);
            if (!req_res.is_ok()) throw_op(req_res.error());
            try {
                auto sig = kaiwu::contracts::sign_payload_value(
                    candidate.payload(), root, output.signed_at.value);
                return prod::SignedOutput{candidate.payload(), std::move(sig)};
            } catch (...) {
                throw_op("DENIED");
            }
        });
}

std::pair<const uint8_t*, size_t> ProductionSigner::verify(
    const prod::Output& output,
    const prod::SignedOutput* receipt,
    std::string_view public_key) const {
    return with_current_statement(
        *this,
        output,
        [&](const Scope& scope, const prod::Statement& candidate) -> std::pair<const uint8_t*, size_t> {
            ensure_op(receipt != nullptr, "NEED_EVIDENCE");
            auto vr = candidate.verify(scope, *receipt, public_key);
            if (!vr.is_ok()) throw_op(vr.error());
            return {output.bytes_ptr, output.bytes_len};
        });
}

} // namespace kaiwu::cli::ops
