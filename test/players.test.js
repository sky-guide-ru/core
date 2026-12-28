import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPlayers as createPlayersRaw, readViewRequest } from '../src/players.js';
// По умолчанию в тестах человек сам открыл профиль (open); тихие запросы страниц передают open: false
const createPlayers = o => { const p = createPlayersRaw(o); return { ...p, get: (r, opts = {}) => p.get(r, { open: true, ...opts }) }; };
import { createLiveAdvisor, createMockClient } from '../src/live-advisor/index.js';

const OWNER = { uuid: 'a'.repeat(32), name: 'OwnerCat' };
const FRND = { uuid: 'b'.repeat(32), name: 'Friend4ik' };
const NIGHTO = { uuid: 'c'.repeat(32), name: 'Nightowl' };
const prof = (id, name, members, selected = false) => ({ profile_id: id, cute_name: name, selected, members: Object.fromEntries(members.map(u => [u, { profile: { last_save: 1 } }])) });
const ZUCCHINI = prof('m1', 'Zucchini', [OWNER.uuid, NIGHTO.uuid], true);

function setup({ budgetUsed = 0, ttlMs = 180_000, failNighto = false, guildFor, snapshot, keepHistory, historyFiles } = {}) {
  let now = 1_000_000;
  const calls = { profiles: [], garden: 0, museum: 0, mojang: 0, session: 0 };
  const owner = { player: OWNER, member: { profileName: 'Zucchini', profileId: 'm1' }, raw: { resp: { profiles: [ZUCCHINI, prof('o2', 'Kiwi', [OWNER.uuid])] }, at: now, profileId: 'm1', garden: { level: 15 }, museum: { members: { [OWNER.uuid]: { value: 1 }, [NIGHTO.uuid]: { value: 2 } } } } };
  const players = createPlayers({
    owner: () => owner,
    clock: () => now,
    ttlMs,
    guildFor,
    snapshot,
    keepHistory,
    historyFiles,
    api: {
      resolveUuid: async n => { calls.mojang++; const p = [FRND, NIGHTO].find(x => x.name.toLowerCase() === n.toLowerCase()); if (!p) { const e = new Error('nf'); e.status = 404; throw e; } return p; },
      resolveName: async uuid => { calls.session++; const p = [OWNER, FRND, NIGHTO].find(x => x.uuid === uuid); if (!p) { const e = new Error('nf'); e.status = 404; throw e; } return p; },
      getProfiles: async uuid => {
        calls.profiles.push(uuid);
        if (failNighto && uuid === NIGHTO.uuid) throw new Error('HTTP 502');
        if (uuid === FRND.uuid) return { profiles: [prof('p1', 'Pomegranate', [FRND.uuid]), prof('p2', 'Lime', [FRND.uuid], true)] };
        if (uuid === NIGHTO.uuid) return { profiles: [ZUCCHINI] };
        return { profiles: [] };
      },
      getGarden: async () => { calls.garden++; return {}; },
      getMuseum: async () => { calls.museum++; return { members: {} }; },
      keyedCallsRecent: () => budgetUsed + calls.profiles.length + calls.garden + calls.museum,
    },
    parse: {
      parseMember: async (p, uuid, extra) => ({ profileId: p.profile_id, profileName: p.cute_name, uuid, coopMembers: Object.keys(p.members).length, garden: extra.garden, museum: extra.museum }),
      parseGarden: () => ({ level: 3 }),
    },
    analyze: m => ({ roadmap: [{ id: 'x', title: `шаг для ${m.uuid.slice(0, 1)}` }] }),
  });
  return { players, calls, owner, tick: ms => { now += ms; } };
}

test('заголовки X-SB-Player/X-SB-Profile и query разбираются, пусто — свой профиль', () => {
  assert.equal(readViewRequest({ headers: {} }), null);
  assert.deepEqual(readViewRequest({ headers: { 'x-sb-player': 'Friend4ik', 'x-sb-profile': 'Pomegranate' } }), { player: 'Friend4ik', profile: 'Pomegranate' });
  assert.deepEqual(readViewRequest({ headers: {}, query: { player: 'Nightowl' } }), { player: 'Nightowl', profile: '' });
});

