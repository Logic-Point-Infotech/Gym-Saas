import React, { useState, useContext } from 'react';
import {
  View, Text, ScrollView, StyleSheet,
  TouchableOpacity, Linking, Modal, TextInput, Alert,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../theme/colors';
import { Toast, ConfirmDialog } from '../components/UIKit';
import { AuthContext } from '../../context/AuthContext';
import { changePasswordApi, deleteAccountApi } from '../../api/authApi';
import { validatePassword } from '../../utils/helpers';
import APP_CONFIG from '../../config/appConfig';
import LinearGradient from '../components/LinearGradient';

export default function TrainerProfileScreen({ onSwitchRole }) {
  const insets = useSafeAreaInsets();
  const { user, logout } = useContext(AuthContext);

  const [logoutDialog, setLogoutDialog] = useState(false);
  const [passwordModal, setPasswordModal] = useState(false);
  const [deleteModal, setDeleteModal] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState({ visible: false, message: '', type: 'success' });
  const showToast = (message, type = 'success') => setToast({ visible: true, message, type });

  const handleLogout = async () => {
    setLogoutDialog(false);
    await logout();
  };

  const handleChangePassword = async () => {
    if (!currentPassword || !newPassword || !confirmPassword) {
      showToast('Please fill in all password fields.', 'error');
      return;
    }
    const pwdErr = validatePassword(newPassword);
    if (pwdErr) {
      showToast(pwdErr, 'error');
      return;
    }
    if (newPassword !== confirmPassword) {
      showToast('New passwords do not match.', 'error');
      return;
    }
    try {
      setSubmitting(true);
      await changePasswordApi(currentPassword, newPassword);
      setPasswordModal(false);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showToast('Password updated successfully.', 'success');
    } catch (err) {
      showToast(err.message || 'Unable to update password.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (!deletePassword) {
      showToast('Please enter your password to confirm.', 'error');
      return;
    }
    try {
      setSubmitting(true);
      await deleteAccountApi(deletePassword);
      setDeleteModal(false);
      setDeletePassword('');
      Alert.alert('Account Deleted', 'Your VyayamAI Trainer account has been permanently deleted.', [
        { text: 'OK', onPress: () => logout() },
      ]);
    } catch (err) {
      showToast(err.message || 'Unable to delete account.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView
        style={[styles.container, { paddingTop: insets.top + 64 }]}
        contentContainerStyle={{ paddingBottom: 120 }}
        showsVerticalScrollIndicator={false}
      >
        <LinearGradient colors={['#1E1E10', '#111108', '#0A0A12']} style={styles.hero}>
          <View style={styles.heroTop}>
            <View style={styles.avatarPlaceholder}>
              <Text style={styles.avatarLetter}>{user?.name?.[0]?.toUpperCase() || 'T'}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.heroName}>{user?.name || 'Trainer'}</Text>
              <Text style={styles.heroRole}>{user?.email}</Text>
              <View style={styles.heroBadge}>
                <Ionicons name="card" size={11} color={colors.accent} />
                <Text style={styles.heroBadgeText}>{user?.member_id || '—'}</Text>
              </View>
            </View>
          </View>
        </LinearGradient>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Profile Information</Text>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>NAME</Text>
            <Text style={styles.infoVal}>{user?.name}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>EMAIL</Text>
            <Text style={styles.infoVal}>{user?.email}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>TRAINER ID</Text>
            <Text style={[styles.infoVal, { color: colors.accent }]}>{user?.member_id}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>ROLE</Text>
            <Text style={styles.infoVal}>{(user?.role || 'trainer').toUpperCase()}</Text>
          </View>
          {user?.specialization && (
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>SPECIALIZATION</Text>
              <Text style={styles.infoVal}>{user.specialization}</Text>
            </View>
          )}
        </View>

        {onSwitchRole && (
          <TouchableOpacity style={styles.switchBtn} onPress={onSwitchRole}>
            <Ionicons name="swap-horizontal" size={18} color={colors.accent} />
            <Text style={styles.switchBtnText}>Switch to Client Portal</Text>
          </TouchableOpacity>
        )}

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Account & Legal</Text>
          <TouchableOpacity style={styles.infoRow} onPress={() => setPasswordModal(true)}>
            <Text style={styles.infoVal}>Change Password</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.infoRow} onPress={() => Linking.openURL(APP_CONFIG.LEGAL_URLS.PRIVACY_POLICY)}>
            <Text style={styles.infoVal}>Privacy Policy</Text>
            <Ionicons name="open-outline" size={16} color={colors.textMuted} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.infoRow} onPress={() => Linking.openURL(APP_CONFIG.LEGAL_URLS.TERMS_OF_SERVICE)}>
            <Text style={styles.infoVal}>Terms of Service</Text>
            <Ionicons name="open-outline" size={16} color={colors.textMuted} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.infoRow} onPress={() => Linking.openURL(`mailto:${APP_CONFIG.SUPPORT_EMAIL}?subject=VyayamAI%20Trainer%20Support`)}>
            <Text style={styles.infoVal}>Contact Support</Text>
            <Ionicons name="mail-outline" size={16} color={colors.textMuted} />
          </TouchableOpacity>
        </View>

        <TouchableOpacity style={styles.logoutBtn} activeOpacity={0.8} onPress={() => setLogoutDialog(true)}>
          <Ionicons name="log-out-outline" size={19} color={colors.error} />
          <Text style={styles.logoutText}>Sign Out</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.deleteBtn} onPress={() => setDeleteModal(true)}>
          <Text style={styles.deleteBtnText}>Delete Account Permanently</Text>
        </TouchableOpacity>

        <Text style={styles.versionText}>{APP_CONFIG.APP_NAME} Trainer Portal · v{APP_CONFIG.APP_VERSION}</Text>
      </ScrollView>

      <Modal visible={passwordModal} transparent animationType="slide">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={styles.cardTitle}>Change Password</Text>
            <TextInput style={styles.modalInput} placeholder="Current password" placeholderTextColor={colors.textMuted} secureTextEntry value={currentPassword} onChangeText={setCurrentPassword} />
            <TextInput style={styles.modalInput} placeholder="New password (min 8 chars)" placeholderTextColor={colors.textMuted} secureTextEntry value={newPassword} onChangeText={setNewPassword} />
            <TextInput style={styles.modalInput} placeholder="Confirm new password" placeholderTextColor={colors.textMuted} secureTextEntry value={confirmPassword} onChangeText={setConfirmPassword} />
            <View style={styles.modalRow}>
              <TouchableOpacity onPress={() => setPasswordModal(false)} style={styles.modalCancel}><Text style={{ color: colors.textSecondary }}>Cancel</Text></TouchableOpacity>
              <TouchableOpacity onPress={handleChangePassword} disabled={submitting} style={styles.modalSave}><Text style={{ color: '#0A0A12', fontWeight: 'bold' }}>{submitting ? 'Saving...' : 'Update'}</Text></TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={deleteModal} transparent animationType="slide">
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <Text style={[styles.cardTitle, { color: colors.error }]}>Delete Account</Text>
            <Text style={{ color: colors.textSecondary, fontSize: 13, marginBottom: 14 }}>
              This permanently deletes your VyayamAI Trainer account. Enter your password to confirm.
            </Text>
            <TextInput style={styles.modalInput} placeholder="Confirm password" placeholderTextColor={colors.textMuted} secureTextEntry value={deletePassword} onChangeText={setDeletePassword} />
            <View style={styles.modalRow}>
              <TouchableOpacity onPress={() => setDeleteModal(false)} style={styles.modalCancel}><Text style={{ color: colors.textSecondary }}>Cancel</Text></TouchableOpacity>
              <TouchableOpacity onPress={handleDeleteAccount} disabled={submitting} style={[styles.modalSave, { backgroundColor: colors.error }]}><Text style={{ color: '#FFFFFF', fontWeight: 'bold' }}>{submitting ? 'Deleting...' : 'Delete'}</Text></TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <ConfirmDialog
        visible={logoutDialog}
        title="Sign Out?"
        message="Are you sure you want to sign out of VyayamAI Trainer Portal?"
        onConfirm={handleLogout}
        onCancel={() => setLogoutDialog(false)}
      />
      <Toast {...toast} onHide={() => setToast(t => ({ ...t, visible: false }))} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 14 },
  hero: { borderRadius: 22, padding: 20, marginTop: 14, marginBottom: 18, borderWidth: 1, borderColor: 'rgba(232,232,64,0.12)' },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  avatarPlaceholder: { width: 64, height: 64, borderRadius: 20, borderWidth: 2, borderColor: colors.accent, backgroundColor: colors.accentDim, alignItems: 'center', justifyContent: 'center' },
  avatarLetter: { fontSize: 28, fontWeight: 'bold', color: colors.accent },
  heroName: { fontSize: 22, fontWeight: 'bold', color: colors.heading },
  heroRole: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  heroBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.accentDim, alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 100, marginTop: 6, borderWidth: 1, borderColor: colors.accent },
  heroBadgeText: { fontSize: 11, color: colors.accent, fontWeight: 'bold' },
  card: { backgroundColor: colors.surface, borderRadius: 20, padding: 18, marginBottom: 16, borderWidth: 1, borderColor: colors.border },
  cardTitle: { fontSize: 16, fontWeight: 'bold', color: colors.heading, marginBottom: 14 },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.border },
  infoLabel: { fontSize: 10, fontWeight: 'bold', color: colors.textMuted },
  infoVal: { fontSize: 14, fontWeight: 'bold', color: colors.heading },
  switchBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: colors.accentDim, paddingVertical: 14, borderRadius: 14, marginBottom: 14, borderWidth: 1, borderColor: colors.accent },
  switchBtnText: { fontSize: 14, fontWeight: 'bold', color: colors.accent },
  logoutBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, backgroundColor: colors.errorContainer, borderRadius: 16, paddingVertical: 16, marginBottom: 14, borderWidth: 1, borderColor: 'rgba(244,67,54,0.2)' },
  logoutText: { fontSize: 16, fontWeight: 'bold', color: colors.error },
  versionText: { textAlign: 'center', fontSize: 11, color: colors.textMuted, marginBottom: 8 },
  deleteBtn: { alignItems: 'center', paddingVertical: 10, marginBottom: 8 },
  deleteBtnText: { fontSize: 12, color: colors.textMuted, textDecorationLine: 'underline' },
  modalBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'center', padding: 20 },
  modalCard: { backgroundColor: colors.surface, borderRadius: 20, padding: 20, borderWidth: 1, borderColor: colors.border },
  modalInput: { height: 48, borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingHorizontal: 14, color: colors.heading, marginBottom: 12 },
  modalRow: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12, marginTop: 8 },
  modalCancel: { padding: 12 },
  modalSave: { backgroundColor: colors.accent, paddingHorizontal: 20, paddingVertical: 12, borderRadius: 10 },
});
