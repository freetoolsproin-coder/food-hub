import React, { useState } from 'react';
import { Pencil } from 'lucide-react';
import { Dialog, Field, Notice, dayTime, money, time, useLoad, Rows } from '../ui.jsx';

const NOTES = [500, 200, 100, 50, 20, 10, 5, 2, 1];
const OWN_ENTRIES = ['Refund', 'Wallet top-up']; // made by the app; see the server
const gap = (n) => (n === 0 ? 'Matched' : `${money(Math.abs(n))} ${n < 0 ? 'short' : 'over'}`);
export default function Cash({ call, refresh, toast }) {
  const cash = useLoad(() => call('/cash'), [call], 15000);
  const [opening, setOpening] = useState('');
  const [dialog, setDialog] = useState('');
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState(false);
  async function send(path, body, message, method = 'POST') {
    setBusy(true);
    try { await call(path, { method, body }); setDialog(''); setEditing(null); toast.show(message); await Promise.all([cash.reload(), refresh()]); return ''; } catch (e) { return e.message; } finally { setBusy(false); }
  }
  const s = cash.data?.open;
  return (
    <>
      <header className="page-head"><h1>Cash drawer</h1><p>{s ? `Opened by ${s.openedBy}, ${dayTime(s.openedAt)}` : 'Closed'}</p></header>
      <Notice>{cash.error}</Notice>
      {cash.data && !s && <form className="panel2 narrow" onSubmit={async (e) => { e.preventDefault(); const bad = await send('/cash/open', { openingCash: opening }, 'Cash drawer opened'); if (bad) toast.fail(bad); }}><h2>Open the drawer</h2><p>Count the notes and coins in the drawer now. Write 0 if it is empty.</p><Field label="Cash in the drawer now (₹)"><input type="number" min="0" step="any" required value={opening} onChange={(e) => setOpening(e.target.value)} /></Field><button className="btn full" disabled={busy}>Open cash drawer</button></form>}
      {s && <div className="drawer">
        <section className="panel2"><h2>Cash that should be in the drawer</h2><p className="due">{money(s.expected)}</p>
          <div className="sum"><p><span>Opening cash</span><b>{money(s.openingCash)}</b></p><p><span>Cash from bills</span><b>+{money(s.paid.Cash)}</b></p><p><span>Cash added</span><b>+{money(s.cashIn)}</b></p><p><span>Cash taken out and refunds</span><b>−{money(s.cashOut)}</b></p></div>
          <div className="row"><button className="btn ghost" onClick={() => setDialog('out')}>Cash out</button><button className="btn ghost" onClick={() => setDialog('in')}>Cash in</button><button className="btn" onClick={() => setDialog('close')}>Count and close</button></div></section>
        <section className="panel2"><h2>Since opening</h2><div className="sum"><p><span>Bills</span><b>{s.bills}</b></p><p><span>UPI</span><b>{money(s.paid.UPI)}</b></p><p><span>Card</span><b>{money(s.paid.Card)}</b></p><p className="grand"><span>All payments</span><b>{money(s.paid.Cash + s.paid.UPI + s.paid.Card)}</b></p></div></section>
        <section className="panel2 full-row"><h2>Cash in and out</h2>{s.movements.length ? <Rows><table className="table"><thead><tr><th>What</th><th>Time</th><th>By</th><th className="n">Amount</th><th /></tr></thead><tbody>{[...s.movements].reverse().map((m) => <tr key={m.id}><td>{m.category}{m.note && <small>{m.note}</small>}{m.edits?.map((e, i) => <small key={i} className="was">Edited by {e.by}, {time(e.at)}. Was {e.category}{e.note ? ` (${e.note})` : ''}, {e.type === 'in' ? '+' : '−'}{money(e.amount)}</small>)}</td><td>{time(m.at)}</td><td>{m.by}</td><td className="n">{m.type === 'in' ? '+' : '−'}{money(m.amount)}</td><td className="quick">{!OWN_ENTRIES.includes(m.category) && <button className="btn ghost sm" onClick={() => setEditing(m)} aria-label={`Edit ${m.category}, ${money(m.amount)}`}><Pencil size={15} /> Edit</button>}</td></tr>)}</tbody></table></Rows> : <p className="tip">Record milk, vegetables, gas or wages paid from the drawer, so the count matches at closing.</p>}</section>
      </div>}
      {cash.data?.history.length > 0 && <section className="panel2"><h2>Closed days</h2><Rows><table className="table"><thead><tr><th>Closed</th><th>By</th><th className="n">Cash bills</th><th className="n">UPI and card</th><th className="n">Paid out</th><th className="n">Expected</th><th className="n">Counted</th><th>Result</th></tr></thead><tbody>{cash.data.history.map((h) => <tr key={h.id}><td>{dayTime(h.closedAt)}</td><td>{h.closedBy}</td><td className="n">{money(h.paid.Cash)}</td><td className="n">{money(h.paid.UPI + h.paid.Card)}</td><td className="n">{money(h.cashOut)}</td><td className="n">{money(h.expected)}</td><td className="n">{money(h.counted)}</td><td className={h.variance < 0 ? 'short' : ''}>{gap(h.variance)}{h.note && <small>{h.note}</small>}</td></tr>)}</tbody></table></Rows></section>}
      {(dialog === 'in' || dialog === 'out') && <MoveDialog type={dialog} busy={busy} onClose={() => setDialog('')} onSave={(body) => send('/cash/move', body, body.type === 'in' ? 'Cash added' : 'Cash out recorded')} />}
      {editing && <MoveDialog key={editing.id} entry={editing} type={editing.type} busy={busy} onClose={() => setEditing(null)} onSave={(body) => send(`/cash/move/${editing.id}`, body, 'Entry updated', 'PATCH')} />}
      {dialog === 'close' && <CloseDialog expected={s.expected} busy={busy} onClose={() => setDialog('')} onSave={(body) => send('/cash/close', body, 'Cash drawer closed')} />}
    </>
  );
}
const REASONS = { out: ['Vegetables', 'Milk', 'Groceries', 'Gas', 'Wages', 'Bank deposit', 'Owner took', 'Other'], in: ['Change added', 'Owner added', 'Other'] };
// Records a new entry, or corrects one when `entry` is given.
function MoveDialog({ type, entry, busy, onClose, onSave }) {
  const [v, setV] = useState(entry ? { type, category: entry.category, amount: String(entry.amount), note: entry.note || '' } : { type, category: REASONS[type][0], amount: '', note: '' }); const [bad, setBad] = useState('');
  const out = v.type === 'out';
  const list = [...new Set([...REASONS[v.type], ...(entry && entry.type === v.type ? [entry.category] : [])])];
  const same = entry && v.type === entry.type && v.category === entry.category && Number(v.amount) === entry.amount && v.note.trim() === (entry.note || '');
  return <Dialog title={entry ? 'Edit entry' : out ? 'Cash out' : 'Cash in'} onClose={onClose}><form onSubmit={async (e) => { e.preventDefault(); setBad(await onSave(v)); }}>{entry && <div className="seg" role="group" aria-label="Cash in or out">{[['out', 'Cash out'], ['in', 'Cash in']].map(([k, l]) => <button type="button" key={k} aria-pressed={v.type === k} onClick={() => setV({ ...v, type: k, category: k === entry.type ? entry.category : REASONS[k][0] })}>{l}</button>)}</div>}<div className="chips" role="group" aria-label="Reason">{list.map((c) => <button type="button" key={c} aria-pressed={v.category === c} onClick={() => setV({ ...v, category: c })}>{c}</button>)}</div><Field label="Amount (₹)"><input type="number" min="1" step="any" required value={v.amount} onChange={(e) => setV({ ...v, amount: e.target.value })} /></Field><Field label="Note (optional)"><input maxLength={200} value={v.note} onChange={(e) => setV({ ...v, note: e.target.value })} /></Field>{entry && <p className="tip">The drawer total changes with it. The old entry stays on record.</p>}<Notice>{bad}</Notice><button className="btn full" disabled={busy || same}>{entry ? 'Save changes' : out ? 'Record cash out' : 'Record cash in'}</button></form></Dialog>;
}
function CloseDialog({ expected, busy, onClose, onSave }) {
  const [notes, setNotes] = useState({}); const [note, setNote] = useState(''); const [bad, setBad] = useState('');
  const counted = NOTES.reduce((s, n) => s + n * Number(notes[n] || 0), 0);
  const diff = Math.round((counted - expected) * 100) / 100;
  return <Dialog title="Count the drawer" onClose={onClose}><form onSubmit={async (e) => { e.preventDefault(); setBad(await onSave({ notes, note })); }}>
    <div className="count">{NOTES.map((n) => <label key={n}><span>₹{n}</span><input type="number" min="0" step="1" inputMode="numeric" value={notes[n] || ''} onChange={(e) => setNotes({ ...notes, [n]: e.target.value })} /><b>{money(n * Number(notes[n] || 0))}</b></label>)}</div>
    <div className="sum"><p><span>Counted</span><b>{money(counted)}</b></p><p><span>Expected</span><b>{money(expected)}</b></p><p className={`grand${diff < 0 ? ' short' : ''}`}><span>Result</span><b>{gap(diff)}</b></p></div>
    {diff !== 0 && <Field label="Why does it not match?"><input value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} /></Field>}
    <Notice>{bad}</Notice><button className="btn full" disabled={busy}>Close cash drawer</button></form></Dialog>;
}
