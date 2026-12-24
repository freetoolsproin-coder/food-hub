import express from 'express';
import cors from 'cors';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Load server/.env before anything reads process.env.
try {
  process.loadEnvFile?.(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.env'));
} catch (error) {
  if (error.code !== 'ENOENT') console.warn(`Could not read server/.env: ${error.message}`);
}

const { db, orders, save, saveOrder, findOrder, dataDir, storage, withStore } = await import('./store.js');
const { audit, cleanText, createSession, endSessionsFor, fail, findHotel, findUserByMobile, forPinChange, hashPin, limiter, newId, pinMatches, publicUser, randomPin, requireAuth, route, ApiError } = await import('./lib.js');
const { cancelOrder, findCouponFor, giveTokenNumber, moveStock, readItems, requireCoupon } = await import('./orders.js');
const { hotel: hotelRoutes } = await import('./hotel.js');
const { admin: adminRoutes } = await import('./admin.js');
const { normalizeMobile, validateLogin, validateMobile, validateNewPin, validatePin, validateSignup } = await import('../../shared/validation.js');
const { computeBill, fromIst, hotelStatus, istClock, istDate } = await import('../../shared/pricing.js');

const app = express();
app.disable('x-powered-by');
// On Vercel requests arrive through its proxy; trust it so req.ip is the visitor's address.
app.set('trust proxy', process.env.VERCEL ? true : 'loopback');
app.use(cors());
app.use(express.json({ limit: '200kb' }));

// ---------- first logins, from server/.env ----------
// Creates the super admin and the first hotel login. Changing a MOBILE or PIN in server/.env
// and restarting updates that login, so it also resets a forgotten password. While .env stays
// the same, a password chosen in the app is never touched.
const setupProblem = {}; // why a login could not be made, shown on its sign-in page
async function ensureLogin(role, prefix) {
  const label = role === 'superadmin' ? 'Super admin' : 'Hotel';
  const mobile = normalizeMobile(process.env[`${prefix}_MOBILE`]);
  const pin = process.env[`${prefix}_PIN`]?.trim();
  if (!mobile || !pin) {
    setupProblem[role] = `${prefix}_MOBILE and ${prefix}_PIN are not set`;
    return;
  }
  // This PIN only works until the first sign-in, so on the hotel's own computer an easy one is
  // allowed. On the internet it must be a strong one.
  const online = storage !== 'file' || process.env.NODE_ENV === 'production';
  const problem = validateMobile(mobile) || (online ? validateNewPin(pin, mobile) : validatePin(pin));
  if (problem) { setupProblem[role] = `${prefix}_MOBILE or ${prefix}_PIN was not accepted: ${problem}`; console.warn(`${label} login NOT updated. Check ${prefix}_MOBILE and ${prefix}_PIN in server/.env: ${problem}.`); return; }
  const owner = findUserByMobile(mobile);
  if (owner && owner.role !== role) { console.warn(`${label} login NOT updated. ${prefix}_MOBILE already belongs to a ${owner.role} login. Use another number.`); return; }
  const user = db.users.find((u) => u.role === role && u.envPin) || owner;
  if (!user) {
    if (role === 'hotel' && db.users.some((u) => u.role === 'hotel')) return;
    const hashed = await hashPin(pin);
    db.users.push({ id: newId('u'), name: cleanText(process.env[`${prefix}_NAME`], 100) || (role === 'superadmin' ? 'Super Admin' : 'Hotel Counter'), mobile, role, ...(role === 'hotel' ? { hotelId: db.restaurants[0].id } : {}), createdAt: new Date().toISOString(), mustChangePin: true, envPin: hashed, envMobile: mobile, ...hashed });
    save();
    console.log(`${label} login created from server/.env`);
    return;
  }
  const newPin = !(await pinMatches(pin, user.envPin));
  const newMobile = mobile !== (user.envMobile || user.mobile);
  if (!newPin && !newMobile) return;
  if (owner && owner !== user) { console.warn(`${label} login NOT updated. ${prefix}_MOBILE already belongs to another login.`); return; }
  if (newMobile) user.mobile = mobile;
  if (newPin) { const hashed = await hashPin(pin); Object.assign(user, hashed, { envPin: hashed, mustChangePin: true }); }
  user.envMobile = mobile;
  endSessionsFor(user.id);
  audit(null, `${label} login updated from server/.env`, mobile, user.hotelId);
  save();
  console.log(`${label} login updated from server/.env`);
}
// Runs once, before the first request is answered. If the database cannot be reached it is
// tried again on the next request.
let started;
const start = () => (started ??= withStore(true, async () => {
  // Accounts from the old email sign-in have no mobile number, so their sessions end here.
  for (const u of db.users) if (!u.mobile) endSessionsFor(u.id);
  await ensureLogin('superadmin', 'SUPERADMIN');
  await ensureLogin('hotel', 'HOTEL');
}).catch((error) => { started = null; throw error; }));

app.use('/api', async (req, res, next) => {
  if (req.path === '/health' || req.path.startsWith('/location/')) return next();
  const write = req.method !== 'GET' || req.path === '/admin/backup';
  const send = res.json.bind(res);
  if (storage === 'none' && write) return res.status(503).json({ error: 'The online database is not connected yet, so nothing can be saved. In Vercel, open this project, choose Storage, connect a Neon database, then redeploy.' });
  try {
    await start();
    if (storage !== 'database') return next();
    // Hold the answer back until the change is safely in the database.
    const answer = await withStore(write, () => new Promise((resolve) => { res.json = (body) => { resolve(body); return res; }; next(); }));
    return send(answer);
  } catch (error) {
    console.error('Database problem:', error.message);
    return (res.status(503), send({ error: 'Could not reach the database. Nothing was saved. Try again in a moment.' }));
  }
});

// ---------- public ----------
const publicHotel = (h) => {
  const { id, name, cuisine, image, rating, offer, address, phone, fee, minOrder, prepMinutes, openTime, closeTime, gstin, gstRate, pricesIncludeGst, acceptingOnline, active, fssai } = h;
  return { id, name, cuisine, image, rating, offer, address, phone, fee, minOrder, prepMinutes, openTime, closeTime, gstin, gstRate, pricesIncludeGst, acceptingOnline, active, fssai, time: `${prepMinutes}–${prepMinutes + 10} min` };
};
app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'FoodHub API' }));
app.get('/api/restaurants', (_req, res) => res.json(db.restaurants.filter((h) => h.active !== false).map(publicHotel)));
app.get('/api/foods', (req, res) => {
  const active = new Set(db.restaurants.filter((h) => h.active !== false).map((h) => h.id));
  res.json(db.foods.filter((f) => f.available !== false && active.has(f.restaurantId) && (!req.query.restaurantId || f.restaurantId === req.query.restaurantId))
    .map(({ stock, lowStock, addedIn: _a, ...f }) => ({ ...f, soldOut: stock === 0, ...(stock !== null && stock > 0 && stock <= lowStock ? { left: stock } : {}) })));
});

