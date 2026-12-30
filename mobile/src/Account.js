import React, { useState } from 'react';
import { View } from 'react-native';
import PrinterSettings from './PrinterSettings';
import { validateNewPassword, validateRepeat } from '../shared/validation';
import { Btn, Card, Chips, Input, Notice, Row, Screen, Txt } from './ui';

export default function Account({ app }) {
  const { user, setUser, call, toast, signOut } = app;
  const [name, setName] = useState(user.name); const [email, setEmail] = useState(user.email || ''); const [errors, setErrors] = useState({}); const [label, setLabel] = useState('Home'); const [text, setText] = useState('');
  const [printer, setPrinter] = useState(false);
  const [pw, setPw] = useState(null); const [busy, setBusy] = useState(false); const [sure, setSure] = useState(false);
  async function save(body, message) { setErrors({}); setBusy(true); try { setUser((await call('/me', { method: 'PATCH', body })).user); toast(message); return true; } catch (e) { if (e.fields) setErrors(e.fields); else toast(e.message); return false; } finally { setBusy(false); } }
  async function change() {
    const found = { old: pw.old ? '' : 'Enter the password you use now', next: validateNewPassword(pw.next, user), repeat: validateRepeat(pw.next, pw.repeat) };
    setErrors(found); if (Object.values(found).some(Boolean)) return;
    setBusy(true); try { setUser((await call('/auth/change-password', { body: { currentPassword: pw.old, newPassword: pw.next } })).user); setPw(null); toast('Password changed'); } catch (e) { setErrors({ old: e.fields?.currentPassword || (e.fields ? '' : e.message), next: e.fields?.newPassword }); } finally { setBusy(false); }
  }
  const secret = (key, title) => <Input label={title} secret autoCapitalize="none" maxLength={64} value={pw[key]} error={errors[key]} onChangeText={(x) => { setPw({ ...pw, [key]: x }); setErrors({ ...errors, [key]: '' }); }} />;
  return <Screen><Txt h1>Your account</Txt>
    <Card><Txt small>Mobile number, your user name</Txt><Txt b>{user.mobile}</Txt><Input label="Name" value={name} maxLength={100} error={errors.name} onChangeText={setName} /><Input label="Email (optional)" value={email} error={errors.email} hint="Used to send you a code if you forget your password." keyboardType="email-address" autoCapitalize="none" onChangeText={setEmail} /><Btn kind="ghost" busy={busy} disabled={name.trim() === user.name && email.trim().toLowerCase() === (user.email || '')} title="Save" onPress={() => save({ name, email }, 'Saved')} /></Card>
    <Card><Txt h2>Saved addresses</Txt>{user.addresses.map((a, i) => <Row key={i}><View style={{ flex: 1 }}><Txt b>{a.label}</Txt><Txt small>{a.text}</Txt></View><Btn kind="text" title="Delete" onPress={() => save({ addresses: user.addresses.filter((_, n) => n !== i) }, 'Address deleted')} /></Row>)}{user.addresses.length < 5 && <><Chips list={['Home', 'Work', 'Other'].map((x) => [x, x])} value={label} onChange={setLabel} /><Input label="New address" multiline maxLength={300} value={text} error={errors.address} onChangeText={setText} /><Btn kind="ghost" busy={busy} title="Save address" onPress={async () => { if (text.trim().length < 10) { setErrors({ address: 'Enter the full address: house, street and area' }); return; } if (await save({ addresses: [...user.addresses, { label, text }] }, 'Address saved')) setText(''); }} /></>}</Card>
    <Card><Txt h2>Password and devices</Txt>{pw ? <>{secret('old', 'Current password')}{secret('next', 'New password')}{secret('repeat', 'Repeat new password')}<Btn busy={busy} title="Save new password" onPress={change} /><Btn kind="text" title="Keep my password" onPress={() => setPw(null)} /></> : <><Btn kind="ghost" title="Change password" onPress={() => setPw({ old: '', next: '', repeat: '' })} /><Btn kind="ghost" title="Sign out other devices" onPress={() => call('/auth/logout-others', { body: {} }).then(() => toast('Other devices are signed out'), (e) => toast(e.message))} /></>}</Card>
    <Btn kind="ghost" icon="print-outline" title="NGX printer" onPress={() => setPrinter(true)} />
    {printer && <PrinterSettings onClose={() => setPrinter(false)} />}
    {sure ? <Card><Txt b>Sign out of this phone?</Txt><Btn title="Sign out" onPress={signOut} /><Btn kind="ghost" title="Stay signed in" onPress={() => setSure(false)} /></Card> : <Btn kind="ghost" icon="log-out-outline" title="Sign out" onPress={() => setSure(true)} />}</Screen>;
}
