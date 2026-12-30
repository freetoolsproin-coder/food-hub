// Reset codes on WhatsApp, against the real API with a stand-in for Meta's service.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = 4591; const got = []; let down = false; let server; const t = {};
const meta = http.createServer((req, res) => { let raw = ''; req.on('data', (c) => { raw += c; }).on('end', () => { if (down) { res.writeHead(400); res.end('{"error":{"message":"template not approved"}}'); return; } got.push({ url: req.url, auth: req.headers.authorization, ...JSON.parse(raw) }); res.end('{"messages":[{"id":"wamid.1"}]}'); }); });
async function api(method, url, token, body) {
  const res = await fetch(`http://localhost:${port}/api${url}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  return { status: res.status, body: await res.json() };
}
before(async () => {
  await new Promise((r) => { meta.listen(4592, r); });
  const env = { ...process.env, PORT: String(port), DATA_DIR: mkdtempSync(path.join(tmpdir(), 'foodhub-wa-')), SUPERADMIN_MOBILE: '9000000001', SUPERADMIN_PASSWORD: 'adminstart7', WHATSAPP_TOKEN: 'tok', WHATSAPP_PHONE_ID: '555', WHATSAPP_URL: 'http://127.0.0.1:4592' };
  for (const name of ['DATABASE_URL', 'POSTGRES_URL', 'MYSQL_URL', 'MARIADB_URL', 'MYSQL_DATABASE', 'MARIADB_DATABASE']) env[name] = ''; // never the database in server/.env
  server = spawn(process.execPath, ['src/index.js'], { cwd: root, env, stdio: ['ignore', 'ignore', 'ignore'] });
  for (let i = 0; i < 100; i += 1) { try { await fetch(`http://localhost:${port}/api/health`); break; } catch { await new Promise((r) => { setTimeout(r, 100); }); } }
  t.admin = (await api('POST', '/auth/login', null, { mobile: '9000000001', password: 'adminstart7', portal: 'superadmin' })).body.token;
  await api('POST', '/auth/change-password', t.admin, { currentPassword: 'adminstart7', newPassword: 'adminnext8' });
  await api('POST', '/auth/signup', null, { name: 'Ravi Kumar', mobile: '9876501234', password: 'tiffin2026' });
  t.id = (await api('GET', '/admin/users?role=customer', t.admin)).body[0].id;
});
after(() => { server.kill(); meta.close(); });
const reset = (code, password) => api('POST', '/auth/reset', null, { mobile: '9876501234', portal: 'customer', code, password });

test('forgot password sends the code to the registered number, and nothing to strangers', async () => {
  const known = await api('POST', '/auth/forgot', null, { mobile: '9876501234', portal: 'customer' });
  assert.equal(got.length, 1);
  const [m] = got; const [body, button] = m.template.components;
  assert.deepEqual([m.url, m.auth, m.to, m.template.name], ['/555/messages', 'Bearer tok', '919876501234', 'password_reset_code']);
  const code = body.parameters[0].text; assert.match(code, /^\d{6}$/); assert.equal(button.parameters[0].text, code);
  const unknown = await api('POST', '/auth/forgot', null, { mobile: '9876509999', portal: 'customer' });
  assert.deepEqual(known.body, unknown.body); assert.equal(got.length, 1);
  assert.equal((await reset(code, 'newtiffin7')).status, 200);
});
test('the super admin sends a code in one tap, and still gets it when WhatsApp fails', async () => {
  const send = (body) => api('POST', `/admin/users/${t.id}/reset-code`, t.admin, body);
  const a = (await send({ whatsapp: true })).body;
  assert.equal(a.sent, true); assert.equal(got.at(-1).template.components[0].parameters[0].text, a.code);
  assert.equal((await send({})).body.sent, false); assert.equal(got.length, 2, 'reading it out sends nothing');
  down = true;
  const b = (await send({ whatsapp: true })).body;
  assert.deepEqual([b.sent, b.problem], [false, 'template not approved']);
  assert.equal((await reset(b.code, 'newtiffin8')).status, 200);
});
test('a failed message leaves the request for the super admin', async () => {
  await api('POST', '/auth/forgot', null, { mobile: '9876501234', portal: 'customer' });
  assert.equal((await api('GET', '/admin/overview', t.admin)).body.resetRequests.customer, 1);
});
