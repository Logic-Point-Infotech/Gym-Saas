import React, { useState, useEffect, useCallback, useContext } from 'react';
import {
  View, Text, ScrollView, StyleSheet,
  TouchableOpacity, ActivityIndicator, RefreshControl,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../theme/colors';
import { nutritionApi, usersApi, workoutsApi } from '../services/api';
import { Toast, ActionModal, FormInput } from '../components/UIKit';
import { AuthContext } from '../../context/AuthContext';

export default function TrainerWorkoutsScreen() {
  const insets = useSafeAreaInsets();
  const { user } = useContext(AuthContext);
  const trainerId = user?.id;
  const isRecruited = !!user?.gym_id;

  const [tab, setTab] = useState('workouts'); // 'workouts' | 'nutrition'
  const [workouts, setWorkouts] = useState([]);
  const [nutritionLogs, setNutritionLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // New Workout Plan Modal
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
        const res = await workoutsApi.getAll().catch(() => null);
        setWorkouts(res?.data || []);
      } else {
        const res = await nutritionApi.getAll().catch(() => null);
        setNutritionLogs(res?.data || []);
      }
    } catch (e) {
      console.warn('[Workouts Fetch Warning]', e.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [tab, isRecruited]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchData();
  };

  const handleCreateWorkout = async () => {
    if (!form.title.trim()) {
      showToast('Program title is required', 'error');
      return;
    }
    setCreateLoading(true);
    try {
      await workoutsApi.create({
        trainer_id: trainerId,
        title: form.title.trim(),
        description: form.description.trim()
      });
      showToast('Workout program created!');
      setCreateModal(false);
      setForm({ title: '', description: '' });
      fetchData();
    } catch (e) {
      showToast(e.message || 'Failed to create program', 'error');
    } finally {
      setCreateLoading(false);
    }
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
              Creating, publishing, and assigning custom workout programs to your clients will activate once you are recruited into a gym.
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

            {/* WORKOUTS TAB */}
            {tab === 'workouts' && (
              <>
                <View style={styles.pageHeader}>
                  <View>
                    <Text style={styles.pageTitle}>Workout Library</Text>
                    <Text style={styles.pageSubtitle}>Programs created and published in database</Text>
                  </View>
                  <TouchableOpacity style={styles.addBtn} onPress={() => setCreateModal(true)}>
                    <Ionicons name="add" size={22} color={colors.onPrimary} />
                  </TouchableOpacity>
                </View>

                {loading ? (
                  <ActivityIndicator color={colors.accent} style={{ paddingVertical: 40 }} />
                ) : workouts.length > 0 ? (
                  <View style={{ gap: 12 }}>
                    {workouts.map(w => (
                      <View key={w.id} style={styles.card}>
                        <View style={styles.cardHeader}>
                          <Ionicons name="barbell" size={20} color={colors.accent} />
                          <Text style={styles.cardTitle}>{w.title || w.name}</Text>
                        </View>
                        <Text style={styles.cardDesc}>{w.description || 'Custom fitness program'}</Text>
                      </View>
                    ))}
                  </View>
                ) : (
                  <View style={styles.emptyState}>
                    <Ionicons name="barbell-outline" size={44} color={colors.textMuted} />
                    <Text style={styles.emptyText}>No Workout Programs Created Yet</Text>
                    <Text style={styles.emptySub}>Tap '+' above to create and publish a workout program for your clients.</Text>
                  </View>
                )}
              </>
            )}

            {/* NUTRITION TAB */}
            {tab === 'nutrition' && (
              <>
                <View style={styles.pageHeader}>
                  <View>
                    <Text style={styles.pageTitle}>Client Food Logs</Text>
                    <Text style={styles.pageSubtitle}>Daily nutrition logged by your athletes</Text>
                  </View>
                </View>

                {loading ? (
                  <ActivityIndicator color={colors.accent} style={{ paddingVertical: 40 }} />
                ) : nutritionLogs.length > 0 ? (
                  <View style={{ gap: 12 }}>
                    {nutritionLogs.map(l => (
                      <View key={l.id} style={styles.card}>
                        <View style={styles.cardHeader}>
                          <Ionicons name="restaurant" size={18} color={colors.accent} />
                          <Text style={styles.cardTitle}>{l.client_name || 'Client Meal'}</Text>
                        </View>
                        <Text style={styles.cardDesc}>Log Date: {l.log_date} | Calories: {l.total_calories} kcal | Protein: {l.total_protein}g</Text>
                      </View>
                    ))}
                  </View>
                ) : (
                  <View style={styles.emptyState}>
                    <Ionicons name="nutrition-outline" size={44} color={colors.textMuted} />
                    <Text style={styles.emptyText}>No Nutrition Logs Yet</Text>
                    <Text style={styles.emptySub}>Logged meals from your athletes will appear here automatically.</Text>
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
        <FormInput label="Program Title" value={form.title} onChangeText={v => setForm(p => ({ ...p, title: v }))} placeholder="e.g. Hypertrophy Upper Body" />
        <FormInput label="Description & Notes" value={form.description} onChangeText={v => setForm(p => ({ ...p, description: v }))} placeholder="Target split and instructions" multiline />
      </ActionModal>

      <Toast {...toast} onHide={() => setToast(t => ({ ...t, visible: false }))} />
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
  pageHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  pageTitle: { fontSize: 22, fontWeight: 'bold', color: colors.heading },
  pageSubtitle: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  addBtn: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.accent, justifyContent: 'center', alignItems: 'center' },
  card: { backgroundColor: colors.surface, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: colors.border },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  cardTitle: { fontSize: 16, fontWeight: 'bold', color: colors.heading },
  cardDesc: { fontSize: 13, color: colors.textSecondary, lineHeight: 18 },
  emptyState: { alignItems: 'center', paddingVertical: 48, paddingHorizontal: 20 },
  emptyText: { fontSize: 16, fontWeight: 'bold', color: colors.heading, marginTop: 12 },
  emptySub: { fontSize: 13, color: colors.textMuted, textAlign: 'center', marginTop: 6 },
});
