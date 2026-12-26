// Аксессуары и Accessory Power, питомцы, миньоны, коллекции, заработок и план покупок.
import KEY_PETS from '../../data/key-pets.json' with { type: 'json' };
import { GEAR_LADDERS as LADDERS, tierGearIds } from '../../../catalog/gear.js';
import { tamingCapPlan, RARITIES } from '../../../analysis/pet-score.js';
import { fmtCoins, fmtNum, plural, prettyId, petName, bestPets, petLevel, petTierIndex, PET_TIER_RU } from '../util.js';
import { powerChoice, powerGainText, apGain, stonePower } from '../../../calc/power-choice.js';
import { tuningPoints, tuningSpent } from '../../../calc/stats.js';
import { tuningPlan, tuningPlanLine, TUNING_SHIFT_GAIN } from '../../../calc/tuning-plan.js';
import { bagSlots } from '../../../calc/bag-slots.js';
import { TUNING_TEMPLATES } from '../../../catalog/tuning.js';
import { powerOf, STONES_PER_POWER } from '../../../catalog/powers.js';
import { RARITY, STAT_KEYS } from '../../../items-ru/lib/glossary.js';
import { ru } from '../../../../i18n/msg.js';
import { tx } from '../../../../i18n/msg.js';
import { canSellCopy } from '../../../lib/item-props.js';
import { collTier } from '../../../collections/index.js';
import { itemAccess } from '../../../calc/item-access.js';
import { methodTier, expectedPerHour } from '../../../market/methods.js';
import { placeClosed, sourcesFor, npcMenu } from '../../../catalog/modes.js';
// порядок способов без рынка: купить у NPC, скрафтить, Forge, выбить или добыть на своём острове, обменять, остальное
import { EASE } from '../../../lib/npc-shop.js';
import { itemPath } from '../../../plan/feasible.js';
import { getCatalog } from '../../../plan/catalog-link.js';
// Какой предмет дать питомцу и где его взять — таблицы гайда Taming (guides/taming.js), а не своя копия
import { growthBoostFor, petItemFor, petItemInfo, isMax as petAtMax } from '../../../guides/taming.js';

const pct = x => tx`${(Math.round(x * 1000) / 10).toString().replace('.', ',')}%`;
const statLine = d => Object.entries(d).map(([k, v]) => [k, Math.round(v)]).filter(([, v]) => v)
  .map(([k, v]) => tx`${v > 0 ? '+' : '−'}${Math.abs(v)} ${STAT_KEYS[k] || k}`).join(', ');
const powerName = m => powerOf(m.selectedPower)?.name || prettyId(m.selectedPower);

/** Расчёт для шага: что дадут статы от прибавки Accessory Power при своей Power и своём оружии. Power не выбрана или оружия не видно — null */
export function mpCalc(ctx, gain, cost) {
  let g = null;
  try { g = apGain(ctx.m, ctx.kit?.(), gain); } catch { g = null; }
  const stats = g && statLine(g.delta);
  if (!stats) return null;
  const main = g.goal === 'ehp' ? g.ehp : g.dmg;
  // Power не под своё оружие (Silky у мага): очки урона не добавят, об этом — шаг «Смени Power»
  if (main < 0.0005) return null;
  const perM = cost > 0 && (g.goal === 'ehp' || g.dmgKnown) && main / (cost / 1e6) >= 0.0005 ? ru` (~${pct(main / (cost / 1e6))} за 1 млн)` : '';
  return ru`Примерно ${stats} от Power ${powerName(ctx.m)}: ${powerGainText(g, g)}${perM}`;
}

/**
 * Power из камня, которую стоит открыть этому игроку: девять камней не дороже половины всех денег, а без рынка — камень можно добыть самому.
 * То же советует раздел «Аксессуары» (accessories/mechanics.js)
 */
export function stoneToOpen(ctx, choice) {
  const liquid = ctx.liquid || 0;
  const cost = r => {
    if (ctx.market) return ctx.buy(r.stone) * STONES_PER_POWER || Infinity;
    try { return itemPath(ctx, r.stone, { market: false, style: 'farm', price: () => 0, liquid }, 0, new Set(), STONES_PER_POWER).ok ? 0 : Infinity; } catch { return Infinity; }
  };
  const row = stonePower(choice, cost, ctx.market ? liquid / 2 : 0);
  return row ? { ...row, cost: cost(row) } : null;
}


