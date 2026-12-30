// The Razorpay payment window inside the app. Card and UPI details go only to Razorpay.
import React, { useRef } from 'react';
import { Linking, Modal } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { LIVE_URL } from './api';
import { checkoutFor } from '../shared/payment';

export default function Checkout({ payment, user, onDone, onFail, method }) {
  const answered = useRef(false);
  const answer = (work) => { if (!answered.current) { answered.current = true; work(); } };
  const options = JSON.stringify({ key: payment.key, order_id: payment.gatewayOrderId, amount: Math.round(payment.amount * 100), currency: 'INR', name: payment.name, prefill: { name: user.name, contact: `+91${user.mobile}`, email: user.email || undefined }, theme: { color: '#8f1d30' }, webview_intent: true, ...(method ? { config: checkoutFor[method] } : {}) }).replace(/</g, '\\u003c');
  const html = `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body><script src="https://checkout.razorpay.com/v1/checkout.js" onerror="say({fail:'The payment window could not open. Check your internet.'})"></script><script>
    function say(x){window.ReactNativeWebView.postMessage(JSON.stringify(x))}
    if(window.Razorpay){var o=${options};o.handler=function(r){say({ok:r})};o.modal={ondismiss:function(){say({fail:'Checkout closed'})}};new Razorpay(o).open()}</script></body>`;
  const hear = (e) => { let x; try { x = JSON.parse(e.nativeEvent.data); } catch { return; } if (x.ok) answer(() => onDone({ gatewayPaymentId: x.ok.razorpay_payment_id, signature: x.ok.razorpay_signature })); else if (x.fail) answer(() => onFail(new Error(x.fail))); };
  // UPI links (upi://, tez://, phonepe://) open the payment app; the web view cannot.
  const allow = ({ url }) => { if (/^(https?|about|data|blob):/i.test(url)) return true; if (/^(upi|tez|gpay|phonepe|paytmmp|credpay|bhim|intent):/i.test(url)) Linking.openURL(url).catch(() => {}); return false; };
  return <Modal animationType="slide" onRequestClose={() => answer(() => onFail(new Error('Checkout closed')))}><SafeAreaView style={{ flex: 1, backgroundColor: '#fff' }}><WebView source={{ html, baseUrl: LIVE_URL }} originWhitelist={['*']} onMessage={hear} onShouldStartLoadWithRequest={allow} setSupportMultipleWindows={false} /></SafeAreaView></Modal>;
}
