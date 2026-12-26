// Гайды по каждому слееру: тиры, что открывают уровни, снаряжение, дропы, деньги — по профилю игрока.
import { mfAgainstSlayer } from '../calc/magic-find.js';
import { petLadderSection } from './pets.js';
import { equipSection, equipNextStep } from './equipment.js';
import { SLAYER_INFO, SLAYER_UNLOCKS, SLAYER_RNG, SLAYER_COST, SLAYER_BOSS_XP, SLAYER_MAX_TIER } from './combat/data.js';
import { fmtCoins, plural, num, priceText, method, methodText, sortNext, nice, priceOfDrop } from './combat/util.js';
import { slayerPlan, VERDICT_RU, LACK_RU, lackText, timesText, fightText, lateText, DAGGER_PAIRS, daggerSteps, daggersFor, daggerNames, daggerCraft, pairTooEarly } from '../calc/slayer-ready.js';
import { kitUse } from '../calc/kit.js';
import { pieceDetail, upgradeHints, kitWeapons } from '../calc/kit-detail.js';
import { kitGemHint } from '../calc/gems.js';
import { SLAYER_BOSSES, slayerDamageRule, slayerRole, tierNeeds } from '../calc/slayer-bosses.js';
import { combatRoles } from '../advisor/lib/rules/gear.js';
import { sourcesFor } from '../catalog/index.js';
import { activePerks } from '../calendar/index.js';
import { tx } from '../../i18n/msg.js';
import { timecharmStatus, riftItems } from '../rift/index.js';
import { riftLoadout } from '../rift/gear.js';
import { riftGearView, vampireFightView, motesView } from './rift-view.js';
import { statsView, tiersView, levelsView, bossDrops, slayerStages, crossView, petsView, wearView, whereView, gearTipsView, dropUsesView, moneyView, tierDropRows, stepsView } from './slayer-view.js';
// слееры, у которых блоки на справочнике сверены и показаны владельцу
const V1_READY = new Set(['zombie', 'spider', 'wolf', 'enderman', 'blaze', 'vampire']);
const petCards = (sec, v1) => { const view = v1 && petsView(sec); return view ? { ...sec, view } : sec; };

// Equipment под каждого босса: общий путь один, но акценты разные
const SLAYER_EQ_NOTE = {
  zombie: 'Против Revenant важен урон по одной цели: Strength и Crit Damage. В слот Gloves / Bracelet хорошо подходит Shriveled Bracelet — он годится на любого босса. Его рецепт открывает другой слеер: Spider Slayer 7 (босс Tarantula Broodfather), крафтится из Tarantula Silk.',
  spider: 'Вещи за уровни Tarantula — лучшие для урона по любому боссу: Shriveled Bracelet (уровень 7, ещё +5 Magic Find на Tarantula) и The Primordial (уровень 8).',
  wolf: 'Своего Equipment у Sven нет: берут общий набор на урон. Shriveled Bracelet и The Primordial за Tarantula подходят и сюда.',
  enderman: 'Своего Equipment у Voidgloom нет: берут общий набор на урон. Shriveled Bracelet и The Primordial за Tarantula подходят и сюда.',
  blaze: 'Inferno Demonlord сам даёт лучшее Equipment: Demonlord Gauntlet (уровень 4, ×1,15 урона по Infernal-мобам) и Destruction и Annihilation Cloak (уровни 5 и 7: больше статов и ×1,025 / ×1,05 урона по слеерским боссам).',
};

const TONE = { proven: 'good', easy: 'good', ok: 'warn', hard: 'bad', no: 'bad', 'no-weapon': 'bad' };
const shortNum = n => (n >= 999_500 ? tx`${String(Math.round(n / 1e5) / 10).replace('.', ',')} млн` : n >= 1e3 ? tx`${Math.round(n / 1e3)} тыс.` : String(n));

/** Цена на рынке; у Ironman и Stranded рынка нет — 0, и тексты про покупку не показываются */
const marketPrice = ctx => (ctx.adv?.market === false ? () => 0 : id => ctx.price(id) || 0);
/** «побед 0 из 6 попыток» */
const triesText = t => tx`побед ${t.kills} из ${t.attempts} ${plural(t.attempts, 'попытки', 'попыток', 'попыток')}`;

/** Какой набор показать для тира: тиры ниже фарма — тем же набором; сохранённый набор, если он почти не хуже */
function pickKit(plan, t) {
  const farm = plan.farm;
  const src = farm && t.verdict === 'proven' && t.tier < farm.tier && (farm.best || (!t.best && farm.hypo?.best)) ? farm : t;
  const b = src.best || src.hypo?.best;
  const sv = src.best ? src.saved?.[0] : null;
  const useSaved = sv?.loadout?.name && b && sv.f.ttk <= b.f.ttk * 1.25 && sv.verdict === b.verdict;
  return { c: useSaved ? sv : b, saved: useSaved ? sv.loadout.name : null };
}
const setText = (c, saved, worn) => {
  const base = saved ? tx`набор «${saved}»${c.armor?.set ? tx` (${c.armor.set})` : ''}` : tx`${c.armor?.label || '—'}${c.armor?.set ? tx` (${c.armor.set})` : ''}`;
  // подобранный набор не надет: прямо говорим, что надето сейчас, чтобы таблица не выглядела так, будто не видит надетое
  return c.armor && !c.armor.equipped && worn ? tx`${base} — надень, сейчас на тебе ${worn}` : base;
};
/** Что надето на игроке: название сета или список частей */
function wornName(ctx) {
  const a = ctx.adv?.kit?.()?.armors?.find(x => x.key === 'worn');
  return a ? (a.set || a.items.filter(Boolean).map(i => String(i.name || i.id).replace(/§./g, '').replace(/[✪➊-➎]/g, '').trim()).join(', ')) : null;
}

