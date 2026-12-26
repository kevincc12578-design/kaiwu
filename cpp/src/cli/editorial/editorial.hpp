#pragma once

#include "base/json.hpp"

#include <filesystem>
#include <optional>
#include <stdexcept>
#include <string>
#include <vector>

namespace kaiwu::cli::editorial {

struct EditorialError : public std::runtime_error {
    int status = 400;
    std::string code;
    std::string message;
    std::optional<kaiwu::base::Json> details;

    EditorialError(int status_code,
                   std::string err_code,
                   std::string err_message,
                   std::optional<kaiwu::base::Json> err_details = std::nullopt)
        : std::runtime_error(err_code + ": " + err_message),
          status(status_code),
          code(std::move(err_code)),
          message(std::move(err_message)),
          details(std::move(err_details)) {}

    static EditorialError invalid(std::string msg) {
        return EditorialError(400, "INVALID_ARGUMENT", std::move(msg));
    }

    static EditorialError internal(std::string msg) {
        return EditorialError(500, "INTERNAL_ERROR", std::move(msg));
    }
};

inline constexpr const char* kLegacyEditorialIds[3] = {
    "ark-chronos",
    "kinetic-collage",
    "anime-duality",
};

kaiwu::base::Json render_properties();
void validate_editorial(const kaiwu::base::Json& input);
kaiwu::base::Json list_templates(const std::optional<std::string>& template_id);
kaiwu::base::Json render_editorial(const std::filesystem::path& repo_root, kaiwu::base::Json input);

kaiwu::base::Json v2_template_ids();
kaiwu::base::Json v2_render_properties();
bool v2_is_pack(const kaiwu::base::Json& input);
kaiwu::base::Json v2_list(const kaiwu::base::Json& input);
kaiwu::base::Json v2_render_pack(const std::filesystem::path& repo_root, const kaiwu::base::Json& input);
kaiwu::base::Json v2_analyze(const std::string& image_path);
kaiwu::base::Json v2_create(const kaiwu::base::Json& input);
kaiwu::base::Json v2_scene_motion(const std::filesystem::path& repo_root, const kaiwu::base::Json& input);
kaiwu::base::Json v2_decompose_live2d(const std::filesystem::path& repo_root, const kaiwu::base::Json& input);

} // namespace kaiwu::cli::editorial
