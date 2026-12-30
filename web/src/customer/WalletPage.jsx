import React, { useRef, useState } from 'react';
import UpiQr from '../UpiQr.jsx';
import { ENTRY_NAMES, topUpOffer, upiLink, validateUtr } from '../../../shared/wallet.js';
import { payOnline, requestId } from '../pay.js';
import { Dialog, Empty, Field, Notice, day, dayTime, go, money, plural, useLoad } from '../ui.jsx';

// Every credit and debit, newest first, with the last date of anything that expires.
export function History({ entries, onOrder }) {
  const [show, setShow] = useState('all');
  const list = entries.filter((e) => show === 'all' || (show === 'in' ? e.amount > 0 : e.amount < 0));
  return <>
    <div className="seg" role="group" aria-label="Show">{[['all', 'All'], ['in', 'Added'], ['out', 'Used']].map(([k, l]) => <button key={k} type="button" aria-pressed={show === k} onClick={() => setShow(k)}>{l}</button>)}</div>
    {!list.length ? <p className="tip">Nothing here yet.</p> : <ul className="history">{list.map((e) => <li key={e.id}><div><b>{ENTRY_NAMES[e.type]}</b><small>{dayTime(e.createdAt)}{e.note ? `, ${e.note}` : ''}{e.mode ? `, by ${e.mode === 'Online' ? 'online payment' : e.mode}` : ''}</small>{e.amount > 0 && e.expiresAt && (e.left > 0 ? <span className="until">{money(e.left)} left, use by {day(e.expiresAt)}</span> : <small>Used or expired</small>)}{e.orderId && onOrder && <button type="button" className="text" onClick={() => onOrder(e.orderId)}>See order</button>}</div><div className="n"><b className={e.amount > 0 ? 'in' : ''}>{e.amount > 0 ? '+' : ''}{money(e.amount)}</b><small>Balance {money(e.balance)}</small></div></li>)}</ul>}
  </>;
}

export default function WalletPage({ session, hotel, toast }) {
  const { call, user } = session;
  const w = useLoad(() => call('/wallet'), [session.token], 30000);
  const [amount, setAmount] = useState('500'); const [paying, setPaying] = useState(false); const [busy, setBusy] = useState(false); const [bad, setBad] = useState('');
  const d = w.data;
  if (!d) return <div className="cust-page"><h1>Wallet</h1><Notice>{w.error}</Notice>{!w.error && <div className="skeleton" aria-label="Loading"><i /><i /></div>}</div>;
  const r = d.rules; const offer = topUpOffer(amount, r, d.standing);
  const picks = [...new Set([...(d.standing.first && r.firstBonus ? [r.firstAmount] : []), ...r.tiers.map((t) => t.amount)])].sort((a, b) => a - b).slice(0, 6);
  const wrong = !/^\d+$/.test(amount) || Number(amount) < r.minTopup || Number(amount) > r.maxTopup ? `Enter ${money(r.minTopup)} to ${money(r.maxTopup)}, in whole rupees` : '';
  async function add(upi = false) {
    if (wrong) { setBad(wrong); return; }
    setBad('');
    if (!d.onlinePayment) { setPaying(true); return; }
    setBusy(true);
    try { const p = await payOnline({ call, user, purpose: 'topup', amount: Number(amount), hotelId: hotel.id, upi }); toast.show(`${money(p.amount + p.bonus)} added to your wallet`); } catch (e) { toast.fail(e); } finally { setBusy(false); w.reload(); }
  }
  return <div className="cust-page wallet-page"><h1>Wallet</h1>
    <section className="purse"><small>You can spend</small><p className="amount">{money(d.total)}</p>
      <dl><div><dt>Your money</dt><dd>{money(d.cash)}</dd></div><div><dt>Bonus and cashback</dt><dd>{money(d.bonus)}</dd></div>{d.expiring[0] && <div><dt>Expires first</dt><dd>{money(d.expiring[0].amount)} on {day(d.expiring[0].expiresAt)}</dd></div>}</dl></section>
    <Notice>{w.error}</Notice>
    <section className="panel2"><h2>Add money</h2>
      {!r.enabled || !hotel.acceptsWallet ? <p>Adding money is switched off right now. You can still spend what you have.</p> : <>
        <div className="offers-pick" role="group" aria-label="Amounts">{picks.map((a) => { const o = topUpOffer(a, r, d.standing); return <button type="button" key={a} aria-pressed={Number(amount) === a} onClick={() => { setAmount(String(a)); setBad(''); }}><b>{money(a)}</b><span>{o.bonus ? `Get ${money(o.get)}` : 'No bonus'}</span></button>; })}</div>
        <Field label="Or another amount (₹)" error={bad}><input inputMode="numeric" value={amount} maxLength={5} onChange={(e) => { setAmount(e.target.value.replace(/\D/g, '')); setBad(''); }} /></Field>
        {!wrong && <p className="gets"><span>You get{offer.bonus > 0 && <small>{offer.why}: {money(offer.bonus)} extra, use within {r.bonusDays} days</small>}{offer.capped && <small>You have reached this month’s bonus limit of {money(r.bonusMonthCap)}</small>}</span><b>{money(offer.get)}</b></p>}
        <button className="btn pay full" disabled={busy} onClick={() => add()}>{busy ? 'Please wait…' : `Add ${wrong ? 'money' : money(amount)}`}</button>{d.onlinePayment && <button type="button" className="btn ghost full" disabled={busy || Boolean(wrong)} onClick={() => add(true)}>Add money by UPI app or QR</button>}</>}
      {d.pending.map((t) => <div className="notice info" key={t.id}>{t.status === 'pending' ? <><b>{money(t.amount)} waiting.</b> {t.method === 'UPI' ? 'The hotel is checking your UPI payment.' : 'Pay the cash at the counter to get it.'} <button type="button" className="text" onClick={() => call(`/wallet/topups/${t.id}/withdraw`, { method: 'POST', body: {} }).then(w.reload, toast.fail)}>Cancel request</button></> : <><b>{money(t.amount)} not added.</b> {t.reason}</>}</div>)}</section>
    <section className="panel2"><h2>Your benefits</h2>
      <p><b>{d.level.name} customer.</b> {plural(d.standing.orders, 'order')} in the last 30 days.{d.level.extra > 0 && ` You get ${d.level.extra}% extra on every top-up offer.`}</p>
      {d.level.next && <p className="tip">{plural(d.level.need, 'more order')} to reach {d.level.next}: {d.level.next === 'Gold' ? r.goldExtra : r.silverExtra}% extra on top-ups.</p>}
      {r.cashbackPercent > 0 && <p><b>{r.cashbackPercent}% cashback</b> when you pay from the wallet, up to {money(r.cashbackMax)}, on orders of {money(r.cashbackMinOrder)} or more. It arrives after delivery; use it within {r.cashbackDays} days.</p>}
      <p className="tip">Money you add never expires. Bonus and cashback are spent first. Wallet money is for food orders here and cannot be taken out as cash.</p></section>
    <section className="panel2 wide"><h2>History</h2>{d.entries.length ? <History entries={d.entries} onOrder={(id) => go(`order/${id}`)} /> : <Empty title="No money added yet">Everything that goes in or out will be listed here.</Empty>}</section>
    {paying && <PayHotel {...{ call, hotel, toast, amount: Number(amount) }} onClose={() => setPaying(false)} onDone={() => { setPaying(false); w.reload(); }} />}
  </div>;
}

