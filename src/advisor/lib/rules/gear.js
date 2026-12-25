// Снаряжение: лестницы брони/оружия/инструментов под этап и доводка надетого (рекомб, книги, звёзды).
import { profileMode } from '../../../lib/profile-mode.js';
import { itemAccess } from '../../../calc/item-access.js';
import { ehp } from '../../../calc/damage.js';
import { GEAR_LADDERS as LADDERS, tierOwnIds } from '../../../catalog/gear.js';
import { SLOTS, KUUDRA_TIERS, KUUDRA_FAMILIES, kuudraFamilyName, kuudraFamilyForClass, CLASS_GEAR_FACTS, SET_STATS, WITHER_FAMILIES } from '../../../catalog/armor.js';
import { gearEnchant, gearEnchantSet } from '../../../catalog/tool-enchants.js';
import { roman } from '../../../catalog/sources/hypixel.js';
import { fmtCoins, fmtNum, setPieces, plural, copiesOf, ownsItem } from '../util.js';
import { planItemUpgrades, classify } from '../../../analysis/item-upgrades.js';
import { gemPlan, gemCandidates } from '../../../calc/gems.js';
import { ownKuudraSet, kuudraUpgradePlan, kuudraSetName } from './kuudra-upgrade.js';
import { witherFamily, witherOwned, dungeonLoadout } from '../loadouts.js';
import { ru } from '../../../../i18n/msg.js';
import { tx } from '../../../../i18n/msg.js';
import { getCatalog } from '../../../plan/catalog-link.js';
import { itemPath, itemWay } from '../../../plan/feasible.js';
import { priceCard } from '../../../catalog/price.js';
import { sourcesFor } from '../../../catalog/modes.js';

// Первая буква заглавная — одной вставкой, чтобы английская версия нашла заметку в словаре целиком
const capFirst = s => s[0].toUpperCase() + s.slice(1);

const KUUDRA_REP = KUUDRA_TIERS.map(t => t.rep);
const KUUDRA_RUN = KUUDRA_TIERS.map(t => t.key);
// Сеты для сбора ресурсов: их не качают книгами Hot Potato (дают только здоровье и защиту)
const GATHERING_ARMOR = /^(FERMENTO|HELIANTHUS|SQUASH|CROPIE|MELON|FARM_SUIT|FARM_ARMOR|RANCHERS|PUMPKIN|MINERAL|GLACITE|DIVAN|SORROW|LAPIS_ARMOR|MINER_OUTFIT|ARMOR_OF_YOG|HARDENED_DIAMOND|SPONGE|ANGLER|SHARK_SCALE|DIVER|THUNDER|MAGMA_LORD|BIOHAZARD|SALMON|LUMBERJACK|FIG|ARMOR_OF_THE_RESISTANCE)/;
const MASTER_STARS = ['FIRST_MASTER_STAR', 'SECOND_MASTER_STAR', 'THIRD_MASTER_STAR', 'FOURTH_MASTER_STAR', 'FIFTH_MASTER_STAR'];

/** Актуальна ли лестница для этого профиля. */
function relevant(ctx, l) {
  const m = ctx.m;
  const cls = m.dungeons?.selectedClass;
  const cata = m.dungeons?.catacombs?.level || 0;
  const sk = k => m.skills?.[k]?.level || 0;
  switch (l.id) {
    // Ранний этап: пока нет данжевого/слеерского снаряжения своей ступени — первая броня и меч
    case 'starter-armor':
    case 'starter-weapon': {
      if (cata >= 15) return false;
      const others = LADDERS.ladders.filter(x => x.kind === l.kind && !x.id.startsWith('starter-') && x.cat !== 'Mining' && x.cat !== 'Garden' && x.cat !== 'Fishing');
      return !others.some(x => ladderState(ctx, classLadder(ctx, x), { own: true }).best >= 0);
    }
    case 'dungeon-archer-weapon':
    case 'dungeon-mage-weapon':
      return cata >= 15 && (!cls || l.classes.includes(cls));
    case 'dungeon-melee-weapon': return cata >= 15 && l.classes.includes(cls);
    case 'dungeon-armor': return cata >= 15;
    case 'ender-slayer-weapon': return (m.slayers?.enderman?.level || 0) >= 1;
    // Final Destination — броня для прокачки Voidgloom; на максимальном 9 уровне её уже не советуем
    case 'ender-slayer-armor': { const lv = m.slayers?.enderman?.level || 0; return lv >= 1 && lv < 9; }
    case 'zombie-slayer-weapon': return (m.slayers?.zombie?.level || 0) >= 3;
    // До 2 уровня кинжалы ещё нельзя взять в руки: путь к ним описывает шаг «Начни Inferno Demonlord»
    case 'blaze-slayer-weapon': return (m.slayers?.blaze?.level || 0) >= 2;
    case 'kuudra-armor': return !!m.crimson?.faction;
    case 'mining-drill':
    case 'mining-armor': return sk('mining') >= 30;
    case 'farming-armor': return sk('farming') >= 30;
    case 'fishing-armor':
    case 'fishing-rod': return sk('fishing') >= 20;
    default: return true;
  }
}

/** Шаг плана, который открывает тир с таким требованием (уровень слеера, скилла, HotM); null — требование другого вида. */
export function lockStepId(req) {
  if (!req) return null;
  if (req.slayer) return tx`slayer-${req.slayer}`;
  if (req.skill) return tx`skill-${req.skill}`;
  if (req.hotm) return 'hotm';
  return null;
}

export function reqMet(ctx, req) {
  if (!req) return { ok: true };
  const m = ctx.m;
  if (req.slayer) {
    const lvl = m.slayers?.[req.slayer]?.level || 0;
    const floorOk = req.orFloor != null && Number(m.dungeons?.floors?.[String(req.orFloor)] || 0) > 0;
    if (lvl >= req.level || floorOk) return { ok: true };
    return { ok: false, text: ru`нужен ${m.slayers?.[req.slayer]?.name || req.slayer} ${req.level} (у тебя ${lvl})` };
  }
  // Данжевая броня надевается только после прохождения этажа, с которого она падает (Shadow Assassin — F5, Wither — F7)
  if (req.floor != null) {
    const done = Number(m.dungeons?.floors?.[String(req.floor)] || 0) > 0;
    const best = Object.entries(m.dungeons?.floors || {}).filter(([, n]) => Number(n) > 0).map(([f]) => Number(f)).filter(Number.isFinite);
    return done ? { ok: true } : { ok: false, text: ru`пройди F${req.floor} (${best.length ? ru`у тебя пройден F${Math.max(...best)}` : 'этажи ещё не пройдены'})` };
  }
  if (req.masterFloor != null) {
    const done = Number(m.dungeons?.masterFloors?.[String(req.masterFloor)] || 0) > 0;
    return done ? { ok: true } : { ok: false, text: ru`пройди M${req.masterFloor}` };
  }
  if (req.hotm) {
    const lvl = m.mining?.hotm?.level || 0;
    return lvl >= req.hotm ? { ok: true } : { ok: false, text: ru`нужен HotM ${req.hotm} (у тебя ${lvl})` };
  }
  if (req.skill) {
    const lvl = m.skills?.[req.skill]?.level || 0;
    return lvl >= req.level ? { ok: true } : { ok: false, text: ru`нужен ${m.skills?.[req.skill]?.name || req.skill} ${req.level} (у тебя ${lvl})` };
  }
  return { ok: true };
}

const KUUDRA_RU = Object.fromEntries(KUUDRA_TIERS.map(t => [t.prefix, t.prefix ? `${t.name} ` : '']));
// Кому какой сет Kuudra: стаки бонуса копятся от своего вида урона (вики, страницы сетов)
const KUUDRA_FAMILY_RU = Object.fromEntries(KUUDRA_FAMILIES.map(f => [f.base, f.roleShort]));
/**
 * Семейство брони Kuudra под игрока: то, из которого уже есть части (больше всего и старшим тиром);
 * иначе — под стиль: сильный лук или класс Archer → Terror, Mage/Healer → Aurora, Tank → Fervor, остальным Crimson.
 */
export function kuudraFamilyFor(ctx, families) {
  let best = null;
  for (const fam of families) {
    let pieces = 0, top = -1;
    for (const sl of SLOTS) {
      const t = Object.keys(KUUDRA_RU).map(p => ctx.owned.has(`${p}${fam}_${sl}`)).lastIndexOf(true);
      if (t >= 0) { pieces++; top = Math.max(top, t); }
    }
    if (pieces && (!best || top > best.top || (top === best.top && pieces > best.pieces))) best = { fam, pieces, top };
  }
  if (best) return best.fam;
  const cls = ctx.m?.dungeons?.selectedClass;
  // Сет класса — по справочнику (catalog/armor.js). Ближнему бою и неизвестному классу с сильным луком нужен лучницкий сет
  const byClass = kuudraFamilyForClass(cls);
  const want = byClass === 'TERROR' || ((!byClass || byClass === 'CRIMSON') && ownedBow(ctx)?.top) ? 'TERROR' : byClass || 'CRIMSON';
  return families.includes(want) ? want : families[0];
}

/** Тир с понятным именем: для брони Kuudra — сет под игрока (fam), без него — тир без семейства. */
export function tierLabel(l, i, fam = null) {
  const t = l.tiers[i];
  if (l.kind !== 'kuudra-armor') return t;
  if (fam) return { ...t, name: ru`${KUUDRA_RU[t.prefix]}${kuudraFamilyName(fam)} Armor (${KUUDRA_FAMILY_RU[fam] || 'броня Kuudra'})` };
  return t; // название тира без семейства — в справочнике (gear-ladders.json)
}

function tierAccess(ctx, ladder, tier) {
  const declared = reqMet(ctx, tier.req);
  if (!declared.ok) return declared;
  const ids = tier.ids || (tier.set ? SLOTS.map(s => `${tier.set}_${s}`) : []);
  const access = ids.map(id => {
    const copies = copiesOf(ctx.owned, id);
    const checks = (copies.length ? copies : [{ id }]).map(it => itemAccess(it, ctx.m, { items: ctx.opts?.items }));
    return checks.find(c => c.ok) || checks[0];
  });
  const missing = tier.ids && access.some(c => c.ok) ? [] : access.flatMap(c => c.missing);
  return missing.length ? { ok: false, text: tx`нужно: ${[...new Set(missing.map(r => r.text))].join(', ')}` } : declared;
}

/** Самый высокий пройденный этаж Dungeons (−1 — ни одного) */
const topFloor = ctx => Math.max(-1, ...Object.entries(ctx.m?.dungeons?.floors || {}).filter(([, n]) => Number(n) > 0).map(([f]) => Number(f)).filter(Number.isFinite));
const LONG = new WeakMap();
/** Без рынка сет — долгий дроп: ни одну его часть не добыть сразу, и первая — дело многих попыток (plan/feasible.js itemPath, kind odds:
 * Old Dragon Fragment — с Old Dragon, а он в 16% призывов по 8 Summoning Eye). Так же решает «Путь» (feasibility: годится любая часть сета),
 * поэтому Necromancer Lord (шлем — из сундука F6 без долгого дропа) долгим не считается. Совет и «Путь» решают одинаково.
 * Возвращает { reason: причина itemPath («нужен Old Dragon Fragment: …»), why: причина самого ингредиента, via: ингредиент } или '' */
