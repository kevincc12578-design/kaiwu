param([string]$Root)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Speech
$speaker=New-Object System.Speech.Synthesis.SpeechSynthesizer
try {
  $speaker.SelectVoice('Microsoft Huihui Desktop')
  $speaker.Rate=2
  $phrases=Get-Content -Encoding UTF8 (Join-Path $PSScriptRoot 'script.txt')
  for($i=0;$i -lt $phrases.Count;$i++){
    $speaker.SetOutputToWaveFile((Join-Path $Root "$i.wav"))
    $speaker.Speak($phrases[$i])
    $speaker.SetOutputToNull()
  }
} finally { $speaker.Dispose() }
