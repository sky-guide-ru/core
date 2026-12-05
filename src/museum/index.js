// Музей: каталог (catalog.js), анализ игрока (analyze.js) и маршруты API.
//   GET /api/museum            — полный разбор музея выбранного игрока (свой профиль, друг или гость по нику)
//   GET /api/museum/item/:id   — статус одного предмета для карточки («в музее ✔» / «можно пожертвовать»)
import { analyzeMuseum, museumItemStatus, setName, setIcon } from './analyze.js';
import { museumCatalog, CATEGORIES, MILESTONE_REWARDS, OTHER_REWARDS, MILESTONE_XP, MILESTONES } from './catalog.js';

import { profileMode } from '../lib/profile-mode.js';
import { npcCoinPrice } from '../lib/npc-shop.js';

export { analyzeMuseum, museumItemStatus, museumCatalog, setName, setIcon, CATEGORIES };

/** Короткая сводка для /api/state (Обзор, шапка, «Сравнение»): без длинных списков. */
export function museumSummary(m, o) {
  const a = analyzeMuseum(m, o);
  return {
    status: a.status, donated: a.donated, total: a.total, xp: a.xp, xpMax: a.xpMax, value: a.value, appraisal: !!a.appraisal,
    milestone: a.milestone, canDonate: a.canDonate.length, canDonateXp: a.canDonateXp || 0, borrowed: a.borrowed.length, special: a.special.count,
    categories: a.categories.map(c => ({ id: c.id, ru: c.ru, donated: c.donated, total: c.total })),
    // Самое дешёвое за 1 SkyBlock XP (для «Дешёвого SkyBlock XP» на «Прогрессе»)
    best: a.bestValue?.[0] ? (({ id, cost, gain, perXp }) => ({ id, name: o.name?.(id) || id, cost, gain, perXp }))(a.bestValue[0]) : null,
  };
}

// Ironman, Stranded, Bingo: купить можно только у NPC за монеты — цены NPC вместо AH (нужна база NEU в o.items)
const npcOnlyOpts = (m, o) => (o?.items && profileMode(m?.gameMode).market === false ? { ...o, price: id => npcCoinPrice(o.items, id), npcOnly: true } : o);

/** Полный ответ для страницы «Музей». */
export function museumPage(m, o) {
  o = npcOnlyOpts(m, o);
  const a = analyzeMuseum(m, { ...o, full: true });
  const cat = museumCatalog(o.constants);
  const name = id => o.name?.(id) || id;
  // Иконки и имена записей каталога (сеты — по нагруднику)
  const entryInfo = {};
  for (const e of cat.entries.values()) entryInfo[e.id] = e.set ? { name: setName(e.set, name), icon: setIcon(e.set) } : { name: name(e.id), icon: e.id };
  const milestones = [];
  for (let i = 1; i <= MILESTONES; i++) milestones.push({ n: i, xp: i * MILESTONE_XP, done: a.milestone.n >= i, rewards: [...(MILESTONE_REWARDS[i] || []), '+1% Bits Multiplier', '+2% Bank Interest'] });
  return { ...a, entryInfo, milestones, otherRewards: OTHER_REWARDS, npcOnly: !!o.npcOnly };
}