test('свой основной профиль остаётся за state.js, свой другой профиль — нет', () => {
  const { players } = setup();
  assert.equal(players.isOwner(null), true);
  assert.equal(players.isOwner({ player: 'ownercat', profile: '' }), true);
  assert.equal(players.isOwner({ player: 'OwnerCat', profile: 'zucchini' }), true);
  assert.equal(players.isOwner({ player: 'OwnerCat', profile: 'Kiwi' }), false);
  assert.equal(players.isOwner({ player: 'Friend4ik', profile: '' }), false);
});

test('друг с выбранным профилем: Pomegranate, хотя играет сейчас в Lime; список профилей для переключателя', async () => {
  const { players, calls } = setup();
  const v = await players.get({ player: 'friend4ik', profile: 'Pomegranate' });
  assert.equal(v.player.name, 'Friend4ik');
  assert.equal(v.member.profileName, 'Pomegranate');
  assert.equal(v.analysis.roadmap[0].title, 'шаг для b');
  assert.deepEqual(v.profiles.map(p => p.name), ['Pomegranate', 'Lime']);
  assert.equal(calls.profiles.length, 1);
  assert.equal(calls.garden, 1);
  // без профиля — тот, в котором играет
  const d = await players.get({ player: 'Friend4ik', profile: '' });
  assert.equal(d.member.profileName, 'Lime');
  assert.equal(calls.profiles.length, 1, 'список профилей один на игрока, второй запрос из кэша');
});

test('кооп-сосед по Zucchini: сад и музей берутся из ответа своего профиля, без лишних запросов', async () => {
  const { players, calls } = setup();
  const v = await players.get({ player: 'Nightowl', profile: 'Zucchini' });
  assert.equal(v.member.profileName, 'Zucchini');
  assert.equal(v.member.uuid, NIGHTO.uuid);
  assert.deepEqual(v.member.garden, { level: 15 });
  assert.deepEqual(v.member.museum, { value: 2 });
  assert.equal(calls.garden + calls.museum, 0);
});

test('свой другой профиль (Kiwi) — из сырого ответа основного обновления, ни одного запроса', async () => {
  const { players, calls } = setup();
  const v = await players.get({ player: 'OwnerCat', profile: 'Kiwi' });
  assert.equal(v.member.profileName, 'Kiwi');
  assert.equal(calls.profiles.length, 0);
  assert.equal(calls.mojang, 0);
});

test('кэш: открытие свежего (до 10 минут) профиля — без запросов; устаревшего — свежие данные', async () => {
  const { players, calls, tick } = setup();
  await players.get({ player: 'Friend4ik', profile: 'Pomegranate' });
  tick(60_000);
  await players.get({ player: 'Friend4ik', profile: 'Pomegranate' });
  assert.equal(calls.profiles.length, 1);
  tick(10 * 60_000);
  const v = await players.get({ player: 'Friend4ik', profile: 'Pomegranate' });
  assert.ok(v.member);
  assert.equal(calls.profiles.length, 2, 'открыли через 11 минут — свежие данные');
});
test('лимит API: при исчерпанном запасе новый игрок не грузится, а уже открытый отдаётся из кэша', async () => {
  const s = setup();
  await s.players.get({ player: 'Friend4ik', profile: 'Pomegranate' });
  const busy = setup({ budgetUsed: 400 });
  await assert.rejects(busy.players.get({ player: 'Friend4ik', profile: '' }), /частоту запросов/);
});

test('гильдия: в профиле друга, новый запрос только при запасе лимита больше 10', async () => {
  const asked = [];
  const guildFor = async (uuid, { allowFetch }) => { asked.push(allowFetch); return { name: 'Skyblock Kings', tag: 'SBK' }; };
  const v = await setup({ guildFor }).players.get({ player: 'Friend4ik', profile: 'Pomegranate' });
  assert.equal(v.member.guild.tag, 'SBK');
  assert.deepEqual(asked, [true]);
  asked.length = 0;
  await setup({ guildFor, budgetUsed: 160 }).players.get({ player: 'Friend4ik', profile: 'Pomegranate' }).catch(() => {});
  assert.deepEqual(asked, [false]);
});

test('неизвестный ник и мусор в нике — понятная ошибка', async () => {
  const { players } = setup();
  await assert.rejects(players.get({ player: 'NoSuchGuy', profile: '' }), /не найден/);
  await assert.rejects(players.get({ player: 'bad name!', profile: '' }), /ника не бывает/);
});

