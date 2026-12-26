#pragma once

#include <cstddef>
#include <cstdint>
#include <string>
#include <vector>

namespace kaiwu::cli::editorial {

inline constexpr std::size_t kMaxImagePixels = 8'000'000;

struct RgbaRaster {
    std::size_t width = 0;
    std::size_t height = 0;
    std::vector<std::uint8_t> data; // 8-bit straight RGBA, 4 * width * height bytes
};

bool is_png_signature_and_iend(const std::vector<std::uint8_t>& bytes);
bool is_jpeg_signature_and_eoi(const std::vector<std::uint8_t>& bytes);

// Decode a static PNG (rejecting APNG acTL, >8M pixels, or corrupt framing) to 8-bit straight RGBA.
bool decode_png_rgba(const std::vector<std::uint8_t>& bytes, RgbaRaster& out, std::string& err);

// Decode a JPEG (rejecting >8M pixels) to 8-bit RGBA via Windows WIC.
bool decode_jpeg_rgba(const std::vector<std::uint8_t>& bytes, RgbaRaster& out, std::string& err);

// Encode 8-bit straight RGBA to standard PNG bytes in memory via Windows WIC.
bool encode_png_rgba(const RgbaRaster& raster, std::vector<std::uint8_t>& out, std::string& err);

} // namespace kaiwu::cli::editorial
