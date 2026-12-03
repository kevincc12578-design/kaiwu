use std::{collections::HashMap, fmt::Write as _};

use kaiwu_contracts::{EUContractGraph, Mutability, sha256_hex};

use crate::{KernelError, error::STYLE_PATCH_FORBIDDEN};

pub fn audit_and_scope_style_patch(
    contract: &EUContractGraph,
    target: &str,
    css: &str,
) -> Result<String, KernelError> {
    if !contract
        .nodes
        .iter()
        .any(|node| node.id == target && node.mutable != Mutability::Locked)
    {
        return Err(violation("LOCKED_TARGET", target).with_ids([target]));
    }
    if target.is_empty() || css.is_empty() || css.encode_utf16().count() > 32_768 {
        return Err(violation("FORBIDDEN_AT_RULE", "Invalid stylesheet size.").with_ids([target]));
    }
    let result = rewrite(target, css).map_err(|error| error.with_ids([target]))?;
    let scope = css_string(target);
    Ok(format!(
        "@layer patch-eu {{\n@scope ([data-eu-id={scope}]) to ([data-eu-mutable=\"LOCKED\"]) {{\n{result}\n}}\n}}"
    ))
}

fn violation(code: &str, detail: &str) -> KernelError {
    KernelError::new(STYLE_PATCH_FORBIDDEN, format!("{code} {detail}"))
}

fn invalid() -> KernelError {
    violation(
        "FORBIDDEN_AT_RULE",
        "Unsupported or invalid stylesheet syntax.",
    )
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum TokenKind {
    Word,
    String,
    Mark(char),
}

#[derive(Debug)]
struct Token<'a> {
    raw: &'a str,
    decoded: String,
    kind: TokenKind,
    space_before: bool,
}

impl Token<'_> {
    fn word(&self, value: &str) -> bool {
        self.kind == TokenKind::Word && self.decoded.eq_ignore_ascii_case(value)
    }

    fn mark(&self, mark: char) -> bool {
        self.kind == TokenKind::Mark(mark)
    }

    fn name(&self) -> Option<&str> {
        matches!(self.kind, TokenKind::Word | TokenKind::String).then_some(self.decoded.as_str())
    }
}

fn css_space(character: char) -> bool {
    matches!(character, ' ' | '\t' | '\r' | '\n' | '\u{c}')
}

fn word_character(character: char) -> bool {
    character.is_ascii_alphanumeric() || matches!(character, '-' | '_') || !character.is_ascii()
}

fn take_character(input: &mut &str) -> Option<char> {
    let character = input.chars().next()?;
    *input = &input[character.len_utf8()..];
    Some(character)
}

// Decode identifier and string escapes before checking their meaning. The original token
// spelling remains available for serializing the scoped rules.
fn escaped(input: &mut &str, quoted: bool) -> Result<Option<char>, KernelError> {
    let first = input.chars().next().ok_or_else(invalid)?;
    if first.is_ascii_hexdigit() {
        let mut digits = 0;
        let mut value = 0;
        while digits < 6 {
            let Some(digit) = input.chars().next().and_then(|ch| ch.to_digit(16)) else {
                break;
            };
            take_character(input);
            digits += 1;
            value = value * 16 + digit;
        }
        if input.chars().next().is_some_and(css_space)
            && take_character(input) == Some('\r')
            && input.starts_with('\n')
        {
            take_character(input);
        }
        return Ok(Some(
            char::from_u32(value)
                .filter(|ch| *ch != '\0')
                .unwrap_or('\u{fffd}'),
        ));
    }
    take_character(input);
    if matches!(first, '\r' | '\n' | '\u{c}') {
        if !quoted {
            return Err(invalid());
        }
        if first == '\r' && input.starts_with('\n') {
            take_character(input);
        }
        return Ok(None);
    }
    Ok(Some(if first == '\0' { '\u{fffd}' } else { first }))
}

