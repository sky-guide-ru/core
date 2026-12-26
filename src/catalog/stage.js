// Этап вещи по пути добычи: на каком этапе игры её реально достать.
//
// Этап — не редкость. Для каждой вещи перебираем все способы получения (крафт, кузница, магазин NPC, дроп, сундук,
// рыбалка, событие, добыча на острове…), у каждого способа считаем два числа:
//   gate  — самый поздний «замок» на пути: остров, тир коллекции, уровень скилла, Slayer, этаж, событие, цена у NPC,
//           и самый поздний этап среди всех ингредиентов (рекурсивно, до сырья);
//   hours — сколько примерно часов игры уходит на всю цепочку: убийства с учётом шанса дропа, забеги, улов,
//           количества в дереве крафта (Master Skull Tier 7 = 4 096 черепов Tier 1).
// Из способов берём самый ранний (gate), при равенстве — самый быстрый (hours). Итоговый этап = gate, сдвинутый
// вверх, если цепочка очень долгая для своего этапа (HOURS_STEP). Требования самой вещи (скилл, Slayer, этаж) — нижняя граница.
// Если способа нет совсем, этап — по тексту «где взять» (PATTERNS), и только в крайнем случае — по редкости (помечается для ручной разметки).
// Часы — оценки, они нужны только чтобы отличить «пара вечеров» от «сотни часов»; на этап влияют лишь пороги HOURS_STEP.

import FACTS_RAW from './data/stage-facts.json' with { type: 'json' };
import MINING from './data/mining-facts.json' with { type: 'json' };

export const STAGES = ['novice', 'early', 'mid', 'late', 'endgame'];
/**
 * Факты о добыче, которых нет в данных Hypixel/NEU/вики-таблиц (сверено со страницами вики): data/stage-facts.json.
 * Ключ — id вещи или /регулярка/ по id; stage — этап или byNum [[до номера, этап], …] по первому числу из id;
 * hours — оценка часов; how — как добыть (для отчёта); inputs — что ещё нужно (вещи справочника, учитываются в пути);
 * island — способ сверен и для Stranded (вики Stranded).
 */
const N = 0, E = 1, M = 2, L = 3, X = 4;
const ST = s => (typeof s === 'number' ? s : STAGES.indexOf(s));
const max = (...xs) => xs.reduce((a, b) => (b == null ? a : a == null ? b : Math.max(a, b)), null);
const by = (n, steps) => { for (const [lim, st] of steps) if (n <= lim) return st; return steps[steps.length - 1][1]; };

/** Сколько часов на одном этапе — уже «тяжело для этого этапа»: +1 этап от 25 ч, +2 от 250 ч */
// Сколько часов «нормально» вложить в одну вещь на каждом этапе: новичок — вечер, поздний этап — недели игры.
// Дольше порога — этап выше на 1, дольше ×10 — на 2.
export const HOURS_STEP = [10, 25, 60, 150];
export const bump = (gate, hours) => {
  if (gate == null) return null;
  const t = HOURS_STEP[gate] ?? Infinity;
  return Math.min(X, gate + (hours >= t * 10 ? 2 : hours >= t ? 1 : 0));
};

// ---------- Места ----------
/** Остров → самый ранний этап, когда туда добираются (требования входа из вики добавляются сверху) */
export const ISLAND = {
  dynamic: N, hub: N, farming_1: N, foraging_1: N, mining_1: N, combat_1: N,
  mining_2: E, mining_3: E, fishing_1: E, dungeon_hub: E, garden: E, winter: E, combat_3: E,
  // Galatea (Moonglade Marsh, Torrhus Canyon) — Foraging 12, Lotus Atoll — Fishing 10: ранний этап; Critter Safari — Hunting 15 и HOTF 4
  foraging_2: E, foraging_3: E, lotus_atoll: E, safari: M, crystal_hollows: M, crimson_isle: M, rift: M, dungeon: E,
  kuudra: M, mineshaft: L,
};

// ---------- Бой ----------
/** Slayer: этап босса по тиру (у каждого слеера свой) и часы на одного босса */
export const SLAYER = {
  zombie: { boss: [E, E, E, M, L], level: [[3, E], [6, M], [8, L], [Infinity, X]] },
  spider: { boss: [E, E, E, M, L], level: [[3, E], [6, M], [8, L], [Infinity, X]] },
  wolf: { boss: [E, E, M, M, L], level: [[3, E], [6, M], [8, L], [Infinity, X]] },
  enderman: { boss: [M, M, L, L], level: [[2, M], [5, M], [7, L], [Infinity, X]] },
  // Inferno Demonlord I ждёт Voidgloom III (L, вики Inferno_Demonlord) — и тир, и любой уровень Blaze Slayer не раньше late
  blaze: { boss: [L, L, L, X], level: [[6, L], [Infinity, X]] },
  vampire: { boss: [M, M, M, L, L], level: [[2, M], [4, M], [Infinity, L]] },
};
const BOSS_HOURS = [1 / 40, 1 / 30, 1 / 20, 1 / 12, 1 / 8];
/** Этажи Catacombs: этап и часы на забег */
export const FLOOR = { F0: E, F1: E, F2: E, F3: E, F4: M, F5: M, F6: M, F7: L, M1: L, M2: L, M3: L, M4: X, M5: X, M6: X, M7: X };
const RUN_HOURS = f => (/^M/.test(f) ? 1 / 4 : /^F[0-3]$/.test(f) ? 1 / 8 : 1 / 5);
/** Боссы этажей (в данных у них нет этажа) */
export const DUNGEON_BOSS = { Bonzo: 'F1', Scarf: 'F2', 'The Professor': 'F3', Thorn: 'F4', Livid: 'F5', Sadan: 'F6', Necron: 'F7', Maxor: 'F7', Storm: 'F7', Goldor: 'F7', 'Wither King': 'M7' };
export const KUUDRA = { basic: M, hot: L, burning: L, fiery: X, infernal: X };
const KUUDRA_HOURS = 1 / 4;
/**
 * Мобы, у которых в данных нет уровня, этажа или босса: подарки события, мини-боссы Catacombs, боссы Rift, корпуса Glacite.
 * [регулярка по id моба, этап, часов на одного, пояснение]
 */
