import React, { useRef, useEffect, useState, useCallback, useContext } from 'react';
import {
  View, Text, ScrollView, StyleSheet,
  TouchableOpacity, Animated, ActivityIndicator, RefreshControl,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../theme/colors';
import { allocationsApi, healthApi, aiApi } from '../services/api';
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

  const pulseAnim = useRef(new Animated.Value(1)).current;
  const [stats, setStats] = useState({
    totalClients: 0,
    activeMembers: 0,
    unreadMessages: 0,
    upcomingAppointmentsCount: 0
  });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState({ visible: false, message: '', type: 'success' });
  const showToast = (message, type = 'success') => setToast({ visible: true, message, type });

  const { dailyBriefing, briefingLoading, fetchDailyBriefing } = useAI();

  const fetchDashboardStats = useCallback(async () => {
    if (!trainerId) {
      setLoading(false);
      setRefreshing(false);
      return;
    }
    try {
      const res = await client.get(`/trainer/dashboard-stats?trainer_id=${trainerId}`);
      if (res.data) {
        setStats(res.data);
      }
    } catch (e) {
      console.warn('[Dashboard Stats Error]', e.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [trainerId]);

  useEffect(() => {
    fetchDashboardStats();
    Animated.loop(Animated.sequence([
      Animated.timing(pulseAnim, { toValue: 1.2, duration: 900, useNativeDriver: false }),
      Animated.timing(pulseAnim, { toValue: 1, duration: 900, useNativeDriver: false }),
    ])).start();
  }, [fetchDashboardStats]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchDashboardStats();
  };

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
              <View style={styles.achievementBadge}>
                <Ionicons name="ribbon" size={13} color={colors.accent} />
                <Text style={styles.achievementText}>VERIFIED TRAINER PORTAL</Text>
              </View>
            </View>
          </View>
        </LinearGradient>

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
            <TouchableOpacity onPress={fetchDailyBriefing} style={styles.refreshBtn}>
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
              {dailyBriefing.priorities && dailyBriefing.priorities.length > 0 && (
                <View style={{ gap: 6, marginTop: 10 }}>
                  {dailyBriefing.priorities.map((p, i) => (
                    <View key={i} style={styles.priorityRow}>
                      <Ionicons name="chevron-forward" size={12} color={colors.accent} />
                      <Text style={styles.priorityText}>{p}</Text>
                    </View>
                  ))}
                </View>
              )}
            </>
          ) : (
            <Text style={styles.briefingSummary}>Your real-time client overview is ready. Tap refresh for updated AI guidelines.</Text>
          )}
        </LinearGradient>

        {/* Key Metrics Grid */}
        <Text style={styles.sectionTitle}>Real-time Workspace Summary</Text>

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

        {/* Operational Guidance Card */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Real-World Gym Operations</Text>
          <Text style={styles.cardSub}>
            All metrics displayed are calculated directly from genuine database records. To manage workouts, send messages, or update nutrition plans for an athlete, head to the "My Clients" workspace tab.
          </Text>
        </View>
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
  achievementBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.accentDim, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 100, alignSelf: 'flex-start', marginTop: 8, borderWidth: 1, borderColor: colors.accent },
  achievementText: { fontSize: 10, fontWeight: 'bold', color: colors.accent },
  briefingCard: { borderRadius: 20, padding: 16, marginBottom: 18, borderWidth: 1, borderColor: 'rgba(232,232,64,0.15)' },
  briefingHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  briefingIconWrap: { width: 30, height: 30, borderRadius: 10, backgroundColor: colors.accentDim, alignItems: 'center', justifyContent: 'center' },
  briefingTitle: { fontSize: 15, fontWeight: 'bold', color: colors.heading },
  pulseDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent },
  refreshBtn: { padding: 4 },
  briefingGreeting: { fontSize: 13, color: colors.textSecondary, marginBottom: 4 },
  briefingSummary: { fontSize: 13, color: colors.textBody, lineHeight: 18 },
  priorityRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  priorityText: { fontSize: 12, color: colors.textBody },
  sectionTitle: { fontSize: 16, fontWeight: 'bold', color: colors.heading, marginBottom: 12 },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 18 },
  statBox: { width: '48%', backgroundColor: colors.surface, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: colors.border },
  statVal: { fontSize: 24, fontWeight: 'bold', color: colors.heading, marginTop: 8 },
  statLbl: { fontSize: 9, fontWeight: 'bold', color: colors.textMuted, marginTop: 4 },
  card: { backgroundColor: colors.surface, borderRadius: 18, padding: 16, borderWidth: 1, borderColor: colors.border, marginBottom: 18 },
  cardTitle: { fontSize: 16, fontWeight: 'bold', color: colors.heading, marginBottom: 6 },
  cardSub: { fontSize: 13, color: colors.textSecondary, lineHeight: 18 },
});
