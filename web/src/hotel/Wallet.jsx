import React, { useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { ENTRY_NAMES, topUpOffer } from '../../../shared/wallet.js';
import { requestId } from '../auth.js';
import { Dialog, Empty, Field, Notice, RangePicker, Rows, csv, day, dayTime, download, money, plural, today, useLoad } from '../ui.jsx';
import { ReasonDialog } from './OnlineOrders.jsx';

// Totals and every credit and debit between two dates. The super admin sees the same for all hotels.
export function WalletFigures({ d }) {
  const t = d.totals;
  return <dl className="figures"><div className="main"><dt>Money added</dt><dd>{money(t.topup)}</dd><small>{money(t.bonus)} bonus given with it</small></div><div><dt>Spent on orders</dt><dd>{money(t.payment)}</dd><small>from wallets</small></div><div><dt>Cashback</dt><dd>{money(t.cashback)}</dd><small>given after delivery</small></div><div><dt>Refunds</dt><dd>{money(t.refund)}</dd><small>to wallets</small></div><div><dt>Expired</dt><dd>{money(t.expiry)}</dd><small>unused bonus</small></div></dl>;
}
export function WalletEntries({ d, q, setQ, range }) {
  const save = () => download(`wallet ${range.from} to ${range.to}.csv`, csv([['Date', 'Customer', 'Mobile', 'What', 'Details', 'Amount', 'Use by', 'Balance after', 'By'], ...d.entries.map((e) => [dayTime(e.createdAt), e.name, e.mobile, ENTRY_NAMES[e.type], [e.note, e.mode].filter(Boolean).join(', '), e.amount, e.expiresAt && e.amount > 0 ? day(e.expiresAt) : '', e.balance, e.by])]));
  return <section className="panel2"><div className="panel-head"><h2>Every credit and debit</h2><input type="search" className="panel-search" placeholder="Name or mobile number" aria-label="Search wallet history" value={q} onChange={(e) => setQ(e.target.value)} /><button className="btn ghost" onClick={save} disabled={!d.entries.length}>Download</button></div>
    {!d.entries.length ? <Empty title={q ? 'No one matches' : 'No wallet activity in these dates'} /> : <Rows><table className="table"><thead><tr><th>Customer</th><th>What</th><th>When</th><th>Use by</th><th className="n">Amount</th><th className="n">Balance</th></tr></thead><tbody>{d.entries.map((e) => <tr key={e.id}><td><b>{e.name}</b><small>{e.mobile}</small></td><td>{ENTRY_NAMES[e.type]}<small>{[e.note, e.mode, e.by && `by ${e.by}`].filter(Boolean).join(', ')}</small></td><td>{dayTime(e.createdAt)}</td><td>{e.amount > 0 ? (e.expiresAt ? <span className="until">{day(e.expiresAt)}</span> : 'Never') : ''}</td><td className={`n${e.amount > 0 ? ' good' : ''}`}><b>{e.amount > 0 ? '+' : ''}{money(e.amount)}</b></td><td className="n">{money(e.balance)}</td></tr>)}</tbody></table></Rows>}
    {d.total > 300 && <p className="tip">Showing the latest 300 of {d.total}. Choose fewer days to see the rest.</p>}</section>;
}
export function Waiting({ d, onReceived, onReject, onRefund, busy }) {
  if (!d.pending.length && !d.refunds.length) return null;
  return <section className="panel2"><h2>Waiting for you</h2><Rows><table className="table"><thead><tr><th>Customer</th><th>What to check</th><th className="n">Amount</th><th /></tr></thead><tbody>
    {d.pending.map((t) => <tr key={t.id}><td><b>{t.name}</b><small>{t.mobile}, {dayTime(t.createdAt)}</small></td><td>{t.method === 'UPI' ? <>UPI reference <b>{t.utr}</b><small>Find it in the hotel’s UPI app first</small></> : 'Will pay cash at the counter'}</td><td className="n"><b>{money(t.amount)}</b></td><td className="quick">{onReceived ? <><button className="btn sm" disabled={busy} onClick={() => onReceived(t)}>Money received</button><button className="btn ghost sm" disabled={busy} onClick={() => onReject(t)}>Not received</button></> : t.hotelName}</td></tr>)}
    {d.refunds.map((o) => <tr key={o.id}><td><b>{o.name}</b><small>{o.mobile}</small></td><td>Refund to card or UPI not sent yet<small>Token {o.token}, {day(o.date)}</small></td><td className="n"><b>{money(o.amount)}</b></td><td className="quick">{onRefund && <button className="btn ghost sm" disabled={busy} onClick={() => onRefund(o)}>Try again</button>}</td></tr>)}</tbody></table></Rows></section>;
}

export default function Wallet({ call, hotel, refresh, toast }) {
  const [range, setRange] = useState({ from: today(), to: today() }); const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false); const [rejecting, setRejecting] = useState(null); const [busy, setBusy] = useState(false);
  const w = useLoad(() => call(`/wallet?from=${range.from}&to=${range.to}&q=${encodeURIComponent(q)}`), [call, range, q], 15000);
  async function send(path, body, message) { setBusy(true); try { await call(path, { body }); toast.show(message); setRejecting(null); } catch (e) { toast.fail(e); } finally { setBusy(false); w.reload(); refresh(); } }
  return <><header className="page-head"><h1>Wallet</h1>{hotel.acceptsWallet && <button className="btn" onClick={() => setAdding(true)}><Plus size={17} /> Add money for a customer</button>}</header>
    {!hotel.acceptsWallet && <Notice kind="info">This hotel does not take wallet money. The super admin can turn it on in the hotel’s settings.</Notice>}
    {w.data && <Waiting d={w.data} busy={busy} onReceived={(t) => send(`/wallet/topups/${t.id}`, { received: true }, `${money(t.amount)} added for ${t.name}`)} onReject={setRejecting} onRefund={(o) => send(`/orders/${o.id}/refund`, {}, 'Refund sent')} />}
    <div className="filters"><RangePicker range={range} onChange={setRange} /></div><Notice>{w.error}</Notice>
    {w.data && <><WalletFigures d={w.data} /><WalletEntries d={w.data} q={q} setQ={setQ} range={range} /></>}
    {adding && <AddMoney call={call} rules={w.data?.rules} onClose={() => setAdding(false)} onDone={(message) => { setAdding(false); toast.show(message); w.reload(); refresh(); }} />}
    {rejecting && <ReasonDialog title={`${money(rejecting.amount)} not received?`} options={['UPI reference not found', 'Amount is different', 'Customer did not pay']} text={`${rejecting.name} sees this reason. Nothing is added to the wallet.`} action="Reject request" busy={busy} onClose={() => setRejecting(null)} onSave={(reason) => send(`/wallet/topups/${rejecting.id}`, { received: false, reason }, 'Request rejected')} />}</>;
}
function AddMoney({ call, rules, onClose, onDone }) {
  const [mobile, setMobile] = useState(''); const [who, setWho] = useState(null); const [amount, setAmount] = useState('500'); const [method, setMethod] = useState('Cash'); const [utr, setUtr] = useState(''); const [bad, setBad] = useState(''); const [busy, setBusy] = useState(false);
  const id = useRef(requestId());
  const work = async (e, job) => { e.preventDefault(); setBusy(true); setBad(''); try { await job(); } catch (x) { setBad(x.message); } finally { setBusy(false); } };
  if (!who) return <Dialog title="Add money for a customer" onClose={onClose}><form onSubmit={(e) => work(e, async () => setWho(await call(`/wallet/customer?mobile=${encodeURIComponent(mobile)}`)))}><Field label="Customer’s mobile number" error={bad}><input type="tel" inputMode="numeric" maxLength={16} required autoFocus value={mobile} onChange={(e) => { setMobile(e.target.value); setBad(''); }} /></Field><button className="btn full" disabled={busy}>Find customer</button></form></Dialog>;
  const offer = rules ? topUpOffer(amount, rules, who.who) : { bonus: 0, get: Number(amount) };
  return <Dialog title={who.name} onClose={onClose}><p>{who.mobile}. Wallet has {money(who.balance)} now.</p><form onSubmit={(e) => work(e, async () => { const r = await call('/wallet/topup', { body: { requestId: id.current, mobile: who.mobile, amount: Number(amount), method, utr } }); onDone(`${money(r.amount + (r.bonus || 0))} added. ${who.name} now has ${money(r.balance)}.`); })}>
    {rules && <div className="offers-pick" role="group" aria-label="Amounts">{rules.tiers.map((t) => { const o = topUpOffer(t.amount, rules, who.who); return <button type="button" key={t.amount} aria-pressed={Number(amount) === t.amount} onClick={() => setAmount(String(t.amount))}><b>{money(t.amount)}</b><span>Gets {money(o.get)}</span></button>; })}</div>}
    <Field label="Amount received (₹)"><input inputMode="numeric" required maxLength={5} value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))} /></Field>
    <div className="seg" role="group" aria-label="Received by">{['Cash', 'UPI'].map((m) => <button type="button" key={m} aria-pressed={method === m} onClick={() => setMethod(m)}>{m}</button>)}</div>
    {method === 'UPI' && <Field label="UPI reference (optional)"><input inputMode="numeric" value={utr} onChange={(e) => setUtr(e.target.value.replace(/\D/g, '').slice(0, 12))} /></Field>}
    <p className="gets"><span>Goes into the wallet{offer.bonus > 0 && <small>{offer.why}: {money(offer.bonus)}</small>}</span><b>{money(offer.get)}</b></p>
    <Notice>{bad}</Notice><button className="btn full" disabled={busy}>{method === 'Cash' ? 'Cash received, add money' : 'UPI received, add money'}</button></form></Dialog>;
}
