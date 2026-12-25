// Главная вики и разделы предметов: короткие строки для списков с фильтрами. Чистые функции над справочником.
import { strip } from './ways.js';

/** Разделы главной: вид вещи в справочнике → раздел. Всё, что не попало в разделы, — «Остальное». */
export const SECTIONS = [
  { id: 'weapon', kinds: ['weapon'], stats: ['damage', 'strength'] },
  { id: 'armor', kinds: ['armor'], stats: ['health', 'defense'] },
  { id: 'accessory', kinds: ['accessory'], stats: [] },
  { id: 'pet', kinds: ['pet'], stats: [] },
  { id: 'tool', kinds: ['tool', 'fishing_rod_part'], stats: [] },
  { id: 'equipment', kinds: ['equipment'], stats: ['health', 'defense'] },
  { id: 'enchant_book', kinds: ['enchant_book'], stats: [] },
  { id: 'minion', kinds: ['minion'], stats: [] },
  { id: 'potion', kinds: ['potion'], stats: [] },
  { id: 'material', kinds: ['material'], stats: [] },
  { id: 'other', kinds: null, stats: [] },
];
const KIND_TO_SECTION = new Map(SECTIONS.flatMap(s => (s.kinds || []).map(k => [k, s.id])));
export const sectionOf = item => KIND_TO_SECTION.get(item?.kind) || 'other';

export const STAGES = ['novice', 'early', 'mid', 'late', 'endgame'];
export const RARITIES = ['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY', 'MYTHIC', 'DIVINE', 'SPECIAL', 'VERY_SPECIAL'];
const rarityOf = r => { const x = String(r || 'COMMON').toUpperCase().replace(/\s+/g, '_'); return x === 'SUPREME' ? 'DIVINE' : x; };
const rank = r => { const i = RARITIES.indexOf(rarityOf(r)); return i < 0 ? 0 : i; };
const PATH_KINDS = ['weapon', 'armor', 'accessory', 'pet', 'tool'];
const META_BRANCHES = new Set(['accessories', 'pets', 'minions']);
/** Ветки игры у вещи: без служебных веток графа; если других нет — «Разное» */
const gameBranches = c => { const b = (c.labels?.branch || []).filter(x => !META_BRANCHES.has(x)); return b.length ? b : ['misc']; };
/** Юнит пути: питомец — без редкости (BEE;3 → BEE), броня — комплект, остальное — сама вещь */
const unitOf = c => (c.kind === 'pet' ? 'pet:' + String(c.id).split(';')[0] : c.kind === 'armor' && c.set ? 'set:' + c.set : c.id);
const SLOT_ORDER = ['CHESTPLATE', 'HELMET', 'LEGGINGS', 'BOOTS'];
const slotRank = c => { const i = SLOT_ORDER.findIndex(x => String(c.category || c.slot || '').toUpperCase().includes(x)); return i < 0 ? 9 : i; };

/** Строка раздела: [id, name, rarity, type, stage, branch[], src kinds[], stat1, stat2] — короткие массивы, раздел «Материалы» — 2 400 строк */
function row(cat, c, statKeys) {
  const L = c.labels || {};
  const src = [...new Set((c.sources || []).map(s => cat.sources?.[s]?.kind).filter(Boolean))];
  return [c.id, strip(c.name) || c.id, rarityOf(c.rarity), c.category || c.kind || null, L.stage?.from || null, gameBranches(c), src,
    ...statKeys.map(k => c.stats?.[k] || 0)];
}

/** Раздел предметов: { id, stats: ['damage','strength'], cols, rows } — фильтры и сортировка на сайте */
export function itemSection(cat, id) {
  const sec = SECTIONS.find(s => s.id === id);
  if (!sec) return null;
  const rows = Object.values(cat.items || {}).filter(c => sectionOf(c) === id).map(c => row(cat, c, sec.stats));
  rows.sort((a, b) => (STAGES.indexOf(a[4]) + 1 || 9) - (STAGES.indexOf(b[4]) + 1 || 9) || rank(a[2]) - rank(b[2]) || a[1].localeCompare(b[1]));
  return { id, stats: sec.stats, cols: ['id', 'name', 'rarity', 'type', 'stage', 'branch', 'sources', ...sec.stats], rows };
}

