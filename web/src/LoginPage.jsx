import React, { useState } from 'react';
import { ArrowLeft, Check, KeyRound, Lock, Mail, ShieldCheck, Store, User, UserRound } from 'lucide-react';
import Kolam from './Kolam.jsx';
import SafeImage from './SafeImage.jsx';
import { apiRequest } from './auth.js';
import { MobileField, PasswordField, PasswordRules, Submit, TextField, useForm } from './Fields.jsx';
import { Notice, go } from './ui.jsx';
import { validateCode, validateLogin, validateNewPassword, validateRepeat, validateSignup } from '../../shared/validation.js';

const portals = {
  customer: { title: 'User sign in', who: 'User', Icon: UserRound, path: 'login', lead: 'Your tiffin, just how you like it', text: 'Order online, ask for less salt or extra dal, and follow it from our kitchen to your door.' },
  hotel: { title: 'Hotel sign in', who: 'Hotel staff', Icon: Store, path: 'hotel', lead: 'Counter, kitchen and cash in one place', text: 'Bill in seconds, hear online orders as they arrive, and close the day with the cash matched.' },
  superadmin: { title: 'Super admin sign in', who: 'Super admin', Icon: ShieldCheck, path: 'admin', lead: 'Every branch and every bill in view', text: 'Watch today’s sales, manage logins and coupons, and see who changed what.' },
};
const photo = (id) => `https://images.unsplash.com/photo-${id}?w=500`;

// Each login has its own picture: food for users, a bill for the hotel, branches for the super admin.
function Scene({ portal }) {
  if (portal === 'customer') return <div className="scene plates" aria-hidden="true">{['1668236543090-82eba5ee5976', '1589301760014-d929f3979dbc', '1630383249896-424e482df921'].map((id) => <span key={id}><SafeImage src={photo(id)} name="F" /></span>)}</div>;
  if (portal === 'hotel') return <div className="scene slip" aria-hidden="true"><b>Token 12</b><small>Dine-in, table 4</small><p><span>2 Masala Dosa</span><span>₹100</span></p><p><span>1 Idly Wada</span><span>₹50</span></p><p><span>1 Full Meals</span><span>₹130</span></p><p className="sum-line"><span>Total</span><span>₹280</span></p><i>Less spicy, extra chutney</i></div>;
  return <div className="scene branches" aria-hidden="true">{[['Aghapura', 86], ['High Court', 64], ['Budwel', 43]].map(([name, w], i) => <p key={name}><span>{name}</span><i style={{ '--w': `${w}%`, '--i': i }} /></p>)}</div>;
}

function AuthShell({ portal, brand, children }) {
  const p = portals[portal];
  return (
    <main className={`auth auth-${portal}`}>
      <section className="auth-brand">
        <Kolam />
        <b className="auth-name">{brand || 'FoodHub'}</b>
        <Scene portal={portal} />
        <div className="auth-lead"><h2>{p.lead}</h2><p>{p.text}</p></div>
      </section>
      <section className="auth-side">
        <div className="auth-form"><span className="who"><p.Icon size={17} /> {p.who}</span>{children}</div>
        {/* The staff links are shown only on the super admin page, never to customers. */}
        {portal === 'customer' && <footer className="auth-foot">{brand}</footer>}
        {portal === 'superadmin' && <footer className="auth-foot"><a href="#/hotel">Hotel sign in</a> / <a href="#/admin" aria-current="page">Super admin sign in</a></footer>}
      </section>
    </main>
  );
}
const Back = ({ children, onClick }) => <button type="button" className="text back-link" onClick={onClick}><ArrowLeft size={17} /> {children}</button>;

export default function LoginPage({ portal, brand, phone, start = 'login', onSignedIn, message }) {
  const [mode, setMode] = useState(start); // login, signup, forgot, reset
  const [who, setWho] = useState({ mobile: '', email: '' }); // carried from one page to the next
  const [note, setNote] = useState(message);
  const show = (next, said = '') => { setMode(next); setNote(said); };
  const shared = { portal, phone, who, setWho, show, onSignedIn };
  const Page = { login: SignIn, signup: SignUp, forgot: Forgot, reset: Reset }[mode];
  return <AuthShell portal={portal} brand={brand}><div className="auth-step" key={mode}><Page {...shared} note={note} /></div></AuthShell>;
}

