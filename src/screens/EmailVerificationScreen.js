// src/screens/EmailVerificationScreen.js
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
import { verifyEmailApi } from '../api/authApi';
import theme, { SIZES } from '../constants/theme';

const EmailVerificationScreen = ({ route, navigation }) => {
  const email = route.params?.email || 'athlete@macromate.com';
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const handleVerify = async () => {
    if (!code || code.length !== 6) {
      setError('Please enter the 6-digit verification code');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const res = await verifyEmailApi(email, code);
      setMessage(res.message || 'Email verified successfully!');
      setTimeout(() => {
        navigation.navigate('Onboarding');
      }, 1500);
    } catch (err) {
      setError(err.message || 'Verification failed');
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
        <View style={styles.headerBox}>
          <View style={[styles.iconCircle, { backgroundColor: theme.primary + '1A', borderColor: theme.primary + '33' }]}>
            <MaterialCommunityIcons name="email-seal" size={40} color={theme.primary} />
          </View>
          <Text style={[styles.header, { color: theme.heading }]}>Verify Email</Text>
          <Text style={[styles.subHeader, { color: theme.textSecondary }]}>
            We've sent a 6-digit verification code to {'\n'}
            <Text style={{ color: theme.primary, fontWeight: 'bold' }}>{email}</Text>
          </Text>
        </View>

        <View style={styles.form}>
          <Text style={[styles.label, { color: theme.heading }]}>6-Digit Verification Code</Text>
          <TextInput
            style={[styles.input, { backgroundColor: theme.surface, borderColor: theme.border, color: theme.primary }]}
            placeholder="123456"
            placeholderTextColor={theme.muted}
            value={code}
            onChangeText={setCode}
            keyboardType="number-pad"
            maxLength={6}
          />

          {error ? <Text style={[styles.errorText, { color: theme.error }]}>{error}</Text> : null}
          {message ? <Text style={[styles.successText, { color: theme.success }]}>{message}</Text> : null}

          <TouchableOpacity
            style={[styles.button, { backgroundColor: theme.primary }]}
            onPress={handleVerify}
            disabled={loading}
          >
            {loading ? <ActivityIndicator color={theme.onPrimary} /> : <Text style={[styles.buttonText, { color: theme.onPrimary }]}>Verify & Continue</Text>}
          </TouchableOpacity>

          <TouchableOpacity style={styles.resendBtn} onPress={() => setMessage('New verification code sent to your email.')}>
            <Text style={[styles.resendText, { color: theme.textSecondary }]}>
              Didn't receive code? <Text style={{ color: theme.primary, fontWeight: 'bold' }}>Resend Code</Text>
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
  headerBox: { alignItems: 'center', marginBottom: 32 },
  iconCircle: { width: 80, height: 80, borderRadius: 28, borderWidth: 1, justifyContent: 'center', alignItems: 'center', marginBottom: 16 },
  header: { fontSize: 28, fontWeight: 'bold' },
  subHeader: { fontSize: 14, textAlign: 'center', marginTop: 8, lineHeight: 22 },
  form: { gap: 16 },
  label: { fontSize: 11, fontWeight: 'bold', textTransform: 'uppercase', textAlign: 'center' },
  input: { height: 60, borderWidth: 1, borderRadius: 16, paddingHorizontal: 16, fontSize: 24, fontWeight: 'bold', textAlign: 'center', letterSpacing: 8 },
  errorText: { fontSize: 14, textAlign: 'center' },
  successText: { fontSize: 14, textAlign: 'center', fontWeight: 'bold' },
  button: { height: 54, borderRadius: 12, justifyContent: 'center', alignItems: 'center', marginTop: 12 },
  buttonText: { fontSize: 16, fontWeight: 'bold' },
  resendBtn: { marginTop: 16, alignItems: 'center' },
  resendText: { fontSize: 14 },
});

export default EmailVerificationScreen;
