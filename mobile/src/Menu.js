import React, { useMemo, useState } from 'react';
import { Image, Pressable, RefreshControl, ScrollView, SectionList, StyleSheet, View } from 'react-native';
import { searchMenu } from '../shared/menu-search';
import { NOTE_MAX, SPICE_LEVELS, hotelStatus, unitPrice } from '../shared/pricing';
import { Btn, Card, Chip, Chips, Icon, Input, Notice, Row, Screen, Stars, Step, Txt, c, money, plural, s } from './ui';

export function Photo({ food, size = 74, style }) {
  const [broken, setBroken] = useState(false);
  const box = [{ width: size, height: size, borderRadius: 14 }, style];
  if (!food.image || broken) return <View style={[box, st.none]}><Txt h2 tone="maroon">{food.name[0]}</Txt></View>;
  return <Image source={{ uri: food.image.replace('w=800', `w=${typeof size === 'number' ? size * 3 : 900}`) }} style={box} onError={() => setBroken(true)} accessibilityIgnoresInvertColors />;
}
const Rated = ({ food }) => (food.ratingCount > 0 ? <Row style={{ gap: 4 }}><Icon name="star" size={14} color={c.star} /><Txt small b style={{ color: '#7a5000' }}>{food.rating} ({food.ratingCount})</Txt></Row> : null);

export default function Menu({ app }) {
  const { hotel, foods, lines, change, open, favourite, user, options, loading, problem, reload, go } = app;
  const [q, setQ] = useState(''); const [cat, setCat] = useState('');
  const favs = user?.favourites || [];
  const word = q.trim();
  const matches = useMemo(() => searchMenu(foods, q), [foods, q]);
  const sections = useMemo(() => {
    const m = new Map();
    for (const f of matches) if (!cat || (cat === '♥' ? favs.includes(f.id) : f.category === cat)) m.set(f.category, [...(m.get(f.category) || []), f]);
    return [...m].map(([title, data]) => ({ title, data }));
  }, [matches, cat, favs]);
  const count = (id) => lines.filter((l) => l.food.id === id).reduce((n, l) => n + l.qty, 0);
  const status = hotelStatus(hotel); const w = options?.wallet;
  const best = hotel?.acceptsWallet && w?.enabled && (w.firstBonus ? [w.firstAmount, w.firstBonus, 'on your first top-up'] : w.tiers[0] && [w.tiers[0].amount, w.tiers[0].bonus, 'in your wallet']);
  const head = <View style={{ paddingBottom: 6 }}>
    <Input placeholder="Search dishes in this restaurant" value={q} onChangeText={(value) => { setQ(value); setCat(''); }} returnKeyType="search" accessibilityLabel={`Search the menu at ${hotel?.name || 'this restaurant'}`} />
    {!!word && <Txt small accessibilityLiveRegion="polite">{matches.length} matching {matches.length === 1 ? 'dish' : 'dishes'}</Txt>}
    <Notice>{problem}</Notice>{problem ? <Btn kind="ghost" title="Try again" onPress={reload} /> : null}
    {hotel && <Row style={{ flexWrap: 'wrap', marginTop: 12, gap: 16 }}><Txt small>{hotel.prepMinutes} to {hotel.prepMinutes + 10} min</Txt><Txt small>{hotel.fee ? `${money(hotel.fee)} delivery` : 'Free delivery'}</Txt>{hotel.rating ? <Row style={{ gap: 5 }}><Stars value={hotel.rating} size={14} /><Txt small>{hotel.rating} ({hotel.ratingCount})</Txt></Row> : null}</Row>}
    {hotel && !status.open && <Notice info>{`${status.reason}.${status.paused ? '' : ' You can still order for later.'}`}</Notice>}
    {best && <Pressable style={st.offer} accessibilityRole="button" onPress={() => go('Wallet')}><View style={{ flex: 1 }}><Txt b>Pay {money(best[0])}, get {money(best[0] + best[1])}</Txt><Txt small tone="ink">{best[2]}{w.cashbackPercent > 0 ? `, plus ${w.cashbackPercent}% cashback on wallet orders` : ''}</Txt></View><Icon name="chevron-forward" color={c.maroon} /></Pressable>}
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingTop: 12 }}><Chip label="All" on={!cat} onPress={() => setCat('')} />{favs.length > 0 && <Chip label="Favourites" on={cat === '♥'} onPress={() => setCat('♥')} />}{[...new Set(foods.map((f) => f.category))].map((x) => <Chip key={x} label={x} on={cat === x} onPress={() => setCat(x)} />)}</ScrollView></View>;
  return <SectionList sections={sections} keyExtractor={(f) => f.id} contentContainerStyle={{ padding: 16, paddingTop: 0, paddingBottom: 110 }} keyboardShouldPersistTaps="handled" stickySectionHeadersEnabled={false} ListHeaderComponent={head}
    refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} colors={[c.maroon]} />} ListEmptyComponent={loading ? null : <Txt center small style={{ padding: 30 }}>{word ? `Nothing matches “${q.trim()}”.` : 'Nothing here yet.'}</Txt>}
    renderSectionHeader={({ section }) => <Txt h2 style={{ marginTop: 18 }}>{section.title}</Txt>}
    renderItem={({ item: f }) => { const n = count(f.id); return <Card style={[{ padding: 12, marginTop: 10 }, f.soldOut && { opacity: 0.6 }]}><Row style={{ alignItems: 'flex-start', gap: 12 }}>
      <Pressable style={{ flex: 1, flexDirection: 'row', gap: 12 }} accessibilityRole="button" accessibilityLabel={`${f.name}, ${money(f.price)}. See details`} onPress={() => open('dish', f.id)}><Photo food={f} /><View style={{ flex: 1 }}><Txt b>{f.name}</Txt><Rated food={f} /><Txt small numberOfLines={2}>{f.description}</Txt></View></Pressable>
      <Pressable style={{ padding: 6 }} accessibilityRole="button" accessibilityLabel={`${favs.includes(f.id) ? 'Remove from' : 'Add to'} favourites: ${f.name}`} onPress={() => favourite(f.id)}><Icon name={favs.includes(f.id) ? 'heart' : 'heart-outline'} color={favs.includes(f.id) ? c.maroon : c.muted} /></Pressable></Row>
      <Row style={{ justifyContent: 'space-between', marginTop: 6 }}><Txt b style={{ fontSize: 18 }}>{money(f.price)}{f.left ? <Txt small tone="bad">  Only {f.left} left</Txt> : null}</Txt>{f.soldOut ? <Txt b tone="bad">Sold out</Txt> : n ? <Step n={n} name={f.name} onLess={() => change((lines.find((l) => l.key === f.id) || lines.filter((l) => l.food.id === f.id).at(-1)).key, -1)} onMore={() => change(f.id, 1)} /> : <Btn kind="ghost" title="Add" style={st.add} onPress={() => change(f.id, 1)} />}</Row></Card>; }} />;
}

