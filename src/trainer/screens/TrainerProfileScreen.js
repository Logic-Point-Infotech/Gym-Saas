import React, { useState, useContext } from 'react';
import {
  View, Text, ScrollView, StyleSheet,
  TouchableOpacity,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../theme/colors';
import { Toast, ConfirmDialog } from '../components/UIKit';
import { AuthContext } from '../../context/AuthContext';
import LinearGradient from '../components/LinearGradient';

export default function TrainerProfileScreen({ onSwitchRole }) {
  const insets = useSafeAreaInsets();
  const { user, logout } = useContext(AuthContext);

  const [logoutDialog, setLogoutDialog] = useState(false);
  const [toast, setToast] = useState({ visible: false, message: '', type: 'success' });
  const showToast = (message, type = 'success') => setToast({ visible: true, message, type });

  const handleLogout = async () => {
    setLogoutDialog(false);
    await logout();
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
                <Text style={styles.heroBadgeText}>{user?.member_id || 'MM-2026-T0001'}</Text>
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

        <TouchableOpacity style={styles.logoutBtn} activeOpacity={0.8} onPress={() => setLogoutDialog(true)}>
          <Ionicons name="log-out-outline" size={19} color={colors.error} />
          <Text style={styles.logoutText}>Sign Out</Text>
        </TouchableOpacity>

        <Text style={styles.versionText}>MacroMate Trainer Portal · v2.4.1</Text>
      </ScrollView>

      <ConfirmDialog
        visible={logoutDialog}
        title="Sign Out?"
        message="Are you sure you want to sign out of MacroMate Trainer Portal?"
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
});
