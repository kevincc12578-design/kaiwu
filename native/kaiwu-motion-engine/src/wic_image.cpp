#include "wic_image.hpp"
#ifndef NOMINMAX
#define NOMINMAX
#endif
#include <windows.h>
#include <wincodec.h>
#include <wrl/client.h>
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <filesystem>

using Microsoft::WRL::ComPtr;

bool IsExternalUrl(std::string path) {
    for (char& c : path) if (c >= 'A' && c <= 'Z') c = char(c + 'a' - 'A');
    return path.find("http://") != path.npos || path.find("https://") != path.npos;
}

std::wstring WidePath(const std::string& path) {
    if (path.empty() || path.find('\0') != path.npos || path.size() > INT_MAX) return {};
    int n = MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS, path.data(), int(path.size()), nullptr, 0);
    std::wstring wide(n, L'\0');
    if (n) MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS, path.data(), int(path.size()), wide.data(), n);
    return wide;
}

namespace {
struct Apartment {
    HRESULT hr = CoInitializeEx(nullptr, COINIT_MULTITHREADED);
    ~Apartment() { if (SUCCEEDED(hr)) CoUninitialize(); }
    HRESULT create(ComPtr<IWICImagingFactory>& factory) const {
        if (FAILED(hr) && hr != RPC_E_CHANGED_MODE) return hr;
        return CoCreateInstance(CLSID_WICImagingFactory, nullptr, CLSCTX_INPROC_SERVER,
                                IID_PPV_ARGS(factory.GetAddressOf()));
    }
};

bool validSize(UINT w, UINT h) { return w && h && w <= 16384 && h <= 16384; }

KmResult failure(std::string& err, KmResult code, const std::string& where, HRESULT hr) {
    char detail[32]{};
    sprintf_s(detail, " (HRESULT 0x%08lX)", static_cast<unsigned long>(hr));
    err = where + detail;
    return code;
}

KmResult copyPixels(IWICBitmapSource* source, UINT w, UINT h, RgbaImage& out, std::string& err) {
    RgbaImage next{w, h, std::vector<uint8_t>(size_t(w) * h * 4)};
    HRESULT hr = source->CopyPixels(nullptr, w * 4, UINT(next.rgba.size()), next.rgba.data());
    if (FAILED(hr)) return failure(err, KM_ERR_INVALID_IMAGE, "WIC CopyPixels", hr);
    out = std::move(next);
    err.clear();
    return KM_OK;
}

KmResult decode(const std::string& path, std::vector<uint8_t>* bytes, RgbaImage& out, std::string& err) {
    Apartment apartment;
    ComPtr<IWICImagingFactory> factory;
    ComPtr<IWICStream> stream;
    ComPtr<IWICBitmapDecoder> decoder;
    ComPtr<IWICBitmapFrameDecode> frame;
    ComPtr<IWICFormatConverter> converter;
    UINT w{}, h{};
    HRESULT hr = apartment.create(factory);
    if (bytes) {
        if (SUCCEEDED(hr)) hr = factory->CreateStream(&stream);
        if (SUCCEEDED(hr)) hr = stream->InitializeFromMemory(bytes->data(), DWORD(bytes->size()));
        if (SUCCEEDED(hr)) hr = factory->CreateDecoderFromStream(stream.Get(), nullptr,
                                                                WICDecodeMetadataCacheOnDemand, &decoder);
    } else if (SUCCEEDED(hr)) {
        hr = factory->CreateDecoderFromFilename(WidePath(path).c_str(), nullptr, GENERIC_READ,
                                               WICDecodeMetadataCacheOnDemand, &decoder);
    }
    if (SUCCEEDED(hr)) hr = decoder->GetFrame(0, &frame);
    if (SUCCEEDED(hr)) hr = frame->GetSize(&w, &h);
    if (SUCCEEDED(hr) && !validSize(w, h)) hr = E_INVALIDARG;
    if (SUCCEEDED(hr)) hr = factory->CreateFormatConverter(&converter);
    if (SUCCEEDED(hr)) hr = converter->Initialize(frame.Get(), GUID_WICPixelFormat32bppRGBA,
                            WICBitmapDitherTypeNone, nullptr, 0, WICBitmapPaletteTypeCustom);
    if (FAILED(hr)) return failure(err, KM_ERR_INVALID_IMAGE, "WIC decode: " + path, hr);
    return copyPixels(converter.Get(), w, h, out, err);
}
} // namespace

