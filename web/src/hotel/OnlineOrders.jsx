import React, { useState } from 'react';
import { Phone, Printer } from 'lucide-react';
import UpiQr from '../UpiQr.jsx';
import { Check, Dialog, Empty, Field, Notice, dayTime, lineDetail, money, time, useLoad } from '../ui.jsx';
import { ONLINE_STEPS } from '../../../shared/pricing.js';
import { dueWord, paidWord } from '../../../shared/payment.js';
import { printBill, printKitchen } from './print.js';

const paidOf = (o) => Math.round((o.payments || []).reduce((s, p) => s + p.amount, 0) * 100) / 100;
const dueOf = (o) => Math.round((o.total - paidOf(o)) * 100) / 100;
const actions = { Accepted: 'Accept', Preparing: 'Start preparing', 'Out for delivery': 'Send for delivery', 'Ready for pickup': 'Mark ready', Delivered: 'Delivered', 'Picked up': 'Picked up' };

export default function OnlineOrders({ call, hotel, refresh, toast }) {
  const list = useLoad(() => call('/orders'), [call], 8000);
  const [rejecting, setRejecting] = useState(null);
  const [collecting, setCollecting] = useState(null);
  const [eta, setEta] = useState({});
  const [busy, setBusy] = useState('');
  async function move(order, status, extra) {
    setBusy(order.id);
    try { await call(`/orders/${order.id}/status`, { body: { status, ...extra } }); setRejecting(null); setCollecting(null); toast.show(`Token ${order.token}: ${status.toLowerCase()}`); } catch (error) { toast.fail(error); }
    await Promise.all([list.reload(), refresh()]); setBusy('');
  }
  const next = (o) => ONLINE_STEPS[o.type][ONLINE_STEPS[o.type].indexOf(o.status) + 1];
  const groups = [['New', (o) => o.status === 'Placed'], ['In the kitchen', (o) => ['Accepted', 'Preparing'].includes(o.status)], ['On the way or ready', (o) => ['Out for delivery', 'Ready for pickup'].includes(o.status)]];
  const active = list.data?.active || [];
  return (
    <>
      <header className="page-head"><h1>Online orders</h1><p>{hotel.acceptingOnline ? 'Customers can order now. You can pause ordering in Settings.' : 'Online ordering is paused. Turn it on in Settings.'}</p></header>
      <Notice>{list.error}</Notice>
      <div className="board">{groups.map(([title, test]) => { const mine = active.filter(test); return <section key={title} className="lane"><h2 className="tab-label">{title} <span>{mine.length}</span></h2>
        {mine.map((o) => <article className={`ticket${o.status === 'Placed' ? ' new' : ''}`} key={o.id}>
          <header><strong>{o.token}</strong><div><b>{o.customer}</b><span>{o.type}, {time(o.createdAt)}</span></div><b>{money(o.total)}</b></header>
          {o.scheduledFor && <p className="for">Wanted at {dayTime(o.scheduledFor)}</p>}
          <ul>{o.items.map((i, n) => <li key={n}><b>{i.qty}</b> <span>{i.name}{lineDetail(i) && <small>{lineDetail(i)}</small>}</span></li>)}</ul>
          {(o.requests.length > 0 || o.note) && <p className="request">{[...o.requests, o.note].filter(Boolean).join(', ')}</p>}
          {o.address && <p className="addr">{o.address}</p>}
          <p className="meta"><a href={`tel:${o.mobile}`}><Phone size={14} /> {o.mobile}</a>{paidOf(o) > 0 && <span className="paid-note">Paid {money(paidOf(o))} {o.payments.map(paidWord).join(' and ')}</span>}<span>{dueOf(o) > 0 ? `Collect ${money(dueOf(o))} by ${dueWord(o.payBy)}` : 'Nothing to collect'}</span></p>
          {o.upiRef && dueOf(o) > 0 && <p className="request">Customer says {money(dueOf(o))} is paid by UPI, reference {o.upiRef}. Check it in your UPI app before you hand over the food.</p>}
          {o.status === 'Placed' && <label className="eta">Ready in <input type="number" min="5" max="240" value={eta[o.id] ?? hotel.prepMinutes} onChange={(e) => setEta({ ...eta, [o.id]: e.target.value })} /> minutes</label>}
          <div className="row"><button className="btn" disabled={busy === o.id} onClick={() => (['Delivered', 'Picked up'].includes(next(o)) && dueOf(o) > 0 ? setCollecting(o) : move(o, next(o), { etaMinutes: eta[o.id] ?? hotel.prepMinutes }))}>{actions[next(o)]}</button><button className="btn ghost" onClick={() => printKitchen(o)}><Printer size={15} /> Kitchen slip</button></div>
          <div className="row small"><button className="text" onClick={() => printBill(o, hotel)}>Print bill</button><button className="text danger" onClick={() => setRejecting(o)}>{o.status === 'Placed' ? 'Reject' : 'Cancel order'}</button></div>
        </article>)}
        {!mine.length && <p className="lane-empty">{title === 'New' ? 'New orders ring and appear here.' : 'None'}</p>}</section>; })}</div>
      {list.data?.done.length > 0 && <details className="finished"><summary>Finished in the last 24 hours ({list.data.done.length})</summary><table className="table"><thead><tr><th>Token</th><th>Customer</th><th>Status</th><th>Rating</th><th className="n">Total</th></tr></thead><tbody>{list.data.done.map((o) => <tr key={o.id}><td>{o.token}</td><td>{o.customer}</td><td>{o.status}{o.cancelReason && <small>{o.cancelReason}</small>}</td><td>{o.rating ? `${o.rating.stars} of 5${o.rating.comment ? `: ${o.rating.comment}` : ''}` : ''}</td><td className="n">{money(o.total)}</td></tr>)}</tbody></table></details>}
      {rejecting && <ReasonDialog title={`Cancel token ${rejecting.token}?`} options={['An item is sold out', 'Too busy right now', 'Address is too far', 'Customer asked to cancel']} text={`The customer sees this reason. Counted items go back into stock.${paidOf(rejecting) ? ` ${money(paidOf(rejecting))} goes back to the customer.` : ''}${rejecting.upiRef ? ` The customer also reported a UPI payment, reference ${rejecting.upiRef}. If it arrived, send it back from your UPI app: this app cannot.` : ''}`} refund={rejecting.payments?.some((p) => p.mode === 'Online') ? [['wallet', 'Wallet, now (customer can still move it to the bank)'], ['source', 'Card or UPI it came from, 5 to 7 days']] : null} action="Cancel order" busy={Boolean(busy)} onClose={() => setRejecting(null)} onSave={(reason, refundTo) => move(rejecting, 'Cancelled', { reason, refundTo })} />}
      {collecting && <CollectPayment order={collecting} hotel={hotel} busy={Boolean(busy)} onClose={() => setCollecting(null)} onCollect={(payment) => move(collecting, next(collecting), { payments: [payment] })} />}
    </>
  );
}

