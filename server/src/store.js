// File storage so logins, menu, bills and cash records survive a server restart.
//   data/db.json       everything except orders; rewritten on each change (small)
//   data/orders.jsonl  one line per bill/order change, only ever appended, so a busy day of
//                      billing never rewrites old bills. The last line for an id wins.
//   data/backups/      a copy of both files, made once a day at the first save
//
// With DATABASE_URL set (needed on Vercel) the same data lives in a Postgres database instead,
// shared by every copy of the server. See withStore() at the end of this file.
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { restaurants as seedRestaurants, foods as seedFoods, foodExtras, CATALOGUE_VERSION } from '../../shared/catalogue.js';
import { SEED_COUPONS, istDate } from '../../shared/pricing.js';

const serverDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
// Vercel puts a prefix in front of the names when one is typed while connecting the database,
// for example DATABASE_URL_DATABASE_URL, so any setting ending in one of these names is accepted.
const envNames = Object.keys(process.env).filter((name) => process.env[name]);
const databaseUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL
  || process.env[envNames.find((name) => name.endsWith('_DATABASE_URL')) || envNames.find((name) => name.endsWith('_POSTGRES_URL'))] || '';
// 'none': on Vercel without a database. The menu can be read, but nothing may be saved,
// because files there vanish and logins or bills would be lost.
export const storage = databaseUrl ? 'database' : process.env.VERCEL ? 'none' : 'file';
export const dataDir = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(serverDir, 'data');
const dataFile = path.join(dataDir, 'db.json');
const ordersFile = path.join(dataDir, 'orders.jsonl');
const backupDir = path.join(dataDir, 'backups');
const KEEP_BACKUPS = 14;

export const hotelDefaults = {
  active: true, acceptingOnline: true, openTime: '06:30', closeTime: '22:30', address: '', phone: '', fee: 25,
  gstin: '', fssai: '', gstRate: 5, pricesIncludeGst: false, minOrder: 0, prepMinutes: 25, tables: 12,
  billPrefix: 'FH', billFooter: 'Thank you, visit again!',
};

function freshDatabase() {
  return {
    restaurants: structuredClone(seedRestaurants), foods: structuredClone(seedFoods), catalogueVersion: CATALOGUE_VERSION,
    users: [], sessions: {}, coupons: structuredClone(SEED_COUPONS), shifts: [], stockLog: [], audit: [], counters: {}, attempts: {},
  };
}

function load() {
  if (process.env.VERCEL || !existsSync(dataFile)) return upgrade(freshDatabase());
  try { return upgrade(JSON.parse(readFileSync(dataFile, 'utf8'))); } catch (error) {
    throw new Error(`Could not read ${dataFile}: ${error.message}. Restore a copy from ${backupDir} and restart.`);
  }
}

// Fills in anything newer than the saved data. Saved prices, edits and deletions stay as they are.
function upgrade(stored) {
  const data = { ...freshDatabase(), ...stored };
  const from = Number(stored.catalogueVersion) || 0;
  if (from < CATALOGUE_VERSION) {
    const have = new Set(data.foods.map((f) => f.id));
    const fresh = seedFoods.filter((f) => f.addedIn > from && !have.has(f.id));
    data.foods.push(...structuredClone(fresh));
    data.catalogueVersion = CATALOGUE_VERSION;
    console.log(`Menu: added ${fresh.length} new dishes (version ${CATALOGUE_VERSION}).`);
  }
  for (const hotel of data.restaurants) {
    for (const [key, value] of Object.entries(hotelDefaults)) if (hotel[key] === undefined) hotel[key] = value;
    prepareFoods(data.foods, hotel.id);
  }
  return data;
}

// Every dish gets a short number per hotel, for typing on the billing screen.
export function prepareFoods(foods, hotelId) {
  const list = foods.filter((f) => f.restaurantId === hotelId);
  let next = Math.max(0, ...list.map((f) => f.code || 0));
  // Dishes from the printed card come first, so they get 1, 2, 3...
  list.sort((a, b) => (a.addedIn || 0) - (b.addedIn || 0));
  for (const food of list) {
    if (!food.code) food.code = ++next;
    if (food.stock === undefined) food.stock = null; // null = not counted
    if (food.lowStock === undefined) food.lowStock = 10;
    const extras = foodExtras[food.id];
    if (extras) for (const key of ['ingredients', 'addons', 'spiceOptions']) if (food[key] === undefined) food[key] = structuredClone(extras[key]);
  }
}

