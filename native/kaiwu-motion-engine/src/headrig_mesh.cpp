#include "ccs_surface.hpp"
#include "headrig_mesh.hpp"
#include <charconv>
#include <span>

namespace headrig {
namespace {
using std::abs;
using std::cos;
using std::sin;
using std::sqrt;
using std::max;
using std::min;
constexpr double pi = std::numbers::pi;
constexpr auto white = "#FFFFFF";

struct Pt { double x,y; };
struct Pair { Pt upper,lower; };
using Tex = HeadTexture;
constexpr std::array rows{0.,.025,.075,.15,.25,.36,.46,.5,.59,.68,.77,.85,.92,.975,1.};
double smooth(double a) {
    double t=std::clamp(a,0.,1.);
    return t*t*(3-2*t);
}
// Asset registration is the only bridge between the legacy paint units and IPD.
struct Registration {
    double W,H,fx,fy,unit,ex,ey,c,s;
    CcsAnchorsV1 points;
    Anchor toCcs(Pt v) const {
        double x=(v.x-ex)/206,y=(v.y-ey)/206;
        return {c*x+s*y,s*x-c*y};
    }
    Pt fromCcs(Anchor v) const {
        return {ex+206*(c*v[0]+s*v[1]),ey+206*(s*v[0]-c*v[1])};
    }
    explicit Registration(const HeadRigProjectV1& project) {
        const auto& pack=project.layeredPack;
        W=pack?pack->canvasWidth:720; H=pack?pack->canvasHeight:720;
        const Nb3Registration source=pack?static_cast<const Nb3Registration&>(*pack):
            Nb3Registration{{.5,.5},{257./720,390./720},{463./720,390./720},{.5,511./720}};
        const auto& [face,l,r,mouth]=source;
        fx=face[0]*W; fy=face[1]*H;
        if (project.ccsAnchors) points=*project.ccsAnchors;
        else {
            double dx=(r[0]-l[0])*W,dy=(r[1]-l[1])*H;
            points.ipdPx=std::hypot(dx,dy);
            if(!points.ipdPx) points.ipdPx=206;
            points.eyeMidAsset={(l[0]+r[0])*.5,(l[1]+r[1])*.5};
            points.eyeAxisRad=std::atan2(dy,dx);
            points.isTopBleed=pack && (pack->parts[size_t(Tex::rearHair)].isTopBleed ||
                pack->parts[size_t(Tex::hairFront)].isTopBleed);
        }
        unit=points.ipdPx/206;
        c=cos(points.eyeAxisRad); s=sin(points.eyeAxisRad);
        ex=(points.eyeMidAsset[0]*W-fx)/unit; ey=(points.eyeMidAsset[1]*H-fy)/unit;
        if(!project.ccsAnchors) {
            auto center=toCcs({0,0});
            auto m=toCcs({(mouth[0]*W-fx)/unit,(mouth[1]*H-fy)/unit});
            points.mouthCenterCcs=m;
            points.noseTipCcs={m[0]*.5,m[1]*.45};
            points.chinBottomCcs={center[0],min(center[1]-265./206,m[1]-.18)};
        }
    }
};
struct SkullSurface {
    const HeadRigParamState& p;
    SkullSurfaceConfigV1 cfg;
    const CcsSurface& ccs;
    const Registration& asset;
    double turn=sin(ccs.theta)/sin(28*std::tanh(35./28)*pi/180),lift=ccs.tilt?2*sin(p.angleY*pi/6):0;
    Pt project(Pt v, Binding layer=Binding::Face) const {
        const auto [x,y]=asset.toCcs(v);
        return asset.fromCcs(ccs.project(x,y,layer));
    }
    Pt bodyPoint(double a,double b,double attach,double collar,double weight=1,double raise=0) const {
        double x=std::clamp(15*p.bodyAngleX+3*p.angleX,-15.,15.);
        double y=std::clamp(15*p.bodyAngleY+3*p.angleY,-15.,15.);
        double z=std::clamp(15*p.bodyAngleZ,-15.,15.);
        double h=b-collar,k=1+.012*p.posZ;
        double bx=k*a+.6*x+9*p.posX-.002*z*h;
        double by=collar+k*h-.45*y+7*p.posY;
        auto head=project({a,b+raise},Binding::Neck);
        return {a+weight*((bx-a)*(1-attach)+(head.x-a)*attach),
                b+weight*((by-b)*(1-attach)+(head.y-b)*attach)};
    }
};
struct Paint {
    std::string_view gradient{};
    double opacity = 1;
    bool feather{};
    HeadTexture texture = HeadTexture::Count;
    unsigned write{}, clip{}, ear{};
    bool edgeAA{}, alphaOnly{}, world{};
    enum Fade { None, Inside, Stroke } fade{};
    std::span<const double> weights{};
};

Color rgb(std::string_view hex, double opacity = 1) {
    unsigned n{};
    std::from_chars(hex.data()+1,hex.data()+hex.size(),n,16);
    return {float(n>>16)/255,float((n>>8)&255)/255,float(n&255)/255,float(opacity)};
}

// Match evaluateHeadRigGeometry on the 720-unit artboard. Keep the fan/strip
// primitives in z buckets until submission. A strip can represent a concave
// aperture without covering the space between the ends of a closed lid.
struct Painter {
    Mesh& mesh;
    Pass pass;
    SkullSurface skull;
    bool bangs;
    const HeadRigStyleRecipe& recipe;
    std::array<std::vector<Batch>,31> layers{};
    Pt origin{};
    double cs = 1, sn = 0;
    Binding binding=Binding::Face;
    // For top-bleed layers only, distribute the cut-edge displacement
    // over one IPD to avoid stretching a single clamped texture row.
    std::optional<double> bleedEdge;
    Pt projectHair(Pt v) const {
        auto pt=skull.project(v,binding);
        if (bleedEdge) {
            double edge=*bleedEdge,t=(v.y-edge)/206;
            if (t<1) pt.y-=max(0.,skull.project({v.x,edge},binding).y-edge)*(1-smooth(t));
        }
        return pt;
    }
    bool garment=false;
    double collar=311;

