// Magic Find: что его даёт и сколько. Числа — data/feature-facts.json → magicFind (вики и патч 0.27.3, ссылки там же); здесь только чтение.
// Сколько Magic Find у игрока и что взять дальше — calc/magic-find.js. Booster Cookie и Pathfinder — catalog/buffs.js.
import F from './data/feature-facts.json' with { type: 'json' };

/** { cap, combat: [[до уровня, за уровень]], petScore: [[Pet Score, всего]], slayer, looting: [по уровням], potion: [по уровням], attribute, accessories, once, cake } */
const CODEX = F.freeAccessories.codex; // когда Codex станет Mythic и кто его выдаёт — там же, где остальные факты о нём
export const MAGIC_FIND = Object.freeze({ ...F.magicFind,
  accessories: F.magicFind.accessories.map(l => (l.id === CODEX.id ? { ...l, bestiary: CODEX.steps.find(s => s[1] === l.rarity)[0], npc: CODEX.npc } : l)) });

const lineMax = l => l.mf ?? (l.steps ? l.steps.at(-1)[1] : l.rarities.at(-1)[2]);
/** Аксессуары с Magic Find на любых мобах: id → всего с такой вещью (у Pulse Ring — у заряженного до конца) */
export const MF_ACCESSORIES = new Map(MAGIC_FIND.accessories.flatMap(l => (l.steps || [[l.id, lineMax(l)]])));

/** Всё, что даёт Magic Find на любых мобах навсегда, собранное до конца (без баффов на время) */
export const MF_GOAL = Math.round(10 * [
  MAGIC_FIND.combat.reduce((s, [to, each], i, a) => s + (to - (a[i - 1]?.[0] || 0)) * each, 0),
  MAGIC_FIND.petScore.at(-1)[1], MAGIC_FIND.looting.at(-1), MAGIC_FIND.attribute.each * MAGIC_FIND.attribute.levels,
  ...MAGIC_FIND.accessories.map(lineMax), ...MAGIC_FIND.once.map(x => x.mf),
].reduce((s, x) => s + x, 0)) / 10;
