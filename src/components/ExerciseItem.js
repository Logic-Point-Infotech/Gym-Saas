// src/components/ExerciseItem.js
import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import theme from '../constants/theme';

const ExerciseItem = ({ exercise, isDone, onToggle, onInspect }) => {
  return (
    <View style={[styles.container, { borderBottomColor: theme.border }]}>
      <TouchableOpacity
        style={styles.content}
        activeOpacity={0.75}
        onPress={onInspect}
        disabled={!onInspect}
      >
        <View style={styles.titleRow}>
          <Text style={[styles.name, { color: theme.heading }]} numberOfLines={2}>
            {exercise.name}
          </Text>
          {onInspect && (
            <View style={[styles.guidePill, { backgroundColor: theme.primary + '1A', borderColor: theme.primary + '55' }]}>
              <Icon name="play-circle-outline" size={12} color={theme.primary} />
              <Text style={[styles.guideText, { color: theme.primary }]}>Guide</Text>
            </View>
          )}
        </View>
        <Text style={[styles.info, { color: theme.textSecondary }]}>
          {exercise.muscle_group ? `${exercise.muscle_group} • ` : ''}
          {exercise.sets} x {exercise.reps}
          {exercise.rest_seconds ? ` • ${exercise.rest_seconds}s rest` : ''}
        </Text>
        {(exercise.notes || exercise.instructions) ? (
          <Text style={[styles.notes, { color: theme.textPrimary }]} numberOfLines={2}>
            {exercise.notes || exercise.instructions}
          </Text>
        ) : null}
      </TouchableOpacity>

      <TouchableOpacity
        onPress={onToggle}
        style={[
          styles.checkBtn,
          { backgroundColor: isDone ? theme.success : theme.border }
        ]}
      >
        <Icon name="check" size={20} color={isDone ? '#fff' : theme.muted} />
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  content: { flex: 1, minWidth: 0 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  name: { fontSize: 15.5, fontWeight: 'bold', flexShrink: 1 },
  guidePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 10,
    borderWidth: 1,
  },
  guideText: { fontSize: 10, fontWeight: '700' },
  info: { fontSize: 12, marginTop: 4, textTransform: 'uppercase' },
  notes: { fontSize: 12, marginTop: 4, fontStyle: 'italic' },
  checkBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 12,
    flexShrink: 0,
  },
});

export default ExerciseItem;
