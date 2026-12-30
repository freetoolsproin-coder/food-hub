import React, { useEffect, useState } from 'react';
import { ArrowLeft, KeyRound, Lock, Mail, MessageCircle, ShieldCheck, Store, User, UserRound } from 'lucide-react';
import Kolam from './Kolam.jsx';
import SafeImage from './SafeImage.jsx';
import { apiRequest } from './auth.js';
import { MobileField, PasswordField, PasswordRules, Submit, TextField, useForm } from './Fields.jsx';
import { Notice, go, link } from './ui.jsx';
import { readLoginName, validateCode, validateNewPassword, validateRepeat, validateSignup } from '../../shared/validation.js';

const portals = {
  customer: { title: 'Sign in', who: 'Customer', Icon: UserRound, path: 'login', lead: 'Your tiffin, just how you like it', text: 'Order online, ask for less salt or extra dal, and follow it from our kitchen to your door.' },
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
        <b className="auth-name">{brand || 'Shree Maha Lakshmi Tiffin Center'}</b>
        <Scene portal={portal} />
        <div className="auth-lead"><h2>{p.lead}</h2><p>{p.text}</p></div>
      </section>
      <section className="auth-side">
        <div className="auth-form"><span className="who"><p.Icon size={17} /> {p.who}</span>{children}</div>
        {/* The staff links are shown only on the super admin page, never to customers. */}
        {portal === 'customer' && <footer className="auth-foot">{brand}</footer>}
        {portal === 'superadmin' && <footer className="auth-foot"><a href={link('hotel')}>Hotel sign in</a></footer>}
      </section>
    </main>
  );
}
const Back = ({ children, onClick }) => <button type="button" className="text back-link" onClick={onClick}><ArrowLeft size={17} /> {children}</button>;

export default function LoginPage({ portal, brand, phone, start = 'login', onSignedIn, message, onBack }) {
  const [mode, setMode] = useState(start); // login, signup, forgot, reset
  const [who, setWho] = useState(''); // mobile number or email, carried from one page to the next
  const [note, setNote] = useState(message);
  const [options, setOptions] = useState(null);
  useEffect(() => { apiRequest('/options').then(setOptions).catch(() => {}); }, []);
  const show = (next, said = '') => { setMode(next); setNote(said); };
  const shared = { portal, phone, who, setWho, show, onSignedIn, options, onBack };
  const Page = { login: SignIn, signup: SignUp, forgot: Forgot, reset: Reset }[mode];
  return <AuthShell portal={portal} brand={brand}><div className="auth-step" key={mode}><Page {...shared} note={note} /></div></AuthShell>;
}

// One box for both, so nobody has to work out which of two fields to fill.
const LoginName = (props) => <TextField name="username" label="Mobile number or email" Icon={UserRound} autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={254} placeholder="98765 43210" {...props} />;
const nameError = (v) => { const { error } = readLoginName(v.login); return error ? { login: error } : {}; };
// The API names the wrong field "mobile" or "email"; here both are the same box.
const ask = async (path, { login, ...body }) => {
  const { mobile, email } = readLoginName(login);
  try { return await apiRequest(path, { body: { ...body, mobile, email } }); } catch (e) { if (e.fields) e.fields = { ...e.fields, login: e.fields.mobile || e.fields.email || '' }; throw e; }
};

function SignIn({ portal, who, setWho, show, onSignedIn, note, onBack }) {
  const f = useForm({ login: who, password: '' }, (v) => ({ ...nameError(v), ...(v.password ? {} : { password: 'Enter your password' }) }));
  const customer = portal === 'customer';
  const other = f.problem?.portal && portals[f.problem.portal];
  const leave = (next) => { setWho(f.v.login); show(next); };
  return <>
    {customer && <Back onClick={onBack || (() => go(''))}>{onBack ? 'Back to cart' : 'Menu'}</Back>}
    <h1>{portals[portal].title}</h1>
    <Notice kind="info">{note}</Notice>
    <form onSubmit={f.submit(async (v) => onSignedIn(await ask('/auth/login', { ...v, portal })))} noValidate>
      <LoginName {...f.field('login')} />
      <PasswordField Icon={Lock} placeholder="" {...f.field('password')} />
      <button type="button" className="text forgot" onClick={() => leave('forgot')}>Forgot password?</button>
      <Notice>{f.problem?.message}</Notice>
      {other && <button type="button" className="btn ghost full" onClick={() => go(other.path)}>Go to {other.title.toLowerCase()}</button>}
      <Submit busy={f.busy}>Sign in</Submit>
    </form>
    {portal !== 'superadmin' && <div className="auth-new"><span>{customer ? 'New here?' : 'New hotel or staff?'}</span><button type="button" className="btn ghost big full" onClick={() => leave('signup')}>Create an account</button></div>}</>;
}

