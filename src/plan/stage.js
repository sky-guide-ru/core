// Этап игрока по фактам профиля (не по SkyBlock Level). Таблица этапов одобрена владельцем 29.11.2026 (plan-stages/structure.md):
// Новичок → Ранний → Средний → Поздний → Эндгейм. Этап вещи по пути добычи — отдельное понятие (`catalog/stage.js`).
// Этап свой у каждого занятия: Farming 60 не делает игрока «серединой игры» в Dungeons, а Slayer 9 — рыбаком. У боя (Combat, Slayers,
// Dungeons, Kuudra, драконы, Bestiary) он один; у Mining, Farming, Fishing, Foraging и Hunting — по своему скиллу и дереву;
// у остального (питомцы, аксессуары, Rift, Essence…) — общий
import { STAGES, nodeStage } from '../catalog/stage.js';
import { hotfLevel } from '../parse/leveling.js';
import { gardenLevel } from '../calc/garden-level.js';

const num = v => (Number.isFinite(Number(v)) ? Number(v) : 0);
const idx = (v, steps) => { let s = 0; steps.forEach(([from, st]) => { if (v >= from) s = st; }); return s; };
const stageOf = signals => { const index = Math.max(0, ...Object.values(signals)); return { index, id: STAGES[index], signals }; };
const skill = (m, k) => num(m.skills?.[k]?.level);

/** Среднее по скиллам (у боя — уровень Combat): <15 новичок, 15–25 ранний, 25+ средний. Выше среднего скиллы боевой этап не поднимают: Поздний и Эндгейм дают только бои */
const SKILL_CUTS = [[15, 1], [25, 2]];
/** Лучший Slayer: уровни 3–4 ранний, 5–6 средний (уровни 1–2 — это ещё новичок: Revenant 2 есть почти у всех в первый день), 7 и выше — поздний, как у требований справочника */
const SLAYER_CUTS = [[3, 1], [5, 2], [7, 3]];

/**
 * Что игрок прошёл в бою. Этажи: F1–F5 ранний, F6–F7 средний, M1–M4 поздний, M5+ эндгейм. Kuudra: Hot и Burning поздний, Fiery и выше эндгейм.
 */
function fightSignals(m) {
  const floors = m.dungeons?.floors || {};
  const masters = m.dungeons?.masterFloors || {};
  const cleared = (obj, n) => num(obj[n]) > 0;
  let floor = 0;
  for (let n = 1; n <= 7; n++) if (cleared(floors, n)) floor = n >= 6 ? 2 : 1;
  let master = 0;
  for (let n = 1; n <= 7; n++) if (cleared(masters, n)) master = n >= 5 ? 4 : 3;
  const slayer = idx(Math.max(0, ...Object.values(m.slayers || {}).map(s => num(s?.level))), SLAYER_CUTS);
  const k = m.crimson?.kuudra || {};
  const kuudra = ['fiery', 'infernal'].some(t => num(k[t]) > 0) ? 4 : ['hot', 'burning'].some(t => num(k[t]) > 0) ? 3 : 0;
  return { floor, master, slayer, kuudra };
}

/**
 * Боевой этап: максимум по сигналам боя и уровню Combat.
 * @returns {{ index: number, id: string, signals: Record<string, number> }}
 */
export const combatStage = m => stageOf({ skill: idx(skill(m, 'combat'), SKILL_CUTS), ...fightSignals(m) });

/** Занятия со своей шкалой: уровни скилла, HotM, HotF и Garden → этап, на котором справочник держит такое же требование (nodeStage) */
const OWN = {
  mining: m => ({ 'skill:mining': skill(m, 'mining'), hotm: num(m.mining?.hotm?.level) }),
  farming: m => ({ 'skill:farming': skill(m, 'farming'), garden: num(m.garden?.experience) > 0 ? gardenLevel(num(m.garden.experience)).level : 0 }),
  fishing: m => ({ 'skill:fishing': skill(m, 'fishing') }),
  foraging: m => ({ 'skill:foraging': skill(m, 'foraging'), hotf: num(m.hotfXp) > 0 ? hotfLevel(num(m.hotfXp)).level : 0 }),
  hunting: m => ({ 'skill:hunting': skill(m, 'hunting') }),
};
const ownStage = levels => stageOf(Object.fromEntries(Object.entries(levels).map(([k, lv]) => [k.split(':')[0], lv > 0 ? nodeStage(`${k}:${lv}`) : 0])));

/** Ветки маршрута, у которых этап боевой */
const FIGHT = new Set(['combat', 'slayers', 'dungeons', 'kuudra', 'dragons', 'bestiary']);

/** Этап игрока: общий (среднее по скиллам и бой) и свой у каждого занятия (branches) */
export function playerStage(m) {
  const { index, id } = stageOf({ skills: idx(num(m.skillAverage), SKILL_CUTS), ...fightSignals(m) });
  return { id, index, branches: { combat: combatStage(m), ...Object.fromEntries(Object.entries(OWN).map(([k, f]) => [k, ownStage(f(m))])) } };
}

/** Этап игрока в ветке маршрута: у боевых веток — боевой, у добычи — свой, у остальных — общий */
export const stageIn = (stage, branch) => stage?.branches?.[FIGHT.has(branch) ? 'combat' : branch] || stage;
