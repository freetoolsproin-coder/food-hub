// One dish as a line of the menu card: its number, name, price and the button to add it.
import React from 'react';
import { Heart, Minus, Plus, Star } from 'lucide-react';
import { VegMark, go, money } from '../ui.jsx';

export const small = (url, w) => (url || '').replace('w=800', `w=${w}`);
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function AddButton({ food, n, change, lines }) {
  if (food.soldOut) return <span className="sold">Sold out</span>;
  if (!n) return <button type="button" className="add-btn" onClick={() => change(food.id, 1)} aria-label={`Add ${food.name}`}>Add</button>;
  const less = () => change((lines.find((l) => l.key === food.id) || lines.filter((l) => l.food.id === food.id).at(-1)).key, -1);
  return <div className="step filled"><button type="button" aria-label={`One less ${food.name}`} onClick={less}><Minus size={16} /></button><b key={n}>{n}</b><button type="button" aria-label={`One more ${food.name}`} onClick={() => change(food.id, 1)}><Plus size={16} /></button></div>;
}

export function Dish({ food: f, n, fav, change, lines, favourite }) {
  const choices = (f.addons || []).length > 0 || f.spiceOptions;
  return <li className={`dish${n ? ' in' : ''}${f.soldOut ? ' out' : ''}`}>
    <span className="dish-no" aria-label={`Item ${f.code}`}>{f.code}</span>
    <div className="dish-text">
      <button type="button" className="dish-name" onClick={() => go(`dish/${f.id}`)}>{!f.veg && <VegMark veg={false} />}{f.name}</button>
      {(f.tag || f.description) && <p>{f.tag ? `${f.tag}. ` : ''}{f.description}</p>}
      <div className="dish-more">
        {f.ratingCount > 0 && <span className="rated"><Star size={14} fill="currentColor" /> {f.rating} <small>({f.ratingCount})</small></span>}
        {f.left && <span className="short">Only {f.left} left</span>}
        {choices && !f.soldOut && <button type="button" className="text" aria-label={`Extras for ${f.name}`} onClick={() => go(`dish/${f.id}`)}>Extras</button>}
        {favourite && <button type="button" className="heart" aria-label={`${fav ? 'Remove from' : 'Add to'} favourites: ${f.name}`} aria-pressed={fav} onClick={() => favourite(f.id)}><Heart size={17} fill={fav ? 'currentColor' : 'none'} /></button>}
      </div>
    </div>
    <div className="dish-buy"><b>{money(f.price)}</b><AddButton food={f} n={n} change={change} lines={lines} /></div>
  </li>;
}
