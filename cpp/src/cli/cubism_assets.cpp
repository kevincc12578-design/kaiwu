#include "cli/cubism_assets.hpp"

#ifndef NOMINMAX
#define NOMINMAX
#endif
#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#include <windows.h>

#include <algorithm>
#include <cctype>
#include <cstring>
#include <fstream>
#include <map>
#include <optional>
#include <set>

#include "base/crypto.hpp"
#include "base/fs_util.hpp"

namespace kaiwu::cli::cubism_assets {

base::Json to_json(const Problem& p) {
    return base::Json::object({
        {"path", p.path},
        {"code", p.code},
        {"reason", p.reason},
    });
}

base::Json to_json(const CheckedFile& f) {
    return base::Json::object({
        {"path", f.path},
        {"kind", f.kind},
        {"sha256", f.sha256},
    });
}

base::Json to_json(const Group& g) {
    base::Json ids = base::Json::array();
    for (const auto& id : g.ids) {
        ids.push_back(id);
    }
    return base::Json::object({
        {"name", g.name},
        {"target", g.target},
        {"ids", std::move(ids)},
    });
}

base::Json to_json(const Package& pkg) {
    base::Json files = base::Json::array();
    for (const auto& f : pkg.files) {
        files.push_back(to_json(f));
    }
    base::Json groups = base::Json::array();
    for (const auto& g : pkg.groups) {
        groups.push_back(to_json(g));
    }
    return base::Json::object({
        {"files", std::move(files)},
        {"groups", std::move(groups)},
    });
}

namespace {

Problem make_problem(std::string_view path, std::string_view reason) {
    std::string code = (reason == "unsafePath" || reason == "unapproved" || reason == "permission")
        ? "DENIED"
        : "NEED_EVIDENCE";
    return Problem{std::string(path), std::move(code), std::string(reason)};
}

bool has_control_char(std::string_view s) {
    size_t i = 0;
    while (i < s.size()) {
        unsigned char c = static_cast<unsigned char>(s[i]);
        if (c < 0x20 || c == 0x7F) {
            return true;
        }
        // C1 control characters U+0080..U+009F in UTF-8: 0xC2 0x80..0x9F
        if (c == 0xC2 && i + 1 < s.size()) {
            unsigned char c2 = static_cast<unsigned char>(s[i + 1]);
            if (c2 >= 0x80 && c2 <= 0x9F) {
                return true;
            }
        }
        ++i;
    }
    return false;
}

bool is_reserved_com_lpt(std::string_view stem) {
    for (std::string_view prefix : {"COM", "LPT"}) {
        if (stem.size() > prefix.size() && stem.substr(0, prefix.size()) == prefix) {
            std::string_view rest = stem.substr(prefix.size());
            if (rest.size() == 1 && rest[0] >= '0' && rest[0] <= '9') {
                return true;
            }
            // Superscript ¹ (C2 B9), ² (C2 B2), ³ (C2 B3)
            if (rest == "\xC2\xB9" || rest == "\xC2\xB2" || rest == "\xC2\xB3") {
                return true;
            }
        }
    }
    return false;
}

bool is_safe_path(std::string_view path) {
    if (path.empty()) {
        return false;
    }
    size_t pos = 0;
    while (true) {
        size_t slash = path.find('/', pos);
        std::string_view part = (slash == std::string_view::npos)
            ? path.substr(pos)
            : path.substr(pos, slash - pos);

        if (part.empty()) {
            return false;
        }
        if (part.back() == ' ' || part.back() == '.') {
            return false;
        }
        if (part.find_first_of("\\:?#%<>|*\"") != std::string_view::npos) {
            return false;
        }
        if (has_control_char(part)) {
            return false;
        }

        size_t dot = part.find('.');
        std::string_view stem_raw = (dot == std::string_view::npos) ? part : part.substr(0, dot);
        while (!stem_raw.empty() && std::isspace(static_cast<unsigned char>(stem_raw.back()))) {
            stem_raw.remove_suffix(1);
        }
        std::string stem;
        stem.reserve(stem_raw.size());
        for (char c : stem_raw) {
            stem.push_back(static_cast<char>(std::toupper(static_cast<unsigned char>(c))));
        }
        if (stem == "CON" || stem == "PRN" || stem == "AUX" || stem == "NUL" ||
            stem == "CONIN$" || stem == "CONOUT$" || is_reserved_com_lpt(stem)) {
            return false;
        }

        if (slash == std::string_view::npos) {
            break;
        }
        pos = slash + 1;
    }
    return true;
}

std::variant<std::vector<uint8_t>, Problem> read_safe_file(
    const std::filesystem::path& canonical_root,
    std::string_view rel_path,
    uint64_t limit) {
    auto win_err_to_problem = [&](DWORD err) -> Problem {
        if (err == ERROR_ACCESS_DENIED) {
            return make_problem(rel_path, "permission");
        }
        if (err == ERROR_FILE_NOT_FOUND || err == ERROR_PATH_NOT_FOUND) {
            return make_problem(rel_path, "missing");
        }
        return make_problem(rel_path, "unreadable");
    };

    std::filesystem::path full = canonical_root;
    auto parts = base::split_string(rel_path, '/');
    for (size_t i = 0; i < parts.size(); ++i) {
        full /= base::path_from_utf8(parts[i]);
        DWORD attrs = GetFileAttributesW(full.c_str());
        if (attrs == INVALID_FILE_ATTRIBUTES) {
            return win_err_to_problem(GetLastError());
        }
        if ((attrs & FILE_ATTRIBUTE_REPARSE_POINT) != 0) {
            return make_problem(rel_path, "unsafePath");
        }
        bool is_last = (i + 1 == parts.size());
        if (is_last && (attrs & FILE_ATTRIBUTE_DIRECTORY) != 0) {
            return make_problem(rel_path, "notFile");
        }
    }

    std::error_code ec;
    auto canon = std::filesystem::canonical(full, ec);
    if (ec) {
        if (ec == std::errc::permission_denied) return make_problem(rel_path, "permission");
        if (ec == std::errc::no_such_file_or_directory) return make_problem(rel_path, "missing");
        return make_problem(rel_path, "unreadable");
    }
    if (!base::is_path_within(canonical_root, canon)) {
        return make_problem(rel_path, "unsafePath");
    }

    HANDLE h = CreateFileW(
        canon.c_str(),
        GENERIC_READ,
        FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE,
        nullptr,
        OPEN_EXISTING,
        FILE_ATTRIBUTE_NORMAL,
        nullptr);
    if (h == INVALID_HANDLE_VALUE) {
        return win_err_to_problem(GetLastError());
    }

    std::vector<uint8_t> data;
    std::vector<uint8_t> buf(65536);
    uint64_t total = 0;
    while (true) {
        DWORD want = static_cast<DWORD>(std::min<uint64_t>(buf.size(), (limit + 1) - total));
        DWORD got = 0;
        if (!ReadFile(h, buf.data(), want, &got, nullptr)) {
            DWORD err = GetLastError();
            CloseHandle(h);
            return win_err_to_problem(err);
        }
        if (got == 0) {
            break;
        }
        data.insert(data.end(), buf.begin(), buf.begin() + got);
        total += got;
        if (total > limit) {
            CloseHandle(h);
            return make_problem(rel_path, "invalidSize");
        }
    }
    CloseHandle(h);

    if (data.empty() || data.size() > limit) {
        return make_problem(rel_path, "invalidSize");
    }
    return data;
}

std::optional<std::string> parse_optional_present_string(const base::Json& obj, std::string_view key, bool& ok) {
    const base::Json* v = obj.get(key);
    if (!v) {
        return std::nullopt;
    }
    if (!v->is_string()) {
        ok = false; // explicit null or wrong type is malformed
        return std::nullopt;
    }
    return v->as_string();
}

} // namespace

std::variant<Package, Problem> preflight(
    const std::filesystem::path& root,
    std::string_view entry,
    const std::function<bool(std::string_view, std::string_view, std::string_view)>& allowed) {
    if (!is_safe_path(entry)) {
        return make_problem(".", "unsafePath");
    }
    if (!base::ends_with(entry, ".model3.json")) {
        return make_problem(entry, "invalidEntry");
    }
    std::error_code ec;
    auto canonical_root = std::filesystem::canonical(root, ec);
    if (ec) {
        return make_problem(entry, "unreadableRoot");
    }

    auto entry_bytes_res = read_safe_file(canonical_root, entry, 4ULL << 20);
    if (std::holds_alternative<Problem>(entry_bytes_res)) {
        return std::get<Problem>(entry_bytes_res);
    }
    const auto& entry_bytes = std::get<std::vector<uint8_t>>(entry_bytes_res);

    auto approve_file = [&](std::string_view p, std::string_view kind, const std::vector<uint8_t>& data)
        -> std::variant<CheckedFile, Problem> {
        std::string sha = base::sha256_hex(data);
        if (!allowed(p, kind, sha)) {
            return make_problem(p, "unapproved");
        }
        return CheckedFile{std::string(p), std::string(kind), std::move(sha)};
    };

    std::vector<CheckedFile> files;
    {
        auto approved = approve_file(entry, "material", entry_bytes);
        if (std::holds_alternative<Problem>(approved)) {
            return std::get<Problem>(approved);
        }
        files.push_back(std::get<CheckedFile>(std::move(approved)));
    }

    // Parse model3.json with duplicate-key rejection so duplicate motion groups cannot hide unchecked files.
    base::JsonParseOptions parse_opts;
    parse_opts.allow_duplicate_keys = false;
    std::string_view entry_str(reinterpret_cast<const char*>(entry_bytes.data()), entry_bytes.size());
    auto model_opt = base::try_parse_json(entry_str, nullptr, parse_opts);
    if (!model_opt.has_value() || !model_opt->is_object()) {
        return make_problem(entry, "invalidModelJson");
    }
    const base::Json& model = *model_opt;

    const base::Json* ver = model.get("Version");
    if (!ver || !ver->is_integer() || ver->int64_or(-1) != 3) {
        return make_problem(entry, "invalidModelJson");
    }

    const base::Json* refs = model.get("FileReferences");
    if (!refs || !refs->is_object()) {
        return make_problem(entry, "invalidModelJson");
    }

    // Check FileReferences deny_unknown_fields
    static const std::set<std::string_view> kAllowedRefFields = {
        "Moc", "Textures", "Expressions", "Motions", "Physics", "Pose", "UserData", "DisplayInfo"
    };
    for (const auto& [k, _] : refs->as_object()) {
        if (!kAllowedRefFields.contains(k)) {
            return make_problem(entry, "invalidModelJson");
        }
    }

    const base::Json* moc_val = refs->get("Moc");
    const base::Json* tex_val = refs->get("Textures");
    if (!moc_val || !moc_val->is_string() || !tex_val || !tex_val->is_array() || tex_val->empty()) {
        return make_problem(entry, "invalidModelJson");
    }
    std::string moc = moc_val->as_string();
    std::vector<std::string> textures;
    for (const auto& item : tex_val->as_array()) {
        if (!item.is_string()) {
            return make_problem(entry, "invalidModelJson");
        }
        textures.push_back(item.as_string());
    }

    struct Expr { std::string name; std::string file; };
    std::vector<Expr> expressions;
    if (const base::Json* exp_val = refs->get("Expressions")) {
        if (!exp_val->is_array()) {
            return make_problem(entry, "invalidModelJson");
        }
        for (const auto& item : exp_val->as_array()) {
            if (!item.is_object()) return make_problem(entry, "invalidModelJson");
            const base::Json* n = item.get("Name");
            const base::Json* f = item.get("File");
            if (!n || !n->is_string() || !f || !f->is_string()) {
                return make_problem(entry, "invalidModelJson");
            }
            if (base::trim_ascii(n->as_string()).empty()) {
                return make_problem(entry, "invalidModelJson");
            }
            expressions.push_back({n->as_string(), f->as_string()});
        }
    }

    struct MotionItem { std::string file; std::optional<std::string> sound; };
    std::map<std::string, std::vector<MotionItem>> motions;
    if (const base::Json* mot_val = refs->get("Motions")) {
        if (!mot_val->is_object()) {
            return make_problem(entry, "invalidModelJson");
        }
        for (const auto& [grp_name, grp_arr] : mot_val->as_object()) {
            if (!grp_arr.is_array()) {
                return make_problem(entry, "invalidModelJson");
            }
            std::vector<MotionItem> list;
            for (const auto& item : grp_arr.as_array()) {
                if (!item.is_object()) return make_problem(entry, "invalidModelJson");
                const base::Json* f = item.get("File");
                if (!f || !f->is_string()) return make_problem(entry, "invalidModelJson");
                bool ok = true;
                auto snd = parse_optional_present_string(item, "Sound", ok);
                if (!ok) return make_problem(entry, "invalidModelJson");
                list.push_back({f->as_string(), std::move(snd)});
            }
            motions.emplace(grp_name, std::move(list));
        }
    }

    bool fields_ok = true;
    auto physics = parse_optional_present_string(*refs, "Physics", fields_ok);
    auto pose = parse_optional_present_string(*refs, "Pose", fields_ok);
    auto user_data = parse_optional_present_string(*refs, "UserData", fields_ok);
    auto display_info = parse_optional_present_string(*refs, "DisplayInfo", fields_ok);
    if (!fields_ok) {
        return make_problem(entry, "invalidModelJson");
    }

    std::vector<Group> groups;
    if (const base::Json* grp_val = model.get("Groups")) {
        if (!grp_val->is_array()) {
            return make_problem(entry, "invalidModelJson");
        }
        for (const auto& item : grp_val->as_array()) {
            if (!item.is_object()) return make_problem(entry, "invalidModelJson");
            const base::Json* n = item.get("Name");
            const base::Json* t = item.get("Target");
            const base::Json* ids = item.get("Ids");
            if (!n || !n->is_string() || !t || !t->is_string() || !ids || !ids->is_array()) {
                return make_problem(entry, "invalidModelJson");
            }
            Group g{n->as_string(), t->as_string(), {}};
            for (const auto& id_val : ids->as_array()) {
                if (!id_val.is_string()) return make_problem(entry, "invalidModelJson");
                g.ids.push_back(id_val.as_string());
            }
            groups.push_back(std::move(g));
        }
    }

    std::string base_dir;
    if (size_t slash = entry.rfind('/'); slash != std::string_view::npos) {
        base_dir = std::string(entry.substr(0, slash + 1));
    }

    uint64_t remaining = 512ULL << 20;
    auto check_ref = [&](std::string_view name, std::string_view kind, std::string_view suffix,
                         const uint8_t* magic, size_t magic_len) -> std::optional<Problem> {
        if (!is_safe_path(name)) {
            return make_problem(entry, "unsafePath");
        }
        std::string full_rel = base_dir + std::string(name);
        if (!suffix.empty() && !base::ends_with(full_rel, suffix)) {
            return make_problem(full_rel, "invalidExtension");
        }
        uint64_t cap = std::min<uint64_t>(remaining, 128ULL << 20);
        auto bytes_res = read_safe_file(canonical_root, full_rel, cap);
        if (std::holds_alternative<Problem>(bytes_res)) {
            return std::get<Problem>(bytes_res);
        }
        const auto& data = std::get<std::vector<uint8_t>>(bytes_res);
        remaining -= static_cast<uint64_t>(data.size());
        auto approved = approve_file(full_rel, kind, data);
        if (std::holds_alternative<Problem>(approved)) {
            return std::get<Problem>(approved);
        }
        bool magic_ok = (data.size() >= magic_len) &&
                        (magic_len == 0 || std::memcmp(data.data(), magic, magic_len) == 0);
        bool json_ok = true;
        if (kind == "material") {
            std::string_view sv(reinterpret_cast<const char*>(data.data()), data.size());
            auto parsed = base::try_parse_json(sv);
            json_ok = parsed.has_value() && parsed->is_object();
        }
        if (!magic_ok || !json_ok) {
            return make_problem(full_rel, "invalidContent");
        }
        files.push_back(std::get<CheckedFile>(std::move(approved)));
        return std::nullopt;
    };

    static constexpr uint8_t kMocMagic[4] = {'M', 'O', 'C', '3'};
    static constexpr uint8_t kPngMagic[8] = {0x89, 'P', 'N', 'G', '\r', '\n', 0x1A, '\n'};

    if (auto p = check_ref(moc, "model", ".moc3", kMocMagic, 4)) return *p;
    for (const auto& tex : textures) {
        if (auto p = check_ref(tex, "texture", ".png", kPngMagic, 8)) return *p;
    }
    for (const auto& exp : expressions) {
        if (auto p = check_ref(exp.file, "material", ".exp3.json", nullptr, 0)) return *p;
    }
    for (const auto& [_, list] : motions) {
        for (const auto& m : list) {
            if (auto p = check_ref(m.file, "material", ".motion3.json", nullptr, 0)) return *p;
            if (m.sound.has_value()) {
                if (auto p = check_ref(*m.sound, "voice", "", nullptr, 0)) return *p;
            }
        }
    }
    const std::pair<const std::optional<std::string>*, std::string_view> extras[4] = {
        {&physics, ".physics3.json"},
        {&pose, ".pose3.json"},
        {&user_data, ".userdata3.json"},
        {&display_info, ".cdi3.json"},
    };
    for (const auto& [opt, sfx] : extras) {
        if (opt->has_value()) {
            if (auto p = check_ref(**opt, "material", sfx, nullptr, 0)) return *p;
        }
    }

    return Package{std::move(files), std::move(groups)};
}

} // namespace kaiwu::cli::cubism_assets
