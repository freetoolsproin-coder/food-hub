import React, { useCallback, useEffect, useState } from 'react';
import { Linking, RefreshControl, View } from 'react-native';
import { printReceipt } from './print';
import { orderReceiptHtml } from '../shared/receipt';
import { DONE_STATUSES, ONLINE_STEPS } from '../shared/pricing';
import { canPayHotelUpi, dueWord, paidWord } from '../shared/payment';
import { upiLink, validateUtr } from '../shared/wallet';
import ManualQr from './ManualQr';
import { Btn, Card, Icon, Input, Line, Notice, Row, Screen, Stars, Txt, c, dayTime, money, time } from './ui';

// Loads now and every few seconds while the screen is open; keeps the last good data if one try fails.
export function useFresh(load, deps, every) {
  const [data, setData] = useState(null); const [error, setError] = useState('');
  const reload = useCallback(() => load().then((d) => { setData(d); setError(''); }, (e) => setError(e.message)), deps); // eslint-disable-line
  useEffect(() => { reload(); const t = setInterval(reload, every); return () => clearInterval(t); }, [reload, every]);
  return { data, error, reload, setData };
}

export default function Orders({ app }) {
  const { call, open, reorder, go } = app;
  const list = useFresh(() => call('/orders'), [], 15000);
  return <Screen refresh={<RefreshControl refreshing={false} onRefresh={list.reload} />}><Txt h1>My orders</Txt><Notice>{list.error}</Notice>
    {list.data && !list.data.length && <><Txt style={{ marginTop: 12 }}>No orders yet. Your orders and their status will show here.</Txt><Btn title="See the menu" onPress={() => go('Menu')} /></>}
    {list.data?.map((o) => { const done = DONE_STATUSES.includes(o.status); const got = ['Delivered', 'Picked up'].includes(o.status); return <Card key={o.id}><Row style={{ alignItems: 'flex-start', justifyContent: 'space-between' }}><Txt b style={{ flex: 1 }}>{o.items.map((i) => `${i.qty} ${i.name}`).join(', ')}</Txt><Txt b>{money(o.total)}</Txt></Row><Txt small>{dayTime(o.createdAt)}</Txt><Txt b tone={done ? 'ink' : 'leaf'}>{o.status}</Txt>
      <Row><Btn kind="ghost" style={{ flex: 1 }} title={done ? 'Details' : 'Track order'} onPress={() => open('order', o.id)} />{got && !o.rating ? <Btn style={{ flex: 1 }} title="Rate" onPress={() => open('order', o.id)} /> : done && <Btn kind="ghost" style={{ flex: 1 }} title="Order again" onPress={() => reorder(o)} />}</Row></Card>; })}</Screen>;
}

