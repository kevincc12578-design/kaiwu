#include "d3d11_renderer.hpp"
#include "shaders_hlsl.hpp"
#include "audit_sheet.hpp"
#include <d3d11.h>
#include <dxgi1_2.h>
#include <d3dcompiler.h>
#include <wrl/client.h>
#include <algorithm>
#include <chrono>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <numbers>

using Microsoft::WRL::ComPtr;
namespace {
using Clock = std::chrono::steady_clock;
constexpr UINT grid = 32;
constexpr UINT triangles = grid * grid * 2;
constexpr DXGI_FORMAT format = DXGI_FORMAT_R8G8B8A8_UNORM;
struct Vec4 { float x, y, z, w; };

// Mirrors the sixteen float4 registers and two pin arrays in Frame.
struct alignas(16) FrameData {
    Vec4 timePointer, viewport, camera, wind, motion, breath, rays;
    Bounds blink, mouth;
    Vec4 expression, particle, post;
    Vec4 impulseGaze;
    Bounds eyeBounds;
    Vec4 eyeParams, overrides;
    Vec4 posRad[16], pinMotion[16];
};
static_assert(sizeof(FrameData) == (16+32)*16);

FrameData constants(const SceneMotionProject& p, const KmFrameTelemetry& tel,
                    KmDebugView debug, double time, float x, float y, const SpringSnapshot& physics,
                    bool live, const audit::Panel* panel) {
    const auto& d = p.depthParallax;
    const auto& l = p.localDynamics;
    const auto& e = p.microExpression;
    const auto& a = p.atmosphere;
    FrameData c{};
    double t = std::fmod(time,p.durationSec)/p.durationSec;
    if (t < 0) t += 1;
    const auto& k = p.eyeKit;
    float gx = live ? physics.gaze_x : std::clamp(x,-1.f,1.f);
    float gy = live ? physics.gaze_y : std::clamp(y,-1.f,1.f);
    c.impulseGaze = {physics.impulse_x,physics.impulse_y,gx,gy};
    if (panel) c.impulseGaze = {panel->impulseX,panel->impulseY,panel->gazeX,panel->gazeY};
    c.eyeBounds = k.bounds;
    c.eyeParams = {k.followPointer ? k.gazeRangeX : 0.f,k.followPointer ? k.gazeRangeY : 0.f,
                   k.depth,float(k.enabled)};
    c.overrides.x = panel ? panel->blink : -1.f;
    c.overrides.z = panel ? panel->pendantX : physics.pendantX;
    c.overrides.w = panel ? panel->pendantY : physics.pendantY;
    if (!d.enabled || !d.mouseFollow) x = y = 0;
    c.timePointer = {float(t),float(p.durationSec),std::clamp(x,-1.f,1.f),std::clamp(y,-1.f,1.f)};
    c.viewport = {1.f/tel.width,1.f/tel.height,float(p.puppetPins.size()),float(debug)};
    c.camera = {d.enabled ? d.strength : 0.f,d.cameraBreatheAmp,d.cameraSwayAmp,d.focusDepth};
    c.wind = {d.dofEnabled ? d.aperture : 0.f,l.windAmplitude,l.windFrequency,
              l.windAngleDeg*std::numbers::pi_v<float>/180};
    c.motion = {float(l.windCyclesPerLoop),l.rippleAmplitude,float(l.rippleCyclesPerLoop),l.breathAmplitude};
    c.breath = {l.breathAnchorX,l.breathAnchorY,float(l.breathCyclesPerLoop),l.glowIntensity};
    float preset = a.particlePreset == "amber-dust" ? 1.f : a.particlePreset == "jelly-bokeh" ? 2.f :
                   a.particlePreset == "petal-drift" ? 3.f : a.particlePreset == "spark-ember" ? 4.f : 0.f;
    c.rays = {l.godRaysOriginX,l.godRaysOriginY,l.godRaysIntensity,preset};
    c.blink = e.blinkBounds;
    c.mouth = e.mouthBounds;
    c.expression = {e.blinkDepth,e.mouthDepth,float(e.enabled && p.blink.valid()),float(e.enabled && p.mouth.valid())};
    auto rgb = std::strtoul(a.particleColor.c_str()+1,nullptr,16);
    c.particle = {float((rgb>>16)&255)/255,float((rgb>>8)&255)/255,float(rgb&255)/255,a.particleSpeed};
    c.post = {a.vignette,a.filmGrain,a.chromaticAberration,a.exposure};
    for (size_t i=0; i<p.puppetPins.size(); ++i) {
        auto& pin = p.puppetPins[i];
        c.posRad[i] = {pin.x,pin.y,pin.radius,float(pin.kind)};
        c.pinMotion[i] = {pin.amp_x,pin.amp_y,pin.phase_rad,float(pin.cycles_per_loop)};
    }
    return c;
}

struct Targets {
    ComPtr<ID3D11Texture2D> color, staging;
    ComPtr<ID3D11RenderTargetView> view;
};
using Views = std::array<ComPtr<ID3D11ShaderResourceView>,9>;
} // namespace