    void emit(int z, std::span<const Pt> pts, std::string_view hex, Paint paint, bool strip,
              std::span<const Pt> uv={}) {
        if (bangs && (z==18 || z==19)) {
            auto overlay=paint;
            overlay.opacity*=z==19?skull.cfg.translucentBrowAlpha:skull.cfg.translucentLashAlpha;
            overlay.clip=6;
            emit(z+9,pts,hex,overlay,strip,uv);
        }
        if (bangs && (z==24 || (z==25 && paint.texture==Tex::Count))) {
            auto shadow=paint;
            shadow.gradient={}; shadow.clip=4; shadow.opacity=skull.cfg.bangsShadowOpacity;
            origin={11*skull.turn,13-6*skull.lift};
            auto saved=binding;
            binding=Binding::Shadow;
            emit(12,pts,recipe.skinShadowHex,shadow,strip,uv);
            binding=saved;
            origin={};
            paint.write=6;
        }
        if (pass==Pass::WithoutContents && paint.clip && paint.clip<=3) return;
        if (pass==Pass::Apertures && (!paint.write || paint.write>3)) return;
        if (pass==Pass::Ears && !paint.ear && z!=10 && z!=7) return;
        const auto mode = paint.write ? Stencil::Write : paint.clip ? Stencil::Test : Stencil::Off;
        const unsigned ref = paint.write+paint.clip;
        if (pass==Pass::Apertures || pass==Pass::Ears) {
            auto id = pass==Pass::Ears ? paint.ear : ref;
            hex = id==1 ? "#ff0000" : id==2 ? "#00ff00" : id==3 ? "#0000ff" : "#000000";
            auto texture=paint.texture;
            paint = {};
            paint.texture=texture;
            paint.alphaOnly=true;
        }
        auto first = uint32_t(mesh.vertices.size());
        Pt lo = pts.front(), hi = lo, center{};
        for (auto v : pts) {
            lo.x = min(lo.x,v.x); lo.y = min(lo.y,v.y);
            hi.x = max(hi.x,v.x); hi.y = max(hi.y,v.y);
            center.x += v.x; center.y += v.y;
        }
        center.x /= double(pts.size());
        center.y /= double(pts.size());
        Color a = rgb(hex,paint.opacity);
        Color b = paint.gradient.empty() ? a : rgb(paint.gradient,paint.opacity);
        auto vertex = [&](Pt v, size_t index=0) {
            float u = float((v.x-lo.x)/max(1e-9,hi.x-lo.x));
            float t = float((v.y-lo.y)/max(1e-9,hi.y-lo.y));
            if (!uv.empty()) {u=float(uv[index].x); t=float(uv[index].y);}
            else if (paint.texture==Tex::HairFront)
                u=float((v.x-pts[0].x-t*(pts[3].x-pts[0].x))/(pts[1].x-pts[0].x));
            else if (z==25 && paint.texture==Tex::Count)
                t=float(.82*smooth((v.y+160)/(pts.back().y+160)));
            else if (paint.edgeAA || paint.fade) t=float(index%2);
            Color color{a.r+t*(b.r-a.r),a.g+t*(b.g-a.g),a.b+t*(b.b-a.b),
                        a.a*(paint.weights.empty()?1.f:float(paint.weights[index]))};
            Pt pos{origin.x+cs*v.x-sn*v.y,origin.y+sn*v.x+cs*v.y};
            if (garment) pos=skull.bodyPoint(pos.x,pos.y,0,collar);
            else if (!paint.world) pos=projectHair(pos);
            float effect=paint.alphaOnly?3.f:paint.fade==Paint::Inside?5.f:paint.fade==Paint::Stroke?6.f:
                         paint.edgeAA?1.f:paint.feather?2.f:0.f;
            return Vertex{float(pos.x),float(pos.y),u,t,color,effect};
        };
        auto& dst = mesh.vertices;
        Vertex mid = vertex(center);
        for (size_t i=strip ? 2 : 0; i<pts.size(); ++i) {
            dst.push_back(strip ? vertex(pts[i-2],i-2) : mid);
            dst.push_back(vertex(pts[strip ? i-1 : i],strip ? i-1 : i));
            dst.push_back(vertex(pts[strip ? i : (i+1)%pts.size()],strip ? i : (i+1)%pts.size()));
        }
        layers[z+1].push_back({first,uint32_t(dst.size())-first,mode,ref,paint.texture});
    }

    void finish() {
        for (auto& layer : layers) for (auto b : layer) {
            if (!mesh.batches.empty()) {
                auto& last = mesh.batches.back();
                if (last.start+last.count==b.start && last.stencil==b.stencil &&
                    last.ref==b.ref && last.texture==b.texture) {
                    last.count += b.count;
                    continue;
                }
            }
            mesh.batches.push_back(b);
        }
    }
    void fan(int z, std::initializer_list<Pt> pts, std::string_view color, Paint paint = {}) {
        emit(z,pts,color,paint,false);
    }
    void oval(int z, double cx, double cy, double rx, double ry, std::string_view color,
              Paint paint = {}, int n = 32) {
        std::array<Pt,64> pts;
        for (int i=0; i<n; ++i) pts[i] = {cx+rx*cos(2*pi*i/n),cy+ry*sin(2*pi*i/n)};
        emit(z,{pts.data(),size_t(n)},color,paint,false);
    }
    template<class F> void band(int z, std::string_view color, F at, Paint paint = {}, int n=32) {
        std::array<Pt,130> pts;
        for (int i=0; i<=n; ++i) {
            Pair pair = at(i*2./n-1);
            pts[2*i] = pair.upper; pts[2*i+1] = pair.lower;
        }
        emit(z,{pts.data(),size_t(2*n+2)},color,paint,true);
    }
    void jewel(int z, double cx, double cy, double radius, std::string_view color,
               std::string_view shape, Paint paint = {}) {
        if (shape=="heart") {
            band(z,color,[&](double u) {
                double v = sqrt(max(0.,1-u*u)), px = cx+radius*u;
                return Pair{{px,cy-radius*(.5+sqrt(abs(u)))*v},{px,cy+radius*(1-abs(u))}};
            },paint);
        } else {
            int n = shape=="star" ? 10 : 8;
            std::array<Pt,10> pts;
            for (int i=0; i<n; ++i) {
                double a = 2*pi*i/n, radiusAt = radius*(i%2 ? .38 : 1.);
                pts[i] = {cx+radiusAt*sin(a),cy-radiusAt*cos(a)};
            }
            emit(z,{pts.data(),size_t(n)},color,paint,false);
        }
    }

