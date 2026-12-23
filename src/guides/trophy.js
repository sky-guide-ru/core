// Гайд «Trophy Fish»: механика (условия, шансы, тиры, гарантия), твой Trophy Chance,
// счётчик по тирам и личный план до алмаза у всех 18 видов — от самого быстрого шага к самому долгому.
import { petLadder, petLadderSection } from './pets.js';
import { petsBlock } from './fishing-view.js';
import { PET_ITEMS } from './taming.js';
import { itemStats } from '../calc/stats.js';
import { statsView, odgerView, planView, boostsView, tierBoostsView, fishView, spotsView, factsView, rodView } from './trophy-view.js';
import { TROPHY_FISH, TIERS, TIER_RU, TROPHY_RANKS, armorIds, trophyTierCounts } from './fishing-data.js';
import { coordsText } from './trophy-view.js';
import { TROPHY_INFO, TIER_ROLL, CHARM_PER_LVL, PERK_PER_LVL, PITY, TFC_CAP, SPOTS, TFC_SOURCES, PACE, catchesPerHour, LAVA_RODS, HOT_BAIT_SPEED, PITCHIN, ROD_LINES } from './trophy-data.js';
import { fmtCoins, fmtNum } from '../advisor/lib/util.js';
import { tx } from '../../i18n/msg.js';
import PROGRESS_FACTS from '../catalog/data/progress-facts.json' with { type: 'json' };

// Trophy Fish ловится только на Crimson Isle; вход — Combat из справочника (progress-facts: island:crimson_isle)
const CRIMSON_COMBAT = Number((PROGRESS_FACTS.requires.find(r => r.to === 'island:crimson_isle')?.needs || []).map(n => /^skill:combat:(\d+)$/.exec(n)?.[1]).find(Boolean) || 0);
import { equipSection, equipNextStep } from './equipment.js';
import { isEn } from '../../i18n/lang.js';
import { nameOf as catName, noMarket } from './catalog-kit.js';

const TROPHY_PET_GOALS = [
  { key: 'tfc', kit: true, title: 'Золотые и алмазные трофеи', when: 'Trophy Chance на Crimson Isle', icon: 'GOLDEN_FISH_DIAMOND',
    path: [['SPINOSAURUS', 4]], side: [['KUUDRA', 'если уже есть: тоже Trophy Chance']], items: ['EDIBLE_SEAWEED'] },
  { key: 'slug', title: 'Slugfish', when: 'ловится через 10 секунд вместо 20', icon: 'SLUGFISH_BRONZE', path: [['SLUG', 3]], items: [] },
];
const PIECES = ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'];
const PERK_COST_STEP = 200; // уровень N перков Essence Shop стоит 200·N эссенции (вики, Essence Shops/Diamond)
const pct = (p, d = 1) => tx`${String(+(p * 100).toFixed(p < 0.01 ? 2 : d)).replace('.', ',')}%`;
const fishId = (key, tier = 'bronze') => tx`${key.toUpperCase()}_${tier.toUpperCase()}`;

// ---------- шансы тиров ----------
/**
 * Доли тиров за один улов вида с учётом Charm (уровень 0–6) и перков Essence Shop:
 * Midas Lure (Gold, 0–10) и Radiant Fisher (Diamond, 0–10) дают +2% за уровень к броску своего тира, множатся с Charm.
 */
export function tierOdds(charm = 0, { midas = 0, radiant = 0 } = {}) {
  const k = 1 + CHARM_PER_LVL * charm;
  const d = TIER_ROLL.diamond * k * (1 + PERK_PER_LVL * radiant), g = TIER_ROLL.gold * k * (1 + PERK_PER_LVL * midas), s = TIER_ROLL.silver * k;
  const exact = { diamond: d, gold: (1 - d) * g, silver: (1 - d) * (1 - g) * s };
  exact.bronze = 1 - exact.diamond - exact.gold - exact.silver;
  const atLeast = { bronze: 1, silver: 1 - exact.bronze, gold: exact.diamond + exact.gold, diamond: exact.diamond };
  return { exact, atLeast };
}

/** Сколько ещё уловов этого вида в среднем до события с шансом p, если N-й улов (всего) гарантирован. */
export function expectedCatches(p, total = 0, pityAt = null) {
  if (!pityAt) return 1 / p;
  const left = Math.max(1, pityAt - total);
  return (1 - (1 - p) ** left) / p;
}

const KIND_HINT = { accessory: 'аксессуар; из одной линейки считается старший', equipment: 'Equipment, складывается с остальным', armor: 'броня: занимает слот Hunter Armor' };
// ---------- Trophy Chance по профилю ----------
function petOf(m, type) {
  const R = ['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY', 'MYTHIC'];
  return (m.pets || []).filter(p => p.type === type).sort((a, b) => R.indexOf(b.tier) - R.indexOf(a.tier) || (b.level || 0) - (a.level || 0))[0] || null;
}

/** Вещи справочника со статом Trophy Chance, кроме удочек, Hunter Armor и зубов Odger (они считаются отдельно). */
export function catalogChance(cat) {
  const out = [];
  for (const [id, it] of Object.entries(cat?.items || {})) {
    const value = Number(it.stats?.trophy_fish_chance || it.stats?.trophy_chance || 0);
    if (!value || TFC_SOURCES.rods[id] || /_HUNTER_/.test(id)) continue;
    out.push({ id, name: catName(cat, id), value, kind: it.kind || '' });
  }
  return out.sort((a, b) => a.kind.localeCompare(b.kind) || a.value - b.value);
}

/** Экземпляр удочки игрока: если их несколько, тот, где выше Charm. */
export function rodItem(ctx, id) {
  return [...(ctx.owned?.get(id) || [])].sort((a, b) => Number(b.enchants?.charm || 0) - Number(a.enchants?.charm || 0))[0] || null;
}

