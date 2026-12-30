// Two copies of the API sharing one database, as on Vercel.
// Run: TEST_DATABASE_URL=postgres://... or mysql://... node --test test/database.test.js  (use an EMPTY database)
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const url = process.env.TEST_DATABASE_URL;
const kind = url?.startsWith('mysql') ? 'MYSQL_URL' : 'DATABASE_URL';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const servers = {};
async function start(port, extra = {}) {
  const env = { ...process.env, PORT: String(port), DATA_DIR: '/nonexistent', SUPERADMIN_MOBILE: '9811111101', SUPERADMIN_PIN: '482913', HOTEL_MOBILE: '9811111102', HOTEL_PIN: '592814', MYSQL_URL: '', MYSQL_DATABASE: '', MARIADB_URL: '', MARIADB_DATABASE: '', DATABASE_URL: '', [kind]: url || '', ...extra };
  servers[port] = spawn(process.execPath, ['src/index.js'], { cwd: root, env, stdio: ['ignore', 'ignore', 'inherit'] });
  for (let i = 0; i < 100; i += 1) { try { await fetch(`http://localhost:${port}/api/health`); return; } catch { await new Promise((r) => setTimeout(r, 100)); } }
}
const stop = (port) => new Promise((r) => { servers[port].once('exit', r); servers[port].kill(); });
async function api(port, method, path_, token, body) {
  const res = await fetch(`http://localhost:${port}/api${path_}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  return { status: res.status, body: await res.json() };
}
const A = 4571; const B = 4572; let hotel;
before(async () => { if (url) await Promise.all([start(A), start(B)]); });
after(async () => { await Promise.all(Object.keys(servers).map((p) => (servers[p].exitCode === null && !servers[p].killed ? stop(p) : null))); });

test('two copies share logins, bills and stock', { skip: !url }, async () => {
  const first = await api(A, 'POST', '/auth/login', null, { mobile: '9811111102', password: '592814', portal: 'hotel' });
  assert.equal(first.status, 200);
  hotel = first.body.token;
  assert.equal((await api(B, 'POST', '/auth/change-password', hotel, { currentPassword: '592814', newPassword: 'counter42x' })).status, 200, 'the other copy knows the session');
  assert.equal((await api(A, 'POST', '/hotel/cash/open', hotel, { openingCash: 0 })).status, 201);
  await api(B, 'POST', '/hotel/stock', hotel, { changes: [{ id: 'idly', stock: 10 }] });
  const sell = (port, i) => api(port, 'POST', '/hotel/bills', hotel, { requestId: `request-${i}`, type: 'Takeaway', items: [{ id: 'idly', qty: 1 }], payments: [{ mode: 'Cash', amount: 50 }] });
  const all = await Promise.all(Array.from({ length: 24 }, (_, i) => sell(i % 2 ? A : B, i)));
  const sold = all.filter((r) => r.status === 201);
  assert.equal(sold.length, 10, 'never sells more than the stock');
  assert.equal(all.filter((r) => r.status === 409).length, 14);
  assert.deepEqual(sold.map((r) => Number(r.body.billNo.split('/')[2])).sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 'no bill number is repeated or missed');
  for (const port of [A, B]) assert.equal((await api(port, 'GET', '/hotel/report', hotel)).body.totals.sales, 500);
});

test('wrong tries are counted across copies', { skip: !url }, async () => {
  const tries = await Promise.all(Array.from({ length: 12 }, (_, i) => api(i % 2 ? A : B, 'POST', '/auth/login', null, { mobile: '9811111101', password: 'wrongpass1', portal: 'superadmin' })));
  assert.equal(tries.filter((r) => r.status === 401).length, 5);
});

test('a new copy finds everything', { skip: !url }, async () => {
  await Promise.all([stop(A), stop(B)]);
  await start(A);
  assert.equal((await api(A, 'GET', '/hotel/bills', hotel)).body.total, 10);
  assert.equal((await api(A, 'POST', '/auth/login', null, { mobile: '9811111102', password: 'counter42x', portal: 'hotel' })).status, 200);
});

test('an unreachable database gives a clear error', { skip: !url }, async () => {
  await start(4573, { [kind]: `${kind === 'MYSQL_URL' ? 'mysql' : 'postgres'}://nobody:x@127.0.0.1:1/none` });
  assert.equal((await api(4573, 'GET', '/foods')).status, 503);
});
