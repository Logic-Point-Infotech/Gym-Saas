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

  const handleCompleteOnboarding = async () => {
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
      } else {
        navigation.navigate('Login');
      }
    } catch (err) {
      if (token && user) {
        await login(token, user);
      } else {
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
          <Text style={[styles.header, { color: theme.heading }]}>Welcome to MacroMate!</Text>
          <Text style={[styles.subHeader, { color: theme.textSecondary }]}>
            Your fitness transformation portal is fully configured and ready.
          </Text>
        </View>

        <View style={styles.featureGrid}>
          <View style={[styles.featureCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <MaterialCommunityIcons name="camera-iris" size={28} color={theme.primary} />
            <View style={styles.featureInfo}>
              <Text style={[styles.featureTitle, { color: theme.heading }]}>AI Meal Camera</Text>
              <Text style={[styles.featureDesc, { color: theme.textSecondary }]}>Scan meals instantly to auto-calculate calories, protein, carbs & fats.</Text>
            </View>
          </View>

          <View style={[styles.featureCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <MaterialCommunityIcons name="file-document-outline" size={28} color={theme.secondary} />
            <View style={styles.featureInfo}>
              <Text style={[styles.featureTitle, { color: theme.heading }]}>Blood Report Analyzer</Text>
              <Text style={[styles.featureDesc, { color: theme.textSecondary }]}>Upload medical PDFs to extract Vitamin D, Cholesterol & Blood Sugar markers.</Text>
            </View>
          </View>

          <View style={[styles.featureCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <MaterialCommunityIcons name="account-tie" size={28} color={theme.success} />
            <View style={styles.featureInfo}>
              <Text style={[styles.featureTitle, { color: theme.heading }]}>Coach Uday Connection</Text>
              <Text style={[styles.featureDesc, { color: theme.textSecondary }]}>Receive live diet guidelines, timed meal plans & workout feedback.</Text>
            </View>
          </View>
        </View>

        <TouchableOpacity
          style={[styles.button, { backgroundColor: theme.primary }]}
          onPress={handleCompleteOnboarding}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color={theme.onPrimary} />
          ) : (
            <Text style={[styles.buttonText, { color: theme.onPrimary }]}>Enter Dashboard</Text>
          )}
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: SIZES.padding, paddingTop: 60, flexGrow: 1, justifyContent: 'center' },
  headerBox: { alignItems: 'center', marginBottom: 32 },
  iconBox: { width: 80, height: 80, borderRadius: 28, borderWidth: 1, justifyContent: 'center', alignItems: 'center', marginBottom: 16 },
  header: { fontSize: 28, fontWeight: 'bold' },
  subHeader: { fontSize: 15, textAlign: 'center', marginTop: 8, lineHeight: 22 },
  featureGrid: { gap: 16, marginBottom: 32 },
  featureCard: { flexDirection: 'row', alignItems: 'center', padding: 16, borderRadius: 20, borderWidth: 1, gap: 16 },
  featureInfo: { flex: 1 },
  featureTitle: { fontSize: 16, fontWeight: 'bold' },
  featureDesc: { fontSize: 13, marginTop: 4, lineHeight: 18 },
  button: { height: 56, borderRadius: 14, justifyContent: 'center', alignItems: 'center' },
  buttonText: { fontSize: 18, fontWeight: 'bold' },
});

export default OnboardingScreen;
