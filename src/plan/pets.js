// Питомцы как цели графа: по одной цели на питомца из лестниц guides/pets.js (порядок и занятие — оттуда).
// Откуда питомец берётся — рецепты NEU в справочнике (catalog-link.petRecipe) и факты вики catalog/data/pet-facts.json.
// Родитель — то, из чего питомец реально получается (коллекция для крафта, HotM для Forge, этаж, босс); без источника — старт линейки занятия.
import { PET_LADDERS, RARITY_NAME } from '../guides/pets.js';
import { petRecipe, getCatalog } from './catalog-link.js';
import FACTS from '../catalog/data/pet-facts.json' with { type: 'json' };
import { tx } from '../../i18n/msg.js';

const BY = 'Claude, 12.12.2026 (питомцы по этапам; на согласование)';
const BRANCH = { mining: 'mining', farming: 'farming', foraging: 'foraging', fishing: 'fishing', trophy: 'fishing', combat: 'combat', dungeons: 'dungeons', slayers: 'slayers', crimson: 'kuudra' };
const STAGE = { 1: 'early', 2: 'mid', 3: 'endgame' };
// цель, с которой начинается линейка питомцев занятия
const ANCHOR = { mining: 'island:mining_3', farming: 'island:garden', foraging: 'skill:foraging:12', fishing: 'skill:fishing:10', trophy: 'item:TROPHY_LINE', combat: 'skill:combat:5', dungeons: 'floor:F0', slayers: 'slayer_boss:zombie:1', crimson: 'island:crimson_isle' };
// мобы NEU → цель, где их убивают (вики: Bal и Scatha — Crystal Hollows; Young Dragon — драконы The End)
// NPC → цель доступа к нему (вики hypixelskyblock.minecraft.wiki, 12.12.2026): Oringo — событие Traveling Zoo в Hub; Bea и Angler Marvin в Hub с нуля;
// Agatha (Murkwater Loch) и Miria (Torrhus Canyon) — Galatea; Pesthunter Phillip — с Garden 5; Junker Joel — Backwater Bayou (Fishing 5 + Captain Baha); Golden Dragon Egg — Dragon's Lair в Crystal Hollows
// питомцы без рецепта в NEU — по вики: откуда берутся
const NEU = 'NEU (рецепт питомца), совпадает с guides/pets.js (вики, 28.11.2026)';
const { wiki: WIKI_PET, mobGoal: MOB_GOAL, npcGoal: NPC_GOAL, npcWhere: NPC_WHERE } = FACTS;
const GENERATED = '2026-12-12';
/**
 * Питомцы лестниц: id цели → питомец. На вид питомца одна цель — первая ступень лестницы, в занятии, где он нужен раньше всего; вторая — только если
 * другому занятию нужна другая редкость (Slug: ради Pests хватает Epic, а Slugfish ускоряет только Legendary).
 */
const ladderPets = () => {
  const out = new Map();
  for (const [activity, list] of Object.entries(PET_LADDERS)) {
    const first = new Map();
    for (const p of list) if (!p.event && !p.onlyOwned && !(first.get(p.type)?.stage <= p.stage)) first.set(p.type, p);
    for (const p of first.values()) {
      const id = petId(p.type, p.tier), r = out.get(id)?.stage <= p.stage ? null : petRecipe(p.type);
      if (r) out.set(id, { type: p.type, activity, stage: p.stage, tier: p.tier, petWhy: p.why || null, kat: p.kat !== false, ...r });
    }
  }
  return out;
};

// имя NPC из справочника (PESTHUNTER_PHILLIP → Pesthunter Phillip), а не сырой id
const npcName = id => String(getCatalog()?.nodes?.[`npc:${id}_NPC`]?.title || getCatalog()?.nodes?.[`npc:${id}`]?.title || id.toLowerCase().replace(/(^|_)(\w)/g, (_, a, c) => (a ? ' ' : '') + c.toUpperCase())).replace(/ \(NPC\)$/, '');
// имя моба из справочника (SLUG_CREATURE → Slug), а не сырой id
const mobName = id => String(getCatalog()?.nodes?.[`mob:${id}`]?.title || id.replace(/_(MONSTER|BOSS|MINIBOSS|SC|CREATURE)$/, '').toLowerCase().replace(/(^|_)(\w)/g, (_, a, c) => (a ? ' ' : '') + c.toUpperCase()));
export const petId = (type, tier) => `item:${type};${tier}`; // питомец справочника: вещь «ТИП;редкость»

