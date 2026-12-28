// Просмотр чужих профилей (друзья, кооп-соседи, свои другие профили).
// Свой основной профиль живёт в state.js и обновляется каждую минуту. Остальные грузятся по запросу,
// кэшируются и обновляются, только пока их кто-то смотрит, с оглядкой на лимит Hypixel API
// (300 запросов на ключ за 5 минут): чужим профилям достаётся не больше FRIEND_BUDGET из них.
import * as hypixel from './hypixel.js';
import { pickProfile, parseMember, parseGarden, coopRoster } from './parse/profile.js';
import { analyzeMemberAsync, snapshot, diffFeed } from './state.js';
import { swapLayout } from './items-ru/lib/search.js';
import { pushSnapshot } from './history.js';
import { tx } from '../i18n/msg.js';
import { hypixelInfo } from './rank.js';
import { bingoOf, bingoGoalsLeft } from './lib/live-status.js';

const MIN = 60_000;
/** Автоопрос выключен: открытие профиля берёт свежие данные у Hypixel, только если сохранённым больше 10 минут */
export const OPEN_TTL_MS = 10 * MIN;
/** «Обновить» — не чаще раза в минуту на игрока */
export const REFRESH_MIN_MS = MIN;
/** Сырой ответ Hypixel по чужому игроку на диске живёт не дольше суток */
export const DISK_TTL_MS = 24 * 60 * MIN;

/** Ключ вида «игрок/профиль» из заголовков или query; пусто — свой основной профиль */
export function readViewRequest(req) {
  const h = k => req.get?.(k) || req.headers?.[k.toLowerCase()];
  const dec = v => { try { return decodeURIComponent(String(v || '')).trim(); } catch { return ''; } };
  const player = dec(h('X-SB-Player') || req.query?.player).slice(0, 32);
  const profile = dec(h('X-SB-Profile') || req.query?.profile).slice(0, 40);
  return player ? { player, profile } : null;
}

const validName = n => /^[A-Za-z0-9_]{1,16}$/.test(n) || /^[0-9a-f]{32}$/i.test(n.replace(/-/g, ''));

/** Ник, набранный в русской раскладке («щцтуксфе» → ownercat): ники в Minecraft только латиницей */
export function fixNick(n) {
  // Ник, скопированный из Discord/Telegram, бывает с невидимыми символами и неразрывным пробелом
  const s = String(n || '').replace(/[\u200B-\u200D\u2060\uFEFF]/g, '').replace(/\u00A0/g, ' ').trim();
  if (validName(s) || !/[а-яё]/i.test(s)) return s;
  const sw = swapLayout(s);
  return sw && validName(sw) ? sw : s;
}

/**
 * @param {{
 *   owner: () => { player, member, raw, profiles },   // состояние своего профиля (state.js)
 *   api?: { resolveUuid, resolveName, getProfiles, getGarden, getMuseum, keyedCallsRecent },
 *   parse?: { pickProfile, parseMember, parseGarden }, analyze?: (m) => Object,
 *   clock?: () => number, ttlMs?: number, friendBudget?: number, maxViews?: number, diskTtlMs?: number,
 *   keepHistory?: (name: string) => boolean,          // у игрока есть аккаунт на сайте: лента и история (без него — ни в памяти, ни на диске)
 *   historyFiles?: { load(key), save(key, history) },  // server/history.js createHistoryFiles
 *   onUpdate?: (view) => void,                         // профиль обновился — сводка в рейтинг
 * }} o
 */
