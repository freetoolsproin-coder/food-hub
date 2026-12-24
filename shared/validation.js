// Account rules shared by the API and the web app, so the browser and the server always agree.
// The mobile number is the username and is unique across every login (customer, hotel, super admin).
// The password is a 6-digit PIN. Each validate function returns an error message, or '' when valid.

export const PIN_LENGTH = 6;

// Accepts "98765 43210", "+91 98765-43210" or "098765 43210" and returns "9876543210".
export function normalizeMobile(value) {
  let digits = String(value ?? '').replace(/[\s()-]/g, '');
  if (digits.startsWith('+91')) digits = digits.slice(3);
  else if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  return digits;
}

export function validateMobile(value) {
  const mobile = normalizeMobile(value);
  if (!mobile) return 'Enter your mobile number';
  if (!/^\d+$/.test(mobile)) return 'Mobile number can only contain digits';
  if (mobile.length !== 10) return 'Mobile number must be 10 digits';
  if (!/^[6-9]/.test(mobile)) return 'Mobile number must start with 6, 7, 8 or 9';
  return '';
}

export function validateName(value, label = 'name') {
  const name = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
  if (!name) return `Enter the ${label}`;
  if (name.length < 2) return 'Name must be at least 2 characters';
  if (name.length > 100) return 'Name can be at most 100 characters';
  if (!/\p{L}/u.test(name)) return 'Name must contain letters';
  if (!/^[\p{L}\p{M} .'-]+$/u.test(name)) return "Name can only contain letters, spaces, . ' and -";
  return '';
}

// Signing in only checks the shape, so the message never hints at why a PIN is wrong.
export function validatePin(value) {
  const pin = typeof value === 'string' ? value : '';
  if (!pin) return 'Enter the 6-digit password';
  if (!/^\d{6}$/.test(pin)) return 'Password must be exactly 6 digits';
  return '';
}

// Choosing a new PIN also refuses the ones people guess first.
export function validateNewPin(value, mobile = '') {
  const shape = validatePin(value);
  if (shape) return shape;
  if (/^(\d)\1{5}$/.test(value)) return 'Choose a password that is not one repeated digit';
  if ('01234567890'.includes(value) || '09876543210'.includes(value)) return 'Choose a password that is not a simple sequence';
  if (/^(\d\d)\1\1$/.test(value) || /^(\d{3})\1$/.test(value)) return 'Choose a password that is not a repeated pattern';
  if (mobile && normalizeMobile(mobile).includes(value)) return 'Password cannot be part of your mobile number';
  return '';
}

export function validateSignup({ name, mobile, pin }) {
  const errors = {};
  const nameError = validateName(name);
  const mobileError = validateMobile(mobile);
  const pinError = validateNewPin(pin, mobile);
  if (nameError) errors.name = nameError;
  if (mobileError) errors.mobile = mobileError;
  if (pinError) errors.pin = pinError;
  return errors;
}

export function validateLogin({ mobile, pin }) {
  const errors = {};
  const mobileError = validateMobile(mobile);
  const pinError = validatePin(pin);
  if (mobileError) errors.mobile = mobileError;
  if (pinError) errors.pin = pinError;
  return errors;
}
