// Пассив, мэры и ежедневка для «Заработка» (очередь Q5 каталога docs/money-catalog.md):
// Inferno-миньоны на топливе Gabagool, Matriarch (Heavy Pearl), Stock of Stonks при мэре Diaz, проценты в банке.
// Методы подключаются в конец METHODS (methods.js), тексты разбора — в method-details-passive.js.
// Механика взята из NEU-REPO (рецепты, тиры и скорость миньонов, топливо) и вики fandom; что не сверено — помечено.
import { buyPrice, sellValue } from './flips.js';
import { dropIncome } from './drop-income.js';
import { extractRecipes, marketId, nameOf } from './util.js';
import { craftCost, maxStorage, playerMinionSlots, roman } from '../minions/index.js';
import { tx } from '../../i18n/msg.js';
import { profileMode } from '../lib/profile-mode.js';
import { stripColor } from '../nbt.js';

const M = 1_000_000, B = 1_000_000_000;
const fmtN = n => Number(n || 0).toLocaleString('ru-RU');
const fmtM = n => n >= B ? tx`${(n / B).toLocaleString('ru-RU', { maximumFractionDigits: 1 })} млрд` : tx`${(n / M).toLocaleString('ru-RU', { maximumFractionDigits: n >= 10 * M ? 0 : 1 })} млн`;
const fmtC = n => (Math.abs(n) >= M ? fmtM(n) : tx`${fmtN(Math.round(n))} монет`);
const lvl = (o) => Number(o?.level || 0);
const need = (label, cur, min, extra = {}) => ({ text: tx`${label} ${min}+`, ok: cur >= min, have: tx`у тебя ${fmtN(cur)}`, ...extra });

// ---------- Inferno-миньоны ----------
// Время между действиями по тирам I–XI (NEU-REPO, лор INFERNO_GENERATOR_*). Сбор — каждое второе действие.
export const INFERNO_SPEED = [0, 1013, 982, 950, 919, 886, 855, 823, 792, 760, 728, 697];
// Rising Celsius: каждый Inferno-миньон на острове ускоряет все Inferno-миньоны на 18%, максимум 180% (10 штук).
export const CELSIUS_PER_MINION = 0.18;
export const CELSIUS_MAX = 10;
// Топливо работает 24 часа: множитель скорости, 4/5 обычной добычи заменяются Crude Gabagool (лор топлива в NEU).
// Редкие дропы (Chili Pepper, Inferno Vertex, Inferno Apex, Reaper Pepper) даёт только Legendary-топливо (из Hypergolic Gabagool).
// speed — как в описании предмета. На деле ускорение на единицу больше, 21×, 16× и 11×: игра прибавляет множитель к единице
// (hypixelskyblock.minecraft.wiki, Inferno Minion#Bugs, сверено 24.12.2026).
export const INFERNO_FUELS = [
  { id: 'INFERNO_HYPERGOLIC_CRUDE_GABAGOOL', grade: 'Hypergolic', label: 'Legendary (Hypergolic Gabagool)', speed: 20, rare: true },
  { id: 'INFERNO_HEAVY_CRUDE_GABAGOOL', grade: 'Heavy', label: 'Epic (Heavy Gabagool)', speed: 15, rare: false },
  { id: 'INFERNO_FUEL_CRUDE_GABAGOOL', grade: 'Fuel', label: 'Rare (Fuel Gabagool)', speed: 10, rare: false },
];
// На топливе с Crude Gabagool Distillate весь основной дроп — Crude Gabagool, 1 шт. за сбор (вики, таблица дропа).
export const SPECIALTY_SHARE = 1;
// Шанс на один сбор при легендарном (Hypergolic) топливе — таблица дропа вики fandom «Inferno Minion», сверено 23.11.2026
// (после патча 0.19.5: Vertex ×2,8, Apex +20%, Chili +15%). Inferno Minion X и XI создают два Apex вместо одного.
export const INFERNO_RARE = [
  { id: 'CHILI_PEPPER', chance: 1 / 136 },
  { id: 'INFERNO_VERTEX', chance: 1 / 5_950 },
  { id: 'REAPER_PEPPER', chance: 1 / 458_182 },
  { id: 'INFERNO_APEX', chance: 1 / 1_309_091, luck: true },
  { id: 'GABAGOOL_THE_FISH', chance: 1 / 3_927_273, luck: true },
];

