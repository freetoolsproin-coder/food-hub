import React, { useState } from 'react';
import { ActivityIndicator, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { request } from './auth';

const digits = (text, max) => text.replace(/\D/g, '').slice(0, max);

// Customer sign in: the mobile number is the user name, with a 6-digit password.
export default function AuthScreen({ onClose, onAuthenticated }) {
  const [mode, setMode] = useState('login'); // login, signup, or change (after a one-time password)
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [pin, setPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirm, setConfirm] = useState('');
  const [shown, setShown] = useState(false);
  const [session, setSession] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    setError('');
    const chosen = mode === 'signup' ? pin : newPin;
    if (mode !== 'login' && chosen !== confirm) { setError('The two passwords do not match'); return; }
    setBusy(true);
    try {
      if (mode === 'change') {
        const { user } = await request('/auth/change-pin', { token: session.token, body: { currentPin: pin, newPin } });
        onAuthenticated({ token: session.token, user });
        return;
      }
      const result = await request(`/auth/${mode}`, { body: { name, mobile, pin, portal: 'customer' } });
      if (result.user.mustChangePin) { setSession(result); setConfirm(''); setMode('change'); } else onAuthenticated(result);
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  const pinInput = (label, value, set) => (
    <View><Text style={styles.label}>{label}</Text>
      <View><TextInput style={[styles.input, styles.pin]} keyboardType="number-pad" secureTextEntry={!shown} maxLength={6} value={value} onChangeText={(x) => set(digits(x, 6))} accessibilityLabel={label} />
        <TouchableOpacity style={styles.eye} onPress={() => setShown(!shown)} accessibilityRole="button" accessibilityLabel={shown ? 'Hide password' : 'Show password'}><Ionicons name={shown ? 'eye-off-outline' : 'eye-outline'} size={22} color="#5b6268" /></TouchableOpacity></View></View>
  );
  return (
    <SafeAreaView style={styles.safe}><ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <TouchableOpacity onPress={onClose} style={styles.back}><Text style={styles.link}>Back to menu</Text></TouchableOpacity>
      <View style={styles.card}>
        <Text style={styles.title}>{mode === 'login' ? 'Sign in to order' : mode === 'signup' ? 'Create your account' : 'Set your own password'}</Text>
        {mode === 'signup' && <><Text style={styles.label}>Your name</Text><TextInput style={styles.input} autoComplete="name" value={name} onChangeText={setName} maxLength={100} /></>}
        {mode !== 'change' && <><Text style={styles.label}>Mobile number</Text><TextInput style={styles.input} keyboardType="phone-pad" autoComplete="tel" value={mobile} onChangeText={setMobile} maxLength={16} /></>}
        {mode !== 'change' && pinInput(mode === 'signup' ? 'Choose a 6-digit password' : '6-digit password', pin, setPin)}
        {mode === 'change' && pinInput('New 6-digit password', newPin, setNewPin)}
        {mode !== 'login' && pinInput('Type the password again', confirm, setConfirm)}
        {!!error && <Text style={styles.error}>{error}</Text>}
        <TouchableOpacity style={[styles.submit, busy && { opacity: 0.6 }]} onPress={submit} disabled={busy}>{busy ? <ActivityIndicator color="white" /> : <Text style={styles.submitText}>{mode === 'login' ? 'Sign in' : mode === 'signup' ? 'Create account' : 'Save password'}</Text>}</TouchableOpacity>
        {mode !== 'change' && <TouchableOpacity style={styles.back} onPress={() => { setMode(mode === 'login' ? 'signup' : 'login'); setError(''); setPin(''); setConfirm(''); }}><Text style={styles.link}>{mode === 'login' ? 'New here? Create an account' : 'Already have an account? Sign in'}</Text></TouchableOpacity>}
        <Text style={styles.help}>Forgot the password? Call the hotel and ask for a reset.</Text>
      </View></ScrollView></SafeAreaView>
  );
}
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f8d21c' }, content: { flexGrow: 1, padding: 18, justifyContent: 'center' }, back: { paddingVertical: 12 }, link: { color: '#8f1d30', fontWeight: '700', fontSize: 15 },
  card: { backgroundColor: 'white', borderRadius: 8, padding: 20 }, title: { color: '#8f1d30', fontSize: 25, fontWeight: '800', marginBottom: 6 }, label: { fontWeight: '700', marginTop: 12, marginBottom: 4, color: '#23272b', fontSize: 15 },
  input: { height: 48, borderWidth: 1, borderColor: '#aab1ab', borderRadius: 6, paddingHorizontal: 12, color: '#23272b', fontSize: 16 }, pin: { letterSpacing: 8, paddingRight: 48 }, eye: { position: 'absolute', right: 4, top: 4, height: 40, width: 40, alignItems: 'center', justifyContent: 'center' },
  submit: { backgroundColor: '#8f1d30', borderRadius: 6, padding: 14, alignItems: 'center', marginTop: 18 }, submitText: { color: 'white', fontWeight: '800', fontSize: 16 }, error: { color: '#8c1d18', backgroundColor: '#fbeae9', padding: 10, marginTop: 12, borderRadius: 6 }, help: { color: '#5b6268', marginTop: 6 },
});