/** Строки таблицы «Что надеть»: для каждого тира — оценка, лучший набор из твоих вещей и что подтянуть */
function wearRows(plan, ctx) {
  const worn = wornName(ctx), price = marketPrice(ctx);
  return plan.tiers.map(t => {
    const { c, saved } = pickKit(plan, t);
    if (!c) return [tx`T${t.tier}`, { text: VERDICT_RU[t.verdict] || t.verdict, tone: TONE[t.verdict] || 'muted' }, '—', '—', '—', '—'];
    if (t.verdict === 'no-weapon' && t.hypo) {
      // не хватает одного кинжала или обоих (daggersFor): второй у игрока может быть любой ступени
      const h = t.hypo, one = h.need.length === 1, cost = h.need.reduce((n, id) => n + price(id), 0), v = VERDICT_RU[h.verdict] || h.verdict;
      const what = one ? tx`${nice(ctx, h.need[0])}${cost ? tx`: ~${fmtCoins(cost)}` : ''}` : tx`кинжалы${cost ? tx`: ~${fmtCoins(cost)} за пару` : ''}`;
      return [tx`T${t.tier}`,
        { text: one ? tx`нет второго кинжала · с ним: ${v}` : tx`нет пары кинжалов · с ней: ${v}`, tone: TONE[h.verdict] || 'muted' },
        setText(c, saved, worn),
        { text: tx`${c.weapon.name} (Blaze ${h.pair.level})`, item: h.need[0] },
        c.pet?.pet ? c.pet.label : 'без питомца',
        // не потянуть и с кинжалами — покупать их рано
        !h.lack ? tx`сначала ${what}` : pairTooEarly(t) ? tx`сначала ${lackText(h.lack)}, потом ${what}` : tx`сначала ${what}, потом ${lackText(h.lack)}`];
    }
    const verdict = { text: tx`${VERDICT_RU[t.verdict] || t.verdict}${t.verdict === 'proven' || t.late ? '' : tx` · ${fightText(t.ttk)}`}`, tone: TONE[t.verdict] || 'muted' };
    // статов хватает, а попытки неудачные — дело в механиках; не успеть до срока — рядом с «урон» говорим, какой срок
    const need = t.failed ? tx`статов хватает, но ${triesText(t)}: разбери механики босса`
      : t.late ? tx`${lackText(t.lack)}: ${lateText(t)}` : t.lack ? lackText(t.lack) : t.verdict === 'proven' ? '—' : 'хватает';
    return [tx`T${t.tier}`, verdict, setText(c, saved, worn), { text: c.weapon.name, item: c.weapon.id }, c.pet?.pet ? c.pet.label : 'без питомца', need];
  });
}

/** Набор по частям: броня, оружие, снаряжение, питомец — для блока «по частям» и раскрытия тира в «Что надеть» */
function kitParts(c) {
  const items = (c.armor.items || []).map(it => pieceDetail(it, 'armor')).filter(Boolean)
    .map(d => ({ title: tx`${d.slot ? d.slot[0].toUpperCase() + d.slot.slice(1) + ': ' : ''}${d.name}`, items: [d.id], text: d.text }));
  for (const w of kitWeapons(c).map(it => pieceDetail(it, 'weapon'))) items.push({ title: tx`Оружие: ${w.name}`, items: [w.id], text: w.text });
  for (const w of (c.weapon?.pair || []).filter(x => x.hypo)) items.push({ title: tx`Оружие: ${w.name}`, items: [w.id], text: 'пока нет: расчёт сделан так, будто он уже есть' });
  if (c.equip && c.equip.key !== 'none') items.push({ title: tx`Снаряжение: ${c.equip.label}`, items: (c.equip.items || []).filter(i => i?.id).map(i => i.id).slice(0, 4) });
  if (c.pet?.pet) items.push({ title: tx`Питомец: ${c.pet.label}`, items: [] });
  return items;
}

/** Подпись набора: сохранённый набор игры, расчётные цифры и что включать самому, чтобы они сошлись (Soulcry, бонус Final Destination) */
function kitNote(key, { c, saved }) {
  const f = c.f, use = kitUse(c, SLAYER_BOSSES[key]?.types);
  return tx`${saved ? tx`Твой сохранённый набор «${saved}». ` : ''}По расчёту: удар ~${num(f.avg)}, урон в секунду ~${num(f.dps)}, Health ${num(f.health)}, EHP ~${num(Math.round(f.ehp))}.${use.length ? tx` Включай сам: ${use.join('; ')}.` : ''}`;
}

/** Раскрытие карточек «Что надеть»: для каждого тира — его набор по частям и расчётные цифры (null, если набора нет) */
function wearMore(plan, key) {
  return plan.tiers.map(t => {
    const k = pickKit(plan, t);
    return k.c?.armor ? { note: kitNote(key, k), parts: kitParts(k.c) } : null;
  });
}

