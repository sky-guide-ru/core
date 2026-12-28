// Страница предмета вики из справочника (catalog): что это, статы и способности, требования, как получить, улучшения.
// Чистая функция: справочник, живая цена (priceCard) и при желании игрок (для «у тебя»). Тексты — на сайте.
import { waysFor } from './ways.js';
import { kingsView } from '../calendar/kings.js';
import { dungeonReqKind } from '../catalog/gear.js';
import { ru } from '../../i18n/msg.js';
import { STAT_KEYS } from '../items-ru/lib/glossary.js';

// Статы в порядке игровой подсказки
const STAT_ORDER = ['gear_score', 'damage', 'strength', 'crit_chance', 'critical_chance', 'crit_damage', 'critical_damage', 'bonus_attack_speed', 'attack_speed',
  'ability_damage', 'ability_damage_percent', 'ferocity', 'swing_range', 'shot_cooldown', 'health', 'defense', 'true_defense', 'walk_speed', 'speed',
  'intelligence', 'mana_regen', 'magic_find', 'pet_luck', 'sea_creature_chance', 'fishing_speed', 'mining_speed', 'mining_fortune', 'breaking_power'];
const HIDE = new Set(['weapon_ability_damage']);
const titleCase = k => k.split('_').map(w => w[0].toUpperCase() + w.slice(1)).join(' ');
export const statName = k => (k === 'weapon_ability_damage' ? 'Base Ability Damage' : STAT_KEYS[k] || titleCase(k));

/** Статы карточки → [{ key, name, value }] в порядке подсказки */
export function statList(stats = {}, { keepAbilityDamage = false } = {}) {
  const keys = Object.keys(stats).filter(k => (keepAbilityDamage || !HIDE.has(k)) && typeof stats[k] === 'number' && stats[k] !== 0);
  const rank = k => { const i = STAT_ORDER.indexOf(k); return i < 0 ? 999 : i; };
  return keys.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b)).map(k => ({ key: k, name: statName(k), value: stats[k] }));
}

/** «Catacombs 15 — в Dungeons, после превращения у Malik»: кому нужен уровень Catacombs (catalog/gear.js, dungeonReqKind) */
const dungeonReqText = (text, kind) => (kind === 'convert' ? ru`${text} — в Dungeons, после превращения у Malik` : kind === 'old' ? ru`${text} — только у старых Dungeon item: превратить больше нельзя` : ru`${text} — только в Dungeons`);

/** Урон способности с учётом Intelligence: damage × (1 + Int/100 × scaling) */
export function abilityDamage(a, intelligence) {
  if (!a?.damage || !a.scaling || a.scalesWith !== 'intelligence' || !(intelligence > 0)) return null;
  return Math.round(a.damage * (1 + intelligence / 100 * a.scaling));
}

/**
 * Требование и игрок. player: { skills: { combat: 24 }, catacombs, slayers: { zombie: 4 }, floors: ['F5'], hotm }.
 * Узнать не можем — ok: null (сайт покажет требование без отметки).
 */
export function checkReq(r, player) {
  if (!player) return { ...r, ok: null };
  const p = String(r.node || '').split(':');
  let have = null;
  if (p[0] === 'skill') have = player.skills?.[p[1]] ?? null;
  else if (p[0] === 'catacombs') have = player.catacombs ?? null;
  else if (p[0] === 'slayer') have = player.slayers?.[p[1]] ?? null;
  else if (p[0] === 'hotm') have = player.hotm ?? null;
  if (p[0] === 'floor') { const done = player.floors || null; return { ...r, ok: done ? done.includes(p[1]) : null }; }
  const need = Number(p[p.length - 1]);
  if (have == null || !Number.isFinite(need)) return { ...r, ok: null };
  return { ...r, ok: have >= need, have };
}

/** Звёзды (essence) по порядку и сумма каждой essence */
function starsOf(stars = []) {
  const steps = stars.map(st => st.map(c => c.essence ? { essence: c.essence, amount: c.amount } : c.item ? { item: c.item, amount: c.amount } : { coins: c.coins }));
  const total = {};
  for (const st of steps) for (const c of st) if (c.essence) total[c.essence] = (total[c.essence] || 0) + c.amount;
  return steps.length ? { steps, total } : null;
}