/** Лучший скрафченный тир Inferno-миньона (из crafted_generators: «INFERNO_7»). */
export function infernoTier(m) {
  let best = 0;
  for (const s of m?.minions || []) {
    const r = /^INFERNO_(\d+)$/.exec(String(s));
    if (r) best = Math.max(best, Number(r[1]));
  }
  return best;
}

/** Цена покупки топлива: на рынке или крафтом из частей с Bazaar (что дешевле). */
function fuelCost(ctx, id) {
  const market = buyPrice(ctx, id);
  let best = market ? { cost: market.price, how: market.market } : null;
  const item = ctx.items?.get?.(id);
  for (const r of item ? extractRecipes(item) : []) {
    if (r.type !== 'craft') continue;
    let sum = 0, ok = true;
    for (const [part, n] of Object.entries(r.inputs)) {
      const p = buyPrice(ctx, marketId(part, ctx.items));
      if (!p) { ok = false; break; }
      sum += p.price * n;
    }
    if (ok && (!best || sum / r.count < best.cost)) best = { cost: sum / r.count, how: 'крафт' };
  }
  return best;
}

/** Сколько чистыми за штуку (продажа ордером на Bazaar или по медиане аукциона). */
const net = (ctx, id) => sellValue(ctx, id)?.net || 0;

/**
 * Доход Inferno-миньонов за сутки для каждого топлива. Спрос — общий для «Заработка» (dropIncome): дневной запас Crude Gabagool
 * десяти миньонов больше доли, которую рынок выкупает по верхней цене, поэтому остаток считаем по цене мгновенной продажи.
 * @param {object} ctx рынок @param {{ tier?: number, count?: number, speedBonus?: number }} o
 * speedBonus — прочие прибавки скорости в долях (Flycatcher, маяк); speedMul — мэр Derpy (TURBO MINIONS, ×2)
 */
export function infernoPlan(ctx, { tier = 10, count = CELSIUS_MAX, speedBonus = 0, speedMul = 1 } = {}) {
  tier = Math.max(1, Math.min(11, tier));
  const celsius = CELSIUS_PER_MINION * Math.min(count, CELSIUS_MAX);
  return INFERNO_FUELS.map(f => {
    const fuel = fuelCost(ctx, f.id);
    if (!fuel) return null;
    const actionSec = INFERNO_SPEED[tier] / ((1 + celsius + speedBonus) * (1 + f.speed) * speedMul);
    const harvests = 86400 / (2 * actionSec);
    const drops = [{ id: 'CRUDE_GABAGOOL', qty: SPECIALTY_SHARE }, ...(f.rare ? INFERNO_RARE : []).map(r => ({ ...r, qty: r.id === 'INFERNO_APEX' && tier >= 10 ? 2 : 1 }))];
    const sold = new Map(dropIncome(ctx, drops, { perHour: harvests * count / 24 }).rows.map(r => [r.id, r.perHour * 24 / count]));
    const parts = drops.map(d => ({ id: d.id, n: harvests * (d.chance ?? 1) * d.qty, value: sold.get(d.id) || 0, luck: !!d.luck }));
    const gross = parts.reduce((s, p) => s + p.value, 0);
    const steady = parts.filter(p => !p.luck).reduce((s, p) => s + p.value, 0);
    return {
      fuel: f, fuelCost: fuel.cost, fuelHow: fuel.how, harvests,
      perMinionDay: gross - fuel.cost, steadyPerMinionDay: steady - fuel.cost,
      perDay: (gross - fuel.cost) * count, steadyPerDay: (steady - fuel.cost) * count,
      parts,
    };
  }).filter(Boolean).sort((a, b) => b.perDay - a.perDay);
}

/** Крафт одного Inferno-миньона тира tier (до X) с нуля по ценам Bazaar, вместе с прошлыми тирами; null — у части нет цены. */
export function infernoCraft(ctx, tier) {
  let sum = 0;
  for (let t = 1; t <= tier; t++) {
    const c = craftCost(id => buyPrice(ctx, id)?.price || 0, id => id, ctx.items, 'INFERNO', t)?.coins;
    if (!c) return null;
    sum += c;
  }
  return sum;
}

