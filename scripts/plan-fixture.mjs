// Срез справочника для тестов плана: только вещи целей графа и их цепочки крафта (test/fixtures/plan-catalog.json).
// Запуск: node scripts/plan-fixture.mjs (качает NEU). Справочник собирается так же, как в api, без Hypixel API.
import fs from 'node:fs';
import { loadNeu, neu } from '../src/neu.js';
import { buildCatalog } from '../src/catalog/index.js';
import { setCatalog, MILESTONES } from '../src/plan/graph.js';

await loadNeu();
const cat = buildCatalog({ hypixel: { items: [] }, neu });
setCatalog(cat);
const want = new Set();
const walk = (id, d) => {
  if (want.has(id) || d > 6 || !cat.items[id]) return;
  want.add(id);
  for (const sid of cat.items[id].sources || []) for (const i of cat.sources[sid]?.inputs || []) walk(i.id, d + 1);
};
for (const m of Object.values(MILESTONES)) for (const it of [...(m.items || []), ...(m.item ? [m.item] : []), ...(m.line || [])]) walk(it, 0);
const items = {}, sources = {};
for (const id of want) {
  items[id] = { id, sources: cat.items[id].sources || [] };
  for (const sid of items[id].sources) sources[sid] = cat.sources[sid];
}
fs.writeFileSync(new URL('../test/fixtures/plan-catalog.json', import.meta.url), JSON.stringify({ items, sources }) + '\n');
console.log('items', want.size, 'sources', Object.keys(sources).length);
