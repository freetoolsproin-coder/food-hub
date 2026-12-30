// Hotel login: billing, online orders, sales, cash drawer, stock, menu and hotel settings.
// The super admin uses the same routes for any hotel by sending X-Hotel-Id.
import { Router } from 'express';
import { randomBytes } from 'node:crypto';
import { db, findRecord, orders, save, saveOrder, saveRecord, findOrder } from './store.js';
import { ApiError, audit, cleanText, fail, findUserByMobile, newId, requireHotel, route } from './lib.js';
import { cancelOrder, giveBillNumber, giveTokenNumber, moveOrder, moveStock, needShift, openShift, readItems, readPayments } from './orders.js';
import { ratingsReport, salesExport, salesReport } from './reports.js';
import { balanceOf, checkTopup, decideTopup, sendToSource, standingOf, topupsOf, walletReport } from './wallet.js';
import { validateUpi, validateUtr } from '../../shared/wallet.js';
import { DONE_STATUSES, addDays, computeBill, istDate, round2 } from '../../shared/pricing.js';
import { normalizeMobile, validateMobile } from '../../shared/validation.js';

export const hotel = Router();
hotel.use(requireHotel);

const today = () => istDate(new Date());
const amountOf = (value, label, { min = 0, max = 10000000 } = {}) => {
  const n = value === '' || value == null || typeof value === 'boolean' ? NaN : Number(value);
  if (!Number.isFinite(n) || n < min || n > max || Math.abs(round2(n) - n) > 1e-6) fail(400, `${label} must be between ₹${min} and ₹${max.toLocaleString('en-IN')}`);
  return round2(n);
};
const reasonOf = (value) => { const reason = cleanText(value, 200); if (reason.length < 3) fail(400, 'Write a short reason'); return reason; };
export function dateRange(query) {
  const ok = (d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));
  const to = query.to || today();
  const from = query.from || to;
  if (!ok(from) || !ok(to) || from > to) fail(400, 'Choose a valid date range');
  if (addDays(from, 366) < to) fail(400, 'Choose a range of up to one year');
  return { from, to };
}

// ---------- billing ----------
hotel.get('/info', route((req, res) => {
  const shift = openShift(req.hotel.id);
  res.json({
    hotel: req.hotel, drawerOpen: Boolean(shift),
    newOrders: orders.filter((o) => o.hotelId === req.hotel.id && o.status === 'Placed').length,
    topups: topupsOf((t) => t.hotelId === req.hotel.id && t.status === 'pending').length,
  });
}));

hotel.post('/bills', route((req, res) => {
  const { requestId, items: raw, type, table, customer, mobile, discount, discountReason, payments, cashReceived, note } = req.body || {};
  // A retry after a dropped connection returns the bill already made instead of billing twice.
  if (typeof requestId !== 'string' || !/^[\w-]{8,64}$/.test(requestId)) fail(400, 'Missing request id');
  const done = orders.findLast((o) => o.requestId === requestId && o.hotelId === req.hotel.id);
  if (done) return res.json(done);
  if (!['Dine-in', 'Takeaway'].includes(type)) fail(400, 'Choose dine-in or takeaway');
  const shift = needShift(req.hotel.id);
  const { items, subtotal } = readItems(raw, req.hotel.id);
  const manualDiscount = discount ? amountOf(discount, 'Discount', { max: subtotal }) : 0;
  const why = manualDiscount ? reasonOf(discountReason) : '';
  const phone = mobile ? normalizeMobile(mobile) : '';
  if (phone && validateMobile(phone)) fail(400, validateMobile(phone));
  const bill = computeBill({ subtotal, hotel: req.hotel, manualDiscount });
  const paid = readPayments(payments, bill.total, shift);
  const now = new Date();
  const order = {
    id: newId('b'), requestId, channel: 'counter', hotelId: req.hotel.id, type, status: 'Billed',
    ...(type === 'Dine-in' && cleanText(String(table ?? ''), 10) ? { table: cleanText(String(table), 10) } : {}),
    items, customer: cleanText(customer, 60), mobile: phone, note: cleanText(note, 200),
    subtotal: bill.subtotal, discount: bill.discount, ...(why ? { discountReason: why } : {}), delivery: 0,
    gstRate: bill.gstRate, taxable: bill.taxable, cgst: bill.cgst, sgst: bill.sgst, tax: bill.tax, roundOff: bill.roundOff, total: bill.total,
    payments: paid, billedBy: req.user.name, createdAt: now.toISOString(), date: istDate(now),
  };
  const received = Number(cashReceived);
  const cash = paid.find((p) => p.mode === 'Cash')?.amount || 0;
  if (cash && Number.isFinite(received) && received >= cash) { order.cashReceived = round2(received); order.change = round2(received - cash); }
  giveBillNumber(order, req.hotel);
  giveTokenNumber(order);
  moveStock(items, -1);
  saveOrder(order);
  save();
  return res.status(201).json(order);
}));

