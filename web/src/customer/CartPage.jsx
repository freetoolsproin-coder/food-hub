import React, { useRef, useState } from 'react';
import { Banknote, CreditCard, Minus, Plus, Smartphone, TicketPercent, Wallet } from 'lucide-react';
import { requestId } from '../auth.js';
import { payOnline } from '../pay.js';
import { cashbackFor } from '../../../shared/wallet.js';
import { payChoices } from '../../../shared/payment.js';
import { getCurrentLocation } from '../location.js';
import { Dialog, Empty, Field, Notice, go, lineDetail, money, plural, useLoad } from '../ui.jsx';
import { NOTE_MAX, SPECIAL_REQUESTS, addDays, checkCoupon, clock12, computeBill, fromIst, hotelStatus, istDate, withCartLineNote } from '../../../shared/pricing.js';

const PAY_ICONS = { Cash: Banknote, UPI: Smartphone, Card: CreditCard };

// Half-hour slots from (now + preparation time) until closing, today and tomorrow.
function slots(hotel) {
  const day = istDate(new Date()); const from = Date.now() + hotel.prepMinutes * 60000; const list = [];
  for (const [date, label] of [[day, 'Today'], [addDays(day, 1), 'Tomorrow']]) for (let m = 0; m < 1440; m += 30) {
    const clock = `${String(Math.floor(m / 60)).padStart(2, '0')}:${m % 60 ? '30' : '00'}`; const at = fromIst(date, clock);
    if (at.getTime() > from && clock >= hotel.openTime && clock <= hotel.closeTime) list.push({ value: at.toISOString(), label: `${label}, ${clock12(clock)}` });
  }
  return list;
}

