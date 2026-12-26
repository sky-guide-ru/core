// Проверенные данные для боевых гайдов.
// Источники: NotEnoughUpdates-REPO (items/*.json: требования слеера, рецепты; constants/rngscore.json: дропы RNG-метра;
// constants/leveling.json и misc.json: опыт и стоимость квестов) и вики hypixel-skyblock.fandom.com (тиры, HP, механики).
// Сверено 2026-11-23. Если в игре что-то поменяется — правится здесь, логика гайдов не трогается.
// 2026-12-04: HP, механики тиров и требования открытия сверены заново с hypixelskyblock.minecraft.wiki (Tarantula, Sven, Voidgloom, Inferno, Riftstalker).

import { WITHER_SETS, KUUDRA_TIERS, KUUDRA_FAMILIES, CLASS_GEAR_FACTS } from '../../catalog/armor.js';
import SLAYER_FACTS from '../../catalog/data/slayer-facts.json' with { type: 'json' };

// ---------- Slayers ----------
// Стоимость квеста по тирам: монеты — справочник (catalog/data/slayer-facts.json, сверено с вики). default — Revenant/Tarantula/Sven/
// Voidgloom, Блейз дороже. Вампир платится Motes (Rift, вики: Riftstalker Bloodfiend) и в справочнике как монеты не лежит.
export const SLAYER_COST = {
  default: SLAYER_FACTS.costs.zombie,
  blaze: SLAYER_FACTS.costs.blaze,
  vampire: [2000, 4000, 5000, 7000, 10000],
};
// Опыт слеера за босса по тирам (NEU leveling.slayer_boss_xp / slayer_boss_xp_type)
export const SLAYER_BOSS_XP = { default: [5, 25, 100, 500, 1500], vampire: [10, 25, 60, 120, 150] };
export const SLAYER_MAX_TIER = SLAYER_FACTS.tiers; // один источник с catalog/nodes/progress.js

