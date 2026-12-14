import express from 'express';
import cors from 'cors';
import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Load server/.env (ADMIN_EMAIL, ADMIN_PASSWORD, PORT ...) before anything reads process.env.
try {
  process.loadEnvFile?.(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.env'));
} catch (error) {
  if (error.code !== 'ENOENT') console.warn(`Could not read server/.env: ${error.message}`);
}

const { db, save, dataDir } = await import('./store.js');
const { validateSignup, validateLogin, validateNewPassword, validateEmail, normalizeEmail } = await import('../../shared/validation.js');
const { SPICE_LEVELS, NOTE_MAX, computeBill, unitPrice } = await import('../../shared/pricing.js');

const scrypt = promisify(scryptCallback);
const app = express();
app.disable('x-powered-by');
// On Vercel requests arrive through its proxy; trust it so req.ip is the visitor's address
// (the sign-in limits are counted per visitor, not for everyone at once).
app.set('trust proxy', process.env.VERCEL ? true : 'loopback');
app.use(cors());
app.use(express.json({ limit: '100kb' }));

let lastReverseLookupAt = 0;
const sessionLifetimeMs = 7 * 24 * 60 * 60 * 1000;
const resetLifetimeMs = 15 * 60 * 1000;
const resetTokens = new Map();
const orderStatuses = ['Order received', 'Accepted', 'Preparing', 'Out for delivery', 'Delivered', 'Cancelled'];

// ---------- helpers ----------
const findUserByEmail = (email) => db.users.find((user) => user.email === email);
const findUserById = (id) => db.users.find((user) => user.id === id);
const hashToken = (token) => createHash('sha256').update(token).digest('hex');
const cleanText = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max + 1) : '');

function publicUser(user) {
  return { id: user.id, name: user.name, email: user.email, role: user.role || 'customer' };
}

const validEmail = (value) => !validateEmail(value);

// Sends 400 with one message per invalid field, e.g. { error, fields: { email: '...' } }.
function sendFieldErrors(res, fields) {
  return res.status(400).json({ error: Object.values(fields)[0], fields });
}

async function hashPassword(password, salt = randomBytes(16)) {
  const passwordHash = await scrypt(password, salt, 64);
  return { salt: salt.toString('hex'), passwordHash: passwordHash.toString('hex') };
}

async function passwordMatches(password, user) {
  const { passwordHash } = await hashPassword(password, Buffer.from(user.salt, 'hex'));
  const storedHash = Buffer.from(user.passwordHash, 'hex');
  const candidateHash = Buffer.from(passwordHash, 'hex');
  return storedHash.length === candidateHash.length && timingSafeEqual(storedHash, candidateHash);
}

// A dummy hash so a login for an unknown email takes as long as a real one.
const dummyUser = await hashPassword(randomBytes(16).toString('hex'));

function removeExpiredSessions() {
  const now = Date.now();
  let changed = false;
  for (const [key, session] of Object.entries(db.sessions)) {
    if (session.expiresAt <= now) { delete db.sessions[key]; changed = true; }
  }
  if (changed) save();
}

function createSession(user) {
  removeExpiredSessions();
  const token = randomBytes(32).toString('hex');
  // Only a hash of the token is stored, so a copied data file cannot be used to sign in.
  db.sessions[hashToken(token)] = { userId: user.id, expiresAt: Date.now() + sessionLifetimeMs };
  save();
  return { token, user: publicUser(user) };
}

function endSessionsFor(userId) {
  for (const [key, session] of Object.entries(db.sessions)) {
    if (session.userId === userId) delete db.sessions[key];
  }
}

