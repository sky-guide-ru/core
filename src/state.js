// Общее состояние, обновление профиля и лента изменений
import { rankFor, hypixelInfo } from './rank.js';
import { rankOf, profileMode } from './lib/profile-mode.js';
import { npcCoinPrice, obtainHint } from './lib/npc-shop.js';
import { hypixelInfoOf } from './lib/hypixel-player.js';
import { guildFor } from './guild.js';
import { statusFor, bingoRawFor } from './live.js';
import { statusOf, bingoOf, bingoGoalsLeft } from './lib/live-status.js';
import { bingoEvent } from './calendar/index.js';
import fs from 'node:fs';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { config } from './config.js';
import { resolveUuid, getProfiles, getGarden, getMuseum, keyedPause, setKeyOwner } from './hypixel.js';
import { pickProfile, parseMember, parseGarden } from './parse/profile.js';
import { analyzeAccessories, analyzeGear } from './parse/gear.js';
import { advise, diffRoadmaps } from './analysis/roadmap.js';
import { moneyMethodsSteps, setMoneyOwner, marketCtx } from './analysis/money.js';
import { npcOnlyCtx } from './market/methods.js';
import { SKILLS, SLAYERS } from '../i18n/ru.js';
import { pricesReady, priceOf, buyPriceOf, prices } from './prices.js';
import { magicFind } from './calc/magic-find.js';
import { statSheet } from './calc/stats.js';
import { wikiMe } from './wiki/player.js';
import { gemPlan, gemCandidates } from './calc/gems.js';
import { classify } from './analysis/item-upgrades.js';
import { buildUpgrades } from './lib/acc-upgrades.js';
import { petScoreSummary } from './analysis/pet-score.js';
import { enrichGuide } from './guides/refs.js';
import { chocolateAdvice } from './analysis/chocolate.js';
import { returningInfo } from './analysis/returning.js';
import { dailiesOf } from './analysis/dailies.js';
import { liveCtx } from './analysis/daily-npcs.js';
import { sbxpPlan } from './analysis/sbxp.js';
import { dungeonChests } from './market/methods/combat.js';
import { listByCategory } from './items-ru/index.js';
import { neu, itemName } from './neu.js';
import { museumSummary } from './museum/index.js';
import { analyzeCollections } from './collections/index.js';
import { pushSnapshot, compactHistory } from './history.js';
import { createDiskCache } from './lib/disk-cache.js';
import { tx, messageOf, remember } from '../i18n/msg.js';
import { loadDict } from '../i18n/dict.js';
import { pieces } from '../i18n/runtime.js';

export const bus = new EventEmitter();
bus.setMaxListeners(100);

export const state = {
  status: 'starting',
  error: null,
  player: null,
  member: null,
  analysis: null,
  profiles: [],
  updatedAt: 0,
  feed: [],          // лента изменений
  history: [],       // почасовые снимки ключевых показателей
};

const HIST = () => path.join(config.dataDir, 'profile-history.json');
const FIXTURE = () => path.join(config.dataDir, 'fixture-profiles.json');

// История прореживается при загрузке: файл, записанный до прореживания (60 дней по часу), сразу ужимается
// lastSnap — последний снимок (не только часовой): после перезапуска сервера (автообновление с main) лента сравнивает
// с ним, а не с часовой точкой истории, иначе прирост с прошлого часа попадает в ленту ещё раз после каждого рестарта
let savedSnap = null;
try { const h = JSON.parse(fs.readFileSync(HIST(), 'utf8')); state.history = compactHistory(h.history || []); state.feed = h.feed || []; savedSnap = h.lastSnap || null; } catch {}

const r3 = x => +(Number(x) || 0).toFixed(3);
const lvl = l => r3((l?.level || 0) + (l && l.progress < 1 ? l.progress : 0));
const sum = o => Object.values(o || {}).reduce((s, v) => s + (Number(v) || 0), 0);

/**
 * Почасовой снимок для графиков истории. Поля t, sb, nw, coins, mp, cata, skills, slayers — как и раньше
 * (старые снимки остаются совместимыми), остальное добавлено для графиков «по всем показателям».
 */
