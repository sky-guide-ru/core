// Срез справочника для тестов плана: только вещи целей графа и их цепочки крафта (test/fixtures/plan-catalog.json).
// Запуск: node scripts/plan-fixture.mjs (качает NEU; перед этим — node scripts/catalog-snapshot.mjs, оттуда требования вещей). Справочник собирается так же, как в api, без Hypixel API.
import fs from 'node:fs';
import { loadNeu, neu } from '../src/neu.js';
import { loadWiki } from '../src/wiki.js';
import { buildCatalog } from '../src/catalog/index.js';
import { PET_LADDERS } from '../src/guides/pets.js';
import { GEAR_LADDERS, tierGearIds, tierSets } from '../src/catalog/gear.js';
import { GOAL_KINDS, META_KINDS } from '../src/plan/catalog-link.js';
import { setCatalog, MILESTONES } from '../src/plan/graph.js';

await loadNeu();
const cat = buildCatalog({ hypixel: { items: [] }, neu, wiki: await loadWiki() });
// требования вещей (Combat 37, Kuudra Fiery…) приходят из Hypixel resources: берём их из снимка справочника, если он есть (scripts/catalog-snapshot.mjs)
const snap = (await import('./catalog-snapshot.mjs')).readSnapshot()?.cat;
if (!snap) console.warn('снимка справочника нет: вещи в срезе останутся без requires и описаний Hypixel');
else for (const [id, c] of Object.entries(cat.items)) {
  const sc = snap.items[id]; if (!sc) continue;
  if (!c.requires && sc.requires) c.requires = sc.requires;
  if (sc.stats) c.stats = sc.stats; // статы — тоже из Hypixel resources: в описаниях NEU есть не все
  // описание «как получить» от Hypixel (в нём метка события): Purchased … during Spooky Festivals
  for (const sid of sc.sources || []) { const x = snap.sources[sid]; if (x?.kind === 'obtainment' && x.from === 'hypixel' && !cat.sources[sid]) { cat.sources[sid] = x; (c.sources ||= []).push(sid); } }
}
setCatalog(cat);
const want = new Set();
const walk = (id, d) => {
  if (want.has(id) || d > 6 || !cat.items[id]) return;
  want.add(id);
  for (const sid of cat.items[id].sources || []) for (const i of cat.sources[sid]?.inputs || []) walk(i.id, d + 1);
};
for (const m of Object.values(MILESTONES)) for (const it of [...(m.items || []), ...(m.altItems || []).flat(), ...(m.item ? [m.item] : []), ...(m.line || [])]) walk(it, 0);
const route = JSON.parse(fs.readFileSync(new URL('../src/plan/data/route.json', import.meta.url), 'utf8')); // вещи файла решений маршрута тоже в срез
for (const id of [...Object.keys(route.milestones), ...Object.keys(route.nodes), ...route.opens.flatMap(o => [o.from, o.to])]) if (/^item:/.test(id)) walk(id.slice(5), 0);
const items = {}, sources = {};
const accEdges = cat.edges.filter(e => e.type === 'upgrades_to' && cat.items[e.from.slice(5)]?.category === 'ACCESSORY' && cat.items[e.to.slice(5)]?.category === 'ACCESSORY');
for (const e of accEdges) for (const x of [e.from, e.to]) want.add(x.slice(5)); // линии аксессуаров: сами вещи и их цепочки крафта
for (const t of Object.values(PET_LADDERS).flat().map(p => p.type)) for (let r = 0; r <= 4; r++) walk(`${t};${r}`, 0);
// что уже лежит в срезе, остаётся: тестам нужны и вещи, которые целями больше не стоят (Auger Rod, Last Breath), и узлы Essence
const file = new URL('../test/fixtures/plan-catalog.json', import.meta.url), was = JSON.parse(fs.readFileSync(file, 'utf8'));
for (const id of Object.keys(was.items)) walk(id, 0);
// вещи лестниц — ещё со статами, эффектами и способностями: с ними gear-notes.test.js сверяет числа в note
const gear = new Set(GEAR_LADDERS.ladders.flatMap(l => l.tiers.flatMap(t => [...tierGearIds(t), ...tierSets(t).flatMap(s => ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'].map(x => `${s}_${x}`))])));
const notes = GEAR_LADDERS.ladders.flatMap(l => l.tiers.map(t => t.note)).join(' '); // и те, что текст ступени называет для сравнения (Starter Lava Rod), и топоры Galatea
for (const id of want) {
  items[id] = { id, name: cat.items[id].name, category: cat.items[id].category, labels: { stage: cat.items[id].labels?.stage, ...(cat.items[id].labels?.path ? { path: cat.items[id].labels.path } : {}) }, ...(cat.items[id].requires ? { requires: cat.items[id].requires } : {}), ...(gear.has(id) || cat.items[id].stats?.sweep || notes.includes(cat.items[id].name) ? { stats: cat.items[id].stats, effects: cat.items[id].effects, abilities: cat.items[id].abilities } : {}), sources: cat.items[id].sources || [] };
  for (const sid of items[id].sources) sources[sid] = cat.sources[sid];
}
const spawns = cat.edges.filter(e => e.type === 'spawns'); // этаж → моб: откуда падают дропы мобов
const nodes = {};
const goalNodes = Object.values(cat.nodes).filter(n => GOAL_KINDS.has(n.kind) || (META_KINDS.includes(n.kind) && n.branch)); // фракция, репутация, Dojo, зоны Rift
for (const n of [...goalNodes, ...Object.keys(was.nodes).map(id => cat.nodes[id]).filter(n => n?.kind)]) nodes[n.id] = n;
const goalEdges = cat.edges.filter(e => (e.type === 'requires' || e.type === 'next') && (nodes[e.to] || e.progress));
// острова, вход на которые надо открыть, мобы, которые приходят только на событие (акулы Fishing Festival), — от них зависит «по силам ли» — и мобы,
// с которых падают вещи лестниц
const drops = new Set([...gear].flatMap(id => items[id]?.sources || []).map(sid => sources[sid]));
for (const e of goalEdges) if (/^island:/.test(e.to) && cat.nodes[e.to]) nodes[e.to] ||= cat.nodes[e.to];
for (const s of Object.values(sources)) { const n = s.kind === 'drop' && cat.nodes[`mob:${s.by}`]; if (n && (n.event || drops.has(s))) nodes[n.id] = { id: n.id, name: n.name, island: n.island, ...(n.event ? { event: n.event } : {}) }; }
// продавцы вещей среза и магазинов перков за Essence: где стоят, когда торгуют и как их зовут на Stranded
const sellers = [...Object.values(sources).filter(s => s.kind === 'npc_shop').map(s => s.by), ...Object.values(nodes).map(n => n.shopNpc).filter(Boolean)];
for (const n of new Set(sellers.map(by => cat.nodes[`npc:${by}`]).filter(Boolean))) nodes[n.id] = Object.fromEntries(['id', 'title', 'island', 'event', 'condition', 'strandedMenu'].filter(k => n[k] != null).map(k => [k, n[k]]));
fs.writeFileSync(file, JSON.stringify({ items, sources, nodes, edges: [...spawns, ...goalEdges, ...accEdges, ...cat.edges.filter(e => e.type === 'summons')] }) + '\n');
console.log('items', want.size, 'sources', Object.keys(sources).length);
