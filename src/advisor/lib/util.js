// Общие помощники модуля advisor: цены, форматирование, предметы игрока, уровни питомцев.
import NEU_MIN from '../data/neu-min.json' with { type: 'json' };
import { englishName } from '../../names.js';
import { neu } from '../../neu.js';
import { combatSnapshot, neuForCalc } from '../../calc/power.js';
import { buildKit } from '../../calc/kit.js';
import { tx } from '../../../i18n/msg.js';
import { profileMode } from '../../lib/profile-mode.js';
import { unitIndex } from '../../lib/num-units.js';

const COIN_UNITS = [[1e3, 'тыс.', 1], [1e6, 'млн', 2], [1e9, 'млрд', 2]];
// единица — в самом шаблоне: по ключу «{0} млн» английская версия пишет «8.75M», а не «8.75 M»
const COIN_TEXT = [x => tx`${x} тыс.`, x => tx`${x} млн`, x => tx`${x} млрд`];

/**
 * @typedef {Object} AdvisorOptions
 * @property {(id: string) => number} [price]  Цена предмета в монетах (по умолчанию 0 — без цен). Ядро передаёт priceOf.
 * @property {(id: string) => number} [buyPrice]  Цена покупки сейчас (Instant Buy). Ядро передаёт buyPriceOf.
 * @property {(id: string) => number} [lots]  Сколько штук продают сейчас (prices.js lotsOf). Не передали — не знаем, считаем, что хватает.
 * @property {(id: string) => (string|null|undefined)} [itemName]  Имя предмета по id (из neu.items).
 * @property {Object} [constants]  neu.constants (leveling, pets, misc, fairy_souls). По умолчанию — загруженные сервером (neu.js): страница плана и советы
 *   считают бой по одним числам. Не загружены — встроенные копии.
 * @property {Map} [items]  neu.items, по умолчанию — тоже из neu.js
 * @property {Array<Object>} [moneyMethods]  Результат moneyMethods(member) из модуля prices.
 * @property {Object<string, number[]>} [collectionTiers]  id коллекции → пороги тиров (из /v2/resources/skyblock/collections).
 * @property {number} [now]  Метка времени (для тестов).
 * @property {(id: string) => ({ kind: string, text: string, coins?: number }|null)} [obtain]  Как добыть предмет без рынка
 *   (lib/npc-shop.js obtainHint): для Ironman, Stranded и Bingo план пишет «купить у NPC» или «добыть: где».
 */