fn tokenize(css: &str) -> Result<Vec<Token<'_>>, KernelError> {
    let mut input = css;
    let mut tokens = Vec::new();
    let mut space_before = false;
    while let Some(character) = input.chars().next() {
        if css_space(character) {
            take_character(&mut input);
            space_before = true;
            continue;
        }
        if let Some(comment) = input.strip_prefix("/*") {
            let end = comment.find("*/").ok_or_else(invalid)?;
            input = &comment[end + 2..];
            // Keep a token boundary even when the original comment abuts two tokens.
            space_before = true;
            continue;
        }
        let start = input;
        let mut decoded = String::new();
        let kind = if matches!(character, '"' | '\'') {
            take_character(&mut input);
            loop {
                match take_character(&mut input).ok_or_else(invalid)? {
                    value if value == character => break,
                    '\\' => decoded.extend(escaped(&mut input, true)?),
                    '\r' | '\n' | '\u{c}' | '\0' => return Err(invalid()),
                    value => decoded.push(value),
                }
            }
            TokenKind::String
        } else if character == '\\' || word_character(character) {
            while let Some(front) = input.chars().next() {
                if front == '\\' {
                    take_character(&mut input);
                    decoded.extend(escaped(&mut input, false)?);
                } else if word_character(front) {
                    take_character(&mut input);
                    decoded.push(front);
                } else {
                    break;
                }
            }
            TokenKind::Word
        } else {
            if character.is_control() {
                return Err(invalid());
            }
            take_character(&mut input);
            decoded.push(character);
            TokenKind::Mark(character)
        };
        let raw = &start[..start.len() - input.len()];
        tokens.push(Token {
            raw,
            kind,
            decoded,
            space_before,
        });
        space_before = false;
    }
    Ok(tokens)
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Block {
    Stylesheet,
    Style,
    Keyframes,
    Frame,
}

fn rewrite(target: &str, css: &str) -> Result<String, KernelError> {
    let tokens = tokenize(css)?;
    let text = render(&tokens, false).to_ascii_lowercase();
    check_script_syntax(&text)?;
    for window in tokens.windows(3) {
        if window[0].word("css") && window[1].mark('.') && window[2].word("registerproperty") {
            return Err(violation("FORBIDDEN_AT_RULE", "CSS.registerProperty"));
        }
    }
    let key = serde_json::to_string(&[target, css])?;
    let digest = sha256_hex(key.as_bytes());
    let suffix = &digest[..12];
    let names = tokens
        .windows(3)
        .filter(|tokens| tokens[0].mark('@') && is_keyframes(&tokens[1]))
        .filter_map(|tokens| tokens[2].name())
        .map(|name| (name, format!("{name}_{suffix}")))
        .collect();
    let mut parser = Stylesheet {
        tokens: &tokens,
        next: 0,
        target,
        names,
    };
    parser.block(Block::Stylesheet, 0)
}

fn is_keyframes(token: &Token<'_>) -> bool {
    token.word("keyframes") || token.word("-webkit-keyframes")
}

struct Stylesheet<'a> {
    tokens: &'a [Token<'a>],
    next: usize,
    target: &'a str,
    names: HashMap<&'a str, String>,
}

impl<'a> Stylesheet<'a> {
    fn block(&mut self, block: Block, depth: usize) -> Result<String, KernelError> {
        if depth > 64 {
            return Err(invalid());
        }
        let mut out = String::new();
        loop {
            let (fragment, separator) = self.fragment()?;
            match separator {
                Some('{') => {
                    let (head, inner) = self.rule(fragment, block)?;
                    out.push_str(&head);
                    out.push('{');
                    out.push_str(&self.block(inner, depth + 1)?);
                    out.push('}');
                }
                Some(';') if fragment.is_empty() => {}
                Some(';') if matches!(block, Block::Style | Block::Frame) => {
                    out.push_str(&self.declaration(fragment)?);
                    out.push(';');
                }
                Some('}') if depth > 0 => {
                    if !fragment.is_empty() {
                        if !matches!(block, Block::Style | Block::Frame) {
                            return Err(invalid());
                        }
                        out.push_str(&self.declaration(fragment)?);
                    } else if out.ends_with(';') {
                        out.pop();
                    }
                    return Ok(out);
                }
                None if depth == 0 && fragment.is_empty() => return Ok(out),
                _ => return Err(invalid()),
            }
        }
    }

