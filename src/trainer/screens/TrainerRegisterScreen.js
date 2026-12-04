// src/trainer/screens/TrainerRegisterScreen.js
import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { colors } from '../theme/colors';
import { registerUser } from '../../api/authApi';

const TrainerRegisterScreen = ({ navigation }) => {
  const [step, setStep] = useState(1);

  // Step 1: Personal Info
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Step 2: Professional Qualifications
  const [title, setTitle] = useState('Certified Personal Trainer');
  const [experience, setExperience] = useState('6');
  const [specialization, setSpecialization] = useState('Hypertrophy & Fat Loss');

  // Step 3: Gym & Organization
  const [gymName, setGymName] = useState('Zenith Fitness Center');
  const [orgCode, setOrgCode] = useState('ZENITH-2026');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const validateStep = (currentStep) => {
    setError('');
    if (currentStep === 1) {
      if (!name.trim() || !email.trim() || !password) {
        setError('Please fill in all required fields');
        return false;
      }
      if (!email.includes('@')) {
        setError('Please enter a valid email address');
        return false;
      }
      if (password.length < 6) {
        setError('Password must be at least 6 characters');
        return false;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match');
        return false;
      }
    }
    return true;
  };

  const nextStep = () => {
    if (validateStep(step)) {
      setStep(prev => Math.min(prev + 1, 4));
    }
  };

  const prevStep = () => {
    setError('');
    setStep(prev => Math.max(prev - 1, 1));
  };

  const handleRegister = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await registerUser({
        name: name.trim(),
        email: email.trim(),
        password,
        role: 'trainer',
      });

      navigation.navigate('RegistrationSuccess', {
        member_id: data.user.member_id,
        name: data.user.name,
        token: data.token,
        user: data.user
      });
    } catch (err) {
      setError(err.message || 'Trainer registration failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.topBar}>
          <TouchableOpacity style={styles.backBtn} onPress={step === 1 ? () => navigation.goBack() : prevStep}>
            <Ionicons name="arrow-back" size={24} color={colors.accent} />
            <Text style={[styles.backText, { color: colors.accent }]}>{step === 1 ? 'Login' : 'Back'}</Text>
          </TouchableOpacity>
          <Text style={[styles.stepText, { color: colors.textSecondary }]}>Step {step} of 4</Text>
        </View>

        <View style={styles.progressContainer}>
          {[1, 2, 3, 4].map(s => (
            <View
              key={s}
              style={[
                styles.progressBar,
                { backgroundColor: s <= step ? colors.accent : colors.border }
              ]}
            />
          ))}
        </View>

        <Text style={[styles.header, { color: colors.accent }]}>
          {step === 1 && 'Coach Credentials'}
          {step === 2 && 'Qualifications'}
          {step === 3 && 'Gym Affiliation'}
          {step === 4 && 'Review Profile'}
        </Text>
        <Text style={[styles.subHeader, { color: colors.textSecondary }]}>
          {step === 1 && 'Register your certified AI Trainer account'}
          {step === 2 && 'Specify your fitness title & expertise'}
          {step === 3 && 'Connect with your gym network'}
          {step === 4 && 'Verify details before account creation'}
        </Text>

        <View style={styles.form}>
          {step === 1 && (
            <>
              <Text style={[styles.label, { color: colors.heading }]}>Full Name *</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.surface, borderColor: colors.border, color: colors.heading }]}
                placeholder="Coach Uday"
                placeholderTextColor={colors.textMuted}
                value={name}
                onChangeText={setName}
              />

              <Text style={[styles.label, { color: colors.heading }]}>Email Address *</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.surface, borderColor: colors.border, color: colors.heading }]}
                placeholder="uday@macromate.com"
                placeholderTextColor={colors.textMuted}
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                keyboardType="email-address"
              />

              <Text style={[styles.label, { color: colors.heading }]}>Password *</Text>
              <View style={styles.passwordWrapper}>
                <TextInput
                  style={[styles.input, { flex: 1, backgroundColor: colors.surface, borderColor: colors.border, color: colors.heading }]}
                  placeholder="••••••••"
                  placeholderTextColor={colors.textMuted}
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPassword}
                />
                <TouchableOpacity style={styles.eyeIcon} onPress={() => setShowPassword(!showPassword)}>
                  <Ionicons name={showPassword ? 'eye-off' : 'eye'} size={20} color={colors.textSecondary} />
                </TouchableOpacity>
              </View>

              <Text style={[styles.label, { color: colors.heading }]}>Confirm Password *</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.surface, borderColor: colors.border, color: colors.heading }]}
                placeholder="••••••••"
                placeholderTextColor={colors.textMuted}
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                secureTextEntry={!showPassword}
              />
            </>
          )}

          {step === 2 && (
            <>
              <Text style={[styles.label, { color: colors.heading }]}>Professional Title</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.surface, borderColor: colors.border, color: colors.heading }]}
                value={title}
                onChangeText={setTitle}
              />

              <Text style={[styles.label, { color: colors.heading }]}>Years of Experience</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.surface, borderColor: colors.border, color: colors.heading }]}
                value={experience}
                onChangeText={setExperience}
                keyboardType="numeric"
              />

              <Text style={[styles.label, { color: colors.heading }]}>Specialization</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.surface, borderColor: colors.border, color: colors.heading }]}
                value={specialization}
                onChangeText={setSpecialization}
              />
            </>
          )}

          {step === 3 && (
            <>
              <Text style={[styles.label, { color: colors.heading }]}>Gym / Center Name</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.surface, borderColor: colors.border, color: colors.heading }]}
                value={gymName}
                onChangeText={setGymName}
              />

              <Text style={[styles.label, { color: colors.heading }]}>Organization Code</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.surface, borderColor: colors.border, color: colors.heading }]}
                value={orgCode}
                onChangeText={setOrgCode}
              />
            </>
          )}

          {step === 4 && (
            <View style={[styles.reviewCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <View style={styles.reviewRow}>
                <Text style={[styles.reviewLabel, { color: colors.textSecondary }]}>Coach Name:</Text>
                <Text style={[styles.reviewVal, { color: colors.heading }]}>{name}</Text>
              </View>
              <View style={styles.reviewRow}>
                <Text style={[styles.reviewLabel, { color: colors.textSecondary }]}>Email:</Text>
                <Text style={[styles.reviewVal, { color: colors.heading }]}>{email}</Text>
              </View>
              <View style={styles.reviewRow}>
                <Text style={[styles.reviewLabel, { color: colors.textSecondary }]}>Title:</Text>
                <Text style={[styles.reviewVal, { color: colors.accent }]}>{title} ({experience} yrs)</Text>
              </View>
              <View style={styles.reviewRow}>
                <Text style={[styles.reviewLabel, { color: colors.textSecondary }]}>Gym:</Text>
                <Text style={[styles.reviewVal, { color: colors.heading }]}>{gymName}</Text>
              </View>
            </View>
          )}

          {error ? <Text style={[styles.errorText, { color: colors.error }]}>{error}</Text> : null}

          {step < 4 ? (
            <TouchableOpacity style={[styles.button, { backgroundColor: colors.accent }]} onPress={nextStep}>
              <Text style={[styles.buttonText, { color: colors.onPrimary }]}>Continue</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity style={[styles.button, { backgroundColor: colors.accent }]} onPress={handleRegister} disabled={loading}>
              {loading ? (
                <ActivityIndicator color={colors.onPrimary} />
              ) : (
                <Text style={[styles.buttonText, { color: colors.onPrimary }]}>Complete Trainer Registration</Text>
              )}
            </TouchableOpacity>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 24, paddingTop: 50, flexGrow: 1, justifyContent: 'center' },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  backText: { fontSize: 14, fontWeight: 'bold' },
  stepText: { fontSize: 12, fontWeight: 'bold' },
  progressContainer: { flexDirection: 'row', gap: 8, marginBottom: 24 },
  progressBar: { flex: 1, height: 4, borderRadius: 2 },
  header: { fontSize: 28, fontWeight: 'bold' },
  subHeader: { fontSize: 14, marginBottom: 28 },
  form: { gap: 14 },
  label: { fontSize: 11, fontWeight: 'bold', textTransform: 'uppercase' },
  input: { height: 50, borderWidth: 1, borderRadius: 12, paddingHorizontal: 16, fontSize: 15 },
  passwordWrapper: { flexDirection: 'row', alignItems: 'center' },
  eyeIcon: { position: 'absolute', right: 16 },
  reviewCard: { padding: 20, borderRadius: 16, borderWidth: 1, gap: 12 },
  reviewRow: { flexDirection: 'row', justifyContent: 'space-between' },
  reviewLabel: { fontSize: 14 },
  reviewVal: { fontSize: 14, fontWeight: 'bold' },
  errorText: { fontSize: 14, textAlign: 'center' },
  button: { height: 54, borderRadius: 12, justifyContent: 'center', alignItems: 'center', marginTop: 16 },
  buttonText: { fontSize: 18, fontWeight: 'bold' },
});

export default TrainerRegisterScreen;
