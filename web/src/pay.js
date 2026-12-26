// Opens the Razorpay payment window and waits for the result. The card or UPI details never pass
// through our pages or server.
import { requestId } from './auth.js';

let loading;
const loadCheckout = () => (loading ??= new Promise((resolve, reject) => {
  if (window.Razorpay) { resolve(); return; }
  const s = Object.assign(document.createElement('script'), { src: 'https://checkout.razorpay.com/v1/checkout.js', onload: resolve, onerror: () => { loading = null; reject(new Error('The payment window could not open. Check the internet connection and try again.')); } });
  document.head.append(s);
}));

export async function payOnline({ call, user, purpose, amount, hotelId }) {
  await loadCheckout();
  const p = await call('/payments', { body: { purpose, amount, hotelId } });
  const answer = await new Promise((resolve, reject) => {
    new window.Razorpay({
      key: p.key, order_id: p.gatewayOrderId, amount: Math.round(p.amount * 100), currency: 'INR', name: p.name,
      description: purpose === 'topup' ? 'Add money to wallet' : 'Food order', prefill: { name: user.name, contact: `+91${user.mobile}`, email: user.email || undefined }, theme: { color: '#8f1d30' },
      handler: resolve, modal: { ondismiss: () => reject(new Error('Payment not completed. Nothing was charged.')) },
    }).open();
  });
  return call(`/payments/${p.id}/confirm`, { body: { gatewayPaymentId: answer.razorpay_payment_id, signature: answer.razorpay_signature } });
}
export { requestId };
