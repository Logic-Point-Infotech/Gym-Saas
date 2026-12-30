// src/components/HealthVitalsCard.js
// Shared Health Vitals & Smartwatch/Health Connect card for both Client Home (editable + real Health Connect sync) & Trainer Client Workspace (read-only)
import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  TextInput,
  ActivityIndicator,
  Alert,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import client from '../api/client';
import CountUpNumber from './CountUpNumber';
import ParticleBurst from './ParticleBurst';
import {
  isHealthConnectSupported,
  syncTodayFromHealthConnect,
  openHealthConnectStore,
  openHealthConnectAppSettings,
} from '../services/healthConnectService';

const SOURCES = ['Health Connect', 'Google Fit', 'Apple Health', 'Smartwatch', 'Manual'];

export default function HealthVitalsCard({ vitals, editable = false, onUpdated, theme }) {
  const insets = useSafeAreaInsets();
  const surface = theme?.surface || '#14141F';
  const bg = theme?.background || '#0A0A12';
  const border = theme?.border || '#272738';
  const accent = theme?.primary || '#E8E840';
  const heading = theme?.heading || '#F5F5F7';
  const muted = theme?.textSecondary || '#8E8EA0';
  const onPrimary = theme?.onPrimary || '#0A0A12';

  const latest = vitals?.latest || null;

  const [modalOpen, setModalOpen] = useState(false);
  const [steps, setSteps] = useState('');
  const [heartRate, setHeartRate] = useState('');
  const [sleepHours, setSleepHours] = useState('');
  const [caloriesBurned, setCaloriesBurned] = useState('');
  const [spo2, setSpo2] = useState('');
  const [source, setSource] = useState('Health Connect');
  const [saving, setSaving] = useState(false);
  const [syncingDevice, setSyncingDevice] = useState(false);
  const [burstTrigger, setBurstTrigger] = useState(0);

  const openModal = () => {
    setSteps(latest?.steps != null ? String(latest.steps) : '');
    setHeartRate(latest?.heart_rate_bpm != null ? String(latest.heart_rate_bpm) : '');
    setSleepHours(latest?.sleep_hours != null ? String(latest.sleep_hours) : '');
    setCaloriesBurned(latest?.calories_burned != null ? String(latest.calories_burned) : '');
    setSpo2(latest?.spo2_pct != null ? String(latest.spo2_pct) : '');
    setSource(latest?.source || 'Health Connect');
    setModalOpen(true);
  };

  const handleAutoSync = async () => {
    setSyncingDevice(true);
    try {
      const data = await syncTodayFromHealthConnect();
      if (data.steps != null) setSteps(String(data.steps));
      if (data.heart_rate_bpm != null) setHeartRate(String(data.heart_rate_bpm));
      if (data.sleep_hours != null) setSleepHours(String(data.sleep_hours));
      if (data.calories_burned != null) setCaloriesBurned(String(data.calories_burned));
      if (data.spo2_pct != null) setSpo2(String(data.spo2_pct));
      setSource('Health Connect');

      if (!data.hasAnyData) {
        Alert.alert(
          'Connected — No Readings Yet',
          'Health Connect permissions are enabled, but there are no steps, heart rate, sleep, or calorie readings recorded today. Make sure Google Fit or your watch app is set to sync with Health Connect.',
          [
            { text: 'Open Settings', onPress: openHealthConnectAppSettings },
            { text: 'OK', style: 'cancel' },
          ]
        );
        return;
      }

      await client.post('/health/vitals', {
        steps: data.steps != null ? data.steps : undefined,
        heart_rate_bpm: data.heart_rate_bpm != null ? data.heart_rate_bpm : undefined,
        sleep_hours: data.sleep_hours != null ? data.sleep_hours : undefined,
        calories_burned: data.calories_burned != null ? data.calories_burned : undefined,
        spo2_pct: data.spo2_pct != null ? data.spo2_pct : undefined,
        source: 'Health Connect',
      });

      setModalOpen(false);
      setBurstTrigger((n) => n + 1);
      if (onUpdated) onUpdated();
      Alert.alert(
        'Synced from Health Connect',
        'Today’s live readings from your phone/watch have been synced and shared with your coach.'
      );
    } catch (err) {
      if (err?.reason === 'not_installed' || err?.reason === 'update_required') {
        Alert.alert('Health Connect Required', err.message, [
          { text: 'Install / Update', onPress: openHealthConnectStore },
          { text: 'Cancel', style: 'cancel' },
        ]);
      } else if (err?.reason === 'permission_denied') {
        Alert.alert('Permission Needed', err.message, [
          { text: 'Open Settings', onPress: openHealthConnectAppSettings },
          { text: 'OK', style: 'cancel' },
        ]);
      } else {
        Alert.alert('Sync Failed', err?.response?.data?.message || err?.message || 'Unable to sync from Health Connect.');
      }
    } finally {
      setSyncingDevice(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await client.post('/health/vitals', {
        steps: steps.trim() || undefined,
        heart_rate_bpm: heartRate.trim() || undefined,
        sleep_hours: sleepHours.trim() || undefined,
        calories_burned: caloriesBurned.trim() || undefined,
        spo2_pct: spo2.trim() || undefined,
        source,
      });
      setModalOpen(false);
      setBurstTrigger((n) => n + 1);
      if (onUpdated) onUpdated();
      Alert.alert('Vitals Updated', 'Your health vitals have been synced and shared with your coach.');
    } catch (err) {
      Alert.alert('Update Failed', err?.response?.data?.message || err?.message || 'Unable to save vitals.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={[styles.card, { backgroundColor: surface, borderColor: border }]}>
      <View style={styles.header}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.title, { color: heading }]}>Health Vitals & Activity</Text>
          <Text style={[styles.sub, { color: muted }]} numberOfLines={1}>
            {latest
              ? `${latest.source || 'Synced'} · ${latest.recorded_date}`
              : (editable ? 'Connect Google Fit, Health Connect or watch' : 'No vitals synced yet')}
          </Text>
        </View>
        {editable && (
          <TouchableOpacity
            style={[styles.syncBtn, { backgroundColor: accent + '1A', borderColor: accent }]}
            onPress={openModal}
          >
            <Icon name="watch" size={14} color={accent} />
            <Text style={[styles.syncBtnText, { color: accent }]}>Sync</Text>
          </TouchableOpacity>
        )}
      </View>

      <ParticleBurst trigger={burstTrigger} radius={58} style={{ top: '42%' }} />
      <View style={styles.grid}>
        <View style={[styles.tile, { backgroundColor: bg, borderColor: border }]}>
          <Icon name="shoe-print" size={18} color={accent} />
          {latest?.steps != null ? (
            <CountUpNumber value={latest.steps} style={[styles.val, { color: heading }]} />
          ) : (
            <Text style={[styles.val, { color: heading }]}>—</Text>
          )}
          <Text style={[styles.lbl, { color: muted }]}>STEPS</Text>
        </View>
        <View style={[styles.tile, { backgroundColor: bg, borderColor: border }]}>
          <Icon name="heart-pulse" size={18} color="#FF5252" />
          {latest?.heart_rate_bpm != null ? (
            <CountUpNumber value={latest.heart_rate_bpm} style={[styles.val, { color: heading }]} />
          ) : (
            <Text style={[styles.val, { color: heading }]}>—</Text>
          )}
          <Text style={[styles.lbl, { color: muted }]}>BPM</Text>
        </View>
        <View style={[styles.tile, { backgroundColor: bg, borderColor: border }]}>
          <Icon name="sleep" size={18} color="#9C88FF" />
          <Text style={[styles.val, { color: heading }]}>{latest?.sleep_hours ? `${latest.sleep_hours}h` : '—'}</Text>
          <Text style={[styles.lbl, { color: muted }]}>SLEEP</Text>
        </View>
        <View style={[styles.tile, { backgroundColor: bg, borderColor: border }]}>
          <Icon name="fire" size={18} color="#FF9800" />
          {latest?.calories_burned != null ? (
            <CountUpNumber value={latest.calories_burned} style={[styles.val, { color: heading }]} />
          ) : (
            <Text style={[styles.val, { color: heading }]}>—</Text>
          )}
          <Text style={[styles.lbl, { color: muted }]}>BURN</Text>
        </View>
      </View>

      {editable && (
        <Modal visible={modalOpen} transparent animationType="slide" onRequestClose={() => setModalOpen(false)}>
          <KeyboardAvoidingView
            style={styles.modalBg}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          >
            <View
              style={[
                styles.modalCard,
                {
                  backgroundColor: surface,
                  borderColor: border,
                  paddingBottom: Math.max(insets.bottom, 16) + 12,
                },
              ]}
            >
              <View style={styles.dragHandleWrap}>
                <View style={[styles.dragHandle, { backgroundColor: border }]} />
              </View>

              <View style={styles.header}>
                <Text style={[styles.modalTitle, { color: heading }]}>Sync Health Vitals</Text>
                <TouchableOpacity onPress={() => setModalOpen(false)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                  <Icon name="close" size={22} color={heading} />
                </TouchableOpacity>
              </View>

              <ScrollView
                style={styles.modalScroll}
                contentContainerStyle={styles.modalScrollContent}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={true}
              >
                {isHealthConnectSupported() && (
                  <View style={[styles.autoSyncBox, { backgroundColor: bg, borderColor: accent + '55' }]}>
                    <View style={styles.autoSyncTextWrap}>
                      <Text style={[styles.autoSyncTitle, { color: heading }]}>Auto-Sync via Health Connect</Text>
                      <Text style={[styles.autoSyncSub, { color: muted }]}>
                        Pulls live steps, heart rate, sleep, active calories & SpO2 from Google Fit, Samsung Health, Wear OS, Fitbit, and other connected watches.
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={[styles.autoSyncBtn, { backgroundColor: accent, opacity: syncingDevice ? 0.7 : 1 }]}
                      onPress={handleAutoSync}
                      disabled={syncingDevice || saving}
                    >
                      {syncingDevice ? (
                        <ActivityIndicator color={onPrimary} size="small" />
                      ) : (
                        <>
                          <Icon name="sync" size={16} color={onPrimary} />
                          <Text style={{ color: onPrimary, fontWeight: '700', fontSize: 13.5 }}>
                            Connect & Sync Now
                          </Text>
                        </>
                      )}
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.settingsLink}
                      onPress={openHealthConnectAppSettings}
                    >
                      <Icon name="cog-outline" size={13} color={muted} />
                      <Text style={[styles.settingsLinkText, { color: muted }]}>
                        Manage Health Connect Permissions
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}

                <Text style={[styles.sectionLabel, { color: muted }]}>
                  OR ENTER / ADJUST READINGS MANUALLY
                </Text>

                <View style={styles.sourceWrap}>
                  {SOURCES.map((s) => {
                    const active = source === s;
                    return (
                      <TouchableOpacity
                        key={s}
                        style={[
                          styles.sourceChip,
                          { backgroundColor: bg, borderColor: active ? accent : border },
                          active && { backgroundColor: accent + '1A' },
                        ]}
                        onPress={() => setSource(s)}
                      >
                        <Text style={{ fontSize: 11.5, fontWeight: '600', color: active ? accent : heading }}>{s}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <View style={styles.inputRow}>
                  <View style={styles.inputCol}>
                    <Text style={[styles.inputLabel, { color: muted }]}>Steps</Text>
                    <TextInput
                      style={[styles.input, { backgroundColor: bg, borderColor: border, color: heading }]}
                      placeholder="e.g. 8500"
                      placeholderTextColor={muted}
                      keyboardType="numeric"
                      value={steps}
                      onChangeText={setSteps}
                    />
                  </View>
                  <View style={styles.inputCol}>
                    <Text style={[styles.inputLabel, { color: muted }]}>Heart Rate (bpm)</Text>
                    <TextInput
                      style={[styles.input, { backgroundColor: bg, borderColor: border, color: heading }]}
                      placeholder="e.g. 72"
                      placeholderTextColor={muted}
                      keyboardType="numeric"
                      value={heartRate}
                      onChangeText={setHeartRate}
                    />
                  </View>
                </View>

                <View style={styles.inputRow}>
                  <View style={styles.inputCol}>
                    <Text style={[styles.inputLabel, { color: muted }]}>Sleep (hours)</Text>
                    <TextInput
                      style={[styles.input, { backgroundColor: bg, borderColor: border, color: heading }]}
                      placeholder="e.g. 7.5"
                      placeholderTextColor={muted}
                      keyboardType="decimal-pad"
                      value={sleepHours}
                      onChangeText={setSleepHours}
                    />
                  </View>
                  <View style={styles.inputCol}>
                    <Text style={[styles.inputLabel, { color: muted }]}>Active Burn (kcal)</Text>
                    <TextInput
                      style={[styles.input, { backgroundColor: bg, borderColor: border, color: heading }]}
                      placeholder="e.g. 420"
                      placeholderTextColor={muted}
                      keyboardType="numeric"
                      value={caloriesBurned}
                      onChangeText={setCaloriesBurned}
                    />
                  </View>
                </View>

                <View style={{ marginBottom: 14 }}>
                  <Text style={[styles.inputLabel, { color: muted }]}>SpO2 % (optional)</Text>
                  <TextInput
                    style={[styles.input, { backgroundColor: bg, borderColor: border, color: heading }]}
                    placeholder="e.g. 98"
                    placeholderTextColor={muted}
                    keyboardType="decimal-pad"
                    value={spo2}
                    onChangeText={setSpo2}
                  />
                </View>

                <TouchableOpacity
                  style={[styles.saveBtn, { backgroundColor: accent, opacity: saving ? 0.65 : 1 }]}
                  onPress={handleSave}
                  disabled={saving || syncingDevice}
                >
                  {saving ? (
                    <ActivityIndicator color={onPrimary} />
                  ) : (
                    <Text style={{ color: onPrimary, fontWeight: '700', fontSize: 15 }}>Save & Sync Vitals</Text>
                  )}
                </TouchableOpacity>
              </ScrollView>
            </View>
          </KeyboardAvoidingView>
        </Modal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: 20, marginBottom: 16, padding: 16, borderRadius: 20, borderWidth: 1 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 12 },
  title: { fontSize: 15.5, fontWeight: '700' },
  sub: { fontSize: 11.5, marginTop: 2 },
  syncBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, borderWidth: 1 },
  syncBtnText: { fontSize: 11.5, fontWeight: '700' },
  grid: { flexDirection: 'row', gap: 8 },
  tile: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, gap: 4 },
  val: { fontSize: 14.5, fontWeight: '700' },
  lbl: { fontSize: 9, fontWeight: '700', letterSpacing: 0.6 },
  modalBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', justifyContent: 'flex-end' },
  modalCard: { maxHeight: '88%', borderTopLeftRadius: 22, borderTopRightRadius: 22, borderWidth: 1, paddingHorizontal: 20, paddingTop: 10 },
  dragHandleWrap: { alignItems: 'center', marginBottom: 10 },
  dragHandle: { width: 40, height: 4, borderRadius: 2 },
  modalTitle: { fontSize: 18, fontWeight: '700' },
  modalScroll: { flexGrow: 0 },
  modalScrollContent: { paddingBottom: 12 },
  autoSyncBox: { borderRadius: 14, borderWidth: 1, padding: 14, marginBottom: 16 },
  autoSyncTextWrap: { marginBottom: 12 },
  autoSyncTitle: { fontSize: 14, fontWeight: '700', marginBottom: 4 },
  autoSyncSub: { fontSize: 11.5, lineHeight: 16 },
  autoSyncBtn: { height: 42, borderRadius: 10, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6 },
  settingsLink: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, marginTop: 10 },
  settingsLinkText: { fontSize: 11.5, fontWeight: '500' },
  sectionLabel: { fontSize: 10.5, fontWeight: '700', letterSpacing: 0.7, marginBottom: 8 },
  sourceWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 },
  sourceChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12, borderWidth: 1 },
  inputRow: { flexDirection: 'row', gap: 10, marginBottom: 10 },
  inputCol: { flex: 1 },
  inputLabel: { fontSize: 11, fontWeight: '600', marginBottom: 4 },
  input: { height: 44, borderRadius: 10, borderWidth: 1, paddingHorizontal: 12, fontSize: 13 },
  saveBtn: { height: 48, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
});