export function createPlayers(o) {
  const api = { ...hypixel, ...(o.api || {}) };
  const parse = { pickProfile, parseMember, parseGarden, ...(o.parse || {}) };
  const analyze = o.analyze || analyzeMemberAsync;
  const clock = o.clock || (() => Date.now());
  // Замер этапов загрузки (Mojang, Hypixel, разбор, анализ) — по настоящим часам, не по clock (в тестах он стоит)
  const perfNow = o.perfNow || (() => performance.now());
  const overlap = (a0, a1, b0, b1) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
  // Чужой профиль обновляется не чаще раза в 10 минут: у ключа разработчика Hypixel есть и суточный лимит,
  // а за один заход посетитель редко ждёт изменений чаще. Свой профиль друга — раз в 3 минуты (ttlMs из index.js)
  const ttl = o.ttlMs ?? 10 * MIN;
  const friendBudget = o.friendBudget ?? 150; // из 300 запросов за 5 минут; свой профиль тратит ~15
  const maxViews = o.maxViews ?? 12;
  const maxRaw = o.maxRaw ?? 16;          // сырые ответы Hypixel (по несколько МБ каждый) — не больше стольких игроков
  const rawTtl = o.rawTtlMs ?? 60 * MIN;  // и не дольше часа: на публичном сайте Visitors смотрят сотни разных ников
  // Сырой ответ чужого игрока на диске — не дольше суток (правила Hypixel: кэш, а не архив игроков)
  const diskTtl = o.diskTtlMs ?? DISK_TTL_MS;
  // Правила Hypixel (developer.hypixel.net/policies): данные игрока — только по действию человека.
  // В Hypixel за чужим профилем ходим, только когда его открыли (open, сохранённым больше OPEN_TTL_MS)
  // или нажали «Обновить» (force). Всё остальное (таймеры страниц, сравнение, фоновые вкладки) — только кэш.

  const names = new Map();     // ник в нижнем регистре → { uuid, name, at }
  const rawProfiles = new Map(); // uuid → { resp, at, promise }
  const extras = new Map();    // profileId → { garden, museum, at }
  const views = new Map();     // `${uuid}:${профиль}` → вид

  const ownerName = () => o.owner().player?.name?.toLowerCase();
  const budgetLeft = () => friendBudget - Math.max(0, (api.keyedCallsRecent?.() ?? 0) - 20);

  function notOpened(passive = false) {
    const e = new Error(passive ? 'Профиль загрузится, когда вкладку откроют' : 'Профиль загрузится, когда его откроют');
    e.code = passive ? 'PASSIVE' : 'NOT_OPENED';
    return e;
  }

  function rateError() {
    const e = new Error('Hypixel ограничил частоту запросов: чужие профили обновятся чуть позже');
    e.code = 'RATE';
    return e;
  }

  // Поиск ника у Mojang: одинаковые вопросы, пришедшие разом, ждут один ответ, а отказ помнится недолго.
  // 15.12.2026 250 запросов /api/state с одним ником пришли за 0,06 с, каждый спросил Mojang сам, Mojang ответил 429,
  // и все 250 висели по 33 с. Теперь к Mojang уходит один вопрос, а «нет такого» и «слишком часто» сразу идут посетителю.
  const pendingNames = new Map(); // ник в нижнем регистре → обещание ответа Mojang
  const missedNames = new Map();  // ник в нижнем регистре → { err, until }
  const MISS_MS = { NOT_FOUND: 10 * MIN, RATE: MIN, NETWORK: 30_000 };
  // Mojang ответил 429 — лимит у всего сервера (по IP), а не у ника: новые ники до конца паузы не спрашиваем,
  // сразу RATE. Иначе каждый новый ник ещё раз бьёт в закрытый лимит и продлевает его. Известные ники — из кэша, как раньше
  let mojangPausedUntil = 0;
  const MOJANG_PAUSE_MAX = MIN;

  async function uuidOf(name) {
    const own = o.owner().player;
    if (own && (own.name?.toLowerCase() === name.toLowerCase() || own.uuid === name.replace(/-/g, '').toLowerCase())) return own;
    const k = name.toLowerCase();
    const c = names.get(k);
    if (c && clock() - c.at < 24 * 60 * MIN) return c;
    const miss = missedNames.get(k);
    if (miss && clock() < miss.until && !c) throw miss.err;
    let p = pendingNames.get(k);
    if (!p && !c && clock() < mojangPausedUntil) {
      const err = new Error(tx`Не удалось найти игрока ${name}: Mojang просит подождать`);
      err.code = 'RATE';
      throw err;
    }
    if (!p) {
      p = lookupName(name, c).finally(() => pendingNames.delete(k));
      pendingNames.set(k, p);
    }
    return p;
  }

  async function lookupName(name, c) {
    const k = name.toLowerCase();
    let r;
    // По uuid (так открываются кооп-соседи) ник спрашиваем у сервера сессий Mojang
    const asUuid = /^[0-9a-f]{32}$/i.test(name.replace(/-/g, '')) ? name.replace(/-/g, '').toLowerCase() : null;
    try { r = asUuid ? await api.resolveName(asUuid, hypixel.NAME_LOOKUP) : await api.resolveUuid(name, hypixel.NAME_LOOKUP); } catch (e) {
      if (c) return c; // Mojang недоступен — старый ответ лучше, чем ничего
      const missing = e.status === 404 || e.status === 204;
      const err = new Error(missing ? tx`Игрок ${name} не найден` : tx`Не удалось найти игрока ${name}: ${e.message}`);
      // Mojang не ответил (сеть, сбой, лимит) — это не «нет такого игрока»: иначе друг читал «опечатка в нике»
      err.code = missing ? 'NOT_FOUND' : e.status === 429 ? 'RATE' : 'NETWORK';
      if (err.code === 'RATE') mojangPausedUntil = Math.max(mojangPausedUntil, clock() + Math.min(MOJANG_PAUSE_MAX, Math.max(10_000, (e.retryAfterSec || 0) * 1000)));
      remember(k, err, err.code === 'RATE' ? Math.min(5 * MIN, Math.max(MISS_MS.RATE, (e.retryAfterSec || 0) * 1000)) : MISS_MS[err.code]);
      throw err;
    }
    if (!r?.uuid) { const err = new Error(tx`Игрок ${name} не найден`); err.code = 'NOT_FOUND'; remember(k, err, MISS_MS.NOT_FOUND); throw err; }
    const v = { uuid: r.uuid, name: r.name || name, at: clock() };
    names.set(k, v); names.set(v.name.toLowerCase(), v); names.set(v.uuid, v);
    missedNames.delete(k);
    return v;
  }

  function remember(k, err, ms) {
    missedNames.set(k, { err, until: clock() + ms });
    if (missedNames.size > 2000) for (const [key, m] of missedNames) { if (clock() >= m.until || missedNames.size > 2000) missedNames.delete(key); }
  }

  /** Список профилей игрока. Свой — из ответа основного обновления, без запросов. */
  async function profilesOf(uuid, { force = false, ttlMs = ttl, open = false, quiet = false } = {}) {
    const own = o.owner();
    if (own.player?.uuid === uuid && own.raw?.resp) return { resp: own.raw.resp, at: own.raw.at };
    let c = rawProfiles.get(uuid);
    // После перезапуска сайта — последний ответ с диска (не старше суток), а не новый запрос в Hypixel
    if (!c && o.diskCache && !force) {
      const d = o.diskCache.get(`p_${uuid}`, diskTtl);
      if (d?.data) { c = { resp: d.data, at: d.at }; rawProfiles.set(uuid, c); }
    }
    if (c?.promise) return c.promise;
    if (quiet) { if (c?.at) return c; throw notOpened(); } // только кэш: ответа нет ни в памяти, ни на диске (до суток)
    if (c?.at && clock() - c.at < (force ? REFRESH_MIN_MS : open ? OPEN_TTL_MS : ttlMs)) return c; // «Обновить» — не чаще раза в минуту
    // Новые данные — только когда профиль открыли (open, кэш старше 10 минут) или кнопкой «Обновить»
    if (c?.at && !force && !open) return c;
    // Кооп-сосед владельца: общий остров уже лежит в свежем ответе по своему профилю. Берём его,
    // если свой запрос не удался или лимит на исходе (остальные профили соседа тогда не видны)
    const ownCoop = () => (own.raw?.resp?.profiles || []).some(p => p.members?.[uuid]) ? { resp: { profiles: own.raw.resp.profiles.filter(p => p.members?.[uuid]) }, at: own.raw.at } : null;
    if (budgetLeft() < 1) { const oc = ownCoop(); if (oc) return oc; }
    if (budgetLeft() < 1) { if (c) return c; const d = o.diskCache?.get(`p_${uuid}`, diskTtl); if (d?.data) return { resp: d.data, at: d.at }; throw rateError(); }
    const promise = api.getProfiles(uuid)
      .then(resp => { const v = { resp, at: clock() }; rawProfiles.set(uuid, v); trim(rawProfiles, maxRaw); o.diskCache?.set(`p_${uuid}`, resp, v.at); return v; })
      .catch(e => {
        if (c) { rawProfiles.set(uuid, c); return c; }
        rawProfiles.delete(uuid);
        const oc = ownCoop(); if (oc) return oc;
        // Hypixel не отдал (лимит, сбой) — последний ответ с диска (до суток) лучше пустой страницы
        const d = o.diskCache?.get(`p_${uuid}`, diskTtl);
        if (d?.data) { const v = { resp: d.data, at: d.at }; rawProfiles.set(uuid, v); return v; }
        throw e;
      });
    rawProfiles.set(uuid, { ...(c || {}), promise });
    return promise;
  }

  /** Garden (общий для острова) и музей (у каждого свой, но один ответ на весь остров) */
  async function extrasOf(profileId, uuid, { quiet = false } = {}) {
    const own = o.owner();
    if (own.raw?.profileId === profileId && own.raw.at && (own.raw.garden || own.raw.museum)) {
      return { garden: own.raw.garden, museum: own.raw.museum?.members?.[uuid] || null, museumFetched: !!own.raw.museum };
    }
    let c = extras.get(profileId);
    if (!quiet && (!c || clock() - c.at > 10 * MIN)) {
      if (budgetLeft() >= 2) {
        const [g, mu] = await Promise.allSettled([api.getGarden(profileId), api.getMuseum(profileId)]);
        c = { garden: g.status === 'fulfilled' ? parse.parseGarden(g.value) : c?.garden || null, museum: mu.status === 'fulfilled' ? mu.value : c?.museum || null, at: clock() };
        extras.set(profileId, c);
        trim(extras, maxRaw);
      }
    }
    return { garden: c?.garden || null, museum: c?.museum?.members?.[uuid] || null, museumFetched: !!c?.museum };
  }

  /** Кэш без предела рос с каждым новым ником (утечка памяти): выкидываем старые и лишние записи */
  function trim(map, max) {
    const now = clock();
    for (const [k, v] of map) if (!v.promise && v.at && now - v.at > rawTtl) map.delete(k);
    if (map.size <= max) return;
    const old = [...map.entries()].filter(([, v]) => !v.promise).sort((a, b) => (a[1].at || 0) - (b[1].at || 0));
    for (const [k] of old.slice(0, map.size - max)) map.delete(k);
  }

  function evict() {
    if (views.size <= maxViews) return;
    const old = [...views.entries()].sort((a, b) => a[1].seenAt - b[1].seenAt);
    for (const [k] of old.slice(0, views.size - maxViews)) views.delete(k);
  }

  async function build(v, { force = false, ttlMs = ttl, open = false, quiet = false } = {}, phases = []) {
    // Этапы этой загрузки: { name: 'hypixel'|'parse'|'analyze', start, end }. Запросы, которые ждут её же
    // (v.loading), берут из них ту часть, что пришлась на их ожидание
    // Этап пишется и при ошибке, тайм-ауте и отказе (finally): иначе время ожидания упавшего Hypixel терялось
    const timed = async (name, fn) => { const start = perfNow(); try { return await fn(); } finally { phases.push({ name, start, end: perfNow() }); } };
    // Гильдия — параллельно с профилем; новый запрос только пока лимит ключа не на исходе (как у ранга)
    // quiet — сборка только из кэша (тихий запрос страницы): ни одного запроса в Hypixel, гильдия — из кэша, онлайна и ранга нет
    const guildP = o.guildFor ? o.guildFor(v.player.uuid, { allowFetch: !quiet && budgetLeft() > 10 }).catch(() => null) : null;
    // Ранг (/player) — тоже параллельно с профилем, а не после разбора: раньше запросы шли друг за другом,
    // и первое открытие нового игрока ждало их сумму (до 2–3 с)
    const rankP = o.rankFor && !quiet && budgetLeft() > 10 ? o.rankFor(v.player.uuid).catch(() => null) : null;
    const { resp, at } = await timed('hypixel', () => profilesOf(v.player.uuid, { force, ttlMs, open, quiet }));
    const list = resp?.profiles || [];
    v.profiles = list.filter(p => p.members?.[v.player.uuid]).map(p => ({ id: p.profile_id, name: p.cute_name, selected: !!p.selected, mode: p.game_mode || 'normal', members: Math.max(1, coopRoster(p).length) }));
    const want = v.wantProfile;
    const profile = (want && list.find(p => p.profile_id === want.replace(/-/g, ''))) || parse.pickProfile(list.filter(p => p.members?.[v.player.uuid]), v.player.uuid, want);
    if (!profile) { const e = new Error(tx`У игрока ${v.player.name} нет профилей SkyBlock (или API выключен в настройках)`); e.code = 'NO_PROFILE'; throw e; }
    // Просили профиль, которого у игрока нет (опечатка, удалён) — показываем основной, но говорим об этом
    const w = (want || '').toLowerCase().replace(/-/g, '');
    v.missingProfile = w && w !== String(profile.cute_name || '').toLowerCase() && w !== profile.profile_id ? want : null;
    // Bingo — лишний запрос: только у кого есть Bingo-профиль и пока лимит ключа не на исходе (кэш 6 часов); параллельно с Garden и музеем
    const bingoP = o.bingoFor && !quiet && v.profiles.some(p => p.mode === 'bingo') && budgetLeft() > 10 ? o.bingoFor(v.player.uuid).catch(() => null) : null;
    const extra = await timed('hypixel', () => extrasOf(profile.profile_id, v.player.uuid, { quiet }));
    const member = await timed('parse', () => parse.parseMember(profile, v.player.uuid, extra));
    // ранг, гильдия, Bingo — их запросы шли параллельно с профилем, здесь ждём остаток
    await timed('hypixel', async () => {
      // ранг — лишний запрос: только пока лимит ключа не на исходе
      if (rankP) member.rank = await rankP;
      member.hypixel = (o.hypixelInfo || hypixelInfo)(v.player.uuid); // из того же ответа /player, без запроса
      if (guildP) member.guild = await guildP;
      // Bingo — лишний запрос: только у кого есть Bingo-профиль и пока лимит ключа не на исходе (кэш 6 часов)
      if (bingoP) {
        const raw = await bingoP;
        member.bingo = (o.bingoOf || bingoOf)(raw, o.bingoEvent?.() || null);
        if (member.gameMode === 'bingo') member.bingoGoals = bingoGoalsLeft(raw, o.bingoEvent?.() || null);
      }
    });
    const analysis = await timed('analyze', () => analyze(member));
    const snap = (() => { try { return (o.snapshot || snapshot)(member, analysis.gear); } catch { return null; } })();
    // Лента изменений и график роста — только у игроков с аккаунтом на сайте (keepHistory). Чужих игроков без
    // аккаунта сайт не отслеживает даже в памяти: правила Hypixel против истории чужой статистики
    const account = !!o.keepHistory?.(v.player.name);
    if (!account) { v.feed = []; v.history = []; v.historyKey = null; }
    if (snap && v.lastSnap && account) {
      const ev = diffFeed(v.lastSnap, snap);
      if (ev.length) v.feed = [...ev, ...v.feed].slice(0, 100);
    }
    if (snap) {
      v.lastSnap = snap;
      // История: снимок раз в час с тем же прореживанием, что у своего профиля, и на диске
      const hk = `${v.player.uuid}_${profile.profile_id}`;
      const keep = account && !!o.historyFiles;
      if (keep && v.historyKey !== hk) { v.history = o.historyFiles.load(hk); v.historyKey = hk; }
      // Точка графика — только когда от Hypixel пришли новые данные, и со временем этих данных
      // (сборка из кэша после перезапуска или вытеснения из памяти новых точек не добавляет)
      const fresh = account && !quiet && !!at && at !== v.dataAt && clock() - at < OPEN_TTL_MS;
      if (fresh) {
        const r = pushSnapshot(v.history, { ...snap, t: at });
        v.history = r.history;
        if (r.added && keep) o.historyFiles.save(hk, v.history);
      }
    }
    Object.assign(v, { member, analysis, status: 'ok', error: null, errorCode: null, updatedAt: at || clock(), dataAt: at || 0 });
    try { o.onUpdate?.(v); } catch (e) { console.warn('[профили]', e.message); } // рейтинг (server/leaderboard.js)
    return v;
  }

  function refreshInBackground(v, opts) {
    if (v.loading) return v.loading;
    v.loadPhases = [];
    v.loading = build(v, opts, v.loadPhases)
      .catch(e => { v.status = v.member ? 'ok' : (e.code === 'NO_KEY' ? 'no_key' : 'error'); v.error = e.message; v.errorCode = e.code || null; if (!v.member) throw e; return v; })
      .finally(() => { v.loading = null; });
    return v.loading;
  }

  return {
    /** Свой основной профиль? Тогда ответ даёт state.js как раньше. */
    isOwner(req) {
      if (!req) return true;
      const own = o.owner();
      if (!own.player) return req.player.toLowerCase() === (o.ownerName?.() || '').toLowerCase() && !req.profile;
      const nick = fixNick(req.player);
      const same = nick.toLowerCase() === ownerName() || nick.replace(/-/g, '').toLowerCase() === own.player.uuid;
      if (!same) return false;
      const p = req.profile.toLowerCase();
      return !p || p === own.member?.profileName?.toLowerCase() || p === own.member?.profileId;
    },

    /**
     * Профиль игрока для страниц сайта. В Hypixel ходит только по действию человека:
     * open — человек сам открыл профиль (заход, перезагрузка, выбор ника, команда бота): свежие данные, если
     * сохранённым больше OPEN_TTL_MS; force — кнопка «Обновить» (не чаще раза в минуту).
     * Без open/force (таймеры страниц, сравнение) и passive (вкладка в фоне) — только кэш: профиля нет
     * в памяти — ошибка NOT_OPENED/PASSIVE без запросов в Hypixel.
     * peek — второстепенный блок (план покупок): только то, что уже в памяти. Профиля нет — сразу ошибка NOT_LOADED,
     * без ожидания Hypixel: его загрузит основной запрос страницы (/api/state), а блок спросит ещё раз.
     */
    async get(req, { force = false, ttlMs = ttl, passive = false, peek = false, open = false, timing = null } = {}) {
      const typed = String(req.player || '').trim();
      req = { ...req, player: fixNick(typed) };
      const badName = () => { const e = new Error(/[а-яё]/i.test(typed) ? tx`«${typed}» — не ник Minecraft: ники пишутся только латиницей, цифрами и _` : 'Такого ника не бывает: только латиница, цифры и _, до 16 символов'); e.code = 'BAD_NAME'; return e; };
      if (!validName(req.player)) throw badName();
      // Русская раскладка: «щцтуксфе» ищем как ownercat; если такого игрока нет — понятная ошибка про кириллицу, а не «rjnbr не найден»
      const tm = perfNow();
      const player = await uuidOf(req.player).catch(e => { throw req.player !== typed && e.code === 'NOT_FOUND' ? badName() : e; })
        .finally(() => { if (timing) timing.mojang = (timing.mojang || 0) + (perfNow() - tm); });
      // Сколько этот запрос ждал каждого этапа загрузки профиля (для учёта скорости на «Сервере»)
      const waitLoad = async p => {
        const ph = v.loadPhases, a = perfNow();
        try { return await p; } finally {
          if (timing && ph) { const b = perfNow(); for (const x of ph) timing[x.name] = (timing[x.name] || 0) + overlap(a, b, x.start, x.end); }
        }
      };
      const key = `${player.uuid}:${(req.profile || '').toLowerCase()}`;
      let v = views.get(key);
      if (peek && !v?.member) { const e = new Error('Профиль ещё загружается'); e.code = 'NOT_LOADED'; throw e; }
      if (!v) {
        v = { key, player: { uuid: player.uuid, name: player.name }, wantProfile: req.profile || '', profiles: [], member: null, analysis: null, status: 'loading', error: null, updatedAt: 0, feed: [], history: [], lastSnap: null, loading: null, seenAt: clock() };
        views.set(key, v);
        evict();
      }
      v.seenAt = clock();
      if (peek) return v;
      // Человек сам открыл профиль или нажал «Обновить» — можно спросить Hypixel. Иначе (таймер страницы, сравнение,
      // фоновая вкладка) — только то, что уже есть: и после перезапуска сайта, и когда профиль вытеснен из памяти
      const opened = open && !passive;
      if (!v.member && !force && !opened) {
        if (v.loading) { await waitLoad(v.loading); return v; } // профиль уже грузится по чьему-то открытию — ждём его
        // Фоновая вкладка — не грузим вовсе. Тихий запрос (переход по разделам, таймер) — собираем только из кэша
        // (сырой ответ в памяти или на диске до суток), без единого запроса в Hypixel; кэша нет — ждём открытия
        if (!passive) {
          try { await waitLoad(refreshInBackground(v, { quiet: true })); return v; } catch { /* кэша нет */ }
        }
        views.delete(key);
        throw notOpened(passive);
      }
      if (!v.member) {
        try { await waitLoad(refreshInBackground(v, { force, ttlMs, open: opened })); } catch (e) { views.delete(key); throw e; }
      } else if (force) {
        await waitLoad(refreshInBackground(v, { force: true })).catch(() => {});
      } else if (opened && clock() - v.updatedAt >= OPEN_TTL_MS) {
        await waitLoad(refreshInBackground(v, { open: true })).catch(() => {});
      }
      return v;
    },

    /**
     * Кооп-соседи открытого профиля с никами — для быстрого переключения и сравнения.
     * Ники берутся у Mojang (без ключа Hypixel) и кэшируются на сутки; не ответил — ник null, вместо него uuid.
     */
    async coopOf(member) {
      const list = (member?.coopRoster || []).filter(c => c.uuid !== member.uuid);
      const named = await Promise.all(list.map(async c => {
        const known = names.get(c.uuid);
        if (known && clock() - known.at < 24 * 60 * MIN) return { ...c, name: known.name };
        const r = await uuidOf(c.uuid).catch(() => null);
        return { ...c, name: r?.name || null };
      }));
      const me = (member?.coopRoster || []).find(c => c.uuid === member.uuid);
      return { profile: member?.profileName || null, profileId: member?.profileId || null, share: me?.share ?? null, members: named };
    },

    /** Названия профилей SkyBlock игрока (для проверки профиля друга на /account) */
    async profileNames(name) {
      const player = await uuidOf(fixNick(String(name || '').trim()));
      const { resp } = await profilesOf(player.uuid);
      return (resp?.profiles || []).filter(p => p.members?.[player.uuid]).map(p => p.cute_name).filter(Boolean);
    },

    /**
     * Аккаунт игрока на сайте удалён или переименован: его лента и история больше не показываются никому.
     * Память чистим сразу; files: true — ещё и файлы истории на диске (при удалении аккаунта). Профиль владельца
     * и игрока, у которого аккаунт всё ещё есть (keepHistory), не трогаем. Ник → uuid без запросов в Hypixel (Mojang и кэш).
     * @returns {Promise<{ uuid: string|null, views: number, files: number }>}
     */
    async forget(name, { files = false } = {}) {
      const n = String(name || '').trim().toLowerCase();
      if (!n || n === ownerName() || o.keepHistory?.(name)) return { uuid: null, views: 0, files: 0 };
      let uuid = null, count = 0;
      for (const v of views.values()) {
        if (String(v.player?.name || '').toLowerCase() !== n) continue;
        uuid = v.player.uuid; count++;
        v.feed = []; v.history = []; v.historyKey = null;
      }
      if (!files || !o.historyFiles?.removePlayer) return { uuid, views: count, files: 0 };
      if (!uuid) uuid = (await uuidOf(n).catch(() => null))?.uuid || null;
      const own = String(o.owner().player?.uuid || '').replace(/-/g, '').toLowerCase();
      if (!uuid || String(uuid).replace(/-/g, '').toLowerCase() === own) return { uuid, views: count, files: 0 };
      return { uuid, views: count, files: o.historyFiles.removePlayer(uuid) };
    },

    stats() {
      return { views: views.size, rawProfiles: rawProfiles.size, extras: extras.size, keyedLast5min: api.keyedCallsRecent?.() ?? 0, friendBudgetLeft: budgetLeft() };
    },
    _views: views,
  };
}
