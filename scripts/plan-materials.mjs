// Откуда берутся вещи целей плана: из базы NEU (рецепты, кузница, сундуки этажей, дроп слееров) → src/plan/data/materials.json.
// Запуск: node scripts/plan-materials.mjs (качает NEU, нужен github.com). Результат — данные, в рантайме NEU не нужен.
import fs from 'node:fs';
import { loadNeu, neu } from '../src/neu.js';
import { neuSources } from '../src/catalog/sources/neu.js';
import { mergeGraph, BASE } from '../src/plan/graph.js';
import { buildUpgrades, nextUpgrade, patchTalismanUpgrades } from '../src/lib/acc-upgrades.js';
import COLL from '../src/collections/data/resource.json' with { type: 'json' };

await loadNeu();
const { sources } = neuSources(neu.items);
const norm = id => String(id).replace(':', '-');
const byOut = new Map();
for (const s of sources) { const l = byOut.get(s.output) || []; l.push(s); byOut.set(s.output, l); }

const BOSS = { REVENANT_HORROR: 'zombie', TARANTULA_BROODFATHER: 'spider', SVEN_PACKMASTER: 'wolf', VOIDGLOOM_SERAPH: 'enderman', INFERNO_DEMONLORD: 'blaze', RIFTSTALKER_BLOODFIEND: 'vampire' };
const colOf = new Map(); // id вещи → категория коллекции
for (const [cat, c] of Object.entries(COLL.collections)) for (const id of Object.keys(c.items)) colOf.set(norm(id), cat);

// мобы без своих целей → ближайшая цель, где их встречают (морские существа — рыбалка, призраки — Dwarven Mines)
const MOB_GOAL = { THUNDER_SC: 'ms:fishing-thunder', LORD_JAWBUS_SC: 'ms:fishing-jawbus', GHOST_MONSTER: 'ms:mining-dwarven', SUPERIOR_ENDER_DRAGON_BOSS: 'ms:dragons-superior', SUPERIOR_LOST_ADVENTURER_MINIBOSS: 'ms:dragons-superior',
  SCARED_SKELETON_MONSTER: 'floor:F0', // Scared Skeleton: от Entrance до Floor II (вики)
  MAGMA_SLUG_SC: 'ms:fishing-lava-rod', MOOGMA_SC: 'ms:fishing-lava-rod', LAVA_FLAME_SC: 'ms:fishing-lava-rod', TAURUS_SC: 'ms:fishing-lava-rod',
  LAVA_BLAZE_SC: 'ms:fishing-lava-rod', LAVA_PIGMAN_SC: 'ms:fishing-lava-rod' };
// источники, которых нет в NEU, — по вики (hypixelskyblock.minecraft.wiki, проверено 12.12.2026)
const WIKI_LEAF = { TITANIUM_ORE: 'ms:mining-dwarven', DIVAN_ALLOY: 'ms:mining-hollows', DIVAN_FRAGMENT: 'ms:mining-hollows',
  GIANT_FRAGMENT_BIGFOOT: 'floor:F7', GIANT_FRAGMENT_BOULDER: 'floor:F7', GIANT_FRAGMENT_DIAMOND: 'floor:F7', GIANT_FRAGMENT_LASER: 'floor:F7' }; // Giant Fragments (Precursor Relics): гиганты Watcher на Floor VII, шанс 35% (вики, страницы предметов и мобов) // Titanium — Mithril в Dwarven Mines; Alloy и Fragment — Crystal Nucleus
// предметы, источника которых нет в NEU, — по вики (проверено 12.12.2026): магазин NPC, аукцион, крафт из коллекции
const WIKI_ITEM = {
  STARTER_LAVA_ROD: [{ from: 'ms:crimson-isle', kind: 'npc_shop' }], // Odger на вершине Blazing Volcano, бесплатно при первом разговоре
  MIDAS_STAFF: [{ from: 'ms:dark-auction', kind: 'auction' }], // Dark Auction, от 100K монет
  ...Object.fromEntries(['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'].map(x => [`SALMON_${x}`, [{ from: 'col:RAW_FISH-1', kind: 'collection' }]])), // коллекция Raw Salmon VI + 24 Enchanted Raw Salmon
};
const LEGACY = new Set(['AUGER_ROD']); // убран из игры (вики: Legacy), тир лестницы закрывает Rod of the Sea
// пробелы, которые закрывают другие рёбра графа (причина записана в materials.json → gapNotes)
const GAP_NOTES = {
  CROPIE: 'падает при 2 частях Tater Armor; цепочка Squash → Fermento → Helianthus закрыта рёбрами тиров лестницы фермерской брони (каждый падает в броне предыдущего), уровней Garden вики не называет',
  SQUASH: 'падает в броне Cropie/Fermento/Helianthus, ребро тира уже есть', FERMENTO: 'падает в броне Squash/Fermento/Helianthus, ребро тира уже есть', HELIANTHUS: 'падает в броне Fermento/Helianthus, ребро тира уже есть',
  HYPERGOLIC_IONIZED_CERAMICS: 'выпадает из Inferno Minion при топливе Hypergolic — закроется целью Minions', GRIFFIN_FEATHER: 'Diana, Mythological Ritual — цель события позже', FLEXBONE: 'рыбалка в Tomb Floodway — позже', REFINED_MINERAL: 'Mining Fiesta — событие, цель позже',
};
const gaps = new Set(); // вещи, у которых NEU не знает источника

