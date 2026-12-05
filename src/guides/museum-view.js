// Гайд Museum по «Шаблону гайда v1»: блоки плитками.
// Список предметов музея, XP и тиры — NEU constants/museum.json (museum/catalog.js), расчёт — museum/analyze.js.
// Из справочника: этап вещи (по полному пути добычи) и карточка по нажатию. Цены — рынок прямо сейчас.
// По вики (сверено 05.12.2026, hypixelskyblock.minecraft.wiki/w/Museum): награды вех, лимит Special Items.
import { tx } from '../../i18n/msg.js';
import { stageOf, STAGE_RU } from './catalog-kit.js';
import { fmt, short, plural } from './gathering-util.js';
import { setIcon } from '../museum/analyze.js';
import { MILESTONE_REWARDS, MILESTONES, MILESTONE_XP, SPECIAL_LIMIT } from '../museum/catalog.js';

const bar = (a, b) => (b ? Math.max(0, Math.min(1, a / b)) : 0);
const iconOf = x => (x.set ? setIcon(x.set) : x.items?.length > 1 ? setIcon(x.items) : x.id);
const BASE_REWARD = ['+1% Bits Multiplier', '+2% Bank Interest'];
/** Этап вещи из справочника подписью: «Середина» */
const stageText = (ctx, id) => { const s = stageOf(ctx.catalog, id); return s ? STAGE_RU[s] || '' : ''; };

/** «В цифрах»: веха, сдано, XP музея, оценка, что можно сдать сейчас */
export function museumStatsView(ctx, mu) {
  const ms = mu.milestone;
  return {
    type: 'stats', label: tx`Вехи музея`,
    level: { value: ms.n, max: MILESTONES, progress: bar(ms.n, MILESTONES), hint: ms.nextXp != null ? tx`до вехи ${ms.next} ещё ${ms.toNext} XP` : tx`все вехи пройдены` },
    facts: [], rods: [],
    tiles: [
      { key: 'donated', icon: 'ITEM_FRAME', label: tx`Сдано`, text: tx`${fmt(mu.donated)} из ${fmt(mu.total)}`, sub: tx`предметов и сетов, с учётом низших тиров` },
      { key: 'xp', icon: 'EXP_BOTTLE', label: tx`XP музея`, text: fmt(mu.xp), sub: tx`веха каждые ${MILESTONE_XP}, столько же SkyBlock XP` },
      { key: 'bonus', icon: 'GOLD_INGOT', label: tx`Бонус вех`, text: tx`+${ms.n}% Bits`, sub: tx`и +${ms.n * 2}% Bank Interest` },
      mu.canDonate.length
        ? { key: 'can', icon: 'CHEST', label: tx`Можно сдать сейчас`, text: tx`+${mu.canDonateXp} XP`, sub: tx`${mu.canDonate.length} ${plural(mu.canDonate.length, 'предмет', 'предмета', 'предметов')} уже лежат у тебя` }
        : { key: 'value', icon: 'EMERALD', label: tx`Оценка музея`, text: mu.value ? short(mu.value) : '—', sub: mu.appraisal ? tx`Museum Appraisal куплен` : tx`Museum Appraisal с вехи 3` },
    ],
  };
}

/** Разделы музея: сдано и XP с полоской */
export function categoriesView(mu) {
  return {
    type: 'tiles', size: 'sm',
    items: mu.categories.map(c => ({
      key: c.id, icon: c.icon, name: c.name, value: tx`${c.donated} / ${c.total}`, bar: bar(c.xp, c.xpMax),
      sub: tx`${fmt(c.xp)} из ${fmt(c.xpMax)} XP`,
      ...(c.donated >= c.total ? { state: 'done' } : {}),
    })),
  };
}

/** Что уже лежит у игрока и не сдано */
export function canDonateView(ctx, mu, nm, { limit = 30 } = {}) {
  if (!mu.canDonate.length) return null;
  return {
    type: 'tiles', size: 'sm', show: 12,
    head: [{ label: tx`Всего`, value: tx`+${mu.canDonateXp} XP`, tone: 'good' }],
    items: mu.canDonate.slice(0, limit).map(x => ({
      key: x.id, icon: iconOf(x), open: iconOf(x), name: nm(x.id), value: tx`+${x.gain} XP`, state: 'next',
      sub: x.where.join(', '),
      ...(x.value ? { hint: tx`после сдачи не продать, сейчас ~${short(x.value)}` } : {}),
    })),
  };
}

