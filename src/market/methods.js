// Методы заработка: проверка требований по профилю, доход в час, план «что открыть дальше»
import { profileMode } from '../lib/profile-mode.js';
import { bazaarFlips, craftFlips, forgeFlips, planForge, buyPrice } from './flips.js';
import { CROP_DATA, CROP_PAIR, cropProfits } from './crops.js';
import { trend } from './history.js';
import { nameOf, marketId } from './util.js';
import { unitValue, usesMagicFind } from './drop-income.js';
import { methodMf } from '../calc/magic-find.js';
import { cropFortunes, cropMilestones, generalFarmingFortune } from './crop-fortune.js';
import { DIANA_PACE } from '../catalog/buffs.js';
import { placeClosed } from '../catalog/modes.js';
import { dianaMoney, SPADES as DIANA_SPADES, TREASURE as TREASURE_SHARE } from '../guides/diana-view.js';
import { fmtCoins as fmtC } from '../guides/combat/util.js';
import STAGE_FACTS from '../catalog/data/stage-facts.json' with { type: 'json' };
import { forgeSlots, quickForgeOf } from './forge.js';
import { personalRate } from './calibration.js';
import { checkCrafttext, collectionsFromNeu } from './requirements.js';
import { METHOD_DETAILS, EFFORT, RISK } from './method-details.js';
import { COMBAT_METHODS } from './methods/combat.js';
import { FISHING_METHODS } from './methods/fishing.js';
import { MISC_METHODS, MISC_PATCHES } from './methods/misc.js';
import { MINING_METHODS } from './methods/mining.js';
import { RESALE_METHODS } from './methods/resale.js';
import { CRIMSON_METHODS } from './methods-crimson.js';
import { PASSIVE_METHODS } from './methods-passive.js';
import { PASSIVE_DETAILS } from './method-details-passive.js';
import { mayorBoost, mayorNoteText } from './mayor-boost.js';
import { upgradeShared, methodUpgrades } from './method-upgrades.js';
import { loadoutSlots, loadoutQuote, parsePicks } from './method-loadout.js';
import { tx } from '../../i18n/msg.js';
import { npcCoinPrice } from '../lib/npc-shop.js';

Object.assign(METHOD_DETAILS, PASSIVE_DETAILS);

const M = 1_000_000;

// ---------- помощники по профилю ----------
const lvl = (o) => Number(o?.level || 0);
const skill = (m, k) => lvl(m?.skills?.[k]);
const slayer = (m, k) => lvl(m?.slayers?.[k]);
const cata = m => lvl(m?.dungeons?.catacombs);
const floors = (m, f) => Number(m?.dungeons?.floors?.[f] || 0);
const master = (m, f) => Number(m?.dungeons?.masterFloors?.[f] || 0);
const hotm = m => lvl(m?.mining?.hotm);
const kuudra = (m, t) => Number(m?.crimson?.kuudra?.[t] || 0);
// Тиры Kuudra открываются репутацией любой из фракций (Mages или Barbarians)
const crimsonRep = m => Math.max(Number(m?.crimson?.barbarianRep || 0), Number(m?.crimson?.mageRep || 0));

/** Все id предметов игрока (инвентарь, броня, гардероб, эндер-сундук, рюкзаки, хранилище, экипировка). */
export function ownedIds(m) {
  if (m?._ownedIds) return m._ownedIds;
  const set = new Set();
  const inv = m?.inv || {};
  const walk = v => {
    if (!v) return;
    if (Array.isArray(v)) { for (const x of v) walk(x); return; }
    if (typeof v === 'object') {
      // детали удочки (крючок, грузило, леска) стоят в самой удочке — считаем их своими (Spooky/Hotspot Hook)
      if (typeof v.id === 'string') { set.add(v.id); for (const u of v.upgrades || []) if (u?.kind === 'rod' && u.id) set.add(u.id); return; }
      for (const x of Object.values(v)) walk(x);
    }
  };
  for (const k of ['inventory', 'armor', 'equipment', 'wardrobe', 'enderChest', 'vault', 'backpacks', 'quiver', 'fishingBag', 'toolkit']) walk(inv[k]);
  for (const p of m?.pets || []) if (p?.type) set.add(tx`PET_${p.type}`);
  try { Object.defineProperty(m, '_ownedIds', { value: set, enumerable: false }); } catch {}
  return set;
}

/** Есть ли у игрока хоть один из предметов. Шаблон "*_CRIMSON_CHESTPLATE" ловит HOT_/BURNING_/… варианты, "THEORETICAL_HOE*" — все тиры. */
export function hasAny(m, patterns) {
  const ids = ownedIds(m);
  return patterns.some(p => {
    if (p.startsWith('*')) { const suf = p.slice(1); for (const id of ids) if (id.endsWith(suf)) return true; return false; }
    if (p.endsWith('*')) { const pre = p.slice(0, -1); for (const id of ids) if (id.startsWith(pre)) return true; return false; }
    return ids.has(p);
  });
}

const fmtN = n => Number(n || 0).toLocaleString('ru-RU');
/** Требование «уровень X+» с тем, что есть у игрока сейчас: «Farming 40+», have «у тебя 60». */
const need = (label, cur, min, extra = {}) => ({ text: tx`${label} ${min}+`, ok: cur >= min, have: tx`у тебя ${fmtN(cur)}`, ...extra });
const raz = n => (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'раза' : 'раз');
const runs = n => (n > 0 ? tx`пройден ${fmtN(n)} ${raz(n)}` : 'ещё не пройден');

const fmtM = n => tx`${(n / M).toLocaleString('ru-RU', { maximumFractionDigits: 1 })} млн`;

/** Живые деньги игрока: кошелёк + Bank. */
const liquid = m => Number(m?.purse || 0) + Number(m?.bank || 0) + Number(m?.personalBank || 0); // как в плане: кошелёк, Bank и личный Bank
/**
 * Сколько игрок реально может вложить в один крафт: живые деньги, а если богатство известно — до 20% от него
 * (часть можно продать). Крафт за 500 млн при богатстве 300 млн не предлагаем.
 */
export function spendBudget(m, o = {}) {
  return Math.max(liquid(m), Number(o.networth || 0) * 0.2, 1 * M);
}

/**
 * Каталог методов. range — ориентир в монетах/час для уверенной экипировки (оценка сообщества, 2025–2026);
 * compute — точный расчёт по живым ценам. mode: active — нужна игра, passive — идёт само, daily — раз в день.
 */