/** Собирает контекст с безопасными значениями по умолчанию. */
export function makeCtx(member, acc, gear, opts = {}) {
  const c = opts.constants || neu.constants;
  const data = {
    petLevels: c.pets?.pet_levels || NEU_MIN.petLevels,
    petRarityOffset: c.pets?.pet_rarity_offset || NEU_MIN.petRarityOffset,
    petTypes: c.pets?.pet_types || NEU_MIN.petTypes,
    slayerXp: c.leveling?.slayer_xp || NEU_MIN.slayerXp,
    slayerBossXp: c.leveling?.slayer_boss_xp || NEU_MIN.slayerBossXp,
    slayerBossXpType: c.leveling?.slayer_boss_xp_type || NEU_MIN.slayerBossXpType,
    slayerHighestTier: c.leveling?.slayer_to_highest_tier || NEU_MIN.slayerHighestTier,
    hotf: c.leveling?.HOTF || NEU_MIN.hotf,
    minionMaxTier: c.misc?.minions || NEU_MIN.minionMaxTier,
    fairySoulsMax: c.fairy_souls?.['Max Souls'] || NEU_MIN.fairySoulsMax,
    essenceCosts: c.essencecosts || {}, // Essence и монеты за звёзды вещей
  };
  const rawPrice = typeof opts.price === 'function' ? opts.price : null;
  const ask = (of, id) => {
    if (!of || !id) return 0;
    try { const v = Number(of(id)); return Number.isFinite(v) && v > 0 ? v : 0; } catch { return 0; }
  };
  const price = id => ask(rawPrice, id);
  const buyPrice = typeof opts.buyPrice === 'function' ? opts.buyPrice : null;
  const owned = collectOwned(member);
  const liquid = (member.purse || 0) + (member.bank || 0) + (member.personalBank || 0);
  // Боевая сводка по движку расчёта (лист статов, удар, EHP). Сломалась — план работает и без неё
  let power = null;
  try { power = combatSnapshot(member, c); } catch { power = null; }
  // Всё, из чего игрок собирает боевой набор (Wardrobe, снаряжение, питомцы, оружие) — считается один раз, по требованию
  let kit;
  const getKit = () => {
    if (kit === undefined) { try { kit = buildKit(member, { ...neuForCalc(c), items: opts.items || neu.items }); } catch { kit = null; } }
    return kit;
  };
  return {
    power,
    kit: getKit,
    mayorPerks: Array.isArray(opts.mayorPerks) ? opts.mayorPerks : [],
    m: member,
    acc: acc || null,
    gear: gear || null,
    opts,
    data,
    price,
    // цена покупки сейчас (Instant Buy на Bazaar): материалы крафта и гемы; price для них — цена продажи, она ниже на спред
    buy: id => ask(buyPrice, id) || price(id),
    lots: id => opts.lots?.(id) ?? Infinity,
    hasPrices: !!rawPrice,
    // Ironman, Stranded, Bingo: нет Bazaar и аукциона — правила пишут свой вариант текста (добыть, а не купить)
    mode: profileMode(member.gameMode),
    market: profileMode(member.gameMode).market,
    obtain: (id, count) => { try { return (opts.obtain && id && opts.obtain(id, count)) || null; } catch { return null; } },
    // Питомцы в NEU называются «[Lvl {LVL}] Megalodon»: шаблон уровня не показываем, где бы ни взялось имя
    name: id => String((opts.itemName && opts.itemName(id)) || englishName(id)).replace(/§./g, '').replace(/^\[Lvl \{LVL\}\]\s*/, ''),
    owned,
    liquid,
  };
}

/** HYPERION → Hyperion, ENDER_DRAGON;4 → Ender Dragon */
/** «Wolf Pet», а не «Wolf»: одним словом это часто имя моба, и ссылка в тексте открыла бы его, а не питомца. */
export const petName = n => (/ Pet$/.test(n) ? n : `${n} Pet`);

export function prettyId(id) {
  if (!id) return '';
  return String(id).split(';')[0].toLowerCase().split('_').map(w => w ? w[0].toUpperCase() + w.slice(1) : w).join(' ');
}

/** Монеты по-русски: 1,2 млн, 3,4 млрд. */
export function fmtCoins(n) {
  if (n == null || Number.isNaN(n)) return '—';
  const a = Math.abs(n);
  const i = unitIndex(a, COIN_UNITS);
  if (i < 0) return Math.round(n).toLocaleString('ru-RU');
  const [v, , d] = COIN_UNITS[i];
  return COIN_TEXT[i]((n / v).toLocaleString('ru-RU', { maximumFractionDigits: d }));
}

export const fmtNum = n => Math.round(n || 0).toLocaleString('ru-RU');

/** Accessory Power игрока: значение профиля, без него — сумма по сумке; 0 — аксессуаров нет или они скрыты */
export const accPower = ctx => ctx.m.magicalPower || ctx.acc?.calculatedMp || 0;

/** Склонение: plural(5, 'раз', 'раза', 'раз'). */
export function plural(n, one, few, many) {
  const a = Math.abs(n) % 100, b = a % 10;
  if (a > 10 && a < 20) return many;
  if (b > 1 && b < 5) return few;
  if (b === 1) return one;
  return many;
}

/** Цена с подписью или пустая строка, если цены нет. */
export function priceTag(ctx, id, count = 1) {
  const p = ctx.price(id);
  return p ? tx`~${fmtCoins(p * count)}` : '';
}

const STORAGE = [
  ['inventory', 'Инвентарь'], ['armor', 'Надето'], ['equipment', 'Экипировка'], ['wardrobe', 'Wardrobe'],
  ['enderChest', 'Ender Chest'], ['vault', 'Personal Vault'], ['quiver', 'Quiver'], ['talismans', 'Accessory Bag'], ['toolkit', 'Toolkit'],
];

