// Equipment (Necklace, Cloak, Belt, Gloves/Bracelet) по занятиям для гайдов: что надеть, как улучшить, на что сменить.
// Лестницы и требования сверены 28.11.2026 с официальной вики (hypixelskyblock.minecraft.wiki/w/Equipment),
// reforge-камни для Equipment — NEU constants/reforgestones.json, чары — вики (Green Thumb, Cayenne, Prosperity).
// Рецепт следующей вещи берётся из NEU (крафт или Forge), запасы — Sacks и все хранилища игрока.
import { itemAccess } from '../calc/item-access.js';
import { tx } from '../../i18n/msg.js';
import { fmtCoins } from '../advisor/lib/util.js';
import { extractRecipes } from '../market/util.js';
import { stockOf } from '../market/forge.js';
import { howToGet } from './gathering-util.js';
import { memberGardenLevel } from '../calc/garden-level.js';

export const SLOTS = [
  { key: 'necklace', name: 'Necklace' },
  { key: 'cloak', name: 'Cloak' },
  { key: 'belt', name: 'Belt' },
  { key: 'gloves', name: 'Gloves / Bracelet' },
];

const RARITY = ['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY', 'MYTHIC'];

/**
 * Ступень лестницы слота: id, why (что даёт), req (требование), how (если база NEU говорит мало),
 * event: вещь из события или особого места (не советуем шагом, но показываем, если уже есть),
 * boss: только для этого слеера.
 * req: { hotm } | { skill, lvl } | { garden, skill?, lvl? } | { slayer, lvl } | { floor }.
 */
const S = (id, why, req = null, extra = {}) => ({ id, why, req, ...extra });

const MOLTEN_HOW = { how: 'сундуки Kuudra (любой тир)' };
// Боевые роли: у каждой своя лестница и reforge. По умолчанию — роль по классу Dungeons из профиля
const C22 = { skill: 'combat', lvl: 22 };
const ROLE = {
  dmg: { label: 'Урон', why: 'Strength и Crit Damage' },
  surv: { label: 'Выживаемость', why: 'Health, Defense и True Defense' },
  mage: { label: 'Mage', why: 'Intelligence для урона способностями' },
};
const RF = {
  dmg: { name: 'Strengthened', stone: 'SEARING_STONE', why: 'Strength и Crit Damage' },
  crit: { name: 'Waxed', stone: 'BLAZE_WAX', why: 'Crit Chance, если его не хватает до 100%' },
  surv: { name: 'Fortified', stone: 'METEOR_SHARD', why: 'больше всего Defense' },
  mage: { name: 'Glistening', stone: 'SHINY_PRISM', why: 'Intelligence' },
};
const MOLTEN_WHY = '+20 Strength, +30 Health, +20 Defense; в Kuudra ещё −5% урона за каждую часть';
const CAYENNE = { name: 'Cayenne', key: 'cayenne', why: 'Health и True Defense от Accessory Power', how: 'крафт: Wood Singularity, Enchanted Iron Block, Chili Pepper' };
const C12 = { skill: 'combat', lvl: 12 };
const ENDER_WHY = '+15 Health, +10 Defense; на End Island вдвое больше';
const DRAGONFADE = S('DRAGONFADE_CLOAK', '+5 Strength, +30 Health, +5 Defense; на End Island втрое больше, урон по драконам ×1,01', { skill: 'combat', lvl: 15 });
const RIFT_NECK = S('RIFT_NECKLACE_OUTSIDE', 'при 8 Timecharms: +25 Strength, +150 Health, +30 Defense, +85 Intelligence; с каждым Timecharm сильнее', null, { how: 'Elise в Rift; статы растут с числом Timecharms, максимум на 8' });
// Данжевое Equipment работает и вне данжей (без бонуса звёзд, на базовых статах). Не советуем его шагом
// вне гайда Dungeons, но если оно уже есть — слот не пустой, а следующая ступень — то, что реально сильнее
const DUNG = {
  sa: S('SHADOW_ASSASSIN_CLOAK', '+20 Strength, +3 Speed', { floor: 5 }, { alt: true }),
  saStar: S('STARRED_SHADOW_ASSASSIN_CLOAK', '+25 Strength, +5 Speed', { floor: 5 }, { alt: true }),
  bone: S('BONE_NECKLACE', '+35 Defense, +3% Crit Chance, до +30 Defense от врагов рядом', { floor: 4 }, { alt: true }),
  boneStar: S('STARRED_BONE_NECKLACE', '+45 Defense, +5% Crit Chance, до +30 Defense от врагов рядом', { floor: 4 }, { alt: true }),
  adapt: S('ADAPTIVE_BELT', '+5 Strength, +10 Health, +5 Defense и бонус класса (Berserk: +10 Strength)', { floor: 2 }, { alt: true }),
  adaptStar: S('STARRED_ADAPTIVE_BELT', '+10 Strength, +15 Health, +10 Defense и бонус класса (Berserk: +10 Strength)', { floor: 2 }, { alt: true }),
  soul: S('SOULWEAVER_GLOVES', '+10 Strength, +10% Crit Damage', { floor: 6 }, { alt: true }),
};
const DMG_SLOTS = {
  necklace: [
    DUNG.bone, DUNG.boneStar,
    S('MOLTEN_NECKLACE', MOLTEN_WHY, C22, MOLTEN_HOW),
    RIFT_NECK,
  ],
  cloak: [
    DUNG.sa,
    S('MOLTEN_CLOAK', MOLTEN_WHY, C22, MOLTEN_HOW),
    DUNG.saStar,
    S('DESTRUCTION_CLOAK', '+20 Strength, +20 Crit Damage, +60 Health, +15 Defense, +2 Combat Wisdom; ×1,025 урона по слеерским боссам и минибоссам', { slayer: 'blaze', lvl: 5 }),
    S('ANNIHILATION_CLOAK', '+25 Strength, +25 Crit Damage, +80 Health, +20 Defense, +4 Combat Wisdom; ×1,05 урона по слеерским боссам и минибоссам', { slayer: 'blaze', lvl: 7 }),
  ],
  belt: [
    DUNG.adapt,
    S('MOLTEN_BELT', MOLTEN_WHY, C22, MOLTEN_HOW),
    DUNG.adaptStar,
    S('THE_PRIMORDIAL', '+15 Strength, +20% Crit Damage; босс слеера иногда возрождается ещё раз', { slayer: 'spider', lvl: 8 }),
  ],
  gloves: [
    S('MOLTEN_BRACELET', MOLTEN_WHY, C22, MOLTEN_HOW),
    DUNG.soul,
    S('GAUNTLET_OF_CONTAGION', '+15 Strength, +20 Health, +10 Defense; убитый моб взрывается и задевает соседей', C22, { how: 'коллекция Mycelium X' }),
    S('SHRIVELED_BRACELET', '+10 Strength, +15% Crit Damage', { slayer: 'spider', lvl: 7 }),
    S('MANTICORE_CLAW', '+20 Strength, +10% Crit Damage, +4 Ferocity, +2.5% Attack Speed; ещё 10% боевых статов питомца', null),
  ],
};
const SURV_SLOTS = {
  necklace: [
    S('MOLTEN_NECKLACE', MOLTEN_WHY, C22, MOLTEN_HOW),
    DUNG.bone, DUNG.boneStar,
    S('TERA_SHELL_NECKLACE', '+80 Health, +30 Defense, +20 Intelligence; с ним не ловятся Trophy Fish', C22),
    RIFT_NECK,
  ],
  cloak: [
    S('GHAST_CLOAK', '+7 Health, +7 Defense, лечит 5 Health в секунду', C22),
    S('MOLTEN_CLOAK', MOLTEN_WHY, C22, MOLTEN_HOW),
  ],
  belt: [
    S('DOJO_BLACK_BELT', '+35 Health, +25 Defense, −6% получаемого урона', null, { how: 'Dojo на Crimson Isle: 7 000 очков всех испытаний' }),
    S('MOLTEN_BELT', MOLTEN_WHY, C22, MOLTEN_HOW),
    DUNG.adaptStar,
    S('IMPLOSION_BELT', '+70 Defense, +25% урона от взрывов', C22, { how: 'коллекция Sulphur IX' }),
  ],
  gloves: [
    S('MOLTEN_BRACELET', MOLTEN_WHY, C22, MOLTEN_HOW),
    S('DEMONLORD_GAUNTLET', '+25% Crit Damage, +40 Health, +20 Defense, +20 True Defense, ×1,15 урона по Infernal-мобам', { slayer: 'blaze', lvl: 4 }),
  ],
};
const MAGE_SLOTS = {
  necklace: [
    S('MOLTEN_NECKLACE', MOLTEN_WHY, C22, MOLTEN_HOW),
    S('LAVA_SHELL_NECKLACE', '+100 Health, +30 Defense, +50 Intelligence; Health Regen падает до 0', C22),
    RIFT_NECK,
  ],
  cloak: [S('MOLTEN_CLOAK', MOLTEN_WHY, C22, MOLTEN_HOW)],
  belt: [S('MOLTEN_BELT', MOLTEN_WHY, C22, MOLTEN_HOW)],
  gloves: [
    S('GLOWSTONE_GAUNTLET', '+10 Intelligence, +5 Mining Fortune', C22),
    S('MOLTEN_BRACELET', MOLTEN_WHY, C22, MOLTEN_HOW),
    S('VANQUISHED_GLOWSTONE_GAUNTLET', '+15 Intelligence; Intelligence копится за добытый Glowstone', C22, { how: 'коллекция Glowstone VII' }),
  ],
};

