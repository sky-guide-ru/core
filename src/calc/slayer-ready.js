// Готовность к тирам слееров по статам игрока: в чём идти, за сколько убьёшь босса, сколько продержишься,
// какой тир выгоднее всего фармить. Основа — buildKit/bestKit (kit.js) и таблица боссов (slayer-bosses.js).
import { SLAYER_BOSSES, DAGGER_LINES, tierNeeds, slayerDamageRule } from './slayer-bosses.js';
import { bestKit, speedVerdict, verdict as rate, isLate, needSurvive } from './kit.js';
import { SLAYER_PACE } from '../catalog/buffs.js';
import { tx } from '../../i18n/msg.js';
import { plural } from '../../i18n/ru.js';

// Что нужно пройти, чтобы открыть босса (вики, Slayer)
// Vampire Slayer прошлых слееров не требует: его открывает Globulate Timecharm в Rift (см. rift/)
export const PREREQ = { spider: ['zombie', 2], wolf: ['spider', 2], enderman: ['wolf', 4], blaze: ['enderman', 3] };
// Сколько побед на тире считаем доказательством, что тир проходится
export const PROVEN_KILLS = 5;
// Быстрый темп справочника (SLAYER_PACE, боссов в час вместе с призывом) — это бой до стольких секунд; у кого он дольше, прибавляем разницу к каждому боссу
const PACE_TTK = 15;
// Шанс победы по оценке, пока своих попыток на тире нет; late — бой по расчёту не укладывается в срок босса
const P_WIN = { proven: 0.97, easy: 0.95, ok: 0.85, hard: 0.5, no: 0.15, late: 0.15 };
const RANK = { no: 0, hard: 1, ok: 2, easy: 3 };
const worse = (a, b) => (RANK[a] <= RANK[b] ? a : b);

// Пары кинжалов Blaze-слеера по ступеням (NEU): урон, статы, бонус против Infernal у каждого из пары (по DAGGER_LINES), рецепт и требование уровня.
export const DAGGER_PAIRS = [
  { level: 2, ids: ['FIREDUST_DAGGER', 'MAWDUST_DAGGER'], names: 'Firedust Dagger и Twilight Dagger', damage: 90, stats: { strength: 45, crit_damage: 15 }, vs: [0.2, 0.5],
    crafts: ['Firedust — 30 Silver Magmafish и 1 Molten Powder', 'Twilight — 5 Enchanted Sulphur и 1 Molten Powder'] },
  { level: 4, ids: ['BURSTFIRE_DAGGER', 'BURSTMAW_DAGGER'], names: 'Kindlebane Dagger и Mawdredge Dagger', damage: 130, stats: { strength: 55, crit_damage: 20, attack_speed: 10 }, vs: [0.5, 1.5],
    craft: 'улучшение прошлой пары — 8 Molten Powder и Gold Magmafish (Kindlebane) или Enchanted Sulphur Cube (Mawdredge)' },
  { level: 6, ids: ['HEARTFIRE_DAGGER', 'HEARTMAW_DAGGER'], names: 'Pyrochaos Dagger и Deathripper Dagger', damage: 160, stats: { strength: 75, crit_chance: 10, crit_damage: 25, attack_speed: 20 }, vs: [1, 2.5],
    craft: 'улучшение прошлой пары — 64 Molten Powder, 16 Inferno Vertex и 8 Gold Magmafish или 16 Enchanted Sulphur Cube' },
];
/** Рецепт недостающих кинжалов пары: у первой ступени свой у каждого, дальше — улучшение прошлой пары */
export const daggerCraft = (pair, need = pair.ids) => pair.craft || need.map(id => pair.crafts[pair.ids.indexOf(id)]).join(', ');
/** Кинжал ступенью выше уровня Blaze Slayer в руки не взять: ступени 0…этой открыты, −1 — ни одной */
const openStep = level => DAGGER_PAIRS.filter(p => level >= p.level).length - 1;
/** Лучшая ступень кинжала игрока в каждой линейке (DAGGER_LINES), которой он может бить: 0…2 или −1; has — есть ли вещь, level — уровень Blaze Slayer */
export const daggerSteps = (has, level) => DAGGER_LINES.map(l => Math.max(-1, ...l.ids.map((id, i) => (i <= openStep(level) && has(id) ? i : -1))));
/**
 * Каких кинжалов не хватает для тира Blaze: пара ступени этого тира (T2 — первая, T3 — вторая, T4 — третья), но не выше своего уровня; up — на сколько ступеней сильнее.
 * Линейка, где кинжал уже есть, подходит любой ступенью: Attunement у ступеней одна.
 * @returns {{ pair: Object, need: string[] }}  pair — запись DAGGER_PAIRS, need — id недостающих (пусто — обе линейки закрыты)
 */
