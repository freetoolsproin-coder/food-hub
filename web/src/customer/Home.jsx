import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Clock, Heart, Minus, Plus, Search, Star, Truck, X } from 'lucide-react';
import SafeImage from '../SafeImage.jsx';
import { Empty, VegMark, go, greeting, link, money, plural } from '../ui.jsx';
import { searchMenu } from '../../../shared/menu-search.js';
import { hotelStatus } from '../../../shared/pricing.js';

const small = (url, w) => (url || '').replace('w=800', `w=${w}`);
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const favourites0 = ['masala-dosa', 'idly-wada', 'full-meals', 'butter-chutney-dosa', 'idly', 'plate-meals'];

// Up to five dishes with different photos: well-known ones first, then dishes the hotel has labelled.
function heroDishes(foods) {
  const list = [...favourites0.map((id) => foods.find((f) => f.id === id)), ...foods.filter((f) => f.tag), ...foods].filter((f) => f?.image && !f.soldOut);
  const seen = new Set();
  return list.filter((f) => !seen.has(f.image) && seen.add(f.image)).slice(0, 5);
}

export function AddButton({ food, n, change, lines }) {
  if (food.soldOut) return <span className="sold">Sold out</span>;
  if (!n) return <button className="add-btn" onClick={() => change(food.id, 1)} aria-label={`Add ${food.name}`}>Add <Plus size={16} /></button>;
  const less = () => change((lines.find((l) => l.key === food.id) || lines.filter((l) => l.food.id === food.id).at(-1)).key, -1);
  return <div className="step filled"><button aria-label={`One less ${food.name}`} onClick={less}><Minus size={16} /></button><b key={n}>{n}</b><button aria-label={`One more ${food.name}`} onClick={() => change(food.id, 1)}><Plus size={16} /></button></div>;
}

function Hero({ hotel, hotels, foods, user, q, setQ, matches, qty, change, lines, onHotel, status }) {
  const dishes = useMemo(() => heroDishes(foods), [foods]);
  const [at, setAt] = useState(0);
  const [held, setHeld] = useState(false);
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const dish = dishes[at % Math.max(1, dishes.length)];
  useEffect(() => {
    if (held || dishes.length < 2 || calm()) return undefined;
    const t = setInterval(() => { if (!document.hidden) setAt((x) => (x + 1) % dishes.length); }, 4500);
    return () => clearInterval(t);
  }, [held, dishes.length]);
  const word = q.trim().toLowerCase();
  const hits = word ? matches.slice(0, 5) : [];
  const toMenu = () => { setOpen(false); document.getElementById('menu')?.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth' }); };
  return (
    <section className="hero">
      <div className="hero-text">
        <p className="hello">{greeting()}{user ? `, ${user.name.split(' ')[0]}` : ''}</p>
        <h1>What will you eat today?</h1>
        <div className="search" onFocus={() => setOpen(true)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
          <form role="search" onSubmit={(e) => { e.preventDefault(); toMenu(); box.current.blur(); }}><Search size={22} /><input ref={box} type="search" value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }} placeholder="Search dishes in this restaurant" aria-label={`Search the menu at ${hotel.name}`} />{q && <button type="button" className="icon" aria-label="Clear search" onClick={() => { setQ(''); box.current.focus(); }}><X size={19} /></button>}<button className="btn">Search</button></form>
          {open && word && <ul className="hits">{hits.map((f) => <li key={f.id}><button className="hit" onClick={() => go(`dish/${f.id}`)}><SafeImage src={small(f.image, 120)} name={f.name} /><span><b>{f.name}</b><small>{f.category}, {money(f.price)}</small></span></button><AddButton food={f} n={qty(f.id)} change={change} lines={lines} /></li>)}{!hits.length && <li className="none">Nothing matches “{q.trim()}”. Try dosa, idly or rice.</li>}</ul>}
        </div>
        <ul className="facts"><li><Clock size={18} /> {hotel.prepMinutes} to {hotel.prepMinutes + 10} min</li><li><Truck size={18} /> {hotel.fee ? `${money(hotel.fee)} delivery` : 'Free delivery'}</li>{foods.length > 0 && foods.every((f) => f.veg) && <li><VegMark /> Pure veg</li>}{hotel.rating && <li><Star size={18} fill="currentColor" /> {hotel.rating} of 5{hotel.ratingCount > 0 && ` (${plural(hotel.ratingCount, 'rating')})`}</li>}</ul>
        {!status.open && <p className="closed">{status.reason}.{!status.paused && ' You can still order for later.'}</p>}
        {hotels.length > 1 && <label className="branch">Branch <select value={hotel.id} onChange={(e) => onHotel(e.target.value)}>{hotels.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</select></label>}
      </div>
      {dish && <div className="hero-dish" onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}>
        <button className="plate" key={dish.id} onClick={() => go(`dish/${dish.id}`)} aria-label={`See ${dish.name}`}><SafeImage src={dish.image} name={dish.name} /></button>
        <div className="bowls" role="group" aria-label="Choose a dish to see">{dishes.map((d, i) => <button key={d.id} style={{ '--i': i - (dishes.length - 1) / 2 }} aria-pressed={d === dish} aria-label={d.name} onClick={() => setAt(i)}><SafeImage src={small(d.image, 200)} name={d.name} /></button>)}</div>
        <div className="dish-tag" key={`${dish.id}-tag`}><span><b>{dish.name}</b><small>{money(dish.price)}</small></span><AddButton food={dish} n={qty(dish.id)} change={change} lines={lines} /></div>
      </div>}
    </section>
  );
}

