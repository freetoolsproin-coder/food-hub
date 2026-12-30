// Calls to the API, and the saved sign-in for each of the three logins.
import { isStaffApp } from './staff-device.js';

const API_URL = isStaffApp() ? '' : (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

export async function apiRequest(path, { method, token, body, hotelId } = {}) {
  let response;
  try {
    response = await fetch(`${API_URL}/api${path}`, {
      method: method || (body ? 'POST' : 'GET'),
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(hotelId ? { 'X-Hotel-Id': hotelId } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  } catch {
    throw Object.assign(new Error('Cannot reach the server. Check the connection, and that the FoodHub API window is running.'), { offline: true });
  }
  let result;
  try { result = await response.json(); } catch {
    throw Object.assign(new Error('The server did not answer properly. Check that the FoodHub API window is running.'), { offline: true });
  }
  if (!response.ok) throw Object.assign(new Error(result.error || 'Something went wrong'), { status: response.status, fields: result.fields, code: result.code, portal: result.portal });
  return result;
}

// Each login keeps its own saved session, so the hotel, admin and customer pages can be
// open side by side in one browser.
const key = (portal) => `fh-session-${portal}`;
export const readToken = (portal) => { try { return localStorage.getItem(key(portal)) || ''; } catch { return ''; } };
export const saveToken = (portal, token) => { try { if (token) localStorage.setItem(key(portal), token); else localStorage.removeItem(key(portal)); } catch { /* private window: signed in until the tab closes */ } };

export const requestId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`);
