// src/screens/TrainerScreen.js
import React, { useState, useEffect, useContext, useCallback } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, ActivityIndicator, Alert, Modal, RefreshControl } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useTheme } from '../constants/ThemeContext';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SIZES } from '../constants/theme';
import { AuthContext } from '../context/AuthContext';
import { getProfile } from '../api/profileApi';
import { getCurrentMembership } from '../api/membershipApi';
import { getTrainersApi, requestTrainerAssignmentApi, unassignTrainerApi } from '../api/trainerDiscoveryApi';
import MembershipActivationCard from '../components/MembershipActivationCard';
import { getClientAccountState, CLIENT_ACCOUNT_STATES } from '../utils/membershipState';
import client from '../api/client';

const TrainerScreen = ({ navigation }) => {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const { user } = useContext(AuthContext);
  const clientId = user?.id;

  const [profile, setProfile] = useState(null);
  const [membership, setMembership] = useState(null);
  const [assignedTrainer, setAssignedTrainer] = useState(null);
  const [availableTrainers, setAvailableTrainers] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [messages, setMessages] = useState([]);
  const [inputMsg, setInputMsg] = useState('');
  const [loading, setLoading] = useState(true);
  const [isAssigning, setIsAssigning] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [selectedDetailTrainer, setSelectedDetailTrainer] = useState(null);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const [prof, mem] = await Promise.all([
        getProfile().catch(() => null),
        getCurrentMembership().catch(() => null)
      ]);
      setProfile(prof);
      setMembership(mem);

      const accountState = getClientAccountState(prof, mem, prof);

      // Fetch assigned trainer details if assigned
      if (accountState === CLIENT_ACCOUNT_STATES.ACTIVE_WITH_TRAINER_ASSIGNED && clientId) {
        const res = await client.get(`/allocations/client/${clientId}`).catch(() => null);
        const trainerData = res?.data?.data;
        setAssignedTrainer(trainerData);

        if (trainerData?.trainer_id) {
          const msgRes = await client.get(`/messages/conversation?user1=${clientId}&user2=${trainerData.trainer_id}`).catch(() => null);
          setMessages(msgRes?.data?.data || []);
        }
      } else {
        setAssignedTrainer(null);
        setMessages([]);
      }

      // Fetch gym-scoped trainers for discovery if unassigned
      if (accountState === CLIENT_ACCOUNT_STATES.ACTIVE_WITH_TRAINER_UNASSIGNED) {
        const targetGymId = prof?.gym_id || user?.gym_id || '';
        const trainersRes = await getTrainersApi('', targetGymId).catch(() => ({ data: [] }));
        const list = Array.isArray(trainersRes?.data) ? trainersRes.data : (Array.isArray(trainersRes) ? trainersRes : []);
        setAvailableTrainers(list);
      }
    } catch (err) {
      console.warn('[TrainerScreen Fetch Error]', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [clientId, user?.gym_id]);

  useFocusEffect(
    useCallback(() => {
      fetchData();
    }, [fetchData])
  );

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchData();
  }, [fetchData]);

  const accountState = getClientAccountState(profile, membership, profile);

  const handleSearch = async (text) => {
    setSearchQuery(text);
    try {
      const targetGymId = profile?.gym_id || user?.gym_id || '';
      const trainersRes = await getTrainersApi(text, targetGymId).catch(() => ({ data: [] }));
      const list = Array.isArray(trainersRes?.data) ? trainersRes.data : (Array.isArray(trainersRes) ? trainersRes : []);
      setAvailableTrainers(list);
    } catch (err) {
      console.warn('[Trainer Search Error]', err.message);
    }
  };

  const confirmAndAssignTrainer = (trainer) => {
    if (!trainer) return;
    Alert.alert(
      'Confirm Trainer Selection',
      `Do you want to select ${trainer.name} (${trainer.specialization || 'Certified Coach'}) as your personal trainer?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Confirm', onPress: () => executeTrainerAssignment(trainer) }
      ]
    );
  };

  const executeTrainerAssignment = async (trainer) => {
    if (isAssigning || !trainer) return;
    setIsAssigning(true);
    try {
      const trainerIdToRequest = trainer.id || trainer.trainer_id;
      const res = await requestTrainerAssignmentApi(trainerIdToRequest);
      setIsAssigning(false);
      setSelectedDetailTrainer(null);
      Alert.alert('Trainer Assigned ✨', res?.message || `${trainer.name} is now your assigned coach.`);
      fetchData();
    } catch (err) {
      setIsAssigning(false);
      Alert.alert('Assignment Error', err.message || 'Failed to assign trainer');
    }
  };

  const confirmUnassignTrainer = () => {
    if (!assignedTrainer) return;
    Alert.alert(
      'Disconnect Trainer',
      `Are you sure you want to disconnect from ${assignedTrainer.trainer_name || 'your coach'}? You will be able to choose another trainer from your gym.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Disconnect', style: 'destructive', onPress: executeUnassignTrainer }
      ]
    );
  };

  const executeUnassignTrainer = async () => {
    try {
      setLoading(true);
      await unassignTrainerApi();
      Alert.alert('Trainer Disconnected', 'You have been disconnected from your coach. You can now select another trainer from your gym.');
      fetchData();
    } catch (err) {
      Alert.alert('Error', err.message || 'Failed to disconnect trainer');
      fetchData();
    }
  };

  const handleSendMessage = async () => {
    if (!inputMsg.trim() || !assignedTrainer?.trainer_id) return;
    const msgText = inputMsg.trim();
    setInputMsg('');

    try {
      const res = await client.post('/messages/send', {
        receiver_id: assignedTrainer.trainer_id,
        message: msgText
      });
      setMessages(prev => [...prev, res.data?.data || { id: Date.now(), sender_id: clientId, receiver_id: assignedTrainer.trainer_id, message: msgText, created_at: new Date() }]);
    } catch (err) {
      Alert.alert('Error', 'Failed to send message to trainer.');
    }
  };

  if (loading && !refreshing) {
    return (
      <View style={[styles.container, styles.center, { backgroundColor: theme.background }]}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  // 1. MEMBERSHIP INACTIVE STATE
  if (accountState === CLIENT_ACCOUNT_STATES.MEMBERSHIP_INACTIVE) {
    return (
      <ScrollView
        style={[styles.container, { backgroundColor: theme.background }]}
        contentContainerStyle={{ paddingTop: 60 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} />}
      >
        <MembershipActivationCard
          featureName="Personal Trainer Discovery & Coaching"
          onActivate={() => navigation?.navigate('Membership')}
        />
      </ScrollView>
    );
  }

  // 2. ACTIVE MEMBERSHIP — WITHOUT TRAINER OPTION
  if (accountState === CLIENT_ACCOUNT_STATES.ACTIVE_WITHOUT_TRAINER) {
    return (
      <View style={[styles.container, { backgroundColor: theme.background }]}>
        <View style={[styles.header, { paddingTop: Math.max(insets.top, 12) + 10 }]}>
          <Text style={[styles.appTitle, { color: theme.heading }]}>Personal Coach</Text>
        </View>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} />}
        >
          <View style={[styles.lockedCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={[styles.lockIconBox, { backgroundColor: theme.primary + '1A', borderColor: theme.primary }]}>
              <MaterialCommunityIcons name="account-off-outline" size={48} color={theme.primary} />
            </View>
            <Text style={[styles.lockedTitle, { color: theme.heading }]}>No Trainer Included</Text>
            <Text style={[styles.lockedSub, { color: theme.textSecondary }]}>
              Your current membership plan ({membership?.plan_name || 'Basic Plan'}) does not include personal coaching. Upgrade to a Pro plan with trainer support to connect with a coach.
            </Text>
            <TouchableOpacity
              style={[styles.upgradeBtn, { backgroundColor: theme.primary }]}
              onPress={() => navigation?.navigate('Membership')}
            >
              <Text style={[styles.upgradeBtnText, { color: theme.onPrimary }]}>Upgrade Membership</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </View>
    );
  }

  // 3. ACTIVE MEMBERSHIP — WITH TRAINER OPTION, BUT UNASSIGNED (TRAINER DISCOVERY)
  if (accountState === CLIENT_ACCOUNT_STATES.ACTIVE_WITH_TRAINER_UNASSIGNED) {
    const trainerList = Array.isArray(availableTrainers) ? availableTrainers : [];

    return (
      <View style={[styles.container, { backgroundColor: theme.background }]}>
        <View style={[styles.header, { paddingTop: Math.max(insets.top, 12) + 10 }]}>
          <Text style={[styles.appTitle, { color: theme.heading }]}>Discover Gym Trainers</Text>
          <Text style={[styles.headerSub, { color: theme.textSecondary }]}>
            Select a personal trainer from {profile?.gym_name || profile?.gymName || 'your gym'}
          </Text>
        </View>

        {/* Search Bar */}
        <View style={styles.searchContainer}>
          <View style={[styles.searchBar, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <MaterialCommunityIcons name="magnify" size={20} color={theme.muted} />
            <TextInput
              style={[styles.searchInput, { color: theme.textPrimary }]}
              placeholder="Search trainers by name or ID..."
              placeholderTextColor={theme.muted}
              value={searchQuery}
              onChangeText={handleSearch}
            />
          </View>
        </View>

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} />}
        >
          {trainerList.length > 0 ? (
            trainerList.map(t => (
              <View key={t.id || t.trainer_id || Math.random().toString()} style={[styles.trainerCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <TouchableOpacity
                  style={styles.trainerCardMain}
                  onPress={() => setSelectedDetailTrainer(t)}
                >
                  <View style={[styles.avatarBox, { backgroundColor: theme.primary + '1A', borderColor: theme.primary }]}>
                    <MaterialCommunityIcons name="account-tie" size={40} color={theme.primary} />
                  </View>

                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={[styles.trainerCardName, { color: theme.heading }]}>{t.name}</Text>
                    <Text style={[styles.trainerCardSpec, { color: theme.primary }]}>{t.specialization || 'Certified Personal Coach'}</Text>
                    <Text style={[styles.trainerCardExp, { color: theme.textSecondary }]}>
                      ID: {t.trainer_id || t.id || 'Coach'} • {t.experience_years || 5} Years Exp.
                    </Text>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.selectBtn, { backgroundColor: theme.primary }]}
                  onPress={() => confirmAndAssignTrainer(t)}
                  disabled={isAssigning}
                >
                  <MaterialCommunityIcons name="account-check" size={18} color={theme.onPrimary} />
                  <Text style={[styles.selectBtnText, { color: theme.onPrimary }]}>Select Trainer</Text>
                </TouchableOpacity>
              </View>
            ))
          ) : (
            <View style={[styles.emptyBox, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <MaterialCommunityIcons name="account-search-outline" size={48} color={theme.muted} />
              <Text style={[styles.emptyTitle, { color: theme.heading }]}>No Trainers Found</Text>
              <Text style={[styles.emptySub, { color: theme.textSecondary }]}>
                No personal trainers match your search in your gym. Please check back soon or contact your gym owner.
              </Text>
            </View>
          )}
        </ScrollView>

        {/* Modal for Trainer Detail Overview */}
        {selectedDetailTrainer && (
          <Modal transparent animationType="slide" visible={!!selectedDetailTrainer}>
            <View style={styles.modalBg}>
              <View style={[styles.modalCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <TouchableOpacity style={styles.closeBtn} onPress={() => setSelectedDetailTrainer(null)}>
                  <MaterialCommunityIcons name="close" size={24} color={theme.heading} />
                </TouchableOpacity>

                <View style={[styles.avatarBoxLarge, { backgroundColor: theme.primary + '1A', borderColor: theme.primary }]}>
                  <MaterialCommunityIcons name="account-tie" size={54} color={theme.primary} />
                </View>

                <Text style={[styles.modalName, { color: theme.heading }]}>{selectedDetailTrainer.name}</Text>
                <Text style={[styles.modalSpec, { color: theme.primary }]}>{selectedDetailTrainer.specialization}</Text>
                <Text style={[styles.modalBio, { color: theme.textPrimary }]}>{selectedDetailTrainer.bio}</Text>

                <TouchableOpacity
                  style={[styles.selectBtnLarge, { backgroundColor: theme.primary }]}
                  onPress={() => confirmAndAssignTrainer(selectedDetailTrainer)}
                >
                  <Text style={[styles.selectBtnTextLarge, { color: theme.onPrimary }]}>Confirm & Select Trainer</Text>
                </TouchableOpacity>
              </View>
            </View>
          </Modal>
        )}
      </View>
    );
  }

  // 4. ACTIVE MEMBERSHIP — WITH TRAINER ASSIGNED (COACH CHAT & DETAILS)
  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 12) + 10 }]}>
        <Text style={[styles.appTitle, { color: theme.heading }]}>Personal Coach</Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} />}
      >
        {assignedTrainer ? (
          <>
            {/* Trainer Profile Card with Disconnect / Change Coach Option */}
            <View style={[styles.profileCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <View style={styles.profileMain}>
                <View style={styles.trainerImageWrapper}>
                  <View style={[styles.trainerImage, { backgroundColor: theme.primary + '1A', borderColor: theme.primary }]}>
                    <MaterialCommunityIcons name="account-tie" size={54} color={theme.primary} />
                  </View>
                </View>

                <View style={styles.trainerInfo}>
                  <Text style={[styles.trainerName, { color: theme.heading }]}>{assignedTrainer.trainer_name}</Text>
                  <Text style={[styles.specialty, { color: theme.primary }]}>
                    {assignedTrainer.specialization || 'Certified Personal Coach'}
                  </Text>
                  <Text style={[styles.trainerIdText, { color: theme.textSecondary }]}>
                    ID: {assignedTrainer.trainer_member_id || 'Assigned Coach'}
                  </Text>
                </View>
              </View>

              <TouchableOpacity
                style={[styles.unassignBtn, { backgroundColor: theme.error + '1A', borderColor: theme.error }]}
                onPress={confirmUnassignTrainer}
              >
                <MaterialCommunityIcons name="account-minus-outline" size={18} color={theme.error} />
                <Text style={[styles.unassignBtnText, { color: theme.error }]}>Change / Disconnect Trainer</Text>
              </TouchableOpacity>
            </View>

            {/* Live Chat Interface */}
            <View style={[styles.chatCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <View style={[styles.chatHeader, { backgroundColor: theme.border + '33' }]}>
                <Text style={[styles.chatHeaderText, { color: theme.textSecondary }]}>
                  CHAT WITH {(assignedTrainer.trainer_name || 'Coach').toUpperCase()}
                </Text>
              </View>

              <View style={styles.messagesContainer}>
                {messages.length > 0 ? (
                  messages.map(m => (
                    <View
                      key={m.id}
                      style={[
                        styles.msgBubble,
                        m.sender_id === clientId ? styles.msgBubbleUser : styles.msgBubbleTrainer,
                        { backgroundColor: m.sender_id === clientId ? theme.primary + '33' : theme.border + '66' }
                      ]}
                    >
                      <Text style={[styles.msgText, { color: theme.heading }]}>{m.message || m.content}</Text>
                      <Text style={[styles.msgTime, { color: theme.textSecondary }]}>
                        {new Date(m.created_at || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </Text>
                    </View>
                  ))
                ) : (
                  <Text style={{ color: theme.textSecondary, fontSize: 13, textAlign: 'center', paddingVertical: 16 }}>
                    No messages yet. Send a message to get guidance from your trainer!
                  </Text>
                )}
              </View>

              <View style={[styles.chatInputContainer, { borderTopColor: theme.border }]}>
                <TextInput
                  style={[styles.input, { backgroundColor: theme.background, color: theme.textPrimary }]}
                  placeholder="Message your coach..."
                  placeholderTextColor={theme.muted}
                  value={inputMsg}
                  onChangeText={setInputMsg}
                />
                <TouchableOpacity style={[styles.sendBtn, { backgroundColor: theme.primary }]} onPress={handleSendMessage}>
                  <MaterialCommunityIcons name="send" size={18} color={theme.onPrimary} />
                </TouchableOpacity>
              </View>
            </View>
          </>
        ) : (
          <View style={[styles.lockedCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <MaterialCommunityIcons name="account-clock-outline" size={48} color={theme.primary} />
            <Text style={[styles.lockedTitle, { color: theme.heading, marginTop: 10 }]}>No Trainer Allocated Yet</Text>
            <Text style={[styles.lockedSub, { color: theme.textSecondary }]}>
              Your Gym Owner will allocate a personal trainer to your profile as part of your membership.
            </Text>
          </View>
        )}

        <View style={{ height: 60 }} />
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: { paddingHorizontal: SIZES.padding, paddingBottom: 8 },
  headerSub: { fontSize: 12, marginTop: 2 },
  appTitle: { fontSize: 20, fontWeight: 'bold' },
  searchContainer: { paddingHorizontal: SIZES.padding, marginBottom: 10 },
  searchBar: { flexDirection: 'row', alignItems: 'center', height: 44, borderRadius: 12, borderWidth: 1, paddingHorizontal: 12 },
  searchInput: { flex: 1, marginLeft: 8, fontSize: 14 },
  scrollContent: { padding: SIZES.padding },
  lockedCard: { padding: 24, borderRadius: 24, borderWidth: 1, alignItems: 'center', marginTop: 20 },
  lockIconBox: { width: 80, height: 80, borderRadius: 40, borderWidth: 1, justifyContent: 'center', alignItems: 'center', marginBottom: 16 },
  lockedTitle: { fontSize: 18, fontWeight: 'bold', textAlign: 'center', marginBottom: 8 },
  lockedSub: { fontSize: 13, lineHeight: 20, textAlign: 'center', paddingHorizontal: 10, marginBottom: 16 },
  upgradeBtn: { paddingVertical: 12, paddingHorizontal: 20, borderRadius: 12 },
  upgradeBtnText: { fontWeight: 'bold', fontSize: 14 },
  trainerCard: { padding: 16, borderRadius: 20, borderWidth: 1, marginBottom: 14 },
  trainerCardMain: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  avatarBox: { width: 56, height: 56, borderRadius: 16, borderWidth: 1, justifyContent: 'center', alignItems: 'center' },
  trainerCardName: { fontSize: 16, fontWeight: 'bold' },
  trainerCardSpec: { fontSize: 12, fontWeight: 'bold', marginTop: 2 },
  trainerCardExp: { fontSize: 11, marginTop: 4 },
  selectBtn: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, height: 42, borderRadius: 12 },
  selectBtnText: { fontSize: 13, fontWeight: 'bold' },
  emptyBox: { padding: 24, borderRadius: 20, borderWidth: 1, alignItems: 'center', marginTop: 10 },
  emptyTitle: { fontSize: 16, fontWeight: 'bold', marginTop: 10 },
  emptySub: { fontSize: 13, textAlign: 'center', marginTop: 4, lineHeight: 18 },
  modalBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', padding: 20 },
  modalCard: { borderRadius: 24, padding: 24, borderWidth: 1, alignItems: 'center', position: 'relative' },
  closeBtn: { position: 'absolute', top: 16, right: 16 },
  avatarBoxLarge: { width: 80, height: 80, borderRadius: 24, borderWidth: 1, justifyContent: 'center', alignItems: 'center', marginBottom: 14 },
  modalName: { fontSize: 20, fontWeight: 'bold' },
  modalSpec: { fontSize: 13, fontWeight: 'bold', marginTop: 2 },
  modalBio: { fontSize: 13, textAlign: 'center', marginVertical: 14, lineHeight: 18 },
  selectBtnLarge: { width: '100%', height: 48, borderRadius: 14, justifyContent: 'center', alignItems: 'center', marginTop: 10 },
  selectBtnTextLarge: { fontSize: 15, fontWeight: 'bold' },
  profileCard: { padding: 20, borderRadius: 20, marginBottom: 20, borderWidth: 1 },
  profileMain: { flexDirection: 'row', alignItems: 'center' },
  trainerImageWrapper: { position: 'relative' },
  trainerImage: { width: 72, height: 72, borderRadius: 20, borderWidth: 1, justifyContent: 'center', alignItems: 'center' },
  trainerInfo: { flex: 1, marginLeft: 14 },
  trainerName: { fontSize: 18, fontWeight: 'bold' },
  specialty: { fontSize: 12, marginTop: 2, fontWeight: 'bold' },
  trainerIdText: { fontSize: 11, marginTop: 4, fontWeight: 'bold' },
  unassignBtn: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#303030' },
  unassignBtnText: { fontSize: 13, fontWeight: 'bold' },
  chatCard: { borderRadius: 20, overflow: 'hidden', borderWidth: 1 },
  chatHeader: { padding: 12, paddingHorizontal: 16 },
  chatHeaderText: { fontSize: 11, fontWeight: 'bold', letterSpacing: 1 },
  messagesContainer: { padding: 16, gap: 12, minHeight: 180 },
  msgBubble: { padding: 12, borderRadius: 14, maxWidth: '80%' },
  msgBubbleTrainer: { alignSelf: 'flex-start' },
  msgBubbleUser: { alignSelf: 'flex-end' },
  msgText: { fontSize: 14, lineHeight: 20 },
  msgTime: { fontSize: 9, marginTop: 4, textAlign: 'right' },
  chatInputContainer: { padding: 12, flexDirection: 'row', gap: 10, borderTopWidth: 1 },
  input: { flex: 1, height: 44, borderRadius: 12, paddingHorizontal: 16, fontSize: 14 },
  sendBtn: { width: 44, height: 44, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
});

export default TrainerScreen;
