// Calls to the FoodHub API, and the saved sign-in.
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

// The installed app talks to the live website. While developing (npm start) it talks to the API on
// this computer. EXPO_PUBLIC_API_URL overrides both.
export const LIVE_URL = 'https://foodhotel-liard.vercel.app';
const computer = Constants.expoConfig?.hostUri?.split(':')[0];
export const API_URL = (process.env.EXPO_PUBLIC_API_URL || (__DEV__ && computer ? `http://${computer}:4000` : LIVE_URL)).replace(/\/+$/, '');

export async function request(path, { method, body, token } = {}) {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 25000);
  let response; let result;
  try {
    response = await fetch(`${API_URL}/api${path}`, {
      method: method || (body ? 'POST' : 'GET'), signal: stop.signal,
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    result = await response.json();
  } catch {
    throw Object.assign(new Error(__DEV__ ? `Cannot reach ${API_URL}. Is the API running, and is the phone on the same Wi-Fi?` : 'No connection. Check your internet and try again.'), { offline: true });
  } finally { clearTimeout(timer); }
  if (!response.ok) throw Object.assign(new Error(result.error || 'Something went wrong'), { status: response.status, code: result.code, fields: result.fields });
  return result;
}
export const requestId = () => `m-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

// The sign-in is kept in the phone's encrypted store (Android Keystore), not in plain files.
const web = Platform.OS === 'web';
export const readToken = async () => { try { return web ? localStorage.getItem('token') : await SecureStore.getItemAsync('token'); } catch { return null; } };
export const saveToken = async (token) => {
  try {
    if (web) { if (token) localStorage.setItem('token', token); else localStorage.removeItem('token'); } else if (token) await SecureStore.setItemAsync('token', token); else await SecureStore.deleteItemAsync('token');
  } catch { /* stays signed in until the app closes */ }
};
export const readSaved = async (key) => { try { return JSON.parse(await AsyncStorage.getItem(key)); } catch { return null; } };
export const save = (key, value) => AsyncStorage.setItem(key, JSON.stringify(value)).catch(() => {});
