// «Твои вещи» (Заработок): что из вещей игрока можно продать без вреда для плана и как изменились цены его вещей.
//   idle  — снаряжение в рюкзаках и Ender Chest, которое лежит без дела: заменено лучшим того же типа,
//           лишняя копия или вне лестниц рабочего снаряжения. Museum, Soulbound и вещи плана не берём.
//   moves — подорожало и подешевело у игрока за сутки и неделю: только живой рынок, сумма в монетах по его количеству.
//   sacks — самое дорогое из мешков (из готового расчёта «Что продать»).
// Чистая функция: цены и словари приходят в o, без express и без глобальных цен.
import { GEAR_LADDERS as LADDERS, tierGearIds, isClassWeapon } from '../catalog/gear.js';
import { allStoredItems, itemType } from '../parse/gear.js';
import { isGuiItem } from '../lib/gui-items.js';
import { canSellCopy } from '../lib/item-props.js';
import { ru } from '../../i18n/msg.js';

/** Дешевле этого (после налога) вещь в «Лежит без дела» не показываем */
export const IDLE_MIN = 5_000_000;
/** Позиция в «Подорожало и подешевело» — от этой суммы по цене продажи */
export const MOVE_MIN_HOLD = 1_000_000;
/** Живой рынок: аукцион — от 10 продаж в сутки, Bazaar — от 100 штук продаж в сутки */
export const MOVE_AH_SALES = 10;
export const MOVE_BZ_PER_DAY = 100;
/** Аукцион: самый дешёвый лот брони и оружия скачет от разных бросков и звёзд — сдвиг больше этого за сутки (неделю) считаем шумом */
export const AH_MAX_MOVE = { d1: 30, d7: 50 };
const MOVES_LIMIT = 12;
const SACKS_LIMIT = 5;

const GEAR = /\b(SWORD|LONGSWORD|BOW|WAND|DAGGER|STAFF|GAUNTLET|HELMET|CHESTPLATE|LEGGINGS|BOOTS|NECKLACE|CLOAK|BELT|GLOVES|BRACELET|PICKAXE|DRILL|AXE|HOE|SHOVEL|FISHING ROD|FISHING WEAPON|DEPLOYABLE|CHISEL)\b/;
// «Заменён лучшим» считаем только там, где одна вещь типа действительно вытесняет другую:
// буры и кирки, Gauntlet, луки. Мотыги, топоры, мечи и броня бывают под разные занятия — тут только спросим.
const REPLACEABLE = /^(DRILL|PICKAXE|GAUNTLET|BOW)$/;
const IDLE_PLACES = /^(Backpack \d+|Ender Chest)$/;
const ACTIVE_PLACES = new Set(['Инвентарь', 'Броня', 'Экипировка', 'Wardrobe', 'Wardrobe (Equipment)']);

// Рабочее снаряжение из лестниц прогрессии: без явной замены продавать его не советуем. Мечи и посохи Dungeons — только своего класса
// (Yeti Sword у лучника — повод спросить), а лук бывает нужен любому классу
const ladderGear = new Map(); // класс → { ids, prefixes }
function isLadderGear(id, cls = '') {
  if (!ladderGear.has(cls)) {
    const ids = new Set(), prefixes = [];
    for (const l of LADDERS.ladders) for (const t of l.tiers) {
      if (isClassWeapon(l) && l.style !== 'bow' && !(t.classes || l.classes).includes(cls)) continue;
      for (const x of tierGearIds(t)) ids.add(x);
      for (const set of [t.set, ...(t.altSets || [])].filter(Boolean)) prefixes.push(set + '_');
      for (const f of l.families || []) prefixes.push(`${t.prefix || ''}${f}_`);
    }
    ladderGear.set(cls, { ids, prefixes });
  }
  const g = ladderGear.get(cls);
  return g.ids.has(id) || g.prefixes.some(p => id.startsWith(p));
}

const cleanType = t => String(t || '').replace(/^(?:a )?(VERY SPECIAL|COMMON|UNCOMMON|RARE|EPIC|LEGENDARY|MYTHIC|DIVINE|SPECIAL)\s*/, '').replace(/^DUNGEON\s+/, '').trim();
const stripName = s => String(s || '').replace(/§./g, '').trim();

/** Изменение суммы при сдвиге цены на pct%: сколько стало минус сколько было */
export const moveDelta = (hold, pct) => (pct > -100 ? hold - hold / (1 + pct / 100) : 0);

/**
 * @param {Object} member state.member (inv, mode)
 * @param {Object} o {
 *   value(it) → оценка вещи с улучшениями, quote(id) → котировка market/quote.js (sellNet, sell, sold24, sellWeek, d1, d7),
 *   name(id), type?(it), roadmap: шаги плана [{ done, items }], cartIds, sellItems: items из analyzeSell, networth }
 */