function longDrop(ctx, set) {
  if (ctx.market || !set) return '';
  if (!LONG.has(ctx)) LONG.set(ctx, new Map());
  const memo = LONG.get(ctx);
  if (!memo.has(set)) {
    memo.set(set, ''); // повторный вход (itemPath → состояние плана → ladderState) не зацикливается
    const o = { market: false, style: 'farm', price: () => 0, liquid: ctx.liquid || 0 };
    let long = '';
    try {
      const rs = SLOTS.filter(sl => getCatalog()?.items?.[`${set}_${sl}`]).map(sl => itemPath(ctx, `${set}_${sl}`, o));
      long = rs.length > 0 && rs.every(r => !r.ok) && rs[0].kind === 'odds' ? { reason: rs[0].reason || 'долгий дроп', why: rs[0].why || '', via: rs[0].via || '' } : '';
    } catch { long = ''; }
    memo.set(set, long);
  }
  return memo.get(set);
}
/** Варианты ступени брони класса: сама ступень (set и altSets) и сеты, которые вики советует наравне (alt с пометкой wiki) — у каждого sets */
const pickVariants = t => [{ ...t, sets: [t.set, ...(t.altSets || [])].filter(Boolean) }, ...(t.alt || []).filter(a => a.wiki).map(a => ({ ...a, sets: [a.set] }))];
/** Путь класса, по которому игрок уже идёт: у него есть сет наравне с пометкой пути (лекарь в Superior Dragon или Necromancer Lord —
 * путь живучести, вики Tutorial: Healer Guide). Возвращает этот сет ({ route, name, where, … }) или null */
const routeOf = (ctx, l) => { for (const t of l.tiers) for (const a of t.alt || []) if (a.wiki && a.route && setPieces(ctx, a.set) >= 3) return a; return null; };
/** Ступень общей лестницы брони (без класса) без рынка, где каждый сет — долгий дроп: не цель, цель — ступень ниже, которая добывается
 * (Superior Dragon: фрагменты с дракона в 4% призывов и с редкого Superior Lost Adventurer — Strong Dragon, а из неё Unstable Dragon).
 * Ступень класса не пропускается: его сет нужен по вики (магу Wise Dragon — «Required»), совет пишет, что это долгий дроп */
const longTier = (ctx, l, i) => !ctx.market && !l.cls && /^(starter|dungeon)-armor$/.test(l.id) && !!l.tiers[i]?.set && pickVariants(l.tiers[i]).every(v => v.sets.every(s => longDrop(ctx, s)));
/** Какой сет ступени брони советовать (null — саму ступень):
 *  - свой, который наденешь после следующего этажа (лекарь с Necromancer Lord на F5): «пройди этаж и надень свой», а не «купи
 *    промежуточный» — { …, owned: true };
 *  - сет пути, по которому игрок уже идёт (лекарю в Superior Dragon — Necromancer Lord, а не Shadow Assassin: путь живучести);
 *  - без рынка вместо долгого дропа — сет наравне, который добывается (Ironman-танку Holy Dragon вместо Old Dragon: фрагменты Holy падают
 *    с Lost Adventurer в данжах, Old Dragon — с дракона в 16% призывов) */
export function tierPick(ctx, l, i) {
  const t = l.tiers[i];
  if (!t?.set || !/^(starter|dungeon)-armor$/.test(l.id)) return null;
  const vs = pickVariants(t), next = topFloor(ctx) + 1;
  // у класса — только его сеты (сет ступени или наравне по вики), а не любой засчитанный сет Wither: лучнику Goldor's Armor не цель;
  // без класса — любой сет ступени («надень свой Storm's Armor»)
  const mineOf = v => (l.cls ? [v.set] : v.sets);
  const mine = vs.find(v => v.req?.floor != null && v.req.floor === next && mineOf(v).some(x => setPieces(ctx, x) >= 3));
  const own = mine && mineOf(mine).find(x => setPieces(ctx, x) >= 3);
  if (mine) return { ...mine, set: own, name: getCatalog()?.items?.[`${own}_CHESTPLATE`] ? setName(own) : mine.name, ...(own !== mine.set ? { sets: [own] } : {}), owned: true, by: 'owned' };
  const route = routeOf(ctx, l)?.route, way = route ? vs.slice(1).find(v => v.route === route) : null;
  if (way && !longDrop(ctx, way.set)) return { ...way, by: 'route' };
  // без рынка сет ступени — долгий дроп: сет наравне по вики, иначе другой засчитанный сет ступени, который добывается (лекарю
  // Superior Dragon вместо Strong Dragon; Berserk — Unstable или Young Dragon)
  const long = longDrop(ctx, t.set);
  if (long) {
    const alt = vs.slice(1).find(v => !longDrop(ctx, v.set));
    if (alt) return { ...alt, by: 'long', long };
    const x = vs[0].sets.find(y => y !== t.set && !longDrop(ctx, y));
    return x ? { ...vs[0], set: x, name: setName(x), sets: [x], by: 'long', long } : null;
  }
  return null;
}
/** Вариант ступени — не сама ступень (сет наравне вместо её сета) */
const altPick = (t, p) => !!p && !!t && !p.sets.includes(t.set);

/** Индекс лучшего полученного тира (−1 если ничего) и цена тира. */
export function ladderState(ctx, l, opts = {}) {
  const own = t => {
    if (!tierAccess(ctx, l, t).ok) return false;
    if (l.kind === 'kuudra-armor') return l.families.some(f => setPieces(ctx, tx`${t.prefix}${f}`) >= 3);
    // Броня Wither смешивается: Necron + Maxor + Storm… — это один сет с общим бонусом Witherborn.
    // У ступени класса с главным статом (strict: Storm's магу, Goldor's танку) засчитывается только свой сет
    if (t.set && !t.strict && witherFamily(tx`${t.set}_HELMET`)) return witherOwned(ctx.owned).slotsCovered >= 3 || (dungeonLoadout(ctx.m)?.wither || 0) >= 3;
    if (t.set) return [t.set, ...(t.altSets || [])].some(s => setPieces(ctx, s) >= 3);
    return tierOwnIds(t).some(id => ownsItem(ctx.owned, id));
  };
  // ступень класса (classLadder) засчитывает и прежний сет этой ступени (alt): лучник в Superior Dragon уже на первой ступени
  const tierOwned = t => own(t) || (t.alt || []).some(own);
  // Класс с главным статом (маг — Intelligence, танк — EHP с книгами и бонусом сета, classScore; classLadder → swaps): сет не со своего
  // пути, который у игрока есть, засчитан за самую высокую ступень, которую он не хуже по этому стату с запасом COVER (танку Superior
  // Dragon, EHP ≈6 410, — за Old Dragon, 6 840; Shadow Assassin, 5 280, — нет: Old Blood усиливает Growth и Protection на Old Dragon);
  // не дотягивает и до первой — он для «X → Y» и объяснения (Shadow Assassin у мага: Intelligence 0 против 350)
  // очки ступени — сета, который она советует (tierPick: без рынка Ironman-танку Holy Dragon вместо Old Dragon); свой сет, который
  // наденешь после следующего этажа, очки ступени не меняет
  const scores = l.cls ? l.tiers.map((t, i) => { const p = tierPick(ctx, l, i); return classScore(l.cls, (p && !p.owned ? p : t).set); }) : [];
  const offs = (l.swaps || []).filter(s => own(s)).map(s => ({ ...s, score: classScore(l.cls, s.set) }));
  const cover = new Map();
  for (const s of offs) {
    if (s.score == null) continue; // без справочника не засчитываем
    let c = -1;
    scores.forEach((v, i) => { if (v != null && s.score >= v * COVER) c = i; });
    if (c >= 0 && !(cover.get(c)?.score >= s.score)) cover.set(c, s);
  }
  /** Какой сет ступени у игрока на самом деле: сама ступень, засчитанный прежний сет или сет не со своего пути (для «X → Y» и «старое можно продать») */
  const heldTier = i => { const t = l.tiers[i]; return (t && !own(t) && ((t.alt || []).find(own) || cover.get(i))) || t; };
  const tierPrice = t => {
    if (l.kind === 'kuudra-armor') {
      // цена сета под игрока, а не самого дешёвого семейства: лучнику нужен Terror, а не Crimson
      const fam = kuudraFamilyFor(ctx, l.families);
      const own = SLOTS.reduce((s, sl) => s + ctx.price(tx`${t.prefix}${fam}_${sl}`), 0);
      if (own) return own;
      const per = l.families.map(f => SLOTS.reduce((s, sl) => s + ctx.price(tx`${t.prefix}${f}_${sl}`), 0)).filter(Boolean);
      return per.length ? Math.min(...per) : 0;
    }
    if (t.set) {
      // у ступени класса цена — его сета (Storm's магу), а не самого дешёвого сета Wither
      const per = (t.buy ? [t.buy] : [t.set, ...(t.altSets || [])]).map(s => SLOTS.reduce((sum, sl) => sum + ctx.price(tx`${s}_${sl}`), 0)).filter(Boolean);
      return per.length ? Math.min(...per) : 0;
    }
    const ps = (t.ids || []).map(id => ctx.price(id)).filter(Boolean);
    return ps.length ? Math.min(...ps) : 0;
  };
  let best = -1;
  l.tiers.forEach((t, i) => { if (tierOwned(t) || cover.has(i)) best = i; });
  // сет не со своего пути, который у игрока есть, но за ступень не засчитан (Shadow Assassin у мага): для «X → Y» и объяснения — самый сильный по стату класса
  const credited = new Set(cover.values());
  const swap = offs.filter(s => !credited.has(s)).sort((a, b) => (b.score ?? -1) - (a.score ?? -1))[0] || null;
  // лестницы продолжают друг друга через общую ступень (Superior Dragon — последняя в starter-armor и первая в dungeon-armor):
  // взятая ступень выше общей в другой лестнице закрывает эту лестницу до общей ступени (в Shadow Assassin не советуем Strong Dragon)
  if (!opts.own) for (const [mine, other, j] of linksOf(l)) if (mine > best && ladderState(ctx, other, { own: true }).best > j) best = mine;
  // первая броня и меч (starter-*): у игрока уже есть боевая вещь того же вида сильнее вершины лестницы (strongerOwned);
  // у класса с главным статом броню сравнивает он сам (cover выше), а не Health и Defense
  if (!opts.own && /^starter-/.test(l.id) && best < l.tiers.length - 1 && !(l.kind === 'armor' && l.swaps) && strongerOwned(ctx, l)) best = l.tiers.length - 1;
  return { best, tierPrice, tierOwned, heldTier, swap, offPath: i => !!cover.get(i) && heldTier(i) === cover.get(i) };
}

