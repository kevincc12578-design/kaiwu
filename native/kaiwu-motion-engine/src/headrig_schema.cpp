#include "headrig_schema.hpp"
#include "json_minimal.hpp"
#include <windows.h>
#include <wincrypt.h>
#include <algorithm>
#include <cmath>
#include <filesystem>
#include <fstream>
#include <format>
#include <numbers>
#include <limits>

namespace {
namespace fs = std::filesystem;
using kmjson::Value;
using Object = Value::Object;

[[noreturn]] void invalid(const std::string& field) {
    throw std::runtime_error("Invalid HeadRigProjectV1 field: " + field);
}

bool remote(const Value& v) {
    if (auto s = std::get_if<std::string>(&v.data)) return IsExternalUrl(*s);
    if (auto o = std::get_if<Object>(&v.data))
        for (const auto& [k,item] : *o) if (IsExternalUrl(k) || remote(item)) return true;
    if (auto a = std::get_if<Value::Array>(&v.data))
        for (const auto& item : *a) if (remote(item)) return true;
    return false;
}

template<class T> const T& get(const Object& o, const std::string& k) {
    auto i = o.find(k);
    if (i == o.end() || !std::holds_alternative<T>(i->second.data)) invalid(k);
    return std::get<T>(i->second.data);
}

const std::string& str(const Object& o, const std::string& k,
                       std::initializer_list<std::string_view> choices = {}) {
    const auto& s = get<std::string>(o,k);
    if (s.empty() || s.find('\0') != s.npos ||
        (choices.size() && std::find(choices.begin(),choices.end(),s)==choices.end())) invalid(k);
    return s;
}

std::string color(const Object& o, const char* key) {
    auto& s = str(o,key);
    if (s.size()!=7 || s[0]!='#' || s.find_first_not_of("0123456789abcdefABCDEF",1)!=s.npos) invalid(key);
    return s;
}

double num(const Object& o, const char* k, double lo = 0, double hi = 1) {
    const double n = get<double>(o,k);
    if (!(n>=lo && n<=hi)) invalid(k);
    return n;
}

int64_t integer(const Object& o, const char* k, double lo, double hi) {
    double n = num(o,k,lo,hi);
    if (n!=std::floor(n)) invalid(k);
    return int64_t(n);
}

Anchor point(const Object& o,const char* key);
void settings(const Object& o, HeadRigProjectV1& p) {
    if (str(o,"schemaVersion")!=p.schemaVersion) invalid("schemaVersion");
    p.projectId = str(o,"projectId");
    p.title = str(o,"title");
    p.width = uint32_t(integer(o,"width",1,16384));
    p.height = uint32_t(integer(o,"height",1,16384));
    p.fps = uint32_t(integer(o,"fps",1,1000));
    p.durationSec = num(o,"durationSec",.001,86400);
    p.backgroundHex = color(o,"backgroundHex");
    const auto& r = get<Object>(o,"recipe");
    auto& skin = p.recipe;
    skin.seed = integer(r,"seed",-9007199254740991.,9007199254740991.);
    skin.presetId = str(r,"presetId",{"bald-studio","silver-frost","cherry-vamp","cyber-rain-live2d","custom"});
    skin.skinBaseHex = color(r,"skinBaseHex");
    skin.skinShadowHex = color(r,"skinShadowHex");
    skin.blushHex = color(r,"blushHex");
    skin.blushOpacity = num(r,"blushOpacity");
    skin.irisPrimaryHex = color(r,"irisPrimaryHex");
    skin.irisSecondaryHex = color(r,"irisSecondaryHex");
    skin.pupilStyle = str(r,"pupilStyle",{"round","heart","star","cat"});
    skin.lashHex = color(r,"lashHex");
    skin.browHex = color(r,"browHex");
    skin.browThickness = num(r,"browThickness",.6,1.8);
    skin.lipHex = color(r,"lipHex");
    skin.mouthInnerHex = color(r,"mouthInnerHex");
    skin.fangsEnabled = get<bool>(r,"fangsEnabled");
    skin.earringStyle = str(r,"earringStyle",{"none","silver-drop","gem-heart","ring-chain"});
    skin.earringHex = color(r,"earringHex");
    skin.earringSide = str(r,"earringSide",{"right","left","both"});
    skin.hairStyle = str(r,"hairStyle",{"bald","short-bob","twin-side","custom-overlay"});
    skin.hairHex = color(r,"hairHex");
    skin.chinSharpness = num(r,"chinSharpness");
    skin.eyeScale = num(r,"eyeScale",.8,1.25);

    const auto& a = get<Object>(o,"defaultParams");
    p.defaultParams = {num(a,"angleX",-1),num(a,"angleY",-1),num(a,"angleZ",-1),
        num(a,"eyeLOpen"),num(a,"eyeROpen"),num(a,"eyeLSmile"),num(a,"eyeRSmile"),
        num(a,"eyeBallX",-1),num(a,"eyeBallY",-1),num(a,"browLY",-1),num(a,"browRY",-1),
        num(a,"browLAngle",-1),num(a,"browRAngle",-1),num(a,"mouthOpen"),
        num(a,"mouthForm",-1),num(a,"mouthSkew",-1)};
    auto extra = [&](const char* k, double lo=-1.) { return a.contains(k) ? num(a,k,lo) : 0.; };
    auto& pose = p.defaultParams;
    pose.mouthFunnel=extra("mouthFunnel",0); pose.mouthPucker=extra("mouthPucker",0);
    pose.bodyAngleX=extra("bodyAngleX"); pose.bodyAngleY=extra("bodyAngleY"); pose.bodyAngleZ=extra("bodyAngleZ");
    pose.posX=extra("posX"); pose.posY=extra("posY"); pose.posZ=extra("posZ");
    constexpr double upper=std::numeric_limits<double>::max(),positive=std::numeric_limits<double>::denorm_min();
    if (o.contains("ccsSurface")) {
        const auto& v=get<Object>(o,"ccsSurface");
        const auto& offsets=get<Object>(v,"hairShellOffsets");
        if (v.size()!=12 || offsets.size()!=4) invalid("ccsSurface");
        p.ccsSurface=CcsSurfaceConfigV1{
            get<bool>(v,"enabled"),num(v,"superEllipsePower",2.2,2.6),num(v,"skullDepthRz",positive,upper),
            num(v,"noseReliefMax",0,upper),num(v,"eyeSocketDepth",-upper,0),num(v,"mouthProtrusion",0,upper),
            num(v,"maxHeightGradient",positive,.45),num(v,"animeEyeDamping",.55,.68),
            num(v,"farEyeHeightCompress",.10,.22),num(v,"noseShadowMaxOpacity",0,.14),num(v,"topBleedSkirtIpd",0,upper),
            {num(offsets,"shadowPatch",0,upper),num(offsets,"hairSide",0,upper),
             num(offsets,"hairFront",0,upper),num(offsets,"rearHair",-upper,0)}};
    }
    if (o.contains("ccsAnchors")) {
        const auto& v=get<Object>(o,"ccsAnchors");
        if (v.size()!=16) invalid("ccsAnchors");
        auto& anchors=p.ccsAnchors.emplace();
        str(v,"schemaVersion",{"3.7.7-ccs-anchors"});
        anchors.ipdPx=num(v,"ipdPx",positive,upper);
        anchors.eyeMidAsset=point(v,"eyeMidAsset");
        anchors.eyeAxisRad=num(v,"eyeAxisRad",-std::numbers::pi,std::numbers::pi);
        auto vector=[&](const char* name,auto& dst){
            const auto& values=get<Value::Array>(v,name);
            if (values.size()!=dst.size()) invalid(name);
            for(size_t i=0;i<values.size();++i) {
                dst[i]=std::get<double>(values[i].data);
                if (!std::isfinite(dst[i])) invalid(name);
            }
        };
        vector("pivotHeadCcs",anchors.pivotHeadCcs); vector("pivotNeckCcs",anchors.pivotNeckCcs);
        vector("noseTipCcs",anchors.noseTipCcs); vector("mouthCenterCcs",anchors.mouthCenterCcs);
        vector("chinBottomCcs",anchors.chinBottomCcs);
        anchors.cheekHalfWidthCcs=num(v,"cheekHalfWidthCcs",positive,upper);
        anchors.jawHalfWidthCcs=num(v,"jawHalfWidthCcs",positive,upper);
        anchors.isTopBleed=get<bool>(v,"isTopBleed");
        const auto& status=str(v,"evidenceStatus",{"VERIFIED","LIMITED","AMBIGUOUS","REJECTED"});
        anchors.evidenceStatus=status=="VERIFIED"?SurfaceEvidenceLevel::VERIFIED:
            status=="LIMITED"?SurfaceEvidenceLevel::LIMITED:
            status=="AMBIGUOUS"?SurfaceEvidenceLevel::AMBIGUOUS:SurfaceEvidenceLevel::REJECTED;
        anchors.yawMaxSafeDeg=num(v,"yawMaxSafeDeg",positive,28);
        anchors.pitchUpMaxSafeDeg=num(v,"pitchUpMaxSafeDeg",positive,22);
        anchors.pitchDownMaxSafeDeg=num(v,"pitchDownMaxSafeDeg",positive,24);
    }
    if (o.contains("skullSurface")) {
        const auto& v=get<Object>(o,"skullSurface");
        if (v.size()!=15) invalid("skullSurface");
        p.skullSurface = SkullSurfaceConfigV1{
            get<bool>(v,"enabled"),num(v,"turnMaxRad",.01,std::numbers::pi/2),num(v,"turnSqueeze"),
            num(v,"tiltUpWeight"),num(v,"tiltDownWeight"),num(v,"minRowWidthRatio",.35,1),
            num(v,"backRimMaxWidthPx",0,28),num(v,"earInsetRatio"),get<bool>(v,"lashConformBend"),
            get<bool>(v,"uniformLipStroke"),get<bool>(v,"noseProfileLine"),get<bool>(v,"jawNeckShadow"),
            num(v,"translucentBrowAlpha"),num(v,"translucentLashAlpha"),num(v,"bangsShadowOpacity",0,.45)};
    }
    const auto& c = get<Object>(o,"pendulum");
    p.pendulum = {get<bool>(c,"enabled"),num(c,"gravityGain",.2,2),num(c,"stiffness",12,140),
        num(c,"damping",1.5,16),num(c,"headAccelGain",0,2.5),num(c,"maxAngleRad",.15,1.1),
        num(c,"irisJellyStiffness",80,260),num(c,"irisJellyDamping",4,20),num(c,"irisJellyGain",0,.25)};
    if (o.contains("sourceProvenance")) {
        const auto& source = get<Object>(o,"sourceProvenance");
        auto& info = p.sourceProvenance;
        info.mode = str(source,"mode",{"procedural-regen","gflow-nano-pro","gflow-nano3","external-image"});
        if (source.contains("prompt")) info.prompt = get<std::string>(source,"prompt");
        if (source.contains("generatedAt")) info.generatedAt = str(source,"generatedAt");
        if (source.contains("sourceImageSha256")) {
            auto& hash = info.sourceImageSha256 = str(source,"sourceImageSha256");
            if (hash.size()!=64 || hash.find_first_not_of("0123456789abcdefABCDEF")!=hash.npos)
                invalid("sourceImageSha256");
        }
    }
}

KmResult embedded(const std::string& uri, RgbaImage& image, std::string& error) {
    auto comma = uri.find(',');
    auto type = std::string_view(uri).substr(0,comma);
    if (comma==uri.npos || (type!="data:image/png;base64" && type!="data:image/jpeg;base64" &&
                            type!="data:image/webp;base64")) invalid("texture data URI");
    auto data = uri.data()+comma+1;
    DWORD len = DWORD(uri.size()-comma-1), size{};
    auto decode = [&](BYTE* buffer) {
        return CryptStringToBinaryA(data,len,CRYPT_STRING_BASE64|CRYPT_STRING_STRICT,buffer,&size,nullptr,nullptr);
    };
    if (!len || !decode(nullptr) || !size) invalid("texture base64");
    std::vector<BYTE> bytes(size);
    if (!decode(bytes.data())) invalid("texture base64");
    return DecodeImageBytes(bytes,image,error);
}

KmResult textures(const Object& o, const std::string& baseDir, HeadRigProjectV1& p, std::string& error) {
    const auto& t = get<Object>(o,"customTextures");
    size_t index = 0;
    for (std::string name : {"faceSkin","irisLeft","irisRight","hairFront","hairBack"}) {
        auto& image = p.customTextures[index++];
        auto path = name+"Path", uri = name+"DataUri";
        fs::path relative;
        if (t.contains(path)) {
            const auto& value = str(t,path);
            relative = WidePath(value);
            if (relative.empty() || relative.has_root_path() || value.find(':')!=value.npos) invalid(path);
            for (auto& part : relative)
                if (part==L".." || (part!=L"." && part.native().find_last_not_of(L". ")==std::wstring::npos))
                    invalid(path);
        }
        KmResult result = KM_OK;
        if (t.contains(uri)) result = embedded(str(t,uri),image,error);
        else if (!relative.empty()) {
            auto base = fs::weakly_canonical(fs::absolute(baseDir.empty() ? L"." : WidePath(baseDir)));
            auto full = fs::weakly_canonical(base/relative);
            auto local = full.lexically_relative(base);
            if (local.empty() || *local.begin()==L"..") invalid(path);
            auto bytes = full.u8string();
            result = DecodeImageRgba({reinterpret_cast<const char*>(bytes.data()),bytes.size()},image,error);
        }
        if (result!=KM_OK) return result;
    }
    return KM_OK;
}

Anchor point(const Object& o,const char* key) {
    const auto& a=get<Value::Array>(o,key);
    if (a.size()!=2) invalid(key);
    Anchor pt{std::get<double>(a[0].data),std::get<double>(a[1].data)};
    for (double x:pt) if (!(x>=0 && x<=1)) invalid(key);
    return pt;
}
void measure(Nb3LayeredPackRef& pack, HeadTexture id, const RgbaImage& image, bool lips, bool body) {
    const int w=int(image.width), h=int(image.height);
    auto& part=pack.parts[size_t(id)];
    bool sclera=id==HeadTexture::eyeScleraL || id==HeadTexture::eyeScleraR;
    if (sclera) part.edges.resize(w);
    for (int y=0;y<std::min(3,h)&&!part.isTopBleed;++y) {
        int run=0;
        for(int x=0;x<w;++x) {
            run=image.rgba[4*(y*w+x)+3]>=8?run+1:0;
            if(run>=3) {part.isTopBleed=true; break;}
        }
    }
    int l=w,r=0,t=h,b=0;
    for (int y=0;y<h;y++) for (int x=0;x<w;x++) if (image.rgba[(y*w+x)*4+3]>=8) {
        l=std::min(l,x); r=std::max(r,x+1); t=std::min(t,y); b=std::max(b,y+1);
        if (sclera) {
            auto& edge=part.edges[x];
            if (!edge[1]) edge[0]=y;
            edge[1]=y+1;
        }
    }
    part.bounds = r>l ? std::array{double(l),double(t),double(r),double(b)} : std::array{0.,0.,double(w),double(h)};
    const bool mouth=id==HeadTexture::mouth;
    if (mouth || (id==HeadTexture::faceBase && body && lips)) {
        const int center=int(pack.mouthCenter[0]*w);
        const int span=int(std::round(std::hypot((pack.eyeRCenter[0]-pack.eyeLCenter[0])*w,(pack.eyeRCenter[1]-pack.eyeLCenter[1])*h)*.5));
        std::vector<double> seam(w);
        for (int x=mouth?l:center-span;x<(mouth?r:center+span+1);++x) {
            int ink=mouth?256:60;
            if (x<0 || x>=w) continue;
            for (int y=mouth?t:int(pack.mouthCenter[1]*h);y<b;++y) {
                auto pix=&image.rgba[(y*w+x)*4];
                if (pix[3]>=128 && pix[1]<ink) {ink=pix[1]; seam[x]=y+(mouth?.5:2);}
            }
        }
        if (mouth) pack.lipSeam=std::move(seam);
        else if (span>4 && center>=span && center+span<w && seam[center]<b-span*.15 &&
            seam[center]>std::max(seam[center-span],seam[center+span])+span*.35 &&
            std::all_of(seam.begin()+center-span,seam.begin()+center+span+1,[](double y){return y>0;}))
            pack.jawSeam=std::move(seam);
    }
    if (id==(lips?HeadTexture::mouth:HeadTexture::faceBase)) {
        const int cx=int(pack.mouthCenter[0]*w), cy=int(pack.mouthCenter[1]*h);
        const int radius=std::max(1,int(std::round(w*.012)));
        double score=0;
        for (int y=std::max(0,cy-radius);y<std::min(h,cy+radius);y++)
            for (int x=std::max(0,cx-radius);x<std::min(w,cx+radius);x++) {
                const auto* pixel=&image.rgba[(y*w+x)*4];
                const double contrast=pixel[0]-pixel[1]+(255-pixel[1])*.25;
                if (pixel[3]>180 && contrast>score && pixel[1]<175) {
                    score=contrast;
                    pack.lipHex=std::format("#{:02x}{:02x}{:02x}",pixel[0],pixel[1],pixel[2]);
                }
            }
    }
}
KmResult layered(const Object& o,const std::string& baseDir,HeadRigProjectV1& p,std::string& error) {
    str(o,"schemaVersion",{"3.7.6-nb3-pack"});
    auto& pack=p.layeredPack.emplace();
    pack.canvasWidth=uint32_t(integer(o,"canvasWidth",1,16384));
    pack.canvasHeight=uint32_t(integer(o,"canvasHeight",1,16384));
    pack.faceCenter=point(o,"faceCenter"); pack.mouthCenter=point(o,"mouthCenter");
    pack.eyeLCenter=point(o,"eyeLCenter"); pack.eyeRCenter=point(o,"eyeRCenter");
    pack.collarTopY=num(o,"collarTopY");
    auto local = [](const std::string& path) {
        if (path.find_first_of("\\:%?#")!=path.npos || path.find("//")!=path.npos ||
            path.front()=='/' || path.back()=='/') invalid("NB3 path");
        for (auto& part:fs::path(WidePath(path))) {
            if (part.empty() || part.native().back()=='.' || part.native().back()==' ') invalid("NB3 path");
        }
    };
    if (o.contains("manifestPath")) local(pack.manifestPath=str(o,"manifestPath"));
    const auto& parts=get<Object>(o,"parts");
    for (const auto& [name,value]:parts) {
        const auto it=std::find(nb3Names.begin(),nb3Names.end(),name);
        if (it==nb3Names.end()) invalid(name);
        const size_t slot=size_t(HeadTexture::background)+size_t(it-nb3Names.begin());
        const auto& entry=std::get<Object>(value.data);
        auto& part=pack.parts[slot];
        part.pivot=point(entry,"pivot"); part.zBase=num(entry,"zBase",-1e6,1e6);
        auto& img=p.customTextures[slot];
        std::string path;
        if (entry.contains("path")) {
            local(path=str(entry,"path"));
            const auto ext=fs::path(WidePath(path)).extension().native();
            if (_wcsicmp(ext.c_str(),L".png") && !(name=="background" &&
                (!_wcsicmp(ext.c_str(),L".jpg") || !_wcsicmp(ext.c_str(),L".jpeg")))) invalid(name);
        }
        KmResult result;
        if (entry.contains("dataUri")) {
            const auto& uri=str(entry,"dataUri");
            if (!uri.starts_with("data:image/png;base64,iVBORw0KGgo") &&
                !(name=="background" && uri.starts_with("data:image/jpeg;base64,/9j/"))) invalid(name);
            result=embedded(uri,img,error);
        } else {
            if (path.empty()) invalid(name);
            auto base=fs::weakly_canonical(fs::absolute(baseDir.empty()?L".":WidePath(baseDir)));
            auto full=fs::weakly_canonical(base/WidePath(path)), rel=full.lexically_relative(base);
            if (rel.empty() || *rel.begin()==L"..") invalid(name);
            auto bytes=full.u8string();
            result=DecodeImageRgba({reinterpret_cast<const char*>(bytes.data()),bytes.size()},img,error);
        }
        if (result!=KM_OK) return result;
        if (img.width!=pack.canvasWidth || img.height!=pack.canvasHeight) invalid("NB3_CANVAS_MISMATCH");
        measure(pack,HeadTexture(slot),img,parts.contains("mouth"),parts.contains("body"));
    }
    return KM_OK;
}
} // namespace

