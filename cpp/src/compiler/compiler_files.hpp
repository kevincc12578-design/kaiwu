#pragma once

#include <filesystem>
#include <functional>
#include <map>
#include <optional>
#include <stdexcept>
#include <string>
#include <string_view>
#include <vector>

#include "base/json.hpp"

namespace kaiwu::compiler {

enum class CompilerErrorKind {
    Io,
    Json,
    Catalog,
    TemplateManifest,
    UnknownTemplate,
    UnknownComponent,
    UnsafePath,
    WorkspaceImport,
    InvalidContract,
    Bundle,
    Contract,
    Font,
    Serialize,
};

struct CompilerError : std::runtime_error {
    CompilerErrorKind kind;
    std::string detail;
    std::string path;
    std::string specifier;

    CompilerError(CompilerErrorKind k, std::string msg, std::string p = {}, std::string spec = {})
        : std::runtime_error(msg),
          kind(k),
          detail(std::move(msg)),
          path(std::move(p)),
          specifier(std::move(spec)) {}

    static CompilerError io(const std::filesystem::path& p, std::string_view msg);
    static CompilerError json(const std::filesystem::path& p, std::string_view msg);
    static CompilerError catalog(std::string msg);
    static CompilerError template_manifest(std::string msg);
    static CompilerError unknown_template(std::string id);
    static CompilerError unknown_component(std::string id);
    static CompilerError unsafe_path(std::string p);
    static CompilerError workspace_import(std::string p, std::string spec);
    static CompilerError invalid_contract(std::string msg);
    static CompilerError bundle(std::string msg);
    static CompilerError contract(std::string msg);
    static CompilerError font(std::string msg);
    static CompilerError serialize(std::string msg);
};

struct ExportedFile {
    std::string path;
    std::string content;

    bool operator==(const ExportedFile& other) const {
        return path == other.path && content == other.content;
    }
    kaiwu::base::Json to_json() const {
        return kaiwu::base::Json::object({
            {"path", path},
            {"content", content},
        });
    }
    static ExportedFile from_json(const kaiwu::base::Json& j);
};

struct ArtifactExportOutput {
    std::string target;
    std::vector<ExportedFile> files;
    std::string artifact_hash;

    bool operator==(const ArtifactExportOutput& other) const {
        return target == other.target && files == other.files &&
               artifact_hash == other.artifact_hash;
    }
    kaiwu::base::Json to_json() const;
    static ArtifactExportOutput from_json(const kaiwu::base::Json& j);
};

namespace detail {

using FileMap = std::map<std::string, std::string>;

// ECMAScript String.prototype.trim() (WhiteSpace + LineTerminator).
std::string_view js_trim(std::string_view value);

std::filesystem::path canonicalize_path(const std::filesystem::path& path);
std::string read_text_file(const std::filesystem::path& path);
kaiwu::base::Json read_json_file(const std::filesystem::path& path);
void create_dirs(const std::filesystem::path& path);

void check_relative_path(std::string_view path);
bool is_reparse_or_symlink(const std::filesystem::path& path);

FileMap read_source_tree(
    const std::filesystem::path& source,
    std::string_view prefix,
    const std::function<bool(const std::filesystem::path&)>& include);

std::vector<ExportedFile> sorted_files(FileMap map);
void write_export(const std::filesystem::path& root, const std::vector<ExportedFile>& files);
void write_atomic_text(const std::filesystem::path& path, std::string_view content);

class ScratchDir {
public:
    static ScratchDir create_in(const std::filesystem::path& base);
    ~ScratchDir();
    ScratchDir(const ScratchDir&) = delete;
    ScratchDir& operator=(const ScratchDir&) = delete;
    ScratchDir(ScratchDir&& other) noexcept;
    ScratchDir& operator=(ScratchDir&& other) noexcept;

    const std::filesystem::path& path() const noexcept { return path_; }

private:
    explicit ScratchDir(std::filesystem::path p) : path_(std::move(p)) {}
    std::filesystem::path path_;
};

} // namespace detail

} // namespace kaiwu::compiler
