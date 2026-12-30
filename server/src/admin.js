// Super admin: hotels, hotel logins, customer logins, coupons, all-hotel sales, activity, backup.
import { Router } from 'express';
import { db, ledger, orders, prepareFoods, hotelDefaults, save } from './store.js';
import { ApiError, audit, cleanText, endSessionsFor, fail, findHotel, findUserByEmail, findUserByMobile, hashPassword, newId, randomCode, randomPassword, requireAuth, route } from './lib.js';
import { isSale, openShift } from './orders.js';
import { dateRange, readHotel, shiftView } from './hotel.js';
import { ratingsReport, salesExport, salesReport } from './reports.js';
import { balanceOf, credit, expireOld, rules, spend, topupsOf, walletReport, walletView } from './wallet.js';
import { sendWhatsappCode, whatsappReady } from './whatsapp.js';
import { addDays, istDate, round2 } from '../../shared/pricing.js';
import { normalizeEmail, normalizeMobile, validateEmail, validateMobile, validateName } from '../../shared/validation.js';

export const admin = Router();
admin.use(requireAuth('superadmin'));

// ---------- overview ----------
admin.get('/overview', route((req, res) => {
  const { from, to } = dateRange(req.query);
  const chosen = salesReport(null, from, to);
  const day = istDate(new Date());
  const weekAgo = addDays(day, -6);
  const all = salesReport(null, weekAgo, day);
  res.json({
    today: salesReport(null, day, day).totals,
    week: all.totals, range: { from, to, totals: chosen.totals, previous: chosen.previous, days: chosen.days, hours: chosen.hours }, ratings: ratingsReport(null, from, to), wallet: walletReport(null, from, to), topItems: chosen.items.slice(0, 8).map(({ hours: _h, ...i }) => i),
    customers: db.users.filter((u) => u.role === 'customer').length,
    hotelRequests: db.users.filter((u) => u.pending).length,
    resetRequests: { hotel: db.users.filter((u) => u.role === 'hotel' && u.resetRequestedAt).length, customer: db.users.filter((u) => u.role === 'customer' && u.resetRequestedAt).length },
    newCustomers: db.users.filter((u) => u.role === 'customer' && istDate(u.createdAt) >= weekAgo).length,
    hotels: db.restaurants.map((h) => {
      const shift = openShift(h.id);
      const last = db.shifts.filter((s) => s.hotelId === h.id && s.closedAt).at(-1);
      const mine = salesReport(h.id, from, to);
      return {
        id: h.id, name: h.name, active: h.active, acceptingOnline: h.acceptingOnline, sales: mine.totals.sales, bills: mine.totals.bills, cancelled: mine.totals.cancelled,
        waiting: orders.filter((o) => o.hotelId === h.id && o.status === 'Placed').length,
        drawer: shift ? { openedAt: shift.openedAt, openedBy: shift.openedBy, expected: shiftView(shift).expected } : null,
        lastClose: last ? { closedAt: last.closedAt, variance: last.variance, note: last.note } : null,
        rating: h.rating, ratingCount: h.ratingCount || 0, topups: topupsOf((t) => t.hotelId === h.id && t.status === 'pending').length,
        soldOut: db.foods.filter((f) => f.restaurantId === h.id && f.stock === 0).length,
      };
    }),
  });
}));
admin.get('/report', route((req, res) => {
  const { from, to } = dateRange(req.query);
  const id = req.query.hotelId || null;
  if (id && !findHotel(id)) fail(404, 'Hotel not found');
  res.json(salesReport(id, from, to));
}));

