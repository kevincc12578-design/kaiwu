#include "cli/mcp_protocol.hpp"

#include <algorithm>
#include <atomic>
#include <cctype>
#include <condition_variable>
#include <cstdio>
#include <deque>
#include <fcntl.h>
#include <io.h>
#include <iostream>
#include <mutex>
#include <stdexcept>
#include <thread>
#include <vector>

#include "base/fs_util.hpp"
#include "cli/config.hpp"
#include "cli/error.hpp"

namespace kaiwu::cli {

namespace {

constexpr size_t kMaxMessageBytes = 32 * 1024 * 1024;
constexpr size_t kMaxHeaderLineBytes = 8192;
constexpr size_t kMaxConcurrentRequests = 32;

enum class Framing {
    Line,
    ContentLength,
};

struct Frame {
    Framing framing = Framing::Line;
    std::string bytes;
};

base::Json rpc_error(base::Json id, int code, std::string_view message) {
    return base::Json::object({
        {"jsonrpc", "2.0"},
        {"id", std::move(id)},
        {"error", base::Json::object({
            {"code", code},
            {"message", std::string(message)},
        })},
    });
}

base::Json make_tool_ok(const base::Json& output) {
    std::string text = base::dump_json(output);
    return base::Json::object({
        {"structuredContent", output},
        {"content", base::Json::array({
            base::Json::object({
                {"type", "text"},
                {"text", std::move(text)},
            }),
        })},
    });
}

base::Json make_tool_err(const EngineError& err) {
    std::string text = base::dump_json(err.to_failure_json());
    return base::Json::object({
        {"isError", true},
        {"content", base::Json::array({
            base::Json::object({
                {"type", "text"},
                {"text", std::move(text)},
            }),
        })},
    });
}

// Reads a line up to '\n' (inclusive) with a hard cap; returns false on EOF with 0 bytes read.
bool read_line_capped(std::istream& in, std::string& line, size_t max_bytes, bool& exceeded) {
    line.clear();
    exceeded = false;
    while (true) {
        int ch = in.get();
        if (ch == std::char_traits<char>::eof()) {
            return !line.empty();
        }
        line.push_back(static_cast<char>(ch));
        if (line.size() > max_bytes) {
            exceeded = true;
            return true;
        }
        if (ch == '\n') {
            return true;
        }
    }
}

enum class ReadStatus {
    Ok,
    Eof,
    Error,
};

ReadStatus read_frame(std::istream& in, Frame& out, std::string& err_msg) {
    std::string line;
    while (true) {
        bool exceeded = false;
        if (!read_line_capped(in, line, kMaxMessageBytes, exceeded)) {
            return ReadStatus::Eof;
        }
        if (exceeded) {
            err_msg = "MCP message exceeds the size limit";
            return ReadStatus::Error;
        }
        bool all_ws = std::all_of(line.begin(), line.end(), [](unsigned char c) {
            return c == ' ' || c == '\t' || c == '\r' || c == '\n' || c == '\v' || c == '\f';
        });
        if (all_ws) {
            continue;
        }

        auto colon = line.find(':');
        if (colon != std::string::npos) {
            std::string name = base::to_lower_ascii(std::string_view(line.data(), colon));
            if (name == "content-length") {
                std::string len_str = base::trim_ascii(std::string_view(line.data() + colon + 1, line.size() - colon - 1));
                size_t content_length = 0;
                try {
                    size_t pos = 0;
                    unsigned long long parsed = std::stoull(len_str, &pos, 10);
                    if (pos != len_str.size() || parsed > kMaxMessageBytes) {
                        err_msg = "Invalid MCP Content-Length framing";
                        return ReadStatus::Error;
                    }
                    content_length = static_cast<size_t>(parsed);
                } catch (...) {
                    err_msg = "Invalid MCP Content-Length framing";
                    return ReadStatus::Error;
                }

                // Consume remaining headers until blank line ("\r\n" or "\n").
                while (true) {
                    bool hdr_exceeded = false;
                    if (!read_line_capped(in, line, kMaxHeaderLineBytes, hdr_exceeded) || hdr_exceeded) {
                        err_msg = "Invalid MCP Content-Length framing";
                        return ReadStatus::Error;
                    }
                    if (line == "\r\n" || line == "\n") {
                        break;
                    }
                }

                std::string payload(content_length, '\0');
                if (content_length > 0) {
                    in.read(payload.data(), static_cast<std::streamsize>(content_length));
                    if (static_cast<size_t>(in.gcount()) != content_length) {
                        err_msg = "Unexpected EOF in MCP Content-Length body";
                        return ReadStatus::Error;
                    }
                }
                out.framing = Framing::ContentLength;
                out.bytes = std::move(payload);
                return ReadStatus::Ok;
            }
        }

        out.framing = Framing::Line;
        out.bytes = std::move(line);
        return ReadStatus::Ok;
    }
}

void write_frame(std::ostream& out, Framing framing, const base::Json& value) {
    std::string payload = base::dump_json(value);
    if (framing == Framing::ContentLength) {
        std::string hdr = "Content-Length: " + std::to_string(payload.size()) + "\r\n\r\n";
        out.write(hdr.data(), static_cast<std::streamsize>(hdr.size()));
    }
    out.write(payload.data(), static_cast<std::streamsize>(payload.size()));
    if (framing == Framing::Line) {
        out.put('\n');
    }
    out.flush();
}

std::optional<base::Json> handle_single_request(McpBackend& backend, base::Json message) {
    if (!message.is_object()) {
        return rpc_error(base::Json::null(), -32600, "Invalid Request");
    }
    const base::Json* jsonrpc = message.get("jsonrpc");
    const base::Json* method_val = message.get("method");
    const base::Json* id_ptr = message.get("id");
    bool bad_id = id_ptr && !(id_ptr->is_string() || id_ptr->is_number() || id_ptr->is_null());
    if (!jsonrpc || !jsonrpc->is_string() || jsonrpc->as_string() != "2.0" ||
        !method_val || !method_val->is_string() || bad_id) {
        return rpc_error(base::Json::null(), -32600, "Invalid Request");
    }

    std::string method = method_val->as_string();
    if (method == "notifications/initialized" || method == "notifications/cancelled") {
        return std::nullopt;
    }
    if (!id_ptr) {
        // Notification without id
        return std::nullopt;
    }
    base::Json id = *id_ptr;

    base::Json result;
    if (method == "initialize") {
        std::string proto = "2025-11-25";
        if (const base::Json* params = message.get("params"); params && params->is_object()) {
            if (const base::Json* pv = params->get("protocolVersion"); pv && pv->is_string()) {
                proto = pv->as_string();
            }
        }
        result = base::Json::object({
            {"protocolVersion", std::move(proto)},
            {"capabilities", base::Json::object({
                {"tools", base::Json::object({{"listChanged", false}})},
            })},
            {"serverInfo", base::Json::object({
                {"name", "kaiwu"},
                {"version", std::string(kKaiwuVersion)},
            })},
        });
    } else if (method == "ping") {
        result = base::Json::object();
    } else if (method == "tools/list") {
        result = backend.list_tools();
    } else if (method == "tools/call") {
        base::Json* params = message.get("params");
        const base::Json* name_val = (params && params->is_object()) ? params->get("name") : nullptr;
        if (!name_val || !name_val->is_string() || name_val->as_string().empty()) {
            return rpc_error(std::move(id), -32602, "tools/call requires a tool name");
        }
        std::string tool_name = name_val->as_string();
        base::Json args = base::Json::object();
        if (base::Json* a = params->get("arguments")) {
            args = std::move(*a);
        }
        try {
            base::Json output = backend.call_tool(tool_name, std::move(args));
            result = make_tool_ok(output);
        } catch (const EngineError& err) {
            result = make_tool_err(err);
        } catch (const std::exception& ex) {
            result = make_tool_err(EngineError::internal(ex.what()));
        }
    } else {
        return rpc_error(std::move(id), -32601, "Method not found");
    }

    return base::Json::object({
        {"jsonrpc", "2.0"},
        {"id", std::move(id)},
        {"result", std::move(result)},
    });
}

std::optional<base::Json> process_payload(McpBackend& backend, const std::string& bytes) {
    base::Json message;
    try {
        message = base::parse_canonical_json(bytes);
    } catch (...) {
        return rpc_error(base::Json::null(), -32700, "Parse error");
    }

    if (message.is_array()) {
        auto& messages = message.as_array();
        if (messages.empty()) {
            return rpc_error(base::Json::null(), -32600, "Invalid Request");
        }
        base::Json results = base::Json::array();
        for (auto& item : messages) {
            if (auto r = handle_single_request(backend, std::move(item))) {
                results.push_back(std::move(*r));
            }
        }
        if (results.empty()) {
            return std::nullopt;
        }
        return results;
    }

    return handle_single_request(backend, std::move(message));
}

} // namespace

void serve_mcp_streams(McpBackend& backend, std::istream& input, std::ostream& output) {
    std::mutex out_mutex;
    std::mutex slot_mutex;
    std::condition_variable slot_cv;
    size_t active_workers = 0;

    std::vector<std::thread> threads;
    std::string read_err;

    while (true) {
        {
            std::unique_lock<std::mutex> lock(slot_mutex);
            slot_cv.wait(lock, [&]() { return active_workers < kMaxConcurrentRequests; });
        }

        Frame frame;
        ReadStatus st = read_frame(input, frame, read_err);
        if (st == ReadStatus::Eof) {
            break;
        }
        if (st == ReadStatus::Error) {
            {
                std::lock_guard<std::mutex> olock(out_mutex);
                write_frame(output, Framing::Line, rpc_error(base::Json::null(), -32700, "Parse error"));
            }
            for (auto& t : threads) {
                if (t.joinable()) t.join();
            }
            throw std::runtime_error(read_err);
        }

        {
            std::lock_guard<std::mutex> lock(slot_mutex);
            ++active_workers;
        }

        threads.emplace_back([&, f = std::move(frame)]() {
            struct Guard {
                std::mutex& m;
                std::condition_variable& cv;
                size_t& count;
                ~Guard() {
                    {
                        std::lock_guard<std::mutex> lk(m);
                        --count;
                    }
                    cv.notify_one();
                }
            } guard{slot_mutex, slot_cv, active_workers};

            auto reply = process_payload(backend, f.bytes);
            if (reply.has_value()) {
                std::lock_guard<std::mutex> olock(out_mutex);
                write_frame(output, f.framing, *reply);
            }
        });
    }

    for (auto& t : threads) {
        if (t.joinable()) t.join();
    }
}

void serve_mcp_stdio(McpBackend& backend) {
    // Switch stdin/stdout to binary mode so Content-Length framing and LF line endings are exact on Windows.
    _setmode(_fileno(stdin), _O_BINARY);
    _setmode(_fileno(stdout), _O_BINARY);
    std::ios::sync_with_stdio(true);
    serve_mcp_streams(backend, std::cin, std::cout);
}

} // namespace kaiwu::cli
