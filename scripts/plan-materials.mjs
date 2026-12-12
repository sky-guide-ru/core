// Откуда берутся вещи целей плана: из базы NEU (рецепты, кузница, сундуки этажей, дроп слееров) → src/plan/data/materials.json.
// Запуск: node scripts/plan-materials.mjs (качает NEU, нужен github.com). Результат — данные, в рантайме NEU не нужен.
import fs from 'node:fs';
import { loadNeu, neu } from '../src/neu.js';
import { neuSources } from '../src/catalog/sources/neu.js';
import { mergeGraph, BASE } from '../src/plan/graph.js';
import COLL from '../src/collections/data/resource.json' with { type: 'json' };

await loadNeu();
const { sources } = neuSources(neu.items);
const norm = id => String(id).replace(':', '-');
const byOut = new Map();
for (const s of sources) { const l = byOut.get(s.output) || []; l.push(s); byOut.set(s.output, l); }

const BOSS = { REVENANT_HORROR: 'zombie', TARANTULA_BROODFATHER: 'spider', SVEN_PACKMASTER: 'wolf', VOIDGLOOM_SERAPH: 'enderman', INFERNO_DEMONLORD: 'blaze', RIFTSTALKER_BLOODFIEND: 'vampire' };
const colOf = new Map(); // id вещи → категория коллекции
for (const [cat, c] of Object.entries(COLL.collections)) for (const id of Object.keys(c.items)) colOf.set(norm(id), cat);

function trace(id, depth, seen, out, via) {
  if (seen.has(id) || depth > 5) return;
  seen.add(id);
  const list = byOut.get(id) || [];
  for (const s of list) {
    if (s.kind === 'dungeon_chest' && /^floor:F\d$/.test(s.where || '')) out.push({ from: s.where, kind: 'dungeon_chest', via });
    else if (s.kind === 'drop') {
      const m = /^([A-Z_]+?)_(\d)_BOSS$/.exec(s.by || '');
      if (m && BOSS[m[1]]) out.push({ from: `slayer_boss:${BOSS[m[1]]}:${m[2]}`, kind: 'slayer_drop', via });
    } else if (s.kind === 'craft' || s.kind === 'forge') for (const inp of s.inputs || []) trace(inp.id, depth + 1, seen, out, via || inp.id);
  }
  if (colOf.has(norm(id)) && depth > 0) out.push({ from: `col:${norm(id)}`, kind: 'collection', via });
}

const g = mergeGraph(BASE);
const items = {};
for (const m of Object.values(g.milestones)) for (const id of new Set([...(m.items || []), ...(m.item ? [m.item] : [])])) {
  const out = [];
  trace(id, 0, new Set(), out, null);
  const seenKey = new Set();
  const uniq = out.filter(o => { const k = `${o.from}`; if (seenKey.has(k)) return false; seenKey.add(k); return true; }).sort((a, b) => a.from.localeCompare(b.from));
  if (uniq.length) items[id] = uniq;
}
const sorted = Object.fromEntries(Object.entries(items).sort(([a], [b]) => a.localeCompare(b)));
fs.writeFileSync(new URL('../src/plan/data/materials.json', import.meta.url), JSON.stringify({ source: 'NEU (рецепты, кузница, сундуки этажей, дроп слееров) через catalog/sources/neu.js', generated: new Date().toISOString().slice(0, 10), items: sorted }, null, 1) + '\n');
console.log('предметов с источниками:', Object.keys(sorted).length);
const cats = {};
for (const l of Object.values(sorted)) for (const o of l) cats[o.kind] = (cats[o.kind] || 0) + 1;
console.log(cats);
