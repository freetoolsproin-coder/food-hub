import React, { useState } from 'react';
import { ActivityIndicator, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { request } from './auth';

const digits = (text, max) => text.replace(/\D/g, '').slice(0, max);
const HINT = '8-12 characters and numbers';
const pages = {
  login: ['User sign in', 'Sign in'], signup: ['Create your account', 'Create account'], forgot: ['Forgot password?', 'Get a reset code'],
  reset: ['Set a new password', 'Change password'], change: ['Set your own password', 'Save new password'],
};

function Input({ label, error, secret, hidden = secret, ...props }) {
  const [shown, setShown] = useState(!hidden);
  const eye = secret || hidden === false;
  return <View><Text style={styles.label}>{label}</Text>
    <View><TextInput style={[styles.input, eye && styles.withEye, error && styles.bad]} placeholderTextColor="#7d857d" autoCapitalize="none" autoCorrect={false} secureTextEntry={!shown} accessibilityLabel={label} {...props} />
      {eye && <TouchableOpacity style={styles.eye} onPress={() => setShown(!shown)} accessibilityRole="button" accessibilityLabel={`${shown ? 'Hide' : 'Show'} ${label.toLowerCase()}`}><Ionicons name={shown ? 'eye-off-outline' : 'eye-outline'} size={22} color="#5b6268" /></TouchableOpacity>}</View>
    {!!error && <Text style={styles.fieldError}>{error}</Text>}</View>;
}

// User sign in, sign up and forgot password. The server checks every field and names the wrong ones.
export default function AuthScreen({ onClose, onAuthenticated }) {
  const [mode, setMode] = useState('login');
  const [v, setV] = useState({ name: '', mobile: '', email: '', code: '', password: '', newPassword: '', repeat: '' });
  const [errors, setErrors] = useState({});
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [session, setSession] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (key) => (text) => { setV((x) => ({ ...x, [key]: text })); setErrors((x) => ({ ...x, [key]: '' })); setError(''); };
  const show = (next, said = '') => { setMode(next); setNote(said); setErrors({}); setError(''); setV((x) => ({ ...x, code: '', password: next === 'change' ? x.password : '', newPassword: '', repeat: '' })); };
  const input = (key, label, props) => <Input key={`${mode}-${key}`} label={label} value={v[key]} onChangeText={set(key)} error={errors[key]} {...props} />;

  async function submit() {
    setErrors({}); setError('');
    const chosen = mode === 'change' ? v.newPassword : v.password;
    if (['signup', 'reset', 'change'].includes(mode) && chosen !== v.repeat) { setErrors({ repeat: v.repeat ? 'The two passwords do not match' : 'Type the password again' }); return; }
    setBusy(true);
    const who = { mobile: v.mobile, email: v.email, portal: 'customer' };
    try {
      if (mode === 'login') {
        const result = await request('/auth/login', { body: { ...who, password: v.password } });
        if (result.user.mustChangePassword) { setSession(result); show('change'); } else onAuthenticated(result);
      } else if (mode === 'signup') onAuthenticated(await request('/auth/signup', { body: { name: v.name, mobile: v.mobile, email: v.email, password: v.password } }));
      else if (mode === 'forgot') {
        const { mail } = await request('/auth/forgot', { body: who });
        show('reset', mail ? 'If this login has an email, we sent a 6-digit code to it. Otherwise the super admin will call you with one.' : 'Request sent. The super admin will contact you on your registered number with a 6-digit code.');
      } else if (mode === 'reset') { await request('/auth/reset', { body: { ...who, code: v.code, password: v.password } }); show('login', 'Password changed. Sign in with your new password.'); }
      else onAuthenticated({ token: session.token, user: (await request('/auth/change-password', { token: session.token, body: { currentPassword: v.password, newPassword: v.newPassword } })).user });
    } catch (e) { if (e.fields) setErrors(e.fields); else setError(e.message); } finally { setBusy(false); }
  }
  const link = (text, next) => <TouchableOpacity style={styles.back} onPress={() => show(next)}><Text style={styles.link}>{text}</Text></TouchableOpacity>;
  return (
    <SafeAreaView style={styles.safe}><ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <TouchableOpacity onPress={onClose} style={styles.back}><Text style={[styles.link, { color: '#f8d21c' }]}>Back to menu</Text></TouchableOpacity>
      <View style={styles.card}>
        <Text style={styles.title}>{pages[mode][0]}</Text>
        {!!note && <Text style={styles.note}>{note}</Text>}
        {mode === 'signup' && input('name', 'Your name', { autoComplete: 'name', autoCapitalize: 'words', maxLength: 100, placeholder: 'Full name' })}
        {mode !== 'change' && <Input label="Mobile number" hidden={false} value={v.mobile} error={errors.mobile} keyboardType="number-pad" autoComplete="tel" placeholder="10-digit number" onChangeText={(x) => set('mobile')(digits(x.replace(/^\s*\+91/, ''), 10))} />}
        {['login', 'signup', 'forgot'].includes(mode) && input('email', 'Email (optional)', { keyboardType: 'email-address', autoComplete: 'email', placeholder: 'name@example.com' })}
        {mode === 'reset' && input('code', 'Reset code', { keyboardType: 'number-pad', maxLength: 6, placeholder: '6-digit code' })}
        {['login', 'signup', 'reset'].includes(mode) && input('password', mode === 'reset' ? 'New password' : 'Password', { secret: true, maxLength: 12, placeholder: HINT })}
        {mode === 'change' && input('newPassword', 'New password', { secret: true, maxLength: 12, placeholder: HINT })}
        {['signup', 'reset', 'change'].includes(mode) && input('repeat', mode === 'signup' ? 'Repeat password' : 'Repeat new password', { secret: true, maxLength: 12, placeholder: HINT })}
        {!!error && <Text style={styles.error}>{error}</Text>}
        <TouchableOpacity style={[styles.submit, busy && { opacity: 0.6 }]} onPress={submit} disabled={busy}>{busy ? <ActivityIndicator color="white" /> : <Text style={styles.submitText}>{pages[mode][1]}</Text>}</TouchableOpacity>
        {mode === 'login' && <>{link('Forgot password?', 'forgot')}{link('New here? Create an account', 'signup')}</>}
        {mode === 'forgot' && link('I have a code', 'reset')}
        {['signup', 'forgot', 'reset'].includes(mode) && link('Back to sign in', 'login')}
      </View></ScrollView></SafeAreaView>
  );
}
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#5a0f1d' }, content: { flexGrow: 1, padding: 18, justifyContent: 'center' }, back: { paddingVertical: 11 }, link: { color: '#8f1d30', fontWeight: '700', fontSize: 15 },
  card: { backgroundColor: 'white', borderRadius: 22, padding: 22 }, title: { color: '#1f2326', fontSize: 27, fontWeight: '800', marginBottom: 6 }, label: { fontWeight: '700', marginTop: 12, marginBottom: 5, color: '#1f2326', fontSize: 15 },
  input: { height: 52, borderWidth: 1.5, borderColor: '#c6ccc4', borderRadius: 13, paddingHorizontal: 14, color: '#1f2326', fontSize: 16, backgroundColor: '#fafbf9' }, withEye: { paddingRight: 50 }, bad: { borderColor: '#b3261e', backgroundColor: '#fff8f7' }, eye: { position: 'absolute', right: 4, top: 4, height: 44, width: 44, alignItems: 'center', justifyContent: 'center' },
  submit: { backgroundColor: '#8f1d30', borderRadius: 13, padding: 15, alignItems: 'center', marginTop: 18, marginBottom: 4 }, submitText: { color: 'white', fontWeight: '800', fontSize: 16 }, error: { color: '#8c1d18', backgroundColor: '#fbeae9', padding: 11, marginTop: 12, borderRadius: 11 }, fieldError: { color: '#b3261e', fontWeight: '600', marginTop: 4 }, note: { backgroundColor: '#fdf3bf', color: '#1f2326', padding: 11, marginTop: 6, borderRadius: 11 },
});