// ---------- sign up, sign in ----------
const MIN15 = 15 * 60 * 1000;
const byMobile = limiter('login', 5, MIN15); // a 6-digit PIN is only safe with a strict limit per number
const byDevice = limiter('login-ip', 40, MIN15);
const signups = limiter('signup', 20, 60 * 60 * 1000);
const portals = { customer: 'Customer', hotel: 'Hotel', superadmin: 'Super admin' };
const decoy = await hashPin(randomPin());

app.post('/api/auth/signup', route(async (req, res) => {
  const body = req.body || {};
  const fields = validateSignup(body);
  if (Object.keys(fields).length) throw new ApiError(400, Object.values(fields)[0], { fields });
  if (!signups.allow(req.ip)) fail(429, 'Too many new accounts from this device. Try again in an hour.');
  const mobile = normalizeMobile(body.mobile);
  const taken = () => { if (findUserByMobile(mobile)) throw new ApiError(409, 'This mobile number already has a login. Sign in instead.', { fields: { mobile: 'This mobile number already has a login. Sign in instead.' } }); };
  taken();
  const hashed = await hashPin(body.pin);
  taken();
  const user = { id: newId('u'), name: body.name.trim().replace(/\s+/g, ' '), mobile, role: 'customer', createdAt: new Date().toISOString(), lastLoginAt: new Date().toISOString(), ...hashed };
  db.users.push(user);
  res.status(201).json(createSession(user));
}));

