// Переплавка в печи (обычный Minecraft): в NEU и Hypixel этих рецептов нет, а без них Cactus Green,
// Glass, Stone и жареная еда выглядят вещами «без источника». Пишем как крафт со станцией furnace.
const SMELT = [
  ['COBBLESTONE', 'STONE'], ['SAND', 'GLASS'], ['IRON_ORE', 'IRON_INGOT'], ['GOLD_ORE', 'GOLD_INGOT'],
  ['RAW_FISH', 'COOKED_FISH'], ['RAW_FISH:1', 'COOKED_FISH:1'], ['CLAY_BALL', 'CLAY_BRICK'], ['NETHERRACK', 'NETHER_BRICK_ITEM'],
  ['CACTUS', 'INK_SACK:2'], ['RAW_CHICKEN', 'COOKED_CHICKEN'], ['PORK', 'GRILLED_PORK'], ['RAW_BEEF', 'COOKED_BEEF'],
  ['MUTTON', 'COOKED_MUTTON'], ['RABBIT', 'COOKED_RABBIT'], ['POTATO_ITEM', 'BAKED_POTATO'], ['CLAY', 'HARD_CLAY'], ['LOG', 'COAL:1'],
];

/** @param {Map<string, object>} cards */
export function vanillaSources(cards) {
  return SMELT.filter(([a, b]) => cards.has(a) && cards.has(b))
    .map(([a, b]) => ({ kind: 'craft', station: 'furnace', output: b, count: 1, inputs: [{ id: a, count: 1 }], from: 'vanilla' }));
}
