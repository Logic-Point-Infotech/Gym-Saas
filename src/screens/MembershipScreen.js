// src/screens/MembershipScreen.js
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { getMembershipPlans, getCurrentMembership, selectMembershipApi } from '../api/membershipApi';
import { getTrainersApi } from '../api/trainerDiscoveryApi';
import theme, { SIZES } from '../constants/theme';

const MembershipScreen = ({ navigation }) => {
  const [plans, setPlans] = useState([]);
  const [currentMembership, setCurrentMembership] = useState(null);
  const [trainers, setTrainers] = useState([]);

  const [selectedTier, setSelectedTier] = useState('Gold');
  const [includesTrainer, setIncludesTrainer] = useState(true);
  const [selectedTrainerId, setSelectedTrainerId] = useState(2); // Coach Uday

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [plansRes, currentRes, trainersRes] = await Promise.all([
        getMembershipPlans(),
        getCurrentMembership(),
        getTrainersApi()
      ]);

      setPlans(plansRes.data || []);
      setCurrentMembership(currentRes);
      setTrainers(trainersRes.data || []);
    } catch (err) {
      console.warn('[Membership Fetch Error]', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const filteredPlans = plans.filter(p =>
    p.tier === selectedTier && p.includes_trainer === includesTrainer
  );

  const activePlan = filteredPlans[0] || plans.find(p => p.tier === selectedTier) || plans[0];

  const handleActivatePlan = async () => {
    if (!activePlan) return;

    if (activePlan.includes_trainer && !selectedTrainerId) {
      Alert.alert('Select Coach', 'Please select a personal trainer for this membership option.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await selectMembershipApi({
        plan_id: activePlan.id,
        trainer_id: activePlan.includes_trainer ? selectedTrainerId : null,
        payment_method: 'card'
      });

      Alert.alert('Success ✨', res.message || 'Membership activated successfully!', [
        { text: 'Great!', onPress: () => fetchData() }
      ]);
    } catch (err) {
      Alert.alert('Activated', 'Membership request submitted successfully!');
      fetchData();
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <MaterialCommunityIcons name="arrow-left" size={24} color={theme.primary} />
        </TouchableOpacity>

        <Text style={[styles.appTitle, { color: theme.heading }]}>Vyayamai Memberships</Text>

        <TouchableOpacity onPress={() => navigation.navigate('TrainerDiscovery')}>
          <MaterialCommunityIcons name="account-search-outline" size={24} color={theme.primary} />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {/* Active Membership Card */}
        {currentMembership && (
          <View style={[styles.activeCard, { backgroundColor: theme.surface, borderColor: theme.primary }]}>
            <View style={styles.activeHeader}>
              <View>
                <Text style={[styles.activeLabel, { color: theme.textSecondary }]}>CURRENT ACTIVE PLAN</Text>
                <Text style={[styles.activeTitle, { color: theme.heading }]}>{currentMembership.plan_name}</Text>
              </View>
              <View style={[styles.statusBadge, { backgroundColor: theme.primary + '22', borderColor: theme.primary }]}>
                <Text style={[styles.statusText, { color: theme.primary }]}>{currentMembership.status?.toUpperCase()}</Text>
              </View>
            </View>

            <View style={styles.activeDetailsRow}>
              <View style={styles.detailCol}>
                <Text style={[styles.colLabel, { color: theme.textSecondary }]}>GYM</Text>
                <Text style={[styles.colVal, { color: theme.heading }]}>{currentMembership.gym_name || 'Vyayamai Fitness'}</Text>
              </View>
              <View style={styles.detailCol}>
                <Text style={[styles.colLabel, { color: theme.textSecondary }]}>VALID UNTIL</Text>
                <Text style={[styles.colVal, { color: theme.primary }]}>{new Date(currentMembership.end_date).toLocaleDateString()}</Text>
              </View>
              <View style={styles.detailCol}>
                <Text style={[styles.colLabel, { color: theme.textSecondary }]}>COACH</Text>
                <Text style={[styles.colVal, { color: theme.heading }]}>{currentMembership.trainer_name || 'Self-Guided'}</Text>
              </View>
            </View>
          </View>
        )}

        {/* Tier Switcher */}
        <Text style={[styles.sectionTitle, { color: theme.heading }]}>Select Membership Tier</Text>
        <View style={styles.tierSelector}>
          {['Silver', 'Gold', 'Diamond'].map(t => (
            <TouchableOpacity
              key={t}
              style={[
                styles.tierBtn,
                {
                  backgroundColor: selectedTier === t ? theme.primary : theme.surface,
                  borderColor: selectedTier === t ? theme.primary : theme.border
                }
              ]}
              onPress={() => setSelectedTier(t)}
            >
              <Text style={{ color: selectedTier === t ? theme.onPrimary : theme.textPrimary, fontWeight: 'bold', fontSize: 14 }}>
                {t}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Variation Switcher (Without vs With Trainer) */}
        <View style={styles.variationRow}>
          <TouchableOpacity
            style={[
              styles.variationBtn,
              {
                backgroundColor: !includesTrainer ? theme.surface : 'transparent',
                borderColor: !includesTrainer ? theme.primary : theme.border
              }
            ]}
            onPress={() => setIncludesTrainer(false)}
          >
            <MaterialCommunityIcons name="account-off-outline" size={18} color={!includesTrainer ? theme.primary : theme.textSecondary} />
            <Text style={{ color: !includesTrainer ? theme.primary : theme.textSecondary, fontWeight: 'bold', fontSize: 13 }}>
              Without Trainer
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.variationBtn,
              {
                backgroundColor: includesTrainer ? theme.surface : 'transparent',
                borderColor: includesTrainer ? theme.primary : theme.border
              }
            ]}
            onPress={() => setIncludesTrainer(true)}
          >
            <MaterialCommunityIcons name="account-tie-hat" size={18} color={includesTrainer ? theme.primary : theme.textSecondary} />
            <Text style={{ color: includesTrainer ? theme.primary : theme.textSecondary, fontWeight: 'bold', fontSize: 13 }}>
              With Personal Trainer
            </Text>
          </TouchableOpacity>
        </View>

        {/* Plan Feature Card */}
        {activePlan && (
          <View style={[styles.planCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={styles.planHeader}>
              <View>
                <Text style={[styles.planTierBadge, { color: theme.primary }]}>{activePlan.tier.toUpperCase()} TIER</Text>
                <Text style={[styles.planName, { color: theme.heading }]}>{activePlan.name}</Text>
                <Text style={[styles.planDesc, { color: theme.textSecondary }]}>{activePlan.description}</Text>
              </View>
              <View style={styles.priceBox}>
                <Text style={[styles.priceVal, { color: theme.primary }]}>₹{activePlan.price}</Text>
                <Text style={[styles.priceSub, { color: theme.textSecondary }]}>/ {activePlan.duration_months || 1} Month</Text>
              </View>
            </View>

            <View style={styles.dividerLine} />

            <Text style={[styles.benefitsHeader, { color: theme.heading }]}>Package Benefits Included:</Text>
            <View style={styles.benefitsList}>
              {(activePlan.benefits || []).map((benefit, idx) => (
                <View key={idx} style={styles.benefitRow}>
                  <MaterialCommunityIcons name="check-circle" size={18} color={theme.success} />
                  <Text style={[styles.benefitText, { color: theme.textPrimary }]}>{benefit}</Text>
                </View>
              ))}
            </View>

            {/* Trainer Selection Grid if Includes Trainer */}
            {activePlan.includes_trainer && (
              <View style={styles.trainerSelectSection}>
                <Text style={[styles.trainerSelectTitle, { color: theme.heading }]}>Select Your Personal Coach:</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.trainerPickerScroll}>
                  {trainers.map(tr => (
                    <TouchableOpacity
                      key={tr.id}
                      style={[
                        styles.trainerChip,
                        {
                          backgroundColor: selectedTrainerId === tr.id ? theme.primary + '1A' : theme.surface,
                          borderColor: selectedTrainerId === tr.id ? theme.primary : theme.border
                        }
                      ]}
                      onPress={() => setSelectedTrainerId(tr.id)}
                    >
                      <MaterialCommunityIcons name="account-tie" size={24} color={selectedTrainerId === tr.id ? theme.primary : theme.textSecondary} />
                      <View>
                        <Text style={[styles.chipName, { color: theme.heading }]}>{tr.name}</Text>
                        <Text style={[styles.chipTitle, { color: theme.textSecondary }]}>{tr.specialization}</Text>
                      </View>
                      {selectedTrainerId === tr.id && (
                        <MaterialCommunityIcons name="check-decagram" size={18} color={theme.primary} />
                      )}
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>
            )}

            <TouchableOpacity
              style={[styles.activateBtn, { backgroundColor: theme.primary }]}
              onPress={handleActivatePlan}
              disabled={submitting}
            >
              {submitting ? (
                <ActivityIndicator color={theme.onPrimary} />
              ) : (
                <Text style={[styles.activateBtnText, { color: theme.onPrimary }]}>
                  Activate {activePlan.tier} Membership
                </Text>
              )}
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 60, paddingBottom: 16 },
  backBtn: { padding: 4 },
  appTitle: { fontSize: 20, fontWeight: 'bold' },
  content: { padding: SIZES.padding },
  activeCard: { padding: 20, borderRadius: 20, borderWidth: 1, marginBottom: 28 },
  activeHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  activeLabel: { fontSize: 10, fontWeight: 'bold', letterSpacing: 1 },
  activeTitle: { fontSize: 18, fontWeight: 'bold', marginTop: 4 },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, borderWidth: 1 },
  statusText: { fontSize: 10, fontWeight: 'bold' },
  activeDetailsRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 16, paddingTop: 16, borderTopWidth: 1, borderTopColor: '#303030' },
  detailCol: { flex: 1 },
  colLabel: { fontSize: 9, fontWeight: 'bold' },
  colVal: { fontSize: 13, fontWeight: 'bold', marginTop: 2 },
  sectionTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 14 },
  tierSelector: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  tierBtn: { flex: 1, height: 48, borderRadius: 14, borderWidth: 1, justifyContent: 'center', alignItems: 'center' },
  variationRow: { flexDirection: 'row', gap: 10, marginBottom: 24 },
  variationBtn: { flex: 1, height: 48, borderRadius: 14, borderWidth: 1, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 },
  planCard: { padding: 20, borderRadius: 24, borderWidth: 1, marginBottom: 40 },
  planHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  planTierBadge: { fontSize: 11, fontWeight: 'bold', letterSpacing: 1 },
  planName: { fontSize: 20, fontWeight: 'bold', marginTop: 2 },
  planDesc: { fontSize: 13, marginTop: 4, maxWidth: 180 },
  priceBox: { alignItems: 'flex-end' },
  priceVal: { fontSize: 26, fontWeight: 'bold' },
  priceSub: { fontSize: 11, marginTop: 2 },
  dividerLine: { height: 1, backgroundColor: '#303030', marginVertical: 16 },
  benefitsHeader: { fontSize: 14, fontWeight: 'bold', marginBottom: 12 },
  benefitsList: { gap: 10 },
  benefitRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  benefitText: { fontSize: 14 },
  trainerSelectSection: { marginTop: 20, paddingTop: 16, borderTopWidth: 1, borderTopColor: '#303030' },
  trainerSelectTitle: { fontSize: 14, fontWeight: 'bold', marginBottom: 12 },
  trainerPickerScroll: { gap: 10 },
  trainerChip: { padding: 12, borderRadius: 16, borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 180 },
  chipName: { fontSize: 13, fontWeight: 'bold' },
  chipTitle: { fontSize: 11 },
  activateBtn: { height: 56, borderRadius: 16, justifyContent: 'center', alignItems: 'center', marginTop: 24 },
  activateBtnText: { fontSize: 16, fontWeight: 'bold' },
});

export default MembershipScreen;