/** Аксессуары для Ironman, Stranded и Bingo: что проще всего добыть, с подсказкой где. */
function noMarketAccessories(ctx, add, acc, mp, nextMs) {
  const need = nextMs ? nextMs - mp : 50;
  // Аксессуар, который игрок пока не может использовать (Slayer, Catacombs…), не советуем: сначала требование
  const usable = r => !itemAccess({ id: r.id }, ctx.m, { items: ctx.opts?.items }).missing.some(c => c.ok === false);
  // путь добычи по силам сейчас (план «Что делать», feasible.js): не только событие (Golden Jerry Artifact — Season of Jerry),
  // не редкий дроп из закрытого места (Infernal Kuudra Core — 16 Burning Kuudra Core) и не место, закрытое режимом (Stranded)
  const reachable = r => { try { return itemPath(ctx, r.id, { market: false, style: 'farm', price: () => 0, liquid: ctx.liquid || 0 }).ok; } catch { return true; } };
  // из одной линейки — ближайшая ступень: старшую собирают из младшей (Relic of Coins — из Artifact, а не сразу из Talisman)
  const near = new Map();
  // условие у NPC, которого в профиле не видно, и «сейчас не продают» — отдельными строками, в счёт очков не идут
  const wanted = acc.missing.filter(r => !r.free && !r.locked && usable(r));
  const check = wanted.filter(r => r.cond && r.price > 0).sort((a, b) => a.price / a.gain - b.price / b.gain).slice(0, 5);
  const wait = wanted.filter(r => r.wait && !r.cond && r.price > 0).slice(0, 3);
  for (const r of wanted.filter(r => !r.cond && !r.wait).filter(reachable)) {
    const key = [...(r.family || [r.id])].sort()[0], cur = near.get(key);
    if (!cur || (r.tier?.[0] || 1) < (cur.tier?.[0] || 1)) near.set(key, r);
  }
  const all = [...near.values()].map(r => ({ ...r, hint: ctx.obtain(r.id) || { kind: 'other', text: 'добыть самому' } }));
  // рецепт ещё закрыт (коллекция, Slayer) — не «скрафтить сейчас», а отдельной строкой
  const shutRecipe = r => r.hint.kind === 'craft' && r.req;
  const rows = all.filter(r => !shutRecipe(r))
    .sort((a, b) => (EASE[a.hint.kind] ?? 9) - (EASE[b.hint.kind] ?? 9) || (a.hint.coins || 0) / a.gain - (b.hint.coins || 0) / b.gain || b.gain - a.gain);
  const pick = [];
  let got = 0;
  for (const r of rows) {
    if (pick.length >= 15 || (got >= need && pick.length >= 5)) break;
    pick.push(r);
    got += r.gain;
  }
  const later = all.filter(shutRecipe).sort((a, b) => b.gain - a.gain).slice(0, 3);
  if (!pick.length) return;
  const gain = pick.reduce((g, r) => g + r.gain, 0);
  const coins = pick.reduce((c, r) => c + (r.hint.kind === 'npc' ? r.hint.coins : 0), 0);
  add({
    id: 'mp-cheap', cat: 'Аксессуары и Accessory Power', priority: 88, effort: 'часы',
    title: ru`Добудь ${pick.length} ${plural(pick.length, 'аксессуар', 'аксессуара', 'аксессуаров')}: +${gain} AP`,
    why: ru`Сейчас ${fmtNum(mp)} AP${nextMs ? ru`, до ${nextMs} не хватает ${nextMs - mp}` : ''}. В ${ctx.mode.label} аксессуары не купить на рынке, поэтому сначала те, что продаёт NPC или легко скрафтить.`,
    how: [...pick.map(r => ru`${r.name} — +${r.gain} AP: ${r.hint.text}${r.hint.kind === 'npc' ? tx` (~${fmtCoins(r.hint.coins)})` : ''}${r.upgradeFrom ? ru`, апгрейд из ${r.upgradeFrom}` : ''}`),
      check.length ? ru`Проверь условие, в профиле его не видно: ${check.map(r => tx`${r.name} (${r.cond}, у NPC ${r.npc} ~${fmtCoins(r.price)})`).join(', ')}` : null,
      wait.length ? waitLine(wait.map(r => ({ ...r, cost: r.price }))) : null,
      later.length ? ru`Рецепт пока закрыт: ${later.map(r => tx`${r.name} (${r.req})`).join(', ')}` : null, bagNote(ctx.m, acc.count, pick.filter(r => !r.upgradeFrom).length)].filter(Boolean),
    items: pick.map(r => r.id),
    cost: coins && pick.every(r => r.hint.kind === 'npc') ? coins : undefined,
    payoff: tx`+${gain} AP`,
    calc: mpCalc(ctx, gain, 0) || undefined,
    link: 'accessories',
  });
}

// Граница «выгодного» аксессуара: сколько монет за 1 Accessory Power ещё считаем дёшево
export const CHEAP_MP_COINS = 15_000_000;
export const MP_MILESTONES = [500, 750, 1000, 1100, 1200, 1300, 1400, 1500, 1600, 1700];
// Уникальные крафты миньонов → слотов миньонов (без слотов из Community Shop)
export const MINION_SLOTS = [[0, 5], [5, 6], [15, 7], [30, 8], [50, 9], [75, 10], [100, 11], [125, 12], [150, 13], [175, 14], [200, 15], [225, 16], [250, 17], [275, 18], [300, 19], [350, 20], [400, 21], [450, 22], [500, 23], [550, 24], [600, 25], [650, 26]];

const shown = r => RARITY[r] || r;

/**
 * Строка о месте для новых аксессуаров; места точно хватает — null.
 * @param {object} m участник
 * @param {number} count аксессуаров в сумке
 * @param {number} add сколько новых слотов нужно
 */
export function bagNote(m, count, add) {
  if (!count || !add) return null;
  const s = bagSlots(m);
  if (count + add <= s.known) return null;
  const buy = s.next ? ru`следующие +${s.next.slots} слота продаёт Jacobus за ${fmtCoins(s.next.cost)}` : 'у Jacobus куплено всё';
  // Redstone до 5 000 собирают за один заход, и слоты за него бесплатные: сначала он, потом Jacobus
  const more = s.grow ? ru`собери ${fmtNum(s.grow.need)} Redstone (есть ${fmtNum(s.grow.have)}): коллекция даст ещё +${s.grow.slots} слотов бесплатно. Потом ${buy}` : buy;
  const free = 'Старшая версия своего аксессуара и Recombobulator нового места не занимают.';
  return count + add > s.max
    ? ru`В Accessory Bag не хватит места: занято ${count}, слотов не больше ${s.max}; ${more}. ${free}`
    : ru`Проверь место в Accessory Bag: занято ${count}, слотов точно есть ${Math.max(s.known, count)}. Если они кончились, ${more}. ${free}`;
}

/**
 * На что потратить монеты ради Accessory Power до ближайшей вехи. Очередь — acc.steps (parse/acc-meta.js): по цене за 1 AP, вместе с местом в сумке.
 * now у шага — хватает ли на него денег, если покупать по порядку; pay — сколько отдать: слоты у Jacobus идут парами, вторую половину пары уже оплатил первый.
 * @returns {{ cheap: Array, dear: Array, recombs: Array, waiting: Array }}  cheap и dear — аксессуары до и после cheapLimit за 1 AP, waiting — сейчас купить не у кого
 */
function apShopping(ctx, acc, need, cheapLimit) {
  // Аксессуар с невыполненным требованием (Slayer, Catacombs) не советуем: сначала требование; условие, которого в профиле не видно, — тоже
  const steps = (acc.steps || []).filter(s => s.kind !== 'enrich' && s.gain > 0 && s.cost > 0 && !s.locked && !s.cond);
  const cheap = [], dear = [], recombs = [], per = s => s.cost / s.gain;
  let got = 0, spare = false, wallet = ctx.liquid >= 0 ? ctx.liquid : Infinity;
  const take = (list, s) => {
    const pay = !s.slot ? s.cost : spare ? s.cost - s.slot : s.cost + s.slot, now = pay <= wallet;
    // Jacobus Register — это покупка сразу нескольких пар слотов: половин после него не остаётся
    if (now) { wallet -= pay; if (s.slots) spare = false; else if (s.slot) spare = !spare; }
    list.push({ ...s, now, pay });
    got += s.gain;
  };
  for (const s of steps.filter(x => !x.noLots && !x.wait)) {
    if (s.kind === 'recomb') {
      if (s.cost > wallet) continue;
      if (got >= need) break; // дальше по списку всё дороже за 1 AP
      take(recombs, s);
    } else if (cheap.length >= 15 || (got >= need && cheap.length >= 5)) break;
    else if (per(s) <= cheapLimit) take(cheap, s);
    else if (dear.length < 8 && got < need) take(dear, s);
    else break;
  }
  // Нет лотов (цена — по прошлым продажам) или NPC продаёт только в событие: купить сейчас не у кого. В счёт не берём, называем отдельной строкой
  const waiting = steps.filter(s => (s.noLots || s.wait) && per(s) <= cheapLimit).slice(0, 5);
  return { cheap, dear, recombs, waiting };
}

