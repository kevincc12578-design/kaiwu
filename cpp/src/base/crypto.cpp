#include "base/crypto.hpp"

#include <windows.h>
#include <bcrypt.h>

#include <algorithm>
#include <array>
#include <cstring>
#include <stdexcept>

namespace kaiwu::base {

namespace {

template <size_t N>
std::array<uint8_t, N> cng_hash(LPCWSTR alg_id, const uint8_t* data, size_t len) {
    BCRYPT_ALG_HANDLE hAlg = nullptr;
    BCRYPT_HASH_HANDLE hHash = nullptr;
    std::array<uint8_t, N> digest{};

    NTSTATUS st = BCryptOpenAlgorithmProvider(&hAlg, alg_id, nullptr, 0);
    if (st < 0) throw std::runtime_error("BCryptOpenAlgorithmProvider failed");

    DWORD obj_len = 0;
    DWORD cb = 0;
    st = BCryptGetProperty(hAlg, BCRYPT_OBJECT_LENGTH, reinterpret_cast<PUCHAR>(&obj_len), sizeof(obj_len), &cb, 0);
    if (st < 0) {
        BCryptCloseAlgorithmProvider(hAlg, 0);
        throw std::runtime_error("BCryptGetProperty(OBJECT_LENGTH) failed");
    }

    std::vector<uint8_t> hash_obj(obj_len);
    st = BCryptCreateHash(hAlg, &hHash, hash_obj.data(), obj_len, nullptr, 0, 0);
    if (st < 0) {
        BCryptCloseAlgorithmProvider(hAlg, 0);
        throw std::runtime_error("BCryptCreateHash failed");
    }

    if (len > 0 && data != nullptr) {
        size_t offset = 0;
        while (offset < len) {
            ULONG chunk = static_cast<ULONG>(std::min<size_t>(len - offset, 0x40000000u));
            st = BCryptHashData(hHash, const_cast<PUCHAR>(data + offset), chunk, 0);
            if (st < 0) {
                BCryptDestroyHash(hHash);
                BCryptCloseAlgorithmProvider(hAlg, 0);
                throw std::runtime_error("BCryptHashData failed");
            }
            offset += chunk;
        }
    }

    st = BCryptFinishHash(hHash, digest.data(), static_cast<ULONG>(N), 0);
    BCryptDestroyHash(hHash);
    BCryptCloseAlgorithmProvider(hAlg, 0);
    if (st < 0) throw std::runtime_error("BCryptFinishHash failed");
    return digest;
}

class Sha512Hasher {
public:
    Sha512Hasher() {
        NTSTATUS st = BCryptOpenAlgorithmProvider(&alg_, BCRYPT_SHA512_ALGORITHM, nullptr, 0);
        if (st < 0) throw std::runtime_error("BCryptOpenAlgorithmProvider(SHA512) failed");
        DWORD obj_len = 0;
        DWORD cb = 0;
        st = BCryptGetProperty(alg_, BCRYPT_OBJECT_LENGTH, reinterpret_cast<PUCHAR>(&obj_len), sizeof(obj_len), &cb, 0);
        if (st < 0) {
            BCryptCloseAlgorithmProvider(alg_, 0);
            throw std::runtime_error("BCryptGetProperty(SHA512) failed");
        }
        obj_.resize(obj_len);
        st = BCryptCreateHash(alg_, &hash_, obj_.data(), obj_len, nullptr, 0, 0);
        if (st < 0) {
            BCryptCloseAlgorithmProvider(alg_, 0);
            throw std::runtime_error("BCryptCreateHash(SHA512) failed");
        }
    }

    ~Sha512Hasher() {
        if (hash_) BCryptDestroyHash(hash_);
        if (alg_) BCryptCloseAlgorithmProvider(alg_, 0);
    }

    void update(const uint8_t* data, size_t len) {
        size_t offset = 0;
        while (offset < len) {
            ULONG chunk = static_cast<ULONG>(std::min<size_t>(len - offset, 0x40000000u));
            NTSTATUS st = BCryptHashData(hash_, const_cast<PUCHAR>(data + offset), chunk, 0);
            if (st < 0) throw std::runtime_error("BCryptHashData(SHA512) failed");
            offset += chunk;
        }
    }

