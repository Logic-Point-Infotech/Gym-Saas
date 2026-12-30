// src/screens/RegisterScreen.js
import React, { useState, useRef, useEffect } from 'react';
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
  Animated,
  Easing,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { registerUser } from '../api/authApi';
import { validateEmail, validatePassword, getPasswordChecks } from '../utils/helpers';
import APP_CONFIG from '../config/appConfig';
import theme, { SIZES } from '../constants/theme';

const RegisterScreen = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState(1);

  // Smooth step transition animation
  const fadeAnim = useRef(new Animated.Value(1)).current;
  const slideAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    fadeAnim.setValue(0);
    slideAnim.setValue(18);
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 280,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.spring(slideAnim, {
        toValue: 0,
        friction: 8,
        tension: 120,
        useNativeDriver: true,
      }),
    ]).start();
  }, [step, fadeAnim, slideAnim]);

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
  const [targetWeight, setTargetWeight] = useState('70');
  const [bodyType, setBodyType] = useState('mesomorph');

  // Step 3: Fitness & Lifestyle Preferences
  const [goal, setGoal] = useState('muscle_gain');
  const [diet, setDiet] = useState('non_veg');
  const [activity, setActivity] = useState('moderate');
  const [experience, setExperience] = useState('beginner');
  const [daysPerWeek, setDaysPerWeek] = useState('4');
  const [medicalNotes, setMedicalNotes] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [acceptedLegal, setAcceptedLegal] = useState(false);

  const pwdChecks = getPasswordChecks(password);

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
      setStep((prev) => Math.min(prev + 1, 4));
    }
  };

  const prevStep = () => {
    setError('');
    setStep((prev) => Math.max(prev - 1, 1));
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
        target_weight_kg: parseFloat(targetWeight) || undefined,
        body_type: bodyType,
        fitness_goal: goal,
        dietary_preference: diet,
        activity_level: activity,
        experience_level: experience,
        workout_days_per_week: parseInt(daysPerWeek, 10) || 4,
        medical_notes: medicalNotes.trim() || undefined,
        role: 'client',
      });

      navigation.navigate('RegistrationSuccess', {
        member_id: data.user.member_id,
        name: data.user.name,
        token: data.token,
        user: data.user,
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
      activeOpacity={0.8}
      style={[
        styles.pickerBtn,
        {
          borderColor: activeValue === value ? theme.primary : theme.border,
          backgroundColor: activeValue === value ? theme.primary + '22' : theme.surface,
        },
      ]}
    >
      <Text
        style={{ color: activeValue === value ? theme.primary : theme.textPrimary, fontSize: 12.5, fontWeight: '700' }}
        numberOfLines={1}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );

  const CheckRow = ({ met, label }) => (
    <View style={styles.checkRow}>
      <MaterialCommunityIcons
        name={met ? 'check-circle' : 'circle-outline'}
        size={14}
        color={met ? theme.success : theme.muted}
      />
      <Text style={[styles.checkText, { color: met ? theme.success : theme.textSecondary }]}>{label}</Text>
    </View>
  );

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: theme.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: Math.max(insets.top, 16) + 12, paddingBottom: Math.max(insets.bottom, 20) + 20 },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.topBar}>
          <TouchableOpacity style={styles.backBtn} onPress={step === 1 ? () => navigation.goBack() : prevStep}>
            <MaterialCommunityIcons name="arrow-left" size={24} color={theme.primary} />
            <Text style={[styles.backText, { color: theme.primary }]}>{step === 1 ? 'Login' : 'Back'}</Text>
          </TouchableOpacity>
          <Text style={[styles.stepText, { color: theme.textSecondary }]}>Step {step} of 4</Text>
        </View>

        {/* Step Progress Bar */}
        <View style={styles.progressContainer}>
          {[1, 2, 3, 4].map((s) => (
            <View
              key={s}
              style={[
                styles.progressBar,
                { backgroundColor: s <= step ? theme.primary : theme.border },
              ]}
            />
          ))}
        </View>

        <Animated.View style={{ opacity: fadeAnim, transform: [{ translateX: slideAnim }] }}>
          <Text style={[styles.header, { color: theme.primary }]}>
            {step === 1 && 'Account Setup'}
            {step === 2 && 'Body Biometrics'}
            {step === 3 && 'Fitness & Lifestyle'}
            {step === 4 && 'Review & Complete'}
          </Text>
          <Text style={[styles.subHeader, { color: theme.textSecondary }]}>
            {step === 1 && 'Create your secure athlete account'}
            {step === 2 && 'Used to personalize calorie & training plans'}
            {step === 3 && 'Tell us how you train and eat'}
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
                  <TextInput style={[styles.input, { flex: 1, paddingRight: 48, backgroundColor: theme.surface, borderColor: theme.border, color: theme.textPrimary }]} placeholder="Strong password" placeholderTextColor={theme.muted} value={password} onChangeText={setPassword} secureTextEntry={!showPassword} />
                  <TouchableOpacity style={styles.eyeIcon} onPress={() => setShowPassword(!showPassword)}>
                    <MaterialCommunityIcons name={showPassword ? 'eye-off' : 'eye'} size={22} color={theme.textSecondary} />
                  </TouchableOpacity>
                </View>

                {/* Live Password Strength Checklist */}
                <View style={[styles.checklistBox, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                  <CheckRow met={pwdChecks.length} label="At least 8 characters" />
                  <CheckRow met={pwdChecks.upper} label="One uppercase letter (A-Z)" />
                  <CheckRow met={pwdChecks.lower} label="One lowercase letter (a-z)" />
                  <CheckRow met={pwdChecks.digit} label="One number (0-9)" />
                  <CheckRow met={pwdChecks.symbol} label="One symbol (!@#$%^&*)" />
                </View>

                <Text style={[styles.label, { color: theme.heading }]}>Confirm Password *</Text>
                <TextInput style={[styles.input, { backgroundColor: theme.surface, borderColor: theme.border, color: theme.textPrimary }]} placeholder="Re-enter password" placeholderTextColor={theme.muted} value={confirmPassword} onChangeText={setConfirmPassword} secureTextEntry={!showPassword} />
              </>
            )}

            {step === 2 && (
              <>
                <View style={styles.row}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.label, { color: theme.heading }]}>Age</Text>
                    <TextInput style={[styles.input, { backgroundColor: theme.surface, borderColor: theme.border, color: theme.textPrimary }]} value={age} onChangeText={setAge} keyboardType="numeric" />
                  </View>
                  <View style={{ flex: 1.4, marginLeft: 12 }}>
                    <Text style={[styles.label, { color: theme.heading }]}>Gender</Text>
                    <View style={styles.pickerRow}>
                      <OptionBtn label="Male" value="male" activeValue={gender} onPress={setGender} />
                      <OptionBtn label="Female" value="female" activeValue={gender} onPress={setGender} />
                      <OptionBtn label="Other" value="other" activeValue={gender} onPress={setGender} />
                    </View>
                  </View>
                </View>

                <View style={styles.row}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.label, { color: theme.heading }]}>Height (cm)</Text>
                    <TextInput style={[styles.input, { backgroundColor: theme.surface, borderColor: theme.border, color: theme.textPrimary }]} value={height} onChangeText={setHeight} keyboardType="numeric" />
                  </View>
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={[styles.label, { color: theme.heading }]}>Weight (kg)</Text>
                    <TextInput style={[styles.input, { backgroundColor: theme.surface, borderColor: theme.border, color: theme.textPrimary }]} value={weight} onChangeText={setWeight} keyboardType="decimal-pad" />
                  </View>
                </View>

                <Text style={[styles.label, { color: theme.heading }]}>Target Weight (kg)</Text>
                <TextInput style={[styles.input, { backgroundColor: theme.surface, borderColor: theme.border, color: theme.textPrimary }]} value={targetWeight} onChangeText={setTargetWeight} keyboardType="decimal-pad" placeholder="e.g. 68" placeholderTextColor={theme.muted} />

                <Text style={[styles.label, { color: theme.heading }]}>Body Type</Text>
                <View style={styles.pickerRow}>
                  <OptionBtn label="Ectomorph" value="ectomorph" activeValue={bodyType} onPress={setBodyType} />
                  <OptionBtn label="Mesomorph" value="mesomorph" activeValue={bodyType} onPress={setBodyType} />
                  <OptionBtn label="Endomorph" value="endomorph" activeValue={bodyType} onPress={setBodyType} />
                </View>
              </>
            )}

            {step === 3 && (
              <>
                <Text style={[styles.label, { color: theme.heading }]}>Primary Fitness Goal</Text>
                <View style={styles.pickerRowWrap}>
                  <OptionBtn label="Fat Loss" value="fat_loss" activeValue={goal} onPress={setGoal} />
                  <OptionBtn label="Muscle Gain" value="muscle_gain" activeValue={goal} onPress={setGoal} />
                  <OptionBtn label="Recomp" value="recomposition" activeValue={goal} onPress={setGoal} />
                  <OptionBtn label="Strength" value="strength" activeValue={goal} onPress={setGoal} />
                  <OptionBtn label="Maintain" value="maintenance" activeValue={goal} onPress={setGoal} />
                </View>

                <Text style={[styles.label, { color: theme.heading }]}>Dietary Preference</Text>
                <View style={styles.pickerRow}>
                  <OptionBtn label="Non-Veg" value="non_veg" activeValue={diet} onPress={setDiet} />
                  <OptionBtn label="Veg" value="veg" activeValue={diet} onPress={setDiet} />
                  <OptionBtn label="Egg" value="eggetarian" activeValue={diet} onPress={setDiet} />
                  <OptionBtn label="Vegan" value="vegan" activeValue={diet} onPress={setDiet} />
                </View>

                <Text style={[styles.label, { color: theme.heading }]}>Activity Level</Text>
                <View style={styles.pickerRow}>
                  <OptionBtn label="Light" value="light" activeValue={activity} onPress={setActivity} />
                  <OptionBtn label="Moderate" value="moderate" activeValue={activity} onPress={setActivity} />
                  <OptionBtn label="Active" value="active" activeValue={activity} onPress={setActivity} />
                  <OptionBtn label="Athlete" value="very_active" activeValue={activity} onPress={setActivity} />
                </View>

                <Text style={[styles.label, { color: theme.heading }]}>Training Experience</Text>
                <View style={styles.pickerRow}>
                  <OptionBtn label="Beginner" value="beginner" activeValue={experience} onPress={setExperience} />
                  <OptionBtn label="Intermediate" value="intermediate" activeValue={experience} onPress={setExperience} />
                  <OptionBtn label="Advanced" value="advanced" activeValue={experience} onPress={setExperience} />
                </View>

                <Text style={[styles.label, { color: theme.heading }]}>Workout Days / Week</Text>
                <View style={styles.pickerRow}>
                  {['3', '4', '5', '6'].map((d) => (
                    <OptionBtn key={d} label={`${d} days`} value={d} activeValue={daysPerWeek} onPress={setDaysPerWeek} />
                  ))}
                </View>

                <Text style={[styles.label, { color: theme.heading }]}>Injuries / Medical Notes (Optional)</Text>
                <TextInput
                  style={[styles.input, { height: 70, paddingTop: 12, textAlignVertical: 'top', backgroundColor: theme.surface, borderColor: theme.border, color: theme.textPrimary }]}
                  placeholder="e.g. lower back sensitivity, knee pain, allergies..."
                  placeholderTextColor={theme.muted}
                  value={medicalNotes}
                  onChangeText={setMedicalNotes}
                  multiline
                />
              </>
            )}

            {step === 4 && (
              <View style={[styles.reviewCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <View style={styles.reviewRow}>
                  <Text style={[styles.reviewLabel, { color: theme.textSecondary }]}>Name</Text>
                  <Text style={[styles.reviewVal, { color: theme.heading }]}>{name}</Text>
                </View>
                <View style={styles.reviewRow}>
                  <Text style={[styles.reviewLabel, { color: theme.textSecondary }]}>Email</Text>
                  <Text style={[styles.reviewVal, { color: theme.heading }]}>{email}</Text>
                </View>
                {phone ? (
                  <View style={styles.reviewRow}>
                    <Text style={[styles.reviewLabel, { color: theme.textSecondary }]}>Phone</Text>
                    <Text style={[styles.reviewVal, { color: theme.heading }]}>{phone}</Text>
                  </View>
                ) : null}
                <View style={styles.reviewRow}>
                  <Text style={[styles.reviewLabel, { color: theme.textSecondary }]}>Biometrics</Text>
                  <Text style={[styles.reviewVal, { color: theme.heading }]}>{age}y · {height}cm · {weight}kg</Text>
                </View>
                <View style={styles.reviewRow}>
                  <Text style={[styles.reviewLabel, { color: theme.textSecondary }]}>Target & Type</Text>
                  <Text style={[styles.reviewVal, { color: theme.heading }]}>{targetWeight || '—'}kg · {bodyType.toUpperCase()}</Text>
                </View>
                <View style={styles.reviewRow}>
                  <Text style={[styles.reviewLabel, { color: theme.textSecondary }]}>Goal & Diet</Text>
                  <Text style={[styles.reviewVal, { color: theme.primary }]}>{goal.replace('_', ' ').toUpperCase()} · {diet.toUpperCase()}</Text>
                </View>
                <View style={styles.reviewRow}>
                  <Text style={[styles.reviewLabel, { color: theme.textSecondary }]}>Training</Text>
                  <Text style={[styles.reviewVal, { color: theme.heading }]}>{experience.toUpperCase()} · {daysPerWeek}d/wk</Text>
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
        </Animated.View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: SIZES.padding },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  backText: { fontSize: 14, fontWeight: 'bold' },
  stepText: { fontSize: 12, fontWeight: 'bold' },
  progressContainer: { flexDirection: 'row', gap: 8, marginBottom: 24 },
  progressBar: { flex: 1, height: 4, borderRadius: 2 },
  header: { fontSize: 28, fontWeight: 'bold' },
  subHeader: { fontSize: 14, marginBottom: 24 },
  form: { gap: 12 },
  label: { fontSize: 11, fontWeight: 'bold', textTransform: 'uppercase', marginTop: 2 },
  input: { height: 50, borderWidth: 1, borderRadius: 12, paddingHorizontal: 16, fontSize: 15 },
  passwordWrapper: { flexDirection: 'row', alignItems: 'center' },
  eyeIcon: { position: 'absolute', right: 16 },
  checklistBox: { padding: 12, borderRadius: 12, borderWidth: 1, gap: 6 },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  checkText: { fontSize: 12, fontWeight: '500' },
  row: { flexDirection: 'row' },
  pickerRow: { flexDirection: 'row', gap: 8 },
  pickerRowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pickerBtn: { flexGrow: 1, minWidth: 74, height: 42, borderRadius: 10, borderWidth: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 10 },
  reviewCard: { padding: 18, borderRadius: 16, borderWidth: 1, gap: 10 },
  reviewRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  reviewLabel: { fontSize: 13 },
  reviewVal: { fontSize: 13, fontWeight: 'bold', flexShrink: 1, textAlign: 'right' },
  errorText: { fontSize: 13.5, textAlign: 'center', marginTop: 4 },
  button: { height: 54, borderRadius: 12, justifyContent: 'center', alignItems: 'center', marginTop: 12 },
  buttonText: { fontSize: 17, fontWeight: 'bold' },
  legalConsentRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8 },
  legalConsentText: { flex: 1, fontSize: 12, lineHeight: 18 },
});

export default RegisterScreen;
