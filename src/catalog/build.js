import fs from 'node:fs';
// Сборка справочника: Hypixel + NEU + SkyHanni → карточки вещей, служебные узлы (мобы, NPC, уровни, острова…) и рёбра графа.
// Чистая функция: сеть и расписание — в api. Ручные данные — catalog/manual (позже), id-соответствия — data/id-aliases.json.
import { makeCard, armorSets } from './card.js';
import { neuSources, isPseudo, loreEventSources } from './sources/neu.js';
import { skyhanniData } from './sources/skyhanni.js';
import { wikiSources } from './sources/wiki.js';
import { verifiedAtFor } from './verify.js';
import { createResolver, nameIndex } from './ids.js';
import { vanillaSources } from './sources/vanilla.js';
import { skillNodes, collectionNodes, slayerNodes, dungeonNodes, treeNodes } from './nodes/progress.js';
import { worldNodes } from './nodes/world.js';
import { upgradeNodes } from './nodes/upgrades.js';
import { timeNodes } from './nodes/time.js';
import { coverage } from './coverage.js';
import { applyLabels, EVENT_STAGE } from './labels.js';
import { researchReasons } from './research.js';
import { factsFor } from './stage.js';
import { essenceSources } from './sources/essence.js';
import { patchEdges } from './facts.js';
import { KUUDRA_KEY_SHOP } from './armor.js';
import { offerTerms } from './shops.js';
import { katCost } from './neu-fixes.js';
import { bossCollectionSources } from './piece-bonus.js';

const DROP_FACTS = JSON.parse(fs.readFileSync(new URL('./data/drop-facts.json', import.meta.url), 'utf8'));
// Когда и чем число сверено с самой вики (не с нашим справочником); пересборка справочника сверкой не считается
const VERIFIED = JSON.parse(fs.readFileSync(new URL('./data/verification.json', import.meta.url), 'utf8'));
const SHOP_FACTS = { ...JSON.parse(fs.readFileSync(new URL('./data/shop-facts.json', import.meta.url), 'utf8')), ...KUUDRA_KEY_SHOP };
const CRAFT_FACTS = JSON.parse(fs.readFileSync(new URL('./data/craft-facts.json', import.meta.url), 'utf8'));
const MOB_FACTS = JSON.parse(fs.readFileSync(new URL('./data/mob-facts.json', import.meta.url), 'utf8'));
const CRIMSON_FACTS = JSON.parse(fs.readFileSync(new URL('./data/crimson-facts.json', import.meta.url), 'utf8'));
const PROGRESS_FACTS = JSON.parse(fs.readFileSync(new URL('./data/progress-facts.json', import.meta.url), 'utf8'));
const FEATURE_FACTS = JSON.parse(fs.readFileSync(new URL('./data/feature-facts.json', import.meta.url), 'utf8'));
const NPC_FACTS = JSON.parse(fs.readFileSync(new URL('./data/npc-facts.json', import.meta.url), 'utf8'));
const RIFT_FACTS = JSON.parse(fs.readFileSync(new URL('./data/rift-facts.json', import.meta.url), 'utf8'));
const TROPHY_FACTS = JSON.parse(fs.readFileSync(new URL('./data/trophy-facts.json', import.meta.url), 'utf8'));
const PET_FACTS = JSON.parse(fs.readFileSync(new URL('./data/pet-facts.json', import.meta.url), 'utf8'));
const NUCLEUS = JSON.parse(fs.readFileSync(new URL('./data/mining-facts.json', import.meta.url), 'utf8')).nucleus;
const MUTATION_FACTS = JSON.parse(fs.readFileSync(new URL('./data/mutation-facts.json', import.meta.url), 'utf8'));
export const SCHEMA = 1;
/** Источники, которые не требуют рынка: с ними вещь доступна в Ironman */

/** Вещи, которые в Crystal Hollows дают только за заход в Crystal Nucleus (data/mining-facts.json → nucleus.only): шанс за заход — хотя бы раз из
 * средних бросков связки по таблице весов, count — сколько штук за раз (Bob-omb — 20), sure — через сколько заходов вещь наверняка даст RNG-метр.
 * По карточке места на вики они «находки» без шанса, будто Divan Fragment лежит на земле */
function nucleusFinds() {
  const total = NUCLEUS.loot.reduce((a, l) => a + l[2], 0), rolls = (NUCLEUS.rolls[0] + NUCLEUS.rolls[1]) / 2;
  return NUCLEUS.only.map(id => {
    const rows = NUCLEUS.loot.filter(l => l[0] === id), w = rows.reduce((a, l) => a + l[2], 0), p = w / total, n = Math.round(rows.reduce((a, l) => a + l[1] * l[2], 0) / w);
    return { output: id, zone: 'Crystal Nucleus', run: 'nucleus', chance: +(1 - (1 - p) ** rolls).toPrecision(4), ...(n > 1 ? { count: n } : {}), ...(NUCLEUS.meter[id] ? { sure: Math.ceil(NUCLEUS.meter[id] / NUCLEUS.xpPerRun) } : {}) };
  });
}

/**
 * @param {{
 *   hypixel?: { items?: object[], skills?: object, collections?: object, election?: object, bingo?: object, lastUpdated?: number },
 *   neu?: { items: Map<string, object>, constants?: object, commit?: string },
 *   skyhanni?: { constants?: object, islandGraphs?: object, commit?: string },
 *   prev?: object|null,          // прошлая сборка (для отчёта «что изменилось»)
 *   now?: number,
 * }} input
 */