export function daggersFor(tier, has, level, up = 0) {
  const step = Math.max(0, Math.min(DAGGER_PAIRS.length - 1, tier - 2 + up, openStep(level)));
  const own = daggerSteps(has, level);
  return { pair: DAGGER_PAIRS[step], need: DAGGER_LINES.filter((l, i) => own[i] < 0).map(l => l.ids[step]) };
}

const bare = id => String(id).replace(/^STARRED_/, '');
/** Имена кинжалов пары по линейкам: [Ashen и Auric, Spirit и Crystal] */
export const daggerNames = pair => pair.names.split(' и ');
/** Кинжал, которого ещё нет: карточка ступени и то же, что вложено в нынешнее оружие игрока (like) — чары, книги, Reforge */
const fakeDagger = (pair, line, like) => {
  const { damage = 0, ...more } = like?.putIn || {}, stats = { ...pair.stats };
  for (const k in more) stats[k] = (stats[k] || 0) + more[k];
  return { id: pair.ids[line], name: daggerNames(pair)[line], type: 'DAGGER', kind: 'melee', damage: pair.damage + damage, stats, enchants: like?.enchants || {}, vs: { infernal: pair.vs[line] }, fx: [], hypo: true };
};
const asPair = (x, y) => ({ ...x, name: tx`${x.name} и ${y.name}`, pair: [x, y], ...(x.hypo || y.hypo ? { hypo: true } : {}) });
/**
 * Пары кинжалов игрока: { …первый, pair: [Ashen и Auric, Spirit и Crystal] }. Hellion Shield каждые 8 ударов меняет Attunement по кругу
 * Ashen → Spirit → Auric → Crystal (вики, Inferno Demonlord), поэтому удары делятся между двумя линейками поровну, а один кинжал половину боя бесполезен.
 * plan и like — чем закрыть линейку, где кинжала нет (daggersFor), и на какое оружие игрока он похож вложениями.
 */
