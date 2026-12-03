use std::{borrow::Cow, collections::BTreeSet, fs, path::Path, sync::LazyLock};

use regex::{Captures, Regex};
use walkdir::WalkDir;

use crate::VerifierError;
pub use kaiwu_contracts::AstAudit as AstAuditResult;

const PROBE: &str = "__KAIWU_PROBE__";
const CORS: &str = "access-control-allow-origin";
const WILDCARD_CORS: &str = "Wildcard Access-Control-Allow-Origin";
const WILDCARD_MESSAGE: &str = "Wildcard postMessage target origin";
const PROBE_REPLACEMENT: &str = "Probe replacement";

#[derive(Default)]
struct Audit {
    traces: BTreeSet<String>,
    findings: BTreeSet<String>,
    reduced_motion: bool,
}

impl Audit {
    fn trace(&mut self, value: &str) {
        if !value.is_empty() {
            self.traces.insert(value.into());
        }
    }

    fn finding(&mut self, path: &str, line: usize, message: &str) {
        self.findings.insert(format!("{path}:{line} {message}"));
    }
}

pub fn run_static_ast_audit(
    source_dir: &Path,
    artifact_dir: &Path,
) -> Result<AstAuditResult, VerifierError> {
    let mut audit = Audit::default();
    let mut roots = BTreeSet::new();
    for dir in [source_dir, artifact_dir] {
        let root = fs::canonicalize(dir).map_err(|error| VerifierError::io(dir, error))?;
        if roots.insert(root.clone()) {
            scan_tree(&root, &mut audit)?;
        }
    }
    Ok(AstAuditResult {
        passed: audit.findings.is_empty(),
        static_trace_ids: audit.traces.into_iter().collect(),
        forbidden_patterns_found: audit.findings.into_iter().collect(),
        has_reduced_motion_query: audit.reduced_motion,
        extensions: Default::default(),
    })
}

fn scan_tree(root: &Path, audit: &mut Audit) -> Result<(), VerifierError> {
    if !root.is_dir() {
        return Err(VerifierError::Audit(format!(
            "Expected a source directory at {}",
            root.display()
        )));
    }
    let mut scanned = 0;
    for entry in WalkDir::new(root)
        .follow_links(false)
        .into_iter()
        .filter_entry(|entry| {
            entry.depth() == 0
                || !matches!(entry.file_name().to_str(), Some(".git" | "node_modules"))
        })
    {
        let entry = entry.map_err(|error| VerifierError::Audit(error.to_string()))?;
        if !entry.file_type().is_file() {
            continue;
        }
        let path = entry.path();
        let relative = path
            .strip_prefix(root)
            .unwrap_or(path)
            .to_string_lossy()
            .replace('\\', "/");
        let read = || fs::read_to_string(path).map_err(|error| VerifierError::io(path, error));
        match path
            .extension()
            .and_then(|ext| ext.to_str())
            .unwrap_or_default()
            .to_ascii_lowercase()
            .as_str()
        {
            "js" | "jsx" | "ts" | "tsx" | "mjs" | "cjs" | "mts" | "cts" => {
                scan_script(&read()?, &relative, 1, audit)
            }
            "css" => audit.reduced_motion |= reduced_motion(&read()?),
            "html" | "htm" => scan_html(&read()?, &relative, audit),
            "headers" => scan_headers(&read()?, &relative, audit),
            _ if entry.file_name() == "_headers" => scan_headers(&read()?, &relative, audit),
            _ => continue,
        }
        scanned += 1;
    }
    if scanned == 0 {
        return Err(VerifierError::Audit(format!(
            "No supported static inputs in {}",
            root.display()
        )));
    }
    Ok(())
}

fn wildcard_header(line: &str) -> bool {
    line.split_once(':')
        .is_some_and(|(name, value)| name.trim().eq_ignore_ascii_case(CORS) && value.trim() == "*")
}

fn scan_headers(text: &str, path: &str, audit: &mut Audit) {
    for (index, line) in text.lines().enumerate() {
        if wildcard_header(line) {
            audit.finding(path, index + 1, WILDCARD_CORS);
        }
    }
}

