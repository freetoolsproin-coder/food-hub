import React, { useMemo, useRef, useState } from 'react';
import { Heart, Minus, Plus, Search } from 'lucide-react';
import SafeImage from '../SafeImage.jsx';
import { Empty, VegMark, go, money } from '../ui.jsx';
import { hotelStatus } from '../../../shared/pricing.js';

// The menu, set out like the hotel's printed card: a black tab for each section, then name and price.
export default function MenuCard({ hotel, hotels, foods, lines, change, favourite, favourites, onHotel }) {
  const [q, setQ] = useState(''); const [onlyFav, setOnlyFav] = useState(false);
  const top = useRef(null);
  const list = foods.filter((f) => `${f.name} ${f.category} ${(f.ingredients || []).join(' ')}`.toLowerCase().includes(q.trim().toLowerCase()) && (!onlyFav || favourites.includes(f.id)));
  const sections = useMemo(() => { const m = new Map(); for (const f of list) m.set(f.category, [...(m.get(f.category) || []), f]); return [...m]; }, [list]);
  const qty = (id) => lines.filter((l) => l.food.id === id).reduce((n, l) => n + l.qty, 0);
  const allVeg = foods.length > 0 && foods.every((f) => f.veg);
  const status = hotelStatus(hotel);
  return (
    <main>
      <section className="card-head" ref={top}><div>
        <h1>{hotel.name}</h1><p>{[hotel.cuisine, hotel.offer].filter(Boolean).join('. ')}</p>
        <ul>{allVeg && <li><VegMark /> Pure veg</li>}<li>Ready in {hotel.prepMinutes} to {hotel.prepMinutes + 10} min</li><li>{hotel.fee ? `Delivery ${money(hotel.fee)}` : 'Free delivery'}</li>{hotel.rating && <li>{hotel.rating} of 5 from customers</li>}</ul>
        {!status.open && <p className="closed">{status.reason}.{!status.paused && ' You can still place an order for later.'}</p>}
        {hotels.length > 1 && <label className="branch">Branch <select value={hotel.id} onChange={(e) => onHotel(e.target.value)}>{hotels.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</select></label>}
      </div></section>
      <div className="card-tools"><div className="find"><Search size={18} /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search dosa, idly, meals…" aria-label="Search the menu" /></div>{favourites.length > 0 && <button className="btn ghost" aria-pressed={onlyFav} onClick={() => setOnlyFav(!onlyFav)}><Heart size={16} fill={onlyFav ? 'currentColor' : 'none'} /> Favourites</button>}
        <nav className="tabs" aria-label="Menu sections">{sections.map(([c]) => <button key={c} onClick={() => document.getElementById(`s-${c}`)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })}>{c}</button>)}</nav></div>
      <div className="card-body">{sections.map(([c, items]) => <section key={c} id={`s-${c}`}><h2 className="tab-label">{c}</h2><ul>{items.map((f) => { const n = qty(f.id); return <li key={f.id} className={f.soldOut ? 'out' : ''}>
        <button className="pic" onClick={() => go(`dish/${f.id}`)} aria-label={`See ${f.name}`}><SafeImage src={f.image && f.image.replace('w=800', 'w=160')} name={f.name} loading="lazy" /></button>
        <div className="what"><button className="text strong" onClick={() => go(`dish/${f.id}`)}>{!allVeg && <VegMark veg={f.veg} />}{f.name}</button><small>{f.tag ? `${f.tag}. ` : ''}{f.description}</small>{f.left && <small className="short">Only {f.left} left</small>}</div>
        <button className="icon fav" aria-label={`${favourites.includes(f.id) ? 'Remove from' : 'Add to'} favourites: ${f.name}`} aria-pressed={favourites.includes(f.id)} onClick={() => favourite(f.id)}><Heart size={17} fill={favourites.includes(f.id) ? 'currentColor' : 'none'} /></button>
        <b className="price">{money(f.price)}</b>
        {f.soldOut ? <span className="sold">Sold out</span> : n ? <div className="step"><button aria-label={`One less ${f.name}`} onClick={() => change((lines.find((l) => l.key === f.id) || lines.filter((l) => l.food.id === f.id).at(-1)).key, -1)}><Minus size={16} /></button><b>{n}</b><button aria-label={`One more ${f.name}`} onClick={() => change(f.id, 1)}><Plus size={16} /></button></div> : <button className="btn add2" onClick={() => change(f.id, 1)} aria-label={`Add ${f.name}`}>Add</button>}</li>; })}</ul></section>)}
        {!sections.length && <Empty title="No item found">Try another word.</Empty>}</div>
    </main>
  );
}
