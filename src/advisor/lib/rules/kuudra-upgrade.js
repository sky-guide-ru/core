// Улучшение своей брони Kuudra (Crimson / Aurora / Terror / Fervor / Hollow) на следующий тир.
// Механика (Hypixel SkyBlock Wiki, страница Crimson Armor, проверено 2026-11-23 и 2026-12-26):
//  - из платных сундуков Kuudra падают только части Basic;
//  - следующий тир получается «престижем» части у кузнеца (Blacksmith), когда на ней 10 звёзд;
//  - после престижа звёзды сбрасываются;
//  - цена престижа одной части: Basic→Hot 150 эссенции Crimson + 10 Kuudra Teeth + 2 млн,
//    Hot→Burning 800 + 20 + 5 млн, Burning→Fiery 4500 + 50 + 10 млн, Fiery→Infernal 25 500 + 80 + 20 млн;
//  - носить тир можно с Combat 22/27/32/37/42 и после прохождения Kuudra того же тира.
// Цены звёзд берутся из constants/essencecosts NEU (у всех пяти семейств они одинаковые).
import { fmtCoins, plural } from '../util.js';
import { armorLoadouts } from '../loadouts.js';
import { SLOTS, KUUDRA_TIERS, KUUDRA_PRESTIGE, kuudraFamilyName } from '../../../catalog/armor.js';
import { CRAFT_WORTH } from '../../../catalog/price.js';
import { MATRIARCH } from '../../../catalog/buffs.js';
import { ownedCount } from '../../../lib/owned.js';
import { ru } from '../../../../i18n/msg.js';
import { tx } from '../../../../i18n/msg.js';

export const KUUDRA_PREFIX = KUUDRA_TIERS.map(t => t.prefix);
export const KUUDRA_TIER_RU = KUUDRA_TIERS.map(t => t.name);
const KUUDRA_RUN = KUUDRA_TIERS.map(t => t.key);
export const PRESTIGE = KUUDRA_PRESTIGE;
const WEAR_COMBAT = KUUDRA_TIERS.map(t => t.combat);
const SLOT_RU = { HELMET: 'шлем', CHESTPLATE: 'нагрудник', LEGGINGS: 'поножи', BOOTS: 'ботинки' };

export const kuudraSetName = (fam, tier) => tx`${tier ? `${KUUDRA_TIER_RU[tier]} ` : ''}${kuudraFamilyName(fam)}`;

/** Семейство и тир, которых у игрока больше всего частей (лучший тир важнее) */
export function ownKuudraSet(ctx, families) {
  let best = null;
  for (let t = KUUDRA_PREFIX.length - 1; t >= 0; t--) {
    for (const fam of families) {
      const pieces = SLOTS.filter(s => ctx.owned.has(`${KUUDRA_PREFIX[t]}${fam}_${s}`)).length;
      if (pieces >= 3 && (!best || (t === best.tier && pieces > best.pieces))) best = { fam, tier: t, pieces };
    }
    if (best) return best;
  }
  return null;
}

/** Essence, Heavy Pearl и монеты, чтобы поднять часть тира t со звёзд from до 10 */
function starsCost(ess, from) {
  const out = { essence: 0, pearls: 0, coins: 0 };
  if (!ess) return out;
  for (let i = from + 1; i <= 10; i++) {
    out.essence += Number(ess[i] || 0);
    for (const s of ess.items?.[i] || []) {
      const [id, n] = String(s).split(':');
      if (id === 'SKYBLOCK_COIN') out.coins += Number(n) || 0;
      else if (id === 'HEAVY_PEARL') out.pearls += Number(n) || 0;
    }
  }
  return out;
}

const pieceId = (t, fam, slot) => `${KUUDRA_PREFIX[t]}${fam}_${slot}`;

/** Что уйдёт, чтобы поднять часть с тира from (на ней stars звёзд) до target: звёзды до 10 и престиж на каждом тире.
 * known: false — таблицы звёзд нет (NEU не загружен), сумма неполная */