const COMBAT_ROLES = new Set(['melee', 'tank', 'mage', 'archer', 'healer']);
/** Сет, в котором класс зачищает, пока свой надевает на босса (armor-facts.json → classes.<класс>.clearWith; танку — сет Berserk, Archer или
 * Mage, вики Tutorial: Tank Guide): сет на пути этих классов (Shadow Assassin, Wise Dragon…) или сет Wither для них (Maxor's — лучнику и
 * Berserk). Такой сет танк оставляет, даже если сет его пути сильнее: не продавать и улучшать дальше */
const clearingSet = (cls, set) => {
  const by = (CLASS_GEAR_FACTS[cls]?.bossOnly && CLASS_GEAR_FACTS[cls].clearWith) || [];
  return !!set && by.length > 0 && (by.some(k => (CLASS_GEAR_FACTS[k]?.armor || []).some(([chest]) => chest === `${set}_CHESTPLATE`)) || (WITHER_FAMILIES[set]?.for || []).some(k => by.includes(k)));
};
const STAGE_ORDER = ['novice', 'early', 'mid', 'late', 'endgame'];
// меч сильнее вершины, если не слабее ни по Damage, ни по Strength (Aspect of the Dragons 225/100 против Aspect of the End 100/100)
const strongerWeapon = (st, tops) => tops.every(t => (st?.damage || 0) >= (t?.damage || 0) && (st?.strength || 0) >= (t?.strength || 0));
// сила вещи по статам справочника: оружие — Damage + Strength, броня — Health + Defense (у нагрудника)
const power = (st, weapon) => (weapon ? (st?.damage || 0) + (st?.strength || 0) : (st?.health || 0) + (st?.defense || 0));
/** У игрока есть боевая вещь того же вида, что вершина стартовой лестницы, позже по этапу справочника и не слабее по статам; меч — боевой (melee), броня — сетом (Aspect of the Dragons у игрока — Aspect of the End уже не «следующий шаг»).
 * Рыбацкая броня (Sea Creature Chance) и вещи Rift (свои статы) не в счёт. */
function strongerOwned(ctx, l) {
  const items = getCatalog()?.items;
  if (!items) return false;
  const weapon = l.kind === 'weapon';
  const top = l.tiers[l.tiers.length - 1];
  const topIds = (top.ids || (top.set ? [`${top.set}_CHESTPLATE`] : [])).filter(x => items[x]);
  const topStage = Math.min(...topIds.map(x => STAGE_ORDER.indexOf(items[x].labels?.stage?.from)).filter(x => x >= 0));
  const topPower = Math.max(0, ...topIds.map(x => power(items[x].stats, weapon)));
  if (!Number.isFinite(topStage) || !(topPower > 0)) return false;
  const cat = weapon ? (l.style === 'bow' ? 'BOW' : 'SWORD') : 'CHESTPLATE';
  for (const id of ctx.owned.keys()) {
    const it = items[id];
    if (it?.category !== cat || !(it.labels?.role || []).some(r => (weapon ? r === 'melee' || r === 'archer' : COMBAT_ROLES.has(r)))) continue;
    if (it.stats?.sea_creature_chance || Object.keys(it.stats || {}).some(k => /^rift_/.test(k))) continue;
    if (STAGE_ORDER.indexOf(it.labels?.stage?.from) <= topStage) continue;
    if (weapon ? !strongerWeapon(it.stats, topIds.map(x => items[x].stats)) : power(it.stats, false) < topPower) continue;
    // броня — сетом: нагрудник и ещё хотя бы две части того же сета (одна часть в сундуке не заменяет первую броню)
    if (!weapon) { const pre = id.replace(/_CHESTPLATE$/, ''); if (['HELMET', 'LEGGINGS', 'BOOTS'].filter(x => ctx.owned.has(`${pre}_${x}`)).length < 2) continue; }
    return true;
  }
  return false;
}
/** Общие ступени лестницы с другими лестницами того же вида: [индекс здесь, другая лестница, индекс там] */
const LINKS = new WeakMap(); // по самой лестнице: у варианта класса (classLadder) свои ступени
const tierKeys = t => [...tierOwnIds(t), ...[t.set, ...(t.altSets || [])].filter(Boolean).map(x => `set:${x}`)];
function linksOf(l) {
  if (!LINKS.has(l)) {
    const out = [];
    l.tiers.forEach((t, i) => {
      const ids = new Set(tierKeys(t));
      for (const o of LADDERS.ladders) {
        if (o.id === l.id || o.kind !== l.kind) continue;
        o.tiers.forEach((u, j) => { if (tierKeys(u).some(x => ids.has(x))) out.push([i, o, j]); });
      }
    });
    LINKS.set(l, out);
  }
  return LINKS.get(l);
}

/** Лучший лук игрока из лестницы лучника: { idx, name } или null. Лук — отдельный стиль игры, не замена мечу */
function ownedBow(ctx) {
  const l = LADDERS.ladders.find(x => x.style === 'bow');
  if (!l) return null;
  const { best } = ladderState(ctx, l);
  if (best < 0) return null;
  const id = tierOwnIds(l.tiers[best]).find(x => ownsItem(ctx.owned, x));
  return { idx: best, name: id ? ctx.name(id) : l.tiers[best].name, top: best >= 1 };
}

// Этаж, после победы на котором сет можно надеть, — из требований вещи (данные Hypixel, calc/item-access): «Catacombs Floor VI» → 6
const NO_FLOORS = { dungeons: { floors: {}, masterFloors: {} } };
const wearFloor = chest => Number(itemAccess({ id: chest }, NO_FLOORS).missing.map(c => /^floor:F(\d)$/.exec(c.key || '')?.[1]).find(Boolean)) || null;
// лестницы классов — на каждый справочник свои (статы сетов берутся из него); без справочника — общий ключ
const CLASS_LADDERS = new WeakMap(), NO_CATALOG = {};
/** Статы сета брони по справочнику: сумма четырёх частей (без звёзд, reforge и чар) */
const setTotals = set => {
  const items = getCatalog()?.items || {};
  const t = {};
  for (const sl of SLOTS) for (const [k, v] of Object.entries(items[`${set}_${sl}`]?.stats || {})) t[k] = (t[k] || 0) + v;
  return t;
};
/** Статы сета есть в справочнике хотя бы у одной части: без них сравнивать нечем (null, а не 0 — иначе любой сет «не хуже» ступени) */
const knownStats = set => { const items = getCatalog()?.items; return !!items && SLOTS.some(sl => items[`${set}_${sl}`]?.stats); };
// Сет не со своего пути засчитывается за ступень, если по главному стату класса он не хуже 90% её сета. Это допуск, а не факт игры:
// на настоящих вещах звёзды, reforge, Hot Potato и камни меняют статы сильнее, а база игрока сдвигает соотношения (танку Superior Dragon
// без базы 0,94 от Old Dragon, с базой — 1,01). Сеты у границы (Storm's и Maxor's — 0,897) закреплены тестом class-armor
export const COVER = 0.9;
/** Книги, с которыми сравниваются сеты по живучести: главные чары брони справочника (gear-enchant-facts.json → sets.armor.core —
 * Protection и Growth) на уровне книги с Anvil (combineMax, V), у которых справочник знает стат за уровень (stat, perLevel) */
const coreBooks = () => (gearEnchantSet('armor')?.core || []).map(k => gearEnchant(k)).filter(e => e?.stat && e.perLevel?.length && e.combineMax);
/** Health и Defense сета для сравнения танку: статы справочника + книги coreBooks на каждой части + бонус сета (armor-facts.json → setStats:
 * Old Blood усиливает Growth и Protection, Superior Blood +5% к боевым статам). Оба сета считаются Dungeon item с одинаковыми звёздами:
 * бонус Catacombs и звёзды тогда множат их одинаково. Обычный сет (Old Dragon) таким становится только после превращения у Malik: без
 * него бонуса Catacombs нет (вики Dungeon_Items) и в данже он слабее Shadow Assassin. Базу игрока не прибавляем: в данже бонус Catacombs
 * множит статы вещей, а базу нет, поэтому без неё сравнение ближе к данжу; соотношения база сдвигает — для этого допуск COVER */
function setWithBooks(set) {
  const items = getCatalog()?.items || {}, t = setTotals(set), sb = SET_STATS[set] || {}, books = coreBooks();
  const pieces = SLOTS.filter(sl => items[`${set}_${sl}`]).length;
  const s = { health: t.health || 0, defense: t.defense || 0 };
  for (const e of books) if (e.stat in s) s[e.stat] += pieces * (e.perLevel[e.combineMax - 1] + (sb.enchantPerLevel?.[e.key] || 0) * e.combineMax);
  if (sb.allStats) for (const k of Object.keys(s)) s[k] *= 1 + sb.allStats;
  return { health: Math.round(s.health), defense: Math.round(s.defense), ehp: ehp(s.health, s.defense).normal, books, bonus: sb };
}
/** Главный стат класса у сета (armor-facts.json → classes.compare): магу — Intelligence справочника, танку — EHP из Health и Defense с
 * книгами и бонусом сета (setWithBooks); null — у класса сравнения нет */
export function classScore(cls, set) {
  const how = CLASS_GEAR_FACTS[cls]?.compare;
  if (!how || !set || !knownStats(set)) return null;
  return how === 'ehp' ? setWithBooks(set).ehp : setTotals(set)[how] || 0;
}
/** Что бонус сета прибавил к числам: «Old Blood усиливает эти чары», «Superior Blood: +5% к боевым статам» (вики Superior_Dragon_Armor:
 * «Increases all Combat stats by 5%»; здесь — к статам сета, без базы игрока) */
const bonusNote = b => (b.enchantPerLevel ? ru`; ${b.bonus} усиливает эти чары` : b.allStats ? ru`; ${b.bonus}: +${Math.round(b.allStats * 100)}% к боевым статам` : '');
/** Почему сет другой роли не подходит классу — числами справочника: «Магу урон способностей даёт Intelligence: у X +350, у Y 0»;
 * танку — EHP сета с чарами: «EHP сета с Protection V и Growth V на всех частях (без звёзд и бонуса Catacombs): у Old Dragon Armor ~6 840…» */
