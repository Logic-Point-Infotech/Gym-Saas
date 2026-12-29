// src/screens/WorkoutScreen.js
import React, { useState, useEffect, useCallback } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, Alert, RefreshControl } from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { useTheme } from '../constants/ThemeContext';
import { getWorkoutPlan, logWorkout, getWorkoutHistory } from '../api/workoutApi';
import { getCurrentMembership } from '../api/membershipApi';
import { getProfile } from '../api/profileApi';
import client from '../api/client';
import ExerciseItem from '../components/ExerciseItem';
import ExerciseDetailModal from '../components/ExerciseDetailModal';
import MembershipActivationCard from '../components/MembershipActivationCard';
import { getClientAccountState, CLIENT_ACCOUNT_STATES } from '../utils/membershipState';

const SUGGESTED_DAY_WORKOUTS = [
  {
    id: 'day_mon',
    day_name: 'Monday',
    focus: 'Legs & Calves Focus',
    exercises: [
      { id: 'ex_1', name: 'Barbell Squats', sets: '4', reps: '10-12 reps', instructions: 'Keep core tight, depth below parallel.' },
      { id: 'ex_2', name: 'Romanian Deadlifts', sets: '3', reps: '12 reps', instructions: 'Hinge at hips, stretch hamstrings.' },
      { id: 'ex_3', name: 'Leg Press', sets: '3', reps: '15 reps', instructions: 'Control movement on descent.' },
      { id: 'ex_4', name: 'Standing Calf Raises', sets: '4', reps: '15-20 reps', instructions: 'Full extension at top pause 1 sec.' }
    ]
  },
  {
    id: 'day_tue',
    day_name: 'Tuesday',
    focus: 'Chest & Triceps Hypertrophy',
    exercises: [
      { id: 'ex_5', name: 'Incline Dumbbell Press', sets: '4', reps: '10-12 reps', instructions: 'Set bench to 30 degrees incline.' },
      { id: 'ex_6', name: 'Flat Bench Press', sets: '3', reps: '8-10 reps', instructions: 'Drive feet into ground, arch upper back.' },
      { id: 'ex_7', name: 'Cable Chest Flyes', sets: '3', reps: '15 reps', instructions: 'Squeeze chest at peak contraction.' },
      { id: 'ex_8', name: 'Triceps Rope Pushdowns', sets: '4', reps: '12-15 reps', instructions: 'Keep elbows tucked into sides.' }
    ]
  },
  {
    id: 'day_wed',
    day_name: 'Wednesday',
    focus: 'Back & Biceps Thickness',
    exercises: [
      { id: 'ex_9', name: 'Lat Pulldowns', sets: '4', reps: '10-12 reps', instructions: 'Pull bar to upper chest, squeeze lats.' },
      { id: 'ex_10', name: 'Seated Cable Rows', sets: '3', reps: '12 reps', instructions: 'Keep chest high, retract shoulder blades.' },
      { id: 'ex_11', name: 'Single-Arm Dumbbell Rows', sets: '3', reps: '10 reps each', instructions: 'Pull dumbbell toward hip.' },
      { id: 'ex_12', name: 'Incline Dumbbell Bicep Curls', sets: '4', reps: '12 reps', instructions: 'Keep palms facing forward.' }
    ]
  },
  {
    id: 'day_thu',
    day_name: 'Thursday',
    focus: 'Shoulders & Traps Power',
    exercises: [
      { id: 'ex_13', name: 'Overhead Dumbbell Press', sets: '4', reps: '10 reps', instructions: 'Press vertically overhead without arching lower back.' },
      { id: 'ex_14', name: 'Dumbbell Lateral Raises', sets: '4', reps: '15 reps', instructions: 'Lead with elbows, slight forward tilt.' },
      { id: 'ex_15', name: 'Face Pulls', sets: '3', reps: '15-20 reps', instructions: 'Pull rope toward forehead for rear delts.' },
      { id: 'ex_16', name: 'Barbell Shrugs', sets: '3', reps: '12-15 reps', instructions: 'Pause 1 sec at top contraction.' }
    ]
  },
  {
    id: 'day_fri',
    day_name: 'Friday',
    focus: 'Arms & Forearms Definition',
    exercises: [
      { id: 'ex_17', name: 'Barbell Bicep Curls', sets: '4', reps: '10-12 reps', instructions: 'Avoid swinging body, strict form.' },
      { id: 'ex_18', name: 'Skull Crushers', sets: '4', reps: '10-12 reps', instructions: 'Lower bar to forehead smoothly.' },
      { id: 'ex_19', name: 'Hammer Curls', sets: '3', reps: '12-15 reps', instructions: 'Focus on brachialis and forearms.' },
      { id: 'ex_20', name: 'Dips / Bench Dips', sets: '3', reps: '15 reps', instructions: 'Keep torso upright.' }
    ]
  },
  {
    id: 'day_sat',
    day_name: 'Saturday',
    focus: 'Cardio & Core Conditioning',
    exercises: [
      { id: 'ex_21', name: 'HIIT Treadmill Sprints', sets: '6 rounds', reps: '30s sprint / 30s walk', instructions: 'Maintain high effort on sprints.' },
      { id: 'ex_22', name: 'Hanging Leg Raises', sets: '4', reps: '15 reps', instructions: 'Avoid swinging legs.' },
      { id: 'ex_23', name: 'Plank Hold', sets: '3 rounds', reps: '60 sec hold', instructions: 'Engage core, straight posture.' }
    ]
  },
  {
    id: 'day_sun',
    day_name: 'Sunday',
    focus: 'Active Rest & Mobility',
    exercises: [
      { id: 'ex_24', name: 'Full-Body Mobility Flow', sets: '1 round', reps: '15 mins', instructions: 'Foam rolling, hip openers, hamstring stretches.' }
    ]
  }
];

