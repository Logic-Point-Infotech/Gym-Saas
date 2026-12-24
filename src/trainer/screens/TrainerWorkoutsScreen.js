import React, { useState, useCallback, useContext } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Alert,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { colors } from '../theme/colors';
import client from '../../api/client';
import { Toast, ActionModal, FormInput } from '../components/UIKit';
import { AuthContext } from '../../context/AuthContext';

export default function TrainerWorkoutsScreen() {
  const insets = useSafeAreaInsets();
  const { user } = useContext(AuthContext);
  const isRecruited = !!user?.gym_id;

  const [tab, setTab] = useState('workouts'); // 'workouts' | 'nutrition'
  const [workouts, setWorkouts] = useState([]);
  const [exercises, setExercises] = useState([]);
  const [selectedExIds, setSelectedExIds] = useState([]);
  const [nutritionLogs, setNutritionLogs] = useState([]);
  const [nutritionMeta, setNutritionMeta] = useState({ assigned_clients_count: 0, consented_clients_count: 0 });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // New Workout Program Modal
  const [createModal, setCreateModal] = useState(false);
  const [form, setForm] = useState({ title: '', description: '' });
  const [createLoading, setCreateLoading] = useState(false);

  const [toast, setToast] = useState({ visible: false, message: '', type: 'success' });
  const showToast = (message, type = 'success') => setToast({ visible: true, message, type });

  const fetchData = useCallback(async () => {
    if (!isRecruited) {
      setLoading(false);
      setRefreshing(false);
      return;
    }
    setLoading(true);
    try {
      if (tab === 'workouts') {
        const [wRes, exRes] = await Promise.all([
          client.get('/trainer/workouts'),
          client.get('/trainer/exercises').catch(() => ({ data: { data: [] } })),
        ]);
        setWorkouts(Array.isArray(wRes?.data?.data) ? wRes.data.data : []);
        setExercises(Array.isArray(exRes?.data?.data) ? exRes.data.data : []);
      } else {
        const res = await client.get('/trainer/nutrition-logs');
        setNutritionLogs(Array.isArray(res?.data?.data) ? res.data.data : []);
        setNutritionMeta(res?.data?.meta || { assigned_clients_count: 0, consented_clients_count: 0 });
      }
    } catch (e) {
      console.warn('[Workouts/Nutrition Fetch Warning]', e.message);
      showToast(e.message || 'Failed to load data', 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [tab, isRecruited]);

  useFocusEffect(
    useCallback(() => {
      fetchData();
    }, [fetchData])
  );

  const onRefresh = () => {
    setRefreshing(true);
    fetchData();
  };

  const toggleExerciseSelection = (id) => {
    setSelectedExIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleCreateWorkout = async () => {
    if (!form.title.trim()) {
      showToast('Program title is required', 'error');
      return;
    }
    setCreateLoading(true);
    try {
      const pickedExercises = exercises
        .filter((e) => selectedExIds.includes(e.id))
        .map((e) => ({
          id: e.id,
          name: e.name,
          sets: '3',
          reps: '10-12 reps',
          instructions: e.instructions || '',
        }));

      await client.post('/trainer/workouts', {
        title: form.title.trim(),
        description: form.description.trim(),
        exercises: pickedExercises,
      });
      showToast('Workout program published to library!');
      setCreateModal(false);
      setForm({ title: '', description: '' });
      setSelectedExIds([]);
      fetchData();
    } catch (e) {
      showToast(e.message || 'Failed to create program', 'error');
    } finally {
      setCreateLoading(false);
    }
  };

  const handleApprovePlan = (plan) => {
    Alert.alert(
      'Approve & Publish Plan',
      `Release "${plan.title}" to ${plan.client_name || 'the member'}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Approve',
          onPress: async () => {
            try {
              await client.patch(`/trainer/workouts/${plan.id}/approve`);
              showToast('Plan approved and released to member!');
              fetchData();
            } catch (e) {
              showToast(e.message || 'Failed to approve plan', 'error');
            }
          },
        },
      ]
    );
  };

  const getNutritionEmptyMessage = () => {
    if (nutritionMeta.assigned_clients_count === 0) {
      return 'No athletes are currently assigned to you in this gym.';
    }
    if (nutritionMeta.consented_clients_count === 0) {
      return `You have ${nutritionMeta.assigned_clients_count} assigned athlete(s), but none have enabled nutrition-log consent yet.`;
    }
    return 'No accepted meal logs recorded by your consented athletes yet.';
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView
        style={[styles.container, { paddingTop: insets.top + 64 }]}
        contentContainerStyle={{ paddingBottom: 120 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />}
      >
        {!isRecruited ? (
          <View style={styles.center}>
            <View style={[styles.lockIconBox, { backgroundColor: colors.accent + '1A', borderColor: colors.accent }]}>
              <Ionicons name="barbell-outline" size={44} color={colors.accent} />
            </View>
            <Text style={styles.lockedTitle}>Join a gym to access your workout workspace.</Text>
            <Text style={styles.lockedSub}>
              Workout Library, AI draft approval, and consented Client Food Logs will activate once recruited into a gym.
            </Text>
          </View>
        ) : (
          <>
            {/* Tab Toggle */}
            <View style={styles.pageTabs}>
              <TouchableOpacity
                style={[styles.pageTab, tab === 'workouts' && styles.pageTabActive]}
                onPress={() => setTab('workouts')}
              >
                <Ionicons name="barbell-outline" size={16} color={tab === 'workouts' ? colors.onPrimary : colors.textSecondary} />
                <Text style={[styles.pageTabText, tab === 'workouts' && styles.pageTabTextActive]}>Workout Programs</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.pageTab, tab === 'nutrition' && styles.pageTabActive]}
                onPress={() => setTab('nutrition')}
              >
                <Ionicons name="nutrition-outline" size={16} color={tab === 'nutrition' ? colors.onPrimary : colors.textSecondary} />
                <Text style={[styles.pageTabText, tab === 'nutrition' && styles.pageTabTextActive]}>Nutrition Logs</Text>
              </TouchableOpacity>
            </View>

            {/* WORKOUT LIBRARY TAB */}
            {tab === 'workouts' && (
              <>
                <View style={styles.pageHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.pageTitle}>Workout Library</Text>
                    <Text style={styles.pageSubtitle}>Published programs & AI drafts awaiting approval</Text>
                  </View>
                  <TouchableOpacity style={styles.addBtn} onPress={() => setCreateModal(true)}>
                    <Ionicons name="add" size={22} color={colors.onPrimary} />
                  </TouchableOpacity>
                </View>

                {loading ? (
                  <ActivityIndicator color={colors.accent} style={{ paddingVertical: 40 }} />
                ) : workouts.length > 0 ? (
                  <View style={{ gap: 12 }}>
                    {workouts.map((w) => {
                      const isPending = w.status === 'pending_approval';
                      return (
                        <View key={w.id} style={[styles.card, isPending && { borderColor: '#FF9800' }]}>
                          <View style={styles.cardHeaderRow}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                              <Ionicons name="barbell" size={20} color={colors.accent} />
                              <Text style={styles.cardTitle} numberOfLines={1}>{w.title}</Text>
                            </View>
                            <View style={[styles.statusBadge, isPending ? styles.pendingBadge : styles.approvedBadge]}>
                              <Text style={[styles.statusBadgeText, { color: isPending ? '#FF9800' : '#4CAF50' }]}>
                                {isPending ? 'PENDING APPROVAL' : 'APPROVED'}
                              </Text>
                            </View>
                          </View>
                          <Text style={styles.cardDesc}>{w.description || 'Custom program'}</Text>
                          <Text style={styles.metaText}>
                            Origin: {w.origin === 'ai_model' ? 'AI Draft' : 'Trainer'} · Days: {w.days_count || 0}
                            {w.client_name ? ` · Athlete: ${w.client_name}` : ''}
                          </Text>
                          {isPending && (
                            <TouchableOpacity style={styles.approveBtn} onPress={() => handleApprovePlan(w)}>
                              <Ionicons name="checkmark-circle" size={16} color={colors.onPrimary} />
                              <Text style={styles.approveBtnText}>Approve & Publish to Member</Text>
                            </TouchableOpacity>
                          )}
                        </View>
                      );
                    })}
                  </View>
                ) : (
                  <View style={styles.emptyState}>
                    <Ionicons name="barbell-outline" size={44} color={colors.textMuted} />
                    <Text style={styles.emptyText}>No Workout Programs Created Yet</Text>
                    <Text style={styles.emptySub}>Tap '+' above to build a program from the shared exercise library.</Text>
                  </View>
                )}
              </>
            )}

            {/* CLIENT FOOD LOGS TAB */}
            {tab === 'nutrition' && (
              <>
                <View style={styles.pageHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.pageTitle}>Client Food Logs</Text>
                    <Text style={styles.pageSubtitle}>Accepted, source-labelled meals from consented athletes</Text>
                  </View>
                </View>

                <View style={styles.auditBanner}>
                  <Ionicons name="shield-checkmark-outline" size={16} color={colors.accent} />
                  <Text style={styles.auditText}>
                    Consent-gated · Audit-logged · {nutritionMeta.consented_clients_count}/{nutritionMeta.assigned_clients_count} athletes consented
                  </Text>
                </View>

                {loading ? (
                  <ActivityIndicator color={colors.accent} style={{ paddingVertical: 40 }} />
                ) : nutritionLogs.length > 0 ? (
                  <View style={{ gap: 12 }}>
                    {nutritionLogs.map((l) => (
                      <View key={l.id} style={styles.card}>
                        <View style={styles.cardHeaderRow}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                            <Ionicons name="restaurant" size={18} color={colors.accent} />
                            <Text style={styles.cardTitle}>{l.client_name || 'Athlete'}</Text>
                          </View>
                          {l.is_estimate && (
                            <View style={styles.estimateBadge}>
                              <Text style={styles.estimateBadgeText}>ESTIMATE</Text>
                            </View>
                          )}
                        </View>
                        <Text style={styles.foodDesc}>{l.detected_food}</Text>
                        <Text style={styles.cardDesc}>
                          {Math.round(Number(l.calories) || 0)} kcal · P: {Math.round(Number(l.protein) || 0)}g · C: {Math.round(Number(l.carbs) || 0)}g · F: {Math.round(Number(l.fats) || 0)}g
                        </Text>
                        <View style={styles.labelRow}>
                          <View style={styles.sourceTag}>
                            <Text style={styles.sourceTagText}>{l.source || 'Member'}</Text>
                          </View>
                          <Text style={styles.metaText}>
                            Conf: {Math.round((Number(l.confidence) || 1) * 100)}% · {l.meal_type || 'MEAL'}
                          </Text>
                        </View>
                      </View>
                    ))}
                  </View>
                ) : (
                  <View style={styles.emptyState}>
                    <Ionicons name="nutrition-outline" size={44} color={colors.textMuted} />
                    <Text style={styles.emptyText}>No Accepted Nutrition Logs</Text>
                    <Text style={styles.emptySub}>{getNutritionEmptyMessage()}</Text>
                  </View>
                )}
              </>
            )}
          </>
        )}
      </ScrollView>

      {/* CREATE WORKOUT MODAL */}
      <ActionModal
        visible={createModal}
        title="Create New Workout Program"
        onClose={() => setCreateModal(false)}
        onSubmit={handleCreateWorkout}
        loading={createLoading}
      >
        <FormInput label="Program Title" value={form.title} onChangeText={(v) => setForm((p) => ({ ...p, title: v }))} placeholder="e.g. Hypertrophy Upper Body" />
        <FormInput label="Description & Notes" value={form.description} onChangeText={(v) => setForm((p) => ({ ...p, description: v }))} placeholder="Target split and instructions" multiline />
        <Text style={styles.pickLabel}>Select Exercises ({selectedExIds.length} selected)</Text>
        <View style={styles.exPickerList}>
          {exercises.slice(0, 12).map((ex) => {
            const picked = selectedExIds.includes(ex.id);
            return (
              <TouchableOpacity
                key={ex.id}
                style={[styles.exChip, picked && styles.exChipPicked]}
                onPress={() => toggleExerciseSelection(ex.id)}
              >
                <Text style={[styles.exChipText, picked && { color: colors.onPrimary }]}>
                  {ex.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </ActionModal>

      <Toast {...toast} onHide={() => setToast((t) => ({ ...t, visible: false }))} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 14 },
  center: { alignItems: 'center', justifyContent: 'center', paddingVertical: 60, paddingHorizontal: 20 },
  lockIconBox: { width: 72, height: 72, borderRadius: 36, borderWidth: 1, justifyContent: 'center', alignItems: 'center', marginBottom: 14 },
  lockedTitle: { fontSize: 18, fontWeight: 'bold', color: colors.heading, textAlign: 'center', marginBottom: 6 },
  lockedSub: { fontSize: 13, color: colors.textSecondary, textAlign: 'center', lineHeight: 18, paddingHorizontal: 10 },
  pageTabs: { flexDirection: 'row', backgroundColor: colors.surface, borderRadius: 14, padding: 4, marginTop: 14, marginBottom: 18, borderWidth: 1, borderColor: colors.border },
  pageTab: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10, borderRadius: 11 },
  pageTabActive: { backgroundColor: colors.accent },
  pageTabText: { fontSize: 13, fontWeight: 'bold', color: colors.textSecondary },
  pageTabTextActive: { color: colors.onPrimary },
  pageHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  pageTitle: { fontSize: 22, fontWeight: 'bold', color: colors.heading },
  pageSubtitle: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  addBtn: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.accent, justifyContent: 'center', alignItems: 'center' },
  auditBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.surface, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, borderWidth: 1, borderColor: colors.border, marginBottom: 14 },
  auditText: { fontSize: 12, color: colors.textSecondary, flex: 1 },
  card: { backgroundColor: colors.surface, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: colors.border },
  cardHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 6 },
  cardTitle: { fontSize: 16, fontWeight: 'bold', color: colors.heading },
  foodDesc: { fontSize: 14, fontWeight: '600', color: colors.heading, marginBottom: 4 },
  cardDesc: { fontSize: 13, color: colors.textSecondary, lineHeight: 18 },
  metaText: { fontSize: 11, color: colors.textMuted, marginTop: 6 },
  statusBadge: { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3, borderWidth: 1 },
  approvedBadge: { backgroundColor: 'rgba(76,175,80,0.14)', borderColor: '#4CAF50' },
  pendingBadge: { backgroundColor: 'rgba(255,152,0,0.14)', borderColor: '#FF9800' },
  statusBadgeText: { fontSize: 9, fontWeight: 'bold' },
  estimateBadge: { backgroundColor: 'rgba(255,152,0,0.16)', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3, borderWidth: 1, borderColor: '#FF9800' },
  estimateBadgeText: { fontSize: 9, fontWeight: 'bold', color: '#FF9800' },
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  sourceTag: { backgroundColor: colors.accent + '22', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3, borderWidth: 1, borderColor: colors.accent },
  sourceTagText: { fontSize: 10, fontWeight: 'bold', color: colors.accent },
  approveBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 12, paddingVertical: 10, borderRadius: 10, backgroundColor: colors.accent },
  approveBtnText: { fontSize: 13, fontWeight: 'bold', color: colors.onPrimary },
  pickLabel: { fontSize: 12, fontWeight: 'bold', color: colors.textSecondary, marginTop: 8, marginBottom: 6 },
  exPickerList: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  exChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background },
  exChipPicked: { backgroundColor: colors.accent, borderColor: colors.accent },
  exChipText: { fontSize: 11, color: colors.heading, fontWeight: '600' },
  emptyState: { alignItems: 'center', paddingVertical: 48, paddingHorizontal: 20 },
  emptyText: { fontSize: 16, fontWeight: 'bold', color: colors.heading, marginTop: 12 },
  emptySub: { fontSize: 13, color: colors.textMuted, textAlign: 'center', marginTop: 6, lineHeight: 18 },
});
