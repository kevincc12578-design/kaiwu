#pragma once

#include "base/json.hpp"
#include "cli/ops/ops_jobs.hpp"
#include "project/project.hpp"

#include <string>

namespace kaiwu::cli::ops {

kaiwu::base::Json handle_studio_knowledge(
    const kaiwu::project::Service& service,
    kaiwu::project::Actor actor,
    const std::string& project_id,
    const kaiwu::base::Json& body);

kaiwu::base::Json handle_studio_local(
    const kaiwu::project::Service& service,
    kaiwu::project::Actor actor,
    const std::string& project_id,
    const kaiwu::base::Json& body);

kaiwu::base::Json handle_studio_stage(
    const kaiwu::project::Service& service,
    kaiwu::project::Actor actor,
    const std::string& project_id,
    const kaiwu::base::Json& body);

kaiwu::base::Json handle_studio_standard(
    const kaiwu::project::Service& service,
    kaiwu::project::Actor actor,
    const std::string& project_id,
    const kaiwu::base::Json& body);

kaiwu::base::Json handle_studio_verify(
    const kaiwu::project::Service& service,
    kaiwu::project::Actor actor,
    const std::string& project_id,
    const kaiwu::base::Json& body);

kaiwu::base::Json handle_studio_batch(
    const kaiwu::project::Service& service,
    kaiwu::project::Actor actor,
    const std::string& project_id,
    const kaiwu::base::Json& body,
    StudioLedger& ledger);

kaiwu::base::Json handle_studio_provider(
    const kaiwu::project::Service& service,
    kaiwu::project::Actor actor,
    const std::string& project_id,
    const kaiwu::base::Json& body,
    StudioLedger& ledger);

} // namespace kaiwu::cli::ops
