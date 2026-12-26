// Account rules shared by the API and the web app, so the browser and the server always agree.
// The mobile number is the user name and is unique across every login (user, hotel, super admin).
// Email is optional. Each validate function returns an error message, or '' when valid.

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 64; // long pass phrases and password managers are welcome
export const PASSWORD_HINT = 'At least 8 characters';

// Accepts "98765 43210", "+91 98765-43210" or "098765 43210" and returns "9876543210".
export function normalizeMobile(value) {
  let digits = String(value ?? '').replace(/[\s()-]/g, '');
  if (digits.startsWith('+91')) digits = digits.slice(3);
  else if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  return digits;
}
export const normalizeEmail = (value) => String(value ?? '').trim().toLowerCase();

export function validateMobile(value) {
  const mobile = normalizeMobile(value);
  if (!mobile) return 'Enter your mobile number';
  if (!/^\d+$/.test(mobile)) return 'Mobile number can only have digits';
  if (mobile.length !== 10) return `Mobile number must be 10 digits. You entered ${mobile.length}.`;
  if (!/^[6-9]/.test(mobile)) return 'Mobile number must start with 6, 7, 8 or 9';
  return '';
}

// Optional: an empty email is fine.
export function validateEmail(value) {
  const email = normalizeEmail(value);
  if (!email) return '';
  if (email.length > 254) return 'Email is too long';
  if (!email.includes('@')) return 'Email must have an @, like name@example.com';
  if (!/^[a-z0-9_%+-]+(\.[a-z0-9_%+-]+)*@([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(email)) return 'Enter a full email, like name@example.com';
  return '';
}

export function validateName(value, label = 'name') {
  const name = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
  if (!name) return `Enter the ${label}`;
  if (name.length < 2) return 'Name must be at least 2 letters';
  if (name.length > 100) return 'Name can be at most 100 letters';
  if (!/\p{L}/u.test(name)) return 'Name must have letters';
  if (!/^[\p{L}\p{M} .'-]+$/u.test(name)) return "Name can only have letters, spaces, . ' and -";
  return '';
}

const common = ['password', 'passw0rd', 'p@ssword', 'welcome1', '1q2w3e', '1qaz2wsx', 'asdfgh', 'india123', 'krishna', 'ganesh', 'sairam', 'jaishree', 'foodhub', 'qwerty', 'abc123', 'admin123', 'welcome', 'iloveyou', 'letmein', '12345678', '11111111'];
// The separate checks, so the sign-up page can tick them off one by one.
export const passwordChecks = (value) => {
  const v = typeof value === 'string' ? value : '';
  return { length: v.length >= PASSWORD_MIN && v.length <= PASSWORD_MAX, letter: /[a-z]/i.test(v), number: /\d/.test(v) };
};

export function validateNewPassword(value, { mobile = '', name = '', email = '' } = {}) {
  const password = typeof value === 'string' ? value : '';
  if (!password) return 'Enter a password';
  if (/\s/.test(password)) return 'Password cannot have spaces';
  if (password.length < PASSWORD_MIN) return `Password is too short. Use at least ${PASSWORD_MIN} characters.`;
  if (password.length > PASSWORD_MAX) return `Password can be at most ${PASSWORD_MAX} characters`;
  const checks = passwordChecks(password);
  if (!checks.letter) return 'Add at least one letter';
  if (!checks.number) return 'Add at least one number';
  const lower = password.toLowerCase();
  if (common.some((word) => lower.startsWith(word)) || /^(.)\1+$/.test(lower) || /^([a-z])\1+\d+$/.test(lower)) return 'This password is too easy to guess';
  if (mobile && normalizeMobile(mobile).length === 10 && lower.includes(normalizeMobile(mobile).slice(-6))) return 'Password cannot have your mobile number in it';
  const first = String(name).trim().split(/\s+/)[0]?.toLowerCase() || '';
  if (first.length >= 4 && lower.startsWith(first) && /^\d*$/.test(lower.slice(first.length))) return 'Password cannot be just your name and numbers';
  const box = normalizeEmail(email).split('@')[0];
  if (box.length >= 4 && lower.includes(box)) return 'Password cannot have your email in it';
  return '';
}

// Passwords made before the 8-character rule were 6 digits. They still work for one sign-in, after
// which the app asks for a new one.
export const isOldPin = (value) => /^\d{6}$/.test(String(value ?? ''));
export const isEasyPin = (pin) => /^(\d)\1{5}$/.test(pin) || '01234567890'.includes(pin) || '09876543210'.includes(pin) || /^(\d\d)\1\1$/.test(pin) || /^(\d{3})\1$/.test(pin);

export function validateLogin({ mobile, email, password }) {
  const errors = {};
  const hasEmail = Boolean(normalizeEmail(email));
  const mobileError = !normalizeMobile(mobile) && hasEmail ? '' : validateMobile(mobile);
  const emailError = validateEmail(email);
  if (mobileError) errors.mobile = mobileError;
  if (emailError) errors.email = emailError;
  if (typeof password !== 'string' || !password) errors.password = 'Enter your password';
  else if (password.length > PASSWORD_MAX) errors.password = `Password can be at most ${PASSWORD_MAX} characters`;
  return errors;
}

export function validateSignup({ name, mobile, email, password }) {
  const errors = {};
  const checks = { name: validateName(name), mobile: validateMobile(mobile), email: validateEmail(email), password: validateNewPassword(password, { mobile, name, email }) };
  for (const [key, message] of Object.entries(checks)) if (message) errors[key] = message;
  return errors;
}

// One box for "mobile number or email". Returns what to send, and a message when it is neither.
export function readLoginName(value) {
  const text = String(value ?? '').trim();
  if (!text) return { error: 'Enter your mobile number or email' };
  if (/[a-z@]/i.test(text)) return { email: normalizeEmail(text), mobile: '', error: validateEmail(text) };
  return { mobile: normalizeMobile(text), email: '', error: validateMobile(text) };
}
export const validateCode = (value) => (!value ? 'Enter the reset code' : /^\d{6}$/.test(value) ? '' : 'Reset code must be 6 digits');
export const validateRepeat = (password, repeat) => (!repeat ? 'Type the password again' : password !== repeat ? 'The two passwords do not match' : '');
