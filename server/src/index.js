import express from 'express';
import cors from 'cors';
import QRCode from 'qrcode';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Load server/.env before anything reads process.env.
try {
  process.loadEnvFile?.(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.env'));
} catch (error) {
  if (error.code !== 'ENOENT') console.warn(`Could not read server/.env: ${error.message}`);
}

const { db, findRecord, ledger, orders, save, saveOrder, saveRecord, findOrder, dataDir, storage, withStore } = await import('./store.js');
const { KDF_NOW, audit, cleanText, createSession, endSessionsFor, fail, findHotel, findUserByEmail, findUserByMobile, forPasswordChange, hashPassword, limiter, newId, passwordMatches, publicUser, randomCode, randomPassword, requireAuth, route, ApiError } = await import('./lib.js');
const { cancelOrder, findCouponFor, giveTokenNumber, moveStock, readItems, requireCoupon } = await import('./orders.js');
const { addTopup, balanceOf, checkTopup, credit, expireOld, moveRefundToSource, payFromWallet, rules, topupsOf, walletView } = await import('./wallet.js');
const { capturedPayment, findCapturedOrderPayment, gatewayKey, gatewayReady, isCaptured, signatureOk, startPayment, webhookOk } = await import('./gateway.js');
const { mailReady, sendMail } = await import('./mail.js');
const { sendWhatsappCode, whatsappReady } = await import('./whatsapp.js');
const { upiLink, validateUpi, validateUtr } = await import('../../shared/wallet.js');
const { canPayHotelUpi } = await import('../../shared/payment.js');
const { hotel: hotelRoutes } = await import('./hotel.js');
const { admin: adminRoutes } = await import('./admin.js');
const { isEasyPin, isOldPin, normalizeEmail, normalizeMobile, validateCode, validateEmail, validateLogin, validateMobile, validateName, validateNewPassword, validateSignup } = await import('../../shared/validation.js');
const { computeBill, hotelStatus, istClock, istDate, round2 } = await import('../../shared/pricing.js');

const app = express();
app.disable('x-powered-by');
// On Vercel requests arrive through its proxy; trust it so req.ip is the visitor's address.
app.set('trust proxy', process.env.VERCEL ? true : 'loopback');
app.use(cors());
app.use((_req, res, next) => {
  // Answers hold personal data: never cached, framed or guessed at by a browser.
  res.set({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'Strict-Transport-Security': 'max-age=31536000' });
  next();
});
// The payment service signs the exact bytes it sends, so they are kept for checking.
app.use(express.json({ limit: '200kb', verify: (req, _res, raw) => { if (req.originalUrl.startsWith('/api/payments/webhook')) req.rawBody = raw; } }));

// ---------- first logins, from server/.env ----------
// Creates the super admin and the first hotel login. Changing a MOBILE or PASSWORD in server/.env
// and restarting updates that login, so it also resets a forgotten password. While .env stays
// the same, a password chosen in the app is never touched.
const setupProblem = {}; // why a login could not be made, shown on its sign-in page
async function ensureLogin(role, prefix) {
  const label = role === 'superadmin' ? 'Super admin' : 'Hotel';
  const mobile = normalizeMobile(process.env[`${prefix}_MOBILE`]);
  const password = (process.env[`${prefix}_PASSWORD`] || process.env[`${prefix}_PIN`])?.trim(); // PIN is the older name
  if (!mobile || !password) {
    setupProblem[role] = `${prefix}_MOBILE and ${prefix}_PASSWORD are not set`;
    return;
  }
  // This password only works until the first sign-in. A 6-digit one from before is still accepted,
  // but on the internet not an easy one like 123456.
  const online = storage !== 'file' || process.env.NODE_ENV === 'production';
  const problem = validateMobile(mobile) || (isOldPin(password) ? (online && isEasyPin(password) ? 'Use 8 to 12 letters and numbers' : '') : validateNewPassword(password, { mobile }));
  if (problem) { setupProblem[role] = `${prefix}_MOBILE or ${prefix}_PASSWORD was not accepted: ${problem}`; console.warn(`${label} login NOT updated. Check ${prefix}_MOBILE and ${prefix}_PASSWORD: ${problem}.`); return; }
  // An email lets this person reset the password without help. One added in the app is left alone.
  const email = normalizeEmail(process.env[`${prefix}_EMAIL`]);
  const addEmail = (u) => { if (email && !u.email && !validateEmail(email) && !findUserByEmail(email)) { u.email = email; save(); } };
  const owner = findUserByMobile(mobile);
  if (owner && owner.role !== role) { console.warn(`${label} login NOT updated. ${prefix}_MOBILE already belongs to a ${owner.role} login. Use another number.`); return; }
  const user = db.users.find((u) => u.role === role && u.envPin) || owner;
  if (!user) {
    if (role === 'hotel' && db.users.some((u) => u.role === 'hotel' && !u.pending)) return;
    const hashed = await hashPassword(password);
    db.users.push({ id: newId('u'), name: cleanText(process.env[`${prefix}_NAME`], 100) || (role === 'superadmin' ? 'Super Admin' : 'Hotel Counter'), mobile, role, ...(role === 'hotel' ? { hotelId: db.restaurants[0].id } : {}), createdAt: new Date().toISOString(), mustChangePin: true, envPin: hashed, envMobile: mobile, ...hashed });
    addEmail(db.users.at(-1));
    save();
    console.log(`${label} login created from server/.env`);
    return;
  }
  if (user.pending) { delete user.pending; user.hotelId = db.restaurants[0].id; } // the owner's own number
  addEmail(user);
  const newPassword = !(await passwordMatches(password, user.envPin));
  const newMobile = mobile !== (user.envMobile || user.mobile);
  if (!newPassword && !newMobile) return;
  if (owner && owner !== user) { console.warn(`${label} login NOT updated. ${prefix}_MOBILE already belongs to another login.`); return; }
  if (newMobile) user.mobile = mobile;
  if (newPassword) { const hashed = await hashPassword(password); Object.assign(user, hashed, { envPin: hashed, mustChangePin: true }); }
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
  const write = req.method !== 'GET' || ['/admin/backup', '/wallet'].includes(req.path); // opening the wallet writes off expired bonus
  const send = res.json.bind(res);
  if (storage === 'none' && write) return res.status(503).json({ error: 'The online database is not connected yet, so nothing can be saved. In Vercel, open this project, choose Storage, connect a Neon database, then redeploy.' });
  try {
    // The menu does not need the logins, so it can load without waiting for them.
    if (req.path !== '/menu' || storage !== 'database') await start();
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
  const { id, name, cuisine, image, rating, offer, address, phone, fee, minOrder, prepMinutes, openTime, closeTime, gstin, gstRate, pricesIncludeGst, acceptingOnline, active, fssai, ratingCount = 0, acceptsWallet = false, upiId = '' } = h;
  return { id, name, cuisine, image, rating, offer, address, phone, fee, minOrder, prepMinutes, openTime, closeTime, gstin, gstRate, pricesIncludeGst, acceptingOnline, active, fssai, ratingCount, acceptsWallet, upiId, time: `${prepMinutes}–${prepMinutes + 10} min` };
};
app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'FoodHub API' }));
// A new hotel shows to customers once it has a dish on sale.
const publicHotels = () => db.restaurants.filter((h) => h.active !== false && db.foods.some((f) => f.restaurantId === h.id && f.available !== false)).map(publicHotel);
const publicFoods = (hotelId) => {
  const active = new Set(db.restaurants.filter((h) => h.active !== false).map((h) => h.id));
  return db.foods.filter((f) => f.available !== false && active.has(f.restaurantId) && (!hotelId || f.restaurantId === hotelId))
    .map(({ stock, lowStock, addedIn: _a, ...f }) => ({ ...f, soldOut: stock === 0, ...(stock !== null && stock > 0 && stock <= lowStock ? { left: stock } : {}) }));
};
app.get('/api/menu', (_req, res) => res.json({ hotels: publicHotels(), foods: publicFoods() }));
// What this server can do, so the pages only offer what really works.
app.get('/api/options', (_req, res) => res.json({ mailCodes: mailReady(), codesBy: codesBy(), onlinePayment: gatewayReady(), wallet: { ...rules() } }));
app.get('/api/restaurants', (_req, res) => res.json(publicHotels()));
app.post('/api/restaurants/:id/upi-qr', route(async (req, res) => {
  const hotel = findHotel(req.params.id);
  if (!hotel || hotel.active === false || !hotel.upiId || validateUpi(hotel.upiId)) fail(404, 'UPI QR is unavailable for this hotel');
  const raw = req.body?.amount;
  if (typeof raw !== 'string' || !/^\d{1,6}(?:\.\d{1,2})?$/.test(raw) || Number(raw) <= 0 || Number(raw) > 100000) fail(400, 'Enter an amount from ₹0.01 to ₹1,00,000');
  const amount = Number(raw);
  if (!upiQrRequests.allow(req.ip)) fail(429, 'Too many QR requests. Wait a few minutes.');
  const url = upiLink(hotel.upiId, hotel.name, amount, 'FoodHub payment');
  const image = await QRCode.toDataURL(url, { width: 300, margin: 4, errorCorrectionLevel: 'M' });
  res.json({ image, amount, upiId: hotel.upiId });
}));
app.get('/api/foods', (req, res) => res.json(publicFoods(req.query.restaurantId)));

