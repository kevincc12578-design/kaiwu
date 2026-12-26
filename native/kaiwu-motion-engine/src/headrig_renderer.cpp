#include "headrig_mesh.hpp"
#include "headrig_shaders_hlsl.hpp"
#include "audit_sheet.hpp"
#include "win32_host.hpp"
#include <d3dcompiler.h>
#include <dxgi1_2.h>
#include <wrl/client.h>
#include <chrono>

namespace headrig {
using Microsoft::WRL::ComPtr;
using Clock = std::chrono::steady_clock;
namespace {
constexpr auto rgba = DXGI_FORMAT_R8G8B8A8_UNORM;
void check(HRESULT hr, const char* operation) {
    if (FAILED(hr)) throw host::Error(KM_ERR_D3D11_INIT_FAILED,
        std::format("HeadRig {} (HRESULT 0x{:08X})",operation,static_cast<unsigned long>(hr)));
}

ComPtr<ID3DBlob> compile(const char* entry) {
    ComPtr<ID3DBlob> code, errors;
    auto hr = D3DCompile(headRigShaders,sizeof(headRigShaders)-1,"headrig.hlsl",nullptr,nullptr,
        entry,entry[0]=='V' ? "vs_5_0" : "ps_5_0",D3DCOMPILE_ENABLE_STRICTNESS,0,&code,&errors);
    if (FAILED(hr)) throw host::Error(KM_ERR_SHADER_COMPILE_FAILED,
        errors ? static_cast<const char*>(errors->GetBufferPointer()) : entry);
    return code;
}
} // namespace

struct Renderer::State {
    ComPtr<ID3D11Device> device;
    ComPtr<ID3D11DeviceContext> ctx;
    ComPtr<ID3D11RenderTargetView> target;
    ComPtr<ID3D11DepthStencilView> stencil;
    ComPtr<ID3D11Texture2D> color, resolved, staging;
    ComPtr<ID3D11VertexShader> vs;
    ComPtr<ID3D11PixelShader> solid, textured;
    ComPtr<ID3D11InputLayout> layout;
    ComPtr<ID3D11RasterizerState> raster;
    ComPtr<ID3D11BlendState> blend;
    ComPtr<ID3D11SamplerState> sampler;
    ComPtr<ID3D11DepthStencilState> modes[3];
    ComPtr<ID3D11Buffer> vertices, transform;
    UINT capacity{};
    std::array<ComPtr<ID3D11ShaderResourceView>,size_t(HeadTexture::Count)> textures;
    HeadRigProjectV1 project;
    Mesh mesh;
    bool auditCrop=false;
    KmFrameTelemetry tel{};

    void initDevice(bool warp) {
        ComPtr<IDXGIAdapter1> preferred;
        if (!warp) {
            ComPtr<IDXGIFactory1> factory;
            check(CreateDXGIFactory1(IID_PPV_ARGS(factory.GetAddressOf())),"DXGI factory");
            for (UINT i=0;; ++i) {
                ComPtr<IDXGIAdapter1> candidate;
                if (FAILED(factory->EnumAdapters1(i,&candidate))) break;
                DXGI_ADAPTER_DESC1 desc{};
                if (SUCCEEDED(candidate->GetDesc1(&desc)) && wcsstr(desc.Description,L"6800 XT")) {
                    preferred = candidate;
                    break;
                }
            }
        }
        auto create = [&](IDXGIAdapter* adapter, D3D_DRIVER_TYPE type) {
            D3D_FEATURE_LEVEL level = D3D_FEATURE_LEVEL_11_0;
            return D3D11CreateDevice(adapter,type,nullptr,0,&level,1,D3D11_SDK_VERSION,&device,nullptr,&ctx);
        };
        bool hardware = !warp && ((preferred && SUCCEEDED(create(preferred.Get(),D3D_DRIVER_TYPE_UNKNOWN))) ||
                                   SUCCEEDED(create(nullptr,D3D_DRIVER_TYPE_HARDWARE)));
        if (!hardware) check(create(nullptr,D3D_DRIVER_TYPE_WARP),"WARP device");
        ComPtr<IDXGIDevice> dxgi;
        ComPtr<IDXGIAdapter> adapter;
        ComPtr<IDXGIAdapter1> adapter1;
        DXGI_ADAPTER_DESC1 desc{};
        check(device.As(&dxgi),"DXGI device");
        check(dxgi->GetAdapter(&adapter),"adapter");
        check(adapter.As(&adapter1),"adapter version");
        check(adapter1->GetDesc1(&desc),"adapter description");
        tel.is_hardware_gpu = hardware && !(desc.Flags & DXGI_ADAPTER_FLAG_SOFTWARE);
        WideCharToMultiByte(CP_UTF8,0,desc.Description,-1,tel.adapter_name,sizeof(tel.adapter_name),nullptr,nullptr);
    }