export function Dish({ app, id }) {
  const { foods, change, makeKey, back, toast } = app;
  const food = foods.find((f) => f.id === id);
  const [addons, setAddons] = useState([]); const [spice, setSpice] = useState(''); const [note, setNote] = useState(''); const [qty, setQty] = useState(1);
  if (!food) return <Screen><Txt>This dish is not available now.</Txt></Screen>;
  const add = () => { if (change(makeKey(id, { addons, spice, note }), qty)) { toast(`${qty} ${food.name} added`); back(); } };
  return <Screen footer={<View style={st.foot}><Row><Step n={qty} name={food.name} onLess={() => setQty(Math.max(1, qty - 1))} onMore={() => setQty(Math.min(20, qty + 1))} /><Btn style={{ flex: 1, marginTop: 0 }} disabled={food.soldOut} title={food.soldOut ? 'Sold out' : `Add, ${money(unitPrice(food, addons) * qty)}`} onPress={add} /></Row></View>}>
    <Photo food={food} size="100%" style={{ height: 210 }} /><Txt h1 style={{ marginTop: 14 }}>{food.name}</Txt><Row><Txt b style={{ fontSize: 19 }}>{money(food.price)}</Txt><Rated food={food} /></Row><Txt style={{ marginTop: 6 }}>{food.description}</Txt>
    {food.ingredients?.length > 0 && <Txt small style={{ marginTop: 8 }}>Made with {food.ingredients.join(', ').toLowerCase()}.</Txt>}
    {food.addons?.length > 0 && <Card><Txt h2>Extras</Txt>{food.addons.map((a) => { const on = addons.includes(a.id); return <Pressable key={a.id} style={st.option} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => setAddons(on ? addons.filter((x) => x !== a.id) : [...addons, a.id])}><Icon name={on ? 'checkbox' : 'square-outline'} color={c.maroon} /><Txt style={{ flex: 1 }}>{a.name}</Txt><Txt b>{a.price ? `+ ${money(a.price)}` : 'Free'}</Txt></Pressable>; })}</Card>}
    {food.spiceOptions && <Card><Txt h2>Spice level</Txt><Chips list={[['', 'Regular'], ...SPICE_LEVELS.map((x) => [x, x])]} value={spice} onChange={setSpice} /></Card>}
    <Input label="Cooking instructions (optional)" value={note} maxLength={NOTE_MAX} multiline onChangeText={setNote} placeholder="For example: less oil, no onion" />
    <Txt small style={{ marginTop: 10 }}>{plural(food.ratingCount || 0, 'rating')}</Txt></Screen>;
}
const st = StyleSheet.create({
  none: { backgroundColor: c.yellow, alignItems: 'center', justifyContent: 'center' }, offer: { flexDirection: 'row', alignItems: 'center', backgroundColor: c.cream, borderWidth: 1, borderColor: '#ead66c', borderRadius: 16, padding: 14, marginTop: 14 },
  add: { marginTop: 0, minHeight: 44, paddingHorizontal: 26, borderColor: c.maroon }, option: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 }, foot: { padding: 14, borderTopWidth: 1, borderColor: c.line, backgroundColor: '#fff' },
});
