import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Clock, Minus, Plus, ShoppingBag, Star, Store, Tag, Truck, UtensilsCrossed } from 'lucide-react';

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

const money = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });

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

export default function ProductDetails({ dishId, foods, restaurants, cart, loading, onUpdateCart, onOpen, onBack, onViewCart }) {
  const food = foods.find((f) => f.id === dishId);
  useEffect(() => { window.scrollTo({ top: 0 }); }, [dishId]);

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
  const qty = cart[food.id] || 0;
  const sameRestaurant = foods.filter((f) => f.restaurantId === food.restaurantId && f.id !== food.id).slice(0, 4);
  const similar = foods.filter((f) => f.category === food.category && f.id !== food.id && f.restaurantId !== food.restaurantId).slice(0, 4);
  const facts = [
    ['Category', food.category],
    ['Type', food.veg ? 'Vegetarian' : 'Non-vegetarian'],
    ['Restaurant', restaurant?.name || '—'],
    ['Delivery time', restaurant?.time || '30–40 min'],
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

          <div className="dish-buy">
            <div>
              <small>Price</small>
              <b className="dish-price">{money(food.price)}</b>
              <small>Inclusive of all taxes on the item</small>
            </div>
            {qty ? (
              <div className="dish-actions">
                <div className="qty big">
                  <button onClick={() => onUpdateCart(food.id, -1)} aria-label={`Remove one ${food.name}`}><Minus size={16} /></button>
                  <b aria-live="polite">{qty}</b>
                  <button onClick={() => onUpdateCart(food.id, 1)} aria-label={`Add one more ${food.name}`}><Plus size={16} /></button>
                </div>
                <button className="primary" onClick={onViewCart}><ShoppingBag size={16} /> View cart · {money(food.price * qty)}</button>
              </div>
            ) : (
              <button className="primary" onClick={() => onUpdateCart(food.id, 1)}>Add to cart <Plus size={16} /></button>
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
