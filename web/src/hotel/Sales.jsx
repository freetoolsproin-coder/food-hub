import React, { useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { Empty, Notice, RangePicker, csv, day, download, hourLabel, money, plural, today, useLoad } from '../ui.jsx';

import { salesSummaryHtml } from '../../../shared/receipt.js';
import { printReceipt } from '../print.js';

export default function Sales({ call, hotel }) {
  const [range, setRange] = useState({ from: today(), to: today() });
  const report = useLoad(() => call(`/report?from=${range.from}&to=${range.to}`), [call, range], 60000);
  return <><header className="page-head"><h1>Sales</h1></header><div className="filters"><RangePicker range={range} onChange={setRange} /></div><Notice>{report.error}</Notice>{report.data && <SalesView r={report.data} load={() => call(`/export?from=${range.from}&to=${range.to}`)} name={hotel.name} loading={report.loading || Boolean(report.error) || report.data.from !== range.from || report.data.to !== range.to} />}</>;
}

// Bars on one shared scale, each with its value shown, so nothing depends on hovering.
export function Bars({ rows, label }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return <ul className="bars" aria-label={label}>{rows.map((r) => <li key={r.name} title={`${r.name}: ${r.text}`}><span>{r.name}</span><i><b style={{ width: `${(r.value / max) * 100}%` }} /></i><em>{r.text}</em></li>)}</ul>;
}
export function Columns({ rows, label }) {
  const max = Math.max(1, ...rows.map((r) => r.amount));
  const top = rows.reduce((a, b) => (b.amount > a.amount ? b : a), rows[0]);
  const every = Math.ceil(rows.length / 12);
  return <div className="cols" role="img" aria-label={`${label}. Highest: ${top.name}, ${money(top.amount)}`}>{rows.map((r, i) => <div key={r.name} tabIndex={0}><span className="col-tip">{r.name}: {money(r.amount)}, {plural(r.bills, 'bill')}</span><i style={{ height: `${(r.amount / max) * 100}%` }}>{r === top && r.amount > 0 && <b>{money(r.amount)}</b>}</i><small>{i % every === 0 ? r.name : ''}</small></div>)}</div>;
}

// One row per bill, or one row per dish on each bill. Opens in Excel and Google Sheets.
const MODES = ['Cash', 'UPI', 'Card', 'Wallet', 'Online'];
const dateOf = (at) => new Date(Date.parse(at) + 19800000).toISOString();
const billRows = (list) => [['Date', 'Time', 'Bill no.', 'Token', 'Hotel', 'Order from', 'Type', 'Table', 'Customer', 'Mobile', 'Items', 'Item total', 'Discount', 'Coupon', 'Taxable value', 'GST %', 'CGST', 'SGST', 'Delivery', 'Round off', 'Total', ...MODES, 'Not collected', 'Status', 'Counts as sale', 'Cancel reason', 'Billed by'],
  ...list.map((o) => [dateOf(o.at).slice(0, 10), dateOf(o.at).slice(11, 16), o.billNo, o.token, o.hotel, o.channel === 'online' ? 'Online' : 'Counter', o.type, o.table, o.customer, o.mobile, o.items.map((i) => `${i.qty} x ${i.name}`).join(', '), o.subtotal, o.discount, o.coupon, o.taxable, o.gstRate, o.cgst, o.sgst, o.delivery, o.roundOff, o.total, ...MODES.map((m) => o.paid[m] || 0), o.due, o.status, o.sale ? 'Yes' : 'No', o.reason, o.billedBy])];
const itemRows = (list) => [['Date', 'Time', 'Bill no.', 'Token', 'Hotel', 'Type', 'Item no.', 'Item', 'Category', 'Quantity', 'Rate', 'Amount', 'Status', 'Counts as sale'],
  ...list.flatMap((o) => o.items.map((i) => [dateOf(o.at).slice(0, 10), dateOf(o.at).slice(11, 16), o.billNo, o.token, o.hotel, o.type, i.code, i.name, i.category, i.qty, i.price, i.amount, o.status, o.sale ? 'Yes' : 'No']))];

function DownloadBox({ r, load, saveItems }) {
  const [busy, setBusy] = useState(''); const [bad, setBad] = useState('');
  const get = async (kind) => { setBusy(kind); setBad(''); try { const list = await load(); download(`${kind} ${r.from} to ${r.to}.csv`, csv(kind === 'bills' ? billRows(list) : itemRows(list))); } catch (e) { setBad(e.message); } finally { setBusy(''); } };
  return <section className="panel2"><h2>Download as CSV</h2><p className="tip">For the dates chosen above. Opens in Excel and Google Sheets.</p>
    <div className="downloads">{[['bills', 'All bills', 'One row for each bill, with GST and how it was paid', () => get('bills')], ['bill items', 'Items on each bill', 'One row for each dish on each bill', () => get('bill items')], ...(saveItems ? [['totals', 'Item totals', 'How much of each dish was sold, by hour', saveItems]] : [])].map(([k, title, text, go]) => <button key={k} className="btn ghost" disabled={Boolean(busy)} onClick={go}><Download size={18} /><span><b>{busy === k ? 'Preparing…' : title}</b><small>{text}</small></span></button>)}</div><Notice>{bad}</Notice></section>;
}

export function SalesView({ r, name, load, loading }) {
  const [sort, setSort] = useState('qty');
  const [all, setAll] = useState(false);
  const t = r.totals; const p = r.previous;
  const diff = p.sales ? Math.round(((t.sales - p.sales) / p.sales) * 100) : null;
  const single = r.from === r.to;
  const used = r.hours.filter((h) => h.bills);
  const span = used.length ? r.hours.slice(used[0].hour, used.at(-1).hour + 1) : [];
  const items = [...r.items].sort((a, b) => b[sort] - a[sort]);
  const shown = all ? items : items.slice(0, 15);
  const heatMax = Math.max(1, ...shown.flatMap((i) => i.hours));
  const best = span.length ? span.reduce((a, b) => (b.amount > a.amount ? b : a)) : null;
  const bestTime = (i) => { const top = Math.max(...i.hours); return `${hourLabel(i.hours.indexOf(top))} to ${hourLabel((i.hours.indexOf(top) + 1) % 24)}`; };
  const saveItems = () => download(`item totals ${r.from} to ${r.to}.csv`, csv([[name, `${r.from} to ${r.to}`], ['Total sales', t.sales], ['Bills', t.bills], ['Discount', t.discount], ['Taxable value', t.taxable], ['CGST', t.cgst], ['SGST', t.sgst], [], ['No.', 'Item', 'Category', 'Quantity', 'Amount', 'Best hour', ...Array.from({ length: 24 }, (_, h) => hourLabel(h))], ...items.map((i) => [i.code, i.name, i.category, i.qty, i.amount, bestTime(i), ...i.hours])]));
  if (!t.bills) return <Empty title="No sales in these dates">{t.cancelled ? `${plural(t.cancelled, 'bill')} cancelled.` : 'Bills appear here as soon as they are saved.'}{t.cancelled > 0 && <DownloadBox r={r} load={load} />}</Empty>;
  return (
    <div className="sales">
      <button type="button" className="btn ghost" disabled={loading} onClick={() => printReceipt('Sales summary', salesSummaryHtml(name, r))}><Printer size={18} /> Print sales summary</button>
      <dl className="figures">
        <div className="main"><dt>Sales</dt><dd>{money(t.sales)}</dd><small>{diff === null ? 'No earlier sales to compare' : diff === 0 ? 'Same as the period before' : `${Math.abs(diff)}% ${diff > 0 ? 'more' : 'less'} than the ${single ? 'day' : 'period'} before`}</small></div>
        <div><dt>Bills</dt><dd>{t.bills}</dd><small>{money(t.average)} each on average</small></div>
        <div><dt>Items sold</dt><dd>{t.itemsSold}</dd><small>{best && `Busiest ${hourLabel(best.hour)} to ${hourLabel((best.hour + 1) % 24)}`}</small></div>
        <div><dt>Discounts</dt><dd>{money(t.discount)}</dd><small>{t.tax ? `GST collected ${money(t.tax)}` : 'No GST charged'}</small></div>
        <div><dt>Cancelled</dt><dd>{t.cancelled}</dd><small>{money(t.cancelledAmount)}</small></div>
      </dl>
      <DownloadBox r={r} load={load} saveItems={saveItems} />
      <section className="panel2"><h2>Sales by hour</h2><Columns label="Sales by hour" rows={span.map((h) => ({ ...h, name: hourLabel(h.hour) }))} /></section>
      {!single && <section className="panel2"><h2>Sales by day</h2><Columns label="Sales by day" rows={r.days.map((d) => ({ ...d, name: day(d.date) }))} /></section>}
      <section className="panel2">
        <div className="panel-head"><h2>What sells, and when</h2><div className="seg" role="group" aria-label="Sort items by"><button aria-pressed={sort === 'qty'} onClick={() => setSort('qty')}>By quantity</button><button aria-pressed={sort === 'amount'} onClick={() => setSort('amount')}>By amount</button></div></div>
        <p className="tip">Each box is the quantity sold in that hour. Darker means more.</p>
        <div className="scroll"><table className="heat"><thead><tr><th>Item</th><th className="n">Qty</th><th className="n">Amount</th>{span.map((h) => <th key={h.hour}>{hourLabel(h.hour)}</th>)}</tr></thead>
          <tbody>{shown.map((i) => <tr key={i.id}><th scope="row">{i.name}</th><td className="n"><b>{i.qty}</b></td><td className="n">{money(i.amount)}</td>{span.map((h) => { const n = i.hours[h.hour]; const k = n / heatMax; return <td key={h.hour} className="cell" title={`${i.name}, ${hourLabel(h.hour)}: ${n} sold`} style={n ? { '--k': (k > 0.66 ? 0.6 + k * 0.4 : 0.1 + k * 0.65).toFixed(2), color: k > 0.66 ? '#fff' : 'var(--ink)' } : undefined}>{n || ''}</td>; })}</tr>)}</tbody></table></div>
        {items.length > 15 && <button className="text" onClick={() => setAll(!all)}>{all ? 'Show top 15' : `Show all ${items.length} items`}</button>}
      </section>
      <div className="grid3">
        <section className="panel2"><h2>Paid by</h2><Bars label="Payments" rows={r.payments.map((x) => ({ name: x.name, value: x.amount, text: money(x.amount) }))} /></section>
        <section className="panel2"><h2>Order type</h2><Bars label="Order types" rows={r.types.map((x) => ({ name: x.name, value: x.amount, text: money(x.amount) }))} /></section>
        <section className="panel2"><h2>Billed by</h2><Bars label="Staff" rows={r.staff.map((x) => ({ name: x.name, value: x.amount, text: money(x.amount) }))} /></section>
      </div>
      {r.unsold.length > 0 && <section className="panel2"><h2>Not sold in these dates ({r.unsold.length})</h2><p className="unsold">{r.unsold.map((i) => i.name).join(', ')}</p></section>}
    </div>
  );
}
