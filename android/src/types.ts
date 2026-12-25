export type ModelTierId = 'tiny' | 'small' | 'medium';
export type CleanupTone = 'neutral' | 'casual' | 'formal' | 'concise';
export type TriggerMode = 'hold' | 'toggle';
export type ThemeMode = 'system' | 'light' | 'dark';

export interface ModelState {
  id: ModelTierId;
  accuracyLabel: string;
  sizeLabel: string;
  modelName: string;
  modelArch: number;
  downloadBytes: number;
  summary: string;
  recommended: boolean;
  downloaded: boolean;
  downloadProgress: number;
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
}

export interface PermissionsState {
  microphone: boolean;
  overlay: boolean;
  accessibility: boolean;
}

export interface AppSnapshot {
  phase: 'idle' | 'listening' | 'transcribing' | 'cleaning' | 'pasting' | 'error';
  statusMessage: string;
  overlayRunning: boolean;
  permissions: PermissionsState;
  settings: AppSettings;
  models: ModelState[];
  history: DictationEntry[];
}

export interface HealthCheckResult {
  ok: boolean;
  model?: string;
  reasoningEffort?: string;
  latencyMs?: number;
  error?: string;
}

export const MOONSHINE_MODELS: Omit<ModelState, 'downloaded' | 'downloadProgress' | 'isDownloading'>[] = [
  {
    id: 'tiny',
    accuracyLabel: 'Low',
    sizeLabel: 'Tiny',
    modelName: 'tiny-streaming-en',
    modelArch: 2,
    downloadBytes: 51131795,
    summary: '48.8 MB · Instant start, lightest on battery',
    recommended: false,
  },
  {
    id: 'small',
    accuracyLabel: 'Medium',
    sizeLabel: 'Small',
    modelName: 'small-streaming-en',
    modelArch: 4,
    downloadBytes: 164689974,
    summary: '157.1 MB · Balanced speed and accuracy',
    recommended: true,
  },
  {
    id: 'medium',
    accuracyLabel: 'High',
    sizeLabel: 'Medium',
    modelName: 'medium-streaming-en',
    modelArch: 5,
    downloadBytes: 303329727,
    summary: '289.3 MB · Best accuracy on-device',
    recommended: false,
  },
];

export function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 45) return 'Just now';
  if (diffSec < 3600) return `${Math.round(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.round(diffSec / 3600)}h ago`;
  return new Date(iso).toLocaleDateString(undefined, {month: 'short', day: 'numeric'});
}
