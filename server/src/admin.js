// Super admin: hotels, hotel logins, customer logins, coupons, all-hotel sales, activity, backup.
import { Router } from 'express';
import { db, orders, prepareFoods, hotelDefaults, save } from './store.js';
import { ApiError, audit, cleanText, endSessionsFor, fail, findHotel, findUserByEmail, findUserByMobile, hashPassword, newId, randomCode, randomPassword, requireAuth, route } from './lib.js';
import { isSale, openShift } from './orders.js';
import { dateRange, readHotel, shiftView } from './hotel.js';
import { salesReport } from './reports.js';
import { addDays, istDate, round2 } from '../../shared/pricing.js';
import { normalizeEmail, normalizeMobile, validateEmail, validateMobile, validateName } from '../../shared/validation.js';

export const admin = Router();
admin.use(requireAuth('superadmin'));

// ---------- overview ----------
admin.get('/overview', route((_req, res) => {
  const day = istDate(new Date());
  const weekAgo = addDays(day, -6);
  const all = salesReport(null, weekAgo, day);
  res.json({
    today: salesReport(null, day, day).totals,
    week: all.totals, days: all.days, topItems: all.items.slice(0, 8).map(({ hours: _h, ...i }) => i),
    customers: db.users.filter((u) => u.role === 'customer').length,
    resetRequests: { hotel: db.users.filter((u) => u.role === 'hotel' && u.resetRequestedAt).length, customer: db.users.filter((u) => u.role === 'customer' && u.resetRequestedAt).length },
    newCustomers: db.users.filter((u) => u.role === 'customer' && istDate(u.createdAt) >= weekAgo).length,
    hotels: db.restaurants.map((h) => {
      const shift = openShift(h.id);
      const last = db.shifts.filter((s) => s.hotelId === h.id && s.closedAt).at(-1);
      const mine = salesReport(h.id, day, day);
      return {
        id: h.id, name: h.name, active: h.active, acceptingOnline: h.acceptingOnline, sales: mine.totals.sales, bills: mine.totals.bills, cancelled: mine.totals.cancelled,
        waiting: orders.filter((o) => o.hotelId === h.id && o.status === 'Placed').length,
        drawer: shift ? { openedAt: shift.openedAt, openedBy: shift.openedBy, expected: shiftView(shift).expected } : null,
        lastClose: last ? { closedAt: last.closedAt, variance: last.variance, note: last.note } : null,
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
  const base = { id: newId('h'), name: '', cuisine: '', rating: null, time: '20–30 min', offer: '', image: '', ...hotelDefaults, billPrefix: '' };
  const next = readHotel({ ...body, name: body.name, billPrefix: body.billPrefix }, base, req.user);
  uniquePrefix(next.billPrefix, next.id);
  const source = body.copyMenuFrom ? findHotel(body.copyMenuFrom) || fail(400, 'Choose a hotel to copy the menu from') : null;
  db.restaurants.push(next);
  if (source) {
    for (const food of db.foods.filter((f) => f.restaurantId === source.id)) db.foods.push({ ...structuredClone(food), id: newId('f'), restaurantId: next.id, stock: null });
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
  createdAt: u.createdAt, lastLoginAt: u.lastLoginAt || null, resetRequestedAt: u.resetRequestedAt || null, ...(stats || {}),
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
// The person types this code on the forgot-password page together with a new password. Their old
// password keeps working until then, so a false request cannot lock anyone out.
admin.post('/users/:id/reset-code', route(async (req, res) => {
  const user = target(req);
  if (user.blocked) fail(409, 'Unblock this login first');
  const code = randomCode();
  user.reset = { ...(await hashPassword(code)), expiresAt: Date.now() + 24 * 60 * 60 * 1000, tries: 0 };
  delete user.resetRequestedAt;
  audit(req.user, 'Reset code given', `${user.name} (${user.mobile})`, user.hotelId);
  save();
  res.json({ user: view(user), code });
}));
admin.get('/users/:id/orders', route((req, res) => res.json(orders.filter((o) => o.userId === target(req).id).slice(-100).reverse())));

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
  res.json({ madeAt: new Date().toISOString(), ...db, sessions: undefined, attempts: undefined, users: db.users.map(({ salt: _s, passwordHash: _p, envPin: _e, envMobile: _m, reset: _r, ...u }) => u), orders });
}));