// Used until online payment is connected: pay the hotel directly, and the hotel confirms it.
function PayHotel({ call, hotel, toast, amount, onClose, onDone }) {
  const [method, setMethod] = useState(hotel.upiId ? 'UPI' : 'Cash'); const [utr, setUtr] = useState(''); const [bad, setBad] = useState(''); const [busy, setBusy] = useState(false);
  const id = useRef(requestId());
  async function send(e) {
    e.preventDefault();
    const problem = method === 'UPI' ? validateUtr(utr) : '';
    if (problem) { setBad(problem); return; }
    setBusy(true); setBad('');
    try { await call('/wallet/topups', { body: { requestId: id.current, amount, method, utr: method === 'UPI' ? utr : undefined, hotelId: hotel.id } }); toast.show('Sent. The money shows here when the hotel confirms it.'); onDone(); } catch (x) { setBad(x.fields ? Object.values(x.fields)[0] : x.message); setBusy(false); }
  }
  return <Dialog title={`Add ${money(amount)}`} onClose={onClose}><form onSubmit={send}>
    {hotel.upiId && <div className="seg" role="group" aria-label="Pay by">{[['UPI', 'UPI'], ['Cash', 'Cash at the counter']].map(([k, l]) => <button key={k} type="button" aria-pressed={method === k} onClick={() => { setMethod(k); setBad(''); }}>{l}</button>)}</div>}
    {method === 'UPI' ? <><UpiQr hotel={hotel} amount={amount} /><ol className="next"><li>Pay {money(amount)} to <b>{hotel.upiId}</b> <button type="button" className="text" onClick={() => navigator.clipboard?.writeText(hotel.upiId).then(() => toast.show('UPI ID copied'))}>Copy</button><br /><a className="btn ghost sm" href={upiLink(hotel.upiId, hotel.name, amount, 'Wallet')}>Open UPI app on this phone</a></li><li>Copy the 12-digit UPI reference number (UTR) from the payment and enter it here.</li></ol><Field label="UPI reference number" error={bad}><input inputMode="numeric" value={utr} onChange={(e) => { setUtr(e.target.value.replace(/\D/g, '').slice(0, 12)); setBad(''); }} placeholder="12 digits" /></Field></> : <><p>Pay {money(amount)} in cash at {hotel.name}. The staff find your request by your mobile number and add the money at once.</p><Notice>{bad}</Notice></>}
    <button className="btn full" disabled={busy}>{method === 'UPI' ? 'Submit for verification' : 'Send request'}</button></form></Dialog>;
}