// ---------- Matriarch ----------
// Вики fandom «The Matriarch» (сверено 23.11.2026): 3 Heavy Pearl в сутки, сброс в 20:00 по Нью-Йорку (ET);
// Matriarch's Perfume (1200 Bits) — ещё 3, до 4 раз в сутки; атрибут Matriarch Cubs — до +20% шанс лишней жемчужины.
export const MATRIARCH_PEARLS = 3;
const NY = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' });
/** Дата и время по Нью-Йорку для момента t: { y, m (0–11), d, h, min }. */
function nyParts(t) {
  const p = Object.fromEntries(NY.formatToParts(new Date(t)).map(x => [x.type, x.value]));
  return { y: +p.year, m: +p.month - 1, d: +p.day, h: +p.hour % 24, min: +p.minute };
}
/** Момент UTC, когда в Нью-Йорке наступает h:00 дня (y, m, d) — по правилам America/New_York, с переходом на летнее время. */
function nyTime(y, m, d, h) {
  let t = Date.UTC(y, m, d, h) + 5 * 3600_000; // сначала считаем как EST
  for (let i = 0; i < 2; i++) {
    const p = nyParts(t);
    t += (Date.UTC(y, m, d, h) - Date.UTC(p.y, p.m, p.d, p.h, p.min));
  }
  return t;
}
/** Ближайший сброс Matriarch: 20:00 по Нью-Йорку. */
export function matriarchReset(now = Date.now()) {
  const p = nyParts(now);
  const today = nyTime(p.y, p.m, p.d, 20);
  if (today > now) return today;
  const next = new Date(Date.UTC(p.y, p.m, p.d + 1));
  return nyTime(next.getUTCFullYear(), next.getUTCMonth(), next.getUTCDate(), 20);
}

// ---------- Bank ----------
// Проценты платят раз в сезон SkyBlock (≈31 час): по ступеням баланса, ставка падает с ростом суммы,
// у каждого уровня счёта свой потолок (Starter 250 тыс. … Palatial 1,5 млн за сезон). Ступени — вики fandom «Bank», сверено 23.11.2026.
export const BANK_TIERS = [[10 * M, 0.02], [20 * M, 0.01], [30 * M, 0.005], [50 * M, 0.002], [160 * M, 0.001], [5100 * M, 0.0001], [55000 * M, 0.00001]];
export const BANK_SEASON_H = 31;
export function bankInterest(balance) {
  let left = Number(balance || 0), prev = 0, sum = 0;
  for (const [cap, rate] of BANK_TIERS) {
    const part = Math.max(0, Math.min(left, cap - prev));
    sum += part * rate; left -= part; prev = cap;
    if (left <= 0) break;
  }
  return sum;
}

const perksOf = o => o?.perks || [];
// Сундуки Minion Storage от меньшего к большему; сколько в них ячеек по 64 предмета — в лоре предмета («Storage space: 9 items»)
const STORAGE_CHESTS = ['SMALL', 'MEDIUM', 'LARGE', 'XLARGE', 'XXLARGE'].map(s => `${s}_ENCHANTED_CHEST`);
const chestRoom = item => 64 * Number(/Storage space:\s*(\d+)/.exec(stripColor((item?.lore || []).join('\n')))?.[1] || 0);
/** Топливо дешевле берём, если прибыль на нём не меньше этой доли от лучшей */
const FUEL_CLOSE = 0.9;

