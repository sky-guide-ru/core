// Роли узлов. goal — цель или рубеж: единственные ноды дерева (редактор, маршрут, срез для гайдов).
// condition — проверяемое условие в `needs` цели: уровень скилла, Catacombs, HotM, репутация, деньги, MP, доступ на остров.
// Движку условия нужны как id (по ним `state.js` считает «есть или нет», `statusOf` строит блокеры), но деревом они не показываются.
export const isCondition = id => /^(skill|catacombs|hotm|rep|money|mp|island|slayer|sb|coll|trophy):/.test(id);
export const roleOf = id => (isCondition(id) ? 'condition' : 'goal');