export const MOB_OVERRIDE = [
  [/^mob:WHITE_GIFT$/, E, 1 / 60, 'Season of Jerry'], [/^mob:GREEN_GIFT$/, E, 1 / 12, 'Season of Jerry'], [/^mob:RED_GIFT$/, E, 1 / 2, 'Season of Jerry'],
  [/^mob:PARTY_GIFT$/, N, 1 / 20, 'Anniversary'], [/^mob:SEAL_TREAT_BAG$/, E, 1 / 20, ''],
  [/^mob:SKYBLOCK_(FIG|MANGROVE|HELIX)_TREE_GIFTS$/, E, 1 / 30, 'Tree Gift'],
  [/^mob:(HOLY|YOUNG|UNSTABLE|SUPERIOR|FROZEN|OLD|WISE|STRONG)_(LOST_)?ADVENTURER_MINIBOSS$/, M, 1 / 15, 'мини-босс F4+'],
  [/^mob:(ANGRY_ARCHEOLOGIST|SHADOW_ASSASSIN|KING_MIDAS)_MINIBOSS$/, M, 1 / 15, 'мини-босс F5+'],
  [/^mob:(FELS|WITHERMANCER|CRYPT_DREADLORD|CRYPT_SOULEATER|SKELETOR_PRIME|SUPER_TANK_ZOMBIE|SKELETON_LORD|ZOMBIE_LORD|ZOMBIE_COMMANDER)_MONSTER$/, M, 1 / 100, 'Catacombs F4+'],
  // черви Crystal Hollows вылезают из блоков: 1 на 600 за Hard Stone и не чаще раза в 30 с; темп — «Заработок» (RATES.worms, 30–55 в час), Scatha — каждый пятый
  [/^mob:STONEWORM_MONSTER$/, M, 1 / 34, 'червь Crystal Hollows'], [/^mob:SCATHA_MONSTER$/, M, 1 / 8.5, 'каждый пятый червь Crystal Hollows'],
  [/^mob:[A-Z_]+_MONSTER$/, null, null, null],   // остальное — по острову ниже
  [/^mob:RIFTSTALKER_BLOODFIEND_(\d)_BOSS$/, 'vampire', null, 'Riftstalker'],
  [/^mob:(LEECH_SUPREME_BOSS|BACTE_BOSS|WIKI_LEECH_SUPREME_LAST_HIT|WIKI_BACTE_LAST_HIT)$/, M, 1 / 6, 'босс Rift'],
  [/^mob:SKYBLOCK_CORPSE_(\w+)$/, L, 1 / 6, 'Frozen Corpse'],
  // драконы The End: призыв 8 Summoning Eye, бой ~20 мин — середина игры, хоть уровень и 300+
  [/^mob:(WIKI_)?(OLD|WISE|STRONG|YOUNG|UNSTABLE|PROTECTOR|SUPERIOR|HOLY)_(ENDER_)?DRAGON(_BOSS)?$/, M, 1 / 3, 'дракон The End'],
];
/** Обычный моб: этап по уровню и часы на одного */
const MOB_STAGE = lv => by(lv, [[10, N], [60, E], [300, M], [600, L], [Infinity, X]]);
const MOB_HOURS = lv => (lv > 300 ? 1 / 60 : lv > 100 ? 1 / 200 : 1 / 500);
/**
 * Часы на дроп с обычного моба открытого мира: убийств в час по уровню — те же, что в solveStages. drops — сколько раз вещь должна выпасть.
 * null — у моба свой темп или шанс неизвестен: призыв и событие (condition), этаж Dungeons, босс, мини-босс, морское существо.
 */
export function mobDropHours(mob, chance, drops = 1) {
  const lv = Number(mob?.level) || 0;
  if (mob?.kind !== 'mob' || !/_MONSTER$/.test(mob.id) || !lv || !mob.island || mob.condition || mob.event || mob.floor || mob.floors || !(chance > 0)) return null;
  return (drops / chance) * MOB_HOURS(lv) * (chance < 0.05 ? RARE_SPEEDUP : 1);
}
/** Морские существа: часы на одно по редкости (сколько ловится в час) */
const SC_HOURS = { COMMON: 1 / 150, UNCOMMON: 1 / 100, RARE: 1 / 40, EPIC: 1 / 15, LEGENDARY: 1 / 5, MYTHIC: 1 };
/** Скилл → этап по уровню */
const SKILL = lv => by(lv, [[5, N], [15, E], [28, M], [40, L], [Infinity, X]]);

// ---------- События ----------
/** Событие → этап, с которого оно доступно и посильно */
export const EVENT = { traveling_zoo: E, jerry: E, spooky: E, spooky_festival: E, great_spook: M, jacob: E, witch: E, fishing_festival: M, diana: M, dark_auction: L, hoppity: E, mythological_ritual: M, carnival: E, feast: N };
/** Часы на один «шаг» события, если в данных нет шанса (одна награда события) */
const EVENT_HOURS = 1 / 4;

