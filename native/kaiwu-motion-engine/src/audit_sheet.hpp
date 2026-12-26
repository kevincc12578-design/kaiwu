#pragma once
#include "project_schema.hpp"
#include <d3d11.h>
#include <algorithm>
#include <cstring>
#include <format>

namespace audit {
constexpr int width = 398, height = 272, bar = 26;
struct Panel {
    std::string label;
    bool face = true;
    float blink{}, gazeX{}, gazeY{}, pointerX{}, pointerY{}, impulseX{}, impulseY{};
    float pendantX{}, pendantY{};
};

inline Panel Sample(const std::string& mode, int i, const PhysicsConfig& cfg) {
    Panel p;
    if (mode=="face" || (mode=="all" && i<4)) {
        constexpr float values[] = {0,.3f,.6f,1};
        p.blink = mode=="face" ? i/11.f : values[i];
        p.label = std::format("Blink  {:.2f}",p.blink);
    } else if (mode=="gaze" || (mode=="all" && i<8)) {
        constexpr float directions[][2] = {
            {-1,0},{0,0},{1,0},{0,-1},{0,1},{-1,-1},{1,-1},{-1,1},{1,1},{-.5f,0},{.5f,0},{0,.5f}
        };
        auto& dir = directions[mode=="gaze" ? i : i-4];
        p.gazeX = dir[0];
        p.gazeY = dir[1];
        p.label = std::format("Gaze  X {:+.1f}   Y {:+.1f}",p.gazeX,p.gazeY);
    } else if (mode=="parallax" || i<10) {
        p.face = false;
        p.pointerX = mode=="parallax" ? (i%4)*2.f/3-1 : i==8 ? -1.f : 1.f;
        p.pointerY = mode=="parallax" ? float(i/4-1) : 0.f;
        p.label = std::format("Parallax  X {:+.2f}   Y {:+.1f}",p.pointerX,p.pointerY);
    } else {
        p.face = false;
        if (i==10) p.label = "Spring  /  at rest";
        else {
            auto stop = SampleStop(cfg,.15);
            p.impulseX = stop.impulse_x;
            p.impulseY = stop.impulse_y;
            p.pendantX = stop.pendantX;
            p.pendantY = stop.pendantY;
            p.label = std::format("Stop +150 ms  /  dx {:+.4f}",p.impulseX);
        }
    }
    return p;
}

// Zoom in the viewport, before rasterization. Preserve the project aspect
// even when the caller requested a low-resolution preview.
inline D3D11_VIEWPORT Viewport(const SceneMotionProject& p, bool face) {
    float aspect = float(p.width)/p.height;
    float w = std::min(float(width),height*aspect), h = w/aspect;
    float x = .5f, y = .5f;
    if (face) {
        auto b = p.eyeKit.enabled ? p.eyeKit.bounds : p.microExpression.blinkBounds;
        x = .5f+1.045f*(b.x+b.width*.5f-.5f);
        y = .5f+1.045f*(b.y+b.height*.58f-.5f);
        float zoom = std::min({width/(1.15f*b.width*w),height/(1.15f*b.height*h),16000.f/std::max(w,h)});
        w *= std::max(zoom,1.f);
        h = w/aspect;
    }
    auto offset = [](float length, float cell, float center) {
        return length<=cell ? (cell-length)*.5f : std::clamp(cell*.5f-center*length,cell-length,0.f);
    };
    return {offset(w,width,x),offset(h,height,y),w,h,0,1};
}

struct Sheet {
    std::vector<uint8_t> pixels = std::vector<uint8_t>(1600*900*4,255);
    std::vector<uint8_t> panel = std::vector<uint8_t>(width*height*4);

    void Place(int i) {
        for (int row=0; row<height; ++row) {
            auto dest = ((300*(i/4)+1+bar+row)*1600+400*(i%4)+1)*4;
            std::memcpy(pixels.data()+dest,panel.data()+row*width*4,width*4);
        }
    }

    bool Labels(const std::vector<std::string>& labels, bool includeTime = true) {
        std::array<std::string,12> text;
        for (int i=0; i<12; ++i)
            text[i] = std::format("{:02}    {}{}",i+1,labels[i],includeTime ? "    |    t=0.00 s" : "");
        // Grayscale text on black: no BGR/RGB conversion or ClearType fringes.
        HDC dc = CreateCompatibleDC(nullptr);
        if (!dc) return false;
        BITMAPINFO info{};
        info.bmiHeader.biSize = sizeof(BITMAPINFOHEADER);
        info.bmiHeader.biWidth = width;
        info.bmiHeader.biHeight = -bar;
        info.bmiHeader.biPlanes = 1;
        info.bmiHeader.biBitCount = 32;
        void* bits{};
        auto dib = CreateDIBSection(dc,&info,DIB_RGB_COLORS,&bits,nullptr,0);
        auto font = CreateFontW(-16,0,0,0,FW_SEMIBOLD,FALSE,FALSE,FALSE,DEFAULT_CHARSET,
            OUT_DEFAULT_PRECIS,CLIP_DEFAULT_PRECIS,ANTIALIASED_QUALITY,DEFAULT_PITCH,L"Segoe UI");
        bool ok = dib && font && SelectObject(dc,dib) && SelectObject(dc,font);
        SetBkColor(dc,RGB(0,0,0));
        SetTextColor(dc,RGB(255,255,255));
        RECT area{0,0,width,bar};
        for (int i=0; i<12 && ok; ++i) {
            ok = ExtTextOutA(dc,10,3,ETO_OPAQUE,&area,text[i].c_str(),UINT(text[i].size()),nullptr) && GdiFlush();
            for (int row=0; row<bar && ok; ++row) {
                auto dest = pixels.data()+((300*(i/4)+1+row)*1600+400*(i%4)+1)*4;
                std::memcpy(dest,static_cast<uint8_t*>(bits)+row*width*4,width*4);
                for (int j=3; j<width*4; j+=4) dest[j] = 255;
            }
        }
        DeleteDC(dc);
        if (font) DeleteObject(font);
        if (dib) DeleteObject(dib);
        return ok;
    }
};
} // namespace audit
