#pragma once
inline constexpr char headRigShaders[] = R"HLSL(
cbuffer Transform : register(b0) {
    float4 rowX;
    float4 rowY;
};
struct Vertex {
    float2 pos : POSITION;
    float2 uv : TEXCOORD;
    float4 color : COLOR;
    float effect : TEXCOORD1;
};
struct Fragment {
    float4 pos : SV_POSITION;
    // Match WebGL pixel-center interpolation. Centroid UVs jump across
    // MSAA samples at silhouettes and make fwidth depend on coverage.
    float2 uv : TEXCOORD;
    float4 color : COLOR;
    nointerpolation float effect : TEXCOORD1;
};
Fragment VS_Head(Vertex v) {
    Fragment o;
    float3 p = float3(v.pos, 1);
    o.pos = float4(dot(rowX.xyz,p),dot(rowY.xyz,p),0,1);
    o.uv = v.uv;
    o.color = v.color;
    o.effect = v.effect;
    return o;
}
Texture2D skin : register(t0);
SamplerState linearClamp : register(s0);
// The aperture mesh first writes stencil per covered sample. Children are
// depth-stencil EQUAL draws, so even opaque custom textures obey the mask.
float4 PS_Head(Fragment f) : SV_TARGET {
    float4 color=f.color;
    if (f.effect==1) color.a*=smoothstep(0,max(fwidth(f.uv.y),.0001),min(f.uv.y,1-f.uv.y));
    if (f.effect==5) color.a*=1-smoothstep(0,1,f.uv.y);
    if (f.effect==6) color.a*=smoothstep(0,.42,min(f.uv.y,1-f.uv.y));
    if (f.effect==2) color.a*=1-smoothstep(0,1,length(2*f.uv-1));
    return color;
}
float4 PS_Texture(Fragment f) : SV_TARGET {
    float4 texel=skin.Sample(linearClamp,f.uv);
    if (f.effect==1) texel.a*=smoothstep(0,max(fwidth(texel.a),.0001),texel.a);
    clip(texel.a-.003);
    // Aperture inspection counts every stencil-written sample after discard.
    // Fractional alpha here can round real MSAA coverage down to black.
    if (f.effect==3) return f.color;
    return texel*f.color;
}
)HLSL";