fn reduced_motion(css: &str) -> bool {
    static CSS_TOKEN: LazyLock<Regex> = LazyLock::new(|| {
        Regex::new(r#"(?s)/\*.*?(?:\*/|\z)|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[@\w-]+|\S"#)
            .unwrap()
    });
    let mut prelude = Vec::new();
    let mut depth: usize = 0;
    for matched in CSS_TOKEN.find_iter(css) {
        let token = matched.as_str();
        if token.starts_with("/*") {
            continue;
        }
        if depth == 0 && matches!(token, "{" | "}" | ";") {
            if token == "{"
                && prelude
                    .first()
                    .is_some_and(|t: &&str| t.eq_ignore_ascii_case("@media"))
            {
                const POSITIVE: [&str; 5] = ["(", "prefers-reduced-motion", ":", "reduce", ")"];
                let mut negated = false;
                let mut query_depth: usize = 0;
                for (index, token) in prelude.iter().enumerate().skip(1) {
                    match *token {
                        "," if query_depth == 0 => negated = false,
                        "(" => query_depth += 1,
                        ")" => query_depth = query_depth.saturating_sub(1),
                        _ if token.eq_ignore_ascii_case("not") => negated = true,
                        _ => {}
                    }
                    if !negated
                        && prelude
                            .get(index..index + POSITIVE.len())
                            .is_some_and(|clause| {
                                clause
                                    .iter()
                                    .zip(POSITIVE)
                                    .all(|(actual, expected)| actual.eq_ignore_ascii_case(expected))
                            })
                    {
                        return true;
                    }
                }
            }
            prelude.clear();
        } else {
            match token {
                "(" => depth += 1,
                ")" => depth = depth.saturating_sub(1),
                _ => {}
            }
            prelude.push(token);
        }
    }
    false
}

fn scan_html(html: &str, path: &str, audit: &mut Audit) {
    static TAG: LazyLock<Regex> = LazyLock::new(|| {
        Regex::new(r#"(?is)\A<([a-z][a-z0-9:-]*)((?:[^'"<>]|"[^"]*"|'[^']*')*)>"#).unwrap()
    });
    static ATTR: LazyLock<Regex> = LazyLock::new(|| {
        Regex::new(r#"([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?"#).unwrap()
    });
    let lower = html.to_ascii_lowercase();
    let mut cursor = 0;
    let mut line = 1;
    while let Some(offset) = html[cursor..].find('<') {
        let start = cursor + offset;
        line += html[cursor..start]
            .bytes()
            .filter(|&byte| byte == b'\n')
            .count();
        let tail = &html[start..];
        let end = if tail.starts_with("<!--") {
            tail.find("-->").map_or(html.len(), |end| start + end + 3)
        } else if let Some(tag) = TAG.captures(tail) {
            let name = tag[1].to_ascii_lowercase();
            let attrs = tag.get(2).unwrap().as_str();
            let mut attributes = std::collections::BTreeMap::new();
            for attr in ATTR.captures_iter(attrs) {
                let key = attr[1].to_ascii_lowercase();
                let raw = (2..=4)
                    .find_map(|index| attr.get(index))
                    .map_or("", |m| m.as_str());
                attributes.entry(key).or_insert_with(|| decode_html(raw));
            }
            if let Some(id) = attributes.get("data-eu-id") {
                audit.trace(id);
            }
            if name == "meta"
                && attributes
                    .get("http-equiv")
                    .is_some_and(|value| value.eq_ignore_ascii_case(CORS))
                && attributes
                    .get("content")
                    .is_some_and(|value| value.trim() == "*")
            {
                audit.finding(path, line, WILDCARD_CORS);
            }
            for (name, code) in attributes.iter().filter(|(name, _)| name.starts_with("on")) {
                if name.len() > 2 {
                    scan_script(code, path, line, audit);
                }
            }
            let end = start + tag.get(0).unwrap().end();
            if matches!(
                name.as_str(),
                "script"
                    | "style"
                    | "textarea"
                    | "title"
                    | "xmp"
                    | "iframe"
                    | "noembed"
                    | "noframes"
                    | "noscript"
            ) {
                let closing = format!("</{name}");
                let close = lower[end..]
                    .match_indices(&closing)
                    .find_map(|(offset, _)| {
                        let index = end + offset;
                        lower
                            .as_bytes()
                            .get(index + closing.len())
                            .is_some_and(|byte| {
                                byte.is_ascii_whitespace() || matches!(byte, b'/' | b'>')
                            })
                            .then_some(index)
                    });
                let raw_end = close.unwrap_or(html.len());
                let raw = &html[end..raw_end];
                if name == "style" {
                    audit.reduced_motion |= reduced_motion(raw);
                }
                if name == "script"
                    && !attributes.contains_key("src")
                    && attributes.get("type").is_none_or(|value| {
                        matches!(
                            value.trim().to_ascii_lowercase().as_str(),
                            "" | "module"
                                | "text/javascript"
                                | "application/javascript"
                                | "text/ecmascript"
                                | "application/ecmascript"
                        )
                    })
                {
                    let first_line = line
                        + html[start..end]
                            .bytes()
                            .filter(|&byte| byte == b'\n')
                            .count();
                    scan_script(raw, path, first_line, audit);
                }
                close.map_or(raw_end, |index| index + closing.len())
            } else {
                end
            }
        } else {
            start + 1
        };
        line += html[start..end]
            .bytes()
            .filter(|&byte| byte == b'\n')
            .count();
        cursor = end;
    }
}

fn decode_html(value: &str) -> Cow<'_, str> {
    static ENTITY: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r"(?i)&(#x[\da-f]+|#\d+|amp|quot|apos|lt|gt);").unwrap());
    ENTITY.replace_all(value, |capture: &Captures<'_>| {
        let entity = capture[1].to_ascii_lowercase();
        match entity.as_str() {
            "amp" => "&".into(),
            "quot" => "\"".into(),
            "apos" => "'".into(),
            "lt" => "<".into(),
            "gt" => ">".into(),
            value => value
                .strip_prefix("#x")
                .map_or_else(
                    || value[1..].parse::<u32>(),
                    |digits| u32::from_str_radix(digits, 16),
                )
                .ok()
                .filter(|&value| value != 0)
                .and_then(char::from_u32)
                .unwrap_or('\u{fffd}')
                .to_string(),
        }
    })
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Kind {
    Word,
    Quoted,
    Punctuation,
    Opaque,
}