    void initTargets(UINT w, UINT h) {
        tel.width = w;
        tel.height = h;
        D3D11_TEXTURE2D_DESC desc{};
        desc.Width = w;
        desc.Height = h;
        desc.ArraySize = desc.MipLevels = 1;
        desc.SampleDesc.Count = 4;
        desc.Format = rgba;
        desc.BindFlags = D3D11_BIND_RENDER_TARGET;
        check(device->CreateTexture2D(&desc,nullptr,&color),"4x MSAA color");
        check(device->CreateRenderTargetView(color.Get(),nullptr,&target),"target");
        desc.Format = DXGI_FORMAT_D24_UNORM_S8_UINT;
        desc.BindFlags = D3D11_BIND_DEPTH_STENCIL;
        ComPtr<ID3D11Texture2D> depth;
        check(device->CreateTexture2D(&desc,nullptr,&depth),"4x MSAA stencil");
        check(device->CreateDepthStencilView(depth.Get(),nullptr,&stencil),"stencil view");
        desc.SampleDesc.Count = 1;
        desc.Format = rgba;
        desc.BindFlags = 0;
        check(device->CreateTexture2D(&desc,nullptr,&resolved),"resolve texture");
        desc.Usage = D3D11_USAGE_STAGING;
        desc.CPUAccessFlags = D3D11_CPU_ACCESS_READ;
        check(device->CreateTexture2D(&desc,nullptr,&staging),"readback texture");
        D3D11_VIEWPORT viewport{0,0,float(w),float(h),0,1};
        ctx->RSSetViewports(1,&viewport);
    }