const MITHRIL_WHY = '+20 Mining Speed, +5 Mining Fortune, ещё +5 Mining Fortune на Mithril; полный набор: +30 Mining Speed и +5 Mining Fortune в Dwarven Mines';
const TITANIUM_WHY = '+30 Mining Speed, +10 Mining Fortune, ещё +10 Mining Fortune на Mithril и Titanium; полный набор: +50 Mining Speed и +40 Mining Fortune в Dwarven Mines';
const TITANIUM_HOW = 'The Forge, только во время Mining Fiesta';
const FIESTA = { how: TITANIUM_HOW };
const gemWhy = g => tx`+30 Mining Speed, +10 Mining Fortune, ещё +30 Mining Fortune на ${g}; полный набор: +25 Mining Fortune в Crystal Hollows`;

export const EQUIP = {
  mining: {
    mix: 'Слоты можно собирать из разных наборов, но бонус набора (Titanium в Dwarven Mines, Gemstone в Crystal Hollows) работает только при всех 4 частях одного набора. Pendant of Divan и Dwarven Handwarmers набора не имеют: их ставят вместо любой части, когда бонус уже не нужен.',
    title: 'Equipment для Mining',
    note: 'Путь слота: Mithril → Titanium (делается из Mithril) → Gemstone (новая вещь из гемов, для Crystal Hollows; Titanium и Gemstone куются только во время Mining Fiesta) → Pendant of Divan и Dwarven Handwarmers для Glacite. Titanium сильнее всего полным набором в Dwarven Mines.',
    reforge: { name: 'Blazing', stone: 'BLAZEN_SPHERE', why: 'больше всего Mining Fortune' },
    slots: {
      necklace: [
        S('MITHRIL_NECKLACE', MITHRIL_WHY, { hotm: 2 }, { zone: 'Dwarven Mines' }),
        S('TITANIUM_NECKLACE', TITANIUM_WHY, { hotm: 3 }, { zone: 'Dwarven Mines', how: TITANIUM_HOW }),
        S('AMBER_NECKLACE', gemWhy('Amber'), { hotm: 5 }, { zone: 'Crystal Hollows', ...FIESTA }),
        S('DIVAN_PENDANT', '+100 Mining Speed, +25 Mining Fortune, +10 Cold Resistance; в Glacite Mineshafts ещё Pristine', { hotm: 10 }, { zone: 'Glacite Tunnels', ups: [{ id: 'DIVAN_POWDER_COATING', label: "Divan's Powder Coating", text: '+10 Mining Fortune. Наносится один раз, как на Divan Armor и буры.' }] }),
      ],
      cloak: [
        S('MITHRIL_CLOAK', MITHRIL_WHY, { hotm: 2 }, { zone: 'Dwarven Mines' }),
        S('TITANIUM_CLOAK', TITANIUM_WHY, { hotm: 3 }, { zone: 'Dwarven Mines', how: TITANIUM_HOW }),
        S('SAPPHIRE_CLOAK', gemWhy('Sapphire'), { hotm: 5 }, { zone: 'Crystal Hollows', ...FIESTA }),
      ],
      belt: [
        S('MITHRIL_BELT', MITHRIL_WHY, { hotm: 2 }, { zone: 'Dwarven Mines' }),
        S('TITANIUM_BELT', TITANIUM_WHY, { hotm: 3 }, { zone: 'Dwarven Mines', how: TITANIUM_HOW }),
        S('JADE_BELT', gemWhy('Jade'), { hotm: 5 }, { zone: 'Crystal Hollows', ...FIESTA }),
      ],
      gloves: [
        S('MITHRIL_GAUNTLET', MITHRIL_WHY, { hotm: 2 }, { zone: 'Dwarven Mines' }),
        S('TITANIUM_GAUNTLET', TITANIUM_WHY, { hotm: 3 }, { zone: 'Dwarven Mines', how: TITANIUM_HOW }),
        S('AMETHYST_GAUNTLET', gemWhy('Amethyst'), { hotm: 5 }, { zone: 'Crystal Hollows', ...FIESTA }),
        S('DWARVEN_HANDWARMERS', '+45 Mining Speed, +30 Mining Fortune, +5 Cold Resistance — лучше вне Dwarven Mines', { hotm: 8 }, { zone: 'Glacite Tunnels' }),
      ],
    },
  },
  farming: {
    mix: 'Peony и Blossom можно носить вперемешку: каждая часть даёт свою Farming Fortune, так что менять их можно по одной.',
    title: 'Equipment для Farming',
    note: 'Peony и Blossom растут от выполненных заказов Visitors. Покупаются в SkyMart за Brass.',
    reforge: { name: 'Rooted', stone: 'BURROWING_SPORES', why: 'больше всего Farming Fortune' },
    enchant: { name: 'Green Thumb', key: 'green_thumb', why: 'Farming Fortune за каждого нового Visitor', how: 'SkyMart, 1 500 Brass; нужен Enchanting 24' },
    slots: {
      necklace: [
        S('LOTUS_NECKLACE', '+5 Farming Fortune, +10 Health', { garden: 4, skill: 'farming', lvl: 10 }),
        S('BLOSSOM_NECKLACE', '+7 Farming Fortune, +15 Health', { garden: 8, skill: 'farming', lvl: 20 }),
      ],
      cloak: [
        S('LOTUS_CLOAK', '+5 Farming Fortune, +10 Health', { garden: 5, skill: 'farming', lvl: 10 }),
        S('BLOSSOM_CLOAK', '+7 Farming Fortune, +15 Health', { garden: 9, skill: 'farming', lvl: 20 }),
        S('ZORROS_CAPE', '+10 Farming Fortune, вдвое больше на Jacob\'s Contest', null, { event: true, how: 'Chocolate Factory, нужен Zorro в коллекции Hoppity' }),
      ],
      belt: [
        S('LOTUS_BELT', '+5 Farming Fortune, +10 Health', { garden: 3, skill: 'farming', lvl: 10 }),
        S('BLOSSOM_BELT', '+7 Farming Fortune, +15 Health', { garden: 7, skill: 'farming', lvl: 20 }),
      ],
      gloves: [
        S('LOTUS_BRACELET', '+5 Farming Fortune, +10 Health', { garden: 2, skill: 'farming', lvl: 10 }),
        S('BLOSSOM_BRACELET', '+7 Farming Fortune, +15 Health', { garden: 6, skill: 'farming', lvl: 20 }),
        S('SUNS_GRASP', '+12 Farming Fortune; при сборе рукой ×2 Overbloom (до 500 Farming Fortune), культуры сажаются сами', null),
      ],
    },
  },
  pests: {
    mix: 'Для Pests лучше носить отдельный набор: его части дают Bonus Pest Chance, а не Farming Fortune.',
    title: 'Equipment для Pests',
    note: 'Второй набор в Wardrobe: надевать, когда ловишь Pests.',
    reforge: { name: 'Squeaky', stone: 'SQUEAKY_TOY', why: 'Bonus Pest Chance и Pests появляются быстрее' },
    slots: {
      necklace: [S('PESTHUNTERS_NECKLACE', '+5 Bonus Pest Chance, Pests появляются на 10% быстрее', { garden: 5 })],
      cloak: [
        S('PESTHUNTERS_CLOAK', '+5 Bonus Pest Chance, Pests появляются на 10% быстрее', { garden: 5 }),
        S('PEST_VEST', '+10% Bonus Pest Chance, Pests появляются на 15% быстрее', null, { how: 'Talbot в Trapper\'s Den, 250 Pelts' }),
      ],
      belt: [S('PESTHUNTERS_BELT', '+5 Bonus Pest Chance, Pests появляются на 10% быстрее', { garden: 5 })],
      gloves: [S('PESTHUNTERS_GLOVES', '+5 Bonus Pest Chance, Pests появляются на 10% быстрее', { garden: 5 })],
    },
  },
  foraging: {
    mix: 'Части Mangrove, Torrhus, Honeycomb и Veilshroom можно смешивать: каждая даёт свою Foraging Fortune и Sweep, бонуса за полный набор нет.',
    title: 'Equipment для Foraging',
    note: 'На Equipment для Foraging ставятся ещё Boosters.',
    reforge: { name: 'Marshy', stone: 'MARSHROOM', why: 'Foraging Fortune и +1% Forest Whispers' },
    slots: {
      necklace: [
        S('MANGROVE_LOCKET', '+5 Foraging Fortune, +1 Sweep', { skill: 'foraging', lvl: 12 }),
        S('HONEYCOMB_NECKLACE', '+25 Foraging Fortune, +2 Sweep', { skill: 'foraging', lvl: 30 }),
      ],
      cloak: [
        S('DAVIDS_CLOAK', 'растёт до Mythic с вехами Hunting: Foraging Fortune, Sweep, Strength', null, { how: 'David Hunterborough, Fusion House на Moonglade Marsh' }),
      ],
      belt: [
        S('MANGROVE_VINE', '+5 Foraging Fortune, +1 Sweep, +5% очков Starlyn', { skill: 'foraging', lvl: 12 }),
        S('TORRHUS_BELT', '+10 Foraging Fortune, +2 Sweep, +10% очков Starlyn', { skill: 'foraging', lvl: 24 }),
      ],
      gloves: [
        S('MANGROVE_GRIPPERS', '+5 Foraging Fortune, +1 Sweep', { skill: 'foraging', lvl: 12 }),
        S('VEILSHROOM_BRACELET', '+25 Foraging Fortune, +2 Sweep', { skill: 'foraging', lvl: 30 }),
      ],
    },
  },
  fishing: {
    mix: 'Части разных наборов можно смешивать: каждая даёт свою Fishing Speed, поэтому менять на Gillsplash можно по одной.',
    title: 'Equipment для Fishing',
    note: 'Ichthyic и Finwave крафтятся из материалов Fishing Festival, Gillsplash — из Diamond Magmafish и Lava Shell.',
    reforge: { name: 'Snowy', stone: 'TERRY_SNOWGLOBE', why: 'Fishing Speed и Sea Creature Chance' },
    slots: {
      necklace: [
        S('ANGLER_NECKLACE', '+1 Fishing Speed, +0,5% Sea Creature Chance'),
        S('BACKWATER_NECKLACE', '+2 Fishing Speed, +1% Sea Creature Chance', { skill: 'fishing', lvl: 5 }),
        S('FROZEN_AMULET', '+3 Fishing Speed, +1% Sea Creature Chance, +0,5% Treasure Chance', null, { event: true, how: 'Lukas the Aquarist за Fishy Treats в Year of the Seal' }),
        S('THUNDERBOLT_NECKLACE', '+1,5% Sea Creature Chance, +40 Health, +30 Defense, ×1,1 урона по Magmatic-мобам', { skill: 'fishing', lvl: 36 }),
        S('MAGMA_LORD_GAUNTLET', '+2,5% Sea Creature Chance, +45 Health, +10 Strength, +2 Ferocity; Magic Find на Lava Sea Creatures, защита от лавы', { skill: 'fishing', lvl: 45 }),
      ],
      cloak: [
        S('ANGLER_CLOAK', '+1 Fishing Speed, +0,5% Sea Creature Chance'),
        S('BACKWATER_CLOAK', '+2 Fishing Speed, +1% Sea Creature Chance', { skill: 'fishing', lvl: 5 }),
        S('ICHTHYIC_CLOAK', '+6 Fishing Speed, +10 Health'),
        S('FINWAVE_CLOAK', '+10 Fishing Speed, +15 Health, +1 Health Regen'),
        S('GILLSPLASH_CLOAK', '+14 Fishing Speed, +25 Health, +2 Health Regen'),
      ],
      belt: [
        S('ANGLER_BELT', '+1 Fishing Speed, +0,5% Sea Creature Chance'),
        S('BACKWATER_BELT', '+2 Fishing Speed, +1% Sea Creature Chance', { skill: 'fishing', lvl: 5 }),
        S('ICHTHYIC_BELT', '+6 Fishing Speed, +12 Health'),
        S('FINWAVE_BELT', '+10 Fishing Speed, +18 Health, +1 Health Regen'),
        S('GILLSPLASH_BELT', '+14 Fishing Speed, +30 Health, +2 Health Regen'),
      ],
      gloves: [
        S('ANGLER_BRACELET', '+1 Fishing Speed, +0,5% Sea Creature Chance'),
        S('BACKWATER_GLOVES', '+2 Fishing Speed, +1% Sea Creature Chance', { skill: 'fishing', lvl: 5 }),
        S('ICHTHYIC_GLOVES', '+6 Fishing Speed, +8 Health'),
        S('FINWAVE_GLOVES', '+10 Fishing Speed, +12 Health, +1 Health Regen'),
        S('GILLSPLASH_GLOVES', '+14 Fishing Speed, +20 Health, +2 Health Regen'),
      ],
    },
  },
  trophy: {
    title: 'Equipment для Trophy Fish',
    note: 'Fisherman-набор — за коллекции рыбы. Каждая часть даёт +1% Trophy Chance; по Fishing Speed он слабее Gillsplash, так что надевай его только для Trophy Fish.',
    mix: 'Набора с бонусом нет: каждая часть Fisherman даёт свой +1% Trophy Chance, носить можно и часть.',
    // Fisherman — не ступень выше, а замена на время Trophy Fish: если в слоте уже есть вещь для Fishing, шагом плана не советуем
    keepFrom: 'fishing',
    reforge: { name: 'Snowy', stone: 'TERRY_SNOWGLOBE', why: 'Fishing Speed и Sea Creature Chance' },
    slots: {
      necklace: [S('PRISMARINE_NECKLACE', '+2 Fishing Speed, +1% Trophy Chance', null, { how: 'коллекция Prismarine Shard VII' })],
      cloak: [S('CLOWNFISH_CLOAK', '+2 Fishing Speed, +1% Trophy Chance', null, { how: 'коллекция Tropical Fish VII' })],
      belt: [S('SPONGE_BELT', '+2 Fishing Speed, +1% Trophy Chance', null, { how: 'коллекция Sponge V' })],
      gloves: [S('CLAY_BRACELET', '+2 Fishing Speed, +1% Trophy Chance', null, { how: 'коллекция Clay V' })],
    },
  },
  dragons: {
    title: 'Equipment для The End и драконов',
    note: 'На End Island вещи Ender дают ×2 статов, а Dragonfade Cloak — ×3. Драконов мечом бить тяжело: обычно бьют луком (Terminator) или магом (Hyperion). Dragonfuse Glove нужен только с Aspect of the Dragons.',
    mix: 'Ender-набора с бонусом нет: каждая часть просто удваивает свои статы на End Island, поэтому их можно смешивать с чем угодно.',
    enchant: CAYENNE,
    roles: {
      dmg: { label: 'Лук / ближний бой', why: 'Strength и Crit Damage: Terminator и другие луки', reforge: RF.dmg, slots: {
        necklace: [S('ENDER_NECKLACE', ENDER_WHY, C12), S('MOLTEN_NECKLACE', MOLTEN_WHY, C22, MOLTEN_HOW), RIFT_NECK],
        cloak: [S('ENDER_CLOAK', ENDER_WHY, C12), S('MOLTEN_CLOAK', MOLTEN_WHY, C22, MOLTEN_HOW), DRAGONFADE, ...DMG_SLOTS.cloak.slice(2)],
        belt: [S('ENDER_BELT', ENDER_WHY, C12), ...DMG_SLOTS.belt],
        gloves: [S('ENDER_GAUNTLET', ENDER_WHY, C12), ...DMG_SLOTS.gloves],
      } },
      mage: { label: 'Mage', why: 'Intelligence: Hyperion и другие мечи со способностью', reforge: RF.mage, slots: {
        necklace: [S('ENDER_NECKLACE', ENDER_WHY, C12), ...MAGE_SLOTS.necklace],
        cloak: [S('ENDER_CLOAK', ENDER_WHY, C12), S('MOLTEN_CLOAK', MOLTEN_WHY, C22, MOLTEN_HOW), DRAGONFADE],
        belt: [S('ENDER_BELT', ENDER_WHY, C12), ...MAGE_SLOTS.belt],
        gloves: [S('ENDER_GAUNTLET', ENDER_WHY, C12), ...MAGE_SLOTS.gloves],
      } },
    },
  },
  kuudra: {
    mix: 'Molten лучше носить всеми 4 частями: бонус набора растёт с числом частей. Части Crimson Hunter можно смешивать с Molten, пока Molten не собран.',
    title: 'Equipment для Kuudra и Crimson Isle',
    note: 'Molten падает из сундуков Kuudra и стоит дёшево. Магма-набор Crimson Hunter — из коллекций Crimson Isle.',
    reforge: { name: 'Strengthened', stone: 'SEARING_STONE', why: 'Strength и Defense; танку — Fortified' },
    enchant: { name: 'Cayenne', key: 'cayenne', why: 'Health и True Defense от Accessory Power', how: 'крафт: Wood Singularity, Enchanted Iron Block, Chili Pepper' },
    slots: {
      necklace: [
        S('MAGMA_NECKLACE', '+15 Health, больше Magma Cream', { skill: 'combat', lvl: 22 }),
        S('MOLTEN_NECKLACE', '+20 Strength, +30 Health, +20 Defense, −5% урона в Kuudra', { skill: 'combat', lvl: 22 }, MOLTEN_HOW),
      ],
      cloak: [
        S('GHAST_CLOAK', '+7 Health, +7 Defense, лечит 5 Health в секунду', { skill: 'combat', lvl: 22 }),
        S('MOLTEN_CLOAK', '+20 Strength, +30 Health, +20 Defense, −5% урона в Kuudra', { skill: 'combat', lvl: 22 }, MOLTEN_HOW),
      ],
      belt: [
        S('BLAZE_BELT', '+7 Strength, +7 Defense, отражает огненные шары', { skill: 'combat', lvl: 22 }),
        S('MOLTEN_BELT', '+20 Strength, +30 Health, +20 Defense, −5% урона в Kuudra', { skill: 'combat', lvl: 22 }, MOLTEN_HOW),
      ],
      gloves: [
        S('GLOWSTONE_GAUNTLET', '+10 Intelligence, +5 Mining Fortune', { skill: 'combat', lvl: 22 }),
        S('MOLTEN_BRACELET', '+20 Strength, +30 Health, +20 Defense, −5% урона в Kuudra', { skill: 'combat', lvl: 22 }, MOLTEN_HOW),
      ],
    },
  },
  combat: {
    title: 'Equipment для боя в открытом мире',
    note: 'Основа — дешёвый Molten из Kuudra, дальше вещи за коллекции и уровни слееров. Vanquished-вещи Crimson Isle слабее Molten по базовым статам и растут только от убийств, поэтому в путь не входят.',
    mix: 'Части разных наборов можно смешивать: у Molten бонус набора работает только в Kuudra, вне её каждая часть — просто свои статы.',
    enchant: CAYENNE,
    roles: {
      dmg: { ...ROLE.dmg, reforge: RF.dmg, slots: DMG_SLOTS },
      surv: { ...ROLE.surv, reforge: RF.surv, slots: SURV_SLOTS },
      mage: { ...ROLE.mage, reforge: RF.mage, slots: MAGE_SLOTS },
    },
  },
  slayers: {
    mix: 'Части разных наборов можно смешивать: у Molten бонус набора работает только в Kuudra, а данжевые вещи вне данжей дают свои базовые статы.',
    title: 'Equipment для слееров',
    note: 'Лучшие вещи для урона — за уровни слееров: Shriveled Bracelet и The Primordial (Tarantula), Destruction и Annihilation Cloak (Inferno). Пока их нет, годятся Molten из Kuudra или данжевые вещи.',
    enchant: CAYENNE,
    roles: {
      dmg: { ...ROLE.dmg, reforge: { ...RF.dmg, why: 'Strength; на Belt — Bloodshot (Shriveled Cornea)' }, slots: {
        ...DMG_SLOTS,
        // Против босса слеера бьют одну цель: Gauntlet of Contagion (взрыв по соседям) тут не нужен
        gloves: [
          S('MOLTEN_BRACELET', MOLTEN_WHY, C22, MOLTEN_HOW),
          DUNG.soul,
          S('SHRIVELED_BRACELET', '+10 Strength, +15% Crit Damage; +5 Magic Find на Tarantula и Arachne', { slayer: 'spider', lvl: 7 }),
          S('DEMONLORD_GAUNTLET', '+25% Crit Damage, +40 Health, +20 Defense, +20 True Defense, ×1,15 урона по Infernal-мобам', { slayer: 'blaze', lvl: 4 }, { boss: 'blaze' }),
          S('MANTICORE_CLAW', '+20 Strength, +10% Crit Damage, +4 Ferocity, +2.5% Attack Speed; ещё 10% боевых статов питомца', null),
        ],
      } },
      surv: { ...ROLE.surv, reforge: RF.surv, slots: SURV_SLOTS },
    },
  },
  dungeons: {
    mix: 'Вещи с разных этажей носятся вместе: у каждой свой бонус, наборов нет.',
    title: 'Equipment для Dungeons',
    note: 'Вещи падают с боссов этажей. Starred-версия — та же вещь, улучшенная фрагментами босса.',
    reforge: RF.dmg,
    roles: {
      dmg: { label: 'Berserk / Archer', why: 'Strength и Crit Damage', reforge: RF.dmg },
      surv: { label: 'Tank / Healer', why: 'Defense и Health; Bone Necklace у Tank сильнее', reforge: RF.surv },
      mage: { label: 'Mage', why: 'Intelligence; Adaptive Belt даёт бонус Mage', reforge: RF.mage },
    },
    slots: {
      necklace: [
        S('BALLOON_SNAKE', '+10 Health, +10 Intelligence, Jump Boost II', { floor: 1 }),
        S('BONE_NECKLACE', '+35 Defense, +3% Crit Chance, Defense за врагов рядом', { floor: 4 }),
        S('STARRED_BONE_NECKLACE', 'звёзды за фрагменты босса: больше статов', { floor: 4 }, { how: 'улучшить Bone Necklace фрагментами Thorn' }),
      ],
      cloak: [
        S('SHADOW_ASSASSIN_CLOAK', '+20 Strength, +3 Speed, после телепорта удар на 10% сильнее', { floor: 5 }),
        S('STARRED_SHADOW_ASSASSIN_CLOAK', 'звёзды за фрагменты босса: больше статов', { floor: 5 }, { how: 'улучшить фрагментами Livid' }),
      ],
      belt: [
        S('ADAPTIVE_BELT', '+5 Strength, +10 Health, бонус по классу', { floor: 2 }),
        S('STARRED_ADAPTIVE_BELT', 'звёзды за фрагменты босса: больше статов', { floor: 2 }, { how: 'улучшить фрагментами Scarf' }),
      ],
      gloves: [
        S('SOULWEAVER_GLOVES', '+10 Strength, +10 Crit Damage, черепа оглушают мобов в Catacombs', { floor: 6 }),
      ],
    },
  },
};

