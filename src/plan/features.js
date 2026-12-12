// Возможности и меню SkyBlock (Forge, Museum, Accessory Bag, Kat, Experimentation Table…) как цели «Что делать».
// Сами возможности, их условия, ветка и этап — узлы справочника (`catalog/data/feature-facts.json`); здесь только проверка по профилю.
import { catalogNodesOfKind } from './catalog-link.js';
import CHECKS from './data/checks.json' with { type: 'json' };

export function featureGoals() {
  const milestones = {};
  for (const n of catalogNodesOfKind('feature')) {
    milestones[n.id] = { title: n.title, titleEn: n.titleEn || n.title, branch: n.branch, stage: n.stage, check: CHECKS[n.id] || { event: true }, ...(n.icon ? { icon: n.icon } : {}), ...(n.note ? { note: n.note } : {}), derived: true };
  }
  return { milestones };
}