export function snapshot(m, gear) {
  const s = {
    t: Date.now(),
    sb: m.sbLevel,
    nw: Math.round(gear.networth.total),
    coins: Math.round(gear.networth.coins),
    mp: m.magicalPower,
    cata: +(m.dungeons.catacombs.level + m.dungeons.catacombs.progress).toFixed(3),
    skills: Object.fromEntries(Object.entries(m.skills).map(([k, s]) => [k, Math.round(s.xp)])),
    slayers: Object.fromEntries(Object.entries(m.slayers).map(([k, s]) => [k, s.xp])),
  };
  const extra = {
    items: Math.round(gear.networth.items || 0),
    bank: Math.round(m.bank || 0),
    purse: Math.round(m.purse || 0),
    classes: m.dungeons?.classes ? Object.fromEntries(Object.entries(m.dungeons.classes).map(([k, c]) => [k, lvl(c)])) : null,
    secrets: m.dungeons?.secrets,
    floors: sum(m.dungeons?.floors) + sum(m.dungeons?.masterFloors),
    hotm: lvl(m.mining?.hotm),
    powder: m.mining?.powder ? { mithril: m.mining.powder.mithril || 0, gemstone: m.mining.powder.gemstone || 0, glacite: m.mining.powder.glacite || 0 } : null,
    hotfXp: m.hotfXp,
    garden: m.garden?.experience,
    visitors: m.garden?.visitorsServed,
    kuudra: sum(m.crimson?.kuudra),
    rep: Math.max(m.crimson?.barbarianRep || 0, m.crimson?.mageRep || 0),
    trophy: m.crimson?.trophyFish?.total_caught || sum(m.crimson?.trophyFish && Object.fromEntries(Object.entries(m.crimson.trophyFish).filter(([k, v]) => /_(bronze|silver|gold|diamond)$/.test(k) && typeof v === 'number'))),
    petScore: m.leveling?.petScore,
    pets: m.pets?.length,
    souls: m.fairySouls?.collected,
    museum: m.museum?.status === 'ok' ? m.museum.count : null,
    bestiary: m.bestiaryMilestone,
    tasks: m.leveling?.tasksDone,
  };
  // Нет данных (API выключен, поля нет у профиля) — поле не пишем, и на графике будет «нет данных», а не ноль
  for (const [k, v] of Object.entries(extra)) if (v != null && !Number.isNaN(v)) s[k] = v;
  return s;
}

// Старые записи ленты (до сохранения ключа на диск): ключ восстанавливаем по виду строки, чтобы английская версия их перевела
const LEGACY_FEED = [
  [/^\+(.+) опыта слеера: (.+)$/, '+{0} опыта слеера: {1}'],
  [/^\+(.+) опыта: (.+)$/, '+{0} опыта: {1}'],
  [/^Новый совет: (.+)$/s, 'Новый совет: {0}'],
  [/^Выполнено: (.+)$/s, 'Выполнено: {0}'],
  [/^Новый уровень SkyBlock: (\d+)!$/, 'Новый уровень SkyBlock: {0}!'],
];
/** Ключ строки ленты и ключи её значений (заголовок шага плана — тоже строка с ключом): без них английская лента остаётся русской */
export function saveFeedMsg(e) {
  const m = messageOf(e.text);
  if (!m) return;
  e.msg = { key: m.key, vals: m.vals.map(String) };
  const sub = e.msg.vals.map(v => { const x = messageOf(v); return x ? { key: x.key, vals: x.vals.map(String) } : null; });
  if (sub.some(Boolean)) e.msg.sub = sub;
}

let tplRes = null; // шаблоны словаря с вставками → регулярки (для старых записей, сохранённых без ключей значений)
function tplMsg(text) {
  if (!tplRes) {
    tplRes = [];
    for (const key of Object.keys(loadDict())) {
      if (!/\{\d+\}/.test(key)) continue;
      const parts = pieces(key);
      const lit = parts.filter(x => typeof x === 'string').join('');
      if (lit.length < 8) continue;
      const order = [];
      const src = parts.map(x => typeof x === 'string' ? x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : (order.push(x), '(.+?)')).join('');
      tplRes.push({ key, order, lit: lit.length, re: new RegExp('^' + src + '$', 's') });
    }
    tplRes.sort((a, b) => b.lit - a.lit);
  }
  for (const t of tplRes) {
    const m = t.re.exec(text);
    if (m) { const vals = []; t.order.forEach((n, i) => { vals[n] = m[i + 1]; }); return { key: t.key, vals }; }
  }
  return null;
}