/** «Сейчас этого не продают: New Year Cake Bag (~250 тыс., только в New Year Celebration, примерно через 5 дн.)» */
const waitLine = list => ru`Сейчас этого не продают: ${list.map(s => tx`${s.name} (~${fmtCoins(s.cost)}, ${s.wait})`).join(', ')}`;

/** Бесплатные аксессуары (parse/acc-meta.js freeAccessories): Codex с вехи Bestiary, новые Personal Compactor вместо списанных */
function takeFree(ctx, add, acc) {
  const rows = acc?.free || [];
  if (!rows.length) return;
  const gain = rows.reduce((g, r) => g + r.gain, 0);
  add({
    id: 'mp-free', cat: 'Быстрые победы', priority: 89, effort: 'минуты',
    title: ru`Забери бесплатные аксессуары: до +${gain} AP`,
    why: 'Монет они не стоят, а Accessory Power дают такой же, как купленные.',
    how: [...rows.map(r => ru`${r.name}, до +${r.gain} AP. ${r.text}`), bagNote(ctx.m, acc.count, rows.reduce((n, r) => n + r.slots, 0))].filter(Boolean),
    items: rows.map(r => r.id),
    payoff: tx`+${gain} AP`,
    calc: mpCalc(ctx, gain, 0) || undefined,
    link: 'accessories',
  });
}

/** Свои аксессуары вне сумки: очков не дают, пока не лежат в Accessory Bag */
function putInBag(ctx, add, acc) {
  const rows = (acc?.outside || []).filter(r => !r.locked);
  if (!rows.length) return;
  const gain = rows.reduce((g, r) => g + r.gain, 0);
  add({
    id: 'mp-put', cat: 'Быстрые победы', priority: 90, effort: 'минуты',
    title: ru`Положи в Accessory Bag ${rows.length} ${plural(rows.length, 'свой аксессуар', 'своих аксессуара', 'своих аксессуаров')}: +${gain} AP`,
    why: 'Accessory Power дают только аксессуары в Accessory Bag. В инвентаре, Ender Chest и рюкзаках они очков не приносят.',
    how: [...rows.map(r => (r.replaces ? ru`${r.name} — +${r.gain} AP вместо ${r.replaces}, лежит: ${r.where}` : ru`${r.name} — +${r.gain} AP, лежит: ${r.where}`)),
      bagNote(ctx.m, acc.count, rows.filter(r => !r.replaces).length)].filter(Boolean),
    items: rows.map(r => r.id),
    payoff: tx`+${gain} AP`,
    calc: mpCalc(ctx, gain, 0) || undefined,
    link: 'accessories',
  });
}

/** Recombobulator на свои аксессуары: buy — те, что сейчас дешевле за 1 AP, чем новые аксессуары (apShopping), иначе — общий шаг «на потом» */
function recombStep(ctx, add, acc, buy, cheap) {
  const per = s => s.cost / s.gain;
  const effect = 'Recombobulator 3000 поднимает редкость на ступень и нового места в сумке не занимает.';
  const groups = list => { const by = new Map(); for (const s of list) { const k = tx`${shown(s.rarity)} → ${shown(s.to)}`; by.set(k, [...(by.get(k) || []), s]); } return [...by]; };
  if (buy.length) {
    const gain = buy.reduce((g, s) => g + s.gain, 0), cost = buy.reduce((c, s) => c + s.cost, 0);
    add({
      id: 'mp-recomb', cat: 'Аксессуары и Accessory Power', priority: cheap.length && per(buy[0]) > per(cheap[0]) ? 86 : 89, effort: 'минуты, нужны монеты',
      title: ru`Recombobulator на ${buy.length} ${plural(buy.length, 'свой аксессуар', 'своих аксессуара', 'своих аксессуаров')}: +${gain} AP за ~${fmtCoins(cost)}`,
      why: ru`${effect} Сейчас ~${fmtCoins(buy[0].cost)} за штуку, это ~${fmtCoins(cost / gain)} за 1 AP: дешевле, чем следующие новые аксессуары.`,
      how: [...groups(buy).map(([k, list]) => ru`${k}, +${list[0].gain} AP каждый: ${list.map(s => s.name).join(', ')}`), 'Применяется у Anvil или The Hex'],
      items: ['RECOMBOBULATOR_3000'],
      cost,
      payoff: tx`+${gain} AP`,
      calc: mpCalc(ctx, gain, cost) || undefined,
      link: 'accessories',
    });
    return;
  }
  if (!(acc?.notRecombCount > 0 && acc.recombPrice)) return;
  const perMp = acc.recombGain ? acc.recombPrice * acc.notRecombCount / acc.recombGain : null;
  const recombHint = !ctx.market && ctx.obtain('RECOMBOBULATOR_3000');
  const all = (acc.steps || []).filter(s => s.kind === 'recomb' && s.gain > 0).sort((a, b) => b.gain - a.gain);
  add({
    id: 'mp-recomb', cat: 'Аксессуары и Accessory Power', priority: 58, effort: ctx.market ? 'дорого' : 'нужно добыть',
    title: ru`Рекомбобулируй аксессуары: ${acc.notRecombCount} шт., до +${acc.recombGain} AP`,
    why: !ctx.market ? ru`Recombobulator 3000 поднимает редкость на ступень. В ${ctx.mode.label} его не купить${recombHint ? ru`: ${recombHint.text}` : ''}. Сначала добывай новые аксессуары, рекомб — когда они закончатся.`
      : ru`${effect} Сейчас ~${fmtCoins(acc.recombPrice)} за штуку${perMp ? ru`, в среднем ~${fmtCoins(perMp)} за 1 AP` : ''}.${cheap.length ? ' Аксессуары из шага выше дешевле за 1 AP, начни с них.' : ''}`,
    how: [...(all.length ? groups(all).map(([k, list]) => ru`${k}: ${list.length} шт., +${list[0].gain} AP каждый${list[0].cost ? ru` (~${fmtCoins(per(list[0]))} за 1 AP)` : ''}`) : ['Начинай с Legendary-аксессуаров: Legendary → Mythic даёт +6 AP']), 'Применяется у Anvil или The Hex'],
    items: ['RECOMBOBULATOR_3000'],
  });
}