// Престиж брони Kuudra (Crimson → Hot → Burning…): у Hypixel поле prestige у прошлого тира — { to, costs }
const prestigeSources = cards => [...cards.values()].filter(c => c.prestige?.to && cards.has(c.prestige.to)).map(c => ({
  kind: 'prestige', output: c.prestige.to, count: 1, from: 'hypixel', note: '10 stars',
  inputs: [{ id: c.id, count: 1 }, ...(c.prestige.costs || []).filter(x => x.item).map(x => ({ id: x.item, count: x.amount || 1 }))],
  essence: (c.prestige.costs || []).filter(x => x.essence).map(x => ({ type: x.essence, amount: x.amount })),
}));
// Текст Hypixel «где взять» (Earned by talking to…) — когда другого способа нет
// Руны: II и III — две руны уровнем ниже на Runic Pedestal; I — где выпадает, из лора NEU
// Кролики фракций Hoppity: Rabbit Faction открывается на Chocolate Factory 5, редкость — тир фракции
const RABBIT_TIER = { COMMON: 1, UNCOMMON: 2, RARE: 3, EPIC: 4, LEGENDARY: 5 };
// Портал без рецепта: Portalizer (Bits Shop) + Travel Scroll того же места на Anvil (вики «Portal», Portalizer)
const PORTAL_SCROLL = {
  FORGE_PORTAL: 'FORGE_TRAVEL_SCROLL', TOP_OF_SPIDERS_DEN_PORTAL: 'SPIDERS_DEN_TOP_TRAVEL_SCROLL', CRYSTAL_HOLLOWS_PORTAL: 'CRYSTAL_HOLLOWS_TRAVEL_SCROLL',
  VOID_SEPULTURE_PORTAL: 'VOID_SEPULTURE_TRAVEL_SCROLL', HUB_CASTLE_PORTAL: 'HUB_CASTLE_TRAVEL_SCROLL', DWARVEN_MINES_PORTAL: 'MINING_3_TRAVEL_SCROLL',
  DARK_AUCTION_PORTAL: 'HUB_DA_TRAVEL_SCROLL', RIFT_WIZARD_TOWER_PORTAL: 'RIFT_WIZARD_TOWER_TRAVEL_SCROLL', CRYSTAL_NUCLEUS_PORTAL: 'CRYSTAL_NUCLEUS_TRAVEL_SCROLL',
  BASE_CAMP_PORTAL: 'BASE_CAMP_TRAVEL_SCROLL', KUUDRA_SKULL_PORTAL: 'NETHER_FORTRESS_BOSS_TRAVEL_SCROLL', SMOLDERING_TOMB_PORTAL: 'SMOLDERING_CHAMBERS_TRAVEL_SCROLL',
  ARACHNE_SANCTUARY_PORTAL: 'ARACHNE_SANCTUARY_TRAVEL_SCROLL', DRAGON_NEST_PORTAL: 'DRAGON_NEST_TRAVEL_SCROLL', WIZARD_TOWER_PORTAL: 'HUB_WIZARD_TOWER_TRAVEL_SCROLL',
  HUB_CRYPTS_PORTAL: 'HUB_CRYPTS_TRAVEL_SCROLL', MURKWATER_LOCH_PORTAL: 'MURKWATER_TRAVEL_SCROLL', GLOWING_MUSHROOM_CAVE_PORTAL: 'GLOWING_MUSHROOM_CAVE_TRAVEL_SCROLL',
  TRAPPER_DEN_PORTAL: 'TRAPPER_DEN_TRAVEL_SCROLL', MUSEUM_PORTAL: 'MUSEUM_TRAVEL_SCROLL', HOWLING_CAVE_PORTAL: 'PARK_CAVE_TRAVEL_SCROLL',
  FISHING_1_PORTAL: 'BAYOU_TRAVEL_SCROLL', LOTUS_ATOLL_PORTAL: 'LOTUS_ATOLL_TRAVEL_SCROLL', TORRHUS_SAFARI_ENTRANCE_PORTAL: 'TORRHUS_SAFARI_ENTRANCE_TRAVEL_SCROLL',
  TORRHUS_SPRINGS_PORTAL: 'TORRHUS_SPRINGS_TRAVEL_SCROLL',
  // вики «Portals» (24.12.2026): Golemforge, Deep Caverns, Restless/Soul/Spirit Cave — тоже через Portalizer
  MINING_1_PORTAL: 'MINING_1_TRAVEL_SCROLL', MINING_2_PORTAL: 'MINING_2_TRAVEL_SCROLL', RESTLESS_CAVE_PORTAL: 'RESTLESS_CAVE_TRAVEL_SCROLL',
  SOUL_CAVE_PORTAL: 'PARK_SOUL_CAVE_TRAVEL_SCROLL', SPIRIT_CAVE_PORTAL: 'PARK_SPIRIT_CAVE_TRAVEL_SCROLL',
};
function mechanicSources(cards, neuFor) {
  const out = [];
  for (const [portal, scroll] of Object.entries(PORTAL_SCROLL)) {
    if (cards.has(portal) && cards.has(scroll) && cards.has('PORTALIZER')) out.push({ kind: 'anvil', output: portal, count: 1, inputs: [{ id: 'PORTALIZER', count: 1 }, { id: scroll, count: 1 }], from: 'wiki' });
  }
  // Портал на Hub: меню Trades за 100 coins, когда старый убран через Jerry (нужен любой скилл 5)
  if (cards.has('HUB_PORTAL')) out.push({ kind: 'npc_shop', output: 'HUB_PORTAL', count: 1, coins: 100, inputs: [], from: 'wiki', note: 'Trades' });
  for (const c of cards.values()) {
    const rn = /^(.+_RUNE);(\d)$/.exec(c.id);
    if (rn) {
      const prev = `${rn[1]};${+rn[2] - 1}`;
      if (+rn[2] > 1 && cards.has(prev)) out.push({ kind: 'fusion', output: c.id, count: 1, inputs: [{ id: prev, count: 2 }], where: 'runic_pedestal', from: 'neu' });
      else {
        const lore = (neuFor.get(c.id)?.lore || []).map(l => l.replace(/§./g, '')).join(' ').replace(/\s+/g, ' ');
        const m = /(Obtained [^.]+\.)/.exec(lore);
        // в лоре не сказано — общий способ всех рун I: Runic Mobs (вики «Runes»: 0,5% мобов становятся Runic)
        out.push({ kind: 'lore', output: c.id, count: 1, where: m ? m[1] : 'Runic mobs', from: m ? 'neu' : 'wiki' });
      }
    }
    if (/^FACTION_RABBIT_/.test(c.id)) {
      const lore = (neuFor.get(c.id)?.lore || []).map(l => l.replace(/§./g, '')).join(' ');
      const f = /This is a (\w+) Faction Rabbit/.exec(lore)?.[1];
      out.push({ kind: 'event', output: c.id, count: 1, where: 'event:hoppity', from: 'neu', condition: `Rabbit Faction${f ? ` ${f}` : ''}, Chocolate Factory 5, faction tier ${RABBIT_TIER[c.rarity] || 1}` });
    }
  }
  return out;
}
const obtainmentSources = cards => [...cards.values()].filter(c => c.obtainment?.text).map(c => ({ kind: 'obtainment', output: c.id, count: 1, from: 'hypixel', text: c.obtainment.text, refs: c.obtainment.refs || [] }));

