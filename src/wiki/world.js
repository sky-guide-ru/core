// Мир в вики: мобы, NPC и острова из графа справочника. Чистые функции; тексты шагов — на сайте по полю kind.
import { strip, nodeOf, itemRef, parseChance, mobInfo, spawnIndex, bestDrop, floorRanges } from './ways.js';
import { summonFor, APPEARS } from './data/spawn.js';

const RAR = ['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY', 'MYTHIC', 'DIVINE', 'SPECIAL', 'VERY_SPECIAL'];
const rank = r => Math.max(0, RAR.indexOf(String(r || '').toUpperCase().replace(/\s+/g, '_')));
const npcName = n => strip(n?.title || n?.id || '').replace(/\s*\((?:Rift )?NPC\)$/, '');
const islandRef = (cat, id) => (id ? { id, name: nodeOf(cat, `island:${id}`)?.title || id } : null);
const ROMAN = /\s+[IVX]+$/;

// индексы по справочнику: считаем один раз на объект справочника
function idx(cat) {
  if (cat._worldIdx) return cat._worldIdx;
  const dropsBy = new Map(), shopBy = new Map(), tradeBy = new Map();
  const push = (m, k, v) => { if (!m.has(k)) m.set(k, []); m.get(k).push(v); };
  for (const s of Object.values(cat.sources || {})) {
    if (s.kind === 'drop' && s.by) push(dropsBy, s.by, s);
    // лут сундука этажа — на странице босса; Master Mode той же вещи не повторяем (шанс — обычного этажа)
    else if (s.kind === 'dungeon_chest' && s.by) push(dropsBy, s.by, s);
    else if (s.kind === 'npc_shop' && s.by) push(shopBy, s.by, s);
    else if (s.kind === 'trade' && s.by) push(tradeBy, s.by, s);
  }
  const nodes = Object.values(cat.nodes || {});
  const v = { dropsBy, shopBy, tradeBy, mobs: nodes.filter(n => n.kind === 'mob'), npcs: nodes.filter(n => n.kind === 'npc'), islands: nodes.filter(n => n.kind === 'island' && n.island !== 'dynamic'), warps: nodes.filter(n => n.kind === 'warp') };
  Object.defineProperty(cat, '_worldIdx', { value: v, enumerable: false });
  return v;
}

function mobType(cat, id) {
  const sp = spawnIndex(cat).get(`mob:${id}`) || [];
  if (sp.some(f => f.startsWith('slayer_boss:'))) return 'slayer';
  if (sp.some(f => f.startsWith('floor:')) || /_BOSS$/.test(id) || summonFor(id)) return 'boss';
  const n = nodeOf(cat, `mob:${id}`);
  if (n?.panorama === 'dungeon') return 'dungeon';
  if (/_MINIBOSS$/.test(id)) return 'miniboss';
  return 'mob';
}

/** Список мобов: [id, name, level, islandId, islandName, drops, type] */
export function mobList(cat) {
  const I = idx(cat);
  return I.mobs.map(n => { const id = n.id.slice(4); const isl = islandRef(cat, n.panorama); return [id, strip(n.name || n.title), n.level ?? null, isl?.id || null, isl?.name || null, (I.dropsBy.get(id) || []).length, mobType(cat, id)]; })
    .sort((a, b) => (b[2] || 0) - (a[2] || 0) || a[1].localeCompare(b[1]));
}

/** Группа дропа по шансу: всегда / часто / редко / почти никогда */
const dropGroup = (c, per) => (c == null ? (per ? 'rare' : 'unknown') : c >= 1 ? 'always' : c >= 0.05 && !per ? 'common' : c >= 0.001 ? 'rare' : 'veryRare');

