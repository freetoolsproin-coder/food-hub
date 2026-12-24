import React, { useEffect, useMemo, useState } from 'react';
import { ClipboardList, ShoppingBag, User } from 'lucide-react';
import { apiRequest } from '../auth.js';
import { Dialog, Empty, Notice, go, money, plural, useLoad, useToast } from '../ui.jsx';
import LoginPage from '../LoginPage.jsx';
import ProductDetails from '../ProductDetails.jsx';
import MenuCard from './MenuCard.jsx';
import CartPage from './CartPage.jsx';
import Orders, { TrackOrder } from './Orders.jsx';
import Account from './Account.jsx';
import { hotelStatus, lineKey, parseLineKey, unitPrice } from '../../../shared/pricing.js';

const emptyCart = { hotelId: '', lines: {}, coupon: '', requests: [], note: '' };
const readCart = () => { try { return { ...emptyCart, ...JSON.parse(localStorage.getItem('fh-cart2')) }; } catch { return emptyCart; } };

export default function CustomerApp({ session, path }) {
  const toast = useToast();
  const menu = useLoad(async () => { const [hotels, foods] = await Promise.all([apiRequest('/restaurants'), apiRequest('/foods')]); return { hotels, foods }; }, [], 60000);
  const [chosen, setChosen] = useState(() => { try { return localStorage.getItem('fh-hotel') || ''; } catch { return ''; } });
  const [cart, setCart] = useState(readCart);
  const [swap, setSwap] = useState(null);
  useEffect(() => { try { localStorage.setItem('fh-cart2', JSON.stringify(cart)); } catch { /* private window */ } }, [cart]);
  const { hotels = [], foods = [] } = menu.data || {};
  const hotel = hotels.find((h) => h.id === chosen) || hotels[0];
  const mine = useMemo(() => foods.filter((f) => f.restaurantId === hotel?.id), [foods, hotel?.id]);
  useEffect(() => { document.title = hotel ? `${hotel.name}: order online` : 'FoodHub'; }, [hotel?.name]);
  useEffect(() => { window.scrollTo(0, 0); }, [path.join('/')]);
  const favourites = session.user?.favourites || [];

  const cartHotel = hotels.find((h) => h.id === cart.hotelId);
  const lines = useMemo(() => Object.entries(cart.lines).map(([key, qty]) => {
    const o = parseLineKey(key); const food = foods.find((f) => f.id === o.foodId);
    return food && { key, qty, food, ...o, unit: unitPrice(food, o.addons), addonList: (food.addons || []).filter((a) => o.addons.includes(a.id)) };
  }).filter(Boolean), [cart.lines, foods]);
  const count = lines.reduce((n, l) => n + l.qty, 0);
  const subtotal = lines.reduce((s, l) => s + l.unit * l.qty, 0);

  function change(key, by) {
    const food = foods.find((f) => f.id === parseLineKey(key).foodId);
    if (!food) return;
    if (by > 0 && count && cart.hotelId && cart.hotelId !== food.restaurantId) { setSwap({ key, by, food }); return; } // one kitchen per order
    if (by > 0 && food.left && lines.filter((l) => l.food.id === food.id).reduce((n, l) => n + l.qty, 0) + by > food.left) { toast.fail(new Error(`Only ${food.left} ${food.name} left`)); return; }
    setCart((c) => { const next = { ...c.lines, [key]: Math.min(99, (c.lines[key] || 0) + by) }; if (next[key] <= 0) delete next[key]; return { ...c, hotelId: food.restaurantId, lines: next }; });
  }
  function favourite(id) {
    if (!session.user) { go('login'); return; }
    const next = favourites.includes(id) ? favourites.filter((x) => x !== id) : [...favourites, id];
    session.setUser({ ...session.user, favourites: next });
    session.call('/me', { method: 'PATCH', body: { favourites: next } }).catch(toast.fail);
  }
  function reorder(order) {
    const lost = []; const next = {};
    for (const i of order.items) {
      const food = foods.find((f) => f.id === i.id);
      if (!food || food.soldOut) { lost.push(i.name); continue; }
      const key = lineKey(i.id, { addons: (i.addons || []).map((a) => a.id).filter((id) => food.addons?.some((a) => a.id === id)), spice: i.spice, note: i.note });
      next[key] = (next[key] || 0) + i.qty;
    }
    if (!Object.keys(next).length) { toast.fail(new Error('None of these items is available now')); return; }
    setCart({ ...emptyCart, hotelId: order.hotelId, lines: next, requests: order.requests || [] });
    if (lost.length) toast.fail(new Error(`Not available now: ${lost.join(', ')}`));
    go('cart');
  }

  const view = path[0] || 'menu';
  const needsLogin = ['login', 'orders', 'order', 'account'].includes(view) || view === 'checkout';
  let page;
  if (!session.user && needsLogin && !session.token) page = <LoginPage portal="customer" message={session.message} onSignedIn={(r) => { session.signedIn(r); if (view === 'login') go(count ? 'cart' : ''); if (view === 'checkout') go('cart'); }} />;
  else if (menu.loading && !menu.data) page = <div className="cust-page"><p>Loading the menu…</p></div>;
  else if (!hotel) page = <div className="cust-page"><Empty title={menu.error ? 'The menu could not load' : 'No hotel is open for orders'}>{menu.error}</Empty><button className="btn" onClick={menu.reload}>Try again</button></div>;
  else if (view === 'cart' || view === 'checkout') page = <CartPage {...{ session, cart, setCart, lines, subtotal, change, toast }} hotel={cartHotel || hotel} onPlaced={(o) => { setCart(emptyCart); menu.reload(); go(`order/${o.id}`); }} onMenuChanged={menu.reload} />;
  else if (view === 'orders') page = <Orders session={session} onReorder={reorder} />;
  else if (view === 'order') page = <TrackOrder key={path[1]} id={path[1]} session={session} onReorder={reorder} toast={toast} />;
  else if (view === 'account' || view === 'login') page = session.user ? <Account session={session} toast={toast} /> : <div className="cust-page"><p>Opening…</p></div>;
  else if (view === 'dish') page = <ProductDetails dishId={path[1]} foods={foods} restaurants={hotels} cart={cart.lines} loading={menu.loading} onUpdateCart={change} onAddToCart={(id, options, qty) => change(lineKey(id, options), qty)} onOpen={(id) => go(`dish/${id}`)} onBack={() => go('')} onViewCart={() => go('cart')} />;
  else page = <MenuCard {...{ hotel, hotels, foods: mine, lines, change, favourite, favourites }} onHotel={(id) => { setChosen(id); try { localStorage.setItem('fh-hotel', id); } catch { /* private window */ } }} />;

  const status = hotelStatus(hotel);
  return (
    <div className="cust">
      <header className="cust-top"><a className="cust-brand" href="#/"><b>{hotel?.name || 'FoodHub'}</b>{hotel && <span className={status.open ? 'open' : ''}>{status.open ? 'Open now' : status.reason}</span>}</a>
        <nav aria-label="Your pages"><a href="#/orders" aria-current={view.startsWith('order') ? 'page' : undefined}><ClipboardList size={20} /><span>My orders</span></a><a href={session.user ? '#/account' : '#/login'} aria-current={view === 'account' ? 'page' : undefined}><User size={20} /><span>{session.user ? session.user.name.split(' ')[0] : 'Sign in'}</span></a><a className="cart-link" href="#/cart" aria-current={view === 'cart' ? 'page' : undefined}><ShoppingBag size={20} /><span>Cart</span>{count > 0 && <em>{count}</em>}</a></nav></header>
      {menu.error && menu.data && <Notice>{menu.error}</Notice>}
      {page}
      {count > 0 && view === 'menu' && <a className="cart-bar" href="#/cart"><span>{plural(count, 'item')}, {money(subtotal)}</span><b>View cart</b></a>}
      <footer className="cust-foot"><p>{hotel?.name}{hotel?.address ? `, ${hotel.address}` : ''}{hotel?.phone && <>, <a href={`tel:${hotel.phone}`}>{hotel.phone}</a></>}</p>{hotel?.fssai && <p>FSSAI licence {hotel.fssai}</p>}<p><a href="#/hotel">Hotel sign in</a> <a href="#/admin">Super admin sign in</a></p></footer>
      {swap && <Dialog title="Start a new cart?" onClose={() => setSwap(null)}><p>Your cart has items from {cartHotel?.name}. One order can only come from one hotel.</p><button className="btn full" onClick={() => { setCart({ ...emptyCart, hotelId: swap.food.restaurantId, lines: { [swap.key]: swap.by } }); setSwap(null); }}>Empty cart and add {swap.food.name}</button></Dialog>}
      {toast.node}
    </div>
  );
}