struct D3D11Renderer::State {
    ComPtr<ID3D11Device> device;
    ComPtr<ID3D11DeviceContext> ctx;
    ComPtr<IDXGISwapChain> swap;
    ComPtr<ID3D11VertexShader> sceneVS, particleVS;
    ComPtr<ID3D11PixelShader> scenePS, particlePS;
    ComPtr<ID3D11Buffer> indices, params;
    ComPtr<ID3D11SamplerState> sampler;
    ComPtr<ID3D11BlendState> additive;
    ComPtr<ID3D11RasterizerState> raster;
    Targets targets;
    Views views;
    PhysicsSpringSolver solver;
    SpringSnapshot physics{};
    bool live = false;

    void resetPhysics() {
        solver.Reset();
        physics = {};
        live = false;
    }

    UINT requestedW{}, requestedH{};
    KmFrameTelemetry telemetry{};
    KmDebugView debug = KM_DEBUG_NONE;
    std::unique_ptr<SceneMotionProject> project;
    std::string error;
    bool ready{};

    KmResult fail(KmResult code, const char* what, HRESULT hr = S_OK) {
        error = what;
        if (FAILED(hr)) {
            char info[32]{};
            sprintf_s(info, " (HRESULT 0x%08lX)", static_cast<unsigned long>(hr));
            error += info;
        }
        return code;
    }