/** Лента с диска: записываем ключи в реестр переводчика; у старых записей ключ заголовка шага находим по словарю */
export function restoreFeedMsg(e) {
  const msg = e.msg || legacyMsg(e.text);
  remember(e.text, msg);
  if (!msg) return;
  msg.vals.forEach((v, i) => {
    if (typeof v !== 'string' || !/[А-Яа-яЁё]/.test(v)) return;
    const sub = msg.sub?.[i] || (['done', 'advice'].includes(e.kind) ? tplMsg(v) : null);
    if (sub) remember(v, sub);
  });
}

export function legacyMsg(text) {
  for (const [re, key] of LEGACY_FEED) { const m = re.exec(text || ''); if (m) return { key, vals: m.slice(1) }; }
  return null;
}

// Шаги, которые зависят от цен и меняются без действий игрока — их в ленту не пишем
const PRICE_DRIVEN = /^(money-|mp-cheap|mp-expensive|mp-recomb|museum-cheap|museum-milestone|gear-upgrades)/;

/** Что изменилось в плане после обновления профиля: выполненные шаги и новые важные советы. */
export function adviceFeed(prevRoadmap, roadmap, t = Date.now()) {
  if (!prevRoadmap?.length || !roadmap) return [];
  const { completed, added } = diffRoadmaps(prevRoadmap.filter(s => !PRICE_DRIVEN.test(s.id)), roadmap.filter(s => !PRICE_DRIVEN.test(s.id)));
  return [
    ...completed.map(s => ({ t, kind: 'done', text: tx`Выполнено: ${s.title}` })),
    ...added.filter(s => s.priority >= 50).map(s => ({ t, kind: 'advice', text: tx`Новый совет: ${s.title}` })),
  ];
}

export function diffFeed(prev, cur) {
  if (!prev) return [];
  const ev = [];
  for (const [k, xp] of Object.entries(cur.skills)) {
    const d = xp - (prev.skills?.[k] || 0);
    if (d > 0) ev.push({ t: cur.t, kind: 'skill', text: tx`+${d.toLocaleString('ru-RU')} опыта: ${SKILLS[k]}` });
  }
  for (const [k, xp] of Object.entries(cur.slayers)) {
    const d = xp - (prev.slayers?.[k] || 0);
    if (d > 0) ev.push({ t: cur.t, kind: 'slayer', text: tx`+${d.toLocaleString('ru-RU')} опыта слеера: ${SLAYERS[k]?.name || k}` });
  }
  if (cur.mp !== prev.mp) ev.push({ t: cur.t, kind: 'mp', text: tx`Accessory Power: ${prev.mp} → ${cur.mp}` });
  if (Math.floor(cur.sb) > Math.floor(prev.sb)) ev.push({ t: cur.t, kind: 'level', text: tx`Новый уровень SkyBlock: ${Math.floor(cur.sb)}!` });
  if (Math.floor(cur.cata) > Math.floor(prev.cata)) ev.push({ t: cur.t, kind: 'level', text: tx`Catacombs ${Math.floor(cur.cata)}!` });
  const dc = cur.coins - prev.coins;
  if (Math.abs(dc) > 100_000) ev.push({ t: cur.t, kind: 'coins', text: tx`${dc > 0 ? '+' : ''}${dc.toLocaleString('ru-RU')} монет` });
  return ev;
}

/**
 * Полный анализ участника (аксессуары, снаряжение, план, заработок). Чистая функция: годится и для чужих профилей.
 * Шаги расчёта — генератор: после каждого крупного блока он отдаёт ход (yield). Синхронный analyzeMember проходит их
 * подряд, а analyzeMemberAsync между блоками пропускает вперёд запросы других посетителей (setImmediate),
 * и одна остановка сервера на полсекунды превращается в несколько коротких.
 */
export function analyzeMember(m) {
  const it = analyzeSteps(m);
  let r = it.next();
  while (!r.done) r = it.next();
  return r.value;
}

const yieldNow = () => new Promise(r => setImmediate(r));
/** То же, что analyzeMember, но не держит сервер: между блоками расчёта отвечает другим запросам. */
export async function analyzeMemberAsync(m, { onStep } = {}) {
  const it = analyzeSteps(m);
  let t = performance.now();
  let r = it.next();
  while (!r.done) {
    if (onStep) { const now = performance.now(); onStep(r.value, now - t); }
    await yieldNow();
    t = performance.now();
    r = it.next();
  }
  return r.value;
}

