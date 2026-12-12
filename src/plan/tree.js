// Дерево целей сверху вниз: корни, дети и условия на каждой цели. Его читают редактор, маршрут и срез для гайдов.
// Рёбра дерева: `opens` (решение о маршруте, есть `why` и `by`) и выведенные из `requires` связи цель→цель (факт: «нужна победа на предыдущем»).
import { REQUIRES, OPENS, MILESTONES, requirementOf } from './graph.js';
import { isCondition } from './roles.js';
import { nodeInfo } from './describe.js';
import { statusOf } from './route.js';
import { playerStage } from './stage.js';

const flat = needs => needs.flatMap(n => (typeof n === 'string' ? [n] : n.any));

/** Рёбра между целями: { from, to, kind: 'opens'|'requires', why, by } */
export function goalEdges() {
  const edges = OPENS.filter(o => !isCondition(o.from) && !isCondition(o.to)).map(o => ({ from: o.from, to: o.to, kind: 'opens', why: o.why, by: o.by }));
  const seen = new Set(edges.map(e => `${e.from}>${e.to}`));
  for (const r of REQUIRES) {
    if (isCondition(r.to)) continue;
    for (const n of flat(r.needs)) {
      if (isCondition(n) || seen.has(`${n}>${r.to}`)) continue;
      seen.add(`${n}>${r.to}`);
      edges.push({ from: n, to: r.to, kind: 'requires', why: null, by: null });
    }
  }
  return edges;
}

/** Условия цели: все условия из `needs`, а условие со своими требованиями (остров) раскрыто до его условий. */
export function conditionsOf(id, seen = new Set()) {
  const out = [];
  for (const n of flat(requirementOf(id)?.needs || [])) {
    if (!isCondition(n) || seen.has(n)) continue;
    seen.add(n);
    const sub = conditionsOf(n, seen);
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
  const edges = goalEdges();
  const ids = new Set(Object.keys(MILESTONES));
  for (const e of edges) { ids.add(e.from); ids.add(e.to); }
  for (const r of REQUIRES) if (!isCondition(r.to)) ids.add(r.to);
  const nodes = {};
  for (const id of [...ids].sort()) {
    nodes[id] = { ...nodeInfo(id, { card: opts.cards?.get?.(id) }), conditions: conditionsOf(id), children: [], parents: [] };
    if (opts.ctx) { const st = statusOf(opts.ctx, id); nodes[id].state = { done: st.done, ready: st.ready, blockers: st.blockers }; }
  }
  for (const e of edges) { nodes[e.from].children.push(e.to); nodes[e.to].parents.push(e.from); }
  const roots = Object.keys(nodes).filter(id => !nodes[id].parents.length);
  return { roots, nodes, edges, ...(opts.ctx ? { stage: playerStage(opts.ctx.m).id } : {}) };
}
