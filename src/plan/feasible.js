// «По силам ли цель сейчас»: общая проверка поверх графа. Требования (уровни, доступ) уже проверил маршрут;
// здесь — то, чего в требованиях нет: этап цели против этапа игрока, реальный путь добычи вещи по справочнику
// (где падает, с каким шансом, пройдено ли это место), цена входа и редкий исход (Superior — 4% призывов).
// Все числа — из справочника (sources: chance, where, req) и фактов гайдов (dragons-data), своих чисел здесь нет.
import { SLAYER_KEY_BY_BOSS } from '../catalog/bosses.js';
import { mobDropHours } from '../catalog/stage.js';
import { sourcesFor, shutBy, eventOf, onlyIn, eventName, placeOf, placeClosed, npcMenu } from '../catalog/modes.js';
import { bidOf } from '../catalog/auctions.js';
import { offerTerms, floorReqs, strandedEvent } from '../catalog/shops.js';
import { eventWindow } from '../calendar/events.js';
import { itemAccess } from '../calc/item-access.js';
import { COOKIE_BUFF } from '../catalog/buffs.js';
import { profileMode } from '../lib/profile-mode.js';
import { MILESTONES, SOURCES } from './graph.js';
import { getCatalog, craftOf } from './catalog-link.js';
import { nodeInfo } from './describe.js';
import { fmtCoins, plural, ownsItem } from '../advisor/lib/util.js';
import { setNeeds, kuudraDeal } from '../advisor/lib/rules/gear.js';
import { bossWins } from '../parse/boss-kills.js';
import { statusOf } from './route.js';
import { branchOf } from './planner.js';
import { stageIn } from './stage.js';
import { DRAGONS } from '../guides/dragons-data.js';
import { placeOfIsland } from '../wiki/ways.js';
import { romanToInt } from '../items-ru/lib/glossary.js';
import { tx, both } from '../../i18n/msg.js';

const ORDER = ['novice', 'early', 'mid', 'late', 'endgame'];
const STAGE_RU = { novice: 'Начало игры', early: 'Ранняя игра', mid: 'Середина игры', late: 'Поздняя игра', endgame: 'Endgame' };
/** Больше стольких забегов/боёв в среднем на одну вещь — это долгий фарм, а не «шаг сейчас» */
export const RUNS_MAX = 40;
/** Больше стольких призывов в среднем ради нужного исхода — не «шаг сейчас» */
export const ATTEMPTS_MAX = 5;
/** Дольше стольких часов на весь путь добычи (оценка справочника, labels.path) — долгая цель: Terminator ~260 ч, Hyperion ~150 ч */
export const LONG_FARM_HOURS = 40;
/** С этого числа часов добычи шаг — уже «дни», а не «часы» */
export const DAYS_FROM = 8;
/** Глубина разбора цепочки ингредиентов */
const DEPTH_MAX = 6;
/** Часть рецепта, которая у игрока уже есть: Necron's Blade для Hyperion, Rod of Legends для Rod of the Sea */
const ownPart = (ctx, i) => (i.count || 1) === 1 && ownsItem(ctx.owned, i.id);
/** Сколько часов по справочнику добывать вещь (labels.path). Не в счёт — часть рецепта, которая у игрока уже есть (со своим Necron's Blade до Hyperion
 * остаются только Giant Fragment), и материалы с рынка, пока на них хватает денег (o.market, как в sourceOk). need — сколько штук нужно выше по
 * рецепту: один Enchanted Sugar Cane по карману всем, а 256 на Speed Relic — нет; purse — кошелёк, общий на все материалы вещи (у сета — на все части) */
export function farmHours(ctx, item, o = {}, depth = 0, need = 1, purse = { coins: o.liquid || 0 }) {
  // без рынка — часы своим трудом (labels.path.own), а не по цене Bazaar
  const cat = getCatalog(), hoursOf = id => { const p = cat?.items?.[id]?.labels?.path; return (ctx.market ? p?.hours : p?.own ?? p?.hours) || 0; };
  const path = cat?.items?.[item]?.labels?.path, src = cat?.sources?.[path?.via];
  if (!hoursOf(item) || !src?.inputs || depth >= DEPTH_MAX) return hoursOf(item);
  const times = need / (src.count || 1), own = i => ownPart(ctx, i);
  const costOf = i => (o.market && !own(i) ? o.price(i.id) || 0 : 0) * (i.count || 1) * times;
  const cost = src.inputs.reduce((sum, i) => sum + costOf(i), 0), buy = cost > 0 && cost <= purse.coins;
  if (buy) purse.coins -= cost;
  let left = hoursOf(item);
  for (const i of src.inputs) {
    const n = i.count || 1, h = hoursOf(i.id);
    if (!h) continue;
    const rest = own(i) || (buy && costOf(i) > 0) ? 0 : farmHours(ctx, i.id, o, depth + 1, n * times, purse);
    left -= (h - rest) * n / (src.count || 1);
  }
  return Math.max(0, left);
}
const SLAYER_BOSS = SLAYER_KEY_BY_BOSS;
const SLAYER_NAME = { zombie: 'zombie', revenant: 'zombie', spider: 'spider', tarantula: 'spider', wolf: 'wolf', sven: 'wolf', enderman: 'enderman', voidgloom: 'enderman', blaze: 'blaze', inferno: 'blaze', vampire: 'vampire' };
/** Вход в ветку: узел справочника, без которого её вещи недоступны */
export const BRANCH_ENTRY = { dungeons: 'floor:F0', kuudra: 'island:crimson_isle', rift: 'feature:rift', dragons: 'island:combat_3' };
const ru = id => { const t = nodeInfo(id).title; return both(t?.ru || id, t?.en); }; // русское название с английской парой для /en/
const pct = c => `${(c * 100).toLocaleString('ru-RU', { maximumFractionDigits: 2 })}%`;
const clean = n => String(n || '').replace(/§./g, '');
const fail = (kind, text, extra = {}) => ({ ok: false, kind, reason: text, ...extra });
const OK = { ok: true };
// место доступно игроку: пройдено или хотя бы открыто по требованиям; узел, которого профиль не видит, не блокирует
const reached = (ctx, node) => { const st = statusOf(ctx, node); return st.done || st.kind === 'untracked' ? true : false; };

