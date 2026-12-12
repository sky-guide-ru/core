// Направления «Что делать»: игрок выбирает ОДНО за раз. Группы не придумываются — это группы гайдов сайта (guides/index.js, поле group):
// Combat ⊃ Slayers, Dungeons, Kuudra, Dragons, Crimson Isle; Mining ⊃ Forge; Farming ⊃ Garden; Fishing ⊃ Trophy Fish; Навыки ⊃ Enchanting, Alchemy, Taming.
import { GUIDES, GROUPS } from '../guides/index.js';

// ветки маршрута без своего гайда: какой гайд их объясняет (группа берётся у него) или своя плитка-раздел сайта
const VIA_GUIDE = { slayers: 'slayer-zombie', pets: 'taming', carpentry: 'enchanting', market: 'minions', misc: 'collectibles' };
// у аксессуаров нет гайда: это раздел сайта «Аксессуары», в игре — отдельное меню Accessory Bag
const OWN = { accessories: 'Accessories' };
const BRANCH_TITLE = { pets: 'Питомцы', market: 'Рынок', misc: 'Разное' };
const ORDER = ['combat', 'mining', 'farming', 'fishing', 'foraging', 'hunting', 'rift', 'skills', 'accessories', 'other', 'events'];

const guideOf = branch => GUIDES.find(g => String(g.id) === (VIA_GUIDE[branch] || branch));

/** Направление (группа гайдов), в которое входит ветка маршрута */
export function directionOf(branch) {
  if (OWN[branch]) return branch;
  return guideOf(branch)?.group || 'other';
}
/** Название направления, как у группы гайдов на сайте */
export const directionTitle = id => OWN[id] || GROUPS[id] || id;
/** Название ветки внутри направления (как в игре) */
export const branchTitle = branch => BRANCH_TITLE[branch] || String(branch).replace(/^./, c => c.toUpperCase());
export const directionOrder = id => { const i = ORDER.indexOf(id); return i < 0 ? ORDER.length : i; };
