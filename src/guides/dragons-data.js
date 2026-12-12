// Факты для гайда «Драконы и Zealots» (The End). Сверено 05.12.2026 по hypixelskyblock.minecraft.wiki
// («Ender Dragon» правка 29.11.2026, «Summoning Eye», «Special Zealot», «Draconic Altar» правки 21.11.2026); раньше 28.11.2026 по fandom:
// «Ender Dragon» (таблицы вариантов, Dragon Weight, Major Loot — правка весов 2025/Sep 2), «Summoning Eye», «Zealot»,
// «Dragon's Nest», «Remnant of the Eye», «Dragon Armor», «Draconic Altar», «Tutorial:Dragon Fights Guide», «Ender Dragon Pet».
// Названия и id предметов — NEU-REPO. Ключи боёв в API — как у SkyCrypt (player_stats.end_island.dragon_fight, kills.<тип>_dragon).

import MOB_FACTS from '../catalog/data/mob-facts.json' with { type: 'json' };
const spawn = key => MOB_FACTS[`${key}_ENDER_DRAGON_BOSS`].spawnChance;

// Варианты дракона: HP, особенность, предмет только с этого дракона; шанс появления — из справочника (catalog/data/mob-facts.json, spawnChance)
export const DRAGONS = [
  { key: 'protector', name: 'Protector', hp: 9_000_000, note: 'получает меньше урона', chance: spawn('PROTECTOR'), set: 'PROTECTOR_DRAGON', bonus: 'Defense растёт, когда мало HP' },
  { key: 'old', name: 'Old', hp: 15_000_000, note: 'больше всех HP, самый медленный', chance: spawn('OLD'), set: 'OLD_DRAGON', bonus: 'усиливает Growth, Protection и др. чары брони' },
  { key: 'wise', name: 'Wise', hp: 9_000_000, note: 'чаще Fireball и Lightning (+20% урона)', chance: spawn('WISE'), set: 'WISE_DRAGON', bonus: 'способности на 1/3 дешевле по мане' },
  { key: 'unstable', name: 'Unstable', hp: 9_000_000, note: 'бьёт молнией рядом, может взорваться при смерти', chance: spawn('UNSTABLE'), set: 'UNSTABLE_DRAGON', bonus: 'иногда бьёт мобов молнией', only: 'DRAGON_NEST_TRAVEL_SCROLL' },
  { key: 'young', name: 'Young', hp: 7_500_000, note: 'меньше всех HP, самый быстрый', chance: spawn('YOUNG'), set: 'YOUNG_DRAGON', bonus: '+70% Speed выше половины HP', only: 'DRAGON_SCALE' },
  { key: 'strong', name: 'Strong', hp: 9_000_000, note: 'Rush и касание +20% урона', chance: spawn('STRONG'), set: 'STRONG_DRAGON', bonus: 'усиливает Aspect of the End' },
  { key: 'superior', name: 'Superior', hp: 12_000_000, note: 'все умения сразу, самый редкий', chance: spawn('SUPERIOR'), set: 'SUPERIOR_DRAGON', bonus: '+5% к статам и +50% урона Aspect of the Dragons', only: 'DRAGON_HORN' },
];

export const SLOTS = ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'];
// Сколько фрагментов на часть брони (крафт без требований коллекции)
export const FRAGS_PER = { HELMET: 50, CHESTPLATE: 80, LEGGINGS: 70, BOOTS: 40 };

// Вклад (Dragon Weight) за место по урону; 100 за каждый свой глаз и до 100 за долю урона от лидера
export const PLACE_WEIGHT = [
  { place: '1 место', w: 300, share: 100 }, { place: '2 место', w: 250, share: 60 }, { place: '3 место', w: 200, share: 45 },
  { place: '4 место', w: 125, share: 30 }, { place: '5 место', w: 110, share: 25 }, { place: '6–8 место', w: 100, share: 20 },
  { place: '9–10 место', w: 90, share: 15 }, { place: '11–12 место', w: 80, share: 10 },
  { place: '13–25 место и ниже (урон больше 1)', w: 70, share: 5 }, { place: 'урона нет', w: 10, share: 0 },
];
// share — примерная добавка за долю урона от лидера (100 × твой урон / урон первого места) для калькулятора

// Главный дроп: проверяется по порядку, от самого высокого порога. Получил одну вещь — остальные уже не выпадут,
// а из вклада вычитается её порог. Шанс питомца — с патча 0.28 (вики Ender Dragon Pet, история). chance(eyes, type) — базовый шанс; Magic Find множит его (×(1 + MF/100)), у питомца ещё и Pet Luck.
export const MAJOR = [
  { id: 'ENDER_DRAGON;4', label: 'Ender Dragon (Legendary)', pet: true, req: 450, chance: e => e * 0.00025, text: '0,025% за каждый свой глаз' },
  { id: 'ENDER_DRAGON;3', label: 'Ender Dragon (Epic)', pet: true, req: 449, chance: e => e * 0.00125, text: '0,125% за каждый свой глаз' },
  { id: 'DRAGON_HORN', req: 448, chance: (e, t) => (t === 'superior' ? 0.3 : 0), text: '30%, только Superior' },
  { id: 'ASPECT_OF_THE_DRAGON', req: 447, chance: (e, t) => (t === 'superior' ? 0 : e * 0.03), text: '3% за каждый свой глаз, кроме Superior' },
  { id: 'DRAGON_CLAW', req: 446, chance: e => e * 0.02, text: '2% за каждый свой глаз' },
  { slot: 'CHESTPLATE', req: 410, chance: () => 0.3, text: '30%' },
  { slot: 'LEGGINGS', req: 360, chance: () => 0.3, text: '30%' },
  { id: 'DRAGON_SCALE', req: 296, chance: (e, t) => (t === 'young' ? 0.3 : 0), text: '30%, только Young' },
  { slot: 'HELMET', req: 295, chance: () => 0.3, text: '30%' },
  { slot: 'BOOTS', req: 290, chance: () => 0.3, text: '30%' },
  { id: 'DRAGON_NEST_TRAVEL_SCROLL', req: 250, chance: (e, t) => (t === 'unstable' ? 0.35 : 0), text: '35%, только Unstable' },
];
export const FRAG_WEIGHT = 22; // остаток вклада → фрагменты (22), Enchanted Ender Pearl (15), Ender Pearl (5)
export const FRAG_MAX = 32;    // по вики за бой выпадает 3–32 фрагмента