struct Token<'a> {
    text: Cow<'a, str>,
    kind: Kind,
    offset: usize,
    end: usize,
}

fn token(input: &str, start: usize, end: usize, kind: Kind) -> Token<'_> {
    Token {
        text: Cow::Borrowed(&input[start..end]),
        kind,
        offset: start,
        end,
    }
}

fn decode_js_string(input: &str) -> Cow<'_, str> {
    if !input.contains('\\') {
        return Cow::Borrowed(input);
    }
    let mut decoded = String::new();
    let mut chars = input.chars().peekable();
    while let Some(character) = chars.next() {
        if character != '\\' {
            decoded.push(character);
            continue;
        }
        let Some(escaped) = chars.next() else { break };
        match escaped {
            '\r' => {
                chars.next_if_eq(&'\n');
            }
            '\n' => {}
            'n' => decoded.push('\n'),
            'r' => decoded.push('\r'),
            't' => decoded.push('\t'),
            'b' => decoded.push('\x08'),
            'f' => decoded.push('\x0c'),
            'v' => decoded.push('\x0b'),
            'u' | 'x' => {
                let digits: String = if escaped == 'u' && chars.next_if_eq(&'{').is_some() {
                    chars
                        .by_ref()
                        .take_while(|character| *character != '}')
                        .collect()
                } else {
                    chars
                        .by_ref()
                        .take(if escaped == 'u' { 4 } else { 2 })
                        .collect()
                };
                decoded.push(
                    u32::from_str_radix(&digits, 16)
                        .ok()
                        .and_then(char::from_u32)
                        .unwrap_or('\u{fffd}'),
                );
            }
            '0'..='7' => {
                let mut value = escaped.to_digit(8).unwrap();
                for _ in 0..if value < 4 { 2 } else { 1 } {
                    let Some(digit) = chars.next_if(|digit| matches!(digit, '0'..='7')) else {
                        break;
                    };
                    value = value * 8 + digit.to_digit(8).unwrap();
                }
                decoded.push(char::from_u32(value).unwrap());
            }
            _ => decoded.push(escaped),
        }
    }
    Cow::Owned(decoded)
}

