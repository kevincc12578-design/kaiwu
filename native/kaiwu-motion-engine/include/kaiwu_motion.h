#pragma once
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#if defined(_WIN32)
  #if defined(KAIWU_MOTION_EXPORTS)
    #define KM_API __declspec(dllexport)
  #elif defined(KAIWU_MOTION_STATIC)
    #define KM_API
  #else
    #define KM_API __declspec(dllimport)
  #endif
#else
  #define KM_API
#endif

#define KM_ABI_VERSION 1u

typedef struct KmEngine KmEngine;

typedef enum KmResult {
  KM_OK = 0,
  KM_ERR_INVALID_ARG = 1,
  KM_ERR_FILE_NOT_FOUND = 2,
  KM_ERR_INVALID_JSON = 3,
  KM_ERR_INVALID_IMAGE = 4,
  KM_ERR_INVALID_DEPTH_MAP = 5,
  KM_ERR_EXTERNAL_URL = 6,
  KM_ERR_D3D11_INIT_FAILED = 7,
  KM_ERR_SHADER_COMPILE_FAILED = 8,
  KM_ERR_NO_PROJECT_LOADED = 9,
  KM_ERR_IO_FAILED = 10
} KmResult;

typedef enum KmMaskChannel {
  KM_MASK_WIND = 0,
  KM_MASK_RIPPLE = 1,
  KM_MASK_BREATH = 2,
  KM_MASK_GLOW = 3
} KmMaskChannel;

typedef enum KmDebugView {
  KM_DEBUG_NONE = 0,
  KM_DEBUG_MASK_WIND = 1,
  KM_DEBUG_MASK_RIPPLE = 2,
  KM_DEBUG_MASK_BREATH = 3,
  KM_DEBUG_MASK_GLOW = 4,
  KM_DEBUG_DEPTH = 5
} KmDebugView;

typedef struct KmCreateDesc {
  uint32_t abi_version;       // 必须为 KM_ABI_VERSION (1)
  uint32_t force_warp;        // 0=优先硬件 GPU (RX 6800 XT 等), 1=强制 WARP 软件回退测试
  uint32_t render_width;      // 0=采用工程默认 width
  uint32_t render_height;     // 0=采用工程默认 height
} KmCreateDesc;

typedef struct KmMaskStroke {
  KmMaskChannel channel;
  float x;                    // 0..1 归一化坐标
  float y;                    // 0..1 归一化坐标
  float radius_px;            // 笔刷像素半径 (1..512)
  float strength;             // 0..1 单次叠加权重
  float hardness;             // 0..1 边缘硬度
  uint32_t erase;             // 0=涂抹, 1=擦除
} KmMaskStroke;

typedef struct KmPuppetPin {
  uint32_t kind;              // 0=fixed, 1=sway
  float x;                    // 0..1
  float y;                    // 0..1
  float radius;               // 0.04..0.45
  float amp_x;                // -0.05..0.05
  float amp_y;                // -0.05..0.05
  float phase_rad;
  uint32_t cycles_per_loop;   // >= 1
} KmPuppetPin;

typedef struct KmPhysicsState {
  float pointer_x, pointer_y;
  float impulse_x, impulse_y;
  float vel_x, vel_y;
  float gaze_x, gaze_y;
} KmPhysicsState;

typedef struct KmFrameTelemetry {
  uint32_t width;
  uint32_t height;
  uint32_t mesh_triangle_count;
  uint32_t active_pin_count;
  uint32_t particle_count;
  uint32_t is_hardware_gpu;   // 1=真硬件 GPU, 0=WARP 降级（诚实上报！）
  float frame_ms;
  float mask_ratio_wind;
  float mask_ratio_ripple;
  float mask_ratio_breath;
  float mask_ratio_glow;
  char adapter_name[128];
} KmFrameTelemetry;

KM_API KmResult km_engine_create(const KmCreateDesc* desc, KmEngine** out_engine);
KM_API void     km_engine_destroy(KmEngine* engine);
KM_API const char* km_engine_get_last_error(const KmEngine* engine);

KM_API KmResult km_engine_load_project_file(KmEngine* engine, const char* project_json_path_utf8);
KM_API KmResult km_engine_load_project_json(KmEngine* engine, const char* json_utf8, const char* base_dir_utf8);
KM_API KmResult km_engine_resize(KmEngine* engine, uint32_t width, uint32_t height);
KM_API KmResult km_engine_set_debug_view(KmEngine* engine, KmDebugView view);

KM_API KmResult km_engine_paint_mask(KmEngine* engine, const KmMaskStroke* stroke);
KM_API KmResult km_engine_clear_mask_channel(KmEngine* engine, KmMaskChannel channel);
KM_API KmResult km_engine_set_pins(KmEngine* engine, const KmPuppetPin* pins, uint32_t count);

KM_API KmResult km_engine_render_rgba(
  KmEngine* engine,
  double time_sec,
  float pointer_x,
  float pointer_y,
  uint8_t* out_rgba_buffer,
  uint32_t out_stride_bytes,
  KmFrameTelemetry* out_telemetry);

KM_API KmResult km_engine_export_png(
  KmEngine* engine,
  double time_sec,
  float pointer_x,
  float pointer_y,
  const char* out_png_path_utf8,
  KmFrameTelemetry* out_telemetry);

// Opt-in state persists across renders until reset or a new project is loaded.
// After stepping, render with out_state.pointer_x/y for smoothed parallax.
KM_API KmResult km_engine_step_physics(KmEngine* engine, double dt_sec, float target_ptr_x,
                                      float target_ptr_y, KmPhysicsState* out_state);
KM_API KmResult km_engine_reset_physics(KmEngine* engine);
KM_API KmResult km_engine_export_audit_sheet(KmEngine* engine, const char* mode_utf8,
                                            const char* out_png_path_utf8);

KM_API KmResult km_generate_heuristic_depth_png(
  const char* src_image_path_utf8,
  const char* out_depth_png_path_utf8);

#ifdef __cplusplus
}
#endif
