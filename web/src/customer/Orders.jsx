import React, { useState } from 'react';
import { Check, Phone, Printer } from 'lucide-react';
import { Empty, Field, Notice, Stars, dayTime, go, lineDetail, link, money, time, useLoad } from '../ui.jsx';
import { printReceipt } from '../print.js';
import { orderReceiptHtml } from '../../../shared/receipt.js';
import { DONE_STATUSES, ONLINE_STEPS } from '../../../shared/pricing.js';
import { canPayHotelUpi, dueWord, paidWord } from '../../../shared/payment.js';
import { upiLink, validateUtr } from '../../../shared/wallet.js';
import UpiQr from '../UpiQr.jsx';

// How far an order has come, one part for each step.
export function StepBar({ o }) {
  const steps = ONLINE_STEPS[o.type]; const at = steps.indexOf(o.status);
  return <span className="step-bar" role="img" aria-label={`Step ${at + 1} of ${steps.length}: ${o.status}`}>{steps.map((s, i) => <i key={s} className={i < at ? 'done' : i === at ? 'now' : ''} />)}</span>;
}

export default function Orders({ session, onReorder }) {
  const list = useLoad(() => session.call('/orders'), [session.token], 20000);
  const active = list.data?.filter((o) => !DONE_STATUSES.includes(o.status)) || []; const past = list.data?.filter((o) => DONE_STATUSES.includes(o.status)) || [];
  const items = (o) => o.items.map((i) => `${i.qty} ${i.name}`).join(', ');
  return <main className="cust-page"><h1>Orders</h1><Notice>{list.error}</Notice>
    {!list.data && !list.error && <div className="skeleton" aria-label="Loading your orders"><i /><i /></div>}
    {list.data && !list.data.length && <Empty title="No orders yet">Your orders and their status will show here.<br /><button className="btn" onClick={() => go('')}>See the menu</button></Empty>}
    {active.map((o) => <a className="live" key={o.id} href={link(`order/${o.id}`)}><div><b>{o.status === 'Placed' ? 'Waiting for the hotel to accept' : o.status}</b><span>{items(o)}</span><span>Token {o.token}, {money(o.total)}{o.eta ? `, around ${time(o.eta)}` : ''}</span></div><StepBar o={o} /><strong>Track order</strong></a>)}
    {past.length > 0 && <section><h2>Past orders</h2><ul className="order-list">{past.map((o) => <li key={o.id}><div><b>{items(o)}</b><span>{dayTime(o.createdAt)}{o.hotelName ? ` from ${o.hotelName}` : ''}</span></div><span className={`state${o.status === 'Cancelled' ? ' off' : ''}`}>{o.status}</span><b className="n">{money(o.total)}</b><div className="acts"><a className="btn ghost sm" href={link(`order/${o.id}`)}>{o.status !== 'Cancelled' && !o.rating ? 'Rate' : 'Details'}</a><button className="btn ghost sm" onClick={() => onReorder(o)}>Order again</button></div></li>)}</ul></section>}</main>;
}

function Refund({ o, send }) {
  const r = o.refund;
  if (!r && o.upiRef) return <div className="notice info"><p>You told us you paid by UPI, reference {o.upiRef}. {o.hotelName} returns this money to you directly. Call the hotel if it does not arrive.</p></div>;
  if (!r) return o.paid.length ? null : <p className="tip">Nothing was paid, so there is nothing to refund.</p>;
  return <div className="notice info">{r.wallet > 0 && <p><b>{money(r.wallet)}</b> is back in your wallet.</p>}{r.online > 0 && (r.to === 'source' ? <p><b>{money(r.online)}</b> {r.status === 'done' ? 'is on its way to your card or UPI. Banks take 5 to 7 working days.' : 'will go back to your card or UPI. We are sending it to the bank.'}</p> : <><p><b>{money(r.online)}</b> you paid online is in your wallet now.</p>{r.entryId && <button className="text" onClick={() => send('refund-to-source', {}, 'Refund is going to your card or UPI')}>Send it to my card or UPI instead (5 to 7 days)</button>}</>)}</div>;
}