function loadOrders(legacy) {
  const byId = new Map();
  for (const o of legacy || []) {
    byId.set(o.id, { channel: 'online', type: 'Delivery', hotelId: seedRestaurants[0].id, payments: [], timeline: [], requests: [], date: istDate(o.createdAt), ...o, status: o.status === 'Order received' ? 'Placed' : o.status });
  }
  if (!process.env.VERCEL && existsSync(ordersFile)) {
    const lines = readFileSync(ordersFile, 'utf8').split('\n');
    lines.forEach((line, i) => {
      if (!line.trim()) return;
      try { const o = JSON.parse(line); byId.set(o.id, o); } catch { console.warn(`Skipped unreadable line ${i + 1} in orders.jsonl`); }
    });
    // A power cut can leave half a line at the end; start the next bill on a new line.
    if (lines[lines.length - 1]) appendFileSync(ordersFile, '\n');
  }
  return [...byId.values()].sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
}

if (storage === 'file') mkdirSync(dataDir, { recursive: true });
export const db = load();
const legacyOrders = db.orders;
delete db.orders;
export const orders = loadOrders(legacyOrders); // oldest first
const orderIndex = new Map(orders.map((o) => [o.id, o]));
export const findOrder = (id) => orderIndex.get(id);

let backedUpOn = '';
function backupOncePerDay() {
  const today = istDate(new Date());
  if (backedUpOn === today) return;
  backedUpOn = today;
  try {
    mkdirSync(backupDir, { recursive: true });
    for (const [file, name] of [[dataFile, 'db'], [ordersFile, 'orders']]) {
      const target = path.join(backupDir, `${name}-${today}${path.extname(file)}`);
      if (existsSync(file) && !existsSync(target)) copyFileSync(file, target);
      const old = readdirSync(backupDir).filter((f) => f.startsWith(`${name}-`)).sort().slice(0, -KEEP_BACKUPS);
      for (const f of old) unlinkSync(path.join(backupDir, f));
    }
  } catch (error) { console.warn(`Daily backup failed: ${error.message}`); }
}

// Handlers call these after changing db or an order. With a file they write at once; with a
// database the change is written when the request ends, before the answer is sent.
let changed = false;
const changedOrders = new Set();
export function save() {
  if (storage !== 'file') { changed = true; return; }
  backupOncePerDay();
  const temp = `${dataFile}.tmp`;
  writeFileSync(temp, JSON.stringify(db));
  renameSync(temp, dataFile);
}

export function saveOrder(order) {
  if (storage === 'file') { backupOncePerDay(); appendFileSync(ordersFile, `${JSON.stringify(order)}\n`); } else { changed = true; changedOrders.add(order); }
  if (!orderIndex.has(order.id)) orders.push(order);
  orderIndex.set(order.id, order);
}

if (storage === 'file') {
  if (legacyOrders?.length && !existsSync(ordersFile)) {
    backupOncePerDay();
    writeFileSync(ordersFile, `${orders.map((o) => JSON.stringify(o)).join('\n')}\n`);
  }
  save();
}

// ---------- database ----------
// Several copies of the server can run at once on Vercel. Each keeps the data in memory and
// checks its version number at the start of every request:
//   reading:  fetch only what changed since this copy last looked
//   changing: lock the state row first, so two copies never sell the same plate or reuse a
//             bill number, then save and unlock before answering
let version = -1; // -1 = nothing loaded from the database yet
let pool;
let queue = Promise.resolve();

