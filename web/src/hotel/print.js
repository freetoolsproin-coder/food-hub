// Prints the customer bill (80 mm roll) or the kitchen slip in a hidden frame, so the
// billing screen never flashes or loses its place.
import { lineDetail, dayTime } from '../ui.jsx';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const rs = (n) => Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function show(html) {
  document.getElementById('print-frame')?.remove();
  const frame = Object.assign(document.createElement('iframe'), { id: 'print-frame', title: 'Print' });
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.append(frame);
  const doc = frame.contentDocument;
  doc.open();
  doc.write(`<!doctype html><meta charset="utf-8"><title>Bill</title><style>
    @page{size:80mm auto;margin:3mm}*{box-sizing:border-box}body{font:12px/1.35 Arial,sans-serif;color:#000;margin:0;width:72mm}
    h1{font-size:17px;margin:0;text-align:center}p{margin:2px 0}.c{text-align:center}.b{font-weight:700}hr{border:0;border-top:1px dashed #000;margin:6px 0}
    table{width:100%;border-collapse:collapse;font-size:inherit}td,th{padding:2px 0;text-align:left;vertical-align:top}.r{text-align:right;padding-left:7px;white-space:nowrap}small{font-size:11px;display:block}
    .sum p{display:flex;justify-content:space-between}.total{font-size:17px;font-weight:700}.token{font-size:26px;font-weight:700;text-align:center;margin:4px 0}.kot td{font-size:15px;font-weight:700;padding:4px 0}.kot small{font-size:13px}.req{border:2px solid #000;padding:5px;margin-top:6px;font-weight:700;font-size:14px}</style>${html}`);
  doc.close();
  setTimeout(() => { frame.contentWindow.focus(); frame.contentWindow.print(); }, 60);
}

export function billHtml(o, hotel) {
  const row = (label, value) => `<p><span>${esc(label)}</span><span>${value}</span></p>`;
  return `<h1>${esc(hotel.name)}</h1>
    ${hotel.address ? `<p class="c">${esc(hotel.address)}</p>` : ''}${hotel.phone ? `<p class="c">Ph: ${esc(hotel.phone)}</p>` : ''}
    ${hotel.gstin ? `<p class="c">GSTIN: ${esc(hotel.gstin)}</p>` : ''}${hotel.fssai ? `<p class="c">FSSAI: ${esc(hotel.fssai)}</p>` : ''}
    <hr>${o.voided || o.status === 'Cancelled' ? '<p class="c b">CANCELLED</p>' : ''}
    <p class="b">${o.gstRate ? 'Tax invoice' : 'Bill'} ${esc(o.billNo || 'not numbered yet')}</p>
    <p>${esc(dayTime(o.createdAt))}</p><p>Token ${esc(o.token)}, ${esc(o.type)}${o.table ? ` table ${esc(o.table)}` : ''}</p>
    ${o.customer || o.mobile ? `<p>${esc([o.customer, o.mobile].filter(Boolean).join(', '))}</p>` : ''}${o.address ? `<p>${esc(o.address)}</p>` : ''}
    <hr><table><tr><th>Item</th><th class="r">Qty</th><th class="r">Rate</th><th class="r">Amount</th></tr>
    ${o.items.map((i) => `<tr><td>${esc(i.name)}${lineDetail(i) ? `<small>${esc(lineDetail(i))}</small>` : ''}</td><td class="r">${i.qty}</td><td class="r">${rs(i.price)}</td><td class="r">${rs(i.price * i.qty)}</td></tr>`).join('')}</table>
    <hr><div class="sum">${row('Item total', rs(o.subtotal))}${o.discount ? row(`Discount${o.coupon ? ` (${o.coupon})` : ''}`, `-${rs(o.discount)}`) : ''}
    ${o.gstRate ? row('Taxable value', rs(o.taxable)) + row(`CGST ${o.gstRate / 2}%`, rs(o.cgst)) + row(`SGST ${o.gstRate / 2}%`, rs(o.sgst)) : ''}
    ${o.delivery ? row('Delivery', rs(o.delivery)) : ''}${o.roundOff ? row('Round off', rs(o.roundOff)) : ''}
    <p class="total"><span>Total</span><span>₹${rs(o.total)}</span></p>
    ${(o.payments || []).map((p) => row(`Paid by ${p.mode}`, rs(p.amount))).join('')}${o.change ? row('Cash given', rs(o.cashReceived)) + row('Change', rs(o.change)) : ''}</div>
    <hr><p class="c">${esc(hotel.billFooter)}</p>`;
}
export const printBill = (order, hotel) => show(billHtml(order, hotel));
export const printKitchen = (o) => show(`<p class="c b">KITCHEN</p><p class="token">${esc(o.token)}</p>
  <p class="c b">${esc(o.type)}${o.table ? ` table ${esc(o.table)}` : ''}${o.channel === 'online' ? ' (online)' : ''}</p><p class="c">${esc(dayTime(o.createdAt))}</p>
  ${o.scheduledFor ? `<p class="c b">For ${esc(dayTime(o.scheduledFor))}</p>` : ''}<hr>
  <table class="kot">${o.items.map((i) => `<tr><td style="width:34px">${i.qty} x</td><td>${esc(i.name)}${lineDetail(i) ? `<small>${esc(lineDetail(i))}</small>` : ''}</td></tr>`).join('')}</table>
  ${o.requests?.length || o.note ? `<div class="req">${esc([...(o.requests || []), o.note].filter(Boolean).join(', '))}</div>` : ''}`);
