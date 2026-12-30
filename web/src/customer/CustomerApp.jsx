import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ClipboardList, Printer, ShoppingBag, UserRound, UtensilsCrossed, WalletMinimal } from 'lucide-react';
import { apiRequest } from '../auth.js';
import { Dialog, Empty, Notice, go, link, money, plural, useLoad, useToast } from '../ui.jsx';
import LoginPage from '../LoginPage.jsx';
import ProductDetails from '../ProductDetails.jsx';
import PrinterSettings from '../PrinterSettings.jsx';
import Home from './Home.jsx';
import CartPage from './CartPage.jsx';
import CartPanel from './CartPanel.jsx';
import Orders, { TrackOrder } from './Orders.jsx';
import Account from './Account.jsx';
import WalletPage from './WalletPage.jsx';
import { clock12, hotelStatus, lineKey, parseLineKey, unitPrice } from '../../../shared/pricing.js';

const emptyCart = { hotelId: '', lines: {}, coupon: '', requests: [], note: '' };
const readCart = () => { try { return { ...emptyCart, ...JSON.parse(localStorage.getItem('fh-cart2')) }; } catch { return emptyCart; } };

export default function CustomerApp({ session, path }) {
  const toast = useToast();
  // The last menu seen on this phone shows at once; the fresh one replaces it when it arrives.
  const [saved] = useState(() => { try { return JSON.parse(localStorage.getItem('fh-menu')); } catch { return null; } });
  const live = useLoad(async () => { const data = await apiRequest('/menu'); try { localStorage.setItem('fh-menu', JSON.stringify(data)); } catch { /* no space */ } return data; }, [], 60000);
  const options = useLoad(() => apiRequest('/options'), []).data;
  const menu = { ...live, data: live.data || saved };
  const [chosen, setChosen] = useState(() => { try { return localStorage.getItem('fh-hotel') || ''; } catch { return ''; } });
  const [cart, setCart] = useState(readCart);
  const [checkoutDraft, setCheckoutDraft] = useState({});
  const [swap, setSwap] = useState(null);
  const [printer, setPrinter] = useState(false);
  useEffect(() => { try { localStorage.setItem('fh-cart2', JSON.stringify(cart)); } catch { /* private window */ } }, [cart]);
  const { hotels = [], foods = [] } = menu.data || {};
  const hotel = hotels.find((h) => h.id === chosen) || hotels[0];
  const mine = useMemo(() => foods.filter((f) => f.restaurantId === hotel?.id), [foods, hotel?.id]);
  useEffect(() => { document.title = hotel ? `${hotel.name}: order online` : 'FoodHub'; }, [hotel?.name]);
  const view = path[0] || 'menu';
  // Every page starts at the top, but the menu comes back to where the customer left it.
  const menuAt = useRef(0); const [jump, setJump] = useState(''); const [side, setSide] = useState(null);
  useLayoutEffect(() => {
    if (view !== 'menu') { window.scrollTo(0, 0); return undefined; }
    if (!jump) window.scrollTo(0, menuAt.current);
    const keep = () => { menuAt.current = window.scrollY; };
    window.addEventListener('scroll', keep, { passive: true });
    return () => { window.removeEventListener('scroll', keep); setJump(''); };
  }, [path.join('/')]); // eslint-disable-line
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
    if (by > 0 && cart.hotelId !== food.restaurantId) setCheckoutDraft({});
    setCart((c) => { const next = { ...c.lines, [key]: Math.min(99, (c.lines[key] || 0) + by) }; if (next[key] <= 0) delete next[key]; return Object.keys(next).length ? { ...c, hotelId: food.restaurantId, lines: next } : emptyCart; });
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
    setCart({ ...emptyCart, hotelId: order.hotelId, lines: next, requests: order.requests || [], note: order.note || '' });
    setCheckoutDraft({});
    if (lost.length) toast.fail(new Error(`Not available now: ${lost.join(', ')}`));
    go('cart');
  }

  const needsLogin = ['login', 'signup', 'forgot', 'reset', 'orders', 'order', 'account', 'wallet'].includes(view) || view === 'checkout';
  let page;
  if (!session.user && needsLogin && !session.token) return <LoginPage key={view} portal="customer" brand={hotel?.name} phone={hotel?.phone} start={['signup', 'forgot', 'reset'].includes(view) ? view : 'login'} message={session.message || (view === 'checkout' ? 'Sign in to continue to payment. Your cart is saved.' : '')} onBack={view === 'checkout' ? () => go('cart') : undefined} onSignedIn={(r) => { session.signedIn(r); if (['login', 'signup', 'forgot', 'reset'].includes(view)) go(count ? 'cart' : ''); if (view === 'checkout') go('cart'); }} />;
  else if (menu.loading && !menu.data) page = <div className="skeleton" aria-label="Loading the menu"><i /><i /><i /><i /></div>;
  else if (!hotel) page = <div className="cust-page"><Empty title={menu.error ? 'The menu could not load' : 'No hotel is open for orders'}>{menu.error}</Empty><button className="btn" onClick={menu.reload}>Try again</button></div>;
  else if (view === 'cart' || view === 'checkout') page = <CartPage {...{ session, cart, setCart, lines, subtotal, change, toast, options, checkoutDraft, setCheckoutDraft }} hotel={cartHotel || hotel} onPlaced={(o) => { setCart(emptyCart); setCheckoutDraft({}); menu.reload(); go(`order/${o.id}`); }} onMenuChanged={menu.reload} />;
  else if (view === 'wallet') page = session.user ? <WalletPage session={session} hotel={hotel} toast={toast} /> : <div className="cust-page"><p>Opening…</p></div>;
  else if (view === 'orders') page = <Orders session={session} onReorder={reorder} />;
  else if (view === 'order') page = <TrackOrder key={path[1]} id={path[1]} session={session} onReorder={reorder} toast={toast} />;
  else if (['account', 'login', 'signup', 'forgot', 'reset'].includes(view)) page = session.user ? <Account session={session} toast={toast} /> : <div className="cust-page"><p>Opening…</p></div>;
  else if (view === 'dish') page = <ProductDetails dishId={path[1]} loading={menu.loading} {...{ foods, lines, change, favourite, favourites }} onAddToCart={(id, choices, qty) => change(lineKey(id, choices), qty)} onCategory={(category = '') => { if (!menuAt.current) setJump(category); go(''); }} onViewCart={() => go('cart')} />;
  else page = <Home {...{ hotel, hotels, foods: mine, lines, change, favourite, favourites, options, session, side, jump }} onReorder={reorder} onHotel={(id) => { setChosen(id); try { localStorage.setItem('fh-hotel', id); } catch { /* private window */ } }} />;

  const status = hotelStatus(hotel);
  const tabs = [[link(''), 'Menu', UtensilsCrossed, ['menu', 'dish']], [link('orders'), 'Orders', ClipboardList, ['orders', 'order']], [link('wallet'), 'Wallet', WalletMinimal, ['wallet']], [link('cart'), 'Cart', ShoppingBag, ['cart', 'checkout']], [session.user ? link('account') : link('login'), session.user ? 'Account' : 'Sign in', UserRound, ['account']]];
  const links = tabs.map(([href, label, Icon, views]) => <a key={href} href={href} aria-current={views.includes(view) ? 'page' : undefined}><i><Icon size={21} />{label === 'Cart' && count > 0 && <em key={count}>{count}</em>}</i><span>{label}</span></a>);
  const brand = <a className="cust-brand" href={link('')}><b>{hotel?.name || 'FoodHub'}</b>{hotel && <span className={status.open ? 'open' : ''}>{status.open ? `Open until ${clock12(hotel.closeTime)}` : `${status.paused ? '' : 'Closed now. '}${status.reason}`}</span>}</a>;
  const withCart = Boolean(hotel) && ['menu', 'dish'].includes(view);
  return (
    <div className={`cust theme-user${withCart ? ' with-cart' : ''}`}>
      <aside className="cust-side">{brand}<nav aria-label="Your pages">{links}</nav><div className="side-slot" ref={setSide} />
        <button type="button" className="text" onClick={() => setPrinter(true)}><Printer size={17} /> Printer settings</button></aside>
      <header className="cust-top">{brand}</header>
      <div className="cust-main">
        {menu.error && menu.data && <Notice>{menu.error}</Notice>}
        <div className="view" key={view}>{page}</div>
        <footer className="cust-foot"><button type="button" className="text" onClick={() => setPrinter(true)}><Printer size={17} /> Printer settings</button></footer>
      </div>
      {withCart && <CartPanel {...{ lines, subtotal, change }} hotel={cartHotel || hotel} otherHotel={Boolean(cartHotel) && cartHotel.id !== hotel.id} />}
      {count > 0 && view === 'menu' && <a className="cart-bar" href={link('cart')}><span>{plural(count, 'item')}, {money(subtotal)}</span><b>View cart</b></a>}
      {printer && <PrinterSettings onClose={() => setPrinter(false)} />}
      <nav className="mob-nav" aria-label="Your pages">{links}</nav>
      {swap && <Dialog title="Start a new cart?" onClose={() => setSwap(null)}><p>Your cart has items from {cartHotel?.name}. One order can only come from one hotel.</p><button className="btn full" onClick={() => { setCart({ ...emptyCart, hotelId: swap.food.restaurantId, lines: { [swap.key]: swap.by } }); setCheckoutDraft({}); setSwap(null); }}>Empty cart and add {swap.food.name}</button></Dialog>}
      {toast.node}
    </div>
  );
}
