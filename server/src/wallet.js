// The customer wallet. Every credit and debit is one line in the ledger and lines are never
// deleted. A credit remembers how much of it is `left`; spending uses the part that expires first.
import { db, findRecord, ledger, orders, saveRecord } from './store.js';
import { audit, fail, findHotel, findUserById, newId } from './lib.js';
import { refundPayment } from './gateway.js';
import { ENTRY_NAMES, LEVEL_DAYS, cashbackFor, levelOf, topUpOffer } from '../../shared/wallet.js';
import { istDate, round2 } from '../../shared/pricing.js';

const DAY = 86400000;
const inDays = (n) => new Date(Date.now() + n * DAY).toISOString();
export const rules = () => db.walletRules;
const entriesOf = (userId) => ledger.filter((e) => e.rec === 'entry' && e.userId === userId);
const live = (e) => e.amount > 0 && e.left > 0 && !(e.expiresAt && Date.parse(e.expiresAt) <= Date.now());

export function balanceOf(userId) {
  const lots = entriesOf(userId).filter(live);
  const sum = (kind) => round2(lots.filter((l) => l.kind === kind).reduce((s, l) => s + l.left, 0));
  const cash = sum('cash'); const bonus = sum('bonus');
  const expiring = lots.filter((l) => l.expiresAt).sort((a, b) => (a.expiresAt < b.expiresAt ? -1 : 1)).map((l) => ({ amount: l.left, expiresAt: l.expiresAt, type: l.type }));
  return { cash, bonus, total: round2(cash + bonus), expiring };
}

function write(userId, entry) {
  const now = new Date();
  const record = { id: newId('w'), rec: 'entry', userId, createdAt: now.toISOString(), date: istDate(now), ...entry };
  record.balance = round2(balanceOf(userId).total + (record.amount > 0 ? record.left : 0));
  saveRecord(record);
  return record;
}
export function credit(userId, { amount, kind = 'cash', expiresAt = null, ...rest }) {
  const value = round2(amount);
  return value > 0 ? write(userId, { amount: value, left: value, kind, expiresAt, ...rest }) : null;
}
// Writes a line for every bonus that has passed its last date, so the history explains the balance.
export function expireOld(userId) {
  for (const lot of entriesOf(userId)) {
    if (!(lot.amount > 0 && lot.left > 0 && lot.expiresAt && Date.parse(lot.expiresAt) <= Date.now())) continue;
    const gone = lot.left;
    lot.left = 0; saveRecord(lot);
    write(userId, { type: 'expiry', kind: lot.kind, amount: -gone, hotelId: lot.hotelId, note: `${ENTRY_NAMES[lot.type]} from ${lot.date}` });
  }
}
export function spend(userId, amount, { only, ...rest }) {
  expireOld(userId);
  const wanted = round2(amount);
  const lots = entriesOf(userId).filter((l) => live(l) && (!only || l.kind === only))
    .sort((a, b) => (a.expiresAt || '9').localeCompare(b.expiresAt || '9') || a.createdAt.localeCompare(b.createdAt));
  if (round2(lots.reduce((s, l) => s + l.left, 0)) < wanted) fail(409, 'There is not enough money in the wallet');
  const used = []; let due = wanted;
  for (const lot of lots) {
    if (due <= 0) break;
    const part = round2(Math.min(lot.left, due));
    lot.left = round2(lot.left - part); due = round2(due - part); saveRecord(lot);
    used.push({ lot: lot.id, amount: part, kind: lot.kind, expiresAt: lot.expiresAt });
  }
  return write(userId, { amount: -wanted, used, ...rest });
}