function* analyzeSteps(m) {
  const acc = analyzeAccessories(m);
  yield 'аксессуары';
  const gear = analyzeGear(m);
  yield 'снаряжение';
  let methods = [];
  // Способы заработка — по одному между паузами (их около полусотни, рынок считается заново после каждого обновления цен)
  try { methods = yield* moneyMethodsSteps(m, { networth: gear?.networth?.total }); } catch (e) { console.warn('[заработок]', e.message); }
  const { roadmap, map, plan, summary, power } = advise(m, acc, gear, methods);
  yield 'план';
  // Гемы в снаряжении: цены покупки на Bazaar, статы игрока (Onyx или Jasper) — как в шаге плана «Гемы»
  if (gear) {
    try {
      const noMkt = profileMode(m.gameMode).market === false;
      gear.gems = gemPlan(gemCandidates(gear, m, classify, neu.items), {
        costs: neu.constants?.gemstonecosts, price: buyPriceOf, sell: priceOf, market: !noMkt,
        coins: (m.purse || 0) + (m.bank || 0) + (m.personalBank || 0), stock: m.inv?.sacks, stats: power?.world || null,
      });
    } catch (e) { console.warn('[гемы]', e.message); }
  }
  yield 'гемы';
  // Ironman, Stranded, Bingo: покупать можно только у NPC за монеты — Museum и Pet Score считают по ценам NPC, а не AH
  const noMarket = profileMode(m.gameMode).market === false;
  const npcPrice = id => npcCoinPrice(neu.items, id);
  let museum = null;
  try { museum = museumSummary(m, { constants: neu.constants, price: noMarket ? npcPrice : priceOf, name: itemName }); if (museum && noMarket) museum.npcOnly = true; } catch (e) { console.warn('[музей]', e.message); }
  yield 'музей';
  let petScore = null;
  try { petScore = petScoreSummary(m, { petIds: allPetIds(), npcOnly: noMarket, price: noMarket ? npcPrice : priceOf, maxedPrice: noMarket ? () => 0 : id => { const b = prices.bin.get(id); return b?.max || 0; }, name: itemName }); if (petScore && noMarket) petScore.npcOnly = true; } catch (e) { console.warn('[pet score]', e.message); }
  // Подсказки по тексту карточки «Кап Taming»
  if (petScore?.taming?.text) {
    try {
      const t = petScore.taming;
      const text = [t.text.intro, t.text.note, ...t.candidates.map(c => c.name)].join('\n');
      t.refs = enrichGuide({ status: 'ok', sections: [{ kind: 'text', text }] }, { items: neu.items, constants: neu.constants, price: priceOf, noMarket }).refs;
    } catch (e) { console.warn('[taming refs]', e.message); }
  }
  yield 'Pet Score';
  let chocolate = null;
  try { chocolate = chocolateAdvice(m.extras?.chocolate); } catch (e) { console.warn('[Chocolate]', e.message); }
  // Magic Find — в куске «Снаряжения» (в /api/state не уходит)
  // Ironman, Stranded, Bingo: без рынка — цены только NPC, остальное «где добыть»
  if (gear) {
    try { gear.mf = magicFind(m, { constants: neu.constants, price: noMarket ? id => npcCoinPrice(neu.items, id) : buyPriceOf, name: itemName, upgrades: mfUpgrades(), noMarket, obtain: id => obtainHint(neu.items, id) }); } catch (e) { console.warn('[magic find]', e.message); }
  }
  const safe = (name, fn) => { try { return fn(); } catch (e) { console.warn(tx`[${name}]`, e.message); return null; } };
  // «Обзор»: перерыв в игре и ежедневные дела; «Прогресс»: дешёвый SkyBlock XP и сундуки данжей
  const returning = safe('возвращение', () => returningInfo(m));
  const dailies = safe('дейлики', () => dailiesOf(m, Date.now(), liveCtx(neu.items, noMarket)));
  yield 'Magic Find и дела';
  // Коллекции — тем же расчётом, что раздел «Коллекции» (кооп, максимум из справочника Hypixel)
  const colls = safe('коллекции', () => analyzeCollections(m));
  const sbxp = safe('SkyBlock XP', () => sbxpPlan(m, { acc, petScore, museumBest: museum?.best || null, museumFreeXp: museum?.canDonateXp || 0, noMarket, collections: colls?.status === 'ok' ? colls : null }));
  const chests = safe('сундуки', () => dungeonChests(noMarket ? npcOnlyCtx(marketCtx()) : marketCtx(), m));
  // Вики: что есть у игрока, уровни, Magic Find и Pet Luck (кусок «wiki», в /api/state не уходит)
  const wiki = safe('вики', () => {
    let petLuck = 0;
    try { petLuck = statSheet(m, { neu: { petnums: neu.constants?.petnums, bonuses: neu.constants?.bonuses } })?.total?.pet_luck || 0; } catch { petLuck = 0; }
    return wikiMe(m, { mf: gear?.mf || null, petLuck });
  });
  return { acc, gear, roadmap, map, plan, summary, power, methods, museum, petScore, chocolate, returning, dailies, sbxp, chests, wiki };
}

