use std::{cmp::Ordering, fmt::Write, sync::LazyLock};

use regex::Regex;
use serde::Serialize;
use serde_json::{Number, Value};
use sha2::{Digest, Sha256};

use crate::ContractError;

pub fn sha256_hex(bytes: &[u8]) -> String {
    hex::encode(Sha256::digest(bytes))
}

/// Read JSON numbers with the same binary64 rounding as JavaScript's JSON.parse.
///
/// Use this before hashing or verifying persisted JSON. The workspace's default
/// serde_json parser may round a decimal token to an adjacent float, and a Value
/// created that way no longer contains the token needed to recover its precision.
pub fn parse_canonical_json(input: &str) -> Result<Value, ContractError> {
    static NUMBER: LazyLock<Regex> = LazyLock::new(|| {
        Regex::new(r"^-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?")
            .expect("valid JSON number pattern")
    });
    let source = input.as_bytes();
    let mut tagged = Vec::with_capacity(source.len());
    let mut cursor = 0;
    // Store the raw number tokens as strings for Serde's structural parser.
    // Prefixing all input strings, including keys, prevents a marker collision.
    while let Some(&byte) = source.get(cursor) {
        match byte {
            b'"' => {
                tagged.extend_from_slice(b"\"s");
                cursor += 1;
                let content_start = cursor;
                while let Some(&byte) = source.get(cursor) {
                    cursor += 1;
                    match byte {
                        b'"' => break,
                        b'\\' if cursor < source.len() => cursor += 1,
                        _ => {}
                    }
                }
                tagged.extend_from_slice(&source[content_start..cursor]);
            }
            b'-' | b'0'..=b'9' => {
                let number = NUMBER.find(&input[cursor..]).ok_or_else(|| {
                    ContractError::invalid("JSON number", format!("invalid token at byte {cursor}"))
                })?;
                tagged.extend_from_slice(b"\"n");
                tagged.extend_from_slice(number.as_str().as_bytes());
                tagged.push(b'"');
                cursor += number.end();
            }
            _ => {
                tagged.push(byte);
                cursor += 1;
            }
        }
    }
    restore_tagged_values(serde_json::from_slice(&tagged)?)
}

fn restore_tagged_values(value: Value) -> Result<Value, ContractError> {
    match value {
        Value::String(text) => {
            if let Some(number) = text.strip_prefix('n') {
                return parse_binary64(number);
            }
            let text = text
                .strip_prefix('s')
                .ok_or_else(|| ContractError::invalid("JSON string", "invalid input token"))?;
            Ok(Value::String(text.into()))
        }
        Value::Array(items) => items.into_iter().map(restore_tagged_values).collect(),
        Value::Object(entries) => {
            let entries = entries
                .into_iter()
                .map(|(key, value)| {
                    let key = key.strip_prefix('s').ok_or_else(|| {
                        ContractError::invalid("JSON object", "keys must be strings")
                    })?;
                    Ok((key.into(), restore_tagged_values(value)?))
                })
                .collect::<Result<_, ContractError>>()?;
            Ok(Value::Object(entries))
        }
        other => Ok(other),
    }
}

fn parse_binary64(token: &str) -> Result<Value, ContractError> {
    let number: f64 = token.parse().map_err(|error: std::num::ParseFloatError| {
        ContractError::invalid("JSON number", error.to_string())
    })?;
    // Keep the integer representation for schema fields such as counts and
    // dimensions, even when the input used a decimal point or exponent.
    if number.fract() == 0.0 {
        if number >= 0.0 && number < u64::MAX as f64 {
            return Ok(Value::from(number as u64));
        }
        if number < 0.0 && number >= i64::MIN as f64 {
            return Ok(Value::from(number as i64));
        }
    }
    Ok(Value::from(number))
}

pub fn canonical_json(value: &Value) -> String {
    let mut out = String::new();
    write_value(value, &mut out);
    out
}

pub fn hash_canonical<T: Serialize>(value: &T) -> Result<String, ContractError> {
    Ok(hash_canonical_value(&serde_json::to_value(value)?))
}

pub fn hash_canonical_value(value: &Value) -> String {
    format!("sha256:{}", sha256_hex(canonical_json(value).as_bytes()))
}

pub(crate) fn utf16_cmp(left: &str, right: &str) -> Ordering {
    left.encode_utf16().cmp(right.encode_utf16())
}

fn write_value(value: &Value, out: &mut String) {
    match value {
        Value::Null => out.push_str("null"),
        Value::Bool(true) => out.push_str("true"),
        Value::Bool(false) => out.push_str("false"),
        Value::Number(number) => write_number(number, out),
        Value::String(text) => write_string(text, out),
        Value::Array(items) => {
            out.push('[');
            for (index, item) in items.iter().enumerate() {
                if index != 0 {
                    out.push(',');
                }
                write_value(item, out);
            }
            out.push(']');
        }
        Value::Object(map) => {
            let mut entries: Vec<_> = map.iter().collect();
            entries.sort_unstable_by(|(left, _), (right, _)| utf16_cmp(left, right));
            out.push('{');
            for (index, (key, item)) in entries.into_iter().enumerate() {
                if index != 0 {
                    out.push(',');
                }
                write_string(key, out);
                out.push(':');
                write_value(item, out);
            }
            out.push('}');
        }
    }
}

