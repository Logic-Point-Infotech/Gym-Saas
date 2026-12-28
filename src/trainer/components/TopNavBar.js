// src/trainer/components/TopNavBar.js
import React, { useContext, useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Modal,
  FlatList,
  ActivityIndicator,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../theme/colors';
import { AuthContext } from '../../context/AuthContext';
import { getProfile } from '../../api/profileApi';
import { getNotifications, markAsRead } from '../../api/notificationApi';
import GymLogo from '../../components/GymLogo';

export default function TopNavBar({ onSwitchRole }) {
  const insets = useSafeAreaInsets();
  const { user } = useContext(AuthContext);
  const [gymLogoUrl, setGymLogoUrl] = useState(user?.gym_logo_url || null);
  const [gymName, setGymName] = useState(user?.gym_name || null);

  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [notifLoading, setNotifLoading] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const prof = await getProfile().catch(() => null);
        if (active && prof) {
          setGymLogoUrl(prof.gym_id ? (prof.gym_logo_url || null) : null);
          setGymName(prof.gym_id ? (prof.gym_name || null) : null);
        }
      } catch (e) {}
    })();
    return () => { active = false; };
  }, [user?.id, user?.gym_id]);

  const fetchNotifs = useCallback(async () => {
    if (!user?.id) return;
    setNotifLoading(true);
    try {
      const list = await getNotifications();
      setNotifications(Array.isArray(list) ? list : []);
    } catch {
      setNotifications([]);
    } finally {
      setNotifLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    fetchNotifs();
  }, [fetchNotifs]);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const handleOpenNotifs = () => {
    setNotifOpen(true);
    fetchNotifs();
  };

  const handleMarkRead = async (item) => {
    if (!item || item.is_read) return;
    try {
      await markAsRead(item.id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, is_read: true } : n))
      );
    } catch {}
  };

  return (
    <View style={[styles.navbar, { paddingTop: insets.top + 8 }]}>
      <View style={styles.inner}>
        <View style={styles.logoRow}>
          <GymLogo logoUrl={gymLogoUrl} size={34} borderRadius={10} />
          <Text style={styles.logoText} numberOfLines={1}>
            {gymName ? gymName.toUpperCase() : 'VYAYAMAI'}
          </Text>
        </View>

        <View style={styles.rightRow}>
          {onSwitchRole && (
            <TouchableOpacity style={styles.roleSwitchBtn} onPress={onSwitchRole}>
              <Ionicons name="swap-horizontal" size={14} color={colors.accent} />
              <Text style={styles.roleSwitchText}>Switch Role</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            style={styles.iconBtn}
            activeOpacity={0.7}
            onPress={handleOpenNotifs}
          >
            <Ionicons name="notifications-outline" size={18} color={colors.textBody} />
            {unreadCount > 0 && <View style={styles.notifDot} />}
          </TouchableOpacity>
        </View>
      </View>

      {/* Trainer Notifications Modal */}
      <Modal
        visible={notifOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setNotifOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <TouchableOpacity
            style={{ flex: 1 }}
            activeOpacity={1}
            onPress={() => setNotifOpen(false)}
          />
          <View style={[styles.modalSheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
            <View style={styles.modalHandle} />
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Notifications</Text>
              <TouchableOpacity onPress={() => setNotifOpen(false)} style={styles.closeBtn}>
                <Ionicons name="close" size={20} color={colors.heading} />
              </TouchableOpacity>
            </View>

            {notifLoading ? (
              <ActivityIndicator color={colors.accent} style={{ marginVertical: 24 }} />
            ) : (
              <FlatList
                data={notifications}
                keyExtractor={(item, idx) => String(item.id || idx)}
                contentContainerStyle={{ paddingBottom: 12 }}
                ListEmptyComponent={() => (
                  <View style={styles.emptyWrap}>
                    <Ionicons name="notifications-off-outline" size={36} color={colors.textMuted} />
                    <Text style={styles.emptyText}>No notifications yet.</Text>
                  </View>
                )}
                renderItem={({ item }) => (
                  <TouchableOpacity
                    style={[
                      styles.notifItem,
                      !item.is_read && styles.notifItemUnread,
                    ]}
                    onPress={() => handleMarkRead(item)}
                  >
                    <View style={styles.notifHeaderRow}>
                      <Text style={styles.notifItemTitle} numberOfLines={1}>
                        {item.title || 'Update'}
                      </Text>
                      {!item.is_read && <View style={styles.unreadPill} />}
                    </View>
                    <Text style={styles.notifItemBody}>{item.message || ''}</Text>
                    {item.sent_at ? (
                      <Text style={styles.notifItemTime}>
                        {new Date(item.sent_at).toLocaleString()}
                      </Text>
                    ) : null}
                  </TouchableOpacity>
                )}
              />
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  navbar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 100,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  inner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  logoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
    marginRight: 8,
  },
  logoText: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.accent,
    letterSpacing: 0.8,
    flexShrink: 1,
  },
  rightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  roleSwitchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    backgroundColor: colors.accentDim,
    borderWidth: 1,
    borderColor: 'rgba(232, 232, 64, 0.3)',
  },
  roleSwitchText: {
    fontSize: 11,
    fontWeight: 'bold',
    color: colors.accent,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: colors.surfaceContainerHigh,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    position: 'relative',
  },
  notifDot: {
    position: 'absolute',
    top: 7,
    right: 7,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.error,
    borderWidth: 1.5,
    borderColor: colors.surface,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    borderBottomWidth: 0,
    maxHeight: '72%',
    minHeight: '38%',
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  modalHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.borderLight || colors.border,
    alignSelf: 'center',
    marginBottom: 10,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.heading,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.background,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyWrap: {
    alignItems: 'center',
    paddingVertical: 32,
    gap: 8,
  },
  emptyText: {
    fontSize: 13,
    color: colors.textSecondary,
  },
  notifItem: {
    backgroundColor: colors.background,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: 12,
    marginBottom: 8,
  },
  notifItemUnread: {
    borderColor: colors.accent,
  },
  notifHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  notifItemTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.heading,
    flex: 1,
  },
  unreadPill: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.accent,
  },
  notifItemBody: {
    fontSize: 12.5,
    color: colors.textSecondary,
    marginTop: 4,
    lineHeight: 17,
  },
  notifItemTime: {
    fontSize: 10.5,
    color: colors.textMuted,
    marginTop: 6,
  },
});
