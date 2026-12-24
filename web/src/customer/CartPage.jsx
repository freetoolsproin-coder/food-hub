import React, { useEffect, useRef, useState } from 'react';
import { Minus, Plus, TicketPercent } from 'lucide-react';
import { requestId } from '../auth.js';
import { getCurrentLocation } from '../location.js';
import { Empty, Field, Notice, go, lineDetail, money, plural, useLoad } from '../ui.jsx';
import { SPECIAL_REQUESTS, addDays, checkCoupon, clock12, computeBill, fromIst, hotelStatus, istClock, istDate } from '../../../shared/pricing.js';

// Half-hour slots from (now + preparation time) until closing, today and tomorrow.
function slots(hotel) {
  const day = istDate(new Date()); const from = Date.now() + hotel.prepMinutes * 60000; const list = [];
  for (const [date, label] of [[day, 'Today'], [addDays(day, 1), 'Tomorrow']]) for (let m = 0; m < 1440; m += 30) {
    const clock = `${String(Math.floor(m / 60)).padStart(2, '0')}:${m % 60 ? '30' : '00'}`; const at = fromIst(date, clock);
    if (at.getTime() > from && clock >= hotel.openTime && clock <= hotel.closeTime) list.push({ value: at.toISOString(), label: `${label}, ${clock12(clock)}` });
  }
  return list;
}