// ---------- hotels ----------
admin.get('/hotels', route((_req, res) => res.json(db.restaurants.map((h) => ({ ...h, items: db.foods.filter((f) => f.restaurantId === h.id).length, logins: db.users.filter((u) => u.role === 'hotel' && u.hotelId === h.id).length })))));
const uniquePrefix = (prefix, id) => { if (db.restaurants.some((r) => r.id !== id && r.billPrefix === prefix)) fail(400, `Another hotel already uses the bill prefix ${prefix}`); };
admin.post('/hotels', route((req, res) => {
  const body = req.body || {};
  const base = { id: newId('h'), name: '', cuisine: '', rating: null, ratingCount: 0, time: '20–30 min', offer: '', image: '', ...hotelDefaults, acceptsWallet: false, billPrefix: '' };
  const next = readHotel({ ...body, name: body.name, billPrefix: body.billPrefix }, base, req.user);
  uniquePrefix(next.billPrefix, next.id);
  const source = body.copyMenuFrom ? findHotel(body.copyMenuFrom) || fail(400, 'Choose a hotel to copy the menu from') : null;
  db.restaurants.push(next);
  if (source) {
    for (const food of db.foods.filter((f) => f.restaurantId === source.id)) db.foods.push({ ...structuredClone(food), id: newId('f'), restaurantId: next.id, stock: null, rating: null, ratingCount: 0 });
    prepareFoods(db.foods, next.id);
  }
  audit(req.user, 'Hotel added', next.name, next.id);
  save();
  res.status(201).json(next);
}));
admin.patch('/hotels/:id', route((req, res) => {
  const hotel = findHotel(req.params.id) || fail(404, 'Hotel not found');
  const before = { ...hotel };
  const next = readHotel(req.body || {}, hotel, req.user);
  uniquePrefix(next.billPrefix, hotel.id);
  Object.assign(hotel, next);
  const changed = Object.keys(next).filter((k) => before[k] !== next[k]);
  if (changed.length) audit(req.user, 'Hotel settings changed', `${hotel.name}: ${changed.join(', ')}`, hotel.id);
  save();
  res.json(hotel);
}));