export function accessoryRules(ctx, add) {
  const m = ctx.m;
  const acc = ctx.acc;
  const mp = m.magicalPower || acc?.highestMp || 0;
  const nextMs = MP_MILESTONES.find(x => x > mp);

  putInBag(ctx, add, acc);
  takeFree(ctx, add, acc);
  let shop = { cheap: [], dear: [], recombs: [], waiting: [] };
  // Ironman, Stranded, Bingo: аксессуары не купить — порядок по тому, что проще добыть (NPC → крафт → дроп), а не по цене AH
  if (!ctx.market && acc?.missing?.length) noMarketAccessories(ctx, add, acc, mp, nextMs);
  else if (ctx.market && acc?.steps?.length) {
    // Две группы: выгодные (дёшево за 1 AP) — наверх плана, дорогие — отдельным шагом «на потом».
    // Иначе в один шаг попадали аксессуары по 100+ млн за 1 AP, и «главным» становилась покупка на миллиарды.
    const cheapLimit = Math.max(CHEAP_MP_COINS, Math.min(CHEAP_MP_COINS * 2, (ctx.liquid || 0) * 0.005));
    shop = apShopping(ctx, acc, nextMs ? nextMs - mp : 50, cheapLimit);
    const { cheap, dear, waiting } = shop, noLots = waiting.filter(s => !s.wait), away = waiting.filter(s => s.wait);
    const sum = list => ({ gain: list.reduce((g, s) => g + s.gain, 0), cost: list.reduce((c, s) => c + s.pay, 0) });
    const line = s => (s.slots
      ? ru`${s.name} — +${s.gain} AP, подарок за 5-ю покупку у Jacobus: докупи ещё ${s.slots} слотов в сумке за ~${fmtCoins(s.cost)}`
      : ru`${s.name} — +${s.gain} AP, ${s.slot ? ru`~${fmtCoins(s.cost - s.slot)} и слот в сумке ~${fmtCoins(s.slot)}` : tx`~${fmtCoins(s.cost)}`} (${fmtCoins(s.cost / s.gain)} за 1 AP)${s.at === 'npc' ? ru`, у NPC ${s.npc}` : s.at !== 'craft' ? '' : s.forge ? ru`, сделай в Forge: ${s.parts}` : ru`, скрафти: ${s.parts}`}${s.from && s.at !== 'craft' ? ru`, апгрейд из ${s.from} (доплата за вычетом старой версии)` : ''}`);
    // старшая версия своего аксессуара ложится на его место
    const places = list => list.filter(s => s.kind === 'buy').length;
    if (cheap.length) {
      // По карману: столько выгодных, сколько покрывают деньги на руках и в банке; остальное — строкой «на потом»
      const now = cheap.filter(r => r.now), later = cheap.filter(r => !r.now);
      const list = now.length ? now : cheap;
      const { gain, cost } = sum(list);
      const rest = now.length && later.length ? sum(later) : null;
      add({
        id: 'mp-cheap', cat: 'Аксессуары и Accessory Power', priority: 88, effort: 'минуты, нужны монеты',
        title: now.length
          ? ru`${now.some(s => s.at === 'craft') ? 'Докупи или скрафти' : 'Докупи'} ${now.length} ${plural(now.length, 'выгодный аксессуар', 'выгодных аксессуара', 'выгодных аксессуаров')} по карману: +${gain} AP за ~${fmtCoins(cost)}`
          : ru`Выгодные аксессуары, когда появятся деньги: +${gain} AP за ~${fmtCoins(cost)}`,
        why: ru`Сейчас ${fmtNum(mp)} AP${nextMs ? ru`, до ${nextMs} не хватает ${nextMs - mp}` : ''}. Чем больше Accessory Power, тем больше статов даёт выбранная Power.`,
        how: [...list.map(line), rest ? ru`Потом, когда появятся деньги: ещё ${later.length} шт., +${rest.gain} AP за ~${fmtCoins(rest.cost)}` : null,
          noLots.length ? ru`Сейчас нет лотов на аукционе, загляни позже: ${noLots.map(s => tx`${s.name} (~${fmtCoins(s.cost)})`).join(', ')}` : null,
          away.length ? waitLine(away) : null,
          bagNote(m, acc.count, places(list))].filter(Boolean),
        items: list.map(s => s.target || s.id),
        cost: cost || undefined,
        payoff: tx`+${gain} AP`,
        calc: mpCalc(ctx, gain, cost) || undefined,
        link: 'accessories',
      });
    }
    if (dear.length) {
      const { gain, cost } = sum(dear);
      add({
        id: 'mp-expensive', cat: 'Аксессуары и Accessory Power', priority: cheap.length ? 40 : 52, effort: 'дорого',
        title: ru`Дорогие аксессуары на потом: ${dear.length} шт., +${gain} AP за ~${fmtCoins(cost)}`,
        why: ru`Каждый из них стоит больше ${fmtCoins(cheapLimit)} за 1 AP. Это вложение на будущее: сначала прокачай отстающие скиллы и слееров и закрой дешёвые шаги выше, а сюда откладывай со своего заработка.`,
        how: dear.map(line),
        items: dear.map(s => s.target || s.id),
        cost: cost || undefined,
        payoff: tx`+${gain} AP`,
        calc: mpCalc(ctx, gain, cost) || undefined,
        link: 'accessories',
      });
    }
  }
  recombStep(ctx, add, acc, shop.recombs, shop.cheap);

  tuningSteps(ctx, add, mp);
  powerSteps(ctx, add, mp, shop.cheap.filter(s => s.now));
}

const POWER_PATH = 'Accessory Bag → Accessory Bag Thaumaturgy → выбери Power';