function SignIn({ portal, who, setWho, show, onSignedIn, note }) {
  const f = useForm({ ...who, password: '' }, validateLogin);
  const customer = portal === 'customer';
  const send = async (v) => onSignedIn(await apiRequest('/auth/login', { body: { ...v, portal } }));
  const other = f.problem?.portal && portals[f.problem.portal];
  return <>
    {customer && <Back onClick={() => go('')}>Menu</Back>}
    <h1>{portals[portal].title}</h1>
    <p className="auth-sub">Use your mobile number. Email also works.</p>
    <Notice kind="info">{note}</Notice>
    <form onSubmit={f.submit(send)} noValidate>
      <MobileField {...f.field('mobile')} />
      <TextField name="email" label="Email" optional Icon={Mail} type="email" inputMode="email" autoComplete="email" placeholder="name@example.com" {...f.field('email')} />
      <PasswordField Icon={Lock} {...f.field('password')} />
      <button type="button" className="text forgot" onClick={() => { setWho({ mobile: f.v.mobile, email: f.v.email }); show('forgot'); }}>Forgot password?</button>
      <Notice>{f.problem?.message}</Notice>
      {other && <button type="button" className="btn ghost full" onClick={() => go(other.path)}>Go to {other.title.toLowerCase()}</button>}
      <Submit busy={f.busy}>Sign in</Submit>
    </form>
    {customer && <p className="auth-alt">New here? <button type="button" className="text" onClick={() => { setWho({ mobile: f.v.mobile, email: f.v.email }); show('signup'); }}>Create an account</button></p>}</>;
}

function SignUp({ who, show, onSignedIn }) {
  const f = useForm({ name: '', ...who, password: '', repeat: '' }, (v) => { const e = validateSignup(v); const r = validateRepeat(v.password, v.repeat); return r ? { ...e, repeat: r } : e; });
  const send = async ({ repeat: _r, ...v }) => onSignedIn(await apiRequest('/auth/signup', { body: v }));
  return <>
    <Back onClick={() => show('login')}>Sign in</Back>
    <h1>Create your account</h1>
    <p className="auth-sub">Your mobile number is your user name.</p>
    <form onSubmit={f.submit(send)} noValidate>
      <TextField name="name" label="Your name" Icon={User} autoComplete="name" maxLength={100} placeholder="Full name" {...f.field('name')} />
      <MobileField {...f.field('mobile')} />
      <TextField name="email" label="Email" optional Icon={Mail} type="email" inputMode="email" autoComplete="email" placeholder="name@example.com" {...f.field('email')} />
      <PasswordField Icon={Lock} autoComplete="new-password" {...f.field('password')} />
      <PasswordField name="repeat" label="Repeat password" Icon={Lock} autoComplete="new-password" {...f.field('repeat')} />
      <PasswordRules password={f.v.password} repeat={f.v.repeat} />
      <Notice>{f.problem?.message}</Notice>
      <Submit busy={f.busy}>Create account</Submit>
    </form>
    <p className="auth-alt">Already have an account? <button type="button" className="text" onClick={() => show('login')}>Sign in</button></p></>;
}

function Forgot({ portal, who, setWho, show }) {
  const f = useForm(who, (v) => { const { password: _p, ...e } = validateLogin({ ...v, password: 'not-asked1' }); return e; });
  if (portal === 'superadmin') return <>
    <Back onClick={() => show('login')}>Sign in</Back>
    <h1>Forgot password?</h1><p className="auth-sub">Only you can reset this login, from the server settings.</p>
    <ol className="next"><li>Open <b>Vercel &gt; Settings &gt; Environment Variables</b>. On the hotel’s computer, open <b>server/.env</b> instead.</li><li>Change <b>SUPERADMIN_PASSWORD</b> (or <b>SUPERADMIN_PIN</b>, if you have that one) to a new password: 8 to 12 letters and numbers.</li><li>Redeploy or restart, then sign in with it.</li></ol></>;
  const send = async (v) => {
    const { mail } = await apiRequest('/auth/forgot', { body: { ...v, portal } });
    setWho(v);
    show('reset', mail ? 'If this login has an email, we sent a 6-digit code to it. Otherwise the super admin will call you with one.' : 'Request sent. The super admin will contact you on your registered number with a 6-digit code.');
  };
  return <>
    <Back onClick={() => show('login')}>Sign in</Back>
    <h1>Forgot password?</h1>
    <p className="auth-sub">First, tell us which login is yours. You then get a reset code, so nobody else can change your password.</p>
    <form onSubmit={f.submit(send)} noValidate>
      <MobileField {...f.field('mobile')} />
      <TextField name="email" label="Email" optional Icon={Mail} type="email" inputMode="email" autoComplete="email" placeholder="name@example.com" {...f.field('email')} />
      <Notice>{f.problem?.message}</Notice>
      <Submit busy={f.busy}>Get a reset code</Submit>
    </form>
    <p className="auth-alt">Have a code? <button type="button" className="text" onClick={() => { setWho({ mobile: f.v.mobile, email: f.v.email }); show('reset'); }}>Set a new password</button></p></>;
}

