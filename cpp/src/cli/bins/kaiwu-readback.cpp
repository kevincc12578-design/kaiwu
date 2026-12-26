#ifndef NOMINMAX
#define NOMINMAX
#endif
#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#include <windows.h>
#include <shellapi.h>

#include <algorithm>
#include <array>
#include <cctype>
#include <cstdint>
#include <cstdio>
#include <cstring>
#include <fcntl.h>
#include <filesystem>
#include <io.h>
#include <iostream>
#include <set>
#include <string>
#include <string_view>
#include <variant>
#include <vector>

#include "base/crypto.hpp"
#include "base/fs_util.hpp"
#include "base/json.hpp"
#include "verifier/chromium.hpp"
#include "verifier/error.hpp"

namespace {

using namespace kaiwu;

constexpr uint64_t kMaxBytes = 32ULL * 1024ULL * 1024ULL;
constexpr size_t kMaxInputBytes = 4096;

struct Expected {
    std::string file;
    std::string mime;
    uint32_t width = 0;
    uint32_t height = 0;
    std::string output_hash;
};

std::vector<std::string> get_utf8_args() {
    int argc = 0;
    LPWSTR* argv = CommandLineToArgvW(GetCommandLineW(), &argc);
    std::vector<std::string> out;
    if (!argv) return out;
    for (int i = 1; i < argc; ++i) {
        out.push_back(base::wide_to_utf8(argv[i]));
    }
    LocalFree(argv);
    return out;
}

bool has_control_char(std::string_view s) {
    for (size_t i = 0; i < s.size(); ++i) {
        unsigned char c = static_cast<unsigned char>(s[i]);
        if (c < 0x20 || c == 0x7F) return true;
        if (c == 0xC2 && i + 1 < s.size()) {
            unsigned char c2 = static_cast<unsigned char>(s[i + 1]);
            if (c2 >= 0x80 && c2 <= 0x9F) return true;
        }
    }
    return false;
}

bool is_valid_utf8(const std::vector<uint8_t>& bytes) {
    size_t i = 0;
    while (i < bytes.size()) {
        uint8_t c = bytes[i];
        if (c < 0x80) {
            i += 1;
        } else if ((c & 0xE0) == 0xC0) {
            if (i + 1 >= bytes.size()) return false;
            uint8_t c1 = bytes[i + 1];
            if ((c1 & 0xC0) != 0x80) return false;
            uint32_t cp = ((c & 0x1Fu) << 6) | (c1 & 0x3Fu);
            if (cp < 0x80) return false;
            i += 2;
        } else if ((c & 0xF0) == 0xE0) {
            if (i + 2 >= bytes.size()) return false;
            uint8_t c1 = bytes[i + 1], c2 = bytes[i + 2];
            if ((c1 & 0xC0) != 0x80 || (c2 & 0xC0) != 0x80) return false;
            uint32_t cp = ((c & 0x0Fu) << 12) | ((c1 & 0x3Fu) << 6) | (c2 & 0x3Fu);
            if (cp < 0x800 || (cp >= 0xD800 && cp <= 0xDFFF)) return false;
            i += 3;
        } else if ((c & 0xF8) == 0xF0) {
            if (i + 3 >= bytes.size()) return false;
            uint8_t c1 = bytes[i + 1], c2 = bytes[i + 2], c3 = bytes[i + 3];
            if ((c1 & 0xC0) != 0x80 || (c2 & 0xC0) != 0x80 || (c3 & 0xC0) != 0x80) return false;
            uint32_t cp = ((c & 0x07u) << 18) | ((c1 & 0x3Fu) << 12) | ((c2 & 0x3Fu) << 6) | (c3 & 0x3Fu);
            if (cp < 0x10000 || cp > 0x10FFFF) return false;
            i += 4;
        } else {
            return false;
        }
    }
    return true;
}

std::variant<std::vector<uint8_t>, const char*> read_export(
    const std::filesystem::path& root,
    std::string_view name) {
    if (!root.is_absolute() ||
        name.empty() ||
        name.front() == '.' ||
        name.back() == ' ' ||
        name.back() == '.' ||
        name.find_first_of("/\\:") != std::string_view::npos ||
        has_control_char(name)) {
        return "DENIED";
    }

    std::filesystem::path path = root / base::path_from_utf8(name);
    for (int idx = 0; idx < 2; ++idx) {
        const auto& item = (idx == 0) ? root : path;
        DWORD attrs = GetFileAttributesW(item.c_str());
        if (attrs == INVALID_FILE_ATTRIBUTES) {
            return "NEED_EVIDENCE";
        }
        if ((attrs & FILE_ATTRIBUTE_REPARSE_POINT) != 0) {
            return "DENIED";
        }
        bool is_dir = (attrs & FILE_ATTRIBUTE_DIRECTORY) != 0;
        if ((idx == 0 && !is_dir) || (idx == 1 && is_dir)) {
            return "DENIED";
        }
    }

    HANDLE h = CreateFileW(
        path.c_str(),
        GENERIC_READ,
        FILE_SHARE_READ,
        nullptr,
        OPEN_EXISTING,
        FILE_FLAG_OPEN_REPARSE_POINT,
        nullptr);
    if (h == INVALID_HANDLE_VALUE) {
        return "NEED_EVIDENCE";
    }

    struct HandleGuard {
        HANDLE handle;
        ~HandleGuard() { CloseHandle(handle); }
    } guard{h};

    BY_HANDLE_FILE_INFORMATION info{};
    if (!GetFileInformationByHandle(h, &info)) {
        return "NEED_EVIDENCE";
    }
    if ((info.dwFileAttributes & (FILE_ATTRIBUTE_DIRECTORY | FILE_ATTRIBUTE_REPARSE_POINT)) != 0) {
        return "DENIED";
    }
    uint64_t file_len = (static_cast<uint64_t>(info.nFileSizeHigh) << 32) |
                        static_cast<uint64_t>(info.nFileSizeLow);
    if (file_len > kMaxBytes) {
        return "DENIED";
    }

    std::vector<uint8_t> bytes;
    bytes.reserve(static_cast<size_t>(file_len));
    std::array<uint8_t, 65536> buf{};
    uint64_t total = 0;
    while (true) {
        DWORD want = static_cast<DWORD>(std::min<uint64_t>(buf.size(), (kMaxBytes + 1) - total));
        DWORD got = 0;
        if (!ReadFile(h, buf.data(), want, &got, nullptr)) {
            return "NEED_EVIDENCE";
        }
        if (got == 0) break;
        bytes.insert(bytes.end(), buf.begin(), buf.begin() + got);
        total += got;
        if (total > kMaxBytes) {
            return "RECHECK_REQUIRED";
        }
    }
    if (static_cast<uint64_t>(bytes.size()) != file_len) {
        return "RECHECK_REQUIRED";
    }
    return bytes;
}

std::variant<Expected, const char*> parse_expected(std::string_view raw) {
    auto parsed = base::try_parse_json(raw);
    if (!parsed.has_value() || !parsed->is_object()) {
        return "INVALID_WIRE";
    }
    static const std::set<std::string_view> kAllowed = {
        "file", "mime", "width", "height", "outputHash"
    };
    const auto& obj = parsed->as_object();
    if (obj.size() != kAllowed.size()) {
        return "INVALID_WIRE";
    }
    for (const auto& [k, _] : obj) {
        if (!kAllowed.contains(k)) return "INVALID_WIRE";
    }
    const base::Json* f = parsed->get("file");
    const base::Json* m = parsed->get("mime");
    const base::Json* w = parsed->get("width");
    const base::Json* h = parsed->get("height");
    const base::Json* oh = parsed->get("outputHash");
    if (!f || !f->is_string() || !m || !m->is_string() ||
        !w || !w->is_integer() || !h || !h->is_integer() ||
        !oh || !oh->is_string()) {
        return "INVALID_WIRE";
    }
    int64_t wi = w->int64_or(-1);
    int64_t hi = h->int64_or(-1);
    if (wi <= 0 || hi <= 0 || wi > 16384 || hi > 16384 ||
        static_cast<uint64_t>(wi) * static_cast<uint64_t>(hi) > 40'000'000ULL) {
        return "INVALID_WIRE";
    }
    const std::string& hash_str = oh->as_string();
    if (hash_str.size() != 64) return "INVALID_WIRE";
    for (char c : hash_str) {
        if (!((c >= '0' && c <= '9') || (c >= 'a' && c <= 'f'))) {
            return "INVALID_WIRE";
        }
    }
    return Expected{
        f->as_string(),
        m->as_string(),
        static_cast<uint32_t>(wi),
        static_cast<uint32_t>(hi),
        hash_str,
    };
}

std::variant<base::Json, const char*> run_check() {
    auto args = get_utf8_args();
    if (args.size() != 1) {
        return "INVALID_WIRE";
    }
    std::filesystem::path root = base::path_from_utf8(args[0]);

    _setmode(_fileno(stdin), _O_BINARY);
    std::string input;
    std::array<char, 1024> chunk{};
    while (input.size() <= kMaxInputBytes) {
        size_t want = std::min<size_t>(chunk.size(), (kMaxInputBytes + 1) - input.size());
        size_t got = std::fread(chunk.data(), 1, want, stdin);
        if (got == 0) {
            if (std::ferror(stdin)) return "INVALID_WIRE";
            break;
        }
        input.append(chunk.data(), got);
    }
    if (input.size() > kMaxInputBytes) {
        return "INVALID_WIRE";
    }

    auto exp_res = parse_expected(input);
    if (std::holds_alternative<const char*>(exp_res)) {
        return std::get<const char*>(exp_res);
    }
    const Expected& e = std::get<Expected>(exp_res);

    auto bytes_res = read_export(root, e.file);
    if (std::holds_alternative<const char*>(bytes_res)) {
        return std::get<const char*>(bytes_res);
    }
    const auto& bytes = std::get<std::vector<uint8_t>>(bytes_res);

    std::string hash = base::sha256_hex(bytes);
    if (hash != e.output_hash) {
        return "RECHECK_REQUIRED";
    }

    auto dot = e.file.rfind('.');
    if (dot == std::string::npos) {
        return "INVALID_WIRE";
    }
    std::string ext = base::to_lower_ascii(std::string_view(e.file).substr(dot + 1));

    bool valid = false;
    if (ext == "png" && e.mime == "image/png") {
        static constexpr uint8_t kPngHead[8] = {0x89, 'P', 'N', 'G', '\r', '\n', 0x1A, '\n'};
        static constexpr uint8_t kPngTail[12] = {0, 0, 0, 0, 'I', 'E', 'N', 'D', 0xAE, 0x42, 0x60, 0x82};
        valid = bytes.size() >= 20 &&
                std::memcmp(bytes.data(), kPngHead, 8) == 0 &&
                std::memcmp(bytes.data() + bytes.size() - 12, kPngTail, 12) == 0;
    } else if ((ext == "jpg" || ext == "jpeg") && e.mime == "image/jpeg") {
        valid = bytes.size() >= 5 &&
                bytes[0] == 0xFF && bytes[1] == 0xD8 && bytes[2] == 0xFF &&
                bytes[bytes.size() - 2] == 0xFF && bytes[bytes.size() - 1] == 0xD9;
    } else if (ext == "svg" && e.mime == "image/svg+xml") {
        valid = is_valid_utf8(bytes);
    } else {
        return "INVALID_WIRE";
    }
    if (!valid) {
        return "INVALID_IMAGE";
    }

    base::Json result;
    try {
        result = verifier::decode_graphic(bytes, e.mime, e.width, e.height);
    } catch (const verifier::VerifierError& err) {
        if (err.kind() == verifier::VerifierError::Kind::Artifact) {
            return "DENIED";
        }
        return "CAPABILITY_GAP";
    } catch (...) {
        return "CAPABILITY_GAP";
    }

    result["outputHash"] = std::move(hash);
    result["bytes"] = static_cast<uint64_t>(bytes.size());
    result["mime"] = e.mime;
    return result;
}

} // namespace

int main() {
    SetConsoleOutputCP(CP_UTF8);
    SetConsoleCP(CP_UTF8);

    auto res = run_check();
    base::Json output = std::holds_alternative<base::Json>(res)
        ? std::move(std::get<base::Json>(res))
        : base::Json::object({{"code", std::string(std::get<const char*>(res))}});

    std::cout << base::dump_json(output) << "\n" << std::flush;
    if (output.is_object()) {
        if (const base::Json* code = output.get("code"); code && code->is_string() && code->as_string() == "OK") {
            return 0;
        }
    }
    return 1;
}