const wording = { Placed: 'Waiting for the hotel to accept', Accepted: 'The hotel has accepted your order', Preparing: 'Your food is being prepared', 'Out for delivery': 'Your food is on the way', 'Ready for pickup': 'Your food is ready to collect', Delivered: 'Delivered. Enjoy your food!', 'Picked up': 'Collected. Enjoy your food!', Cancelled: 'This order was cancelled' };
export function Order({ app, id }) {
  const { call, reorder, toast } = app;
  const order = useFresh(() => call(`/orders/${id}`), [id], 8000);
  const [sure, setSure] = useState(false); const [busy, setBusy] = useState(false); const o = order.data;
  if (!o) return <Screen><Notice>{order.error}</Notice>{!order.error && <Txt>Loading your order…</Txt>}</Screen>;
  const send = async (path, body, message) => { setBusy(true); try { order.setData(await call(`/orders/${id}/${path}`, { body })); setSure(false); toast(message); return true; } catch (e) { toast(e.message); order.reload(); return false; } finally { setBusy(false); } };
  const steps = ONLINE_STEPS[o.type]; const at = steps.indexOf(o.status); const online = o.paid.find((p) => p.mode === 'Online'); const got = ['Delivered', 'Picked up'].includes(o.status); const r = o.refund;
  return <Screen refresh={<RefreshControl refreshing={false} onRefresh={order.reload} />}><Txt small b>Token {o.token}</Txt><Txt h1>{wording[o.status]}</Txt><Notice>{order.error}</Notice>
    {!DONE_STATUSES.includes(o.status) && (o.eta ? <Txt>Around <Txt b>{dayTime(o.eta)}</Txt></Txt> : o.scheduledFor && <Txt>You asked for <Txt b>{dayTime(o.scheduledFor)}</Txt></Txt>)}
    {o.status === 'Cancelled' ? <><Txt>{o.cancelReason}</Txt>{!r && o.upiRef ? <Notice info>{`You told us you paid by UPI, reference ${o.upiRef}. ${o.hotelName} returns this money to you directly. Call the hotel if it does not arrive.`}</Notice> : null}{r && <Notice info><View>{r.wallet > 0 && <Txt>{money(r.wallet)} is back in your wallet.</Txt>}{r.online > 0 && (r.to === 'source' ? <Txt>{money(r.online)} {r.status === 'done' ? 'is on its way to your card or UPI. Banks take 5 to 7 working days.' : 'will go back to your card or UPI. We are sending it to the bank.'}</Txt> : <><Txt>{money(r.online)} you paid online is in your wallet now.</Txt>{r.entryId && <Btn kind="ghost" busy={busy} title="Send to my card or UPI instead" onPress={() => send('refund-to-source', {}, 'Refund is going to your card or UPI')} />}</>)}</View></Notice>}</>
      : <Card>{steps.map((x, i) => { const when = o.timeline.find((t) => t.status === x); return <Row key={x} style={{ minHeight: 42 }}><Icon name={i <= at ? 'checkmark-circle' : 'ellipse-outline'} color={i <= at ? c.leaf : c.border} /><Txt b={i <= at} tone={i <= at ? 'ink' : 'muted'} style={{ flex: 1 }}>{x}</Txt><Txt small>{when ? time(when.at) : ''}</Txt></Row>; })}</Card>}
    {o.hotelPhone ? <Btn kind="ghost" icon="call-outline" title="Call hotel" onPress={() => Linking.openURL(`tel:${o.hotelPhone}`)} /> : null}
    {o.status === 'Placed' && (!sure ? <Btn kind="ghost" title="Cancel order" onPress={() => setSure(true)} /> : <Card>{online ? <><Txt b>Where should the {money(online.amount)} go?</Txt><Btn kind="danger" busy={busy} title="Cancel, refund to wallet now" onPress={() => send('cancel', { refundTo: 'wallet' }, 'Order cancelled')} /><Btn kind="danger" busy={busy} title="Cancel, refund to card or UPI" onPress={() => send('cancel', { refundTo: 'source' }, 'Order cancelled')} /></> : <Btn kind="danger" busy={busy} title="Yes, cancel order" onPress={() => send('cancel', {}, 'Order cancelled')} />}<Btn kind="ghost" title="Keep order" onPress={() => setSure(false)} /></Card>)}
    {o.hotelUpiId && canPayHotelUpi(o) ? <PayHotelUpi o={o} call={call} onSaved={order.setData} toast={toast} /> : null}
    {o.status === 'Placed' && o.payBy === 'UPI' && o.due > 0 && o.hotelUpiId ? <Txt small style={{ marginTop: 8 }}>You can pay {money(o.due)} by UPI here as soon as the hotel accepts.</Txt> : null}
    {got && <Rate key={o.rating?.at || 'new'} o={o} send={send} busy={busy} />}
    <Card><Txt h2>Your order</Txt>{o.items.map((i, n) => <Line key={n} label={`${i.qty} ${i.name}`} value={money(i.price * i.qty)} />)}{o.discount > 0 && <Line label={`Coupon ${o.coupon}`} value={money(-o.discount)} tone="leaf" />}{o.type === 'Delivery' && <Line label="Delivery" value={o.delivery ? money(o.delivery) : 'Free'} />}{o.tax > 0 && <Line label={`GST ${o.gstRate}%`} value={money(o.tax)} />}<Line strong label="Total" value={money(o.total)} />{o.paid.map((p, n) => <Line key={n} label={`Paid ${paidWord(p)}`} value={money(p.amount)} />)}{!DONE_STATUSES.includes(o.status) && o.due > 0 && <Line label={`To pay by ${dueWord(o.payBy)}`} value={money(o.due)} />}{o.cashback > 0 && <Line label="Cashback added to wallet" value={money(o.cashback)} tone="leaf" />}{o.address ? <Txt small style={{ marginTop: 8 }}>Deliver to: {o.address}</Txt> : null}</Card>
    <Btn kind="ghost" icon="print-outline" title="Print order" onPress={() => printReceipt('FoodHub order', orderReceiptHtml(o)).catch(() => toast('Could not open printing. Check your print service.'))} />
    {DONE_STATUSES.includes(o.status) && <Btn title="Order again" onPress={() => reorder(o)} />}</Screen>;
}
// Used while online payment is off: pay the hotel's own UPI ID, then give the reference number.
function PayHotelUpi({ o, call, onSaved, toast }) {
  const [utr, setUtr] = useState(''); const [bad, setBad] = useState(''); const [busy, setBusy] = useState(false); const [again, setAgain] = useState(false);
  if (o.upiRef && !again) return <Card><Txt h2>UPI payment sent</Txt><Txt>The hotel is checking reference <Txt b>{o.upiRef}</Txt> for {money(o.due)}. You do not need to pay again.</Txt><Btn kind="text" title="Correct the reference" onPress={() => { setUtr(o.upiRef); setAgain(true); }} /></Card>;
  async function send() {
    const problem = validateUtr(utr);
    if (problem) { setBad(problem); return; }
    setBusy(true); setBad('');
    try { onSaved(await call(`/orders/${o.id}/upi-paid`, { body: { utr } })); setAgain(false); toast('Sent to the hotel'); } catch (e) { setBad(e.fields?.utr || e.message); } finally { setBusy(false); }
  }
  return <Card><Txt h2>Pay {money(o.due)} by UPI</Txt><Txt style={{ marginTop: 8 }}>1. Pay <Txt b selectable>{o.hotelUpiId}</Txt></Txt>
    <Btn icon="phone-portrait-outline" title="Open my UPI app" onPress={() => Linking.openURL(upiLink(o.hotelUpiId, o.hotelName, o.due, `Token ${o.token}`)).catch(() => setBad('No UPI app found. Pay the UPI ID above from any phone.'))} /><ManualQr key={o.due} hotelId={o.hotelId} amount={o.due} />
    <Txt style={{ marginTop: 12 }}>2. Enter the 12-digit UPI reference number (UTR) shown in your app after paying.</Txt><Input label="UPI reference number" keyboardType="number-pad" maxLength={12} value={utr} error={bad} onChangeText={(x) => { setUtr(x.replace(/\D/g, '')); setBad(''); }} />
    <Btn kind="pay" busy={busy} title="I have paid" onPress={send} /><Txt small style={{ marginTop: 8 }}>You can also pay {o.type === 'Delivery' ? 'when your food arrives' : 'at the counter'}.</Txt></Card>;
}
function Rate({ o, send, busy }) {
  const [editing, setEditing] = useState(!o.rating); const [stars, setStars] = useState(o.rating?.stars || 0); const [comment, setComment] = useState(o.rating?.comment || ''); const [dishes, setDishes] = useState(() => Object.fromEntries((o.rating?.items || []).map((i) => [i.id, i.stars])));
  if (!editing) return <Card><Txt h2>Your rating</Txt><Stars value={o.rating.stars} size={20} />{o.rating.comment ? <Txt>{o.rating.comment}</Txt> : null}{o.rating.items?.map((i) => <Row key={i.id} style={{ justifyContent: 'space-between' }}><Txt>{i.name}</Txt><Stars value={i.stars} /></Row>)}<Btn kind="text" title="Change rating" onPress={() => setEditing(true)} /></Card>;
  return <Card><Txt h2>How was {o.hotelName}?</Txt><Stars value={stars} onChange={setStars} size={34} label="Hotel" />{stars > 0 && <><Txt b style={{ marginTop: 8 }}>Rate the food (optional)</Txt>{[...new Map(o.items.map((i) => [i.id, i.name]))].map(([id, name]) => <Row key={id} style={{ justifyContent: 'space-between' }}><Txt style={{ flex: 1 }}>{name}</Txt><Stars value={dishes[id] || 0} onChange={(n) => setDishes({ ...dishes, [id]: n })} size={24} label={name} /></Row>)}<Input label="Tell the hotel more (optional)" multiline maxLength={300} value={comment} onChangeText={setComment} /><Btn busy={busy} title="Send rating" onPress={() => send('rate', { stars, comment, items: Object.entries(dishes).map(([id, n]) => ({ id, stars: n })) }, 'Thank you for the rating')} /></>}</Card>;
}
