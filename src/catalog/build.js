// Сборка справочника: Hypixel + NEU + SkyHanni → карточки вещей, служебные узлы (мобы, NPC, уровни, острова…) и рёбра графа.
// Чистая функция: сеть и расписание — в api. Ручные данные — catalog/manual (позже), id-соответствия — data/id-aliases.json.
import { makeCard, armorSets } from './card.js';
import { neuSources, isPseudo } from './sources/neu.js';
import { skyhanniData } from './sources/skyhanni.js';
import { createResolver, nameIndex } from './ids.js';
import { skillNodes, collectionNodes, slayerNodes, dungeonNodes, treeNodes } from './nodes/progress.js';
import { worldNodes } from './nodes/world.js';
import { upgradeNodes } from './nodes/upgrades.js';
import { timeNodes } from './nodes/time.js';
import { coverage } from './coverage.js';
import { applyLabels } from './labels.js';

export const SCHEMA = 1;
/** Источники, которые не требуют рынка: с ними вещь доступна в Ironman */

/**
 * @param {{
 *   hypixel?: { items?: object[], skills?: object, collections?: object, election?: object, bingo?: object, lastUpdated?: number },
 *   neu?: { items: Map<string, object>, constants?: object, commit?: string },
 *   skyhanni?: { constants?: object, islandGraphs?: object, commit?: string },
 *   prev?: object|null,          // прошлая сборка (для отчёта «что изменилось»)
 *   now?: number,
 * }} input
 */