KmResult DecodeImageRgba(const std::string& path, RgbaImage& out, std::string& err) {
    if (IsExternalUrl(path)) { err = "External image URL"; return KM_ERR_EXTERNAL_URL; }
    auto name = WidePath(path);
    if (name.empty() || GetFileAttributesW(name.c_str()) == INVALID_FILE_ATTRIBUTES) {
        err = "Image not found: " + path;
        return KM_ERR_FILE_NOT_FOUND;
    }
    return decode(path, nullptr, out, err);
}

KmResult DecodeImageBytes(std::vector<uint8_t>& bytes, RgbaImage& out, std::string& err) {
    if (bytes.empty() || bytes.size() > MAXDWORD) { err = "Invalid image size"; return KM_ERR_INVALID_IMAGE; }
    return decode("embedded image", &bytes, out, err);
}

KmResult ResizeImageRgba(RgbaImage& image, UINT w, UINT h, std::string& err) {
    if (!image.valid() || !validSize(w, h)) { err = "Invalid image dimensions"; return KM_ERR_INVALID_IMAGE; }
    if (image.width == w && image.height == h) return KM_OK;
    Apartment apartment;
    ComPtr<IWICImagingFactory> factory;
    ComPtr<IWICBitmap> source;
    ComPtr<IWICBitmapScaler> scaler;
    HRESULT hr = apartment.create(factory);
    if (SUCCEEDED(hr)) hr = factory->CreateBitmapFromMemory(image.width, image.height,
        GUID_WICPixelFormat32bppRGBA, image.width * 4, UINT(image.rgba.size()), image.rgba.data(), &source);
    if (SUCCEEDED(hr)) hr = factory->CreateBitmapScaler(&scaler);
    if (SUCCEEDED(hr)) hr = scaler->Initialize(source.Get(), w, h, WICBitmapInterpolationModeFant);
    if (FAILED(hr)) return failure(err, KM_ERR_INVALID_IMAGE, "WIC scale", hr);
    return copyPixels(scaler.Get(), w, h, image, err);
}

KmResult EncodePngRgba(const std::string& path, UINT w, UINT h,
                       const uint8_t* bytes, UINT stride, std::string& err) {
    if (IsExternalUrl(path)) { err = "External output URL"; return KM_ERR_EXTERNAL_URL; }
    auto name = WidePath(path);
    if (!bytes || name.empty() || !validSize(w, h) || stride < 4 * w || stride > UINT_MAX / h) {
        err = "Invalid PNG arguments";
        return KM_ERR_INVALID_ARG;
    }
    auto parent = std::filesystem::path(name).parent_path();
    std::error_code ec;
    if (!parent.empty()) std::filesystem::create_directories(parent, ec);
    if (ec) { err = "Cannot create output directory: " + path; return KM_ERR_IO_FAILED; }
    Apartment apartment;
    ComPtr<IWICImagingFactory> factory;
    ComPtr<IWICStream> stream;
    ComPtr<IWICBitmapEncoder> encoder;
    ComPtr<IWICBitmapFrameEncode> frame;
    // Windows' PNG encoder negotiates straight BGRA. Never premultiply the
    // RGB fields: they carry independent mask weights even when alpha is zero.
    WICPixelFormatGUID format = GUID_WICPixelFormat32bppBGRA;
    HRESULT hr = apartment.create(factory);
    if (SUCCEEDED(hr)) hr = factory->CreateStream(&stream);
    if (SUCCEEDED(hr)) hr = stream->InitializeFromFilename(name.c_str(), GENERIC_WRITE);
    if (SUCCEEDED(hr)) hr = factory->CreateEncoder(GUID_ContainerFormatPng, nullptr, &encoder);
    if (SUCCEEDED(hr)) hr = encoder->Initialize(stream.Get(), WICBitmapEncoderNoCache);
    if (SUCCEEDED(hr)) hr = encoder->CreateNewFrame(&frame, nullptr);
    if (SUCCEEDED(hr)) hr = frame->Initialize(nullptr);
    if (SUCCEEDED(hr)) hr = frame->SetSize(w, h);
    if (SUCCEEDED(hr)) hr = frame->SetPixelFormat(&format);
    if (SUCCEEDED(hr) && format != GUID_WICPixelFormat32bppBGRA) hr = WINCODEC_ERR_UNSUPPORTEDPIXELFORMAT;
    std::vector<BYTE> row(w * 4);
    for (UINT y = 0; SUCCEEDED(hr) && y < h; ++y) {
        auto src = bytes + size_t(y)*stride;
        for (UINT i = 0; i < w*4; i += 4) {
            row[i] = src[i+2];
            row[i+1] = src[i+1];
            row[i+2] = src[i];
            row[i+3] = src[i+3];
        }
        hr = frame->WritePixels(1, w*4, w*4, row.data());
    }
    if (SUCCEEDED(hr)) hr = frame->Commit();
    if (SUCCEEDED(hr)) hr = encoder->Commit();
    if (FAILED(hr)) return failure(err, KM_ERR_IO_FAILED, "WIC PNG encode: " + path, hr);
    err.clear();
    return KM_OK;
}

