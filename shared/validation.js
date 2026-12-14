// Account validation rules shared by the API (server/src/index.js) and the web app,
// so the browser and the server always agree. Each function returns an error message,
// or '' when the value is valid.

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;

export function normalizeEmail(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

export function validateName(value) {
  const name = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
  if (!name) return 'Enter your full name';
  if (name.length < 2) return 'Name must be at least 2 characters';
  if (name.length > 100) return 'Name can be at most 100 characters';
  if (!/\p{L}/u.test(name)) return 'Name must contain letters';
  if (!/^[\p{L}\p{M} .'-]+$/u.test(name)) return "Name can only contain letters, spaces, . ' and -";
  return '';
}

export function validateEmail(value) {
  const email = normalizeEmail(value);
  if (!email) return 'Enter your email address';
  if (email.length > 254) return 'Email address is too long';
  const [local, domain, extra] = email.split('@');
  const domainOk = domain && /^(?!-)[a-z0-9-]+(\.(?!-)[a-z0-9-]+)*\.[a-z]{2,}$/.test(domain) && !/-\./.test(domain);
  const localOk = local && local.length <= 64 && /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/.test(local)
    && !local.startsWith('.') && !local.endsWith('.') && !local.includes('..');
  if (extra !== undefined || !localOk || !domainOk) return 'Enter a valid email address, like name@example.com';
  return '';
}

// For sign-up and password reset. Sign-in only checks that a password was entered,
// so accounts created under older rules can still sign in.
export function validateNewPassword(password, { email = '', name = '' } = {}) {
  if (typeof password !== 'string' || !password) return 'Enter a password';
  if (password.length < PASSWORD_MIN) return `Password must be at least ${PASSWORD_MIN} characters`;
  if (password.length > PASSWORD_MAX) return `Password can be at most ${PASSWORD_MAX} characters`;
  if (password.trim() !== password) return 'Password cannot start or end with a space';
  if (!/\p{L}/u.test(password) || !/\d/.test(password)) return 'Password must include at least one letter and one number';
  if (/^(.)\1+$/.test(password)) return 'Password cannot be one repeated character';
  const lower = password.toLowerCase();
  const emailName = normalizeEmail(email).split('@')[0];
  if ((emailName.length >= 3 && lower.includes(emailName)) || lower === normalizeEmail(email)) return 'Password cannot contain your email address';
  const firstName = (name || '').trim().split(/\s+/)[0]?.toLowerCase() || '';
  if (firstName.length >= 3 && lower === firstName + lower.slice(firstName.length) && /^\d*$/.test(lower.slice(firstName.length))) return 'Password is too easy to guess. Avoid using just your name';
  if (['password1', 'password123', '12345678a', 'qwerty123', 'abc12345', 'welcome1', 'admin123'].includes(lower)) return 'This password is too common. Choose another';
  return '';
}

export function validateSignup({ name, email, password }) {
  const errors = {};
  const nameError = validateName(name);
  const emailError = validateEmail(email);
  const passwordError = validateNewPassword(password, { email, name });
  if (nameError) errors.name = nameError;
  if (emailError) errors.email = emailError;
  if (passwordError) errors.password = passwordError;
  return errors;
}

export function validateLogin({ email, password }) {
  const errors = {};
  const emailError = validateEmail(email);
  if (emailError) errors.email = emailError;
  if (typeof password !== 'string' || !password) errors.password = 'Enter your password';
  else if (password.length > PASSWORD_MAX) errors.password = 'Email or password is incorrect';
  return errors;
}
