import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, Clock, Flame, Leaf, Minus, Plus, ShoppingBag, Star, Store, Tag, Truck, UtensilsCrossed } from 'lucide-react';
import { NOTE_MAX, SPICE_LEVELS, unitPrice } from '../../shared/pricing.js';

// Shown when a dish photo link is broken or blocked.
const FALLBACK_IMAGE = 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=800';
// An image that swaps to FALLBACK_IMAGE when its link is broken, including when it failed
// before React attached the error handler (a cached failure).
function SafeImage({ src, ...props }) {
  const [current, setCurrent] = useState(src);
  const ref = useRef(null);
  useEffect(() => { setCurrent(src); }, [src]);
  const fail = () => setCurrent((value) => (value === FALLBACK_IMAGE ? value : FALLBACK_IMAGE));
  useEffect(() => {
    const img = ref.current;
    if (img && img.complete && img.naturalWidth === 0) fail();
  }, [current]);
  return <img ref={ref} src={current || FALLBACK_IMAGE} onError={fail} {...props} />;
}

// Whole rupees as ₹249, paise as ₹39.90.
const money = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', Number(n || 0) % 1 ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : {});

function VegMark({ veg }) {
  return <span className={'veg-mark ' + (veg ? 'is-veg' : 'is-nonveg')} title={veg ? 'Vegetarian' : 'Non-vegetarian'} aria-label={veg ? 'Vegetarian' : 'Non-vegetarian'}><i /></span>;
}

function MiniCard({ food, qty, onOpen, onAdd }) {
  return (
    <article className="dish-mini">
      <button className="dish-mini-open" onClick={() => onOpen(food.id)} aria-label={`View ${food.name}`}>
        <SafeImage src={food.image} alt="" loading="lazy" />
        <span className="dish-mini-name"><VegMark veg={food.veg} />{food.name}</span>
      </button>
      <div className="dish-mini-bottom">
        <b>{money(food.price)}</b>
        <button className="add" onClick={() => onAdd(food.id, 1)}>{qty ? `${qty} IN CART` : 'ADD'} <Plus size={13} /></button>
      </div>
    </article>
  );
}

