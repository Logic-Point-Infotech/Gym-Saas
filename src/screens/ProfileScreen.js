// src/screens/ProfileScreen.js
import React, { useState, useEffect, useContext } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, Alert, Modal, TextInput } from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { useTheme } from '../constants/ThemeContext';
import { getProfile, updateProfile } from '../api/profileApi';
import { getCurrentMembership } from '../api/membershipApi';
import { AuthContext } from '../context/AuthContext';
import { getClientAccountState, CLIENT_ACCOUNT_STATES } from '../utils/membershipState';

const ProfileScreen = ({ navigation }) => {
  const { theme } = useTheme();
  const { logout } = useContext(AuthContext);
  const [user, setUser] = useState(null);
  const [membership, setMembership] = useState(null);
  const [loading, setLoading] = useState(true);
  const [modalVisible, setModalVisible] = useState(false);

  // Edit Form State
  const [editData, setEditData] = useState({
    weight_kg: '',
    height_cm: '',
  });

  const fetchProfileData = async () => {
    try {
      setLoading(true);
      const [profileData, membershipData] = await Promise.all([
        getProfile().catch(() => null),
        getCurrentMembership().catch(() => null)
      ]);

      setUser(profileData);
      setMembership(membershipData);
      if (profileData) {
        setEditData({
          weight_kg: profileData.weight_kg ? profileData.weight_kg.toString() : '70',
          height_cm: profileData.height_cm ? profileData.height_cm.toString() : '170',
        });
      }
    } catch (err) {
      console.warn('[Profile Fetch Error]', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProfileData();
  }, []);

  const handleLogout = async () => {
    Alert.alert('Logout', 'Are you sure you want to sign out of Vyayamai?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Logout',
        onPress: async () => {
          await logout();
        }
      }
    ]);
  };

  const handleUpdateMetrics = async () => {
    const w = parseFloat(editData.weight_kg);
    const h = parseFloat(editData.height_cm);

    if (isNaN(w) || w <= 0 || isNaN(h) || h <= 0) {
      Alert.alert('Invalid Input', 'Please enter valid positive numbers for height and weight.');
      return;
    }

    try {
      setLoading(true);
      await updateProfile({
        weight_kg: w,
        height_cm: h
      });
      setModalVisible(false);
      await fetchProfileData();
      Alert.alert('Success ✨', 'Body biometrics updated and BMI recalculated.');
    } catch (err) {
      Alert.alert('Update Failed', err.message || 'Unable to update body biometrics. Please try again.');
      setLoading(false);
    }
  };

  if (loading && !user) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  const isRecruited = !!(user?.gym_id || membership?.gym_id);
  const accountState = getClientAccountState(user, membership, user);

  const getCoachStatusDisplay = () => {
    switch (accountState) {
      case CLIENT_ACCOUNT_STATES.ACTIVE_WITH_TRAINER_ASSIGNED:
        return user?.trainer_name || membership?.trainer_name || 'Assigned Coach';
      case CLIENT_ACCOUNT_STATES.ACTIVE_WITH_TRAINER_UNASSIGNED:
        return 'Not Assigned';
      case CLIENT_ACCOUNT_STATES.ACTIVE_WITHOUT_TRAINER:
        return 'No Trainer';
      case CLIENT_ACCOUNT_STATES.MEMBERSHIP_INACTIVE:
      default:
        return 'Membership Inactive';
    }
  };

  const statusColor = accountState !== CLIENT_ACCOUNT_STATES.MEMBERSHIP_INACTIVE ? theme.success : theme.warning;

  return (
    <ScrollView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { backgroundColor: theme.surface }]}>
        <View style={styles.memberIdRow}>
          <Icon name="fingerprint" size={16} color={theme.textSecondary} />
          <Text style={[styles.memberIdLabel, { color: theme.textSecondary }]}> CLIENT ID </Text>
          <Text style={[styles.memberIdVal, { color: theme.primary }]}>{user?.member_id || 'VM-2026-00001'}</Text>
        </View>

        <View style={[styles.avatarBox, { borderColor: theme.primary }]}>
          <Icon name="account" size={60} color={theme.primary} />
        </View>
        <Text style={[styles.name, { color: theme.heading }]}>{user?.name || 'Athlete'}</Text>
        <Text style={[styles.email, { color: theme.textSecondary }]}>{user?.email || 'client@vyayamai.com'}</Text>

        <View style={[styles.badge, { backgroundColor: statusColor + '22', borderColor: statusColor }]}>
          <Text style={[styles.badgeText, { color: statusColor }]}>
            {accountState !== CLIENT_ACCOUNT_STATES.MEMBERSHIP_INACTIVE ? (membership?.plan_name?.toUpperCase() || 'ACTIVE MEMBERSHIP') : 'INACTIVE MEMBERSHIP'}
          </Text>
        </View>
      </View>

      <View style={styles.content}>
        {/* Membership Management Gateway Card */}
        <TouchableOpacity
          style={[styles.membershipGatewayCard, { backgroundColor: theme.surface, borderColor: theme.border }]}
          onPress={() => navigation.navigate('Memberships')}
          activeOpacity={0.88}
        >
          <View style={styles.gatewayHeader}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Icon name="crown" size={22} color={theme.primary} />
              <Text style={[styles.gatewayTitle, { color: theme.heading }]}>Membership Management</Text>
            </View>
            <Icon name="chevron-right" size={22} color={theme.textSecondary} />
          </View>
          <Text style={[styles.gatewaySub, { color: theme.textSecondary }]}>
            {accountState !== CLIENT_ACCOUNT_STATES.MEMBERSHIP_INACTIVE ? 'Manage active gym subscription & benefits' : 'Select a membership package to activate gym access'}
          </Text>
        </TouchableOpacity>

        {/* Biometrics Grid */}
        <View style={styles.grid}>
          <View style={[styles.gridItem, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Text style={[styles.gridLabel, { color: theme.textSecondary }]}>BMI</Text>
            <Text style={[styles.gridVal, { color: theme.heading }]}>{user?.bmi || '22.0'}</Text>
          </View>
          <View style={[styles.gridItem, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Text style={[styles.gridLabel, { color: theme.textSecondary }]}>WEIGHT</Text>
            <Text style={[styles.gridVal, { color: theme.heading }]}>{user?.weight_kg || '70.0'} kg</Text>
          </View>
          <View style={[styles.gridItem, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Text style={[styles.gridLabel, { color: theme.textSecondary }]}>HEIGHT</Text>
            <Text style={[styles.gridVal, { color: theme.heading }]}>{user?.height_cm || '170'} cm</Text>
          </View>
        </View>

        {/* Fitness Preferences List */}
        <View style={[styles.infoList, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={styles.infoRow}>
            <Icon name="bullseye-arrow" size={20} color={theme.primary} />
            <Text style={[styles.infoText, { color: theme.textPrimary }]}>Goal: {(user?.fitness_goal || 'muscle_gain').replace('_', ' ').toUpperCase()}</Text>
          </View>
          <View style={styles.infoRow}>
            <Icon name="leaf" size={20} color={theme.primary} />
            <Text style={[styles.infoText, { color: theme.textPrimary }]}>Diet: {(user?.dietary_preference || 'non_veg').replace('_', ' ').toUpperCase()}</Text>
          </View>
          <View style={styles.infoRow}>
            <Icon name="fire" size={20} color={theme.primary} />
            <Text style={[styles.infoText, { color: theme.textPrimary }]}>Target: {user?.daily_calorie_target || 2200} kcal/day</Text>
          </View>
          <View style={styles.infoRow}>
            <Icon name="account-tie" size={20} color={theme.primary} />
            <Text style={[styles.infoText, { color: theme.textPrimary }]}>
              Coach: {getCoachStatusDisplay()}
            </Text>
          </View>
        </View>

        {/* Action Buttons */}
        <TouchableOpacity style={[styles.editBtn, { backgroundColor: theme.primary }]} onPress={() => setModalVisible(true)}>
          <Text style={[styles.editBtnText, { color: theme.onPrimary }]}>Edit Body Metrics</Text>
        </TouchableOpacity>

        <TouchableOpacity style={[styles.actionBtn, { backgroundColor: theme.surface, borderColor: theme.border }]} onPress={() => navigation.navigate('MemberHistory')}>
          <Icon name="history" size={20} color={theme.primary} style={{ marginRight: 8 }} />
          <Text style={[styles.actionBtnText, { color: theme.textPrimary }]}>Member History & Workout Log</Text>
        </TouchableOpacity>

        <TouchableOpacity style={[styles.actionBtn, { backgroundColor: theme.surface, borderColor: theme.border }]} onPress={() => navigation.navigate('HealthReport')}>
          <Icon name="heart-pulse" size={20} color={theme.primary} style={{ marginRight: 8 }} />
          <Text style={[styles.actionBtnText, { color: theme.textPrimary }]}>Health Records & Trends</Text>
        </TouchableOpacity>

        <TouchableOpacity style={[styles.actionBtn, { backgroundColor: theme.surface, borderColor: theme.border }]} onPress={() => navigation.navigate('BloodReport')}>
          <Icon name="file-document-outline" size={20} color={theme.primary} style={{ marginRight: 8 }} />
          <Text style={[styles.actionBtnText, { color: theme.textPrimary }]}>Blood Report Medical AI</Text>
        </TouchableOpacity>

        <TouchableOpacity style={[styles.logoutBtn, { borderColor: theme.error }]} onPress={handleLogout}>
          <Text style={[styles.logoutText, { color: theme.error }]}>Sign Out of Vyayamai</Text>
        </TouchableOpacity>
      </View>

      {/* Edit Metrics Modal */}
      <Modal visible={modalVisible} transparent animationType="slide">
        <View style={styles.modalBg}>
          <View style={[styles.modalContent, { backgroundColor: theme.surface }]}>
            <Text style={[styles.modalTitle, { color: theme.heading }]}>Update Body Metrics</Text>

            <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>Weight (kg)</Text>
            <TextInput
              style={[styles.input, { borderColor: theme.border, color: theme.textPrimary }]}
              value={editData.weight_kg}
              onChangeText={(v) => setEditData({ ...editData, weight_kg: v })}
              keyboardType="numeric"
            />

            <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>Height (cm)</Text>
            <TextInput
              style={[styles.input, { borderColor: theme.border, color: theme.textPrimary }]}
              value={editData.height_cm}
              onChangeText={(v) => setEditData({ ...editData, height_cm: v })}
              keyboardType="numeric"
            />

            <View style={styles.modalActions}>
              <TouchableOpacity onPress={() => setModalVisible(false)} style={styles.cancelBtn}>
                <Text style={{ color: theme.textSecondary }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={handleUpdateMetrics} style={[styles.saveBtn, { backgroundColor: theme.primary }]}>
                <Text style={{ color: theme.onPrimary, fontWeight: 'bold' }}>Save Changes</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <View style={{ height: 60 }} />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: { alignItems: 'center', padding: 32, paddingTop: 60, borderBottomLeftRadius: 28, borderBottomRightRadius: 28 },
  memberIdRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
  memberIdLabel: { fontSize: 10, fontWeight: 'bold' },
  memberIdVal: { fontSize: 14, fontWeight: 'bold' },
  avatarBox: { width: 92, height: 92, borderRadius: 46, borderWidth: 2, justifyContent: 'center', alignItems: 'center', marginBottom: 12 },
  name: { fontSize: 22, fontWeight: 'bold' },
  email: { fontSize: 13, marginTop: 2 },
  badge: { marginTop: 14, paddingHorizontal: 12, paddingVertical: 5, borderRadius: 8, borderWidth: 1 },
  badgeText: { fontSize: 10, fontWeight: 'bold' },
  content: { padding: 20 },
  membershipGatewayCard: { padding: 18, borderRadius: 20, borderWidth: 1, marginBottom: 20 },
  gatewayHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  gatewayTitle: { fontSize: 16, fontWeight: 'bold' },
  gatewaySub: { fontSize: 12, marginTop: 6, lineHeight: 18 },
  grid: { flexDirection: 'row', gap: 12, marginBottom: 20 },
  gridItem: { flex: 1, padding: 14, borderRadius: 16, borderWidth: 1, alignItems: 'center' },
  gridLabel: { fontSize: 10, fontWeight: 'bold' },
  gridVal: { fontSize: 17, fontWeight: 'bold', marginTop: 4 },
  infoList: { padding: 18, borderRadius: 20, borderWidth: 1, gap: 14 },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  infoText: { fontSize: 14, fontWeight: '500' },
  editBtn: { marginTop: 20, height: 52, borderRadius: 14, justifyContent: 'center', alignItems: 'center' },
  editBtnText: { fontSize: 16, fontWeight: 'bold' },
  actionBtn: { marginTop: 12, height: 52, borderRadius: 14, borderWidth: 1, flexDirection: 'row', justifyContent: 'center', alignItems: 'center' },
  actionBtnText: { fontSize: 15, fontWeight: 'bold' },
  logoutBtn: { marginTop: 24, height: 52, borderRadius: 14, borderWidth: 1, justifyContent: 'center', alignItems: 'center' },
  logoutText: { fontSize: 15, fontWeight: 'bold' },
  modalBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'center', padding: 20 },
  modalContent: { padding: 24, borderRadius: 24 },
  modalTitle: { fontSize: 20, fontWeight: 'bold', marginBottom: 20 },
  inputLabel: { fontSize: 12, fontWeight: 'bold', marginBottom: 8 },
  input: { height: 50, borderWidth: 1, borderRadius: 10, paddingHorizontal: 16, marginBottom: 16 },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 16, marginTop: 16 },
  cancelBtn: { padding: 12 },
  saveBtn: { paddingHorizontal: 20, paddingVertical: 12, borderRadius: 10 }
});

export default ProfileScreen;
