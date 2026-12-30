// Runs the real API on a spare port with an empty data folder. Run: npm test (in server/).
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = mkdtempSync(path.join(tmpdir(), 'foodhub-'));
const port = 4567;
const env = { ...process.env, PORT: String(port), DATA_DIR: dir, SUPERADMIN_MOBILE: '9000000001', SUPERADMIN_PIN: '482913', HOTEL_MOBILE: '9000000002', HOTEL_PIN: '592814' };
// With TEST_DATABASE_URL these tests run on that (empty) database instead of files.
const database = process.env.TEST_DATABASE_URL;
for (const name of ['DATABASE_URL', 'POSTGRES_URL', 'MYSQL_URL', 'MARIADB_URL', 'MYSQL_DATABASE', 'MARIADB_DATABASE']) env[name] = ''; // never the database in server/.env
if (database) env[database.startsWith('mysql') ? 'MYSQL_URL' : 'DATABASE_URL'] = database;
let server;
async function start() {
  server = spawn(process.execPath, ['src/index.js'], { cwd: root, env, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 100; i += 1) { try { await fetch(`http://localhost:${port}/api/health`); return; } catch { await new Promise((r) => setTimeout(r, 100)); } }
  throw new Error('API did not start');
}
async function stop() { const gone = new Promise((r) => server.once('exit', r)); server.kill(); await gone; }
async function api(method, url, token, body, headers = {}) {
  const res = await fetch(`http://localhost:${port}/api${url}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers }, ...(body ? { body: JSON.stringify(body) } : {}) });
  return { status: res.status, body: await res.json() };
}
let n = 0;
const rid = () => `request-${++n}-${Date.now()}`;
const login = (mobile, password, portal, email) => api('POST', '/auth/login', null, { mobile, password, portal, email });
const change = (token, currentPassword, newPassword) => api('POST', '/auth/change-password', token, { currentPassword, newPassword });
const t = {};
before(async () => {
  // Start from a version 2 data file with an edited price, a deleted dish and an old email login.
  const { foods, restaurants } = await import('../../shared/catalogue.js');
  const old = structuredClone(foods.filter((f) => f.addedIn === 2 && f.id !== 'upma'));
  old.find((f) => f.id === 'idly').price = 55;
  writeFileSync(path.join(dir, 'db.json'), JSON.stringify({ restaurants, foods: old, catalogueVersion: 2, users: [{ id: 'old', name: 'Old', email: 'a@b.co', role: 'admin' }], sessions: {}, orders: [] }));
  await start();
});
after(stop);

test('menu upgrade keeps edited prices and deletions; new dishes start hidden', async () => {
  const { body } = await api('GET', '/foods');
  assert.equal(body.length, 51);
  assert.equal(body.find((f) => f.id === 'idly').price, 55);
  assert.equal(body.some((f) => f.id === 'upma'), false);
  assert.equal(new Set(body.map((f) => f.code)).size, body.length);
});

test('first sign-in must set a new password, and portals are separate', async () => {
  assert.equal((await login('9000000001', '482913', 'customer')).status, 403);
  const a = await login('+91 90000 00001', '482913', 'superadmin');
  assert.equal(a.body.user.mustChangePassword, true);
  assert.equal((await api('GET', '/admin/overview', a.body.token)).body.code, 'change-password');
  assert.equal((await change(a.body.token, '482913', '123456')).status, 400);
  assert.equal((await change(a.body.token, '482913', 'adminpass7')).status, 200);
  t.admin = a.body.token;
  assert.equal((await api('GET', '/admin/overview', t.admin)).status, 200);
  const h = await login('9000000002', '592814', 'hotel');
  await change(h.body.token, '592814', 'counter42x');
  t.hotel = h.body.token;
});

test('sign-up rules: unique mobile and email, 8 characters with a letter and a number', async () => {
  const up = (mobile, password, email) => api('POST', '/auth/signup', null, { name: 'Ravi Kumar', mobile, password, email });
  assert.equal((await up('12345', 'tiffin2026')).status, 400);
  for (const bad of ['', 'abc12', 'abcdefgh', '12345678', `${'ab1'.repeat(22)}`, 'has space1', 'password1', 'ravi2026', 'x501234x']) assert.ok((await up('9876501234', bad)).body.fields?.password, `accepted "${bad}"`);
  assert.ok((await up('9876501234', 'tiffin2026', 'not-an-email')).body.fields.email);
  const ok = await up('9876501234', 'tiffin2026', 'Ravi@Example.com');
  assert.equal(ok.status, 201);
  assert.equal(ok.body.user.role, 'customer');
  t.customer = ok.body.token;
  assert.equal((await up('+919876501234', 'tiffin2026')).status, 409);
  assert.equal((await up('9000000002', 'tiffin2026')).status, 409, 'unique across roles');
  assert.ok((await up('9876501236', 'tiffin2026', 'ravi@example.com')).body.fields.email);
  assert.equal((await login('', 'tiffin2026', 'customer', 'ravi@example.com')).status, 200, 'email alone works');
  assert.equal((await login('9876501234', 'tiffin2026', 'customer', 'someone@else.com')).status, 401, 'number and email must belong together');
  t.other = (await up('9876501235', 'tiffin2026')).body.token;
});

test('five wrong passwords lock the number, even in parallel', async () => {
  const tries = await Promise.all(Array.from({ length: 12 }, () => login('9876501235', 'wrongpass1', 'customer')));
  assert.equal(tries.filter((r) => r.status === 401).length, 5);
  assert.ok(tries.some((r) => /4 tries left/.test(r.body.error)));
  assert.equal((await login('9876501235', 'tiffin2026', 'customer')).status, 429);
});

test('roles cannot reach each other', async () => {
  for (const [token, url] of [[t.customer, '/hotel/info'], [t.customer, '/admin/users'], [t.hotel, '/admin/users'], [t.hotel, '/orders'], [null, '/hotel/info']]) {
    const { status } = await api('GET', url, token);
    assert.ok([401, 403].includes(status), `${url} gave ${status}`);
  }
});

const sell = (body) => api('POST', '/hotel/bills', t.hotel, { requestId: rid(), type: 'Dine-in', ...body });
test('counter billing: drawer, totals, change, split, retry, stock', async () => {
  const items = [{ id: 'idly', qty: 2 }, { id: 'masala-dosa', qty: 1, note: 'less spicy' }];
  assert.equal((await sell({ items, payments: [{ mode: 'Cash', amount: 160 }] })).body.code, 'open-drawer');
  assert.equal((await api('POST', '/hotel/cash/open', t.hotel, { openingCash: 1000 })).status, 201);
  assert.equal((await sell({ items, payments: [{ mode: 'Cash', amount: 100 }] })).status, 400);
  const requestId = rid();
  const bill = { requestId, items, payments: [{ mode: 'Cash', amount: 160 }], cashReceived: 200 };
  const first = await sell(bill);
  assert.equal(first.status, 201);
  assert.equal(first.body.total, 160); assert.equal(first.body.tax, 0, 'no GST without a GSTIN'); assert.equal(first.body.change, 40);
  assert.equal((await sell(bill)).body.id, first.body.id, 'retry does not bill twice');
  await api('POST', '/hotel/stock', t.hotel, { changes: [{ id: 'wada', stock: 3 }] });
  assert.equal((await sell({ items: [{ id: 'wada', qty: 2 }, { id: 'wada', qty: 2, note: 'x' }], payments: [{ mode: 'UPI', amount: 200 }] })).status, 409);
  const second = await sell({ items: [{ id: 'wada', qty: 3 }], payments: [{ mode: 'UPI', amount: 100 }, { mode: 'Cash', amount: 50 }] });
  assert.equal(second.status, 201);
  assert.equal(Number(second.body.billNo.split('/')[2]), Number(first.body.billNo.split('/')[2]) + 1);
  assert.ok(second.body.billNo.length <= 16);
  assert.equal((await api('GET', '/foods')).body.find((f) => f.id === 'wada').soldOut, true);
  t.second = second.body;
});

test('cancelling a bill returns stock and takes cash out', async () => {
  assert.equal((await api('POST', `/hotel/bills/${t.second.id}/cancel`, t.hotel, { reason: '' })).status, 400);
  assert.equal((await api('POST', `/hotel/bills/${t.second.id}/cancel`, t.hotel, { reason: 'wrong table' })).status, 200);
  assert.equal((await api('POST', `/hotel/bills/${t.second.id}/cancel`, t.hotel, { reason: 'again' })).status, 409);
  const cash = (await api('GET', '/hotel/cash', t.hotel)).body.open;
  assert.equal(cash.expected, 1160);
  assert.ok((await api('GET', '/hotel/foods', t.hotel)).body.length >= 108);
  assert.equal((await api('GET', '/hotel/foods', t.hotel)).body.find((f) => f.id === 'wada').stock, 3);
});

test('GST with a GSTIN, exclusive and inclusive', async () => {
  assert.equal((await api('PATCH', '/hotel/settings', t.hotel, { gstin: 'bad' })).status, 400);
  await api('PATCH', '/hotel/settings', t.hotel, { gstin: '36ABCDE1234F1Z5' });
  const ex = await sell({ items: [{ id: 'idly', qty: 1 }], payments: [{ mode: 'UPI', amount: 58 }] });
  assert.deepEqual([ex.body.taxable, ex.body.tax, ex.body.roundOff, ex.body.total], [55, 2.75, 0.25, 58]);
  await api('PATCH', '/hotel/settings', t.hotel, { pricesIncludeGst: true });
  const inc = await sell({ items: [{ id: 'idly', qty: 1 }], payments: [{ mode: 'UPI', amount: 55 }] });
  assert.equal(Math.round((inc.body.taxable + inc.body.cgst + inc.body.sgst) * 100), 5500);
  await api('PATCH', '/hotel/settings', t.hotel, { gstin: '', pricesIncludeGst: false, openTime: '00:00', closeTime: '23:59' });
});

const place = (body, token = t.customer) => api('POST', '/orders', token, { requestId: rid(), hotelId: 'mahalaxmi', type: 'Delivery', address: '12 Aghapura Road, Hyderabad', ...body });
test('online order: coupon, requests, tracking, delivery, rating', async () => {
  const items = [{ id: 'full-meals', qty: 2 }];
  assert.equal((await place({ items, expectedTotal: 285 }, null)).status, 401);
  assert.equal((await api('POST', '/payments', null, { purpose: 'order', amount: 285, hotelId: 'mahalaxmi' })).status, 401);
  assert.equal((await place({ items, type: 'Pickup', couponCode: 'FREEDEL', expectedTotal: 260 })).body.fields.coupon, 'FREEDEL is only for delivery orders');
  assert.equal((await place({ items, expectedTotal: 1 })).body.code, 'total-changed');
  assert.equal((await place({ items, couponCode: 'NOPE', expectedTotal: 285 })).status, 400);
  const customized = [{ ...items[0], qty: 1, note: 'No onion' }, { ...items[0], qty: 1 }];
  const o = await place({ items: customized, couponCode: 'welcome50', requests: ['Less salt', 'Extra dal'], note: 'Ring the bell', expectedTotal: 235 });
  assert.deepEqual(o.body.items.map((item) => item.note), ['No onion', undefined]);
  assert.equal(o.body.note, 'Ring the bell');
  assert.equal(o.status, 201); assert.equal(o.body.discount, 50); assert.deepEqual(o.body.requests, ['Less salt', 'Extra dal']);
  assert.match((await place({ items, couponCode: 'WELCOME50', expectedTotal: 235 })).body.error, /already used/);
  assert.equal((await api('GET', `/orders/${o.body.id}`, t.other)).status, 404, 'other customers cannot see it');
  const move = (status, extra) => api('POST', `/hotel/orders/${o.body.id}/status`, t.hotel, { status, ...extra });
  assert.equal((await move('Delivered')).status, 409, 'steps cannot be skipped');
  assert.equal((await move('Accepted', { etaMinutes: 30 })).status, 200);
  assert.equal((await api('POST', `/orders/${o.body.id}/cancel`, t.customer, {})).status, 409);
  await move('Preparing'); await move('Out for delivery');
  assert.equal((await move('Delivered')).status, 400, 'needs payment');
  const end = await move('Delivered', { payments: [{ mode: 'Cash', amount: 235 }] });
  assert.equal(end.body.status, 'Delivered'); assert.equal(end.body.timeline.length, 5);
  assert.equal((await api('POST', `/orders/${o.body.id}/rate`, t.customer, { stars: 5 })).body.rating.stars, 5);
  assert.equal((await api('GET', '/hotel/cash', t.hotel)).body.open.expected, 1395);
});

test('customer can cancel before the hotel accepts; coupon comes back', async () => {
  const items = [{ id: 'full-meals', qty: 2 }];
  const o = await place({ items, type: 'Pickup', expectedTotal: 260 });
  assert.equal((await api('POST', `/orders/${o.body.id}/cancel`, t.customer, {})).body.status, 'Cancelled');
  await api('PATCH', '/hotel/settings', t.hotel, { acceptingOnline: false });
  assert.equal((await place({ items, type: 'Pickup', expectedTotal: 260 })).status, 409);
  await api('PATCH', '/hotel/settings', t.hotel, { acceptingOnline: true });
});

test('sales by item and hour', async () => {
  const { body } = await api('GET', '/hotel/report', t.hotel);
  assert.equal(body.totals.bills, 4); assert.equal(body.totals.sales, 160 + 58 + 55 + 235); assert.equal(body.totals.cancelled, 2);
  const idly = body.items.find((i) => i.id === 'idly');
  assert.equal(idly.qty, 4); assert.equal(idly.hours.reduce((a, b) => a + b), 4);
  assert.equal(body.payments.reduce((s, p) => s + p.amount, 0), body.totals.sales);
});

test('the sales export lists every bill and adds up to the report', async () => {
  const { body } = await api('GET', '/hotel/export', t.hotel); const report = (await api('GET', '/hotel/report', t.hotel)).body.totals;
  const sales = body.filter((o) => o.sale);
  assert.deepEqual([sales.length, sales.reduce((s, o) => s + o.total, 0), body.length - sales.length], [report.bills, report.sales, report.cancelled]);
  for (const o of sales) assert.equal(Object.values(o.paid).reduce((s, n) => s + n, 0) + o.due, o.total);
  assert.equal((await api('GET', '/hotel/export', t.customer)).status, 403);
  assert.equal((await api('GET', '/admin/export', t.admin)).body.length, body.length);
});

test('a cash entry can be corrected while the drawer is open, and the old one is kept', async () => {
  const cash = async () => (await api('GET', '/hotel/cash', t.hotel)).body.open;
  const start = (await cash()).expected;
  await api('POST', '/hotel/cash/move', t.hotel, { type: 'out', category: 'Milk', amount: 50, note: 'two litres' });
  const id = (await cash()).movements.at(-1).id;
  const change = (body, moveId = id, token = t.hotel) => api('PATCH', `/hotel/cash/move/${moveId}`, token, body);
  assert.equal((await change({ type: 'out', category: 'Milk', amount: 0 })).status, 400);
  assert.equal((await change({ type: 'out', category: 'Milk', amount: 999999 })).status, 400, 'more than the drawer had');
  assert.equal((await change({ type: 'out', category: 'Refund', amount: 50 })).status, 400);
  assert.equal((await change({ type: 'out', category: 'Gas', amount: 80 }, id, t.customer)).status, 403);
  const { body } = await change({ type: 'out', category: 'Gas', amount: 80, note: '' });
  assert.equal(body.expected, start - 80);
  assert.deepEqual([body.movements.at(-1).category, body.movements.at(-1).edits.map((e) => [e.category, e.amount, e.note])], ['Gas', [['Milk', 50, 'two litres']]]);
  await change({ type: 'out', category: 'Gas', amount: 80, note: '' });
  assert.equal((await cash()).movements.at(-1).edits.length, 1, 'saving without a change records nothing');
  assert.ok((await api('GET', '/admin/audit', t.admin)).body.some((a) => a.action === 'Cash entry changed' && a.detail.includes('Milk out ₹50')));
  const refund = (await cash()).movements.find((m) => m.category === 'Refund');
  assert.equal((await change({ type: 'out', category: 'Other', amount: 1 }, refund.id)).status, 409, 'made by the app');
  assert.equal((await change({ type: 'in', category: 'Other', amount: 80 })).body.expected, start + 80);
  await api('POST', '/hotel/cash/move', t.hotel, { type: 'out', category: 'Other', amount: 80 });
  t.oldMove = id;
});

test('closing the drawer needs a note when it does not match', async () => {
  await api('POST', '/hotel/cash/move', t.hotel, { type: 'out', category: 'Milk', amount: 95 });
  assert.equal((await api('POST', '/hotel/cash/close', t.hotel, { notes: { 500: 2, 100: 2 } })).status, 400);
  const { body } = await api('POST', '/hotel/cash/close', t.hotel, { notes: { 500: 2, 100: 2 }, note: 'gave change' });
  assert.deepEqual([body.expected, body.counted, body.variance], [1300, 1200, -100]);
  assert.equal((await api('PATCH', `/hotel/cash/move/${t.oldMove}`, t.hotel, { type: 'out', category: 'Milk', amount: 5 })).status, 409, 'a closed day cannot be changed');
});

test('super admin: hotels, logins, reset, block, coupons, any hotel', async () => {
  const h = await api('POST', '/admin/hotels', t.admin, { name: 'High Court Branch', billPrefix: 'HC', copyMenuFrom: 'mahalaxmi' });
  assert.equal(h.status, 201);
  const foods = (await api('GET', '/hotel/foods', t.admin, null, { 'X-Hotel-Id': h.body.id })).body;
  assert.ok(foods.length >= 108);
  const made = await api('POST', '/admin/users', t.admin, { role: 'hotel', name: 'Counter Two', mobile: '9000000003', hotelId: h.body.id });
  assert.match(made.body.password, /^[a-z]{4}\d{4}[a-z]{2}$/);
  const s = await login('9000000003', made.body.password, 'hotel');
  assert.equal(s.body.user.hotelId, h.body.id);
  await change(s.body.token, made.body.password, 'secondhtl9');
  assert.equal((await api('GET', '/hotel/foods', s.body.token, null, { 'X-Hotel-Id': 'mahalaxmi' })).body[0].restaurantId, h.body.id, 'a hotel login cannot switch hotel');
  assert.equal((await api('PATCH', `/hotel/foods/idly`, s.body.token, { price: 1 })).status, 404);
  const customers = (await api('GET', '/admin/users?role=customer', t.admin)).body;
  const ravi = customers.find((c) => c.mobile === '9876501234');
  assert.deepEqual([ravi.orders, ravi.spent], [1, 235]);
  assert.equal(JSON.stringify(customers).includes('passwordHash'), false);
  await api('PATCH', `/admin/users/${ravi.id}`, t.admin, { blocked: true });
  assert.equal((await api('GET', '/orders', t.customer)).status, 401);
  assert.equal((await login('9876501234', 'tiffin2026', 'customer')).status, 403);
  await api('PATCH', `/admin/users/${ravi.id}`, t.admin, { blocked: false });
  assert.equal((await api('POST', '/admin/coupons', t.admin, { code: 'TIFFIN10', type: 'percent', value: 10, minOrder: 100, maxDiscount: 40, description: '10% off' })).status, 201);
  assert.equal((await api('POST', '/admin/coupons', t.admin, { code: 'tiffin10', type: 'flat', value: 10, description: 'dup' })).status, 400);
  const backup = JSON.stringify((await api('GET', '/admin/backup', t.admin)).body);
  assert.equal(/passwordHash|envPin|"sessions"/.test(backup), false);
  assert.ok((await api('GET', '/admin/audit', t.admin)).body.length > 10);
});

test('a hotel account made on the sign-in page waits for approval', async () => {
  const ask = (mobile, hotelName = 'Lakshmi Bhavan') => api('POST', '/auth/signup', null, { portal: 'hotel', hotelName, name: 'Gopal Rao', mobile, password: 'counter55x' });
  assert.ok((await ask('9000000010', '')).body.fields.hotelName);
  const a = await ask('9000000010');
  assert.deepEqual([a.status, a.body], [201, { pending: true }], 'no sign-in is given');
  assert.match((await login('9000000010', 'counter55x', 'hotel')).body.error, /waiting for approval/);
  assert.equal((await ask('9000000010')).status, 409);
  await ask('9000000011');
  const [second, first] = (await api('GET', '/admin/users?role=hotel', t.admin)).body.filter((u) => u.pending);
  const answer = (u, what, body, token = t.admin) => api('POST', `/admin/users/${u.id}/${what}`, token, body);
  assert.equal((await answer(first, 'approve', { newHotel: true }, t.hotel)).status, 403, 'hotels cannot approve');
  assert.equal((await answer(first, 'approve', {})).status, 400);
  const done = await answer(first, 'approve', { newHotel: true });
  assert.equal(done.body.hotelName, 'Lakshmi Bhavan');
  assert.equal((await answer(first, 'approve', { newHotel: true })).status, 409);
  const s = await login('9000000010', 'counter55x', 'hotel');
  assert.equal(s.body.user.hotelId, done.body.hotelId);
  assert.deepEqual((await api('GET', '/hotel/bills', s.body.token)).body.bills, [], 'sees only the new hotel');
  assert.equal((await api('GET', '/restaurants')).body.some((h) => h.id === done.body.hotelId), false, 'hidden from customers until it has a dish');
  assert.equal((await answer(second, 'reject', {})).status, 200);
  assert.equal((await login('9000000011', 'counter55x', 'hotel')).status, 401);
});

test('forgot password: code and new password, and strangers learn nothing', async () => {
  const ask = (mobile, portal) => api('POST', '/auth/forgot', null, { mobile, portal });
  const reset = (code, password, mobile = '9876501234') => api('POST', '/auth/reset', null, { mobile, portal: 'customer', code, password });
  const known = await ask('9876501234', 'customer');
  const unknown = await ask('9876509999', 'customer');
  assert.deepEqual([known.status, known.body], [unknown.status, unknown.body]);
  assert.equal((await api('GET', '/admin/overview', t.admin)).body.resetRequests.customer, 1);
  assert.ok((await reset('123456', 'newtiffin7')).body.fields.code, 'no code was given yet');
  const ravi = (await api('GET', '/admin/users?role=customer', t.admin)).body.find((c) => c.mobile === '9876501234');
  const { code } = (await api('POST', `/admin/users/${ravi.id}/reset-code`, t.admin)).body;
  assert.equal((await login('9876501234', 'tiffin2026', 'customer')).status, 200, 'the old password works until the code is used');
  const again = (await api('POST', `/admin/users/${ravi.id}/reset-code`, t.admin)).body.code;
  assert.ok((await reset(code, 'newtiffin7')).body.fields.code || code === again, 'only the newest code works');
  assert.ok((await reset(again, 'short1')).body.fields.password);
  assert.ok((await reset(again, 'tiffin2026')).body.fields.password, 'same as the old password');
  assert.equal((await reset(again, 'newtiffin7')).status, 200);
  assert.ok((await reset(again, 'newtiffin8')).body.fields.code, 'a code works once');
  assert.equal((await login('9876501234', 'tiffin2026', 'customer')).status, 401);
  assert.equal((await login('9876501234', 'newtiffin7', 'customer')).status, 200);
  assert.equal(JSON.stringify((await api('GET', '/admin/backup', t.admin)).body).includes('"reset":'), false);
});

test('restart keeps everything, survives a half-written line, and numbering continues', { skip: database && 'files only' }, async () => {
  const before = (await api('GET', '/hotel/bills', t.hotel)).body;
  await stop();
  appendFileSync(path.join(dir, 'orders.jsonl'), '{"id":"broken');
  const file = JSON.parse(readFileSync(path.join(dir, 'db.json')));
  for (const k of Object.keys(file.counters)) if (k.startsWith('bill:')) file.counters[k] = 1; // counter lost
  writeFileSync(path.join(dir, 'db.json'), JSON.stringify(file));
  await start();
  assert.equal((await api('GET', '/hotel/bills', t.hotel)).body.total, before.total);
  await api('POST', '/hotel/cash/open', t.hotel, { openingCash: 0 });
  assert.equal((await sell({ items: [{ id: 'tea', qty: 1 }], payments: [{ mode: 'Cash', amount: 15 }] })).status, 400, 'hidden items cannot be sold');
  await api('PATCH', '/hotel/foods/tea', t.hotel, { available: true });
  const next = await sell({ items: [{ id: 'tea', qty: 1 }], payments: [{ mode: 'Cash', amount: 15 }] });
  const numbers = before.bills.map((b) => Number(b.billNo?.split('/')[2] || 0));
  assert.equal(Number(next.body.billNo.split('/')[2]), Math.max(...numbers) + 1);
  assert.equal((await login('9000000001', '482913', 'superadmin')).status, 401, '.env PIN does not come back after a restart');
});

test('changing server/.env after the first start updates both logins', { skip: database && 'files only' }, async () => {
  assert.equal((await login('9000000002', 'counter42x', 'hotel')).status, 200, 'own password survives a restart');
  await stop();
  Object.assign(env, { SUPERADMIN_MOBILE: '9811111101', SUPERADMIN_PIN: '123456', HOTEL_MOBILE: '9811111102', HOTEL_PIN: '123456' });
  await start();
  const h = await login('9811111102', '123456', 'hotel');
  assert.equal(h.status, 200); assert.equal(h.body.user.mustChangePassword, true);
  assert.equal((await login('9811111101', '123456', 'superadmin')).status, 200);
  assert.equal((await login('9000000002', 'counter42x', 'hotel')).status, 401, 'old number stops working');
  assert.equal((await change(h.body.token, '123456', 'counter42x')).status, 200);
  await stop(); await start();
  assert.equal((await login('9811111102', 'counter42x', 'hotel')).status, 200, 'and is not reset again');
});
