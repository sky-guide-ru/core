// Как появляется моб, если это не видно из графа: призыв предметом или появление вместо другого моба.
// Только факты (вики Hypixel SkyBlock, см. guides/dragons-data.js). Тексты — на сайте, здесь только данные.

/** Мобы, которых призывают предметом: id моба (RegExp) → что и куда класть */
export const SUMMON = [
  { mob: /^(?:UNSTABLE|WISE|STRONG|YOUNG|OLD|PROTECTOR|SUPERIOR)_ENDER_DRAGON_BOSS$/, item: 'SUMMONING_EYE', count: 8, place: "Ender Altar · Dragon's Nest", island: 'combat_3', group: 'Ender Dragon', shared: true },
];

/** Мобы, которые появляются вместо другого моба: кто, с какого моба и примерно один раз из скольких */
export const APPEARS = {
  ZEALOT_SPECIAL_MONSTER: { from: ['ZEALOT_MONSTER', 'ZEALOT_BRUISER_MONSTER'], oneIn: 420, place: "Dragon's Nest", island: 'combat_3' },
};

export const summonFor = mobId => SUMMON.find(s => s.mob.test(mobId)) || null;
