#pragma once
#include "headrig_schema.hpp"
#include <algorithm>
#include <cmath>
#include <numbers>

struct HeadRigPendulumState {
    float earringAngleRad{}, earringVelRad{}, irisJellyX{}, irisJellyY{};
    float irisVelX{}, irisVelY{}, lashLagL{}, lashLagR{};
};

// Mirror createHeadRigPendulumSolver. Only frame-boundary values are float32.
// The unconstrained oscillator position is retained across steps, so the
// soft limit dissipates no extra energy and never clips the gravity offset.
class GravityPendulumSolver {
    struct Mode { float x{}, v{}; };
    Mode ear, irisX, irisY;
    float lastX{}, lastZ{}, lastL = .85f, lastR = .85f, left{}, right{};

    static double f(double x) { return double(float(x)); }
    static float soft(double x, double limit) { return float(limit*std::tanh(x/limit)); }
    static void advance(Mode& m, double k, double d, double h, double kick) {
        const double q = k-d*d, w = std::sqrt(std::abs(q)), a = w*h, decay = std::exp(-d*h);
        const double c = decay*(q<0 ? std::cosh(a) : std::cos(a));
        const double s = decay*(w==0 ? h : (q<0 ? std::sinh(a) : std::sin(a))/w);
        const double x = (c+d*s)*m.x+s*m.v;
        const double v = (c-d*s)*m.v-k*s*m.x+kick;
        m.x = float((c+d*s)*x+s*v);
        m.v = float((c-d*s)*v-k*s*x);
    }

public:
    void Reset() { *this = {}; }

    HeadRigPendulumState GetState(const HeadRigPendulumConfig& cfg) const {
        const double rest = -(double(lastZ)*22*std::numbers::pi/180)*f(cfg.gravityGain);
        const double limit = f(cfg.maxAngleRad);
        return {float(rest+limit*std::tanh(ear.x/limit)), ear.v,
                soft(irisX.x,.15),soft(irisY.x,.15),irisX.v,irisY.v,soft(left,.25),soft(right,.25)};
    }

    HeadRigPendulumState Step(double dtSec, const HeadRigParamState& p, const HeadRigPendulumConfig& cfg) {
        if (!(dtSec>0) || !std::isfinite(dtSec) || !std::isfinite(p.angleX) ||
            !std::isfinite(p.angleZ) || !std::isfinite(p.eyeLOpen) || !std::isfinite(p.eyeROpen))
            return GetState(cfg);
        const double dt = std::min(dtSec,1./30), h = dt/2;
        const double x = f(p.angleX), z = f(p.angleZ), l = f(p.eyeLOpen), r = f(p.eyeROpen);
        const double dx = x-lastX, dz = z-lastZ, dl = l-lastL, dr = r-lastR;
        lastX = float(x); lastZ = float(z); lastL = float(l); lastR = float(r);
        if (cfg.enabled) {
            advance(ear,f(cfg.stiffness)*4.6,f(cfg.damping),h,(dx*6-dz*3)*f(cfg.headAccelGain));
            const double k = f(cfg.irisJellyStiffness)*4, d = f(cfg.irisJellyDamping)*1.35;
            const double gain = f(cfg.irisJellyGain);
            const double blink = dl*dr>0 ? (dl>0 ? 1 : -1)*std::min(std::abs(dl),std::abs(dr)) : 0;
            advance(irisX,k,d,h,-dx*gain*16);
            advance(irisY,k,d,h,blink*gain*22);
            const double decay = std::exp(-24*h);
            left = float((left*decay-dl*.18)*decay);
            right = float((right*decay-dr*.18)*decay);
        }
        return GetState(cfg);
    }
};
