#pragma once
#include "headrig_renderer.hpp"

namespace headrig {
struct Color { float r,g,b,a = 1; };
struct Vertex { float x,y,u,v; Color color; float effect; };
enum class Stencil { Off, Write, Test };
struct Batch {
    uint32_t start, count;
    Stencil stencil;
    uint32_t ref;
    HeadTexture texture;
};
struct Mesh {
    std::vector<Vertex> vertices;
    std::vector<Batch> batches;
    std::array<float,8> transform;
    Color background;
    double rimWidthPx{};
    std::array<double,2> eyeWidths{};
    void Build(const HeadRigProjectV1&, const HeadRigParamState&, const HeadRigPendulumState&,
               uint32_t width, uint32_t height, Pass pass, const HeadRigChains& chains = {});
};
} // namespace headrig
