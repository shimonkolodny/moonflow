import React, {useState} from 'react';
import {Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';
import type {Palette} from '../theme';
import type {AppSnapshot, DictationEntry} from '../types';
import {formatRelativeTime} from '../types';

interface HomeScreenProps {
  snapshot: AppSnapshot;
  palette: Palette;
  onRequestMic: () => void;
  onOpenOverlaySettings: () => void;
  onOpenAccessibilitySettings: () => void;
  onToggleOverlay: () => void;
  onCopy: (text: string) => void;
  onOpenSettings: () => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  snapshot,
  palette,
  onRequestMic,
  onOpenOverlaySettings,
  onOpenAccessibilitySettings,
  onToggleOverlay,
  onCopy,
  onOpenSettings,
}) => {
  const [showRawId, setShowRawId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const activeModel = snapshot.models.find(m => m.id === snapshot.settings.selectedModel);
  const allReady =
    snapshot.permissions.microphone &&
    snapshot.permissions.overlay &&
    snapshot.permissions.accessibility &&
    Boolean(activeModel?.downloaded);

  const handleCopy = (item: DictationEntry) => {
    onCopy(item.cleanedText);
    setCopiedId(item.id);
    setTimeout(() => setCopiedId(prev => (prev === item.id ? null : prev)), 1400);
  };

  const checklist = [
    {
      label: 'Microphone access',
      desc: 'Capture voice locally for Moonshine v2',
      done: snapshot.permissions.microphone,
      action: onRequestMic,
      cta: 'Allow',
    },
    {
      label: 'Floating button',
      desc: 'Display over other apps like Wispr Flow',
      done: snapshot.permissions.overlay,
      action: onOpenOverlaySettings,
      cta: 'Enable',
    },
    {
      label: 'Auto-insert text',
      desc: 'Paste finished text into any focused field',
      done: snapshot.permissions.accessibility,
      action: onOpenAccessibilitySettings,
      cta: 'Enable',
    },
    {
      label: 'Speech model',
      desc: activeModel
        ? `${activeModel.accuracyLabel} (${activeModel.sizeLabel}) · ${activeModel.modelName}`
        : 'Download a model in Settings',
      done: Boolean(activeModel?.downloaded),
      action: onOpenSettings,
      cta: 'Download',
    },
  ];

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <View style={styles.brandRow}>
          <View style={[styles.brandDot, {backgroundColor: palette.accent}]} />
          <Text style={[styles.title, {color: palette.ink}]}>WhisprGo</Text>
        </View>
        <Text style={[styles.subtitle, {color: palette.inkMuted}]}>
          Dictate in the background from any app. No live typing — finished text appears after cleanup.
        </Text>
      </View>

      <View
        style={[
          styles.heroCard,
          {backgroundColor: palette.surface, borderColor: palette.border},
        ]}>
        <Text style={[styles.kicker, {color: palette.inkSubtle}]}>FLOATING BUBBLE</Text>
        <Text style={[styles.heroTitle, {color: palette.ink}]}>
          {snapshot.overlayRunning ? 'Active over other apps' : 'Ready to float'}
        </Text>
        <Text style={[styles.heroDesc, {color: palette.inkMuted}]}>
          {snapshot.settings.triggerMode === 'hold'
            ? 'Hold the floating bubble while you speak, then release to polish and insert.'
            : 'Tap the floating bubble to start speaking, then tap again to polish and insert.'}
        </Text>
        <Pressable
          onPress={onToggleOverlay}
          disabled={!allReady && !snapshot.overlayRunning}
          style={({pressed}) => [
            styles.primaryBtn,
            {
              backgroundColor: snapshot.overlayRunning ? palette.accent : palette.ink,
              opacity: !allReady && !snapshot.overlayRunning ? 0.4 : pressed ? 0.88 : 1,
            },
          ]}>
          <Text style={styles.primaryBtnText}>
            {snapshot.overlayRunning ? 'Stop floating button' : 'Start floating button'}
          </Text>
        </Pressable>
      </View>

      {!allReady && (
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, {color: palette.ink}]}>Quick setup</Text>
          <View
            style={[
              styles.panel,
              {backgroundColor: palette.surface, borderColor: palette.border},
            ]}>
            {checklist.map((item, idx) => (
              <View
                key={item.label}
                style={[
                  styles.checkRow,
                  idx < checklist.length - 1 && {
                    borderBottomWidth: StyleSheet.hairlineWidth,
                    borderBottomColor: palette.border,
                  },
                ]}>
                <View style={styles.checkText}>
                  <Text style={[styles.itemLabel, {color: palette.ink}]}>{item.label}</Text>
                  <Text style={[styles.itemDesc, {color: palette.inkMuted}]}>{item.desc}</Text>
                </View>
                {item.done ? (
                  <Text style={[styles.doneTag, {color: palette.ok}]}>Ready</Text>
                ) : (
                  <Pressable
                    onPress={item.action}
                    style={[
                      styles.smallBtn,
                      {borderColor: palette.borderStrong, backgroundColor: palette.bg},
                    ]}>
                    <Text style={[styles.smallBtnText, {color: palette.ink}]}>{item.cta}</Text>
                  </Pressable>
                )}
              </View>
            ))}
          </View>
        </View>
      )}

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, {color: palette.ink}]}>Recent</Text>
        {snapshot.history.length === 0 ? (
          <View
            style={[
              styles.emptyCard,
              {backgroundColor: palette.surface, borderColor: palette.borderStrong},
            ]}>
            <Text style={[styles.itemLabel, {color: palette.ink}]}>No dictations yet</Text>
            <Text style={[styles.itemDesc, {color: palette.inkMuted, textAlign: 'center'}]}>
              Start the floating button and dictate in any app.
            </Text>
          </View>
        ) : (
          snapshot.history.slice(0, 4).map(item => {
            const rawShown = showRawId === item.id;
            return (
              <View
                key={item.id}
                style={[
                  styles.historyCard,
                  {backgroundColor: palette.surface, borderColor: palette.border},
                ]}>
                <Text style={[styles.historyText, {color: palette.ink}]}>
                  {rawShown ? item.rawText : item.cleanedText}
                </Text>
                <View style={styles.historyMeta}>
                  <Text style={[styles.itemDesc, {color: palette.inkSubtle}]}>
                    {formatRelativeTime(item.timestamp)} · {item.wasCleaned ? 'Cleaned' : 'Raw'}
                  </Text>
                  <View style={styles.rowActions}>
                    {item.rawText !== item.cleanedText && (
                      <Pressable
                        onPress={() => setShowRawId(rawShown ? null : item.id)}
                        style={styles.inlineBtn}>
                        <Text style={[styles.inlineBtnText, {color: palette.inkMuted}]}>
                          {rawShown ? 'Cleaned' : 'Raw'}
                        </Text>
                      </Pressable>
                    )}
                    <Pressable onPress={() => handleCopy(item)} style={styles.inlineBtn}>
                      <Text
                        style={[
                          styles.inlineBtnText,
                          {color: copiedId === item.id ? palette.ok : palette.ink},
                        ]}>
                        {copiedId === item.id ? 'Copied' : 'Copy'}
                      </Text>
                    </Pressable>
                  </View>
                </View>
              </View>
            );
          })
        )}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  content: {padding: 20, gap: 22, paddingBottom: 36},
  header: {gap: 6},
  brandRow: {flexDirection: 'row', alignItems: 'center', gap: 10},
  brandDot: {width: 14, height: 14, borderRadius: 7},
  title: {fontSize: 26, fontWeight: '600', letterSpacing: -0.6},
  subtitle: {fontSize: 14, lineHeight: 20},
  heroCard: {borderWidth: 1, borderRadius: 16, padding: 20, gap: 10},
  kicker: {fontSize: 11, fontWeight: '700', letterSpacing: 0.8},
  heroTitle: {fontSize: 19, fontWeight: '600', letterSpacing: -0.3},
  heroDesc: {fontSize: 13.5, lineHeight: 19},
  primaryBtn: {
    marginTop: 6,
    borderRadius: 999,
    paddingVertical: 13,
    alignItems: 'center',
  },
  primaryBtnText: {color: '#FFFFFF', fontSize: 14.5, fontWeight: '600'},
  section: {gap: 10},
  sectionTitle: {fontSize: 14, fontWeight: '600'},
  panel: {borderWidth: 1, borderRadius: 14, paddingHorizontal: 14},
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
    gap: 12,
  },
  checkText: {flex: 1, gap: 2},
  itemLabel: {fontSize: 14, fontWeight: '500'},
  itemDesc: {fontSize: 12.5},
  doneTag: {fontSize: 12.5, fontWeight: '600'},
  smallBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
    borderRadius: 8,
  },
  smallBtnText: {fontSize: 12.5, fontWeight: '500'},
  emptyCard: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: 14,
    padding: 24,
    alignItems: 'center',
    gap: 4,
  },
  historyCard: {borderWidth: 1, borderRadius: 14, padding: 14, gap: 10},
  historyText: {fontSize: 14.5, lineHeight: 21},
  historyMeta: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'},
  rowActions: {flexDirection: 'row', gap: 12},
  inlineBtn: {paddingVertical: 2},
  inlineBtnText: {fontSize: 12.5, fontWeight: '600'},
});
