import React, { useState, useCallback, useContext } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { colors } from '../theme/colors';
import client from '../../api/client';
import { Toast } from '../components/UIKit';
import { AuthContext } from '../../context/AuthContext';

export default function TrainerInsightsScreen() {
  const insets = useSafeAreaInsets();
  const { user } = useContext(AuthContext);
  const isRecruited = !!user?.gym_id;

  const [insights, setInsights] = useState([]);
  const [meta, setMeta] = useState({ assigned_clients_count: 0, consented_clients_count: 0 });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState({ visible: false, message: '', type: 'success' });

  const fetchInsights = useCallback(async () => {
    if (!isRecruited) {
      setInsights([]);
      setLoading(false);
      setRefreshing(false);
      return;
    }
    try {
      const res = await client.get('/trainer/insights');
      setInsights(Array.isArray(res?.data?.data) ? res.data.data : []);
      setMeta(res?.data?.meta || { assigned_clients_count: 0, consented_clients_count: 0 });
    } catch (e) {
      console.warn('[Insights Fetch Error]', e.message);
      setInsights([]);
      setToast({ visible: true, message: e.message || 'Failed to load biometric insights', type: 'error' });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isRecruited]);

  useFocusEffect(
    useCallback(() => {
      fetchInsights();
    }, [fetchInsights])
  );

  const onRefresh = () => {
    setRefreshing(true);
    fetchInsights();
  };

  const getEmptyMessage = () => {
    if (meta.assigned_clients_count === 0) {
      return 'No athletes are currently assigned to you in this gym.';
    }
    if (meta.consented_clients_count === 0) {
      return `You have ${meta.assigned_clients_count} assigned athlete(s), but none have enabled health-data consent yet.`;
    }
    return 'No confirmed lab reports or biometric entries have been logged by your consented athletes yet.';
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
          <Text style={styles.pageSubtitle}>Confirmed, reference-range summaries for consented athletes</Text>
        </View>

        {!isRecruited ? (
          <View style={styles.center}>
            <View style={[styles.lockIconBox, { backgroundColor: colors.accent + '1A', borderColor: colors.accent }]}>
              <Ionicons name="analytics-outline" size={44} color={colors.accent} />
            </View>
            <Text style={styles.lockedTitle}>Join a gym to access your trainer insights.</Text>
            <Text style={styles.lockedSub}>
              Confirmed biometric summaries and lab reference-range comparisons from consented athletes will activate once recruited.
            </Text>
          </View>
        ) : (
          <>
            <View style={styles.auditBanner}>
              <Ionicons name="shield-checkmark-outline" size={16} color={colors.accent} />
              <Text style={styles.auditText}>
                Consent-gated · Audit-logged · {meta.consented_clients_count}/{meta.assigned_clients_count} athletes consented
              </Text>
            </View>

            {loading ? (
              <ActivityIndicator color={colors.accent} style={{ paddingVertical: 40 }} />
            ) : insights.length > 0 ? (
              <View style={{ gap: 12 }}>
                {insights.map((r) => (
                  <View key={r.id} style={styles.card}>
                    <View style={styles.cardHeader}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                        <Ionicons name="pulse" size={20} color={colors.accent} />
                        <Text style={styles.cardTitle}>{r.client_name || 'Athlete'}</Text>
                      </View>
                      <View style={styles.confirmedBadge}>
                        <Text style={styles.confirmedBadgeText}>CONFIRMED</Text>
                      </View>
                    </View>
                    <Text style={styles.cardMeta}>
                      Weight: {r.weight_kg ? `${r.weight_kg} kg` : '—'} · BMI: {r.bmi || '—'} · {new Date(r.recorded_at || Date.now()).toLocaleDateString('en-IN')}
                    </Text>
                    {r.neutral_summary ? (
                      <Text style={styles.summaryText}>{r.neutral_summary}</Text>
                    ) : r.has_lab_report ? (
                      <Text style={styles.summaryText}>Lab report recorded. Values are evaluated neutrally against printed laboratory reference ranges.</Text>
                    ) : null}
                    {r.notes ? <Text style={styles.cardNotes}>Notes: {r.notes}</Text> : null}
                  </View>
                ))}
              </View>
            ) : (
              <View style={styles.emptyState}>
                <Ionicons name="analytics-outline" size={48} color={colors.textMuted} />
                <Text style={styles.emptyTitle}>No Confirmed Insights Available</Text>
                <Text style={styles.emptySub}>{getEmptyMessage()}</Text>
              </View>
            )}
          </>
        )}
      </ScrollView>
      <Toast {...toast} onHide={() => setToast((t) => ({ ...t, visible: false }))} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 14 },
  pageHeader: { marginTop: 14, marginBottom: 12 },
  pageTitle: { fontSize: 24, fontWeight: 'bold', color: colors.heading },
  pageSubtitle: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  auditBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.surface, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, borderWidth: 1, borderColor: colors.border, marginBottom: 14 },
  auditText: { fontSize: 12, color: colors.textSecondary, flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center', paddingVertical: 60, paddingHorizontal: 20 },
  lockIconBox: { width: 72, height: 72, borderRadius: 36, borderWidth: 1, justifyContent: 'center', alignItems: 'center', marginBottom: 14 },
  lockedTitle: { fontSize: 18, fontWeight: 'bold', color: colors.heading, textAlign: 'center', marginBottom: 6 },
  lockedSub: { fontSize: 13, color: colors.textSecondary, textAlign: 'center', lineHeight: 18, paddingHorizontal: 10 },
  card: { backgroundColor: colors.surface, borderRadius: 18, padding: 16, borderWidth: 1, borderColor: colors.border },
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  cardTitle: { fontSize: 16, fontWeight: 'bold', color: colors.heading },
  confirmedBadge: { backgroundColor: 'rgba(76,175,80,0.16)', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3, borderWidth: 1, borderColor: '#4CAF50' },
  confirmedBadgeText: { fontSize: 10, fontWeight: 'bold', color: '#4CAF50' },
  cardMeta: { fontSize: 13, color: colors.textSecondary },
  summaryText: { fontSize: 13, color: colors.heading, marginTop: 8, lineHeight: 18 },
  cardNotes: { fontSize: 12, color: colors.textMuted, marginTop: 6, fontStyle: 'italic' },
  emptyState: { alignItems: 'center', paddingVertical: 48, paddingHorizontal: 20 },
  emptyTitle: { fontSize: 16, fontWeight: 'bold', color: colors.heading, marginTop: 12 },
  emptySub: { fontSize: 13, color: colors.textMuted, textAlign: 'center', marginTop: 6, lineHeight: 18 },
});