    KmResult initDevice(bool forceWarp, HWND window) {
        auto create = [&](D3D_DRIVER_TYPE type) {
            D3D_FEATURE_LEVEL level = D3D_FEATURE_LEVEL_11_0;
            return D3D11CreateDevice(nullptr,type,nullptr,0,&level,1,D3D11_SDK_VERSION,
                                     &device,nullptr,&ctx);
        };
        bool hardware = !forceWarp && SUCCEEDED(create(D3D_DRIVER_TYPE_HARDWARE));
        if (!hardware) {
            HRESULT hr = create(D3D_DRIVER_TYPE_WARP);
            if (FAILED(hr)) return fail(KM_ERR_D3D11_INIT_FAILED,"D3D11CreateDevice",hr);
        }
        ComPtr<IDXGIDevice> dxgi;
        ComPtr<IDXGIAdapter> adapter;
        DXGI_ADAPTER_DESC desc{};
        HRESULT hr = device.As(&dxgi);
        if (SUCCEEDED(hr)) hr = dxgi->GetAdapter(&adapter);
        if (SUCCEEDED(hr)) hr = adapter->GetDesc(&desc);
        if (FAILED(hr)) return fail(KM_ERR_D3D11_INIT_FAILED,"DXGI adapter",hr);
        ComPtr<IDXGIAdapter1> adapter1;
        DXGI_ADAPTER_DESC1 desc1{};
        if (SUCCEEDED(adapter.As(&adapter1)) && SUCCEEDED(adapter1->GetDesc1(&desc1)) &&
            (desc1.Flags & DXGI_ADAPTER_FLAG_SOFTWARE)) hardware = false;
        telemetry.is_hardware_gpu = hardware;
        char name[512]{};
        WideCharToMultiByte(CP_UTF8,0,desc.Description,-1,name,sizeof(name),nullptr,nullptr);
        size_t n = std::min(strlen(name),sizeof(telemetry.adapter_name)-1);
        while (n && (name[n]&0xc0) == 0x80) --n;
        memcpy(telemetry.adapter_name,name,n);
        if (!window) return KM_OK;
        ComPtr<IDXGIFactory> factory;
        hr = adapter->GetParent(IID_PPV_ARGS(factory.GetAddressOf()));
        DXGI_SWAP_CHAIN_DESC sc{};
        sc.BufferDesc.Width = requestedW;
        sc.BufferDesc.Height = requestedH;
        sc.BufferDesc.Format = format;
        sc.SampleDesc.Count = 1;
        sc.BufferUsage = DXGI_USAGE_RENDER_TARGET_OUTPUT;
        sc.BufferCount = 2;
        sc.Windowed = TRUE;
        sc.OutputWindow = window;
        sc.SwapEffect = DXGI_SWAP_EFFECT_FLIP_DISCARD;
        if (SUCCEEDED(hr)) hr = factory->CreateSwapChain(device.Get(),&sc,&swap);
        if (FAILED(hr)) return fail(KM_ERR_D3D11_INIT_FAILED,"CreateSwapChain",hr);
        factory->MakeWindowAssociation(window,DXGI_MWA_NO_ALT_ENTER);
        return KM_OK;
    }

    KmResult initPipeline() {
        for (auto entry : {"VS_SceneMain","PS_SceneMain","VS_Particle","PS_Particle"}) {
            bool vs = entry[0] == 'V';
            bool scene = entry[3] == 'S';
            ComPtr<ID3DBlob> code, log;
            HRESULT hr = D3DCompile(kShadersHlsl,sizeof(kShadersHlsl)-1,"kaiwu_motion.hlsl",
                nullptr,nullptr,entry,vs ? "vs_5_0" : "ps_5_0",
                D3DCOMPILE_ENABLE_STRICTNESS | D3DCOMPILE_OPTIMIZATION_LEVEL3,0,&code,&log);
            if (FAILED(hr)) {
                fail(KM_ERR_SHADER_COMPILE_FAILED,entry,hr);
                if (log) error.append(static_cast<const char*>(log->GetBufferPointer()),log->GetBufferSize());
                return KM_ERR_SHADER_COMPILE_FAILED;
            }
            auto bytes = code->GetBufferPointer();
            auto length = code->GetBufferSize();
            if (vs) hr = device->CreateVertexShader(bytes,length,nullptr,(scene ? sceneVS : particleVS).GetAddressOf());
            else hr = device->CreatePixelShader(bytes,length,nullptr,(scene ? scenePS : particlePS).GetAddressOf());
            if (FAILED(hr)) return fail(KM_ERR_SHADER_COMPILE_FAILED,entry,hr);
        }
        std::array<uint16_t,triangles*3> mesh{};
        size_t i = 0;
        for (UINT y=0; y<grid; ++y) for (UINT x=0; x<grid; ++x) {
            UINT a = y*(grid+1)+x, b = a+grid+1;
            for (UINT index : {a,a+1,b,b,a+1,b+1}) mesh[i++] = uint16_t(index);
        }
        D3D11_BUFFER_DESC buffer{};
        buffer.ByteWidth = sizeof(mesh);
        buffer.BindFlags = D3D11_BIND_INDEX_BUFFER;
        buffer.Usage = D3D11_USAGE_IMMUTABLE;
        D3D11_SUBRESOURCE_DATA initial{mesh.data(),0,0};
        HRESULT hr = device->CreateBuffer(&buffer,&initial,&indices);
        buffer.ByteWidth = sizeof(FrameData);
        buffer.BindFlags = D3D11_BIND_CONSTANT_BUFFER;
        buffer.Usage = D3D11_USAGE_DEFAULT;
        if (SUCCEEDED(hr)) hr = device->CreateBuffer(&buffer,nullptr,&params);
        D3D11_SAMPLER_DESC sm{};
        sm.Filter = D3D11_FILTER_MIN_MAG_MIP_LINEAR;
        sm.AddressU = sm.AddressV = sm.AddressW = D3D11_TEXTURE_ADDRESS_CLAMP;
        sm.ComparisonFunc = D3D11_COMPARISON_NEVER;
        sm.MaxLOD = D3D11_FLOAT32_MAX;
        if (SUCCEEDED(hr)) hr = device->CreateSamplerState(&sm,&sampler);
        D3D11_BLEND_DESC blend{};
        auto& rt = blend.RenderTarget[0];
        rt.BlendEnable = TRUE;
        rt.SrcBlend = D3D11_BLEND_SRC_ALPHA;
        rt.DestBlend = D3D11_BLEND_ONE;
        rt.SrcBlendAlpha = D3D11_BLEND_ZERO;
        rt.DestBlendAlpha = D3D11_BLEND_ONE;
        rt.BlendOp = rt.BlendOpAlpha = D3D11_BLEND_OP_ADD;
        rt.RenderTargetWriteMask = D3D11_COLOR_WRITE_ENABLE_ALL;
        if (SUCCEEDED(hr)) hr = device->CreateBlendState(&blend,&additive);
        D3D11_RASTERIZER_DESC rs{};
        rs.FillMode = D3D11_FILL_SOLID;
        rs.CullMode = D3D11_CULL_NONE;
        rs.DepthClipEnable = TRUE;
        if (SUCCEEDED(hr)) hr = device->CreateRasterizerState(&rs,&raster);
        if (FAILED(hr)) return fail(KM_ERR_D3D11_INIT_FAILED,"Create pipeline state",hr);
        ready = true;
        return KM_OK;
    }

