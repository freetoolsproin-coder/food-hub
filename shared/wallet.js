// Wallet rules shared by the web app, the phone app and the API, so the offer on screen is exactly
// what is credited. All amounts are in rupees. The super admin edits these under Wallet > Offers.
//
// Two kinds of money are kept apart:
//   cash    money the customer added, or a refund. Never expires.
//   bonus   top-up bonus and cashback. Has a last date, and is spent first.

export const DEFAULT_WALLET = {
  enabled: true,
  minTopup: 100, maxTopup: 5000, maxBalance: 10000,
  // Small at first, better for bigger amounts: 5%, 7.5%, 10%.
  tiers: [{ amount: 500, bonus: 25 }, { amount: 1000, bonus: 75 }, { amount: 2000, bonus: 200 }],
  // The one-time welcome offer: pay ₹500, get ₹600.
  firstAmount: 500, firstBonus: 100,
  // People who order often get more on every top-up. Counted over the last 30 days.
  silverOrders: 4, silverExtra: 2, goldOrders: 10, goldExtra: 5,
  bonusDays: 90, bonusMonthCap: 500,
  cashbackPercent: 5, cashbackMax: 50, cashbackMinOrder: 100, cashbackDays: 30,
};
export const LEVEL_DAYS = 30;

export function levelOf(orders, rules) {
  if (rules.goldOrders && orders >= rules.goldOrders) return { name: 'Gold', extra: rules.goldExtra, next: null, need: 0 };
  if (rules.silverOrders && orders >= rules.silverOrders) return { name: 'Silver', extra: rules.silverExtra, next: 'Gold', need: rules.goldOrders - orders };
  return { name: 'Regular', extra: 0, next: 'Silver', need: rules.silverOrders - orders };
}

// who: { orders: finished orders in the last 30 days, first: no top-up yet, bonusThisMonth }
export function topUpOffer(amount, rules, { orders = 0, first = false, bonusThisMonth = 0 } = {}) {
  const paid = Number(amount) || 0;
  const tier = [...rules.tiers].sort((a, b) => b.amount - a.amount).find((t) => paid >= t.amount);
  const level = levelOf(orders, rules);
  const regular = tier ? tier.bonus + Math.floor((paid * level.extra) / 100) : 0;
  const welcome = first && rules.firstBonus > 0 && paid >= rules.firstAmount ? rules.firstBonus : 0;
  const wanted = Math.max(regular, welcome);
  const bonus = Math.max(0, Math.min(wanted, rules.bonusMonthCap - bonusThisMonth));
  const why = !bonus ? '' : welcome > regular ? 'First top-up offer' : level.extra && regular ? `Top-up bonus with ${level.name} extra` : 'Top-up bonus';
  return { bonus, get: paid + bonus, why, capped: bonus < wanted };
}

export function cashbackFor(walletPaid, orderTotal, rules) {
  if (!rules.enabled || !walletPaid || orderTotal < rules.cashbackMinOrder) return 0;
  return Math.min(rules.cashbackMax, Math.floor((walletPaid * rules.cashbackPercent) / 100));
}

// What each line in the wallet history is called.
export const ENTRY_NAMES = {
  topup: 'Money added', bonus: 'Top-up bonus', cashback: 'Cashback', refund: 'Refund', payment: 'Paid for order',
  expiry: 'Bonus expired', credit: 'Credit from the hotel', debit: 'Correction', source: 'Sent to original payment method',
};

export const validateUtr = (value) => (/^\d{12}$/.test(String(value ?? '').trim()) ? '' : 'The UPI reference number (UTR) has 12 digits');
export const validateUpi = (value) => (!value || /^[a-z0-9._-]{2,64}@[a-z][a-z0-9]{1,30}$/i.test(value) ? '' : 'UPI ID looks like name@bank');
export const upiLink = (upiId, name, amount, note) => `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(name)}&am=${Number(amount).toFixed(2)}&cu=INR&tn=${encodeURIComponent(note)}`;