/**
 * @param {string} id
 * @param {object} cat  справочник buildCatalog()
 * @param {{ price?: object, player?: object, gameMode?: string, lore?: string[], abilityText?: (a, i) => string|null, now?: number }} [opt]
 */
export function itemPage(id, cat, opt = {}) {
  // NEU пишет варианты через дефис (INK_SACK-3), справочник — через двоеточие (INK_SACK:3)
  if (!cat?.items?.[id] && /-\d+$/.test(String(id))) id = String(id).replace(/-(\d+)$/, ':$1');
  const c = cat?.items?.[id];
  if (!c) return null;
  const { player = null, price = null } = opt;
  const L = c.labels || {};
  const edges = cat.edges || [];
  const ironman = !!opt.gameMode && /ironman|island|bingo/i.test(opt.gameMode);
  const ref = x => { const k = cat.items?.[x]; return k ? { id: x, name: k.name, rarity: k.rarity } : { id: x, name: x }; };
  const abilities = (c.abilities || []).map((a, i) => ({
    kind: a.kind || 'ability', name: a.name, button: a.button || (a.trigger ? 'right' : 'passive'), trigger: a.trigger || null,
    desc: opt.abilityText?.(a, i) ?? a.desc ?? null,
    damage: a.damage ?? ((c.abilities.length === 1 && c.stats?.weapon_ability_damage) || null),
    manaCost: a.manaCost ?? null, manaPct: a.manaPct ?? null, cooldown: a.cooldown ?? null, soulflow: a.soulflow ?? null,
    scalesWith: a.scalesWith || (c.abilityScaling ? 'intelligence' : null), scaling: a.scaling ?? c.abilityScaling ?? null,
  })).map(a => ({ ...a, you: player?.intelligence != null ? abilityDamage(a, player.intelligence) : null, youInt: player?.intelligence ?? null }));
  const up = edges.filter(e => e.type === 'upgrades_to');
  // Во что идёт вещь и как: крафт, мутация, Forge, Anvil, престиж, слияние — вид берём из источника ребра
  const usedVia = new Map();
  for (const e of edges) {
    if (e.type !== 'ingredient_of' || e.from !== `item:${id}`) continue;
    const to = e.to.replace(/^item:/, '');
    if (!usedVia.has(to)) usedVia.set(to, cat.sources?.[e.via]?.kind || 'craft');
  }
  const usedIn = [...usedVia.keys()];
  const chain = anvilChain(id, cat);
  return {
    id, name: c.name || id, rarity: c.rarity || null, kind: c.kind || null, category: c.category || null, slot: c.slot || null,
    stage: L.stage?.from || null, branch: L.branch || [], role: L.role || [],
    museum: !!(c.museum && c.museum.category !== undefined && c.museum !== false) || L.keep === 'museum',
    soulbound: c.flags?.soulbound || null, tradeable: !c.flags?.soulbound && !c.noSell,
    ironman, wiki: c.wiki || null,
    stats: statList(c.stats, { keepAbilityDamage: !(c.abilities || []).some(a => a.damage) }), gems: (c.gemSlots || []).map(g => ({ type: g.type, unlock: g.unlock || [] })),
    abilities, effects: c.effects || [], setBonus: c.setBonus || null,
    // Catacombs у Superior Dragon, Juju Shortbow и т. п. нужен только превращённой вещи и только в Dungeons — с пометкой: иначе её носят и без него
    requires: [...(c.requires || []).map(r => checkReq(r, player)), ...(c.dungeonRequires || []).map(r => ({ ...checkReq(r, player), text: dungeonReqText(r.text || r.node, dungeonReqKind(c)), dungeon: true }))],
    ways: waysFor(id, cat).filter(w => !ironman || !['auction', 'bazaar'].includes(w.kind)),
    // King Talisman: кто король сейчас и кто следующий (calendar/kings.js); с кем уже говорил, Hypixel не отдаёт — отмечает сам игрок
    kings: kingsView(id, opt.now),
    stars: starsOf(c.stars),
    upgradesTo: up.filter(e => e.from === `item:${id}`).map(e => ref(e.to.replace(/^item:/, ''))),
    upgradesFrom: up.filter(e => e.to === `item:${id}`).map(e => ref(e.from.replace(/^item:/, ''))),
    usedIn: usedIn.slice(0, 24).map(x => ({ ...ref(x), via: usedVia.get(x) })), usedInTotal: usedIn.length,
    npcSell: c.npcSell || null, price: ironman ? null : price,
    lore: opt.lore || null,
    chain,
    // «купить или собрать»: одно сравнение по одинаковым ценам (opt.quote — живая котировка по id предмета)
    chainDeal: chain && opt.quote && !ironman ? chainDeal(chain, opt.quote) : null,
  };
}