function Reset({ portal, phone, who, show, note }) {
  const known = Boolean(who.mobile || who.email);
  const f = useForm({ ...who, code: '', password: '', repeat: '' }, (v) => {
    const { password: _p, ...e } = validateLogin({ ...v, password: 'not-asked1' });
    const more = { code: validateCode(v.code), password: validateNewPassword(v.password, v), repeat: validateRepeat(v.password, v.repeat) };
    for (const [k, m] of Object.entries(more)) if (m) e[k] = m;
    return e;
  });
  const send = async ({ repeat: _r, ...v }) => { await apiRequest('/auth/reset', { body: { ...v, portal } }); show('login', 'Password changed. Sign in with your new password.'); };
  return <>
    <Back onClick={() => show('forgot')}>Back</Back>
    <h1>Set a new password</h1>
    <Notice kind="info">{note}</Notice>
    {phone && portal === 'customer' && <p className="auth-sub">In a hurry? Call the hotel: <a href={`tel:${phone}`}>{phone}</a></p>}
    <form onSubmit={f.submit(send)} noValidate>
      {(!known || f.field('mobile').error) && <MobileField {...f.field('mobile')} />}
      <TextField name="code" label="Reset code" Icon={KeyRound} inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="6-digit code" {...f.field('code')} onChange={(x) => f.field('code').onChange(x.replace(/\D/g, '').slice(0, 6))} />
      <PasswordField label="New password" Icon={Lock} autoComplete="new-password" {...f.field('password')} />
      <PasswordField name="repeat" label="Repeat new password" Icon={Lock} autoComplete="new-password" {...f.field('repeat')} />
      <PasswordRules password={f.v.password} repeat={f.v.repeat} />
      <Notice>{f.problem?.message}</Notice>
      <Submit busy={f.busy}>Change password</Submit>
    </form></>;
}

// Used at the first sign-in with a one-time password, and from the account pages.
export function ChangePassword({ token, user, forced, onDone, onSignOut }) {
  const f = useForm({ currentPassword: '', newPassword: '', repeat: '' }, (v) => {
    const e = { currentPassword: v.currentPassword ? '' : 'Enter the password you use now', newPassword: validateNewPassword(v.newPassword, user) || (v.newPassword === v.currentPassword ? 'Choose a password different from the current one' : ''), repeat: validateRepeat(v.newPassword, v.repeat) };
    return Object.fromEntries(Object.entries(e).filter(([, m]) => m));
  });
  const send = async ({ repeat: _r, ...v }) => onDone((await apiRequest('/auth/change-password', { token, body: v })).user);
  const form = <form onSubmit={f.submit(send)} noValidate>
    <PasswordField name="currentPassword" label={forced ? 'Password you just used' : 'Current password'} placeholder="" Icon={KeyRound} {...f.field('currentPassword')} />
    <PasswordField name="newPassword" label="New password" Icon={Lock} autoComplete="new-password" {...f.field('newPassword')} />
    <PasswordField name="repeat" label="Repeat new password" Icon={Lock} autoComplete="new-password" {...f.field('repeat')} />
    <PasswordRules password={f.v.newPassword} repeat={f.v.repeat} />
    <Notice>{f.problem?.message}</Notice><Submit busy={f.busy}>Save new password</Submit></form>;
  if (!forced) return form;
  return <AuthShell portal={user.role} brand={user.hotelName}><div className="auth-step"><h1>Set your own password</h1><p className="auth-sub">Hello {user.name}. Choose a new password that only you know: 8 to 12 letters and numbers.</p>{form}<p className="auth-alt"><button type="button" className="text" onClick={onSignOut}>Sign out</button></p></div></AuthShell>;
}
