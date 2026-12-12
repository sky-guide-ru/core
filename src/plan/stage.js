// Этап игрока по фактам профиля (не по SkyBlock Level). Таблица этапов одобрена владельцем 29.11.2026 (plan-stages/structure.md):
// Новичок → Ранний → Средний → Поздний → Эндгейм. Этап вещи по пути добычи — отдельное понятие (`catalog/stage.js`).
import { STAGES } from '../catalog/stage.js';

const num = v => (Number.isFinite(Number(v)) ? Number(v) : 0);
const idx = (v, steps) => { let s = 0; steps.forEach(([from, st]) => { if (v >= from) s = st; }); return s; };

/** Среднее по скиллам: <15 новичок, 15–25 ранний, 25+ средний. Выше среднего боевой этап не поднимает: Поздний и Эндгейм дают только бои (M-этажи, Kuudra) */
const SKILL_AVG = [[15, 1], [25, 2]];

/**
 * Боевой этап: максимум по сигналам.
 * Этажи: F1–F5 ранний, F6–F7 средний, M1–M4 поздний, M5+ эндгейм. Слееры: уровень 3–4 ранний, 5+ средний (уровни 1–2 — это ещё новичок: Revenant 2 есть почти у всех в первый день).
 * Kuudra: Hot и Burning поздний, Fiery и выше эндгейм.
 * @returns {{ index: number, id: string, signals: Record<string, number> }}
 */
export function combatStage(m) {
  const floors = m.dungeons?.floors || {};
  const masters = m.dungeons?.masterFloors || {};
  const cleared = (obj, n) => num(obj[n]) > 0;
  let floor = 0;
  for (let n = 1; n <= 7; n++) if (cleared(floors, n)) floor = n >= 6 ? 2 : 1;
  let master = 0;
  for (let n = 1; n <= 7; n++) if (cleared(masters, n)) master = n >= 5 ? 4 : 3;
  const slayerLevel = Math.max(0, ...Object.values(m.slayers || {}).map(s => num(s.level)));
  const slayer = slayerLevel >= 5 ? 2 : slayerLevel >= 3 ? 1 : 0;
  const k = m.crimson?.kuudra || {};
  const kuudra = ['fiery', 'infernal'].some(t => num(k[t]) > 0) ? 4 : ['hot', 'burning'].some(t => num(k[t]) > 0) ? 3 : 0;
  const skills = idx(num(m.skillAverage), SKILL_AVG);
  const signals = { skills, floor, master, slayer, kuudra };
  const index = Math.max(...Object.values(signals));
  return { index, id: STAGES[index], signals };
}

/** Этап игрока: сейчас по бою; остальные ветки (добыча, ферма, рыбалка) добавятся вместе со своими рубежами */
export function playerStage(m) {
  const combat = combatStage(m);
  return { id: combat.id, index: combat.index, branches: { combat } };
}