/** Страница моба */
export function mobPage(id, cat) {
  const n = nodeOf(cat, `mob:${id}`);
  if (!n) return null;
  const I = idx(cat);
  const info = mobInfo(cat, id);
  const sm = summonFor(id), ap = APPEARS[id];
  const base = sm?.group || strip(n.name).replace(ROMAN, '');
  const variants = I.mobs.filter(m => { const nm = strip(m.name || m.title); return nm === base || nm.replace(ROMAN, '') === base || (sm && summonFor(m.id.slice(4))?.group === sm.group); })
    .map(m => ({ id: m.id.slice(4), name: strip(m.name || m.title), level: m.level ?? null })).sort((a, b) => (a.level || 0) - (b.level || 0));
  // лут сундука обычного этажа — раньше Master Mode: одна вещь сундука — одна строка с шансом обычного этажа
  const list = (I.dropsBy.get(id) || []).map(s => ({ s, mm: s.kind === 'dungeon_chest' && /^floor:M/.test(s.where) })).sort((a, b) => a.mm - b.mm);
  const drops = list.map(({ s }) => {
    const p = parseChance(s, cat);
    return { item: itemRef(cat, s.output, s.count), chance: p.chance, per: p.per || null, perName: p.perName || null, text: p.chance == null && !p.per ? (s.chanceText || null) : null, group: dropGroup(p.chance, p.per), _k: s.kind === 'dungeon_chest' ? s.output : null };
  });
  // одна вещь — одна строка (у NEU бывают повторы с разными #n)
  const seen = new Set();
  const uniq = drops.filter(d => { const k = d._k || d.item.id + '|' + d.chance + '|' + d.per; if (seen.has(k)) return false; seen.add(k); return true; })
    .map(({ _k, ...d }) => d)
    .sort((a, b) => (b.chance ?? -1) - (a.chance ?? -1) || rank(b.item.rarity) - rank(a.item.rarity));
  const steps = [];
  if (ap) steps.push({ kind: 'appears', from: ap.from.map(f => ({ id: f, name: strip(nodeOf(cat, `mob:${f}`)?.name || f) })), oneIn: ap.oneIn, place: ap.place || null });
  if (sm) {
    const best = bestDrop(cat, sm.item);
    steps.push({ kind: 'get', item: itemRef(cat, sm.item), from: best?.by ? { id: best.by, name: strip(nodeOf(cat, `mob:${best.by}`)?.name || best.by) } : null, oneIn: best?.by && APPEARS[best.by]?.oneIn || null });
    steps.push({ kind: 'summon', item: itemRef(cat, sm.item), count: sm.count, place: sm.place, shared: !!sm.shared });
    steps.push({ kind: 'random', group: sm.group, of: variants.length });
  }
  if (info.slayer) { const s = nodeOf(cat, `slayer_boss:${info.slayer}`); steps.push({ kind: 'slayer', slayer: s?.slayer || null, tier: s?.tier || null, name: s?.title || null }); }
  if (info.floors.length) steps.push({ kind: 'floor', floors: floorRanges(info.floors) });
  const warps = I.warps.filter(w => w.island === n.panorama).map(w => w.warp);
  return {
    id, name: strip(n.name || n.title), level: n.level ?? null, type: mobType(cat, id), island: info.island,
    reward: { coins: n.coins || 0, combatXp: n.combatXp || 0, xp: n.xp || 0, fishingXp: n.fishingXp || 0 },
    variants: variants.length > 1 ? variants : [], steps, warps,
    drops: uniq, dropGroups: ['always', 'common', 'rare', 'veryRare', 'unknown'].filter(g => uniq.some(d => d.group === g)),
  };
}

/** Список NPC: [id, name, islandId, islandName, shop, trades] */
export function npcList(cat) {
  const I = idx(cat);
  return I.npcs.map(n => { const id = n.id.slice(4); const isl = islandRef(cat, n.island); return [id, npcName(n), isl?.id || null, isl?.name || null, (I.shopBy.get(id) || []).length, (I.tradeBy.get(id) || []).length]; })
    .sort((a, b) => b[4] - a[4] || a[1].localeCompare(b[1]));
}

const SET_PART = /\s+(Helmet|Hat|Cap|Chestplate|Tunic|Leggings|Pants|Boots|Sword|Wand|Bow|Staff)$/;
/** Магазин группами: «Squire Helmet/Chestplate/… /Sword» → набор Squire; одиночки — «Остальное» (group: null) */
function shopGroups(rows) {
  const by = new Map();
  for (const r of rows) { const m = SET_PART.exec(r.item.name); const g = m ? r.item.name.slice(0, m.index) : null; if (!by.has(g)) by.set(g, []); by.get(g).push(r); }
  const out = [], rest = by.get(null) || [];
  for (const [g, list] of by) if (g !== null) { if (list.length >= 2) out.push({ group: g, items: list }); else rest.push(...list); }
  if (rest.length) out.push({ group: null, items: rest });
  return out;
}

