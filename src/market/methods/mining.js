// Методы заработка на майнинге: Dwarven Mines, Crystal Hollows, Glacite Tunnels и Mineshaft.
// Подключается из ../methods.js (MINING_METHODS) и ../method-details.js (MINING_DETAILS).
// Импортировать этот файл только через methods.js: он берёт оттуда помощники по профилю (циклический импорт ES,
// функции вызываются уже после загрузки обоих модулей).
//
// Как считаем доход: «сколько действий в час» (блоков, убийств, ранов) × таблица дропа × живая цена.
// Цена берётся по реальной продаже (sellValue: ордер Bazaar не выше обычной цены за неделю, аукцион — не выше
// медианы продаж), из всех форм предмета выбираем самую выгодную (сырьё, сжатое, Flawless и т.д.), а продаём
// не больше, чем рынок реально берёт: 10% дневного оборота Bazaar (добытое сырьё продают все майнеры, но один
// игрок забирает лишь часть спроса) и 15% продаж аукциона за сутки, как в крафт-флипах. Остаток — по цене NPC.
//
// Темп (действий в час) — оценка для хорошей, но не максимальной экипировки, два значения: [осторожно, обычно].
// Шансы дропа: NEU-REPO (мобы), hypixel-skyblock.fandom.com (Jungle Loot), Crystal Nucleus — справочник, skykings.net
// (Ghost и Scatha), трупы Mineshaft — патч 0.24.2 и вики «Frozen Corpses» (28.11.2026). Сверено 23.11.2026.
import { hasAny } from '../methods.js';
import { sellValue, buyPrice, DEMAND_SHARE } from '../flips.js';
import { nameOf } from '../util.js';
import { methodMf } from '../../calc/magic-find.js';
import { RARE_CHANCE, RARE_PER_HOUR, meterPerRun, mfRoll } from '../drop-income.js';
import { tx } from '../../../i18n/msg.js';
import { gemMiningStats, gemRoughPerHour, gemBlocksPerHour, coldRun, tunnelCold, metalPerHour, metalStats, nextTick, perksOn, MINING_FACTS } from '../activity-stats.js';
import { trend } from '../history.js';
import { activeNodes } from '../../guides/trees/index.js';

const M = 1_000_000;
/** Доля дневного оборота Bazaar, которую один игрок может продать добытым. */
export const GATHER_SHARE = 0.1;

// Гемы: из одного Flawless = 80 Fine = 6 400 Flawed = 512 000 Rough
const GEM_FORMS = g => [
  { id: tx`ROUGH_${g}_GEM`, per: 1 },
  { id: tx`FLAWED_${g}_GEM`, per: 80 },
  { id: tx`FINE_${g}_GEM`, per: 6400 },
  { id: tx`FLAWLESS_${g}_GEM`, per: 512_000 },
];
// Прочность блока гема после патча 0.27.3 (ноябрь 2026): Ruby 2 500, Topaz 3 500,
// Jasper/Onyx/Aquamarine/Citrine/Peridot 4 000; Amber, Sapphire, Jade, Amethyst, Opal — 3 000, как и были.
export const GEM_STRENGTH = { RUBY: 2500, AMBER: 3000, SAPPHIRE: 3000, JADE: 3000, AMETHYST: 3000, TOPAZ: 3500, ONYX: 4000, AQUAMARINE: 4000, CITRINE: 4000, PERIDOT: 4000 };
const HOLLOWS_GEMS = ['RUBY', 'AMBER', 'SAPPHIRE', 'JADE', 'AMETHYST', 'TOPAZ'];
const TUNNEL_GEMS = ['ONYX', 'AQUAMARINE', 'CITRINE', 'PERIDOT'];
const GEM_RU = { RUBY: 'Ruby', AMBER: 'Amber', SAPPHIRE: 'Sapphire', JADE: 'Jade', AMETHYST: 'Amethyst', TOPAZ: 'Topaz', ONYX: 'Onyx', AQUAMARINE: 'Aquamarine', CITRINE: 'Citrine', PERIDOT: 'Peridot', JASPER: 'Jasper', OPAL: 'Opal' };

/** Формы предмета, в которых его можно продать: id и сколько базовых штук в одной. */
const FORMS = {
  MITHRIL_ORE: [{ id: 'MITHRIL_ORE', per: 1 }, { id: 'ENCHANTED_MITHRIL', per: 160 }],
  TITANIUM_ORE: [{ id: 'TITANIUM_ORE', per: 1 }, { id: 'ENCHANTED_TITANIUM', per: 160 }],
  UMBER: [{ id: 'UMBER', per: 1 }, { id: 'ENCHANTED_UMBER', per: 160 }],
  TUNGSTEN: [{ id: 'TUNGSTEN', per: 1 }, { id: 'ENCHANTED_TUNGSTEN', per: 160 }],
  GLACITE: [{ id: 'GLACITE', per: 1 }, { id: 'ENCHANTED_GLACITE', per: 160 }],
};
for (const g of [...HOLLOWS_GEMS, ...TUNNEL_GEMS, 'JASPER', 'OPAL']) {
  const f = GEM_FORMS(g);
  f.forEach((x, i) => { FORMS[x.id] = f.slice(i).map(y => ({ id: y.id, per: y.per / x.per })); });
}

const npcOf = (ctx, id) => Number(ctx.npc?.get(id) || 0);

/**
 * Сколько чистыми принесут `count` штук предмета в час. Продаём смешанно: сначала в самой выгодной форме
 * (на одну базовую штуку, после налога), пока её берёт рынок (доля дневного оборота — оценка), остаток — в следующей
 * форме, последнее — NPC. Числа — средние за час: крупная форма (Flawless = 512 000 Rough) копится за несколько часов.
 * @returns {null | { perHour, unit, form, capped, market, channels: Array<{ id, base, units, perHour, market }> }}
 *   form/market — главный канал; capped — часть ушла дешевле из-за спроса; channels — объём и выручка по каналам.
 */
export function valueOf(ctx, id, count, { shareK = 1, priceK = 1 } = {}) {
  if (!count) return { perHour: 0, unit: 0, form: id, capped: false, market: null, channels: [] };
  const forms = FORMS[id] || [{ id, per: 1 }];
  const npcBest = forms.map(f => ({ f, unit: npcOf(ctx, f.id) / f.per })).sort((a, b) => b.unit - a.unit)[0];
  const opts = [];
  for (const f of forms) {
    const s = sellValue(ctx, f.id, 'offer');
    if (!s?.net || s.market === 'NPC') continue; // NPC (и режим без рынка) — ниже одним каналом без предела
    const share = s.market === 'Bazaar' ? GATHER_SHARE : DEMAND_SHARE.auction;
    // аукцион без статистики продаж: верим одной штуке в сутки, не больше
    const perDay = s.market === 'Bazaar' ? s.volumeDay : (s.sold24h ?? 1);
    // дроп реже раза в сутки рынок всегда купит: лимит спроса только для того, что идёт потоком
    const cap = count <= RARE_PER_HOUR ? Infinity : Math.max(perDay * share / 24, s.market === 'Bazaar' ? 0 : 1 / 24) * f.per;
    opts.push({ id: f.id, per: f.per, unit: s.net / f.per * priceK, cap: cap * shareK, market: s.market });
  }
  if (npcBest?.unit > 0) opts.push({ id: npcBest.f.id, per: npcBest.f.per, unit: npcBest.unit, cap: Infinity, market: 'NPC' });
  if (!opts.length) return null;
  opts.sort((a, b) => b.unit - a.unit);
  let left = count, perHour = 0;
  const channels = [];
  for (const o of opts) {
    if (left <= 0) break;
    const n = Math.min(left, o.cap);
    if (n <= 0) continue;
    channels.push({ id: o.id, base: n, units: n / o.per, perHour: n * o.unit, market: o.market });
    perHour += n * o.unit;
    left -= n;
  }
  const main = channels.slice().sort((a, b) => b.perHour - a.perHour)[0] || { id, market: null };
  const top = opts[0];
  return { perHour, unit: perHour / count, form: main.id, capped: channels.length > 1 || (channels[0] && channels[0].id !== top.id), market: main.market, channels };
}

/**
 * Доход в час по таблице дропа.
 * @param {Array<{id: string, n?: number, p?: number}>} loot  n — штук за раз, p — шанс (0..1) за одно действие
 * @param {number} perHour  действий в час
 * @returns {{ perHour: number, rows: Array<{id, count, perHour, capped, form, market}>, priced: number }}
 */
export function lootIncome(ctx, loot, perHour) {
  const byId = new Map();
  for (const l of loot) byId.set(l.id, (byId.get(l.id) || 0) + (l.n ?? 1) * (l.p ?? 1) * perHour);
  const rows = [];
  let sum = 0, priced = 0;
  for (const [id, count] of byId) {
    const v = valueOf(ctx, id, count);
    if (!v) continue;
    priced++;
    sum += v.perHour;
    rows.push({ id, count, perHour: v.perHour, capped: v.capped, form: v.form, market: v.market });
  }
  rows.sort((a, b) => b.perHour - a.perHour);
  return { perHour: sum, rows, priced };
}

