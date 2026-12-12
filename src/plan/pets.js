// Питомцы как цели графа: по одной цели на питомца из лестниц guides/pets.js (data/pets.json собирает scripts/plan-pets.mjs из NEU).
// Родитель — то, из чего питомец реально получается (коллекция для крафта, HotM для Forge, этаж, босс); без источника — старт линейки занятия.
import PETS from './data/pets.json' with { type: 'json' };

const BY = 'Claude, 12.12.2026 (питомцы по этапам; на согласование)';
const BRANCH = { mining: 'mining', farming: 'farming', foraging: 'foraging', fishing: 'fishing', trophy: 'fishing', combat: 'combat', dungeons: 'dungeons', slayers: 'slayers', crimson: 'kuudra' };
const STAGE = { 1: 'early', 2: 'mid', 3: 'endgame' };
// цель, с которой начинается линейка питомцев занятия
const ANCHOR = { mining: 'ms:mining-dwarven', farming: 'ms:farming-garden', foraging: 'ms:skill-foraging-12', fishing: 'ms:skill-fishing-10', trophy: 'ms:trophy-line', combat: 'ms:skill-combat-5', dungeons: 'floor:F0', slayers: 'slayer_boss:zombie:1', crimson: 'ms:crimson-isle' };
// мобы NEU → цель, где их убивают (вики: Bal и Scatha — Crystal Hollows; Young Dragon — драконы The End)
const MOB_GOAL = { BAL_BOSS: 'ms:mining-hollows', SCATHA_MONSTER: 'ms:mining-hollows', YOUNG_ENDER_DRAGON_BOSS: 'ms:dragons-end' };
const NEU = 'NEU (рецепт питомца), совпадает с guides/pets.js (вики, 28.11.2026)';

export const petId = type => `pet:${type}`;

export function petGoals() {
  const milestones = {}, requires = [], opens = [], sources = [];
  for (const [type, p] of Object.entries(PETS.pets)) {
    const id = petId(type);
    const how = p.coll ? `крафт после коллекции (${p.coll.req})` : p.hotm ? `Forge, HotM ${p.hotm}` : p.slayer ? `крафт после ${p.slayer.boss} Slayer ${p.slayer.level}` : p.floor ? `сундук ${p.floor}` : p.mob ? `дроп: ${p.mob}` : p.npc ? `магазин NPC ${p.npc}` : null;
    milestones[id] = { title: p.name, titleEn: p.name, branch: BRANCH[p.activity] || 'taming', stage: STAGE[p.stage] || 'mid', check: { pet: type }, ...(p.icon ? { icon: p.icon } : {}), note: how ? `${how}; цель редкости — через Kat` : 'питомец; редкость поднимает Kat', pet: type };
    const needs = [];
    if (p.coll) needs.push(`coll:${p.coll.id}:${p.coll.tier}`);
    if (p.slayer) needs.push(`slayer:${p.slayer.boss}:${p.slayer.level}`);
    if (needs.length) requires.push({ to: id, needs, src: NEU, checked: PETS.generated });
    let parent = false;
    if (p.hotm) { sources.push({ from: `ms:hotm-${p.hotm}`, to: id, kind: 'forge', via: type, src: `NEU, ${PETS.generated}` }); parent = true; }
    if (p.floor) { sources.push({ from: p.floor, to: id, kind: 'dungeon_chest', via: type, src: `NEU, ${PETS.generated}` }); parent = true; }
    if (p.mob && MOB_GOAL[p.mob]) { sources.push({ from: MOB_GOAL[p.mob], to: id, kind: 'mob_drop', via: type, src: `NEU, ${PETS.generated}` }); parent = true; }
    if (p.coll) sources.push({ from: `col:${p.coll.id}`, to: id, kind: 'collection', via: type, src: `NEU, ${PETS.generated}` });
    if (p.coll || p.slayer) parent = true;
    if (!parent && ANCHOR[p.activity]) opens.push({ from: ANCHOR[p.activity], to: id, why: `питомец ${p.name}: ${p.stage === 1 ? 'старт' : p.stage === 2 ? 'средний этап' : 'эндгейм'} линейки`.slice(0, 100), by: BY });
  }
  return { milestones, requires, opens, sources };
}
