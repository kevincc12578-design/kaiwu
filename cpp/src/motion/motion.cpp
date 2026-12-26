#include "motion/motion.hpp"

#include <algorithm>
#include <cmath>
#include <limits>
#include <set>
#include <tuple>

namespace kaiwu::motion {

namespace {

using kaiwu::base::Json;

// Pure C++20 exact unsigned 128-bit integer arithmetic (no MSVC extensions needed).
struct U128 {
    uint64_t hi = 0;
    uint64_t lo = 0;

    static U128 from_u64(uint64_t v) noexcept { return U128{0, v}; }

    bool is_zero() const noexcept { return hi == 0 && lo == 0; }

    bool operator<(const U128& o) const noexcept {
        return hi < o.hi || (hi == o.hi && lo < o.lo);
    }
    bool operator>=(const U128& o) const noexcept { return !(*this < o); }
    bool operator>(const U128& o) const noexcept { return o < *this; }

    U128 operator+(const U128& o) const noexcept {
        uint64_t new_lo = lo + o.lo;
        uint64_t carry = (new_lo < lo) ? 1 : 0;
        return U128{hi + o.hi + carry, new_lo};
    }

    U128 operator-(const U128& o) const noexcept {
        uint64_t borrow = (lo < o.lo) ? 1 : 0;
        return U128{hi - o.hi - borrow, lo - o.lo};
    }

    U128 shl1() const noexcept {
        return U128{(hi << 1) | (lo >> 63), lo << 1};
    }

    uint64_t bit(int idx) const noexcept {
        if (idx >= 64) return (hi >> (idx - 64)) & 1ULL;
        return (lo >> idx) & 1ULL;
    }

