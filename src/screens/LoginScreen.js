// src/screens/LoginScreen.js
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
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { loginUser } from '../api/authApi';
import theme, { SIZES } from '../constants/theme';
import { AuthContext } from '../context/AuthContext';

const LoginScreen = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const { login, selectRole } = useContext(AuthContext);
  const [memberId, setMemberId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async () => {
    const cleanId = memberId.trim();
    if (!cleanId || !password) {
      setError('Please enter your Member ID/Email and password');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const data = await loginUser(cleanId, password, 'client');
      await login(data.token, data.user);
    } catch (err) {
      setError(err.message || 'Invalid email/Member ID or password');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: theme.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: Math.max(insets.top, 20), paddingBottom: Math.max(insets.bottom, 20) },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.topRow}>
          <TouchableOpacity style={styles.roleSwitchBtn} onPress={() => selectRole(null)}>
            <MaterialCommunityIcons name="swap-horizontal" size={16} color={theme.primary} />
            <Text style={[styles.roleSwitchText, { color: theme.primary }]}>Change Role</Text>
          </TouchableOpacity>
        </View>

        <Text style={[styles.header, { color: theme.primary }]}>VyayamAI</Text>
        <Text style={[styles.subHeader, { color: theme.textSecondary }]}>Client Portal Sign In</Text>

        <View style={styles.form}>
          <Text style={[styles.label, { color: theme.heading }]}>Member ID or Email</Text>
          <TextInput
            style={[styles.input, { backgroundColor: theme.surface, borderColor: theme.border, color: theme.textPrimary }]}
            placeholder="VM-2026-00001 or client@vyayamai.com"
            placeholderTextColor={theme.muted}
            selectionColor={theme.primary}
            value={memberId}
            onChangeText={setMemberId}
            autoCapitalize="none"
            keyboardType="email-address"
            autoComplete="off"
            importantForAutofill="no"
          />

          <View style={styles.passwordHeader}>
            <Text style={[styles.label, { color: theme.heading }]}>Password</Text>
            <TouchableOpacity onPress={() => navigation.navigate('ForgotPassword')}>
              <Text style={{ color: theme.primary, fontSize: 12, fontWeight: 'bold' }}>Forgot Password?</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.passwordWrapper}>
            <TextInput
              style={[styles.input, { flex: 1, paddingRight: 48, backgroundColor: theme.surface, borderColor: theme.border, color: theme.textPrimary }]}
              placeholder="••••••••"
              placeholderTextColor={theme.muted}
              selectionColor={theme.primary}
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
              autoComplete="off"
              importantForAutofill="no"
            />
            <TouchableOpacity style={styles.eyeIcon} onPress={() => setShowPassword(!showPassword)}>
              <MaterialCommunityIcons name={showPassword ? 'eye-off' : 'eye'} size={22} color={theme.textSecondary} />
            </TouchableOpacity>
          </View>

          {error ? <Text style={[styles.errorText, { color: theme.error }]}>{error}</Text> : null}

          <TouchableOpacity
            style={[styles.button, { backgroundColor: theme.primary }]}
            onPress={handleLogin}
            disabled={loading}
          >
            {loading ? <ActivityIndicator color={theme.onPrimary} /> : <Text style={[styles.buttonText, { color: theme.onPrimary }]}>Sign In</Text>}
          </TouchableOpacity>

          <TouchableOpacity onPress={() => navigation.navigate('Register')} style={styles.footerLink}>
            <Text style={[styles.linkText, { color: theme.textSecondary }]}>
              Don't have an account? <Text style={{ color: theme.primary, fontWeight: 'bold' }}>Register Here</Text>
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: SIZES.padding, flexGrow: 1, justifyContent: 'center' },
  topRow: { alignItems: 'flex-start', marginBottom: 20 },
  roleSwitchBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, backgroundColor: 'rgba(232, 232, 64, 0.12)', borderWidth: 1, borderColor: 'rgba(232, 232, 64, 0.3)' },
  roleSwitchText: { fontSize: 12, fontWeight: 'bold' },
  header: { fontSize: 36, fontWeight: 'bold' },
  subHeader: { fontSize: 16, marginBottom: 36 },
  form: { gap: 16 },
  label: { fontSize: 11, fontWeight: 'bold', textTransform: 'uppercase' },
  passwordHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 },
  passwordWrapper: { flexDirection: 'row', alignItems: 'center' },
  input: { height: 54, borderWidth: 1, borderRadius: 12, paddingHorizontal: 16, fontSize: 15 },
  eyeIcon: { position: 'absolute', right: 16 },
  errorText: { fontSize: 14, textAlign: 'center' },
  button: { height: 54, borderRadius: 12, justifyContent: 'center', alignItems: 'center', marginTop: 12 },
  buttonText: { fontSize: 18, fontWeight: 'bold' },
  footerLink: { marginTop: 20, alignItems: 'center' },
  linkText: { fontSize: 14 },
});

export default LoginScreen;
