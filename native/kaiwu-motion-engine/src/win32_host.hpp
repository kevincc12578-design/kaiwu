#pragma once

#include "kaiwu_motion.h"
#include "win32_pet_host.hpp"
#include <stdexcept>
#include <string>

namespace host {
struct Error : std::runtime_error {
    KmResult code;
    Error(KmResult result, const std::string& detail)
        : std::runtime_error(detail), code(result) {}
};

inline void Check(KmResult result, const std::string& detail) {
    if (result != KM_OK) throw Error(result, detail.empty() ? "engine operation failed" : detail);
}

std::wstring Wide(const std::string& utf8);
std::string Utf8(const std::wstring& wide);

void RunPreviewWindow(const std::string& projectPath, uint32_t width, uint32_t height, bool forceWarp);
void RunDesktopWallpaper(const std::string& projectPath, int monitorIndex, bool dryRun);
void RestoreDesktopWallpaper();
} // namespace host
