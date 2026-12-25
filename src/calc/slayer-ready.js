// Готовность к тирам слееров по статам игрока: в чём идти, за сколько убьёшь босса, сколько продержишься,
// какой тир выгоднее всего фармить. Основа — buildKit/bestKit (kit.js) и таблица боссов (slayer-bosses.js).
import { SLAYER_BOSSES, DAGGER_LINES, tierNeeds, slayerDamageRule } from './slayer-bosses.js';
import { bestKit } from './kit.js';
import { tx } from '../../i18n/msg.js';

// Что нужно пройти, чтобы открыть босса (вики, Slayer)
// Vampire Slayer прошлых слееров не требует: его открывает Globulate Timecharm в Rift (см. rift/)
export const PREREQ = { spider: ['zombie', 2], wolf: ['spider', 2], enderman: ['wolf', 4], blaze: ['enderman', 3] };
// Сколько побед на тире считаем доказательством, что тир проходится
export const PROVEN_KILLS = 5;
// Время на босса вне боя: квест, набить Combat XP для спавна, дорога. Почти не растёт с тиром,
// поэтому на старших тирах опыт в час растёт почти как опыт за босса (Revenant: спавн T4 4 800, T5 6 000 Combat XP).
const OVERHEAD_SEC = 60;
// Модель без зелий и бонусов с условием завышает время боя. Тир, который игрок уже фармит, обычно падает за 10–20 с
const PROVEN_TTK_CAP = 15;
// Шанс победы по оценке, пока своих попыток на тире нет
const P_WIN = { proven: 0.97, easy: 0.95, ok: 0.85, hard: 0.5, no: 0.15 };
const RANK = { no: 0, hard: 1, ok: 2, easy: 3 };
const worse = (a, b) => (RANK[a] <= RANK[b] ? a : b);

/**
 * Пары кинжалов игрока: { …первый, pair: [Ashen и Auric, Spirit и Crystal] }. Hellion Shield каждые 8 ударов меняет Attunement по кругу
 * Ashen → Spirit → Auric → Crystal (вики, Inferno Demonlord), поэтому удары делятся между двумя линейками поровну, а один кинжал половину боя бесполезен.
 */
const daggerPairs = weapons => {
  const [first, second] = DAGGER_LINES.map(l => weapons.filter(w => l.ids.includes(String(w.id).replace(/^STARRED_/, ''))));
  return first.flatMap(x => second.map(y => ({ ...x, name: tx`${x.name} и ${y.name}`, pair: [x, y] })));
};

// Пары кинжалов Blaze-слеера по ступеням (NEU): урон, статы, средний бонус против Infernal у пары
// (кинжалы меняют по цвету щита, поэтому бьёшь то одним, то другим), рецепт и требование уровня.
export const DAGGER_PAIRS = [
  { level: 2, ids: ['FIREDUST_DAGGER', 'MAWDUST_DAGGER'], names: 'Firedust Dagger и Twilight Dagger', damage: 90, stats: { strength: 45, crit_damage: 15 }, vs: 0.35,
    craft: 'Firedust: 30 Silver Magmafish и 1 Molten Powder, Twilight: 5 Enchanted Sulphur и 1 Molten Powder' },
  { level: 4, ids: ['BURSTFIRE_DAGGER', 'BURSTMAW_DAGGER'], names: 'Kindlebane Dagger и Mawdredge Dagger', damage: 130, stats: { strength: 55, crit_damage: 20, attack_speed: 10 }, vs: 1,
    craft: 'улучшение прошлой пары: 8 Molten Powder и Gold Magmafish (Kindlebane) или Enchanted Sulphur Cube (Mawdredge)' },
  { level: 6, ids: ['HEARTFIRE_DAGGER', 'HEARTMAW_DAGGER'], names: 'Pyrochaos Dagger и Deathripper Dagger', damage: 160, stats: { strength: 75, crit_chance: 10, crit_damage: 25, attack_speed: 20 }, vs: 1.75,
    craft: 'улучшение прошлой пары: 64 Molten Powder, 16 Inferno Vertex и 8 Gold Magmafish или 16 Enchanted Sulphur Cube' },
];
/** Какая пара кинжалов нужна под тир Blaze: T2 — первая, T3 — вторая, T4 — третья */
export const daggerPairFor = tier => DAGGER_PAIRS[Math.min(DAGGER_PAIRS.length - 1, Math.max(0, tier - 2))];
const fakeDagger = p => ({ id: p.ids[0], name: p.names, type: 'DAGGER', kind: 'melee', damage: p.damage, stats: { ...p.stats }, enchants: {}, vs: { infernal: p.vs }, fx: [], hypo: true });