test('советчик: вопрос про друга — его сводка, общий лимит, отдельная история чата', async () => {
  const client = createMockClient();
  const live = createLiveAdvisor({ client, dailyUsd: 1 });
  const member = { profileName: 'Pomegranate', skills: {}, slayers: {}, dungeons: { catacombs: { level: 10, progress: 0 }, classes: {} } };
  const e = await live.ask('что качать?', { view: { member, analysis: {}, name: 'Friend4ik', profile: 'Pomegranate' } });
  assert.equal(e.who, 'Friend4ik (Pomegranate)');
  const st = live.getState();
  assert.equal(st.chat.length, 1);
  assert.ok(st.budget.today.usd > 0, 'расход записан в общий дневной бюджет');
});

test('ник в русской раскладке: «щцтуксфе» открывает OwnerCat, «котик» — понятная ошибка про латиницу', async () => {
  const { fixNick } = await import('../src/players.js');
  assert.equal(fixNick('щцтуксфе'), 'ownercat');
  assert.equal(fixNick(' Kotik_228 '), 'Kotik_228');
  assert.equal(fixNick('ЛщеклЮ'), 'ЛщеклЮ', 'Ю даёт точку — это не ник, не трогаем');
  const { players, calls } = setup();
  assert.ok(players.isOwner({ player: 'щцтуксфе', profile: '' }), 'свой ник в русской раскладке — свой профиль');
  const v = await players.get({ player: 'АкшутвЧшл'.replace('Ч', '4'), profile: '' }); // Friend4ik в русской раскладке
  assert.equal(v.player.name, 'Friend4ik');
  await assert.rejects(players.get({ player: 'котик', profile: '' }), e => e.code === 'BAD_NAME' && /«котик» — не ник Minecraft/.test(e.message));
  assert.ok(calls.mojang >= 2);
});

test('невидимые символы из Discord в нике и несуществующий профиль', async () => {
  const { fixNick } = await import('../src/players.js');
  assert.equal(fixNick('\u200BFriend4ik\u00A0'), 'Friend4ik');
  const { players } = setup();
  const v = await players.get({ player: 'Friend4ik', profile: 'Nope' });
  assert.equal(v.member.profileName, 'Lime', 'показан основной профиль');
  assert.equal(v.missingProfile, 'Nope');
  const ok = await players.get({ player: 'Friend4ik', profile: 'pomegranate' });
  assert.equal(ok.missingProfile, null);
});

test('кооп-соседи: ники по uuid у Mojang, кэш на сутки, без запросов к Hypixel', async () => {
  const { players, calls, tick } = setup();
  const member = { uuid: OWNER.uuid, profileName: 'Zucchini', profileId: 'm1', coopRoster: [{ uuid: OWNER.uuid, share: 0.7 }, { uuid: NIGHTO.uuid, share: 0.3 }, { uuid: 'd'.repeat(32), share: 0 }] };
  const r = await players.coopOf(member);
  assert.equal(r.profile, 'Zucchini');
  assert.equal(r.share, 0.7);
  assert.deepEqual(r.members.map(c => c.name), ['Nightowl', null], 'себя не показываем, неизвестный uuid — без ника');
  assert.equal(calls.profiles.length, 0);
  const before = calls.session;
  await players.coopOf(member);
  assert.equal(calls.session, before, 'Nightowl из кэша, «нет такого» у неизвестного помнится 10 минут');
  tick(11 * 60_000);
  await players.coopOf(member);
  assert.equal(calls.session, before + 1, 'через 10 минут неизвестного спрашиваем снова, Nightowl — по-прежнему из кэша');
});

test('кооп-соседа можно открыть по uuid', async () => {
  const { players } = setup();
  const v = await players.get({ player: NIGHTO.uuid, profile: 'Zucchini' });
  assert.equal(v.player.name, 'Nightowl');
  assert.equal(v.member.profileName, 'Zucchini');
});

test('кооп-сосед: Hypixel не ответил — общий остров берётся из своего свежего ответа', async () => {
  const { players } = setup({ failNighto: true });
  const v = await players.get({ player: 'Nightowl', profile: 'Zucchini' });
  assert.equal(v.member.profileName, 'Zucchini');
  assert.equal(v.member.uuid, NIGHTO.uuid);
});