// рёбра справочника по мобу: шанс варианта при призыве (Superior — 4%) и этажи, где моб встречается
const EDGE_IDX = new WeakMap();
const REQ_IDX = new WeakMap();
// требования вещи из фактов справочника (progress-facts: рёбра requires с источником)
function factReqs(item) {
  const cat = getCatalog(); if (!cat?.edges) return [];
  let idx = REQ_IDX.get(cat);
  if (!idx) { idx = new Map(); for (const e of cat.edges) if (e.type === 'requires' && e.progress && /^item:/.test(e.to)) (idx.get(e.to) || idx.set(e.to, []).get(e.to)).push(e.from); REQ_IDX.set(cat, idx); }
  return idx.get(`item:${item}`) || [];
}
function mobEdges(by) {
  const cat = getCatalog(); if (!cat?.edges) return { summon: null, floors: [] };
  let idx = EDGE_IDX.get(cat);
  if (!idx) { idx = new Map(); for (const e of cat.edges) if (e.type === 'summons' || e.type === 'spawns') { const k = idx.get(e.to) || idx.set(e.to, { summon: null, floors: [] }).get(e.to); if (e.type === 'summons') k.summon = e; else k.floors.push(e.from); } EDGE_IDX.set(cat, idx); }
  return idx.get(`mob:${by}`) || { summon: null, floors: [] };
}

/** Сеты цели-брони: у ступени из нескольких равных (Mineral / Glacite Armor, Strong / Unstable / Young Dragon) годится любой; у брони по классу
 * (classes) при выбранном классе сет свой */
export const setsOf = (ctx, ms) => (ms.byClass ? [kuudraOf(ctx, ms).ids] : [ms.items, ...(ms.classes && ctx.m?.dungeons?.selectedClass ? [] : ms.altItems || [])]);
/** Броня Kuudra: сет под класс игрока и его цена — тот же ответ, что у советов (поднять свой, купить готовый или собрать) */
export const kuudraOf = (ctx, ms) => (ms?.byClass ? kuudraDeal(ctx, ms.check.ladderTier[1]) : null);
/** Какой сет цели-брони брать и почём: сумма частей, которых у игрока нет, — самый дешёвый из тех, что игрок уже может надеть, как в «Что
 * делать». { ids, cost, alt: не первый сет ступени } или null — у частей нет цены или цель не сет */
export function setPick(ctx, ms, price) {
  if (!ms?.set || !ms.items?.length) return null;
  if (ms.byClass) { const k = kuudraOf(ctx, ms); return { ids: k.ids, alt: false, cost: k.cost || null }; }
  const sets = setsOf(ctx, ms).map((ids, i) => {
    const ps = setNeeds(ctx, ids).map(x => price(x));
    return { ids, alt: i > 0, cost: ps.every(x => x > 0) ? Math.round(ps.reduce((a, b) => a + b, 0)) : null };
  }).filter(x => x.cost != null);
  if (sets.length < 2) return sets[0] || null;
  const wear = new Map(sets.map(x => [x, x.ids.every(id => requiresOk(ctx, id).ok)]));
  return sets.sort((a, b) => Number(wear.get(b)) - Number(wear.get(a)) || a.cost - b.cost)[0];
}
/** Цена цели-сета брони (setPick) или null */
export const setCost = (ctx, ms, price) => setPick(ctx, ms, price)?.cost ?? null;

/** Требования самой вещи из справочника (носить Fiery — Combat 37 и пройденный Kuudra Fiery): действуют и для купленной.
 * assume — узел, который считаем выполненным («что откроет этот шаг») */
export function requiresOk(ctx, item, assume = null) {
  for (const r of [...(getCatalog()?.items?.[item]?.requires || []), ...factReqs(item).map(node => ({ node }))]) {
    const alts = (r.any || [r]).filter(a => a?.node);
    if (!alts.length || (assume && alts.some(a => a.node === assume))) continue;
    const sts = alts.map(a => statusOf(ctx, a.node));
    if (sts.some(st => st.done || st.kind === 'untracked')) continue;
    return fail('req', tx`нужно: ${alts[0].text || ru(alts[0].node)}`, { need: alts[0].node });
  }
  return OK;
}

function reqOk(ctx, req, assume = null) {
  let m;
  if (!req) return OK;
  if ((m = /HotM (\d+)/.exec(req)) && assume !== `hotm:${m[1]}` && !statusOf(ctx, `hotm:${m[1]}`).done) return fail('req', tx`нужен HotM ${m[1]}`, { need: `hotm:${m[1]}` });
  if ((m = /(\w+) Slayer (\d+)/.exec(req))) { const k = SLAYER_NAME[m[1].toLowerCase()]; if (k && assume !== `slayer:${k}:${m[2]}` && !statusOf(ctx, `slayer:${k}:${m[2]}`).done) return fail('req', tx`нужен ${m[1]} Slayer ${m[2]}`, { need: `slayer:${k}:${m[2]}` }); }
  return OK;
}

