// Pricing rules shared by the web app and the API, so the bill on screen is exactly
// what the server saves. All amounts are in rupees.

export const SPICE_LEVELS = ['Mild', 'Medium', 'Spicy'];
export const NOTE_MAX = 140;
// One-tap special requests in the cart.
export const SPECIAL_REQUESTS = ['Less salt', 'Less spicy', 'Extra spicy', 'Less oil', 'More onions', 'No onion', 'No garlic', 'Extra dal', 'Extra sambar', 'Extra chutney', 'Pack curries separately', 'No plastic cutlery'];

export const ONLINE_STEPS = {
  Delivery: ['Placed', 'Accepted', 'Preparing', 'Out for delivery', 'Delivered'],
  Pickup: ['Placed', 'Accepted', 'Preparing', 'Ready for pickup', 'Picked up'],
};
export const DONE_STATUSES = ['Delivered', 'Picked up', 'Cancelled', 'Billed'];

export const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

// Coupons live in the database (super admin edits them). These are only the starting set.
export const SEED_COUPONS = [
  { code: 'WELCOME50', type: 'flat', value: 50, minOrder: 199, perCustomer: 1, description: '₹50 off once, on an order above ₹199' },
  { code: 'FOODHUB20', type: 'percent', value: 20, maxDiscount: 100, minOrder: 299, perCustomer: 0, description: '20% off up to ₹100 on orders above ₹299' },
  { code: 'FREEDEL', type: 'delivery', value: 0, minOrder: 149, perCustomer: 0, description: 'Free delivery on orders above ₹149' },
];

// Returns { discount, freeDelivery, error }. error is '' when the coupon applies.
export function checkCoupon(coupon, subtotal, isDelivery = true) {
  const none = { discount: 0, freeDelivery: false };
  if (!coupon) return { ...none, error: 'This coupon code is not valid' };
  if (coupon.type === 'delivery' && !isDelivery) return { ...none, error: `${coupon.code} is only for delivery orders` };
  if (coupon.active === false) return { ...none, error: `${coupon.code} is no longer available` };
  if (coupon.expiresOn && istDate(new Date()) > coupon.expiresOn) return { ...none, error: `${coupon.code} has expired` };
  if (coupon.perCustomer && (coupon.usedByMe || 0) >= coupon.perCustomer) return { ...none, error: `You have already used ${coupon.code}` };
  if (subtotal < (coupon.minOrder || 0)) return { ...none, error: `Add items worth ₹${round2(coupon.minOrder - subtotal)} more to use ${coupon.code}` };
  let discount = 0;
  if (coupon.type === 'flat') discount = Math.min(coupon.value, subtotal);
  if (coupon.type === 'percent') discount = Math.min((subtotal * coupon.value) / 100, coupon.maxDiscount || Infinity);
  return { discount: round2(discount), freeDelivery: coupon.type === 'delivery', error: '' };
}

// GST is charged only when the hotel has a GSTIN: an unregistered business may not collect it.
export const gstRateOf = (hotel) => (hotel?.gstin ? Number(hotel.gstRate ?? 5) : 0);

// The whole bill for counter and online orders.
//   coupon: a coupon object (online); manualDiscount: rupees off (counter); isDelivery: add the delivery fee.
export function computeBill({ subtotal, hotel, coupon = null, manualDiscount = 0, isDelivery = false }) {
  const items = round2(subtotal);
  const applied = coupon ? checkCoupon(coupon, items, isDelivery) : null;
  const valid = Boolean(applied && !applied.error);
  const discount = round2(Math.min(items, (valid ? applied.discount : 0) + Math.max(0, Number(manualDiscount) || 0)));
  const fee = isDelivery && items > 0 ? Number(hotel?.fee) || 0 : 0;
  const delivery = valid && applied.freeDelivery ? 0 : fee;
  const net = round2(items - discount);
  const rate = gstRateOf(hotel);
  const inclusive = Boolean(hotel?.pricesIncludeGst);
  const taxable = inclusive ? round2(net / (1 + rate / 100)) : net;
  const tax = inclusive ? round2(net - taxable) : round2((net * rate) / 100);
  const cgst = round2(tax / 2);
  const sgst = round2(tax - cgst);
  const exact = round2(taxable + tax + delivery);
  const total = Math.round(exact);
  return {
    subtotal: items, discount, delivery, gstRate: rate, taxable, cgst, sgst, tax,
    roundOff: round2(total - exact), total,
    savings: round2(discount + (fee - delivery)),
    coupon: valid ? coupon.code : null,
    couponError: applied?.error || '',
  };
}

// Price of one unit of a dish with the chosen extras.
export function unitPrice(food, addonIds = []) {
  const extras = (food.addons || []).filter((a) => addonIds.includes(a.id)).reduce((sum, a) => sum + Number(a.price || 0), 0);
  return round2(Number(food.price) + extras);
}

// A cart line is keyed by the dish plus its choices, so the same dish with different
// extras becomes separate lines. A plain dish keeps its id as the key.
export function lineKey(foodId, { addons = [], spice = '', note = '' } = {}) {
  const options = { a: [...addons].sort(), s: spice || '', n: (note || '').trim().slice(0, NOTE_MAX) };
  if (!options.a.length && !options.s && !options.n) return foodId;
  return `${foodId}::${JSON.stringify(options)}`;
}

export function parseLineKey(key) {
  const at = key.indexOf('::');
  if (at === -1) return { foodId: key, addons: [], spice: '', note: '' };
  try {
    const options = JSON.parse(key.slice(at + 2));
    return { foodId: key.slice(0, at), addons: Array.isArray(options.a) ? options.a : [], spice: options.s || '', note: options.n || '' };
  } catch {
    return { foodId: key.slice(0, at), addons: [], spice: '', note: '' };
  }
}

// Update a line without changing its quantity, extras or spice selection.
export function withCartLineNote(lines, key, note) {
  const { foodId, ...options } = parseLineKey(key);
  const nextKey = lineKey(foodId, { ...options, note });
  if (!lines[key] || nextKey === key) return lines;
  const qty = lines[key] + (lines[nextKey] || 0);
  if (qty > 99) return null;
  const next = { ...lines, [nextKey]: qty };
  delete next[key];
  return next;
}

// ---------- Indian time ----------
// Sales are grouped by Indian date and hour wherever the server runs.
const IST_MS = 5.5 * 60 * 60 * 1000;
const ist = (when) => new Date(new Date(when).getTime() + IST_MS);
export const istDate = (when) => ist(when).toISOString().slice(0, 10);
export const istHour = (when) => ist(when).getUTCHours();
export const istClock = (when) => ist(when).toISOString().slice(11, 16);
export const addDays = (date, n) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
export const fromIst = (date, clock) => new Date(`${date}T${clock}:00+05:30`);

// Is the hotel taking online orders for this moment?
export function hotelStatus(hotel, when = new Date()) {
  if (!hotel || hotel.active === false) return { open: false, reason: 'This hotel is not available right now' };
  if (hotel.acceptingOnline === false) return { open: false, paused: true, reason: 'Online ordering is paused right now' };
  const now = istClock(when);
  if (now < hotel.openTime || now >= hotel.closeTime) return { open: false, reason: `Open ${clock12(hotel.openTime)} to ${clock12(hotel.closeTime)}` };
  return { open: true, reason: '' };
}

export function clock12(clock) {
  const [h, m] = String(clock).split(':').map(Number);
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'AM' : 'PM'}`;
}
