import React, { useState } from 'react';
import { MessageCircle, Printer } from 'lucide-react';
import { Dialog, Empty, Notice, RangePicker, dayTime, lineDetail, money, today, useLoad, Rows } from '../ui.jsx';
import { printBill, printKitchen } from './print.js';
import { ReasonDialog } from './OnlineOrders.jsx';

const cancelled = (o) => o.voided || o.status === 'Cancelled';
export default function Bills({ call, hotel, refresh, toast }) {
  const [range, setRange] = useState({ from: today(), to: today() });
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const [busy, setBusy] = useState(false);
  const list = useLoad(() => call(`/bills?from=${range.from}&to=${range.to}&q=${encodeURIComponent(q)}`), [call, range, q], 30000);
  async function cancel(reason, refundTo) {
    setBusy(true);
    try { setOpen(await call(`/bills/${open.id}/cancel`, { body: { reason, refundTo } })); setCancelling(false); toast.show('Bill cancelled'); list.reload(); refresh(); } catch (e) { toast.fail(e); } finally { setBusy(false); }
  }
  const share = (o) => `https://wa.me/91${o.mobile}?text=${encodeURIComponent(`${hotel.name}\nBill ${o.billNo}\n${o.items.map((i) => `${i.qty} x ${i.name}  ₹${i.price * i.qty}`).join('\n')}\nTotal ₹${o.total}\n${hotel.billFooter}`)}`;
  return (
    <>
      <header className="page-head"><h1>Past bills</h1></header>
      <div className="filters"><RangePicker range={range} onChange={setRange} /><input type="search" placeholder="Bill number, token, name or mobile" aria-label="Search bills" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <Notice>{list.error}</Notice>
      {list.data && !list.data.bills.length ? <Empty title="No bills found">Try other dates or clear the search.</Empty> : <Rows><table className="table click"><thead><tr><th>Bill</th><th>Time</th><th>Type</th><th>Items</th><th>Paid by</th><th className="n">Total</th></tr></thead>
        <tbody>{list.data?.bills.map((o) => <tr key={o.id} className={cancelled(o) ? 'void' : ''} onClick={() => setOpen(o)}><td><button className="text">{o.billNo || `Token ${o.token}`}</button></td><td>{dayTime(o.createdAt)}</td><td>{o.type}{o.table ? `, table ${o.table}` : ''}</td><td className="clip">{o.items.map((i) => `${i.qty} ${i.name}`).join(', ')}</td><td>{cancelled(o) ? 'Cancelled' : (o.payments || []).map((p) => p.mode).join(' + ') || o.status}</td><td className="n">{money(o.total)}</td></tr>)}</tbody></table></Rows>}
      {list.data?.total > 300 && <p className="tip">Showing the latest 300 of {list.data.total}. Choose fewer days to see the rest.</p>}
      {open && !cancelling && <Dialog title={open.billNo || `Token ${open.token}`} onClose={() => setOpen(null)}>
        {cancelled(open) && <Notice>Cancelled: {open.voided?.reason || open.cancelReason}{open.voided ? ` (${open.voided.by}, ${dayTime(open.voided.at)})` : ''}</Notice>}
        <p>{dayTime(open.createdAt)}, {open.type}{open.table ? `, table ${open.table}` : ''}, token {open.token}<br />{[open.customer, open.mobile].filter(Boolean).join(', ')}</p>
        <table className="table"><tbody>{open.items.map((i, n) => <tr key={n}><td>{i.qty}</td><td>{i.name}{lineDetail(i) && <small>{lineDetail(i)}</small>}</td><td className="n">{money(i.price * i.qty)}</td></tr>)}</tbody></table>
        <div className="sum">{open.discount > 0 && <p><span>Discount {open.discountReason || open.coupon}</span><b>−{money(open.discount)}</b></p>}{open.tax > 0 && <p><span>GST {open.gstRate}%</span><b>{money(open.tax)}</b></p>}{open.delivery > 0 && <p><span>Delivery</span><b>{money(open.delivery)}</b></p>}<p className="grand"><span>Total</span><b>{money(open.total)}</b></p></div>
        <div className="row"><button className="btn ghost" onClick={() => printBill(open, hotel)}><Printer size={16} /> Bill</button><button className="btn ghost" onClick={() => printKitchen(open)}><Printer size={16} /> Kitchen slip</button>{open.mobile && open.billNo && <a className="btn ghost" href={share(open)} target="_blank" rel="noreferrer"><MessageCircle size={16} /> WhatsApp</a>}</div>
        {open.channel === 'counter' && !open.voided && <button className="text danger" onClick={() => setCancelling(true)}>Cancel this bill</button>}
      </Dialog>}
      {cancelling && <ReasonDialog title={`Cancel ${open.billNo}?`} options={['Wrong items', 'Wrong table', 'Customer left', 'Billed twice']} text="The bill stays in the records marked as cancelled. Counted items go back into stock. If you give cash back, it goes out of the drawer as a refund." action="Cancel bill" busy={busy} refund={open.mobile && hotel.acceptsWallet ? [['source', 'The way it was paid (cash from the drawer, UPI or card)'], ['wallet', 'Customer’s wallet']] : null} onClose={() => setCancelling(false)} onSave={cancel} />}
    </>
  );
}