export default function ProductDetails({ dishId, foods, restaurants, cart, loading, onUpdateCart, onAddToCart, onOpen, onBack, onViewCart }) {
  const food = foods.find((f) => f.id === dishId);
  const [picked, setPicked] = useState([]);
  const [spice, setSpice] = useState('');
  const [note, setNote] = useState('');
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState('');
  useEffect(() => { window.scrollTo({ top: 0 }); setPicked([]); setSpice(''); setNote(''); setQty(1); setAdded(''); }, [dishId]);
  useEffect(() => { if (!added) return undefined; const t = setTimeout(() => setAdded(''), 3500); return () => clearTimeout(t); }, [added]);

  if (!food) {
    return (
      <main className="page dish-page">
        <button className="back" onClick={onBack}><ArrowLeft size={14} /> Back to menu</button>
        <div className="empty large">
          <UtensilsCrossed size={42} />
          <h2>{loading ? 'Loading dish…' : 'This dish is not available'}</h2>
          {!loading && <p>It may have been removed from the menu or is hidden for now.</p>}
          {!loading && <button className="primary" onClick={onBack}>Explore menu</button>}
        </div>
      </main>
    );
  }

  const restaurant = restaurants.find((r) => r.id === food.restaurantId);
  const addons = food.addons || [];
  const ingredients = food.ingredients || [];
  const each = unitPrice(food, picked);
  // How many of this dish are in the cart across all its customised lines.
  const inCart = Object.entries(cart).reduce((sum, [key, n]) => sum + (key === food.id || key.startsWith(food.id + '::') ? n : 0), 0);
  const toggle = (id) => setPicked((current) => (current.includes(id) ? current.filter((x) => x !== id) : [...current, id]));
  function add() {
    onAddToCart(food.id, { addons: picked, spice, note }, qty);
    setAdded(`${qty} × ${food.name} added to your cart`);
    setQty(1);
  }
  const sameRestaurant = foods.filter((f) => f.restaurantId === food.restaurantId && f.id !== food.id).slice(0, 4);
  const similar = foods.filter((f) => f.category === food.category && f.id !== food.id && f.restaurantId !== food.restaurantId).slice(0, 4);
  const facts = [
    ['Category', food.category],
    ['Type', food.veg ? 'Vegetarian' : 'Non-vegetarian'],
    ['Restaurant', restaurant?.name || '—'],
    ['Delivery time', restaurant?.time || '30–40 min'],
    ['Extras available', addons.length ? `${addons.length} option${addons.length > 1 ? 's' : ''}` : 'None'],
  ];

  return (
    <main className="page dish-page">
      <nav className="dish-crumbs" aria-label="Breadcrumb">
        <button onClick={onBack}>Home</button><span>/</span><button onClick={() => onBack(food.category)}>{food.category}</button><span>/</span><b>{food.name}</b>
      </nav>

      <section className="dish-hero">
        <div className="dish-photo">
          <SafeImage src={food.image} alt={food.name} />
          {food.tag && <span className="tag">{food.tag}</span>}
        </div>

        <div className="dish-summary">
          <div className="dish-badges">
            <span className={'dish-pill ' + (food.veg ? 'veg' : 'nonveg')}><VegMark veg={food.veg} /> {food.veg ? 'Veg' : 'Non-veg'}</span>
            <span className="dish-pill"><Tag size={12} /> {food.category}</span>
          </div>
          <h1>{food.name}</h1>
          <div className="dish-meta">
            {food.rating ? <span className="rating"><Star size={13} fill="currentColor" /> {food.rating}</span> : <span className="rating">New</span>}
            {restaurant && <span><Store size={14} /> {restaurant.name}</span>}
            {restaurant?.time && <span><Clock size={14} /> {restaurant.time}</span>}
          </div>
          <p className="dish-desc">{food.description || 'Freshly prepared to order by our partner kitchen.'}</p>

          {ingredients.length > 0 && (
            <div className="dish-ingredients">
              <h3><Leaf size={15} /> Ingredients</h3>
              <ul>{ingredients.map((item) => <li key={item}>{item}</li>)}</ul>
            </div>
          )}

          <div className="dish-custom">
            <h3>Customise your order</h3>
            {addons.length > 0 && (
              <fieldset>
                <legend>Extras <small>optional</small></legend>
                {addons.map((a) => (
                  <label key={a.id} className={'dish-option' + (picked.includes(a.id) ? ' on' : '')}>
                    <input type="checkbox" checked={picked.includes(a.id)} onChange={() => toggle(a.id)} />
                    <span className="box">{picked.includes(a.id) && <Check size={12} />}</span>
                    <span className="name">{a.name}</span>
                    <span className="price">{a.price ? `+ ${money(a.price)}` : 'Free'}</span>
                  </label>
                ))}
              </fieldset>
            )}
            {food.spiceOptions && (
              <fieldset>
                <legend><Flame size={14} /> Spice level <small>optional</small></legend>
                <div className="dish-spice" role="radiogroup" aria-label="Spice level">
                  {['', ...SPICE_LEVELS].map((level) => (
                    <button type="button" key={level || 'regular'} role="radio" aria-checked={spice === level} className={spice === level ? 'on' : ''} onClick={() => setSpice(level)}>{level || 'Regular'}</button>
                  ))}
                </div>
              </fieldset>
            )}
            <label className="dish-note">Cooking instructions <small>optional</small>
              <textarea value={note} maxLength={NOTE_MAX} onChange={(e) => setNote(e.target.value)} placeholder="e.g. less oil, no onion, pack the gravy separately" />
              <span className="count">{note.length}/{NOTE_MAX}</span>
            </label>
          </div>

          <div className="dish-buy">
            <div>
              <small>{picked.length ? `${money(food.price)} + extras` : 'Price'}</small>
              <b className="dish-price">{money(each * qty)}</b>
              <small>{qty > 1 ? `${money(each)} each · ` : ''}Taxes added at checkout</small>
            </div>
            <div className="dish-actions">
              <div className="qty big">
                <button onClick={() => setQty((n) => Math.max(1, n - 1))} aria-label="One less" disabled={qty === 1}><Minus size={16} /></button>
                <b aria-live="polite">{qty}</b>
                <button onClick={() => setQty((n) => Math.min(20, n + 1))} aria-label="One more"><Plus size={16} /></button>
              </div>
              <button className="primary" onClick={add}>Add to cart <Plus size={16} /></button>
            </div>
            {(added || inCart > 0) && (
              <div className="dish-incart" role="status">
                <span><Check size={14} /> {added || `${inCart} in your cart`}</span>
                <button className="link-btn" onClick={onViewCart}><ShoppingBag size={14} /> View cart</button>
              </div>
            )}
          </div>

          {restaurant && (
            <div className="dish-restaurant">
              <img src={restaurant.image} alt="" />
              <div>
                <b>{restaurant.name}</b>
                <small>{restaurant.cuisine}</small>
                <small><Truck size={13} /> {money(restaurant.fee)} delivery{restaurant.offer ? <> · <em>{restaurant.offer}</em></> : null}</small>
              </div>
              <span className="rating"><Star size={12} fill="currentColor" /> {restaurant.rating}</span>
            </div>
          )}
        </div>
      </section>

      <section className="panel dish-facts">
        <h2>Dish details</h2>
        <dl>{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      </section>

      {sameRestaurant.length > 0 && (
        <section className="dish-more">
          <h2>More from {restaurant?.name || 'this restaurant'}</h2>
          <div className="dish-mini-grid">{sameRestaurant.map((f) => <MiniCard key={f.id} food={f} qty={cart[f.id]} onOpen={onOpen} onAdd={onUpdateCart} />)}</div>
        </section>
      )}
      {similar.length > 0 && (
        <section className="dish-more">
          <h2>You may also like</h2>
          <div className="dish-mini-grid">{similar.map((f) => <MiniCard key={f.id} food={f} qty={cart[f.id]} onOpen={onOpen} onAdd={onUpdateCart} />)}</div>
        </section>
      )}
    </main>
  );
}
