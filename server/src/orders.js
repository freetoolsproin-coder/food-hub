// Building, numbering and changing orders. Used by the customer, hotel and super admin routes.
import { db, orders, saveOrder } from './store.js';
import { fail, newId, cleanText, findHotel, findUserByMobile } from './lib.js';
import { giveCashback, credit, refundOrder } from './wallet.js';
import { NOTE_MAX, SPICE_LEVELS, ONLINE_STEPS, checkCoupon, istDate, round2, unitPrice } from '../../shared/pricing.js';

export const isVoid = (o) => Boolean(o.voided) || o.status === 'Cancelled';
// Counts as a sale once billed at the counter, or once the hotel accepts an online order.
export const isSale = (o) => !isVoid(o) && o.status !== 'Placed';

// Checks the requested lines against the live menu and prices them on the server.
export function readItems(raw, hotelId) {
  if (!Array.isArray(raw) || !raw.length) fail(400, 'Add at least one item');
  if (raw.length > 100) fail(400, 'A bill can have at most 100 lines');
  const wanted = new Map();
  const items = raw.map((line) => {
    const food = db.foods.find((f) => f.id === line?.id && f.restaurantId === hotelId);
    if (!food || food.available === false) fail(400, `${food?.name || 'One of the items'} is not available now. Remove it and try again.`);
    if (!Number.isInteger(line.qty) || line.qty < 1 || line.qty > 500) fail(400, `Check the quantity of ${food.name}`);
    const known = food.addons || [];
    const addonIds = line.addons ?? [];
    if (!Array.isArray(addonIds) || new Set(addonIds).size !== addonIds.length || addonIds.some((id) => !known.some((a) => a.id === id))) fail(400, `Some extras for ${food.name} have changed. Remove it and add it again.`);
    const spice = line.spice ? String(line.spice) : '';
    if (spice && (!food.spiceOptions || !SPICE_LEVELS.includes(spice))) fail(400, `Choose a valid spice level for ${food.name}`);
    if (line.note != null && (typeof line.note !== 'string' || line.note.length > NOTE_MAX)) fail(400, `Notes can be at most ${NOTE_MAX} characters`);
    wanted.set(food, (wanted.get(food) || 0) + line.qty);
    const addons = known.filter((a) => addonIds.includes(a.id)).map(({ id, name, price }) => ({ id, name, price }));
    const note = (line.note || '').trim();
    return { id: food.id, code: food.code, name: food.name, category: food.category, qty: line.qty, price: unitPrice(food, addonIds), ...(addons.length ? { addons } : {}), ...(spice ? { spice } : {}), ...(note ? { note } : {}) };
  });
  for (const [food, qty] of wanted) {
    if (food.stock !== null && food.stock < qty) fail(409, food.stock > 0 ? `Only ${food.stock} ${food.name} left` : `${food.name} is sold out`);
  }
  return { items, subtotal: round2(items.reduce((sum, i) => sum + i.price * i.qty, 0)) };
}

export function moveStock(items, direction) {
  for (const line of items) {
    const food = db.foods.find((f) => f.id === line.id);
    if (food && food.stock !== null) food.stock = Math.max(0, food.stock + direction * line.qty);
  }
}

// Indian financial year of a date, e.g. "2627" for 24 Dec 2026.
export function financialYear(date) {
  const [y, m] = date.split('-').map(Number);
  const start = m >= 4 ? y : y - 1;
  return `${String(start).slice(2)}${String(start + 1).slice(2)}`;
}

// Counters are saved in db.json. The first use after a restart also checks the saved bills,
// in case the computer lost power between saving a bill and saving the counter.
const checked = new Set();
function nextNumber(key, read) {
  if (!checked.has(key)) {
    let highest = db.counters[key] || 0;
    for (const o of orders) { const n = read(o); if (n > highest) highest = n; }
    db.counters[key] = highest;
    checked.add(key);
  }
  db.counters[key] += 1;
  return db.counters[key];
}

export function giveBillNumber(order, hotel) {
  if (order.billNo) return;
  const fy = financialYear(istDate(new Date()));
  // Each hotel has its own series; at most 16 characters, as GST invoice numbers require.
  const n = nextNumber(`bill:${hotel.id}:${fy}`, (o) => (o.hotelId === hotel.id && o.billNo?.includes(`/${fy}/`) ? Number(o.billNo.split('/').pop()) : 0));
  order.billNo = `${hotel.billPrefix}/${fy}/${String(n).padStart(5, '0')}`;
}
// A short number that starts from 1 each day, for the kitchen and the counter.
export function giveTokenNumber(order) {
  const prefix = `token:${order.hotelId}:`;
  order.token = nextNumber(prefix + order.date, (o) => (o.hotelId === order.hotelId && o.date === order.date ? o.token || 0 : 0));
  for (const key of Object.keys(db.counters)) if (key.startsWith(prefix) && key !== prefix + order.date) delete db.counters[key];
}

export const openShift = (hotelId) => db.shifts.find((s) => s.hotelId === hotelId && !s.closedAt);
export function needShift(hotelId) {
  return openShift(hotelId) || fail(409, 'Open the cash drawer first, on the Cash page', { code: 'open-drawer' });
}

