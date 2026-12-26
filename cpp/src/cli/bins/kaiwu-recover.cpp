#ifndef NOMINMAX
#define NOMINMAX
#endif
#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#include <windows.h>
#include <shellapi.h>

#include <iostream>
#include <string>
#include <vector>

#include "base/fs_util.hpp"
#include "base/json.hpp"
#include "contracts/v37.hpp"
#include "project/project.hpp"

namespace {

std::vector<std::string> get_utf8_args() {
    int argc = 0;
    LPWSTR* argv = CommandLineToArgvW(GetCommandLineW(), &argc);
    std::vector<std::string> out;
    if (!argv) return out;
    for (int i = 1; i < argc; ++i) {
        out.push_back(kaiwu::base::wide_to_utf8(argv[i]));
    }
    LocalFree(argv);
    return out;
}

} // namespace

int main() {
    SetConsoleOutputCP(CP_UTF8);
    SetConsoleCP(CP_UTF8);

    auto args = get_utf8_args();
    if (args.size() == 1 && (args[0] == "-h" || args[0] == "--help")) {
        std::cout << "Usage: kaiwu-recover index RUN BACKUP_SHA256 PROJECT OUT AS_OF_UTC [--interrupt]\n"
                  << std::flush;
        return 0;
    }

    const bool valid_len = (args.size() == 6) || (args.size() == 7 && args[6] == "--interrupt");
    if (!valid_len || args[0] != "index") {
        std::cerr << "DENIED: kaiwu-recover index RUN BACKUP_SHA256 PROJECT OUT AS_OF_UTC [--interrupt]\n";
        return 1;
    }

    const std::filesystem::path run = kaiwu::base::path_from_utf8(args[1]);
    const std::string& pin = args[2];
    const std::string& project = args[3];
    const std::filesystem::path out = kaiwu::base::path_from_utf8(args[4]);
    const std::string as_of = args[5];
    const bool interrupt = (args.size() == 7);

    auto result = kaiwu::project::recovery::index(
        run,
        pin,
        project,
        out,
        [as_of]() { return kaiwu::contracts::v37::Time{as_of}; },
        interrupt);

    if (result.is_ok()) {
        std::cout << kaiwu::base::dump_json(result.value()) << "\n" << std::flush;
        return 0;
    }

    std::cerr << result.error() << "\n";
    return 1;
}
