import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Bike, Clock, Heart, Leaf, RotateCcw, Search, Star, X } from 'lucide-react';
import Kolam from '../Kolam.jsx';
import SafeImage from '../SafeImage.jsx';
import { Empty, dayTime, go, greeting, link, money, plural, useLoad } from '../ui.jsx';
import { AddButton, Dish, calm, small } from './Dish.jsx';
import { StepBar } from './Orders.jsx';
import { searchMenu } from '../../../shared/menu-search.js';
import { DONE_STATUSES, hotelStatus, istClock } from '../../../shared/pricing.js';

// What people usually eat at this time of the day, best known first.
const byTime = () => { const now = istClock(new Date()); const tiffin = ['masala-dosa', 'idly-wada', 'butter-chutney-dosa', 'idly']; const meals = ['full-meals', 'plate-meals']; return now >= '11:30' && now < '15:30' ? [...meals, ...tiffin] : [...tiffin, ...meals]; };
function picksOf(foods) {
  const list = [...byTime().map((id) => foods.find((f) => f.id === id)), ...foods.filter((f) => f.tag), ...foods].filter((f) => f && !f.soldOut);
  return [...new Set(list)].slice(0, 4);
}

function Hero({ hotel, foods, user, dish, n, change, lines, status }) {
  return (
    <section className="hero">
      <div className="hero-text">
        <p>{greeting()}{user ? `, ${user.name.split(' ')[0]}` : ''}</p>
        <h1>What will you eat today?</h1>
        <ul className="facts"><li><Clock size={18} /> Ready in {hotel.prepMinutes} to {hotel.prepMinutes + 10} min</li><li><Bike size={18} /> {hotel.fee ? `${money(hotel.fee)} delivery` : 'Free delivery'}</li>{foods.length > 0 && foods.every((f) => f.veg) && <li><Leaf size={18} /> Pure veg</li>}{hotel.rating && <li><Star size={18} fill="currentColor" /> {hotel.rating} of 5{hotel.ratingCount > 0 && ` (${plural(hotel.ratingCount, 'rating')})`}</li>}</ul>
        {!status.open && <p className="closed">{status.paused ? `${status.reason}.` : 'Closed now, but you can order for later.'}</p>}
      </div>
      {dish && <div className="hero-dish"><div className="plate-spot"><Kolam /><button className="plate" onClick={() => go(`dish/${dish.id}`)} aria-label={`See ${dish.name}`}><SafeImage src={dish.image} name={dish.name} /></button></div>
        <div className="hero-buy"><span><b>{dish.name}</b>{money(dish.price)}</span><AddButton food={dish} n={n} change={change} lines={lines} /></div></div>}
    </section>
  );
}

// The order that is being cooked or delivered now, so nobody has to look for it.
const LiveOrder = ({ o }) => <a className="live" href={link(`order/${o.id}`)}><div><b>{o.status === 'Placed' ? 'Waiting for the hotel to accept' : o.status}</b><span>Token {o.token}, {money(o.total)}{o.eta ? `, around ${dayTime(o.eta).split(', ')[1]}` : ''}</span></div><StepBar o={o} /><strong>Track order</strong></a>;

