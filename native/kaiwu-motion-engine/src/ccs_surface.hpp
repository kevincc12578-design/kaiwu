#pragma once
#include "headrig_schema.hpp"
#include <algorithm>
#include <cmath>
#include <numbers>
#include <memory>

namespace headrig {
enum class Binding { Face, EyeL, EyeR, Ear, Neck, Rear, Shadow, Side, Front };

// Mirror makeCcsKernel. Right handed, IPD = 1, angles supplied in degrees.
struct CcsSurface {
    static constexpr double rad=std::numbers::pi/180;
    static double smooth(double v) {
        double u=std::clamp(v,0.,1.);
        return u*u*(3-2*u);
    }
    static double phi(double r) {return std::pow(std::max(0.,1-r),4)*(4*r+1);}
    // Two separable Lipschitz envelopes followed by a quadratic B-spline.
    // The component derivatives are convex combinations of node differences.
    struct Field {
        static constexpr int step=32,half=2*step,size=2*half+1;
        std::vector<double> lo=std::vector<double>(size*size);
        template<class F> void build(double gradient,F raw,double outer=.5) {
            std::vector<double> hi(size*size);
            for(int i=0;i<size*size;i++) lo[i]=hi[i]=raw(double(i%size-half)/step,double(i/size-half)/step);
            double d=gradient*(1-1e-8)/(std::sqrt(2.)*step);
            auto relax=[&](int i,int j) {
                lo[i]=std::min(lo[i],lo[j]+d); hi[i]=std::max(hi[i],hi[j]-d);
            };
            for(int axisStep:{1,size}) for(int i=0;i<size;i++) {
                int start=i*(axisStep==1?size:1);
                for(int k=1;k<size;k++) relax(start+k*axisStep,start+(k-1)*axisStep);
                for(int k=size-2;k>=0;k--) relax(start+k*axisStep,start+(k+1)*axisStep);
            }
            for(int i=0;i<size*size;i++) lo[i]=lo[i]*(1-outer)+hi[i]*outer;
        }
        double operator()(double x,double y) const {
            double a=std::clamp(x*step+half,1.,double(size-2)),b=std::clamp(y*step+half,1.,double(size-2));
            int i=int(a+.5),j=int(b+.5);
            double u=a-i,v=b-j;
            auto sample=[&](int k) {
                return .5*(.5-u)*(.5-u)*lo[k-1]+(.75-u*u)*lo[k]+.5*(.5+u)*(.5+u)*lo[k+1];
            };
            int k=j*size+i;
            return .5*(.5-v)*(.5-v)*sample(k-size)+(.75-v*v)*sample(k)+.5*(.5+v)*(.5+v)*sample(k+size);
        }
    };
    CcsAnchorsV1 anchors;
    CcsSurfaceConfigV1 cfg;
    static constexpr Anchor leftEye{-.5,0},rightEye{.5,0};
    std::shared_ptr<const Field> height,base;
    double theta,tilt,st,ct,sp,cp,sr,cr,shadowGain;
    bool neutral;
    Anchor leftCenter,rightCenter;