export function classWhy(cls, from, to) {
  const how = CLASS_GEAR_FACTS[cls]?.compare;
  if (!how || !knownStats(to.set) || !knownStats(from.set)) return '';
  if (how === 'intelligence') {
    const a = setTotals(to.set), b = setTotals(from.set);
    return ru` Магу урон способностей даёт Intelligence: у ${to.name} +${a.intelligence || 0}, у ${from.name} ${b.intelligence ? `+${b.intelligence}` : '0'}.`;
  }
  if (how === 'ehp') {
    const a = setWithBooks(to.set), b = setWithBooks(from.set);
    const books = a.books.map(e => tx`${e.name} ${roman(e.combineMax)}`).join(' и ');
    const nums = (x, full) => (full ? ru`~${fmtNum(x.ehp)} (${fmtNum(x.health)} Health и ${fmtNum(x.defense)} Defense${bonusNote(x.bonus)})` : ru`~${fmtNum(x.ehp)} (${fmtNum(x.health)} и ${fmtNum(x.defense)}${bonusNote(x.bonus)})`);
    return books
      ? ru` Танку нужна живучесть. EHP сета с ${books} на всех частях (без звёзд и бонуса Catacombs): у ${to.name} ${nums(a, true)}, у ${from.name} ${nums(b, false)}.`
      : ru` Танку нужна живучесть. EHP сета (без звёзд и бонуса Catacombs): у ${to.name} ${nums(a, true)}, у ${from.name} ${nums(b, false)}.`;
  }
  return '';
}
/** Имя сета брони по справочнику: «Necron's Chestplate» → «Necron's Armor» (без справочника — id) */
const setName = set => String(getCatalog()?.items?.[`${set}_CHESTPLATE`]?.name || set).replace(/§./g, '').replace(/ Chestplate$/, ' Armor');
/** Сеты, которые сравниваются по главному стату класса: сеты путей всех классов и ступеней первой брони и брони для данжей */
const scoredSets = () => [...new Set([
  ...Object.values(CLASS_GEAR_FACTS).flatMap(c => c.armor.map(([chest]) => chest.replace(/_CHESTPLATE$/, ''))),
  ...LADDERS.ladders.filter(x => x.id === 'starter-armor' || x.id === 'dungeon-armor').flatMap(x => x.tiers.flatMap(t => [t.set, ...(t.altSets || [])])).filter(Boolean),
])];
/** Броня по пути класса из справочника (armor-facts.json → classes; вики Tutorial: <класс> Guide) — «Броня для данжей» и «Первая боевая броня».
 * Данжи: ступень общей лестницы (до F5 / F5–F6 / F7) берёт сет класса по этажу, с которого его носят: у танка Old Dragon → Necromancer Lord →
 * Goldor's, у мага Wise Dragon → Storm's (своего сета на F5–F6 у мага нет — ступень убирается); цена ступени — сет класса (buy), а не самый
 * дешёвый сет Wither. Первая броня: Hardened Diamond и первый сет пути класса (магу Wise Dragon, танку Old Dragon, лучнику Unstable Dragon) —
 * вики: Superior Dragon лучнику и берсерку «not worth it», ранний сет мага — Wise Dragon, танка — Old Dragon.
 * У класса без главного стата прежний сет ступени засчитывается за неё (`alt`: лучник в Superior Dragon). У класса с главным статом (compare:
 * маг — Intelligence, танк — EHP) сеты не со своего пути — в `swaps`: ladderState засчитывает такой сет за ступень, которую он не хуже по
 * этому стату, а иначе шаг говорит «X → Y» с числами; Wither — только свой сет (`strict`). Карта (map.js), план (plan/state.js, цель
 * classSet; plan/view.js) видят ту же лестницу. cls — класс, если не класс игрока (цель сета другого класса в плане). Остальные лестницы — как в справочнике */
export function classLadder(ctx, l, cls = ctx?.m?.dungeons?.selectedClass) {
  if (l.id !== 'dungeon-armor' && l.id !== 'starter-armor') return l;
  const path = CLASS_GEAR_FACTS[cls]?.armor;
  if (!path) return l;
  const cat = getCatalog()?.items ? getCatalog() : NO_CATALOG; // без справочника сравнивать нечем: прежний сет засчитывается
  if (!CLASS_LADDERS.has(cat)) CLASS_LADDERS.set(cat, new Map());
  const cache = CLASS_LADDERS.get(cat), key = `${l.id}|${cls}`;
  if (!cache.has(key)) {
    const how = cat !== NO_CATALOG && CLASS_GEAR_FACTS[cls]?.compare;
    const altPath = CLASS_GEAR_FACTS[cls]?.armorAlt || [];
    const mine = new Set([...path, ...altPath].map(([chest]) => chest.replace(/_CHESTPLATE$/, '')));
    // сеты не со своего пути — только у класса с главным статом (ladderState сравнивает их числами)
    let swaps = how ? scoredSets().filter(s => !mine.has(s)).map(s => ({ set: s, name: setName(s), strict: true })) : null;
    const note = where => ru`Броня для твоего класса, ${where}`;
    // сеты, которые вики советует классу наравне с сетом пути (armorAlt: танку Holy Dragon вместо Old Dragon, лекарю Necromancer Lord
    // вместо Shadow Assassin): засчитываются за его ступень как прежний сет (alt), у любого класса; wiki — для подсказки «вместо … подходит и …»
    // и для выбора сета ступени (tierPick), where — откуда, route — путь класса ('ehp' — живучесть лекаря)
    const altsOf = chest => altPath.filter(a => a[3] === chest).map(([ch, name, where, , route]) => { const floor = wearFloor(ch); return { set: ch.replace(/_CHESTPLATE$/, ''), name, note: note(where), where, wiki: true, ...(route ? { route } : {}), ...(floor ? { req: { floor } } : {}) }; });
    // один сет — один раз: Superior Dragon у лекаря и прежняя ступень, и сет наравне — поля первого (требование Combat 20) + пометки второго
    const withAlt = (t, alt) => { const by = new Map(); for (const x of alt) if (x?.set) by.set(x.set, { ...x, ...(by.get(x.set) || {}) }); return by.size ? { ...t, alt: [...by.values()] } : t; };
    const tiers = [], dropped = [];
    let changed = false;
    if (l.id === 'starter-armor') {
      const [chest, name, where] = path[0], set = chest.replace(/_CHESTPLATE$/, '');
      // путь класса начинается с данжевого сета (такого нет) — общая лестница
      if (wearFloor(chest)) { cache.set(key, l); return l; }
      changed = true;
      tiers.push(l.tiers[0]); // Hardened Diamond: крафт без требований
      const host = l.tiers.find(t => t.set === set);
      const rest = l.tiers.slice(1).filter(t => t !== host);
      // свой сет — ступенью (берсерку и хилеру Strong Dragon как в справочнике), чужие ступени (Strong, Superior) засчитываются
      // за неё у класса без главного стата и сравниваются числами у мага и танка
      tiers.push(withAlt({ ...(host || {}), set, name, note: host?.note || note(where), where, buy: set, ...(host?.req ? { req: host.req } : {}) }, [...(!how ? rest : []), ...altsOf(chest)]));
    } else {
      // ступень общей лестницы по этажу, с которого носят сет: последняя, чей req.floor не выше
      const tierOf = f => l.tiers.reduce((b, t, i) => ((t.req?.floor || 0) <= (f || 0) ? i : b), 0);
      const own = new Map(path.map(([chest, name, where]) => { const floor = wearFloor(chest); return [tierOf(floor), { set: chest.replace(/_CHESTPLATE$/, ''), name, where, floor, chest }]; }));
      l.tiers.forEach((t, i) => {
        const c = own.get(i);
        if (!c) { changed = true; if (t.set) dropped.push(t); return; } // ступень без сета класса (Shadow Assassin у мага) — убирается; сам сет — в swaps
        changed = true;
        // сет Wither своего класса: Necron's лучнику, Storm's магу, Goldor's танку; цена — его, а не самого дешёвого сета Wither.
        // Классу с главным статом засчитывается только свой сет Wither (strict), смешанный Wither — у остальных классов
        if (t.set === c.set || (t.altSets || []).includes(c.set)) {
          tiers.push(withAlt({ ...t, set: c.set, name: c.name, note: note(c.where), where: c.where, buy: c.set, ...(how ? { altSets: [], strict: true } : { altSets: [t.set, ...(t.altSets || [])].filter(x => x !== c.set) }) }, altsOf(c.chest)));
          return;
        }
        tiers.push(withAlt({ set: c.set, name: c.name, note: note(c.where), where: c.where, buy: c.set, ...(c.floor ? { req: { floor: c.floor } } : {}) }, [...(!how && t.set ? [t] : []), ...altsOf(c.chest)]));
      });
    }
    // без справочника сравнивать нечем: прежний сет ступени засчитан (alt выше), а сет убранной ступени (Shadow Assassin у мага) — для «X → Y» без чисел
    if (!swaps && CLASS_GEAR_FACTS[cls]?.compare && dropped.length) swaps = dropped.map(t => ({ set: t.set, name: t.name, strict: true }));
    cache.set(key, changed ? { ...l, tiers, cls, ...(swaps ? { swaps } : {}) } : l);
  }
  return cache.get(key);
}

/** Тир по карману: цена не больше трёх свободных денег, 15% состояния или 5 млн (без рынка цена не в счёт) */
function affordableTier(ctx, l, st, i) {
  const c = st.tierPrice(l.tiers[i]);
  return !ctx.market || !c || c <= Math.max((ctx.liquid || 0) * 3, (ctx.gear?.networth?.total || 0) * 0.15, 5_000_000);
}
/** Части ступени: у сета — четыре слота каждого его сета, иначе ids */
const tierPieces = t => (t.set ? [t.set, ...(t.altSets || [])].flatMap(s => SLOTS.map(sl => `${s}_${sl}`)) : tierOwnIds(t));
/** Способы вещи в обычной игре по справочнику (способы одного режима — обмен у жителя Stranded — не в счёт) */
const itemSources = (cat, id) => (cat.items[id]?.sources || []).map(sid => cat.sources?.[sid]).filter(s => s && !s.modes);
const isMake = s => s.kind === 'craft' || s.kind === 'forge';
/** Части нижних ступеней лестницы: из них крафтом или в Forge делают ступени выше (Cropie Armor — из Tater Armor, Shark Scale — из Sponge) */
const piecesBelow = (l, i) => new Set(l.tiers.slice(0, i).flatMap(tierPieces));
/** Способ годится сейчас: это не крафт и не Forge, или все нужные ему вещи нижних ступеней у игрока есть */
const usableNow = (s, below, has) => !isMake(s) || (s.inputs || []).every(x => !below.has(x.id) || has(x.id));
/** Вещь можно сделать сейчас: хотя бы один способ годится (способов в справочнике нет — не мешаем) */
const reachableNow = (cat, id, below, has) => { const ss = itemSources(cat, id); return !ss.length || ss.some(s => usableNow(s, below, has)); };
/** Варианты ступени: у сета — части каждого его сета, что есть в справочнике, с именем сета; иначе каждая вещь ступени */
const tierVariants = (ctx, cat, t) => (t.set
  ? [t.set, ...(t.altSets || [])].map(s => ({ ids: SLOTS.map(sl => `${s}_${sl}`).filter(id => cat.items[id]), name: setName(s) }))
  : tierOwnIds(t).map(id => ({ ids: [id], name: ctx.name(id) }))).filter(v => v.ids.length);
/** Ступень можно взять без рынка сразу: хотя бы один её вариант делается без вещей нижних ступеней или из своих (справочник, рецепты
 * крафта и Forge). Divan's Drill куют из Titanium Drill DR-X655 — без него не взять; рядом с Topaz Drill KGR-12 (из Gemstone Drill LT-522)
 * есть Titanium Drill DR-X355 с нуля — ступень берётся сразу */
