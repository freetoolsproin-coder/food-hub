// Wallet, refunds, cashback, ratings and password reset by email, against the real API with a
// stand-in payment service and mail server. Run: npm test (in server/).
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHmac } from 'node:crypto';
import http from 'node:http';
import net from 'node:net';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_WALLET, topUpOffer } from '../../shared/wallet.js';
import { checkoutFor, payChoices } from '../../shared/payment.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = 4581; const SECRET = 'test-secret'; const HOOK = 'hook-secret';
const payments = new Map(); let refundsDown = false; let sentMail = '';
const gateway = http.createServer((req, res) => {
  let raw = ''; req.on('data', (c) => { raw += c; }).on('end', () => {
    const body = raw ? JSON.parse(raw) : {}; const say = (code, x) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(x)); };
    if (req.url === '/orders') return say(200, { id: `order_${body.receipt}`, amount: body.amount });
    const [, resource, id, action] = req.url.split('/');
    if (resource === 'orders' && action === 'payments') return say(200, { items: [...payments.values()].filter((p) => p.order_id === id) });
    const p = payments.get(id);
    if (!p) return say(404, { error: { description: 'no such payment' } });
    if (action === 'capture') { p.status = 'captured'; return say(200, p); }
    if (action === 'refund') { if (refundsDown || p.amount_refunded) return say(400, { error: { description: 'refused' } }); p.amount_refunded = body.amount; return say(200, { id: 'rfnd_1' }); }
    return say(200, p);
  });
});
const mail = net.createServer((s) => {
  s.write('220 test\r\n'); let data = false;
  s.on('error', () => {}).on('data', (b) => { const t = b.toString(); if (data) { sentMail += t; if (/\r\n\.\r\n$/.test(sentMail)) { data = false; s.write('250 ok\r\n'); } return; }
    if (/^EHLO/i.test(t)) s.write('250-test\r\n250 AUTH PLAIN\r\n'); else if (/^DATA/i.test(t)) { data = true; sentMail = ''; s.write('354 go\r\n'); } else if (/^AUTH/i.test(t)) s.write('235 ok\r\n'); else if (/^QUIT/i.test(t)) { s.write('221 bye\r\n'); s.end(); } else s.write('250 ok\r\n'); });
});
let server;
const env = { ...process.env, PORT: String(port), DATA_DIR: mkdtempSync(path.join(tmpdir(), 'foodhub-w-')), SUPERADMIN_MOBILE: '9000000001', SUPERADMIN_PASSWORD: 'adminstart7', HOTEL_MOBILE: '9000000002', HOTEL_PASSWORD: 'hotelstart7',
  RAZORPAY_KEY_ID: 'rzp_test_x', RAZORPAY_KEY_SECRET: SECRET, RAZORPAY_WEBHOOK_SECRET: HOOK, RAZORPAY_URL: 'http://127.0.0.1:4582', SMTP_HOST: '127.0.0.1', SMTP_PORT: '4583', SMTP_USER: 'a@b.co', SMTP_PASS: 'x' };
