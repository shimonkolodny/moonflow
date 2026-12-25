# Builds Moonflow for Windows x64 (React WebView2 UI + moonshine_bridge.dll + .NET 8 WPF app)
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

Write-Host "Building shared React WebView2 UI..."
Push-Location (Join-Path $Root "shared\ui")
npm ci
npm run build
Pop-Location

Write-Host "Publishing MoonFlow.App (Release x64)..."
dotnet publish (Join-Path $Root "windows\MoonFlow.App\MoonFlow.App.csproj") -c Release -r win-x64 --self-contained false -o (Join-Path $Root "windows\dist")

Write-Host "Done! Output: $Root\windows\dist\Moonflow.exe"