// Узлы, которые знаем по самому id (требования Hypixel и события), — не заглушки
const cap = t => String(t).replace(/_/g, ' ').replace(/\b\w/g, ch => ch.toUpperCase());
const REQ_TITLE = { chapter_tier: 'Rift: глава', easter_rabbit: 'Hoppity: кролик', profile_type: 'Тип профиля', chocolate_factory: 'Chocolate Factory', profile_age: 'Возраст профиля', melody_hair: "Melody's Hair" };
function knownNode(id) {
  const [kind, a, b] = id.split(':');
  switch (kind) {
    case 'event': return EVENT_STAGE[a] ? { id, kind: 'event', title: { dark_auction: 'Dark Auction', witch: 'Year of the Witch', jacob: "Jacob's Farming Contest", spooky: 'Spooky Festival', diana: 'Mythological Ritual (Diana)', jerry: "Season of Jerry", fishing_festival: 'Fishing Festival', hoppity: "Hoppity's Hunt" }[a] || cap(a) } : null;
    case 'reputation': return { id, kind: 'reputation', faction: a, amount: +b, title: `${cap(a)} Reputation ${b}` };
    case 'trophy_frog': return { id, kind: 'trophy_frog', tier: a, title: `${{ bronze: 'Novice', silver: 'Adept', gold: 'Expert', diamond: 'Master' }[a] || cap(a)} Frog Collector` };
    case 'trophy': return { id, kind: 'trophy', tier: a, title: `Trophy Fishing ${cap(a)}` };
    case 'target_practice': return { id, kind: 'target_practice', mode: a, title: `Target Practice ${a.toUpperCase()}` };
    case 'boss_collection': return /^[fm]\d$/.test(a) ? { id, kind: 'boss_collection', floor: a.toUpperCase(), amount: +b, title: `Boss Collection ${a.toUpperCase()}: ${b}` } : null;
    case 'kuudra': return { id, kind: 'kuudra_tier', tier: a, title: `Kuudra ${cap(a)}` };
    case 'sblevel': return { id, kind: 'sblevel', level: +a, title: `SkyBlock Level ${a}` };
    case 'island': return a === 'dynamic' ? { id, kind: 'island', title: 'Private Island' } : null;
    case 'req': return { id, kind: 'req', type: a, title: REQ_TITLE[a] || cap(a) };
    default: return null;
  }
}

/** Причина, по которой у вещи нет способа получения: not_in_api | unreleased | admin | legacy | limited | bingo | stranded | furniture | cosmetic | null */
const MECHANIC_KINDS = new Set(['potion', 'rune', 'shard', 'rabbit', 'pet']);
export function noSourceReason(c, n) {
  const lore = (n?.lore || []).join(' ').replace(/§./g, '');
  // зелья, руны, шарды, кролики и питомцы есть только в NEU, но это обычные механики (варка, Runecrafting, Hunting, Hoppity)
  if (!c.in.includes('hypixel') && !MECHANIC_KINDS.has(c.kind)) return 'not_in_api';
  if (c.rarity === 'ADMIN' || /(^|_)(ADMIN|TEST|DEBUG)(_|$)/.test(c.id)) return 'admin';
  if (/no longer|legacy item|discontinued|This legacy/i.test(lore)) return 'legacy';
  if (/BINGO/.test(c.id) || c.flags?.origin === 'BINGO') return 'bingo';
  if (/Obtained (in|during)|Anniversary|Century|Raffle|Year \d+/i.test(lore + ' ' + (c.obtainment?.text || '')) || /CENTURY|EPOCH_CAKE|ANNIVERSARY/.test(c.id)) return 'limited';
  if (c.flags?.furniture) return 'furniture';
  // скины рюкзаков: то же имя (Small Backpack…), другой id
  if (/BACKPACK/.test(c.id) && !/^(SMALL|MEDIUM|LARGE|GREATER|JUMBO)_BACKPACK$/.test(c.id) && /Backpack$/.test(c.name || '')) return 'cosmetic';
  if (c.kind === 'cosmetic' || /^PET_SKIN_|_SKIN$|_PERSONALITY$|_BARN_SKIN$/.test(c.id)) return 'cosmetic';
  // есть в Hypixel API, но нет в NEU и нет способа получения: ещё не вышла или убрана (NEU прячет такие вещи)
  if (!c.in.includes('neu') && !MECHANIC_KINDS.has(c.kind) && !c.obtainment) return 'unreleased';
  return null;
}

const MINION_UNLOCK = {
  REVENANT_GENERATOR_1: 'slayer:zombie:5', TARANTULA_GENERATOR_1: 'slayer:spider:5', VOIDLING_GENERATOR_1: 'slayer:enderman:4',
  INFERNO_GENERATOR_1: 'slayer:blaze:3', VAMPIRE_GENERATOR_1: 'collection:HEMOVIBE:1',
};

// ArmorDrops SkyHanni: { CROPIE: { armor_type: 'MELON' } … } → этап по броне, в которой урожай падает
const CROP_STAGE = { MELON: 'early', CROPIE: 'mid', SQUASH: 'late', FERMENTO: 'late' };
const specialCrops = ad => Object.entries(ad?.special_crops || {}).map(([id, v]) => [id, v.armor_type[0] + v.armor_type.slice(1).toLowerCase(), CROP_STAGE[v.armor_type] || 'mid']);

/** Особые правила мутации из data/mutation-facts.json — в её источник (поле mechanics, ссылка на вики, дата сверки) */
export function applyMutationFacts(s, facts = MUTATION_FACTS) {
  const f = facts.mutations?.[s.output];
  if (!f) return s;
  const { src, fix, fixWhy, blocks, madeFrom, ...rest } = f;
  if (fix) { s.fixed = { ...Object.fromEntries(Object.keys(fix).map(k => [k, s[k] ?? null])), why: fixWhy || null }; Object.assign(s, fix); }
  if (blocks) s.blocks = blocks.map(b => ({ ...b }));
  if (madeFrom) {
    const w = madeFrom.withCount?.value;
    s.madeFrom = { ...madeFrom, inputs: [{ id: madeFrom.per, count: 1 }, { id: madeFrom.with, count: Array.isArray(w) ? Math.max(...w) : 1 }] };
  }
  if (Object.keys(rest).length) s.mechanics = rest;
  s.wiki = `${facts.wiki}${src || ''}`;
  s.checked = facts.checked;
  return s;
}

/**
 * Stranded: обмены у жителей (Villager) своего острова (feature-facts.json → modeAccess.island.villagerTrades, вики
 * Stranded/Trades/With_Emeralds): цена и уровень жителя — с вики; обмен, которого нет в NEU (Recombobulator 3000, Pocket Black Hole…), добавляется.
 * @param {object[]} src способы получения (NEU), меняются на месте
 * @param {(id: string) => string|null} [resolve] id вещи по имени NEU
 */
