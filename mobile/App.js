import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Image, RefreshControl, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import AuthScreen from './AuthScreen';
import { request, requestId } from './auth';
import { DONE_STATUSES, ONLINE_STEPS, SPECIAL_REQUESTS, computeBill, hotelStatus } from './shared/pricing';

const money = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
const clock = (at) => new Date(at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });

export default function App() {
  const [hotels, setHotels] = useState([]); const [foods, setFoods] = useState([]); const [problem, setProblem] = useState(''); const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('Menu'); const [q, setQ] = useState(''); const [category, setCategory] = useState('');
  const [cart, setCart] = useState({}); const [requests, setRequests] = useState([]); const [note, setNote] = useState('');
  const [session, setSession] = useState(null); const [signingIn, setSigningIn] = useState(false);
  const [type, setType] = useState('Delivery'); const [address, setAddress] = useState(''); const [payBy, setPayBy] = useState('Cash');
  const [coupons, setCoupons] = useState([]); const [code, setCode] = useState(''); const [coupon, setCoupon] = useState('');
  const [orders, setOrders] = useState([]); const [busy, setBusy] = useState(false);
  const id = useRef(requestId());

  const load = useCallback(async () => {
    try { const [h, f] = await Promise.all([request('/restaurants'), request('/foods')]); setHotels(h); setFoods(f); setProblem(''); } catch (e) { setProblem(e.message); } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);
  const expired = useCallback((e) => { if (e.status === 401) { setSession(null); setSigningIn(true); return true; } return false; }, []);
  const loadOrders = useCallback(async () => { if (!session) return; try { setOrders(await request('/orders', { token: session.token })); } catch (e) { expired(e); } }, [session, expired]);
  // The order list refreshes by itself while it is open, so tracking stays current.
  useEffect(() => { if (tab !== 'Orders' || !session) return undefined; loadOrders(); const t = setInterval(loadOrders, 10000); return () => clearInterval(t); }, [tab, session, loadOrders]);
  useEffect(() => { if (session) request('/coupons', { token: session.token }).then(setCoupons).catch(() => {}); else setCoupons([]); }, [session, tab]);

  const hotel = hotels[0];
  const menu = foods.filter((f) => f.restaurantId === hotel?.id);
  const categories = [...new Set(menu.map((f) => f.category))];
  const shown = menu.filter((f) => (!category || f.category === category) && f.name.toLowerCase().includes(q.trim().toLowerCase()));
  const lines = menu.filter((f) => cart[f.id]).map((f) => ({ food: f, qty: cart[f.id] }));
  const count = lines.reduce((n, l) => n + l.qty, 0);
  const subtotal = lines.reduce((s, l) => s + l.food.price * l.qty, 0);
  const bill = computeBill({ subtotal, hotel, coupon: coupons.find((c) => c.code === coupon) || null, isDelivery: type === 'Delivery' });
  const change = (food, by) => setCart((c) => ({ ...c, [food.id]: Math.max(0, Math.min(food.left || 99, (c[food.id] || 0) + by)) }));

  async function place() {
    if (!session) { setSigningIn(true); return; }
    if (type === 'Delivery' && address.trim().length < 10) { Alert.alert('Delivery address', 'Enter the full address: house, street and area.'); return; }
    setBusy(true);
    try {
      await request('/orders', { token: session.token, body: { requestId: id.current, hotelId: hotel.id, type, address, payBy, requests, note, couponCode: bill.coupon || undefined, expectedTotal: bill.total, items: lines.map((l) => ({ id: l.food.id, qty: l.qty })) } });
      id.current = requestId(); setCart({}); setRequests([]); setNote(''); setCoupon(''); setTab('Orders');
    } catch (e) { if (!expired(e)) { Alert.alert('Order not placed', e.message); load(); } } finally { setBusy(false); }
  }
  const cancel = (o) => Alert.alert('Cancel this order?', `Token ${o.token}, ${money(o.total)}`, [{ text: 'Keep order' }, { text: 'Cancel order', style: 'destructive', onPress: async () => { try { await request(`/orders/${o.id}/cancel`, { token: session.token, body: {} }); } catch (e) { if (!expired(e)) Alert.alert('Could not cancel', e.message); } loadOrders(); } }]);
  const signOut = () => { request('/auth/logout', { method: 'POST', token: session.token }).catch(() => {}); setSession(null); setOrders([]); setCoupon(''); setTab('Menu'); };

  if (signingIn) return <AuthScreen onClose={() => setSigningIn(false)} onAuthenticated={(r) => { setSession(r); setSigningIn(false); if (!address && r.user.addresses?.[0]) setAddress(r.user.addresses[0].text); }} />;
  const status = hotelStatus(hotel);
  const step = (f) => <View style={s.step}><TouchableOpacity style={s.stepBtn} onPress={() => change(f, -1)} accessibilityLabel={`One less ${f.name}`}><Text style={s.stepText}>−</Text></TouchableOpacity><Text style={s.bold}>{cart[f.id]}</Text><TouchableOpacity style={s.stepBtn} onPress={() => change(f, 1)} accessibilityLabel={`One more ${f.name}`}><Text style={s.stepText}>+</Text></TouchableOpacity></View>;
  const chip = (label, on, press) => <TouchableOpacity key={label} style={[s.chip, on && s.chipOn]} onPress={press} accessibilityState={{ selected: on }}><Text style={on ? s.bold : s.body}>{label}</Text></TouchableOpacity>;

  return (
    <SafeAreaView style={s.safe}>
      <View style={s.header}><View style={{ flex: 1 }}><Text style={s.brand}>{hotel?.name || 'FoodHub'}</Text>{!!hotel && <Text style={s.body}>{status.open ? 'Open now' : status.reason}</Text>}</View><TouchableOpacity onPress={session ? signOut : () => setSigningIn(true)}><Text style={s.link}>{session ? 'Sign out' : 'Sign in'}</Text></TouchableOpacity></View>
      <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={false} onRefresh={tab === 'Orders' ? loadOrders : load} />}>
        {!!problem && <TouchableOpacity onPress={load}><Text style={s.error}>{problem} Tap to try again.</Text></TouchableOpacity>}
        {loading && <ActivityIndicator color="#8f1d30" />}
        {tab === 'Menu' && <>
          <TextInput style={s.input} placeholder="Search dosa, idly, meals…" value={q} onChangeText={setQ} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 10 }}>{chip('All', !category, () => setCategory(''))}{categories.map((c) => chip(c, category === c, () => setCategory(c)))}</ScrollView>
          {shown.map((f) => <View key={f.id} style={s.item}>{f.image ? <Image source={{ uri: f.image.replace('w=800', 'w=200') }} style={s.pic} /> : <View style={[s.pic, s.noPic]}><Text style={s.brand}>{f.name[0]}</Text></View>}<View style={{ flex: 1 }}><Text style={s.bold}>{f.name}</Text><Text style={s.small} numberOfLines={2}>{f.description}</Text><Text style={s.price}>{money(f.price)}</Text></View>{f.soldOut ? <Text style={s.small}>Sold out</Text> : cart[f.id] ? step(f) : <TouchableOpacity style={s.add} onPress={() => change(f, 1)} accessibilityLabel={`Add ${f.name}`}><Text style={s.link}>Add</Text></TouchableOpacity>}</View>)}
        </>}
        {tab === 'Cart' && <><Text style={s.h1}>Your cart</Text>{!count ? <Text style={s.body}>Your cart is empty. Add something from the menu.</Text> : <>
          {lines.map((l) => <View key={l.food.id} style={s.item}><Text style={[s.bold, { flex: 1 }]}>{l.food.name}</Text>{step(l.food)}<Text style={[s.bold, { width: 62, textAlign: 'right' }]}>{money(l.food.price * l.qty)}</Text></View>)}
          <Text style={s.h2}>Any special request?</Text><View style={s.wrap}>{SPECIAL_REQUESTS.map((r) => chip(r, requests.includes(r), () => setRequests(requests.includes(r) ? requests.filter((x) => x !== r) : [...requests, r])))}</View><TextInput style={s.input} placeholder="Anything else for the kitchen" value={note} onChangeText={setNote} maxLength={300} />
          <Text style={s.h2}>Coupon</Text>{session ? <><View style={s.wrap}>{coupons.map((c) => chip(c.code, coupon === c.code, () => setCoupon(coupon === c.code ? '' : c.code)))}</View><View style={s.row}><TextInput style={[s.input, { flex: 1 }]} autoCapitalize="characters" placeholder="Coupon code" value={code} onChangeText={setCode} maxLength={20} /><TouchableOpacity style={s.add} onPress={() => { const c = coupons.find((x) => x.code === code.trim().toUpperCase()); if (c) { setCoupon(c.code); setCode(''); } else Alert.alert('Coupon', 'This coupon code is not valid.'); }}><Text style={s.link}>Apply</Text></TouchableOpacity></View>{!!coupon && <Text style={bill.coupon ? s.good : s.error}>{bill.coupon ? `${coupon}: you save ${money(bill.savings)}` : bill.couponError}</Text>}</> : <Text style={s.body}>Sign in to use coupons.</Text>}
          <Text style={s.h2}>How do you want it?</Text><View style={s.wrap}>{['Delivery', 'Pickup'].map((t) => chip(t, type === t, () => setType(t)))}</View>{type === 'Delivery' && <TextInput style={[s.input, { height: 80, textAlignVertical: 'top' }]} multiline placeholder="House, street, area, landmark" value={address} onChangeText={setAddress} maxLength={300} />}
          <Text style={s.h2}>Pay by</Text><View style={s.wrap}>{['Cash', 'UPI'].map((m) => chip(m, payBy === m, () => setPayBy(m)))}</View>
          <View style={s.card}>{[['Items', bill.subtotal], ['Discount', -bill.discount], ['Delivery', bill.delivery], ['GST', bill.tax], ['Round off', bill.roundOff]].filter(([k, v]) => v || k === 'Items').map(([k, v]) => <View key={k} style={s.between}><Text style={s.body}>{k}</Text><Text style={s.bold}>{money(v)}</Text></View>)}<View style={s.between}><Text style={s.h2}>To pay</Text><Text style={s.h2}>{money(bill.total)}</Text></View>{!status.open && <Text style={s.error}>{status.reason}. To order for later, use the website.</Text>}<TouchableOpacity style={[s.pay, (busy || !status.open) && { opacity: 0.5 }]} disabled={busy || !status.open} onPress={place}><Text style={s.payText}>{!session ? 'Sign in to order' : busy ? 'Placing order…' : 'Place order'}</Text></TouchableOpacity></View></>}</>}
        {tab === 'Orders' && <><Text style={s.h1}>My orders</Text>{!session ? <TouchableOpacity style={s.pay} onPress={() => setSigningIn(true)}><Text style={s.payText}>Sign in to see your orders</Text></TouchableOpacity> : !orders.length ? <Text style={s.body}>No orders yet.</Text> : orders.map((o) => <View key={o.id} style={s.card}><View style={s.between}><Text style={s.bold}>Token {o.token}</Text><Text style={s.bold}>{money(o.total)}</Text></View><Text style={s.body}>{o.items.map((i) => `${i.qty} ${i.name}`).join(', ')}</Text>
          {DONE_STATUSES.includes(o.status) ? <Text style={s.bold}>{o.status}{o.cancelReason ? `: ${o.cancelReason}` : ''}</Text> : <>{!!o.eta && <Text style={s.good}>Expected around {clock(o.eta)}</Text>}{ONLINE_STEPS[o.type].map((x) => { const t = o.timeline.find((e) => e.status === x); return <Text key={x} style={t ? s.bold : s.small}>{t ? '✓' : '○'} {x}{t ? `  ${clock(t.at)}` : ''}</Text>; })}{o.status === 'Placed' && <TouchableOpacity onPress={() => cancel(o)} style={{ paddingVertical: 8 }}><Text style={s.link}>Cancel order</Text></TouchableOpacity>}</>}</View>)}</>}
      </ScrollView>
      <View style={s.nav}>{['Menu', 'Cart', 'Orders'].map((t) => <TouchableOpacity key={t} style={s.navItem} onPress={() => setTab(t)} accessibilityState={{ selected: tab === t }}><Text style={[s.navText, tab === t && { color: '#f8d21c' }]}>{t}{t === 'Cart' && count ? ` (${count})` : ''}</Text></TouchableOpacity>)}</View>
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#eff1ee' }, header: { backgroundColor: '#f8d21c', padding: 16, flexDirection: 'row', alignItems: 'center' }, brand: { fontSize: 21, fontWeight: '800', color: '#8f1d30' }, link: { color: '#8f1d30', fontWeight: '700', fontSize: 15 }, content: { padding: 14, paddingBottom: 40 },
  h1: { fontSize: 25, fontWeight: '800', color: '#23272b', marginBottom: 10 }, h2: { fontSize: 18, fontWeight: '800', color: '#23272b', marginTop: 14, marginBottom: 6 }, body: { fontSize: 15, color: '#23272b' }, bold: { fontSize: 15, fontWeight: '700', color: '#23272b' }, small: { fontSize: 13.5, color: '#5b6268' }, price: { fontSize: 15, fontWeight: '700', color: '#8f1d30', marginTop: 2 }, good: { color: '#1b7a43', fontWeight: '700', marginVertical: 6 }, error: { color: '#8c1d18', backgroundColor: '#fbeae9', padding: 10, borderRadius: 6, marginVertical: 6 },
  input: { minHeight: 46, borderWidth: 1, borderColor: '#aab1ab', borderRadius: 6, backgroundColor: 'white', paddingHorizontal: 12, fontSize: 15 }, chip: { borderWidth: 1, borderColor: '#aab1ab', borderRadius: 20, backgroundColor: 'white', paddingHorizontal: 14, paddingVertical: 9, marginRight: 8, marginBottom: 8 }, chipOn: { backgroundColor: '#fdf3bf', borderColor: '#23272b' }, wrap: { flexDirection: 'row', flexWrap: 'wrap' }, row: { flexDirection: 'row', gap: 8, alignItems: 'center' }, between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 2 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#d5dad4' }, pic: { width: 58, height: 58, borderRadius: 6 }, noPic: { backgroundColor: '#f8d21c', alignItems: 'center', justifyContent: 'center' }, add: { borderWidth: 1, borderColor: '#8f1d30', borderRadius: 6, backgroundColor: 'white', paddingHorizontal: 18, paddingVertical: 11 }, step: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#8f1d30', borderRadius: 6, backgroundColor: 'white' }, stepBtn: { width: 38, height: 40, alignItems: 'center', justifyContent: 'center' }, stepText: { fontSize: 20, color: '#8f1d30', fontWeight: '700' },
  card: { backgroundColor: 'white', borderRadius: 6, borderWidth: 1, borderColor: '#d5dad4', padding: 14, marginTop: 12, gap: 4 }, pay: { backgroundColor: '#1b7a43', borderRadius: 6, padding: 15, alignItems: 'center', marginTop: 10 }, payText: { color: 'white', fontWeight: '800', fontSize: 16 }, nav: { flexDirection: 'row', backgroundColor: '#2c3136' }, navItem: { flex: 1, padding: 16, alignItems: 'center' }, navText: { color: 'white', fontWeight: '700', fontSize: 15 },
});