// Diana: доход с одной норы — модель гайда (guides/diana-view.js dianaMoney: веса мобов и сокровища нор по вики,
// дроп мобов из справочника) при твоём Griffin, лопате и Magic Find. Сколько нор в час — знает только игрок:
// без его числа берём темп опытных игроков из справочника (buffs.js DIANA_PACE) и помечаем его как типичный.
const SPADE_COST = { id: 'ANCESTRAL_SPADE', ...STAGE_FACTS.ANCESTRAL_SPADE.cost };
export const DIANA_MAX_BURROWS = 600;
const GRIFFIN_TIERS = ['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY', 'MYTHIC'];
function dianaCompute(ctx, m, o = {}) {
  if (!ctx.catalog) return null;
  const g = Math.max(-1, ...(m?.pets || []).filter(p => p?.type === 'GRIFFIN').map(p => GRIFFIN_TIERS.indexOf(p.tier)));
  const spade = [...DIANA_SPADES].reverse().find(s => hasAny(m, [s.id])) || null;
  const price = id => unitValue(ctx, marketId(id, ctx.items))?.unit || 0;
  const mf = methodMf('diana', m, o.magicFind, o.perks); // с перком Pathfinder, если он идёт
  const dm = dianaMoney({ catalog: ctx.catalog, price }, { g: Math.max(g, 0), spade, mf });
  const row = dm?.rows?.[Math.max(g, 0)];
  if (!row || !(row.per100 > 0)) return null;
  // Без Griffin мобы из нор не выходят: считаем только сокровища (25% нор с добычей; первая нора цепочки пустая)
  const per = g >= 0 ? row.per100 / 100 : dm.filled * TREASURE_SHARE * dm.treasure, rare = g >= 0 ? row.rare100 / 100 : 0;
  const bph = Number(o.dianaBurrows) > 0 ? Math.min(DIANA_MAX_BURROWS, Number(o.dianaBurrows)) : null;
  const invClosed = !m?.inv || !!m.inv.apiDisabled;
  const who = g >= 0 ? tx`Griffin ${GRIFFIN_TIERS[g][0] + GRIFFIN_TIERS[g].slice(1).toLowerCase()}` : 'отсутствии Griffin (мобы из нор не выходят, считаем только сокровища)';
  const top = row.parts.slice(0, 3).map(x => tx`${x.mob.name} ${Math.round(x.share * 100)}% мобов`).join(', ');
  const detail = tx`Одна нора при ${who}, ${spade ? nameOf(ctx, spade.id) : invClosed ? 'Ancestral Spade (инвентарь закрыт, лопату не видно)' : 'Ancestral Spade (в профиле лопаты нет)'} и Magic Find ${mf}: ≈${fmtC(per)}, из них редкие дропы (шанс 5% и ниже) ≈${fmtC(rare)} — это в среднем за долгий срок. Первая нора цепочки — только стрелка. ${g >= 0 ? tx`В остальных 75% — моб (${top}), 25% — сокровище ≈${fmtC(dm.treasure)}.` : tx`Сокровище ≈${fmtC(dm.treasure)}, оно в 25% остальных нор.`} Magic Find с 0.27.3 умножает весь дроп мобов, сокровища — нет.${bph ? tx` При ${bph} норах в час: ≈${fmtC(per * bph)}/ч, без редких ≈${fmtC((per - rare) * bph)}/ч.` : tx` Темп ${DIANA_PACE.range[0]}–${DIANA_PACE.range[1]} нор в час — оценка по замерам других игроков, своё число можно вписать в этом же окне.`}`;
  const out = { detail, luckShare: per > 0 ? Math.round(rare / per * 100) / 100 : 0, diana: { perBurrow: Math.round(per), rarePerBurrow: Math.round(rare), treasure: Math.round(dm.treasure), griffin: g, spade: spade?.id || null, mf, burrowsPerHour: bph } };
  // со своим числом доход один; разброс — только у чужого темпа. Стабильное и удачу делит luckShare
  const pace = bph ? [bph, bph] : DIANA_PACE.range;
  return { ...out, coinsPerHour: Math.round(per * pace[1]), range: pace.map(x => Math.round(per * x)),
    basis: [bph ? { text: tx`${bph} нор в час — твоё число` } : { text: 'темп — типичная оценка', typical: true, pace: true }, { text: who }, o.magicFind != null ? { text: tx`Magic Find ${mf}` } : { text: 'Magic Find неизвестен, считаем без него', typical: true }] };
}

