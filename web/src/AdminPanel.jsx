import React, { useEffect, useState } from 'react';
import { Package, TrendingUp, Utensils, ShoppingBag, Plus, Pencil, Trash2, Users } from 'lucide-react';
import { apiRequest } from './auth.js';

// Whole rupees as ₹249, paise as ₹39.90.
const money = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', Number(n || 0) % 1 ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : {});
const statuses = ['Order received', 'Accepted', 'Preparing', 'Out for delivery', 'Delivered', 'Cancelled'];
const emptyDish = { name: '', restaurantId: '', category: '', price: '', veg: true, description: '', image: '', tag: '', available: true, ingredients: '', addons: [], spiceOptions: false };
// One order line for the kitchen: "2 × Biryani (Extra raita, Spicy) – “less oil”"
const describeItem = (i) => {
  const extras = [...(i.addons || []).map((a) => a.name), i.spice ? `${i.spice} spice` : ''].filter(Boolean);
  return `${i.qty} × ${i.name}${extras.length ? ` (${extras.join(', ')})` : ''}${i.note ? ` – “${i.note}”` : ''}`;
};

export default function AdminPanel({ token, restaurants, onCatalogueChange, onAuthExpired }) {
  const [summary, setSummary] = useState(null);
  const [orders, setOrders] = useState([]);
  const [foods, setFoods] = useState([]);
  const [form, setForm] = useState(emptyDish);
  const [editingId, setEditingId] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function call(path, options) {
    try {
      return await apiRequest(path, { token, ...options });
    } catch (requestError) {
      if (requestError.status === 401) onAuthExpired();
      throw requestError;
    }
  }

  async function load() {
    try {
      const [s, o, f] = await Promise.all([call('/admin/summary'), call('/admin/orders'), call('/admin/foods')]);
      setSummary(s); setOrders(o); setFoods(f);
    } catch (requestError) {
      setError(requestError.message);
    }
  }
  useEffect(() => { load(); }, [token]);

  const categories = [...new Set(foods.map((f) => f.category))].sort();
  const restaurantName = (id) => restaurants.find((r) => r.id === id)?.name || 'Unknown restaurant';
  const field = (key) => (event) => setForm({ ...form, [key]: event.target.type === 'checkbox' ? event.target.checked : event.target.value });

  function startEdit(food) {
    setEditingId(food.id);
    setForm({ ...emptyDish, ...food, price: String(food.price), tag: food.tag || '', available: food.available !== false, ingredients: (food.ingredients || []).join(', '), addons: (food.addons || []).map((a) => ({ ...a, price: String(a.price) })), spiceOptions: food.spiceOptions === true });
    setMessage(''); setError('');
    document.getElementById('dish-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function resetForm() { setEditingId(null); setForm(emptyDish); }
  const setAddon = (index, key) => (event) => setForm({ ...form, addons: form.addons.map((a, i) => (i === index ? { ...a, [key]: event.target.value } : a)) });
  const addAddon = () => setForm({ ...form, addons: [...form.addons, { name: '', price: '' }] });
  const removeAddon = (index) => setForm({ ...form, addons: form.addons.filter((_, i) => i !== index) });

  async function saveDish(event) {
    event.preventDefault();
    setBusy(true); setError(''); setMessage('');
    const body = {
      name: form.name, restaurantId: form.restaurantId, category: form.category, price: Number(form.price),
      veg: Boolean(form.veg), description: form.description, image: form.image, tag: form.tag, available: Boolean(form.available),
      ingredients: form.ingredients.split(',').map((x) => x.trim()).filter(Boolean),
      addons: form.addons.filter((a) => a.name.trim() || String(a.price).trim()).map((a) => ({ ...(a.id ? { id: a.id } : {}), name: a.name, price: a.price === '' ? '' : Number(a.price) })),
      spiceOptions: Boolean(form.spiceOptions),
    };
    try {
      if (editingId) {
        await call(`/admin/foods/${editingId}`, { method: 'PATCH', body });
        setMessage(`Saved changes to “${form.name}”.`);
      } else {
        await call('/admin/foods', { method: 'POST', body });
        setMessage(`Added “${form.name}” to the menu.`);
      }
      resetForm();
      await load();
      onCatalogueChange();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  async function quickUpdate(food, changes, label) {
    setError(''); setMessage('');
    try {
      await call(`/admin/foods/${food.id}`, { method: 'PATCH', body: changes });
      setMessage(label);
      await load();
      onCatalogueChange();
    } catch (requestError) { setError(requestError.message); }
  }

  async function removeDish(food) {
    setError(''); setMessage('');
    try {
      await call(`/admin/foods/${food.id}`, { method: 'DELETE' });
      setConfirmDelete(null);
      if (editingId === food.id) resetForm();
      setMessage(`Deleted “${food.name}”.`);
      await load();
      onCatalogueChange();
    } catch (requestError) { setError(requestError.message); }
  }

  async function updateStatus(id, status) {
    setError('');
    try {
      const updated = await call(`/admin/orders/${id}/status`, { method: 'PATCH', body: { status } });
      setOrders((current) => current.map((o) => (o.id === id ? updated : o)));
    } catch (requestError) { setError(requestError.message); }
  }

  return (
    <main className="page admin-page">
      <div className="admin-head">
        <div><div className="eyebrow">FOODHUB CONTROL CENTRE</div><h1>Admin dashboard</h1><p>Manage your menu, prices and orders.</p></div>
        <span className="demo-pill">ADMIN</span>
      </div>
      {error && <div className="auth-error" role="alert">{error}</div>}
      {message && <div className="auth-message" role="status">{message}</div>}

      <div className="metrics">
        <div className="metric"><span>Total orders</span><b>{summary?.orders ?? '–'}</b><Package /></div>
        <div className="metric"><span>Gross sales</span><b>{money(summary?.revenue)}</b><TrendingUp /></div>
        <div className="metric"><span>Customers</span><b>{summary?.customers ?? '–'}</b><Users /></div>
        <div className="metric"><span>Dishes</span><b>{summary?.foods ?? '–'}</b><ShoppingBag /></div>
      </div>

      <form className="panel dish-form" id="dish-form" onSubmit={saveDish}>
        <div className="table-head"><h2>{editingId ? 'Edit dish' : 'Add a new dish'}</h2>{editingId && <button type="button" className="link-btn" onClick={resetForm}>Cancel editing</button>}</div>
        <div className="form-grid">
          <label>Dish name<input required minLength="2" maxLength="120" value={form.name} onChange={field('name')} placeholder="e.g. Mango Lassi" /></label>
          <label>Restaurant<select required value={form.restaurantId} onChange={field('restaurantId')}><option value="">Choose a restaurant</option>{restaurants.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
          <label>Category<input required maxLength="50" list="admin-categories" value={form.category} onChange={field('category')} placeholder="Pick or type a new one" /><datalist id="admin-categories">{categories.map((c) => <option key={c} value={c} />)}</datalist></label>
          <label>Price (₹)<input required type="number" min="0.01" max="100000" step="0.01" value={form.price} onChange={field('price')} placeholder="e.g. 149" /></label>
          <label className="wide">Description<textarea maxLength="300" value={form.description} onChange={field('description')} placeholder="Short description shown on the menu" /></label>
          <label className="wide">Image URL (optional)<input type="url" value={form.image} onChange={field('image')} placeholder="https://…" /></label>
          <label>Tag (optional)<input maxLength="30" value={form.tag} onChange={field('tag')} placeholder="e.g. Bestseller" /></label>
          <label className="wide">Ingredients (comma-separated)<input maxLength="1000" value={form.ingredients} onChange={field('ingredients')} placeholder="e.g. Basmati rice, Chicken, Saffron, Mint" /></label>
          <div className="wide addon-editor">
            <span className="addon-title">Extras customers can add (optional)</span>
            {form.addons.map((a, i) => (
              <div className="addon-row" key={a.id || `new-${i}`}>
                <input aria-label={`Extra ${i + 1} name`} maxLength="50" value={a.name} onChange={setAddon(i, 'name')} placeholder="e.g. Extra cheese" />
                <span className="rupee">₹</span>
                <input aria-label={`Extra ${i + 1} price`} type="number" min="0" max="10000" step="0.01" value={a.price} onChange={setAddon(i, 'price')} placeholder="0" />
                <button type="button" className="link-btn" onClick={() => removeAddon(i)} aria-label={`Remove extra ${i + 1}`}><Trash2 size={14} /></button>
              </div>
            ))}
            {form.addons.length < 10 && <button type="button" className="link-btn" onClick={addAddon}><Plus size={13} /> Add an extra</button>}
          </div>
          <div className="checks">
            <label className="check"><input type="checkbox" checked={form.veg} onChange={field('veg')} /> Vegetarian</label>
            <label className="check"><input type="checkbox" checked={form.spiceOptions} onChange={field('spiceOptions')} /> Customer can choose spice level</label>
            <label className="check"><input type="checkbox" checked={form.available} onChange={field('available')} /> Available to order</label>
          </div>
        </div>
        <button className="primary" type="submit" disabled={busy}>{busy ? 'Saving…' : editingId ? 'Save changes' : <>Add dish <Plus size={15} /></>}</button>
      </form>

      <div className="panel admin-table">
        <div className="table-head"><h2>Menu <span>{foods.length} dishes</span></h2><span>Change a price and press Enter to save</span></div>
        {foods.length === 0 ? <div className="empty">No dishes yet. Add one above.</div> : foods.map((food) => (
          <div className={'admin-dish' + (food.available === false ? ' unavailable' : '')} key={food.id}>
            <img src={food.image} alt="" loading="lazy" />
            <div><b>{food.name}</b><small>{restaurantName(food.restaurantId)} · {food.category} · {food.veg ? 'Veg' : 'Non-veg'}{food.addons?.length ? ` · ${food.addons.length} extras` : ''}{food.available === false ? ' · Hidden' : ''}</small></div>
            <form className="price-edit" onSubmit={(e) => { e.preventDefault(); const price = Number(new FormData(e.currentTarget).get('price')); if (price !== food.price) quickUpdate(food, { price }, `Price of “${food.name}” set to ${money(price)}.`); }}>
              <span>₹</span><input name="price" type="number" min="0.01" max="100000" step="0.01" defaultValue={food.price} key={food.price} aria-label={`Price of ${food.name}`} />
            </form>
            <div className="row-actions">
              <button type="button" onClick={() => quickUpdate(food, { available: food.available === false }, food.available === false ? `“${food.name}” is back on the menu.` : `“${food.name}” is hidden from customers.`)}>{food.available === false ? 'Show' : 'Hide'}</button>
              <button type="button" onClick={() => startEdit(food)} aria-label={`Edit ${food.name}`}><Pencil size={14} /></button>
              {confirmDelete === food.id
                ? <button type="button" className="danger" onClick={() => removeDish(food)}>Confirm delete</button>
                : <button type="button" onClick={() => setConfirmDelete(food.id)} aria-label={`Delete ${food.name}`}><Trash2 size={14} /></button>}
            </div>
          </div>
        ))}
      </div>

      <div className="panel admin-table">
        <div className="table-head"><h2>Orders <span>{orders.length}</span></h2><span>Saved on the server</span></div>
        {orders.length === 0 ? <div className="empty">No orders yet. Place a test order from the storefront.</div> : orders.map((o) => (
          <div className="admin-order" key={o.id}>
            <div><b>{o.id}</b><small>{o.customer} · {o.items.map(describeItem).join(' | ')} · {new Date(o.createdAt).toLocaleString('en-IN')}{o.coupon ? ` · Coupon ${o.coupon} (−${money(o.discount)})` : ''}</small></div>
            <b>{money(o.total)}</b>
            <select value={o.status} onChange={(e) => updateStatus(o.id, e.target.value)}>{statuses.map((s) => <option key={s}>{s}</option>)}</select>
          </div>
        ))}
      </div>
    </main>
  );
}