/** Остров, без которого способ не сработает: на нём стоит продавец, живёт моб или лежит сама вещь */
function islandOf(s) {
  const nodes = getCatalog()?.nodes || {}, place = String(s.where || '').replace(/^island:/, '');
  const isl = nodes[`npc:${s.by}`]?.island || nodes[`mob:${s.by}`]?.island || (nodes[`island:${place}`] ? place : null);
  return isl && nodes[`island:${isl}`] ? isl : null;
}
/** Событие, от которого зависит продавец или способ, сейчас идёт (Jerry's Workshop — весь Late Winter и весь реальный декабрь); по датам не посчитать — нет */
const eventOn = (ctx, { event, around }) => !!eventWindow(event, ctx.now, around)?.open;
/** На Stranded продавца зовут через Island NPCs, и не всегда (catalog/shops.js strandedEvent): событие, которого ещё ждать, или null */
const menuEvent = (ctx, npc) => {
  const e = npc && npcMenu(npc, (ctx.m || ctx.member || ctx)?.gameMode, getCatalog()) != null && strandedEvent(npc);
  return e && !eventOn(ctx, { event: e }) ? e : null;
};
const sellerName = (cat, by) => { const n = cat.nodes[`npc:${by}`] || cat.nodes[`mob:${by}`]; return clean(n?.name || n?.title).replace(/ \(NPC\)$/, ''); };
/** Остров игроку ещё закрыт (Odger стоит на Crimson Isle, а туда пускают с Combat 22) — что сначала; OK — открыт. Режиму, который на остров не
 * пускает совсем (Stranded), открытые способы уже отобрал sourcesFor: продавца зовут к себе, а моб живёт и на своём острове */
function islandOk(ctx, s, o) {
  const cat = getCatalog(), isl = islandOf(s);
  if (!isl || o.assume === `island:${isl}` || placeClosed(`island:${isl}`, (ctx.m || ctx.member || ctx)?.gameMode, cat)) return OK;
  const need = statusOf(ctx, `island:${isl}`).blockers.find(b => b !== o.assume);
  if (!need) return OK;
  const who = sellerName(cat, s.by);
  return fail('source', who ? tx`${who} — на острове ${placeOfIsland(cat, isl)}, он откроется с ${ru(need)}` : tx`это на острове ${placeOfIsland(cat, isl)}, он откроется с ${ru(need)}`, { need });
}

/** Почему к продавцу сейчас не попасть: режим не пускает, остров ещё закрыт или стоит он там только во время события (Frozen Alex — пока открыт Jerry's
 * Workshop); null — можно */
export function sellerShut(ctx, npc) {
  const cat = getCatalog(), m = ctx.m || ctx.member || ctx, terms = offerTerms(null, npc, cat?.nodes?.[`npc:${npc}`]);
  if (placeClosed(`npc:${npc}`, m?.gameMode, cat)) return fail('mode', tx`в режиме ${profileMode(m?.gameMode).label} сюда не попасть`);
  if (terms.event && !eventOn(ctx, terms)) return fail('event', tx`${sellerName(cat, npc)} — ${terms.condition || onlyIn(terms.event)}`);
  if (menuEvent(ctx, npc)) return fail('event', tx`${sellerName(cat, npc)} — ${onlyIn(menuEvent(ctx, npc))}`);
  const isl = islandOk(ctx, { by: npc }, {});
  return isl.ok ? null : isl;
}
/** Продаст ли NPC вещь этому игроку сейчас: режим к нему пускает (на Stranded его зовут через Island NPCs, иногда с условием — Fishing 20 у Odger), остров
 * открыт, событие, без которого он не торгует, идёт, а его условия (catalog/shops.js offerTerms) выполнены. Чего в профиле не видно — не обещаем */
export function sellerOpen(ctx, npc, id) {
  const cat = getCatalog(), m = ctx.m || ctx.member || ctx, terms = offerTerms(id, npc, cat?.nodes?.[`npc:${npc}`]);
  if ((terms.event && !eventOn(ctx, terms)) || menuEvent(ctx, npc) || placeClosed(`npc:${npc}`, m?.gameMode, cat) || !islandOk(ctx, { by: npc }, {}).ok) return false;
  const menu = /^([A-Z][a-z]+) (\d+)$/.exec(npcMenu(npc, m?.gameMode, cat) || '');
  if (menu && !((m?.skills?.[menu[1].toLowerCase()]?.level || 0) >= +menu[2])) return false;
  return terms.reqNode ? itemAccess({ requirements: floorReqs(terms.reqNode) }, m).ok : !terms.req;
}

const bidFloor = bid => Math.max(bid.minBid, bid.purse);
/** Вещь, которую в этом режиме дают только ставки раз в час (Nether Artifact на Dark Auction): { coins — её цена у игроков, но не ниже
 * минимальной ставки, hours — через сколько аукционов выходит её лот }. Есть способ без ставок — null */
export function bidFor(ctx, item, o) {
  const bids = sourcesFor(item, getCatalog(), (ctx.m || ctx.member || ctx)?.gameMode).sources.map(bidOf);
  if (!bids.length || !bids.every(b => b?.money === 'coins' && b.every === 'hour')) return null;
  return { coins: Math.max(o.price(item) || 0, ...bids.map(bidFloor)), hours: 1 / Math.max(...bids.map(b => b.chance || 1)) };
}
/** Сколько дней вещь ещё копится или ждётся сама, без игры: 250 млн Chocolate за вычетом накопленного, третий новый мэр для VIP Voter's Badge
 * (справочник, labels.path.wait); null — ждать её не нужно */