// ---------- top-ups ----------
export function standingOf(userId) {
  const since = inDays(-LEVEL_DAYS); const month = istDate(new Date()).slice(0, 7);
  const mine = entriesOf(userId);
  return {
    orders: orders.filter((o) => o.userId === userId && ['Delivered', 'Picked up'].includes(o.status) && o.createdAt >= since).length,
    first: !mine.some((e) => e.type === 'topup'),
    bonusThisMonth: round2(mine.filter((e) => e.type === 'bonus' && e.date.startsWith(month)).reduce((s, e) => s + e.amount, 0)),
  };
}
export function checkTopup(userId, value) {
  const r = rules(); const amount = Number(value);
  if (!r.enabled) fail(409, 'Adding money is switched off right now');
  if (!Number.isInteger(amount) || amount < r.minTopup || amount > r.maxTopup) fail(400, `Add between ₹${r.minTopup} and ₹${r.maxTopup}, in whole rupees`, { fields: { amount: `Enter ₹${r.minTopup} to ₹${r.maxTopup}` } });
  const { total } = balanceOf(userId);
  if (total + amount > r.maxBalance) fail(409, `A wallet can hold up to ₹${r.maxBalance}. You can add up to ₹${Math.max(0, Math.floor(r.maxBalance - total))} now.`);
  return amount;
}
// The money has arrived: credit it, and the bonus as its own line with its last date.
export function addTopup(userId, amount, { mode, hotelId, by, note, paymentId }) {
  const offer = rules().enabled ? topUpOffer(amount, rules(), standingOf(userId)) : { bonus: 0 };
  const entry = credit(userId, { type: 'topup', amount, mode, hotelId, by, note, paymentId });
  if (offer.bonus) credit(userId, { type: 'bonus', kind: 'bonus', amount: offer.bonus, expiresAt: inDays(rules().bonusDays), hotelId, by, note: offer.why });
  return { entry, bonus: offer.bonus };
}

// ---------- orders ----------
export function payFromWallet(order, amount) {
  const entry = spend(order.userId, amount, { type: 'payment', orderId: order.id, hotelId: order.hotelId, note: `Token ${order.token}` });
  order.payments.push({ mode: 'Wallet', amount: entry.amount * -1, entryId: entry.id, at: entry.createdAt });
}
export function giveCashback(order) {
  const paid = (order.payments || []).filter((p) => p.mode === 'Wallet').reduce((s, p) => s + p.amount, 0);
  const amount = cashbackFor(paid, order.total, rules());
  if (!order.userId || !amount) return;
  credit(order.userId, { type: 'cashback', kind: 'bonus', amount, expiresAt: inDays(rules().cashbackDays), orderId: order.id, hotelId: order.hotelId, note: `Token ${order.token}` });
  order.cashback = amount;
}

// Gives back what was already paid for a cancelled order. Wallet money always returns to the wallet,
// split as it was spent; bonus money gets at least 7 days to be used again. Money paid online goes to
// the wallet at once, or back to the card or UPI it came from when `to` is 'source'.
export async function refundOrder(order, to, user) {
  const wallet = (order.payments || []).filter((p) => p.mode === 'Wallet' && !p.refunded);
  const online = (order.payments || []).find((p) => p.mode === 'Online' && !p.refunded);
  const line = { type: 'refund', orderId: order.id, hotelId: order.hotelId, note: `Token ${order.token} cancelled`, by: user?.role === 'customer' ? undefined : user?.name };
  for (const p of wallet) {
    p.refunded = true;
    const used = findRecord(p.entryId)?.used || [{ amount: p.amount, kind: 'cash' }];
    credit(order.userId, { ...line, amount: used.filter((u) => u.kind === 'cash').reduce((s, u) => s + u.amount, 0) });
    for (const u of used.filter((x) => x.kind === 'bonus')) credit(order.userId, { ...line, kind: 'bonus', amount: u.amount, expiresAt: u.expiresAt && u.expiresAt < inDays(7) ? inDays(7) : u.expiresAt });
  }
  const back = round2(wallet.reduce((s, p) => s + p.amount, 0));
  if (back) order.refund = { to: 'wallet', wallet: back, status: 'done', at: new Date().toISOString() };
  if (!online) return;
  online.refunded = true;
  order.refund = { ...(order.refund || {}), online: online.amount, to, at: new Date().toISOString(), status: to === 'source' ? 'pending' : 'done' };
  if (to === 'source') await sendToSource(order);
  else order.refund.entryId = credit(order.userId, { ...line, amount: online.amount }).id;
}
// Asks the payment service to send the money back. If it cannot be reached the refund stays
// 'pending', and the hotel or super admin can try again from the Wallet page.
export async function sendToSource(order) {
  const payment = findRecord(order.payments.find((p) => p.mode === 'Online').paymentId);
  try {
    order.refund.refundId = await refundPayment(payment.gatewayPaymentId, payment.amount);
    order.refund.status = 'done';
    payment.status = 'refunded'; saveRecord(payment);
  } catch (error) { console.error('Refund not sent:', error.message); order.refund.status = 'pending'; }
}
// The customer first got wallet credit and would rather have it back on their card or UPI.
export async function moveRefundToSource(order) {
  const lot = order.refund?.to === 'wallet' && order.refund.entryId && findRecord(order.refund.entryId);
  if (!lot) fail(409, 'This refund cannot be moved');
  if (lot.left < lot.amount) fail(409, 'Part of this refund has already been spent, so it stays in the wallet');
  lot.left = 0; saveRecord(lot);
  write(order.userId, { type: 'source', kind: 'cash', amount: -lot.amount, orderId: order.id, hotelId: order.hotelId, note: `Token ${order.token}` });
  delete order.refund.entryId;
  Object.assign(order.refund, { to: 'source', status: 'pending', at: new Date().toISOString() });
  await sendToSource(order);
}

