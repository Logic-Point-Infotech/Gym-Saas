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
  Modal,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  getMembershipPlans,
  getCurrentMembership,
  createCashPaymentRequestApi,
  getPaymentStatusApi,
} from '../api/membershipApi';
import theme, { SIZES } from '../constants/theme';

const DEFAULT_PLANS = [
  {
    id: 'plan_silver_no_trainer',
    name: 'Silver Starter Plan',
    tier: 'Silver',
    description: 'Basic gym access & weight floor',
    price: 1499,
    duration_months: 1,
    includes_trainer: false,
    benefits: ['Full Gym & Weight Floor Access', 'Cardio Zone Access', 'Locker Room & Shower Access']
  },
  {
    id: 'plan_silver_trainer',
    name: 'Silver Coaching Plan',
    tier: 'Silver',
    description: 'Gym access with assigned personal coach',
    price: 2499,
    duration_months: 1,
    includes_trainer: true,
    benefits: ['Full Gym & Weight Floor Access', 'Personal Trainer Support', 'Monthly Form Assessment', 'Customized Routine']
  },
  {
    id: 'plan_gold_no_trainer',
    name: 'Gold Pro Plan',
    tier: 'Gold',
    description: 'Full gym access, sauna & classes',
    price: 2999,
    duration_months: 3,
    includes_trainer: false,
    benefits: ['Full Gym & Weight Floor Access', 'Group Fitness Classes', 'Steam & Sauna Access', 'Locker Room & Shower Access']
  },
  {
    id: 'plan_gold_trainer',
    name: 'Gold Pro Coaching Plan',
    tier: 'Gold',
    description: 'Full gym access with personal trainer',
    price: 4999,
    duration_months: 3,
    includes_trainer: true,
    benefits: ['Full Gym & Weight Floor Access', 'Personal Trainer Support', 'Personalized Workout & Diet Plan', 'Weekly Body Composition Check']
  },
  {
    id: 'plan_diamond_no_trainer',
    name: 'Diamond Elite Plan',
    tier: 'Diamond',
    description: '24/7 All-Access VIP Pass',
    price: 5999,
    duration_months: 6,
    includes_trainer: false,
    benefits: ['24/7 All-Access VIP Gym Pass', 'All Group Classes & Recovery Zone', 'Free Guest Pass (1/month)', 'VIP Locker & Towel Service']
  },
  {
    id: 'plan_diamond_trainer',
    name: 'Diamond VIP Coaching Plan',
    tier: 'Diamond',
    description: '24/7 VIP Access with Dedicated Coach',
    price: 8999,
    duration_months: 6,
    includes_trainer: true,
    benefits: ['24/7 All-Access VIP Gym Pass', 'Dedicated Personal Coach', 'Customized Workout & Diet Strategy', 'Bi-weekly Lab Wellness Summary', 'Unlimited Recovery Zone Access']
  }
];

