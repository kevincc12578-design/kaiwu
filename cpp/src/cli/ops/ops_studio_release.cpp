#include "cli/ops/ops_studio_release.hpp"

namespace kaiwu::cli::ops {

void LocalReleaseController::check_local(std::string_view id) const {
    ensure_op(
        service != nullptr && actor == kaiwu::project::Actor::Workbench && id == project,
        "DENIED");
}

kaiwu::project::releases::Plan LocalReleaseController::prepare(
    const kaiwu::project::releases::Request& r,
    const kaiwu::project::releases::Batch* batch) const {
    check_local(r.project.value);
    auto res = service->prepare_release(actor, r, batch);
    if (!res.is_ok()) throw_op(res.error());
    return std::move(res.value());
}

kaiwu::project::releases::Receipt LocalReleaseController::record(
    const kaiwu::project::releases::Request& r,
    const kaiwu::project::releases::Batch* batch,
    std::string_view report) const {
    check_local(r.project.value);
    auto res = service->commit_release(actor, r, batch, report);
    if (!res.is_ok()) throw_op(res.error());
    return std::move(res.value());
}

kaiwu::base::Json LocalReleaseController::history() const {
    check_local(project);
    auto res = service->release_history(actor, project);
    if (!res.is_ok()) throw_op(res.error());
    return std::move(res.value());
}

void LocalReleaseController::begin(const kaiwu::project::releases::Output& out) const {
    check_local(out.project.value);
    auto res = service->begin_output(actor, out);
    if (!res.is_ok()) throw_op(res.error());
}

void LocalReleaseController::finish(
    const kaiwu::project::releases::Output& out,
    std::string_view bytes) const {
    check_local(out.project.value);
    auto res = service->finish_output(actor, out, bytes);
    if (!res.is_ok()) throw_op(res.error());
}

} // namespace kaiwu::cli::ops
