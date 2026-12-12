// Essence как цели графа: по одной цели на тип — «магазин перков этого типа». Перки и цены — stash/data/essenceshops.json,
// откуда Essence берётся — рёбра справочника (источники предмета ESSENCE_<TYPE>), своих списков здесь нет.
import SHOPS from '../stash/data/essenceshops.json' with { type: 'json' };

const BY = 'Claude, 12.12.2026 (Essence и перки; на согласование)';
const NAME = { UNDEAD: 'Undead', WITHER: 'Wither', SPIDER: 'Spider', ICE: 'Ice', DRAGON: 'Dragon', GOLD: 'Gold', DIAMOND: 'Diamond', CRIMSON: 'Crimson', FOREST: 'Forest', FOSSIL: 'Fossil' };
export const essenceId = type => `ms:essence-${type.toLowerCase()}`;

export function essenceGoals() {
  const milestones = {};
  for (const type of Object.keys(NAME)) {
    const perks = Object.keys(SHOPS[`ESSENCE_${type}`] || {});
    milestones[essenceId(type)] = {
      title: `Essence ${NAME[type]}: перки`, titleEn: `${NAME[type]} Essence: shop perks`, branch: 'essence', stage: 'mid',
      check: { essencePerks: perks }, item: `ESSENCE_${type}`, icon: `ESSENCE_${type}`,
    };
  }
  return { milestones, opens: [], sources: [], BY };
}
