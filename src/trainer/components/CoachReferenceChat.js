// src/trainer/components/CoachReferenceChat.js
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { colors } from '../theme/colors';
import client from '../../api/client';

const BODY_TYPES = ['Ectomorph', 'Mesomorph', 'Endomorph'];
const GOALS = ['Fat Loss', 'Muscle Gain', 'Recomp', 'Strength'];
const DIET_PREFS = ['Veg', 'Non-Veg', 'Eggetarian', 'Vegan'];

export default function CoachReferenceChat({ mode = 'workout', selectedClient }) {
  const isDiet = mode === 'diet';
  const [expanded, setExpanded] = useState(false);

  const [bmi, setBmi] = useState('');
  const [heightCm, setHeightCm] = useState('');
  const [weightKg, setWeightKg] = useState('');
  const [bodyType, setBodyType] = useState('');
  const [goal, setGoal] = useState('Muscle Gain');
  const [dietPreference, setDietPreference] = useState('Non-Veg');
  const [notes, setNotes] = useState('');

  const [input, setInput] = useState('');
  const [messages, setMessages] = useState([]);
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    setMessages([]);
    setErrorMsg('');
    if (selectedClient) {
      setBmi(selectedClient.bmi ? String(selectedClient.bmi) : '');
      setHeightCm(selectedClient.height_cm ? String(selectedClient.height_cm) : '');
      setWeightKg(selectedClient.weight_kg ? String(selectedClient.weight_kg) : '');
    }
  }, [selectedClient?.id, mode]);

  const handleSend = async (overridePrompt) => {
    const text = (typeof overridePrompt === 'string' ? overridePrompt : input).trim();
    const defaultPrompt = isDiet
      ? `Suggest a practical daily reference diet plan for ${selectedClient?.name || 'this client'} with macros and meal portions.`
      : `Suggest a structured weekly reference workout plan for ${selectedClient?.name || 'this client'} with exercises, sets, and reps.`;

    const finalText = text || defaultPrompt;
    const nextHistory = [...messages, { role: 'user', content: finalText }];
    setMessages(nextHistory);
    setInput('');
    setErrorMsg('');
    setSending(true);

    try {
      const res = await client.post('/trainer/ai/coach-assistant', {
        mode,
        clientName: selectedClient?.name || 'Client',
        clientMetrics: {
          bmi: bmi.trim() || undefined,
          heightCm: heightCm.trim() || undefined,
          weightKg: weightKg.trim() || undefined,
          bodyType: bodyType || undefined,
          goal: goal || undefined,
          dietPreference: isDiet ? (dietPreference || undefined) : undefined,
          notes: notes.trim() || undefined,
        },
        messages: nextHistory,
      });

      const reply = res?.data?.reply;
      if (!reply) throw new Error('Empty response received from assistant.');
      setMessages([...nextHistory, { role: 'assistant', content: reply }]);
    } catch (err) {
      const msg = err?.response?.data?.message || err?.message || 'Unable to generate reference plan.';
      setErrorMsg(msg);
      // Roll back the user message if server failed so user can retry cleanly
      setMessages(messages);
      setInput(text);
    } finally {
      setSending(false);
    }
  };

  return (
    <View style={styles.container}>
      <TouchableOpacity
        style={styles.headerRow}
        onPress={() => setExpanded((prev) => !prev)}
        activeOpacity={0.8}
      >
        <View style={styles.headerLeft}>
          <View style={styles.iconBadge}>
            <Ionicons
              name={isDiet ? 'restaurant-outline' : 'barbell-outline'}
              size={16}
              color={colors.accent}
            />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.title} numberOfLines={1}>
              {isDiet ? 'Diet Reference Assistant' : 'Workout Reference Assistant'}
            </Text>
            <Text style={styles.subtitle} numberOfLines={1}>
              Enter BMI, body type & goal for draft suggestions
            </Text>
          </View>
        </View>
        <Ionicons
          name={expanded ? 'chevron-up' : 'chevron-down'}
          size={20}
          color={colors.textSecondary}
        />
      </TouchableOpacity>

      {expanded && (
        <View style={styles.body}>
          {/* Quick Client Metrics */}
          <View style={styles.metricsRow}>
            <TextInput
              style={styles.metricInput}
              placeholder="BMI"
              placeholderTextColor={colors.textMuted}
              keyboardType="decimal-pad"
              value={bmi}
              onChangeText={setBmi}
            />
            <TextInput
              style={styles.metricInput}
              placeholder="Height cm"
              placeholderTextColor={colors.textMuted}
              keyboardType="numeric"
              value={heightCm}
              onChangeText={setHeightCm}
            />
            <TextInput
              style={styles.metricInput}
              placeholder="Weight kg"
              placeholderTextColor={colors.textMuted}
              keyboardType="decimal-pad"
              value={weightKg}
              onChangeText={setWeightKg}
            />
          </View>

          {/* Body Type */}
          <Text style={styles.chipLabel}>BODY TYPE</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            {BODY_TYPES.map((bt) => {
              const active = bodyType === bt;
              return (
                <TouchableOpacity
                  key={bt}
                  style={[styles.chip, active && styles.chipActive]}
                  onPress={() => setBodyType(active ? '' : bt)}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{bt}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* Goal */}
          <Text style={styles.chipLabel}>GOAL</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            {GOALS.map((g) => {
              const active = goal === g;
              return (
                <TouchableOpacity
                  key={g}
                  style={[styles.chip, active && styles.chipActive]}
                  onPress={() => setGoal(g)}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{g}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* Diet Preference (Diet tab only) */}
          {isDiet && (
            <>
              <Text style={styles.chipLabel}>DIET PREFERENCE</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                {DIET_PREFS.map((dp) => {
                  const active = dietPreference === dp;
                  return (
                    <TouchableOpacity
                      key={dp}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => setDietPreference(dp)}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>{dp}</Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </>
          )}

          {/* Extra notes */}
          <TextInput
            style={styles.notesInput}
            placeholder={
              isDiet
                ? 'Allergies, budget, meal timing (optional)'
                : 'Injuries, days/week, equipment (optional)'
            }
            placeholderTextColor={colors.textMuted}
            value={notes}
            onChangeText={setNotes}
          />

          {/* Messages */}
          {messages.length > 0 && (
            <View style={styles.threadBox}>
              <View style={styles.threadHeader}>
                <Text style={styles.threadLabel}>REFERENCE SUGGESTIONS</Text>
                <TouchableOpacity onPress={() => { setMessages([]); setErrorMsg(''); }}>
                  <Text style={styles.clearText}>Clear</Text>
                </TouchableOpacity>
              </View>
              {messages.map((m, idx) => (
                <View
                  key={idx}
                  style={[
                    styles.bubble,
                    m.role === 'user' ? styles.bubbleUser : styles.bubbleAssistant,
                  ]}
                >
                  <Text
                    selectable
                    style={[
                      styles.bubbleText,
                      m.role === 'user' ? styles.bubbleTextUser : styles.bubbleTextAssistant,
                    ]}
                  >
                    {m.content}
                  </Text>
                </View>
              ))}
            </View>
          )}

          {errorMsg ? (
            <Text style={styles.errorText}>{errorMsg}</Text>
          ) : null}

          {/* Input + Send */}
          <View style={styles.promptRow}>
            <TextInput
              style={styles.promptInput}
              placeholder={
                isDiet
                  ? 'Ask for meal plan or macro split...'
                  : 'Ask for exercises, split or alternatives...'
              }
              placeholderTextColor={colors.textMuted}
              value={input}
              onChangeText={setInput}
              multiline={false}
            />
            <TouchableOpacity
              style={[styles.sendBtn, sending && { opacity: 0.6 }]}
              onPress={() => handleSend()}
              disabled={sending}
            >
              {sending ? (
                <ActivityIndicator size="small" color={colors.onPrimary} />
              ) : (
                <Ionicons name="arrow-up" size={18} color={colors.onPrimary} />
              )}
            </TouchableOpacity>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    borderLeftWidth: 3,
    borderLeftColor: colors.accent,
    marginBottom: 16,
    overflow: 'hidden',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    gap: 10,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  iconBadge: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: colors.accent + '1A',
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
  },
  title: {
    fontSize: 14.5,
    fontWeight: '700',
    color: colors.heading,
  },
  subtitle: {
    fontSize: 11.5,
    color: colors.textSecondary,
    marginTop: 1,
  },
  body: {
    paddingHorizontal: 14,
    paddingBottom: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    paddingTop: 12,
  },
  metricsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  metricInput: {
    flex: 1,
    height: 40,
    backgroundColor: colors.background,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 10,
    color: colors.heading,
    fontSize: 12.5,
  },
  chipLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.textSecondary,
    letterSpacing: 0.6,
    marginBottom: 6,
    marginTop: 2,
  },
  chipRow: {
    gap: 8,
    paddingBottom: 10,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  chipActive: {
    borderColor: colors.accent,
    backgroundColor: colors.accent + '1A',
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  chipTextActive: {
    color: colors.accent,
  },
  notesInput: {
    height: 40,
    backgroundColor: colors.background,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 10,
    color: colors.heading,
    fontSize: 12.5,
    marginBottom: 10,
  },
  threadBox: {
    backgroundColor: colors.background,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 10,
    marginBottom: 10,
    gap: 8,
  },
  threadHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  threadLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.textSecondary,
    letterSpacing: 0.6,
  },
  clearText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: colors.accent,
  },
  bubble: {
    padding: 10,
    borderRadius: 10,
  },
  bubbleUser: {
    backgroundColor: colors.accent + '22',
    alignSelf: 'flex-end',
    maxWidth: '90%',
  },
  bubbleAssistant: {
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  bubbleText: {
    fontSize: 12.5,
    lineHeight: 18,
  },
  bubbleTextUser: {
    color: colors.heading,
    fontWeight: '500',
  },
  bubbleTextAssistant: {
    color: colors.textPrimary || colors.heading,
  },
  errorText: {
    fontSize: 12,
    color: '#FF6B6B',
    marginBottom: 8,
  },
  promptRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  promptInput: {
    flex: 1,
    height: 42,
    backgroundColor: colors.background,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    color: colors.heading,
    fontSize: 13,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 10,
    backgroundColor: colors.accent,
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
  },
});
