// Цели-тиры лестниц снаряжения (`advisor/data/ladders.json`): каждый тир — цель «получить вещь», порядок тиров — рёбра.
// Условия тира (`req`) переводятся в условия графа. Лестницы старого движка не сверялись с вики в этом PR, поэтому checked: null.
import LADDERS from '../advisor/data/ladders.json' with { type: 'json' };

const BRANCH = id => /^dungeon-/.test(id) ? 'dungeons' : /slayer/.test(id) ? 'slayers' : /^kuudra/.test(id) ? 'kuudra' : /^mining/.test(id) ? 'mining' : /^farming/.test(id) ? 'farming' : /^fishing/.test(id) ? 'fishing' : 'combat';
const SKIP = new Set(['starter-armor', 'starter-weapon']); // они уже рубежи ms:first-armor и ms:first-weapon
const STAGES = ['early', 'mid', 'late', 'endgame'];
const BY = 'Claude, 12.12.2026 (тиры лестниц снаряжения; на согласование)';

const needsOf = req => {
  if (!req) return [];
  const out = [];
  if (req.floor != null) out.push(`floor:F${req.floor}`);
  if (req.masterFloor != null) out.push(`floor:M${req.masterFloor}`);
  if (req.hotm != null) out.push(`hotm:${req.hotm}`);
  if (req.skill) out.push(`skill:${req.skill}:${req.level}`);
  if (req.slayer) {
    const s = `slayer:${req.slayer}:${req.level}`;
    out.push(req.orFloor != null ? { any: [s, `floor:F${req.orFloor}`] } : s);
  }
  return out;
};

/** @returns {{ milestones: object, requires: object[], opens: object[] }} */
export function ladderGoals() {
  const milestones = {}, requires = [], opens = [];
  for (const l of LADDERS.ladders) {
    if (SKIP.has(l.id)) continue;
    let prev = null;
    l.tiers.forEach((t, i) => {
      const id = `ld:${l.id}:${i}`;
      milestones[id] = {
        title: t.name, titleEn: t.name, branch: BRANCH(l.id),
        stage: STAGES[Math.min(STAGES.length - 1, Math.floor((i / Math.max(1, l.tiers.length)) * STAGES.length))],
        check: { ladderTier: [l.id, i] }, note: t.note, ladder: l.id,
        item: (t.ids || [])[0] || (t.set ? `${t.set}_HELMET` : undefined),
      };
      const needs = needsOf(t.req);
      if (needs.length) requires.push({ to: id, needs, src: `core advisor/data/ladders.json, лестница ${l.id}, тир ${i + 1}`, checked: null, note: 'условие тира из лестницы старого движка, сверка с вики не повторялась' });
      opens.push(prev
        ? { from: prev, to: id, why: `следующий тир: ${t.name}`.slice(0, 100), by: BY }
        : { from: 'ms:start', to: id, why: `лестница «${l.titleRu}» начинается здесь`.slice(0, 100), by: BY });
      prev = id;
    });
  }
  return { milestones, requires, opens };
}