/** Power у Maxwell: выбрать или сменить на лучшую из открытых (бесплатно) и открыть ту, что сильнее, — за девять одинаковых Power Stones */
function powerSteps(ctx, add, mp, shopping = []) {
  const m = ctx.m;
  let choice = null;
  try { choice = powerChoice({ ...m, magicalPower: mp }, ctx.kit?.()); } catch { choice = null; }
  const now = choice?.now, stone = choice && stoneToOpen(ctx, choice);
  const by = choice ? ru`Посчитано по набору: ${choice.kit || choice.weapon}.` : '';
  if (!m.selectedPower && (mp >= 100 || now)) {
    add({
      id: 'mp-power', cat: 'Быстрые победы', priority: mp >= 100 ? 92 : 60, effort: 'минуты',
      title: now ? ru`Выбери Power в Accessory Bag: ${now.name}` : 'Выбери Power в Accessory Bag',
      why: 'Power превращает Accessory Power в статы. Пока Power не выбрана, очки от аксессуаров статов не дают.',
      how: [POWER_PATH, 'Выбор бесплатный, Power можно сменить в любой момент'],
      calc: now ? ru`${now.name}: ${statLine(now.delta)}, ${powerGainText(choice, now)}. ${by}` : undefined,
      link: 'accessories',
    });
  } else if (m.selectedPower && now) {
    add({
      id: 'mp-power-switch', cat: 'Быстрые победы', priority: now[choice.goal] >= 0.1 ? 91 : 64, effort: 'минуты',
      title: ru`Смени Power на ${now.name}: ${powerGainText(choice, now)}`,
      why: ru`Сейчас выбрана ${powerName(m)}. При твоих ${fmtNum(mp)} AP из открытых сильнее всех ${now.name}. ${by}`,
      how: [POWER_PATH, 'Смена бесплатная, вернуть можно в любой момент'],
      calc: ru`Примерно ${statLine(now.delta)} по сравнению с ${powerName(m)}`,
      link: 'accessories',
    });
  }
  if (stone) {
    const hint = !ctx.market && ctx.obtain(stone.stone, STONES_PER_POWER);
    // на те же деньги аксессуары из шага выше дают больше — Power после них
    const more = stone.cost && shopping.length ? apGain({ ...m, magicalPower: mp }, ctx.kit?.(), shopping.reduce((g, s) => g + s.gain, 0)) : null;
    const after = more && more[choice.goal] / shopping.reduce((c, s) => c + s.pay, 0) > stone[choice.goal] / stone.cost;
    add({
      id: 'mp-power-stone', cat: 'Аксессуары и Accessory Power', priority: stone[choice.goal] < 0.1 ? 61 : after ? 85 : 89, effort: ctx.market ? 'минуты, нужны монеты' : 'нужно добыть',
      title: ru`Открой Power ${stone.name}: ${powerGainText(choice, stone)}`,
      why: ru`Maxwell в Hub открывает эту Power навсегда за ${STONES_PER_POWER} одинаковых камней.${m.selectedPower ? ru` Прибавка — к нынешней ${powerName(m)}.` : ''} ${by}`,
      how: [ctx.market ? ru`Купить: ${STONES_PER_POWER} × ${stone.stoneName} — ~${fmtCoins(stone.cost)}` : hint ? ru`Добыть: ${STONES_PER_POWER} × ${stone.stoneName} — ${hint.text}` : ru`Добудь ${STONES_PER_POWER} × ${stone.stoneName}`,
        ru`Отдай камни Maxwell и выбери ${stone.name}: Accessory Bag → Accessory Bag Thaumaturgy`],
      items: [stone.stone],
      cost: ctx.market ? stone.cost : undefined,
      calc: ru`Примерно ${statLine(stone.delta)}${m.selectedPower ? ru` по сравнению с ${powerName(m)}` : ''}`,
      link: 'accessories',
    });
  }
}

const CLASS_NAME = { archer: 'Archer', berserk: 'Berserk', mage: 'Mage', tank: 'Tank', healer: 'Healer' };
const TUNING_PATH = 'Accessory Bag → Accessory Bag Thaumaturgy → Stats Tuning';

/**
 * Tuning Points: раскладки под оружие игрока (calc/tuning-plan.js) — «Распредели», если очки свободны,
 * и «Переложи», если очки вложены, но та же доля в живучесть, разложенная иначе, даёт заметно больше.
 */
function tuningSteps(ctx, add, mp) {
  const m = ctx.m;
  const points = tuningPoints({ ...m, magicalPower: mp });
  const spent = tuningSpent(m.tuning);
  let plan = null;
  try { plan = tuningPlan({ ...m, magicalPower: mp }, ctx.kit?.()); } catch { plan = null; }
  const enrich = plan?.fromEnrich || 0;
  const source = enrich
    ? ru`${points - enrich} за ${fmtNum(mp)} Accessory Power и ещё ${enrich} за Accessory Enrichment`
    : ru`1 очко за каждые ${plan?.apPerPoint || 10} Accessory Power`;
  const w = plan?.weapons?.find(x => x.kind === plan.weapon);
  const forWhom = w ? ru` Посчитано под твой набор: ${[CLASS_NAME[plan.cls], w.kit].filter(Boolean).join(', ')}. Цифры вне Dungeons: там статы данжевых вещей растут от Catacombs, а Tuning нет, поэтому прибавка меньше.` : '';
  const how = [TUNING_PATH];
  if ((plan?.weapons?.length || 0) > 1) how.push(ru`Под разное оружие можно держать разные шаблоны у Maxwell: первый бесплатно, следующие по ${fmtNum(TUNING_TEMPLATES.bits)} Bits.`);

  if (mp >= 100 && spent < points * 0.8) {
    add({
      id: 'mp-tuning', cat: 'Быстрые победы', priority: 78, effort: 'минуты',
      title: plan ? ru`Распредели ${points} Tuning Points: раскладки под твоё оружие` : ru`Распредели Tuning Points: использовано ${spent} из ~${points}`,
      why: ru`Бесплатные статы у Maxwell, перекладываются в любой момент: ${source}.${spent ? ru` Сейчас вложено ${spent}.` : ''}${forWhom}`,
      how: plan ? how : [TUNING_PATH, 'Для урона оружием очки обычно делят между Strength и Crit Damage, магу — в Intelligence'],
      calc: plan ? tuningPlanLine(plan) || undefined : undefined,
      tuning: plan || undefined,
      link: 'accessories',
    });
    return;
  }
  const sh = plan?.shift;
  if (sh) {
    const gain = sh.dmgPct != null && sh.dmgPct >= TUNING_SHIFT_GAIN ? ru`урон ${sh.weapon} примерно +${pct(sh.dmgPct)}` : ru`EHP примерно +${pct(sh.ehpPct)}`;
    add({
      id: 'mp-tuning-shift', cat: 'Быстрые победы', priority: 62, effort: 'минуты',
      title: ru`Переложи Tuning Points: ${gain}`,
      why: ru`Очки у Maxwell перекладываются бесплатно. Если разложить их иначе, ${sh.weapon} станет сильнее, а живучесть не упадёт.${forWhom}`,
      how,
      calc: sh.rows.map(r => ru`${r.name}: ${r.now} → ${r.better}`).join(', '),
      tuning: plan,
      link: 'accessories',
    });
  }
}