export function waitDays(ctx, item) {
  const w = getCatalog()?.items?.[item]?.labels?.path?.wait;
  if (!w) return null;
  const have = w.chocolate ? (ctx.m || ctx.member || ctx)?.extras?.chocolate?.chocolate || 0 : 0;
  return w.chocolate ? w.days * Math.max(0, 1 - have / w.chocolate) : w.days;
}

/** Вещь разыгрывают ставками (catalog/auctions.js): своими силами её не добыть, только выиграть за деньги. Аукцион раз в год SkyBlock — это событие,
 * а у Dark Auction, который идёт каждый час, смотрим на деньги: ставка не ниже минимальной, а выигрывают вещь примерно за её цену у игроков */
function bidOk(s, bid, o) {
  if (bid.every === 'year') return fail('event', bid.money === 'motes' ? tx`разыгрывают за Motes на ${bid.title} в Rift, раз в год SkyBlock` : tx`разыгрывают ставками на ${bid.title}, раз в год SkyBlock`);
  const worth = o.price(s.output) || 0, floor = bidFloor(bid), coins = fmtCoins(Math.max(worth, floor));
  if (Math.max(worth, floor) <= o.liquid) return OK;
  return fail('cost', worth > floor ? tx`разыгрывают ставками на ${bid.title}, стоит ~${coins} монет: сейчас столько нет` : tx`разыгрывают ставками на ${bid.title}, ставка от ${coins} монет: сейчас столько нет`, { priced: true });
}
/** Bits начисляет только Booster Cookie, а его в любом режиме берут на Bazaar за монеты (вики Bits, Booster Cookie): сколько печенья не хватает на n Bits.
 * Действующее печенье своё ещё начислит; прибавку ранга Fame профиль не показывает, поэтому печенья может хватить и меньшего числа */
function cookiesFor(ctx, n, o) {
  const m = ctx.m || ctx.member || ctx, left = n - (Number(m?.bits) || 0) - (m?.cookie ? COOKIE_BUFF.bits : 0);
  const count = Math.max(0, Math.ceil(left / COOKIE_BUFF.bits));
  return { count, coins: count * (o.price('BOOSTER_COOKIE') || 0) };
}

/** Порог, который называют слова способа, а профиль показывает: «Earned upon reaching SkyBlock Level 25», «Bestiary Milestone L» */
function wordGate(ctx, text) {
  const m = ctx.m || ctx.member || ctx, x = /(SkyBlock Level|Bestiary Milestone) (\d+|[IVXL]+)/.exec(text || '');
  if (!x) return OK;
  const need = +x[2] || romanToInt(x[2]), have = x[1] === 'SkyBlock Level' ? m?.sbLevel : m?.bestiaryMilestone;
  return have == null || have >= need ? OK : fail('req', tx`нужен ${x[1]} ${need}`);
}