/** Цена покупки (мгновенно); null, если купить негде — тогда расчёт с этой покупкой не делаем. */
const cost = (ctx, id) => buyPrice(ctx, id)?.price || null;
/** Таблица дропа, умноженная на число: «за час» = «за раз» × действий в час. */
const scaled = (loot, k) => loot.map(l => ({ ...l, p: (l.p ?? 1) * k }));

const fmtM = n => tx`${(n / M).toLocaleString('ru-RU', { maximumFractionDigits: 1 })} млн`;
const fmtK = n => n >= M ? fmtM(n) : n >= 10_000 ? tx`${Math.round(n / 1000).toLocaleString('ru-RU')} тыс.` : Math.round(n).toLocaleString('ru-RU');
const fmtCount = n => n >= 1000 ? tx`${fmtK(n)} шт.` : n >= 10 ? tx`${Math.round(n)} шт.` : tx`${n.toLocaleString('ru-RU', { maximumFractionDigits: 2 })} шт.`;
const rowText = (ctx, r) => tx`${nameOf(ctx, r.form)} — ${fmtK(r.perHour)}/ч${r.capped ? ' (упёрлись в спрос)' : ''}`;
const topOf = (ctx, rows, n = 5) => rows.filter(r => r.perHour > 0).slice(0, n).map(r => ({ id: r.form, name: nameOf(ctx, r.form), perHour: r.perHour }));

/** Двойной расчёт [осторожно, обычно] по таблице дропа. */
function twoRates(ctx, loot, [lo, hi], extraCostPerAction = 0) {
  const a = lootIncome(ctx, loot, lo);
  const b = lootIncome(ctx, loot, hi);
  if (!b.priced) return null;
  return { lo: a.perHour - extraCostPerAction * lo, hi: b.perHour - extraCostPerAction * hi, rows: b.rows };
}

/** То же для дропа с мобов: таблица умножена на Magic Find игрока (drop-income mfRoll). Профиля не видно — считаем без него: червей бьют буром, а не в сете на Magic Find. */
function mfRates(ctx, loot, rate, o, id, m) {
  const mf = o?.magicFind != null ? methodMf(id, m, o.magicFind, o.perks) : 0;
  // share — доля этого моба среди всех (Scatha — 20% червей): Magic Find меняет только дроп, а не то, кто вылезет
  const list = loot.map(({ share = 1, ...l }) => { const p = l.p ?? 1, { chance, mult } = mfRoll(p / share, mf); return { ...l, n: (l.n ?? 1) * mult, p: chance * share, rare: p < RARE_CHANCE }; });
  const r = twoRates(ctx, list, rate);
  return r && { ...r, loot: list, mf: o?.magicFind != null ? mf : null };
}
const mfText = r => (r?.mf != null ? tx` Дроп умножен на Magic Find ${r.mf} (твой).` : ' Magic Find не учтён: в профиле его не видно.');

/**
 * Разбор «откуда доход» для окна метода: по каждому предмету шанс за одно действие (бросок, труп, убийство, ран),
 * среднее количество, цена, вклад за раз и за час и раз в сколько часов он выпадает. Редкие (шанс < 5%) помечены.
 * @param {Array<{loot: object[], k?: number}>} parts  таблицы дропа; k — сколько раз таблица срабатывает за одно действие
 * @param {number} perHour  действий в час
 */
export function breakdownOf(ctx, parts, perHour, limit = 14) {
  const by = new Map();
  for (const { loot, k = 1 } of parts) {
    for (const l of loot) {
      const p = Math.min(1, (l.p ?? 1)), n = l.n ?? 1;
      const e = by.get(l.id) || { none: 1, exp: 0, rare: true };
      e.none *= Math.pow(1 - p, k);   // шанс, что за действие не выпало ни разу
      e.rare &&= l.rare;              // редкий — по базовому шансу, а не с Magic Find (если таблица его знает)
      e.exp += n * p * k;             // сколько штук в среднем за действие
      by.set(l.id, e);
    }
  }
  const rows = [];
  for (const [id, e] of by) {
    const chance = Math.min(1, 1 - e.none) || Math.min(1, e.exp);
    const v = valueOf(ctx, id, e.exp * perHour);
    if (!v?.unit) continue;
    const qty = chance > 0 ? e.exp / chance : 0;
    rows.push({ id, name: nameOf(ctx, id), chance, qty, unit: Math.round(v.unit), perKill: Math.round(e.exp * v.unit), perHour: Math.round(v.perHour),
      everyHours: chance > 0 && perHour > 0 ? 1 / (chance * perHour) : null, rare: e.rare ?? chance < RARE_CHANCE });
  }
  return rows.sort((a, b) => b.perHour - a.perHour).slice(0, limit);
}

const result = (ctx, r, detail, extra = {}) => {
  if (!r || r.hi <= 0) return null;
  return { coinsPerHour: Math.round(r.hi), range: [Math.round(Math.max(0, r.lo)), Math.round(r.hi)], detail, top: topOf(ctx, r.rows), ...extra };
};

// ---------- профиль ----------
const lvl = o => Number(o?.level || 0);
const hotm = m => lvl(m?.mining?.hotm);
const miningLvl = m => lvl(m?.skills?.mining);
const combatLvl = m => lvl(m?.skills?.combat);
const fmtN = n => Number(n || 0).toLocaleString('ru-RU');
const need = (label, cur, min, extra = {}) => ({ text: tx`${label} ${min}+`, ok: cur >= min, have: tx`у тебя ${fmtN(cur)}`, ...extra });
const hollowsReq = m => need('HotM', hotm(m), 4, { have: tx`у тебя ${hotm(m)} (без него — пропуск у Gwendolyn за 10 тыс. на 6 ч)` });
const minesReq = m => need('Mining', miningLvl(m), 12);
const tunnelsReq = m => need('HotM', hotm(m), 7, { have: tx`у тебя ${hotm(m)}` });
const DRILLS = ['DIVAN_DRILL', 'GEMSTONE_DRILL_1', 'GEMSTONE_DRILL_2', 'GEMSTONE_DRILL_3', 'GEMSTONE_DRILL_4', 'TITANIUM_DRILL_1', 'TITANIUM_DRILL_2', 'TITANIUM_DRILL_3', 'TITANIUM_DRILL_4', 'MITHRIL_DRILL_1', 'MITHRIL_DRILL_2', 'GEMSTONE_GAUNTLET', 'PICKONIMBUS', 'JUNGLE_PICKAXE'];
const METAL_DRILLS = Object.keys(MINING_FACTS.metals.tools).filter(id => MINING_FACTS.metals.tools[id] >= MINING_FACTS.metals.blocks.UMBER.breakingPower);

// ---------- таблицы дропа ----------
const pct = x => x / 100;

// Crystal Nucleus: броски, таблица, гарантия и шкала RNG-метра — справочник (catalog/data/mining-facts.json → nucleus, вики)
const NUCLEUS = MINING_FACTS.nucleus;
const NUCLEUS_WEIGHT = NUCLEUS.loot.reduce((a, l) => a + l[2], 0);
/** Таблица одного броска: p — шанс на бросок. */
export const NUCLEUS_ROLL = NUCLEUS.loot.map(([id, n, w]) => ({ id, n, p: w / NUCLEUS_WEIGHT }));
/**
 * RNG-метр Crystal Nucleus: каждый ран даёт 1000 Nucleus XP, выбранный дроп выпадает гарантированно на полной шкале,
 * а пока шкала копится, его шанс растёт в 1 + 2 × заполнение раз. Шкала обнуляется, когда выбранный предмет выпал.
 */
export const NUCLEUS_XP_PER_RUN = NUCLEUS.xpPerRun;

/** Броски за ран в среднем: 14–20 и свои +1 — Miner's Blessing, High Roller, Mole (шанс = уровень питомца). */
export function nucleusRolls(m) {
  const { hotm: perk, essencePerk, pet } = NUCLEUS.extraRolls, on = v => (Number(v?.level ?? v) > 0 ? 1 : 0);
  const mole = Math.max(0, ...(m?.pets || []).filter(p => p?.type === pet).map(p => Math.min(100, Number(p.level) || 0)));
  const extra = { blessing: on(activeNodes(m?.mining?.nodes)[perk]), roller: on(m?.perks?.[essencePerk]), mole: mole / 100 };
  return { rolls: (NUCLEUS.rolls[0] + NUCLEUS.rolls[1]) / 2 + extra.blessing + extra.roller + extra.mole, ...extra };
}

// meterPerRun живёт в drop-income.js (общая формула RNG-метра вики), здесь — реэкспорт для старых импортов
export { meterPerRun };

/** Цели RNG-метра Nucleus: { id, p — шанс на бросок, xp — полная шкала }. */
export function nucleusMeterTargets() {
  return Object.entries(NUCLEUS.meter).map(([id, xp]) => ({ id, xp, known: true, p: NUCLEUS_ROLL.filter(l => l.id === id).reduce((a, l) => a + l.p, 0) }));
}

/** Гарантированно с каждого Nucleus: по одному Fine каждого гема Crystal Hollows. */
export const NUCLEUS_FIXED = NUCLEUS.fixed.map(id => ({ id }));
export const AUTOMATON_PARTS = ['SYNTHETIC_HEART', 'CONTROL_SWITCH', 'SUPERLITE_MOTOR', 'ROBOTRON_REFLECTOR', 'FTX_3070', 'ELECTRON_TRANSMITTER'];

