import React, { useState, useEffect, useCallback, useContext } from 'react';
import {
  View, Text, ScrollView, StyleSheet,
  ActivityIndicator, RefreshControl,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../theme/colors';
import { healthApi } from '../services/api';
import { Toast } from '../components/UIKit';
import { AuthContext } from '../../context/AuthContext';

export default function TrainerInsightsScreen() {
  const insets = useSafeAreaInsets();
  const { user } = useContext(AuthContext);
  const isRecruited = !!user?.gym_id;

  const [healthRecords, setHealthRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState({ visible: false, message: '', type: 'success' });
  const showToast = (message, type = 'success') => setToast({ visible: true, message, type });

  const fetchInsights = useCallback(async () => {
    if (!isRecruited) {
      setLoading(false);
      setRefreshing(false);
      return;
    }
    setLoading(true);
    try {
      const res = await healthApi.getAll().catch(() => null);
      setHealthRecords(res?.data || []);
    } catch (e) {
      console.warn('[Insights Fetch Error]', e.message);
      setHealthRecords([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isRecruited]);

  useEffect(() => {
    fetchInsights();
  }, [fetchInsights]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchInsights();
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView
        style={[styles.container, { paddingTop: insets.top + 64 }]}
        contentContainerStyle={{ paddingBottom: 120 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />}
      >
        <View style={styles.pageHeader}>
          <Text style={styles.pageTitle}>AI Biometric Insights</Text>
          <Text style={styles.pageSubtitle}>Real-time analysis from athlete health reports</Text>
        </View>

        {!isRecruited ? (
          <View style={styles.center}>
            <View style={[styles.lockIconBox, { backgroundColor: colors.accent + '1A', borderColor: colors.accent }]}>
              <Ionicons name="analytics-outline" size={44} color={colors.accent} />
            </View>
            <Text style={styles.lockedTitle}>Join a gym to access your trainer insights.</Text>
            <Text style={styles.lockedSub}>
              Real-time AI biometrics, blood report extraction, and health trends from your assigned athletes will activate once you are recruited into a gym.
            </Text>
          </View>
        ) : loading ? (
          <ActivityIndicator color={colors.accent} style={{ paddingVertical: 40 }} />
        ) : healthRecords.length > 0 ? (
          <View style={{ gap: 12 }}>
            {healthRecords.map(r => (
              <View key={r.id} style={styles.card}>
                <View style={styles.cardHeader}>
                  <Ionicons name="pulse" size={20} color={colors.accent} />
                  <Text style={styles.cardTitle}>{r.client_name || 'Athlete Report'}</Text>
                </View>
                <Text style={styles.cardMeta}>
                  Weight: {r.weight_kg ? `${r.weight_kg} kg` : '—'} | BMI: {r.bmi || '—'} | Recorded: {new Date(r.recorded_at || Date.now()).toLocaleDateString('en-IN')}
                </Text>
                {r.notes ? <Text style={styles.cardNotes}>Notes: {r.notes}</Text> : null}
              </View>
            ))}
          </View>
        ) : (
          <View style={styles.emptyState}>
            <Ionicons name="analytics-outline" size={48} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>No Biometric Insights Available</Text>
            <Text style={styles.emptySub}>When assigned athletes upload blood reports or weight updates, real-time AI biometrics will render here.</Text>
          </View>
        )}
      </ScrollView>
      <Toast {...toast} onHide={() => setToast(t => ({ ...t, visible: false }))} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 14 },
  pageHeader: { marginTop: 14, marginBottom: 18 },
  pageTitle: { fontSize: 24, fontWeight: 'bold', color: colors.heading },
  pageSubtitle: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  center: { alignItems: 'center', justifyContent: 'center', paddingVertical: 60, paddingHorizontal: 20 },
  lockIconBox: { width: 72, height: 72, borderRadius: 36, borderWidth: 1, justifyContent: 'center', alignItems: 'center', marginBottom: 14 },
  lockedTitle: { fontSize: 18, fontWeight: 'bold', color: colors.heading, textAlign: 'center', marginBottom: 6 },
  lockedSub: { fontSize: 13, color: colors.textSecondary, textAlign: 'center', lineHeight: 18, paddingHorizontal: 10 },
  card: { backgroundColor: colors.surface, borderRadius: 18, padding: 16, borderWidth: 1, borderColor: colors.border },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  cardTitle: { fontSize: 16, fontWeight: 'bold', color: colors.heading },
  cardMeta: { fontSize: 13, color: colors.textSecondary },
  cardNotes: { fontSize: 12, color: colors.textMuted, marginTop: 6, fontStyle: 'italic' },
  emptyState: { alignItems: 'center', paddingVertical: 48, paddingHorizontal: 20 },
  emptyTitle: { fontSize: 16, fontWeight: 'bold', color: colors.heading, marginTop: 12 },
  emptySub: { fontSize: 13, color: colors.textMuted, textAlign: 'center', marginTop: 6, lineHeight: 18 },
});
