import React, { useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './app.css';
import './customer/customer.css';
import LoginPage, { ChangePassword } from './LoginPage.jsx';
import CustomerApp from './customer/CustomerApp.jsx';
import HotelApp from './hotel/HotelApp.jsx';
import AdminApp from './admin/AdminApp.jsx';
import { apiRequest, readToken, saveToken } from './auth.js';
import { Notice, moveOldLinks, usePath } from './ui.jsx';

moveOldLinks();

// Three separate logins, each with its own page and its own saved sign-in:
//   /user     customer (also /)     /hotel   hotel billing     /admin   super admin
function Portal({ portal, start, children }) {
  const [token, setToken] = useState(() => readToken(portal));
  const [user, setUser] = useState(null);
  const [message, setMessage] = useState('');
  const [offline, setOffline] = useState('');

  const signOut = useCallback((why = '') => {
    if (!why && token) apiRequest('/auth/logout', { method: 'POST', token }).catch(() => {});
    saveToken(portal, ''); setToken(''); setUser(null); setMessage(why);
  }, [portal, token]);
  const check = useCallback(() => {
    if (!token) return;
    setOffline('');
    apiRequest('/auth/me', { token }).then((r) => setUser(r.user)).catch((e) => (e.status === 401 ? signOut('Your sign-in has ended. Sign in again.') : setOffline(e.message)));
  }, [token]); // eslint-disable-line
  useEffect(() => { if (!user) check(); }, [check]); // eslint-disable-line

  // Every signed-in call goes through here, so an ended session always returns to sign-in.
  const call = useCallback(async (path, options = {}) => {
    try { return await apiRequest(path, { ...options, token }); } catch (error) {
      if (error.status === 401) signOut('Your sign-in has ended. Sign in again.');
      throw error;
    }
  }, [token, signOut]);
  const signedIn = (r) => { saveToken(portal, r.token); setMessage(''); setToken(r.token); setUser(r.user); };

  if (token && !user && portal !== 'customer') return <main className="login"><section className="login-card"><p>Opening…</p><Notice>{offline}</Notice>{offline && <button className="btn" onClick={check}>Try again</button>}</section></main>;
  if (user?.mustChangePassword) return <ChangePassword token={token} user={user} forced onDone={setUser} onSignOut={() => signOut()} />;
  const session = { token, user, call, signOut, setUser, signedIn, message };
  if (!user && portal !== 'customer') return <LoginPage key={`${portal}-${start}`} portal={portal} start={['forgot', 'reset', ...(portal === 'hotel' ? ['signup'] : [])].includes(start) ? start : 'login'} onSignedIn={signedIn} message={message} />;
  return children(session);
}

function App() {
  const path = usePath();
  if (path[0] === 'hotel') return <Portal key="hotel" portal="hotel" start={path[1]}>{(s) => <HotelApp session={s} path={path.slice(1)} base="hotel" hotelId={s.user.hotelId} />}</Portal>;
  if (path[0] === 'admin') return <Portal key="admin" portal="superadmin" start={path[1]}>{(s) => <AdminApp session={s} path={path.slice(1)} />}</Portal>;
  return <Portal key="customer" portal="customer">{(s) => <CustomerApp session={s} path={path[0] === 'user' ? (path.length > 1 ? path.slice(1) : ['']) : path} />}</Portal>;
}
createRoot(document.getElementById('root')).render(<App />);