/** opts.virtual — считать с удочкой rodId, даже если её нет у игрока (Vanille ловится только на Starter Lava Rod). */
export function trophyChance(m, ctx, rodId = null, opts = {}) {
  const parts = [];
  const unknown = [];
  const rods = Object.entries(TFC_SOURCES.rods).filter(([id]) => ctx.has(id) && id !== 'STARTER_LAVA_ROD');
  // rodId — посчитать с конкретной удочкой игрока (выбор в личном плане), иначе лучшая по Trophy Chance
  const rod = (rodId && (ctx.has(rodId) || opts.virtual) && TFC_SOURCES.rods[rodId] ? [rodId, TFC_SOURCES.rods[rodId]] : null)
    || rods.sort((a, b) => b[1] - a[1])[0] || (ctx.has('STARTER_LAVA_ROD') ? ['STARTER_LAVA_ROD', 5] : null);
  let charm = 0, line = false, stars = 0;
  const inst = rod ? rodItem(ctx, rod[0]) : null;
  if (rod) {
    parts.push({ label: 'Удочка', what: rod[0], value: rod[1] });
    charm = Number(inst?.enchants?.charm || 0);
    // Звёзды и леска видны в данных самой удочки
    stars = Math.min(Number(inst?.stars || 0), LAVA_RODS[rod[0]]?.stars || 0);
    const perStar = TFC_SOURCES.rodStar[rod[0]] || 0;
    if (stars && perStar) parts.push({ label: tx`Звёзды удочки (${stars})`, what: 'ESSENCE_CRIMSON', value: +(stars * perStar).toFixed(1) });
    line = (inst?.upgrades || []).some(u => u.kind === 'rod' && u.id === 'TROPHY_LINE');
    if (line) parts.push({ label: 'Trophy Line на удочке', what: 'TROPHY_LINE', value: TFC_SOURCES.trophyLine });
  }
  // Hunter Armor: берём сет, который даёт больше (по числу частей, что у тебя есть)
  let hunter = null;
  for (const [set, bonus] of Object.entries(TFC_SOURCES.hunter)) {
    const n = PIECES.filter(p => ctx.has(`${set}_${p}`)).length;
    if (n && (!hunter || bonus[n - 1] >= hunter.value)) hunter = { set, n, value: bonus[n - 1] };
  }
  if (hunter) parts.push({ label: tx`${hunter.set.replace('_HUNTER', '')[0]}${hunter.set.replace('_HUNTER', '').slice(1).toLowerCase()} Hunter Armor (${hunter.n}/4)`, what: tx`${hunter.set}_CHESTPLATE`, value: hunter.value });
  const tooth = Object.entries(TFC_SOURCES.teeth).filter(([id]) => ctx.has(id)).sort((a, b) => b[1] - a[1])[0];
  if (tooth) parts.push({ label: 'Зуб Odger', what: tooth[0], value: tooth[1] });
  const kuudra = petOf(m, 'KUUDRA');
  if (kuudra && TFC_SOURCES.kuudraPet[kuudra.tier]) parts.push({ label: tx`Питомец Kuudra (${kuudra.tier})`, what: tx`KUUDRA;${['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY', 'MYTHIC'].indexOf(kuudra.tier)}`, value: TFC_SOURCES.kuudraPet[kuudra.tier] });
  // Остальные вещи со статом берём из справочника: линейка аксессуаров (считается старший) и Equipment (слоты разные, складываются)
  const extra = catalogChance(ctx.catalog);
  const acc = extra.filter(x => x.kind === 'accessory' && !TFC_SOURCES.teeth[x.id] && ctx.has(x.id)).sort((a, b) => b.value - a.value)[0];
  if (acc) parts.push({ label: acc.name, what: acc.id, value: acc.value });
  for (const e of extra.filter(x => x.kind === 'equipment' && ctx.has(x.id))) parts.push({ label: e.name, what: e.id, value: e.value });
  if (ctx.has('HOT_BAIT')) parts.push({ label: 'Hot Bait (если в инвентаре или Bait Sack)', what: 'HOT_BAIT', value: TFC_SOURCES.hotBait });
  // Атрибут Trophy Hunter (осколки Fire Eel): +2 за уровень, 10-й уровень — 32 осколка (эпический)
  const attr = (m.extras?.attributes || []).find(a => /trophy_hunter/i.test(a.id));
  if (attr) {
    if (attr.n >= 32) parts.push({ label: 'Атрибут Trophy Hunter (10 ур.)', what: 'ATTRIBUTE_SHARD_TROPHY_HUNTER;1', value: 20 });
    else unknown.push(tx`атрибут Trophy Hunter: ${attr.n}/32 осколков Fire Eel (+2 за уровень, точный уровень по API не считаем)`);
  }
  unknown.push('Хотспот, погоду Hellstorm и зелья API не показывает');
  const total = Math.min(TFC_CAP, parts.reduce((s, p) => s + p.value, 0));
  // Перки Essence Shop: уровни лежат в player_data.perks (0–10)
  const perkLvl = id => Math.max(0, Math.min(10, Number(m.perks?.[id] || 0)));
  const midas = perkLvl('midas_lure'), radiant = perkLvl('radiant_fisher');
  return { parts, total, charm, midas, radiant, line, stars, rod: rod?.[0] || null, hunter, tooth: tooth?.[0] || null, kuudra, unknown };
}

// ---------- разбор пойманного ----------
function fishState(tf) {
  return TROPHY_FISH.map(f => {
    const tiers = Object.fromEntries(TIERS.map(t => [t, Number(tf[tx`${f.key}_${t}`] || 0)]));
    const total = Number(tf[f.key] || 0) || TIERS.reduce((s, t) => s + tiers[t], 0);
    const atLeast = Object.fromEntries(TIERS.map((t, i) => [t, TIERS.slice(i).some(x => tiers[x] > 0)]));
    return { ...f, ...TROPHY_INFO[f.key], tiers, total, atLeast };
  });
}

/** Шанс вида за улов (доля) с учётом Trophy Chance; для Golden Fish — null (идёт по времени). */
const fishP = (f, tfc) => (f.golden ? null : Math.min(1, f.base * (1 + tfc / 100)));

/**
 * Что нужно до цели goal у вида: ожидаемые уловы этого вида, затем всего уловов и часы.
 * goal: 'bronze' | 'silver' | 'gold' | 'master'
 */
function effort(f, goal, odds, tfc, opts = {}) {
  // Vanille клюёт только на Starter Lava Rod без зачарований: свой Trophy Chance, темп и шансы тиров без Charm
  if (f.key === 'vanille' && opts.vanille) return effort(f, goal, opts.vanille.odds, opts.vanille.tfc, { ...opts, vanille: null, speed: opts.vanille.speed });
  let need = 0;
  if (goal === 'bronze') need = f.atLeast.bronze ? 0 : 1;
  else if (goal === 'silver') need = f.atLeast.silver ? 0 : 1 / odds.atLeast.silver;
  else if (goal === 'gold') need = f.atLeast.gold ? 0 : expectedCatches(odds.atLeast.gold, f.total, PITY.gold);
  else {
    const parts = [];
    if (!f.tiers.bronze) parts.push(1 / odds.exact.bronze);
    if (!f.tiers.silver) parts.push(1 / odds.exact.silver);
    if (!f.tiers.gold) parts.push(expectedCatches(odds.exact.gold, f.total, PITY.gold));
    if (!f.tiers.diamond) parts.push(expectedCatches(odds.exact.diamond, f.total, PITY.diamond));
    need = parts.length ? Math.max(...parts) : 0;
  }
  if (!need) return null;
  if (f.golden) return { need, catches: null, hours: need * PACE.goldenMinutes / 60, chain: null };
  const p = fishP(f, tfc);
  let catches = need / p;
  let chain = null;
  // Цепочка Obfuscated: каждая попытка съедает наживку предыдущего звена
  if (f.key === 'obfuscated_fish_2' || f.key === 'obfuscated_fish_3') {
    const p1 = fishP({ base: TROPHY_INFO.obfuscated_fish_1.base }, tfc);
    const p2 = fishP({ base: TROPHY_INFO.obfuscated_fish_2.base }, tfc);
    const obf2 = f.key === 'obfuscated_fish_3' ? catches : 0;
    const obf1 = f.key === 'obfuscated_fish_3' ? obf2 / p2 : catches;
    const corrupted = obf1 / p1;
    chain = { obf2: Math.ceil(obf2), obf1: Math.ceil(obf1), corrupted: Math.ceil(corrupted) };
    catches = obf2 + obf1 + corrupted;
  }
  const speed = opts.speed ?? PACE.defaultSpeed;
  const rate = catchesPerHour(speed, f.slow ? (opts.slugPet ? PACE.slugPetWait : PACE.slugWait) : 0);
  return { need, catches, hours: catches / rate, chain };
}

const hoursText = h => (h < 1 ? tx`~${Math.max(5, Math.round(h * 60 / 5) * 5)} мин` : h < 10 ? tx`~${h.toFixed(1).replace('.', ',')} ч` : tx`~${fmtNum(Math.round(h))} ч`);
// Буквы тиров в легенде: Б С З А по-русски, B S G D (Bronze, Silver, Gold, Diamond) — в английской версии
const TIER_EN_LETTER = { bronze: 'B', silver: 'S', gold: 'G', diamond: 'D' };
const tierLetter = t => (isEn() ? TIER_EN_LETTER[t] : TIER_RU[t][0].toUpperCase());
const tiersText = f => TIERS.map(t => `${tierLetter(t)}${f.tiers[t] ? '✓' : '·'}`).join(' ');

