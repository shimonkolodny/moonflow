# Builds WhisprGo for Windows x64 (React WebView2 UI + moonshine_bridge.dll + .NET 8 WPF app)
$ErrorActionPreference = "Stop"

$Root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$SdkDir = Join-Path $Root "windows\moonshine-voice-windows-x86_64"
$Archive = Join-Path $Root "windows\moonshine-voice-windows-x86_64.tar.gz"

if (-not (Test-Path "$SdkDir\include\moonshine-c-api.h")) {
  Write-Host "Downloading Moonshine v2 Windows SDK..."
  Invoke-WebRequest -Uri "https://github.com/moonshine-ai/moonshine-v2/releases/latest/download/moonshine-voice-windows-x86_64.tar.gz" -OutFile $Archive
  tar -xzf $Archive -C (Join-Path $Root "windows")
  Remove-Item $Archive
}

Write-Host "Building moonshine_bridge.dll..."
$BuildDir = Join-Path $PSScriptRoot "build"
cmake -S $PSScriptRoot -B $BuildDir -A x64 -DMOONSHINE_SDK_DIR="$SdkDir"
cmake --build $BuildDir --config Release

Write-Host "Downloading built-in Moonshine v2 tiny-streaming-en model..."
$TinyDir = Join-Path $Root "windows\WhisprGo.App\BundledModels\tiny-streaming-en"
New-Item -ItemType Directory -Force -Path $TinyDir | Out-Null
$TinyFiles = @("adapter.ort", "cross_kv.ort", "decoder_kv.ort", "encoder.ort", "frontend.ort", "streaming_config.json", "tokenizer.bin")
foreach ($f in $TinyFiles) {
  $dest = Join-Path $TinyDir $f
  if (-not (Test-Path $dest)) {
    Invoke-WebRequest -Uri "https://download.moonshine.ai/model/tiny-streaming-en/quantized/$f" -OutFile $dest -UserAgent "whisprgo-build/1.0"
  }
}

Write-Host "Building shared React WebView2 UI..."
Push-Location (Join-Path $Root "shared\ui")
npm ci
npm run build
Pop-Location

Write-Host "Publishing WhisprGo.App (Release x64)..."
dotnet publish (Join-Path $Root "windows\WhisprGo.App\WhisprGo.App.csproj") -c Release -r win-x64 --self-contained false -o (Join-Path $Root "windows\dist")

Write-Host "Done! Output: $Root\windows\dist\WhisprGo.exe"
