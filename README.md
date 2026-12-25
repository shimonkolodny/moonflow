# Moonflow

A minimal, user-friendly voice dictation alternative to Wispr Flow for **Windows** and **Android**.

Moonflow runs **[Moonshine v2](https://github.com/moonshine-ai/moonshine-v2)** locally on-device for fast, private transcription, then polishes the finished transcript with a **Cloudflare Worker** running **`@cf/deepseek-ai/deepseek-v4.1-flash-1214`** (thinking off, `reasoning_effort: "none"`).

> **No live writing:** Moonflow listens and transcribes quietly in the background while you speak. Nothing is typed into your app until you stop, the text is cleaned up, and the finished sentence drops cleanly into whatever app you're typing in.

```mermaid
flowchart LR
    A["Speak (Ctrl + Win / Floating Pill)"] --> B["Moonshine v2 (On-Device)"]
    B --> C["Cloudflare Worker<br/>DeepSeek V4.1 Flash 1214<br/>reasoning_effort: none"]
    C --> D["Insert Finished Text<br/>into Active App"]
```

## Features

- **Windows app (`windows/`)**: React UI hosted in **WebView2** (.NET 8 WPF) + native `moonshine_bridge.dll`, global **`Ctrl + Win`** shortcut (with Start-menu suppression and hold/tap modes), always-on-top no-activate floating pill, system tray switcher, and clipboard-preserving `Ctrl + V` insertion.
- **Android app (`android/`)**: **React Native** app + official **`ai.moonshine:moonshine-voice:0.0.45`** JNI engine, draggable Wispr-style **floating overlay bubble** (foreground mic service), and an **Accessibility auto-insert service** that drops finished text into any app.
- **Cloudflare cleanup Worker (`worker/`)**: TypeScript Worker configured with `cf` (`cloudflare.config.ts`) running `@cf/deepseek-ai/deepseek-v4.1-flash-1214` with `reasoning_effort: "none"`, optional constant-time Bearer auth, bounded request sizes, privacy-safe structured logs (never logs transcript text), and Workers Logs + Traces enabled.
- **Minimal UI**: Warm monochrome design with light/dark/system themes, searchable raw-vs-cleaned history, custom dictionary chips, and zero clutter.

## Moonshine v2 Models

Switch anytime in **Settings**:

| Accuracy Tier | Model | Archive Size | Best For |
| --- | --- | --- | --- |
| **Low (Tiny)** | `tiny-streaming-en` | 48.8 MB | Fastest response, lowest CPU & battery |
| **Medium (Small)** *(Recommended)* | `small-streaming-en` | 157.1 MB | Great accuracy & speed balance |
| **High (Medium)** | `medium-streaming-en` | 289.3 MB | Highest on-device accuracy |

Models are downloaded on demand from `https://download.moonshine.ai/model/<model>/quantized/` directly onto your device.

## 1. Deploy the Cloudflare Cleanup Worker

> **Live deployment:** `https://moonflow-cleanup.shimonkolodny.workers.dev` (pre-configured as the default URL in both the Windows and Android apps; editable in Settings).
>
> **Note:** `@cf/deepseek-ai/deepseek-v4.1-flash-1214` requires a **Workers Paid** plan or **prepaid AI Gateway credits**. If your Worker is unreachable or not configured, Moonflow safely falls back to the raw Moonshine v2 transcript.

```bash
cd worker
npm install
npm run typecheck
npm test
npx cf auth login
npm run deploy
```

Copy your deployed URL (e.g. `https://moonflow-cleanup.<subdomain>.workers.dev`) into **Settings → Cloudflare Worker URL** on Windows and Android.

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
# builds shared/ui, and publishes windows/dist/Moonflow.exe
pwsh windows/moonshine-bridge/build.ps1
```

Or download the `moonflow-windows-x64` artifact directly from GitHub Actions.

- **Usage:** Hold **`Ctrl + Win`** (or switch to **Tap** mode in Settings) in any app, speak naturally, and release. The floating pill shows recording and polishing states, then inserts the finished text into the active window.

## 3. Build & Run on Android

Requirements: Node.js 22+, JDK 17+, Android SDK 35, and an `arm64-v8a` device running **Android 15 (API 35+)** (required by `ai.moonshine:moonshine-voice:0.0.45`).

```bash
cd android
npm install
npm run typecheck
npm run android
```

On first launch, follow the minimal 4-item checklist on the **Home** screen:
1. Allow **Microphone access**
2. Enable **Floating button** (`Display over other apps`)
3. Enable **Auto-insert text** (`Accessibility → Moonflow Auto-Insert`)
4. Download your preferred Moonshine v2 model in **Settings** (`Low`, `Medium`, or `High`)

Tap **Start floating button**, switch to any app, and hold (or tap) the floating pill to dictate.

## Development & Tests

```bash
# Worker
npm --prefix worker run typecheck && npm --prefix worker test && npx --prefix worker cf build

# Shared React WebView2 UI
npm --prefix shared/ui test && npm --prefix shared/ui run build

# Windows Core (.NET)
dotnet test windows/MoonFlow.Core.Tests/MoonFlow.Core.Tests.csproj

# Android React Native TypeScript check
npm --prefix android run typecheck
```

## Repository Layout

```text
moonflow/
├── worker/                 # Cloudflare Worker (DeepSeek V4.1 Flash 1214, thinking off)
├── shared/ui/              # Minimal React + Vite UI hosted in Windows WebView2
├── windows/
│   ├── moonshine-bridge/   # CMake C++ DLL wrapping Moonshine v2 static libs
│   ├── MoonFlow.Core/      # Cross-platform .NET 8 pipeline, models, cleanup client
│   ├── MoonFlow.Core.Tests/# xUnit test suite
│   └── MoonFlow.App/       # WPF + WebView2 host, Ctrl+Win hook, overlay pill, tray
└── android/                # React Native app + Kotlin Moonshine v2 / Overlay / Accessibility
```

## License

MIT