export function buildCatalog({ hypixel = {}, neu = { items: new Map() }, skyhanni = {}, prev = null, now = Date.now(), manual } = {}) {
  const hyItems = new Map((hypixel.items || []).filter(h => h?.id).map(h => [h.id, h]));
  const neuItems = neu.items instanceof Map ? neu.items : new Map((neu.items || []).map(i => [i.id, i]));
  const constants = neu.constants || {};

  // 1. Карточки: все вещи Hypixel и все «настоящие» вещи NEU (без мобов и NPC)
  const cards = new Map();
  const ids = new Set([...hyItems.keys(), ...[...neuItems.values()].filter(i => !isPseudo(i)).map(i => i.id)]);
  for (const id of ids) cards.set(id, makeCard(id, hyItems.get(id) || null, neuItems.get(id) || null));
  const resolve = createResolver(cards);
  const names = nameIndex(cards.values());

  // 2. Источники
  const { sources: neuSrc, mobs, npcs } = neuSources(neuItems);
  const sh = skyhanniData(skyhanni, resolve, mobs);
  const sources = [], orphanSources = [], skipped = { fishing: 0, duplicate: 0 };
  const counter = new Map();
  // Рыбалка SkyHanni — список трекера прибыли, а не улова: сжатые ENCHANTED_* поймать нельзя,
  // а дроп морских существ уже есть в NEU как drop. Оставляем только то, что ловится само.
  const seaDrop = new Set(neuSrc.filter(s => s.kind === 'drop' && (mobs.get(s.by)?.fishing || /_SC$/.test(s.by))).map(s => resolve(s.output) || s.output));
  const fishingOk = s => s.kind !== 'fishing' || s.category === 'Trophy Fish' || !(/^ENCHANTED_/.test(s.output) || seaDrop.has(s.output));
  // Одинаковые записи (NEU иногда повторяет моба или рецепт) — одна
  const seenSrc = new Set();
  const sameKey = s => JSON.stringify([s.kind, s.output, s.by, s.count, s.chance, s.coins, s.where, (s.inputs || []).map(i => `${i.id}x${i.count}`).sort()]);
  for (const s of [...neuSrc, ...sh.sources]) {
    if (!fishingOk(s)) { skipped.fishing++; continue; }
    const sk = sameKey(s);
    if (seenSrc.has(sk)) { skipped.duplicate++; continue; }
    seenSrc.add(sk);
    const out = resolve(s.output);
    if (!out) { orphanSources.push(s); continue; }
    s.output = out;
    const base = `${s.kind}:${out}`;
    const n = (counter.get(base) || 0) + 1;
    counter.set(base, n);
    s.id = n > 1 ? `${base}#${n}` : base;
    sources.push(s);
    cards.get(out).sources.push(s.id);
  }

  // 3. Рёбра из источников и полей карточек
  const edges = [];
  const E = (from, to, type, extra) => edges.push({ from, to, type, ...extra });
  for (const s of sources) {
    const to = `item:${s.output}`;
    if (s.kind === 'craft' || s.kind === 'forge' || s.kind === 'anvil') for (const i of s.inputs) E(`item:${resolve(i.id) || i.id}`, to, 'ingredient_of', { via: s.id, count: i.count });
    else if (s.kind === 'npc_shop' || s.kind === 'trade') E(`npc:${s.by}`, to, 'sells', { via: s.id, coins: s.coins || 0, cost: s.inputs });
    else if (s.kind === 'drop') E(`mob:${s.by}`, to, 'drops', { via: s.id, chance: s.chance });
    else if (s.kind === 'kat') E(`item:${s.inputs[0]?.id}`, to, 'upgrades_to', { via: s.id });
    else if (s.kind === 'fishing') E(`fishing:${s.where}`, to, 'catches', { via: s.id, condition: s.condition || undefined });
  }
  for (const c of cards.values()) {
    const item = `item:${c.id}`;
    for (const r of c.requires || []) {
      if (r.any) for (const a of r.any) E(a.node, item, 'requires', { any: true });
      else if (r.node) E(r.node, item, 'requires');
    }
    if (c.prestige?.to) E(item, `item:${c.prestige.to}`, 'upgrades_to', { via: 'prestige' });
    for (const s of c.salvage || []) if (s.essence) E(item, `essence:${s.essence}`, 'salvages_to', { amount: s.amount });
    // «не продавать» — soulbound. Ironman/Stranded/Bingo — режим профиля, фильтр в modes.js
    if (c.flags?.soulbound) c.noSell = 'soulbound';
  }
  const sets = armorSets(cards);
  const setNodes = [];
  for (const [set, parts] of sets) {
    setNodes.push({ id: `set:${set}`, kind: 'armor_set', title: cards.get(parts[0]).name?.replace(/\s+(Helmet|Chestplate|Leggings|Boots)$/i, '') || set, parts, bonus: parts.map(p => cards.get(p).setBonus).find(Boolean) || null });
    for (const p of parts) { cards.get(p).set = set; E(`item:${p}`, `set:${set}`, 'part_of'); }
  }

  // 4. Остальные узлы по группам
  const mobNodes = [...mobs.values()].map(m => ({ ...m, id: `mob:${m.id}`, kind: m.fishing ? 'sea_creature' : 'mob', title: m.name }));
  const fishingWhere = [...new Set(sh.sources.map(s => s.where))].map(w => ({ id: `fishing:${w}`, kind: 'fishing_spot', title: w }));
  const groups = [
    skillNodes(hypixel.skills, names), collectionNodes(hypixel.collections, names),
    slayerNodes(constants.leveling, mobs), dungeonNodes(constants.leveling, mobs), treeNodes(constants.leveling, constants.garden),
    worldNodes(constants.islands, npcs, sh.pois), upgradeNodes(constants, cards),
    timeNodes({ election: hypixel.election, bingo: hypixel.bingo, events: skyhanni.constants?.Events }),
  ];
  const nodes = new Map();
  for (const n of [...mobNodes, ...fishingWhere, ...setNodes, ...groups.flatMap(g => g.nodes)]) if (!nodes.has(n.id)) nodes.set(n.id, n);
  for (const [island, list] of Object.entries(constants.fairy_souls || {})) {
    if (!Array.isArray(list)) continue;
    nodes.set(`fairy_souls:${island}`, { id: `fairy_souls:${island}`, kind: 'fairy_souls', island, count: list.length, title: `Fairy Souls: ${island}` });
    E(`fairy_souls:${island}`, `island:${island}`, 'located_in');
  }
  for (const g of groups) edges.push(...g.edges);

  // 5. Узлы, на которые есть ссылки, но нет своих данных (репутация, Trophy Fishing…) — создаём заглушки
  const stubs = new Set();
  for (const e of edges) for (const id of [e.from, e.to]) {
    if (!id || id.startsWith('item:') || nodes.has(id)) continue;
    const kind = id.split(':')[0];
    nodes.set(id, { id, kind, title: id.split(':').slice(1).join(' '), stub: true });
    stubs.add(id);
  }

  // 6. Ярлыки правилами (ветка, этап, роль, что открывает, Ironman) + ручные поверх
  const labels = applyLabels(cards, edges, Object.fromEntries(nodes), manual);

  const catalog = {
    schema: SCHEMA,
    version: new Date(now).toISOString().slice(0, 10).replace(/-/g, '') + '-' + String(now).slice(-6),
    builtAt: now,
    inputs: { hypixel: hypixel.lastUpdated || null, neu: neu.commit || null, skyhanni: skyhanni.commit || null, neuItems: neuItems.size, hypixelItems: hyItems.size },
    attribution: ['NotEnoughUpdates-REPO (MIT, © Moulberry)', 'SkyHanni-REPO (MIT, © SkyHanni contributors)', 'Hypixel Public API resources'],
    items: Object.fromEntries(cards),
    sources: Object.fromEntries(sources.map(s => [s.id, s])),
    nodes: Object.fromEntries(nodes),
    edges,
    navigation: sh.navigation,
  };
  catalog.report = coverage(catalog, { hypixel, skyhanni, unresolved: sh.unresolved, orphanSources, stubs, skipped, prev, labels });
  return catalog;
}