/** Собирать выгодно, только если это дешевле покупки готовой вещи хотя бы на 3%: иначе возня не окупается */
const CHAIN_MIN_SAVE = 0.03;

/**
 * «Купить готовую книгу или собрать из младших» — одно сравнение для всей цепочки Anvil.
 * Сравниваем одинаковое с одинаковым: buy — всё купить сразу (Bazaar Buy Instantly или самый дешёвый BIN),
 * order — всё взять заявками на покупку (Bazaar Buy Order; у вещей с аукциона заявок нет).
 * Объединение книг на Anvil уровней опыта не стоит, поэтому в цену входят только сами книги.
 * @param {{ id: string, count: number }[]} chain цепочка anvilChain: от младшего уровня к готовой вещи
 * @param {(id: string) => ({ market?: string, buy?: number, sell?: number }|null)} quote
 * @returns {{ rows: { id: string, count: number, buy: number, order: number, buyTotal: number, orderTotal: number }[],
 *   buy: ChainSide|null, order: ChainSide|null, assemble: boolean, from: string|null }|null}
 *   ChainSide = { from, count, total, top, save }: с какого уровня дешевле всего начать, сколько штук, во что выйдет,
 *   цена готовой вещи (0 — не продаётся) и выгода против неё. assemble — собирать выгоднее, from — с какого уровня.
 */
export function chainDeal(chain, quote) {
  if (!chain?.length) return null;
  const rows = chain.map(x => {
    const q = quote(x.id) || null;
    const buy = q?.buy > 0 ? q.buy : 0;
    const order = q?.market === 'bazaar' && q.sell > 0 ? q.sell : 0;
    return { id: x.id, count: x.count, buy, order, buyTotal: buy * x.count, orderTotal: order * x.count };
  });
  const top = rows[rows.length - 1];
  const side = key => {
    const priced = rows.filter(r => r[key] > 0);
    if (!priced.length) return null;
    const topTotal = top[key];
    let best = priced.reduce((a, b) => (b[key] < a[key] ? b : a));
    // готовая вещь продаётся, а сборка экономит меньше 3% — проще купить готовую
    if (best !== top && topTotal > 0 && best[key] > topTotal * (1 - CHAIN_MIN_SAVE)) best = top;
    return { from: best.id, count: best.count, total: best[key], top: topTotal, save: best !== top && topTotal > 0 ? topTotal - best[key] : 0 };
  };
  const buy = side('buyTotal'), order = side('orderTotal');
  if (!buy && !order) return null;
  // плашка «выгоднее всего» — по мгновенной покупке (эта цена стоит в шапке способа), нет её — по заявкам
  const main = buy || order;
  return { rows, buy, order, assemble: main.from !== top.id, from: main.from };
}

/**
 * Цепочка «собрать самому» на Anvil (книги чар): от самого низкого уровня до этого, сколько штук каждого нужно на 1 вещь.
 * Legion V → [{ Legion I, 16 }, … , { Legion IV, 2 }, { Legion V, 1 }]. Нет Anvil-рецепта — null.
 */
export function anvilChain(id, cat) {
  const out = [];
  let cur = id, count = 1;
  const seen = new Set();
  while (cur && !seen.has(cur)) {
    seen.add(cur);
    const k = cat?.items?.[cur];
    out.unshift({ id: cur, name: k?.name || cur, rarity: k?.rarity || null, count });
    const src = (k?.sources || []).map(s => cat.sources?.[s]).find(s => s?.kind === 'anvil' && s.inputs?.length === 1);
    if (!src) break;
    count *= src.inputs[0].count || 1;
    cur = src.inputs[0].id;
  }
  return out.length > 1 ? out : null;
}