    void set_bit(int idx) noexcept {
        if (idx >= 64) hi |= (uint64_t{1} << (idx - 64));
        else lo |= (uint64_t{1} << idx);
    }
};

U128 mul64(uint64_t a, uint64_t b) noexcept {
    uint64_t a0 = a & 0xFFFFFFFFULL;
    uint64_t a1 = a >> 32;
    uint64_t b0 = b & 0xFFFFFFFFULL;
    uint64_t b1 = b >> 32;

    uint64_t p00 = a0 * b0;
    uint64_t p01 = a0 * b1;
    uint64_t p10 = a1 * b0;
    uint64_t p11 = a1 * b1;

    uint64_t mid = (p00 >> 32) + (p01 & 0xFFFFFFFFULL) + (p10 & 0xFFFFFFFFULL);
    uint64_t lo = (p00 & 0xFFFFFFFFULL) | (mid << 32);
    uint64_t hi = p11 + (p01 >> 32) + (p10 >> 32) + (mid >> 32);
    return U128{hi, lo};
}

// Multiply 128-bit value by 64-bit value (caller guarantees no 128-bit overflow;
// for valid frame_us numerator <= duration_us * num <= 2^106).
U128 mul_u128_u64(U128 a, uint64_t b) noexcept {
    U128 lo_part = mul64(a.lo, b);
    uint64_t hi_part = a.hi * b;
    return U128{lo_part.hi + hi_part, lo_part.lo};
}

std::pair<U128, U128> divmod_u128(U128 num, U128 den) noexcept {
    U128 q{0, 0};
    U128 r{0, 0};
    for (int i = 127; i >= 0; --i) {
        r = r.shl1();
        r.lo |= num.bit(i);
        if (r >= den) {
            r = r - den;
            q.set_bit(i);
        }
    }
    return {q, r};
}

U128 div_ceil_u128(U128 num, U128 den) noexcept {
    auto [q, r] = divmod_u128(num, den);
    if (!r.is_zero()) {
        q = q + U128::from_u64(1);
    }
    return q;
}

v37::Result<std::array<double, 4>> handles(const v37::Key& a, const v37::Key& b) {
    double span = static_cast<double>(b.t.value - a.t.value);
    auto out_h = a.out_tangent.value_or(std::array<double, 2>{0.0, 0.0});
    auto in_h = b.in_tangent.value_or(std::array<double, 2>{0.0, 0.0});
    double x = out_h[0];
    double y = out_h[1];
    double dx = in_h[0];
    double dy = in_h[1];
    if (x < 0.0 || dx > 0.0 || x > span + dx) {
        return v37::Result<std::array<double, 4>>::err("INVALID_HANDLE");
    }
    return v37::Result<std::array<double, 4>>::ok({x, a.v + y, span + dx, b.v + dy});
}

double bezier(double a, double b, double c, double d, double t) noexcept {
    double u = 1.0 - t;
    return u * u * u * a + 3.0 * u * u * t * b + 3.0 * u * t * t * c + t * t * t * d;
}

size_t partition_point_keys(const std::vector<v37::Key>& keys, uint64_t t) noexcept {
    auto it = std::upper_bound(
        keys.begin(),
        keys.end(),
        t,
        [](uint64_t val, const v37::Key& k) { return val < k.t.value; });
    return static_cast<size_t>(it - keys.begin());
}

v37::Result<double> curve(const v37::Track& track, uint64_t us) {
    size_t i = partition_point_keys(track.keys, us);
    size_t prev_idx = (i > 0) ? (i - 1) : 0;
    const auto& a = track.keys[prev_idx];
    if (i == 0 || i == track.keys.size() || us == a.t.value) {
        return v37::Result<double>::ok(a.v);
    }
    const auto& b = track.keys[i];
    double span = static_cast<double>(b.t.value - a.t.value);
    double elapsed = static_cast<double>(us - a.t.value);
    double t = elapsed / span;
    switch (track.interpolation) {
        case v37::Interpolation::Step:
            return v37::Result<double>::ok(a.v);
        case v37::Interpolation::Linear:
            return v37::Result<double>::ok(a.v + (b.v - a.v) * t);
        case v37::Interpolation::Smoothstep:
            return v37::Result<double>::ok(a.v + (b.v - a.v) * (t * t * (3.0 - 2.0 * t)));
        case v37::Interpolation::Cubic: {
            auto h = handles(a, b);
            if (!h.is_ok()) return v37::Result<double>::err(h.error());
            auto [x, y, z, w] = h.value();
            double lo = 0.0;
            double hi = 1.0;
            for (int iter = 0; iter < 52; ++iter) {
                double mid = (lo + hi) / 2.0;
                if (bezier(0.0, x, z, span, mid) < elapsed) {
                    lo = mid;
                } else {
                    hi = mid;
                }
            }
            return v37::Result<double>::ok(bezier(a.v, y, w, b.v, (lo + hi) / 2.0));
        }
        case v37::Interpolation::Spring:
            return v37::Result<double>::err("INVALID_SPRING");
    }
    return v37::Result<double>::err("INVALID_WIRE");
}

} // namespace

Json to_json(const Spring& s) {
    return Json::object({
        {"mass", Json(s.mass)},
        {"stiffness", Json(s.stiffness)},
        {"damping", Json(s.damping)},
    });
}

Json to_json(const Springs& springs) {
    Json::Object obj;
    for (const auto& [k, v] : springs) {
        obj.emplace(k, to_json(v));
    }
    return Json(std::move(obj));
}

Json to_json(const Sample& s) {
    Json::Object obj;
    obj.emplace("value", Json(s.value));
    obj.emplace("velocity", s.velocity.has_value() ? Json(*s.velocity) : Json::null());
    obj.emplace("checkpointUs", s.checkpoint_us.has_value() ? Json(*s.checkpoint_us) : Json::null());
    return Json(std::move(obj));
}

v37::Result<Spring> spring_from_json(const Json& j) {
    if (!j.is_object()) return v37::Result<Spring>::err("INVALID_SPRING");
    const auto& obj = j.as_object();
    if (obj.size() != 3) return v37::Result<Spring>::err("INVALID_SPRING");
    const Json* jm = obj.get("mass");
    const Json* js = obj.get("stiffness");
    const Json* jd = obj.get("damping");
    if (!jm || !js || !jd) return v37::Result<Spring>::err("INVALID_SPRING");
    auto m = jm->try_double();
    auto s = js->try_double();
    auto d = jd->try_double();
    if (!m || !s || !d) return v37::Result<Spring>::err("INVALID_SPRING");
    return v37::Result<Spring>::ok(Spring{*m, *s, *d});
}

v37::Result<Springs> springs_from_json(const Json& j) {
    if (!j.is_object()) return v37::Result<Springs>::err("INVALID_SPRING");
    Springs out;
    for (const auto& [k, v] : j.as_object()) {
        auto sp = spring_from_json(v);
        if (!sp.is_ok()) return v37::Result<Springs>::err("INVALID_SPRING");
        out[k] = sp.value();
    }
    return v37::Result<Springs>::ok(std::move(out));
}

v37::Result<Motion> Motion::create(
    v37::Timeline timeline,
    Springs springs,
    const v37::Scope& scope) {
    auto valid = v37::validate(timeline, scope);
    if (!valid.is_ok()) {
        return v37::Result<Motion>::err(valid.error());
    }
    U128 num_prod = mul64(timeline.duration_us.value, timeline.fps.num.value);
    U128 den_prod = mul64(1'000'000ULL, timeline.fps.den.value);
    U128 frames = div_ceil_u128(num_prod, den_prod);
    if (frames > U128::from_u64(MAX_NAT)) {
        return v37::Result<Motion>::err("FRAME_COUNT_OVERFLOW");
    }

    std::set<std::pair<std::string, std::string>> writers;
    std::map<std::string, std::vector<State>> checkpoints;
    for (const auto& track : timeline.tracks) {
        if (track.keys.empty()) {
            return v37::Result<Motion>::err("EMPTY_TRACK");
        }
        if (!writers.emplace(track.target.value, track.property).second) {
            return v37::Result<Motion>::err("WRITER_CONFLICT");
        }
        if (track.interpolation == v37::Interpolation::Cubic) {
            for (size_t i = 0; i + 1 < track.keys.size(); ++i) {
                auto h = handles(track.keys[i], track.keys[i + 1]);
                if (!h.is_ok()) return v37::Result<Motion>::err(h.error());
            }
        }
        if (track.interpolation == v37::Interpolation::Spring) {
            auto it = springs.find(track.id.value);
            if (it == springs.end()) {
                return v37::Result<Motion>::err("MISSING_SPRING");
            }
            const Spring& s = it->second;
            bool ok = s.mass > 0.0 && s.stiffness > 0.0 && s.damping >= 0.0 &&
                      std::isfinite(s.mass) && std::isfinite(s.stiffness) &&
                      std::isfinite(s.damping) &&
                      (0.004 * 0.004 * s.stiffness + 0.008 * s.damping) < 4.0 * s.mass;
            if (!ok) {
                return v37::Result<Motion>::err("INVALID_SPRING");
            }
            checkpoints[track.id.value] = std::vector<State>{State{track.keys[0].v, 0.0}};
        }
    }
    if (checkpoints.size() != springs.size()) {
        return v37::Result<Motion>::err("UNKNOWN_SPRING");
    }

    Motion m;
    m.timeline_ = std::move(timeline);
    m.frames_ = frames.lo;
    m.springs_ = std::move(springs);
    m.checkpoints_ = std::move(checkpoints);
    return v37::Result<Motion>::ok(std::move(m));
}

v37::Result<uint64_t> Motion::frame_us(uint64_t n) const {
    if (n >= frames_) {
        return v37::Result<uint64_t>::err("INVALID_FRAME");
    }
    U128 step1 = mul64(n, 1'000'000ULL);
    U128 numer = mul_u128_u64(step1, timeline_.fps.den.value);
    auto [q, _] = divmod_u128(numer, U128::from_u64(timeline_.fps.num.value));
    return v37::Result<uint64_t>::ok(q.lo);
}

v37::Result<std::vector<std::optional<Sample>>> Motion::clipped_frame(
    uint64_t n,
    const std::map<std::string, std::array<uint64_t, 2>>& clips) {
    auto us_res = frame_us(n);
    if (!us_res.is_ok()) return v37::Result<std::vector<std::optional<Sample>>>::err(us_res.error());
    uint64_t us = us_res.value();

    auto states_res = sample(us);
    if (!states_res.is_ok()) {
        return v37::Result<std::vector<std::optional<Sample>>>::err(states_res.error());
    }
    auto& states = states_res.value();

    size_t matched = 0;
    std::vector<std::optional<Sample>> visible;
    visible.reserve(states.size());
    for (size_t i = 0; i < timeline_.tracks.size(); ++i) {
        const auto& track = timeline_.tracks[i];
        auto it = clips.find(track.id.value);
        if (it != clips.end()) {
            ++matched;
            uint64_t start = it->second[0];
            uint64_t end = it->second[1];
            if (start >= end || end > timeline_.duration_us.value) {
                return v37::Result<std::vector<std::optional<Sample>>>::err("INVALID_CLIP");
            }
            if (us >= start && us < end) {
                visible.push_back(states[i]);
            } else {
                visible.push_back(std::nullopt);
            }
        } else {
            visible.push_back(states[i]);
        }
    }
    if (matched != clips.size()) {
        return v37::Result<std::vector<std::optional<Sample>>>::err("INVALID_CLIP");
    }
    return v37::Result<std::vector<std::optional<Sample>>>::ok(std::move(visible));
}

v37::Result<Motion::State> Motion::advance_state(
    State state,
    const v37::Track& track,
    const Spring& s,
    uint64_t t,
    uint64_t end) {
    const auto& keys = track.keys;
    size_t i = partition_point_keys(keys, t);
    while (t < end) {
        uint64_t grid_next = t - (t % STEP_US) + STEP_US;
        uint64_t next = std::min(grid_next, end);
        if (i < keys.size()) {
            next = std::min(next, keys[i].t.value);
        }
        double dt = static_cast<double>(next - t) / 1e6;
        double target = keys[(i > 0) ? (i - 1) : 0].v;
        state.v += (s.stiffness * (target - state.x) - s.damping * state.v) / s.mass * dt;
        state.x += state.v * dt;
        if (!std::isfinite(state.x) || !std::isfinite(state.v)) {
            return v37::Result<State>::err("INVALID_VALUE");
        }
        t = next;
        if (i < keys.size() && keys[i].t.value == t) {
            ++i;
        }
    }
    return v37::Result<State>::ok(state);
}

v37::Result<std::vector<Sample>> Motion::sample(uint64_t us) {
    if (us >= timeline_.duration_us.value) {
        return v37::Result<std::vector<Sample>>::err("INVALID_TIME");
    }
    std::vector<Sample> out;
    out.reserve(timeline_.tracks.size());
    for (const auto& track : timeline_.tracks) {
        Sample sample_val;
        auto it = checkpoints_.find(track.id.value);
        if (it != checkpoints_.end()) {
            auto& cache = it->second;
            uint64_t index = us / CHECKPOINT_US;
            if (index > 100'000ULL) {
                return v37::Result<std::vector<Sample>>::err("CHECKPOINT_LIMIT");
            }
            const Spring& s = springs_.at(track.id.value);
            while (static_cast<uint64_t>(cache.size()) <= index) {
                uint64_t end = static_cast<uint64_t>(cache.size()) * CHECKPOINT_US;
                auto adv = advance_state(cache.back(), track, s, end - CHECKPOINT_US, end);
                if (!adv.is_ok()) return v37::Result<std::vector<Sample>>::err(adv.error());
                cache.push_back(adv.value());
            }
            uint64_t start = index * CHECKPOINT_US;
            auto st = advance_state(cache[static_cast<size_t>(index)], track, s, start, us);
            if (!st.is_ok()) return v37::Result<std::vector<Sample>>::err(st.error());
            sample_val.value = st.value().x;
            sample_val.velocity = st.value().v;
            sample_val.checkpoint_us = start;
        } else {
            auto v = curve(track, us);
            if (!v.is_ok()) return v37::Result<std::vector<Sample>>::err(v.error());
            sample_val.value = v.value();
        }
        if (!std::isfinite(sample_val.value)) {
            return v37::Result<std::vector<Sample>>::err("INVALID_VALUE");
        }
        out.push_back(sample_val);
    }
    return v37::Result<std::vector<Sample>>::ok(std::move(out));
}

namespace sync {

v37::Result<Mixer> Mixer::create(uint64_t duration_us, std::vector<Manual> patches) {
    if (duration_us == 0 || duration_us > MAX_NAT) {
        return v37::Result<Mixer>::err("INVALID_TIME");
    }
    uint64_t end = 0;
    for (const auto& p : patches) {
        if (p.start_us < end) {
            return v37::Result<Mixer>::err("WRITER_CONFLICT");
        }
        if (p.start_us >= p.end_us || p.end_us > duration_us ||
            !(p.level >= 0.0 && p.level <= 1.0)) {
            return v37::Result<Mixer>::err("INVALID_PATCH");
        }
        end = p.end_us;
    }
    Mixer m;
    m.duration_us_ = duration_us;
    m.patches_ = std::move(patches);
    return v37::Result<Mixer>::ok(std::move(m));
}

v37::Result<std::pair<Writer, double>> Mixer::sample(
    uint64_t us,
    bool playing,
    double envelope) const {
    if (us > duration_us_) {
        return v37::Result<std::pair<Writer, double>>::err("INVALID_TIME");
    }
    if (!(envelope >= 0.0 && envelope <= 1.0)) {
        return v37::Result<std::pair<Writer, double>>::err("INVALID_LEVEL");
    }
    if (!playing || us == duration_us_) {
        return v37::Result<std::pair<Writer, double>>::ok({Writer::Rest, 0.0});
    }
    auto it = std::upper_bound(
        patches_.begin(),
        patches_.end(),
        us,
        [](uint64_t val, const Manual& p) { return val < p.end_us; });
    if (it != patches_.end() && it->start_us <= us) {
        return v37::Result<std::pair<Writer, double>>::ok({Writer::Manual, it->level});
    }
    return v37::Result<std::pair<Writer, double>>::ok({Writer::Audio, envelope});
}

v37::Result<std::optional<std::pair<int64_t, bool>>> date_offset(
    uint64_t expected,
    std::optional<uint64_t> observed) {
    uint64_t m = std::max(expected, observed.value_or(0));
    if (m > MAX_NAT) {
        return v37::Result<std::optional<std::pair<int64_t, bool>>>::err("INVALID_TIME");
    }
    if (!observed.has_value()) {
        return v37::Result<std::optional<std::pair<int64_t, bool>>>::ok(std::nullopt);
    }
    uint64_t us = *observed;
    int64_t delta = static_cast<int64_t>(us) - static_cast<int64_t>(expected);
    uint64_t diff = (us >= expected) ? (us - expected) : (expected - us);
    return v37::Result<std::optional<std::pair<int64_t, bool>>>::ok(
        std::make_pair(delta, diff <= 80'000ULL));
}

} // namespace sync

} // namespace kaiwu::motion
