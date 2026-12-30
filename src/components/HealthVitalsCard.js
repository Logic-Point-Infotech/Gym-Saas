// src/components/HealthVitalsCard.js
// Shared Health Vitals & Smartwatch/Health Connect card for both Client Home (editable/syncable) & Trainer Client Workspace (read-only)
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
} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import client from '../api/client';

const SOURCES = ['Health Connect', 'Google Fit', 'Apple Health', 'Smartwatch', 'Manual'];

export default function HealthVitalsCard({ vitals, editable = false, onUpdated, theme }) {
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

  const openModal = () => {
    setSteps(latest?.steps ? String(latest.steps) : '');
    setHeartRate(latest?.heart_rate_bpm ? String(latest.heart_rate_bpm) : '');
    setSleepHours(latest?.sleep_hours ? String(latest.sleep_hours) : '');
    setCaloriesBurned(latest?.calories_burned ? String(latest.calories_burned) : '');
    setSpo2(latest?.spo2_pct ? String(latest.spo2_pct) : '');
    setSource(latest?.source || 'Health Connect');
    setModalOpen(true);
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
              : (editable ? 'Log or sync steps, heart rate & sleep' : 'No vitals synced yet')}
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

      <View style={styles.grid}>
        <View style={[styles.tile, { backgroundColor: bg, borderColor: border }]}>
          <Icon name="shoe-print" size={18} color={accent} />
          <Text style={[styles.val, { color: heading }]}>{latest?.steps != null ? Number(latest.steps).toLocaleString() : '—'}</Text>
          <Text style={[styles.lbl, { color: muted }]}>STEPS</Text>
        </View>
        <View style={[styles.tile, { backgroundColor: bg, borderColor: border }]}>
          <Icon name="heart-pulse" size={18} color="#FF5252" />
          <Text style={[styles.val, { color: heading }]}>{latest?.heart_rate_bpm ? `${latest.heart_rate_bpm}` : '—'}</Text>
          <Text style={[styles.lbl, { color: muted }]}>BPM</Text>
        </View>
        <View style={[styles.tile, { backgroundColor: bg, borderColor: border }]}>
          <Icon name="sleep" size={18} color="#9C88FF" />
          <Text style={[styles.val, { color: heading }]}>{latest?.sleep_hours ? `${latest.sleep_hours}h` : '—'}</Text>
          <Text style={[styles.lbl, { color: muted }]}>SLEEP</Text>
        </View>
        <View style={[styles.tile, { backgroundColor: bg, borderColor: border }]}>
          <Icon name="fire" size={18} color="#FF9800" />
          <Text style={[styles.val, { color: heading }]}>{latest?.calories_burned ? `${latest.calories_burned}` : '—'}</Text>
          <Text style={[styles.lbl, { color: muted }]}>BURN</Text>
        </View>
      </View>

      {editable && (
        <Modal visible={modalOpen} transparent animationType="slide" onRequestClose={() => setModalOpen(false)}>
          <View style={styles.modalBg}>
            <View style={[styles.modalCard, { backgroundColor: surface, borderColor: border }]}>
              <View style={styles.header}>
                <Text style={[styles.modalTitle, { color: heading }]}>Sync Health Vitals</Text>
                <TouchableOpacity onPress={() => setModalOpen(false)}>
                  <Icon name="close" size={22} color={heading} />
                </TouchableOpacity>
              </View>
              <Text style={[styles.modalNote, { color: muted }]}>
                Enter today's readings from Google Fit, Health Connect, or your smartwatch. They sync live to your trainer.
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
                <TextInput
                  style={[styles.input, { backgroundColor: bg, borderColor: border, color: heading }]}
                  placeholder="Steps (e.g. 8500)"
                  placeholderTextColor={muted}
                  keyboardType="numeric"
                  value={steps}
                  onChangeText={setSteps}
                />
                <TextInput
                  style={[styles.input, { backgroundColor: bg, borderColor: border, color: heading }]}
                  placeholder="Heart Rate (bpm)"
                  placeholderTextColor={muted}
                  keyboardType="numeric"
                  value={heartRate}
                  onChangeText={setHeartRate}
                />
              </View>

              <View style={styles.inputRow}>
                <TextInput
                  style={[styles.input, { backgroundColor: bg, borderColor: border, color: heading }]}
                  placeholder="Sleep (hours)"
                  placeholderTextColor={muted}
                  keyboardType="decimal-pad"
                  value={sleepHours}
                  onChangeText={setSleepHours}
                />
                <TextInput
                  style={[styles.input, { backgroundColor: bg, borderColor: border, color: heading }]}
                  placeholder="Active Burn (kcal)"
                  placeholderTextColor={muted}
                  keyboardType="numeric"
                  value={caloriesBurned}
                  onChangeText={setCaloriesBurned}
                />
              </View>

              <TextInput
                style={[styles.input, { backgroundColor: bg, borderColor: border, color: heading, marginBottom: 14 }]}
                placeholder="SpO2 % (optional, e.g. 98)"
                placeholderTextColor={muted}
                keyboardType="decimal-pad"
                value={spo2}
                onChangeText={setSpo2}
              />

              <TouchableOpacity
                style={[styles.saveBtn, { backgroundColor: accent, opacity: saving ? 0.65 : 1 }]}
                onPress={handleSave}
                disabled={saving}
              >
                {saving ? (
                  <ActivityIndicator color={onPrimary} />
                ) : (
                  <Text style={{ color: onPrimary, fontWeight: '700', fontSize: 15 }}>Save & Sync Vitals</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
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
  modalCard: { borderTopLeftRadius: 22, borderTopRightRadius: 22, borderWidth: 1, padding: 20, paddingBottom: 28 },
  modalTitle: { fontSize: 18, fontWeight: '700' },
  modalNote: { fontSize: 12, lineHeight: 17, marginBottom: 12 },
  sourceWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 },
  sourceChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12, borderWidth: 1 },
  inputRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  input: { flex: 1, height: 44, borderRadius: 10, borderWidth: 1, paddingHorizontal: 12, fontSize: 13 },
  saveBtn: { height: 48, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
});
