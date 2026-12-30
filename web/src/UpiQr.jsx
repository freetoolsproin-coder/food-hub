import React, { useState } from 'react';
import { QrCode } from 'lucide-react';
import { loadUpiQr } from '../../shared/payment.js';
import { apiRequest } from './auth.js';
import { Notice, money, useLoad } from './ui.jsx';

export default function UpiQr({ hotel, amount }) {
  if (!hotel.upiId || !Number.isFinite(amount) || amount <= 0) return null;
  return <PaymentCode key={`${hotel.id}/${hotel.upiId}/${amount}`} hotelId={hotel.id} amount={amount} />;
}

function PaymentCode({ hotelId, amount }) {
  const [show, setShow] = useState(false);
  return show ? <CodeImage hotelId={hotelId} amount={amount} /> : <button type="button" className="btn ghost sm" onClick={() => setShow(true)}><QrCode size={16} /> Show UPI QR</button>;
}

function CodeImage({ hotelId, amount }) {
  const code = useLoad(() => loadUpiQr(apiRequest, hotelId, amount), [hotelId, amount]);
  if (code.error) return <><Notice>{code.error}</Notice><button type="button" className="text" onClick={code.reload}>Retry QR</button></>;
  if (!code.data) return <Notice kind="info">Loading UPI QR…</Notice>;
  return <figure className="upi-qr"><img width="200" height="200" src={code.data.image} alt={`Scan to pay ${money(code.data.amount)} to ${code.data.upiId}`} /><figcaption>Scan with a UPI app and verify {code.data.upiId} and {money(code.data.amount)}.</figcaption></figure>;
}
