#pragma once

#include <chrono>
#include <cstdint>
#include <functional>
#include <map>
#include <memory>
#include <optional>
#include <string>
#include <string_view>
#include <utility>
#include <variant>
#include <vector>

#include "base/json.hpp"
#include "base/ws_client.hpp"

namespace kaiwu::cli::cubism_editor {

enum class Error {
    Denied,
    Disconnected,
    InvalidReply,
    Unsupported,
    TargetChanged,
    InvalidSelection,
    Pending,
    Conflict,
    ReadbackMismatch,
};

const char* error_name(Error err);

struct Event {
    const char* action = "";
    std::optional<Error> error; // nullopt == Ok
    bool recovery_pending = false;
};

struct Parameter {
    double min = 0.0;
    double default_value = 0.0;
    double max = 0.0;
    double value = 0.0;

    bool operator==(const Parameter& other) const = default;
};

struct Target {
    std::string document;
    std::string model;
    std::string path;

    bool operator==(const Target& other) const = default;
};

class Snapshot {
public:
    const std::string& document_uid() const noexcept { return target_.document; }
    const std::string& model_uid() const noexcept { return target_.model; }
    const std::map<std::string, Parameter>& parameters() const noexcept { return parameters_; }

private:
    friend class Editor;
    std::shared_ptr<int> session_;
    Target target_;
    std::map<std::string, Parameter> parameters_;
};

class Editor {
public:
    explicit Editor(uint16_t port);

    const std::vector<Event>& events() const noexcept { return events_; }
    const Snapshot* baseline() const noexcept;
    void disconnect();

    std::optional<Error> connect(bool enabled_and_approved);
    std::variant<Snapshot, Error> inspect();
    std::variant<Snapshot, Error> preview(
        const Snapshot& selected,
        const std::vector<std::pair<std::string, double>>& changes,
        bool approved);
    std::variant<Snapshot, Error> restore(const Snapshot& selected, bool approved);

private:
    struct PendingState {
        Snapshot before;
        std::map<std::string, double> sent;
        std::chrono::steady_clock::time_point settle;
    };

    std::optional<Error> record_unit(const char* action, std::optional<Error> res);
    std::variant<Snapshot, Error> record_snap(const char* action, std::variant<Snapshot, Error> res);

    std::optional<Error> do_register();
    std::variant<base::Json, Error> call_rpc(std::string_view method, const base::Json& data);
    std::optional<Error> check_approval();
    std::variant<Target, Error> resolve_target();
    std::variant<Snapshot, Error> read_snapshot(const Target* expected);
    std::variant<Snapshot, Error> recheck(const Snapshot& selected, bool approved);
    std::variant<Snapshot, Error> begin_preview(
        const Snapshot& selected,
        const std::vector<std::pair<std::string, double>>& changes,
        bool approved);
    std::variant<Snapshot, Error> write_and_verify(
        const Snapshot& selected,
        const std::map<std::string, double>& patch);
    std::variant<Snapshot, Error> finish_restore(const Snapshot& selected, bool approved);

    uint16_t port_ = 0;
    std::optional<base::WsClient> socket_;
    std::shared_ptr<int> session_;
    uint64_t serial_ = 0;
    std::optional<PendingState> pending_;
    std::vector<Event> events_;
};

namespace console {

// Runs the interactive local human-only Cubism preview console.
// Returns empty string on success, or an error message on failure.
std::optional<std::string> run(uint16_t port);

std::optional<std::string> session(
    Editor& editor,
    const std::function<std::optional<std::string>(const std::string& prompt, std::string& err_out)>& ask);

} // namespace console

} // namespace kaiwu::cli::cubism_editor
