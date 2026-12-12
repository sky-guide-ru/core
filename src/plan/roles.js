// Роли узлов. goal — цель или рубеж: единственные ноды дерева (редактор, маршрут, срез для гайдов).
// condition — проверяемое условие в `needs` цели: уровень скилла, Catacombs, HotM, репутация, деньги, MP, доступ на остров.
// Движку условия нужны как id (по ним `state.js` считает «есть или нет», `statusOf` строит блокеры), но деревом они не показываются.
import { MILESTONES } from './graph.js';
import { isCatalogGoal } from './catalog-link.js';
// id с записью в графе — цель (HotM 4, Garden 5, Crimson Isle…), иначе это условие на чужой цели
export const isCondition = id => /^(skill|catacombs|hotm|rep|money|mp|island|slayer|sb|collection|trophy):/.test(id);
/** Нода дерева: цель или рубеж (есть запись в графе), либо не условие. Условие с записью (HotM 4, Combat 15, Crimson Isle) — и условие на чужих целях, и своя цель */
export const isGoal = (id, ms = MILESTONES) => !!ms?.[id] || !isCondition(id) || isCatalogGoal(id);
export const roleOf = (id, ms = MILESTONES) => (isGoal(id, ms) ? 'goal' : 'condition');