const daggerPairs = (weapons, plan = null, like = null) => {
  const [first, second] = DAGGER_LINES.map((l, i) => { const own = weapons.filter(w => l.ids.includes(bare(w.id))); return own.length || !plan ? own : [fakeDagger(plan.pair, i, like)]; });
  return first.flatMap(x => second.map(y => asPair(x, y)));
};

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
  const rule = slayerDamageRule(key), limit = { timeLimit: rule?.timeLimit };
  const armed = rule?.daggerFromTier ? { ...kit, weapons: daggerPairs(kit.weapons) } : null;
  const hasDagger = id => kit.weapons.some(w => bare(w.id) === id);
  let like = null; // оружие лучшего набора на T1: будущие кинжалы считаем с такими же вложениями
  const raw = boss.tiers.map((t, i) => {
    const T = i + 1;
    const need = tierNeeds(key, T);
    const needLevel = Math.max(need.slayer, t.dagger ? 2 : 0);
    const needCombat = need.combat;
    const open = !prereq && T <= top + 1 && level >= needLevel && (kit.combatLevel || 0) >= needCombat;
    const target = { ...t, types: [...boss.types, 'slayer'], arrows: rule?.arrows || 'none', place: rule?.place, ...limit, level: rule?.levels?.[i], immune: rule?.immune?.[T], windows: rule?.windows?.[T], ...(rule?.ferocityMult != null ? { ferocityMult: rule.ferocityMult } : {}) };
    const r = bestKit(t.dagger ? armed : kit, target);
    if (!t.dagger && r.best) like = r.best.weapon;
    const kills = sl.kills?.[T] || 0, attempts = sl.attempts?.[T] || 0;
    // Нет пары кинжалов — считаем, как пойдёт бой, когда она появится: какая броня и питомец к ней; up — пара сильнее на столько ступеней.
    // Оружия не видно совсем (Inventory API закрыт) — и кинжалов не видно: гадать не по чему
    const withPair = up => {
      const daggers = daggersFor(T, hasDagger, level, up), h = bestKit({ ...kit, weapons: daggerPairs(kit.weapons, daggers, like) }, target);
      return h.best && { ...daggers, best: h.best, model: h.verdict };
    };
    const hypo = r.weaponless && t.dagger && kit.weapons.length ? withPair(0) : null;
    return { tier: T, hp: t.hp, xp: bossXp?.[i] || 0, open, needLevel, needCombat, dagger: !!t.dagger, kills, attempts, model: r.weaponless ? 'no-weapon' : r.verdict, best: r.best, saved: r.saved, hypo, withPair };
  });
  // Расчёт без зелий, атрибутов, лечения и бонусов с условием занижает силу игрока. Поэтому тир, где уже есть победы, — «проходишь»,
  // а тиры выше оцениваем по нему: раз игрок побеждал там, где расчёт не укладывается в срок босса, его бои короче расчётных хотя бы во столько же раз.
  // Победы засчитываются, даже если оружия для тира не видно (кинжалы в закрытом API, продал и т. п.):
  // тогда опорой для сравнения служит расчёт с парой кинжалов этого тира.
  const proven = [...raw].reverse().find(t => t.kills >= PROVEN_KILLS) || null;
  const provenBest = proven && (proven.best || proven.hypo?.best);
  const won = provenBest && rule?.timeLimit ? Math.min(1, rule.timeLimit / provenBest.f.ttk) : 1;
  // Урон судим по времени боя: успеет ли игрок за срок босса (победа на тире уже была — значит, успевает). Живучесть — по отношению к пройденному тиру:
  // лечения расчёт не видит, а победы его уже учли. model — лучшая оценка среди наборов игрока (bestKit): раз с набором похуже бой «тяжёлый»,
  // то с выбранным он не «пока не потянуть».
  const judge = (best, model, kills = 0) => {
    const ttk = Math.min(best.f.ttk * won, kills > 0 && rule?.timeLimit ? rule.timeLimit : Infinity), late = isLate(ttk, limit);
    const atLeast = v => (RANK[model] > RANK[v] ? model : v);
    if (!provenBest) return { ratio: null, verdict: atLeast(rate({ ...best.f, ttk }, limit)), ttk, late };
    const kS = best.f.survive / Math.max(provenBest.f.survive, 0.1);
    const surv = kS >= 0.7 ? 'easy' : kS >= 0.35 ? 'ok' : kS >= 0.15 ? 'hard' : 'no';
    const rel = worse(speedVerdict(ttk, limit), surv);
    // Отношение живучести почти не зависит от вещей (его задаёт урон боссов), поэтому сильный набор распознаём по прямой оценке:
    // она без лечения и зелий, и если даже она «посильно» — так и есть.
    return { ratio: { survive: kS, vs: proven.tier }, verdict: atLeast(rel), ttk, late };
  };
  const tiers = raw.map(({ withPair, ...t }, i) => {
    let verdict = t.model, ratio = null, late = false, ttk = t.best ? t.best.f.ttk * won : null;
    // Ниже пройденного тира — тоже «проходишь»: босс слабее, а оружие старшего тира (кинжалы Blaze) подходит и здесь
    if (t.kills >= PROVEN_KILLS || (proven && t.tier < proven.tier && t.open)) { verdict = 'proven'; ttk ??= t.hypo ? t.hypo.best.f.ttk * won : null; }
    else if (t.best) ({ ratio, verdict, ttk, late } = judge(t.best, t.model, t.kills));
    if (t.hypo) {
      const rated = x => { const h = judge(x.best, x.model); return { ...x, ...h, limit: rule?.timeLimit || null, lack: lackOf(x.best, h) }; };
      t.hypo = rated(t.hypo);
      // С дешёвой парой не потянуть — смотрим те, что сильнее и уже открыты уровнем: вдруг дело в кинжалах, а не в статах
      for (let up = 1, last = t.hypo; last.verdict === 'no' && up < DAGGER_PAIRS.length; up++) {
        const x = withPair(up);
        if (x.pair === last.pair) break;
        last = rated(x);
        if (last.verdict !== 'no') t.hypo = last;
      }
    }
    // Долгий бой без запаса живучести — не «посильно»: без лечения держишься меньше десятой части боя (бой дольше 30 с).
    const surv = t.best?.f?.survive;
    const frail = (verdict === 'easy' || verdict === 'ok') && ttk > 30 && surv < ttk / 10;
    if (frail) verdict = 'hard';
    // Свои попытки на тире (в API попытки включают победы) важнее расчёта: он весит как 3 попытки. Стабильные победы поднимают тир до «посильно»,
    // а серия проигрышей не даёт обещать «легко», даже если статов хватает (failed: тогда дело в механиках босса).
    const chance = v => { const p = P_WIN[late ? 'late' : v] ?? 0; return t.attempts ? (t.kills + p * 3) / (t.attempts + 3) : p; };
    let failed = false;
    if (verdict !== 'proven' && t.attempts >= 3 && t.kills / t.attempts >= 0.7) { if (RANK[verdict] < RANK.ok) verdict = 'ok'; late = false; }
    else if ((verdict === 'easy' || verdict === 'ok') && t.attempts - t.kills >= 2 && chance(verdict) < 0.6) { verdict = 'hard'; failed = true; }
    const winP = verdict === 'proven' ? P_WIN.proven : chance(verdict);
    let lack = ['hard', 'no'].includes(verdict) && t.best && !failed ? lackOf(t.best, { ratio, ttk }) : null;
    if (frail && verdict === 'hard') lack = [...new Set([...(lack || []), 'survive'])];
    // Опыт слеера в час: опыт за босса × шанс победы ÷ время на босса. Проигранная попытка тоже съедает время.
    const each = 3600 / SLAYER_PACE[key][i][1] + Math.max(0, ttk - PACE_TTK);
    const rateAt = p => (ttk != null && Number.isFinite(ttk) && t.xp ? (t.xp * p * 3600) / each : null);
    return { ...t, verdict, ratio, late, failed, lack, ttk, limit: rule?.timeLimit || null, winP, xpHour: rateAt(winP), xpHourIfWin: rateAt(Math.max(winP, 0.9)) };
  });
  const usable = tiers.filter(t => t.open && ['proven', 'easy', 'ok'].includes(t.verdict));
  const farm = usable[usable.length - 1] || null;
  const next = tiers.find(t => t.tier === (farm?.tier || 0) + 1) || null;
  return { key, name: boss.name, level, top, prereq, rule, tiers, farm, next };
}

