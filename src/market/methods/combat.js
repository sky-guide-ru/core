// Боевые методы заработка: слееры, данжи, Kuudra, фарм мобов.
// Доход считается по дропу из справочника (core/catalog, см. market/loot-view.js) и живым ценам: шанс × количество × цена − расходы.
// Темп (боссов, заходов, убийств в час) — оценка для уверенной экипировки, это единственное допущение в расчёте.
import { createRequire } from 'node:module';
import { dropIncome, bestChest, chestReasons, sellHour, paidChest, mergeDrops, unitValue, RARE_CHANCE, bestMeterTarget, mfRange } from '../drop-income.js';
import { buyPrice } from '../flips.js';
import { nameOf } from '../util.js';
import { tx } from '../../../i18n/msg.js';
import { plural } from '../../../i18n/ru.js';
import { combatLoot } from '../loot-view.js';
import { slayerPlan, PROVEN_KILLS } from '../../calc/slayer-ready.js';
import { buildKit } from '../../calc/kit.js';
import { neuForCalc } from '../../calc/power.js';
import { KUUDRA_FAMILIES, WITHER_SETS, KUUDRA_TIERS as KUUDRA_TIER_FACTS, KUUDRA_EMISSARY, kuudraKeyOffer } from '../../catalog/armor.js';
import { FLOOR_CATA } from '../../catalog/nodes/progress.js';
import { SLAYER_PACE, DUNGEON_PACE, KUUDRA_PACE } from '../../catalog/buffs.js';
import { factionRep } from '../../guides/crimson-data.js';

const require = createRequire(import.meta.url);
// Шкалы RNG-метра с вики (RNG Meter/UI/Slayer, RNG Meter/UI/Catacombs) по ID предмета
export const METERS = require('../data/rng-meters.json');
/** Slayer XP за босса по тиру (вики): шкалу метра заполняют только T3 и выше. */
export const SLAYER_XP = [0, 5, 25, 100, 500, 1500];
/** Dungeon Score за заход S+ (вики: S+ — от 300 очков; S даёт метру только 70%). */
export const DUNGEON_SCORE = 300;

/** Дроп боевых способов из справочника (ctx.catalog); пока справочник не собран — null, и способ в расчёт не идёт */
export const lootOf = ctx => combatLoot(ctx?.catalog);
const M = 1_000_000;
const lvl = o => Number(o?.level || 0);
const skill = (m, k) => lvl(m?.skills?.[k]);
const slayerLvl = (m, k) => lvl(m?.slayers?.[k]);
const cata = m => lvl(m?.dungeons?.catacombs);
const hotm = m => lvl(m?.mining?.hotm);
const fmtN = n => Number(n || 0).toLocaleString('ru-RU');
const bossN = n => tx`${fmtN(n)} ${plural(n, 'босс', 'босса', 'боссов')}`;
// после «вместо» — родительный падеж: «вместо 21 босса», «вместо 752 боссов»
const ofBosses = n => tx`${fmtN(n)} ${plural(n, 'босса', 'боссов', 'боссов')}`;
const raz = n => (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'раза' : 'раз');
const fmtC = n => {
  const a = Math.abs(n);
  if (a >= M) return tx`${(n / M).toLocaleString('ru-RU', { maximumFractionDigits: 1 })} млн`;
  if (a >= 1000) return tx`${Math.round(n / 1000).toLocaleString('ru-RU')} тыс.`;
  return Math.round(n).toLocaleString('ru-RU');
};
/** «55–70 тыс.» или одно число, если края совпали (свой Magic Find) */
const span = ([a, b]) => { const x = fmtC(a), y = fmtC(b); return x === y ? x : tx`${x}–${y}`; };
const pct = c => tx`${(c * 100).toLocaleString('ru-RU', { maximumFractionDigits: c < 0.001 ? 3 : 2 })}%`;
/** Доля дохода с вещей, которые при этом темпе выпадают реже раза в 50 часов: это удача, а не заработок за вечер */
const luckText = (rows, perHour) => {
  const share = rows.reduce((s, r) => s + (r.everyHours > 50 ? r.perHour : 0), 0) / perHour;
  return share >= 0.1 ? tx`≈${Math.round(Math.min(1, share) * 100)}% дохода — удача: такие вещи выпадают реже раза в 50 часов. ` : '';
};
/** «A, B, C и ещё 4» */
const someOf = names => tx`${names.slice(0, 3).join(', ')}${names.length > 3 ? tx` и ещё ${names.length - 3}` : ''}`;
const need = (label, cur, min, extra = {}) => ({ text: tx`${label} ${min}+`, ok: cur >= min, have: tx`у тебя ${fmtN(cur)}`, ...extra });
const ROM = ['', 'I', 'II', 'III', 'IV', 'V'];

function ownedIds(m) {
  const set = new Set();
  const walk = v => {
    if (!v) return;
    if (Array.isArray(v)) { for (const x of v) walk(x); return; }
    if (typeof v === 'object') { if (typeof v.id === 'string') { set.add(v.id); return; } for (const x of Object.values(v)) walk(x); }
  };
  for (const k of ['inventory', 'armor', 'equipment', 'wardrobe', 'enderChest', 'vault', 'backpacks', 'toolkit', 'talismans']) walk(m?.inv?.[k]);
  return set;
}
const hasAny = (m, ids) => { const s = ownedIds(m); return ids.some(p => (p.startsWith('*') ? [...s].some(x => x.endsWith(p.slice(1))) : s.has(p) || s.has(`STARRED_${p}`))); };

// ---------------- слееры ----------------

/**
 * Темп: боссов в час [осторожно, хорошо] вместе с призывом босса. Оценка для уверенной экипировки под тир.
 * from — какой слеер и тир нужно убить, чтобы открыть T1 (по вики).
 */
const SLAYERS = {
  zombie: { boss: 'Revenant Horror', label: 'Zombie Slayer', place: 'склепы Graveyard в Hub', from: null, t5: 7 },
  spider: { boss: 'Tarantula Broodfather', label: 'Spider Slayer', place: 'Spider\'s Den', from: ['zombie', 2], t5: 7 },
  wolf: { boss: 'Sven Packmaster', label: 'Wolf Slayer', place: 'Howling Cave в The Park', from: ['spider', 2], t5: 7 },
  enderman: { boss: 'Voidgloom Seraph', label: 'Enderman Slayer', place: 'Void Sepulture в The End', from: ['wolf', 4] },
  blaze: { boss: 'Inferno Demonlord', label: 'Blaze Slayer', place: 'Smoldering Tomb на Crimson Isle', from: ['enderman', 3] },
};
for (const [k, def] of Object.entries(SLAYERS)) def.rate = [null, ...SLAYER_PACE[k]];
// Если в профиле нет счётчика убийств по тирам: какой уровень слеера почти наверняка значит, что тир уже убит
const KILLED_BY_LEVEL = [0, 1, 2, 3, 4, 7];

/** Убит ли тир t (1–5) этого слеера. */
export function slayerKilled(m, key, t) {
  const s = m?.slayers?.[key];
  const k = s?.kills;
  if (k && typeof k === 'object' && Object.keys(k).length) return Number(k[t] || 0) > 0 || [t + 1, t + 2, t + 3].some(x => Number(k[x] || 0) > 0);
  return lvl(s) >= KILLED_BY_LEVEL[t];
}

/** Открыт ли тир t: убит предыдущий (T1 — по цепочке слееров), для T5 нужен ещё 7 уровень. */
export function slayerTierOpen(m, key, t) {
  const def = SLAYERS[key];
  if (t === 1) return !def.from || slayerKilled(m, def.from[0], def.from[1]);
  if (t === 5 && def.t5 && slayerLvl(m, key) < def.t5) return false;
  return slayerKilled(m, key, t - 1);
}

