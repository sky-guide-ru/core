// Accessory Power и Powers у Maxwell: очки за аксессуар, множитель статов, статы и требования каждой Power.
// Числа — data/feature-facts.json → powers (вики и описания камней в игре, ссылки там же); здесь только чтение и формулы.
import F from './data/feature-facts.json' with { type: 'json' };

const P = F.powers;

/** Accessory Power за аксессуар в сумке по редкости: { COMMON: 3, …, SPECIAL: 0, 'VERY SPECIAL': 0 } */
export const AP_BY_RARITY = Object.freeze({ ...P.apByRarity });
/** Очки за редкость; 'VERY_SPECIAL' и 'VERY SPECIAL' — одно и то же */
export const apOfRarity = rarity => AP_BY_RARITY[String(rarity || '').toUpperCase().replace('_', ' ')] || 0;
/** Во сколько раз больше очков даёт аксессуар: Hegemony Artifact — вдвое */
export const apMultOf = id => (P.doubleAp.includes(id) ? 2 : 1);
/** Abicase: +1 очко за каждые столько контактов Abiphone */
export const ABICASE = Object.freeze({ ...P.abicase });
/** Чехол Abiphone любой модели: ABICASE_SUMSUNG_1, ABICASE_REZAR… */
export const isAbicase = id => id === ABICASE.id || String(id || '').startsWith(`${ABICASE.id}_`);

/** Множитель статов Power от Accessory Power */
export const powerMultiplier = ap => (ap > 0 ? P.scale.k * Math.pow(Math.log(1 + P.scale.perAp * ap), P.scale.pow) : 0);
const AT_250 = powerMultiplier(250);

/** Сколько одинаковых Power Stones отдают Maxwell, чтобы открыть Power */
export const STONES_PER_POWER = P.stoneCount;

/**
 * Все Powers: { key, name, combat, at250, unique, stone?, stoneName?, rarity? }. Стартовые — без stone.
 * at250 — статы при 250 Accessory Power (как пишет игра на камне), unique — постоянный бонус, от очков не растёт.
 */
export const POWERS = Object.freeze([
  ...P.starter.map(({ stats, ...p }) => ({ ...p, at250: Object.fromEntries(Object.entries(stats).map(([k, v]) => [k, v * AT_250])), unique: {} })),
  ...P.stones,
].map(p => Object.freeze({ key: p.name.toLowerCase(), ...p })));

const BY_KEY = new Map(POWERS.map(p => [p.key, p]));
/** Power по имени из профиля («scorching», «Scorching»); неизвестная — null */
export const powerOf = name => BY_KEY.get(String(name || '').toLowerCase()) || null;
/** Название Power, которой в справочнике ещё нет: «new_power» из профиля → «New Power» */
export const powerTitle = name => String(name || '').toLowerCase().split('_').filter(Boolean).map(w => w[0].toUpperCase() + w.slice(1)).join(' ');

/** Статы Power при данном Accessory Power: { stats, unique, multiplier }; неизвестная Power — null */
export function powerStats(name, ap) {
  const p = powerOf(name);
  if (!p) return null;
  const multiplier = powerMultiplier(ap), k = multiplier / AT_250;
  return { stats: Object.fromEntries(Object.entries(p.at250).map(([s, v]) => [s, v * k])), unique: { ...p.unique }, multiplier };
}