for (const name of ['DATABASE_URL', 'POSTGRES_URL', 'MYSQL_URL', 'MARIADB_URL', 'MYSQL_DATABASE', 'MARIADB_DATABASE']) env[name] = ''; // never the database in server/.env
const database = process.env.TEST_WALLET_DATABASE_URL;
if (database) env[database.startsWith('mysql') ? 'MYSQL_URL' : 'DATABASE_URL'] = database;
async function api(method, url, token, body, headers = {}) {
  const res = await fetch(`http://localhost:${port}/api${url}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers }, ...(body ? { body: typeof body === 'string' ? body : JSON.stringify(body) } : {}) });
  return { status: res.status, body: await res.json() };
}
let n = 0; const rid = () => `request-${++n}-${Date.now()}`; const t = {};
before(async () => {
  await new Promise((r) => { gateway.listen(4582, r); }); await new Promise((r) => { mail.listen(4583, r); });
  server = spawn(process.execPath, ['src/index.js'], { cwd: root, env, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 100; i += 1) { try { await fetch(`http://localhost:${port}/api/health`); break; } catch { await new Promise((r) => { setTimeout(r, 100); }); } }
  for (const [role, portal, mobile, start] of [['admin', 'superadmin', '9000000001', 'adminstart7'], ['hotel', 'hotel', '9000000002', 'hotelstart7']]) {
    t[role] = (await api('POST', '/auth/login', null, { mobile, password: start, portal })).body.token;
    await api('POST', '/auth/change-password', t[role], { currentPassword: start, newPassword: `${start}x9` });
  }
  await api('PATCH', '/hotel/settings', t.hotel, { openTime: '00:00', closeTime: '23:59', upiId: 'shop@upi' });
  await api('POST', '/hotel/cash/open', t.hotel, { openingCash: 0 });
  const sign = async (mobile, email) => (await api('POST', '/auth/signup', null, { name: 'Ravi Kumar', mobile, password: 'tiffin2026', email })).body.token;
  t.ravi = await sign('9876501234', 'ravi@example.com'); t.sita = await sign('9876501235');
});
after(() => { server.kill(); gateway.close(); mail.close(); });
const wallet = async (token = t.ravi) => (await api('GET', '/wallet', token)).body;
const place = (body, token = t.ravi) => api('POST', '/orders', token, { requestId: rid(), hotelId: 'mahalaxmi', type: 'Pickup', items: [{ id: 'full-meals', qty: 2 }], expectedTotal: 260, ...body });
const move = (id, status, extra) => api('POST', `/hotel/orders/${id}/status`, t.hotel, { status, ...extra });
const finish = async (id, extra) => { await move(id, 'Accepted'); await move(id, 'Preparing'); await move(id, 'Ready for pickup'); return move(id, 'Picked up', extra); };

test('the hotel has its new name and the wallet offers add up', async () => {
  assert.equal((await api('GET', '/restaurants')).body[0].name, 'Shree Maha Lakshmi Tiffin Center');
  const o = (amount, who) => topUpOffer(amount, DEFAULT_WALLET, who).get;
  assert.deepEqual([o(499), o(500), o(1000), o(2000)], [499, 525, 1075, 2200]);
  assert.equal(o(500, { first: true }), 600, 'first top-up: pay 500, get 600');
  assert.equal(o(2000, { first: true }), 2200, 'the better of the two offers');
  assert.equal(o(1000, { orders: 4 }), 1095); assert.equal(o(1000, { orders: 10 }), 1125);
  assert.equal(o(2000, { orders: 10, bonusThisMonth: 400 }), 2100, 'monthly limit');
});

test('UPI top-up waits for the hotel; each reference counts once', async () => {
  const ask = (body, token = t.ravi) => api('POST', '/wallet/topups', token, { method: 'UPI', amount: 500, utr: '612345678901', ...body });
  assert.equal((await ask({ amount: 5 })).status, 400); assert.equal((await ask({ amount: 100.5 })).status, 400); assert.ok((await ask({ utr: '12' })).body.fields.utr);
  assert.equal((await ask({})).status, 201);
  assert.equal((await ask({}, t.sita)).status, 409, 'the same payment cannot be claimed twice');
  assert.equal((await wallet()).total, 0, 'nothing is credited before the hotel confirms');
  const [p] = (await api('GET', '/hotel/wallet', t.hotel)).body.pending;
  const answers = await Promise.all([1, 2, 3].map(() => api('POST', `/hotel/wallet/topups/${p.id}`, t.hotel, { received: true })));
  assert.deepEqual(answers.map((a) => a.status).sort(), [200, 409, 409]);
  const w = await wallet();
  assert.deepEqual([w.cash, w.bonus, w.total], [500, 100, 600]);
  assert.ok(w.entries.find((e) => e.type === 'bonus').expiresAt); assert.equal(w.entries.find((e) => e.type === 'topup').expiresAt, null);
  assert.equal((await api('POST', `/hotel/wallet/topups/${p.id}`, t.ravi, { received: true })).status, 403);
});