/** Способ привязан к событию справочника (where event:*), и оно сейчас идёт: White Gift Talisman у Einary — весь реальный декабрь */
const sourceOn = (ctx, s) => /^event:/.test(s.where || '') && eventOn(ctx, { event: s.where.slice(6), around: s.by ? offerTerms(s.output, s.by).around : 0 }) && !menuEvent(ctx, s.by);
/** need — сколько штук нужно: Spirit Sceptre крафтят из 3 Spirit Wing, а сундук за забег даёт одно */
function sourceOk(ctx, s, o, depth, seen, need = 1) {
  // событие по желанию не сделать: способ, который работает только во время события, — шаг, только пока оно идёт
  const ev = eventOf(s); if (ev && !sourceOn(ctx, s)) return fail('event', tx`только во время события ${menuEvent(ctx, s.by) ? eventName(menuEvent(ctx, s.by)) : ev}`);
  const bid = bidOf(s); if (bid) return bidOk(s, bid, o);
  const r = reqOk(ctx, s.req, o.assume); if (!r.ok) return r;
  const isl = islandOk(ctx, s, o); if (!isl.ok) return isl;
  // замок способа — узел справочника (Kat поднимает редкость только с нужным Taming)
  // NPC внутри этажа (Zodd — Floor V и выше): этаж не обязательно пройден, лишь бы был открыт
  if (/^floor:/.test(s.reqNode || '')) { const st = statusOf(ctx, s.reqNode); if (!st.done && !st.ready) return fail('source', tx`NPC стоит в ${s.req || ru(s.reqNode)}, а этот этаж ещё закрыт`, { need: s.reqNode }); }
  if (s.reqNode && s.reqNode !== o.assume && /^(skill|hotm|slayer|catacombs):/.test(s.reqNode) && !statusOf(ctx, s.reqNode).done) return fail('req', tx`нужен ${ru(s.reqNode)}`, { need: s.reqNode });
  // «Found rarely in Jerry Box …»: путь идёт через названные вещи
  if (s.kind === 'obtainment' && !(s.inputs || []).length) {
    // «Earned … at Jacobus enough»: слова молчат о деньгах, а раздел «Аксессуары» цену у NPC знает
    const npc = o.npc?.(s.output) || 0;
    if (npc > o.liquid) return fail('cost', tx`у NPC это стоит ~${fmtCoins(npc)} монет, сейчас столько нет`, { priced: true });
    const gate = wordGate(ctx, s.text); if (!gate.ok) return gate;
    const refs = (s.refs || []).filter(x => x.kind === 'item' && x.id);
    if (!refs.length || depth >= DEPTH_MAX) return OK;
    let w = null;
    for (const x of refs) { const r2 = itemPath(ctx, x.id, o, depth + 1, new Set(seen), need); if (r2.ok) return OK; w = w || r2; }
    return w;
  }
  const drops = Math.ceil(need / (s.count || 1)); // сколько раз вещь должна выпасть: за раз падает и по нескольку
  if (s.kind === 'dungeon_chest' || s.kind === 'kuudra_chest') {
    if (s.where && !reached(ctx, s.where)) return fail('source', tx`падает в «${ru(s.where)}», а это место ещё не пройдено`, { need: s.where });
    const ch = Math.max(0, s.chance || 0, ...(s.chests || []).map(c => c.chance || 0));
    // сундук платный: самый дешёвый из тех, где вещь лежит, должен быть по карману
    const fee = Math.min(...[s.coins, ...(s.chests || []).map(c => c.coins)].filter(x => x > 0));
    if (Number.isFinite(fee) && fee > o.liquid) return fail('cost', tx`сундук с этой вещью стоит ${fmtCoins(fee)} монет («${ru(s.where)}»), сейчас столько нет`);
    if (ch > 0 && drops / ch > RUNS_MAX) {
      const runs = Math.round(drops / ch);
      return fail('odds', tx`шанс ${pct(ch)} за забег («${ru(s.where)}»): в среднем около ${runs} ${plural(runs, 'забега', 'забегов', 'забегов')}${need > 1 ? tx` на ${need} шт.` : ''}`, { runs });
    }
    return OK;
  }
  // награда за заход (Crystal Nucleus: Divan's Alloy — 0,09%): редкую считаем заходами, как сундуки данжа
  if (s.kind === 'found' && s.chance > 0 && drops / s.chance > RUNS_MAX) {
    return fail('odds', s.sure ? tx`шанс ${pct(s.chance)} за заход в ${s.zone}, наверняка — через ${s.sure.toLocaleString('ru-RU')} ${plural(s.sure, 'заход', 'захода', 'заходов')}` : tx`шанс ${pct(s.chance)} за заход в ${s.zone}: в среднем около ${Math.round(drops / s.chance)} заходов`, { runs: Math.round(drops / s.chance) });
  }
  // Boss Collection: вещь отдают наверняка после стольких побед над боссом — считаем, сколько осталось
  if (s.kind === 'boss_collection') {
    if (!reached(ctx, s.where)) return fail('source', tx`награда Boss Collection за «${ru(s.where)}», а это место ещё не пройдено`, { need: s.where });
    const left = s.kills - bossWins((ctx.m || ctx.member || ctx)?.dungeons, +s.where.slice(-1));
    return left > RUNS_MAX ? fail('odds', tx`Boss Collection отдаст её за ${s.kills} ${plural(s.kills, 'победу', 'победы', 'побед')} над ${s.boss}, осталось ${left}`, { runs: left }) : OK;
  }
  if (s.kind === 'drop') {
    // моб только при мэре или во время события (Hidden Jerry — мэр Jerry; справочник, mob-facts.json event)
    const mob0 = getCatalog()?.nodes?.[`mob:${s.by}`]; if (mob0?.event) return fail('event', tx`${clean(mob0.name || s.by)} появляется только ${mob0.event}`);
    // редкий вариант моба, частоты которого нет (Superior Lost Adventurer — справочник, mob-facts.json rareVariant; вики Lost_Adventurer,
    // Variants: «(Rare)»): его дроп — не путь «сейчас», как и вариант дракона в 4% призывов
    if (mob0?.rareVariant) return fail('odds', tx`падает с «${clean(mob0.name || s.by)}», а это редкий вариант моба`);
    const b = /^(\w+?)_(\d)_BOSS$/.exec(s.by || ''); const key = b && SLAYER_BOSS[b[1]];
    if (key && !statusOf(ctx, `slayer_boss:${key}:${b[2]}`).done) return fail('source', tx`падает с босса «${ru(`slayer_boss:${key}:${b[2]}`)}», он ещё не побеждён`, { need: `slayer_boss:${key}:${b[2]}` });
    const me = mobEdges(s.by);
    // моб с этажа Dungeons: этаж должен быть пройден
    if (me.floors.length && !me.floors.some(f => reached(ctx, f))) return fail('source', tx`падает в «${ru(me.floors[0])}», а это место ещё не пройдено`, { need: me.floors[0] });
    // босс по призыву выпадает не каждый раз (Superior Dragon — 4% призывов): шанс призыва × шанс дропа
    const sc = me.summon?.chance;
    if (sc > 0 && 1 / (sc * (s.chance || 1)) > ATTEMPTS_MAX) { const n = Math.round(1 / (sc * (s.chance || 1))); return fail('odds', tx`падает с «${clean(getCatalog()?.nodes?.[`mob:${s.by}`]?.name || ru(`mob:${s.by}`))}», а он появляется в ${pct(sc)} призывов: в среднем раз в ${n} призывов${me.summon.count > 1 ? tx` по ${me.summon.count} ${clean(getCatalog()?.items?.[me.summon.from.slice(5)]?.name || '')}`.trimEnd() : ''}`, { runs: n }); }
    // «.025% per Summoning Eye» (дроп с дракона): шанс при полном призыве из 8 глаз
    const perEye = !s.chance && /([\d.]+)% per Summoning Eye/.exec(s.chanceText || '');
    if (perEye && 100 / (+perEye[1] * 8) > RUNS_MAX) return fail('odds', tx`шанс ${String(+perEye[1]).replace('.', ',')}% за каждый свой Summoning Eye: даже с 8 глазами в среднем около ${Math.round(100 / (+perEye[1] * 8))} драконов`, { runs: Math.round(100 / (+perEye[1] * 8)) });
    // кто уже фармит этого босса сотнями, тому редкий дроп с него — рабочая цель (до 500 убийств в среднем)
    const farmed = key ? Object.values((ctx.m || ctx.member || ctx)?.slayers?.[key]?.kills || {}).reduce((a, b) => a + (Number(b) || 0), 0) >= 200 : false;
    // обычный моб умирает сотнями в час (Enderman, Ghost): у него редкость меряем часами, а не числом убийств
    const hours = mobDropHours(mob0, s.chance, drops);
    if (s.chance > 0 && (hours != null && 1 / s.chance > RUNS_MAX * 5 ? hours > LONG_FARM_HOURS : 1 / s.chance > (farmed ? 500 : RUNS_MAX * 5))) {
      const kills = Math.round(drops / s.chance);
      return fail('odds', tx`шанс дропа ${String(s.chanceText || pct(s.chance)).replace('.', ',')}: в среднем около ${kills} ${plural(kills, 'убийства', 'убийств', 'убийств')}${need > 1 ? tx` на ${need} шт.` : ''}`, { runs: kills });
    }
    return OK;
  }
  // всё, что собирается из других вещей (крафт, Forge, Kat, престиж брони Kuudra, магазин NPC, обмен): монеты способа и каждый ингредиент
  if (s.coins > o.liquid) return fail('cost', tx`этот способ стоит ${fmtCoins(s.coins)} монет, сейчас столько нет`);
  if (depth >= DEPTH_MAX) return OK;
  const each = i => Math.ceil(need * (i.count || 1) / (s.count || 1));
  const sub = i => { const r2 = itemPath(ctx, i.id, o, depth + 1, new Set(seen), each(i)); return r2.ok ? r2 : /^нужен /.test(r2.reason) ? r2 : fail(r2.kind, tx`нужен ${clean(getCatalog()?.items?.[i.id]?.name || i.id).replace(/^\[Lvl [^\]]*\]\s*/, '')}: ${r2.reason}`, { need: r2.need, runs: r2.runs, via: i.id, why: r2.reason }); };
  let cost = s.coins > 0 ? s.coins : 0; const priced = [];
  const bits = (s.inputs || []).reduce((sum, i) => sum + (i.id === 'SKYBLOCK_BIT' ? each(i) : 0), 0);
  if (bits) {
    const c = cookiesFor(ctx, bits, o); cost += c.coins;
    if (c.coins > o.liquid) return fail('cost', tx`нужно ${bits.toLocaleString('ru-RU')} Bits, это до ${c.count} Booster Cookie (~${fmtCoins(c.coins)} монет), сейчас столько нет`);
  }
  for (const i of s.inputs || []) {
    if (ownPart(ctx, i)) continue;
    const p = o.market ? o.price(i.id) : 0;
    if (p > 0) { cost += p * (i.count || 1); priced.push(i); continue; } // материал есть на рынке
    const r2 = sub(i); if (!r2.ok) return r2;
  }
  // материалы с рынка не по карману: способ годится, только если каждый из них можно добыть самому
  if (cost > o.liquid) for (const i of priced) { const r2 = itemPath(ctx, i.id, { ...o, market: false }, depth + 1, new Set(seen), each(i)); if (!r2.ok) return fail('cost', tx`материалы стоят ~${fmtCoins(cost)} монет, сейчас столько нет`, { cost }); }
  return OK;
}

