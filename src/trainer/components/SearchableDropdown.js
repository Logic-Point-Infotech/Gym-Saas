// src/trainer/components/SearchableDropdown.js
// Combined text input + live inline autocomplete suggestions + full searchable dropdown modal.
import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Modal,
  FlatList,
  Image,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { colors } from '../theme/colors';

export default function SearchableDropdown({
  value = '',
  onChangeText,
  onSelect,
  options = [],
  placeholder = 'Type or select...',
  modalTitle = 'Select Option',
  loading = false,
  compact = false,
  containerStyle,
  filterLabel,
  keyboardType = 'default',
  onOpen,
  onSearchChange,
}) {
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  const [query, setQuery] = useState('');

  const normalizedOptions = useMemo(() => {
    return (Array.isArray(options) ? options : []).map((opt) =>
      typeof opt === 'string' ? { label: opt, value: opt } : opt
    );
  }, [options]);

  const inlineSuggestions = useMemo(() => {
    const q = String(value || '').trim().toLowerCase();
    if (!q || !focused) return [];
    return normalizedOptions
      .filter(
        (o) =>
          String(o.label || '').toLowerCase().includes(q) ||
          String(o.subtitle || '').toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [normalizedOptions, value, focused]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return normalizedOptions;
    return normalizedOptions.filter(
      (o) =>
        String(o.label || '').toLowerCase().includes(q) ||
        String(o.subtitle || '').toLowerCase().includes(q)
    );
  }, [normalizedOptions, query]);

  const handleOpen = () => {
    setFocused(false);
    setQuery(value || '');
    setOpen(true);
    if (onOpen) onOpen();
  };

  const handleInlineText = (txt) => {
    if (onChangeText) onChangeText(txt);
    if (onSearchChange) onSearchChange(txt);
  };

  const handleQueryChange = (txt) => {
    setQuery(txt);
    if (onSearchChange) onSearchChange(txt);
  };

  const handlePick = (item) => {
    if (onSelect) {
      onSelect(item);
    } else if (onChangeText) {
      onChangeText(item.value ?? item.label);
    }
    setFocused(false);
    setOpen(false);
  };

  return (
    <View style={[styles.outer, containerStyle]}>
      <View style={[styles.wrap, compact && styles.wrapCompact]}>
        <TextInput
          style={[styles.input, compact && styles.inputCompact]}
          placeholder={placeholder}
          placeholderTextColor={colors.textMuted}
          value={value}
          onChangeText={handleInlineText}
          keyboardType={keyboardType}
          onFocus={() => {
            setFocused(true);
            if (onOpen) onOpen();
          }}
          onBlur={() => setTimeout(() => setFocused(false), 180)}
        />
        <TouchableOpacity
          style={styles.chevronBtn}
          onPress={handleOpen}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Ionicons name="chevron-down" size={18} color={colors.accent} />
        </TouchableOpacity>
      </View>

      {/* Live Inline Autocomplete Suggestions directly below input */}
      {inlineSuggestions.length > 0 && (
        <View style={styles.inlineBox}>
          {inlineSuggestions.map((item, idx) => (
            <TouchableOpacity
              key={String(item.id || item.value || idx)}
              style={[
                styles.inlineRow,
                idx === inlineSuggestions.length - 1 && { borderBottomWidth: 0 },
              ]}
              onPress={() => handlePick(item)}
            >
              {item.image ? (
                <Image source={{ uri: item.image }} style={styles.inlineThumb} resizeMode="cover" />
              ) : null}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.inlineLabel} numberOfLines={1}>{item.label}</Text>
                {item.subtitle ? (
                  <Text style={styles.inlineSub} numberOfLines={1}>{item.subtitle}</Text>
                ) : null}
              </View>
              <Ionicons name="return-down-back-outline" size={14} color={colors.textMuted} />
            </TouchableOpacity>
          ))}
        </View>
      )}

      {/* Full Searchable Modal Dropdown */}
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <View style={styles.backdrop}>
          <TouchableOpacity style={{ flex: 1 }} activeOpacity={1} onPress={() => setOpen(false)} />
          <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
            <View style={styles.handle} />

            <View style={styles.header}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.title} numberOfLines={1}>{modalTitle}</Text>
                {filterLabel ? (
                  <Text style={styles.filterBadge} numberOfLines={1}>{filterLabel}</Text>
                ) : null}
              </View>
              <TouchableOpacity style={styles.closeBtn} onPress={() => setOpen(false)}>
                <Ionicons name="close" size={20} color={colors.heading} />
              </TouchableOpacity>
            </View>

            <View style={styles.searchRow}>
              <Ionicons name="search-outline" size={16} color={colors.textMuted} />
              <TextInput
                style={styles.searchInput}
                placeholder="Type to filter or add custom..."
                placeholderTextColor={colors.textMuted}
                value={query}
                onChangeText={handleQueryChange}
                autoCorrect={false}
              />
              {query.length > 0 && (
                <TouchableOpacity onPress={() => handleQueryChange('')}>
                  <Ionicons name="close-circle" size={16} color={colors.textMuted} />
                </TouchableOpacity>
              )}
            </View>

            {query.trim().length > 0 && (
              <TouchableOpacity
                style={styles.useCustomBtn}
                onPress={() => {
                  const customVal = query.trim();
                  if (onSelect) onSelect({ label: customVal, value: customVal, custom: true });
                  else if (onChangeText) onChangeText(customVal);
                  setOpen(false);
                }}
              >
                <Ionicons name="add-circle-outline" size={16} color={colors.accent} />
                <Text style={styles.useCustomText} numberOfLines={1}>
                  Use "{query.trim()}"
                </Text>
              </TouchableOpacity>
            )}

            {loading ? (
              <ActivityIndicator color={colors.accent} style={{ marginVertical: 24 }} />
            ) : (
              <FlatList
                data={filtered}
                keyExtractor={(item, idx) => String(item.id || item.value || idx)}
                keyboardShouldPersistTaps="handled"
                style={{ maxHeight: 340 }}
                ListEmptyComponent={() => (
                  <Text style={styles.emptyText}>No matching options found. Tap "Use" above to keep custom text.</Text>
                )}
                renderItem={({ item }) => (
                  <TouchableOpacity style={styles.optionRow} onPress={() => handlePick(item)}>
                    {item.image ? (
                      <Image source={{ uri: item.image }} style={styles.thumb} resizeMode="cover" />
                    ) : null}
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.optionLabel} numberOfLines={1}>{item.label}</Text>
                      {item.subtitle ? (
                        <Text style={styles.optionSub} numberOfLines={1}>{item.subtitle}</Text>
                      ) : null}
                    </View>
                    <Ionicons name="chevron-forward" size={15} color={colors.textMuted} />
                  </TouchableOpacity>
                )}
              />
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    marginBottom: 8,
  },
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 44,
    backgroundColor: colors.background,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    paddingRight: 8,
  },
  wrapCompact: {
    height: 40,
    backgroundColor: colors.surface,
    borderRadius: 8,
  },
  input: {
    flex: 1,
    height: '100%',
    paddingHorizontal: 12,
    color: colors.heading,
    fontSize: 14,
  },
  inputCompact: {
    paddingHorizontal: 10,
    fontSize: 13,
  },
  chevronBtn: {
    padding: 4,
    justifyContent: 'center',
    alignItems: 'center',
  },
  inlineBox: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.accent + '66',
    borderRadius: 10,
    marginTop: 4,
    overflow: 'hidden',
  },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  inlineThumb: {
    width: 30,
    height: 30,
    borderRadius: 6,
    backgroundColor: colors.background,
  },
  inlineLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.heading,
  },
  inlineSub: {
    fontSize: 10.5,
    color: colors.textSecondary,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.68)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    borderBottomWidth: 0,
    paddingHorizontal: 16,
    paddingTop: 8,
    maxHeight: '78%',
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    alignSelf: 'center',
    marginBottom: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    gap: 10,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.heading,
  },
  filterBadge: {
    fontSize: 11.5,
    fontWeight: '600',
    color: colors.accent,
    marginTop: 2,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.background,
    justifyContent: 'center',
    alignItems: 'center',
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.background,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    height: 42,
    marginBottom: 8,
  },
  searchInput: {
    flex: 1,
    color: colors.heading,
    fontSize: 13.5,
    padding: 0,
  },
  useCustomBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: colors.accent + '1A',
    marginBottom: 8,
  },
  useCustomText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '600',
    color: colors.accent,
  },
  emptyText: {
    textAlign: 'center',
    color: colors.textMuted,
    fontSize: 12.5,
    paddingVertical: 24,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  thumb: {
    width: 42,
    height: 42,
    borderRadius: 8,
    backgroundColor: colors.background,
  },
  optionLabel: {
    fontSize: 13.5,
    fontWeight: '600',
    color: colors.heading,
  },
  optionSub: {
    fontSize: 11.5,
    color: colors.textSecondary,
    marginTop: 2,
  },
});
