// The cart beside the menu on a computer, so ordering never leaves the page.
import React from 'react';
import { Minus, Plus, ShoppingBag } from 'lucide-react';
import { go, lineDetail, link, money, plural } from '../ui.jsx';

export default function CartPanel({ lines, subtotal, change, hotel, otherHotel }) {
  const count = lines.reduce((n, l) => n + l.qty, 0);
  const short = hotel.minOrder - subtotal;
  return <aside className="cart-panel" aria-label="Your cart"><header><h2>Your cart</h2>{count > 0 && <span>{plural(count, 'item')}</span>}</header>
    {!count ? <div className="cart-none"><ShoppingBag size={30} strokeWidth={1.6} aria-hidden="true" /><p>Press Add on a dish and it shows up here.</p></div> : <>
      {otherHotel && <p className="tip">From {hotel.name}</p>}
      <ul>{lines.map((l) => <li key={l.key}><button type="button" className="line-name" onClick={() => go(`dish/${l.food.id}`)}><b>{l.food.name}</b><small>{lineDetail({ addons: l.addonList, spice: l.spice, note: l.note })}</small>{l.food.soldOut && <small className="short">Sold out</small>}</button><b className="amt">{money(l.unit * l.qty)}</b><div className="step"><button type="button" aria-label={`One less ${l.food.name}`} onClick={() => change(l.key, -1)}><Minus size={15} /></button><b>{l.qty}</b><button type="button" aria-label={`One more ${l.food.name}`} onClick={() => change(l.key, 1)}><Plus size={15} /></button></div></li>)}</ul>
      <footer><p><span>Food total</span><b>{money(subtotal)}</b></p><small>{short > 0 ? `Add ${money(short)} more to reach the minimum order.` : 'Delivery, coupons and tax come next.'}</small><a className="btn full" href={link('cart')}>Go to checkout</a></footer></>}
  </aside>;
}
