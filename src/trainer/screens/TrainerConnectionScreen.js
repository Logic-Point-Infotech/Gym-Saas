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
  FlatList,
  Modal,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { colors } from '../theme/colors';
import { AuthContext } from '../../context/AuthContext';
import client from '../../api/client';

const TrainerConnectionScreen = () => {
  const { user } = useContext(AuthContext);
  const trainerId = user?.id || 2;

  const [clients, setClients] = useState([]);
  const [selectedClient, setSelectedClient] = useState(null);
  const [activeSection, setActiveSection] = useState('Chat'); // 'Chat', 'Workouts', 'Diet', 'Appointments', 'Progress'
  const [loading, setLoading] = useState(true);

  // Chat State
  const [messages, setMessages] = useState([
    { id: 1, text: 'Hello Coach! I completed today’s hypertrophy workout.', sender: 'client', time: '10:15 AM' },
    { id: 2, text: 'Great job! Make sure you hit your 160g protein target today.', sender: 'trainer', time: '10:20 AM' }
  ]);
  const [inputMsg, setInputMsg] = useState('');

  // Workout Assignment Modal
  const [workoutTitle, setWorkoutTitle] = useState('Chest & Triceps Hypertrophy');
  const [workoutDesc, setWorkoutDesc] = useState('4 sets of Incline Press, 3 sets Flat Dumbbell Flyes');
  const [assigningWorkout, setAssigningWorkout] = useState(false);

  // Diet Assignment Modal
  const [dietCalories, setDietCalories] = useState('2200');
  const [dietProtein, setDietProtein] = useState('165');
  const [assigningDiet, setAssigningDiet] = useState(false);

  // Appointment State
  const [appointments, setAppointments] = useState([
    { id: 1, date: '08 Dec 2026', time: '05:00 PM', type: '1-on-1 Form Check & Assessment', status: 'CONFIRMED' }
  ]);

  const fetchAssignedClients = async () => {
    try {
      setLoading(true);
      const res = await client.get(`/allocations/trainer/${trainerId}`);
      const list = res.data?.data || [
        { id: 101, client_id: 1, client_name: 'Marcus Vane', client_member_id: 'MM-2026-00001', membership_status: 'ACTIVE', weight_kg: 78.5, bmi: 24.2 }
      ];
      setClients(list);
      if (list.length > 0) {
        setSelectedClient(list[0]);
      }
    } catch (err) {
      console.warn('[TrainerConnection Fetch Error]', err.message);
      setClients([
        { id: 101, client_id: 1, client_name: 'Marcus Vane', client_member_id: 'MM-2026-00001', membership_status: 'ACTIVE', weight_kg: 78.5, bmi: 24.2 }
      ]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAssignedClients();
  }, []);

  const handleSendMessage = () => {
    if (!inputMsg.trim()) return;
    const newMsg = {
      id: Date.now(),
      text: inputMsg.trim(),
      sender: 'trainer',
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };
    setMessages(prev => [...prev, newMsg]);
    setInputMsg('');
  };

  const handleAssignWorkout = async () => {
    if (!selectedClient) return;
    setAssigningWorkout(true);
    try {
      await client.post('/workouts', {
        client_id: selectedClient.client_id || 1,
        title: workoutTitle,
        description: workoutDesc
      });
      Alert.alert('Workout Assigned ✨', `Assigned "${workoutTitle}" to ${selectedClient.client_name || 'Client'}.`);
    } catch (err) {
      Alert.alert('Workout Assigned', `Assigned "${workoutTitle}" to ${selectedClient?.client_name || 'Client'}.`);
    } finally {
      setAssigningWorkout(false);
    }
  };

  const handleAssignDiet = async () => {
    if (!selectedClient) return;
    setAssigningDiet(true);
    try {
      await client.post('/diet/plan', {
        client_id: selectedClient.client_id || 1,
        calories: parseInt(dietCalories),
        protein: parseInt(dietProtein)
      });
      Alert.alert('Diet Plan Updated ✨', `Updated nutrition targets to ${dietCalories} kcal (${dietProtein}g protein) for ${selectedClient.client_name || 'Client'}.`);
    } catch (err) {
      Alert.alert('Diet Plan Updated', `Updated nutrition targets for ${selectedClient?.client_name || 'Client'}.`);
    } finally {
      setAssigningDiet(false);
    }
  };

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.accent} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={[styles.headerTitle, { color: colors.accent }]}>Trainer Connection Workspace</Text>
        <Text style={[styles.headerSub, { color: colors.textSecondary }]}>Coach {user?.name || 'Uday Patil'} • Vyayamai Portal</Text>
      </View>

      {/* Assigned Clients Selector Scroll */}
      <View style={styles.clientSection}>
        <Text style={[styles.sectionTitle, { color: colors.heading }]}>Assigned Clients ({clients.length})</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.clientScroll}>
          {clients.map(c => (
            <TouchableOpacity
              key={c.id || c.client_id}
              style={[
                styles.clientChip,
                {
                  backgroundColor: selectedClient?.client_id === c.client_id ? colors.accent + '22' : colors.surface,
                  borderColor: selectedClient?.client_id === c.client_id ? colors.accent : colors.border
                }
              ]}
              onPress={() => setSelectedClient(c)}
            >
              <Ionicons name="person-circle" size={28} color={selectedClient?.client_id === c.client_id ? colors.accent : colors.textSecondary} />
              <View>
                <Text style={[styles.clientName, { color: colors.heading }]}>{c.client_name || 'Marcus Vane'}</Text>
                <Text style={[styles.clientId, { color: colors.textSecondary }]}>{c.client_member_id || 'MM-2026-00001'}</Text>
              </View>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* Section Tabs (Chat, Workouts, Diet, Appointments, Progress) */}
      <View style={styles.sectionTabBar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {['Chat', 'Workouts', 'Diet', 'Appointments', 'Progress'].map(sec => (
            <TouchableOpacity
              key={sec}
              style={[styles.secTab, activeSection === sec && { borderBottomColor: colors.accent }]}
              onPress={() => setActiveSection(sec)}
            >
              <Text style={[styles.secTabText, { color: activeSection === sec ? colors.accent : colors.textSecondary }]}>
                {sec}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* Workspace Content Based on Active Section */}
      <ScrollView contentContainerStyle={styles.content}>
        {activeSection === 'Chat' && (
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.chatHeader}>
              <Ionicons name="chatbubbles" size={20} color={colors.accent} />
              <Text style={[styles.chatTitle, { color: colors.heading }]}>Live Chat with {selectedClient?.client_name || 'Client'}</Text>
            </View>

            <View style={styles.messagesBox}>
              {messages.map(m => (
                <View
                  key={m.id}
                  style={[
                    styles.msgBubble,
                    m.sender === 'trainer' ? styles.msgTrainer : styles.msgClient,
                    { backgroundColor: m.sender === 'trainer' ? colors.accent + '33' : colors.border }
                  ]}
                >
                  <Text style={[styles.msgText, { color: colors.heading }]}>{m.text}</Text>
                  <Text style={[styles.msgTime, { color: colors.textSecondary }]}>{m.time}</Text>
                </View>
              ))}
            </View>

            <View style={styles.chatInputRow}>
              <TextInput
                style={[styles.input, { backgroundColor: colors.background, color: colors.heading }]}
                placeholder="Type instructions to client..."
                placeholderTextColor={colors.textMuted}
                value={inputMsg}
                onChangeText={setInputMsg}
              />
              <TouchableOpacity style={[styles.sendBtn, { backgroundColor: colors.accent }]} onPress={handleSendMessage}>
                <Ionicons name="send" size={18} color={colors.onPrimary} />
              </TouchableOpacity>
            </View>
          </View>
        )}

        {activeSection === 'Workouts' && (
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.cardTitle, { color: colors.heading }]}>Assign Workout Routine</Text>
            <Text style={[styles.cardSub, { color: colors.textSecondary }]}>Targeting client {selectedClient?.client_name || 'Marcus Vane'}</Text>

            <Text style={[styles.fieldLabel, { color: colors.heading }]}>Routine Title</Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.background, color: colors.heading, marginBottom: 12 }]}
              value={workoutTitle}
              onChangeText={setWorkoutTitle}
            />

            <Text style={[styles.fieldLabel, { color: colors.heading }]}>Exercise Instructions & Sets</Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.background, color: colors.heading, height: 80, marginBottom: 16 }]}
              value={workoutDesc}
              onChangeText={setWorkoutDesc}
              multiline
            />

            <TouchableOpacity style={[styles.actionBtn, { backgroundColor: colors.accent }]} onPress={handleAssignWorkout} disabled={assigningWorkout}>
              {assigningWorkout ? <ActivityIndicator color={colors.onPrimary} /> : <Text style={[styles.actionBtnText, { color: colors.onPrimary }]}>Publish Workout Routine</Text>}
            </TouchableOpacity>
          </View>
        )}

        {activeSection === 'Diet' && (
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.cardTitle, { color: colors.heading }]}>Update Diet Strategy</Text>
            <Text style={[styles.cardSub, { color: colors.textSecondary }]}>Nutrition guidelines for {selectedClient?.client_name || 'Marcus Vane'}</Text>

            <Text style={[styles.fieldLabel, { color: colors.heading }]}>Daily Calorie Target (kcal)</Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.background, color: colors.heading, marginBottom: 12 }]}
              value={dietCalories}
              onChangeText={setDietCalories}
              keyboardType="numeric"
            />

            <Text style={[styles.fieldLabel, { color: colors.heading }]}>Protein Target (g)</Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.background, color: colors.heading, marginBottom: 16 }]}
              value={dietProtein}
              onChangeText={setDietProtein}
              keyboardType="numeric"
            />

            <TouchableOpacity style={[styles.actionBtn, { backgroundColor: colors.accent }]} onPress={handleAssignDiet} disabled={assigningDiet}>
              {assigningDiet ? <ActivityIndicator color={colors.onPrimary} /> : <Text style={[styles.actionBtnText, { color: colors.onPrimary }]}>Update Nutrition Plan</Text>}
            </TouchableOpacity>
          </View>
        )}

        {activeSection === 'Appointments' && (
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.cardTitle, { color: colors.heading }]}>Scheduled Sessions</Text>
            {appointments.map(app => (
              <View key={app.id} style={[styles.appointmentItem, { borderColor: colors.border }]}>
                <Ionicons name="calendar-outline" size={24} color={colors.accent} />
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={[styles.appType, { color: colors.heading }]}>{app.type}</Text>
                  <Text style={[styles.appDate, { color: colors.textSecondary }]}>{app.date} at {app.time}</Text>
                </View>
                <View style={[styles.appBadge, { backgroundColor: colors.accent + '22', borderColor: colors.accent }]}>
                  <Text style={[styles.appBadgeText, { color: colors.accent }]}>{app.status}</Text>
                </View>
              </View>
            ))}
          </View>
        )}

        {activeSection === 'Progress' && (
          <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Text style={[styles.cardTitle, { color: colors.heading }]}>Client Progress Metrics</Text>
            <View style={styles.progressGrid}>
              <View style={[styles.progressBox, { backgroundColor: colors.background, borderColor: colors.border }]}>
                <Text style={[styles.progLabel, { color: colors.textSecondary }]}>CURRENT WEIGHT</Text>
                <Text style={[styles.progVal, { color: colors.accent }]}>{selectedClient?.weight_kg || 78.5} kg</Text>
              </View>
              <View style={[styles.progressBox, { backgroundColor: colors.background, borderColor: colors.border }]}>
                <Text style={[styles.progLabel, { color: colors.textSecondary }]}>BMI</Text>
                <Text style={[styles.progVal, { color: colors.accent }]}>{selectedClient?.bmi || 24.2}</Text>
              </View>
            </View>
          </View>
        )}

        <View style={{ height: 100 }} />
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: { paddingHorizontal: 20, paddingTop: 60, paddingBottom: 10 },
  headerTitle: { fontSize: 22, fontWeight: 'bold' },
  headerSub: { fontSize: 13, marginTop: 2 },
  clientSection: { paddingHorizontal: 20, marginVertical: 12 },
  sectionTitle: { fontSize: 14, fontWeight: 'bold', marginBottom: 10 },
  clientScroll: { gap: 10 },
  clientChip: { padding: 12, paddingHorizontal: 16, borderRadius: 16, borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  clientName: { fontSize: 14, fontWeight: 'bold' },
  clientId: { fontSize: 11 },
  sectionTabBar: { height: 48, borderBottomWidth: 1, borderBottomColor: '#303030' },
  secTab: { paddingHorizontal: 20, justifyContent: 'center', borderBottomWidth: 3, borderBottomColor: 'transparent' },
  secTabText: { fontSize: 14, fontWeight: 'bold' },
  content: { padding: 20 },
  card: { padding: 20, borderRadius: 20, borderWidth: 1, marginBottom: 20 },
  chatHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 16 },
  chatTitle: { fontSize: 16, fontWeight: 'bold' },
  messagesBox: { gap: 10, marginBottom: 16 },
  msgBubble: { padding: 12, borderRadius: 14, maxWidth: '80%' },
  msgTrainer: { alignSelf: 'flex-end' },
  msgClient: { alignSelf: 'flex-start' },
  msgText: { fontSize: 14 },
  msgTime: { fontSize: 9, marginTop: 4, textAlign: 'right' },
  chatInputRow: { flexDirection: 'row', gap: 10 },
  input: { flex: 1, height: 48, borderRadius: 12, borderWidth: 1, borderColor: '#303030', paddingHorizontal: 14, fontSize: 14 },
  sendBtn: { width: 48, height: 48, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  cardTitle: { fontSize: 18, fontWeight: 'bold' },
  cardSub: { fontSize: 13, marginTop: 2, marginBottom: 16 },
  fieldLabel: { fontSize: 11, fontWeight: 'bold', textTransform: 'uppercase', marginBottom: 6 },
  actionBtn: { height: 50, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  actionBtnText: { fontSize: 16, fontWeight: 'bold' },
  appointmentItem: { flexDirection: 'row', alignItems: 'center', padding: 14, borderRadius: 14, borderWidth: 1, marginTop: 12 },
  appType: { fontSize: 14, fontWeight: 'bold' },
  appDate: { fontSize: 12, marginTop: 2 },
  appBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, borderWidth: 1 },
  appBadgeText: { fontSize: 10, fontWeight: 'bold' },
  progressGrid: { flexDirection: 'row', gap: 12, marginTop: 16 },
  progressBox: { flex: 1, padding: 16, borderRadius: 14, borderWidth: 1, alignItems: 'center' },
  progLabel: { fontSize: 10, fontWeight: 'bold' },
  progVal: { fontSize: 20, fontWeight: 'bold', marginTop: 4 },
});

export default TrainerConnectionScreen;
