import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const data = new URL('../server/data/staff-apk-test/', import.meta.url);
const credentials = new URL('../server/data/foodhub-staff-test-credentials.json', import.meta.url);
mkdirSync(data, { recursive: true });

if (!existsSync(credentials)) {
  const password = () => `Aa${randomBytes(12).toString('hex')}7`;
  const accounts = [
    { portal: 'Admin', mobile: '9000000710', password: password(), changeOnFirstSignIn: true },
    { portal: 'Hotel', mobile: '9000000711', password: password(), changeOnFirstSignIn: true },
  ];
  writeFileSync(credentials, JSON.stringify({ server: 'This computer over USB', pairingCommand: 'adb reverse tcp:4002 tcp:4002', accounts }, null, 2) + '\n', { flag: 'wx' });
}

const { accounts: [admin, hotel] } = JSON.parse(readFileSync(credentials, 'utf8'));
// This app uses its own local test data and leaves external payment and message providers disabled.
for (const name of Object.keys(process.env)) {
  if (/(?:^|_)(?:DATABASE_URL|POSTGRES_URL)$/.test(name) || /^(VERCEL|RAZORPAY|SMTP_|RESEND_|WHATSAPP_|HOTEL_|SUPERADMIN_)/.test(name)) delete process.env[name];
}
Object.assign(process.env, {
  DATA_DIR: fileURLToPath(data), PORT: '4002', FOODHUB_LISTEN_HOST: '127.0.0.1', NODE_ENV: 'development',
  SUPERADMIN_MOBILE: admin.mobile, SUPERADMIN_PASSWORD: admin.password, SUPERADMIN_NAME: 'Staff Test Admin',
  HOTEL_MOBILE: hotel.mobile, HOTEL_PASSWORD: hotel.password, HOTEL_NAME: 'Staff Test Counter',
});
process.loadEnvFile = undefined;
await import('../server/src/index.js');
