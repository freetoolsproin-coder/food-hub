// The customer app: menu, cart, order tracking, wallet and account.
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, BackHandler, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { hotelStatus, lineKey, parseLineKey, unitPrice } from './shared/pricing';
import Account from './src/Account';
import Auth from './src/Auth';
import Cart from './src/Cart';
import Menu, { Dish } from './src/Menu';
import Orders, { Order } from './src/Orders';
import Wallet from './src/Wallet';
import { readSaved, readToken, request, save, saveToken } from './src/api';
import { Btn, Icon, Sheet, Txt, c, money, plural } from './src/ui';

const emptyCart = { hotelId: '', lines: {}, coupon: '', requests: [], note: '' };
const tabs = [['Menu', 'restaurant'], ['Orders', 'receipt'], ['Wallet', 'wallet'], ['Cart', 'cart'], ['Account', 'person']];

export default function App() { return <SafeAreaProvider><StatusBar style="light" /><Main /></SafeAreaProvider>; }

function Main() {
  const inset = useSafeAreaInsets();
  const [menu, setMenu] = useState({ hotels: [], foods: [] }); const [options, setOptions] = useState(null); const [loading, setLoading] = useState(true); const [problem, setProblem] = useState('');
  const [token, setToken] = useState(''); const [user, setUser] = useState(null); const [ready, setReady] = useState(false);
  const [tab, setTab] = useState('Menu'); const [stack, setStack] = useState([]); // pages opened on top of a tab
  const [checkoutDraft, setCheckoutDraft] = useState({});
  const [cart, setCart] = useState(emptyCart); const [hotelId, setHotelId] = useState(''); const [branches, setBranches] = useState(false); const [swap, setSwap] = useState(null);
  const [said, setSaid] = useState(''); const timer = useRef();
  const toast = useCallback((text) => { setSaid(text); clearTimeout(timer.current); timer.current = setTimeout(() => setSaid(''), 3500); }, []);

  const reload = useCallback(async () => {
    setLoading(true);
    try { const [m, o] = await Promise.all([request('/menu'), request('/options')]); setMenu(m); setOptions(o); setProblem(''); save('menu', m); } catch (e) { setProblem(e.message); } finally { setLoading(false); }
  }, []);
  const signOut = useCallback((why) => { if (!why && token) request('/auth/logout', { method: 'POST', token }).catch(() => {}); saveToken(''); setToken(''); setUser(null); setStack([]); if (why) toast(why); else setTab('Menu'); }, [token, toast]);
  useEffect(() => { (async () => {
    // The last menu and cart show at once; fresh data replaces them when it arrives.
    const [oldMenu, oldCart, kept] = await Promise.all([readSaved('menu'), readSaved('cart'), readToken()]);
    if (oldMenu) setMenu(oldMenu); if (oldCart) setCart({ ...emptyCart, ...oldCart });
    reload();
    if (kept) { setToken(kept); try { setUser((await request('/auth/me', { token: kept })).user); } catch (e) { if (e.status === 401) { saveToken(''); setToken(''); } } }
    setReady(true);
  })(); }, [reload]);
  useEffect(() => { if (ready) save('cart', cart); }, [cart, ready]);
  useEffect(() => { const on = AppState.addEventListener('change', (x) => { if (x === 'active') { reload(); if (token && !user) request('/auth/me', { token }).then((r) => setUser(r.user)).catch(() => {}); } }); return () => on.remove(); }, [reload, token, user]);

  const call = useCallback(async (path, opts = {}) => { try { return await request(path, { ...opts, token }); } catch (e) { if (e.status === 401) signOut('Your sign-in has ended. Sign in again.'); throw e; } }, [token, signOut]);
  const back = useCallback(() => setStack((x) => x.slice(0, -1)), []);
  const open = useCallback((page, id) => setStack((x) => [...x, { page, id }]), []);
  const go = useCallback((next) => { setTab(next); setStack([]); }, []);
  // The phone's back button: close the page, then return to the menu, then leave the app.
  useEffect(() => { const on = BackHandler.addEventListener('hardwareBackPress', () => { if (stack.length) { back(); return true; } if (tab !== 'Menu') { go('Menu'); return true; } return false; }); return () => on.remove(); }, [stack.length, tab, back, go]);

  const hotel = menu.hotels.find((h) => h.id === hotelId) || menu.hotels[0];
  const lines = useMemo(() => Object.entries(cart.lines).map(([key, qty]) => {
    const o = parseLineKey(key); const food = menu.foods.find((f) => f.id === o.foodId); if (!food) return null;
    const extras = (food.addons || []).filter((a) => o.addons.includes(a.id));
    return { key, qty, food, ...o, unit: unitPrice(food, o.addons), detail: [...extras.map((a) => a.name), o.spice && `${o.spice} spice`, o.note].filter(Boolean).join(', ') };
  }).filter(Boolean), [cart.lines, menu.foods]);
  const count = lines.reduce((n, l) => n + l.qty, 0);
  function change(key, by) {
    const food = menu.foods.find((f) => f.id === parseLineKey(key).foodId); if (!food) return false;
    if (by > 0 && count && cart.hotelId && cart.hotelId !== food.restaurantId) { setSwap({ key, by, food }); return false; }
    if (by > 0 && food.left && lines.filter((l) => l.food.id === food.id).reduce((n, l) => n + l.qty, 0) + by > food.left) { toast(`Only ${food.left} ${food.name} left`); return false; }
    if (by > 0 && cart.hotelId !== food.restaurantId) setCheckoutDraft({});
    setCart((x) => { const next = { ...x.lines, [key]: Math.min(99, (x.lines[key] || 0) + by) }; if (next[key] <= 0) delete next[key]; return Object.keys(next).length ? { ...x, hotelId: food.restaurantId, lines: next } : emptyCart; });
    return true;
  }
  function favourite(id) {
    if (!user) { open('auth'); return; }
    const old = user.favourites || []; const favourites = old.includes(id) ? old.filter((x) => x !== id) : [...old, id];
    setUser({ ...user, favourites }); call('/me', { method: 'PATCH', body: { favourites } }).catch((e) => toast(e.message));
  }
  function reorder(order) {
    const next = {}; const lost = [];
    for (const i of order.items) { const food = menu.foods.find((f) => f.id === i.id); if (!food || food.soldOut) { lost.push(i.name); continue; } const key = lineKey(i.id, { addons: (i.addons || []).map((a) => a.id).filter((id) => food.addons?.some((a) => a.id === id)), spice: i.spice, note: i.note }); next[key] = (next[key] || 0) + i.qty; }
    if (!Object.keys(next).length) { toast('None of these items is available now'); return; }
    setCart({ ...emptyCart, hotelId: order.hotelId, lines: next, requests: order.requests || [], note: order.note || '' }); setCheckoutDraft({}); if (lost.length) toast(`Not available now: ${lost.join(', ')}`); go('Cart');
  }
  const signedIn = (r) => { saveToken(r.token); setToken(r.token); setUser(r.user); setStack((x) => x.filter((p) => p.page !== 'auth')); };

  const cartHotel = menu.hotels.find((h) => h.id === cart.hotelId) || hotel;
  const app = { hotel, foods: menu.foods.filter((f) => f.restaurantId === hotel?.id), options, loading, problem, reload, user, setUser, call, lines, change, cart, setCart, emptyCart, checkoutDraft, setCheckoutDraft, favourite, reorder, open, back, go, toast, signOut: () => signOut(), makeKey: lineKey };
  const top = stack.at(-1); const needsLogin = !user && ((!top && ['Orders', 'Wallet', 'Account'].includes(tab)) || top?.page === 'auth' || top?.page === 'order');
  let page;
  if (!ready) page = <ActivityIndicator style={{ flex: 1 }} color={c.maroon} size="large" />;
  else if (needsLogin) page = <Auth hotel={hotel} options={options} onSignedIn={signedIn} message={tab === 'Cart' ? 'Sign in to continue to payment. Your cart is saved.' : ''} />;
  else if (top?.page === 'dish') page = <Dish key={top.id} app={{ ...app, foods: menu.foods }} id={top.id} />;
  else if (top?.page === 'order') page = <Order key={top.id} app={app} id={top.id} />;
  else page = { Menu: <Menu app={app} />, Orders: <Orders app={app} />, Wallet: <Wallet app={app} />, Cart: <Cart app={{ ...app, hotel: cartHotel }} />, Account: user && <Account app={app} /> }[tab];
  const status = hotelStatus(hotel);
  return <View style={{ flex: 1, backgroundColor: c.bg }}>
    <View style={[st.top, { paddingTop: inset.top + 10 }]}>{stack.length > 0 && <Pressable style={st.back} accessibilityRole="button" accessibilityLabel="Back" onPress={back}><Icon name="arrow-back" size={24} color="#fff" /></Pressable>}
      <Pressable style={{ flex: 1 }} disabled={menu.hotels.length < 2} onPress={() => setBranches(true)}><Txt b tone="yellow" numberOfLines={1} style={{ fontSize: 18 }}>{hotel?.name || 'Shree Maha Lakshmi Tiffin Center'}{menu.hotels.length > 1 ? '  ▾' : ''}</Txt>{hotel && <Txt small tone="#fff">{status.open ? 'Open now' : status.reason}</Txt>}</Pressable></View>
    <View style={{ flex: 1 }}>{page}</View>
    {count > 0 && tab === 'Menu' && !top && ready && <Pressable accessibilityRole="button" style={st.bar} onPress={() => go('Cart')}><Txt b tone="#fff">{plural(count, 'item')}, {money(lines.reduce((n, l) => n + l.unit * l.qty, 0))}</Txt><Txt b tone="#fff">View cart</Txt></Pressable>}
    {!!said && <View accessibilityLiveRegion="polite" style={st.toast}><Txt b tone="#fff" center>{said}</Txt></View>}
    <View style={[st.nav, { paddingBottom: inset.bottom + 4 }]}>{tabs.map(([name, icon]) => { const on = tab === name; return <Pressable key={name} accessibilityRole="tab" accessibilityState={{ selected: on }} style={st.tab} onPress={() => go(name)}><View><Icon name={on ? icon : `${icon}-outline`} size={23} color={on ? c.maroon : c.muted} />{name === 'Cart' && count > 0 && <View style={st.badge}><Txt b style={{ fontSize: 12, lineHeight: 17 }}>{count}</Txt></View>}</View><Txt small b={on} tone={on ? 'maroon' : 'muted'} style={{ fontSize: 13 }}>{name}</Txt></Pressable>; })}</View>
    {branches && <Sheet title="Choose a branch" onClose={() => setBranches(false)}>{menu.hotels.map((h) => <Btn key={h.id} kind={h.id === hotel.id ? 'main' : 'ghost'} title={h.name} onPress={() => { setHotelId(h.id); setBranches(false); }} />)}</Sheet>}
    {swap && <Sheet title="Start a new cart?" onClose={() => setSwap(null)}><Txt>Your cart has items from {cartHotel?.name}. One order can only come from one hotel.</Txt><Btn title={`Empty cart and add ${swap.food.name}`} onPress={() => { setCart({ ...emptyCart, hotelId: swap.food.restaurantId, lines: { [swap.key]: swap.by } }); setCheckoutDraft({}); setSwap(null); }} /></Sheet>}
  </View>;
}
const st = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: c.deep, paddingHorizontal: 16, paddingBottom: 12 }, back: { width: 44, height: 44, marginLeft: -10, alignItems: 'center', justifyContent: 'center' },
  nav: { flexDirection: 'row', backgroundColor: '#fff', borderTopWidth: 1, borderColor: c.line, paddingTop: 6 }, tab: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 50 }, badge: { position: 'absolute', top: -7, right: -12, minWidth: 19, borderRadius: 10, paddingHorizontal: 4, alignItems: 'center', backgroundColor: c.yellow },
  bar: { position: 'absolute', left: 14, right: 14, bottom: 96, minHeight: 54, borderRadius: 16, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: c.leaf, elevation: 5 }, toast: { position: 'absolute', left: 20, right: 20, bottom: 110, backgroundColor: '#2c3136', borderRadius: 13, padding: 14, elevation: 8 },
});
