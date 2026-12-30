// npm run import:mysql            compares server/data with MySQL and shows the counts
// npm run import:mysql -- --add   also adds logins, orders and wallet records MySQL does not have
// Nothing in MySQL is ever replaced or deleted. An empty database is filled the first time.
import path from 'node:path';
import { fileURLToPath } from 'node:url';

try { process.loadEnvFile?.(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.env')); } catch (error) { if (error.code !== 'ENOENT') throw error; }
const { addFromFiles, closeStore, databaseKind, db, ledger, orders, withStore } = await import('./store.js');
const counts = () => ({ Hotels: db.restaurants.length, Dishes: db.foods.length, Logins: db.users.length, Coupons: db.coupons.length, 'Cash shifts': db.shifts.length, 'Stock log': db.stockLog.length, Activity: db.audit.length, 'Orders and bills': orders.length, 'Wallet and payments': ledger.length });

if (databaseKind !== 'mysql') {
  console.error('MySQL is not switched on. Set MYSQL_DATABASE in server/.env first.');
  process.exitCode = 1;
} else {
  const inFiles = counts();
  const add = process.argv.includes('--add');
  const undo = new Error('only looking');
  let result;
  try {
    await withStore(true, async () => {}); // makes the database, tables and first import when needed
    await withStore(true, async () => {
      result = addFromFiles();
      if (!add) throw undo; // rolled back: a check never changes anything
    }).catch((error) => { if (error !== undo) throw error; });
    if (!result.found) console.log('There are no files in server/data. MySQL was not changed.');
    else {
      await withStore(false, async () => { const now = counts(); console.table(Object.fromEntries(Object.keys(now).map((name) => [name, { 'server/data': inFiles[name], MySQL: now[name] }]))); });
      const missing = Object.entries(result.added).filter(([, n]) => n);
      if (!missing.length) console.log('MySQL has everything that can be added from server/data.');
      else console.log(`${add ? 'Added' : 'Missing in MySQL'}: ${missing.map(([name, n]) => `${n} ${name}`).join(', ')}.${add ? '' : ' To add them: npm run import:mysql -- --add'}`);
      for (const line of result.skipped) console.log(`Left out: ${line}`);
    }
  } catch (error) { console.error(`Import failed, nothing was changed: ${error.message}`); process.exitCode = 1; }
  await closeStore();
}
