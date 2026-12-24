import React, { useMemo, useState } from 'react';
import { Empty, Notice, dayTime, useLoad } from '../ui.jsx';

// Ready portions of each item. Billing and online orders reduce the count; at 0 the item shows as sold out.
export default function Stock({ call, toast }) {
  const foods = useLoad(() => call('/foods'), [call], 20000);
  const log = useLoad(() => call('/stock/log'), [call]);
  const [show, setShow] = useState('all'); const [q, setQ] = useState(''); const [draft, setDraft] = useState({}); const [busy, setBusy] = useState(false);
  const items = useMemo(() => (foods.data || []).filter((f) => f.available !== false).sort((a, b) => a.code - b.code), [foods.data]);
  const low = items.filter((f) => f.stock !== null && f.stock <= f.lowStock);
  const list = (show === 'low' ? low : show === 'counted' ? items.filter((f) => f.stock !== null) : items).filter((f) => f.name.toLowerCase().includes(q.trim().toLowerCase()));
  async function send(changes, reason, message) {
    setBusy(true);
    try { foods.set(await call('/stock', { body: { changes, reason } })); setDraft({}); log.reload(); toast.show(message); } catch (e) { toast.fail(e); } finally { setBusy(false); }
  }
  const changes = Object.entries(draft).filter(([, v]) => v !== '').map(([id, v]) => ({ id, stock: Number(v) }));
  return (
    <>
      <header className="page-head"><h1>Stock</h1><p>Write how many plates of an item are ready. Each sale reduces the count, and the item shows as sold out at 0. Leave an item uncounted to sell it without a limit.</p></header>
      <Notice>{foods.error}</Notice>
      <div className="filters"><div className="seg" role="group" aria-label="Show">{[['all', `All (${items.length})`], ['counted', 'Counted'], ['low', `Low or sold out (${low.length})`]].map(([k, l]) => <button key={k} aria-pressed={show === k} onClick={() => setShow(k)}>{l}</button>)}</div><input type="search" placeholder="Find an item" aria-label="Find an item" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="btn" disabled={busy || !changes.length} onClick={() => send(changes, 'Count updated', `${changes.length} counts saved`)}>Save {changes.length || ''} counts</button></div>
      {foods.data && !list.length ? <Empty title="Nothing to show" /> : <div className="scroll"><table className="table"><thead><tr><th>No.</th><th>Item</th><th className="n">Ready now</th><th>New count</th><th>Quick change</th></tr></thead><tbody>{list.map((f) => <tr key={f.id}><td>{f.code}</td><td>{f.name}<small>{f.category}</small></td><td className={`n${f.stock !== null && f.stock <= f.lowStock ? ' short' : ''}`}>{f.stock === null ? 'Not counted' : f.stock === 0 ? 'Sold out' : f.stock}</td><td><input className="mini" type="number" min="0" step="1" aria-label={`New count for ${f.name}`} value={draft[f.id] ?? ''} onChange={(e) => setDraft({ ...draft, [f.id]: e.target.value })} /></td><td className="quick"><button className="btn ghost sm" disabled={busy} onClick={() => send([{ id: f.id, add: 10 }], 'Prepared more', `${f.name}: 10 added`)}>+10</button>{f.stock !== 0 && <button className="btn ghost sm" disabled={busy} onClick={() => send([{ id: f.id, stock: 0 }], 'Marked sold out', `${f.name} is sold out`)}>Sold out</button>}{f.stock > 0 && <button className="btn ghost sm" disabled={busy} onClick={() => send([{ id: f.id, add: -1 }], 'Wasted', `${f.name}: 1 wasted`)}>1 wasted</button>}{f.stock !== null && <button className="btn ghost sm" disabled={busy} onClick={() => send([{ id: f.id, stock: null }], 'Stopped counting', `${f.name} is not counted now`)}>Stop counting</button>}</td></tr>)}</tbody></table></div>}
      {log.data?.length > 0 && <details className="finished"><summary>Recent stock changes</summary><table className="table"><tbody>{log.data.map((l, i) => <tr key={i}><td>{dayTime(l.at)}</td><td>{l.name}</td><td>{l.from ?? 'not counted'} to {l.to ?? 'not counted'}</td><td>{l.reason}</td><td>{l.by}</td></tr>)}</tbody></table></details>}
    </>
  );
}