    KmResult allocate(UINT w, UINT h) {
        if (!ready || !w || !h || w>16384 || h>16384)
            return fail(KM_ERR_INVALID_ARG,"Invalid render size or device");
        if (targets.view && w == telemetry.width && h == telemetry.height) return KM_OK;
        Targets next;
        HRESULT hr = S_OK;
        if (swap) {
            ctx->OMSetRenderTargets(0,nullptr,nullptr);
            targets = {};
            hr = swap->ResizeBuffers(0,w,h,DXGI_FORMAT_UNKNOWN,0);
            if (SUCCEEDED(hr)) hr = swap->GetBuffer(0,IID_PPV_ARGS(next.color.GetAddressOf()));
        } else {
            D3D11_TEXTURE2D_DESC desc{};
            desc.Width = w;
            desc.Height = h;
            desc.ArraySize = desc.MipLevels = desc.SampleDesc.Count = 1;
            desc.Format = format;
            desc.BindFlags = D3D11_BIND_RENDER_TARGET;
            hr = device->CreateTexture2D(&desc,nullptr,&next.color);
        }
        if (SUCCEEDED(hr)) hr = device->CreateRenderTargetView(next.color.Get(),nullptr,&next.view);
        if (FAILED(hr)) return fail(KM_ERR_D3D11_INIT_FAILED,"Allocate render target",hr);
        targets = std::move(next);
        telemetry.width = w;
        telemetry.height = h;
        return KM_OK;
    }

    void uploadField(ID3D11ShaderResourceView* view, const RgbaImage& image) {
        ComPtr<ID3D11Resource> resource;
        view->GetResource(&resource);
        ctx->UpdateSubresource(resource.Get(),0,nullptr,image.rgba.data(),image.width*4,0);
        ctx->GenerateMips(view);
    }