// ---------- что есть у игрока ----------

/** Все экземпляры предмета у игрока: хранилища, Wardrobe (Equipment), надетое, рюкзаки. Надетое — первым. */
export function itemsOf(ctx, id) {
  const out = [];
  const inv = ctx.m?.inv || {};
  for (const it of inv.equipment || []) if (it?.id === id) out.push({ ...it, where: 'Надето' });
  for (const it of ctx.owned?.get?.(id) || []) if (it.where !== 'Экипировка') out.push(it);
  for (const k of ['wardrobeEquipment', 'backpackItems', 'sacksBag']) for (const it of inv[k] || []) if (it?.id === id) out.push({ ...it, where: k === 'wardrobeEquipment' ? 'Wardrobe' : 'Backpack' });
  return out;
}

const skillLvl = (m, k) => Number(m?.skills?.[k]?.level ?? m?.skills?.[k] ?? 0) || 0;
function gardenLvl(ctx) {
  return memberGardenLevel(ctx.m, ctx.constants?.garden?.garden_exp);
}

/** Требование ступени: { ok, text } — text вида «HotM 10» и «у тебя 8», если не хватает. */
export function reqCheck(ctx, req) {
  if (!req) return { ok: true, text: '', parts: [] };
  const m = ctx.m || {};
  const parts = [];
  let ok = true;
  const need = (label, have, lvl) => {
    if (have == null) { ok = false; parts.push(label); return; }
    if (have < lvl) { ok = false; parts.push(tx`${label} (у тебя ${have})`); } else parts.push(label);
  };
  if (req.hotm) need(tx`HotM ${req.hotm}`, Number(m.mining?.hotm?.level ?? 0), req.hotm);
  if (req.garden) need(tx`Garden ${req.garden}`, gardenLvl(ctx), req.garden);
  if (req.skill) need(tx`${req.skill[0].toUpperCase()}${req.skill.slice(1)} ${req.lvl}`, skillLvl(m, req.skill), req.lvl);
  if (req.slayer) need(tx`${SLAYER_NAME[req.slayer] || req.slayer} Slayer ${req.lvl}`, Number(m.slayers?.[req.slayer]?.level ?? 0), req.lvl);
  if (req.floor) {
    const done = Number(m.dungeons?.floors?.[String(req.floor)] ?? 0) > 0;
    if (!done) ok = false;
    parts.push(done ? tx`пройден Floor ${req.floor}` : tx`пройти Floor ${req.floor}`);
  }
  return { ok, text: parts.join(', '), parts };
}
const SLAYER_NAME = { zombie: 'Zombie', spider: 'Spider', wolf: 'Wolf', enderman: 'Enderman', blaze: 'Blaze', vampire: 'Vampire' };

