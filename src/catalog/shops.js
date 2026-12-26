// Когда NPC торгует и что нужно покупателю, кроме цены: этого нет в базе NEU. Данные — data/npc-facts.json (сам NPC) и
// data/shop-facts.json (одна вещь у NPC). Читают сборка справочника (build.js), «Как получить» и страница «Аксессуары».
import fs from 'node:fs';

const read = f => JSON.parse(fs.readFileSync(new URL(`./data/${f}.json`, import.meta.url), 'utf8'));
const NPC = read('npc-facts'), SHOP = read('shop-facts');
const FLOORS = new Map(read('progress-facts').requires.filter(r => /^floor:/.test(r.to)).map(r => [r.to, r.needs]));

/**
 * @param {string|null} id вещь (id базы NEU); null — условия самого NPC
 * @param {string} npc NPC (id базы NEU)
 * @param {object} [node] нода NPC в справочнике: событие из неё главнее фактов (правка владельца)
 * @returns {{ event?: string, condition?: string|null, around?: number, req?: string, reqNode?: string }}
 *   event — событие, вне которого NPC этого не продаёт (id справочника: eventName в modes.js, даты — eventWindow в calendar/events.js);
 *   around — сколько часов до и после события NPC ещё на месте; req — что нужно покупателю, reqNode — то же узлом графа
 */
export function offerTerms(id, npc, node = null) {
  const facts = NPC[npc] || {}, n = node?.event && node.event !== facts.event ? { event: node.event } : facts;
  const s = SHOP[`${id}|${npc}`] || {}, at = s.event ? s : n;
  return {
    ...(at.event ? { event: at.event, condition: at.condition || null, around: at.aroundHours || 0 } : {}),
    ...(s.req ? { req: s.req } : {}), ...(s.reqNode ? { reqNode: s.reqNode } : {}),
  };
}

/** Событие, вне которого NPC не зовут на Stranded через Island NPCs: Einary — только в Season of Jerry, хотя в Jerry's Workshop стоит весь декабрь */
export const strandedEvent = npc => NPC[npc]?.strandedEvent || null;

/**
 * Цена вещи у NPC по списку: где NEU записал её со скидкой или не с теми вещами — из shop-facts.json (coins, inputs), как и в сборке справочника.
 * @param {{ id: string, count: number }[]} cost цена из рецепта NEU, монеты — SKYBLOCK_COIN
 */
export function shopCost(id, npc, cost) {
  const f = SHOP[`${id}|${npc}`];
  if (!f || (f.coins == null && !f.inputs)) return cost;
  const coin = x => x.id === 'SKYBLOCK_COIN', coins = f.coins ?? cost.filter(coin).reduce((n, x) => n + x.count, 0);
  return [...(coins ? [{ id: 'SKYBLOCK_COIN', count: coins }] : []), ...(f.inputs || cost.filter(x => !coin(x))).map(x => ({ ...x }))];
}

/**
 * Замок floor:F5 («этаж открыт») требованиями в формате Hypixel — их проверяет calc/item-access.js: Catacombs 14 и пройденный F4.
 * Другие узлы и этаж без фактов — пустой список.
 */
export const floorReqs = node => (FLOORS.get(node) || []).flatMap(need => {
  const [kind, n] = String(need).split(':');
  if (kind === 'catacombs') return [{ type: 'DUNGEON_SKILL', dungeon_type: 'CATACOMBS', level: Number(n) }];
  return kind === 'floor' ? [{ type: 'DUNGEON_TIER', dungeon_type: n[0] === 'M' ? 'MASTER_CATACOMBS' : 'CATACOMBS', tier: Number(n.slice(1)) }] : [];
});