// ---------- sign up, sign in, forgot password ----------
const MIN15 = 15 * 60 * 1000;
const upiQrRequests = limiter('upi-qr', 90, MIN15);
const HOUR = 60 * 60 * 1000;
const byAccount = limiter('login', 5, MIN15);
const byDevice = limiter('login-ip', 40, MIN15);
const signups = limiter('signup', 20, HOUR);
const resetAsks = limiter('forgot', 5, HOUR);
const resetAsksByDevice = limiter('forgot-ip', 10, HOUR);
const resetTries = limiter('reset', 5, MIN15);
const portals = { customer: 'User', hotel: 'Hotel', superadmin: 'Super admin' };
const decoy = await hashPassword(randomPassword());
const badFields = (fields, status = 400) => { throw new ApiError(status, Object.values(fields)[0], { fields }); };
const wait = (minutes) => `Wait ${minutes} minute${minutes === 1 ? '' : 's'} and try again.`;

// Finds the login by mobile number, or by email when no number is given. When both are given they
// must belong together.
function whoIs({ mobile, email }) {
  const number = normalizeMobile(mobile);
  const mail = normalizeEmail(email);
  const user = number ? findUserByMobile(number) : findUserByEmail(mail);
  const mismatch = user && number && mail && user.email && user.email !== mail;
  // Tries are counted per login, so using the email does not give extra guesses.
  return { user: mismatch ? null : user, key: user?.mobile || number || mail, by: number && mail ? 'Mobile number, email' : number ? 'Mobile number' : 'Email' };
}