export function applyVillagerTrades(src, resolve = id => id, vt = FEATURE_FACTS.modeAccess?.island?.villagerTrades || {}) {
  const of = id => (/^[A-Z]/.test(id) ? vt[id] : null);
  // wikiRarity — спорная редкость: вики пишет другую, чем NEU (Parrot, Turtle, Jellyfish Pet); обмен остаётся как в NEU, игроку — оговорка
  // first — обмен наверняка есть у первого вылеченного жителя (Desert Island); прочие бывают не у каждого жителя
  // was — обмена нет в таблице вики, а в её истории он заменил вещь was (Festive Sinker вместо Winter Rod): цена и уровень — с той строки, игроку оговорка
  const extra = f => ({ ...(f.wikiRarity ? { wikiRarity: f.wikiRarity } : {}), ...(f.first ? { first: true } : {}), ...(f.was ? { was: f.was } : {}) });
  for (const s of src) if (s.kind === 'trade' && !s.by) { const f = of(resolve(s.output) || s.output); if (f) Object.assign(s, { level: f.level, inputs: f.inputs.map(i => ({ ...i })), ...extra(f) }); }
  for (const [out, f] of Object.entries(vt)) if (of(out) && !src.some(s => s.kind === 'trade' && !s.by && (resolve(s.output) || s.output) === out))
    src.push({ kind: 'trade', output: out, count: 1, inputs: f.inputs.map(i => ({ ...i })), modes: ['island'], level: f.level, ...extra(f), src: vt.src, from: 'wiki' });
  return src;
}

