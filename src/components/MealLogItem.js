// src/components/MealLogItem.js
import React, { useState } from 'react';
import { View, Text, StyleSheet, Image } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import theme, { SIZES } from '../constants/theme';
import { safeFormatFoods } from '../utils/helpers';

const MealLogItem = ({ meal }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const hasImage = Boolean(meal?.image_url) && !imgFailed && !String(meal.image_url).includes('via.placeholder.com');

  const loggedDate = meal?.logged_at ? new Date(meal.logged_at) : null;
  const timeText =
    loggedDate && !Number.isNaN(loggedDate.getTime())
      ? loggedDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      : '';

  return (
    <View style={[styles.container, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      {hasImage ? (
        <Image
          source={{ uri: meal.image_url }}
          style={[styles.image, { backgroundColor: theme.background }]}
          onError={() => setImgFailed(true)}
        />
      ) : (
        <View style={[styles.image, styles.fallbackImage, { backgroundColor: theme.background, borderColor: theme.border }]}>
          <MaterialCommunityIcons name="silverware-fork-knife" size={26} color={theme.primary} />
        </View>
      )}
      <View style={styles.content}>
        <View style={styles.header}>
          <Text style={[styles.type, { color: theme.primary }]}>{meal.meal_type}</Text>
          <Text style={[styles.time, { color: theme.textSecondary }]}>{timeText}</Text>
        </View>
        <Text style={[styles.foods, { color: theme.heading }]} numberOfLines={1}>
          {safeFormatFoods(meal.detected_foods)}
        </Text>
        <View style={styles.macroRow}>
          <Text style={[styles.macro, { color: theme.textSecondary }]}>P: {meal.total_protein ?? 0}g  </Text>
          <Text style={[styles.macro, { color: theme.textSecondary }]}>C: {meal.total_carbs ?? 0}g  </Text>
          <Text style={[styles.macro, { color: theme.textSecondary }]}>F: {meal.total_fat ?? 0}g</Text>
        </View>
      </View>
      <View style={styles.calorieBox}>
        <Text style={[styles.calories, { color: theme.primary }]}>{meal.total_calories ?? 0}</Text>
        <Text style={[styles.unit, { color: theme.textSecondary }]}>kcal</Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    padding: 12,
    borderRadius: SIZES.radius,
    marginBottom: 12,
    borderWidth: 1,
    alignItems: 'center',
  },
  image: { width: 60, height: 60, borderRadius: 10 },
  fallbackImage: { justifyContent: 'center', alignItems: 'center', borderWidth: 1 },
  content: { flex: 1, marginLeft: 16 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  type: { fontSize: 10, fontWeight: 'bold', textTransform: 'uppercase' },
  time: { fontSize: 10 },
  foods: { fontSize: 15, fontWeight: 'bold', marginVertical: 4 },
  macroRow: { flexDirection: 'row' },
  macro: { fontSize: 10, fontWeight: '600' },
  calorieBox: { alignItems: 'flex-end', marginLeft: 8 },
  calories: { fontSize: 18, fontWeight: 'bold' },
  unit: { fontSize: 10, marginTop: -2 },
});

export default MealLogItem;