    void earring(const HeadRigStyleRecipe& r, int z, Pt anchor, double angle) {
        origin = anchor;
        cs = cos(angle); sn = sin(angle);
        const auto& metal = r.earringHex;
        oval(z,0,0,10,10,metal,{white});
        oval(z,-2,-2,4,4,white);
        bool chain = r.earringStyle=="ring-chain";
        double len = chain ? 92 : 118;
        fan(z,{{-2,5},{2,5},{1.5,len},{-1.5,len}},metal);
        for (int j=1; j<=3; ++j) oval(z,0,len*j/4,4,5,metal,{white},12);
        if (chain) {
            band(z,metal,[&](double u) {
                return Pair{{20*sin(u*pi),len+20*cos(u*pi)},{15*sin(u*pi),len+15*cos(u*pi)}};
            },{white});
            jewel(z,0,len,10,r.irisPrimaryHex,"star");
        } else if (r.earringStyle=="gem-heart") {
            jewel(z,0,len,24,metal,"heart",{r.blushHex});
            oval(z,-10,len-11,5,3,white);
        } else {
            fan(z,{{0,len-27},{14,len},{0,len+34},{-14,len}},metal,{white});
            fan(z,{{0,len-22},{0,len+19},{-10,len}},white,{.opacity=.82});
        }
        origin = {}; cs = 1; sn = 0;
    }

    void eye(const HeadRigStyleRecipe& r, const HeadRigParamState& p, const HeadRigPendulumState& physics,
             double s, bool custom) {
        const bool l = s<0;
        binding=l?Binding::EyeL:Binding::EyeR;
        const auto [cx,cy]=skull.asset.fromCcs({s*.5,0});
        const double scale=r.eyeScale,w=73*scale;
        const double open = l ? p.eyeLOpen : p.eyeROpen, smile = l ? p.eyeLSmile : p.eyeRSmile;
        const double lag = l ? physics.lashLagL : physics.lashLagR;
        const unsigned mask = l ? 1u : 2u;
        const Paint clip{.clip=mask};
        double blushX = cx+s*29;
        oval(14,blushX,cy+57,65,32,r.blushHex,{.opacity=r.blushOpacity,.feather=true,.clip=4});
        for (int j=0; j<3; ++j) {
            double bx = blushX+j*10-10;
            fan(14,{{bx-3,cy+61},{bx+1,cy+51},{bx+3,cy+51},{bx,cy+61}},r.blushHex,{.opacity=.65,.clip=4});
        }
        auto lids = [&](double u) {
            double arch = 1-u*u, base = cy-7*s*u+scale*arch*(15-38*smile);
            double aperture = scale*arch*open*(1-.45*smile);
            return Pair{{cx+w*u,base-71*aperture},{cx+w*u,base+31*aperture}};
        };
        mesh.eyeWidths[l?0:1]=skull.project(lids(1).upper,binding).x-skull.project(lids(-1).upper,binding).x;
        band(15,"#DBD4E6",lids,{.gradient=white,.write=mask},64);
        band(16,r.lashHex,[&](double u) {
            auto a=lids(u).upper;
            return Pair{a,{a.x,a.y+18*(1-u*u)}};
        },{.opacity=.28,.clip=mask},64);
        double ix = cx+p.eyeBallX*w*.42+double(physics.irisJellyX)*w;
        double iy = cy-p.eyeBallY*26+scale*2+double(physics.irisJellyY)*36;
        double rx = w*.62*(1.+physics.irisJellyX), ry = 54*scale*(1.+physics.irisJellyY);
        if (custom) {
            oval(16,ix,iy,rx,ry,white,{.texture=l ? HeadTexture::IrisL : HeadTexture::IrisR,.clip=mask});
        } else {
            oval(16,ix,iy,rx,ry,r.lashHex,clip);
            oval(16,ix,iy,rx*.93,ry*.93,r.irisPrimaryHex,{.gradient=r.irisSecondaryHex,.clip=mask});
            band(16,r.irisSecondaryHex,[&](double u) {
                double arc=sqrt(1-u*u),a=ix+u*rx*.79-12.*physics.irisJellyX;
                double b=iy+ry*.12-13.*physics.irisJellyY;
                return Pair{{a,b+ry*.38*arc},{a,b+ry*.74*arc}};
            },clip);
            if (r.pupilStyle=="heart" || r.pupilStyle=="star")
                jewel(16,ix,iy,rx*.54,r.lashHex,r.pupilStyle,clip);
            else oval(16,ix,iy,rx*(r.pupilStyle=="cat" ? .14 : .41),ry*.52,r.lashHex,clip);
            double hx = ix-rx*.43+50.*physics.irisJellyX, hy = iy-ry*.44+52.*physics.irisJellyY;
            oval(16,hx,hy,rx*.25,ry*.18,white,clip);
            jewel(16,ix+rx*.52-28.*physics.irisJellyX,iy+ry*.29-32.*physics.irisJellyY,rx*.22,white,"spark",clip);
            oval(16,ix-rx*.25,iy+ry*.64,3,3,white,clip,12);
        }
        band(17,r.lashHex,[&](double u) {
            auto b = lids(u).lower;
            return Pair{b,{b.x,b.y+3*(1+s*u)*open}};
        },{.opacity=.70,.edgeAA=true},64);
        band(18,r.lashHex,[&](double u) {
            auto a = lids(u).upper;
            double thickness = (1-u*u)*7+4*(1+s*u);
            return Pair{{a.x,a.y-thickness},{a.x,a.y+1}};
        },{.edgeAA=true},skull.cfg.lashConformBend?64:48);
        for (int j=0; j<2; ++j) {
            auto [px,top] = lids(s*(.96-j*.14)).upper;
            fan(18,{{px-s*10,top-12},{px+s*(28-j*10),top-21-j*8-45*lag},{px+s*3,top+1}},r.lashHex);
        }
        double by = l ? p.browLY : p.browRY, tilt = l ? p.browLAngle : p.browRAngle;
        band(19,r.browHex,[&](double u) {
            double bx = cx+w*.82*u, y0 = cy-85-27*by+s*u*22*tilt-(1-u*u)*(13+6*tilt);
            double thick = r.browThickness*(5-2*s*u)*sqrt(1-u*u);
            return Pair{{bx,y0-thick},{bx,y0+thick}};
        });
    }

