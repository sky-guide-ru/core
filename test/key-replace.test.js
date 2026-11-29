// Замена ключа Hypixel со страницы «Ключ Hypixel»: проверка нового ключа, снятие паузы, сброс ошибки старого ключа
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createKeyed, checkKey } from '../src/hypixel.js';
import { createApiStats, installFetchTracking } from '../src/lib/api-stats.js';

const res = (status, body = {}, headers = {}) => ({ ok: status < 400, status, headers: new Headers(headers), json: async () => body });

test('checkKey: 200 — ключ рабочий, лимит из заголовков; ключ уходит в заголовке API-Key', async () => {
  let seen;
  const r = await checkKey(' abc ', { fetcher: async (url, init) => { seen = { url, init }; return res(200, { success: true }, { 'RateLimit-Limit': '300', 'RateLimit-Remaining': '299', 'RateLimit-Reset': '120' }); } });
  assert.deepEqual(r, { ok: true, status: 200, limit: 300, remaining: 299, resetSec: 120 });
  assert.match(seen.url, /\/v2\/counts$/);
  assert.equal(seen.init.headers['API-Key'], 'abc');
  assert.equal(seen.init.sbNoTrack, true);
});

test('checkKey: 403 — причина от Hypixel; 429 — ключ рабочий; нет связи — понятная ошибка', async () => {
  assert.deepEqual(await checkKey('x', { fetcher: async () => res(403, { success: false, cause: 'Invalid API key' }) }), { ok: false, status: 403, cause: 'Invalid API key' });
  assert.equal((await checkKey('x', { fetcher: async () => res(429, {}) })).ok, true);
  const down = await checkKey('x', { fetcher: async () => { throw new TypeError('fetch failed'); } });
  assert.equal(down.ok, false);
  assert.equal(down.cause, 'Нет связи с Hypixel');
});

test('createKeyed.resetPause: пауза после 429 снимается и стирается из файла', async () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'sb-pause-')), 'p.json');
  const now = 1_000_000;
  fs.writeFileSync(file, JSON.stringify({ until: now + 3600_000, daily: true }));
  const k = createKeyed({ apiKey: () => 'k', clock: () => now, pauseFile: file, fetcher: async () => ({ ok: true }) });
  assert.ok(k.paused());
  k.resetPause();
  assert.equal(k.paused(), null);
  assert.equal(fs.existsSync(file), false);
  assert.deepEqual(await k.call('/skyblock/profiles?uuid=a'), { ok: true });
});

test('apiStats.keyReplaced: ошибка старого ключа сброшена, лимит нового записан', () => {
  let now = 10;
  const s = createApiStats({ clock: () => now });
  s.record('https://api.hypixel.net/v2/skyblock/profiles?uuid=a', { status: 403, error: 'HTTP 403: Invalid API key' });
  assert.ok(s.snapshot().hypixel.keyErrorAt);
  now = 20;
  s.keyReplaced({ limit: 300, remaining: 299, resetSec: 100 });
  const h = s.snapshot().hypixel;
  assert.equal(h.keyErrorAt, 0);
  assert.equal(h.keyError, null);
  assert.equal(h.keyOkAt, 20);
  assert.equal(h.limit, 300);
});

test('fetch с sbNoTrack не попадает в учёт', async () => {
  const s = createApiStats();
  const target = { fetch: async () => res(403, { cause: 'Invalid API key' }) };
  installFetchTracking(s, target);
  await target.fetch('https://api.hypixel.net/v2/counts', { sbNoTrack: true });
  assert.equal(s.snapshot().sources.length, 0);
  await target.fetch('https://api.hypixel.net/v2/skyblock/profiles?uuid=a');
  assert.equal(s.snapshot().sources.length, 1);
});
