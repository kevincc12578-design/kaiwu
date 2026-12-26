#if !defined(KAIWU_MOTION_STATIC) && !defined(KAIWU_MOTION_EXPORTS)
#define KAIWU_MOTION_EXPORTS
#endif
#include "d3d11_renderer.hpp"
#include <mutex>

struct KmEngine {
    D3D11Renderer renderer;
    std::mutex mutex;
    std::string error;
    std::vector<uint8_t> pixels;
};

namespace {
// Never propagate C++ exceptions across a foreign caller's stack.
template<typename Fn>
KmResult invoke(KmEngine* engine, Fn fn) noexcept {
    if (!engine) return KM_ERR_INVALID_ARG;
    try {
        std::lock_guard lock(engine->mutex);
        engine->error.clear();
        auto rc = fn(engine->renderer);
        if (rc != KM_OK && engine->error.empty()) {
            if (rc == KM_ERR_INVALID_ARG) engine->error = "Invalid argument";
            else engine->error = engine->renderer.LastError();
        }
        return rc;
    } catch (...) {
        return KM_ERR_IO_FAILED;
    }
}
} // namespace

extern "C" {
KmResult km_engine_create(const KmCreateDesc* desc, KmEngine** out) {
    if (!out) return KM_ERR_INVALID_ARG;
    *out = nullptr;
    if (!desc || desc->abi_version != KM_ABI_VERSION || desc->force_warp > 1) return KM_ERR_INVALID_ARG;
    try {
        auto engine = std::make_unique<KmEngine>();
        auto rc = engine->renderer.Initialize(desc->force_warp != 0,desc->render_width,desc->render_height);
        if (rc == KM_OK) *out = engine.release();
        return rc;
    } catch (...) {
        return KM_ERR_D3D11_INIT_FAILED;
    }
}

void km_engine_destroy(KmEngine* engine) { delete engine; }

const char* km_engine_get_last_error(const KmEngine* engine) {
    return engine ? engine->error.c_str() : "Null engine";
}

KmResult km_engine_load_project_file(KmEngine* engine, const char* path) {
    return invoke(engine,[&](D3D11Renderer& renderer) {
        if (!path || !*path) return KM_ERR_INVALID_ARG;
        SceneMotionProject project;
        auto rc = LoadProjectFile(path,project,engine->error);
        return rc == KM_OK ? renderer.LoadProject(std::move(project)) : rc;
    });
}

KmResult km_engine_load_project_json(KmEngine* engine, const char* json, const char* dir) {
    return invoke(engine,[&](D3D11Renderer& renderer) {
        if (!json || !dir) return KM_ERR_INVALID_ARG;
        SceneMotionProject project;
        auto rc = LoadProjectJson(json,dir,project,engine->error);
        return rc == KM_OK ? renderer.LoadProject(std::move(project)) : rc;
    });
}

KmResult km_engine_resize(KmEngine* engine, uint32_t w, uint32_t h) {
    return invoke(engine,[&](D3D11Renderer& renderer) { return renderer.Resize(w,h); });
}

KmResult km_engine_set_debug_view(KmEngine* engine, KmDebugView view) {
    return invoke(engine,[&](D3D11Renderer& renderer) {
        if (unsigned(view)>KM_DEBUG_DEPTH) return KM_ERR_INVALID_ARG;
        renderer.SetDebugView(view);
        return KM_OK;
    });
}

KmResult km_engine_paint_mask(KmEngine* engine, const KmMaskStroke* stroke) {
    return invoke(engine,[&](D3D11Renderer& renderer) {
        return stroke ? renderer.PaintMask(*stroke) : KM_ERR_INVALID_ARG;
    });
}

KmResult km_engine_clear_mask_channel(KmEngine* engine, KmMaskChannel channel) {
    return invoke(engine,[&](D3D11Renderer& renderer) { return renderer.ClearMaskChannel(channel); });
}

KmResult km_engine_set_pins(KmEngine* engine, const KmPuppetPin* pins, uint32_t count) {
    return invoke(engine,[&](D3D11Renderer& renderer) {
        if (!pins || count>16) return KM_ERR_INVALID_ARG;
        return renderer.SetPins(std::vector<KmPuppetPin>(pins,pins+count));
    });
}

KmResult km_engine_render_rgba(KmEngine* engine, double time, float x, float y,
                               uint8_t* buffer, uint32_t stride, KmFrameTelemetry* telemetry) {
    return invoke(engine,[&](D3D11Renderer& renderer) {
        if (!buffer || !telemetry || !stride) return KM_ERR_INVALID_ARG;
        return renderer.RenderToBuffer(time,x,y,buffer,stride,*telemetry);
    });
}

KmResult km_engine_export_png(KmEngine* engine, double time, float x, float y,
                              const char* path, KmFrameTelemetry* telemetry) {
    return invoke(engine,[&](D3D11Renderer& renderer) {
        if (!path || !*path || !telemetry) return KM_ERR_INVALID_ARG;
        if (IsExternalUrl(path)) { engine->error = "External output URL"; return KM_ERR_EXTERNAL_URL; }
        auto rc = renderer.RenderToRgba(time,x,y,engine->pixels,*telemetry);
        if (rc != KM_OK) return rc;
        return EncodePngRgba(path,telemetry->width,telemetry->height,engine->pixels.data(),
                             telemetry->width*4,engine->error);
    });
}

KmResult km_engine_step_physics(KmEngine* engine, double dt, float x, float y, KmPhysicsState* out) {
    return invoke(engine,[&](D3D11Renderer& renderer) {
        return out ? renderer.StepPhysics(dt,x,y,*out) : KM_ERR_INVALID_ARG;
    });
}

KmResult km_engine_reset_physics(KmEngine* engine) {
    return invoke(engine,[](D3D11Renderer& renderer) {
        renderer.ResetPhysics();
        return KM_OK;
    });
}

KmResult km_engine_export_audit_sheet(KmEngine* engine, const char* mode, const char* path) {
    return invoke(engine,[&](D3D11Renderer& renderer) {
        if (!path || !*path) return KM_ERR_INVALID_ARG;
        KmFrameTelemetry tel{};
        std::vector<std::string> labels;
        return renderer.ExportAuditSheet(mode ? mode : "all",path,labels,tel);
    });
}

KmResult km_generate_heuristic_depth_png(const char* source, const char* output) {
    if (!source || !*source || !output || !*output) return KM_ERR_INVALID_ARG;
    try {
        if (IsExternalUrl(source) || IsExternalUrl(output)) return KM_ERR_EXTERNAL_URL;
        RgbaImage image;
        std::string error;
        auto rc = DecodeImageRgba(source,image,error);
        if (rc != KM_OK) return rc;
        auto depth = GenerateHeuristicDepthRgba(image.rgba.data(),image.width,image.height);
        return EncodePngRgba(output,image.width,image.height,depth.data(),image.width*4,error);
    } catch (...) {
        return KM_ERR_IO_FAILED;
    }
}
} // extern "C"