app.post('/api/auth/signup', route(async (req, res) => {
  const body = req.body || {};
  const fields = validateSignup(body);
  // Anyone may ask for a hotel login, but it opens bills and cash, so it waits for the super admin.
  const forHotel = body.portal === 'hotel';
  const hotelName = cleanText(body.hotelName, 80);
  if (forHotel && hotelName.length < 2) fields.hotelName = 'Enter the hotel name';
  if (Object.keys(fields).length) badFields(fields);
  if (!signups.allow(req.ip)) fail(429, `Too many new accounts from this device. ${wait(signups.minutes(req.ip))}`);
  const mobile = normalizeMobile(body.mobile);
  const email = normalizeEmail(body.email);
  const taken = () => {
    const found = {};
    if (findUserByMobile(mobile)) found.mobile = 'This mobile number already has an account. Sign in instead.';
    if (email && findUserByEmail(email)) found.email = 'This email already has an account. Sign in instead.';
    if (Object.keys(found).length) badFields(found, 409);
  };
  taken();
  const hashed = await hashPassword(body.password);
  taken(); // again, in case the number was taken while hashing
  const now = new Date().toISOString();
  if (forHotel) {
    db.users.push({ id: newId('u'), name: body.name.trim().replace(/\s+/g, ' '), mobile, email, role: 'hotel', hotelId: null, pending: { hotelName }, createdAt: now, ...hashed });
    audit(null, 'Hotel account requested', `${body.name.trim()} (${mobile}) for ${hotelName}`);
    save();
    res.status(201).json({ pending: true });
    return;
  }
  const user = { id: newId('u'), name: body.name.trim().replace(/\s+/g, ' '), mobile, email, role: 'customer', createdAt: now, lastLoginAt: now, ...hashed };
  db.users.push(user);
  res.status(201).json(createSession(user));
}));

app.post('/api/auth/login', route(async (req, res) => {
  const body = req.body || {};
  const portal = portals[body.portal] ? body.portal : 'customer';
  const fields = validateLogin(body);
  if (Object.keys(fields).length) badFields(fields);
  if (setupProblem[portal] && !db.users.some((u) => u.role === portal && !u.pending)) fail(409, `This login is not set up yet. ${setupProblem[portal]}. ${process.env.VERCEL ? 'Fix it in Vercel > Settings > Environment Variables, then redeploy.' : 'Fix it in server/.env, then restart.'}`);
  if (!byDevice.allow(req.ip)) fail(429, `Too many tries from this device. ${wait(byDevice.minutes(req.ip))}`);
  const { user, key, by } = whoIs(body);
  if (!byAccount.allow(key)) fail(429, `Too many wrong tries, so this login is locked. ${wait(byAccount.minutes(key))}`);
  const left = byAccount.left(key);
  const ok = await passwordMatches(body.password, user || decoy) && Boolean(user);
  if (!ok) {
    fail(401, `${by} or password is wrong. ${left ? `${left} ${left === 1 ? 'try' : 'tries'} left.` : `This login is now locked. ${wait(byAccount.minutes(key))}`}`);
  }
  byAccount.clear(key);
  if (user.blocked) fail(403, 'This login is blocked. Contact the super admin.');
  if (user.role !== portal) fail(403, `This is a ${portals[user.role].toLowerCase()} login. Use the ${portals[user.role].toLowerCase()} sign-in page.`, { portal: user.role });
  if (user.pending) fail(403, 'Your account is waiting for approval by the super admin. You can sign in after that.');
  if (user.role === 'hotel' && findHotel(user.hotelId)?.active === false) fail(403, 'This hotel has been switched off by the super admin');
  if (isOldPin(body.password)) user.mustChangePin = true; // move old 6-digit passwords to the new rule
  if (user.kdf !== KDF_NOW) Object.assign(user, await hashPassword(body.password)); // and old hashes to the stronger one
  user.lastLoginAt = new Date().toISOString();
  delete user.resetRequestedAt;
  delete user.reset;
  res.json(createSession(user));
}));