// ---------- Валюты и особые ресурсы ----------
// Сколько единиц в час добывает игрок того этапа, на котором ресурс доступен (оценка). Перекрывает расчёт по дропу:
// Purple Candy выпадает только во время Spooky Festival, поэтому 1 024 штуки — это много фестивалей, а не час фарма.
export const CURRENCY = {
  SKYBLOCK_COPPER: { stage: E, perHour: 300 },
  SKYBLOCK_BIT: { stage: E, perHour: 1000 },
  SKYBLOCK_MOTE: { stage: M, perHour: 2000 },
  SKYBLOCK_PELT: { stage: E, perHour: 120 },
  SKYBLOCK_PEST: { stage: E, perHour: 25 },
  SKYBLOCK_NORTH_STAR: { stage: E, perHour: 40 },
  SKYBLOCK_BINGO_POINT: { stage: E, perHour: 10 },
  SKYBLOCK_KERNEL: { stage: N, perHour: 60 },
  SKYBLOCK_CARNIVAL_POINT: { stage: E, perHour: 600 },
  SKYBLOCK_CHOCOLATE: { stage: E, perHour: 2e6 },
  PURPLE_CANDY: { stage: E, perHour: 6 },
  GREEN_CANDY: { stage: E, perHour: 60 },
  DARK_CANDY: { stage: M, perHour: 15 },
  JACOBS_TICKET: { stage: E, perHour: 20 },
  SKYBLOCK_BRONZE_MEDAL: { stage: E, perHour: 2 },
  SKYBLOCK_SILVER_MEDAL: { stage: M, perHour: 1.5 },
  SKYBLOCK_GOLD_MEDAL: { stage: M, perHour: 1 },
  STOCK_OF_STONKS: { stage: M, perHour: 0.5 },
  FISHY_TREAT: { stage: E, perHour: 40 },
  AGATHA_COUPON: { stage: M, perHour: 15 },
  MIRIA_COUPON: { stage: M, perHour: 15 },
  ESSENCE_WITHER: { stage: E, perHour: 250 },
  ESSENCE_UNDEAD: { stage: E, perHour: 500 },
  ESSENCE_DRAGON: { stage: M, perHour: 150 },
  ESSENCE_DIAMOND: { stage: M, perHour: 120 },
  ESSENCE_GOLD: { stage: M, perHour: 120 },
  ESSENCE_ICE: { stage: M, perHour: 100 },
  ESSENCE_SPIDER: { stage: M, perHour: 100 },
  ESSENCE_CRIMSON: { stage: M, perHour: 300 },
  ESSENCE_SAFARI: { stage: E, perHour: 100 }, ESSENCE_FOSSIL: { stage: L, perHour: 40 }, ESSENCE_FOREST: { stage: E, perHour: 100 },
};
/** Покупки за реальные деньги (Gems): этап к ним не относится — это косметика магазина */
export const STORE_CURRENCY = new Set(['SKYBLOCK_GEM']);

/** Сырьё, добытое на острове: часов на одну штуку */
const RAW_HOURS = 1 / 8000;
/** Заход в Crystal Nucleus: часов на один, по середине темпа (data/mining-facts.json → nucleus.runsPerHour) */
const NUCLEUS_HOURS = 2 / (MINING.nucleus.runsPerHour[0] + MINING.nucleus.runsPerHour[1]);

/** Сколько часов стоят монеты: доход ~1,5M в час */
const COIN_HOURS = coins => coins / 1.5e6;
/** Товар рынка (Bazaar): часы не больше, чем стоит купить. Bazaar ≈ 3× цены продажи NPC */
const COMMODITY_HOURS = npcSell => COIN_HOURS(npcSell * 3);
/** Вещи, а не товар: цена NPC у них условная и о труде не говорит (Emperor's Talisman — 100 монет, а в рецепте 16 Diver Fragment) */
const GEAR_KINDS = new Set(['weapon', 'armor', 'accessory', 'equipment', 'tool', 'slayer_sword', 'sack', 'minion', 'pet_item', 'fishing_rod_part', 'rod_part', 'travel_scroll', 'deployable', 'portal', 'cosmetic']);
/**
 * Сырьё с условной ценой NPC: правило «Bazaar ≈ 3 × NPC» для него неверно, и время — по шансу и темпу источника (Diver Fragment: 1 с пяти
 * The Loch Emperor, на Bazaar 2,5M, а NPC даёт 50 000). Отобрано сверкой с Bazaar 24.12.2026: рынок платит от 3 раз больше предела,
 * а время без предела расходится с рынком не больше чем втрое вверх. Только то, что идёт в рецепты.
 */
const NPC_TOKEN = new Set([
  'ALLIGATOR_SKIN', 'DIVER_FRAGMENT', 'FRIED_FEATHER', 'GREAT_WHITE_SHARK_TOOTH', 'MAGMA_LORD_FRAGMENT', 'RUSTY_COIN', 'LAVA_SHELL', 'LUMINO_FIBER',
  'WATER_ORB', 'LAVA_WATER_ORB', 'FLAMES', 'LEATHER_CLOTH', 'THUNDER_IN_A_BOTTLE_EMPTY', 'TITANIC_EXP_BOTTLE', 'SEA_LUMIES', 'ENCHANTED_SEA_LUMIES',
  'DRAGON_HORN', 'HOLY_DRAGON_BOOTS', 'WISE_DRAGON_BOOTS', 'GIANT_FRAGMENT_DIAMOND', 'GIANT_FRAGMENT_LASER', 'ARACHNE_FANG', 'ARACHNE_FRAGMENT',
  'COMPACT_OOZE', 'DERELICT_ASHE', 'KADA_LEAD', 'POISON_SAMPLE', 'RED_THORNLEAF', 'VEILSHROOM_BUNCH', 'ENCHANTED_RUBY_VEILSHROOM',
  'REFINED_TITANIUM', 'REFINED_UMBER', 'REFINED_TUNGSTEN', 'ENCHANTED_UMBER', 'ENCHANTED_TUNGSTEN', 'ENCHANTED_DANDELION', 'COMPOST', 'RING_POTION_AFFINITY',
]);
/** Редкий дроп: Magic Find, Looting и игра в группе — примерно вдвое быстрее голого шанса */
const RARE_SPEEDUP = 0.5;

/** Цена у NPC за монеты → нижняя граница этапа */
const coinGate = c => (c >= 1e8 ? X : c >= 1e7 ? L : c >= 5e6 ? M : c >= 1e6 ? E : null);

