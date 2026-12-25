// Maxwell (Accessory Bag Thaumaturgy): какая Power лучше под твоё оружие и как распределить очки Tuning.
import { POWERS, STONES_PER_POWER, powerMultiplier, powerOf, powerStats, powerTitle } from '../catalog/powers.js';
import { TUNING_PER_POINT } from '../catalog/tuning.js';
import { STAT_KEYS } from '../items-ru/lib/glossary.js';
import { tuningPoints, tuningSlot } from '../calc/stats.js';
import { tuningPlan, tuningPlanLine } from '../calc/tuning-plan.js';
import { powerChoice, powerGainText, stonePower, isUnknownPower } from '../calc/power-choice.js';
import { buildKit } from '../calc/kit.js';
import { neuForCalc } from '../calc/power.js';
import { tx } from '../../i18n/msg.js';

const named = s => Object.fromEntries(Object.entries(s || {}).map(([k, v]) => [STAT_KEYS[k] || k, Math.round(v * 100) / 100]));
const share = x => Math.round(x * 1000) / 1000;

/**
 * @param {object} member
 * @param {{ constants?: object, items?: Map, kit?: object, stone?: Function }} [o]  constants и предметы NEU или готовый набор игрока (buildKit);
 *   stone(choice) — какую Power открыть за камни с учётом цен (план и «Аксессуары»), без неё — самую сильную.
 *   Powers сравниваются расчётом боя (calc/power-choice.js): тем же, что у шага плана «Смени Power»
 */
export function maxwellAnalysis(member, o = {}) {
  if (!member) return null;
  const mp = member.magicalPower || 0;
  const combat = member.skills?.combat?.level || 0;
  const selected = powerOf(member.selectedPower)?.key || (member.selectedPower || '').toLowerCase() || null;
  const unlocked = new Set((member.unlockedPowers || []).map(x => String(x).toLowerCase()));
  let kit = null, choice = null, plan = null;
  if (!member.guest && mp > 0) {
    try { kit = o.kit || buildKit(member, { ...neuForCalc(o.constants || {}), items: o.items }); choice = powerChoice(member, kit); } catch { choice = null; }
  }

  // Порядок — по пользе для своего оружия; посчитать не из чего — по требованию Combat, как в справочнике
  const byKey = new Map((choice?.rows || []).map(r => [r.key, r]));
  const order = choice ? choice.rows.map(r => powerOf(r.key)) : POWERS;
  const all = order.map(p => {
    const r = byKey.get(p.key);
    return {
      power: p.name, stone: p.stone || null, stoneName: p.stoneName || null, rarity: p.rarity || null, reqCombat: p.combat, combatOk: combat >= p.combat,
      stats250: named(p.at250), statsNow: named(powerStats(p.key, mp).stats), unique: named(p.unique),
      selected: p.key === selected, unlocked: p.key === selected || unlocked.has(p.key) || (!p.stone && combat >= p.combat),
      hitGain: r && choice.dmgKnown ? share(r.dmg) : null, ehpGain: r ? share(r.ehp) : null, fits: r ? r.fits : null,
    };
  });

  const brief = r => (r ? { power: r.name, stone: r.stone || null, stoneName: r.stoneName || null, hitGain: choice.dmgKnown ? share(r.dmg) : null, ehpGain: share(r.ehp), text: powerGainText(choice, r) } : null);
  const now = brief(choice?.now), later = brief(choice && (o.stone || stonePower)(choice));
  const tips = [];
  if (!selected) tips.push('Power не выбрана: открой Accessory Bag → Accessory Bag Thaumaturgy (Maxwell) и выбери её, иначе Accessory Power почти ничего не даёт.');
  if (now) tips.push(tx`Из открытых сильнее ${now.power}: ${now.text}. Переключи Power у Maxwell.`);
  if (later) tips.push(tx`Собери ${STONES_PER_POWER} × ${later.stoneName}: Maxwell откроет ${later.power}, это ${later.text}${selected ? ' к нынешней Power' : ''}.`);
  if (choice && selected && !now && !later) tips.push(tx`${powerOf(selected)?.name || selected} — одна из лучших Powers под ${choice.weapon}. Менять не нужно.`);

  // Tuning: 1 очко за 10 AP и за каждую Accessory Enrichment; раскладки под оружие — calc/tuning-plan.js
  const slot = tuningSlot(member.tuning);
  const points = tuningPoints({ ...member, magicalPower: mp });
  const dist = Object.entries(slot).filter(([k, v]) => TUNING_PER_POINT[k] != null && typeof v === 'number' && v > 0)
    .map(([k, v]) => ({ key: k, name: STAT_KEYS[k] || k, points: v, gives: Math.round(v * TUNING_PER_POINT[k] * 10) / 10 }));
  const spent = dist.reduce((s, d) => s + d.points, 0);
  const free = Math.max(0, points - spent);
  if (free > 0) tips.push(tx`Не распределено ${free} очков Tuning из ${points}: это бесплатные статы. Stats Tuning в том же меню.`);
  if (!member.guest && points > 0) {
    try { plan = tuningPlan({ ...member, magicalPower: mp }, kit || o.kit || buildKit(member, { ...neuForCalc(o.constants || {}), items: o.items })); } catch { plan = null; }
  }
  const mage = choice?.kind === 'mage' || (!choice && member.dungeons?.selectedClass === 'mage');
  const tuningAdvice = plan ? tuningPlanLine(plan) : mage
    ? 'Mage почти все очки — в Intelligence (2 Intelligence за очко).'
    : 'Для урона оружием делят между Strength и Crit Damage (по 1 за очко). Выгоднее докладывать в тот стат, которого у тебя меньше относительно другого: урон растёт как (1 + Strength/100) × (1 + Crit Damage/100).';
  const pc = g => Math.round(g * 100);
  if (plan?.shift) tips.push(plan.shift.dmgPct != null && plan.shift.dmgPct >= 0.03
    ? tx`Tuning Points можно разложить сильнее: урон ${plan.shift.weapon} примерно +${pc(plan.shift.dmgPct)}% при той же живучести. Раскладки — во вкладке Tuning Points.`
    : tx`Tuning Points можно разложить сильнее: EHP примерно +${pc(plan.shift.ehpPct)}% при том же уроне. Раскладки — во вкладке Tuning Points.`);

  return {
    mp, scale: Math.round(powerMultiplier(mp) / powerMultiplier(250) * 100) / 100, role: mage ? 'mage' : 'melee', selected, combat,
    // под что посчитано: оружие, набор и что важнее (goal: 'dmg' — урон, 'ehp' — живучесть у Tank и Healer)
    choice: choice && { goal: choice.goal, weapon: choice.weapon, kind: choice.kind, kit: choice.kit, dmgKnown: choice.dmgKnown },
    // powers — из Power Stones, starters — стартовые, без камней; unknown — выбранная Power, которой в справочнике ещё нет
    powers: all.filter(p => p.stone), starters: all.filter(p => !p.stone), now, later, starter: POWERS.filter(p => !p.stone).map(p => p.name),
    unknown: isUnknownPower(member) ? powerTitle(member.selectedPower) : null,
    tuning: { points, spent, free, dist, perPoint: Object.entries(TUNING_PER_POINT).map(([k, v]) => ({ key: k, name: STAT_KEYS[k], v })), advice: tuningAdvice, plan },
    tips,
  };
}
