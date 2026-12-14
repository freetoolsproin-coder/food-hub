// In development the API runs on port 4000; in a build it is served from the same site under /api.
const API_URL = (import.meta.env.VITE_API_URL ?? (import.meta.env.DEV ? 'http://localhost:4000' : '')).replace(/\/+$/, '');

async function request(url, options, action) {
  let response;
  try {
    response = await fetch(url, options);
  } catch (error) {
    if (error instanceof TypeError) {
      throw new Error(`Cannot reach the FoodHub API at ${API_URL || window.location.origin}. Start the server with "npm run dev" in the server folder, and check VITE_API_URL if it is running elsewhere.`);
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
    if (result.fields) error.fields = result.fields;
    throw error;
  }
  return result;
}

export async function authRequest(path, body, token) {
  return request(`${API_URL}/api/auth/${path}`, {
    method: body ? 'POST' : 'GET',
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  }, 'Authentication request');
}

export async function orderRequest(path, token, body) {
  return request(`${API_URL}/api/orders${path}`, {
    method: body ? 'POST' : 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  }, 'Order request');
}

// Generic helper for other API calls (catalogue, admin).
export async function apiRequest(path, { method = 'GET', token, body } = {}) {
  return request(`${API_URL}/api${path}`, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  }, 'Request');
}