export const METHODS = [
  {
    id: 'farming', title: 'Фарм культур в Garden', tag: 'Farming', mode: 'active',
    desc: 'Доход посчитан по живым ценам для лучшей культуры при твоём Farming Fortune, инструменте и Crop Upgrade; продаём в том виде, который выгоднее (NPC, сырьё или сжатое на Bazaar).',
    req: m => [need('Farming', skill(m, 'farming'), 40)],
    compute: (ctx, m, o) => {
      // Fortune у каждой культуры свой: общий (вещи, Farming, Anita, питомец) + инструмент этой культуры + её Crop Upgrade
      const f = cropFortunes(m, CROP_DATA.map(c => c.id), { general: o.farmingFortune, milestones: cropMilestones(m, CROP_DATA, ctx.constants?.garden?.crop_milestones) });
      let list = cropProfits(ctx, Object.fromEntries(Object.entries(f.crops).map(([id, x]) => [id, x.total])), { bps: o.bps });
      // Sunflower и Moonflower — одна ферма, днём одно, ночью другое: доход пополам, иначе ночная цена выглядела бы круглосуточной
      const pair = CROP_PAIR.map(id => list.find(c => c.id === id));
      if (pair.every(c => c?.perHour)) {
        const avg = (pair[0].perHour + pair[1].perHour) / 2, name = pair.map(c => c.name).join(' и ');
        list = list.filter(c => !pair.includes(c)).concat({ ...pair[0], name, perHour: avg, sellAsName: [...new Set(pair.map(c => c.sellAsName))].join(' и ') }).sort((a, b) => b.perHour - a.perHour);
      }
      const best = list[0];
      if (!best?.perHour) return null;
      const x = f.crops[best.id], closed = !m?.inv || !!m.inv.apiDisabled;
      return {
        coinsPerHour: best.perHour,
        detail: tx`Лучшая культура: ${best.name}, продавать как ${best.sellAsName} (${best.market}). Farming Fortune ${x.total}: общий ${x.general}, инструмент ${x.tool + x.toolFF}, Crop Upgrade ${x.upgrade}.${o.farmingFortune == null ? closed ? ' Инвентарь закрыт в API, поэтому брони и инструмента в расчёте нет.' : ' Не учтены Personal Bests, Garden Chips, Garden Bestiary, Crop Analyzer, Account Upgrade и временные бонусы.' : ''} Посчитан только урожай; Pests, Jacob's Contest, дропы брони и Dicer — сверху. Темп: 19,5 блока в секунду и 90% времени в фарме.`,
        top: list.slice(0, 3).map(c => ({ id: c.id, name: c.name, perHour: c.perHour })),
      };
    },
    drops: ['ENCHANTED_NETHER_STALK', 'ENCHANTED_MELON_BLOCK', 'ENCHANTED_SUGAR_CANE', 'ENCHANTED_COCOA'],
  },
  {
    id: 'bazaar-flip', title: 'Флипы на Bazaar', tag: 'Торговля', mode: 'active',
    desc: 'Ставишь ордера на покупку и продажу по самым ходовым товарам и перебиваешь конкурентов. Нужен стартовый капитал и внимание; доход — сумма трёх лучших флипов прямо сейчас.',
    req: m => [{ text: 'Капитал от 10 млн', ok: liquid(m) >= 10 * M, soft: true, have: tx`монет в кошельке и банке: ${fmtM(liquid(m))}` }],
    compute: (ctx, m, o) => {
      // в обороте держим половину живых денег и делим её между тремя товарами (раньше каждому давали весь бюджет)
      const budget = Math.max(10 * M, liquid(m)) * 0.5;
      const flips = bazaarFlips(ctx, { limit: 3, budget: budget / 3 });
      if (!flips.length) return null;
      const sum = k => flips.reduce((s, f) => s + (f[k] || 0), 0);
      return {
        coinsPerHour: sum('perHour'), range: [sum('perHourLow'), sum('perHourHigh')],
        detail: tx`Лучшие сейчас: ${flips.map(f => f.name).join(', ')}. В обороте ${fmtM(budget)} (половина твоих монет). Считаем по обычному спреду за неделю и 1–4% оборота товара: остальное забирают конкуренты, которые перебивают ордера каждую минуту.`,
        top: flips.map(f => ({ id: f.id, name: f.name, perHour: f.perHour })),
      };
    },
  },
  {
    id: 'craft-flip', title: 'Крафт-флипы', tag: 'Торговля', mode: 'active',
    desc: 'Покупаешь ингредиенты, крафтишь и продаёшь дороже. Учтены налоги и объём рынка; у части рецептов нужна разблокированная коллекция.',
    req: () => [],
    compute: (ctx, m, o) => {
      // craftFlips сортирует по прибыли за крафт; для дохода в час берём лучшие по монетам в час.
      // Рецепты, которые игрок ещё не открыл (коллекция, HotM, слеер), и крафты дороже его бюджета не предлагаем.
      const colls = o.collections || collectionsFromNeu(ctx.items);
      const budget = spendBudget(m, o);
      const list = craftFlips(ctx, { limit: 120, includeForge: false, maxCost: budget, budget, skipSuspicious: true })
        .map(f => ({ ...f, reqOk: checkCrafttext(f.crafttext, m, colls).ok }))
        .filter(f => !f.suspicious && f.reqOk !== false)
        // рецепт с требованием, которое не проверить по профилю (коллекции нет в данных), — после проверенных
        .sort((a, b) => (b.reqOk === true) - (a.reqOk === true) || b.perHour - a.perHour).slice(0, 3);
      if (!list.length) return null;
      const f = list[0];
      return {
        coinsPerHour: f.perHour, range: [f.perHourLow || 0, f.perHour],
        detail: tx`Лучший сейчас: ${f.name} (+${fmtM(f.profit)} за крафт, продать реально ≈${(f.craftsPerHour * 24).toLocaleString('ru-RU', { maximumFractionDigits: 1 })} шт. в день). Учтён спрос: берём 3% дневного оборота на Bazaar и 15% продаж на аукционе, и только крафты до ${fmtM(budget)}. ${f.req || ''}`.trim(),
        top: list.map(x => ({ id: x.id, name: x.name, perHour: x.perHour })),
      };
    },
  },
  {
    id: 'forge', title: 'Forge в Dwarven Mines', tag: 'Mining', mode: 'passive',
    desc: 'Пассивный доход: загружаешь слоты Forge и забираешь результат. Посчитано на все слоты по лучшему рецепту прямо сейчас.',
    req: m => [need('HotM', hotm(m), 2)],
    compute: (ctx, m, o) => {
      const slots = o.forgeSlots ?? forgeSlots(m);
      const qf = quickForgeOf(m, o.quickForge);
      const colls = o.collections || collectionsFromNeu(ctx.items);
      const budget = spendBudget(m, o);
      const list = forgeFlips(ctx, { limit: 40, quickForge: qf, maxCost: budget, skipSuspicious: true })
        .filter(f => checkCrafttext(f.crafttext, m, colls).ok !== false);
      const plan = planForge(list, slots);
      if (!plan.used.length) return null;
      const f = plan.used[0];
      return {
        coinsPerHour: plan.perHour, range: [plan.perHourLow, plan.perHour],
        detail: tx`${plan.used.map(x => tx`${x.name} — ${x.slots} сл. (+${fmtM(x.profit)} за ${x.durationH} ч)`).join('; ')}. Слотов: ${slots}. В один рецепт кладём не больше слотов, чем успеешь продать${plan.idle >= 0.5 ? tx`; на ${Math.round(plan.idle * 10) / 10} сл. выгодного спроса не нашлось` : ''}. Нижняя граница — если продавать сразу, а не выставлять ордер.`,
        top: plan.used.slice(0, 5).map(x => ({ id: x.id, name: x.name, perHour: x.perHour * x.slots })),
      };
    },
  },
  ...MINING_METHODS,
  // слееры, данжи, Kuudra и фарм мобов — в methods/combat.js
  ...COMBAT_METHODS,
  {
    id: 'diana', title: 'Mythological Ritual (Diana)', tag: 'Ивенты', mode: 'active',
    desc: 'Копаешь Griffin Burrows: Chimera, Minos Relic, Daedalus Stick. Только когда у мэра или министра Diana перк Mythological Ritual.',
    compute: dianaCompute,
    req: (m, o) => [
      // Ивент даёт перк Mythological Ritual — у мэра или у министра Diana (как Fishing Festival у Marina)
      (() => {
        const perks = Array.isArray(o.perks) && o.perks.length ? o.perks : null;
        const on = perks ? perks.includes('Mythological Ritual') : !!o.mayor && /diana/i.test(o.mayor);
        return { text: 'Идёт Mythological Ritual (перк Diana)', ok: on, unknown: !perks && !o.mayor,
          have: !perks && !o.mayor ? 'мэр пока неизвестен' : on ? 'перк действует сейчас' : tx`сейчас мэр ${o.mayor || 'другой'}, у министра перка нет` };
      })(),
      { text: 'Питомец Griffin', ok: (m?.pets || []).some(p => p?.type === 'GRIFFIN'), soft: true, buy: ['GRIFFIN;4'] },
      // Без лопаты норы не найти. Цена у Diana — из справочника (stage-facts: ANCESTRAL_SPADE.cost); инвентарь закрыт — не знаем
      (() => {
        const closed = !m?.inv || !!m.inv.apiDisabled;
        const has = !closed && hasAny(m, DIANA_SPADES.map(s => s.id));
        return { text: 'Лопата Ancestral Spade (у Diana в Hub)', ok: has, soft: true, unknown: closed, npcCost: SPADE_COST,
          have: closed ? 'инвентарь закрыт в API' : has ? 'есть' : 'нет' };
      })(),
    ],
    drops: ['ENCHANTMENT_ULTIMATE_CHIMERA_1', 'MINOS_RELIC', 'DAEDALUS_STICK', 'GRIFFIN_FEATHER'],
  },
  {
    id: 'visitors', title: 'Garden Visitors', tag: 'Farming', mode: 'daily',
    desc: 'Выполняй заказы Visitors: Brass для SkyMart, Overgrown Grass, Jungle Key, опыт Garden. Отказывайся от убыточных заказов.',
    req: m => [{ text: 'Garden открыт', ok: !!m?.garden }],
    drops: ['JUNGLE_KEY', 'FINE_FLOUR', 'OVERGROWN_GRASS', 'DEDICATION;4'],
  },
  {
    id: 'experiments', title: 'Experimentation Table', tag: 'Ежедневно', mode: 'daily',
    desc: 'Ежедневные Superpairs дают Titanic Experience Bottle и дорогие книги. 10 минут в день.',
    req: m => [{ ...need('Enchanting', skill(m, 'enchanting'), 60), text: 'Enchanting 60', soft: true }],
    drops: ['TITANIC_EXP_BOTTLE', 'GRAND_EXP_BOTTLE', 'ENCHANTMENT_ULTIMATE_LEGION_1'],
  },
  ...FISHING_METHODS,
  ...MISC_METHODS,
  ...CRIMSON_METHODS,
  ...PASSIVE_METHODS,
  // Перепродажа и улучшение (книги, звёзды, Kismet) — отдельный файл, разбор в def.details
  ...RESALE_METHODS,
];
for (const p of MISC_PATCHES) Object.assign(METHODS.find(x => x.id === p.id) || {}, p);

function marketPrice(ctx, id) {
  if (ctx.npcOnly) return ctx.npc?.get(id) || 0;
  const bz = ctx.bazaar.get(id);
  if (bz) return bz.sell || bz.buy || 0;
  return ctx.bin.get(id)?.price || 0;
}