// ---------- рецепт ----------

/**
 * Что собрать на вещь: рецепт крафта или Forge из NEU, сколько каждого материала уже есть.
 * @returns {{ type: 'craft'|'forge', hours: number, inputs: Array<{ id, name, need, have }> }|null}
 */
export function recipeOf(ctx, id, stock) {
  const it = ctx.items?.get?.(id);
  if (!it) return null;
  const rs = extractRecipes(it);
  const r = rs.find(x => x.type === 'forge') || rs.find(x => x.type === 'craft');
  if (!r) return null;
  const inputs = Object.entries(r.inputs).map(([iid, n]) => ({
    id: iid, need: n, name: iid === 'SKYBLOCK_COIN' ? 'Coins' : ctx.name(iid),
    have: iid === 'SKYBLOCK_COIN' ? Number(ctx.m?.purse || 0) : Math.min(n, stock.get(iid) || 0),
  }));
  return { type: r.type, hours: r.type === 'forge' ? Math.round((r.duration || 0) / 360) / 10 : 0, inputs };
}

// ---------- разбор слота ----------

const romanEnch = n => ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII'][n] || String(n);

/**
 * Что улучшить у вещи, которая уже есть: reforge под занятие, Recombobulator, чары, Starred.
 * @returns {string[]}
 */