/** Страница NPC */
export function npcPage(id, cat) {
  const n = nodeOf(cat, `npc:${id}`);
  if (!n) return null;
  const I = idx(cat);
  const sale = s => ({ item: itemRef(cat, s.output, s.count), coins: s.coins || 0, inputs: (s.inputs || []).map(i => itemRef(cat, i.id, i.count)) });
  const shop = (I.shopBy.get(id) || []).map(sale), trades = (I.tradeBy.get(id) || []).map(sale);
  let warp = null;
  if (n.x != null) for (const w of I.warps.filter(w => w.island === n.island && w.x != null)) {
    const d = Math.hypot(w.x - n.x, w.z - n.z);
    if (!warp || d < warp.dist) warp = { warp: w.warp, dist: Math.round(d) };
  }
  return { id, name: npcName(n), island: islandRef(cat, n.island), pos: n.x != null ? { x: n.x, y: n.y, z: n.z } : null, warp, shop: shopGroups(shop), shopCount: shop.length, trades };
}

/** Список островов: [{ id, name, mobs, npcs, souls, warps }] */
export function islandList(cat) {
  const I = idx(cat);
  return I.islands.map(n => ({ id: n.island, name: n.title, mobs: I.mobs.filter(m => m.panorama === n.island).length, npcs: I.npcs.filter(m => m.island === n.island).length,
    souls: nodeOf(cat, `fairy_souls:${n.island}`)?.count || 0, warps: I.warps.filter(w => w.island === n.island).length }));
}

/** Страница острова */
export function islandPage(id, cat) {
  const n = nodeOf(cat, `island:${id}`);
  if (!n) return null;
  const I = idx(cat);
  const mobs = mobList(cat).filter(m => m[3] === id).map(([mid, name, level, , , drops, type]) => ({ id: mid, name, level, drops, type }));
  const groups = [['slayer', 'slayer'], ['boss', 'boss'], ['miniboss', 'boss'], ['dungeon', 'mob'], ['mob', 'mob']];
  const mobGroups = ['boss', 'slayer', 'mob'].map(g => ({ group: g, mobs: mobs.filter(m => (groups.find(x => x[0] === m.type) || [0, 'mob'])[1] === g).sort((a, b) => (a.level || 0) - (b.level || 0)) })).filter(g => g.mobs.length);
  // главное: самые редкие по редкости вещи с мобов острова, по одной на вещь
  const seen = new Set(), highlights = [];
  for (const m of mobs) for (const s of I.dropsBy.get(m.id) || []) {
    if (seen.has(s.output)) continue; seen.add(s.output);
    const it = itemRef(cat, s.output);
    if (rank(it.rarity) >= 3) highlights.push({ item: it, from: { id: m.id, name: m.name } });
  }
  highlights.sort((a, b) => rank(b.item.rarity) - rank(a.item.rarity) || a.item.name.localeCompare(b.item.name));
  const travel = (cat.edges || []).filter(e => e.type === 'travel' && e.to === `island:${id}`).map(e => ({ from: islandRef(cat, e.from.slice(7)), via: e.via || null, pos: e.x != null ? { x: e.x, y: e.y, z: e.z } : null }));
  return {
    id, name: n.title, requires: n.requires || [], souls: nodeOf(cat, `fairy_souls:${id}`)?.count || 0,
    warps: I.warps.filter(w => w.island === id).map(w => ({ warp: w.warp, pos: w.x != null ? { x: w.x, y: w.y, z: w.z } : null })),
    travel, mobGroups, mobCount: mobs.length,
    npcs: npcList(cat).filter(x => x[2] === id).map(([nid, name, , , shop]) => ({ id: nid, name, shop })),
    highlights: highlights.slice(0, 8),
  };
}
