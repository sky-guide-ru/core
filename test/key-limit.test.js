// Бережём лимит ключа Hypixel: склейка одинаковых запросов, пауза после 429, учёт расхода, 429 без многочасового ожидания
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createKeyed } from '../src/hypixel.js';
import { createKeyUsage } from '../src/lib/key-usage.js';
import { getJson } from '../src/http.js';
import { state } from '../src/state.js';

const err429 = (cause, sec) => Object.assign(new Error(`HTTP 429: ${cause}`), { status: 429, retryAfterSec: sec, cause429: cause });

test('createKeyed: одинаковые запросы, пока первый летит, уходят один раз', async () => {
  let calls = 0, release;
  const usage = createKeyUsage();
  const k = createKeyed({ apiKey: () => 'k', usage, fetcher: () => { calls++; return new Promise(r => { release = r; }); } });
  const a = k.call('/skyblock/profiles?uuid=abc'), b = k.call('/skyblock/profiles?uuid=abc');
  await new Promise(r => setImmediate(r));
  release({ ok: true });
  assert.deepEqual(await a, { ok: true });
  assert.deepEqual(await b, { ok: true });
  assert.equal(calls, 1);
  assert.equal(usage.today().deduped, 1);
  const c = k.call('/skyblock/profiles?uuid=abc');
  await new Promise(r => setImmediate(r));
  release({});
  await c;
  assert.equal(calls, 2, 'после ответа следующий запрос уходит заново');
});

test('createKeyed: после суточного 429 ключ на паузе до сброса, запросы не уходят', async () => {
  let now = 1_000_000, calls = 0;
  const usage = createKeyUsage({ clock: () => now });
  const k = createKeyed({ apiKey: () => 'k', usage, clock: () => now, fetcher: async () => { calls++; throw err429('Daily developer key throttle', 34800); } });
  await assert.rejects(k.call('/skyblock/profiles?uuid=a'), e => e.code === 'RATE' && /суточный/.test(e.message) && e.limitedUntil === now + 34800_000);
  assert.equal(k.paused().daily, true);
  await assert.rejects(k.call('/skyblock/garden?profile=p'), e => e.code === 'RATE');
  assert.equal(calls, 1, 'на паузе в Hypixel больше не ходим');
  assert.equal(usage.today().limited, 1);
  now += 34801_000;
  assert.equal(k.paused(), null, 'после сброса пауза снята');
});

test('createKeyed: обычный 429 без срока — пауза 5 минут', async () => {
  const now = 0;
  const k = createKeyed({ apiKey: () => 'k', clock: () => now, fetcher: async () => { throw err429('Key throttle', 0); } });
  await assert.rejects(k.call('/player?uuid=a'), e => e.code === 'RATE');
  assert.equal(k.paused().until, 300_000);
  assert.equal(k.paused().daily, false);
});

test('createKeyed: расход делится на свой профиль и чужие, по видам запросов', async () => {
  const usage = createKeyUsage();
  const k = createKeyed({ apiKey: () => 'k', usage, fetcher: async () => ({}) });
  k.setOwner('aaaa-bbbb', 'prof1');
  await k.call('/skyblock/profiles?uuid=aaaabbbb');
  await k.call('/skyblock/garden?profile=prof1');
  await k.call('/skyblock/profiles?uuid=zzz');
  await k.call('/player?uuid=zzz');
  const t = usage.today();
  assert.equal(t.total, 4);
  assert.deepEqual(t.who, { own: 2, others: 2 });
  assert.deepEqual(t.kind, { profiles: 2, garden: 1, player: 1 });
  assert.equal(k.recent(), 4);
});

test('createKeyed: без ключа — ошибка NO_KEY', () => {
  const k = createKeyed({ apiKey: () => '' });
  assert.throws(() => k.call('/player?uuid=a'), e => e.code === 'NO_KEY');
});

