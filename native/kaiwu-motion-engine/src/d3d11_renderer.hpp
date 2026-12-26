#pragma once
#ifndef NOMINMAX
#define NOMINMAX
#endif
#include <windows.h>
#include <memory>
#include "project_schema.hpp"

struct D3D11Renderer {
    D3D11Renderer();
    ~D3D11Renderer();
    D3D11Renderer(const D3D11Renderer&) = delete;
    D3D11Renderer& operator=(const D3D11Renderer&) = delete;

    KmResult Initialize(bool forceWarp, uint32_t width, uint32_t height, HWND optionalSwapChainHwnd = nullptr);
    KmResult LoadProject(const SceneMotionProject& project);
    KmResult LoadProject(SceneMotionProject&& project);
    KmResult Resize(uint32_t width, uint32_t height);
    KmResult PaintMask(const KmMaskStroke& stroke);
    KmResult ClearMaskChannel(KmMaskChannel channel);
    KmResult SetPins(const std::vector<KmPuppetPin>& pins);
    KmResult StepPhysics(double dt, float x, float y, KmPhysicsState& out);
    void ResetPhysics();
    void SetTestImpulse(double seconds);
    KmResult ExportAuditSheet(const std::string& mode, const std::string& path,
                              std::vector<std::string>& labels, KmFrameTelemetry& tel);
    void SetDebugView(KmDebugView view);
    KmResult RenderToRgba(double timeSec, float ptrX, float ptrY, std::vector<uint8_t>& outRgba, KmFrameTelemetry& outTel);
    KmResult RenderToBuffer(double timeSec, float ptrX, float ptrY, uint8_t* out, uint32_t stride, KmFrameTelemetry& outTel);
    KmResult RenderAndPresent(double timeSec, float ptrX, float ptrY, KmFrameTelemetry& outTel);
    const SceneMotionProject* CurrentProject() const;
    const std::string& LastError() const;

private:
    struct State;
    std::unique_ptr<State> state;
};
