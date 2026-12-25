// Дроп боевого контента для «Заработка» (слееры, сундуки Catacombs и Kuudra, мобы) читается из справочника (core/catalog):
// рёбра drops мобов, источники dungeon_chest и kuudra_chest, цена квеста у слеера (узел slayer_boss.cost).
// Своей таблицы дропа здесь нет: тут только форма, которую ждут расчёты combat.js (шанс × количество × цена).
// Шансы и количество — как у вики и в справочнике; без справочника (сервер ещё не собрал его) функция вернёт null.
import FARMING from '../catalog/data/farming-facts.json' with { type: 'json' };
import { catIndex, spawnedMobs } from '../guides/catalog-kit.js';
import { shardProduct } from '../catalog/ids.js';

const memo = new WeakMap();
const SLAYERS = ['zombie', 'spider', 'wolf', 'enderman', 'blaze'];
/** Какой моб справочника считают «Фарм мобов», «Охота на Vanquisher», мини-боссы Crimson Isle и Pests (ключ метода → id моба NEU) */
const FARM_MOBS = { zealot: 'ZEALOT_MONSTER', ghost: 'GHOST_MONSTER', automaton: 'AUTOMATON_MONSTER', vanquisher: 'VANQUISHER_MONSTER',
  ashfang: 'ASHFANG_MINIBOSS', bladesoul: 'BLADESOUL_MINIBOSS', barbarianDuke: 'BARBARIAN_DUKE_X_MINIBOSS', mageOutlaw: 'MAGE_OUTLAW_MINIBOSS', magmaBoss: 'MAGMA_CUBE_BOSS',
  ...Object.fromEntries(FARMING.pests.kinds.map(p => [`pest:${p.name}`, `${p.name.toUpperCase().replace(/ /g, '_')}_CREATURE`])) };
const FLOORS = ['F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7'];
const KUUDRA = ['basic', 'hot', 'burning', 'fiery', 'infernal'];

/** Среднее число штук за раз: «Drop Count: x16-32» из справочника или count */
const avgCount = d => {
  const r = (d.extra || []).map(x => /Drop Count: x([\d,]+)(?:-([\d,]+))?/.exec(x)).find(Boolean);
  if (!r) return d.count || 1;
  const a = Number(r[1].replace(/,/g, '')), b = r[2] ? Number(r[2].replace(/,/g, '')) : a;
  return (a + b) / 2;
};
/** Уровень слеера, с которого падает вещь: «Spider Slayer 3» → 3 (без требования — 1) */
const reqLevel = req => Number(/Slayer (\d+)/.exec(req || '')?.[1]) || 1;

/** id справочника → id рынка: книга «SMITE;6» продаётся на Bazaar как ENCHANTMENT_SMITE_6, осколок — как SHARD_<моб> */
export const marketIdOf = (cat, id) => {
  const m = /^([A-Z0-9_]+);(\d+)$/.exec(id);
  if (m && cat.items[id]?.kind === 'enchant_book') return `ENCHANTMENT_${m[1]}_${m[2]}`;
  return cat.items[id]?.kind === 'shard' ? shardProduct({ id, name: cat.items[id].name }) : id;
};
const nameIn = (cat, id) => String(cat.items[id]?.name || id).replace(/§./g, '');

function slayerLoot(cat, ix, key) {
  const mobs = spawnedMobs(cat, `slayer_boss:${key}:`);
  if (!mobs.length) return null;
  const tiers = Math.max(...mobs.map(x => x.tier));
  const cost = Array.from({ length: tiers }, (_, i) => cat.nodes[`slayer_boss:${key}:${i + 1}`]?.cost ?? null);
  const by = new Map();
  for (const { tier, mob } of mobs) for (const s of ix.dropsBy.get(mob) || []) {
    if (s.chance == null || !cat.items[s.output]) continue;
    const id = marketIdOf(cat, s.output);
    const d = by.get(id) || { id, name: nameIn(cat, s.output), lvl: reqLevel(s.req), qty: Array(tiers).fill(null), chance: Array(tiers).fill(null) };
    d.lvl = Math.min(d.lvl, reqLevel(s.req));
    // тот же дроп из NEU и из вики (осколок под двумя id) — одна строка, первая запись
    if (d.chance[tier - 1] == null) { d.qty[tier - 1] = avgCount(s); d.chance[tier - 1] = s.chance; }
    by.set(id, d);
  }
  return { cost, drops: [...by.values()] };
}

/**
 * Сундуки этажа: вид → { cost — цена самого сундука, drops — что в нём бывает }.
 * id — id рынка, item — id карточки справочника, extra — на сколько вещь поднимает цену сундука; sure — лежит в каждом таком сундуке: Essence, осколок или одна из двух вещей (orElse)
 */