function CollectPayment({ order, hotel, busy, onClose, onCollect }) {
  const [upi, setUpi] = useState(order.payBy === 'UPI');
  const [verified, setVerified] = useState(false);
  const due = dueOf(order);
  return <Dialog title={`Collect ${money(due)}`} onClose={onClose}>
    <p>How did {order.customer} pay?</p>
    <div className="row">
      <button type="button" className="btn" disabled={busy} onClick={() => onCollect({ mode: 'Cash', amount: due })}>Cash</button>
      <button type="button" className="btn ghost" disabled={busy} aria-expanded={upi} onClick={() => { setUpi(!upi); setVerified(false); }}>UPI</button>
      <button type="button" className="btn" disabled={busy} onClick={() => onCollect({ mode: 'Card', amount: due })}>Card</button>
    </div>
    {upi && <>{order.upiRef ? <p>The customer gave UPI reference <b>{order.upiRef}</b>.</p> : <UpiQr hotel={hotel} amount={due} />}
      <Check label={`I checked that ${money(due)} arrived in the hotel’s UPI account`} checked={verified} onChange={(e) => setVerified(e.target.checked)} />
      <button type="button" className="btn full" disabled={busy || !verified} onClick={() => onCollect({ mode: 'UPI', amount: due })}>Record UPI payment</button></>}
  </Dialog>;
}

// refund: choices of where the money goes, as [value, label], when there is a choice.
export function ReasonDialog({ title, text, options, action, busy, refund, onClose, onSave }) {
  const [to, setTo] = useState(refund?.[0][0]);
  const [reason, setReason] = useState('');
  return <Dialog title={title} onClose={onClose}><form onSubmit={(e) => { e.preventDefault(); onSave(reason, to); }}><p>{text}</p><div className="chips">{options.map((r) => <button type="button" key={r} aria-pressed={reason === r} onClick={() => setReason(r)}>{r}</button>)}</div><Field label="Reason"><input value={reason} minLength={3} maxLength={200} required onChange={(e) => setReason(e.target.value)} /></Field>{refund && <fieldset><legend>Refund to</legend>{refund.map(([k, l]) => <label className="tick" key={k}><input type="radio" name="refund" checked={to === k} onChange={() => setTo(k)} /> {l}</label>)}</fieldset>}<button className="btn danger full" disabled={busy || reason.trim().length < 3}>{action}</button></form></Dialog>;
}