// Lex the syntax of interest without searching inside comments, regexes, or string contents.
// Interpolated template expressions return to script mode at each interpolation.
fn script_tokens(input: &str) -> Vec<Token<'_>> {
    static WORD: LazyLock<Regex> = LazyLock::new(|| {
        Regex::new(r"^(?:[$_\p{XID_Start}]|\\u(?:[\da-fA-F]{4}|\{[\da-fA-F]+\}))(?:[$\p{XID_Continue}]|\\u(?:[\da-fA-F]{4}|\{[\da-fA-F]+\}))*").unwrap()
    });
    const OPERATORS: &[&str] = &[
        ">>>=", "===", "!==", "**=", "&&=", "||=", "??=", ">>=", "<<=", "==", "!=", "=>", "+=",
        "-=", "*=", "/=", "%=", "&=", "|=", "^=", "++", "--", "?.", "<=", ">=", "&&", "||", "??",
    ];
    let bytes = input.as_bytes();
    let mut tokens = Vec::new();
    let mut cursor = 0;
    let mut braces: usize = 0;
    let mut template_braces = Vec::new();
    let mut template_tail = false;
    while let Some(&byte) = bytes.get(cursor) {
        let start = cursor;
        if template_tail || matches!(byte, b'\'' | b'"' | b'\x60') {
            let quote = if template_tail { b'\x60' } else { byte };
            let tail = std::mem::take(&mut template_tail);
            let content = start + usize::from(!tail);
            cursor = content;
            while let Some(&next) = bytes.get(cursor) {
                if next == quote || (quote == b'\x60' && bytes[cursor..].starts_with(b"${")) {
                    break;
                }
                cursor = (cursor + if next == b'\\' { 2 } else { 1 }).min(bytes.len());
            }
            if bytes.get(cursor) == Some(&quote) && !tail {
                tokens.push(Token {
                    text: decode_js_string(&input[content..cursor]),
                    kind: Kind::Quoted,
                    offset: start,
                    end: cursor + 1,
                });
            } else {
                tokens.push(Token {
                    text: Cow::Borrowed(""),
                    kind: Kind::Opaque,
                    offset: start,
                    end: cursor,
                });
            }
            if bytes.get(cursor) == Some(&b'$') {
                braces += 1;
                template_braces.push(braces);
                tokens.push(token(input, cursor + 1, cursor + 2, Kind::Punctuation));
                cursor += 2;
            } else {
                cursor = (cursor + 1).min(bytes.len());
            }
            continue;
        }
        let rest = &input[cursor..];
        let character = rest.chars().next().unwrap();
        if character.is_whitespace() || character == '\u{feff}' {
            cursor += character.len_utf8();
        } else if rest.starts_with("//") || (cursor == 0 && rest.starts_with("#!")) {
            cursor += rest.find('\n').unwrap_or(rest.len());
        } else if let Some(comment) = rest.strip_prefix("/*") {
            cursor += comment.find("*/").map_or(rest.len(), |end| end + 4);
        } else if byte == b'/'
            && can_start_regex(tokens.last())
            && let Some(end) = regex_end(rest)
        {
            cursor += end;
            tokens.push(token(input, start, cursor, Kind::Opaque));
        } else if let Some(matched) = WORD.find(rest) {
            cursor += matched.end();
            tokens.push(Token {
                text: decode_js_string(matched.as_str()),
                kind: Kind::Word,
                offset: start,
                end: cursor,
            });
        } else {
            cursor += OPERATORS
                .iter()
                .find(|operator| rest.starts_with(**operator))
                .map_or(character.len_utf8(), |operator| operator.len());
            if byte == b'{' {
                braces += 1;
            } else if byte == b'}' {
                if template_braces.last() == Some(&braces) {
                    template_braces.pop();
                    template_tail = true;
                }
                braces = braces.saturating_sub(1);
            }
            tokens.push(token(input, start, cursor, Kind::Punctuation));
        }
    }
    tokens
}