hotel.get('/bills', route((req, res) => {
  const { from, to } = dateRange(req.query);
  const q = cleanText(req.query.q, 40).toLowerCase();
  const list = orders.filter((o) => o.hotelId === req.hotel.id && o.date >= from && o.date <= to
    && (!q || [o.billNo, o.mobile, o.customer, String(o.token)].some((v) => String(v || '').toLowerCase().includes(q))));
  res.json({ total: list.length, bills: list.slice(-300).reverse() });
}));

const own = (req) => {
  const order = findOrder(req.params.id);
  if (!order || order.hotelId !== req.hotel.id) fail(404, 'Bill not found');
  return order;
};

hotel.post('/bills/:id/cancel', route(async (req, res) => {
  const order = own(req);
  if (order.channel !== 'counter') fail(400, 'Cancel online orders from the Orders page');
  const reason = reasonOf(req.body?.reason);
  const toWallet = req.body?.refundTo === 'wallet';
  await cancelOrder(order, req.user, reason, toWallet ? 'wallet' : 'source');
  audit(req.user, 'Bill cancelled', `${order.billNo} ₹${order.total}${toWallet ? ', refunded to wallet' : ''}: ${reason}`, req.hotel.id);
  save();
  res.json(order);
}));

// ---------- online orders ----------
hotel.get('/orders', route((req, res) => {
  const mine = orders.filter((o) => o.hotelId === req.hotel.id && o.channel === 'online');
  res.json({
    active: mine.filter((o) => !DONE_STATUSES.includes(o.status)),
    done: mine.filter((o) => DONE_STATUSES.includes(o.status) && o.timeline.at(-1)?.at >= new Date(Date.now() - 24 * 3600000).toISOString()).reverse().slice(0, 100),
  });
}));
hotel.post('/orders/:id/status', route(async (req, res) => {
  const order = own(req);
  if (order.channel !== 'online') fail(400, 'This is a counter bill');
  if (req.body?.status === 'Cancelled') {
    if (DONE_STATUSES.includes(order.status)) fail(409, `This order is already ${order.status.toLowerCase()}`);
    const reason = reasonOf(req.body.reason);
    await cancelOrder(order, req.user, reason, req.body.refundTo === 'source' ? 'source' : 'wallet');
    audit(req.user, 'Online order cancelled', `#${order.token} ${order.customer} ₹${order.total}: ${reason}`, req.hotel.id);
  } else moveOrder(order, req.body?.status, req.body);
  save();
  res.json(order);
}));

// ---------- sales ----------
hotel.get('/report', route((req, res) => { const { from, to } = dateRange(req.query); res.json(salesReport(req.hotel.id, from, to)); }));

hotel.get('/export', route((req, res) => { const { from, to } = dateRange(req.query); res.json(salesExport(req.hotel.id, from, to)); }));
hotel.get('/ratings', route((req, res) => { const { from, to } = dateRange(req.query); res.json({ ...ratingsReport(req.hotel.id, from, to), overall: { rating: req.hotel.rating, count: req.hotel.ratingCount || 0 } }); }));

