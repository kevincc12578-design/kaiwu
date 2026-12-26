#pragma once
#include "kaiwu_motion.h"
#include <algorithm>
#include <cmath>
#include <string>

struct PhysicsConfig {
    bool enabled = true;
    std::string preset = "standard";
    float stiffness = 95, damping = 9.5f, pointerInertiaGain = .85f;
    float gazeLagSec = .075f, maxDisplacement = .028f;
};

// Internal extension only. The public C ABI still copies eight floats.
struct SpringSnapshot : KmPhysicsState {
    float pendantX{}, pendantY{};
};

class PhysicsSpringSolver {
    struct Mode { double position{}, velocity{}; };
    struct Axis {
        double previous{};
        Mode camera, hair, pendant;
        double gaze{};
    };
    Axis x{}, y{};
    SpringSnapshot state{};

    // Same closed form and midpoint forcing as createSpringRuntime.
    static auto Transition(double k, double d, double h) {
        const double q = k-d*d, w = std::sqrt(std::abs(q)), a = w*h;
        const double decay = std::exp(-d*h);
        const double c = decay*(q < 0 ? std::cosh(a) : std::cos(a));
        const double s = decay*(w == 0 ? h : (q < 0 ? std::sinh(a) : std::sin(a))/w);
        return [=](Mode& m, double rest = 0) {
            const double offset = m.position-rest, v = m.velocity;
            m.position = rest+(c+d*s)*offset+s*v;
            m.velocity = (c-d*s)*v-k*s*offset;
        };
    }
public:
    void Reset() { state = {}; x = y = {}; }

    SpringSnapshot Step(double dtSec, float targetPtrX, float targetPtrY, const PhysicsConfig& cfg) {
        if (!(dtSec > 0) || !std::isfinite(dtSec) || !std::isfinite(targetPtrX) ||
            !std::isfinite(targetPtrY)) return state;
        const double dt = std::min(dtSec,1./30), h = dt/2;
        const bool soft = cfg.preset == "soft", bounce = cfg.preset == "bouncy";
        const double k = cfg.stiffness*(soft ? 2.10 : bounce ? 1.96 : 1.62);
        const double d = cfg.damping*(soft ? .58 : bounce ? .57 : .46);
        const double gain = cfg.pointerInertiaGain*(soft ? .34 : bounce ? 1.24 : .71);
        const auto camera = Transition(36*36,36,h), hair = Transition(k,d,h);
        const auto pendant = Transition(k*.80*.80,bounce ? d : d*.90,h);
        auto advance = [&](Axis& a, float input) {
            const double target = std::clamp(input,-1.f,1.f);
            if (!cfg.enabled) {
                a = {};
                a.camera.position = a.gaze = a.previous = target;
                return;
            }
            const double kick = (target-a.previous)*gain;
            camera(a.camera,a.previous); hair(a.hair); pendant(a.pendant);
            a.hair.velocity += kick;
            a.pendant.velocity += kick*.86;
            camera(a.camera,target); hair(a.hair); pendant(a.pendant);
            a.gaze += (target-a.gaze)*(1-std::exp(-dt/cfg.gazeLagSec));
            a.previous = target;
        };
        advance(x,targetPtrX);
        advance(y,targetPtrY);
        const double limit = cfg.maxDisplacement;
        auto offset = [limit](const Mode& m) { return float(limit*std::tanh(m.position/limit)); };
        state = {{float(x.camera.position),float(y.camera.position),offset(x.hair),offset(y.hair),
                  float(x.hair.velocity),float(y.hair.velocity),float(x.gaze),float(y.gaze)},
                 offset(x.pendant),offset(y.pendant)};
        return state;
    }
};

// Reproducible 60 Hz flick ending at t=0. Sample independently of request order.
inline SpringSnapshot SampleStop(const PhysicsConfig& cfg, double seconds) {
    PhysicsSpringSolver solver;
    solver.Step(1./60,-.8f,0,cfg);
    auto result = solver.Step(1./60,.8f,0,cfg);
    for (int i=0; i<int(std::min(seconds,20.)*60+.5); ++i)
        result = solver.Step(1./60,.8f,0,cfg);
    return result;
}