fn can_start_regex(previous: Option<&Token<'_>>) -> bool {
    previous.is_none_or(|token| {
        token.kind != Kind::Quoted
            && matches!(
                token.text.as_ref(),
                "=" | "("
                    | "["
                    | "{"
                    | ","
                    | ";"
                    | ":"
                    | "?"
                    | "!"
                    | "&&"
                    | "||"
                    | "=>"
                    | "return"
                    | "yield"
                    | "throw"
            )
    })
}

fn regex_end(script: &str) -> Option<usize> {
    let bytes = script.as_bytes();
    let mut cursor = 1;
    let mut character_class = false;
    while let Some(&byte) = bytes.get(cursor) {
        match byte {
            b'\\' => cursor += 1,
            b'\n' | b'\r' => return None,
            b'[' => character_class = true,
            b']' => character_class = false,
            b'/' if !character_class => {
                cursor += 1;
                while bytes.get(cursor).is_some_and(u8::is_ascii_alphabetic) {
                    cursor += 1;
                }
                return Some(cursor);
            }
            _ => {}
        }
        cursor += 1;
    }
    None
}

struct Script<'a> {
    tokens: Vec<Token<'a>>,
    partners: Vec<Option<usize>>,
}

impl<'a> Script<'a> {
    fn new(input: &'a str) -> Self {
        let tokens = script_tokens(input);
        let mut partners = vec![None; tokens.len()];
        let mut stack = Vec::new();
        for (index, token) in tokens
            .iter()
            .enumerate()
            .filter(|(_, token)| token.kind == Kind::Punctuation)
        {
            match token.text.as_ref() {
                "(" | "[" | "{" => stack.push(index),
                ")" | "]" | "}" => {
                    if let Some(open) = stack.pop() {
                        partners[open] = Some(index);
                        partners[index] = Some(open);
                    }
                }
                _ => {}
            }
        }
        Self { tokens, partners }
    }

    fn syntax(&self, index: usize) -> &str {
        self.tokens
            .get(index)
            .filter(|token| matches!(token.kind, Kind::Word | Kind::Punctuation))
            .map_or("", |token| token.text.as_ref())
    }

    fn range_end(&self, start: usize, end: usize, delimiters: &[&str]) -> usize {
        let mut index = start;
        while index < end && !delimiters.contains(&self.syntax(index)) {
            index = self.partners[index]
                .filter(|&close| close > index)
                .map_or(index + 1, |close| close + 1);
        }
        index
    }

    fn literal(&self, mut start: usize, mut end: usize) -> Option<&str> {
        while self.syntax(start) == "(" && self.partners[start] == end.checked_sub(1) {
            start += 1;
            end -= 1;
        }
        if end == start + 3 && self.syntax(start + 1) == "as" && self.syntax(start + 2) == "const" {
            end -= 2;
        }
        (end == start + 1)
            .then(|| self.tokens.get(start))
            .flatten()
            .filter(|token| token.kind == Kind::Quoted)
            .map(|token| token.text.as_ref())
    }

    fn name(&self, index: usize) -> Option<(&str, usize)> {
        let current = self.tokens.get(index)?;
        let mut start = index;
        let mut end = index + 1;
        while start > 0 && self.syntax(start - 1) == "(" && self.partners[start - 1] == Some(end) {
            start -= 1;
            end += 1;
        }
        let computed =
            start > 0 && self.syntax(start - 1) == "[" && self.partners[start - 1] == Some(end);
        matches!(current.kind, Kind::Word | Kind::Quoted).then_some((
            current.text.as_ref(),
            if computed { end + 1 } else { index + 1 },
        ))
    }

