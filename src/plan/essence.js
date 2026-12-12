// Essence как цели графа: по одной цели на тип — «магазин перков этого типа»; источники — цели веток, где тип падает.
// Источники и NPC магазинов — вики hypixelskyblock.minecraft.wiki, Essence и страницы типов (сверено 12.12.2026). Перки и цены — stash/data/essenceshops.json.
import SHOPS from '../stash/data/essenceshops.json' with { type: 'json' };

const BY = 'Claude, 12.12.2026 (Essence и перки; на согласование)';
const W = 'вики hypixelskyblock.minecraft.wiki, Essence';
// type → { ru, shop (NPC и место), from (цели-источники), stage }
export const ESSENCE = {
  UNDEAD: { ru: 'Undead', stage: 'early', shop: 'Malik у входа в Catacombs и в Dungeon Hub', from: ['floor:F0'], how: 'сундуки наград и мобы Catacombs, с любого этажа' },
  WITHER: { ru: 'Wither', stage: 'mid', shop: 'Malik у входа в Catacombs и в Dungeon Hub', from: ['floor:F0'], how: 'сундуки наград, секреты и мобы Catacombs' },
  SPIDER: { ru: 'Spider', stage: 'mid', shop: "Spider Tamer в Arachne's Sanctuary", from: ['floor:F0'], how: "Arachne's Burrow, секретные сундуки Catacombs" },
  ICE: { ru: 'Ice', stage: 'mid', shop: 'Frozen Alex у Jerry Pond', from: ['floor:F0'], how: "секретные сундуки Catacombs, рыбалка и мобы в Jerry's Workshop (зимнее событие)" },
  DRAGON: { ru: 'Dragon', stage: 'late', shop: 'Tyzzo в Void Slate (The End)', from: ['ms:dragons-end', 'floor:F0'], how: 'жертвы на Draconic Altar в The End и Catacombs' },
  GOLD: { ru: 'Gold', stage: 'mid', shop: 'Marigold в Royal Mines', from: ['ms:mining-hollows', 'floor:F0'], how: 'сундуки Crystal Hollows, Crystal Nucleus, секретные сундуки Catacombs' },
  DIAMOND: { ru: 'Diamond', stage: 'mid', shop: 'Gemma в Crystal Nucleus', from: ['ms:mining-hollows', 'floor:F0'], how: 'сундуки Crystal Hollows, Crystal Nucleus, секретные сундуки Catacombs' },
  CRIMSON: { ru: 'Crimson', stage: 'mid', shop: 'Vulcan в Forgotten Skull и в Dungeon Hub', from: ['kuudra:basic'], how: 'сундуки Kuudra и мобы Crimson Isle' },
  FOREST: { ru: 'Forest', stage: 'mid', shop: 'Rosemary в Murkwater Outpost (Galatea)', from: ['ms:hunting-galatea'], how: 'Tree Gifts и Starlyn Contest на Galatea' },
  FOSSIL: { ru: 'Fossil', stage: 'late', shop: 'Researcher Beryl в Dwarven Base Camp', from: ['ms:mining-glacite'], how: 'Fossil Excavator и ископаемые в Glacite Mineshafts' },
};
export const essenceId = type => `ms:essence-${type.toLowerCase()}`;

export function essenceGoals() {
  const milestones = {}, opens = [], sources = [];
  for (const [type, e] of Object.entries(ESSENCE)) {
    const id = essenceId(type);
    const perks = Object.keys(SHOPS[`ESSENCE_${type}`] || {});
    milestones[id] = {
      title: `Essence ${e.ru}: перки`, titleEn: `${e.ru} Essence: shop perks`, branch: 'essence', stage: e.stage,
      check: { essencePerks: perks }, icon: `ESSENCE_${type}`, note: `${W}: магазин — ${e.shop}; где берётся — ${e.how}. Покупка на Bazaar с Catacombs 20 (кроме Forest и Fossil)`,
    };
    for (const from of e.from) sources.push({ from, to: id, kind: 'essence', via: type, src: `${W}, ${type}` });
  }
  return { milestones, opens, sources, BY };
}