const WorkoutScreen = ({ navigation }) => {
  const { theme } = useTheme();
  const [plan, setPlan] = useState(null);
  const [membership, setMembership] = useState(null);
  const [profile, setProfile] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [expandedDay, setExpandedDay] = useState(0);
  const [activeTab, setActiveTab] = useState('trainer'); // 'trainer' or 'suggested'
  const [doneExercises, setDoneExercises] = useState({}); // { dayLabel_exName: true }
  const [doneDays, setDoneDays] = useState({}); // { dayLabel: true }
  const [inspectedExercise, setInspectedExercise] = useState(null);

  const fetchData = async () => {
    try {
      const [planData, historyData, mem, prof, compRes] = await Promise.all([
        getWorkoutPlan().catch(() => null),
        getWorkoutHistory().catch(() => []),
        getCurrentMembership().catch(() => null),
        getProfile().catch(() => null),
        client.get('/workout/completions').catch(() => null)
      ]);

      const planObj = planData?.data || (planData?.id ? planData : null);
      setPlan(planObj);
      setHistory(historyData || []);
      setMembership(mem);
      setProfile(prof);

      const exMap = {};
      const dayMap = {};
      const items = compRes?.data?.items || [];
      items.forEach((row) => {
        if (!row.is_completed) return;
        if (row.exercise_name === '__DAY_DONE__') {
          dayMap[row.day_label] = true;
        } else {
          exMap[`${row.day_label}__${row.exercise_name}`] = true;
        }
      });
      setDoneExercises(exMap);
      setDoneDays(dayMap);

      if (planObj && Array.isArray(planObj.days) && planObj.days.length > 0) {
        setActiveTab('trainer');
      } else {
        setActiveTab('suggested');
      }
    } catch (err) {
      console.warn('[WorkoutScreen Error]', err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      fetchData();
    }, [])
  );

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchData();
  }, []);

  const accountState = getClientAccountState(profile, membership, profile);
  const isInactive = accountState === CLIENT_ACCOUNT_STATES.MEMBERSHIP_INACTIVE;

  const handleToggle = async (day, ex) => {
    const dayLabel = day.day_name || String(day.id);
    const exName = ex.name || String(ex.id);
    const key = `${dayLabel}__${exName}`;
    const nextVal = !doneExercises[key];

    setDoneExercises((prev) => ({ ...prev, [key]: nextVal }));
    try {
      await client.post('/workout/completions/toggle', {
        day_label: dayLabel,
        exercise_name: exName,
        is_completed: nextVal,
      });
    } catch (err) {
      setDoneExercises((prev) => ({ ...prev, [key]: !nextVal }));
      console.warn('[Workout Toggle Error]', err.message);
    }
  };

  const handleComplete = async (day) => {
    if (saving) return;
    const dayLabel = day.day_name || String(day.id);
    const setLogs = (day.exercises || []).map(ex => ({
      exercise_id: ex.exercise_id || ex.id,
      set_number: 1,
      reps_done: parseInt(ex.reps, 10) || 10,
      weight_kg: 0,
      is_completed: !!doneExercises[`${dayLabel}__${ex.name || ex.id}`]
    }));

    try {
      setSaving(true);
      await Promise.all([
        logWorkout({
          plan_id: plan?.id || 'suggested_split',
          day_id: day.id,
          logged_date: new Date().toISOString().split('T')[0],
          duration_minutes: 45,
          notes: `Completed ${day.day_name} - ${day.focus}`,
          set_logs: setLogs
        }),
        client.post('/workout/completions/toggle', {
          day_label: dayLabel,
          exercise_name: '__DAY_DONE__',
          is_completed: true,
        }),
      ]);
      setDoneDays((prev) => ({ ...prev, [dayLabel]: true }));
      Alert.alert('Day Marked Done', `${day.day_name} is marked done for this week (resets Monday).`);
      fetchData();
    } catch (err) {
      console.error('[Workout Complete Error]', err.message);
      Alert.alert('Save Failed', err.message || 'Unable to log your workout session. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  // If Membership Inactive, show Activation Requirement Card
  if (isInactive) {
    return (
      <ScrollView style={[styles.container, { backgroundColor: theme.background }]} contentContainerStyle={{ paddingTop: 60 }}>
        <MembershipActivationCard
          featureName="Day-Wise Workout Plans & Exercise Logging"
          onActivate={() => navigation?.navigate('Membership')}
        />
      </ScrollView>
    );
  }

  const isUnassigned = accountState === CLIENT_ACCOUNT_STATES.ACTIVE_WITH_TRAINER_UNASSIGNED;
  const hasTrainerPlan = !isUnassigned && !!(plan && plan.days && plan.days.length > 0);
  const displayDays = (activeTab === 'trainer' && hasTrainerPlan)
    ? plan.days
    : SUGGESTED_DAY_WORKOUTS;

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.background }]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} />}
    >
      <View style={styles.header}>
        <Text style={[styles.title, { color: theme.heading }]}>Training Plan</Text>
        <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
          {hasTrainerPlan ? `${plan.title || plan.name || 'Trainer Workout Routine'}` : 'Customized & Suggested Workout Routines'}
        </Text>
      </View>

      {/* Routine Type Switcher (Trainer Assigned vs Suggested Split) */}
      <View style={styles.tabSelectorRow}>
        <TouchableOpacity
          style={[
            styles.tabSelectorBtn,
            {
              backgroundColor: activeTab === 'trainer' ? theme.primary : theme.surface,
              borderColor: activeTab === 'trainer' ? theme.primary : theme.border
            }
          ]}
          onPress={() => setActiveTab('trainer')}
        >
          <Icon name="account-tie" size={18} color={activeTab === 'trainer' ? theme.onPrimary : theme.primary} />
          <Text style={[styles.tabSelectorText, { color: activeTab === 'trainer' ? theme.onPrimary : theme.heading }]}>
            Trainer Routine
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.tabSelectorBtn,
            {
              backgroundColor: activeTab === 'suggested' ? theme.primary : theme.surface,
              borderColor: activeTab === 'suggested' ? theme.primary : theme.border
            }
          ]}
          onPress={() => setActiveTab('suggested')}
        >
          <Icon name="dumbbell" size={18} color={activeTab === 'suggested' ? theme.onPrimary : theme.primary} />
          <Text style={[styles.tabSelectorText, { color: activeTab === 'suggested' ? theme.onPrimary : theme.heading }]}>
            Suggested Split
          </Text>
        </TouchableOpacity>
      </View>

      {/* Prompt to select a trainer if with-trainer option selected but unassigned */}
      {accountState === CLIENT_ACCOUNT_STATES.ACTIVE_WITH_TRAINER_UNASSIGNED && (
        <TouchableOpacity
          style={[styles.trainerPromptBox, { backgroundColor: theme.surface, borderColor: theme.primary }]}
          onPress={() => navigation?.navigate('Trainer')}
        >
          <Icon name="account-search-outline" size={24} color={theme.primary} />
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={[styles.promptTitle, { color: theme.heading }]}>Personal Trainer Unassigned</Text>
            <Text style={[styles.promptSub, { color: theme.textSecondary }]}>
              Your plan includes personal coaching. Tap to choose your trainer from your gym.
            </Text>
          </View>
          <Icon name="chevron-right" size={20} color={theme.primary} />
        </TouchableOpacity>
      )}

      {/* If Trainer Tab active but no trainer assigned or no trainer plan published yet */}
      {activeTab === 'trainer' && !hasTrainerPlan ? (
        <View style={[styles.emptyTrainerPlanCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Icon name={isUnassigned ? 'account-search-outline' : 'account-clock-outline'} size={48} color={theme.primary} />
          <Text style={[styles.emptyTrainerTitle, { color: theme.heading }]}>
            {isUnassigned ? 'No Personal Trainer Connected' : 'No Trainer Routine Assigned Yet'}
          </Text>
          <Text style={[styles.emptyTrainerSub, { color: theme.textSecondary }]}>
            {isUnassigned
              ? 'Select a personal coach from your gym to receive customized day-wise workouts tailored to your goals.'
              : 'Your personal coach will assign a customized workout routine to your profile. Switch to "Suggested Split" to follow weekly training routines in the meantime.'}
          </Text>
          {isUnassigned ? (
            <TouchableOpacity
              style={[styles.switchSplitBtn, { backgroundColor: theme.primary, marginBottom: 10 }]}
              onPress={() => navigation?.navigate('Trainer')}
            >
              <Text style={[styles.switchSplitBtnText, { color: theme.onPrimary }]}>Find a Trainer</Text>
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity
            style={[styles.switchSplitBtn, { backgroundColor: isUnassigned ? theme.background : theme.primary, borderWidth: isUnassigned ? 1 : 0, borderColor: theme.border }]}
            onPress={() => setActiveTab('suggested')}
          >
            <Text style={[styles.switchSplitBtnText, { color: isUnassigned ? theme.heading : theme.onPrimary }]}>View Suggested Split</Text>
          </TouchableOpacity>
        </View>
      ) : (
        displayDays.map((day, index) => {
          const dayLabel = day.day_name || String(day.id);
          const isDayDone = !!doneDays[dayLabel];
          const allExDone = (day.exercises || []).length > 0 &&
            (day.exercises || []).every((ex) => !!doneExercises[`${dayLabel}__${ex.name || ex.id}`]);

          return (
            <View key={day.id || index} style={styles.daySection}>
              <TouchableOpacity
                onPress={() => setExpandedDay(expandedDay === index ? -1 : index)}
                style={[styles.dayHeader, { backgroundColor: theme.surface, borderColor: isDayDone ? theme.success : theme.border }]}
              >
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={[styles.dayName, { color: isDayDone ? theme.success : theme.primary }]}>{day.day_name}</Text>
                  <Text style={[styles.dayFocus, { color: theme.heading }]}>{day.focus}</Text>
                </View>
                {isDayDone && (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, backgroundColor: theme.success + '22', marginRight: 6 }}>
                    <Icon name="check-circle" size={14} color={theme.success} />
                    <Text style={{ fontSize: 10.5, fontWeight: '700', color: theme.success }}>DONE</Text>
                  </View>
                )}
                <Icon name={expandedDay === index ? "chevron-up" : "chevron-down"} size={24} color={theme.textSecondary} />
              </TouchableOpacity>

              {expandedDay === index && (
                <View style={[styles.exercisesBox, { backgroundColor: theme.surface + '88', borderColor: theme.border }]}>
                  {(day.exercises || []).map((ex, exIdx) => (
                    <ExerciseItem
                      key={ex.id || exIdx}
                      exercise={ex}
                      isDone={!!doneExercises[`${dayLabel}__${ex.name || ex.id}`]}
                      onToggle={() => handleToggle(day, ex)}
                      onInspect={() => setInspectedExercise(ex)}
                    />
                  ))}
                  <TouchableOpacity
                    style={[
                      styles.completeBtn,
                      {
                        backgroundColor: isDayDone ? theme.success : theme.primary,
                        opacity: saving ? 0.6 : 1,
                      },
                    ]}
                    onPress={() => handleComplete(day)}
                    disabled={saving}
                  >
                    <Text style={[styles.completeText, { color: theme.onPrimary }]}>
                      {saving
                        ? 'Saving...'
                        : isDayDone
                          ? `${day.day_name} Done (This Week)`
                          : allExDone
                            ? `Mark ${day.day_name} Done`
                            : `Complete ${day.day_name}`}
                    </Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          );
        })
      )}

      <View style={{ height: 40 }} />
      <ExerciseDetailModal
        visible={!!inspectedExercise}
        exercise={inspectedExercise}
        onClose={() => setInspectedExercise(null)}
      />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: { padding: 20, paddingTop: 60, paddingBottom: 10 },
  title: { fontSize: 28, fontWeight: 'bold' },
  subtitle: { fontSize: 14, marginTop: 4 },
  tabSelectorRow: { flexDirection: 'row', gap: 10, paddingHorizontal: 20, marginBottom: 16 },
  tabSelectorBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 48, borderRadius: 14, borderWidth: 1 },
  tabSelectorText: { fontSize: 13, fontWeight: 'bold' },
  trainerPromptBox: { flexDirection: 'row', alignItems: 'center', marginHorizontal: 20, marginBottom: 16, padding: 16, borderRadius: 16, borderWidth: 1.5 },
  promptTitle: { fontSize: 15, fontWeight: 'bold' },
  promptSub: { fontSize: 12, marginTop: 2, lineHeight: 16 },
  emptyTrainerPlanCard: { marginHorizontal: 20, padding: 24, borderRadius: 20, borderWidth: 1, alignItems: 'center', marginVertical: 10 },
  emptyTrainerTitle: { fontSize: 18, fontWeight: 'bold', marginTop: 12, textAlign: 'center' },
  emptyTrainerSub: { fontSize: 13, textAlign: 'center', marginTop: 6, lineHeight: 18, marginBottom: 16 },
  switchSplitBtn: { paddingVertical: 12, paddingHorizontal: 20, borderRadius: 12 },
  switchSplitBtnText: { fontWeight: 'bold', fontSize: 14 },
  daySection: { marginHorizontal: 20, marginBottom: 12 },
  dayHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderRadius: 16, borderWidth: 1 },
  dayName: { fontSize: 10, fontWeight: 'bold', textTransform: 'uppercase' },
  dayFocus: { fontSize: 16, fontWeight: 'bold', marginTop: 2 },
  exercisesBox: { paddingHorizontal: 16, borderBottomLeftRadius: 16, borderBottomRightRadius: 16, borderLeftWidth: 1, borderRightWidth: 1, borderBottomWidth: 1, marginTop: -8, paddingTop: 8 },
  completeBtn: { marginVertical: 20, height: 50, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  completeText: { fontWeight: 'bold' },
});

export default WorkoutScreen;
