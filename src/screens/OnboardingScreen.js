// src/screens/OnboardingScreen.js
import React, { useState, useContext } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { completeOnboardingApi } from '../api/authApi';
import theme, { SIZES } from '../constants/theme';
import { AuthContext } from '../context/AuthContext';

const OnboardingScreen = ({ navigation, route }) => {
  const { login } = useContext(AuthContext);
  const [loading, setLoading] = useState(false);
  const token = route.params?.token;
  const user = route.params?.user;

  // Onboarding Decision State
  const [hasGymMembership, setHasGymMembership] = useState(null); // true / false
  const [hasPersonalTrainer, setHasPersonalTrainer] = useState(null); // true / false

  const handleCompleteOnboarding = async (shouldNavigateToTrainerSearch = false) => {
    setLoading(true);
    try {
      await completeOnboardingApi({
        age: user?.age || 25,
        gender: user?.gender || 'male',
        height_cm: user?.height_cm || 180,
        weight_kg: user?.weight_kg || 78.5,
        fitness_goal: user?.fitness_goal || 'muscle_gain',
        dietary_preference: user?.dietary_preference || 'non_veg'
      });

      if (token && user) {
        await login(token, user);
      }

      if (shouldNavigateToTrainerSearch) {
        navigation.navigate('TrainerDiscovery');
      } else if (!token && !user) {
        navigation.navigate('Login');
      }
    } catch (err) {
      if (token && user) {
        await login(token, user);
      }
      if (shouldNavigateToTrainerSearch) {
        navigation.navigate('TrainerDiscovery');
      } else if (!token && !user) {
        navigation.navigate('Login');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.headerBox}>
          <View style={[styles.iconBox, { backgroundColor: theme.primary + '1A', borderColor: theme.primary + '33' }]}>
            <MaterialCommunityIcons name="rocket-launch" size={40} color={theme.primary} />
          </View>
          <Text style={[styles.header, { color: theme.heading }]}>Vyayamai Onboarding</Text>
          <Text style={[styles.subHeader, { color: theme.textSecondary }]}>
            Configure your gym membership & coach preferences.
          </Text>
        </View>

        {/* STEP 1: Gym Membership Decision */}
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Text style={[styles.questionTitle, { color: theme.heading }]}>1. Do you currently have a gym membership?</Text>
          <View style={styles.optionRow}>
            <TouchableOpacity
              style={[
                styles.optionBtn,
                { borderColor: theme.border },
                hasGymMembership === true && { borderColor: theme.primary, backgroundColor: theme.primary + '1A' }
              ]}
              onPress={() => setHasGymMembership(true)}
            >
              <MaterialCommunityIcons name="check-circle-outline" size={22} color={hasGymMembership === true ? theme.primary : theme.textSecondary} />
              <Text style={[styles.optionText, { color: hasGymMembership === true ? theme.primary : theme.heading }]}>Yes, I have a membership</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.optionBtn,
                { borderColor: theme.border },
                hasGymMembership === false && { borderColor: theme.primary, backgroundColor: theme.primary + '1A' }
              ]}
              onPress={() => {
                setHasGymMembership(false);
                setHasPersonalTrainer(false);
              }}
            >
              <MaterialCommunityIcons name="close-circle-outline" size={22} color={hasGymMembership === false ? theme.primary : theme.textSecondary} />
              <Text style={[styles.optionText, { color: hasGymMembership === false ? theme.primary : theme.heading }]}>No, I don't have one</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* STEP 2: Personal Trainer Decision (Shown if Gym Membership = Yes) */}
        {hasGymMembership === true && (
          <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border, marginTop: 16 }]}>
            <Text style={[styles.questionTitle, { color: theme.heading }]}>2. Does your membership include a personal Trainer/Coach?</Text>
            <View style={styles.optionRow}>
              <TouchableOpacity
                style={[
                  styles.optionBtn,
                  { borderColor: theme.border },
                  hasPersonalTrainer === true && { borderColor: theme.primary, backgroundColor: theme.primary + '1A' }
                ]}
                onPress={() => setHasPersonalTrainer(true)}
              >
                <MaterialCommunityIcons name="account-search-outline" size={22} color={hasPersonalTrainer === true ? theme.primary : theme.textSecondary} />
                <Text style={[styles.optionText, { color: hasPersonalTrainer === true ? theme.primary : theme.heading }]}>Yes, search & connect Coach</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.optionBtn,
                  { borderColor: theme.border },
                  hasPersonalTrainer === false && { borderColor: theme.primary, backgroundColor: theme.primary + '1A' }
                ]}
                onPress={() => setHasPersonalTrainer(false)}
              >
                <MaterialCommunityIcons name="account-off-outline" size={22} color={hasPersonalTrainer === false ? theme.primary : theme.textSecondary} />
                <Text style={[styles.optionText, { color: hasPersonalTrainer === false ? theme.primary : theme.heading }]}>No Coach Assigned</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Action Button */}
        <TouchableOpacity
          style={[
            styles.button,
            { backgroundColor: theme.primary },
            hasGymMembership === null && { opacity: 0.5 }
          ]}
          onPress={() => handleCompleteOnboarding(hasPersonalTrainer === true)}
          disabled={hasGymMembership === null || loading}
        >
          {loading ? (
            <ActivityIndicator color={theme.onPrimary} />
          ) : (
            <Text style={[styles.buttonText, { color: theme.onPrimary }]}>
              {hasPersonalTrainer === true ? 'Discover & Connect Coach' : 'Enter Dashboard'}
            </Text>
          )}
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: SIZES.padding, paddingTop: 60, flexGrow: 1, justifyContent: 'center' },
  headerBox: { alignItems: 'center', marginBottom: 28 },
  iconBox: { width: 72, height: 72, borderRadius: 24, borderWidth: 1, justifyContent: 'center', alignItems: 'center', marginBottom: 16 },
  header: { fontSize: 26, fontWeight: 'bold' },
  subHeader: { fontSize: 14, textAlign: 'center', marginTop: 6, lineHeight: 20 },
  card: { borderRadius: 20, padding: 18, borderWidth: 1 },
  questionTitle: { fontSize: 15, fontWeight: 'bold', marginBottom: 14 },
  optionRow: { gap: 12 },
  optionBtn: { flexDirection: 'row', alignItems: 'center', padding: 14, borderRadius: 14, borderWidth: 1, gap: 12 },
  optionText: { fontSize: 14, fontWeight: 'bold' },
  button: { height: 54, borderRadius: 14, justifyContent: 'center', alignItems: 'center', marginTop: 32 },
  buttonText: { fontSize: 16, fontWeight: 'bold' },
});

export default OnboardingScreen;