function climb(ctx, fam, slot, from, target, stars = 0) {
  const up = { essence: 0, teeth: 0, pearls: 0, coins: 0, steps: [], known: true };
  for (let t = from; t < target; t++) {
    const ess = ctx.data?.essenceCosts?.[pieceId(t, fam, slot)], starsFrom = t === from ? stars : 0, sc = starsCost(ess, starsFrom), pr = PRESTIGE[t];
    if (!ess && starsFrom < 10) up.known = false;
    up.essence += sc.essence + pr.essence; up.pearls += sc.pearls; up.coins += sc.coins + pr.coins; up.teeth += pr.teeth;
    up.steps.push({ tier: t, starsFrom, stars: sc, prestige: pr });
  }
  return up;
}
/** Монеты за подъём вместе с материалами (Bazaar, цена покупки); 0 — сумма неизвестна: нет цены материала или таблицы звёзд */
function climbCost(ctx, up) {
  const of = ctx.buy || ctx.price, ep = of('ESSENCE_CRIMSON'), tp = of('KUUDRA_TEETH'), pp = of('HEAVY_PEARL');
  if (!up.known || (up.essence && !ep) || (up.teeth && !tp) || (up.pearls && !pp)) return 0;
  return up.essence * ep + up.teeth * tp + up.pearls * pp + up.coins;
}
/** Часть, которой у игрока нет. На рынке — самый дешёвый путь к ней: готовая или тиром ниже и поднять (only — начать именно с этого тира); без
 * рынка — Basic из платного сундука Kuudra и поднять. { tier, id, price, up, cost } или null: на Auction House нет ни готовой, ни той, которую можно
 * поднять */
function missingPart(ctx, fam, slot, target, only = null) {
  if (ctx.market === false) return { tier: 0, id: pieceId(0, fam, slot), price: 0, up: climb(ctx, fam, slot, 0, target), cost: 0 };
  const ways = [];
  for (let t = target; t >= 0; t--) {
    if (only != null && t !== only) continue;
    const id = pieceId(t, fam, slot), price = ctx.price(id), up = climb(ctx, fam, slot, t, target), more = climbCost(ctx, up);
    if (price > 0 && (t === target || more > 0)) ways.push({ tier: t, id, price, up, cost: price + more });
  }
  return ways.sort((a, b) => a.cost - b.cost)[0] || null;
}
/** Сет с нуля: все части одного тира, с которого выйдет дешевле всего, — так понятнее, чем набор из разных. null — ни на одном тире нет всех частей
 * или набор из разных дешевле на десятую часть: тогда каждую часть берут своим путём */
function freshStart(ctx, fam, target) {
  const sumOf = only => SLOTS.reduce((s, slot) => s + (missingPart(ctx, fam, slot, target, only)?.cost ?? Infinity), 0);
  const best = Array.from({ length: target }, (_, t) => ({ tier: t, cost: sumOf(t) })).sort((a, b) => a.cost - b.cost)[0];
  return best && Number.isFinite(best.cost) && best.cost <= sumOf(null) * 1.1 ? best.tier : null;
}
/** Своя часть этого слота: старшего тира, а из равных — самая прокачанная */
function ownPiece(ctx, fam, slot) {
  for (let t = KUUDRA_PREFIX.length - 1; t >= 0; t--) {
    const it = (ctx.owned.get(pieceId(t, fam, slot)) || []).slice().sort((a, b) => (b.stars || 0) - (a.stars || 0))[0];
    if (it) return { tier: t, it };
  }
  return null;
}

/**
 * План сета тира target: поднять свой (own — ownKuudraSet) или собрать с нуля (own = { fam, tier: -1 }: у игрока от сета части две или ни одной).
 * upgradeCost — поднять свои части и добрать недостающие самым дешёвым путём; buyCost — готовый сет (0 — какой-то части на Auction House нет);
 * cost — сколько выйдет дешевле всего (0 — цены нет или рынка нет); days — сколько дней без рынка копить Heavy Pearl (сверх своих).
 * @returns {{ fam, from, target, pieces: object[], totals, upgradeCost, buyCost, resale, buyNet, cheaper, cost, days, lines: string[] }}
 */
