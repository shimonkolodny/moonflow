import {
  MOONSHINE_MODELS,
  type AppSettings,
  type AppSnapshot,
  type DictationEntry,
  type HealthCheckResult,
  type ModelTierId,
} from "./types";

type SnapshotListener = (snapshot: AppSnapshot) => void;

interface WebView2Host {
  postMessage(message: unknown): void;
  addEventListener(type: "message", handler: (event: { data: unknown }) => void): void;
  removeEventListener(type: "message", handler: (event: { data: unknown }) => void): void;
}

declare global {
  interface Window {
    chrome?: {
      webview?: WebView2Host;
    };
  }
}

export interface NativeBridge {
  isNative: boolean;
  subscribe(listener: SnapshotListener): () => void;
  getSnapshot(): Promise<AppSnapshot>;
  updateSettings(patch: Partial<AppSettings>): Promise<void>;
  downloadModel(modelId: ModelTierId): Promise<void>;
  deleteModel(modelId: ModelTierId): Promise<void>;
  selectModel(modelId: ModelTierId): Promise<void>;
  startDictation(): Promise<void>;
  stopDictation(): Promise<void>;
  copyText(text: string): Promise<void>;
  deleteHistoryItem(id: string): Promise<void>;
  clearHistory(): Promise<void>;
  testCleanupWorker(url: string, apiKey: string): Promise<HealthCheckResult>;
  openExternal(url: string): Promise<void>;
}

function getWebView(): WebView2Host | undefined {
  return typeof window !== "undefined" ? window.chrome?.webview : undefined;
}

function createWebView2Bridge(webview: WebView2Host): NativeBridge {
  const listeners = new Set<SnapshotListener>();
  const pending = new Map<string, (value: unknown) => void>();

  const onMessage = (event: { data: unknown }) => {
    const raw = typeof event.data === "string" ? safeParse(event.data) : event.data;
    if (!raw || typeof raw !== "object") return;
    const msg = raw as Record<string, unknown>;

    if (msg.type === "snapshot" && msg.payload) {
      const snapshot = msg.payload as AppSnapshot;
      listeners.forEach((fn) => fn(snapshot));
      return;
    }

    if (msg.type === "response" && typeof msg.requestId === "string") {
      const resolve = pending.get(msg.requestId);
      if (resolve) {
        pending.delete(msg.requestId);
        resolve(msg.payload);
      }
    }
  };

  webview.addEventListener("message", onMessage);

  function send<T = void>(action: string, payload?: Record<string, unknown>): Promise<T> {
    const requestId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    return new Promise<T>((resolve) => {
      pending.set(requestId, (val) => resolve(val as T));
      webview.postMessage({ type: "command", requestId, action, payload: payload ?? {} });
      // Prevent hanging promises if native side ignores fire-and-forget commands
      if (action !== "getSnapshot" && action !== "testCleanupWorker") {
        window.setTimeout(() => {
          if (pending.has(requestId)) {
            pending.delete(requestId);
            resolve(undefined as T);
          }
        }, 4000);
      }
    });
  }

  return {
    isNative: true,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot: () => send<AppSnapshot>("getSnapshot"),
    updateSettings: (patch) => send("updateSettings", { patch }),
    downloadModel: (modelId) => send("downloadModel", { modelId }),
    deleteModel: (modelId) => send("deleteModel", { modelId }),
    selectModel: (modelId) => send("selectModel", { modelId }),
    startDictation: () => send("startDictation"),
    stopDictation: () => send("stopDictation"),
    copyText: (text) => send("copyText", { text }),
    deleteHistoryItem: (id) => send("deleteHistoryItem", { id }),
    clearHistory: () => send("clearHistory"),
    testCleanupWorker: (url, apiKey) => send<HealthCheckResult>("testCleanupWorker", { url, apiKey }),
    openExternal: (url) => send("openExternal", { url }),
  };
}

function safeParse(input: string): unknown {
  try {
    return JSON.parse(input);
  } catch {
    return null;
  }
}

const DEFAULT_SETTINGS: AppSettings = {
  selectedModel: "tiny",
  cleanupEnabled: true,
  cleanupWorkerUrl: "https://whisprgo-cleanup.shimonkolodny.workers.dev",
  cleanupApiKey: "",
  cleanupTone: "neutral",
  triggerMode: "hold",
  playChime: true,
  restoreClipboard: true,
  launchAtStartup: true,
  dictionary: ["WhisprGo", "Moonshine", "Cloudflare", "WebView2"],
  theme: "system",
};

function createPreviewHistory(): DictationEntry[] {
  const now = Date.now();
  return [
    {
      id: "demo-1",
      timestamp: new Date(now - 2 * 60_000).toISOString(),
      rawText: "hey uh can we move the Friday review to uh Tuesday at 2pm actually 3pm works better",
      cleanedText: "Hey, can we move the Friday review to Tuesday at 3:00 PM?",
      wasCleaned: true,
      model: "small",
      durationMs: 4200,
      cleanupLatencyMs: 280,
      targetApp: "Slack",
    },
    {
      id: "demo-2",
      timestamp: new Date(now - 28 * 60_000).toISOString(),
      rawText: "remember to run the cloudflare deploy after we merge the pull request for whisprgo",
      cleanedText: "Remember to run the Cloudflare deploy after we merge the pull request for WhisprGo.",
      wasCleaned: true,
      model: "medium",
      durationMs: 3600,
      cleanupLatencyMs: 315,
      targetApp: "Linear",
    },
  ];
}

