// src/screens/RegisterScreen.js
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
  Linking,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { registerUser } from '../api/authApi';
import { validateEmail, validatePassword } from '../utils/helpers';
import APP_CONFIG from '../config/appConfig';
import theme, { SIZES } from '../constants/theme';

const RegisterScreen = ({ navigation }) => {
  const [step, setStep] = useState(1);

  // Step 1: Account Info
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Step 2: Body Biometrics
  const [age, setAge] = useState('25');
  const [gender, setGender] = useState('male');
  const [height, setHeight] = useState('175');
  const [weight, setWeight] = useState('72');

  // Step 3: Fitness & Dietary Preferences
  const [goal, setGoal] = useState('muscle_gain');
  const [diet, setDiet] = useState('non_veg');
  const [activity, setActivity] = useState('active');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [acceptedLegal, setAcceptedLegal] = useState(false);

  const validateStep = (currentStep) => {
    setError('');
    if (currentStep === 1) {
      if (!name.trim() || !email.trim() || !password) {
        setError('Please fill in all required fields.');
        return false;
      }
      if (!validateEmail(email)) {
        setError('Please enter a valid email address.');
        return false;
      }
      const pwdErr = validatePassword(password);
      if (pwdErr) {
        setError(pwdErr);
        return false;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return false;
      }
    } else if (currentStep === 2) {
      const a = parseInt(age, 10);
      const h = parseFloat(height);
      const w = parseFloat(weight);
      if (!Number.isFinite(a) || a < 13 || a > 120 || !Number.isFinite(h) || h < 80 || h > 260 || !Number.isFinite(w) || w < 20 || w > 350) {
        setError('Please enter realistic values for age, height (cm), and weight (kg).');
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
    if (!acceptedLegal) {
      setError('Please accept the Privacy Policy and Terms of Service to continue.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const data = await registerUser({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        password,
        age: parseInt(age, 10) || 25,
        gender,
        height_cm: parseFloat(height) || 175,
        weight_kg: parseFloat(weight) || 72,
        fitness_goal: goal,
        dietary_preference: diet,
        role: 'client'
      });

      navigation.navigate('RegistrationSuccess', {
        member_id: data.user.member_id,
        name: data.user.name,
        token: data.token,
        user: data.user
      });
    } catch (err) {
      setError(err.message || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  const OptionBtn = ({ label, value, activeValue, onPress }) => (
    <TouchableOpacity
      onPress={() => onPress(value)}
      style={[
        styles.pickerBtn,
        {
          borderColor: activeValue === value ? theme.primary : theme.border,
          backgroundColor: activeValue === value ? theme.primary + '22' : theme.surface
        }
      ]}
    >
      <Text style={{ color: activeValue === value ? theme.primary : theme.textPrimary, fontSize: 13, fontWeight: 'bold' }}>
        {label}
      </Text>
    </TouchableOpacity>
  );

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: theme.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.topBar}>
          <TouchableOpacity style={styles.backBtn} onPress={step === 1 ? () => navigation.goBack() : prevStep}>
            <MaterialCommunityIcons name="arrow-left" size={24} color={theme.primary} />
            <Text style={[styles.backText, { color: theme.primary }]}>{step === 1 ? 'Login' : 'Back'}</Text>
          </TouchableOpacity>
          <Text style={[styles.stepText, { color: theme.textSecondary }]}>Step {step} of 4</Text>
        </View>

        {/* Step Progress Bar */}
        <View style={styles.progressContainer}>
          {[1, 2, 3, 4].map(s => (
            <View
              key={s}
              style={[
                styles.progressBar,
                { backgroundColor: s <= step ? theme.primary : theme.border }
              ]}
            />
          ))}
        </View>

        <Text style={[styles.header, { color: theme.primary }]}>
          {step === 1 && 'Account Setup'}
          {step === 2 && 'Body Biometrics'}
          {step === 3 && 'Fitness Preferences'}
          {step === 4 && 'Review & Complete'}
        </Text>
        <Text style={[styles.subHeader, { color: theme.textSecondary }]}>
          {step === 1 && 'Create your athlete credentials'}
          {step === 2 && 'Help us customize your macro & calorie targets'}
          {step === 3 && 'Tailor your workout & nutrition recommendations'}
          {step === 4 && 'Confirm your registration details'}
        </Text>

        <View style={styles.form}>
          {step === 1 && (
            <>
              <Text style={[styles.label, { color: theme.heading }]}>Full Name *</Text>
              <TextInput style={[styles.input, { backgroundColor: theme.surface, borderColor: theme.border, color: theme.textPrimary }]} placeholder="Aarav Sharma" placeholderTextColor={theme.muted} value={name} onChangeText={setName} />

              <Text style={[styles.label, { color: theme.heading }]}>Email Address *</Text>
              <TextInput style={[styles.input, { backgroundColor: theme.surface, borderColor: theme.border, color: theme.textPrimary }]} placeholder="aarav@vyayamai.com" placeholderTextColor={theme.muted} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />

              <Text style={[styles.label, { color: theme.heading }]}>Phone Number</Text>
              <TextInput style={[styles.input, { backgroundColor: theme.surface, borderColor: theme.border, color: theme.textPrimary }]} placeholder="+91 9876543210" placeholderTextColor={theme.muted} value={phone} onChangeText={setPhone} keyboardType="phone-pad" />

              <Text style={[styles.label, { color: theme.heading }]}>Password *</Text>
              <View style={styles.passwordWrapper}>
                <TextInput style={[styles.input, { flex: 1, backgroundColor: theme.surface, borderColor: theme.border, color: theme.textPrimary }]} placeholder="••••••••" placeholderTextColor={theme.muted} value={password} onChangeText={setPassword} secureTextEntry={!showPassword} />
                <TouchableOpacity style={styles.eyeIcon} onPress={() => setShowPassword(!showPassword)}>
                  <MaterialCommunityIcons name={showPassword ? 'eye-off' : 'eye'} size={22} color={theme.textSecondary} />
                </TouchableOpacity>
              </View>

              <Text style={[styles.label, { color: theme.heading }]}>Confirm Password *</Text>
              <TextInput style={[styles.input, { backgroundColor: theme.surface, borderColor: theme.border, color: theme.textPrimary }]} placeholder="••••••••" placeholderTextColor={theme.muted} value={confirmPassword} onChangeText={setConfirmPassword} secureTextEntry={!showPassword} />
            </>
          )}

          {step === 2 && (
            <>
              <View style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.label, { color: theme.heading }]}>Age</Text>
                  <TextInput style={[styles.input, { backgroundColor: theme.surface, borderColor: theme.border, color: theme.textPrimary }]} value={age} onChangeText={setAge} keyboardType="numeric" />
                </View>
                <View style={{ flex: 1, marginLeft: 16 }}>
                  <Text style={[styles.label, { color: theme.heading }]}>Gender</Text>
                  <View style={styles.pickerRow}>
                    <OptionBtn label="Male" value="male" activeValue={gender} onPress={setGender} />
                    <OptionBtn label="Female" value="female" activeValue={gender} onPress={setGender} />
                  </View>
                </View>
              </View>

              <View style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.label, { color: theme.heading }]}>Height (cm)</Text>
                  <TextInput style={[styles.input, { backgroundColor: theme.surface, borderColor: theme.border, color: theme.textPrimary }]} value={height} onChangeText={setHeight} keyboardType="numeric" />
                </View>
                <View style={{ flex: 1, marginLeft: 16 }}>
                  <Text style={[styles.label, { color: theme.heading }]}>Weight (kg)</Text>
                  <TextInput style={[styles.input, { backgroundColor: theme.surface, borderColor: theme.border, color: theme.textPrimary }]} value={weight} onChangeText={setWeight} keyboardType="numeric" />
                </View>
              </View>
            </>
          )}

          {step === 3 && (
            <>
              <Text style={[styles.label, { color: theme.heading }]}>Primary Fitness Goal</Text>
              <View style={styles.pickerColumn}>
                <OptionBtn label="Fat Loss" value="fat_loss" activeValue={goal} onPress={setGoal} />
                <OptionBtn label="Muscle Gain" value="muscle_gain" activeValue={goal} onPress={setGoal} />
                <OptionBtn label="Maintenance" value="maintenance" activeValue={goal} onPress={setGoal} />
              </View>

              <Text style={[styles.label, { color: theme.heading, marginTop: 12 }]}>Dietary Preference</Text>
              <View style={styles.pickerRow}>
                <OptionBtn label="Non-Veg" value="non_veg" activeValue={diet} onPress={setDiet} />
                <OptionBtn label="Vegetarian" value="veg" activeValue={diet} onPress={setDiet} />
                <OptionBtn label="Vegan" value="vegan" activeValue={diet} onPress={setDiet} />
              </View>
            </>
          )}

          {step === 4 && (
            <View style={[styles.reviewCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <View style={styles.reviewRow}>
                <Text style={[styles.reviewLabel, { color: theme.textSecondary }]}>Name:</Text>
                <Text style={[styles.reviewVal, { color: theme.heading }]}>{name}</Text>
              </View>
              <View style={styles.reviewRow}>
                <Text style={[styles.reviewLabel, { color: theme.textSecondary }]}>Email:</Text>
                <Text style={[styles.reviewVal, { color: theme.heading }]}>{email}</Text>
              </View>
              <View style={styles.reviewRow}>
                <Text style={[styles.reviewLabel, { color: theme.textSecondary }]}>Biometrics:</Text>
                <Text style={[styles.reviewVal, { color: theme.heading }]}>{age} yrs | {height} cm | {weight} kg</Text>
              </View>
              <View style={styles.reviewRow}>
                <Text style={[styles.reviewLabel, { color: theme.textSecondary }]}>Goal & Diet:</Text>
                <Text style={[styles.reviewVal, { color: theme.primary }]}>{goal.replace('_', ' ').toUpperCase()} ({diet.toUpperCase()})</Text>
              </View>
            </View>
          )}

          {step === 4 && (
            <TouchableOpacity
              style={styles.legalConsentRow}
              onPress={() => setAcceptedLegal((v) => !v)}
              activeOpacity={0.8}
            >
              <MaterialCommunityIcons
                name={acceptedLegal ? 'checkbox-marked' : 'checkbox-blank-outline'}
                size={22}
                color={acceptedLegal ? theme.primary : theme.textSecondary}
              />
              <Text style={[styles.legalConsentText, { color: theme.textSecondary }]}>
                I agree to the{' '}
                <Text
                  style={{ color: theme.primary, textDecorationLine: 'underline' }}
                  onPress={() => Linking.openURL(APP_CONFIG.LEGAL_URLS.TERMS_OF_SERVICE)}
                >
                  Terms of Service
                </Text>{' '}
                and{' '}
                <Text
                  style={{ color: theme.primary, textDecorationLine: 'underline' }}
                  onPress={() => Linking.openURL(APP_CONFIG.LEGAL_URLS.PRIVACY_POLICY)}
                >
                  Privacy Policy
                </Text>
                .
              </Text>
            </TouchableOpacity>
          )}

          {error ? <Text style={[styles.errorText, { color: theme.error }]}>{error}</Text> : null}

          {step < 4 ? (
            <TouchableOpacity style={[styles.button, { backgroundColor: theme.primary }]} onPress={nextStep}>
              <Text style={[styles.buttonText, { color: theme.onPrimary }]}>Continue</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity style={[styles.button, { backgroundColor: theme.primary }]} onPress={handleRegister} disabled={loading}>
              {loading ? <ActivityIndicator color={theme.onPrimary} /> : <Text style={[styles.buttonText, { color: theme.onPrimary }]}>Complete Registration</Text>}
            </TouchableOpacity>
          )}
        </View>
        <View style={{ height: 40 }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: SIZES.padding, paddingTop: 50 },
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
  row: { flexDirection: 'row' },
  pickerRow: { flexDirection: 'row', gap: 8 },
  pickerColumn: { gap: 8 },
  pickerBtn: { flex: 1, height: 44, borderRadius: 10, borderWidth: 1, justifyContent: 'center', alignItems: 'center' },
  reviewCard: { padding: 20, borderRadius: 16, borderWidth: 1, gap: 12 },
  reviewRow: { flexDirection: 'row', justifyContent: 'space-between' },
  reviewLabel: { fontSize: 14 },
  reviewVal: { fontSize: 14, fontWeight: 'bold' },
  errorText: { fontSize: 14, textAlign: 'center' },
  button: { height: 54, borderRadius: 12, justifyContent: 'center', alignItems: 'center', marginTop: 16 },
  buttonText: { fontSize: 18, fontWeight: 'bold' },
  legalConsentRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8 },
  legalConsentText: { flex: 1, fontSize: 12, lineHeight: 18 },
});

export default RegisterScreen;
