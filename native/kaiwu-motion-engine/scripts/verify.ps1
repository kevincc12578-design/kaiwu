# Only the read-only desktop probe is permitted here.
[CmdletBinding()]
param(
    [string]$BinDir,
    [string]$OutDir,
    [Alias('ProjectPath')][string]$Project
)
$ErrorActionPreference = 'Stop'
if (!$BinDir) { $BinDir = Join-Path $PSScriptRoot '..\bin' }
$repo = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..\..\..')).Path
if (!$Project) { $Project = Join-Path $repo 'assets\v37\editorial\scene-motion\cherry-kiss-project.json' }
if (!$OutDir) { $OutDir = Join-Path (Split-Path $repo -Parent) 'build\Kaiwu-Motion-Engine-P1' }
$OutDir = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($OutDir)
$Project = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Project)
$BinDir = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($BinDir)
$cli = Join-Path $BinDir 'kaiwu_motion.exe'
$tests = Join-Path $BinDir 'engine_tests.exe'
$reportFile = Join-Path $OutDir 'verify-report.json'
$stage = Join-Path $OutDir ('.frames-' + [guid]::NewGuid().ToString('N'))
[void][IO.Directory]::CreateDirectory($stage)
$utf8 = [Text.UTF8Encoding]::new($false)
$invariant = [Globalization.CultureInfo]::InvariantCulture
$facts = [ordered]@{}
$advisory = [ordered]@{ visualReview = 'pending'; targetEncodeSeconds = 15 }
$failures = [Collections.Generic.List[string]]::new()
$system = [ordered]@{
    status = 'INCOMPLETE'; startedUtc = [DateTime]::UtcNow.ToString('o')
    project = $Project; bin = $BinDir; failures = $failures
    desktop = 'dry-run only'; liveWallpaper = 'untested'; preview = 'untested'
}
$report = [ordered]@{ facts = $facts; advisory = $advisory; system = $system }

function Invoke-Gate([string]$Label, [scriptblock]$Action) {
    Write-Host "Checking $Label"
    try { & $Action }
    catch {
        $message = "$Label - $($_.Exception.Message)"
        throw $message
    }
}

function Invoke-Tool([string]$Program, [string[]]$Arguments) {
    $application = (Get-Command -Name $Program -CommandType Application -ErrorAction Stop).Source
    # Windows PowerShell wraps native stderr in ErrorRecord when redirected.
    $ErrorActionPreference = 'Continue'
    $outputLines = & $application @Arguments 2>&1
    $code = $LASTEXITCODE
    $text = $outputLines -join [Environment]::NewLine
    if ($code -ne 0 -or !$text) { throw "$Program exit $code $text" }
    return $text
}

function Invoke-Json([string]$Program, [string[]]$Arguments) {
    $result = (Invoke-Tool $Program $Arguments) | ConvertFrom-Json
    if ($result.ok -ne $true) { throw "$Program did not report success" }
    return $result
}

function Save-Png($Frame, [string]$Name) {
    if ($Frame.isHardwareGpu -ne 1 -or $Frame.width -ne 1280 -or $Frame.height -ne 720) {
        throw "Unexpected GPU or dimensions for $Name"
    }
    $source = [IO.Path]::GetFullPath([string]$Frame.path)
    if ([IO.Path]::GetDirectoryName($source) -ne $stage) { throw 'Unexpected stage path' }
    $image = [Drawing.Bitmap]::new($source)
    try {
        if ($image.RawFormat.Guid -ne [Drawing.Imaging.ImageFormat]::Png.Guid -or
            $image.Width -ne 1280 -or $image.Height -ne 720) { throw "Invalid PNG $Name" }
        [void]$image.GetPixel(1279,719)
    } finally { $image.Dispose() }
    $dest = Join-Path $OutDir $Name
    Move-Item -LiteralPath $source -Destination $dest -Force
    $facts.png[$Name] = [ordered]@{
        sha256 = (Get-FileHash -LiteralPath $dest -Algorithm SHA256).Hash
        timeSec = $Frame.timeSec; frameMs = $Frame.frameMs; hardware = $Frame.isHardwareGpu
    }
}