export function petRules(ctx, add) {
  const m = ctx.m;
  const best = bestPets(ctx);
  const sk = k => m.skills?.[k]?.level || 0;
  const active = (m.pets || []).find(p => p.active);
  const goals = new Set(['combat']);
  if ((m.dungeons?.catacombs?.level || 0) >= 15) goals.add('dungeons');
  if (Object.values(m.slayers || {}).some(s => s.level >= 4)) goals.add('slayer');
  if (m.crimson?.faction) goals.add('crimson');
  if (sk('farming') >= 30) goals.add('farming');
  if (sk('mining') >= 30) goals.add('mining');
  if (sk('fishing') >= 20) goals.add('fishing');
  if (sk('foraging') < 50) goals.add('foraging');
  if ((ctx.liquid || 0) >= 1e9 || sk('combat') >= 45) goals.add('late');

  // Недостающие ключевые питомцы
  const missing = KEY_PETS.pets.filter(p => goals.has(p.when) && !placeClosed(p.place, m.gameMode)).filter(p => {
    const ok = t => { const have = best.get(t); return have && petTierIndex(have.tier) >= p.tier; };
    return ![p.type, ...(p.alt || [])].some(ok);
  });
  if (missing.length) {
    const rows = missing.map(p => ({ ...p, price: ctx.price(tx`${p.type};${p.tier}`) }));
    rows.sort((a, b) => (a.price || Infinity) - (b.price || Infinity));
    add({
      id: 'pets-missing', cat: 'Питомцы', priority: 60, effort: ctx.market ? 'монеты' : 'нужно добыть',
      title: ru`Недостающие ключевые питомцы: ${rows.length}`,
      why: 'Под каждое занятие есть питомец, который даёт заметный прирост. Ниже — те, которых у тебя нет или которые ниже нужной редкости.',
      how: rows.map(p => {
        const hint = !ctx.market && ctx.obtain(tx`${p.type};${p.tier}`);
        return tx`${petName(prettyId(p.type))} (${PET_TIER_RU[p.tier]}) — ${p.role}: ${p.why}${ctx.market ? (p.price ? tx`, ~${fmtCoins(p.price)}` : '') : hint && hint.kind !== 'other' ? ru`; где взять: ${hint.text}` : ''}`;
      }),
      items: rows.map(p => tx`${p.type};${p.tier}`),
      // Цена самого дешёвого из списка: если не по карману даже он, шаг уходит вниз как покупка «накопить»
      cost: rows[0]?.price || undefined,
      link: 'pets',
    });
  }

  // Кап Taming: квест George в Pet Care — 10 конкретных питомцев не ниже нужной редкости.
  // Stranded: George зовут через Island NPCs, а питомцев из закрытых мест (Rift, Dungeons) не добыть — по справочнику
  const cat = ctx.opts?.catalog || getCatalog();
  if ((m.tamingCap || 50) < 60) {
    const plan = tamingCapPlan({ tamingCap: m.tamingCap || 50, sacrificed: m.tamingSacrificedTypes || [], pets: m.pets || [], price: ctx.price, gameMode: m.gameMode, cat });
    const reach = plan.reach ?? plan.left;
    const george = npcMenu('GEORGE_NPC', m.gameMode, cat);
    const line = c => ru`${petName(prettyId(c.type))} (${PET_TIER_RU[RARITIES.indexOf(c.minTier)]} или выше)${c.owned ? ' — уже есть у тебя' : c.closed ? ru` — в режиме ${ctx.mode.label} не добыть` : ctx.market && c.cost ? tx`, ~${fmtCoins(c.cost)}` : ''}`;
    if (reach > 0) add({
      // Сдать 10 питомцев — дорого; пока Taming далеко от капа, это последнее, о чём стоит думать
      id: 'pets-taming-cap', cat: 'Питомцы', priority: (m.skills?.taming?.level || 0) >= (m.tamingCap || 50) - 5 ? 66 : 15, effort: 'монеты',
      title: ru`Подними кап Taming: ${m.tamingCap || 50} → ${(m.tamingCap || 50) + reach}`,
      why: george
        ? ru`George поднимает кап Taming на 1 за каждого питомца из своего списка (всего 10). Сдано ${m.tamingSacrificed || 0} из 10. Уровень Taming усиливает всех питомцев и даёт SkyBlock XP.`
        : ru`George в Pet Care поднимает кап Taming на 1 за каждого питомца из своего списка (всего 10). Сдано ${m.tamingSacrificed || 0} из 10. Уровень Taming усиливает всех питомцев и даёт SkyBlock XP.`,
      how: [
        george ? ru`Вызови George через SkyBlock Menu → Island NPCs (условие: ${george}) и отдай ему питомца из списка (продажа George), порядок любой`
          : 'Hub → Pet Care → George: отдай ему питомца из списка (продажа George), порядок любой',
        ...plan.candidates.map(c => ru`Нужен: ${line(c)}`),
        ctx.market ? 'Своего рабочего питомца не отдавай: дешевле купить отдельного на аукционе' : 'Своего рабочего питомца не отдавай: добудь или скрафти отдельного',
      ],
      payoff: ru`+${reach} к капу Taming`,
      link: 'pets',
    });
  }

  // Предмет у активного питомца — конкретный, как в гайде Taming: пока питомец растёт, Growth Boost его скилла
  // (All Skills Exp Boost, если своего нет); на максимуме опыт не нужен — предмет под занятие (guides/taming.js petItemFor).
  // Цена — у NPC, если он продаёт дешевле рынка (Zog: 1 000 монет против сотен тысяч на аукционе); на Stranded — с условием Island NPCs
  if (active && !active.heldItem) {
    const type = ctx.data.petTypes?.[active.type];
    // растёт, пока не набрал опыт до максимума (guides/taming.js isMax): драконы — до 200, а не до 100, как обрезает petLevel
    const growing = !petAtMax(active);
    const gl = m.extras?.view?.gardenLevel;
    const garden = Number(typeof gl === 'object' ? gl?.level : gl) || 0;
    // предмет, который режим профиля не даёт добыть (все способы — в закрытых местах), не советуем
    const open = id => { if (ctx.market || !cat?.items) return true; const g = sourcesFor(id, cat, m.gameMode); return g.sources.length > 0 || !g.closed || g.unsure > 0; };
    const pick = growing ? growthBoostFor(type).id : petItemFor(active, type, { garden }).find(open);
    const info = pick && petItemInfo(pick);
    // на максимуме Growth Boost бесполезен: если под занятие питомца предмета нет (у таких в таблице нет what), шага нет
    if (pick && info && (growing || info.what) && open(pick)) {
      const hint = ctx.obtain(pick);
      const npc = hint?.kind === 'npc' ? hint : null;
      const market = ctx.market ? ctx.price(pick) : 0;
      const coins = npc && (!market || npc.coins <= market) ? npc.coins : 0;
      // на аукционе дешевле, но и у NPC за копейки (Zog: 1 000 монет) — оба способа быстрые, называем оба с ценой
      const alsoNpc = !coins && market > 0 && npc?.coins > 0;
      const where = coins
        ? (npc.menu ? ru`Купи у ${npc.npcName}: вызови его через SkyBlock Menu → Island NPCs (условие: ${npc.menu}), ~${fmtCoins(coins)}`
          : ru`Купи у ${info.how} за ~${fmtCoins(coins)}`)
        : alsoNpc ? ru`На аукционе ~${fmtCoins(market)} или у ${info.how} за ~${fmtCoins(npc.coins)}`
        : market ? ru`На аукционе ~${fmtCoins(market)} или добыть самому: ${info.how}` : ru`Где взять: ${hint && hint.kind !== 'other' ? hint.text : info.how}`;
      const skill = info.skill && info.skill !== 'ALL' ? info.skill[0] + info.skill.slice(1).toLowerCase() : null;
      add({
        id: 'pets-held-item', cat: coins || alsoNpc ? 'Быстрые победы' : 'Питомцы', priority: 72, effort: coins || alsoNpc ? 'минуты' : market ? 'монеты' : 'нужно добыть',
        title: ru`Дай активному питомцу (${petName(prettyId(active.type))}) ${ctx.name(pick)}`,
        why: growing
          ? ru`+${info.pct} Pet Growth: +${info.pct}% опыта питомцу ${skill ? ru`от ${skill}` : 'от всех скиллов'}. Пустой слот — потерянный бонус.`
          : ru`${info.what[0].toUpperCase() + info.what.slice(1)}. Питомец уже на максимуме, поэтому предмет не на опыт, а под занятие.`,
        how: [where, 'Что дать другим питомцам — в гайде Taming'],
        items: [pick],
        cost: (coins || market) || undefined,
      });
    }
  }

  // Pet Score: уникальные типы
  const lvl100 = [...best.values()].filter(p => petLevel(ctx, p) >= 100).length;
  const lowLeg = [...best.values()].filter(p => petTierIndex(p.tier) >= 4 && petLevel(ctx, p) < 100 && goals.has(KEY_PETS.pets.find(k => k.type === p.type)?.when));
  if (lowLeg.length) {
    add({
      id: 'pets-level', cat: 'Питомцы', priority: 40, effort: 'часы',
      title: ru`Докачай важных легендарных питомцев до 100: ${lowLeg.length} шт.`,
      why: ru`Питомец даёт полный бонус только на 100 уровне. Сейчас на 100 уровне: ${lvl100} из ${best.size} типов.`,
      how: lowLeg.slice(0, 8).map(p => ru`${petName(prettyId(p.type))} — ${petLevel(ctx, p)} ур.`).concat(['Качай на основном занятии; питомец в слоте Exp Share (/pets) получает часть опыта, предмет Exp Share добавляет +15%']),
      link: 'pets',
    });
  }
}