export const SLAYER_INFO = {
  zombie: {
    title: 'Revenant Horror', ru: 'Зомби', icon: 'BEHEADED_HORROR', where: 'Hub → Graveyard (кладбище и склепы)',
    unlock: 'Открыт сразу',
    tiers: [
      { hp: '500', mech: 'Life Drain: высасывает здоровье' },
      { hp: '20 тыс.', mech: 'Pestilence: урон по площади и −25% защиты' },
      { hp: '400 тыс.', mech: 'Enrage: через 40 с босс звереет и бьёт сильнее' },
      { hp: '1,5 млн', mech: 'Всё то же, но больше урона и здоровья' },
      { hp: '10 млн', mech: 'Atoned Horror: TNT, усиленная стадия с 1/3 HP, молния через 30 с. Нужен Zombie Slayer 7' },
    ],
    gear: [
      'Броня: Reaper/Revenant на старте, дальше Warden Helmet и любая сильная мили-броня (Crimson, Necron)',
      'Оружие: Reaper Falchion → Axe of the Shredded (Halberd) или Reaper Scythe; хорошо идёт и Hyperion/Livid Dagger',
      'Зачарование Smite VI–VII (Smite VI падает с босса) даёт большой бонус против нежити',
      'Питомец: Golden Dragon, Ender Dragon или Tiger',
    ],
    money: 'T5 убивается быстро, Revenant Viscera и Foul Flesh продаются всегда. Главные деньги — редкие Scythe Blade, Shard of the Shredded (Shredded Sinew) и Warden Heart.',
  },
  spider: {
    title: 'Tarantula Broodfather', ru: 'Паук', icon: 'TARANTULA_HELMET', where: "Spider's Den → Arachne's Burrow (и верхушка горы)",
    unlock: 'Нужен Revenant Horror T2',
    tiers: [
      { hp: '2 500', mech: 'Backstab: прыгает за спину и бьёт на 20% сильнее' },
      { hp: '50 тыс.', mech: 'Noxious Paralysis: яд режет Vitality на 15% и Speed на 10%' },
      { hp: '1 млн', mech: 'Web of Lies на 66% и 33% HP: телепорт выключен, сломай 2 Egg Sacs, иначе вылупятся помощники' },
      { hp: '2,5 млн', mech: 'Bat Barrage: Primordial Bats, их не берёт Magic Damage; Egg Sacs уже 3' },
      { hp: '10 млн', mech: 'Ability Damage не проходит, босс лечится; после смерти встаёт Conjoined Brood с 20 млн HP. Нужны Combat 25 и Spider Slayer 7' },
    ],
    gear: [
      'Броня: Tarantula (с 4–5 уровня) → Primordial (7 уровень)',
      'Оружие: Recluse Fang, Scorpion Foil (6 уровень) → Sting (8 уровень); лучники берут Spider Shortbow / Mosquito Shortbow',
      'Зачарование Bane of Arthropods VI–VII (книга VI падает с босса)',
    ],
    money: 'Tarantula Silk и Tarantula Web идут на крафты (Terminator требует 128 Silk). Дорогие редкие дропы — Shriveled Wasp, Ensnared Snail, Digested Mosquito и Primordial Eye.',
  },
  wolf: {
    title: 'Sven Packmaster', ru: 'Волк', icon: 'MASTIFF_HELMET', where: 'Hub → Ruins или Howling Cave в Парке',
    unlock: 'Нужен Tarantula Broodfather T2',
    tiers: [
      { hp: '10 тыс.', mech: 'Maul бьёт по площади каждую секунду; на 50% HP зовёт 1 Alpha Pup (босс получает −25% урона, пока он жив)' },
      { hp: '500 тыс.', mech: 'Maul с 10 True Damage; Ferocious Charge — рывок с истинным уроном; на 50% HP 2 Alpha Pup' },
      { hp: '2,5 млн', mech: 'Добавляется Howl: 3 с урона по площади; Bloodfrenzy копится от попаданий и убийств щенков; на 50% HP 3 Alpha Pup' },
      { hp: '10 млн', mech: 'То же, True Damage в Maul 200; на 50% HP 4 Alpha Pup: пока живы все четыре, босс неуязвим — убей хотя бы одного. Среди них Explosive Wolf со взрывом в 5 блоков' },
      { hp: '60 млн', mech: 'Packmaster Soul: сражается вместе с четырьмя Alpha Chief и вселяется в одного из них' },
    ],
    gear: [
      'Нужна истинная защита (True Defense) и запас здоровья: Maul и рывок бьют мимо Defense',
      'Оружие: Pooch Sword (6 уровень) или любой сильный мили-меч, Hyperion; Shaman Sword и Edible Mace с 0.28 бьют по Bloodfrenzy',
      'Питомец: Golden Dragon или Tiger',
    ],
    money: 'Wolf Teeth и Golden Tooth стабильно продаются. Редкие: Overflux Capacitor (дорогой), Red Claw Egg, Grizzly Bait, Couture Rune.',
  },
  enderman: {
    title: 'Voidgloom Seraph', ru: 'Эндермен', icon: 'FINAL_DESTINATION_HELMET', where: "The End → Bruiser Hideout / Dragon's Nest, с 4 уровня — Void Sepulture",
    unlock: 'Нужен Sven Packmaster T4',
    tiers: [
      { hp: '300 тыс.', mech: 'Телепорты, щит из 15 ударов (Hitshield)' },
      { hp: '12 млн', mech: 'Yang Glyphs (маяки — встань и сломай), щит 30 ударов' },
      { hp: '50 млн', mech: 'Головы Nukekubi (бей их), щит 60 ударов' },
      { hp: '210 млн', mech: 'Лучи Broken Heart Radiation: трижды за бой босс 6 с неуязвим, а каждый луч бьёт на 800 True Damage; щит 100 ударов' },
    ],
    gear: [
      'Броня: Final Destination (3 уровень) — сильнее с каждым убитым эндерменом',
      'Оружие: Voidedge → Vorpal → Atomsplit Katana; на T4 многие бьют Hyperion или Terminator',
      'Щит ломается количеством ударов, а не уроном: Terminator и Atomsplit сбивают его быстрее всего',
      'Питомец: Ender Dragon или Golden Dragon',
    ],
    money: 'Самый денежный слеер: Null Sphere/Null Ovoid, Summoning Eye, Judgement Core (для Terminator), Pocket Espresso Machine, Handy Blood Chalice, Exceedingly Rare Ender Artifact Upgrader.',
  },
  blaze: {
    title: 'Inferno Demonlord', ru: 'Блейз', icon: 'FIREDUST_DAGGER', where: 'Crimson Isle → Smoldering Tomb (с 4 уровня есть свиток телепорта) и Stronghold',
    unlock: 'Нужен Voidgloom Seraph T3',
    tiers: [
      { hp: '2,5 млн', mech: 'Immolate: истинный урон каждую секунду; на 50% HP делится на Quazii и Typhoeus' },
      { hp: '10 млн', mech: 'Hellion Shield: урон режется на 99%, если Attunement кинжала не совпала; щит меняется каждые 8 ударов. С 50% HP Fire Pillars: сломай столб 8 ударами за 7 с' },
      { hp: '45 млн', mech: 'Демоны делятся дважды, на 2/3 и 1/3 HP. С 1/3 HP огненные ямы DDR Apocalypse (950 true damage в секунду); луч ROFLcopter у Quazii лечит его' },
      { hp: '150 млн', mech: 'Как T3, но ямы бьют на 2 865 в секунду; у Typhoeus огненный след (1 350 true damage)' },
    ],
    gear: [
      'Оружие: только кинжалы этого слеера, и нужны оба из пары — Firedust и Twilight (2 уровень) → Kindlebane и Mawdredge (4) → Pyrochaos и Deathripper (6)',
      'Против щита переключай Attunement кинжала (ПКМ), чтобы цвет совпадал: у каждого кинжала их две',
      'Урон чар идёт сквозь щит (вики: One For All для многих — лучший выбор по DPS); Opal Gemstone в боевых слотах брони и кинжалов гасит true damage босса',
      'Броня: Crimson Armor из сундуков Kuudra — её Dominus бьёт сквозь Hellion Shield (Crimson Swipes); способности и магия режутся на 99%, поэтому Aurora и маг-сеты не нужны. На старте хватит любой сильной брони ближнего боя',
    ],
    money: 'Дорогие редкие дропы: High Class Archfiend Dice, Fine Opal Gemstone, Kelvin/Subzero Inverter, Scorched Power Crystal, Wilson\'s Engineering Plans. Ещё Derelict Ashe и Enchanted Blaze Powder.',
  },
  vampire: {
    title: 'Riftstalker Bloodfiend', ru: 'Вампир', icon: 'STEAK_STAKE', where: 'Rift → Stillgore Château',
    unlock: 'Нужен Sven Packmaster T3 и дорога в Stillgore Château (Globulate Timecharm в Rift)',
    motes: true,
    tiers: [
      { hp: '625', mech: 'Coagulation, Spectral Form, Mania' },
      { hp: '1100', mech: 'Twinclaws (уклоняйся), Stonewrath' },
      { hp: '1800', mech: 'Killer Spring, Impel (жми нужную кнопку)' },
      { hp: '2400', mech: 'Всё прежнее, бьёт сильнее. Нужен Combat 15' },
      { hp: '3000', mech: 'Blood Ichor: кровавые лужи, из них надо выходить. Нужен Combat 25' },
    ],
    gear: [
      'В Rift своё снаряжение: всё решают Hearts и Rift-статы, а не броня основного мира',
      'Steak Stake (2 уровень) добивает босса на низком HP; Super Sharp \'n Stabby Steak Stake — с 3 уровня',
      'Silver-Laced Karambit → Silver-Twist Karambit, Leggings of the Coven, Lively Sepulture Chestplate (5 уровень)',
    ],
    money: 'Монет почти не даёт, зато окупается в Motes: 1 000 за босса плюс дроп для Motes Grubber. Главная ценность — Rift Time и SkyBlock XP за уровни, McGrubber\'s Burger и Unfanged Vampire Part.',
  },
};