export const GOALS = [
  { goal: 'bronze', rank: null, title: 'Новые виды', why: 'каждый новый вид — шаг к Novice и обязательное условие всех рангов' },
  { goal: 'silver', rank: 1, title: 'Adept: серебро у всех 18', why: 'Silver Hunter Armor, Odger’s Silver Tooth, Silver Trophy Fishing Sack и Lord Jawbus' },
  { goal: 'gold', rank: 2, title: 'Expert: золото у всех 18', why: 'Gold Hunter Armor и Odger’s Gold Tooth' },
  { goal: 'master', rank: 3, title: 'Master: все 4 тира у всех 18', why: 'Diamond Hunter Armor, Odger’s Diamond Tooth и Diamond the Fish' },
];

/** Личный план: шаги по целям, внутри цели — от быстрого к долгому. */
export function trophyPlan(fish, tfcInfo, opts = {}) {
  const odds = tierOdds(tfcInfo.charm, tfcInfo);
  const steps = [];
  for (const g of GOALS) {
    const list = fish.map(f => ({ f, e: effort(f, g.goal, odds, tfcInfo.total, opts) })).filter(x => x.e);
    list.sort((a, b) => a.e.hours - b.e.hours);
    for (const { f, e } of list) steps.push({ goal: g.goal, goalTitle: g.title, key: f.key, name: f.name, spot: f.spot, ...e, fish: f });
  }
  return { steps, odds, totals: Object.fromEntries(GOALS.map(g => [g.goal, goalHours(steps.filter(s => s.goal === g.goal))])) };
}

/**
 * Часы до цели целиком: виды одной точки ловятся одновременно (берём самый долгий), точки идут по очереди,
 * а то, что клюёт в любой лаве (и Golden Fish), ловится попутно и добавляет время, только если дольше всех точек вместе.
 */
export function goalHours(steps) {
  const by = new Map();
  for (const s of steps) by.set(s.fish?.group || 'any', Math.max(by.get(s.fish?.group || 'any') || 0, s.hours));
  const any = by.get('any') || 0;
  by.delete('any');
  return Math.max(any, [...by.values()].reduce((a, b) => a + b, 0));
}

/** С чем ловится Vanille: Starter Lava Rod (свой или купленный у Odger) без Charm, остальной Trophy Chance тот же. */
export function vanilleSetup(m, ctx) {
  const tfc = trophyChance(m, ctx, 'STARTER_LAVA_ROD', { virtual: true });
  return { tfc: tfc.total, speed: lavaFishingSpeed(ctx, tfc).speed, odds: tierOdds(0, tfc) };
}

/** Планы по каждой лавовой удочке игрока, от самой быстрой до Master (при равенстве — по сумме целей). */
export function rodChoices(m, ctx, fish, opts = {}) {
  const sum = t => Object.values(t).reduce((a, b) => a + b, 0);
  return Object.keys(TFC_SOURCES.rods).filter(id => ctx.has(id)).map(id => {
    const tfc = trophyChance(m, ctx, id);
    const pace = lavaFishingSpeed(ctx, tfc);
    const plan = trophyPlan(fish, tfc, { ...opts, speed: pace.speed });
    return { id, tfc, pace, plan };
  }).sort((a, b) => (a.plan.totals.master - b.plan.totals.master) || (sum(a.plan.totals) - sum(b.plan.totals)));
}

/** Fishing Speed игрока по описаниям его лавовой удочки и частей Hunter Armor; питомец, наживка и зелья по API не видны. */
export function lavaFishingSpeed(ctx, tfc) {
  const of = id => Math.max(0, ...(ctx.owned?.get(id) || []).map(it => Number(itemStats(it.lore).world.fishing_speed || 0)));
  if (!tfc.rod) return { speed: PACE.defaultSpeed, known: false };
  // Нет удочки на руках (Starter Lava Rod для Vanille ещё не куплен) — берём её Fishing Speed без улучшений
  let speed = of(tfc.rod) || LAVA_RODS[tfc.rod]?.speed || 0;
  if (ctx.has?.('HOT_BAIT')) speed += HOT_BAIT_SPEED;
  if (tfc.hunter) for (const p of PIECES) speed += of(`${tfc.hunter.set}_${p}`);
  return speed > 0 ? { speed: Math.round(speed), known: true } : { speed: PACE.defaultSpeed, known: false };
}

/**
 * Улучшения лавовой удочки rod (элемент rodChoices): наживка, Charm, леска, reforge, звёзды, следующая удочка.
 * saved — на сколько часов сократится план до Master, если добавить только это улучшение.
 * Порядок: сначала то, что можно взять уже сейчас (от дешёвого), потом закрытое требованиями, в конце — что уже стоит.
 */
