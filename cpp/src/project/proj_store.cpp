#include "project/project_internal.hpp"

#include "base/crypto.hpp"
#include "base/fs_util.hpp"
#include "contracts/hash.hpp"

#ifndef NOMINMAX
#define NOMINMAX
#endif
#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#include <windows.h>

#include <cstdio>
#include <filesystem>

namespace kaiwu::project::detail {

namespace {

bool write_and_sync_file(const std::filesystem::path& path, std::string_view data, bool create_new) {
    DWORD disposition = create_new ? CREATE_NEW : CREATE_ALWAYS;
    HANDLE h = CreateFileW(
        path.c_str(),
        GENERIC_WRITE,
        0,
        nullptr,
        disposition,
        FILE_ATTRIBUTE_NORMAL,
        nullptr);
    if (h == INVALID_HANDLE_VALUE) return false;
    const char* ptr = data.data();
    size_t remaining = data.size();
    bool ok = true;
    while (remaining > 0) {
        DWORD chunk = static_cast<DWORD>(remaining > 0x40000000ULL ? 0x40000000ULL : remaining);
        DWORD written = 0;
        if (!WriteFile(h, ptr, chunk, &written, nullptr) || written == 0) {
            ok = false;
            break;
        }
        ptr += written;
        remaining -= written;
    }
    if (ok) {
        if (!FlushFileBuffers(h)) ok = false;
    }
    CloseHandle(h);
    return ok;
}

} // namespace

v37::Result<void> check_plain_path(const std::filesystem::path& path, bool is_directory) {
    DWORD attrs = GetFileAttributesW(path.c_str());
    if (attrs == INVALID_FILE_ATTRIBUTES) {
        return v37::Result<void>::err("STORE_IO");
    }
    if ((attrs & FILE_ATTRIBUTE_REPARSE_POINT) != 0) {
        return v37::Result<void>::err("DENIED");
    }
    bool actual_dir = (attrs & FILE_ATTRIBUTE_DIRECTORY) != 0;
    if (is_directory == actual_dir) {
        return v37::Result<void>::ok();
    }
    return v37::Result<void>::err("DENIED");
}

v37::Result<std::filesystem::path> Transaction::incident_dir() const {
    std::filesystem::path dir = dir_ / "incidents";
    std::error_code ec;
    bool exists = std::filesystem::exists(dir, ec);
    if (ec) return v37::Result<std::filesystem::path>::err("STORE_IO");
    if (!exists) {
        std::filesystem::create_directory(dir, ec);
        if (ec) return v37::Result<std::filesystem::path>::err("STORE_IO");
    }
    if (auto c = check_plain_path(dir, true); !c.is_ok()) {
        return v37::Result<std::filesystem::path>::err(c.error());
    }
    return v37::Result<std::filesystem::path>::ok(std::move(dir));
}

v37::Result<void> Transaction::create(const std::filesystem::path& root, const State& state) {
    std::error_code ec;
    std::filesystem::create_directories(root, ec);
    if (ec) return v37::Result<void>::err("STORE_IO");
    if (auto c = check_plain_path(root, true); !c.is_ok()) return c;

    std::filesystem::path dir = root / kaiwu::contracts::sha256_hex(state.project.identity.project_id.value);
    bool exists = std::filesystem::exists(dir, ec);
    if (ec) return v37::Result<void>::err("STORE_IO");
    if (exists) return v37::Result<void>::err("PROJECT_EXISTS");

    std::filesystem::path tmp = root / ("tmp-create-" + kaiwu::base::uuid_v4());
    std::filesystem::create_directory(tmp, ec);
    if (ec) return v37::Result<void>::err("STORE_IO");

    auto cleanup = [&]() {
        std::error_code rm_ec;
        std::filesystem::remove_all(tmp, rm_ec);
    };

    if (state.graphic.has_value()) {
        auto anch = state.graphic->anchor(state);
        if (!anch.is_ok()) {
            cleanup();
            return v37::Result<void>::err(anch.error());
        }
        if (!write_and_sync_file(tmp / "graphic-v1", anch.value().value, true)) {
            cleanup();
            return v37::Result<void>::err("STORE_IO");
        }
    }
    if (!write_and_sync_file(tmp / "writer.lock", "", true)) {
        cleanup();
        return v37::Result<void>::err("STORE_IO");
    }
    {
        auto lock_opt = kaiwu::base::FileLock::acquire(
            tmp / "writer.lock", kaiwu::base::FileLock::Mode::Exclusive, -1);
        if (!lock_opt.has_value()) {
            cleanup();
            return v37::Result<void>::err("STORE_IO");
        }
        Transaction tx(tmp, std::move(*lock_opt));
        if (auto pub = tx.publish(state); !pub.is_ok()) {
            tx.lock_.release();
            cleanup();
            return pub;
        }
        // Release writer.lock handle before renaming tmp -> dir on Windows.
    }

    if (!MoveFileExW(tmp.c_str(), dir.c_str(), 0)) {
        cleanup();
        return v37::Result<void>::err("STORE_IO");
    }
    return v37::Result<void>::ok();
}

v37::Result<std::unique_ptr<Transaction>> Transaction::begin(
    const std::filesystem::path& root,
    std::string_view project) {
    if (!check_plain_path(root, true).is_ok()) {
        return v37::Result<std::unique_ptr<Transaction>>::err("DENIED");
    }
    std::filesystem::path dir = root / kaiwu::contracts::sha256_hex(project);
    if (!check_plain_path(dir, true).is_ok()) {
        return v37::Result<std::unique_ptr<Transaction>>::err("DENIED");
    }
    std::filesystem::path lock_path = dir / "writer.lock";
    if (auto c = check_plain_path(lock_path, false); !c.is_ok()) {
        return v37::Result<std::unique_ptr<Transaction>>::err(c.error());
    }
    auto lock_opt = kaiwu::base::FileLock::acquire(
        lock_path, kaiwu::base::FileLock::Mode::Exclusive, -1);
    if (!lock_opt.has_value()) {
        return v37::Result<std::unique_ptr<Transaction>>::err("STORE_IO");
    }
    return v37::Result<std::unique_ptr<Transaction>>::ok(
        std::unique_ptr<Transaction>(new Transaction(std::move(dir), std::move(*lock_opt))));
}

v37::Result<State> Transaction::read(std::string_view project) const {
    std::filesystem::path path = dir_ / "state";
    if (auto c = check_plain_path(path, false); !c.is_ok()) {
        return v37::Result<State>::err(c.error());
    }
    auto raw_opt = kaiwu::base::read_file_text(path);
    if (!raw_opt.has_value()) {
        return v37::Result<State>::err("STORE_IO");
    }
    const std::string& raw = *raw_opt;
    size_t nl = raw.find('\n');
    if (nl == std::string::npos) {
        return v37::Result<State>::err("CORRUPT_INDEX");
    }
    std::string_view sum(raw.data(), nl);
    if (!sum.empty() && sum.back() == '\r') {
        sum.remove_suffix(1);
    }
    std::string_view data(raw.data() + nl + 1, raw.size() - nl - 1);
    if (kaiwu::contracts::sha256_hex(data) != sum) {
        return v37::Result<State>::err("CORRUPT_INDEX");
    }

    kaiwu::base::Json val;
    try {
        val = kaiwu::contracts::parse_canonical_json(data);
    } catch (...) {
        return v37::Result<State>::err("CORRUPT_INDEX");
    }
    auto state_r = state_from_json(val);
    if (!state_r.is_ok()) {
        return v37::Result<State>::err("CORRUPT_INDEX");
    }
    State state = std::move(state_r.value());

    std::filesystem::path anchor_path = dir_ / "graphic-v1";
    std::error_code ec;
    bool anchor_exists = std::filesystem::exists(anchor_path, ec);
    if (ec) return v37::Result<State>::err("STORE_IO");
    if (state.graphic.has_value() && anchor_exists) {
        if (auto c = check_plain_path(anchor_path, false); !c.is_ok()) {
            return v37::Result<State>::err(c.error());
        }
        auto anch_bytes = kaiwu::base::read_file_text(anchor_path);
        if (!anch_bytes.has_value()) return v37::Result<State>::err("STORE_IO");
        auto expected = state.graphic->anchor(state);
        if (!expected.is_ok() || *anch_bytes != expected.value().value) {
            return v37::Result<State>::err("CORRUPT_INDEX");
        }
    } else if (!state.graphic.has_value() && !anchor_exists) {
        // Legacy project without graphic section.
    } else {
        return v37::Result<State>::err("CORRUPT_INDEX");
    }

    if (state.project.identity.project_id.value != project ||
        state.policy.project_id.value != project ||
        state.eu.project_id != project) {
        return v37::Result<State>::err("CORRUPT_INDEX");
    }
    return v37::Result<State>::ok(std::move(state));
}

v37::Result<void> Transaction::publish(const State& state) const {
    std::string data = kaiwu::base::dump_json(to_json(state));
    std::string content;
    content.reserve(65 + data.size());
    content.append(kaiwu::contracts::sha256_hex(data));
    content.push_back('\n');
    content.append(data);

    std::filesystem::path tmp = dir_ / ("pending-" + kaiwu::base::uuid_v4());
    if (!write_and_sync_file(tmp, content, true)) {
        return v37::Result<void>::err("STORE_IO");
    }
    std::filesystem::path dst = dir_ / "state";
    if (!MoveFileExW(tmp.c_str(), dst.c_str(), MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH)) {
        std::error_code ec;
        std::filesystem::remove(tmp, ec);
        return v37::Result<void>::err("STORE_IO");
    }
    return v37::Result<void>::ok();
}

v37::Result<size_t> Transaction::orphans() const {
    std::error_code ec;
    size_t count = 0;
    for (const auto& entry : std::filesystem::directory_iterator(dir_, ec)) {
        if (ec) return v37::Result<size_t>::err("STORE_IO");
        std::string name = kaiwu::base::path_to_utf8(entry.path().filename());
        if (kaiwu::base::starts_with(name, "pending-")) {
            ++count;
        }
    }
    if (ec) return v37::Result<size_t>::err("STORE_IO");
    return v37::Result<size_t>::ok(count);
}

} // namespace kaiwu::project::detail
