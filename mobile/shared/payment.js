// The ways to pay, shared by the website, the phone app and the API.

// Razorpay's payment window, opened on one method. UPI opens the payment app on a phone and shows a
// QR code on a computer. Typing a UPI ID ("collect") ended on 28 February 2026, so it is not offered;
// it must be left out of the block itself, because `hide` does not reach inside a block.
const only = (code, name, instrument, hide) => ({
  display: {
    blocks: { [code]: { name, instruments: [instrument] } },
    sequence: [`block.${code}`],
    ...(hide ? { hide } : {}),
    preferences: { show_default_blocks: false },
  },
});
export const checkoutFor = {
  UPI: only('foodhub_upi', 'Pay by UPI', { method: 'upi', flows: ['intent', 'qr'] }, [{ method: 'upi', flows: ['collect'] }]),
  Card: only('foodhub_card', 'Pay by card', { method: 'card', types: ['credit', 'debit'] }),
};

// The three choices at checkout. now: paid in Razorpay's window before the order is placed.
// off: shown, but cannot be chosen, with the reason in `detail`.
export function payChoices({ type, amount, onlinePayment, upiId }) {
  const delivery = type === 'Delivery';
  return [
    { id: 'Cash', title: delivery ? 'Cash on delivery' : 'Cash at the counter', detail: `Pay ${amount} in cash when you ${delivery ? 'get' : 'collect'} your food` },
    onlinePayment ? { id: 'UPI', title: 'UPI', now: true, detail: 'Google Pay, PhonePe, Paytm or any UPI app' }
      : { id: 'UPI', title: 'UPI', detail: upiId ? 'Pay from any UPI app once the hotel accepts your order' : `Pay with any UPI app ${delivery ? 'when your food arrives' : 'at the counter'}` },
    onlinePayment ? { id: 'Card', title: 'Credit or debit card', now: true, detail: 'Your bank asks you to approve it. We never see your card number' }
      : delivery ? { id: 'Card', title: 'Credit or debit card', off: true, detail: 'Not available for delivery yet' }
        : { id: 'Card', title: 'Credit or debit card', detail: 'Pay by card at the counter' },
  ];
}
// What to call a payment that was made, and money that is still to be paid.
export const paidWord = (p) => (p.mode === 'Wallet' ? 'from wallet' : p.mode === 'Online' ? `online${p.via === 'upi' ? ' by UPI' : p.via === 'card' ? ' by card' : ''}` : `by ${p.mode}`);
export const dueWord = (payBy) => (payBy === 'UPI' ? 'UPI' : payBy === 'Card' ? 'card' : 'cash');
// A customer can pay the hotel's own UPI ID from the moment the order is accepted until it is handed
// over. Not before: a new order may still be rejected, and this money cannot be sent back by the app.
export const canPayHotelUpi = (order) => order.payBy === 'UPI' && order.due > 0 && ['Accepted', 'Preparing', 'Out for delivery', 'Ready for pickup'].includes(order.status);

export async function confirmCheckoutPayment(call, paymentId, receiveAnswer) {
  try {
    return await call(`/payments/${paymentId}/confirm`, { body: await receiveAnswer() });
  } catch (error) {
    if (error.status === 401 || error.status === 404) throw error;
    // Closing Checkout or losing its callback can happen after the bank has captured the payment.
    const result = await call(`/payments/${paymentId}/check`, { body: {} }).catch(() => null);
    if (result?.status === 'paid' || result?.status === 'used') return result;
    throw new Error('Payment hasn’t been confirmed. If your bank shows a debit, check your wallet or contact the hotel before paying again.');
  }
}

export const loadUpiQr = (request, hotelId, amount) => request(`/restaurants/${encodeURIComponent(hotelId)}/upi-qr`, { body: { amount: amount.toFixed(2) } });