function SignUp({ portal, who, setWho, show, onSignedIn }) {
  const hotel = portal === 'hotel';
  const typed = readLoginName(who);
  const f = useForm({ ...(hotel ? { hotelName: '' } : {}), name: '', mobile: typed.mobile || '', email: typed.email || '', password: '', repeat: '' }, (v) => { const e = validateSignup(v); if (hotel && v.hotelName.trim().length < 2) e.hotelName = 'Enter the hotel name'; const r = validateRepeat(v.password, v.repeat); return r ? { ...e, repeat: r } : e; });
  const send = async ({ repeat: _r, ...v }) => {
    const r = await apiRequest('/auth/signup', { body: { ...v, portal } });
    if (!r.pending) { onSignedIn(r); return; }
    setWho(v.mobile); show('login', 'Account created. The super admin has to approve it first. After that, sign in here with your mobile number and password.');
  };
  return <>
    <Back onClick={() => show('login')}>Sign in</Back>
    <h1>{hotel ? 'Create a hotel account' : 'Create your account'}</h1>
    <p className="auth-sub">Your mobile number is your user name.{hotel && ' The super admin approves new hotel accounts before the first sign-in.'}</p>
    <form onSubmit={f.submit(send)} noValidate>
      {hotel && <TextField name="hotelName" label="Hotel name" Icon={Store} autoComplete="organization" maxLength={80} placeholder="The hotel you own or work at" {...f.field('hotelName')} />}
      <TextField name="name" label="Your name" Icon={User} autoComplete="name" maxLength={100} placeholder="Full name" {...f.field('name')} />
      <MobileField {...f.field('mobile')} />
      <TextField name="email" label="Email" optional hint="Add it to reset a forgotten password yourself." Icon={Mail} type="email" inputMode="email" autoComplete="email" placeholder="name@example.com" {...f.field('email')} />
      <PasswordField Icon={Lock} autoComplete="new-password" {...f.field('password')} />
      <PasswordField name="repeat" label="Repeat password" Icon={Lock} autoComplete="new-password" {...f.field('repeat')} />
      <PasswordRules password={f.v.password} repeat={f.v.repeat} />
      <Notice>{f.problem?.message}</Notice>
      <Submit busy={f.busy}>Create account</Submit>
    </form>
    <p className="auth-alt">Already have an account? <button type="button" className="text" onClick={() => show('login')}>Sign in</button></p></>;
}

const ResetSteps = ({ at }) => <ol className="auth-steps" aria-label="Steps">{['Your login', 'Code and new password'].map((x, i) => <li key={x} aria-current={at === i ? 'step' : undefined}><i>{i + 1}</i>{x}</li>)}</ol>;
const waText = 'If this login exists, a 6-digit code is on its way to its mobile number on WhatsApp. It can take a minute and works for 15 minutes.';
const mailText = 'If this login has an email, a 6-digit code is on its way to it. It can take a minute; look in spam too. It works for 15 minutes.';
const callText = (portal) => `Request sent. ${portal === 'customer' ? 'The hotel' : 'The super admin'} will send a 6-digit code to your registered mobile number by WhatsApp or a call. It works for 2 hours.`;

const sentText = (by, portal) => (by === 'whatsapp' ? waText : by === 'email' ? mailText : callText(portal));

