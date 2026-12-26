#include "cli/ops/ops_studio_handlers.hpp"

#include "base/crypto.hpp"
#include "cli/ops/ops_util.hpp"
#include "contracts/protocol.hpp"

#include <chrono>
#include <cstdio>
#include <mutex>
#include <vector>

namespace kaiwu::cli::ops {

using kaiwu::base::Json;
using kaiwu::project::Actor;
using kaiwu::project::SceneField;
using kaiwu::project::SceneWrite;
using kaiwu::project::Service;
using namespace kaiwu::contracts::v37;

namespace {

struct LocalInput {
    enum class Kind { Discard, Create, Edit, Scene };
    Kind kind = Kind::Discard;
    Nat base_rev{0};
    Json form;
    std::string png_hex;
    bool licensed = false;
    Json change;
    Json scene_change;
    Hash payload_ref;
};

struct LocalRequest {
    enum class Kind { Download, View, Preview, Approve };
    Kind kind = Kind::View;
    Nat base_rev{0};
    Hash pin_hash;
    std::string format;
    Hash output_hash;
    LocalInput input;
    std::string ticket;
    std::string code;
    bool confirmed = false;
};

Json to_json_local_input(const LocalInput& in) {
    switch (in.kind) {
        case LocalInput::Kind::Discard:
            return Json::object({
                {"type", Json("discard")},
                {"baseRev", to_json(in.base_rev)},
            });
        case LocalInput::Kind::Create:
            return Json::object({
                {"type", Json("create")},
                {"form", in.form},
                {"pngHex", Json(in.png_hex)},
                {"licensed", Json(in.licensed)},
            });
        case LocalInput::Kind::Edit:
            return Json::object({
                {"type", Json("edit")},
                {"baseRev", to_json(in.base_rev)},
                {"change", in.change},
            });
        case LocalInput::Kind::Scene:
            return Json::object({
                {"type", Json("scene")},
                {"baseRev", to_json(in.base_rev)},
                {"sceneChange", in.scene_change},
                {"payloadRef", to_json(in.payload_ref)},
            });
    }
    return Json::object();
}

Json to_json_local_request(const LocalRequest& r) {
    switch (r.kind) {
        case LocalRequest::Kind::Download:
            return Json::object({
                {"type", Json("download")},
                {"baseRev", to_json(r.base_rev)},
                {"pinHash", to_json(r.pin_hash)},
                {"format", Json(r.format)},
                {"outputHash", to_json(r.output_hash)},
            });
        case LocalRequest::Kind::View:
            return Json::object({
                {"type", Json("view")},
                {"baseRev", to_json(r.base_rev)},
            });
        case LocalRequest::Kind::Preview:
            return Json::object({
                {"type", Json("preview")},
                {"input", to_json_local_input(r.input)},
            });
        case LocalRequest::Kind::Approve:
            return Json::object({
                {"type", Json("approve")},
                {"input", to_json_local_input(r.input)},
                {"ticket", Json(r.ticket)},
                {"code", Json(r.code)},
                {"confirmed", Json(r.confirmed)},
            });
    }
    return Json::object();
}

LocalInput parse_local_input(const Json& j) {
    ensure_op(j.is_object() && j.contains("type") && j.at("type").is_string(), "INVALID_WIRE");
    const auto& obj = j.as_object();
    const std::string& type = obj.at("type").as_string();
    auto req = [&](std::string_view k) -> const Json& {
        const Json* p = obj.get(k);
        ensure_op(p != nullptr, "INVALID_WIRE");
        return *p;
    };

    LocalInput out;
    if (type == "discard") {
        ensure_op(obj.size() == 2, "INVALID_WIRE");
        auto rev = from_wire_json<Nat>(req("baseRev"));
        ensure_op(rev.is_ok(), "INVALID_WIRE");
        out.kind = LocalInput::Kind::Discard;
        out.base_rev = rev.value();
    } else if (type == "create") {
        ensure_op(obj.size() == 4, "INVALID_WIRE");
        const Json& ph = req("pngHex");
        const Json& lic = req("licensed");
        ensure_op(ph.is_string() && lic.is_bool(), "INVALID_WIRE");
        out.kind = LocalInput::Kind::Create;
        out.form = req("form");
        out.png_hex = ph.as_string();
        out.licensed = lic.as_bool();
    } else if (type == "edit") {
        ensure_op(obj.size() == 3, "INVALID_WIRE");
        auto rev = from_wire_json<Nat>(req("baseRev"));
        ensure_op(rev.is_ok(), "INVALID_WIRE");
        out.kind = LocalInput::Kind::Edit;
        out.base_rev = rev.value();
        out.change = req("change");
    } else if (type == "scene") {
        ensure_op(obj.size() == 4, "INVALID_WIRE");
        auto rev = from_wire_json<Nat>(req("baseRev"));
        auto pref = from_wire_json<Hash>(req("payloadRef"));
        ensure_op(rev.is_ok() && pref.is_ok(), "INVALID_WIRE");
        out.kind = LocalInput::Kind::Scene;
        out.base_rev = rev.value();
        out.scene_change = req("sceneChange");
        out.payload_ref = std::move(pref.value());
    } else {
        throw_op("INVALID_WIRE");
    }
    return out;
}

LocalRequest parse_local_request(const Json& j) {
    ensure_op(j.is_object() && j.contains("type") && j.at("type").is_string(), "INVALID_WIRE");
    const auto& obj = j.as_object();
    const std::string& type = obj.at("type").as_string();
    auto req = [&](std::string_view k) -> const Json& {
        const Json* p = obj.get(k);
        ensure_op(p != nullptr, "INVALID_WIRE");
        return *p;
    };

    LocalRequest out;
    if (type == "download") {
        ensure_op(obj.size() == 5, "INVALID_WIRE");
        auto rev = from_wire_json<Nat>(req("baseRev"));
        auto pin = from_wire_json<Hash>(req("pinHash"));
        auto oh = from_wire_json<Hash>(req("outputHash"));
        ensure_op(rev.is_ok() && pin.is_ok() && oh.is_ok() && req("format").is_string(), "INVALID_WIRE");
        out.kind = LocalRequest::Kind::Download;
        out.base_rev = rev.value();
        out.pin_hash = std::move(pin.value());
        out.format = req("format").as_string();
        out.output_hash = std::move(oh.value());
    } else if (type == "view") {
        ensure_op(obj.size() == 2, "INVALID_WIRE");
        auto rev = from_wire_json<Nat>(req("baseRev"));
        ensure_op(rev.is_ok(), "INVALID_WIRE");
        out.kind = LocalRequest::Kind::View;
        out.base_rev = rev.value();
    } else if (type == "preview") {
        ensure_op(obj.size() == 2, "INVALID_WIRE");
        out.kind = LocalRequest::Kind::Preview;
        out.input = parse_local_input(req("input"));
    } else if (type == "approve") {
        ensure_op(obj.size() == 5, "INVALID_WIRE");
        ensure_op(req("ticket").is_string() && req("code").is_string() && req("confirmed").is_bool(), "INVALID_WIRE");
        out.kind = LocalRequest::Kind::Approve;
        out.input = parse_local_input(req("input"));
        out.ticket = req("ticket").as_string();
        out.code = req("code").as_string();
        out.confirmed = req("confirmed").as_bool();
    } else {
        throw_op("INVALID_WIRE");
    }
    return out;
}

std::vector<uint8_t> decode_local_png(const std::string& hex_s) {
    ensure_op(hex_s.size() <= 2000000u, "IMAGE_SIZE");
    auto bytes = kaiwu::base::hex_decode(hex_s);
    ensure_op(bytes.has_value(), "INVALID_IMAGE");

    PngInfo info = inspect_png_header(bytes->data(), bytes->size(), false);
    ensure_op(
        !info.has_actl &&
            static_cast<uint64_t>(info.width) * static_cast<uint64_t>(info.height) <= 8000000ull &&
            info.output_buffer_size <= 48ull * 1024ull * 1024ull,
        "IMAGE_SIZE");

    PngDecodeOptions opts;
    opts.reject_apng = true;
    opts.verify_checksums = false;
    opts.max_pixels = 8000000ull;
    opts.max_output_bytes = 48ull * 1024ull * 1024ull;
    try {
        (void)decode_png_strict(bytes->data(), bytes->size(), opts);
    } catch (const StudioOpError& e) {
        if (e.code == "SIZE_LIMIT") throw_op("IMAGE_SIZE");
        throw_op("INVALID_IMAGE");
    }
    return std::move(*bytes);
}

Id local_review_id(const LocalInput& input, const std::string& key) {
    bool undo = false;
    if (input.kind == LocalInput::Kind::Edit) {
        undo = input.change.is_object() && input.change.contains("type") &&
               input.change.at("type").is_string() && input.change.at("type").as_string() == "undo";
    } else if (input.kind == LocalInput::Kind::Scene) {
        const Json* op = input.scene_change.is_object() ? input.scene_change.get("operation") : nullptr;
        undo = op && op->is_object() && op->contains("type") &&
               op->at("type").is_string() && op->at("type").as_string() == "undo";
    }
    return Id{(undo ? "undo-" : "review-") + key};
}

struct LocalTicket {
    std::string project;
    std::chrono::steady_clock::time_point issued;
    Hash input;
    std::string key;
    std::string code;
    Hash payload;
    Nat epoch{0};
};

std::mutex& local_reviews_mutex() {
    static std::mutex m;
    return m;
}
std::vector<LocalTicket>& local_reviews() {
    static std::vector<LocalTicket> v;
    return v;
}

Json local_preview(const Service& s, const std::string& id, const LocalInput& input) {
    std::string key = kaiwu::base::uuid_v4();
    Hash fingerprint{canonical_digest_hex(Json::array({Json(id), to_json_local_input(input)}))};
    Json view;

    switch (input.kind) {
        case LocalInput::Kind::Discard: {
            auto r = s.discard_poster_review(id, input.base_rev, std::nullopt);
            if (!r.is_ok()) throw_op(r.error());
            view = std::move(r.value());
            break;
        }
        case LocalInput::Kind::Create: {
            ensure_op(input.licensed && input.form.is_object(), "DENIED");
            auto image = decode_local_png(input.png_hex);
            view = Json::object({
                {"projectId", Json(id)},
                {"epoch", Json(1)},
                {"baseRev", Json(0)},
                {"staged", Json(false)},
                {"payloadRef", to_json(fingerprint)},
                {"diff", Json::array({
                    Json::object({{"target", Json("manual.poster")}, {"after", input.form}}),
                    Json::object({{"target", Json("product.hero")}, {"after", Json(kaiwu::base::sha256_hex(image))}}),
                })},
            });
            break;
        }
        case LocalInput::Kind::Edit: {
            auto r = s.preview_poster(id, input.base_rev, input.change, local_review_id(input, key));
            if (!r.is_ok()) throw_op(r.error());
            view = std::move(r.value());
            break;
        }
        case LocalInput::Kind::Scene: {
            auto ep = s.poster_scene_epoch(id, input.base_rev, input.scene_change);
            if (!ep.is_ok()) throw_op(ep.error());
            auto plan = s.preview_scene(Actor::Workbench, id, input.scene_change);
            if (!plan.is_ok()) throw_op(plan.error());
            ensure_op(plan.value().payload_ref == input.payload_ref, "RECHECK_REQUIRED");
            view = Json::object({
                {"projectId", Json(id)},
                {"epoch", to_json(ep.value())},
                {"baseRev", to_json(input.base_rev)},
                {"payloadRef", to_json(input.payload_ref)},
                {"staged", Json(false)},
            });
            break;
        }
    }

    ensure_op(view.is_object() && view.contains("payloadRef") && view.contains("epoch"), "INVALID_WIRE");
    auto payload_r = from_wire_json<Hash>(view.at("payloadRef"));
    auto epoch_r = from_wire_json<Nat>(view.at("epoch"));
    ensure_op(payload_r.is_ok() && epoch_r.is_ok(), "INVALID_WIRE");

    const char* action = "DISCARD";
    if (input.kind == LocalInput::Kind::Create) action = "CREATE";
    else if (input.kind == LocalInput::Kind::Edit) action = "EDIT";
    else if (input.kind == LocalInput::Kind::Scene) action = "SCENE";

    std::string code = uuid_v4_simple_10();
    {
        std::lock_guard<std::mutex> lock(local_reviews_mutex());
        auto& pending = local_reviews();
        auto now = std::chrono::steady_clock::now();
        pending.erase(
            std::remove_if(pending.begin(), pending.end(), [&](const LocalTicket& t) {
                return (now - t.issued) >= std::chrono::seconds(300);
            }),
            pending.end());
        ensure_op(pending.size() < 64, "RECHECK_REQUIRED");

        std::string rev_str = view.contains("baseRev") ? kaiwu::base::dump_json(view.at("baseRev")) : "null";
        std::printf(
            "Studio %s %s rev=%s digest=%s code=%s\n",
            id.c_str(),
            action,
            rev_str.c_str(),
            payload_r.value().value.c_str(),
            code.c_str());
        std::fflush(stdout);

        pending.push_back(LocalTicket{
            id,
            now,
            std::move(fingerprint),
            key,
            std::move(code),
            std::move(payload_r.value()),
            epoch_r.value(),
        });
    }

    view["ticket"] = Json(std::move(key));
    return view;
}

Json local_approve(
    const Service& s,
    const std::string& id,
    const LocalInput& input,
    const std::string& key,
    const std::string& code) {
    LocalTicket ticket;
    {
        std::lock_guard<std::mutex> lock(local_reviews_mutex());
        auto& pending = local_reviews();
        auto it = std::find_if(pending.begin(), pending.end(), [&](const LocalTicket& t) {
            return t.key == key && t.project == id;
        });
        ensure_op(it != pending.end(), "RECHECK_REQUIRED");
        ticket = std::move(*it);
        *it = std::move(pending.back());
        pending.pop_back();
    }

    Hash fp{canonical_digest_hex(Json::array({Json(id), to_json_local_input(input)}))};
    ensure_op(
        (std::chrono::steady_clock::now() - ticket.issued) < std::chrono::seconds(300) &&
            code == ticket.code &&
            ticket.input == fp,
        "DENIED");

    Id approval_ref = local_review_id(input, key);
    if (input.kind == LocalInput::Kind::Discard) {
        auto r = s.discard_poster_review(id, input.base_rev, std::make_pair(ticket.epoch, ticket.payload));
        if (!r.is_ok()) throw_op(r.error());
        return std::move(r.value());
    }
    if (input.kind == LocalInput::Kind::Create) {
        ensure_op(input.licensed, "DENIED");
        auto image = decode_local_png(input.png_hex);
        auto r = s.create_poster(id, input.form, std::move(image), Time{rfc3339_utc_plus_days(365)});
        if (!r.is_ok()) throw_op(r.error());
        return Json::object({{"projectId", Json(id)}, {"revision", Json(1)}});
    }

    Command commit;
    commit.project_id = Id{id};
    commit.base_rev = input.base_rev;
    commit.action = Action::Commit;
    commit.request_id = Id{"commit-" + key};
    commit.payload_ref = ticket.payload;
    commit.approval_ref = std::move(approval_ref);

    if (input.kind == LocalInput::Kind::Edit) {
        auto r = s.approve_poster(ticket.epoch, commit, input.change);
        if (!r.is_ok()) throw_op(r.error());
    } else if (input.kind == LocalInput::Kind::Scene) {
        auto tr = s.poster_scene_target(id, input.base_rev, input.scene_change);
        if (!tr.is_ok()) throw_op(tr.error());
        auto [epoch, target] = std::move(tr.value());
        ensure_op(ticket.epoch == epoch, "RECHECK_REQUIRED");
        Json op_val = input.scene_change.is_object() && input.scene_change.contains("operation")
            ? input.scene_change.at("operation")
            : Json(nullptr);
        auto ar = s.approve_scene_edit(
            ticket.epoch,
            commit,
            Id{"poster"},
            op_val,
            {SceneWrite{std::move(target), SceneField::Matrix}});
        if (!ar.is_ok()) throw_op(ar.error());
    } else {
        throw_op("INVALID_WIRE");
    }

    Command propose = commit;
    propose.action = Action::Propose;
    propose.request_id = Id{"propose-" + key};
    propose.approval_ref.reset();

    return Json::object({
        {"propose", to_json(propose)},
        {"commit", to_json(commit)},
    });
}

} // namespace

Json handle_studio_local(
    const Service& s,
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
            body.size() == 2 && body.contains("authoring"),
        "INVALID_WIRE");

    const Json& auth_wire = body.at("authoring");
    LocalRequest req = parse_local_request(auth_wire);
    ensure_op(
        canonical_digest_hex(to_json_local_request(req)) == canonical_digest_hex(auth_wire),
        "INVALID_WIRE");

    switch (req.kind) {
        case LocalRequest::Kind::Download: {
            auto r = s.poster_download(id, req.base_rev, req.pin_hash, req.format, req.output_hash);
            if (!r.is_ok()) throw_op(r.error());
            return std::move(r.value());
        }
        case LocalRequest::Kind::View: {
            auto r = s.poster_view(id, req.base_rev);
            if (!r.is_ok()) throw_op(r.error());
            auto [view, image] = std::move(r.value());
            view["pngHex"] = Json(kaiwu::base::hex_encode(image));
            return view;
        }
        case LocalRequest::Kind::Preview:
            return local_preview(s, id, req.input);
        case LocalRequest::Kind::Approve:
            ensure_op(req.confirmed, "DENIED");
            return local_approve(s, id, req.input, req.ticket, req.code);
    }
    throw_op("DENIED");
}

} // namespace kaiwu::cli::ops
