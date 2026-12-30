// A QR code for the hotel's own UPI ID, shown when asked for.
import React, { useState } from 'react';
import { Image, View } from 'react-native';
import { loadUpiQr } from '../shared/payment';
import { request } from './api';
import { Btn, Notice, Txt, money } from './ui';

export default function ManualQr({ hotelId, amount }) {
  const [qr, setQr] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function show() {
    setBusy(true);
    setError('');
    try { setQr(await loadUpiQr(request, hotelId, amount)); }
    catch (problem) { setError(problem.message); }
    finally { setBusy(false); }
  }
  return qr ? <View style={{ alignItems: 'center', paddingVertical: 12 }}>
    <Image source={{ uri: qr.image }} style={{ width: 200, height: 200 }} accessibilityLabel={`Scan to pay ${money(qr.amount)} to ${qr.upiId}`} />
    <Txt small center>Scan with a UPI app and verify {qr.upiId} and {money(qr.amount)}.</Txt>
  </View> : <><Btn kind="ghost" title="Show UPI QR" busy={busy} onPress={show} /><Notice>{error}</Notice></>;
}