// Forgot password, step 1. The code goes by email when an email service is set up and the login has
// an email; otherwise the super admin sees the request and gives the code on the phone. The answer
// is the same whether or not the login exists.
// How codes reach people without anyone's help: WhatsApp first, then email.
const codesBy = () => (whatsappReady() ? 'whatsapp' : mailReady() ? 'email' : '');
const pause = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
const brand = () => db.restaurants[0]?.name || 'FoodHub';
app.post('/api/auth/forgot', route(async (req, res) => {
  const { mobile, email, portal } = req.body || {};
  const fields = validateLogin({ mobile, email, password: 'not-asked1' });
  if (Object.keys(fields).length) badFields(fields);
  const { user, key } = whoIs({ mobile, email });
  if (!resetAsksByDevice.allow(req.ip)) fail(429, `Too many requests from this device. ${wait(resetAsksByDevice.minutes(req.ip))}`);
  if (!resetAsks.allow(key)) fail(429, `You have asked several times. ${wait(resetAsks.minutes(key))}`);
  // Sending an email takes time; answering at the same speed either way gives nothing away.
  const even = codesBy() ? pause(1500) : null;
  if (user && !user.blocked && user.role === portal && (user.role !== 'superadmin' || whatsappReady() || (mailReady() && user.email))) {
    user.resetRequestedAt = new Date().toISOString();
    const byMail = mailReady() && user.email;
    if (whatsappReady() || byMail) {
      const code = randomCode();
      const hashed = await hashPassword(code);
      const mail = () => sendMail(user.email, `${code} is your password reset code`, `Hello ${user.name},\n\nYour ${brand()} password reset code is ${code}. It works for 15 minutes and only once.\n\nIf you did not ask for this, ignore this email. Your password has not changed. Never share this code with anyone.`);
      for (const send of [...(whatsappReady() ? [() => sendWhatsappCode(user.mobile, code)] : []), ...(byMail ? [mail] : [])]) {
        try {
          await send();
          user.reset = { ...hashed, expiresAt: Date.now() + MIN15, tries: 0 };
          delete user.resetRequestedAt;
          break;
        } catch (error) { console.error('Reset code not sent:', error.message); } // the super admin still sees the request
      }
    }
    save();
  }
  await even;
  res.json({ ok: true, mail: mailReady(), codesBy: codesBy() });
}));

// Tells the owner of the login that the password changed, in case it was not them.
async function tellPasswordChanged(user) {
  if (!mailReady() || !user.email) return;
  await sendMail(user.email, 'Your password was changed', `Hello ${user.name},\n\nThe password of your ${brand()} login was changed just now, and other devices were signed out.\n\nIf this was not you, use Forgot password on the sign-in page at once and tell the hotel.`).catch((error) => console.error('Notice email not sent:', error.message));
}

// Step 2: the code and the new password together.
app.post('/api/auth/reset', route(async (req, res) => {
  const { mobile, email, portal, code, password } = req.body || {};
  const fields = validateLogin({ mobile, email, password: 'not-asked1' });
  const { user, key } = whoIs({ mobile, email });
  const codeError = validateCode(code);
  const passwordError = validateNewPassword(password, { mobile: user?.mobile || mobile, email });
  if (codeError) fields.code = codeError;
  if (passwordError) fields.password = passwordError;
  if (Object.keys(fields).length) badFields(fields);
  if (!byDevice.allow(req.ip)) fail(429, `Too many tries from this device. ${wait(byDevice.minutes(req.ip))}`);
  if (!resetTries.allow(key)) fail(429, `Too many wrong codes. ${wait(resetTries.minutes(key))}`);
  const reset = user?.role === portal && !user.blocked ? user.reset : null;
  const live = reset && reset.expiresAt > Date.now();
  const right = await passwordMatches(code, live ? reset : decoy) && Boolean(live);
  if (!right) {
    if (live) { reset.tries += 1; if (reset.tries >= 5) delete user.reset; save(); }
    badFields({ code: 'This code is wrong or has expired. Check it, or ask for a new one.' });
  }
  if (await passwordMatches(password, user)) badFields({ password: 'Choose a password different from your old one' });
  Object.assign(user, await hashPassword(password), { mustChangePin: false });
  delete user.reset;
  delete user.resetRequestedAt;
  resetTries.clear(key);
  byAccount.clear(key);
  endSessionsFor(user.id);
  audit(user, 'Password reset with a code', user.mobile, user.hotelId);
  save();
  await tellPasswordChanged(user);
  res.json({ ok: true });
}));