export function kuudraUpgradePlan(ctx, own, target) {
  const { fam, tier: from } = own, market = ctx.market !== false;
  const totals = { essence: 0, teeth: 0, pearls: 0, coins: 0, buyMissing: 0 };
  const pieces = [], start = from < 0 && market ? freshStart(ctx, fam, target) : null;
  let sum = 0, unpriced = false;
  const raise = up => {
    if (!up.steps.length) return;
    for (const k of ['essence', 'teeth', 'pearls', 'coins']) totals[k] += up[k];
    const c = climbCost(ctx, up);
    if (!c) unpriced = true;
    sum += c;
  };
  // Сет из гардероба, где лежат части этого семейства: недостающий слот там часто занят другой бронёй
  // (Warden Helmet + 3 части Crimson). Тогда эту часть покупать не надо — игрок её и не носит.
  const isFam = it => it?.id && new RegExp(`^(${KUUDRA_PREFIX.filter(Boolean).join('|')})?${fam}_`).test(it.id);
  const lo = armorLoadouts(ctx.m).filter(l => l.items.filter(isFam).length >= 3)
    .sort((a, b) => b.items.filter(isFam).length - a.items.filter(isFam).length || Number(b.equipped) - Number(a.equipped))[0];
  for (const [si, slot] of SLOTS.entries()) {
    const mine = ownPiece(ctx, fam, slot), other = !mine && lo?.items[si] && !isFam(lo.items[si]) ? lo.items[si] : null;
    if (mine?.tier >= target) { pieces.push({ slot, ready: true, id: pieceId(mine.tier, fam, slot), tier: mine.tier }); continue; }
    if (other) { pieces.push({ slot, other: true, name: other.name || ctx.name?.(other.id) || other.id }); continue; }
    if (!mine) {
      const way = missingPart(ctx, fam, slot, target, start);
      pieces.push({ slot, missing: true, way, buyId: way?.id || pieceId(target, fam, slot), price: way?.price || 0 });
      if (!way) { unpriced = true; continue; }
      totals.buyMissing += way.price; sum += way.price;
      raise(way.up);
      continue;
    }
    const stars = Math.min(10, Number(mine.it.stars || 0)), up = climb(ctx, fam, slot, mine.tier, target, stars);
    raise(up);
    pieces.push({ slot, id: pieceId(mine.tier, fam, slot), stars, steps: up.steps, attributes: mine.it.attributes || null });
  }
  const upgradeCost = unpriced ? 0 : sum;
  // Готовый сет для сравнения — только те части, что игрок носит из этого семейства; какой-то на Auction House нет — готового сета нет
  const ready = pieces.filter(p => !p.other && !p.ready).map(p => ctx.price(pieceId(target, fam, p.slot)));
  const buyCost = ready.length && ready.every(p => p > 0) ? ready.reduce((a, b) => a + b, 0) : 0;
  const resale = from < 0 ? 0 : pieces.filter(p => p.steps).reduce((s, p) => s + ctx.price(p.id), 0);
  const buyNet = buyCost ? Math.max(0, buyCost - resale) : 0;
  // Без рынка (Ironman, Stranded, Bingo) готовый сет не купить: только поднимать. С нуля — готовый, если возиться самому выгодно меньше чем на
  // пятую часть (как крафт в советах, CRAFT_WORTH) и на готовый хватает денег
  const self = from >= 0 ? !(buyNet && buyNet < upgradeCost * 0.9) : !buyCost || upgradeCost < buyCost * CRAFT_WORTH || (buyCost > (ctx.liquid || 0) && upgradeCost < buyCost * 0.95);
  const cheaper = market && ((!unpriced && !self) || (from < 0 && unpriced && buyCost)) ? 'buy' : 'upgrade';
  const cost = !market ? 0 : cheaper === 'buy' ? buyNet : upgradeCost || buyNet;
  const days = market ? 0 : Math.ceil(Math.max(0, totals.pearls - ownedCount(ctx.m.inv, MATRIARCH.item)) / MATRIARCH.perReset);

  const n = x => Math.round(x).toLocaleString('ru-RU');
  const targetName = kuudraSetName(fam, target);
  const lines = [];
  lines.push(ru`Всего на улучшение: ${n(totals.essence)} эссенции Crimson, ${n(totals.teeth)} Kuudra Teeth${totals.pearls ? tx`, ${n(totals.pearls)} Heavy Pearl` : ''} и ${fmtCoins(totals.coins)} монет${upgradeCost && market ? ru` — по ценам Bazaar ~${fmtCoins(upgradeCost)}` : ''}${totals.buyMissing && market ? ru` (с докупкой недостающих частей ~${fmtCoins(totals.buyMissing)})` : ''}`);
  for (const p of pieces) {
    if (p.ready) { lines.push(ru`${SLOT_RU[p.slot]}: уже есть ${kuudraSetName(fam, p.tier)}`); continue; }
    if (p.other) { lines.push(ru`${SLOT_RU[p.slot]}: в этом сете носишь ${p.name} — эту часть покупать не нужно`); continue; }
    if (p.missing) {
      lines.push(!market ? ru`${SLOT_RU[p.slot]}: части нет — ${kuudraSetName(fam, 0)} падает в платных сундуках Kuudra, потом подними её до ${KUUDRA_TIER_RU[target]}`
        : !p.way ? ru`${SLOT_RU[p.slot]}: части нет, и на Auction House её сейчас нет`
        : p.way.tier === target ? ru`${SLOT_RU[p.slot]}: части нет — купить ${targetName} ~${fmtCoins(p.price)}`
        : ru`${SLOT_RU[p.slot]}: части нет — купить ${kuudraSetName(fam, p.way.tier)} ~${fmtCoins(p.price)} и поднять до ${KUUDRA_TIER_RU[target]}`);
      continue;
    }
    const parts = p.steps.map(s => {
      const starTxt = s.starsFrom < 10 ? ru`звёзды ${s.starsFrom}→10 (${n(s.stars.essence)} эссенции${s.stars.pearls ? tx`, ${s.stars.pearls} Heavy Pearl` : ''})` : 'звёзды уже 10';
      return ru`${KUUDRA_TIER_RU[s.tier]}: ${starTxt}, затем престиж → ${KUUDRA_TIER_RU[s.tier + 1]} (${n(s.prestige.essence)} эссенции, ${s.prestige.teeth} зубов, ${fmtCoins(s.prestige.coins)})`;
    });
    const attrs = p.attributes && typeof p.attributes === 'object' ? Object.entries(p.attributes).filter(([, v]) => typeof v === 'number') : [];
    lines.push(tx`${SLOT_RU[p.slot]} (${p.stars}★): ${parts.join('; ')}${attrs.length ? ru` · атрибуты: ${attrs.map(([k, v]) => tx`${k} ${v}`).join(', ')}` : ''}`);
  }
  lines.push(HOW_LINE, ...whereLines(ctx, totals, days));
  const combat = ctx.m.skills?.combat?.level || 0;
  const runs = ctx.m.crimson?.kuudra?.[KUUDRA_RUN[target]] || 0;
  const wear = [combat < WEAR_COMBAT[target] && ru`Combat ${WEAR_COMBAT[target]} (у тебя ${combat})`, !runs && ru`пройти Kuudra ${KUUDRA_TIER_RU[target]}`].filter(Boolean);
  if (wear.length) lines.push(ru`Чтобы надеть ${targetName}, нужно: ${wear.join(' и ')}. Улучшать можно заранее`);
  if (buyCost && market) {
    lines.push(cheaper === 'buy'
      ? ru`Сейчас выгоднее купить готовый ${targetName} (~${fmtCoins(buyCost)}) и продать свой (~${fmtCoins(resale)}): выходит ~${fmtCoins(buyNet)} против ~${fmtCoins(upgradeCost)} за улучшение`
      : ru`Для сравнения: купить готовый ${targetName} ~${fmtCoins(buyCost)}${resale ? ru`, минус продажа своего ~${fmtCoins(resale)} = ~${fmtCoins(buyNet)}` : ''}${unpriced ? '' : ru`; улучшать свой — ~${fmtCoins(upgradeCost)}`}`);
  }
  return { fam, from, target, pieces, totals, upgradeCost, buyCost, resale, buyNet, cheaper, cost, days, lines };
}
const HOW_LINE = 'Как: звёзды и престиж ставятся в меню улучшения предмета у кузнеца (Blacksmith). Престиж доступен, когда на части 10 звёзд; после него звёзды обнуляются, поэтому качай по одному тиру';
/** Где брать материалы; без рынка — ещё и сколько дней копить Heavy Pearl (платные сундуки Fiery и Infernal дают её редко, это не в счёт) */
const whereLines = (ctx, totals, days) => (ctx.market === false ? [
  'Где брать: эссенция Crimson и Kuudra Teeth гарантированно падают из сундуков Kuudra (на высоких тирах больше)',
  ...(totals.pearls ? [ru`Heavy Pearl даёт The Matriarch на Crimson Isle, ${MATRIARCH.perReset} в реальные сутки${days > 1 ? tx`: осталось копить ~${days} ${plural(days, 'день', 'дня', 'дней')}` : ''}`] : []),
] : [ru`Где брать: эссенция Crimson и Kuudra Teeth гарантированно падают из сундуков Kuudra (на высоких тирах больше) и продаются на Bazaar${totals.pearls ? '; Heavy Pearl — Bazaar' : ''}`]);