// Simple in-memory attempt limiter (per IP + key).
const attempts = new Map();
function limiter({ max, windowMs, message }) {
  return {
    blocked(key) {
      const entry = attempts.get(key);
      if (!entry || entry.resetAt <= Date.now()) return false;
      return entry.count >= max;
    },
    hit(key) {
      const entry = attempts.get(key);
      if (!entry || entry.resetAt <= Date.now()) attempts.set(key, { count: 1, resetAt: Date.now() + windowMs });
      else entry.count += 1;
    },
    clear(key) { attempts.delete(key); },
    message,
  };
}
const loginIpLimiter = limiter({ max: 30, windowMs: 15 * 60 * 1000, message: 'Too many failed sign-in attempts from this device. Please wait 15 minutes and try again.' });
const loginLimiter = limiter({ max: 5, windowMs: 15 * 60 * 1000, message: 'Too many failed sign-in attempts. Please wait 15 minutes and try again.' });
const accountLimiter = limiter({ max: 10, windowMs: 60 * 60 * 1000, message: 'Too many requests from this device. Please try again later.' });
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of attempts) if (entry.resetAt <= now) attempts.delete(key);
  for (const [key, entry] of resetTokens) if (entry.expiresAt <= now) resetTokens.delete(key);
}, 10 * 60 * 1000).unref();

function requireAuth(req, res, next) {
  const token = req.get('authorization')?.match(/^Bearer ([\da-f]{64})$/i)?.[1];
  const key = token && hashToken(token.toLowerCase());
  const session = key && db.sessions[key];
  if (!session || session.expiresAt <= Date.now()) {
    if (session) { delete db.sessions[key]; save(); }
    return res.status(401).json({ error: 'Please sign in to continue' });
  }
  const user = findUserById(session.userId);
  if (!user) {
    delete db.sessions[key];
    save();
    return res.status(401).json({ error: 'Please sign in to continue' });
  }
  req.user = user;
  req.sessionKey = key;
  next();
}

function requireAdmin(req, res, next) {
  requireAuth(req, res, () => {
    if (req.user.role !== 'admin') return res.status(403).json({ error: 'This account does not have admin access' });
    next();
  });
}

// ---------- admin account from server/.env ----------
async function ensureAdminAccount() {
  const email = cleanText(process.env.ADMIN_EMAIL, 254).toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) {
    console.warn('No admin account configured. Set ADMIN_EMAIL and ADMIN_PASSWORD in server/.env and restart.');
    return;
  }
  if (!validEmail(email) || password.length < 12 || password.length > 128) {
    console.warn('ADMIN_EMAIL must be a valid email and ADMIN_PASSWORD must be 12-128 characters. Admin account not created.');
    return;
  }
  const name = cleanText(process.env.ADMIN_NAME, 100) || 'FoodHub Admin';
  let user = findUserByEmail(email);
  if (!user) {
    user = { id: randomBytes(16).toString('hex'), name, email, role: 'admin', createdAt: new Date().toISOString(), ...(await hashPassword(password)) };
    db.users.push(user);
    console.log(`Admin account created for ${email}`);
  } else {
    if (user.role !== 'admin') user.role = 'admin';
    // server/.env is the source of truth for the admin password.
    if (!(await passwordMatches(password, user))) {
      Object.assign(user, await hashPassword(password));
      endSessionsFor(user.id);
      console.log(`Admin password for ${email} updated from server/.env`);
    }
  }
  save();
}
await ensureAdminAccount();

