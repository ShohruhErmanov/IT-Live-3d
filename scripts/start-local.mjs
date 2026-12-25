#!/usr/bin/env node
/**
 * One-click local start (start.cmd): Docker Desktop, the database container, the API, the admin app and the site, then
 * the browser. Whatever already runs is reused, never restarted. Servers started here live as long as this window;
 * their output goes to logs/<name>.log. The database is left running.
 *
 * Messages are in Uzbek because the academy staff read them. `--no-open` skips opening the browser.
 */
import { spawn, spawnSync } from 'node:child_process';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const logDir = join(root, 'logs');
const isWindows = process.platform === 'win32';

function fail(message) {
  console.error(`\nXATO: ${message}`);
  process.exit(1);
}

if (!existsSync(join(root, '.env')))
  fail('.env fayli yo\'q. README.md dagi "Getting started" bo\'limiga qarang.');
if (!existsSync(join(root, 'node_modules'))) fail("kutubxonalar o'rnatilmagan. Avval: pnpm.cmd install");

const envFile = parseEnv(readFileSync(join(root, '.env'), 'utf8'));
const apiPort = process.env.API_PORT ?? envFile.API_PORT ?? '4000';
// The Vite configs read these two from the process environment only, not from .env.
const webPort = process.env.WEB_PORT ?? '5180';
const adminPort = process.env.ADMIN_PORT ?? '5181';

const siteUrl = `http://localhost:${webPort}`;
const services = [
  {
    name: 'api',
    label: 'API',
    url: `http://127.0.0.1:${apiPort}/api/v1/health`,
    marker: 'itla-api',
    command: 'pnpm dev:api',
  },
  {
    name: 'admin',
    label: 'Admin panel',
    url: `http://localhost:${adminPort}`,
    marker: '<title>IT LIVE: administrator paneli',
    command: 'pnpm dev:admin',
  },
  {
    name: 'web',
    label: 'Sayt',
    url: siteUrl,
    marker: '<title>IT LIVE ACADEMY 3D',
    command: 'pnpm dev:web',
  },
];

/** 'ours' = this project answers, 'other' = another program holds the port, 'down' = nothing listens. */
async function probe({ url, marker }) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(3000) });
    return (await response.text()).includes(marker) ? 'ours' : 'other';
  } catch (error) {
    return error?.cause?.code === 'ECONNREFUSED' ? 'down' : 'other';
  }
}

const docker = (args, options = {}) => spawnSync('docker', args, { cwd: root, encoding: 'utf8', ...options });

/** Returns an error text, or null when the database is ready. */
function startDatabase() {
  if (docker(['info'], { timeout: 10_000 }).status !== 0) {
    console.log("Docker yoqilmoqda, bu bir daqiqagacha cho'zilishi mumkin...");
    const started = docker(['desktop', 'start'], { timeout: 180_000 });
    if (started.error?.code === 'ENOENT')
      return "Docker topilmadi. Docker Desktop o'rnatilganini tekshiring.";
    if (started.status !== 0) return `Docker yoqilmadi. ${(started.stderr ?? '').trim()}`;
  }
  console.log('Baza yoqilmoqda...');
  const compose = ['compose', '-f', 'infrastructure/docker/docker-compose.yml', '--env-file', '.env'];
  const up = docker([...compose, 'up', '-d', '--wait'], { timeout: 180_000 });
  if (up.status !== 0) return `Baza yoqilmadi. ${(up.stderr ?? '').trim()}`;
  // Only changes that this database does not have yet; the data stays.
  const migrated = spawnSync('pnpm --filter @itla/api db:migrate', {
    cwd: root,
    encoding: 'utf8',
    shell: true,
  });
  return migrated.status === 0
    ? null
    : `Baza yangilanmadi. ${(migrated.stderr || migrated.stdout || '').trim()}`;
}

const running = new Map();
let stopping = false;

function startService(service) {
  const log = openSync(join(logDir, `${service.name}.log`), 'w');
  // A shell is needed because pnpm is a .cmd file on Windows; the command is a fixed string.
  const child = spawn(service.command, { cwd: root, shell: true, stdio: ['ignore', log, log] });
  closeSync(log);
  running.set(service.name, child);
  child.on('exit', () => {
    running.delete(service.name);
    if (stopping) return;
    console.error(`\nXATO: ${service.label} to'xtab qoldi. Sababi: logs/${service.name}.log`);
    if (running.size === 0) process.exitCode = 1;
  });
}