// Used while online payment is off: pay the hotel's own UPI ID, then give the reference number.
function PayHotelUpi({ o, call, onSaved, toast }) {
  const [utr, setUtr] = useState(''); const [bad, setBad] = useState(''); const [busy, setBusy] = useState(false); const [again, setAgain] = useState(false);
  if (o.upiRef && !again) return <section className="panel2"><h2>UPI payment sent</h2><p>The hotel is checking reference <b>{o.upiRef}</b> for {money(o.due)}. You do not need to pay again.</p><button type="button" className="text" onClick={() => { setUtr(o.upiRef); setAgain(true); }}>Correct the reference</button></section>;
  async function send(e) {
    e.preventDefault();
    const problem = validateUtr(utr);
    if (problem) { setBad(problem); return; }
    setBusy(true); setBad('');
    try { onSaved(await call(`/orders/${o.id}/upi-paid`, { body: { utr } })); setAgain(false); toast.show('Sent to the hotel'); } catch (x) { setBad(x.fields?.utr || x.message); } finally { setBusy(false); }
  }
  return <section className="panel2"><h2>Pay {money(o.due)} by UPI</h2>
    <ol className="next"><li>Pay <b>{o.hotelUpiId}</b> <button type="button" className="text" onClick={() => navigator.clipboard?.writeText(o.hotelUpiId).then(() => toast.show('UPI ID copied'))}>Copy</button><br /><a className="btn ghost sm" href={upiLink(o.hotelUpiId, o.hotelName, o.due, `Token ${o.token}`)}>Open UPI app on this phone</a><UpiQr hotel={{ id: o.hotelId, upiId: o.hotelUpiId }} amount={o.due} /></li><li>Enter the 12-digit UPI reference number (UTR) shown in your app after paying.</li></ol>
    <form onSubmit={send}><Field label="UPI reference number" error={bad}><input inputMode="numeric" value={utr} onChange={(e) => { setUtr(e.target.value.replace(/\D/g, '').slice(0, 12)); setBad(''); }} placeholder="12 digits" /></Field><button className="btn full" disabled={busy}>I have paid</button></form>
    <p className="tip">You can also pay {o.type === 'Delivery' ? 'when your food arrives' : 'at the counter'}.</p></section>;
}

// The hotel first, then each dish. Only the hotel stars are needed.
function RateForm({ o, send }) {
  const [editing, setEditing] = useState(!o.rating);
  const [stars, setStars] = useState(o.rating?.stars || 0); const [comment, setComment] = useState(o.rating?.comment || '');
  const [dishes, setDishes] = useState(() => Object.fromEntries((o.rating?.items || []).map((i) => [i.id, i.stars])));
  const list = [...new Map(o.items.map((i) => [i.id, i.name]))];
  if (!editing) return <section className="panel2"><h2>Your rating</h2><p><Stars value={o.rating.stars} /> {o.rating.comment}</p>{o.rating.items?.map((i) => <p key={i.id}>{i.name} <Stars value={i.stars} size={15} /></p>)}<button className="text" onClick={() => setEditing(true)}>Change rating</button></section>;
  return <section className="panel2"><form onSubmit={(e) => { e.preventDefault(); send('rate', { stars, comment, items: Object.entries(dishes).map(([id, n]) => ({ id, stars: n })) }, 'Thank you for the rating').then(() => setEditing(false)); }}>
    <h2>How was {o.hotelName}?</h2><Stars value={stars} onChange={setStars} size={30} label={`Rating for ${o.hotelName}`} />
    {stars > 0 && <><p className="label">Rate the food (optional)</p>{list.map(([id, name]) => <div className="rate-dish" key={id}><b>{name}</b><Stars value={dishes[id] || 0} onChange={(n) => setDishes({ ...dishes, [id]: n })} size={24} label={`Rating for ${name}`} /></div>)}
      <Field label="Tell the hotel more (optional)"><textarea rows={2} maxLength={300} value={comment} onChange={(e) => setComment(e.target.value)} /></Field><button className="btn">Send rating</button></>}</form></section>;
}