// ---------- Текст «где взять» ----------
// Вещи, у которых способ получения есть только словами (Hypixel obtainment или лор NEU). Порядок важен: первое совпадение.
// stage — этап; hours — оценка; branch — ветка игры. Номер в тексте (Milestone VII, Level 25) передаётся в функцию.
const ROMAN = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9, X: 10, XI: 11, XII: 12, L: 50 };
const num = s => (s == null ? 0 : /^\d+$/.test(s) ? +s : ROMAN[s] || 0);
export const PATTERNS = [
  [/Bits Shop/i, () => ({ stage: E, branch: 'misc', note: 'Bits' })],
  [/SkyBlock Level (\d+)/i, m => ({ stage: by(+m[1], [[10, N], [50, E], [150, M], [250, L], [Infinity, X]]), branch: 'misc' })],
  [/Bestiary Milestone (\w+)/i, m => ({ stage: by(num(m[1]), [[5, E], [15, M], [30, L], [Infinity, X]]), branch: 'combat' })],
  [/Mutation Milestone (\w+)/i, m => ({ stage: by(num(m[1]), [[1, E], [4, M], [Infinity, L]]), branch: 'farming' })],
  [/Frozen Corpse Milestone (\w+)/i, m => ({ stage: by(num(m[1]), [[1, L], [Infinity, L]]), branch: 'mining' })],
  [/Trial of (Fire|Blue Flames) (\w+)/i, m => ({ stage: E, branch: 'foraging' })],
  [/Raffle Milestone/i, () => ({ stage: N, branch: 'misc', event: true })],
  [/Shen Auction|Darker Auction/i, () => ({ stage: X, branch: 'misc', note: 'аукцион Shen' })],
  [/Dark Auction/i, () => ({ stage: L, branch: 'misc', note: 'Dark Auction' })],
  [/Chocolate Shop for ([\d,]+) Chocolate/i, m => { const n = +m[1].replace(/,/g, ''); return { stage: n >= 2e9 ? X : n >= 5e8 ? L : M, branch: 'misc', wait: { days: n / CURRENCY.SKYBLOCK_CHOCOLATE.perHour / 24, chocolate: n } }; }],
  [/Trick or Treat Chests|Spooky Festival/i, () => ({ stage: E, branch: 'combat', event: true })],
  [/Jerry Box/i, () => ({ stage: E, branch: 'misc', event: true })],
  [/Mythological Ritual/i, () => ({ stage: M, branch: 'combat', event: true })],
  [/Kuudra Gatekeeper|Kuudra - Burning/i, () => ({ stage: X, branch: 'combat' })],
  [/Secrets in The Catacombs - Floor (\w+)/i, m => ({ stage: FLOOR['F' + num(m[1])] ?? M, branch: 'dungeons' })],
  [/Romero/i, () => ({ stage: N, branch: 'misc' })],
  [/Community Center|Jacobus/i, () => ({ stage: E, branch: 'misc' })],
  [/Mayor Visitor|Garden/i, () => ({ stage: E, branch: 'farming' })],
  [/Dwarven Kings|Dwarven Mines/i, () => ({ stage: E, branch: 'mining' })],
  [/Glacial Cave|Winter Island/i, () => ({ stage: E, branch: 'misc', event: true })],
  [/Melody/i, () => ({ stage: M, branch: 'misc' })],
  [/Found in Rift|Rift/i, () => ({ stage: M, branch: 'rift' })],
  [/Runic mobs/i, () => ({ stage: M, branch: 'combat' })],
  [/Spiders? Den|Archaeologist/i, () => ({ stage: N, branch: 'misc' })],
  [/Vincent|Dye/i, () => ({ stage: M, branch: 'misc' })],
  [/Jake/i, () => ({ stage: E, branch: 'misc' })],
  [/Anniversary/i, () => ({ stage: N, branch: 'misc', event: true })],
  [/Divan Powder Coating/i, () => ({ stage: L, branch: 'mining' })],
];
export function textStage(text) {
  for (const [re, f] of PATTERNS) { const m = re.exec(text || ''); if (m) return { ...f(m), text: re.source }; }
  return null;
}

// ---------- Узлы графа (требования, замки) ----------
export function nodeStage(id, nodes = {}) {
  const p = String(id).split(':');
  const n = +p[p.length - 1];
  switch (p[0]) {
    case 'skill': return SKILL(+p[2]);
    case 'catacombs': return by(n, [[5, E], [20, M], [30, L], [Infinity, X]]);
    case 'floor': return FLOOR[p[1]] ?? null;
    case 'boss_collection': return FLOOR[String(p[1] || '').toUpperCase()] ?? M;
    case 'slayer': { const s = SLAYER[p[1]]; return s ? by(n, s.level) : by(n, [[3, E], [5, M], [7, L], [Infinity, X]]); }
    case 'slayer_boss': { const s = SLAYER[p[1]]; return s ? s.boss[Math.min(n, s.boss.length) - 1] : M; }
    case 'hotm': return by(n, [[3, E], [6, M], [Infinity, L]]);
    case 'hotf': return by(n, [[3, E], [6, M], [Infinity, L]]);
    case 'sblevel': return by(n, [[10, N], [50, E], [150, M], [250, L], [Infinity, X]]);
    case 'event': return EVENT[p[1]] ?? E;
    case 'garden': return by(n, [[5, E], [10, M], [Infinity, L]]);
    case 'kuudra': return KUUDRA[p[1]] ?? L;
    case 'reputation': return n < 3000 ? M : L;
    case 'trophy_frog': case 'trophy': return { bronze: M, silver: M, gold: L, diamond: X }[p[1]] ?? M;
    case 'island': return ISLAND[p[1]] ?? null;
    case 'target_practice': return E;   // стрельбище Jax (Hub)
    case 'req': return { chocolate_factory: M, easter_rabbit: M, melody_hair: M, chapter_tier: M }[p[1]] ?? null;
    case 'collection': {
      // тир коллекции: этап — по тому, сколько штук нужно набрать (считается в solve через часы); тут — грубая граница
      return by(n, [[3, N], [6, E], [9, M], [Infinity, L]]);
    }
    default: return null;
  }
}

