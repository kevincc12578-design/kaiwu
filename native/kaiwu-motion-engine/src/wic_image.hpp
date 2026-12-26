#pragma once
#include "../include/kaiwu_motion.h"
#include <array>
#include <string>
#include <vector>

struct RgbaImage {
    uint32_t width{}, height{};
    std::vector<uint8_t> rgba;
    bool valid() const {
        return width && height && width <= 16384 && height <= 16384 &&
               rgba.size() == size_t(width) * height * 4;
    }
};

bool IsExternalUrl(std::string path);
std::wstring WidePath(const std::string& path);
KmResult DecodeImageRgba(const std::string& path, RgbaImage& out, std::string& err);
KmResult DecodeImageBytes(std::vector<uint8_t>& bytes, RgbaImage& out, std::string& err);
KmResult ResizeImageRgba(RgbaImage& image, uint32_t w, uint32_t h, std::string& err);
KmResult EncodePngRgba(const std::string& path, uint32_t w, uint32_t h,
                       const uint8_t* bytes, uint32_t stride, std::string& err);
std::vector<uint8_t> GenerateHeuristicDepthRgba(const uint8_t* src, uint32_t w, uint32_t h);
KmResult PaintMaskStroke(uint8_t* mask, uint32_t w, uint32_t h, const KmMaskStroke& stroke);
std::array<float, 4> ComputeMaskRatios(const uint8_t* mask, uint32_t w, uint32_t h);