// ---------- catalogue validation ----------
function validateFood(input, existing = {}) {
  const food = { ...existing };
  const errors = [];
  const has = (key) => Object.prototype.hasOwnProperty.call(input, key);
  const required = !existing.id;

  if (required || has('name')) {
    const name = cleanText(input.name, 120);
    if (name.length < 2 || name.length > 120) errors.push('Dish name must be 2-120 characters');
    food.name = name;
  }
  if (required || has('restaurantId')) {
    if (!db.restaurants.some((r) => r.id === input.restaurantId)) errors.push('Choose a valid restaurant');
    food.restaurantId = input.restaurantId;
  }
  if (required || has('category')) {
    const category = cleanText(input.category, 50);
    if (!category || category.length > 50) errors.push('Category is required (max 50 characters)');
    food.category = category;
  }
  if (required || has('price')) {
    let price = Number(input.price);
    const paise = Math.round(price * 100);
    // Compare with a small tolerance: 19.99 * 100 is 1998.9999999999998 in floating point.
    if (input.price === '' || input.price === null || !Number.isFinite(price) || price <= 0 || price > 100000 || Math.abs(paise - price * 100) > 1e-6) errors.push('Price must be a positive amount up to ₹1,00,000 with at most 2 decimals');
    else price = paise / 100;
    food.price = price;
  }
  if (required || has('veg')) {
    if (typeof input.veg !== 'boolean') errors.push('Choose veg or non-veg');
    food.veg = input.veg;
  }
  if (required || has('description')) {
    const description = cleanText(input.description, 300);
    if (description.length > 300) errors.push('Description can be at most 300 characters');
    food.description = description;
  }
  if (required || has('image')) {
    const image = cleanText(input.image, 1000);
    if (image && !/^https?:\/\/\S+$/i.test(image)) errors.push('Image must be an http(s) URL');
    food.image = image || 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=800';
  }
  if (required || has('tag')) {
    const tag = cleanText(input.tag, 30);
    if (tag.length > 30) errors.push('Tag can be at most 30 characters');
    if (tag) food.tag = tag; else delete food.tag;
  }
  if (required || has('ingredients')) {
    // Accepts a list or one comma-separated string.
    const raw = Array.isArray(input.ingredients) ? input.ingredients : typeof input.ingredients === 'string' ? input.ingredients.split(',') : input.ingredients == null ? [] : null;
    if (!raw) errors.push('Ingredients must be a list');
    else {
      const ingredients = raw.map((item) => cleanText(item, 40)).filter(Boolean);
      if (ingredients.length > 25) errors.push('Add at most 25 ingredients');
      if (ingredients.some((item) => item.length > 40)) errors.push('Each ingredient can be at most 40 characters');
      food.ingredients = [...new Set(ingredients)];
    }
  }
  if (required || has('addons')) {
    const raw = input.addons == null ? [] : input.addons;
    if (!Array.isArray(raw) || raw.length > 10) errors.push('Add at most 10 extras');
    else {
      const addons = [];
      raw.forEach((addon, index) => {
        const name = cleanText(addon?.name, 50);
        const price = Number(addon?.price);
        if (name.length < 2 || name.length > 50) errors.push(`Extra ${index + 1}: name must be 2-50 characters`);
        if (addon?.price === '' || !Number.isFinite(price) || price < 0 || price > 10000 || Math.abs(Math.round(price * 100) - price * 100) > 1e-6) errors.push(`Extra ${index + 1}: price must be ₹0-₹10,000 with at most 2 decimals`);
        const id = typeof addon?.id === 'string' && /^[\w-]{1,20}$/.test(addon.id) ? addon.id : `a${randomBytes(3).toString('hex')}`;
        addons.push({ id, name, price: Math.round(price * 100) / 100 });
      });
      if (new Set(addons.map((a) => a.name.toLowerCase())).size !== addons.length) errors.push('Each extra needs a different name');
      if (new Set(addons.map((a) => a.id)).size !== addons.length) addons.forEach((a, i) => { a.id = `a${i + 1}`; });
      food.addons = addons;
    }
  }
  if (required || has('spiceOptions')) {
    if (input.spiceOptions !== undefined && typeof input.spiceOptions !== 'boolean') errors.push('Spice choice must be true or false');
    food.spiceOptions = input.spiceOptions === true;
  }
  if (has('available')) {
    if (typeof input.available !== 'boolean') errors.push('Availability must be true or false');
    food.available = input.available;
  } else if (required) food.available = true;
  if (required) food.rating = null;
  return { food, errors };
}

// ---------- public routes ----------
app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'FoodHub API' }));
app.get('/api/restaurants', (_req, res) => res.json(db.restaurants));
app.get('/api/foods', (req, res) => {
  const { restaurantId, category, q } = req.query;
  let list = db.foods.filter((food) => food.available !== false);
  if (restaurantId) list = list.filter((food) => food.restaurantId === restaurantId);
  if (category) list = list.filter((food) => food.category === category);
  if (q) list = list.filter((food) => `${food.name} ${food.description}`.toLowerCase().includes(String(q).toLowerCase()));
  res.json(list);
});