function Forgot({ portal, who, setWho, show, options }) {
  const f = useForm({ login: who }, nameError);
  const send = async (v) => {
    const { codesBy } = await ask('/auth/forgot', { ...v, portal });
    setWho(v.login);
    show('reset', sentText(codesBy, portal));
  };
  const envHelp = <ol className="next"><li>Open <b>Vercel &gt; Settings &gt; Environment Variables</b>. On the hotel’s computer, open <b>server/.env</b> instead.</li><li>Change <b>SUPERADMIN_PASSWORD</b> (or <b>SUPERADMIN_PIN</b>, if you have that one) to a new password.</li><li>Redeploy or restart, then sign in with it.</li></ol>;
  if (portal === 'superadmin' && !options?.codesBy) return <><Back onClick={() => show('login')}>Sign in</Back><h1>Forgot password?</h1><p className="auth-sub">Only you can reset this login, from the server settings.</p>{envHelp}</>;
  return <>
    <Back onClick={() => show('login')}>Sign in</Back>
    <h1>Forgot password?</h1>
    <ResetSteps at={0} />
    <form onSubmit={f.submit(send)} noValidate>
      <LoginName {...f.field('login')} />
      <Notice>{f.problem?.message}</Notice>
      <Submit busy={f.busy}>{{ whatsapp: 'Send code to my WhatsApp', email: 'Email me a code' }[options?.codesBy] || 'Get a reset code'}</Submit>
    </form>
    <p className="auth-alt">Have a code? <button type="button" className="text" onClick={() => { setWho(f.v.login); show('reset'); }}>Set a new password</button></p>
    {portal === 'superadmin' && <details><summary>Did not get a code?</summary>{envHelp}</details>}</>;
}

function Reset({ portal, phone, who, show, note, options }) {
  const f = useForm({ login: who, code: '', password: '', repeat: '' }, (v) => {
    const { mobile, email } = readLoginName(v.login);
    const all = { ...nameError(v), code: validateCode(v.code), password: validateNewPassword(v.password, { mobile, email }), repeat: validateRepeat(v.password, v.repeat) };
    return Object.fromEntries(Object.entries(all).filter(([, m]) => m));
  });
  const [said, setSaid] = useState(note); const [problem, setProblem] = useState('');
  // A short wait between codes, so a slow email does not lead to five of them.
  const [left, setLeft] = useState(note ? 45 : 0);
  useEffect(() => { if (!left) return undefined; const t = setTimeout(() => setLeft(left - 1), 1000); return () => clearTimeout(t); }, [left]);
  const again = async () => {
    setProblem(''); setLeft(45);
    try { const { codesBy } = await ask('/auth/forgot', { login: f.v.login, portal }); setSaid(`${codesBy ? 'Only the newest code works. ' : ''}${sentText(codesBy, portal)}`); } catch (e) { setProblem(e.message); setLeft(0); }
  };
  const send = async ({ repeat: _r, ...v }) => { await ask('/auth/reset', { ...v, portal }); show('login', 'Password changed, and other devices were signed out. Sign in with your new password.'); };
  const number = (phone || '').replace(/\D/g, '').slice(-10);
  const help = portal === 'customer' && number.length === 10 && options && !options.codesBy;
  return <>
    <Back onClick={() => show('forgot')}>Back</Back>
    <h1>Set a new password</h1>
    <ResetSteps at={1} />
    <Notice kind="info">{said}</Notice>
    {help && <a className="btn ghost full" target="_blank" rel="noreferrer" href={`https://wa.me/91${number}?text=${encodeURIComponent('Hello, I asked for a password reset code. Please send it to my registered number.')}`}><MessageCircle size={18} /> Message the hotel on WhatsApp</a>}
    <form onSubmit={f.submit(send)} noValidate>
      {(!who || f.field('login').error) && <LoginName {...f.field('login')} />}
      <TextField name="code" label="6-digit code" Icon={KeyRound} inputMode="numeric" autoComplete="one-time-code" placeholder="000000" {...f.field('code')} onChange={(x) => f.field('code').onChange(x.replace(/\D/g, '').slice(0, 6))} />
      <PasswordField label="New password" Icon={Lock} autoComplete="new-password" {...f.field('password')} />
      <PasswordField name="repeat" label="Repeat new password" placeholder="" Icon={Lock} autoComplete="new-password" {...f.field('repeat')} />
      <PasswordRules password={f.v.password} repeat={f.v.repeat} />
      <Notice>{f.problem?.message || problem}</Notice>
      <Submit busy={f.busy}>Change password</Submit>
    </form>
    <p className="auth-alt">No code yet? <button type="button" className="text" disabled={left > 0 || !f.v.login} onClick={again}>{left > 0 ? `Ask again in ${left} s` : 'Send a new code'}</button></p></>;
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
  return <AuthShell portal={user.role} brand={user.hotelName}><div className="auth-step"><h1>Set your own password</h1><p className="auth-sub">Hello {user.name}. Choose a new password that only you know.</p>{form}<p className="auth-alt"><button type="button" className="text" onClick={onSignOut}>Sign out</button></p></div></AuthShell>;
}