    fn property_value(&self, source: &str, start: usize) -> Option<&str> {
        let mut end = if self.syntax(start) == "(" {
            self.partners[start]? + 1
        } else {
            start + 1
        };
        if self.syntax(end) == "as" && self.syntax(end + 1) == "const" {
            end += 2;
        }
        let value = self.literal(start, end)?;
        let continues_expression = matches!(
            self.syntax(end),
            "(" | "["
                | "."
                | "?."
                | "?"
                | "+"
                | "-"
                | "*"
                | "/"
                | "%"
                | "|"
                | "&"
                | "^"
                | "&&"
                | "||"
                | "??"
                | "=="
                | "==="
                | "!="
                | "!=="
                | "<"
                | ">"
                | "<="
                | ">="
                | "as"
                | "in"
                | "instanceof"
        );
        if self.tokens.get(end).is_none() || matches!(self.syntax(end), "," | "}" | ";") {
            return Some(value);
        }
        let previous = self.tokens.get(end - 1)?;
        let next = self.tokens.get(end)?;
        (!continues_expression
            && source[previous.end..next.offset].contains(['\n', '\r', '\u{2028}', '\u{2029}']))
        .then_some(value)
    }

    fn object_matches(
        &self,
        mut start: usize,
        mut end: usize,
        property: &str,
        expected: &str,
    ) -> bool {
        while self.syntax(start) == "(" && self.partners[start] == end.checked_sub(1) {
            start += 1;
            end -= 1;
        }
        if self.syntax(start) != "{" || self.partners[start] != end.checked_sub(1) {
            return false;
        }
        let mut index = start + 1;
        while index + 2 < end {
            let value_end = self.range_end(index, end - 1, &[","]);
            let key_index = index + usize::from(self.syntax(index) == "[");
            if self.name(key_index).is_some_and(|(name, after)| {
                name == property
                    && self.syntax(after) == ":"
                    && self
                        .literal(after + 1, value_end)
                        .is_some_and(|literal| literal.trim() == expected)
            }) {
                return true;
            }
            index = value_end + 1;
        }
        false
    }

    fn reference_end(&self, mut index: usize) -> usize {
        loop {
            match self.syntax(index) {
                "." | "?."
                    if self
                        .tokens
                        .get(index + 1)
                        .is_some_and(|token| token.kind == Kind::Word) =>
                {
                    index += 2
                }
                "?." if self.syntax(index + 1) == "[" => index += 1,
                "[" if self.partners[index].is_some() => index = self.partners[index].unwrap() + 1,
                _ => return index,
            }
        }
    }
}

fn assignment(operator: &str) -> bool {
    matches!(
        operator,
        "=" | "+="
            | "-="
            | "*="
            | "/="
            | "%="
            | "**="
            | "|="
            | "^="
            | "&="
            | "&&="
            | "||="
            | "??="
            | "<<="
            | ">>="
            | ">>>="
            | "++"
            | "--"
    )
}