// ---------- wallet ----------
hotel.get('/wallet', route((req, res) => { const { from, to } = dateRange(req.query); res.json(walletReport(req.hotel.id, from, to, cleanText(req.query.q, 40))); }));
const holderOf = (mobile) => {
  const user = findUserByMobile(normalizeMobile(mobile));
  return user?.role === 'customer' && !user.blocked ? user : fail(404, 'No customer account has this mobile number. Ask them to sign up first.');
};
const needWallet = (req) => { if (!req.hotel.acceptsWallet) fail(409, 'The wallet is switched off for this hotel. The super admin can turn it on.'); };
hotel.get('/wallet/customer', route((req, res) => {
  needWallet(req);
  const user = holderOf(req.query.mobile);
  const who = standingOf(user.id);
  res.json({ name: user.name, mobile: user.mobile, balance: balanceOf(user.id).total, who });
}));
// The customer hands over cash or shows a UPI payment at the counter.
hotel.post('/wallet/topup', route((req, res) => {
  needWallet(req);
  const { mobile, method, requestId } = req.body || {};
  const user = holderOf(mobile);
  if (typeof requestId !== 'string' || !/^[\w-]{8,64}$/.test(requestId)) fail(400, 'Missing request id');
  const done = topupsOf((t) => t.requestId === requestId && t.hotelId === req.hotel.id)[0];
  if (done) return res.json({ ...done, balance: balanceOf(user.id).total });
  if (!['Cash', 'UPI'].includes(method)) fail(400, 'Choose cash or UPI');
  const amount = checkTopup(user.id, req.body.amount);
  const utr = String(req.body.utr ?? '').trim();
  if (utr && validateUtr(utr)) fail(400, validateUtr(utr));
  if (utr && topupsOf((t) => t.utr === utr && t.status !== 'rejected').length) fail(409, 'This UPI reference has already been used');
  const shift = method === 'Cash' ? needShift(req.hotel.id) : null;
  const topup = { id: newId('t'), rec: 'topup', requestId, userId: user.id, hotelId: req.hotel.id, amount, method, ...(utr ? { utr } : {}), status: 'pending', createdAt: new Date().toISOString() };
  saveRecord(topup);
  decideTopup(topup, true, req.user, { shift });
  save();
  return res.status(201).json({ ...topup, balance: balanceOf(user.id).total });
}));
hotel.post('/wallet/topups/:id', route((req, res) => {
  const topup = findRecord(req.params.id);
  if (topup?.rec !== 'topup' || topup.hotelId !== req.hotel.id) fail(404, 'Request not found');
  const ok = req.body?.received === true;
  if (ok && topup.status === 'pending') checkTopup(topup.userId, topup.amount);
  decideTopup(topup, ok, req.user, { reason: ok ? '' : reasonOf(req.body?.reason), shift: ok && topup.method === 'Cash' && topup.status === 'pending' ? needShift(req.hotel.id) : null });
  save();
  res.json(topup);
}));
// Sends a waiting refund to the bank again.
hotel.post('/orders/:id/refund', route(async (req, res) => {
  const order = own(req);
  if (order.refund?.status !== 'pending') fail(409, 'No refund is waiting for this order');
  await sendToSource(order);
  saveOrder(order); save();
  if (order.refund.status === 'pending') fail(502, 'The payment service still did not accept the refund. Try again later, or refund it from the Razorpay dashboard.');
  res.json(order);
}));