/**
 * Этапы всех вещей по пути добычи.
 * @param {Map<string, object>} cards
 * @param {Record<string, object>} sources  id → источник
 * @param {Record<string, object>} nodes
 * @param {Array} edges
 * @returns {Map<string, { gate:number, hours:number, stage:number, via:string|null, how:string, why:string[] }>}
 */
export function factsFor(facts = FACTS_RAW) {
  const exact = new Map(), rx = [];
  for (const [k, v] of Object.entries(facts)) {
    if (k.startsWith('$')) continue;
    if (k.startsWith('/')) rx.push([new RegExp(k.slice(1, k.lastIndexOf('/'))), v]); else exact.set(k, v);
  }
  return id => {
    let f = exact.get(id), m = null;
    if (!f) for (const [re, v] of rx) { m = re.exec(id); if (m) { f = v; break; } }
    if (!f) return null;
    let stage = f.stage != null ? ST(f.stage) : null;
    if (f.byNum) { const n = +(m?.[1] ?? /\d+/.exec(id)?.[0] ?? 0); stage = ST(by(n, f.byNum.map(([a, b]) => [a ?? Infinity, b]))); }
    return { stage, hours: f.hours ?? EVENT_HOURS, how: f.how || '', inputs: f.inputs || [], branch: f.branch || null, check: !!f.check, none: f.none || null, agree: f.agree || null, island: !!f.island, also: !!f.also, gift: !!f.gift, wait: f.days ? { days: f.days } : null };
  };
}

