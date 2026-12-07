use std::net::Ipv4Addr;

use anyhow::{Context, Result, ensure};
use http::StatusCode;
use tokio::{
    io::{AsyncBufReadExt, AsyncReadExt, AsyncWriteExt, BufReader},
    net::TcpStream,
};

const MAX_RESPONSE: u64 = 64 * 1024 * 1024;

pub async fn request(
    port: u16,
    method: &str,
    path: &str,
    token: Option<&str>,
    body: &[u8],
) -> Result<(StatusCode, Vec<u8>)> {
    let mut stream = TcpStream::connect((Ipv4Addr::LOCALHOST, port)).await?;
    let authorization = token.map_or_else(String::new, |token| {
        format!("Authorization: Bearer {token}\r\n")
    });
    let headers = format!(
        "{method} {path} HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nConnection: close\r\n{authorization}Content-Type: application/json\r\nContent-Length: {}\r\n\r\n",
        body.len()
    );
    stream.write_all(headers.as_bytes()).await?;
    stream.write_all(body).await?;
    let mut reader = BufReader::new(stream);
    let mut line = String::new();
    let mut remaining = 16 * 1024;
    read_header_line(&mut reader, &mut line, &mut remaining).await?;
    let code = line
        .split_ascii_whitespace()
        .nth(1)
        .context("missing loopback HTTP status")?;
    let status = StatusCode::from_bytes(code.as_bytes())?;
    let mut content_length = None;
    loop {
        line.clear();
        read_header_line(&mut reader, &mut line, &mut remaining).await?;
        if line == "\r\n" {
            break;
        }
        let (name, value) = line
            .split_once(':')
            .context("invalid loopback HTTP header")?;
        if name.eq_ignore_ascii_case("content-length") {
            let length: u64 = value
                .trim()
                .parse()
                .context("invalid loopback HTTP content length")?;
            ensure!(
                content_length.replace(length).is_none(),
                "duplicate loopback HTTP content length"
            );
        }
        ensure!(
            !name.eq_ignore_ascii_case("transfer-encoding"),
            "loopback HTTP response must use an unencoded body"
        );
    }
    let mut response = Vec::new();
    if let Some(length) = content_length {
        ensure!(
            length <= MAX_RESPONSE,
            "loopback HTTP response exceeds the size limit"
        );
        response.resize(length as usize, 0);
        reader.read_exact(&mut response).await?;
    } else if status != StatusCode::NO_CONTENT {
        reader
            .take(MAX_RESPONSE + 1)
            .read_to_end(&mut response)
            .await?;
        ensure!(
            response.len() as u64 <= MAX_RESPONSE,
            "loopback HTTP response exceeds the size limit"
        );
    }
    Ok((status, response))
}

async fn read_header_line(
    reader: &mut BufReader<TcpStream>,
    line: &mut String,
    remaining: &mut u64,
) -> Result<()> {
    let read = (&mut *reader).take(*remaining).read_line(line).await? as u64;
    ensure!(
        read > 0 && line.ends_with("\r\n"),
        "incomplete or oversized loopback HTTP headers"
    );
    *remaining -= read;
    Ok(())
}