/**
 * Чего не хватает до тира: урона (бой слишком долгий) или живучести (умираешь быстрее, чем надо; есть пройденный тир — и сильно быстрее, чем там).
 * @returns {null | Array<'damage' | 'survive'>}
 */
function lackOf(best, { ratio, ttk }) {
  const out = [];
  if (ttk > 90) out.push('damage');
  if (best.f.survive < needSurvive(ttk) && (!ratio || ratio.survive < 0.35)) out.push('survive');
  return out.length ? out : null;
}

export const LACK_RU = {
  damage: 'не хватает урона: Strength, Crit Damage, оружие с бонусом против этого босса',
  survive: 'не хватает живучести: Health, Defense, лечащий питомец или броня с Health',
};

const LACK_WORDS = { damage: ['урон', 'урона'], survive: ['живучесть', 'живучести'] };
/** Чего не хватает, в двух словах: «урон и живучесть» — что подтянуть, с of — «урона и живучести» (не хватает …) */
export const lackText = (lack, of = false) => (lack || []).map(x => LACK_WORDS[x][of ? 1 : 0]).join(' и ');

export const VERDICT_RU = { proven: 'уже проходишь', easy: 'легко', ok: 'посильно', hard: 'тяжело', no: 'пока не потянуть', 'no-weapon': 'нет подходящего оружия' };

/** Тир не потянуть и с парой кинжалов, даже с лучшей из открытых уровнем, — покупать её рано: расчёт с парой; null — пара уже к делу */
export const pairTooEarly = t => (t?.hypo?.verdict === 'no' && t.hypo.lack?.length ? t.hypo : null);

/** Во сколько раз больше: «в 5 раз», «в 3 раза», «в 2,5 раза» */
export function timesText(x) {
  const n = x >= 10 ? Math.round(x) : Math.round(x * 10) / 10;
  return Number.isInteger(n) && plural(n, 1, 2, 5) !== 2 ? tx`в ${n} раз` : tx`в ${String(n).replace('.', ',')} раза`;
}

/** «12 с» / «2 мин» / «больше получаса» */
export function secText(sec) {
  if (!(sec <= 1800)) return 'больше получаса';
  if (sec < 90) return tx`${Math.max(1, Math.round(sec))} с`;
  return tx`${Math.round(sec / 60)} мин`;
}
/** «бой ~2 мин» / «бой больше получаса» */
export const fightText = sec => (sec <= 1800 ? tx`бой ~${secText(sec)}` : 'бой больше получаса');
/** «бой ~5 мин 10 с, а босс исчезает через 4 мин» — по расчёту не уложиться в срок; null — укладывается. t — тир slayerPlan или его hypo */
export function lateText(t) {
  if (!t?.late) return null;
  const sec = Math.ceil(t.ttk / 10) * 10;
  const fight = sec > 600 ? fightText(sec) : tx`бой ~${sec % 60 ? tx`${Math.floor(sec / 60)} мин ${sec % 60} с` : tx`${sec / 60} мин`}`;
  return tx`${fight}, а босс исчезает через ${t.limit / 60} мин`;
}
