// src/screens/DietPlanScreen.js
import React, { useState, useEffect, useContext, useCallback } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, RefreshControl } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useTheme } from '../constants/ThemeContext';
import { getDietPlanApi } from '../api/dietApi';
import { getCurrentMembership } from '../api/membershipApi';
import { getProfile } from '../api/profileApi';
import client from '../api/client';
import { SIZES } from '../constants/theme';
import { AuthContext } from '../context/AuthContext';
import MembershipActivationCard from '../components/MembershipActivationCard';
import { getClientAccountState, CLIENT_ACCOUNT_STATES } from '../utils/membershipState';
import { safeParseJson } from '../utils/helpers';

const DietPlanScreen = ({ navigation }) => {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const { user } = useContext(AuthContext);

  const [dietPlan, setDietPlan] = useState(null);
  const [membership, setMembership] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [doneMeals, setDoneMeals] = useState({});
  const [dietDayDone, setDietDayDone] = useState(false);

  const [guidelines, setGuidelines] = useState([
    { id: 1, title: '3L Water Intake', sub: 'Stay hydrated throughout the day', icon: 'water-outline', checked: false },
    { id: 2, title: '7hr Quality Sleep', sub: 'Crucial for muscle recovery', icon: 'bed-outline', checked: false },
    { id: 3, title: 'Zero Sugar Policy', sub: 'Avoid processed sweeteners', icon: 'block-helper', checked: false },
    { id: 4, title: 'Post-meal Walk', sub: '10 min walk after dinner', icon: 'walk', checked: false },
  ]);

  const fetchData = async () => {
    try {
      const [res, mem, prof, compRes] = await Promise.all([
        getDietPlanApi().catch(() => null),
        getCurrentMembership().catch(() => null),
        getProfile().catch(() => null),
        client.get('/diet/completions').catch(() => null),
      ]);

      const mMap = {};
      let dDone = false;
      (compRes?.data?.items || []).forEach((row) => {
        if (!row.is_completed) return;
        if (row.meal_label === '__DAY_DONE__') dDone = true;
        else mMap[row.meal_label] = true;
      });
      setDoneMeals(mMap);
      setDietDayDone(dDone);

      const planObj = res?.data || (res?.id ? res : null);
      if (planObj && typeof planObj === 'object') {
        const scheduleList = planObj.meals || planObj.meal_schedule || planObj.meals_json || [];
        const parsedMeals = Array.isArray(scheduleList)
          ? scheduleList
          : (typeof scheduleList === 'string' ? safeParseJson(scheduleList, []) : []);
        setDietPlan({
          ...planObj,
          meals: Array.isArray(parsedMeals) ? parsedMeals : []
        });
      } else {
        setDietPlan(null);
      }

      setMembership(mem);
      setProfile(prof);
    } catch (err) {
      console.warn('[DietPlan Fetch Error]', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      fetchData();
    }, [])
  );

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchData();
  }, []);

  const accountState = getClientAccountState(profile, membership, profile);
  const isInactive = accountState === CLIENT_ACCOUNT_STATES.MEMBERSHIP_INACTIVE;

  const toggleGuideline = (id) => {
    setGuidelines(guidelines.map(g => g.id === id ? { ...g, checked: !g.checked } : g));
  };

  const handleToggleMealDone = async (mealLabel) => {
    const nextVal = !doneMeals[mealLabel];
    setDoneMeals((prev) => ({ ...prev, [mealLabel]: nextVal }));
    try {
      await client.post('/diet/completions/toggle', {
        day_label: 'Daily',
        meal_label: mealLabel,
        is_completed: nextVal,
      });
    } catch {
      setDoneMeals((prev) => ({ ...prev, [mealLabel]: !nextVal }));
    }
  };

  const handleMarkDietDayDone = async () => {
    const nextVal = !dietDayDone;
    setDietDayDone(nextVal);
    try {
      await client.post('/diet/completions/toggle', {
        day_label: 'Daily',
        meal_label: '__DAY_DONE__',
        is_completed: nextVal,
      });
    } catch {
      setDietDayDone(!nextVal);
    }
  };

  if (loading && !refreshing) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  // If Membership Inactive, show Activation Requirement Card
  if (isInactive) {
    return (
      <ScrollView
        style={[styles.container, { backgroundColor: theme.background }]}
        contentContainerStyle={{ paddingTop: 60 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} />}
      >
        <MembershipActivationCard
          featureName="Personalized Nutrition & Diet Strategy"
          onActivate={() => navigation?.navigate('Membership')}
        />
      </ScrollView>
    );
  }

  const isUnassigned = accountState === CLIENT_ACCOUNT_STATES.ACTIVE_WITH_TRAINER_UNASSIGNED;
  const meals = isUnassigned ? [] : (dietPlan?.meals || dietPlan?.meal_schedule || []);
  const assignedCoachName = isUnassigned ? null : (profile?.trainer_name || membership?.trainer_name || null);

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 12) + 10 }]}>
        <View style={styles.topRow}>
          <Text style={[styles.brandTitle, { color: theme.primary }]}>Diet Strategy</Text>
          <TouchableOpacity onPress={() => navigation.navigate('Trainer')}>
            <MaterialCommunityIcons name="account-tie" size={26} color={theme.primary} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 16) + 28 }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} />}
      >
        {/* Assigned By Banner */}
        <View style={[styles.assignedCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={styles.assignedHeader}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.labelCaps, { color: theme.textSecondary }]}>ASSIGNED NUTRITION COACH</Text>
              <Text
                style={[styles.trainerName, { color: theme.heading }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.82}
              >
                {assignedCoachName || 'No Personal Coach Assigned'}
              </Text>
            </View>
            <View style={[styles.badge, { backgroundColor: theme.primary + '1A', borderColor: theme.primary }]}>
              <MaterialCommunityIcons name={assignedCoachName ? 'check-decagram' : 'account-search-outline'} size={14} color={theme.primary} />
              <Text style={[styles.badgeText, { color: theme.primary }]} numberOfLines={1}>
                {assignedCoachName ? 'COACH' : 'UNASSIGNED'}
              </Text>
            </View>
          </View>
          {isUnassigned && (
            <TouchableOpacity
              style={{ marginTop: 12, backgroundColor: theme.primary, paddingVertical: 10, borderRadius: 10, alignItems: 'center' }}
              onPress={() => navigation.navigate('Trainer')}
            >
              <Text style={{ color: theme.onPrimary, fontWeight: 'bold', fontSize: 13 }}>Find a Trainer</Text>
            </TouchableOpacity>
          )}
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
            <>
              {meals.map((m, idx) => {
                const mealLabel = m.meal_type || m.title || `Meal ${idx + 1}`;
                const isDone = !!doneMeals[mealLabel];
                return (
                  <View key={m.id || idx} style={[styles.mealCard, { backgroundColor: theme.surface, borderColor: isDone ? theme.success : theme.border }]}>
                    <View style={styles.mealHeader}>
                      <View style={[styles.mealTitleRow, { flex: 1, minWidth: 0 }]}>
                        <TouchableOpacity
                          onPress={() => handleToggleMealDone(mealLabel)}
                          style={{ marginRight: 10 }}
                        >
                          <MaterialCommunityIcons
                            name={isDone ? 'checkbox-marked-circle' : 'checkbox-blank-circle-outline'}
                            size={24}
                            color={isDone ? theme.success : theme.textSecondary}
                          />
                        </TouchableOpacity>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={[styles.mealType, { color: theme.heading }]} numberOfLines={1}>{mealLabel}</Text>
                          <Text style={[styles.mealTime, { color: theme.textSecondary }]}>{m.time_slot || m.time || 'Daily'}</Text>
                        </View>
                      </View>
                      <View style={[styles.kcalBadge, { backgroundColor: theme.border }]}>
                        <Text style={[styles.kcalText, { color: theme.primary }]}>{m.target_calories || m.calories || 450} kcal</Text>
                      </View>
                    </View>

                    <View style={styles.itemsList}>
                      {(m.items || m.food_items || []).map((food, fIdx) => (
                        <View key={fIdx} style={styles.foodItemRow}>
                          <MaterialCommunityIcons name="circle-medium" size={16} color={theme.primary} />
                          <Text style={[styles.foodItemText, { color: theme.textPrimary }]}>{food}</Text>
                        </View>
                      ))}
                    </View>
                  </View>
                );
              })}

              <TouchableOpacity
                style={{
                  height: 48,
                  borderRadius: 12,
                  backgroundColor: dietDayDone ? theme.success : theme.primary,
                  justifyContent: 'center',
                  alignItems: 'center',
                  marginTop: 4,
                  flexDirection: 'row',
                  gap: 8,
                }}
                onPress={handleMarkDietDayDone}
              >
                <MaterialCommunityIcons name={dietDayDone ? 'check-circle' : 'check'} size={18} color={theme.onPrimary} />
                <Text style={{ color: theme.onPrimary, fontWeight: '700', fontSize: 14.5 }}>
                  {dietDayDone ? 'Diet Done (This Week)' : 'Mark Diet Done'}
                </Text>
              </TouchableOpacity>
            </>
          ) : (
            <View style={[styles.mealCard, { backgroundColor: theme.surface, borderColor: theme.border, alignItems: 'center', padding: 24 }]}>
              <MaterialCommunityIcons name="silverware-fork-knife" size={40} color={theme.textSecondary} />
              <Text style={{ color: theme.heading, fontSize: 16, fontWeight: 'bold', marginTop: 10 }}>No Custom Diet Plan Assigned</Text>
              <Text style={{ color: theme.textSecondary, fontSize: 13, textAlign: 'center', marginTop: 4 }}>
                {accountState === CLIENT_ACCOUNT_STATES.ACTIVE_WITH_TRAINER_UNASSIGNED
                  ? 'Please select a personal trainer from your gym to receive a customized diet plan.'
                  : 'A customized nutrition plan will appear here once assigned by your personal coach.'}
              </Text>
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: { paddingHorizontal: SIZES.padding, paddingBottom: 12 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brandTitle: { fontSize: 20, fontWeight: 'bold' },
  content: { padding: SIZES.padding },
  assignedCard: { padding: 18, borderRadius: 20, borderWidth: 1, marginBottom: 24 },
  assignedHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  labelCaps: { fontSize: 10, fontWeight: 'bold', letterSpacing: 1 },
  trainerName: { fontSize: 17, fontWeight: 'bold', marginTop: 4 },
  badge: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10, borderWidth: 1, gap: 4, flexShrink: 0 },
  badgeText: { fontSize: 10, fontWeight: 'bold', letterSpacing: 0.4 },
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
