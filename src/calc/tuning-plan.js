// «Куда вложить Tuning Points»: раскладки очков под оружие игрока — больше урона, баланс, живучесть.
// Новой формулы урона здесь нет: урон и EHP считает kit.js fight() (лук: делитель Crit Chance и паузы выстрела, ближний бой,
// Ferocity), прибавка за очко и число очков — справочник (catalog/tuning.js через stats.js). Здесь только перебор очков.
import { TUNING, TUNING_KEY, tuningPoints, tuningSlot, tuningSpent, tuningStats, enrichedAccessories } from './stats.js';
import { abilityHit, meleeHitsPerSecond } from './damage.js';
import { bestKit, comboStats, fight, kitText, bowShotsPerSecond } from './kit.js';
import { GEAR_LADDERS, tierOwnIds } from '../catalog/gear.js';
import { CLASS_GEAR_FACTS, abilityScalingOf } from '../catalog/armor.js';
import { TUNING_AP_PER_POINT } from '../catalog/tuning.js';
import { getCatalog } from '../plan/catalog-link.js';
import { STAT_KEYS as NAME } from '../items-ru/lib/glossary.js';
import { plural } from '../../i18n/ru.js';
import { tx } from '../../i18n/msg.js';

const DMG_KEYS = { bow: ['strength', 'critical_damage', 'critical_chance', 'attack_speed'], melee: ['strength', 'critical_damage', 'critical_chance', 'attack_speed'], mage: ['intelligence'] };
const HP_KEYS = ['health', 'defense'];
// Прибавка меньше этой доли — «на пределе»: очко почти ничего не даёт
const TINY = 0.0005;
/** Переложить уже вложенные очки советуем, если урон или EHP вырастут хотя бы на столько */
export const TUNING_SHIFT_GAIN = 0.03;

const num = (x, d = 0) => (Math.round((x || 0) * 10 ** d) / 10 ** d).toLocaleString('ru-RU', { maximumFractionDigits: d });
const pctTxt = x => tx`${num(x * 100, 1)}%`;
export const add = (a, b) => { const o = { ...a }; for (const [k, v] of Object.entries(b || {})) o[k] = (o[k] || 0) + v; return o; };
export const sub = (a, b) => { const o = { ...a }; for (const [k, v] of Object.entries(b || {})) o[k] = (o[k] || 0) - v; return o; };

// Оружие только для Slayer (Katana против Voidgloom, кинжалы Blaze, Falchion): ситуативное, раскладку под него не считаем.
// Почти у всего игра пишет это сама (kit.js isSlayerWeapon: Sting, Pooch Sword), у Voidwalker Katana — нет, поэтому и список лестниц
const SLAYER_ONLY = new Set(GEAR_LADDERS.ladders.filter(l => l.cat === 'Slayers' && l.kind === 'weapon').flatMap(l => l.tiers.flatMap(tierOwnIds)));
// Оружие мага — только из списка класса Mage (Valkyrie, Astraea и Scylla из той же ступени — мечи Berserk и Tank)
const MAGE_WEAPONS = new Set(CLASS_GEAR_FACTS.mage.weapons);
const CLASS_KIND = { archer: 'bow', berserk: 'melee', mage: 'mage' };
const KIND_LABEL = { bow: 'Лук', melee: 'Меч', mage: 'Магия' };
// Цель-манекен: только урон в секунду и запас здоровья, без типов мобов и бонусов против них
const DUMMY = { hp: 1, dps: 1, types: [], arrows: 'all' };

/** Intelligence Scaling способности оружия: свитки — armor-facts, остальное — карточка справочника (Hypixel); null — неизвестно */
export const abilityScale = id => abilityScalingOf(id)?.scaling ?? getCatalog()?.items?.[id]?.abilityScaling ?? null;

/**
 * Урон и EHP набора c = { armor, equip, pet, weapon } при базе статов base (с перком питомца и потолками — через comboStats).
 * Маг бьёт способностью: её урон растёт от Intelligence и Ability Damage (abilityHit), крит и Strength ей не помогают.
 */
