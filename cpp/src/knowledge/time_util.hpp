#pragma once

#include <cstdint>
#include <optional>
#include <string>
#include <string_view>

namespace kaiwu::knowledge::detail {

// Parsed RFC 3339 timestamp with exact UTC epoch seconds and normalized fractional digits.
struct Rfc3339Instant {
    int64_t epoch_sec = 0;       // UTC seconds since 1970-01-01T00:00:00Z
    std::string frac_digits;     // Trailing-zero-trimmed fractional digits (empty if none)
    int offset_minutes = 0;      // Original timezone offset in minutes (0 for Z or +00:00/-00:00)

    bool operator==(const Rfc3339Instant& o) const noexcept {
        return epoch_sec == o.epoch_sec && frac_digits == o.frac_digits;
    }
    bool operator!=(const Rfc3339Instant& o) const noexcept { return !(*this == o); }
    bool operator<(const Rfc3339Instant& o) const noexcept {
        if (epoch_sec != o.epoch_sec) return epoch_sec < o.epoch_sec;
        return frac_digits < o.frac_digits;
    }
    bool operator<=(const Rfc3339Instant& o) const noexcept { return !(o < *this); }
    bool operator>(const Rfc3339Instant& o) const noexcept { return o < *this; }
    bool operator>=(const Rfc3339Instant& o) const noexcept { return !(*this < o); }
};

inline bool is_leap_year(int year) noexcept {
    return (year % 4 == 0 && year % 100 != 0) || (year % 400 == 0);
}

inline int days_in_month(int year, int month) noexcept {
    static constexpr int kDays[12] = {31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31};
    if (month < 1 || month > 12) return 0;
    if (month == 2 && is_leap_year(year)) return 29;
    return kDays[month - 1];
}

// Civil date (year, month 1..12, day 1..31) -> days since 1970-01-01 (Howard Hinnant algorithm).
inline int64_t days_from_civil(int64_t y, unsigned m, unsigned d) noexcept {
    y -= (m <= 2) ? 1 : 0;
    const int64_t era = (y >= 0 ? y : y - 399) / 400;
    const unsigned yoe = static_cast<unsigned>(y - era * 400);
    const unsigned doy = (153 * (m + (m > 2 ? -3 : 9)) + 2) / 5 + d - 1;
    const unsigned doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    return era * 146097 + static_cast<int64_t>(doe) - 719468;
}

inline bool parse_digits(std::string_view s, size_t pos, size_t len, int& out) noexcept {
    if (pos + len > s.size()) return false;
    int v = 0;
    for (size_t i = 0; i < len; ++i) {
        char c = s[pos + i];
        if (c < '0' || c > '9') return false;
        v = v * 10 + (c - '0');
    }
    out = v;
    return true;
}

// Strict RFC 3339 parser matching chrono::DateTime::parse_from_rfc3339 (rejecting leap second 60
// when caller checks or accepting only 0..59; chrono accepts 60 as leap, v37 Time rejects 60).
inline std::optional<Rfc3339Instant> parse_rfc3339(std::string_view s) {
    // Minimum: YYYY-MM-DDTHH:MM:SSZ (20 chars)
    if (s.size() < 20) return std::nullopt;
    int year = 0, month = 0, day = 0, hour = 0, minute = 0, second = 0;
    if (!parse_digits(s, 0, 4, year)) return std::nullopt;
    if (s[4] != '-') return std::nullopt;
    if (!parse_digits(s, 5, 2, month)) return std::nullopt;
    if (s[7] != '-') return std::nullopt;
    if (!parse_digits(s, 8, 2, day)) return std::nullopt;
    if (s[10] != 'T' && s[10] != 't' && s[10] != ' ') return std::nullopt;
    if (!parse_digits(s, 11, 2, hour)) return std::nullopt;
    if (s[13] != ':') return std::nullopt;
    if (!parse_digits(s, 14, 2, minute)) return std::nullopt;
    if (s[16] != ':') return std::nullopt;
    if (!parse_digits(s, 17, 2, second)) return std::nullopt;

    if (month < 1 || month > 12) return std::nullopt;
    if (day < 1 || day > days_in_month(year, month)) return std::nullopt;
    if (hour < 0 || hour > 23 || minute < 0 || minute > 59 || second < 0 || second > 59) {
        return std::nullopt;
    }

    size_t pos = 19;
    std::string frac;
    if (pos < s.size() && s[pos] == '.') {
        ++pos;
        size_t start = pos;
        while (pos < s.size() && s[pos] >= '0' && s[pos] <= '9') {
            ++pos;
        }
        if (pos == start) return std::nullopt;
        frac = std::string(s.substr(start, pos - start));
        while (!frac.empty() && frac.back() == '0') {
            frac.pop_back();
        }
    }

    if (pos >= s.size()) return std::nullopt;
    int offset_minutes = 0;
    if (s[pos] == 'Z' || s[pos] == 'z') {
        if (pos + 1 != s.size()) return std::nullopt;
        offset_minutes = 0;
    } else if (s[pos] == '+' || s[pos] == '-') {
        int sign = (s[pos] == '+') ? 1 : -1;
        if (pos + 6 != s.size()) return std::nullopt;
        int oh = 0, om = 0;
        if (!parse_digits(s, pos + 1, 2, oh) || s[pos + 3] != ':' || !parse_digits(s, pos + 4, 2, om)) {
            return std::nullopt;
        }
        if (oh > 23 || om > 59) return std::nullopt;
        offset_minutes = sign * (oh * 60 + om);
    } else {
        return std::nullopt;
    }

    int64_t days = days_from_civil(year, static_cast<unsigned>(month), static_cast<unsigned>(day));
    int64_t sec = days * 86400 + static_cast<int64_t>(hour) * 3600 +
                  static_cast<int64_t>(minute) * 60 + static_cast<int64_t>(second) -
                  static_cast<int64_t>(offset_minutes) * 60;

    Rfc3339Instant out;
    out.epoch_sec = sec;
    out.frac_digits = std::move(frac);
    out.offset_minutes = offset_minutes;
    return out;
}

// Compare (b - a) against a whole-second duration delta_sec (e.g. 30*86400):
// returns <0 if (b-a) < delta_sec, 0 if equal, >0 if (b-a) > delta_sec.
inline int compare_duration_seconds(
    const Rfc3339Instant& a,
    const Rfc3339Instant& b,
    int64_t delta_sec) noexcept {
    Rfc3339Instant shifted = a;
    shifted.epoch_sec += delta_sec;
    if (b < shifted) return -1;
    if (b > shifted) return 1;
    return 0;
}

// Normalize validated UTC time string (strip Z / +00:00 and trailing fractional zeros).
// Matches Rust `instant(&Time)` used in K04, K09, R03, E02, K10.
inline std::string normalize_utc_instant(std::string_view t) {
    if (t.size() >= 6 && t.substr(t.size() - 6) == "+00:00") {
        t.remove_suffix(6);
    } else if (!t.empty() && t.back() == 'Z') {
        t.remove_suffix(1);
    }
    if (t.find('.') != std::string_view::npos) {
        while (!t.empty() && t.back() == '0') {
            t.remove_suffix(1);
        }
        if (!t.empty() && t.back() == '.') {
            t.remove_suffix(1);
        }
    }
    return std::string(t);
}

// UTF-8 decoding helpers matching Rust `char::is_control`, `char::is_alphanumeric`, `chars().count()`.
inline bool decode_utf8_char(std::string_view s, size_t& i, uint32_t& cp) noexcept {
    if (i >= s.size()) return false;
    uint8_t c0 = static_cast<uint8_t>(s[i]);
    if (c0 < 0x80) {
        cp = c0;
        i += 1;
        return true;
    }
    if ((c0 & 0xE0) == 0xC0 && i + 1 < s.size()) {
        uint8_t c1 = static_cast<uint8_t>(s[i + 1]);
        if ((c1 & 0xC0) != 0x80) { cp = 0xFFFD; i += 1; return true; }
        cp = ((c0 & 0x1Fu) << 6) | (c1 & 0x3Fu);
        i += 2;
        return true;
    }
    if ((c0 & 0xF0) == 0xE0 && i + 2 < s.size()) {
        uint8_t c1 = static_cast<uint8_t>(s[i + 1]);
        uint8_t c2 = static_cast<uint8_t>(s[i + 2]);
        if ((c1 & 0xC0) != 0x80 || (c2 & 0xC0) != 0x80) { cp = 0xFFFD; i += 1; return true; }
        cp = ((c0 & 0x0Fu) << 12) | ((c1 & 0x3Fu) << 6) | (c2 & 0x3Fu);
        i += 3;
        return true;
    }
    if ((c0 & 0xF8) == 0xF0 && i + 3 < s.size()) {
        uint8_t c1 = static_cast<uint8_t>(s[i + 1]);
        uint8_t c2 = static_cast<uint8_t>(s[i + 2]);
        uint8_t c3 = static_cast<uint8_t>(s[i + 3]);
        if ((c1 & 0xC0) != 0x80 || (c2 & 0xC0) != 0x80 || (c3 & 0xC0) != 0x80) {
            cp = 0xFFFD; i += 1; return true;
        }
        cp = ((c0 & 0x07u) << 18) | ((c1 & 0x3Fu) << 12) | ((c2 & 0x3Fu) << 6) | (c3 & 0x3Fu);
        i += 4;
        return true;
    }
    cp = 0xFFFD;
    i += 1;
    return true;
}

inline void append_utf8_char(std::string& out, uint32_t cp) {
    if (cp < 0x80) {
        out.push_back(static_cast<char>(cp));
    } else if (cp < 0x800) {
        out.push_back(static_cast<char>(0xC0 | (cp >> 6)));
        out.push_back(static_cast<char>(0x80 | (cp & 0x3F)));
    } else if (cp < 0x10000) {
        out.push_back(static_cast<char>(0xE0 | (cp >> 12)));
        out.push_back(static_cast<char>(0x80 | ((cp >> 6) & 0x3F)));
        out.push_back(static_cast<char>(0x80 | (cp & 0x3F)));
    } else {
        out.push_back(static_cast<char>(0xF0 | (cp >> 18)));
        out.push_back(static_cast<char>(0x80 | ((cp >> 12) & 0x3F)));
        out.push_back(static_cast<char>(0x80 | ((cp >> 6) & 0x3F)));
        out.push_back(static_cast<char>(0x80 | (cp & 0x3F)));
    }
}

inline bool is_unicode_control(uint32_t cp) noexcept {
    return cp <= 0x1F || (cp >= 0x7F && cp <= 0x9F);
}

inline bool is_unicode_whitespace(uint32_t cp) noexcept {
    return cp == 0x20 || (cp >= 0x09 && cp <= 0x0D) || cp == 0x85 || cp == 0xA0 ||
           cp == 0x1680 || (cp >= 0x2000 && cp <= 0x200A) || cp == 0x2028 || cp == 0x2029 ||
           cp == 0x202F || cp == 0x205F || cp == 0x3000;
}

inline bool is_unicode_alphanumeric(uint32_t cp) noexcept {
    if ((cp >= '0' && cp <= '9') || (cp >= 'A' && cp <= 'Z') || (cp >= 'a' && cp <= 'z')) {
        return true;
    }
    if (cp < 0x80) return false;
    // CJK Unified Ideographs, Extensions, Hiragana, Katakana, Hangul, Latin-1/Extended letters, etc.
    if ((cp >= 0x00C0 && cp <= 0x02AF && cp != 0x00D7 && cp != 0x00F7) ||
        (cp >= 0x0370 && cp <= 0x052F) ||
        (cp >= 0x3040 && cp <= 0x309F) ||
        (cp >= 0x30A0 && cp <= 0x30FF) ||
        (cp >= 0x3400 && cp <= 0x4DBF) ||
        (cp >= 0x4E00 && cp <= 0x9FFF) ||
        (cp >= 0xAC00 && cp <= 0xD7AF) ||
        (cp >= 0xF900 && cp <= 0xFAFF) ||
        (cp >= 0x20000 && cp <= 0x2FA1F)) {
        return true;
    }
    return false;
}

inline size_t utf8_char_count(std::string_view s) noexcept {
    size_t count = 0;
    size_t i = 0;
    uint32_t cp = 0;
    while (decode_utf8_char(s, i, cp)) {
        ++count;
    }
    return count;
}

inline size_t utf16_unit_count(std::string_view s) noexcept {
    size_t count = 0;
    size_t i = 0;
    uint32_t cp = 0;
    while (decode_utf8_char(s, i, cp)) {
        count += (cp > 0xFFFF) ? 2 : 1;
    }
    return count;
}

inline bool has_control_char(std::string_view s) noexcept {
    size_t i = 0;
    uint32_t cp = 0;
    while (decode_utf8_char(s, i, cp)) {
        if (is_unicode_control(cp)) return true;
    }
    return false;
}

inline std::string_view trim_unicode(std::string_view s) noexcept {
    // Trim leading
    size_t start = 0;
    while (start < s.size()) {
        size_t next = start;
        uint32_t cp = 0;
        decode_utf8_char(s, next, cp);
        if (!is_unicode_whitespace(cp)) break;
        start = next;
    }
    // Trim trailing
    size_t end = start;
    size_t i = start;
    while (i < s.size()) {
        size_t next = i;
        uint32_t cp = 0;
        decode_utf8_char(s, next, cp);
        if (!is_unicode_whitespace(cp)) {
            end = next;
        }
        i = next;
    }
    return s.substr(start, end - start);
}

inline bool is_lower_hex64(std::string_view s) noexcept {
    if (s.size() != 64) return false;
    for (char c : s) {
        if (!((c >= '0' && c <= '9') || (c >= 'a' && c <= 'f'))) return false;
    }
    return true;
}

} // namespace kaiwu::knowledge::detail