test('cash top-up at the counter goes into the drawer', async () => {
  const body = { mobile: '9876501235', amount: 500, method: 'Cash', requestId: rid() };
  assert.equal((await api('POST', '/hotel/wallet/topup', t.hotel, body)).body.balance, 600);
  assert.equal((await api('POST', '/hotel/wallet/topup', t.hotel, body)).body.balance, 600, 'a retry does not add twice');
  assert.equal((await api('GET', '/hotel/cash', t.hotel)).body.open.expected, 500);
  assert.equal((await api('POST', '/hotel/wallet/topup', t.hotel, { ...body, requestId: rid(), mobile: '9000000002' })).status, 404);
});

test('order paid from the wallet: bonus first, cancel gives back the same split', async () => {
  assert.equal((await place({ useWallet: true, expectedWallet: 100 })).body.code, 'total-changed');
  const o = await place({ useWallet: true, expectedWallet: 260 });
  assert.equal(o.status, 201); assert.equal(o.body.due, 0);
  let w = await wallet(); assert.deepEqual([w.cash, w.bonus], [340, 0]);
  const c = await api('POST', `/orders/${o.body.id}/cancel`, t.ravi, {});
  assert.equal(c.body.refund.wallet, 260);
  w = await wallet(); assert.deepEqual([w.cash, w.bonus], [500, 100]);
  assert.equal((await api('POST', `/orders/${o.body.id}/cancel`, t.ravi, {})).status, 409);
  assert.equal((await wallet()).total, 600);
});

test('two orders at once cannot spend the same money', async () => {
  const all = await Promise.all([1, 2, 3].map(() => place({ useWallet: true, expectedWallet: 260 })));
  assert.equal(all.filter((r) => r.status === 201).length, 2);
  assert.equal((await wallet()).total, 80);
  for (const r of all.filter((x) => x.status === 201)) await move(r.body.id, 'Cancelled', { reason: 'too busy' });
  assert.equal((await wallet()).total, 600);
});

test('cashback after delivery, and part wallet part cash', async () => {
  const items = [{ id: 'full-meals', qty: 6 }];
  const o = await place({ items, expectedTotal: 780, useWallet: true, expectedWallet: 600 });
  assert.equal(o.body.due, 180);
  await move(o.body.id, 'Accepted'); await move(o.body.id, 'Preparing'); await move(o.body.id, 'Ready for pickup');
  assert.equal((await move(o.body.id, 'Picked up', { payments: [{ mode: 'Cash', amount: 780 }] })).status, 400, 'only the rest is collected');
  const done = await move(o.body.id, 'Picked up', { payments: [{ mode: 'Cash', amount: 180 }] });
  assert.equal(done.body.cashback, 30);
  const w = await wallet(); assert.deepEqual([w.cash, w.bonus], [0, 30]);
  assert.equal((await api('GET', '/hotel/cash', t.hotel)).body.open.expected, 680);
  const pay = Object.fromEntries((await api('GET', '/hotel/report', t.hotel)).body.payments.map((p) => [p.name, p.amount]));
  assert.deepEqual([pay.Wallet, pay.Cash], [600, 180]);
  t.done = o.body.id;
});

