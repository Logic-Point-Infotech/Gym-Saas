import React, { useState, useContext } from 'react';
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
  SafeAreaView,
  Linking,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import theme, { SIZES } from '../../constants/theme';
import { registerUser } from '../../api/authApi';
import { AuthContext } from '../../context/AuthContext';
import { validateEmail, validatePassword } from '../../utils/helpers';
import APP_CONFIG from '../../config/appConfig';

const TrainerRegisterScreen = ({ navigation }) => {
  const { login } = useContext(AuthContext);

  const [step, setStep] = useState(1);

  // Step 1: Personal Credentials
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Step 2: Professional Profile
  const [specialization, setSpecialization] = useState('Hypertrophy & Fat Loss');
  const [experience, setExperience] = useState('5');
  const [bio, setBio] = useState('Certified Elite Coach specializing in strength & nutrition coaching');

  // Registration Result State
  const [createdUser, setCreatedUser] = useState(null);
  const [createdToken, setCreatedToken] = useState(null);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [acceptedLegal, setAcceptedLegal] = useState(false);

  const validateStep1 = () => {
    setErrorMsg('');
    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanName || !cleanEmail || !password) {
      setErrorMsg('Please fill in all required account fields.');
      return false;
    }
    if (!validateEmail(cleanEmail)) {
      setErrorMsg('Please enter a valid email address.');
      return false;
    }
    const pwdErr = validatePassword(password);
    if (pwdErr) {
      setErrorMsg(pwdErr);
      return false;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match. Please re-enter.');
      return false;
    }
    return true;
  };

  const handleRegister = async () => {
    setErrorMsg('');
    if (!validateStep1()) return;
    if (!acceptedLegal) {
      setErrorMsg('Please accept the Privacy Policy and Terms of Service to continue.');
      return;
    }

    setLoading(true);
    try {
      const data = await registerUser({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        password,
        specialization,
        experience_years: parseInt(experience) || 5,
        bio: bio.trim(),
        role: 'trainer'
      });

      if (data && data.user && data.user.member_id) {
        setCreatedUser(data.user);
        setCreatedToken(data.token);
        setStep(3); // Registration success screen
      } else {
        setErrorMsg('Registration failed. Invalid response from server.');
      }
    } catch (err) {
      setErrorMsg(err.message || 'Trainer registration failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleStartCoaching = async () => {
    if (createdToken && createdUser) {
      await login(createdToken, createdUser);
    } else {
      navigation.navigate('TrainerLogin');
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {/* Header Bar */}
          {step < 3 && (
            <View style={styles.topRow}>
              <TouchableOpacity style={styles.backBtn} onPress={() => step === 1 ? navigation.goBack() : setStep(1)}>
                <MaterialCommunityIcons name="arrow-left" size={22} color={theme.primary} />
                <Text style={[styles.backBtnText, { color: theme.primary }]}>{step === 1 ? 'Back to Login' : 'Step 1'}</Text>
              </TouchableOpacity>

              <View style={[styles.stepBadge, { backgroundColor: theme.primary + '1A', borderColor: theme.primary }]}>
                <Text style={[styles.stepBadgeText, { color: theme.primary }]}>STEP {step} OF 2</Text>
              </View>
            </View>
          )}

          {/* STEP 1: PERSONAL CREDENTIALS */}
          {step === 1 && (
            <View>
              <View style={styles.heroSection}>
                <Text style={[styles.brandTitle, { color: theme.primary }]}>VyayamAI</Text>
                <Text style={[styles.welcomeTitle, { color: theme.heading }]}>Register as Coach</Text>
                <Text style={[styles.welcomeSub, { color: theme.textSecondary }]}>
                  Create your independent Trainer account to obtain your permanent Trainer ID (`VT-2026-TXXXX`).
                </Text>
              </View>

              <View style={[styles.formCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                {errorMsg ? (
                  <View style={[styles.errorBox, { backgroundColor: theme.error + '1A', borderColor: theme.error }]}>
                    <MaterialCommunityIcons name="alert-circle-outline" size={20} color={theme.error} />
                    <Text style={[styles.errorText, { color: theme.error }]}>{errorMsg}</Text>
                  </View>
                ) : null}

                {/* Name */}
                <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>FULL NAME</Text>
                <View style={[styles.inputWrapper, { backgroundColor: theme.background, borderColor: theme.border }]}>
                  <MaterialCommunityIcons name="account-outline" size={20} color={theme.muted} style={styles.inputIcon} />
                  <TextInput
                    style={[styles.input, { color: theme.textPrimary }]}
                    placeholder="Coach Vikram Sharma"
                    placeholderTextColor={theme.muted}
                    value={name}
                    onChangeText={setName}
                  />
                </View>

                {/* Email */}
                <Text style={[styles.inputLabel, { color: theme.textSecondary, marginTop: 14 }]}>EMAIL ADDRESS</Text>
                <View style={[styles.inputWrapper, { backgroundColor: theme.background, borderColor: theme.border }]}>
                  <MaterialCommunityIcons name="email-outline" size={20} color={theme.muted} style={styles.inputIcon} />
                  <TextInput
                    style={[styles.input, { color: theme.textPrimary }]}
                    placeholder="vikram@vyayamai.com"
                    placeholderTextColor={theme.muted}
                    value={email}
                    onChangeText={setEmail}
                    keyboardType="email-address"
                    autoCapitalize="none"
                  />
                </View>

                {/* Phone */}
                <Text style={[styles.inputLabel, { color: theme.textSecondary, marginTop: 14 }]}>PHONE NUMBER</Text>
                <View style={[styles.inputWrapper, { backgroundColor: theme.background, borderColor: theme.border }]}>
                  <MaterialCommunityIcons name="phone-outline" size={20} color={theme.muted} style={styles.inputIcon} />
                  <TextInput
                    style={[styles.input, { color: theme.textPrimary }]}
                    placeholder="+91 98765 43210"
                    placeholderTextColor={theme.muted}
                    value={phone}
                    onChangeText={setPhone}
                    keyboardType="phone-pad"
                  />
                </View>

                {/* Password */}
                <Text style={[styles.inputLabel, { color: theme.textSecondary, marginTop: 14 }]}>PASSWORD</Text>
                <View style={[styles.inputWrapper, { backgroundColor: theme.background, borderColor: theme.border }]}>
                  <MaterialCommunityIcons name="lock-outline" size={20} color={theme.muted} style={styles.inputIcon} />
                  <TextInput
                    style={[styles.input, { color: theme.textPrimary }]}
                    placeholder="At least 8 characters"
                    placeholderTextColor={theme.muted}
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry={!showPassword}
                  />
                  <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={styles.eyeBtn}>
                    <MaterialCommunityIcons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={20} color={theme.muted} />
                  </TouchableOpacity>
                </View>

                {/* Confirm Password */}
                <Text style={[styles.inputLabel, { color: theme.textSecondary, marginTop: 14 }]}>CONFIRM PASSWORD</Text>
                <View style={[styles.inputWrapper, { backgroundColor: theme.background, borderColor: theme.border }]}>
                  <MaterialCommunityIcons name="lock-check-outline" size={20} color={theme.muted} style={styles.inputIcon} />
                  <TextInput
                    style={[styles.input, { color: theme.textPrimary }]}
                    placeholder="Re-enter password"
                    placeholderTextColor={theme.muted}
                    value={confirmPassword}
                    onChangeText={setConfirmPassword}
                    secureTextEntry={!showPassword}
                  />
                </View>

                {/* Continue Step 2 Button */}
                <TouchableOpacity
                  style={[styles.submitBtn, { backgroundColor: theme.primary, marginTop: 24 }]}
                  onPress={() => {
                    if (validateStep1()) setStep(2);
                  }}
                  activeOpacity={0.88}
                >
                  <Text style={[styles.submitBtnText, { color: theme.onPrimary }]}>Next: Professional Profile</Text>
                  <MaterialCommunityIcons name="arrow-right" size={20} color={theme.onPrimary} />
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* STEP 2: PROFESSIONAL QUALIFICATIONS */}
          {step === 2 && (
            <View>
              <View style={styles.heroSection}>
                <Text style={[styles.brandTitle, { color: theme.primary }]}>Step 2 of 2</Text>
                <Text style={[styles.welcomeTitle, { color: theme.heading }]}>Coaching Qualifications</Text>
                <Text style={[styles.welcomeSub, { color: theme.textSecondary }]}>
                  Highlight your specialization and experience for gym recruitment and client discovery.
                </Text>
              </View>

              <View style={[styles.formCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                {errorMsg ? (
                  <View style={[styles.errorBox, { backgroundColor: theme.error + '1A', borderColor: theme.error }]}>
                    <MaterialCommunityIcons name="alert-circle-outline" size={20} color={theme.error} />
                    <Text style={[styles.errorText, { color: theme.error }]}>{errorMsg}</Text>
                  </View>
                ) : null}

                {/* Specialization */}
                <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>PRIMARY SPECIALIZATION</Text>
                <View style={[styles.inputWrapper, { backgroundColor: theme.background, borderColor: theme.border }]}>
                  <MaterialCommunityIcons name="trophy-outline" size={20} color={theme.muted} style={styles.inputIcon} />
                  <TextInput
                    style={[styles.input, { color: theme.textPrimary }]}
                    placeholder="e.g. Hypertrophy, Powerlifting & Fat Loss"
                    placeholderTextColor={theme.muted}
                    value={specialization}
                    onChangeText={setSpecialization}
                  />
                </View>

                {/* Experience Years */}
                <Text style={[styles.inputLabel, { color: theme.textSecondary, marginTop: 14 }]}>EXPERIENCE (YEARS)</Text>
                <View style={[styles.inputWrapper, { backgroundColor: theme.background, borderColor: theme.border }]}>
                  <MaterialCommunityIcons name="star-outline" size={20} color={theme.muted} style={styles.inputIcon} />
                  <TextInput
                    style={[styles.input, { color: theme.textPrimary }]}
                    placeholder="5"
                    placeholderTextColor={theme.muted}
                    value={experience}
                    onChangeText={setExperience}
                    keyboardType="numeric"
                  />
                </View>

                {/* Bio */}
                <Text style={[styles.inputLabel, { color: theme.textSecondary, marginTop: 14 }]}>COACH BIO & PHILOSOPHY</Text>
                <View style={[styles.inputWrapper, { backgroundColor: theme.background, borderColor: theme.border, height: 80, alignItems: 'flex-start', paddingTop: 10 }]}>
                  <TextInput
                    style={[styles.input, { color: theme.textPrimary, textAlignVertical: 'top' }]}
                    placeholder="Describe your coaching philosophy and experience..."
                    placeholderTextColor={theme.muted}
                    value={bio}
                    onChangeText={setBio}
                    multiline
                  />
                </View>

                {/* Legal Consent */}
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

                {/* Final Register Button */}
                <TouchableOpacity
                  style={[styles.submitBtn, { backgroundColor: theme.primary, marginTop: 24 }, loading && { opacity: 0.7 }]}
                  onPress={handleRegister}
                  disabled={loading}
                  activeOpacity={0.88}
                >
                  {loading ? (
                    <ActivityIndicator color={theme.onPrimary} />
                  ) : (
                    <>
                      <Text style={[styles.submitBtnText, { color: theme.onPrimary }]}>Complete Registration</Text>
                      <MaterialCommunityIcons name="check-circle-outline" size={20} color={theme.onPrimary} />
                    </>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* STEP 3: REGISTRATION SUCCESS STATE */}
          {step === 3 && createdUser && (
            <View style={styles.successContainer}>
              <MaterialCommunityIcons name="check-circle" size={72} color={theme.success} />
              <Text style={[styles.successTitle, { color: theme.heading }]}>Coach Profile Created! 🎉</Text>
              <Text style={[styles.successSub, { color: theme.textSecondary }]}>
                Welcome to VyayamAI. Your permanent Trainer ID has been generated server-side and assigned to your account.
              </Text>

              <View style={[styles.idCard, { backgroundColor: theme.surface, borderColor: theme.primary }]}>
                <Text style={[styles.idLabel, { color: theme.textSecondary }]}>YOUR PERMANENT TRAINER ID</Text>
                <Text style={[styles.idValue, { color: theme.primary }]}>{createdUser.member_id}</Text>
                <Text style={[styles.idNote, { color: theme.textSecondary }]}>
                  Share this Trainer ID with your Gym Owner to link your profile to your gym workspace.
                </Text>
              </View>

              <TouchableOpacity
                style={[styles.submitBtn, { backgroundColor: theme.primary, width: '100%' }]}
                onPress={handleStartCoaching}
                activeOpacity={0.88}
              >
                <Text style={[styles.submitBtnText, { color: theme.onPrimary }]}>Enter Trainer Workspace</Text>
                <MaterialCommunityIcons name="arrow-right" size={20} color={theme.onPrimary} />
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: SIZES.padding, paddingTop: 20, flexGrow: 1, justifyContent: 'center' },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  backBtnText: { fontSize: 13, fontWeight: 'bold' },
  stepBadge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, borderWidth: 1 },
  stepBadgeText: { fontSize: 10, fontWeight: 'bold', letterSpacing: 0.5 },
  heroSection: { marginBottom: 24 },
  brandTitle: { fontSize: 12, fontWeight: 'bold', letterSpacing: 1, textTransform: 'uppercase' },
  welcomeTitle: { fontSize: 28, fontWeight: 'bold', marginTop: 4 },
  welcomeSub: { fontSize: 14, lineHeight: 20, marginTop: 6 },
  formCard: { padding: 20, borderRadius: 24, borderWidth: 1, marginBottom: 24 },
  errorBox: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12, borderWidth: 1, marginBottom: 16 },
  errorText: { fontSize: 13, flex: 1, fontWeight: '500' },
  inputLabel: { fontSize: 10, fontWeight: 'bold', letterSpacing: 1 },
  inputWrapper: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 14, height: 52, paddingHorizontal: 14, marginTop: 8 },
  inputIcon: { marginRight: 10 },
  input: { flex: 1, fontSize: 15 },
  eyeBtn: { padding: 6 },
  submitBtn: { height: 52, borderRadius: 14, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 },
  submitBtnText: { fontSize: 16, fontWeight: 'bold' },
  successContainer: { alignItems: 'center', paddingVertical: 30 },
  successTitle: { fontSize: 24, fontWeight: 'bold', marginTop: 16, textAlign: 'center' },
  successSub: { fontSize: 14, lineHeight: 20, textAlign: 'center', marginTop: 8, marginBottom: 24 },
  idCard: { width: '100%', padding: 20, borderRadius: 20, borderWidth: 1.5, alignItems: 'center', marginBottom: 28 },
  idLabel: { fontSize: 10, fontWeight: 'bold', letterSpacing: 1, marginBottom: 4 },
  idValue: { fontSize: 24, fontWeight: 'bold', letterSpacing: 1 },
  idNote: { fontSize: 12, textAlign: 'center', marginTop: 10, lineHeight: 18 },
  legalConsentRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 18 },
  legalConsentText: { flex: 1, fontSize: 12, lineHeight: 18 },
});

export default TrainerRegisterScreen;