function tierReachable(ctx, l, i) {
  const cat = getCatalog();
  if (!cat?.items || i < 1) return true;
  const below = piecesBelow(l, i), has = id => ownsItem(ctx.owned, id);
  const vs = tierVariants(ctx, cat, l.tiers[i]);
  return !vs.length || vs.some(v => v.ids.every(id => reachableNow(cat, id, below, has)));
}
/** Без рынка — что из ступени делать сейчас: вариант из своей вещи нижней ступени (Titanium Drill DR-X555 → DR-X655, а не Jasper Drill
 * из Topaz Drill), а без неё — с нуля (Titanium Drill DR-X355, а не Topaz Drill KGR-12). { id: первая часть, name, eats: крафт съедает
 * свою вещь } или null — выбирать не из чего */
function reachableVariant(ctx, l, i) {
  const cat = getCatalog();
  if (!cat?.items || i < 1) return null;
  const below = piecesBelow(l, i), has = id => ownsItem(ctx.owned, id);
  const vs = tierVariants(ctx, cat, l.tiers[i]);
  const ok = v => v.ids.every(id => reachableNow(cat, id, below, has));
  const eats = v => v.ids.some(id => itemSources(cat, id).some(s => isMake(s) && (s.inputs || []).some(x => below.has(x.id) && has(x.id))));
  // другой вариант, чем первый, — только если первый сейчас не сделать
  const pick = vs.find(v => ok(v) && eats(v)) || (vs.length > 1 && !ok(vs[0]) ? vs.find(ok) : null);
  return pick ? { id: pick.ids[0], name: pick.name, eats: eats(pick) } : null;
}
/** Цель лестницы — самый высокий тир, требования к которому уже выполнены (нет смысла советовать Voidwalker при Enderman 7) и который по
 * карману (Divan's Drill за 2 млрд при 7 млн на руках — не следующий шаг, лучше ближайший тир); следующий за взятым — всегда.
 * Без рынка тир, который крафтят из прошлого, не перескочить: Cropie Armor собирают из Tater Armor, а Cropie падает только в Tater Armor. */
export function ladderTarget(ctx, l, st = ladderState(ctx, l)) {
  // свой сет ступени выше, который наденешь после следующего этажа (tierPick): цель — он, промежуточный сет не покупать
  for (let i = l.tiers.length - 1; i > st.best; i--) if (tierPick(ctx, l, i)?.owned) return i;
  for (let i = l.tiers.length - 1; i > st.best; i--) {
    if (!tierAccess(ctx, l, l.tiers[i]).ok || !(i === st.best + 1 || affordableTier(ctx, l, st, i))) continue;
    if (!ctx.market && i > st.best + 1 && !tierReachable(ctx, l, i)) continue;
    if (longTier(ctx, l, i)) continue; // без рынка и без класса — не ступень из одних долгих дропов (Superior Dragon)
    return i;
  }
  // ступень над взятой — из одних долгих дропов (только у общей лестницы, longTier): ближайшая открытая выше, которая добывается. Нет такой:
  // свой сет уже есть — шага нет (Ironman в Unstable Dragon не гнать за 240 Superior Dragon Fragment и не советовать продать свой сет);
  // брони нет — она же (совет скажет, что это долгий дроп)
  if (longTier(ctx, l, st.best + 1)) {
    for (let i = st.best + 2; i < l.tiers.length; i++) if (!longTier(ctx, l, i) && tierAccess(ctx, l, l.tiers[i]).ok) return i;
    if (st.best >= 0) return l.tiers.length;
  }
  return st.best + 1;
}

/** Ступени первой брони и брони для данжей (по пути класса), которые советы перескакивают: ниже цели лестницы, а у ненужной уже первой брони
 * (Catacombs 15+ или есть броня сильнее) — все невзятые. План (plan/view.js) их не показывает, чтобы «Путь» и советы не спорили: танку на
 * F6 — сразу Necromancer Lord, а не Old Dragon. Ключи — сеты ступеней (set и altSets); сет, который в другой лестнице ещё цель, остаётся.
 * picked — сеты, которые совет выбрал вместо сета ступени (tierPick: свой сет, сет пути, без рынка — сет, который добывается): их цель
 * «Путь» показывает и не своему классу (Ironman-берсерку Unstable Dragon вместо Strong Dragon — цель лучника). { skip, picked } */
export function armorChoice(ctx) {
  const skip = new Set(), keep = new Set(), picked = new Set();
  const sets = t => [t.set, ...(t.altSets || [])].filter(Boolean);
  // сеты наравне (armorAlt) — тоже цели класса в «Пути» (plan/ladders.js classGoals); на ступени показан один сет: выбранный tierPick
  // или сет самой ступени
  const alts = t => (t.alt || []).filter(a => a.wiki && a.set).map(a => a.set);
  for (const id of ['starter-armor', 'dungeon-armor']) {
    const l0 = LADDERS.ladders.find(x => x.id === id);
    if (!l0) continue;
    const l = classLadder(ctx, l0), st = ladderState(ctx, l);
    if (!relevant(ctx, l)) {
      // лестница пока не советуется (броня для данжей до Catacombs 15): сеты наравне не цели, сеты ступеней — как раньше
      l.tiers.forEach((t, i) => { if (id === 'starter-armor' && i > st.best) sets(t).forEach(x => skip.add(x)); alts(t).forEach(x => skip.add(x)); });
      continue;
    }
    const target = st.best >= l.tiers.length - 1 ? l.tiers.length : ladderTarget(ctx, l, st);
    l.tiers.forEach((t, i) => {
      const pick = i === target ? tierPick(ctx, l, i) : null, other = altPick(t, pick);
      if (other) pick.sets.forEach(x => picked.add(x));
      // ниже цели — всё; на цели — сеты ступени, кроме выбранного советом (лекарю свой Necromancer Lord вместо Shadow Assassin,
      // Ironman-берсерку Unstable Dragon вместо Strong Dragon)
      sets(t).forEach(x => (i < target || (other && !pick.sets.includes(x)) ? skip : keep).add(x));
      alts(t).forEach(x => (other && pick.sets.includes(x) ? keep : skip).add(x));
    });
  }
  return { skip: new Set([...skip].filter(x => !keep.has(x))), picked };
}
/** Сеты первой брони и брони для данжей, которые «Путь» не показывает (armorChoice) */
export const armorSkips = ctx => armorChoice(ctx).skip;

