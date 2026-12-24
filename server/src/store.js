// File storage so logins, menu, bills and cash records survive a server restart.
//   data/db.json       everything except orders; rewritten on each change (small)
//   data/orders.jsonl  one line per bill/order change, only ever appended, so a busy day of
//                      billing never rewrites old bills. The last line for an id wins.
//   data/backups/      a copy of both files, made once a day at the first save
// Fine for one shop on one computer. Use a real database to host this online.
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { restaurants as seedRestaurants, foods as seedFoods, foodExtras, CATALOGUE_VERSION } from '../../shared/catalogue.js';
import { SEED_COUPONS, istDate } from '../../shared/pricing.js';

const serverDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
// Vercel functions can only write to /tmp, which is wiped whenever a function restarts.
export const dataDir = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : process.env.VERCEL ? '/tmp/foodhub-data' : path.join(serverDir, 'data');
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
    users: [], sessions: {}, coupons: structuredClone(SEED_COUPONS), shifts: [], stockLog: [], audit: [], counters: {},
  };
}

function load() {
  let data = freshDatabase();
  if (existsSync(dataFile)) {
    let stored;
    try { stored = JSON.parse(readFileSync(dataFile, 'utf8')); } catch (error) {
      throw new Error(`Could not read ${dataFile}: ${error.message}. Restore a copy from ${backupDir} and restart.`);
    }
    data = { ...data, ...stored };
    const from = Number(stored.catalogueVersion) || 0;
    if (from < CATALOGUE_VERSION) {
      // Add only the dishes that are new since the saved version. Saved prices, edits and
      // deletions stay exactly as the hotel left them.
      const have = new Set(data.foods.map((f) => f.id));
      const fresh = seedFoods.filter((f) => f.addedIn > from && !have.has(f.id));
      data.foods.push(...structuredClone(fresh));
      data.catalogueVersion = CATALOGUE_VERSION;
      console.log(`Menu: added ${fresh.length} new dishes (version ${CATALOGUE_VERSION}).`);
    }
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
  if (existsSync(ordersFile)) {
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

mkdirSync(dataDir, { recursive: true });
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

export function save() {
  backupOncePerDay();
  const temp = `${dataFile}.tmp`;
  writeFileSync(temp, JSON.stringify(db));
  renameSync(temp, dataFile);
}

export function saveOrder(order) {
  backupOncePerDay();
  appendFileSync(ordersFile, `${JSON.stringify(order)}\n`);
  if (!orderIndex.has(order.id)) orders.push(order);
  orderIndex.set(order.id, order);
}

if (legacyOrders?.length && !existsSync(ordersFile)) {
  backupOncePerDay();
  writeFileSync(ordersFile, `${orders.map((o) => JSON.stringify(o)).join('\n')}\n`);
}
save();