/** Доход по каждому тиру слеера при текущих ценах. Учтены только дропы, открытые уровнем игрока. */
export function slayerTiers(ctx, m, key, o = {}) {
  const def = SLAYERS[key];
  const data = lootOf(ctx)?.slayers[key];
  if (!data) return [];
  const level = slayerLvl(m, key);
  const out = [];
  // свой Magic Find — общий плюс уровни этого слеера: против других боссов они не действуют (вики Magic_Find)
  const [mfLo, mfHi] = mfRange(o, `slayer-${key}`, m);
  for (let t = 1; t <= data.cost.length; t++) {
    if (!def.rate[t]) continue; // тир есть в справочнике, а темпа для него ещё нет: не считаем, но и остальные тиры не теряем
    const drops = data.drops.filter(d => d.chance[t - 1] != null && d.qty[t - 1] != null && d.lvl <= level)
      .map(d => ({ id: d.id, name: d.name, qty: d.qty[t - 1], chance: d.chance[t - 1] }));
    const locked = data.drops.filter(d => d.chance[t - 1] != null && d.lvl > level).map(d => ({ name: d.name, id: d.id, lvl: d.lvl }));
    const [lo, hi] = def.rate[t];
    const a = dropIncome(ctx, drops, { perHour: lo, cost: data.cost[t - 1], magicFind: mfLo });
    const b = dropIncome(ctx, drops, { perHour: hi, cost: data.cost[t - 1], magicFind: mfHi });
    // RNG-метр: с T3 каждый босс добавляет Slayer XP в шкалу выбранного предмета (вики). Берём самую выгодную цель.
    const asMeter = r => ({ id: r.id, name: r.name, chance: Math.min(1, r.chance), value: r.unit * r.qty, rare: r.rare });
    const ma = t >= 3 ? bestMeterTarget(a.rows.map(asMeter), METERS.slayer[key], SLAYER_XP[t]) : null;
    const mb = ma ? bestMeterTarget(b.rows.filter(r => r.id === ma.id).map(asMeter), METERS.slayer[key], SLAYER_XP[t]) : null;
    const meter = ma ? { ...ma, lift: [ma.lift, mb?.lift ?? ma.lift] } : null;
    out.push({ tier: t, open: slayerTierOpen(m, key, t), cost: data.cost[t - 1], rate: [lo, hi], mf: [mfLo, mfHi],
      low: a.perHour + (meter ? meter.lift[0] * lo : 0), high: b.perHour + (meter ? meter.lift[1] * hi : 0),
      steady: a.steadyPerKill, rare: [a.rarePerKill, b.rarePerKill], rows: b.rows, unpriced: a.unpriced, capped: b.capped, locked, priced: a.rows.length, meter });
  }
  return out;
}

function slayerCompute(key) {
  return (ctx, m, o) => {
    const def = SLAYERS[key];
    const tiers = slayerTiers(ctx, m, key, o).filter(t => t.priced && t.tier >= 2);
    if (!tiers.length) return null;
    const mid = t => (t.low + t.high) / 2;
    const open = tiers.filter(t => t.open);
    // Тир «для тебя» — только тот, что игрок реально проходит (5+ побед, профиль slayers[key].kills). Выгодный старший тир без побед —
    // цель: его посильность оцениваем отдельно (calc/slayer-ready.js slayerPlan по статам и вещам), а не считаем доход сейчас.
    const sl = m?.slayers?.[key];
    const kills = t => Number(sl?.kills?.[t] || 0), attempts = t => Number(sl?.attempts?.[t] || 0);
    const proven = open.filter(t => kills(t.tier) >= PROVEN_KILLS);
    const pool = proven.length ? proven : open.length ? open : tiers;
    const best = pool.reduce((a, b) => (mid(b) > mid(a) ? b : a));
    const winRate = attempts(best.tier) >= 3 ? Math.min(1, kills(best.tier) / attempts(best.tier)) : null;
    let plan = null;
    try { plan = m?.inv ? slayerPlan(m, key, buildKit(m, { ...neuForCalc(ctx.constants || {}), items: ctx.items }), SLAYER_XP.slice(1)) : null; } catch { plan = null; }
    const VERDICT = { proven: 'проходишь', easy: 'по силам', ok: 'по силам, но тяжело', hard: 'тяжело: не хватает силы', no: 'пока не по силам', 'no-weapon': 'нет оружия, которое пробивает этого босса' };
    const goal = tiers.filter(t => t.tier > best.tier && mid(t) > mid(best)).reduce((a, b) => (!a || mid(b) > mid(a) ? b : a), null);
    const goalPlan = goal && plan?.tiers?.find(x => x.tier === goal.tier);
    const tierInfo = { tier: best.tier, kills: kills(best.tier), attempts: attempts(best.tier), proven: kills(best.tier) >= PROVEN_KILLS, winRate,
      goal: goal ? { tier: goal.tier, perHour: Math.round(mid(goal)), kills: kills(goal.tier), attempts: attempts(goal.tier), open: goal.open, verdict: goalPlan?.verdict || null, verdictText: goalPlan ? VERDICT[goalPlan.verdict] || null : null, lack: goalPlan?.lack || null } : null };
    const top = best.rows.filter(r => r.perHour > 0).slice(0, 5);
    const lockedRich = best.locked.length ? tx` Пока не падают (нужен уровень слеера выше): ${best.locked.slice(0, 3).map(x => tx`${nameOf(ctx, x.id) || x.name} (${x.lvl})`).join(', ')}.` : '';
    const others = tiers.filter(t => t !== best).map(t => tx`T${t.tier} ≈ ${fmtC(mid(t))}/ч${t.open ? '' : ' (закрыт)'}`).join(', ');
    return {
      coinsPerHour: Math.round(mid(best)), range: [Math.round(best.low), Math.round(best.high)],
      // проигранные попытки съедают квест и время: доход × доля побед (по своим попыткам на этом тире, от 3)
      ...(winRate != null && winRate < 1 ? { coinsPerHour: Math.round(mid(best) * winRate), range: [Math.round(best.low * winRate), Math.round(best.high * winRate)] } : {}),
      tierInfo, tierUnproven: !tierInfo.proven, actionRate: best.rate, actionLabel: 'боссов',
      detail: tx`${tierInfo.proven ? tx`Считаем по тиру, который ты проходишь: ${def.boss} T${best.tier} (побед ${fmtN(kills(best.tier))}${winRate != null && winRate < 1 ? tx`, ${Math.round(winRate * 100)}% попыток` : ''}).` : tx`Ни один тир ещё не пройден 5 раз: считаем ${def.boss} T${best.tier}, если начнёшь его проходить.`}${goal ? tx` Цель: T${goal.tier} ≈ ${fmtC(mid(goal))}/ч${goalPlan ? tx` — ${VERDICT[goalPlan.verdict] || 'оценка силы не готова'}` : ''}${kills(goal.tier) || attempts(goal.tier) ? tx` (побед ${fmtN(kills(goal.tier))} из ${fmtN(attempts(goal.tier))})` : ''}.` : ''} С одного босса стабильно ${fmtC(best.steady)} (частые дропы) и ещё ${span(best.rare)} в среднем с редких дропов, то есть удача. Квест у Maddox стоит ${fmtC(best.cost)}, он уже вычтен. Темп ${fmtN(best.rate[0])}–${fmtN(best.rate[1])} боссов в час — оценка для хорошей экипировки${SLAYER_PACE.observed[key]?.tier === best.tier ? tx`; по дропу игроков с модом SkyCofl выходит ${SLAYER_PACE.observed[key].range.join('–')}, но это сильные игроки` : ''}. Весь дроп с вики умножен на Magic Find ${best.mf[0] === best.mf[1] ? best.mf[0] : tx`${best.mf[0]}–${best.mf[1]}`} ${best.mf[0] === best.mf[1] ? '(твой, вместе с уровнем этого Slayer)' : '(в профиле его не видно)'}.${best.meter ? tx` RNG-метр (${fmtN(SLAYER_XP[best.tier])} Slayer XP за босса T${best.tier}) выгоднее всего ставить на ${nameOf(ctx, best.meter.id) || best.meter.name}: шкала ${fmtN(best.meter.xp)} очков — это ${bossN(best.meter.runs)}; с ним предмет выходит в среднем за ${fmtN(best.meter.avgRuns)} вместо ${ofBosses(Math.round(1 / best.meter.natural))} и добавляет ≈${span(best.meter.lift)} за босса (уже в доходе).` : best.tier < 3 ? ' RNG-метр заполняют только боссы T3 и выше.' : ''}${lockedRich}${others ? tx` Другие тиры: ${others}.` : ''}`,
      top: top.map(r => ({ id: r.id, name: r.name, perHour: Math.round(r.perHour) })),
      breakdown: best.rows.slice(0, 12).map(r => ({ id: r.id, name: r.name, chance: r.chance, qty: r.qty, unit: r.unit, perKill: Math.round(r.perKill), perHour: Math.round(r.perHour), everyHours: r.everyHours, rare: r.rare })),
    };
  };
}

