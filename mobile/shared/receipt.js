// Receipt content shared between browser and native system printing.
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
const rs = (amount) => Number(amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const inr = (amount) => `₹${rs(amount)}`;
const stamp = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const dayTime = (value) => {
  const date = new Date(value);
  return value && Number.isFinite(date.getTime()) ? stamp.format(date) : '';
};
const lineDetail = (item) => [...(item.addons || []).map((addon) => addon.name), item.spice && `${item.spice} spice`, item.note].filter(Boolean).join(', ');
const itemLabel = (item) => {
  const detail = lineDetail(item);
  return `${esc(item.name)}${detail ? `<small>${esc(detail)}</small>` : ''}`;
};
const row = (label, value) => `<p><span>${esc(label)}</span><span>${esc(value)}</span></p>`;

export const PAPER_WIDTHS = [58, 80];
export const printPaperWidth = (width) => Number(width) === 58 ? 58 : 80;

export function receiptDocument(title, html, width) {
  const roll = printPaperWidth(width);
  // Leave room for the printer's non-printable edges. The roll size itself is set in the print dialog.
  const contentWidth = roll === 58 ? 48 : 72;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${esc(title)}</title><style>
    @page{margin:2mm}*{box-sizing:border-box}body{font:12px/1.35 Arial,sans-serif;color:#000;margin:0;width:100%;max-width:${contentWidth}mm;overflow-wrap:anywhere}
    h1{font-size:17px;margin:0;text-align:center}p{margin:2px 0}.c{text-align:center}.b{font-weight:700}hr{border:0;border-top:1px dashed #000;margin:6px 0}
    table{width:100%;border-collapse:collapse;font-size:inherit}td,th{padding:2px 0;text-align:left;vertical-align:top}.r{text-align:right;padding-left:4px;white-space:nowrap}small{font-size:11px;display:block}
    .sum p{display:flex;justify-content:space-between;gap:5px}.sum p span:last-child{white-space:nowrap}.total{font-size:16px;font-weight:700}.token{font-size:26px;font-weight:700;text-align:center;margin:4px 0}.kot td{font-size:15px;font-weight:700;padding:4px 0}.kot small{font-size:13px}.req{border:2px solid #000;padding:5px;margin-top:6px;font-weight:700}tr{break-inside:avoid}
    </style></head><body>${html}</body></html>`;
}

export function testPrintHtml(width) {
  return `<h1>FoodHub printer test</h1><p class="c">NGX · ${printPaperWidth(width)} mm roll</p><hr>
    <table><thead><tr><th>Sample item</th><th class="r">Qty</th><th class="r">Amount</th></tr></thead>
    <tbody><tr><td>Masala Dosa</td><td class="r">2</td><td class="r">${inr(100)}</td></tr></tbody></table>
    <hr><div class="sum total">${row('Test total', inr(100))}</div><p class="c">Test print · No payment</p>`;
}

export function orderReceiptHtml(order) {
  const cancelled = order.status === 'Cancelled';
  const isReceipt = !cancelled && order.due === 0;
  const title = isReceipt ? 'Payment receipt' : 'Order summary';
  const requests = [...(order.requests || []), order.note].filter(Boolean).join(', ');
  return `<h1>${esc(order.hotelName || 'FoodHub')}</h1><p class="c b">${title}</p><hr>
    <p>Token ${esc(order.token)} · ${esc(order.type)}</p><p>${esc(dayTime(order.createdAt))}</p><p>Status: ${esc(order.status)}</p>
    <table><thead><tr><th>Item</th><th class="r">Qty</th><th class="r">Amount</th></tr></thead><tbody>
    ${order.items.map((item) => `<tr><td>${itemLabel(item)}</td><td class="r">${esc(item.qty)}</td><td class="r">${rs(item.price * item.qty)}</td></tr>`).join('')}</tbody></table>
    ${requests ? `<p>${esc(requests)}</p>` : ''}<hr>
    <div class="sum">${row('Items', inr(order.subtotal))}${order.discount ? row(`Coupon ${order.coupon || ''}`.trim(), `−${inr(order.discount)}`) : ''}
    ${order.type === 'Delivery' ? row('Delivery', order.delivery ? inr(order.delivery) : 'Free') : ''}
    ${order.gstRate ? row('Taxable value', inr(order.taxable)) + row('CGST', inr(order.cgst)) + row('SGST', inr(order.sgst)) : ''}
    ${order.roundOff ? row('Round off', inr(order.roundOff)) : ''}
    <div class="total">${row('Total', inr(order.total))}</div>
    ${(order.paid || []).map((payment) => row(`Paid by ${payment.mode}`, inr(payment.amount))).join('')}
    ${order.due > 0 && !cancelled ? row('Amount due', inr(order.due)) : ''}</div>`;
}

export function salesSummaryHtml(name, report) {
  const { totals, payments } = report;
  return `<h1>${esc(name)}</h1><p class="c b">Sales summary</p><p class="c">${esc(report.from)} to ${esc(report.to)}</p><hr>
    <div class="sum"><div class="total">${row('Sales', inr(totals.sales))}</div>${row('Bills', totals.bills)}${row('Items sold', totals.itemsSold)}
    ${row('Discounts', inr(totals.discount))}${row('GST', inr(totals.tax))}${row('Cancelled bills', totals.cancelled)}
    ${payments.length ? `<hr><p class="b">Payments</p>${payments.map((payment) => row(payment.name, inr(payment.amount))).join('')}` : ''}</div>`;
}

export function billHtml(o, hotel) {
  return `<h1>${esc(hotel.name)}</h1>
    ${hotel.address ? `<p class="c">${esc(hotel.address)}</p>` : ''}${hotel.phone ? `<p class="c">Ph: ${esc(hotel.phone)}</p>` : ''}
    ${hotel.gstin ? `<p class="c">GSTIN: ${esc(hotel.gstin)}</p>` : ''}${hotel.fssai ? `<p class="c">FSSAI: ${esc(hotel.fssai)}</p>` : ''}
    <hr>${o.voided || o.status === 'Cancelled' ? '<p class="c b">CANCELLED</p>' : ''}
    <p class="b">${o.gstRate ? 'Tax invoice' : 'Bill'} ${esc(o.billNo || 'not numbered yet')}</p>
    <p>${esc(dayTime(o.createdAt))}</p><p>Token ${esc(o.token)}, ${esc(o.type)}${o.table ? ` table ${esc(o.table)}` : ''}</p>
    ${o.customer || o.mobile ? `<p>${esc([o.customer, o.mobile].filter(Boolean).join(', '))}</p>` : ''}${o.address ? `<p>${esc(o.address)}</p>` : ''}
    <hr><table><tr><th>Item</th><th class="r">Qty</th><th class="r">Rate</th><th class="r">Amount</th></tr>
    ${o.items.map((i) => `<tr><td>${itemLabel(i)}</td><td class="r">${esc(i.qty)}</td><td class="r">${rs(i.price)}</td><td class="r">${rs(i.price * i.qty)}</td></tr>`).join('')}</table>
    <hr><div class="sum">${row('Item total', rs(o.subtotal))}${o.discount ? row(`Discount${o.coupon ? ` (${o.coupon})` : ''}`, `-${rs(o.discount)}`) : ''}
    ${o.gstRate ? row('Taxable value', rs(o.taxable)) + row(`CGST ${o.gstRate / 2}%`, rs(o.cgst)) + row(`SGST ${o.gstRate / 2}%`, rs(o.sgst)) : ''}
    ${o.delivery ? row('Delivery', rs(o.delivery)) : ''}${o.roundOff ? row('Round off', rs(o.roundOff)) : ''}
    <p class="total"><span>Total</span><span>₹${rs(o.total)}</span></p>
    ${(o.payments || []).map((p) => row(`Paid by ${p.mode}`, rs(p.amount))).join('')}${o.change ? row('Cash given', rs(o.cashReceived)) + row('Change', rs(o.change)) : ''}</div>
    <hr><p class="c">${esc(hotel.billFooter)}</p>`;
}
export const kitchenHtml = (o) => `<p class="c b">KITCHEN</p><p class="token">${esc(o.token)}</p>
  <p class="c b">${esc(o.type)}${o.table ? ` table ${esc(o.table)}` : ''}${o.channel === 'online' ? ' (online)' : ''}</p><p class="c">${esc(dayTime(o.createdAt))}</p>
  ${o.scheduledFor ? `<p class="c b">For ${esc(dayTime(o.scheduledFor))}</p>` : ''}<hr>
  <table class="kot">${o.items.map((i) => `<tr><td style="width:34px">${esc(i.qty)} x</td><td>${itemLabel(i)}</td></tr>`).join('')}</table>
  ${o.requests?.length || o.note ? `<div class="req">${esc([...(o.requests || []), o.note].filter(Boolean).join(', '))}</div>` : ''}`;
