import React, {useMemo, useState} from 'react';
import {Pressable, ScrollView, StyleSheet, Text, TextInput, View} from 'react-native';
import type {Palette} from '../theme';
import type {DictationEntry} from '../types';
import {formatRelativeTime} from '../types';

interface HistoryScreenProps {
  history: DictationEntry[];
  palette: Palette;
  onCopy: (text: string) => void;
  onDelete: (id: string) => void;
  onClearAll: () => void;
}

export const HistoryScreen: React.FC<HistoryScreenProps> = ({
  history,
  palette,
  onCopy,
  onDelete,
  onClearAll,
}) => {
  const [query, setQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return history;
    return history.filter(
      item =>
        item.cleanedText.toLowerCase().includes(q) ||
        item.rawText.toLowerCase().includes(q),
    );
  }, [history, query]);

  const handleCopy = (item: DictationEntry) => {
    onCopy(item.cleanedText);
    setCopiedId(item.id);
    setTimeout(() => setCopiedId(prev => (prev === item.id ? null : prev)), 1400);
  };

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <View>
          <Text style={[styles.title, {color: palette.ink}]}>History</Text>
          <Text style={[styles.subtitle, {color: palette.inkMuted}]}>
            Saved locally on your phone.
          </Text>
        </View>
        {history.length > 0 && (
          <Pressable
            onPress={onClearAll}
            style={[styles.clearBtn, {borderColor: palette.borderStrong}]}>
            <Text style={[styles.clearText, {color: palette.ink}]}>Clear</Text>
          </Pressable>
        )}
      </View>

      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder="Search dictations…"
        placeholderTextColor={palette.inkSubtle}
        style={[
          styles.search,
          {
            backgroundColor: palette.surface,
            borderColor: palette.border,
            color: palette.ink,
          },
        ]}
      />

      {filtered.length === 0 ? (
        <View
          style={[
            styles.emptyCard,
            {backgroundColor: palette.surface, borderColor: palette.borderStrong},
          ]}>
          <Text style={[styles.emptyTitle, {color: palette.ink}]}>
            {history.length === 0 ? 'No history yet' : 'No matches'}
          </Text>
        </View>
      ) : (
        filtered.map(item => (
          <View
            key={item.id}
            style={[
              styles.card,
              {backgroundColor: palette.surface, borderColor: palette.border},
            ]}>
            <Text style={[styles.text, {color: palette.ink}]}>{item.cleanedText}</Text>
            {item.rawText !== item.cleanedText && (
              <Text style={[styles.raw, {color: palette.inkSubtle}]}>Raw: {item.rawText}</Text>
            )}
            <View style={styles.meta}>
              <Text style={[styles.metaText, {color: palette.inkSubtle}]}>
                {formatRelativeTime(item.timestamp)} · {item.model}
                {item.cleanupLatencyMs > 0 ? ` · ${item.cleanupLatencyMs} ms` : ''}
              </Text>
              <View style={styles.actions}>
                <Pressable onPress={() => handleCopy(item)}>
                  <Text
                    style={[
                      styles.actionText,
                      {color: copiedId === item.id ? palette.ok : palette.ink},
                    ]}>
                    {copiedId === item.id ? 'Copied' : 'Copy'}
                  </Text>
                </Pressable>
                <Pressable onPress={() => onDelete(item.id)}>
                  <Text style={[styles.actionText, {color: palette.inkMuted}]}>Delete</Text>
                </Pressable>
              </View>
            </View>
          </View>
        ))
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  content: {padding: 20, gap: 14, paddingBottom: 36},
  header: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'},
  title: {fontSize: 26, fontWeight: '600', letterSpacing: -0.6},
  subtitle: {fontSize: 13.5},
  clearBtn: {borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 6},
  clearText: {fontSize: 12.5, fontWeight: '500'},
  search: {borderWidth: 1, borderRadius: 11, paddingHorizontal: 13, paddingVertical: 10, fontSize: 14},
  emptyCard: {borderWidth: 1, borderStyle: 'dashed', borderRadius: 14, padding: 28, alignItems: 'center'},
  emptyTitle: {fontSize: 14, fontWeight: '500'},
  card: {borderWidth: 1, borderRadius: 14, padding: 14, gap: 8},
  text: {fontSize: 14.5, lineHeight: 21},
  raw: {fontSize: 12.5},
  meta: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'},
  metaText: {fontSize: 12},
  actions: {flexDirection: 'row', gap: 14},
  actionText: {fontSize: 12.5, fontWeight: '600'},
});
