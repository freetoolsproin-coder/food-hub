import React, { useState } from 'react';
import { Phone, Printer } from 'lucide-react';
import { Dialog, Empty, Field, Notice, dayTime, lineDetail, money, time, useLoad } from '../ui.jsx';
import { ONLINE_STEPS } from '../../../shared/pricing.js';
import { printBill, printKitchen } from './print.js';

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
          <p className="meta"><a href={`tel:${o.mobile}`}><Phone size={14} /> {o.mobile}</a><span>Will pay by {o.payBy === 'UPI' ? 'UPI' : 'cash'}</span></p>
          {o.status === 'Placed' && <label className="eta">Ready in <input type="number" min="5" max="240" value={eta[o.id] ?? hotel.prepMinutes} onChange={(e) => setEta({ ...eta, [o.id]: e.target.value })} /> minutes</label>}
          <div className="row"><button className="btn" disabled={busy === o.id} onClick={() => (['Delivered', 'Picked up'].includes(next(o)) ? setCollecting(o) : move(o, next(o), { etaMinutes: eta[o.id] ?? hotel.prepMinutes }))}>{actions[next(o)]}</button><button className="btn ghost" onClick={() => printKitchen(o)}><Printer size={15} /> Kitchen slip</button></div>
          <div className="row small"><button className="text" onClick={() => printBill(o, hotel)}>Print bill</button><button className="text danger" onClick={() => setRejecting(o)}>{o.status === 'Placed' ? 'Reject' : 'Cancel order'}</button></div>
        </article>)}
        {!mine.length && <p className="lane-empty">{title === 'New' ? 'New orders ring and appear here.' : 'None'}</p>}</section>; })}</div>
      {list.data?.done.length > 0 && <details className="finished"><summary>Finished in the last 24 hours ({list.data.done.length})</summary><table className="table"><thead><tr><th>Token</th><th>Customer</th><th>Status</th><th>Rating</th><th className="n">Total</th></tr></thead><tbody>{list.data.done.map((o) => <tr key={o.id}><td>{o.token}</td><td>{o.customer}</td><td>{o.status}{o.cancelReason && <small>{o.cancelReason}</small>}</td><td>{o.rating ? `${o.rating.stars} of 5${o.rating.comment ? `: ${o.rating.comment}` : ''}` : ''}</td><td className="n">{money(o.total)}</td></tr>)}</tbody></table></details>}
      {rejecting && <ReasonDialog title={`Cancel token ${rejecting.token}?`} options={['An item is sold out', 'Too busy right now', 'Address is too far', 'Customer asked to cancel']} text="The customer sees this reason. Counted items go back into stock." action="Cancel order" busy={Boolean(busy)} onClose={() => setRejecting(null)} onSave={(reason) => move(rejecting, 'Cancelled', { reason })} />}
      {collecting && <Dialog title={`Collect ${money(collecting.total)}`} onClose={() => setCollecting(null)}><p>How did {collecting.customer} pay?</p><div className="row">{['Cash', 'UPI', 'Card'].map((mode) => <button key={mode} className="btn" disabled={Boolean(busy)} onClick={() => move(collecting, next(collecting), { payments: [{ mode, amount: collecting.total }] })}>{mode}</button>)}</div></Dialog>}
    </>
  );
}

export function ReasonDialog({ title, text, options, action, busy, onClose, onSave }) {
  const [reason, setReason] = useState('');
  return <Dialog title={title} onClose={onClose}><form onSubmit={(e) => { e.preventDefault(); onSave(reason); }}><p>{text}</p><div className="chips">{options.map((r) => <button type="button" key={r} aria-pressed={reason === r} onClick={() => setReason(r)}>{r}</button>)}</div><Field label="Reason"><input value={reason} minLength={3} maxLength={200} required onChange={(e) => setReason(e.target.value)} /></Field><button className="btn danger full" disabled={busy || reason.trim().length < 3}>{action}</button></form></Dialog>;
}
