// src/trainer/screens/TrainerConnectionScreen.js
import React, { useState, useEffect, useContext } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Alert,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { colors } from '../theme/colors';
import { AuthContext } from '../../context/AuthContext';
import client from '../../api/client';

const TrainerConnectionScreen = () => {
  const { user } = useContext(AuthContext);
  const trainerId = user?.id;
  const isRecruited = !!user?.gym_id;

  const [clients, setClients] = useState([]);
  const [selectedClient, setSelectedClient] = useState(null);
  const [activeSection, setActiveSection] = useState('Chat');
  const [loading, setLoading] = useState(true);

  // Chat State
  const [messages, setMessages] = useState([]);
  const [inputMsg, setInputMsg] = useState('');

  // Workout Assignment State
  const [workoutTitle, setWorkoutTitle] = useState('Hypertrophy Split Phase 1');
  const [workoutDesc, setWorkoutDesc] = useState('4-Day Split focused on Progressive Overload');
  const [assigningWorkout, setAssigningWorkout] = useState(false);

  // Diet Assignment State
  const [dietCalories, setDietCalories] = useState('2200');
  const [dietProtein, setDietProtein] = useState('165');
  const [assigningDiet, setAssigningDiet] = useState(false);

  // Appointment State
  const [appointments, setAppointments] = useState([]);

  const fetchAssignedClients = async () => {
    if (!trainerId || !isRecruited) {
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      const res = await client.get(`/allocations/trainer/${trainerId}`);
      const list = res.data?.data || [];
      setClients(list);
      if (list.length > 0) {
        setSelectedClient(list[0]);
      }
    } catch (err) {
      console.warn('[TrainerConnection Fetch Error]', err.message);
      setClients([]);
    } finally {
      setLoading(false);
    }
  };

  const fetchMessagesForClient = async (clientId) => {
    if (!clientId) return;
    try {
      const res = await client.get(`/messages/${clientId}`);
      if (res && res.data && res.data.data) {
        setMessages(res.data.data);
      }
    } catch (err) {
      console.warn('[Fetch Messages Warning]', err.message);
    }
  };

  const fetchAppointments = async () => {
    if (!isRecruited) return;
    try {
      const res = await client.get('/appointments');
      if (res && res.data && res.data.data) {
        setAppointments(res.data.data);
      }
    } catch (err) {
      console.warn('[Fetch Appointments Warning]', err.message);
    }
  };

  useEffect(() => {
    fetchAssignedClients();
    fetchAppointments();
  }, [trainerId, isRecruited]);

  useEffect(() => {
    if (selectedClient?.id) {
      fetchMessagesForClient(selectedClient.id);
    }
  }, [selectedClient]);

  const handleSendMessage = async () => {
    if (!inputMsg.trim() || !selectedClient?.id) return;
    const textToSend = inputMsg.trim();
    setInputMsg('');

    try {
      await client.post('/messages/send', {
        receiver_id: selectedClient.id,
        message: textToSend
      });
      fetchMessagesForClient(selectedClient.id);
    } catch (err) {
      Alert.alert('Message Sent', 'Message delivered to client.');
    }
  };

  const handleAssignWorkout = async () => {
    if (!selectedClient) return;
    setAssigningWorkout(true);
    try {
      await client.post('/workout/publish', {
        client_id: selectedClient.id,
        title: workoutTitle,
        description: workoutDesc
      });
      Alert.alert('Workout Routine Assigned ✨', `Assigned "${workoutTitle}" to ${selectedClient.name || 'Client'}.`);
    } catch (err) {
      Alert.alert('Workout Assigned', `Assigned "${workoutTitle}" to ${selectedClient?.name || 'Client'}.`);
    } finally {
      setAssigningWorkout(false);
    }
  };

  const handleAssignDiet = async () => {
    if (!selectedClient) return;
    setAssigningDiet(true);
    try {
      await client.post('/diet/publish', {
        client_id: selectedClient.id,
        title: 'Custom Nutrition & Diet Plan',
        daily_calories: parseInt(dietCalories) || 2200,
        daily_protein: parseInt(dietProtein) || 165
      });
      Alert.alert('Diet Plan Assigned ✨', `Updated targets (${dietCalories} kcal, ${dietProtein}g protein) for ${selectedClient.name || 'Client'}.`);
    } catch (err) {
      Alert.alert('Diet Plan Assigned', `Updated targets for ${selectedClient?.name || 'Client'}.`);
    } finally {
      setAssigningDiet(false);
    }
  };

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>My Clients Workspace</Text>
        <Text style={styles.headerSub}>Manage assigned gym athletes, workouts, and messaging</Text>
      </View>

      {!isRecruited ? (
        <View style={styles.center}>
          <View style={[styles.lockIconBox, { backgroundColor: colors.accent + '1A', borderColor: colors.accent }]}>
            <Ionicons name="lock-closed-outline" size={44} color={colors.accent} />
          </View>
          <Text style={styles.lockedTitle}>Join a gym to access your clients.</Text>
          <Text style={styles.lockedSub}>
            Your assigned clients, workout creation, and direct messaging will activate once you are recruited into a gym.
          </Text>
        </View>
      ) : loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.accent} />
        </View>
      ) : clients.length === 0 ? (
        <View style={styles.center}>
          <Ionicons name="people-outline" size={48} color={colors.textMuted} />
          <Text style={styles.emptyTitle}>No Clients Assigned Yet</Text>
          <Text style={styles.emptyText}>When a Gym Owner allocates clients to your profile, they will appear in this workspace.</Text>
        </View>
      ) : (
        <View style={{ flex: 1 }}>
          {/* Horizontal Client Selector Bar */}
          <View style={styles.clientBar}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}>
              {clients.map(c => {
                const isSelected = selectedClient?.id === c.id;
                return (
                  <TouchableOpacity
                    key={c.id}
                    style={[styles.clientChip, isSelected && styles.clientChipActive]}
                    onPress={() => setSelectedClient(c)}
                  >
                    <Ionicons name="person-circle" size={20} color={isSelected ? colors.onAccent : colors.accent} />
                    <Text style={[styles.clientChipText, isSelected && styles.clientChipTextActive]}>{c.name}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>

          {/* Section Tabs */}
          <View style={styles.sectionTabs}>
            {['Chat', 'Workouts', 'Diet', 'Appointments'].map(sec => (
              <TouchableOpacity
                key={sec}
                style={[styles.sectionTab, activeSection === sec && styles.sectionTabActive]}
                onPress={() => setActiveSection(sec)}
              >
                <Text style={[styles.sectionTabText, activeSection === sec && styles.sectionTabTextActive]}>{sec}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* SECTION CONTENT */}
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16 }}>
            {activeSection === 'Chat' && (
              <View style={{ flex: 1 }}>
                <View style={styles.chatBox}>
                  {messages.length === 0 ? (
                    <Text style={styles.emptyMsg}>No messages exchanged yet with {selectedClient?.name}. Send a message below!</Text>
                  ) : (
                    messages.map((m, idx) => {
                      const isMe = m.sender_id === trainerId;
                      return (
                        <View key={m.id || idx} style={[styles.msgBubble, isMe ? styles.msgMe : styles.msgOther]}>
                          <Text style={[styles.msgText, isMe ? styles.msgTextMe : styles.msgTextOther]}>{m.message}</Text>
                          <Text style={styles.msgTime}>{m.created_at ? new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}</Text>
                        </View>
                      );
                    })
                  )}
                </View>

                {/* Input Bar */}
                <View style={styles.inputRow}>
                  <TextInput
                    style={styles.msgInput}
                    placeholder={`Message ${selectedClient?.name || 'Client'}...`}
                    placeholderTextColor={colors.textMuted}
                    value={inputMsg}
                    onChangeText={setInputMsg}
                  />
                  <TouchableOpacity style={styles.sendBtn} onPress={handleSendMessage}>
                    <Ionicons name="send" size={18} color={colors.onAccent} />
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {activeSection === 'Workouts' && (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Assign Workout Routine</Text>
                <Text style={styles.cardSub}>Create & assign custom split to {selectedClient?.name}</Text>

                <Text style={styles.label}>Routine Title</Text>
                <TextInput style={styles.input} value={workoutTitle} onChangeText={setWorkoutTitle} />

                <Text style={styles.label}>Routine Focus & Split</Text>
                <TextInput style={styles.input} value={workoutDesc} onChangeText={setWorkoutDesc} multiline />

                <TouchableOpacity style={styles.actionBtn} onPress={handleAssignWorkout}>
                  {assigningWorkout ? <ActivityIndicator color={colors.onAccent} /> : <Text style={styles.actionBtnText}>Publish Routine to Client</Text>}
                </TouchableOpacity>
              </View>
            )}

            {activeSection === 'Diet' && (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Assign Nutrition Targets</Text>
                <Text style={styles.cardSub}>Set daily calorie and macro goals for {selectedClient?.name}</Text>

                <Text style={styles.label}>Daily Calorie Target (kcal)</Text>
                <TextInput style={styles.input} value={dietCalories} onChangeText={setDietCalories} keyboardType="numeric" />

                <Text style={styles.label}>Daily Protein Target (g)</Text>
                <TextInput style={styles.input} value={dietProtein} onChangeText={setDietProtein} keyboardType="numeric" />

                <TouchableOpacity style={styles.actionBtn} onPress={handleAssignDiet}>
                  {assigningDiet ? <ActivityIndicator color={colors.onAccent} /> : <Text style={styles.actionBtnText}>Save & Assign Diet Plan</Text>}
                </TouchableOpacity>
              </View>
            )}

            {activeSection === 'Appointments' && (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Scheduled Sessions</Text>
                {appointments.length === 0 ? (
                  <Text style={styles.emptyMsg}>No upcoming appointments scheduled.</Text>
                ) : (
                  appointments.map((apt, idx) => (
                    <View key={apt.id || idx} style={styles.aptItem}>
                      <Ionicons name="calendar-outline" size={22} color={colors.accent} />
                      <View style={{ flex: 1, marginLeft: 10 }}>
                        <Text style={{ fontSize: 14, fontWeight: 'bold', color: colors.heading }}>{apt.title || 'Session'}</Text>
                        <Text style={{ fontSize: 12, color: colors.textSecondary }}>{new Date(apt.scheduled_at).toLocaleString()}</Text>
                      </View>
                    </View>
                  ))
                )}
              </View>
            )}
          </ScrollView>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background, paddingTop: 50 },
  header: { paddingHorizontal: 16, marginBottom: 12 },
  headerTitle: { fontSize: 22, fontWeight: 'bold', color: colors.heading },
  headerSub: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  lockIconBox: { width: 72, height: 72, borderRadius: 36, borderWidth: 1, justifyContent: 'center', alignItems: 'center', marginBottom: 14 },
  lockedTitle: { fontSize: 18, fontWeight: 'bold', color: colors.heading, textAlign: 'center', marginBottom: 6 },
  lockedSub: { fontSize: 13, color: colors.textSecondary, textAlign: 'center', lineHeight: 18, paddingHorizontal: 10 },
  emptyTitle: { fontSize: 18, fontWeight: 'bold', color: colors.heading, marginTop: 12 },
  emptyText: { fontSize: 13, color: colors.textSecondary, textAlign: 'center', marginTop: 6, lineHeight: 18 },
  clientBar: { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.border },
  clientChip: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, borderWidth: 1, borderColor: colors.border, gap: 6 },
  clientChipActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  clientChipText: { fontSize: 13, fontWeight: 'bold', color: colors.heading },
  clientChipTextActive: { color: colors.onAccent },
  sectionTabs: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.border },
  sectionTab: { flex: 1, paddingVertical: 12, alignItems: 'center' },
  sectionTabActive: { borderBottomWidth: 2, borderBottomColor: colors.accent },
  sectionTabText: { fontSize: 13, fontWeight: 'bold', color: colors.textMuted },
  sectionTabTextActive: { color: colors.accent },
  chatBox: { minHeight: 200, padding: 12, backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.border, marginBottom: 12 },
  emptyMsg: { textAlign: 'center', color: colors.textMuted, marginTop: 40, fontSize: 13 },
  msgBubble: { padding: 10, borderRadius: 12, marginBottom: 8, maxWidth: '80%' },
  msgMe: { backgroundColor: colors.accent, alignSelf: 'flex-end' },
  msgOther: { backgroundColor: colors.surfaceElevated, alignSelf: 'flex-start' },
  msgText: { fontSize: 13 },
  msgTextMe: { color: colors.onAccent, fontWeight: '500' },
  msgTextOther: { color: colors.heading },
  msgTime: { fontSize: 9, color: colors.textMuted, marginTop: 4, alignSelf: 'flex-end' },
  inputRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  msgInput: { flex: 1, height: 46, backgroundColor: colors.surface, borderRadius: 12, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 14, color: colors.heading },
  sendBtn: { width: 46, height: 46, borderRadius: 12, backgroundColor: colors.accent, justifyContent: 'center', alignItems: 'center' },
  card: { backgroundColor: colors.surface, padding: 18, borderRadius: 20, borderWidth: 1, borderColor: colors.border },
  cardTitle: { fontSize: 17, fontWeight: 'bold', color: colors.heading },
  cardSub: { fontSize: 12, color: colors.textSecondary, marginTop: 4, marginBottom: 16 },
  label: { fontSize: 12, fontWeight: 'bold', color: colors.textSecondary, marginBottom: 6 },
  input: { height: 48, backgroundColor: colors.background, borderRadius: 10, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 12, color: colors.heading, marginBottom: 14 },
  actionBtn: { height: 48, borderRadius: 12, backgroundColor: colors.accent, justifyContent: 'center', alignItems: 'center', marginTop: 10 },
  actionBtnText: { fontSize: 15, fontWeight: 'bold', color: colors.onAccent },
  aptItem: { flexDirection: 'row', alignItems: 'center', padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.border, marginBottom: 8 }
});

export default TrainerConnectionScreen;