// ---------- auth ----------
app.post('/api/auth/signup', async (req, res) => {
  const ipKey = `signup:${req.ip}`;
  if (accountLimiter.blocked(ipKey)) return res.status(429).json({ error: accountLimiter.message });
  const body = req.body || {};
  const fields = validateSignup(body);
  if (Object.keys(fields).length) return sendFieldErrors(res, fields);
  const name = body.name.trim().replace(/\s+/g, ' ');
  const email = normalizeEmail(body.email);
  const password = body.password;
  if (findUserByEmail(email)) return res.status(409).json({ error: 'An account with this email already exists. Sign in instead.', fields: { email: 'An account with this email already exists' } });
  accountLimiter.hit(ipKey);
  const credentials = await hashPassword(password);
  if (findUserByEmail(email)) return res.status(409).json({ error: 'An account with this email already exists. Sign in instead.', fields: { email: 'An account with this email already exists' } });
  const user = { id: randomBytes(16).toString('hex'), name, email, role: 'customer', createdAt: new Date().toISOString(), ...credentials };
  db.users.push(user);
  res.status(201).json(createSession(user));
});

app.post('/api/auth/login', async (req, res) => {
  const body = req.body || {};
  const fields = validateLogin(body);
  if (fields.email || (fields.password && fields.password !== 'Email or password is incorrect')) return sendFieldErrors(res, fields);
  const email = normalizeEmail(body.email);
  const password = body.password;
  const key = `login:${req.ip}:${email}`;
  const ipKey = `login-ip:${req.ip}`;
  if (loginIpLimiter.blocked(ipKey)) return res.status(429).json({ error: loginIpLimiter.message });
  if (loginLimiter.blocked(key)) return res.status(429).json({ error: loginLimiter.message });
  const user = findUserByEmail(email);
  const ok = typeof password === 'string' && password.length <= 128 && await passwordMatches(password, user || dummyUser) && Boolean(user);
  if (!ok) {
    loginLimiter.hit(key);
    loginIpLimiter.hit(ipKey);
    return res.status(401).json({ error: 'Email or password is incorrect' });
  }
  loginLimiter.clear(key);
  res.json(createSession(user));
});

app.get('/api/auth/me', requireAuth, (req, res) => res.json({ user: publicUser(req.user) }));
app.post('/api/auth/logout', requireAuth, (req, res) => {
  delete db.sessions[req.sessionKey];
  save();
  res.json({ ok: true });
});

app.post('/api/auth/forgot-password', (req, res) => {
  const ipKey = `forgot:${req.ip}`;
  if (accountLimiter.blocked(ipKey)) return res.status(429).json({ error: accountLimiter.message });
  const emailError = validateEmail(req.body?.email);
  if (emailError) return sendFieldErrors(res, { email: emailError });
  accountLimiter.hit(ipKey);
  const email = normalizeEmail(req.body.email);
  const user = findUserByEmail(email);
  const response = { message: 'If an account exists for that email, password reset instructions are available.' };
  // Demo flow: the token is shown in the app instead of emailed. Never for admins
  // (their password is managed in server/.env) and never in production.
  if (user && user.role !== 'admin' && process.env.NODE_ENV !== 'production') {
    const token = randomBytes(32).toString('hex');
    resetTokens.set(token, { userId: user.id, expiresAt: Date.now() + resetLifetimeMs });
    response.resetToken = token;
  }
  res.json(response);
});

app.post('/api/auth/reset-password', async (req, res) => {
  const token = typeof req.body.token === 'string' ? req.body.token.trim() : '';
  const password = req.body.password;
  const reset = resetTokens.get(token);
  if (!reset || reset.expiresAt <= Date.now()) {
    resetTokens.delete(token);
    return res.status(400).json({ error: 'This reset link is invalid or has expired. Request a new one.' });
  }
  const user = findUserById(reset.userId);
  const passwordError = user && validateNewPassword(password, { email: user.email, name: user.name });
  if (passwordError) return sendFieldErrors(res, { password: passwordError });
  if (!user) {
    resetTokens.delete(token);
    return res.status(400).json({ error: 'This reset link is invalid or has expired. Request a new one.' });
  }
  Object.assign(user, await hashPassword(password));
  resetTokens.delete(token);
  endSessionsFor(user.id);
  save();
  res.json({ ok: true });
});

