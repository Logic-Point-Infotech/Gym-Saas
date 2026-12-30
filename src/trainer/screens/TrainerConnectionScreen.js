// src/trainer/screens/TrainerConnectionScreen.js
import React, { useState, useEffect, useContext, useCallback } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Alert,
  RefreshControl,
  Modal,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../theme/colors';
import { AuthContext } from '../../context/AuthContext';
import client from '../../api/client';
import CoachReferenceChat from '../components/CoachReferenceChat';
import ExerciseDetailModal from '../../components/ExerciseDetailModal';
import SearchableDropdown from '../components/SearchableDropdown';
import HealthVitalsCard from '../../components/HealthVitalsCard';

const ROUTINE_TITLE_OPTIONS = [
  'Push Pull Legs — Strength',
  'Upper / Lower Split',
  'Full Body Beginner',
  'Fat Loss Strength & Cardio',
  'Muscle Gain Hypertrophy',
  'Athletic Conditioning',
  'Core & Mobility Focus',
];

const DAY_NAME_OPTIONS = [
  'Day 1', 'Day 2', 'Day 3', 'Day 4', 'Day 5', 'Day 6', 'Day 7',
  'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday',
];

const MUSCLE_OPTIONS = [
  'Chest', 'Quadriceps', 'Hamstrings', 'Glutes', 'Lats', 'Middle Back',
  'Lower Back', 'Shoulders', 'Biceps', 'Triceps', 'Forearms', 'Abdominals',
  'Calves', 'Traps', 'Adductors', 'Abductors', 'Neck',
];

const SET_OPTIONS = ['1', '2', '3', '4', '5', '6'];

const REP_OPTIONS = [
  '6-8 reps', '8-10 reps', '10-12 reps', '12-15 reps', '15-20 reps',
  '5 reps', '30 sec', '45 sec', '60 sec', 'AMRAP', 'To Failure',
];

const createEmptyExercise = () => ({
  id: `ex_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
  name: '',
  sets: '3',
  reps: '10-12 reps',
  instructions: '',
});

const createEmptyDay = (index = 0) => ({
  id: `day_${Date.now()}_${index}`,
  day_name: `Day ${index + 1}`,
  focus: '',
  exercises: [createEmptyExercise()],
});

const createEmptyMeal = (type = 'Breakfast', time = '8:30 AM') => ({
  id: `meal_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
  meal_type: type,
  time_slot: time,
  target_calories: '450',
  itemsText: '',
});

