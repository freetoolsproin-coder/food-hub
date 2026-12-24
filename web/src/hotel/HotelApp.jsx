import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Banknote, BarChart3, Bell, Boxes, LogOut, Receipt, ReceiptText, Settings, UtensilsCrossed } from 'lucide-react';
import { Dialog, Notice, go, useLoad, useToast } from '../ui.jsx';
import { ChangePin } from '../LoginPage.jsx';
import Billing from './Billing.jsx';
import OnlineOrders from './OnlineOrders.jsx';
import Bills from './Bills.jsx';
import Sales from './Sales.jsx';
import Cash from './Cash.jsx';
import Stock from './Stock.jsx';
import MenuPage from './MenuPage.jsx';
import HotelSettings from './HotelSettings.jsx';

const pages = [
  ['billing', 'Billing', Receipt, Billing], ['orders', 'Online orders', Bell, OnlineOrders], ['bills', 'Past bills', ReceiptText, Bills], ['sales', 'Sales', BarChart3, Sales],
  ['cash', 'Cash', Banknote, Cash], ['stock', 'Stock', Boxes, Stock], ['menu', 'Menu', UtensilsCrossed, MenuPage], ['settings', 'Settings', Settings, HotelSettings],
];

// Two short beeps when a new online order arrives.
let audio;
function ring() {
  try {
    audio ||= new AudioContext();
    audio.resume();
    [0, 0.25, 0.5].forEach((at) => { const o = audio.createOscillator(); const g = audio.createGain(); o.frequency.value = 880; g.gain.value = 0.25; o.connect(g).connect(audio.destination); o.start(audio.currentTime + at); o.stop(audio.currentTime + at + 0.15); });
  } catch { /* sound is blocked until the page is tapped once; the red badge still shows */ }
}

export default function HotelApp({ session, path, base, hotelId, asAdmin }) {
  const page = pages.find(([id]) => id === path[0]) || pages[0];
  const toast = useToast();
  const [account, setAccount] = useState(false);
  const call = useMemo(() => (url, options) => session.call(`/hotel${url}`, { ...options, hotelId }), [session.call, hotelId]);
  const info = useLoad(() => call('/info'), [call], 8000);
  const waiting = info.data?.newOrders || 0;
  const before = useRef(0);
  useEffect(() => {
    if (waiting > before.current) ring();
    before.current = waiting;
    document.title = `${waiting ? `(${waiting}) ` : ''}${info.data?.hotel.name || 'Hotel'}`;
  }, [waiting, info.data?.hotel.name]);
  useEffect(() => {
    if (!waiting) return undefined;
    const t = setInterval(ring, 20000); // keeps ringing until someone accepts or rejects
    return () => clearInterval(t);
  }, [waiting > 0]);

  const Page = page[3];
  return (
    <div className="console">
      <aside className="side">
        <div className="side-name"><b>{info.data?.hotel.name || session.user.hotelName || 'Hotel'}</b><span>{asAdmin ? 'Opened by super admin' : session.user.name}</span></div>
        <nav aria-label="Hotel pages">{pages.map(([id, label, Icon]) => (
          <a key={id} href={`#/${base}/${id}`} aria-current={page[0] === id ? 'page' : undefined}><Icon size={19} /><span>{label}</span>{id === 'orders' && waiting > 0 && <em aria-label={`${waiting} new`}>{waiting}</em>}</a>))}</nav>
        <div className="side-foot">
          {asAdmin ? <button onClick={() => go('admin/hotels')}><LogOut size={17} /><span>Back to super admin</span></button> : <>
            <button onClick={() => setAccount(true)}><Settings size={17} /><span>Change password</span></button>
            <button onClick={() => session.signOut()}><LogOut size={17} /><span>Sign out</span></button></>}
        </div>
      </aside>
      <main className="work">
        {info.error && <Notice>{info.error}</Notice>}
        {info.data && <Page call={call} hotel={info.data.hotel} info={info.data} refresh={info.reload} toast={toast} base={base} token={session.token} />}
      </main>
      {account && <Dialog title="Change password" onClose={() => setAccount(false)}><ChangePin token={session.token} user={session.user} onDone={(u) => { session.setUser(u); setAccount(false); toast.show('Password changed'); }} /></Dialog>}
      {toast.node}
    </div>
  );
}