function createPreviewBridge(): NativeBridge {
  const listeners = new Set<SnapshotListener>();
  let demoTimer: number | null = null;
  let state: AppSnapshot = {
    platform: "preview",
    phase: "idle",
    audioLevel: 0,
    statusMessage: "Ready",
    hotkeyLabel: "Ctrl + Win",
    accessibilityReady: true,
    microphoneReady: true,
    overlayRunning: true,
    settings: { ...DEFAULT_SETTINGS },
    models: MOONSHINE_MODELS.map((m) => ({
      ...m,
      downloaded: m.id === "tiny",
      downloadProgress: m.id === "tiny" ? 100 : 0,
      isDownloading: false,
      bundled: m.id === "tiny",
    })),
    history: createPreviewHistory(),
  };

  const emit = () => {
    const copy: AppSnapshot = {
      ...state,
      settings: { ...state.settings, dictionary: [...state.settings.dictionary] },
      models: state.models.map((m) => ({ ...m })),
      history: state.history.map((h) => ({ ...h })),
    };
    listeners.forEach((fn) => fn(copy));
  };

  return {
    isNative: false,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    async getSnapshot() {
      return state;
    },
    async updateSettings(patch) {
      state = { ...state, settings: { ...state.settings, ...patch } };
      emit();
    },
    async downloadModel(modelId) {
      const target = state.models.find((m) => m.id === modelId);
      if (!target || target.downloaded || target.isDownloading) return;
      target.isDownloading = true;
      target.downloadProgress = 10;
      emit();
      for (const pct of [35, 68, 92, 100]) {
        await new Promise((r) => window.setTimeout(r, 220));
        target.downloadProgress = pct;
        emit();
      }
      target.isDownloading = false;
      target.downloaded = true;
      state.settings.selectedModel = modelId;
      emit();
    },
    async deleteModel(modelId) {
      const target = state.models.find((m) => m.id === modelId);
      if (!target) return;
      target.downloaded = false;
      target.downloadProgress = 0;
      target.isDownloading = false;
      emit();
    },
    async selectModel(modelId) {
      state.settings.selectedModel = modelId;
      emit();
    },
    async startDictation() {
      if (demoTimer) window.clearInterval(demoTimer);
      state.phase = "listening";
      state.statusMessage = "Listening locally…";
      emit();
      demoTimer = window.setInterval(() => {
        state.audioLevel = 0.2 + Math.random() * 0.72;
        emit();
      }, 90);
    },
    async stopDictation() {
      if (demoTimer) {
        window.clearInterval(demoTimer);
        demoTimer = null;
      }
      state.audioLevel = 0;
      state.phase = "transcribing";
      state.statusMessage = "Finalizing Moonshine v2…";
      emit();
      await new Promise((r) => window.setTimeout(r, 420));

      if (state.settings.cleanupEnabled) {
        state.phase = "cleaning";
        state.statusMessage = "Polishing with DeepSeek…";
        emit();
        await new Promise((r) => window.setTimeout(r, 480));
      }

      const raw = "um this is a quick preview dictation so yeah let's ship it tomorrow morning";
      const cleaned = state.settings.cleanupEnabled
        ? "This is a quick preview dictation, so let's ship it tomorrow morning."
        : raw;

      state.history.unshift({
        id: `demo-${Date.now()}`,
        timestamp: new Date().toISOString(),
        rawText: raw,
        cleanedText: cleaned,
        wasCleaned: state.settings.cleanupEnabled,
        model: state.settings.selectedModel,
        durationMs: 2800,
        cleanupLatencyMs: state.settings.cleanupEnabled ? 290 : 0,
        targetApp: "Preview",
      });

      state.phase = "idle";
      state.statusMessage = "Pasted cleanly";
      emit();
    },
    async copyText(text) {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text).catch(() => undefined);
      }
    },
    async deleteHistoryItem(id) {
      state.history = state.history.filter((h) => h.id !== id);
      emit();
    },
    async clearHistory() {
      state.history = [];
      emit();
    },
    async testCleanupWorker(url, apiKey) {
      const cleanedUrl = url.trim().replace(/\/+$/, "");
      if (!cleanedUrl) {
        return { ok: false, error: "Enter your Cloudflare Worker URL first." };
      }
      const started = performance.now();
      try {
        const res = await fetch(`${cleanedUrl}/v1/health`, {
          headers: apiKey.trim() ? { Authorization: `Bearer ${apiKey.trim()}` } : undefined,
        });
        const latencyMs = Math.round(performance.now() - started);
        if (!res.ok) {
          return { ok: false, error: `HTTP ${res.status}`, latencyMs };
        }
        const data = (await res.json()) as { model?: string; reasoningEffort?: string };
        return { ok: true, model: data.model, reasoningEffort: data.reasoningEffort, latencyMs };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : "Network error" };
      }
    },
    async openExternal(url) {
      window.open(url, "_blank", "noopener,noreferrer");
    },
  };
}

let cachedBridge: NativeBridge | null = null;

export function getBridge(): NativeBridge {
  if (cachedBridge) return cachedBridge;
  const wv = getWebView();
  cachedBridge = wv ? createWebView2Bridge(wv) : createPreviewBridge();
  return cachedBridge;
}
