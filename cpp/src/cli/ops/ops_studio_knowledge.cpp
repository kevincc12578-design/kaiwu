#include "cli/ops/ops_studio_handlers.hpp"

#include "cli/ops/ops_util.hpp"
#include "contracts/protocol.hpp"

namespace kaiwu::cli::ops {

using kaiwu::base::Json;
using kaiwu::project::Actor;
using kaiwu::project::Service;
using namespace kaiwu::contracts::v37;

Json handle_studio_knowledge(
    const Service& service,
    Actor actor,
    const std::string& id,
    const Json& body) {
    ensure_op(
        actor == Actor::Workbench && body.is_object() &&
            body.contains("projectId") && body.at("projectId").is_string() &&
            body.at("projectId").as_string() == id,
        "DENIED");
    ensure_op(
        kaiwu::contracts::is_valid_project_id(id) &&
            body.size() == 2 && body.contains("knowledge"),
        "INVALID_WIRE");

    const Json& request = body.at("knowledge");
    if (request.is_object() && request.contains("metrics")) {
        const Json& value = request.at("metrics");
        ensure_op(value.is_object() && value.contains("baseRev"), "INVALID_WIRE");
        auto rev = value.at("baseRev").try_uint64();
        ensure_op(rev.has_value() && *rev <= 9007199254740991ull, "INVALID_WIRE");
        Json expected = Json::object({
            {"metrics", Json::object({{"baseRev", Json(*rev)}})},
        });
        ensure_op(request == expected, "INVALID_WIRE");
        auto res = service.knowledge_metrics(actor, id, Nat{*rev});
        if (!res.is_ok()) throw_op(res.error());
        return std::move(res.value());
    }

    auto res = service.knowledge(actor, id, request);
    if (!res.is_ok()) throw_op(res.error());
    return std::move(res.value());
}

} // namespace kaiwu::cli::ops
