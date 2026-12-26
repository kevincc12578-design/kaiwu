#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <numbers>
#include <stdexcept>

// Standalone C++20 mirror of motion-chain.ts. All integrated modes are double.
struct AttentionIntent {
    double targetX{}, targetY{};
    bool pointerInside{}, cameraActive{};
};

struct MotionChainConfigV1 {
    double fixedDtSec = 1./120, dwellSec = .25, returnSec = .50;
    double eyeOmega = 24, eyeZeta = .95, headDeadzoneNorm = .16;
    double headOmegaIn = 9.5, headOmegaOut = 6, bodyOmega = 4.2;
    double bodyYawShare = .18, bodyPitchShare = .12, bodyRollShare = .10;
    bool idleEnabled = true;
    std::uint32_t idleSeed = 0x37c0ffee;
    double breathHz = .23;
};

struct MotionChainOutput {
    double eyeBallX{}, eyeBallY{}, eyeLOpen{1}, eyeROpen{1};
    double angleX{}, angleY{}, angleZ{};
    double bodyAngleX{}, bodyAngleY{}, bodyAngleZ{};
    double posX{}, posY{}, posZ{};
    double headAccelX{}, headAccelY{}, headAccelZ{};
    std::int64_t tick{};
};

struct MotionChainState : MotionChainOutput {
    double worldAimX{}, worldAimY{}, eyeWorldX{}, eyeWorldY{}, eyeVelX{}, eyeVelY{};
    double headVelX{}, headVelY{}, headVelZ{}, bodyVelX{}, bodyVelY{}, bodyVelZ{};
    double hairAngleX{}, hairAngleY{}, hairAngleZ{}, hairVelX{}, hairVelY{}, hairVelZ{};
    double earringAngleRad{}, earringVelRad{};
};

class DeterministicMotionChain {
    struct Mode { double x{}, v{}; };
    struct Axis {
        Mode head, body, hair;
        double accel{}, goal{};
        int persistence{};
    };
    MotionChainConfigV1 cfg;
    static constexpr double dt = 1./120, pi = std::numbers::pi;
    std::int64_t tick{}, exitTick{}, nextBlink{}, nextGlance{};
    double fraction{};
    bool tracking{};
    double rawTargetX{}, rawTargetY{}, exitTargetX{}, exitTargetY{}, worldAimX{}, worldAimY{};
    Mode eyeX, eyeY, ear;
    Axis yaw, pitch, roll;
    std::uint32_t rng{};
    double glanceX{}, glanceY{}, open{1}, breath{}, breathVel{};

    static double clamp(double x) { return std::clamp(x, -1., 1.); }
    static double smooth(double q) { return q*q*q*(10 + q*(-15 + 6*q)); }
    static void stepCriticallyDamped(Mode& m, double xt, double omega) {
        const double e = m.x - xt, b = m.v + omega*e, decay = std::exp(-omega*dt);
        m.x = xt + (e + b*dt)*decay;
        m.v = (m.v - omega*b*dt)*decay;
    }
    static void stepUnderDamped(Mode& m, double xt, double omega, double zeta) {
        if (zeta == 1) return stepCriticallyDamped(m, xt, omega);
        const double e = m.x - xt, d = zeta*omega, wd = omega*std::sqrt(1 - zeta*zeta);
        const double decay = std::exp(-d*dt), c = std::cos(wd*dt), s = std::sin(wd*dt)/wd;
        m.x = xt + decay*(e*c + (m.v + d*e)*s);
        m.v = decay*(m.v*c - (d*m.v + omega*omega*e)*s);
    }