fn write_string(value: &str, out: &mut String) {
    out.push_str(&serde_json::to_string(value).expect("serializing a JSON string cannot fail"));
}

fn write_number(number: &Number, out: &mut String) {
    // JavaScript uses binary64 for integer tokens too, including those beyond 2^53.
    let Some(value) = number.as_f64() else {
        out.push_str("null");
        return;
    };
    if value == 0.0 {
        out.push('0');
        return;
    }
    if value.is_sign_negative() {
        out.push('-');
    }

    // Ryu provides the shortest round-tripping digits. Apply ECMAScript's
    // choice of decimal position and exponent independently of Ryu's formatting.
    let mut buffer = ryu::Buffer::new();
    let shortest = buffer.format_finite(value.abs());
    let (mantissa, exponent) = shortest.split_once('e').map_or((shortest, 0), |(m, e)| {
        (m, e.parse::<i32>().expect("Ryu exponent is an integer"))
    });
    let (whole, fraction) = mantissa.split_once('.').unwrap_or((mantissa, ""));
    let digits = format!("{whole}{fraction}");
    let significant = digits.trim_start_matches('0');
    let leading_zeros = digits.len() - significant.len();
    let digits = significant.trim_end_matches('0');
    let decimal = whole.len() as i32 + exponent - leading_zeros as i32;

    match decimal {
        1..=21 => {
            let dot = decimal as usize;
            if dot >= digits.len() {
                out.push_str(digits);
                out.extend(std::iter::repeat_n('0', dot - digits.len()));
            } else {
                out.push_str(&digits[..dot]);
                out.push('.');
                out.push_str(&digits[dot..]);
            }
        }
        -5..=0 => {
            out.push_str("0.");
            out.extend(std::iter::repeat_n('0', (-decimal) as usize));
            out.push_str(digits);
        }
        _ => {
            out.push_str(&digits[..1]);
            if digits.len() > 1 {
                out.push('.');
                out.push_str(&digits[1..]);
            }
            write!(out, "e{:+}", decimal - 1).expect("writing to a String cannot fail");
        }
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    #[test]
    fn canonical_numbers_match_v8_at_precision_and_exponent_boundaries() {
        let cases = [
            (json!(-0.0), "0"),
            (json!(1.0), "1"),
            (json!(1e-6), "0.000001"),
            (json!(1e-7), "1e-7"),
            (json!(1e20), "100000000000000000000"),
            (json!(1e21), "1e+21"),
            (json!(9.999_999_999_999_997e20), "999999999999999700000"),
            (json!(1_000_000_000_000_000_128.0), "1000000000000000100"),
            (json!(0.30000000000000004), "0.30000000000000004"),
            (json!(f64::from_bits(1)), "5e-324"),
            (json!(f64::MAX), "1.7976931348623157e+308"),
            (json!(u64::MAX), "18446744073709552000"),
            (json!(-9_007_199_254_740_993i64), "-9007199254740992"),
        ];
        for (value, expected) in cases {
            assert_eq!(canonical_json(&value), expected, "{value}");
        }
    }

    #[test]
    fn canonical_numbers_match_a_v8_reference_digest() {
        let mut bits = 0x7ecc_aaef_2106_2f01u64;
        let numbers: Vec<_> = (0..16_384)
            .filter_map(|_| {
                bits ^= bits << 13;
                bits ^= bits >> 7;
                bits ^= bits << 17;
                Number::from_f64(f64::from_bits(bits)).map(Value::Number)
            })
            .collect();
        assert_eq!(numbers.len(), 16_374);
        // Reference from Node's JSON.stringify over the same binary64 inputs.
        assert_eq!(
            hash_canonical_value(&Value::Array(numbers)),
            "sha256:5b16733c2bb0687624190c3fb48ed637616b5a62e290cb40c002fc97ca02ffd3"
        );
    }

    #[test]
    fn canonical_objects_follow_utf16_and_arrays_keep_their_order() {
        let value = json!({ "\u{e000}": 2, "😀": [true, null, {"\n": "\u{2028}", "a": -0.0}] });
        assert_eq!(
            canonical_json(&value),
            "{\"😀\":[true,null,{\"\\n\":\"\u{2028}\",\"a\":0}],\"\u{e000}\":2}"
        );
    }

    #[test]
    fn parsing_preserves_precise_decimal_tokens_and_literal_marker_strings() {
        let input = r#"{"ratio":0.11255924170616113,"a":"n123","b":"the \"number\" 1.1e4","c":[1.0,1e2,-0,1e400],"123":0,"\u0073":1}"#;
        let expected = r#"{"123":0,"a":"n123","b":"the \"number\" 1.1e4","c":[1,100,0,null],"ratio":0.11255924170616113,"s":1}"#;
        assert_eq!(
            canonical_json(&parse_canonical_json(input).unwrap()),
            expected
        );
        for malformed in [
            "{1:true}",
            "[01]",
            "[1e]",
            "[1.]",
            "[-.1]",
            "[1true]",
            "\"unclosed",
        ] {
            assert!(parse_canonical_json(malformed).is_err(), "{malformed}");
        }
    }
}
