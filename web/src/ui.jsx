// Small pieces shared by the customer, hotel and super admin screens.
import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Star, X } from 'lucide-react';
import { runStaffAction } from './staff-device.js';
import { addDays, istDate } from '../../shared/pricing.js';

export { addDays };
export const money = (n) => `${Number(n) < 0 ? '−' : ''}₹${Math.abs(Number(n || 0)).toLocaleString('en-IN', Number(n || 0) % 1 ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : {})}`;
const TZ = { timeZone: 'Asia/Kolkata' };
export const time = (at) => new Date(at).toLocaleTimeString('en-IN', { ...TZ, hour: 'numeric', minute: '2-digit' }).toUpperCase();
export const day = (at) => new Date(at.length === 10 ? `${at}T00:00:00+05:30` : at).toLocaleDateString('en-IN', { ...TZ, day: 'numeric', month: 'short' });
export const dayTime = (at) => (at ? `${day(at)}, ${time(at)}` : '');
export const greeting = () => { const h = Number(new Date().toLocaleString('en-GB', { ...TZ, hour: '2-digit', hour12: false })); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };
export const today = () => istDate(new Date());
export const hourLabel = (h) => `${h % 12 || 12}${h < 12 ? 'am' : 'pm'}`;
export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// Each login has its own address: /user, /hotel and /admin. link('cart') is /user/cart, and
// link('hotel/sales') is /hotel/sales.
export const link = (path = '') => (/^(hotel|admin)(\/|$)/.test(path) ? `/${path}` : `/user${path ? `/${path}` : ''}`);
const changed = () => window.dispatchEvent(new Event('fh-path'));
export const go = (path) => { window.history.pushState(null, '', link(path)); changed(); };
// Links saved before each login had its own address (/#/admin/users) still work.
export function moveOldLinks() {
  const old = window.location.hash.match(/^#\/(.*)$/);
  if (old) window.history.replaceState(null, '', link(old[1]));
}
const decode = (part) => { try { return decodeURIComponent(part); } catch { return part; } };
export function usePath() {
  const [path, setPath] = useState(window.location.pathname);
  useEffect(() => {
    const on = () => { moveOldLinks(); setPath(window.location.pathname); };
    // A plain click on one of our own links changes the page without loading the site again.
    const click = (e) => {
      const a = e.target.closest?.('a[href^="/"]');
      if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target) return;
      e.preventDefault(); window.history.pushState(null, '', a.getAttribute('href')); on();
    };
    for (const name of ['popstate', 'fh-path', 'hashchange']) window.addEventListener(name, on);
    document.addEventListener('click', click);
    return () => { for (const name of ['popstate', 'fh-path', 'hashchange']) window.removeEventListener(name, on); document.removeEventListener('click', click); };
  }, []);
  return path.replace(/^\/+|\/+$/g, '').split('/').map(decode);
}

// Loads data, keeps it fresh every `every` ms while the tab is visible, and keeps showing the
// last good data if one refresh fails.
export function useLoad(load, deps, every = 0) {
  const [state, setState] = useState({ data: null, error: '', loading: true });
  const latest = useRef(0);
  const reload = useCallback(async () => {
    const mine = ++latest.current;
    try { const data = await load(); if (mine === latest.current) setState({ data, error: '', loading: false }); return data; } catch (error) { if (mine === latest.current) setState((s) => ({ ...s, error: error.message, loading: false })); return null; }
  }, deps); // eslint-disable-line
  useEffect(() => {
    setState((s) => ({ ...s, loading: true })); reload();
    if (!every) return () => { latest.current += 1; };
    const t = setInterval(() => { if (!document.hidden) reload(); }, every);
    const seen = () => { if (!document.hidden) reload(); };
    document.addEventListener('visibilitychange', seen);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', seen); latest.current += 1; };
  }, [reload, every]);
  return { ...state, reload, set: (data) => { latest.current += 1; setState({ data, error: '', loading: false }); } };
}

export function Dialog({ title, onClose, children, wide }) {
  const ref = useRef(null);
  const id = useId();
  useEffect(() => { const d = ref.current; const back = document.activeElement; d.showModal(); return () => { d.close(); back?.focus?.(); }; }, []);
  return (
    <dialog ref={ref} className={`dlg${wide ? ' wide' : ''}`} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <header><h2 id={id}>{title}</h2><button type="button" className="icon" onClick={onClose} aria-label="Close"><X size={20} /></button></header>
      {children}
    </dialog>
  );
}

