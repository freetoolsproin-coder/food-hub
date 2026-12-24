import React, { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { ChangePin } from '../LoginPage.jsx';
import { Field, Notice, go } from '../ui.jsx';

export default function Account({ session, toast }) {
  const { user } = session;
  const [name, setName] = useState(user.name); const [label, setLabel] = useState('Home'); const [text, setText] = useState(''); const [bad, setBad] = useState(''); const [pin, setPin] = useState(false);
  async function save(body, message) { try { session.setUser((await session.call('/me', { method: 'PATCH', body })).user); toast.show(message); return true; } catch (e) { toast.fail(e); return false; } }
  return <div className="cust-page narrow"><h1>Your account</h1>
    <form className="panel2" onSubmit={(e) => { e.preventDefault(); save({ name }, 'Name saved'); }}><Field label="Mobile number" hint="This is your user name. To change it, ask the hotel."><input value={user.mobile} readOnly /></Field><Field label="Name"><input value={name} maxLength={100} onChange={(e) => setName(e.target.value)} /></Field><button className="btn ghost" disabled={name.trim() === user.name}>Save name</button></form>
    <section className="panel2"><h2>Saved addresses</h2><ul className="addresses">{user.addresses.map((a, i) => <li key={i}><div><b>{a.label}</b><span>{a.text}</span></div><button className="icon" aria-label={`Delete ${a.label} address`} onClick={() => save({ addresses: user.addresses.filter((_, n) => n !== i) }, 'Address deleted')}><Trash2 size={17} /></button></li>)}</ul>
      {user.addresses.length < 5 && <form onSubmit={async (e) => { e.preventDefault(); if (text.trim().length < 10) { setBad('Enter the full address: house, street and area'); return; } setBad(''); if (await save({ addresses: [...user.addresses, { label, text }] }, 'Address saved')) setText(''); }}><div className="chips">{['Home', 'Work', 'Other'].map((l) => <button type="button" key={l} aria-pressed={label === l} onClick={() => setLabel(l)}>{l}</button>)}</div><Field label="New address"><textarea rows={2} maxLength={300} value={text} onChange={(e) => setText(e.target.value)} /></Field><Notice>{bad}</Notice><button className="btn ghost">Save address</button></form>}</section>
    <section className="panel2"><h2>Password</h2>{pin ? <ChangePin token={session.token} user={user} onDone={(u) => { session.setUser(u); setPin(false); toast.show('Password changed'); }} /> : <button className="btn ghost" onClick={() => setPin(true)}>Change password</button>}</section>
    <button className="btn ghost" onClick={() => { session.signOut(); go(''); }}>Sign out</button></div>;
}