function slayerReq(key, minTier) {
  return m => {
    const def = SLAYERS[key];
    const reqs = [];
    if (def.from) reqs.push({ text: tx`Убит ${SLAYERS[def.from[0]].boss} T${def.from[1]} (открывает слеер)`, ok: slayerTierOpen(m, key, 1), have: slayerTierOpen(m, key, 1) ? 'да' : 'ещё нет' });
    const open = [5, 4, 3, 2, 1].find(t => SLAYERS[key].rate[t] && slayerTierOpen(m, key, t)) || 0;
    reqs.push({ text: tx`Открыт ${def.boss} T${minTier} или выше`, ok: open >= minTier, have: open ? tx`открыт до T${open}` : 'не открыт' });
    reqs.push({ text: tx`${def.label}: уровень для дорогих дропов`, ok: slayerLvl(m, key) >= 7, soft: true, have: tx`у тебя ${slayerLvl(m, key)}` });
    return reqs;
  };
}

// ---------------- данжи ----------------

// Заходов в час [осторожно, хорошо] с ожиданием группы
const FLOOR_RATE = DUNGEON_PACE;
/**
 * Свой темп на этаже: по недавним заходам подряд (промежуток между концами заходов не больше 30 минут, от трёх промежутков, медиана),
 * иначе — обычный темп, но не быстрее своего лучшего S+ (или S) на этом этаже.
 * @returns {{ rate: [number, number], from: 'runs' | 'best' | null, n?: number, best?: number }}
 */
export function floorPace(m, f) {
  const base = FLOOR_RATE[f], d = m?.dungeons;
  // промежуток относится к этажу, который закончен позже: этажи могут чередоваться
  const runs = (d?.recentRuns || []).slice().sort((a, b) => a.at - b.at);
  const gaps = runs.slice(1).flatMap((r, i) => (r.floor === f ? [r.at - runs[i].at] : [])).filter(x => x > 60_000 && x <= 30 * 60_000).sort((a, b) => a - b);
  if (gaps.length >= 3) {
    const own = 3_600_000 / gaps[Math.floor(gaps.length / 2)];
    return { rate: [Math.round(own * 9) / 10, Math.round(own * 10) / 10], from: 'runs', n: gaps.length + 1 };
  }
  const n = f.slice(1);
  const best = f[0] === 'M' ? Number(d?.masterFastestSPlus?.[n]) : Number(d?.fastestSPlus?.[n] || d?.fastestS?.[n]);
  const cap = best > 0 ? 3_600_000 / best : Infinity;
  if (cap >= base[1]) return { rate: base, from: null };
  const hi = Math.round(cap * 10) / 10;
  return { rate: [Math.min(base[0], Math.round(hi * 8) / 10), hi], from: 'best', best };
}
const floorRuns = (m, f) => Number((f[0] === 'M' ? m?.dungeons?.masterFloors : m?.dungeons?.floors)?.[f.slice(1)] || 0);

/** Открыт ли этаж: уровень Catacombs и пройден предыдущий (для M1 — F7). */
export function floorOpen(m, f) {
  if (cata(m) < FLOOR_CATA[f]) return false;
  const n = Number(f.slice(1));
  // уровень Catacombs для следующего этажа почти наверняка значит, что этот уже открыт (для F7 такого признака нет)
  if (f[0] === 'F') return n === 1 || floorRuns(m, tx`F${n - 1}`) > 0 || floorRuns(m, f) > 0 || (n < 7 && cata(m) >= FLOOR_CATA[tx`F${n + 1}`]);
  return (n === 1 ? floorRuns(m, 'F7') > 0 : floorRuns(m, tx`M${n - 1}`) > 0) || floorRuns(m, f) > 0;
}

/** Те же вещи по другой цене за штуку: price — сколько рынок даёт сейчас (когда он полон, меньше) */
const priced = (drops, price) => drops.map(d => { const value = d.qty * price(d.id); return value === d.value ? d : { ...d, value }; });
const pricedChests = (chests, price) => Object.fromEntries(Object.entries(chests).map(([kind, c]) => [kind, { cost: c.cost, drops: priced(c.drops, price) }]));
/** Дроп из справочника с именем и ценой рынка */
const fullPrice = ctx => id => unitValue(ctx, id)?.unit || 0;
const named = (ctx, drops) => priced(drops.map(d => { const known = nameOf(ctx, d.id); return { ...d, name: known && known !== d.id ? known : d.name || d.id }; }), fullPrice(ctx));

/** Один заход на этаж: самый выгодный из всех сундуков и второй за Dungeon Chest Key, если он окупает и ключ (bestChest). */
export function floorValue(ctx, f) {
  const loot = lootOf(ctx)?.dungeons[f];
  if (!loot) return null;
  const chests = Object.fromEntries(Object.entries(loot).map(([kind, c]) => [kind, { cost: c.cost, drops: named(ctx, c.drops) }]));
  const key = buyPrice(ctx, 'DUNGEON_CHEST_KEY')?.price || 0;
  const v = bestChest(chests, key);
  // RNG-метр Catacombs: каждый заход S+ добавляет Dungeon Score в шкалу выбранного предмета этажа (вики), выпадает он в сундуке.
  // В шкале только редкий лут этажа. Предмет из метра занимает место обычного сундука, поэтому доход захода из его цены вычитаем
  const meter = bestMeterTarget(v.taken.map(r => ({ id: r.id, name: r.name, chance: r.chance, value: r.gain / r.chance - v.net, rare: true })), METERS.catacombs[f], DUNGEON_SCORE);
  // какой сундук даёт больше всего денег: ради него и смотрят платные
  const main = Object.keys(v.by).sort((a, b) => v.by[b].net - v.by[a].net)[0];
  return { floor: f, main, key, meter, chests, ...v };
}

/** Доход этажа в час при темпе perHour: осколок есть в каждом Emerald и Obsidian на M1, и столько рынок у одного игрока не купит (sellHour). */
function floorHour(ctx, v, perHour) {
  const h = sellHour(ctx, perHour, price => bestChest(pricedChests(v.chests, price), v.key), v);
  return { ...h, perHour: h.perHour + (v.meter?.lift || 0) * perHour };
}

const FLOOR_ORDER = ['F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7'];

/**
 * «Открывать сундуки или нет» для карточки Dungeons: по каждому открытому этажу — сколько в среднем даёт лучший сундук захода на S+ (ev)
 * и какой вид сундука приносит больше всего денег (main), стоит ли второй за Dungeon Chest Key и окупается ли Kismet Feather (перебросить сундук).
 * @returns {null | { key: number, kismet: number, floors: Array<{ floor, main, ev, keyEv, keyWorth, kismetWorth, worth: Array<{id,name,gain,chance,chest}>, keyItems: Array<{id,name,gain}> }> }}
 */
