import { Platform } from 'react-native';

// Android emulator: 10.0.2.2 is this computer. On a real phone set EXPO_PUBLIC_API_URL to
// http://<computer-ip>:4000 and restart Expo.
const defaultHost = Platform.OS === 'android' ? '10.0.2.2' : 'localhost';
const API_URL = (process.env.EXPO_PUBLIC_API_URL || `http://${defaultHost}:4000`).replace(/\/+$/, '');

export async function request(path, { method, body, token } = {}) {
  let response;
  let result;
  try {
    response = await fetch(`${API_URL}/api${path}`, {
      method: method || (body ? 'POST' : 'GET'),
      headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    result = await response.json();
  } catch {
    throw new Error(`Cannot reach the server at ${API_URL}. Check that it is running and that the phone is on the same Wi-Fi.`);
  }
  if (!response.ok) throw Object.assign(new Error(result.error || 'Something went wrong'), { status: response.status, code: result.code, fields: result.fields });
  return result;
}
export const requestId = () => `m-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