/** Секции «по частям»: каждая часть набора для тира, который стоит фармить или пробовать, и что улучшить дешевле всего */
function kitSections(plan, key, ctx) {
  const t = plan.next && plan.next.open !== false && (plan.next.best || plan.next.hypo) ? plan.next : plan.farm || plan.tiers[0];
  if (!t) return [];
  const k = pickKit(plan, t), c = k.c;
  if (!c?.armor) return [];
  const items = kitParts(c);
  const lack = t.lack || t.hypo?.lack, late = lateText(t);
  // Пустые и слабые слоты гемов на вещах набора — по ценам Bazaar и под деньги игрока (calc/gems.js)
  const costs = ctx.constants?.gemstonecosts, market = ctx.adv?.market !== false;
  const gems = costs && market ? kitGemHint([...(c.armor.items || []), ...kitWeapons(c)].filter(i => i?.id), { costs, price: id => ctx.price(id), sell: id => ctx.price(id), coins: ctx.adv?.liquid || 0, role: 'melee', fmt: fmtCoins }) : null;
  const hints = upgradeHints(c, { types: SLAYER_BOSSES[key]?.types, lack, fmt: fmtCoins, more: gems, ...(market ? { price: id => ctx.price(id) } : {}) });
  const why = t.failed ? tx`Статов на T${t.tier} хватает, дело в механиках босса: ${triesText(t)}. Запас по вещам поможет.`
    : lack ? tx`Для T${t.tier} ${lack.map(x => LACK_RU[x]).join('; ')}.${late ? tx` По расчёту ${late}.` : ''}`
      : 'По вещам из твоего набора: чара против этого босса — первой, остальное от дешёвого к дорогому.';
  return [
    { kind: 'steps', title: tx`Набор под T${t.tier} по частям`, note: kitNote(key, k), items },
    { kind: 'steps', title: 'Что улучшить в первую очередь', note: why, items: hints.map(h => ({ title: h })) },
  ].filter(sec => sec.items.length);
}

/** Blaze: путь к кинжалам — что, с какого уровня, из чего крафт и сколько стоит */
function daggerSection(m, ctx) {
  const lvl = m.slayers?.blaze?.level || 0, price = marketPrice(ctx);
  const top = maxKilledTier(m.slayers?.blaze);
  // Ступень не нужна, если в обеих линейках есть кинжал сильнее (пара может быть смешанной) или её тир уже пройден
  const steps = daggerSteps(ctx.has, lvl), stronger = i => steps.every(s => s > i);
  return { kind: 'steps', title: 'Кинжалы по тирам', note: 'С T2 урон проходит только кинжалами с нужной Attunement, поэтому нужна пара: один закрывает Ashen и Auric, другой — Spirit и Crystal.',
    items: DAGGER_PAIRS.map((p, i) => {
      // нужен кинжал линейки, где нет ни его, ни кинжала сильнее
      const own = p.ids.filter(id => ctx.has(id)), need = p.ids.filter((id, line) => !ctx.has(id) && !(steps[line] > i));
      const cost = need.reduce((n, id) => n + price(id), 0);
      const skip = own.length < 2 && (!need.length || stronger(i) || top >= i + 2);
      const early = lvl < p.level ? tx`Откроется на ${p.level} уровне, сейчас ${lvl}.` : '';
      const state = own.length === 2 ? (early ? tx`Оба уже есть. ${early}` : 'Оба уже есть.') : skip ? (top >= i + 2 ? tx`T${i + 2} уже пройден.` : 'Не нужны: есть кинжалы сильнее.')
        : need.length === 1 ? tx`Не хватает ${nice(ctx, need[0])}. ${early || 'Уже можно брать.'}` : early || 'Уже можно брать.';
      return { title: tx`T${i + 2}: ${p.names} — с Blaze ${p.level}`, items: p.ids, done: own.length === 2 || skip, current: own.length < 2 && !skip && !early,
        text: [tx`Крафт: ${daggerCraft(p)}.`, tx`${cost && !skip ? tx`На Auction House ~${fmtCoins(cost)}${need.length > 1 ? ' за пару' : ''}. ` : ''}${state}`] };
    }) };
}

export const SLAYER_ORDER = ['zombie', 'spider', 'wolf', 'enderman', 'blaze', 'vampire'];
// Что нужно пройти, чтобы открыть босса (вики, страница Slayer)
// Vampire Slayer прошлых слееров не требует: его открывает Globulate Timecharm в Rift
const PREREQ = { spider: ['zombie', 2], wolf: ['spider', 2], enderman: ['wolf', 4], blaze: ['enderman', 3], vampire: ['wolf', 3] };
const globulateSecured = m => timecharmStatus(m.rift || {}, riftItems(m)).some(c => c.type === 'slime' && c.secured);
// Требования тира (Combat, уровень этого слеера) — из справочника: calc/slayer-bosses.js tierNeeds

const kills = sl => sl?.kills || {};
const maxKilledTier = sl => Math.max(0, ...Object.entries(kills(sl)).filter(([, k]) => k > 0).map(([t]) => Number(t)));

function prereqDone(m, key) {
  const p = PREREQ[key];
  if (!p) return true;
  const [other, tier] = p;
  return maxKilledTier(m.slayers?.[other]) >= tier;
}

/** Вещи слеера, из которых игрок уже скрафтил лучшую: Reaper Falchion ушёл в Halberd, Mastiff Armor — в Wolfhound (крафты справочника) */
function outgrown(key, ctx) {
  const all = new Set(Object.values(SLAYER_UNLOCKS[key] || {}).flat()), out = new Set();
  const dig = id => {
    for (const s of ctx.catalog ? sourcesFor(id, ctx.catalog).sources : []) if (s.kind === 'craft') for (const x of s.inputs || []) if (all.has(x.id) && !out.has(x.id)) { out.add(x.id); dig(x.id); }
  };
  for (const id of all) if (ctx.has(id)) dig(id);
  return out;
}