// Что открывает каждый уровень слеера (NEU items: slayer_req и строки «Requires … Slayer N»)
export const SLAYER_UNLOCKS = {
  zombie: { 1: ['WAND_OF_HEALING'], 2: ['ZOMBIE_RING', 'REVENANT_VISCERA'], 3: ['REVENANT_SWORD', 'CRYSTALLIZED_HEART', 'WAND_OF_MENDING'], 4: ['REVENANT_BOOTS', 'REVENANT_LEGGINGS'], 5: ['REVENANT_CHESTPLATE', 'DEVOUR_RING', 'VOODOO_DOLL', 'REVENANT_GENERATOR_1'], 6: ['REAPER_SWORD', 'REVIVED_HEART', 'WAND_OF_RESTORATION'], 7: ['REAPER_MASK', 'REAPER_SCYTHE', 'REAPER_CHESTPLATE', 'ZOMBIE_ARTIFACT', 'WAND_OF_ATONEMENT'], 8: ['AXE_OF_THE_SHREDDED', 'WARDEN_HELMET', 'REAPER_ORB'], 9: ['REVENANT_GENERATOR_12'] },
  spider: { 1: ['SPIDER_RING'], 2: ['TARANTULA_SILK'], 3: ['RECLUSE_FANG', 'SCORPION_BOW'], 4: ['TARANTULA_BOOTS', 'TARANTULA_LEGGINGS'], 5: ['TARANTULA_HELMET', 'TARANTULA_CHESTPLATE', 'TARANTULA_GENERATOR_1'], 6: ['SCORPION_FOIL', 'SPIDER_ARTIFACT', 'TARANTULA_TALISMAN'], 7: ['PRIMORDIAL_CHESTPLATE', 'MOSQUITO_BOW', 'TARANTULA_RING', 'SURVIVOR_CUBE'], 8: ['STING', 'THE_PRIMORDIAL'] },
  wolf: { 1: ['RED_CLAW_TALISMAN'], 2: ['RADIANT_POWER_ORB', 'EDIBLE_MACE'], 3: ['AATROX_BATPHONE', 'HELMET_OF_THE_PACK', 'CHESTPLATE_OF_THE_PACK'], 4: ['SHAMAN_SWORD', 'RED_CLAW_RING', 'MANA_FLUX_POWER_ORB'], 5: ['MASTIFF_CHESTPLATE', 'MASTIFF_HELMET', 'RED_CLAW_ARTIFACT', 'WEIRD_TUBA'], 6: ['POOCH_SWORD', 'HUNTER_TALISMAN', 'OVERFLUX_POWER_ORB', 'SLAYENT_RING', 'SLAYER_PROMOTION', 'WOLF_REPELLENT'], 7: ['HUNTER_RING', 'PLASMAFLUX_POWER_ORB', 'WOLFHOUND_CHESTPLATE', 'WOLFHOUND_HELMET', 'BLOOD_INJECTOR'], 8: ['ETHOLOGIST_ARTIFACT', 'VENGEFUL_MONARCH_GLOVES', 'WOLF_FUR_MIXIN'] },
  enderman: { 1: ['VOIDWALKER_KATANA'], 2: ['SOULFLOW_PILE', 'NULL_OVOID', 'LESSER_SOULFLOW_ENGINE'], 3: ['VOIDEDGE_KATANA', 'SOUL_ESOWARD'], 4: ['FINAL_DESTINATION_CHESTPLATE', 'VOIDLING_GENERATOR_1', 'POCKET_ESPRESSO_MACHINE'], 5: ['VORPAL_KATANA', 'JUJU_SHORTBOW', 'GLOOMLOCK_GRIMOIRE', 'SOULFLOW_ENGINE', 'HANDY_BLOOD_CHALICE'], 6: ['ATOMSPLIT_KATANA', 'ASPECT_OF_THE_VOID', 'GYROKINETIC_WAND', 'SINSEEKER_SCYTHE'], 7: ['TERMINATOR', 'ENDER_RELIC', 'ETHERWARP_CONDUIT', 'SOULFLOW_SUPERCELL'] },
  blaze: { 2: ['FIREDUST_DAGGER', 'MAWDUST_DAGGER'], 3: ['BURSTSTOPPER_TALISMAN', 'INFERNO_GENERATOR_1', 'WARNING_FLARE', 'UPGRADE_STONE_FROST'], 4: ['BURSTFIRE_DAGGER', 'BURSTMAW_DAGGER', 'DEMONLORD_GAUNTLET', 'SMOLDERING_CHAMBERS_TRAVEL_SCROLL'], 5: ['DESTRUCTION_CLOAK', 'UPGRADE_STONE_GLACIAL'], 6: ['HEARTFIRE_DAGGER', 'HEARTMAW_DAGGER', 'ALERT_FLARE'], 7: ['ANNIHILATION_CLOAK', 'BURSTSTOPPER_ARTIFACT', 'SOS_FLARE', 'UPGRADE_STONE_SUBZERO'], 8: ['GABAGOEY_MIXIN'] },
  vampire: { 1: ['SILVER_LACED_KARAMBIT', 'ANTI_BITE_SCARF', 'HOLY_ICE'], 2: ['STEAK_STAKE', 'JUICY_HEALING_MELON'], 3: ['SHARP_STEAK_STAKE', 'LEGGINGS_OF_THE_COVEN', 'BLOODBADGE'], 4: ['SILVERTWIST_KARAMBIT', 'ANTI_BITE_SCARF_2'], 5: ['LIVELY_SEPULTURE_CHESTPLATE', 'VAMPIRE_DENTIST_RELIC'] },
};

