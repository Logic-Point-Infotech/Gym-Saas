// src/screens/HomeScreen.js
import React, { useState, useEffect, useCallback } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, RefreshControl } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { useTheme } from '../constants/ThemeContext';
import { getProfile } from '../api/profileApi';
import { getTodayLog } from '../api/nutritionApi';
import { getWorkoutHistory } from '../api/workoutApi';
import { getCurrentMembership } from '../api/membershipApi';
import { getNotifications } from '../api/notificationApi';
import CalorieRing from '../components/CalorieRing';
import MacroCard from '../components/MacroCard';
import GymLogo from '../components/GymLogo';
import ProgressCharts from '../components/ProgressCharts';
import HealthVitalsCard from '../components/HealthVitalsCard';
import FadeInView from '../components/FadeInView';
import client from '../api/client';
import { STORAGE_KEYS, safeParseJson, safeFormatFoods } from '../utils/helpers';
import { getClientAccountState, CLIENT_ACCOUNT_STATES } from '../utils/membershipState';

const sanitizeTip = (raw) => {
  if (!raw || typeof raw !== 'string') return '';
  const cleaned = raw
    .replace(/nemotron[^\n:]*/gi, '')
    .replace(/actionable clinical recommendations:?/gi, '')
    .replace(/medical analysis:?/gi, '')
    .replace(/^[\s•\-\*\#\d\.]+/, '')
    .trim();
  if (!cleaned || cleaned.endsWith(':') || cleaned.length < 12) return '';
  return cleaned;
};

const HomeScreen = ({ navigation }) => {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const [user, setUser] = useState(null);
  const [data, setData] = useState({ profile: null, nutrition: null, workoutHistory: [], membership: null });
  const [dailyTips, setDailyTips] = useState([]);
  const [unreadNotifs, setUnreadNotifs] = useState(0);
  const [progressData, setProgressData] = useState(null);
  const [vitalsData, setVitalsData] = useState(null);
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
      const [profile, nutrition, workoutHistory, membership, tipsRes, notifsRes, progRes, vitalsRes] = await Promise.all([
        getProfile().catch(() => null),
        getTodayLog().catch(() => null),
        getWorkoutHistory().catch(() => []),
        getCurrentMembership().catch(() => null),
        client.get('/tips/daily?role=client').catch(() => null),
        getNotifications().catch(() => []),
        client.get('/profile/progress').catch(() => null),
        client.get('/health/vitals').catch(() => null),
      ]);
      setData({ profile, nutrition, workoutHistory: workoutHistory || [], membership });
      if (Array.isArray(tipsRes?.data?.tips)) {
        setDailyTips(tipsRes.data.tips);
      }
      if (Array.isArray(notifsRes)) {
        setUnreadNotifs(notifsRes.filter((n) => !n.is_read).length);
      }
      if (progRes?.data) setProgressData(progRes.data);
      if (vitalsRes?.data) setVitalsData(vitalsRes.data);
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

  const cleanTips = dailyTips.map(sanitizeTip).filter(Boolean);
  const tipOfDay = cleanTips.length > 0 ? cleanTips[0] : 'Stay consistent with protein intake, hydration, and 7–8 hours of sleep today.';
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
  const hasActiveGymMembership = !!(data.membership && String(data.membership.status).toLowerCase() === 'active');

  const getCoachStatusLabel = () => {
    if (assignedCoachName) return assignedCoachName;
    switch (accountState) {
      case CLIENT_ACCOUNT_STATES.ACTIVE_WITH_TRAINER_UNASSIGNED:
        return 'No Coach / Not Assigned';
      case CLIENT_ACCOUNT_STATES.ACTIVE_WITHOUT_TRAINER:
        return 'No Coach';
      case CLIENT_ACCOUNT_STATES.MEMBERSHIP_INACTIVE:
      default:
        return 'No Coach';
    }
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.background }]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} />}
    >
      {/* Header */}
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 12) + 12 }]}>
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
        <TouchableOpacity onPress={() => navigation.navigate('Notifications')} style={{ padding: 4, position: 'relative' }}>
          <Icon name="bell-outline" size={26} color={theme.heading} />
          {unreadNotifs > 0 && (
            <View
              style={{
                position: 'absolute',
                top: 4,
                right: 4,
                width: 8,
                height: 8,
                borderRadius: 4,
                backgroundColor: theme.error || '#FF5252',
              }}
            />
          )}
        </TouchableOpacity>
      </View>

      {/* PENDING RECRUITMENT BANNER WHEN UNASSOCIATED WITH BOTH GYM AND TRAINER */}
      {!isRecruited && !assignedCoachName && (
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

      {/* Membership / Coach Status Summary Card */}
      {(isRecruited || !!assignedCoachName) && (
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
              <Icon name="crown" size={20} color={hasActiveGymMembership ? theme.primary : theme.warning} />
              <Text style={[styles.membershipTier, { color: theme.heading }]} numberOfLines={1}>
                {hasActiveGymMembership
                  ? (data.membership?.plan_name || 'Active Membership')
                  : (!isRecruited ? 'No Gym Joined' : 'No Active Plan')}
              </Text>
            </View>
            <View style={[styles.statusBadge, {
              backgroundColor: hasActiveGymMembership ? theme.success + '22' : theme.warning + '22',
              borderColor: hasActiveGymMembership ? theme.success : theme.warning
            }]}>
              <Text style={[styles.statusText, {
                color: hasActiveGymMembership ? theme.success : theme.warning
              }]}>
                {hasActiveGymMembership ? 'ACTIVE' : (!isRecruited ? 'NO GYM' : 'INACTIVE')}
              </Text>
            </View>
          </View>

          <View style={[styles.membershipMeta, { borderTopColor: theme.border }]}>
            <Text style={[styles.metaText, { color: theme.textSecondary, flex: 1, marginRight: 8 }]} numberOfLines={1}>
              Coach: <Text style={{ color: theme.primary, fontWeight: 'bold' }}>{getCoachStatusLabel()}</Text>
            </Text>
            <Text style={[styles.metaText, { color: theme.textSecondary, flexShrink: 1 }]} numberOfLines={1}>
              Gym: {isRecruited ? (data.profile?.gym_name || data.profile?.gymName || 'Joined Gym') : 'Not Joined'}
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

          {/* Action prompt if client has no gym joined yet */}
          {!isRecruited && (
            <TouchableOpacity
              style={[styles.actionPromptBtn, { backgroundColor: theme.primary, borderColor: theme.primary }]}
              onPress={() => navigation.navigate('Memberships')}
            >
              <Icon name="map-search-outline" size={18} color={theme.onPrimary} />
              <Text style={[styles.actionPromptText, { color: theme.onPrimary }]}>Find a Gym in Your City</Text>
            </TouchableOpacity>
          )}

          {/* Action prompt if gym joined but membership inactive */}
          {isRecruited && !hasActiveGymMembership && (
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
      <FadeInView delay={0}>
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
      </FadeInView>

      {/* Health Vitals & Smartwatch Sync */}
      <FadeInView delay={70}>
        <HealthVitalsCard
          vitals={vitalsData}
          editable
          onUpdated={fetchData}
          theme={theme}
        />
      </FadeInView>

      {/* Progress Since Joining Charts */}
      <FadeInView delay={140}>
        <ProgressCharts progress={progressData} theme={theme} />
      </FadeInView>

      {/* Daily Coaching Tip */}
      <FadeInView delay={210}>
        <View style={[styles.tipCard, { backgroundColor: theme.surface, borderColor: theme.border, borderLeftColor: theme.primary }]}>
          <Icon name="lightbulb-outline" size={20} color={theme.primary} style={{ marginTop: 2 }} />
          <View style={styles.tipContent}>
            <Text style={[styles.tipTitle, { color: theme.primary }]}>TODAY'S TIP</Text>
            <Text style={[styles.tipText, { color: theme.textPrimary }]}>{tipOfDay}</Text>
          </View>
        </View>
      </FadeInView>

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

      <View style={{ height: Math.max(insets.bottom, 16) + 92 }} />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20 },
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
  membershipHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  membershipTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 },
  membershipTier: { fontSize: 15.5, fontWeight: 'bold', flexShrink: 1 },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, borderWidth: 1, flexShrink: 0 },
  statusText: { fontSize: 10, fontWeight: 'bold' },
  membershipMeta: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12, paddingTop: 10, borderTopWidth: 1 },
  metaText: { fontSize: 12 },
  actionPromptBtn: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, marginTop: 12, paddingVertical: 10, borderRadius: 10, borderWidth: 1 },
  actionPromptText: { fontSize: 13, fontWeight: 'bold' },
  card: { marginHorizontal: 20, marginBottom: 16, padding: 20, borderRadius: 24, borderWidth: 1 },
  cardTitle: { fontSize: 17, fontWeight: 'bold' },
  ringContainer: { alignItems: 'center', marginVertical: 16 },
  macroRow: { flexDirection: 'row', justifyContent: 'space-between' },
  tipCard: { marginHorizontal: 20, marginBottom: 20, padding: 14, borderRadius: 14, borderWidth: 1, borderLeftWidth: 3, flexDirection: 'row', alignItems: 'flex-start' },
  tipContent: { flex: 1, marginLeft: 10 },
  tipTitle: { fontSize: 10, fontWeight: '700', letterSpacing: 1 },
  tipText: { fontSize: 13, marginTop: 4, lineHeight: 19 },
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
