import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Clock, Minus, Pause, Pencil, Play, Plus, Printer, Search, Trash2 } from 'lucide-react';
import UpiQr from '../UpiQr.jsx';
import { Check, Dialog, Empty, Field, Notice, go, lineDetail, money, plural, time, useLoad } from '../ui.jsx';
import { requestId } from '../auth.js';
import { NOTE_MAX, SPICE_LEVELS, computeBill, lineKey, parseLineKey, unitPrice } from '../../../shared/pricing.js';
import { printBill, printKitchen } from './print.js';

const blank = () => ({ lines: {}, type: 'Dine-in', table: '', customer: '', mobile: '', discount: '', reason: '', note: '' });
const read = (key, other) => { try { return JSON.parse(localStorage.getItem(key)) || other; } catch { return other; } };
const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage is full or blocked */ } };

export default function Billing({ call, hotel, info, refresh, toast, base }) {
  const foods = useLoad(() => call('/foods'), [call], 30000);
  const billKey = `fh-bill-${hotel.id}`;
  const heldKey = `fh-held-${hotel.id}`;
  const [bill, setBill] = useState(() => ({ ...blank(), ...read(billKey, {}) }));
  const [held, setHeld] = useState(() => read(heldKey, []));
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [editing, setEditing] = useState('');
  const [paying, setPaying] = useState(false);
  const [done, setDone] = useState(null);
  const [view, setView] = useState('bill'); // the right side shows this bill, or the ones on hold
  const [naming, setNaming] = useState(false);
  const search = useRef(null);
  const billRef = useRef(null);
  const [atBill, setAtBill] = useState(false); // on a phone the bill sits below the items
  useEffect(() => { if (!billRef.current) return undefined; const o = new IntersectionObserver(([e]) => setAtBill(e.isIntersecting), { threshold: 0.1 }); o.observe(billRef.current); return () => o.disconnect(); }, [Boolean(foods.data), info.drawerOpen]);
  // An unfinished bill survives a refresh or a power cut.
  useEffect(() => write(billKey, bill), [bill]);
  useEffect(() => write(heldKey, held), [held]);
  useEffect(() => {
    const on = (e) => { if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) { e.preventDefault(); search.current?.focus(); } };
    window.addEventListener('keydown', on); return () => window.removeEventListener('keydown', on);
  }, []);

  const menu = useMemo(() => (foods.data || []).filter((f) => f.available !== false).sort((a, b) => a.code - b.code), [foods.data]);
  const categories = useMemo(() => [...new Set(menu.map((f) => f.category))], [menu]);
  const q = query.trim().toLowerCase();
  const shown = menu.filter((f) => (q ? String(f.code) === q || f.name.toLowerCase().includes(q) : !category || f.category === category));
  const lines = Object.entries(bill.lines).map(([key, qty]) => {
    const o = parseLineKey(key);
    const food = menu.find((f) => f.id === o.foodId);
    return food && { key, qty, food, ...o, unit: unitPrice(food, o.addons), addonList: (food.addons || []).filter((a) => o.addons.includes(a.id)) };
  }).filter(Boolean);
  const count = lines.reduce((n, l) => n + l.qty, 0);
  const qtyOf = (id) => lines.filter((l) => l.food.id === id).reduce((n, l) => n + l.qty, 0);
  const subtotal = lines.reduce((s, l) => s + l.unit * l.qty, 0);
  const total = computeBill({ subtotal, hotel, manualDiscount: bill.discount });
  const patch = (x) => setBill((b) => ({ ...b, ...x }));

  function change(key, by) {
    const food = menu.find((f) => f.id === parseLineKey(key).foodId);
    if (by > 0 && food.stock !== null && qtyOf(food.id) + by > food.stock) { toast.fail(new Error(food.stock ? `Only ${food.stock} ${food.name} left` : `${food.name} is sold out`)); return; }
    setView('bill');
    setBill((b) => { const next = { ...b.lines, [key]: (b.lines[key] || 0) + by }; if (next[key] <= 0) delete next[key]; return { ...b, lines: next }; });
  }
  function enter(e) {
    e.preventDefault();
    const hit = menu.find((f) => String(f.code) === q) || (shown.length === 1 && shown[0]);
    if (hit) { change(hit.id, 1); setQuery(''); }
  }
  function clear() { setBill(blank()); setEditing(''); }
  const parked = (more) => ({ ...bill, ...more, id: requestId(), at: new Date().toISOString(), count, total: total.total });
  const nameOf = (h) => (h.type === 'Dine-in' && h.table ? `Table ${h.table}` : h.customer || h.type);
  function hold(more = {}) { const h = parked(more); setHeld((list) => [...list, h]); clear(); setNaming(false); toast.show(`${nameOf(h)} is on hold`); }
  // A bill with a table or a name can be found again; any other one is asked for a name first.
  const askHold = () => (bill.customer || (bill.type === 'Dine-in' && bill.table) ? hold() : setNaming(true));
  function resume(h) {
    const { id, at: _a, count: _c, total: _t, ...saved } = h;
    const now = count ? parked() : null;
    setHeld((list) => [...list.filter((x) => x.id !== id), ...(now ? [now] : [])]);
    setBill(saved); setEditing(''); setView('bill');
    if (now) toast.show(`The bill you were on (${nameOf(now)}) is on hold now`);
  }
  const waiting = [...held].sort((x, y) => (x.at < y.at ? -1 : 1)).map((h) => {
    const items = Object.entries(h.lines).map(([key, qty]) => { const o = parseLineKey(key); const food = menu.find((f) => f.id === o.foodId); return food && { qty, name: food.name, amount: unitPrice(food, o.addons) * qty }; }).filter(Boolean);
    return { h, title: nameOf(h), items, total: computeBill({ subtotal: items.reduce((n, i) => n + i.amount, 0), hotel, manualDiscount: h.discount }).total };
  });
  const tablesHeld = new Set(held.filter((h) => h.type === 'Dine-in' && h.table).map((h) => h.table));
  const line = lines.find((l) => l.key === editing);

  if (foods.data && !info.drawerOpen && !count) return <Empty title="Open the cash drawer to start billing"><p>Count the cash in the drawer once at the start of the day. After that, every bill is matched to it.</p><button className="btn" onClick={() => go(`${base}/cash`)}>Open cash drawer</button></Empty>;
  return (
    <div className="pos">
      <section className="pos-items" aria-label="Items">
        <form className="find" onSubmit={enter} role="search"><Search size={18} /><input ref={search} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Item number or name, then Enter" aria-label="Find an item by number or name" /></form>
        <div className="tabs" role="group" aria-label="Categories"><button aria-pressed={!category && !q} onClick={() => { setCategory(''); setQuery(''); }}>All</button>{categories.map((c) => <button key={c} aria-pressed={category === c && !q} onClick={() => { setCategory(c); setQuery(''); }}>{c}</button>)}</div>
        <Notice>{foods.error}</Notice>
        <div className="tiles">
          {shown.map((f) => {
            const n = qtyOf(f.id); const out = f.stock === 0;
            return <button key={f.id} className={`tile${n ? ' on' : ''}`} disabled={out} onClick={() => change(f.id, 1)}><small>{f.code}</small><b>{f.name}</b><span>{out ? 'Sold out' : money(f.price)}{!out && f.stock !== null && f.stock <= f.lowStock && <i>{f.stock} left</i>}</span>{n > 0 && <em aria-label={`${n} on this bill`}>{n}</em>}</button>;
          })}
          {foods.data && !shown.length && <Empty title="No item found">Check the number or name.</Empty>}
        </div>
      </section>

      <section className="pos-bill" ref={billRef} aria-label="Current bill">
        <div className="bill-tabs" role="group" aria-label="Show"><button aria-pressed={view === 'bill'} onClick={() => setView('bill')}>Current bill{count > 0 && <em>{count}</em>}</button><button aria-pressed={view === 'held'} onClick={() => setView('held')}><Pause size={16} /> On hold{held.length > 0 && <em className="hot">{held.length}</em>}</button></div>
        {view === 'held' ? <HeldBills list={waiting} ready={Boolean(foods.data)} busy={count > 0} onResume={resume} onDelete={(h) => { setHeld((list) => list.filter((x) => x.id !== h.id)); toast.show(`${nameOf(h)} deleted`); }} /> : <>
        <div className="bill-type">
          <div className="seg" role="group" aria-label="Order type">{['Dine-in', 'Takeaway'].map((t) => <button key={t} aria-pressed={bill.type === t} onClick={() => patch({ type: t })}>{t}</button>)}</div>
          {bill.type === 'Dine-in' && hotel.tables > 0 && <select aria-label="Table" value={bill.table} onChange={(e) => patch({ table: e.target.value })}><option value="">No table</option>{Array.from({ length: hotel.tables }, (_, i) => <option key={i} value={String(i + 1)}>Table {i + 1}{tablesHeld.has(String(i + 1)) ? ' (on hold)' : ''}</option>)}</select>}
        </div>
        <ul className="lines">
          {lines.map((l) => (
            <li key={l.key}>
              <button className="line-name" onClick={() => setEditing(l.key)}><b>{l.food.name}</b><small>{lineDetail({ addons: l.addonList, spice: l.spice, note: l.note }) || <><Pencil size={11} /> Add request</>}</small></button>
              <div className="step"><button onClick={() => change(l.key, -1)} aria-label={`One less ${l.food.name}`}><Minus size={16} /></button><b>{l.qty}</b><button onClick={() => change(l.key, 1)} aria-label={`One more ${l.food.name}`}><Plus size={16} /></button></div>
              <b className="amt">{money(l.unit * l.qty)}</b>
            </li>))}
          {!lines.length && <Empty title="No items yet">Tap an item to add it.</Empty>}
        </ul>
        <div className="sum">
          {total.discount > 0 && <p><span>Discount</span><b>−{money(total.discount)}</b></p>}
          {total.gstRate > 0 && <p><span>GST {total.gstRate}%{hotel.pricesIncludeGst ? ' (in price)' : ''}</span><b>{money(total.tax)}</b></p>}
          {total.roundOff !== 0 && <p><span>Round off</span><b>{money(total.roundOff)}</b></p>}
          <p className="grand"><span>{plural(count, 'item')}</span><b>{money(total.total)}</b></p>
        </div>
        <div className="bill-actions"><button className="btn ghost" disabled={!count} onClick={askHold}><Pause size={16} /> Hold</button><button className="btn ghost" disabled={!count} onClick={() => { if (window.confirm('Remove all items from this bill?')) clear(); }}><Trash2 size={16} /> Clear</button><button className="btn pay" disabled={!count} onClick={() => setPaying(true)}>Take payment</button></div></>}
      </section>

      {count > 0 && !atBill && <button className="btn pay to-bill" onClick={() => billRef.current.scrollIntoView({ block: 'start' })}><span>{plural(count, 'item')}, {money(total.total)}</span><span>See bill</span></button>}
      {!count && held.length > 0 && !atBill && <button className="btn to-bill" onClick={() => { setView('held'); billRef.current.scrollIntoView({ block: 'start' }); }}><span>{plural(held.length, 'bill')} on hold</span><span>See</span></button>}
      {naming && <HoldDialog bill={bill} tables={hotel.tables} tablesHeld={tablesHeld} onClose={() => setNaming(false)} onSave={hold} />}
      {line && <LineDialog line={line} onClose={() => setEditing('')} onSave={(options) => { const key = lineKey(line.food.id, options); setBill((b) => { const next = { ...b.lines }; delete next[line.key]; next[key] = (next[key] || 0) + line.qty; return { ...b, lines: next }; }); setEditing(''); }} />}
      {paying && <PayDialog {...{ bill, patch, total, subtotal, hotel, lines, call }} onClose={() => setPaying(false)} onDone={(order) => { setPaying(false); clear(); setDone(order); foods.reload(); refresh(); }} />}
      {done && <Dialog title={`Bill ${done.billNo}`} onClose={() => setDone(null)}>
        <div className="big-num"><p>Token</p><strong>{done.token}</strong><p>{money(done.total)} received</p>{done.change > 0 && <p className="change">Give back <b>{money(done.change)}</b></p>}</div>
        <div className="row"><button className="btn ghost" onClick={() => printKitchen(done)}><Printer size={16} /> Kitchen slip</button><button className="btn ghost" onClick={() => printBill(done, hotel)}><Printer size={16} /> Print bill</button></div>
        <button className="btn full" autoFocus onClick={() => setDone(null)}>New bill</button>
      </Dialog>}
    </div>
  );
}