export function fightOf(kit, base, c, kind) {
  const stats = comboStats({ ...kit, base }, c.armor, c.equip, c.pet, c.weapon);
  const f = fight(kit, stats, c.weapon, DUMMY);
  return { dmg: kind === 'mage' ? abilityHit(1e6, stats.intelligence, abilityScale(c.weapon.id) ?? 1, stats.ability_damage) : f.dps, ehp: f.ehp, stats };
}

/** Раскладка очков → урон, EHP и статы игрока */
function evaluator(kit, base0, c, kind) {
  const cache = new Map();
  return alloc => {
    const key = Object.keys(alloc).sort().map(k => k + alloc[k]).join();
    if (!cache.has(key)) cache.set(key, fightOf(kit, add(base0, tuningStats(alloc)), c, kind));
    return cache.get(key);
  };
}

/**
 * Жадно раскладывает n очков по статам keys: каждое очко — в стат с наибольшей прибавкой метрики.
 * Attack Speed растёт ступенями (паузы в тиках), поэтому для него пробуем «порцию» до следующей ступени.
 */
function greedy(evalA, start, n, keys, metric) {
  let alloc = { ...start };
  let left = n;
  let cur = evalA(alloc)[metric];
  while (left > 0) {
    let best = null;
    for (const k of keys) {
      // Ступени Attack Speed широкие (у меча 6 тиков — от 54 до 82 AS, около 93 очков): порция — до следующей ступени
      const maxChunk = k === 'attack_speed' ? left : 1;
      for (let c = 1; c <= maxChunk; c++) {
        const v = evalA({ ...alloc, [k]: (alloc[k] || 0) + c })[metric];
        if (v > cur * (1 + 1e-9)) {
          const per = (v - cur) / c;
          if (!best || per > best.per) best = { k, c, per, v };
          break;
        }
      }
    }
    if (!best) break;
    alloc = { ...alloc, [best.k]: (alloc[best.k] || 0) + best.c };
    left -= best.c;
    cur = best.v;
  }
  return { alloc, left };
}

const clean = alloc => Object.fromEntries(Object.entries(alloc).filter(([k, v]) => TUNING[k] && v > 0));
const rowsOf = (alloc, stats, statsNone) => Object.entries(clean(alloc))
  .sort((a, b) => b[1] - a[1])
  .map(([k, p]) => ({ key: k, name: NAME[k], points: p, gives: Math.round(((stats[TUNING_KEY[k]] || 0) - (statsNone[TUNING_KEY[k]] || 0)) * 10) / 10 }));

/** Лучший набор (броня, снаряжение, питомец) под оружие: для лука и меча — по урону, для мага — надетое */
function comboFor(kit, w, kind) {
  if (kind === 'mage') {
    const armor = kit.armors.find(a => a.equipped) || kit.armors[0] || null;
    const pet = kit.pets.find(p => p.pet?.active) || kit.pets[kit.pets.length - 1];
    return { armor, equip: kit.equips[0], pet, weapon: w };
  }
  return bestKit(kit, DUMMY, { weaponFilter: x => x === w }).best;
}

/** Самое сильное оружие игрока каждого вида: лук, меч, магия (без Slayer-оружия) */
function weaponsByKind(kit, base0) {
  const out = {};
  for (const w of kit.weapons) {
    if (w.slayer || SLAYER_ONLY.has(w.id)) continue;
    const kind = MAGE_WEAPONS.has(w.id) ? 'mage' : w.kind;
    (out[kind] ||= []).push(w);
  }
  const pick = {};
  for (const [kind, list] of Object.entries(out)) {
    let top = null;
    for (const w of list) {
      const c = comboFor(kit, w, kind);
      if (!c) continue;
      const e = evaluator(kit, base0, c, kind)({});
      // Маги сравниваются по порядку справочника (у способностей разный базовый урон), остальные — по урону
      const score = kind === 'mage' ? -[...MAGE_WEAPONS].indexOf(w.id) : e.dmg;
      if (!top || score > top.score) top = { w, c, score };
    }
    if (top) pick[kind] = top;
  }
  return pick;
}

