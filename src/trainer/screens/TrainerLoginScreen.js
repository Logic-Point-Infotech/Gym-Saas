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
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import theme, { SIZES } from '../../constants/theme';
import { loginUser } from '../../api/authApi';
import { AuthContext } from '../../context/AuthContext';

const TrainerLoginScreen = ({ navigation }) => {
  const { login, selectRole } = useContext(AuthContext);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleLogin = async () => {
    setErrorMsg('');
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail) {
      setErrorMsg('Please enter your email address or Trainer ID.');
      return;
    }
    if (!password) {
      setErrorMsg('Please enter your password.');
      return;
    }

    setLoading(true);
    try {
      const data = await loginUser(cleanEmail, password, 'trainer');
      if (data && data.token && data.user) {
        await login(data.token, data.user);
      } else {
        setErrorMsg('Authentication failed. Invalid response from server.');
      }
    } catch (err) {
      setErrorMsg(err.message || 'Failed to sign in. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {/* Header Bar */}
          <View style={styles.topRow}>
            <TouchableOpacity style={styles.backBtn} onPress={() => selectRole(null)}>
              <MaterialCommunityIcons name="arrow-left" size={22} color={theme.primary} />
              <Text style={[styles.backBtnText, { color: theme.primary }]}>Portal Selector</Text>
            </TouchableOpacity>
            <View style={[styles.roleBadge, { backgroundColor: theme.primary + '1A', borderColor: theme.primary }]}>
              <MaterialCommunityIcons name="account-tie-hat" size={16} color={theme.primary} />
              <Text style={[styles.roleBadgeText, { color: theme.primary }]}>TRAINER PORTAL</Text>
            </View>
          </View>

          {/* Hero Branding */}
          <View style={styles.heroSection}>
            <Text style={[styles.brandTitle, { color: theme.primary }]}>Vyayamai</Text>
            <Text style={[styles.welcomeTitle, { color: theme.heading }]}>Welcome Back, Coach</Text>
            <Text style={[styles.welcomeSub, { color: theme.textSecondary }]}>
              Sign in to manage assigned gym athletes, publish workout split routines & track client progress.
            </Text>
          </View>

          {/* Form Card */}
          <View style={[styles.formCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            {errorMsg ? (
              <View style={[styles.errorBox, { backgroundColor: theme.error + '1A', borderColor: theme.error }]}>
                <MaterialCommunityIcons name="alert-circle-outline" size={20} color={theme.error} />
                <Text style={[styles.errorText, { color: theme.error }]}>{errorMsg}</Text>
              </View>
            ) : null}

            {/* Email Input */}
            <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>EMAIL ADDRESS OR TRAINER ID</Text>
            <View style={[styles.inputWrapper, { backgroundColor: theme.background, borderColor: theme.border }]}>
              <MaterialCommunityIcons name="email-outline" size={20} color={theme.muted} style={styles.inputIcon} />
              <TextInput
                style={[styles.input, { color: theme.textPrimary }]}
                placeholder="coach@vyayamai.com or VT-2026-T0001"
                placeholderTextColor={theme.muted}
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>

            {/* Password Input */}
            <Text style={[styles.inputLabel, { color: theme.textSecondary, marginTop: 16 }]}>PASSWORD</Text>
            <View style={[styles.inputWrapper, { backgroundColor: theme.background, borderColor: theme.border }]}>
              <MaterialCommunityIcons name="lock-outline" size={20} color={theme.muted} style={styles.inputIcon} />
              <TextInput
                style={[styles.input, { color: theme.textPrimary }]}
                placeholder="Enter your password"
                placeholderTextColor={theme.muted}
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
              />
              <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={styles.eyeBtn}>
                <MaterialCommunityIcons
                  name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                  size={20}
                  color={theme.muted}
                />
              </TouchableOpacity>
            </View>

            {/* Options Row */}
            <View style={styles.optionsRow}>
              <TouchableOpacity
                style={styles.rememberRow}
                onPress={() => setRememberMe(!rememberMe)}
                activeOpacity={0.8}
              >
                <MaterialCommunityIcons
                  name={rememberMe ? 'checkbox-marked' : 'checkbox-blank-outline'}
                  size={20}
                  color={rememberMe ? theme.primary : theme.muted}
                />
                <Text style={[styles.rememberText, { color: theme.textSecondary }]}>Remember Me</Text>
              </TouchableOpacity>

              <TouchableOpacity onPress={() => navigation.navigate('ForgotPassword')}>
                <Text style={[styles.forgotText, { color: theme.primary }]}>Forgot Password?</Text>
              </TouchableOpacity>
            </View>

            {/* Submit Button */}
            <TouchableOpacity
              style={[styles.submitBtn, { backgroundColor: theme.primary }, loading && { opacity: 0.7 }]}
              onPress={handleLogin}
              disabled={loading}
              activeOpacity={0.88}
            >
              {loading ? (
                <ActivityIndicator color={theme.onPrimary} />
              ) : (
                <>
                  <Text style={[styles.submitBtnText, { color: theme.onPrimary }]}>Sign In as Coach</Text>
                  <MaterialCommunityIcons name="arrow-right" size={20} color={theme.onPrimary} />
                </>
              )}
            </TouchableOpacity>
          </View>

          {/* Footer Register Link */}
          <View style={styles.footerRow}>
            <Text style={[styles.footerText, { color: theme.textSecondary }]}>Don't have a Trainer account?</Text>
            <TouchableOpacity onPress={() => navigation.navigate('TrainerRegister')}>
              <Text style={[styles.registerLink, { color: theme.primary }]}> Register Now</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: SIZES.padding, paddingTop: 20, flexGrow: 1, justifyContent: 'center' },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  backBtnText: { fontSize: 13, fontWeight: 'bold' },
  roleBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, borderWidth: 1 },
  roleBadgeText: { fontSize: 10, fontWeight: 'bold', letterSpacing: 0.5 },
  heroSection: { marginBottom: 28 },
  brandTitle: { fontSize: 16, fontWeight: 'bold', letterSpacing: 1, textTransform: 'uppercase' },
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
  optionsRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 16, marginBottom: 24 },
  rememberRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rememberText: { fontSize: 13 },
  forgotText: { fontSize: 13, fontWeight: 'bold' },
  submitBtn: { height: 52, borderRadius: 14, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 },
  submitBtnText: { fontSize: 16, fontWeight: 'bold' },
  footerRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 4 },
  footerText: { fontSize: 14 },
  registerLink: { fontSize: 14, fontWeight: 'bold' },
});

export default TrainerLoginScreen;
