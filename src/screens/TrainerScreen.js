// src/screens/TrainerScreen.js
import React, { useState, useEffect, useContext, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, ActivityIndicator, Alert } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useTheme } from '../constants/ThemeContext';
import { SIZES } from '../constants/theme';
import { AuthContext } from '../context/AuthContext';
import client from '../api/client';

const TrainerScreen = ({ navigation }) => {
  const { theme } = useTheme();
  const { user } = useContext(AuthContext);
  const clientId = user?.id;
  const isRecruited = !!user?.gym_id;

  const [assignedTrainer, setAssignedTrainer] = useState(null);
  const [messages, setMessages] = useState([]);
  const [inputMsg, setInputMsg] = useState('');
  const [loading, setLoading] = useState(true);

  const fetchAssignedTrainerAndMessages = useCallback(async () => {
    if (!clientId || !isRecruited) {
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      const res = await client.get(`/allocations/client/${clientId}`).catch(() => null);
      const trainerData = res?.data?.data;
      setAssignedTrainer(trainerData);

      if (trainerData?.trainer_id) {
        const msgRes = await client.get(`/messages/conversation?user1=${clientId}&user2=${trainerData.trainer_id}`).catch(() => null);
        setMessages(msgRes?.data?.data || []);
      }
    } catch (err) {
      console.warn('[TrainerScreen Fetch Error]', err.message);
    } finally {
      setLoading(false);
    }
  }, [clientId, isRecruited]);

  useEffect(() => {
    fetchAssignedTrainerAndMessages();
  }, [fetchAssignedTrainerAndMessages]);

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
        <View style={styles.topRow}>
          <Text style={[styles.appTitle, { color: theme.heading }]}>Personal Coach</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {!isRecruited ? (
          <View style={[styles.lockedCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={[styles.lockIconBox, { backgroundColor: theme.primary + '1A', borderColor: theme.primary }]}>
              <MaterialCommunityIcons name="account-tie-outline" size={48} color={theme.primary} />
            </View>
            <Text style={[styles.lockedTitle, { color: theme.heading }]}>Join a gym to connect with your trainer.</Text>
            <Text style={[styles.lockedSub, { color: theme.textSecondary }]}>
              Your assigned trainer and coaching information will appear here once you join a gym.
            </Text>
          </View>
        ) : assignedTrainer ? (
          <>
            {/* Trainer Profile Card */}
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
  header: { paddingHorizontal: SIZES.padding, paddingTop: 60, paddingBottom: 12 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  appTitle: { fontSize: 20, fontWeight: 'bold' },
  scrollContent: { padding: SIZES.padding },
  lockedCard: { padding: 24, borderRadius: 24, borderWidth: 1, alignItems: 'center', marginTop: 20 },
  lockIconBox: { width: 80, height: 80, borderRadius: 40, borderWidth: 1, justifyContent: 'center', alignItems: 'center', marginBottom: 16 },
  lockedTitle: { fontSize: 18, fontWeight: 'bold', textAlign: 'center', marginBottom: 8 },
  lockedSub: { fontSize: 13, lineHeight: 20, textAlign: 'center', paddingHorizontal: 10 },
  profileCard: { padding: 20, borderRadius: 20, marginBottom: 20, borderWidth: 1 },
  profileMain: { flexDirection: 'row', alignItems: 'center' },
  trainerImageWrapper: { position: 'relative' },
  trainerImage: { width: 72, height: 72, borderRadius: 20, borderWidth: 1, justifyContent: 'center', alignItems: 'center' },
  trainerInfo: { flex: 1, marginLeft: 14 },
  trainerName: { fontSize: 18, fontWeight: 'bold' },
  specialty: { fontSize: 12, marginTop: 2, fontWeight: 'bold' },
  trainerIdText: { fontSize: 11, marginTop: 4, fontWeight: 'bold' },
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
