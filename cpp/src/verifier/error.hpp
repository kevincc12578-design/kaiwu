#pragma once

#include <filesystem>
#include <stdexcept>
#include <string>
#include <utility>

namespace kaiwu::verifier {

class VerifierError : public std::runtime_error {
public:
    enum class Kind {
        PathIo,
        Io,
        Json,
        Contract,
        WebSocket,
        Input,
        Audit,
        Artifact,
        Browser,
        Cdp,
        Probe,
        Timeout,
    };

    VerifierError(Kind kind, std::string message, std::filesystem::path path = {})
        : std::runtime_error(format_message(kind, message, path)),
          kind_(kind),
          detail_(std::move(message)),
          path_(std::move(path)) {}

    Kind kind() const noexcept { return kind_; }
    const std::string& detail() const noexcept { return detail_; }
    const std::filesystem::path& path() const noexcept { return path_; }

    static VerifierError path_io(const std::filesystem::path& path, std::string msg) {
        return VerifierError(Kind::PathIo, std::move(msg), path);
    }
    static VerifierError io(std::string msg) { return VerifierError(Kind::Io, std::move(msg)); }
    static VerifierError json(std::string msg) { return VerifierError(Kind::Json, std::move(msg)); }
    static VerifierError contract(std::string msg) { return VerifierError(Kind::Contract, std::move(msg)); }
    static VerifierError websocket(std::string msg) { return VerifierError(Kind::WebSocket, std::move(msg)); }
    static VerifierError input(std::string msg) { return VerifierError(Kind::Input, std::move(msg)); }
    static VerifierError audit(std::string msg) { return VerifierError(Kind::Audit, std::move(msg)); }
    static VerifierError artifact(std::string msg) { return VerifierError(Kind::Artifact, std::move(msg)); }
    static VerifierError browser(std::string msg) { return VerifierError(Kind::Browser, std::move(msg)); }
    static VerifierError cdp(std::string msg) { return VerifierError(Kind::Cdp, std::move(msg)); }
    static VerifierError probe(std::string msg) { return VerifierError(Kind::Probe, std::move(msg)); }
    static VerifierError timeout(std::string phase) { return VerifierError(Kind::Timeout, std::move(phase)); }

private:
    static std::string format_message(Kind kind, const std::string& msg, const std::filesystem::path& path) {
        switch (kind) {
            case Kind::PathIo: {
                std::string p;
                auto u8 = path.u8string();
                p.assign(reinterpret_cast<const char*>(u8.data()), u8.size());
                return p + ": " + msg;
            }
            case Kind::Io:
            case Kind::Json:
            case Kind::Contract:
            case Kind::WebSocket:
                return msg;
            case Kind::Input:
                return "Invalid verifier input: " + msg;
            case Kind::Audit:
                return "Static audit: " + msg;
            case Kind::Artifact:
                return "Artifact: " + msg;
            case Kind::Browser:
                return "Chromium: " + msg;
            case Kind::Cdp:
                return "CDP: " + msg;
            case Kind::Probe:
                return "Probe: " + msg;
            case Kind::Timeout:
                return "Verifier deadline exceeded during " + msg;
        }
        return msg;
    }

    Kind kind_;
    std::string detail_;
    std::filesystem::path path_;
};

} // namespace kaiwu::verifier