export default function CartPage({ session, cart, setCart, lines, subtotal, change, hotel, toast, options, checkoutDraft, setCheckoutDraft, onPlaced, onMenuChanged }) {
  const { user, call } = session;
  const coupons = useLoad(async () => user ? { userId: user.id, offers: await call('/coupons') } : null, [user?.id]);
  const wallet = useLoad(() => (user ? call('/wallet') : Promise.resolve(null)), [user?.id]);
  const { type = 'Delivery', address = user?.addresses?.[0]?.text || '', keep = true, when = '', payBy = 'Cash', useWallet = true } = checkoutDraft;
  const updateDraft = (values) => setCheckoutDraft((draft) => ({ ...draft, ...values }));
  const [code, setCode] = useState('');
  const [itemNote, setItemNote] = useState(null);
  const [couponError, setCouponError] = useState(''); const [errors, setErrors] = useState({}); const [problem, setProblem] = useState(''); const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  const id = useRef(requestId());
  const patch = (x) => setCart((c) => ({ ...c, ...x }));
  const offers = coupons.data?.userId === user?.id ? coupons.data?.offers : null;
  const coupon = offers?.find((c) => c.code === cart.coupon) || null;
  const isDelivery = type === 'Delivery';
  const couponMessage = !user ? 'Saved. We’ll check this code after you sign in.'
    : coupons.error || (offers ? checkCoupon(coupon, subtotal, isDelivery).error : 'Checking coupon…');
  const bill = computeBill({ subtotal, hotel, coupon, isDelivery: type === 'Delivery' });
  const has = hotel.acceptsWallet ? wallet.data?.total || 0 : 0;
  const fromWallet = useWallet ? Math.min(has, bill.total) : 0; const rest = Math.round((bill.total - fromWallet) * 100) / 100;
  const back = fromWallet && options ? cashbackFor(fromWallet, bill.total, options.wallet) : 0;
  const choices = payChoices({ type, amount: money(rest), onlinePayment: options?.onlinePayment, upiId: hotel.upiId });
  const choice = choices.find((c) => c.id === payBy && !c.off) || choices[0];
  const online = Boolean(choice.now) && rest > 0;
  const status = hotelStatus(hotel); const times = slots(hotel);
  const later = !status.open && !status.paused;
  const slot = when || (later ? times[0]?.value : '') || '';
  const short = hotel.minOrder - subtotal;

  function apply(value) {
    const wanted = value.trim().toUpperCase();
    if (!wanted || (user && !offers)) return;
    const error = user ? checkCoupon(offers.find((c) => c.code === wanted), subtotal, isDelivery).error : '';
    setCouponError(error);
    if (!error) { patch({ coupon: wanted }); setCode(''); }
  }
  function saveItemNote() {
    const next = withCartLineNote(cart.lines, itemNote.key, itemNote.note);
    if (!next) { setItemNote({ ...itemNote, error: 'A cart line can have up to 99 of the same item.' }); return; }
    patch({ lines: next });
    setItemNote(null);
  }
  async function locate() {
    setLocating(true);
    try { updateDraft({ address: (await getCurrentLocation()).displayName.slice(0, 300) }); setErrors({}); toast.show('Address filled in. Add your house number.'); } catch (error) { toast.fail(error); } finally { setLocating(false); }
  }
  async function place(e) {
    e.preventDefault();
    if (!user) { go('checkout'); return; }
    if (cart.coupon && couponMessage) return;
    setProblem(''); setErrors({});
    if (type === 'Delivery' && address.trim().length < 10) { setErrors({ address: 'Enter the full address: house, street and area' }); return; }
    setBusy(true);
    let paid = null;
    try {
      if (online) paid = await payOnline({ call, user, purpose: 'order', amount: rest, hotelId: hotel.id, method: choice.id });
      const order = await call('/orders', { body: { requestId: id.current, hotelId: hotel.id, type, address, scheduledFor: slot || undefined, payBy: online ? 'Online' : choice.id, paymentId: paid?.id, useWallet: fromWallet > 0, expectedWallet: fromWallet, requests: cart.requests, note: cart.note, couponCode: bill.coupon || undefined, expectedTotal: bill.total, items: lines.map((l) => ({ id: l.food.id, qty: l.qty, addons: l.addons, spice: l.spice, note: l.note })) } });
      if (type === 'Delivery' && keep && !(user.addresses || []).some((a) => a.text === address.trim())) {
        call('/me', { method: 'PATCH', body: { addresses: [{ label: 'Home', text: address.trim() }, ...(user.addresses || [])].slice(0, 5) } }).then((r) => session.setUser(r.user)).catch(() => {});
      }
      onPlaced(order);
    } catch (error) {
      // The money was taken but the order was not: it is kept in the wallet, never lost.
      if (paid) { const kept = await call(`/payments/${paid.id}/keep`, { body: {} }).catch(() => null); updateDraft({ payBy: 'Cash' }); error.message = `${error.message} ${kept ? `Your ${money(paid.amount)} is safe in your wallet.` : `Your ${money(paid.amount)} will show in your wallet within 15 minutes.`}`; }
      if (error.fields) { setErrors(error.fields); if (error.fields.coupon) setCouponError(error.fields.coupon); } setProblem(error.message); onMenuChanged(); coupons.reload(); wallet.reload(); id.current = paid ? requestId() : id.current; setBusy(false); }
  }

  if (!lines.length) return <div className="cust-page"><h1>Your cart</h1><Empty title="Your cart is empty">Add something from the menu.<br /><button className="btn" onClick={() => go('')}>See the menu</button></Empty></div>;
  return (
    <>
    <form className="cust-page cart" onSubmit={place} noValidate>
      <div>
        <h1>Your cart</h1>
        <section className="panel2"><ul className="lines">{lines.map((l) => <li key={l.key}><button type="button" className="line-name" onClick={() => go(`dish/${l.food.id}`)}><b>{l.food.name}</b><small>{lineDetail({ addons: l.addonList, spice: l.spice, note: l.note }) || money(l.unit)}</small>{l.food.soldOut && <small className="short">Sold out. Remove it to continue.</small>}</button><div className="step"><button type="button" aria-label={`One less ${l.food.name}`} onClick={() => change(l.key, -1)}><Minus size={16} /></button><b>{l.qty}</b><button type="button" aria-label={`One more ${l.food.name}`} onClick={() => change(l.key, 1)}><Plus size={16} /></button></div><b className="amt">{money(l.unit * l.qty)}</b><button type="button" className="text cart-item-note" aria-label={`${l.note ? 'Edit' : 'Add'} kitchen note for ${l.food.name}`} onClick={() => setItemNote({ key: l.key, note: l.note, name: l.food.name })}>{l.note ? 'Edit note' : 'Add note'}</button></li>)}</ul><button type="button" className="text" onClick={() => go('')}>Add more items</button></section>
        <section className="panel2"><h2>Any special request?</h2><div className="chips" role="group" aria-label="Special requests">{SPECIAL_REQUESTS.map((r) => <button type="button" key={r} aria-pressed={cart.requests.includes(r)} onClick={() => patch({ requests: cart.requests.includes(r) ? cart.requests.filter((x) => x !== r) : [...cart.requests, r] })}>{r}</button>)}</div><Field label="Anything else for the kitchen"><textarea rows={2} maxLength={300} value={cart.note} onChange={(e) => patch({ note: e.target.value })} placeholder="For example: pack chutney separately" /></Field><p className="tip">Extra dal, sambar and similar are given free if the hotel can. For a paid extra, add it from the menu.</p></section>
        <section className="panel2"><h2><TicketPercent size={19} /> Coupon</h2>
          {cart.coupon ? <div className={`applied${user && offers && couponMessage ? ' bad' : ''}`}><div><b>{cart.coupon}</b><span>{couponMessage || `You save ${money(bill.savings)}`}</span></div><button type="button" className="text" onClick={() => { patch({ coupon: '' }); setCouponError(''); }}>Remove</button></div> : <>
            <div className="code"><input aria-label="Coupon code" value={code} maxLength={20} placeholder="Coupon code" onChange={(e) => { setCode(e.target.value); setCouponError(''); }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); apply(code); } }} /><button type="button" className="btn ghost" disabled={!code.trim() || (Boolean(user) && !offers)} onClick={() => apply(code)}>Apply</button></div><ul className="offers">{offers?.map((c) => { const { error } = checkCoupon(c, subtotal, isDelivery); return <li key={c.code}><div><b>{c.code}</b><span>{c.description}</span>{error && <small>{error}</small>}</div><button type="button" className="text" disabled={Boolean(error)} onClick={() => apply(c.code)}>Use</button></li>; })}</ul>{!user && <p className="tip">Coupon eligibility is checked when you sign in.</p>}</>}
          <Notice>{couponError || coupons.error}</Notice>{coupons.error && <button type="button" className="text" onClick={coupons.reload}>Retry coupons</button>}</section>
      </div>
      <aside>
        <section className="panel2"><h2>How do you want it?</h2><div className="seg" role="group" aria-label="Delivery or pickup">{['Delivery', 'Pickup'].map((t) => <button type="button" key={t} aria-pressed={type === t} onClick={() => updateDraft({ type: t })}>{t}</button>)}</div>
          {type === 'Delivery' ? <>{user?.addresses?.length > 0 && <div className="chips" role="group" aria-label="Saved addresses">{user.addresses.map((a, i) => <button type="button" key={i} aria-pressed={address === a.text} onClick={() => updateDraft({ address: a.text })}>{a.label}: {a.text.slice(0, 24)}{a.text.length > 24 ? '…' : ''}</button>)}</div>}<Field label="Delivery address" error={errors.address}><textarea rows={3} maxLength={300} autoComplete="street-address" value={address} onChange={(e) => { updateDraft({ address: e.target.value }); setErrors({}); }} placeholder="House, street, area, landmark" /></Field><button type="button" className="text" disabled={locating} onClick={locate}>{locating ? 'Finding your location…' : 'Use my location'}</button><label className="tick"><input type="checkbox" checked={keep} onChange={(e) => updateDraft({ keep: e.target.checked })} /> Save this address</label></> : <p>Collect from {hotel.name}{hotel.address ? `, ${hotel.address}` : ''}.</p>}
          <Field label="When"><select value={slot} onChange={(e) => updateDraft({ when: e.target.value })}>{!later && <option value="">As soon as possible ({hotel.prepMinutes} to {hotel.prepMinutes + 10} min)</option>}{times.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}</select></Field></section>
        <section className="panel2"><h2>{rest > 0 && fromWallet > 0 ? `Pay the other ${money(rest)} by` : 'Pay by'}</h2>
          {has > 0 && <label className="use-wallet"><input type="checkbox" checked={useWallet} onChange={(e) => updateDraft({ useWallet: e.target.checked })} /><Wallet size={22} aria-hidden="true" /><span><b>Use wallet money</b><small>You have {money(has)}{back > 0 && `. You get ${money(back)} cashback on this order`}</small></span></label>}
          {rest > 0 ? <div className="pay-ways" role="radiogroup" aria-label="Pay by">{choices.map((c) => { const Icon = PAY_ICONS[c.id]; return <label key={c.id} className={c.off ? 'off' : ''}><input type="radio" name="pay-by" value={c.id} checked={choice.id === c.id} disabled={c.off || busy} onChange={() => { updateDraft({ payBy: c.id }); setProblem(''); }} /><Icon size={22} aria-hidden="true" /><span><b>{c.title}</b><small>{c.detail}</small></span></label>; })}</div> : <p className="tip">Paid in full from your wallet.</p>}</section>
        <section className="panel2"><div className="sum"><p><span>{plural(lines.reduce((n, l) => n + l.qty, 0), 'item')}</span><b>{money(bill.subtotal)}</b></p>{bill.discount > 0 && <p className="good"><span>Coupon {bill.coupon}</span><b>−{money(bill.discount)}</b></p>}{type === 'Delivery' && <p><span>Delivery</span><b>{bill.delivery ? money(bill.delivery) : 'Free'}</b></p>}{bill.gstRate > 0 && <p><span>GST {bill.gstRate}%{hotel.pricesIncludeGst ? ' (in price)' : ''}</span><b>{money(bill.tax)}</b></p>}{bill.roundOff !== 0 && <p><span>Round off</span><b>{money(bill.roundOff)}</b></p>}<p className="grand"><span>Total</span><b>{money(bill.total)}</b></p>{fromWallet > 0 && <><p className="good"><span>From wallet</span><b>−{money(fromWallet)}</b></p><p><span>To pay</span><b>{money(rest)}</b></p></>}</div>
          {status.paused && <Notice>{hotel.name} has paused online orders. Try again later.</Notice>}{later && <Notice kind="info">{status.reason}. {slot ? `Your order is for ${times.find((t) => t.value === slot)?.label.toLowerCase()}.` : 'No pickup or delivery times are available.'}</Notice>}{short > 0 && <Notice>Add items worth {money(short)} more. The minimum order is {money(hotel.minOrder)}.</Notice>}<Notice>{problem}</Notice>
          <button className="btn pay full" disabled={busy || status.paused || short > 0 || (later && !slot) || lines.some((l) => l.food.soldOut) || Boolean(user && cart.coupon && couponMessage)}>{!user ? 'Sign in to continue' : busy ? (online ? 'Waiting for payment…' : 'Placing order…') : online ? `Pay ${money(rest)} and order` : `Place order, ${money(bill.total)}`}</button><p className="tip">You can cancel until the hotel accepts the order.</p></section>
      </aside>
    </form>
    {itemNote && <Dialog title={`Kitchen note for ${itemNote.name}`} onClose={() => setItemNote(null)}>
      <form onSubmit={(e) => { e.preventDefault(); saveItemNote(); }}>
        <Field label="Cooking instructions" error={itemNote.error}><textarea rows={3} maxLength={NOTE_MAX} value={itemNote.note} onChange={(e) => setItemNote({ ...itemNote, note: e.target.value, error: '' })} placeholder="For example, no onion" /></Field>
        <button className="btn full">Save note</button>
      </form>
    </Dialog>}
    </>
  );
}
