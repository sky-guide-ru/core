// Maxwell (Accessory Bag Thaumaturgy): какая сила лучше под твой стиль игры и как распределить очки Tuning.
import { POWER_STONES, STARTER_POWERS, TUNING_RU } from './wealth-data.js';
import { TUNING_PER_POINT } from '../catalog/tuning.js';
import { tuningPoints, tuningSlot } from '../calc/stats.js';
import { tuningPlan, tuningPlanLine } from '../calc/tuning-plan.js';
import { buildKit } from '../calc/kit.js';
import { combatSnapshot, powerBase, powerSwitch, starterPowers, POWER_SWITCH_GAIN, neuForCalc } from '../calc/power.js';
import { tx } from '../../i18n/msg.js';

/**
 * Во сколько раз статы силы больше, чем при 250 AP. Формула множителя с вики
 * (29.97 · ln(1 + 0.0019·AP)^1.2); значение при 250 AP из лора камней точное, остальное — оценка.
 */
export function powerScale(mp) {
  const f = x => 29.97 * Math.pow(Math.log(1 + 0.0019 * Math.max(0, x)), 1.2);
  return mp > 0 ? f(mp) / f(250) : 0;
}

const ROLE = {
  melee: { label: 'бой и данжи (урон оружием)', score: s => (s.Strength || 0) + (s['Crit Damage'] || 0) },
  mage: { label: 'маг (урон способностями)', score: s => (s.Intelligence || 0) + (s['Ability Damage'] || 0) * 40 },
};

/**
 * @param {object} member
 * @param {{ constants?: object, power?: object }} [o]  constants NEU или готовая боевая сводка (combatSnapshot): для урона оружием
 *   Powers сравниваются тем же расчётом удара, что и шаг плана «Смени Power», а не суммой Strength + Crit Damage
 */