function upgradesFor(ctx, def, inst, market) {
  if (!inst) return [];
  const out = [];
  const rf = def.reforge;
  if (rf && String(inst.reforge || '').toLowerCase() !== rf.name.toLowerCase()) {
    const p = market ? ctx.price(rf.stone) : 0;
    out.push({ kind: 'reforge', label: tx`Reforge ${rf.name}`, item: rf.stone, price: p || null,
      text: tx`${inst.reforge ? tx`Вместо ${cap(inst.reforge)}: ` : ''}${rf.why}. Камень ${ctx.name(rf.stone)}, ставится у Anvil или The Hex.` });
  }
  const ri = RARITY.indexOf(String(inst.rarity || '').toUpperCase());
  // Recombobulator — после верного reforge: иначе редкость поднимает статы не того reforge
  if (!out.length && !inst.recomb && ri >= 0 && ri < 5) {
    const p = market ? ctx.price('RECOMBOBULATOR_3000') : 0;
    out.push({ kind: 'recomb', label: 'Recombobulator 3000', item: 'RECOMBOBULATOR_3000', price: p || null, text: 'Редкость на ступень выше: reforge даёт больше статов.' });
  }
  const en = def.enchant;
  if (en) {
    const lvl = Number(inst.enchants?.[en.key] || 0);
    if (lvl < 5) out.push({ kind: 'enchant', label: tx`${en.name} ${lvl ? tx`${romanEnch(lvl)} → V` : 'V'}`, item: null, price: null, text: dot(tx`${en.why}. ${en.how}`) });
  }
  return out;
}
/** Имя вещи; у Starred-версии имя то же, что у обычной — помечаем. */
export const nm = (ctx, id) => (id.startsWith('STARRED_') ? tx`${ctx.name(id).replace(/^⚚\s*/, '')} (Starred)` : ctx.name(id));
const dot = t => String(t).replace(/\.?$/, '.');
const cap = s => String(s).replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());