app.post('/api/auth/login', route(async (req, res) => {
  const body = req.body || {};
  const fields = validateLogin(body);
  if (Object.keys(fields).length) throw new ApiError(400, Object.values(fields)[0], { fields });
  const mobile = normalizeMobile(body.mobile);
  if (setupProblem[body.portal] && !db.users.some((u) => u.role === body.portal)) fail(409, `This login is not set up yet. ${setupProblem[body.portal]}. ${process.env.VERCEL ? 'Fix it in Vercel > Settings > Environment Variables, then redeploy.' : 'Fix it in server/.env, then restart.'}`);
  if (!byDevice.allow(req.ip)) fail(429, 'Too many tries from this device. Wait 15 minutes and try again.');
  if (!byMobile.allow(mobile)) fail(429, 'Too many wrong tries for this number. Wait 15 minutes and try again.');
  const user = findUserByMobile(mobile);
  const ok = await pinMatches(body.pin, user || decoy) && Boolean(user);
  if (!ok) fail(401, 'Mobile number or password is wrong');
  byMobile.clear(mobile);
  if (user.blocked) fail(403, 'This login is blocked. Contact the super admin.');
  const portal = portals[body.portal] ? body.portal : 'customer';
  if (user.role !== portal) fail(403, `This number is a ${portals[user.role].toLowerCase()} login. Use the ${portals[user.role].toLowerCase()} sign-in page.`, { portal: user.role });
  if (user.role === 'hotel' && findHotel(user.hotelId)?.active === false) fail(403, 'This hotel has been switched off by the super admin');
  user.lastLoginAt = new Date().toISOString();
  res.json(createSession(user));
}));

const anyone = [forPinChange, requireAuth()];
app.get('/api/auth/me', anyone, (req, res) => res.json({ user: publicUser(req.user) }));
app.post('/api/auth/logout', anyone, (req, res) => { delete db.sessions[req.sessionKey]; save(); res.json({ ok: true }); });
app.post('/api/auth/change-pin', anyone, route(async (req, res) => {
  const { currentPin, newPin } = req.body || {};
  if (!byMobile.allow(req.user.mobile)) fail(429, 'Too many wrong tries. Wait 15 minutes and try again.');
  if (!(await pinMatches(String(currentPin ?? ''), req.user))) throw new ApiError(400, 'Current password is wrong', { fields: { currentPin: 'Current password is wrong' } });
  byMobile.clear(req.user.mobile);
  const problem = validateNewPin(newPin, req.user.mobile) || (newPin === currentPin ? 'Choose a password different from the current one' : '');
  if (problem) throw new ApiError(400, problem, { fields: { newPin: problem } });
  Object.assign(req.user, await hashPin(newPin), { mustChangePin: false });
  endSessionsFor(req.user.id, req.sessionKey);
  audit(req.user, 'Password changed', req.user.mobile, req.user.hotelId);
  save();
  res.json({ user: publicUser(req.user) });
}));

// ---------- customer ----------
const customer = requireAuth('customer');
app.patch('/api/me', customer, route((req, res) => {
  const { addresses, favourites, name } = req.body || {};
  if (name !== undefined) {
    const problem = validateSignup({ name, mobile: req.user.mobile, pin: '' }).name;
    if (problem) fail(400, problem);
    req.user.name = name.trim().replace(/\s+/g, ' ');
  }
  if (addresses !== undefined) {
    if (!Array.isArray(addresses) || addresses.length > 5) fail(400, 'You can save up to 5 addresses');
    req.user.addresses = addresses.map((a) => ({ label: cleanText(a?.label, 20) || 'Home', text: cleanText(a?.text, 300) })).filter((a) => a.text.length >= 10);
  }
  if (favourites !== undefined) {
    if (!Array.isArray(favourites) || favourites.length > 300) fail(400, 'Too many favourites');
    req.user.favourites = [...new Set(favourites.filter((id) => db.foods.some((f) => f.id === id)))];
  }
  save();
  res.json({ user: publicUser(req.user) });
}));
app.get('/api/coupons', customer, (req, res) => {
  const today = istDate(new Date());
  res.json(db.coupons.filter((c) => c.active !== false && !(c.expiresOn && c.expiresOn < today)).map((c) => findCouponFor(c.code, req.user.id)));
});