/**
 * Трупы в Glacite Mineshaft: таблицы лута из патча 0.24.2 (форум Hypixel, 18.02.2026) с поправками вики
 * (hypixelskyblock.minecraft.wiki «Frozen Corpses», 28.11.2026: веса Skeleton Key, Caged Wisp, Frozen Scute, Shattered Locket).
 * Каждый бросок выбирает одну строку по весу. Броски: Lapis 3–6, Umber/Tungsten 4–7, Vanguard 5–8 (берём середину).
 * Dead Man's Chestplate (добавлен в октябре 2026) у Vanguard не учтён: вес на вики неизвестен; у Umber и Tungsten учтён.
 */
const fromWeights = rows => {
  const total = rows.reduce((s, r) => s + r[2], 0);
  return rows.map(([id, n, w]) => ({ id, n, p: w / total }));
};
const GEMS4 = ['ONYX', 'PERIDOT', 'CITRINE', 'AQUAMARINE'];
const CRYSTALS = ['OPAL', 'ONYX', 'PERIDOT', 'CITRINE', 'AQUAMARINE'].map(g => tx`${g}_CRYSTAL`);
const steps = (id, list) => list.map(([n, w]) => [id, n, w]);
const LAPIS_LOOT = fromWeights([
  ...GEMS4.flatMap(g => [...steps(tx`FLAWED_${g}_GEM`, [[20, 1000], [40, 500]]), ...steps(tx`FINE_${g}_GEM`, [[1, 250], [2, 125]])]),
  ['SUSPICIOUS_SCRAP', 1, 500],
  ...['GOBLIN_EGG'].flatMap(id => steps(id, [[1, 800], [2, 400], [4, 200]])),
  ...['GOBLIN_EGG_GREEN', 'GOBLIN_EGG_YELLOW', 'GOBLIN_EGG_RED'].flatMap(id => steps(id, [[1, 700], [2, 350], [4, 175]])),
  ...['ENCHANTED_UMBER', 'ENCHANTED_TUNGSTEN', 'ENCHANTED_GLACITE'].flatMap(id => steps(id, [[1, 500], [2, 250], [4, 125]])),
  ['REFINED_UMBER', 1, 25], ['REFINED_TUNGSTEN', 1, 25], ['GLACITE_AMALGAMATION', 1, 25], ['UMBER_KEY', 1, 25], ['TUNGSTEN_KEY', 1, 25],
  ...steps('GLACITE_JEWEL', [[1, 500], [2, 250]]), ...steps('BEJEWELED_HANDLE', [[1, 100], [2, 50], [4, 25]]),
]);
// Вики Template:Frozen_Corpse_Loot/Tungsten_and_Umber на 23.12.2026: веса в сумме 6640 вместе с Dead Man's Chestplate
const METAL_CORPSE = fromWeights([
  ...GEMS4.flatMap(g => [...steps(tx`FINE_${g}_GEM`, [[4, 700], [8, 350], [16, 175]]), [tx`FLAWLESS_${g}_GEM`, 1, 25]]),
  ...steps('SUSPICIOUS_SCRAP', [[2, 700], [4, 350]]), ['DEAD_MANS_CHESTPLATE', 1, 100],
  ['ENCHANTMENT_ICE_COLD_1', 1, 80], ['GOBLIN_EGG_BLUE', 1, 80], ['REFINED_UMBER', 1, 20], ['REFINED_TUNGSTEN', 1, 20], ['GLACITE_AMALGAMATION', 1, 20],
  ['UMBER_PLATE', 1, 5], ['TUNGSTEN_PLATE', 1, 5], ['MITHRIL_PLATE', 1, 10], ...CRYSTALS.map(id => [id, 1, 40]),
  ['UMBER_KEY', 1, 10], ['TUNGSTEN_KEY', 1, 10], ['FROZEN_SCUTE', 1, 4], ['DWARVEN_OS_METALLIC_MINIS', 1, 20], ['SKELETON_KEY', 1, 4], ['CAGED_WISP', 1, 2],
]);
const VANGUARD_LOOT = fromWeights([
  ...GEMS4.flatMap(g => steps(tx`FLAWLESS_${g}_GEM`, [[1, 160], [2, 80]])),
  ['DWARVEN_OS_METALLIC_MINIS', 1, 120], ...steps('SUSPICIOUS_SCRAP', [[8, 160], [16, 80]]), ['ENCHANTMENT_ICE_COLD_1', 1, 160],
  ...steps('GOBLIN_EGG_BLUE', [[1, 160], [2, 80]]), ...steps('REFINED_UMBER', [[1, 160], [2, 80]]), ...steps('REFINED_TUNGSTEN', [[1, 160], [2, 80]]),
  ...steps('GLACITE_AMALGAMATION', [[1, 160], [2, 80], [4, 40]]), ['MITHRIL_PLATE', 1, 60], ['UMBER_PLATE', 1, 30], ['TUNGSTEN_PLATE', 1, 30],
  ...CRYSTALS.map(id => [id, 1, 120]), ...steps('UMBER_KEY', [[1, 80], [2, 40], [4, 20]]), ...steps('TUNGSTEN_KEY', [[1, 80], [2, 40], [4, 20]]),
  ['SKELETON_KEY', 1, 10], ['FROZEN_SCUTE', 1, 10], ['CAGED_WISP', 1, 10], ['SHATTERED_PENDANT', 1, 5],
]);
/** chance — доля трупов этого типа (Lapis 50%, Umber и Tungsten по 25%), rolls — средние броски с трупа. */
export const CORPSES = {
  lapis: { key: null, chance: 0.5, rolls: 4.5, loot: LAPIS_LOOT },
  umber: { key: 'UMBER_KEY', chance: 0.25, rolls: 5.5, loot: METAL_CORPSE },
  tungsten: { key: 'TUNGSTEN_KEY', chance: 0.25, rolls: 5.5, loot: METAL_CORPSE },
  vanguard: { key: 'SKELETON_KEY', chance: 0, rolls: 6.5, loot: VANGUARD_LOOT },
};
/** Трупов в обычной шахте: 2 всегда, третий с шансом 50% (лишний от перков не считаем). */
export const CORPSES_PER_SHAFT = MINING_FACTS.mineshaft.corpses.base;

/** Черви в Crystal Hollows: 80% Stoneworm (NEU), 20% Scatha. Таблица Scatha и питомец — вики на 11.12.2026 (патч 8.12: питомец только Common, 0,75%). */
export const WORM_LOOT = [
  { id: 'WORM_MEMBRANE', share: 0.8, p: 0.8 },
  ...['AMETHYST', 'JADE', 'AMBER', 'SAPPHIRE', 'TOPAZ'].map(g => ({ id: tx`ROUGH_${g}_GEM`, n: 8, share: 0.8, p: 0.8 })),
  { id: 'WORM_MEMBRANE', n: 4, share: 0.2, p: 0.2 },
  ...['AMETHYST', 'JADE', 'AMBER', 'SAPPHIRE', 'TOPAZ'].map(g => ({ id: tx`FLAWED_${g}_GEM`, n: 32, share: 0.2, p: 0.2 })),
  { id: 'DWARVEN_OS_BLOCK_BRAN', share: 0.2, p: 0.2 * 0.1 },
  { id: 'SCATHA;0', share: 0.2, p: 0.2 * pct(0.75) },
];

/** Гоблины в Goblin Holdout (NEU, средняя таблица Flamethrower / Murderlover / Creeperlobber). */
export const GOBLIN_LOOT = [
  { id: 'GOBLIN_EGG', p: 0.05 }, { id: 'GOBLIN_EGG_GREEN', p: 0.025 }, { id: 'GOBLIN_EGG_RED', p: 0.025 },
  { id: 'GOBLIN_EGG_YELLOW', p: 0.025 }, { id: 'GOBLIN_EGG_BLUE', p: 0.001 }, { id: 'SULPHUR', p: 0.66 },
];

// ---------- темп (оценка, [осторожно, обычно]) ----------
export const RATES = {
  // «Rough-эквивалент» в час на Ruby (прочность 2 500), с Pristine: ~3 блока/с × 11 (Fortune) × 16,8 (Pristine 20)
  // при 70% времени за копанием ≈ 1,4 млн; совпадает с замерами SkyCofl для Ruby (~7 млн/ч), ноябрь 2026
  gemRough: [600_000, 1_400_000],
  metal: [15_000, 40_000],             // Umber / Tungsten / Glacite в час, если вещей не видно
  mineshafts: [2, 4],                  // шахт в час, если вещей не видно
  nucleus: [1.5, 2.5],                 // ранов Crystal Nucleus в час, если детали и ключ покупать
  worms: [30, 55],                     // червей в час (кулдаун 30 с, максимум 120)
  goblins: [200, 400],                 // убийств гоблинов в час
};
const rate1 = n => (n < 10 ? n.toLocaleString('ru-RU', { maximumFractionDigits: 1 }) : fmtN(Math.round(n)));
const rateText = (r, unit) => tx`${rate1(r[0])}–${rate1(r[1])} ${unit} в час`;