export function buildCatalog({ hypixel = {}, neu = { items: new Map() }, skyhanni = {}, wiki = {}, prev = null, now = Date.now(), manual, facts = [] } = {}) {
  const hyItems = new Map((hypixel.items || []).filter(h => h?.id).map(h => [h.id, h]));
  const neuItems = neu.items instanceof Map ? neu.items : new Map((neu.items || []).map(i => [i.id, i]));
  const constants = neu.constants || {};

  // 1. Карточки: все вещи Hypixel и все «настоящие» вещи NEU (без мобов и NPC)
  const cards = new Map();
  // NEU пишет варианты по damage через дефис (INK_SACK-2), Hypixel — через двоеточие (INK_SACK:2): это одна вещь
  const neuFor = new Map();
  for (const i of neuItems.values()) if (!isPseudo(i)) {
    const hy = i.id.replace(/-(\d+)$/, ':$1');
    neuFor.set(hy !== i.id && hyItems.has(hy) && !hyItems.has(i.id) ? hy : i.id, i);
  }
  const ids = new Set([...hyItems.keys(), ...neuFor.keys()]);
  for (const id of ids) cards.set(id, makeCard(id, hyItems.get(id) || null, neuFor.get(id) || null));
  const resolve = createResolver(cards);
  const names = nameIndex(cards.values());

  // 2. Источники
  let { sources: neuSrc, mobs, npcs } = neuSources(neuItems);
  const sh = skyhanniData(skyhanni, resolve, mobs);
  // Вики: дроп мобов, которых нет в NEU (или вещей, которых у моба в NEU нет), и лут сундуков Catacombs
  const wk = wikiSources({ ...(wiki.data || wiki), events: { diana: skyhanni.constants?.DianaDrops?.diana_drops || [] }, specialCrops: specialCrops(skyhanni.constants?.ArmorDrops) }, cards, mobs, sh.pois);
  // лут сундука босса этажа тоже считается: вики пишет его «дропом» босса, а это сундук награды
  const neuDrop = new Set(neuSrc.filter(s => s.kind === 'drop' || (s.kind === 'dungeon_chest' && s.by)).map(s => `${resolve(s.output) || s.output}|${s.by}`));
  // рецепт вики — только если у NEU рецепта этой вещи нет
  const neuCraft = new Set(neuSrc.filter(s => s.kind === 'craft').map(s => resolve(s.output) || s.output));
  // лут сундуков Catacombs: вики главнее (все сундуки этажа и шанс на ран), NEU — только чего у вики нет (питомцы, книги с другим именем)
  // происхождение числа: сайт, таблица, дата выгрузки (dataAt), дата фактической сверки с вики (verifiedAt, из
  // data/verification.json: только для записей, у которых значения совпадают с проверенными по хешу) и дата сборки справочника (builtAt). Пересборка сверкой не считается: verifiedAt без записи — null.
  for (const s of wk.sources) if (s.kind === 'dungeon_chest') s.prov = { site: 'hypixelskyblock.minecraft.wiki', table: 'catacombs_loot', dataAt: wiki.loadedAt || null, verifiedAt: verifiedAtFor(VERIFIED.catacombs_loot, s), builtAt: now };
  const wikiChest = new Set(wk.sources.filter(s => s.kind === 'dungeon_chest').map(s => `${s.output}|${s.where}`));
  neuSrc = neuSrc.filter(s => !(s.kind === 'dungeon_chest' && wikiChest.has(`${resolve(s.output) || s.output}|${s.where}`)));
  // требование к дропу знает только вики («Requires Zombie Slayer 7»): переносим его на тот же дроп из NEU
  const wikiReq = new Map(wk.sources.filter(s => s.kind === 'drop' && s.req).map(s => [`${s.output}|${s.by}`, s.req]));
  for (const s of neuSrc) if (s.kind === 'drop' && !s.req) { const r = wikiReq.get(`${resolve(s.output) || s.output}|${s.by}`); if (r) s.req = r; }
  // Ручные поправки дропа (data/drop-facts.json): количество, шанс или требование, сверенные с вики; removed — дропа больше нет в игре
  // (Megalodon с 0.28 не падает с Tiger Shark и Legendary с Great White Shark — вики Megalodon_Pet, History 0.28), а NEU его ещё держит
  for (const s of neuSrc) if (s.kind === 'drop') { const f = DROP_FACTS[`${resolve(s.output) || s.output}|${s.by}`]; if (f) Object.assign(s, f); }
  // дроп морских существ (для рыбалки SkyHanni ниже) — вместе с убранным: Megalodon с 0.28 падает Common с той же акулы, и запись
  // SkyHanni «Fishing Festival» — этот дроп, а не улов
  const seaDrop = new Set(neuSrc.filter(s => s.kind === 'drop' && (mobs.get(s.by)?.fishing || /_SC$/.test(s.by))).map(s => resolve(s.output) || s.output));
  neuSrc = neuSrc.filter(s => !(s.kind === 'drop' && s.removed));
  for (const s of wk.sources) if (s.kind === 'kuudra_chest') { const f = DROP_FACTS[`${s.output}|${s.where}`]; if (f && !f.sure) Object.assign(s, f); }
  // sure — вещь лежит в платном сундуке тира всегда (страница самой вещи), а в таблице Kuudra/Loot этого нет: Kuudra Teeth. Строка без slot — гарантированная
  for (const [key, { sure }] of Object.entries(DROP_FACTS)) if (sure) {
    const [output, where] = key.split('|'), s = wk.sources.find(x => x.kind === 'kuudra_chest' && x.output === output && x.where === where), always = { count: sure, chance: 1 };
    if (s) Object.assign(s, always, { slots: [always, ...(s.slots || [])] });
    else wk.sources.push({ kind: 'kuudra_chest', output, where, ...always, from: 'wiki' });
  }
  // Награды Crystal Nucleus: шанс за заход вместо «лежит в Crystal Hollows»; чего карточка места не назвала (Precious Pearl), добавляем
  const nucleusAt = wk.sources.find(s => s.kind === 'found' && s.zone === 'Crystal Nucleus');
  if (nucleusAt) for (const f of nucleusFinds()) {
    const s = wk.sources.find(x => x.kind === 'found' && x.output === f.output && x.where === nucleusAt.where);
    if (s) Object.assign(s, f); else if (cards.has(f.output)) wk.sources.push({ kind: 'found', count: 1, where: nucleusAt.where, req: [...new Set(nucleusAt.req)], from: 'wiki', ...f });
  }
  // Ручные поправки цен у NPC (data/shop-facts.json) и ключи Kuudra (armor-facts.json): состав и монеты, сверенные с вики
  for (const s of neuSrc) if (s.kind === 'npc_shop') { const f = SHOP_FACTS[`${resolve(s.output) || s.output}|${s.by}`]; if (f) Object.assign(s, { ...f, inputs: f.inputs ? f.inputs.map(i => ({ ...i })) : s.inputs }); }
  // Рецепты, изменённые в игре раньше, чем в NEU (data/craft-facts.json, вики)
  for (const s of neuSrc) if (s.kind === 'craft') {
    const f = CRAFT_FACTS[resolve(s.output) || s.output]; if (!f) continue;
    const sum = new Map();
    for (const v of Object.values(f.slots)) if (v) { const [i, n] = v.split(':'); sum.set(i, (sum.get(i) || 0) + Number(n)); }
    Object.assign(s, { slots: { ...f.slots }, inputs: [...sum].map(([id, count]) => ({ id, count })) });
  }
  // Подъём питомца у Kat с Common до Epic, которого нет в NEU (data/pet-facts.json, вики)
  for (const k of PET_FACTS.katChains) if (!neuSrc.some(s => s.kind === 'kat' && s.output === k.output && s.inputs?.[0]?.id === k.input)) {
    neuSrc.push({ kind: 'kat', output: k.output, count: 1, inputs: [{ id: k.input, count: 1 }, ...k.items.map(i => ({ ...i }))], coins: k.coins, duration: k.duration,
      steps: k.steps, note: k.note, ...(k.coinsUnknown ? { coinsUnknown: true } : {}), src: k.src, from: 'wiki' });
  }
  // Цена у Kat, где NEU отстаёт от страницы питомца на вики (data/pet-facts.json katCosts): монеты, материалы, время.
  // Правило одно с русской базой предметов (items-ru) и подсказкой «где взять» — catalog/neu-fixes.js
  for (const s of neuSrc) if (s.kind === 'kat' && PET_FACTS.katCosts?.[s.output]) {
    const k = katCost(s.output, { coins: s.coins, items: s.inputs.slice(1), duration: s.duration });
    Object.assign(s, { coins: k.coins, inputs: [s.inputs[0], ...k.items], duration: k.duration });
  }
  applyVillagerTrades(neuSrc, resolve);
  // Kat поднимает редкость только при нужном уровне Taming (вики «Kat»): номер редкости — в id питомца
  for (const s of neuSrc) if (s.kind === 'kat') {
    const lv = PET_FACTS.katTaming[String(s.output).split(';')[1]];
    if (lv) { s.reqNode = `skill:taming:${lv}`; s.req ||= `Requires Taming ${lv}`; }
  }
  // NPC только на время события (data/npc-facts.json; у одной вещи событие бывает своё — shop-facts.json): это способ события, а не постоянный
  for (const s of neuSrc) if (s.kind === 'npc_shop') { const t = offerTerms(resolve(s.output) || s.output, s.by); delete s.event; if (t.event) Object.assign(s, { where: `event:${t.event}`, condition: t.condition }); }
  // Trophy Fish (data/trophy-facts.json): зоны, точное условие и наживка с вики; шанс вида — из SkyHanni, а где его нет — с вики
  for (const s of sh.sources) if (s.category === 'Trophy Fish') {
    const m = /^(.+)_(BRONZE|SILVER|GOLD|DIAMOND)$/.exec(resolve(s.output) || s.output);
    const f = m && TROPHY_FACTS[m[1].toLowerCase()];
    if (!m) continue;
    const chance = s.rate != null ? s.rate / 100 : f?.base ?? null;
    Object.assign(s, { species: m[1].toLowerCase(), tier: m[2].toLowerCase(), liquid: 'lava', ...(chance != null ? { chance } : {}),
      ...(f ? { zones: f.zones || [], zone: (f.zones || []).join(', ') || null, text: f.cond, ...(f.bait ? { bait: f.bait } : {}) } : {}) });
    // координаты: точки с вики (гейзеры), иначе точки лавы в зонах вида из графа SkyHanni
    const coords = f?.coords?.length ? f.coords.map(([x, y, z]) => ({ x, y, z, kind: f.coordsKind || 'zone', zone: f.zones?.[0] || null }))
      : (f?.zones || []).flatMap(zn => (TROPHY_FACTS._rules.zoneCoords?.[zn]?.map(([x, y, z]) => ({ x, y, z, kind: 'lava' })) || sh.lavaSpots?.[zn] || []).map(c => ({ ...c, zone: zn })));
    // метка зоны (не лава) нужна, только когда точки лавы нет ни в одной зоне вида
    const lava = coords.filter(c => c.kind !== 'zone');
    if (coords.length) s.coords = lava.length ? lava : coords;
  }
  // Рецепт вики — у нынешней вещи: прежней с тем же именем (старые Salmon Boots, Epic) он не достаётся
  const factOf = factsFor();
  const wikiSrc = wk.sources.filter(s => s.kind === 'drop' ? !neuDrop.has(`${s.output}|${s.by}`) : s.kind === 'craft' ? !neuCraft.has(s.output) && factOf(s.output)?.none !== 'legacy' : true);
  // Питомец, который с 0.28 падает только Common (data/pet-facts.json commonOnly, страница питомца, History 0.28): его дроп редкостью выше
  // со Stranded-страниц мобов вики (их History — до 0.28) не проверен. Способ остаётся, но открытым не считается (catalog/modes unsure)
  for (const s of wikiSrc) if (s.kind === 'drop' && s.modes) { const [pet, r] = String(s.output).split(';'); if (+r > 0 && PET_FACTS.commonOnly?.[pet]) s.unsure = 'pet028'; }
  const sources = [], orphanSources = [], skipped = { fishing: 0, duplicate: 0 };
  const counter = new Map();
  // Рыбалка SkyHanni — список трекера прибыли, а не улова: сжатые ENCHANTED_* поймать нельзя,
  // а дроп морских существ уже есть в NEU как drop. Оставляем только то, что ловится само.
  const fishingOk = s => s.kind !== 'fishing' || s.category === 'Trophy Fish' || !(/^ENCHANTED_/.test(s.output) || seaDrop.has(s.output) || DROP_FACTS[`${s.output}|fishing`]?.removed);
  // Одинаковые записи (NEU иногда повторяет моба или рецепт) — одна
  const seenSrc = new Map();
  const sameKey = s => JSON.stringify([s.kind, s.output, s.by, s.count, s.chance, s.coins, s.where, (s.inputs || []).map(i => `${i.id}x${i.count}`).sort(), s.text, s.amount, s.extra, s.mobName]);
  for (const s of [...neuSrc, ...sh.sources, ...wikiSrc, ...vanillaSources(cards), ...loreEventSources(neuItems), ...prestigeSources(cards), ...mechanicSources(cards, neuFor), ...obtainmentSources(cards), ...bossCollectionSources(cards), ...essenceSources(cards)]) {
    if (!fishingOk(s)) { skipped.fishing++; continue; }
    const sk = sameKey(s);
    if (seenSrc.has(sk)) {
      skipped.duplicate++;
      // один моб с разными уровнями (NEU пишет по рецепту на уровень): запись одна, уровни собраны в levels
      const first = seenSrc.get(sk);
      if (first.kind === 'drop' && s.level) first.levels = [...new Set([...(first.levels || [first.level].filter(Boolean)), s.level])].sort((a, b) => a - b);
      continue;
    }
    seenSrc.set(sk, s);
    const out = resolve(s.output);
    if (!out) { orphanSources.push(s); continue; }
    s.output = out;
    // ингредиенты — тем же id, что у карточек (NEU пишет «LOG-3», карточка — «LOG:3»), иначе путь крафта рвётся
    if (s.inputs) for (const i of s.inputs) { const r = resolve(i.id); if (r) i.id = r; }
    const base = `${s.kind}:${out}`;
    const n = (counter.get(base) || 0) + 1;
    counter.set(base, n);
    s.id = n > 1 ? `${base}#${n}` : base;
    sources.push(s);
    cards.get(out).sources.push(s.id);
  }
  // Способ, которого нет в таблицах данных, но он сверен с вики (data/stage-facts.json): вики покажет его текстом «где взять»,
  // а факт «вне игры» (legacy, разовое событие) — причиной
  // способ только режима (обмен у жителя Stranded — modes: ['island']) обычному профилю вещь не даёт: факт и причина «нет способа»
  // считаются по способам обычной игры (Flower Minion: обмен на Stranded не прячет Dark Auction из stage-facts)
  const srcById = new Map(sources.map(s => [s.id, s]));
  const normalCount = c => c.sources.filter(id => !srcById.get(id)?.modes).length;
  for (const c of cards.values()) {
    const f = factOf(c.id);
    if (normalCount(c) && !f?.also) continue;
    if (f?.none) { c.noSource = f.none; c.why = { ...c.why, noSource: 'fact' }; continue; }
    if (!f?.how || (f.stage == null && !f.agree && !f.also)) continue;
    // island — способ сверен и для Stranded (Megalodon: Fishing Festival там есть, Kat — через Island NPCs): «Где взять» покажет его и там
    const s = { kind: 'obtainment', output: c.id, count: 1, ...(f.inputs?.length ? { inputs: f.inputs } : {}), from: 'facts', text: f.how, ...(f.island ? { island: true } : {}), ...(f.gift ? { gift: true } : {}), id: `obtainment:${c.id}` };
    sources.push(s); srcById.set(s.id, s); c.sources.push(s.id);
  }
  // Почему способа получения нет: вики покажет причину вместо пустого «как получить»; без причины — настоящая дыра
  // основание причины: fact — сверено с вики (stage-facts.json), rule — подобрано правилом noSourceReason по признакам вещи, никем не проверено
  for (const c of cards.values()) if (!normalCount(c) && !c.noSource) { const r = noSourceReason(c, neuFor.get(c.id)); if (r) { c.noSource = r; c.why = { ...c.why, noSource: 'rule' }; } }
  // что Hypixel API не показывает — исследовать модом
  for (const c of cards.values()) { const r = researchReasons(c, id => srcById.get(id)); if (r.length) c.modResearch = r; }

  // Особые правила мутаций Greenhouse (data/mutation-facts.json, вики): окно сбора, штук за сбор, кого уничтожает,
  // когда нужен игрок; fix заменяет устаревшее поле таблицы Mutations (Glasscorn: 8 стадий, а не 9)
  for (const s of sources) if (s.kind === 'mutation') applyMutationFacts(s);
  // 3. Рёбра из источников и полей карточек
  const edges = [];
  const E = (from, to, type, extra) => edges.push({ from, to, type, ...extra });
  for (const s of sources) {
    const to = `item:${s.output}`;
    // мутации растут только в Greenhouse — он открывается на Garden 7
    if (s.kind === 'mutation') E('garden:7', to, 'unlocks', { via: s.id, text: 'Greenhouse' });
    if (['craft', 'forge', 'anvil', 'prestige', 'mutation', 'fusion'].includes(s.kind)) for (const i of s.inputs) E(`item:${resolve(i.id) || i.id}`, to, 'ingredient_of', { via: s.id, count: i.count });
    // Shellfruit не растёт от соседей: её делают из Turtlellini взрывом Blastberry
    if (s.kind === 'mutation' && s.madeFrom) for (const i of s.madeFrom.inputs) E(`item:${i.id}`, to, 'ingredient_of', { via: s.id, count: i.count });
    else if ((s.kind === 'npc_shop' || s.kind === 'trade') && s.by) E(`npc:${s.by}`, to, 'sells', { via: s.id, coins: s.coins || 0, cost: s.inputs });
    else if (s.kind === 'drop') E(`mob:${s.by}`, to, 'drops', { via: s.id, chance: s.chance });
    else if (s.kind === 'kat') E(`item:${s.inputs[0]?.id}`, to, 'upgrades_to', { via: s.id });
    else if (s.kind === 'found') E(`island:${s.where}`, to, 'gathers', { via: s.id, zone: s.zone, req: s.req, ...(s.stage ? { stage: s.stage } : {}) });
    else if (s.kind === 'kuudra_chest') E(s.where, to, 'loot', { via: s.id, chance: s.chance });
    else if (s.kind === 'event') E(s.where, to, 'rewards', { via: s.id });
    else if (s.kind === 'dungeon_chest') E(s.where, to, 'loot', { via: s.id, chance: s.chance, chest: s.chest });
    else if (s.kind === 'hunt' && s.by) E(`mob:${s.by}`, to, 'drops', { via: s.id, method: s.method });
    else if (s.kind === 'hunt' && s.where) E(`island:${s.where}`, to, 'gathers', { via: s.id, zone: s.zone, method: s.method });
    else if (s.kind === 'fishing') E(`fishing:${s.where}`, to, 'catches', { via: s.id, condition: s.condition || undefined });
  }
  for (const c of cards.values()) {
    const item = `item:${c.id}`;
    for (const r of c.requires || []) {
      if (r.any) for (const a of r.any) E(a.node, item, 'requires', { any: true });
      else if (r.node) E(r.node, item, 'requires');
    }
    if (c.prestige?.to) E(item, `item:${c.prestige.to}`, 'upgrades_to', { via: 'prestige' });
    for (const s of c.salvage || []) if (s.essence) E(item, `essence:${s.essence}`, 'salvages_to', { amount: s.amount });
    // «не продавать» — soulbound. Ironman/Stranded/Bingo — режим профиля, фильтр в modes.js
    if (c.flags?.soulbound) c.noSell = 'soulbound';
  }
  const sets = armorSets(cards);
  const setNodes = [];
  for (const [set, parts] of sets) {
    setNodes.push({ id: `set:${set}`, kind: 'armor_set', title: cards.get(parts[0]).name?.replace(/\s+(Helmet|Chestplate|Leggings|Boots)$/i, '') || set, parts, bonus: parts.map(p => cards.get(p).setBonus).find(Boolean) || null });
    for (const p of parts) { cards.get(p).set = set; E(`item:${p}`, `set:${set}`, 'part_of'); }
  }

  // 4. Остальные узлы по группам
  const mobNodes = [...mobs.values()].map(m => ({ ...m, ...(MOB_FACTS[m.id] || {}), id: `mob:${m.id}`, kind: m.fishing ? 'sea_creature' : 'mob', title: m.name }));
  const fishingWhere = [...new Set(sh.sources.map(s => s.where))].map(w => ({ id: `fishing:${w}`, kind: 'fishing_spot', title: w }));
  const groups = [
    skillNodes(hypixel.skills, names), collectionNodes(hypixel.collections, names),
    slayerNodes(constants.leveling, mobs), dungeonNodes(constants.leveling, mobs), treeNodes(constants.leveling, constants.garden),
    worldNodes(constants.islands, npcs, sh.pois), upgradeNodes(constants, cards),
    timeNodes({ election: hypixel.election, bingo: hypixel.bingo, events: skyhanni.constants?.Events }),
  ];
  const nodes = new Map();
  for (const n of [...mobNodes, ...fishingWhere, ...setNodes, ...groups.flatMap(g => g.nodes)]) if (!nodes.has(n.id)) nodes.set(n.id, n);
  for (const [island, list] of Object.entries(constants.fairy_souls || {})) {
    if (!Array.isArray(list)) continue;
    nodes.set(`fairy_souls:${island}`, { id: `fairy_souls:${island}`, kind: 'fairy_souls', island, count: list.length, title: `Fairy Souls: ${island}` });
    E(`fairy_souls:${island}`, `island:${island}`, 'located_in');
  }
  for (const g of groups) edges.push(...g.edges);
  // факты NPC (data/npc-facts.json, вики): обмен Fairy Souls у Tia и т. п.; душам острова — ссылка на NPC обмена
  for (const [id, f] of Object.entries(NPC_FACTS)) {
    const n = nodes.get(`npc:${id}`);
    if (!n || id.startsWith('$')) continue;
    Object.assign(n, f);
    if (id === 'TIA_THE_FAIRY_NPC') for (const x of nodes.values()) if (x.kind === 'fairy_souls') x.exchange = n.id;
  }
  // призыв боссов (data/mob-facts.json, вики): 8 Summoning Eye → Ender Dragon. Ребро summons не замок пути: шанс варианта — в узле моба
  for (const m of mobNodes) if (m.summonItem && cards.has(m.summonItem)) E(`item:${m.summonItem}`, m.id, 'summons', { count: m.summonCount || 1, chance: m.spawnChance ?? null });
  // зоны Rift: какие таймчармы нужны для входа (data/rift-facts.json, вики)
  for (const [zone, f] of Object.entries(RIFT_FACTS.zones)) {
    nodes.set(`rift_zone:${zone}`, { id: `rift_zone:${zone}`, kind: 'rift_zone', title: zone, minRiftMinutes: f.minRiftMinutes || 0 });
    for (const c of f.charms) if (cards.has(`RIFT_TROPHY_${c.toUpperCase()}`)) E(`item:RIFT_TROPHY_${c.toUpperCase()}`, `rift_zone:${zone}`, 'requires', { hard: true });
  }
  // возможности и меню SkyBlock (data/feature-facts.json): узел на возможность, рёбра requires от условий открытия
  for (const [id, f] of Object.entries(FEATURE_FACTS.features)) {
    nodes.set(`feature:${id}`, { id: `feature:${id}`, kind: 'feature', title: f.title, titleEn: f.titleEn, branch: f.branch, stage: f.stage, ...(f.icon ? { icon: f.icon } : {}), ...(f.note ? { note: f.note } : {}), ...(f.gives ? { gives: f.gives } : {}) });
    for (const need of f.requires) E(need, `feature:${id}`, 'requires');
  }
  // требования этажей, слееров, островов, Kuudra, мобов и вещей (data/progress-facts.json, вики): рёбра requires с источником
  for (const r of PROGRESS_FACTS.requires) for (const need of r.needs) E(need, r.to, 'requires', { src: r.src, checked: r.checked, ...(r.note ? { note: r.note } : {}), progress: true });
  // ветка, этап и название узлов прогресса (HotM, HotF, Garden, острова) — data/progress-facts.json
  for (const [id, f] of Object.entries(PROGRESS_FACTS.nodes || {})) if (nodes.has(id)) Object.assign(nodes.get(id), { ...f, ...(f.title ? { planTitle: f.title } : {}) });
  // Crimson Isle: фракция, репутация (пороги тиров Kuudra и титулы) и пояса Dojo (data/crimson-facts.json, вики)
  nodes.set('crimson:faction', { id: 'crimson:faction', kind: 'faction', title: 'Фракция Crimson Isle', via: CRIMSON_FACTS.faction.via });
  E('island:crimson_isle', 'crimson:faction', 'requires');
  CRIMSON_FACTS.reputation.forEach((r, i) => {
    nodes.set(`rep:any:${r.points}`, { id: `rep:any:${r.points}`, kind: 'reputation', points: r.points, rankTitle: r.title, sbXp: r.sbXp, title: `Репутация: ${r.title} (${r.points})` });
    E(i ? `rep:any:${CRIMSON_FACTS.reputation[i - 1].points}` : 'crimson:faction', `rep:any:${r.points}`, i ? 'next' : 'requires');
  });
  for (const [tier, pts] of Object.entries(CRIMSON_FACTS.kuudraTier)) if (nodes.has(`kuudra:${tier}`)) E(`rep:any:${pts}`, `kuudra:${tier}`, 'requires', { hard: true });
  nodes.set('dojo:start', { id: 'dojo:start', kind: 'dojo', title: 'Dojo', npc: CRIMSON_FACTS.dojo.npc });
  E('island:crimson_isle', 'dojo:start', 'requires');
  CRIMSON_FACTS.dojo.belts.forEach((b, i) => {
    nodes.set(`dojo:belt:${b.id}`, { id: `dojo:belt:${b.id}`, kind: 'dojo_belt', points: b.points, combatXp: b.combatXp, title: `Dojo: ${b.id[0].toUpperCase() + b.id.slice(1)} Belt (${b.points} очков)` });
    E(i ? `dojo:belt:${CRIMSON_FACTS.dojo.belts[i - 1].id}` : 'dojo:start', `dojo:belt:${b.id}`, i ? 'next' : 'requires');
  });
  // рецепты миньонов, которые открывает не коллекция (вики): Revenant — Zombie Slayer 5 и т. п.
  for (const [item, node] of Object.entries(MINION_UNLOCK)) if (cards.has(item) && nodes.has(node) && !edges.some(e => e.to === `item:${item}` && e.type === 'unlocks')) E(node, `item:${item}`, 'unlocks', { text: 'вики' });
  // рецепты вики: тир коллекции, который их открывает
  for (const src of sources) if (src.unlock && nodes.has(src.unlock) && !edges.some(e => e.to === `item:${src.output}` && e.type === 'unlocks')) E(src.unlock, `item:${src.output}`, 'unlocks', { text: 'вики' });
  // требования входа на острова (из карточек мест вики); требования зон — в источниках «found»
  for (const r of wk.islandReqs) if (!r.zone && !edges.some(e => e.from === r.node && e.to === `island:${r.island}`)) E(r.node, `island:${r.island}`, 'requires');
  // мобы этажей Catacombs (из вики): этаж → моб, чтобы этап и ветка дропа шли от этажа
  for (const m of mobs.values()) for (const f of m.floors || (m.floor ? [m.floor] : [])) E(`floor:${f}`, `mob:${m.id}`, 'spawns');

  // 4a. Правки фактов владельцем (слой facts, data/facts-overlay.json у api): поверх рёбер, до заглушек и ярлыков
  let factsReport = null;
  if (facts?.length) { const r = patchEdges(edges, facts); edges.length = 0; edges.push(...r.edges); factsReport = { applied: r.applied, orphaned: r.orphaned, drifted: r.drifted }; }

  // 5. Узлы, на которые есть ссылки, но нет своих данных (репутация, Trophy Fishing…) — создаём заглушки
  const stubs = new Set();
  for (const e of edges) for (const id of [e.from, e.to]) {
    if (!id || id.startsWith('item:') || nodes.has(id)) continue;
    const kind = id.split(':')[0];
    const known = knownNode(id);
    if (known) { nodes.set(id, known); continue; }
    nodes.set(id, { id, kind, title: id.split(':').slice(1).join(' '), stub: true });
    stubs.add(id);
  }

  // 6. Ярлыки правилами (ветка, этап, роль, что открывает, Ironman) + ручные поверх
  const labels = applyLabels(cards, edges, Object.fromEntries(nodes), manual, Object.fromEntries(sources.map(s => [s.id, s])));

  const catalog = {
    schema: SCHEMA,
    version: new Date(now).toISOString().slice(0, 10).replace(/-/g, '') + '-' + String(now).slice(-6),
    builtAt: now,
    inputs: { hypixel: hypixel.lastUpdated || null, neu: neu.commit || null, skyhanni: skyhanni.commit || null, wiki: wiki.loadedAt || ((wiki.data || wiki).mob_drops ? 1 : null), neuItems: neuItems.size, hypixelItems: hyItems.size },
    attribution: ['NotEnoughUpdates-REPO (MIT, © Moulberry)', 'SkyHanni-REPO (MIT, © 2022 hannibal2)', 'Hypixel Public API resources', 'Hypixel SkyBlock Wiki — только факты: дроп, лут, места мобов (CC BY-NC-SA 3.0)'],
    items: Object.fromEntries(cards),
    sources: Object.fromEntries(sources.map(s => [s.id, s])),
    nodes: Object.fromEntries(nodes),
    edges,
    ...(factsReport ? { facts: factsReport } : {}),
    navigation: sh.navigation,
    maps: sh.maps || {},
    walk: sh.walk || {},
  };
  catalog.report = coverage(catalog, { hypixel, skyhanni, unresolved: [...sh.unresolved, ...wk.unresolved.map(raw => ({ from: 'wiki', raw }))], orphanSources, stubs, skipped, prev, labels });
  return catalog;
}