test('rating the hotel and each dish shows for the hotel, the admin and on the menu', async () => {
  const rate = (body) => api('POST', `/orders/${t.done}/rate`, t.ravi, body);
  assert.equal((await rate({ stars: 6 })).status, 400);
  assert.equal((await rate({ stars: 4, comment: 'Good', items: [{ id: 'full-meals', stars: 5 }, { id: 'idly', stars: 1 }] })).status, 200);
  const menu = (await api('GET', '/menu')).body;
  assert.deepEqual([menu.hotels[0].rating, menu.hotels[0].ratingCount], [4, 1]);
  assert.deepEqual([menu.foods.find((f) => f.id === 'full-meals').rating, menu.foods.find((f) => f.id === 'idly').rating], [5, null], 'only dishes in the order count');
  await rate({ stars: 2, items: [{ id: 'full-meals', stars: 3 }] });
  const h = (await api('GET', '/hotel/ratings', t.hotel)).body; assert.deepEqual([h.average, h.count, h.dishes[0].average], [2, 1, 3], 'a changed rating replaces the old one');
  assert.equal((await api('GET', '/admin/ratings', t.admin)).body.count, 1);
});

const payOnline = async (body) => {
  const p = (await api('POST', '/payments', t.ravi, body)).body; const id = `pay_${p.id}`;
  payments.set(id, { id, order_id: p.gatewayOrderId, amount: p.amount * 100, currency: 'INR', status: 'authorized', amount_refunded: 0 });
  return { ...p, gatewayPaymentId: id, signature: createHmac('sha256', SECRET).update(`${p.gatewayOrderId}|${id}`).digest('hex') };
};
test('UPI QR uses the configured hotel and rejects invalid amounts', async () => {
  const result = await api('POST', '/restaurants/mahalaxmi/upi-qr', null, { amount: '25.50' });
  assert.equal(result.status, 200);
  assert.equal(result.body.upiId, 'shop@upi');
  assert.equal(result.body.amount, 25.5);
  assert.match(result.body.image, /^data:image\/png;base64,iVBORw0KGgo/);
  const other = await api('POST', '/restaurants/mahalaxmi/upi-qr', null, { amount: '25.51' });
  assert.notEqual(result.body.image, other.body.image);
  for (const amount of ['0', '1e1', '1.001', '100001', ['25', '30']]) {
    assert.equal((await api('POST', '/restaurants/mahalaxmi/upi-qr', null, { amount })).status, 400);
  }
  assert.equal((await api('POST', '/restaurants/unknown/upi-qr', null, { amount: '25' })).status, 404);
});

test('online top-up is checked, and counted once even with the webhook', async () => {
  const p = await payOnline({ purpose: 'topup', amount: 1000 });
  assert.equal((await api('POST', `/payments/${p.id}/confirm`, t.ravi, { gatewayPaymentId: p.gatewayPaymentId, signature: 'x'.repeat(64) })).status, 400);
  assert.equal((await api('POST', `/payments/${p.id}/confirm`, t.sita, p)).status, 404);
  const hook = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: p.gatewayPaymentId, order_id: p.gatewayOrderId, amount: 100000, currency: 'INR', status: 'captured' } } } });
  assert.equal((await api('POST', '/payments/webhook', null, hook, { 'X-Razorpay-Signature': 'bad' })).status, 400);
  const good = { 'X-Razorpay-Signature': createHmac('sha256', HOOK).update(hook).digest('hex') };
  const all = await Promise.all([api('POST', `/payments/${p.id}/confirm`, t.ravi, p), api('POST', '/payments/webhook', null, hook, good), api('POST', `/payments/${p.id}/confirm`, t.ravi, p)]);
  assert.ok(all.every((r) => r.status === 200));
  const w = await wallet(); assert.deepEqual([w.cash, w.bonus], [1000, 105]);
});

