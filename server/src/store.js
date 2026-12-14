// Simple JSON-file storage so users, sessions, menu and orders survive a server restart.
// Good for local development and demos; replace with a real database (e.g. PostgreSQL) for production.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { restaurants as seedRestaurants, foods as seedFoods, foodExtras, CATALOGUE_VERSION } from '../../shared/catalogue.js';

const serverDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
// Vercel functions can only write to /tmp, and /tmp is wiped whenever a function instance
// restarts, so data saved there is temporary. Use a real database for lasting data.
export const dataDir = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : process.env.VERCEL ? '/tmp/foodhub-data' : path.join(serverDir, 'data');
const dataFile = path.join(dataDir, 'db.json');

function freshDatabase() {
  return {
    restaurants: structuredClone(seedRestaurants),
    foods: structuredClone(seedFoods),
    catalogueVersion: CATALOGUE_VERSION,
    users: [],
    sessions: {},
    orders: [],
  };
}

function load() {
  if (!existsSync(dataFile)) return freshDatabase();
  try {
    const stored = JSON.parse(readFileSync(dataFile, 'utf8'));
    const data = { ...freshDatabase(), ...stored };
    // A new menu in shared/catalogue.js replaces the saved menu; users, sessions and orders stay.
    if (stored.catalogueVersion !== CATALOGUE_VERSION) {
      data.restaurants = structuredClone(seedRestaurants);
      data.foods = structuredClone(seedFoods);
      data.catalogueVersion = CATALOGUE_VERSION;
      console.log(`Menu replaced with catalogue version ${CATALOGUE_VERSION}`);
    }
    // Dishes saved before ingredients and add-ons existed get the sample values once.
    for (const food of data.foods) {
      const extras = foodExtras[food.id];
      if (!extras) continue;
      for (const key of ['ingredients', 'addons', 'spiceOptions']) if (food[key] === undefined) food[key] = structuredClone(extras[key]);
    }
    return data;
  } catch (error) {
    throw new Error(`Could not read ${dataFile}: ${error.message}. Fix or delete the file and restart.`);
  }
}

export const db = load();

export function save() {
  mkdirSync(dataDir, { recursive: true });
  const temp = `${dataFile}.tmp`;
  writeFileSync(temp, JSON.stringify(db, null, 2));
  renameSync(temp, dataFile);
}

save();