export function petGoals() {
  const milestones = {}, requires = [], opens = [], sources = [];
  for (const [id, p0] of ladderPets()) {
    const { type } = p0, w = WIKI_PET[type];
    const p = { ...p0, ...(w?.coll ? { coll: w.coll && { ...w.coll, req: `${w.how}` } } : {}), ...(w?.slayer ? { slayer: w.slayer } : {}) };
    const how = p.coll ? tx`крафт после коллекции (${p.coll.req})` : p.hotm ? `Forge, HotM ${p.hotm}` : p.slayer ? w?.how || tx`крафт после ${p.slayer.boss} Slayer ${p.slayer.level}` : p.floor ? tx`сундук ${p.floor}` : p.mob && !/^WIKI_/.test(p.mob) ? tx`дроп с ${mobName(p.mob)}` : p.npc ? tx`магазин NPC ${npcName(p.npc)}` : w?.how || null;
    const title = `${p.name} Pet (${RARITY_NAME[p.tier]})`; // редкость — в названии: цена и перк — у неё
    milestones[id] = { title, titleEn: title, branch: BRANCH[p.activity] || 'taming', stage: STAGE[p.stage] || 'mid', check: { pet: type, petTier: p.tier }, ...(p.icon ? { icon: p.icon } : {}), ...(w?.verified === false ? { verified: false } : {}), note: tx`${p.petWhy ? tx`${p.petWhy[0].toUpperCase() + p.petWhy.slice(1)}. ` : ''}${how ? (p.kat ? tx`Как получить: ${how}; редкость поднимает Kat` : tx`Как получить: ${how}`) : p.kat ? 'Редкость поднимает Kat' : ''}`, pet: type };
    const needs = [];
    if (p.coll) needs.push(`collection:${p.coll.id}:${p.coll.tier}`);
    if (p.slayer) needs.push(`slayer:${p.slayer.boss}:${p.slayer.level}`);
    // коллекция нужна только рецепту: кто покупает питомца на аукционе, тому она не мешает (route.js statusOf). Slayer нужен и купленному Wisp, у Mosquito не проверено
    if (needs.length) requires.push({ to: id, needs, craft: needs.filter(n => n.startsWith('collection:')), src: NEU, checked: GENERATED });
    let parent = false;
    if (p.hotm) { sources.push({ from: `hotm:${p.hotm}`, to: id, kind: 'forge', via: type, src: `NEU, ${GENERATED}` }); parent = true; }
    if (p.floor) { sources.push({ from: p.floor, to: id, kind: 'dungeon_chest', via: type, src: `NEU, ${GENERATED}` }); parent = true; }
    if (p.mob && MOB_GOAL[p.mob]) { sources.push({ from: MOB_GOAL[p.mob], to: id, kind: 'mob_drop', via: type, src: `NEU, ${GENERATED}` }); parent = true; }
    if (w?.from) { sources.push({ from: w.from, to: id, kind: w.kind, via: type, src: `вики hypixelskyblock.minecraft.wiki, ${GENERATED}` }); parent = true; }
    if (p.npc && NPC_GOAL[p.npc]) {
      if (NPC_GOAL[p.npc] === 'island:hub') opens.push({ from: 'island:hub', to: id, why: tx`доступно с нуля: ${NPC_WHERE[p.npc]}`.slice(0, 100), by: BY });
      else sources.push({ from: NPC_GOAL[p.npc], to: id, kind: 'npc_shop', via: p.npc, src: `NEU + вики, ${GENERATED}` });
      parent = true;
    }
    if (p.coll) sources.push({ from: `collection:${p.coll.id}:1`, to: id, kind: 'collection', via: type, src: `NEU, ${GENERATED}` });
    if (p.coll || p.slayer) parent = true;
    if (w?.coll || w?.slayer) parent = true;
    if (!parent && ANCHOR[p.activity]) opens.push({ from: ANCHOR[p.activity], to: id, why: tx`питомец ${p.name}: ${p.stage === 1 ? 'старт' : p.stage === 2 ? 'средний этап' : 'эндгейм'} линейки`.slice(0, 100), by: BY });
  }
  return { milestones, requires, opens, sources };
}
