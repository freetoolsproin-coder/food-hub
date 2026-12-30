// Online payments with Razorpay. Everything here is switched off until RAZORPAY_KEY_ID and
// RAZORPAY_KEY_SECRET are set; the app then falls back to UPI/cash confirmed by the hotel.
import { createHmac, timingSafeEqual } from 'node:crypto';

const base = () => process.env.RAZORPAY_URL || 'https://api.razorpay.com/v1';
export const gatewayReady = () => Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
export const gatewayKey = () => process.env.RAZORPAY_KEY_ID;

async function call(path, body) {
  const response = await fetch(`${base()}${path}`, {
    method: body ? 'POST' : 'GET', signal: AbortSignal.timeout(6000),
    headers: { Authorization: `Basic ${Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString('base64')}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error?.description || `payment service answered ${response.status}`);
  return result;
}
const same = (a, b) => { const x = Buffer.from(String(a)); const y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };
const sign = (text, secret) => createHmac('sha256', secret).update(text).digest('hex');
const paise = (rupees) => Math.round(rupees * 100);
const matches = (payment, orderId, amount) => payment?.order_id === orderId && payment.amount === paise(amount) && payment.currency === 'INR';
export const isCaptured = (payment, orderId, amount) => matches(payment, orderId, amount) && payment.status === 'captured' && !payment.amount_refunded && typeof payment.id === 'string' && Boolean(payment.id);

export const startPayment = (amount, receipt) => call('/orders', { amount: paise(amount), currency: 'INR', receipt });
export const signatureOk = (orderId, paymentId, signature) => same(sign(`${orderId}|${paymentId}`, process.env.RAZORPAY_KEY_SECRET), signature);
export const webhookOk = (raw, signature) => Boolean(process.env.RAZORPAY_WEBHOOK_SECRET && signature) && same(sign(raw, process.env.RAZORPAY_WEBHOOK_SECRET), signature);

// The signature only proves who sent it. This asks the gateway itself whether the money was taken,
// and gives back its record of the payment, or false.
export async function capturedPayment(paymentId, orderId, amount) {
  let p = await call(`/payments/${encodeURIComponent(paymentId)}`);
  if (!matches(p, orderId, amount)) return false;
  if (p.status === 'authorized') p = await call(`/payments/${encodeURIComponent(paymentId)}/capture`, { amount: p.amount, currency: 'INR' });
  return p.id === paymentId && isCaptured(p, orderId, amount) && p;
}

export async function findCapturedOrderPayment(orderId, amount) {
  const response = await call(`/orders/${encodeURIComponent(orderId)}/payments`);
  if (!Array.isArray(response.items)) throw new Error('Invalid order payment list');
  return response.items.find((payment) => isCaptured(payment, orderId, amount));
}
// Always refunds the whole payment, so asking twice can never send the money twice.
export async function refundPayment(paymentId, amount) {
  try { return (await call(`/payments/${encodeURIComponent(paymentId)}/refund`, { amount: paise(amount), speed: 'normal' })).id; } catch (error) {
    const p = await call(`/payments/${encodeURIComponent(paymentId)}`).catch(() => null);
    if (p && p.amount_refunded >= paise(amount)) return 'already-refunded';
    throw error;
  }
}
