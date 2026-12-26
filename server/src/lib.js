// Shared server helpers: password hashing, sessions, attempt limits, access checks, activity log.
import { createHash, randomBytes, randomInt, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { db, save } from './store.js';
import { normalizeEmail } from '../../shared/validation.js';

const scrypt = promisify(scryptCallback);
const HOUR = 60 * 60 * 1000;
const sessionLife = { customer: 30 * 24 * HOUR, hotel: 7 * 24 * HOUR, superadmin: 12 * HOUR };

export const newId = (prefix = '') => prefix + randomBytes(8).toString('hex');
export const cleanText = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
export const hashToken = (token) => createHash('sha256').update(token).digest('hex');
export const findUserById = (id) => db.users.find((u) => u.id === id);
export const findUserByMobile = (mobile) => db.users.find((u) => u.mobile && u.mobile === mobile);
// Old email-only accounts have no mobile number and are not logins any more.
export const findUserByEmail = (email) => db.users.find((u) => u.mobile && u.email && u.email === normalizeEmail(email));
export const findHotel = (id) => db.restaurants.find((r) => r.id === id);

// An error the client should see as-is.
export class ApiError extends Error {
  constructor(status, message, extra = {}) { super(message); this.status = status; this.extra = extra; }
}
export const fail = (status, message, extra) => { throw new ApiError(status, message, extra); };
// Lets route handlers throw, whether they are async or not.
export const route = (handler) => async (req, res, next) => { try { await handler(req, res, next); } catch (error) { next(error); } };

export function publicUser(user) {
  return {
    id: user.id, name: user.name, mobile: user.mobile, email: user.email || '', role: user.role,
    ...(user.role === 'hotel' ? { hotelId: user.hotelId, hotelName: findHotel(user.hotelId)?.name } : {}),
    ...(user.role === 'customer' ? { addresses: user.addresses || [], favourites: user.favourites || [] } : {}),
    mustChangePassword: Boolean(user.mustChangePin),
  };
}

// scrypt settings. Version 2 follows OWASP (N=2^15, r=8, p=3); older passwords are moved to it at
// the next sign-in.
const KDF = { 1: { N: 16384, r: 8, p: 1 }, 2: { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 } };
export const KDF_NOW = 2;
export async function hashPassword(password, salt = randomBytes(16), kdf = KDF_NOW) {
  const hash = await scrypt(password, salt, 64, KDF[kdf]);
  return { salt: salt.toString('hex'), passwordHash: hash.toString('hex'), kdf };
}
export async function passwordMatches(password, user) {
  if (!user?.salt || !user?.passwordHash) return false;
  const { passwordHash } = await hashPassword(password, Buffer.from(user.salt, 'hex'), user.kdf || 1);
  const a = Buffer.from(user.passwordHash, 'hex');
  const b = Buffer.from(passwordHash, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}
const LETTERS = 'abcdefghjkmnpqrstuvwxyz'; // no i, l or o: they look like numbers
const pick = (set) => set[randomInt(set.length)];
// A one-time password that is easy to read out on the phone, like "kmtr4829xv".
export const randomPassword = () => Array.from('aaaa####aa', (c) => pick(c === '#' ? '23456789' : LETTERS)).join('');
export const randomCode = () => String(randomInt(0, 1000000)).padStart(6, '0');

export function createSession(user) {
  const now = Date.now();
  for (const [key, s] of Object.entries(db.sessions)) if (s.expiresAt <= now) delete db.sessions[key];
  const token = randomBytes(32).toString('hex');
  // Only a hash is stored, so a copied data file cannot be used to sign in.
  db.sessions[hashToken(token)] = { userId: user.id, expiresAt: now + sessionLife[user.role] };
  save();
  return { token, user: publicUser(user) };
}
export function endSessionsFor(userId, exceptKey) {
  for (const [key, s] of Object.entries(db.sessions)) if (s.userId === userId && key !== exceptKey) delete db.sessions[key];
}

// ---------- attempt limits ----------
// Saved with the other data, so the limit holds across restarts and across copies of the server.
export function limiter(name, max, windowMs) {
  const idOf = (key) => hashToken(`${name}:${key}`).slice(0, 24);
  return {
    // Counts this attempt first, then says whether it is allowed, so parallel guesses cannot slip through.
    allow(key) {
      const now = Date.now();
      for (const [k, e] of Object.entries(db.attempts)) if (e.resetAt <= now) delete db.attempts[k];
      const entry = (db.attempts[idOf(key)] ||= { count: 0, resetAt: now + windowMs });
      entry.count += 1;
      save();
      return entry.count <= max;
    },
    clear(key) { delete db.attempts[idOf(key)]; save(); },
    left(key) { return Math.max(0, max - (db.attempts[idOf(key)]?.count || 0)); },
    minutes(key) { return Math.max(1, Math.ceil(((db.attempts[idOf(key)]?.resetAt || 0) - Date.now()) / 60000)); },
  };
}

// ---------- access ----------
export function requireAuth(...roles) {
  return (req, res, next) => {
    const token = req.get('authorization')?.match(/^Bearer ([\da-f]{64})$/i)?.[1];
    const key = token && hashToken(token.toLowerCase());
    const session = key && db.sessions[key];
    const user = session && session.expiresAt > Date.now() ? findUserById(session.userId) : null;
    if (!user || user.blocked) return res.status(401).json({ error: 'Please sign in to continue' });
    if (roles.length && !roles.includes(user.role)) return res.status(403).json({ error: 'This login does not have access to this page' });
    if (user.mustChangePin && !req.allowPasswordChange) return res.status(403).json({ error: 'Set your own password first', code: 'change-password' });
    req.user = user;
    req.sessionKey = key;
    return next();
  };
}
export const forPasswordChange = (req, _res, next) => { req.allowPasswordChange = true; next(); };

// Hotel pages: a hotel login always works on its own hotel; the super admin names one in X-Hotel-Id.
export const requireHotel = [requireAuth('hotel', 'superadmin'), (req, res, next) => {
  const id = req.user.role === 'hotel' ? req.user.hotelId : req.get('x-hotel-id');
  req.hotel = findHotel(id);
  if (!req.hotel) return res.status(400).json({ error: 'Choose a hotel first' });
  if (req.user.role === 'hotel' && req.hotel.active === false) return res.status(403).json({ error: 'This hotel has been switched off by the super admin' });
  return next();
}];

// ---------- activity log ----------
export function audit(user, action, detail, hotelId = null) {
  db.audit.push({ at: new Date().toISOString(), by: user?.name || 'System', role: user?.role || 'system', action, detail, hotelId });
  if (db.audit.length > 5000) db.audit.splice(0, db.audit.length - 5000);
}