    void mouth(const HeadRigStyleRecipe& r, const HeadRigParamState& p, Pt rest, std::string_view lipColor, bool pack) {
        binding=Binding::Face;
        const double funnel=p.mouthFunnel,pucker=p.mouthPucker;
        const double mx = rest.x, my = rest.y-3*pucker, form = p.mouthForm, open = p.mouthOpen;
        const double mw = (42+22*form+11*open)*(1-.29*funnel-.36*pucker);
        auto lips = [&](double u) {
            double arch = 1-u*u, py = my-(21*form*u*u+23*p.mouthSkew*u*(.65+.35*u*u));
            double gap = open*(63+12*form+19*funnel-8*pucker)*arch*(1+.12*p.mouthSkew*u);
            return Pair{{mx+mw*u,py-gap*.33},{mx+mw*u,py+gap*.67}};
        };
        if (open>0) {
            band(21,r.mouthInnerHex,lips,{.gradient=lipColor,.write=3});
            const Paint clip{.clip=3};
            oval(22,mx,my+open*48,mw*.84,open*29,r.blushHex,clip);
            band(22,"#FFFDF9",[&](double u) {
                auto [px,top] = lips(u).upper;
                return Pair{{px,top-3},{px,top+min(12.,open*17)}};
            },clip);
            if (r.fangsEnabled) for (double s : {-1.,1.}) {
                auto [px,top] = lips(s*.63).upper;
                fan(22,{{px-11,top+2},{px+11,top+2},{px-s*2,top+32}},"#FFFDF9",clip);
            }
        }
        auto stroke=[&](double u,Pt Pair::*edge,double h) {
            auto at=[&](double v){return skull.project(lips(v).*edge);};
            auto line=at(u),a=at(u-.001),b=at(u+.001);
            double slope=skull.cfg.uniformLipStroke?(b.y-a.y)/(b.x-a.x):0;
            double dy=h/sqrt(1+slope*slope),dx=-slope*dy;
            return Pair{{line.x-dx,line.y-dy},{line.x+dx,line.y+dy}};
        };
        double closed=pack?1-smooth(open/.3):0;
        if (closed>0) band(23,lipColor,[&](double u){return stroke(u,&Pair::upper,3.1-2.3*u*u);},
                           {.opacity=.42*closed,.world=true,.fade=Paint::Stroke},64);
        band(23,lipColor,[&](double u){return stroke(u,&Pair::upper,2.35-1.675*closed);},
             {.opacity=1-.28*closed,.edgeAA=true,.world=true,.fade=pack?Paint::Stroke:Paint::None},64);
        if (open>0) band(23,lipColor,[&](double u){return stroke(u,&Pair::lower,1.5);},
                         {.opacity=min(1.,open*4),.edgeAA=true,.world=true},64);
    }

