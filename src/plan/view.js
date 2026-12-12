// Страница «Что делать»: срез маршрута для игрока с учётом режима профиля и стиля «покупать / фармить».
// Считает planFor по графу и дописывает к шагам способ получения, «что будет дальше» (следующие этапы с блокерами) и howto.
import { planFor } from './planner.js';
import { nodeInfo } from './describe.js';
import { SOURCES, MILESTONES } from './graph.js';
import { statusOf } from './route.js';
import { profileMode } from '../lib/profile-mode.js';

export const STYLES = ['auto', 'buy', 'farm'];
// цели, которых в режиме нет совсем (Dark Auction у Stranded и Bingo)
const NEEDS_AUCTION = new Set(['feature:dark_auction']);

/** Откуда берётся цель: рёбра-источники графа (сундук этажа, дроп слеера, коллекция, Forge…) — куда идти за ней */
const acquireOf = id => SOURCES.filter(s => s.to === id && !/^collection:/.test(s.from)).slice(0, 4).map(s => ({ from: s.from, kind: s.kind, title: nodeInfo(s.from).title }));

/**
 * @param {object} ctx контекст игрока (как у advisor)
 * @param {{ style?: 'auto'|'buy'|'farm', max?: number, nextMax?: number }} [opts]
 * @returns {{ stage, mode: { id, label, market, note? }, style: string, now: object[], next: { blocker: object, unlocks: object[] }[] }}
 */
export function planView(ctx, opts = {}) {
  const m = ctx.m || ctx.member || ctx;
  const mode = profileMode(m.gameMode);
  // без рынка «купить» невозможно: стиль принудительно «фармить»
  const style = !mode.market ? 'farm' : STYLES.includes(opts.style) ? opts.style : 'auto';
  const p = planFor(ctx, { max: (opts.max ?? 5) + 3 });
  const allowed = s => mode.darkAuction || !NEEDS_AUCTION.has(s.forGoal || s.id);
  const decorate = s => {
    const info = nodeInfo(s.id), isItem = /^item:/.test(s.id) && s.type !== 'train';
    const acquire = acquireOf(s.id);
    return { ...s, howto: s.howto || info.howto, note: info.note, acquire,
      how: !isItem ? 'do' : !mode.market ? 'farm' : style === 'farm' ? 'farm' : style === 'buy' ? 'buy' : acquire.length ? 'farm-or-buy' : 'buy' };
  };
  const now = p.now.filter(allowed).slice(0, opts.max ?? 5).map(decorate);
  // следующие этапы: цели, которым что-то мешает, сгруппированы по ближайшему блокеру («сделай X — откроется A, B»)
  const groups = new Map();
  const inNow = new Set(now.map(s => s.id));
  for (const s of p.next.filter(allowed)) {
    const b = s.blockers[0];
    if (!b || inNow.has(b.id) || /^collection:/.test(s.id)) continue;
    const g = groups.get(b.id) || groups.set(b.id, { blocker: { id: b.id, title: nodeInfo(b.id).title, have: b.have, need: b.need, branch: MILESTONES[b.id]?.branch || s.branch }, unlocks: [] }).get(b.id);
    g.unlocks.push({ id: s.id, title: s.title, branch: s.branch });
  }
  const next = [...groups.values()].sort((a, b) => b.unlocks.length - a.unlocks.length || a.blocker.id.localeCompare(b.blocker.id)).slice(0, opts.nextMax ?? 6)
    .map(g => ({ ...g, unlocks: g.unlocks.slice(0, 5) }));
  return { stage: p.stage, mode: { id: mode.id, label: mode.label, market: mode.market, ...(mode.note ? { note: mode.note } : {}) }, style, now, next };
}
