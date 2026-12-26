// Маршрут по графу: что делать сейчас, что следующим этапом. Одна функция на страницу «Что делать» и на блоки в гайдах.
import { MILESTONES, REQUIRES, OPENS } from './graph.js';
import { statusOf } from './route.js';
import { stateOf } from './state.js';
import { nodeInfo } from './describe.js';
import { goalEdges } from './tree.js';
import { isCondition, isGoal } from './roles.js';
import { playerStage, stageIn } from './stage.js';
import { tx, both } from '../../i18n/msg.js';

/** Ветка узла: по ней срез для гайда и «один шаг на ветку» на странице. */
export function branchOf(id) {
  if (MILESTONES[id]?.branch) return MILESTONES[id].branch;
  if (/^(floor|catacombs):/.test(id)) return 'dungeons';
  if (/^slayer/.test(id)) return 'slayers';
  if (/^(kuudra|rep|crimson):|^island:crimson_isle$/.test(id)) return 'kuudra';
  if (/^dojo:/.test(id)) return 'combat';
  if (/^rift_zone:|^item:RIFT_TROPHY_/.test(id)) return 'rift';
  if (/^island:(mining_3|crystal_hollows|mineshaft)|^hotm:/.test(id)) return 'mining';
  return 'combat';
}

/** Сколько узлов открывается за этим узлом по рёбрам `opens` (сам узел не считается). */
export function weightOf(id, seen = new Set(), edges = goalEdges()) {
  let w = 0;
  for (const o of edges) {
    if (o.from !== id || seen.has(o.to)) continue;
    seen.add(o.to);
    w += 1 + weightOf(o.to, seen, edges);
  }
  return w;
}

const goalIds = () => [...new Set([...Object.keys(MILESTONES), ...REQUIRES.map(r => r.to)])].filter(id => isGoal(id));

const stepOf = (ctx, id, st) => ({
  id, branch: branchOf(id), have: st.have, need: st.need, title: nodeInfo(id).title, wiki: nodeInfo(id).wiki,
  why: OPENS.filter(o => o.from === id).map(o => ({ to: o.to, why: o.why })),
  weight: weightOf(id),
  blockers: st.blockers.map(b => ({ id: b, ...pick(statusOf(ctx, b)) })),
});
/** Шаг «выполни условие ради цели»: Combat 12 → 15, Catacombs, репутация. Откуда берётся (где качать) — в инструкции/вики ноды. */
function trainStep(ctx, cond, forGoal) {
  const st = stateOf(ctx, cond);
  const info = nodeInfo(cond);
  return {
    id: cond, type: 'train', branch: branchOf(forGoal), have: st.have, need: st.need,
    title: info.title, wiki: info.wiki, howto: info.howto, forGoal,
    why: [{ to: forGoal, why: tx`Нужно для цели «${both(nodeInfo(forGoal).title.ru, nodeInfo(forGoal).title.en)}»` }],
    weight: weightOf(forGoal), blockers: [],
  };
}
const pick = ({ have, need }) => ({ have, need });

/** Аксессуары, которые советы предлагают взять сейчас (шаг mp-cheap): старшую ступень купить выгоднее, чем идти к ней по одной */
export const offeredAccessories = legacy => new Set((legacy || []).filter(l => l.id === 'mp-cheap').flatMap(l => l.items || []));

/**
 * @param {object} ctx контекст игрока (как у advisor)
 * @param {{ branch?: string, max?: number }} [opts] branch — срез одной ветки (для гайда)
 * @returns {{ stage: object, now: object[], next: object[] }}
 *   now — по одному готовому шагу на ветку (больше всего открывает), не более max;
 *   next — шаги, которым пока что-то мешает: показываем с блокерами (первый блокер = ближайший этап).
 */