const orderView = ({ requestId: _r, payments: _p, ...o }) => ({ ...o, hotelName: findHotel(o.hotelId)?.name, hotelPhone: findHotel(o.hotelId)?.phone });
const recentOrders = limiter('orders', 20, 10 * 60 * 1000);

app.post('/api/orders', customer, route((req, res) => {
  const body = req.body || {};
  if (typeof body.requestId !== 'string' || !/^[\w-]{8,64}$/.test(body.requestId)) fail(400, 'Missing request id');
  const done = orders.findLast((o) => o.requestId === body.requestId && o.userId === req.user.id);
  if (done) return res.json(orderView(done));
  const hotel = findHotel(body.hotelId) || fail(400, 'Choose a hotel');
  if (!['Delivery', 'Pickup'].includes(body.type)) fail(400, 'Choose delivery or pickup');
  const address = cleanText(body.address, 300);
  if (body.type === 'Delivery' && address.length < 10) throw new ApiError(400, 'Enter the full delivery address', { fields: { address: 'Enter the full delivery address' } });

  let scheduledFor = null;
  if (body.scheduledFor) {
    const when = new Date(body.scheduledFor);
    if (Number.isNaN(when.getTime()) || when < new Date() || when > new Date(Date.now() + 2 * 86400000)) fail(400, 'Choose a time from now until tomorrow');
    if (hotel.active === false || hotel.acceptingOnline === false) fail(409, hotelStatus(hotel).reason);
    const clock = istClock(when);
    if (clock < hotel.openTime || clock > hotel.closeTime) fail(400, 'Choose a time when the hotel is open');
    scheduledFor = when.toISOString();
  } else {
    const now = hotelStatus(hotel);
    if (!now.open) fail(409, `${hotel.name} is not taking orders now. ${now.reason}.`);
  }
  if (!recentOrders.allow(req.user.id)) fail(429, 'Too many orders in a short time. Wait a few minutes.');

  const { items, subtotal } = readItems(body.items, hotel.id);
  if (subtotal < hotel.minOrder) fail(400, `The minimum order is ₹${hotel.minOrder}`);
  const coupon = body.couponCode ? requireCoupon(body.couponCode, req.user.id, subtotal) : null;
  const bill = computeBill({ subtotal, hotel, coupon, isDelivery: body.type === 'Delivery' });
  // If a price changed while the cart was open, say so instead of charging a different total.
  if (Number(body.expectedTotal) !== bill.total) fail(409, `The total is now ₹${bill.total}. Check your cart and place the order again.`, { code: 'total-changed' });
  const now = new Date();
  const order = {
    id: newId('o'), requestId: body.requestId, channel: 'online', hotelId: hotel.id, type: body.type, status: 'Placed',
    items, userId: req.user.id, customer: req.user.name, mobile: req.user.mobile,
    ...(body.type === 'Delivery' ? { address } : {}), ...(scheduledFor ? { scheduledFor } : {}),
    requests: Array.isArray(body.requests) ? [...new Set(body.requests.map((r) => cleanText(r, 40)).filter(Boolean))].slice(0, 12) : [],
    note: cleanText(body.note, 300), payBy: body.payBy === 'UPI' ? 'UPI' : 'Cash',
    subtotal: bill.subtotal, discount: bill.discount, delivery: bill.delivery, ...(bill.coupon ? { coupon: bill.coupon } : {}),
    gstRate: bill.gstRate, taxable: bill.taxable, cgst: bill.cgst, sgst: bill.sgst, tax: bill.tax, roundOff: bill.roundOff, total: bill.total,
    payments: [], timeline: [{ status: 'Placed', at: now.toISOString(), by: 'Customer' }], createdAt: now.toISOString(), date: istDate(now),
  };
  giveTokenNumber(order);
  moveStock(items, -1);
  saveOrder(order);
  save();
  return res.status(201).json(orderView(order));
}));
const mine = (req) => { const o = findOrder(req.params.id); return o && o.userId === req.user.id ? o : fail(404, 'Order not found'); };
app.get('/api/orders', customer, (req, res) => res.json(orders.filter((o) => o.userId === req.user.id).slice(-50).reverse().map(orderView)));
app.get('/api/orders/:id', customer, route((req, res) => res.json(orderView(mine(req)))));
app.post('/api/orders/:id/cancel', customer, route((req, res) => {
  const order = mine(req);
  if (order.status !== 'Placed') fail(409, 'The hotel has already accepted this order. Call the hotel to cancel it.');
  cancelOrder(order, req.user, cleanText(req.body?.reason, 100) || 'Cancelled by customer');
  save();
  res.json(orderView(order));
}));
app.post('/api/orders/:id/rate', customer, route((req, res) => {
  const order = mine(req);
  if (!['Delivered', 'Picked up'].includes(order.status)) fail(409, 'You can rate an order after you receive it');
  const stars = Number(req.body?.stars);
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) fail(400, 'Choose 1 to 5 stars');
  order.rating = { stars, comment: cleanText(req.body.comment, 300), at: new Date().toISOString() };
  saveOrder(order);
  const rated = orders.filter((o) => o.hotelId === order.hotelId && o.rating);
  findHotel(order.hotelId).rating = Math.round((rated.reduce((s, o) => s + o.rating.stars, 0) / rated.length) * 10) / 10;
  save();
  res.json(orderView(order));
}));