export function dungeonChests(ctx, m) {
  const kismet = buyPrice(ctx, 'KISMET_FEATHER')?.price || 0;
  const floors = [];
  let key = 0;
  for (const f of FLOOR_ORDER.filter(f => floorOpen(m, f) || floorRuns(m, f) > 0)) {
    const v = floorValue(ctx, f);
    if (!v) continue;
    key = v.key;
    // ради чего открывают сундук main; gain — чистыми весь сундук с этой вещью
    const worth = chestReasons(v.chests[v.main]).slice(0, 4).map(d => ({ id: d.id, name: d.name, gain: Math.round(d.gain), chance: d.chance, chest: v.main }));
    // ради чего открывают второй: вещи не из каждого сундука, с которыми он окупает и ключ
    const luck = v.taken.filter(r => r.chance < 0.5 && r.chest !== 'Wood').map(r => ({ id: r.id, name: r.name, gain: Math.round(r.gain / r.chance) }));
    floors.push({
      floor: f, main: v.main, ev: Math.round(v.net),
      keyEv: key ? Math.round(v.second) : null, keyWorth: v.second >= 1000,
      // Kismet перебрасывает один сундук: окупается, если в среднем прибавит больше своей цены
      kismetWorth: kismet > 0 && Object.values(v.by).some(c => c.reroll > kismet),
      worth, keyItems: luck.filter(r => r.gain > key).slice(0, 3).map(r => ({ id: r.id, name: r.name, gain: r.gain - Math.round(key) })),
    });
  }
  // Цен ещё нет (сервер только запустился) — блок не показываем, чтобы не писать «≈0» везде
  return floors.some(f => f.ev > 0) ? { key: Math.round(key), kismet: Math.round(kismet), floors } : null;
}

const paceText = p => (p.from === 'runs' ? tx`— по твоим недавним заходам (${p.n})` : p.from === 'best' ? tx`— не быстрее твоего лучшего захода (${Math.floor(p.best / 60_000)}:${String(Math.floor(p.best / 1000) % 60).padStart(2, '0')})` : 'с быстрой группой');

function dungeonCompute(floors) {
  return (ctx, m) => {
    const vals = floors.map(f => { const v = floorValue(ctx, f), pace = floorPace(m, f); return v?.net > 0 ? { ...v, open: floorOpen(m, f), pace, rate: pace.rate } : null; }).filter(Boolean);
    if (!vals.length) return null;
    for (const v of vals) { v.slow = floorHour(ctx, v, v.rate[0]); v.fast = floorHour(ctx, v, v.rate[1]); }
    const mid = v => (v.slow.perHour + v.fast.perHour) / 2;
    const open = vals.filter(v => v.open);
    const best = (open.length ? open : vals).reduce((a, b) => (mid(b) > mid(a) ? b : a));
    const [lo, hi] = [best.slow.perHour, best.fast.perHour];
    const mt = best.meter, [pace] = best.rate;
    // предмет, на который стоит RNG-метр, выпадает чаще, чем по шансу: его строка — вместе с прибавкой метра
    const rows = best.taken.map(r => {
      const lift = r.id === mt?.id ? mt.lift : 0;
      return { ...r, unit: Math.round(unitValue(ctx, r.id)?.unit || 0), gain: r.gain + lift, perHour: (best.slow.income.get(r.id) || 0) + lift * pace, everyHours: (lift ? mt.avgRuns : 1 / r.chance) / pace };
    }).sort((a, b) => b.perHour - a.perHour);
    const total = rows.reduce((s, r) => s + r.perHour, 0);
    const top = rows.slice(0, 5), rich = rows.filter(r => !/^ESSENCE_/.test(r.id) && r.perHour > total * 0.02).slice(0, 5), capped = best.fast.capped.map(id => rows.find(r => r.id === id)?.name).filter(Boolean);
    const often = Object.keys(best.by).sort((a, b) => best.by[b].share - best.by[a].share)[0], share = Math.round(best.by[often].share * 100);
    const runs = n => tx`${fmtN(n)} ${plural(n, 'заход', 'захода', 'заходов')}`, ofRuns = n => tx`${fmtN(n)} ${plural(n, 'захода', 'заходов', 'заходов')}`;
    const others = vals.filter(v => v !== best).map(v => tx`${v.floor} ≈ ${fmtC(mid(v))}/ч${v.open ? '' : ' (закрыт)'}`).join(', ');
    return {
      coinsPerHour: Math.round((lo + hi) / 2), range: [Math.round(lo), Math.round(hi)], actionRate: best.rate, actionLabel: 'заходов',
      detail: tx`${open.includes(best) ? 'Выгоднее всего для тебя' : 'Цель'}: ${best.floor}. Забрать можно один сундук, поэтому считаем самый выгодный в каждом заходе на S+: в среднем ${fmtC(best.net)} чистыми вместе с Essence${mt ? tx`, а с RNG-метром ≈${fmtC(best.net + mt.lift)}` : ''}. ${often === best.main ? tx`Чаще всего это ${often} Chest (${share}% заходов).` : tx`Чаще всего это ${often} Chest (${share}% заходов), а больше всего денег даёт ${best.main} Chest: открывай его, когда вещь внутри дороже цены открытия.`} ${best.second >= 1000 ? tx`Второй сундук за Dungeon Chest Key (${fmtC(best.key)}) считаем, только если он окупает и ключ: это ≈${fmtC(best.second)} за заход. ` : ''}Больше всего приносят (цена, в какой доле заходов забираешь, чаще из какого сундука): ${rich.map(r => tx`${r.name} (${fmtC(r.unit)}, ${pct(r.chance)}, ${r.chest})`).join(', ') || 'только Essence'}. Темп ${fmtN(best.rate[0])}–${fmtN(best.rate[1])} заходов в час ${paceText(best.pace)}. ${mt ? tx`RNG-метр (≈${fmtN(DUNGEON_SCORE)} очков Dungeon Score за S+) выгоднее всего ставить на ${mt.name}: шкала ${fmtN(mt.xp)} очков — это ${runs(mt.runs)}; с ним предмет выходит в среднем за ${fmtN(mt.avgRuns)} вместо ${ofRuns(Math.round(1 / mt.natural))} и добавляет ≈${fmtC(mt.lift)} за заход. ` : ''}${luckText(rows, lo)}${capped.length ? tx`Рынок не заберёт всё сразу (${someOf(capped)}): лишнее в доход в час не входит. ` : ''}Бонусы к качеству сундука (S+, Treasure Artifact, Boss Luck) и Kismet Feather поднимают доход ещё, в расчёт они не входят.${others ? tx` Другие этажи: ${others}.` : ''}`,
      top: top.map(r => ({ id: r.id, name: r.name, perHour: Math.round(r.perHour) })),
      breakdown: rows.slice(0, 12).map(r => ({ id: r.id, name: r.name, chance: r.chance, qty: r.count / r.chance, unit: r.unit, perKill: Math.round(r.gain),
        perHour: Math.round(r.perHour), everyHours: r.everyHours, rare: r.chance < RARE_CHANCE })),
    };
  };
}

// ---------------- Kuudra ----------------

const KUUDRA_RATE = KUUDRA_PACE;
// Репутация, имена и порядок тиров — справочник (catalog/armor.js)
const KUUDRA_REP = Object.fromEntries(KUUDRA_TIER_FACTS.map(t => [t.key, t.rep]));
const KUUDRA_PREV = Object.fromEntries(KUUDRA_TIER_FACTS.slice(1).map((t, i) => [t.key, KUUDRA_TIER_FACTS[i].key]));
const KUUDRA_NAME = Object.fromEntries(KUUDRA_TIER_FACTS.map(t => [t.key, t.name]));
const kuudraRuns = (m, t) => Number(m?.crimson?.kuudra?.[t] || 0);
const crimsonRep = m => Math.max(Number(m?.crimson?.barbarianRep || 0), Number(m?.crimson?.mageRep || 0));

/**
 * Во сколько обходится Kuudra Key у Emissary: монеты со скидкой за репутацию + вещи по ценам Bazaar (таблица — catalog/armor.js).
 * Каждый Emissary продаёт только своей фракции и берёт свою вещь; фракция не выбрана — берём ту, у которой дешевле.
 */
export function kuudraKeyCost(ctx, tier, m = null) {
  const own = KUUDRA_EMISSARY[m?.crimson?.faction] ? [m.crimson.faction] : Object.keys(KUUDRA_EMISSARY);
  return Math.min(...own.map(f => {
    const k = kuudraKeyOffer(tier, f, factionRep(m?.crimson, f));
    return k.coins + k.inputs.reduce((s, i) => s + (buyPrice(ctx, i.id)?.price || 0) * i.count, 0);
  }));
}