// ---------- cash drawer ----------
const NOTES = [500, 200, 100, 50, 20, 10, 5, 2, 1];
export function shiftView(shift) {
  const paid = { Cash: 0, UPI: 0, Card: 0 };
  let bills = 0;
  for (const o of orders) {
    if (o.hotelId !== shift.hotelId || !o.payments?.length) continue;
    const here = o.payments.filter((p) => p.shiftId === shift.id);
    if (here.length) bills += 1;
    for (const p of here) paid[p.mode] = round2(paid[p.mode] + p.amount);
  }
  const moved = (type) => round2(shift.movements.filter((m) => m.type === type).reduce((s, m) => s + m.amount, 0));
  const expected = round2(shift.openingCash + paid.Cash + moved('in') - moved('out'));
  return { ...shift, bills, paid, cashIn: moved('in'), cashOut: moved('out'), expected: shift.closedAt ? shift.expected : expected };
}
hotel.get('/cash', route((req, res) => {
  const mine = db.shifts.filter((s) => s.hotelId === req.hotel.id);
  const open = mine.find((s) => !s.closedAt);
  res.json({
    open: open ? shiftView(open) : null,
    history: mine.filter((s) => s.closedAt).slice(-60).reverse(),
  });
}));
hotel.post('/cash/open', route((req, res) => {
  if (openShift(req.hotel.id)) fail(409, 'The cash drawer is already open');
  const shift = { id: newId('s'), hotelId: req.hotel.id, openedAt: new Date().toISOString(), openedBy: req.user.name, openingCash: amountOf(req.body?.openingCash, 'Opening cash'), movements: [] };
  db.shifts.push(shift);
  audit(req.user, 'Cash drawer opened', `Opening cash ₹${shift.openingCash}`, req.hotel.id);
  save();
  res.status(201).json(shiftView(shift));
}));
// Written by the app itself for a cancelled bill or a wallet top-up. They must match that bill or
// top-up, so they cannot be typed in or changed by hand.
const OWN_ENTRIES = ['Refund', 'Wallet top-up'];
function readMove(body) {
  const { type } = body || {};
  if (!['in', 'out'].includes(type)) fail(400, 'Choose cash in or cash out');
  const amount = amountOf(body.amount, 'Amount', { min: 1 });
  const category = cleanText(body.category, 40) || 'Other';
  if (OWN_ENTRIES.includes(category)) fail(400, 'Choose another reason. The app adds this one itself.');
  return { type, amount, category, note: cleanText(body.note, 200) };
}
hotel.post('/cash/move', route((req, res) => {
  const shift = needShift(req.hotel.id);
  const { type, amount, category, note } = readMove(req.body);
  if (type === 'out' && amount > shiftView(shift).expected) fail(400, `Only ₹${shiftView(shift).expected} should be in the drawer`);
  shift.movements.push({ id: newId(), type, category, amount, note, at: new Date().toISOString(), by: req.user.name });
  save();
  res.status(201).json(shiftView(shift));
}));
// Corrects an entry while the drawer is still open. What it said before is kept with the entry and in
// the activity log. After closing, the day has been counted and signed off, so it stays as it is.
hotel.patch('/cash/move/:id', route((req, res) => {
  const move = openShift(req.hotel.id)?.movements.find((m) => m.id === req.params.id);
  if (!move) fail(409, 'Only entries since the drawer was opened can be edited. That day is closed.');
  if (OWN_ENTRIES.includes(move.category)) fail(409, 'The app made this entry for a cancelled bill or a wallet top-up, so it cannot be edited');
  const next = readMove(req.body);
  const before = { type: move.type, category: move.category, amount: move.amount, note: move.note };
  if (Object.keys(before).every((k) => before[k] === next[k])) return res.json(shiftView(openShift(req.hotel.id)));
  const worth = (m) => (m.type === 'in' ? m.amount : -m.amount);
  const expected = round2(shiftView(openShift(req.hotel.id)).expected - worth(before) + worth(next));
  if (expected < 0 && worth(next) < worth(before)) fail(400, `That is more cash than the drawer had. It would be ₹${Math.abs(expected)} short.`);
  Object.assign(move, next);
  (move.edits ||= []).push({ ...before, at: new Date().toISOString(), by: req.user.name });
  const say = (m) => `${m.category} ${m.type} ₹${m.amount}${m.note ? ` (${m.note})` : ''}`;
  audit(req.user, 'Cash entry changed', `${say(before)} to ${say(next)}`, req.hotel.id);
  save();
  return res.json(shiftView(openShift(req.hotel.id)));
}));
hotel.post('/cash/close', route((req, res) => {
  const shift = needShift(req.hotel.id);
  const notes = req.body?.notes || {};
  let counted = 0;
  const count = {};
  for (const value of NOTES) {
    const n = Number(notes[value] || 0);
    if (!Number.isInteger(n) || n < 0 || n > 100000) fail(400, `Check the count of ₹${value}`);
    if (n) count[value] = n;
    counted += value * n;
  }
  const view = shiftView(shift);
  const variance = round2(counted - view.expected);
  const note = cleanText(req.body?.note, 200);
  if (variance !== 0 && note.length < 3) fail(400, `The drawer is ₹${Math.abs(variance)} ${variance < 0 ? 'short' : 'over'}. Write a note to explain it.`);
  Object.assign(shift, { closedAt: new Date().toISOString(), closedBy: req.user.name, bills: view.bills, paid: view.paid, cashIn: view.cashIn, cashOut: view.cashOut, expected: view.expected, counted, count, variance, note });
  audit(req.user, 'Cash drawer closed', `Expected ₹${view.expected}, counted ₹${counted}${variance ? `, ${variance < 0 ? 'short' : 'over'} ₹${Math.abs(variance)}: ${note}` : ''}`, req.hotel.id);
  save();
  res.json(shift);
}));