/** Есть ли у вещи путь добычи, доступный игроку прямо сейчас (любой из источников справочника); need — сколько её штук нужно */
export function itemPath(ctx, item, o, depth = 0, seen = new Set(), need = 1) {
  const it = getCatalog()?.items?.[item];
  if (!it || seen.has(item)) return OK;
  seen.add(item);
  // способы под режим профиля: дроп мобов Stranded обычному игроку не считается (catalog/modes.js)
  const gm = (ctx.m || ctx.member || ctx)?.gameMode;
  // справочник знает, что обычным путём вещь не получить (Bingo Talisman — только на профиле Bingo)
  const path = it.labels?.path;
  if (path?.how === 'none' && path.none !== gm) return fail('source', path.why?.[0] || 'обычным путём эту вещь не получить');
  // режим не пускает к материалу на дне рецепта (Stranded: Refined Mithril — только The Forge, поэтому и Vorpal Katana) — раньше уровней и
  // боссов, которых игроку пока не хватает: они бы это только спрятали
  const root = shutBy(item, getCatalog(), gm);
  if (root && root !== item) return fail('mode', tx`нужен ${clean(getCatalog().items[root]?.name || root)}: в режиме ${profileMode(gm).label} этого не добыть: все способы — там, куда режим не пускает`);
  if (depth > 0) { const rq = requiresOk(ctx, item, o.assume); if (!rq.ok) return rq; }
  const got = sourcesFor(item, getCatalog(), gm), srcs = got.sources;
  // все способы вещи — там, куда режим не пускает (Stranded: Forge, Dungeons, другие острова). Шагом плана такое не ставим, но
  // «не добыть» — только наверняка: добыча на чужом острове (Dirt, листва) бывает и на своём, справочник этого не знает (catalog/modes.js unsure)
  const shut = () => fail('mode', got.unsure ? tx`в режиме ${profileMode(gm).label} способ не проверен: известные места — там, куда режим не пускает`
    : tx`в режиме ${profileMode(gm).label} этого не добыть: все способы — там, куда режим не пускает`);
  if (!srcs.length && got.closed > 0) return shut();
  if (!srcs.length) return OK;
  if (got.closed > 0 && srcs.every(x => x.kind === 'obtainment')) return shut();
  // описание вещи называет событие (Hypixel: «Purchased … during Spooky Festivals»): вся вещь — с события, как бы её потом ни собирали
  const evt = srcs.filter(x => x.kind === 'obtainment').map(eventOf).find(Boolean);
  if (evt && !srcs.some(x => sourceOn(ctx, x))) return fail('event', tx`только во время события ${evt}`);
  // текст «как получить» (obtainment) рядом с настоящими способами только пересказывает их («Upgraded using more Fiery Kuudra Core»,
  // «Dropped rarely from Kuudra»): по нему одному путь не считается открытым. Разбор вещей (salvage) — не способ: Fossil Essence берут в
  // Fossil Excavator и Glacite Mineshafts, а не разбирают ради неё Shattered Pendant
  const ways = srcs.filter(x => x.kind !== 'obtainment' && x.kind !== 'salvage'), real = ways.length ? ways : srcs;
  let worst = null;
  for (const s of real) { const r = sourceOk(ctx, s, o, depth, seen, need); if (r.ok) return OK; if (!worst || (r.kind === 'odds' && (worst.kind !== 'odds' || (r.runs || 1e9) < (worst.runs || 1e9)))) worst = r; } // из причин показываем ближайшую: место открыто, но шанс мал
  return worst;
}