export const PASSIVE_METHODS = [
  {
    id: 'inferno-minions', title: 'Inferno-миньоны на Gabagool', tag: 'Миньоны', mode: 'passive',
    // Derpy ускоряет миньонов вдвое, но топливо стоит столько же: учитываем в скорости, а не множителем дохода
    mayorInCompute: ['TURBO MINIONS!!!'],
    desc: 'Inferno-миньоны работают сами, но топливо нужно каждый день. На Rare и Epic топливе они дают только Crude Gabagool, на Legendary — ещё Chili Pepper и редкие дропы, но оно стоит миллионы. Считаем то, что выгоднее сегодня; цена топлива уже вычтена.',
    req: m => {
      const t = infernoTier(m), slots = m?.minions ? playerMinionSlots(m) : null;
      return [
        // купленный миньон работает и без Blaze Slayer 3, требование — только на крафт и улучшение (вики Inferno Minion)
        { text: 'Blaze Slayer 3+ (крафт и улучшение Inferno Minion)', ok: lvl(m?.slayers?.blaze) >= 3 || t > 0, soft: profileMode(m?.gameMode).market, have: tx`у тебя ${lvl(m?.slayers?.blaze)}` },
        { text: 'Inferno-миньоны на острове', ok: t > 0, soft: true, have: t ? tx`скрафчен тир ${roman(t)}; сколько их стоит, в профиле не видно` : 'пока нет' },
        { text: '10 слотов миньонов: столько нужно для полного ускорения Rising Celsius', ok: slots == null || slots >= CELSIUS_MAX, soft: true, have: slots == null ? null : tx`у тебя ${slots}` },
      ];
    },
    compute: (ctx, m, o) => {
      const own = infernoTier(m);
      // Своих нет — считаем тир I: тир X даёт примерно в полтора раза больше, но крафт десяти таких стоит миллиарды
      const tier = own || 1;
      const count = Math.min(CELSIUS_MAX, m?.minions ? playerMinionSlots(m) : CELSIUS_MAX);
      const speedMul = perksOf(o).includes('TURBO MINIONS!!!') ? 2 : 1;
      const plan = infernoPlan(ctx, { tier, count, speedMul });
      if (!plan.length) return null;
      // Прибыль почти та же — берём топливо дешевле: ради пары процентов не стоит каждый день рисковать десятками миллионов
      const best = plan.filter(p => p.perDay >= plan[0].perDay * FUEL_CLOSE).sort((a, b) => a.fuelCost - b.fuelCost)[0] || plan[0];
      const perHour = best.perDay / 24, steady = best.steadyPerDay / 24;
      const rare = best.parts.filter(p => p.id !== 'CRUDE_GABAGOOL' && p.value > 0);
      const line = p => tx`${nameOf(ctx, p.id)} ≈${p.n >= 1 ? fmtN(Math.round(p.n * 10) / 10) : tx`1 за ${fmtN(Math.round(1 / p.n))} дн.`} (${fmtC(p.value)})`;
      const head = tx`${count} Inferno-миньонов тира ${roman(tier)}, топливо ${best.fuel.label}: сбор раз в ${fmtN(Math.round(86400 / best.harvests * 10) / 10)} с, топливо ${fmtC(best.fuelCost)} в сутки на миньона (${best.fuelHow}).`;
      const per = tx`За сутки с одного миньона в среднем: Crude Gabagool ≈${fmtN(Math.round(best.parts[0].n))} (${fmtC(best.parts[0].value)})${rare.length ? tx`, ${rare.map(line).join(', ')}` : ''}.`;
      const total = best.perDay > 0
        ? tx`Итого ≈${fmtC(best.perDay)} в сутки на все ${count}${rare.length ? tx`, без удачи с Inferno Apex и Gabagool the Fish ≈${fmtC(best.steadyPerDay)}` : ''}.`
        : tx`Сейчас топливо дороже добычи: минус ≈${fmtC(-best.perDay)} в сутки на все ${count}. Ставь миньонов, когда добыча подорожает или топливо подешевеет.`;
      // Второй вариант топлива: редкие дропы против дешёвого — разница в расходе на порядок
      const alt = plan.find(p => p.fuel.rare !== best.fuel.rare);
      const other = alt ? tx` Топливо ${alt.fuel.label} дало бы ${alt.perDay < 0 ? tx`минус ≈${fmtC(-alt.perDay)}` : tx`≈${fmtC(alt.perDay)}`} в сутки при расходе ${fmtC(alt.fuelCost * count)}.` : '';
      const upTo = own ? null : { plan: infernoPlan(ctx, { tier: 10, count, speedMul })[0], cost: infernoCraft(ctx, 10) };
      const up = upTo?.cost ? tx` Тир X дал бы ≈${fmtC(upTo.plan.perDay)} в сутки, но крафт ${count} таких миньонов стоит ≈${fmtC(upTo.cost * count)}.` : '';
      const storage = maxStorage(ctx.items?.get?.(`INFERNO_GENERATOR_${tier}`));
      const hoursTo = n => fmtN(Math.round(n / best.harvests * 240) / 10);
      // какого сундука хватит до следующей заправки: топливо горит сутки, а с полным хранилищем миньон стоит
      const chests = STORAGE_CHESTS.map(id => ({ id, room: chestRoom(ctx.items?.get?.(id)) })).filter(c => c.room);
      const day = chests.find(c => storage + c.room >= best.harvests), big = chests.at(-1);
      const chest = !chests.length ? '' : day ? tx`, на сутки хватит с ${nameOf(ctx, day.id)} рядом`
        : tx`, даже с ${nameOf(ctx, big.id)} — за ≈${hoursTo(storage + big.room)} ч: забирай добычу чаще`;
      const full = !storage ? '' : storage >= best.harvests ? tx` Хранилища миньона (${fmtN(storage)} шт.) хватает на сутки.`
        : tx` Хранилище миньона (${fmtN(storage)} шт.) заполнится за ≈${hoursTo(storage)} ч${chest}.`;
      // Вложения: топливо — оборот на сутки; сами миньоны — крафт, а без Blaze Slayer 3 только готовые, их цены на сайте нет
      const craft = own ? null : infernoCraft(ctx, 1), canCraft = lvl(m?.slayers?.blaze) >= 3 || !m?.slayers;
      const kit = [
        ...(own ? [] : [{ text: tx`Inferno-миньоны, ${count} шт. (цена крафта)`, owned: false, capital: null, note: null,
          cheapest: craft && canCraft ? { id: 'INFERNO_GENERATOR_1', name: nameOf(ctx, 'INFERNO_GENERATOR_1'), price: Math.round(craft * count) } : null }]),
        { text: tx`Топливо на первые сутки, ${count} шт.`, owned: null, capital: Math.round(best.fuelCost * count), cheapest: null, note: null },
      ];
      return {
        coinsPerHour: perHour > 0 ? perHour : null,
        range: perHour > 0 ? [Math.max(0, steady), perHour] : undefined,
        luckShare: perHour > 0 ? Math.min(1, Math.max(0, 1 - steady / perHour)) : null,
        detail: tx`${head} ${per} ${total}${other}${up}${full} Шансы дропа и ускорение от топлива (11×, 16× и 21×) — вики Inferno Minion; скорость с учётом Rising Celsius (+18% за миньона) без Flycatcher и маяка${speedMul > 1 ? ', плюс мэр Derpy: миньоны вдвое быстрее' : ''}.`,
        top: rare.concat(best.parts[0]).filter(p => p.value > 0).sort((a, b) => b.value - a.value).slice(0, 4)
          .map(p => ({ id: p.id, name: nameOf(ctx, p.id), perHour: p.value * count / 24 })),
        kit,
        startUnknown: own || (craft && canCraft) ? [] : [canCraft ? 'Inferno Minion: цены нет' : 'готовый Inferno Minion на Auction House: цены нет, а крафт открывает Blaze Slayer 3'],
      };
    },
    drops: ['CRUDE_GABAGOOL', 'CHILI_PEPPER', 'INFERNO_VERTEX', 'INFERNO_APEX', 'REAPER_PEPPER', 'INFERNO_HYPERGOLIC_CRUDE_GABAGOOL', 'INFERNO_FUEL_CRUDE_GABAGOOL'],
  },
  {
    id: 'matriarch', title: 'Matriarch: Heavy Pearl', tag: 'Ежедневно', mode: 'daily',
    desc: 'Раз в сутки забираешь Heavy Pearl у Matriarch в Belly of the Beast на Crimson Isle. Пять минут, без вложений.',
    req: m => {
      const mt = m?.crimson?.matriarch;
      // забран ли жемчуг после последнего сброса (20:00 ET)
      const last = Number(mt?.lastAttempt || 0);
      const reset = matriarchReset();
      const leftH = last && last > reset - 86400_000 ? (reset - Date.now()) / 3600_000 : -1;
      return [
        { text: 'Доступ на Crimson Isle', ok: !!m?.crimson?.faction || Number(m?.skills?.combat?.level || 0) >= 22, have: m?.crimson?.faction ? 'фракция выбрана' : 'фракция не выбрана' },
        ...(mt ? [{ text: 'Жемчуг сегодня ещё не забран', ok: leftH <= 0, soft: true, have: leftH > 0 ? tx`снова через ≈${Math.ceil(leftH)} ч` : tx`всего забрано ${fmtN(mt.pearls || 0)}` }] : []),
      ];
    },
    compute: (ctx) => {
      const unit = net(ctx, 'HEAVY_PEARL');
      if (!unit) return null;
      return {
        coinsPerHour: null,
        detail: tx`Heavy Pearl сейчас ≈${fmtC(unit)} чистыми. ${MATRIARCH_PEARLS} шт. за заход ≈${fmtC(unit * MATRIARCH_PEARLS)} в сутки. Жемчуг нужен для улучшения брони и оружия Kuudra, поэтому спрос стабильный. Атрибут Matriarch Cubs (осколок Hellwisp) даёт шанс на лишнюю жемчужину, в среднем 3,8. Matriarch's Perfume за 1200 Bits даёт ещё 3, до 4 раз в сутки, но Bits выгоднее тратить на другое.`,
        top: [{ id: 'HEAVY_PEARL', name: nameOf(ctx, 'HEAVY_PEARL'), perHour: unit * MATRIARCH_PEARLS / 24 }],
      };
    },
    drops: ['HEAVY_PEARL'],
  },
  {
    id: 'stonks', marketOnly: true, title: 'Stock of Stonks (мэр Diaz)', tag: 'Ивенты', mode: 'daily',
    desc: 'Пока мэр Diaz, Richard в Trade Center проводит аукцион Stonks: ставка от 2 млн, каждый участник получает хотя бы один Stock of Stonks, больше ставка — больше акций. Их продают на Bazaar или меняют у Liz на Freshly-minted Coins, Golden Fragment и Avaricious Chalice.',
    req: (m, o) => {
      const on = perksOf(o).includes('Stock Exchange') || /diaz/i.test(o?.mayor || '');
      const known = !!o?.mayor || perksOf(o).length > 0;
      return [{ text: 'Мэр сейчас Diaz', ok: on, unknown: !known, have: known ? (on ? 'перк действует сейчас' : tx`сейчас мэр ${o?.mayor || 'другой'}`) : 'мэр пока неизвестен' }];
    },
    compute: (ctx) => {
      const unit = net(ctx, 'STOCK_OF_STONKS');
      if (!unit) return null;
      return {
        coinsPerHour: null,
        detail: tx`Stock of Stonks на Bazaar сейчас ≈${fmtC(unit)} чистыми. Выгодно, если на ставку выходит меньше этой цены за акцию: минимальная ставка 2 млн, сколько акций она даст — видно в окне аукциона у Richard.`,
        top: [{ id: 'STOCK_OF_STONKS', name: nameOf(ctx, 'STOCK_OF_STONKS'), perHour: 0 }],
      };
    },
    drops: ['STOCK_OF_STONKS'],
  },
  {
    id: 'bank-interest', title: 'Проценты в банке', tag: 'Ежедневно', mode: 'passive',
    desc: 'Bank сам начисляет проценты раз в сезон SkyBlock (около 31 часа). Ставка падает с ростом суммы, поэтому много монет в банке держать нет смысла — это подсказка, а не способ заработка.',
    req: m => [{ text: 'Монеты в банке', ok: Number(m?.bank || 0) > 0, soft: true, have: tx`в банке ${fmtC(Number(m?.bank || 0))}` }],
    compute: (ctx, m, o) => {
      const bal = Number(m?.bank || 0);
      if (!bal) return null;
      const season = bankInterest(bal);
      const boosted = perksOf(o).includes('Long Term Investment');
      return {
        coinsPerHour: season / BANK_SEASON_H,
        detail: tx`При балансе ${fmtC(bal)} Bank даёт ≈${fmtC(season)} за сезон, но не больше потолка твоего счёта: от 250 тыс. (Starter) до 1,5 млн (Palatial). Выше ≈50 млн ставка почти нулевая: такие деньги выгоднее вложить в Forge, миньонов или флипы.${boosted ? ' Сейчас действует перк Diaz Long Term Investment: проценты выше.' : ''}`,
      };
    },
  },
];

