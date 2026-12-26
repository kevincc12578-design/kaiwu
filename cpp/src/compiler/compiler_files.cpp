#include "compiler/compiler_files.hpp"

#include <algorithm>
#include <atomic>
#include <cctype>
#include <fstream>
#include <system_error>

#ifndef NOMINMAX
#define NOMINMAX
#endif
#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#include <windows.h>

#include "base/fs_util.hpp"

namespace kaiwu::compiler {

CompilerError CompilerError::io(const std::filesystem::path& p, std::string_view msg) {
    auto ps = kaiwu::base::path_to_utf8(p);
    return CompilerError(CompilerErrorKind::Io, ps + ": " + std::string(msg), ps);
}

CompilerError CompilerError::json(const std::filesystem::path& p, std::string_view msg) {
    auto ps = kaiwu::base::path_to_utf8(p);
    return CompilerError(CompilerErrorKind::Json, ps + ": " + std::string(msg), ps);
}

CompilerError CompilerError::catalog(std::string msg) {
    return CompilerError(CompilerErrorKind::Catalog, "invalid registry catalog: " + msg);
}

CompilerError CompilerError::template_manifest(std::string msg) {
    return CompilerError(CompilerErrorKind::TemplateManifest, "invalid template manifest: " + msg);
}

CompilerError CompilerError::unknown_template(std::string id) {
    return CompilerError(CompilerErrorKind::UnknownTemplate, "unknown template project: " + id);
}

CompilerError CompilerError::unknown_component(std::string id) {
    return CompilerError(CompilerErrorKind::UnknownComponent, "unknown registry component: " + id);
}

CompilerError CompilerError::unsafe_path(std::string p) {
    return CompilerError(CompilerErrorKind::UnsafePath, "unsafe compiler path: " + p, p);
}

CompilerError CompilerError::workspace_import(std::string p, std::string spec) {
    return CompilerError(
        CompilerErrorKind::WorkspaceImport,
        "unresolved workspace import " + spec + " in " + p,
        p,
        spec);
}

CompilerError CompilerError::invalid_contract(std::string msg) {
    return CompilerError(CompilerErrorKind::InvalidContract, "invalid contract: " + msg);
}

CompilerError CompilerError::bundle(std::string msg) {
    return CompilerError(CompilerErrorKind::Bundle, std::move(msg));
}

CompilerError CompilerError::contract(std::string msg) {
    return CompilerError(CompilerErrorKind::Contract, std::move(msg));
}

CompilerError CompilerError::font(std::string msg) {
    return CompilerError(CompilerErrorKind::Font, std::move(msg));
}

CompilerError CompilerError::serialize(std::string msg) {
    return CompilerError(CompilerErrorKind::Serialize, std::move(msg));
}

ExportedFile ExportedFile::from_json(const kaiwu::base::Json& j) {
    if (!j.is_object()) {
        throw CompilerError::serialize("ExportedFile must be an object");
    }
    return ExportedFile{
        j.at("path").as_string(),
        j.at("content").as_string(),
    };
}

kaiwu::base::Json ArtifactExportOutput::to_json() const {
    kaiwu::base::Json::Array arr;
    arr.reserve(files.size());
    for (const auto& f : files) {
        arr.push_back(f.to_json());
    }
    return kaiwu::base::Json::object({
        {"target", target},
        {"files", kaiwu::base::Json(std::move(arr))},
        {"artifactHash", artifact_hash},
    });
}

ArtifactExportOutput ArtifactExportOutput::from_json(const kaiwu::base::Json& j) {
    if (!j.is_object()) {
        throw CompilerError::serialize("ArtifactExportOutput must be an object");
    }
    ArtifactExportOutput out;
    out.target = j.at("target").as_string();
    out.artifact_hash = j.at("artifactHash").as_string();
    for (const auto& item : j.at("files").as_array()) {
        out.files.push_back(ExportedFile::from_json(item));
    }
    return out;
}

namespace detail {

namespace {

bool decode_utf8_front(std::string_view s, uint32_t& cp, size_t& len) {
    if (s.empty()) return false;
    unsigned char b0 = static_cast<unsigned char>(s[0]);
    if (b0 < 0x80) {
        cp = b0;
        len = 1;
        return true;
    }
    if ((b0 & 0xE0) == 0xC0 && s.size() >= 2) {
        cp = ((b0 & 0x1Fu) << 6) | (static_cast<unsigned char>(s[1]) & 0x3Fu);
        len = 2;
        return true;
    }
    if ((b0 & 0xF0) == 0xE0 && s.size() >= 3) {
        cp = ((b0 & 0x0Fu) << 12) |
             ((static_cast<unsigned char>(s[1]) & 0x3Fu) << 6) |
             (static_cast<unsigned char>(s[2]) & 0x3Fu);
        len = 3;
        return true;
    }
    if ((b0 & 0xF8) == 0xF0 && s.size() >= 4) {
        cp = ((b0 & 0x07u) << 18) |
             ((static_cast<unsigned char>(s[1]) & 0x3Fu) << 12) |
             ((static_cast<unsigned char>(s[2]) & 0x3Fu) << 6) |
             (static_cast<unsigned char>(s[3]) & 0x3Fu);
        len = 4;
        return true;
    }
    cp = b0;
    len = 1;
    return true;
}

bool decode_utf8_back(std::string_view s, uint32_t& cp, size_t& len) {
    if (s.empty()) return false;
    size_t i = s.size() - 1;
    while (i > 0 && (static_cast<unsigned char>(s[i]) & 0xC0) == 0x80) {
        --i;
    }
    return decode_utf8_front(s.substr(i), cp, len) && (i + len == s.size());
}

bool is_js_whitespace(uint32_t cp) {
    return (cp >= 0x0009 && cp <= 0x000D) || cp == 0x0020 || cp == 0x00A0 ||
           cp == 0x1680 || (cp >= 0x2000 && cp <= 0x200A) || cp == 0x2028 ||
           cp == 0x2029 || cp == 0x202F || cp == 0x205F || cp == 0x3000 ||
           cp == 0xFEFF;
}

bool is_windows_device_name(std::string_view segment) {
    auto dot = segment.find('.');
    std::string_view stem = (dot == std::string_view::npos) ? segment : segment.substr(0, dot);
    while (!stem.empty() && std::isspace(static_cast<unsigned char>(stem.back()))) {
        stem.remove_suffix(1);
    }
    std::string upper;
    upper.reserve(stem.size());
    for (unsigned char c : stem) {
        upper.push_back(static_cast<char>(std::toupper(c)));
    }
    if (upper == "CON" || upper == "PRN" || upper == "AUX" || upper == "NUL" ||
        upper == "CONIN$" || upper == "CONOUT$") {
        return true;
    }
    std::string_view suffix;
    if (upper.rfind("COM", 0) == 0 || upper.rfind("LPT", 0) == 0) {
        suffix = std::string_view(upper).substr(3);
    } else {
        return false;
    }
    if (suffix.size() == 1 && suffix[0] >= '0' && suffix[0] <= '9') {
        return true;
    }
    // Superscript digits ¹ (\xC2\xB9), ² (\xC2\xB2), ³ (\xC2\xB3)
    return suffix == "\xC2\xB9" || suffix == "\xC2\xB2" || suffix == "\xC2\xB3";
}

bool is_unsafe_segment(std::string_view part) {
    if (part.empty() || part == "." || part.find("..") != std::string_view::npos) {
        return true;
    }
    if (part.back() == '.' || part.back() == ' ') {
        return true;
    }
    for (unsigned char ch : part) {
        if (ch < 0x20 || ch == 0x7F || ch == '\\' || ch == ':' || ch == '<' ||
            ch == '>' || ch == '"' || ch == '|' || ch == '?' || ch == '*') {
            return true;
        }
    }
    return is_windows_device_name(part);
}

std::string relative_posix_text(const std::filesystem::path& rel) {
    std::string out;
    for (const auto& part : rel) {
        std::string s = kaiwu::base::path_to_utf8(part);
        if (s.empty() || s == "." || s == ".." || s == "/" || s == "\\" ||
            s.find(':') != std::string::npos) {
            throw CompilerError::unsafe_path(kaiwu::base::path_to_utf8(rel));
        }
        if (!out.empty()) out.push_back('/');
        out += s;
    }
    return out;
}

bool path_starts_with(const std::filesystem::path& candidate, const std::filesystem::path& root) {
    auto c_it = candidate.begin();
    auto r_it = root.begin();
    for (; r_it != root.end(); ++r_it, ++c_it) {
        if (c_it == candidate.end()) return false;
        std::string rs = kaiwu::base::to_lower_ascii(kaiwu::base::path_to_utf8(*r_it));
        std::string cs = kaiwu::base::to_lower_ascii(kaiwu::base::path_to_utf8(*c_it));
        if (rs != cs) return false;
    }
    return true;
}

} // namespace

std::string_view js_trim(std::string_view value) {
    uint32_t cp = 0;
    size_t len = 0;
    while (!value.empty() && decode_utf8_front(value, cp, len) && is_js_whitespace(cp)) {
        value.remove_prefix(len);
    }
    while (!value.empty() && decode_utf8_back(value, cp, len) && is_js_whitespace(cp)) {
        value.remove_suffix(len);
    }
    return value;
}

bool is_reparse_or_symlink(const std::filesystem::path& path) {
    DWORD attrs = GetFileAttributesW(path.c_str());
    if (attrs == INVALID_FILE_ATTRIBUTES) {
        return false;
    }
    return (attrs & FILE_ATTRIBUTE_REPARSE_POINT) != 0;
}

std::filesystem::path canonicalize_path(const std::filesystem::path& path) {
    std::error_code ec;
    auto c = std::filesystem::canonical(path, ec);
    if (ec) {
        throw CompilerError::io(path, ec.message());
    }
    return c;
}

std::string read_text_file(const std::filesystem::path& path) {
    std::string err;
    auto content = kaiwu::base::read_file_text(path, &err);
    if (!content.has_value()) {
        throw CompilerError::io(path, err.empty() ? "failed to read file" : err);
    }
    return std::move(*content);
}

kaiwu::base::Json read_json_file(const std::filesystem::path& path) {
    auto text = read_text_file(path);
    try {
        return kaiwu::base::parse_json(text);
    } catch (const kaiwu::base::JsonError& e) {
        throw CompilerError::json(path, e.what());
    }
}

void create_dirs(const std::filesystem::path& path) {
    std::error_code ec;
    std::filesystem::create_directories(path, ec);
    if (ec) {
        throw CompilerError::io(path, ec.message());
    }
}

void check_relative_path(std::string_view path) {
    if (path.empty()) {
        throw CompilerError::unsafe_path(std::string(path));
    }
    size_t pos = 0;
    while (true) {
        auto slash = path.find('/', pos);
        std::string_view part = (slash == std::string_view::npos)
                                    ? path.substr(pos)
                                    : path.substr(pos, slash - pos);
        if (is_unsafe_segment(part)) {
            throw CompilerError::unsafe_path(std::string(path));
        }
        if (slash == std::string_view::npos) break;
        pos = slash + 1;
    }
}

FileMap read_source_tree(
    const std::filesystem::path& source,
    std::string_view prefix,
    const std::function<bool(const std::filesystem::path&)>& include) {
    check_relative_path(prefix);
    FileMap files;

    std::error_code ec;
    if (!std::filesystem::exists(source, ec)) {
        throw CompilerError::io(source, ec ? ec.message() : "path does not exist");
    }
    if (is_reparse_or_symlink(source)) {
        throw CompilerError::unsafe_path(kaiwu::base::path_to_utf8(source));
    }

    auto visit_dir = [&](auto&& self, const std::filesystem::path& dir) -> void {
        std::vector<std::filesystem::directory_entry> entries;
        std::error_code dec;
        for (const auto& entry : std::filesystem::directory_iterator(dir, dec)) {
            entries.push_back(entry);
        }
        if (dec) {
            throw CompilerError::io(dir, dec.message());
        }
        std::sort(entries.begin(), entries.end(), [](const auto& a, const auto& b) {
            return kaiwu::base::path_to_utf8(a.path().filename()) <
                   kaiwu::base::path_to_utf8(b.path().filename());
        });
        for (const auto& entry : entries) {
            const auto& p = entry.path();
            if (is_reparse_or_symlink(p)) {
                throw CompilerError::unsafe_path(kaiwu::base::path_to_utf8(p));
            }
            std::error_code fec;
            if (entry.is_directory(fec)) {
                self(self, p);
            } else if (entry.is_regular_file(fec)) {
                if (include(p)) {
                    auto rel = std::filesystem::relative(p, source, fec);
                    if (fec) {
                        throw CompilerError::io(p, fec.message());
                    }
                    std::string out_path = std::string(prefix) + "/" + relative_posix_text(rel);
                    check_relative_path(out_path);
                    files.emplace(std::move(out_path), read_text_file(p));
                }
            } else if (fec) {
                throw CompilerError::io(p, fec.message());
            }
        }
    };

    if (std::filesystem::is_directory(source, ec)) {
        visit_dir(visit_dir, source);
    } else if (std::filesystem::is_regular_file(source, ec)) {
        if (include(source)) {
            files.emplace(std::string(prefix), read_text_file(source));
        }
    } else {
        throw CompilerError::io(source, ec ? ec.message() : "unsupported file type");
    }
    return files;
}

std::vector<ExportedFile> sorted_files(FileMap map) {
    std::vector<ExportedFile> files;
    files.reserve(map.size());
    for (auto& [path, content] : map) {
        files.push_back(ExportedFile{std::move(path), std::move(content)});
    }
    std::sort(files.begin(), files.end(), [](const ExportedFile& a, const ExportedFile& b) {
        return kaiwu::base::to_lower_ascii(a.path) < kaiwu::base::to_lower_ascii(b.path);
    });
    return files;
}

ScratchDir ScratchDir::create_in(const std::filesystem::path& base) {
    static std::atomic<uint64_t> next_serial{0};
    DWORD pid = GetCurrentProcessId();
    for (;;) {
        uint64_t serial = next_serial.fetch_add(1, std::memory_order_relaxed);
        auto candidate = base / kaiwu::base::path_from_utf8(
            ".kaiwu-compiler-" + std::to_string(pid) + "-" + std::to_string(serial));
        std::error_code ec;
        if (std::filesystem::create_directory(candidate, ec)) {
            return ScratchDir(std::move(candidate));
        }
        if (!ec && std::filesystem::exists(candidate)) {
            continue;
        }
        if (ec && ec == std::errc::file_exists) {
            continue;
        }
        throw CompilerError::io(candidate, ec ? ec.message() : "failed to create scratch dir");
    }
}

ScratchDir::~ScratchDir() {
    if (!path_.empty()) {
        std::error_code ec;
        std::filesystem::remove_all(path_, ec);
    }
}

ScratchDir::ScratchDir(ScratchDir&& other) noexcept : path_(std::move(other.path_)) {
    other.path_.clear();
}

ScratchDir& ScratchDir::operator=(ScratchDir&& other) noexcept {
    if (this != &other) {
        if (!path_.empty()) {
            std::error_code ec;
            std::filesystem::remove_all(path_, ec);
        }
        path_ = std::move(other.path_);
        other.path_.clear();
    }
    return *this;
}

void write_atomic_text(const std::filesystem::path& path, std::string_view content) {
    auto parent = path.parent_path();
    if (parent.empty()) {
        throw CompilerError::unsafe_path(kaiwu::base::path_to_utf8(path));
    }
    auto scratch = ScratchDir::create_in(parent);
    auto stage = scratch.path() / L"write.tmp";
    {
        std::ofstream ofs(stage, std::ios::binary | std::ios::trunc);
        if (!ofs) {
            throw CompilerError::io(stage, "failed to open stage file for writing");
        }
        ofs.write(content.data(), static_cast<std::streamsize>(content.size()));
        ofs.flush();
        if (!ofs) {
            throw CompilerError::io(stage, "failed to write stage file");
        }
    }
    if (!MoveFileExW(stage.c_str(), path.c_str(), MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH)) {
        DWORD err = GetLastError();
        throw CompilerError::io(path, "MoveFileExW failed with error " + std::to_string(err));
    }
}

void write_export(const std::filesystem::path& root, const std::vector<ExportedFile>& files) {
    for (const auto& f : files) {
        check_relative_path(f.path);
    }
    create_dirs(root);
    auto canon_root = canonicalize_path(root);
    std::vector<std::filesystem::path> destinations;
    destinations.reserve(files.size());

    for (const auto& f : files) {
        auto slash = f.path.rfind('/');
        std::string_view parents = (slash == std::string::npos)
                                       ? std::string_view{}
                                       : std::string_view(f.path).substr(0, slash);
        std::string_view filename = (slash == std::string::npos)
                                        ? std::string_view(f.path)
                                        : std::string_view(f.path).substr(slash + 1);
        auto parent = canon_root;
        size_t pos = 0;
        while (pos < parents.size()) {
            auto next = parents.find('/', pos);
            std::string_view part = (next == std::string_view::npos)
                                        ? parents.substr(pos)
                                        : parents.substr(pos, next - pos);
            if (!part.empty()) {
                parent /= kaiwu::base::path_from_utf8(part);
                std::error_code ec;
                std::filesystem::create_directory(parent, ec);
                if (ec && ec != std::errc::file_exists) {
                    throw CompilerError::io(parent, ec.message());
                }
                DWORD attrs = GetFileAttributesW(parent.c_str());
                if (attrs == INVALID_FILE_ATTRIBUTES ||
                    (attrs & FILE_ATTRIBUTE_DIRECTORY) == 0 ||
                    (attrs & FILE_ATTRIBUTE_REPARSE_POINT) != 0 ||
                    !path_starts_with(canonicalize_path(parent), canon_root)) {
                    throw CompilerError::unsafe_path(kaiwu::base::path_to_utf8(parent));
                }
            }
            if (next == std::string_view::npos) break;
            pos = next + 1;
        }
        auto dest = parent / kaiwu::base::path_from_utf8(filename);
        DWORD attrs = GetFileAttributesW(dest.c_str());
        if (attrs != INVALID_FILE_ATTRIBUTES) {
            if ((attrs & FILE_ATTRIBUTE_DIRECTORY) != 0 ||
                (attrs & FILE_ATTRIBUTE_REPARSE_POINT) != 0) {
                throw CompilerError::unsafe_path(kaiwu::base::path_to_utf8(dest));
            }
        }
        destinations.push_back(std::move(dest));
    }

    for (size_t i = 0; i < files.size(); ++i) {
        write_atomic_text(destinations[i], files[i].content);
    }
}

} // namespace detail

} // namespace kaiwu::compiler