const MINION_NAMES = { CAVESPIDER: 'Cave Spider', ENDER_STONE: 'End Stone', NETHERWARTS: 'Nether Wart', SNOW: 'Snow', REDSTONE: 'Redstone' };
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
const minionTypeName = t => MINION_NAMES[t] || prettyId(t);

export function minionRules(ctx, add) {
  // Уникальные крафты в коопе складываются, слоты общие — как на странице «Миньоны»
  const list = [...new Set([...(ctx.m.minions || []), ...(ctx.m.coop?.minions || [])])];
  if (!list.length && ctx.m.inv?.apiDisabled) return;
  const unique = new Set(list).size;
  const slots = [...MINION_SLOTS].reverse().find(([n]) => unique >= n)?.[1] || 5;
  const next = MINION_SLOTS.find(([n]) => n > unique);
  // Самые дешёвые следующие тиры: у каких типов минимальный скрафченный тир
  const maxByType = {};
  for (const s of list) {
    const mm = /^(.*)_(\d+)$/.exec(s);
    if (!mm) continue;
    maxByType[mm[1]] = Math.max(maxByType[mm[1]] || 0, Number(mm[2]));
  }
  const candidates = Object.entries(ctx.data.minionMaxTier).map(([gen, max]) => {
    const type = gen.replace(/_GENERATOR$/, '');
    const cur = maxByType[type] || 0;
    return { type, cur, max };
  }).filter(c => c.cur < c.max).sort((a, b) => a.cur - b.cur || a.type.localeCompare(b.type));
  const total = Object.values(ctx.data.minionMaxTier).reduce((s, v) => s + v, 0);
  if (!next) return;
  const need = next[0] - unique;
  add({
    id: 'minions-slots', cat: 'Миньоны', priority: need <= 5 ? 56 : 30, effort: need <= 5 ? 'минуты' : 'монеты',
    title: ru`Скрафти ${need} ${plural(need, 'новый тир', 'новых тира', 'новых тиров')} миньонов: откроется ${next[1]}-й слот`,
    why: ru`Уникальных крафтов: ${unique} из ${total}, слотов сейчас ${slots} (без слотов из Community Shop). Каждый слот — ещё один пассивный источник дохода.`,
    how: [
      ctx.market ? 'Засчитывается каждый новый тир каждого типа; низкие тиры самые дешёвые — материалы бери на Bazaar'
        : 'Засчитывается каждый новый тир каждого типа; низкие тиры самые дешёвые — материалы копят сами миньоны и мешки Sacks',
      ...(() => {
        const fresh = candidates.filter(c => !c.cur).slice(0, 8).map(c => minionTypeName(c.type));
        const low = candidates.filter(c => c.cur).slice(0, 8).map(c => ru`${minionTypeName(c.type)} (есть до ${ROMAN[c.cur] || c.cur})`);
        return [
          ...(fresh.length ? [ru`Ещё не начаты (тир I стоит копейки): ${fresh.join(', ')}`] : []),
          ...(low.length ? [ru`Низкие тиры: ${low.join(', ')}`] : []),
        ];
      })(),
    ],
    payoff: ru`${next[1]}-й слот миньона`,
    link: 'minions',
  });
}

export function collectionRules(ctx, add) {
  const tiers = ctx.opts.collectionTiers;
  if (!tiers || !collTier(ctx.m, 'COAL')) return; // API коллекций закрыт: «осталось» не посчитать
  const rows = [];
  for (const [id, thresholds] of Object.entries(tiers)) {
    // В коопе количество общее (как на странице «Коллекции»): своё — только доля игрока
    const { amount: have, tier, seen } = collTier(ctx.m, id, thresholds);
    const nextIdx = tier;
    if (nextIdx >= thresholds.length) continue;
    const need = thresholds[nextIdx] - have;
    const prev = nextIdx ? thresholds[nextIdx - 1] : 0;
    const progress = (have - prev) / (thresholds[nextIdx] - prev);
    rows.push({ id, tier: nextIdx + 1, max: thresholds.length, need, seen, progress, cost: ctx.price(id) * need });
  }
  if (!rows.length) return;
  rows.sort((a, b) => b.progress - a.progress);
  const top = rows.filter(r => r.seen).slice(0, 10); // без числа (см. collTier) «осталось» не посчитать
  if (!top.length) return;
  add({
    id: 'collections-near', cat: 'Коллекции', priority: 32, effort: 'часы',
    title: ru`Коллекции, близкие к следующему тиру: ${top.length}`,
    why: ru`Не на максимуме ${rows.length} коллекций. Тиры коллекций открывают рецепты и дают SkyBlock XP; эти ближе всего к следующему тиру.`,
    how: top.map(r => ru`${ctx.name(r.id)}: до тира ${r.tier} из ${r.max} осталось ${fmtNum(r.need)}${r.cost && ctx.market ? ru` (на Bazaar ~${fmtCoins(r.cost)}, но покупка не засчитывается — нужно добыть самому)` : ''}`),
    link: 'collections',
  });
}