export default function Home({ hotel, hotels, foods, lines, change, favourite, favourites, onHotel, user, options }) {
  const w = options?.wallet;
  const best = w?.enabled && hotel.acceptsWallet && (w.firstBonus ? [w.firstAmount, w.firstBonus, 'on your first top-up'] : w.tiers[0] && [w.tiers[0].amount, w.tiers[0].bonus, 'in your wallet']);
  const [q, setQ] = useState('');
  const [onlyFav, setOnlyFav] = useState(false);
  const [here, setHere] = useState('');
  const chips = useRef(null);
  const word = q.trim();
  const matches = useMemo(() => searchMenu(foods, q), [foods, q]);
  const sections = useMemo(() => {
    const m = new Map();
    for (const f of matches) if (!onlyFav || favourites.includes(f.id)) m.set(f.category, [...(m.get(f.category) || []), f]);
    return [...m];
  }, [matches, onlyFav, favourites]);
  // Many dishes share one stock photo, so each section shows its photo once. A dish gets its own
  // picture in the list only when no other dish uses the same one.
  const uses = useMemo(() => foods.reduce((m, f) => m.set(f.image, (m.get(f.image) || 0) + 1), new Map()), [foods]);
  const cover = (category) => foods.find((f) => f.category === category && f.image)?.image;
  const qty = (id) => lines.filter((l) => l.food.id === id).reduce((n, l) => n + l.qty, 0);
  // Marks the section being read in the row of categories.
  useEffect(() => {
    const o = new IntersectionObserver((list) => { const top = list.filter((e) => e.isIntersecting).at(-1); if (top) setHere(top.target.dataset.category); }, { rootMargin: '-25% 0px -65%' });
    document.querySelectorAll('.menu-section').forEach((s) => o.observe(s));
    return () => o.disconnect();
  }, [sections]);
  useEffect(() => { const el = chips.current?.querySelector('[aria-current=true]'); if (el) chips.current.scrollTo({ left: el.offsetLeft - 60, behavior: calm() ? 'auto' : 'smooth' }); }, [here]);
  return (
    <main className="home">
      <Hero {...{ hotel, hotels, foods, user, q, matches, qty, change, lines }} setQ={(value) => { setQ(value); setOnlyFav(false); }} onHotel={(id) => { setOnlyFav(false); onHotel(id); }} status={hotelStatus(hotel)} />
      {best && <a className="offer-strip" href={link('wallet')}><span><b>Pay {money(best[0])}, get {money(best[0] + best[1])} {best[2]}</b>{w.cashbackPercent > 0 && `Plus ${w.cashbackPercent}% cashback when you pay from the wallet`}</span><span>Open wallet</span></a>}
      <div className="cats" id="menu"><nav ref={chips} aria-label="Menu sections">{favourites.length > 0 && <button className="cat fav-cat" aria-pressed={onlyFav} onClick={() => setOnlyFav(!onlyFav)}><i><Heart size={22} fill={onlyFav ? 'currentColor' : 'none'} /></i>Favourites</button>}{sections.map(([c]) => <button className="cat" key={c} aria-current={here === c} onClick={() => document.getElementById(`s-${c}`)?.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth' })}><i><SafeImage src={small(cover(c), 160)} name={c} /></i>{c}</button>)}</nav></div>
      <div className="menu">{word && <p role="status">{matches.length} matching {matches.length === 1 ? 'dish' : 'dishes'} at {hotel.name}</p>}{sections.map(([c, items]) => (
        <section key={c} id={`s-${c}`} className="menu-section" data-category={c}>
          <div className={`cover${cover(c) ? '' : ' plain'}`}>{cover(c) && <SafeImage src={cover(c)} name={c} loading="lazy" />}<h2>{c}<small>{items.length} {items.length === 1 ? 'item' : 'items'}</small></h2></div>
          <ul>{items.map((f) => { const n = qty(f.id); const fav = favourites.includes(f.id); return (
            <li key={f.id} className={`dish${n ? ' in' : ''}${f.soldOut ? ' out' : ''}`}>
              {f.image && uses.get(f.image) === 1 && <button className="own" onClick={() => go(`dish/${f.id}`)} tabIndex={-1} aria-hidden="true"><SafeImage src={small(f.image, 200)} name={f.name} loading="lazy" /></button>}
              <div className="dish-text"><button className="dish-name" onClick={() => go(`dish/${f.id}`)}>{!f.veg && <VegMark veg={false} />}{f.name}</button><small>{f.tag ? `${f.tag}. ` : ''}{f.description}</small>{f.ratingCount > 0 && <span className="rated"><Star size={14} fill="currentColor" /> {f.rating} <small>({f.ratingCount})</small></span>}{f.left && <small className="short">Only {f.left} left</small>}</div>
              <button className="icon heart" aria-label={`${fav ? 'Remove from' : 'Add to'} favourites: ${f.name}`} aria-pressed={fav} onClick={() => favourite(f.id)}><Heart size={19} fill={fav ? 'currentColor' : 'none'} /></button>
              <div className="dish-buy2"><b>{money(f.price)}</b><AddButton food={f} n={n} change={change} lines={lines} /></div>
            </li>); })}</ul>
        </section>))}
        {!sections.length && <Empty title={word ? `Nothing matches “${word}”` : onlyFav ? 'No favourites here yet' : 'No dishes on the menu yet'}>Try another word.<br /><button className="btn ghost" onClick={() => { setQ(''); setOnlyFav(false); }}>Show the full menu</button></Empty>}
      </div>
    </main>
  );
}