test('кэш сырых ответов Hypixel не растёт с каждым новым ником', async () => {
  let now = 1_000_000;
  const players = createPlayers({
    owner: () => ({ player: OWNER, member: null, raw: null }),
    clock: () => now, maxRaw: 5, rawTtlMs: 3_600_000,
    api: {
      resolveUuid: async n => ({ uuid: n.toLowerCase().padEnd(32, '0'), name: n }),
      resolveName: async uuid => ({ uuid, name: 'x' }),
      getProfiles: async uuid => ({ profiles: [prof('p' + uuid, 'Apple', [uuid], true)] }),
      getGarden: async () => ({}), getMuseum: async () => ({ members: {} }), keyedCallsRecent: () => 0,
    },
    parse: { parseMember: async (p, uuid) => ({ profileId: p.profile_id, profileName: p.cute_name, uuid }), parseGarden: () => ({}) },
    analyze: () => ({ roadmap: [] }),
  });
  for (let i = 0; i < 20; i++) { await players.get({ player: `Steve${i}`, profile: '' }); now += 1000; }
  assert.ok(players.stats().rawProfiles <= 5, `в кэше ${players.stats().rawProfiles}`);
  assert.ok(players.stats().extras <= 5);
  now += 2 * 3_600_000;
  await players.get({ player: 'Alex', profile: '' });
  assert.equal(players.stats().rawProfiles, 1, 'старше часа — выкинуты');
});

test('вкладка в фоне (passive): только кэш, даже устаревший и даже с пометкой «открыли»', async () => {
  const { players, calls, tick } = setup();
  await players.get({ player: 'Friend4ik', profile: '' });
  assert.equal(calls.profiles.length, 1);
  tick(60 * 60_000);
  await players.get({ player: 'Friend4ik', profile: '' }, { passive: true });
  await new Promise(r => setImmediate(r));
  assert.equal(calls.profiles.length, 1, 'фоновая вкладка лимит не тратит');
  await players.get({ player: 'Friend4ik', profile: '' });
  assert.equal(calls.profiles.length, 2, 'видимая вкладка, человек открыл — обновляет');
});
test('вкладка в фоне и профиля нет в памяти: без запросов в Hypixel, ошибка PASSIVE', async () => {
  const { players, calls } = setup();
  await assert.rejects(players.get({ player: 'Friend4ik', profile: '' }, { passive: true }), e => e.code === 'PASSIVE');
  assert.equal(calls.profiles.length, 0);
  assert.equal(players._views.size, 0);
});

test('peek (план покупок): профиля нет в памяти — сразу NOT_LOADED, без Hypixel; загружен — отдаёт без обновления', async () => {
  const { players, calls } = setup();
  await assert.rejects(players.get({ player: 'Friend4ik', profile: '' }, { peek: true }), e => e.code === 'NOT_LOADED');
  assert.equal(calls.profiles.length, 0);
  assert.equal(players._views.size, 0);
  // Профиль грузится основным запросом — peek его не ждёт
  const loading = players.get({ player: 'Friend4ik', profile: '' });
  await assert.rejects(players.get({ player: 'Friend4ik', profile: '' }, { peek: true }), e => e.code === 'NOT_LOADED');
  await loading;
  const n = calls.profiles.length;
  const v = await players.get({ player: 'Friend4ik', profile: '' }, { peek: true, ttlMs: 0 });
  assert.ok(v.member);
  assert.equal(calls.profiles.length, n, 'peek не обновляет профиль');
});

test('один ник разом от многих запросов: к Mojang один вопрос, отказ помнится недолго (всплеск 15.12)', async () => {
  const { players, calls, tick } = setup();
  const many = await Promise.allSettled(Array.from({ length: 50 }, () => players.get({ player: 'NoSuchGuy', profile: '' })));
  assert.equal(calls.mojang, 1);
  assert.ok(many.every(r => r.status === 'rejected' && r.reason.code === 'NOT_FOUND'));
  // «нет такого» сразу, без нового вопроса
  await assert.rejects(players.get({ player: 'nosuchguy', profile: '' }), e => e.code === 'NOT_FOUND');
  assert.equal(calls.mojang, 1);
  tick(11 * 60_000);
  await assert.rejects(players.get({ player: 'NoSuchGuy', profile: '' }), e => e.code === 'NOT_FOUND');
  assert.equal(calls.mojang, 2);
  // существующий ник — тоже один вопрос на всех
  const ok = await Promise.all(Array.from({ length: 20 }, () => players.get({ player: 'Friend4ik', profile: '' })));
  assert.equal(calls.mojang, 3);
  assert.ok(ok.every(v => v.player.uuid === FRND.uuid));
});