// ---------- menu ----------
function readFood(input, hotelId, existing = {}) {
  const food = { ...existing };
  const errors = [];
  const has = (key) => Object.prototype.hasOwnProperty.call(input, key);
  const need = (key) => !existing.id || has(key);
  if (need('name')) { food.name = cleanText(input.name, 120); if (food.name.length < 2) errors.push('Item name must be at least 2 characters'); }
  if (need('category')) { food.category = cleanText(input.category, 50); if (!food.category) errors.push('Choose a category'); }
  if (need('price')) {
    const price = input.price === '' || input.price == null ? NaN : Number(input.price);
    if (!Number.isFinite(price) || price <= 0 || price > 100000 || Math.abs(round2(price) - price) > 1e-6) errors.push('Price must be more than ₹0, with at most 2 decimals');
    else food.price = round2(price);
  }
  if (need('code')) {
    const taken = db.foods.filter((f) => f.restaurantId === hotelId && f.id !== existing.id).map((f) => f.code);
    if (input.code === '' || input.code == null) food.code = existing.code || Math.max(0, ...taken) + 1;
    else {
      const code = Number(input.code);
      if (!Number.isInteger(code) || code < 1 || code > 9999) errors.push('Item number must be 1 to 9999');
      else if (taken.includes(code)) errors.push(`Item number ${code} is already used`);
      else food.code = code;
    }
  }
  if (need('description')) food.description = cleanText(input.description, 300);
  if (need('tag')) { const tag = cleanText(input.tag, 30); if (tag) food.tag = tag; else delete food.tag; }
  if (need('image')) { food.image = cleanText(input.image, 1000); if (food.image && !/^https?:\/\/\S+$/i.test(food.image)) errors.push('Photo must be a link starting with https://'); }
  if (need('veg')) food.veg = input.veg !== false;
  if (need('available')) food.available = input.available !== false;
  if (need('spiceOptions')) food.spiceOptions = input.spiceOptions === true;
  if (need('ingredients')) {
    const raw = Array.isArray(input.ingredients) ? input.ingredients : String(input.ingredients ?? '').split(',');
    food.ingredients = [...new Set(raw.map((x) => cleanText(x, 40)).filter(Boolean))].slice(0, 25);
  }
  if (need('addons')) {
    const raw = Array.isArray(input.addons) ? input.addons.slice(0, 10) : [];
    food.addons = raw.map((a, i) => {
      const name = cleanText(a?.name, 50);
      const price = a?.price === '' || a?.price == null ? NaN : Number(a.price);
      if (name.length < 2 || !Number.isFinite(price) || price < 0 || price > 10000) errors.push(`Extra ${i + 1} needs a name and a price (0 for free)`);
      return { id: /^[\w-]{1,20}$/.test(a?.id || '') ? a.id : `a${randomBytes(3).toString('hex')}`, name, price: round2(price) };
    });
    if (new Set(food.addons.map((a) => a.id)).size !== food.addons.length) errors.push('Each extra can be added once');
  }
  if (errors.length) throw new ApiError(400, errors.join('. '));
  return food;
}
hotel.get('/foods', route((req, res) => res.json(db.foods.filter((f) => f.restaurantId === req.hotel.id))));
hotel.post('/foods', route((req, res) => {
  const food = { ...readFood(req.body || {}, req.hotel.id), id: newId('f'), restaurantId: req.hotel.id, rating: null, stock: null, lowStock: 10, createdAt: new Date().toISOString() };
  db.foods.push(food);
  audit(req.user, 'Item added', `${food.name} ₹${food.price}`, req.hotel.id);
  save();
  res.status(201).json(food);
}));
const foodOf = (hotelId, id) => db.foods.find((f) => f.id === id && f.restaurantId === hotelId) || fail(404, 'Item not found');
const ownFood = (req) => foodOf(req.hotel.id, req.params.id);
hotel.patch('/foods/:id', route((req, res) => {
  const food = ownFood(req);
  const next = readFood(req.body || {}, req.hotel.id, food);
  if (next.price !== food.price) audit(req.user, 'Price changed', `${food.name}: ₹${food.price} to ₹${next.price}`, req.hotel.id);
  if (!next.tag) delete food.tag;
  Object.assign(food, next);
  save();
  res.json(food);
}));
hotel.delete('/foods/:id', route((req, res) => {
  const food = ownFood(req);
  db.foods.splice(db.foods.indexOf(food), 1);
  audit(req.user, 'Item deleted', food.name, req.hotel.id);
  save();
  res.json({ ok: true });
}));