function stopAll() {
  if (stopping) return;
  stopping = true;
  for (const child of running.values()) {
    if (isWindows) spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    else child.kill();
  }
  process.exit(0);
}
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK']) {
  if (isWindows || signal !== 'SIGBREAK') process.on(signal, stopAll);
}

async function waitUntilReady(service) {
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline && running.has(service.name)) {
    if ((await probe(service)) === 'ours') return true;
    await new Promise((done) => setTimeout(done, 500));
  }
  return false;
}

/** Why the administrator talks or stays silent. Names of variables only, never their values. */
async function voiceStatus(apiWasRunning) {
  let voice;
  try {
    const response = await fetch(`http://127.0.0.1:${apiPort}/api/v1/receptionist/config`, {
      signal: AbortSignal.timeout(3000),
    });
    voice = (await response.json()).data.voice.output;
  } catch {
    return { ok: false, note: 'API javob bermadi' };
  }
  if (voice) return { ok: true, note: 'administrator gapiradi' };
  const isSet = (name) => Boolean((process.env[name] ?? envFile[name])?.trim());
  const provider = (process.env.AI_TTS_PROVIDER ?? envFile.AI_TTS_PROVIDER)?.trim();
  const missing = ['ELEVENLABS_API_KEY', 'ELEVENLABS_VOICE_ID'].filter((name) => !isSet(name));
  if (missing.length > 0 && (!provider || provider === 'none'))
    return { ok: false, note: `administrator gapirmaydi: .env faylida ${missing.join(' va ')} bo'sh` };
  return {
    ok: false,
    note: apiWasRunning
      ? 'API eski sozlama bilan ishlayapti: uning oynasini yoping va start.cmd ni qayta oching'
      : "admin paneldagi Sozlamalar bo'limi va logs/api.log ga qarang",
  };
}

console.log('IT LIVE ACADEMY 3D ishga tushirilmoqda...\n');

const databaseError = startDatabase();
if (databaseError) {
  console.error(`\nXATO: ${databaseError}`);
  console.error('Bazasiz 3D sayr ochiladi, lekin chat, arizalar va admin panel ishlamaydi.\n');
}

mkdirSync(logDir, { recursive: true });
const results = await Promise.all(
  services.map(async (service) => {
    const state = await probe(service);
    if (state === 'ours') return { ...service, ready: true, note: 'avvaldan ishlab turibdi' };
    if (state === 'other') return { ...service, ready: false, note: 'bu portni boshqa dastur band qilgan' };
    console.log(`${service.label} yoqilmoqda...`);
    startService(service);
    const ready = await waitUntilReady(service);
    return { ...service, ready, note: ready ? 'tayyor' : `yoqilmadi, logs/${service.name}.log ga qarang` };
  }),
);

console.log('');
for (const { label, url, ready, note } of results) {
  console.log(`  ${ready ? 'OK  ' : 'XATO'} ${label.padEnd(12)} ${url}  (${note})`);
}
console.log(`  ${databaseError ? 'XATO' : 'OK  '} Baza`);
if (results.find((result) => result.name === 'api').ready) {
  const { ok, note } = await voiceStatus(!running.has('api'));
  console.log(`  ${ok ? 'OK  ' : "YO'Q"} Ovoz         (${note})`);
}

if (databaseError || results.some((result) => !result.ready)) process.exitCode = 1;

if (results.find((result) => result.name === 'web').ready && !process.argv.includes('--no-open')) {
  if (isWindows) spawn('explorer.exe', [siteUrl], { stdio: 'ignore' }).unref();
  else console.log(`\nBrauzerda oching: ${siteUrl}`);
}

if (running.size > 0) {
  process.title = 'IT LIVE ACADEMY 3D'; // the pnpm shells overwrite the window title while starting
  console.log("\nBu oynani ochiq qoldiring: yopsangiz, sayt to'xtaydi. To'xtatish uchun Ctrl+C bosing.");
}