/** Заработок: лучший доступный метод и деньги, которые лежат без дела. */
export function moneyRules(ctx, add) {
  // Готовые к старту — как «Сейчас» на странице «Заработок» (methodTier 0: все требования, включая оружие и снаряжение,
  // выполнены и доход посчитан). Раньше брали просто открытые (available): новичку без оружия выпадал Zealot за 2 млн/ч.
  // Пассивные методы (миньоны, Forge) идут фоном — «лучший заработок» выбираем среди активных
  const methods = (ctx.opts.moneyMethods || []).filter(x => x.mode !== 'passive' && methodTier(x) === 0);
  if (methods.length) {
    const top = [...methods].sort((a, b) => expectedPerHour(b) - expectedPerHour(a)).slice(0, 3);
    add({
      id: 'money-best', cat: 'Деньги', priority: 68, effort: 'часы',
      title: ru`Лучший заработок сейчас: ${top[0].title}${top[0].coinsPerHour ? ru` (~${fmtCoins(top[0].coinsPerHour)}/ч)` : ''}`,
      why: 'Подобрано по твоему профилю: все требования выполнены. Деньги нужны на шаги выше — аксессуары и снаряжение.',
      how: top.map(x => tx`${x.title}${x.coinsPerHour ? ru` — ~${fmtCoins(x.coinsPerHour)}/ч${x.sourceText ? tx` (${x.sourceText})` : ''}` : ''}: ${x.detail || x.desc || ''}`.trim()),
      link: 'money',
    });
  } else {
    // готового нет: ближайший открытый способ с расчётом и то, чего для него не хватает (удочка, оружие, броня)
    const near = (ctx.opts.moneyMethods || []).filter(x => x.mode !== 'passive' && methodTier(x) === 1 && expectedPerHour(x) > 0 && x.missing?.length)
      .sort((a, b) => a.missing.length - b.missing.length || expectedPerHour(b) - expectedPerHour(a))[0];
    if (near) add({
      id: 'money-best', cat: 'Деньги', priority: 60, effort: 'часы',
      title: ru`Заработок: подготовься к «${near.title}» (~${fmtCoins(near.coinsPerHour)}/ч)`,
      why: ru`Готового к старту способа пока нет. Ближе всего этот — не хватает: ${near.missing.join(', ')}.`,
      how: [tx`${near.title}: ${near.detail || near.desc || ''}`.trim()],
      link: 'money',
    });
  }

  // Снаряжение из лестниц прогрессии (оружие, сеты брони, инструменты) — рабочее, продавать его не советуем
  const gearIds = new Set(), gearPrefixes = [];
  for (const l of LADDERS.ladders) for (const t of l.tiers) {
    for (const id of tierGearIds(t)) gearIds.add(id);
    for (const set of [t.set, ...(t.altSets || [])].filter(Boolean)) gearPrefixes.push(set + '_');
    for (const f of l.families || []) gearPrefixes.push(tx`${t.prefix || ''}${f}_`);
  }
  const isGear = id => gearIds.has(id) || gearPrefixes.some(p => id.startsWith(p));
  // Вещи, которыми пользуются по ситуации (оружие, броня, инструменты, Power Orb, аксессуары, Equipment), — тоже не «без дела»:
  // Summoning Ring нужен в данжах, Power Orb — в бою, топор — для Foraging. Продать советуем только то, чем не пользуются.
  const USABLE = /SWORD|BOW|WAND|STAFF|DAGGER|DEPLOYABLE|WEAPON|GAUNTLET|PICKAXE|DRILL|HOE|AXE|SHOVEL|ROD|CHISEL|SHEARS|HELMET|CHESTPLATE|LEGGINGS|BOOTS|NECKLACE|CLOAK|BELT|GLOVES|BRACELET|ACCESSORY|HATCESSORY|POWER STONE|ORB|LASSO|NET|VACUUM/;
  const isUsable = i => USABLE.test(String(i.type || '').toUpperCase()) || /(_ORB|_RING|_TALISMAN|_ARTIFACT|_RELIC)$/.test(i.id || '');
  const sellable = (ctx.gear?.topItems || [])
    // сданное в Museum (одолженное обратно) и Soulbound продать нельзя — не советуем
    .filter(i => /Backpack|Рюкзак|Ender Chest|Эндер|Vault|Хранилище/.test(i.where || '') && i.value > 5_000_000 && !isGear(i.id || '') && !isUsable(i) && canSellCopy(i))
    .slice(0, 8);
  if (sellable.length) {
    add({
      id: 'money-idle', cat: 'Деньги', priority: 52, effort: 'минуты',
      title: ru`Без дела лежит ~${fmtCoins(sellable.reduce((s, i) => s + i.value, 0))}`,
      why: 'Эти предметы лежат в рюкзаках и сундуках, и это не снаряжение и не инструменты. Если они не нужны для крафта, их можно продать и вложить в шаги выше.',
      how: sellable.map(i => tx`${i.name} (${i.where}) — ~${fmtCoins(i.value)}`),
      link: 'money',
    });
  }
}

/** Лучший активный заработок игрока, монет в час (0 — способы заработка не посчитаны). */
export const bestPerHour = ctx => Math.max(0, ...((ctx.opts.moneyMethods || []).filter(x => x.available && x.mode !== 'passive').map(x => x.coinsPerHour || 0)));

/** План покупок: шаги с ценой по порядку приоритета и сколько часов заработка они стоят. */
export function purchasePlan(steps, ctx) {
  const buy = steps.filter(s => s.cost > 0).sort((a, b) => b.priority - a.priority);
  const perHour = bestPerHour(ctx);
  let acc = 0;
  return buy.map(s => {
    acc += s.cost;
    return {
      stepId: s.id, title: s.title, cost: s.cost, cumulative: acc,
      affordableNow: acc <= ctx.liquid,
      hoursOfFarming: perHour ? Math.max(0, (acc - ctx.liquid) / perHour) : null,
    };
  });
}