    Sha512Digest finish() {
        Sha512Digest out{};
        NTSTATUS st = BCryptFinishHash(hash_, out.data(), static_cast<ULONG>(out.size()), 0);
        if (st < 0) throw std::runtime_error("BCryptFinishHash(SHA512) failed");
        return out;
    }

private:
    BCRYPT_ALG_HANDLE alg_ = nullptr;
    BCRYPT_HASH_HANDLE hash_ = nullptr;
    std::vector<uint8_t> obj_;
};

// ============================================================================
// Pure C++20 RFC 8032 Ed25519 (GF(2^255 - 19) 16-limb TweetNaCl/Ref10 arithmetic)
// ============================================================================

using gf = int64_t[16];

constexpr gf kGf0 = {0};
constexpr gf kGf1 = {1};
constexpr gf kD = {
    0x78a3, 0x1359, 0x4dca, 0x75eb, 0xd8ab, 0x4141, 0x0a4d, 0x0070,
    0xe898, 0x7779, 0x4079, 0x8cc7, 0xfe73, 0x2b6f, 0x6cee, 0x5203};
constexpr gf kD2 = {
    0xf159, 0x26b2, 0x9b94, 0xebd6, 0xb156, 0x8283, 0x149a, 0x00e0,
    0xd130, 0xeef3, 0x80f2, 0x198e, 0xfce7, 0x56df, 0xd9dc, 0x2406};
constexpr gf kBaseX = {
    0xd51a, 0x8f25, 0x2d60, 0xc956, 0xa7b2, 0x9525, 0xc760, 0x692c,
    0xdc5c, 0xfdd6, 0xe231, 0xc0a4, 0x53fe, 0xcd6e, 0x36d3, 0x2169};
constexpr gf kBaseY = {
    0x6658, 0x6666, 0x6666, 0x6666, 0x6666, 0x6666, 0x6666, 0x6666,
    0x6666, 0x6666, 0x6666, 0x6666, 0x6666, 0x6666, 0x6666, 0x6666};
constexpr gf kSqrtM1 = {
    0xa0b0, 0x4a0e, 0x1b27, 0xc4ee, 0xe478, 0xad2f, 0x1806, 0x2f43,
    0xd7a7, 0x3dfb, 0x0099, 0x2b4d, 0xdf0b, 0x4fc1, 0x2480, 0x2b83};

constexpr uint8_t kOrderL[32] = {
    0xed, 0xd3, 0xf5, 0x5c, 0x1a, 0x63, 0x12, 0x58,
    0xd6, 0x9c, 0xf7, 0xa2, 0xde, 0xf9, 0xde, 0x14,
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x10};

constexpr uint8_t kFieldP[32] = {
    0xed, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff,
    0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff,
    0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff,
    0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x7f};

inline void set25519(gf r, const gf a) {
    for (int i = 0; i < 16; ++i) r[i] = a[i];
}

inline void car25519(gf o) {
    for (int i = 0; i < 16; ++i) {
        o[i] += (1LL << 16);
        int64_t c = o[i] >> 16;
        if (i < 15) {
            o[i + 1] += c - 1;
        } else {
            o[0] += 38 * (c - 1);
        }
        o[i] -= c << 16;
    }
}

inline void sel25519(gf p, gf q, int b) {
    int64_t c = ~(static_cast<int64_t>(b) - 1);
    for (int i = 0; i < 16; ++i) {
        int64_t t = c & (p[i] ^ q[i]);
        p[i] ^= t;
        q[i] ^= t;
    }
}

inline void pack25519(uint8_t o[32], const gf n) {
    gf m, t;
    for (int i = 0; i < 16; ++i) t[i] = n[i];
    car25519(t);
    car25519(t);
    car25519(t);
    for (int j = 0; j < 2; ++j) {
        m[0] = t[0] - 0xffed;
        for (int i = 1; i < 15; ++i) {
            m[i] = t[i] - 0xffff - ((m[i - 1] >> 16) & 1);
            m[i - 1] &= 0xffff;
        }
        m[15] = t[15] - 0x7fff - ((m[14] >> 16) & 1);
        int b = static_cast<int>((m[15] >> 16) & 1);
        m[14] &= 0xffff;
        sel25519(t, m, 1 - b);
    }
    for (int i = 0; i < 16; ++i) {
        o[2 * i] = static_cast<uint8_t>(t[i] & 0xff);
        o[2 * i + 1] = static_cast<uint8_t>((t[i] >> 8) & 0xff);
    }
}

inline int neq25519(const gf a, const gf b) {
    uint8_t c[32], d[32];
    pack25519(c, a);
    pack25519(d, b);
    uint8_t diff = 0;
    for (int i = 0; i < 32; ++i) diff |= static_cast<uint8_t>(c[i] ^ d[i]);
    return diff != 0 ? 1 : 0;
}

inline uint8_t par25519(const gf a) {
    uint8_t d[32];
    pack25519(d, a);
    return static_cast<uint8_t>(d[0] & 1);
}

inline void unpack25519(gf o, const uint8_t n[32]) {
    for (int i = 0; i < 16; ++i) {
        o[i] = static_cast<int64_t>(n[2 * i]) + (static_cast<int64_t>(n[2 * i + 1]) << 8);
    }
    o[15] &= 0x7fff;
}

inline void gf_add(gf o, const gf a, const gf b) {
    for (int i = 0; i < 16; ++i) o[i] = a[i] + b[i];
}

inline void gf_sub(gf o, const gf a, const gf b) {
    for (int i = 0; i < 16; ++i) o[i] = a[i] - b[i];
}

inline void gf_mul(gf o, const gf a, const gf b) {
    int64_t t[31]{};
    for (int i = 0; i < 16; ++i) {
        for (int j = 0; j < 16; ++j) {
            t[i + j] += a[i] * b[j];
        }
    }
    for (int i = 0; i < 15; ++i) {
        t[i] += 38 * t[i + 16];
    }
    for (int i = 0; i < 16; ++i) o[i] = t[i];
    car25519(o);
    car25519(o);
}

inline void gf_sq(gf o, const gf a) {
    gf_mul(o, a, a);
}

inline void inv25519(gf o, const gf i) {
    gf c;
    set25519(c, i);
    for (int a = 253; a >= 0; --a) {
        gf_sq(c, c);
        if (a != 2 && a != 4) gf_mul(c, c, i);
    }
    set25519(o, c);
}

inline void pow2523(gf o, const gf i) {
    gf c;
    set25519(c, i);
    for (int a = 250; a >= 0; --a) {
        gf_sq(c, c);
        if (a != 1) gf_mul(c, c, i);
    }
    set25519(o, c);
}

// Extended twisted Edwards coordinates: (X, Y, Z, T)
struct PointExt {
    gf x{};
    gf y{};
    gf z{};
    gf t{};
};

void point_identity(PointExt& p) {
    set25519(p.x, kGf0);
    set25519(p.y, kGf1);
    set25519(p.z, kGf1);
    set25519(p.t, kGf0);
}

void point_add(PointExt& p, const PointExt& q) {
    gf a, b, c, d, t, e, f, g, h;
    gf_sub(a, p.y, p.x);
    gf_sub(t, q.y, q.x);
    gf_mul(a, a, t);
    gf_add(b, p.x, p.y);
    gf_add(t, q.x, q.y);
    gf_mul(b, b, t);
    gf_mul(c, p.t, q.t);
    gf_mul(c, c, kD2);
    gf_mul(d, p.z, q.z);
    gf_add(d, d, d);
    gf_sub(e, b, a);
    gf_sub(f, d, c);
    gf_add(g, d, c);
    gf_add(h, b, a);

    gf_mul(p.x, e, f);
    gf_mul(p.y, h, g);
    gf_mul(p.z, g, f);
    gf_mul(p.t, e, h);
}

void point_cswap(PointExt& p, PointExt& q, int b) {
    sel25519(p.x, q.x, b);
    sel25519(p.y, q.y, b);
    sel25519(p.z, q.z, b);
    sel25519(p.t, q.t, b);
}

void point_pack(uint8_t r[32], const PointExt& p) {
    gf tx, ty, zi;
    inv25519(zi, p.z);
    gf_mul(tx, p.x, zi);
    gf_mul(ty, p.y, zi);
    pack25519(r, ty);
    r[31] ^= static_cast<uint8_t>(par25519(tx) << 7);
}

void scalarmult(PointExt& p, const PointExt& q_in, const uint8_t s[32]) {
    PointExt q = q_in;
    point_identity(p);
    for (int i = 255; i >= 0; --i) {
        int b = (s[i / 8] >> (i & 7)) & 1;
        point_cswap(p, q, b);
        point_add(q, p);
        point_add(p, p);
        point_cswap(p, q, b);
    }
}

void scalarbase(PointExt& p, const uint8_t s[32]) {
    PointExt base;
    set25519(base.x, kBaseX);
    set25519(base.y, kBaseY);
    set25519(base.z, kGf1);
    gf_mul(base.t, kBaseX, kBaseY);
    scalarmult(p, base, s);
}

bool le256_less_than(const uint8_t a[32], const uint8_t b[32]) {
    for (int i = 31; i >= 0; --i) {
        if (a[i] < b[i]) return true;
        if (a[i] > b[i]) return false;
    }
    return false;
}

bool point_unpack_neg(PointExt& r, const uint8_t p[32]) {
    // Reject non-canonical y >= 2^255 - 19 per RFC 8032 Section 5.1.3.
    uint8_t y_bytes[32];
    std::memcpy(y_bytes, p, 32);
    uint8_t sign_bit = static_cast<uint8_t>(y_bytes[31] >> 7);
    y_bytes[31] &= 0x7f;
    if (!le256_less_than(y_bytes, kFieldP)) {
        return false;
    }

    gf t, chk, num, den, den2, den4, den6;
    set25519(r.z, kGf1);
    unpack25519(r.y, p);
    gf_sq(num, r.y);
    gf_mul(den, num, kD);
    gf_sub(num, num, r.z); // u = y^2 - 1
    gf_add(den, r.z, den); // v = d*y^2 + 1

    gf_sq(den2, den);
    gf_sq(den4, den2);
    gf_mul(den6, den4, den2);
    gf_mul(t, den6, num);
    gf_mul(t, t, den); // u * v^7

    pow2523(t, t);
    gf_mul(t, t, num);
    gf_mul(t, t, den);
    gf_mul(t, t, den);
    gf_mul(r.x, t, den); // x = u * v^3 * (u * v^7)^((p-5)/8)

    gf_sq(chk, r.x);
    gf_mul(chk, chk, den);
    if (neq25519(chk, num)) {
        gf_mul(r.x, r.x, kSqrtM1);
    }

    gf_sq(chk, r.x);
    gf_mul(chk, chk, den);
    if (neq25519(chk, num)) {
        return false;
    }

    // If x == 0 and sign_bit == 1, RFC 8032 decoding fails.
    if (neq25519(r.x, kGf0) == 0 && sign_bit != 0) {
        return false;
    }

    if (par25519(r.x) == sign_bit) {
        gf_sub(r.x, kGf0, r.x);
    }
    // Now r.x has the OPPOSITE sign of the encoded point -> (-x, y), which is -A!
    // Wait: double check!
    // If encoded point A has parity(x_A) == sign_bit:
    //   Case 1: par25519(r.x) == sign_bit -> we negate r.x so r.x = -x_A.
    //   Case 2: par25519(r.x) != sign_bit -> r.x is already -x_A (since x_A != 0, parity(-x_A) = 1 - parity(x_A)).
    //   Case 3: x == 0 -> sign_bit == 0 -> -x_A == 0 == r.x.
    // Therefore r is always exact -A!
    gf_mul(r.t, r.x, r.y);
    return true;
}

void modL(uint8_t r[32], int64_t x[64]) {
    for (int i = 63; i >= 32; --i) {
        int64_t carry = 0;
        int j = i - 32;
        int k = i - 12;
        for (; j < k; ++j) {
            x[j] += carry - 16 * x[i] * static_cast<int64_t>(kOrderL[j - (i - 32)]);
            carry = (x[j] + 128) >> 8;
            x[j] -= carry * 256;
        }
        x[j] += carry;
        x[i] = 0;
    }
    int64_t carry = 0;
    for (int j = 0; j < 32; ++j) {
        x[j] += carry - (x[31] >> 4) * static_cast<int64_t>(kOrderL[j]);
        carry = x[j] >> 8;
        x[j] &= 255;
    }
    for (int j = 0; j < 32; ++j) {
        x[j] -= carry * static_cast<int64_t>(kOrderL[j]);
    }
    for (int i = 0; i < 32; ++i) {
        x[i + 1] += x[i] >> 8;
        r[i] = static_cast<uint8_t>(x[i] & 255);
    }
}

void reduce64_modL(uint8_t out[32], const uint8_t in[64]) {
    int64_t x[64];
    for (int i = 0; i < 64; ++i) x[i] = in[i];
    modL(out, x);
}

// --- PEM helpers ---

std::string wrap_pem(std::string_view label, const Bytes& der) {
    std::string b64 = base64_encode(der);
    std::string out;
    out.reserve(label.size() * 2 + b64.size() + 64);
    out += "-----BEGIN ";
    out += label;
    out += "-----\n";
    for (size_t pos = 0; pos < b64.size(); pos += 64) {
        out += b64.substr(pos, std::min<size_t>(64, b64.size() - pos));
        out.push_back('\n');
    }
    out += "-----END ";
    out += label;
    out += "-----\n";
    return out;
}

std::optional<Bytes> unwrap_pem(
    std::string_view pem,
    std::string_view expected_label,
    std::string* error_out) {
    std::string begin_marker = "-----BEGIN " + std::string(expected_label) + "-----";
    std::string end_marker = "-----END " + std::string(expected_label) + "-----";

    size_t bpos = pem.find(begin_marker);
    if (bpos == std::string_view::npos) {
        if (error_out) *error_out = "Missing PEM header: " + begin_marker;
        return std::nullopt;
    }
    size_t body_start = bpos + begin_marker.size();
    while (body_start < pem.size() && (pem[body_start] == '\r' || pem[body_start] == '\n' || pem[body_start] == ' ')) {
        ++body_start;
    }
    size_t epos = pem.find(end_marker, body_start);
    if (epos == std::string_view::npos) {
        if (error_out) *error_out = "Missing PEM footer: " + end_marker;
        return std::nullopt;
    }

    std::string cleaned;
    cleaned.reserve(epos - body_start);
    for (size_t i = body_start; i < epos; ++i) {
        char c = pem[i];
        if (c == '\r' || c == '\n' || c == ' ' || c == '\t') continue;
        cleaned.push_back(c);
    }
    auto decoded = base64_decode(cleaned, true);
    if (!decoded) {
        if (error_out) *error_out = "Invalid base64 in PEM body";
        return std::nullopt;
    }
    return decoded;
}

// RFC 8410 DER prefixes for Ed25519 (OID 1.3.101.112 = 06 03 2b 65 70)
constexpr uint8_t kSpkiPrefix[12] = {
    0x30, 0x2a,
    0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70,
    0x03, 0x21, 0x00};

constexpr uint8_t kPkcs8V0Prefix[16] = {
    0x30, 0x2e,
    0x02, 0x01, 0x00,
    0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70,
    0x04, 0x22, 0x04, 0x20};

constexpr uint8_t kPkcs8V1Prefix[16] = {
    0x30, 0x53,
    0x02, 0x01, 0x01,
    0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70,
    0x04, 0x22, 0x04, 0x20};

constexpr uint8_t kPkcs8V1PubTag[3] = {0x81, 0x21, 0x00};

} // namespace

// --- Hashes & CSPRNG ---

Sha256Digest sha256(const uint8_t* data, size_t len) {
    return cng_hash<32>(BCRYPT_SHA256_ALGORITHM, data, len);
}

Sha256Digest sha256(std::string_view data) {
    return sha256(reinterpret_cast<const uint8_t*>(data.data()), data.size());
}

Sha256Digest sha256(const Bytes& data) {
    return sha256(data.data(), data.size());
}

std::string sha256_hex(const uint8_t* data, size_t len) {
    auto d = sha256(data, len);
    return hex_encode(d.data(), d.size());
}

std::string sha256_hex(std::string_view data) {
    return sha256_hex(reinterpret_cast<const uint8_t*>(data.data()), data.size());
}

std::string sha256_hex(const Bytes& data) {
    return sha256_hex(data.data(), data.size());
}

std::string sha256_prefixed(std::string_view data) {
    return "sha256:" + sha256_hex(data);
}

Sha1Digest sha1(const uint8_t* data, size_t len) {
    return cng_hash<20>(BCRYPT_SHA1_ALGORITHM, data, len);
}

Sha1Digest sha1(std::string_view data) {
    return sha1(reinterpret_cast<const uint8_t*>(data.data()), data.size());
}

std::string sha1_hex(std::string_view data) {
    auto d = sha1(data);
    return hex_encode(d.data(), d.size());
}

Sha512Digest sha512(const uint8_t* data, size_t len) {
    return cng_hash<64>(BCRYPT_SHA512_ALGORITHM, data, len);
}

Sha512Digest sha512(std::string_view data) {
    return sha512(reinterpret_cast<const uint8_t*>(data.data()), data.size());
}

bool random_bytes(uint8_t* out, size_t len) {
    if (len == 0) return true;
    NTSTATUS st = BCryptGenRandom(
        nullptr, out, static_cast<ULONG>(len), BCRYPT_USE_SYSTEM_PREFERRED_RNG);
    return st >= 0;
}

Bytes random_bytes(size_t len) {
    Bytes out(len);
    if (!random_bytes(out.data(), len)) {
        throw std::runtime_error("BCryptGenRandom failed");
    }
    return out;
}

std::string uuid_v4() {
    uint8_t b[16]{};
    if (!random_bytes(b, sizeof(b))) {
        throw std::runtime_error("BCryptGenRandom failed for uuid_v4");
    }
    b[6] = static_cast<uint8_t>((b[6] & 0x0F) | 0x40);
    b[8] = static_cast<uint8_t>((b[8] & 0x3F) | 0x80);
    static constexpr char kHex[] = "0123456789abcdef";
    std::string out;
    out.reserve(36);
    for (int i = 0; i < 16; ++i) {
        if (i == 4 || i == 6 || i == 8 || i == 10) out.push_back('-');
        out.push_back(kHex[b[i] >> 4]);
        out.push_back(kHex[b[i] & 0x0F]);
    }
    return out;
}

// --- Hex / Base64 / Base64URL ---

std::string hex_encode(const uint8_t* data, size_t len) {
    static constexpr char kHex[] = "0123456789abcdef";
    std::string out;
    out.reserve(len * 2);
    for (size_t i = 0; i < len; ++i) {
        out.push_back(kHex[data[i] >> 4]);
        out.push_back(kHex[data[i] & 0x0F]);
    }
    return out;
}

std::string hex_encode(const Bytes& data) {
    return hex_encode(data.data(), data.size());
}

std::optional<Bytes> hex_decode(std::string_view hex) {
    if ((hex.size() & 1u) != 0) return std::nullopt;
    auto nibble = [](char c) -> int {
        if (c >= '0' && c <= '9') return c - '0';
        if (c >= 'a' && c <= 'f') return 10 + (c - 'a');
        if (c >= 'A' && c <= 'F') return 10 + (c - 'A');
        return -1;
    };
    Bytes out;
    out.reserve(hex.size() / 2);
    for (size_t i = 0; i < hex.size(); i += 2) {
        int hi = nibble(hex[i]);
        int lo = nibble(hex[i + 1]);
        if (hi < 0 || lo < 0) return std::nullopt;
        out.push_back(static_cast<uint8_t>((hi << 4) | lo));
    }
    return out;
}

namespace {

std::string b64_encode_impl(const uint8_t* data, size_t len, const char* alphabet, bool pad) {
    std::string out;
    out.reserve(((len + 2) / 3) * 4);
    size_t i = 0;
    while (i + 3 <= len) {
        uint32_t v = (static_cast<uint32_t>(data[i]) << 16) |
                     (static_cast<uint32_t>(data[i + 1]) << 8) |
                     static_cast<uint32_t>(data[i + 2]);
        out.push_back(alphabet[(v >> 18) & 0x3F]);
        out.push_back(alphabet[(v >> 12) & 0x3F]);
        out.push_back(alphabet[(v >> 6) & 0x3F]);
        out.push_back(alphabet[v & 0x3F]);
        i += 3;
    }
    size_t rem = len - i;
    if (rem == 1) {
        uint32_t v = static_cast<uint32_t>(data[i]) << 16;
        out.push_back(alphabet[(v >> 18) & 0x3F]);
        out.push_back(alphabet[(v >> 12) & 0x3F]);
        if (pad) {
            out.push_back('=');
            out.push_back('=');
        }
    } else if (rem == 2) {
        uint32_t v = (static_cast<uint32_t>(data[i]) << 16) |
                     (static_cast<uint32_t>(data[i + 1]) << 8);
        out.push_back(alphabet[(v >> 18) & 0x3F]);
        out.push_back(alphabet[(v >> 12) & 0x3F]);
        out.push_back(alphabet[(v >> 6) & 0x3F]);
        if (pad) out.push_back('=');
    }
    return out;
}

int b64_char_val(char c, bool url_safe) {
    if (c >= 'A' && c <= 'Z') return c - 'A';
    if (c >= 'a' && c <= 'z') return 26 + (c - 'a');
    if (c >= '0' && c <= '9') return 52 + (c - '0');
    if (url_safe) {
        if (c == '-') return 62;
        if (c == '_') return 63;
    } else {
        if (c == '+') return 62;
        if (c == '/') return 63;
    }
    return -1;
}

} // namespace

std::string base64_encode(const uint8_t* data, size_t len) {
    static constexpr char kStd[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    return b64_encode_impl(data, len, kStd, true);
}

std::string base64_encode(std::string_view data) {
    return base64_encode(reinterpret_cast<const uint8_t*>(data.data()), data.size());
}

std::string base64_encode(const Bytes& data) {
    return base64_encode(data.data(), data.size());
}

std::optional<Bytes> base64_decode(std::string_view b64, bool strict) {
    std::string cleaned;
    cleaned.reserve(b64.size());
    for (char c : b64) {
        if (!strict && (c == '\r' || c == '\n' || c == ' ' || c == '\t')) continue;
        cleaned.push_back(c);
    }
    if (cleaned.empty()) return Bytes{};
    if ((cleaned.size() % 4) != 0) {
        if (strict) return std::nullopt;
        while ((cleaned.size() % 4) != 0) cleaned.push_back('=');
    }

    Bytes out;
    out.reserve((cleaned.size() / 4) * 3);
    for (size_t i = 0; i < cleaned.size(); i += 4) {
        char c0 = cleaned[i];
        char c1 = cleaned[i + 1];
        char c2 = cleaned[i + 2];
        char c3 = cleaned[i + 3];
        int v0 = b64_char_val(c0, false);
        int v1 = b64_char_val(c1, false);
        if (v0 < 0 || v1 < 0) return std::nullopt;

        bool pad2 = (c2 == '=');
        bool pad3 = (c3 == '=');
        if (pad2 && !pad3) return std::nullopt;
        if ((pad2 || pad3) && (i + 4 != cleaned.size())) return std::nullopt;

        int v2 = pad2 ? 0 : b64_char_val(c2, false);
        int v3 = pad3 ? 0 : b64_char_val(c3, false);
        if (v2 < 0 || v3 < 0) return std::nullopt;

        if (strict) {
            if (pad2 && (v1 & 0x0F) != 0) return std::nullopt;
            if (!pad2 && pad3 && (v2 & 0x03) != 0) return std::nullopt;
        }

        uint32_t triple = (static_cast<uint32_t>(v0) << 18) |
                          (static_cast<uint32_t>(v1) << 12) |
                          (static_cast<uint32_t>(v2) << 6) |
                          static_cast<uint32_t>(v3);
        out.push_back(static_cast<uint8_t>((triple >> 16) & 0xFF));
        if (!pad2) out.push_back(static_cast<uint8_t>((triple >> 8) & 0xFF));
        if (!pad3) out.push_back(static_cast<uint8_t>(triple & 0xFF));
    }
    return out;
}

std::string base64url_encode(const uint8_t* data, size_t len) {
    static constexpr char kUrl[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    return b64_encode_impl(data, len, kUrl, false);
}

std::string base64url_encode(std::string_view data) {
    return base64url_encode(reinterpret_cast<const uint8_t*>(data.data()), data.size());
}

std::string base64url_encode(const Bytes& data) {
    return base64url_encode(data.data(), data.size());
}

std::optional<Bytes> base64url_decode(std::string_view b64u, bool strict_canonical) {
    if (b64u.empty()) return Bytes{};
    if ((b64u.size() % 4) == 1) return std::nullopt;

    Bytes out;
    out.reserve((b64u.size() * 3) / 4);
    size_t i = 0;
    while (i + 4 <= b64u.size()) {
        int v0 = b64_char_val(b64u[i], true);
        int v1 = b64_char_val(b64u[i + 1], true);
        int v2 = b64_char_val(b64u[i + 2], true);
        int v3 = b64_char_val(b64u[i + 3], true);
        if (v0 < 0 || v1 < 0 || v2 < 0 || v3 < 0) return std::nullopt;
        uint32_t triple = (static_cast<uint32_t>(v0) << 18) |
                          (static_cast<uint32_t>(v1) << 12) |
                          (static_cast<uint32_t>(v2) << 6) |
                          static_cast<uint32_t>(v3);
        out.push_back(static_cast<uint8_t>((triple >> 16) & 0xFF));
        out.push_back(static_cast<uint8_t>((triple >> 8) & 0xFF));
        out.push_back(static_cast<uint8_t>(triple & 0xFF));
        i += 4;
    }

    size_t rem = b64u.size() - i;
    if (rem == 2) {
        int v0 = b64_char_val(b64u[i], true);
        int v1 = b64_char_val(b64u[i + 1], true);
        if (v0 < 0 || v1 < 0) return std::nullopt;
        if (strict_canonical && (v1 & 0x0F) != 0) return std::nullopt;
        out.push_back(static_cast<uint8_t>((v0 << 2) | (v1 >> 4)));
    } else if (rem == 3) {
        int v0 = b64_char_val(b64u[i], true);
        int v1 = b64_char_val(b64u[i + 1], true);
        int v2 = b64_char_val(b64u[i + 2], true);
        if (v0 < 0 || v1 < 0 || v2 < 0) return std::nullopt;
        if (strict_canonical && (v2 & 0x03) != 0) return std::nullopt;
        out.push_back(static_cast<uint8_t>((v0 << 2) | (v1 >> 4)));
        out.push_back(static_cast<uint8_t>(((v1 & 0x0F) << 4) | (v2 >> 2)));
    }
    return out;
}

// --- RFC 8032 Ed25519 ---

Ed25519PublicKey ed25519_public_from_seed(const Ed25519Seed& seed) {
    auto d = sha512(seed.data(), seed.size());
    d[0] &= 248;
    d[31] &= 127;
    d[31] |= 64;

    PointExt a;
    scalarbase(a, d.data());
    Ed25519PublicKey pub{};
    point_pack(pub.data(), a);
    return pub;
}

Ed25519KeyPair ed25519_generate() {
    Ed25519KeyPair kp{};
    if (!random_bytes(kp.seed.data(), kp.seed.size())) {
        throw std::runtime_error("BCryptGenRandom failed for Ed25519 keygen");
    }
    kp.public_key = ed25519_public_from_seed(kp.seed);
    return kp;
}

Ed25519Signature ed25519_sign(const Ed25519Seed& seed, const uint8_t* msg, size_t len) {
    auto az = sha512(seed.data(), seed.size());
    az[0] &= 248;
    az[31] &= 127;
    az[31] |= 64;

    PointExt a_pt;
    scalarbase(a_pt, az.data());
    uint8_t pub[32]{};
    point_pack(pub, a_pt);

    // r = SHA-512(prefix || M) mod L
    Sha512Hasher r_hasher;
    r_hasher.update(az.data() + 32, 32);
    if (len > 0 && msg != nullptr) r_hasher.update(msg, len);
    auto r_digest = r_hasher.finish();
    uint8_t r_scalar[32]{};
    reduce64_modL(r_scalar, r_digest.data());

    // R = [r]B
    PointExt r_pt;
    scalarbase(r_pt, r_scalar);
    Ed25519Signature sig{};
    point_pack(sig.data(), r_pt);

    // k = SHA-512(R || A || M) mod L
    Sha512Hasher k_hasher;
    k_hasher.update(sig.data(), 32);
    k_hasher.update(pub, 32);
    if (len > 0 && msg != nullptr) k_hasher.update(msg, len);
    auto k_digest = k_hasher.finish();
    uint8_t k_scalar[32]{};
    reduce64_modL(k_scalar, k_digest.data());

    // S = (r + k * a) mod L
    int64_t x[64]{};
    for (int i = 0; i < 32; ++i) x[i] = r_scalar[i];
    for (int i = 0; i < 32; ++i) {
        for (int j = 0; j < 32; ++j) {
            x[i + j] += static_cast<int64_t>(k_scalar[i]) * static_cast<int64_t>(az[j]);
        }
    }
    modL(sig.data() + 32, x);
    return sig;
}

Ed25519Signature ed25519_sign(const Ed25519Seed& seed, std::string_view msg) {
    return ed25519_sign(seed, reinterpret_cast<const uint8_t*>(msg.data()), msg.size());
}

bool ed25519_verify(
    const Ed25519PublicKey& pub,
    const uint8_t* msg,
    size_t len,
    const Ed25519Signature& sig) {
    // RFC 8032 Section 5.1.7: S must be strictly less than L.
    if (!le256_less_than(sig.data() + 32, kOrderL)) {
        return false;
    }

    // Decode -A
    PointExt neg_a;
    if (!point_unpack_neg(neg_a, pub.data())) {
        return false;
    }

    // k = SHA-512(R || A || M) mod L
    Sha512Hasher k_hasher;
    k_hasher.update(sig.data(), 32);
    k_hasher.update(pub.data(), 32);
    if (len > 0 && msg != nullptr) k_hasher.update(msg, len);
    auto k_digest = k_hasher.finish();
    uint8_t k_scalar[32]{};
    reduce64_modL(k_scalar, k_digest.data());

    // Compute R' = [S]B + [k](-A) = [S]B - [k]A
    PointExt sb_pt;
    PointExt ka_pt;
    scalarbase(sb_pt, sig.data() + 32);
    scalarmult(ka_pt, neg_a, k_scalar);
    point_add(sb_pt, ka_pt);

    uint8_t check_r[32]{};
    point_pack(check_r, sb_pt);

    uint8_t diff = 0;
    for (int i = 0; i < 32; ++i) {
        diff |= static_cast<uint8_t>(check_r[i] ^ sig[i]);
    }
    return diff == 0;
}

bool ed25519_verify(
    const Ed25519PublicKey& pub,
    std::string_view msg,
    const Ed25519Signature& sig) {
    return ed25519_verify(pub, reinterpret_cast<const uint8_t*>(msg.data()), msg.size(), sig);
}

// --- RFC 8410 PEM ---

std::string ed25519_private_key_to_pkcs8_pem(const Ed25519Seed& seed) {
    Bytes der;
    der.reserve(sizeof(kPkcs8V0Prefix) + 32);
    der.insert(der.end(), std::begin(kPkcs8V0Prefix), std::end(kPkcs8V0Prefix));
    der.insert(der.end(), seed.begin(), seed.end());
    return wrap_pem("PRIVATE KEY", der);
}

std::optional<Ed25519Seed> ed25519_private_key_from_pkcs8_pem(
    std::string_view pem,
    std::string* error_out) {
    auto der = unwrap_pem(pem, "PRIVATE KEY", error_out);
    if (!der) return std::nullopt;

    // RFC 8410 v0 (48 bytes): no embedded public key
    if (der->size() == 48 && std::memcmp(der->data(), kPkcs8V0Prefix, 16) == 0) {
        Ed25519Seed seed{};
        std::memcpy(seed.data(), der->data() + 16, 32);
        return seed;
    }

    // RFC 8410 v1 (85 bytes): includes [1] BIT STRING public key
    if (der->size() == 85 &&
        std::memcmp(der->data(), kPkcs8V1Prefix, 16) == 0 &&
        std::memcmp(der->data() + 48, kPkcs8V1PubTag, 3) == 0) {
        Ed25519Seed seed{};
        std::memcpy(seed.data(), der->data() + 16, 32);
        auto derived = ed25519_public_from_seed(seed);
        if (std::memcmp(derived.data(), der->data() + 51, 32) != 0) {
            if (error_out) *error_out = "Embedded Ed25519 public key in PKCS#8 v1 does not match seed";
            return std::nullopt;
        }
        return seed;
    }

    if (error_out) *error_out = "Unsupported or malformed Ed25519 PKCS#8 DER structure";
    return std::nullopt;
}

std::string ed25519_public_key_to_spki_pem(const Ed25519PublicKey& pub) {
    Bytes der;
    der.reserve(sizeof(kSpkiPrefix) + 32);
    der.insert(der.end(), std::begin(kSpkiPrefix), std::end(kSpkiPrefix));
    der.insert(der.end(), pub.begin(), pub.end());
    return wrap_pem("PUBLIC KEY", der);
}

std::optional<Ed25519PublicKey> ed25519_public_key_from_spki_pem(
    std::string_view pem,
    std::string* error_out) {
    auto der = unwrap_pem(pem, "PUBLIC KEY", error_out);
    if (!der) return std::nullopt;

    if (der->size() != 44 || std::memcmp(der->data(), kSpkiPrefix, 12) != 0) {
        if (error_out) *error_out = "Unsupported or malformed Ed25519 SPKI DER structure";
        return std::nullopt;
    }

    Ed25519PublicKey pub{};
    std::memcpy(pub.data(), der->data() + 12, 32);
    // Validate point decoding immediately (matches VerifyingKey::from_public_key_pem).
    PointExt test_pt;
    if (!point_unpack_neg(test_pt, pub.data())) {
        if (error_out) *error_out = "Invalid Ed25519 public key point";
        return std::nullopt;
    }
    return pub;
}

std::string compute_key_id(std::string_view public_key_pem) {
    return sha256_hex(public_key_pem).substr(0, 16);
}

} // namespace kaiwu::base