export const maxKilledTier = sl => Math.max(0, ...Object.entries(sl?.kills || {}).filter(([, k]) => k > 0).map(([t]) => Number(t)));

/**
 * Разбор всех тиров одного слеера.
 * @param {Object} member
 * @param {string} key  zombie | spider | wolf | enderman | blaze
 * @param {Object} kit  buildKit(member, neu)
 * @param {number[]} bossXp  опыт слеера за босса по тирам
 * @returns {null | { key, level, top, prereq, tiers: Array, farm, next }}
 */
export function slayerPlan(member, key, kit, bossXp) {
  const boss = SLAYER_BOSSES[key];
  if (!boss || !kit) return null;
  const sl = member?.slayers?.[key] || { level: 0, kills: {} };
  const level = sl.level || 0;
  const top = maxKilledTier(sl);
  const pre = PREREQ[key];
  const prereq = !pre || maxKilledTier(member?.slayers?.[pre[0]]) >= pre[1] ? null : { slayer: pre[0], tier: pre[1] };
  const rule = slayerDamageRule(key);
  const armed = rule?.daggerFromTier ? { ...kit, weapons: daggerPairs(kit.weapons) } : null;
  const raw = boss.tiers.map((t, i) => {
    const T = i + 1;
    const need = tierNeeds(key, T);
    const needLevel = Math.max(need.slayer, t.dagger ? 2 : 0);
    const needCombat = need.combat;
    const open = !prereq && T <= top + 1 && level >= needLevel && (kit.combatLevel || 0) >= needCombat;
    const target = { ...t, types: [...boss.types, 'slayer'], arrows: rule?.arrows || 'none', place: rule?.place, timeLimit: rule?.timeLimit, ...(rule?.ferocityMult != null ? { ferocityMult: rule.ferocityMult } : {}) };
    const r = bestKit(t.dagger ? armed : kit, target);
    const kills = sl.kills?.[T] || 0, attempts = sl.attempts?.[T] || 0;
    // Нет пары кинжалов — считаем, как пойдёт бой, когда она появится: какая броня и питомец к ней
    let hypo = null;
    if (r.weaponless && t.dagger) {
      const pair = daggerPairFor(T);
      const h = bestKit({ ...kit, weapons: [fakeDagger(pair)] }, target);
      if (h.best) hypo = { pair, best: h.best };
    }
    return { tier: T, hp: t.hp, xp: bossXp?.[i] || 0, open, needLevel, needCombat, dagger: !!t.dagger, kills, attempts, model: r.weaponless ? 'no-weapon' : r.best?.verdict || 'no', best: r.best, saved: r.saved, hypo };
  });
  // Модель без зелий, лечения и бонусов с условием занижает силу игрока. Поэтому тир, где уже есть победы, — «проходишь»,
  // а следующий оцениваем относительно него: во сколько раз дольше бой и во сколько раз быстрее умираешь.
  // Победы засчитываются, даже если оружия для тира не видно (кинжалы в закрытом API, продал и т. п.):
  // тогда опорой для сравнения служит расчёт с парой кинжалов этого тира.
  const proven = [...raw].reverse().find(t => t.kills >= PROVEN_KILLS) || null;
  const provenBest = proven && (proven.best || proven.hypo?.best);
  const provenTtk = provenBest ? Math.min(provenBest.f.ttk, PROVEN_TTK_CAP) : null;
  // Урон судим по оценке времени боя в секундах (пройденный тир × во сколько раз дольше), а не по одному отношению:
  // «в 7 раз дольше» при бое в несколько секунд — всё ещё быстро. Живучесть — по отношению к пройденному тиру.
  const relative = best => {
    if (!provenBest) return { ratio: null, verdict: best.verdict, ttk: best.f.ttk };
    const kT = best.f.ttk / Math.max(provenBest.f.ttk, 1);
    const kS = best.f.survive / Math.max(provenBest.f.survive, 0.1);
    const ttk = kT * provenTtk;
    const dmg = ttk <= 30 ? 'easy' : ttk <= 90 ? 'ok' : ttk <= 150 ? 'hard' : 'no';
    const surv = kS >= 0.7 ? 'easy' : kS >= 0.35 ? 'ok' : kS >= 0.15 ? 'hard' : 'no';
    // Отношения к пройденному тиру почти не зависят от вещей (их задают HP и урон боссов), поэтому сильный набор
    // распознаём по прямой оценке: она без лечения и зелий, и если даже она «посильно» — так и есть.
    const rel = worse(dmg, surv);
    return { ratio: { ttk: kT, survive: kS, vs: proven.tier, sec: ttk }, verdict: RANK[best.verdict] > RANK[rel] ? best.verdict : rel, ttk: Math.min(ttk, best.f.ttk) };
  };
  const tiers = raw.map(t => {
    let verdict = t.model, ratio = null, ttk = t.best?.f?.ttk ?? null;
    // Ниже пройденного тира — тоже «проходишь»: босс слабее, а оружие старшего тира (кинжалы Blaze) подходит и здесь
    if (t.kills >= PROVEN_KILLS || (proven && t.tier < proven.tier && t.open)) { verdict = 'proven'; ttk = provenTtk ?? (ttk == null ? null : Math.min(ttk, PROVEN_TTK_CAP)); }
    else if (t.model !== 'no-weapon' && proven && t.tier > proven.tier && t.best) ({ ratio, verdict, ttk } = relative(t.best));
    if (t.hypo) {
      const rel = proven && t.tier > proven.tier ? relative(t.hypo.best) : { ratio: null, verdict: t.hypo.best.verdict };
      t.hypo = { ...t.hypo, ...rel, lack: lackOf(t.hypo.best, rel.ratio) };
    }
    // Свои попытки на тире (в API попытки включают победы) уточняют шанс победы: оценка по статам весит как 3 попытки.
    // Стабильные победы поднимают тир до «посильно», а серия проигрышей не даёт обещать «легко».
    // Долгий бой без запаса живучести — не «посильно»: без лечения держишься меньше десятой части боя (бой дольше 30 с).
    // Свои стабильные победы на тире (ниже) это правило перекрывают.
    const surv = t.best?.f?.survive;
    const frail = (verdict === 'easy' || verdict === 'ok') && Number.isFinite(ttk) && ttk > 30 && Number.isFinite(surv) && surv < ttk / 10;
    if (frail) verdict = 'hard';
    const p0 = P_WIN[verdict] ?? 0;
    const winP = verdict === 'proven' || !t.attempts ? p0 : (t.kills + p0 * 3) / (t.attempts + 3);
    if (verdict !== 'proven' && t.attempts >= 3 && t.kills / t.attempts >= 0.7 && RANK[verdict] < RANK.ok) verdict = 'ok';
    if (verdict !== 'proven' && t.attempts - t.kills >= 2 && winP < 0.6 && (verdict === 'easy' || verdict === 'ok')) verdict = 'hard';
    let lack = ['hard', 'no'].includes(verdict) && t.best ? lackOf(t.best, ratio) : null;
    if (frail && verdict === 'hard') lack = [...new Set([...(lack || []), 'survive'])];
    // Опыт слеера в час: опыт за босса × шанс победы / (время вне боя + бой). Проигранная попытка тоже съедает время.
    const rateAt = p => (ttk != null && Number.isFinite(ttk) && t.xp ? (t.xp * p * 3600) / (OVERHEAD_SEC + ttk) : null);
    return { ...t, verdict, ratio, lack, ttk, winP, xpHour: rateAt(winP), xpHourIfWin: rateAt(Math.max(winP, 0.9)) };
  });
  const usable = tiers.filter(t => t.open && ['proven', 'easy', 'ok'].includes(t.verdict));
  const farm = usable[usable.length - 1] || null;
  const next = tiers.find(t => t.tier === (farm?.tier || 0) + 1) || null;
  return { key, name: boss.name, level, top, prereq, rule, tiers, farm, next };
}

