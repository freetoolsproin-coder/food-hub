import React, { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Check, Dialog, Empty, Field, Notice, money, useLoad } from '../ui.jsx';

const blank = { name: '', category: '', price: '', code: '', description: '', image: '', tag: '', veg: true, available: true, spiceOptions: false, ingredients: '', addons: [] };
export default function MenuPage({ call, toast }) {
  const foods = useLoad(() => call('/foods'), [call]);
  const [show, setShow] = useState('on'); const [q, setQ] = useState(''); const [category, setCategory] = useState(''); const [editing, setEditing] = useState(null);
  const items = useMemo(() => [...(foods.data || [])].sort((a, b) => a.code - b.code), [foods.data]);
  const categories = [...new Set(items.map((f) => f.category))];
  const on = items.filter((f) => f.available !== false);
  const list = (show === 'on' ? on : items.filter((f) => f.available === false)).filter((f) => (!category || f.category === category) && `${f.code} ${f.name}`.toLowerCase().includes(q.trim().toLowerCase()));
  const put = (food) => foods.set(foods.data.map((f) => (f.id === food.id ? food : f)));
  async function patch(food, body, message) { try { put(await call(`/foods/${food.id}`, { method: 'PATCH', body })); toast.show(message); } catch (e) { toast.fail(e); foods.reload(); } }
  return (
    <>
      <header className="page-head"><h1>Menu</h1><button className="btn" onClick={() => setEditing(blank)}><Plus size={17} /> Add item</button></header>
      <div className="filters"><div className="seg" role="group" aria-label="Show"><button aria-pressed={show === 'on'} onClick={() => setShow('on')}>On sale ({on.length})</button><button aria-pressed={show === 'off'} onClick={() => setShow('off')}>Hidden ({items.length - on.length})</button></div>
        <select aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)}><option value="">All categories</option>{categories.map((c) => <option key={c}>{c}</option>)}</select><input type="search" placeholder="Find an item" aria-label="Find an item" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      {show === 'off' && <Notice kind="info">Hidden items do not show in billing or to customers. Ready-made suggestions here have sample prices: set your price first, then put the item on sale.</Notice>}
      <Notice>{foods.error}</Notice>
      {foods.data && !list.length ? <Empty title="No items here" /> : <div className="scroll"><table className="table"><thead><tr><th>No.</th><th>Item</th><th>Price (₹)</th><th /></tr></thead><tbody>{list.map((f) => <tr key={f.id}><td>{f.code}</td><td><button className="text strong" onClick={() => setEditing({ ...blank, ...f, ingredients: (f.ingredients || []).join(', ') })}>{f.name}</button><small>{f.category}{f.tag ? `, ${f.tag}` : ''}</small></td>
        <td><form onSubmit={(e) => { e.preventDefault(); e.currentTarget.querySelector('input').blur(); }}><input className="mini" type="number" min="0.01" step="any" key={f.price} defaultValue={f.price} aria-label={`Price of ${f.name}`} onBlur={(e) => { const price = Number(e.target.value); if (price !== f.price) patch(f, { price: e.target.value }, `${f.name} is now ${money(price)}`); }} /></form></td>
        <td className="quick"><button className="btn ghost sm" onClick={() => patch(f, { available: f.available === false }, f.available === false ? `${f.name} is on sale` : `${f.name} is hidden`)}>{f.available === false ? 'Put on sale' : 'Hide'}</button></td></tr>)}</tbody></table></div>}
      {editing && <FoodDialog food={editing} categories={categories} onClose={() => setEditing(null)} call={call} onSaved={(food, isNew) => { if (isNew) foods.set([...foods.data, food]); else put(food); setEditing(null); toast.show(`${food.name} saved`); }} onDeleted={() => { foods.set(foods.data.filter((f) => f.id !== editing.id)); setEditing(null); toast.show('Item deleted'); }} />}
    </>
  );
}
function FoodDialog({ food, categories, onClose, call, onSaved, onDeleted }) {
  const [v, setV] = useState(food); const [bad, setBad] = useState(''); const [busy, setBusy] = useState(false);
  const text = (key) => ({ value: v[key] ?? '', onChange: (e) => setV({ ...v, [key]: e.target.value }) });
  const tick = (key) => ({ checked: Boolean(v[key]), onChange: (e) => setV({ ...v, [key]: e.target.checked }) });
  const addon = (i, key) => ({ value: v.addons[i][key], onChange: (e) => setV({ ...v, addons: v.addons.map((a, n) => (n === i ? { ...a, [key]: e.target.value } : a)) }) });
  async function run(action) { setBusy(true); setBad(''); try { await action(); } catch (e) { setBad(e.message); setBusy(false); } }
  const { name, category, price, code, description, image, tag, veg, available, spiceOptions, ingredients, addons } = v;
  return <Dialog wide title={food.id ? food.name : 'Add item'} onClose={onClose}><form onSubmit={(e) => { e.preventDefault(); run(async () => onSaved(await call(food.id ? `/foods/${food.id}` : '/foods', { method: food.id ? 'PATCH' : 'POST', body: { name, category, price, code, description, image, tag, veg, available, spiceOptions, ingredients, addons } }), !food.id)); }}>
    <div className="two"><Field label="Item name"><input required maxLength={120} {...text('name')} /></Field><Field label="Category"><input required maxLength={50} list="cats" {...text('category')} /></Field><Field label="Price (₹)"><input required type="number" min="0.01" step="any" {...text('price')} /></Field><Field label="Item number" hint="For typing on the billing screen. Empty = next number."><input type="number" min="1" max="9999" {...text('code')} /></Field></div><datalist id="cats">{categories.map((c) => <option key={c} value={c} />)}</datalist>
    <Field label="Description for customers"><input maxLength={300} {...text('description')} /></Field><Field label="Ingredients, with commas between"><input {...text('ingredients')} /></Field><div className="two"><Field label="Photo link (optional)"><input type="url" {...text('image')} /></Field><Field label="Label (optional)" hint="For example: Bestseller"><input maxLength={30} {...text('tag')} /></Field></div>
    <fieldset><legend>Extras customers can add</legend>{v.addons.map((a, i) => <div className="addon" key={i}><input aria-label={`Extra ${i + 1} name`} placeholder="Extra cheese" maxLength={50} {...addon(i, 'name')} /><input aria-label={`Extra ${i + 1} price`} type="number" min="0" step="any" placeholder="₹" {...addon(i, 'price')} /><button type="button" className="icon" aria-label={`Remove extra ${i + 1}`} onClick={() => setV({ ...v, addons: v.addons.filter((_, n) => n !== i) })}><Trash2 size={17} /></button></div>)}{v.addons.length < 10 && <button type="button" className="text" onClick={() => setV({ ...v, addons: [...v.addons, { name: '', price: '' }] })}>Add an extra</button>}</fieldset>
    <div className="ticks"><Check label="Vegetarian" {...tick('veg')} /><Check label="Customer can choose spice level" {...tick('spiceOptions')} /><Check label="On sale" {...tick('available')} /></div>
    <Notice>{bad}</Notice><button className="btn full" disabled={busy}>Save item</button>
    {food.id && <button type="button" className="text danger" onClick={() => { if (window.confirm(`Delete ${food.name}? Past bills keep it. To stop selling it for some time, hide it instead.`)) run(async () => { await call(`/foods/${food.id}`, { method: 'DELETE' }); onDeleted(); }); }}>Delete item</button>}
  </form></Dialog>;
}
