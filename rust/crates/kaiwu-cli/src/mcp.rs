use std::{
    io::{self, BufRead, BufReader, BufWriter, Read, Write},
    sync::Arc,
};

use anyhow::Result;
use kaiwu_contracts::{KAIWU_VERSION, parse_canonical_json};
use serde_json::{Value, json};
use tokio::{sync::mpsc, task::JoinSet};

use crate::{daemon::DaemonClient, engine::KaiwuEngine, error::EngineError, mcp_tools};

const MAX_MESSAGE: usize = 32 * 1024 * 1024;

pub enum Runtime {
    Local(Box<KaiwuEngine>),
    Daemon(DaemonClient),
}

impl Runtime {
    async fn call(&self, name: String, arguments: Value) -> crate::error::Result<Value> {
        match self {
            Self::Local(engine) => engine.call_tool(&name, arguments).await,
            Self::Daemon(client) => client.call(name, arguments).await,
        }
    }
}

#[derive(Clone, Copy)]
enum Framing {
    Line,
    ContentLength,
}

struct Frame {
    framing: Framing,
    bytes: Vec<u8>,
}

pub async fn serve(runtime: Runtime) -> Result<()> {
    let (sender, mut incoming) = mpsc::channel(16);
    std::thread::Builder::new()
        .name("kaiwu-stdio".into())
        .spawn(move || {
            let mut input = BufReader::new(io::stdin().lock());
            loop {
                match read_frame(&mut input) {
                    Ok(Some(frame)) => {
                        if sender.blocking_send(Ok(frame)).is_err() {
                            break;
                        }
                    }
                    Ok(None) => break,
                    Err(error) => {
                        let _ = sender.blocking_send(Err(error));
                        break;
                    }
                }
            }
        })?;

    let runtime = Arc::new(runtime);
    let mut output = BufWriter::new(io::stdout().lock());
    let mut work = JoinSet::new();
    let mut input_open = true;
    while input_open || !work.is_empty() {
        tokio::select! {
            message = incoming.recv(), if input_open && work.len() < 32 => match message {
                Some(Ok(frame)) => {
                    let runtime = runtime.clone();
                    work.spawn(async move { (frame.framing, process(&runtime, &frame.bytes).await) });
                }
                Some(Err(error)) => {
                    write_frame(&mut output, Framing::Line, &rpc_error(Value::Null, -32700, "Parse error"))?;
                    return Err(error.into());
                }
                None => input_open = false,
            },
            Some(done) = work.join_next(), if !work.is_empty() => {
                let (framing, result) = done?;
                if let Some(result) = result { write_frame(&mut output, framing, &result)?; }
            }
        }
    }
    Ok(())
}

fn read_frame(reader: &mut impl BufRead) -> io::Result<Option<Frame>> {
    loop {
        let mut line = Vec::new();
        if reader
            .take((MAX_MESSAGE + 1) as u64)
            .read_until(b'\n', &mut line)?
            == 0
        {
            return Ok(None);
        }
        if line.len() > MAX_MESSAGE {
            return Err(io::Error::new(
                io::ErrorKind::InvalidData,
                "MCP message exceeds the size limit",
            ));
        }
        if line.iter().all(u8::is_ascii_whitespace) {
            continue;
        }
        if let Some((name, length)) = std::str::from_utf8(&line)
            .ok()
            .and_then(|line| line.split_once(':'))
            && name.eq_ignore_ascii_case("content-length")
        {
            let invalid = || {
                io::Error::new(
                    io::ErrorKind::InvalidData,
                    "Invalid MCP Content-Length framing",
                )
            };
            let length: usize = length.trim().parse().map_err(|_| invalid())?;
            if length > MAX_MESSAGE {
                return Err(invalid());
            }
            loop {
                line.clear();
                if reader.take(8193).read_until(b'\n', &mut line)? == 0 || line.len() > 8192 {
                    return Err(invalid());
                }
                if matches!(line.as_slice(), b"\r\n" | b"\n") {
                    break;
                }
            }
            let mut bytes = vec![0; length];
            reader.read_exact(&mut bytes)?;
            return Ok(Some(Frame {
                framing: Framing::ContentLength,
                bytes,
            }));
        }
        return Ok(Some(Frame {
            framing: Framing::Line,
            bytes: line,
        }));
    }
}

fn write_frame(writer: &mut impl Write, framing: Framing, value: &Value) -> io::Result<()> {
    let bytes = serde_json::to_vec(value)?;
    if matches!(framing, Framing::ContentLength) {
        write!(writer, "Content-Length: {}\r\n\r\n", bytes.len())?;
    }
    writer.write_all(&bytes)?;
    if matches!(framing, Framing::Line) {
        writer.write_all(b"\n")?;
    }
    writer.flush()
}

async fn process(runtime: &Runtime, bytes: &[u8]) -> Option<Value> {
    let Some(message) = std::str::from_utf8(bytes)
        .ok()
        .and_then(|input| parse_canonical_json(input).ok())
    else {
        return Some(rpc_error(Value::Null, -32700, "Parse error"));
    };
    if let Value::Array(messages) = message {
        if messages.is_empty() {
            return Some(rpc_error(Value::Null, -32600, "Invalid Request"));
        }
        let mut results = Vec::new();
        for message in messages {
            if let Some(result) = request(runtime, message).await {
                results.push(result);
            }
        }
        return (!results.is_empty()).then_some(Value::Array(results));
    }
    request(runtime, message).await
}

async fn request(runtime: &Runtime, mut message: Value) -> Option<Value> {
    let id = message.get("id").cloned();
    let method = message["method"].as_str();
    if message["jsonrpc"] != "2.0"
        || method.is_none()
        || id
            .as_ref()
            .is_some_and(|id| !(id.is_string() || id.is_number() || id.is_null()))
    {
        return Some(rpc_error(Value::Null, -32600, "Invalid Request"));
    }
    let method = method.expect("validated method");
    if matches!(
        method,
        "notifications/initialized" | "notifications/cancelled"
    ) {
        return None;
    }
    let id = id?;
    let result = match method {
        "initialize" => json!({
            "protocolVersion": message["params"]["protocolVersion"].as_str().unwrap_or("2025-11-25"),
            "capabilities": { "tools": { "listChanged": false } },
            "serverInfo": { "name": "kaiwu", "version": KAIWU_VERSION },
        }),
        "ping" => json!({}),
        "tools/list" => json!({"tools": mcp_tools::definitions()}),
        "tools/call" => {
            let params = &mut message["params"];
            let Some(name) = params["name"]
                .as_str()
                .filter(|name| !name.is_empty())
                .map(str::to_owned)
            else {
                return Some(rpc_error(id, -32602, "tools/call requires a tool name"));
            };
            let arguments = params
                .as_object_mut()
                .and_then(|params| params.remove("arguments"))
                .unwrap_or_else(|| json!({}));
            tool_result(runtime.call(name, arguments).await)
        }
        _ => return Some(rpc_error(id, -32601, "Method not found")),
    };
    Some(json!({"jsonrpc": "2.0", "id": id, "result": result}))
}

fn rpc_error(id: Value, code: i32, message: &str) -> Value {
    json!({"jsonrpc": "2.0", "id": id, "error": {"code": code, "message": message}})
}

fn tool_result(result: Result<Value, EngineError>) -> Value {
    match result {
        Ok(output) => {
            json!({"structuredContent": output, "content": [{"type": "text", "text": output.to_string()}]})
        }
        Err(error) => {
            let error =
                serde_json::to_string(&error.into_failure()).expect("serializable tool error");
            json!({"isError": true, "content": [{"type": "text", "text": error}]})
        }
    }
}