// ---------- location ----------
app.get('/api/location/reverse', async (req, res) => {
  const lat = Number(req.query.lat);
  const lon = Number(req.query.lon);
  if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lon) || lon < -180 || lon > 180) {
    return res.status(400).json({ error: 'Valid latitude and longitude are required' });
  }
  if (Date.now() - lastReverseLookupAt < 1000) {
    return res.status(429).json({ error: 'Please wait a moment before trying another location lookup' });
  }
  lastReverseLookupAt = Date.now();
  try {
    const url = new URL('https://nominatim.openstreetmap.org/reverse');
    url.search = new URLSearchParams({ format: 'jsonv2', lat: String(lat), lon: String(lon), zoom: '10', addressdetails: '1' }).toString();
    const response = await fetch(url, { headers: { 'User-Agent': 'FoodHub/1.0 (location lookup)' }, signal: AbortSignal.timeout(8000) });
    if (!response.ok) return res.status(502).json({ error: 'The location service could not resolve these coordinates' });
    const result = await response.json();
    if (!result.display_name && !result.name) return res.status(404).json({ error: 'No address was found for these coordinates' });
    const address = result.address || {};
    const city = address.city || address.town || address.village || address.municipality || address.county || address.state_district;
    res.json({ city: city || result.name || result.display_name?.split(',')[0] || 'Current location', displayName: result.display_name || '' });
  } catch {
    res.status(502).json({ error: 'The location service is unavailable. Please try again.' });
  }
});

// ---------- orders ----------
app.post('/api/orders', requireAuth, (req, res) => {
  const { items, address, paymentMethod, couponCode } = req.body || {};
  if (!Array.isArray(items) || !items.length || items.length > 50 || typeof address !== 'string' || !address.trim() || address.length > 500) {
    return res.status(400).json({ error: 'Items and delivery address are required' });
  }
  const orderItems = [];
  for (const item of items) {
    const food = item && db.foods.find((entry) => entry.id === item.id && entry.available !== false);
    if (!food || !Number.isInteger(item.qty) || item.qty < 1 || item.qty > 99) {
      return res.status(400).json({ error: 'Order contains an unavailable menu item or invalid quantity. Please review your cart.' });
    }
    const addonIds = item.addons == null ? [] : item.addons;
    const known = food.addons || [];
    if (!Array.isArray(addonIds) || addonIds.length > 10 || addonIds.some((id) => !known.some((a) => a.id === id)) || new Set(addonIds).size !== addonIds.length) {
      return res.status(400).json({ error: `Some extras for “${food.name}” are no longer available. Please remove it from your cart and add it again.` });
    }
    const spice = item.spice ? String(item.spice) : '';
    if (spice && (!food.spiceOptions || !SPICE_LEVELS.includes(spice))) return res.status(400).json({ error: `Choose a valid spice level for “${food.name}”` });
    if (item.note != null && (typeof item.note !== 'string' || item.note.length > NOTE_MAX)) return res.status(400).json({ error: `Cooking notes can be at most ${NOTE_MAX} characters` });
    const note = (item.note || '').trim();
    orderItems.push({
      id: food.id, name: food.name, qty: item.qty, price: unitPrice(food, addonIds),
      ...(addonIds.length ? { addons: known.filter((a) => addonIds.includes(a.id)).map(({ name, price }) => ({ name, price })) } : {}),
      ...(spice ? { spice } : {}),
      ...(note ? { note } : {}),
    });
  }
  const subtotal = orderItems.reduce((sum, item) => sum + item.price * item.qty, 0);
  const code = typeof couponCode === 'string' ? couponCode.trim() : '';
  const bill = computeBill(subtotal, code);
  if (code && bill.couponError) return res.status(400).json({ error: bill.couponError, fields: { coupon: bill.couponError } });
  const order = {
    id: `FH${Date.now().toString().slice(-7)}${randomBytes(1).toString('hex').toUpperCase()}`,
    items: orderItems,
    customer: req.user.name,
    userId: req.user.id,
    address: address.trim(),
    paymentMethod: cleanText(paymentMethod, 40) || 'Pay on delivery',
    subtotal: bill.subtotal,
    discount: bill.discount,
    delivery: bill.delivery,
    tax: bill.tax,
    ...(bill.coupon ? { coupon: bill.coupon } : {}),
    total: bill.total,
    status: 'Order received',
    createdAt: new Date().toISOString(),
  };
  db.orders.unshift(order);
  save();
  res.status(201).json(order);
});
app.get('/api/orders', requireAuth, (req, res) => res.json(db.orders.filter((order) => order.userId === req.user.id)));