/**
 * Методы заработка с проверкой требований и доходом в час.
 * @param {object} member объект Member из ядра
 * @param {import('./flips.js').MarketCtx} ctx
 * @param {{ farmingFortune?: number|Record<string, number>, bps?: number, mayor?: string, forgeSlots?: number, quickForge?: number,
 *   sessions?: import('./calibration.js').Session[] }} [opts]
 */
// Методы, которые целиком держатся на Bazaar/аукционе: в Ironman, Stranded и Bingo их нет
const MARKET_ONLY = new Set(['bazaar-flip', 'craft-flip']);

// Вариант рынка для Ironman, Stranded и Bingo: продают только NPC (по цене NPC, без налога),
// покупают только у NPC за монеты. Те же расчёты методов, но доход — тот, что реально получит такой игрок.
const npcCtxCache = new WeakMap();
export function npcOnlyCtx(ctx) {
  if (!ctx || ctx.npcOnly) return ctx;
  if (npcCtxCache.has(ctx)) return npcCtxCache.get(ctx);
  const npcBuy = id => npcCoinPrice(ctx.items, id);
  const bazaar = new Map();
  for (const [id, p] of ctx.npc || []) if (p > 0) bazaar.set(id, { id, sell: p, buy: npcBuy(id), sellWeek: 1e12, buyWeek: 1e12 });
  const out = { ...ctx, npcOnly: true, npcBuy, bazaar, bin: new Map(), binVar: null, sold: null, history: null, binHistory: null, tax: 0 };
  npcCtxCache.set(ctx, out);
  return out;
}

// Где идёт способ (узел справочника). Режим, который туда не пускает (Stranded — только Private Island и Garden,
// справочник feature-facts.json → modeAccess), получает невыполнимое требование. Мобы Stranded (Zealot, Ghost и др.) спавнятся
// на своём острове (вики Stranded/Mobs), рыбалка там ловит существ других мест — такие способы место не закрывает.
const WHERE = {
  gemstones: 'island:crystal_hollows', 'mobs-automaton': 'island:crystal_hollows', 'crystal-nucleus': 'island:crystal_hollows', scatha: 'island:crystal_hollows', goblins: 'island:crystal_hollows',
  'mining-mithril': 'island:mining_3', cult: 'island:mining_3', forge: 'feature:forge', 'glacite-metals': 'island:mineshaft', 'glacite-mineshaft': 'island:mineshaft',
  'galatea-coupons': 'island:foraging_2', 'foraging-galatea': 'island:foraging_2', 'galatea-gather': 'island:foraging_2', 'fish-galatea': 'island:foraging_2',
  'foraging-park': 'island:foraging_1', trapper: 'island:farming_1', jerry: 'island:winter', carnival: 'carnival', 'rift-crafts': 'island:rift',
  matriarch: 'island:crimson_isle', kismet: 'island:dungeon_hub',
  // темп и дроп этих способов посчитаны по их острову: Ghost в Mist (на Stranded свой Ghost только с Combat 30 — вики
  // Stranded/Mobs, отдельно не считаем), пул существ Hub и Bayou ловится только там (вики Sea Creatures#Pools;
  // Bayou на Stranded отключён в 0.25 — вики Stranded, History)
  'mobs-ghost': 'island:mining_3', 'fish-water': 'island:hub', 'fish-bayou': 'island:fishing_1', 'fish-hollows': 'island:crystal_hollows',
  // Zealot в Dragon's Nest (The End); у Stranded свой Zealot (Stranded) — на острове с Combat 16 (вики Stranded/Mobs), его дроп и темп не посчитаны
  'mobs-zealot': 'island:combat_3',
};
// Своя причина, когда место закрыто, а моб в режиме появляется на своём острове (вики Stranded/Mobs)
const MODE_WHY = { island: { 'mobs-zealot': 'Zealot появляются на своём острове с Combat 16, доход с них не посчитан' } };
const whereOf = id => WHERE[id] || (/^(crimson-|kuudra-)/.test(id) ? 'island:crimson_isle' : /^dungeon-/.test(id) ? 'island:dungeon_hub' : null);

export function moneyMethods(member, ctx0, opts = {}) {
  const it = moneyMethodsSteps(member, ctx0, opts);
  let r = it.next();
  while (!r.done) r = it.next();
  return r.value;
}

/**
 * Те же расчёты, что moneyMethods, шагами: после каждого способа с расчётом по рынку — yield (id способа).
 * Разбор профиля (state.js analyzeMemberAsync) между шагами отвечает другим запросам: крафт-флипы, Forge и
 * перепродажи по отдельности короткие, а вместе держали сервер до 0,3–0,4 с после каждого обновления цен.
 */