/**
 * Заход Kuudra: Essence из бесплатного сундука + платный сундук за вычетом ключа, если его стоило открыть (paidChest).
 * chest — сколько в среднем лежит в платном, open — в какой доле заходов он дороже ключа, net — чистыми за заход по полным ценам;
 * low и high — доход в час: ключ платят, только если лут окупает его по той цене, которую рынок ещё даёт (sellHour).
 */
export function kuudraValue(ctx, tier, m = null) {
  const data = lootOf(ctx)?.kuudra[tier];
  if (!data) return { tier, chest: 0, key: 0, open: 0, net: 0, low: 0, high: 0, capped: [], rows: [], unpriced: [], priced: 0 };
  // Броня из сундука приходит без звёзд: цены лотов высоких тиров — это прокачанные вещи.
  // Поэтому оцениваем её по цене базовой брони (id без тира, как в справочнике), так доход не раздувается.
  const key = kuudraKeyCost(ctx, tier, m);
  const list = named(ctx, data.drops.filter(d => !d.reqItem || (m && hasAny(m, [d.reqItem]))));
  const run = price => {
    const all = priced(list, price), free = all.filter(d => d.free), paid = all.filter(d => !d.free);
    const { open, net, taken } = paidChest(paid, key);
    const drops = [...free, ...paid.map((d, i) => ({ ...d, chance: taken[i] }))];
    return { open, chest: paid.reduce((s, d) => s + d.chance * d.value, 0), net: net + free.reduce((s, d) => s + d.value, 0), cost: key * open, drops,
      taken: drops.map(d => ({ id: d.id, count: d.chance * d.qty })) };
  };
  const one = run(fullPrice(ctx));
  const [a, b] = KUUDRA_RATE[tier], lo = sellHour(ctx, a, run, one), hi = sellHour(ctx, b, run, one);
  const rows = mergeDrops(one.drops).flatMap(d => {
    const v = unitValue(ctx, d.id);
    return v && d.chance > 0 ? [{ id: d.id, name: d.name, chance: d.chance, qty: d.qty, unit: Math.round(v.unit), perKill: d.chance * d.qty * v.unit,
      perHour: lo.income.get(d.id) || 0, rare: d.chance < RARE_CHANCE, everyHours: 1 / (d.chance * a) }] : [];
  });
  return { tier, chest: one.chest, key, open: one.open, net: one.net, low: lo.perHour, high: hi.perHour,
    capped: hi.capped.map(id => rows.find(r => r.id === id)?.name).filter(Boolean), rows, unpriced: [...new Set(list.filter(d => !d.free && !d.value).map(d => d.name))], priced: rows.length };
}

function kuudraCompute(tier) {
  return (ctx, m) => {
    const v = kuudraValue(ctx, tier, m);
    if (!v.priced) return null;
    const [a, b] = KUUDRA_RATE[tier];
    const { pct: off } = kuudraKeyOffer(tier, m?.crimson?.faction, factionRep(m?.crimson));
    // что даёт больше всего — после потолка спроса: частые книги рынок целиком не заберёт
    const top = v.rows.filter(r => r.perHour > 0).sort((x, y) => y.perHour - x.perHour);
    return {
      coinsPerHour: Math.round((v.low + v.high) / 2), range: [Math.round(v.low), Math.round(v.high)], actionRate: KUUDRA_RATE[tier], actionLabel: 'заходов',
      detail: tx`В платном сундуке Kuudra ${KUUDRA_NAME[tier]} лежит в среднем ${fmtC(v.chest)}, ключ обходится в ${fmtC(v.key)} (монеты Emissary${off ? tx` со скидкой ${off}% за репутацию` : ''} + материалы по ценам Bazaar). Лут виден до оплаты, поэтому ключ считаем только там, где лут дороже него: ${v.open >= 0.995 ? 'это почти каждый сундук' : tx`это ≈${Math.round(v.open * 100)}% сундуков`}. Вместе с Crimson Essence из бесплатного сундука — ${fmtC(v.net)} чистыми за заход. Больше всего дают: ${top.slice(0, 5).map(r => tx`${r.name} (${pct(r.chance)})`).join(', ')}. Темп ${fmtN(a)}–${fmtN(b)} заходов в час с сыгранной группой. ${v.capped.length ? tx`Рынок не заберёт всё сразу (${someOf(v.capped)}): лишнее в доход в час не входит. ` : ''}${luckText(v.rows, v.low)}Kismet Feather для перекрутки не учтена; броня посчитана по цене обычной брони без тира и звёзд, как она и выпадает.`,
      top: top.slice(0, 5).map(r => ({ id: r.id, name: r.name, perHour: Math.round(r.perHour) })),
      breakdown: top.slice(0, 12).map(r => ({ id: r.id, name: r.name, chance: r.chance, qty: r.qty, unit: r.unit, perKill: Math.round(r.perKill), perHour: Math.round(r.perHour), everyHours: r.everyHours, rare: r.rare })),
    };
  };
}

function kuudraReq(tier) {
  return m => {
    const reqs = [];
    // Basic открывает Elle, Hot — ещё и пройденный основной квест (вики Kuudra#Tiers): в профиле квестов не видно, видно только победы
    if (tier === 'basic') {
      const wins = KUUDRA_TIER_FACTS.reduce((s, t) => s + kuudraRuns(m, t.key), 0);
      reqs.push(need('Combat', skill(m, 'combat'), 22, { text: 'Combat 22+ (вход на Crimson Isle)' }));
      reqs.push({ text: 'Первая победа над Kuudra: к нему приводит Elle по основному квесту', ok: wins > 0, soft: true, have: wins > 0 ? tx`пройден ${fmtN(wins)} ${raz(wins)}` : 'ещё не пройден' });
    } else {
      reqs.push({ text: tx`Репутация фракции ${fmtN(KUUDRA_REP[tier])}+`, ok: crimsonRep(m) >= KUUDRA_REP[tier] || kuudraRuns(m, tier) > 0, have: tx`у тебя ${fmtN(crimsonRep(m))}` });
      const prev = KUUDRA_PREV[tier];
      reqs.push({ text: tx`Пройден Kuudra ${KUUDRA_NAME[prev]}`, ok: kuudraRuns(m, prev) > 0 || kuudraRuns(m, tier) > 0, have: kuudraRuns(m, prev) > 0 ? tx`пройден ${fmtN(kuudraRuns(m, prev))} ${raz(kuudraRuns(m, prev))}` : 'ещё не пройден' });
      if (tier === 'hot') reqs.push({ text: 'Основной квест Crimson Isle пройден', ok: kuudraRuns(m, tier) > 0, soft: true, have: kuudraRuns(m, tier) > 0 ? 'победа на Hot есть' : 'по профилю не видно' });
    }
    if (tier !== 'basic' && tier !== 'hot') {
      const want = tier === 'burning' ? KUUDRA_FAMILIES.map(f => `*${f.base}_CHESTPLATE`)
        : ['FIERY_TERROR_CHESTPLATE', 'INFERNAL_TERROR_CHESTPLATE', 'FIERY_AURORA_CHESTPLATE', 'INFERNAL_AURORA_CHESTPLATE', 'FIERY_CRIMSON_CHESTPLATE', 'INFERNAL_CRIMSON_CHESTPLATE'];
      reqs.push({ text: tier === 'burning' ? 'Броня Crimson Isle (Aurora/Terror/Crimson)' : 'Броня Kuudra тира Fiery/Infernal', ok: hasAny(m, want), soft: true, buy: tier === 'burning' ? ['AURORA_CHESTPLATE', 'TERROR_CHESTPLATE'] : ['FIERY_TERROR_CHESTPLATE', 'FIERY_AURORA_CHESTPLATE'] });
    }
    return reqs;
  };
}

// ---------------- фарм мобов ----------------

const MOBS = {
  zealot: { rate: [500, 900], coins: 15, mf: true },
  ghost: { rate: [300, 600], coins: 0, mf: true },
  automaton: { rate: [150, 300], coins: 10, mf: true },
};