const setupMemo = new WeakMap(); // набор под оружие ищется перебором: у одного kit его спрашивают и Tuning, и выбор Power
/**
 * Оружие, под которое считаются Tuning и Power: лук, меч и магия — самое сильное каждого вида, main — по классу Dungeons,
 * без класса (или у Tank/Healer) — самое сильное по урону из лука и меча. base0 — статы без Tuning.
 * @returns {null | { base0, cls, pick, kinds, main }}
 */
export function weaponSetups(member, kit) {
  let hit = setupMemo.get(kit);
  if (!hit || hit.tuning !== member.tuning) {
    const base0 = sub(kit.base, tuningStats(member.tuning));
    setupMemo.set(kit, (hit = { tuning: member.tuning, base0, pick: weaponsByKind(kit, base0) }));
  }
  const { base0, pick } = hit, cls = member.dungeons?.selectedClass || null;
  const kinds = ['bow', 'melee', 'mage'].filter(k => pick[k]);
  if (!kinds.length) return null;
  const strongest = ['bow', 'melee'].filter(k => pick[k]).sort((a, b) => pick[b].score - pick[a].score)[0] || kinds[0];
  return { base0, cls, pick, kinds, main: pick[CLASS_KIND[cls]] ? CLASS_KIND[cls] : strongest };
}

/** Что уже упёрлось в потолок под это оружие: очко туда почти ничего не даёт */
function capsFor(kind, c, evalA, start) {
  const out = [];
  const st = evalA(start).stats;
  const name = c.weapon.name;
  if (kind === 'mage') return out;
  const bow = kind === 'bow' ? c.weapon.bow : null;
  const cc = st.crit_chance || 0;
  const eff = bow ? cc / (bow.critDiv || 1) : cc;
  if (eff >= 100) {
    const overload = bow && Object.keys(c.weapon.enchants || {}).some(k => k === 'overload');
    out.push(bow && bow.critDiv > 1
      ? tx`Crit Chance ${num(cc)}%: ${name} делит его на ${bow.critDiv}, выходит ${num(eff)}%: крит уже в каждом выстреле.${overload ? ' Излишек нужен только для Mega Critical Hit от Overload, в расчёт он не входит.' : ''}`
      : tx`Crit Chance ${num(cc)}%: выше 100% ${name} не помогает.`);
  }
  const base = evalA(start).dmg;
  // Потолок: больше Attack Speed пауз уже не сокращает (вики Attack Speed: ближний бой — до 82, shortbow — до 100)
  const as = evalA({ ...start, attack_speed: (start.attack_speed || 0) + 400 }).dmg;
  if (as <= base * (1 + TINY)) {
    out.push(bow ? tx`Attack Speed ${num(st.attack_speed)}%: пауза между выстрелами ${name} уже самая короткая.` : tx`Attack Speed ${num(st.attack_speed)}%: удары уже самые частые, больше не нужно.`);
  }
  return out;
}

/**
 * План Tuning Points под оружие игрока.
 * @param {Object} member  разобранный профиль
 * @param {Object} kit  buildKit(member, neu)
 * @returns {null | { points, fromAp, fromEnrich, spent, free, current, weapons: Array, weapon, layout, shift }}
 */
