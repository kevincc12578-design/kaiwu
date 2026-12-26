#include "cli/ops/ops_cubism_assets.hpp"

#include "base/crypto.hpp"
#include "base/fs_util.hpp"
#include "cli/ops/ops_util.hpp"

#include <windows.h>

#include <algorithm>
#include <cctype>
#include <cstring>
#include <map>
#include <set>

namespace kaiwu::cli::ops {

namespace fs = std::filesystem;
using kaiwu::base::Json;

namespace {

CubismProblem make_problem(std::string_view path, std::string_view reason) {
    bool denied = (reason == "unsafePath" || reason == "unapproved" || reason == "permission");
    return CubismProblem{
        std::string(path),
        denied ? "DENIED" : "NEED_EVIDENCE",
        std::string(reason),
    };
}

bool is_safe_cubism_path(std::string_view path) {
    if (path.empty()) return false;
    size_t start = 0;
    while (true) {
        size_t slash = path.find('/', start);
        std::string_view part = (slash == std::string_view::npos)
            ? path.substr(start)
            : path.substr(start, slash - start);
        if (part.empty()) return false;
        char last = part.back();
        if (last == ' ' || last == '.') return false;
        for (char c : part) {
            if (c == '\\' || c == ':' || c == '?' || c == '#' || c == '%' ||
                c == '<' || c == '>' || c == '|' || c == '*' || c == '"') {
                return false;
            }
        }
        if (utf8_has_control(part)) return false;

        // Compute stem before first '.', trim trailing spaces, uppercase ASCII.
        size_t dot = part.find('.');
        std::string_view stem_raw = (dot == std::string_view::npos) ? part : part.substr(0, dot);
        while (!stem_raw.empty() && (stem_raw.back() == ' ' || stem_raw.back() == '\t')) {
            stem_raw.remove_suffix(1);
        }
        std::string stem;
        stem.reserve(stem_raw.size());
        for (char c : stem_raw) {
            stem.push_back(static_cast<char>(std::toupper(static_cast<unsigned char>(c))));
        }
        if (stem == "CON" || stem == "PRN" || stem == "AUX" || stem == "NUL" ||
            stem == "CONIN$" || stem == "CONOUT$") {
            return false;
        }
        for (std::string_view prefix : {"COM", "LPT"}) {
            if (stem.size() > prefix.size() &&
                std::string_view(stem).substr(0, prefix.size()) == prefix) {
                std::string_view rest = std::string_view(stem).substr(prefix.size());
                if (utf8_char_count(rest) == 1) {
                    if (rest.size() == 1 && rest[0] >= '0' && rest[0] <= '9') return false;
                    // UTF-8 superscripts ¹ (C2 B9), ² (C2 B2), ³ (C2 B3)
                    if (rest == "\xC2\xB9" || rest == "\xC2\xB2" || rest == "\xC2\xB3") {
                        return false;
                    }
                }
            }
        }

        if (slash == std::string_view::npos) break;
        start = slash + 1;
    }
    return true;
}

std::vector<uint8_t> read_cubism_file(const fs::path& canonical_root, const std::string& rel, uint64_t limit) {
    fs::path full = canonical_root;
    size_t start = 0;
    while (true) {
        size_t slash = rel.find('/', start);
        bool is_last = (slash == std::string::npos);
        std::string part = is_last ? rel.substr(start) : rel.substr(start, slash - start);
        full /= kaiwu::base::path_from_utf8(part);

        DWORD attrs = ::GetFileAttributesW(win32_wide_path(full).c_str());
        if (attrs == INVALID_FILE_ATTRIBUTES) {
            DWORD err = ::GetLastError();
            if (err == ERROR_ACCESS_DENIED) throw make_problem(rel, "permission");
            if (err == ERROR_FILE_NOT_FOUND || err == ERROR_PATH_NOT_FOUND) throw make_problem(rel, "missing");
            throw make_problem(rel, "unreadable");
        }
        if ((attrs & FILE_ATTRIBUTE_REPARSE_POINT) != 0) {
            throw make_problem(rel, "unsafePath");
        }
        if (is_last && (attrs & FILE_ATTRIBUTE_DIRECTORY) != 0) {
            throw make_problem(rel, "notFile");
        }
        if (is_last) break;
        start = slash + 1;
    }

    std::error_code ec;
    fs::path resolved = fs::canonical(full, ec);
    if (ec) {
        if (ec == std::errc::permission_denied) throw make_problem(rel, "permission");
        if (ec == std::errc::no_such_file_or_directory) throw make_problem(rel, "missing");
        throw make_problem(rel, "unreadable");
    }
    if (!kaiwu::base::is_path_within(canonical_root, resolved)) {
        throw make_problem(rel, "unsafePath");
    }

    HANDLE h = ::CreateFileW(
        win32_wide_path(resolved).c_str(),
        GENERIC_READ,
        FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE,
        nullptr,
        OPEN_EXISTING,
        FILE_ATTRIBUTE_NORMAL,
        nullptr);
    if (h == INVALID_HANDLE_VALUE) {
        DWORD err = ::GetLastError();
        if (err == ERROR_ACCESS_DENIED) throw make_problem(rel, "permission");
        if (err == ERROR_FILE_NOT_FOUND || err == ERROR_PATH_NOT_FOUND) throw make_problem(rel, "missing");
        throw make_problem(rel, "unreadable");
    }

    std::vector<uint8_t> data;
    uint8_t buf[65536];
    for (;;) {
        DWORD n = 0;
        if (!::ReadFile(h, buf, sizeof(buf), &n, nullptr)) {
            ::CloseHandle(h);
            throw make_problem(rel, "unreadable");
        }
        if (n == 0) break;
        if (static_cast<uint64_t>(data.size()) + static_cast<uint64_t>(n) > limit) {
            ::CloseHandle(h);
            throw make_problem(rel, "invalidSize");
        }
        data.insert(data.end(), buf, buf + n);
    }
    ::CloseHandle(h);
    if (data.empty()) {
        throw make_problem(rel, "invalidSize");
    }
    return data;
}

CubismCheckedFile approve_cubism_file(
    const std::string& path,
    const std::string& kind,
    const std::vector<uint8_t>& data,
    const std::function<bool(const std::string&, const std::string&, const std::string&)>& allowed) {
    std::string digest = kaiwu::base::sha256_hex(data);
    if (!allowed(path, kind, digest)) {
        throw make_problem(path, "unapproved");
    }
    return CubismCheckedFile{path, kind, digest};
}

} // namespace

CubismPackage cubism_preflight(
    const fs::path& root,
    const std::string& entry,
    const std::function<bool(const std::string&, const std::string&, const std::string&)>& allowed) {
    if (!is_safe_cubism_path(entry)) {
        throw make_problem(".", "unsafePath");
    }
    if (!kaiwu::base::ends_with(entry, ".model3.json")) {
        throw make_problem(entry, "invalidEntry");
    }
    std::error_code ec;
    fs::path canon_root = fs::canonical(root, ec);
    if (ec) {
        throw make_problem(entry, "unreadableRoot");
    }

    auto bytes = read_cubism_file(canon_root, entry, 4ull << 20);
    std::vector<CubismCheckedFile> files;
    files.push_back(approve_cubism_file(entry, "material", bytes, allowed));

    // Strict JSON parse: disallow duplicate keys inside Motions (and anywhere in model3.json for safety).
    kaiwu::base::JsonParseOptions parse_opts;
    parse_opts.allow_duplicate_keys = false;
    std::string parse_err;
    auto model_opt = kaiwu::base::try_parse_json(
        std::string_view(reinterpret_cast<const char*>(bytes.data()), bytes.size()),
        &parse_err,
        parse_opts);
    if (!model_opt || !model_opt->is_object()) {
        throw make_problem(entry, "invalidModelJson");
    }
    const Json& model = *model_opt;

    auto ver_opt = model.contains("Version") ? model.at("Version").try_uint64() : std::nullopt;
    if (!ver_opt || *ver_opt != 3) {
        throw make_problem(entry, "invalidModelJson");
    }
    const Json* refs_ptr = model.get("FileReferences");
    if (!refs_ptr || !refs_ptr->is_object()) {
        throw make_problem(entry, "invalidModelJson");
    }
    const Json::Object& refs_obj = refs_ptr->as_object();

    // deny_unknown_fields on FileReferences
    static const std::set<std::string_view> kAllowedRefKeys = {
        "Moc", "Textures", "Expressions", "Motions", "Physics", "Pose", "UserData", "DisplayInfo"};
    for (const auto& [k, v] : refs_obj) {
        (void)v;
        if (kAllowedRefKeys.find(k) == kAllowedRefKeys.end()) {
            throw make_problem(entry, "invalidModelJson");
        }
    }

    auto require_str_field = [&](const Json::Object& obj, std::string_view key) -> std::string {
        const Json* p = obj.get(key);
        if (!p || !p->is_string()) throw make_problem(entry, "invalidModelJson");
        return p->as_string();
    };
    auto optional_present_str = [&](const Json::Object& obj, std::string_view key) -> std::optional<std::string> {
        const Json* p = obj.get(key);
        if (!p) return std::nullopt;
        // Missing optional references are valid. Explicit null is malformed.
        if (!p->is_string()) throw make_problem(entry, "invalidModelJson");
        return p->as_string();
    };

    std::string moc = require_str_field(refs_obj, "Moc");

    const Json* tex_ptr = refs_obj.get("Textures");
    if (!tex_ptr || !tex_ptr->is_array() || tex_ptr->as_array().empty()) {
        throw make_problem(entry, "invalidModelJson");
    }
    std::vector<std::string> textures;
    for (const auto& t : tex_ptr->as_array()) {
        if (!t.is_string()) throw make_problem(entry, "invalidModelJson");
        textures.push_back(t.as_string());
    }

    struct Expr { std::string name; std::string file; };
    std::vector<Expr> expressions;
    if (const Json* exp_ptr = refs_obj.get("Expressions")) {
        if (!exp_ptr->is_array()) throw make_problem(entry, "invalidModelJson");
        for (const auto& e : exp_ptr->as_array()) {
            if (!e.is_object()) throw make_problem(entry, "invalidModelJson");
            std::string ename = require_str_field(e.as_object(), "Name");
            std::string efile = require_str_field(e.as_object(), "File");
            if (is_blank_utf8(ename)) throw make_problem(entry, "invalidModelJson");
            expressions.push_back(Expr{std::move(ename), std::move(efile)});
        }
    }

    struct MotionRef { std::string file; std::optional<std::string> sound; };
    std::map<std::string, std::vector<MotionRef>> motions;
    if (const Json* mot_ptr = refs_obj.get("Motions")) {
        if (!mot_ptr->is_object()) throw make_problem(entry, "invalidModelJson");
        for (const auto& [gname, glist] : mot_ptr->as_object()) {
            if (!glist.is_array()) throw make_problem(entry, "invalidModelJson");
            if (motions.count(gname) != 0) throw make_problem(entry, "invalidModelJson");
            std::vector<MotionRef> vec;
            for (const auto& m : glist.as_array()) {
                if (!m.is_object()) throw make_problem(entry, "invalidModelJson");
                std::string mfile = require_str_field(m.as_object(), "File");
                auto msound = optional_present_str(m.as_object(), "Sound");
                vec.push_back(MotionRef{std::move(mfile), std::move(msound)});
            }
            motions.emplace(gname, std::move(vec));
        }
    }

    auto physics = optional_present_str(refs_obj, "Physics");
    auto pose = optional_present_str(refs_obj, "Pose");
    auto user_data = optional_present_str(refs_obj, "UserData");
    auto display_info = optional_present_str(refs_obj, "DisplayInfo");

    std::vector<CubismGroup> groups;
    if (const Json* grp_ptr = model.get("Groups")) {
        if (!grp_ptr->is_array()) throw make_problem(entry, "invalidModelJson");
        for (const auto& g : grp_ptr->as_array()) {
            if (!g.is_object()) throw make_problem(entry, "invalidModelJson");
            std::string gname = require_str_field(g.as_object(), "Name");
            std::string gtarget = require_str_field(g.as_object(), "Target");
            const Json* ids_ptr = g.as_object().get("Ids");
            if (!ids_ptr || !ids_ptr->is_array()) throw make_problem(entry, "invalidModelJson");
            std::vector<std::string> ids;
            for (const auto& idv : ids_ptr->as_array()) {
                if (!idv.is_string()) throw make_problem(entry, "invalidModelJson");
                ids.push_back(idv.as_string());
            }
            groups.push_back(CubismGroup{std::move(gname), std::move(gtarget), std::move(ids)});
        }
    }

    std::string base;
    size_t last_slash = entry.rfind('/');
    if (last_slash != std::string::npos) {
        base = entry.substr(0, last_slash + 1);
    }

    uint64_t remaining = 512ull << 20;
    auto check_file = [&](const std::string& name, const std::string& kind,
                          std::string_view suffix, const uint8_t* magic, size_t magic_len) {
        if (!is_safe_cubism_path(name)) {
            throw make_problem(entry, "unsafePath");
        }
        std::string full_rel = base + name;
        if (!suffix.empty() && !kaiwu::base::ends_with(full_rel, suffix)) {
            throw make_problem(full_rel, "invalidExtension");
        }
        uint64_t cap = std::min<uint64_t>(remaining, 128ull << 20);
        auto data = read_cubism_file(canon_root, full_rel, cap);
        remaining -= static_cast<uint64_t>(data.size());
        CubismCheckedFile checked = approve_cubism_file(full_rel, kind, data, allowed);
        if (magic_len > 0 && (data.size() < magic_len || std::memcmp(data.data(), magic, magic_len) != 0)) {
            throw make_problem(full_rel, "invalidContent");
        }
        if (kind == "material") {
            auto parsed = kaiwu::base::try_parse_json(
                std::string_view(reinterpret_cast<const char*>(data.data()), data.size()));
            if (!parsed || !parsed->is_object()) {
                throw make_problem(full_rel, "invalidContent");
            }
        }
        files.push_back(std::move(checked));
    };

    static constexpr uint8_t kMocMagic[4] = {'M', 'O', 'C', '3'};
    static constexpr uint8_t kPngMagic[8] = {0x89, 'P', 'N', 'G', '\r', '\n', 0x1A, '\n'};

    check_file(moc, "model", ".moc3", kMocMagic, sizeof(kMocMagic));
    for (const auto& t : textures) {
        check_file(t, "texture", ".png", kPngMagic, sizeof(kPngMagic));
    }
    for (const auto& e : expressions) {
        check_file(e.file, "material", ".exp3.json", nullptr, 0);
    }
    for (const auto& [_, list] : motions) {
        for (const auto& m : list) {
            check_file(m.file, "material", ".motion3.json", nullptr, 0);
            if (m.sound.has_value()) {
                check_file(*m.sound, "voice", "", nullptr, 0);
            }
        }
    }
    if (physics) check_file(*physics, "material", ".physics3.json", nullptr, 0);
    if (pose) check_file(*pose, "material", ".pose3.json", nullptr, 0);
    if (user_data) check_file(*user_data, "material", ".userdata3.json", nullptr, 0);
    if (display_info) check_file(*display_info, "material", ".cdi3.json", nullptr, 0);

    return CubismPackage{std::move(files), std::move(groups)};
}

} // namespace kaiwu::cli::ops