function mobCompute(key, extra = '') {
  return (ctx, m, o) => {
    const def = MOBS[key];
    const [lo, hi] = def.rate;
    const [mfLo, mfHi] = def.mf ? mfRange(o, `mobs-${key}`, m) : [0, 0];
    const drops = lootOf(ctx)?.mobs[key] || [];
    const a = dropIncome(ctx, drops, { perHour: lo, cost: -def.coins, magicFind: mfLo });
    const b = dropIncome(ctx, drops, { perHour: hi, cost: -def.coins, magicFind: mfHi });
    if (!a.rows.length) return null;
    const top = b.rows.slice(0, 5);
    return {
      coinsPerHour: Math.round((a.perHour + b.perHour) / 2), range: [Math.round(a.perHour), Math.round(b.perHour)], actionRate: def.rate, actionLabel: 'убийств',
      detail: tx`С одного моба в среднем ${fmtC(a.perKill + def.coins)}: частые дропы ${fmtC(a.steadyPerKill + def.coins)}${b.rarePerKill > 0 ? tx`, редкие ${span([a.rarePerKill, b.rarePerKill])}` : ', редких дропов нет'}${def.mf ? tx`; дроп умножен на Magic Find ${mfLo === mfHi ? tx`${mfLo} (твой)` : tx`${mfLo}–${mfHi} (в профиле его не видно)`}` : ''}. Темп ${fmtN(lo)}–${fmtN(hi)} убийств в час. Самое ценное: ${top.map(r => tx`${r.name} (${pct(r.chance)}, ${fmtC(r.unit)})`).join(', ')}.${b.capped.length ? tx` Рынок не заберёт всё сразу: ${b.capped.join(', ')}, продавай частями.` : ''} ${extra}`.trim(),
      top: top.map(r => ({ id: r.id, name: r.name, perHour: Math.round(r.perHour) })),
      breakdown: b.rows.slice(0, 12).map(r => ({ id: r.id, name: r.name, chance: r.chance, qty: r.qty, unit: r.unit, perKill: Math.round(r.perKill), perHour: Math.round(r.perHour), everyHours: r.everyHours, rare: r.rare })),
    };
  };
}

// ---------------- каталог ----------------

// Какие дорогие дропы слеера показывать с ценой и трендом: самые высокие уровни слеера, из справочника
const slayerDrops = key => ctx => (lootOf(ctx)?.slayers[key]?.drops || []).filter(d => d.lvl >= 5).sort((a, b) => b.lvl - a.lvl).slice(0, 5).map(d => d.id);

