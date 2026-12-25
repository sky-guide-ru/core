// Узлы прогресса игрока: уровни скиллов, тиры коллекций, слееры, Catacombs и этажи, HOTM/HOTF, Garden, Kuudra.
// Источники: Hypixel resources skills/collections (с наградами каждого уровня), NEU constants leveling/garden.
// Чистые функции; возвращают { nodes: [], edges: [] }.
import { SLAYER_BOSS_BY_KEY } from '../bosses.js';
import fs from 'node:fs';
import { roman } from '../sources/hypixel.js';

const SLAYER_FACTS = JSON.parse(fs.readFileSync(new URL('../data/slayer-facts.json', import.meta.url), 'utf8'));

const lower = s => String(s || '').toLowerCase();
const cap = s => lower(s).replace(/(^|_)(\w)/g, (_, a, b) => (a ? ' ' : '') + b.toUpperCase());

/** «Hardened Diamond Helmet Recipe», «Snow Minion Recipes», «Luxurious Spool Power Stone» → id вещи (или null) */
function unlockTarget(text, names) {
  const t = String(text || '').replace(/§./g, '').trim();
  if (/^\+/.test(t)) return null;                                  // «+4 SkyBlock XP», «+30,000 Coins»
  const base = t.replace(/\s+Recipes?$/i, '');
  // «Snow Minion Recipes» открывает миньона I тира; дальше тиры крафтятся из предыдущего
  return names.get(base) || names.get(base.replace(/s$/, '')) || names.get(base.replace(/\s+Power Stone$/i, '')) || names.get(t)
    || (/\sMinion$/i.test(base) ? names.get(`${base} I`) : null) || null;
}

/** Уровни 12 скиллов: что открывает каждый (Hypixel `skills.unlocks`) */
export function skillNodes(skills = {}, names) {
  const nodes = [], edges = [];
  for (const [sk, v] of Object.entries(skills.skills || {})) {
    const s = lower(sk);
    let prev = null;
    for (const l of v.levels || []) {
      const id = `skill:${s}:${l.level}`;
      nodes.push({ id, kind: 'skill_level', skill: s, level: l.level, xp: l.totalExpRequired ?? null, unlocks: l.unlocks || [], title: `${cap(sk)} ${l.level}` });
      if (prev) edges.push({ from: prev, to: id, type: 'next' });
      for (const u of l.unlocks || []) { const item = unlockTarget(u, names); if (item) edges.push({ from: id, to: `item:${item}`, type: 'unlocks', text: u }); }
      prev = id;
    }
  }
  return { nodes, edges };
}

/** Тиры 90 коллекций с наградами (Hypixel `collections`) */
export function collectionNodes(collections = {}, names) {
  const nodes = [], edges = [];
  for (const [cat, c] of Object.entries(collections.collections || {})) {
    for (const [item, v] of Object.entries(c.items || {})) {
      let prev = null;
      for (const t of v.tiers || []) {
        const id = `collection:${item}:${t.tier}`;
        nodes.push({ id, kind: 'collection_tier', category: lower(cat), item, tier: t.tier, amount: t.amountRequired, unlocks: t.unlocks || [], title: `${v.name} ${roman(t.tier)}` });
        edges.push({ from: `item:${item}`, to: id, type: 'collect' });
        if (prev) edges.push({ from: prev, to: id, type: 'next' });
        for (const u of t.unlocks || []) { const target = unlockTarget(u, names); if (target) edges.push({ from: id, to: `item:${target}`, type: 'unlocks', text: u }); }
        prev = id;
      }
    }
  }
  return { nodes, edges };
}

const SLAYER_BOSS = SLAYER_BOSS_BY_KEY;
const SLAYER_TIERS = SLAYER_FACTS.tiers; // число тиров босса — catalog/data/slayer-facts.json (сверено с вики)

/** Слееры: уровни (опыт из NEU leveling.slayer_xp) и тиры боссов → мобы NEU «*_N_BOSS» */
export function slayerNodes(leveling = {}, mobs = new Map()) {
  const nodes = [], edges = [];
  for (const [s, xp] of Object.entries(leveling.slayer_xp || {})) {
    let prev = null;
    xp.forEach((x, i) => {
      const id = `slayer:${s}:${i + 1}`;
      nodes.push({ id, kind: 'slayer_level', slayer: s, level: i + 1, xp: x, title: `${cap(s)} Slayer ${i + 1}` });
      if (prev) edges.push({ from: prev, to: id, type: 'next' });
      prev = id;
    });
    for (let t = 1; t <= (SLAYER_TIERS[s] || 0); t++) {
      const id = `slayer_boss:${s}:${t}`;
      nodes.push({ id, kind: 'slayer_boss', slayer: s, tier: t, title: `${cap(SLAYER_BOSS[s] || s)} ${roman(t)}`, ...(SLAYER_FACTS.costs[s]?.[t - 1] != null ? { cost: SLAYER_FACTS.costs[s][t - 1] } : {}) });
      const mob = `${SLAYER_BOSS[s]}_${t}_BOSS`;
      if (mobs.has(mob)) edges.push({ from: id, to: `mob:${mob}`, type: 'spawns' });
      if (t > 1) edges.push({ from: `slayer_boss:${s}:${t - 1}`, to: id, type: 'next' });
    }
  }
  return { nodes, edges };
}