export function* moneyMethodsSteps(member, ctx0, opts = {}) {
  const out = [];
  const mode = profileMode(member?.gameMode);
  const ctx = mode.market ? ctx0 : npcOnlyCtx(ctx0);
  // Улучшения «С улучшениями» — только с рынком (Ironman и др. не покупают) и по видимому профилю
  const shared = mode.market && member?.inv ? upgradeShared(member, ctx, id => marketPrice(ctx, id)) : null;
  const ffBase = { farmingFortune: opts.farmingFortune ?? (member ? generalFarmingFortune(member).total : 0) };
  for (const def of METHODS) {
    if (!mode.market && (MARKET_ONLY.has(def.id) || def.marketOnly)) continue;
    const reqs = def.req(member, opts);
    if (placeClosed(whereOf(def.id), member?.gameMode)) {
      const why = MODE_WHY[mode.id]?.[def.id];
      reqs.unshift({ text: why ? tx`Режим ${mode.label}: ${why}` : tx`Режим ${mode.label}: только Private Island и Garden`, ok: false, mode: true });
    }
    const hard = reqs.filter(r => !r.soft);
    const available = hard.every(r => r.ok);
    let computed = null;
    if (def.compute) {
      try { computed = def.compute(ctx, member, opts); } catch { computed = null; }
      yield def.id;
    }
    // Слеер: тир ещё не пройден 5 раз — доход «если начнёшь», к старту сначала пройти его (мягкое требование)
    if (computed?.tierUnproven && computed.tierInfo) reqs.push({ text: tx`Пройти T${computed.tierInfo.tier} хотя бы 5 раз (сейчас побед ${computed.tierInfo.kills})`, ok: false, soft: true });
    // Перки мэра и министра (Aatrox, Paul, Derpy…) меняют доход: множитель к расчёту и ориентиру, личные сессии не трогаем
    const boost = mayorBoost(def, opts.perks);
    const k = boost?.factor || 1;
    const range0 = def.range && !computed?.coinsPerHour ? def.range.map(x => x * M)
      : computed?.range && computed.coinsPerHour ? [Math.min(computed.range[0], computed.coinsPerHour), Math.max(computed.range[1], computed.coinsPerHour)] : null;
    const range = range0 && k !== 1 ? range0.map(x => x * k) : range0;
    // Одна цифра дохода везде (карточка, план, рекомендации): середина между осторожной и хорошей оценкой — среднее
    // геометрическое краёв диапазона, редкие дропы — по среднему ожиданию. Раньше у добычи в заголовке был верх диапазона,
    // у боя — середина. Части дохода (разбор, улучшения, гемы) приводим к той же цифре множителем norm.
    const raw = computed?.coinsPerHour ? computed.coinsPerHour * k : null;
    const modelMid = raw && range && range[0] > 0 && range[1] > 0 ? Math.sqrt(range[0] * range[1]) : null;
    // Свои сессии. С числом действий (червей, ранов, боссов) — свой темп × ожидание с действия: редкий дроп остаётся средним
    // ожиданием, и удачная или пустая сессия его не искажает. Только монеты — у способа на удаче нужно столько часов,
    // чтобы главный редкий дроп успел выпасть в среднем 3 раза (иначе это не темп, а везение).
    const bd0 = computed?.breakdown?.rows || (Array.isArray(computed?.breakdown) ? computed.breakdown : null);
    const tot0 = bd0?.length ? bd0.reduce((a, r) => a + Math.max(0, r.perHour || 0), 0) : 0;
    const rare0 = tot0 > 0 ? bd0.filter(r => r.rare && r.perHour > 0) : [];
    const luck0 = computed?.luckShare ?? (tot0 > 0 ? rare0.reduce((a, r) => a + r.perHour, 0) / tot0 : 0);
    const rareEvery = rare0.length ? [...rare0].sort((a, b) => b.perHour - a.perHour)[0].everyHours : null;
    const sessionsNeed = sessionsMinutesNeeded(luck0, rareEvery);
    const rate = computed?.actionRate?.[0] > 0 && computed.actionRate[1] > 0 ? computed.actionRate : null;
    const personal0 = personalRate(opts.sessions, def.id, ctx.now ?? Date.now());
    const byPace = personal0?.actionsPerHour > 0 && rate && (modelMid ?? raw) > 0;
    const personal = byPace ? { ...personal0, byPace: true, coinsPerHour: (modelMid ?? raw) * personal0.actionsPerHour / Math.sqrt(rate[0] * rate[1]) }
      : personal0 && sessionsNeed != null && personal0.minutes >= sessionsNeed ? personal0 : null;
    const mid = !personal ? modelMid : null;
    // По своему темпу части дохода (разбор, улучшения) пересчитываются к нему же: шапка и строки «откуда деньги» сходятся
    const norm = personal?.byPace && raw > 0 ? personal.coinsPerHour / raw : mid && raw > 0 ? mid / raw : 1;
    // Строки разбора посчитаны на верхнем темпе модели (rate[1]): при своём темпе меняется и «раз в N ч»
    const paceF = personal?.byPace ? personal0.actionsPerHour / rate[1] : 1;
    const kn = k * norm;
    const coinsPerHour = personal?.coinsPerHour ?? mid ?? raw ?? (range ? (range[0] + range[1]) / 2 : null);
    const source = personal ? 'personal' : computed?.coinsPerHour ? 'live' : def.range ? 'estimate' : null;
    const dropPrices = (typeof def.drops === 'function' ? def.drops(ctx) : def.drops || []).map(id => {
      const price = marketPrice(ctx, id);
      const hist = ctx.bazaar.has(id) ? ctx.history?.[id] : ctx.binHistory?.[id];
      const t = hist ? trend(hist, price, ctx.bazaar.has(id) ? 2 : 1, ctx.now) : null;
      return { id, name: nameOf(ctx, id), price, d7: t?.d7?.pct ?? null };
    }).filter(d => d.price);
    const moving = dropPrices.filter(d => d.d7 != null && Math.abs(d.d7) >= 10);
    const missing = reqs.filter(r => !r.ok && !r.unknown);
    const upgrade = missing.filter(r => r.buy || r.npcCost).map(r => {
      if (r.npcCost) {
        // покупка у NPC: монеты + вещи по цене рынка; без цены вещи — цена неизвестна
        const parts = (r.npcCost.items || []).map(i => (marketPrice(ctx, i.id) || 0) * i.count);
        const price = parts.every(Boolean) ? Math.round(r.npcCost.coins + parts.reduce((a, b) => a + b, 0)) : null;
        return { text: r.text, cheapest: price ? { id: r.npcCost.id, name: nameOf(ctx, r.npcCost.id), price } : null };
      }
      const opts2 = r.buy.map(id => ({ id, name: nameOf(ctx, id), price: marketPrice(ctx, id) })).filter(x => x.price).sort((a, b) => a.price - b.price);
      return { text: r.text, cheapest: opts2[0] || null };
    });
    const upgradeCost = upgrade.reduce((s, u) => s + (u.cheapest?.price || 0), 0);
    // Чего не знаем о стартовых вложениях: вещь нужна, но цены нет; инвентарь закрыт — не видно, есть ли вещь
    const invClosed = !member?.inv || !!member.inv.apiDisabled;
    const det = METHOD_DETAILS[def.id] || def.details || {};
    // Стартовый набор: что уже есть, что докупить и по какой цене. Требования с buy уже в upgrade — их не дублируем.
    const kit = computed?.kit || (det.kit || []).map(k => {
      const owned = k.own ? hasAny(member, k.own) : null;
      const offers = (k.buy || []).map(id => ({ id, name: nameOf(ctx, id), price: marketPrice(ctx, id) })).filter(x => x.price).sort((a, b) => a.price - b.price);
      return { text: k.text, owned: k.own && invClosed ? null : owned, capital: k.capital || null, cheapest: owned ? null : offers[0] || null, note: k.note || null };
    });
    const startUnknown = [
      ...(computed?.startUnknown || []),
      ...upgrade.filter(u => !u.cheapest).map(u => tx`${u.text}: цены нет`),
      ...kit.filter(k => k.owned === false && !k.cheapest && (det.kit || []).find(d => d.text === k.text)?.buy?.length).map(k => tx`${k.text}: цены нет`),
      ...(invClosed && (kit.some(k => k.owned === null && (det.kit || []).find(d => d.text === k.text)?.own) || reqs.some(r => r.buy)) ? ['инвентарь закрыт в API: не видно, что уже есть'] : []),
      ...reqs.filter(r => r.unknown).map(r => tx`${r.text}: не видно в профиле`),
    ];
    // Покупки окупаются доходом, а капитал в обороте возвращается — поэтому окупаемость считаем только по покупкам
    const buyCost = upgradeCost + kit.reduce((s, k) => s + (k.owned === false && k.cheapest ? k.cheapest.price : 0), 0);
    const capital = kit.reduce((s, k) => s + (k.capital || 0), 0);
    const startCost = buyCost + capital;
    let ups = null;
    if (shared && available && computed?.coinsPerHour && !personal) { try { ups = methodUpgrades(def, member, ctx, opts, computed, shared, ffBase); } catch { ups = null; } }
    // «Посчитано с»: свои вещи и статы, а что взято типичной оценкой — отдельной серой меткой
    const basis = computed?.basis ? [...computed.basis] : [];
    if (!computed?.basis) {
      // input — число игрока, которое входит в формулу; вещи из набора (kit) — только пометка «есть»
      if (opts.magicFind != null && usesMagicFind(def.id)) basis.push({ text: tx`Magic Find ${methodMf(def.id, member, opts.magicFind, opts.perks)}`, input: true });
      if (def.id === 'farming') basis.push({ text: tx`общий Farming Fortune ${Math.round(ffBase.farmingFortune)}`, typical: opts.farmingFortune == null && (!member?.inv || !!member.inv.apiDisabled), input: true });
      for (const k of kit) if (k.owned) basis.push({ text: k.text });
      if (source === 'live' && def.mode === 'active' && !/flip|resale|npc-to-market|book-combine|kismet/.test(def.id)) basis.push({ text: 'темп — типичная оценка', typical: true, pace: true });
      if (source === 'estimate') basis.push({ text: 'ориентир сообщества', typical: true });
    }
    // Насколько расчёт личный — по тому, что реально вошло в формулу:
    // sessions — по сессиям игрока; profile — в формуле его числа (статы, Magic Find, Farming Fortune, нор в час);
    // market — живые цены, а остальное типичное; estimate — ориентир сообщества. paceTypical — темп (действий в час) типичный.
    const inputs = computed?.basis ? basis.some(b => !b.typical && !b.pace) : basis.some(b => b.input && !b.typical);
    const fit = personal ? 'sessions' : source === 'live' ? (inputs ? 'profile' : 'market') : source === 'estimate' ? 'estimate' : null;
    const paceTypical = !personal && basis.some(b => b.pace && b.typical);
    // Стабильно и удача: доля дохода от редких дропов (шанс < 5%) в разборе «откуда деньги»
    const bd = computed?.breakdown?.rows || (Array.isArray(computed?.breakdown) ? computed.breakdown : null);
    let luckShare = null;
    if (computed?.luckShare != null) luckShare = computed.luckShare; // способ посчитал долю сам: за вычетом расходов и с RNG-метром
    else if (bd?.length) {
      const tot = bd.reduce((a, r) => a + Math.max(0, r.perHour || 0), 0);
      const rare = bd.filter(r => r.rare).reduce((a, r) => a + Math.max(0, r.perHour || 0), 0);
      if (tot > 0) luckShare = Math.round(rare / tot * 100) / 100;
    }
    // без разбора дропа долю удачи не знаем (null — «не известно»); 0 — только у способов, где редких дропов нет по устройству
    else if (computed?.coinsPerHour && NO_DROP_LUCK.has(def.id)) luckShare = 0;
    out.push({
      id: def.id, title: def.title, tag: def.tag, mode: def.mode, desc: def.desc,
      available, ready: available && missing.length === 0 && !reqs.some(r => r.unknown),
      reqText: reqs.map(r => tx`${r.unknown ? '❔' : r.ok ? '✅' : r.soft ? '⚠️' : '❌'} ${r.text}`),
      missing: missing.map(r => r.text),
      missingHard: missing.filter(r => !r.soft).length,
      unknownReq: reqs.some(r => r.unknown),
      coinsPerHour, coinsPerHourRange: personal ? null : range, source, fit, paceTypical,
      rankPerHour: Math.round(expectedPerHour({ coinsPerHour, coinsPerHourRange: personal ? null : range })),
      sourceText: (computed?.sourceText && source !== 'personal' ? computed.sourceText : source === 'personal' ? (personal.byPace ? tx`по твоему темпу (${fmtN(Math.round(personal.actionsPerHour))} ${computed?.actionLabel || 'действий'} в час, замеров ${personal.sessions}), редкие дропы — по шансам` : tx`по твоим замерам (${personal.sessions} шт.)`) : source === 'live' ? (range ? 'расчёт по текущим ценам и спросу: от осторожного до хорошего' : 'расчёт по текущим ценам') : source === 'estimate' ? 'ориентир сообщества для хорошей экипировки, до патча 0.27.3' : 'зависит от дня')
        + (!mode.market && source !== 'personal' ? tx`; в ${mode.label} продаёшь только NPC, поэтому реальный доход ниже` : ''),
      detail: computed?.detail || null, top: scaleRows(computed?.top, norm, paceF), breakdown: scaleRows(computed?.breakdown, norm, paceF), breakdownUnit: computed?.breakdownUnit || null, meter: computed?.meter || null,
      mayorNote: mayorNoteText(boost), mayorFactor: boost && boost.factor !== 1 ? boost.factor : null,
      dropPrices,
      marketNote: moving.length ? moving.map(d => tx`${d.name} ${d.d7 > 0 ? 'подорожал' : 'подешевел'} на ${Math.abs(d.d7).toLocaleString('ru-RU', { maximumFractionDigits: 1 })}% за неделю`).join('; ') : null,
      upgrade: upgrade.length ? upgrade : null, upgradeCost: upgradeCost || null,
      // Разбор метода: требования с тем, что есть у игрока, шаги, риски, стартовый капитал и окупаемость
      reqs: reqs.map(r => ({ text: r.text, status: r.unknown ? 'unk' : r.ok ? 'ok' : r.soft ? 'soft' : 'no', have: r.have || null, soft: !!r.soft })),
      reqDone: reqs.filter(r => r.ok).length, reqTotal: reqs.length,
      effort: det.effort || null, effortText: EFFORT[det.effort] || null,
      risk: det.risk || null, riskText: RISK[det.risk] || null,
      xp: det.xp || null, steps: computed?.steps || det.steps || [], risks: det.risks || [],
      kit, startCost, buyCost, capital,
      // startKnown: false — вложения не известны полностью (нет цены, закрыт инвентарь, требование не видно); «без вложений» тогда не пишем
      startKnown: startUnknown.length === 0, startUnknown,
      paybackHours: buyCost && coinsPerHour ? Math.round(buyCost / coinsPerHour * 10) / 10 : null,
      basis, luckShare, sessionsNeed,
      // что считать в своих сессиях способа на удаче: червей, ранов, боссов (темп модели — для сравнения)
      action: rate ? { label: computed.actionLabel || 'действий', rate } : null,
      upgrades: ups ? ups.list.map(u => ({ ...u, gainPerHour: Math.round(u.gainPerHour * kn), paybackHours: u.cost > 0 && u.gainPerHour > 0 ? Math.round(u.cost / (u.gainPerHour * kn) * 10) / 10 : u.paybackHours ?? null })) : null,
      // future — весь совместимый набор (а не только показанные 8 шагов), firstStep — эффект первого шага списка
      future: ups ? Math.round(ups.future * kn) : null,
      upgradeSet: ups ? { ...ups.set, gainPerHour: Math.round(ups.set.gainPerHour * kn) } : null,
      // В окне способа есть вкладка «Подобрать вещи» (methodLoadout)
      tryable: !!ups,
      // Окупаемость всего набора — по цене того же набора; если у части шагов цены нет, точный срок не обещаем
      // Гемы: зона, темп, порог тиков, продажа по каналам, чувствительность к цене и спросу, «сейчас надето», статы по источникам
      gem: computed?.gemStats ? {
        zone: computed.gemZone || null, uptime: computed.gemUptime, uptimeAssumed: !!computed.gemUptimeAssumed, tick: computed.gemTick || null,
        channels: (computed.gemChannels || []).map(c => ({ id: c.id, name: nameOf(ctx, c.id), units: Math.round(c.units * 10) / 10, perHour: Math.round(c.perHour * kn), market: c.market })),
        sensitivity: computed.gemSensitivity ? Object.fromEntries(Object.entries(computed.gemSensitivity).map(([kk, v]) => [kk, v == null || kk === 'priceChange' ? v : Math.round(v * kn)])) : null,
        worn: computed.gemWorn ? { ...computed.gemWorn, perHour: Math.round(computed.gemWorn.perHour * kn) } : null,
        sources: computed.gemStats.sources || [],
        ability: computed.gemStats.ability ? { selected: computed.gemStats.ability.selected, used: computed.gemStats.ability.used, assumed: computed.gemStats.ability.assumed } : null,
      } : null,
      futurePayback: ups && ups.set.cost > 0 && ups.set.gainPerHour > 0 && !ups.set.unpriced ? Math.round(ups.set.cost / (ups.set.gainPerHour * kn)) : null,
    });
  }
  // Порядок карточек — тот же, что у плана (methodTier): готовые с расчётом, потом с докупкой, потом ориентиры, потом закрытые
  return out.sort((a, b) => methodTier(a) - methodTier(b) || (b.mode === 'active') - (a.mode === 'active') || expectedPerHour(b) - expectedPerHour(a));
}

