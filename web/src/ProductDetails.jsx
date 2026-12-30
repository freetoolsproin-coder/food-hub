import React, { useEffect, useState } from 'react';
import { ArrowLeft, Heart, Minus, Plus, Star } from 'lucide-react';
import SafeImage from './SafeImage.jsx';
import { Empty, VegMark, money } from './ui.jsx';
import { Dish } from './customer/Dish.jsx';
import { NOTE_MAX, SPICE_LEVELS, unitPrice } from '../../shared/pricing.js';

export default function ProductDetails({ dishId, foods, lines, loading, change, favourite, favourites, onAddToCart, onCategory, onViewCart }) {
  const food = foods.find((f) => f.id === dishId);
  const [picked, setPicked] = useState([]); const [spice, setSpice] = useState(''); const [note, setNote] = useState(''); const [qty, setQty] = useState(1);
  useEffect(() => { setPicked([]); setSpice(''); setNote(''); setQty(1); }, [dishId]);
  if (!food) return <main className="cust-page"><Empty title={loading ? 'Loading dish…' : 'This dish is not available'}>{!loading && <>It may be off the menu for now.<br /><button type="button" className="btn" onClick={() => onCategory()}>See the menu</button></>}</Empty></main>;

  const addons = food.addons || [];
  const each = unitPrice(food, picked);
  const count = (id) => lines.filter((l) => l.food.id === id).reduce((n, l) => n + l.qty, 0);
  const inCart = count(food.id);
  const fav = favourites.includes(food.id);
  const toggle = (id) => setPicked((now) => (now.includes(id) ? now.filter((x) => x !== id) : [...now, id]));
  const add = () => { onAddToCart(food.id, { addons: picked, spice, note }, qty); setQty(1); };
  const more = foods.filter((f) => f.category === food.category && f.restaurantId === food.restaurantId && f.id !== food.id && !f.soldOut).slice(0, 4);

  return <main className="cust-page dish-page">
    <button type="button" className="text back-link" onClick={() => onCategory(food.category)}><ArrowLeft size={18} /> {food.category}</button>
    <article>
      <div className="dish-photo"><SafeImage src={food.image} alt={food.name} /></div>
      <div className="dish-info">
        <header><h1>{food.name}</h1><button type="button" className="icon heart" aria-label={`${fav ? 'Remove from' : 'Add to'} favourites: ${food.name}`} aria-pressed={fav} onClick={() => favourite(food.id)}><Heart size={22} fill={fav ? 'currentColor' : 'none'} /></button></header>
        <p className="dish-line"><strong>{money(food.price)}</strong><span><VegMark veg={food.veg} /> {food.veg ? 'Veg' : 'Non-veg'}</span><span>Item {food.code}</span>{food.ratingCount > 0 && <span className="rated"><Star size={15} fill="currentColor" /> {food.rating} <small>({food.ratingCount})</small></span>}{food.left && <span className="short">Only {food.left} left</span>}</p>
        {food.description && <p>{food.description}</p>}
        {food.ingredients?.length > 0 && <p className="tip">Made with {food.ingredients.join(', ').toLowerCase()}.</p>}
        {addons.length > 0 && <fieldset><legend>Add extras</legend>{addons.map((a) => <label className="extra" key={a.id}><input type="checkbox" checked={picked.includes(a.id)} onChange={() => toggle(a.id)} /><span>{a.name}</span><b>{a.price ? `+ ${money(a.price)}` : 'Free'}</b></label>)}</fieldset>}
        {food.spiceOptions && <fieldset><legend>Spice</legend><div className="chips" role="group" aria-label="Spice">{['', ...SPICE_LEVELS].map((level) => <button type="button" key={level || 'regular'} aria-pressed={spice === level} onClick={() => setSpice(level)}>{level || 'Regular'}</button>)}</div></fieldset>}
        <div className="field"><label htmlFor="dish-note">Note for the kitchen</label><textarea id="dish-note" rows={2} value={note} maxLength={NOTE_MAX} onChange={(e) => setNote(e.target.value)} placeholder="For example, less oil or no onion" /></div>
        <div className="buy-bar">
          {inCart > 0 && <p role="status">{inCart} in your cart <button type="button" className="text" onClick={onViewCart}>View cart</button></p>}
          <div className="step"><button type="button" onClick={() => setQty((n) => Math.max(1, n - 1))} aria-label="One less" disabled={qty === 1}><Minus size={17} /></button><b aria-live="polite">{qty}</b><button type="button" onClick={() => setQty((n) => Math.min(20, n + 1))} aria-label="One more"><Plus size={17} /></button></div>
          <button type="button" className="btn" onClick={add} disabled={food.soldOut}>{food.soldOut ? 'Sold out' : `Add to cart, ${money(each * qty)}`}</button>
        </div>
      </div>
    </article>
    {more.length > 0 && <section><h2>More in {food.category}</h2><ul className="dishes">{more.map((f) => <Dish key={f.id} food={f} n={count(f.id)} fav={favourites.includes(f.id)} {...{ change, lines, favourite }} />)}</ul></section>}
  </main>;
}