// ---------- logins (hotel and customer) ----------
const view = (u, stats) => ({
  id: u.id, name: u.name, mobile: u.mobile, email: u.email || '', role: u.role, hotelId: u.hotelId, hotelName: findHotel(u.hotelId)?.name, blocked: Boolean(u.blocked), mustChangePassword: Boolean(u.mustChangePin),
  pending: u.pending || null, createdAt: u.createdAt, lastLoginAt: u.lastLoginAt || null, resetRequestedAt: u.resetRequestedAt || null, ...(stats || {}), ...(u.role === 'customer' ? { wallet: balanceOf(u.id).total } : {}),
});
admin.get('/users', route((req, res) => {
  const role = req.query.role === 'hotel' ? 'hotel' : 'customer';
  const stats = new Map();
  if (role === 'customer') for (const o of orders) {
    if (!o.userId || !isSale(o)) continue;
    const s = stats.get(o.userId) || { orders: 0, spent: 0, lastOrderAt: null };
    s.orders += 1; s.spent = round2(s.spent + o.total); s.lastOrderAt = o.createdAt; stats.set(o.userId, s);
  }
  res.json(db.users.filter((u) => u.role === role).map((u) => view(u, role === 'customer' ? stats.get(u.id) || { orders: 0, spent: 0, lastOrderAt: null } : null)).reverse());
}));
function readLogin(body, existing) {
  const fields = {};
  const nameError = validateName(body.name);
  const mobileError = validateMobile(body.mobile);
  if (nameError) fields.name = nameError;
  if (mobileError) fields.mobile = mobileError;
  const mobile = normalizeMobile(body.mobile);
  const taken = !mobileError && findUserByMobile(mobile);
  if (taken && taken.id !== existing?.id) fields.mobile = 'This mobile number already has a login';
  const email = normalizeEmail(body.email);
  const emailError = validateEmail(email);
  if (emailError) fields.email = emailError;
  const emailTaken = email && !emailError && findUserByEmail(email);
  if (emailTaken && emailTaken.id !== existing?.id) fields.email = 'This email already has a login';
  if (Object.keys(fields).length) throw new ApiError(400, Object.values(fields)[0], { fields });
  return { name: body.name.trim().replace(/\s+/g, ' '), mobile, email };
}
// New logins get a one-time password: it is shown once, and must be changed at the first sign-in.
admin.post('/users', route(async (req, res) => {
  const body = req.body || {};
  if (!['hotel', 'customer'].includes(body.role)) fail(400, 'Choose hotel or customer');
  readLogin(body);
  if (body.role === 'hotel' && !findHotel(body.hotelId)) fail(400, 'Choose a hotel for this login');
  const password = randomPassword();
  const hashed = await hashPassword(password);
  const { name, mobile, email } = readLogin(body); // again, in case the number was taken while hashing
  const user = { id: newId('u'), name, mobile, email, role: body.role, ...(body.role === 'hotel' ? { hotelId: body.hotelId } : {}), createdAt: new Date().toISOString(), mustChangePin: true, ...hashed };
  db.users.push(user);
  audit(req.user, `${body.role === 'hotel' ? 'Hotel' : 'Customer'} login created`, `${name} (${mobile})`, user.hotelId);
  save();
  res.status(201).json({ user: view(user), password });
}));
const target = (req) => {
  const user = db.users.find((u) => u.id === req.params.id && u.role !== 'superadmin');
  return user || fail(404, 'Login not found');
};
admin.patch('/users/:id', route((req, res) => {
  const user = target(req);
  const body = req.body || {};
  if (body.name !== undefined || body.mobile !== undefined || body.email !== undefined) {
    const next = readLogin({ name: body.name ?? user.name, mobile: body.mobile ?? user.mobile, email: body.email ?? user.email }, user);
    if (next.mobile !== user.mobile) { audit(req.user, 'Login number changed', `${user.name}: ${user.mobile} to ${next.mobile}`, user.hotelId); endSessionsFor(user.id); }
    Object.assign(user, next);
  }
  if (body.hotelId !== undefined && user.role === 'hotel') {
    if (!findHotel(body.hotelId)) fail(400, 'Choose a hotel for this login');
    user.hotelId = body.hotelId;
  }
  if (typeof body.blocked === 'boolean' && body.blocked !== Boolean(user.blocked)) {
    user.blocked = body.blocked;
    if (user.blocked) endSessionsFor(user.id);
    audit(req.user, user.blocked ? 'Login blocked' : 'Login unblocked', `${user.name} (${user.mobile})`, user.hotelId);
  }
  save();
  res.json(view(user));
}));
// A hotel account made on the sign-in page. Approve it for a hotel here, or for a new one that
// starts with an empty menu and online orders paused.
const waiting = (req) => { const user = target(req); return user.pending ? user : fail(409, 'This request has already been answered'); };
admin.post('/users/:id/approve', route((req, res) => {
  const user = waiting(req);
  let hotel = findHotel(req.body?.hotelId);
  if (req.body?.newHotel === true) {
    const initials = user.pending.hotelName.toUpperCase().replace(/[^A-Z0-9 ]/g, '').split(' ').filter(Boolean).map((w) => w[0]).join('').slice(0, 3) || 'H';
    let billPrefix = initials;
    for (let i = 2; db.restaurants.some((r) => r.billPrefix === billPrefix); i += 1) billPrefix = `${initials}${i}`;
    const base = { id: newId('h'), name: '', cuisine: '', rating: null, ratingCount: 0, time: '20–30 min', offer: '', image: '', ...hotelDefaults, acceptsWallet: false, billPrefix: '' };
    hotel = readHotel({ name: user.pending.hotelName, billPrefix, acceptingOnline: false }, base, req.user);
    db.restaurants.push(hotel);
    audit(req.user, 'Hotel added', hotel.name, hotel.id);
  }
  if (!hotel) fail(400, 'Choose a hotel for this login');
  user.hotelId = hotel.id;
  delete user.pending;
  audit(req.user, 'Hotel account approved', `${user.name} (${user.mobile}) for ${hotel.name}`, hotel.id);
  save();
  res.json(view(user));
}));
admin.post('/users/:id/reject', route((req, res) => {
  const user = waiting(req);
  db.users.splice(db.users.indexOf(user), 1); // never used, and the number is free to ask again
  audit(req.user, 'Hotel account rejected', `${user.name} (${user.mobile}) for ${user.pending.hotelName}`);
  save();
  res.json({ ok: true });
}));
// The person types this code on the forgot-password page together with a new password. Their old
// password keeps working until then, so a false request cannot lock anyone out.
admin.post('/users/:id/reset-code', route(async (req, res) => {
  const user = target(req);
  if (user.blocked) fail(409, 'Unblock this login first');
  const code = randomCode();
  user.reset = { ...(await hashPassword(code)), expiresAt: Date.now() + 2 * 60 * 60 * 1000, tries: 0 }; // 2 hours
  delete user.resetRequestedAt;
  // sent: WhatsApp accepted it. Otherwise the super admin sends it from their own WhatsApp.
  let sent = false; let problem = '';
  if (req.body?.whatsapp === true && whatsappReady()) try { await sendWhatsappCode(user.mobile, code); sent = true; } catch (error) { problem = error.message; console.error('WhatsApp code not sent:', problem); }
  audit(req.user, sent ? 'Reset code sent on WhatsApp' : 'Reset code given', `${user.name} (${user.mobile})`, user.hotelId);
  save();
  res.json({ user: view(user), code, sent, problem });
}));
admin.get('/users/:id/orders', route((req, res) => res.json(orders.filter((o) => o.userId === target(req).id).slice(-100).reverse())));

