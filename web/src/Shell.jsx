import React, { useState } from 'react';
import { Menu, Printer } from 'lucide-react';
import { Dialog } from './ui.jsx';
import PrinterSettings from './PrinterSettings.jsx';

// The frame of the hotel and super admin pages. On a computer the pages are listed at the side; on a
// phone the first four sit at the bottom, under the thumb, and the rest open from "More".
export default function Shell({ theme, title, sub, Icon, nav, current, actions, top, children }) {
  const [more, setMore] = useState(false);
  const [printer, setPrinter] = useState(false);
  const deviceActions = [{ label: 'NGX printer', Icon: Printer, onClick: () => setPrinter(true) }, ...actions];
  const link = ({ id, label, Icon: I, href, count }) => (
    <a key={id} href={href} aria-current={current === id ? 'page' : undefined} onClick={() => setMore(false)}><I size={20} /><span>{label}</span>{count > 0 && <em aria-label={`${count} new`}>{count}</em>}</a>
  );
  const rest = nav.slice(4);
  return (
    <div className={`console theme-${theme}`}>
      <aside className="side">
        <div className="side-name"><i><Icon size={21} /></i><div><b>{title}</b><span>{sub}</span></div></div>
        <nav aria-label="Pages">{nav.map(link)}</nav>
        <div className="side-foot">{deviceActions.map((a) => <button key={a.label} onClick={a.onClick}><a.Icon size={18} /><span>{a.label}</span></button>)}</div>
      </aside>
      <div className="main">
        <header className="topbar"><div className="topbar-name"><i><Icon size={19} /></i><b>{title}</b></div><div className="pills">{top}</div></header>
        <main className="work" key={current}>{children}</main>
      </div>
      <nav className="mob-nav" aria-label="Main pages">{nav.slice(0, 4).map(link)}<button onClick={() => setMore(true)} className={rest.some((n) => n.id === current) ? 'on' : ''}><Menu size={20} /><span>More</span>{rest.some((n) => n.count > 0) && <em>!</em>}</button></nav>
      {printer && <PrinterSettings onClose={() => setPrinter(false)} />}
      {more && <Dialog title="More" onClose={() => setMore(false)}><div className="more-grid">{rest.map(link)}</div><div className="more-actions">{deviceActions.map((a) => <button key={a.label} className="btn ghost" onClick={() => { setMore(false); a.onClick(); }}><a.Icon size={18} /> {a.label}</button>)}</div></Dialog>}
    </div>
  );
}
