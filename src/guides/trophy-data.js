// Механика трофейной рыбалки (Crimson Isle). Источники, сверено 23.11.2026:
//  • NEU-REPO: описания *_BRONZE.json (условия), предметы Odger's Tooth, Hunter Armor, Hot Bait, Corrupted Bait,
//    Trophy Line, книги Charm I–VI.
//  • hypixel-skyblock.fandom.com (правки 2026 года): Trophy Fish, Trophy Chance, Odger, Essence Shops/Gold и /Diamond:
//    шансы видов, тиры, гарантия 100/600, окно Gusher 7–16 минут, Golden Fish 8–12 мин, разделка у Odger.
//  • SkyHanni-REPO constants/TrophyFish.json: базовые шансы и разделка — совпадают с fandom (Lavahorse на алмазе 24;
//    у NEU там 40, это его ошибка: две другие базы и вики сходятся на 24).
//  • Новая вики hypixelskyblock.minecraft.wiki недоступна из России (и с ПК, и из облака), официальная wiki.hypixel.net
//    закрыта Hypixel в июле 2026, поэтому сверка идёт по fandom. Сервер раз в сутки проверяет, не правили ли эти страницы
//    после сверки (server/wiki/watch.js), и тогда гайд показывает пометку.

// Сверка 07.12.2026 (Trophy Fish/List): добавлены Chilled to the Bone (Skeleton Fish), Gold Bait (Golden Fish), −50% Fishing Speed
// у Corrupted Bait; у Gusher список пишет зону Blazing Volcano и 10–15 минут, страница Trophy Fish и Blazing Volcano — 7–16 минут без зоны.

// Сверка 05.12.2026 с hypixelskyblock.minecraft.wiki (Trophy Fish, Trophy Fish/List, Trophy Chance): стат в игре
// называется Trophy Chance; шансы видов, тиры, гарантия и предел 150 совпали. Расхождение одно: Volcanic Stonefish
// на вики 4%, в SkyHanni-REPO 3% — оставлено 3% до проверки в игре.

import fs from 'node:fs';

// Таблица видов, броски тира и гарантия лежат в справочнике: из них же карточка рыбы в вики берёт «Как получить»
const FACTS = JSON.parse(fs.readFileSync(new URL('../catalog/data/trophy-facts.json', import.meta.url), 'utf8'));

/** Тиры: шанс каждого броска (сверху вниз: алмаз → золото → серебро, иначе бронза) и итоговая доля. */
export const TIER_ROLL = FACTS._rules.roll;
/** Charm даёт +2% за уровень к каждому броску тира, кроме бронзы (Charm V: 0,2% → 0,22%). */
export const CHARM_PER_LVL = 0.02;
/** Midas Lure (Gold Essence, Marigold в Royal Mines) и Radiant Fisher (Diamond Essence, Gemma в Crystal Nucleus): +2% за уровень, до X. */
export const PERK_PER_LVL = 0.02;
/** Гарантия: N-й улов этого вида — гарантированно такой тир, если его ещё не было. */
export const PITY = FACTS._rules.pity;
/** Предел стата Trophy Chance. */
export const TFC_CAP = 150;

/**
 * 18 видов: base — базовый шанс вида за один улов (доля), cond — точное условие, spot — где стоять, zones — зоны Crimson Isle,
 * group — к какой «точке» относится (для комбо), hard — почему вид трудный (если трудный).
 * Таблица лежит в справочнике (catalog/data/trophy-facts.json): из неё же карточка рыбы в вики берёт «Как получить».
 */
export const TROPHY_INFO = Object.fromEntries(Object.entries(FACTS).filter(([k]) => !k.startsWith('_')));

/** Точки, где условия нескольких видов выполняются одновременно. */
export const SPOTS = {
  volcano: { title: 'Blazing Volcano', text: 'Встань на уступ на 8+ блоков выше лавы рядом с гейзером: клюют Steaming-Hot Flounder, Flyfish и Volcanic Stonefish. Если ещё и не подсекать 20 секунд, добавится Slugfish, а после извержения ещё и Gusher.' },
  sulphur: { title: 'Sulphur Ore', text: 'Лава, у которой ты стоишь в 4 блоках от Sulphur Ore. Тут Sulphur Skitter (30%) и всё, что ловится везде.' },
  marsh: { title: 'Mystic Marsh', text: 'Moldfin. На западном краю зоны рядом с вулканом заодно клюёт Volcanic Stonefish.' },
  desert: { title: 'Burning Desert', text: 'Skeleton Fish.' },
  stronghold: { title: 'Stronghold', text: 'Soul Fish.' },
  dojo: { title: 'Dojo', text: 'Karate Fish.' },
  obf: { title: 'Цепочка Obfuscated', text: 'Corrupted Bait → Obfuscated 1 → (как наживка) Obfuscated 2 → (как наживка) Obfuscated 3. Наживка тратится на каждый улов, даже если клюнуло другое.' },
  vanille: { title: 'Starter Lava Rod', text: 'Vanille: отдельная удочка без зачарований.' },
  any: { title: 'Любая лава', text: 'Blobfish, Lavahorse, Slugfish, Mana Ray, Gusher и Golden Fish ловятся где угодно, параллельно с остальным.' },
};

