// src/screens/TrainerScreen.js
import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, Alert } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useTheme } from '../constants/ThemeContext';
import { SIZES } from '../constants/theme';

const TrainerScreen = ({ navigation }) => {
  const { theme } = useTheme();
  const [messages, setMessages] = useState([
    { id: 1, text: 'Namaste! How was your hypertrophy workout today?', sender: 'trainer', time: '10:15 AM' },
    { id: 2, text: 'It was fantastic Coach! Felt a great pump on incline bench press.', sender: 'user', time: '10:20 AM' },
    { id: 3, text: 'Awesome! Make sure to log your 160g protein intake today.', sender: 'trainer', time: '10:22 AM' }
  ]);
  const [inputMsg, setInputMsg] = useState('');

  const handleSendMessage = () => {
    if (!inputMsg.trim()) return;

    const newMsg = {
      id: Date.now(),
      text: inputMsg.trim(),
      sender: 'user',
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setMessages(prev => [...prev, newMsg]);
    setInputMsg('');

    // Simulate Coach auto-reply
    setTimeout(() => {
      setMessages(prev => [
        ...prev,
        {
          id: Date.now() + 1,
          text: 'Got it! I am reviewing your logs now.',
          sender: 'trainer',
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }
      ]);
    }, 1200);
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={styles.header}>
        <View style={styles.topRow}>
          <Text style={[styles.appTitle, { color: theme.heading }]}>Vyayamai Personal Coach</Text>
          <TouchableOpacity onPress={() => navigation.navigate('TrainerDiscovery')}>
            <MaterialCommunityIcons name="account-search-outline" size={24} color={theme.primary} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Trainer Profile Card */}
        <View style={[styles.profileCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={styles.profileMain}>
            <View style={styles.trainerImageWrapper}>
              <View style={[styles.trainerImage, { backgroundColor: theme.primary + '1A', borderColor: theme.primary }]}>
                <MaterialCommunityIcons name="account-tie" size={54} color={theme.primary} />
              </View>
              <View style={[styles.ratingBadge, { backgroundColor: theme.primary }]}>
                <MaterialCommunityIcons name="star" size={10} color={theme.onPrimary} />
                <Text style={[styles.ratingText, { color: theme.onPrimary }]}>4.9</Text>
              </View>
            </View>

            <View style={styles.trainerInfo}>
              <Text style={[styles.trainerName, { color: theme.heading }]}>Coach Uday Patil</Text>
              <Text style={[styles.specialty, { color: theme.primary }]}>Sports Nutrition & Hypertrophy Specialist</Text>

              <View style={styles.expRow}>
                <View style={styles.expItem}>
                  <MaterialCommunityIcons name="check-decagram" size={14} color={theme.primary} />
                  <Text style={[styles.expText, { color: theme.textSecondary }]}>Certified CSCS</Text>
                </View>
                <View style={styles.expItem}>
                  <MaterialCommunityIcons name="history" size={14} color={theme.textSecondary} />
                  <Text style={[styles.expText, { color: theme.textSecondary }]}>6 Years Exp</Text>
                </View>
              </View>
            </View>
          </View>

          <View style={styles.profileActions}>
            <TouchableOpacity style={[styles.msgBtn, { backgroundColor: theme.primary }]}>
              <MaterialCommunityIcons name="chat-outline" size={18} color={theme.onPrimary} />
              <Text style={[styles.msgBtnText, { color: theme.onPrimary }]}>Live Chat</Text>
            </TouchableOpacity>

            <TouchableOpacity style={[styles.bookBtn, { borderColor: theme.border }]} onPress={() => Alert.alert('Book Session', '1-on-1 Consultation request sent to Coach Uday!')}>
              <Text style={[styles.bookBtnText, { color: theme.heading }]}>Book 1-on-1 Session</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Live Chat Interface */}
        <View style={[styles.chatCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={[styles.chatHeader, { backgroundColor: theme.border + '33' }]}>
            <Text style={[styles.chatHeaderText, { color: theme.textSecondary }]}>CHAT WITH COACH UDAY PATIL</Text>
          </View>

          <View style={styles.messagesContainer}>
            {messages.map(m => (
              <View
                key={m.id}
                style={[
                  styles.msgBubble,
                  m.sender === 'user' ? styles.msgBubbleUser : styles.msgBubbleTrainer,
                  { backgroundColor: m.sender === 'user' ? theme.primary + '33' : theme.border + '66' }
                ]}
              >
                <Text style={[styles.msgText, { color: theme.heading }]}>{m.text}</Text>
                <Text style={[styles.msgTime, { color: theme.textSecondary }]}>{m.time}</Text>
              </View>
            ))}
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

        <View style={{ height: 60 }} />
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingHorizontal: SIZES.padding, paddingTop: 60, paddingBottom: 12 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  appTitle: { fontSize: 20, fontWeight: 'bold' },
  scrollContent: { padding: SIZES.padding },
  profileCard: { padding: 20, borderRadius: 20, marginBottom: 20, borderWidth: 1 },
  profileMain: { flexDirection: 'row', alignItems: 'center', marginBottom: 18 },
  trainerImageWrapper: { position: 'relative' },
  trainerImage: { width: 72, height: 72, borderRadius: 20, borderWidth: 1, justifyContent: 'center', alignItems: 'center' },
  ratingBadge: { position: 'absolute', bottom: -4, right: -4, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, flexDirection: 'row', alignItems: 'center' },
  ratingText: { fontSize: 10, fontWeight: 'bold', marginLeft: 2 },
  trainerInfo: { flex: 1, marginLeft: 14 },
  trainerName: { fontSize: 18, fontWeight: 'bold' },
  specialty: { fontSize: 12, marginTop: 2, fontWeight: 'bold' },
  expRow: { flexDirection: 'row', gap: 10, marginTop: 6 },
  expItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  expText: { fontSize: 11 },
  profileActions: { flexDirection: 'row', gap: 10 },
  msgBtn: { flex: 1, height: 44, borderRadius: 12, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6 },
  msgBtnText: { fontWeight: 'bold', fontSize: 13 },
  bookBtn: { flex: 1, height: 44, borderRadius: 12, justifyContent: 'center', alignItems: 'center', borderWidth: 1 },
  bookBtnText: { fontWeight: 'bold', fontSize: 12 },
  chatCard: { borderRadius: 20, overflow: 'hidden', borderWidth: 1 },
  chatHeader: { padding: 12, paddingHorizontal: 16 },
  chatHeaderText: { fontSize: 11, fontWeight: 'bold', letterSpacing: 1 },
  messagesContainer: { padding: 16, gap: 12 },
  msgBubble: { padding: 12, borderRadius: 14, maxWidth: '80%' },
  msgBubbleTrainer: { alignSelf: 'flex-start' },
  msgBubbleUser: { alignSelf: 'flex-end' },
  msgText: { fontSize: 14, lineHeight: 20 },
  msgTime: { fontSize: 9, marginTop: 4, textAlign: 'right' },
  chatInputContainer: { padding: 12, flexDirection: 'row', gap: 10, borderTopWidth: 1 },
  input: { flex: 1, height: 44, borderRadius: 12, paddingHorizontal: 16, fontSize: 14 },
  sendBtn: { width: 44, height: 44, borderRadius: 12, justifyContent: 'center', alignItems: 'center' }
});

export default TrainerScreen;
