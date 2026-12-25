import React, { useRef, useEffect, useState, useCallback, useContext } from 'react';
import {
  View, Text, ScrollView, StyleSheet,
  TouchableOpacity, Animated, ActivityIndicator, RefreshControl,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../theme/colors';
import client from '../../api/client';
import { Toast } from '../components/UIKit';
import { useAI } from '../context/AIContext';
import { AuthContext } from '../../context/AuthContext';
import LinearGradient from '../components/LinearGradient';

export default function TrainerDashboardScreen() {
  const insets = useSafeAreaInsets();
  const { user } = useContext(AuthContext);
  const trainerName = user?.name || 'Coach';
  const trainerId = user?.id;
  const trainerMemberId = user?.member_id || 'VT-2026-T0001';
  const isRecruited = !!user?.gym_id;

  const pulseAnim = useRef(new Animated.Value(1)).current;
  const [stats, setStats] = useState({
    totalClients: 0,
    activeMembers: 0,
    unreadMessages: 0,
    upcomingAppointmentsCount: 0
  });
  const [historyData, setHistoryData] = useState({
    state: 'never_recruited',
    gym_history: [],
    past_allocations: []
  });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [dailyTips, setDailyTips] = useState([]);
  const [toast, setToast] = useState({ visible: false, message: '', type: 'success' });

  const { dailyBriefing, briefingLoading, fetchDailyBriefing } = useAI();

  const fetchData = useCallback(async () => {
    if (!trainerId) {
      setLoading(false);
      setRefreshing(false);
      return;
    }
    try {
      const [statsRes, historyRes, tipsRes] = await Promise.all([
        client.get(`/trainer/dashboard-stats?trainer_id=${trainerId}`).catch(() => null),
        client.get(`/trainer/history/${trainerId}`).catch(() => null),
        client.get('/tips/daily?role=trainer').catch(() => null)
      ]);

      if (statsRes?.data) {
        setStats(statsRes.data);
      }
      if (historyRes?.data) {
        setHistoryData(historyRes.data);
      }
      if (Array.isArray(tipsRes?.data?.tips)) {
        setDailyTips(tipsRes.data.tips);
      }
    } catch (e) {
      console.warn('[Trainer Dashboard Fetch Error]', e.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [trainerId]);

  useEffect(() => {
    fetchData();
    Animated.loop(Animated.sequence([
      Animated.timing(pulseAnim, { toValue: 1.2, duration: 900, useNativeDriver: false }),
      Animated.timing(pulseAnim, { toValue: 1, duration: 900, useNativeDriver: false }),
    ])).start();
  }, [fetchData]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchData();
  };

  const hasHistory = (historyData.gym_history?.length > 0) || (historyData.past_allocations?.length > 0);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView
        style={[styles.container, { paddingTop: insets.top + 64 }]}
        contentContainerStyle={{ paddingBottom: 120 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />}
      >
        {/* Trainer Hero Banner */}
        <LinearGradient colors={['#1E1E10', '#141410', '#0A0A12']} style={styles.heroCard}>
          <View style={styles.heroContent}>
            <View style={{ flex: 1 }}>
              <Text style={styles.heroGreeting}>Welcome Back,</Text>
              <Text style={styles.heroName}>{trainerName}</Text>
              <View style={[styles.achievementBadge, { borderColor: isRecruited ? colors.accent : '#FF9800' }]}>
                <Ionicons name="ribbon" size={13} color={isRecruited ? colors.accent : '#FF9800'} />
                <Text style={[styles.achievementText, { color: isRecruited ? colors.accent : '#FF9800' }]}>
                  {isRecruited ? `GYM COACH (${trainerMemberId})` : `PENDING RECRUITMENT (${trainerMemberId})`}
                </Text>
              </View>
            </View>
          </View>
        </LinearGradient>

        {/* PENDING RECRUITMENT BANNER WHEN UNASSOCIATED WITH A GYM */}
        {!isRecruited && (
          <View style={[styles.pendingCard, { backgroundColor: colors.surface, borderColor: '#FF9800' }]}>
            <View style={styles.pendingHeader}>
              <Ionicons name="time-outline" size={24} color="#FF9800" />
              <Text style={[styles.pendingTitle, { color: colors.heading }]}>Gym Recruitment Required</Text>
            </View>
            <Text style={[styles.pendingBody, { color: colors.textSecondary }]}>
              Your account is active. Share your Permanent Trainer ID with your Gym Owner to link your profile to the gym workspace and access assigned clients.
            </Text>
            <View style={[styles.idBox, { backgroundColor: colors.background, borderColor: colors.border }]}>
              <Text style={styles.idLabel}>YOUR PERMANENT TRAINER ID</Text>
              <Text style={styles.idValue}>{trainerMemberId}</Text>
            </View>
            <TouchableOpacity style={styles.refreshBtn} onPress={onRefresh}>
              <Ionicons name="refresh" size={15} color={colors.onAccent} style={{ marginRight: 6 }} />
              <Text style={styles.refreshBtnText}>Refresh Recruitment Status</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* AI Briefing Box */}
        <LinearGradient colors={['#1A1A08', '#0E0E14']} style={styles.briefingCard}>
          <View style={styles.briefingHeader}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={styles.briefingIconWrap}>
                <Ionicons name="sparkles" size={16} color={colors.accent} />
              </View>
              <Text style={styles.briefingTitle}>AI Daily Briefing</Text>
              <Animated.View style={[styles.pulseDot, { transform: [{ scale: pulseAnim }] }]} />
            </View>
            <TouchableOpacity onPress={fetchDailyBriefing} style={styles.refreshIconBtn}>
              {briefingLoading
                ? <ActivityIndicator size="small" color={colors.accent} />
                : <Ionicons name="refresh-outline" size={16} color={colors.accent} />}
            </TouchableOpacity>
          </View>

          {briefingLoading ? (
            <ActivityIndicator size="small" color={colors.accent} style={{ paddingVertical: 10 }} />
          ) : dailyBriefing ? (
            <>
              <Text style={styles.briefingGreeting}>{dailyBriefing.greeting || `Good Day, ${trainerName}!`}</Text>
              <Text style={styles.briefingSummary}>{dailyBriefing.summary || 'All client biometrics and nutrition targets are synchronized.'}</Text>
            </>
          ) : (
            <Text style={styles.briefingSummary}>Your real-time client overview is ready. Tap refresh for updated AI guidelines.</Text>
          )}
        </LinearGradient>

        {/* Key Metrics Grid / Locked Workspace Summary */}
        <Text style={styles.sectionTitle}>Real-time Workspace Summary</Text>

        {!isRecruited ? (
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, alignItems: 'center', padding: 24 }]}>
            <View style={[styles.lockIconBox, { backgroundColor: colors.accent + '1A', borderColor: colors.accent }]}>
              <Ionicons name="lock-closed-outline" size={40} color={colors.accent} />
            </View>
            <Text style={[styles.lockedTitle, { color: colors.heading }]}>Join a gym to access your real-time workspace.</Text>
            <Text style={[styles.lockedSub, { color: colors.textSecondary }]}>
              Your live client list, workout routines, messages, and appointments will activate as soon as you join a gym.
            </Text>
          </View>
        ) : (
          <View style={styles.statsGrid}>
            <View style={styles.statBox}>
              <Ionicons name="people" size={22} color={colors.accent} />
              <Text style={styles.statVal}>{stats.totalClients}</Text>
              <Text style={styles.statLbl}>ASSIGNED CLIENTS</Text>
            </View>

            <View style={styles.statBox}>
              <Ionicons name="checkmark-circle" size={22} color="#4CAF50" />
              <Text style={styles.statVal}>{stats.activeMembers}</Text>
              <Text style={styles.statLbl}>ACTIVE MEMBERS</Text>
            </View>

            <View style={styles.statBox}>
              <Ionicons name="chatbubbles" size={22} color="#FF9800" />
              <Text style={styles.statVal}>{stats.unreadMessages}</Text>
              <Text style={styles.statLbl}>UNREAD MESSAGES</Text>
            </View>

            <View style={styles.statBox}>
              <Ionicons name="calendar" size={22} color="#9C88FF" />
              <Text style={styles.statVal}>{stats.upcomingAppointmentsCount}</Text>
              <Text style={styles.statLbl}>UPCOMING SESSIONS</Text>
            </View>
          </View>
        )}

        {/* Daily AI Coaching Tips (Nemotron) */}
        {dailyTips.length > 0 && (
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.accent, marginTop: 18 }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <Ionicons name="sparkles" size={18} color={colors.accent} />
              <Text style={{ fontSize: 12, fontWeight: 'bold', color: colors.accent, letterSpacing: 0.8 }}>
                DAILY COACHING TIPS · NEMOTRON
              </Text>
            </View>
            {dailyTips.slice(0, 3).map((tip, idx) => (
              <Text key={idx} style={{ fontSize: 13, color: colors.heading, lineHeight: 18, marginBottom: idx < 2 ? 6 : 0 }}>
                • {tip}
              </Text>
            ))}
          </View>
        )}

        {/* Professional History Section */}
        <Text style={[styles.sectionTitle, { marginTop: 24 }]}>Professional History</Text>

        {!hasHistory ? (
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, alignItems: 'center', padding: 24 }]}>
            <Ionicons name="folder-open-outline" size={40} color={colors.textMuted} />
            <Text style={[styles.emptyHistoryTitle, { color: colors.heading }]}>No professional history to show yet.</Text>
            <Text style={[styles.emptyHistorySub, { color: colors.textSecondary }]}>
              Your gym associations, client allocations, and coaching history will appear here.
            </Text>
          </View>
        ) : (
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            {historyData.gym_history?.map((g, idx) => (
              <View key={idx} style={styles.historyRow}>
                <Ionicons name="business" size={24} color={colors.accent} />
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={{ fontSize: 15, fontWeight: 'bold', color: colors.heading }}>{g.gym_name}</Text>
                  <Text style={{ fontSize: 12, color: colors.textSecondary }}>{g.start_date} - {g.end_date}</Text>
                </View>
                <View style={[styles.statusTag, { backgroundColor: colors.accent + '22', borderColor: colors.accent }]}>
                  <Text style={{ fontSize: 10, fontWeight: 'bold', color: colors.accent }}>{g.status}</Text>
                </View>
              </View>
            ))}

            {historyData.past_allocations?.map((a, idx) => (
              <View key={idx} style={[styles.historyRow, { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10 }]}>
                <Ionicons name="person" size={20} color={colors.textSecondary} />
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={{ fontSize: 14, fontWeight: 'bold', color: colors.heading }}>Client: {a.client_name}</Text>
                  <Text style={{ fontSize: 11, color: colors.textSecondary }}>ID: {a.client_member_id}</Text>
                </View>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
      <Toast {...toast} onHide={() => setToast(t => ({ ...t, visible: false }))} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 14 },
  heroCard: { borderRadius: 22, padding: 20, marginTop: 12, marginBottom: 16, borderWidth: 1, borderColor: 'rgba(232,232,64,0.12)' },
  heroContent: { flexDirection: 'row', alignItems: 'center' },
  heroGreeting: { fontSize: 13, color: colors.textSecondary },
  heroName: { fontSize: 26, fontWeight: 'bold', color: colors.heading, marginTop: 2 },
  achievementBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.accentDim, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 100, alignSelf: 'flex-start', marginTop: 8, borderWidth: 1 },
  achievementText: { fontSize: 10, fontWeight: 'bold' },
  pendingCard: { borderRadius: 20, padding: 18, marginBottom: 16, borderWidth: 1.5 },
  pendingHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  pendingTitle: { fontSize: 16, fontWeight: 'bold' },
  pendingBody: { fontSize: 13, lineHeight: 18, marginBottom: 12 },
  idBox: { padding: 12, borderRadius: 12, borderWidth: 1, alignItems: 'center', marginBottom: 14 },
  idLabel: { fontSize: 10, fontWeight: 'bold', color: colors.textMuted, letterSpacing: 1, marginBottom: 2 },
  idValue: { fontSize: 18, fontWeight: 'bold', color: colors.accent, letterSpacing: 1 },
  refreshBtn: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', paddingVertical: 10, borderRadius: 12, backgroundColor: colors.accent },
  refreshBtnText: { fontSize: 13, fontWeight: 'bold', color: colors.onAccent },
  briefingCard: { borderRadius: 20, padding: 16, marginBottom: 18, borderWidth: 1, borderColor: 'rgba(232,232,64,0.15)' },
  briefingHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  briefingIconWrap: { width: 30, height: 30, borderRadius: 10, backgroundColor: colors.accentDim, alignItems: 'center', justifyContent: 'center' },
  briefingTitle: { fontSize: 15, fontWeight: 'bold', color: colors.heading },
  pulseDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent },
  refreshIconBtn: { padding: 4 },
  briefingGreeting: { fontSize: 13, color: colors.textSecondary, marginBottom: 4 },
  briefingSummary: { fontSize: 13, color: colors.textBody, lineHeight: 18 },
  sectionTitle: { fontSize: 16, fontWeight: 'bold', color: colors.heading, marginBottom: 12 },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 18 },
  statBox: { width: '48%', backgroundColor: colors.surface, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: colors.border },
  statVal: { fontSize: 24, fontWeight: 'bold', color: colors.heading, marginTop: 8 },
  statLbl: { fontSize: 9, fontWeight: 'bold', color: colors.textMuted, marginTop: 4 },
  card: { backgroundColor: colors.surface, borderRadius: 18, padding: 16, borderWidth: 1, borderColor: colors.border, marginBottom: 18 },
  lockIconBox: { width: 68, height: 68, borderRadius: 34, borderWidth: 1, justifyContent: 'center', alignItems: 'center', marginBottom: 14 },
  lockedTitle: { fontSize: 16, fontWeight: 'bold', textAlign: 'center', marginBottom: 6 },
  lockedSub: { fontSize: 13, lineHeight: 18, textAlign: 'center' },
  emptyHistoryTitle: { fontSize: 16, fontWeight: 'bold', marginTop: 10 },
  emptyHistorySub: { fontSize: 13, textAlign: 'center', marginTop: 4 },
  historyRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8 },
  statusTag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, borderWidth: 1 },
});