const ago = (at) => { const m = Math.max(0, Math.floor((Date.now() - Date.parse(at)) / 60000)); return m < 1 ? 'Just now' : m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)} h ${m % 60} min` : plural(Math.floor(m / 1440), 'day'); };

// Bills on hold, the longest waiting first. Each says whose it is, what is in it and what it comes to.
function HeldBills({ list, ready, busy, onResume, onDelete }) {
  const [sure, setSure] = useState('');
  if (!list.length) return <div className="held-list"><Empty title="No bills on hold">Press Hold on a bill to keep it here while you serve someone else.</Empty></div>;
  return <div className="held-list">{busy && <p className="tip">The bill you are on now moves here when you continue another.</p>}<ul>{list.map(({ h, title, items, total }) => <li key={h.id}>
    <header><div><b>{title}</b><small>{[title === h.type ? '' : h.type, plural(items.reduce((n, i) => n + i.qty, 0), 'item')].filter(Boolean).join(', ')}</small></div><strong>{ready ? money(total) : money(h.total)}</strong></header>
    <p className="held-items">{items.slice(0, 4).map((i) => `${i.qty} ${i.name}`).join(', ')}{items.length > 4 ? `, and ${items.length - 4} more` : ''}</p>
    <p className="held-time"><Clock size={15} /> {ago(h.at)}<span>since {time(h.at)}</span></p>
    {sure === h.id ? <div className="held-actions" role="alert"><span>Delete this bill?</span><button className="btn danger" onClick={() => { setSure(''); onDelete(h); }}>Delete</button><button className="btn ghost" autoFocus onClick={() => setSure('')}>Keep</button></div>
      : <div className="held-actions"><button className="btn" onClick={() => onResume(h)} aria-label={`Continue ${title}, ${money(total)}`}><Play size={16} /> Continue bill</button><button className="btn ghost" onClick={() => setSure(h.id)} aria-label={`Delete ${title}`}><Trash2 size={17} /></button></div>}
  </li>)}</ul></div>;
}
function HoldDialog({ bill, tables, tablesHeld, onClose, onSave }) {
  const [name, setName] = useState(''); const [table, setTable] = useState('');
  const dine = bill.type === 'Dine-in' && tables > 0;
  return <Dialog title="Hold this bill" onClose={onClose}><form onSubmit={(e) => { e.preventDefault(); onSave({ customer: name.trim(), ...(table ? { table } : {}) }); }}>
    <p>{dine ? 'Choose the table or write a name' : 'Write a name'}, so you can find it quickly later.</p>
    {dine && <div className="table-pick" role="group" aria-label="Table">{Array.from({ length: tables }, (_, i) => String(i + 1)).map((t) => <button type="button" key={t} aria-pressed={table === t} aria-label={`Table ${t}${tablesHeld.has(t) ? ', already on hold' : ''}`} className={tablesHeld.has(t) ? 'taken' : ''} onClick={() => setTable(table === t ? '' : t)}>{t}</button>)}</div>}
    {dine && tablesHeld.size > 0 && <p className="tip">Yellow tables already have a bill on hold.</p>}
    <Field label={`Name${dine ? ' (optional)' : ''}`}><input autoFocus={!dine} maxLength={60} value={name} placeholder="For example: Ravi, blue shirt" onChange={(e) => setName(e.target.value)} /></Field>
    <button className="btn full"><Pause size={16} /> {name.trim() || table ? 'Hold bill' : 'Hold without a name'}</button></form></Dialog>;
}

function LineDialog({ line, onClose, onSave }) {
  const [addons, setAddons] = useState(line.addons); const [spice, setSpice] = useState(line.spice); const [note, setNote] = useState(line.note);
  const quick = ['Less spicy', 'Less oil', 'No onion', 'Extra crispy', 'Parcel'];
  return <Dialog title={line.food.name} onClose={onClose}><form onSubmit={(e) => { e.preventDefault(); onSave({ addons, spice, note }); }}>
    {line.food.addons?.length > 0 && <div className="chips" role="group" aria-label="Extras">{line.food.addons.map((a) => <button type="button" key={a.id} aria-pressed={addons.includes(a.id)} onClick={() => setAddons(addons.includes(a.id) ? addons.filter((x) => x !== a.id) : [...addons, a.id])}>{a.name}{a.price ? ` +${money(a.price)}` : ''}</button>)}</div>}
    {line.food.spiceOptions && <div className="chips" role="group" aria-label="Spice">{SPICE_LEVELS.map((s) => <button type="button" key={s} aria-pressed={spice === s} onClick={() => setSpice(spice === s ? '' : s)}>{s}</button>)}</div>}
    <Field label="Request for the kitchen"><input value={note} maxLength={NOTE_MAX} onChange={(e) => setNote(e.target.value)} /></Field>
    <div className="chips">{quick.map((t) => <button type="button" key={t} aria-pressed={note.includes(t)} onClick={() => setNote(note.includes(t) ? note.split(', ').filter((x) => x !== t).join(', ') : [note, t].filter(Boolean).join(', ').slice(0, NOTE_MAX))}>{t}</button>)}</div>
    <button className="btn full">Save</button></form></Dialog>;
}

function PayDialog({ bill, patch, total, hotel, lines, call, onClose, onDone }) {
  const [mode, setMode] = useState('Cash'); const [given, setGiven] = useState(''); const [split, setSplit] = useState({ Cash: '', UPI: '', Card: '' });
  const [verifiedUpi, setVerifiedUpi] = useState(null);
  const [problem, setProblem] = useState(''); const [busy, setBusy] = useState(false);
  const id = useRef(requestId()); // the same id on every retry, so one sale is billed once
  const due = total.total;
  const upiAmount = mode === 'UPI' ? due : mode === 'Split' ? Number(split.UPI) : 0;
  const needsUpiCheck = upiAmount > 0 && verifiedUpi !== upiAmount;
  const splitSum = Object.values(split).reduce((s, x) => s + Number(x || 0), 0);
  const change = mode === 'Cash' && given !== '' ? Number(given) - due : 0;
  const notes = [...new Set([due, ...[50, 100, 200, 500].map((n) => Math.ceil(due / n) * n)])].filter((n) => n > 0).slice(0, 5);
  async function submit(e) {
    e.preventDefault();
    setProblem('');
    if (mode === 'Cash' && given !== '' && change < 0) { setProblem(`The customer still has to give ${money(-change)}`); return; }
    if (mode === 'Split' && Math.abs(splitSum - due) > 0.001) { setProblem(splitSum < due ? `${money(due - splitSum)} is still to be paid` : `That is ${money(splitSum - due)} too much`); return; }
    if (needsUpiCheck) { setProblem('Check the incoming UPI transaction before saving'); return; }
    if (total.discount > 0 && bill.reason.trim().length < 3) { setProblem('Write why the discount was given'); return; }
    setBusy(true);
    try {
      onDone(await call('/bills', { body: {
        requestId: id.current, type: bill.type, table: bill.table, customer: bill.customer, mobile: bill.mobile, note: bill.note, discount: Number(bill.discount) || 0, discountReason: bill.reason,
        items: lines.map((l) => ({ id: l.food.id, qty: l.qty, addons: l.addons, spice: l.spice, note: l.note })),
        payments: mode === 'Split' ? Object.entries(split).filter(([, a]) => Number(a) > 0).map(([m, a]) => ({ mode: m, amount: Number(a) })) : [{ mode, amount: due }],
        ...(mode === 'Cash' && given !== '' ? { cashReceived: Number(given) } : {}),
      } }));
    } catch (error) { setProblem(error.message); setBusy(false); }
  }
  return <Dialog title="Take payment" onClose={onClose}><form onSubmit={submit}>
    <p className="due">{money(due)}</p>
    <div className="seg four" role="group" aria-label="Paid by">{['Cash', 'UPI', 'Card', 'Split'].map((m) => <button type="button" key={m} aria-pressed={mode === m} onClick={() => { setMode(m); setVerifiedUpi(null); setProblem(''); }}>{m}</button>)}</div>
    {mode === 'Cash' && <><Field label="Cash given (optional)"><input type="number" inputMode="decimal" min="0" step="any" value={given} onChange={(e) => setGiven(e.target.value)} /></Field><div className="chips">{notes.map((n) => <button type="button" key={n} aria-pressed={Number(given) === n} onClick={() => setGiven(String(n))}>{money(n)}</button>)}</div>{change > 0 && <p className="change">Give back <b>{money(change)}</b></p>}</>}
    {mode === 'Split' && <div className="three">{['Cash', 'UPI', 'Card'].map((m) => <Field key={m} label={m}><input type="number" inputMode="decimal" min="0" step="any" value={split[m]} onChange={(e) => { setSplit({ ...split, [m]: e.target.value }); if (m === 'UPI') setVerifiedUpi(null); }} /></Field>)}</div>}
    {upiAmount > 0 && <><UpiQr hotel={hotel} amount={upiAmount} /><Check label={`I checked that ${money(upiAmount)} arrived in the hotel’s UPI account`} checked={!needsUpiCheck} onChange={(e) => setVerifiedUpi(e.target.checked ? upiAmount : null)} /></>}
    <details open={Boolean(bill.discount || bill.mobile)}><summary>Discount and customer details</summary>
      <div className="two"><Field label="Discount in ₹"><input type="number" min="0" max={total.subtotal} step="any" value={bill.discount} onChange={(e) => patch({ discount: e.target.value })} /></Field><Field label="Reason"><input value={bill.reason} maxLength={100} onChange={(e) => patch({ reason: e.target.value })} /></Field>
        <Field label="Customer name"><input value={bill.customer} maxLength={60} onChange={(e) => patch({ customer: e.target.value })} /></Field><Field label="Mobile number"><input type="tel" value={bill.mobile} maxLength={16} onChange={(e) => patch({ mobile: e.target.value })} /></Field></div></details>
    <Notice>{problem}</Notice><button className="btn pay full" disabled={busy || needsUpiCheck}>{busy ? 'Saving…' : 'Save bill'}</button></form></Dialog>;
}