export function maxwellAnalysis(member, o = {}) {
  if (!member) return null;
  const mp = member.magicalPower || 0;
  const scale = powerScale(mp);
  const role = member.dungeons?.selectedClass === 'mage' ? 'mage' : 'melee';
  const selected = (member.selectedPower || '').toLowerCase() || null;
  const unlocked = new Set((member.unlockedPowers || []).map(x => String(x).toLowerCase()));
  const combat = member.skills?.combat?.level || 0;
  let base = null;
  if (role === 'melee' && mp > 0 && !member.guest) {
    try { base = powerBase(o.power || combatSnapshot(member, o.constants || {})); } catch { base = null; }
  }

  const powers = POWER_STONES.map(p => {
    const reqLvl = Number(/Combat Skill (\d+)/.exec(p.req || '')?.[1]) || 0;
    // Уникальный бонус не растёт от AP, основные статы — растут
    const at = Object.fromEntries(Object.entries(p.stats).map(([k, v]) => [k, Math.round(v * scale * 10) / 10]));
    const total = { ...at };
    for (const [k, v] of Object.entries(p.unique)) total[k] = (total[k] || 0) + v;
    const key = p.power.toLowerCase();
    return {
      power: p.power, stone: p.stone, stoneName: p.stoneName, rarity: p.rarity, reqCombat: reqLvl, combatOk: combat >= reqLvl,
      stats250: p.stats, statsNow: at, unique: p.unique,
      selected: key === selected, unlocked: key === selected || unlocked.has(key),
      hitGain: base ? Math.round(powerSwitch(member, base, key).gain * 1000) / 1000 : null,
      score: Math.round(ROLE[role].score(total)), scoreMelee: Math.round(ROLE.melee.score(total)), scoreMage: Math.round(ROLE.mage.score(total)),
    };
  }).sort((a, b) => (base ? b.hitGain - a.hitGain : 0) || b.score - a.score);

  const best = powers[0];
  const cur = powers.find(p => p.selected) || null;
  // Урон: отдельно «сменить сейчас» (открытая сила или стартовая — её же советует план) и «потом» (сила из камня, на которую хватает Combat)
  const starters = base ? starterPowers(combat).filter(k => k !== selected)
    .map(k => ({ power: k[0].toUpperCase() + k.slice(1), hitGain: Math.round(powerSwitch(member, base, k).gain * 1000) / 1000 })) : [];
  const top = list => [...list].sort((a, b) => b.hitGain - a.hitGain)[0] || null;
  const open = base ? top([...starters, ...powers.filter(p => p.unlocked && !p.selected)]) : null;
  const now = open && open.hitGain >= POWER_SWITCH_GAIN ? { power: open.power, stone: open.stone || null, hitGain: open.hitGain } : null;
  const stone = base ? top(powers.filter(p => !p.unlocked && p.combatOk)) : null;
  const later = stone && stone.hitGain >= (now?.hitGain || 0) + POWER_SWITCH_GAIN ? { power: stone.power, stone: stone.stone, stoneName: stone.stoneName, hitGain: stone.hitGain } : null;
  const pc = g => Math.round(g * 100);
  const isStarter = !!selected && STARTER_POWERS.some(s => s.toLowerCase() === selected);
  const tips = [];
  if (!selected) tips.push('Сила не выбрана: открой Accessory Bag → Accessory Bag Thaumaturgy (Maxwell) и выбери силу, иначе Accessory Power почти ничего не даёт.');
  else if (base) {
    if (now) tips.push(tx`Из открытых сильнее ${now.power}: удар мечом примерно +${pc(now.hitGain)}%. Смени её у Maxwell.`);
    if (later) tips.push(tx`Когда соберёшь 9 × ${later.stoneName}, сильнее всего будет ${later.power}: удар мечом примерно +${pc(later.hitGain)}% к нынешней силе.`);
    if (!now && !later && (cur || isStarter)) tips.push(tx`${cur?.power || selected[0].toUpperCase() + selected.slice(1)} — одна из лучших сил для стиля «${ROLE[role].label}». Менять не нужно.`);
  } else if (cur && best && cur.power !== best.power && best.score > cur.score * 1.05) {
    tips.push(tx`Для стиля «${ROLE[role].label}» ${best.power} даёт больше (${best.score} против ${cur.score} очков Strength+Crit Damage${role === 'mage' ? '/Intelligence' : ''}). ${best.unlocked ? 'Она уже открыта — просто переключись у Maxwell.' : tx`Нужно 9 × ${best.stoneName} у Thaumaturgist в Hub${best.combatOk ? '' : tx` и Combat ${best.reqCombat}`}.`}`);
  } else if (cur) tips.push(tx`${cur.power} — одна из лучших сил для стиля «${ROLE[role].label}». Менять не нужно.`);
  if (!base && !cur && isStarter) tips.push(tx`Сейчас стоит стартовая сила (${selected[0].toUpperCase() + selected.slice(1)}). Силы из Power Stone заметно сильнее: см. таблицу.`);

  // Tuning: 1 очко за 10 AP и за каждую Accessory Enrichment; раскладки под оружие — calc/tuning-plan.js
  const slot = tuningSlot(member.tuning);
  const points = tuningPoints({ ...member, magicalPower: mp });
  const dist = Object.entries(slot).filter(([k, v]) => TUNING_PER_POINT[k] != null && typeof v === 'number' && v > 0)
    .map(([k, v]) => ({ key: k, name: TUNING_RU[k] || k, points: v, gives: Math.round(v * TUNING_PER_POINT[k] * 10) / 10 }));
  const spent = dist.reduce((s, d) => s + d.points, 0);
  const free = Math.max(0, points - spent);
  if (free > 0) tips.push(tx`Не распределено ${free} очков Tuning из ${points}: это бесплатные статы. Stats Tuning в том же меню.`);
  let plan = null;
  if (!member.guest && points > 0) {
    try { plan = tuningPlan({ ...member, magicalPower: mp }, o.kit || buildKit(member, { ...neuForCalc(o.constants || {}), items: o.items })); } catch { plan = null; }
  }
  const tuningAdvice = plan ? tuningPlanLine(plan) : role === 'mage'
    ? 'Mage почти все очки — в Intelligence (2 Intelligence за очко).'
    : 'Для урона оружием делят между Strength и Crit Damage (по 1 за очко). Выгоднее докладывать в тот стат, которого у тебя меньше относительно другого: урон растёт как (1 + Strength/100) × (1 + Crit Damage/100).';
  if (plan?.shift) tips.push(plan.shift.dmgPct != null && plan.shift.dmgPct >= 0.03
    ? tx`Tuning Points можно разложить сильнее: урон ${plan.shift.weapon} примерно +${pc(plan.shift.dmgPct)}% при той же живучести. Раскладки — во вкладке Tuning Points.`
    : tx`Tuning Points можно разложить сильнее: EHP примерно +${pc(plan.shift.ehpPct)}% при том же уроне. Раскладки — во вкладке Tuning Points.`);

  return {
    mp, scale: Math.round(scale * 100) / 100, role, roleLabel: ROLE[role].label, selected, combat,
    powers, now, later, starter: STARTER_POWERS,
    tuning: { points, spent, free, dist, perPoint: Object.entries(TUNING_PER_POINT).map(([k, v]) => ({ key: k, name: TUNING_RU[k], v })), advice: tuningAdvice, plan },
    tips,
  };
}