test('Mojang ответил 429: посетитель сразу получает RATE, повтор не раньше срока', async () => {
  let now = 0, asked = 0;
  const players = createPlayers({
    owner: () => ({ player: OWNER }), clock: () => now,
    api: { resolveUuid: async () => { asked++; const e = new Error('HTTP 429'); e.status = 429; e.retryAfterSec = 20; throw e; } },
  });
  await assert.rejects(players.get({ player: 'Busy', profile: '' }), e => e.code === 'RATE');
  await assert.rejects(players.get({ player: 'Busy', profile: '' }), e => e.code === 'RATE');
  assert.equal(asked, 1);
  now += 61_000;
  await assert.rejects(players.get({ player: 'Busy', profile: '' }), e => e.code === 'RATE');
  assert.equal(asked, 2);
});

// Всплеск 15.12 на подменённом Mojang: отвечает за 40 мс, после 60 вопросов — 429 (как настоящий лимит)
function burst() {
  let asked = 0;
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const players = createPlayers({
    owner: () => ({ player: OWNER }), maxViews: 1000,
    api: {
      resolveUuid: async n => {
        asked++;
        const nth = asked;
        await sleep(40);
        if (nth > 60) { const e = new Error('HTTP 429'); e.status = 429; e.retryAfterSec = 10; throw e; }
        return { uuid: n.toLowerCase().padEnd(32, '0').slice(0, 32).replace(/[^0-9a-f]/g, 'f'), name: n };
      },
      getProfiles: async uuid => { await sleep(30); return { profiles: [prof('z1', 'Zucchini', [uuid])] }; },
      getGarden: async () => ({}), getMuseum: async () => ({ members: {} }), keyedCallsRecent: () => 0,
    },
    parse: { parseMember: async (p, uuid) => ({ uuid, profileId: p.profile_id }), parseGarden: () => ({}), pickProfile: (list) => list[0] },
    analyze: async m => { await sleep(20); return { roadmap: [] }; },
  });
  return { players, asked: () => asked };
}

test('250 запросов одного ника разом: один вопрос Mojang, все отвечены быстро, этапы ожидания разложены', async () => {
  const { players, asked } = burst();
  const t0 = Date.now();
  const timings = Array.from({ length: 250 }, () => ({}));
  const r = await Promise.allSettled(timings.map(timing => players.get({ player: 'SameNick', profile: '' }, { timing })));
  const ms = Date.now() - t0;
  assert.equal(asked(), 1);
  assert.ok(ms < 1500, `всплеск занял ${ms} мс`);
  // у каждого запроса есть ожидание Mojang; кто ждал загрузку профиля — видит Hypixel и анализ отдельно
  assert.ok(timings.every(t => t.mojang > 0));
  assert.ok(timings.some(t => t.hypixel > 0 && t.analyze > 0));
  assert.equal(r.filter(x => x.status === 'fulfilled').length, 250);
});

test('250 разных ников разом: после лимита Mojang остальные сразу получают RATE, никто не висит', async () => {
  const { players, asked } = burst();
  const t0 = Date.now();
  const r = await Promise.allSettled(Array.from({ length: 250 }, (_, i) => players.get({ player: `nick${i}`, profile: '' })));
  const ms = Date.now() - t0;
  assert.equal(asked(), 250); // разные ники склеить нельзя; от перебора защищает лимит разных игроков на IP в api
  assert.ok(ms < 1500, `всплеск занял ${ms} мс`);
  const rate = r.filter(x => x.status === 'rejected' && x.reason.code === 'RATE').length;
  assert.equal(rate, 190);
  // повтор тех же ников в течение минуты — без новых вопросов к Mojang
  await Promise.allSettled(Array.from({ length: 250 }, (_, i) => players.get({ player: `nick${i}`, profile: '' })));
  assert.equal(asked(), 250);
});

