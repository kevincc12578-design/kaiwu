#include "headrig_renderer.hpp"
#include "win32_host.hpp"
#include <bit>

namespace headrig {
HeadRigParamState Pose(std::string_view name, const HeadRigParamState& base) {
    auto p = base;
    if (name=="neutral") return p;
    if (name=="vowel-a" || name=="vowel-i" || name=="vowel-u" || name=="vowel-e" || name=="vowel-o") {
        p.mouthSkew = p.mouthPucker = p.mouthFunnel = 0;
        switch (name.back()) {
            case 'a': p.mouthOpen=1; p.mouthForm=.22; break;
            case 'i': p.mouthOpen=.23; p.mouthForm=.96; break;
            case 'u': p.mouthOpen=.36; p.mouthForm=-.46; p.mouthPucker=1; break;
            case 'e': p.mouthOpen=.58; p.mouthForm=.66; break;
            case 'o': p.mouthOpen=.89; p.mouthForm=-.38; p.mouthFunnel=1; break;
        }
        return p;
    }
    if (name=="turn-l") p.angleX = -1;
    else if (name=="turn-r") p.angleX = 1;
    else if (name=="up") p.angleY = 1;
    else if (name=="down") p.angleY = -1;
    else if (name=="wink-l") p.eyeLOpen = 0;
    else if (name=="wink-r") p.eyeROpen = 0;
    else if (name=="smile") {
        p.eyeLSmile = p.eyeRSmile = 1;
        p.eyeLOpen = p.eyeROpen = .09;
        p.browLAngle = p.browRAngle = .35;
        p.mouthForm = 1; p.mouthOpen = .6; p.mouthSkew = 0;
    } else if (name=="mouth-o") {
        p.mouthForm = -.78; p.mouthOpen = 1; p.mouthSkew = 0;
        p.eyeLOpen = p.eyeROpen = 1;
        p.browLY = p.browRY = .8;
    } else if (name=="mouth-fang") {
        p.mouthForm = p.mouthOpen = 1; p.mouthSkew = 0;
        p.eyeLSmile = p.eyeRSmile = .4;
    } else if (name=="mouth-skew") {
        p.mouthForm = .35; p.mouthOpen = .18; p.mouthSkew = 1;
        p.browLY = .65; p.browRAngle = -.52; p.eyeROpen = .46;
    } else if (name=="pout") {
        p.mouthForm = -1; p.mouthOpen = p.mouthSkew = 0;
        p.browLAngle = p.browRAngle = -.65;
    } else if (name=="tilt-stop") p.angleZ = 1;
    else throw host::Error(KM_ERR_INVALID_ARG,"Unknown HeadRig pose: "+std::string(name));
    return p;
}

HeadRigPendulumState Snapshot(const HeadRigParamState& p, const HeadRigPendulumConfig& cfg, bool stop) {
    GravityPendulumSolver solver;
    auto initial = p;
    if (stop) { initial.angleX = -.5; initial.angleZ = -.45; }
    // Static poses start at rest, without an implicit impulse from neutral.
    auto off = cfg;
    off.enabled = false;
    auto result = solver.Step(1./60,initial,off);
    if (stop) for (int i=0; i<6; ++i) result = solver.Step(1./60,p,cfg);
    return result;
}

HeadRigParamState Performance(double seconds, const HeadRigParamState& base) {
    struct Key { double time; std::string_view name; };
    static constexpr Key keys[]{
        {0,"neutral"},{.56,"turn-l"},{1.48,"turn-r"},{2.02,"neutral"},
        {2.42,"up"},{3.05,"down"},{3.43,"neutral"},{3.65,"wink-l"},
        {3.9,"neutral"},{4.13,"wink-r"},{4.36,"neutral"},{4.94,"smile"},
        {5.48,"mouth-o"},{5.96,"mouth-fang"},{6.46,"mouth-skew"},
        {6.75,"tilt-stop"},{7.76,"tilt-stop"},{8,"neutral"}
    };
    using Channels = std::array<double,sizeof(HeadRigParamState)/sizeof(double)>;
    size_t i = 1;
    while (i+1<std::size(keys) && seconds>keys[i].time) ++i;
    auto [start,from] = keys[i-1];
    auto [end,to] = keys[i];
    const double t = std::clamp((seconds-start)/(end-start),0.,1.);
    auto a = std::bit_cast<Channels>(Pose(from,base)), b = std::bit_cast<Channels>(Pose(to,base));
    for (size_t j=0; j<a.size(); ++j) a[j] = std::lerp(a[j],b[j],t*t*(3-2*t));
    auto p = std::bit_cast<HeadRigParamState>(a);
    // A small independent gaze track keeps the hold after the stop alive.
    p.eyeBallX = std::clamp(p.eyeBallX+.19*std::sin(2*std::numbers::pi*seconds/2.),-1.,1.);
    p.eyeBallY = std::clamp(p.eyeBallY+.11*std::sin(2*std::numbers::pi*seconds/1.6),-1.,1.);
    return p;
}
} // namespace headrig
