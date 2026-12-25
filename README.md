# WhisprGo

A minimal, user-friendly voice dictation alternative to Wispr Flow for **Windows** and **Android**.

WhisprGo runs **[Moonshine v2](https://github.com/moonshine-ai/moonshine-v2)** locally on-device for fast, private transcription, then polishes the finished transcript with a **Cloudflare Worker** running **`@cf/deepseek-ai/deepseek-v4.1-flash-1214`** (thinking off, `reasoning_effort: "none"`).

> **No live writing:** WhisprGo listens and transcribes quietly in the background while you speak. Nothing is typed into your app until you stop, the text is cleaned up, and the finished sentence drops cleanly into whatever app you're typing in.

```mermaid
flowchart LR
    A["Speak (Ctrl + Win / Floating Pill)"] --> B["Moonshine v2 (On-Device)"]
    B --> C["Cloudflare Worker<br/>DeepSeek V4.1 Flash 1214<br/>reasoning_effort: none"]
    C --> D["Insert Finished Text<br/>into Active App"]
```

## Features

- **Windows app (`windows/`)**: React UI hosted in **WebView2** (.NET 8 WPF) + native `moonshine_bridge.dll`, global **`Ctrl + Win`** shortcut (with Start-menu suppression and hold/tap modes), always-on-top no-activate floating pill, system tray switcher, and clipboard-preserving `Ctrl + V` insertion.
- **Android app (`android/`)**: **React Native** app + official **`ai.moonshine:moonshine-voice:0.0.52`** JNI engine, draggable Wispr-style **floating overlay bubble** (foreground mic service), and an **Accessibility auto-insert service** that drops finished text into any app.
- **Cloudflare cleanup Worker (`worker/`)**: TypeScript Worker configured with `cf` (`cloudflare.config.ts`) running `@cf/deepseek-ai/deepseek-v4.1-flash-1214` with `reasoning_effort: "none"`, optional constant-time Bearer auth, bounded request sizes, privacy-safe structured logs (never logs transcript text), and Workers Logs + Traces enabled.
- **Minimal UI**: Warm monochrome design with light/dark/system themes, searchable raw-vs-cleaned history, custom dictionary chips, and zero clutter.

## Moonshine v2 Models

Switch anytime in **Settings**:

| Accuracy Tier | Model | Size | Availability |
| --- | --- | --- | --- |
| **Low (Tiny)** | `tiny-streaming-en` | 48.8 MB | **Built in** (works immediately after install) |
| **Medium (Small)** *(Recommended)* | `small-streaming-en` | 157.1 MB | Download in-app (Settings) |
| **High (Medium)** | `medium-streaming-en` | 289.3 MB | Download in-app (Settings) |

The **Low (Tiny)** model is bundled straight into the Windows package and Android APK so dictation works on first launch. Larger tiers download on demand from `https://download.moonshine.ai/model/<model>/quantized/` inside **Settings** and can be deleted anytime without affecting the built-in model.

## 1. Deploy the Cloudflare Cleanup Worker

> **Live deployment:** `https://whisprgo-cleanup.shimonkolodny.workers.dev` (pre-configured as the default URL in both the Windows and Android apps; editable in Settings).
>
> **Note:** `@cf/deepseek-ai/deepseek-v4.1-flash-1214` requires a **Workers Paid** plan or **prepaid AI Gateway credits**. If your Worker is unreachable or not configured, WhisprGo safely falls back to the raw Moonshine v2 transcript.

```bash
cd worker
npm install
npm run typecheck
npm test
npx cf auth login
npm run deploy
```

Copy your deployed URL (e.g. `https://whisprgo-cleanup.<subdomain>.workers.dev`) into **Settings → Cloudflare Worker URL** on Windows and Android.

To protect the endpoint with a Bearer token:

```bash
echo "CLEANUP_API_KEY=your-secret-token" > .dev.vars
npx cf deploy --secrets-file .dev.vars
```

See [worker/README.md](worker/README.md) for API details.

## 2. Build & Run on Windows

Requirements: Windows 10/11 x64, .NET 8 SDK, Node.js 22+, CMake, and Visual Studio Build Tools (C++).

```powershell
# Downloads Moonshine v2 Windows SDK, compiles moonshine_bridge.dll,
# builds shared/ui, and publishes windows/dist/WhisprGo.exe
pwsh windows/moonshine-bridge/build.ps1
```

Or download the `whisprgo-windows-x64` artifact directly from GitHub Actions.

- **Usage:** Hold **`Ctrl + Win`** (or switch to **Tap** mode in Settings) in any app, speak naturally, and release. The floating pill shows recording and polishing states, then inserts the finished text into the active window.

## 3. Build & Run on Android

Requirements: Node.js 22+, JDK 17+, Android SDK 35, and an `arm64-v8a` device running **Android 15 (API 35+)** (required by `ai.moonshine:moonshine-voice:0.0.52`).

```bash
cd android
npm install
npm run typecheck
npm run android
```

On first launch, follow the minimal 4-item checklist on the **Home** screen:
1. Allow **Microphone access**
2. Enable **Floating button** (`Display over other apps`)
3. Enable **Auto-insert text** (`Accessibility → WhisprGo Auto-Insert`)
4. Download your preferred Moonshine v2 model in **Settings** (`Low`, `Medium`, or `High`)

Tap **Start floating button**, switch to any app, and hold (or tap) the floating pill to dictate.

## Development & Tests

```bash
# Worker
npm --prefix worker run typecheck && npm --prefix worker test && npx --prefix worker cf build

# Shared React WebView2 UI
npm --prefix shared/ui test && npm --prefix shared/ui run build

# Windows Core (.NET)
dotnet test windows/WhisprGo.Core.Tests/WhisprGo.Core.Tests.csproj

# Android React Native TypeScript check
npm --prefix android run typecheck
```

## Repository Layout

```text
whisprgo/
├── worker/                 # Cloudflare Worker (DeepSeek V4.1 Flash 1214, thinking off)
├── shared/ui/              # Minimal React + Vite UI hosted in Windows WebView2
├── windows/
│   ├── moonshine-bridge/   # CMake C++ DLL wrapping Moonshine v2 static libs
│   ├── WhisprGo.Core/      # Cross-platform .NET 8 pipeline, models, cleanup client
│   ├── WhisprGo.Core.Tests/# xUnit test suite
│   └── WhisprGo.App/       # WPF + WebView2 host, Ctrl+Win hook, overlay pill, tray
└── android/                # React Native app + Kotlin Moonshine v2 / Overlay / Accessibility
```

## License

MIT
