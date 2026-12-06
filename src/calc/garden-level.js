// Уровень Garden по опыту. Без зависимостей: нужен и расчётам доступа к вещам, и странице «Прогресс».
export const GARDEN_EXP_FALLBACK = [0, 70, 70, 140, 240, 600, 1500, 2000, 2500, 3000, 10000, 10000, 10000, 10000, 10000];
export function gardenLevel(exp, table = GARDEN_EXP_FALLBACK) {
  let lvl = 0, acc = 0;
  for (const need of table) { if (exp >= acc + need) { acc += need; lvl++; } else break; }
  const nextNeed = table[lvl];
  return { level: lvl, max: table.length, progress: nextNeed ? (exp - acc) / nextNeed : 1, toNext: nextNeed ? acc + nextNeed - exp : 0 };
}

/** Уровень Garden игрока из разобранного профиля (m.garden.experience); null — данных Garden нет. */
export function memberGardenLevel(m, table) {
  const ready = m?.extras?.view?.gardenLevel?.level ?? m?.extras?.gardenLevel ?? m?.garden?.level;
  if (ready != null) return Number(ready);
  return m?.garden?.experience != null ? gardenLevel(Number(m.garden.experience) || 0, table || GARDEN_EXP_FALLBACK).level : null;
}