// Редкие дропы (RNG-метр, NEU constants/rngscore.json → slayer)
export const SLAYER_RNG = {
  zombie: ['WARDEN_HEART', 'SHARD_OF_THE_SHREDDED', 'SCYTHE_BLADE', 'SEVERED_HAND', 'BEHEADED_HORROR', 'REVENANT_CATALYST', 'UNDEAD_CATALYST', 'SNAKE_RUNE;1', 'SMITE;6', 'FESTERING_MAGGOT'],
  spider: ['PRIMORDIAL_EYE', 'SHRIVELED_WASP', 'ENSNARED_SNAIL', 'DIGESTED_MOSQUITO', 'TARANTULA_TALISMAN', 'FLY_SWATTER', 'VIAL_OF_VENOM', 'TARANTULA_CATALYST', 'BANE_OF_ARTHROPODS;6', 'BITE_RUNE;1'],
  wolf: ['OVERFLUX_CAPACITOR', 'GRIZZLY_BAIT', 'RED_CLAW_EGG', 'COUTURE_RUNE;1', 'HAMSTER_WHEEL', 'FURBALL', 'CRITICAL;6', 'BUTCHER;6', 'SPIRIT_RUNE;1', 'SLAYENT_RING', 'EVER_REGENERATING_HEART', 'NATURE_SPIRIT', 'POINTY_EYE', 'SOUL_OF_THE_OMEGA', 'PLASMA_NUCLEUS'],
  enderman: ['JUDGEMENT_CORE', 'EXCEEDINGLY_RARE_ENDER_ARTIFACT_UPGRADER', 'ENDSTONE_IDOL', 'ETHERWARP_MERGER', 'HANDY_BLOOD_CHALICE', 'POCKET_ESPRESSO_MACHINE', 'SINFUL_DICE', 'TRANSMISSION_TUNER', 'NULL_ATOM', 'SUMMONING_EYE', 'HAZMAT_ENDERMAN', 'DRAGON_RUNE;1', 'ENDERSNAKE_RUNE;1'],
  blaze: ['HIGH_CLASS_ARCHFIEND_DICE', 'WILSON_ENGINEERING_PLANS', 'SUBZERO_INVERTER', 'KELVIN_INVERTER', 'FINE_OPAL_GEM', 'SCORCHED_POWER_CRYSTAL', 'ARCHFIEND_DICE', 'MANA_DISINTEGRATOR', 'SCORCHED_BOOKS', 'FIERY_BURST_RUNE;1', 'LAVATEARS_RUNE;1', 'CRUDE_GABAGOOL_DISTILLATE', 'WISP_POTION'],
  vampire: ['MCGRUBBER_BURGER', 'UNFANGED_VAMPIRE_PART', 'BUBBA_BLISTER', 'GUARDIAN_LUCKY_BLOCK', 'SOULTWIST_RUNE;1', 'CHOCOLATE_CHIP'],
};

