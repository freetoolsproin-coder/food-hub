// Small pieces shared by the customer, hotel and super admin screens.
import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { addDays, istDate } from '../../shared/pricing.js';

export const money = (n) => `${Number(n) < 0 ? '−' : ''}₹${Math.abs(Number(n || 0)).toLocaleString('en-IN', Number(n || 0) % 1 ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : {})}`;
const TZ = { timeZone: 'Asia/Kolkata' };
export const time = (at) => new Date(at).toLocaleTimeString('en-IN', { ...TZ, hour: 'numeric', minute: '2-digit' }).toUpperCase();
export const day = (at) => new Date(at.length === 10 ? `${at}T00:00:00+05:30` : at).toLocaleDateString('en-IN', { ...TZ, day: 'numeric', month: 'short' });
export const dayTime = (at) => (at ? `${day(at)}, ${time(at)}` : '');
export const greeting = () => { const h = Number(new Date().toLocaleString('en-GB', { ...TZ, hour: '2-digit', hour12: false })); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };
export const today = () => istDate(new Date());
export const hourLabel = (h) => `${h % 12 || 12}${h < 12 ? 'am' : 'pm'}`;
export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export function useHash() {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => { const on = () => setHash(window.location.hash); window.addEventListener('hashchange', on); return () => window.removeEventListener('hashchange', on); }, []);
  return hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
}
export const go = (path) => { window.location.hash = `/${path}`; };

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

// Today / Yesterday / last 7 days / this month / any dates.
export function RangePicker({ range, onChange }) {
  const t = today();
  const presets = [['Today', t, t], ['Yesterday', addDays(t, -1), addDays(t, -1)], ['7 days', addDays(t, -6), t], ['This month', `${t.slice(0, 8)}01`, t]];
  return (
    <div className="range">
      <div className="seg" role="group" aria-label="Quick dates">{presets.map(([label, from, to]) => <button type="button" key={label} aria-pressed={range.from === from && range.to === to} onClick={() => onChange({ from, to })}>{label}</button>)}</div>
      <input type="date" aria-label="From date" max={range.to} value={range.from} onChange={(e) => e.target.value && onChange({ ...range, from: e.target.value })} />
      <span>to</span>
      <input type="date" aria-label="To date" min={range.from} max={t} value={range.to} onChange={(e) => e.target.value && onChange({ ...range, to: e.target.value })} />
    </div>
  );
}

export function download(name, text, type = 'text/csv') {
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
