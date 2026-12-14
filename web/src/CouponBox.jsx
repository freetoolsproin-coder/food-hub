import React, { useState } from 'react';
import { TicketPercent, X } from 'lucide-react';
import { COUPONS, checkCoupon } from '../../shared/pricing.js';

// Whole rupees as ₹249, paise as ₹39.90.
const money = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', Number(n || 0) % 1 ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : {});

// Coupon entry for the cart. The server checks the coupon again when the order is placed.
export default function CouponBox({ subtotal, applied, onApply, onRemove, compact = false }) {
  const [code, setCode] = useState('');
  const [showOffers, setShowOffers] = useState(!compact);
  const [error, setError] = useState('');
  const current = applied ? checkCoupon(applied, subtotal) : null;

  function apply(value) {
    const result = checkCoupon(value, subtotal);
    if (result.error) { setError(result.error); return; }
    setError(''); setCode('');
    onApply(result.coupon.code);
  }

  return (
    <div className={'coupon-box' + (compact ? ' compact' : '')}>
      <h3><TicketPercent size={16} /> Offers & coupons</h3>
      {applied ? (
        <div className="coupon-applied" role="status">
          <div>
            <b>{applied} applied</b>
            {current?.error
              ? <span className="coupon-error">{current.error}</span>
              : <span>{current?.freeDelivery ? 'Delivery fee waived' : `You save ${money(current?.discount)}`}</span>}
          </div>
          <button type="button" onClick={() => { onRemove(); setError(''); }} aria-label={`Remove coupon ${applied}`}><X size={14} /> Remove</button>
        </div>
      ) : (
        <form className="coupon-form" onSubmit={(e) => { e.preventDefault(); apply(code); }} noValidate>
          <input value={code} onChange={(e) => { setCode(e.target.value); setError(''); }} placeholder="Enter coupon code" maxLength={20} aria-label="Coupon code" aria-invalid={Boolean(error)} />
          <button type="submit" disabled={!code.trim()}>Apply</button>
        </form>
      )}
      {error && <p className="coupon-error" role="alert">{error}</p>}
      {!applied && compact && <button type="button" className="link-btn coupon-toggle" onClick={() => setShowOffers((v) => !v)} aria-expanded={showOffers}>{showOffers ? 'Hide offers' : `View ${COUPONS.length} offers`}</button>}
      {!applied && showOffers && (
        <ul className="coupon-list">
          {COUPONS.map((c) => {
            const short = Math.max(0, c.minOrder - subtotal);
            return (
              <li key={c.code}>
                <div><code>{c.code}</code><br />{c.description}{short > 0 && <><br /><em>Add {money(short)} more to unlock</em></>}</div>
                <button type="button" onClick={() => apply(c.code)} disabled={short > 0}>Apply</button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