function dungeonLoot(srcs, cat) {
  const out = {};
  for (const f of FLOORS) {
    const chests = {};
    for (const s of srcs) {
      if (s.where !== `floor:${f}` || !cat.items[s.output]) continue;
      for (const c of s.chests || []) {
        const chance = s.perRun ? 1 : c.chance;
        if (chance == null) continue;
        (chests[c.chest.replace(/ Chest$/, '')] ||= []).push({ id: marketIdOf(cat, s.output), item: s.output, name: nameIn(cat, s.output), qty: s.perRun ? c.count : 1, chance,
          ...(chance >= 1 || c.orElse ? { sure: true } : {}), coins: s.perRun ? null : c.coins || 0 });
      }
    }
    for (const [kind, list] of Object.entries(chests)) {
      // справочник знает цену сундука вместе с вещью; самая низкая — цена вида: книги её не поднимают (вики Dungeon_Reward_Chest)
      const prices = list.flatMap(d => (d.coins == null ? [] : [d.coins]));
      const cost = prices.length ? Math.min(...prices) : 0;
      chests[kind] = { cost, drops: list.map(({ coins, ...d }) => ({ ...d, extra: coins == null ? 0 : coins - cost })) };
    }
    if (Object.keys(chests).length) out[f] = chests;
  }
  return out;
}

function kuudraLoot(srcs, cat) {
  const out = {};
  for (const t of KUUDRA) {
    const drops = [];
    for (const s of srcs) {
      if (s.where !== `kuudra:${t}` || !cat.items[s.output]) continue;
      // reqItem — вещь, без которой дропа нет (Kuudra Mandible): считает её тот, кто знает игрока
      const id = marketIdOf(cat, s.output), name = nameIn(cat, s.output), need = s.reqItem ? { reqItem: s.reqItem } : {};
      // строка без slot — гарантированная; количество от и до — середина
      if (s.slots?.length) for (const r of s.slots) drops.push({ id, name, qty: (r.count + (r.countMax ?? r.count)) / 2, chance: r.chance, slot: r.slot, ...need });
      // Essence: бесплатный сундук (free) есть на каждом тире — середина его вилки, гарантированная часть платного — только у Infernal
      if (s.perRun) {
        const paid = s.paid || 0;
        drops.push({ id, name, qty: (s.count + (s.countMax ?? s.count) - paid) / 2, chance: 1, free: true });
        if (paid) drops.push({ id, name, qty: paid, chance: 1 });
      } else if (!s.slots?.length && s.chance != null) drops.push({ id, name, qty: s.countMax ? (s.count + s.countMax) / 2 : s.count || 1, chance: s.chance });
    }
    if (drops.length) out[t] = { drops };
  }
  return out;
}

function farmLoot(cat, ix) {
  const out = {};
  for (const [key, mob] of Object.entries(FARM_MOBS)) {
    const node = cat.nodes[`mob:${mob}`];
    if (!node) continue;
    const rows = new Map();
    // один и тот же дроп из NEU и из вики — одна запись; рядом с убитым мобом появляется другой (Special Zealot с вероятностью на одно убийство):
    // его дроп добавляется с этим весом к шансу той же вещи
    const take = (mobId, k = 1) => {
      const seen = new Set(), ignore = cat.nodes[`mob:${mobId}`]?.noMagicFind;
      for (const s of ix.dropsBy.get(mobId) || []) {
        if (s.chance == null || !cat.items[s.output]) continue;
        const id = marketIdOf(cat, s.output), qty = avgCount(s);
        if (seen.has(id)) continue;
        seen.add(id);
        // предмет, на который Magic Find не действует (Summoning Eye с Special Zealot), складываем отдельно от обычного дропа
        const noMf = !!ignore?.includes(s.output), at = `${id}|${qty}|${noMf}`;
        const r = rows.get(at);
        if (r) r.chance = Math.min(1, r.chance + s.chance * k);
        else rows.set(at, { id, name: nameIn(cat, s.output), qty, chance: Math.min(1, s.chance * k), ...(noMf ? { noMf } : {}) });
      }
    };
    take(mob);
    for (const [other, p] of Object.entries(node.alsoKills || {})) take(other, p);
    out[key] = [...rows.values()];
  }
  return out;
}

/**
 * Дроп боевых способов заработка из справочника.
 * @returns {{ slayers: Record<string, {cost: (number|null)[], drops: object[]}>, dungeons: Record<string, Record<string, {cost: number, drops: object[]}>>,
 *   kuudra: Record<string, {drops: object[]}>, mobs: Record<string, object[]> } | null}
 */
export function combatLoot(cat) {
  if (!cat?.sources || !cat.items) return null;
  let v = memo.get(cat);
  if (v) return v;
  const ix = catIndex(cat);
  const all = Object.values(cat.sources);
  const slayers = {};
  for (const k of SLAYERS) { const l = slayerLoot(cat, ix, k); if (l) slayers[k] = l; }
  v = {
    slayers, dungeons: dungeonLoot(all.filter(s => s.kind === 'dungeon_chest' && s.chests), cat),
    kuudra: kuudraLoot(all.filter(s => s.kind === 'kuudra_chest'), cat), mobs: farmLoot(cat, ix),
  };
  memo.set(cat, v);
  return v;
}