// ---------- admin (requires an admin account) ----------
app.get('/api/admin/summary', requireAdmin, (_req, res) => res.json({
  orders: db.orders.length,
  revenue: db.orders.filter((o) => o.status !== 'Cancelled').reduce((sum, order) => sum + Number(order.total || 0), 0),
  restaurants: db.restaurants.length,
  foods: db.foods.length,
  customers: db.users.filter((u) => u.role !== 'admin').length,
}));
app.get('/api/admin/orders', requireAdmin, (_req, res) => res.json(db.orders));
app.patch('/api/admin/orders/:id/status', requireAdmin, (req, res) => {
  const order = db.orders.find((entry) => entry.id === req.params.id);
  if (!order) return res.status(404).json({ error: 'Order not found' });
  if (!orderStatuses.includes(req.body.status)) return res.status(400).json({ error: 'Unknown order status' });
  order.status = req.body.status;
  save();
  res.json(order);
});

app.get('/api/admin/foods', requireAdmin, (_req, res) => res.json(db.foods));
app.post('/api/admin/foods', requireAdmin, (req, res) => {
  const { food, errors } = validateFood(req.body || {});
  if (errors.length) return res.status(400).json({ error: errors.join('. ') });
  food.id = `f${randomBytes(5).toString('hex')}`;
  food.createdAt = new Date().toISOString();
  db.foods.push(food);
  save();
  res.status(201).json(food);
});
app.patch('/api/admin/foods/:id', requireAdmin, (req, res) => {
  const index = db.foods.findIndex((entry) => entry.id === req.params.id);
  if (index === -1) return res.status(404).json({ error: 'Dish not found' });
  const { food, errors } = validateFood(req.body || {}, db.foods[index]);
  if (errors.length) return res.status(400).json({ error: errors.join('. ') });
  food.updatedAt = new Date().toISOString();
  db.foods[index] = food;
  save();
  res.json(food);
});
app.delete('/api/admin/foods/:id', requireAdmin, (req, res) => {
  const index = db.foods.findIndex((entry) => entry.id === req.params.id);
  if (index === -1) return res.status(404).json({ error: 'Dish not found' });
  db.foods.splice(index, 1);
  save();
  res.json({ ok: true });
});

app.get('/api/integrations/status', (_req, res) => res.json({
  razorpay: { configured: false, mode: 'not configured' },
  swiggy: { connected: false, mode: 'partner API approval required' },
  zomato: { connected: false, mode: 'partner API approval required' },
  note: 'Integration placeholders only; no live partner connection.',
}));

app.use((error, _req, res, _next) => {
  if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON body' });
  if (error.type === 'entity.too.large') return res.status(413).json({ error: 'Request is too large' });
  console.error(error);
  res.status(500).json({ error: 'Something went wrong on the server' });
});

// Vercel runs the exported app as a function; locally we start a normal server.
export default app;
if (!process.env.VERCEL) {
  const port = process.env.PORT || 4000;
  app.listen(port, () => console.log(`FoodHub API running on http://localhost:${port} (data: ${dataDir})`));
}
