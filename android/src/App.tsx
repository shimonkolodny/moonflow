import React, {useEffect, useState} from 'react';
import {
  AppState,
  Pressable,
  SafeAreaView,
  StatusBar,
  StyleSheet,
  Text,
  useColorScheme,
  View,
} from 'react-native';
import {HomeScreen} from './components/HomeScreen';
import {HistoryScreen} from './components/HistoryScreen';
import {SettingsScreen} from './components/SettingsScreen';
import {MoonflowBridge} from './services/nativeBridge';
import {DARK_PALETTE, LIGHT_PALETTE} from './theme';
import {MOONSHINE_MODELS, type AppSettings, type AppSnapshot, type ModelTierId} from './types';

type Tab = 'home' | 'history' | 'settings';

const FALLBACK_SNAPSHOT: AppSnapshot = {
  phase: 'idle',
  statusMessage: 'Ready',
  overlayRunning: false,
  permissions: {microphone: false, overlay: false, accessibility: false},
  settings: {
    selectedModel: 'small',
    cleanupEnabled: true,
    cleanupWorkerUrl: 'https://moonflow-cleanup.shimonkolodny.workers.dev',
    cleanupApiKey: '',
    cleanupTone: 'neutral',
    triggerMode: 'hold',
    dictionary: ['Moonflow', 'Moonshine', 'Cloudflare'],
    theme: 'system',
  },
  models: MOONSHINE_MODELS.map(m => ({
    ...m,
    downloaded: false,
    downloadProgress: 0,
    isDownloading: false,
  })),
  history: [],
};

export const App: React.FC = () => {
  const systemScheme = useColorScheme();
  const [tab, setTab] = useState<Tab>('home');
  const [snapshot, setSnapshot] = useState<AppSnapshot>(FALLBACK_SNAPSHOT);

  const refresh = async () => {
    const next = await MoonflowBridge.getSnapshot();
    if (next) setSnapshot(next);
  };

  useEffect(() => {
    refresh();
    const unsub = MoonflowBridge.subscribe(next => setSnapshot(next));
    const appSub = AppState.addEventListener('change', state => {
      if (state === 'active') refresh();
    });
    return () => {
      unsub();
      appSub.remove();
    };
  }, []);

  const isDark =
    snapshot.settings.theme === 'dark' ||
    (snapshot.settings.theme === 'system' && systemScheme === 'dark');
  const palette = isDark ? DARK_PALETTE : LIGHT_PALETTE;

  const handleUpdateSettings = async (patch: Partial<AppSettings>) => {
    const next = await MoonflowBridge.updateSettings(patch);
    if (next) setSnapshot(next);
  };

  const handleSelectModel = async (id: ModelTierId) => {
    const next = await MoonflowBridge.selectModel(id);
    if (next) setSnapshot(next);
  };

  const handleDeleteModel = async (id: ModelTierId) => {
    const next = await MoonflowBridge.deleteModel(id);
    if (next) setSnapshot(next);
  };

  const handleToggleOverlay = async () => {
    if (snapshot.overlayRunning) {
      await MoonflowBridge.stopOverlay();
    } else {
      await MoonflowBridge.startOverlay();
    }
    refresh();
  };

  return (
    <SafeAreaView style={[styles.safe, {backgroundColor: palette.bg}]}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={palette.bg}
      />

      <View style={styles.body}>
        {tab === 'home' && (
          <HomeScreen
            snapshot={snapshot}
            palette={palette}
            onRequestMic={async () => {
              await MoonflowBridge.requestMicrophonePermission();
              refresh();
            }}
            onOpenOverlaySettings={() => MoonflowBridge.openOverlayPermissionSettings()}
            onOpenAccessibilitySettings={() => MoonflowBridge.openAccessibilitySettings()}
            onToggleOverlay={handleToggleOverlay}
            onCopy={text => MoonflowBridge.copyText(text)}
            onOpenSettings={() => setTab('settings')}
          />
        )}
        {tab === 'history' && (
          <HistoryScreen
            history={snapshot.history}
            palette={palette}
            onCopy={text => MoonflowBridge.copyText(text)}
            onDelete={async id => {
              const next = await MoonflowBridge.deleteHistoryItem(id);
              if (next) setSnapshot(next);
            }}
            onClearAll={async () => {
              const next = await MoonflowBridge.clearHistory();
              if (next) setSnapshot(next);
            }}
          />
        )}
        {tab === 'settings' && (
          <SettingsScreen
            snapshot={snapshot}
            palette={palette}
            onUpdateSettings={handleUpdateSettings}
            onDownloadModel={id => MoonflowBridge.downloadModel(id)}
            onDeleteModel={handleDeleteModel}
            onSelectModel={handleSelectModel}
            onTestWorker={(url, apiKey) => MoonflowBridge.testCleanupWorker(url, apiKey)}
          />
        )}
      </View>

      <View
        style={[
          styles.tabBar,
          {backgroundColor: palette.surface, borderTopColor: palette.border},
        ]}>
        {(['home', 'history', 'settings'] as Tab[]).map(item => {
          const active = tab === item;
          return (
            <Pressable
              key={item}
              onPress={() => setTab(item)}
              style={[
                styles.tabBtn,
                active && {backgroundColor: palette.surfaceMuted},
              ]}>
              <Text
                style={[
                  styles.tabText,
                  {color: active ? palette.ink : palette.inkMuted},
                ]}>
                {item[0].toUpperCase() + item.slice(1)}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: {flex: 1},
  body: {flex: 1},
  tabBar: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 8,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  tabText: {fontSize: 13.5, fontWeight: '600'},
});
