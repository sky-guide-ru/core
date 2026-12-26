// Справочные данные для «Bank», «Bits» и советов по Maxwell.
// Источники (вики из облака недоступны, поэтому сверено по данным модов и гайду):
// - ступени банка и потолки процентов: гайд «Should you upgrade your bank?» (hypixel.net, 2021–2022),
//   названия улучшений — NEU constants/sblevels.json (BANK_UPGRADE_*), ступени процентов выведены из потолков гайда;
// - цены Community Shop в Bits: kr45732/skyblock-plus-data BitPrices.json (июль 2024);
// - множители Bits за Fame: SkyHanni-REPO constants/FameRank.json;
// - силы Maxwell: лор Power Stone в NEU items (статы при 250 Accessory Power).
import { COOKIE_BUFF } from '../catalog/buffs.js';

// Проценты платятся раз в сезон SkyBlock (3 месяца = 31 час), каждая ступень — свой процент на свой кусок баланса.
// max — потолок баланса счёта, upgradeCoins — примерная стоимость перехода с предыдущего счёта (монеты + предметы по ценам 2021).
// Счета, потолки и ступени — вики hypixelskyblock.minecraft.wiki «Bank», сверено 28.11.2026.
// upgradeBlocks — сколько Enchanted Gold Block нужно сверх монет; upgradeCoins — монеты + блоки по ~120 тыс. (если живой цены нет)
export const BANK_TIERS = [
  { id: 'STARTER', name: 'Starter', max: 50e6, upgradeCoins: 0, upgradeBlocks: 0, brackets: [[10e6, 0.02], [5e6, 0.01]] },
  { id: 'GOLD', name: 'Gold', max: 100e6, upgradeCoins: 5.12e6, coinsOnly: 5e6, upgradeBlocks: 1, brackets: [[10e6, 0.02], [10e6, 0.01]] },
  { id: 'DELUXE', name: 'Deluxe', max: 250e6, upgradeCoins: 10.6e6, coinsOnly: 10e6, upgradeBlocks: 5, brackets: [[10e6, 0.02], [10e6, 0.01], [10e6, 0.005]] },
  { id: 'SUPER_DELUXE', name: 'Super Deluxe', max: 500e6, upgradeCoins: 27.4e6, coinsOnly: 25e6, upgradeBlocks: 20, brackets: [[10e6, 0.02], [10e6, 0.01], [10e6, 0.005], [20e6, 0.002]] },
  { id: 'PREMIER', name: 'Premier', max: 1e9, upgradeCoins: 56e6, coinsOnly: 50e6, upgradeBlocks: 50, brackets: [[10e6, 0.02], [10e6, 0.01], [10e6, 0.005], [20e6, 0.002], [110e6, 0.001]] },
  { id: 'LUXURIOUS', name: 'Luxurious', max: 6e9, upgradeCoins: 112e6, coinsOnly: 100e6, upgradeBlocks: 100, brackets: [[10e6, 0.02], [10e6, 0.01], [10e6, 0.005], [20e6, 0.002], [110e6, 0.001], [5e9, 0.0001]] },
  { id: 'PALATIAL', name: 'Palatial', max: 60e9, upgradeCoins: 224e6, coinsOnly: 200e6, upgradeBlocks: 200, brackets: [[10e6, 0.02], [10e6, 0.01], [10e6, 0.005], [20e6, 0.002], [110e6, 0.001], [5e9, 0.0001], [50e9, 0.00001]] },
];
/** Вехи Музея поднимают проценты банка максимум на 72% (вики «Bank»). */
export const MUSEUM_INTEREST_MAX = 0.72;

// Реальное время: SkyBlock-день = 20 минут, месяц = 31 день, сезон = 3 месяца
export const SB_EPOCH = 1560275700000;
export const SB_DAY = 20 * 60_000;
export const SB_MONTH = 31 * SB_DAY;
export const SB_SEASON = 3 * SB_MONTH; // 31 час

export const COOKIE_BITS = COOKIE_BUFF.bits; // Bits за одно печенье до множителя Fame (справочник, feature-facts buffs)

export const FAME_RANKS = [
  ['New player', 0, 1.0], ['Settler', 20e3, 1.1], ['Citizen', 80e3, 1.2], ['Contributor', 200e3, 1.3], ['Philanthropist', 400e3, 1.4],
  ['Patron', 800e3, 1.6], ['Famous Player', 1.5e6, 1.8], ['Attaché', 3e6, 1.9], ['Ambassador', 10e6, 2.0], ['Statesperson', 20e6, 2.04],
  ['Senator', 33e6, 2.08], ['Dignitary', 50e6, 2.12], ['Councilor', 72e6, 2.16], ['Minister', 100e6, 2.2], ['Premier', 135e6, 2.22],
  ['Chancellor', 178e6, 2.24], ['Supreme', 230e6, 2.26], ['Overseer', 250e6, 2.28], ['Regent', 290e6, 2.3], ['Viceroy', 330e6, 2.32],
  ['Sovereign', 370e6, 2.34], ['Archon', 410e6, 2.36], ['Imperator', 450e6, 2.38], ['Paragon', 500e6, 2.4],
].map(([name, fame, mult]) => ({ name, fame, mult }));

