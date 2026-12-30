// The MySQL / MariaDB tables: one per kind of record, with real columns that can be read, searched
// and reported on in HeidiSQL, phpMyAdmin or Workbench.
//   - Times in the tables are India time. Money is DECIMAL(12,2).
//   - Every table has an `extra` column (JSON) for the few details that have no column of their own,
//     or that do not fit one, so nothing is ever cut off or lost.
//   - fh_meta.version goes up by one with every change; that is how copies of the server notice it.

// Column types: how a value is written, read back, and what MySQL calls it. Anything that would not
// read back exactly the same goes to `extra` instead.
const IST = 5.5 * 60 * 60 * 1000;
const text = (max, sql) => ({ sql, write: (v) => (typeof v === 'string' && v.length <= max ? v : undefined), read: (v) => v });
const types = {
  key: text(191, 'VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin'),
  short: text(191, 'VARCHAR(191)'),
  long: text(16000, 'TEXT'),
  money: { sql: 'DECIMAL(12,2)', write: (v) => (typeof v === 'number' && Math.abs(v) < 1e10 && Number(v.toFixed(2)) === v ? v.toFixed(2) : undefined), read: Number },
  int: { sql: 'BIGINT', write: (v) => (Number.isSafeInteger(v) ? v : undefined), read: Number },
  yes: { sql: 'TINYINT(1)', write: (v) => (typeof v === 'boolean' ? Number(v) : undefined), read: (v) => Boolean(Number(v)) },
  json: { sql: 'LONGTEXT', write: (v) => (v && typeof v === 'object' ? JSON.stringify(v) : undefined), read: JSON.parse },
  day: { sql: 'DATE', write: (v) => (typeof v === 'string' && /^[1-9]\d{3}-\d\d-\d\d$/.test(v) && isoOf(`${v}T00:00:00.000Z`)?.startsWith(v) ? v : undefined), read: (v) => v },
  time: {
    sql: 'DATETIME(3)',
    write: (v) => (typeof v === 'string' && /^[1-9]\d{3}-/.test(v) && isoOf(v) === v ? new Date(Date.parse(v) + IST).toISOString().slice(0, 23).replace('T', ' ') : undefined),
    read: (v) => new Date(Date.parse(`${v.replace(' ', 'T')}Z`) - IST).toISOString(),
  },
};
function isoOf(v) { const t = Date.parse(v); return Number.isNaN(t) ? null : new Date(t).toISOString(); }