// Строки «откуда деньги» и «что выгоднее» в той же шкале, что основная цифра (см. norm)
const scaleRows = (rows, f, paceF = 1) => (Array.isArray(rows) ? (f === 1 && paceF === 1 ? rows : rows.map(x => (x.perHour != null ? { ...x, perHour: Math.round(x.perHour * f), ...(x.everyHours > 0 && paceF > 0 ? { everyHours: x.everyHours / paceF } : {}) } : x))) : rows || null);

/** Способы без редких дропов по устройству (руда, урожай, крафт, перепродажа, проценты): доля удачи 0, а не «неизвестно». */
const NO_DROP_LUCK = new Set(['gemstones', 'glacite-metals', 'mining-mithril', 'forge', 'farming', 'greenhouse', 'composter', 'craft-flip', 'npc-flip',
  'bazaar-flip', 'book-combine', 'kat-flip', 'galatea-coupons', 'minions', 'bits-shop', 'bank-interest', 'crimson-sulphur']);

export const SESSIONS_MAX_MIN = 6000;
/** Сколько минут своих сессий за 30 дней нужно, чтобы считать способ по ним: чем больше дохода от удачи, тем дольше. */
export const sessionsMinutesNeeded = (luck, rareEveryHours = null) => {
  if (!(luck >= 0.2)) return 30;
  // три средних срока до главного редкого дропа: для питомца Scatha (раз в ~12 ч) это ~36 ч, Divan's Alloy — сотни часов
  // больше 100 часов за месяц — по одним монетам свой расчёт не делаем (null): только по числу действий или по модели
  if (rareEveryHours > 0) { const m = Math.max(60, Math.ceil(rareEveryHours * 3 * 60)); return m > SESSIONS_MAX_MIN ? null : m; }
  return luck >= 0.5 ? 180 : 60;
};

