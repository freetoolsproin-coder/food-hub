import React, { useEffect, useState } from 'react';
import { Linking, Platform } from 'react-native';
import { PAPER_WIDTHS, testPrintHtml } from '../shared/receipt';
import { getPaperWidth, printReceipt, setPaperWidth } from './print';
import { Btn, Chips, Notice, Sheet, Txt } from './ui';

const service = 'https://play.google.com/store/apps/details?id=com.ngx.printerserviceappV2';

export default function PrinterSettings({ onClose }) {
  const [width, setWidth] = useState(null);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { getPaperWidth().then(setWidth); }, []);

  async function run(action, error) {
    setProblem('');
    try { await action(); } catch { setProblem(error); }
  }
  async function test() {
    setBusy(true);
    await run(() => printReceipt('FoodHub printer test', testPrintHtml(width), width), 'Could not open printing. Check your print service and try again.');
    setBusy(false);
  }

  return <Sheet title="NGX printer" onClose={onClose}>
    {Platform.OS === 'android' && <>
      <Txt>Pair your NGX Bluetooth printer, then install and enable NGX Printer Service.</Txt>
      <Btn kind="ghost" title="Bluetooth settings" onPress={() => run(() => Linking.sendIntent('android.settings.BLUETOOTH_SETTINGS'), 'Open Bluetooth in Android Settings.')} />
      <Btn kind="ghost" title="Get NGX Printer Service" onPress={() => run(() => Linking.openURL(service), 'Search for NGX Printer Service in Google Play.')} />
      <Btn kind="ghost" title="Android print settings" onPress={() => run(() => Linking.sendIntent('android.settings.ACTION_PRINT_SETTINGS'), 'Search for Printing in Android Settings.')} />
    </>}
    <Txt b style={{ marginTop: 12 }}>Paper width</Txt>
    {width !== null && <Chips list={PAPER_WIDTHS.map((size) => [size, `${size} mm`])} value={width} onChange={(size) => { setWidth(size); setPaperWidth(size); }} />}
    <Txt small>Choose your NGX printer and the matching paper size in the print dialog.</Txt>
    <Notice>{problem}</Notice>
    <Btn icon="print-outline" title="Print test" disabled={width === null} busy={busy} onPress={test} />
  </Sheet>;
}
