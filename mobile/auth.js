import { Platform } from 'react-native';

const defaultHost = Platform.OS === 'android' ? '10.0.2.2' : 'localhost';
const API_URL = (process.env.EXPO_PUBLIC_API_URL || `http://${defaultHost}:4000`).replace(/\/+$/, '');

async function request(path, method, body, token, action) {
  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error(`Cannot reach the FoodHub API at ${API_URL}. Start the server and set EXPO_PUBLIC_API_URL to your computer's LAN URL on a physical phone, then restart Expo.`);
    }
    throw error;
  }

  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error('The FoodHub API returned an invalid response. Check that the server is running.');
  }
  if (!response.ok) {
    const error = new Error(result.error || `${action} failed`);
    error.status = response.status;
    throw error;
  }
  return result;
}

export const authRequest = (action, body, token) => request(`/api/auth/${action}`, 'POST', body, token, 'Authentication request');
export const orderRequest = (token, body) => request('/api/orders', body ? 'POST' : 'GET', body, token, 'Order request');