    void updateMask(bool upload) {
        auto& mask = project->mask;
        auto ratios = ComputeMaskRatios(mask.rgba.data(),mask.width,mask.height);
        telemetry.mask_ratio_wind = ratios[0];
        telemetry.mask_ratio_ripple = ratios[1];
        telemetry.mask_ratio_breath = ratios[2];
        telemetry.mask_ratio_glow = ratios[3];
        if (upload) uploadField(views[2].Get(),mask);
    }

    KmResult load(std::unique_ptr<SceneMotionProject> p) {
        error.clear();
        if (!ready || !p->base.valid() || !p->mask.valid() || !p->depth.valid() ||
            p->puppetPins.size()>16 || !(p->durationSec>0) || !std::isfinite(p->durationSec) ||
            p->atmosphere.particleCount>128 || p->atmosphere.particleColor.size()!=7)
            return fail(KM_ERR_INVALID_ARG,"Invalid project or uninitialized device");
        Views next;
        size_t i=0;
        for (auto image : {&p->base,&p->depth,&p->mask,&p->blink,&p->mouth,
                           &p->sclera,&p->iris,&p->upperLash,&p->lowerLash}) {
            if (image->valid()) {
                D3D11_TEXTURE2D_DESC desc{};
                desc.Width = image->width;
                desc.Height = image->height;
                desc.MipLevels = desc.ArraySize = desc.SampleDesc.Count = 1;
                desc.Format = format;
                const bool field = i == 1 || i == 2; // depth and mask
                desc.Usage = field ? D3D11_USAGE_DEFAULT : D3D11_USAGE_IMMUTABLE;
                desc.BindFlags = D3D11_BIND_SHADER_RESOURCE;
                if (field) {
                    desc.MipLevels = 0;
                    desc.BindFlags |= D3D11_BIND_RENDER_TARGET;
                    desc.MiscFlags = D3D11_RESOURCE_MISC_GENERATE_MIPS;
                }
                D3D11_SUBRESOURCE_DATA src{image->rgba.data(),image->width*4,0};
                ComPtr<ID3D11Texture2D> texture;
                HRESULT hr = device->CreateTexture2D(&desc,field ? nullptr : &src,&texture);
                if (SUCCEEDED(hr)) hr = device->CreateShaderResourceView(texture.Get(),nullptr,&next[i]);
                if (FAILED(hr)) return fail(KM_ERR_D3D11_INIT_FAILED,"Upload scene texture",hr);
                if (field) uploadField(next[i].Get(),*image);
            }
            ++i;
        }
        auto rc = allocate(requestedW ? requestedW : p->width,requestedH ? requestedH : p->height);
        if (rc != KM_OK) return rc;
        project = std::move(p);
        views = std::move(next);
        resetPhysics();
        updateMask(false);
        // Submit one small draw with the actual scene pipeline. Flush alone is
        // asynchronous, so wait for completion without mapping any pixels.
        D3D11_QUERY_DESC eventDesc{D3D11_QUERY_EVENT,0};
        ComPtr<ID3D11Query> done;
        HRESULT hr = device->CreateQuery(&eventDesc,&done);
        if (FAILED(hr)) return fail(KM_ERR_D3D11_INIT_FAILED,"Create warmup event",hr);
        if (!swap) {
            rc = ensureStaging();
            if (rc != KM_OK) return rc;
        }
        draw(0,0,0,std::min(telemetry.width,320u),std::min(telemetry.height,180u));
        ctx->End(done.Get());
        ctx->Flush();
        const auto deadline = Clock::now()+std::chrono::seconds(2);
        while ((hr = ctx->GetData(done.Get(),nullptr,0,D3D11_ASYNC_GETDATA_DONOTFLUSH)) == S_FALSE) {
            if (Clock::now() >= deadline) return fail(KM_ERR_D3D11_INIT_FAILED,"GPU warmup timeout");
            Sleep(1);
        }
        return FAILED(hr) ? fail(KM_ERR_D3D11_INIT_FAILED,"GPU warmup",hr) : KM_OK;
    }