// Копать всё время не получается: обычный темп — uptime из справочника, осторожный — половина часа (допущение)
const UPTIME_LOW = 0.5 / MINING_FACTS.uptime.default;
// Чем игроку поднять Cold Resistance (источники — справочник cold.sources), пока её меньше target
const COLD_NAMES = Object.fromEntries(MINING_FACTS.cold.sources.map(x => [x.id, x.name]));
const coldPrep = st => ((st.cold || 0) >= MINING_FACTS.cold.target - 2 || !st.coldMissing?.length ? ''
  : tx` Чем поднять Cold Resistance: ${st.coldMissing.map(id => COLD_NAMES[id]).join(', ')}. Примерно с ${MINING_FACTS.cold.target} холод в туннелях почти не мешает.`);
// Холод туннелей словами: когда греться и сколько Mining Speed он отнимает в среднем
const coldText = st => {
  const cr = st.cold || 0, c = tunnelCold(cr), n = fmtN(Math.round(cr));
  if (c.speedLoss < 0.01) return tx`Холод почти не мешает (Cold Resistance ${n}), если греться в Dwarven Base Camp раз в ${rate1(c.minutes)} мин.`;
  return tx`Холод снижает Mining Speed в среднем на ${Math.round(c.speedLoss * 100)}%, если греться в Dwarven Base Camp раз в ${rate1(c.minutes)} мин (Cold Resistance ${n}).${coldPrep(st)}`;
};
const UPTIME_NOTE = () => ({ text: tx`${Math.round(MINING_FACTS.uptime.default * 100)}% часа копаешь — допущение`, typical: true, pace: true });

/** Suspicious Scrap с n блоков шахты: первый — 1 из firstBlocks, каждый следующий вдвое реже. */
export function shaftScrap(n) {
  const p = Array.from({ length: 12 }, (_, k) => 1 / (MINING_FACTS.mineshaft.scrap.firstBlocks * 2 ** k));
  let d = [1, ...p.slice(1).map(() => 0)];
  for (let i = 0; i < Math.round(n); i++) d = d.map((x, k) => x * (1 - (k < 11 ? p[k] : 0)) + (k ? d[k - 1] * p[k - 1] : 0));
  return d.reduce((a, x, k) => a + x * k, 0);
}

/**
 * Glacite Mineshaft для этого игрока: шахт в час, трупов в шахте, бросков лута и Rough в час.
 * Вход открывается в среднем через 2000 ÷ (10 + 1 + бонусы/100) блоков гема; время в шахте и вне её — оценка по данным игроков (справочник mineshaft), но не дольше, чем даёт холод.
 */
function shaftFacts(m, ctx) {
  const F = MINING_FACTS.mineshaft;
  const nodes = activeNodes(m?.mining?.nodes), dead = m?.mining?.corpses || {};
  const lvl = id => nodes[id] || 0;
  const got = F.milestones.filter(x => ['lapis', 'umber', 'tungsten', 'vanguard'].every(k => (Number(dead[k]) || 0) >= x[k]));
  const extra = key => got.reduce((a, x) => a + (x[key] || 0), 0);
  const corpses = (CORPSES_PER_SHAFT + (lvl('dead_mans_chest') * 0.5 + extra('extraCorpse')) / 100) * (1 - F.corpses.fairyTypeShare);
  const item = (lvl('gifts_from_the_departed') * 0.2 + extra('extraItem')) / 100;
  const out = { corpses, rolls: c => c.rolls + item };
  const zone = 'Glacite Tunnels';
  const stats = Object.fromEntries(TUNNEL_GEMS.map(g => [g, gemMiningStats(m, ctx.constants, { strength: GEM_STRENGTH[g], zone, gem: g })]));
  const st = stats.ONYX;
  if (!st) {
    return { ...out, rate: RATES.mineshafts, rough: g => RATES.gemRough.map((r, i) => r * F.gemPace[i] * 2500 / GEM_STRENGTH[g]),
      text: tx`Шахт в час и темп гемов — оценка: дрели в профиле не видно.`, basis: [{ text: 'темп — типичная оценка', typical: true, pace: true }] };
  }
  const bonus = lvl('surveyor') * 0.75 + (Number(m?.mining?.potm || 0) >= F.bonus.core_of_the_mountain.level ? F.bonus.core_of_the_mountain.percent : 0);
  const blocks = F.counter / (F.gemQuality + 1 + bonus / 100);
  // Холод: в шахте отсчёт с нуля и быстрее; вне шахты копаешь до следующего входа, а если вход долгий — греешься, как в туннелях
  const cr = st.cold || 0, onyx = GEM_STRENGTH.ONYX;
  const blocksH = points => gemBlocksPerHour(st, onyx, { cold: points }, { zone, gem: 'ONYX' });
  const once = coldRun(cr, 60 * blocks / blocksH([0]) + F.pityPauseMinutes), warm = tunnelCold(cr);
  const walk = once.speedLoss <= warm.speedLoss ? once : warm;
  // Вне шахты: блоки до входа и минута, пока счётчик стоит; всё это время тоже копаешь гемы
  const find = 60 * blocks / blocksH(walk.points);
  const outside = find + F.pityPauseMinutes;
  const cold = F.insideMinutes.map(t => coldRun(cr, t, { shaft: true }));
  const mins = cold.map(c => c.minutes);
  const rate = [1, 0].map(i => 60 / (mins[i] + outside));
  const scrap = [1, 0].map(i => shaftScrap(blocksH(cold[i].points) * mins[i] / 60));
  // Rags to Riches и Eager Adventurer действуют только внутри шахты
  const inside = { fortune: lvl('rags_to_riches') * 4, speed: lvl('eager_adventurer') * 4 };
  const rough = g => [0, 1].map(i => {
    const away = rate[i] * outside / 60;
    const out1 = gemRoughPerHour(stats[g], GEM_STRENGTH[g], { cold: walk.points }, { zone, gem: g });
    // Осторожный край — доля от темпа в туннелях по данным игроков (холод в ней уже есть), хороший — свой темп с холодом шахты
    const in1 = i ? gemRoughPerHour(stats[g], GEM_STRENGTH[g], { ...inside, cold: cold[0].points }, { zone, gem: g }) : gemRoughPerHour(stats[g], GEM_STRENGTH[g], inside, { zone, gem: g });
    return away * out1 + (1 - away) * F.gemPace[i] * in1;
  });
  return { ...out, rate, rough, scrap,
    text: tx`Вход открывается примерно раз в ${fmtN(Math.round(blocks))} блоков гемов, с твоими вещами (${st.tool.name}) это ≈${fmtN(Math.max(1, Math.round(find)))} мин. Время в шахте ≈${rate1(mins[0])}–${rate1(mins[1])} мин — оценка по данным других игроков${mins[1] < F.insideMinutes[1] - 0.1 ? tx`; дольше не даёт холод (Cold Resistance ${fmtN(Math.round(st.cold || 0))}, один Portable Campfire за шахту)` : ''}.${coldPrep(st)}`,
    basis: [...st.basis, { text: tx`${rate1(mins[0])}–${rate1(mins[1])} мин в шахте — оценка`, typical: true, pace: true }, UPTIME_NOTE()] };
}