// raw: [{ mode: 'Cash' | 'UPI' | 'Card', amount }]; must add up to the total exactly.
export function readPayments(raw, total, shift) {
  const modes = ['Cash', 'UPI', 'Card'];
  if (!Array.isArray(raw) || !raw.length || raw.length > 3) fail(400, 'Choose how the customer paid');
  const payments = raw.map((p) => ({ mode: p?.mode, amount: round2(p?.amount) }));
  if (payments.some((p) => !modes.includes(p.mode) || !Number.isFinite(p.amount) || p.amount < 0)) fail(400, 'Check the payment amounts');
  if (new Set(payments.map((p) => p.mode)).size !== payments.length) fail(400, 'Use each payment method once');
  if (Math.abs(payments.reduce((s, p) => s + p.amount, 0) - total) > 0.001) fail(400, `Payments must add up to ₹${total}`);
  return payments.filter((p) => p.amount > 0).map((p) => ({ ...p, shiftId: shift.id, at: new Date().toISOString() }));
}
export const cashPaid = (order) => round2((order.payments || []).filter((p) => p.mode === 'Cash').reduce((s, p) => s + p.amount, 0));

// What the hotel still has to collect: the total less what was paid from the wallet or online.
export const paidOf = (order) => round2((order.payments || []).reduce((s, p) => s + p.amount, 0));

// Undo a sale: put the stock back and give back what was paid. For a counter bill the money goes
// back the way it came (cash out of the drawer), or into the customer's wallet with refundTo 'wallet'.
export async function cancelOrder(order, user, reason, refundTo = 'wallet') {
  if (isVoid(order)) fail(409, 'This is already cancelled');
  const counter = order.channel === 'counter';
  const holder = counter && refundTo === 'wallet' ? findUserByMobile(order.mobile) : null;
  if (counter && refundTo === 'wallet' && (holder?.role !== 'customer' || holder.blocked)) fail(400, 'The mobile number on this bill has no customer account. Refund the way it was paid.');
  if (holder && !findHotel(order.hotelId).acceptsWallet) fail(400, 'This hotel does not use the wallet');
  const cash = holder ? 0 : cashPaid(order);
  const shift = cash ? needShift(order.hotelId) : null;
  moveStock(order.items, 1);
  const at = new Date().toISOString();
  if (counter) order.voided = { at, by: user.name, reason };
  else {
    order.status = 'Cancelled';
    order.cancelReason = reason;
    order.timeline.push({ status: 'Cancelled', at, by: user.role === 'customer' ? 'Customer' : 'Hotel' });
  }
  if (shift) shift.movements.push({ id: newId(), type: 'out', category: 'Refund', amount: cash, note: `${order.billNo}: ${reason}`, at, by: user.name });
  if (holder) {
    credit(holder.id, { type: 'refund', amount: order.total, orderId: order.id, hotelId: order.hotelId, note: `Bill ${order.billNo} cancelled`, by: user.name });
    order.refund = { to: 'wallet', wallet: order.total, status: 'done', at };
  }
  if (!counter) await refundOrder(order, refundTo, user);
  saveOrder(order);
}

export function moveOrder(order, status, { payments, etaMinutes } = {}) {
  if (isVoid(order)) fail(409, 'This order was cancelled');
  const steps = ONLINE_STEPS[order.type];
  const from = steps ? steps.indexOf(order.status) : -1;
  if (from === -1 || from === steps.length - 1) fail(409, `This order is already ${order.status.toLowerCase()}`);
  if (status !== steps[from + 1]) fail(409, `The next step is “${steps[from + 1]}”. Refresh to see the latest status.`);
  const hotel = findHotel(order.hotelId);
  const last = from + 1 === steps.length - 1;
  const due = round2(order.total - paidOf(order));
  if (last && due > 0) order.payments = [...(order.payments || []), ...readPayments(payments, due, needShift(order.hotelId))];
  if (status === 'Accepted') {
    giveBillNumber(order, hotel);
    const asked = Number(etaMinutes);
    const minutes = Number.isFinite(asked) && asked > 0 && asked <= 240 ? asked : hotel.prepMinutes;
    const soonest = Date.now() + minutes * 60000;
    order.eta = new Date(order.scheduledFor ? Math.max(soonest, Date.parse(order.scheduledFor)) : soonest).toISOString();
  }
  order.status = status;
  order.timeline.push({ status, at: new Date().toISOString(), by: 'Hotel' });
  if (last) giveCashback(order);
  saveOrder(order);
}

export function findCouponFor(code, userId) {
  const wanted = cleanText(code, 20).toUpperCase();
  const coupon = wanted && db.coupons.find((c) => c.code === wanted);
  return coupon ? { ...coupon, usedByMe: orders.filter((o) => o.userId === userId && o.coupon === coupon.code && !isVoid(o)).length } : null;
}
export function requireCoupon(code, userId, subtotal, isDelivery) {
  const coupon = findCouponFor(code, userId);
  const { error } = checkCoupon(coupon, subtotal, isDelivery);
  if (error) fail(400, error, { fields: { coupon: error } });
  return coupon;
}