/**
 * Разбор одного занятия: по каждому слоту — что есть, что улучшить, что следующее и как его сделать.
 * @param {string} key  ключ EQUIP
 * @param {{ boss?: string }} opts
 */
/** Роль по классу Dungeons из профиля: Mage → mage, Tank/Healer → surv, остальные → dmg (если у занятия есть роли). */
export function defaultRole(ctx, key) {
  const roles = EQUIP[key]?.roles;
  if (!roles) return null;
  const cls = String(ctx.m?.dungeons?.selectedClass || '').toLowerCase();
  const want = cls === 'mage' ? 'mage' : cls === 'tank' || cls === 'healer' ? 'surv' : 'dmg';
  return roles[want] ? want : Object.keys(roles)[0];
}

function resolveDef(key, role) {
  const base = EQUIP[key];
  if (!base?.roles) return base;
  const r = base.roles[role] || base.roles[defaultRole({}, key)];
  return { ...base, reforge: r.reforge || base.reforge, slots: r.slots || base.slots, roleNote: r.why };
}

export function equipPlan(ctx, key, opts = {}) {
  const def = resolveDef(key, opts.role || defaultRole(ctx, key));
  if (!def) return null;
  const src = ctx.adv || ctx;
  const market = src.market !== false;
  const liquid = Number(src.liquid || 0);
  const stock = stockOf(ctx.m, ctx.owned);
  const slots = SLOTS.map(s => {
    const ladder = (def.slots[s.key] || []).filter(st => !st.boss || st.boss === opts.boss);
    const rows = ladder.map((st, i) => {
      const inst = itemsOf(ctx, st.id);
      const available = inst.find(it => itemAccess(it, ctx.m, ctx).ok);
      const access = itemAccess(available || inst[0] || { id: st.id }, ctx.m, ctx), declared = reqCheck(ctx, st.req);
      // Надетую вещь игра уже пропустила: неподтверждённое (ok == null) требование её не блокирует
      const worn = inst.some(x => x.where === 'Надето');
      const blocked = access.missing.filter(r => !(worn && r.ok == null));
      const extra = blocked.map(r => r.text).filter(t => !declared.parts.some(p => p === t || p.startsWith(`${t} `)));
      const req = { ok: declared.ok && !blocked.length, text: [...new Set([...declared.parts, ...extra].filter(Boolean))].join(', ') };
      return { ...st, i, inst: available || inst[0] || null, has: inst.length > 0, worn, req };
    });
    const bestI = rows.reduce((mx, r) => (r.has && r.req.ok ? r.i : mx), -1);
    let best = bestI >= 0 ? rows[bestI] : null;
    // Лучшая вещь пути лежит в рюкзаке или Wardrobe, а в слоте надето другое: «сейчас» — то, что реально надето,
    // а лежащая вещь — следующий шаг («надень»), иначе слот выглядит так, будто она уже на игроке
    let owned = null;
    if (best && !best.worn) {
      const on = rows.find(r => r.worn && r.i < best.i);
      if (on) { owned = best; best = on; }
    }
    // Следующая ступень: самая сильная из тех, что уже можно надеть и по карману (пустой слот у Fishing 36 —
    // сразу Thunderbolt, а не Angler); если такой нет — ближайшая выше, к ней и копить
    const cost = r => (market ? ctx.price(r.id) : 0);
    const above = rows.slice(bestI + 1).filter(r => !r.event && !r.alt);
    const ready = above.filter(r => r.req.ok && (!cost(r) || cost(r) <= liquid * 0.3));
    const next = owned || ready[ready.length - 1] || above[0] || null;
    let recipe = null, price = 0, craftCost = null;
    if (next && !owned) {
      price = cost(next);
      recipe = recipeOf(ctx, next.id, stock);
      // Нет лотов на аукционе (Pendant of Divan и др.): цена — недостающие материалы рецепта; неизвестна — не советуем шагом
      if (market && !price && recipe) {
        const parts = recipe.inputs.map(x => (x.id === 'SKYBLOCK_COIN' ? x.need : (x.need - x.have) && ctx.price(x.id) * (x.need - x.have)));
        craftCost = parts.reduce((a, b) => a + (b || 0), 0);
        if (recipe.inputs.some(x => x.id !== 'SKYBLOCK_COIN' && x.need > x.have && !ctx.price(x.id))) craftCost = null;
      }
    }
    // Рецепт уже показан списком — общий «где взять» нужен только вещам без рецепта
    const how = owned ? tx`уже есть: ${owned.inst?.where || 'в хранилище'}` : next ? (next.how || (recipe ? '' : howToGet(ctx, next.id).ways[0] || '')) : '';
    const upgrades = best ? upgradesFor(ctx, def, best.inst, market) : [];
    // Свои улучшения ступени (Divan's Powder Coating на Pendant of Divan), если ещё не нанесены
    for (const u of best?.ups || []) {
      if ((best.inst?.upgrades || []).some(x => x.id === u.id)) continue;
      upgrades.push({ kind: 'part', label: u.label, item: u.id, price: (market && ctx.price(u.id)) || null, text: u.text });
    }
    const unknown = market && next && !price && craftCost == null && !!recipe;
    const spend = price || craftCost || 0;
    return { ...s, rows, best, next, price, craftCost, recipe, how, upgrades, affordable: !!next && next.req.ok && !unknown && (!spend || spend <= liquid * 0.3) };
  });
  return { key, def, slots, market, liquid };
}

