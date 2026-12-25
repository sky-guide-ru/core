// Слоты Accessory Bag у игрока: что видно в профиле и чего в нём нет. Числа — catalog/accessory-bag.js.
import { ACCESSORY_BAG as BAG, jacobusCost } from '../catalog/accessory-bag.js';
import { collTier } from '../collections/index.js';
import { attrLevel } from './attributes.js';

/**
 * @param {object} m участник (parse/profile.js)
 * @returns {{ used: number, known: number, max: number, bought: number, shard: number, red: { tier: number, slots: number, seen?: boolean, amount?: number } | null, next: { slots: number, cost: number } | null }}
 *   used — занято сейчас; known — слотов точно не меньше; max — больше быть не может: Elizabeth и Redstone Miner в профиле не видны (закрыт API коллекций — ещё и Redstone);
 *   bought — покупок у Jacobus; next — следующая покупка
 */
export function bagSlots(m) {
  const coll = collTier(m || {}, 'REDSTONE');
  const row = coll && BAG.redstone.filter(t => coll.tier >= t[0]).at(-1);
  const red = coll ? { ...coll, slots: row ? row[2] : 0 } : null;
  const bought = Number(m?.bagUpgrades) || 0;
  const stacks = (m?.extras?.attributes || []).find(a => String(a.id).toUpperCase() === BAG.shard.attribute);
  const shard = stacks ? attrLevel(stacks.n, BAG.shard.rarity).level : 0;
  const seen = BAG.start + (red ? red.slots : 0) + bought * BAG.jacobus.slots + shard;
  const used = (m?.inv?.talismans || []).filter(i => i?.id).length; // занято больше, чем видно, — значит, часть невидимых уже есть
  return {
    used, known: Math.max(used, seen), max: Math.max(used, seen + BAG.elizabeth.slots + BAG.redstoneMiner.slots + (red ? 0 : BAG.redstone.at(-1)[2])), bought, shard, red,
    next: bought < BAG.jacobus.purchases ? { slots: BAG.jacobus.slots, cost: jacobusCost(bought + 1) } : null,
  };
}

/** Цена одного слота при очередной покупке у Jacobus (покупка — сразу два слота); куплено всё — 0 */
export const slotPrice = bought => (bought < BAG.jacobus.purchases ? jacobusCost(bought + 1) / BAG.jacobus.slots : 0);
