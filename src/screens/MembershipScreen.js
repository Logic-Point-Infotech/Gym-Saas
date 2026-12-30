// src/screens/MembershipScreen.js
// Flow: No Gym -> Find & Join Gym in Your City -> View ONLY that gym's real membership plans
import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Modal,
  TextInput,
  RefreshControl,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  getAvailableGyms,
  joinGymApi,
  getMembershipPlans,
  getCurrentMembership,
  createCashPaymentRequestApi,
  getPaymentStatusApi,
} from '../api/membershipApi';
import { getProfile } from '../api/profileApi';
import GymLogo from '../components/GymLogo';
import FadeInView from '../components/FadeInView';
import theme, { SIZES } from '../constants/theme';
import { STORAGE_KEYS, safeParseJson } from '../utils/helpers';

const MembershipScreen = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const [profile, setProfile] = useState(null);
  const [plans, setPlans] = useState([]);
  const [currentMembership, setCurrentMembership] = useState(null);
  const [latestPaymentRequest, setLatestPaymentRequest] = useState(null);

  // Gym Directory state (shown when client has no gym_id)
  const [gyms, setGyms] = useState([]);
  const [cities, setCities] = useState([]);
  const [selectedCity, setSelectedCity] = useState('All');
  const [gymSearch, setGymSearch] = useState('');
  const [joiningGymId, setJoiningGymId] = useState(null);
  const [loadingGyms, setLoadingGyms] = useState(false);

  const [selectedTier, setSelectedTier] = useState('All');
  const [includesTrainer, setIncludesTrainer] = useState(true);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [paymentModalVisible, setPaymentModalVisible] = useState(false);
  const [pendingPlan, setPendingPlan] = useState(null);

  const loadGyms = useCallback(async (cityFilter = 'All', searchQuery = '') => {
    setLoadingGyms(true);
    try {
      const res = await getAvailableGyms({
        city: cityFilter === 'All' ? '' : cityFilter,
        search: searchQuery.trim(),
      });
      setGyms(Array.isArray(res?.data) ? res.data : []);
      if (Array.isArray(res?.cities) && cityFilter === 'All' && !searchQuery.trim()) {
        setCities(res.cities);
      }
    } catch (err) {
      console.warn('[Gyms Fetch Error]', err.message);
      setGyms([]);
    } finally {
      setLoadingGyms(false);
    }
  }, []);

  const fetchData = useCallback(async () => {
    try {
      const [profileRes, currentRes, statusRes] = await Promise.all([
        getProfile().catch(() => null),
        getCurrentMembership().catch(() => null),
        getPaymentStatusApi().catch(() => null),
      ]);

      setProfile(profileRes);
      setCurrentMembership(currentRes);
      setLatestPaymentRequest(statusRes?.latestPaymentRequest || null);

      const gymId = profileRes?.gym_id || null;
      if (gymId) {
        const plansRes = await getMembershipPlans(gymId).catch(() => null);
        setPlans(Array.isArray(plansRes?.data) ? plansRes.data : []);
      } else {
        setPlans([]);
        await loadGyms(selectedCity, gymSearch);
      }
    } catch (err) {
      console.warn('[Membership Fetch Error]', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [loadGyms, selectedCity, gymSearch]);

  useEffect(() => {
    fetchData();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const onRefresh = () => {
    setRefreshing(true);
    fetchData();
  };

  const handleCitySelect = (city) => {
    setSelectedCity(city);
    loadGyms(city, gymSearch);
  };

  const handleSearchChange = (text) => {
    setGymSearch(text);
    loadGyms(selectedCity, text);
  };

  const handleJoinGym = (gym) => {
    Alert.alert(
      `Join ${gym.name}?`,
      `Connect your account to ${gym.name}${gym.city ? ` (${gym.city})` : ''} to view and choose from their membership plans.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Join Gym',
          onPress: async () => {
            setJoiningGymId(gym.id);
            try {
              const res = await joinGymApi(gym.id);
              // Keep cached user in sync so Home / Profile reflect gym immediately
              const rawUser = await AsyncStorage.getItem(STORAGE_KEYS.USER);
              if (rawUser) {
                const parsed = safeParseJson(rawUser, {});
                await AsyncStorage.setItem(
                  STORAGE_KEYS.USER,
                  JSON.stringify({
                    ...parsed,
                    gym_id: gym.id,
                    gym_name: gym.name,
                    gym_logo_url: gym.logo_url || null,
                  })
                );
              }
              Alert.alert('Gym Joined', res?.message || `Welcome to ${gym.name}!`);
              setLoading(true);
              await fetchData();
            } catch (err) {
              Alert.alert('Unable to Join', err?.response?.data?.message || err?.message || 'Could not join this gym.');
            } finally {
              setJoiningGymId(null);
            }
          },
        },
      ]
    );
  };

  const gymId = profile?.gym_id || null;
  const gymName = profile?.gym_name || profile?.gymName || 'Your Gym';

  // Unique tiers published by THIS gym
  const availableTiers = ['All', ...Array.from(new Set(plans.map((p) => p.tier).filter(Boolean)))];

  const matchingPlans = plans.filter((p) => {
    const tierMatch = selectedTier === 'All' || (p.tier || '').toLowerCase() === selectedTier.toLowerCase();
    const pIncludesTrainer = p.includes_trainer === true || p.includesTrainer === true;
    const trainerMatch = pIncludesTrainer === includesTrainer;
    return tierMatch && trainerMatch;
  });

  const displayPlans =
    matchingPlans.length > 0
      ? matchingPlans
      : plans.filter((p) => selectedTier === 'All' || (p.tier || '').toLowerCase() === selectedTier.toLowerCase());

  const handleOpenPaymentModal = (plan) => {
    if (!plan) return;
    setPendingPlan(plan);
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
        plan_tier: pendingPlan.tier || 'Standard',
        duration_months: pendingPlan.duration_months || 1,
        includes_trainer: pendingPlan.includes_trainer || pendingPlan.includesTrainer || false,
        amount: pendingPlan.price,
        gym_id: gymId,
      });

      setPaymentModalVisible(false);
      setSubmitting(false);

      Alert.alert(
        'Cash Payment Request Submitted',
        res.message || `Your cash payment request for ₹${pendingPlan.price} has been submitted! Please hand over cash to your gym admin.`,
        [{ text: 'OK', onPress: () => fetchData() }]
      );
    } catch (err) {
      setSubmitting(false);
      Alert.alert('Cash Payment Request', err?.response?.data?.message || err?.message || 'Failed to submit request.');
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
            Hand over ₹{latestPaymentRequest.amount} cash to your Gym Admin. Your membership unlocks automatically once confirmed.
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

        <Text style={[styles.appTitle, { color: theme.heading }]} numberOfLines={1}>
          {gymId ? 'Gym Memberships' : 'Find a Gym'}
        </Text>

        <TouchableOpacity onPress={() => navigation.navigate('Trainer')}>
          <MaterialCommunityIcons name="account-search-outline" size={24} color={theme.primary} />
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 20) + 40 }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} />}
      >
        {/* CASE 1: Client is NOT in any gym -> Show Gym Directory in Their City */}
        {!gymId ? (
          <FadeInView>
            <View style={[styles.infoBanner, { backgroundColor: theme.surface, borderColor: theme.primary + '66' }]}>
              <MaterialCommunityIcons name="map-marker-radius" size={24} color={theme.primary} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.infoTitle, { color: theme.heading }]}>Join a Gym First</Text>
                <Text style={[styles.infoSub, { color: theme.textSecondary }]}>
                  Select a gym in your city below. Once joined, you’ll see only that gym’s official membership plans.
                </Text>
              </View>
            </View>

            {/* Search bar */}
            <View style={[styles.searchBox, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <MaterialCommunityIcons name="magnify" size={20} color={theme.textSecondary} />
              <TextInput
                style={[styles.searchInput, { color: theme.heading }]}
                placeholder="Search by city, area or gym name..."
                placeholderTextColor={theme.textSecondary}
                value={gymSearch}
                onChangeText={handleSearchChange}
              />
              {gymSearch.length > 0 && (
                <TouchableOpacity onPress={() => handleSearchChange('')}>
                  <MaterialCommunityIcons name="close-circle" size={18} color={theme.textSecondary} />
                </TouchableOpacity>
              )}
            </View>

            {/* City Filter Chips */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.cityRow}>
              {['All', ...cities].map((city) => {
                const active = selectedCity === city;
                return (
                  <TouchableOpacity
                    key={city}
                    style={[
                      styles.cityChip,
                      {
                        backgroundColor: active ? theme.primary : theme.surface,
                        borderColor: active ? theme.primary : theme.border,
                      },
                    ]}
                    onPress={() => handleCitySelect(city)}
                  >
                    <Text style={{ color: active ? theme.onPrimary : theme.heading, fontWeight: '700', fontSize: 12.5 }}>
                      {city === 'All' ? 'All Cities' : city}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {loadingGyms ? (
              <ActivityIndicator color={theme.primary} style={{ marginVertical: 28 }} />
            ) : gyms.length === 0 ? (
              <View style={[styles.emptyCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <MaterialCommunityIcons name="store-search-outline" size={40} color={theme.textSecondary} />
                <Text style={[styles.emptyTitle, { color: theme.heading }]}>No Gyms Found</Text>
                <Text style={[styles.emptySub, { color: theme.textSecondary }]}>
                  Try another city or ask your gym admin to register on VyayamAI and share your Member ID ({profile?.member_id || 'Pending'}).
                </Text>
              </View>
            ) : (
              gyms.map((gym) => (
                <View key={gym.id} style={[styles.gymCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                  <View style={styles.gymCardTop}>
                    <GymLogo logoUrl={gym.logo_url} size={48} borderRadius={12} />
                    <View style={{ flex: 1, marginLeft: 12, minWidth: 0 }}>
                      <Text style={[styles.gymName, { color: theme.heading }]} numberOfLines={1}>{gym.name}</Text>
                      <Text style={[styles.gymLoc, { color: theme.textSecondary }]} numberOfLines={2}>
                        {[gym.address, gym.city, gym.state].filter(Boolean).join(', ') || 'Location not listed'}
                      </Text>
                      <Text style={[styles.gymMeta, { color: theme.primary }]}>
                        {gym.plan_count > 0 ? `${gym.plan_count} plan${gym.plan_count === 1 ? '' : 's'} available` : 'Plans configured by gym admin'}
                      </Text>
                    </View>
                  </View>

                  <TouchableOpacity
                    style={[styles.joinGymBtn, { backgroundColor: theme.primary, opacity: joiningGymId === gym.id ? 0.65 : 1 }]}
                    onPress={() => handleJoinGym(gym)}
                    disabled={joiningGymId != null}
                  >
                    {joiningGymId === gym.id ? (
                      <ActivityIndicator color={theme.onPrimary} size="small" />
                    ) : (
                      <>
                        <MaterialCommunityIcons name="check-decagram" size={18} color={theme.onPrimary} />
                        <Text style={[styles.joinGymBtnText, { color: theme.onPrimary }]}>Join Gym</Text>
                      </>
                    )}
                  </TouchableOpacity>
                </View>
              ))
            )}
          </FadeInView>
        ) : (
          /* CASE 2: Client IS in a gym -> Show ONLY that gym's official plans */
          <FadeInView>
            <View style={[styles.joinedGymBar, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <GymLogo logoUrl={profile?.gym_logo_url} size={40} borderRadius={10} />
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={[styles.activeLabel, { color: theme.textSecondary }]}>YOUR GYM</Text>
                <Text style={[styles.gymName, { color: theme.heading }]} numberOfLines={1}>{gymName}</Text>
              </View>
            </View>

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
                    <Text style={[styles.colVal, { color: theme.heading }]}>{gymName}</Text>
                  </View>
                  <View style={styles.detailCol}>
                    <Text style={[styles.colLabel, { color: theme.textSecondary }]}>VALID UNTIL</Text>
                    <Text style={[styles.colVal, { color: theme.primary }]}>
                      {currentMembership.end_date ? new Date(currentMembership.end_date).toLocaleDateString() : 'Active'}
                    </Text>
                  </View>
                  <View style={styles.detailCol}>
                    <Text style={[styles.colLabel, { color: theme.textSecondary }]}>COACH</Text>
                    <Text style={[styles.colVal, { color: theme.heading }]}>
                      {currentMembership.trainer_name || (currentMembership.includes_trainer ? 'Not Assigned' : 'No Coach')}
                    </Text>
                  </View>
                </View>
              </View>
            )}

            {/* Latest Payment Status Badge */}
            {getPaymentStatusBadge()}

            {plans.length === 0 ? (
              <View style={[styles.emptyCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <MaterialCommunityIcons name="clipboard-text-clock-outline" size={40} color={theme.warning} />
                <Text style={[styles.emptyTitle, { color: theme.heading }]}>No Plans Published Yet</Text>
                <Text style={[styles.emptySub, { color: theme.textSecondary }]}>
                  {gymName} hasn’t added membership plans yet. Please contact your gym admin to set up plans and pricing.
                </Text>
              </View>
            ) : (
              <>
                {availableTiers.length > 2 && (
                  <>
                    <Text style={[styles.sectionTitle, { color: theme.heading }]}>Select Membership Tier</Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.cityRow}>
                      {availableTiers.map((t) => (
                        <TouchableOpacity
                          key={t}
                          style={[
                            styles.cityChip,
                            {
                              backgroundColor: selectedTier === t ? theme.primary : theme.surface,
                              borderColor: selectedTier === t ? theme.primary : theme.border,
                            },
                          ]}
                          onPress={() => setSelectedTier(t)}
                        >
                          <Text style={{ color: selectedTier === t ? theme.onPrimary : theme.textPrimary, fontWeight: 'bold', fontSize: 13 }}>
                            {t}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                  </>
                )}

                <View style={styles.variationRow}>
                  <TouchableOpacity
                    style={[
                      styles.variationBtn,
                      {
                        backgroundColor: !includesTrainer ? theme.surface : 'transparent',
                        borderColor: !includesTrainer ? theme.primary : theme.border,
                      },
                    ]}
                    onPress={() => setIncludesTrainer(false)}
                  >
                    <MaterialCommunityIcons name="account-off-outline" size={17} color={!includesTrainer ? theme.primary : theme.textSecondary} />
                    <Text style={{ color: !includesTrainer ? theme.primary : theme.textSecondary, fontWeight: 'bold', fontSize: 12.5 }}>
                      Without Trainer
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.variationBtn,
                      {
                        backgroundColor: includesTrainer ? theme.surface : 'transparent',
                        borderColor: includesTrainer ? theme.primary : theme.border,
                      },
                    ]}
                    onPress={() => setIncludesTrainer(true)}
                  >
                    <MaterialCommunityIcons name="account-tie-hat" size={17} color={includesTrainer ? theme.primary : theme.textSecondary} />
                    <Text style={{ color: includesTrainer ? theme.primary : theme.textSecondary, fontWeight: 'bold', fontSize: 12.5 }}>
                      With Trainer
                    </Text>
                  </TouchableOpacity>
                </View>

                {displayPlans.map((plan) => (
                  <View key={plan.id} style={[styles.planCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                    <View style={styles.planHeader}>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={[styles.planTierBadge, { color: theme.primary }]}>
                          {(plan.tier || 'STANDARD').toUpperCase()} TIER
                        </Text>
                        <Text style={[styles.planName, { color: theme.heading }]} numberOfLines={2}>{plan.name}</Text>
                        {plan.description ? (
                          <Text style={[styles.planDesc, { color: theme.textSecondary }]}>{plan.description}</Text>
                        ) : null}
                      </View>
                      <View style={styles.priceBox}>
                        <Text style={[styles.priceVal, { color: theme.primary }]} numberOfLines={1}>₹{plan.price}</Text>
                        <Text style={[styles.priceSub, { color: theme.textSecondary }]} numberOfLines={1}>/ {plan.duration_months || 1} Mo</Text>
                      </View>
                    </View>

                    {Array.isArray(plan.benefits) && plan.benefits.length > 0 && (
                      <>
                        <View style={styles.dividerLine} />
                        <Text style={[styles.benefitsHeader, { color: theme.heading }]}>Package Benefits Included:</Text>
                        <View style={styles.benefitsList}>
                          {plan.benefits.map((benefit, idx) => (
                            <View key={idx} style={styles.benefitRow}>
                              <MaterialCommunityIcons name="check-circle" size={18} color={theme.success} />
                              <Text style={[styles.benefitText, { color: theme.textPrimary }]}>{benefit}</Text>
                            </View>
                          ))}
                        </View>
                      </>
                    )}

                    <TouchableOpacity
                      style={[styles.activateBtn, { backgroundColor: theme.primary }]}
                      onPress={() => handleOpenPaymentModal(plan)}
                      disabled={submitting}
                    >
                      <MaterialCommunityIcons name="credit-card-outline" size={22} color={theme.onPrimary} />
                      <Text style={[styles.activateBtnText, { color: theme.onPrimary }]}>
                        Pay ₹{plan.price}
                      </Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </>
            )}
          </FadeInView>
        )}
      </ScrollView>

      {/* Payment Modal */}
      {pendingPlan && (
        <Modal visible={paymentModalVisible} transparent animationType="slide" onRequestClose={() => setPaymentModalVisible(false)}>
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
                  {gymName} • {(pendingPlan.includes_trainer || pendingPlan.includesTrainer) ? 'With Trainer' : 'Without Trainer'} • {pendingPlan.duration_months || 1} Mo
                </Text>
                <View style={styles.summaryPriceRow}>
                  <Text style={[styles.summaryTotalLabel, { color: theme.textSecondary }]}>AMOUNT PAYABLE</Text>
                  <Text style={[styles.summaryTotalVal, { color: theme.primary }]}>₹{pendingPlan.price}</Text>
                </View>
              </View>

              <Text style={[styles.methodSectionTitle, { color: theme.heading }]}>Choose Payment Method:</Text>

              <TouchableOpacity
                style={[styles.paymentMethodOption, { backgroundColor: theme.background, borderColor: theme.border }]}
                onPress={() => handleOnlinePaymentMethod('UPI')}
              >
                <MaterialCommunityIcons name="qrcode-scan" size={24} color={theme.primary} />
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={[styles.methodName, { color: theme.heading }]}>UPI Payment (GPay / PhonePe / Paytm)</Text>
                  <Text style={[styles.methodSub, { color: theme.textSecondary }]}>Instant online payment via UPI ID</Text>
                </View>
                <MaterialCommunityIcons name="chevron-right" size={20} color={theme.textSecondary} />
              </TouchableOpacity>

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
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingBottom: 14 },
  backBtn: { padding: 4 },
  appTitle: { fontSize: 19, fontWeight: 'bold', flex: 1, textAlign: 'center', marginHorizontal: 8 },
  content: { padding: SIZES.padding },
  infoBanner: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', padding: 14, borderRadius: 16, borderWidth: 1, marginBottom: 14 },
  infoTitle: { fontSize: 15, fontWeight: '700', marginBottom: 2 },
  infoSub: { fontSize: 12.5, lineHeight: 17 },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 46, borderRadius: 14, borderWidth: 1, paddingHorizontal: 14, marginBottom: 12 },
  searchInput: { flex: 1, fontSize: 14, paddingVertical: 0 },
  cityRow: { gap: 8, paddingBottom: 14 },
  cityChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18, borderWidth: 1 },
  gymCard: { padding: 16, borderRadius: 18, borderWidth: 1, marginBottom: 12 },
  gymCardTop: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  gymName: { fontSize: 16, fontWeight: '700' },
  gymLoc: { fontSize: 12.5, marginTop: 2, lineHeight: 17 },
  gymMeta: { fontSize: 11.5, fontWeight: '600', marginTop: 4 },
  joinGymBtn: { height: 44, borderRadius: 12, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6 },
  joinGymBtnText: { fontSize: 14, fontWeight: '700' },
  joinedGymBar: { flexDirection: 'row', alignItems: 'center', padding: 14, borderRadius: 16, borderWidth: 1, marginBottom: 16 },
  emptyCard: { padding: 28, borderRadius: 20, borderWidth: 1, alignItems: 'center', marginTop: 8 },
  emptyTitle: { fontSize: 16, fontWeight: '700', marginTop: 10 },
  emptySub: { fontSize: 13, textAlign: 'center', marginTop: 6, lineHeight: 19 },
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
  sectionTitle: { fontSize: 16, fontWeight: 'bold', marginBottom: 10 },
  variationRow: { flexDirection: 'row', gap: 10, marginBottom: 18 },
  variationBtn: { flex: 1, height: 46, borderRadius: 14, borderWidth: 1, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, paddingHorizontal: 10 },
  planCard: { padding: 20, borderRadius: 22, borderWidth: 1, marginBottom: 16 },
  planHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 },
  planTierBadge: { fontSize: 11, fontWeight: 'bold', letterSpacing: 1 },
  planName: { fontSize: 19, fontWeight: 'bold', marginTop: 2 },
  planDesc: { fontSize: 13, marginTop: 4, lineHeight: 18 },
  priceBox: { alignItems: 'flex-end', flexShrink: 0 },
  priceVal: { fontSize: 24, fontWeight: 'bold' },
  priceSub: { fontSize: 11, marginTop: 2 },
  dividerLine: { height: 1, backgroundColor: '#303030', marginVertical: 14 },
  benefitsHeader: { fontSize: 14, fontWeight: 'bold', marginBottom: 10 },
  benefitsList: { gap: 8 },
  benefitRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  benefitText: { fontSize: 13.5 },
  activateBtn: { flexDirection: 'row', gap: 10, height: 52, borderRadius: 14, justifyContent: 'center', alignItems: 'center', marginTop: 20 },
  activateBtnText: { fontSize: 15.5, fontWeight: 'bold' },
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
  methodSub: { fontSize: 11, marginTop: 2 },
});

export default MembershipScreen;