export function planFor(ctx, opts = {}) {
  const max = opts.max ?? 5;
  const ready = [], blocked = [];
  // линии уровней (скилл, Slayer, Catacombs, Garden, HotM, HotF): шагом бывает только ближайший невзятый рубеж линии;
  // если он закрыт, дальние рубежи не «готовы» (иначе при Blaze Slayer 0 советовался «Blaze Slayer 6»)
  const famOf = id => (/^(skill|slayer):\w+:\d+$/.test(id) ? id.replace(/:\d+$/, '') : /^(catacombs|garden|hotm|hotf):\d+$/.test(id) ? id.split(':')[0] : null);
  const rungNo = id => +id.split(':').pop();
  const lowest = new Map();
  const ids = goalIds();
  const offered = offeredAccessories(ctx.legacy);
  // Раздел «Аксессуары» (parse/gear.js analyzeAccessories) знает, что добавит этому игроку Accessory Power, — остальное не цель: вещи только для Rift
  // (Big Brain Talisman), ступень той же редкости (Campfire God Badge II после I), вторая модель Abicase. Сумка не видна — судить не по чему
  const gains = ctx.acc && !ctx.acc.hidden ? new Set((ctx.acc.missing || []).map(r => r.id)) : null;
  // бесплатные (Beastslayer's Codex, новые Personal Compactor) собраны в одном шаге советов — вторым шагом их не повторяем
  const given = new Set((ctx.legacy || []).some(l => l.id === 'mp-free') ? (ctx.acc?.free || []).flatMap(f => f.ids) : []);
  /** Очередь ступени в линии аксессуара: прошлая из тех, что добавляют очки, уже есть (после Mediocre Ring of Love — сразу Modest: Rubbish той же
   * редкости). Ступень из советов — вне очереди (младшую тогда убирает view.js) */
  const lineTurn = ({ line, item }) => {
    if ((gains && !gains.has(item)) || given.has(item)) return false;
    if (offered.has(item)) return true;
    const prev = line.slice(0, line.indexOf(item)).reverse().find(x => !gains || gains.has(x) || statusOf(ctx, `item:${x}`).done);
    return !prev || statusOf(ctx, `item:${prev}`).done;
  };
  for (const id of ids) { const f = famOf(id); if (!f || statusOf(ctx, id).done) continue; if (!lowest.has(f) || rungNo(id) < rungNo(lowest.get(f))) lowest.set(f, id); }
  for (const id of ids) {
    const branch = branchOf(id);
    const fam = famOf(id);
    if (fam && lowest.get(fam) !== id && !opts.keepRungs) continue;
    if (MILESTONES[id]?.line && !lineTurn(MILESTONES[id])) continue;
    if (opts.branch && branch !== opts.branch) continue;
    const st = statusOf(ctx, id);
    if (MILESTONES[id]?.check?.rule && !ctx.legacy) continue; // оценщик без расчёта старых правил профиль не проверит
    if (st.done || st.kind === 'untracked' || MILESTONES[id]?.event) continue; // цель без проверки по профилю в маршрут не берём
    (st.ready ? ready : blocked).push(stepOf(ctx, id, st));
    // цель мешают только условия (уровень, репутация…): игроку нужен шаг «подтяни условие», иначе он упрётся в цель без подсказки
    const cond = st.blockers.length && st.blockers.every(b => isCondition(b) && !MILESTONES[b]) ? st.blockers[0] : null;
    if (cond) ready.push(trainStep(ctx, cond, id));
  }
  // этап игрока в занятии цели (plan/stage.js): шаги рядом с ним важнее далёких (и «сильно ниже» — подтяжка, и «сильно выше» — рано)
  const STAGE_IDX = ['novice', 'early', 'mid', 'late', 'endgame'];
  const stage = playerStage(ctx.m || ctx.member || ctx);
  const gap = s => {
    const id = s.forGoal || s.id, ms = MILESTONES[id], me = stageIn(stage, branchOf(id)).index;
    if (ms?.classWeapon) return 0; // оружие класса — всегда у этапа игрока: какая ступень ему нужна, решают требования и деньги (advisor weaponSkips)
    const i = STAGE_IDX.indexOf(ms?.stage || nodeInfo(id).stage);
    return i < 0 ? 1 : Math.abs(i - me) + (i > me ? 1 : 0);
  };
  const support = s => /^collection:/.test(s.id); // коллекции — материал для других целей, сами шагом не предлагаем
  const cmp = (a, b) => gap(a) - gap(b) || b.weight - a.weight || a.id.localeCompare(b.id);
  const best = new Map();
  for (const s of ready.filter(x => !support(x)).sort(cmp)) if (!best.has(s.branch)) best.set(s.branch, s);
  const now = [...best.values()].sort(cmp).slice(0, opts.branch ? 1 : max);
  // ближайший блокер как отдельный этап уже виден среди ready; в next остаются шаги, где блокеров немного
  const next = blocked.sort((a, b) => a.blockers.length - b.blockers.length || cmp(a, b));
  // all — все готовые шаги по порядку важности (страница сама выбирает по направлениям игрока и проверяет «по силам»)
  return { stage, now, next, all: ready.filter(x => !support(x)).sort(cmp) };
}

/** Срез одной ветки: тот же расчёт, что и на странице, для блока в гайде. */
export const branchSlice = (ctx, branch) => planFor(ctx, { branch });