// ---------- stock ----------
// changes: [{ id, stock }] sets a count (null = stop counting), or [{ id, add }] adds/removes.
hotel.post('/stock', route((req, res) => {
  const { changes } = req.body || {};
  if (!Array.isArray(changes) || !changes.length || changes.length > 500) fail(400, 'Nothing to change');
  const reason = cleanText(req.body.reason, 60) || 'Count updated';
  const ready = changes.map((c) => {
    const food = foodOf(req.hotel.id, c?.id);
    let stock = c.stock;
    if (c.add !== undefined) {
      if (!Number.isInteger(c.add)) fail(400, `Check the quantity for ${food.name}`);
      if (c.add < 0 && (food.stock || 0) + c.add < 0) fail(400, `Only ${food.stock || 0} ${food.name} in stock`);
      stock = (food.stock || 0) + c.add;
    }
    if (stock !== null && (!Number.isInteger(stock) || stock < 0 || stock > 100000)) fail(400, `Check the stock for ${food.name}`);
    return [food, stock];
  });
  const at = new Date().toISOString();
  for (const [food, stock] of ready) {
    if (food.stock === stock) continue;
    db.stockLog.push({ at, by: req.user.name, hotelId: req.hotel.id, foodId: food.id, name: food.name, from: food.stock, to: stock, reason });
    food.stock = stock;
  }
  if (db.stockLog.length > 5000) db.stockLog.splice(0, db.stockLog.length - 5000);
  save();
  res.json(db.foods.filter((f) => f.restaurantId === req.hotel.id));
}));
hotel.get('/stock/log', route((req, res) => res.json(db.stockLog.filter((l) => l.hotelId === req.hotel.id).slice(-100).reverse())));

