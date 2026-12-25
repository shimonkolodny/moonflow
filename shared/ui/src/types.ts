export type ModelTierId = "tiny" | "small" | "medium";

export type CleanupTone = "neutral" | "casual" | "formal" | "concise";
export type TriggerMode = "hold" | "toggle";
export type ThemeMode = "system" | "light" | "dark";
export type DictationPhase = "idle" | "listening" | "transcribing" | "cleaning" | "pasting" | "error";

export interface ModelOption {
  id: ModelTierId;
  accuracyLabel: string;
  sizeLabel: string;
  modelName: string;
  modelArch: number;
  downloadBytes: number;
  summary: string;
  recommended?: boolean;
  downloaded: boolean;
  downloadProgress: number; // 0..100
  isDownloading: boolean;
  bundled?: boolean;
}

export interface AppSettings {
  selectedModel: ModelTierId;
  cleanupEnabled: boolean;
  cleanupWorkerUrl: string;
  cleanupApiKey: string;
  cleanupTone: CleanupTone;
  triggerMode: TriggerMode;
  playChime: boolean;
  restoreClipboard: boolean;
  launchAtStartup: boolean;
  dictionary: string[];
  theme: ThemeMode;
}

export interface DictationEntry {
  id: string;
  timestamp: string;
  rawText: string;
  cleanedText: string;
  wasCleaned: boolean;
  model: ModelTierId;
  durationMs: number;
  cleanupLatencyMs: number;
  targetApp?: string;
}

export interface HealthCheckResult {
  ok: boolean;
  model?: string;
  reasoningEffort?: string;
  latencyMs?: number;
  error?: string;
}

export interface AppSnapshot {
  platform: "windows" | "android" | "preview";
  phase: DictationPhase;
  audioLevel: number; // 0..1
  statusMessage: string;
  hotkeyLabel: string;
  accessibilityReady: boolean;
  microphoneReady: boolean;
  overlayRunning: boolean;
  settings: AppSettings;
  models: ModelOption[];
  history: DictationEntry[];
}

export const MOONSHINE_MODELS: Omit<ModelOption, "downloaded" | "downloadProgress" | "isDownloading">[] = [
  {
    id: "tiny",
    accuracyLabel: "Low",
    sizeLabel: "Tiny",
    modelName: "tiny-streaming-en",
    modelArch: 2,
    downloadBytes: 51_131_795,
    summary: "48.8 MB · Instant start, lightest on CPU & battery",
  },
  {
    id: "small",
    accuracyLabel: "Medium",
    sizeLabel: "Small",
    modelName: "small-streaming-en",
    modelArch: 4,
    downloadBytes: 164_689_974,
    summary: "157.1 MB · Great accuracy and fast response",
    recommended: true,
  },
  {
    id: "medium",
    accuracyLabel: "High",
    sizeLabel: "Medium",
    modelName: "medium-streaming-en",
    modelArch: 5,
    downloadBytes: 303_329_727,
    summary: "289.3 MB · Best accuracy for complex phrasing",
  },
];

export function formatBytes(bytes: number): string {
  if (bytes >= 1_048_576) {
    return `${(bytes / 1_048_576).toFixed(1)} MB`;
  }
  return `${Math.round(bytes / 1024)} KB`;
}

export function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 45) return "Just now";
  if (diffSec < 3600) return `${Math.round(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.round(diffSec / 3600)}h ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}
