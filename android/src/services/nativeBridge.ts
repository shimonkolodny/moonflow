import {NativeEventEmitter, NativeModules, PermissionsAndroid, Platform} from 'react-native';
import type {AppSettings, AppSnapshot, HealthCheckResult, ModelTierId} from '../types';

interface WhisprGoNativeModule {
  getSnapshot(): Promise<AppSnapshot>;
  updateSettings(patchJson: string): Promise<AppSnapshot>;
  downloadModel(modelId: string): Promise<void>;
  deleteModel(modelId: string): Promise<AppSnapshot>;
  selectModel(modelId: string): Promise<AppSnapshot>;
  startOverlay(): Promise<void>;
  stopOverlay(): Promise<void>;
  openOverlayPermissionSettings(): Promise<void>;
  openAccessibilitySettings(): Promise<void>;
  copyText(text: string): Promise<void>;
  deleteHistoryItem(id: string): Promise<AppSnapshot>;
  clearHistory(): Promise<AppSnapshot>;
  testCleanupWorker(url: string, apiKey: string): Promise<HealthCheckResult>;
  addListener(eventName: string): void;
  removeListeners(count: number): void;
}

const native = NativeModules.WhisprGoModule as WhisprGoNativeModule | undefined;
const emitter = native ? new NativeEventEmitter(native) : null;

export const WhisprGoBridge = {
  subscribe(listener: (snapshot: AppSnapshot) => void): () => void {
    if (!emitter) {
      return () => undefined;
    }
    const sub = emitter.addListener('WhisprGoStateChanged', (snapshot: AppSnapshot) => {
      listener(snapshot);
    });
    return () => sub.remove();
  },

  async getSnapshot(): Promise<AppSnapshot | null> {
    if (!native) return null;
    return native.getSnapshot();
  },

  async requestMicrophonePermission(): Promise<boolean> {
    if (Platform.OS !== 'android') return false;
    const result = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
      {
        title: 'Microphone access',
        message: 'WhisprGo records your speech locally with Moonshine v2 to dictate text.',
        buttonPositive: 'Allow',
        buttonNegative: 'Cancel',
      },
    );
    return result === PermissionsAndroid.RESULTS.GRANTED;
  },

  async updateSettings(patch: Partial<AppSettings>): Promise<AppSnapshot | null> {
    if (!native) return null;
    return native.updateSettings(JSON.stringify(patch));
  },

  async downloadModel(modelId: ModelTierId): Promise<void> {
    if (!native) return;
    await native.downloadModel(modelId);
  },

  async deleteModel(modelId: ModelTierId): Promise<AppSnapshot | null> {
    if (!native) return null;
    return native.deleteModel(modelId);
  },

  async selectModel(modelId: ModelTierId): Promise<AppSnapshot | null> {
    if (!native) return null;
    return native.selectModel(modelId);
  },

  async startOverlay(): Promise<void> {
    if (!native) return;
    await native.startOverlay();
  },

  async stopOverlay(): Promise<void> {
    if (!native) return;
    await native.stopOverlay();
  },

  async openOverlayPermissionSettings(): Promise<void> {
    if (!native) return;
    await native.openOverlayPermissionSettings();
  },

  async openAccessibilitySettings(): Promise<void> {
    if (!native) return;
    await native.openAccessibilitySettings();
  },

  async copyText(text: string): Promise<void> {
    if (!native) return;
    await native.copyText(text);
  },

  async deleteHistoryItem(id: string): Promise<AppSnapshot | null> {
    if (!native) return null;
    return native.deleteHistoryItem(id);
  },

  async clearHistory(): Promise<AppSnapshot | null> {
    if (!native) return null;
    return native.clearHistory();
  },

  async testCleanupWorker(url: string, apiKey: string): Promise<HealthCheckResult> {
    if (!native) {
      return {ok: false, error: 'Native module unavailable.'};
    }
    return native.testCleanupWorker(url, apiKey);
  },
};