    void initPipeline(const HeadRigProjectV1& source) {
        auto code = compile("VS_Head");
        check(device->CreateVertexShader(code->GetBufferPointer(),code->GetBufferSize(),nullptr,&vs),"vertex shader");
        D3D11_INPUT_ELEMENT_DESC inputs[]{
            {"POSITION",0,DXGI_FORMAT_R32G32_FLOAT,0,0,D3D11_INPUT_PER_VERTEX_DATA,0},
            {"TEXCOORD",0,DXGI_FORMAT_R32G32_FLOAT,0,8,D3D11_INPUT_PER_VERTEX_DATA,0},
            {"COLOR",0,DXGI_FORMAT_R32G32B32A32_FLOAT,0,16,D3D11_INPUT_PER_VERTEX_DATA,0},
            {"TEXCOORD",1,DXGI_FORMAT_R32_FLOAT,0,32,D3D11_INPUT_PER_VERTEX_DATA,0}
        };
        check(device->CreateInputLayout(inputs,4,code->GetBufferPointer(),code->GetBufferSize(),&layout),"layout");
        code = compile("PS_Head");
        check(device->CreatePixelShader(code->GetBufferPointer(),code->GetBufferSize(),nullptr,&solid),"solid");
        code = compile("PS_Texture");
        check(device->CreatePixelShader(code->GetBufferPointer(),code->GetBufferSize(),nullptr,&textured),"texture");
        for (auto mode : {Stencil::Off,Stencil::Write,Stencil::Test}) {
            D3D11_DEPTH_STENCIL_DESC d{};
            d.DepthFunc = D3D11_COMPARISON_ALWAYS;
            d.StencilEnable = mode!=Stencil::Off;
            d.StencilReadMask = 0xff;
            d.StencilWriteMask = mode==Stencil::Write ? 0xff : 0;
            d.FrontFace.StencilFailOp = d.FrontFace.StencilDepthFailOp = D3D11_STENCIL_OP_KEEP;
            d.FrontFace.StencilPassOp = mode==Stencil::Write ? D3D11_STENCIL_OP_REPLACE : D3D11_STENCIL_OP_KEEP;
            d.FrontFace.StencilFunc = mode==Stencil::Test ? D3D11_COMPARISON_EQUAL : D3D11_COMPARISON_ALWAYS;
            d.BackFace = d.FrontFace;
            check(device->CreateDepthStencilState(&d,&modes[int(mode)]),"stencil mode");
        }
        D3D11_RASTERIZER_DESC rs{};
        rs.FillMode = D3D11_FILL_SOLID;
        rs.CullMode = D3D11_CULL_NONE;
        rs.MultisampleEnable = rs.DepthClipEnable = TRUE;
        check(device->CreateRasterizerState(&rs,&raster),"rasterization");
        D3D11_BLEND_DESC desc{};
        auto& rt = desc.RenderTarget[0];
        rt.BlendEnable = TRUE;
        rt.SrcBlend = D3D11_BLEND_SRC_ALPHA;
        rt.DestBlend = D3D11_BLEND_INV_SRC_ALPHA;
        rt.SrcBlendAlpha = D3D11_BLEND_ZERO;
        rt.DestBlendAlpha = D3D11_BLEND_ONE;
        rt.BlendOp = rt.BlendOpAlpha = D3D11_BLEND_OP_ADD;
        rt.RenderTargetWriteMask = D3D11_COLOR_WRITE_ENABLE_ALL;
        check(device->CreateBlendState(&desc,&blend),"alpha blend");
        D3D11_SAMPLER_DESC sm{};
        sm.Filter = D3D11_FILTER_MIN_MAG_MIP_LINEAR;
        sm.AddressU = sm.AddressV = sm.AddressW = D3D11_TEXTURE_ADDRESS_CLAMP;
        sm.ComparisonFunc = D3D11_COMPARISON_NEVER;
        sm.MaxLOD = D3D11_FLOAT32_MAX;
        check(device->CreateSamplerState(&sm,&sampler),"sampler");
        D3D11_BUFFER_DESC cb{};
        cb.ByteWidth = sizeof(mesh.transform);
        cb.BindFlags = D3D11_BIND_CONSTANT_BUFFER;
        check(device->CreateBuffer(&cb,nullptr,&transform),"transform");
        for (size_t i=0; i<textures.size(); ++i) {
            const auto& img = source.customTextures[i];
            if (!img.valid()) continue;
            D3D11_TEXTURE2D_DESC td{};
            td.Width = img.width;
            td.Height = img.height;
            td.Format = rgba;
            td.ArraySize = td.MipLevels = td.SampleDesc.Count = 1;
            td.Usage = D3D11_USAGE_IMMUTABLE;
            td.BindFlags = D3D11_BIND_SHADER_RESOURCE;
            D3D11_SUBRESOURCE_DATA data{img.rgba.data(),img.width*4,0};
            ComPtr<ID3D11Texture2D> texture;
            check(device->CreateTexture2D(&td,&data,&texture),"upload");
            check(device->CreateShaderResourceView(texture.Get(),nullptr,&textures[i]),"texture view");
            project.customTextures[i].width = img.width;
            project.customTextures[i].height = img.height;
        }
        ctx->RSSetState(raster.Get());
        ctx->OMSetBlendState(blend.Get(),nullptr,UINT_MAX);
        ctx->IASetPrimitiveTopology(D3D11_PRIMITIVE_TOPOLOGY_TRIANGLELIST);
        ctx->IASetInputLayout(layout.Get());
        ctx->VSSetShader(vs.Get(),nullptr,0);
        ctx->VSSetConstantBuffers(0,1,transform.GetAddressOf());
        ctx->PSSetSamplers(0,1,sampler.GetAddressOf());
    }