test('getJson: 429 с долгим Retry-After не ждёт часами, а сразу отдаёт ошибку со сроком', async () => {
  const real = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls++; return new Response(JSON.stringify({ success: false, cause: 'Daily developer key throttle' }), { status: 429, headers: { 'retry-after': '34800' } }); };
  try {
    const t0 = Date.now();
    await assert.rejects(getJson('https://api.hypixel.net/v2/skyblock/profiles?uuid=a'), e => e.status === 429 && e.retryAfterSec === 34800 && /Daily/.test(e.cause429));
    assert.ok(Date.now() - t0 < 2000);
    assert.equal(calls, 1);
  } finally { globalThis.fetch = real; }
});

test('createDiskCache: ответ переживает перезапуск, старый не отдаётся', async () => {
  const fs = await import('node:fs'), os = await import('node:os'), path = await import('node:path');
  const { createDiskCache } = await import('../src/lib/disk-cache.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sb-dc-'));
  let now = 1000;
  const a = createDiskCache({ dir, clock: () => now });
  await a.set('p_ABC', { profiles: [1] });
  const b = createDiskCache({ dir, clock: () => now }); // «после перезапуска»
  assert.deepEqual(b.get('p_abc', 60_000), { at: 1000, data: { profiles: [1] } });
  now += 120_000;
  assert.equal(b.get('p_abc', 60_000), null);
  assert.equal(b.get('нет'), null);
});

test('players: после перезапуска профиль с диска, без запроса в Hypixel', async () => {
  const { createPlayers } = await import('../src/players.js');
  const U = 'd'.repeat(32);
  const store = new Map([[`p_${U}`, { at: 1000, data: { profiles: [{ profile_id: 'x1', cute_name: 'Fig', selected: true, members: { [U]: {} } }] } }]]);
  let calls = 0;
  const players = createPlayers({
    owner: () => ({}), clock: () => 1000 + 60_000,
    diskCache: { get: k => store.get(k) || null, set: () => {} },
    api: { resolveUuid: async () => ({ uuid: U, name: 'Steve' }), getProfiles: async () => { calls++; return { profiles: [] }; }, getGarden: async () => ({}), getMuseum: async () => ({ members: {} }), keyedCallsRecent: () => 0 },
    parse: { parseMember: async (p, uuid) => ({ profileName: p.cute_name, uuid }), parseGarden: () => ({}) },
    analyze: () => ({}),
  });
  // Тихий запрос страницы (переход по разделам) — профиль собирается из ответа на диске, без Hypixel
  const v = await players.get({ player: 'Steve', profile: '' });
  assert.equal(v.member.profileName, 'Fig');
  assert.equal(calls, 0);
  const again = await players.get({ player: 'Steve', profile: '' }, { open: true });
  assert.equal(again.member.profileName, 'Fig', 'открыли через минуту после данных — кэш');
  assert.equal(calls, 0);
});

test('players: чужой ответ на диске старше суток не используется, тихий запрос в Hypixel не идёт', async () => {
  const { createPlayers, DISK_TTL_MS } = await import('../src/players.js');
  const U = 'f'.repeat(32);
  const now = 5 * DISK_TTL_MS;
  const store = new Map([[`p_${U}`, { at: now - DISK_TTL_MS - 1, data: { profiles: [{ profile_id: 'x1', cute_name: 'Fig', selected: true, members: { [U]: {} } }] } }]]);
  let calls = 0;
  const players = createPlayers({
    owner: () => ({}), clock: () => now,
    diskCache: { get: (k, maxAge = Infinity) => { const d = store.get(k); return d && now - d.at <= maxAge ? d : null; }, set: () => {} },
    api: { resolveUuid: async () => ({ uuid: U, name: 'Steve' }), getProfiles: async () => { calls++; return { profiles: [{ profile_id: 'x2', cute_name: 'Kiwi', selected: true, members: { [U]: {} } }] }; }, getGarden: async () => ({}), getMuseum: async () => ({ members: {} }), keyedCallsRecent: () => 0 },
    parse: { parseMember: async (p, uuid) => ({ profileName: p.cute_name, uuid }), parseGarden: () => ({}) },
    analyze: () => ({}),
  });
  await assert.rejects(players.get({ player: 'Steve', profile: '' }), e => e.code === 'NOT_OPENED');
  assert.equal(calls, 0);
  const v = await players.get({ player: 'Steve', profile: '' }, { open: true });
  assert.equal(v.member.profileName, 'Kiwi', 'открыли — свежий ответ Hypixel, а не суточной давности');
  assert.equal(calls, 1);
});

