// Узлы-состояния: что уже есть у игрока. Id разбирается по префиксу, отдельно узлы не описываются.
//   skill:<скилл>:<ур>   catacombs:<ур>   floor:F0..F7 | M1..M7 (пройден хоть раз)
//   slayer_boss:<слеер>:<тир> (убит этот тир или выше)   slayer:<слеер>:<ур>
//   kuudra:<тир> (пройден хоть раз)   rep:any:<N> (в любой фракции)   hotm:<ур>   mp:<N>   money:<N> (на руках и в банке)
//   island:<id> — доступ: выполнены все требования из графа (посещение по профилю не видно)
//   ms:<id> — именованные узлы из `MILESTONES`
import { MILESTONES, requirementOf } from './graph.js';
import LADDERS from '../advisor/data/ladders.json' with { type: 'json' };
import { TROPHY_INFO } from '../guides/trophy-data.js';
import { ladderState } from '../advisor/lib/rules/gear.js';

const num = v => (Number.isFinite(Number(v)) ? Number(v) : 0);

/**
 * Состояние узла по профилю.
 * @returns {{ done: boolean, have: number|null, need: number|null, kind: string }}
 *   have/need — текущее и нужное значение для узлов-счётчиков (уровень, репутация), иначе null.
 */
export function stateOf(ctx, id) {
  const m = ctx.m;
  const p = String(id).split(':');
  const counter = (kind, have, need) => ({ done: have >= need, have, need, kind });
  const flag = (kind, done) => ({ done: !!done, have: null, need: null, kind });
  switch (p[0]) {
    case 'skill': return counter('skill', num(m.skills?.[p[1]]?.level), num(p[2]));
    case 'catacombs': return counter('catacombs', num(m.dungeons?.catacombs?.level), num(p[1]));
    case 'floor': {
      const master = p[1][0] === 'M';
      const n = p[1].slice(1);
      return flag('floor', num((master ? m.dungeons?.masterFloors : m.dungeons?.floors)?.[n]) > 0);
    }
    case 'slayer_boss': {
      const kills = m.slayers?.[p[1]]?.kills || {};
      return flag('slayer_boss', Object.entries(kills).some(([t, k]) => num(t) >= num(p[2]) && num(k) > 0));
    }
    case 'slayer': return counter('slayer', num(m.slayers?.[p[1]]?.level), num(p[2]));
    case 'kuudra': return flag('kuudra', num(m.crimson?.kuudra?.[p[1]]) > 0);
    case 'rep': return counter('rep', Math.max(num(m.crimson?.barbarianRep), num(m.crimson?.mageRep)), num(p[2]));
    case 'hotm': return counter('hotm', num(m.mining?.hotm?.level), num(p[1]));
    case 'mp': return counter('mp', num(m.magicalPower), num(p[1]));
    case 'money': return counter('money', num(ctx.liquid), num(p[1]));
    case 'island': {
      const req = requirementOf(id);
      return flag('island', !req || req.needs.every(n => needDone(ctx, n)));
    }
    case 'sb': return counter('sb', num(m.sbLevel), num(p[1]));
    case 'coll': { // coll:<ID>:<тир> — порог тира из opts.collectionTiers (ресурс Hypixel); без порогов не засчитываем
      const th = ctx.opts?.collectionTiers?.[p[1]]?.[num(p[2]) - 1];
      const have = Math.max(num(m.collections?.[p[1]]), num(m.coop?.collections?.[p[1]]));
      return th == null ? { done: false, have, need: null, kind: 'coll' } : { done: have >= th, have, need: th, kind: 'coll' };
    }
    case 'trophy': { // звания Odger: Novice — 15 Trophy Fish Bronze и выше; Adept — Silver и выше каждого вида
      const tf = m.fishing?.trophyFish || {};
      const n = k => num(tf[k]);
      const upper = (sp, from) => (['bronze', 'silver', 'gold', 'diamond'].slice(from)).reduce((a, t) => a + n(`${sp}_${t}`), 0);
      if (p[1] === 'novice') return counter('trophy', Object.keys(TROPHY_INFO).reduce((a, sp) => a + upper(sp, 0), 0), 15);
      if (p[1] === 'adept') return counter('trophy', Object.keys(TROPHY_INFO).filter(sp => upper(sp, 1) > 0).length, Object.keys(TROPHY_INFO).length);
      return flag('unknown', false);
    }
    case 'ms': {
      const ms = MILESTONES[id];
      if (ms?.check?.always) return flag('milestone', true);
      if (ms?.check?.owned) return flag('milestone', ms.check.owned.some(i => ctx.owned?.has(i)));
      if (ms?.check?.ladder) {
        const l = LADDERS.ladders.find(x => x.id === ms.check.ladder);
        return flag('milestone', l && ladderState(ctx, l).best >= 0);
      }
      return flag(ms?.check ? 'milestone' : 'untracked', false); // без check выполненность по профилю пока не видна
    }
    default: return flag('unknown', false);
  }
}

/** Выполнено ли требование: строка — один узел, `{ any }` — любой из списка */
export function needDone(ctx, need) {
  return typeof need === 'string' ? stateOf(ctx, need).done : need.any.some(n => stateOf(ctx, n).done);
}