    void draw(std::vector<uint8_t>& pixels) {
        UINT size = UINT(mesh.vertices.size()*sizeof(Vertex));
        if (size>capacity) {
            D3D11_BUFFER_DESC desc{};
            desc.ByteWidth = std::max(size,512u*1024);
            desc.BindFlags = D3D11_BIND_VERTEX_BUFFER;
            desc.Usage = D3D11_USAGE_DYNAMIC;
            desc.CPUAccessFlags = D3D11_CPU_ACCESS_WRITE;
            check(device->CreateBuffer(&desc,nullptr,vertices.ReleaseAndGetAddressOf()),"vertex buffer");
            capacity = desc.ByteWidth;
        }
        D3D11_MAPPED_SUBRESOURCE mapped{};
        if (size) {
            check(ctx->Map(vertices.Get(),0,D3D11_MAP_WRITE_DISCARD,0,&mapped),"vertex upload");
            memcpy(mapped.pData,mesh.vertices.data(),size);
            ctx->Unmap(vertices.Get(),0);
        }
        ctx->UpdateSubresource(transform.Get(),0,nullptr,mesh.transform.data(),0,0);
        UINT stride = sizeof(Vertex), offset = 0;
        ctx->IASetVertexBuffers(0,1,vertices.GetAddressOf(),&stride,&offset);
        ctx->OMSetRenderTargets(1,target.GetAddressOf(),stencil.Get());
        const auto& bg = mesh.background;
        const float clear[]{bg.r,bg.g,bg.b,bg.a};
        ctx->ClearRenderTargetView(target.Get(),clear);
        ctx->ClearDepthStencilView(stencil.Get(),D3D11_CLEAR_STENCIL,1,0);
        for (const auto& b : mesh.batches) {
            ctx->OMSetDepthStencilState(modes[int(b.stencil)].Get(),b.ref);
            if (b.texture!=HeadTexture::Count) {
                ctx->PSSetShader(textured.Get(),nullptr,0);
                ctx->PSSetShaderResources(0,1,textures[size_t(b.texture)].GetAddressOf());
            } else ctx->PSSetShader(solid.Get(),nullptr,0);
            ctx->Draw(b.count,b.start);
        }
        ctx->OMSetRenderTargets(0,nullptr,nullptr);
        ctx->ResolveSubresource(resolved.Get(),0,color.Get(),0,rgba);
        ctx->CopyResource(staging.Get(),resolved.Get());
        check(ctx->Map(staging.Get(),0,D3D11_MAP_READ,0,&mapped),"readback");
        const auto* src = static_cast<const uint8_t*>(mapped.pData);
        for (size_t row=0; row<tel.height; ++row)
            memcpy(pixels.data()+row*tel.width*4,src+row*mapped.RowPitch,tel.width*4);
        ctx->Unmap(staging.Get(),0);
    }
};

Renderer::Renderer(const HeadRigProjectV1& p, bool warp, bool sheet) : state(std::make_unique<State>()) {
    state->auditCrop=sheet && p.layeredPack && p.customTextures[size_t(HeadTexture::background)].width;
    state->project.width=p.width; state->project.height=p.height;
    state->project.skullSurface=p.skullSurface;
    state->project.ccsSurface=p.ccsSurface;
    state->project.ccsAnchors=p.ccsAnchors;
    state->project.layeredPack=p.layeredPack;
    state->project.recipe = p.recipe;
    state->project.defaultParams = p.defaultParams;
    state->project.pendulum = p.pendulum;
    state->project.backgroundHex = p.backgroundHex;
    state->initDevice(warp);
    state->initTargets(sheet ? audit::width : p.width,sheet ? audit::height : p.height);
    state->initPipeline(p);
}

Renderer::~Renderer() = default;
const KmFrameTelemetry& Renderer::Telemetry() const { return state->tel; }

void Renderer::Render(const HeadRigParamState& p, const HeadRigPendulumState& physics,
                      std::vector<uint8_t>& pixels, Pass pass, const HeadRigChains& chains) {
    auto start = Clock::now();
    auto& tel = state->tel;
    pixels.resize(size_t(tel.width)*tel.height*4);
    // Crop the framed project for a full-bleed audit tile, without changing CCS.
    auto w=state->auditCrop?state->project.width:tel.width;
    auto h=state->auditCrop?state->project.height:tel.height;
    state->mesh.Build(state->project,p,physics,w,h,pass,chains);
    if (state->auditCrop) {
        double zoom=std::max(double(tel.width)/w,double(tel.height)/h);
        for(int i:{0,2}) state->mesh.transform[i]*=float(w*zoom/tel.width);
        for(int i:{5,6}) state->mesh.transform[i]*=float(h*zoom/tel.height);
    }
    state->draw(pixels);
    tel.mesh_triangle_count = UINT(state->mesh.vertices.size()/3);
    tel.frame_ms = std::chrono::duration<float,std::milli>(Clock::now()-start).count();
}

void Renderer::AuditSheet(const std::string& out) {
    if (state->tel.width!=audit::width || state->tel.height!=audit::height)
        throw host::Error(KM_ERR_INVALID_ARG,"Expected HeadRig sheet target");
    audit::Sheet sheet;
    const std::vector<std::string> labels{
        "Front","Turn left   /   35 deg","Turn right   /   35 deg","Look up   /   30 deg",
        "Look down   /   30 deg","Wink left","Wink right","Crescent smile",
        "Surprise   /   O","Laugh   /   fangs","Asymmetric smile","Tilt   /   stop +100 ms"
    };
    for (int i=0; i<12; ++i) {
        auto p = Pose(poses[i],state->project.defaultParams);
        Render(p,Snapshot(p,state->project.pendulum,i==11),sheet.panel);
        sheet.Place(i);
    }
    if (!sheet.Labels(labels,false)) throw host::Error(KM_ERR_IO_FAILED,"Cannot draw HeadRig labels");
    std::string error;
    host::Check(EncodePngRgba(out,1600,900,sheet.pixels.data(),6400,error),error);
}
} // namespace headrig
