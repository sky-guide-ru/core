// Дерево целей сверху вниз: корни, дети и условия на каждой цели. Его читают редактор, маршрут и срез для гайдов.
// Рёбра дерева: `opens` (решение о маршруте, есть `why` и `by`) и выведенные из `requires` связи цель→цель (факт: «нужна победа на предыдущем»).
import { REQUIRES, OPENS, MILESTONES, SOURCES, requirementOf, graphFor } from './graph.js';
import { providerOf } from './expand.js';
import { isCondition, isGoal as isGoalIn } from './roles.js';
import { nodeInfo } from './describe.js';
import { statusOf } from './route.js';
import { playerStage } from './stage.js';

const flat = needs => needs.flatMap(n => (typeof n === 'string' ? [n] : n.any));

/**
 * Рёбра между целями графа g: { from, to, kind: 'opens'|'requires'|'source', why, by, via? }.
 *   opens — решение о маршруте; requires — выведено из `needs` (цель→цель и уровень→цель, которую даёт его поставщик);
 *   source — откуда берутся вещи цели (сундук этажа, дроп слеера, коллекция по рецепту NEU).
 * Ребро от «Старта» с пометкой optionalStart отбрасывается, если у цели есть другой предок: со «Старта» остаётся только то, что и правда доступно с нуля.
 */
export function goalEdgesOf(g) {
  const isGoal = id => isGoalIn(id, g.milestones);
  const edges = [];
  const seen = new Set();
  const add = e => { const k = `${e.from}>${e.to}`; if (seen.has(k) || e.from === e.to) return; seen.add(k); edges.push(e); };
  for (const o of g.opens) if (isGoal(o.from) && isGoal(o.to)) add({ from: o.from, to: o.to, kind: 'opens', why: o.why, by: o.by, optionalStart: !!o.optionalStart || !!o.optional || (o.from === 'island:hub' && !/^доступно с нуля/.test(o.why || '')) });
  const reqBy = new Map(g.requires.map(r => [r.to, r]));
  // условие → цели-поставщики; условие со своими требованиями (остров) раскрывается до их поставщиков
  const providers = (c, depth = 0) => {
    if (isGoal(c)) return [c];
    const p = providerOf(c, g.milestones);
    if (p) return [p];
    return depth < 4 ? flat(reqBy.get(c)?.needs || []).flatMap(n => providers(n, depth + 1)) : [];
  };
  for (const r of g.requires) {
    if (!isGoal(r.to)) continue;
    for (const n of flat(r.needs)) for (const from of providers(n)) add({ from, to: r.to, kind: 'requires', why: null, by: null });
  }
  for (const x of g.sources || []) if (isGoal(x.to)) add({ from: x.from, to: x.to, kind: 'source', why: null, by: null, via: x.via });
  const incoming = new Map();
  for (const e of edges) if (!e.optionalStart) incoming.set(e.to, true); // слабое ребро (optional) отбрасывается, если у цели есть настоящий предок
  return edges.filter(e => !(e.optionalStart && incoming.has(e.to)));
}

/** Рёбра между целями текущего графа */
export const goalEdges = () => goalEdgesOf({ opens: OPENS, requires: REQUIRES, sources: SOURCES, milestones: MILESTONES });

/** Условия цели: все условия из `needs`, а условие со своими требованиями (остров) раскрыто до его условий. */
export function conditionsOf(id, seen = new Set(), g = null) {
  const out = [];
  const req = g ? g.requires.find(r => r.to === id) : requirementOf(id);
  for (const n of flat(req?.needs || [])) {
    if (!isCondition(n) || seen.has(n)) continue;
    seen.add(n);
    const sub = conditionsOf(n, seen, g);
    out.push(sub.length ? { id: n, via: sub } : { id: n });
  }
  return out;
}

/**
 * @param {{ ctx?: object, cards?: Map }} [opts] ctx — профиль игрока: у нод появится `state` (done/ready/blockers), у дерева `stage`
 * @returns {{ roots: string[], nodes: Record<string, object>, edges: object[], stage?: string }}
 *   nodes[id] = nodeInfo + { conditions, children, parents }; roots — цели без входящих рёбер.
 */
export function goalTree(opts = {}) {
  const g = graphFor(opts.overlay); // opts.overlay — слой правок для предпросмотра (чистый вызов, текущий граф не меняется)
  const edges = goalEdgesOf(g);
  const ids = new Set(Object.keys(g.milestones));
  for (const e of edges) { ids.add(e.from); ids.add(e.to); }
  for (const r of g.requires) if (isGoalIn(r.to, g.milestones)) ids.add(r.to);
  const nodes = {};
  for (const id of [...ids].sort()) {
    nodes[id] = { ...nodeInfo(id, { card: opts.cards?.get?.(id), overlay: opts.overlay }), conditions: conditionsOf(id, new Set(), g), children: [], parents: [] };
    if (opts.ctx) { const st = statusOf(opts.ctx, id); nodes[id].state = { done: st.done, ready: st.ready, blockers: st.blockers }; }
  }
  for (const e of edges) { nodes[e.from].children.push(e.to); nodes[e.to].parents.push(e.from); }
  const roots = Object.keys(nodes).filter(id => !nodes[id].parents.length);
  return { roots, nodes, edges, ...(opts.ctx ? { stage: playerStage(opts.ctx.m).id } : {}) };
}
