// Pricing rules shared by the web app and the API, so the bill a customer sees
// is exactly what the server charges. All amounts are in rupees.

export const SPICE_LEVELS = ['Mild', 'Medium', 'Spicy'];
export const DELIVERY_FEE = 25;
export const TAX_RATE = 0.05;
export const NOTE_MAX = 140;

// Coupon codes. type: 'flat' (₹ off), 'percent' (with an optional cap) or 'delivery' (free delivery).
export const COUPONS = [
  { code: 'WELCOME50', type: 'flat', value: 50, minOrder: 199, description: '₹50 off on orders above ₹199' },
  { code: 'FOODHUB20', type: 'percent', value: 20, maxDiscount: 100, minOrder: 299, description: '20% off up to ₹100 on orders above ₹299' },
  { code: 'FREEDEL', type: 'delivery', minOrder: 149, description: 'Free delivery on orders above ₹149' },
];

const round2 = (n) => Math.round(n * 100) / 100;

export function findCoupon(code) {
  const wanted = typeof code === 'string' ? code.trim().toUpperCase() : '';
  return wanted ? COUPONS.find((c) => c.code === wanted) || null : null;
}

// Returns { coupon, discount, freeDelivery, error }. error is '' when the coupon applies.
export function checkCoupon(code, subtotal) {
  if (!code || !String(code).trim()) return { coupon: null, discount: 0, freeDelivery: false, error: 'Enter a coupon code' };
  const coupon = findCoupon(code);
  if (!coupon) return { coupon: null, discount: 0, freeDelivery: false, error: 'This coupon code is not valid' };
  if (subtotal < coupon.minOrder) {
    return { coupon, discount: 0, freeDelivery: false, error: `Add items worth ₹${round2(coupon.minOrder - subtotal)} more to use ${coupon.code}` };
  }
  let discount = 0;
  if (coupon.type === 'flat') discount = Math.min(coupon.value, subtotal);
  if (coupon.type === 'percent') discount = Math.min(round2(subtotal * coupon.value / 100), coupon.maxDiscount ?? Infinity);
  return { coupon, discount: round2(discount), freeDelivery: coupon.type === 'delivery', error: '' };
}

// The whole bill. Tax is charged on the item total after the discount.
export function computeBill(subtotal, couponCode) {
  const items = round2(subtotal);
  const applied = couponCode ? checkCoupon(couponCode, items) : null;
  const valid = applied && !applied.error;
  const discount = valid ? applied.discount : 0;
  const delivery = items === 0 || (valid && applied.freeDelivery) ? 0 : DELIVERY_FEE;
  const deliverySaving = items > 0 && valid && applied.freeDelivery ? DELIVERY_FEE : 0;
  const tax = round2((items - discount) * TAX_RATE);
  return {
    subtotal: items,
    discount,
    delivery,
    tax,
    total: round2(items - discount + delivery + tax),
    savings: round2(discount + deliverySaving),
    coupon: valid ? applied.coupon.code : null,
    couponError: applied?.error || '',
  };
}

// Price of one unit of a dish with the chosen add-ons.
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
