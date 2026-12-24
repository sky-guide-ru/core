// Essence как цели графа: по одной цели на тип — «магазин перков этого типа». Перки и цены — справочник (catalog/essence.js, узлы essence:*),
// откуда Essence берётся — рёбра справочника (источники предмета ESSENCE_<TYPE>), своих списков здесь нет.
import { essenceShops, essenceNode } from '../catalog/essence.js';
import { getCatalog } from './catalog-link.js';
import { tx } from '../../i18n/msg.js';

const BY = 'Claude, 12.12.2026 (Essence и перки; на согласование)';
const NAME = { UNDEAD: 'Undead', WITHER: 'Wither', SPIDER: 'Spider', ICE: 'Ice', DRAGON: 'Dragon', GOLD: 'Gold', DIAMOND: 'Diamond', CRIMSON: 'Crimson', FOREST: 'Forest', FOSSIL: 'Fossil' };
export const essenceId = type => `item:ESSENCE_${type}`;

export function essenceGoals() {
  const milestones = {};
  const SHOPS = essenceShops(getCatalog());
  for (const type of Object.keys(NAME)) {
    const perks = Object.keys(SHOPS[`ESSENCE_${type}`] || {});
    milestones[essenceId(type)] = {
      title: tx`Essence ${NAME[type]}: перки`, titleEn: `${NAME[type]} Essence: shop perks`, branch: 'essence', stage: 'mid',
      check: { essencePerks: perks }, item: `ESSENCE_${type}`, icon: `ESSENCE_${type}`,
      // перки покупают у NPC магазина: режим, который к нему не пускает (Stranded), цель не получает
      place: essenceNode(getCatalog(), type)?.shopNpc ? `npc:${essenceNode(getCatalog(), type).shopNpc}` : null,
      why: essenceNode(getCatalog(), type)?.shopText ? tx`Перки за Essence дают постоянные бонусы. Магазин: ${essenceNode(getCatalog(), type).shopText}` : 'Перки за Essence дают постоянные бонусы.',
    };
  }
  return { milestones, opens: [], sources: [], BY };
}