export function ladderRules(ctx, add) {
  const bow = ownedBow(ctx);
  for (const l0 of LADDERS.ladders) {
    const l = classLadder(ctx, l0);
    if (!relevant(ctx, l)) continue;
    const st = ladderState(ctx, l);
    const { tierPrice } = st;
    let { best } = st;
    // Кинжалы Blaze могут быть не видны (закрытый API, лежат у друга), но победы на T2+ без них невозможны —
    // значит, первая пара есть: не советуем её купить
    if (l.id === 'blaze-slayer-weapon' && best < 0 && Object.entries(ctx.m.slayers?.blaze?.kills || {}).some(([t, k]) => Number(t) >= 2 && k > 0)) best = 0;
    // Пары кинжалов ещё нет: её советует шаг Blaze-слеера («Возьми кинжалы…»), второй шаг про то же не нужен
    if (l.id === 'blaze-slayer-weapon' && best < 0) continue;
    if (best >= l.tiers.length - 1) continue;
    let targetIdx = ladderTarget(ctx, l, { ...st, best });
    if (l.kind === 'kuudra-armor') {
      // Броня Kuudra тира N надевается только после прохождения Kuudra этого тира (а тир открывает репутация).
      // Пока тир не пройден, улучшать броню рано: к нему ведут шаги «Kuudra» и «Добери репутацию»
      const rep = Math.max(ctx.m.crimson?.barbarianRep || 0, ctx.m.crimson?.mageRep || 0);
      const open = Math.min(KUUDRA_REP.filter(r => rep >= r).length - 1, l.tiers.length - 1);
      const runs = ctx.m.crimson?.kuudra || {};
      const done = i => (runs[KUUDRA_RUN[i]] || 0) > 0;
      targetIdx = -1;
      for (let i = open; i > best; i--) if (done(i)) { targetIdx = i; break; }
      if (targetIdx < 0) continue;
    }
    if (targetIdx >= l.tiers.length) continue; // выше только долгий дроп, а свой сет есть (ladderTarget)
    // Своя броня Kuudra: не «купи», а как улучшить именно её (престиж у кузнеца), с ценой и сравнением с покупкой
    const own = l.kind === 'kuudra-armor' ? ownKuudraSet(ctx, l.families) : null;
    if (own && own.tier === best) {
      const plan = kuudraUpgradePlan(ctx, own, targetIdx);
      const from = kuudraSetName(own.fam, own.tier), to = kuudraSetName(own.fam, targetIdx);
      const cost = !ctx.market ? 0 : plan.cheaper === 'buy' ? plan.buyNet : plan.upgradeCost || plan.buyNet;
      add({
        id: tx`gear-${l.id}`, cat: l.cat, priority: 62 + 8, effort: 'монеты',
        title: plan.cheaper === 'buy' ? ru`Броня Kuudra: ${from} → ${to} (выгоднее купить готовую)` : ru`Улучши свою броню Kuudra: ${from} → ${to}`,
        why: ru`${capFirst(tierLabel(l, targetIdx).note)}. Свой сет не надо менять: каждую часть можно поднять на следующий тир у кузнеца.${cost ? ru` Выйдет ~${fmtCoins(cost)}.` : ''}`,
        how: plan.lines,
        items: [...['ESSENCE_CRIMSON', 'KUUDRA_TEETH'], ...(plan.totals.pearls ? ['HEAVY_PEARL'] : []), ...plan.pieces.map(p => p.id || p.buyId).filter(Boolean)],
        cost: cost || undefined,
        payoff: ru`${to}: больше статов и сильнее бонус сета`,
        link: 'gear',
        mapNode: tx`ladder:${l.id}:${targetIdx}`,
      });
      continue;
    }
    const kfam = l.kind === 'kuudra-armor' ? kuudraFamilyFor(ctx, l.families) : null;
    const tier = tierLabel(l, targetIdx, kfam);
    // сет ступени, который советуем (tierPick): свой после следующего этажа или без рынка — сет наравне вместо долгого дропа
    const pick = tierPick(ctx, l, targetIdx);
    const owned = !!pick?.owned;
    const next = altPick(tier, pick) ? { ...tier, set: pick.set, name: pick.name, note: pick.note, buy: pick.set, altSets: [], req: pick.req } : owned ? { ...tier, name: pick.name } : tier;
    const req = tierAccess(ctx, l, next);
    // Своё оружие/броня уже есть, а следующий тир закрыт уровнем слеера, скилла или HotM — покупать его рано.
    // К нему ведёт свой шаг («Revenant Horror 7 → 8 … Откроет: Halberd of the Shredded»), отдельный «Купить» не показываем.
    // Первый тир ветки (best < 0) остаётся целью: с ним понятно, зачем вообще качать слеера.
    if (best >= 0 && !req.ok && lockStepId(next.req)) continue;
    const buyCost = owned ? 0 : tierPrice(next);
    // что у игрока на этой ступени на самом деле: у брони Kuudra — сет под игрока, у ступени класса — засчитанный прежний сет
    const have = best >= 0 ? (l.kind === 'kuudra-armor' ? tierLabel(l, best, kfam) : st.heldTier(best)).name : null;
    // сет другой роли у игрока есть, но классу не подходит (Shadow Assassin у мага): «X → Y» и почему — числами справочника;
    // сет не со своего пути, засчитанный за ступень (Shadow Assassin у танка вместо Old Dragon), — тоже с числами
    const cls = l.cls || null;
    const swap = best < 0 ? st.swap : st.offPath?.(best) ? st.heldTier(best) : null;
    // выше цели есть тир, который уже открыт, но пока не по карману (маг после F7 копит на Storm's Armor): назвать его с ценой
    const later = l.kind === 'kuudra-armor' ? null : l.tiers.slice(targetIdx + 1).map((t, k) => targetIdx + 1 + k).reverse().find(i => tierAccess(ctx, l, l.tiers[i]).ok && !affordableTier(ctx, l, st, i)) ?? null;
    // без рынка цель — начало цепочки крафтов (ladderTarget): открытый тир выше неё крафтится из прошлых, назвать, куда цепочка ведёт.
    // Только тир, который без вещей нижних не сделать (tierReachable): Wise Dragon Armor из Hardened Diamond не крафтят
    const chainTo = ctx.market || l.kind === 'kuudra-armor' ? null : l.tiers.slice(targetIdx + 1).map((t, k) => targetIdx + 1 + k).reverse().find(i => tierAccess(ctx, l, l.tiers[i]).ok && !tierReachable(ctx, l, i)) ?? null;
    // что игрок меняет этим шагом: сет взятой ступени (в том числе засчитанный сет не со своего пути) или сет не со своего пути, который
    // за ступень не засчитан («Shadow Assassin Armor → Old Dragon Armor»). Танк носит свой сет на босса, а зачищает в сете Berserk, Archer
    // или Mage (вики Tutorial: Tank Guide): такой сет — «оставь для зачистки». Сет взятой ступени — «можно продать»; незасчитанный сет
    // другого класса продать не советуем: класс в Dungeons меняют в любой момент
    const from = best >= 0 ? st.heldTier(best) : swap;
    const keepOld = clearingSet(cls, from?.set) ? from.name : null;
    // сеты, которые вики советует наравне с сетом ступени (armorAlt): «Для живучести вместо Shadow Assassin Armor подходит и Necromancer Lord Armor»;
    // на пути живучести наоборот — сет ступени годится для обоих путей (вики Healer Guide): «Вместо Necromancer Lord Armor подходит и Shadow Assassin Armor»
    const way = pick?.by === 'route' && altPick(tier, pick) ? pick.route : null;
    const altHints = way ? (tier.where && setPieces(ctx, tier.set) < 3 ? [ru`Вместо ${next.name} подходит и ${tier.name} (${tier.where})`] : [])
      : owned || altPick(tier, pick) ? [] : (tier.alt || []).filter(a => a.wiki && setPieces(ctx, a.set) < 3)
        .map(a => (a.route === 'ehp' ? ru`Для живучести вместо ${tier.name} подходит и ${a.name} (${a.where})` : ru`Вместо ${tier.name} подходит и ${a.name} (${a.where})`));
    // Самые важные ветки для текущего этапа среднего профиля — данжи и Kuudra
    const base = ({ 'Снаряжение': 64, 'Dungeons': 70, 'Crimson Isle и Kuudra': 62, 'Slayers': 46, 'Mining': 36, 'Garden': 34, 'Fishing': 30 }[l.cat] ?? 40) - (best < 0 && l.kind !== 'kuudra-armor' && l.cat !== 'Dungeons' ? 6 : 0);
    const items = next.ids || (next.set ? SLOTS.map(s => tx`${next.set}_${s}`) : l.families ? SLOTS.map(s => tx`${next.prefix}${kfam || l.families[0]}_${s}`) : []);
    // Меч против слеера при сильном луке (Juju, Terminator): лук и ближний бой — разные стили, меч не обязателен.
    // Кинжалы Inferno Demonlord исключение: без нужной Attunement урон по щиту босса режется на 99%
    const bowAlt = l.style === 'melee' && l.cat === 'Slayers' && l.id !== 'blaze-slayer-weapon' && bow?.top;
    // Крафт из материалов по живым ценам (справочник, catalog/price.js) заметно дешевле готовой вещи — шаг «скрафтить»:
    // Hardened Diamond Armor на аукционе ~1,9 млн, а из 24 Enchanted Diamond ~31 тыс.
    const craft = ctx.market && buyCost && !owned ? craftDeal(ctx, next.ids ? [next.ids[0]] : items) : null;
    const crafted = craft && craft.cost < buyCost * 0.8 ? craft : null;
    const cost = crafted ? crafted.cost : buyCost;
    // без рынка — вещь ступени, которую игрок может сделать сейчас (из своей вещи прошлой ступени или с нуля)
    const via = !ctx.market && l.kind !== 'kuudra-armor' && !pick ? reachableVariant(ctx, l, targetIdx) : null;
    // путь живучести виден по своему сету: «у тебя есть Necromancer Lord Armor (с F6), до него — Superior Dragon Armor»
    const routeOwn = way ? routeOf(ctx, l) : null;
    // без рынка сет ступени — долгий дроп: у сета наравне, который выбран вместо него, и у самой ступени, когда замены нет (магу Wise Dragon)
    const longOf = pick?.by === 'long' && altPick(tier, pick) ? pick.long : !pick && !via && /^(starter|dungeon)-armor$/.test(l.id) ? longDrop(ctx, tier.set) : '';
    add({
      id: tx`gear-${l.id}`, cat: l.cat, priority: base + (req.ok ? 8 : -12) - (bowAlt ? 15 : 0), effort: cost ? 'монеты' : 'часы',
      title: owned ? ru`${l.titleRu}: надень свой ${next.name}` : best >= 0 ? tx`${l.titleRu}: ${have} → ${via ? via.name : next.name}` : swap ? tx`${l.titleRu}: ${swap.name} → ${next.name}` : ru`${l.titleRu}: начни с ${via ? via.name : next.name}`,
      why: owned ? tx`${capFirst(next.note)}.${req.ok ? '' : ru` Сначала ${req.text}.`}`
        : tx`${capFirst(next.note)}.${way === 'ehp' ? (have ? ru` Путь живучести (EHP): после ${have} — ${next.name}.` : routeOwn && routeOwn.set !== next.set ? ru` Путь живучести (EHP): у тебя есть ${routeOwn.name} (${routeOwn.where}), до него — ${next.name}.` : ru` Путь живучести (EHP).`) : ''}${longOf ? longNote(ctx, getCatalog()?.items?.[`${tier.set}_CHESTPLATE`] ? setName(tier.set) : tier.name, tier.set, longOf) : ''}${swap ? classWhy(cls, swap, next) : ''}${req.ok ? '' : ru` Сначала ${req.text}.`}${cost ? ru` Цена сейчас ~${fmtCoins(cost)}.` : ''}${later != null ? ru` Дальше — ${l.tiers[later].name} (~${fmtCoins(tierPrice(l.tiers[later]))}), когда хватит денег.` : ''}${chainTo != null ? ru` Дальше по цепочке крафтов — до ${l.tiers[chainTo].name}.` : ''}`,
      how: [
        // Без рынка: где добыть (сет из крафта — материалы всех частей, иначе по первой части: у частей один источник), или у какого NPC купить
        !req.ok ? tx`Сначала выполни требования: ${req.text}.` : owned ? null : !ctx.market && items.length ? (() => {
          const h = ctx.obtain(via?.id || items[0]); const nm = via ? via.name : next.name;
          if (h?.kind === 'npc') return ru`Купить у NPC ${h.npcName}: ${nm}`;
          const mats = !via && next.set && (!h || h.kind === 'craft') ? setMaterials(ctx, items) : null;
          return mats ? ru`Добыть: ${nm} — скрафтить весь сет: ${mats.text}${mats.req ? ru` (нужно: ${mats.req})` : ''}` : ru`Добыть: ${nm} — ${h?.text || 'добыть самому'}`;
        })()
          : crafted ? ru`Скрафтить: ${next.name} — материалы ~${fmtCoins(crafted.cost)}${crafted.req ? ru` (${crafted.req})` : ''}; готовая на Auction House ~${fmtCoins(buyCost)}`
          : cost ? ru`Купить: ${next.name} — ~${fmtCoins(cost)} на Auction House` : ru`Получить: ${next.name}`,
        ...(owned ? [ru`${next.name} у тебя уже есть: надень, когда выполнишь требования`] : []),
        ...(l.kind === 'kuudra-armor' && ctx.market ? ['Следующий тир можно получить и престижем: часть с 10 звёздами улучшается у кузнеца (Blacksmith) за эссенцию Crimson, Kuudra Teeth и монеты — часто дешевле, чем покупать готовый сет'] : []),
        ...altHints,
        ...(keepOld ? [ru`${keepOld} оставь для зачистки: свой сет танк надевает на босса`]
          : best >= 0 && !via?.eats ? [ctx.market ? ru`Старое снаряжение (${have}) можно продать, когда перейдёшь на новое` : ru`Старое снаряжение (${have}) можно продать NPC, когда перейдёшь на новое`] : []),
        ...(bowAlt ? [ru`У тебя есть ${bow.name}: лук — свой стиль игры. Если ходишь на этого босса с луком, меч можно не брать; он нужен для ближнего боя`] : []),
      ].filter(Boolean),
      items,
      cost: cost || undefined,
      payoff: next.note,
      link: 'gear',
      mapNode: tx`ladder:${l.id}:${targetIdx}`,
    });
  }
}

/** Без рынка — материалы крафта всего сета по справочнику: { text: «Holy Dragon Fragment ×240 (падает с Holy Lost Adventurer)», req, ids }
 * (у шлема 50, у нагрудника 80…); у материала — откуда он падает сейчас (plan/feasible.js itemWay: открытый способ, а не дракон в 16%
 * призывов; way: false — без этого). null — какую-то часть не скрафтить */