std::vector<uint8_t> GenerateHeuristicDepthRgba(const uint8_t* src, UINT w, UINT h) {
    if (!src || !validSize(w, h)) return {};
    size_t count = size_t(w) * h;
    std::vector<float> plane(count), scratch(count);
    for (size_t i = 0; i < count; ++i, src += 4)
        plane[i] = .2126f * src[0] + .7152f * src[1] + .0722f * src[2];
    auto at = [&](int x, int y) {
        return plane[std::clamp(y, 0, int(h)-1) * w + std::clamp(x, 0, int(w)-1)];
    };
    for (int y = 0; y < int(h); ++y) {
        for (int x = 0; x < int(w); ++x) {
            float a = at(x+1,y+1) - at(x-1,y-1), b = at(x+1,y-1) - at(x-1,y+1);
            float gx = a+b+2*(at(x+1,y)-at(x-1,y));
            float gy = a-b+2*(at(x,y+1)-at(x,y-1));
            float edge = std::min(1.f, std::sqrt(gx*gx+gy*gy)/400.f);
            float v = (float(y)+.5f)/h;
            float dx = ((float(x)+.5f)/w-.5f)/.34f, dy = (v-.48f)/.55f;
            scratch[y*w+x] = 12.f + 143.f*std::exp(-dx*dx-dy*dy) + 46.f*edge + 54.f*v;
        }
    }
    plane.swap(scratch);
    for (int pass = 0; pass < 2; ++pass) {
        for (int y = 0; y < int(h); ++y) for (int x = 0; x < int(w); ++x) {
            float sum = 0;
            for (int j = -1; j <= 1; ++j) for (int i = -1; i <= 1; ++i) sum += at(x+i, y+j);
            scratch[y*w+x] = sum/9;
        }
        plane.swap(scratch);
    }
    std::vector<uint8_t> result(count * 4, 255);
    for (size_t i = 0; i < count; ++i)
        std::fill_n(result.data()+4*i, 3, uint8_t(plane[i]+.5f));
    return result;
}

KmResult PaintMaskStroke(uint8_t* mask, UINT w, UINT h, const KmMaskStroke& s) {
    auto unit = [](float v) { return v >= 0 && v <= 1; };
    if (!mask || !validSize(w,h) || unsigned(s.channel) > 3 || s.erase > 1 ||
        !unit(s.x) || !unit(s.y) || !unit(s.strength) || !unit(s.hardness) ||
        !(s.radius_px >= 1 && s.radius_px <= 512)) return KM_ERR_INVALID_ARG;
    float cx = s.x*(w-1), cy = s.y*(h-1), r = s.radius_px;
    for (int y = std::max(0, int(cy-r)); y <= std::min(int(h)-1, int(cy+r)); ++y) {
        for (int x = std::max(0, int(cx-r)); x <= std::min(int(w)-1, int(cx+r)); ++x) {
            float dx = float(x)-cx, dy = float(y)-cy;
            float d = std::sqrt(dx*dx+dy*dy)/r;
            if (d >= 1) continue;
            float t = d <= s.hardness ? 1.f : (1-d)/(1-s.hardness);
            auto& c = mask[(y*w+x)*4 + unsigned(s.channel)];
            c = uint8_t(std::lround(std::lerp(float(c), s.erase ? 0.f : 255.f, s.strength*t*t*(3-2*t))));
        }
    }
    return KM_OK;
}

std::array<float, 4> ComputeMaskRatios(const uint8_t* mask, UINT w, UINT h) {
    if (!mask || !validSize(w,h)) return {};
    std::array<UINT,4> counts{};
    for (UINT i = 0; i < w*h; ++i, mask += 4)
        for (int c = 0; c < 4; ++c) counts[c] += mask[c] != 0;
    std::array<float,4> ratios{};
    for (int c = 0; c < 4; ++c) ratios[c] = float(double(counts[c])/(w*h));
    return ratios;
}