// ---------- вывод в гайд ----------

// Из чего делается ступень пути: из прошлой вещи слота (Titanium из Mithril) или заново (Gemstone из гемов)
function madeOf(ctx, row, rows) {
  const r = recipeOf(ctx, row.id, new Map());
  if (!r) { const w = row.how || howToGet(ctx, row.id).ways[0]; return w ? { made: w } : {}; }
  const prev = rows.find(p => p.i < row.i && r.inputs.some(x => x.id === p.id));
  const parts = [...r.inputs].sort((a, b) => (b.id === prev?.id) - (a.id === prev?.id)).map(x => (x.id === 'SKYBLOCK_COIN' ? fmtCoins(x.need) : `${x.need}× ${x.name}`)).join(' + ');
  const where = r.type === 'forge' ? tx`The Forge${r.hours ? tx`, ${r.hours} ч` : ''}` : 'крафт';
  const only = row.how === TITANIUM_HOW ? ', только во время Mining Fiesta' : '';
  return { made: tx`${where}${only}: ${parts}`, from: prev ? nm(ctx, prev.id) : null, fresh: !prev && row.i > 0 };
}

const SLOT_TAG = {
  best: { text: 'лучшее', tone: 'good' },
  swap: { text: 'сменить', tone: 'warn' },
  wear: { text: 'надеть', tone: 'warn' },
  later: { text: 'позже', tone: 'muted' },
  none: { text: 'не нужен', tone: 'muted' },
  alt: { text: 'по желанию', tone: 'muted' },
};