// путь: вид → ветка → этап → юниты { rep, ids }. Одна вещь в пути — один «юнит»: питомец один на все редкости
// (этап — самой ранней), броня — комплект целиком. Ветка 'all' — все ветки сразу; служебные ветки графа
// (accessories, pets, minions) — не ветки игры: без другой ветки вещь в «Разном».
function pathGroups(items, k) {
  const S = s => STAGES.indexOf(s);
  const units = new Map();
  for (const c of items) {
    if (sectionOf(c) !== k || !(c.sources || []).length || S(c.labels?.stage?.from) < 0) continue;
    const key = unitOf(c);
    (units.get(key) || units.set(key, []).get(key)).push(c);
  }
  const out = {};
  for (const list of units.values()) {
    const byBranch = new Map();
    for (const c of list) for (const b of ['all', ...gameBranches(c)]) (byBranch.get(b) || byBranch.set(b, []).get(b)).push(c);
    for (const [b, cs] of byBranch) {
      const rep = cs.reduce((x, y) => (S(y.labels.stage.from) < S(x.labels.stage.from) || (S(y.labels.stage.from) === S(x.labels.stage.from) && slotRank(y) < slotRank(x)) ? y : x));
      ((out[b] ||= Object.fromEntries(STAGES.map(s => [s, []])))[rep.labels.stage.from]).push({ rep, ids: cs.map(c => c.id) });
    }
  }
  return out;
}

/**
 * Юниты пути одного вида для отметок «есть»: ветка → этап → [[id вещей юнита]] (питомец — все редкости, броня — все части).
 * Отдельно от главной: нужно только вошедшим игрокам.
 */
export function pathUnits(cat, kind) {
  if (!PATH_KINDS.includes(kind)) return null;
  const g = pathGroups(Object.values(cat.items || {}), kind);
  return Object.fromEntries(Object.entries(g).map(([b, st]) => [b, Object.fromEntries(STAGES.map(s => [s, st[s].map(u => u.ids)]))]));
}

/** Главная вики: число вещей по разделам, мир (мобы, NPC, острова), «Путь по этапам» по виду и ветке */
export function wikiHome(cat, { perStage = 8 } = {}) {
  const items = Object.values(cat.items || {});
  const sections = SECTIONS.map(s => ({ id: s.id, count: items.filter(c => sectionOf(c) === s.id).length }));
  const nodes = Object.values(cat.nodes || {});
  const world = { mobs: nodes.filter(n => n.kind === 'mob').length, npcs: nodes.filter(n => n.kind === 'npc').length, islands: nodes.filter(n => n.kind === 'island' && n.id !== 'island:dynamic').length };
  // путь: вид → ветка → этап → { count, items: лучшие по редкости, с известным способом получения }.
  // Одна вещь в пути — один «юнит»: питомец один на все редкости (этап — самой ранней), броня — комплект целиком.
  // Ветка 'all' — все ветки сразу; служебные ветки графа (accessories, pets, minions) — не ветки игры: без другой ветки вещь в «Разном».
  const path = {};
  for (const k of PATH_KINDS) {
    path[k] = {};
    for (const [b, st] of Object.entries(pathGroups(items, k))) path[k][b] = Object.fromEntries(STAGES.map(s => [s, {
      count: st[s].length,
      items: st[s].map(u => u.rep).sort((x, y) => rank(y.rarity) - rank(x.rarity) || (y.stats?.damage || 0) - (x.stats?.damage || 0) || x.name.localeCompare(y.name))
        .slice(0, perStage).map(c => ({ id: c.id, name: strip(c.name), rarity: rarityOf(c.rarity) })),
    }]));
  }
  return { sections, world, path, stages: STAGES, rarities: RARITIES };
}
