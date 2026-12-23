// Дроп боевого контента для «Заработка» (слееры, сундуки Catacombs и Kuudra, мобы) читается из справочника (core/catalog):
// рёбра drops мобов, источники dungeon_chest и kuudra_chest, цена квеста у слеера (узел slayer_boss.cost).
// Своей таблицы дропа здесь нет: тут только форма, которую ждут расчёты combat.js (шанс × количество × цена).
// Шансы и количество — как у вики и в справочнике; без справочника (сервер ещё не собрал его) функция вернёт null.
import FARMING from '../catalog/data/farming-facts.json' with { type: 'json' };
import { catIndex, spawnedMobs } from '../guides/catalog-kit.js';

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

/** Осколок на Bazaar — SHARD_<моб>, а у NEU он ATTRIBUTE_SHARD_<атрибут>;1 с тем же названием: берём id рынка */
const twins = new WeakMap();
const shardTwin = (cat, id) => {
  let t = twins.get(cat);
  if (!t) { t = new Map(); for (const [k, i] of Object.entries(cat.items)) if (k.startsWith('SHARD_') && i.name) t.set(i.name, k); twins.set(cat, t); }
  return t.get(cat.items[id]?.name) || id;
};
/** id справочника → id рынка: книга «SMITE;6» продаётся на Bazaar как ENCHANTMENT_SMITE_6 */
const marketIdOf = (cat, id) => {
  const m = /^([A-Z0-9_]+);(\d+)$/.exec(id);
  if (m && cat.items[id]?.kind === 'enchant_book') return `ENCHANTMENT_${m[1]}_${m[2]}`;
  return id.startsWith('ATTRIBUTE_SHARD_') ? shardTwin(cat, id) : id;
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

function dungeonLoot(srcs, cat) {
  const out = {};
  for (const f of FLOORS) {
    const chests = {};
    for (const s of srcs) {
      if (s.where !== `floor:${f}` || !cat.items[s.output]) continue;
      for (const c of s.chests || []) {
        const kind = /^(Obsidian|Bedrock) Chest$/.exec(c.chest)?.[1];
        if (!kind || c.chance == null) continue;
        (chests[kind] ||= []).push({ id: marketIdOf(cat, s.output), name: nameIn(cat, s.output), chance: c.chance, cost: c.coins || 0 });
      }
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
      const id = marketIdOf(cat, s.output), name = nameIn(cat, s.output);
      if (s.slots?.length) for (const r of s.slots) drops.push({ id, name, qty: r.count, chance: r.chance, slot: r.slot });
      // гарантированное в платном сундуке: количество от и до — середина
      // Essence: бесплатный сундук есть на каждом тире (середина его вилки) плюс гарантированная платная часть Infernal
      if (s.perRun) drops.push({ id, name, qty: ((s.count + (s.countMax ?? s.count) - (s.paid || 0)) / 2) + (s.paid || 0), chance: 1 });
      else if (!s.slots?.length && s.chance != null) drops.push({ id, name, qty: s.countMax ? (s.count + s.countMax) / 2 : s.count || 1, chance: s.chance });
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
 * @returns {{ slayers: Record<string, {cost: (number|null)[], drops: object[]}>, dungeons: Record<string, Record<string, object[]>>,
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