test('время этапа пишется и при отказе: Hypixel 120 мс → 502, анализ упал', async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const mk = ({ hypFail = false, anFail = false } = {}) => createPlayers({
    owner: () => ({ player: OWNER }),
    api: {
      resolveUuid: async () => FRND,
      getProfiles: async uuid => { await sleep(120); if (hypFail) { const e = new Error('HTTP 502'); e.status = 502; throw e; } return { profiles: [prof('p1', 'Lime', [uuid])] }; },
      getGarden: async () => ({}), getMuseum: async () => ({ members: {} }), keyedCallsRecent: () => 0,
    },
    parse: { parseMember: async (p, uuid) => ({ uuid, profileId: p.profile_id }), parseGarden: () => ({}) },
    analyze: async () => { await sleep(60); if (anFail) throw new Error('сбой анализа'); return { roadmap: [] }; },
  });
  const t1 = {};
  await assert.rejects(mk({ hypFail: true }).get({ player: 'Friend4ik', profile: '' }, { timing: t1 }));
  assert.ok(t1.hypixel >= 100, `Hypixel: ${t1.hypixel}`);
  const t2 = {};
  await assert.rejects(mk({ anFail: true }).get({ player: 'Friend4ik', profile: '' }, { timing: t2 }));
  assert.ok(t2.hypixel >= 100 && t2.analyze >= 40, JSON.stringify(t2));
  // Mojang отказал — время поиска ника тоже учтено
  const t3 = {};
  const p3 = createPlayers({ owner: () => ({ player: OWNER }), api: { resolveUuid: async () => { await sleep(50); const e = new Error('HTTP 503'); e.status = 503; throw e; } } });
  await assert.rejects(p3.get({ player: 'Someone', profile: '' }, { timing: t3 }), e => e.code === 'NETWORK');
  assert.ok(t3.mojang >= 40, JSON.stringify(t3));
});

test('после 429 от Mojang новые ники не спрашиваются до конца паузы, известные — из кэша', async () => {
  let now = 0, asked = 0, limited = true;
  const players = createPlayers({
    owner: () => ({ player: OWNER }), clock: () => now,
    api: {
      resolveUuid: async n => { asked++; if (limited) { const e = new Error('HTTP 429'); e.status = 429; e.retryAfterSec = 20; throw e; } return { uuid: 'e'.repeat(32), name: n }; },
      getProfiles: async uuid => ({ profiles: [prof('p1', 'Lime', [uuid])] }), getGarden: async () => ({}), getMuseum: async () => ({ members: {} }), keyedCallsRecent: () => 0,
    },
    parse: { parseMember: async (p, uuid) => ({ uuid, profileId: p.profile_id }), parseGarden: () => ({}) },
    analyze: async () => ({ roadmap: [] }),
  });
  await assert.rejects(players.get({ player: 'First', profile: '' }), e => e.code === 'RATE');
  assert.equal(asked, 1);
  await assert.rejects(players.get({ player: 'Second', profile: '' }), e => e.code === 'RATE');
  await assert.rejects(players.get({ player: 'Third', profile: '' }), e => e.code === 'RATE');
  assert.equal(asked, 1, 'в паузе Mojang не спрашиваем');
  now += 21_000; limited = false;
  const v = await players.get({ player: 'Second', profile: '' });
  assert.equal(v.player.name, 'Second');
  assert.equal(asked, 2);
});

test('тихие запросы страниц (таймер, сравнение) — только кэш: устаревший профиль не обновляется, «Обновить» — да', async () => {
  const { players, calls, tick } = setup();
  const quiet = { open: false };
  await players.get({ player: 'Friend4ik', profile: '' });
  assert.equal(calls.profiles.length, 1, 'первое открытие — один запрос');
  for (let i = 0; i < 60; i++) { tick(60_000); await players.get({ player: 'Friend4ik', profile: '' }, quiet); }
  await new Promise(r => setImmediate(r));
  assert.equal(calls.profiles.length, 1, 'час тихих перечитываний раз в минуту — ни одного запроса');
  await players.get({ player: 'Friend4ik', profile: '' }, { force: true });
  assert.equal(calls.profiles.length, 2, 'кнопка «Обновить» спрашивает Hypixel');
});