/** Каким способом вещь добывается сейчас: первый источник справочника, который годится игроку (как в itemPath), или null.
 * Для подписи «Holy Dragon Fragment ×240 (падает с Holy Lost Adventurer)» — источник, а не долгий путь (Old Dragon в 16% призывов) */
export function itemWay(ctx, item, o) {
  const gm = (ctx.m || ctx.member || ctx)?.gameMode;
  const srcs = sourcesFor(item, getCatalog(), gm)?.sources || [];
  const real = srcs.some(x => x.kind !== 'obtainment') ? srcs.filter(x => x.kind !== 'obtainment') : srcs;
  return real.find(s => { try { return sourceOk(ctx, s, o, 0, new Set([item])).ok; } catch { return false; } }) || null;
}

export const stageIdx = id => {
  const ms = MILESTONES[id];
  let i = ORDER.indexOf(ms?.stage || nodeInfo(id).stage);
  const items = ms?.items?.length ? ms.items : ms?.item ? [ms.item] : /^item:/.test(id) ? [id.slice(5)] : [];
  const cat = items.map(x => ORDER.indexOf(getCatalog()?.items?.[x]?.labels?.stage?.from)).filter(x => x >= 0);
  if (cat.length) i = Math.max(i, Math.min(...cat));
  return i;
};

/**
 * @param {object} ctx контекст игрока
 * @param {string} id цель графа
 * @param {{ market: boolean, style: string, price: (id: string) => number, npc?: (id: string) => number, liquid: number, stage?: object, me?: number, offered?: Set<string>, assume?: string }} o offered — аксессуары из советов (planner.js);
 *   stage — этап игрока (stage.js playerStage: у каждого занятия свой) или me — индекс этапа, один на все ветки; assume — узел, который
 *   считаем выполненным: «что откроет этот шаг» (Floor III — Hyper Cleaver)
 * @returns {{ ok: true, buy?: number, hours?: number } | { ok: false, kind: 'stage'|'source'|'odds'|'cost', reason: string, need?: string }} hours — сколько часов
 *   добывать вещь самому (farmHours; у сета — все недостающие части)
 */