/** Откуда берётся Trophy Chance (числа: fandom «Trophy Chance», NEU). */
export const TFC_SOURCES = {
  rods: { STARTER_LAVA_ROD: 5, MAGMA_ROD: 15, INFERNO_ROD: 20, HELLFIRE_ROD: 25 },
  // Тир-бонус Odger's Blessing за 1/2/3/4 надетые части
  hunter: { BRONZE_HUNTER: [0, 3, 4, 5], SILVER_HUNTER: [0, 5, 7.5, 10], GOLD_HUNTER: [0, 10, 15, 20], DIAMOND_HUNTER: [0, 20, 25, 30] },
  teeth: { ODGERS_BRONZE_TOOTH: 1, ODGERS_SILVER_TOOTH: 2, ODGERS_GOLD_TOOTH: 3, ODGERS_DIAMOND_TOOTH: 4 },
  kuudraPet: { COMMON: 0, UNCOMMON: 15, RARE: 15, EPIC: 20, LEGENDARY: 20, MYTHIC: 20 },
  hotBait: 5, trophyLine: 5, hotspot: 5, hotspotSinker: 5, attributePerLvl: 2, umberella: 5,
  // Звезда за Crimson Essence поднимает Trophy Chance удочки (вики, Trophy Chance, сверено 06.12.2026)
  rodStar: { MAGMA_ROD: 0.3, INFERNO_ROD: 0.4, HELLFIRE_ROD: 0.5 },
};

/**
 * Лавовые удочки по порядку (вики, страницы удочек, сверено 06.12.2026): Fishing Speed без улучшений, предел звёзд,
 * требования и крафт из предыдущей удочки. craft — варианты [[id, штук], …]: любой один вариант плюс прежняя удочка.
 */
export const LAVA_RODS = {
  STARTER_LAVA_ROD: { speed: 10, stars: 0, next: 'MAGMA_ROD' },
  MAGMA_ROD: { speed: 40, stars: 3, lvl: 27, coll: 'Magmafish IV', craft: [[['MAGMA_FISH_SILVER', 10]]], fresh: true, next: 'INFERNO_ROD' },
  INFERNO_ROD: { speed: 50, stars: 7, lvl: 30, coll: 'Magmafish VIII', craft: [[['MAGMA_FISH_GOLD', 16]]], next: 'HELLFIRE_ROD' },
  HELLFIRE_ROD: { speed: 60, stars: 10, lvl: 35, coll: 'Magmafish XII', craft: [[['MAGMA_FISH_GOLD', 80]], [['MAGMA_FISH_DIAMOND', 4]]], next: null },
};
/** Hot Bait кроме Trophy Chance даёт Fishing Speed (вики, Hot Bait). */
export const HOT_BAIT_SPEED = 15;
/** Reforge Pitchin': Fishing Speed по редкости удочки (вики, Module:Reforge/Data); ставится с Mining 18, 100 000 монет. */
export const PITCHIN = { stone: 'PITCHIN_KOI', reforge: 'pitchin', mining: 18, apply: 100_000, speed: { COMMON: 1, UNCOMMON: 2, RARE: 4, EPIC: 6, LEGENDARY: 8, MYTHIC: 10, DIVINE: 12 } };
/** Лески Roddy: в слоте стоит одна, Trophy Line заменит другую. */
export const ROD_LINES = ['SPEEDY_LINE', 'SHREDDED_LINE', 'TROPHY_LINE', 'TITAN_LINE'];

/**
 * Темп рыбалки по Fishing Speed (вики, Fishing Speed, сверено 05.12.2026): до поклёвки 10–20 с (в среднем 15),
 * Fishing Speed убирает долю стат/предел (предел на Crimson Isle 350), потом 1–4 с подплывает рыба и ~1,5 с на подсечку и заброс.
 * Golden Fish появляется на 8–12 минуте рыбалки и ещё вываживается: в среднем одна за ~11 минут.
 */
export const PACE = { speedCap: 350, baseWait: 15, approach: 2.5, recast: 1.5, slugWait: 20, slugPetWait: 10, goldenMinutes: 11, defaultSpeed: 100 };
/** Секунд на один улов при таком Fishing Speed; minWait — сколько поплавок обязан пролежать (Slugfish). */
export function catchSeconds(speed = 0, minWait = 0) {
  const wait = PACE.baseWait * (1 - Math.min(Math.max(0, speed), PACE.speedCap) / PACE.speedCap) + PACE.approach;
  return Math.max(wait, minWait) + PACE.recast;
}
export const catchesPerHour = (speed, minWait = 0) => 3600 / catchSeconds(speed, minWait);