// ---------- hotel settings ----------
export function readHotel(input, existing, user) {
  const next = { ...existing };
  const errors = [];
  const has = (key) => Object.prototype.hasOwnProperty.call(input, key);
  const text = (key, max) => { if (has(key)) next[key] = cleanText(input[key], max); };
  text('cuisine', 120); text('address', 200); text('offer', 80); text('billFooter', 100);
  if (has('name')) { next.name = cleanText(input.name, 80); if (next.name.length < 2) errors.push('Hotel name must be at least 2 characters'); }
  if (has('phone')) { next.phone = cleanText(input.phone, 20); if (next.phone && !/^[\d +()-]{6,20}$/.test(next.phone)) errors.push('Check the phone number'); }
  if (has('gstin')) { next.gstin = cleanText(input.gstin, 15).toUpperCase(); if (next.gstin && !/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/.test(next.gstin)) errors.push('GSTIN must be 15 characters, like 36ABCDE1234F1Z5'); }
  if (has('fssai')) { next.fssai = cleanText(input.fssai, 14); if (next.fssai && !/^\d{14}$/.test(next.fssai)) errors.push('FSSAI licence number must be 14 digits'); }
  if (has('gstRate')) { next.gstRate = Number(input.gstRate); if (![0, 5, 18].includes(next.gstRate)) errors.push('GST rate must be 0, 5 or 18'); }
  for (const [key, label, max] of [['fee', 'Delivery fee', 1000], ['minOrder', 'Minimum order', 10000], ['prepMinutes', 'Preparation time', 240], ['tables', 'Tables', 200]]) {
    if (!has(key)) continue;
    const n = Number(input[key]);
    if (input[key] === '' || !Number.isInteger(n) || n < 0 || n > max) errors.push(`${label} must be a whole number up to ${max}`); else next[key] = n;
  }
  for (const key of ['openTime', 'closeTime']) if (has(key)) { if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(input[key])) errors.push('Choose opening and closing times'); else next[key] = input[key]; }
  if (next.openTime >= next.closeTime) errors.push('Closing time must be after opening time');
  if (has('billPrefix')) { next.billPrefix = cleanText(input.billPrefix, 5).toUpperCase(); if (!/^[A-Z0-9]{1,5}$/.test(next.billPrefix)) errors.push('Bill prefix must be 1 to 5 letters or numbers'); }
  if (has('image')) { next.image = cleanText(input.image, 1000); if (next.image && !/^https?:\/\/\S+$/i.test(next.image)) errors.push('Photo must be a link starting with https://'); }
  if (has('upiId')) { next.upiId = cleanText(input.upiId, 100); if (validateUpi(next.upiId)) errors.push(validateUpi(next.upiId)); }
  if (has('acceptsWallet') && user.role === 'superadmin') next.acceptsWallet = input.acceptsWallet === true;
  if (has('acceptingOnline')) next.acceptingOnline = input.acceptingOnline === true;
  if (has('pricesIncludeGst')) next.pricesIncludeGst = input.pricesIncludeGst === true;
  if (has('active') && user.role === 'superadmin') next.active = input.active === true;
  if (errors.length) throw new ApiError(400, errors.join('. '));
  return next;
}
hotel.patch('/settings', route((req, res) => {
  const before = { ...req.hotel };
  const next = readHotel(req.body || {}, req.hotel, req.user);
  if (next.billPrefix !== before.billPrefix && db.restaurants.some((r) => r.id !== req.hotel.id && r.billPrefix === next.billPrefix)) fail(400, `Another hotel already uses the bill prefix ${next.billPrefix}`);
  Object.assign(req.hotel, next);
  const changed = Object.keys(next).filter((k) => before[k] !== next[k]);
  if (changed.length) audit(req.user, 'Hotel settings changed', changed.join(', '), req.hotel.id);
  save();
  res.json(req.hotel);
}));