/**
 * Все предметы игрока по id.
 * @returns {Map<string, Array<Object>>}
 */
export function collectOwned(m) {
  const map = new Map();
  const inv = m?.inv || {};
  const push = (it, where) => {
    if (!it?.id) return;
    const arr = map.get(it.id) || [];
    arr.push({ ...it, where });
    map.set(it.id, arr);
  };
  for (const [k, where] of STORAGE) for (const it of inv[k] || []) push(it, where);
  for (const [k, list] of Object.entries(inv.backpacks || {})) for (const it of list || []) push(it, tx`Backpack ${Number(k) + 1}`);
  return map;
}

/** Копии вещи у игрока вместе с версией за звёзды: STARRED_X делают из X, и в SkyBlock она заменяет X. */
export const copiesOf = (owned, id) => [...(owned?.get?.(id) || []), ...(owned?.get?.(`STARRED_${id}`) || [])];
export const ownsItem = (owned, id) => !!owned && (owned.has(id) || owned.has(`STARRED_${id}`));
export const hasItem = (ctx, id) => ownsItem(ctx.owned, id);

/** Сколько частей сета брони есть у игрока (максимум по каждому слоту). У Salmon Armor нынешние части — SALMON_HELMET_NEW, прежние с 29.11.2020 не
 * крафтят (вики Salmon_Armor): годятся и те и другие */
export function setPieces(ctx, base) {
  return ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'].filter(s => ownsItem(ctx.owned, `${base}_${s}`) || ownsItem(ctx.owned, `${base}_${s}_NEW`)).length;
}

const PET_TIER_INDEX = { COMMON: 0, UNCOMMON: 1, RARE: 2, EPIC: 3, LEGENDARY: 4, MYTHIC: 5 };
export const petTierIndex = t => PET_TIER_INDEX[t] ?? -1;
export const PET_TIER_RU = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary', 'Mythic'];

/** Уровень питомца по опыту (таблица NEU, максимум 100; Golden Dragon считается до 100 для простоты). */
export function petLevel(ctx, pet) {
  const offset = ctx.data.petRarityOffset[pet.tier] ?? 0;
  const table = ctx.data.petLevels.slice(offset, offset + 99);
  let lvl = 1, xp = pet.exp || 0;
  for (const need of table) {
    if (xp < need) break;
    xp -= need;
    lvl++;
  }
  return Math.min(lvl, 100);
}

/** Лучший экземпляр питомца каждого типа. */
export function bestPets(ctx) {
  const best = new Map();
  for (const p of ctx.m.pets || []) {
    const cur = best.get(p.type);
    if (!cur || petTierIndex(p.tier) > petTierIndex(cur.tier) || (p.tier === cur.tier && p.exp > cur.exp)) best.set(p.type, p);
  }
  return best;
}

/** Ранний этап: скиллы и Catacombs ещё низкие — сначала вещи и ближайшие рубежи, дорогие и «поздние» шаги ниже */
export const isEarly = m => (m?.skillAverage || 0) < 15 && (m?.dungeons?.catacombs?.level || 0) < 10;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/**
 * Поправка на доступность (общая для советчика и шагов гайдов): шаг с ценой `cost`, на которую надо копить,
 * не может быть «главным сейчас». Половина всех денег — чуть ниже, больше, чем есть, — сильно ниже и пометка needsSaving.
 * liquid — кошелёк + банк + личный банк (makeCtx); coop — участников кооп-острова (Bank общий).
 */
export function budgetStep(s, liquid, coop = 1) {
  if (!(s?.cost > 0) || !(liquid >= 0)) return s;
  if (s.cost > liquid * 0.5 && s.cost <= liquid) s.priority -= 8;
  if (s.cost > liquid) {
    s.needsSaving = true;
    s.priority -= s.cost > liquid * 3 ? 40 : 30;
    s.why = (s.why || '') + tx` Сейчас на руках и в банке ${fmtCoins(liquid)}${coop > 1 ? ' (Bank общий на кооп-острове)' : ''} — нужно накопить.`;
  }
  return s;
}
