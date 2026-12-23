// Данные раздела «Greenhouse»: мутации справочника (рецепт, почва, рост, урожай), ступени развития,
// схемы вики и лучшая найденная посадка. Факты — из справочника (страница вики Mutations и data/mutation-facts.json).
import fs from 'node:fs';
import { card, nameOf } from '../guides/catalog-kit.js';
import { spots, prune, SIZE } from './grid.js';

const read = f => JSON.parse(fs.readFileSync(new URL(`../catalog/data/${f}`, import.meta.url), 'utf8'));
const LAYOUTS = read('mutation-layouts.json');
const BEST = read('mutation-best.json');
const strip = s => String(s || '').replace(/§./g, '');

// Огонь — не предмет, а блок рядом: справочник его не знает, показываем значком Flint and Steel
export const FIRE = 'FLINT_AND_STEEL';
// Особые условия мутаций без соседей (справочник хранит их по-английски)
export const CONDITION = {
  '0 adjacent crops': 'рядом нет ни одного растения',
  'Explode a Turtlellini with a Blastberry.': 'взорвать Turtlellini с помощью Blastberry',
  'All positive crop effects': 'на клетке все полезные эффекты культур сразу',
  'Grow the Jerryseed': 'вырастить Jerryseed',
};

const memo = new WeakMap();
/**
 * @param {object} cat справочник (core/catalog)
 * @returns {null | { mutations: object[], plants: { id, name }[], byId: Record<string, object>, size: number }}
 */
export function greenhouseData(cat) {
  if (!cat?.sources) return null;
  if (memo.has(cat)) return memo.get(cat);
  const rows = Object.values(cat.sources).filter(s => s.kind === 'mutation' && card(cat, s.output));
  if (!rows.length) return null;
  const ids = new Set(rows.map(s => s.output));
  const idByName = new Map();
  for (const c of Object.values(cat.items)) { const k = strip(c.name).toLowerCase(); if (k && !idByName.has(k) && !/^BUILDER_|_BLOCK$/.test(c.id)) idByName.set(k, c.id); }
  const cellId = name => (name === 'Fire' ? FIRE : name === 'Melon' ? 'MELON' : idByName.get(String(name).toLowerCase()) || null);
  const label = id => (id === FIRE ? 'Fire' : nameOf(cat, id));

  const byId = {};
  for (const s of rows) {
    const c = card(cat, s.output), name = strip(c.name);
    const inputs = (s.inputs || []).map(i => ({ id: i.id, name: label(i.id), cells: i.count, plants: i.plants || i.count }));
    // блоки рядом, которые не растения (Fire у Ashwreath), — из справочника (mutation-facts.json)
    for (const b of s.blocks || []) if (b.name === 'Fire' && !inputs.some(i => i.id === FIRE)) inputs.push({ id: FIRE, name: 'Fire', cells: b.count, plants: b.count });
    byId[s.output] = {
      id: s.output, name: label(s.output), rarity: c.rarity, inputs, surface: s.surface || null, surfaceAlt: s.surfaceAlt || [], size: s.size || 1,
      stages: s.stages ?? null, chance: s.chance ?? null, spreads: s.spreads ?? null,
      condition: inputs.length ? null : CONDITION[s.condition] || s.condition || null,
      madeFrom: s.madeFrom ? s.madeFrom.inputs.map(i => i.id) : null, made: s.madeFrom || null,
      mechanics: s.mechanics || null, wiki: s.wiki || null, fixed: s.fixed || null,
      effects: s.effects || [], drops: (s.drops || []).map(d => ({ id: d.id, name: label(d.id), count: d.count })), xp: s.xp || 0,
      layout: (LAYOUTS[name] || []).map(r => r.map(x => (x ? cellId(x) : null))),
    };
  }
  // ступень: сколько мутаций подряд нужно вырастить до этой
  const tier = (id, seen = new Set()) => {
    const m = byId[id];
    if (!m || seen.has(id)) return 0;
    seen.add(id);
    return 1 + Math.max(0, ...[...m.inputs.map(i => i.id), ...(m.madeFrom || [])].map(x => tier(x, new Set(seen))));
  };
  for (const m of Object.values(byId)) m.tier = tier(m.id);

  // лучшая найденная посадка на полной сетке и та же схема вики, повторённая плиткой 3×3
  for (const m of Object.values(byId)) {
    const row = BEST.layouts[m.id];
    if (row && row.grid.length === SIZE * SIZE) {
      const raw = Array.from(row.grid, ch => (ch === '.' ? null : row.legend[parseInt(ch, 36)]));
      if (raw.every(x => !x || ids.has(x) || x === FIRE || card(cat, x))) {
        const cells = prune(raw, [m.id], byId); // без растений, которые ни одному месту не помогают
        const plants = {}; const seen = new Set();
        // большие растения в строке стоят блоком: считаем по левому верхнему углу
        cells.forEach((t, i) => { if (!t || seen.has(i)) return; const sz = byId[t]?.size || 1; for (let dy = 0; dy < sz; dy++) for (let dx = 0; dx < sz; dx++) seen.add(i + dy * SIZE + dx); plants[t] = (plants[t] || 0) + 1; });
        m.best = { cells, spots: spots(cells, m).length, used: cells.filter(Boolean).length, plants: Object.entries(plants).map(([id, count]) => ({ id, name: label(id), count })) };
      }
    }
    if (m.layout.length && m.size === 1 && m.inputs.every(i => (byId[i.id]?.size || 1) === 1)) {
      const cells = new Array(SIZE * SIZE).fill(null);
      for (let ty = 0; ty + 3 <= SIZE; ty += 3) for (let tx0 = 0; tx0 + 3 <= SIZE; tx0 += 3) m.layout.forEach((r, y) => r.forEach((id, x) => { if (id && id !== m.id) cells[(ty + y) * SIZE + tx0 + x] = id; }));
      m.wikiSpots = spots(cells, m).length;
    }
  }
  // кто ещё может вырасти в тех же местах (для подсказки на сетке)
  for (const m of Object.values(byId)) {
    if (!m.best || m.size > 1) continue;
    const rivals = new Set();
    for (const [x, y] of spots(m.best.cells, m)) for (const o of Object.values(byId)) if (o.id !== m.id && o.size === 1 && o.inputs.length && spots(m.best.cells, o).some(p => p[0] === x && p[1] === y)) rivals.add(o.id);
    if (rivals.size) m.best.rivals = [...rivals];
  }
  const RANK = ['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY'];
  const mutations = Object.values(byId).sort((a, b) => a.tier - b.tier || RANK.indexOf(a.rarity) - RANK.indexOf(b.rarity) || a.name.localeCompare(b.name));
  const plantIds = [...new Set(mutations.flatMap(m => m.inputs.map(i => i.id)))].filter(id => !byId[id]);
  const out = { mutations, byId, plants: plantIds.map(id => ({ id, name: label(id) })), size: SIZE };
  memo.set(cat, out);
  return out;
}