/** План до следующей вехи: сначала своё, потом самое дешёвое за XP */
export function planView(ctx, mu, nm) {
  const plan = mu.milestonePlan;
  if (!plan?.steps.length) return null;
  return {
    type: 'tiles', size: 'sm',
    head: [
      { label: tx`Не хватает`, value: tx`${mu.milestone.toNext} XP` },
      ...(plan.reached ? [{ label: tx`Докупить`, value: plan.free ? tx`ничего` : tx`~${short(plan.coins)}`, tone: 'good' }] : []),
    ],
    items: plan.steps.map(s => ({
      key: s.id, icon: iconOf(s), open: iconOf(s), name: nm(s.id), value: tx`+${s.gain} XP`,
      ...(s.free ? { state: 'done', chip: { text: tx`уже есть`, tone: 'good' } } : { sub: tx`~${short(s.cost)}` }),
    })),
  };
}

/** Недостающие предметы: цена, XP, цена за 1 XP, этап из справочника */
export function missingView(ctx, list, nm, { perXp = false, limit = 18 } = {}) {
  if (!list.length) return null;
  return {
    type: 'tiles', size: 'sm', show: 12,
    items: list.slice(0, limit).map(x => {
      const stage = stageText(ctx, iconOf(x));
      return {
        key: x.id, icon: iconOf(x), open: iconOf(x), name: nm(x.id),
        value: perXp ? tx`${short(x.perXp)} за XP` : tx`~${short(x.cost)}`,
        sub: perXp ? tx`+${x.gain} XP за ~${short(x.cost)}` : tx`+${x.gain} XP`,
        ...(stage ? { chip: { text: stage, tone: 'muted' } } : {}),
        ...(x.items?.length > 1 ? { hint: tx`сет из ${x.items.length} частей, цена за все` } : {}),
      };
    }),
  };
}

/** Неполные сеты: что есть, чего не хватает и сколько докупить */
export function partialSetsView(ctx, mu, nm, sets, { limit = 15 } = {}) {
  if (!mu.partialSets.length) return null;
  return {
    type: 'tiles', size: 'sm', show: 9,
    items: mu.partialSets.slice(0, limit).map(s => {
      const icon = setIcon(sets(s.id) || s.have);
      return {
        key: s.id, icon, open: icon, name: nm(s.id), value: tx`${s.have.length} из ${s.have.length + s.missing.length}`,
        ...(s.gain ? { sub: tx`+${s.gain} XP за целый сет` } : {}),
        facts: [[tx`Не хватает`, s.missing.map(p => ctx.name(p.id)).join(', ')], [tx`Докупить`, s.costLeft ? tx`~${short(s.costLeft)}` : tx`нет на рынке`]],
        ...(s.missing.length === 1 ? { state: 'next' } : {}),
      };
    }),
  };
}

/** Вехи с наградами (вики): пройденные, текущая цель, особые награды */
export function milestonesView(mu) {
  const ms = mu.milestone;
  const items = [];
  for (let n = 1; n <= MILESTONES; n++) {
    const extra = MILESTONE_REWARDS[n] || [];
    // Показываем вехи с особыми наградами, ближайшую цель и последнюю
    if (!extra.length && n !== ms.n + 1 && n !== MILESTONES) continue;
    items.push({
      key: `m${n}`, name: tx`Веха ${n}`, value: tx`${fmt(n * MILESTONE_XP)} XP`,
      text: extra.length ? extra.join(', ') : BASE_REWARD.join(', '),
      ...(ms.n >= n ? { state: 'done' } : n === ms.n + 1 ? { state: 'next', chip: { text: tx`ещё ${ms.toNext} XP`, tone: 'warn' } } : {}),
    });
  }
  return { type: 'tiles', size: 'sm', items };
}

/** Одолженные из музея предметы */
export function borrowedView(ctx, mu, nm, catName) {
  if (!mu.borrowed.length) return null;
  return {
    type: 'tiles', size: 'sm', show: 9,
    items: mu.borrowed.map(b => ({ key: b.id, icon: iconOf(b), open: iconOf(b), name: nm(b.id), value: tx`${b.xp} XP`, sub: catName(b.cat), state: 'done' })),
  };
}

/** Special Items: сколько выставлено и что ещё лежит у игрока */
export function specialView(ctx, mu) {
  const items = [{
    key: 'count', icon: 'ITEM_FRAME', name: tx`Выставлено`, value: tx`${mu.special.count} из ${SPECIAL_LIMIT}`,
    text: tx`Особые предметы не дают SkyBlock XP и не становятся Co-op Soulbound: их выставляют для коллекции и оценки музея.`,
  }];
  for (const x of mu.specialOwned.slice(0, 11)) items.push({ key: x.id, icon: x.id, open: x.id, name: ctx.name(x.id), sub: x.where.join(', '), chip: { text: tx`можно выставить`, tone: 'good' } });
  return { type: 'tiles', size: 'sm', items };
}
