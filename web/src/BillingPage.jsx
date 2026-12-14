import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Minus, Pause, Plus, Printer, RotateCcw, Search, SlidersHorizontal, Trash2, X } from 'lucide-react';
import SafeImage from './SafeImage.jsx';
import CouponBox from './CouponBox.jsx';

// Whole rupees as ₹249, paise as ₹39.90 (billing always shows paise, like a till receipt).
const money = (n) => '₹' + Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const HELD_KEY = 'fh-held-bills';
const readHeld = () => { try { return JSON.parse(localStorage.getItem(HELD_KEY) || '[]'); } catch { return []; } };

export default function BillingPage({ foods, lines, bill, coupon, onCoupon, onUpdateCart, onReplaceCart, onAddToCart, onOpenDish, onPay, onBack }) {
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState('All Items');
  const [held, setHeld] = useState(readHeld);
  const [confirmClear, setConfirmClear] = useState(false);
  const [flash, setFlash] = useState('');
  const searchRef = useRef(null);

  const count = lines.reduce((n, l) => n + l.qty, 0);
  const hasPopular = foods.some((f) => (f.rating || 0) >= 4.6 || f.tag);
  const tabs = useMemo(() => ['All Items', ...(hasPopular ? ['Popular'] : []), ...new Set(foods.map((f) => f.category))], [foods, hasPopular]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return foods
      .filter((f) => tab === 'All Items' || (tab === 'Popular' ? (f.rating || 0) >= 4.6 || f.tag : f.category === tab))
      .filter((f) => !q || `${f.name} ${f.category} ${(f.ingredients || []).join(' ')}`.toLowerCase().includes(q));
  }, [foods, tab, query]);
  const qtyOf = (id) => lines.filter((l) => l.food.id === id).reduce((n, l) => n + l.qty, 0);

  useEffect(() => { if (!flash) return undefined; const t = setTimeout(() => setFlash(''), 2500); return () => clearTimeout(t); }, [flash]);
  useEffect(() => { if (!confirmClear) return undefined; const t = setTimeout(() => setConfirmClear(false), 4000); return () => clearTimeout(t); }, [confirmClear]);
  // "/" jumps to the search box, like a till.
  useEffect(() => {
    const onKey = (e) => { if (e.key === '/' && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') { e.preventDefault(); searchRef.current?.focus(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  function addFirstMatch(e) {
    e.preventDefault();
    if (shown.length === 1 || (shown[0] && shown[0].name.toLowerCase() === query.trim().toLowerCase())) {
      onAddToCart(shown[0].id, {}, 1);
      setFlash(`Added ${shown[0].name}`);
      setQuery('');
    }
  }

  function saveHeld(next) { setHeld(next); localStorage.setItem(HELD_KEY, JSON.stringify(next)); }
  function hold() {
    if (!count) return;
    const cart = Object.fromEntries(lines.map((l) => [l.key, l.qty]));
    saveHeld([{ id: Date.now(), cart, coupon: bill.coupon || '', count, total: bill.total, savedAt: new Date().toISOString() }, ...held].slice(0, 10));
    onReplaceCart({});
    onCoupon('');
    setFlash('Bill put on hold');
  }
  function resume(entry) {
    if (count) saveHeld([{ id: Date.now(), cart: Object.fromEntries(lines.map((l) => [l.key, l.qty])), coupon: bill.coupon || '', count, total: bill.total, savedAt: new Date().toISOString() }, ...held.filter((h) => h.id !== entry.id)].slice(0, 10));
    else saveHeld(held.filter((h) => h.id !== entry.id));
    onReplaceCart(entry.cart);
    onCoupon(entry.coupon || '');
    setFlash(count ? 'Current bill held, previous bill resumed' : 'Bill resumed');
  }
  function clear() {
    if (!confirmClear) { setConfirmClear(true); return; }
    onReplaceCart({}); onCoupon(''); setConfirmClear(false); setFlash('Bill cleared');
  }

  const options = (l) => [...l.addonList.map((a) => a.name), l.spice ? `${l.spice} spice` : ''].filter(Boolean).join(', ');
  const now = new Date();

  return (
    <main className="billing-page">
      <header className="billing-bar">
        <button onClick={onBack} aria-label="Back to menu"><ArrowLeft size={20} /></button>
        <h1>Billing</h1>
        <span className="billing-count">{count} item{count === 1 ? '' : 's'}</span>
      </header>

      <div className="billing">
        {/* ---------- bill ---------- */}
        <section className="billing-left" aria-label="Current bill">
          <form className="billing-search" onSubmit={addFirstMatch} role="search">
            <Search size={18} />
            <input ref={searchRef} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search item  ( / )" aria-label="Search items" />
            <button type="button" onClick={() => { setQuery(''); searchRef.current?.focus(); }} aria-label="Clear search" disabled={!query}><X size={20} /></button>
          </form>

          <div className="billing-table-wrap">
            <table className="billing-table">
              <thead><tr><th>Item Name</th><th className="c">Qty</th><th className="r">Price</th><th className="r">Amount</th><th aria-label="Remove" /></tr></thead>
              <tbody>
                {lines.map((l) => (
                  <tr key={l.key}>
                    <td>
                      <button className="billing-item-name" onClick={() => onOpenDish(l.food.id)}>{l.food.name}</button>
                      {(options(l) || l.note) && <small>{options(l)}{options(l) && l.note ? ' · ' : ''}{l.note && <i>“{l.note}”</i>}</small>}
                    </td>
                    <td className="c">
                      <div className="billing-qty">
                        <button onClick={() => onUpdateCart(l.key, -1)} aria-label={`One less ${l.food.name}`}><Minus size={13} /></button>
                        <b>{l.qty}</b>
                        <button onClick={() => onUpdateCart(l.key, 1)} aria-label={`One more ${l.food.name}`}><Plus size={13} /></button>
                      </div>
                    </td>
                    <td className="r">{money(l.unit)}</td>
                    <td className="r"><b>{money(l.unit * l.qty)}</b></td>
                    <td className="c"><button className="billing-remove" onClick={() => onUpdateCart(l.key, -l.qty)} aria-label={`Remove ${l.food.name}`}><X size={16} /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!lines.length && <div className="billing-empty"><b>No items on this bill</b><span>Tap a dish on the right, or search and press Enter.</span></div>}
          </div>

          {held.length > 0 && (
            <div className="billing-held">
              <span>On hold:</span>
              {held.map((h) => (
                <button key={h.id} onClick={() => resume(h)} title={`Held at ${new Date(h.savedAt).toLocaleTimeString('en-IN')}`}>
                  <RotateCcw size={12} /> {h.count} item{h.count === 1 ? '' : 's'} · {money(h.total)}
                </button>
              ))}
            </div>
          )}

          <div className="billing-totals">
            {count > 0 && <CouponBox compact subtotal={bill.subtotal} applied={coupon} onApply={onCoupon} onRemove={() => onCoupon('')} />}
            <p><span>Sub Total</span><b>{money(bill.subtotal)}</b></p>
            <p className={bill.discount ? 'save' : ''}><span>Discount{bill.coupon && bill.discount ? ` (${bill.coupon})` : ''}</span><b>{bill.discount ? '− ' : ''}{money(bill.discount)}</b></p>
            <p className={bill.coupon && bill.delivery === 0 && count ? 'save' : ''}><span>Delivery fee</span><b>{bill.coupon && bill.delivery === 0 && count ? 'FREE' : money(bill.delivery)}</b></p>
            <p><span>Tax (5%)</span><b>{money(bill.tax)}</b></p>
          </div>
          <div className="billing-total"><span>Total</span><b>{money(bill.total)}</b></div>
        </section>

        {/* ---------- items ---------- */}
        <section className="billing-right" aria-label="Menu items">
          <div className="billing-tabs" role="tablist">
            {tabs.map((t) => <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{t}</button>)}
          </div>
          <div className="billing-grid">
            {shown.map((f) => {
              const n = qtyOf(f.id);
              const custom = (f.addons?.length || 0) > 0 || f.spiceOptions;
              return (
                <div className={'billing-tile' + (n ? ' in' : '')} key={f.id}>
                  <button className="billing-tile-add" onClick={() => { onAddToCart(f.id, {}, 1); setFlash(`Added ${f.name}`); }} aria-label={`Add ${f.name}, ${money(f.price)}`}>
                    <SafeImage src={f.image} alt="" loading="lazy" />
                    <span className="name"><span className={'dot ' + (f.veg ? 'veg' : 'nonveg')} />{f.name}</span>
                    <span className="price">{money(f.price)}</span>
                  </button>
                  {n > 0 && <span className="billing-badge" aria-label={`${n} on bill`}>{n}</span>}
                  {custom && <button className="billing-custom" onClick={() => onOpenDish(f.id)} title="Choose extras / spice" aria-label={`Customise ${f.name}`}><SlidersHorizontal size={13} /></button>}
                </div>
              );
            })}
            {!shown.length && <div className="billing-empty wide"><b>No items match “{query}”</b><span>Try another name or category.</span></div>}
          </div>

          <div className="billing-actions">
            <button className="hold" onClick={hold} disabled={!count}><Pause size={16} /> Hold</button>
            <button className="clear" onClick={clear} disabled={!count}><Trash2 size={16} /> {confirmClear ? 'Tap to confirm' : 'Clear'}</button>
            <button className="print" onClick={() => window.print()} disabled={!count}><Printer size={16} /> Print</button>
            <button className="pay" onClick={onPay} disabled={!count}>Pay {money(bill.total)}</button>
          </div>
        </section>
      </div>
      {flash && <div className="billing-flash" role="status">{flash}</div>}

      {/* Printed receipt (only visible when printing). */}
      <section className="receipt" aria-hidden="true">
        <h2>FoodHub</h2>
        <p className="muted">Bill · {now.toLocaleString('en-IN')}</p>
        <table>
          <thead><tr><th>Item</th><th>Qty</th><th>Price</th><th>Amount</th></tr></thead>
          <tbody>{lines.map((l) => <tr key={l.key}><td>{l.food.name}{options(l) && <small> ({options(l)})</small>}{l.note && <small> “{l.note}”</small>}</td><td>{l.qty}</td><td>{money(l.unit)}</td><td>{money(l.unit * l.qty)}</td></tr>)}</tbody>
        </table>
        <p><span>Sub Total</span><span>{money(bill.subtotal)}</span></p>
        {bill.discount > 0 && <p><span>Discount ({bill.coupon})</span><span>− {money(bill.discount)}</span></p>}
        <p><span>Delivery fee</span><span>{money(bill.delivery)}</span></p>
        <p><span>Tax (5%)</span><span>{money(bill.tax)}</span></p>
        <p className="grand"><span>Total</span><span>{money(bill.total)}</span></p>
        <p className="muted center">Thank you for ordering with FoodHub!</p>
      </section>
    </main>
  );
}