let upMemo = null;
function mfUpgrades() {
  const raw = neu.constants.misc?.talisman_upgrades;
  if (!upMemo || upMemo.raw !== raw) upMemo = { raw, map: raw ? buildUpgrades(raw) : {} };
  return upMemo.map;
}

// Все ID питомцев вида TYPE;N: из базы предметов и из аукциона (там бывают новые питомцы раньше базы)
function allPetIds() {
  const ids = new Set();
  try { for (const it of listByCategory('pet')) if (/;\d$/.test(it.id)) ids.add(it.id); } catch { /* база ещё грузится */ }
  // С аукциона — только редкости известных типов питомцев: у рун (HOT_RUNE;1) и прочего тот же вид id «ТИП;N»
  const types = new Set([...ids].map(id => id.split(';')[0]));
  for (const id of prices.bin.keys()) if (/^[A-Z0-9_]+;\d$/.test(id) && (types.size ? types.has(id.split(';')[0]) : !/RUNE/.test(id))) ids.add(id);
  return [...ids];
}

// Ключи ленты — здесь, а не при чтении файла выше: restoreFeedMsg пользуется LEGACY_FEED и tplRes, объявленными ниже файла-чтения (до них — TDZ, и загрузка молча обрывалась)
for (const e of state.feed) { try { restoreFeedMsg(e); } catch (err) { console.warn('[лента] запись не восстановлена:', err.message); } }
let lastSnap = savedSnap;
let analyzedAt = 0;
/** Шаги последнего разбора своего профиля и их время, мс (для панели «Сервер»): [{ step, ms }] */
export const analyzeTimings = { at: 0, steps: [] };
let chain = Promise.resolve(), pending = null;
/**
 * Пересчитать разбор своего профиля. Расчёт идёт кусками (analyzeMemberAsync) и не держит сервер.
 * Разборы идут по одному: вызовы, пришедшие, пока разбор ждёт очереди, получают его же результат.
 * @returns {Promise<Object|undefined>} gear нового разбора
 */
export function reanalyze() {
  if (pending) return pending;
  const job = chain.then(async () => {
    pending = null;
    const m = state.member;
    if (!m) return undefined;
    const steps = [];
    const a = await analyzeMemberAsync(m, { onStep: (step, ms) => steps.push({ step, ms: Math.round(ms) }) });
    Object.assign(analyzeTimings, { at: Date.now(), steps });
    // Пока считали, мог прийти новый профиль: тогда его разбор уже стоит в очереди, а этот устарел
    if (state.member === m) { state.analysis = a; analyzedAt = Date.now(); }
    return a.gear;
  });
  pending = job;
  chain = job.catch(() => {});
  return job;
}
/**
 * Пересчёт на новые цены, если разбор не свежий. Раньше раз в минуту он шёл дважды: после обновления профиля
 * и тут же на цены.
 * @returns {Promise<boolean>} пересчитал ли
 */
export async function reanalyzeForPrices(freshMs = 30_000) {
  if (Date.now() - analyzedAt < freshMs) return false;
  await reanalyze();
  return true;
}