const anyone = [forPasswordChange, requireAuth()];
app.get('/api/auth/me', anyone, (req, res) => res.json({ user: publicUser(req.user) }));
app.post('/api/auth/logout', anyone, (req, res) => { delete db.sessions[req.sessionKey]; save(); res.json({ ok: true }); });
// Signs out every other phone and computer, keeping this one.
app.post('/api/auth/logout-others', anyone, (req, res) => { endSessionsFor(req.user.id, req.sessionKey); save(); res.json({ ok: true }); });
app.post('/api/auth/change-password', anyone, route(async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  const { user } = req;
  if (!byAccount.allow(user.mobile)) fail(429, `Too many wrong tries. ${wait(byAccount.minutes(user.mobile))}`);
  if (!(await passwordMatches(String(currentPassword ?? ''), user))) badFields({ currentPassword: `Current password is wrong. ${byAccount.left(user.mobile)} tries left.` });
  byAccount.clear(user.mobile);
  const problem = validateNewPassword(newPassword, user) || (newPassword === currentPassword ? 'Choose a password different from the current one' : '');
  if (problem) badFields({ newPassword: problem });
  Object.assign(user, await hashPassword(newPassword), { mustChangePin: false });
  endSessionsFor(user.id, req.sessionKey);
  audit(user, 'Password changed', user.mobile, user.hotelId);
  save();
  await tellPasswordChanged(user);
  res.json({ user: publicUser(user) });
}));

