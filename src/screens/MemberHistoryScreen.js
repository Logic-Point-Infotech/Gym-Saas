// src/screens/MemberHistoryScreen.js
import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, ActivityIndicator, Linking, ScrollView } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { getMemberHistory } from '../api/profileApi';
import theme, { SIZES } from '../constants/theme';

const MemberHistoryScreen = ({ navigation }) => {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState({
    memberships: [],
    trainer_history: [],
    health_metrics: [],
    nutrition_summary: [],
    blood_documents: []
  });
  const [activeTab, setActiveTab] = useState('Memberships');

  const fetchData = async () => {
    try {
      setLoading(true);
      const history = await getMemberHistory();
      if (history) {
        setData({
          memberships: history.memberships || [],
          trainer_history: history.trainer_history || [],
          health_metrics: history.health_metrics || [],
          nutrition_summary: history.nutrition_summary || [],
          blood_documents: history.blood_documents || []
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

  const tabs = ['Memberships', 'Trainers', 'Health', 'Nutrition', 'Documents'];

  const renderTabContent = () => {
    switch (activeTab) {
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
                  <Text style={[styles.planName, { color: theme.heading }]}>{item.plan_name || 'Gold Elite Membership'}</Text>
                  <View style={[styles.statusBadge, { backgroundColor: (item.status === 'active' || !item.status) ? '#4CAF5022' : '#FF980022', borderColor: (item.status === 'active' || !item.status) ? '#4CAF50' : '#FF9800' }]}>
                    <Text style={{ color: (item.status === 'active' || !item.status) ? '#4CAF50' : '#FF9800', fontSize: 10, fontWeight: 'bold' }}>{(item.status || 'ACTIVE').toUpperCase()}</Text>
                  </View>
                </View>
                <Text style={[styles.gymName, { color: theme.textSecondary }]}>{item.gym_name || 'Vyayamai Fitness Center'}</Text>
                <View style={styles.dateRow}>
                  <Text style={{ color: theme.textPrimary }}>{item.start_date ? new Date(item.start_date).toLocaleDateString('en-GB') : '01 Jan 2026'}</Text>
                  <MaterialCommunityIcons name="arrow-right" size={16} color={theme.textSecondary} />
                  <Text style={{ color: theme.textPrimary }}>{item.status === 'active' || !item.end_date ? 'Present' : new Date(item.end_date).toLocaleDateString('en-GB')}</Text>
                </View>
                <Text style={[styles.price, { color: theme.primary }]}>₹{item.amount_paid || 4499}</Text>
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
                  <Text style={[styles.trainerName, { color: theme.heading }]}>{item.trainer_name || 'Coach Uday Patil'}</Text>
                  <Text style={{ color: theme.textSecondary, fontSize: 12, marginTop: 2 }}>
                    {item.from_date ? new Date(item.from_date).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }) : 'Jan 2026'} - {item.to_date === 'Present' || !item.to_date ? 'Present' : new Date(item.to_date).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })}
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
              <View style={[styles.card, { backgroundColor: index === 0 ? theme.surface : theme.surface, borderColor: theme.border }]}>
                <Text style={[styles.dateText, { color: theme.textSecondary }]}>{item.recorded_at ? new Date(item.recorded_at).toLocaleDateString() : 'Today'}</Text>
                <View style={styles.metricsGrid}>
                  <View style={styles.metric}>
                    <Text style={styles.metricLabel}>Weight</Text>
                    <Text style={[styles.metricVal, { color: theme.heading }]}>{item.weight_kg || '78.5'} kg</Text>
                  </View>
                  <View style={styles.metric}>
                    <Text style={styles.metricLabel}>BMI</Text>
                    <Text style={[styles.metricVal, { color: theme.primary }]}>{item.bmi || '24.2'}</Text>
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
        const avg = nutriList.length > 0 ? {
          cal: Math.round(nutriList.reduce((a, b) => a + (parseFloat(b.total_calories) || 0), 0) / nutriList.length),
          pro: Math.round(nutriList.reduce((a, b) => a + (parseFloat(b.total_protein) || 0), 0) / nutriList.length),
          carb: Math.round(nutriList.reduce((a, b) => a + (parseFloat(b.total_carbs) || 0), 0) / nutriList.length),
          fat: Math.round(nutriList.reduce((a, b) => a + (parseFloat(b.total_fat) || 0), 0) / nutriList.length),
        } : null;

        return (
          <FlatList
            data={nutriList}
            keyExtractor={(item, index) => index.toString()}
            ListHeaderComponent={() => avg && (
              <View style={[styles.avgCard, { backgroundColor: theme.primary + '14', borderColor: theme.primary }]}>
                <Text style={[styles.avgTitle, { color: theme.primary }]}>30-Day Nutrition Averages</Text>
                <View style={styles.metricsGrid}>
                  <View style={styles.metric}><Text style={styles.metricLabel}>Calories</Text><Text style={styles.metricVal}>{avg.cal}</Text></View>
                  <View style={styles.metric}><Text style={styles.metricLabel}>Protein</Text><Text style={styles.metricVal}>{avg.pro}g</Text></View>
                  <View style={styles.metric}><Text style={styles.metricLabel}>Carbs</Text><Text style={styles.metricVal}>{avg.carb}g</Text></View>
                  <View style={styles.metric}><Text style={styles.metricLabel}>Fat</Text><Text style={styles.metricVal}>{avg.fat}g</Text></View>
                </View>
              </View>
            )}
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
        <Text style={[styles.headerTitle, { color: theme.heading }]}>5-Tab Member History</Text>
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
  tab: { paddingHorizontal: 20, justifyContent: 'center', borderBottomWidth: 3, borderBottomColor: 'transparent' },
  tabText: { fontSize: 14, fontWeight: 'bold' },
  content: { flex: 1, padding: 16 },
  summaryText: { fontSize: 14, color: '#909090', marginBottom: 16 },
  card: { padding: 16, borderRadius: 16, borderWidth: 1, marginBottom: 16 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  planName: { fontSize: 17, fontWeight: 'bold' },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, borderWidth: 1 },
  gymName: { fontSize: 13, marginTop: 4 },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12 },
  price: { fontSize: 16, fontWeight: 'bold', marginTop: 12 },
  rowItem: { flexDirection: 'row', alignItems: 'center', padding: 16, borderRadius: 16, borderWidth: 1, marginBottom: 12 },
  trainerName: { fontSize: 16, fontWeight: 'bold' },
  emptyBox: { alignItems: 'center', justifyContent: 'center', paddingVertical: 40 },
  emptyText: { textAlign: 'center', marginTop: 12, color: '#909090', fontSize: 14 },
  dateText: { fontSize: 12, marginBottom: 8 },
  metricsGrid: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  metric: { alignItems: 'center' },
  metricLabel: { fontSize: 10, color: '#909090' },
  metricVal: { fontSize: 15, fontWeight: 'bold', marginTop: 2 },
  notes: { fontSize: 12, marginTop: 12, fontStyle: 'italic' },
  avgCard: { padding: 16, borderRadius: 16, borderWidth: 1, marginBottom: 20 },
  avgTitle: { fontSize: 14, fontWeight: 'bold', marginBottom: 8 },
  nutritionRow: { flexDirection: 'row', paddingVertical: 12, borderBottomWidth: 1, alignItems: 'center' },
  dateLabel: { width: 60, fontSize: 12, fontWeight: 'bold' },
  nutriMain: { flex: 1, gap: 4 },
  docName: { fontSize: 15, fontWeight: 'bold' },
  viewBtn: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 8 }
});

export default MemberHistoryScreen;