async function getPool() {
  if (pool) return pool;
  const { default: pg } = await import('pg');
  pool = new pg.Pool({ connectionString: databaseUrl, max: 2, idleTimeoutMillis: 5000, connectionTimeoutMillis: 10000 });
  pool.on('error', () => {}); // an idle connection closed by the database; the next query opens a new one
  await pool.query(`BEGIN; SELECT pg_advisory_xact_lock(727401);
    CREATE TABLE IF NOT EXISTS foodhub_state (id int PRIMARY KEY, version bigint NOT NULL, data text NOT NULL);
    CREATE TABLE IF NOT EXISTS foodhub_orders (id text PRIMARY KEY, version bigint NOT NULL, data text NOT NULL);
    CREATE INDEX IF NOT EXISTS foodhub_orders_version ON foodhub_orders (version); COMMIT`).catch((error) => { pool.end().catch(() => {}); pool = null; throw error; });
  return pool;
}

function replaceState(data) {
  for (const key of Object.keys(db)) delete db[key];
  Object.assign(db, upgrade(data));
}
async function pull(client, latest) {
  if (latest === version) return;
  const { rows: [state] } = await client.query('SELECT data FROM foodhub_state WHERE id = 1');
  if (version === -1) { orders.length = 0; orderIndex.clear(); }
  const { rows } = await client.query('SELECT data FROM foodhub_orders WHERE version > $1 ORDER BY version, id', [version]);
  replaceState(JSON.parse(state.data));
  for (const row of rows) {
    const order = JSON.parse(row.data);
    if (orderIndex.has(order.id)) orders[orders.findLastIndex((o) => o.id === order.id)] = order; else orders.push(order);
    orderIndex.set(order.id, order);
  }
  if (rows.length) orders.sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
  version = latest;
}
async function writeOrders(client, list, at) {
  if (list.length) await client.query('INSERT INTO foodhub_orders (id, version, data) SELECT id, $1, data FROM unnest($2::text[], $3::text[]) AS t(id, data) ON CONFLICT (id) DO UPDATE SET version = $1, data = excluded.data', [at, list.map((o) => o.id), list.map((o) => JSON.stringify(o))]);
}

async function inDatabase(write, work) {
  const p = await getPool();
  if (!write && version !== -1) {
    const { rows: [now] } = await p.query('SELECT version FROM foodhub_state WHERE id = 1');
    if (Number(now.version) === version) return work();
  }
  const client = await p.connect();
  let broken;
  try {
    // The time limits free the lock if this copy of the server is stopped half-way.
    await client.query(`BEGIN${write ? '' : ' ISOLATION LEVEL REPEATABLE READ READ ONLY'}; SET LOCAL lock_timeout = '10s'; SET LOCAL statement_timeout = '20s'; SET LOCAL idle_in_transaction_session_timeout = '20s'`);
    let { rows: [state] } = await client.query(`SELECT version FROM foodhub_state WHERE id = 1${write ? ' FOR UPDATE' : ''}`);
    if (!state) {
      if (!write) throw new Error('The database is empty');
      // First use: start from this computer's data file when there is one, otherwise from the sample menu.
      await client.query('SELECT pg_advisory_xact_lock(727401)');
      await client.query('INSERT INTO foodhub_state (id, version, data) VALUES (1, 1, $1) ON CONFLICT DO NOTHING', [JSON.stringify(db)]);
      ({ rows: [state] } = await client.query('SELECT version FROM foodhub_state WHERE id = 1 FOR UPDATE'));
      if (Number(state.version) === 1 && orders.length) await writeOrders(client, orders, 1);
    }
    await pull(client, Number(state.version));
    changed = false; changedOrders.clear();
    const result = await work();
    if (changed) {
      if (!write) throw new Error('A read request tried to save');
      await writeOrders(client, [...changedOrders], version + 1);
      await client.query('UPDATE foodhub_state SET version = $1, data = $2 WHERE id = 1', [version + 1, JSON.stringify(db)]);
    }
    await client.query('COMMIT');
    if (changed) version += 1;
    return result;
  } catch (error) {
    version = -1; // memory may differ from the database now: load everything again next time
    broken = error;
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    changed = false; changedOrders.clear();
    client.release(broken);
  }
}

// Runs one request's work with the latest data. Requests in one copy of the server take turns.
export function withStore(write, work) {
  if (storage !== 'database') return Promise.resolve().then(work);
  const turn = queue.then(() => inDatabase(write, work));
  queue = turn.catch(() => {});
  return turn;
}