    fn fragment(&mut self) -> Result<(&'a [Token<'a>], Option<char>), KernelError> {
        let start = self.next;
        let mut delimiters = Vec::new();
        while let Some(token) = self.tokens.get(self.next) {
            let index = self.next;
            self.next += 1;
            match token.kind {
                TokenKind::Mark('(') => delimiters.push(')'),
                TokenKind::Mark('[') => delimiters.push(']'),
                TokenKind::Mark(close @ (')' | ']')) => {
                    if delimiters.pop() != Some(close) {
                        return Err(invalid());
                    }
                }
                TokenKind::Mark(mark @ ('{' | '}' | ';')) if delimiters.is_empty() => {
                    return Ok((&self.tokens[start..index], Some(mark)));
                }
                TokenKind::Mark('{' | '}') => return Err(invalid()),
                _ => {}
            }
        }
        if !delimiters.is_empty() {
            return Err(invalid());
        }
        Ok((&self.tokens[start..], None))
    }

    fn rule(&self, head: &[Token<'_>], parent: Block) -> Result<(String, Block), KernelError> {
        let start = head.first().ok_or_else(invalid)?;
        if parent == Block::Frame {
            return Err(invalid());
        }
        if parent == Block::Keyframes {
            if !head.iter().all(|token| {
                token.word("from")
                    || token.word("to")
                    || token.mark(',')
                    || token.mark('%')
                    || token.mark('.')
                    || token.decoded.bytes().all(|b| b.is_ascii_digit())
            }) {
                return Err(invalid());
            }
            return Ok((render(head, false), Block::Frame));
        }
        if start.mark('@') {
            let name = head
                .get(1)
                .filter(|token| token.kind == TokenKind::Word && !token.space_before)
                .ok_or_else(invalid)?;
            if is_keyframes(name) {
                let key = head
                    .get(2)
                    .filter(|_| head.len() == 3)
                    .and_then(Token::name)
                    .and_then(|name| self.names.get(name))
                    .ok_or_else(invalid)?;
                let key = if head[2].kind == TokenKind::String {
                    css_string(key)
                } else {
                    css_identifier(key)
                };
                return Ok((format!("@{} {key}", name.raw), Block::Keyframes));
            }
            if ["media", "supports", "container", "starting-style"]
                .iter()
                .any(|kind| name.word(kind))
            {
                if name.word("starting-style") != (head.len() == 2) {
                    return Err(invalid());
                }
                check_values(&head[2..])?;
                return Ok((render(head, false), parent));
            }
            return Err(violation(
                "FORBIDDEN_AT_RULE",
                &format!("@{}", name.decoded),
            ));
        }
        audit_selector(head, self.target)?;
        Ok((render(head, true), Block::Style))
    }

    fn declaration(&self, fragment: &[Token<'_>]) -> Result<String, KernelError> {
        let property = fragment
            .first()
            .filter(|token| token.kind == TokenKind::Word)
            .ok_or_else(invalid)?;
        let colon = fragment
            .get(1)
            .filter(|token| token.mark(':'))
            .ok_or_else(|| {
                if fragment.first().is_some_and(|token| token.mark('@')) {
                    violation("FORBIDDEN_AT_RULE", &render(fragment, false))
                } else {
                    invalid()
                }
            })?;
        let property_name = property.decoded.to_ascii_lowercase();
        if property_name.starts_with("--kw-") || property_name.starts_with("--vx-") {
            return Err(violation("FORBIDDEN_SHARED_TOKEN_OVERRIDE", property.raw));
        }
        let value = &fragment[2..];
        if value
            .windows(2)
            .any(|pair| pair[0].mark('!') && pair[1].word("important"))
        {
            return Err(violation("FORBIDDEN_IMPORTANT", property.raw));
        }
        check_values(value)?;
        let animation_property = property_name
            .strip_prefix("-webkit-")
            .unwrap_or(&property_name);
        let lowered = if matches!(animation_property, "animation" | "animation-name") {
            self.animation_value(value, animation_property == "animation")
        } else {
            render(value, false)
        };
        Ok(format!("{}{}{lowered}", property.raw, colon.raw))
    }

    fn animation_value(&self, value: &[Token<'_>], shorthand: bool) -> String {
        let keywords = [
            "none",
            "normal",
            "reverse",
            "alternate",
            "alternate-reverse",
            "forwards",
            "backwards",
            "both",
            "infinite",
            "running",
            "paused",
            "linear",
            "ease",
            "ease-in",
            "ease-out",
            "ease-in-out",
            "step-start",
            "step-end",
            "auto",
            "initial",
            "inherit",
            "unset",
            "revert",
            "revert-layer",
        ];
        let mut used_keywords = Vec::new();
        let mut depth = 0;
        render_with(value, false, |index, token| {
            if token.mark('(') || token.mark('[') {
                depth += 1;
            }
            if token.mark(')') || token.mark(']') {
                depth -= 1;
            }
            if token.mark(',') && depth == 0 {
                used_keywords.clear();
            }
            if depth != 0
                || value
                    .get(index + 1)
                    .is_some_and(|next| next.mark('(') && !next.space_before)
            {
                return None;
            }
            let name = token.name()?;
            if shorthand && token.kind == TokenKind::Word {
                let lower = name.to_ascii_lowercase();
                if keywords.contains(&lower.as_str()) && !used_keywords.contains(&lower) {
                    used_keywords.push(lower);
                    return None;
                }
            }
            self.names.get(name).map(|replacement| {
                if token.kind == TokenKind::String {
                    css_string(replacement)
                } else {
                    css_identifier(replacement)
                }
            })
        })
    }
}

fn audit_selector(tokens: &[Token<'_>], target: &str) -> Result<(), KernelError> {
    if tokens.first().is_none_or(|token| token.mark(','))
        || tokens
            .last()
            .is_some_and(|token| matches!(token.kind, TokenKind::Mark(',' | '>' | '+' | '~' | '|')))
    {
        return Err(invalid());
    }
    let mut index = 0;
    while let Some(token) = tokens.get(index) {
        let previous = index.checked_sub(1).and_then(|index| tokens.get(index));
        if token.mark('[') {
            let ending = tokens[index + 1..]
                .iter()
                .position(|value| value.mark(']'))
                .ok_or_else(invalid)?
                + index
                + 1;
            let attribute = &tokens[index + 1..ending];
            if attribute.iter().any(|token| token.word("data-eu-id"))
                && !(matches!(attribute, [name, equal, value]
                    if name.word("data-eu-id") && equal.mark('=') && value.name() == Some(target)))
            {
                return Err(violation(
                    "FORBIDDEN_GLOBAL_SELECTOR",
                    "EU selector differs from the scoped target.",
                ));
            }
            if attribute.iter().any(|token| token.word("data-eu-mutable")) {
                return Err(violation(
                    "LOCKED_TARGET",
                    "Selectors cannot target mutability markers.",
                ));
            }
            index = ending + 1;
            continue;
        }
        let qualifier = previous.filter(|_| !token.space_before);
        if (token.mark('.') || token.mark('#') || token.mark(':'))
            && !tokens.get(index + 1).is_some_and(|next| {
                !next.space_before
                    && (next.kind == TokenKind::Word || (token.mark(':') && next.mark(':')))
            })
        {
            return Err(invalid());
        }
        let is_class_id_or_pseudo =
            qualifier.is_some_and(|token| token.mark('.') || token.mark('#') || token.mark(':'));
        if ((token.word("html") || token.word("body")) && !is_class_id_or_pseudo)
            || (token.word("root") && qualifier.is_some_and(|token| token.mark(':')))
        {
            return Err(violation("FORBIDDEN_GLOBAL_SELECTOR", token.raw));
        }
        if token.mark('@') {
            return Err(invalid());
        }
        index += 1;
    }
    Ok(())
}

fn check_script_syntax(text: &str) -> Result<(), KernelError> {
    if ["<script", "</style", "javascript:", "expression("]
        .iter()
        .any(|term| text.contains(term))
    {
        return Err(violation(
            "FORBIDDEN_SCRIPT_INJECTION",
            "Script or HTML syntax in stylesheet.",
        ));
    }
    Ok(())
}

fn check_values(tokens: &[Token<'_>]) -> Result<(), KernelError> {
    let mut functions = Vec::new();
    for (index, token) in tokens.iter().enumerate() {
        if token.kind == TokenKind::String {
            let normalized = token.decoded.to_ascii_lowercase();
            check_script_syntax(&normalized)?;
            if functions
                .iter()
                .any(|name| ["url", "image-set", "-webkit-image-set"].contains(name))
            {
                check_url(&token.decoded)?;
            }
        }
        if token.mark('(') {
            let name = index
                .checked_sub(1)
                .and_then(|index| tokens.get(index))
                .filter(|previous| previous.kind == TokenKind::Word && !token.space_before);
            if name.is_some_and(|name| name.word("expression")) {
                return Err(violation("FORBIDDEN_SCRIPT_INJECTION", "expression"));
            }
            if name.is_some_and(|name| name.word("url")) {
                let value = tokens[index + 1..]
                    .iter()
                    .take_while(|token| !token.mark(')'))
                    .map(|token| token.decoded.as_str())
                    .collect::<String>();
                check_url(&value)?;
            }
            let function = ["url", "image-set", "-webkit-image-set"]
                .into_iter()
                .find(|function| name.is_some_and(|token| token.word(function)))
                .unwrap_or_default();
            functions.push(function);
        }
        if token.mark(')') {
            functions.pop();
        }
    }
    Ok(())
}

fn check_url(value: &str) -> Result<(), KernelError> {
    let normalized = value
        .trim()
        .to_ascii_lowercase()
        .replace(['\t', '\r', '\n'], "");
    check_script_syntax(&normalized)?;
    if normalized.starts_with("http:")
        || normalized.starts_with("https:")
        || normalized.starts_with("//")
    {
        return Err(violation("FORBIDDEN_EXTERNAL_URL", value));
    }
    Ok(())
}

fn render(tokens: &[Token<'_>], selector: bool) -> String {
    render_with(tokens, selector, |_, _| None)
}

fn render_with(
    tokens: &[Token<'_>],
    selector: bool,
    mut replacement: impl FnMut(usize, &Token<'_>) -> Option<String>,
) -> String {
    let mut out = String::new();
    let mut previous: Option<&Token<'_>> = None;
    for (index, token) in tokens.iter().enumerate() {
        if let Some(previous) = previous {
            let compact = |token: &Token<'_>| {
                token.mark(',')
                    || token.mark('=')
                    || (selector && matches!(token.kind, TokenKind::Mark('>' | '+' | '~')))
                    || (!selector && token.mark(':'))
            };
            if token.space_before
                && !compact(previous)
                && !compact(token)
                && !previous.mark('(')
                && !previous.mark('[')
                && !token.mark(')')
                && !token.mark(']')
            {
                out.push(' ');
            }
        }
        if let Some(value) = replacement(index, token) {
            out.push_str(&value);
        } else {
            out.push_str(token.raw);
        }
        previous = Some(token);
    }
    out
}

fn css_string(text: &str) -> String {
    let mut out = String::from("\"");
    for character in text.chars() {
        match character {
            '"' | '\\' => {
                out.push('\\');
                out.push(character);
            }
            character if character.is_control() || character == '<' => {
                let _ = write!(out, "\\{:x} ", u32::from(character));
            }
            character => out.push(character),
        }
    }
    out.push('"');
    out
}

fn css_identifier(text: &str) -> String {
    let mut out = String::new();
    for (position, character) in text.chars().enumerate() {
        if word_character(character) && (position > 0 || !character.is_ascii_digit()) {
            out.push(character);
        } else {
            let _ = write!(out, "\\{:x} ", u32::from(character));
        }
    }
    out
}