test('createDiskCache: файлы чужих игроков старше суток удаляются, свой профиль остаётся', async () => {
  const fs = await import('node:fs'), os = await import('node:os'), path = await import('node:path');
  const { createDiskCache } = await import('../src/lib/disk-cache.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sb-disk-ttl-'));
  let now = Date.now();
  const a = createDiskCache({ dir, clock: () => now });
  await a.set('p_old', { profiles: [] });
  await a.set('owner', { me: 1 });
  const old = new Date(now - 25 * 3600_000);
  for (const f of ['p_old.json.gz', 'owner.json.gz']) fs.utimesSync(path.join(dir, f), old, old);
  createDiskCache({ dir, clock: () => now, expire: { prefix: 'p_', ms: 24 * 3600_000 } }); // «перезапуск сайта»
  assert.deepEqual(fs.readdirSync(dir).sort(), ['owner.json.gz'], 'чужой ответ старше суток удалён, свой — нет');
});

test('createKeyed: пауза после 429 переживает перезапуск сайта', async () => {
  const fs = await import('node:fs'), os = await import('node:os'), path = await import('node:path');
  const pauseFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'sb-pause-')), 'p.json');
  let now = 5000, calls = 0;
  const a = createKeyed({ apiKey: () => 'k', clock: () => now, pauseFile, fetcher: async () => { throw err429('Daily developer key throttle', 3600); } });
  await assert.rejects(a.call('/skyblock/profiles?uuid=a'), e => e.code === 'RATE');
  const b = createKeyed({ apiKey: () => 'k', clock: () => now, pauseFile, fetcher: async () => { calls++; return {}; } });
  await assert.rejects(b.call('/skyblock/profiles?uuid=a'), e => e.code === 'RATE');
  assert.equal(calls, 0, 'после перезапуска в Hypixel не ходим до сброса');
  now += 3601_000;
  const c = createKeyed({ apiKey: () => 'k', clock: () => now, pauseFile, fetcher: async () => { calls++; return {}; } });
  await c.call('/skyblock/profiles?uuid=a');
  assert.equal(calls, 1);
});

test('players: Hypixel не отдал профиль — берём с диска ответ не старше суток', async () => {
  const { createPlayers } = await import('../src/players.js');
  const U = 'e'.repeat(32);
  const store = new Map([[`p_${U}`, { at: 1, data: { profiles: [{ profile_id: 'x1', cute_name: 'Fig', selected: true, members: { [U]: {} } }] } }]]);
  const players = createPlayers({
    owner: () => ({}), clock: () => 10 * 3600_000,
    diskCache: { get: (k, maxAge = Infinity) => { const d = store.get(k); return d && 10 * 3600_000 - d.at <= maxAge ? d : null; }, set: () => {} },
    api: { resolveUuid: async () => ({ uuid: U, name: 'Steve' }), getProfiles: async () => { throw Object.assign(new Error('лимит'), { code: 'RATE' }); }, getGarden: async () => ({}), getMuseum: async () => ({ members: {} }), keyedCallsRecent: () => 0 },
    parse: { parseMember: async (p, uuid) => ({ profileName: p.cute_name, uuid }), parseGarden: () => ({}) },
    analyze: () => ({}),
  });
  const v = await players.get({ player: 'Steve', profile: '' }, { open: true });
  assert.equal(v.member.profileName, 'Fig');
});

test('Mojang «нет такого»: 204 без тела — ошибка со status 204, без повтора; 429 с maxWaitMs 0 — сразу', async () => {
  const real = globalThis.fetch;
  let calls = 0;
  try {
    globalThis.fetch = async () => { calls++; return new Response(null, { status: 204 }); };
    await assert.rejects(getJson('https://sessionserver.mojang.com/x', { retries: 1 }), e => e.status === 204);
    assert.equal(calls, 1);
    calls = 0;
    globalThis.fetch = async () => { calls++; return new Response('{}', { status: 429, headers: { 'retry-after': '10' } }); };
    const t = Date.now();
    await assert.rejects(getJson('https://api.mojang.com/x', { retries: 1, maxWaitMs: 0 }), e => e.status === 429 && e.retryAfterSec === 10);
    assert.equal(calls, 1);
    assert.ok(Date.now() - t < 500);
  } finally { globalThis.fetch = real; }
});