    void hairFront(const HeadRigStyleRecipe& r, double sway) {
        binding=Binding::Front;
        bool bob=r.hairStyle=="short-bob";
        band(24,r.hairHex,[&](double u) {
            double arc=cos(u*pi/2),px=263*sin(u*pi/2);
            return Pair{{px,-58-277*arc},{px,-58-86*arc}};
        },{},48);
        for (int i=-3;i<=3;i++) {
            double side=i<0?-1.:1., d=abs(i)/3.;
            double start=-223+42*d*d,tip=-20-11*cos(i*2.3+.6);
            band(25,r.hairHex,[&](double u) {
                double a=(1+u)/2,k=1-a;
                double px=i*(40+12*a)+side*(bob?20:29)*4*a*k
                    +(1-skull.ccs.rootWeight(a))*sway*.65+a*a*(bob?9:-6);
                double py=start*k+tip*a,w=(48+4*d)*(1-a*a*a);
                return Pair{{px-w,py},{px+w,py}};
            },{r.browHex},48);
        }
        binding=Binding::Side;
        for (double s:{-1.,1.}) {
            band(25,r.hairHex,[&](double u) {
                double a=(1+u)/2,k=1-a;
                double px=s*(171*k*k+2*293*k*a+(bob?187:175)*a*a)
                    +sway*(1-skull.ccs.rootWeight(a));
                double py=-168*k+(bob?231:153)*a;
                double w=(34+13*sin(pi*a))*(1-a*a*a);
                return Pair{{px-w,py},{px+w,py}};
            },{r.browHex},48);
        }
        binding=Binding::Front;
        band(26,white,[&](double u) {
            double arc=cos(u*.91),px=263*sin(u*.91),py=-58-177*arc;
            return Pair{{px,py},{px,py+17*(1-u*u)}};
        },{.opacity=.31,.fade=Paint::Stroke},48);
    }
};

// Work in eye-spacing units around faceCenter. Only the final transform fits
// the image to the viewport. Sampling always uses full-canvas, undeformed UVs.
struct PackSkin {
    Painter& draw;
    const HeadRigProjectV1& project;
    const Nb3LayeredPackRef& pack;
    const SkullSurface& skull=draw.skull;
    const HeadRigParamState& p=skull.p;
    const Registration& asset;
    const HeadRigChains& chains;
    double W=asset.W,H=asset.H,fx=asset.fx,fy=asset.fy,unit=asset.unit;
    size_t backgroundEnd=0;
    double X(double a) const {return (a-fx)/unit;}
    double Y(double b) const {return (b-fy)/unit;}
    const auto& part(Tex key) const {return pack.parts[size_t(key)];}
    bool has(Tex key) const {return project.customTextures[size_t(key)].width!=0;}
    int jawCenter=int(pack.mouthCenter[0]*W), span=int(std::round(std::hypot(
        (pack.eyeRCenter[0]-pack.eyeLCenter[0])*W,(pack.eyeRCenter[1]-pack.eyeLCenter[1])*H)*.5));
    double limitY(double x) const {
        int col=std::clamp(int(x),jawCenter-span,jawCenter+span);
        return col<0 || col>=int(pack.jawSeam.size())?H:pack.jawSeam[col];
    }
    template<class F> void patch(Tex key,int z,int n,F at,Paint paint={},int steps=1) {
        if (!has(key)) return;
        paint.texture=key;
        auto [l,t,r,b]=part(key).bounds;
        std::array<Pt,130> pts,uv;
        std::array<double,130> weights{};
        if (!pack.jawSeam.empty() && (key==Tex::hairSideL || key==Tex::hairSideR)) paint.weights=weights;
        for (int j=0;j<steps;j++) {
            for (int i=0;i<=n;i++) for (int d=0;d<2;d++) {
                double u=double(i)/n, v=key==Tex::faceBase?rows[j+d]:double(j+d)/steps;
                double a=l+u*(r-l), y=t+v*(b-t);
                if (key==Tex::faceBase) y=min(y,limitY(a));
                if (!pack.jawSeam.empty() && (key==Tex::eyeUpperLashL || key==Tex::eyeUpperLashR)) {
                    bool left=key==Tex::eyeUpperLashL;
                    const auto& box=part(left?Tex::eyeScleraL:Tex::eyeScleraR).bounds;
                    auto eye=asset.fromCcs({left?-.5:.5,0});
                    double radius=(box[2]-box[0])*.5, cy=eye.y*unit+fy;
                    if (radius>0) {
                        double q=(left?-1:1)*(a-(eye.x*unit+fx))/radius;
                        y=min(cy+radius*(.39-.18*q),max(y,cy-radius*(.84+.29*q)));
                    }
                }
                if (!paint.weights.empty()) {
                    double py=Y(y);
                    weights[2*i+d]=1-smooth((py-95)/75)*(1-smooth((py-226)/55))*(1-smooth((abs(X(a))-115)/55));
                }
                pts[2*i+d]=at(X(a),Y(y),u,v);
                uv[2*i+d]={a/W,y/H};
            }
            draw.emit(z,{pts.data(),size_t(2*n+2)},white,paint,true,{uv.data(),size_t(2*n+2)});
        }
    }
    void hair(Tex key,int z,double sway) {
        if (!has(key)) return;
        draw.binding=key==Tex::rearHair?Binding::Rear:key==Tex::hairShadowPatch?Binding::Shadow:
            key==Tex::hairSideL||key==Tex::hairSideR?Binding::Side:Binding::Front;
        double skirt=skull.ccs.cfg.topBleedSkirtIpd;
        bool bleed=skirt>0 && (project.ccsAnchors?
            asset.points.isTopBleed && part(key).bounds[1]<=2:part(key).isTopBleed);
        if (bleed) draw.bleedEdge=Y(0);
        patch(key,z,12,[&](double a,double b,double u,double v) {
            auto links=key==Tex::rearHair||key==Tex::hairShadowPatch?(u<.5?chains.hairBackL:chains.hairBackR):
                key==Tex::hairSideL?chains.hairSideL:key==Tex::hairSideR?chains.hairSideR:chains.hairFront;
            double flow=0;
            for(size_t k=0;k<links.size();++k) flow+=55*links[k]*max(0.,v-double(k)/double(links.size()));
            return Pt{a+(1-skull.ccs.rootWeight(v))*(sway+flow),b};
        },{},12);
        if (bleed) {
            auto [l,t,r,b]=part(key).bounds;
            std::array<Pt,26> pts,uv;
            for(int i=0;i<=12;i++) {
                double x=l+i/12.*(r-l);
                auto top=skull.project({X(x),Y(t)-skirt*206},draw.binding);
                top.y=min(top.y,Y(0)-skirt*206);
                pts[2*i]=top; pts[2*i+1]=draw.projectHair({X(x),Y(t)});
                uv[2*i]=uv[2*i+1]={x/W,0};
            }
            draw.emit(z,pts,white,{.texture=key,.world=true},true,uv);
        }
        draw.bleedEdge.reset();
        draw.binding=Binding::Face;
    }
    void eye(double s,const HeadRigPendulumState& physics) {
        bool l=s<0;
        auto [ox,cy]=asset.fromCcs({s*.5,0});
        draw.binding=l?Binding::EyeL:Binding::EyeR;
        double by=l?p.browLY:p.browRY,tilt=l?p.browLAngle:p.browRAngle;
        double open=l?p.eyeLOpen:p.eyeROpen,smile=l?p.eyeLSmile:p.eyeRSmile;
        double lag=l?physics.lashLagL:physics.lashLagR;
        auto sclera=l?Tex::eyeScleraL:Tex::eyeScleraR;
        auto [left,top,right,bottom]=part(sclera).bounds;
        if (!has(sclera)) {right=W;bottom=H;}
        auto& edges=part(sclera).edges;
        double radius=(right-left)/unit/2;
        struct Lid {
            double top,bottom,line,k;
            double move(double b) const {return line+(b-line)*k;}
        };
        bool painted=has(l?Tex::eyeUpperLashL:Tex::eyeUpperLashR);
        double blink=painted?0:smooth(1-open/.32);
        auto crease=[&](double u){return cy+9+(12-38*smile)*(1-u*u)-5*s*u;};
        auto lid=[&](double a) {
            int col=int(min(right-1,max(left,std::floor(a*unit+fx))));
            auto edge=edges.empty()?Anchor{}:edges[col];
            double t=Y(edge[1]?edge[0]:top),b=Y(edge[1]?edge[1]:bottom);
            double u=(a-ox)/max(1.,radius),arch=max(0.,1-u*u);
            double line=painted?cy+13+(10-23*smile)*arch-4*s*u:
                (.27*t+.73*b-38*smile*arch)*(1-blink)+blink*crease(u);
            return Lid{t,b,line,open/.85*(1-.45*smile)};
        };
        unsigned mask=l?1u:2u;
        draw.mesh.eyeWidths[l?0:1]=skull.project({X(right),cy},draw.binding).x-
            skull.project({X(left),cy},draw.binding).x;
        if (painted) {
            draw.oval(13,ox,cy-7,radius*1.65,radius*1.04,
                "#44365f",{.opacity=.43,.feather=true,.clip=4});
            draw.band(14,"#57405f",[&](double u){
                double a=ox+radius*u; auto edge=lid(a); double y=edge.move(edge.top);
                return Pair{{a,y-27*(1-u*u)},{a,y+6}};
            },{.opacity=.26,.clip=4,.fade=Paint::Stroke},64);
        }
        patch(sclera,15,64,[&](double a,double b,double,double){return Pt{a,lid(a).move(b)};},{.write=mask});
        if (has(sclera)) {
            if (blink>0) for (bool shadow:{true,false}) {
                draw.band(shadow?17:18,shadow?project.recipe.mouthInnerHex:project.recipe.lashHex,[&](double u) {
                    double x=ox+radius*u,k=sqrt(1-u*u);
                    double y=crease(u)-(shadow?2*k:0),h=(shadow?7:2.3)*k;
                    return Pair{{x,y-h},{x,y+h}};
                },{.opacity=blink*(shadow?.28:.78),.edgeAA=true,.fade=Paint::Stroke},64);
            }
            if (painted) draw.band(16,"#5485b6",[&](double u){
                double a=ox+radius*u;
                return Pair{{a,Y(top)-20},{a,Y(bottom)+20}};
            },{.opacity=.29,.clip=mask},64);
            draw.band(16,project.recipe.lashHex,[&](double u) {
                double a=X(left+(1+u)*.5*(right-left)); auto edge=lid(a); double b=edge.move(edge.top);
                return Pair{{a,b},{a,b+(painted?33:14)*open}};
            },{.opacity=painted?.68:.21,.clip=mask,.fade=painted?Paint::Inside:Paint::None},64);
            for (bool highlight:{false,true}) {
                auto key=highlight?(l?Tex::eyeHighlightL:Tex::eyeHighlightR):(l?Tex::eyeIrisL:Tex::eyeIrisR);
                patch(key,16,highlight?1:12,[&](double a,double b,double u,double v){
                    double radial=(u-.5)*(u-.5)+(v-.5)*(v-.5);
                    double pupil=1-smooth(radial/.11),ring=smooth((v-.52)/.32)*(1-pupil);
                    double depth=highlight?50:18*pupil-13*ring;
                    return Pt{a+(p.eyeBallX*(highlight?.47:.42)*radius+physics.irisJellyX*(radius+depth)),
                              b-(highlight?20:17)*p.eyeBallY+physics.irisJellyY*(highlight?88.:36+depth)};
                },{.clip=mask},highlight?1:12);
            }
        }
        for (bool upper:{false,true}) {
            auto key=upper?(l?Tex::eyeUpperLashL:Tex::eyeUpperLashR):(l?Tex::eyeLowerLashL:Tex::eyeLowerLashR);
            patch(key,upper?18:17,64,[&](double a,double b,double,double) {
                double offset=0;
                for (int i=-4;i<=4;i++) {
                    auto edge=lid(skull.cfg.lashConformBend?a+i*radius*.045:ox);
                    double y=upper?edge.top:edge.bottom;
                    offset+=(edge.move(y)-y)*(5-abs(i))/25;
                }
                return Pt{a,b+offset-(upper?lag*8:smile*2)};
            },{.opacity=upper?1:.38+.62*min(1.,open/.85),.edgeAA=true});
        }
        patch(l?Tex::browL:Tex::browR,19,1,[&](double a,double b,double,double){
            return Pt{a,b-27*by+s*(a-ox)*.3*tilt};
        });
    }
    void lips() {
        auto [l,t,right,bottom]=part(Tex::mouth).bounds;
        double form=p.mouthForm,funnel=p.mouthFunnel,pucker=p.mouthPucker;
        double height=(bottom-t)/unit;
        double width=(right-l)/unit/2*(1+.19*(form-.15))*(1-.28*funnel-.34*pucker);
        double x0=X((l+right)/2);
        double y0=-3*pucker;
        double gap=max(0.,(p.mouthOpen-.04)/.96)*height*(.92+.13*form+.21*funnel-.12*pucker);
        struct Line {double x,seam,px,top,bottom;};
        auto line=[&](double u) {
            double x=l+(u+1)*(right-l)*.5;
            double seam=pack.lipSeam.empty()?0:pack.lipSeam[min(int(right)-1,int(x))];
            if (!seam) seam=t+.4*(bottom-t);
            double arch=1-u*u,center=Y(seam)+y0-(13*(form-.15)*u*u+12*p.mouthSkew*u);
            return Line{x,seam,x0+u*width,center-.28*gap*arch,center+.72*gap*arch};
        };
        auto center=line(0);
        draw.oval(20,x0,center.bottom+.75*height,width*.47,height*.19,
            "#483754",{.opacity=.32,.feather=true,.clip=4});
        draw.band(20,"#392940",[&](double u) {
            double x=x0+width*.34*u,y=center.bottom+.66*height;
            return Pair{{x,y},{x,y+height*.25*(1-u*u)}};
        },{.opacity=.46,.clip=4,.fade=Paint::Inside});
        if (gap>0) {
            draw.band(21,"#461e32",[&](double u) {
                auto a=line(u);
                return Pair{{a.px,a.top-1},{a.px,a.bottom+1}};
            },{.gradient=pack.lipHex.empty()?project.recipe.lipHex:pack.lipHex,.write=3,.edgeAA=true},12);
            draw.oval(22,x0,center.bottom,width*.85,gap*.63,"#f08c99",{.opacity=.68,.feather=true,.clip=3});
            draw.band(22,"#ffe6df",[&](double u){
                auto a=line(u);
                return Pair{{a.px,a.top},{a.px,a.top+min(10.,gap*.35)*(1-u*u)}};
            },{.opacity=.62,.clip=3,.fade=Paint::Stroke},12);
        }
        for (int row=0;row<4;row++) {
            bool upper=row<2;
            std::array<Pt,26> pts,uv;
            for (int i=0;i<=12;i++) for (int j=0;j<=1;j++) {
                double v=(row+j)*.5;
                auto a=line(i/6.-1);
                double y=a.seam+(v-1)*(upper?a.seam-t:bottom-a.seam);
                pts[2*i+j]={a.px,(upper?a.top:a.bottom)+(y-a.seam)/unit};
                uv[2*i+j]={a.x/W,y/H};
            }
            draw.emit(23,pts,white,{.texture=Tex::mouth,.edgeAA=gap>0},true,uv);
        }
    }
    void skin(double sway,const HeadRigPendulumState& physics) {
        patch(Tex::background,-1,1,[](double a,double b,double,double){return Pt{a,b};},{.world=true});
        if (has(Tex::background)) for (int i=0;i<9;i++) {
            double phase=i*2.4, drift=skull.turn*12+skull.lift*7+sway*.42;
            draw.oval(0,X(W*(.5+.43*cos(phase))+drift),Y(H*(.53+.42*sin(phase))-skull.lift*12-drift*.35),
                5+i,5+i,i%3?"#9aeaff":"#ffe5ac",{.opacity=.13,.feather=true,.world=true},16);
        }
        backgroundEnd=draw.mesh.vertices.size();
        hair(Tex::rearHair,0,sway); hair(Tex::hairShadowPatch,1,sway);
        double top=Y(part(Tex::body).bounds[1]),collar=Y(pack.collarTopY*H);
        double jawY=Y(limitY(jawCenter)<H?limitY(jawCenter):has(Tex::faceBase)?part(Tex::faceBase).bounds[3]:H);
        if (!pack.jawSeam.empty()) {
            std::array<Pt,98> pts,uv;
            for (int i=0;i<=48;i++) {
                double u=i/24.-1,x=jawCenter+.92*span*u,y=limitY(x);
                for (int v=0;v<2;v++) {
                    double py=Y(pack.jawSeam[jawCenter]+span*(.105-.26*u*u))-(1-v)*147;
                    pts[i*2+v]=skull.bodyPoint(X(x)*(1.04+.035*(1-v)),py,1-v,collar,1-smooth(v*.44));
                    uv[i*2+v]={x/W,(y+(32+v*4+u*u*4)*unit)/H};
                }
            }
            draw.emit(4,pts,white,{.texture=Tex::faceBase,.write=5,.world=true},true,uv);
            std::array<double,98> fadeEnds{};
            for (int i=0;i<=48;++i)
                fadeEnds[2*i]=fadeEnds[2*i+1]=smooth((1-abs(i/24.-1))/.26);
            if (skull.cfg.jawNeckShadow) draw.band(7,"#271d43",[&](double u){
                double x=jawCenter+u*span,y=limitY(x);
                double a=X(x),b=Y(y);
                return Pair{{a,b-5},{a,b+35}};
            },{.opacity=.53,.clip=5,.fade=Paint::Inside,.weights=fadeEnds},48);
        }
        if (has(Tex::body) && has(Tex::faceBase) && top>=collar-1 && top>jawY) {
            draw.band(2,project.recipe.skinShadowHex,[&](double u) {
                double v=(1+u)/2,k=1-smooth(v),b=(jawY-22)*k+(top+5)*(1-k);
                return Pair{skull.bodyPoint(-42,b,k,collar),skull.bodyPoint(42,b,k,collar)};
            },{.gradient=project.recipe.skinBaseHex,.write=5,.world=true});
        }
        patch(Tex::body,3,16,[&](double a,double b,double,double v) {
            double k=smooth((collar-b)/max(1.,collar-top))*smooth((300-abs(a))/225);
            return skull.bodyPoint(a,b,k,collar,1-smooth(v/.75),min(0.,jawY-22-top));
        },{.write=5,.world=true},16);
        patch(Tex::faceBase,10,pack.jawSeam.empty()?24:64,
            [](double a,double b,double,double){return Pt{a,b};},{.write=4},14);
        for (double s:{-1.,1.}) {
            eye(s,physics);
            auto key=s<0?Tex::headwearL:Tex::headwearR;
            if (!has(key)) continue;
            const auto& pivot=part(key).pivot;
            double ax=X(pivot[0]*W),ay=Y(pivot[1]*H),nearSide=s*skull.turn;
            auto pin=skull.project({ax,ay});
            auto links=s<0?chains.earringL:chains.earringR;
            double swing=physics.earringAngleRad+p.angleZ*22*pi/180+s*.011*physics.earringVelRad+
                (links.empty()?0:links.back());
            patch(key,29,1,[&](double a,double b,double,double){
                double dx=a-ax,dy=b-ay;
                return Pt{pin.x+cos(swing)*dx-sin(swing)*dy,
                    pin.y+sin(swing)*dx+cos(swing)*dy};
            },{.opacity=1-smooth((nearSide-.32)/.53),.edgeAA=true,.world=true});
        }
        hair(Tex::hairFront,24,sway); hair(Tex::hairSideL,25,sway); hair(Tex::hairSideR,25,sway);
        if (!has(Tex::headwearL) && !has(Tex::headwearR)) hair(Tex::headwear,29,sway);
        draw.binding=Binding::Face;
        if (has(Tex::mouth)) lips();
    }
};
} // namespace

void Mesh::Build(const HeadRigProjectV1& project, const HeadRigParamState& p,
                 const HeadRigPendulumState& physics, uint32_t width, uint32_t height, Pass pass, const HeadRigChains& chains) {
    vertices.clear();
    batches.clear();
    rimWidthPx=0;
    const auto& r = project.recipe;
    auto has = [&](HeadTexture t) { return project.customTextures[size_t(t)].width!=0; };
    const bool hair=r.hairStyle!="bald";
    const bool bangs=project.layeredPack?has(Tex::hairFront):hair || has(Tex::HairFront);
    const Registration asset(project);
    const CcsSurface ccs(35*p.angleX,-30*p.angleY,-22*p.angleZ,asset.points,
        project.ccsSurface.value_or(CcsSurfaceConfigV1{}));
    const SkullSurface skull{p,project.skullSurface.value_or(SkullSurfaceConfigV1{}),ccs,asset};
    Painter draw{*this,pass,skull,bangs,r};
    const double roll=p.angleZ*22*pi/180;
    const double turn=skull.turn,faceX=0,faceY=-16;
    const auto& cfg=skull.cfg;
    const double angle = physics.earringAngleRad, sway = 14*sin(angle+roll)+2.*physics.earringVelRad;
    size_t backgroundEnd=0;
    background = pass==Pass::Apertures || pass==Pass::Ears ? Color{} : rgb(project.backgroundHex);

    double jawY=265,collar=311;
    Pt rest=asset.fromCcs(asset.points.mouthCenterCcs);
    const auto [nx,ny]=asset.fromCcs(asset.points.noseTipCcs);
    std::string_view lipColor=r.lipHex;
    if (project.layeredPack) {
        const auto& pack=*project.layeredPack;
        PackSkin skin{draw,project,pack,skull,p,asset,chains};
        skin.skin(sway,physics);
        backgroundEnd=skin.backgroundEnd;
        jawY=skin.Y(has(Tex::faceBase)?skin.part(Tex::faceBase).bounds[3]:skin.H);
        collar=skin.Y(pack.collarTopY*skin.H);
        if (!pack.lipHex.empty()) lipColor=pack.lipHex;
    } else {
        draw.binding=Binding::Rear;
        if (has(HeadTexture::HairBack)) {
            draw.fan(0,{{-335,-344},{335,-344},{335,340},{-335,340}},white,{.texture=HeadTexture::HairBack});
        } else if (hair) {
            draw.oval(0,0,-8,288,322,r.hairHex,{r.lashHex},64);
            if (r.hairStyle=="twin-side") for (double s : {-1.,1.}) {
                draw.band(1,r.hairHex,[&](double u) {
                    double a = (1+u)*.5, cx = s*(251+44*sin(a*pi))+sway*(1-ccs.rootWeight(a)), cy = -108+434*a;
                    double w = 52*sqrt(1-u*u)*(1-a*.48);
                    return Pair{{cx-w,cy},{cx+w,cy}};
                },{r.lashHex});
                draw.oval(2,s*268,-57,42,23,r.blushHex);
            }
        }
        draw.binding=Binding::Face;
        draw.band(3,r.skinShadowHex,[&](double u){
            double v=(u+1)/2,k=1-smooth(v),w=56+16*v,py=(jawY-81)*k+316*(1-k);
            return Pair{skull.bodyPoint(-w,py,k,collar),skull.bodyPoint(w,py,k,collar)};
        },{.gradient=r.skinBaseHex,.write=5,.world=true});
        draw.garment=true;
        draw.oval(4,0,394,206,86,r.lashHex,{r.irisPrimaryHex});
        draw.oval(5,0,311,73,16,r.skinBaseHex);
        draw.jewel(6,0,344,14,r.irisSecondaryHex,"spark");
        draw.garment=false;
        std::array<Pt,32> contour;
        for (int i=0; i<32; ++i) {
            double a=i*pi/16,u=cos(a),h=sin(a);
            double taper=1-(.12+.25*r.chinSharpness)*max(0.,h)*max(0.,h);
            double px=243*u*taper,py=-16+281*h;
            contour[i]={px,py};
        }
        draw.emit(10,contour,r.skinBaseHex,{.write=4},false);
        if (has(HeadTexture::Face)) draw.emit(11,contour,white,{.texture=HeadTexture::Face},false);
        else {
            draw.oval(11,faceX-49,faceY-133,131,100,white,{.opacity=.48,.feather=true});
            draw.oval(11,faceX-98,faceY-212,27,8,white,{.opacity=.70});
        }
        if (turn && cfg.backRimMaxWidthPx>0) {
            std::array<Pt,34> shade;
            for (int i=0;i<=16;i++) {
                auto [px,py]=contour[(24+(turn>0?-i:i))%32];
                shade[2*i]={px,py};
                shade[2*i+1]={px+min(18.,cfg.backRimMaxWidthPx)*turn*sin(pi*i/16),py};
            }
            draw.emit(11,shade,r.skinShadowHex,{.opacity=.32*abs(turn),.clip=4,.fade=Paint::Inside},true);
        }
        for (double s : {-1.,1.}) {
            double proximity = s*turn;
            draw.binding=Binding::Ear;
            double ew=27,ey=43,ex=s*(224-cfg.earInsetRatio*ew);
            int z=9;
            unsigned side = s<0 ? 1u : 2u;
            draw.oval(z,ex,ey,ew,56,r.skinBaseHex,{.gradient=r.skinShadowHex,.ear=side});
            draw.oval(z,ex+s*ew*.16,ey-2,ew*.62,35,r.skinShadowHex,{.gradient=r.skinBaseHex,.ear=side});
            draw.oval(z,ex-s*ew*.18,ey+14,ew*.45,24,r.skinBaseHex,{.ear=side});
            if (proximity<.65 && r.earringStyle!="none" && (r.earringSide=="both" || r.earringSide==(s<0 ? "left" : "right")))
                draw.earring(r,9,{ex+s*3,ey+40},angle);
            draw.eye(r,p,physics,s,has(s<0 ? HeadTexture::IrisL : HeadTexture::IrisR));
        }
        draw.binding=Binding::Face;
        draw.oval(20,nx,ny,14,10,r.skinShadowHex,{.feather=true});
        draw.fan(20,{{nx-6,ny},{nx,ny+7},{nx+6,ny+1}},r.skinShadowHex);
        draw.oval(20,nx-3,ny-4,5,3,white);
        draw.binding=Binding::Front;
        if (has(HeadTexture::HairFront))
            draw.fan(24,{{-335,-344},{335,-344},{335+sway,340},{-335+sway,340}},white,{.texture=HeadTexture::HairFront});
        else if (hair) draw.hairFront(r,sway);
    }
    draw.binding=Binding::Face;
    if (ccs.shadowGain && (!project.layeredPack || has(Tex::faceBase)))
        draw.oval(20,nx+std::copysign(19.,turn),ny-4,24,43,
            "#422639",{.opacity=ccs.shadowGain,.feather=true,.clip=4});
    if (cfg.jawNeckShadow && (!project.layeredPack || (has(Tex::body) && project.layeredPack->jawSeam.empty()))) {
        draw.band(7,project.layeredPack?r.mouthInnerHex:r.skinShadowHex,[&](double u) {
            double py=jawY-14,h=(1-u*u)*min(42.,max(0.,collar-py));
            return Pair{{47*u,py},{47*u,py+h}};
        },{.opacity=project.layeredPack?.34:.57,.clip=5,.fade=project.layeredPack?Paint::Inside:Paint::None});
    }
    if (!has(Tex::faceBase) && cfg.noseProfileLine && abs(turn)>.1) {
        double bx=nx,by=ny;
        std::array<Pt,6> line{{{bx-8*turn,by-31},{bx-8*turn,by-31},{bx+10*turn,by},
                               {bx+7*turn,by-1},{bx-4*turn,by+5},{bx-4*turn,by+5}}};
        draw.emit(20,line,lipColor,{.opacity=.55*abs(turn)},true);
    }
    if (!has(Tex::mouth)) draw.mouth(r,p,rest,lipColor,project.layeredPack.has_value());
    draw.finish();
    // Frame the finished geometry against the actual render target (also audit tiles).
    double fitChar=min(width/asset.W,height/asset.H);
    double fitBg=max(width/asset.W,height/asset.H)*1.07;
    double ox=asset.fx-asset.W/2,oy=asset.fy-asset.H/2;
    for(size_t i=0;i<backgroundEnd;++i) {
        auto& v=vertices[i];
        v.x=float((v.x+ox/asset.unit)*(fitBg/fitChar)-ox/asset.unit-16*turn);
        v.y=float((v.y+oy/asset.unit)*(fitBg/fitChar)-oy/asset.unit+9*skull.lift);
    }
    double sx=2*fitChar/width,sy=-2*fitChar/height;
    transform={float(sx*asset.unit),0,float(sx*ox),0,0,float(sy*asset.unit),float(sy*oy),0};
}
} // namespace headrig