export function feasibility(ctx, id, o) {
  const ms = MILESTONES[id] || {};
  // место цели закрыто режимом профиля (Stranded живёт только на Private Island и в Garden — справочник, modeAccess)
  const gm0 = (ctx.m || ctx.member || ctx)?.gameMode;
  // ветка — из графа или по виду узла (зоны Rift и Timecharm — ветка Rift, planner.js branchOf)
  const br = ms.branch || branchOf(id);
  const shut = [placeOf(id), br && placeOf(`branch:${br}`), ms.place].some(pl => placeClosed(pl, gm0, getCatalog()))
    // вещь берётся только в закрытых местах (Dark Auction, сундуки Crystal Hollows): все рёбра-источники графа оттуда
    || (/^item:/.test(id) && SOURCES.some(s => s.to === id) && SOURCES.filter(s => s.to === id).every(s => placeClosed(placeOf(s.from), gm0, getCatalog()))
      // …и справочник не знает открытого способа (Starter Lava Rod на Stranded даёт Odger через Island NPCs)
      && !(sourcesFor(id.slice(5), getCatalog(), gm0)?.sources || []).some(s => s.kind !== 'obtainment' && s.kind !== 'kat'));
  if (shut) return fail('mode', tx`в режиме ${profileMode(gm0).label} сюда не попасть`);
  const si = stageIdx(id);
  // линии уровней (скиллы, Slayer, Catacombs, HotM, Garden) идут рубеж за рубежом: ближайший рубеж всегда по силам, этап у них не ворота
  const rung = /^(skill|slayer|catacombs|hotm|hotf|garden|collection|money|rep):/.test(id);
  // аксессуар по карману: этап — про то, как его добывают, а его просто покупают — на рынке, а без рынка у NPC или на Dark Auction; без рынка так же
  // и с теми, что назвали советы
  const own = ms.item || id.slice(5), paid = x => x > 0 && x <= o.liquid;
  const bought = () => getCatalog()?.items?.[own]?.category === 'ACCESSORY' && (o.market ? o.style !== 'farm' && paid(o.price(own)) : paid(o.npc?.(own)) || paid(bidFor(ctx, own, o)?.coins));
  const me = o.stage ? stageIn(o.stage, br).index : o.me;
  if (!rung && si > me + 1 && !(!o.market && o.offered?.has(own)) && !bought()) return fail('stage', tx`цель этапа «${STAGE_RU[ORDER[si]]}», до неё ещё далеко`);
  // редкий исход боя: нужный дракон выпадает не каждый призыв
  const dr = /^mob:(\w+)_ENDER_DRAGON_BOSS$/.exec(id);
  const dragon = dr && DRAGONS.find(d => d.key === dr[1].toLowerCase());
  const entry = ms.buy ? Object.entries(ms.buy).reduce((a, [k, n]) => a + o.price(k) * n, 0) : 0;
  if (dragon && 1 / dragon.chance > ATTEMPTS_MAX) {
    const n = Math.round(1 / dragon.chance);
    return fail('odds', tx`${dragon.name} появляется в ${pct(dragon.chance)} призывов: в среднем ${n} драконов${ms.buy?.SUMMONING_EYE ? tx`, это до ${n * ms.buy.SUMMONING_EYE} Summoning Eye` : ''}${entry > 0 ? tx` (~${Math.round(entry * n / 1e6)} млн монет)` : ''}`, { runs: n });
  }
  // вход в ветку: вещи и возможности Dungeons, Kuudra, Rift и драконов не советуются, пока сама ветка закрыта
  const entry0 = BRANCH_ENTRY[ms.branch];
  if (entry0 && id !== entry0 && /^(item|feature|mob):/.test(id) && !reached(ctx, entry0)) return fail('source', tx`сначала «${ru(entry0)}»: без этого ветка закрыта`, { need: entry0 });
  if (entry > 0 && o.market && entry > o.liquid) return fail('cost', tx`вход стоит ~${fmtCoins(entry)} монет, сейчас столько нет`);
  if (!/^item:/.test(id)) return OK;
  const items = ms.byClass ? setsOf(ctx, ms)[0] : ms.items?.length ? ms.items : [ms.item || id.slice(5)];
  // требования вещи действуют и для купленной: без них её не надеть и не использовать
  const rq = items.map(x => requiresOk(ctx, x, o.assume)); if (rq.length && rq.every(x => !x.ok)) return rq[0];
  // покупка: любая из вещей цели по карману
  // сет брони — сумма недостающих частей, иначе — любая из вещей цели
  // (у части нет цены на рынке — как раньше, по любой из вещей)
  const sc = ms.set ? setCost(ctx, ms, o.price) : null;
  const prices = sc > 0 ? [sc] : ms.byClass ? [] : items.map(x => o.price(x)).filter(x => x > 0);
  const canBuy = o.market && o.style !== 'farm' && prices.length > 0 && Math.min(...prices) <= o.liquid;
  if (canBuy) return { ok: true, buy: Math.min(...prices) };
  // стиль «покупать»: вещь с рынка дороже свободных монет — не шаг «сейчас», даже если её можно добыть самому
  if (o.market && o.style === 'buy' && prices.length) {
    // целая вещь не по карману, но её рецепт из купленных частей по карману (Treasure Ring из 8 Treasure Talisman) — это шаг
    for (const it of items) { const parts = (craftOf(it)?.inputs || []).map(i => o.price(i.id) * (i.count || 1)); if (parts.length && parts.every(x => x > 0) && parts.reduce((x, y) => x + y, 0) <= o.liquid && itemPath(ctx, it, o).ok) return OK; }
  }
  if (o.market && o.style === 'buy' && prices.length) return fail('cost', tx`купить — ~${fmtCoins(Math.min(...prices))} монет, сейчас столько нет (при стиле «фармить» это шаг: вещь можно добыть самому)`);
  // путь добычи: у сета — все недостающие части (одна часть — ещё не сет), а у ступени из нескольких равных сетов годится любой (Glacite Armor
  // вместо Mineral); у остальных целей — любая из вещей. Боевую броню по частям не меряем (advisor oddsTier): какой дракон прилетит, такой сет и соберёшь
  const fight = /^(starter|dungeon)-armor$/.test(ms.ladder || '');
  const isSet = !!(ms.set && ms.items?.length);
  let worst = null, open = false, hours = Infinity, farm = null; // farm — сет, который добывается сейчас быстрее остальных: про него и «Как»
  for (const all of isSet ? setsOf(ctx, ms) : items.map(x => [x])) {
    const ids = isSet ? setNeeds(ctx, all) : all, paths = ids.map(x => itemPath(ctx, x, o)), bad = paths.find(r => !r.ok);
    if (bad && !(fight && paths.some(r => r.ok))) { worst ||= bad; continue; }
    const purse = { coins: o.liquid || 0 };
    const h = ids.reduce((sum, x) => sum + farmHours(ctx, x, o, 0, 1, purse), 0);
    open = true; if (h < hours) { hours = h; farm = all; }
  }
  if (!open && !worst) return OK;
  // путь открыт, но он на десятки часов: у цели следующего этапа это ещё не шаг «сейчас» (Kuudra Pet — 200 часов Kuudra). На своём этапе долгие
  // цели остаются — короче уже нет. Оружие классов и боевую броню ведут советы: про долгую цель они говорят сами
  if (open && hours > LONG_FARM_HOURS && !fight && !ms.classWeapon && si > me) {
    const h = Math.round(hours);
    worst = fail('odds', tx`долгая цель: добывать около ${h} ${plural(h, 'часа', 'часов', 'часов')}`, { hours: h });
  } else if (open) return { ok: true, hours, ...(isSet && farm ? { set: farm } : {}) };
  if (o.market && o.style !== 'farm' && prices.length && !worst.priced) {
    const ready = fmtCoins(Math.min(...prices)), dear = worst.cost >= Math.min(...prices) * 0.99; // материалы не дешевле готовой вещи — хватит одной цены
    return fail('cost', dear ? tx`купить — ~${ready} монет, сейчас столько нет` : tx`${worst.reason}; купить — ~${ready} монет, сейчас столько нет`, { need: worst.need });
  }
  return worst;
}
