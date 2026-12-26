import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { SPECIAL_REQUESTS, addDays, checkCoupon, clock12, computeBill, fromIst, hotelStatus, istDate } from '../shared/pricing';
import { cashbackFor } from '../shared/wallet';
import Checkout from './Checkout';
import { request, requestId } from './api';
import { Btn, Card, Chip, Chips, Icon, Input, Line, Notice, Row, Screen, Sheet, Step, Txt, c, money, s } from './ui';

function slots(hotel) {
  const today = istDate(new Date()); const from = Date.now() + hotel.prepMinutes * 60000; const list = [];
  for (const [date, label] of [[today, 'Today'], [addDays(today, 1), 'Tomorrow']]) for (let m = 0; m < 1440; m += 30) {
    const clock = `${String(Math.floor(m / 60)).padStart(2, '0')}:${m % 60 ? '30' : '00'}`; const at = fromIst(date, clock);
    if (at.getTime() > from && clock >= hotel.openTime && clock <= hotel.closeTime) list.push([at.toISOString(), `${label}, ${clock12(clock)}`]);
  }
  return list;
}

export default function Cart({ app }) {
  const { hotel, lines, change, call, user, options, cart, setCart, emptyCart, setUser, go, open, reload } = app;
  const [type, setType] = useState('Delivery'); const [address, setAddress] = useState(user?.addresses?.[0]?.text || ''); const [when, setWhen] = useState(''); const [picking, setPicking] = useState(false);
  const [payBy, setPayBy] = useState('Cash'); const [useWallet, setUseWallet] = useState(true); const [wallet, setWallet] = useState(null); const [coupons, setCoupons] = useState([]); const [code, setCode] = useState('');
  const [errors, setErrors] = useState({}); const [problem, setProblem] = useState(''); const [busy, setBusy] = useState(false); const [checkout, setCheckout] = useState(null);
  const id = useRef(requestId());
  const fresh = useCallback(() => { if (user) { call('/wallet').then(setWallet).catch(() => {}); call('/coupons').then(setCoupons).catch(() => {}); } }, [user?.id]); // eslint-disable-line
  useEffect(() => { fresh(); if (!address && user?.addresses?.[0]) setAddress(user.addresses[0].text); }, [fresh]); // eslint-disable-line
  if (!hotel || !lines.length) return <Screen><Txt h1>Your cart</Txt><Txt style={{ marginVertical: 14 }}>Your cart is empty. Add something from the menu.</Txt><Btn title="See the menu" onPress={() => go('Menu')} /></Screen>;
  const patch = (x) => setCart((y) => ({ ...y, ...x }));
  const subtotal = lines.reduce((sum, l) => sum + l.unit * l.qty, 0);
  const coupon = coupons.find((x) => x.code === cart.coupon) || null;
  const bill = computeBill({ subtotal, hotel, coupon, isDelivery: type === 'Delivery' });
  const has = hotel.acceptsWallet ? wallet?.total || 0 : 0; const fromWallet = useWallet ? Math.min(has, bill.total) : 0; const rest = Math.round((bill.total - fromWallet) * 100) / 100;
  const back = fromWallet && options ? cashbackFor(fromWallet, bill.total, options.wallet) : 0;
  const online = payBy === 'Online' && options?.onlinePayment && rest > 0;
  const status = hotelStatus(hotel); const later = !status.open && !status.paused; const times = slots(hotel); const slot = when || (later ? times[0]?.[0] : '') || ''; const short = hotel.minOrder - subtotal;
  function apply(value) { const wanted = value.trim().toUpperCase(); const { error } = checkCoupon(coupons.find((x) => x.code === wanted), subtotal); setErrors({ coupon: error }); if (!error) { patch({ coupon: wanted }); setCode(''); } }
  const pay = async () => { const payment = await call('/payments', { body: { purpose: 'order', amount: rest, hotelId: hotel.id } }); const answer = await new Promise((onDone, onFail) => { setCheckout({ payment, onDone, onFail }); }).finally(() => setCheckout(null)); return call(`/payments/${payment.id}/confirm`, { body: answer }); };
  async function place() {
    if (!user) { open('auth'); return; }
    setProblem(''); setErrors({});
    if (type === 'Delivery' && address.trim().length < 10) { setErrors({ address: 'Enter the full address: house, street and area' }); return; }
    setBusy(true); let paid = null;
    try {
      if (online) paid = await pay();
      const order = await call('/orders', { body: { requestId: id.current, hotelId: hotel.id, type, address, scheduledFor: slot || undefined, payBy: online ? 'Online' : payBy === 'Online' ? 'Cash' : payBy, paymentId: paid?.id, useWallet: fromWallet > 0, expectedWallet: fromWallet, requests: cart.requests, note: cart.note, couponCode: bill.coupon || undefined, expectedTotal: bill.total, items: lines.map((l) => ({ id: l.food.id, qty: l.qty, addons: l.addons, spice: l.spice, note: l.note })) } });
      if (type === 'Delivery' && !(user.addresses || []).some((a) => a.text === address.trim())) call('/me', { method: 'PATCH', body: { addresses: [{ label: 'Home', text: address.trim() }, ...(user.addresses || [])].slice(0, 5) } }).then((r) => setUser(r.user)).catch(() => {});
      setCart(emptyCart); reload(); go('Orders'); open('order', order.id);
    } catch (e) {
      let text = e.message;
      if (paid) { const kept = await call(`/payments/${paid.id}/keep`, { body: {} }).catch(() => null); text += kept ? ` Your ${money(paid.amount)} is safe in your wallet.` : ` Your ${money(paid.amount)} will show in your wallet within 15 minutes.`; id.current = requestId(); setPayBy('Cash'); }
      if (e.fields) setErrors(e.fields);
      setProblem(text); setBusy(false); reload(); fresh();
    }
  }
  const spot = type === 'Delivery' ? 'on delivery' : 'at the counter';
  return <Screen><Txt h1>Your cart</Txt>
    <Card>{lines.map((l) => <Row key={l.key} style={{ paddingVertical: 8, borderBottomWidth: 1, borderColor: c.line }}><View style={{ flex: 1 }}><Txt b>{l.food.name}</Txt>{l.detail ? <Txt small>{l.detail}</Txt> : null}<Txt small>{money(l.unit * l.qty)}</Txt>{l.food.soldOut && <Txt small tone="bad" b>Sold out. Remove it to continue.</Txt>}</View><Step n={l.qty} name={l.food.name} onLess={() => change(l.key, -1)} onMore={() => change(l.key, 1)} /></Row>)}</Card>
    <Card><Txt h2>How do you want it?</Txt><Chips list={[['Delivery', 'Delivery'], ['Pickup', 'Pickup']]} value={type} onChange={setType} />
      {type === 'Delivery' ? <>{user?.addresses?.length > 0 && <View style={s.wrap}>{user.addresses.map((a, i) => <Chip key={i} label={`${a.label}: ${a.text.slice(0, 20)}…`} on={address === a.text} onPress={() => setAddress(a.text)} />)}</View>}<Input label="Delivery address" error={errors.address} value={address} multiline maxLength={300} autoComplete="street-address" placeholder="House, street, area, landmark" onChangeText={setAddress} /></> : <Txt style={{ marginTop: 8 }}>Collect from {hotel.name}{hotel.address ? `, ${hotel.address}` : ''}.</Txt>}
      <Btn kind="ghost" icon="time-outline" title={slot ? times.find((t) => t[0] === slot)?.[1] || 'Choose a time' : `As soon as possible (${hotel.prepMinutes} to ${hotel.prepMinutes + 10} min)`} onPress={() => setPicking(true)} /></Card>
    <Card><Txt h2>Any special request?</Txt><View style={s.wrap}>{SPECIAL_REQUESTS.map((r) => <Chip key={r} label={r} on={cart.requests.includes(r)} onPress={() => patch({ requests: cart.requests.includes(r) ? cart.requests.filter((x) => x !== r) : [...cart.requests, r] })} />)}</View><Input placeholder="Anything else for the kitchen" value={cart.note} maxLength={300} onChangeText={(note) => patch({ note })} accessibilityLabel="Note for the kitchen" /></Card>
    <Card><Txt h2>Coupon</Txt>{!user ? <Btn kind="text" title="Sign in to use coupons" onPress={() => open('auth')} /> : cart.coupon ? <Row style={{ justifyContent: 'space-between' }}><Txt b tone={bill.coupon ? 'leaf' : 'bad'} style={{ flex: 1 }}>{bill.coupon ? `${cart.coupon}: you save ${money(bill.savings)}` : bill.couponError || 'Checking…'}</Txt><Btn kind="text" title="Remove" onPress={() => patch({ coupon: '' })} /></Row> : <>{coupons.map((x) => { const { error } = checkCoupon(x, subtotal); return <Row key={x.code} style={{ borderBottomWidth: 1, borderColor: c.line }}><View style={{ flex: 1 }}><Txt b>{x.code}</Txt><Txt small>{error || x.description}</Txt></View><Btn kind="text" title="Use" disabled={Boolean(error)} onPress={() => apply(x.code)} /></Row>; })}<Input label="Have another code?" error={errors.coupon} autoCapitalize="characters" value={code} maxLength={20} onChangeText={setCode} onSubmitEditing={() => apply(code)} />{code.trim() ? <Btn kind="ghost" title="Apply" onPress={() => apply(code)} /> : null}</>}</Card>
    <Card><Txt h2>Payment</Txt>
      {has > 0 && <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: useWallet }} onPress={() => setUseWallet(!useWallet)} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', minHeight: 56 }}><Icon name={useWallet ? 'checkbox' : 'square-outline'} color={c.leaf} size={26} /><View style={{ flex: 1 }}><Txt b>Use wallet money</Txt><Txt small>You have {money(has)}{back > 0 ? `. You get ${money(back)} cashback` : ''}</Txt></View></Pressable>}
      {rest > 0 ? <Chips list={[...(options?.onlinePayment ? [['Online', 'Card or UPI now']] : []), ['Cash', `Cash ${spot}`], ['UPI', `UPI ${spot}`]]} value={payBy} onChange={setPayBy} /> : <Txt small>Paid in full from your wallet.</Txt>}
      <View style={{ marginTop: 14 }}><Line label="Items" value={money(bill.subtotal)} />{bill.discount > 0 && <Line label="Coupon" value={money(-bill.discount)} tone="leaf" />}{type === 'Delivery' && <Line label="Delivery" value={bill.delivery ? money(bill.delivery) : 'Free'} />}{bill.tax > 0 && <Line label={`GST ${bill.gstRate}%`} value={money(bill.tax)} />}{bill.roundOff !== 0 && <Line label="Round off" value={money(bill.roundOff)} />}<Line label="Total" value={money(bill.total)} strong />{fromWallet > 0 && <><Line label="From wallet" value={money(-fromWallet)} tone="leaf" /><Line label="To pay" value={money(rest)} /></>}</View>
      {status.paused && <Notice>{`${hotel.name} has paused online orders. Try again later.`}</Notice>}{later && <Notice info>{`${status.reason}. Your order is for ${times.find((t) => t[0] === slot)?.[1].toLowerCase()}.`}</Notice>}{short > 0 && <Notice>{`Add items worth ${money(short)} more. The minimum order is ${money(hotel.minOrder)}.`}</Notice>}<Notice>{problem}</Notice>
      <Btn kind="pay" busy={busy} disabled={status.paused || short > 0 || lines.some((l) => l.food.soldOut)} title={!user ? 'Sign in to order' : online ? `Pay ${money(rest)} and order` : `Place order, ${money(bill.total)}`} onPress={place} /><Txt small style={{ marginTop: 8 }}>You can cancel until the hotel accepts the order.</Txt></Card>
    {picking && <Sheet title="When do you want it?" onClose={() => setPicking(false)}>{[...(later ? [] : [['', `As soon as possible (${hotel.prepMinutes} to ${hotel.prepMinutes + 10} min)`]]), ...times].map(([k, l]) => <Btn key={k} kind={slot === k ? 'main' : 'ghost'} title={l} onPress={() => { setWhen(k); setPicking(false); }} />)}</Sheet>}
    {checkout && <Checkout {...checkout} user={user} />}</Screen>;
}