const wording = { Placed: 'Waiting for the hotel to accept', Accepted: 'The hotel has accepted your order', Preparing: 'Your food is being prepared', 'Out for delivery': 'Your food is on the way', 'Ready for pickup': 'Your food is ready to collect', Delivered: 'Delivered. Enjoy your food!', 'Picked up': 'Collected. Enjoy your food!', Cancelled: 'This order was cancelled' };
export function TrackOrder({ id, session, onReorder, toast }) {
  const order = useLoad(() => session.call(`/orders/${id}`), [id, session.token], 8000);
  const [sure, setSure] = useState(false);
  const o = order.data;
  if (!o) return <div className="cust-page"><Notice>{order.error}</Notice>{!order.error && <p>Loading your order…</p>}</div>;
  const steps = ONLINE_STEPS[o.type]; const at = steps.indexOf(o.status); const finished = DONE_STATUSES.includes(o.status);
  const send = async (path, body, message) => { try { order.set(await session.call(`/orders/${id}/${path}`, { method: 'POST', body })); toast.show(message); } catch (e) { toast.fail(e); order.reload(); } };
  const online = o.paid.find((p) => p.mode === 'Online');
  return <main className="cust-page track"><div className="track-main"><p className="token-line">Token {o.token}</p><h1>{wording[o.status]}</h1><Notice>{order.error}</Notice>
    {o.status === 'Cancelled' ? <><p>{o.cancelReason}</p><Refund o={o} send={send} /></> : !finished && (o.eta ? <p className="lead">{o.type === 'Delivery' ? 'Expected' : 'Ready'} around <b>{dayTime(o.eta)}</b></p> : o.scheduledFor && <p className="lead">You asked for <b>{dayTime(o.scheduledFor)}</b></p>)}
    {o.status !== 'Cancelled' && <ol className="steps">{steps.map((s, i) => { const done = i <= at; const when = o.timeline.find((t) => t.status === s); return <li key={s} className={`${done ? 'done' : ''}${i === at ? ' now' : ''}`} aria-current={i === at ? 'step' : undefined}><i>{done && <Check size={14} />}</i><b>{s}</b><span>{when ? time(when.at) : ''}</span></li>; })}</ol>}
    <div className="row">{o.hotelPhone && <a className="btn ghost" href={`tel:${o.hotelPhone}`}><Phone size={16} /> Call hotel</a>}{o.status === 'Placed' && (sure ? <>{online ? <><p className="full">Where should the {money(online.amount)} go?</p><button className="btn danger" onClick={() => send('cancel', { refundTo: 'wallet' }, 'Order cancelled')}>Cancel, refund to wallet now</button><button className="btn danger" onClick={() => send('cancel', { refundTo: 'source' }, 'Order cancelled')}>Cancel, refund to card or UPI (5 to 7 days)</button></> : <button className="btn danger" onClick={() => send('cancel', {}, 'Order cancelled')}>Yes, cancel order</button>}<button className="btn ghost" onClick={() => setSure(false)}>Keep order</button></> : <button className="btn ghost" onClick={() => setSure(true)}>Cancel order</button>)}{finished && <button className="btn" onClick={() => onReorder(o)}>Order again</button>}</div>
    {o.hotelUpiId && canPayHotelUpi(o) && <PayHotelUpi o={o} call={session.call} onSaved={order.set} toast={toast} />}
    {o.status === 'Placed' && o.payBy === 'UPI' && o.due > 0 && o.hotelUpiId && <p className="tip">You can pay {money(o.due)} by UPI here as soon as the hotel accepts.</p>}
    {['Delivered', 'Picked up'].includes(o.status) && <RateForm key={o.rating?.stars} o={o} send={send} />}
    </div><section className="panel2 receipt"><div className="panel-head"><h2>Your order</h2><button type="button" className="btn ghost sm" onClick={() => printReceipt('FoodHub order', orderReceiptHtml(o))}><Printer size={16} /> Print order</button></div><table className="table"><tbody>{o.items.map((i, n) => <tr key={n}><td>{i.qty}</td><td>{i.name}{lineDetail(i) && <small>{lineDetail(i)}</small>}</td><td className="n">{money(i.price * i.qty)}</td></tr>)}</tbody></table>{(o.requests.length > 0 || o.note) && <p className="request">{[...o.requests, o.note].filter(Boolean).join(', ')}</p>}
      <div className="sum">{o.discount > 0 && <p className="good"><span>Coupon {o.coupon}</span><b>−{money(o.discount)}</b></p>}{o.type === 'Delivery' && <p><span>Delivery</span><b>{o.delivery ? money(o.delivery) : 'Free'}</b></p>}{o.tax > 0 && <p><span>GST {o.gstRate}%</span><b>{money(o.tax)}</b></p>}{o.roundOff !== 0 && <p><span>Round off</span><b>{money(o.roundOff)}</b></p>}<p className="grand"><span>Total</span><b>{money(o.total)}</b></p>{o.paid.map((p, n) => <p key={n}><span>Paid {paidWord(p)}</span><b>{money(p.amount)}</b></p>)}{!finished && o.due > 0 && <p><span>To pay by {dueWord(o.payBy)}</span><b>{money(o.due)}</b></p>}{o.cashback > 0 && <p className="good"><span>Cashback added to wallet</span><b>{money(o.cashback)}</b></p>}</div>{o.address && <p className="tip">Deliver to: {o.address}</p>}</section></main>;
}