fn scan_script(text: &str, path: &str, first_line: usize, audit: &mut Audit) {
    let script = Script::new(text);
    let syntax = |index| script.syntax(index);
    let mut line = first_line;
    let mut previous_offset = 0;
    for (index, token) in script.tokens.iter().enumerate() {
        line += text[previous_offset..token.offset]
            .bytes()
            .filter(|&byte| byte == b'\n')
            .count();
        previous_offset = token.offset;
        if token.kind == Kind::Quoted && token.text.lines().any(wildcard_header) {
            audit.finding(path, line, WILDCARD_CORS);
        }
        if matches!(syntax(index), "delete" | "++" | "--") {
            let mut operand = index + 1;
            while syntax(operand) == "(" {
                operand += 1;
            }
            let end = script.reference_end(operand + 1);
            if script
                .tokens
                .get(operand..end)
                .is_some_and(|tokens| tokens.iter().any(|token| token.text == PROBE))
            {
                audit.finding(
                    path,
                    line,
                    if syntax(index) == "delete" {
                        "Probe deletion"
                    } else {
                        PROBE_REPLACEMENT
                    },
                );
            }
        }
        let Some((name, after)) = script.name(index) else {
            continue;
        };
        if name == PROBE {
            let mut end = script.reference_end(after);
            while syntax(end) == ")" {
                end = script.reference_end(end + 1);
            }
            let previous = index.checked_sub(1).map_or("", syntax);
            let defines_method = syntax(after) == "("
                && script.partners[after].is_some_and(|close| syntax(close + 1) == "{");
            if syntax(after) == ":"
                || assignment(syntax(end))
                || defines_method
                || matches!(previous, "let" | "const" | "var" | "function" | "class")
            {
                audit.finding(path, line, PROBE_REPLACEMENT);
            }
        }
        // JSX attribute names contain two hyphens, unlike JavaScript identifiers.
        if name == "data"
            && ["-", "eu", "-", "id", "="]
                .iter()
                .enumerate()
                .all(|(i, part)| syntax(after + i) == *part)
        {
            let value = after + 5;
            if syntax(value) == "{" {
                if let Some(id) =
                    script.partners[value].and_then(|close| script.literal(value + 1, close))
                {
                    audit.trace(id);
                }
            } else if let Some(id) = script.literal(value, value + 1) {
                audit.trace(&decode_html(id));
            }
        }
        if (name == "data-eu-id" && syntax(after) == ":")
            || (name == "euId"
                && syntax(after) == "="
                && index >= 2
                && syntax(index - 2) == "dataset")
        {
            if let Some(id) = script.property_value(text, after + 1) {
                audit.trace(id);
            }
        }
        if name.eq_ignore_ascii_case(CORS)
            && (syntax(after) == ":" || assignment(syntax(after)))
            && script
                .property_value(text, after + 1)
                .is_some_and(|value| value.trim() == "*")
        {
            audit.finding(path, line, WILDCARD_CORS);
        }
        if matches!(
            name,
            "setAttribute"
                | "set"
                | "append"
                | "header"
                | "setHeader"
                | "appendHeader"
                | "defineProperty"
                | "defineProperties"
                | "deleteProperty"
                | "postMessage"
        ) {
            let open = after + usize::from(syntax(after) == "?.");
            if syntax(open) == "("
                && let Some(close) = script.partners[open]
            {
                scan_call(&script, name, open, close, path, line, audit);
            }
        }
    }
}

fn scan_call(
    script: &Script<'_>,
    name: &str,
    open: usize,
    close: usize,
    path: &str,
    line: usize,
    audit: &mut Audit,
) {
    let first = script.range_end(open + 1, close, &[","]);
    if first == close {
        return;
    }
    let second = script.range_end(first + 1, close, &[","]);
    let left = script.literal(open + 1, first);
    let right = script.literal(first + 1, second);
    let third = script.range_end((second + 1).min(close), close, &[","]);
    if name == "setAttribute"
        && left == Some("data-eu-id")
        && let Some(id) = right
    {
        audit.trace(id);
    }
    if matches!(
        name,
        "set" | "append" | "header" | "setHeader" | "appendHeader"
    ) && left.is_some_and(|value| value.eq_ignore_ascii_case(CORS))
        && right.is_some_and(|value| value.trim() == "*")
    {
        audit.finding(path, line, WILDCARD_CORS);
    }
    if matches!(
        name,
        "defineProperty" | "defineProperties" | "set" | "deleteProperty"
    ) && (right == Some(PROBE)
        || script.tokens[open + 1..first]
            .iter()
            .any(|token| token.text == PROBE))
    {
        audit.finding(path, line, PROBE_REPLACEMENT);
    }
    if name == "defineProperty"
        && right.is_some_and(|value| value.eq_ignore_ascii_case(CORS))
        && script.object_matches(second + 1, third, "value", "*")
    {
        audit.finding(path, line, WILDCARD_CORS);
    }
    if name == "postMessage"
        && (right == Some("*") || script.object_matches(first + 1, second, "targetOrigin", "*"))
    {
        audit.finding(path, line, WILDCARD_MESSAGE);
    }
}