function setMaterials(ctx, ids, { way = true } = {}) {
  const cat = getCatalog();
  if (!cat?.items || !ids.length) return null;
  const sum = new Map();
  let req = '';
  for (const id of ids) {
    const s = itemSources(cat, id).find(x => x.kind === 'craft');
    if (!s?.inputs?.length) return null;
    for (const x of s.inputs) sum.set(x.id, (sum.get(x.id) || 0) + (x.count || 1));
    if (!req && s.req) req = String(s.req).replace(/^Requires:?\s*/, '');
  }
  const o = { market: false, style: 'farm', price: () => 0, liquid: ctx.liquid || 0 };
  const from = id => {
    const w = way ? itemWay(ctx, id, o) : null;
    const mob = w?.kind === 'drop' ? String(cat.nodes?.[`mob:${w.by}`]?.name || '').replace(/§./g, '') : '';
    return mob ? ru` (падает с ${mob})` : '';
  };
  return { text: [...sum].map(([id, n]) => tx`${ctx.name(id)} ×${n}${from(id)}`).join(', '), req, ids: [...sum.keys()] };
}
/** Почему сет ступени без рынка — долгий дроп: «Old Dragon Armor — долгий дроп: на весь сет Old Dragon Fragment ×240 (падает с «Old Ender
 * Dragon», а он появляется в 16% призывов: в среднем раз в 6 призывов…)» — сколько нужно на сет и почему это долго (itemPath) */
function longNote(ctx, name, set, long) {
  const mats = setMaterials(ctx, SLOTS.map(sl => `${set}_${sl}`).filter(id => getCatalog()?.items?.[id]), { way: false });
  if (!mats) return ru` ${name} — долгий дроп (${long.reason}).`;
  // материал один и он же долгий — его причина без «нужен …»; иначе причина целиком (какой материал)
  const one = mats.ids.length === 1 && mats.ids[0] === long.via && long.why;
  return ru` ${name} — долгий дроп: на весь сет ${mats.text} (${one ? long.why : long.reason}).`;
}

// Себестоимость крафта вещей ступени по справочнику и живым ценам: { cost, req } или null, если хоть одну не скрафтить
function craftDeal(ctx, ids) {
  const cat = getCatalog();
  if (!cat || !ids.length) return null;
  const market = { info: x => { const p = ctx.price(x); return p > 0 ? { quote: { buy: p } } : null; } };
  let cost = 0, req = null;
  for (const id of ids) {
    const c = priceCard(id, cat, market, { depth: 2 })?.craft;
    if (!c?.cost) return null;
    cost += c.cost;
    const r = String(cat.sources?.[c.via]?.req || '').replace(/^Requires:?\s*/, '');
    if (r && !req) req = /[IVX]+$/.test(r) && !/Slayer|HotM/.test(r) ? ru`нужна коллекция ${r}` : ru`нужно: ${r}`;
  }
  return { cost, req };
}

const isDungeonItem = it => /DUNGEON/.test((it.lore?.[it.lore.length - 1] || '').replace(/§./g, ''));
const setOf = id => String(id || '').replace(/_(HELMET|CHESTPLATE|LEGGINGS|BOOTS)$/, '');
/** Сеты, которые шаг «Первая боевая броня» или «Броня для данжей» велит сменить (Shadow Assassin у мага: «X → Y» по стату класса):
 * в них не вкладываемся — ни звёзд и книг, ни гемов (иначе советы спорят: «смени сет» и тут же «доведи его до максимума») */
export function replacedSets(ctx) {
  const out = new Set();
  for (const id of ['starter-armor', 'dungeon-armor']) {
    const l0 = LADDERS.ladders.find(x => x.id === id);
    const l = l0 && classLadder(ctx, l0);
    if (!l || !relevant(ctx, l)) continue;
    const st = ladderState(ctx, l);
    // что шаг велит сменить (как from в ladderRules); танк зачищает в сете Berserk, Archer или Mage (Shadow Assassin): такой сет не заменён,
    // его улучшения нужны
    const from = st.best < 0 ? st.swap : st.offPath?.(st.best) ? st.heldTier(st.best) : null;
    const s = from && !clearingSet(l.cls, from.set) ? from : null;
    if (s?.set && st.best < l.tiers.length - 1) out.add(s.set);
  }
  return out;
}

/** Доводка основного снаряжения: надетая броня + лучшее оружие из лестниц. */
export function upgradeRules(ctx, add) {
  const m = ctx.m;
  const main = [];
  const usable = it => itemAccess(it, m, { items: ctx.opts?.items }).ok;
  // Надетая броня может быть фермерской/шахтёрской — книги Hot Potato ей бесполезны.
  // Для доводки берём боевую броню: надетую, если она боевая, иначе лучший сет для данжей из хранилищ.
  const replaced = replacedSets(ctx);
  for (const it of m.inv?.armor || []) if (it?.id && usable(it) && !GATHERING_ARMOR.test(it.id) && !replaced.has(setOf(it.id))) main.push(it);
  // Если надет не сет Wither, а он есть в гардеробе — качать надо его (смешанный сет тоже считается)
  const allowedPieces = items => (items || []).map(it => it?.id && usable(it) ? it : null);
  const dlo = dungeonLoadout({ ...m, inv: { ...m.inv, armor: allowedPieces(m.inv?.armor), wardrobeSets: (m.inv?.wardrobeSets || []).map(set => ({ ...set, items: allowedPieces(set.items) })) } });
  if (dlo && !main.some(it => witherFamily(it.id)) && dlo.wither >= 3) {
    main.length = 0;
    for (const p of dlo.pieces) if (!GATHERING_ARMOR.test(p.item.id) && !replaced.has(setOf(p.item.id))) main.push(p.item);
  }
  if (!main.length) {
    const dl0 = LADDERS.ladders.find(x => x.kind === 'armor' && x.cat === 'Dungeons');
    const dl = dl0 && classLadder(ctx, dl0);
    const st = dl ? ladderState(ctx, dl) : { best: -1 };
    if (st.best >= 0) {
      const t = st.heldTier(st.best);
      const set = [t.set, ...(t.altSets || [])].find(x => setPieces(ctx, x) >= 3 && !replaced.has(x));
      for (const slot of SLOTS) { const it = copiesOf(ctx.owned, `${set}_${slot}`).find(usable); if (it) main.push(it); }
    }
  }
  // лучшее оружие: верхний полученный тир лестниц оружия, актуальных для профиля
  for (const l of LADDERS.ladders.filter(x => x.kind === 'weapon' && relevant(ctx, x) && x.cat === 'Dungeons')) {
    const { best } = ladderState(ctx, l);
    if (best < 0) continue;
    const id = tierOwnIds(l.tiers[best]).find(i => copiesOf(ctx.owned, i).some(usable));
    const it = id && copiesOf(ctx.owned, id).find(usable);
    if (it) main.push(it);
  }
  if (!main.length) return;

  const lines = [];
  let cost = 0;
  const items = new Set();
  const masterDone = Object.values(m.dungeons?.masterFloors || {}).some(v => v > 0);
  // Есть константы NEU — точный чек-лист из того же движка, что и в карточке предмета (с ценой каждого шага)
  const constants = ctx.opts?.constants;
  const engine = constants?.enchants && constants?.essencecosts;
  for (const it of main) {
    if (engine) {
      let plan = null;
      try { plan = planItemUpgrades(it, { constants, getItem: () => null, priceOf: ctx.price, petPriceOf: () => 0, member: ctx.m }); } catch { plan = null; }
      if (plan) {
        // Гемы — отдельным шагом «Гемы в снаряжении» (качество под бюджет), здесь не повторяем
        const top = plan.todo.filter(st => st.group !== 'gems' && !st.locked && st.cost != null && st.cost > 0).slice(0, 4);
        if (!top.length) continue;
        for (const st of top) { if (ctx.market) cost += st.cost; for (const p of st.parts || []) if (p.id && !p.id.startsWith('ESSENCE_')) items.add(p.id); }
        lines.push(ru`${it.name || ctx.name(it.id)} (прокачано на ${plan.score}%): ${top.map(st => (ctx.market ? tx`${st.title} ~${fmtCoins(st.cost)}` : st.title)).join('; ')}${plan.todo.length > top.length ? ru` · ещё ${plan.todo.length - top.length} ${plural(plan.todo.length - top.length, 'шаг', 'шага', 'шагов')} в карточке предмета` : ''}`);
        continue;
      }
    }
    const fixes = [];
    if (!it.recomb && ['LEGENDARY', 'MYTHIC', 'EPIC'].includes(it.rarity)) {
      fixes.push('Recombobulator 3000'); cost += ctx.price('RECOMBOBULATOR_3000'); items.add('RECOMBOBULATOR_3000');
    }
    const hpb = it.hpb || 0;
    if (hpb < 10) { fixes.push(tx`Hot Potato Book ×${10 - hpb}`); cost += ctx.price('HOT_POTATO_BOOK') * (10 - hpb); items.add('HOT_POTATO_BOOK'); }
    if (hpb < 15) { const n = Math.min(5, 15 - Math.max(10, hpb)); fixes.push(tx`Fuming Potato Book ×${n}`); cost += ctx.price('FUMING_POTATO_BOOK') * n; items.add('FUMING_POTATO_BOOK'); }
    if (isDungeonItem(it)) {
      const stars = it.stars || 0;
      if (stars < 5) fixes.push(ru`звёзды ${stars}/5 за эссенцию (Wither/Undead/Dragon — смотри в меню улучшения)`);
      else if (stars < 10 && masterDone) {
        const need = MASTER_STARS.slice(stars - 5);
        fixes.push(tx`Master Stars ${stars - 5}/5`);
        for (const s of need) { cost += ctx.price(s); items.add(s); }
      }
    }
    const isWeapon = !/(HELMET|CHESTPLATE|LEGGINGS|BOOTS)$/.test(it.id);
    if (isWeapon && !Object.keys(it.enchants || {}).some(e => e.startsWith('ultimate_'))) fixes.push('ультимативное зачарование');
    if (fixes.length) lines.push(tx`${it.name || it.id}: ${fixes.join(', ')}`);
  }
  if (!lines.length) return;
  if (!ctx.market) cost = 0; // рынка нет: цена ничего не говорит, материалы добывают
  add({
    id: 'gear-upgrades', cat: 'Снаряжение', priority: 64, effort: ctx.market ? 'монеты' : 'нужно добыть',
    title: ru`Доведи основное снаряжение до максимума (${lines.length} ${lines.length === 1 ? 'предмет' : lines.length < 5 ? 'предмета' : 'предметов'})`,
    why: ru`Улучшения уже имеющихся вещей почти всегда дешевле, чем следующий сет, а прибавка к урону и защите заметная.${cost ? ru` Всего ~${fmtCoins(cost)}.` : ''}`,
    how: lines,
    items: [...items],
    cost: cost || undefined,
    payoff: 'Больше урона и защиты без смены сета',
    link: 'gear',
  });
}

// С чего начать Equipment для боя, по слотам. Arachne's (без требований) и Ender (Combat 12) — дроп мобов, привязаны к профилю: их добывают сами.
// Molten (Combat 22) сильнее, но он из сундуков Kuudra (~1% на часть): его советуем купить, а без рынка остаётся Ender.
// Требования — itemAccess, откуда падает и с каким шансом — карточка справочника
const ARACHNE = ['ARACHNE_NECKLACE', 'ARACHNE_CLOAK', 'ARACHNE_BELT', 'ARACHNE_GLOVES'];
const ENDER = ['ENDER_NECKLACE', 'ENDER_CLOAK', 'ENDER_BELT', 'ENDER_GAUNTLET'];
const MOLTEN = ['MOLTEN_NECKLACE', 'MOLTEN_CLOAK', 'MOLTEN_BELT', 'MOLTEN_BRACELET'];
const SLOT_RU = ['ожерелье', 'плащ', 'пояс', 'перчатки'];
const slotOfType = t => (/NECKLACE/.test(t) ? 0 : /CLOAK/.test(t) ? 1 : /BELT/.test(t) ? 2 : /GLOVES|BRACELET/.test(t) ? 3 : -1);