    double uniform() {
        rng ^= rng << 13;
        rng ^= rng >> 17;
        rng ^= rng << 5;
        return rng / 4294967296.;
    }
    std::int64_t blinkInterval() {
        for (;;) {
            // Sequence draws explicitly (C++ operand evaluation order is unspecified).
            const double u = uniform();
            const double normal = std::sqrt(-2*std::log(u))*std::cos(2*pi*uniform());
            const double seconds = 3.9*std::exp(.21*normal);
            if (seconds >= 2.6 && seconds <= 5.8) return std::llround(seconds/dt);
        }
    }
    void idle() {
        const double phase = 2*pi*cfg.breathHz*(double(tick)*dt);
        breath = .025*(.8*std::sin(phase) + .2*std::sin(2*phase));
        breathVel = .025*2*pi*cfg.breathHz*(.8*std::cos(phase) + .4*std::cos(2*phase));
        const double t = double(tick - nextBlink)*dt;
        if (t >= .210) {
            open = 1;
            nextBlink += blinkInterval();
        } else if (t >= 0) {
            open = t < .065 ? 1 - smooth(t/.065) : smooth((t - .065)/.145);
        }
        if (tick == nextGlance) {
            const double a = 2*pi*uniform();
            const double r = .02 + .03*uniform();
            glanceX = r*std::cos(a);
            glanceY = r*std::sin(a);
            nextGlance += std::llround((.55 + uniform())/dt);
        }
    }

    double headGoal(Axis& a, double aim) const {
        const double dead = cfg.headDeadzoneNorm;
        const double goal = std::copysign((std::max)(0., std::abs(aim) - .35*dead), aim);
        const double change = goal - a.goal;
        const int sign = (change > 0) - (change < 0);
        a.persistence = sign*a.persistence > 0 ? a.persistence + sign : sign;
        const bool returning = !tracking && double(tick - exitTick)*dt > cfg.dwellSec;
        if (returning || goal == 0 || std::abs(aim - a.head.x) > dead ||
            std::abs(a.persistence)*dt >= .15) {
            a.goal = goal;
            a.persistence = 0;
        }
        return a.goal;
    }
    void follow(Axis& a, double target, double share) const {
        Mode& h = a.head;
        const double prevV = h.v;
        const bool outward = h.x*target >= 0 && std::abs(target) > std::abs(h.x);
        stepCriticallyDamped(h, target, outward ? cfg.headOmegaIn : cfg.headOmegaOut);
        a.accel = 80*std::tanh((h.v - prevV)/(dt*80));
        stepCriticallyDamped(a.body, share*h.x, cfg.bodyOmega);
        constexpr double w = 3.4;
        stepCriticallyDamped(a.hair, h.x - .16*a.accel/(w*w), w);
    }
    void advance() {
        ++tick;
        if (cfg.idleEnabled) idle();
        const double q = std::clamp((double(tick - exitTick)*dt - cfg.dwellSec)/cfg.returnSec, 0., 1.);
        const double weight = 1 - smooth(q);
        worldAimX = tracking ? rawTargetX : exitTargetX*weight;
        worldAimY = tracking ? rawTargetY : exitTargetY*weight;
        stepUnderDamped(eyeX, clamp(worldAimX + glanceX), cfg.eyeOmega, cfg.eyeZeta);
        stepUnderDamped(eyeY, clamp(worldAimY + glanceY), cfg.eyeOmega, cfg.eyeZeta);
        const double x = headGoal(yaw, worldAimX), y = headGoal(pitch, worldAimY);
        follow(yaw, x, cfg.bodyYawShare);
        follow(pitch, y, cfg.bodyPitchShare);
        follow(roll, -.18*x, cfg.bodyRollShare);
        const double force = -.7*yaw.accel + .25*pitch.accel - .5*roll.accel;
        stepUnderDamped(ear, -roll.head.x*22*pi/180 + force/(12*12), 12, .38);
    }

public:
    explicit DeterministicMotionChain(MotionChainConfigV1 config = {}) : cfg(config) {
        for (double value : {cfg.fixedDtSec, cfg.dwellSec, cfg.returnSec, cfg.eyeOmega, cfg.eyeZeta,
             cfg.headDeadzoneNorm, cfg.headOmegaIn, cfg.headOmegaOut, cfg.bodyOmega,
             cfg.bodyYawShare, cfg.bodyPitchShare, cfg.bodyRollShare, cfg.breathHz}) {
            if (!std::isfinite(value)) throw std::invalid_argument("Non-finite motion chain option");
        }
        if (cfg.fixedDtSec != dt || cfg.dwellSec < 0 || cfg.returnSec <= 0 ||
            cfg.eyeZeta < 0 || cfg.eyeZeta > 1 || cfg.headDeadzoneNorm < 0 ||
            (std::min)({cfg.eyeOmega, cfg.headOmegaIn, cfg.headOmegaOut, cfg.bodyOmega}) <= 0)
            throw std::invalid_argument("Invalid 120 Hz motion chain configuration");
        reset();
    }