test('тихий запрос после вытеснения из памяти: ни одного запроса в Hypixel, ошибка NOT_OPENED', async () => {
  let now = 1_000_000;
  const calls = { profiles: 0, garden: 0, museum: 0, status: 0, rank: 0, guild: 0 };
  const players = createPlayers({
    owner: () => ({ player: OWNER, member: null, raw: null }),
    clock: () => now, maxViews: 60,
    rankFor: async () => { calls.rank++; return null; },
    guildFor: async (u, { allowFetch = true } = {}) => { if (allowFetch) calls.guild++; return null; },
    api: {
      resolveUuid: async n => ({ uuid: n.toLowerCase().padEnd(32, 'x'), name: n }),
      resolveName: async uuid => ({ uuid, name: 'x' }),
      getProfiles: async uuid => { calls.profiles++; return { profiles: [prof('p' + uuid, 'Apple', [uuid], true)] }; },
      getGarden: async () => { calls.garden++; return {}; }, getMuseum: async () => { calls.museum++; return { members: {} }; }, keyedCallsRecent: () => 0,
    },
    parse: { parseMember: async (p, uuid) => ({ profileId: p.profile_id, profileName: p.cute_name, uuid }), parseGarden: () => ({}) },
    analyze: () => ({ roadmap: [] }),
  });
  await players.get({ player: 'First', profile: '' });
  for (let i = 0; i < 60; i++) { now += 1000; await players.get({ player: `Other${i}`, profile: '' }); }
  now += 11 * 60_000;
  const before = { ...calls };
  await assert.rejects(players.get({ player: 'First', profile: '' }, { open: false }), e => e.code === 'NOT_OPENED');
  await new Promise(r => setImmediate(r));
  assert.deepEqual(calls, before, 'ни профиля, ни Garden/музея/статуса/ранга/гильдии');
  await players.get({ player: 'First', profile: '' });
  assert.equal(calls.profiles, before.profiles + 1, 'человек открыл снова — загрузка');
});

test('тихий запрос из кэша на диске: профиль собирается без Garden, музея, статуса, ранга и гильдии', async () => {
  const U = 'q'.repeat(32);
  const store = new Map([[`p_${U}`, { at: 900_000, data: { profiles: [prof('z1', 'Fig', [U], true)] } }]]);
  const calls = { profiles: 0, garden: 0, museum: 0, status: 0, rank: 0, guild: 0, bingo: 0 };
  const players = createPlayers({
    owner: () => ({ player: OWNER, member: null, raw: null }), clock: () => 1_000_000,
    diskCache: { get: (k, maxAge = Infinity) => { const d = store.get(k); return d && 1_000_000 - d.at <= maxAge ? d : null; }, set: () => {} },
    rankFor: async () => { calls.rank++; return null; },
    guildFor: async (u, { allowFetch = true } = {}) => { if (allowFetch) calls.guild++; return null; },
    bingoFor: async () => { calls.bingo++; return null; },
    api: {
      resolveUuid: async () => ({ uuid: U, name: 'Quiet' }),
      getProfiles: async () => { calls.profiles++; return { profiles: [] }; },
      getGarden: async () => { calls.garden++; return {}; }, getMuseum: async () => { calls.museum++; return { members: {} }; }, keyedCallsRecent: () => 0,
    },
    parse: { parseMember: async (p, uuid) => ({ profileId: p.profile_id, profileName: p.cute_name, uuid }), parseGarden: () => ({}) },
    analyze: () => ({ roadmap: [] }),
  });
  const v = await players.get({ player: 'Quiet', profile: '' }, { open: false });
  assert.equal(v.member.profileName, 'Fig');
  assert.deepEqual(calls, { profiles: 0, garden: 0, museum: 0, status: 0, rank: 0, guild: 0, bingo: 0 });
});

test('после перезапуска (пустая память, кэша нет) тихий запрос не грузит профиль, открытие — грузит', async () => {
  const { players, calls } = setup();
  await assert.rejects(players.get({ player: 'Friend4ik', profile: '' }, { open: false }), e => e.code === 'NOT_OPENED');
  assert.equal(calls.profiles.length + calls.garden + calls.museum, 0);
  assert.equal(players._views.size, 0);
  const v = await players.get({ player: 'Friend4ik', profile: '' });
  assert.ok(v.member);
});