    KmResult ensureStaging() {
        if (!targets.staging) {
            D3D11_TEXTURE2D_DESC desc{};
            targets.color->GetDesc(&desc);
            desc.Usage = D3D11_USAGE_STAGING;
            desc.BindFlags = desc.MiscFlags = 0;
            desc.CPUAccessFlags = D3D11_CPU_ACCESS_READ;
            auto hr = device->CreateTexture2D(&desc,nullptr,&targets.staging);
            if (FAILED(hr)) return fail(KM_ERR_D3D11_INIT_FAILED,"Create staging texture",hr);
        }
        return KM_OK;
    }

    void draw(double time, float x, float y, UINT w, UINT h, const audit::Panel* panel = nullptr) {
        auto view = panel ? KM_DEBUG_NONE : debug;
        auto frame = constants(*project,telemetry,view,time,x,y,physics,live,panel);
        D3D11_VIEWPORT viewport{0,0,float(w),float(h),0,1};
        if (panel) {
            viewport = audit::Viewport(*project,panel->face);
            frame.viewport.x = 1/viewport.Width;
            frame.viewport.y = 1/viewport.Height;
            const float background[] = {.04f,.05f,.07f,1};
            ctx->ClearRenderTargetView(targets.view.Get(),background);
        }
        ctx->UpdateSubresource(params.Get(),0,nullptr,&frame,0,0);
        ctx->VSSetConstantBuffers(0,1,params.GetAddressOf());
        ctx->PSSetConstantBuffers(0,1,params.GetAddressOf());
        ctx->OMSetRenderTargets(1,targets.view.GetAddressOf(),nullptr);
        ctx->OMSetBlendState(nullptr,nullptr,UINT_MAX);
        ctx->RSSetViewports(1,&viewport);
        ctx->RSSetState(raster.Get());
        ctx->IASetPrimitiveTopology(D3D11_PRIMITIVE_TOPOLOGY_TRIANGLELIST);
        ctx->IASetIndexBuffer(indices.Get(),DXGI_FORMAT_R16_UINT,0);
        ctx->VSSetShader(sceneVS.Get(),nullptr,0);
        ctx->PSSetShader(scenePS.Get(),nullptr,0);
        ctx->PSSetSamplers(0,1,sampler.GetAddressOf());
        ID3D11ShaderResourceView* resources[std::tuple_size_v<Views>]{};
        for (size_t i=0; i<views.size(); ++i) resources[i] = views[i].Get();
        ctx->PSSetShaderResources(0,UINT(views.size()),resources);
        ctx->DrawIndexed(triangles*3,0,0);
        telemetry.mesh_triangle_count = triangles;
        telemetry.active_pin_count = UINT(project->puppetPins.size());
        telemetry.particle_count = (view == KM_DEBUG_NONE && frame.rays.w) ? project->atmosphere.particleCount : 0;
        if (telemetry.particle_count) {
            ctx->IASetPrimitiveTopology(D3D11_PRIMITIVE_TOPOLOGY_TRIANGLESTRIP);
            ctx->OMSetBlendState(additive.Get(),nullptr,UINT_MAX);
            ctx->VSSetShader(particleVS.Get(),nullptr,0);
            ctx->PSSetShader(particlePS.Get(),nullptr,0);
            ctx->DrawInstanced(4,telemetry.particle_count,0,0);
        }
        ctx->OMSetRenderTargets(0,nullptr,nullptr);
    }