// Требования этажей сверены с вики (The Catacombs): Entrance — Combat 15; F1 1, F2 3, F3 5, F4 9, F5 14, F6 19, F7 24; M1–M7 — 24…36
/** Уровень Catacombs для входа на этаж — единственное место этого факта: рёбра requires этажей, «Заработок» и «Что делать» */
export const FLOOR_CATA = { F0: 0, F1: 1, F2: 3, F3: 5, F4: 9, F5: 14, F6: 19, F7: 24, M1: 24, M2: 26, M3: 28, M4: 30, M5: 32, M6: 34, M7: 36 };
const floorReq = kind => Object.fromEntries(Object.entries(FLOOR_CATA).filter(([f]) => f[0] === kind && f !== 'F0').map(([f, c]) => [Number(f.slice(1)), c]));
/** Уровень Catacombs по номеру этажа: Master Mode M1–M7 и обычные F1–F7 (Entrance — Combat 15) */
export const MASTER_REQ = floorReq('M'), FLOOR_REQ = floorReq('F');
const DUNGEON_BOSS = { 1: 'BONZO_BOSS', 2: 'SCARF_BOSS', 3: 'PROFESSOR_BOSS', 4: 'THORN_BOSS', 5: 'LIVID_BOSS', 6: 'SADAN_BOSS', 7: 'NECRON_BOSS' };

/** Catacombs: уровни 1–50, этажи F0–F7 и M1–M7 с требованиями и боссами */
export function dungeonNodes(leveling = {}, mobs = new Map()) {
  const nodes = [], edges = [];
  const xp = (leveling.catacombs || []).slice(0, 50);
  let prev = null;
  xp.forEach((x, i) => {
    const id = `catacombs:${i + 1}`;
    nodes.push({ id, kind: 'catacombs_level', level: i + 1, xp: x, title: `Catacombs ${i + 1}` });
    if (prev) edges.push({ from: prev, to: id, type: 'next' });
    prev = id;
  });
  let prevFloor = null;
  for (const [f, cata] of Object.entries(FLOOR_CATA)) {
    const id = `floor:${f}`;
    nodes.push({ id, kind: 'floor', floor: f, master: f[0] === 'M', title: f === 'F0' ? 'Entrance' : f });
    if (cata) edges.push({ from: `catacombs:${cata}`, to: id, type: 'requires', hard: true });
    if (f === 'F0') edges.push({ from: 'skill:combat:15', to: id, type: 'requires', hard: true });
    if (f === 'M1') edges.push({ from: 'floor:F7', to: id, type: 'requires', hard: true });
    else if (prevFloor && f !== 'F0') edges.push({ from: prevFloor, to: id, type: 'requires', hard: true });
    const boss = DUNGEON_BOSS[f.slice(1)];
    if (boss && mobs.has(boss)) edges.push({ from: id, to: `mob:${boss}`, type: 'spawns' });
    prevFloor = id;
  }
  return { nodes, edges };
}

/** HOTM, HOTF, Garden, Kuudra — уровни-ступени */
export function treeNodes(leveling = {}, garden = {}) {
  const nodes = [], edges = [];
  const ladder = (prefix, kind, title, n) => {
    for (let i = 1; i <= n; i++) {
      nodes.push({ id: `${prefix}:${i}`, kind, level: i, title: `${title} ${i}` });
      if (i > 1) edges.push({ from: `${prefix}:${i - 1}`, to: `${prefix}:${i}`, type: 'next' });
    }
  };
  ladder('hotm', 'hotm_level', 'HOTM', (leveling.HOTM || []).length || 10);
  ladder('hotf', 'hotf_level', 'HOTF', (leveling.HOTF || []).length || 8);
  ladder('garden', 'garden_level', 'Garden', (garden.garden_exp || []).length || 15);
  edges.push({ from: 'skill:mining:12', to: 'hotm:1', type: 'requires', hard: true, note: 'Dwarven Mines' });
  const K = ['basic', 'hot', 'burning', 'fiery', 'infernal'];
  K.forEach((k, i) => {
    nodes.push({ id: `kuudra:${k}`, kind: 'kuudra_tier', tier: k, title: `Kuudra ${cap(k)}` });
    if (i) edges.push({ from: `kuudra:${K[i - 1]}`, to: `kuudra:${k}`, type: 'requires', hard: true });
  });
  return { nodes, edges };
}