function trace(id, depth, seen, out, via) {
  if (seen.has(id) || depth > 5) return;
  seen.add(id);
  const list = byOut.get(id) || [];
  for (const s of list) {
    if (s.kind === 'dungeon_chest' && /^floor:[FM]\d$/.test(s.where || '')) out.push({ from: s.where, kind: 'dungeon_chest', via });
    else if (s.kind === 'drop') {
      const m = /^([A-Z_]+?)_(\d)_BOSS$/.exec(s.by || '');
      if (m && BOSS[m[1]]) out.push({ from: `slayer_boss:${BOSS[m[1]]}:${m[2]}`, kind: 'slayer_drop', via });
      else if (MOB_GOAL[s.by]) out.push({ from: MOB_GOAL[s.by], kind: 'mob_drop', via: via || id });
    } else if (s.kind === 'craft' || s.kind === 'forge') {
      const h = s.kind === 'forge' && /HotM (\d+)/.exec(s.req || '');
      if (h) out.push({ from: `ms:hotm-${h[1]}`, kind: 'forge', via: via || id });
      for (const inp of s.inputs || []) trace(inp.id, depth + 1, seen, out, via || inp.id);
    }
  }
  if (WIKI_LEAF[id] && depth > 0) out.push({ from: WIKI_LEAF[id], kind: 'wiki_drop', via: via || id });
  else if (!list.length && depth > 0 && !colOf.has(norm(id))) gaps.add(id);
  if (colOf.has(norm(id)) && depth > 0) out.push({ from: `col:${norm(id)}`, kind: 'collection', via });
}

// линии аксессуаров: Talisman → Ring → Artifact → ... (misc.talisman_upgrades в NEU + достройка дыр), от младшего к старшему
const miscT = patchTalismanUpgrades(neu.constants?.misc || {}).talisman_upgrades || {};
const accUp = buildUpgrades(miscT);
const accHigh = new Set(Object.values(miscT).flat());
const accLines = [];
for (const root of Object.keys(miscT).filter(k => !accHigh.has(k))) {
  const chain = [root];
  for (let n = nextUpgrade(root, accUp); n && !chain.includes(n); n = nextUpgrade(n, accUp)) chain.push(n);
  if (chain.length >= 2) accLines.push({ root, chain });
}
const g = mergeGraph(BASE);
const items = {};
const milestoneItems = new Set(Object.values(g.milestones).flatMap(m => [...(m.items || []), ...(m.item ? [m.item] : [])]));
const traced = new Set([...milestoneItems, ...accLines.flatMap(l => l.chain)]);
for (const id of traced) {
  const out = [...(WIKI_ITEM[id] || []).map(o => ({ ...o, via: id }))];
  if (LEGACY.has(id)) continue;
  const own = accLines.find(l => l.chain.includes(id)); // у аксессуара не заходим в его же линию: низшие ступени закрывает ребро линии
  trace(id, 0, new Set(own ? own.chain.filter(x => x !== id) : []), out, null);
  const seenKey = new Set();
  const key = o => (o.kind === 'slayer_drop' ? o.from.replace(/:\d$/, '') : o.from); // у босса одного типа берём самый низкий тир
  const uniq = out.sort((a, b) => a.from.localeCompare(b.from)).filter(o => { const k = key(o); if (seenKey.has(k)) return false; seenKey.add(k); return true; });
  const hot = uniq.filter(o => o.kind === 'forge'); // нужен только самый высокий HotM: нижние идут по цепочке HotM
  const top = hot.sort((a, b) => +b.from.slice(8) - +a.from.slice(8))[0];
  for (const o of hot) if (o !== top) uniq.splice(uniq.indexOf(o), 1);
  if (uniq.length) items[id] = own && !milestoneItems.has(id) ? uniq.slice(0, 6) : uniq;
}
const sorted = Object.fromEntries(Object.entries(items).sort(([a], [b]) => a.localeCompare(b)));
fs.writeFileSync(new URL('../src/plan/data/materials.json', import.meta.url), JSON.stringify({ source: 'NEU (рецепты, кузница, сундуки этажей, дроп слееров) через catalog/sources/neu.js', generated: new Date().toISOString().slice(0, 10), accessories: accLines.filter(l => l.chain.some(c => items[c])).map(l => ({ root: l.root, chain: l.chain, names: l.chain.map(c => String(neu.items.get(c)?.name || c).replace(/§./g, '')) })), gaps: [...gaps].sort(), gapNotes: Object.fromEntries([...gaps].sort().filter(g => GAP_NOTES[g]).map(g => [g, GAP_NOTES[g]])), items: sorted }, null, 1) + '\n');
console.log('линий аксессуаров:', accLines.length, 'с источниками хотя бы у одной ступени:', accLines.filter(l => l.chain.some(c => items[c])).length);
globalThis.__acc = accLines;
console.log('предметов с источниками:', Object.keys(sorted).length);
const cats = {};
for (const l of Object.values(sorted)) for (const o of l) cats[o.kind] = (cats[o.kind] || 0) + 1;
console.log(cats);
if (process.env.ACC_DUMP) for (const l of accLines.filter(l => l.chain.some(c => items[c]))) console.log(l.root, l.chain.length, l.chain.map(c => (items[c] || []).map(o => o.kind[0] + ':' + o.from.replace(/^(col:|ms:|slayer_boss:|floor:)/, '')).join('+') || '-').join(' > '));