// ---------- customer ----------
const customer = requireAuth('customer');
app.patch('/api/me', customer, route((req, res) => {
  const { addresses, favourites, name, email } = req.body || {};
  if (name !== undefined) {
    const problem = validateName(name);
    if (problem) badFields({ name: problem });
    req.user.name = name.trim().replace(/\s+/g, ' ');
  }
  if (email !== undefined) {
    const problem = validateEmail(email);
    const owner = findUserByEmail(email);
    if (problem) badFields({ email: problem });
    if (owner && owner !== req.user) badFields({ email: 'This email already has a login' }, 409);
    req.user.email = normalizeEmail(email);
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

const paidBy = (o) => (o.payments || []).map(({ mode, amount, via }) => ({ mode, amount, ...(via ? { via } : {}) }));
const dueOf = (o) => round2(o.total - (o.payments || []).reduce((sum, p) => sum + p.amount, 0));
const orderView = ({ requestId: _r, payments, ...o }) => { const hotel = findHotel(o.hotelId); return { ...o, paid: paidBy({ payments }), due: dueOf({ total: o.total, payments }), hotelName: hotel?.name, hotelPhone: hotel?.phone, hotelUpiId: hotel?.upiId || '' }; };
const recentOrders = limiter('orders', 20, 10 * 60 * 1000);

app.post('/api/orders', customer, route((req, res) => {
  const body = req.body || {};
  if (typeof body.requestId !== 'string' || !/^[\w-]{8,64}$/.test(body.requestId)) fail(400, 'Missing request id');
  const done = orders.findLast((o) => o.requestId === body.requestId && o.userId === req.user.id);
  if (done) return res.json(orderView(done));
  const hotel = findHotel(body.hotelId) || fail(400, 'Choose a hotel');
  if (!['Delivery', 'Pickup'].includes(body.type)) fail(400, 'Choose delivery or pickup');
  // A card is paid online first, or on the machine at the counter; nobody carries one to the door.
  if (body.payBy === 'Card' && body.type === 'Delivery') fail(400, 'Card is not available for delivery. Choose another way to pay.');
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
  const coupon = body.couponCode ? requireCoupon(body.couponCode, req.user.id, subtotal, body.type === 'Delivery') : null;
  const bill = computeBill({ subtotal, hotel, coupon, isDelivery: body.type === 'Delivery' });
  // If a price changed while the cart was open, say so instead of charging a different total.
  if (Number(body.expectedTotal) !== bill.total) fail(409, `The total is now ₹${bill.total}. Check your cart and place the order again.`, { code: 'total-changed' });
  // Wallet first, then online; anything left is paid on delivery or at the counter.
  expireOld(req.user.id);
  const wallet = body.useWallet === true ? Math.min(balanceOf(req.user.id).total, bill.total) : 0;
  if (wallet && !hotel.acceptsWallet) fail(400, `${hotel.name} does not take wallet money`);
  if (body.useWallet === true && round2(body.expectedWallet) !== wallet) fail(409, `Your wallet now covers ₹${wallet}. Check your cart and place the order again.`, { code: 'total-changed' });
  const rest = round2(bill.total - wallet);
  let payment = null;
  if (body.payBy === 'Online' && rest > 0) {
    payment = findRecord(body.paymentId);
    if (payment?.rec !== 'payment' || payment.userId !== req.user.id || payment.hotelId !== hotel.id || payment.purpose !== 'order' || payment.status !== 'paid') fail(402, 'The online payment is not complete');
    if (payment.amount !== rest) fail(409, `You paid ₹${payment.amount}, but ₹${rest} is due now.`, { code: 'total-changed' });
  }
  const now = new Date();
  const order = {
    id: newId('o'), requestId: body.requestId, channel: 'online', hotelId: hotel.id, type: body.type, status: 'Placed',
    items, userId: req.user.id, customer: req.user.name, mobile: req.user.mobile,
    ...(body.type === 'Delivery' ? { address } : {}), ...(scheduledFor ? { scheduledFor } : {}),
    requests: Array.isArray(body.requests) ? [...new Set(body.requests.map((r) => cleanText(r, 40)).filter(Boolean))].slice(0, 12) : [],
    note: cleanText(body.note, 300), payBy: ['UPI', 'Card', 'Online'].includes(body.payBy) ? body.payBy : 'Cash',
    subtotal: bill.subtotal, discount: bill.discount, delivery: bill.delivery, ...(bill.coupon ? { coupon: bill.coupon } : {}),
    gstRate: bill.gstRate, taxable: bill.taxable, cgst: bill.cgst, sgst: bill.sgst, tax: bill.tax, roundOff: bill.roundOff, total: bill.total,
    payments: [], timeline: [{ status: 'Placed', at: now.toISOString(), by: 'Customer' }], createdAt: now.toISOString(), date: istDate(now),
  };
  giveTokenNumber(order);
  moveStock(items, -1);
  if (wallet) payFromWallet(order, wallet);
  if (payment) {
    order.payments.push({ mode: 'Online', amount: payment.amount, paymentId: payment.id, ...(payment.method ? { via: payment.method } : {}), at: now.toISOString() });
    payment.status = 'used'; payment.orderId = order.id; saveRecord(payment);
  }
  saveOrder(order);
  save();
  return res.status(201).json(orderView(order));
}));
const mine = (req) => { const o = findOrder(req.params.id); return o && o.userId === req.user.id ? o : fail(404, 'Order not found'); };
app.get('/api/orders', customer, (req, res) => res.json(orders.filter((o) => o.userId === req.user.id).slice(-50).reverse().map(orderView)));
app.get('/api/orders/:id', customer, route((req, res) => res.json(orderView(mine(req)))));
app.post('/api/orders/:id/cancel', customer, route(async (req, res) => {
  const order = mine(req);
  if (order.status !== 'Placed') fail(409, 'The hotel has already accepted this order. Call the hotel to cancel it.');
  await cancelOrder(order, req.user, cleanText(req.body?.reason, 100) || 'Cancelled by customer', req.body?.refundTo === 'source' ? 'source' : 'wallet');
  save();
  res.json(orderView(order));
}));
// Without online payment: the customer paid the hotel's own UPI ID and gives the reference number.
// It is only a note for the staff. The order counts as paid when they have seen the money arrive.
const upiNotes = limiter('upi-note', 10, HOUR);
app.post('/api/orders/:id/upi-paid', customer, route((req, res) => {
  const order = mine(req);
  if (!canPayHotelUpi({ ...order, due: dueOf(order) })) fail(409, order.status === 'Placed' ? 'Wait until the hotel accepts the order, then pay' : 'There is nothing to pay by UPI on this order');
  const utr = String(req.body?.utr ?? '').trim();
  const problem = validateUtr(utr);
  if (problem) badFields({ utr: problem });
  if (orders.some((o) => o.upiRef === utr && o.id !== order.id) || topupsOf((t) => t.utr === utr && t.status !== 'rejected').length) badFields({ utr: 'This UPI reference has already been used' }, 409);
  if (order.upiRef !== utr) {
    if (!upiNotes.allow(req.user.id)) fail(429, 'Too many tries. Call the hotel to confirm your payment.');
    order.upiRef = utr;
    saveOrder(order); save();
  }
  res.json(orderView(order));
}));
app.post('/api/orders/:id/refund-to-source', customer, route(async (req, res) => {
  const order = mine(req);
  await moveRefundToSource(order);
  saveOrder(order); save();
  res.json(orderView(order));
}));
app.post('/api/orders/:id/rate', customer, route((req, res) => {
  const order = mine(req);
  if (!['Delivered', 'Picked up'].includes(order.status)) fail(409, 'You can rate an order after you receive it');
  const star = (value) => { const n = Number(value); if (!Number.isInteger(n) || n < 1 || n > 5) fail(400, 'Choose 1 to 5 stars'); return n; };
  const stars = star(req.body?.stars);
  if (order.rating && Date.now() - Date.parse(order.rating.at) > 7 * 86400000) fail(409, 'A rating can be changed for 7 days');
  const asked = Array.isArray(req.body.items) ? req.body.items.slice(0, 100) : [];
  const names = new Map(order.items.map((i) => [i.id, i.name]));
  const items = [...new Map(asked.filter((i) => names.has(i?.id)).map((i) => [i.id, { id: i.id, name: names.get(i.id), stars: star(i.stars) }])).values()];
  order.rating = { stars, comment: cleanText(req.body.comment, 300), items, at: order.rating?.at || new Date().toISOString() };
  saveOrder(order);
  const score = (thing, list) => { thing.ratingCount = list.length; thing.rating = list.length ? Math.round((list.reduce((sum, n) => sum + n, 0) / list.length) * 10) / 10 : null; };
  const rated = orders.filter((o) => o.hotelId === order.hotelId && o.rating);
  score(findHotel(order.hotelId), rated.map((o) => o.rating.stars));
  for (const id of names.keys()) {
    const food = db.foods.find((f) => f.id === id);
    if (food) score(food, rated.flatMap((o) => (o.rating.items || []).filter((i) => i.id === id).map((i) => i.stars)));
  }
  save();
  res.json(orderView(order));
}));

// ---------- wallet and online payments ----------
app.get('/api/wallet', customer, route((req, res) => {
  expireOld(req.user.id);
  // Paid online for an order that was never placed (the page was closed): it becomes wallet money.
  for (const p of ledger.filter((r) => r.rec === 'payment' && r.userId === req.user.id && r.status === 'paid' && Date.parse(r.paidAt) < Date.now() - MIN15)) keepPayment(p);
  res.json({ ...walletView(req.user.id), onlinePayment: gatewayReady() });
}));

const payStarts = limiter('pay', 20, HOUR);
// Step 1 of an online payment. The amount is fixed here on the server, not in the browser.
app.post('/api/payments', customer, route(async (req, res) => {
  const { purpose } = req.body || {};
  if (!gatewayReady()) fail(409, 'Online payment is not switched on yet');
  if (!['topup', 'order'].includes(purpose)) fail(400, 'Choose what to pay for');
  const amount = purpose === 'topup' ? checkTopup(req.user.id, req.body.amount) : round2(req.body.amount);
  if (!(amount >= 1 && amount <= 100000)) fail(400, 'Check the amount');
  const hotel = req.body.hotelId ? findHotel(req.body.hotelId) : db.restaurants[0];
  if (!hotel || hotel.active === false) fail(400, 'Choose a hotel');
  if (!payStarts.allow(req.user.id)) fail(429, 'Too many payments started. Wait a few minutes.');
  const id = newId('p');
  let gateway;
  try { gateway = await startPayment(amount, id); } catch (error) { console.error('Payment not started:', error.message); fail(502, 'The payment service did not answer. Nothing was charged. Try again.'); }
  saveRecord({ id, rec: 'payment', userId: req.user.id, purpose, amount, hotelId: hotel.id, status: 'created', gatewayOrderId: gateway.id, createdAt: new Date().toISOString() });
  save();
  res.status(201).json({ id, amount, key: gatewayKey(), gatewayOrderId: gateway.id, name: brand() });
}));
// The money has reached us. Runs once per payment, whichever of the browser or the webhook is first.
function settle(payment, { id: gatewayPaymentId, method }) {
  if (payment.status !== 'created') return;
  payment.status = 'paid'; payment.gatewayPaymentId = gatewayPaymentId; if (typeof method === 'string') payment.method = method; payment.paidAt = new Date().toISOString();
  if (payment.purpose === 'topup') { payment.bonus = addTopup(payment.userId, payment.amount, { mode: 'Online', hotelId: payment.hotelId, paymentId: payment.id }).bonus; payment.status = 'used'; }
  saveRecord(payment);
}
const myPayment = (req) => { const p = findRecord(req.params.id); return p?.rec === 'payment' && p.userId === req.user.id ? p : fail(404, 'Payment not found'); };
const paymentView = (p) => ({ id: p.id, status: p.status, amount: p.amount, bonus: p.bonus || 0 });
const payChecks = limiter('pay-check', 30, MIN15);
app.post('/api/payments/:id/check', customer, route(async (req, res) => {
  const payment = myPayment(req);
  if (payment.status === 'created') {
    if (!gatewayReady()) fail(409, 'Online payments are unavailable');
    if (!payChecks.allow(req.user.id)) fail(429, 'Too many payment checks. Wait a few minutes.');
    let captured;
    try { captured = await findCapturedOrderPayment(payment.gatewayOrderId, payment.amount); }
    catch { fail(502, 'The payment service did not answer. Check your wallet or order before paying again.'); }
    if (captured) { settle(payment, captured); save(); }
  }
  res.json(paymentView(payment));
}));
app.post('/api/payments/:id/confirm', customer, route(async (req, res) => {
  const payment = myPayment(req);
  const { gatewayPaymentId, signature } = req.body || {};
  if (payment.status === 'created') {
    if (typeof gatewayPaymentId !== 'string' || !signatureOk(payment.gatewayOrderId, gatewayPaymentId, String(signature))) fail(400, 'This payment could not be checked. If money was taken, it will show in your wallet shortly.');
    let paid = false;
    try { paid = await capturedPayment(gatewayPaymentId, payment.gatewayOrderId, payment.amount); } catch (error) { console.error('Payment not checked:', error.message); fail(502, 'The payment service did not answer. If money was taken, it will show in your wallet shortly.'); }
    if (!paid) fail(402, 'The payment is not complete');
    settle(payment, paid);
    save();
  }
  res.json(paymentView(payment));
}));
function keepPayment(payment) {
  credit(payment.userId, { type: 'refund', amount: payment.amount, hotelId: payment.hotelId, paymentId: payment.id, note: 'Paid online, order not placed' });
  payment.status = 'used'; saveRecord(payment);
}
// Paid online, but the order could not be placed (sold out, hotel closed): keep the money safe.
app.post('/api/payments/:id/keep', customer, route((req, res) => {
  const payment = myPayment(req);
  if (payment.purpose !== 'order' || payment.status !== 'paid') fail(409, 'This payment has already been used');
  keepPayment(payment); save();
  res.json({ ok: true });
}));
// Razorpay calls this itself, so a payment counts even if the phone was closed half-way.
app.post('/api/payments/webhook', route((req, res) => {
  if (!webhookOk(req.rawBody, req.get('x-razorpay-signature'))) fail(400, 'Signature does not match');
  const paid = req.body?.event === 'payment.captured' && req.body.payload?.payment?.entity;
  const payment = paid && ledger.find((r) => r.rec === 'payment' && r.gatewayOrderId === paid.order_id);
  if (payment && isCaptured(paid, payment.gatewayOrderId, payment.amount)) { settle(payment, paid); save(); }
  res.json({ ok: true });
}));

// Without online payment: the customer pays by UPI or cash, and the hotel confirms it arrived.
const topupAsks = limiter('topup', 5, HOUR);
app.post('/api/wallet/topups', customer, route((req, res) => {
  const { method, utr, requestId } = req.body || {};
  const amount = checkTopup(req.user.id, req.body?.amount);
  if (!['UPI', 'Cash'].includes(method)) fail(400, 'Choose UPI or cash');
  const hotel = findHotel(req.body.hotelId) || db.restaurants[0];
  if (!hotel.acceptsWallet) fail(400, `${hotel.name} does not use the wallet`);
  const reference = String(utr ?? '').trim();
  if (method === 'UPI') {
    const problem = validateUtr(reference);
    if (problem) badFields({ utr: problem });
    if (orders.some((o) => o.upiRef === reference) || topupsOf((t) => t.utr === reference && t.status !== 'rejected').length) badFields({ utr: 'This UPI reference has already been used' }, 409);
  }
  if (requestId && topupsOf((t) => t.requestId === requestId && t.userId === req.user.id).length) return res.json({ ok: true });
  if (topupsOf((t) => t.userId === req.user.id && t.status === 'pending').length >= 3) fail(409, 'You have 3 requests waiting. The hotel will confirm them first.');
  if (!topupAsks.allow(req.user.id)) fail(429, 'Too many requests. Wait a while and try again.');
  saveRecord({ id: newId('t'), rec: 'topup', requestId: cleanText(requestId, 64), userId: req.user.id, hotelId: hotel.id, amount, method, ...(method === 'UPI' ? { utr: reference } : {}), status: 'pending', createdAt: new Date().toISOString() });
  save();
  return res.status(201).json({ ok: true });
}));
app.post('/api/wallet/topups/:id/withdraw', customer, route((req, res) => {
  const topup = findRecord(req.params.id);
  if (topup?.rec !== 'topup' || topup.userId !== req.user.id || topup.status !== 'pending') fail(404, 'Request not found');
  Object.assign(topup, { status: 'withdrawn' }); saveRecord(topup); save();
  res.json({ ok: true });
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
  const host = process.env.FOODHUB_LISTEN_HOST;
  const address = host ? [port, host] : [port];
  const server = app.listen(...address, () => {
    console.log(`FoodHub API running on http://${host || 'localhost'}:${port} (data: ${storage === 'database' ? 'database' : dataDir})`);
    start().catch((error) => console.error('Database problem:', error.message));
  });
  server.once('error', (error) => {
    if (error.code !== 'EADDRINUSE') throw error;
    console.error(`FoodHub API could not start because port ${port} is already in use.`);
    process.exitCode = 1;
  });
}
