// Доступность узла по графу: выполнен ли он, можно ли делать его сейчас и что мешает.
import { requirementOf, OPENS } from './graph.js';
import { stateOf, needDone } from './state.js';

/** Вещь продаётся: условия её рецепта (коллекция, Slayer) тогда нужны только тому, кто делает её сам */
const onSale = (ctx, id) => ctx.market !== false && typeof ctx.price === 'function' && ctx.price(id.replace(/^item:/, '')) > 0;

/**
 * @returns {{ id: string, done: boolean, have: number|null, need: number|null,
 *   ready: boolean, blockers: string[] }}
 *   ready — узел не выполнен, а все его требования выполнены (его можно делать прямо сейчас);
 *   blockers — ближайшие невыполненные узлы-листья, без которых не начать (рекурсивно, без повторов).
 */
export function statusOf(ctx, id, seen = new Set()) {
  const st = stateOf(ctx, id);
  if (st.done) return { id, ...st, ready: false, blockers: [] };
  const req = requirementOf(id);
  const blockers = [], bought = !!req?.craft && onSale(ctx, id);
  for (const need of req?.needs || []) {
    if ((bought && req.craft.includes(need)) || needDone(ctx, need)) continue;
    // `any`: подсказываем первый вариант, остальные видны в самом требовании
    const target = typeof need === 'string' ? need : need.any[0];
    if (seen.has(target)) continue;
    seen.add(target);
    const sub = statusOf(ctx, target, seen);
    if (sub.blockers.length) blockers.push(...sub.blockers); else blockers.push(target);
  }
  return { id, ...st, ready: blockers.length === 0, blockers: [...new Set(blockers)] };
}

/** Что открывает узел (рёбра `opens`) */
export const opensOf = id => OPENS.filter(o => o.from === id);