// ---------- location ----------
let lastReverseLookupAt = 0;
app.get('/api/location/reverse', async (req, res) => {
  const lat = Number(req.query.lat);
  const lon = Number(req.query.lon);
  if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lon) || lon < -180 || lon > 180) return res.status(400).json({ error: 'Valid latitude and longitude are required' });
  if (Date.now() - lastReverseLookupAt < 1000) return res.status(429).json({ error: 'Please wait a moment before trying another location lookup' });
  lastReverseLookupAt = Date.now();
  try {
    const url = new URL('https://nominatim.openstreetmap.org/reverse');
    url.search = new URLSearchParams({ format: 'jsonv2', lat: String(lat), lon: String(lon), zoom: '18', addressdetails: '1' }).toString();
    const response = await fetch(url, { headers: { 'User-Agent': 'FoodHub/2.0 (location lookup)' }, signal: AbortSignal.timeout(8000) });
    if (!response.ok) return res.status(502).json({ error: 'The location service could not resolve these coordinates' });
    const result = await response.json();
    if (!result.display_name && !result.name) return res.status(404).json({ error: 'No address was found for these coordinates' });
    const a = result.address || {};
    const city = a.city || a.town || a.village || a.municipality || a.county || a.state_district;
    return res.json({ city: city || result.name || result.display_name?.split(',')[0] || 'Current location', displayName: result.display_name || '' });
  } catch {
    return res.status(502).json({ error: 'The location service is unavailable. Please try again.' });
  }
});

app.use('/api/hotel', hotelRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));

app.use((error, _req, res, _next) => {
  if (error instanceof ApiError) return res.status(error.status).json({ error: error.message, ...error.extra });
  if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON body' });
  if (error.type === 'entity.too.large') return res.status(413).json({ error: 'Request is too large' });
  console.error(error);
  return res.status(500).json({ error: 'Something went wrong on the server' });
});

// Vercel runs the exported app as a function; locally we start a normal server.
export default app;
if (!process.env.VERCEL) {
  const port = process.env.PORT || 4000;
  app.listen(port, () => console.log(`FoodHub API running on http://localhost:${port} (data: ${storage === 'database' ? 'database' : dataDir})`));
  start().catch((error) => console.error('Database problem:', error.message));
}