// ---------- методы ----------
export const MINING_METHODS = [
  {
    id: 'mining-mithril', title: 'Mithril и Titanium', tag: 'Mining', mode: 'active',
    desc: 'Копаешь Mithril в Dwarven Mines, попутно падает Titanium. Денег немного: Titanium приносит заметно больше с перком Titanium Insanium, зато заодно идут коммишны, Powder Mithril и опыт HotM.',
    req: m => [minesReq(m), need('HotM', hotm(m), 1)],
    compute: (ctx, m) => {
      const F = MINING_FACTS.metals, B = F.blocks.MITHRIL_ORE;
      const st = gemMiningStats(m, ctx.constants, { metal: 'MITHRIL_ORE' });
      // По вещам выходит больше, чем успевают игроки на деле, поэтому выше среднего по игрокам не считаем
      const own = st ? metalPerHour(st, 'MITHRIL_ORE') : null;
      const hi = Math.min(own ?? Infinity, B.observedPerHour);
      const rate = [hi * UPTIME_LOW, hi];
      const lvl = activeNodes(m?.mining?.nodes)[F.titanium.perk] || 0;
      const chance = lvl > 0 ? 2 + 0.1 * lvl : F.titanium.baseChance;
      const perBlock = B.kinds.reduce((a, k) => a + k.drops, 0) / B.kinds.length;
      const ti = chance / 100 * F.titanium.drops / perBlock;
      const r = twoRates(ctx, [{ id: 'MITHRIL_ORE', n: 1 }, { id: 'TITANIUM_ORE', n: ti }], rate);
      const why = own == null ? tx`Это среднее по игрокам: дрели или кирки для Mithril в профиле не видно.`
        : own > B.observedPerHour ? tx`Это среднее по игрокам: по формуле с твоими вещами вышло бы больше, но на практике это не проверено.` : tx`Это по твоим вещам (${st.tool.name}).`;
      return result(ctx, r, tx`Считаем до ${fmtK(rate[1])} Mithril и ${fmtK(rate[1] * ti)} Titanium в час. ${why} Titanium появляется вместо ${fmtN(chance)}% блоков${lvl > 0 ? '' : ', с перком Titanium Insanium — от 2 до 7%'}. Продаём в самой выгодной форме: ${r?.rows.slice(0, 2).map(x => rowText(ctx, x)).join('; ')}. Powder и опыт HotM в деньги не входят.`,
        { basis: own != null && own <= B.observedPerHour ? [...st.basis, UPTIME_NOTE()] : [{ text: tx`темп — среднее по игрокам (${fmtK(B.observedPerHour)} Mithril в час)`, typical: true, pace: true }] });
    },
    drops: ['ENCHANTED_MITHRIL', 'ENCHANTED_TITANIUM', 'REFINED_MITHRIL', 'REFINED_TITANIUM'],
  },
  {
    id: 'gemstones', title: 'Добыча гемов', tag: 'Mining', mode: 'active',
    desc: 'Crystal Hollows (Ruby, Jade, Amber, Sapphire, Amethyst, Topaz) и Glacite Tunnels (Onyx, Aquamarine, Citrine, Peridot). Доход посчитан по каждому гему отдельно с учётом прочности блока после патча 0.27.3, лучший показан сверху.',
    req: m => [hollowsReq(m),
      { text: 'Гемовая дрель (Divan, Gemstone/Titanium Drill, Gemstone Gauntlet)', ok: hasAny(m, DRILLS.filter(d => !/MITHRIL|PICKONIMBUS|JUNGLE/.test(d))), soft: true, buy: ['GEMSTONE_DRILL_2', 'GEMSTONE_GAUNTLET', 'DIVAN_DRILL'] }],
    compute: (ctx, m, o = {}) => {
      const gems = [...HOLLOWS_GEMS, ...(hotm(m) >= 7 ? TUNNEL_GEMS : [])];
      // Свои статы (лучшее из имеющегося: инструмент, броня, снаряжение, питомец, HotM) или, если их не видно, типичный темп
      // Вещи подбираются под каждый маршрут (гем × зона) по реальной добыче; st0 — общий вид (Ruby без зоны) для «нет инструмента»
      const st0 = gemMiningStats(m, ctx.constants);
      const statsFor = (g, zone) => { const x = gemMiningStats(m, ctx.constants, { strength: GEM_STRENGTH[g], zone, gem: g }); return x && o.gemPerks ? { ...x, perks: o.gemPerks } : x; };
      const uptimeSet = o.gemUptime != null && o.gemUptime > 0 && o.gemUptime <= 1;
      const extra = { ...(o.gemExtra || {}), ...(uptimeSet ? { uptime: o.gemUptime } : {}) };
      const uptime = extra.uptime ?? MINING_FACTS.uptime.default;
      // Маршрут = гем × зона: перки с условием (Bal — Magma Fields) меняют доход только в своей зоне
      const route = g => (MINING_FACTS.gemZones[g] || ['Crystal Hollows'])
        .map(zone => { const stats = statsFor(g, zone); return { zone, stats, rough: gemRoughPerHour(stats, GEM_STRENGTH[g], extra, { zone, gem: g }) }; })
        .sort((a, b) => b.rough - a.rough)[0];
      const per = gems.map(g => {
        const r = st0 ? route(g) : { zone: null, stats: null, rough: RATES.gemRough[1] * 2500 / GEM_STRENGTH[g] };
        const rl = st0 ? r.rough * 0.85 : RATES.gemRough[0] * 2500 / GEM_STRENGTH[g];
        const lo = valueOf(ctx, tx`ROUGH_${g}_GEM`, rl);
        const hi = valueOf(ctx, tx`ROUGH_${g}_GEM`, r.rough);
        return hi ? { g, zone: r.zone, st: r.stats, lo: lo?.perHour || 0, hi: hi.perHour, form: hi.form, capped: hi.capped, market: hi.market, channels: hi.channels, rough: r.rough } : null;
      }).filter(Boolean).sort((a, b) => b.hi - a.hi);
      if (!per.length || per[0].hi <= 0) return null;
      const b = per[0];
      const st = b.st || null;
      const locked = hotm(m) >= 7 ? '' : ' Гемы Glacite Tunnels (Onyx, Aquamarine, Citrine, Peridot) откроются с HotM 7.';
      // Чувствительность: цена на уровне обычной за неделю и вдвое меньший спрос — отдельно от случайности дропа
      const h = ctx.history?.[b.form];
      const cur = sellValue(ctx, b.form, 'offer')?.gross || 0;
      const med = h && h.length >= 24 && cur ? trend(h, cur, 1, ctx.now).median7 : null;
      const roughId = tx`ROUGH_${b.g}_GEM`;
      const sens = {
        normalPrice: med && cur ? Math.round(valueOf(ctx, roughId, b.rough, { priceK: med / cur }).perHour) : null,
        halfDemand: Math.round(valueOf(ctx, roughId, b.rough, { shareK: 0.5 }).perHour),
        priceChange: med && cur ? Math.round((cur / med - 1) * 100) : null,
      };
      const pk = st ? perksOn(st, { zone: b.zone, gem: b.g }) : null;
      const speedNoAbility = st ? st.speed + (extra.speed || 0) + (extra.onlySpeed || 0) + pk.mining_speed : 0;
      const tick = st ? nextTick(speedNoAbility, GEM_STRENGTH[b.g]) : null;
      const ab = st?.ability;
      const abText = !st ? '' : ab?.used === 'gemstone_infusion' ? tx` Способность: Gemstone Infusion (камни инструмента вдвое на ${st.infusionSec} с из 120).`
        : ab?.used === 'mining_speed_boost' ? tx` Способность: Mining Speed Boost (+${st.boost}% Mining Speed на ${st.boostSec} с из 120)${ab.assumed ? ', в профиле не видна — допущение' : ''}.`
        : ab?.selected === 'sheer_force' ? ' Sheer Force на гемы не действует, в расчёте без способности.'
        : ab?.selected ? tx` Выбранная способность (${ab.selected}) в расчёт не входит.` : '';
      const pace = st
        ? tx`С твоими вещами (${st.tool.name}, Mining Speed ${fmtN(Math.round(st.speed))}, Fortune ${fmtN(Math.round(st.fortune))}, Pristine ${fmtN(st.pristine)}) выходит ≈${fmtK(b.rough)} Rough в час на ${GEM_RU[b.g]}${b.zone ? tx` (${b.zone})` : ''}, Flawed от Pristine пересчитаны в Rough.${abText} Копаешь ${Math.round(uptime * 100)}% часа${uptimeSet ? '' : ' (допущение сайта: переходы между жилами и их восстановление)'}.`
        : tx`Считаем ${fmtK(RATES.gemRough[0])}–${fmtK(RATES.gemRough[1])} Rough (вместе с Flawed от Pristine, пересчитанных в Rough) в час на Ruby: гемового инструмента в профиле не видно.`;
      const tickText = tick ? tx` Блок ${GEM_RU[b.g]} ломается за ${tick.ticks} тиков, до ${tick.next} не хватает ${fmtN(tick.missing)} Mining Speed.` : '';
      const sale = (b.channels || []).length > 1 ? tx` Продажа: ${b.channels.map(c => tx`${nameOf(ctx, c.id)} ${fmtK(c.perHour)}/ч`).join(', ')}.` : '';
      // Сейчас надето — для сравнения с «лучшим из имеющегося»
      let worn = null;
      if (st?.worn) {
        const ws = { ...st.worn, ability: st.ability };
        const wr = gemRoughPerHour(ws, GEM_STRENGTH[b.g], extra, { zone: b.zone, gem: b.g });
        worn = { tool: st.worn.tool.name, armor: st.worn.armor, pet: st.worn.pet, rough: Math.round(wr), perHour: Math.round(valueOf(ctx, roughId, wr).perHour) };
      }
      return {
        coinsPerHour: Math.round(b.hi), range: [Math.round(b.lo), Math.round(b.hi)],
        detail: tx`Лучший сейчас: ${GEM_RU[b.g]}, продавать как ${nameOf(ctx, b.form)}${b.capped ? ' (часть упрётся в спрос)' : ''}. Дальше: ${per.slice(1, 4).map(x => tx`${GEM_RU[x.g]} ${fmtK(x.hi)}/ч`).join(', ')}. ${pace}${tickText}${st && b.zone === 'Glacite Tunnels' ? tx` ${coldText(st)}` : ''}${sale}${locked}`,
        top: per.map(x => ({ id: x.form, name: tx`${GEM_RU[x.g]} (${nameOf(ctx, x.form)})`, perHour: x.hi })),
        basis: st ? [...st.basis, uptimeSet ? { text: tx`копаю ${Math.round(uptime * 100)}% часа` } : { text: tx`${Math.round(uptime * 100)}% часа копаешь — допущение`, typical: true, pace: true }] : [{ text: 'темп — типичная оценка', typical: true, pace: true }],
        gemStats: st || null, bestGem: b.g, gemZone: b.zone, gemUptime: uptime, gemUptimeAssumed: !uptimeSet,
        gemTick: tick, gemChannels: b.channels || [], gemSensitivity: sens, gemWorn: worn,
        steps: gemSteps(m, st, b),
      };
    },
    drops: ['FLAWLESS_RUBY_GEM', 'FLAWLESS_JADE_GEM', 'FLAWLESS_AMBER_GEM', 'FLAWLESS_TOPAZ_GEM', 'FLAWLESS_PERIDOT_GEM'],
  },
  {
    id: 'glacite-metals', title: 'Umber, Tungsten и Glacite', tag: 'Mining', mode: 'active',
    desc: 'Металлы Glacite Tunnels: идут на крафт брони и инструментов Dwarven Tunnels, поэтому спрос стабильный. Считаем лучший из трёх. Холод (Cold) режет скорость копания: выходи погреться вовремя.',
    req: m => [tunnelsReq(m), { text: 'Кирка или дрель с Breaking Power 9', ok: hasAny(m, METAL_DRILLS), soft: true, buy: ['TITANIUM_DRILL_3', 'GEMSTONE_DRILL_3'] }],
    compute: (ctx, m) => {
      const opts = ['UMBER', 'TUNGSTEN', 'GLACITE'].map(id => {
        const st = gemMiningStats(m, ctx.constants, { metal: id });
        const n = st ? metalPerHour(st, id) : null;
        const rate = n ? [n * UPTIME_LOW, n] : RATES.metal;
        const r = twoRates(ctx, [{ id }], rate);
        return r ? { id, st, rate, ...r } : null;
      }).filter(Boolean).sort((a, b) => b.hi - a.hi);
      if (!opts.length) return null;
      const b = opts[0], ms = b.st && metalStats(b.st, b.id);
      const pace = b.st
        ? tx`С твоими вещами (${b.st.tool.name}, Mining Speed ${fmtN(Math.round(ms.speed))}, Fortune ${fmtN(Math.round(ms.fortune))}, Mining Spread ${fmtN(Math.round(b.st.miningSpread))}) выходит до ${fmtK(b.rate[1])} штук в час. ${coldText(b.st)} Перк Precision Mining не учтён.`
        : tx`Считаем ${rateText(RATES.metal, 'штук')}: дрели с Breaking Power 9 в профиле не видно.`;
      return result(ctx, b, tx`Лучший сейчас: ${nameOf(ctx, b.id)}, продавать как ${nameOf(ctx, b.rows[0]?.form)}${b.rows[0]?.capped ? ' (упёрлись в спрос)' : ''}. Остальные: ${opts.slice(1).map(x => tx`${nameOf(ctx, x.id)} ${fmtK(x.hi)}/ч`).join(', ')}. ${pace} Попутно открываются Glacite Mineshaft (см. метод ниже).`,
        { top: opts.map(x => ({ id: x.rows[0]?.form || x.id, name: nameOf(ctx, x.id), perHour: x.hi })),
          basis: b.st ? [...b.st.basis, UPTIME_NOTE()] : [{ text: 'темп — типичная оценка', typical: true, pace: true }] });
    },
    drops: ['ENCHANTED_UMBER', 'ENCHANTED_TUNGSTEN', 'ENCHANTED_GLACITE', 'REFINED_UMBER', 'REFINED_TUNGSTEN'],
  },
  {
    id: 'glacite-mineshaft', title: 'Glacite Mineshaft и трупы', tag: 'Mining', mode: 'active',
    desc: 'Во время копания в Glacite Tunnels открывается вход в шахту. Внутри трупы: Lapis (без ключа), Umber и Tungsten (нужен ключ своего типа), а в редкой шахте Fairy — Vanguard (Skeleton Key). С трупов падают гемы, Suspicious Scrap, яйца гоблинов, ключи и редкие Plate, Frozen Scute и Caged Wisp.',
    req: m => [tunnelsReq(m), { text: 'Mineshaft уже открывал', ok: Number(m?.mining?.mineshafts || 0) > 0, soft: true, have: tx`входов: ${fmtN(m?.mining?.mineshafts || 0)}` }],
    compute: (ctx, m) => {
      const S = shaftFacts(m, ctx);
      // Сначала стоимость одного трупа: решаем, окупает ли он ключ (ключ без цены — труп не открываем)
      const L = CORPSES.lapis, U = CORPSES.umber;
      const lapis = lootIncome(ctx, L.loot, S.rolls(L)).perHour;
      const metal = lootIncome(ctx, METAL_CORPSE, S.rolls(U));
      const keyU = cost(ctx, 'UMBER_KEY'), keyT = cost(ctx, 'TUNGSTEN_KEY');
      const openU = keyU != null && metal.perHour > keyU, openT = keyT != null && metal.perHour > keyT;
      // Затем весь лут за час одним списком, чтобы спрос рынка считался один раз на час, а не на каждую шахту
      const metalShare = ((openU ? U.chance : 0) + (openT ? CORPSES.tungsten.chance : 0)) * S.corpses;
      const lapisShare = L.chance * S.corpses;
      const keysPerShaft = ((openU ? U.chance * keyU : 0) + (openT ? CORPSES.tungsten.chance * keyT : 0)) * S.corpses;
      const hourly = (shafts, i) => {
        const loot = [...scaled(L.loot, lapisShare * S.rolls(L) * shafts), ...scaled(METAL_CORPSE, metalShare * S.rolls(U) * shafts), { id: 'SUSPICIOUS_SCRAP', p: (S.scrap?.[i] || 0) * shafts }];
        const li = lootIncome(ctx, loot, 1);
        return { ...li, perHour: li.perHour - keysPerShaft * shafts };
      };
      const lo = hourly(S.rate[0], 0), hi = hourly(S.rate[1], 1);
      // Пока ищешь вход и ходишь по шахте, копаешь гемы туннелей. Какая жила попадётся, заранее не выбрать: делим поровну на четыре
      const vals = TUNNEL_GEMS.map(g => {
        const v = i => valueOf(ctx, tx`ROUGH_${g}_GEM`, S.rough(g)[i] / TUNNEL_GEMS.length)?.perHour || 0;
        return { g, lo: v(0), hi: v(1) };
      }).sort((a, b) => b.hi - a.hi);
      const gems = { g: vals[0].g, lo: vals.reduce((a, x) => a + x.lo, 0), hi: vals.reduce((a, x) => a + x.hi, 0) };
      if (hi.perHour <= 0 && !gems.hi) return null;
      const r = { lo: Math.max(0, lo.perHour) + gems.lo, hi: Math.max(0, hi.perHour) + gems.hi, rows: hi.rows };
      const rows = breakdownOf(ctx, [{ loot: L.loot, k: lapisShare * S.rolls(L) }, { loot: METAL_CORPSE, k: metalShare * S.rolls(U) }, ...(S.scrap ? [{ loot: [{ id: 'SUSPICIOUS_SCRAP' }], k: S.scrap[1] }] : [])], S.rate[1], Infinity);
      // Доля удачи — от всего дохода: в разборе только лут шахты, а основные деньги дают гемы
      const luckShare = r.hi > 0 ? Math.min(1, rows.filter(x => x.rare).reduce((a, x) => a + x.perHour, 0) / r.hi) : 0;
      const keyText = k => k == null ? 'ключа нет в продаже — не открываем' : fmtK(k);
      return result(ctx, r, tx`Трупы: Lapis ≈${fmtK(lapis)}, Umber/Tungsten ≈${fmtK(metal.perHour)} за труп; ключ Umber ${keyText(keyU)}, Tungsten ${keyText(keyT)}${!openU || !openT ? ' (труп, который не окупает ключ, не открываем)' : ''}. При ${rateText(S.rate, 'шахт')} трупы и Suspicious Scrap с блоков дают ${fmtK(Math.max(0, hi.perHour))}/ч. ${S.text} Гемы туннелей по пути и в шахте — ${fmtK(gems.lo)}–${fmtK(gems.hi)}/ч (Onyx, Aquamarine, Citrine и Peridot поровну — допущение). Темп гемов в шахте — от 79% обычного (так у игроков на Peridot) до своего с поправкой на холод. В шахте в среднем ${fmtN(Math.round(S.corpses * 10) / 10)} трупа: половина Lapis, по четверти Umber и Tungsten. Glacite Powder и опыт HotM сверху.`,
        { top: [{ id: tx`FLAWLESS_${gems.g}_GEM`, name: 'Гемы туннелей (поровну четыре вида)', perHour: gems.hi }, ...topOf(ctx, hi.rows, 4)],
          breakdown: rows.slice(0, 14), luckShare, actionRate: S.rate, actionLabel: 'шахт', basis: S.basis,
          breakdownUnit: 'шахту' });
    },
    drops: ['SUSPICIOUS_SCRAP', 'UMBER_PLATE', 'FROZEN_SCUTE', 'CAGED_WISP', 'DWARVEN_OS_METALLIC_MINIS'],
  },
  {
    id: 'crystal-nucleus', title: 'Раны Crystal Nucleus', tag: 'Mining', mode: 'active',
    desc: 'Собираешь 5 кристаллов в Crystal Hollows (Jade — Mines of Divan, Amber — Goblin Queen\'s Den, Amethyst — Jungle Temple, Sapphire — Lost Precursor City, Topaz — Bal) и ставишь их в Crystal Nucleus. Награда: 14–20 бросков по таблице (Divan Fragment, Pickonimbus 2000, Prehistoric Egg, Jaderald, Flawed гемы) плюс по одному Fine каждого гема и 800 опыта HotM.',
    req: m => [hollowsReq(m), { text: 'Питомец Mole (шанс на +1 бросок растёт с уровнем)', ok: hasAny(m, ['PET_MOLE']), soft: true },
      { text: 'Раны Nucleus уже делал', ok: Number(m?.mining?.nucleusRuns || 0) > 0, soft: true, have: tx`ранов: ${fmtN(m?.mining?.nucleusRuns || 0)}` }],
    compute: (ctx, m) => {
      const { rolls, ...plus } = nucleusRolls(m);
      const own = [plus.blessing && 'Miner\'s Blessing', plus.roller && 'High Roller', plus.mole && 'Mole'].filter(Boolean).join(', ');
      // Детали и ключ без цены — честный расчёт с покупкой невозможен
      const partCosts = AUTOMATON_PARTS.map(id => cost(ctx, id));
      const key = cost(ctx, 'JUNGLE_KEY');
      if (key == null || partCosts.some(c => c == null)) return null;
      const parts = partCosts.reduce((s, c) => s + c, 0);
      // Стоимость одного рана — для текста; доход в час — по луту за час одним списком (спрос считается раз на час)
      const stash = lootIncome(ctx, NUCLEUS_ROLL, rolls);
      const fixed = lootIncome(ctx, NUCLEUS_FIXED, 1);
      const run = stash.perHour + fixed.perHour;
      const net = run - parts - key;
      const hourly = runs => lootIncome(ctx, [...scaled(NUCLEUS_ROLL, rolls * runs), ...scaled(NUCLEUS_FIXED, runs)], 1).perHour - (parts + key) * runs;
      if (!stash.priced) return null;
      // RNG-метр: что добавляет гарантия для каждой цели; в доход берём самую выгодную цель (её игрок и поставит)
      const progress = m?.mining?.nucleusMeter || null;
      const targets = nucleusMeterTargets().map(t => {
        const v = valueOf(ctx, t.id, 1 / 1000);
        if (!v?.unit) return null;
        const mt = meterPerRun(t.p, rolls, t.xp / NUCLEUS_XP_PER_RUN);
        if (mt.natural >= RARE_CHANCE) return null; // частый дроп метр почти не ускоряет, а рынок лишнее не купит
        // прибавка в час с учётом спроса: продаём больше штук, чем без метра
        const gain = x => (valueOf(ctx, t.id, mt.perRun * x)?.perHour || 0) - (valueOf(ctx, t.id, mt.natural * x)?.perHour || 0);
        const extraPerHour = RATES.nucleus.map(x => Math.max(0, Math.round(gain(x))));
        return { id: t.id, name: nameOf(ctx, t.id), unit: Math.round(v.unit), pRoll: t.p, xp: t.xp, known: t.known,
          natural: mt.natural, perRun: mt.perRun, avgRuns: Math.round(mt.cycleRuns), chanceBefore: mt.chanceBefore,
          extraPerRun: Math.round(extraPerHour[1] / RATES.nucleus[1]), extraPerHour };
      }).filter(Boolean).sort((a, b) => b.extraPerRun - a.extraPerRun);
      const best = (progress?.selected && targets.find(t => t.id === progress.selected)) || targets[0] || null;
      const lift = best ? best.extraPerRun : 0;
      // окупаемость — уже с метром: без Alloy ран может быть в минус, а с гарантией в плюс
      if (net + lift <= 0) return null;
      // Разбор: у цели метра — шанс уже с метром. Удача — редкие дропы от дохода за вычетом деталей и ключа, поэтому без них виден обычный доход
      const breakdown = breakdownOf(ctx, [{ loot: NUCLEUS_ROLL, k: rolls }, { loot: NUCLEUS_FIXED }], RATES.nucleus[1], Infinity)
        .map(x => (best && x.id === best.id ? { ...x, chance: best.perRun, qty: 1, perKill: Math.round(best.perRun * x.unit), perHour: x.perHour + best.extraPerHour[1], everyHours: 1 / (best.perRun * RATES.nucleus[1]) } : x))
        .sort((a, b) => b.perHour - a.perHour);
      const r = { lo: hourly(RATES.nucleus[0]) + (best?.extraPerHour[0] || 0), hi: hourly(RATES.nucleus[1]) + (best?.extraPerHour[1] || 0), rows: stash.rows };
      const meterText = best ? tx` RNG-метр Nucleus (+1000 очков за ран) на ${best.name}: шкала ${fmtN(best.xp)} очков — это ${fmtN(best.xp / NUCLEUS_XP_PER_RUN)} ранов, шанс растёт по мере заполнения, на полной шкале предмет гарантирован. С ним он выходит в среднем за ${fmtN(best.avgRuns)} вместо ${fmtN(Math.round(1 / best.natural))} ранов и добавляет ≈${fmtK(lift)} за ран (уже в доходе).` : '';
      return result(ctx, r, tx`Один ран приносит ≈${fmtK(run)} (в среднем ${fmtN(Math.round(rolls * 10) / 10)} бросков${own ? tx`, с ${own}` : ''}; гарантированные Fine гемы ≈${fmtK(fixed.perHour)}), минус 6 деталей Automaton для Sapphire (${fmtK(parts)}) и Jungle Key для Amethyst (${fmtK(key)}): чистыми ≈${fmtK(net)}; считаем ${fmtN(RATES.nucleus[0])}–${fmtN(RATES.nucleus[1])} рана в час, если детали и ключ покупать; если выбиваешь сам — ранов меньше, зато без расходов. Больше всего дают: ${stash.rows.slice(0, 3).map(x => nameOf(ctx, x.form)).join(', ')}.${meterText}`,
        { top: topOf(ctx, stash.rows, 5),
          breakdown: breakdown.slice(0, 14), luckShare: r.hi > 0 ? Math.round(Math.min(1, breakdown.filter(x => x.rare).reduce((a, x) => a + x.perHour, 0) / r.hi) * 100) / 100 : null, breakdownUnit: 'ран', actionRate: RATES.nucleus, actionLabel: 'ранов',
          meter: best ? { xpPerRun: NUCLEUS_XP_PER_RUN, rolls, runsPerHour: RATES.nucleus, best: best.id, progress, targets } : null });
    },
    drops: ['DIVAN_FRAGMENT', 'PICKONIMBUS', 'PREHISTORIC_EGG', 'JADERALD', 'GEMSTONE_MIXTURE'],
  },
  {
    id: 'scatha', title: 'Черви и Scatha', tag: 'Mining', mode: 'active',
    desc: 'Копаешь Hard Stone в Crystal Hollows: с шансом 1 на 600 за блок вылезает червь (80% Stoneworm, 20% Scatha), потом 30 секунд перерыв. Scatha даёт Worm Membrane, по 32 Flawed гема каждого вида и питомца Scatha (Common, 0,75%).',
    req: m => [hollowsReq(m)],
    compute: (ctx, m, o) => {
      const r = mfRates(ctx, WORM_LOOT, RATES.worms, o, 'scatha', m);
      return result(ctx, r, tx`Считаем ${rateText(RATES.worms, 'червей')} (кулдаун 30 с не даёт больше 120). Больше всего дают: ${r?.rows.slice(0, 3).map(x => rowText(ctx, x)).join('; ')}. Питомец Scatha (с 01.12.2026 только Common) выпадает с 0,75% Scatha без Magic Find, поэтому основная часть дохода — его ожидаемая цена: в коротком отрезке её может не быть.${mfText(r)}`,
        { breakdown: breakdownOf(ctx, [{ loot: r?.loot || [] }], RATES.worms[1]), breakdownUnit: 'червя', actionRate: RATES.worms, actionLabel: 'червей' });
    },
    drops: ['WORM_MEMBRANE', 'SCATHA;0', 'DWARVEN_OS_BLOCK_BRAN'],
  },
  {
    id: 'goblins', title: 'Яйца гоблинов в Goblin Holdout', tag: 'Mining', mode: 'active',
    desc: 'Гоблины в Goblin Holdout (Crystal Hollows): обычные и цветные Goblin Egg, редкое синее. Яйца нужны для кристалла Amber и питомцев, продаются на Bazaar.',
    req: m => [hollowsReq(m)],
    compute: (ctx, m, o) => {
      const r = mfRates(ctx, GOBLIN_LOOT, RATES.goblins, o, 'goblins', m);
      return result(ctx, r, tx`Считаем ${rateText(RATES.goblins, 'убийств')} сильных гоблинов (Flamethrower, Murderlover, Creeperlobber). Больше всего дают: ${r?.rows.slice(0, 3).map(x => rowText(ctx, x)).join('; ')}.${mfText(r)}`,
        { breakdown: breakdownOf(ctx, [{ loot: r?.loot || [] }], RATES.goblins[1]), breakdownUnit: 'убийство', actionRate: RATES.goblins, actionLabel: 'гоблинов' });
    },
    drops: ['GOBLIN_EGG', 'GOBLIN_EGG_BLUE', 'GOBLIN_EGG_GREEN', 'GOBLIN_EGG_RED'],
  },
];

