// Razorpay displays an eligible UPI app or a QR code according to the device.
export const upiCheckout = {
  display: {
    blocks: { foodhub_upi: { name: 'Pay by UPI', instruments: [{ method: 'upi' }] } },
    sequence: ['block.foodhub_upi'],
    preferences: { show_default_blocks: false },
  },
};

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