export function myItems(member, o = {}) {
  const inv = member?.inv || {};
  const market = member?.mode?.market !== false;
  const empty = { market, apiDisabled: !!inv.apiDisabled, idle: [], moves: { d1: [], d7: [] }, moveTotal: { d1: 0, d7: 0 }, sacks: [], totals: { idle: 0, sacks: 0, sell: 0 }, networth: o.networth || null };
  if (inv.apiDisabled || !market) return empty;
  const typeOf = o.type || itemType;
  const value = o.value || (() => 0);
  const quote = id => o.quote?.(id) || null;

  // Что нужно для плана и «Плана покупок»
  const need = new Set(o.cartIds || []);
  for (const s of o.roadmap || []) if (!s.done) for (const id of s.items || []) need.add(id);

  const all = allStoredItems(inv).filter(it => !it.pet && !isGuiItem(it));
  const withType = all.map(it => ({ it, type: cleanType(typeOf(it)) }));
  // Что «в деле»: надето, в Wardrobe, в инвентаре и Accessory Bag
  const active = withType.filter(x => ACTIVE_PLACES.has(x.it.where) || x.it.where === 'Accessory Bag');
  const activeIds = new Map(active.map(x => [x.it.id, x.it.where]));

  // ---------- Лежит без дела ----------
  const idle = [];
  for (const { it, type } of withType) {
    if (!IDLE_PLACES.test(it.where) || (it.count || 1) > 1 || !GEAR.test(type)) continue;
    if (!canSellCopy(it) || need.has(it.id)) continue;
    const q = quote(it.id);
    const sell = q?.sellNet || 0;
    if (sell < IDLE_MIN) continue;
    const invested = Math.round(value(it) || 0);
    let reason = null, kind = 'ask';
    const dupAt = activeIds.get(it.id);
    if (dupAt) {
      kind = 'dup';
      reason = ru`Такая же вещь уже есть: ${dupAt}`;
    } else if (REPLACEABLE.test(type)) {
      // Лучшая вещь того же типа может лежать где угодно: игроки держат буры и луки в рюкзаках, пока не нужны
      const better = withType.filter(x => x.it !== it && x.type === type && value(x.it) > invested).sort((a, b) => value(b.it) - value(a.it))[0];
      if (better) { kind = 'rep'; reason = ru`Заменён: у тебя ${stripName(better.it.name) || o.name?.(better.it.id) || better.it.id}`; }
    }
    if (!reason) {
      if (isLadderGear(it.id, member.dungeons?.selectedClass || '')) continue; // рабочее снаряжение без замены не трогаем
      reason = ru`Не нужен для плана: проверь, пользуешься ли`;
    }
    idle.push({
      id: it.id, name: stripName(it.name) || o.name?.(it.id) || it.id, where: it.where, type,
      sell, invested, market: q.market, sold24: q.market === 'ah' ? q.sold24 || 0 : Math.round((q.sellWeek || 0) / 7), kind, reason,
    });
  }
  idle.sort((a, b) => b.sell - a.sell);

  // ---------- Подорожало и подешевело ----------
  const owned = new Map(); // id → { count, name }
  for (const it of all) {
    if (!canSellCopy(it)) continue;
    const a = owned.get(it.id) || { count: 0, name: stripName(it.name) || o.name?.(it.id) || it.id };
    a.count += it.count || 1;
    owned.set(it.id, a);
  }
  for (const [id, n] of Object.entries(inv.sacks || {})) {
    if (!(n > 0)) continue;
    const a = owned.get(id) || { count: 0, name: o.name?.(id) || id };
    a.count += n;
    owned.set(id, a);
  }
  const moves = { d1: [], d7: [] }, moveTotal = { d1: 0, d7: 0 };
  for (const [id, a] of owned) {
    const q = quote(id);
    if (!q || !(q.sell > 0)) continue;
    const live = q.market === 'ah' ? (q.sold24 || 0) >= MOVE_AH_SALES : (q.sellWeek || 0) / 7 >= MOVE_BZ_PER_DAY;
    if (!live) continue;
    const hold = q.sell * a.count;
    if (hold < MOVE_MIN_HOLD) continue;
    for (const k of ['d1', 'd7']) {
      const pct = q[k];
      if (pct == null || !Number.isFinite(pct) || Math.abs(pct) < 1) continue;
      if (q.market === 'ah' && Math.abs(pct) > AH_MAX_MOVE[k]) continue;
      const delta = Math.round(moveDelta(hold, pct));
      moves[k].push({ id, name: a.name, count: a.count, now: Math.round(q.sell), hold: Math.round(hold), pct: Math.round(pct * 10) / 10, delta, market: q.market });
      moveTotal[k] += delta;
    }
  }
  for (const k of ['d1', 'd7']) {
    moves[k] = moves[k].sort((x, y) => Math.abs(y.delta) - Math.abs(x.delta)).slice(0, MOVES_LIMIT).sort((x, y) => y.pct - x.pct);
  }

  // ---------- Мешки ----------
  const sacks = (o.sellItems || [])
    .filter(x => (x.where || []).some(w => w.key === 'sacks'))
    .slice()
    .sort((a, b) => b.now.total - a.now.total)
    .slice(0, SACKS_LIMIT)
    .map(x => ({ id: x.id, name: x.name, count: x.count, now: x.now.total, wait: x.wait.total, how: x.now.how }));

  const idleSum = idle.reduce((s, x) => s + x.sell, 0);
  const sacksSum = sacks.reduce((s, x) => s + x.now, 0);
  return {
    market, apiDisabled: false, idle, moves, moveTotal, sacks,
    totals: { idle: idleSum, sacks: sacksSum, sell: idleSum + sacksSum },
    networth: o.networth || null,
  };
}


