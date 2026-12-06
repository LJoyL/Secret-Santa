import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 4600 + Math.floor(Math.random() * 300);
const BASE = `http://127.0.0.1:${PORT}`;
const tmp = mkdtempSync(path.join(tmpdir(), 'secret-santa-test-'));

let failures = 0;

function check(label, cond, extra) {
  if (cond) {
    console.log(`✅ ${label}`);
  } else {
    failures++;
    console.log(`❌ ${label}${extra ? ' — ' + JSON.stringify(extra) : ''}`);
  }
}

async function call(method, p, body) {
  const res = await fetch(BASE + p, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

const server = spawn('node', ['server.js'], {
  cwd: ROOT,
  env: { ...process.env, PORT: String(PORT), DATA_FILE: path.join(tmp, 'data.json') },
  stdio: 'ignore',
});

async function waitForServer() {
  for (let i = 0; i < 50; i++) {
    try {
      const res = await fetch(BASE + '/api/state');
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('Serveur non démarré');
}

try {
  await waitForServer();

  const s = await call('PUT', '/api/settings', { eventName: 'Noël 2025', date: '2025-12-25', budget: '20' });
  check('settings (date + budget)', s.status === 200 && s.data.settings.date === '2025-12-25' && s.data.settings.budget === '20', s);
  check('invalid date rejected', (await call('PUT', '/api/settings', { date: '25/12/2025' })).status === 400);
  check('invalid budget rejected', (await call('PUT', '/api/settings', { budget: 'abc' })).status === 400);

  const adults = [];
  for (const name of ['Alice', 'Bob', 'Chloé']) adults.push((await call('POST', '/api/participants', { name, gives: true })).data);
  const kids = [];
  for (const name of ['Léa', 'Tom', 'Zoé']) kids.push((await call('POST', '/api/participants', { name, gives: false })).data);
  check('3 adults + 3 kids added', adults.length === 3 && kids.length === 3 && kids.every((k) => k.gives === false));
  check('duplicate rejected', (await call('POST', '/api/participants', { name: 'alice' })).status === 409);

  const w = await call('POST', `/api/participants/${kids[0].id}/wishes`, { text: 'Une peluche' });
  check('kid wish added', w.status === 201 && w.data.wishes.length === 1, w);

  const draw = await call('POST', '/api/draw', {});
  check('draw ok', draw.status === 200 && draw.data.drawn === true, draw);

  const adultRecipients = [];
  const kidRecipients = [];
  let ok = true;
  for (const g of adults) {
    const r = await call('GET', `/api/assignment/${g.id}`);
    if (r.status !== 200 || !r.data.adult || !r.data.kid || r.data.adult.id === g.id) ok = false;
    else {
      adultRecipients.push(r.data.adult.id);
      kidRecipients.push(r.data.kid.id);
    }
  }
  check('each adult: 1 adult recipient (not self) + 1 kid recipient', ok);
  check('adults derangement + kids bijection', new Set(adultRecipients).size === 3 && new Set(kidRecipients).size === 3);
  check('kids never give', (await call('GET', `/api/assignment/${kids[0].id}`)).status === 404);

  const extra = await call('POST', '/api/participants', { name: 'Nina', gives: false });
  const bad = await call('POST', '/api/draw', {});
  check('mismatched adults/kids rejected', bad.status === 400, bad);
  await call('DELETE', `/api/participants/${extra.data.id}`);

  const html = await fetch(BASE + '/');
  check('frontend served', html.status === 200 && (await html.text()).includes('Secret Santa'));
  check('reset draw', (await call('POST', '/api/reset-draw', {})).data.drawn === false);
} catch (err) {
  failures++;
  console.log('❌ Erreur:', err.message);
} finally {
  server.kill();
  rmSync(tmp, { recursive: true, force: true });
}

console.log(failures === 0 ? '\n🎉 SMOKE TESTS PASSED' : `\n💥 ${failures} TEST(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
