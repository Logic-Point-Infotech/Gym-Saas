import React, { useState, useEffect, useCallback, useContext } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  RefreshControl,
  Modal,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../theme/colors';
import {
  allocationsApi,
  usersApi,
  messagesApi,
  appointmentsApi,
  dietPlansApi,
  healthApi,
  workoutsApi
} from '../services/api';
import { Toast, ActionModal, FormInput } from '../components/UIKit';
import { AuthContext } from '../../context/AuthContext';

export default function TrainerClientsScreen() {
  const insets = useSafeAreaInsets();
  const { user } = useContext(AuthContext);
  const trainerId = user?.id;

  const [clients, setClients] = useState([]);
  const [unassignedClients, setUnassignedClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('All');

  // Modals & Active Client Workspace State
  const [assignModal, setAssignModal] = useState(false);
  const [assignLoading, setAssignLoading] = useState(false);
  const [selectedUnassignedId, setSelectedUnassignedId] = useState(null);

  const [workspaceModal, setWorkspaceModal] = useState(false);
  const [selectedClient, setSelectedClient] = useState(null);
  const [workspaceTab, setWorkspaceTab] = useState('Overview'); // 'Overview', 'Messages', 'Workouts', 'Diet', 'Appointments', 'Progress'

  // Workspace - Messages State
  const [messages, setMessages] = useState([]);
  const [chatLoading, setChatLoading] = useState(false);
  const [inputMsg, setInputMsg] = useState('');

  // Workspace - Workouts State
  const [clientWorkouts, setClientWorkouts] = useState([]);
  const [workoutModal, setWorkoutModal] = useState(false);
  const [workoutForm, setWorkoutForm] = useState({ title: '', description: '' });
  const [workoutLoading, setWorkoutLoading] = useState(false);

  // Workspace - Diet State
  const [activeDietPlan, setActiveDietPlan] = useState(null);
  const [dietModal, setDietModal] = useState(false);
  const [dietForm, setDietForm] = useState({ title: 'Custom Nutrition Strategy', calories: '2200', protein: '160', carbs: '200', fat: '60', notes: '' });
  const [dietLoading, setDietLoading] = useState(false);

  // Workspace - Appointments State
  const [appointments, setAppointments] = useState([]);
  const [appointModal, setAppointModal] = useState(false);
  const [appointForm, setAppointForm] = useState({ date: '2026-06-15', time: '10:00 AM', type: 'Consultation & Form Check', notes: '' });
  const [appointLoading, setAppointLoading] = useState(false);

  // Workspace - Progress State
  const [healthMetrics, setHealthMetrics] = useState([]);

  const [toast, setToast] = useState({ visible: false, message: '', type: 'success' });
  const showToast = (message, type = 'success') => setToast({ visible: true, message, type });

  const fetchAssignedClients = useCallback(async () => {
    if (!trainerId) {
      setClients([]);
      setLoading(false);
      setRefreshing(false);
      return;
    }
    try {
      const res = await allocationsApi.getByTrainer(trainerId);
      setClients(res.data || []);
    } catch (err) {
      console.warn('[TrainerClients Fetch Error]', err.message);
      setClients([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [trainerId]);

  const fetchUnassignedClients = async () => {
    try {
      const res = await usersApi.getAll('client');
      const allClients = res.data || [];
      const assignedIds = new Set(clients.map(c => c.id || c.client_id));
      const unassigned = allClients.filter(c => !assignedIds.has(c.id));
      setUnassignedClients(unassigned);
    } catch (err) {
      setUnassignedClients([]);
    }
  };

  useEffect(() => {
    fetchAssignedClients();
  }, [fetchAssignedClients]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchAssignedClients();
  };

  const handleOpenAssignModal = () => {
    fetchUnassignedClients();
    setSelectedUnassignedId(null);
    setAssignModal(true);
  };

  const handleAssignClient = async () => {
    if (!selectedUnassignedId) {
      showToast('Select a client to assign', 'error');
      return;
    }
    setAssignLoading(true);
    try {
      await allocationsApi.assign({ trainer_id: trainerId, client_id: selectedUnassignedId });
      showToast('Client assigned successfully!');
      setAssignModal(false);
      fetchAssignedClients();
    } catch (err) {
      showToast(err.message || 'Failed to assign client', 'error');
    } finally {
      setAssignLoading(false);
    }
  };

  // --- WORKSPACE DATA LOADERS ---
  const loadWorkspaceData = async (clientObj, tab) => {
    const cId = clientObj.id || clientObj.client_id;
    if (!cId) return;

    if (tab === 'Messages') {
      setChatLoading(true);
      try {
        const res = await messagesApi.getConversation(trainerId, cId);
        setMessages(res.data || []);
      } catch (e) {
        setMessages([]);
      } finally {
        setChatLoading(false);
      }
    } else if (tab === 'Workouts') {
      try {
        const res = await workoutsApi.getByClient(cId);
        setClientWorkouts(res.data || []);
      } catch (e) {
        setClientWorkouts([]);
      }
    } else if (tab === 'Diet') {
      try {
        const res = await dietPlansApi.getByClient(cId);
        setActiveDietPlan(res.data || null);
      } catch (e) {
        setActiveDietPlan(null);
      }
    } else if (tab === 'Appointments') {
      try {
        const res = await appointmentsApi.getClientAppointments(cId);
        setAppointments(res.data || []);
      } catch (e) {
        setAppointments([]);
      }
    } else if (tab === 'Progress') {
      try {
        const res = await healthApi.getByClient(cId);
        setHealthMetrics(res.data || []);
      } catch (e) {
        setHealthMetrics([]);
      }
    }
  };

  const openClientWorkspace = (clientObj) => {
    setSelectedClient(clientObj);
    setWorkspaceTab('Overview');
    setWorkspaceModal(true);
  };

  const handleTabChange = (newTab) => {
    setWorkspaceTab(newTab);
    if (selectedClient) {
      loadWorkspaceData(selectedClient, newTab);
    }
  };

  // --- ACTIONS INSIDE CLIENT WORKSPACE ---
  const handleSendMessage = async () => {
    if (!inputMsg.trim() || !selectedClient) return;
    const cId = selectedClient.id || selectedClient.client_id;
    const msgText = inputMsg.trim();
    setInputMsg('');

    try {
      const res = await messagesApi.sendMessage(trainerId, cId, msgText);
      setMessages(prev => [...prev, res.data || { id: Date.now(), sender_id: trainerId, receiver_id: cId, content: msgText, created_at: new Date() }]);
    } catch (e) {
      showToast('Failed to send message', 'error');
    }
  };

  const handleCreateWorkout = async () => {
    if (!workoutForm.title.trim() || !selectedClient) {
      showToast('Title is required', 'error');
      return;
    }
    const cId = selectedClient.id || selectedClient.client_id;
    setWorkoutLoading(true);
    try {
      await workoutsApi.create({
        client_id: cId,
        trainer_id: trainerId,
        title: workoutForm.title.trim(),
        description: workoutForm.description.trim()
      });
      showToast('Workout plan assigned successfully!');
      setWorkoutModal(false);
      setWorkoutForm({ title: '', description: '' });
      loadWorkspaceData(selectedClient, 'Workouts');
    } catch (e) {
      showToast(e.message || 'Failed to assign workout', 'error');
    } finally {
      setWorkoutLoading(false);
    }
  };

  const handleCreateDietPlan = async () => {
    if (!dietForm.title.trim() || !selectedClient) {
      showToast('Plan title is required', 'error');
      return;
    }
    const cId = selectedClient.id || selectedClient.client_id;
    setDietLoading(true);
    try {
      await dietPlansApi.assignDietPlan({
        client_id: cId,
        trainer_id: trainerId,
        title: dietForm.title.trim(),
        daily_calories: parseInt(dietForm.calories) || 2000,
        daily_protein: parseFloat(dietForm.protein) || 150,
        daily_carbs: parseFloat(dietForm.carbs) || 200,
        daily_fat: parseFloat(dietForm.fat) || 60,
        notes: dietForm.notes.trim()
      });
      showToast('Diet plan assigned successfully!');
      setDietModal(false);
      loadWorkspaceData(selectedClient, 'Diet');
    } catch (e) {
      showToast(e.message || 'Failed to assign diet plan', 'error');
    } finally {
      setDietLoading(false);
    }
  };

  const handleCreateAppointment = async () => {
    if (!appointForm.date || !appointForm.time || !selectedClient) {
      showToast('Date and time are required', 'error');
      return;
    }
    const cId = selectedClient.id || selectedClient.client_id;
    setAppointLoading(true);
    try {
      await appointmentsApi.createAppointment({
        trainer_id: trainerId,
        client_id: cId,
        appointment_date: appointForm.date,
        appointment_time: appointForm.time,
        appointment_type: appointForm.type,
        notes: appointForm.notes
      });
      showToast('Appointment scheduled!');
      setAppointModal(false);
      loadWorkspaceData(selectedClient, 'Appointments');
    } catch (e) {
      showToast(e.message || 'Failed to schedule appointment', 'error');
    } finally {
      setAppointLoading(false);
    }
  };

  const filteredClients = clients.filter(c => {
    const matchSearch = (c.name || '').toLowerCase().includes(search.toLowerCase()) ||
      (c.member_id || '').toLowerCase().includes(search.toLowerCase()) ||
      (c.email || '').toLowerCase().includes(search.toLowerCase());
    const matchFilter = filter === 'All' || (c.membership_status || '').toLowerCase() === filter.toLowerCase();
    return matchSearch && matchFilter;
  });

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView
        style={[styles.container, { paddingTop: insets.top + 64 }]}
        contentContainerStyle={{ paddingBottom: 120 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />}
      >
        {/* Workspace Title & Search Header */}
        <View style={styles.searchCard}>
          <Text style={styles.workspaceHeaderTitle}>My Clients Workspace</Text>
          <Text style={styles.workspaceHeaderSub}>Manage your assigned gym athletes</Text>

          <View style={styles.searchRow}>
            <Ionicons name="search-outline" size={18} color={colors.textMuted} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search by name, ID (e.g. MM-2026-00001)..."
              placeholderTextColor={colors.textMuted}
              value={search}
              onChangeText={setSearch}
            />
            {search.length > 0 && (
              <TouchableOpacity onPress={() => setSearch('')}>
                <Ionicons name="close-circle" size={16} color={colors.textMuted} />
              </TouchableOpacity>
            )}
          </View>

          {/* Filter Pills */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 12 }}>
            {['All', 'Active', 'Expired'].map(f => (
              <TouchableOpacity
                key={f}
                style={[styles.chip, filter === f && styles.chipActive]}
                onPress={() => setFilter(f)}
              >
                <Text style={[styles.chipText, filter === f && styles.chipTextActive]}>{f}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>

        {/* Action Row */}
        <View style={styles.summaryRow}>
          <Text style={styles.summaryText}>
            Assigned Athletes: <Text style={{ color: colors.accent, fontWeight: '700' }}>{filteredClients.length}</Text>
          </Text>
          <TouchableOpacity style={styles.addClientBtn} activeOpacity={0.8} onPress={handleOpenAssignModal}>
            <Ionicons name="person-add-outline" size={14} color={colors.onPrimary} />
            <Text style={styles.addClientText}>Assign Client</Text>
          </TouchableOpacity>
        </View>

        {/* Clients List */}
        {loading ? (
          <View style={styles.loadingCenter}>
            <ActivityIndicator size="large" color={colors.accent} />
            <Text style={styles.loadingText}>Loading assigned clients...</Text>
          </View>
        ) : filteredClients.length > 0 ? (
          <View style={{ gap: 14 }}>
            {filteredClients.map(c => (
              <TouchableOpacity
                key={c.id || c.client_id}
                style={styles.clientCard}
                activeOpacity={0.85}
                onPress={() => openClientWorkspace(c)}
              >
                <View style={styles.cardHeader}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <View style={styles.avatarPlaceholder}>
                      <Text style={styles.avatarLetter}>{c.name?.[0]?.toUpperCase() || 'C'}</Text>
                    </View>
                    <View>
                      <Text style={styles.clientName}>{c.name}</Text>
                      <Text style={styles.clientMemberId}>{c.member_id || 'MM-2026-00001'}</Text>
                      <Text style={styles.clientEmail}>{c.email}</Text>
                    </View>
                  </View>
                  <View style={[
                    styles.statusPill,
                    { backgroundColor: (c.membership_status || 'ACTIVE').toUpperCase() === 'ACTIVE' ? 'rgba(76,175,80,0.12)' : 'rgba(244,67,54,0.12)' }
                  ]}>
                    <Text style={[
                      styles.statusPillText,
                      { color: (c.membership_status || 'ACTIVE').toUpperCase() === 'ACTIVE' ? '#4CAF50' : '#F44336' }
                    ]}>
                      {(c.membership_status || 'ACTIVE').toUpperCase()}
                    </Text>
                  </View>
                </View>

                <View style={styles.cardInfoGrid}>
                  <View style={styles.cardInfoBox}>
                    <Text style={styles.cardInfoLabel}>WEIGHT</Text>
                    <Text style={styles.cardInfoValue}>{c.weight_kg ? `${c.weight_kg} kg` : '—'}</Text>
                  </View>
                  <View style={styles.cardInfoBox}>
                    <Text style={styles.cardInfoLabel}>BMI</Text>
                    <Text style={styles.cardInfoValue}>{c.bmi || '—'}</Text>
                  </View>
                  <View style={styles.cardInfoBox}>
                    <Text style={styles.cardInfoLabel}>GOAL</Text>
                    <Text style={[styles.cardInfoValue, { color: colors.accent }]}>
                      {(c.fitness_goal || 'Fitness').replace('_', ' ').toUpperCase()}
                    </Text>
                  </View>
                </View>

                <View style={styles.cardFooter}>
                  <Text style={styles.openWorkspaceText}>Open Client Workspace</Text>
                  <Ionicons name="chevron-forward" size={16} color={colors.accent} />
                </View>
              </TouchableOpacity>
            ))}
          </View>
        ) : (
          <View style={styles.emptyState}>
            <Ionicons name="people-outline" size={48} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>No Clients Assigned Yet</Text>
            <Text style={styles.emptySub}>Assign registered gym athletes to manage their workouts, diet, messages, and progress.</Text>
            <TouchableOpacity style={styles.emptyAddBtn} onPress={handleOpenAssignModal}>
              <Text style={styles.emptyAddText}>Assign First Client</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>

      {/* ASSIGN CLIENT MODAL */}
      <ActionModal
        visible={assignModal}
        title="Assign Registered Client"
        onClose={() => setAssignModal(false)}
        onSubmit={handleAssignClient}
        loading={assignLoading}
      >
        <Text style={styles.modalSub}>Select an unassigned athlete registered in your gym:</Text>
        <View style={{ gap: 8, maxHeight: 300 }}>
          {unassignedClients.length > 0 ? (
            <ScrollView style={{ maxHeight: 250 }}>
              {unassignedClients.map(u => (
                <TouchableOpacity
                  key={u.id}
                  style={[styles.selectRow, selectedUnassignedId === u.id && styles.selectRowActive]}
                  onPress={() => setSelectedUnassignedId(u.id)}
                >
                  <Ionicons name="person-circle" size={32} color={selectedUnassignedId === u.id ? colors.accent : colors.textSecondary} />
                  <View style={{ flex: 1, marginLeft: 10 }}>
                    <Text style={styles.selectName}>{u.name}</Text>
                    <Text style={styles.selectId}>{u.member_id || 'Client ID'} · {u.email}</Text>
                  </View>
                  {selectedUnassignedId === u.id && <Ionicons name="checkmark-circle" size={20} color={colors.accent} />}
                </TouchableOpacity>
              ))}
            </ScrollView>
          ) : (
            <Text style={styles.noUnassignedText}>No unassigned clients found. All registered athletes are currently allocated.</Text>
          )}
        </View>
      </ActionModal>

      {/* INDIVIDUAL CLIENT WORKSPACE FULLSCREEN MODAL */}
      <Modal visible={workspaceModal} animationType="slide" onRequestClose={() => setWorkspaceModal(false)}>
        <View style={[styles.workspaceContainer, { backgroundColor: colors.background, paddingTop: insets.top + 10 }]}>
          {/* Workspace Top Header */}
          <View style={styles.wsHeader}>
            <TouchableOpacity onPress={() => setWorkspaceModal(false)} style={styles.wsBackBtn}>
              <Ionicons name="arrow-back" size={22} color={colors.accent} />
              <Text style={styles.wsBackText}>Clients List</Text>
            </TouchableOpacity>
            <View style={styles.wsHeaderBadge}>
              <Text style={styles.wsHeaderBadgeText}>{selectedClient?.member_id || 'MM-2026-00001'}</Text>
            </View>
          </View>

          {/* Client Title Banner */}
          <View style={styles.wsBanner}>
            <View style={styles.avatarPlaceholderLarge}>
              <Text style={styles.avatarLetterLarge}>{selectedClient?.name?.[0]?.toUpperCase() || 'C'}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.wsClientName}>{selectedClient?.name}</Text>
              <Text style={styles.wsClientMeta}>{selectedClient?.email}</Text>
              <Text style={styles.wsClientGoal}>Goal: {(selectedClient?.fitness_goal || 'Maintenance').replace('_', ' ').toUpperCase()}</Text>
            </View>
          </View>

          {/* Workspace Section Tabs Bar */}
          <View style={styles.wsTabBar}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {['Overview', 'Messages', 'Workouts', 'Diet', 'Appointments', 'Progress'].map(tabName => (
                <TouchableOpacity
                  key={tabName}
                  style={[styles.wsTab, workspaceTab === tabName && styles.wsTabActive]}
                  onPress={() => handleTabChange(tabName)}
                >
                  <Text style={[styles.wsTabText, workspaceTab === tabName && styles.wsTabTextActive]}>{tabName}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>

          {/* Workspace Tab Content */}
          <ScrollView contentContainerStyle={styles.wsContent}>
            {/* OVERVIEW TAB */}
            {workspaceTab === 'Overview' && (
              <View style={styles.wsCard}>
                <Text style={styles.wsCardTitle}>Athlete Overview</Text>
                <View style={styles.wsGrid}>
                  <View style={styles.wsBox}>
                    <Text style={styles.wsBoxLabel}>MEMBER ID</Text>
                    <Text style={[styles.wsBoxValue, { color: colors.accent }]}>{selectedClient?.member_id || 'MM-2026-00001'}</Text>
                  </View>
                  <View style={styles.wsBox}>
                    <Text style={styles.wsBoxLabel}>STATUS</Text>
                    <Text style={[styles.wsBoxValue, { color: '#4CAF50' }]}>ACTIVE</Text>
                  </View>
                  <View style={styles.wsBox}>
                    <Text style={styles.wsBoxLabel}>HEIGHT</Text>
                    <Text style={styles.wsBoxValue}>{selectedClient?.height_cm ? `${selectedClient.height_cm} cm` : '—'}</Text>
                  </View>
                  <View style={styles.wsBox}>
                    <Text style={styles.wsBoxLabel}>WEIGHT</Text>
                    <Text style={styles.wsBoxValue}>{selectedClient?.weight_kg ? `${selectedClient.weight_kg} kg` : '—'}</Text>
                  </View>
                  <View style={styles.wsBox}>
                    <Text style={styles.wsBoxLabel}>BMI</Text>
                    <Text style={styles.wsBoxValue}>{selectedClient?.bmi || '—'}</Text>
                  </View>
                  <View style={styles.wsBox}>
                    <Text style={styles.wsBoxLabel}>DIET PREF</Text>
                    <Text style={styles.wsBoxValue}>{(selectedClient?.dietary_preference || 'Non-Veg').toUpperCase()}</Text>
                  </View>
                </View>
              </View>
            )}

            {/* MESSAGES TAB */}
            {workspaceTab === 'Messages' && (
              <View style={styles.wsCard}>
                <Text style={styles.wsCardTitle}>Direct Conversation</Text>

                {chatLoading ? (
                  <ActivityIndicator color={colors.accent} style={{ padding: 20 }} />
                ) : (
                  <View style={styles.chatBox}>
                    {messages.length > 0 ? (
                      messages.map(m => (
                        <View
                          key={m.id}
                          style={[
                            styles.msgBubble,
                            m.sender_id === trainerId ? styles.msgTrainer : styles.msgClient
                          ]}
                        >
                          <Text style={styles.msgText}>{m.content}</Text>
                          <Text style={styles.msgTime}>
                            {new Date(m.created_at || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </Text>
                        </View>
                      ))
                    ) : (
                      <Text style={styles.emptySub}>No messages yet. Send a message to start the conversation.</Text>
                    )}
                  </View>
                )}

                <View style={styles.chatInputRow}>
                  <TextInput
                    style={styles.chatInput}
                    placeholder="Write instructions or guidance..."
                    placeholderTextColor={colors.textMuted}
                    value={inputMsg}
                    onChangeText={setInputMsg}
                  />
                  <TouchableOpacity style={styles.sendBtn} onPress={handleSendMessage}>
                    <Ionicons name="send" size={18} color={colors.onPrimary} />
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* WORKOUTS TAB */}
            {workspaceTab === 'Workouts' && (
              <View style={styles.wsCard}>
                <View style={styles.cardHeaderRow}>
                  <Text style={styles.wsCardTitle}>Assigned Workouts</Text>
                  <TouchableOpacity style={styles.actionPillBtn} onPress={() => setWorkoutModal(true)}>
                    <Ionicons name="add-circle" size={16} color={colors.onPrimary} />
                    <Text style={styles.actionPillText}>Assign Workout</Text>
                  </TouchableOpacity>
                </View>

                {clientWorkouts.length > 0 ? (
                  clientWorkouts.map(w => (
                    <View key={w.id} style={styles.itemRow}>
                      <Ionicons name="barbell-outline" size={24} color={colors.accent} />
                      <View style={{ flex: 1, marginLeft: 10 }}>
                        <Text style={styles.itemTitle}>{w.title || w.name}</Text>
                        <Text style={styles.itemSub}>{w.description || 'Target routine'}</Text>
                      </View>
                    </View>
                  ))
                ) : (
                  <Text style={styles.emptySub}>No workouts assigned to this client yet.</Text>
                )}
              </View>
            )}

            {/* DIET TAB */}
            {workspaceTab === 'Diet' && (
              <View style={styles.wsCard}>
                <View style={styles.cardHeaderRow}>
                  <Text style={styles.wsCardTitle}>Nutrition Strategy</Text>
                  <TouchableOpacity style={styles.actionPillBtn} onPress={() => setDietModal(true)}>
                    <Ionicons name="nutrition" size={16} color={colors.onPrimary} />
                    <Text style={styles.actionPillText}>Assign Plan</Text>
                  </TouchableOpacity>
                </View>

                {activeDietPlan ? (
                  <View style={styles.dietBox}>
                    <Text style={styles.dietTitle}>{activeDietPlan.title}</Text>
                    <View style={styles.macroStrip}>
                      <View style={styles.macroPill}>
                        <Text style={styles.macroPillLabel}>CALORIES</Text>
                        <Text style={[styles.macroPillVal, { color: colors.accent }]}>{activeDietPlan.daily_calories} kcal</Text>
                      </View>
                      <View style={styles.macroPill}>
                        <Text style={styles.macroPillLabel}>PROTEIN</Text>
                        <Text style={styles.macroPillVal}>{activeDietPlan.daily_protein}g</Text>
                      </View>
                      <View style={styles.macroPill}>
                        <Text style={styles.macroPillLabel}>CARBS</Text>
                        <Text style={styles.macroPillVal}>{activeDietPlan.daily_carbs}g</Text>
                      </View>
                      <View style={styles.macroPill}>
                        <Text style={styles.macroPillLabel}>FAT</Text>
                        <Text style={styles.macroPillVal}>{activeDietPlan.daily_fat}g</Text>
                      </View>
                    </View>
                    {activeDietPlan.notes ? <Text style={styles.dietNotes}>Notes: {activeDietPlan.notes}</Text> : null}
                  </View>
                ) : (
                  <Text style={styles.emptySub}>No active diet plan assigned. Tap 'Assign Plan' to create one.</Text>
                )}
              </View>
            )}

            {/* APPOINTMENTS TAB */}
            {workspaceTab === 'Appointments' && (
              <View style={styles.wsCard}>
                <View style={styles.cardHeaderRow}>
                  <Text style={styles.wsCardTitle}>Scheduled Appointments</Text>
                  <TouchableOpacity style={styles.actionPillBtn} onPress={() => setAppointModal(true)}>
                    <Ionicons name="calendar" size={16} color={colors.onPrimary} />
                    <Text style={styles.actionPillText}>Schedule</Text>
                  </TouchableOpacity>
                </View>

                {appointments.length > 0 ? (
                  appointments.map(app => (
                    <View key={app.id} style={styles.itemRow}>
                      <Ionicons name="calendar-outline" size={24} color={colors.accent} />
                      <View style={{ flex: 1, marginLeft: 10 }}>
                        <Text style={styles.itemTitle}>{app.appointment_type} ({app.status.toUpperCase()})</Text>
                        <Text style={styles.itemSub}>{app.appointment_date} at {app.appointment_time}</Text>
                        {app.notes ? <Text style={styles.itemSub}>Notes: {app.notes}</Text> : null}
                      </View>
                    </View>
                  ))
                ) : (
                  <Text style={styles.emptySub}>No appointments scheduled with this client.</Text>
                )}
              </View>
            )}

            {/* PROGRESS TAB */}
            {workspaceTab === 'Progress' && (
              <View style={styles.wsCard}>
                <Text style={styles.wsCardTitle}>Historical Progress & Biometrics</Text>
                {healthMetrics.length > 0 ? (
                  healthMetrics.map(hm => (
                    <View key={hm.id} style={styles.itemRow}>
                      <Ionicons name="scale-outline" size={24} color={colors.accent} />
                      <View style={{ flex: 1, marginLeft: 10 }}>
                        <Text style={styles.itemTitle}>Weight: {hm.weight_kg} kg | BMI: {hm.bmi || '—'}</Text>
                        <Text style={styles.itemSub}>Recorded: {new Date(hm.recorded_at).toLocaleDateString('en-IN')}</Text>
                        {hm.notes ? <Text style={styles.itemSub}>{hm.notes}</Text> : null}
                      </View>
                    </View>
                  ))
                ) : (
                  <Text style={styles.emptySub}>No recorded historical progress records for this client.</Text>
                )}
              </View>
            )}
            <View style={{ height: 60 }} />
          </ScrollView>
        </View>
      </Modal>

      {/* ASSIGN WORKOUT MODAL */}
      <ActionModal
        visible={workoutModal}
        title="Assign Workout Routine"
        onClose={() => setWorkoutModal(false)}
        onSubmit={handleCreateWorkout}
        loading={workoutLoading}
      >
        <FormInput label="Routine Title" value={workoutForm.title} onChangeText={v => setWorkoutForm(p => ({ ...p, title: v }))} placeholder="e.g. Chest & Triceps Hypertrophy" />
        <FormInput label="Exercise Details & Sets" value={workoutForm.description} onChangeText={v => setWorkoutForm(p => ({ ...p, description: v }))} placeholder="4 sets Bench Press, 3 sets Incline DB Press" multiline />
      </ActionModal>

      {/* ASSIGN DIET MODAL */}
      <ActionModal
        visible={dietModal}
        title="Assign Nutrition Strategy"
        onClose={() => setDietModal(false)}
        onSubmit={handleCreateDietPlan}
        loading={dietLoading}
      >
        <FormInput label="Strategy Title" value={dietForm.title} onChangeText={v => setDietForm(p => ({ ...p, title: v }))} placeholder="Title" />
        <FormInput label="Daily Calories (kcal)" value={dietForm.calories} onChangeText={v => setDietForm(p => ({ ...p, calories: v }))} keyboardType="numeric" />
        <FormInput label="Protein (g)" value={dietForm.protein} onChangeText={v => setDietForm(p => ({ ...p, protein: v }))} keyboardType="numeric" />
        <FormInput label="Carbs (g)" value={dietForm.carbs} onChangeText={v => setDietForm(p => ({ ...p, carbs: v }))} keyboardType="numeric" />
        <FormInput label="Fat (g)" value={dietForm.fat} onChangeText={v => setDietForm(p => ({ ...p, fat: v }))} keyboardType="numeric" />
        <FormInput label="Trainer Notes" value={dietForm.notes} onChangeText={v => setDietForm(p => ({ ...p, notes: v }))} placeholder="Guidelines for athlete" multiline />
      </ActionModal>

      {/* SCHEDULE APPOINTMENT MODAL */}
      <ActionModal
        visible={appointModal}
        title="Schedule Session Appointment"
        onClose={() => setAppointModal(false)}
        onSubmit={handleCreateAppointment}
        loading={appointLoading}
      >
        <FormInput label="Date (YYYY-MM-DD)" value={appointForm.date} onChangeText={v => setAppointForm(p => ({ ...p, date: v }))} placeholder="2026-06-15" />
        <FormInput label="Time" value={appointForm.time} onChangeText={v => setAppointForm(p => ({ ...p, time: v }))} placeholder="10:00 AM" />
        <FormInput label="Type" value={appointForm.type} onChangeText={v => setAppointForm(p => ({ ...p, type: v }))} placeholder="Consultation / Form Check" />
        <FormInput label="Notes" value={appointForm.notes} onChangeText={v => setAppointForm(p => ({ ...p, notes: v }))} placeholder="Session notes" multiline />
      </ActionModal>

      <Toast {...toast} onHide={() => setToast(t => ({ ...t, visible: false }))} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 14 },
  searchCard: { backgroundColor: colors.surface, borderRadius: 18, padding: 16, marginTop: 14, marginBottom: 12, borderWidth: 1, borderColor: colors.border },
  workspaceHeaderTitle: { fontSize: 20, fontWeight: 'bold', color: colors.accent },
  workspaceHeaderSub: { fontSize: 13, color: colors.textSecondary, marginBottom: 12 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.surfaceContainerLow, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, borderWidth: 1, borderColor: colors.border },
  searchInput: { flex: 1, fontSize: 14, color: colors.heading },
  chip: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 100, backgroundColor: colors.surfaceContainerHigh, marginRight: 8, borderWidth: 1, borderColor: colors.border },
  chipActive: { backgroundColor: colors.accentDim, borderColor: colors.accent },
  chipText: { fontSize: 13, fontWeight: '600', color: colors.textSecondary },
  chipTextActive: { color: colors.accent, fontWeight: 'bold' },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  summaryText: { fontSize: 13, color: colors.textMuted },
  addClientBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.accent, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 12 },
  addClientText: { fontSize: 12, fontWeight: 'bold', color: colors.onPrimary },
  loadingCenter: { alignItems: 'center', paddingVertical: 48, gap: 12 },
  loadingText: { color: colors.textMuted, fontSize: 14 },
  clientCard: { backgroundColor: colors.surface, borderRadius: 20, padding: 16, borderWidth: 1, borderColor: colors.border },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  avatarPlaceholder: { width: 48, height: 48, borderRadius: 14, backgroundColor: colors.accentDim, borderWidth: 1, borderColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  avatarLetter: { fontSize: 20, fontWeight: 'bold', color: colors.accent },
  clientName: { fontSize: 16, fontWeight: 'bold', color: colors.heading },
  clientMemberId: { fontSize: 12, fontWeight: 'bold', color: colors.accent },
  clientEmail: { fontSize: 11, color: colors.textSecondary },
  statusPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 100 },
  statusPillText: { fontSize: 10, fontWeight: 'bold' },
  cardInfoGrid: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  cardInfoBox: { flex: 1, backgroundColor: colors.surfaceContainerLow, borderRadius: 10, padding: 8, borderWidth: 1, borderColor: colors.border },
  cardInfoLabel: { fontSize: 9, fontWeight: 'bold', color: colors.textMuted },
  cardInfoValue: { fontSize: 13, fontWeight: 'bold', color: colors.heading, marginTop: 2 },
  cardFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.border },
  openWorkspaceText: { fontSize: 12, fontWeight: 'bold', color: colors.accent },
  emptyState: { alignItems: 'center', paddingVertical: 48, paddingHorizontal: 20 },
  emptyTitle: { color: colors.heading, fontSize: 18, fontWeight: 'bold', marginTop: 12 },
  emptySub: { color: colors.textMuted, fontSize: 13, textAlign: 'center', marginTop: 6, marginBottom: 16, lineHeight: 18 },
  emptyAddBtn: { backgroundColor: colors.accent, paddingHorizontal: 20, paddingVertical: 10, borderRadius: 12 },
  emptyAddText: { color: colors.onPrimary, fontWeight: 'bold', fontSize: 14 },
  modalSub: { fontSize: 13, color: colors.textSecondary, marginBottom: 12 },
  selectRow: { flexDirection: 'row', alignItems: 'center', padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.border, marginBottom: 8 },
  selectRowActive: { borderColor: colors.accent, backgroundColor: colors.accentDim },
  selectName: { fontSize: 14, fontWeight: 'bold', color: colors.heading },
  selectId: { fontSize: 12, color: colors.textSecondary },
  noUnassignedText: { color: colors.textMuted, fontSize: 13, textAlign: 'center', paddingVertical: 20 },
  // Workspace Modal Styles
  workspaceContainer: { flex: 1 },
  wsHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 10 },
  wsBackBtn: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  wsBackText: { fontSize: 14, fontWeight: 'bold', color: colors.accent },
  wsHeaderBadge: { backgroundColor: colors.accentDim, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 100, borderWidth: 1, borderColor: colors.accent },
  wsHeaderBadgeText: { fontSize: 12, fontWeight: 'bold', color: colors.accent },
  wsBanner: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border },
  avatarPlaceholderLarge: { width: 56, height: 56, borderRadius: 16, backgroundColor: colors.accentDim, borderWidth: 2, borderColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  avatarLetterLarge: { fontSize: 24, fontWeight: 'bold', color: colors.accent },
  wsClientName: { fontSize: 20, fontWeight: 'bold', color: colors.heading },
  wsClientMeta: { fontSize: 12, color: colors.textSecondary },
  wsClientGoal: { fontSize: 12, fontWeight: 'bold', color: colors.accent, marginTop: 2 },
  wsTabBar: { height: 48, borderBottomWidth: 1, borderBottomColor: colors.border, backgroundColor: colors.surface },
  wsTab: { paddingHorizontal: 16, justifyContent: 'center', height: '100%', borderBottomWidth: 3, borderBottomColor: 'transparent' },
  wsTabActive: { borderBottomColor: colors.accent },
  wsTabText: { fontSize: 13, fontWeight: 'bold', color: colors.textSecondary },
  wsTabTextActive: { color: colors.accent },
  wsContent: { padding: 16 },
  wsCard: { backgroundColor: colors.surface, borderRadius: 18, padding: 16, borderWidth: 1, borderColor: colors.border, marginBottom: 16 },
  wsCardTitle: { fontSize: 16, fontWeight: 'bold', color: colors.heading, marginBottom: 12 },
  wsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  wsBox: { width: '48%', backgroundColor: colors.surfaceContainerLow, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.border },
  wsBoxLabel: { fontSize: 10, fontWeight: 'bold', color: colors.textMuted },
  wsBoxValue: { fontSize: 14, fontWeight: 'bold', color: colors.heading, marginTop: 4 },
  cardHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  actionPillBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.accent, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 100 },
  actionPillText: { fontSize: 12, fontWeight: 'bold', color: colors.onPrimary },
  chatBox: { gap: 10, marginBottom: 14, maxHeight: 280 },
  msgBubble: { padding: 12, borderRadius: 14, maxWidth: '80%' },
  msgTrainer: { alignSelf: 'flex-end', backgroundColor: 'rgba(232,232,64,0.18)', borderWidth: 1, borderColor: colors.accent },
  msgClient: { alignSelf: 'flex-start', backgroundColor: colors.surfaceContainerLow, borderWidth: 1, borderColor: colors.border },
  msgText: { fontSize: 14, color: colors.heading },
  msgTime: { fontSize: 9, color: colors.textMuted, marginTop: 4, textAlign: 'right' },
  chatInputRow: { flexDirection: 'row', gap: 10 },
  chatInput: { flex: 1, height: 48, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background, paddingHorizontal: 14, fontSize: 14, color: colors.heading },
  sendBtn: { width: 48, height: 48, borderRadius: 12, backgroundColor: colors.accent, justifyContent: 'center', alignItems: 'center' },
  itemRow: { flexDirection: 'row', alignItems: 'center', padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.border, marginBottom: 8, backgroundColor: colors.surfaceContainerLow },
  itemTitle: { fontSize: 14, fontWeight: 'bold', color: colors.heading },
  itemSub: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  dietBox: { backgroundColor: colors.surfaceContainerLow, padding: 14, borderRadius: 14, borderWidth: 1, borderColor: colors.border },
  dietTitle: { fontSize: 16, fontWeight: 'bold', color: colors.heading, marginBottom: 10 },
  macroStrip: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  macroPill: { backgroundColor: colors.surface, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, borderWidth: 1, borderColor: colors.border },
  macroPillLabel: { fontSize: 9, fontWeight: 'bold', color: colors.textMuted },
  macroPillVal: { fontSize: 13, fontWeight: 'bold', color: colors.heading, marginTop: 2 },
  dietNotes: { fontSize: 12, color: colors.textSecondary, marginTop: 10, fontStyle: 'italic' },
});
