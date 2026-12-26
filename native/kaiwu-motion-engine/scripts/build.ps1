# VS 2022 x64 + Windows SDK. Pass an external -BinDir to keep the checkout clean.
# Suggested .gitignore rule: /native/kaiwu-motion-engine/bin/
[CmdletBinding()]
param([string]$BinDir)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
if (!$BinDir) { $BinDir = Join-Path $root 'bin' }
$bin = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($BinDir)
$vc = $env:VS_VCVARS64
if (!$vc) {
    $pf = [Environment]::GetFolderPath('ProgramFilesX86')
    $vc = Join-Path $pf 'Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvars64.bat'
    $vswhere = Join-Path $pf 'Microsoft Visual Studio\Installer\vswhere.exe'
    if (!(Test-Path -LiteralPath $vc) -and (Test-Path -LiteralPath $vswhere)) {
        $vs = & $vswhere -latest -products '*' -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
        if ($vs) { $vc = Join-Path $vs 'VC\Auxiliary\Build\vcvars64.bat' }
    }
}
if (!(Test-Path -LiteralPath $vc -PathType Leaf)) { throw 'Set VS_VCVARS64 to vcvars64.bat' }
$vc = (Resolve-Path -LiteralPath $vc).Path
$obj = Join-Path $env:TEMP ('kw37p4-obj\' + [guid]::NewGuid().ToString('N'))
[void][IO.Directory]::CreateDirectory($obj)
try {
    $header = [IO.File]::ReadAllText((Join-Path $root 'src\shaders_hlsl.hpp'))
    $sources = [regex]::Matches($header, '(?s)R"(?<delimiter>\w*)\((?<body>.*?)\)\k<delimiter>"')
    if (!$sources.Count) { throw 'No embedded HLSL raw literal in shaders_hlsl.hpp' }
    $shader = ($sources | ForEach-Object { $_.Groups['body'].Value }) -join [Environment]::NewLine
    [IO.File]::WriteAllText((Join-Path $obj 'motion.hlsl'), $shader, [Text.UTF8Encoding]::new($false))
    $head = [IO.File]::ReadAllText((Join-Path $root 'src\headrig_shaders_hlsl.hpp'))
    $headShader = [regex]::Match($head, '(?s)R"HLSL\((.*?)\)HLSL"')
    if (!$headShader.Success) { throw 'No embedded HeadRig HLSL' }
    [IO.File]::WriteAllText((Join-Path $obj 'head.hlsl'), $headShader.Groups[1].Value, [Text.UTF8Encoding]::new($false))

    # Isolate vcvars and intermediate files in this child process.
    $batch = @"
@echo off
setlocal DisableDelayedExpansion
call "%KM_VC%" >nul || exit /b 1
set "FXC=%WindowsSdkVerBinPath%x64\fxc.exe"
if not exist "%FXC%" set "FXC=%ProgramFiles(x86)%\Windows Kits\10\bin\10.0.26100.0\x64\fxc.exe"
if not exist "%FXC%" set "FXC=fxc.exe"
for %%E in (VS_SceneMain VS_Particle) do (
    "%FXC%" /nologo /T vs_5_0 /E %%E /Fo %%E.cso motion.hlsl || exit /b 1
)
for %%E in (PS_SceneMain PS_Particle) do (
    "%FXC%" /nologo /T ps_5_0 /E %%E /Fo %%E.cso motion.hlsl || exit /b 1
)
"%FXC%" /nologo /T vs_5_0 /E VS_Head /Fo VS_Head.cso head.hlsl || exit /b 1
for %%E in (PS_Head PS_Texture) do (
    "%FXC%" /nologo /T ps_5_0 /E %%E /Fo %%E.cso head.hlsl || exit /b 1
)
set "SRC=%KM_ROOT%\src"
set "FLAGS=/nologo /std:c++20 /utf-8 /EHsc /O2 /MD /W4 /MP /DNOMINMAX /DUNICODE /D_UNICODE /I"%KM_ROOT%\include" /I"%SRC%""
set "LIBS=d3d11.lib dxgi.lib d3dcompiler.lib windowscodecs.lib ole32.lib user32.lib gdi32.lib shell32.lib uuid.lib"
cl %FLAGS% /LD /DKAIWU_MOTION_EXPORTS "%SRC%\wic_image.cpp" "%SRC%\project_schema.cpp" "%SRC%\d3d11_renderer.cpp" "%SRC%\c_api.cpp" /Fe:kaiwu_motion.dll /link /IMPLIB:kaiwu_motion.lib %LIBS% || exit /b 1
cl %FLAGS% /c "%SRC%\cli_main.cpp" "%SRC%\win32_host.cpp" "%SRC%\win32_pet_host.cpp" "%SRC%\headrig_schema.cpp" "%SRC%\headrig_poses.cpp" "%SRC%\headrig_mesh.cpp" "%SRC%\headrig_renderer.cpp" "%KM_ROOT%\tests\engine_tests.cpp" || exit /b 1
set "HEAD=headrig_schema.obj headrig_poses.obj headrig_mesh.obj headrig_renderer.obj wic_image.obj"
link /nologo cli_main.obj win32_host.obj win32_pet_host.obj project_schema.obj d3d11_renderer.obj %HEAD% kaiwu_motion.lib /OUT:kaiwu_motion.exe %LIBS% crypt32.lib || exit /b 1
link /nologo engine_tests.obj win32_host.obj win32_pet_host.obj project_schema.obj d3d11_renderer.obj %HEAD% kaiwu_motion.lib /OUT:engine_tests.exe %LIBS% crypt32.lib || exit /b 1
exit /b 0
"@
    [IO.File]::WriteAllText((Join-Path $obj 'compile.cmd'), ($batch -replace '\r?\n',[Environment]::NewLine), [Text.Encoding]::ASCII)
    $info = [Diagnostics.ProcessStartInfo]::new($env:ComSpec, '/d /c compile.cmd')
    $info.WorkingDirectory = $obj
    $info.UseShellExecute = $false
    $info.EnvironmentVariables['KM_ROOT'] = $root
    $info.EnvironmentVariables['KM_VC'] = $vc
    $process = [Diagnostics.Process]::Start($info)
    $process.WaitForExit()
    if ($process.ExitCode -ne 0) { throw "fxc/MSVC build failed with exit code $($process.ExitCode)" }
    [void][IO.Directory]::CreateDirectory($bin)
    foreach ($file in 'kaiwu_motion.dll','kaiwu_motion.lib','kaiwu_motion.exe','engine_tests.exe') {
        Copy-Item -LiteralPath (Join-Path $obj $file) -Destination $bin -Force
    }
    Write-Host "Built all targets in $bin"
} finally {
    # Only files in this invocation's unique, flat scratch directory.
    Get-ChildItem -LiteralPath $obj -File | Remove-Item -Force
    [IO.Directory]::Delete($obj)
}