/**
 * Чего не хватает до тира: урона (бой слишком долгий) или живучести (умираешь быстрее, чем надо).
 * По отношению к пройденному тиру, если он есть, иначе по абсолютной оценке.
 * @returns {null | Array<'damage' | 'survive'>}
 */
export function lackOf(best, ratio) {
  if (!best?.f) return null;
  const out = [];
  if (ratio ? Math.min(ratio.sec ?? Infinity, best.f.ttk) > 90 : best.f.ttk > 90) out.push('damage');
  if (best.f.survive < 6 && (!ratio || ratio.survive < 0.35)) out.push('survive');
  return out.length ? out : null;
}

export const LACK_RU = {
  damage: 'не хватает урона: Strength, Crit Damage, оружие с бонусом против этого босса',
  survive: 'не хватает живучести: Health, Defense, лечащий питомец или броня с Health',
};

export const VERDICT_RU = { proven: 'уже проходишь', easy: 'легко', ok: 'посильно', hard: 'тяжело', no: 'пока не потянуть', 'no-weapon': 'нет подходящего оружия' };

/** «12 с» / «2 мин» */
export function secText(sec) {
  if (!Number.isFinite(sec)) return 'очень долго';
  if (sec < 90) return tx`${Math.max(1, Math.round(sec))} с`;
  return tx`${Math.round(sec / 60)} мин`;
}