test('ownerOpened: свежему (меньше 10 минут) профилю запрос не нужен', async () => {
  const { ownerOpened, OWNER_OPEN_MS } = await import('../src/state.js');
  const saved = { status: state.status, updatedAt: state.updatedAt, member: state.member };
  try {
    const now = 10 * 3600_000;
    Object.assign(state, { status: 'ok', member: {}, updatedAt: now - OWNER_OPEN_MS + 60_000 });
    assert.equal(ownerOpened(now), null, '9 минут — кэш');
  } finally { Object.assign(state, saved); }
});

test('state: автоопроса своего профиля нет — ни переключателя, ни расписания', async () => {
  const st = await import('../src/state.js');
  for (const name of ['setAutoPoll', 'autoPollOn', 'ownerRefreshDue', 'ownerFirstLoad']) assert.equal(st[name], undefined, `${name} убран`);
  // Фоновый цикл после перезапуска только поднимает профиль с диска (в тестах диска нет — запросов тоже)
  const saved = { member: state.member };
  try { state.member = {}; await st.ownerBackgroundTick(); } finally { Object.assign(state, saved); }
});

test('createKeyUsage: по часам UTC, пик за любые 5 минут подряд, самый людный и тихий час; переживает перезапуск', async () => {
  const fs = await import('node:fs'), os = await import('node:os'), path = await import('node:path');
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ku-')), 'usage.json');
  let now = Date.UTC(2026, 11, 28, 3, 58);
  const u = createKeyUsage({ file, clock: () => now, saveDelayMs: 0 });
  for (let i = 0; i < 4; i++) { u.count('profiles'); now += 60_000; } // 03:58–04:01: 4 за 5 минут, через границу часа
  now += 3 * 3600_000; u.count('garden');                              // 07:02 — одиночный
  now += 10 * 60_000; u.count('player');                               // через 10 минут — окно уже пустое
  const [d] = u.summary(1);
  assert.equal(d.total, 6);
  assert.equal(d.peak5m.n, 4, 'пик — по скользящему окну, а не по часу');
  assert.equal(d.hoursUtc[3], 2); assert.equal(d.hoursUtc[4], 2); assert.equal(d.hoursUtc[7], 2);
  assert.deepEqual(d.busiestHourUtc, { hour: 3, calls: 2 });
  assert.equal(d.quietestHourUtc.calls, 0);
  assert.ok(d.quietestHourUtc.hour < new Date(now).getUTCHours(), 'будущие часы сегодня не считаются тихими');
  u.flush();
  await new Promise(r => setTimeout(r, 20));
  const again = createKeyUsage({ file, clock: () => now });
  assert.equal(again.summary(1)[0].peak5m.n, 4, 'после перезапуска пик и часы на месте');
  assert.equal(again.summary(1)[0].hoursUtc[7], 2);
});

test('createKeyUsage: день из старого файла без часов не ломает подсчёт', async () => {
  const fs = await import('node:fs'), os = await import('node:os'), path = await import('node:path');
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ku-')), 'usage.json');
  const now = Date.UTC(2026, 11, 28, 5, 0);
  fs.writeFileSync(file, JSON.stringify({ days: { '2026-12-28': { total: 10, kind: {}, who: {}, limited: 0, deduped: 0 } } }));
  const u = createKeyUsage({ file, clock: () => now });
  assert.equal(u.summary(1)[0].hoursUtc, null, 'старый день — часов нет');
  u.count('profiles');
  const [d] = u.summary(1);
  assert.equal(d.total, 11);
  assert.equal(d.hoursUtc[5], 1);
  assert.equal(d.peak5m.n, 1);
});