export function build(key, m, ctx) {
  const ctxName = id => nice(ctx, id);
  const info = SLAYER_INFO[key];
  const sl = m.slayers?.[key] || { level: 0, maxLevel: 9, xp: 0, kills: {} };
  const vamp = key === 'vampire';
  const cur = vamp ? 'Motes' : 'монет';
  const costs = SLAYER_COST[key] || SLAYER_COST.default;
  const bossXp = SLAYER_BOSS_XP[key] || SLAYER_BOSS_XP.default;
  const maxTier = SLAYER_MAX_TIER[key];
  const lvl = sl.level || 0;
  const maxLvl = sl.maxLevel || 9;
  const top = maxKilledTier(sl);
  const combat = m.skills?.combat?.level || 0;
  const needs = t => tierNeeds(key, t);
  const tierAllowed = t => needs(t).slayer <= lvl && needs(t).combat <= combat && t <= Math.min(maxTier, top + 1);
  const unlocked = prereqDone(m, key);
  let plan = null;
  if (!vamp) { try { plan = slayerPlan(m, key, typeof ctx.adv?.kit === 'function' ? ctx.adv.kit() : null, bossXp); } catch { plan = null; } }
  // Тир для фарма — по расчёту, как в «Что делать» (advisor/lib/rules/combat.js): самый высокий, который игрок проходит или потянет по статам;
  // без расчёта — самый высокий с победой. Тир выше предлагаем, если его уже разрешают уровни
  const farm = Math.min(maxTier, plan?.farm?.tier || Math.max(1, top));
  const tryNext = top > 0 && farm < maxTier && tierAllowed(farm + 1) ? farm + 1 : null;
  const left = sl.xpForNext ? Math.max(0, sl.xpForNext - (sl.xp || 0)) : 0;
  const bosses = left ? Math.ceil(left / bossXp[farm - 1]) : 0;
  const questCost = bosses * costs[farm - 1];
  const nextUnlocks = SLAYER_UNLOCKS[key]?.[lvl + 1] || [];
  const next = [];
  const mechOf = t => { const mech = info.tiers[t - 1]?.mech; return mech && !/^(Сильнее|Высший|Первый|Всё)/.test(mech) ? tx` На T${t}: ${mech}.` : ''; };

  if (vamp && lvl === 0 && top === 0 && !globulateSecured(m)) {
    const charms = timecharmStatus(m.rift || {}, riftItems(m));
    const order = ['wyldly_supreme', 'mirrored', 'chicken_n_egg', 'citizen', 'lazy_living', 'slime'];
    const left = order.map(t => charms.find(c => c.type === t)).filter(c => c && !c.secured);
    next.push({ priority: 88, title: 'Сначала открой Stillgore Château в Rift',
      why: tx`Дорогу к замку открывает Globulate Timecharm. Осталось: ${left.map(c => c.name).join(' → ')}. Следующий — ${left[0].name} (${left[0].areaName}): ${left[0].how} Потом Barrier Street (от 10:00 Rift Time), паркур Photon Pathway и разговор с Deer.` });
  } else if (!unlocked && lvl === 0) {
    const [o, t] = PREREQ[key];
    next.push({ priority: 85, title: tx`Сначала открой босса: пройди ${SLAYER_INFO[o].title} T${t}`, why: info.unlock });
  } else if (lvl === 0 && top === 0) {
    next.push({ priority: 88, title: tx`Начни ${info.title}: квест T1 у ${vamp ? 'Maddox в Stillgore Château' : 'Maddox the Slayer (Hub или Maddox Batphone)'}`,
      why: tx`Квест стоит ${num(costs[0])} ${cur}, первый уровень — ${num(left)} опыта (${Math.ceil(left / bossXp[0])} ${plural(Math.ceil(left / bossXp[0]), 'босс', 'босса', 'боссов')} T1). Где: ${info.where}.${nextUnlocks.length ? tx` Уровень 1 откроет: ${nextUnlocks.map(ctxName).join(', ')}.` : ''}` });
  }
  // У вампира два условия сразу: замок и Sven Packmaster T3. Замок выше, второе — отдельной строкой
  if (vamp && !unlocked && lvl === 0 && next.length && next[0].priority === 88) {
    const [o, t] = PREREQ[key];
    next.push({ priority: 85, title: tx`Сначала открой босса: пройди ${SLAYER_INFO[o].title} T${t}`, why: info.unlock });
  }
  if (left > 0 && (unlocked || lvl > 0) && !(lvl === 0 && top === 0)) {
    // время по расчёту тиров (calc/slayer-ready: опыт в час на нынешнем снаряжении); цена шага — один квест: без неё не начать
    const xph = plan?.tiers?.[farm - 1]?.xpHour;
    // на квест своего тира монет нет, а на тир ниже есть — шаг не «копить», а «бей тир ниже»
    const liquid = Number(ctx.adv?.liquid);
    const alt = !vamp && liquid >= 0 && costs[farm - 1] > liquid ? [...Array(farm - 1).keys()].map(i => farm - 1 - i).find(t => costs[t - 1] <= liquid) || null : null;
    const hrs = xph > 0 ? left / xph : null;
    next.push({ priority: 75, title: tx`${info.ru} ${lvl} → ${lvl + 1}: ~${num(bosses)} ${plural(bosses, 'босс', 'босса', 'боссов')} T${farm}`,
      why: tx`Осталось ${num(left)} опыта слеера (T${farm} даёт ${bossXp[farm - 1]}).${hrs ? tx` На нынешнем снаряжении это ~${hrs < 10 ? hrs.toFixed(1).replace('.', ',') : num(Math.round(hrs))} ч (~${num(Math.round(xph))} опыта в час).` : ''}${nextUnlocks.length ? tx` Откроет: ${nextUnlocks.map(ctxName).join(', ')}.` : ''} ${bosses > 1 ? tx`Один квест — ${vamp ? num(costs[farm - 1]) + ' Motes' : fmtCoins(costs[farm - 1])}, все — ~${vamp ? num(questCost) + ' Motes' : fmtCoins(questCost)}` : tx`Квест — ${vamp ? num(costs[farm - 1]) + ' Motes' : fmtCoins(costs[farm - 1])}`}`.replace(/\.?$/, '.')
        + (alt ? tx` На T${farm} монет пока нет — бей T${alt}: квест ${fmtCoins(costs[alt - 1])}, ${bossXp[alt - 1]} опыта за босса.` : '')
        + (top > 0 && farm > top ? tx` T${farm} ты ещё не проходил, но по твоим статам это ${VERDICT_RU[plan.tiers[farm - 1].verdict]}.${mechOf(farm)}` : ''),
      ...(vamp ? {} : { cost: costs[(alt || farm) - 1] }) });
  }
  const nx = plan?.tiers?.[tryNext - 1];
  if (tryNext && nx && (nx.verdict === 'hard' || nx.verdict === 'no')) {
    const tries = nx.attempts ? tx`На T${tryNext} пока ${triesText(nx)}. ` : '', late = lateText(nx);
    next.push(nx.failed
      ? { priority: 45, title: tx`T${tryNext}: статов хватает, разбери механики`, why: tx`${tries}По расчёту бой посильный, дело в механиках босса.${mechOf(tryNext)} Что надеть — в таблице ниже.` }
      : { priority: 45, title: tx`T${tryNext} по твоим статам: ${VERDICT_RU[nx.verdict]}`,
        why: tx`${tries}${nx.lack ? tx`Для T${tryNext} ${nx.lack.map(l => LACK_RU[l]).join('; ')}.` : 'Подтяни урон и живучесть.'}${late ? tx` По расчёту ${late}.` : ''} Что надеть — в таблице ниже.` });
  } else if (tryNext && nx?.verdict !== 'no-weapon') {
    const mult = bossXp[tryNext - 1] / bossXp[farm - 1];
    next.push({ priority: 70, title: tx`Пробуй T${tryNext}: ${timesText(mult)} больше опыта за босса`,
      why: tx`Ты проходишь T${top} (${num(kills(sl)[top] || 0)} ${plural(kills(sl)[top] || 0, 'победа', 'победы', 'побед')}).${(sl.attempts?.[tryNext] || 0) > (kills(sl)[tryNext] || 0) ? tx` На T${tryNext} пока ${kills(sl)[tryNext] || 0} ${plural(kills(sl)[tryNext] || 0, 'победа', 'победы', 'побед')} из ${sl.attempts[tryNext]} ${plural(sl.attempts[tryNext], 'попытки', 'попыток', 'попыток')}.` : ''}${mechOf(tryNext)}` });
  }
  // Inferno Demonlord без пары кинжалов: с T2 нужны оба, до 2 уровня их не взять в руки. Расчёта с парой нет — оружия не видно (Inventory API закрыт): молчим и о кинжалах
  const t2 = plan?.tiers?.[1], daggers = key === 'blaze' && unlocked && (lvl < 2 || (t2?.verdict === 'no-weapon' && t2.hypo))
    ? daggersFor(2, ctx.has, Math.max(2, lvl), t2?.hypo ? DAGGER_PAIRS.indexOf(t2.hypo.pair) : 0) : null;
  const market = ctx.adv?.market !== false, old = outgrown(key, ctx);
  if (daggers?.need.length) {
    const priority = lvl < 2 ? 72 : 80, early = pairTooEarly(t2), simple = daggers.pair === DAGGER_PAIRS[0], [ashen, spirit] = daggerNames(daggers.pair);
    const one = daggers.need.length === 1 ? ctxName(daggers.need[0]) : null, cost = daggers.need.reduce((n, id) => n + marketPrice(ctx)(id), 0), names = one ? tx`второй кинжал: ${one}` : simple ? 'Firedust и Twilight Dagger' : daggers.pair.names;
    // T2 не потянуть и с парой: первым делом то, чего не хватает, а кинжалы — потом
    if (early) next.push({ priority, title: tx`T2 пока рано: сначала ${lackText(early.lack)}, потом ${one ? 'второй кинжал' : 'кинжалы'}`,
      why: tx`И с парой ${early.best.weapon.name} T2 по твоим статам пока не потянуть — ${fightText(early.ttk)}, ${early.lack.map(l => LACK_RU[l]).join('; ')}. Что надеть и улучшить — ниже.` });
    else next.push({ priority, title: lvl < 2 ? tx`На 2 уровне возьми ${names}` : tx`Возьми ${names}`,
      why: tx`С T2 у босса щит Hellion Shield: без кинжала с нужной Attunement урон режется на 99%. ${ashen} закрывает Ashen и Auric, ${spirit} — Spirit и Crystal, поэтому нужны оба.${t2?.hypo ? tx` T2 с ними по твоим статам — ${VERDICT_RU[t2.hypo.verdict]}${t2.hypo.lack ? tx`: не хватает ${lackText(t2.hypo.lack, true)}` : ''}.` : ''}${simple ? '' : ' С парой послабее T2 пока не потянуть.'} Крафт: ${daggerCraft(daggers.pair, daggers.need)}${market ? ', или купи на Auction House' : ''}.`,
      ...(cost ? { cost } : {}) });
  }
  // инвентарь закрыт в API — есть ли эти вещи, не видно: взять их не зовём
  for (const [L, ids] of m.inv?.apiDisabled ? [] : Object.entries(SLAYER_UNLOCKS[key] || {})) {
    if (Number(L) > lvl || Number(L) < lvl - 2) continue;
    // вещь дороже трёх нынешних запасов монет — не шаг, а мечта: не показываем (как Hellfire Rod в trophy.js)
    const liquid = Number(ctx.adv?.liquid || 0), dear = id => market && liquid > 0 && ctx.price(id) > liquid * 3;
    const want = ids.filter(id => !ctx.has(id) && !old.has(id) && ctx.price(id) > 0 && !dear(id) && !(daggers?.need.length && /DAGGER/.test(id)) && /SWORD|KATANA|DAGGER|BOW|HELMET|CHESTPLATE|SCYTHE|AXE|TERMINATOR|STING|FOIL|SHORTBOW/.test(id)).slice(0, 2);
    if (!want.length) continue;
    next.push({ priority: 40 + Number(L), title: tx`Уже открыто ${L} уровнем: ${want.map(ctxName).join(', ')}`,
      // без рынка (Ironman, Stranded) цена ничего не даёт: говорим, как добыть
      why: (market ? tx`Цена на рынке: ${want.map(id => tx`${ctxName(id)} ${priceText(ctx, id)}`).join(', ')}` : want.map(id => tx`${ctxName(id)} — ${ctx.adv?.obtain?.(id)?.text || 'добыть самому'}`).join('. ')).replace(/\.?$/, '.'),
      ...(market ? { cost: Math.min(...want.map(id => ctx.price(id))) } : {}) });
  }
  let perks = [];
  try { perks = activePerks(); } catch { perks = []; }
  if (!vamp && left > 0 && perks.includes('Slayer XP Buff')) next.push({ priority: 74, title: 'Сейчас мэр Aatrox: +25% опыта слееров', why: 'Перк Slayer XP Buff действует до смены мэра. Самое время закрыть побольше квестов.' });

  // Таблица тиров
  const tierRows = info.tiers.map((t, i) => {
    const T = i + 1;
    const k = kills(sl)[T] || 0;
    const hp = t.hp && t.hp !== '—' ? t.hp : SLAYER_BOSSES[key]?.tiers?.[i]?.hp ? shortNum(SLAYER_BOSSES[key].tiers[i].hp) : '—';
    return [tx`T${T}`, hp, t.mech, vamp ? tx`${num(costs[i])} Motes` : fmtCoins(costs[i]), String(bossXp[i]), k ? { text: num(k), tone: 'good' } : { text: '0', tone: 'muted' }];
  });

  // Уровни и что они открывают
  const xpTable = ctx.adv?.data?.slayerXp?.[key] || [];
  const levelRows = [];
  for (let L = 1; L <= maxLvl; L++) {
    const ids = SLAYER_UNLOCKS[key]?.[L] || [];
    const got = L <= lvl;
    levelRows.push([
      got ? { text: tx`${L} ✓`, tone: 'good' } : String(L),
      xpTable[L - 1] != null ? num(xpTable[L - 1]) : '—',
      ids.length ? ids.map(id => tx`${ctxName(id)}${ctx.has(id) ? ' (есть)' : ''}`).join(', ') : 'постоянные статы',
    ]);
  }

  const drops = (SLAYER_RNG[key] || []).map(id => ({ id, p: priceOfDrop(ctx, id) })).sort((a, b) => b.p - a.p);
  const dropRows = drops.map(d => [{ text: nice(ctx, d.id), item: d.id }, d.p ? fmtCoins(d.p) : '—']);

  // Шаблон v1: карточки и данные справочника (catalog-kit.js). rows/text остаются для SEO и старых клиентов
  // новые блоки — только у гайдов, чьи данные справочника уже сверены (гайды переделываются по одному)
  const v1 = V1_READY.has(key);
  const hpOf = i => { const t = info.tiers[i]; return t?.hp && t.hp !== '—' ? t.hp : SLAYER_BOSSES[key]?.tiers?.[i]?.hp ? shortNum(SLAYER_BOSSES[key].tiers[i].hp) : '—'; };
  const lv = levelsView(ctx, { key, lvl, maxLvl, xpTable, fallback: SLAYER_UNLOCKS[key] || {} });
  const bd = v1 && bossDrops(ctx, key, SLAYER_RNG[key] || [], lvl);
  // редкий дроп первым: «куда идёт» показывает вещь через самый ценный материал (Shard of the Shredded, а не Viscera)
  const dropIds = bd ? [...bd.rows].sort((a, b) => (a.chance ?? 1) - (b.chance ?? 1)).map(r => r.id) : (SLAYER_RNG[key] || []);
  const stages = v1 && slayerStages(ctx, { key, lvl, unlocks: lv.unlocks, dropIds });
  const cross = v1 && crossView(ctx, { dropIds });
  const topTier = bd ? bd.mobs[bd.mobs.length - 1].tier : 0;
  // Деньги считаются под тир, который игрок уже проходит; верхний тир — для сравнения. Гостю — верхний
  const myTier = top > 0 ? Math.min(top, topTier) : topTier;
  const mfGear = ctx.analysis?.gear?.mf ? mfAgainstSlayer(ctx.analysis.gear.mf.total, key, lvl) : 0;
  const moneyV = v1 && bd && !vamp ? moneyView(ctx, {
    rows: tierDropRows(ctx, bd.mobs, myTier), tier: myTier, questCost: costs[myTier - 1] || 0, mf: mfGear, mine: top > 0,
    compare: myTier < topTier ? { rows: tierDropRows(ctx, bd.mobs, topTier), tier: topTier, questCost: costs[topTier - 1] || 0 } : null,
  }) : null;
  // Rift: свои вещи и свои статы. «Что надеть» и «Деньги» считаются по инвентарю Rift и ценам Motes Grubber
  const RL = vamp && ctx.catalog ? riftLoadout(m, ctx.catalog) : null;
  const riftGear = RL ? riftGearView(ctx, RL, { focus: 'boss' }) : null;
  const riftFight = RL ? vampireFightView(ctx, RL, { hp: info.tiers.map((t, i) => Number(String(hpOf(i)).replace(/\D/g, '')) || 0), kills: kills(sl), top, combat: m.skills?.combat?.level || 0 }) : null;
  const motesV = v1 && bd && vamp ? motesView(ctx, {
    rows: tierDropRows(ctx, bd.mobs, myTier), tier: myTier, questCost: costs[myTier - 1] || 0, burgers: RL?.burgers || 0, mine: top > 0, motes: m.guest ? null : (m.rift?.motes || 0),
    compare: myTier < topTier ? { rows: tierDropRows(ctx, bd.mobs, topTier), tier: topTier, questCost: costs[topTier - 1] || 0 } : null,
  }) : null;
  const usesV = v1 && bd && dropUsesView(ctx, { rows: [...bd.rows].sort((x, y) => (x.chance ?? 1) - (y.chance ?? 1)) });
  const views = {
    stats: statsView({ info, lvl, maxLvl, xp: sl.xp || 0, xpNext: sl.xpForNext || 0, prevXp: xpTable[lvl - 1] || 0, top, kills: kills(sl), bosses, farm, cost: questCost, vamp }),
    tiers: tiersView({ info, key, costs, bossXp, kills: kills(sl), top, needs, combat, lvl, vamp, hpOf }),
  };

  const dmgRule = vamp ? null : slayerDamageRule(key);
  // питомцы — под урон игрока, если босс такой принимает: магу для Sven Packmaster и Inferno Demonlord нужен питомец ближнего боя
  const petRole = slayerRole(key, m.guest || !ctx.adv?.m ? null : combatRoles(ctx.adv).at(-1)) || undefined;
  const eqStep = vamp ? null : equipNextStep(ctx, 'slayers', 44, { boss: key });
  if (eqStep) next.push(eqStep);
  const mt = method(ctx, tx`slayer-${key}`);
  const status = lvl >= maxLvl ? 'done' : lvl === 0 && top === 0 ? (unlocked ? 'start' : 'locked') : 'progress';
  return {
    summary: tx`${info.title}: уровень ${lvl} из ${maxLvl}${top ? tx`, лучший тир T${top}` : ''}${left ? tx`, до следующего ${num(left)} опыта` : ''}.`,
    status,
    level: { label: tx`${info.ru}-слеер`, value: lvl, max: maxLvl },
    next: sortNext(next),
    sections: [
      ...(v1 ? [{ kind: 'table', title: tx`${info.title} в цифрах`, columns: ['', ''], rows: views.stats.facts, view: views.stats }] : []),
      { kind: 'text', title: 'Где и как', text: [tx`Где: ${info.where}.`, tx`Открытие: ${info.unlock}.`, vamp ? 'Квесты оплачиваются Motes (валюта Rift).' : 'Квест берётся у Maddox the Slayer в Hub или по Maddox Batphone (открывается Wolf Slayer 3).'], ...(v1 ? { view: whereView({ info, vamp }) } : {}) },
      { kind: 'table', title: 'Тиры босса', note: 'HP и механики — по вики; опыт и цена квеста — по данным NEU.', columns: ['Тир', 'HP', 'Механика', 'Квест', 'Опыт', 'Твои убийства'], rows: tierRows, current: farm - 1, ...(v1 ? { view: { ...views.tiers, note: 'HP и механики — по вики; опыт и цена квеста — по данным NEU.' } } : {}) },
      ...(dmgRule ? [{ kind: 'text', title: 'Чем бить', text: [dmgRule.note, dmgRule.timeLimit ? tx`На бой ${dmgRule.timeLimit / 60} мин: не успеешь — босс исчезнет, а квест провалится.` : null, dmgRule.eggSacs?.note].filter(Boolean) }] : []),
      ...(stages ? [{ kind: 'table', news: 'slayer-path', title: 'Путь по этапам', note: 'Вещи этого слеера: за уровни, из дропа босса и из его материалов. Этап — по полному пути добычи, как в вики.', columns: ['Этап', 'Вещи'], rows: stages.stages.filter(x => x.count).map(x => [x.key, x.items.map(i => i.name).join(', ')]), view: { ...stages, note: 'Вещи за уровни, из дропа босса и из его материалов. Нажми на вещь — откроется её карточка в вики.' } }] : []),
      ...(vamp ? [] : [equipSection(ctx, 'slayers', { boss: key, note: SLAYER_EQ_NOTE[key] }), petCards(petLadderSection(ctx, 'slayers', { boss: key, cls: petRole, title: 'Питомцы для слееров' }), v1)]),
      ...(riftGear ? [{ kind: 'table', news: 'wear', title: 'Что надеть: твои вещи Rift', columns: ['Слот', 'Сейчас', 'Дальше'],
        rows: riftGear.items.map(t => [t.name, t.sub || '—', t.hint || '—']),
        view: { ...riftGear, note: RL.api && !m.guest
          ? 'Обычное снаряжение в Rift не действует: здесь свои вещи и свои статы. Надетое и лежащее в инвентаре Rift — из твоего профиля, статы вещей — из справочника. Лесенка в каждой плитке — от простой вещи к лучшей, ✓ — уже есть.'
          : (m.guest ? 'Обычное снаряжение в Rift не действует: здесь свои вещи и свои статы. Лесенка в каждой плитке — от простой вещи к лучшей. После входа на сайт здесь будут твои вещи из Rift.' : 'Обычное снаряжение в Rift не действует: здесь свои вещи и свои статы. Лесенка в каждой плитке — от простой вещи к лучшей. Hypixel не отдал твой инвентарь Rift: включи Inventory API в настройках SkyBlock или зайди в Rift, и здесь появятся твои вещи.') } }] : []),
      ...(riftFight ? [{ kind: 'table', title: 'Бой по твоим вещам', columns: ['Тир', 'Бой'], rows: riftFight.items.map(t => [t.name, [t.sub, ...t.facts.map(f => tx`${f[0]}: ${f[1]}`)].join(' · ')]),
        view: { ...riftFight, note: 'Урон в Rift — это Rift Damage оружия за удар, а здоровье — Hearts. Число ударов и запас Hearts посчитаны по твоим вещам из Rift; лечение и уклонение от атак в расчёт не входят.' } }] : []),
      ...(plan ? [{ kind: 'table', news: 'wear', title: 'Что надеть: твои вещи под каждый тир', note: 'Подобрано из твоих сетов в Wardrobe, наборов снаряжения, питомцев и оружия; луки берутся только там, где босс принимает стрелы. Если твой сохранённый набор почти не хуже — показан он. Расчёт примерный: без зелий, атрибутов, лечения и части бонусов с условием, поэтому тир, где у тебя уже есть победы, — «уже проходишь».', columns: ['Тир', 'Оценка', 'Броня', 'Оружие', 'Питомец', 'Что подтянуть'], rows: wearRows(plan, ctx), current: Math.max(0, (plan.farm?.tier || 1) - 1), ...(v1 ? { view: { ...wearView(wearRows(plan, ctx), plan.farm?.tier || 0, wearMore(plan, key)), note: 'Подобрано из твоих сетов в Wardrobe, наборов снаряжения, питомцев и оружия. Нажми на тир — раскроется набор по частям. Расчёт примерный: без зелий, атрибутов и лечения.' } } : {}) }, ...kitSections(plan, key, ctx).filter((x, n) => !v1 || n > 0 || !/по частям/.test(x.title))] : []),
      ...(!vamp && ctx.adv?.kit?.()?.blocked?.some(it => it.offense) ? [{ kind: 'table', title: 'Недоступные вещи', note: 'Боевые вещи, которые не вошли в расчёт: требования не выполнены или не подтверждены.', columns: ['Предмет', 'Требования'], rows: ctx.adv.kit().blocked.filter(it => it.offense).map(it => [{ text: it.name, item: it.id }, tx`нужно: ${it.requirements.join(', ')}`]) }] : []),
      ...(key === 'blaze' ? [(d => (v1 ? { ...d, view: stepsView(d) } : d))(daggerSection(m, ctx))] : []),
      { kind: 'steps', title: 'Снаряжение', items: info.gear.map(g => ({ title: g })), ...(v1 ? { view: gearTipsView(ctx, key, info.gear) } : {}) },
      { kind: 'table', title: 'Что открывают уровни', note: 'Опыт — сколько всего нужно набрать для уровня.', columns: ['Уровень', 'Опыт', 'Открывает'], rows: levelRows, current: Math.min(lvl, maxLvl - 1), ...(v1 ? { view: { ...lv.view, note: 'Рецепты — что можно скрафтить с этого уровня, «Носить» — что можно надеть. Опыт — сколько всего нужно набрать.' } } : {}) },
      { kind: 'table', news: 'slayer-drops', title: bd ? 'Дроп босса' : 'Редкие дропы', note: 'Дропы RNG-метра, отсортированы по текущей цене. Чем выше тир, тем выше шанс.', columns: ['Предмет', 'Цена'], rows: dropRows, ...(bd ? { view: { ...bd.view, note: 'Шанс — на верхнем тире. RNG — можно выбрать целью RNG Meter у Maddox: при полной шкале вещь выпадет гарантированно.' } } : {}) },
      ...(usesV ? [{ kind: 'table', title: 'Куда идёт дроп', columns: ['Материал', 'Что из него делают'], rows: usesV.items.map(t => [{ text: t.name, item: t.key }, t.facts.map(f => tx`${f[0]} (${f[1]})`).join('; ')]), view: { ...usesV, note: 'На каждый материал босса — что из него крафтят, сколько его нужно и на каком этапе игры вещь пригодится. Нажми на значок — откроется карточка вещи в вики.' } }] : cross && !v1 ? [{ kind: 'table', title: 'Куда идёт дроп в других ветках', columns: ['Ветка', 'Вещи'], rows: cross.items.map(t => [t.name, t.text]), view: { ...cross, note: 'Снаряжение других веток, которое крафтят из материалов этого босса.' } }] : []),
      { kind: 'text', title: 'Деньги', text: [info.money, methodText(mt)].filter(Boolean), ...(motesV ? { view: { ...motesV, note: 'Средний доход с одного квеста в Motes: мобы замка для вызова босса, 1 000 за победу и дроп по цене Motes Grubber (шанс × количество × цена), минус квест. Каждый съеденный McGrubber\'s Burger добавляет 5% к продаже. Magic Find из обычного мира в Rift не действует.' } } : {}), ...(moneyV ? { view: { ...moneyV, note: mfGear > 0
        ? tx`Средний доход с одного босса T${myTier} по ценам прямо сейчас: шанс × количество × цена. Редкие вещи падают не каждый раз, поэтому на короткой дистанции выйдет меньше, на длинной — так. Твой Magic Find +${num(Math.round(mfGear))} уже учтён: он увеличивает весь дроп с босса.`
        : tx`Средний доход с одного босса T${myTier} по ценам прямо сейчас: шанс × количество × цена. Редкие вещи падают не каждый раз, поэтому на короткой дистанции выйдет меньше, на длинной — так. Magic Find не учтён.` } } : {}) },
    ],
  };
}

export default SLAYER_ORDER.map(key => ({
  id: tx`slayer-${key}`, title: tx`${SLAYER_INFO[key].title} (${SLAYER_INFO[key].ru})`, icon: SLAYER_INFO[key].icon, group: 'combat',
  build: (m, ctx) => build(key, m, ctx),
}));
