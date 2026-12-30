import React, { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { NOTE_MAX, SPECIAL_REQUESTS, addDays, checkCoupon, clock12, computeBill, fromIst, hotelStatus, istDate, withCartLineNote } from '../shared/pricing';
import { cashbackFor } from '../shared/wallet';
import Checkout from './Checkout';
import { confirmCheckoutPayment, payChoices } from '../shared/payment';
import { requestId } from './api';
import { Btn, Card, Chip, Chips, Icon, Input, Line, Notice, Row, Screen, Sheet, Step, Txt, c, money, s } from './ui';

const PAY_ICONS = { Cash: 'cash-outline', UPI: 'phone-portrait-outline', Card: 'card-outline' };
const PayWay = ({ way, on, disabled, onPress }) => <Pressable accessibilityRole="radio" accessibilityState={{ checked: on, disabled }} disabled={disabled} onPress={onPress} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', minHeight: 64, paddingVertical: 10, paddingHorizontal: 14, marginTop: 8, borderWidth: 1.5, borderRadius: 13, borderStyle: way.off ? 'dashed' : 'solid', borderColor: on ? c.maroon : c.border, backgroundColor: on ? c.tint : way.off ? c.bg : '#fff' }}><Icon name={on ? 'radio-button-on' : 'radio-button-off'} color={on ? c.maroon : c.muted} /><Icon name={PAY_ICONS[way.id]} color={way.off ? c.muted : c.maroon} /><View style={{ flex: 1 }}><Txt b tone={way.off ? 'muted' : 'ink'}>{way.title}</Txt><Txt small>{way.detail}</Txt></View></Pressable>;

function slots(hotel) {
  const today = istDate(new Date()); const from = Date.now() + hotel.prepMinutes * 60000; const list = [];
  for (const [date, label] of [[today, 'Today'], [addDays(today, 1), 'Tomorrow']]) for (let m = 0; m < 1440; m += 30) {
    const clock = `${String(Math.floor(m / 60)).padStart(2, '0')}:${m % 60 ? '30' : '00'}`; const at = fromIst(date, clock);
    if (at.getTime() > from && clock >= hotel.openTime && clock <= hotel.closeTime) list.push([at.toISOString(), `${label}, ${clock12(clock)}`]);
  }
  return list;
}

export default function Cart({ app }) {
  const { hotel, lines, change, call, user, options, cart, setCart, emptyCart, checkoutDraft, setCheckoutDraft, setUser, go, open, reload } = app;
  const { type = 'Delivery', address = user?.addresses?.[0]?.text || '', when = '', payBy = 'Cash', useWallet = true } = checkoutDraft;
  const updateDraft = (values) => setCheckoutDraft((draft) => ({ ...draft, ...values }));
  const [picking, setPicking] = useState(false);
  const [wallet, setWallet] = useState(null);
  const [coupons, setCoupons] = useState(null);
  const [refresh, setRefresh] = useState(0);
  const [code, setCode] = useState('');
  const [itemNote, setItemNote] = useState(null);
  const [errors, setErrors] = useState({}); const [problem, setProblem] = useState(''); const [busy, setBusy] = useState(false); const [checkout, setCheckout] = useState(null);
  const id = useRef(requestId());
  const userId = user?.id;
  useEffect(() => {
    if (!userId) return undefined;
    let active = true;
    setCoupons(null);
    call('/wallet').then((data) => { if (active) setWallet({ userId, data }); }).catch(() => {});
    call('/coupons').then(
      (offers) => { if (active) setCoupons({ userId, offers }); },
      (error) => { if (active) setCoupons({ userId, error: error.message }); },
    );
    return () => { active = false; };
  }, [call, userId, refresh]);
  if (!hotel || !lines.length) return <Screen><Txt h1>Your cart</Txt><Txt style={{ marginVertical: 14 }}>Your cart is empty. Add something from the menu.</Txt><Btn title="See the menu" onPress={() => go('Menu')} /></Screen>;
  const patch = (x) => setCart((y) => ({ ...y, ...x }));
  const subtotal = lines.reduce((sum, l) => sum + l.unit * l.qty, 0);
  const couponState = coupons?.userId === userId ? coupons : null;
  const offers = couponState?.offers;
  const coupon = offers?.find((x) => x.code === cart.coupon) || null;
  const isDelivery = type === 'Delivery';
  const couponMessage = !user ? 'Saved. We’ll check this code after you sign in.'
    : couponState?.error || (offers ? checkCoupon(coupon, subtotal, isDelivery).error : 'Checking coupon…');
  const bill = computeBill({ subtotal, hotel, coupon, isDelivery: type === 'Delivery' });
  const has = hotel.acceptsWallet && wallet?.userId === userId ? wallet?.data.total || 0 : 0; const fromWallet = useWallet ? Math.min(has, bill.total) : 0; const rest = Math.round((bill.total - fromWallet) * 100) / 100;
  const back = fromWallet && options ? cashbackFor(fromWallet, bill.total, options.wallet) : 0;
  const choices = payChoices({ type, amount: money(rest), onlinePayment: options?.onlinePayment, upiId: hotel.upiId });
  const choice = choices.find((x) => x.id === payBy && !x.off) || choices[0];
  const online = Boolean(choice.now) && rest > 0;
  const status = hotelStatus(hotel); const later = !status.open && !status.paused; const times = slots(hotel); const slot = when || (later ? times[0]?.[0] : '') || ''; const short = hotel.minOrder - subtotal;
  function apply(value) {
    const wanted = value.trim().toUpperCase();
    if (!wanted || (user && !offers)) return;
    const error = user ? checkCoupon(offers.find((x) => x.code === wanted), subtotal, isDelivery).error : '';
    setErrors({ coupon: error });
    if (!error) { patch({ coupon: wanted }); setCode(''); }
  }
  function saveItemNote() {
    const next = withCartLineNote(cart.lines, itemNote.key, itemNote.note);
    if (!next) { setItemNote({ ...itemNote, error: 'A cart line can have up to 99 of the same item.' }); return; }
    patch({ lines: next });
    setItemNote(null);
  }
  const pay = async () => { const payment = await call('/payments', { body: { purpose: 'order', amount: rest, hotelId: hotel.id } }); return confirmCheckoutPayment(call, payment.id, () => new Promise((onDone, onFail) => { setCheckout({ payment, onDone, onFail, method: choice.id }); }).finally(() => setCheckout(null))); };
  async function place() {
    if (!user) { open('auth'); return; }
    if (cart.coupon && couponMessage) return;
    setProblem(''); setErrors({});
    if (type === 'Delivery' && address.trim().length < 10) { setErrors({ address: 'Enter the full address: house, street and area' }); return; }
    setBusy(true); let paid = null;
    try {
      if (online) paid = await pay();
      const order = await call('/orders', { body: { requestId: id.current, hotelId: hotel.id, type, address, scheduledFor: slot || undefined, payBy: online ? 'Online' : choice.id, paymentId: paid?.id, useWallet: fromWallet > 0, expectedWallet: fromWallet, requests: cart.requests, note: cart.note, couponCode: bill.coupon || undefined, expectedTotal: bill.total, items: lines.map((l) => ({ id: l.food.id, qty: l.qty, addons: l.addons, spice: l.spice, note: l.note })) } });
      if (type === 'Delivery' && !(user.addresses || []).some((a) => a.text === address.trim())) call('/me', { method: 'PATCH', body: { addresses: [{ label: 'Home', text: address.trim() }, ...(user.addresses || [])].slice(0, 5) } }).then((r) => setUser(r.user)).catch(() => {});
      setCart(emptyCart); setCheckoutDraft({}); reload(); go('Orders'); open('order', order.id);
    } catch (e) {
      let text = e.message;
      if (paid) { const kept = await call(`/payments/${paid.id}/keep`, { body: {} }).catch(() => null); text += kept ? ` Your ${money(paid.amount)} is safe in your wallet.` : ` Your ${money(paid.amount)} will show in your wallet within 15 minutes.`; id.current = requestId(); updateDraft({ payBy: 'Cash' }); }
      if (e.fields) setErrors(e.fields);
      setProblem(text); setBusy(false); reload(); setRefresh((n) => n + 1);
    }
  }
  return <Screen><Txt h1>Your cart</Txt>
    <Card>{lines.map((l) => <Row key={l.key} style={{ paddingVertical: 8, borderBottomWidth: 1, borderColor: c.line }}><View style={{ flex: 1 }}><Txt b>{l.food.name}</Txt>{l.detail ? <Txt small>{l.detail}</Txt> : null}<Txt small>{money(l.unit * l.qty)}</Txt><Btn kind="text" title={`${l.note ? 'Edit' : 'Add'} note for ${l.food.name}`} onPress={() => setItemNote({ key: l.key, note: l.note, name: l.food.name })} />{l.food.soldOut && <Txt small tone="bad" b>Sold out. Remove it to continue.</Txt>}</View><Step n={l.qty} name={l.food.name} onLess={() => change(l.key, -1)} onMore={() => change(l.key, 1)} /></Row>)}</Card>
    <Card><Txt h2>How do you want it?</Txt><Chips list={[['Delivery', 'Delivery'], ['Pickup', 'Pickup']]} value={type} onChange={(type) => updateDraft({ type })} />
      {type === 'Delivery' ? <>{user?.addresses?.length > 0 && <View style={s.wrap}>{user.addresses.map((a, i) => <Chip key={i} label={`${a.label}: ${a.text.slice(0, 20)}…`} on={address === a.text} onPress={() => updateDraft({ address: a.text })} />)}</View>}<Input label="Delivery address" error={errors.address} value={address} multiline maxLength={300} autoComplete="street-address" placeholder="House, street, area, landmark" onChangeText={(address) => updateDraft({ address })} /></> : <Txt style={{ marginTop: 8 }}>Collect from {hotel.name}{hotel.address ? `, ${hotel.address}` : ''}.</Txt>}
      <Btn kind="ghost" icon="time-outline" title={slot ? times.find((t) => t[0] === slot)?.[1] || 'Choose a time' : `As soon as possible (${hotel.prepMinutes} to ${hotel.prepMinutes + 10} min)`} onPress={() => setPicking(true)} /></Card>
    <Card><Txt h2>Any special request?</Txt><View style={s.wrap}>{SPECIAL_REQUESTS.map((r) => <Chip key={r} label={r} on={cart.requests.includes(r)} onPress={() => patch({ requests: cart.requests.includes(r) ? cart.requests.filter((x) => x !== r) : [...cart.requests, r] })} />)}</View><Input placeholder="Anything else for the kitchen" value={cart.note} maxLength={300} onChangeText={(note) => patch({ note })} accessibilityLabel="Note for the kitchen" /></Card>
    <Card><Txt h2>Coupon</Txt>{cart.coupon ? <Row style={{ justifyContent: 'space-between' }}><Txt b tone={user && offers && couponMessage ? 'bad' : 'leaf'} style={{ flex: 1 }}>{cart.coupon}{' · '}{couponMessage || `You save ${money(bill.savings)}`}</Txt><Btn kind="text" title="Remove" onPress={() => { patch({ coupon: '' }); setErrors({}); }} /></Row> : <>{offers?.map((x) => { const { error } = checkCoupon(x, subtotal, isDelivery); return <Row key={x.code} style={{ borderBottomWidth: 1, borderColor: c.line }}><View style={{ flex: 1 }}><Txt b>{x.code}</Txt><Txt small>{error || x.description}</Txt></View><Btn kind="text" title="Use" disabled={Boolean(error)} onPress={() => apply(x.code)} /></Row>; })}<Input label="Have another code?" error={errors.coupon} autoCapitalize="characters" value={code} maxLength={20} onChangeText={(value) => { setCode(value); setErrors({}); }} onSubmitEditing={() => apply(code)} />{code.trim() ? <Btn kind="ghost" title="Apply" disabled={Boolean(user) && !offers} onPress={() => apply(code)} /> : null}{!user && <Txt small>Coupon eligibility is checked when you sign in.</Txt>}</>}
    <Notice>{couponState?.error}</Notice>{couponState?.error && <Btn kind="text" title="Retry coupons" onPress={() => setRefresh((n) => n + 1)} />}</Card>
    <Card><Txt h2>{rest > 0 && fromWallet > 0 ? `Pay the other ${money(rest)} by` : 'Pay by'}</Txt>
      {has > 0 && <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: useWallet }} onPress={() => updateDraft({ useWallet: !useWallet })} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', minHeight: 56 }}><Icon name={useWallet ? 'checkbox' : 'square-outline'} color={c.leaf} size={26} /><View style={{ flex: 1 }}><Txt b>Use wallet money</Txt><Txt small>You have {money(has)}{back > 0 ? `. You get ${money(back)} cashback` : ''}</Txt></View></Pressable>}
      {rest > 0 ? <View accessibilityRole="radiogroup">{choices.map((x) => <PayWay key={x.id} way={x} on={choice.id === x.id} disabled={Boolean(x.off) || busy} onPress={() => { updateDraft({ payBy: x.id }); setProblem(''); }} />)}</View> : <Txt small>Paid in full from your wallet.</Txt>}
      <View style={{ marginTop: 14 }}><Line label="Items" value={money(bill.subtotal)} />{bill.discount > 0 && <Line label="Coupon" value={money(-bill.discount)} tone="leaf" />}{type === 'Delivery' && <Line label="Delivery" value={bill.delivery ? money(bill.delivery) : 'Free'} />}{bill.tax > 0 && <Line label={`GST ${bill.gstRate}%`} value={money(bill.tax)} />}{bill.roundOff !== 0 && <Line label="Round off" value={money(bill.roundOff)} />}<Line label="Total" value={money(bill.total)} strong />{fromWallet > 0 && <><Line label="From wallet" value={money(-fromWallet)} tone="leaf" /><Line label="To pay" value={money(rest)} /></>}</View>
      {status.paused && <Notice>{`${hotel.name} has paused online orders. Try again later.`}</Notice>}{later && <Notice info>{`${status.reason}. ${slot ? `Your order is for ${times.find((t) => t[0] === slot)?.[1].toLowerCase()}.` : 'No pickup or delivery times are available.'}`}</Notice>}{short > 0 && <Notice>{`Add items worth ${money(short)} more. The minimum order is ${money(hotel.minOrder)}.`}</Notice>}<Notice>{problem}</Notice>
      <Btn kind="pay" busy={busy} disabled={status.paused || short > 0 || (later && !slot) || lines.some((l) => l.food.soldOut) || Boolean(user && cart.coupon && couponMessage)} title={!user ? 'Sign in to continue' : online ? `Pay ${money(rest)} and order` : `Place order, ${money(bill.total)}`} onPress={place} /><Txt small style={{ marginTop: 8 }}>You can cancel until the hotel accepts the order.</Txt></Card>
    {picking && <Sheet title="When do you want it?" onClose={() => setPicking(false)}>{[...(later ? [] : [['', `As soon as possible (${hotel.prepMinutes} to ${hotel.prepMinutes + 10} min)`]]), ...times].map(([k, l]) => <Btn key={k} kind={slot === k ? 'main' : 'ghost'} title={l} onPress={() => { updateDraft({ when: k }); setPicking(false); }} />)}</Sheet>}
    {itemNote && <Sheet title={`Kitchen note for ${itemNote.name}`} onClose={() => setItemNote(null)}>
      <Input label="Cooking instructions" error={itemNote.error} multiline maxLength={NOTE_MAX} value={itemNote.note} onChangeText={(note) => setItemNote({ ...itemNote, note, error: '' })} placeholder="For example, no onion" />
      <Btn title="Save note" onPress={saveItemNote} />
    </Sheet>}
    {checkout && <Checkout {...checkout} user={user} />}</Screen>;
}