/** Что вырастить до цели: каждая мутация один раз (соседи не тратятся), от простых к цели, и семена на одну грядку каждой */
export function plantingList(data, target, have = new Set()) {
  const need = new Map();
  const walk = (id, qty, depth) => {
    const m = data.byId[id];
    if (!m) return;
    const n = need.get(id) || { qty: 0, depth: 0 };
    n.qty = Math.max(n.qty, qty); n.depth = Math.max(n.depth, depth); need.set(id, n);
    if (have.has(id) && depth) return; // изученную ветку сажают готовой
    for (const i of m.inputs) walk(i.id, i.plants, depth + 1);
    for (const x of m.madeFrom || []) walk(x, 1, depth + 1);
  };
  walk(target, 1, 0);
  const steps = [...need].map(([id, n]) => ({ id, name: data.byId[id].name, qty: n.qty, depth: n.depth, have: have.has(id) })).sort((a, b) => b.depth - a.depth || a.name.localeCompare(b.name));
  const seeds = {};
  for (const s of steps) if (!s.have || s.id === target) for (const i of data.byId[s.id].inputs) if (!data.byId[i.id]) seeds[i.id] = (seeds[i.id] || 0) + i.plants;
  // рост по самой длинной ветке, в стадиях (ожидание появления сюда не входит)
  const chain = id => { const m = data.byId[id]; if (!m || (have.has(id) && id !== target)) return 0; return (m.stages || 0) + Math.max(0, ...[...m.inputs.map(i => i.id), ...(m.madeFrom || [])].map(chain)); };
  return { steps, seeds: Object.entries(seeds).map(([id, count]) => ({ id, name: data.plants.find(p => p.id === id)?.name || id, count })), stages: chain(target) };
}
