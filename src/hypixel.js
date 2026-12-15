// Клиент официального Hypixel API v2 (https://api.hypixel.net)
import { config } from './config.js';
import fs from 'node:fs';
import path from 'node:path';
import { scryptSync } from 'node:crypto';
import { getJson } from './http.js';
import { createKeyUsage } from './lib/key-usage.js';
import { tx } from '../i18n/msg.js';

// Отпечаток ключа: пауза 429 принадлежит ключу, на котором её получили (сам ключ в файл не пишем)
let fpMemo = { k: null, v: '' };
const keyFp = k => {
  if (!k) return '';
  if (fpMemo.k !== k) fpMemo = { k, v: scryptSync(String(k), 'sky-guide-key-fp', 12).toString('hex') }; // медленный хэш, считается один раз на ключ
  return fpMemo.v;
};

const BASE = 'https://api.hypixel.net/v2';

// Запросы с ключом идут через одни «ворота» (createKeyed):
// - журнал за 5 минут: лимит Hypixel — 300 запросов на ключ за 5 минут, по нему профили друзей решают,
//   можно ли сейчас спросить свежие данные;
// - одинаковые запросы, пока первый ещё летит, ждут его ответ, а не уходят второй раз;
// - после ответа 429 (лимит за 5 минут или суточный лимит ключа разработчика) ключ стоит на паузе до сброса:
//   запросы не уходят и сразу получают ошибку RATE, а сайт показывает последние полученные данные;
// - счётчик расхода по дням (server/lib/key-usage.js) для страницы «Сервер».
const KIND = p => (/\/skyblock\/(profiles|garden|museum)/.exec(p) || [])[1] || (p.startsWith('/player') ? 'player' : p.startsWith('/guild') ? 'guild' : p.startsWith('/status') ? 'status' : 'other');

export function createKeyed({ fetcher = getJson, usage = null, clock = () => Date.now(), apiKey = () => config.apiKey, pauseFile = null } = {}) {
  const log = [];
  const inflight = new Map();
  const own = new Set(); // uuid и id профиля владельца: расход делим на «свой профиль» и «чужие»
  // { until, daily, cause }. Хранится в файле: после перезапуска (выкладки) сайт не стучится в Hypixel до сброса
  let pause = null;
  if (pauseFile) { try { const p = JSON.parse(fs.readFileSync(pauseFile, 'utf8')); if (p?.until > clock()) pause = p; } catch { /* паузы нет */ } }

  function recent(windowMs = 5 * 60_000, now = clock()) {
    while (log.length && now - log[0] > windowMs) log.shift();
    return log.length;
  }
  const paused = () => {
    if (!pause || pause.until <= clock()) return null;
    // Ключ сменили (на странице, в .env или после перезапуска): пауза была у старого — снимаем
    if (pause.fp && pause.fp !== keyFp(apiKey())) { resetPause(); return null; }
    return { ...pause };
  };
  function rateError(p) {
    const left = Math.max(1, Math.round((p.until - clock()) / 60_000));
    const when = left >= 90 ? tx`примерно через ${Math.round(left / 60)} ч` : tx`через ${left} мин`;
    const e = new Error(p.daily
      ? tx`Сайт израсходовал суточный лимит запросов к Hypixel. Профили обновятся ${when}, пока показаны последние полученные данные`
      : tx`Hypixel ограничил частоту запросов. Профили обновятся ${when}`);
    e.code = 'RATE';
    e.limitedUntil = p.until;
    return e;
  }

  function call(apiPath) {
    const key = apiKey();
    if (!key) {
      const e = new Error('Не задан HYPIXEL_API_KEY в файле .env');
      e.code = 'NO_KEY';
      throw e;
    }
    const p = paused();
    if (p) { usage?.skipped('limited'); return Promise.reject(rateError(p)); }
    const same = inflight.get(apiPath);
    if (same) { usage?.skipped('deduped'); return same; }
    log.push(clock());
    const id = (/[?&](?:uuid|profile|player)=([\w-]+)/i.exec(apiPath) || [])[1]?.replace(/-/g, '').toLowerCase();
    usage?.count(KIND(apiPath), id && own.has(id) ? 'own' : 'others');
    const promise = Promise.resolve()
      .then(() => fetcher(`${BASE}${apiPath}`, { headers: { 'API-Key': key } }))
      .catch(e => {
        if (e.status === 429) {
          const daily = /daily/i.test(e.cause429 || e.message || '');
          // Срок из ответа Hypixel; без него — 5 минут (окно лимита), суточный — не дольше суток
          const sec = Math.min(24 * 3600, Math.max(60, Number(e.retryAfterSec) || (daily ? 3600 : 300)));
          pause = { until: clock() + sec * 1000, daily, cause: e.cause429 || null, at: clock(), fp: keyFp(key) };
          if (pauseFile) { try { fs.mkdirSync(path.dirname(pauseFile), { recursive: true }); fs.writeFileSync(pauseFile, JSON.stringify(pause)); } catch { /* не критично */ } }
          console.warn(`[hypixel] 429${daily ? ' (суточный лимит ключа)' : ''}: пауза запросов с ключом на ${Math.round(sec / 60)} мин`);
          throw rateError(pause);
        }
        throw e;
      })
      .finally(() => inflight.delete(apiPath));
    inflight.set(apiPath, promise);
    return promise;
  }

  /** Новый ключ: пауза после 429 была у старого ключа — снимаем её (и из файла) */
  function resetPause() {
    pause = null;
    if (pauseFile) { try { fs.rmSync(pauseFile, { force: true }); } catch { /* не критично */ } }
  }

  return {
    call, recent, paused, resetPause,
    setOwner(...ids) { own.clear(); for (const x of ids) if (x) own.add(String(x).replace(/-/g, '').toLowerCase()); },
    inflight: () => inflight.size,
  };
}

