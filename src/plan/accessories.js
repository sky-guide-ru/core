// Линии аксессуаров как цели графа: Talisman → Ring → Artifact → … до старшей ступени (data/materials.json → accessories, собирает scripts/plan-materials.mjs из NEU).
// Источники ступеней (коллекции, этажи, слееры, HotM) идут отдельно из materials.json items — это и есть межветочные связи аксессуаров.
import MAT from './data/materials.json' with { type: 'json' };

const BY = 'Claude, 12.12.2026 (линии аксессуаров из NEU; на согласование)';
export const accId = id => `item:${id}`;

export function accessoryGoals() {
  const milestones = {}, opens = [];
  for (const l of MAT.accessories || []) {
    l.chain.forEach((item, i) => {
      const id = accId(item);
      milestones[id] = {
        title: l.names[i], titleEn: l.names[i], branch: 'accessories',
        stage: ['early', 'mid', 'late', 'endgame'][Math.min(3, Math.floor((i / Math.max(2, l.chain.length)) * 4) + (i > 0 ? 1 : 0))],
        check: { owned: l.chain.slice(i) }, line: l.chain, item, items: [item], note: `линия ${l.names[0]} → ${l.names[l.chain.length - 1]}; ступень заменяется старшей`, icon: item,
      };
      opens.push(i === 0
        ? { from: 'ms:accessory-bag', to: id, why: `${l.names[0]}: начало линии, кладётся в Accessory Bag`.slice(0, 100), by: BY, optional: true }
        : { from: accId(l.chain[i - 1]), to: id, why: `следующая ступень: ${l.names[i]}`.slice(0, 100), by: BY });
    });
  }
  return { milestones, opens };
}
