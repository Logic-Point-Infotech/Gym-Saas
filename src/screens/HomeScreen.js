// src/screens/HomeScreen.js
import React, { useState, useEffect, useCallback } from 'react';
import { useFocusEffect } from '@react-navigation/native';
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
import GymLogo from '../components/GymLogo';
import client from '../api/client';
import { STORAGE_KEYS, safeParseJson, safeFormatFoods } from '../utils/helpers';
import { getClientAccountState, CLIENT_ACCOUNT_STATES } from '../utils/membershipState';

const HomeScreen = ({ navigation }) => {
  const { theme } = useTheme();
  const [user, setUser] = useState(null);
  const [data, setData] = useState({ profile: null, nutrition: null, workoutHistory: [], membership: null });
  const [dailyTips, setDailyTips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const loadInitialUser = async () => {
    const storedUser = await AsyncStorage.getItem(STORAGE_KEYS.USER);
    const parsed = storedUser ? safeParseJson(storedUser, null) : null;
    if (parsed) setUser(parsed);
  };

  const fetchData = async () => {
    try {
      const [profile, nutrition, workoutHistory, membership, tipsRes] = await Promise.all([
        getProfile().catch(() => null),
        getTodayLog().catch(() => null),
        getWorkoutHistory().catch(() => []),
        getCurrentMembership().catch(() => null),
        client.get('/tips/daily?role=client').catch(() => null)
      ]);
      setData({ profile, nutrition, workoutHistory: workoutHistory || [], membership });
      if (Array.isArray(tipsRes?.data?.tips)) {
        setDailyTips(tipsRes.data.tips);
      }
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      loadInitialUser();
      fetchData();
    }, [])
  );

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

  const tipOfDay = dailyTips.length > 0 ? dailyTips[0] : 'Daily AI insight will appear here shortly.';
  const consumedKcal = data.nutrition?.total_calories || 0;
  const targetKcal = data.profile?.daily_calorie_target || 2200;
  const progress = Math.min(consumedKcal / targetKcal, 1);
  const memberId = data.profile?.member_id || user?.member_id || 'Pending';
  const isRecruited = !!(data.profile?.gym_id || user?.gym_id);

  const accountState = getClientAccountState(user, data.membership, data.profile);

  const hasMeals = Array.isArray(data.nutrition?.meals) && data.nutrition.meals.length > 0;
  const hasWorkouts = Array.isArray(data.workoutHistory) && data.workoutHistory.length > 0;
  const hasRecentActivity = hasMeals || hasWorkouts;

  const assignedCoachName = data.profile?.trainer_name || data.membership?.trainer_name || data.profile?.trainerName;

  const getCoachStatusLabel = () => {
    switch (accountState) {
      case CLIENT_ACCOUNT_STATES.ACTIVE_WITH_TRAINER_ASSIGNED:
        return assignedCoachName || 'Assigned Personal Coach';
      case CLIENT_ACCOUNT_STATES.ACTIVE_WITH_TRAINER_UNASSIGNED:
        return 'No Coach / Not Assigned';
      case CLIENT_ACCOUNT_STATES.ACTIVE_WITHOUT_TRAINER:
        return 'No Coach';
      case CLIENT_ACCOUNT_STATES.MEMBERSHIP_INACTIVE:
      default:
        return 'Membership Inactive';
    }
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.background }]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} />}
    >
      {/* Header */}
      <View style={styles.header}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
          <GymLogo logoUrl={isRecruited ? (data.profile?.gym_logo_url || user?.gym_logo_url) : null} size={46} borderRadius={12} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.brandText, { color: theme.primary }]} numberOfLines={1}>
              {isRecruited && (data.profile?.gym_name || data.profile?.gymName) ? (data.profile?.gym_name || data.profile?.gymName) : 'VyayamAI'}
            </Text>
            <Text style={[styles.greeting, { color: theme.textSecondary }]}>Namaste,</Text>
            <Text style={[styles.name, { color: theme.heading }]} numberOfLines={1}>{data.profile?.name || user?.name || 'Athlete'}</Text>
            <View style={styles.statusRow}>
              <View style={[styles.liveDot, { backgroundColor: isRecruited ? '#4CAF50' : '#FF9800' }]} />
              <Text style={[styles.liveText, { color: isRecruited ? '#4CAF50' : '#FF9800' }]}>
                {isRecruited ? `Member ID: ${memberId}` : `Pending Recruitment (${memberId})`}
              </Text>
            </View>
          </View>
        </View>
        <TouchableOpacity onPress={() => navigation.navigate('Notifications')}>
          <Icon name="bell-outline" size={28} color={theme.heading} />
        </TouchableOpacity>
      </View>

      {/* PENDING RECRUITMENT BANNER WHEN UNASSOCIATED WITH A GYM */}
      {!isRecruited && (
        <View style={[styles.pendingCard, { backgroundColor: theme.surface, borderColor: '#FF9800' }]}>
          <View style={styles.pendingHeader}>
            <Icon name="clock-outline" size={26} color="#FF9800" />
            <Text style={[styles.pendingTitle, { color: theme.heading }]}>Gym Recruitment Pending</Text>
          </View>
          <Text style={[styles.pendingBody, { color: theme.textPrimary }]}>
            Share your Permanent Client ID with your Gym Owner to unlock full membership plans, trainer allocations, and workout routines.
          </Text>
          <View style={[styles.idBox, { backgroundColor: theme.background, borderColor: theme.border }]}>
            <Text style={[styles.idLabel, { color: theme.textSecondary }]}>YOUR PERMANENT CLIENT ID</Text>
            <Text style={[styles.idValue, { color: theme.primary }]}>{memberId}</Text>
          </View>
          <TouchableOpacity style={[styles.refreshBtn, { backgroundColor: theme.primary }]} onPress={onRefresh}>
            <Icon name="refresh" size={16} color={theme.onPrimary} style={{ marginRight: 6 }} />
            <Text style={[styles.refreshBtnText, { color: theme.onPrimary }]}>Check Recruitment Status</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Membership Status Summary Card */}
      {isRecruited && (
        <TouchableOpacity
          style={[styles.membershipCard, { backgroundColor: theme.surface, borderColor: theme.border }]}
          onPress={() => {
            if (accountState === CLIENT_ACCOUNT_STATES.MEMBERSHIP_INACTIVE) {
              navigation.navigate('Memberships');
            } else {
              navigation.navigate('Profile');
            }
          }}
          activeOpacity={0.88}
        >
          <View style={styles.membershipHeader}>
            <View style={styles.membershipTitleRow}>
              <Icon name="crown" size={22} color={theme.primary} />
              <Text style={[styles.membershipTier, { color: theme.heading }]}>
                {data.membership?.plan_name || (accountState === CLIENT_ACCOUNT_STATES.MEMBERSHIP_INACTIVE ? 'No Active Plan' : 'Active Membership')}
              </Text>
            </View>
            <View style={[styles.statusBadge, {
              backgroundColor: accountState !== CLIENT_ACCOUNT_STATES.MEMBERSHIP_INACTIVE ? theme.success + '22' : theme.warning + '22',
              borderColor: accountState !== CLIENT_ACCOUNT_STATES.MEMBERSHIP_INACTIVE ? theme.success : theme.warning
            }]}>
              <Text style={[styles.statusText, {
                color: accountState !== CLIENT_ACCOUNT_STATES.MEMBERSHIP_INACTIVE ? theme.success : theme.warning
              }]}>
                {accountState !== CLIENT_ACCOUNT_STATES.MEMBERSHIP_INACTIVE ? 'ACTIVE' : 'INACTIVE'}
              </Text>
            </View>
          </View>

          <View style={[styles.membershipMeta, { borderTopColor: theme.border }]}>
            <Text style={[styles.metaText, { color: theme.textSecondary }]}>
              Coach: <Text style={{ color: theme.primary, fontWeight: 'bold' }}>{getCoachStatusLabel()}</Text>
            </Text>
            <Text style={[styles.metaText, { color: theme.textSecondary }]}>
              Gym: {data.profile?.gym_name || data.profile?.gymName || 'Vyayam AI Studio'}
            </Text>
          </View>

          {/* Action prompt if with-trainer option is selected but trainer unassigned */}
          {accountState === CLIENT_ACCOUNT_STATES.ACTIVE_WITH_TRAINER_UNASSIGNED && (
            <TouchableOpacity
              style={[styles.actionPromptBtn, { backgroundColor: theme.primary + '1A', borderColor: theme.primary }]}
              onPress={() => navigation.navigate('Trainer')}
            >
              <Icon name="account-search-outline" size={18} color={theme.primary} />
              <Text style={[styles.actionPromptText, { color: theme.primary }]}>Select Your Personal Trainer</Text>
            </TouchableOpacity>
          )}

          {/* Action prompt if membership inactive */}
          {accountState === CLIENT_ACCOUNT_STATES.MEMBERSHIP_INACTIVE && (
            <TouchableOpacity
              style={[styles.actionPromptBtn, { backgroundColor: theme.primary, borderColor: theme.primary }]}
              onPress={() => navigation.navigate('Memberships')}
            >
              <Icon name="star-circle" size={18} color={theme.onPrimary} />
              <Text style={[styles.actionPromptText, { color: theme.onPrimary }]}>Activate Membership Now</Text>
            </TouchableOpacity>
          )}
        </TouchableOpacity>
      )}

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

      {/* Daily AI Fitness Tips (Nemotron) */}
      <View style={[styles.tipCard, { backgroundColor: theme.secondary + '1A', borderColor: theme.secondary }]}>
        <Icon name="lightbulb-on" size={24} color={theme.primary} />
        <View style={styles.tipContent}>
          <Text style={[styles.tipTitle, { color: theme.primary }]}>DAILY AI TIP · NEMOTRON</Text>
          <Text style={[styles.tipText, { color: theme.textPrimary }]}>{tipOfDay}</Text>
          {dailyTips.length > 1 && dailyTips.slice(1, 3).map((t, i) => (
            <Text key={i} style={[styles.tipText, { color: theme.textSecondary, marginTop: 4, fontSize: 12 }]}>• {t}</Text>
          ))}
        </View>
      </View>

      {/* Recent Activity Section */}
      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: theme.heading }]}>Recent Activity</Text>

        {hasMeals && data.nutrition.meals.slice(0, 2).map(meal => (
          <View key={meal.id} style={[styles.activityItem, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={[styles.iconBox, { backgroundColor: theme.primary + '22' }]}>
              <Icon name="food" size={20} color={theme.primary} />
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={[styles.actTitle, { color: theme.heading }]}>{safeFormatFoods(meal.detected_foods)}</Text>
              <Text style={[styles.actSub, { color: theme.textSecondary }]}>{meal.meal_type}</Text>
            </View>
            <Text style={[styles.actValue, { color: theme.primary }]}>+{meal.total_calories} kcal</Text>
          </View>
        ))}

        {hasWorkouts && data.workoutHistory[0] && (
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

        {!hasRecentActivity && (
          <View style={[styles.emptyActivityBox, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Icon name="history" size={36} color={theme.muted} />
            <Text style={[styles.emptyActivityTitle, { color: theme.heading }]}>Nothing to show yet</Text>
            <Text style={[styles.emptyActivitySub, { color: theme.textSecondary }]}>
              Your recent activity will appear here once you start tracking your fitness activities.
            </Text>
          </View>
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
  liveDot: { width: 8, height: 8, borderRadius: 4 },
  liveText: { fontSize: 11, fontWeight: 'bold' },
  pendingCard: { marginHorizontal: 20, marginBottom: 16, padding: 18, borderRadius: 20, borderWidth: 1.5 },
  pendingHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  pendingTitle: { fontSize: 16, fontWeight: 'bold' },
  pendingBody: { fontSize: 13, lineHeight: 18, marginBottom: 12 },
  idBox: { padding: 12, borderRadius: 12, borderWidth: 1, alignItems: 'center', marginBottom: 14 },
  idLabel: { fontSize: 10, fontWeight: 'bold', letterSpacing: 1, marginBottom: 2 },
  idValue: { fontSize: 18, fontWeight: 'bold', letterSpacing: 1 },
  refreshBtn: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', paddingVertical: 10, borderRadius: 12 },
  refreshBtnText: { fontSize: 13, fontWeight: 'bold' },
  membershipCard: { marginHorizontal: 20, marginBottom: 16, padding: 16, borderRadius: 20, borderWidth: 1 },
  membershipHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  membershipTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  membershipTier: { fontSize: 16, fontWeight: 'bold' },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, borderWidth: 1 },
  statusText: { fontSize: 10, fontWeight: 'bold' },
  membershipMeta: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12, paddingTop: 10, borderTopWidth: 1 },
  metaText: { fontSize: 12 },
  actionPromptBtn: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, marginTop: 12, paddingVertical: 10, borderRadius: 10, borderWidth: 1 },
  actionPromptText: { fontSize: 13, fontWeight: 'bold' },
  card: { marginHorizontal: 20, marginBottom: 16, padding: 20, borderRadius: 24, borderWidth: 1 },
  cardTitle: { fontSize: 17, fontWeight: 'bold' },
  ringContainer: { alignItems: 'center', marginVertical: 16 },
  macroRow: { flexDirection: 'row', justifyContent: 'space-between' },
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
  emptyActivityBox: { padding: 20, borderRadius: 20, borderWidth: 1, alignItems: 'center' },
  emptyActivityTitle: { fontSize: 16, fontWeight: 'bold', marginTop: 10 },
  emptyActivitySub: { fontSize: 13, textAlign: 'center', marginTop: 4, lineHeight: 18 },
});

export default HomeScreen;