    void reset() { reset(cfg.idleSeed); }
    void reset(std::uint32_t seed) {
        tick = exitTick = 0;
        fraction = 0;
        tracking = false;
        rawTargetX = rawTargetY = exitTargetX = exitTargetY = worldAimX = worldAimY = 0;
        eyeX = eyeY = ear = {};
        yaw = pitch = roll = {};
        rng = seed ? seed : 1;
        open = 1;
        breath = glanceX = glanceY = 0;
        breathVel = cfg.idleEnabled ? .025*2*pi*cfg.breathHz*1.2 : 0;
        nextBlink = cfg.idleEnabled ? blinkInterval() : 0;
        nextGlance = std::llround((.55 + uniform())/dt);
    }
    void setIntent(AttentionIntent intent) {
        const bool active = intent.pointerInside || intent.cameraActive;
        if (tracking && !active) {
            exitTargetX = rawTargetX;
            exitTargetY = rawTargetY;
            exitTick = tick;
        }
        tracking = active;
        if (active) {
            rawTargetX = std::isfinite(intent.targetX) ? clamp(intent.targetX) : 0;
            rawTargetY = std::isfinite(intent.targetY) ? clamp(intent.targetY) : 0;
        }
    }

    MotionChainState snapshot() const {
        MotionChainState s;
        s.tick = tick;
        s.worldAimX = worldAimX; s.worldAimY = worldAimY;
        s.eyeWorldX = eyeX.x; s.eyeWorldY = eyeY.x;
        s.eyeVelX = eyeX.v; s.eyeVelY = eyeY.v;
        s.angleX = yaw.head.x; s.angleY = pitch.head.x; s.angleZ = roll.head.x;
        s.eyeBallX = clamp(eyeX.x - .68*s.angleX);
        s.eyeBallY = clamp(eyeY.x - .62*s.angleY);
        s.eyeLOpen = s.eyeROpen = open;
        s.headVelX = yaw.head.v; s.headVelY = pitch.head.v; s.headVelZ = roll.head.v;
        s.headAccelX = yaw.accel; s.headAccelY = pitch.accel; s.headAccelZ = roll.accel;
        s.bodyAngleX = yaw.body.x; s.bodyAngleY = pitch.body.x + breath; s.bodyAngleZ = roll.body.x;
        s.bodyVelX = yaw.body.v; s.bodyVelY = pitch.body.v + breathVel; s.bodyVelZ = roll.body.v;
        s.posX = .35*yaw.body.x; s.posY = .3*pitch.body.x + breath; s.posZ = .2*pitch.body.x;
        s.hairAngleX = yaw.hair.x; s.hairAngleY = pitch.hair.x; s.hairAngleZ = roll.hair.x;
        s.hairVelX = yaw.hair.v; s.hairVelY = pitch.hair.v; s.hairVelZ = roll.hair.v;
        s.earringAngleRad = ear.x; s.earringVelRad = ear.v;
        return s;
    }
    MotionChainState step(double dtSec) {
        if (dtSec > 0 && dtSec/dt <= 9007199254740991. - double(tick)) {
            fraction += dtSec/dt;
            const auto count = static_cast<std::int64_t>(std::floor(fraction + 1e-10));
            fraction -= double(count);
            for (std::int64_t i = 0; i < count; ++i) advance();
        }
        return snapshot();
    }
};