// ---------- ratings and wallet ----------
const hotelOf = (req) => { const id = req.query.hotelId || null; if (id && !findHotel(id)) fail(404, 'Hotel not found'); return id; };
admin.get('/export', route((req, res) => { const { from, to } = dateRange(req.query); res.json(salesExport(hotelOf(req), from, to)); }));
admin.get('/ratings', route((req, res) => { const { from, to } = dateRange(req.query); res.json(ratingsReport(hotelOf(req), from, to)); }));
admin.get('/wallet', route((req, res) => { const { from, to } = dateRange(req.query); res.json(walletReport(hotelOf(req), from, to, cleanText(req.query.q, 40))); }));
admin.get('/users/:id/wallet', route((req, res) => { const user = target(req); if (user.role !== 'customer') fail(400, 'Only customers have a wallet'); res.json(walletView(user.id)); }));
// Goodwill credit, or taking back a mistake. Both need a reason and stay in the history.
admin.post('/users/:id/wallet', route((req, res) => {
  const user = target(req);
  if (user.role !== 'customer') fail(400, 'Only customers have a wallet');
  const amount = Number(req.body?.amount);
  const note = cleanText(req.body?.note, 120);
  const days = Number(req.body?.days || 0);
  if (!Number.isFinite(amount) || !amount || Math.abs(amount) > rules().maxTopup || round2(amount) !== amount) fail(400, `Enter an amount up to ₹${rules().maxTopup}`);
  if (note.length < 3) fail(400, 'Write a short reason. The customer sees it.');
  if (!Number.isInteger(days) || days < 0 || days > 365) fail(400, 'Choose up to 365 days');
  expireOld(user.id);
  if (amount > 0) credit(user.id, { type: 'credit', kind: days ? 'bonus' : 'cash', amount, expiresAt: days ? new Date(Date.now() + days * 86400000).toISOString() : null, note, by: req.user.name });
  else spend(user.id, -amount, { type: 'debit', note, by: req.user.name });
  audit(req.user, amount > 0 ? 'Wallet credit given' : 'Wallet amount taken back', `${user.name} (${user.mobile}) ₹${Math.abs(amount)}: ${note}`);
  save();
  res.json(walletView(user.id));
}));
admin.get('/wallet/rules', route((_req, res) => res.json(rules())));
admin.put('/wallet/rules', route((req, res) => {
  const body = req.body || {}; const next = { ...rules() }; const errors = [];
  const num = (key, label, min, max) => { const n = Number(body[key] ?? next[key]); if (body[key] === '' || !Number.isInteger(n) || n < min || n > max) errors.push(`${label} must be a whole number from ${min} to ${max}`); else next[key] = n; };
  num('minTopup', 'Smallest top-up', 1, 5000); num('maxTopup', 'Largest top-up', 100, 10000); num('maxBalance', 'Most a wallet can hold', 500, 10000);
  num('firstAmount', 'First top-up amount', 1, 10000); num('firstBonus', 'First top-up bonus', 0, 1000);
  num('silverOrders', 'Orders for Silver', 1, 100); num('silverExtra', 'Silver extra', 0, 20); num('goldOrders', 'Orders for Gold', 1, 200); num('goldExtra', 'Gold extra', 0, 20);
  num('bonusDays', 'Bonus days', 7, 365); num('bonusMonthCap', 'Monthly bonus limit', 0, 5000);
  num('cashbackPercent', 'Cashback', 0, 30); num('cashbackMax', 'Largest cashback', 0, 1000); num('cashbackMinOrder', 'Smallest order for cashback', 0, 10000); num('cashbackDays', 'Cashback days', 7, 365);
  if (body.enabled !== undefined) next.enabled = body.enabled === true;
  if (body.tiers !== undefined) {
    const tiers = (Array.isArray(body.tiers) ? body.tiers : []).slice(0, 6).map((t) => ({ amount: Number(t?.amount), bonus: Number(t?.bonus) }));
    // A bonus above half the amount is almost always a typing mistake.
    if (tiers.some((t) => !Number.isInteger(t.amount) || !Number.isInteger(t.bonus) || t.amount < 1 || t.bonus < 0 || t.bonus > t.amount / 2)) errors.push('Each offer needs an amount, and a bonus of at most half of it');
    if (new Set(tiers.map((t) => t.amount)).size !== tiers.length) errors.push('Use each top-up amount once');
    next.tiers = tiers.sort((a, b) => a.amount - b.amount);
  }
  if (next.firstBonus > next.firstAmount / 2) errors.push('The first top-up bonus can be at most half the amount');
  if (next.goldOrders <= next.silverOrders) errors.push('Gold needs more orders than Silver');
  if (next.minTopup > next.maxTopup || next.maxTopup > next.maxBalance) errors.push('Limits must go up: smallest top-up, largest top-up, most a wallet can hold');
  if (errors.length) throw new ApiError(400, errors.join('. '));
  db.walletRules = next;
  audit(req.user, 'Wallet offers changed', next.tiers.map((t) => `₹${t.amount} gives ₹${t.amount + t.bonus}`).join(', '));
  save();
  res.json(next);
}));

