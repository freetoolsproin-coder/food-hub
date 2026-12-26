import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Banknote, BarChart3, Bell, Boxes, KeyRound, LayoutDashboard, Star, WalletMinimal, LogOut, Receipt, ReceiptText, Settings, Store, UtensilsCrossed } from 'lucide-react';
import { Dialog, Notice, go, link, useLoad, useToast } from '../ui.jsx';
import { ChangePassword } from '../LoginPage.jsx';
import Shell from '../Shell.jsx';
import Billing from './Billing.jsx';
import OnlineOrders from './OnlineOrders.jsx';
import Bills from './Bills.jsx';
import Sales from './Sales.jsx';
import Dashboard from './Dashboard.jsx';
import Ratings from './Ratings.jsx';
import Wallet from './Wallet.jsx';
import Cash from './Cash.jsx';
import Stock from './Stock.jsx';
import MenuPage from './MenuPage.jsx';
import HotelSettings from './HotelSettings.jsx';

const pages = [
  ['billing', 'Billing', Receipt, Billing], ['orders', 'Orders', Bell, OnlineOrders], ['dashboard', 'Dashboard', LayoutDashboard, Dashboard], ['cash', 'Cash', Banknote, Cash],
  ['wallet', 'Wallet', WalletMinimal, Wallet], ['ratings', 'Ratings', Star, Ratings], ['sales', 'Sales', BarChart3, Sales],
  ['bills', 'Past bills', ReceiptText, Bills], ['stock', 'Stock', Boxes, Stock], ['menu', 'Menu', UtensilsCrossed, MenuPage], ['settings', 'Settings', Settings, HotelSettings],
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
  const h = info.data?.hotel;
  return (
    <Shell theme="hotel" Icon={Store} title={h?.name || session.user.hotelName || 'Hotel'} sub={asAdmin ? 'Opened by super admin' : session.user.name} current={page[0]}
      nav={pages.map(([id, label, Icon]) => ({ id, label, Icon, href: link(`${base}/${id}`), count: id === 'orders' ? waiting : id === 'wallet' ? info.data?.topups || 0 : 0 }))}
      actions={asAdmin ? [{ label: 'Back to super admin', Icon: LogOut, onClick: () => go('admin/hotels') }] : [{ label: 'Change password', Icon: KeyRound, onClick: () => setAccount(true) }, { label: 'Sign out', Icon: LogOut, onClick: () => session.signOut() }]}
      top={h && <>{waiting > 0 && <a className="pill hot" href={link(`${base}/orders`)}>{waiting} new {waiting === 1 ? 'order' : 'orders'}</a>}<a className={`pill ${info.data.drawerOpen ? 'on' : ''}`} href={link(`${base}/cash`)}>Drawer {info.data.drawerOpen ? 'open' : 'closed'}</a><a className={`pill ${h.acceptingOnline ? 'on' : ''}`} href={link(`${base}/settings`)}>Online {h.acceptingOnline ? 'on' : 'paused'}</a></>}>
      {info.error && <Notice>{info.error}</Notice>}
      {info.data ? <Page call={call} hotel={h} info={info.data} refresh={info.reload} toast={toast} base={base} token={session.token} /> : !info.error && <div className="skeleton" aria-label="Loading"><i /><i /><i /></div>}
      {account && <Dialog title="Change password" onClose={() => setAccount(false)}><ChangePassword token={session.token} user={session.user} onDone={(u) => { session.setUser(u); setAccount(false); toast.show('Password changed'); }} /></Dialog>}
      {toast.node}
    </Shell>
  );
}