// Как часто тратить лимит ключа на свой профиль. Раньше — каждую минуту круглые сутки и сразу три запроса
// (профиль, Garden, музей): ~4300 запросов в день, хотя суточный лимит ключа разработчика намного меньше.
// Теперь раз в минуту — только пока профиль кто-то смотрит (видимая вкладка), без зрителей — раз в 15 минут;
// Garden — не чаще раза в 5 минут, музей — раза в 30 (меняются редко). После 429 ключ на паузе: не спрашиваем вовсе.
export const OWNER_IDLE_MS = 15 * 60_000;
export const GARDEN_MS = 5 * 60_000;
export const MUSEUM_MS = 30 * 60_000;
const WATCH_MS = 3 * 60_000;
let watchedAt = 0, attemptAt = 0;
const ownerDisk = createDiskCache({ dir: process.env.NODE_TEST_CONTEXT ? null : path.join(config.dataDir, 'hypixel-cache') });
/** Профиль владельца открыт в видимой вкладке (вызывается из /api на каждый такой запрос) */
export function markOwnerWatched(t = Date.now()) { watchedAt = t; }
// Автоопрос профилей Hypixel (переключатель «Ключ Hypixel» → «Автоопрос», data/hypixel-poll.json в api). По умолчанию
// выключен: правила Hypixel (developer.hypixel.net/policies) запрещают постоянно опрашивать данные игроков ради истории.
// Выключен — в Hypixel за профилем ходим только по действию игрока: кнопка «Обновить» (POST /api/refresh)
// или первое открытие профиля, которого нет ни в памяти, ни на диске. Свой профиль после перезапуска — с диска.
let autoPoll = false;
/** Включить или выключить автоопрос профилей (api: страница «Ключ Hypixel») */
export function setAutoPoll(on) { autoPoll = !!on; }
/** Включён ли автоопрос профилей */
export function autoPollOn() { return autoPoll; }

/** Пора ли фоновому циклу обновлять свой профиль (только при включённом автоопросе) */
export function ownerRefreshDue(now = Date.now(), { every = config.profileRefresh, paused = keyedPause(), auto = autoPoll } = {}) {
  if (!auto) return false;
  if (now - attemptAt < every - 2000) return false; // и после неудачи — не чаще раза в минуту
  // Ключ на паузе: в Hypixel не ходим, но если профиля в памяти нет (перезапуск), обновление поднимет его с диска
  if (paused) return !state.member;
  const age = now - (state.updatedAt || 0);
  if (state.status !== 'ok') return true; // первый запуск или прошлое обновление не удалось
  return age >= (now - watchedAt < WATCH_MS ? every - 2000 : OWNER_IDLE_MS);
}

// Одно обновление за раз: двойной клик «Обновить», несколько вкладок и фоновый цикл не шлют
// параллельные запросы в Hypixel (каждое обновление — 3 запроса, лимит ключа легко выбить)
let inFlight = null;
/**
 * Обновить свой профиль. diskOnly — без запросов в Hypixel: поднять последний сохранённый ответ любой давности
 * (после перезапуска при выключенном автоопросе). Нет его на диске — профиль загрузится по первому действию игрока.
 */
export function refreshProfile({ diskOnly = false } = {}) {
  if (!inFlight) attemptAt = Date.now();
  if (!inFlight) inFlight = doRefreshProfile({ diskOnly }).finally(() => { inFlight = null; });
  return inFlight;
}

let bootTried = false;
/**
 * Шаг фонового цикла своего профиля (api, раз в 20 с). Автоопрос включён — обновление по расписанию (ownerRefreshDue).
 * Выключен — один раз после запуска профиль поднимается с диска, без Hypixel; дальше только кнопка «Обновить».
 */
export async function ownerBackgroundTick(now = Date.now()) {
  if (autoPoll) { if (ownerRefreshDue(now)) await refreshProfile(); return; }
  if (state.member || bootTried) return;
  bootTried = true;
  await refreshProfile({ diskOnly: true });
}

/** Автоопрос выключен: свой профиль, открытый человеком, обновляется, если данным больше 10 минут (как чужие, players.js) */
export const OWNER_OPEN_MS = 10 * 60_000;
/** «Обновить» своего профиля — не чаще раза в минуту */
export const OWNER_REFRESH_MIN_MS = 60_000;
/**
 * Человек сам открыл свой профиль (заход на сайт, перезагрузка, возврат на вкладку; не тихое перечитывание):
 * при выключенном автоопросе — свежие данные, если сохранённым больше OWNER_OPEN_MS. Промис обновления или null.
 */
export function ownerOpened(now = Date.now()) {
  if (autoPoll || keyedPause()) return null;
  if (inFlight) return inFlight;
  if (state.member && now - (state.updatedAt || 0) < OWNER_OPEN_MS) return null;
  if (now - attemptAt < 60_000) return null; // Hypixel не ответил недавно — не долбим
  return refreshProfile().catch(() => {});
}
/** «Обновить» своего профиля: не чаще раза в минуту (свежим данным меньше минуты — уже свежие) */
export function ownerManualRefresh(now = Date.now()) {
  if (inFlight) return inFlight;
  if (state.member && now - (state.updatedAt || 0) < OWNER_REFRESH_MIN_MS) return Promise.resolve();
  return refreshProfile();
}