test('точка графика — только при новых данных Hypixel и со временем этих данных', async () => {
  const { players, calls, tick } = setup({ keepHistory: () => true, snapshot: m => ({ t: 0, profile: m.profileName, skills: {}, slayers: {}, mp: 0, sb: 1, cata: 0, coins: 0 }) });
  const P = { player: 'Friend4ik', profile: '' };
  const v = await players.get(P);
  assert.equal(v.history.length, 1, 'первые данные — точка (у игрока есть аккаунт на сайте)');
  const t0 = v.history[0].t;
  tick(5 * 60_000);
  await players.get(P, { open: false });
  await players.get(P);
  assert.equal(v.history.length, 1, 'кэш — без новых точек');
  tick(2 * 3600_000);
  await players.get(P, { open: false });
  assert.equal(v.history.length, 1, 'два часа тихих перечитываний — без новых точек');
  await players.get(P);
  assert.equal(calls.profiles.length, 2);
  assert.equal(v.history.length, 2, 'открыли — новые данные, новая точка');
  assert.equal(v.history[1].t - t0, 5 * 60_000 + 2 * 3600_000, 'время точки — время ответа Hypixel');
});
test('игрок без аккаунта на сайте: ни точек графика, ни ленты изменений, даже в памяти', async () => {
  let sb = 1;
  const { players, calls, tick } = setup({ keepHistory: () => false, snapshot: m => ({ t: 0, profile: m.profileName, skills: {}, slayers: {}, mp: 0, sb: sb++, cata: 0, coins: 0 }) });
  const P = { player: 'Friend4ik', profile: '' };
  const v = await players.get(P);
  tick(2 * 3600_000);
  await players.get(P);
  tick(2 * 3600_000);
  await players.get(P);
  assert.equal(calls.profiles.length, 3, 'данные приходили трижды');
  assert.deepEqual(v.history, [], 'без аккаунта график не копится');
  assert.deepEqual(v.feed, [], 'без аккаунта лента изменений не копится');
});
test('аккаунт удалили: лента и история уходят из памяти и с диска, владельца не трогаем', async () => {
  let account = true; const removed = [];
  const disk = { load: () => [], save: () => {}, removePlayer: uuid => { removed.push(uuid); return 2; } };
  const { players, tick } = setup({ keepHistory: () => account, historyFiles: disk, snapshot: m => ({ t: 0, profile: m.profileName, skills: {}, slayers: {}, mp: 0, sb: 1, cata: 0, coins: 0 }) });
  const v = await players.get({ player: 'Friend4ik', profile: '' });
  assert.equal(v.history.length, 1);
  assert.deepEqual(await players.forget('Friend4ik', { files: true }), { uuid: null, views: 0, files: 0 }, 'аккаунт ещё есть — ничего не трогаем');
  account = false;
  const r = await players.forget('friend4ik', { files: true });
  assert.equal(r.views, 1); assert.equal(r.files, 2); assert.deepEqual(removed, [FRND.uuid]);
  assert.deepEqual(v.history, []); assert.deepEqual(v.feed, []); assert.equal(v.historyKey, null);
  tick(2 * 3600_000);
  await players.get({ player: 'Friend4ik', profile: '' });
  assert.deepEqual(v.history, [], 'и новых точек уже нет');
  assert.equal((await players.forget(OWNER.name, { files: true })).files, 0, 'владельца не стираем');
  assert.equal(removed.length, 1);
});

test('открытие профиля человеком берёт свежие данные, если сохранённым больше 10 минут', async () => {
  const { players, calls, tick } = setup();
  const P = { player: 'Friend4ik', profile: '' };
  await players.get(P, { open: true });
  assert.equal(calls.profiles.length, 1, 'первое открытие — один запрос');
  tick(5 * 60_000);
  await players.get(P, { open: true });
  assert.equal(calls.profiles.length, 1, '5 минут — кэш');
  tick(6 * 60_000);
  await players.get(P, { open: false });
  assert.equal(calls.profiles.length, 1, 'тихое перечитывание (без open) — кэш, даже устаревший');
  await players.get(P, { open: true, passive: true });
  assert.equal(calls.profiles.length, 1, 'фоновая вкладка — кэш');
  const v = await players.get(P, { open: true });
  assert.equal(calls.profiles.length, 2, '11 минут и человек открыл профиль — свежие данные');
  assert.equal(v.status, 'ok');
  tick(30_000);
  await players.get(P, { force: true });
  assert.equal(calls.profiles.length, 2, '«Обновить» через 30 с после свежих данных — не чаще раза в минуту');
  tick(31_000);
  await players.get(P, { force: true });
  assert.equal(calls.profiles.length, 3, '«Обновить» через минуту — запрос');
});