    KmResult render(double time, float x, float y, uint8_t* dst, UINT stride,
                    bool present, KmFrameTelemetry& out, const audit::Panel* panel = nullptr) {
        error.clear();
        if (!project) return fail(KM_ERR_NO_PROJECT_LOADED,"No project loaded");
        UINT w = telemetry.width, h = telemetry.height;
        if (!std::isfinite(time) || !std::isfinite(x) || !std::isfinite(y) || !targets.view ||
            (present ? !swap : (!dst || stride < w*4)))
            return fail(KM_ERR_INVALID_ARG,"Invalid frame arguments or render target");
        auto start = Clock::now();
        if (!present) {
            auto rc = ensureStaging();
            if (rc != KM_OK) return rc;
        }
        draw(time,x,y,w,h,panel);
        if (present) {
            HRESULT hr = swap->Present(1,0);
            if (FAILED(hr)) return fail(KM_ERR_IO_FAILED,"Present",hr);
        } else {
            ctx->CopyResource(targets.staging.Get(),targets.color.Get());
            D3D11_MAPPED_SUBRESOURCE mapped{};
            HRESULT hr = ctx->Map(targets.staging.Get(),0,D3D11_MAP_READ,0,&mapped);
            if (FAILED(hr)) return fail(KM_ERR_IO_FAILED,"GPU readback",hr);
            auto src = static_cast<const uint8_t*>(mapped.pData);
            for (size_t row=0; row<h; ++row)
                memcpy(dst+row*stride,src+row*mapped.RowPitch,size_t(w)*4);
            ctx->Unmap(targets.staging.Get(),0);
        }
        telemetry.frame_ms = std::chrono::duration<float,std::milli>(Clock::now()-start).count();
        out = telemetry;
        return KM_OK;
    }
};

D3D11Renderer::D3D11Renderer() : state(std::make_unique<State>()) {}
D3D11Renderer::~D3D11Renderer() = default;

KmResult D3D11Renderer::Initialize(bool forceWarp, UINT width, UINT height, HWND window) {
    state = std::make_unique<State>();
    if (width>16384 || height>16384) return state->fail(KM_ERR_INVALID_ARG,"Invalid render size");
    state->requestedW = width;
    state->requestedH = height;
    auto rc = state->initDevice(forceWarp,window);
    return rc == KM_OK ? state->initPipeline() : rc;
}

KmResult D3D11Renderer::LoadProject(const SceneMotionProject& p) {
    return state->load(std::make_unique<SceneMotionProject>(p));
}
KmResult D3D11Renderer::LoadProject(SceneMotionProject&& p) {
    return state->load(std::make_unique<SceneMotionProject>(std::move(p)));
}
KmResult D3D11Renderer::Resize(UINT width, UINT height) {
    state->error.clear();
    auto rc = state->allocate(width,height);
    if (rc == KM_OK) {
        state->requestedW = width;
        state->requestedH = height;
    }
    return rc;
}

KmResult D3D11Renderer::PaintMask(const KmMaskStroke& stroke) {
    state->error.clear();
    if (!state->project) return state->fail(KM_ERR_NO_PROJECT_LOADED,"No project loaded");
    auto& m = state->project->mask;
    auto rc = PaintMaskStroke(m.rgba.data(),m.width,m.height,stroke);
    if (rc != KM_OK) return state->fail(rc,"Invalid mask stroke");
    state->updateMask(true);
    return KM_OK;
}
KmResult D3D11Renderer::ClearMaskChannel(KmMaskChannel channel) {
    state->error.clear();
    if (unsigned(channel)>3) return state->fail(KM_ERR_INVALID_ARG,"Invalid mask channel");
    if (!state->project) return state->fail(KM_ERR_NO_PROJECT_LOADED,"No project loaded");
    auto& m = state->project->mask.rgba;
    for (size_t i=unsigned(channel); i<m.size(); i+=4) m[i]=0;
    state->updateMask(true);
    return KM_OK;
}
KmResult D3D11Renderer::SetPins(const std::vector<KmPuppetPin>& pins) {
    state->error.clear();
    if (pins.size()>16) return state->fail(KM_ERR_INVALID_ARG,"Too many pins");
    if (!state->project) return state->fail(KM_ERR_NO_PROJECT_LOADED,"No project loaded");
    std::vector<ProjectPin> next;
    for (auto p : pins) {
        if (!ValidPin(p)) return state->fail(KM_ERR_INVALID_ARG,"Invalid puppet pin");
        p.cycles_per_loop = std::clamp(p.cycles_per_loop,1u,16777216u);
        next.push_back({p,{},{}});
    }
    state->project->puppetPins = std::move(next);
    return KM_OK;
}
void D3D11Renderer::SetDebugView(KmDebugView view) {
    if (unsigned(view)<=KM_DEBUG_DEPTH) state->debug = view;
}
const SceneMotionProject* D3D11Renderer::CurrentProject() const { return state->project.get(); }
const std::string& D3D11Renderer::LastError() const { return state->error; }

