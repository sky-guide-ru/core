// Питомцы как цели графа: по одной цели на питомца из лестниц guides/pets.js (data/pets.json собирает scripts/plan-pets.mjs из NEU).
// Родитель — то, из чего питомец реально получается (коллекция для крафта, HotM для Forge, этаж, босс); без источника — старт линейки занятия.
import PETS from './data/pets.json' with { type: 'json' };

const BY = 'Claude, 12.12.2026 (питомцы по этапам; на согласование)';
const BRANCH = { mining: 'mining', farming: 'farming', foraging: 'foraging', fishing: 'fishing', trophy: 'fishing', combat: 'combat', dungeons: 'dungeons', slayers: 'slayers', crimson: 'kuudra' };
const STAGE = { 1: 'early', 2: 'mid', 3: 'endgame' };
// цель, с которой начинается линейка питомцев занятия
const ANCHOR = { mining: 'island:mining_3', farming: 'island:garden', foraging: 'skill:foraging:12', fishing: 'skill:fishing:10', trophy: 'item:TROPHY_LINE', combat: 'skill:combat:5', dungeons: 'floor:F0', slayers: 'slayer_boss:zombie:1', crimson: 'island:crimson_isle' };
// мобы NEU → цель, где их убивают (вики: Bal и Scatha — Crystal Hollows; Young Dragon — драконы The End)
const MOB_GOAL = { BAL_BOSS: 'island:crystal_hollows', SCATHA_MONSTER: 'island:crystal_hollows', YOUNG_ENDER_DRAGON_BOSS: 'island:combat_3' };
// NPC → цель доступа к нему (вики hypixelskyblock.minecraft.wiki, 12.12.2026): Oringo — событие Traveling Zoo в Hub; Bea и Angler Marvin в Hub с нуля;
// Agatha (Murkwater Loch) и Miria (Torrhus Canyon) — Galatea; Pesthunter Phillip — с Garden 5; Junker Joel — Backwater Bayou (Fishing 5 + Captain Baha); Golden Dragon Egg — Dragon's Lair в Crystal Hollows
const NPC_GOAL = { ORINGO: 'feature:traveling_zoo', BEA: 'island:hub', ANGLER_MARVIN: 'island:hub', AGATHA: 'feature:galatea', MIRIA: 'feature:galatea', PESTHUNTER_PHILLIP: 'garden:5', JUNKER_JOEL: 'island:fishing_1', GOLDEN_DRAGON_EGG: 'island:crystal_hollows' };
const NPC_WHERE = { BEA: 'Bea в Pet Care (Hub)', ANGLER_MARVIN: 'Angler Marvin в Fishing Outpost (Hub)' };
// питомцы без рецепта в NEU — по вики: откуда берутся
const WIKI_PET = {
  ARMADILLO: { from: 'island:crystal_hollows', kind: 'wiki_drop', how: 'яйцо Prehistoric Egg из сундуков Crystal Hollows и Crystal Nucleus, вылупляется за шаги' },
  BLAZE: { coll: { id: 'BLAZE_ROD', tier: 6 }, how: 'крафт после Blaze Rod VI' },
  ORCHID_MANTIS: { from: 'island:garden', kind: 'wiki_drop', how: 'Floral Gelatin с Wild Rose в Garden' },
  JELLYFISH: { from: 'feature:dark_auction', kind: 'auction', how: 'Dark Auction' },
  TURTLE: { from: 'feature:dark_auction', kind: 'auction', how: 'Dark Auction' },
  KUUDRA: { from: 'kuudra:basic', kind: 'wiki_drop', how: 'коллекция Kuudra I' },
  DROPLET_WISP: { slayer: { boss: 'blaze', level: 1 }, how: 'крафт после Blaze Slayer 1' },
  FROST_WISP: { from: 'slayer_boss:blaze:1', kind: 'slayer_drop', how: 'улучшение Wisp Upgrade Stone из дропа Inferno Demonlord (тир босса вики не называет)', verified: false },
  GLACIAL_WISP: { from: 'slayer_boss:blaze:1', kind: 'slayer_drop', how: 'улучшение Wisp Upgrade Stone из дропа Inferno Demonlord (тир босса вики не называет)', verified: false },
  SUBZERO_WISP: { from: 'slayer_boss:blaze:1', kind: 'slayer_drop', how: 'улучшение Wisp Upgrade Stone из дропа Inferno Demonlord (тир босса вики не называет)', verified: false },
};
const NEU = 'NEU (рецепт питомца), совпадает с guides/pets.js (вики, 28.11.2026)';

