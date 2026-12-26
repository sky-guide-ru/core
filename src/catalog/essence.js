// Essence из справочника: перки магазинов (узлы essence:*) и стоимость звёзд (карточки предметов).
// Раньше то же читалось из NEU constants (essenceshops.json, essencecosts.json) и копии stash/data/essenceshops.json
// (удалена): это был второй граф того же. Перки и цены NEU попадают в узлы при сборке (catalog/nodes/upgrades.js),
// звёзды — из upgrade_costs Hypixel (card.stars).
import ESSENCE_FACTS from './data/essence-facts.json' with { type: 'json' };

const nodesOf = cat => (cat?.nodes instanceof Map ? [...cat.nodes.values()] : Object.values(cat?.nodes || {}));
const memo = new WeakMap();
const nodeMemo = new WeakMap();
const essenceNodes = cat => {
  if (!nodeMemo.has(cat)) nodeMemo.set(cat, new Map(nodesOf(cat).filter(n => n.kind === 'essence').map(n => [n.id, n])));
  return nodeMemo.get(cat);
};

/** Магазины перков: { ESSENCE_WITHER: { perkId: { name, costs: [..], each? — сколько даёт каждый уровень, levels? — сколько всего на каждом, pct? — это проценты } } } */
export function essenceShops(cat) {
  if (!cat?.nodes) return {};
  if (memo.has(cat)) return memo.get(cat);
  const out = {};
  for (const n of essenceNodes(cat).values()) if (n.shop) out[n.item] = Object.fromEntries(n.shop.map(({ id, ...p }) => [id, p]));
  memo.set(cat, out);
  return out;
}

/** Узел Essence по типу ('WITHER'): { item, title, area, shopText, shopNpc, shop } или null */
export function essenceNode(cat, type) {
  return cat?.nodes ? essenceNodes(cat).get(`essence:${type}`) || null : null;
}

/** Стоимость звёзд предмета: { type: 'WITHER', 1: 10, 2: 20, ... } или null. STARRED_X читается как X. */
export function essenceStarCosts(cat, id) {
  const card = cat?.items?.[id] || cat?.items?.[String(id).replace(/^STARRED_/, '')];
  if (!card?.stars?.length) return null;
  let type = null;
  const out = {};
  card.stars.forEach((step, i) => {
    const e = (step || []).find(x => x.essence);
    if (!e) return;
    type ||= String(e.essence).toUpperCase();
    out[i + 1] = e.amount;
  });
  return type ? { type, ...out } : null;
}

const usingMemo = new WeakMap();
/** Сколько вещей справочника получают звёзды за Essence этого типа ('WITHER') */
export function essenceItemCount(cat, type) {
  if (!cat?.items) return 0;
  let m = usingMemo.get(cat);
  if (!m) {
    m = {};
    for (const id of Object.keys(cat.items)) { const t = essenceStarCosts(cat, id)?.type; if (t) m[t] = (m[t] || 0) + 1; }
    usingMemo.set(cat, m);
  }
  return m[type] || 0;
}

/** С какого уровня Catacombs Essence этого типа ('DRAGON') можно купить на Bazaar; 0 — требования нет */
export const essenceBuyCata = type => ESSENCE_FACTS[String(type).toUpperCase()]?.bazaarCata || 0;