export function rodUpgrades(m, ctx, fish, rod, { lvl = 0, slugPet = false, vanille = null } = {}) {
  const inst = rodItem(ctx, rod.id);
  const info = LAVA_RODS[rod.id] || {};
  const base = rod.plan.totals.master;
  const price = id => (noMarket(ctx) ? null : Number(ctx.price?.(id) || 0) || null); // без рынка цен покупки нет
  const skill = k => Number(m.skills?.[k]?.level || 0);
  // all — улучшение не привязано к удочке (наживка): ускоряет и Vanille на Starter Lava Rod
  const sim = ({ tfc = 0, speed = 0, charm = rod.tfc.charm, all = false }) => {
    const van = all && vanille ? { ...vanille, tfc: Math.min(TFC_CAP, vanille.tfc + tfc), speed: vanille.speed + speed } : vanille;
    const t = trophyPlan(fish, { ...rod.tfc, total: Math.min(TFC_CAP, rod.tfc.total + tfc), charm }, { slugPet, vanille: van, speed: rod.pace.speed + speed }).totals.master;
    return Math.max(0, base - t);
  };
  const out = [];
  const add = u => out.push({ ...u, saved: u.have ? 0 : sim(u.sim || {}) });

  const hot = price('HOT_BAIT');
  add({ key: 'bait', id: 'HOT_BAIT', name: 'Hot Bait', have: ctx.has('HOT_BAIT'), sim: { tfc: TFC_SOURCES.hotBait, speed: HOT_BAIT_SPEED, all: true },
    gives: tx`+${TFC_SOURCES.hotBait} Trophy Chance, +${HOT_BAIT_SPEED} Fishing Speed`, price: hot, unit: 'за штуку', req: null,
    // наживка — в инвентаре или Bait Sack (вики Hot_Bait)
    text: noMarket(ctx) ? 'Наживка в инвентаре или Bait Sack, тратится по одной за улов. Крафт: Magmafish + Blaze Ashes = 16 штук.' : 'Наживка в инвентаре или Bait Sack, тратится по одной за улов. Bazaar или крафт: Magmafish + Blaze Ashes = 16 штук.' });

  const charm = rod.tfc.charm;
  if (rod.id !== 'STARTER_LAVA_ROD') add({ key: 'charm', id: 'ENCHANTED_BOOK', name: charm ? tx`Charm ${charm} → V` : 'Charm V', have: charm >= 5, haveText: charm >= 6 ? 'Charm VI' : 'Charm V', sim: { charm: 5 },
    gives: '+10% к шансу серебра, золота и алмаза', price: price('ENCHANTMENT_CHARM_5'), req: 'Enchanting 25', locked: skill('enchanting') >= 25 ? null : 'с Enchanting 25',
    text: noMarket(ctx) ? 'Книги Charm I–V выпадают при рыбалке, на Anvil две одинаковые дают уровень выше. Charm VI (+12%) — Chain of the End Times.' : 'Книга Charm V на Bazaar. Charm VI (+12%) — Chain of the End Times.' });

  const otherLine = (inst?.upgrades || []).find(u => u.kind === 'rod' && ROD_LINES.includes(u.id) && u.id !== 'TROPHY_LINE');
  add({ key: 'line', id: 'TROPHY_LINE', name: 'Trophy Line', have: rod.tfc.line, haveText: 'стоит', sim: { tfc: TFC_SOURCES.trophyLine },
    gives: tx`+${TFC_SOURCES.trophyLine} Trophy Chance`, price: price('TROPHY_LINE'), req: 'Fishing 20', locked: lvl >= 20 ? null : 'с Fishing 20',
    text: tx`Леска: ставит Roddy в Backwater Bayou. Крафт: 6 Gold Lotus, коллекция Lotus IX.${otherLine ? tx` Заменит ${ctx.name(otherLine.id)}.` : ''}` });

  const pitchSpeed = PITCHIN.speed[inst?.rarity] || 0;
  const stone = price(PITCHIN.stone);
  if (inst && pitchSpeed) add({ key: 'reforge', id: PITCHIN.stone, name: "Reforge Pitchin'", have: inst.reforge === PITCHIN.reforge, haveText: 'стоит', sim: { speed: pitchSpeed },
    gives: tx`+${pitchSpeed} Fishing Speed`, price: stone ? stone + PITCHIN.apply : null, req: tx`Mining ${PITCHIN.mining}`, locked: skill('mining') >= PITCHIN.mining ? null : tx`с Mining ${PITCHIN.mining}`,
    text: noMarket(ctx) ? "Камень Pitchin' Koi (дроп Lava Leech) и 100 000 монет за установку у Anvil или The Hex." : "Камень Pitchin' Koi (Bazaar или Lava Leech) и 100 000 монет за установку у Anvil или The Hex." });

  const perStar = TFC_SOURCES.rodStar[rod.id] || 0, stars = rod.tfc.stars || 0;
  if (perStar && info.stars) add({ key: 'stars', id: rod.id, name: tx`Звёзды удочки ${stars}/${info.stars}`, have: stars >= info.stars, haveText: 'все', sim: { tfc: (info.stars - stars) * perStar },
    gives: tx`+${String(perStar).replace('.', ',')} Trophy Chance за звезду`, price: null, req: null,
    text: tx`Звёзды за Crimson Essence и Magmafish. Все ${info.stars} дают +${String(+(info.stars * perStar).toFixed(1)).replace('.', ',')} Trophy Chance.` });

  const nextId = info.next, nx = nextId ? LAVA_RODS[nextId] : null;
  if (nx && !ctx.has(nextId)) {
    const dTfc = TFC_SOURCES.rods[nextId] - TFC_SOURCES.rods[rod.id], dSpeed = nx.speed - (info.speed || 0);
    const ways = nx.craft.map(parts => ({ parts, cost: parts.every(([id]) => price(id)) ? parts.reduce((s, [id, n]) => s + price(id) * n, 0) : null }));
    const buy = price(nextId);
    const costs = [buy, ...ways.map(w => w.cost)].filter(Boolean);
    const craftText = ways.map(w => tx`${w.parts.map(([id, n]) => tx`${n} ${ctx.name(id)}`).join(' + ')}${w.cost ? tx` (${fmtCoins(w.cost)})` : ''}`).join(' или ');
    add({ key: 'next', id: nextId, name: ctx.name(nextId), have: false, sim: { tfc: dTfc, speed: dSpeed },
      gives: tx`+${dTfc} Trophy Chance, +${dSpeed} Fishing Speed`, price: costs.length ? Math.min(...costs) : null, from: costs.length > 1,
      req: tx`Fishing ${nx.lvl}`, locked: lvl >= nx.lvl ? null : tx`с Fishing ${nx.lvl}`,
      text: tx`Крафт из ${nx.fresh ? 'палок' : tx`своей ${ctx.name(rod.id)}`}: ${craftText}, коллекция ${nx.coll}.${buy ? tx` Готовая на Auction House: ${fmtCoins(buy)}.` : ''}` });
  }

  // Грузило и крючок: коротко, что годится под трофеи; полный список деталей — в гайде Fishing
  const partOn = slot => (inst?.upgrades || []).find(u => u.kind === 'rod' && new RegExp(`_${slot}$`).test(u.id))?.id || null;
  const sinker = partOn('SINKER'), hook = partOn('HOOK');
  out.push({ key: 'sinker', id: 'HOTSPOT_SINKER', name: 'Грузило: Hotspot Sinker', have: sinker === 'HOTSPOT_SINKER', haveText: 'стоит', saved: 0, part: true,
    gives: 'в лавовом Хотспоте +10 Trophy Chance вместо +5', price: price('HOTSPOT_SINKER'), req: 'Fishing 20', locked: lvl >= 20 ? null : 'с Fishing 20',
    text: tx`Удваивает бонусы Хотспота, вне его ничего не даёт. Без Хотспотов хватит Stingy Sinker: 10% шанс не потратить наживку.${sinker && sinker !== 'HOTSPOT_SINKER' ? tx` Сейчас стоит ${ctx.name(sinker)}.` : ''}`,
    link: { guide: 'fishing', label: 'Все детали удочки — в гайде Fishing' } });
  out.push({ key: 'hook', id: hook || 'COMMON_HOOK', name: 'Крючок: любой, кроме Treasure Hook', have: !!hook && hook !== 'TREASURE_HOOK', haveText: hook ? ctx.name(hook) : null, saved: 0, part: true,
    warn: hook === 'TREASURE_HOOK' ? 'сними' : null, gives: 'на трофеи не влияет', price: null, req: null, free: true,
    text: tx`Крючки меняют только Sea Creatures. Treasure Hook ставить нельзя: с ним Trophy Chance не действует.${hook === 'TREASURE_HOOK' ? ' Сейчас стоит именно он.' : ''}` });

  // Vanille: нужна отдельная чистая Starter Lava Rod
  const vanilleLeft = fish.find(f => f.key === 'vanille' && TIERS.some(t => !f.tiers[t]));
  if (vanilleLeft && rod.id !== 'STARTER_LAVA_ROD') {
    const starter = ctx.owned?.get('STARTER_LAVA_ROD') || [];
    const clean = starter.some(it => !Object.keys(it.enchants || {}).length);
    out.push({ key: 'vanille', id: 'STARTER_LAVA_ROD', name: 'Starter Lava Rod для Vanille', have: clean, haveText: 'есть', saved: 0, gives: 'ловит Vanille', price: clean ? null : 10_000, req: 'Fishing 10', side: true,
      text: tx`Vanille клюёт только на Starter Lava Rod без зачарований. ${starter.length && !clean ? 'На твоей есть зачарования: купи вторую у Odger.' : clean ? 'Не зачаровывай её.' : 'Продаёт Odger на Blazing Volcano.'}` });
  }

  const rank = u => (u.warn ? -1 : u.have ? 4 : u.side ? 3 : u.part ? 2 : u.locked ? 1 : 0);
  return out.sort((a, b) => rank(a) - rank(b) || (a.price ?? Infinity) - (b.price ?? Infinity));
}