const isEstimate = x => x.fit === 'estimate' || x.source === 'estimate';
/**
 * Одна ступень для карточек, плана и групп: 0 — можно начать сейчас и посчитано; 1 — доступно, но чего-то не хватает
 * (лопаты, питомца…); 2 — только ориентир сообщества; 3 — пока закрыто. Уверенность (свои сессии, профиль, типичный темп)
 * — метка, а не ступень: иначе способ со своим темпом обгонял в 30 раз более выгодный (ревью 14.12).
 */
export function methodTier(x) {
  if (!x.available) return 3;
  if (isEstimate(x)) return 2;
  // «посчитано» = есть положительный доход в час: убыточный или «зависит от дня» не встаёт над готовыми с расчётом
  return x.ready && expectedPerHour(x) > 0 ? 0 : 1;
}

/**
 * «Подобрать вещи» для одного способа: слоты с вариантами, доход и цена набора picks («drill:1,pet:2»).
 * Тот же расчёт, что «Сейчас» и «С улучшениями» в окне способа. null — способа нет или подбирать нечего.
 */
export function methodLoadout(member, ctx0, opts = {}, id, picks = '') {
  const def = METHODS.find(d => d.id === id);
  const mode = profileMode(member?.gameMode);
  if (!def?.compute || !mode.market || !member?.inv) return null;
  const ctx = ctx0;
  const sh = upgradeShared(member, ctx, x => marketPrice(ctx, x));
  const base = { farmingFortune: opts.farmingFortune ?? generalFarmingFortune(member).total };
  let computed = null;
  try { computed = def.compute(ctx, member, opts); } catch { computed = null; }
  if (!computed?.coinsPerHour) return null;
  const slots = loadoutSlots(def, member, ctx, opts, computed, sh, base);
  if (!slots.length) return null;
  const k0 = mayorBoost(def, opts.perks)?.factor || 1;
  // та же основная цифра, что в карточке: середина диапазона (см. norm в moneyMethods)
  const r = computed.range && computed.coinsPerHour ? [Math.min(computed.range[0], computed.coinsPerHour), Math.max(computed.range[1], computed.coinsPerHour)] : null;
  const k = r && r[0] > 0 && r[1] > 0 ? k0 * Math.sqrt(r[0] * r[1]) / computed.coinsPerHour : k0;
  const q = loadoutQuote(def, member, ctx, opts, computed, slots, parsePicks(picks, slots), { base, k });
  return { id: def.id, title: def.title, ...q };
}

/**
 * Доход в час для сравнения методов. У перепродаж разброс огромный (1,8–18 млн: «три лучшие сделки, если все пройдут»),
 * и по верху диапазона они всегда обгоняли стабильные методы. Поэтому при диапазоне берём среднее геометрическое его краёв.
 * Это эвристика для порядка в рейтинге, а не математическое ожидание дохода: на карточке остаётся coinsPerHour.
 */
export function expectedPerHour(x) {
  // Выход moneyMethods хранит разброс в coinsPerHourRange (у личных сессий его нет — берём их результат), описание способа — в range
  const [lo, hi] = x.coinsPerHourRange || (x.source === 'personal' ? null : x.range) || [];
  return lo > 0 && hi > 0 ? Math.sqrt(lo * hi) : x.coinsPerHour || 0;
}

// «около 5–8,4 млн в час», если у метода есть разброс, иначе одно число
const perHourText = x => {
  const [lo, hi] = x.coinsPerHourRange || [];
  const n = v => (v / M).toLocaleString('ru-RU', { maximumFractionDigits: 1 });
  // Главная цифра везде одна — coinsPerHour (середина диапазона); разброс — отдельно, после неё
  const m2 = v => tx`${(v / M).toLocaleString('ru-RU', { maximumFractionDigits: 2 })} млн`; // как на карточке
  return lo > 0 && hi > lo * 1.05 ? tx`${m2(x.coinsPerHour)} в час, разброс ${n(lo)}–${n(hi)} млн` : tx`${m2(x.coinsPerHour)} в час`;
};

/**
 * План заработка: что делать сейчас и что выгоднее всего открыть дальше (с окупаемостью вложений).
 * @returns {{ now: object[], passive: object[], daily: object[], next: object[], summary: string }}
 */
