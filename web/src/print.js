import { printPaperWidth, receiptDocument } from '../../shared/receipt.js';
import { runStaffAction } from './staff-device.js';

const key = 'fh-printer-paper-width';
let paperWidth = 80;

export function getPaperWidth() {
  try { return printPaperWidth(localStorage.getItem(key) ?? paperWidth); } catch { return paperWidth; }
}

export function setPaperWidth(value) {
  paperWidth = printPaperWidth(value);
  try { localStorage.setItem(key, String(paperWidth)); } catch { /* Keep the selection for this tab. */ }
}

export function printReceipt(title, html) {
  const documentHtml = receiptDocument(title, html, getPaperWidth());
  if (runStaffAction('print', { title, data: documentHtml })) return;
  document.getElementById('print-frame')?.remove();
  const frame = Object.assign(document.createElement('iframe'), { id: 'print-frame', title, srcdoc: documentHtml });
  frame.setAttribute('aria-hidden', 'true');
  frame.tabIndex = -1;
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  frame.addEventListener('load', () => {
    const printWindow = frame.contentWindow;
    if (!printWindow) return;
    printWindow.addEventListener('afterprint', () => frame.remove(), { once: true });
    printWindow.print();
  }, { once: true });
  document.body.append(frame);
}
