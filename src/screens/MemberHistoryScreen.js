// src/screens/MemberHistoryScreen.js
import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, ActivityIndicator, Linking, ScrollView } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { getMemberHistory } from '../api/profileApi';
import theme, { SIZES } from '../constants/theme';

const MemberHistoryScreen = ({ navigation }) => {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState({
    is_former_member: false,
    memberships: [],
    trainer_history: [],
    health_metrics: [],
    nutrition_summary: [],
    blood_documents: [],
    workout_history: [],
    recent_workouts_5_days: []
  });
  const [activeTab, setActiveTab] = useState('Workouts');

  const fetchData = async () => {
    try {
      setLoading(true);
      const history = await getMemberHistory().catch(() => null);
      if (history) {
        setData({
          is_former_member: history.is_former_member || false,
          memberships: history.memberships || [],
          trainer_history: history.trainer_history || [],
          health_metrics: history.health_metrics || [],
          nutrition_summary: history.nutrition_summary || [],
          blood_documents: history.blood_documents || [],
          workout_history: history.workout_history || [],
          recent_workouts_5_days: history.recent_workouts_5_days || []
        });
      }
    } catch (error) {
      console.error('[MemberHistory Error]', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const tabs = ['Workouts', 'Memberships', 'Trainers', 'Health', 'Nutrition', 'Documents'];

  const hasAnyHistory = data.memberships.length > 0 || data.trainer_history.length > 0 || data.workout_history.length > 0;

  const renderTabContent = () => {
    switch (activeTab) {
      case 'Workouts':
        const last5Days = data?.recent_workouts_5_days || [];
        const fullWorkoutHistory = data?.workout_history || [];

        return (
          <ScrollView showsVerticalScrollIndicator={false}>
            {/* Dedicated Section: Recent Workouts — Last 5 Days */}
            <View style={[styles.sectionBox, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <View style={styles.sectionHeaderRow}>
                <MaterialCommunityIcons name="calendar-clock" size={22} color={theme.primary} />
                <Text style={[styles.sectionBoxTitle, { color: theme.heading }]}>Recent Workouts — Last 5 Days</Text>
              </View>

              {last5Days.length > 0 ? (
                last5Days.map((item, index) => (
                  <View key={item.id || index} style={[styles.workoutItem, { borderColor: theme.border }]}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.workoutTitle, { color: theme.heading }]}>{item.workout_title || item.day_focus}</Text>
                      <Text style={[styles.workoutSub, { color: theme.textSecondary }]}>
                        {new Date(item.logged_date).toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })} • {item.duration_minutes || 45} mins
                      </Text>
                    </View>
                    <View style={[styles.badgeTag, { backgroundColor: theme.primary + '1A', borderColor: theme.primary }]}>
                      <Text style={[styles.badgeTagText, { color: theme.primary }]}>{item.completed_sets} SETS</Text>
                    </View>
                  </View>
                ))
              ) : (
                <View style={styles.emptyRecentBox}>
                  <MaterialCommunityIcons name="dumbbell" size={36} color={theme.muted} />
                  <Text style={[styles.emptyRecentTitle, { color: theme.heading }]}>No workouts recorded yet.</Text>
                  <Text style={[styles.emptyRecentSub, { color: theme.textSecondary }]}>Your completed workouts will appear here.</Text>
                </View>
              )}
            </View>

            {/* Complete Historical Workout Logs */}
            <Text style={[styles.summaryText, { marginTop: 20 }]}>{fullWorkoutHistory.length} Total Historical Workout Logs</Text>
            {fullWorkoutHistory.length > 0 ? (
              fullWorkoutHistory.map((item, index) => (
                <View key={item.id || index} style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                  <View style={styles.cardHeader}>
                    <Text style={[styles.planName, { color: theme.heading }]}>{item.workout_title || item.day_focus}</Text>
                    <Text style={[styles.price, { color: theme.primary }]}>{item.completed_sets} Sets</Text>
                  </View>
                  <Text style={[styles.gymName, { color: theme.textSecondary }]}>Focus: {item.day_focus}</Text>
                  <Text style={{ color: theme.textSecondary, fontSize: 12, marginTop: 4 }}>
                    Logged on: {new Date(item.logged_date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                  </Text>
                </View>
              ))
            ) : (
              <View style={styles.emptyBox}>
                <MaterialCommunityIcons name="history" size={48} color={theme.muted} />
                <Text style={styles.emptyText}>No historical workout sessions recorded yet.</Text>
              </View>
            )}
          </ScrollView>
        );

      case 'Memberships':
        const membershipsList = data?.memberships || [];
        return (
          <FlatList
            data={membershipsList}
            keyExtractor={(item, index) => index.toString()}
            ListHeaderComponent={() => (
              <Text style={styles.summaryText}>{membershipsList.length} Active & Past Memberships</Text>
            )}
            ListEmptyComponent={() => (
              <View style={styles.emptyBox}>
                <MaterialCommunityIcons name="card-account-details-outline" size={48} color={theme.muted} />
                <Text style={styles.emptyText}>No active or past memberships found.</Text>
              </View>
            )}
            renderItem={({ item }) => (
              <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <View style={styles.cardHeader}>
                  <Text style={[styles.planName, { color: theme.heading }]}>{item.plan_name || 'Gym Membership'}</Text>
                  <View style={[styles.statusBadge, { backgroundColor: (item.status === 'active') ? '#4CAF5022' : '#FF980022', borderColor: (item.status === 'active') ? '#4CAF50' : '#FF9800' }]}>
                    <Text style={{ color: (item.status === 'active') ? '#4CAF50' : '#FF9800', fontSize: 10, fontWeight: 'bold' }}>{(item.status || 'EXPIRED').toUpperCase()}</Text>
                  </View>
                </View>
                <Text style={[styles.gymName, { color: theme.textSecondary }]}>{item.gym_name || 'Vyayamai Fitness Center'}</Text>
                <View style={styles.dateRow}>
                  <Text style={{ color: theme.textPrimary }}>{item.start_date ? new Date(item.start_date).toLocaleDateString('en-GB') : ''}</Text>
                  <MaterialCommunityIcons name="arrow-right" size={16} color={theme.textSecondary} />
                  <Text style={{ color: theme.textPrimary }}>{item.status === 'active' || !item.end_date ? 'Present' : new Date(item.end_date).toLocaleDateString('en-GB')}</Text>
                </View>
                <Text style={[styles.price, { color: theme.primary }]}>₹{item.amount_paid || 0}</Text>
              </View>
            )}
          />
        );

      case 'Trainers':
        const trainerList = data?.trainer_history || [];
        return (
          <FlatList
            data={trainerList}
            keyExtractor={(item, index) => index.toString()}
            ListEmptyComponent={() => (
              <View style={styles.emptyBox}>
                <MaterialCommunityIcons name="account-tie-outline" size={48} color={theme.muted} />
                <Text style={styles.emptyText}>No coach assignment history found.</Text>
              </View>
            )}
            renderItem={({ item }) => (
              <View style={[styles.rowItem, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <MaterialCommunityIcons name="account-tie" size={28} color={theme.primary} />
                <View style={{ flex: 1, marginLeft: 16 }}>
                  <Text style={[styles.trainerName, { color: theme.heading }]}>{item.trainer_name || 'Personal Coach'}</Text>
                  <Text style={{ color: theme.textSecondary, fontSize: 12, marginTop: 2 }}>
                    Assigned: {item.from_date ? new Date(item.from_date).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }) : ''} ({item.to_date})
                  </Text>
                </View>
              </View>
            )}
          />
        );

      case 'Health':
        const healthList = data?.health_metrics || [];
        return (
          <FlatList
            data={healthList}
            keyExtractor={(item, index) => index.toString()}
            ListEmptyComponent={() => (
              <View style={styles.emptyBox}>
                <MaterialCommunityIcons name="heart-pulse" size={48} color={theme.muted} />
                <Text style={styles.emptyText}>No health biometric measurements logged yet.</Text>
              </View>
            )}
            renderItem={({ item, index }) => (
              <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <Text style={[styles.dateText, { color: theme.textSecondary }]}>{item.recorded_at ? new Date(item.recorded_at).toLocaleDateString() : 'Today'}</Text>
                <View style={styles.metricsGrid}>
                  <View style={styles.metric}>
                    <Text style={styles.metricLabel}>Weight</Text>
                    <Text style={[styles.metricVal, { color: theme.heading }]}>{item.weight_kg || '70'} kg</Text>
                  </View>
                  <View style={styles.metric}>
                    <Text style={styles.metricLabel}>BMI</Text>
                    <Text style={[styles.metricVal, { color: theme.primary }]}>{item.bmi || '22.0'}</Text>
                  </View>
                  <View style={styles.metric}>
                    <Text style={styles.metricLabel}>Body Fat</Text>
                    <Text style={[styles.metricVal, { color: theme.heading }]}>{item.body_fat_percentage || '18'}%</Text>
                  </View>
                </View>
                {item.notes ? <Text style={[styles.notes, { color: theme.textSecondary }]}>{item.notes}</Text> : null}
              </View>
            )}
          />
        );

      case 'Nutrition':
        const nutriList = data?.nutrition_summary || [];
        return (
          <FlatList
            data={nutriList}
            keyExtractor={(item, index) => index.toString()}
            ListEmptyComponent={() => (
              <View style={styles.emptyBox}>
                <MaterialCommunityIcons name="food-off" size={48} color={theme.muted} />
                <Text style={styles.emptyText}>No historical daily nutrition logs recorded.</Text>
              </View>
            )}
            renderItem={({ item }) => (
              <View style={[styles.nutritionRow, { borderBottomColor: theme.border }]}>
                <Text style={[styles.dateLabel, { color: theme.textSecondary }]}>{item.log_date ? new Date(item.log_date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) : 'Today'}</Text>
                <View style={styles.nutriMain}>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <MaterialCommunityIcons name="fire" size={16} color={theme.primary} />
                    <Text style={{ color: theme.heading, fontWeight: 'bold', marginLeft: 4 }}>{item.total_calories} kcal</Text>
                  </View>
                  <Text style={{ color: theme.textSecondary, fontSize: 12 }}>P: {item.total_protein}g | C: {item.total_carbs}g | F: {item.total_fat}g</Text>
                </View>
              </View>
            )}
          />
        );

      case 'Documents':
        const docList = data?.blood_documents || [];
        return (
          <FlatList
            data={docList}
            keyExtractor={(item, index) => index.toString()}
            ListEmptyComponent={() => (
              <View style={styles.emptyBox}>
                <MaterialCommunityIcons name="file-pdf-box" size={48} color={theme.muted} />
                <Text style={styles.emptyText}>No blood report documents uploaded yet.</Text>
              </View>
            )}
            renderItem={({ item }) => (
              <View style={[styles.rowItem, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <MaterialCommunityIcons name="file-pdf-box" size={32} color={theme.error} />
                <View style={{ flex: 1, marginLeft: 16 }}>
                  <Text style={[styles.docName, { color: theme.heading }]}>Blood Report Medical PDF</Text>
                  <Text style={{ color: theme.textSecondary, fontSize: 12 }}>{item.recorded_at ? new Date(item.recorded_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Recent'}</Text>
                </View>
                {item.blood_report_url ? (
                  <TouchableOpacity style={[styles.viewBtn, { backgroundColor: theme.primary }]} onPress={() => Linking.openURL(item.blood_report_url).catch(() => {})}>
                    <Text style={{ color: theme.onPrimary, fontWeight: 'bold' }}>View</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            )}
          />
        );
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <MaterialCommunityIcons name="arrow-left" size={24} color={theme.primary} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.heading }]}>Member History</Text>
        <View style={{ width: 24 }} />
      </View>

      <View style={styles.tabBar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {tabs.map(tab => (
            <TouchableOpacity key={tab} onPress={() => setActiveTab(tab)} style={[styles.tab, activeTab === tab && { borderBottomColor: theme.primary }]}>
              <Text style={[styles.tabText, { color: activeTab === tab ? theme.primary : theme.textSecondary }]}>{tab}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      <View style={styles.content}>
        {loading ? (
          <View style={styles.center}><ActivityIndicator size="large" color={theme.primary} /></View>
        ) : !hasAnyHistory && activeTab === 'Memberships' ? (
          /* STATE A — NEW ACCOUNT WITH NO HISTORY */
          <View style={styles.emptyBox}>
            <MaterialCommunityIcons name="folder-text-outline" size={60} color={theme.muted} />
            <Text style={[styles.emptyStateTitle, { color: theme.heading }]}>No history to show yet.</Text>
            <Text style={[styles.emptyStateSub, { color: theme.textSecondary }]}>
              Your fitness journey history will appear here as you complete workouts and activities.
            </Text>
          </View>
        ) : (
          renderTabContent()
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 60, paddingBottom: 10 },
  backBtn: { padding: 4 },
  headerTitle: { fontSize: 20, fontWeight: 'bold' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  tabBar: { height: 50, borderBottomWidth: 1, borderBottomColor: '#303030' },
  tab: { paddingHorizontal: 18, justifyContent: 'center', borderBottomWidth: 3, borderBottomColor: 'transparent' },
  tabText: { fontSize: 13, fontWeight: 'bold' },
  content: { flex: 1, padding: 16 },
  summaryText: { fontSize: 13, color: '#909090', marginBottom: 12, fontWeight: 'bold' },
  sectionBox: { padding: 18, borderRadius: 20, borderWidth: 1, marginBottom: 16 },
  sectionHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 },
  sectionBoxTitle: { fontSize: 16, fontWeight: 'bold' },
  workoutItem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1 },
  workoutTitle: { fontSize: 15, fontWeight: 'bold' },
  workoutSub: { fontSize: 12, marginTop: 2 },
  badgeTag: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, borderWidth: 1 },
  badgeTagText: { fontSize: 10, fontWeight: 'bold' },
  emptyRecentBox: { alignItems: 'center', paddingVertical: 16 },
  emptyRecentTitle: { fontSize: 15, fontWeight: 'bold', marginTop: 8 },
  emptyRecentSub: { fontSize: 12, marginTop: 2 },
  card: { padding: 16, borderRadius: 16, borderWidth: 1, marginBottom: 12 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  planName: { fontSize: 16, fontWeight: 'bold' },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, borderWidth: 1 },
  gymName: { fontSize: 13, marginTop: 4 },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12 },
  price: { fontSize: 15, fontWeight: 'bold' },
  rowItem: { flexDirection: 'row', alignItems: 'center', padding: 16, borderRadius: 16, borderWidth: 1, marginBottom: 12 },
  trainerName: { fontSize: 16, fontWeight: 'bold' },
  emptyBox: { alignItems: 'center', justifyContent: 'center', paddingVertical: 40, paddingHorizontal: 20 },
  emptyText: { textAlign: 'center', marginTop: 12, color: '#909090', fontSize: 14 },
  emptyStateTitle: { fontSize: 18, fontWeight: 'bold', marginTop: 16, textAlign: 'center' },
  emptyStateSub: { fontSize: 13, textAlign: 'center', marginTop: 6, lineHeight: 18 },
  dateText: { fontSize: 12, marginBottom: 8 },
  metricsGrid: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  metric: { alignItems: 'center' },
  metricLabel: { fontSize: 10, color: '#909090' },
  metricVal: { fontSize: 15, fontWeight: 'bold', marginTop: 2 },
  notes: { fontSize: 12, marginTop: 12, fontStyle: 'italic' },
  nutritionRow: { flexDirection: 'row', paddingVertical: 12, borderBottomWidth: 1, alignItems: 'center' },
  dateLabel: { width: 60, fontSize: 12, fontWeight: 'bold' },
  nutriMain: { flex: 1, gap: 4 },
  docName: { fontSize: 15, fontWeight: 'bold' },
  viewBtn: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 8 }
});

export default MemberHistoryScreen;