KmResult LoadHeadRigJson(const std::string& json, const std::string& baseDir,
                         HeadRigProjectV1& out, std::string& error) {
    try {
        auto value = kmjson::Parser(json).parse();
        if (remote(value) || IsExternalUrl(baseDir)) {
            error = "External HeadRig URL";
            return KM_ERR_EXTERNAL_URL;
        }
        auto root = std::get_if<Object>(&value.data);
        if (!root) invalid("root");
        HeadRigProjectV1 project;
        settings(*root,project);
        if (root->contains("customTextures")) {
            auto result = textures(*root,baseDir,project,error);
            if (result!=KM_OK) return result;
        }
        if (root->contains("layeredPack")) {
            auto result=layered(get<Object>(*root,"layeredPack"),baseDir,project,error);
            if (result!=KM_OK) return result;
        }
        out = std::move(project);
        error.clear();
        return KM_OK;
    } catch (const std::exception& ex) {
        error = ex.what();
        return KM_ERR_INVALID_JSON;
    }
}

KmResult LoadHeadRigFile(const std::string& path, HeadRigProjectV1& out, std::string& error) {
    if (IsExternalUrl(path)) { error = "External project URL"; return KM_ERR_EXTERNAL_URL; }
    fs::path file = WidePath(path);
    std::ifstream input(file,std::ios::binary|std::ios::ate);
    if (!input) { error = "HeadRig project not found"; return KM_ERR_FILE_NOT_FOUND; }
    auto size = input.tellg();
    if (size<0 || size>256*1024*1024) { error = "Invalid project size"; return KM_ERR_INVALID_JSON; }
    std::string json(size_t(size),'\0');
    input.seekg(0);
    if (!input.read(json.data(),size)) { error = "Cannot read project"; return KM_ERR_IO_FAILED; }
    auto bytes = file.parent_path().u8string();
    return LoadHeadRigJson(json,{reinterpret_cast<const char*>(bytes.data()),bytes.size()},out,error);
}