// "id:key hotelId:key" -> [{ prop, column, type }]. The column name is the property in snake_case,
// unless given after a slash.
const columns = (list) => list.trim().split(/\s+/).map((item) => {
  const [left, type] = item.split(':');
  const [prop, name] = left.split('/');
  return { prop, column: name || prop.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`), ...types[type] };
});

// from: which part of `db` the table holds. key: the property that identifies a row; tables without
// one get a running number. kids: lists inside a record that have their own table.
const stateTables = [
  { table: 'fh_hotels', from: 'restaurants', key: 'id', columns: 'id:key name:short cuisine:long phone:short address:long upiId:short gstin:short fssai:short gstRate:money pricesIncludeGst:yes openTime:short closeTime:short fee/delivery_fee:money minOrder:money prepMinutes:int tables/table_count:int billPrefix:short billFooter:long offer:long image:long rating:money ratingCount:int acceptsWallet:yes acceptingOnline:yes active:yes' },
  { table: 'fh_dishes', from: 'foods', key: 'id', index: ['hotel_id'], columns: 'id:key restaurantId/hotel_id:key code:int name:short category:short price:money veg:yes available:yes stock:int lowStock:int description:long image:long rating:money ratingCount:int spiceOptions/spice_options:yes ingredients:json addons:json' },
  { table: 'fh_users', from: 'users', key: 'id', index: ['mobile', 'role'], columns: 'id:key role:short name:short mobile:short email:short hotelId:key blocked:yes createdAt:time lastLoginAt:time favourites:json passwordHash:short salt/password_salt:short',
    kids: [{ table: 'fh_user_addresses', prop: 'addresses', parent: 'user_id', columns: 'label:short text/address:long' }] },
  { table: 'fh_sessions', from: 'sessions', map: true, key: 'session_key', index: ['user_id'], columns: 'userId:key expiresAt/expires_at_ms:int' },
  { table: 'fh_coupons', from: 'coupons', key: 'code', columns: 'code:key type:short value:money minOrder:money maxDiscount:money perCustomer:int description:long expiresOn:short active:yes' },
  { table: 'fh_cash_shifts', from: 'shifts', key: 'id', index: ['hotel_id'], columns: 'id:key hotelId:key openedAt:time openedBy:short openingCash:money closedAt:time closedBy:short bills:int cashIn:money cashOut:money expected:money counted:money variance:money note:long',
    kids: [{ table: 'fh_cash_entries', prop: 'movements', parent: 'shift_id', columns: 'id/entry_id:key type:short category:short amount:money note:long at:time by/entered_by:short' }] },
  { table: 'fh_stock_log', from: 'stockLog', index: ['food_id'], columns: 'at:time by/changed_by:short hotelId:key foodId:key name/dish_name:short from/stock_from:int to/stock_to:int reason:long' },
  { table: 'fh_activity', from: 'audit', index: ['at'], columns: 'at:time by/done_by:short role:short action:short detail:long hotelId:key' },
  { table: 'fh_counters', from: 'counters', map: true, scalar: true, key: 'name', columns: 'value:int' },
  { table: 'fh_login_attempts', from: 'attempts', map: true, key: 'attempt_key', columns: 'count/tries:int resetAt/reset_at_ms:int' },
];
const orderTable = { table: 'fh_orders', key: 'id', versioned: true, index: ['hotel_id, date', 'user_id', 'mobile', 'version'],
  columns: 'id:key billNo:short token:int date:day createdAt:time hotelId:key channel:short type:short status:short userId:key customer:short mobile:short address:long note:long subtotal:money discount:money coupon:short delivery:money gstRate:money taxable:money cgst:money sgst:money tax:money roundOff:money total:money payBy:short cashReceived:money change/change_given:money cashback:money billedBy:short cancelReason:long eta:time requestId:short',
  kids: [
    { table: 'fh_order_items', prop: 'items', parent: 'order_id', columns: 'id/dish_id:key code:int name:short category:short qty:int price:money spice:short note:long addons:json' },
    { table: 'fh_order_payments', prop: 'payments', parent: 'order_id', columns: 'mode:short amount:money at:time shiftId:key paymentId:key entryId/wallet_entry_id:key refunded:yes' },
    { table: 'fh_order_status', prop: 'timeline', parent: 'order_id', columns: 'status:short at:time by/changed_by:short' },
  ] };
const recordTables = [
  { rec: 'entry', table: 'fh_wallet_entries', columns: 'id:key userId:key createdAt:time date:day type:short kind:short amount:money left/amount_left:money balance:money mode:short hotelId:key orderId:key paymentId:key expiresAt:time by/done_by:short note:long used:json' },
  { rec: 'topup', table: 'fh_wallet_topups', columns: 'id:key userId:key hotelId:key amount:money bonus:money method:short utr:short status:short createdAt:time decidedAt:time decidedBy:short requestId:short' },
  { rec: 'payment', table: 'fh_online_payments', columns: 'id:key userId:key hotelId:key purpose:short amount:money bonus:money status:short gatewayOrderId/razorpay_order_id:short gatewayPaymentId/razorpay_payment_id:short createdAt:time paidAt:time orderId:key' },
].map((t) => ({ ...t, key: 'id', versioned: true, index: ['user_id', 'version'] }));

for (const t of [...stateTables, orderTable, ...recordTables]) {
  t.columns = columns(t.columns);
  for (const kid of t.kids ||= []) kid.columns = columns(kid.columns);
}
const covered = new Set(stateTables.map((t) => t.from));
const q = (name) => `\`${name}\``;

// ---------- making the database and the tables ----------
function createStatements() {
  const list = [
    'CREATE TABLE IF NOT EXISTS fh_meta (id INT PRIMARY KEY, version BIGINT NOT NULL, imported_from VARCHAR(191) NULL, imported_at DATETIME(3) NULL)',
    `CREATE TABLE IF NOT EXISTS fh_settings (name ${types.key.sql} NOT NULL PRIMARY KEY, value LONGTEXT NOT NULL)`,
  ].map((sql) => `${sql} ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
  const body = (t) => t.columns.map((c) => `${q(c.column)} ${c.sql} ${c.prop === t.key && !t.map ? 'NOT NULL' : 'NULL'}`);
  for (const t of [...stateTables, orderTable, ...recordTables]) {
    const id = t.map ? [`${q(t.key)} ${types.key.sql} NOT NULL`] : t.key ? [] : ['row_id BIGINT NOT NULL'];
    const index = (t.index || []).map((cols, i) => `KEY ${t.table}_${i} (${cols.split(', ').map(q).join(', ')})`);
    list.push(`CREATE TABLE IF NOT EXISTS ${t.table} (${[...id, ...body(t), ...(t.versioned ? ['version BIGINT NOT NULL'] : t.key && !t.map ? ['position INT NOT NULL'] : []), 'extra LONGTEXT NULL', `PRIMARY KEY (${q(t.key || 'row_id')})`, ...index].join(', ')}) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    for (const kid of t.kids) {
      list.push(`CREATE TABLE IF NOT EXISTS ${kid.table} (${[`${kid.parent} ${types.key.sql} NOT NULL`, 'line_no INT NOT NULL', ...body(kid), 'extra LONGTEXT NULL', `PRIMARY KEY (${kid.parent}, line_no)`, `CONSTRAINT ${kid.table}_parent FOREIGN KEY (${kid.parent}) REFERENCES ${t.table} (${q(t.key)}) ON DELETE CASCADE`].join(', ')}) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    }
  }
  return list;
}

export async function openMysql(settings) {
  const { default: mysql } = await import('mysql2/promise');
  const options = { ...settings, dateStrings: true, connectTimeout: 10000 };
  try {
    await (await mysql.createConnection(options)).end();
  } catch (error) {
    if (error.code !== 'ER_BAD_DB_ERROR') throw error;
    // The server is there but the database is not: make it.
    const name = settings.database;
    const connection = await mysql.createConnection({ ...options, database: undefined, ...(settings.uri ? { uri: Object.assign(new URL(settings.uri), { pathname: '/' }).href } : {}) });
    try { await connection.query(`CREATE DATABASE IF NOT EXISTS ${mysql.escapeId(name, true)} CHARACTER SET utf8mb4`); } finally { await connection.end(); }
    console.log(`MySQL: created the database ${name}`);
  }
  const pool = mysql.createPool({ ...options, waitForConnections: true, connectionLimit: 5 });
  // Refuse values that do not fit instead of cutting them off, and never wait long for a lock.
  pool.on('connection', (c) => {
    c.query("SET SESSION sql_mode = 'STRICT_TRANS_TABLES,NO_ENGINE_SUBSTITUTION', SESSION innodb_lock_wait_timeout = 10");
    c.query('SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ');
  });
  const connection = await pool.getConnection();
  try {
    await connection.query("SELECT GET_LOCK('foodhub_setup', 30)");
    for (const sql of createStatements()) await connection.query(sql);
    await connection.query('INSERT IGNORE INTO fh_meta (id, version) VALUES (1, 0)'); // 0 = nothing imported yet
    await connection.query("SELECT RELEASE_LOCK('foodhub_setup')");
    connection.release();
  } catch (error) { connection.destroy(); await pool.end().catch(() => {}); throw error; }
  return pool;
}

// ---------- records <-> rows ----------
function toRow(cols, record, skip) {
  const extra = { ...record };
  for (const prop of skip) delete extra[prop];
  const row = cols.map((c) => {
    const value = record[c.prop] === undefined || record[c.prop] === null ? undefined : c.write(record[c.prop]);
    if (value === undefined) return null;
    delete extra[c.prop];
    return value;
  });
  const rest = JSON.stringify(extra);
  return [...row, rest === '{}' ? null : rest];
}
function toRecord(cols, row) {
  const record = {};
  for (const c of cols) if (row[c.column] !== null) record[c.prop] = c.read(row[c.column]);
  return Object.assign(row.extra ? JSON.parse(row.extra) : {}, record);
}
async function insert(connection, table, names, rows) {
  const update = names.map((n) => `${q(n)} = VALUES(${q(n)})`).join(', ');
  for (let i = 0; i < rows.length; i += 200) {
    await connection.query(`INSERT INTO ${table} (${names.map(q).join(', ')}) VALUES ? ON DUPLICATE KEY UPDATE ${update}`, [rows.slice(i, i + 200)]);
  }
}
async function remove(connection, table, column, keys) {
  for (let i = 0; i < keys.length; i += 500) await connection.query(`DELETE FROM ${table} WHERE ${q(column)} IN (?)`, [keys.slice(i, i + 500)]);
}
async function writeKids(connection, t, records) {
  for (const kid of t.kids) {
    await remove(connection, kid.table, kid.parent, records.map((r) => r[t.key]));
    const rows = records.flatMap((r) => (hasKids(r, kid) ? r[kid.prop].map((x, i) => [r[t.key], i + 1, ...toRow(kid.columns, x, [])]) : []));
    await insert(connection, kid.table, [kid.parent, 'line_no', ...kid.columns.map((c) => c.column), 'extra'], rows);
  }
}
// An empty list stays in `extra`, so "none" and "not recorded" remain different.
const hasKids = (record, kid) => Array.isArray(record[kid.prop]) && record[kid.prop].length > 0 && record[kid.prop].every((x) => x && typeof x === 'object' && !Array.isArray(x));
const kidProps = (t, record) => t.kids.filter((kid) => hasKids(record, kid)).map((kid) => kid.prop);
async function readKids(connection, t, records, since) {
  const byKey = new Map(records.map((r) => [r[t.key], r]));
  for (const kid of t.kids) {
    const [rows] = since === undefined
      ? await connection.query(`SELECT * FROM ${kid.table} ORDER BY ${kid.parent}, line_no`)
      : await connection.query(`SELECT k.* FROM ${kid.table} k JOIN ${t.table} p ON p.${q(t.key)} = k.${kid.parent} WHERE p.version > ? ORDER BY k.${kid.parent}, k.line_no`, [since]);
    for (const row of rows) { const parent = byKey.get(row[kid.parent]); if (parent) (parent[kid.prop] ||= []).push(toRecord(kid.columns, row)); }
  }
}

// ---------- everything except orders and wallet records ----------
// What the tables hold now, so that a save only writes the rows that changed.
let known;
export const forget = () => { known = new Map([...stateTables.map((t) => [t.table, new Map()]), ['fh_settings', new Map()], ['numbers', new WeakMap()], ['last', new Map()]]); };
forget();

export async function readState(connection) {
  forget();
  const data = {};
  for (const t of stateTables) {
    const [rows] = await connection.query(`SELECT * FROM ${t.table} ORDER BY ${t.map ? q(t.key) : t.key ? 'position' : 'row_id'}`);
    const records = rows.map((row) => toRecord(t.columns, row));
    await readKids(connection, t, records);
    const seen = known.get(t.table);
    records.forEach((record, i) => {
      if (!t.key) { known.get('numbers').set(record, Number(rows[i].row_id)); seen.set(Number(rows[i].row_id), true); } else seen.set(t.map ? rows[i][t.key] : record[t.key], { json: JSON.stringify(record), position: rows[i].position });
    });
    if (!t.key) known.get('last').set(t.table, rows.length ? Number(rows.at(-1).row_id) : 0);
    data[t.from] = t.map ? Object.fromEntries(rows.map((row, i) => [row[t.key], t.scalar ? records[i].value : records[i]])) : records;
  }
  const [settings] = await connection.query('SELECT name, value FROM fh_settings');
  for (const s of settings) { data[s.name] = JSON.parse(s.value); known.get('fh_settings').set(s.name, s.value); }
  return data;
}

export async function writeState(connection, db) {
  for (const t of stateTables) {
    const seen = known.get(t.table);
    const names = t.columns.map((c) => c.column);
    const present = new Set();
    const rows = []; const touched = [];
    if (!t.key) {
      // Logs only grow at the end and drop their oldest lines.
      const numbers = known.get('numbers'); let last = known.get('last').get(t.table) || 0;
      for (const record of db[t.from]) {
        let number = numbers.get(record);
        if (!number) { number = ++last; numbers.set(record, number); seen.set(number, true); rows.push([number, ...toRow(t.columns, record, [])]); }
        present.add(number);
      }
      known.get('last').set(t.table, last);
      await insert(connection, t.table, ['row_id', ...names, 'extra'], rows);
    } else {
      let position = 0;
      const records = t.map ? Object.entries(db[t.from]).map(([key, value]) => [key, t.scalar ? { value } : value]) : db[t.from].map((r) => [r[t.key], r]);
      for (const [key, record] of records) {
        if (present.has(key)) throw new Error(`${t.table} has ${key} twice`);
        present.add(key);
        const before = seen.get(key);
        const json = JSON.stringify(record);
        position = before?.position > position ? before.position : position + 1;
        if (before?.json === json && (t.map || before.position === position)) continue;
        seen.set(key, { json, position });
        touched.push(record);
        rows.push(t.map ? [key, ...toRow(t.columns, record, [])] : [...toRow(t.columns, record, kidProps(t, record)), position]);
      }
      await insert(connection, t.table, t.map ? [t.key, ...names, 'extra'] : [...names, 'extra', 'position'], rows);
      await writeKids(connection, t, touched);
    }
    const gone = [...seen.keys()].filter((key) => !present.has(key));
    await remove(connection, t.table, t.key || 'row_id', gone);
    for (const key of gone) seen.delete(key);
  }
  const seen = known.get('fh_settings');
  const settings = Object.entries(db).filter(([name, value]) => !covered.has(name) && value !== undefined).map(([name, value]) => [name, JSON.stringify(value)]).filter(([name, value]) => seen.get(name) !== value);
  await insert(connection, 'fh_settings', ['name', 'value'], settings);
  for (const [name, value] of settings) seen.set(name, value);
}

// ---------- orders and wallet records ----------
async function writeVersioned(connection, t, records, version) {
  if (!records.length) return;
  await insert(connection, t.table, [...t.columns.map((c) => c.column), 'extra', 'version'], records.map((r) => [...toRow(t.columns, r, [...kidProps(t, r), ...(t.rec ? ['rec'] : [])]), version]));
  await writeKids(connection, t, records);
}
export const writeOrders = (connection, list, version) => writeVersioned(connection, orderTable, list, version);
export async function writeRecords(connection, list, version) {
  const strange = list.find((r) => !recordTables.some((t) => t.rec === r.rec));
  if (strange) throw new Error(`No table for a wallet record of the kind ${strange.rec}`);
  for (const t of recordTables) await writeVersioned(connection, t, list.filter((r) => r.rec === t.rec), version);
}
async function readVersioned(connection, t, since) {
  const [rows] = await connection.query(`SELECT * FROM ${t.table} WHERE version > ? ORDER BY version, id`, [since]);
  const records = rows.map((row) => ({ ...toRecord(t.columns, row), ...(t.rec ? { rec: t.rec } : {}) }));
  if (records.length) await readKids(connection, t, records, since);
  return records;
}
export const readOrders = (connection, since) => readVersioned(connection, orderTable, since);
export async function readRecords(connection, since) {
  const lists = [];
  for (const t of recordTables) lists.push(...await readVersioned(connection, t, since));
  return lists;
}

// ---------- the older three tables, which held everything as JSON text ----------
export async function readOldTables(connection) {
  const [found] = await connection.query("SELECT table_name AS name FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name IN ('foodhub_state', 'foodhub_orders', 'foodhub_ledger')");
  if (found.length < 3) return null;
  const [[state]] = await connection.query('SELECT data FROM foodhub_state WHERE id = 1 FOR UPDATE');
  if (!state) return null;
  const read = async (table) => (await connection.query(`SELECT data FROM ${table}`))[0].map((row) => JSON.parse(row.data));
  return { db: JSON.parse(state.data), orders: await read('foodhub_orders'), ledger: await read('foodhub_ledger') };
}