// ---------- coupons ----------
function readCoupon(body, existing) {
  const errors = [];
  const c = { ...existing };
  const code = cleanText(body.code ?? existing?.code, 20).toUpperCase();
  if (!/^[A-Z0-9]{3,20}$/.test(code)) errors.push('Code must be 3 to 20 letters and numbers');
  if (db.coupons.some((x) => x.code === code && x !== existing)) errors.push(`${code} already exists`);
  c.code = code;
  c.type = body.type ?? c.type;
  if (!['flat', 'percent', 'delivery'].includes(c.type)) errors.push('Choose a coupon type');
  const num = (key, label, max, min = 0) => {
    const n = Number(body[key] ?? c[key] ?? 0);
    if (!Number.isFinite(n) || n < min || n > max) errors.push(`${label} must be between ${min} and ${max}`);
    c[key] = round2(n);
  };
  num('value', c.type === 'percent' ? 'Percentage' : 'Amount', c.type === 'percent' ? 100 : 10000, c.type === 'delivery' ? 0 : 1);
  num('minOrder', 'Minimum order', 100000); num('maxDiscount', 'Maximum discount', 10000); num('perCustomer', 'Uses per customer', 1000);
  c.perCustomer = Math.floor(c.perCustomer);
  c.expiresOn = body.expiresOn ?? c.expiresOn ?? '';
  if (c.expiresOn && !/^\d{4}-\d{2}-\d{2}$/.test(c.expiresOn)) errors.push('Check the last date');
  c.description = cleanText(body.description ?? c.description ?? '', 100);
  if (c.description.length < 3) errors.push('Write what the customer gets');
  c.active = (body.active ?? c.active) !== false;
  if (errors.length) throw new ApiError(400, errors.join('. '));
  return c;
}
admin.get('/coupons', route((_req, res) => res.json(db.coupons.map((c) => {
  const used = orders.filter((o) => o.coupon === c.code && isSale(o));
  return { ...c, used: used.length, given: round2(used.reduce((s, o) => s + o.discount, 0)) };
}))));
admin.post('/coupons', route((req, res) => { const c = readCoupon(req.body || {}); db.coupons.push(c); audit(req.user, 'Coupon added', c.code); save(); res.status(201).json(c); }));
admin.patch('/coupons/:code', route((req, res) => {
  const c = db.coupons.find((x) => x.code === req.params.code) || fail(404, 'Coupon not found');
  // The code itself stays fixed: past orders refer to it.
  Object.assign(c, readCoupon({ ...req.body, code: c.code }, c));
  audit(req.user, 'Coupon changed', c.code); save(); res.json(c);
}));

// ---------- activity and backup ----------
admin.get('/audit', route((_req, res) => res.json(db.audit.slice(-300).reverse().map((a) => ({ ...a, hotelName: findHotel(a.hotelId)?.name })))));
admin.get('/backup', route((req, res) => {
  audit(req.user, 'Backup downloaded', `${orders.length} bills`);
  save();
  res.json({ madeAt: new Date().toISOString(), ...db, sessions: undefined, attempts: undefined, users: db.users.map(({ salt: _s, passwordHash: _p, envPin: _e, envMobile: _m, reset: _r, ...u }) => u), orders, ledger });
}));
