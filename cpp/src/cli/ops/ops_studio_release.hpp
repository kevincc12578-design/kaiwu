#pragma once

#include "base/json.hpp"
#include "cli/ops/ops_util.hpp"
#include "project/project.hpp"

#include <string>
#include <string_view>

namespace kaiwu::cli::ops {

// Mirrors studio_release::Local
struct LocalReleaseController {
    const kaiwu::project::Service* service = nullptr;
    kaiwu::project::Actor actor = kaiwu::project::Actor::Workbench;
    std::string project;

    kaiwu::project::releases::Plan prepare(
        const kaiwu::project::releases::Request& r,
        const kaiwu::project::releases::Batch* batch = nullptr) const;

    kaiwu::project::releases::Receipt record(
        const kaiwu::project::releases::Request& r,
        const kaiwu::project::releases::Batch* batch,
        std::string_view report) const;

    kaiwu::base::Json history() const;

    void begin(const kaiwu::project::releases::Output& out) const;
    void finish(const kaiwu::project::releases::Output& out, std::string_view bytes) const;

private:
    void check_local(std::string_view id) const;
};

} // namespace kaiwu::cli::ops
