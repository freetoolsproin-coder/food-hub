import { spawnSync } from 'node:child_process';
import { isIPv6 } from 'node:net';
import { fileURLToPath } from 'node:url';

try {
  process.loadEnvFile?.(fileURLToPath(new URL('./.env', import.meta.url)));
} catch (error) {
  if (error.code !== 'ENOENT') console.warn(`Could not read server/.env: ${error.message}`);
}

const port = process.env.PORT || 4000;
let host = process.env.FOODHUB_LISTEN_HOST || 'localhost';
if (host === '0.0.0.0') host = '127.0.0.1';
if (host === '::') host = '::1';
const url = `http://${isIPv6(host) ? `[${host}]` : host}:${port}`;
const response = await fetch(`${url}/api/health`, {
  redirect: 'manual',
  signal: AbortSignal.timeout(1500),
}).catch(() => null);

if (response) {
  const health = await response.json().catch(() => null);
  if (response.ok && health?.ok === true && health.service === 'FoodHub API') {
    console.log(`FoodHub API is already running at ${url}.`);
  } else {
    console.error(`Another service is using ${url}. Free that port before starting FoodHub.`);
    process.exitCode = 1;
  }
} else {
  const watcher = spawnSync(process.execPath, ['--watch-path=src', '--watch-path=../shared', 'src/index.js'], {
    stdio: 'inherit',
  });
  if (watcher.error) throw watcher.error;
  process.exitCode = watcher.status ?? 1;
}