const MembershipScreen = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const [plans, setPlans] = useState([]);
  const [currentMembership, setCurrentMembership] = useState(null);
  const [latestPaymentRequest, setLatestPaymentRequest] = useState(null);

  const [selectedTier, setSelectedTier] = useState('Gold');
  const [includesTrainer, setIncludesTrainer] = useState(true);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [paymentModalVisible, setPaymentModalVisible] = useState(false);
  const [pendingPlan, setPendingPlan] = useState(null);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [plansRes, currentRes, statusRes] = await Promise.all([
        getMembershipPlans().catch(() => null),
        getCurrentMembership().catch(() => null),
        getPaymentStatusApi().catch(() => null)
      ]);

      const fetchedPlans = (plansRes && Array.isArray(plansRes.data) && plansRes.data.length > 0)
        ? plansRes.data
        : DEFAULT_PLANS;

      setPlans(fetchedPlans);
      setCurrentMembership(currentRes);
      setLatestPaymentRequest(statusRes?.latestPaymentRequest || null);
    } catch (err) {
      console.warn('[Membership Fetch Error]', err.message);
      setPlans(DEFAULT_PLANS);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const activePlans = plans.length > 0 ? plans : DEFAULT_PLANS;

  const filteredPlans = activePlans.filter(p =>
    (p.tier || '').toLowerCase() === selectedTier.toLowerCase() &&
    (p.includes_trainer === includesTrainer || p.includesTrainer === includesTrainer)
  );

  const activePlan = filteredPlans[0] ||
    activePlans.find(p => (p.tier || '').toLowerCase() === selectedTier.toLowerCase()) ||
    activePlans[0];

  const handleOpenPaymentModal = () => {
    if (!activePlan) return;
    setPendingPlan(activePlan);
    setPaymentModalVisible(true);
  };

  const handleOnlinePaymentMethod = (methodName) => {
    Alert.alert(
      `${methodName} Coming Soon`,
      `Online ${methodName} checkout will be available in an upcoming update.\n\nFor now, please select 'Pay by Cash' and confirm ₹${pendingPlan?.price} with your gym admin.`
    );
  };

  const handlePayByCash = async () => {
    if (!pendingPlan) return;

    setSubmitting(true);
    try {
      const res = await createCashPaymentRequestApi({
        plan_id: pendingPlan.id,
        plan_name: pendingPlan.name,
        plan_tier: pendingPlan.tier,
        duration_months: pendingPlan.duration_months || 1,
        includes_trainer: pendingPlan.includes_trainer || pendingPlan.includesTrainer || false,
        amount: pendingPlan.price
      });

      setPaymentModalVisible(false);
      setSubmitting(false);

      Alert.alert(
        'Cash Payment Request Submitted ✨',
        res.message || `Your cash payment request for ₹${pendingPlan.price} has been submitted! Please hand over cash to your gym admin. Your membership will activate automatically once confirmed by your admin.`,
        [{ text: 'OK', onPress: () => fetchData() }]
      );
    } catch (err) {
      setSubmitting(false);
      const errMsg = err.message || 'Failed to submit cash payment request';
      Alert.alert('Cash Payment Request', errMsg, [{ text: 'OK', onPress: () => fetchData() }]);
    }
  };

  const getPaymentStatusBadge = () => {
    if (!latestPaymentRequest) return null;

    const status = latestPaymentRequest.payment_status;
    let badgeBg = theme.warning + '22';
    let badgeBorder = theme.warning;
    let badgeText = 'CASH VERIFICATION PENDING';

    if (status === 'CONFIRMED') {
      badgeBg = theme.success + '22';
      badgeBorder = theme.success;
      badgeText = 'PAYMENT SUCCESSFUL';
    } else if (status === 'REJECTED') {
      badgeBg = theme.error + '22';
      badgeBorder = theme.error;
      badgeText = 'PAYMENT REJECTED';
    } else if (status === 'FAILED') {
      badgeBg = theme.error + '22';
      badgeBorder = theme.error;
      badgeText = 'PAYMENT FAILED';
    }

    return (
      <View style={[styles.pendingRequestCard, { backgroundColor: theme.surface, borderColor: badgeBorder }]}>
        <View style={styles.activeHeader}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.activeLabel, { color: theme.textSecondary }]}>LATEST PAYMENT STATUS</Text>
            <Text style={[styles.activeTitle, { color: theme.heading }]}>{latestPaymentRequest.plan_name}</Text>
            <Text style={{ color: theme.primary, fontWeight: 'bold', fontSize: 16, marginTop: 2 }}>₹{latestPaymentRequest.amount}</Text>
          </View>
          <View style={[styles.statusBadge, { backgroundColor: badgeBg, borderColor: badgeBorder }]}>
            <Text style={[styles.statusText, { color: badgeBorder }]}>{badgeText}</Text>
          </View>
        </View>

        {status === 'PENDING_ADMIN_CONFIRMATION' && (
          <Text style={{ color: theme.textPrimary, fontSize: 13, marginTop: 10, lineHeight: 18 }}>
            Hand over ₹{latestPaymentRequest.amount} cash to your Gym Admin. Your membership features will automatically unlock as soon as your admin confirms receipt.
          </Text>
        )}

        {status === 'REJECTED' && (
          <Text style={{ color: theme.error, fontSize: 13, marginTop: 10, lineHeight: 18 }}>
            Reason: {latestPaymentRequest.rejection_reason || 'Cash payment was not received by gym admin.'}
          </Text>
        )}
      </View>
    );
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
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 12) + 10 }]}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <MaterialCommunityIcons name="arrow-left" size={24} color={theme.primary} />
        </TouchableOpacity>

        <Text style={[styles.appTitle, { color: theme.heading }]} numberOfLines={1}>VyayamAI Memberships</Text>

        <TouchableOpacity onPress={() => navigation.navigate('Trainer')}>
          <MaterialCommunityIcons name="account-search-outline" size={24} color={theme.primary} />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 20) + 28 }]}>
        {/* Active Membership Card */}
        {currentMembership && (
          <View style={[styles.activeCard, { backgroundColor: theme.surface, borderColor: theme.primary }]}>
            <View style={styles.activeHeader}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.activeLabel, { color: theme.textSecondary }]}>CURRENT ACTIVE PLAN</Text>
                <Text style={[styles.activeTitle, { color: theme.heading }]} numberOfLines={2}>{currentMembership.plan_name}</Text>
              </View>
              <View style={[styles.statusBadge, { backgroundColor: theme.primary + '22', borderColor: theme.primary, flexShrink: 0 }]}>
                <Text style={[styles.statusText, { color: theme.primary }]}>{currentMembership.status?.toUpperCase()}</Text>
              </View>
            </View>

            <View style={styles.activeDetailsRow}>
              <View style={styles.detailCol}>
                <Text style={[styles.colLabel, { color: theme.textSecondary }]}>GYM</Text>
                <Text style={[styles.colVal, { color: theme.heading }]}>{currentMembership.gym_name || 'VyayamAI Studio'}</Text>
              </View>
              <View style={styles.detailCol}>
                <Text style={[styles.colLabel, { color: theme.textSecondary }]}>VALID UNTIL</Text>
                <Text style={[styles.colVal, { color: theme.primary }]}>
                  {currentMembership.end_date ? new Date(currentMembership.end_date).toLocaleDateString() : 'Active'}
                </Text>
              </View>
              <View style={styles.detailCol}>
                <Text style={[styles.colLabel, { color: theme.textSecondary }]}>COACH</Text>
                <Text style={[styles.colVal, { color: theme.heading }]}>{currentMembership.trainer_name || (currentMembership.includes_trainer ? 'Not Assigned' : 'No Coach')}</Text>
              </View>
            </View>
          </View>
        )}

        {/* Latest Payment Status Badge */}
        {getPaymentStatusBadge()}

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
            <MaterialCommunityIcons name="account-off-outline" size={17} color={!includesTrainer ? theme.primary : theme.textSecondary} />
            <Text
              style={{ color: !includesTrainer ? theme.primary : theme.textSecondary, fontWeight: 'bold', fontSize: 12.5, flexShrink: 1 }}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.85}
            >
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
            <MaterialCommunityIcons name="account-tie-hat" size={17} color={includesTrainer ? theme.primary : theme.textSecondary} />
            <Text
              style={{ color: includesTrainer ? theme.primary : theme.textSecondary, fontWeight: 'bold', fontSize: 12.5, flexShrink: 1 }}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.85}
            >
              With Trainer
            </Text>
          </TouchableOpacity>
        </View>

        {/* Plan Feature Card */}
        {activePlan && (
          <View style={[styles.planCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={styles.planHeader}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[styles.planTierBadge, { color: theme.primary }]}>{(activePlan.tier || 'Gold').toUpperCase()} TIER</Text>
                <Text style={[styles.planName, { color: theme.heading }]} numberOfLines={2}>{activePlan.name}</Text>
                <Text style={[styles.planDesc, { color: theme.textSecondary }]}>{activePlan.description}</Text>
              </View>
              <View style={styles.priceBox}>
                <Text style={[styles.priceVal, { color: theme.primary }]} numberOfLines={1}>₹{activePlan.price}</Text>
                <Text style={[styles.priceSub, { color: theme.textSecondary }]} numberOfLines={1}>/ {activePlan.duration_months || 1} Mo</Text>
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

            <TouchableOpacity
              style={[styles.activateBtn, { backgroundColor: theme.primary }]}
              onPress={handleOpenPaymentModal}
              disabled={submitting}
            >
              <MaterialCommunityIcons name="credit-card-outline" size={22} color={theme.onPrimary} />
              <Text style={[styles.activateBtnText, { color: theme.onPrimary }]}>
                Pay ₹{activePlan.price}
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>

      {/* Payment Gateway & Method Selection Modal */}
      {pendingPlan && (
        <Modal visible={paymentModalVisible} transparent animationType="slide">
          <View style={styles.modalBg}>
            <View style={[styles.modalContent, { backgroundColor: theme.surface, borderColor: theme.border, paddingBottom: Math.max(insets.bottom, 20) + 12 }]}>
              <View style={styles.modalHeaderRow}>
                <Text style={[styles.modalTitle, { color: theme.heading }]}>Checkout Payment</Text>
                <TouchableOpacity onPress={() => setPaymentModalVisible(false)}>
                  <MaterialCommunityIcons name="close" size={24} color={theme.heading} />
                </TouchableOpacity>
              </View>

              <View style={[styles.summaryCard, { backgroundColor: theme.background, borderColor: theme.border }]}>
                <Text style={[styles.summaryPlanName, { color: theme.heading }]}>{pendingPlan.name}</Text>
                <Text style={[styles.summarySub, { color: theme.textSecondary }]}>
                  {(pendingPlan.includes_trainer || pendingPlan.includesTrainer) ? 'Includes Personal Trainer' : 'Without Trainer'} • {pendingPlan.duration_months || 1} Month
                </Text>
                <View style={styles.summaryPriceRow}>
                  <Text style={[styles.summaryTotalLabel, { color: theme.textSecondary }]}>AMOUNT PAYABLE</Text>
                  <Text style={[styles.summaryTotalVal, { color: theme.primary }]}>₹{pendingPlan.price}</Text>
                </View>
              </View>

              <Text style={[styles.methodSectionTitle, { color: theme.heading }]}>Choose Payment Method:</Text>

              {/* Online Method 1: UPI */}
              <TouchableOpacity
                style={[styles.paymentMethodOption, { backgroundColor: theme.background, borderColor: theme.border }]}
                onPress={() => handleOnlinePaymentMethod('UPI')}
              >
                <MaterialCommunityIcons name="qrcode-scan" size={24} color={theme.primary} />
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={[styles.methodName, { color: theme.heading }]}>UPI Payment (Google Pay / PhonePe / Paytm)</Text>
                  <Text style={[styles.methodSub, { color: theme.textSecondary }]}>Instant online payment via UPI ID</Text>
                </View>
                <MaterialCommunityIcons name="chevron-right" size={20} color={theme.textSecondary} />
              </TouchableOpacity>

              {/* Online Method 2: Credit / Debit Card */}
              <TouchableOpacity
                style={[styles.paymentMethodOption, { backgroundColor: theme.background, borderColor: theme.border }]}
                onPress={() => handleOnlinePaymentMethod('Credit/Debit Card')}
              >
                <MaterialCommunityIcons name="credit-card" size={24} color={theme.primary} />
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={[styles.methodName, { color: theme.heading }]}>Credit / Debit Card</Text>
                  <Text style={[styles.methodSub, { color: theme.textSecondary }]}>Visa, MasterCard, RuPay</Text>
                </View>
                <MaterialCommunityIcons name="chevron-right" size={20} color={theme.textSecondary} />
              </TouchableOpacity>

              {/* Online Method 3: Net Banking */}
              <TouchableOpacity
                style={[styles.paymentMethodOption, { backgroundColor: theme.background, borderColor: theme.border }]}
                onPress={() => handleOnlinePaymentMethod('Net Banking')}
              >
                <MaterialCommunityIcons name="bank" size={24} color={theme.primary} />
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={[styles.methodName, { color: theme.heading }]}>Net Banking</Text>
                  <Text style={[styles.methodSub, { color: theme.textSecondary }]}>All major Indian banks</Text>
                </View>
                <MaterialCommunityIcons name="chevron-right" size={20} color={theme.textSecondary} />
              </TouchableOpacity>

              {/* Method 4: Pay by Cash */}
              <TouchableOpacity
                style={[styles.paymentMethodOption, { backgroundColor: theme.primary + '1A', borderColor: theme.primary }]}
                onPress={handlePayByCash}
                disabled={submitting}
              >
                {submitting ? (
                  <ActivityIndicator color={theme.primary} />
                ) : (
                  <>
                    <MaterialCommunityIcons name="cash-multiple" size={24} color={theme.primary} />
                    <View style={{ flex: 1, marginLeft: 12 }}>
                      <Text style={[styles.methodName, { color: theme.heading, fontWeight: 'bold' }]}>Pay by Cash</Text>
                      <Text style={[styles.methodSub, { color: theme.textSecondary }]}>Submit request & hand over cash to Gym Admin</Text>
                    </View>
                    <MaterialCommunityIcons name="check-circle" size={20} color={theme.primary} />
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingBottom: 16 },
  backBtn: { padding: 4 },
  appTitle: { fontSize: 19, fontWeight: 'bold', flex: 1, textAlign: 'center', marginHorizontal: 8 },
  content: { padding: SIZES.padding },
  activeCard: { padding: 20, borderRadius: 20, borderWidth: 1, marginBottom: 20 },
  pendingRequestCard: { padding: 18, borderRadius: 20, borderWidth: 1.5, marginBottom: 20 },
  activeHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
  activeLabel: { fontSize: 10, fontWeight: 'bold', letterSpacing: 1 },
  activeTitle: { fontSize: 17, fontWeight: 'bold', marginTop: 4 },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, borderWidth: 1, flexShrink: 0 },
  statusText: { fontSize: 10, fontWeight: 'bold' },
  activeDetailsRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, marginTop: 16, paddingTop: 16, borderTopWidth: 1, borderTopColor: '#303030' },
  detailCol: { flex: 1, minWidth: 0 },
  colLabel: { fontSize: 9, fontWeight: 'bold' },
  colVal: { fontSize: 13, fontWeight: 'bold', marginTop: 2 },
  sectionTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 14 },
  tierSelector: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  tierBtn: { flex: 1, height: 48, borderRadius: 14, borderWidth: 1, justifyContent: 'center', alignItems: 'center' },
  variationRow: { flexDirection: 'row', gap: 10, marginBottom: 24 },
  variationBtn: { flex: 1, height: 48, borderRadius: 14, borderWidth: 1, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, paddingHorizontal: 10 },
  planCard: { padding: 20, borderRadius: 24, borderWidth: 1, marginBottom: 40 },
  planHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 },
  planTierBadge: { fontSize: 11, fontWeight: 'bold', letterSpacing: 1 },
  planName: { fontSize: 19, fontWeight: 'bold', marginTop: 2 },
  planDesc: { fontSize: 13, marginTop: 4, lineHeight: 18 },
  priceBox: { alignItems: 'flex-end', flexShrink: 0 },
  priceVal: { fontSize: 24, fontWeight: 'bold' },
  priceSub: { fontSize: 11, marginTop: 2 },
  dividerLine: { height: 1, backgroundColor: '#303030', marginVertical: 16 },
  benefitsHeader: { fontSize: 14, fontWeight: 'bold', marginBottom: 12 },
  benefitsList: { gap: 10 },
  benefitRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  benefitText: { fontSize: 14 },
  activateBtn: { flexDirection: 'row', gap: 10, height: 56, borderRadius: 16, justifyContent: 'center', alignItems: 'center', marginTop: 24 },
  activateBtnText: { fontSize: 16, fontWeight: 'bold' },
  modalBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'flex-end' },
  modalContent: { borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 24, borderWidth: 1 },
  modalHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  modalTitle: { fontSize: 20, fontWeight: 'bold' },
  summaryCard: { padding: 16, borderRadius: 16, borderWidth: 1, marginBottom: 20 },
  summaryPlanName: { fontSize: 18, fontWeight: 'bold' },
  summarySub: { fontSize: 13, marginTop: 2 },
  summaryPriceRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#303030' },
  summaryTotalLabel: { fontSize: 11, fontWeight: 'bold', letterSpacing: 1 },
  summaryTotalVal: { fontSize: 22, fontWeight: 'bold' },
  methodSectionTitle: { fontSize: 16, fontWeight: 'bold', marginBottom: 12 },
  paymentMethodOption: { flexDirection: 'row', alignItems: 'center', padding: 14, borderRadius: 16, borderWidth: 1, marginBottom: 12 },
  methodName: { fontSize: 14, fontWeight: '600' },
  methodSub: { fontSize: 11, marginTop: 2 }
});

export default MembershipScreen;
