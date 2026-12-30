import React, { useState } from 'react';
import { Printer } from 'lucide-react';
import { PAPER_WIDTHS, testPrintHtml } from '../../shared/receipt.js';
import { getPaperWidth, printReceipt, setPaperWidth } from './print.js';
import { Dialog, Field } from './ui.jsx';

export default function PrinterSettings({ onClose }) {
  const [width, setWidth] = useState(getPaperWidth);
  function selectWidth(event) {
    const next = Number(event.target.value);
    setPaperWidth(next);
    setWidth(next);
  }
  return <Dialog title="NGX printer" onClose={onClose}>
    <Field label="Paper width" hint="Saved in this browser. Match the roll in your printer.">
      <select value={width} onChange={selectWidth}>{PAPER_WIDTHS.map((size) => <option key={size} value={size}>{size} mm</option>)}</select>
    </Field>
    <ol>
      <li>On Windows, install your <a href="https://www.ngxtechnologies.com/downloads" target="_blank" rel="noreferrer">NGX driver</a> and add the USB or LAN printer in Printers &amp; scanners.</li>
      <li>On Android, pair the Bluetooth printer and enable <a href="https://play.google.com/store/apps/details?id=com.ngx.printerserviceappV2" target="_blank" rel="noreferrer">NGX Printer Service</a> in system print settings.</li>
      <li>Open a test print, select your NGX printer, and set the same paper width in its print options.</li>
    </ol>
    <button type="button" className="btn full" onClick={() => printReceipt('FoodHub printer test', testPrintHtml(width))}><Printer size={18} /> Print test</button>
  </Dialog>;
}