function Measure-Video([string]$Extension) {
    $file = Join-Path $OutDir "cherry-kiss-wallpaper.$Extension"
    $params = @('render-video','--project',$Project,'--out',$file,'--fps','60','--loops','1')
    if ($Extension -eq 'mp4') { $params += '--pointer-orbit' }
    $watch = [Diagnostics.Stopwatch]::StartNew()
    $render = Invoke-Json $cli $params
    $watch.Stop()
    $advisory[$Extension] = [ordered]@{
        wallSeconds = $watch.Elapsed.TotalSeconds; withinTarget = ($watch.Elapsed.TotalSeconds -le 15)
        encodeSeconds = $render.elapsedSec; renderFps = $render.renderFps
    }
    $record = [ordered]@{ render = $render }
    $facts[$Extension] = $record
    $probe = (Invoke-Tool 'ffprobe.exe' @('-v','error','-select_streams','v:0','-count_frames',
        '-show_entries','stream=width,height,codec_name,pix_fmt,avg_frame_rate,nb_read_frames:format=duration',
        '-of','json',$file)) | ConvertFrom-Json
    $stream = $probe.streams[0]
    $ratio = $stream.avg_frame_rate -split '/'
    if ($ratio.Count -ne 2 -or [double]$ratio[1] -le 0) { throw 'Invalid average frame rate' }
    $record.fps = [double]$ratio[0] / [double]$ratio[1]
    $record.decoded = [int]$stream.nb_read_frames
    $record.durationSec = [double]::Parse($probe.format.duration, $invariant)
    $record.stream = $stream
    $record.sha256 = (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash
    $digest = Invoke-Tool 'ffmpeg.exe' @('-v','error','-i',$file,'-map','0:v:0',
        '-vf','select=not(mod(n\,60))','-fps_mode','passthrough','-frames:v','6','-f','framemd5','-')
    $hashes = @($digest -split '\r?\n' | ForEach-Object {
        if ($_ -match '^0,\s*.*,\s*([0-9a-f]{32})\s*$') { $Matches[1] }
    })
    $record.sampleMd5 = $hashes
    $codec = if ($Extension -eq 'mp4') { 'h264' } else { 'vp9' }
    if ($render.isHardwareGpu -ne 1 -or $render.frames -ne 360 -or
        $render.pointerOrbit -ne ($Extension -eq 'mp4') -or
        $stream.codec_name -ne $codec -or $stream.pix_fmt -ne 'yuv420p' -or
        $stream.width -ne 1280 -or $stream.height -ne 720 -or
        $record.decoded -lt 355 -or $record.fps -lt 59.5 -or
        [math]::Abs($record.durationSec - 6.0) -gt .1 -or
        $hashes.Count -ne 6 -or @($hashes | Sort-Object -Unique).Count -ne 6) {
        throw 'Video codec, duration, frame count, rate, dimensions or sample hashes failed'
    }
}

$oldEncoding = [Console]::OutputEncoding
try {
    [Console]::OutputEncoding = $utf8
    $fixture = [IO.File]::ReadAllText($Project) | ConvertFrom-Json
    $system.schemaVersion = $fixture.schemaVersion
    $system.projectSha256 = (Get-FileHash -LiteralPath $Project -Algorithm SHA256).Hash
    if ($fixture.schemaVersion -ne '3.7.4' -or $fixture.durationSec -ne 6.0 -or
        $fixture.width -ne 1280 -or $fixture.height -ne 720 -or $fixture.fps -ne 60) {
        throw 'Expected the frozen 1280x720, 6s, 60fps fixture'
    }
    Invoke-Gate 'C ABI' {
        $facts.engine = Invoke-Json $tests @($Project, $fixture.durationSec.ToString($invariant))
    }
    Invoke-Gate 'inspect' {
        $facts.inspect = Invoke-Json $cli @('inspect','--project',$Project)
        $gpu = $facts.inspect
        if ($gpu.isHardwareGpu -ne 1 -or !$gpu.adapterName -or $gpu.meshTriangleCount -lt 2048) {
            throw 'Expected hardware GPU and at least 2048 triangles'
        }
        foreach ($channel in 'wind','ripple','breath','glow') {
            $value = $gpu.maskRatios.$channel
            if ($value -le 0 -or $value -gt 1) { throw "Invalid $channel mask coverage" }
        }
    }
    Invoke-Gate 'desktop probe' {
        $facts.desktop = Invoke-Json $cli @('wallpaper','--dry-run','--project',$Project)
        if (!$facts.desktop.dryRun -or !$facts.desktop.progmanFound) { throw 'Desktop probe failed' }
        if (!$facts.desktop.workerWFound) { $advisory.workerW = 'No existing WorkerW observed' }
    }
    Add-Type -AssemblyName System.Drawing
    $facts.png = [ordered]@{}
    $base = @('render-frames','--project',$Project,'--out-dir',$stage,'--times')
    Invoke-Gate 'keyframes' {
        $series = Invoke-Json $cli ($base + @('0,1.5,3.0,6.0'))
        if ($series.frames.Count -ne 4) { throw 'Expected four keyframes' }
        foreach ($frame in $series.frames) {
            $name = 'frame_' + $frame.timeSec.ToString('F2',$invariant) + '.png'
            Save-Png $frame $name
        }
        foreach ($name in 'frame_0.00.png','frame_1.50.png','frame_3.00.png','frame_6.00.png') {
            if (!$facts.png.Contains($name)) { throw "Missing $name" }
        }
    }
    $views = [ordered]@{
        'parallax_left.png' = @('--pointer-x','-0.8')
        'parallax_right.png' = @('--pointer-x','0.8')
        'debug_depth.png' = @('--debug-view','depth')
        'debug_mask_wind.png' = @('--debug-view','wind')
        'debug_mask_glow.png' = @('--debug-view','glow')
    }
    foreach ($name in $views.Keys) {
        Invoke-Gate $name {
            $view = Invoke-Json $cli ($base + @('0') + $views[$name])
            Save-Png $view.frames[0] $name
        }
    }
    Invoke-Gate 'distinct views' {
        $unique = @($views.Keys | ForEach-Object { $facts.png[$_].sha256 } | Sort-Object -Unique)
        if ($unique.Count -ne 5) { throw 'Duplicate or missing parallax / debug views' }
    }
    Invoke-Gate 'MP4' { Measure-Video 'mp4' }
    Invoke-Gate 'WebM' { Measure-Video 'webm' }
    $system.status = if ($failures.Count) { 'FAIL' } else { 'PASS' }
} catch {
    $failures.Add($_.Exception.Message)
    $system.status = 'FAIL'
} finally {
    [Console]::OutputEncoding = $oldEncoding
    $system.endedUtc = [DateTime]::UtcNow.ToString('o')
    [IO.File]::WriteAllText($reportFile, ($report | ConvertTo-Json -Depth 12), $utf8)
    Get-ChildItem -LiteralPath $stage -File -Filter 'frame_*.png' | Remove-Item -Force
    [IO.Directory]::Delete($stage)
}
Write-Host "Report $reportFile"
if ($system.status -ne 'PASS') { throw ($failures -join [Environment]::NewLine) }