export function Field({ label, error, hint, children }) {
  const id = useId();
  const control = React.cloneElement(children, { id, 'aria-invalid': error ? true : undefined, 'aria-describedby': error || hint ? `${id}-m` : undefined });
  return <div className={`field${error ? ' bad' : ''}`}><label htmlFor={id}>{label}</label>{control}{(error || hint) && <small id={`${id}-m`}>{error || hint}</small>}</div>;
}
export const Check = ({ label, ...props }) => <label className="tick"><input type="checkbox" {...props} /> {label}</label>;
export const Notice = ({ kind = 'bad', children }) => (children ? <p className={`notice ${kind}`} role={kind === 'bad' ? 'alert' : 'status'}>{children}</p> : null);
export const Empty = ({ title, children }) => <div className="nothing"><b>{title}</b>{children && <div>{children}</div>}</div>;
export const VegMark = ({ veg = true }) => <span className={`veg-mark ${veg ? 'is-veg' : 'is-nonveg'}`} role="img" aria-label={veg ? 'Vegetarian' : 'Non-vegetarian'}><i /></span>;

export function useToast() {
  const [toast, setToast] = useState(null);
  useEffect(() => { if (!toast) return undefined; const t = setTimeout(() => setToast(null), toast.bad ? 6000 : 3000); return () => clearTimeout(t); }, [toast]);
  const show = useCallback((text) => setToast({ text }), []);
  const fail = useCallback((error) => setToast({ text: error.message || String(error), bad: true }), []);
  return { show, fail, node: <div className="toast-slot" aria-live="polite">{toast && <div className={`toast${toast.bad ? ' bad' : ''}`}>{toast.text}</div>}</div> };
}

// Today / Yesterday / Last 7 days / This month / Custom (any two dates).
export function RangePicker({ range, onChange }) {
  const t = today();
  const presets = [['Today', t, t], ['Yesterday', addDays(t, -1), addDays(t, -1)], ['Last 7 days', addDays(t, -6), t], ['This month', `${t.slice(0, 8)}01`, t]];
  const [custom, setCustom] = useState(!presets.some(([, from, to]) => range.from === from && range.to === to));
  const chosen = custom ? null : presets.find(([, from, to]) => range.from === from && range.to === to);
  return (
    <div className="range">
      <div className="seg" role="group" aria-label="Dates">{presets.map((p) => <button type="button" key={p[0]} aria-pressed={chosen === p} onClick={() => { setCustom(false); onChange({ from: p[1], to: p[2] }); }}>{p[0]}</button>)}<button type="button" aria-pressed={custom} onClick={() => setCustom(true)}>Custom</button></div>
      {custom && <div className="range-dates"><label>From <input type="date" max={range.to} value={range.from} onChange={(e) => e.target.value && onChange({ ...range, from: e.target.value })} /></label><label>To <input type="date" min={range.from} max={t} value={range.to} onChange={(e) => e.target.value && onChange({ ...range, to: e.target.value })} /></label></div>}
    </div>
  );
}

// Shows stars. With onChange it is a choice of 1 to 5; without, it is a picture of the average.
const words = ['', 'Bad', 'Not good', 'Okay', 'Good', 'Loved it'];
export function Stars({ value, onChange, label, size = 18 }) {
  const all = [1, 2, 3, 4, 5];
  if (!onChange) return <span className="stars-show" role="img" aria-label={`${value} of 5 stars`}>{all.map((n) => <Star key={n} size={size} fill={n <= Math.round(value) ? 'currentColor' : 'none'} />)}</span>;
  return <div className="stars" role="radiogroup" aria-label={label}>{all.map((n) => <button type="button" role="radio" aria-checked={value === n} aria-label={`${n} of 5, ${words[n]}`} key={n} onClick={() => onChange(n)}><Star size={size} fill={n <= value ? 'currentColor' : 'none'} /></button>)}<span>{words[value] || ''}</span></div>;
}

export function download(name, text, type = 'text/csv') {
  if (runStaffAction('save', { name, type, data: text })) return;
  const url = URL.createObjectURL(new Blob([type === 'text/csv' ? '\ufeff' : '', text], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
// Quotes every cell; a leading = + - @ gets a ' so a spreadsheet never runs it as a formula.
export const csv = (rows) => rows.map((r) => r.map((c) => { const s = String(c ?? ''); return `"${(typeof c === 'string' && /^[=+\-@\t]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`; }).join(',')).join('\r\n');

export const lineDetail = (i) => [...(i.addons || []).map((a) => a.name), i.spice ? `${i.spice} spice` : '', i.note || ''].filter(Boolean).join(', ');

// A table that becomes one card per row on a phone. The column names are copied onto the cells, so
// each value keeps its label there.
export function Rows({ children }) {
  const box = useRef(null);
  useEffect(() => {
    const names = [...box.current.querySelectorAll('thead th')].map((t) => t.textContent);
    box.current.querySelectorAll('tbody tr').forEach((r) => [...r.cells].forEach((c, i) => { if (c.dataset.l !== names[i]) c.dataset.l = names[i] || ''; }));
  });
  return <div className="scroll rows" ref={box}>{children}</div>;
}