export const petId = type => `pet:${type}`;

export function petGoals() {
  const milestones = {}, requires = [], opens = [], sources = [];
  for (const [type, p0] of Object.entries(PETS.pets)) {
    const w = WIKI_PET[type];
    const p = { ...p0, ...(w?.coll ? { coll: w.coll && { ...w.coll, req: `${w.how}` } } : {}), ...(w?.slayer ? { slayer: w.slayer } : {}) };
    const id = petId(type);
    const how = p.coll ? `крафт после коллекции (${p.coll.req})` : p.hotm ? `Forge, HotM ${p.hotm}` : p.slayer ? `крафт после ${p.slayer.boss} Slayer ${p.slayer.level}` : p.floor ? `сундук ${p.floor}` : p.mob ? `дроп: ${p.mob}` : p.npc ? `магазин NPC ${p.npc}` : w?.how || null;
    milestones[id] = { title: p.name, titleEn: p.name, branch: BRANCH[p.activity] || 'taming', stage: STAGE[p.stage] || 'mid', check: { pet: type }, ...(p.icon ? { icon: p.icon } : {}), ...(w?.verified === false ? { verified: false } : {}), note: how ? `${how}; цель редкости — через Kat` : 'питомец; редкость поднимает Kat', pet: type };
    const needs = [];
    if (p.coll) needs.push(`coll:${p.coll.id}:${p.coll.tier}`);
    if (p.slayer) needs.push(`slayer:${p.slayer.boss}:${p.slayer.level}`);
    if (needs.length) requires.push({ to: id, needs, src: NEU, checked: PETS.generated });
    let parent = false;
    if (p.hotm) { sources.push({ from: `hotm:${p.hotm}`, to: id, kind: 'forge', via: type, src: `NEU, ${PETS.generated}` }); parent = true; }
    if (p.floor) { sources.push({ from: p.floor, to: id, kind: 'dungeon_chest', via: type, src: `NEU, ${PETS.generated}` }); parent = true; }
    if (p.mob && MOB_GOAL[p.mob]) { sources.push({ from: MOB_GOAL[p.mob], to: id, kind: 'mob_drop', via: type, src: `NEU, ${PETS.generated}` }); parent = true; }
    if (w?.from) { sources.push({ from: w.from, to: id, kind: w.kind, via: type, src: `вики hypixelskyblock.minecraft.wiki, ${PETS.generated}` }); parent = true; }
    if (p.npc && NPC_GOAL[p.npc]) {
      if (NPC_GOAL[p.npc] === 'island:hub') opens.push({ from: 'island:hub', to: id, why: `доступно с нуля: ${NPC_WHERE[p.npc]}`.slice(0, 100), by: BY });
      else sources.push({ from: NPC_GOAL[p.npc], to: id, kind: 'npc_shop', via: p.npc, src: `NEU + вики, ${PETS.generated}` });
      parent = true;
    }
    if (p.coll) sources.push({ from: `col:${p.coll.id}`, to: id, kind: 'collection', via: type, src: `NEU, ${PETS.generated}` });
    if (p.coll || p.slayer) parent = true;
    if (w?.coll || w?.slayer) parent = true;
    if (!parent && ANCHOR[p.activity]) opens.push({ from: ANCHOR[p.activity], to: id, why: `питомец ${p.name}: ${p.stage === 1 ? 'старт' : p.stage === 2 ? 'средний этап' : 'эндгейм'} линейки`.slice(0, 100), by: BY });
  }
  return { milestones, requires, opens, sources };
}