/**
 * Профиль владельца открыли, а его нет ни в памяти, ни на диске (новый сайт, автоопрос выключен):
 * первая загрузка по действию игрока. Не чаще раза в минуту, если Hypixel не ответил.
 */
export function ownerFirstLoad(now = Date.now()) {
  if (autoPoll || state.member || inFlight || keyedPause()) return null;
  if (now - attemptAt < 60_000) return null;
  return refreshProfile().catch(() => {});
}

async function doRefreshProfile({ diskOnly = false } = {}) {
  try {
    let resp;
    const useFixture = !config.apiKey && fs.existsSync(FIXTURE());
    if (useFixture) {
      resp = JSON.parse(fs.readFileSync(FIXTURE(), 'utf8'));
      state.demo = true;
      state.player ||= { uuid: Object.keys(resp.profiles[0].members)[0], name: config.player };
    }
    if (!state.player) state.player = await resolveUuid(config.player);
    const uuid = state.player.uuid;
    // Гильдия — параллельно с профилем: из кэша (час) сразу, иначе один запрос, который не задерживает профиль
    // diskOnly — ни одного запроса в Hypixel: гильдия, онлайн, Bingo и ранг не спрашиваются
    const quiet = state.demo || diskOnly;
    const guildP = quiet ? Promise.resolve(null) : guildFor(uuid).catch(() => null);
    // Онлайн и остров (/status) — только пока профиль смотрят, Bingo — раз в 6 часов (live.js)
    const statusP = quiet || Date.now() - watchedAt >= WATCH_MS ? Promise.resolve(null) : statusFor(uuid).catch(() => null);
    const bingoP = quiet ? Promise.resolve(null) : bingoRawFor(uuid).catch(() => null);
    setMoneyOwner(uuid); // личные настройки «Заработка» (Fortune, Forge, сессии) — только для своего профиля
    // Первый запуск после перезапуска сайта: свежий (до 10 минут) ответ с диска вместо запросов в Hypixel.
    // diskOnly — ответ любой давности; его нет — профиль ждёт первого действия игрока
    let disk = !useFixture && !state.raw ? ownerDisk.get('owner', diskOnly ? undefined : 10 * 60_000) : null, staleErr = null;
    if (disk && disk.data?.uuid !== uuid) disk.data = null;
    if (diskOnly && !useFixture && !disk?.data) return state.status;
    if (disk?.data) resp = disk.data.resp;
    else if (!useFixture) {
      try { resp = await getProfiles(uuid); } catch (e) {
        // Сайт перезапустился, а Hypixel не отдаёт профиль (лимит, сбой): берём сохранённый ответ любой давности,
        // иначе разделы, которые считает сервер (гайды, запасы, музей…), пусты до сброса лимита
        const old = !state.raw ? ownerDisk.get('owner') : null;
        if (!old?.data || old.data.uuid !== uuid) throw e;
        disk = old; resp = old.data.resp; staleErr = e;
      }
    }
    state.profiles = (resp.profiles || []).map(p => ({ id: p.profile_id, name: p.cute_name, selected: !!p.selected, mode: p.game_mode || 'normal' }));
    const profile = pickProfile(resp.profiles, uuid, config.profileName);
    if (!profile) throw new Error('У игрока нет профилей SkyBlock');
    const extra = {};
    // Сырые ответы храним: профили друзей по тому же острову (кооп) и другие свои профили берутся отсюда без лишних запросов
    const prevRaw = disk?.data ? { ...disk.data, profileId: disk.data.profileId } : state.raw;
    const fetchedAt = disk?.data ? disk.at : Date.now();
    state.raw = { resp, at: fetchedAt, garden: null, museum: null, profileId: profile.profile_id };
    if (state.demo) {
      try { extra.garden = state.raw.garden = parseGarden(JSON.parse(fs.readFileSync(path.join(config.dataDir, 'fixture-garden.json'), 'utf8'))); } catch { /* в демо Garden может не быть */ }
    } else {
      setKeyOwner(uuid, profile.profile_id);
      const now = Date.now(), same = prevRaw?.profileId === profile.profile_id;
      // Garden и музей — из прошлого обновления, пока не устарели (diskOnly — какие есть, без запросов)
      if (same && prevRaw.garden && (diskOnly || now - (prevRaw.gardenAt || 0) < GARDEN_MS)) Object.assign(state.raw, { garden: prevRaw.garden, gardenAt: prevRaw.gardenAt });
      else if (!diskOnly) { try { state.raw.garden = parseGarden(await getGarden(profile.profile_id)); state.raw.gardenAt = now; } catch { if (same) Object.assign(state.raw, { garden: prevRaw.garden, gardenAt: prevRaw.gardenAt }); } }
      if (same && prevRaw.museum && (diskOnly || now - (prevRaw.museumAt || 0) < MUSEUM_MS)) Object.assign(state.raw, { museum: prevRaw.museum, museumAt: prevRaw.museumAt });
      else if (!diskOnly) { try { state.raw.museum = await getMuseum(profile.profile_id); state.raw.museumAt = now; } catch { if (same) Object.assign(state.raw, { museum: prevRaw.museum, museumAt: prevRaw.museumAt }); } }
      extra.garden = state.raw.garden || undefined;
      if (!disk?.data) ownerDisk.set('owner', { uuid, resp, profileId: profile.profile_id, garden: state.raw.garden, gardenAt: state.raw.gardenAt, museum: state.raw.museum, museumAt: state.raw.museumAt }, fetchedAt);
      if (state.raw.museum) { extra.museum = state.raw.museum.members?.[uuid] || null; extra.museumFetched = true; }
    }
    const prevRoadmap = state.analysis?.roadmap;
    state.member = await parseMember(profile, uuid, extra);
    if (!state.demo) { state.member.rank = diskOnly ? null : await rankFor(uuid).catch(() => null); state.member.hypixel = hypixelInfo(uuid); }
    else { try { const pl = JSON.parse(fs.readFileSync(path.join(config.dataDir, 'fixture-player.json'), 'utf8')).player; state.member.rank = rankOf(pl); state.member.hypixel = hypixelInfoOf(pl); } catch { /* в демо /player может не быть */ } }
    state.member.guild = await guildP;
    const demoFile = f => { try { return JSON.parse(fs.readFileSync(path.join(config.dataDir, f), 'utf8')); } catch { return null; } };
    state.member.online = state.demo ? statusOf(demoFile('fixture-status.json')) : await statusP;
    const bingoRaw = state.demo ? demoFile('fixture-bingo.json') : await bingoP;
    state.member.bingo = bingoOf(bingoRaw, bingoEvent());
    // Профиль Bingo: невыполненные цели ивента идут в план (advisor bingoRules)
    if (state.member.gameMode === 'bingo') state.member.bingoGoals = bingoGoalsLeft(bingoRaw, bingoEvent());
    const gear = await reanalyze();
    const snap = snapshot(state.member, gear);
    const prev = lastSnap || state.history[state.history.length - 1];
    const ev = [...diffFeed(prev, snap), ...adviceFeed(prevRoadmap, state.analysis?.roadmap, snap.t)];
    // ключ строки сохраняется вместе с лентой: после перезапуска английская версия переводит её так же
    for (const e of ev) saveFeedMsg(e);
    if (ev.length) state.feed = [...ev, ...state.feed].slice(0, 200);
    lastSnap = snap;
    // Пока цены не загрузились (сразу после перезапуска/автообновления), оценка = одни монеты: такую точку
    // в историю не пишем, иначе на графике «Состояние» провал после каждого обновления сайта
    // Раз в час; старые точки прореживаются до дневных (после 30 дней) и недельных (после года) — server/history.js
    // Профиль с диска (diskOnly) — не новые данные: точку истории с ними не пишем
    if (pricesReady() && !diskOnly) state.history = pushSnapshot(state.history, snap).history;
    fs.mkdirSync(config.dataDir, { recursive: true });
    fs.writeFileSync(HIST(), JSON.stringify({ history: state.history, feed: state.feed, lastSnap }));
    state.status = 'ok';
    state.error = null;
    state.limitedUntil = staleErr?.limitedUntil || null;
    state.updatedAt = fetchedAt;
    bus.emit('profile');
  } catch (e) {
    // Лимит Hypixel при уже загруженном профиле — не поломка: показываем последние данные, статус не трогаем
    if (e.code === 'RATE' && state.member) { state.limitedUntil = e.limitedUntil || null; bus.emit('profile'); return; }
    state.status = e.code === 'NO_KEY' ? 'no_key' : 'error';
    state.error = e.message;
    console.error('[профиль]', e.message);
    bus.emit('profile');
  }
}