// Community Shop (Elizabeth) → предметы за Bits. use — зачем брать себе; group — для подсказки
export const BITS_SHOP = [
  { id: 'GOD_POTION_2', bits: 1500, use: 'Зелье бога: все эффекты сразу на 12+ часов (в офлайне не тратится)' },
  { id: 'KISMET_FEATHER', bits: 1350, use: 'Перебросить сундук наград в данже (M5–M7 — ради дорогих дропов)' },
  { id: 'KAT_FLOWER', bits: 500, use: 'Ускоряет прокачку питомца у Kat' },
  { id: 'KAT_BOUQUET', bits: 2500, use: 'Букет — сильнее ускоряет Kat, выгоден для дорогих апгрейдов питомцев' },
  { id: 'HEAT_CORE', bits: 3000, use: 'Крафт Magma Lord и т.п.' },
  { id: 'HYPER_CATALYST_UPGRADE', bits: 300, use: 'Улучшение катализатора миньонов' },
  { id: 'ULTIMATE_CARROT_CANDY_UPGRADE', bits: 8000, use: 'Делает Ultimate Carrot Candy для питомцев' },
  { id: 'COLOSSAL_EXP_BOTTLE_UPGRADE', bits: 1200, use: 'Колоссальная бутылка опыта' },
  { id: 'JUMBO_BACKPACK_UPGRADE', bits: 4000, use: 'Jumbo Backpack — самый большой рюкзак', once: true },
  { id: 'MINION_STORAGE_EXPANDER', bits: 1500, use: 'Больше места в миньоне' },
  { id: 'MATRIARCH_PARFUM', bits: 1200, use: 'Лишний заход к Matriarch за жемчугом' },
  { id: 'HOLOGRAM', bits: 2000, use: 'Декор острова' },
  { id: 'DITTO_BLOB', bits: 600, use: 'Ингредиент для Ditto-скинов' },
  { id: 'BUILDERS_WAND', bits: 12000, use: 'Строительство', once: true },
  { id: 'BLOCK_ZAPPER', bits: 5000, use: 'Быстро убирать блоки', once: true },
  { id: 'BITS_TALISMAN', bits: 15000, use: 'Аксессуар: +Accessory Power, если его ещё нет', accessory: true, once: true },
  { id: 'POCKET_SACK_IN_A_SACK', bits: 8000, use: 'Больше места в мешках (до 3 штук на мешок)' },
  { id: 'LARGE_DUNGEON_SACK', bits: 10000, use: 'Мешок для данж-лута', once: true },
  { id: 'RUNE_SACK', bits: 10000, use: 'Мешок для рун', once: true },
  { id: 'PORTALIZER', bits: 4800, use: 'Портал на остров' },
  { id: 'TRIO_CONTACTS_ADDON', bits: 6450, use: 'Абифон: ещё 3 контакта' },
  { id: 'ABICASE_SUMSUNG_1', bits: 15000, use: 'Чехол абифона: +AP как аксессуар', accessory: true, once: true },
  { id: 'AUTOPET_RULES_2', bits: 21000, use: '+2 правила автосмены питомцев', once: true },
  { id: 'INFERNO_FUEL_BLOCK', bits: 75, use: 'Топливо для Inferno-миньонов' },
  { id: 'EXPERTISE;1', bits: 4000, use: 'Книга Expertise (удочка)' },
  { id: 'COMPACT;1', bits: 4000, use: 'Книга Compact (кирка/бур)' },
  { id: 'CULTIVATING;1', bits: 4000, use: 'Книга Cultivating (мотыга)' },
  { id: 'CHAMPION;1', bits: 4000, use: 'Книга Champion (оружие)' },
  { id: 'HECATOMB;1', bits: 6000, use: 'Книга Hecatomb (данжи)' },
  { id: 'DYE_PURE_BLACK', bits: 250000, use: 'Pure Black Dye: самая дорогая краска для брони, обычно берут на продажу' },
  { id: 'DYE_PURE_WHITE', bits: 250000, use: 'Pure White Dye: самая дорогая краска для брони, обычно берут на продажу' },
  { id: 'ACCESSORY_ENRICHMENT', bits: 5000, use: 'Accessory Enrichment: +1 очко Tuning на Legendary или Mythic аксессуаре' },
];