/** «Как» для сета, которого у игрока ещё нет (план с нуля): name — сет с ролью, «Hot Terror Armor (лук)». Готовый — одной строкой, свой путь — с чего
 * начать, сколько выйдет и что понадобится */
export function kuudraFreshLines(ctx, plan, name) {
  const { fam, target, pieces, totals, upgradeCost, buyCost, cheaper, days } = plan, tier = KUUDRA_TIER_RU[target], need = pieces.filter(p => p.missing);
  const base = kuudraSetName(fam, 0), n = x => Math.round(x).toLocaleString('ru-RU');
  // с чего начать: сет одного тира или, когда тиры разные, части по именам
  const starts = new Set(need.map(p => p.way?.tier)), start = [...starts][0];
  const from = starts.size === 1 && start != null && start < target ? tx`${kuudraSetName(fam, start)} Armor` : need.map(p => p.way && ctx.name(p.way.id)).filter(Boolean).join(', ');
  if (cheaper === 'buy') return [
    ru`Купить: ${name} — ~${fmtCoins(buyCost)} на Auction House`,
    ...(target > 0 && upgradeCost && upgradeCost < buyCost * 0.95 ? [ru`Собрать самому из ${from} — ~${fmtCoins(upgradeCost)}: звёзды и престиж у кузнеца (Blacksmith)`] : []),
  ];
  const sum = ru`Понадобится: ${n(totals.essence)} эссенции Crimson, ${n(totals.teeth)} Kuudra Teeth${totals.pearls ? tx`, ${n(totals.pearls)} Heavy Pearl` : ''} и ${fmtCoins(totals.coins)} монет`;
  if (ctx.market === false) return [
    target > 0 ? ru`Добыть: части ${base} Armor падают в платных сундуках Kuudra, до тира ${tier} каждую поднимает кузнец` : ru`Добыть: части ${base} Armor падают в платных сундуках Kuudra`,
    ...(target > 0 ? [sum, HOW_LINE, ...whereLines(ctx, totals, days)] : []),
  ];
  // ни готового сета, ни частей, которые можно поднять
  if (!upgradeCost) return [ru`${name}: на Auction House сейчас нет. Части ${base} Armor падают в платных сундуках Kuudra${target > 0 ? ru`, до тира ${tier} каждую поднимает кузнец` : ''}`];
  return [
    ru`Дешевле собрать самому: ${from} на Auction House ~${fmtCoins(totals.buyMissing)}, затем поднять до тира ${tier} — всего ~${fmtCoins(upgradeCost)}`,
    buyCost ? ru`Готовый сет на Auction House — ~${fmtCoins(buyCost)}` : ru`Готового сета ${kuudraSetName(fam, target)} на Auction House сейчас нет`,
    sum, HOW_LINE, ...whereLines(ctx, totals, days),
  ];
}