/** Откуда вещь по карточке справочника: «Enderman, 2,5%»; null — в этом режиме её не добыть, '' — справочник не подключён */
function dropText(ctx, id) {
  const cat = getCatalog();
  if (!cat?.items?.[id]) return '';
  const { sources } = sourcesFor(id, cat, ctx.m.gameMode);
  // моб именно этого режима (Enderman на острове Stranded) важнее общего
  const s = sources.filter(x => x.kind === 'drop').sort((a, b) => Number(!!b.modes) - Number(!!a.modes) || (b.chance || 0) - (a.chance || 0))[0] || sources[0];
  if (!s) return null;
  const mob = s.kind === 'drop' && String(s.mobName || cat.nodes?.[`mob:${s.by}`]?.name || '').replace(/§.| \(Stranded\)$/g, '');
  return mob ? tx`${mob}${s.chance ? tx`, ${String(+(s.chance * 100).toFixed(2)).replace('.', ',')}%` : ''}` : s.text || '';
}

/** Слоты Equipment, для которых у игрока уже есть вещь вне надетого (Wardrobe, хранилища): slot → вещь */
function ownedEquipBySlot(ctx) {
  const out = new Map();
  const list = ctx.gear?.equipment || [];
  for (const it of list) {
    if (!it?.id || it.where === 'Экипировка' || !itemAccess(it, ctx.m, { items: ctx.opts?.items }).ok) continue;
    const s = slotOfType(String(it.type || ''));
    if (s >= 0 && !out.has(s)) out.set(s, it);
  }
  return out;
}

export function equipmentRules(ctx, add) {
  if (ctx.m.inv?.apiDisabled) return;
  const eq = ctx.m.inv?.equipment || [];
  const empty = [0, 1, 2, 3].filter(i => !eq[i]?.id || !itemAccess(eq[i], ctx.m, { items: ctx.opts?.items }).ok);
  if (!empty.length) return;
  // Пустой слот, а вещь для него уже есть (данжевый набор в Wardrobe и т. п.): надеть, а не покупать Molten
  const owned = ownedEquipBySlot(ctx);
  const have = empty.filter(i => owned.has(i));
  const none = empty.filter(i => !owned.has(i));
  if (have.length) {
    add({
      id: 'gear-equipment-wear', cat: 'Снаряжение', priority: 40, effort: 'минуты',
      title: ru`Надень Equipment из Wardrobe: пусто ${have.length} из 4`,
      why: 'Ожерелье, плащ, пояс и перчатки дают статы так же, как броня. Вещи для этих слотов у тебя уже есть.',
      how: have.map(i => tx`${SLOT_RU[i]}: ${owned.get(i).name || owned.get(i).id}${owned.get(i).where ? tx` (${owned.get(i).where})` : ''}`),
      items: have.map(i => owned.get(i).id),
      link: 'gear',
    });
  }
  if (!none.length) return;
  const island = profileMode(ctx.m.gameMode).id === 'island';
  const can = id => itemAccess({ id }, ctx.m, { items: ctx.opts?.items }).ok;
  const buy = ctx.market ? none.map(i => MOLTEN[i]).filter(can) : [];
  // Stranded: своего Enderman остров знает, остального из The End и Spider's Den там нет — берём только то, что справочник разрешает в этом режиме
  const drops = set => none.map(i => set[i]).filter(can).map(id => ({ id, from: dropText(ctx, id) })).filter(x => x.from !== null && (!island || x.from));
  const ender = buy.length ? [] : drops(ENDER), farm = buy.length || ender.length ? ender : drops(ARACHNE);
  const ids = buy.length ? buy : farm.map(x => x.id);
  if (!ids.length) return;
  // части с одного моба — одной строкой
  const byMob = new Map();
  for (const x of farm) byMob.set(x.from, [...(byMob.get(x.from) || []), ctx.name?.(x.id) || x.id]);
  const ways = [...byMob].map(([from, names]) => tx`${names.join(', ')}${from ? tx` — ${from}${names.length > 1 ? ' на каждую' : ''}` : ''}`);
  add({
    id: 'gear-equipment', cat: 'Снаряжение', priority: buy.length ? 70 : 52, effort: buy.length ? 'минуты, нужны монеты' : 'часы',
    title: ru`Заполни пустые слоты экипировки: ${none.length} из 4`,
    why: 'Ожерелье, плащ, пояс и перчатки дают статы так же, как броня. Пустой слот — потерянные характеристики.',
    how: [
      ...(buy.length ? ['Для боя купи Molten на Auction House: каждая часть даёт Strength, Health и Defense']
        : island ? ways
          : ender.length ? ['Для боя начни с Ender: на End Island его статы удваиваются', ...ways]
            // вики Arachne's_Keeper: снаряды и магия на него не действуют; четыре части с бонусом набора дают +60 Health и +40 Defense — как четыре Ender
            : ['До Combat 12 подойдёт Arachne\'s Equipment, требований у него нет. Arachne\'s Keeper в Spider\'s Den бей мечом: стрелы и магия на него не действуют', ...ways,
              'С Combat 12 — Ender с мобов The End: статы как у полного набора Arachne\'s, а на End Island удваиваются']),
      // вики White Belt: первая награда Dojo, очков не требует; на Crimson Isle пускают с Combat 22
      ...(none.includes(2) && !island && (ctx.m.skills?.combat?.level || 0) >= 22 ? ['Пояс можно получить и бесплатно: White Belt — первая награда Dojo на Crimson Isle, от очков он растёт до Black Belt'] : []),
      island ? 'Под занятие — свой набор: блок Equipment в гайдах Farming, Fishing и слееров' : 'Под занятие — свой набор: блок Equipment в гайдах Mining, Farming, Fishing, Dungeons и слееров',
    ],
    items: ids,
    // Цена покупки на пустые слоты: без неё шаг выглядел бесплатным и вставал наверх даже на пустом профиле
    cost: buy.map(id => ctx.price(id)).filter(Boolean).reduce((x, p) => x + p, 0) || undefined,
    link: 'gear',
  });
}

/** План гемов: из разбора снаряжения (ядро считает его по ценам покупки) или здесь же по ценам плана */
export function gemsOf(ctx) {
  if (ctx.gear?.gems) return ctx.gear.gems;
  const costs = ctx.opts?.constants?.gemstonecosts;
  if (!costs || !ctx.gear) return null;
  const buy = typeof ctx.opts?.buyPrice === 'function' ? id => Number(ctx.opts.buyPrice(id)) || ctx.price(id) : ctx.price;
  try {
    return gemPlan(gemCandidates(ctx.gear, ctx.m, classify, ctx.opts?.items), { costs, price: buy, sell: ctx.price, market: ctx.market, coins: ctx.liquid, stock: ctx.m.inv?.sacks, stats: ctx.power?.world || null });
  } catch { return null; }
}

/** Гемы: пустые и закрытые слоты, камень не под роль — самые выгодные шаги под бюджет игрока */
export function gemRules(ctx, add) {
  const g0 = gemsOf(ctx);
  // в сет, который велено сменить (replacedSets), камни не советуем
  const replaced = g0?.moves?.length ? replacedSets(ctx) : new Set();
  const keep = it => !replaced.has(setOf(it.itemId || it.id));
  const slots = replaced.size ? (g0.items || []).filter(keep).flatMap(it => it.slots || []) : null;
  const g = replaced.size ? { ...g0, moves: g0.moves.filter(keep), summary: { ...g0.summary, empty: slots.filter(x => !x.locked && !x.current).length, locked: slots.filter(x => x.locked).length } } : g0;
  if (!g?.moves?.length) return;
  const s = g.summary;
  if (ctx.market) {
    // Те же шаги, что «выгодные шаги» в Снаряжении: в пределах 20% денег; не хватает ни на один — просто самые выгодные
    const priced = g.moves.filter(m => m.cost != null), afford = priced.filter(m => m.inBudget);
    const top = (afford.length ? afford : priced).slice(0, 5);
    if (!top.length) return;
    const cost = top.reduce((n, m) => n + m.cost, 0);
    const holes = s.empty + s.locked;
    add({
      id: 'gear-gems', cat: 'Снаряжение', priority: s.empty ? 60 : 48, effort: 'минуты, нужны монеты',
      title: holes ? ru`Гемы: ${holes} ${plural(holes, 'пустой или закрытый слот', 'пустых или закрытых слота', 'пустых или закрытых слотов')} в снаряжении` : ru`Гемы: поднять качество камней в снаряжении`,
      why: ru`Камень в слоте даёт стат вещи навсегда. Самые выгодные ${top.length} ${plural(top.length, 'шаг', 'шага', 'шагов')} — ~${fmtCoins(cost)} на Bazaar.${afford.length ? ' Качество подобрано под твои деньги.' : ' Пока дороже 20% твоих денег: вернись к шагу позже.'}`,
      how: [
        ...top.map(m => tx`${m.item}, ${m.typeRu} слот: ${m.locked ? ru`открыть слот и вставить ` : m.current ? tx`${m.current} → ` : ru`вставить `}${m.name} (${m.text})${m.have ? ru` — камень уже есть` : ''}${m.cost ? tx` ~${fmtCoins(m.cost)}` : ''}`),
        'Вставить и снять камень — Gemstone Grinder у Geo в Dwarven Mines (Dwarven Village). Снять платно, камень возвращается',
      ],
      items: [...new Set(top.map(m => m.id))],
      cost,
      payoff: 'Больше статов на тех же вещах',
      link: 'gear',
    });
  } else {
    const top = g.moves.filter(m => !m.locked || !m.unlock?.items?.length).slice(0, 5);
    if (!top.length || !(s.empty + s.locked)) return;
    add({
      id: 'gear-gems', cat: 'Снаряжение', priority: 44, effort: 'нужно добыть',
      title: ru`Гемы: ${s.empty + s.locked} ${plural(s.empty + s.locked, 'пустой слот', 'пустых слота', 'пустых слотов')} в снаряжении`,
      why: 'Камни добываются в Crystal Hollows и крафтятся: 80 штук дают камень следующего качества. Fine — уже хорошая прибавка.',
      how: [
        ...top.map(m => tx`${m.item}, ${m.typeRu} слот: ${m.name} (${m.text})`),
        'Вставить камень — Gemstone Grinder у Geo в Dwarven Mines (Dwarven Village)',
      ],
      items: [...new Set(top.map(m => m.id))],
      link: 'gear',
    });
  }
}
