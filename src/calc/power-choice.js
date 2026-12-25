// Powers у Maxwell под оружие игрока: что даст урону и живучести другая Power или рост Accessory Power.
// Своих формул здесь нет: оружие, набор и бой — calc/tuning-plan.js (то же оружие, что у раскладок Tuning), статы Powers — catalog/powers.js.
import { POWERS, powerOf, powerStats } from '../catalog/powers.js';
import { add, sub, fightOf, weaponSetups, abilityScale } from './tuning-plan.js';
import { kitText } from './kit.js';
import { tx } from '../../i18n/msg.js';

/** С какой прибавки урона (у Tank и Healer — живучести) советовать другую Power */
export const POWER_SWITCH_GAIN = 0.03;
/** Сколько живучести (у Tank и Healer — урона) можно потерять при такой смене: Bubba с её −Defense даёт много урона, но вдвое меньше живучести */
export const POWER_MAX_LOSS = 0.1;

/** Выбрана Power, которой в справочнике ещё нет (новая после обновления игры) */
export const isUnknownPower = member => !!member?.selectedPower && !powerOf(member.selectedPower);

const flat = (name, ap) => { const s = powerStats(name, ap); return s ? add(s.stats, s.unique) : {}; };
const diff = (a, b) => Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map(k => [k, (a[k] || 0) - (b[k] || 0)]));

/** Оружие и набор игрока и расчёт боя при заданной базе статов; goal — что важнее: урон, а у Tank и Healer живучесть */
function setupOf(member, kit) {
  if (!member || member.guest || !kit) return null;
  const s = weaponSetups(member, kit);
  if (!s) return null;
  const { w, c } = s.pick[s.main];
  return {
    goal: s.cls === 'tank' || s.cls === 'healer' ? 'ehp' : 'dmg', cls: s.cls, kind: s.main, weapon: w.name, weaponId: w.id, kit: kitText(c),
    // масштаб способности мага неизвестен — процент урона не показываем
    dmgKnown: s.main !== 'mage' || abilityScale(w.id) != null,
    run: base => fightOf(kit, base, c, s.main),
  };
}
const ratio = (a, b) => (b > 0 ? a / b - 1 : 0);

/**
 * Сравнение всех Powers расчётом боя при своём Accessory Power.
 * @param {Object} member  разобранный профиль
 * @param {Object} kit  buildKit(member, neu)
 * @returns {null | { goal, weapon, weaponId, kind, kit, dmgKnown, ap, current, rows, now }}
 *   rows: { key, name, stone?, stoneName?, combat, selected, unlocked, combatOk, dmg, ehp, fits, delta } — dmg и ehp: доли к нынешней Power,
 *   fits — потеря второй величины терпима; сильные первыми. now — сильнейшая из открытых, если прибавка заметна (POWER_SWITCH_GAIN), иначе null.
 *   Какую открыть за камни — stonePower. null — и когда выбранной Power в справочнике ещё нет: её статы неизвестны, прибавка вышла бы завышенной
 */
export function powerChoice(member, kit) {
  const ap = member?.magicalPower || 0;
  const s = ap > 0 && !isUnknownPower(member) ? setupOf(member, kit) : null;
  if (!s) return null;
  const { run, ...info } = s;
  const current = powerOf(member.selectedPower)?.key || null;
  const mine = flat(current, ap), base0 = sub(kit.base, mine), was = run(kit.base);
  const combat = member.skills?.combat?.level || 0;
  const open = new Set((member.unlockedPowers || []).map(x => String(x).toLowerCase()));
  const other = s.goal === 'ehp' ? 'dmg' : 'ehp';
  const rows = POWERS.map(p => {
    const st = flat(p.key, ap), f = run(add(base0, st));
    const r = { key: p.key, name: p.name, ...(p.stone ? { stone: p.stone, stoneName: p.stoneName } : {}), combat: p.combat, combatOk: combat >= p.combat, selected: p.key === current, unlocked: p.key === current || open.has(p.key) || (!p.stone && combat >= p.combat), dmg: ratio(f.dmg, was.dmg), ehp: ratio(f.ehp, was.ehp), delta: diff(st, mine) };
    return { ...r, fits: r[other] >= -POWER_MAX_LOSS };
  }).sort((a, b) => b.fits - a.fits || b[s.goal] - a[s.goal]);
  const now = rows.find(r => r.unlocked && r.fits && !r.selected && r[s.goal] >= POWER_SWITCH_GAIN) || null;
  return { ...info, ap, current, rows, now };
}

/**
 * Какую Power открыть за девять камней: из тех, что по деньгам и заметно сильнее открытых, — почти самую сильную, но дешёвую
 * (Hurtful за 135 млн на пару процентов сильнее Scorching за 0,1 млн — берём Scorching). По деньгам нет ни одной — null: копить на Power
 * раньше, чем на оружие и броню, не советуем.
 * @param {ReturnType<typeof powerChoice>} choice
 * @param {(row: object) => number} [cost]  цена девяти камней строки; Infinity — не достать. Без цен — просто самая сильная
 * @param {number} [budget]  сколько на это не жалко
 */
export function stonePower(choice, cost = () => 0, budget = Infinity) {
  if (!choice) return null;
  const gain = r => (r ? r[choice.goal] : 0), need = gain(choice.now) + POWER_SWITCH_GAIN;
  const rows = choice.rows.filter(r => r.stone && !r.unlocked && r.combatOk && r.fits && gain(r) >= need).map(r => ({ r, c: cost(r) })).filter(x => x.c < Infinity && x.c <= budget);
  const top = Math.max(...rows.map(x => gain(x.r)));
  return rows.filter(x => gain(x.r) >= top - POWER_SWITCH_GAIN).sort((a, b) => a.c - b.c || gain(b.r) - gain(a.r))[0]?.r || null;
}

/** Что даст рост Accessory Power на gain при выбранной Power: { dmg, ehp, delta, goal, weapon, … } или null */
export function apGain(member, kit, gain) {
  const ap = member?.magicalPower || 0;
  const s = gain > 0 && powerOf(member?.selectedPower) ? setupOf(member, kit) : null;
  if (!s) return null;
  const { run, ...info } = s;
  const delta = diff(flat(member.selectedPower, ap + gain), flat(member.selectedPower, ap));
  const was = run(kit.base), f = run(add(kit.base, delta));
  return { ...info, dmg: ratio(f.dmg, was.dmg), ehp: ratio(f.ehp, was.ehp), delta };
}

const pct = x => tx`${(Math.round(Math.abs(x) * 1000) / 10).toString().replace('.', ',')}%`;
const signed = x => tx`${x < 0 ? '−' : '+'}${pct(x)}`;
/** «урон с Livid Dagger примерно +15,2%, живучесть −2,7%»: главное — первым, второе — только если заметно; c — powerChoice или apGain, r — строка rows */
export function powerGainText(c, r) {
  const what = c.kind === 'mage' ? tx`урон способности ${c.weapon}` : tx`урон с ${c.weapon}`;
  const dmg = c.dmgKnown ? tx`${what} примерно ${signed(r.dmg)}` : r.dmg > 0 ? tx`${what} выше` : tx`${what} ниже`;
  if (c.goal === 'ehp') return Math.abs(r.dmg) >= 0.01 ? tx`живучесть примерно ${signed(r.ehp)}, ${dmg}` : tx`живучесть примерно ${signed(r.ehp)}`;
  return Math.abs(r.ehp) >= 0.01 ? tx`${dmg}, живучесть ${signed(r.ehp)}` : dmg;
}