test('online order: refund to the wallet, to the source, or moved to the source later', async () => {
  const paid = async () => { const p = await payOnline({ purpose: 'order', amount: 260 }); assert.equal((await place({ payBy: 'Online', paymentId: p.id })).status, 402); await api('POST', `/payments/${p.id}/confirm`, t.ravi, p); const o = await place({ payBy: 'Online', paymentId: p.id }); assert.equal(o.status, 201); assert.equal((await place({ payBy: 'Online', paymentId: p.id })).status, 402, 'a payment is used once'); return { ...o.body, pay: p.gatewayPaymentId }; };
  const a = await paid();
  assert.equal((await api('POST', `/orders/${a.id}/cancel`, t.ravi, { refundTo: 'source' })).body.refund.status, 'done');
  assert.equal(payments.get(a.pay).amount_refunded, 26000); assert.equal((await wallet()).cash, 1000);
  const b = await paid(); await move(b.id, 'Cancelled', { reason: 'sold out' });
  assert.equal((await wallet()).cash, 1260);
  assert.equal((await api('POST', `/orders/${b.id}/refund-to-source`, t.ravi, {})).body.refund.to, 'source');
  assert.equal((await wallet()).cash, 1000);
  assert.equal((await api('POST', `/orders/${b.id}/refund-to-source`, t.ravi, {})).status, 409);
  const c = await paid(); refundsDown = true;
  assert.equal((await api('POST', `/orders/${c.id}/cancel`, t.ravi, { refundTo: 'source' })).body.refund.status, 'pending');
  assert.equal((await api('GET', '/hotel/wallet', t.hotel)).body.refunds.length, 1);
  refundsDown = false;
  assert.equal((await api('POST', `/hotel/orders/${c.id}/refund`, t.hotel, {})).body.refund.status, 'done');
  const d = await payOnline({ purpose: 'order', amount: 260 });
  const check = (token = t.ravi) => api('POST', `/payments/${d.id}/check`, token, {});
  assert.equal((await check(t.sita)).status, 404);
  assert.equal((await check()).body.status, 'created', 'an authorization is still unpaid');
  const captured = payments.get(d.gatewayPaymentId);
  Object.assign(captured, { status: 'captured', amount: 25900 });
  assert.equal((await check()).body.status, 'created', 'a mismatched amount is not settled');
  Object.assign(captured, { amount: 26000, currency: 'USD' });
  assert.equal((await check()).body.status, 'created', 'a mismatched currency is not settled');
  Object.assign(captured, { currency: 'INR', amount_refunded: 26000 });
  assert.equal((await check()).body.status, 'created', 'a refunded payment is not settled');
  Object.assign(captured, { amount_refunded: 0 });
  assert.equal((await check()).body.status, 'paid', 'a captured payment can be recovered without the callback');
  assert.equal((await api('POST', `/payments/${d.id}/keep`, t.ravi, {})).status, 200); assert.equal((await api('POST', `/payments/${d.id}/keep`, t.ravi, {})).status, 409);
  assert.equal((await wallet()).cash, 1260);
});

test('counter bill refunded to the wallet keeps the cash in the drawer', async () => {
  const before = (await api('GET', '/hotel/cash', t.hotel)).body.open.expected;
  const sell = (mobile) => api('POST', '/hotel/bills', t.hotel, { requestId: rid(), type: 'Takeaway', mobile, items: [{ id: 'idly', qty: 1 }], payments: [{ mode: 'Cash', amount: 50 }] });
  const a = (await sell('9876501235')).body; const b = (await sell('9999999999')).body;
  const cancel = (x) => api('POST', `/hotel/bills/${x.id}/cancel`, t.hotel, { reason: 'wrong item', refundTo: 'wallet' });
  assert.equal((await cancel(a)).status, 200); assert.equal((await cancel(b)).status, 400);
  assert.equal((await wallet(t.sita)).total, 650);
  assert.equal((await api('GET', '/hotel/cash', t.hotel)).body.open.expected, before + 100);
});