/** Шаги гемов под игрока: что уже есть (дрель, Mining Speed Boost, перк HotM 10), не советуем. */
function gemSteps(m, st, best) {
  const nodes = st?.nodes || {};
  const steps = [tx`Копай ${GEM_RU[best.g]}${best.zone ? tx` в ${best.zone}` : ''}: сейчас он выгоднее всех (список выше).`];
  steps.push(st ? tx`Бери ${st.tool.name}: с ним и посчитано.` : 'Возьми гемовую дрель с Breaking Power 6–9: Mining Speed, Gemstone Fortune и Pristine поднимают доход.');
  // Способность кирки одна: Mining Speed Boost или (на дрели с камнями) Gemstone Infusion. Sheer Force на гемы не действует
  const used = st?.ability?.used;
  if (st && !st.ability?.unlocked?.mining_speed_boost && !(nodes.gemstone_infusion > 0)) steps.push('Открой в HotM Mining Speed Boost и включай его на каждой жиле.');
  else if (used === 'gemstone_infusion') steps.push(tx`Включай Gemstone Infusion на каждой жиле: камни в инструменте действуют вдвое ${st.infusionSec} с из 120.`);
  else if (used === 'mining_speed_boost') steps.push('Включай Mining Speed Boost на каждой жиле.');
  if (st?.ability?.selected === 'sheer_force') steps.push('Sheer Force на гемы не действует: на время добычи гемов выбери в HotM Mining Speed Boost.');
  steps.push('Складывай в Gemstone Sack и продавай ордером на Bazaar в форме из списка; что рынок не берёт — в следующей форме.');
  return steps;
}

