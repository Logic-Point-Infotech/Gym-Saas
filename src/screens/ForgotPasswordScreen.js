// src/screens/ForgotPasswordScreen.js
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
import { forgotPasswordApi } from '../api/authApi';
import theme, { SIZES } from '../constants/theme';

const ForgotPasswordScreen = ({ navigation }) => {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleResetRequest = async () => {
    if (!email || !email.includes('@')) {
      setError('Please enter a valid email address');
      return;
    }

    setLoading(true);
    setError('');
    setMessage('');
    try {
      const res = await forgotPasswordApi(email.trim());
      setMessage(res.message || 'Password reset link sent to your email.');
      setSubmitted(true);
    } catch (err) {
      setError(err.message || 'Failed to request password reset.');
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
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <MaterialCommunityIcons name="arrow-left" size={24} color={theme.primary} />
          <Text style={[styles.backText, { color: theme.primary }]}>Back to Sign In</Text>
        </TouchableOpacity>

        <View style={styles.headerBox}>
          <View style={[styles.iconCircle, { backgroundColor: theme.primary + '1A', borderColor: theme.primary + '33' }]}>
            <MaterialCommunityIcons name="lock-reset" size={36} color={theme.primary} />
          </View>
          <Text style={[styles.header, { color: theme.heading }]}>Forgot Password?</Text>
          <Text style={[styles.subHeader, { color: theme.textSecondary }]}>
            Enter your registered email address and we'll send you instructions to reset your password.
          </Text>
        </View>

        {!submitted ? (
          <View style={styles.form}>
            <Text style={[styles.label, { color: theme.heading }]}>Registered Email</Text>
            <TextInput
              style={[styles.input, { backgroundColor: theme.surface, borderColor: theme.border, color: theme.textPrimary }]}
              placeholder="athlete@macromate.com"
              placeholderTextColor={theme.muted}
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
            />

            {error ? <Text style={[styles.errorText, { color: theme.error }]}>{error}</Text> : null}

            <TouchableOpacity
              style={[styles.button, { backgroundColor: theme.primary }]}
              onPress={handleResetRequest}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color={theme.onPrimary} />
              ) : (
                <Text style={[styles.buttonText, { color: theme.onPrimary }]}>Send Reset Link</Text>
              )}
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.successCard}>
            <MaterialCommunityIcons name="email-check" size={48} color={theme.success} />
            <Text style={[styles.successTitle, { color: theme.heading }]}>Check Your Email</Text>
            <Text style={[styles.successText, { color: theme.textSecondary }]}>{message}</Text>
            <TouchableOpacity
              style={[styles.button, { backgroundColor: theme.primary, marginTop: 24 }]}
              onPress={() => navigation.navigate('ResetPassword', { email })}
            >
              <Text style={[styles.buttonText, { color: theme.onPrimary }]}>Enter Reset Code</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: SIZES.padding, flexGrow: 1, justifyContent: 'center' },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 30 },
  backText: { fontSize: 14, fontWeight: 'bold' },
  headerBox: { alignItems: 'center', marginBottom: 32 },
  iconCircle: { width: 72, height: 72, borderRadius: 24, borderWidth: 1, justifyContent: 'center', alignItems: 'center', marginBottom: 16 },
  header: { fontSize: 28, fontWeight: 'bold' },
  subHeader: { fontSize: 14, textAlign: 'center', marginTop: 8, lineHeight: 20 },
  form: { gap: 16 },
  label: { fontSize: 12, fontWeight: 'bold', textTransform: 'uppercase' },
  input: { height: 54, borderWidth: 1, borderRadius: 12, paddingHorizontal: 16, fontSize: 15 },
  errorText: { fontSize: 14, textAlign: 'center' },
  button: { height: 54, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  buttonText: { fontSize: 16, fontWeight: 'bold' },
  successCard: { padding: 24, borderRadius: 20, alignItems: 'center', backgroundColor: '#1A1A1A', borderWidth: 1, borderColor: '#303030' },
  successTitle: { fontSize: 20, fontWeight: 'bold', marginTop: 12 },
  successText: { fontSize: 14, textAlign: 'center', marginTop: 8, lineHeight: 20 },
});

export default ForgotPasswordScreen;
