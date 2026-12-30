import React, { useRef, useState } from 'react';
import { Image, Linking, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { ENTRY_NAMES, topUpOffer, upiLink, validateUtr } from '../shared/wallet';
import Checkout from './Checkout';
import { useFresh } from './Orders';
import { request, requestId } from './api';
import { confirmCheckoutPayment, loadUpiQr } from '../shared/payment';
import { Btn, Card, Chips, Input, Notice, Row, Screen, Sheet, Txt, c, day, dayTime, money, plural } from './ui';

export default function Wallet({ app }) {
  const { call, user, hotel, toast, open } = app;
  const w = useFresh(() => call('/wallet'), [], 20000);
  const [amount, setAmount] = useState('500'); const [bad, setBad] = useState(''); const [paying, setPaying] = useState(false); const [checkout, setCheckout] = useState(null); const [busy, setBusy] = useState(false); const [show, setShow] = useState('all');
  const d = w.data;
  if (!d) return <Screen><Txt h1>Wallet</Txt><Notice>{w.error}</Notice>{w.error ? <Btn kind="ghost" title="Try again" onPress={w.reload} /> : <Txt>Loading…</Txt>}</Screen>;
  const r = d.rules; const offer = topUpOffer(amount, r, d.standing);
  const picks = [...new Set([...(d.standing.first && r.firstBonus ? [r.firstAmount] : []), ...r.tiers.map((t) => t.amount)])].sort((a, b) => a - b).slice(0, 6);
  const wrong = !/^\d+$/.test(amount) || Number(amount) < r.minTopup || Number(amount) > r.maxTopup ? `Enter ${money(r.minTopup)} to ${money(r.maxTopup)}, in whole rupees` : '';
  async function add(upi = false) {
    if (wrong) { setBad(wrong); return; }
    if (!d.onlinePayment) { setPaying(true); return; }
    setBusy(true);
    try {
      const payment = await call('/payments', { body: { purpose: 'topup', amount: Number(amount), hotelId: hotel.id } });
      const p = await confirmCheckoutPayment(call, payment.id, () => new Promise((onDone, onFail) => { setCheckout({ payment, onDone, onFail, upi }); }).finally(() => setCheckout(null))); toast(`${money(p.amount + p.bonus)} added to your wallet`);
    } catch (e) { toast(e.message); } finally { setBusy(false); w.reload(); }
  }
  const list = d.entries.filter((e) => show === 'all' || (show === 'in' ? e.amount > 0 : e.amount < 0));
  return <Screen refresh={<RefreshControl refreshing={false} onRefresh={w.reload} />}>
    <View style={st.purse}><Txt tone="#fff">You can spend</Txt><Txt tone="#fff" style={st.big}>{money(d.total)}</Txt><Row style={{ flexWrap: 'wrap', gap: 26, marginTop: 10 }}>{[['Your money', money(d.cash)], ['Bonus and cashback', money(d.bonus)], ...(d.expiring[0] ? [['Expires first', `${money(d.expiring[0].amount)} on ${day(d.expiring[0].expiresAt)}`]] : [])].map(([k, x]) => <View key={k}><Txt small tone="#fff">{k}</Txt><Txt b tone="#fff">{x}</Txt></View>)}</Row></View>
    <Notice>{w.error}</Notice>
    <Card><Txt h2>Add money</Txt>{!r.enabled || !hotel?.acceptsWallet ? <Txt>Adding money is switched off right now. You can still spend what you have.</Txt> : <>
      <View style={st.picks}>{picks.map((a) => { const o = topUpOffer(a, r, d.standing); const on = Number(amount) === a; return <Pressable key={a} accessibilityRole="button" accessibilityState={{ selected: on }} style={[st.pick, on && st.pickOn]} onPress={() => { setAmount(String(a)); setBad(''); }}><Txt b style={{ fontSize: 19 }}>{money(a)}</Txt><Txt small b tone="#14653c">{o.bonus ? `Get ${money(o.get)}` : 'No bonus'}</Txt></Pressable>; })}</View>
      <Input label="Or another amount (₹)" keyboardType="number-pad" maxLength={5} value={amount} error={bad} onChangeText={(x) => { setAmount(x.replace(/\D/g, '')); setBad(''); }} />
      {!wrong && <View style={st.gets}><View style={{ flex: 1 }}><Txt b tone="#0f4f2b">You get</Txt>{offer.bonus > 0 && <Txt small tone="#0f4f2b">{offer.why}: {money(offer.bonus)} extra, use within {r.bonusDays} days</Txt>}{offer.capped && <Txt small tone="#0f4f2b">You have reached this month’s bonus limit</Txt>}</View><Txt h2 tone="#0f4f2b">{money(offer.get)}</Txt></View>}
      <Btn kind="pay" busy={busy} title={`Add ${wrong ? 'money' : money(amount)}`} onPress={() => add()} />{d.onlinePayment && <Btn kind="ghost" title="Add money by UPI app or QR" disabled={Boolean(wrong)} busy={busy} onPress={() => add(true)} />}</>}
      {d.pending.map((t) => <Notice info key={t.id}><View><Txt><Txt b>{money(t.amount)} {t.status === 'pending' ? 'waiting. ' : 'not added. '}</Txt>{t.status !== 'pending' ? t.reason : t.method === 'UPI' ? 'The hotel is checking your UPI payment.' : 'Pay the cash at the counter to get it.'}</Txt>{t.status === 'pending' && <Btn kind="text" title="Cancel request" onPress={() => call(`/wallet/topups/${t.id}/withdraw`, { body: {} }).then(w.reload, (e) => toast(e.message))} />}</View></Notice>)}</Card>
    <Card><Txt h2>Your benefits</Txt><Txt><Txt b>{d.level.name} customer. </Txt>{plural(d.standing.orders, 'order')} in the last 30 days.{d.level.extra > 0 ? ` You get ${d.level.extra}% extra on every top-up offer.` : ''}</Txt>{d.level.next && <Txt small>{plural(d.level.need, 'more order')} to reach {d.level.next}: {d.level.next === 'Gold' ? r.goldExtra : r.silverExtra}% extra on top-ups.</Txt>}
      {r.cashbackPercent > 0 && <Txt style={{ marginTop: 8 }}><Txt b>{r.cashbackPercent}% cashback </Txt>when you pay from the wallet, up to {money(r.cashbackMax)}, on orders of {money(r.cashbackMinOrder)} or more.</Txt>}<Txt small style={{ marginTop: 8 }}>Money you add never expires. Bonus and cashback are spent first. Wallet money is for food orders here and cannot be taken out as cash.</Txt></Card>
    <Card><Txt h2>History</Txt><Chips list={[['all', 'All'], ['in', 'Added'], ['out', 'Used']]} value={show} onChange={setShow} />{!list.length && <Txt small style={{ marginTop: 10 }}>Nothing here yet.</Txt>}
      {list.map((e) => <Pressable key={e.id} disabled={!e.orderId} onPress={() => open('order', e.orderId)} style={st.entry}><View style={{ flex: 1 }}><Txt b>{ENTRY_NAMES[e.type]}</Txt><Txt small>{[dayTime(e.createdAt), e.note, e.mode && `by ${e.mode === 'Online' ? 'online payment' : e.mode}`].filter(Boolean).join(', ')}</Txt>{e.amount > 0 && e.expiresAt && <Txt small b tone="ink" style={e.left > 0 && st.until}>{e.left > 0 ? `${money(e.left)} left, use by ${day(e.expiresAt)}` : 'Used or expired'}</Txt>}</View><View style={{ alignItems: 'flex-end' }}><Txt b tone={e.amount > 0 ? 'leaf' : 'ink'}>{e.amount > 0 ? '+' : ''}{money(e.amount)}</Txt><Txt small>Balance {money(e.balance)}</Txt></View></Pressable>)}</Card>
    {paying && <PayHotel {...{ call, hotel, toast, amount: Number(amount) }} onClose={() => setPaying(false)} onDone={() => { setPaying(false); w.reload(); }} />}
    {checkout && <Checkout {...checkout} user={user} />}</Screen>;
}

function PayHotel({ call, hotel, toast, amount, onClose, onDone }) {
  const [method, setMethod] = useState(hotel.upiId ? 'UPI' : 'Cash'); const [utr, setUtr] = useState(''); const [bad, setBad] = useState(''); const [busy, setBusy] = useState(false); const id = useRef(requestId());
  async function send() {
    const problem = method === 'UPI' ? validateUtr(utr) : ''; if (problem) { setBad(problem); return; }
    setBusy(true);
    try { await call('/wallet/topups', { body: { requestId: id.current, amount, method, utr: method === 'UPI' ? utr : undefined, hotelId: hotel.id } }); toast('Sent. The money shows here when the hotel confirms it.'); onDone(); } catch (e) { setBad(e.fields ? Object.values(e.fields)[0] : e.message); setBusy(false); }
  }
  return <Sheet title={`Add ${money(amount)}`} onClose={onClose}>{hotel.upiId ? <Chips list={[['UPI', 'UPI'], ['Cash', 'Cash at the counter']]} value={method} onChange={(m) => { setMethod(m); setBad(''); }} /> : null}
    {method === 'UPI' ? <><ManualQr key={`${hotel.id}/${hotel.upiId}/${amount}`} hotelId={hotel.id} amount={amount} /><Txt style={{ marginTop: 12 }}>1. Pay {money(amount)} to <Txt b selectable>{hotel.upiId}</Txt></Txt><Btn kind="ghost" title="Open my UPI app" onPress={() => Linking.openURL(upiLink(hotel.upiId, hotel.name, amount, 'Wallet')).catch(() => setBad('No UPI app found. Pay the UPI ID above from any phone.'))} /><Txt style={{ marginTop: 12 }}>2. Copy the 12-digit UPI reference number (UTR) from the payment and enter it here.</Txt><Input label="UPI reference number" keyboardType="number-pad" maxLength={12} value={utr} error={bad} onChangeText={(x) => { setUtr(x.replace(/\D/g, '')); setBad(''); }} /></> : <><Txt style={{ marginTop: 12 }}>Pay {money(amount)} in cash at {hotel.name}. The staff find your request by your mobile number and add the money at once.</Txt><Notice>{bad}</Notice></>}
    <Btn busy={busy} title={method === 'UPI' ? 'Submit for verification' : 'Send request'} onPress={send} /></Sheet>;
}
function ManualQr({ hotelId, amount }) {
  const [qr, setQr] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function show() {
    setBusy(true);
    setError('');
    try { setQr(await loadUpiQr(request, hotelId, amount)); }
    catch (problem) { setError(problem.message); }
    finally { setBusy(false); }
  }
  return qr ? <View style={{ alignItems: 'center', paddingVertical: 12 }}>
    <Image source={{ uri: qr.image }} style={{ width: 200, height: 200 }} accessibilityLabel={`Scan to pay ${money(qr.amount)} to ${qr.upiId}`} />
    <Txt small center>Scan with a UPI app and verify {qr.upiId} and {money(qr.amount)}.</Txt>
  </View> : <><Btn kind="ghost" title="Show UPI QR" busy={busy} onPress={show} /><Notice>{error}</Notice></>;
}

const st = StyleSheet.create({
  purse: { backgroundColor: c.deep, borderRadius: 22, padding: 20 }, big: { fontSize: 42, lineHeight: 52, fontWeight: '800' }, picks: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 10 }, pick: { flexGrow: 1, minWidth: '29%', minHeight: 72, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: c.border, borderRadius: 14, backgroundColor: '#fff' }, pickOn: { borderColor: c.maroon, backgroundColor: c.tint },
  gets: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#e6f3ea', borderRadius: 12, padding: 13, marginTop: 12 }, entry: { flexDirection: 'row', gap: 12, paddingVertical: 11, borderTopWidth: 1, borderColor: c.line, marginTop: 6 }, until: { backgroundColor: c.cream, alignSelf: 'flex-start', paddingHorizontal: 8, borderRadius: 7, overflow: 'hidden' },
});