export const keyUsage = createKeyUsage({ file: path.join(config.dataDir, 'hypixel-usage.json') });
const gate = createKeyed({ usage: keyUsage, pauseFile: process.env.NODE_TEST_CONTEXT ? null : path.join(config.dataDir, 'hypixel-pause.json') });
export const keyedCallsRecent = (windowMs, now) => gate.recent(windowMs, now);
/** Пауза после 429: { until, daily, cause } или null */
export const keyedPause = () => gate.paused();
export const setKeyOwner = (...ids) => gate.setOwner(...ids);
/** Снять паузу 429 — после замены ключа */
export const resetKeyedPause = () => gate.resetPause();

/**
 * Проверить ключ, ещё не поставленный на сайт: один лёгкий запрос /counts с этим ключом.
 * → { ok, status, cause?, limit?, remaining?, resetSec? }. 429 — ключ рабочий, просто упёрся в лимит.
 * Ответ не попадает в учёт API (sbNoTrack), чтобы неверный ключ не пометил рабочий как сломанный.
 */
export async function checkKey(key, { fetcher = globalThis.fetch, timeout = 10_000 } = {}) {
  let res;
  try {
    res = await fetcher(`${BASE}/counts`, { headers: { 'API-Key': String(key || '').trim(), 'User-Agent': config.userAgent }, signal: AbortSignal.timeout(timeout), sbNoTrack: true });
  } catch (e) {
    return { ok: false, status: 0, cause: e?.name === 'TimeoutError' || e?.name === 'AbortError' ? 'Hypixel не ответил за 10 секунд' : 'Нет связи с Hypixel' };
  }
  const n = k => { const v = res.headers?.get?.(k); return v == null || v === '' ? null : Number(v); };
  const limits = { limit: n('ratelimit-limit'), remaining: n('ratelimit-remaining'), resetSec: n('ratelimit-reset') };
  if (res.ok || res.status === 429) return { ok: true, status: res.status, ...limits };
  let cause = null;
  try { cause = (await res.json())?.cause || null; } catch { /* не JSON */ }
  return { ok: false, status: res.status, cause: cause || `HTTP ${res.status}` };
}
const keyed = path => gate.call(path);

/** Поиск ника для страницы, которую ждёт посетитель (players.js uuidOf): на «слишком часто» (429) Mojang не спим
 *  по Retry-After (раньше это держало запросы /api/state до 33 с), а сразу пробуем запасной адрес или отвечаем ошибкой. */
export const NAME_LOOKUP = { timeout: 8000, retries: 1, maxWaitMs: 0 };
export async function resolveUuid(name, opts = undefined) {
  try {
    const d = await getJson(`https://api.mojang.com/users/profiles/minecraft/${encodeURIComponent(name)}`, opts);
    return { uuid: d.id, name: d.name };
  } catch (e) {
    // «Нет такого ника»: запасной адрес ответит то же самое, а лимит потратится
    if (e.status === 404 || e.status === 204) throw e;
    // запасной вариант
    const d = await getJson(`https://api.minecraftservices.com/minecraft/profile/lookup/name/${encodeURIComponent(name)}`, opts);
    return { uuid: d.id, name: d.name };
  }
}

/** Ник по uuid (кооп-соседи в ответе Hypixel записаны только uuid) */
export async function resolveName(uuid, opts = { timeout: 8000, retries: 1 }) {
  const id = String(uuid).replace(/-/g, '');
  const d = await getJson(`https://sessionserver.mojang.com/session/minecraft/profile/${id}`, opts);
  return { uuid: d.id || id, name: d.name };
}

export const getProfiles = uuid => keyed(`/skyblock/profiles?uuid=${uuid}`);
export const getGarden = profileId => keyed(`/skyblock/garden?profile=${profileId}`);
export const getMuseum = profileId => keyed(`/skyblock/museum?profile=${profileId}`);
export const getPlayer = uuid => keyed(`/player?uuid=${uuid}`);
// Гильдия игрока (src/guild.js хранит ответ час)
export const getGuild = uuid => keyed(`/guild?player=${uuid}`);
export const getStatus = uuid => keyed(`/status?uuid=${uuid}`);
export const getBingo = uuid => keyed(`/skyblock/bingo?uuid=${uuid}`);
export const getSkyblockNews = () => keyed('/skyblock/news');
// Лоты игрока на Auction House (висящие и закончившиеся, но не забранные) — блок «Мои лоты»
export const getPlayerAuctions = uuid => keyed(`/skyblock/auction?player=${uuid}`);
// Публичные эндпоинты, ключ не нужен
export const getBazaar = () => getJson(`${BASE}/skyblock/bazaar`);
export const getAuctionPage = page => getJson(`${BASE}/skyblock/auctions?page=${page}`);
export const getItemsResource = () => getJson(`${BASE}/resources/skyblock/items`);
export const getCollectionsResource = () => getJson(`${BASE}/resources/skyblock/collections`);
export const getElection = () => getJson(`${BASE}/resources/skyblock/election`);
export const getFireSales = () => getJson(`${BASE}/skyblock/firesales`);
export const getBingoResource = () => getJson(`${BASE}/resources/skyblock/bingo`);
export const getSkillsResource = () => getJson(`${BASE}/resources/skyblock/skills`);