test('admin changes offers and gives credit; hotels cannot', async () => {
  const put = (body, token = t.admin) => api('PUT', '/admin/wallet/rules', token, body);
  assert.equal((await put({ tiers: [{ amount: 500, bonus: 400 }] })).status, 400); assert.equal((await put({ cashbackPercent: 10 }, t.hotel)).status, 403);
  assert.equal((await put({ cashbackPercent: 10 })).body.cashbackPercent, 10);
  const { id } = (await api('GET', '/admin/users?role=customer', t.admin)).body.find((u) => u.mobile === '9876501235');
  const adjust = (body) => api('POST', `/admin/users/${id}/wallet`, t.admin, body);
  assert.equal((await adjust({ amount: 50, note: '' })).status, 400);
  assert.equal((await adjust({ amount: 50, note: 'Sorry for the delay', days: 30 })).body.total, 700);
  assert.equal((await adjust({ amount: -5000, note: 'mistake' })).status, 409); assert.equal((await adjust({ amount: -50, note: 'mistake' })).body.total, 650);
  const view = (await api('GET', '/admin/wallet', t.admin)).body;
  const users = [await wallet(), await wallet(t.sita)];
  assert.equal(view.held.cash + view.held.bonus, users.reduce((s, u) => s + u.total, 0));
  for (const u of users) assert.equal(Math.round(u.entries.reduce((s, e) => s + e.amount, 0) * 100), Math.round(u.total * 100), 'the history always adds up to the balance');
  assert.equal(users[0].entries[0].balance, users[0].total);
});

test('a second hotel cannot use the wallet until the admin allows it', async () => {
  const h = (await api('POST', '/admin/hotels', t.admin, { name: 'Another Owner', billPrefix: 'AO', copyMenuFrom: 'mahalaxmi', openTime: '00:00', closeTime: '23:59' })).body;
  assert.equal(h.acceptsWallet, false);
  const food = (await api('GET', `/foods?restaurantId=${h.id}`)).body.find((f) => f.name === 'Full Meals');
  assert.equal((await place({ hotelId: h.id, items: [{ id: food.id, qty: 2 }], useWallet: true, expectedWallet: 260 })).status, 400);
});

test('a forgotten password is reset with an emailed code, and other devices are signed out', async () => {
  const known = await api('POST', '/auth/forgot', null, { email: 'ravi@example.com', portal: 'customer' });
  const first = sentMail; const code = first.match(/code is (\d{6})/)?.[1];
  assert.ok(code, `the email holds the code: ${first}`);
  const unknown = await api('POST', '/auth/forgot', null, { email: 'nobody@example.com', portal: 'customer' });
  assert.deepEqual([known.status, known.body], [unknown.status, unknown.body]); assert.equal(sentMail, first, 'no mail to strangers');
  const reset = (c, password) => api('POST', '/auth/reset', null, { email: 'ravi@example.com', portal: 'customer', code: c, password });
  assert.equal((await reset(code === '111111' ? '222222' : '111111', 'my new tiffin 9')).status, 400);
  assert.equal((await reset(code, 'a-much-longer-pass-phrase-2026')).status, 200);
  assert.match(sentMail, /Your password was changed/); assert.equal((await api('GET', '/wallet', t.ravi)).status, 401);
  assert.equal((await api('POST', '/auth/login', null, { mobile: '9876501234', password: 'a-much-longer-pass-phrase-2026', portal: 'customer' })).status, 200);
});

test('checkout offers cash, UPI and card, and opens Razorpay on the chosen one', () => {
  const at = (x) => payChoices({ type: 'Delivery', amount: '₹260', onlinePayment: false, upiId: '', ...x });
  assert.deepEqual(at().map((c) => c.id), ['Cash', 'UPI', 'Card']);
  assert.deepEqual(at().map((c) => Boolean(c.off)), [false, false, true], 'no card at the door without online payment');
  assert.ok(at({ type: 'Pickup' }).every((c) => !c.off && !c.now));
  assert.deepEqual(at({ onlinePayment: true }).map((c) => Boolean(c.now)), [false, true, true]);
  const upi = checkoutFor.UPI.display;
  assert.deepEqual(upi.blocks.foodhub_upi.instruments, [{ method: 'upi', flows: ['intent', 'qr'] }], 'no typing of UPI IDs');
  assert.deepEqual(upi.hide, [{ method: 'upi', flows: ['collect'] }]);
  assert.deepEqual([checkoutFor.Card.display.sequence, checkoutFor.Card.display.preferences.show_default_blocks], [['block.foodhub_card'], false]);
});

