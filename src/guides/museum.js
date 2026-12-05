// Гайд по музею: что засчитано, что пожертвовать из своего, как дешевле дойти до следующей вехи,
// неполные сеты брони, одолженные и особые предметы. Расчёт — server/museum/analyze.js.
import { analyzeMuseum, setName, setIcon } from '../museum/analyze.js';
import { museumCatalog, MILESTONES, SPECIAL_LIMIT } from '../museum/catalog.js';
import { fmt, short, plural, constants, topNext } from './gathering-util.js';
import { tx } from '../../i18n/msg.js';
import { linesView } from './dungeon-view.js';
import { museumStatsView, categoriesView, canDonateView, planView, missingView, partialSetsView, milestonesView, borrowedView, specialView } from './museum-view.js';

const icon = (x) => (x.set ? setIcon(x.set) : x.id);

export function build(m, ctx) {
  const mu = analyzeMuseum(m, { constants: constants(ctx), price: ctx.price, name: ctx.name });
  const cat = museumCatalog(constants(ctx));
  const nm = id => { const e = cat.entries.get(id); return e?.set ? setName(e.set, ctx.name) : ctx.name(id); };
  const sections = [];

  const howText = [
    tx`Музей в Hub принимает ${cat.total} предметов и сетов в 7 разделах: Combat, Farming, Mining, Fishing, Foraging, Dungeoneering и Hunting. Каждый сданный предмет навсегда даёт SkyBlock XP (от 1 до 30), всего ${fmt(cat.xpMax)} XP.`,
    'Веха — каждые 100 XP музея, всего 40. Каждая даёт +1% Bits Multiplier и +2% Bank Interest, а некоторые ещё и свои награды: на вехе 3 открываются Museum Appraisal и Deluxe Bank Upgrade.',
    'Высший тир засчитывает низшие: сдал Aspect of the Void — Aspect of the End тоже считается сданным. Иногда выгоднее сдать дорогой предмет и закрыть сразу несколько строк.',
    'Сет брони или Equipment сдаётся только целиком: все части должны лежать в инвентаре одновременно. Звёздные версии данжевых предметов засчитываются как обычные.',
    'Сданный предмет становится Co-op Soulbound: продать его уже нельзя, но можно в любой момент забрать обратно (Borrowing), XP при этом остаётся.',
    tx`Special Items XP не дают и в проценты не входят, их вмещается ${SPECIAL_LIMIT}. На профилях Stranded и Bingo музея нет.`,
  ];
  sections.push({ kind: 'text', news: 'how', title: 'Как устроен музей', text: howText, view: linesView(howText, ['Что принимает', 'Вехи', 'Тиры', 'Сеты', 'После сдачи', 'Special Items']) });

  if (mu.status === 'off' || mu.status === 'none') {
    return {
      summary: mu.status === 'off' ? 'Museum API выключен: музей этого игрока не виден' : 'Данных музея пока нет',
      status: 'locked',
      next: topNext([mu.status === 'off'
        ? { title: 'Включи Museum API', priority: 70, why: 'SkyBlock Menu → Settings → API Settings → Museum API. Без него сайт не видит музей, вехи и что пожертвовать.' }
        : { title: 'Обнови профиль', priority: 40, why: 'Hypixel не ответил по музею. Через пару минут нажми «Обновить».' }]),
      sections,
    };
  }

  const ms = mu.milestone;
  const next = [];
  if (mu.canDonate.length) {
    next.push({
      title: tx`Пожертвуй ${mu.canDonate.length} ${plural(mu.canDonate.length, 'предмет', 'предмета', 'предметов')}, что уже есть: +${mu.canDonateXp} SkyBlock XP`, priority: 80,
      why: tx`Лежат у тебя и ещё не в музее: ${mu.canDonate.slice(0, 6).map(x => tx`${nm(x.id)} (+${x.gain})`).join(', ')}${mu.canDonate.length > 6 ? ' и др.' : ''}. Забрать обратно можно в любой момент, XP останется.`,
      item: icon(mu.canDonate[0]),
    });
  }
  const plan = mu.milestonePlan;
  if (plan?.reached && !plan.free) {
    const buy = plan.steps.filter(s => !s.free);
    next.push({
      title: tx`Веха ${plan.target}: не хватает ${ms.toNext} XP, дешевле всего за ${short(plan.coins)}`, priority: 60,
      why: tx`Купить: ${buy.slice(0, 6).map(s => tx`${nm(s.id)} (~${short(s.cost)}, +${s.gain})`).join(', ')}${buy.length > 6 ? ' и др.' : ''}.`,
      item: buy[0] ? (buy[0].items?.length > 1 ? setIcon(buy[0].items) : buy[0].id) : undefined,
    });
  }
  const setNear = mu.partialSets.find(s => s.missing.length === 1 && s.costLeft);
  if (setNear) {
    next.push({
      title: tx`Добери ${nm(setNear.id)}: не хватает одной части`, priority: 48,
      why: tx`Есть ${setNear.have.length} из ${setNear.have.length + 1}. Не хватает ${ctx.name(setNear.missing[0].id)} (~${short(setNear.costLeft)}), и сет даст +${setNear.gain} XP.`,
      item: setNear.missing[0].id,
    });
  }
  if (mu.bestValue.length) {
    const b = mu.bestValue[0];
    next.push({ title: tx`Самый выгодный XP за монету: ${nm(b.id)}`, priority: 36, why: tx`~${short(b.cost)} за +${b.gain} XP (${short(b.perXp)} за 1 XP).`, item: icon(b) });
  }
  if (ms.n >= 3 && !mu.appraisal) next.push({ title: 'Museum Appraisal открыт', priority: 15, why: 'Разовая оценка музея за 10 млн у Madame Eleanor Q. Goldsworth III: показывает стоимость музея. На прогресс не влияет.' });
  if (mu.specialOwned.length) next.push({ title: tx`${mu.specialOwned.length} ${plural(mu.specialOwned.length, 'особый предмет', 'особых предмета', 'особых предметов')} можно выставить`, priority: 12, why: tx`Special Items XP не дают, только для коллекции: ${mu.specialOwned.slice(0, 5).map(x => ctx.name(x.id)).join(', ')}.`, item: mu.specialOwned[0].id });

  const sets = id => cat.entries.get(id)?.set || null;
  const tileRows = v => (v?.items || []).map(t => [t.name, t.value || t.text || '']);
  const stats = museumStatsView(ctx, mu);
  sections.unshift({ kind: 'table', news: 'museum-stats', title: 'Музей в цифрах', columns: ['Что', 'Сколько'], rows: stats.tiles.map(t => [t.label, t.text]), view: stats });
  const cats = categoriesView(mu);
  sections.push({ kind: 'table', news: 'sections', title: 'Разделы музея', columns: ['Раздел', 'Сдано'], rows: tileRows(cats), view: cats });

  const can = canDonateView(ctx, mu, nm);
  if (can) sections.push({ kind: 'table', news: 'donate', title: 'Можно пожертвовать прямо сейчас', columns: ['Предмет', 'XP'], rows: tileRows(can),
    view: { ...can, note: 'Эти предметы уже лежат у тебя, но не в музее. После сдачи предмет становится Co-op Soulbound: продать его нельзя, забрать обратно можно.' } });

  const planV = plan && ms.nextXp != null ? planView(ctx, mu, nm) : null;
  if (planV) sections.push({ kind: 'table', news: 'plan', title: tx`Как дойти до вехи ${plan.target}`, columns: ['Предмет', 'XP'], rows: tileRows(planV),
    view: { ...planV, note: plan.reached ? 'Сначала то, что уже есть, потом самое дешёвое за XP.' : 'С ценами на рынке набирается меньше нужного: остальное — предметы, которые не продаются.' } });

  const cheap = missingView(ctx, mu.cheapest, nm);
  if (cheap) sections.push({ kind: 'table', news: 'cheapest', title: 'Самые дешёвые недостающие', columns: ['Предмет', 'Цена'], rows: tileRows(cheap),
    view: { ...cheap, note: 'Цена прямо сейчас; для сета — сумма всех частей. Этап вещи из справочника: по полному пути добычи.' } });
  const best = missingView(ctx, mu.bestValue, nm, { perXp: true });
  if (best) sections.push({ kind: 'table', news: 'value', title: 'Больше всего XP за монету', columns: ['Предмет', 'За 1 XP'], rows: tileRows(best),
    view: { ...best, note: 'XP с учётом низших тиров, которые предмет засчитает заодно.' } });

  const partial = partialSetsView(ctx, mu, nm, sets);
  if (partial) sections.push({ kind: 'table', news: 'sets', title: 'Неполные сеты брони', columns: ['Сет', 'Есть'], rows: tileRows(partial),
    view: { ...partial, note: 'Части уже есть, но сет сдаётся только целиком. Подсвечены сеты, где не хватает одной части.' } });

  const msV = milestonesView(mu);
  sections.push({ kind: 'table', news: 'milestones', title: 'Вехи и награды', columns: ['Веха', 'Награды'], rows: msV.items.map(t => [t.name, t.text]),
    view: { ...msV, note: tx`Сейчас ${fmt(mu.xp)} XP музея, веха ${ms.n} из ${MILESTONES}. Каждая веха даёт +1% Bits Multiplier и +2% Bank Interest, здесь показаны вехи с особыми наградами. По вики, сверено 05.12.2026.` } });

  const bor = borrowedView(ctx, mu, nm, catRu);
  if (bor) sections.push({ kind: 'table', news: 'borrowed', title: 'Одолжено из музея', columns: ['Предмет', 'XP'], rows: tileRows(bor),
    view: { ...bor, note: 'Эти предметы ты забрал обратно. XP за них засчитан, вернуть их в витрину можно в любой момент.' } });

  const sp = specialView(ctx, mu);
  sections.push({ kind: 'table', news: 'special', title: 'Особые предметы (Special Items)', columns: ['Предмет', 'Сколько'], rows: tileRows(sp), view: sp });

  return {
    summary: tx`${mu.donated} из ${mu.total} · ${fmt(mu.xp)} XP музея · веха ${ms.n}/${MILESTONES}${mu.value ? tx` · оценка ${short(mu.value)}` : ''}`,
    status: mu.donated >= mu.total ? 'done' : mu.donated ? 'progress' : 'start',
    level: { label: 'Вехи музея', value: ms.n, max: MILESTONES },
    next: topNext(next),
    sections,
  };
}

const CAT_RU = { combat: 'Combat', farming: 'Farming', mining: 'Mining', fishing: 'Fishing', foraging: 'Foraging', dungeoneering: 'Dungeons', hunting: 'Охота' };
const catRu = id => CAT_RU[id] || id;

export default { id: 'museum', title: 'Музей', icon: 'ITEM_FRAME', group: 'other', build };