    CcsSurface(double yaw=0,double pitch=0,double roll=0,const CcsAnchorsV1& a={},const CcsSurfaceConfigV1& c={}):
        anchors(a),cfg(c) {
        // Immutable snapshots keep live surfaces valid after a project switch.
        struct Cache {
            CcsAnchorsV1 key;
            CcsSurfaceConfigV1 cfg;
            Field base,face;
        };
        static thread_local std::shared_ptr<const Cache> cached;
        if (!cached || cached->key!=a || cached->cfg!=c) {
            auto next=std::make_shared<Cache>();
            next->key=a; next->cfg=c;
            auto [chinX,chinY]=a.chinBottomCcs;
            double depth=std::max(.1,std::abs(chinY));
            auto rawBase=[&](double x,double y) {
                double t=smooth((-y/depth-.24)/.76);
                double rx=a.cheekHalfWidthCcs+(a.jawHalfWidthCcs-a.cheekHalfWidthCcs)*t;
                return c.skullDepthRz*std::sqrt(std::max(0.,1-std::pow(std::abs((x-chinX*t)/rx),c.superEllipsePower)-
                    std::pow((y+.12)/(depth*1.42),2)));
            };
            // Inscribed shell, leaving 55% of the slope budget for relief.
            next->base.build(c.maxHeightGradient*.45,rawBase,.05);
            next->face.build(c.maxHeightGradient,[&](double x,double y) {
                auto bump=[&](double cx,double cy,double w,double h) {
                    return phi(std::sqrt(std::pow((x-cx)/w,2)+std::pow((y-cy)/h,2)));
                };
                double nose=c.noseReliefMax*bump(a.noseTipCcs[0],a.noseTipCcs[1],.24,.39);
                double orbit=c.eyeSocketDepth*(bump(-.5,0,.40,.29)+bump(.5,0,.40,.29));
                double s=(x-a.mouthCenterCcs[0])/.38;
                double lips=c.mouthProtrusion*std::max(0.,1-s*s)*phi(std::abs(y-a.mouthCenterCcs[1])/.46);
                return next->base(x,y)+nose+orbit+lips;
            });
            cached=std::move(next);
        }
        height=std::shared_ptr<const Field>(cached,&cached->face);
        base=std::shared_ptr<const Field>(cached,&cached->base);
        if (!c.enabled) yaw=pitch=roll=0;
        // C-infinity join between the two one-sided safety envelopes.
        auto blend=[](double v){return v>0?std::exp(-1/v):0.;};
        double up=blend(1-pitch),down=blend(1+pitch);
        double cap=(a.pitchUpMaxSafeDeg*up+a.pitchDownMaxSafeDeg*down)/(up+down);
        theta=a.yawMaxSafeDeg*std::tanh(yaw/a.yawMaxSafeDeg)*rad;
        tilt=cap*std::tanh(pitch/cap)*rad;
        st=std::sin(theta); ct=std::cos(theta); sp=std::sin(tilt); cp=std::cos(tilt);
        sr=std::sin(roll*rad); cr=std::cos(roll*rad);
        shadowGain=c.noseShadowMaxOpacity*std::abs(st)/std::sin(a.yawMaxSafeDeg*rad);
        neutral=!yaw&&!pitch&&!roll;
        leftCenter=project(-.5,0);
        rightCenter=project(.5,0);
    }
    Anchor projectCcsPoint(double x,double y,double z) const {
        return projectCcsPoint(x,y,z,anchors.pivotHeadCcs);
    }
    Anchor projectCcsPoint(double x,double y,double z,const CcsPivot& pivot) const {
        if(neutral) return {x,y};
        auto [ox,oy,oz]=pivot;
        double dx=x-ox,dy=y-oy,dz=z-oz,h=cp*dy-sp*dz,d=sp*dy+cp*dz;
        double a=ct*dx+st*d,b=-st*dx+ct*d+oz,k=1+.65*(b-z)/(8-b);
        return {(cr*a-sr*h+ox)*k,(sr*a+cr*h+oy)*k};
    }
    Anchor project(double x,double y,Binding layer=Binding::Face) const {
        if(neutral) return {x,y};
        if(layer==Binding::EyeL || layer==Binding::EyeR) {
            bool left=layer==Binding::EyeL;
            auto [cx,cy]=left?leftEye:rightEye;
            auto [a,b]=left?leftCenter:rightCenter;
            double k=cfg.animeEyeDamping,gh=1-cfg.farEyeHeightCompress*std::pow(std::max(0.,left?-st:st),2);
            double dx=x-cx,dy=(y-cy)*gh;
            auto [px,py]=projectCcsPoint(x,cy+dy,(*height)(x,cy+dy));
            return {a+k*(px-a)+(1-k)*(cr*dx-sr*dy),b+k*(py-b)+(1-k)*(sr*dx+cr*dy)};
        }
        const auto& head=anchors.pivotHeadCcs;
        if(layer==Binding::Neck) {
            const auto& neck=anchors.pivotNeckCcs;
            double z=(*height)(x,y),w=smooth((head[1]-y)/std::max(.1,head[1]-neck[1]))*.10;
            auto [a,b]=projectCcsPoint(x,y,z);
            auto [u,v]=projectCcsPoint(x,y,z,neck);
            return {a+(u-a)*w,b+(v-b)*w};
        }
        const auto& shell=cfg.hairShellOffsets;
        double z=layer==Binding::Face?(*height)(x,y):layer==Binding::Ear?-.30:
            layer==Binding::Rear?head[2]-(*base)(x,y)+shell.rearHair:
            (*base)(x,y)+(layer==Binding::Shadow?shell.shadowPatch:layer==Binding::Side?shell.hairSide:shell.hairFront);
        return projectCcsPoint(x,y,z);
    }
    double rootWeight(double s) const {return 1-smooth((s-.28)/.72);}
};
} // namespace headrig
