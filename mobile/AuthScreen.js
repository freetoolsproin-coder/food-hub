import React, { useState } from 'react';
import { ActivityIndicator, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { authRequest } from './auth';

const headings = { login: 'Welcome back', signup: 'Create your account', forgot: 'Reset your password', reset: 'Choose a new password' };

export default function AuthScreen({ onClose, onAuthenticated }) {
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [resetToken, setResetToken] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      if (mode === 'signup' || mode === 'login') {
        onAuthenticated(await authRequest(mode, { name, email, password }));
      } else if (mode === 'forgot') {
        const result = await authRequest('forgot-password', { email });
        setResetToken(result.resetToken || '');
        setMessage(result.resetToken
          ? 'Demo reset token generated. Copy it below to reset your password.'
          : result.message);
        setMode('reset');
      } else {
        await authRequest('reset-password', { token: resetToken, password });
        setPassword('');
        setMessage('Password updated. Sign in with your new password.');
        setMode('login');
      }
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  function switchMode(nextMode) {
    setMode(nextMode);
    setError('');
    setMessage('');
    setPassword('');
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <TouchableOpacity onPress={onClose} style={styles.back}><Text style={styles.backText}>← Back</Text></TouchableOpacity>
        <View style={styles.card}>
          <Text style={styles.kicker}>FOODHUB ACCOUNT</Text>
          <Text style={styles.title}>{headings[mode]}</Text>
          <Text style={styles.intro}>Sign in or create an account to place and track your orders.</Text>
          {mode === 'signup' && <TextInput style={styles.input} placeholder="Full name" autoComplete="name" value={name} onChangeText={setName} maxLength={100} />}
          {mode !== 'reset' && <TextInput style={styles.input} placeholder="Email address" autoCapitalize="none" keyboardType="email-address" autoComplete="email" value={email} onChangeText={setEmail} />}
          {mode === 'reset' && <TextInput style={styles.input} placeholder="Demo reset token" autoCapitalize="none" value={resetToken} onChangeText={setResetToken} />}
          {(mode === 'login' || mode === 'signup' || mode === 'reset') && (
            <View style={styles.passwordField}>
              <TextInput style={[styles.input, styles.passwordInput]} placeholder={mode === 'reset' ? 'New password (8+ characters)' : 'Password (8+ characters)'} secureTextEntry={!showPassword} value={password} onChangeText={setPassword} maxLength={128} />
              <TouchableOpacity style={styles.passwordToggle} onPress={() => setShowPassword((visible) => !visible)} accessibilityRole="button" accessibilityLabel={showPassword ? 'Hide password' : 'Show password'} accessibilityState={{ selected: showPassword }}>
                <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={21} color="#81766e" />
              </TouchableOpacity>
            </View>
          )}
          {!!message && <Text style={styles.message}>{message}</Text>}
          {!!error && <Text style={styles.error}>{error}</Text>}
          <TouchableOpacity style={[styles.submit, busy && styles.disabled]} onPress={submit} disabled={busy}>
            {busy ? <ActivityIndicator color="white" /> : <Text style={styles.submitText}>{mode === 'login' ? 'Sign in' : mode === 'signup' ? 'Create account' : mode === 'forgot' ? 'Continue' : 'Reset password'}</Text>}
          </TouchableOpacity>
          <View style={styles.links}>
            {mode === 'login' && <>
              <TouchableOpacity onPress={() => switchMode('signup')}><Text style={styles.link}>Create account</Text></TouchableOpacity>
              <TouchableOpacity onPress={() => switchMode('forgot')}><Text style={styles.link}>Forgot password?</Text></TouchableOpacity>
            </>}
            {mode === 'signup' && <TouchableOpacity onPress={() => switchMode('login')}><Text style={styles.link}>Already registered? Sign in</Text></TouchableOpacity>}
            {(mode === 'forgot' || mode === 'reset') && <TouchableOpacity onPress={() => switchMode('login')}><Text style={styles.link}>Back to sign in</Text></TouchableOpacity>}
          </View>
          {(mode === 'forgot' || mode === 'reset') && <Text style={styles.note}>Demo recovery only; email delivery is not configured.</Text>}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#fffaf5' },
  content: { flexGrow: 1, padding: 18, justifyContent: 'center' },
  back: { paddingVertical: 12 },
  backText: { color: '#fc8019', fontWeight: '700' },
  card: { backgroundColor: 'white', borderRadius: 14, borderWidth: 1, borderColor: '#eee9e3', padding: 20 },
  kicker: { color: '#fc8019', fontWeight: '800', fontSize: 10, letterSpacing: 1.5 },
  title: { color: '#252525', fontSize: 25, fontWeight: '900', marginTop: 10 },
  intro: { color: '#82766e', fontSize: 12, lineHeight: 18, marginVertical: 12 },
  input: { height: 48, borderWidth: 1, borderColor: '#e8e2dc', borderRadius: 8, paddingHorizontal: 12, marginTop: 10, color: '#252525' },
  passwordField: { position: 'relative', marginTop: 10 },
  passwordInput: { marginTop: 0, paddingRight: 48 },
  passwordToggle: { position: 'absolute', right: 6, top: 10, height: 38, width: 38, alignItems: 'center', justifyContent: 'center' },
  submit: { backgroundColor: '#fc8019', borderRadius: 8, padding: 14, alignItems: 'center', marginTop: 15 },
  submitText: { color: 'white', fontWeight: '800' },
  disabled: { opacity: 0.65 },
  links: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 14 },
  link: { color: '#fc8019', fontWeight: '700', fontSize: 11 },
  message: { color: '#18713e', backgroundColor: '#f1fff7', padding: 10, fontSize: 11, lineHeight: 16, marginTop: 10 },
  error: { color: '#b33b27', backgroundColor: '#fff2ef', padding: 10, fontSize: 11, lineHeight: 16, marginTop: 10 },
  note: { color: '#888', fontSize: 10, lineHeight: 15, marginTop: 13 },
});
