import React, {useState} from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import type {Palette} from '../theme';
import type {
  AppSettings,
  AppSnapshot,
  CleanupTone,
  HealthCheckResult,
  ModelTierId,
  ThemeMode,
  TriggerMode,
} from '../types';

interface SettingsScreenProps {
  snapshot: AppSnapshot;
  palette: Palette;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onDownloadModel: (id: ModelTierId) => void;
  onDeleteModel: (id: ModelTierId) => void;
  onSelectModel: (id: ModelTierId) => void;
  onTestWorker: (url: string, apiKey: string) => Promise<HealthCheckResult>;
}

const TONES: CleanupTone[] = ['neutral', 'casual', 'formal', 'concise'];
const THEMES: ThemeMode[] = ['system', 'light', 'dark'];

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  snapshot,
  palette,
  onUpdateSettings,
  onDownloadModel,
  onDeleteModel,
  onSelectModel,
  onTestWorker,
}) => {
  const {settings, models} = snapshot;
  const [newWord, setNewWord] = useState('');
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<HealthCheckResult | null>(null);

  const handleAddWord = () => {
    const trimmed = newWord.trim();
    if (!trimmed) return;
    if (!settings.dictionary.some(w => w.toLowerCase() === trimmed.toLowerCase())) {
      onUpdateSettings({dictionary: [...settings.dictionary, trimmed]});
    }
    setNewWord('');
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    const res = await onTestWorker(settings.cleanupWorkerUrl, settings.cleanupApiKey);
    setTestResult(res);
    setTesting(false);
  };

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <Text style={[styles.title, {color: palette.ink}]}>Settings</Text>
        <Text style={[styles.subtitle, {color: palette.inkMuted}]}>
          Choose your Moonshine v2 accuracy tier and Cloudflare cleanup endpoint.
        </Text>
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHead}>
          <Text style={[styles.sectionTitle, {color: palette.ink}]}>Speech model</Text>
          <Text style={[styles.sectionMeta, {color: palette.inkSubtle}]}>Moonshine v2</Text>
        </View>
        {models.map(model => {
          const isActive = settings.selectedModel === model.id;
          return (
            <Pressable
              key={model.id}
              onPress={() => model.downloaded && onSelectModel(model.id)}
              style={[
                styles.modelCard,
                {
                  backgroundColor: palette.surface,
                  borderColor: isActive ? palette.ink : palette.border,
                },
              ]}>
              <View style={styles.modelTop}>
                <View style={styles.modelInfo}>
                  <View style={styles.modelTitleRow}>
                    <Text style={[styles.modelTitle, {color: palette.ink}]}>
                      {model.accuracyLabel}
                    </Text>
                    <View style={[styles.tag, {backgroundColor: palette.surfaceMuted}]}>
                      <Text style={[styles.tagText, {color: palette.inkMuted}]}>
                        {model.sizeLabel}
                      </Text>
                    </View>
                    {model.bundled && (
                      <View style={[styles.tag, {backgroundColor: palette.surfaceMuted}]}>
                        <Text style={[styles.tagText, {color: palette.inkMuted}]}>Built-in</Text>
                      </View>
                    )}
                    {model.recommended && (
                      <View style={[styles.tag, {backgroundColor: palette.accentSoft}]}>
                        <Text style={[styles.tagText, {color: palette.accent}]}>Best</Text>
                      </View>
                    )}
                  </View>
                  <Text style={[styles.itemDesc, {color: palette.inkMuted}]}>{model.summary}</Text>
                </View>

                {model.isDownloading ? (
                  <Text style={[styles.progressPct, {color: palette.inkMuted}]}>
                    {Math.round(model.downloadProgress)}%
                  </Text>
                ) : model.downloaded ? (
                  <View style={styles.modelBtns}>
                    {isActive ? (
                      <Text style={[styles.activeLabel, {color: palette.ok}]}>Active</Text>
                    ) : (
                      <Pressable
                        onPress={() => onSelectModel(model.id)}
                        style={[styles.smallBtn, {borderColor: palette.borderStrong}]}>
                        <Text style={[styles.smallBtnText, {color: palette.ink}]}>Use</Text>
                      </Pressable>
                    )}
                    {!model.bundled && (
                      <Pressable onPress={() => onDeleteModel(model.id)} style={styles.delBtn}>
                        <Text style={[styles.delText, {color: palette.inkMuted}]}>Delete</Text>
                      </Pressable>
                    )}
                  </View>
                ) : (
                  <Pressable
                    onPress={() => onDownloadModel(model.id)}
                    style={[styles.dlBtn, {backgroundColor: palette.ink}]}>
                    <Text style={styles.dlBtnText}>Download</Text>
                  </Pressable>
                )}
              </View>
              {model.isDownloading && (
                <View style={[styles.progressTrack, {backgroundColor: palette.surfaceMuted}]}>
                  <View
                    style={[
                      styles.progressFill,
                      {
                        backgroundColor: palette.ink,
                        width: `${Math.max(4, model.downloadProgress)}%`,
                      },
                    ]}
                  />
                </View>
              )}
            </Pressable>
          );
        })}
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHead}>
          <Text style={[styles.sectionTitle, {color: palette.ink}]}>Text cleanup</Text>
          <Text style={[styles.sectionMeta, {color: palette.inkSubtle}]}>
            DeepSeek V4.1 Flash · Thinking off
          </Text>
        </View>
        <View
          style={[
            styles.panel,
            {backgroundColor: palette.surface, borderColor: palette.border},
          ]}>
          <View style={[styles.row, {borderBottomColor: palette.border, borderBottomWidth: StyleSheet.hairlineWidth}]}>
            <View style={styles.flex}>
              <Text style={[styles.itemLabel, {color: palette.ink}]}>Clean up dictation</Text>
              <Text style={[styles.itemDesc, {color: palette.inkMuted}]}>
                Strip filler words and polish punctuation before inserting.
              </Text>
            </View>
            <Switch
              value={settings.cleanupEnabled}
              onValueChange={val => onUpdateSettings({cleanupEnabled: val})}
            />
          </View>

          <View style={[styles.field, {borderBottomColor: palette.border, borderBottomWidth: StyleSheet.hairlineWidth}]}>
            <Text style={[styles.fieldLabel, {color: palette.ink}]}>Cloudflare Worker URL</Text>
            <View style={styles.inline}>
              <TextInput
                value={settings.cleanupWorkerUrl}
                onChangeText={text => onUpdateSettings({cleanupWorkerUrl: text})}
                placeholder="https://whisprgo-cleanup.example.workers.dev"
                placeholderTextColor={palette.inkSubtle}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                style={[
                  styles.input,
                  {
                    color: palette.ink,
                    backgroundColor: palette.bg,
                    borderColor: palette.borderStrong,
                  },
                ]}
              />
              <Pressable
                onPress={handleTest}
                disabled={testing}
                style={[styles.smallBtn, {borderColor: palette.borderStrong}]}>
                <Text style={[styles.smallBtnText, {color: palette.ink}]}>
                  {testing ? '…' : 'Test'}
                </Text>
              </Pressable>
            </View>
            {testResult && (
              <Text
                style={[
                  styles.hint,
                  {color: testResult.ok ? palette.ok : palette.err},
                ]}>
                {testResult.ok
                  ? `Connected · thinking ${testResult.reasoningEffort ?? 'none'} (${testResult.latencyMs ?? 0} ms)`
                  : `Failed: ${testResult.error}`}
              </Text>
            )}
          </View>

          <View style={[styles.field, {borderBottomColor: palette.border, borderBottomWidth: StyleSheet.hairlineWidth}]}>
            <Text style={[styles.fieldLabel, {color: palette.ink}]}>API Key (optional)</Text>
            <TextInput
              value={settings.cleanupApiKey}
              onChangeText={text => onUpdateSettings({cleanupApiKey: text})}
              placeholder="Bearer token if set on your Worker"
              placeholderTextColor={palette.inkSubtle}
              secureTextEntry
              autoCapitalize="none"
              style={[
                styles.input,
                {
                  color: palette.ink,
                  backgroundColor: palette.bg,
                  borderColor: palette.borderStrong,
                },
              ]}
            />
          </View>

          <View style={styles.field}>
            <Text style={[styles.fieldLabel, {color: palette.ink}]}>Style</Text>
            <View style={[styles.segmented, {backgroundColor: palette.surfaceMuted}]}>
              {TONES.map(tone => {
                const active = settings.cleanupTone === tone;
                return (
                  <Pressable
                    key={tone}
                    onPress={() => onUpdateSettings({cleanupTone: tone})}
                    style={[
                      styles.segBtn,
                      active && {backgroundColor: palette.surface},
                    ]}>
                    <Text
                      style={[
                        styles.segText,
                        {color: active ? palette.ink : palette.inkMuted},
                      ]}>
                      {tone[0].toUpperCase() + tone.slice(1)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, {color: palette.ink}]}>Floating button & look</Text>
        <View
          style={[
            styles.panel,
            {backgroundColor: palette.surface, borderColor: palette.border},
          ]}>
          <View style={[styles.row, {borderBottomColor: palette.border, borderBottomWidth: StyleSheet.hairlineWidth}]}>
            <Text style={[styles.itemLabel, {color: palette.ink}]}>Activation</Text>
            <View style={[styles.segmented, {backgroundColor: palette.surfaceMuted}]}>
              {(['hold', 'toggle'] as TriggerMode[]).map(mode => {
                const active = settings.triggerMode === mode;
                return (
                  <Pressable
                    key={mode}
                    onPress={() => onUpdateSettings({triggerMode: mode})}
                    style={[styles.segBtn, active && {backgroundColor: palette.surface}]}>
                    <Text style={[styles.segText, {color: active ? palette.ink : palette.inkMuted}]}>
                      {mode === 'hold' ? 'Hold' : 'Tap'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.row}>
            <Text style={[styles.itemLabel, {color: palette.ink}]}>Appearance</Text>
            <View style={[styles.segmented, {backgroundColor: palette.surfaceMuted}]}>
              {THEMES.map(theme => {
                const active = settings.theme === theme;
                return (
                  <Pressable
                    key={theme}
                    onPress={() => onUpdateSettings({theme})}
                    style={[styles.segBtn, active && {backgroundColor: palette.surface}]}>
                    <Text style={[styles.segText, {color: active ? palette.ink : palette.inkMuted}]}>
                      {theme[0].toUpperCase() + theme.slice(1)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, {color: palette.ink}]}>Dictionary</Text>
        <View
          style={[
            styles.panel,
            styles.dictPanel,
            {backgroundColor: palette.surface, borderColor: palette.border},
          ]}>
          <View style={styles.inline}>
            <TextInput
              value={newWord}
              onChangeText={setNewWord}
              onSubmitEditing={handleAddWord}
              placeholder="Add a name or term…"
              placeholderTextColor={palette.inkSubtle}
              style={[
                styles.input,
                {
                  color: palette.ink,
                  backgroundColor: palette.bg,
                  borderColor: palette.borderStrong,
                },
              ]}
            />
            <Pressable
              onPress={handleAddWord}
              style={[styles.smallBtn, {borderColor: palette.borderStrong}]}>
              <Text style={[styles.smallBtnText, {color: palette.ink}]}>Add</Text>
            </Pressable>
          </View>
          <View style={styles.chips}>
            {settings.dictionary.map(word => (
              <Pressable
                key={word}
                onPress={() =>
                  onUpdateSettings({
                    dictionary: settings.dictionary.filter(item => item !== word),
                  })
                }
                style={[
                  styles.chip,
                  {backgroundColor: palette.surfaceMuted, borderColor: palette.border},
                ]}>
                <Text style={[styles.chipText, {color: palette.ink}]}>{word} ×</Text>
              </Pressable>
            ))}
          </View>
        </View>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  content: {padding: 20, gap: 22, paddingBottom: 36},
  header: {gap: 4},
  title: {fontSize: 26, fontWeight: '600', letterSpacing: -0.6},
  subtitle: {fontSize: 13.5, lineHeight: 19},
  section: {gap: 10},
  sectionHead: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'},
  sectionTitle: {fontSize: 14, fontWeight: '600'},
  sectionMeta: {fontSize: 12},
  modelCard: {borderWidth: 1, borderRadius: 14, padding: 14, gap: 10},
  modelTop: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10},
  modelInfo: {flex: 1, gap: 4},
  modelTitleRow: {flexDirection: 'row', alignItems: 'center', gap: 7},
  modelTitle: {fontSize: 15, fontWeight: '600'},
  tag: {paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999},
  tagText: {fontSize: 11, fontWeight: '600'},
  itemDesc: {fontSize: 12.5},
  modelBtns: {flexDirection: 'row', alignItems: 'center', gap: 8},
  activeLabel: {fontSize: 12.5, fontWeight: '600'},
  delBtn: {paddingHorizontal: 4, paddingVertical: 6},
  delText: {fontSize: 12},
  dlBtn: {paddingHorizontal: 13, paddingVertical: 8, borderRadius: 8},
  dlBtnText: {color: '#FFFFFF', fontSize: 12.5, fontWeight: '600'},
  progressPct: {fontSize: 12.5, fontWeight: '600'},
  progressTrack: {height: 4, borderRadius: 2, overflow: 'hidden'},
  progressFill: {height: 4},
  panel: {borderWidth: 1, borderRadius: 14, paddingHorizontal: 14},
  dictPanel: {paddingVertical: 14, gap: 12},
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
    gap: 12,
  },
  flex: {flex: 1, gap: 2},
  itemLabel: {fontSize: 14, fontWeight: '500'},
  field: {paddingVertical: 13, gap: 8},
  fieldLabel: {fontSize: 12.5, fontWeight: '600'},
  inline: {flexDirection: 'row', alignItems: 'center', gap: 8},
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 11,
    paddingVertical: 8,
    fontSize: 13.5,
  },
  smallBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderRadius: 9,
  },
  smallBtnText: {fontSize: 12.5, fontWeight: '500'},
  hint: {fontSize: 12},
  segmented: {flexDirection: 'row', borderRadius: 9, padding: 3, gap: 2},
  segBtn: {paddingHorizontal: 11, paddingVertical: 6, borderRadius: 7},
  segText: {fontSize: 12, fontWeight: '600'},
  chips: {flexDirection: 'row', flexWrap: 'wrap', gap: 6},
  chip: {borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5},
  chipText: {fontSize: 12.5},
});