export const COMBAT_METHODS = [
  {
    id: 'slayer-zombie', title: 'Revenant Horror (Zombie Slayer)', tag: 'Slayers', mode: 'active',
    desc: 'Бьёшь зомби в склепах Graveyard, пока не появится босс. Revenant Flesh и Foul Flesh дают стабильный доход, Scythe Blade, Shard of the Shredded и Warden Heart — редкая удача. Сайт сам выбирает самый выгодный открытый тир.',
    req: slayerReq('zombie', 3), compute: slayerCompute('zombie'), drops: slayerDrops('zombie'),
  },
  {
    id: 'slayer-spider', title: 'Tarantula Broodfather (Spider Slayer)', tag: 'Slayers', mode: 'active',
    desc: 'Пауки в Spider\'s Den. Tarantula Web и Toxic Arrow Poison продаются всегда, T5 даёт Tarantula Silk; редкие Digested Mosquito, Shriveled Wasp и Primordial Eye.',
    req: slayerReq('spider', 3), compute: slayerCompute('spider'), drops: slayerDrops('spider'),
  },
  {
    id: 'slayer-wolf', title: 'Sven Packmaster (Wolf Slayer)', tag: 'Slayers', mode: 'active',
    desc: 'Волки в Howling Cave. Деньги средние: Wolf Tooth и Hamster Wheel, редко Overflux Capacitor и Red Claw Egg. Главная польза — уровни Wolf Slayer для экипировки.',
    req: slayerReq('wolf', 3), compute: slayerCompute('wolf'), drops: slayerDrops('wolf'),
  },
  {
    id: 'slayer-enderman', title: 'Voidgloom Seraph (Enderman Slayer)', tag: 'Slayers', mode: 'active',
    desc: 'Эндермены в Void Sepulture. Null Sphere и Null Atom стабильно, Summoning Eye, Pocket Espresso Machine и Judgement Core — редкие дропы.',
    req: m => [...slayerReq('enderman', 3)(m),
      { text: 'Оружие против эндерменов (Atomsplit/Vorpal Katana, Terminator, Hyperion)', ok: hasAny(m, ['ATOMSPLIT_KATANA', 'VORPAL_KATANA', 'TERMINATOR', 'HYPERION', 'JUJU_SHORTBOW']), soft: true, buy: ['ATOMSPLIT_KATANA', 'JUJU_SHORTBOW'] }],
    compute: slayerCompute('enderman'), drops: slayerDrops('enderman'),
  },
  {
    id: 'slayer-blaze', title: 'Inferno Demonlord (Blaze Slayer)', tag: 'Slayers', mode: 'active',
    desc: 'Блейзы на Crimson Isle. Derelict Ashe и дистилляты стабильно, Archfiend Dice, книги Duplex и Smoldering VI, High Class Archfiend Dice — редкие. Нужны кинжалы Blaze Slayer и броня Crimson Isle.',
    req: m => [...slayerReq('blaze', 2)(m),
      { text: 'Броня Crimson Isle (Crimson/Aurora/Terror/Fervor/Hollow)', ok: hasAny(m, KUUDRA_FAMILIES.map(f => `*${f.base}_CHESTPLATE`)), soft: true, buy: ['CRIMSON_CHESTPLATE', 'AURORA_CHESTPLATE'] }],
    compute: slayerCompute('blaze'), drops: slayerDrops('blaze'),
  },
  {
    id: 'dungeon-f1-f4', title: 'Catacombs F1–F4', tag: 'Dungeons', mode: 'active',
    desc: 'Первые этажи: Hot Potato Book, Necromancer\'s Brooch, Bonzo\'s Staff, Spirit Wing и Spirit Bow. Денег немного, зато быстро растёт Catacombs.',
    req: m => [need('Catacombs', cata(m), FLOOR_CATA.F1)], compute: dungeonCompute(['F1', 'F2', 'F3', 'F4']),
    drops: ['SPIRIT_WING', 'BONZO_STAFF', 'RECOMBOBULATOR_3000', 'HOT_POTATO_BOOK'],
  },
  {
    id: 'dungeon-f5-f6', title: 'Catacombs F5–F6', tag: 'Dungeons', mode: 'active',
    desc: 'Появляется сундук Bedrock: Shadow Assassin, Livid Dagger, Shadow Fury, Necromancer Lord, Giant\'s Sword, книги Ultimate Wise и Last Stand.',
    req: m => [need('Catacombs', cata(m), FLOOR_CATA.F5), { text: 'Пройден F4', ok: floorRuns(m, 'F4') > 0 || floorRuns(m, 'F5') > 0 || cata(m) >= FLOOR_CATA.F6, have: floorRuns(m, 'F4') > 0 ? 'да' : 'не видно в профиле' }],
    compute: dungeonCompute(['F5', 'F6']), drops: ['SHADOW_FURY', 'GIANTS_SWORD', 'LIVID_DAGGER', 'SHADOW_ASSASSIN_CHESTPLATE'],
  },
  {
    id: 'dungeon-f7', title: 'Catacombs F7', tag: 'Dungeons', mode: 'active',
    desc: 'Сундуки F7: Necron\'s Handle, свитки Implosion, Shadow Warp и Wither Shield, Wither-броня, Auto Recombobulator. Ступень к Master Mode.',
    req: m => [need('Catacombs', cata(m), FLOOR_CATA.F7), { text: 'Пройден F6', ok: floorRuns(m, 'F6') > 0 || floorRuns(m, 'F7') > 0, have: floorRuns(m, 'F6') > 0 || floorRuns(m, 'F7') > 0 ? 'да' : 'ещё не пройден' }],
    compute: dungeonCompute(['F7']), drops: ['NECRON_HANDLE', 'IMPLOSION_SCROLL', 'SHADOW_WARP_SCROLL', 'WITHER_SHIELD_SCROLL', 'AUTO_RECOMBOBULATOR'],
  },
  {
    id: 'dungeon-m1-m3', title: 'Master Mode M1–M3', tag: 'Dungeons', mode: 'active',
    desc: 'Bonzo Shard (M1) и Scarf Shard (M2) лежат в каждом сундуке Emerald и Obsidian. На M3 падает First Master Star, и опыта Catacombs там больше, чем на F7. Быстрые заходы.',
    req: m => [{ text: 'F7 пройден', ok: floorRuns(m, 'F7') > 0, have: floorRuns(m, 'F7') > 0 ? tx`пройден ${fmtN(floorRuns(m, 'F7'))} ${raz(floorRuns(m, 'F7'))}` : 'ещё не пройден' }, { text: 'Catacombs 24+ (M1), 28+ (M3)', ok: cata(m) >= 24, have: tx`у тебя ${cata(m)}` }],
    compute: dungeonCompute(['M1', 'M2', 'M3']), drops: ['FIRST_MASTER_STAR', 'RECOMBOBULATOR_3000', 'FUMING_POTATO_BOOK'],
  },
  {
    id: 'dungeon-m4-m6', title: 'Master Mode M4–M6', tag: 'Dungeons', mode: 'active',
    desc: 'Second, Third и Fourth Master Star, Spirit Wing, Shadow Fury, Giant\'s Sword, Summoning Ring. Нужна топовая экипировка и команда.',
    req: m => [{ text: 'Catacombs 30+ (M4), 34+ (M6)', ok: cata(m) >= 30, have: tx`у тебя ${cata(m)}` }, { text: 'Пройден M3', ok: floorRuns(m, 'M3') > 0, have: floorRuns(m, 'M3') > 0 ? 'да' : 'ещё не пройден' },
      { text: 'Оружие для данжей (Terminator, Hyperion/Astraea, Giant\'s Sword)', ok: hasAny(m, ['TERMINATOR', 'HYPERION', 'ASTRAEA', 'VALKYRIE', 'SCYLLA', 'GIANTS_SWORD']), soft: true, buy: ['TERMINATOR', 'HYPERION'] }],
    compute: dungeonCompute(['M4', 'M5', 'M6']), drops: ['FOURTH_MASTER_STAR', 'GIANTS_SWORD', 'SHADOW_FURY', 'SECOND_MASTER_STAR'],
  },
  {
    id: 'dungeon-m7', title: 'Master Mode M7', tag: 'Dungeons', mode: 'active',
    desc: 'Самый дорогой этаж: Dark Claymore, Necron\'s Handle, Fifth Master Star, свитки и Wither-броня.',
    req: m => [need('Catacombs', cata(m), 36), { text: 'Пройден M6', ok: floorRuns(m, 'M6') > 0, have: floorRuns(m, 'M6') > 0 ? 'да' : 'ещё не пройден' },
      { text: 'Necron/Storm/Goldor/Maxor броня', ok: hasAny(m, WITHER_SETS.map(s => `${s.base}_CHESTPLATE`)), soft: true, buy: ['POWER_WITHER_CHESTPLATE'] }],
    compute: dungeonCompute(['M7']), drops: ['DARK_CLAYMORE', 'NECRON_HANDLE', 'FIFTH_MASTER_STAR', 'IMPLOSION_SCROLL'],
  },
  ...['basic', 'hot', 'burning', 'fiery', 'infernal'].map(t => ({
    id: tx`kuudra-${t}`, title: tx`Kuudra ${KUUDRA_NAME[t]}`, tag: 'Crimson Isle', mode: 'active',
    desc: {
      basic: 'Первый тир Kuudra: Kuudra Tentacle, Crimson Essence, Bezal Shard и книги Vitality. Ступень к Hot.',
      hot: 'Kuudra Tentacle, Crimson Essence, Bezal Shard и Magma Slug Shard, иногда Wheel of Fate.',
      burning: 'Появляются Burning Kuudra Core и Mandraa, больше осколков и Wheel of Fate. Нужна броня Crimson Isle.',
      fiery: 'Heavy Pearl, большие пачки эссенции и зубов, дорогие осколки. Нужна броня Kuudra тира Fiery.',
      infernal: 'Главный денежный тир: в каждом платном сундуке 2 000 Crimson Essence и Kraken Shard, изредка Burning Kuudra Core, Tormentor и Hellstorm Wand. Нужна сыгранная команда.',
    }[t],
    req: kuudraReq(t), compute: kuudraCompute(t),
    drops: { basic: ['KUUDRA_TENTACLE', 'ESSENCE_CRIMSON', 'SHARD_BEZAL'], hot: ['KUUDRA_TENTACLE', 'WHEEL_OF_FATE', 'SHARD_BEZAL'], burning: ['BURNING_KUUDRA_CORE', 'WHEEL_OF_FATE', 'MANDRAA'], fiery: ['BURNING_KUUDRA_CORE', 'HEAVY_PEARL', 'WHEEL_OF_FATE'], infernal: ['BURNING_KUUDRA_CORE', 'TORMENTOR', 'HELLSTORM_STAFF', 'WHEEL_OF_FATE'] }[t],
  })),
  {
    id: 'mobs-zealot', title: 'Фарм Zealot в The End', tag: 'Мобы', mode: 'active',
    desc: 'Zealot в Dragon\'s Nest: Ender Pearl с каждого, а примерно один из 420 — Special Zealot с гарантированным Summoning Eye.',
    req: m => [need('Combat', skill(m, 'combat'), 12, { text: 'Combat 12+ (вход в The End)' }),
      { text: 'Оружие по площади (Juju Shortbow, Terminator, Hyperion)', ok: hasAny(m, ['JUJU_SHORTBOW', 'TERMINATOR', 'HYPERION', 'ASTRAEA', 'VALKYRIE', 'SCYLLA']), soft: true, buy: ['JUJU_SHORTBOW'] }],
    compute: mobCompute('zealot', 'Шанс Special Zealot около 1 из 420, на Summoning Eye с него Magic Find не действует, питомец Ender Dragon и Zealot-бонусы не учтены.'),
    drops: ['SUMMONING_EYE', 'ENCHANTED_ENDER_PEARL'],
  },
  {
    id: 'mobs-ghost', title: 'Фарм Ghost в Dwarven Mines', tag: 'Мобы', mode: 'active',
    desc: 'Призраки в The Mist (Dwarven Mines): редкие Sorrow, Volta, Plasma и Ghostly Boots. Почти весь доход — удача, зато много опыта Combat.',
    req: m => [need('HotM', hotm(m), 1, { text: 'Доступ в Dwarven Mines' }),
      { text: 'Оружие по площади (Hyperion, Terminator, Livid Dagger)', ok: hasAny(m, ['HYPERION', 'ASTRAEA', 'VALKYRIE', 'SCYLLA', 'TERMINATOR', 'LIVID_DAGGER']), soft: true, buy: ['LIVID_DAGGER'] }],
    compute: mobCompute('ghost', 'Призраки невидимы и бьют сильно: нужна защита и ночное зрение или скин, который их подсвечивает.'),
    drops: ['SORROW', 'VOLTA', 'PLASMA', 'GHOST_BOOTS'],
  },
  {
    id: 'mobs-automaton', title: 'Фарм Automaton в Crystal Hollows', tag: 'Мобы', mode: 'active',
    desc: 'Роботы в Precursor Remnants: Rough Sapphire с каждого и детали Precursor (Synthetic Heart, Control Switch и др.), которые нужны для Divan Drill и Ingot.',
    req: m => [need('HotM', hotm(m), 3, { text: 'HotM 3+ (вход в Crystal Hollows)' })],
    compute: mobCompute('automaton', 'Пропуск в Crystal Hollows платный, его стоимость не вычтена.'),
    drops: ['SYNTHETIC_HEART', 'CONTROL_SWITCH', 'ELECTRON_TRANSMITTER', 'FTX_3070'],
  },
// Лут боссов Slayer, сундуков Dungeons и Kuudra продают на Bazaar и аукционе: без рынка (Ironman, Stranded, Bingo) дохода с них нет, а квесты и ключи платные
].map(d => (/^(slayer|dungeon|kuudra)-/.test(d.id) ? { ...d, marketOnly: true } : d));

