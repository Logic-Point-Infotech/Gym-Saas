// src/screens/HomeScreen.js
import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, RefreshControl } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { useTheme } from '../constants/ThemeContext';
import { getProfile } from '../api/profileApi';
import { getTodayLog } from '../api/nutritionApi';
import { getWorkoutHistory } from '../api/workoutApi';
import { getCurrentMembership } from '../api/membershipApi';
import CalorieRing from '../components/CalorieRing';
import MacroCard from '../components/MacroCard';
import theme, { SIZES, SPACING, FONTS } from '../constants/theme';
import { STORAGE_KEYS } from '../utils/helpers';

const TIPS = [
  "Consistency is more important than intensity.",
  "Drink at least 3-4 liters of water daily.",
  "Prioritize protein in every meal.",
  "Rest is where the muscle grows, not just the gym.",
  "Track your progress, not just your weight.",
  "Avoid processed sugars to reduce inflammation.",
  "Focus on form over lifting heavy weights.",
  "Fiber is your friend for digestion and fullness.",
  "A 10-minute walk after meals aids digestion.",
  "Sleep 7-8 hours for optimal hormonal balance."
];

const HomeScreen = ({ navigation }) => {
  const { theme } = useTheme();
  const [user, setUser] = useState(null);
  const [data, setData] = useState({ profile: null, nutrition: null, workoutHistory: [], membership: null });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const loadInitialUser = async () => {
    const storedUser = await AsyncStorage.getItem(STORAGE_KEYS.USER);
    if (storedUser) setUser(JSON.parse(storedUser));
  };

  const fetchData = async () => {
    try {
      const [profile, nutrition, workoutHistory, membership] = await Promise.all([
        getProfile().catch(() => null),
        getTodayLog().catch(() => null),
        getWorkoutHistory().catch(() => []),
        getCurrentMembership().catch(() => null)
      ]);
      setData({ profile, nutrition, workoutHistory: workoutHistory || [], membership });
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadInitialUser();
    fetchData();
  }, []);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchData();
  }, []);

  if (loading && !refreshing) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  const tipOfDay = TIPS[new Date().getDay()];
  const consumedKcal = data.nutrition?.total_calories || 0;
  const targetKcal = data.profile?.daily_calorie_target || 2000;
  const progress = Math.min(consumedKcal / targetKcal, 1);

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.background }]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} />}
    >
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={[styles.brandText, { color: theme.primary }]}>Vyayamai</Text>
          <Text style={[styles.greeting, { color: theme.textSecondary }]}>Namaste,</Text>
          <Text style={[styles.name, { color: theme.heading }]}>{data.profile?.name || user?.name || 'Athlete'}</Text>
          <View style={styles.statusRow}>
            <View style={styles.liveDot} />
            <Text style={styles.liveText}>
              Vyayamai Connected ({data.profile?.member_id || 'MM-2026-00001'})
            </Text>
          </View>
        </View>
        <TouchableOpacity onPress={() => navigation.navigate('Notifications')}>
          <Icon name="bell-outline" size={28} color={theme.heading} />
        </TouchableOpacity>
      </View>

      {/* Membership Status Summary Card */}
      <TouchableOpacity
        style={[styles.membershipCard, { backgroundColor: theme.surface, borderColor: theme.border }]}
        onPress={() => navigation.navigate('Profile')}
        activeOpacity={0.88}
      >
        <View style={styles.membershipHeader}>
          <View style={styles.membershipTitleRow}>
            <Icon name="crown" size={22} color={theme.primary} />
            <Text style={[styles.membershipTier, { color: theme.heading }]}>
              {data.membership?.plan_name || 'Gold Elite Membership'}
            </Text>
          </View>
          <View style={[styles.statusBadge, { backgroundColor: theme.success + '22', borderColor: theme.success }]}>
            <Text style={[styles.statusText, { color: theme.success }]}>ACTIVE</Text>
          </View>
        </View>

        <View style={styles.membershipMeta}>
          <Text style={[styles.metaText, { color: theme.textSecondary }]}>
            Coach: <Text style={{ color: theme.primary, fontWeight: 'bold' }}>{data.profile?.trainer_name || 'Coach Uday Patil'}</Text>
          </Text>
          <Text style={[styles.metaText, { color: theme.textSecondary }]}>
            Expires: {data.membership?.end_date ? new Date(data.membership.end_date).toLocaleDateString() : '31 Dec 2026'}
          </Text>
        </View>
      </TouchableOpacity>

      {/* Daily Progress Calorie Ring Card */}
      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <Text style={[styles.cardTitle, { color: theme.heading }]}>Today's Nutrition Progress</Text>
        <View style={styles.ringContainer}>
          <CalorieRing
            calories={consumedKcal}
            target={targetKcal}
            progress={progress}
          />
        </View>
        <View style={styles.macroRow}>
          <MacroCard label="Prot" value={`${data.nutrition?.total_protein || 0}g`} color={theme.success} />
          <MacroCard label="Carb" value={`${data.nutrition?.total_carbs || 0}g`} color={theme.primary} />
          <MacroCard label="Fat" value={`${data.nutrition?.total_fat || 0}g`} color={theme.warning} />
        </View>
      </View>

      {/* Assigned Coach Guidance Card */}
      <View style={[styles.coachCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <View style={styles.coachHeader}>
          <View style={[styles.coachAvatar, { backgroundColor: theme.primary + '1A', borderColor: theme.primary }]}>
            <Icon name="account-tie" size={28} color={theme.primary} />
          </View>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={[styles.coachName, { color: theme.heading }]}>{data.profile?.trainer_name || 'Coach Uday Patil'}</Text>
            <Text style={[styles.coachSub, { color: theme.primary }]}>Certified Elite Coach • Vyayamai</Text>
          </View>
          <TouchableOpacity style={[styles.msgBtn, { backgroundColor: theme.primary }]} onPress={() => navigation.navigate('Trainer')}>
            <Icon name="send" size={16} color={theme.onPrimary} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Tip of the Day */}
      <View style={[styles.tipCard, { backgroundColor: theme.secondary + '1A', borderColor: theme.secondary }]}>
        <Icon name="lightbulb-on" size={24} color={theme.primary} />
        <View style={styles.tipContent}>
          <Text style={[styles.tipTitle, { color: theme.primary }]}>DAILY FITNESS TIP</Text>
          <Text style={[styles.tipText, { color: theme.textPrimary }]}>{tipOfDay}</Text>
        </View>
      </View>

      {/* Recent Activity Section */}
      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: theme.heading }]}>Recent Activity</Text>

        {data.nutrition?.meals?.slice(0, 2).map(meal => (
          <View key={meal.id} style={[styles.activityItem, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={[styles.iconBox, { backgroundColor: theme.primary + '22' }]}>
              <Icon name="food" size={20} color={theme.primary} />
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={[styles.actTitle, { color: theme.heading }]}>{JSON.parse(meal.detected_foods || '[]').join(', ') || 'Meal Log'}</Text>
              <Text style={[styles.actSub, { color: theme.textSecondary }]}>{meal.meal_type}</Text>
            </View>
            <Text style={[styles.actValue, { color: theme.primary }]}>+{meal.total_calories} kcal</Text>
          </View>
        ))}

        {data.workoutHistory?.[0] && (
          <View style={[styles.activityItem, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={[styles.iconBox, { backgroundColor: theme.success + '22' }]}>
              <Icon name="dumbbell" size={20} color={theme.success} />
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={[styles.actTitle, { color: theme.heading }]}>{data.workoutHistory[0].day_focus}</Text>
              <Text style={[styles.actSub, { color: theme.textSecondary }]}>{new Date(data.workoutHistory[0].logged_date).toLocaleDateString()}</Text>
            </View>
            <Text style={[styles.actValue, { color: theme.success }]}>{data.workoutHistory[0].completed_sets} Sets</Text>
          </View>
        )}

        {(!data.nutrition?.meals?.length && !data.workoutHistory?.length) && (
          <Text style={[styles.emptyText, { color: theme.muted }]}>No recent activities. Let's start tracking!</Text>
        )}
      </View>

      <View style={{ height: 60 }} />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, paddingTop: 60 },
  brandText: { fontSize: 24, fontWeight: 'bold', letterSpacing: 0.5, marginBottom: 2 },
  greeting: { fontSize: 14, fontWeight: '500' },
  name: { fontSize: 22, fontWeight: 'bold' },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#4CAF50' },
  liveText: { fontSize: 11, color: '#4CAF50', fontWeight: 'bold' },
  membershipCard: { marginHorizontal: 20, marginBottom: 16, padding: 16, borderRadius: 20, borderWidth: 1 },
  membershipHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  membershipTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  membershipTier: { fontSize: 16, fontWeight: 'bold' },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, borderWidth: 1 },
  statusText: { fontSize: 10, fontWeight: 'bold' },
  membershipMeta: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#303030' },
  metaText: { fontSize: 12 },
  card: { marginHorizontal: 20, marginBottom: 16, padding: 20, borderRadius: 24, borderWidth: 1 },
  cardTitle: { fontSize: 17, fontWeight: 'bold' },
  ringContainer: { alignItems: 'center', marginVertical: 16 },
  macroRow: { flexDirection: 'row', justifyContent: 'space-between' },
  coachCard: { marginHorizontal: 20, marginBottom: 16, padding: 16, borderRadius: 20, borderWidth: 1 },
  coachHeader: { flexDirection: 'row', alignItems: 'center' },
  coachAvatar: { width: 48, height: 48, borderRadius: 16, borderWidth: 1, justifyContent: 'center', alignItems: 'center' },
  coachName: { fontSize: 16, fontWeight: 'bold' },
  coachSub: { fontSize: 12, marginTop: 2 },
  msgBtn: { width: 38, height: 38, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  tipCard: { marginHorizontal: 20, marginBottom: 20, padding: 16, borderRadius: 16, borderWidth: 1, flexDirection: 'row', alignItems: 'center' },
  tipContent: { flex: 1, marginLeft: 12 },
  tipTitle: { fontSize: 10, fontWeight: 'bold', letterSpacing: 1 },
  tipText: { fontSize: 13, marginTop: 2, lineHeight: 18 },
  section: { paddingHorizontal: 20 },
  sectionTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 14 },
  activityItem: { flexDirection: 'row', alignItems: 'center', padding: 12, borderRadius: 16, borderWidth: 1, marginBottom: 10 },
  iconBox: { width: 40, height: 40, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  actTitle: { fontSize: 14, fontWeight: 'bold' },
  actSub: { fontSize: 11, marginTop: 2 },
  actValue: { fontSize: 14, fontWeight: 'bold' },
  emptyText: { textAlign: 'center', marginTop: 16, fontSize: 14 },
});

export default HomeScreen;
