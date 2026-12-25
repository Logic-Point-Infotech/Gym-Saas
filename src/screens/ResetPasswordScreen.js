// src/screens/ResetPasswordScreen.js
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
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { resetPasswordApi } from '../api/authApi';
import { validateEmail, validatePassword } from '../utils/helpers';
import theme, { SIZES } from '../constants/theme';

const ResetPasswordScreen = ({ route, navigation }) => {
  const [email, setEmail] = useState(route.params?.email || '');
  const [token, setToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const handleResetPassword = async () => {
    const cleanEmail = email.trim().toLowerCase();
    const cleanToken = token.trim();

    if (!cleanEmail || !cleanToken || !newPassword || !confirmPassword) {
      setError('Please fill in your email, 6-digit reset code, and new password.');
      return;
    }

    if (!validateEmail(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    const pwdError = validatePassword(newPassword);
    if (pwdError) {
      setError(pwdError);
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    setError('');
    setMessage('');
    try {
      const res = await resetPasswordApi(cleanEmail, cleanToken, newPassword);
      setMessage(res.message || 'Password reset successfully!');
      setTimeout(() => {
        navigation.navigate('Login');
      }, 2000);
    } catch (err) {
      setError(err.message || 'Failed to reset password');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: theme.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView contentContainerStyle={styles.content}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.navigate('Login')}>
          <MaterialCommunityIcons name="arrow-left" size={24} color={theme.primary} />
          <Text style={[styles.backText, { color: theme.primary }]}>Back to Login</Text>
        </TouchableOpacity>

        <Text style={[styles.header, { color: theme.primary }]}>Reset Password</Text>
        <Text style={[styles.subHeader, { color: theme.textSecondary }]}>Create a strong new password for your account</Text>

        <View style={styles.form}>
          <Text style={[styles.label, { color: theme.heading }]}>Email Address</Text>
          <TextInput
            style={[styles.input, { backgroundColor: theme.surface, borderColor: theme.border, color: theme.textPrimary }]}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
          />

          <Text style={[styles.label, { color: theme.heading }]}>Reset Code *</Text>
          <TextInput
            style={[styles.input, { backgroundColor: theme.surface, borderColor: theme.border, color: theme.textPrimary }]}
            placeholder="Enter 6-digit code from email"
            placeholderTextColor={theme.muted}
            value={token}
            onChangeText={setToken}
            keyboardType="number-pad"
            autoCapitalize="none"
          />

          <Text style={[styles.label, { color: theme.heading }]}>New Password</Text>
          <View style={styles.passwordWrapper}>
            <TextInput
              style={[styles.input, { flex: 1, backgroundColor: theme.surface, borderColor: theme.border, color: theme.textPrimary }]}
              placeholder="••••••••"
              placeholderTextColor={theme.muted}
              value={newPassword}
              onChangeText={setNewPassword}
              secureTextEntry={!showPassword}
            />
            <TouchableOpacity style={styles.eyeIcon} onPress={() => setShowPassword(!showPassword)}>
              <MaterialCommunityIcons name={showPassword ? 'eye-off' : 'eye'} size={22} color={theme.textSecondary} />
            </TouchableOpacity>
          </View>

          <Text style={[styles.label, { color: theme.heading }]}>Confirm New Password</Text>
          <TextInput
            style={[styles.input, { backgroundColor: theme.surface, borderColor: theme.border, color: theme.textPrimary }]}
            placeholder="••••••••"
            placeholderTextColor={theme.muted}
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            secureTextEntry={!showPassword}
          />

          {error ? <Text style={[styles.errorText, { color: theme.error }]}>{error}</Text> : null}
          {message ? <Text style={[styles.successText, { color: theme.success }]}>{message}</Text> : null}

          <TouchableOpacity
            style={[styles.button, { backgroundColor: theme.primary }]}
            onPress={handleResetPassword}
            disabled={loading}
          >
            {loading ? <ActivityIndicator color={theme.onPrimary} /> : <Text style={[styles.buttonText, { color: theme.onPrimary }]}>Update Password</Text>}
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: SIZES.padding, flexGrow: 1, justifyContent: 'center' },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 24 },
  backText: { fontSize: 14, fontWeight: 'bold' },
  header: { fontSize: 32, fontWeight: 'bold' },
  subHeader: { fontSize: 15, marginBottom: 32 },
  form: { gap: 16 },
  label: { fontSize: 11, fontWeight: 'bold', textTransform: 'uppercase' },
  input: { height: 52, borderWidth: 1, borderRadius: 12, paddingHorizontal: 16, fontSize: 15 },
  passwordWrapper: { flexDirection: 'row', alignItems: 'center' },
  eyeIcon: { position: 'absolute', right: 16 },
  errorText: { fontSize: 14, textAlign: 'center' },
  successText: { fontSize: 14, textAlign: 'center', fontWeight: 'bold' },
  button: { height: 54, borderRadius: 12, justifyContent: 'center', alignItems: 'center', marginTop: 16 },
  buttonText: { fontSize: 16, fontWeight: 'bold' },
});

export default ResetPasswordScreen;
