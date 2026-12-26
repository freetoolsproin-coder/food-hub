// Colours, text and the small pieces every screen uses. Touch areas are at least 48 high.
import Ionicons from '@expo/vector-icons/Ionicons';
import React, { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export const c = { maroon: '#8f1d30', deep: '#5a0f1d', yellow: '#f8d21c', leaf: '#1b7a43', ink: '#1f2326', muted: '#5b6268', line: '#dfe3dc', border: '#aab1ab', bg: '#f3f4f1', bad: '#b3261e', tint: '#f9eef0', cream: '#fdf3bf', star: '#b87900' };
export const money = (n) => `${Number(n) < 0 ? '−' : ''}₹${Math.abs(Number(n || 0)).toLocaleString('en-IN', Number(n || 0) % 1 ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : {})}`;
const IST = 5.5 * 3600000; const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const at = (when) => new Date(new Date(when).getTime() + IST);
export const time = (when) => { const d = at(when); const h = d.getUTCHours(); return `${h % 12 || 12}:${String(d.getUTCMinutes()).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
export const day = (when) => { const d = at(when); return `${d.getUTCDate()} ${months[d.getUTCMonth()]}`; };
export const dayTime = (when) => `${day(when)}, ${time(when)}`;
export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export const Txt = ({ h1, h2, b, small, tone, center, style, ...p }) => <Text style={[s.text, small && s.small, b && s.b, h2 && s.h2, h1 && s.h1, tone && { color: c[tone] || tone }, center && { textAlign: 'center' }, style]} {...p} />;
export const Row = ({ style, ...p }) => <View style={[s.row, style]} {...p} />;
export const Card = ({ style, ...p }) => <View style={[s.card, style]} {...p} />;
export const Icon = ({ name, size = 22, color = c.ink }) => <Ionicons name={name} size={size} color={color} />;

export function Btn({ title, onPress, kind = 'main', busy, disabled, icon, style }) {
  const plain = kind === 'ghost' || kind === 'text';
  const color = kind === 'danger' && plain ? c.bad : plain ? (kind === 'text' ? c.maroon : c.ink) : '#fff';
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled: Boolean(disabled || busy), busy: Boolean(busy) }} disabled={disabled || busy} onPress={onPress} android_ripple={{ color: plain ? '#00000014' : '#ffffff33' }}
    style={({ pressed }) => [s.btn, s[kind], (disabled || busy) && { opacity: 0.5 }, pressed && { opacity: 0.85 }, style]}>{busy ? <ActivityIndicator color={color} /> : <>{icon && <Icon name={icon} size={19} color={color} />}<Text style={[s.btnText, { color }]}>{title}</Text></>}</Pressable>;
}
export function Input({ label, error, hint, secret, style, ...p }) {
  const [shown, setShown] = useState(!secret); const [focus, setFocus] = useState(false);
  return <View style={{ marginTop: 14 }}>{label && <Txt b style={{ marginBottom: 6 }}>{label}</Txt>}
    <View style={[s.inbox, focus && { borderColor: c.maroon }, error && { borderColor: c.bad }]}><TextInput style={[s.input, style]} placeholderTextColor="#6d756d" secureTextEntry={!shown} accessibilityLabel={label} accessibilityHint={error || hint} autoCorrect={!secret && undefined} onFocus={() => setFocus(true)} onBlur={() => setFocus(false)} {...p} />{secret && <Pressable style={s.eye} accessibilityRole="button" accessibilityLabel={`${shown ? 'Hide' : 'Show'} password`} onPress={() => setShown(!shown)}><Icon name={shown ? 'eye-off-outline' : 'eye-outline'} color={c.muted} /></Pressable>}</View>
    {(error || hint) && <Txt small tone={error ? 'bad' : 'muted'} b={Boolean(error)} style={{ marginTop: 4 }}>{error || hint}</Txt>}</View>;
}
export const Chip = ({ label, on, onPress }) => <Pressable accessibilityRole="button" accessibilityState={{ selected: Boolean(on) }} onPress={onPress} style={[s.chip, on && s.chipOn]}><Txt b={on}>{label}</Txt></Pressable>;
export const Chips = ({ list, value, onChange }) => <View style={s.wrap}>{list.map(([k, l]) => <Chip key={k} label={l} on={value === k} onPress={() => onChange(k)} />)}</View>;
export const Notice = ({ children, info }) => (children ? <View accessibilityLiveRegion="polite" style={[s.notice, info && { backgroundColor: '#fdf6d3' }]}>{typeof children === 'string' ? <Txt style={{ color: info ? c.ink : '#8c1d18' }}>{children}</Txt> : children}</View> : null);
export const Line = ({ label, value, strong, tone }) => <Row style={s.line}><Txt b={strong} tone={tone} style={strong && { fontSize: 18 }}>{label}</Txt><Txt b tone={tone} style={strong && { fontSize: 18 }}>{value}</Txt></Row>;
export const Step = ({ n, name, onLess, onMore }) => <Row style={s.step}><Pressable hitSlop={4} style={s.stepBtn} onPress={onLess} accessibilityRole="button" accessibilityLabel={`One less ${name}`}><Icon name="remove" size={20} color={c.maroon} /></Pressable><Txt b style={{ minWidth: 22, textAlign: 'center' }}>{n}</Txt><Pressable hitSlop={4} style={s.stepBtn} onPress={onMore} accessibilityRole="button" accessibilityLabel={`One more ${name}`}><Icon name="add" size={20} color={c.maroon} /></Pressable></Row>;
const words = ['', 'Bad', 'Not good', 'Okay', 'Good', 'Loved it'];
export const Stars = ({ value, onChange, size = 16, label }) => <Row style={{ gap: 0 }} accessible={!onChange} accessibilityLabel={onChange ? undefined : `${value} of 5 stars`}>{[1, 2, 3, 4, 5].map((n) => { const star = <Icon name={n <= Math.round(value) ? 'star' : 'star-outline'} size={size} color={c.star} />; return onChange ? <Pressable key={n} style={{ padding: 5 }} accessibilityRole="radio" accessibilityState={{ checked: value === n }} accessibilityLabel={`${label}: ${n} of 5, ${words[n]}`} onPress={() => onChange(n)}>{star}</Pressable> : <View key={n}>{star}</View>; })}</Row>;

export const Screen = ({ children, scroll = true, refresh, footer }) => <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>{scroll ? <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" refreshControl={refresh}>{children}</ScrollView> : children}{footer}</KeyboardAvoidingView>;
export function Sheet({ title, onClose, children }) {
  const inset = useSafeAreaInsets();
  return <Modal transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent><KeyboardAvoidingView style={s.shade} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}><Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="Close" /><View style={[s.sheet, { paddingBottom: inset.bottom + 18 }]}><Row style={{ justifyContent: 'space-between' }}><Txt h2 style={{ flex: 1 }}>{title}</Txt><Pressable style={s.eye} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close"><Icon name="close" /></Pressable></Row><ScrollView keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }}>{children}</ScrollView></View></KeyboardAvoidingView></Modal>;
}

export const s = StyleSheet.create({
  text: { fontSize: 16, lineHeight: 23, color: c.ink }, small: { fontSize: 14, lineHeight: 20, color: c.muted }, b: { fontWeight: '700' }, h2: { fontSize: 19, lineHeight: 26, fontWeight: '800' }, h1: { fontSize: 27, lineHeight: 34, fontWeight: '800' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 }, wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }, line: { justifyContent: 'space-between', paddingVertical: 3 },
  card: { backgroundColor: '#fff', borderRadius: 18, borderWidth: 1, borderColor: c.line, padding: 16, marginTop: 12 }, content: { padding: 16, paddingBottom: 40 },
  btn: { minHeight: 50, borderRadius: 13, paddingHorizontal: 18, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', marginTop: 12 }, main: { backgroundColor: c.maroon }, pay: { backgroundColor: c.leaf }, danger: { backgroundColor: c.bad }, ghost: { backgroundColor: '#fff', borderWidth: 1, borderColor: c.border }, plain: {}, btnText: { fontSize: 16, fontWeight: '700' },
  inbox: { flexDirection: 'row', borderWidth: 1.5, borderColor: c.border, borderRadius: 13, backgroundColor: '#fff' }, input: { flex: 1, minHeight: 50, paddingVertical: 12, paddingHorizontal: 14, fontSize: 16, color: c.ink }, eye: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  chip: { minHeight: 44, justifyContent: 'center', borderWidth: 1, borderColor: c.border, borderRadius: 22, backgroundColor: '#fff', paddingHorizontal: 15 }, chipOn: { backgroundColor: c.cream, borderColor: c.ink },
  notice: { backgroundColor: '#fbeae9', borderRadius: 12, padding: 12, marginTop: 12 }, step: { borderWidth: 1, borderColor: c.maroon, borderRadius: 12, backgroundColor: '#fff', gap: 0 }, stepBtn: { width: 40, height: 42, alignItems: 'center', justifyContent: 'center' },
  shade: { flex: 1, backgroundColor: '#15181bb0' }, sheet: { backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 18, maxHeight: '88%' },
});