// ---------------- разбор методов ----------------

const SLAYER_RISKS = ['Большая часть дохода с высоких тиров — редкие дропы, то есть удача. Цифра — среднее за долгий срок.', 'Квест у Maddox платный, проваленный квест — чистый минус.'];
const slayerSteps = (boss, place, sell) => [
  tx`Возьми квест «${boss}» у Maddox (в таверне Hub или через Maddox Batphone). Тир сайт подсказывает в расчёте.`,
  tx`Иди в ${place} и бей обычных мобов, пока не появится босс.`,
  'Включи RNG-метр на самый дорогой дроп: каждый босс T3+ приближает его гарантированное выпадение.',
  sell,
];

export const COMBAT_DETAILS = {
  'slayer-zombie': { effort: 'focus', risk: 'low', xp: 'Опыт Zombie Slayer и Combat',
    steps: slayerSteps('Revenant Horror', SLAYERS.zombie.place, 'Revenant Flesh, Foul Flesh и Revenant Viscera продавай на Bazaar, редкие дропы на аукционе.'),
    risks: [...SLAYER_RISKS, 'T5 (Atoned Horror) не получает урон от способностей и сильно бьёт: нужны защита и лечение.'] },
  'slayer-spider': { effort: 'focus', risk: 'low', xp: 'Опыт Spider Slayer и Combat',
    steps: slayerSteps('Tarantula Broodfather', SLAYERS.spider.place, 'Tarantula Web, Toxic Arrow Poison и Tarantula Silk продавай на Bazaar, редкие дропы на аукционе.'), risks: SLAYER_RISKS },
  'slayer-wolf': { effort: 'focus', risk: 'low', xp: 'Опыт Wolf Slayer и Combat',
    steps: slayerSteps('Sven Packmaster', SLAYERS.wolf.place, 'Wolf Tooth и Hamster Wheel продавай на Bazaar, Overflux Capacitor и Red Claw Egg на аукционе.'),
    risks: [...SLAYER_RISKS, 'Доход низкий: метод больше ради уровней Wolf Slayer.'] },
  'slayer-enderman': { effort: 'focus', risk: 'mid', xp: 'Опыт Enderman Slayer и Combat',
    steps: [...slayerSteps('Voidgloom Seraph', SLAYERS.enderman.place, 'Null Sphere, Null Atom и книги продавай на Bazaar, Judgement Core и Pocket Espresso Machine на аукционе.').slice(0, 2),
      'Сбей щит ударами, затем наноси урон. Брошенный маяк ломай за 5 секунд, иначе умрёшь.',
      ...slayerSteps('', '', 'Null Sphere, Null Atom и книги продавай на Bazaar, Judgement Core и Pocket Espresso Machine на аукционе.').slice(2)],
    risks: [...SLAYER_RISKS, 'Без хорошего оружия и брони T4 убивает.'] },
  'slayer-blaze': { effort: 'focus', risk: 'high', xp: 'Опыт Blaze Slayer и Combat',
    steps: [...slayerSteps('Inferno Demonlord', SLAYERS.blaze.place, 'Derelict Ashe и дистилляты продавай на Bazaar, Archfiend Dice и книги на Bazaar или аукционе.').slice(0, 2),
      'Меняй настройку кинжала (Firedust, Kindlebane и др.) под цвет щита босса.',
      ...slayerSteps('', '', 'Derelict Ashe и дистилляты продавай на Bazaar, Archfiend Dice и книги на Bazaar или аукционе.').slice(2)],
    risks: [...SLAYER_RISKS, 'Самый сложный слеер: без кинжалов и брони Crimson Isle T3–T4 не пройти.', 'Броски Archfiend Dice — лотерея, их в расчёте нет.'] },
};
// Какие сундуки появляются при какой оценке — вики Dungeon_Reward_Chest: Obsidian от 270 (S), Bedrock от 300 (S+) и только на F5–F7; M7, пройденный до конца, даёт все
const DUNGEON_STEPS = (floors, chests) => [
  'Собери группу через Party Finder (/pf) под свой класс.',
  tx`Проходи ${floors} на S+ (300 очков). ${chests}`,
  'После босса посмотри все сундуки. Забрать можно один: бери тот, где вещи за вычетом цены открытия дороже. Второй открывает Dungeon Chest Key, и только если он окупает ещё и ключ.',
  'Дорогие предметы продавай на аукционе по медиане продаж, книги и Recombobulator — на Bazaar.',
];
const NO_BEDROCK = 'Obsidian Chest появляется уже с S (270 очков), Bedrock Chest на этих этажах нет.';
const DUNGEON_RISKS = ['Нужна команда: медленный заход в разы снижает доход в час.', 'Дорогие предметы редкие, цифра — среднее за много заходов.'];
for (const [id, fl, chests, extra] of [['dungeon-f1-f4', 'F1–F4', NO_BEDROCK, 'Денег мало: эти этажи нужны в основном ради опыта.'], ['dungeon-f5-f6', 'F5–F6', 'Bedrock Chest появляется только на S+, Obsidian Chest — с S (270 очков).', null],
  ['dungeon-f7', 'F7', 'Bedrock Chest появляется только на S+, остальные сундуки — за победу при любой оценке.', null],
  ['dungeon-m1-m3', 'M1–M3', NO_BEDROCK, null], ['dungeon-m4-m6', 'M4–M6', 'Obsidian Chest появляется уже с S (270 очков), Bedrock Chest — только на M5 и M6.', 'Без топовой экипировки заходы срываются.'],
  ['dungeon-m7', 'M7', 'Если пройти этаж до конца, сундуки всех видов появятся при любой оценке.', 'Нужно знать механики терминалов и Wither Lords.']]) {
  COMBAT_DETAILS[id] = { effort: 'party', risk: id === 'dungeon-m7' ? 'high' : 'mid', xp: 'Опыт Catacombs и класса', steps: DUNGEON_STEPS(fl, chests), risks: extra ? [...DUNGEON_RISKS, extra] : DUNGEON_RISKS };
}
for (const t of ['basic', 'hot', 'burning', 'fiery', 'infernal']) {
  COMBAT_DETAILS[tx`kuudra-${t}`] = { effort: 'party', risk: t === 'infernal' ? 'high' : t === 'basic' || t === 'hot' ? 'low' : 'mid', xp: 'Опыт Combat, репутация фракции',
    steps: [
      'Собери группу из четырёх через Party Finder (/pf), раздел Kuudra.',
      'Пройди заход: собери припасы, построй баллисту, добей Kuudra.',
      tx`Посмотри лут платного сундука и открывай его, если он дороже ключа или в нём есть то, что нужно самому. ${t === 'basic' ? 'Kuudra Key' : tx`${KUUDRA_NAME[t]} Kuudra Key`} продаёт Emissary своей фракции, а неоткрытый сундук 72 часа хранит Vesuvius.`,
      'Продавай зубы, эссенцию и осколки на Bazaar, броню и экипировку на аукционе.',
    ],
    risks: ['Проваленный заход — потерянное время: ключ тратится, только когда открываешь сундук.', ...(t === 'fiery' || t === 'infernal' ? ['Без брони высокого тира и сильного оружия группа не справится.'] : []), 'Дорогие предметы выпадают редко, рынок на них тонкий.'] };
}
for (const [id, place] of [['mobs-zealot', 'Dragon\'s Nest в The End'], ['mobs-ghost', 'The Mist в Dwarven Mines'], ['mobs-automaton', 'Precursor Remnants в Crystal Hollows']]) {
  COMBAT_DETAILS[id] = { effort: 'semi', risk: 'low', xp: 'Опыт Combat',
    steps: [tx`Иди в ${place}.`, 'Убивай мобов оружием по площади, двигаясь по кругу, чтобы не ждать появления новых.', 'Частые дропы продавай на Bazaar сразу, редкие — на аукционе.'],
    risks: ['Редкие дропы решают всё: за час может не выпасть ни одного.', 'Темп сильно зависит от оружия и того, сколько игроков фармят рядом.'] };
}

export { unitValue };