export function moneyPlan(member, ctx, opts = {}) {
  // список уже посчитан (маршрут «Заработка» отдаёт его рядом с планом) — второй раз не считаем
  const list = opts.list || moneyMethods(member, ctx, opts);
  // Ориентир сообщества не вытесняет расчёт: ступени methodTier, внутри — по доходу.
  // Сравниваем всех по одной метрике — expectedPerHour (и «сейчас», и «следующую цель»).
  const conf = x => (x.fit === 'sessions' || (x.fit === 'profile' && !x.paceTypical) ? 0 : 1);
  const tier = methodTier;
  const active = list.filter(x => x.mode === 'active' && x.available && expectedPerHour(x) > 0)
    .sort((a, b) => tier(a) - tier(b) || expectedPerHour(b) - expectedPerHour(a));
  const ready = active.filter(x => tier(x) === 0);
  const bestNow = ready[0] ? expectedPerHour(ready[0]) : 0;
  const next = list
    // цель — только посчитанный способ, который ещё не готов и даст больше лучшего готового; ориентиры и событийный
    // контент с неизвестным мэром (Diana) — не цели
    .filter(x => x.mode === 'active' && methodTier(x) !== 0 && !x.unknownReq && !isEstimate(x) && x.coinsPerHour > 0 && expectedPerHour(x) > bestNow)
    .map(x => {
      const gain = expectedPerHour(x) - bestNow;
      const paybackHours = x.upgradeCost && gain > 0 ? Math.round(x.upgradeCost / gain * 10) / 10 : null;
      return { id: x.id, title: x.title, coinsPerHour: x.coinsPerHour, coinsPerHourRange: x.coinsPerHourRange, gainPerHour: gain, missing: x.missing, missingHard: x.missingHard, upgrade: x.upgrade, upgradeCost: x.upgradeCost, paybackHours };
    })
    // ближайшие цели первыми: меньше жёстких требований не выполнено, затем больше прибавка
    .sort((a, b) => a.missingHard - b.missingHard || b.gainPerHour - a.gainPerHour)
    .slice(0, 5);
  const top = ready[0] || null;
  const summary = top
    ? tx`Сейчас выгоднее всего: ${top.title} — около ${perHourText(top)} (${top.sourceText}).` +
      (conf(top) === 1 ? ' Темп в расчёте типичный, а не твой.' : '') +
      (next[0] ? tx` Следующая цель: ${next[0].title} (около ${perHourText(next[0])}), не хватает: ${next[0].missing.join(', ') || 'опыта'}.` : '')
    : active.length ? 'Готового к старту способа с расчётом нет: ниже — что открыть и общие ориентиры.' : 'Нет данных о ценах — дождись первого обновления Bazaar.';
  return {
    // «Сейчас» — то, что можно начать сразу, в том же порядке, что карточки; без готовых — пусто (сводка объясняет)
    now: ready.slice(0, 5),
    // То же по группам: готовые по твоим числам; готовые с типичным темпом; посчитанные, выгоднее лучшего готового, но чего-то не хватает
    groups: {
      personal: ready.filter(x => conf(x) === 0).slice(0, 5),
      typical: ready.filter(x => conf(x) === 1).slice(0, 5),
      potential: active.filter(x => tier(x) === 1 && !x.unknownReq && expectedPerHour(x) > bestNow).slice(0, 5),
    },
    // Три подборки над карточками: «Выгодное», «Надёжное», «Перспективное» (решения и вид — здесь, факты — из расчёта способов)
    picks: pickCategories(member, ready, active, next, list),
    passive: list.filter(x => x.mode === 'passive' && x.available),
    daily: list.filter(x => x.mode === 'daily' && x.available),
    next, summary,
  };
}

/** Доля удачи ≤ этого — способ «надёжный» (остальное — стабильные деньги). */
export const RELIABLE_LUCK = 0.2;

/**
 * Подборки «Что выбрать сейчас».
 * best — лучшие готовые по основной цифре (coinsPerHour — середина диапазона; у личных — свой результат).
 * reliable — готовые с ИЗВЕСТНОЙ долей удачи ≤ 20% и риском не «высокий»; число — стабильная часть, порядок — по осторожному краю.
 * Способы, где доля удачи неизвестна (luckShare === null), в «Надёжное» не идут и считаются отдельно (unknownLuck).
 * perspective — что прибавит доход: набор улучшений готового способа, докупка вещей для нового способа или открытие цели.
 * Деньги (coins) и ресурсы без цены (Powder и т.п., resources) — раздельно; affordable — хватает ли бюджета (кошелёк + банк).
 */
export function pickCategories(member, ready, active, next, list) {
  const purse = Number(member?.purse ?? member?.currencies?.coin_purse) || 0;
  const bankRaw = member?.bank;
  const bank = Number.isFinite(Number(bankRaw)) && bankRaw != null ? Number(bankRaw) : null;
  const personalBank = Number(member?.personalBank) || 0;
  // как liquid(): кошелёк, Bank и личный Bank
  const budget = { purse: Math.round(purse), bank: bank == null ? null : Math.round(bank), personalBank: Math.round(personalBank), total: Math.round(purse + (bank || 0) + personalBank) };
  const lo = x => (x.coinsPerHourRange ? x.coinsPerHourRange[0] : x.coinsPerHour) || 0;
  const best = ready.slice(0, 3).map(x => ({ id: x.id, title: x.title, coinsPerHour: x.coinsPerHour, range: x.coinsPerHourRange || null, luckShare: x.luckShare, fit: x.fit, paceTypical: !!x.paceTypical }));
  const known = ready.filter(x => x.luckShare != null);
  const reliable = known
    .filter(x => x.luckShare <= RELIABLE_LUCK && x.risk !== 'high')
    .map(x => ({ id: x.id, title: x.title, stablePerHour: Math.round(x.coinsPerHour * (1 - x.luckShare)), carefulPerHour: Math.round(lo(x) * (1 - x.luckShare)), luckShare: x.luckShare, risk: x.risk || null }))
    .sort((a, b) => b.carefulPerHour - a.carefulPerHour)
    .slice(0, 3);
  const unknownLuck = ready.filter(x => x.luckShare == null).map(x => ({ id: x.id, title: x.title }));
  const persp = [];
  const resOf = ups => {
    const by = new Map();
    for (const u of ups) if (u.resource?.need > 0) {
      const r = by.get(u.resource.name) || { name: u.resource.name, need: 0, have: u.resource.have, left: 0 };
      r.need += u.resource.need; r.left = r.have == null ? null : Math.max(0, r.need - r.have);
      by.set(r.name, r);
    }
    return [...by.values()];
  };
  for (const x of ready) {
    const ups = (x.upgrades || []).filter(u => u.gainPerHour > 0);
    if (!ups.length || !(x.future > x.coinsPerHour)) continue;
    const gain = Math.round(x.future - x.coinsPerHour);
    const coins = x.upgradeSet?.cost || ups.reduce((s, u) => s + (u.cost || 0), 0);
    const first = [...ups].sort((a, b) => (a.cost || 0) - (b.cost || 0) || b.gainPerHour - a.gainPerHour)[0];
    persp.push({ id: x.id, title: x.title, kind: 'upgrades', gainPerHour: gain, futurePerHour: x.future, coins: Math.round(coins), unpriced: !!x.upgradeSet?.unpriced,
      resources: resOf(ups), steps: ups.length, first: { title: first.title, gainPerHour: first.gainPerHour, cost: first.cost || 0, need: first.need || null, item: first.item || null },
      paybackHours: x.futurePayback ?? (coins > 0 && gain > 0 ? Math.round(coins / gain * 10) / 10 : null) });
  }
  const bestNow = ready[0] ? expectedPerHour(ready[0]) : 0;
  for (const x of active.filter(y => methodTier(y) === 1 && y.buyCost > 0 && !y.unknownReq)) {
    const gain = Math.round(expectedPerHour(x) - bestNow);
    if (!(gain > 0)) continue;
    persp.push({ id: x.id, title: x.title, kind: 'buy', gainPerHour: gain, futurePerHour: x.coinsPerHour, coins: Math.round(x.buyCost), unpriced: false, resources: [],
      missing: x.missing || [], paybackHours: Math.round(x.buyCost / gain * 10) / 10 });
  }
  const seen = new Set(persp.map(p => p.id));
  for (const n of next) {
    if (seen.has(n.id)) continue;
    persp.push({ id: n.id, title: n.title, kind: 'unlock', gainPerHour: Math.round(n.gainPerHour), futurePerHour: n.coinsPerHour, coins: Math.round(n.upgradeCost || 0), unpriced: !n.upgradeCost && n.missingHard > 0,
      resources: [], missing: n.missing || [], paybackHours: n.paybackHours });
  }
  for (const p of persp) p.affordable = p.coins <= budget.total;
  persp.sort((a, b) => b.gainPerHour - a.gainPerHour);
  // весь список: сайт сам сортирует по приросту или окупаемости и фильтрует по бюджету
  return { best, reliable, unknownLuck, perspective: persp.slice(0, 30), budget, reliableLuck: RELIABLE_LUCK };
}

export { buyPrice };
