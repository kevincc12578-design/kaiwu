#include "cli/cubism_editor.hpp"

#include <cmath>
#include <cstdio>
#include <io.h>
#include <iostream>
#include <sstream>
#include <thread>

#include "base/fs_util.hpp"

namespace kaiwu::cli::cubism_editor {

namespace {

constexpr int kWaitMs = 4000;
constexpr auto kSettleDuration = std::chrono::milliseconds(600);

std::optional<std::string> validate_id(const base::Json* v) {
    if (!v || !v->is_string()) {
        return std::nullopt;
    }
    const std::string& s = v->as_string();
    if (base::trim_ascii(s).empty()) {
        return std::nullopt;
    }
    size_t chars = 0;
    for (size_t i = 0; i < s.size(); ++i) {
        unsigned char c = static_cast<unsigned char>(s[i]);
        if (c < 0x20 || c == 0x7F) return std::nullopt;
        if (c == '/' || c == '\\' || c == ':') return std::nullopt;
        if (c == 0xC2 && i + 1 < s.size()) {
            unsigned char c2 = static_cast<unsigned char>(s[i + 1]);
            if (c2 >= 0x80 && c2 <= 0x9F) return std::nullopt;
        }
        if ((c & 0xC0) != 0x80) {
            ++chars;
        }
    }
    if (chars > 128) {
        return std::nullopt;
    }
    return s;
}

std::optional<double> validate_number(const base::Json* v) {
    if (!v || !v->is_number()) {
        return std::nullopt;
    }
    double d = v->as_double();
    if (!std::isfinite(d)) {
        return std::nullopt;
    }
    return d;
}

} // namespace

const char* error_name(Error err) {
    switch (err) {
        case Error::Denied: return "Denied";
        case Error::Disconnected: return "Disconnected";
        case Error::InvalidReply: return "InvalidReply";
        case Error::Unsupported: return "Unsupported";
        case Error::TargetChanged: return "TargetChanged";
        case Error::InvalidSelection: return "InvalidSelection";
        case Error::Pending: return "Pending";
        case Error::Conflict: return "Conflict";
        case Error::ReadbackMismatch: return "ReadbackMismatch";
    }
    return "Unknown";
}

Editor::Editor(uint16_t port) : port_(port), session_(std::make_shared<int>(1)) {}

const Snapshot* Editor::baseline() const noexcept {
    return pending_.has_value() ? &pending_->before : nullptr;
}

void Editor::disconnect() {
    if (socket_.has_value()) {
        socket_->close();
        socket_.reset();
    }
    session_ = std::make_shared<int>(1);
}

std::optional<Error> Editor::record_unit(const char* action, std::optional<Error> res) {
    events_.push_back(Event{action, res, pending_.has_value()});
    return res;
}

std::variant<Snapshot, Error> Editor::record_snap(const char* action, std::variant<Snapshot, Error> res) {
    std::optional<Error> err;
    if (std::holds_alternative<Error>(res)) {
        err = std::get<Error>(res);
    }
    events_.push_back(Event{action, err, pending_.has_value()});
    return res;
}

std::optional<Error> Editor::connect(bool enabled_and_approved) {
    disconnect();
    std::optional<Error> result;
    if (enabled_and_approved) {
        result = do_register();
    } else {
        result = Error::Denied;
    }
    if (result.has_value()) {
        disconnect();
    }
    return record_unit("register", result);
}

std::optional<Error> Editor::do_register() {
    base::WsClient client;
    base::WsConnectOptions opts;
    opts.connect_timeout_ms = kWaitMs;
    opts.read_timeout_ms = kWaitMs;
    opts.write_timeout_ms = kWaitMs;
    opts.max_message_bytes = 4 * 1024 * 1024;
    std::string url = "ws://127.0.0.1:" + std::to_string(port_) + "/";
    if (!client.connect(url, opts)) {
        return Error::Disconnected;
    }
    socket_ = std::move(client);
    auto data = call_rpc("RegisterPlugin", base::Json::object({{"Name", "Kaiwu 3.7"}}));
    if (std::holds_alternative<Error>(data)) {
        return std::get<Error>(data);
    }
    const base::Json& obj = std::get<base::Json>(data);
    const base::Json* tok = obj.get("Token");
    if (!tok || !tok->is_string() || tok->as_string().empty()) {
        return Error::InvalidReply;
    }
    return std::nullopt;
}

std::variant<base::Json, Error> Editor::call_rpc(std::string_view method, const base::Json& data) {
    if (!socket_.has_value()) {
        return Error::Disconnected;
    }
    base::WsClient sock = std::move(*socket_);
    socket_.reset();

    serial_ += 1;
    std::string request_id = std::to_string(serial_);
    base::Json request = base::Json::object({
        {"RequestId", request_id},
        {"Type", "Request"},
        {"Method", std::string(method)},
        {"Data", data},
    });
    if (!sock.send_text(base::dump_json(request))) {
        return Error::Disconnected;
    }

    auto deadline = std::chrono::steady_clock::now() + std::chrono::milliseconds(kWaitMs);
    while (true) {
        auto now = std::chrono::steady_clock::now();
        if (now >= deadline) {
            return Error::Disconnected;
        }
        int rem_ms = static_cast<int>(
            std::chrono::duration_cast<std::chrono::milliseconds>(deadline - now).count());
        if (rem_ms <= 0) rem_ms = 1;

        base::WsMessage msg;
        if (!sock.receive(msg, rem_ms)) {
            return Error::Disconnected;
        }
        if (msg.opcode == base::WsOpcode::Ping || msg.opcode == base::WsOpcode::Pong) {
            continue;
        }
        if (msg.opcode != base::WsOpcode::Text) {
            return Error::Disconnected;
        }
        auto reply_opt = base::try_parse_json(msg.payload);
        if (!reply_opt.has_value() || !reply_opt->is_object()) {
            return Error::InvalidReply;
        }
        base::Json& reply = *reply_opt;
        const base::Json* rid = reply.get("RequestId");
        const base::Json* rmethod = reply.get("Method");
        const base::Json* rdata = reply.get("Data");
        const base::Json* rtype = reply.get("Type");
        if (!rid || !rid->is_string() || rid->as_string() != request_id ||
            !rmethod || !rmethod->is_string() || rmethod->as_string() != method ||
            !rdata || !rtype || !rtype->is_string()) {
            return Error::InvalidReply;
        }
        if (rtype->as_string() == "Response") {
            socket_ = std::move(sock);
            return *rdata;
        }
        if (rtype->as_string() == "Error") {
            socket_ = std::move(sock);
            const base::Json* et = rdata->is_object() ? rdata->get("ErrorType") : nullptr;
            std::string_view et_str = (et && et->is_string()) ? std::string_view(et->as_string()) : "";
            if (et_str == "PluginNotRegistered") return Error::Denied;
            if (et_str == "InvalidModel" || et_str == "InvalidDocument") return Error::TargetChanged;
            return Error::Unsupported;
        }
        return Error::InvalidReply;
    }
}

std::optional<Error> Editor::check_approval() {
    auto res = call_rpc("GetIsApproval", base::Json::object());
    if (std::holds_alternative<Error>(res)) return std::get<Error>(res);
    const base::Json* r = std::get<base::Json>(res).get("Result");
    if (!r || !r->is_bool()) return Error::InvalidReply;
    return r->as_bool() ? std::nullopt : std::optional<Error>(Error::Denied);
}

std::variant<Target, Error> Editor::resolve_target() {
    if (auto err = check_approval()) return *err;
    auto mode = call_rpc("GetCurrentEditMode", base::Json::object());
    if (std::holds_alternative<Error>(mode)) return std::get<Error>(mode);
    const base::Json* em = std::get<base::Json>(mode).get("EditMode");
    if (!em || !em->is_string() || em->as_string() != "Modeling") {
        return Error::Unsupported;
    }
    auto docs_res = call_rpc("GetDocuments", base::Json::object());
    if (std::holds_alternative<Error>(docs_res)) return std::get<Error>(docs_res);
    auto curr_res = call_rpc("GetCurrentModelUID", base::Json::object());
    if (std::holds_alternative<Error>(curr_res)) return std::get<Error>(curr_res);

    auto model_id = validate_id(std::get<base::Json>(curr_res).get("ModelUID"));
    if (!model_id.has_value()) return Error::InvalidReply;

    const base::Json* modeling_docs = std::get<base::Json>(docs_res).get("ModelingDocuments");
    if (!modeling_docs || !modeling_docs->is_array()) return Error::InvalidReply;

    std::optional<Target> found;
    for (const auto& doc : modeling_docs->as_array()) {
        const base::Json* views = doc.get("Views");
        if (!views || !views->is_array()) return Error::InvalidReply;
        for (const auto& view : views->as_array()) {
            auto vmodel = validate_id(view.get("ModelUID"));
            if (!vmodel.has_value()) return Error::InvalidReply;
            if (*vmodel == *model_id) {
                const base::Json* doc_path = doc.get("DocumentFilePath");
                if (!doc_path || !doc_path->is_string()) return Error::InvalidReply;
                if (found.has_value() || base::trim_ascii(doc_path->as_string()).empty()) {
                    return Error::TargetChanged;
                }
                auto doc_uid = validate_id(doc.get("DocumentUID"));
                if (!doc_uid.has_value()) return Error::InvalidReply;
                found = Target{*doc_uid, *model_id, doc_path->as_string()};
            }
        }
    }
    if (!found.has_value()) return Error::TargetChanged;
    return *found;
}

std::variant<Snapshot, Error> Editor::inspect() {
    return record_snap("inspect", read_snapshot(nullptr));
}

std::variant<Snapshot, Error> Editor::read_snapshot(const Target* expected) {
    auto t_res = resolve_target();
    if (std::holds_alternative<Error>(t_res)) return std::get<Error>(t_res);
    Target target = std::get<Target>(std::move(t_res));
    if (expected && *expected != target) {
        return Error::TargetChanged;
    }

    auto meta_res = call_rpc("GetParameters", base::Json::object({
        {"ModelUID", target.model},
        {"DocumentUID", target.document},
    }));
    if (std::holds_alternative<Error>(meta_res)) return std::get<Error>(meta_res);

    auto data_res = call_rpc("GetParameterValues", base::Json::object({
        {"ModelUID", target.model},
    }));
    if (std::holds_alternative<Error>(data_res)) return std::get<Error>(data_res);

    const base::Json* val_arr = std::get<base::Json>(data_res).get("Parameters");
    const base::Json* meta_arr = std::get<base::Json>(meta_res).get("Parameters");
    if (!val_arr || !val_arr->is_array() || !meta_arr || !meta_arr->is_array()) {
        return Error::InvalidReply;
    }

    std::map<std::string, double> values;
    for (const auto& item : val_arr->as_array()) {
        auto pid = validate_id(item.get("Id"));
        auto pval = validate_number(item.get("Value"));
        if (!pid.has_value() || !pval.has_value()) return Error::InvalidReply;
        if (!values.emplace(*pid, *pval).second) return Error::InvalidReply;
    }

    std::map<std::string, Parameter> params;
    for (const auto& item : meta_arr->as_array()) {
        auto pid = validate_id(item.get("Id"));
        auto pmin = validate_number(item.get("Min"));
        auto pdef = validate_number(item.get("Default"));
        auto pmax = validate_number(item.get("Max"));
        if (!pid.has_value() || !pmin.has_value() || !pdef.has_value() || !pmax.has_value()) {
            return Error::InvalidReply;
        }
        auto it = values.find(*pid);
        if (it == values.end()) return Error::InvalidReply;
        Parameter p{*pmin, *pdef, *pmax, it->second};
        values.erase(it);
        if (p.default_value < p.min || p.default_value > p.max || p.value < p.min || p.value > p.max) {
            return Error::InvalidReply;
        }
        params.emplace(*pid, p);
    }
    if (params.empty() || !values.empty()) {
        return Error::InvalidReply;
    }

    auto t2_res = resolve_target();
    if (std::holds_alternative<Error>(t2_res)) return std::get<Error>(t2_res);
    if (std::get<Target>(t2_res) != target) return Error::TargetChanged;
    if (auto err = check_approval()) return *err;

    Snapshot snap;
    snap.session_ = session_;
    snap.target_ = std::move(target);
    snap.parameters_ = std::move(params);
    return snap;
}

std::variant<Snapshot, Error> Editor::recheck(const Snapshot& selected, bool approved) {
    if (!approved) return Error::Denied;
    if (selected.session_ != session_) return Error::TargetChanged;
    auto now_res = read_snapshot(&selected.target_);
    if (std::holds_alternative<Error>(now_res)) return now_res;
    const Snapshot& now = std::get<Snapshot>(now_res);
    if (now.parameters_ != selected.parameters_) {
        return Error::Conflict;
    }
    return now_res;
}

std::variant<Snapshot, Error> Editor::preview(
    const Snapshot& selected,
    const std::vector<std::pair<std::string, double>>& changes,
    bool approved) {
    return record_snap("preview", begin_preview(selected, changes, approved));
}

std::variant<Snapshot, Error> Editor::begin_preview(
    const Snapshot& selected,
    const std::vector<std::pair<std::string, double>>& changes,
    bool approved) {
    if (!approved) return Error::Denied;
    if (pending_.has_value()) return Error::Pending;

    std::map<std::string, double> sent;
    for (const auto& [name, v] : changes) {
        auto it = selected.parameters_.find(name);
        if (it == selected.parameters_.end()) return Error::InvalidSelection;
        if (!std::isfinite(v) || v < it->second.min || v > it->second.max) {
            return Error::InvalidSelection;
        }
        if (!sent.emplace(name, v).second) return Error::InvalidSelection;
    }
    if (sent.empty()) return Error::InvalidSelection;

    auto before_res = recheck(selected, approved);
    if (std::holds_alternative<Error>(before_res)) return before_res;

    pending_ = PendingState{
        std::get<Snapshot>(std::move(before_res)),
        sent,
        std::chrono::steady_clock::now(),
    };
    return write_and_verify(selected, sent);
}

std::variant<Snapshot, Error> Editor::write_and_verify(
    const Snapshot& selected,
    const std::map<std::string, double>& patch) {
    if (!pending_.has_value()) return Error::Pending;
    base::Json params = base::Json::array();
    for (const auto& [k, v] : patch) {
        params.push_back(base::Json::object({{"Id", k}, {"Value", v}}));
    }
    pending_->settle = std::chrono::steady_clock::now() + kSettleDuration;
    auto resp = call_rpc("SetParameterValues", base::Json::object({
        {"ModelUID", selected.target_.model},
        {"Parameters", std::move(params)},
    }));
    auto deadline = std::chrono::steady_clock::now() + kSettleDuration;
    pending_->settle = deadline;
    if (std::holds_alternative<Error>(resp)) return std::get<Error>(resp);

    std::this_thread::sleep_until(deadline);
    auto after_res = read_snapshot(&selected.target_);
    if (std::holds_alternative<Error>(after_res)) return after_res;

    auto expected = selected.parameters_;
    for (const auto& [name, value] : patch) {
        auto it = expected.find(name);
        if (it == expected.end()) return Error::InvalidSelection;
        it->second.value = value;
    }
    if (std::get<Snapshot>(after_res).parameters_ != expected) {
        return Error::ReadbackMismatch;
    }
    return after_res;
}

std::variant<Snapshot, Error> Editor::restore(const Snapshot& selected, bool approved) {
    auto res = finish_restore(selected, approved);
    if (std::holds_alternative<Snapshot>(res)) {
        pending_.reset();
    }
    return record_snap("restore", std::move(res));
}

std::variant<Snapshot, Error> Editor::finish_restore(const Snapshot& selected, bool approved) {
    if (!approved) return Error::Denied;
    if (!pending_.has_value()) return Error::InvalidSelection;
    if (pending_->before.target_ != selected.target_) return Error::TargetChanged;

    const auto& original = pending_->before.parameters_;
    if (selected.parameters_.size() != original.size()) return Error::Conflict;
    for (const auto& [name, p] : original) {
        auto it = selected.parameters_.find(name);
        if (it == selected.parameters_.end()) return Error::Conflict;
        const Parameter& cur = it->second;
        if (cur.min != p.min || cur.default_value != p.default_value || cur.max != p.max) {
            return Error::Conflict;
        }
    }

    std::map<std::string, double> patch;
    for (const auto& [name, sent_val] : pending_->sent) {
        const Parameter& orig = original.at(name);
        const Parameter& cur = selected.parameters_.at(name);
        if (cur.value == orig.value) continue;
        if (cur.value != sent_val) return Error::Conflict;
        patch.emplace(name, orig.value);
    }

    std::this_thread::sleep_until(pending_->settle);
    auto now_res = recheck(selected, approved);
    if (std::holds_alternative<Error>(now_res)) return now_res;
    if (patch.empty()) return now_res;
    return write_and_verify(std::get<Snapshot>(now_res), patch);
}

namespace console {

namespace {

std::string format_target(const Snapshot& snap) {
    return "文档 \"" + snap.document_uid() + "\"，模型 \"" + snap.model_uid() + "\"";
}

std::string format_failure(Error err) {
    return std::string("Cubism ") + error_name(err);
}

} // namespace

std::optional<std::string> run(uint16_t port) {
    if (!_isatty(_fileno(stdin)) || !_isatty(_fileno(stderr))) {
        return "Cubism preview requires an interactive local terminal";
    }
    Editor editor(port);
    std::cerr << "仅连接本机 127.0.0.1:" << port
              << "。须持有 Editor 与模型制作许可，并使用已保存的授权副本。\n";
    auto result = session(editor, [](const std::string& prompt, std::string& err_out) -> std::optional<std::string> {
        std::cerr << prompt << "\n> " << std::flush;
        std::string line;
        if (!std::getline(std::cin, line)) {
            err_out = "本机确认中断";
            return std::nullopt;
        }
        return base::trim_ascii(line);
    });
    editor.disconnect();
    for (const auto& ev : editor.events()) {
        std::cerr << ev.action << " "
                  << (ev.error.has_value() ? std::string("Err(") + error_name(*ev.error) + ")" : "Ok(())")
                  << " pending=" << (ev.recovery_pending ? "true" : "false") << "\n";
    }
    if (editor.baseline() != nullptr) {
        return "尚未确认恢复。请核对原副本和预览前数值，勿覆盖源稿。";
    }
    return result;
}

std::optional<std::string> session(
    Editor& editor,
    const std::function<std::optional<std::string>(const std::string&, std::string&)>& ask) {
    std::string detail;
    std::string fault;
    while (true) {
        bool recovery = editor.baseline() != nullptr;
        editor.disconnect();
        std::string prompt = recovery
            ? (detail + "\n" + fault + "，未确认恢复。核对原文档后输入 CONNECT 重新注册，其他输入断开并转人工核对。")
            : "确认许可、已启用本机 Editor 接口并批准注册，请输入 CONNECT。其他输入取消。";
        std::string ask_err;
        auto answer = ask(prompt, ask_err);
        if (!answer.has_value()) return ask_err;
        if (*answer != "CONNECT") return format_failure(Error::Denied);

        if (auto err = editor.connect(true); err.has_value()) {
            if (!recovery) return format_failure(*err);
            fault = std::string("注册失败 ") + error_name(*err);
            continue;
        }

        auto read_ans = ask("在 Editor 批准后，输入 READ 读取当前选中文档、模型与参数。", ask_err);
        if (!read_ans.has_value()) return ask_err;
        if (*read_ans != "READ") {
            editor.disconnect();
            return format_failure(Error::Denied);
        }

        auto cur_res = editor.inspect();
        if (std::holds_alternative<Error>(cur_res)) {
            Error err = std::get<Error>(cur_res);
            if (recovery) {
                fault = std::string("读取失败 ") + error_name(err);
                continue;
            }
            return format_failure(err);
        }
        Snapshot current = std::get<Snapshot>(std::move(cur_res));

        Snapshot selected;
        if (recovery) {
            selected = std::move(current);
        } else {
            std::ostringstream oss;
            oss << format_target(current);
            for (const auto& [id, p] : current.parameters()) {
                oss << "\n\"" << id << "\" = " << p.value << "  [" << p.min << " … " << p.max << "]";
            }
            oss << "\n输入一个参数名=目标值，直接回车仅查看。";
            auto line_opt = ask(oss.str(), ask_err);
            if (!line_opt.has_value()) return ask_err;
            if (line_opt->empty()) return std::nullopt;

            auto eq = line_opt->find('=');
            if (eq == std::string::npos) return format_failure(Error::InvalidSelection);
            std::string name = line_opt->substr(0, eq);
            std::string val_str = line_opt->substr(eq + 1);
            auto pit = current.parameters().find(name);
            if (pit == current.parameters().end()) return format_failure(Error::InvalidSelection);

            double value = 0.0;
            try {
                size_t consumed = 0;
                value = std::stod(val_str, &consumed);
                if (consumed != val_str.size() || !std::isfinite(value)) {
                    return format_failure(Error::InvalidSelection);
                }
            } catch (...) {
                return format_failure(Error::InvalidSelection);
            }
            if (value < pit->second.min || value > pit->second.max) {
                return format_failure(Error::InvalidSelection);
            }

            {
                std::ostringstream doss;
                doss << format_target(current) << "，参数 \"" << name << "\"，原值 "
                     << pit->second.value << "，预览值 " << value;
                detail = doss.str();
            }
            auto prev_ans = ask(detail + "\n确认预览输入 PREVIEW。恢复前请勿关闭终端。", ask_err);
            if (!prev_ans.has_value()) return ask_err;
            if (*prev_ans != "PREVIEW") {
                editor.disconnect();
                return format_failure(Error::Denied);
            }

            auto after_res = editor.preview(current, {{name, value}}, true);
            if (std::holds_alternative<Error>(after_res)) {
                Error err = std::get<Error>(after_res);
                if (editor.baseline() != nullptr) {
                    fault = std::string("预览返回 ") + error_name(err);
                    continue;
                }
                return format_failure(err);
            }
            selected = std::get<Snapshot>(std::move(after_res));
        }

        auto rest_ans = ask(
            detail + "\n当前" + format_target(selected) + "。确认恢复原值输入 RESTORE，其他输入撤回授权并断开。",
            ask_err);
        if (!rest_ans.has_value()) return ask_err;
        if (*rest_ans != "RESTORE") {
            editor.disconnect();
            return format_failure(Error::Denied);
        }

        auto rest_res = editor.restore(selected, true);
        if (std::holds_alternative<Snapshot>(rest_res)) {
            return std::nullopt;
        }
        fault = std::string("恢复返回 ") + error_name(std::get<Error>(rest_res));
    }
}

} // namespace console

} // namespace kaiwu::cli::cubism_editor