/** Секция гайда (kind 'equip'): 4 слота — что надето, что улучшить, на что сменить и что для этого собрать.
 * У боевых занятий — по набору слотов на каждую роль (byRole) и роль по умолчанию из класса. */
export function equipSection(ctx, key, opts = {}) {
  const roles = EQUIP[key]?.roles;
  if (!roles || opts.role) return equipSectionOne(ctx, key, opts);
  const role = defaultRole(ctx, key);
  const byRole = {};
  for (const r of Object.keys(roles)) {
    const one = equipSectionOne(ctx, key, { ...opts, role: r });
    byRole[r] = { slots: one.slots, why: roles[r].why };
  }
  const main = equipSectionOne(ctx, key, { ...opts, role });
  return { ...main, role, roles: Object.entries(roles).map(([k, v]) => ({ key: k, label: v.label, why: v.why })), byRole };
}

function equipSectionOne(ctx, key, opts = {}) {
  const P = equipPlan(ctx, key, opts);
  if (!P) return null;
  const slots = P.slots.map(s => {
    // Слот занят вещью соседнего пути (keepFrom: Backwater/Finwave для Trophy Fish) — показываем её, а замену — «по желанию»
    const keepLadder = !s.best && P.def.keepFrom ? EQUIP[P.def.keepFrom]?.slots?.[s.key] || [] : [];
    const keep = [...keepLadder].reverse().map(st => ({ st, inst: reqCheck(ctx, st.req).ok ? itemsOf(ctx, st.id).find(it => itemAccess(it, ctx.m, ctx).ok) : null })).find(x => x.inst) || null;
    const state = !s.rows.length ? 'none' : !s.next ? 'best' : !s.next.req.ok ? 'later' : s.best || keep ? 'swap' : 'wear';
    const r = s.recipe;
    return {
      key: s.key, name: s.name, tag: keep && state === 'swap' ? SLOT_TAG.alt : SLOT_TAG[state], state,
      now: s.best ? { id: s.best.id, name: nm(ctx, s.best.id), worn: s.best.worn, why: s.best.why, where: s.best.inst?.where || null }
        : keep ? { id: keep.st.id, name: nm(ctx, keep.st.id), worn: keep.inst.where === 'Надето', why: keep.st.why, where: keep.inst.where || null } : null,
      next: s.next ? {
        id: s.next.id, name: nm(ctx, s.next.id), why: s.next.why, req: s.next.req.text || null, reqOk: s.next.req.ok,
        how: s.how || null, price: P.market ? s.price || null : null, craftCost: P.market ? s.craftCost || null : null,
      } : null,
      upgrades: s.upgrades,
      recipe: r ? {
        title: tx`Что собрать на ${nm(ctx, s.next.id)}`,
        where: r.type === 'forge' ? tx`The Forge${r.hours ? tx` · ${r.hours} ч` : ''}` : 'Крафт',
        inputs: r.inputs.map(x => {
          const out = { id: x.id, name: x.name, need: x.need, have: x.have };
          if (x.id !== 'SKYBLOCK_COIN' && x.have < x.need) {
            const p = P.market ? ctx.price(x.id) : 0;
            if (p) out.cost = p * (x.need - x.have);
            else if (!P.market) { const w = howToGet(ctx, x.id).ways[0]; if (w) out.how = w; }
          }
          return out;
        }),
      } : null,
      ladder: s.rows.filter(x => (!x.event && !x.alt) || x.has).map(x => ({
        id: x.id, name: nm(ctx, x.id), state: s.best?.id === x.id ? 'have' : s.next?.id === x.id ? 'next' : x.i < (s.best?.i ?? -1) ? 'past' : 'ahead',
        why: x.why, req: x.req.text || null, reqOk: x.req.ok, zone: x.zone || null, ...madeOf(ctx, x, s.rows),
      })),
    };
  });
  const note = [P.market ? '' : 'Без рынка: только то, что можно скрафтить, выбить или купить у NPC.'].filter(Boolean).join(' ');
  return {
    kind: 'equip', title: opts.title || P.def.title, news: 'equipment',
    intro: 'Equipment — 4 слота рядом с бронёй: Necklace, Cloak, Belt и Gloves/Bracelet. Каждый даёт статы, как часть брони.',
    mix: P.def.mix || null, note: [opts.note || P.def.note, note].filter(Boolean).join(' ') || null, slots,
  };
}

/** Шаг «Что делать»: самая дешёвая доступная смена Equipment для занятия (или null). */
export function equipNextStep(ctx, key, priority = 40, opts = {}) {
  const role = opts.role || defaultRole(ctx, key);
  const P = equipPlan(ctx, key, { ...opts, role });
  if (!P) return null;
  const T = role ? tx`${P.def.title} · ${EQUIP[key].roles[role].label}` : P.def.title;
  // Без цены (Forge, NPC за Brass) — после вещей с известной ценой: их стоимость не видна
  const key2 = s => (P.market ? s.price || s.craftCost || Infinity : 0);
  // Слот уже занят вещью соседнего пути (Backwater/Finwave/Magma Lord для Trophy Fish) — менять её ради +1% не советуем
  const keep = P.def.keepFrom && EQUIP[P.def.keepFrom]?.slots;
  const busy = s => !s.best && !!keep && (keep[s.key] || []).some(st => itemsOf(ctx, st.id).length);
  const cand = P.slots.filter(s => s.affordable && !busy(s)).sort((a, b) => key2(a) - key2(b));
  const s = cand[0];
  if (s) {
    const name = nm(ctx, s.next.id);
    const cost = P.market && s.price ? dot(tx` На аукционе от ${fmtCoins(s.price)}`) : '';
    return {
      title: s.best ? tx`${T}: смени ${nm(ctx, s.best.id)} на ${name}` : tx`${T}: надень ${name}`,
      why: tx`${s.name}: ${s.next.why}.${s.how ? tx` Где взять: ${s.how}.` : ''}${cost}`,
      priority, item: s.next.id,
    };
  }
  const up = P.slots.find(x => x.upgrades.length);
  if (up) return { title: tx`${T}: улучши ${nm(ctx, up.best.id)}`, why: tx`${up.upgrades[0].label}: ${up.upgrades[0].text}`, priority: priority - 10, item: up.best.id };
  return null;
}