test('cash, card at the counter, and how an online payment was made', async () => {
  t.meena = (await api('POST', '/auth/signup', null, { name: 'Meena', mobile: '9876501299', password: 'tiffin2026' })).body.token;
  const address = '12 Aghapura Road, Hyderabad';
  assert.equal((await place({ type: 'Delivery', address, payBy: 'Card', expectedTotal: 285 }, t.meena)).status, 400, 'card needs online payment for delivery');
  const cod = await place({ type: 'Delivery', address, payBy: 'Cash', expectedTotal: 285 }, t.meena);
  assert.deepEqual([cod.status, cod.body.payBy, cod.body.due], [201, 'Cash', 285]);
  assert.equal((await api('POST', `/orders/${cod.body.id}/upi-paid`, t.meena, { utr: '712345678900' })).status, 409, 'a cash order takes no UPI reference');
  const card = await place({ payBy: 'Card' }, t.meena);
  assert.equal(card.body.payBy, 'Card');
  assert.equal((await finish(card.body.id, { payments: [{ mode: 'Card', amount: 260 }] })).status, 200);
  const p = await api('POST', '/payments', t.meena, { purpose: 'order', amount: 260 });
  const id = `pay_${p.body.id}`;
  payments.set(id, { id, order_id: p.body.gatewayOrderId, amount: 26000, currency: 'INR', status: 'captured', method: 'card', amount_refunded: 0 });
  assert.equal((await api('POST', `/payments/${p.body.id}/confirm`, t.meena, { gatewayPaymentId: id, signature: createHmac('sha256', SECRET).update(`${p.body.gatewayOrderId}|${id}`).digest('hex') })).status, 200);
  const online = (await place({ payBy: 'Online', paymentId: p.body.id }, t.meena)).body;
  assert.deepEqual([online.paid, online.due], [[{ mode: 'Online', amount: 260, via: 'card' }], 0]);
});

test('UPI straight to the hotel: after it accepts, with a reference the staff check', async () => {
  const send = (id, utr, token = t.meena) => api('POST', `/orders/${id}/upi-paid`, token, { utr });
  const o = (await place({ payBy: 'UPI' }, t.meena)).body;
  assert.equal(o.hotelUpiId, 'shop@upi');
  assert.equal((await send(o.id, '712345678901')).status, 409, 'not before the hotel accepts');
  await move(o.id, 'Accepted');
  assert.equal((await send(o.id, '12')).status, 400);
  assert.equal((await send(o.id, '612345678901')).status, 409, 'already used for a wallet top-up');
  assert.equal((await send(o.id, '712345678901', t.sita)).status, 404);
  const noted = await send(o.id, '712345678901');
  assert.deepEqual([noted.status, noted.body.upiRef, noted.body.due], [200, '712345678901', 260], 'a reference alone does not make it paid');
  const other = (await place({ payBy: 'UPI' }, t.meena)).body; await move(other.id, 'Accepted');
  assert.equal((await send(other.id, '712345678901')).status, 409, 'one reference, one order');
  assert.equal((await api('POST', '/wallet/topups', t.meena, { amount: 500, method: 'UPI', utr: '712345678901', requestId: rid() })).status, 409, 'nor a top-up');
  assert.equal((await api('GET', '/hotel/orders', t.hotel)).body.active.find((x) => x.id === o.id).upiRef, '712345678901');
  await move(o.id, 'Preparing'); await move(o.id, 'Ready for pickup');
  assert.equal((await move(o.id, 'Picked up', { payments: [{ mode: 'UPI', amount: 260 }] })).status, 200);
  assert.equal((await api('GET', `/orders/${o.id}`, t.meena)).body.due, 0);
  assert.equal((await send(o.id, '712345678902')).status, 409);
});