export default function Home({ hotel, hotels, foods, lines, change, favourite, favourites, onHotel, session, options, side, jump, onReorder }) {
  const { user } = session;
  const w = options?.wallet;
  const best = w?.enabled && hotel.acceptsWallet && (w.firstBonus ? [w.firstAmount, w.firstBonus, 'on your first top-up'] : w.tiers[0] && [w.tiers[0].amount, w.tiers[0].bonus, 'in your wallet']);
  const orders = useLoad(async () => (user ? session.call('/orders') : []), [user?.id], 30000).data || [];
  const live = orders.filter((o) => !DONE_STATUSES.includes(o.status));
  const again = useMemo(() => {
    const seen = new Set();
    return orders.filter((o) => ['Delivered', 'Picked up'].includes(o.status) && o.hotelId === hotel.id).filter((o) => { const key = o.items.map((i) => `${i.qty}${i.id}`).sort().join(); return !seen.has(key) && seen.add(key); }).slice(0, 3);
  }, [orders, hotel.id]);
  const [q, setQ] = useState('');
  const [onlyFav, setOnlyFav] = useState(false);
  const [here, setHere] = useState('');
  const box = useRef(null); const chips = useRef(null);
  const word = q.trim();
  const matches = useMemo(() => searchMenu(foods, q), [foods, q]);
  const sections = useMemo(() => {
    const m = new Map();
    for (const f of matches) if (!onlyFav || favourites.includes(f.id)) m.set(f.category, [...(m.get(f.category) || []), f]);
    return [...m];
  }, [matches, onlyFav, favourites]);
  const picks = useMemo(() => picksOf(foods), [foods]);
  const cover = (category) => foods.find((f) => f.category === category && f.image)?.image;
  const qty = (id) => lines.filter((l) => l.food.id === id).reduce((n, l) => n + l.qty, 0);
  const browsing = !word && !onlyFav;

  const show = (category) => document.getElementById(`s-${category}`)?.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth' });
  function search(value) {
    if (value.trim() && !word) window.scrollTo(0, 0); // the results start at the top
    setQ(value); setOnlyFav(false);
  }
  // "/" goes to the search box from anywhere on the page.
  useEffect(() => {
    const on = (e) => { if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && !document.querySelector('dialog[open]')) { e.preventDefault(); box.current?.focus(); } };
    window.addEventListener('keydown', on); return () => window.removeEventListener('keydown', on);
  }, []);
  useEffect(() => { if (jump) document.getElementById(`s-${jump}`)?.scrollIntoView(); }, [jump]);
  // Marks the section being read in the list of sections.
  useEffect(() => {
    const o = new IntersectionObserver((list) => { const top = list.filter((e) => e.isIntersecting).at(-1); if (top) setHere(top.target.dataset.category); }, { rootMargin: '-22% 0px -68%' });
    document.querySelectorAll('.menu-section').forEach((s) => o.observe(s));
    return () => o.disconnect();
  }, [sections]);
  useEffect(() => { const el = chips.current?.querySelector('[aria-current=true]'); if (el) chips.current.scrollTo({ left: el.offsetLeft - 60, behavior: calm() ? 'auto' : 'smooth' }); }, [here]);

  const jumps = <>
    {favourites.length > 0 && <button type="button" className="jump" aria-pressed={onlyFav} onClick={() => { setQ(''); setOnlyFav(!onlyFav); window.scrollTo(0, 0); }}><Heart size={17} fill={onlyFav ? 'currentColor' : 'none'} /><span>Favourites</span><small>{foods.filter((f) => favourites.includes(f.id)).length}</small></button>}
    {sections.map(([c, items]) => <button type="button" className="jump" key={c} aria-current={here === c} onClick={() => show(c)}><span>{c}</span><small>{items.length}</small></button>)}
  </>;
  return (
    <main className="home">
      <div className="finder">
        <form role="search" onSubmit={(e) => { e.preventDefault(); box.current.blur(); }}><Search size={21} aria-hidden="true" /><input ref={box} type="search" enterKeyHint="search" value={q} onChange={(e) => search(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') { setQ(''); box.current.blur(); } }} placeholder="Search by dish or item number" aria-label={`Search the menu at ${hotel.name}`} />{q ? <button type="button" className="icon" aria-label="Clear search" onClick={() => { setQ(''); box.current.focus(); }}><X size={19} /></button> : <kbd aria-hidden="true">/</kbd>}</form>
        {hotels.length > 1 && <label className="branch"><span className="sr-only">Branch</span><select value={hotel.id} onChange={(e) => { setOnlyFav(false); onHotel(e.target.value); }}>{hotels.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</select></label>}
        <nav className="jumps" ref={chips} aria-label="Menu sections">{jumps}</nav>
      </div>
      {side && createPortal(<nav className="side-jumps" aria-label="Menu sections"><h2>Menu sections</h2>{jumps}</nav>, side)}

      {browsing && <>
        {live.map((o) => <LiveOrder key={o.id} o={o} />)}
        <Hero {...{ hotel, foods, user, change, lines }} dish={picks[0]} n={picks[0] ? qty(picks[0].id) : 0} status={hotelStatus(hotel)} />
        {again.length > 0 ? <section className="picks"><h2>Order again</h2><ul>{again.map((o) => <li key={o.id}><div><b>{o.items.map((i) => `${i.qty} ${i.name}`).join(', ')}</b><span>{money(o.total)} on {dayTime(o.createdAt).split(', ')[0]}</span></div><button type="button" className="btn ghost sm" onClick={() => onReorder(o)}><RotateCcw size={16} /> Add to cart</button></li>)}</ul></section>
          : picks.length > 1 && <section className="picks"><h2>Good to start with</h2><ul>{picks.slice(1).map((f) => <li key={f.id}><button type="button" className="picks-open" onClick={() => go(`dish/${f.id}`)}><SafeImage src={small(f.image, 160)} name={f.name} /><span><b>{f.name}</b><span>{money(f.price)}</span></span></button><AddButton food={f} n={qty(f.id)} change={change} lines={lines} /></li>)}</ul></section>}
        {best && <a className="offer-strip" href={link('wallet')}><span><b>Pay {money(best[0])}, get {money(best[0] + best[1])} {best[2]}</b>{w.cashbackPercent > 0 && ` Plus ${w.cashbackPercent}% cashback when you pay from the wallet.`}</span><strong>Open wallet</strong></a>}
      </>}

      <div className="menu">
        {!browsing && <p className="found" role="status">{onlyFav ? 'Your favourites' : `${plural(matches.length, 'dish').replace('dishs', 'dishes')} for “${word}”`} <button type="button" className="text" onClick={() => { setQ(''); setOnlyFav(false); }}>Show the full menu</button></p>}
        {sections.map(([c, items]) => <section key={c} id={`s-${c}`} className="menu-section" data-category={c}>
          <header>{cover(c) && <SafeImage src={small(cover(c), 160)} name={c} loading="lazy" />}<h2>{c}</h2><span>{items.length} {items.length === 1 ? 'dish' : 'dishes'}</span></header>
          <ul className="dishes">{items.map((f) => <Dish key={f.id} food={f} n={qty(f.id)} fav={favourites.includes(f.id)} {...{ change, lines, favourite }} />)}</ul></section>)}
        {!sections.length && <Empty title={word ? `Nothing matches “${word}”` : onlyFav ? 'No favourites here yet' : 'No dishes on the menu yet'}>{word ? 'Try dosa, idly or rice, or the number on the menu card.' : ''}</Empty>}
      </div>
    </main>
  );
}
