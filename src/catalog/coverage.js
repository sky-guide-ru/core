// Отчёт о покрытии справочника: сколько вещей, чем заполнены поля, у кого нет источника, что нового в сырых данных,
// что изменилось с прошлой сборки. Показывается владельцу на странице «Владельцу». Чистая функция.
import { KNOWN_KEYS } from './sources/hypixel.js';
import { researchReport } from './research.js';

/** Поля карточки, по которым считаем заполненность */
export const FIELDS = ['name', 'rarity', 'category', 'slot', 'stats', 'tieredStats', 'requires', 'gemSlots', 'stars', 'abilities', 'setBonus',
  'gameStage', 'museum', 'npcSell', 'obtainment', 'wiki', 'sources'];
/** Файлы SkyHanni, которые справочник уже читает */
export const SKYHANNI_USED = new Set(['FishingProfitItems', 'TrophyFish', 'SeaCreatures', 'Events']);

const count = (arr, f) => { const m = {}; for (const x of arr) { const k = f(x); if (k != null) m[k] = (m[k] || 0) + 1; } return m; };
const sortObj = o => Object.fromEntries(Object.entries(o).sort((a, b) => b[1] - a[1]));

/**
 * @param {object} cat  собранный справочник (без report)
 * @param {{ hypixel?: object, skyhanni?: object, unresolved?: object[], orphanSources?: object[], stubs?: Set<string>, prev?: object|null }} ctx
 */
export function coverage(cat, { hypixel = {}, skyhanni = {}, unresolved = [], orphanSources = [], stubs = new Set(), skipped = null, prev = null, labels = null } = {}) {
  const items = Object.values(cat.items);
  const filled = {};
  for (const f of FIELDS) {
    const has = items.filter(c => { const v = c[f]; return v != null && !(Array.isArray(v) && !v.length) && !(typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length); });
    filled[f] = { n: has.length, pct: items.length ? Math.round(1000 * has.length / items.length) / 10 : 0, from: count(has, c => c.from?.[f] || (f === 'sources' ? 'mixed' : 'derived')) };
  }
  const noSource = items.filter(c => !c.sources.length);
  const noSourceNoText = noSource.filter(c => !c.obtainment && !c.riftObtainment);
  const sourceKinds = count(Object.values(cat.sources), s => s.kind);

  // Новые ключи Hypixel, которых карточка не знает
  const newKeys = {};
  for (const h of hypixel.items || []) for (const k of Object.keys(h)) if (!KNOWN_KEYS.has(k)) newKeys[k] = (newKeys[k] || 0) + 1;
  // Файлы SkyHanni, которые ещё не используются
  const shUnused = Object.keys(skyhanni.constants || {}).filter(k => !SKYHANNI_USED.has(k)).sort();

  // Что изменилось с прошлой сборки
  let diff = null;
  if (prev?.items) {
    const before = new Set(Object.keys(prev.items)), now = new Set(Object.keys(cat.items));
    const added = [...now].filter(id => !before.has(id));
    const removed = [...before].filter(id => !now.has(id));
    const changed = [];
    for (const id of now) {
      if (!before.has(id)) continue;
      const a = prev.items[id], b = cat.items[id];
      const fields = ['stats', 'rarity', 'requires', 'sources', 'gemSlots', 'stars'].filter(f => JSON.stringify(a[f] ?? null) !== JSON.stringify(b[f] ?? null));
      if (fields.length) changed.push({ id, fields });
    }
    diff = { from: prev.version, added: added.slice(0, 300), addedCount: added.length, removed: removed.slice(0, 300), removedCount: removed.length, changed: changed.slice(0, 300), changedCount: changed.length };
  }

  return {
    version: cat.version, builtAt: cat.builtAt, inputs: cat.inputs,
    totals: {
      items: items.length,
      inBoth: items.filter(c => c.in.length === 2).length,
      onlyHypixel: items.filter(c => c.in.length === 1 && c.in[0] === 'hypixel').length,
      onlyNeu: items.filter(c => c.in.length === 1 && c.in[0] === 'neu').length,
      sources: Object.keys(cat.sources).length, nodes: Object.keys(cat.nodes).length, edges: cat.edges.length,
    },
    fields: filled,
    modResearch: researchReport(items),
    sourceKinds: sortObj(sourceKinds),
    nodeKinds: sortObj(count(Object.values(cat.nodes), n => n.kind)),
    edgeTypes: sortObj(count(cat.edges, e => e.type)),
    noSource: { count: noSource.length, withoutText: noSourceNoText.length, byReason: sortObj(count(noSource, c => c.noSource || 'unknown')), byKind: sortObj(count(noSourceNoText, c => c.kind)), sample: noSourceNoText.slice(0, 200).map(c => ({ id: c.id, name: c.name || c.id, kind: c.kind })) },
    unresolved: { count: unresolved.length, list: unresolved.slice(0, 300) },
    skippedSources: skipped,
    orphanSources: { count: orphanSources.length, sample: orphanSources.slice(0, 50).map(s => ({ kind: s.kind, output: s.output, by: s.by || null })) },
    stubs: { count: stubs.size, byKind: sortObj(count([...stubs], id => id.split(':')[0])) },
    newHypixelKeys: sortObj(newKeys),
    skyhanniUnused: shUnused,
    labels,
    diff,
  };
}
