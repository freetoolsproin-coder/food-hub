import React, { useState } from 'react';
import { Check, Field, Notice } from '../ui.jsx';

export const settingsKeys = ['name', 'cuisine', 'address', 'phone', 'upiId', 'acceptsWallet', 'offer', 'image', 'gstin', 'fssai', 'gstRate', 'pricesIncludeGst', 'fee', 'minOrder', 'prepMinutes', 'tables', 'openTime', 'closeTime', 'billPrefix', 'billFooter', 'acceptingOnline', 'active'];
export function SettingsFields({ v, setV, admin }) {
  const text = (key) => ({ value: v[key] ?? '', onChange: (e) => setV({ ...v, [key]: e.target.value }) });
  const tick = (key) => ({ checked: Boolean(v[key]), onChange: (e) => setV({ ...v, [key]: e.target.checked }) });
  return <>
    <fieldset><legend>Online ordering</legend><Check label="Take online orders" {...tick('acceptingOnline')} />{admin && <Check label="Hotel is active (switch off to stop its logins and hide it from customers)" {...tick('active')} />}{admin && <Check label="Takes money from the shared wallet (only for hotels of the same owner)" {...tick('acceptsWallet')} />}
      <div className="two"><Field label="Opens at"><input type="time" required {...text('openTime')} /></Field><Field label="Closes at"><input type="time" required {...text('closeTime')} /></Field><Field label="Delivery fee (₹)"><input type="number" min="0" required {...text('fee')} /></Field><Field label="Minimum order (₹)"><input type="number" min="0" required {...text('minOrder')} /></Field><Field label="Usual preparation time (minutes)"><input type="number" min="5" max="240" required {...text('prepMinutes')} /></Field><Field label="Number of tables"><input type="number" min="0" max="200" required {...text('tables')} /></Field></div></fieldset>
    <fieldset><legend>Shown on the bill and to customers</legend><div className="two"><Field label="Hotel name"><input required maxLength={80} {...text('name')} /></Field><Field label="Phone"><input type="tel" maxLength={20} {...text('phone')} /></Field></div><Field label="Address"><input maxLength={200} {...text('address')} /></Field><Field label="UPI ID for wallet top-ups" hint="Customers pay this ID, then you confirm the money on the Wallet page."><input maxLength={100} autoCapitalize="none" placeholder="name@bank" {...text('upiId')} /></Field><div className="two"><Field label="Short description"><input maxLength={120} {...text('cuisine')} /></Field><Field label="Offer or branches line"><input maxLength={80} {...text('offer')} /></Field><Field label="Bill number starts with" hint="1 to 5 letters or numbers"><input required maxLength={5} {...text('billPrefix')} /></Field><Field label="Last line on the bill"><input maxLength={100} {...text('billFooter')} /></Field></div></fieldset>
    <fieldset><legend>Tax and licence</legend><div className="two"><Field label="GSTIN" hint="GST is added to bills only when this is filled."><input maxLength={15} {...text('gstin')} /></Field><Field label="GST rate"><select value={v.gstRate} onChange={(e) => setV({ ...v, gstRate: Number(e.target.value) })}><option value={5}>5%</option><option value={18}>18%</option><option value={0}>0%</option></select></Field><Field label="FSSAI licence number"><input maxLength={14} {...text('fssai')} /></Field></div><Check label="Menu prices already include GST" {...tick('pricesIncludeGst')} /></fieldset>
  </>;
}
export default function HotelSettings({ call, hotel, refresh, toast }) {
  const [v, setV] = useState(hotel); const [bad, setBad] = useState(''); const [busy, setBusy] = useState(false);
  async function save(e) {
    e.preventDefault(); setBusy(true); setBad('');
    try { setV(await call('/settings', { method: 'PATCH', body: Object.fromEntries(settingsKeys.filter((k) => !['active', 'acceptsWallet'].includes(k)).map((k) => [k, v[k]])) })); await refresh(); toast.show('Settings saved'); } catch (error) { setBad(error.message); } finally { setBusy(false); }
  }
  return <><header className="page-head"><h1>Settings</h1></header><form className="panel2 settings" onSubmit={save}><SettingsFields v={v} setV={setV} /><Notice>{bad}</Notice><button className="btn" disabled={busy}>Save settings</button></form></>;
}