const TrainerConnectionScreen = () => {
  const insets = useSafeAreaInsets();
  const { user } = useContext(AuthContext);
  const trainerId = user?.id;
  const isRecruited = !!user?.gym_id;

  const [clients, setClients] = useState([]);
  const [selectedClient, setSelectedClient] = useState(null);
  const [activeSection, setActiveSection] = useState('Chat');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Chat State
  const [messages, setMessages] = useState([]);
  const [inputMsg, setInputMsg] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);

  // Assigned Plan View State
  const [assignedWorkout, setAssignedWorkout] = useState(null);
  const [assignedDiet, setAssignedDiet] = useState(null);
  const [workoutCompletions, setWorkoutCompletions] = useState([]);
  const [dietCompletions, setDietCompletions] = useState([]);
  const [clientVitals, setClientVitals] = useState(null);
  const [inspectedExercise, setInspectedExercise] = useState(null);
  const [libraryOptions, setLibraryOptions] = useState([]);
  const [libraryLoading, setLibraryLoading] = useState(false);
  const [loadingPlans, setLoadingPlans] = useState(false);

  // Recruit Client by Unique Member ID Modal
  const [recruitModalVisible, setRecruitModalVisible] = useState(false);
  const [recruitMemberId, setRecruitMemberId] = useState('');
  const [recruiting, setRecruiting] = useState(false);

  const handleRecruitClientById = async () => {
    const cleanId = recruitMemberId.trim().toUpperCase();
    if (!cleanId) {
      Alert.alert('Missing ID', 'Please enter the client Member ID (e.g. VM-2026-00029).');
      return;
    }
    setRecruiting(true);
    try {
      const res = await client.post('/trainer/recruit-client', { member_id: cleanId });
      Alert.alert('Client Recruited', res?.data?.message || 'Client linked successfully.');
      setRecruitMemberId('');
      setRecruitModalVisible(false);
      fetchAssignedClients();
    } catch (err) {
      Alert.alert('Unable to Recruit', err?.response?.data?.message || err?.message || 'Failed to recruit client by ID.');
    } finally {
      setRecruiting(false);
    }
  };

  const loadExercisesForMuscle = useCallback(async (muscleFilter = '', searchText = '') => {
    setLibraryLoading(true);
    try {
      const qs = ['limit=60'];
      if (muscleFilter && String(muscleFilter).trim()) {
        const primary = String(muscleFilter).split(/[&,/+]/)[0].trim();
        qs.push(`muscle=${encodeURIComponent(primary)}`);
      }
      if (searchText && String(searchText).trim()) {
        qs.push(`q=${encodeURIComponent(String(searchText).trim())}`);
      }
      const res = await client.get(`/exercises?${qs.join('&')}`);
      const list = Array.isArray(res?.data?.data) ? res.data.data : [];
      setLibraryOptions(
        list.map((ex) => ({
          id: ex.id,
          label: ex.name,
          value: ex.name,
          subtitle: `${ex.muscle_group || ''}${ex.equipment ? ` · ${ex.equipment}` : ''}`,
          image: ex.media_url || (Array.isArray(ex.images) ? ex.images[0] : null),
          raw: ex,
        }))
      );
    } catch (err) {
      console.warn('[Exercise Library Load Error]', err?.message);
      setLibraryOptions([]);
    } finally {
      setLibraryLoading(false);
    }
  }, []);

  // Custom Workout Builder State
  const [workoutTitle, setWorkoutTitle] = useState('');
  const [workoutDesc, setWorkoutDesc] = useState('');
  const [workoutDays, setWorkoutDays] = useState([createEmptyDay(0)]);
  const [assigningWorkout, setAssigningWorkout] = useState(false);

  // Custom Diet Builder State
  const [dietTitle, setDietTitle] = useState('');
  const [dietCalories, setDietCalories] = useState('2200');
  const [dietProtein, setDietProtein] = useState('150');
  const [dietCarbs, setDietCarbs] = useState('220');
  const [dietFat, setDietFat] = useState('65');
  const [dietMeals, setDietMeals] = useState([
    createEmptyMeal('Breakfast', '8:30 AM'),
    createEmptyMeal('Lunch', '1:30 PM'),
    createEmptyMeal('Dinner', '8:30 PM'),
  ]);
  const [assigningDiet, setAssigningDiet] = useState(false);

  // Appointment State
  const [appointments, setAppointments] = useState([]);

  const fetchAssignedClients = useCallback(async () => {
    if (!trainerId || !isRecruited) {
      setClients([]);
      setSelectedClient(null);
      setLoading(false);
      setRefreshing(false);
      return;
    }
    try {
      const res = await client.get(`/allocations/trainer/${trainerId}`);
      const list = Array.isArray(res.data?.data) ? res.data.data : [];
      setClients(list);
      setSelectedClient((prev) => {
        if (prev && list.some((c) => c.id === prev.id)) {
          return list.find((c) => c.id === prev.id);
        }
        return list.length > 0 ? list[0] : null;
      });
    } catch (err) {
      console.warn('[TrainerConnection Fetch Error]', err.message);
      setClients([]);
      setSelectedClient(null);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [trainerId, isRecruited]);

  const fetchClientWorkspaceData = useCallback(async (clientId) => {
    if (!clientId) {
      setMessages([]);
      setAssignedWorkout(null);
      setAssignedDiet(null);
      return;
    }
    setLoadingPlans(true);
    try {
      const [msgRes, workoutRes, dietRes, wCompRes, dCompRes, vitalsRes] = await Promise.all([
        client.get(`/messages/${clientId}`).catch(() => null),
        client.get(`/workout/client/${clientId}`).catch(() => null),
        client.get(`/diet/client/${clientId}`).catch(() => null),
        client.get(`/workout/completions?client_id=${clientId}`).catch(() => null),
        client.get(`/diet/completions?client_id=${clientId}`).catch(() => null),
        client.get(`/health/vitals?client_id=${clientId}`).catch(() => null),
      ]);

      setMessages(Array.isArray(msgRes?.data?.data) ? msgRes.data.data : []);

      const wPlan = workoutRes?.data?.data || null;
      setAssignedWorkout(wPlan);

      const dPlan = dietRes?.data?.data || null;
      setAssignedDiet(dPlan);

      setWorkoutCompletions(Array.isArray(wCompRes?.data?.items) ? wCompRes.data.items : []);
      setDietCompletions(Array.isArray(dCompRes?.data?.items) ? dCompRes.data.items : []);
      setClientVitals(vitalsRes?.data || null);
    } catch (err) {
      console.warn('[Fetch Client Workspace Warning]', err.message);
    } finally {
      setLoadingPlans(false);
    }
  }, []);

  const fetchAppointments = useCallback(async () => {
    if (!isRecruited) return;
    try {
      const res = await client.get('/appointments');
      setAppointments(Array.isArray(res?.data?.data) ? res.data.data : []);
    } catch (err) {
      console.warn('[Fetch Appointments Warning]', err.message);
    }
  }, [isRecruited]);

  useFocusEffect(
    useCallback(() => {
      fetchAssignedClients();
      fetchAppointments();
    }, [fetchAssignedClients, fetchAppointments])
  );

  useEffect(() => {
    fetchClientWorkspaceData(selectedClient?.id);
  }, [selectedClient?.id, fetchClientWorkspaceData]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchAssignedClients();
    if (selectedClient?.id) {
      fetchClientWorkspaceData(selectedClient.id);
    }
    fetchAppointments();
  }, [fetchAssignedClients, fetchClientWorkspaceData, fetchAppointments, selectedClient?.id]);

  // --- CHAT ---
  const handleSendMessage = async () => {
    if (!inputMsg.trim() || !selectedClient?.id || sendingMsg) return;
    const textToSend = inputMsg.trim();
    setSendingMsg(true);

    try {
      await client.post('/messages/send', {
        receiver_id: selectedClient.id,
        message: textToSend,
      });
      setInputMsg('');
      const msgRes = await client.get(`/messages/${selectedClient.id}`).catch(() => null);
      if (Array.isArray(msgRes?.data?.data)) {
        setMessages(msgRes.data.data);
      }
    } catch (err) {
      Alert.alert('Message Failed', err.message || 'Could not deliver message to client.');
    } finally {
      setSendingMsg(false);
    }
  };

  // --- WORKOUT BUILDER HELPERS ---
  const updateDayField = (dayIdx, field, value) => {
    setWorkoutDays((prev) =>
      prev.map((d, i) => (i === dayIdx ? { ...d, [field]: value } : d))
    );
  };

  const addDay = () => {
    setWorkoutDays((prev) => [...prev, createEmptyDay(prev.length)]);
  };

  const removeDay = (dayIdx) => {
    if (workoutDays.length === 1) {
      Alert.alert('Cannot Remove', 'A workout plan needs at least one day.');
      return;
    }
    setWorkoutDays((prev) => prev.filter((_, i) => i !== dayIdx));
  };

  const updateExerciseField = (dayIdx, exIdx, field, value) => {
    setWorkoutDays((prev) =>
      prev.map((d, i) => {
        if (i !== dayIdx) return d;
        return {
          ...d,
          exercises: d.exercises.map((ex, j) => (j === exIdx ? { ...ex, [field]: value } : ex)),
        };
      })
    );
  };

  const addExercise = (dayIdx) => {
    setWorkoutDays((prev) =>
      prev.map((d, i) =>
        i === dayIdx ? { ...d, exercises: [...d.exercises, createEmptyExercise()] } : d
      )
    );
  };

  const removeExercise = (dayIdx, exIdx) => {
    setWorkoutDays((prev) =>
      prev.map((d, i) => {
        if (i !== dayIdx) return d;
        if (d.exercises.length === 1) return d;
        return { ...d, exercises: d.exercises.filter((_, j) => j !== exIdx) };
      })
    );
  };

  const loadAssignedWorkoutIntoEditor = () => {
    if (!assignedWorkout || !Array.isArray(assignedWorkout.days) || assignedWorkout.days.length === 0) return;
    setWorkoutTitle(assignedWorkout.title || assignedWorkout.name || '');
    setWorkoutDesc(assignedWorkout.description || '');
    setWorkoutDays(
      assignedWorkout.days.map((d, i) => ({
        id: d.id || `day_${i}`,
        day_name: d.day_name || `Day ${i + 1}`,
        focus: d.focus || '',
        exercises: Array.isArray(d.exercises) && d.exercises.length > 0
          ? d.exercises.map((ex, j) => ({
              id: ex.id || `ex_${i}_${j}`,
              name: ex.name || '',
              sets: String(ex.sets || '3'),
              reps: String(ex.reps || '10 reps'),
              instructions: ex.instructions || '',
            }))
          : [createEmptyExercise()],
      }))
    );
  };

  const handleAssignWorkout = async () => {
    if (!selectedClient || assigningWorkout) return;

    const cleanedDays = workoutDays
      .map((d) => ({
        day_name: d.day_name.trim() || 'Training Day',
        focus: d.focus.trim() || 'Custom Focus',
        exercises: d.exercises
          .filter((ex) => ex.name.trim().length > 0)
          .map((ex) => ({
            id: ex.id,
            name: ex.name.trim(),
            sets: ex.sets.trim() || '3',
            reps: ex.reps.trim() || '10 reps',
            instructions: ex.instructions.trim(),
          })),
      }))
      .filter((d) => d.exercises.length > 0);

    if (cleanedDays.length === 0) {
      Alert.alert('Missing Exercises', 'Please add at least one workout day with at least one named exercise.');
      return;
    }

    setAssigningWorkout(true);
    try {
      const res = await client.post('/workout/publish', {
        client_id: selectedClient.id,
        title: workoutTitle.trim() || 'Custom Workout Routine',
        description: workoutDesc.trim() || 'Assigned by Personal Trainer',
        days: cleanedDays,
      });
      const published = res?.data?.data || {
        title: workoutTitle.trim() || 'Custom Workout Routine',
        description: workoutDesc.trim() || 'Assigned by Personal Trainer',
        days: cleanedDays,
      };
      setAssignedWorkout(published);
      Alert.alert('Workout Published ✨', `Assigned "${published.title}" (${cleanedDays.length} day(s)) to ${selectedClient.name || 'Client'}.`);
    } catch (err) {
      Alert.alert('Publish Failed', err.message || 'Unable to publish custom workout plan.');
    } finally {
      setAssigningWorkout(false);
    }
  };

  // --- DIET BUILDER HELPERS ---
  const updateMealField = (mealIdx, field, value) => {
    setDietMeals((prev) =>
      prev.map((m, i) => (i === mealIdx ? { ...m, [field]: value } : m))
    );
  };

  const addMeal = () => {
    setDietMeals((prev) => [...prev, createEmptyMeal(`Meal ${prev.length + 1}`, '12:00 PM')]);
  };

  const removeMeal = (mealIdx) => {
    if (dietMeals.length === 1) {
      Alert.alert('Cannot Remove', 'A diet plan needs at least one meal.');
      return;
    }
    setDietMeals((prev) => prev.filter((_, i) => i !== mealIdx));
  };

  const loadAssignedDietIntoEditor = () => {
    if (!assignedDiet) return;
    setDietTitle(assignedDiet.title || '');
    setDietCalories(String(assignedDiet.daily_calories ?? '2200'));
    setDietProtein(String(assignedDiet.daily_protein ?? '150'));
    setDietCarbs(String(assignedDiet.daily_carbs ?? '220'));
    setDietFat(String(assignedDiet.daily_fat ?? '65'));
    const meals = assignedDiet.meals || assignedDiet.meal_schedule || [];
    if (Array.isArray(meals) && meals.length > 0) {
      setDietMeals(
        meals.map((m, i) => ({
          id: `meal_${i}_${Date.now()}`,
          meal_type: m.meal_type || `Meal ${i + 1}`,
          time_slot: m.time_slot || '',
          target_calories: String(m.target_calories ?? ''),
          itemsText: Array.isArray(m.items) ? m.items.join(', ') : String(m.items || ''),
        }))
      );
    }
  };

  const handleAssignDiet = async () => {
    if (!selectedClient || assigningDiet) return;

    const cleanedMeals = dietMeals
      .map((m) => ({
        meal_type: m.meal_type.trim() || 'Meal',
        time_slot: m.time_slot.trim(),
        target_calories: parseInt(m.target_calories, 10) || 0,
        items: m.itemsText
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean),
      }))
      .filter((m) => m.items.length > 0);

    if (cleanedMeals.length === 0) {
      Alert.alert('Missing Meal Items', 'Please enter at least one meal with comma-separated food items.');
      return;
    }

    setAssigningDiet(true);
    try {
      const res = await client.post('/diet/publish', {
        client_id: selectedClient.id,
        title: dietTitle.trim() || 'Custom Nutrition & Diet Plan',
        daily_calories: parseInt(dietCalories, 10) || 0,
        daily_protein: parseFloat(dietProtein) || 0,
        daily_carbs: parseFloat(dietCarbs) || 0,
        daily_fat: parseFloat(dietFat) || 0,
        meal_schedule: cleanedMeals,
      });
      const published = res?.data?.data || {
        title: dietTitle.trim() || 'Custom Nutrition & Diet Plan',
        daily_calories: parseInt(dietCalories, 10) || 0,
        daily_protein: parseFloat(dietProtein) || 0,
        daily_carbs: parseFloat(dietCarbs) || 0,
        daily_fat: parseFloat(dietFat) || 0,
        meals: cleanedMeals,
      };
      setAssignedDiet(published);
      Alert.alert('Diet Plan Published ✨', `Assigned "${published.title}" to ${selectedClient.name || 'Client'}.`);
    } catch (err) {
      Alert.alert('Publish Failed', err.message || 'Unable to publish custom diet plan.');
    } finally {
      setAssigningDiet(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={{ paddingTop: insets.top + 64, paddingBottom: 170 }}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />}
    >
      {/* Header */}
      <View style={[styles.header, { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 }]}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.headerTitle}>My Clients Workspace</Text>
          <Text style={styles.headerSub}>Manage assigned athletes, custom plans, and messaging</Text>
        </View>
        <TouchableOpacity
          style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.accent, paddingHorizontal: 10, paddingVertical: 8, borderRadius: 10, flexShrink: 0 }}
          onPress={() => setRecruitModalVisible(true)}
        >
          <Ionicons name="person-add-outline" size={14} color={colors.onPrimary} />
          <Text style={{ fontSize: 11.5, fontWeight: '700', color: colors.onPrimary }}>Recruit ID</Text>
        </TouchableOpacity>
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
          <Text style={styles.emptyText}>
            When clients from your gym select you or a Gym Owner assigns them, they will appear here. Pull down to refresh.
          </Text>
        </View>
      ) : (
        <View>
          {/* Horizontal Client Selector Bar */}
          <View style={styles.clientBar}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 10, alignItems: 'center' }}>
              {clients.map((c) => {
                const isSelected = selectedClient?.id === c.id;
                return (
                  <TouchableOpacity
                    key={c.id}
                    style={[styles.clientChip, isSelected && styles.clientChipActive]}
                    onPress={() => setSelectedClient(c)}
                  >
                    <Ionicons name="person-circle" size={20} color={isSelected ? colors.onPrimary : colors.accent} />
                    <Text style={[styles.clientChipText, isSelected && styles.clientChipTextActive]}>{c.name}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>

          {/* Section Tabs */}
          <View style={styles.sectionTabs}>
            {[
              { key: 'Chat', label: 'Chat' },
              { key: 'Workouts', label: 'Workouts' },
              { key: 'Diet', label: 'Diet' },
              { key: 'Appointments', label: 'Sessions' },
            ].map((sec) => (
              <TouchableOpacity
                key={sec.key}
                style={[styles.sectionTab, activeSection === sec.key && styles.sectionTabActive]}
                onPress={() => setActiveSection(sec.key)}
              >
                <Text
                  style={[styles.sectionTabText, activeSection === sec.key && styles.sectionTabTextActive]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.85}
                >
                  {sec.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Client Health Vitals (Steps, HR, Sleep, Burn) */}
          <View style={{ marginHorizontal: -4, marginTop: 12 }}>
            <HealthVitalsCard
              vitals={clientVitals}
              editable={false}
              theme={{
                surface: colors.surface,
                background: colors.background,
                border: colors.border,
                primary: colors.accent,
                heading: colors.heading,
                textSecondary: colors.textSecondary,
                onPrimary: colors.onPrimary,
              }}
            />
          </View>

          {/* SECTION CONTENT */}
          <View style={{ padding: 16 }}>
            {activeSection === 'Chat' && (
              <View style={{ width: '100%' }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 8, alignSelf: 'flex-end' }}>
                  <Ionicons name="lock-closed" size={12} color="#4CAF50" />
                  <Text style={{ fontSize: 11, color: '#4CAF50', fontWeight: '600' }}>AES-256 Encrypted</Text>
                </View>
                <View style={styles.chatBox}>
                  {messages.length === 0 ? (
                    <Text style={styles.emptyMsg}>No messages exchanged yet with {selectedClient?.name}. Send a message below!</Text>
                  ) : (
                    messages.map((m, idx) => {
                      const isMe = m.sender_id === trainerId;
                      return (
                        <View key={m.id || idx} style={[styles.msgBubble, isMe ? styles.msgMe : styles.msgOther]}>
                          <Text style={[styles.msgText, isMe ? styles.msgTextMe : styles.msgTextOther]}>{m.message || m.content}</Text>
                          <Text style={styles.msgTime}>{m.created_at ? new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}</Text>
                        </View>
                      );
                    })
                  )}
                </View>

                <View style={styles.inputRow}>
                  <TextInput
                    style={styles.msgInput}
                    placeholder={`Message ${selectedClient?.name || 'Client'}...`}
                    placeholderTextColor={colors.textMuted}
                    value={inputMsg}
                    onChangeText={setInputMsg}
                  />
                  <TouchableOpacity style={[styles.sendBtn, sendingMsg && { opacity: 0.6 }]} onPress={handleSendMessage} disabled={sendingMsg}>
                    {sendingMsg ? <ActivityIndicator size="small" color={colors.onPrimary} /> : <Ionicons name="send" size={18} color={colors.onPrimary} />}
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {activeSection === 'Workouts' && (
              <View>
                {/* Currently Assigned Workout Plan */}
                <View style={[styles.card, { marginBottom: 16 }]}>
                  <View style={styles.cardHeaderRow}>
                    <Text style={styles.cardTitle}>Currently Assigned Workout</Text>
                    {assignedWorkout?.days?.length > 0 && (
                      <TouchableOpacity onPress={loadAssignedWorkoutIntoEditor}>
                        <Text style={styles.linkText}>Edit Plan</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                  {loadingPlans ? (
                    <ActivityIndicator color={colors.accent} style={{ marginVertical: 12 }} />
                  ) : assignedWorkout && Array.isArray(assignedWorkout.days) && assignedWorkout.days.length > 0 ? (
                    <View style={{ marginTop: 8 }}>
                      <Text style={styles.planTitle}>{assignedWorkout.title || assignedWorkout.name}</Text>
                      {assignedWorkout.description ? <Text style={styles.planSub}>{assignedWorkout.description}</Text> : null}
                      {assignedWorkout.days.map((d, dIdx) => {
                        const dayDone = workoutCompletions.some(
                          (c) => c.is_completed && c.day_label === d.day_name && c.exercise_name === '__DAY_DONE__'
                        );
                        return (
                          <View key={d.id || dIdx} style={[styles.assignedDayBox, dayDone && { borderColor: '#4CAF50' }]}>
                            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                              <Text style={styles.assignedDayTitle}>{d.day_name} — {d.focus}</Text>
                              {dayDone && <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#4CAF50' }}>✓ DAY DONE</Text>}
                            </View>
                            {(d.exercises || []).map((ex, eIdx) => {
                              const exDone = workoutCompletions.some(
                                (c) => c.is_completed && c.day_label === d.day_name && c.exercise_name === ex.name
                              );
                              return (
                                <TouchableOpacity
                                  key={ex.id || eIdx}
                                  style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4, gap: 8 }}
                                  onPress={() => setInspectedExercise(ex)}
                                >
                                  <Text style={[styles.assignedExText, { flex: 1 }, exDone && { color: '#4CAF50' }]}>
                                    {exDone ? '✓' : '•'} {ex.name} ({ex.sets} × {ex.reps}){ex.instructions ? ` — ${ex.instructions}` : ''}
                                  </Text>
                                  <Ionicons name="information-circle-outline" size={16} color={colors.accent} />
                                </TouchableOpacity>
                              );
                            })}
                          </View>
                        );
                      })}
                    </View>
                  ) : (
                    <Text style={[styles.cardSub, { marginBottom: 0 }]}>No custom workout assigned to {selectedClient?.name} yet.</Text>
                  )}
                </View>

                {/* Custom Workout Builder */}
                <View style={styles.card}>
                  <Text style={styles.cardTitle}>Build & Publish Custom Workout</Text>
                  <Text style={styles.cardSub}>Create day-wise exercises for {selectedClient?.name}</Text>

                  <Text style={styles.label}>Routine Title</Text>
                  <SearchableDropdown
                    value={workoutTitle}
                    onChangeText={setWorkoutTitle}
                    options={ROUTINE_TITLE_OPTIONS}
                    placeholder="e.g., Push Pull Legs — Strength"
                    modalTitle="Select Routine Title"
                  />

                  <Text style={styles.label}>Focus / Notes</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="e.g., 4-day progressive overload"
                    placeholderTextColor={colors.textMuted}
                    value={workoutDesc}
                    onChangeText={setWorkoutDesc}
                  />

                  {workoutDays.map((day, dIdx) => (
                    <View key={day.id} style={styles.builderBox}>
                      <View style={styles.cardHeaderRow}>
                        <Text style={styles.builderTitle}>Day {dIdx + 1}</Text>
                        <TouchableOpacity onPress={() => removeDay(dIdx)}>
                          <Ionicons name="trash-outline" size={18} color="#FF5252" />
                        </TouchableOpacity>
                      </View>
                      <SearchableDropdown
                        compact
                        value={day.day_name}
                        onChangeText={(v) => updateDayField(dIdx, 'day_name', v)}
                        options={DAY_NAME_OPTIONS}
                        placeholder="Day Name (e.g., Monday)"
                        modalTitle="Select Day Name"
                      />
                      <SearchableDropdown
                        compact
                        value={day.focus}
                        onChangeText={(v) => updateDayField(dIdx, 'focus', v)}
                        options={MUSCLE_OPTIONS}
                        placeholder="Muscle Focus (e.g., Chest)"
                        modalTitle="Select Muscle Focus"
                        filterLabel="Filters exercise dropdown below"
                      />

                      {day.exercises.map((ex, eIdx) => (
                        <View key={ex.id} style={styles.exerciseBox}>
                          <View style={styles.cardHeaderRow}>
                            <Text style={styles.exIndex}>Exercise {eIdx + 1}</Text>
                            {day.exercises.length > 1 && (
                              <TouchableOpacity onPress={() => removeExercise(dIdx, eIdx)}>
                                <Ionicons name="close-circle-outline" size={18} color="#FF5252" />
                              </TouchableOpacity>
                            )}
                          </View>
                          <SearchableDropdown
                            compact
                            value={ex.name}
                            onChangeText={(v) => updateExerciseField(dIdx, eIdx, 'name', v)}
                            options={libraryOptions}
                            loading={libraryLoading}
                            placeholder={day.focus ? `Pick ${day.focus} exercise...` : 'Exercise Name (e.g., Bench Press)'}
                            modalTitle="Pick Exercise"
                            filterLabel={day.focus ? `Filtered by: ${day.focus}` : 'Showing all 921 exercises'}
                            onOpen={() => loadExercisesForMuscle(day.focus, ex.name)}
                            onSearchChange={(q) => loadExercisesForMuscle(day.focus, q)}
                            onSelect={(item) => {
                              const chosenName = item?.value || item?.label || '';
                              updateExerciseField(dIdx, eIdx, 'name', chosenName);
                              if (item?.raw?.muscle_group) {
                                updateExerciseField(dIdx, eIdx, 'muscle_group', item.raw.muscle_group);
                              }
                              if (item?.raw?.media_url) {
                                updateExerciseField(dIdx, eIdx, 'media_url', item.raw.media_url);
                              }
                              if (Array.isArray(item?.raw?.images)) {
                                updateExerciseField(dIdx, eIdx, 'images', item.raw.images);
                              }
                              if (item?.raw?.instructions && !ex.instructions) {
                                updateExerciseField(
                                  dIdx,
                                  eIdx,
                                  'instructions',
                                  String(item.raw.instructions).split('\n')[0].slice(0, 120)
                                );
                              }
                            }}
                          />
                          <View style={styles.rowGap}>
                            <SearchableDropdown
                              compact
                              containerStyle={{ flex: 1 }}
                              value={ex.sets}
                              onChangeText={(v) => updateExerciseField(dIdx, eIdx, 'sets', v)}
                              options={SET_OPTIONS}
                              placeholder="Sets"
                              modalTitle="Select Sets"
                              keyboardType="number-pad"
                            />
                            <SearchableDropdown
                              compact
                              containerStyle={{ flex: 1.4 }}
                              value={ex.reps}
                              onChangeText={(v) => updateExerciseField(dIdx, eIdx, 'reps', v)}
                              options={REP_OPTIONS}
                              placeholder="Reps"
                              modalTitle="Select Reps"
                            />
                          </View>
                          <TextInput
                            style={styles.inputCompact}
                            placeholder="Notes / Form cue (optional)"
                            placeholderTextColor={colors.textMuted}
                            value={ex.instructions}
                            onChangeText={(v) => updateExerciseField(dIdx, eIdx, 'instructions', v)}
                          />
                        </View>
                      ))}

                      <TouchableOpacity style={styles.addMiniBtn} onPress={() => addExercise(dIdx)}>
                        <Ionicons name="add" size={16} color={colors.accent} />
                        <Text style={styles.addMiniText}>Add Exercise</Text>
                      </TouchableOpacity>
                    </View>
                  ))}

                  <TouchableOpacity style={styles.addOutlineBtn} onPress={addDay}>
                    <Ionicons name="add-circle-outline" size={18} color={colors.accent} />
                    <Text style={styles.addMiniText}>Add Another Day</Text>
                  </TouchableOpacity>

                  <TouchableOpacity style={[styles.actionBtn, assigningWorkout && { opacity: 0.6 }]} onPress={handleAssignWorkout} disabled={assigningWorkout}>
                    {assigningWorkout ? <ActivityIndicator color={colors.onPrimary} /> : <Text style={styles.actionBtnText}>Publish Workout Plan</Text>}
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {activeSection === 'Diet' && (
              <View>
                {/* Currently Assigned Diet Plan */}
                <View style={[styles.card, { marginBottom: 16 }]}>
                  <View style={styles.cardHeaderRow}>
                    <Text style={styles.cardTitle}>Currently Assigned Diet Plan</Text>
                    {assignedDiet && (
                      <TouchableOpacity onPress={loadAssignedDietIntoEditor}>
                        <Text style={styles.linkText}>Edit Plan</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                  {loadingPlans ? (
                    <ActivityIndicator color={colors.accent} style={{ marginVertical: 12 }} />
                  ) : assignedDiet && (assignedDiet.meals?.length > 0 || assignedDiet.meal_schedule?.length > 0) ? (
                    <View style={{ marginTop: 8 }}>
                      <Text style={styles.planTitle}>{assignedDiet.title}</Text>
                      <Text style={styles.planSub}>
                        {assignedDiet.daily_calories} kcal · P: {assignedDiet.daily_protein}g · C: {assignedDiet.daily_carbs}g · F: {assignedDiet.daily_fat}g
                      </Text>
                      {(assignedDiet.meals || assignedDiet.meal_schedule || []).map((m, idx) => {
                        const mealDone = dietCompletions.some((c) => c.is_completed && c.meal_label === m.meal_type);
                        return (
                          <View key={idx} style={[styles.assignedDayBox, mealDone && { borderColor: '#4CAF50' }]}>
                            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                              <Text style={styles.assignedDayTitle}>
                                {m.meal_type}{m.time_slot ? ` (${m.time_slot})` : ''}{m.target_calories ? ` · ${m.target_calories} kcal` : ''}
                              </Text>
                              {mealDone && <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#4CAF50' }}>✓ DONE</Text>}
                            </View>
                            <Text style={styles.assignedExText}>
                              {Array.isArray(m.items) ? m.items.join(', ') : String(m.items || '')}
                            </Text>
                          </View>
                        );
                      })}
                    </View>
                  ) : (
                    <Text style={[styles.cardSub, { marginBottom: 0 }]}>No custom diet plan assigned to {selectedClient?.name} yet.</Text>
                  )}
                </View>

                {/* Custom Diet Builder */}
                <View style={styles.card}>
                  <Text style={styles.cardTitle}>Build & Publish Custom Diet Plan</Text>
                  <Text style={styles.cardSub}>Set exact daily macros and meals for {selectedClient?.name}</Text>

                  <Text style={styles.label}>Plan Title</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="e.g., High Protein Lean Bulk"
                    placeholderTextColor={colors.textMuted}
                    value={dietTitle}
                    onChangeText={setDietTitle}
                  />

                  <View style={styles.rowGap}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.label}>Calories</Text>
                      <TextInput style={styles.input} value={dietCalories} onChangeText={setDietCalories} keyboardType="numeric" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.label}>Protein (g)</Text>
                      <TextInput style={styles.input} value={dietProtein} onChangeText={setDietProtein} keyboardType="numeric" />
                    </View>
                  </View>
                  <View style={styles.rowGap}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.label}>Carbs (g)</Text>
                      <TextInput style={styles.input} value={dietCarbs} onChangeText={setDietCarbs} keyboardType="numeric" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.label}>Fat (g)</Text>
                      <TextInput style={styles.input} value={dietFat} onChangeText={setDietFat} keyboardType="numeric" />
                    </View>
                  </View>

                  {dietMeals.map((meal, mIdx) => (
                    <View key={meal.id} style={styles.builderBox}>
                      <View style={styles.cardHeaderRow}>
                        <Text style={styles.builderTitle}>Meal {mIdx + 1}</Text>
                        <TouchableOpacity onPress={() => removeMeal(mIdx)}>
                          <Ionicons name="trash-outline" size={18} color="#FF5252" />
                        </TouchableOpacity>
                      </View>
                      <View style={styles.rowGap}>
                        <TextInput
                          style={[styles.inputCompact, { flex: 1.2 }]}
                          placeholder="Meal Type (Breakfast)"
                          placeholderTextColor={colors.textMuted}
                          value={meal.meal_type}
                          onChangeText={(v) => updateMealField(mIdx, 'meal_type', v)}
                        />
                        <TextInput
                          style={[styles.inputCompact, { flex: 1 }]}
                          placeholder="Time (8:30 AM)"
                          placeholderTextColor={colors.textMuted}
                          value={meal.time_slot}
                          onChangeText={(v) => updateMealField(mIdx, 'time_slot', v)}
                        />
                      </View>
                      <TextInput
                        style={styles.inputCompact}
                        placeholder="Target Calories (e.g., 450)"
                        placeholderTextColor={colors.textMuted}
                        keyboardType="numeric"
                        value={meal.target_calories}
                        onChangeText={(v) => updateMealField(mIdx, 'target_calories', v)}
                      />
                      <TextInput
                        style={[styles.inputCompact, { minHeight: 54, textAlignVertical: 'top', paddingTop: 10 }]}
                        placeholder="Food items separated by commas (e.g., 3 Eggs, 2 Toast, Black Coffee)"
                        placeholderTextColor={colors.textMuted}
                        multiline
                        value={meal.itemsText}
                        onChangeText={(v) => updateMealField(mIdx, 'itemsText', v)}
                      />
                    </View>
                  ))}

                  <TouchableOpacity style={styles.addOutlineBtn} onPress={addMeal}>
                    <Ionicons name="add-circle-outline" size={18} color={colors.accent} />
                    <Text style={styles.addMiniText}>Add Another Meal</Text>
                  </TouchableOpacity>

                  <TouchableOpacity style={[styles.actionBtn, assigningDiet && { opacity: 0.6 }]} onPress={handleAssignDiet} disabled={assigningDiet}>
                    {assigningDiet ? <ActivityIndicator color={colors.onPrimary} /> : <Text style={styles.actionBtnText}>Publish Custom Diet Plan</Text>}
                  </TouchableOpacity>
                </View>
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
                        <Text style={{ fontSize: 12, color: colors.textSecondary }}>
                          {apt.scheduled_at ? new Date(apt.scheduled_at).toLocaleString() : `${apt.appointment_date || ''} ${apt.appointment_time || ''}`}
                        </Text>
                      </View>
                    </View>
                  ))
                )}
              </View>
            )}
          </View>
        </View>
      )}
    </ScrollView>
    {(activeSection === 'Workouts' || activeSection === 'Diet') && isRecruited && selectedClient && (
      <CoachReferenceChat
        mode={activeSection === 'Diet' ? 'diet' : 'workout'}
        selectedClient={selectedClient}
        onApplyPlan={(plan) => {
          if (plan?.type === 'workout' && Array.isArray(plan.days)) {
            setWorkoutTitle(plan.title || 'Custom Workout Plan');
            setWorkoutDesc(plan.summary || '');
            setWorkoutDays(
              plan.days.map((d, i) => ({
                id: `day_${Date.now()}_${i}`,
                day_name: d.day_name || `Day ${i + 1}`,
                focus: d.focus || '',
                exercises: (d.exercises || []).map((ex, j) => ({
                  id: `ex_${Date.now()}_${i}_${j}`,
                  name: ex.name || '',
                  sets: String(ex.sets || '3'),
                  reps: String(ex.reps || '10-12'),
                  instructions: ex.instructions || '',
                })),
              }))
            );
            Alert.alert('Loaded to Builder', 'Review the exercises below and tap Publish when ready.');
          } else if (plan?.type === 'diet' && Array.isArray(plan.meals)) {
            setDietTitle(plan.title || 'Custom Diet Plan');
            setDietCalories(String(plan.daily_calories || 2000));
            setDietProtein(String(plan.daily_protein || 130));
            setDietCarbs(String(plan.daily_carbs || 200));
            setDietFat(String(plan.daily_fat || 60));
            setDietMeals(
              plan.meals.map((m, i) => ({
                id: `meal_${Date.now()}_${i}`,
                meal_type: m.meal_type || `Meal ${i + 1}`,
                time_slot: m.time_slot || '',
                target_calories: String(m.target_calories || 400),
                itemsText: Array.isArray(m.items) ? m.items.join(', ') : String(m.items || ''),
              }))
            );
            Alert.alert('Loaded to Builder', 'Review the meals and macros below and tap Publish when ready.');
          }
        }}
      />
    )}
    <ExerciseDetailModal
      visible={!!inspectedExercise}
      exercise={inspectedExercise}
      onClose={() => setInspectedExercise(null)}
    />

    {/* Recruit Client by Unique Member ID Modal */}
    <Modal visible={recruitModalVisible} transparent animationType="fade" onRequestClose={() => setRecruitModalVisible(false)}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', justifyContent: 'center', padding: 20 }}>
        <View style={{ backgroundColor: colors.surface, borderRadius: 20, padding: 20, borderWidth: 1, borderColor: colors.border }}>
          <Text style={{ fontSize: 17, fontWeight: '700', color: colors.heading, marginBottom: 6 }}>Recruit Client by ID</Text>
          <Text style={{ fontSize: 12.5, color: colors.textSecondary, lineHeight: 18, marginBottom: 14 }}>
            Enter a client's unique Member ID (e.g. VM-2026-00029). Works for same-gym clients, no-gym clients, or outside-gym clients holding a no-trainer membership.
          </Text>
          <TextInput
            style={[styles.input, { textTransform: 'uppercase' }]}
            placeholder="VM-2026-00029"
            placeholderTextColor={colors.textMuted}
            autoCapitalize="characters"
            value={recruitMemberId}
            onChangeText={setRecruitMemberId}
          />
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
            <TouchableOpacity style={{ paddingVertical: 10, paddingHorizontal: 14 }} onPress={() => setRecruitModalVisible(false)}>
              <Text style={{ color: colors.textSecondary, fontWeight: '600' }}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={{ backgroundColor: colors.accent, paddingVertical: 10, paddingHorizontal: 18, borderRadius: 10, opacity: recruiting ? 0.65 : 1 }}
              onPress={handleRecruitClientById}
              disabled={recruiting}
            >
              {recruiting ? (
                <ActivityIndicator size="small" color={colors.onPrimary} />
              ) : (
                <Text style={{ color: colors.onPrimary, fontWeight: '700' }}>Recruit Client</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  header: { paddingHorizontal: 16, marginBottom: 12 },
  headerTitle: { fontSize: 22, fontWeight: 'bold', color: colors.heading },
  headerSub: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  center: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  lockIconBox: { width: 72, height: 72, borderRadius: 36, borderWidth: 1, justifyContent: 'center', alignItems: 'center', marginBottom: 14 },
  lockedTitle: { fontSize: 18, fontWeight: 'bold', color: colors.heading, textAlign: 'center', marginBottom: 6 },
  lockedSub: { fontSize: 13, color: colors.textSecondary, textAlign: 'center', lineHeight: 18, paddingHorizontal: 10 },
  emptyTitle: { fontSize: 18, fontWeight: 'bold', color: colors.heading, marginTop: 12 },
  emptyText: { fontSize: 13, color: colors.textSecondary, textAlign: 'center', marginTop: 6, lineHeight: 18 },
  clientBar: { minHeight: 54, justifyContent: 'center', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.border, flexShrink: 0 },
  clientChip: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 8, height: 36, borderRadius: 18, borderWidth: 1, borderColor: colors.border, gap: 6 },
  clientChipActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  clientChipText: { fontSize: 13, fontWeight: 'bold', color: colors.heading },
  clientChipTextActive: { color: colors.onPrimary },
  sectionTabs: { flexDirection: 'row', height: 46, borderBottomWidth: 1, borderBottomColor: colors.border, flexShrink: 0 },
  sectionTab: { flex: 1, height: 46, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 4 },
  sectionTabActive: { borderBottomWidth: 2, borderBottomColor: colors.accent },
  sectionTabText: { fontSize: 12.5, fontWeight: '600', color: colors.textMuted },
  sectionTabTextActive: { color: colors.accent },
  chatBox: { minHeight: 220, width: '100%', padding: 14, backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.borderLight, marginBottom: 12 },
  emptyMsg: { textAlign: 'center', color: colors.textMuted, marginTop: 40, fontSize: 13 },
  msgBubble: { padding: 10, borderRadius: 12, marginBottom: 8, maxWidth: '80%' },
  msgMe: { backgroundColor: colors.accent, alignSelf: 'flex-end' },
  msgOther: { backgroundColor: colors.surfaceHigh, alignSelf: 'flex-start' },
  msgText: { fontSize: 13 },
  msgTextMe: { color: colors.onPrimary, fontWeight: '500' },
  msgTextOther: { color: colors.heading },
  msgTime: { fontSize: 9, color: colors.textMuted, marginTop: 4, alignSelf: 'flex-end' },
  inputRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  msgInput: { flex: 1, height: 46, backgroundColor: colors.surface, borderRadius: 12, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 14, color: colors.heading },
  sendBtn: { width: 46, height: 46, borderRadius: 12, backgroundColor: colors.accent, justifyContent: 'center', alignItems: 'center' },
  card: { backgroundColor: colors.surface, padding: 16, borderRadius: 20, borderWidth: 1, borderColor: colors.border },
  cardHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  cardTitle: { fontSize: 16, fontWeight: 'bold', color: colors.heading },
  cardSub: { fontSize: 12, color: colors.textSecondary, marginTop: 2, marginBottom: 12 },
  linkText: { fontSize: 12, fontWeight: 'bold', color: colors.accent },
  planTitle: { fontSize: 15, fontWeight: 'bold', color: colors.accent },
  planSub: { fontSize: 12, color: colors.textSecondary, marginTop: 2, marginBottom: 8 },
  assignedDayBox: { backgroundColor: colors.background, padding: 10, borderRadius: 10, borderWidth: 1, borderColor: colors.border, marginTop: 6 },
  assignedDayTitle: { fontSize: 12, fontWeight: 'bold', color: colors.heading, marginBottom: 4 },
  assignedExText: { fontSize: 12, color: colors.textSecondary, lineHeight: 18 },
  label: { fontSize: 12, fontWeight: 'bold', color: colors.textSecondary, marginBottom: 4 },
  input: { height: 44, backgroundColor: colors.background, borderRadius: 10, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 12, color: colors.heading, marginBottom: 12 },
  inputCompact: { minHeight: 40, backgroundColor: colors.surface, borderRadius: 8, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 10, color: colors.heading, marginBottom: 8, fontSize: 13 },
  builderBox: { backgroundColor: colors.background, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.border, marginBottom: 12 },
  builderTitle: { fontSize: 13, fontWeight: 'bold', color: colors.accent },
  exerciseBox: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 8, marginTop: 4 },
  exIndex: { fontSize: 11, fontWeight: 'bold', color: colors.textSecondary },
  rowGap: { flexDirection: 'row', gap: 8 },
  addMiniBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: 8, borderRadius: 8, backgroundColor: colors.accent + '1A' },
  addOutlineBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10, borderRadius: 10, borderWidth: 1, borderColor: colors.accent, marginBottom: 12 },
  addMiniText: { fontSize: 12, fontWeight: 'bold', color: colors.accent },
  actionBtn: { height: 48, borderRadius: 12, backgroundColor: colors.accent, justifyContent: 'center', alignItems: 'center', marginTop: 4 },
  actionBtnText: { fontSize: 15, fontWeight: 'bold', color: colors.onPrimary },
  aptItem: { flexDirection: 'row', alignItems: 'center', padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.border, marginBottom: 8 },
});

export default TrainerConnectionScreen;