KmResult D3D11Renderer::RenderToRgba(double time, float x, float y, std::vector<uint8_t>& rgba,
                                     KmFrameTelemetry& tel) {
    if (!state->project) return state->fail(KM_ERR_NO_PROJECT_LOADED,"No project loaded");
    UINT stride = state->telemetry.width*4;
    rgba.resize(size_t(stride)*state->telemetry.height);
    return RenderToBuffer(time,x,y,rgba.data(),stride,tel);
}
KmResult D3D11Renderer::RenderToBuffer(double time, float x, float y, uint8_t* dst, UINT stride,
                                       KmFrameTelemetry& tel) {
    return state->render(time,x,y,dst,stride,false,tel);
}
KmResult D3D11Renderer::RenderAndPresent(double time, float x, float y, KmFrameTelemetry& tel) {
    return state->render(time,x,y,nullptr,0,true,tel);
}

KmResult D3D11Renderer::StepPhysics(double dt, float x, float y, KmPhysicsState& out) {
    if (!state->project) return state->fail(KM_ERR_NO_PROJECT_LOADED,"No project loaded");
    if (dt<0 || !std::isfinite(dt) || !std::isfinite(x) || !std::isfinite(y))
        return state->fail(KM_ERR_INVALID_ARG,"Invalid physics input");
    out = state->physics = state->solver.Step(dt,x,y,state->project->physics);
    state->live = true;
    return KM_OK;
}

void D3D11Renderer::ResetPhysics() { state->resetPhysics(); }

void D3D11Renderer::SetTestImpulse(double seconds) {
    auto stop = SampleStop(state->project->physics,seconds);
    state->physics.impulse_x = stop.impulse_x;
    state->physics.impulse_y = stop.impulse_y;
    state->physics.pendantX = stop.pendantX;
    state->physics.pendantY = stop.pendantY;
}

KmResult D3D11Renderer::ExportAuditSheet(const std::string& mode, const std::string& path,
                                          std::vector<std::string>& labels, KmFrameTelemetry& tel) {
    if (!state->project) return state->fail(KM_ERR_NO_PROJECT_LOADED,"No project loaded");
    if (state->swap || path.empty() || (mode!="all" && mode!="face" && mode!="gaze" && mode!="parallax"))
        return state->fail(KM_ERR_INVALID_ARG,"Expected offscreen audit mode all|face|gaze|parallax");
    if (IsExternalUrl(path)) return state->fail(KM_ERR_EXTERNAL_URL,"External output URL");
    // Keep the caller's render size, readback buffers and interactive state intact.
    struct Restore {
        State& s;
        Targets targets;
        KmFrameTelemetry telemetry;
        ~Restore() { s.targets = std::move(targets); s.telemetry = telemetry; }
    } restore{*state,std::move(state->targets),state->telemetry};
    auto rc = state->allocate(audit::width,audit::height);
    if (rc != KM_OK) return rc;
    audit::Sheet sheet;
    labels.clear();
    for (int i=0; i<12; ++i) {
        auto panel = audit::Sample(mode,i,state->project->physics);
        rc = state->render(0,panel.pointerX,panel.pointerY,sheet.panel.data(),audit::width*4,false,tel,&panel);
        if (rc != KM_OK) return rc;
        labels.push_back(panel.label);
        sheet.Place(i);
    }
    if (!sheet.Labels(labels)) return state->fail(KM_ERR_IO_FAILED,"Cannot draw audit labels");
    tel.width = 1600;
    tel.height = 900;
    return EncodePngRgba(path,tel.width,tel.height,sheet.pixels.data(),tel.width*4,state->error);
}