// ---------- сам гайд ----------
export default {
  id: 'trophy', title: 'Trophy Fish', icon: 'GOLDEN_FISH_DIAMOND', group: 'fishing',
  build(m, ctx) {
    const f = m.fishing || {};
    const tf = f.trophyFish || {};
    const counts = f.trophyTiers || trophyTierCounts(tf);
    // координаты мест ловли — из справочника (точки лавы в зонах вида, гейзеры с вики)
    const fish = fishState(tf).map(x => ({ ...x, coords: ctx.catalog?.sources?.[`fishing:${fishId(x.key)}`]?.coords || [], map: ctx.catalog?.maps?.crimson_isle ? 'crimson_isle' : null }));
    const tfc = trophyChance(m, ctx);
    const slugPet = !!petOf(m, 'SLUG');
    // План считается для каждой лавовой удочки игрока; по умолчанию та, с которой Master ближе всего
    const vanille = vanilleSetup(m, ctx);
    const rodPlans = rodChoices(m, ctx, fish, { slugPet, vanille });
    const chosen = rodPlans[0] || null;
    const tfcPlan = chosen?.tfc || tfc;
    const pace = chosen?.pace || lavaFishingSpeed(ctx, tfc);
    const { steps, odds, totals } = chosen?.plan || trophyPlan(fish, tfc, { slugPet, vanille, speed: pace.speed });
    const lvl = m.skills?.fishing?.level || 0;
    const name = id => ctx.name(id);
    const price = id => (noMarket(ctx) ? 0 : ctx.price(id));
    const rewards = Array.isArray(tf.rewards) ? tf.rewards.map(Number) : null;
    const rankHave = r => (r.need === 'diamond' ? fish.filter(x => TIERS.every(t => x.tiers[t] > 0)).length : fish.filter(x => x.atLeast[r.need]).length);
    const ranks = TROPHY_RANKS.map(r => ({ ...r, have: rankHave(r), ready: rankHave(r) >= r.count, claimed: rewards ? rewards.includes(r.n) : null }));
    const missing = fish.filter(x => !x.atLeast.bronze);

    // ---------- что делать дальше ----------
    const next = [];
    const novice = ranks[0];
    const ownsReward = (armor, tooth) => PIECES.some(p => ctx.has(`${armor}_${p}`)) || ctx.has(tooth);
    if (novice.ready && (novice.claimed === false || (novice.claimed == null && !ownsReward('BRONZE_HUNTER', 'ODGERS_BRONZE_TOOTH')))) {
      next.push({ title: 'Забери у Odger награды Novice Trophy Fisher', why: tx`Условие выполнено (${novice.have}/15 видов), а Bronze Hunter Armor и Odger’s Bronze Tooth в профиле не видно. Это бесплатные +5 Trophy Chance за сет и +1 за зуб, плюс Bronze Trophy Fishing Sack.`, priority: 96, item: 'BRONZE_HUNTER_CHESTPLATE' });
    }
    for (const r of ranks.slice(1)) if (r.ready && r.claimed !== true) next.push({ title: tx`Забери награду «${r.name}» у Odger`, why: tx`Условие выполнено (${r.have}/${r.count}). ${r.reward}.`, priority: 95 });
    // Новые виды: два самых быстрых — отдельными шагами, остальные одним, чтобы план не состоял из одних «Поймай»
    const missingSorted = missing.map(x => ({ x, h: effort(x, 'bronze', odds, tfc.total, { slugPet, vanille, speed: pace.speed })?.hours || 0 })).sort((a, b) => a.h - b.h).map(o => o.x);
    if (missingSorted.length > 2) {
      const rest = missingSorted.slice(2);
      next.push({ title: tx`Ещё ${rest.length} ${rest.length < 5 ? 'новых вида' : 'новых видов'}: ${rest.slice(0, 3).map(x => x.name).join(', ')}${rest.length > 3 ? '…' : ''}`, why: tx`Где: ${rest.slice(0, 4).map(x => tx`${x.name} — ${x.spot}`).join('; ')}. Все условия — в блоке «Все 18 видов».`, priority: 85, item: fishId(rest[0].key) });
    }
    for (const x of missingSorted.slice(0, 2)) {
      const e = effort(x, 'bronze', odds, tfc.total, { slugPet, vanille, speed: pace.speed });
      next.push({
        title: tx`Поймай ${x.name} — этого вида у тебя ещё нет`,
        why: tx`${x.cond}${e?.chain ? tx` В среднем это ~${fmtNum(e.chain.obf2 || 0)} Obfuscated 2 как наживки (их самих ~${fmtNum(e.chain.obf1)} уловов на Obfuscated 1).` : e ? tx` В среднем ~${fmtNum(Math.ceil(e.catches))} уловов (${hoursText(e.hours)}).` : ''}`,
        priority: 90 - (e?.hours || 0) / 100, item: fishId(x.key),
      });
    }
    const silverLeft = steps.filter(s => s.goal === 'silver');
    if (silverLeft.length) next.push({ title: tx`Adept: серебро ещё у ${silverLeft.length} ${silverLeft.length === 1 ? 'вида' : 'видов'}`, why: tx`Быстрее всего: ${silverLeft.slice(0, 4).map(s => tx`${s.name} (${s.spot})`).join(', ')}. Награда открывает Lord Jawbus.`, priority: 80 });
    // Hellfire Rod — только если по карману (до половины свободных монет), иначе это не «следующий шаг»
    const hellfire = price('HELLFIRE_ROD'), liquid = Number(ctx.adv?.liquid || 0);
    if (tfc.rod === 'INFERNO_ROD' && lvl >= 35 && (!hellfire || !liquid || hellfire <= liquid * 0.5)) next.push({ title: 'Hellfire Rod: +25 Trophy Chance вместо +20', why: tx`Каждый +1 к стату — это +1% ко всем видам сразу (кроме Golden Fish).${hellfire ? tx` Сейчас от ${fmtCoins(hellfire)}.` : ''}`, priority: 60, item: 'HELLFIRE_ROD' });
    const linePrice = price('TROPHY_LINE');
    if (tfcPlan.rod && !tfcPlan.line && lvl >= 20 && fish.some(x => !x.tiers.diamond) && (!linePrice || !liquid || linePrice <= liquid * 0.5)) next.push({ title: tx`Trophy Line на ${name(tfcPlan.rod)}: +5 Trophy Chance`, why: tx`Леска ставится у Roddy в Backwater Bayou.${linePrice ? tx` Сейчас от ${fmtCoins(linePrice)}.` : ''} Все улучшения удочки с ценами — в блоке «Удочка: что улучшить».`, priority: 52, item: 'TROPHY_LINE' });
    if (!ctx.has('HOT_BAIT') && fish.some(x => !x.tiers.diamond)) next.push({ title: 'Hot Bait: +5 Trophy Chance', why: tx`Дешёвый плюс ко всем видам и +15 Fishing Speed, тратится по одной за улов.${price('HOT_BAIT') ? tx` Около ${fmtCoins(price('HOT_BAIT'))} за штуку.` : ''}`, priority: 50, item: 'HOT_BAIT' });
    if (tfc.charm < 5) next.push({ title: tx`Charm ${tfc.charm ? tx`${tfc.charm} → V` : 'V'} на лавовую удочку`, why: noMarket(ctx) ? 'Charm поднимает шанс серебра, золота и алмаза на 2% за уровень (Charm V: алмаз 0,2% → 0,22%). Charm VI — из Chain of the End Times.' : 'Charm поднимает шанс серебра, золота и алмаза на 2% за уровень (Charm V: алмаз 0,2% → 0,22%). Книги на Bazaar; Charm VI — из Chain of the End Times.', priority: 55 });
    // Radiant Fisher — перк рыбалки, но продаётся за Diamond Essence у Gemma в Crystal Hollows: советуем, только когда эссенции хватает на следующий уровень
    const diamondEss = Number(m.essence?.DIAMOND || 0), radNext = PERK_COST_STEP * (tfc.radiant + 1);
    const radLeft = PERK_COST_STEP * (55 - (tfc.radiant * (tfc.radiant + 1)) / 2);
    if (tfc.radiant < 10 && diamondEss >= radNext && fish.some(x => !x.tiers.diamond)) next.push({ title: tx`Radiant Fisher ${tfc.radiant} → ${tfc.radiant + 1}: перк для Trophy Fish`, why: tx`Продаётся у Gemma в Crystal Nucleus (Crystal Hollows), но работает на рыбалке: +2% к шансу алмазного трофея за уровень, до +20% на X. Следующий уровень стоит ${fmtNum(radNext)} Diamond Essence, у тебя ${fmtNum(diamondEss)}; до X нужно ещё ${fmtNum(radLeft)}.`, priority: 58, item: 'ESSENCE_DIAMOND' });
    if (!slugPet && fish.find(x => x.key === 'slugfish' && !x.tiers.diamond)) next.push({ title: 'Питомец Slug ускоряет Slugfish вдвое', why: 'С ним Slugfish ловится уже через 10 секунд после заброса, а не через 20.', priority: 40 });
    next.sort((a, b) => b.priority - a.priority);

    // ---------- секции (rows/text — для SEO, view — блоки сайта) ----------
    const sections = [];
    const total = Number(tf.total_caught || 0) || fish.reduce((s, x) => s + x.total, 0);
    const fishB = fish.map(x => ({ ...x, best: [...TIERS].reverse().find(t => x.tiers[t]) || null }));

    sections.push({
      kind: 'table', title: 'Trophy Fish в цифрах', news: 'stats',
      note: '«Этот или выше» — как считает Odger для Novice, Adept и Expert. «Именно этот тир» нужен для Master.',
      columns: ['Тир', 'Именно этот тир', 'Этот или выше', 'Чего не хватает'],
      rows: TIERS.map(t => [
        { text: TIER_RU[t][0].toUpperCase() + TIER_RU[t].slice(1), item: fishId('golden_fish', t) },
        { text: `${counts.tiers[t].exact}/18`, tone: counts.tiers[t].exact >= 18 ? 'good' : undefined },
        { text: `${counts.tiers[t].atLeast}/18`, tone: counts.tiers[t].atLeast >= 18 ? 'good' : undefined },
        fish.filter(x => !x.tiers[t]).map(x => x.name).join(', ') || { text: 'всё собрано', tone: 'good' },
      ]),
      view: { ...statsView(ctx, { counts, tfc, total }), note: null },
    });

    sections.push({
      kind: 'table', title: 'Награды Odger: что принести', news: 'odger',
      note: rewards ? undefined : 'API не показал, какие награды уже забраны: «готово» значит, что условие выполнено. Потерянные части Hunter Armor продаются в Lost Rewards Shop у Odger (Diamond — 2,5M за часть).',
      columns: ['Ранг', 'Условие', 'Сейчас', 'Награда'],
      rows: ranks.map(r => [
        { text: r.name, item: tx`${r.armor}_CHESTPLATE` },
        r.need === 'bronze' ? '15 видов на бронзу или выше' : r.need === 'diamond' ? 'все 4 тира у всех 18' : tx`${TIER_RU[r.need]} или выше у всех 18`,
        { text: `${r.have}/${r.count}`, tone: r.ready ? 'good' : undefined },
        r.reward,
      ]),
      view: { ...odgerView(fishB, ranks, counts, !!rewards), note: rewards ? 'Odger — на вершине Blazing Volcano.' : 'Odger — на вершине Blazing Volcano. API не показывает, забрана ли награда: «выполнено» — условие готово. Потерянные части Hunter Armor — в Lost Rewards Shop у Odger.' },
    });

    // Личный план
    const goalOf = Object.fromEntries(GOALS.map(g => [g.goal, g]));
    const planRows = steps.map(s => [
      goalOf[s.goal].title,
      { text: s.name, item: fishId(s.key, s.goal === 'master' ? 'diamond' : s.goal === 'gold' ? 'gold' : s.goal === 'silver' ? 'silver' : 'bronze') },
      s.spot,
      tiersText(s.fish),
      s.chain ? tx`~${fmtNum(Math.ceil(s.need))} шт. = ~${fmtNum(s.chain.corrupted)} Corrupted Bait → ${fmtNum(s.chain.obf1)} Obf 1${s.chain.obf2 ? tx` → ${fmtNum(s.chain.obf2)} Obf 2` : ''}` : tx`~${fmtNum(Math.ceil(s.need))}`,
      s.catches ? tx`~${fmtNum(Math.ceil(s.catches))}` : '—',
      { text: hoursText(s.hours), tone: s.hours > 50 ? 'warn' : undefined },
    ]);
    if (steps.length) sections.push({
      kind: 'table', title: 'Личный план до алмаза: от быстрого к долгому', news: 'plan',
      note: tx`Цели идут по порядку наград Odger, внутри цели — от самого быстрого вида. «Уловов этого вида» уже учитывает гарантию на 100/600. Время считается по Fishing Speed ${pace.speed}${pace.known ? tx` с ${name(tfcPlan.rod)} и Hunter Armor` : ' (удочка не найдена, взято среднее)'}: ~${fmtNum(Math.round(catchesPerHour(pace.speed)))} уловов в час. Питомец, наживка и зелья ускоряют ещё, по API их не видно. Виды одной точки ловятся вместе, поэтому итог цели меньше суммы строк.`,
      columns: ['Цель', 'Рыба', 'Где', 'Сейчас', 'Уловов этого вида', 'Всего уловов', 'Время'],
      rows: planRows,
      view: rodPlans.length > 1
        ? { type: 'switch', label: 'Удочка', note: 'Выбери лавовую удочку: время пересчитается по её Trophy Chance и Fishing Speed. Первой стоит та, с которой Master ближе всего.',
          options: rodPlans.map(r => ({ key: r.id, icon: r.id, label: name(r.id), sub: tx`Trophy Chance ${fmtNum(r.tfc.total)} · Fishing Speed ${r.pace.speed}`, view: planView(r.plan.steps, GOALS, hoursText, { totals: r.plan.totals, pace: r.pace, rod: name(r.id) }) })) }
        : planView(steps, GOALS, hoursText, { totals, pace, rod: tfcPlan.rod ? name(tfcPlan.rod) : null }),
    });

    // Улучшения удочки, с которой считается план: что стоит, что добавить и сколько часов до Master это снимет
    if (chosen) {
      const ups = rodUpgrades(m, ctx, fish, chosen, { lvl, slugPet, vanille });
      const rodName = name(chosen.id);
      sections.push({
        kind: 'table', title: 'Удочка: что улучшить', news: 'rod',
        note: tx`Считается для ${rodName}: с ней Master ближе всего. «Быстрее» — на сколько сократится личный план до Master, если добавить только это улучшение.`,
        columns: ['Улучшение', 'Даёт', 'Цена', 'Нужно', 'У тебя'],
        rows: ups.map(u => [{ text: u.name, item: u.id }, u.gives, u.price ? fmtCoins(u.price) : '—', u.req || '—', { text: u.have ? 'есть' : u.locked ? u.locked : 'нет', tone: u.have ? 'good' : 'muted' }]),
        view: rodView(ups, { rod: chosen.id, rodName, tfc: chosen.tfc, pace: chosen.pace, master: chosen.plan.totals.master, hoursText, fmtCoins }),
      });
    }

    const boostExtra = [
      ['HELLFIRE_ROD', 'Hellfire Rod', '+25', tfc.rod === 'HELLFIRE_ROD', 'вместо Inferno Rod (+20)'],
      ['DIAMOND_HUNTER_CHESTPLATE', 'Hunter Armor', 'до +30', tfc.hunter?.n === 4 && tfc.hunter.set === 'DIAMOND_HUNTER', 'за 4 части: Bronze 5 · Silver 10 · Gold 20 · Diamond 30, награды Odger'],
      ['ODGERS_DIAMOND_TOOTH', 'Зуб Odger', 'до +4', tfc.tooth === 'ODGERS_DIAMOND_TOOTH', 'Bronze 1 · Silver 2 · Gold 3 · Diamond 4'],
      ['KUUDRA;3', 'Питомец Kuudra', '+20', ['EPIC', 'LEGENDARY'].includes(tfc.kuudra?.tier), 'Epic или Legendary'],
      ['ATTRIBUTE_SHARD_TROPHY_HUNTER;1', 'Атрибут Trophy Hunter', '+20', false, '10-й уровень, осколки Fire Eel'],
      ['TROPHY_LINE', 'Trophy Line', '+5', false, 'леска, ставит Roddy в Backwater Bayou'],
      ['HOT_BAIT', 'Hot Bait', '+5', ctx.has('HOT_BAIT'), 'наживка в инвентаре или Bait Sack'],
      ['HOTSPOT_SINKER', 'Лавовый Хотспот', '+5…+10', null, 'стат Хотспота; с Hotspot Sinker ещё +5'],
      ...(() => {
        const list = catalogChance(ctx.catalog).filter(x => !TFC_SOURCES.teeth[x.id]);
        const acc = list.filter(x => x.kind === 'accessory');
        const top = acc[acc.length - 1];
        return [
          ...(top ? [[top.id, top.name, tx`до +${fmtNum(top.value)}`, ctx.has(top.id), tx`${KIND_HINT.accessory}: ${acc.map(x => tx`${x.name} ${fmtNum(x.value)}`).join(' · ')}`]] : []),
          ...list.filter(x => x.kind !== 'accessory').map(x => [x.id, x.name, tx`+${fmtNum(x.value)}`, ctx.has(x.id), KIND_HINT[x.kind] || '']),
        ];
      })(),
      ['FROGGLES_DIAMOND', 'Froggles в Wormhole', 'до +7,5', null, 'Silver 2,5 · Golden 5 · Diamond 7,5, только пока ловишь в Wormhole'],
      ['SPINOSAURUS;4', 'Питомец Spinosaurus', '+5', !!petOf(m, 'SPINOSAURUS'), 'в погоду на острове бонус в полтора раза больше'],
      ['HELLSTORM', 'Погода Hellstorm', '+5', null, 'пока на Crimson Isle идёт Hellstorm'],
    ].filter(([id]) => !tfc.parts.some(p => p.what === id));
    sections.push({
      kind: 'table', title: tx`Твой Trophy Chance: ~${fmtNum(tfc.total)}`, news: 'tfc',
      note: tx`Стат умножает шанс каждого вида: итог = база × (1 + стат/100), предел ${TFC_CAP} (×2,5). Golden Fish он не касается. Посчитано по тому, что видно в профиле; ${tfc.unknown.join('; ')}.`,
      columns: ['Источник', 'Trophy Chance', 'У тебя'],
      rows: [
        ...tfc.parts.map(p => [{ text: p.label, item: p.what }, tx`+${fmtNum(p.value)}`, { text: 'есть', tone: 'good' }]),
        ...boostExtra.map(([id, label, v, have, hint]) => [{ text: tx`${label} (${hint})`, item: id }, v, have ? { text: 'есть', tone: 'good' } : have === null ? { text: 'не видно', tone: 'muted' } : { text: 'нет', tone: 'muted' }]),
      ],
      view: { ...boostsView(tfc, boostExtra, ctx.catalog), note: tx`Итог шанса вида = база × (1 + стат/100), предел ${TFC_CAP}. Golden Fish стат не касается. Не видно в профиле: ${tfc.unknown.join('; ')}.` },
    });

    sections.push({
      kind: 'table', title: 'Все 18 видов: где, как и с каким шансом', news: 'fish',
      note: tx`«Твой шанс» — за один улов при выполненном условии, с твоим Trophy Chance ~${fmtNum(tfc.total)}. Гарантия: 100-й улов вида — золото, 600-й — алмаз, если этого тира ещё не было. Время суток и погода на трофеи не влияют.`,
      columns: ['Рыба', 'Условие', 'База', 'Твой шанс', 'Тиры', 'Поймано', 'До гарантии золота / алмаза', 'Разделка (Magmafish)'],
      rows: fish.map(x => {
        const p = fishP(x, x.key === 'vanille' ? vanille.tfc : tfc.total);
        const left = (t, at) => (x.tiers[t] ? '✓' : x.total >= at ? 'скоро' : fmtNum(at - x.total));
        const xyz = x.coords.length ? tx`Координаты: ${coordsText(x.coords)}.` : '';
        return [
          { text: x.name, item: fishId(x.key, [...TIERS].reverse().find(t => x.tiers[t]) || 'bronze') },
          [x.hard ? tx`${x.cond} Трудный: ${x.hard}.` : x.cond, xyz].filter(Boolean).join(' '),
          x.golden ? 'по времени' : x.mana ? 'мана/1000 %' : pct(x.base),
          x.golden ? '1 за 8–12 мин' : pct(p),
          tiersText(x),
          x.total ? fmtNum(x.total) : { text: 'не поймана', tone: 'bad' },
          tx`${left('gold', PITY.gold)} / ${left('diamond', PITY.diamond)}`,
          x.fillet.join(' / '),
        ];
      }),
      view: fishView(fish, tfc.total, (f, t) => fishP(f, f.key === 'vanille' ? vanille.tfc : t)),
    });

    const groups = [...new Set(fish.filter(x => !x.tiers.diamond).map(x => x.group))];
    sections.push({
      kind: 'steps', title: 'Где ловить несколько видов разом', news: 'spots',
      note: 'Все виды, чьи условия выполнены, бросаются в одном улове. Отмечено, если в точке не осталось видов без алмаза.',
      items: Object.entries(SPOTS).map(([k, s]) => {
        const here = fish.filter(x => x.group === k);
        const left = here.filter(x => !x.tiers.diamond);
        return { title: s.title, text: tx`${s.text}${left.length ? tx` Без алмаза: ${left.map(x => x.name).join(', ')}.` : ''}`, done: !groups.includes(k), items: here.map(x => fishId(x.key)) };
      }),
      view: spotsView(fish),
    });

    const o0 = tierOdds(0), o5 = tierOdds(5);
    const magma = price('MAGMA_FISH');
    const facts = [
      ['Сначала вид', 'Каждый улов в лаве Crimson Isle сначала проверяет трофеи: все доступные виды бросаются от редкого к частому. Не выпал — дальше Sea Creatures и обычный улов.', 'BLOBFISH_BRONZE'],
      ['Потом тир', tx`Бросок на алмаз (${pct(TIER_ROLL.diamond)}), затем золото (${pct(TIER_ROLL.gold)}), серебро (${pct(TIER_ROLL.silver)}), иначе бронза. Итого: алмаз ${pct(o0.exact.diamond)}, золото ${pct(o0.exact.gold, 2)}, серебро ${pct(o0.exact.silver, 2)}.`, 'GOLDEN_FISH_DIAMOND'],
      ['Charm', tx`+2% за уровень к броскам алмаза, золота и серебра: с Charm V серебро или выше ${pct(o5.atLeast.silver, 2)} вместо ${pct(o0.atLeast.silver, 2)}.${tfc.charm ? tx` У тебя Charm ${tfc.charm}.` : ' На твоей лавовой удочке Charm не видно.'}`, 'ENCHANTED_BOOK'],
      ['Перки Essence Shop', tx`+2% за уровень к броску своего тира, до +20% на X: Midas Lure (золото, Gold Essence, Marigold в Royal Mines), Radiant Fisher (алмаз, Diamond Essence, Gemma в Crystal Nucleus). У тебя ${tfc.midas || 0}/10 и ${tfc.radiant || 0}/10.`, 'ESSENCE_DIAMOND'],
      ['Гарантия', tx`100-й улов вида — золото, 600-й — алмаз, если этого тира ещё нет. Считаются все уловы вида за всё время${fish.find(x => x.key === 'blobfish' && !x.tiers.diamond) ? tx` (Blobfish: ${fmtNum(fish.find(x => x.key === 'blobfish').total)} из 600)` : ''}.`, 'BLOBFISH_GOLD'],
      ['Награды за тиры', 'Золотой трофей даёт 15 Bits, алмазный — 30 (с твоим множителем Bits). Все 4 тира одного вида дают опыт SkyBlock.', 'BITS_TALISMAN'],
      ['Peace Treaty', 'Две надетые части Hunter Armor: Sea Creatures не клюют и не бьют. Удобно для чистой охоты на трофеи, но без опыта Fishing.', 'BRONZE_HUNTER_CHESTPLATE'],
      ['Разделка у Odger', tx`Odger разделывает все трофеи из инвентаря сразу — убери Obfuscated, нужные как наживка. Magmafish идут на звёзды Hunter Armor, Hot Bait и Corrupted Bait${magma ? tx`; сейчас ${fmtCoins(magma)} за штуку` : ''}.`, 'MAGMA_FISH'],
    ];
    const tierBoosts = [
      ['ENCHANTED_BOOK', 'Charm', 'серебро, золото, алмаз', '+2% за уровень', tfc.charm ? tx`у тебя Charm ${tfc.charm}` : 'зачарование лавовой удочки, до VI', tfc.charm >= 5],
      ['GOLDEN_FISH_GOLD', 'Midas Lure', 'золото', 'до +20%', tx`перк за Gold Essence у Marigold, у тебя ${tfc.midas || 0}/10`, tfc.midas >= 10],
      ['GOLDEN_FISH_DIAMOND', 'Radiant Fisher', 'алмаз', 'до +20%', tx`перк за Diamond Essence у Gemma, у тебя ${tfc.radiant || 0}/10`, tfc.radiant >= 10],
      ['BARREL_OF_RICHES', catName(ctx.catalog, 'BARREL_OF_RICHES'), 'золото', '+10%', 'предмет питомца: питомец должен быть призван', ctx.has('BARREL_OF_RICHES')],
      ['LOTUS_CROWN', catName(ctx.catalog, 'LOTUS_CROWN'), 'алмаз', '+10%', 'предмет питомца: питомец должен быть призван', ctx.has('LOTUS_CROWN')],
      ['FROGGLES_GOLD', catName(ctx.catalog, 'FROGGLES_GOLD'), 'золото', '+5%', 'шлем, действует только в Wormhole; Fishing 15', ctx.has('FROGGLES_GOLD')],
      ['FROGGLES_DIAMOND', catName(ctx.catalog, 'FROGGLES_DIAMOND'), 'золото и алмаз', '+10% и +5%', 'шлем, действует только в Wormhole; Fishing 25', ctx.has('FROGGLES_DIAMOND')],
      ['SPINOSAURUS;4', 'Spinosaurus: Pursuit', 'золото и алмаз', 'до +10%', 'способность питомца, растёт с уровнем', !!petOf(m, 'SPINOSAURUS')],
      ['HELLSTORM', 'Погода Hellstorm', 'золото и алмаз', '+5%', 'пока на Crimson Isle идёт Hellstorm', null],
    ];
    sections.push({
      kind: 'table', title: 'Шанс золота и алмаза: что его поднимает', news: 'tiers',
      note: 'Эти бонусы меняют тир пойманного трофея, а не шанс поймать вид. Гарантию на 100-й и 600-й улов они не отменяют.',
      columns: ['Источник', 'Тир', 'Бонус'],
      rows: tierBoosts.map(([id, name, tier, v, hint]) => [{ text: tx`${name} (${hint})`, item: id.includes(';') || id === 'HELLSTORM' ? null : id }, tier, v]),
      view: tierBoostsView(tierBoosts),
    });

    sections.push({ kind: 'text', title: 'Как выбирается рыба и тир', news: 'mechanics', text: facts.map(([k, t]) => tx`${k}: ${t}`), view: factsView(facts) });

    sections.push(equipSection(ctx, 'trophy'));
    const eqStep = equipNextStep(ctx, 'trophy', 30);
    if (eqStep) next.push(eqStep);
    const ladder = petLadder(ctx, 'trophy').rows;
    sections.push(petsBlock(ctx, petLadderSection(ctx, 'trophy', { title: 'Питомцы для Trophy Fish' }), PET_ITEMS.filter(i => i.group === 'Fishing'), ladder.map(r => r.type), ladder, { goals: TROPHY_PET_GOALS, tip: 'Spinosaurus — основной питомец для трофеев; Slug надевай только на Slugfish.' }));

    // «Где и как ловить» — сразу после наград Odger: это первый вопрос к гайду, расчёты плана и стата идут ниже
    const where = sections.filter(x => x.news === 'fish' || x.news === 'spots');
    const rest = sections.filter(x => !where.includes(x));
    const at = rest.findIndex(x => x.news === 'odger') + 1;
    sections.splice(0, sections.length, ...rest.slice(0, at), ...where, ...rest.slice(at));
    // Без входа на Crimson Isle советы про лаву невыполнимы: один шаг — открыть остров
    const combat = m.skills?.combat?.level || 0;
    // Stranded: Crimson Isle не открыть, но лава есть на своём острове — Odger из меню Island NPCs даёт Starter Lava Rod
    // (вики Stranded, Lava Fishing и Trophy Fishing; условие вызова — справочник, npc:ODGER_NPC.strandedMenu)
    const odger = ctx.catalog?.nodes?.['npc:ODGER_NPC']?.strandedMenu;
    const closed = !m.guest && m.mode?.id === 'island' && !counts.species
      ? { title: 'Trophy Fish на Stranded — в лаве своего острова', why: odger ? tx`Вызови Odger через SkyBlock Menu → Island NPCs (условие: ${odger}) и возьми у него Starter Lava Rod. Условия части видов здесь свои.` : 'Вызови Odger через SkyBlock Menu → Island NPCs и возьми у него Starter Lava Rod. Условия части видов здесь свои.', priority: 40 }
      : !m.guest && combat < CRIMSON_COMBAT && !counts.species
      ? { title: tx`Открой Crimson Isle: Combat ${CRIMSON_COMBAT}`, why: tx`Trophy Fish ловится только в лаве Crimson Isle, а вход туда — с Combat ${CRIMSON_COMBAT}. Сейчас Combat ${combat}.`, priority: 80 }
      : null;
    const tierLine = TIERS.map(t => tx`${TIER_RU[t]} ${counts.tiers[t].exact}/18`).join(' · ');
    return {
      summary: tx`${tierLine} · поймано ${fmtNum(total)} · Trophy Chance ~${fmtNum(tfc.total)}`,
      status: ranks[3].ready ? 'done' : counts.species ? 'progress' : 'start',
      level: { label: 'Алмаз', value: counts.tiers.diamond.exact, max: 18 },
      next: closed ? [closed] : next.slice(0, 7),
      sections,
      extra: {
        counts,
        trophy: fish.map(x => ({ key: x.key, name: x.name, rarity: x.rarity, tiers: x.tiers, how: x.cond })),
        ranks,
      },
    };
  },
};