// ---------- разбор: шаги, риски, стартовый набор ----------
export const MINING_DETAILS = {
  'mining-mithril': {
    effort: 'semi', risk: 'low', xp: 'Опыт Mining и HotM, Powder Mithril, коммишны',
    steps: [
      'Открой Dwarven Mines (/warp mines) и возьми коммишны у Emissary или в меню Royal Pigeon.',
      'Копай Mithril в Royal Mines, Cliffside Veins или Rampart\'s Quarry: голубой Mithril самый прочный, серый — самый быстрый.',
      'В HotM качай Mining Speed, Mining Fortune и Titanium Insanium: Titanium стоит дороже Mithril.',
      'Сжимай в Enchanted Mithril и Enchanted Titanium (или Refined в Forge) и продавай на Bazaar, если так выгоднее.',
    ],
    risks: [
      'Денег мало: метод хорош как разгон HotM и Powder, а не как главный заработок.',
      'Во время Mining Fiesta цены на Mithril падают, потому что копают все.',
    ],
    kit: [{ text: 'Кирка или дрель для Mithril (Pickonimbus 2000, Mithril/Titanium Drill)', own: DRILLS, buy: ['PICKONIMBUS', 'MITHRIL_DRILL_1'] }],
  },
  gemstones: {
    effort: 'focus', risk: 'low', xp: 'Опыт Mining, Powder Gemstone (первые 2 500 гемов в день дают втрое больше)',
    steps: [
      'Выбери гем: сверху «Разбора» лучший по текущим ценам. Ruby есть по всей Crystal Hollows, Jade — Mithril Deposits, Amber — Goblin Holdout, Sapphire — Precursor Remnants, Amethyst — Jungle, Topaz — Magma Fields.',
      'Возьми гемовую дрель: нужна Breaking Power 6–9 и как можно больше Mining Speed, Gemstone Fortune и Pristine (каждый пункт Pristine — +1% шанс сразу получить Flawed, это 80 Rough).',
      'Способность кирки одна: Mining Speed Boost ускоряет копание, Gemstone Infusion удваивает камни в дрели. Sheer Force на гемы не действует.',
      'Складывай в Gemstone Sack, сжимай до Fine или Flawless и продавай ордером на Bazaar в той форме, которую советует сайт.',
    ],
    risks: [
      'Доход зависит от скорости копания: без хорошей дрели он в 2–3 раза ниже расчёта.',
      'Жилы делишь с другими игроками, а мобы Crystal Hollows мешают копать.',
      'С патча 0.27.3 Ruby стал прочнее (2 500), а Jasper, Onyx и другие — мягче (4 000).',
    ],
  },
  'glacite-metals': {
    effort: 'focus', risk: 'low', xp: 'Опыт Mining, Powder Glacite',
    steps: [
      'Пройди квест Dulin «Beyond the Wall» на HotM 7, чтобы открыть Glacite Tunnels.',
      'Нужна Breaking Power 9 и защита от холода: каждое очко Cold сверх твоей Cold Resistance режет Mining Speed на 0,5%, при 100 — смерть.',
      'Копай металл, который сейчас дороже (сверху «Разбора»). Помогают перки HotM Metal Head, Strong Arm и Efficient Miner.',
      'Продавай сжатым на Bazaar. Попутно лови вход в Mineshaft: там трупы с хорошим лутом.',
    ],
    risks: [
      'Холод: если не выходить погреться, скорость падает, а потом смерть.',
      'Спрос держится на крафте брони Dwarven Tunnels: после обновлений цена может просесть.',
    ],
  },
  'glacite-mineshaft': {
    effort: 'focus', risk: 'mid', xp: 'Опыт HotM (труп Lapis 100, Umber и Tungsten по 1 000, Vanguard 5 000), Powder Glacite',
    steps: [
      'Копай в Glacite Tunnels: вход в Mineshaft открывается примерно раз в 180 блоков гемов (с Umber и Tungsten без Mining Spread — раз в 400). Surveyor и Tunnel Vision ускоряют это всего на несколько процентов.',
      'Заранее купи Umber Key и Tungsten Key и держи по одному в инвентаре: какой труп будет в шахте, заранее неизвестно. Для шахты Fairy нужен Skeleton Key.',
      'В шахте найди трупы: Lapis открывается без ключа, остальные ключом своего типа. Каждый игрок открывает труп один раз.',
      'Копай гемы в самой шахте, выходи (+1 000 Powder Glacite за выход) и продавай Fine гемы и Suspicious Scrap на Bazaar. Открывать скрап в Fossil Excavator стоит ради окаменелостей, а не ради монет.',
      'Забирай награды за вехи у Grandpa Wolf (/corpsemilestones) и выбери цель RNG Meter: так каждый труп работает и на редкий дроп.',
    ],
    risks: [
      'Ключ тратится, а лут случайный: открывай Umber и Tungsten, только если ключ дешевле среднего лута (сайт это учитывает).',
      'Шахта бывает пустой на нужные трупы, а вход выпадает случайно.',
      'Лут Umber и Tungsten по таблице патча 0.24.2: вики с тех пор поправила часть весов, доход может немного отличаться.',
    ],
    kit: [{ text: 'Ключи для трупов', buy: ['UMBER_KEY', 'TUNGSTEN_KEY'], note: 'цена одного ключа' }],
  },
  'crystal-nucleus': {
    effort: 'focus', risk: 'mid', xp: 'Опыт HotM (800 за ран), опыт Mining',
    steps: [
      'Jade: в Mines of Divan найди Metal Detector\'ом 4 разные находки и отдай их Keeper\'ам.',
      'Amber: отдай любое Goblin Egg королю King Yolkar и за 20 минут дойди до Goblin Queen\'s Den (в воду не заходи).',
      'Amethyst: отдай Jungle Key стражу двери Jungle Temple и пройди паркур.',
      'Sapphire: отнеси Professor Robot в Lost Precursor City 6 разных деталей Automaton (или Precursor Apparatus).',
      'Topaz: помоги убить Bal в Khazad-dûm (Magma Fields). Затем поставь все 5 кристаллов в Crystal Nucleus и забери награду.',
      'Поставь цель RNG-метра: Crystal Nucleus Guide → Crystal Nucleus RNG Meter. Самая выгодная обычно Divan\'s Alloy: каждый ран копит 1000 очков, на 1 000 000 он выпадет гарантированно, а шанс растёт уже по ходу.',
    ],
    risks: [
      'Лут случайный: Divan Fragment выпадает примерно раз на 3 рана, а без него ран может уйти в минус.',
      'Основная часть дохода — Divan\'s Alloy: даже с RNG-метром он выпадает в среднем раз в ~500 ранов, до этого доход заметно ниже среднего.',
      'Детали Automaton и Jungle Key дорожают, когда много игроков делают раны.',
    ],
    kit: [
      { text: '6 деталей Automaton для Sapphire', buy: ['SYNTHETIC_HEART'], note: 'цена одной детали' },
      { text: 'Jungle Key для Amethyst', buy: ['JUNGLE_KEY'] },
      { text: 'Питомец Mole (шанс на +1 бросок, быстрее Jade и Sapphire)', own: ['PET_MOLE'] },
    ],
  },
  scatha: {
    effort: 'focus', risk: 'high', xp: 'Опыт Mining и Combat, Powder Gemstone',
    steps: [
      'Иди в Crystal Hollows и копай Hard Stone (лучше всего у Magma Fields) кирка с Pickobulus или дрелью.',
      'Каждый блок — шанс 1 на 600 вызвать червя, потом 30 секунд перерыв: копай без остановки.',
      'Убивай Stoneworm и Scatha быстро: у Scatha 10 ударов здоровья и сильный урон.',
      'Worm Membrane и гемы продавай на Bazaar, питомца Scatha — на аукционе.',
    ],
    risks: [
      'Питомец Scatha падает только Common (0,75% с одной Scatha): основной доход — Worm Membrane и Flawed гемы.',
      'Scatha больно бьёт: без брони майнера легко умереть и потерять время.',
    ],
  },
  goblins: {
    effort: 'semi', risk: 'low', xp: 'Опыт Combat, бестиарий гоблинов',
    steps: [
      'Иди в Goblin Holdout (Crystal Hollows).',
      'Убивай сильных гоблинов (Flamethrower, Murderlover, Creeperlobber): у них шанс на яйца выше.',
      'Яйца продавай на Bazaar, одно оставь для кристалла Amber.',
    ],
    risks: [
      'Денег немного: синее яйцо (0,1%) делает основную часть дохода.',
      'Гоблинов делишь с другими игроками.',
    ],
  },
};
