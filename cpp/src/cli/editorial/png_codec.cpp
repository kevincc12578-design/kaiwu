#include "png_codec.hpp"

#ifndef NOMINMAX
#define NOMINMAX
#endif
#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#include <windows.h>
#include <objbase.h>
#include <wincodec.h>
#include <wrl/client.h>

#include <climits>
#include <cstring>
#include <limits>

#pragma comment(lib, "windowscodecs.lib")
#pragma comment(lib, "ole32.lib")

namespace kaiwu::cli::editorial {

namespace {

using Microsoft::WRL::ComPtr;

constexpr std::uint8_t kPngSig[8] = {0x89, 'P', 'N', 'G', '\r', '\n', 0x1A, '\n'};
constexpr std::uint8_t kPngIend[8] = {'I', 'E', 'N', 'D', 0xAE, 0x42, 0x60, 0x82};

struct ComGuard {
    HRESULT hr = CoInitializeEx(nullptr, COINIT_MULTITHREADED);

    ComGuard() = default;
    ComGuard(const ComGuard&) = delete;
    ComGuard& operator=(const ComGuard&) = delete;

    ~ComGuard() {
        if (SUCCEEDED(hr)) {
            CoUninitialize();
        }
    }

    HRESULT create_factory(ComPtr<IWICImagingFactory>& factory) const {
        if (FAILED(hr) && hr != RPC_E_CHANGED_MODE) {
            return hr;
        }
        return CoCreateInstance(
            CLSID_WICImagingFactory,
            nullptr,
            CLSCTX_INPROC_SERVER,
            IID_PPV_ARGS(factory.GetAddressOf()));
    }
};

std::uint32_t read_be32(const std::uint8_t* p) {
    return (static_cast<std::uint32_t>(p[0]) << 24) |
           (static_cast<std::uint32_t>(p[1]) << 16) |
           (static_cast<std::uint32_t>(p[2]) << 8) |
           static_cast<std::uint32_t>(p[3]);
}

bool valid_dimensions(std::uint32_t w, std::uint32_t h) {
    if (w == 0 || h == 0) {
        return false;
    }
    const std::uint64_t pixels = static_cast<std::uint64_t>(w) * static_cast<std::uint64_t>(h);
    return pixels >= 1 && pixels <= static_cast<std::uint64_t>(kMaxImagePixels);
}

// Validate PNG framing and reject APNG (acTL chunk) or oversize dimensions before WIC touches it.
bool validate_static_png_chunks(const std::vector<std::uint8_t>& bytes,
                                std::uint32_t& ihdr_w,
                                std::uint32_t& ihdr_h,
                                std::string& err) {
    if (!is_png_signature_and_iend(bytes)) {
        err = "Invalid PNG signature or IEND";
        return false;
    }
    std::size_t pos = 8;
    bool seen_ihdr = false;
    bool seen_iend = false;
    ihdr_w = 0;
    ihdr_h = 0;

    while (pos < bytes.size()) {
        if (bytes.size() - pos < 12) {
            err = "Truncated PNG chunk header";
            return false;
        }
        const std::uint32_t len = read_be32(bytes.data() + pos);
        const std::uint8_t* type = bytes.data() + pos + 4;
        pos += 8;
        if (bytes.size() - pos < static_cast<std::size_t>(len) + 4) {
            err = "Truncated PNG chunk payload";
            return false;
        }
        if (!seen_ihdr) {
            if (std::memcmp(type, "IHDR", 4) != 0 || len != 13) {
                err = "Missing or malformed IHDR chunk";
                return false;
            }
            ihdr_w = read_be32(bytes.data() + pos);
            ihdr_h = read_be32(bytes.data() + pos + 4);
            if (!valid_dimensions(ihdr_w, ihdr_h)) {
                err = "Subject must contain 1 to 8,000,000 pixels";
                return false;
            }
            seen_ihdr = true;
        } else {
            if (std::memcmp(type, "acTL", 4) == 0) {
                err = "Expected static PNG";
                return false;
            }
            if (std::memcmp(type, "IEND", 4) == 0) {
                if (len != 0) {
                    err = "Malformed IEND chunk";
                    return false;
                }
                seen_iend = true;
                pos += 4; // CRC
                break;
            }
        }
        pos += static_cast<std::size_t>(len) + 4; // payload + CRC
    }

    if (!seen_ihdr || !seen_iend || pos != bytes.size()) {
        err = "Malformed PNG chunk stream";
        return false;
    }
    return true;
}

bool decode_with_wic(const std::vector<std::uint8_t>& bytes,
                     const GUID& container_guid,
                     std::uint32_t expected_w,
                     std::uint32_t expected_h,
                     RgbaRaster& out,
                     std::string& err) {
    if (bytes.empty() || bytes.size() > static_cast<std::size_t>(MAXDWORD)) {
        err = "Invalid image buffer size";
        return false;
    }

    ComGuard com;
    ComPtr<IWICImagingFactory> factory;
    ComPtr<IWICStream> stream;
    ComPtr<IWICBitmapDecoder> decoder;
    ComPtr<IWICBitmapFrameDecode> frame;
    ComPtr<IWICFormatConverter> converter;

    HRESULT hr = com.create_factory(factory);
    if (SUCCEEDED(hr)) {
        hr = factory->CreateStream(&stream);
    }
    if (SUCCEEDED(hr)) {
        hr = stream->InitializeFromMemory(
            const_cast<BYTE*>(bytes.data()),
            static_cast<DWORD>(bytes.size()));
    }
    if (SUCCEEDED(hr)) {
        hr = factory->CreateDecoder(container_guid, nullptr, &decoder);
    }
    if (SUCCEEDED(hr)) {
        hr = decoder->Initialize(stream.Get(), WICDecodeMetadataCacheOnDemand);
    }
    UINT frame_count = 0;
    if (SUCCEEDED(hr)) {
        hr = decoder->GetFrameCount(&frame_count);
    }
    if (SUCCEEDED(hr) && frame_count == 0) {
        err = "Image contains no frames";
        return false;
    }
    if (SUCCEEDED(hr)) {
        hr = decoder->GetFrame(0, &frame);
    }
    UINT w = 0;
    UINT h = 0;
    if (SUCCEEDED(hr)) {
        hr = frame->GetSize(&w, &h);
    }
    if (FAILED(hr)) {
        err = "WIC decoder failed";
        return false;
    }
    if (!valid_dimensions(w, h)) {
        err = "Subject must contain 1 to 8,000,000 pixels";
        return false;
    }
    if ((expected_w != 0 && w != expected_w) || (expected_h != 0 && h != expected_h)) {
        err = "Expected static PNG";
        return false;
    }

    hr = factory->CreateFormatConverter(&converter);
    if (SUCCEEDED(hr)) {
        hr = converter->Initialize(
            frame.Get(),
            GUID_WICPixelFormat32bppRGBA,
            WICBitmapDitherTypeNone,
            nullptr,
            0.0,
            WICBitmapPaletteTypeCustom);
    }
    if (FAILED(hr)) {
        err = "WIC format conversion to 32bppRGBA failed";
        return false;
    }

    const std::size_t stride = static_cast<std::size_t>(w) * 4;
    const std::size_t buf_size = stride * static_cast<std::size_t>(h);
    if (stride > static_cast<std::size_t>(UINT_MAX) || buf_size > static_cast<std::size_t>(UINT_MAX)) {
        err = "Decoded raster exceeds buffer limit";
        return false;
    }

    RgbaRaster result;
    result.width = static_cast<std::size_t>(w);
    result.height = static_cast<std::size_t>(h);
    result.data.resize(buf_size);

    hr = converter->CopyPixels(
        nullptr,
        static_cast<UINT>(stride),
        static_cast<UINT>(buf_size),
        result.data.data());
    if (FAILED(hr)) {
        err = "WIC CopyPixels failed";
        return false;
    }

    out = std::move(result);
    err.clear();
    return true;
}

} // namespace

bool is_png_signature_and_iend(const std::vector<std::uint8_t>& bytes) {
    if (bytes.size() < 20) {
        return false;
    }
    return std::memcmp(bytes.data(), kPngSig, sizeof(kPngSig)) == 0 &&
           std::memcmp(bytes.data() + bytes.size() - sizeof(kPngIend), kPngIend, sizeof(kPngIend)) == 0;
}

bool is_jpeg_signature_and_eoi(const std::vector<std::uint8_t>& bytes) {
    if (bytes.size() < 5) {
        return false;
    }
    return bytes[0] == 0xFF && bytes[1] == 0xD8 && bytes[2] == 0xFF &&
           bytes[bytes.size() - 2] == 0xFF && bytes[bytes.size() - 1] == 0xD9;
}

bool decode_png_rgba(const std::vector<std::uint8_t>& bytes, RgbaRaster& out, std::string& err) {
    std::uint32_t ihdr_w = 0;
    std::uint32_t ihdr_h = 0;
    if (!validate_static_png_chunks(bytes, ihdr_w, ihdr_h, err)) {
        return false;
    }
    return decode_with_wic(bytes, GUID_ContainerFormatPng, ihdr_w, ihdr_h, out, err);
}

bool decode_jpeg_rgba(const std::vector<std::uint8_t>& bytes, RgbaRaster& out, std::string& err) {
    if (!is_jpeg_signature_and_eoi(bytes)) {
        err = "Invalid JPEG framing";
        return false;
    }
    return decode_with_wic(bytes, GUID_ContainerFormatJpeg, 0, 0, out, err);
}

bool encode_png_rgba(const RgbaRaster& raster, std::vector<std::uint8_t>& out, std::string& err) {
    if (raster.width == 0 || raster.height == 0 ||
        raster.width > static_cast<std::size_t>(UINT_MAX) ||
        raster.height > static_cast<std::size_t>(UINT_MAX) ||
        !valid_dimensions(static_cast<std::uint32_t>(raster.width), static_cast<std::uint32_t>(raster.height))) {
        err = "Invalid PNG raster dimensions";
        return false;
    }
    const std::size_t expected_size = raster.width * raster.height * 4;
    if (raster.data.size() != expected_size) {
        err = "PNG raster buffer size mismatch";
        return false;
    }

    ComGuard com;
    ComPtr<IWICImagingFactory> factory;
    ComPtr<IStream> mem_stream;
    ComPtr<IWICBitmapEncoder> encoder;
    ComPtr<IWICBitmapFrameEncode> frame;

    HRESULT hr = com.create_factory(factory);
    if (SUCCEEDED(hr)) {
        hr = CreateStreamOnHGlobal(nullptr, TRUE, &mem_stream);
    }
    if (SUCCEEDED(hr)) {
        hr = factory->CreateEncoder(GUID_ContainerFormatPng, nullptr, &encoder);
    }
    if (SUCCEEDED(hr)) {
        hr = encoder->Initialize(mem_stream.Get(), WICBitmapEncoderNoCache);
    }
    if (SUCCEEDED(hr)) {
        hr = encoder->CreateNewFrame(&frame, nullptr);
    }
    if (SUCCEEDED(hr)) {
        hr = frame->Initialize(nullptr);
    }
    const UINT w = static_cast<UINT>(raster.width);
    const UINT h = static_cast<UINT>(raster.height);
    if (SUCCEEDED(hr)) {
        hr = frame->SetSize(w, h);
    }
    // Windows WIC PNG encoder negotiates straight 32bppBGRA (non-premultiplied).
    WICPixelFormatGUID pixel_format = GUID_WICPixelFormat32bppBGRA;
    if (SUCCEEDED(hr)) {
        hr = frame->SetPixelFormat(&pixel_format);
    }
    if (SUCCEEDED(hr) && !IsEqualGUID(pixel_format, GUID_WICPixelFormat32bppBGRA)) {
        hr = WINCODEC_ERR_UNSUPPORTEDPIXELFORMAT;
    }

    const UINT row_bytes = w * 4;
    std::vector<BYTE> row(row_bytes);
    for (UINT y = 0; SUCCEEDED(hr) && y < h; ++y) {
        const std::uint8_t* src = raster.data.data() + static_cast<std::size_t>(y) * row_bytes;
        for (UINT x = 0; x < row_bytes; x += 4) {
            row[x + 0] = src[x + 2]; // B
            row[x + 1] = src[x + 1]; // G
            row[x + 2] = src[x + 0]; // R
            row[x + 3] = src[x + 3]; // A
        }
        hr = frame->WritePixels(1, row_bytes, row_bytes, row.data());
    }
    if (SUCCEEDED(hr)) {
        hr = frame->Commit();
    }
    if (SUCCEEDED(hr)) {
        hr = encoder->Commit();
    }

    STATSTG stat{};
    if (SUCCEEDED(hr)) {
        hr = mem_stream->Stat(&stat, STATFLAG_NONAME);
    }
    HGLOBAL hglobal = nullptr;
    if (SUCCEEDED(hr)) {
        hr = GetHGlobalFromStream(mem_stream.Get(), &hglobal);
    }
    if (FAILED(hr) || hglobal == nullptr) {
        err = "WIC PNG encode failed";
        return false;
    }

    const std::size_t byte_len = static_cast<std::size_t>(stat.cbSize.QuadPart);
    const void* locked = GlobalLock(hglobal);
    if (locked == nullptr) {
        err = "Failed to lock encoded PNG stream memory";
        return false;
    }
    std::vector<std::uint8_t> encoded(byte_len);
    if (byte_len > 0) {
        std::memcpy(encoded.data(), locked, byte_len);
    }
    GlobalUnlock(hglobal);

    if (!is_png_signature_and_iend(encoded)) {
        err = "Encoded PNG failed signature/IEND sanity check";
        return false;
    }
    out = std::move(encoded);
    err.clear();
    return true;
}

} // namespace kaiwu::cli::editorial
