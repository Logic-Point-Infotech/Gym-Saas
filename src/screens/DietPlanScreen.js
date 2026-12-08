import React, { useState, useEffect, useContext } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useTheme } from '../constants/ThemeContext';
import { getDietPlanApi } from '../api/dietApi';
import { SIZES } from '../constants/theme';
import { AuthContext } from '../context/AuthContext';
import client from '../api/client';

const DietPlanScreen = ({ navigation }) => {
  const { theme } = useTheme();
  const { user } = useContext(AuthContext);
  const clientId = user?.id;
  const isRecruited = !!user?.gym_id;

  const [dietPlan, setDietPlan] = useState(null);
  const [assignedTrainer, setAssignedTrainer] = useState(null);
  const [loading, setLoading] = useState(true);

  const [guidelines, setGuidelines] = useState([
    { id: 1, title: '3L Water Intake', sub: 'Stay hydrated throughout the day', icon: 'water-outline', checked: false },
    { id: 2, title: '7hr Quality Sleep', sub: 'Crucial for muscle recovery', icon: 'bed-outline', checked: false },
    { id: 3, title: 'Zero Sugar Policy', sub: 'Avoid processed sweeteners', icon: 'block-helper', checked: false },
    { id: 4, title: 'Post-meal Walk', sub: '10 min walk after dinner', icon: 'walk', checked: false },
  ]);

  const fetchData = async () => {
    if (!isRecruited) {
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      const res = await getDietPlanApi().catch(() => null);
      if (res && res.data) {
        setDietPlan(res.data);
      }

      if (clientId) {
        const trainerRes = await client.get(`/allocations/client/${clientId}`).catch(() => null);
        if (trainerRes?.data?.data) {
          setAssignedTrainer(trainerRes.data.data);
        }
      }
    } catch (err) {
      console.warn('[DietPlan Fetch Error]', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [clientId, isRecruited]);

  const toggleGuideline = (id) => {
    setGuidelines(guidelines.map(g => g.id === id ? { ...g, checked: !g.checked } : g));
  };

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  const meals = dietPlan?.meals || [];

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={styles.header}>
        <View style={styles.topRow}>
          <Text style={[styles.brandTitle, { color: theme.primary }]}>Diet Strategy</Text>
          {isRecruited && (
            <TouchableOpacity onPress={() => navigation.navigate('Trainer')}>
              <MaterialCommunityIcons name="account-tie" size={26} color={theme.primary} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {!isRecruited ? (
          <View style={[styles.lockedCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={[styles.lockIconBox, { backgroundColor: theme.primary + '1A', borderColor: theme.primary }]}>
              <MaterialCommunityIcons name="food-apple-outline" size={48} color={theme.primary} />
            </View>
            <Text style={[styles.lockedTitle, { color: theme.heading }]}>Join a gym to unlock your diet plan.</Text>
            <Text style={[styles.lockedSub, { color: theme.textSecondary }]}>
              Personalized diet plans and nutrition guidance from your gym will become available after joining a gym.
            </Text>
          </View>
        ) : (
          <>
            {/* Assigned By Banner */}
            <View style={[styles.assignedCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <View style={styles.assignedHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.labelCaps, { color: theme.textSecondary }]}>ASSIGNED NUTRITION COACH</Text>
                  <Text style={[styles.trainerName, { color: theme.heading }]}>
                    {assignedTrainer?.trainer_name || dietPlan?.trainer_name || 'Assigned Coach'}
                  </Text>
                </View>
                <View style={[styles.badge, { backgroundColor: theme.primary + '1A', borderColor: theme.primary }]}>
                  <MaterialCommunityIcons name="check-decagram" size={16} color={theme.primary} />
                  <Text style={[styles.badgeText, { color: theme.primary }]}>PERSONAL COACH</Text>
                </View>
              </View>
            </View>

            {/* Daily Guidelines Checklist */}
            <Text style={[styles.sectionTitle, { color: theme.heading }]}>Daily Nutrition Guidelines</Text>
            <View style={styles.guidelineGrid}>
              {guidelines.map(item => (
                <TouchableOpacity
                  key={item.id}
                  style={[
                    styles.guidelineCard,
                    { backgroundColor: theme.surface, borderColor: theme.border },
                    item.checked && { backgroundColor: theme.primary + '12', borderColor: theme.primary }
                  ]}
                  onPress={() => toggleGuideline(item.id)}
                >
                  <MaterialCommunityIcons
                    name={item.checked ? 'checkbox-marked-circle' : 'checkbox-blank-circle-outline'}
                    size={22}
                    color={item.checked ? theme.primary : theme.textSecondary}
                  />
                  <View style={styles.guidelineText}>
                    <Text style={[styles.guidelineTitle, { color: theme.heading }]}>{item.title}</Text>
                    <Text style={[styles.guidelineSub, { color: theme.textSecondary }]}>{item.sub}</Text>
                  </View>
                  <MaterialCommunityIcons name={item.icon} size={20} color={theme.secondary} />
                </TouchableOpacity>
              ))}
            </View>

            {/* Timed Meal Schedule */}
            <Text style={[styles.sectionTitle, { color: theme.heading, marginTop: 24 }]}>Assigned Meal Schedule</Text>

            <View style={styles.mealsList}>
              {meals.length > 0 ? (
                meals.map((m, idx) => (
                  <View key={m.id || idx} style={[styles.mealCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                    <View style={styles.mealHeader}>
                      <View style={styles.mealTitleRow}>
                        <View style={[styles.mealIconBox, { backgroundColor: theme.primary + '1A' }]}>
                          <MaterialCommunityIcons name="food-apple" size={24} color={theme.primary} />
                        </View>
                        <View>
                          <Text style={[styles.mealType, { color: theme.heading }]}>{m.meal_type}</Text>
                          <Text style={[styles.mealTime, { color: theme.textSecondary }]}>{m.time_slot}</Text>
                        </View>
                      </View>
                      <View style={[styles.kcalBadge, { backgroundColor: theme.border }]}>
                        <Text style={[styles.kcalText, { color: theme.primary }]}>{m.target_calories} kcal</Text>
                      </View>
                    </View>

                    <View style={styles.itemsList}>
                      {(m.items || []).map((food, fIdx) => (
                        <View key={fIdx} style={styles.foodItemRow}>
                          <MaterialCommunityIcons name="circle-medium" size={16} color={theme.primary} />
                          <Text style={[styles.foodItemText, { color: theme.textPrimary }]}>{food}</Text>
                        </View>
                      ))}
                    </View>
                  </View>
                ))
              ) : (
                <View style={[styles.mealCard, { backgroundColor: theme.surface, borderColor: theme.border, alignItems: 'center', padding: 24 }]}>
                  <MaterialCommunityIcons name="silverware-fork-knife" size={40} color={theme.textSecondary} />
                  <Text style={{ color: theme.heading, fontSize: 16, fontWeight: 'bold', marginTop: 10 }}>No Custom Diet Plan Assigned</Text>
                  <Text style={{ color: theme.textSecondary, fontSize: 13, textAlign: 'center', marginTop: 4 }}>
                    Ask your personal trainer to assign a customized nutrition plan to see your meal schedule here.
                  </Text>
                </View>
              )}
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: { paddingHorizontal: SIZES.padding, paddingTop: 60, paddingBottom: 12 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brandTitle: { fontSize: 20, fontWeight: 'bold' },
  content: { padding: SIZES.padding },
  lockedCard: { padding: 24, borderRadius: 24, borderWidth: 1, alignItems: 'center', marginTop: 20 },
  lockIconBox: { width: 80, height: 80, borderRadius: 40, borderWidth: 1, justifyContent: 'center', alignItems: 'center', marginBottom: 16 },
  lockedTitle: { fontSize: 18, fontWeight: 'bold', textAlign: 'center', marginBottom: 8 },
  lockedSub: { fontSize: 13, lineHeight: 20, textAlign: 'center', paddingHorizontal: 10 },
  assignedCard: { padding: 18, borderRadius: 20, borderWidth: 1, marginBottom: 24 },
  assignedHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  labelCaps: { fontSize: 10, fontWeight: 'bold', letterSpacing: 1 },
  trainerName: { fontSize: 18, fontWeight: 'bold', marginTop: 4 },
  badge: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10, borderWidth: 1, gap: 4 },
  badgeText: { fontSize: 10, fontWeight: 'bold' },
  sectionTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 14 },
  guidelineGrid: { gap: 10 },
  guidelineCard: { flexDirection: 'row', alignItems: 'center', padding: 15, borderRadius: 16, borderWidth: 1, gap: 12 },
  guidelineText: { flex: 1 },
  guidelineTitle: { fontSize: 15, fontWeight: 'bold' },
  guidelineSub: { fontSize: 12, marginTop: 2 },
  mealsList: { gap: 16, marginTop: 12 },
  mealCard: { padding: 18, borderRadius: 20, borderWidth: 1 },
  mealHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  mealTitleRow: { flexDirection: 'row', alignItems: 'center' },
  mealIconBox: { width: 44, height: 44, borderRadius: 14, justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  mealType: { fontSize: 17, fontWeight: 'bold' },
  mealTime: { fontSize: 12, marginTop: 2 },
  kcalBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  kcalText: { fontSize: 12, fontWeight: 'bold' },
  itemsList: { gap: 8, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#303030' },
  foodItemRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  foodItemText: { fontSize: 14 },
});

export default DietPlanScreen;