export function solveStages(cards, sources, nodes, edges, { facts } = {}) {
  const factOf = factsFor(facts);
  // ---- подготовка: замки источников (unlocks), остров NPC, остров с требованиями, моб → этаж/босс
  const unlockOf = new Map();   // via (id источника) или item → узлы-замки
  const islandReq = new Map();  // остров → этап по требованиям входа
  const mobBoss = new Map();    // mob → slayer_boss / floor
  for (const e of edges) {
    if (e.type === 'unlocks') { const k = e.to.slice(5); (unlockOf.get(k) || unlockOf.set(k, []).get(k)).push(e.from); }
    else if (e.type === 'requires' && e.to.startsWith('island:')) islandReq.set(e.to.slice(7), max(islandReq.get(e.to.slice(7)), nodeStage(e.from, nodes)));
    else if (e.type === 'spawns') mobBoss.set(e.to, e.from);
  }
  // текст рецепта «Requires: Spider Slayer 7» / «Requires Bone III», если ребра unlocks нет (рецепты питомцев, слееров)
  const tierByTitle = new Map(Object.values(nodes).filter(n => n?.kind === 'collection_tier' && n.title).map(n => [n.title.toLowerCase(), n.id]));
  const SLAYER_ID = { zombie: 'zombie', spider: 'spider', wolf: 'wolf', enderman: 'enderman', blaze: 'blaze', vampire: 'vampire' };
  // «Requires: Gemstone X & HotM 6» — несколько замков через «&»
  const reqNodes = txt => String(txt || '').replace(/^Requires:?\s*/i, '').split(/\s*&\s*/).map(t => {
    t = t.trim();
    const m = /^(\w+) Slayer (?:LVL )?(\d+)$/i.exec(t);
    if (m && SLAYER_ID[m[1].toLowerCase()]) return `slayer:${SLAYER_ID[m[1].toLowerCase()]}:${m[2]}`;
    const h = /^(?:HotM|Heart of the Mountain(?: Tier)?) (\d+)$/i.exec(t);
    if (h) return `hotm:${h[1]}`;
    return tierByTitle.get(t.toLowerCase()) || null;
  }).filter(Boolean);
  const islandStage = isl => (isl ? max(ISLAND[isl] ?? null, islandReq.get(isl) ?? null) : null);
  const itemReqStage = new Map();
  for (const c of cards.values()) {
    let st = null;
    for (const r of c.requires || []) {
      const ids = r.any ? r.any.map(a => a.node) : [r.node];
      const xs = ids.map(id => nodeStage(id, nodes)).filter(x => x != null);
      if (xs.length) st = max(st, r.any ? Math.min(...xs) : xs[0]);
    }
    itemReqStage.set(c.id, st);
  }

  // ---- моб: этап и часы на одно убийство
  const mobCache = new Map();
  const mobInfo = mobId => {
    if (mobCache.has(mobId)) return mobCache.get(mobId);
    const m = nodes[mobId] || {};
    let st = null, h = null, why = '', slayer = false;
    let boss = mobBoss.get(mobId);
    for (const [re, st0, h0, w0] of MOB_OVERRIDE) {
      const mm = re.exec(mobId); if (!mm || st0 == null) { if (mm) break; continue; }
      if (st0 === 'vampire') { boss = `slayer_boss:vampire:${mm[1]}`; break; }
      const r = { st: st0, h: h0, why: w0 }; mobCache.set(mobId, r); return r;
    }
    const fl = m.floor || (boss?.startsWith('floor:') ? boss.slice(6) : null) || DUNGEON_BOSS[m.name];
    if (boss?.startsWith('slayer_boss:')) {
      const [, sl, t] = boss.split(':');
      st = nodeStage(boss, nodes); h = BOSS_HOURS[Math.min(+t, 5) - 1]; why = `${sl} T${t}`; slayer = true;
    } else if (fl && FLOOR[fl] != null) {
      st = FLOOR[fl]; h = RUN_HOURS(fl); why = fl;
    } else if (m.kind === 'sea_creature') {
      const req = (m.extra || []).join(' ');
      const fsk = /Fishing Skill (\d+)/.exec(req);
      st = max(fsk ? SKILL(+fsk[1]) : null, islandStage(m.panorama), m.fishing?.rare ? M : null) ?? E;
      h = SC_HOURS[m.fishing?.rarity] ?? 1 / 50; why = `улов ${m.fishing?.rarity || ''}`.trim();
    } else {
      const lv = +m.level || 0;
      const isl = m.island || m.panorama;
      st = max(lv ? MOB_STAGE(lv) : null, islandStage(isl)) ?? (lv ? null : N);
      h = MOB_HOURS(lv); why = lv ? `ур. ${lv}` : '';
    }
    const r = { st, h, why, slayer };
    mobCache.set(mobId, r);
    return r;
  };

  // ---- сам расчёт: итеративно (в графе есть циклы), значения только улучшаются
  const val = new Map();   // id → { gate, hours, via, how }
  const get = id => val.get(id);
  // лучший способ — с самым ранним итоговым этапом (замок + часы), при равенстве — ранний замок, потом меньше часов:
  // Digested Mosquito с T5 по 1% лучше, чем с T4 по 0,1% за 40 часов
  const better = (a, b) => {
    if (!b) return true;
    const sa = bump(a.gate, a.hours), sb = bump(b.gate, b.hours);
    return sa < sb || (sa === sb && (a.gate < b.gate || (a.gate === b.gate && a.hours < b.hours * 0.98)));
  };
  const fromCurrency = (id) => { const c = CURRENCY[id]; return c ? { gate: c.stage, hours: 1 / c.perHour, via: null, how: 'currency' } : null; };

  const CRAFTY = new Set(['craft', 'forge', 'brew', 'mutation']);
  // тир коллекции — сколько штук набрать: этап самой вещи коллекции, сдвинутый, если набирать долго
  const unlockStage = u => {
    const n = nodes[u];
    if (n?.kind === 'collection_tier' && n.amount) {
      const v = get(n.item) || get(String(n.item).replace(':', '-')) || get(String(n.item).split(':')[0]);
      // сколько набирать известно — этап по времени набора (номер тира сам по себе ничего не говорит: Ice VII — 10k льда за вечер)
      if (v) return max(bump(v.gate, n.amount * v.hours / 3), (n.tier ?? +String(u).split(':').pop()) > 3 ? E : N);
    }
    return nodeStage(u, nodes);
  };
  function gatesOf(s) {
    // замки, общие для способа: тир коллекции/скилл, открывающий рецепт; остров NPC; событие; цена
    let g = null; const why = [];
    // рецепт открывает тир коллекции или уровень скилла: замок только у крафта, не у дропа или магазина
    // hg — уровень HotM для Forge: это замок самой Forge, а не рецепта, его не снимает и покупка ингредиентов
    let ug = null, hg = null; const uwhy = [];
    if (CRAFTY.has(s.kind)) {
      const us = unlockOf.get(s.output) || [];
      // своё требование рецепта (текст) добавляется к замкам коллекции: HotM у Forge есть только в тексте
      const rn = s.req ? reqNodes(s.req) : [];
      for (const u of new Set([...us, ...rn])) { const x = unlockStage(u); if (x != null) { ug = max(ug, x); uwhy.push(u); if (u.startsWith('hotm:')) hg = max(hg, x); } }
    }
    if (s.by && nodes[`npc:${s.by}`]?.island) { const x = islandStage(nodes[`npc:${s.by}`].island); if (x != null) { g = max(g, x); } }
    if (s.where && String(s.where).startsWith('event:')) g = max(g, EVENT[s.where.slice(6)] ?? E);
    const cg = coinGate(s.coins || 0); if (cg != null) { g = max(g, cg); why.push(`${Math.round(s.coins / 1e6)}M coins`); }
    if (s.unlock) { const x = nodeStage(s.unlock, nodes); if (x != null) g = max(g, x); }
    // Kat поднимает редкость только при нужном уровне Taming (data/pet-facts.json): это замок способа
    if (s.kind === 'kat' && s.reqNode) { const x = nodeStage(s.reqNode, nodes); if (x != null) { g = max(g, x); why.push(s.reqNode); } }
    return { g, why, ug, uwhy, hg };
  }

  function evalSource(s) {
    const { g: g0, why: why0, ug, uwhy, hg } = gatesOf(s);
    // замок рецепта (тир коллекции) — только у крафта; вещь с Bazaar можно купить и без рецепта (см. ниже)
    let g = max(g0, ug), why = [...why0, ...uwhy];
    const per = 1 / (s.count || 1);
    switch (s.kind) {
      case 'craft': case 'forge': case 'anvil': case 'prestige': case 'mutation': case 'npc_shop': case 'trade': case 'kat': case 'fusion': case 'brew': {
        if ((s.inputs || []).some(i => STORE_CURRENCY.has(i.id))) return null;
        // меню Trades без NPC открывается, когда вещь уже добыта: это не первый способ получения
        if (s.kind === 'trade' && !s.by) return null;
        let gate = g, hours = 0, extra = 0, commodity = s.kind !== 'kat', unknown = 0;
        for (const i of s.inputs || []) {
          const v = get(i.id);
          if (!v) { unknown++; continue; }   // ингредиент пока неизвестен
          gate = max(gate, v.gate); hours += i.count * v.hours; if (v.own) extra += i.count * (v.own - v.hours); if (!v.commodity) commodity = false;
        }
        // Essence за престиж (Kuudra: Hot → Burning → Fiery → Infernal) — те же часы, что у валюты Essence
        for (const e of s.essence || []) {
          const cur = CURRENCY[`ESSENCE_${String(e.type).toUpperCase()}`];
          if (cur) { gate = max(gate, cur.stage); hours += (e.amount || 0) / cur.perHour; } else unknown++;
        }
        // неизвестный ингредиент рвёт путь — кроме случая, когда известная часть уже Endgame (Golden Dragon за 500M)
        if (unknown && !(gate === X)) return null;
        // сырьё у NPC тоже не бесплатное: 6,5 млн Sugar Cane для Speed Relic — это десятки миллионов монет. Готовым вещам этап даёт их цена (coinGate)
        if (s.kind === 'npc_shop' && !(s.inputs || []).length) { commodity = true; if (!GEAR_KINDS.has(cards.get(s.output)?.kind)) hours = COIN_HOURS(s.coins || 0); }
        // товар с Bazaar (вся цепочка из массовых материалов): рецепт не нужен, его покупают — замок тира коллекции снимаем
        if (commodity && !unknown && ug != null && CRAFTY.has(s.kind) && cards.get(s.output)?.kind === 'material' && !cards.get(s.output)?.flags?.soulbound) {
          gate = max(g0, hg); for (const i of s.inputs || []) { const v = get(i.id); if (v) gate = max(gate, v.gate); }
          why = hg != null ? [...why0, ...uwhy.filter(u => u.startsWith('hotm:'))] : why0;
        }
        if (s.kind === 'mutation') gate = max(gate, nodeStage('garden:7', nodes));
        if (s.kind === 'fusion' && !(s.inputs || []).length) gate = max(gate, islandStage(s.where));
        if (gate == null) gate = N;
        return { gate, hours: hours * per, ...(extra ? { own: (hours + extra) * per } : {}), how: s.kind, commodity: commodity && !unknown, why: unknown ? [...why, 'часть ингредиентов без данных'] : why };
      }
      case 'drop': {
        const mi = mobInfo(`mob:${s.by}`);
        if (mi.st == null) return null;
        let p = s.chance > 0 && s.chance <= 1 ? s.chance : 1;
        // «3% per Summoning Eye» (драконы: в среднем 2 глаза свои), «0.0054% per Hit» (Bal: ~200 ударов за бой)
        const pm = /([\d.]+)%\s*per\s*(Summoning Eye|Hit)/i.exec(s.chanceText || '');
        if (pm) { const x = +pm[1] / 100; p = Math.min(1, /eye/i.test(pm[2]) ? x * 2 : 1 - (1 - x) ** 200); }
        else if (!(s.chance > 0)) {
          // шанс только текстом (вики): «0-0.08%*» — середина диапазона, «1/500» — дробь, «12%» — как есть
          const t = String(s.chanceText || ''), r = /([\d.]+)\s*[-–]\s*([\d.]+)\s*%/.exec(t), q = /([\d.]+)\s*%/.exec(t), f = /1\s*\/\s*([\d,]+)/.exec(t);
          if (r) p = Math.max(1e-5, (+r[1] + +r[2]) / 200); else if (q) p = Math.max(1e-5, +q[1] / 100); else if (f) p = 1 / +f[1].replace(/,/g, '');
          p = Math.min(1, p);
        }
        // за раз падает не по одной: Sven Packmaster IV даёт 16–32 Wolf Tooth
        const n = s.amount?.min > 0 && s.amount.max >= s.amount.min ? (s.amount.min + s.amount.max) / 2 : s.count || 1;
        return { gate: max(g, mi.st), hours: (mi.h / p / n) * (p < 0.05 ? RARE_SPEEDUP : 1), how: 'drop', commodity: p >= 0.05, boss: !!mi.slayer, why: [mi.why, p < 1 ? `шанс ${+(p * 100).toPrecision(2)}%` : ''].filter(Boolean) };
      }
      case 'hunt': {
        if (s.by) { const mi = mobInfo(`mob:${s.by}`); if (mi.st != null) return { gate: max(g, mi.st, islandStage('safari') ?? null), hours: mi.h * 3, how: 'hunt', why: [mi.why] }; }
        const st = islandStage(s.where); return st == null ? null : { gate: max(g, st), hours: 1 / 20, how: 'hunt', why: [] };
      }
      case 'dungeon_chest': {
        const f = String(s.where || '').split(':')[1];
        if (FLOOR[f] == null) return null;
        const p = s.chance > 0 && s.chance <= 1 ? s.chance : 0.5;
        return { gate: max(g, FLOOR[f]), hours: (RUN_HOURS(f) / p) * (p < 0.05 ? RARE_SPEEDUP : 1), how: 'dungeon_chest', commodity: p >= 0.05, why: [f, `шанс ${+(p * 100).toPrecision(2)}%`] };
      }
      case 'kuudra_chest': {
        const t = String(s.where || '').split(':')[1];
        const p = s.chance > 0 && s.chance <= 1 ? s.chance : 0.3;
        return { gate: max(g, KUUDRA[t] ?? L), hours: (KUUDRA_HOURS / p) * (p < 0.05 ? RARE_SPEEDUP : 1), how: 'kuudra_chest', commodity: p >= 0.05, why: [`Kuudra ${t}`] };
      }
      case 'fishing': {
        const w = String(s.where || '');
        const isl = w.startsWith('island:') ? w.slice(7) : null;
        let st = w === 'lava' ? M : w.startsWith('event:') ? (EVENT[w.slice(6)] ?? E) : isl ? (islandStage(isl) ?? M) : E;
        if (s.category === 'Trophy Fish' || s.category === 'Trophy Frog') st = max(st, M);
        return { gate: max(g, st), hours: 1 / 30, how: 'fishing', commodity: true, why: [w] };
      }
      case 'found': {
        const st = max(islandStage(s.where) ?? (s.where === 'dynamic' ? N : null), s.stage != null ? ST(s.stage) : null, ...(s.req || []).map(r => nodeStage(r, nodes)));
        // награда за заход в Crystal Nucleus (Divan's Alloy — 0,09%): часы захода ÷ шанс; редкую RNG-метр приближает примерно вдвое. own — столько же и без
        // Bazaar: темп заходов известен, и цена вещи на рынке его не сокращает (Divan Fragment — ~1,8 ч заходов, а купить — четверть часа дохода)
        const run = s.run === 'nucleus' ? (NUCLEUS_HOURS / s.chance) * (s.chance < 0.05 ? RARE_SPEEDUP : 1) * per : 0;
        if (st != null && run) return { gate: max(g, st), hours: run, own: run, how: 'found', commodity: s.chance >= 0.05, why: [s.zone, `шанс ${+(s.chance * 100).toPrecision(2)}%`] };
        return st == null ? null : { gate: max(g, st), hours: RAW_HOURS, how: 'found', commodity: true, why: [s.where, s.zone].filter(Boolean) };
      }
      case 'event': {
        const ev = String(s.where || '').split(':')[1];
        return { gate: max(g, EVENT[ev] ?? E), hours: EVENT_HOURS, how: 'event', why: [ev] };
      }
      case 'lore': case 'obtainment': {
        const t = textStage(s.kind === 'lore' ? s.where : s.text);
        return t ? { gate: max(g, t.stage), hours: EVENT_HOURS, how: 'text', why: [t.note || t.text], ...(t.wait ? { wait: t.wait } : {}) } : null;
      }
      default: return null;
    }
  }

  const srcOf = new Map();
  // этап — для обычного профиля: способы только для Stranded и т. п. (modes) в путь не идут
  for (const c of cards.values()) srcOf.set(c.id, (c.sources || []).map(id => sources[id]).filter(s => s && !s.modes));
  for (const id of Object.keys(CURRENCY)) if (cards.has(id)) val.set(id, fromCurrency(id));

  for (let pass = 0; pass < 40; pass++) {
    let changed = false;
    for (const c of cards.values()) {
      if (CURRENCY[c.id]) continue;
      if (factOf(c.id)?.none) continue;   // вещи нет в обычной игре (legacy, Bingo, разовое событие) — этапа нет
      const prev = get(c.id);
      let best = null;
      const list = srcOf.get(c.id);
      // текст «где взять» — только когда ни один способ с данными не сработал
      const real = list.filter(s => s.kind !== 'lore' && s.kind !== 'obtainment').map(s => [s, evalSource(s)]).filter(x => x[1]);
      // общий способ «событие» без шанса — только если нет дропа/сундука с шансом (Crown of Greed — редкий дроп Diana, а не «просто событие»)
      if (real.some(x => x[1].how !== 'event') && real.some(x => x[1].how === 'event')) for (let k = real.length - 1; k >= 0; k--) if (real[k][1].how === 'event') real.splice(k, 1);
      // факт из data/stage-facts.json — такой же способ, как остальные (часто единственный)
      const f = factOf(c.id);
      if (f && f.stage != null) {
        // факт сверен с вики — он точнее общих правил, поэтому заменяет остальные способы
        let gate = f.stage, hours = f.hours, extra = 0, ok = true;
        for (const i of f.inputs) { const v = get(i.id); if (!v) { ok = false; break; } gate = max(gate, v.gate); hours += (i.count || 1) * v.hours; if (v.own) extra += (i.count || 1) * (v.own - v.hours); }
        if (ok) { real.length = 0; real.push([{ id: `fact:${c.id}`, kind: 'fact' }, { gate, hours, ...(extra ? { own: hours + extra } : {}), how: 'fact', check: f.check, why: [f.how].filter(Boolean), ...(f.wait ? { wait: f.wait } : {}) }]); }
      }
      const pairs = real.length ? real : list.map(s => [s, evalSource(s)]);
      for (const [s, r] of pairs) {
        if (!r) continue;
        // книги чар I–V: стол зачарований; Anvil (две книги уровнем ниже) — тоже способ
        // у собранного из материалов часы — их сумма (Drill Engine NPC берёт за 5 884 монеты, а материалов в нём на миллионы); лут боссов Slayer NPC берёт за 1 монету
        const cap = r.commodity && !NPC_TOKEN.has(c.id) && !(s.inputs || []).length && !r.boss && c.npcSell > 0 && !c.flags?.soulbound && !GEAR_KINDS.has(c.kind) ? COMMODITY_HOURS(c.npcSell) : Infinity;
        const cand = { gate: r.gate, hours: Math.min(r.hours, cap), ...(r.own > Math.min(r.hours, cap) * 1.05 ? { own: r.own } : {}), via: s.id, how: r.how, why: r.why, commodity: !!r.commodity, check: !!r.check, ...(r.boss && r.commodity ? { boss: true } : {}), ...(r.wait ? { wait: r.wait } : {}) };
        if (better(cand, best)) best = cand;
      }
      // лут босса Slayer набирают на старших тирах, а не на первом, с которого он падает: этап — по первому, часы — по лучшему тиру до Late
      if (best?.boss) best.hours = Math.min(...pairs.filter(([, r]) => r?.boss && r.commodity && r.gate <= Math.max(best.gate, L)).map(([, r]) => r.hours));
      if (best && (!prev || prev.gate !== best.gate || Math.abs(prev.hours - best.hours) > 1e-9 * (1 + prev.hours) || Math.abs((prev.own || 0) - (best.own || 0)) > 1e-9 * (1 + (prev.own || 0)) || prev.via !== best.via)) { val.set(c.id, best); changed = true; }
    }
    if (!changed) break;
  }

  // ---- итог: требования вещи — нижняя граница, долгая цепочка сдвигает этап
  const out = new Map();
  for (const c of cards.values()) {
    const fn = factOf(c.id)?.none;
    if (fn) { out.set(c.id, { gate: null, hours: 0, stage: null, via: null, how: 'none', none: fn, why: [factOf(c.id).how].filter(Boolean) }); continue; }
    const v = get(c.id), req = itemReqStage.get(c.id);
    if (!v && req == null) continue;
    const gate = max(v?.gate ?? null, req);
    const hours = v?.hours ?? 0;
    const stage = bump(gate, hours);
    const why = [...(v?.why || [])];
    if (req != null && (v?.gate == null || req > v.gate)) why.push('требования');
    if (stage > gate) why.push(`~${Math.round(hours)} ч`);
    // agree: расчёт сверен вручную и расходится с Hypixel game_stage сознательно (почему — в тексте факта)
    const agree = factOf(c.id)?.agree || null;
    out.set(c.id, { gate, hours, ...(v?.own ? { own: v.own } : {}), stage, via: v?.via || null, how: v ? v.how : 'requires', check: !!v?.check, why, ...(v?.wait ? { wait: v.wait } : {}), ...(agree ? { agree } : {}) });
  }
  return out;
}
