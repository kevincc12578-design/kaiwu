# Kaiwu v3.7 Native C++20 Modular Build Script (VS 2022 BuildTools x64 MSVC + Windows SDK)
# Usage:
#   powershell -ExecutionPolicy Bypass -File cpp/scripts/build.ps1 -Target base
#   powershell -ExecutionPolicy Bypass -File cpp/scripts/build.ps1 -Target base -RunTests
#   powershell -ExecutionPolicy Bypass -File cpp/scripts/build.ps1 -Target all
[CmdletBinding()]
param(
    [ValidateSet('all', 'base', 'contracts', 'kernel', 'v37', 'server', 'cli', 'tests')]
    [string]$Target = 'all',
    [switch]$RunTests,
    [switch]$Clean,
    [switch]$DebugBuild,
    [string]$BinDir
)

$ErrorActionPreference = 'Stop'

$cppRoot  = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$repoRoot = (Resolve-Path -LiteralPath (Join-Path $cppRoot '..')).Path
$srcRoot  = Join-Path $cppRoot 'src'
$testRoot = Join-Path $cppRoot 'tests'
$buildRoot = Join-Path $cppRoot 'build'
$cfgName  = if ($DebugBuild) { 'debug' } else { 'release' }
$objRoot  = Join-Path $buildRoot ("obj\" + $cfgName)
$libRoot  = Join-Path $buildRoot ("lib\" + $cfgName)
if (-not $BinDir) {
    $BinDir = Join-Path $cppRoot 'bin'
}
$binRoot = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($BinDir)

# --- Verify self-contained offline assets under cpp/assets ---
function Assert-KaiwuAssets {
    $cppAssets = Join-Path $cppRoot 'assets'
    [void][IO.Directory]::CreateDirectory($cppAssets)
    foreach ($req in @('browser-probe.js', 'registry-catalog.json')) {
        $p = Join-Path $cppAssets $req
        if (-not (Test-Path -LiteralPath $p -PathType Leaf)) {
            Write-Warning "Missing offline asset: $p (run asset export script to regenerate)"
        }
    }
}

# --- Auto-discover VS 2022 vcvars64.bat ---
function Find-VcVars64 {
    if ($env:VS_VCVARS64 -and (Test-Path -LiteralPath $env:VS_VCVARS64 -PathType Leaf)) {
        return (Resolve-Path -LiteralPath $env:VS_VCVARS64).Path
    }
    $pf = [Environment]::GetFolderPath('ProgramFilesX86')
    $candidates = @(
        (Join-Path $pf 'Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvars64.bat'),
        (Join-Path $pf 'Microsoft Visual Studio\2022\Community\VC\Auxiliary\Build\vcvars64.bat'),
        (Join-Path $pf 'Microsoft Visual Studio\2022\Professional\VC\Auxiliary\Build\vcvars64.bat'),
        (Join-Path $pf 'Microsoft Visual Studio\2022\Enterprise\VC\Auxiliary\Build\vcvars64.bat')
    )
    foreach ($c in $candidates) {
        if (Test-Path -LiteralPath $c -PathType Leaf) {
            return (Resolve-Path -LiteralPath $c).Path
        }
    }
    $vswhere = Join-Path $pf 'Microsoft Visual Studio\Installer\vswhere.exe'
    if (Test-Path -LiteralPath $vswhere -PathType Leaf) {
        $vs = & $vswhere -latest -products '*' -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
        if ($vs) {
            $p = Join-Path $vs 'VC\Auxiliary\Build\vcvars64.bat'
            if (Test-Path -LiteralPath $p -PathType Leaf) {
                return (Resolve-Path -LiteralPath $p).Path
            }
        }
    }
    throw 'Could not locate VS 2022 vcvars64.bat. Set $env:VS_VCVARS64.'
}

$vcVars = Find-VcVars64
Assert-KaiwuAssets

[void][IO.Directory]::CreateDirectory($objRoot)
[void][IO.Directory]::CreateDirectory($libRoot)
[void][IO.Directory]::CreateDirectory($binRoot)

if ($Clean) {
    if ($Target -eq 'all') {
        if (Test-Path -LiteralPath $objRoot) { Remove-Item -LiteralPath $objRoot -Recurse -Force }
        if (Test-Path -LiteralPath $libRoot) { Remove-Item -LiteralPath $libRoot -Recurse -Force }
        [void][IO.Directory]::CreateDirectory($objRoot)
        [void][IO.Directory]::CreateDirectory($libRoot)
    } else {
        $d = Join-Path $objRoot $Target
        if (Test-Path -LiteralPath $d) { Remove-Item -LiteralPath $d -Recurse -Force }
        $l = Join-Path $libRoot ("kaiwu_" + $Target + ".lib")
        if (Test-Path -LiteralPath $l) { Remove-Item -LiteralPath $l -Force }
        if ($Target -eq 'cli') {
            Get-ChildItem -LiteralPath $objRoot -Directory -Filter 'exe_kaiwu*' -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force
            $tcli = Join-Path $objRoot 'exe_test_cli'
            if (Test-Path -LiteralPath $tcli) { Remove-Item -LiteralPath $tcli -Recurse -Force }
        } else {
            Get-ChildItem -LiteralPath $objRoot -Directory -Filter ("exe_test_" + $Target + "*") -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force
        }
    }
}

$winLibs = 'ws2_32.lib bcrypt.lib crypt32.lib advapi32.lib shell32.lib ole32.lib windowscodecs.lib user32.lib gdi32.lib uuid.lib shlwapi.lib'
$baseFlags = if ($DebugBuild) {
    '/nologo /std:c++20 /Zc:__cplusplus /permissive- /utf-8 /EHsc /Od /Zi /MDd /W4 /MP /DNOMINMAX /DWIN32_LEAN_AND_MEAN /DUNICODE /D_UNICODE /D_CRT_SECURE_NO_WARNINGS'
} else {
    '/nologo /std:c++20 /Zc:__cplusplus /permissive- /utf-8 /EHsc /O2 /MD /W4 /MP /DNOMINMAX /DWIN32_LEAN_AND_MEAN /DUNICODE /D_UNICODE /D_CRT_SECURE_NO_WARNINGS'
}

# Execute a batch script inside an isolated vcvars64 environment (pure ASCII batch + UTF-16LE response files for Unicode repo paths).
function Invoke-MsvcBatch {
    param(
        [string]$Label,
        [string]$BatchBody,
        [hashtable]$ExtraEnv = @{},
        [string]$ScratchDir = $null
    )
    $ownScratch = [string]::IsNullOrEmpty($ScratchDir)
    if ($ownScratch) {
        $ScratchDir = Join-Path $env:TEMP ('kaiwu-cpp-build\' + [guid]::NewGuid().ToString('N'))
        [void][IO.Directory]::CreateDirectory($ScratchDir)
    }
    try {
        $cmdFile = Join-Path $ScratchDir 'run.cmd'
        $asciiBatch = "@echo off`r`nsetlocal DisableDelayedExpansion`r`ncall `"%KW_VC%`" >nul || exit /b 1`r`n" + ($BatchBody -replace '\r?\n', "`r`n") + "`r`n"
        [IO.File]::WriteAllText($cmdFile, $asciiBatch, [Text.Encoding]::ASCII)

        $psi = [Diagnostics.ProcessStartInfo]::new($env:ComSpec, "/d /c `"$cmdFile`"")
        $psi.WorkingDirectory = $ScratchDir
        $psi.UseShellExecute = $false
        $psi.EnvironmentVariables['KW_VC'] = $vcVars
        $psi.EnvironmentVariables['KW_SRC'] = $srcRoot
        $psi.EnvironmentVariables['KW_CPP'] = $cppRoot
        foreach ($kv in $ExtraEnv.GetEnumerator()) {
            $psi.EnvironmentVariables[$kv.Key] = [string]$kv.Value
        }
        $proc = [Diagnostics.Process]::Start($psi)
        $proc.WaitForExit()
        if ($proc.ExitCode -ne 0) {
            throw "MSVC step [$Label] failed with exit code $($proc.ExitCode)"
        }
    } finally {
        if ($ownScratch -and (Test-Path -LiteralPath $ScratchDir)) {
            Remove-Item -LiteralPath $ScratchDir -Recurse -Force -ErrorAction SilentlyContinue
        }
    }
}

# Cross-process mutex so concurrent swarm agents building shared libs never stomp on each other.
function Invoke-WithBuildLock {
    param([string]$LockKey, [scriptblock]$Action)
    $mutexName = 'Local\KaiwuCppBuild_' + ($LockKey -replace '[^A-Za-z0-9_]', '_')
    $mutex = [System.Threading.Mutex]::new($false, $mutexName)
    $acquired = $false
    try {
        try {
            $acquired = $mutex.WaitOne([TimeSpan]::FromMinutes(10))
        } catch [System.Threading.AbandonedMutexException] {
            $acquired = $true
        }
        if (-not $acquired) { throw "Timed out waiting for build lock $LockKey" }
        & $Action
    } finally {
        if ($acquired) { $mutex.ReleaseMutex() }
        $mutex.Dispose()
    }
}

function Get-ModuleSources {
    param(
        [string[]]$SubDirs,
        [string[]]$ExcludeNames = @(),
        [string[]]$ExcludeSubDirs = @()
    )
    $excludedPrefixes = [System.Collections.Generic.List[string]]::new()
    foreach ($ex in $ExcludeSubDirs) {
        $p = (Join-Path $srcRoot $ex).TrimEnd('\', '/') + '\'
        $excludedPrefixes.Add($p)
    }
    $files = [System.Collections.Generic.List[string]]::new()
    foreach ($sub in $SubDirs) {
        $dir = Join-Path $srcRoot $sub
        if (Test-Path -LiteralPath $dir -PathType Container) {
            Get-ChildItem -LiteralPath $dir -Recurse -File -Filter '*.cpp' | Sort-Object FullName | ForEach-Object {
                $full = $_.FullName
                $skip = ($ExcludeNames -contains $_.Name)
                if (-not $skip) {
                    foreach ($pref in $excludedPrefixes) {
                        if ($full.StartsWith($pref, [StringComparison]::OrdinalIgnoreCase)) {
                            $skip = $true
                            break
                        }
                    }
                }
                if (-not $skip) {
                    $files.Add($full)
                }
            }
        }
    }
    return ,$files.ToArray()
}

function Get-LatestHeaderWriteUtc {
    param([string[]]$HeaderSubDirs)
    $latest = [DateTime]::MinValue
    foreach ($sub in $HeaderSubDirs) {
        $dir = Join-Path $srcRoot $sub
        if (Test-Path -LiteralPath $dir -PathType Container) {
            Get-ChildItem -LiteralPath $dir -Recurse -File | Where-Object { $_.Extension -in '.hpp', '.h' } | ForEach-Object {
                if ($_.LastWriteTimeUtc -gt $latest) { $latest = $_.LastWriteTimeUtc }
            }
        }
    }
    return $latest
}

function Get-ObjPathForSource {
    param([string]$TargetObjDir, [string]$SourcePath)
    $rel = $SourcePath
    if ($rel.StartsWith($cppRoot, [StringComparison]::OrdinalIgnoreCase)) {
        $rel = $rel.Substring($cppRoot.Length).TrimStart('\', '/')
    }
    $flat = ($rel -replace '[\\/: ]', '_') -replace '\.cpp$', '.obj'
    return (Join-Path $TargetObjDir $flat)
}

function Build-StaticLib {
    param(
        [string]$Name,
        [string[]]$SubDirs,
        [string[]]$HeaderDeps,
        [string[]]$ExcludeNames = @(),
        [string[]]$ExcludeSubDirs = @(),
        [switch]$OptionalIfEmpty
    )
    $libPath = Join-Path $libRoot ("kaiwu_" + $Name + ".lib")
    $tObjDir = Join-Path $objRoot $Name

    Invoke-WithBuildLock -LockKey ("lib_" + $cfgName + "_" + $Name) -Action {
        $sources = Get-ModuleSources -SubDirs $SubDirs -ExcludeNames $ExcludeNames -ExcludeSubDirs $ExcludeSubDirs
        if ($sources.Count -eq 0) {
            if ($OptionalIfEmpty) {
                Write-Host "[skip] $Name (no .cpp files yet)"
                return
            }
            throw "No .cpp files found for target '$Name' in: $($SubDirs -join ', ')"
        }
        [void][IO.Directory]::CreateDirectory($tObjDir)

        $latestHdr = Get-LatestHeaderWriteUtc -HeaderSubDirs $HeaderDeps
        $toCompile = [System.Collections.Generic.List[object]]::new()
        $allObjs   = [System.Collections.Generic.List[string]]::new()
        $libExists = Test-Path -LiteralPath $libPath -PathType Leaf
        $libTime   = if ($libExists) { (Get-Item -LiteralPath $libPath).LastWriteTimeUtc } else { [DateTime]::MinValue }
        $needRelib = -not $libExists

        foreach ($src in $sources) {
            $obj = Get-ObjPathForSource -TargetObjDir $tObjDir -SourcePath $src
            $allObjs.Add($obj)
            $srcTime = (Get-Item -LiteralPath $src).LastWriteTimeUtc
            $objExists = Test-Path -LiteralPath $obj -PathType Leaf
            $objTime = if ($objExists) { (Get-Item -LiteralPath $obj).LastWriteTimeUtc } else { [DateTime]::MinValue }
            if (-not $objExists -or $srcTime -gt $objTime -or $latestHdr -gt $objTime) {
                $toCompile.Add(@{ Src = $src; Obj = $obj })
                $needRelib = $true
            } elseif ($objTime -gt $libTime) {
                $needRelib = $true
            }
        }

        if (-not $needRelib) {
            Write-Host "[up-to-date] kaiwu_$Name.lib"
            return
        }

        $scratch = Join-Path $env:TEMP ('kaiwu-cpp-build\' + [guid]::NewGuid().ToString('N'))
        [void][IO.Directory]::CreateDirectory($scratch)
        try {
            $lines = [System.Collections.Generic.List[string]]::new()
            $stagedMoves = [System.Collections.Generic.List[object]]::new()
            $stageDir = $null

            if ($toCompile.Count -gt 0) {
                Write-Host "[compile] $Name ($($toCompile.Count)/$($sources.Count) translation units)"
                # Partition into batches with unique basenames so /MP parallel compile always works even across subdirs with same filename.
                $batches = [System.Collections.Generic.List[object]]::new()
                foreach ($item in $toCompile) {
                    $bn = [IO.Path]::GetFileName($item.Src)
                    $placed = $false
                    foreach ($b in $batches) {
                        if ($b.Names.Add($bn)) {
                            $b.Items.Add($item)
                            $placed = $true
                            break
                        }
                    }
                    if (-not $placed) {
                        $nb = @{
                            Names = [System.Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
                            Items = [System.Collections.Generic.List[object]]::new()
                        }
                        [void]$nb.Names.Add($bn)
                        $nb.Items.Add($item)
                        $batches.Add($nb)
                    }
                }
                $bIdx = 0
                foreach ($b in $batches) {
                    $stageDir = Join-Path $scratch ("stage_obj_$bIdx")
                    [void][IO.Directory]::CreateDirectory($stageDir)
                    $rspName = "compile_$bIdx.rsp"
                    $rspCompile = Join-Path $scratch $rspName
                    $rspLines = [System.Collections.Generic.List[string]]::new()
                    $rspLines.Add("$baseFlags /I`"$srcRoot`" /c")
                    foreach ($item in $b.Items) {
                        $rspLines.Add("`"$($item.Src)`"")
                        $stagedObj = Join-Path $stageDir ([IO.Path]::GetFileNameWithoutExtension($item.Src) + '.obj')
                        $stagedMoves.Add(@{ From = $stagedObj; To = $item.Obj })
                    }
                    $rspLines.Add("/Fo`"$stageDir\\`"")
                    if ($DebugBuild) { $rspLines.Add("/Fd`"$tObjDir\kaiwu_$Name.pdb`"") }
                    [IO.File]::WriteAllText($rspCompile, ($rspLines -join "`r`n"), [Text.Encoding]::Unicode)
                    $lines.Add("cl @$rspName || exit /b 1")
                    $bIdx++
                }
            }

            if ($lines.Count -gt 0) {
                Invoke-MsvcBatch -Label "compile:$Name" -BatchBody ($lines -join "`r`n") -ScratchDir $scratch
                foreach ($mv in $stagedMoves) {
                    Move-Item -LiteralPath $mv.From -Destination $mv.To -Force
                }
            }

            $rspLib = Join-Path $scratch 'lib.rsp'
            $libLines = [System.Collections.Generic.List[string]]::new()
            $libLines.Add('/nologo')
            $libLines.Add("/OUT:`"$libPath`"")
            foreach ($obj in $allObjs) {
                $libLines.Add("`"$obj`"")
            }
            [IO.File]::WriteAllText($rspLib, ($libLines -join "`r`n"), [Text.Encoding]::Unicode)
            Invoke-MsvcBatch -Label "lib:$Name" -BatchBody "lib @lib.rsp || exit /b 1" -ScratchDir $scratch
            Write-Host "[lib] $libPath"
        } finally {
            if (Test-Path -LiteralPath $scratch) {
                Remove-Item -LiteralPath $scratch -Recurse -Force -ErrorAction SilentlyContinue
            }
        }
    }
    return $libPath
}

function Build-Executable {
    param(
        [string]$ExeName,
        [string[]]$SourcePaths,
        [string[]]$LibNames,
        [string[]]$HeaderDeps
    )
    $exePath = Join-Path $binRoot $ExeName
    $exeKey  = [IO.Path]::GetFileNameWithoutExtension($ExeName)
    $tObjDir = Join-Path $objRoot ('exe_' + $exeKey)

    Invoke-WithBuildLock -LockKey ("exe_" + $cfgName + "_" + $exeKey) -Action {
        [void][IO.Directory]::CreateDirectory($tObjDir)
        $latestHdr = Get-LatestHeaderWriteUtc -HeaderSubDirs $HeaderDeps
        $exeExists = Test-Path -LiteralPath $exePath -PathType Leaf
        $exeTime   = if ($exeExists) { (Get-Item -LiteralPath $exePath).LastWriteTimeUtc } else { [DateTime]::MinValue }
        $needLink  = -not $exeExists

        $allObjs = [System.Collections.Generic.List[string]]::new()
        $toCompile = [System.Collections.Generic.List[object]]::new()
        foreach ($src in $SourcePaths) {
            if (-not (Test-Path -LiteralPath $src -PathType Leaf)) {
                throw "Source file not found: $src"
            }
            $obj = Get-ObjPathForSource -TargetObjDir $tObjDir -SourcePath $src
            $allObjs.Add($obj)
            $srcTime = (Get-Item -LiteralPath $src).LastWriteTimeUtc
            $objExists = Test-Path -LiteralPath $obj -PathType Leaf
            $objTime = if ($objExists) { (Get-Item -LiteralPath $obj).LastWriteTimeUtc } else { [DateTime]::MinValue }
            if (-not $objExists -or $srcTime -gt $objTime -or $latestHdr -gt $objTime) {
                $toCompile.Add(@{ Src = $src; Obj = $obj })
                $needLink = $true
            } elseif ($objTime -gt $exeTime) {
                $needLink = $true
            }
        }

        $libPaths = [System.Collections.Generic.List[string]]::new()
        foreach ($ln in $LibNames) {
            $lp = Join-Path $libRoot ("kaiwu_" + $ln + ".lib")
            if (-not (Test-Path -LiteralPath $lp -PathType Leaf)) {
                throw "Required library not built: $lp"
            }
            $libPaths.Add($lp)
            if ((Get-Item -LiteralPath $lp).LastWriteTimeUtc -gt $exeTime) {
                $needLink = $true
            }
        }

        if (-not $needLink) {
            Write-Host "[up-to-date] $ExeName"
            return
        }

        $scratch = Join-Path $env:TEMP ('kaiwu-cpp-build\' + [guid]::NewGuid().ToString('N'))
        [void][IO.Directory]::CreateDirectory($scratch)
        try {
            $lines = [System.Collections.Generic.List[string]]::new()
            $idx = 0
            foreach ($item in $toCompile) {
                Write-Host "[compile] $([IO.Path]::GetFileName($item.Src)) -> $ExeName"
                $rspName = "e_$idx.rsp"
                $rspPath = Join-Path $scratch $rspName
                $rspLines = [System.Collections.Generic.List[string]]::new()
                $rspLines.Add("$baseFlags /I`"$srcRoot`" /c")
                if ($DebugBuild) { $rspLines.Add("/Fd`"$tObjDir\$exeKey.pdb`"") }
                $rspLines.Add("/Fo`"$($item.Obj)`"")
                $rspLines.Add("`"$($item.Src)`"")
                [IO.File]::WriteAllText($rspPath, ($rspLines -join "`r`n"), [Text.Encoding]::Unicode)
                $lines.Add("cl @$rspName || exit /b 1")
                $idx++
            }

            $rspLink = Join-Path $scratch 'link.rsp'
            $linkLines = [System.Collections.Generic.List[string]]::new()
            $linkLines.Add('/nologo')
            if ($DebugBuild) { $linkLines.Add('/DEBUG') }
            $linkLines.Add("/OUT:`"$exePath`"")
            foreach ($obj in $allObjs) { $linkLines.Add("`"$obj`"") }
            foreach ($lp in $libPaths) { $linkLines.Add("`"$lp`"") }
            $linkLines.Add($winLibs)
            [IO.File]::WriteAllText($rspLink, ($linkLines -join "`r`n"), [Text.Encoding]::Unicode)
            $lines.Add("link @link.rsp || exit /b 1")

            Invoke-MsvcBatch -Label "exe:$ExeName" -BatchBody ($lines -join "`r`n") -ScratchDir $scratch
            Write-Host "[exe] $exePath"
        } finally {
            if (Test-Path -LiteralPath $scratch) {
                Remove-Item -LiteralPath $scratch -Recurse -Force -ErrorAction SilentlyContinue
            }
        }
    }
    return $exePath
}

function Invoke-TestBinary {
    param([string]$ExePath)
    Write-Host "[run] $ExePath"
    & $ExePath
    if ($LASTEXITCODE -ne 0) {
        throw "Test failed ($ExePath) with exit code $LASTEXITCODE"
    }
}

# --- Target dependency graph ---
$builtTests = [System.Collections.Generic.List[string]]::new()

function Ensure-Base {
    [void](Build-StaticLib -Name 'base' -SubDirs @('base') -HeaderDeps @('base'))
}

function Ensure-Contracts {
    Ensure-Base
    [void](Build-StaticLib -Name 'contracts' -SubDirs @('contracts', 'fonts', 'preview') -HeaderDeps @('base', 'contracts', 'fonts', 'preview'))
}

function Ensure-Kernel {
    Ensure-Contracts
    [void](Build-StaticLib -Name 'kernel' -SubDirs @('kernel', 'compiler') -HeaderDeps @('base', 'contracts', 'fonts', 'preview', 'kernel', 'compiler'))
}

function Ensure-V37 {
    Ensure-Contracts
    [void](Build-StaticLib -Name 'v37' -SubDirs @('knowledge', 'media', 'motion', 'project') -HeaderDeps @('base', 'contracts', 'fonts', 'preview', 'knowledge', 'media', 'motion', 'project'))
}

function Ensure-Server {
    Ensure-Kernel
    Ensure-V37
    [void](Build-StaticLib -Name 'server' -SubDirs @('verifier', 'server') -HeaderDeps @('base', 'contracts', 'fonts', 'preview', 'kernel', 'compiler', 'knowledge', 'media', 'motion', 'project', 'verifier', 'server'))
}

function Ensure-Cli {
    Ensure-Server
    $allCliHeaders = @('base', 'contracts', 'fonts', 'preview', 'kernel', 'compiler', 'knowledge', 'media', 'motion', 'project', 'verifier', 'server', 'cli')
    $cliLibSources = Get-ModuleSources -SubDirs @('cli') -ExcludeNames @('main.cpp') -ExcludeSubDirs @('cli\bins')
    $cliLibList = @('server', 'kernel', 'v37', 'contracts', 'base')
    if ($cliLibSources.Count -gt 0) {
        [void](Build-StaticLib -Name 'cli' -SubDirs @('cli') -ExcludeNames @('main.cpp') -ExcludeSubDirs @('cli\bins') -HeaderDeps $allCliHeaders)
        $cliLibList = @('cli') + $cliLibList
    }
    $mainCpp = Join-Path $srcRoot 'cli\main.cpp'
    [void](Build-Executable -ExeName 'kaiwu.exe' -SourcePaths @($mainCpp) -LibNames $cliLibList -HeaderDeps $allCliHeaders)

    # Automatically discover and build all auxiliary CLI binaries under cpp/src/cli/bins/*.cpp -> cpp/bin/<stem>.exe
    $auxBinsDir = Join-Path $srcRoot 'cli\bins'
    if (Test-Path -LiteralPath $auxBinsDir -PathType Container) {
        Get-ChildItem -LiteralPath $auxBinsDir -File -Filter '*.cpp' | Sort-Object Name | ForEach-Object {
            $exeName = [IO.Path]::GetFileNameWithoutExtension($_.Name) + '.exe'
            [void](Build-Executable -ExeName $exeName -SourcePaths @($_.FullName) -LibNames $cliLibList -HeaderDeps $allCliHeaders)
        }
    }
}

function Try-BuildTest {
    param([string]$TestFile, [string]$ExeName, [string[]]$Libs, [string[]]$Hdrs, [switch]$Required)
    $p = Join-Path $testRoot $TestFile
    if (-not (Test-Path -LiteralPath $p -PathType Leaf)) {
        if ($Required) { throw "Expected test file not found: $p" }
        return
    }
    $exe = Build-Executable -ExeName $ExeName -SourcePaths @($p) -LibNames $Libs -HeaderDeps $Hdrs
    $builtTests.Add($exe)
}

switch ($Target) {
    'base' {
        Ensure-Base
        Try-BuildTest -TestFile 'test_base.cpp' -ExeName 'test_base.exe' -Libs @('base') -Hdrs @('base')
    }
    'contracts' {
        Ensure-Contracts
        Try-BuildTest -TestFile 'test_contracts.cpp' -ExeName 'test_contracts.exe' -Libs @('contracts', 'base') -Hdrs @('base', 'contracts', 'fonts', 'preview')
    }
    'kernel' {
        Ensure-Kernel
        Try-BuildTest -TestFile 'test_kernel_compiler.cpp' -ExeName 'test_kernel_compiler.exe' -Libs @('kernel', 'contracts', 'base') -Hdrs @('base', 'contracts', 'fonts', 'preview', 'kernel', 'compiler')
    }
    'v37' {
        Ensure-V37
        Try-BuildTest -TestFile 'test_v37_domain.cpp' -ExeName 'test_v37_domain.exe' -Libs @('v37', 'contracts', 'base') -Hdrs @('base', 'contracts', 'fonts', 'preview', 'knowledge', 'media', 'motion', 'project')
    }
    'server' {
        Ensure-Server
        Try-BuildTest -TestFile 'test_verifier_server.cpp' -ExeName 'test_verifier_server.exe' -Libs @('server', 'kernel', 'v37', 'contracts', 'base') -Hdrs @('base', 'contracts', 'fonts', 'preview', 'kernel', 'compiler', 'knowledge', 'media', 'motion', 'project', 'verifier', 'server')
    }
    'cli' {
        Ensure-Cli
        $cliLibs = if (Test-Path -LiteralPath (Join-Path $libRoot 'kaiwu_cli.lib')) {
            @('cli', 'server', 'kernel', 'v37', 'contracts', 'base')
        } else {
            @('server', 'kernel', 'v37', 'contracts', 'base')
        }
        Try-BuildTest -TestFile 'test_cli.cpp' -ExeName 'test_cli.exe' -Libs $cliLibs -Hdrs @('base', 'contracts', 'fonts', 'preview', 'kernel', 'compiler', 'knowledge', 'media', 'motion', 'project', 'verifier', 'server', 'cli')
    }
    'tests' {
        Ensure-Base
        Try-BuildTest -TestFile 'test_base.cpp' -ExeName 'test_base.exe' -Libs @('base') -Hdrs @('base')
        if ((Get-ModuleSources -SubDirs @('contracts', 'fonts', 'preview')).Count -gt 0) {
            Ensure-Contracts
            Try-BuildTest -TestFile 'test_contracts.cpp' -ExeName 'test_contracts.exe' -Libs @('contracts', 'base') -Hdrs @('base', 'contracts', 'fonts', 'preview')
        }
        if ((Get-ModuleSources -SubDirs @('kernel', 'compiler')).Count -gt 0) {
            Ensure-Kernel
            Try-BuildTest -TestFile 'test_kernel_compiler.cpp' -ExeName 'test_kernel_compiler.exe' -Libs @('kernel', 'contracts', 'base') -Hdrs @('base', 'contracts', 'fonts', 'preview', 'kernel', 'compiler')
        }
        if ((Get-ModuleSources -SubDirs @('knowledge', 'media', 'motion', 'project')).Count -gt 0) {
            Ensure-V37
            Try-BuildTest -TestFile 'test_v37_domain.cpp' -ExeName 'test_v37_domain.exe' -Libs @('v37', 'contracts', 'base') -Hdrs @('base', 'contracts', 'fonts', 'preview', 'knowledge', 'media', 'motion', 'project')
        }
        if ((Get-ModuleSources -SubDirs @('verifier', 'server')).Count -gt 0) {
            Ensure-Server
            Try-BuildTest -TestFile 'test_verifier_server.cpp' -ExeName 'test_verifier_server.exe' -Libs @('server', 'kernel', 'v37', 'contracts', 'base') -Hdrs @('base', 'contracts', 'fonts', 'preview', 'kernel', 'compiler', 'knowledge', 'media', 'motion', 'project', 'verifier', 'server')
        }
        if (Test-Path -LiteralPath (Join-Path $srcRoot 'cli\main.cpp')) {
            Ensure-Cli
            $cliLibs = if (Test-Path -LiteralPath (Join-Path $libRoot 'kaiwu_cli.lib')) {
                @('cli', 'server', 'kernel', 'v37', 'contracts', 'base')
            } else {
                @('server', 'kernel', 'v37', 'contracts', 'base')
            }
            Try-BuildTest -TestFile 'test_cli.cpp' -ExeName 'test_cli.exe' -Libs $cliLibs -Hdrs @('base', 'contracts', 'fonts', 'preview', 'kernel', 'compiler', 'knowledge', 'media', 'motion', 'project', 'verifier', 'server', 'cli')
        }
    }
    'all' {
        Ensure-Cli
        Try-BuildTest -TestFile 'test_base.cpp' -ExeName 'test_base.exe' -Libs @('base') -Hdrs @('base')
        Try-BuildTest -TestFile 'test_contracts.cpp' -ExeName 'test_contracts.exe' -Libs @('contracts', 'base') -Hdrs @('base', 'contracts', 'fonts', 'preview')
        Try-BuildTest -TestFile 'test_kernel_compiler.cpp' -ExeName 'test_kernel_compiler.exe' -Libs @('kernel', 'contracts', 'base') -Hdrs @('base', 'contracts', 'fonts', 'preview', 'kernel', 'compiler')
        Try-BuildTest -TestFile 'test_v37_domain.cpp' -ExeName 'test_v37_domain.exe' -Libs @('v37', 'contracts', 'base') -Hdrs @('base', 'contracts', 'fonts', 'preview', 'knowledge', 'media', 'motion', 'project')
        Try-BuildTest -TestFile 'test_verifier_server.cpp' -ExeName 'test_verifier_server.exe' -Libs @('server', 'kernel', 'v37', 'contracts', 'base') -Hdrs @('base', 'contracts', 'fonts', 'preview', 'kernel', 'compiler', 'knowledge', 'media', 'motion', 'project', 'verifier', 'server')
        $cliLibs = if (Test-Path -LiteralPath (Join-Path $libRoot 'kaiwu_cli.lib')) {
            @('cli', 'server', 'kernel', 'v37', 'contracts', 'base')
        } else {
            @('server', 'kernel', 'v37', 'contracts', 'base')
        }
        Try-BuildTest -TestFile 'test_cli.cpp' -ExeName 'test_cli.exe' -Libs $cliLibs -Hdrs @('base', 'contracts', 'fonts', 'preview', 'kernel', 'compiler', 'knowledge', 'media', 'motion', 'project', 'verifier', 'server', 'cli')
    }
}

# The CLI's full MCP surface invokes the separate D3D11 host. A fresh clone
# must build it before the mandatory pet-dry-run, without bundling binaries.
if ($Target -in @('all', 'cli', 'tests')) {
    $motion = Join-Path $repoRoot 'native\kaiwu-motion-engine'
    Invoke-WithBuildLock -LockKey $motion -Action {
        $motionScript = Join-Path $motion 'scripts\build.ps1'
        $folders = 'src', 'include', 'tests' | ForEach-Object { Join-Path $motion $_ }
        $inputs = @(Get-Item -LiteralPath $motionScript) + @(Get-ChildItem -LiteralPath $folders -Recurse -File)
        $latest = ($inputs | Sort-Object LastWriteTimeUtc -Descending | Select-Object -First 1).LastWriteTimeUtc
        foreach ($name in 'kaiwu_motion.exe', 'kaiwu_motion.dll', 'engine_tests.exe', 'kaiwu_motion.lib') {
            $file = Join-Path $motion "bin\$name"
            if (!(Test-Path -LiteralPath $file -PathType Leaf) -or (Get-Item -LiteralPath $file).LastWriteTimeUtc -lt $latest) {
                & $motionScript
                break
            }
        }
    }
}

if ($RunTests) {
    foreach ($t in $builtTests) {
        Invoke-TestBinary -ExePath $t
    }
}

Write-Host "[done] build target='$Target' config='$cfgName' bin='$binRoot'"