export default function CartPage({ session, cart, setCart, lines, subtotal, change, hotel, toast, onPlaced, onMenuChanged }) {
  const { user, call } = session;
  const coupons = useLoad(() => (user ? call('/coupons') : Promise.resolve([])), [user?.id]);
  const [type, setType] = useState('Delivery'); const [address, setAddress] = useState(user?.addresses?.[0]?.text || ''); const [keep, setKeep] = useState(true);
  const [when, setWhen] = useState(''); const [payBy, setPayBy] = useState('Cash'); const [code, setCode] = useState('');
  const [couponError, setCouponError] = useState(''); const [errors, setErrors] = useState({}); const [problem, setProblem] = useState(''); const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  const id = useRef(requestId());
  useEffect(() => { if (!address && user?.addresses?.[0]) setAddress(user.addresses[0].text); }, [user?.id]); // eslint-disable-line
  const patch = (x) => setCart((c) => ({ ...c, ...x }));
  const coupon = (coupons.data || []).find((c) => c.code === cart.coupon) || null;
  const bill = computeBill({ subtotal, hotel, coupon, isDelivery: type === 'Delivery' });
  const status = hotelStatus(hotel); const times = slots(hotel);
  const later = !status.open && !status.paused;
  const slot = when || (later ? times[0]?.value : '') || '';
  const short = hotel.minOrder - subtotal;

  function apply(value) {
    const wanted = value.trim().toUpperCase();
    const found = (coupons.data || []).find((c) => c.code === wanted) || null;
    const { error } = checkCoupon(found, subtotal);
    setCouponError(error); if (!error) { patch({ coupon: wanted }); setCode(''); }
  }
  async function locate() {
    setLocating(true);
    try { setAddress((await getCurrentLocation()).displayName.slice(0, 300)); setErrors({}); toast.show('Address filled in. Add your house number.'); } catch (error) { toast.fail(error); } finally { setLocating(false); }
  }
  async function place(e) {
    e.preventDefault();
    if (!user) { go('checkout'); return; }
    setProblem(''); setErrors({});
    if (type === 'Delivery' && address.trim().length < 10) { setErrors({ address: 'Enter the full address: house, street and area' }); return; }
    setBusy(true);
    try {
      const order = await call('/orders', { body: { requestId: id.current, hotelId: hotel.id, type, address, scheduledFor: slot || undefined, payBy, requests: cart.requests, note: cart.note, couponCode: bill.coupon || undefined, expectedTotal: bill.total, items: lines.map((l) => ({ id: l.food.id, qty: l.qty, addons: l.addons, spice: l.spice, note: l.note })) } });
      if (type === 'Delivery' && keep && !(user.addresses || []).some((a) => a.text === address.trim())) {
        call('/me', { method: 'PATCH', body: { addresses: [{ label: 'Home', text: address.trim() }, ...(user.addresses || [])].slice(0, 5) } }).then((r) => session.setUser(r.user)).catch(() => {});
      }
      onPlaced(order);
    } catch (error) { if (error.fields) { setErrors(error.fields); if (error.fields.coupon) setCouponError(error.fields.coupon); } setProblem(error.message); onMenuChanged(); coupons.reload(); setBusy(false); }
  }

  if (!lines.length) return <div className="cust-page"><h1>Your cart</h1><Empty title="Your cart is empty">Add something from the menu.<br /><button className="btn" onClick={() => go('')}>See the menu</button></Empty></div>;
  return (
    <form className="cust-page cart" onSubmit={place} noValidate>
      <div>
        <h1>Your cart</h1>
        <section className="panel2"><ul className="lines">{lines.map((l) => <li key={l.key}><button type="button" className="line-name" onClick={() => go(`dish/${l.food.id}`)}><b>{l.food.name}</b><small>{lineDetail({ addons: l.addonList, spice: l.spice, note: l.note }) || money(l.unit)}</small>{l.food.soldOut && <small className="short">Sold out. Remove it to continue.</small>}</button><div className="step"><button type="button" aria-label={`One less ${l.food.name}`} onClick={() => change(l.key, -1)}><Minus size={16} /></button><b>{l.qty}</b><button type="button" aria-label={`One more ${l.food.name}`} onClick={() => change(l.key, 1)}><Plus size={16} /></button></div><b className="amt">{money(l.unit * l.qty)}</b></li>)}</ul><button type="button" className="text" onClick={() => go('')}>Add more items</button></section>
        <section className="panel2"><h2>Any special request?</h2><div className="chips" role="group" aria-label="Special requests">{SPECIAL_REQUESTS.map((r) => <button type="button" key={r} aria-pressed={cart.requests.includes(r)} onClick={() => patch({ requests: cart.requests.includes(r) ? cart.requests.filter((x) => x !== r) : [...cart.requests, r] })}>{r}</button>)}</div><Field label="Anything else for the kitchen"><textarea rows={2} maxLength={300} value={cart.note} onChange={(e) => patch({ note: e.target.value })} placeholder="For example: pack chutney separately" /></Field><p className="tip">Extra dal, sambar and similar are given free if the hotel can. For a paid extra, add it from the menu.</p></section>
        <section className="panel2"><h2><TicketPercent size={19} /> Coupon</h2>
          {!user ? <p>Sign in to see and use coupons. <button type="button" className="text" onClick={() => go('checkout')}>Sign in</button></p> : cart.coupon ? <div className={`applied${bill.coupon ? '' : ' bad'}`}><div><b>{cart.coupon}</b><span>{bill.coupon ? `You save ${money(bill.savings)}` : bill.couponError || (coupons.loading ? 'Checking…' : 'This coupon code is not valid')}</span></div><button type="button" className="text" onClick={() => patch({ coupon: '' })}>Remove</button></div> : <>
            <div className="code"><input aria-label="Coupon code" value={code} maxLength={20} placeholder="Coupon code" onChange={(e) => { setCode(e.target.value); setCouponError(''); }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); apply(code); } }} /><button type="button" className="btn ghost" disabled={!code.trim()} onClick={() => apply(code)}>Apply</button></div><Notice>{couponError}</Notice>
            <ul className="offers">{coupons.data?.map((c) => { const { error } = checkCoupon(c, subtotal); return <li key={c.code}><div><b>{c.code}</b><span>{c.description}</span>{error && <small>{error}</small>}</div><button type="button" className="text" disabled={Boolean(error)} onClick={() => apply(c.code)}>Use</button></li>; })}</ul></>}</section>
      </div>
      <aside>
        <section className="panel2"><h2>How do you want it?</h2><div className="seg" role="group" aria-label="Delivery or pickup">{['Delivery', 'Pickup'].map((t) => <button type="button" key={t} aria-pressed={type === t} onClick={() => setType(t)}>{t}</button>)}</div>
          {type === 'Delivery' ? <>{user?.addresses?.length > 0 && <div className="chips" role="group" aria-label="Saved addresses">{user.addresses.map((a, i) => <button type="button" key={i} aria-pressed={address === a.text} onClick={() => setAddress(a.text)}>{a.label}: {a.text.slice(0, 24)}{a.text.length > 24 ? '…' : ''}</button>)}</div>}<Field label="Delivery address" error={errors.address}><textarea rows={3} maxLength={300} autoComplete="street-address" value={address} onChange={(e) => { setAddress(e.target.value); setErrors({}); }} placeholder="House, street, area, landmark" /></Field><button type="button" className="text" disabled={locating} onClick={locate}>{locating ? 'Finding your location…' : 'Use my location'}</button><label className="tick"><input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} /> Save this address</label></> : <p>Collect from {hotel.name}{hotel.address ? `, ${hotel.address}` : ''}.</p>}
          <Field label="When"><select value={slot} onChange={(e) => setWhen(e.target.value)}>{!later && <option value="">As soon as possible ({hotel.prepMinutes} to {hotel.prepMinutes + 10} min)</option>}{times.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}</select></Field>
          <p className="label">Pay {type === 'Delivery' ? 'on delivery' : 'at the counter'} by</p><div className="seg" role="group" aria-label="Pay by">{['Cash', 'UPI'].map((m) => <button type="button" key={m} aria-pressed={payBy === m} onClick={() => setPayBy(m)}>{m}</button>)}</div></section>
        <section className="panel2"><div className="sum"><p><span>{plural(lines.reduce((n, l) => n + l.qty, 0), 'item')}</span><b>{money(bill.subtotal)}</b></p>{bill.discount > 0 && <p className="good"><span>Coupon {bill.coupon}</span><b>−{money(bill.discount)}</b></p>}{type === 'Delivery' && <p><span>Delivery</span><b>{bill.delivery ? money(bill.delivery) : 'Free'}</b></p>}{bill.gstRate > 0 && <p><span>GST {bill.gstRate}%{hotel.pricesIncludeGst ? ' (in price)' : ''}</span><b>{money(bill.tax)}</b></p>}{bill.roundOff !== 0 && <p><span>Round off</span><b>{money(bill.roundOff)}</b></p>}<p className="grand"><span>To pay</span><b>{money(bill.total)}</b></p></div>
          {status.paused && <Notice>{hotel.name} has paused online orders. Try again later.</Notice>}{later && <Notice kind="info">{status.reason}. Your order is for {times.find((t) => t.value === slot)?.label.toLowerCase()}.</Notice>}{short > 0 && <Notice>Add items worth {money(short)} more. The minimum order is {money(hotel.minOrder)}.</Notice>}<Notice>{problem}</Notice>
          <button className="btn pay full" disabled={busy || status.paused || short > 0 || lines.some((l) => l.food.soldOut)}>{!user ? 'Sign in to order' : busy ? 'Placing order…' : `Place order, ${money(bill.total)}`}</button><p className="tip">You can cancel until the hotel accepts the order.</p></section>
      </aside>
    </form>
  );
}
