// Sales figures for a hotel (or all hotels) between two Indian dates, both included.
import { db, orders } from './store.js';
import { isSale, isVoid, paidOf } from './orders.js';
import { addDays, istDate, istHour, round2 } from '../../shared/pricing.js';

const inRange = (o, hotelId, from, to) => (!hotelId || o.hotelId === hotelId) && o.date >= from && o.date <= to;

function totalsOf(list) {
  const sales = list.filter(isSale);
  const sum = (key) => round2(sales.reduce((s, o) => s + (o[key] || 0), 0));
  return {
    sales: sum('total'), bills: sales.length, average: sales.length ? round2(sum('total') / sales.length) : 0,
    discount: sum('discount'), tax: sum('tax'), taxable: sum('taxable'), cgst: sum('cgst'), sgst: sum('sgst'), delivery: sum('delivery'), roundOff: sum('roundOff'),
    itemsSold: sales.reduce((s, o) => s + o.items.reduce((n, i) => n + i.qty, 0), 0),
    cancelled: list.filter(isVoid).length, cancelledAmount: round2(list.filter(isVoid).reduce((s, o) => s + o.total, 0)),
  };
}

export function salesReport(hotelId, from, to) {
  const list = orders.filter((o) => inRange(o, hotelId, from, to));
  const sales = list.filter(isSale);
  const items = new Map();
  const group = (pick) => {
    const map = new Map();
    for (const o of sales) for (const [name, amount] of pick(o)) {
      const g = map.get(name) || { name, bills: 0, amount: 0 };
      g.bills += 1; g.amount = round2(g.amount + amount); map.set(name, g);
    }
    return [...map.values()].sort((a, b) => b.amount - a.amount);
  };
  const hours = Array.from({ length: 24 }, (_, hour) => ({ hour, bills: 0, amount: 0 }));
  const days = new Map();
  for (let d = from; d <= to; d = addDays(d, 1)) days.set(d, { date: d, bills: 0, amount: 0 });
  for (const o of sales) {
    const hour = istHour(o.createdAt);
    hours[hour].bills += 1; hours[hour].amount = round2(hours[hour].amount + o.total);
    const day = days.get(o.date); day.bills += 1; day.amount = round2(day.amount + o.total);
    for (const line of o.items) {
      let item = items.get(line.id);
      if (!item) items.set(line.id, (item = { id: line.id, code: line.code, name: line.name, category: line.category, qty: 0, amount: 0, hours: Array(24).fill(0) }));
      item.name = line.name;
      item.qty += line.qty; item.amount = round2(item.amount + line.price * line.qty); item.hours[hour] += line.qty;
    }
  }
  const length = days.size;
  return {
    from, to,
    totals: totalsOf(list),
    previous: totalsOf(orders.filter((o) => inRange(o, hotelId, addDays(from, -length), addDays(from, -1)))),
    items: [...items.values()].sort((a, b) => b.qty - a.qty || b.amount - a.amount),
    unsold: db.foods.filter((f) => (!hotelId || f.restaurantId === hotelId) && f.available !== false && !items.has(f.id)).map(({ id, code, name, category, price }) => ({ id, code, name, category, price })),
    hours, days: [...days.values()],
    payments: group((o) => { const due = round2(o.total - paidOf(o)); return [...(o.payments || []).map((p) => [p.mode, p.amount]), ...(due > 0 ? [['Not collected yet', due]] : [])]; }),
    types: group((o) => [[`${o.type}${o.channel === 'online' ? ' (online)' : ''}`, o.total]]),
    staff: group((o) => [[o.billedBy || 'Online orders', o.total]]),
  };
}

// Every bill between two dates for a spreadsheet, oldest first. Cancelled bills and orders not yet
// accepted are listed too, marked sale: false, so the numbers can be checked against the Sales page.
export function salesExport(hotelId, from, to) {
  const names = new Map(db.restaurants.map((h) => [h.id, h.name]));
  return orders.filter((o) => inRange(o, hotelId, from, to)).map((o) => ({
    at: o.createdAt, billNo: o.billNo || '', token: o.token, hotel: names.get(o.hotelId) || '', channel: o.channel, type: o.type, table: o.table || '', customer: o.customer || '', mobile: o.mobile || '',
    items: o.items.map((i) => ({ code: i.code, name: i.name, category: i.category, qty: i.qty, price: i.price, amount: round2(i.price * i.qty) })),
    subtotal: o.subtotal, discount: o.discount || 0, coupon: o.coupon || '', gstRate: o.gstRate || 0, taxable: o.taxable || 0, cgst: o.cgst || 0, sgst: o.sgst || 0, delivery: o.delivery || 0, roundOff: o.roundOff || 0, total: o.total,
    paid: Object.fromEntries((o.payments || []).map((p) => [p.mode, p.amount])), sale: isSale(o), due: isSale(o) ? round2(o.total - paidOf(o)) : 0,
    status: o.voided ? 'Cancelled' : o.status, reason: o.voided?.reason || o.cancelReason || '', billedBy: o.billedBy || '',
  }));
}

// Star ratings between two dates: the average, how many of each, the comments and the dishes.
export function ratingsReport(hotelId, from, to) {
  const rated = orders.filter((o) => o.rating && inRange({ ...o, date: istDate(o.rating.at) }, hotelId, from, to)).sort((a, b) => (a.rating.at < b.rating.at ? 1 : -1));
  const average = (list) => (list.length ? Math.round((list.reduce((s, n) => s + n, 0) / list.length) * 10) / 10 : null);
  const dishes = new Map();
  for (const o of rated) for (const i of o.rating.items || []) { const d = dishes.get(i.id) || { id: i.id, name: i.name, stars: [] }; d.stars.push(i.stars); dishes.set(i.id, d); }
  const finished = orders.filter((o) => inRange(o, hotelId, from, to) && ['Delivered', 'Picked up'].includes(o.status)).length;
  return {
    average: average(rated.map((o) => o.rating.stars)), count: rated.length, finished,
    stars: [5, 4, 3, 2, 1].map((n) => ({ stars: n, count: rated.filter((o) => o.rating.stars === n).length })),
    dishes: [...dishes.values()].map(({ stars, ...d }) => ({ ...d, average: average(stars), count: stars.length })).sort((a, b) => a.average - b.average || b.count - a.count),
    reviews: rated.slice(0, 100).map((o) => ({ id: o.id, at: o.rating.at, token: o.token, customer: o.customer, mobile: o.mobile, hotelName: db.restaurants.find((h) => h.id === o.hotelId)?.name, total: o.total, stars: o.rating.stars, comment: o.rating.comment, items: o.rating.items || [] })),
  };
}
