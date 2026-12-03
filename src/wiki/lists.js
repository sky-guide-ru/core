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

/** Строка раздела: [id, name, rarity, type, stage, branch[], src kinds[], stat1, stat2] — короткие массивы, раздел «Материалы» — 2 400 строк */
function row(cat, c, statKeys) {
  const L = c.labels || {};
  const src = [...new Set((c.sources || []).map(s => cat.sources?.[s]?.kind).filter(Boolean))];
  return [c.id, strip(c.name) || c.id, rarityOf(c.rarity), c.category || c.kind || null, L.stage?.from || null, L.branch || [], src,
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

/** Главная вики: число вещей по разделам, мир (мобы, NPC, острова), «Путь по этапам» по виду и ветке */
export function wikiHome(cat, { perStage = 8 } = {}) {
  const items = Object.values(cat.items || {});
  const sections = SECTIONS.map(s => ({ id: s.id, count: items.filter(c => sectionOf(c) === s.id).length }));
  const nodes = Object.values(cat.nodes || {});
  const world = { mobs: nodes.filter(n => n.kind === 'mob').length, npcs: nodes.filter(n => n.kind === 'npc').length, islands: nodes.filter(n => n.kind === 'island' && n.island !== 'dynamic').length };
  // путь: вид → ветка → этап → { count, items: лучшие по редкости, с известным способом получения }
  const path = {};
  for (const k of PATH_KINDS) {
    path[k] = {};
    for (const c of items) {
      if (sectionOf(c) !== k || !(c.sources || []).length) continue;
      const st = c.labels?.stage?.from; if (!STAGES.includes(st)) continue;
      for (const b of c.labels?.branch || []) {
        const p = (path[k][b] ||= Object.fromEntries(STAGES.map(s => [s, { count: 0, items: [] }])));
        p[st].count++; p[st].items.push(c);
      }
    }
    for (const b of Object.keys(path[k])) for (const s of STAGES) {
      const p = path[k][b][s];
      p.items = p.items.sort((x, y) => rank(y.rarity) - rank(x.rarity) || (y.stats?.damage || 0) - (x.stats?.damage || 0) || x.name.localeCompare(y.name))
        .slice(0, perStage).map(c => ({ id: c.id, name: strip(c.name), rarity: rarityOf(c.rarity) }));
    }
  }
  return { sections, world, path, stages: STAGES, rarities: RARITIES };
}