// ---------- Dungeons ----------
export { MASTER_REQ, FLOOR_REQ } from '../../catalog/nodes/progress.js';
export const FLOORS = [
  { f: 0, boss: 'The Watcher' },
  { f: 1, boss: 'Bonzo', loot: ['BONZO_STAFF', 'BONZO_MASK'], mloot: ['MASTER_SKULL_TIER_1'] },
  { f: 2, boss: 'Scarf', loot: ['ADAPTIVE_BELT', 'STONE_BLADE', 'RED_SCARF'], mloot: ['MASTER_SKULL_TIER_2'] },
  { f: 3, boss: 'The Professor', loot: ['ADAPTIVE_CHESTPLATE', 'SUSPICIOUS_VIAL'], mloot: ['FIRST_MASTER_STAR'] },
  { f: 4, boss: 'Thorn', loot: ['SPIRIT;4', 'ITEM_SPIRIT_BOW', 'SPIRIT_SWORD'], mloot: ['SECOND_MASTER_STAR', 'SPIRIT_MASK'] },
  { f: 5, boss: 'Livid', loot: ['LAST_BREATH', 'SHADOW_FURY', 'LIVID_DAGGER', 'SHADOW_ASSASSIN_CHESTPLATE'], mloot: ['THIRD_MASTER_STAR'] },
  { f: 6, boss: 'Sadan', loot: ['GIANTS_SWORD', 'PRECURSOR_EYE', 'NECROMANCER_LORD_CHESTPLATE', 'SUMMONING_RING'], mloot: ['FOURTH_MASTER_STAR'] },
  { f: 7, boss: 'Necron (Maxor, Storm, Goldor, Necron)', loot: ['NECRON_HANDLE', 'IMPLOSION_SCROLL', 'SHADOW_WARP_SCROLL', 'WITHER_SHIELD_SCROLL', 'WITHER_CHESTPLATE'], mloot: ['FIFTH_MASTER_STAR', 'DARK_CLAYMORE', 'MASTER_SKULL_TIER_5'] },
];
// Броня Wither по классам (POWER — Necron, WISE — Storm, TANK — Goldor, SPEED — Maxor): главный сет класса — факт справочника (catalog/armor.js)
export { WITHER_SETS };
// Снаряжение классов Catacombs по вики (Tutorial:Archer / Berserk / Right-Click Mage / Tank / Healer Guide, сверено 06.12.2026): оружие и броня — факты справочника
// (catalog/armor.js, CLASS_GEAR_FACTS: weapons — от лучшего к первому; armor — от первого к лучшему, третий элемент — с какого этажа падает сет).
// Здесь остались подсказки гайду: что взять к сету и короткое описание класса.
const CLASS_TEXT = {
  archer: {
    armorHint: "К трём частям Necron's Armor лучники берут Maxor's Boots ради Speed. Strong и Superior Dragon Armor лучнику не нужны.",
    // вики Tutorial:Archer_Guide: «much more recommended to play Berserk until one obtains a powerful bow like the Juju Shortbow, or Terminator»
    note: 'Archer стреляет только из Shortbow: луки с натяжением в Catacombs почти бесполезны. До Juju Shortbow вики советует играть за Berserk; лучший лук — Terminator.',
  },
  berserk: {
    armorHint: "Шлем к Necron's Armor — Golden или Diamond Necron Head.",
    // вики Tutorial:Berserk_Guide: Giant's Sword «is not worth buying on the Auction House», Terminator — в Master Mode «a better alternative»
    note: "Berserk — ближний урон. Super, Hyper и Giant Cleaver меняет Ophelia в Dungeon Hub: прошлый меч и доплата. Bouquet of Lies крафтят из Flower of Truth, Dark Claymore падает в M7. Giant's Sword вики не советует покупать на аукционе, а в Master Mode ставит Terminator выше мечей.",
  },
  mage: {
    // вики Tutorial:Right-Click_Mage_Guide (Recommended Armor Sets: Goggles вместо шлема сета — Dark → Shadow → Wither), Shadow_Goggles
    // (после F3, +200 Intelligence), Wither_Goggles (после F6, +300 Intelligence; данные Hypixel: DUNGEON_TIER 3 и 6)
    armorHint: "Вместо шлема сета маги носят Goggles: Shadow Goggles после F3, с F6 — Wither Goggles, и к Wise Dragon Armor, и к Storm's Armor. Necromancer Lord Armor (F6) — только если не хватает живучести: Health и Defense у него больше, но Intelligence намного меньше, чем у Wise Dragon.",
    note: 'Mage чистит комнаты способностями: с F4 — Spirit Sceptre, потом Yeti Sword, в конце Hyperion с тремя свитками (Implosion, Shadow Warp, Wither Shield).',
  },
  tank: {
    // вики Tutorial:Tank_Guide: Reaper Mask «is the definitive Tank helmet … outclassing a Mender Crown», а Goldor's Helmet даёт больше EHP;
    // его «double Vitality» там устарело — с 10.06.2026 у Reaper Mask Mending и Vitality +60. До Malik множителя Catacombs у него нет
    armorHint: 'Шлем танка — Reaper Mask (Zombie Slayer 7), превращённый у Malik (Catacombs 24): живучести от него больше, чем от Mender Crown, а ещё он даёт Mending и Vitality. До превращения — шлем своего сета.',
    note: 'Tank держит урон на себе. Оружие ему нужно, чтобы чистить мобов рядом, главное — броня.',
  },
  healer: {
    // Mending с 5 звёздами: Mender Crown 80 → 120, Reaper Mask после Malik 60 → 90 (вики Mending, Changelog 10.06.2026: Reaper Mask больше не
    // удваивает Mending и Vitality). Tutorial:Healer_Guide ещё пишет «doubles your Mending» — это до патча
    armorHint: 'Шлем лекаря — Mender Fedora (после F3), потом Mender Crown (после F6): Mending у них больше, чем у Reaper Mask, и растёт со звёздами.',
    note: 'Healer лечит группу способностями класса, а бьёт тем же оружием, что Berserk, Archer или Mage.',
  },
};
export const CLASS_GEAR = Object.fromEntries(Object.entries(CLASS_GEAR_FACTS).map(([k, f]) => [k, { ...f, ...CLASS_TEXT[k] }]));
// Какие отдельные части показать классу: факты вики — в справочнике (armor-facts.json → classes.parts, отмеченные guide); что они дают (бонус
// стрелам, ×2 статов, Ability Damage, лечение), берётся из лора NEU: card.labels.piece и card.stats. Golden/Diamond Head — из справочника целиком.
export const CLASS_PARTS = Object.fromEntries(Object.entries(CLASS_GEAR_FACTS).map(([k, c]) => [k, c.parts.filter(x => x.guide).map(x => x.id)]));
export const DUNGEON_ESSENTIALS = [
  { id: 'SPIRIT_MASK', hint: 'спасает от смерти раз в 30 с; носить — после победы на M4' },
  { id: 'BONZO_MASK', alt: ['STARRED_BONZO_MASK'], hint: 'ещё одна «вторая жизнь» (F1/M1)' },
  { id: 'ASPECT_OF_THE_VOID', hint: 'телепорт и Etherwarp по комнатам' },
  { id: 'INFINITE_SPIRIT_LEAP', alt: ['SPIRIT_LEAP'], hint: 'прыжок к сокоманднику' },
  { id: 'WITHER_CLOAK', hint: 'Creeper Veil 10 секунд гасит удары за Vitality; бить самому в это время нельзя' },
  { id: 'ICE_SPRAY_WAND', hint: 'замораживает мобов, нужен на M-этажах' },
  { id: 'SPRING_BOOTS', hint: 'высокий прыжок через стены' },
  { id: 'CATACOMBS_EXPERT_RING', hint: 'аксессуар для данжей' },
];

// ---------- Kuudra ----------
// Тиры брони Kuudra и сеты (бонус сета из лора NEU; роль — по тому, от чего копятся стаки бонуса: вики, страницы сетов) — справочник, catalog/armor.js
export { KUUDRA_TIERS };
export const KUUDRA_SETS = KUUDRA_FAMILIES;
export const KUUDRA_LOOT = ['KUUDRA_TEETH', 'ESSENCE_CRIMSON', 'HEAVY_PEARL', 'WHEEL_OF_FATE', 'HELLSTORM_STAFF', 'BURNING_KUUDRA_CORE', 'TENTACLE_DYE'];