export function tuningPlan(member, kit) {
  const points = tuningPoints(member);
  if (!member || member.guest || !kit || points <= 0) return null;
  const enrich = enrichedAccessories(member);
  const current = clean(Object.fromEntries(Object.entries(tuningSlot(member.tuning)).filter(([, v]) => typeof v === 'number')));
  const spent = tuningSpent(member.tuning);
  const setup = weaponSetups(member, kit);
  if (!setup) return null;
  const { base0, cls, pick, kinds, main: recKind } = setup;

  const weapons = kinds.map(kind => {
    const { w, c } = pick[kind];
    const evalA = evaluator(kit, base0, c, kind);
    const none = evalA({});
    const g = (alloc) => { const e = evalA(alloc); return { dmg: e.dmg / none.dmg - 1, ehp: e.ehp / none.ehp - 1, e }; };
    const dKeys = DMG_KEYS[kind];
    // Масштаб способности мага неизвестен (нет в справочнике) — процент урона не показываем, раскладка та же
    const dmgKnown = kind !== 'mage' || abilityScale(w.id) != null;
    const mk = (alloc, note) => { const r = g(alloc); return { rows: rowsOf(alloc, r.e.stats, none.stats), dmgPct: dmgKnown ? r.dmg : null, ehpPct: r.ehp, note }; };

    // Больше урона: все очки в урон; что урону уже не помогает — в живучесть
    const d = greedy(evalA, {}, points, dKeys, 'dmg');
    const dAlloc = d.left ? greedy(evalA, d.alloc, d.left, HP_KEYS, 'ehp').alloc : d.alloc;
    const notes = [];
    const top = clean(d.alloc);
    if (kind === 'mage') notes.push(tx`${w.name} бьёт способностью: её урон растёт от Intelligence, а Strength и криты ей не помогают.`);
    if (top.attack_speed) {
      const hps = st => (kind === 'bow' ? bowShotsPerSecond(c.weapon.bow, st.attack_speed) : meleeHitsPerSecond(st.attack_speed));
      const after = evalA(top).stats;
      const n = top.attack_speed, pts = plural(n, 'очко', 'очка', 'очков');
      notes.push(kind === 'bow'
        ? tx`${n} ${pts} в Attack Speed — короче пауза между выстрелами: ${num(hps(none.stats), 1)} → ${num(hps(after), 1)} в секунду.`
        : tx`${n} ${pts} в Attack Speed — больше ударов в секунду: ${num(hps(none.stats), 1)} → ${num(hps(after), 1)}, если бить левой кнопкой без пауз.`);
    }
    const sc = ['strength', 'critical_damage'];
    const mainSc = sc.filter(k => top[k]).sort((a, b) => top[b] - top[a])[0];
    const otherSc = sc.find(k => k !== mainSc);
    if (kind !== 'mage' && mainSc && !top[otherSc]) {
      const s = none.stats;
      const [mine, other] = mainSc === 'strength' ? [s.strength, s.crit_damage] : [s.crit_damage, s.strength];
      notes.push(tx`${NAME[otherSc]} вместо ${NAME[mainSc]} дал бы +${pctTxt(g({ ...top, [mainSc]: 0, [otherSc]: top[mainSc] }).dmg)}: его у тебя больше (${num(other)} против ${num(mine)} ${NAME[mainSc]}), а урон растёт от их произведения, поэтому выгоднее докладывать меньший.`);
    } else if (kind !== 'mage' && mainSc) notes.push('Strength и Crit Damage растят урон через произведение, поэтому очки делятся между ними, пока они не сравняются.');
    const dmgNote = notes.join(' ');

    // Живучесть: Health или Defense — что даёт больше EHP
    const h = greedy(evalA, {}, points, HP_KEYS, 'ehp').alloc;
    const hMain = (h.health || 0) >= (h.defense || 0) ? 'health' : 'defense';
    const hOther = hMain === 'health' ? 'defense' : 'health';
    const hAltGain = g({ [hOther]: points }).ehp;
    const hpNote = tx`${NAME[hOther]} дал бы только +${pctTxt(hAltGain)} EHP: при твоих ${num(none.stats.defense)} Defense и ${num(none.stats.health)} Health очко в ${NAME[hMain]} выгоднее.`;

    // Баланс: около половины в урон и половины в живучесть. Ступень Attack Speed может требовать чуть больше половины
    // (61 очко из 120), поэтому пробуем долю урона от 40 до 60%
    const dFull = Math.max(g(dAlloc).dmg, 1e-9), hFull = Math.max(g(h).ehp, 1e-9);
    let bAlloc = null, bScore = -Infinity;
    for (let b = Math.round(points * 0.4); b <= Math.round(points * 0.6); b++) {
      const bd = greedy(evalA, {}, b, dKeys, 'dmg');
      const alloc = greedy(evalA, bd.alloc, points - b + bd.left, HP_KEYS, 'ehp').alloc;
      const r = g(alloc);
      // берём долю, где слабая сторона сильнее всего (обе примерно на половине пути), при равенстве — ближе к половине
      const score = Math.min(r.dmg / dFull, r.ehp / hFull) - Math.abs(b - points / 2) * 1e-6;
      if (score > bScore) { bScore = score; bAlloc = alloc; }
    }

    const layouts = {
      dmg: mk(dAlloc, dmgNote),
      bal: mk(bAlloc, 'Половина в урон, половина в живучесть: если урона хватает, а в Dungeons часто умираешь.'),
      hp: mk(h, hpNote),
    };
    const caps = capsFor(kind, c, evalA, {});
    // Нынешняя раскладка игрока под это оружие
    const now = spent > 0 ? g(current) : null;
    return { kind, label: KIND_LABEL[kind], id: w.id, name: w.name, recommended: kind === recKind, byClass: CLASS_KIND[cls] === kind, kit: kitText(c), layouts, caps, now: now && { dmgPct: now.dmg, ehpPct: now.ehp }, _eval: evalA, _none: none };
  });

  const main = weapons.find(x => x.recommended);
  const layout = cls === 'tank' || cls === 'healer' ? 'hp' : 'dmg';

  // Очки уже вложены: та же доля в живучесть, но лучше разложенная — заметно ли сильнее?
  let shift = null;
  if (spent > 0 && spent >= points * 0.8) {
    const evalA = main._eval;
    const hpPts = HP_KEYS.reduce((s, k) => s + (current[k] || 0), 0);
    const dPart = greedy(evalA, {}, points - hpPts, DMG_KEYS[main.kind], 'dmg');
    const better = greedy(evalA, dPart.alloc, hpPts + dPart.left, HP_KEYS, 'ehp').alloc;
    const nowE = evalA(current), betE = evalA(better);
    const dmg = betE.dmg / nowE.dmg - 1, ehpG = betE.ehp / nowE.ehp - 1;
    const dmgSure = main.kind !== 'mage' || abilityScale(main.id) != null;
    if ((dmgSure && dmg >= TUNING_SHIFT_GAIN && ehpG >= -0.01) || (ehpG >= TUNING_SHIFT_GAIN && dmg >= -0.01)) {
      const keys = [...new Set([...Object.keys(current), ...Object.keys(clean(better))])];
      shift = {
        weapon: main.name, kind: main.kind, dmgPct: dmgSure ? dmg : null, ehpPct: ehpG,
        rows: keys.map(k => ({ key: k, name: NAME[k], now: current[k] || 0, better: better[k] || 0 })).filter(r => r.now || r.better).sort((a, b) => b.better - a.better || b.now - a.now),
      };
    }
  }

  for (const x of weapons) { delete x._eval; delete x._none; }
  return {
    points, fromAp: points - enrich, ap: member.magicalPower || 0, fromEnrich: enrich, apPerPoint: TUNING_AP_PER_POINT,
    spent, free: Math.max(0, points - spent), current: Object.entries(current).map(([k, v]) => ({ key: k, name: NAME[k], points: v })),
    cls, weapon: main.kind, layout, weapons, shift,
  };
}

/** Короткая строка для шага плана: что даёт рекомендуемая раскладка */
export function tuningPlanLine(plan) {
  const w = plan?.weapons?.find(x => x.kind === plan.weapon);
  const l = w?.layouts?.[plan.layout];
  if (!l?.rows?.length) return '';
  const rows = l.rows.map(r => tx`${r.points} в ${r.name}`).join(', ');
  if (plan.layout === 'hp') return tx`${rows}: EHP примерно +${pctTxt(l.ehpPct)}`;
  return l.dmgPct == null ? tx`${rows}: урон способности ${w.name} растёт от Intelligence` : tx`${rows}: урон ${w.name} примерно +${pctTxt(l.dmgPct)}`;
}