// ---------- what each login sees ----------
const publicEntry = ({ id, type, kind, amount, left, expiresAt, createdAt, balance, note, orderId, mode, by }) => ({ id, type, kind, amount, left, expiresAt, createdAt, balance, note, orderId, mode, by });
export const topupsOf = (test) => ledger.filter((r) => r.rec === 'topup' && test(r));
export function walletView(userId) {
  const standing = standingOf(userId);
  return {
    ...balanceOf(userId), standing, level: levelOf(standing.orders, rules()), rules: rules(),
    entries: entriesOf(userId).slice(-200).reverse().map(publicEntry),
    pending: topupsOf((t) => t.userId === userId && (t.status === 'pending' || (t.status === 'rejected' && t.createdAt > inDays(-7)))).reverse().map(({ id, amount, method, utr, status, reason, createdAt }) => ({ id, amount, method, utr, status, reason, createdAt })),
  };
}
const person = (id) => { const u = findUserById(id); return { name: u?.name || 'Deleted user', mobile: u?.mobile || '' }; };
export const topupView = (t) => ({ ...t, ...person(t.userId), hotelName: findHotel(t.hotelId)?.name });

// Credits and debits between two dates, for one hotel or for all (hotelId null).
export function walletReport(hotelId, from, to, q = '') {
  const word = q.trim().toLowerCase();
  const list = ledger.filter((e) => e.rec === 'entry' && (!hotelId || e.hotelId === hotelId) && e.date >= from && e.date <= to);
  const sum = (type) => round2(Math.abs(list.filter((e) => e.type === type).reduce((s, e) => s + e.amount, 0)));
  const shown = list.map((e) => ({ ...publicEntry(e), ...person(e.userId) })).filter((e) => !word || `${e.name} ${e.mobile}`.toLowerCase().includes(word));
  const holders = [...new Set(ledger.filter((e) => e.rec === 'entry' && live(e)).map((e) => e.userId))].map(balanceOf);
  return {
    totals: Object.fromEntries(Object.keys(ENTRY_NAMES).map((k) => [k, sum(k)])),
    // Money customers can still spend. It is owed to them, so it is not yet income.
    held: { cash: round2(holders.reduce((s, b) => s + b.cash, 0)), bonus: round2(holders.reduce((s, b) => s + b.bonus, 0)), people: holders.length },
    total: shown.length, entries: shown.slice(-300).reverse(),
    pending: topupsOf((t) => t.status === 'pending' && (!hotelId || t.hotelId === hotelId)).map(topupView),
    refunds: orders.filter((o) => o.refund?.status === 'pending' && (!hotelId || o.hotelId === hotelId)).map((o) => ({ id: o.id, token: o.token, date: o.date, amount: o.refund.online, ...person(o.userId) })),
    rules: rules(),
  };
}
export function decideTopup(topup, ok, user, { reason, shift } = {}) {
  if (!topup) fail(404, 'Request not found');
  if (topup.status !== 'pending') fail(409, 'This request has already been answered');
  Object.assign(topup, { status: ok ? 'done' : 'rejected', decidedAt: new Date().toISOString(), decidedBy: user.name, ...(ok ? {} : { reason }) });
  const who = person(topup.userId);
  if (ok) {
    if (topup.method === 'Cash') shift.movements.push({ id: newId(), type: 'in', category: 'Wallet top-up', amount: topup.amount, note: `${who.name} ${who.mobile}`, at: topup.decidedAt, by: user.name });
    topup.bonus = addTopup(topup.userId, topup.amount, { mode: topup.method, hotelId: topup.hotelId, by: user.name, note: topup.utr ? `UTR ${topup.utr}` : undefined }).bonus;
  }
  saveRecord(topup);
  audit(user, ok ? 'Wallet top-up received' : 'Wallet top-up rejected', `${who.name} (${who.mobile}) ₹${topup.amount} by ${topup.method}${reason ? `: ${reason}` : ''}`, topup.hotelId);
  return topup;
}
