// The MySQL tables: making the database, the import, and saving single rows.
// Run: TEST_MYSQL_URL=mysql://user:password@127.0.0.1:3306 node --test test/mysql.test.js
// It makes databases named foodhub_test_... and removes them afterwards.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const server = process.env.TEST_MYSQL_URL?.replace(/\/$/, '');
const skip = !server;
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const name = `foodhub_test_${process.pid}`;
const old = `${name}_old`;
const dir = mkdtempSync(path.join(tmpdir(), 'foodhub-mysql-'));
const port = 4581;
const envFor = (database) => ({ ...process.env, PORT: String(port), DATA_DIR: dir, MYSQL_URL: `${server}/${database}`, MYSQL_DATABASE: '', MARIADB_URL: '', MARIADB_DATABASE: '', DATABASE_URL: '', SUPERADMIN_MOBILE: '9811111101', SUPERADMIN_PASSWORD: 'adminfirst42', HOTEL_MOBILE: '9811111102', HOTEL_PASSWORD: 'hotelfirst42', RAZORPAY_KEY_ID: '', RAZORPAY_KEY_SECRET: '' });
let sql; let app;
async function start(database = name) {
  app = spawn(process.execPath, ['src/index.js'], { cwd: root, env: envFor(database), stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 100; i += 1) { try { if ((await fetch(`http://localhost:${port}/api/options`)).ok) return; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 100)); }
  throw new Error('API did not start');
}
const stop = async () => { if (!app || app.exitCode !== null || app.signalCode) return; const gone = new Promise((r) => app.once('exit', r)); app.kill(); await gone; };
const api = async (method, url, token, body) => { const res = await fetch(`http://localhost:${port}/api${url}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) }); return { status: res.status, body: await res.json() }; };
const rows = async (query, database = name) => { await sql.query(`USE ${database}`); return (await sql.query(query))[0]; };
const importer = (database, ...args) => { const r = spawnSync(process.execPath, ['src/import-mysql.js', ...args], { cwd: root, env: envFor(database), encoding: 'utf8' }); return { code: r.status, out: r.stdout + r.stderr }; };

const at = (d) => `2026-12-${String(d).padStart(2, '0')}T19:30:05.123Z`; // after midnight in India
const orders = [
  { id: 'b1', requestId: 'r1', channel: 'counter', hotelId: 'mahalaxmi', type: 'Takeaway', status: 'Billed', billNo: 'FH/2627/00001', token: 1, date: '2026-12-02', createdAt: at(1), customer: 'ఇడ్లీ ₹ 😀', mobile: '', note: 'x'.repeat(400), subtotal: 90.5, total: 90.5, items: [{ id: 'idly', code: 1, name: 'Idly', qty: 2, price: 45.25, addons: [{ id: 'a', name: 'Ghee', price: 10 }] }, { id: 'wada', code: 2, name: "O'Brien \\ \"wada\"", qty: 1, price: 0.1 + 0.2 }], payments: [{ mode: 'Cash', amount: 50, at: at(1) }, { mode: 'UPI', amount: 40.5, at: at(1) }] },
  { id: 'o2', channel: 'online', hotelId: 'mahalaxmi', type: 'Delivery', status: 'Placed', userId: 'u1', date: '2026-12-03', createdAt: at(2), eta: null, customer: 'Ravi', mobile: '9876501234', items: [], payments: [], timeline: [{ status: 'Placed', at: at(2) }], requests: ['Less spicy'], refund: { to: 'wallet', at: 'not a time' } },
];
const ledger = [
  { id: 'w1', rec: 'entry', userId: 'u1', createdAt: at(1), date: '2026-12-02', type: 'topup', kind: 'cash', amount: 500, left: 499.99, expiresAt: null, balance: 500 },
  { id: 't1', rec: 'topup', userId: 'u1', hotelId: 'mahalaxmi', amount: 500, method: 'UPI', utr: '612345678901', status: 'done', createdAt: at(1) },
  { id: 'p1', rec: 'payment', userId: 'u1', hotelId: 'mahalaxmi', purpose: 'topup', amount: 250, status: 'paid', gatewayOrderId: 'order_1', gatewayPaymentId: 'pay_1', createdAt: at(2), paidAt: at(2) },
];
let state;
const sorted = (v) => JSON.parse(JSON.stringify(v), (_k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));

before(async () => {
  if (skip) return;
  const { default: mysql } = await import('mysql2/promise');
  sql = await mysql.createConnection({ uri: `${server}/`, dateStrings: true });
  const { foods, restaurants } = await import('../../shared/catalogue.js');
  state = { restaurants, foods, catalogueVersion: 3, users: [{ id: 'u1', name: 'Ravi', mobile: '9876501234', role: 'customer', email: '', hotelId: null, createdAt: at(1), salt: 's', passwordHash: 'h', kdf: 2, addresses: [{ label: 'Home', text: '12 Aghapura Road' }], favourites: ['idly'] }], sessions: { k: { userId: 'u1', expiresAt: 1998650349926 } }, coupons: [{ code: 'WELCOME50', type: 'flat', value: 50, minOrder: 199, perCustomer: 1, description: 'x' }], shifts: [{ id: 's1', hotelId: 'mahalaxmi', openedAt: at(1), openedBy: 'Counter', openingCash: 100, movements: [{ id: 'm1', type: 'out', category: 'Milk', amount: 60, note: '', at: at(1), by: 'Counter', edits: [{ amount: 50 }] }] }], stockLog: [{ at: at(1), by: 'Counter', hotelId: 'mahalaxmi', foodId: 'idly', name: 'Idly', from: null, to: 5, reason: 'Count' }], audit: [{ at: at(1), by: 'System', role: 'system', action: 'A', detail: '', hotelId: null }, { at: at(1), by: 'System', role: 'system', action: 'A', detail: '', hotelId: null }], counters: { 'bill:mahalaxmi:2627': 1 }, attempts: {} };
  writeFileSync(path.join(dir, 'db.json'), JSON.stringify(state));
  writeFileSync(path.join(dir, 'orders.jsonl'), orders.map((o) => `${JSON.stringify(o)}\n`).join(''));
  writeFileSync(path.join(dir, 'ledger.jsonl'), ledger.map((o) => `${JSON.stringify(o)}\n`).join(''));
});
after(async () => { await stop(); if (sql) { for (const d of [name, old]) await sql.query(`DROP DATABASE IF EXISTS ${d}`); await sql.end(); } });

test('makes the database and imports every record into its own table', { skip }, async () => {
  const run = importer(name);
  assert.equal(run.code, 0, run.out);
  assert.match(run.out, /created the database/);
  assert.match(run.out, /imported from server\/data files and checked: 112 dishes, 1 logins, 2 orders, 3 wallet/);
  const [bill] = await rows("SELECT * FROM fh_orders WHERE id = 'b1'");
  assert.equal(bill.customer, 'ఇడ్లీ ₹ 😀'); assert.equal(bill.total, '90.50'); assert.equal(bill.date, '2026-12-02');
  assert.equal(bill.created_at, '2026-12-02 01:00:05.123', 'India time');
  const count = async (table) => (await rows(`SELECT COUNT(*) AS n FROM ${table}`))[0].n;
  assert.deepEqual(await Promise.all(['fh_order_items', 'fh_order_payments', 'fh_order_status', 'fh_user_addresses', 'fh_cash_entries', 'fh_wallet_entries', 'fh_wallet_topups', 'fh_online_payments', 'fh_activity'].map(count)), [2, 2, 1, 1, 1, 1, 1, 1, 2]);
});

test('reads back exactly what was imported', { skip }, async () => {
  const { openMysql, readOrders, readRecords, readState } = await import('../src/mysql.js');
  const pool = await openMysql({ uri: `${server}/${name}`, database: name });
  const c = await pool.getConnection();
  assert.deepEqual(sorted(await readOrders(c, 0)), sorted(orders));
  assert.deepEqual(sorted((await readRecords(c, 0)).sort((a, b) => (a.id < b.id ? 1 : -1))), sorted([...ledger].sort((a, b) => (a.id < b.id ? 1 : -1))));
  const back = await readState(c);
  for (const key of ['users', 'sessions', 'coupons', 'shifts', 'stockLog', 'audit', 'counters']) assert.deepEqual(sorted(back[key]), sorted(state[key]), key);
  c.release(); await pool.end();
});

test('a save writes only the rows that changed, and a restart keeps them', { skip }, async () => {
  await start();
  const { token } = (await api('POST', '/auth/login', null, { mobile: '9811111102', password: 'hotelfirst42', portal: 'hotel' })).body;
  assert.equal((await api('POST', '/auth/change-password', token, { currentPassword: 'hotelfirst42', newPassword: 'counter42x' })).status, 200);
  await rows("UPDATE fh_dishes SET description = 'typed in MySQL' WHERE id = 'wada'");
  await api('POST', '/hotel/stock', token, { changes: [{ id: 'idly', stock: 3 }] });
  const sold = await api('POST', '/hotel/bills', token, { requestId: 'request-a-1', type: 'Takeaway', items: [{ id: 'idly', qty: 1 }], payments: [{ mode: 'UPI', amount: 0 }] });
  assert.notEqual(sold.status, 503);
  assert.equal((await rows("SELECT stock FROM fh_dishes WHERE id = 'idly'"))[0].stock, 3);
  assert.equal((await rows("SELECT description FROM fh_dishes WHERE id = 'wada'"))[0].description, 'typed in MySQL', 'other rows are left alone');
  await api('POST', '/auth/logout', token, {});
  assert.equal((await rows('SELECT COUNT(*) AS n FROM fh_sessions'))[0].n, 1, 'removed records are deleted');
  await stop(); await start();
  assert.equal((await api('GET', '/foods')).body.find((f) => f.id === 'wada').description, 'typed in MySQL');
  assert.equal((await api('POST', '/auth/login', null, { mobile: '9811111102', password: 'counter42x', portal: 'hotel' })).status, 200);
  await stop();
});

test('the import command reports first, adds only what is missing, and never replaces', { skip }, async () => {
  await rows("UPDATE fh_orders SET note = 'newer' WHERE id = 'o2'");
  const extra = [{ ...orders[0], id: 'b9', billNo: 'FH/2627/00009' }, { ...orders[0], id: 'b8' }];
  writeFileSync(path.join(dir, 'orders.jsonl'), readFileSync(path.join(dir, 'orders.jsonl'), 'utf8') + extra.map((o) => `${JSON.stringify(o)}\n`).join(''));
  const ids = async () => (await rows('SELECT id FROM fh_orders ORDER BY id')).map((r) => r.id);
  const look = importer(name);
  assert.match(look.out, /Missing in MySQL: 1 orders/); assert.match(look.out, /another bill has this number/);
  assert.deepEqual(await ids(), ['b1', 'o2']);
  assert.match(importer(name, '--add').out, /Added: 1 orders/);
  assert.match(importer(name, '--add').out, /has everything/);
  assert.deepEqual(await ids(), ['b1', 'b9', 'o2']);
  assert.equal((await rows("SELECT note FROM fh_orders WHERE id = 'o2'"))[0].note, 'newer');
  assert.equal((await rows("SELECT value FROM fh_counters WHERE name = 'bill:mahalaxmi:2627'"))[0].value, 1);
});

test('the older JSON tables move over and stay as they were', { skip }, async () => {
  await sql.query(`CREATE DATABASE ${old}`);
  for (const t of ['foodhub_state', 'foodhub_orders', 'foodhub_ledger']) await rows(`CREATE TABLE ${t} (id ${t === 'foodhub_state' ? 'INT' : 'VARCHAR(255)'} PRIMARY KEY, version BIGINT NOT NULL, data LONGTEXT NOT NULL)`, old);
  await sql.query('INSERT INTO foodhub_state VALUES (1, 7, ?)', [JSON.stringify({ ...state, users: [{ ...state.users[0], name: 'Ravi New' }] })]);
  await sql.query('INSERT INTO foodhub_orders VALUES (?, 7, ?)', ['b1', JSON.stringify({ ...orders[0], status: 'Cancelled' })]);
  await sql.query('INSERT INTO foodhub_ledger VALUES (?, 7, ?)', ['w1', JSON.stringify({ ...ledger[0], left: 100 })]);
  const run = importer(old);
  assert.match(run.out, /imported from older JSON tables/); assert.match(run.out, /wallet of Ravi New: it already has newer/);
  assert.equal((await rows("SELECT status FROM fh_orders WHERE id = 'b1'", old))[0].status, 'Cancelled');
  assert.equal((await rows("SELECT amount_left FROM fh_wallet_entries WHERE id = 'w1'", old))[0].amount_left, '100.00');
  assert.equal((await rows('SELECT name FROM fh_users', old))[0].name, 'Ravi New');
  assert.equal((await rows('SELECT COUNT(*) AS n FROM fh_orders', old))[0].n, 3);
  assert.equal((await rows('SELECT version FROM foodhub_state', old))[0].version, 7);
});