// Special Zealot: базовый шанс и что его повышает (вики «Special Zealot», таблица Spawn Rate Bonus).
// Строку «убит не с одного удара ×1,111» вики убрала: вместо неё Pity без точных чисел.
export const ZEALOT = {
  base: 420, bruiser: 380,
  boosts: [
    ['Zealot Bruiser', '×1,105 (1 из 380)'],
    ['Enderman Legendary 100 уровня', '×1,25 (1 из 336)'],
    ['Перк Zealuck (Dragon Essence) I–V', '×1,02…×1,1 (на V уровне 1 из 382)'],
    ['Tracking', '+1% за каждое очко'],
    ['Pity', 'шанс растёт, пока Special Zealot долго не выходит'],
  ],
};

// Другие источники Summoning Eye (запасной список, когда справочника нет; с ним блок строится по его дропу)
export const EYE_SOURCES = [
  ['Special Zealot', '100% с каждого', 'появляется после убийства Zealot: 1 из 420, с Zealot Bruiser 1 из 380'],
  ['Voidgloom Seraph II / III / IV', '1%', 'нужен Enderman Slayer 2'],
  ['Voidling Extremist', '0,08%', 'в Void Sepulture; Voidling Fanatic 0,04%'],
  ['Draconic Altar (Void Slate)', '4,82% в бонусе за часть Dragon Armor', '4,71% за Aspect of the Dragons, 1% за броню Ender'],
];

// Падает помимо главной вещи (вики «Ender Dragon», Other Drops и Additional Loot)
export const EXTRA_LOOT = [
  { id: 'SUPERIOR_FRAGMENT', name: 'Dragon Fragment', open: false, chip: '22 вклада за штуку', text: 'Остаток вклада после главной вещи идёт во фрагменты того же дракона: от 3 до 32 за бой.' },
  { id: 'ENCHANTED_ENDER_PEARL', chip: '15 вклада за штуку', priced: true, text: 'Что не ушло во фрагменты: до 4 штук, затем Ender Pearl по 5 вклада.' },
  { id: 'ESSENCE_DRAGON', chip: 'всегда', priced: true, text: '5 Dragon Essence с любого дракона, 10 с Superior.' },
  { id: 'ATTRIBUTE_SHARD_DRAGON_ESSENCE;1', chip: 'вклад от 125', text: 'Draconic Shard падает всегда при вкладе от 125, сам вклад не тратит.' },
  { id: 'DYE_PEARLESCENT', chip: '0,001%', priced: true, text: 'Pearlescent Dye: 0,001% с любого дракона и 0,004% с Superior, порога вклада нет.' },
];
// Гарантированный жемчуг за место по урону: [место, Ender Pearl, Enchanted Ender Pearl]
export const PEARLS = [
  ['1 место', 30, 7], ['2 место', 25, 6], ['3 место', 22, 5], ['4 место', 20, 4], ['5 место', 18, 3],
  ['6–12 место', 15, 2], ['13–18 место', 12, 1], ['19–25 место', 10, 0], ['ниже 25, урон больше 1', 8, 0], ['урона нет', 5, 0],
];
// Атаки дракона: весь урон True Damage, ниже половины HP дракон бьёт в полтора раза сильнее
export const ATTACKS = [
  { name: 'Rush', dmg: '2 000 + 550 True Damage', text: 'Дракон летит в игрока и отбрасывает. У Strong и Superior сильнее на 20% и 15%.' },
  { name: 'Fireball', dmg: '1 700 + 200 True Damage', text: 'Зависает и стреляет залпом: взрыв задевает всех рядом и подбрасывает. У Wise сильнее на 20%.' },
  { name: 'Lightning', dmg: '1 700 + 200 True Damage', text: 'Останавливается и бьёт молнией сверху. Блок над головой спасает полностью.' },
  { name: 'Касание', dmg: '50% Health + 2 000', text: 'Столкновение с драконом в полёте. Ниже половины HP дракона весь его урон выше в полтора раза.' },
];
export const CRYSTALS = { count: 6, heal: 0.3, range: 32, damage: 1000, respawns: 3 };
// Draconic Altar: Dragon Essence за часть брони и бонус (45% случаев, до +10% с Endermite Mythic)
export const ALTAR = {
  bonus: 0.45, eye: 0.0482, aotd: 0.0471,
  essence: { HELMET: 25, CHESTPLATE: 40, LEGGINGS: 35, BOOTS: 20 },
  rolls: [['15–20 фрагментов того же дракона', 0.8193], ['Ritual Residue', 0.1084], ['Summoning Eye', 0.0482], ['Dragon Horn', 0.0241]],
};
// Шанс Superior по числу рекомбобулированных глаз в алтаре (вики «Summoning Eye»)
export const RECOMB_SUPERIOR = [[0, 0.04], [1, 0.125], [2, 0.25], [4, 0.5], [6, 0.75], [8, 1]];
