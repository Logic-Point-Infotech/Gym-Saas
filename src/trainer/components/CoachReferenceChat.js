// src/trainer/components/CoachReferenceChat.js
// Floating PiP Reference Coach Assistant for Workout & Diet tabs
import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  ScrollView,
  Modal,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { colors } from '../theme/colors';
import client from '../../api/client';

const BODY_TYPES = ['Ectomorph', 'Mesomorph', 'Endomorph'];
const GOALS = ['Fat Loss', 'Muscle Gain', 'Recomp', 'Strength'];
const DIET_PREFS = ['Veg', 'Non-Veg', 'Eggetarian', 'Vegan'];

const QUICK_PROMPTS = {
  workout: [
    '4-day hypertrophy split',
    'Beginner full-body plan',
    'Fat-loss strength + cardio',
  ],
  diet: [
    'High-protein veg meal plan',
    'Lean bulk Indian meals',
    '2000 kcal fat-loss day',
  ],
};

export default function CoachReferenceChat({ mode = 'workout', selectedClient, onApplyPlan }) {
  const insets = useSafeAreaInsets();
  const scrollRef = useRef(null);
  const isDiet = mode === 'diet';

  const [open, setOpen] = useState(false);
  const [showMetrics, setShowMetrics] = useState(false);

  const [bmi, setBmi] = useState('');
  const [heightCm, setHeightCm] = useState('');
  const [weightKg, setWeightKg] = useState('');
  const [bodyType, setBodyType] = useState('');
  const [goal, setGoal] = useState('Muscle Gain');
  const [dietPreference, setDietPreference] = useState('Non-Veg');
  const [notes, setNotes] = useState('');

  const [input, setInput] = useState('');
  const [messages, setMessages] = useState([]);
  const [selectedItems, setSelectedItems] = useState({});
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

  useEffect(() => {
    if (open && messages.length > 0) {
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
    }
  }, [messages.length, open]);

  const handleSend = async (overridePrompt) => {
    const text = (typeof overridePrompt === 'string' ? overridePrompt : input).trim();
    if (!text) return;

    const nextHistory = [...messages, { role: 'user', content: text }];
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
      }, { timeout: 60000 });

      const reply = res?.data?.reply;
      const plan = res?.data?.structured_plan || null;
      if (!reply && !plan) throw new Error('Empty response received from assistant.');

      const msgIdx = nextHistory.length;
      if (plan) {
        const initSel = {};
        if (plan.type === 'workout') {
          (plan.days || []).forEach((d, dIdx) => {
            (d.exercises || []).forEach((_, eIdx) => {
              initSel[`${msgIdx}_${dIdx}_${eIdx}`] = true;
            });
          });
        } else if (plan.type === 'diet') {
          (plan.meals || []).forEach((_, mIdx) => {
            initSel[`${msgIdx}_${mIdx}`] = true;
          });
        }
        setSelectedItems((prev) => ({ ...prev, ...initSel }));
      }

      setMessages([
        ...nextHistory,
        { role: 'assistant', content: reply || '', structuredPlan: plan },
      ]);
    } catch (err) {
      const msg = err?.response?.data?.message || err?.message || 'Unable to generate reference plan.';
      setErrorMsg(msg);
      setMessages(messages);
      setInput(text);
    } finally {
      setSending(false);
    }
  };

  const metricsSummary = [
    bmi ? `BMI ${bmi}` : null,
    bodyType || null,
    goal || null,
    isDiet && dietPreference ? dietPreference : null,
  ].filter(Boolean).join(' · ');

  return (
    <>
      {/* Floating PiP Trigger Button */}
      <TouchableOpacity
        style={[styles.fab, { bottom: Math.max(insets.bottom, 12) + 8 }]}
        onPress={() => setOpen(true)}
        activeOpacity={0.88}
      >
        <Ionicons
          name={isDiet ? 'restaurant' : 'chatbubble-ellipses'}
          size={20}
          color={colors.onPrimary}
        />
        <Text style={styles.fabText}>{isDiet ? 'Diet AI' : 'Coach AI'}</Text>
      </TouchableOpacity>

      {/* Floating PiP Chat Drawer */}
      <Modal
        visible={open}
        transparent
        animationType="slide"
        onRequestClose={() => setOpen(false)}
      >
        <View style={styles.backdrop}>
          <TouchableOpacity
            style={styles.backdropTouch}
            activeOpacity={1}
            onPress={() => setOpen(false)}
          />
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={[styles.pipSheet, { paddingBottom: Math.max(insets.bottom, 14) }]}
          >
            {/* Drag Handle */}
            <View style={styles.handle} />

            {/* Header */}
            <View style={styles.header}>
              <View style={styles.headerLeft}>
                <View style={styles.iconCircle}>
                  <Ionicons
                    name={isDiet ? 'restaurant-outline' : 'barbell-outline'}
                    size={17}
                    color={colors.accent}
                  />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.title} numberOfLines={1}>
                    {isDiet ? 'Diet Assistant' : 'Workout Assistant'}
                  </Text>
                  <Text style={styles.subtitle} numberOfLines={1}>
                    {selectedClient?.name || 'Client'} · Reference Chat
                  </Text>
                </View>
              </View>

              <View style={styles.headerActions}>
                {messages.length > 0 && (
                  <TouchableOpacity
                    style={styles.smallIconBtn}
                    onPress={() => { setMessages([]); setErrorMsg(''); }}
                  >
                    <Ionicons name="trash-outline" size={16} color={colors.textSecondary} />
                  </TouchableOpacity>
                )}
                <TouchableOpacity style={styles.smallIconBtn} onPress={() => setOpen(false)}>
                  <Ionicons name="close" size={20} color={colors.heading} />
                </TouchableOpacity>
              </View>
            </View>

            {/* Collapsible Client Details Pill */}
            <TouchableOpacity
              style={styles.detailsToggle}
              onPress={() => setShowMetrics((prev) => !prev)}
              activeOpacity={0.8}
            >
              <Ionicons name="options-outline" size={14} color={colors.accent} />
              <Text style={styles.detailsToggleText} numberOfLines={1}>
                {metricsSummary || 'Add BMI, body type & goal'}
              </Text>
              <Ionicons
                name={showMetrics ? 'chevron-up' : 'chevron-down'}
                size={15}
                color={colors.textSecondary}
              />
            </TouchableOpacity>

            {showMetrics && (
              <View style={styles.metricsPanel}>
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

                {isDiet && (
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
                )}

                <TextInput
                  style={styles.notesInput}
                  placeholder={isDiet ? 'Allergies / budget / meal timing (optional)' : 'Injuries / equipment / days per week (optional)'}
                  placeholderTextColor={colors.textMuted}
                  value={notes}
                  onChangeText={setNotes}
                />
              </View>
            )}

            {/* Chat Messages Area */}
            <ScrollView
              ref={scrollRef}
              style={styles.chatScroll}
              contentContainerStyle={styles.chatContent}
              keyboardShouldPersistTaps="handled"
            >
              {messages.length === 0 ? (
                <View style={styles.emptyState}>
                  <Text style={styles.emptyTitle}>
                    Ask for {isDiet ? 'diet ideas & macros' : 'exercise routines & swaps'}
                  </Text>
                  <Text style={styles.emptySub}>
                    Tap a quick starter below or type your client details.
                  </Text>
                  <View style={styles.starterWrap}>
                    {(QUICK_PROMPTS[mode] || QUICK_PROMPTS.workout).map((q) => (
                      <TouchableOpacity
                        key={q}
                        style={styles.starterChip}
                        onPress={() => handleSend(q)}
                      >
                        <Text style={styles.starterText}>{q}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              ) : (
                messages.map((m, idx) => (
                  <View
                    key={idx}
                    style={[
                      styles.bubble,
                      m.role === 'user' ? styles.bubbleUser : styles.bubbleAssistant,
                      m.structuredPlan && { maxWidth: '100%', width: '100%' },
                    ]}
                  >
                    {m.content ? (
                      <Text
                        selectable
                        style={[
                          styles.bubbleText,
                          m.role === 'user' ? styles.bubbleTextUser : styles.bubbleTextAssistant,
                        ]}
                      >
                        {m.content}
                      </Text>
                    ) : null}

                    {m.structuredPlan?.type === 'workout' && (
                      <View style={{ marginTop: 8, gap: 8 }}>
                        <Text style={{ fontSize: 13.5, fontWeight: '700', color: colors.accent }}>
                          {m.structuredPlan.title}
                        </Text>
                        {(m.structuredPlan.days || []).map((d, dIdx) => (
                          <View key={dIdx} style={{ backgroundColor: colors.surface, borderRadius: 10, padding: 8, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border }}>
                            <Text style={{ fontSize: 12, fontWeight: '700', color: colors.heading, marginBottom: 4 }}>
                              {d.day_name}{d.focus ? ` — ${d.focus}` : ''}
                            </Text>
                            {(d.exercises || []).map((ex, eIdx) => {
                              const k = `${idx}_${dIdx}_${eIdx}`;
                              const checked = selectedItems[k] !== false;
                              return (
                                <TouchableOpacity
                                  key={eIdx}
                                  style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 }}
                                  onPress={() => setSelectedItems((prev) => ({ ...prev, [k]: !checked }))}
                                >
                                  <Ionicons
                                    name={checked ? 'checkbox' : 'square-outline'}
                                    size={18}
                                    color={checked ? colors.accent : colors.textMuted}
                                  />
                                  <Text style={{ flex: 1, fontSize: 12, color: colors.heading }}>
                                    {ex.name} ({ex.sets} × {ex.reps})
                                  </Text>
                                </TouchableOpacity>
                              );
                            })}
                          </View>
                        ))}
                        {onApplyPlan && (
                          <TouchableOpacity
                            style={{ backgroundColor: colors.accent, borderRadius: 10, paddingVertical: 10, alignItems: 'center', marginTop: 2 }}
                            onPress={() => {
                              const filteredDays = (m.structuredPlan.days || []).map((d, dIdx) => ({
                                ...d,
                                exercises: (d.exercises || []).filter((_, eIdx) => selectedItems[`${idx}_${dIdx}_${eIdx}`] !== false),
                              })).filter((d) => d.exercises.length > 0);
                              onApplyPlan({ ...m.structuredPlan, days: filteredDays });
                              setOpen(false);
                            }}
                          >
                            <Text style={{ color: colors.onPrimary, fontWeight: '700', fontSize: 13 }}>
                              Load Selected to Builder
                            </Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    )}

                    {m.structuredPlan?.type === 'diet' && (
                      <View style={{ marginTop: 8, gap: 8 }}>
                        <Text style={{ fontSize: 13.5, fontWeight: '700', color: colors.accent }}>
                          {m.structuredPlan.title}
                        </Text>
                        <Text style={{ fontSize: 11.5, color: colors.textSecondary }}>
                          {m.structuredPlan.daily_calories} kcal · P: {m.structuredPlan.daily_protein}g · C: {m.structuredPlan.daily_carbs}g · F: {m.structuredPlan.daily_fat}g
                        </Text>
                        {(m.structuredPlan.meals || []).map((meal, mIdx) => {
                          const k = `${idx}_${mIdx}`;
                          const checked = selectedItems[k] !== false;
                          return (
                            <TouchableOpacity
                              key={mIdx}
                              style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8, backgroundColor: colors.surface, borderRadius: 10, padding: 8, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border }}
                              onPress={() => setSelectedItems((prev) => ({ ...prev, [k]: !checked }))}
                            >
                              <Ionicons
                                name={checked ? 'checkbox' : 'square-outline'}
                                size={18}
                                color={checked ? colors.accent : colors.textMuted}
                                style={{ marginTop: 1 }}
                              />
                              <View style={{ flex: 1 }}>
                                <Text style={{ fontSize: 12, fontWeight: '700', color: colors.heading }}>
                                  {meal.meal_type}{meal.time_slot ? ` (${meal.time_slot})` : ''} · {meal.target_calories} kcal
                                </Text>
                                <Text style={{ fontSize: 11.5, color: colors.textSecondary, marginTop: 2 }}>
                                  {(meal.items || []).join(', ')}
                                </Text>
                              </View>
                            </TouchableOpacity>
                          );
                        })}
                        {onApplyPlan && (
                          <TouchableOpacity
                            style={{ backgroundColor: colors.accent, borderRadius: 10, paddingVertical: 10, alignItems: 'center', marginTop: 2 }}
                            onPress={() => {
                              const filteredMeals = (m.structuredPlan.meals || []).filter((_, mIdx) => selectedItems[`${idx}_${mIdx}`] !== false);
                              onApplyPlan({ ...m.structuredPlan, meals: filteredMeals });
                              setOpen(false);
                            }}
                          >
                            <Text style={{ color: colors.onPrimary, fontWeight: '700', fontSize: 13 }}>
                              Load Selected to Builder
                            </Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    )}
                  </View>
                ))
              )}

              {sending && (
                <View style={[styles.bubble, styles.bubbleAssistant, { flexDirection: 'row', alignItems: 'center', gap: 8 }]}>
                  <ActivityIndicator size="small" color={colors.accent} />
                  <Text style={styles.thinkingText}>Drafting reference...</Text>
                </View>
              )}
            </ScrollView>

            {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

            {/* Input Bar */}
            <View style={styles.inputRow}>
              <TextInput
                style={styles.input}
                placeholder={isDiet ? 'Ask about meals, macros, swaps...' : 'Ask about exercises, sets, splits...'}
                placeholderTextColor={colors.textMuted}
                value={input}
                onChangeText={setInput}
                returnKeyType="send"
                onSubmitEditing={() => handleSend()}
              />
              <TouchableOpacity
                style={[styles.sendBtn, (sending || !input.trim()) && { opacity: 0.55 }]}
                onPress={() => handleSend()}
                disabled={sending || !input.trim()}
              >
                {sending ? (
                  <ActivityIndicator size="small" color={colors.onPrimary} />
                ) : (
                  <Ionicons name="arrow-up" size={18} color={colors.onPrimary} />
                )}
              </TouchableOpacity>
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: 16,
    zIndex: 50,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.accent,
    paddingHorizontal: 15,
    paddingVertical: 11,
    borderRadius: 24,
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.35,
    shadowRadius: 6,
  },
  fabText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.onPrimary,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.62)',
    justifyContent: 'flex-end',
  },
  backdropTouch: {
    flex: 1,
  },
  pipSheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    borderBottomWidth: 0,
    maxHeight: '78%',
    minHeight: '52%',
    paddingHorizontal: 14,
    paddingTop: 8,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.borderLight || colors.border,
    alignSelf: 'center',
    marginBottom: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    gap: 10,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  iconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.accent + '1A',
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: {
    fontSize: 15.5,
    fontWeight: '700',
    color: colors.heading,
  },
  subtitle: {
    fontSize: 11.5,
    color: colors.textSecondary,
    marginTop: 1,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  smallIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.background,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  detailsToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.background,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 8,
  },
  detailsToggleText: {
    flex: 1,
    fontSize: 12,
    color: colors.heading,
    fontWeight: '500',
  },
  metricsPanel: {
    backgroundColor: colors.background,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: 10,
    marginBottom: 8,
    gap: 8,
  },
  metricsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  metricInput: {
    flex: 1,
    height: 36,
    backgroundColor: colors.surface,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    paddingHorizontal: 10,
    color: colors.heading,
    fontSize: 12.5,
  },
  chipRow: {
    gap: 6,
  },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipActive: {
    borderColor: colors.accent,
    backgroundColor: colors.accent + '22',
  },
  chipText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: colors.heading,
  },
  chipTextActive: {
    color: colors.accent,
  },
  notesInput: {
    height: 36,
    backgroundColor: colors.surface,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    paddingHorizontal: 10,
    color: colors.heading,
    fontSize: 12,
  },
  chatScroll: {
    flex: 1,
  },
  chatContent: {
    paddingVertical: 8,
    gap: 8,
  },
  emptyState: {
    paddingVertical: 20,
    alignItems: 'center',
  },
  emptyTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    color: colors.heading,
    textAlign: 'center',
  },
  emptySub: {
    fontSize: 12,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 14,
  },
  starterWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
  },
  starterChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
  },
  starterText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.heading,
  },
  bubble: {
    padding: 11,
    borderRadius: 12,
    maxWidth: '90%',
  },
  bubbleUser: {
    backgroundColor: colors.accent,
    alignSelf: 'flex-end',
  },
  bubbleAssistant: {
    backgroundColor: colors.background,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    alignSelf: 'flex-start',
  },
  bubbleText: {
    fontSize: 13,
    lineHeight: 19,
  },
  bubbleTextUser: {
    color: colors.onPrimary,
    fontWeight: '600',
  },
  bubbleTextAssistant: {
    color: colors.heading,
  },
  thinkingText: {
    fontSize: 12.5,
    color: colors.textSecondary,
  },
  errorText: {
    fontSize: 12,
    color: '#FF6B6B',
    marginBottom: 6,
    paddingHorizontal: 2,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  input: {
    flex: 1,
    height: 44,
    backgroundColor: colors.background,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    color: colors.heading,
    fontSize: 13.5,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.accent,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
