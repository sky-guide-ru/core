// Цели-тиры лестниц снаряжения (`catalog/gear.js (GEAR_LADDERS)`): каждый тир — цель «получить вещь», порядок тиров — рёбра.
// Условия тира (`req`) переводятся в условия графа. Лестницы старого движка не сверялись с вики в этом PR, поэтому checked: null.
import { GEAR_LADDERS as LADDERS, isClassWeapon, isPair, isPieces, tierGoalItem } from '../catalog/gear.js';
import { englishName } from '../names.js';
import { needsFromItem, ITEMS_CHECKED } from './derive.js';
import { tx, ru } from '../../i18n/msg.js';
import { stepStage, conditionStage, laterStage, getCatalog } from './catalog-link.js';
import { CLASS_GEAR_FACTS } from '../catalog/armor.js';

const BRANCH = id => /^dungeon-/.test(id) ? 'dungeons' : /slayer/.test(id) ? 'slayers' : /^kuudra/.test(id) ? 'kuudra' : /^mining/.test(id) ? 'mining' : /^farming/.test(id) ? 'farming' : /^fishing/.test(id) ? 'fishing' : /^foraging/.test(id) ? 'foraging' : 'combat';
const SKIP = new Set();
const STAGES = ['early', 'mid', 'late', 'endgame'];
const KUUDRA_TIER = { '': 'basic', HOT_: 'hot', BURNING_: 'burning', FIERY_: 'fiery', INFERNAL_: 'infernal' };
const tierItems = (l, t) => t.ids || (t.set ? ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'].map(x => `${t.set}_${x}`) : l.kind === 'kuudra-armor' ? l.families.map(f => `${t.prefix || ''}${f}_CHESTPLATE`) : []);
const SLOTS = ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'];
// ступень — сет (нужны все вещи): set в данных, части разных мобов (Slug Boots, Moogma Leggings…) или пара кинжалов
const isSet = t => !!t.set || isPieces(t) || isPair(t);
const BY = 'Claude, 12.12.2026 (тиры лестниц снаряжения; на согласование)';

const needsOf = req => {
  if (!req) return [];
  const out = [];
  if (req.floor != null) out.push(`floor:F${req.floor}`);
  if (req.masterFloor != null) out.push(`floor:M${req.masterFloor}`);
  if (req.hotm != null) out.push(`hotm:${req.hotm}`);
  if (req.skill) out.push(`skill:${req.skill}:${req.level}`);
  if (req.slayer) {
    const s = `slayer:${req.slayer}:${req.level}`;
    out.push(req.orFloor != null ? { any: [s, `floor:F${req.orFloor}`] } : s);
  }
  return out;
};

/** @returns {{ milestones: object, requires: object[], opens: object[] }} */
export function ladderGoals() {
  const milestones = {}, requires = [], opens = [];
  for (const l of LADDERS.ladders) {
    if (SKIP.has(l.id)) continue;
    if (isClassWeapon(l)) { weaponGoals(l, milestones, requires, opens); continue; }
    let prev = null, prevStage = null;
    l.tiers.forEach((t, i) => {
      const first = tierGoalItem(l, t);
      // этап — из справочника (путь добычи вещей ступени; у брони Kuudra — не раньше этапа тира Kuudra), а не по месту ступени в лестнице;
      // без данных справочника — по месту; ступень не раньше предыдущей
      const stageOf = () => {
        let st = stepStage(tierItems(l, t), prevStage, STAGES[Math.min(STAGES.length - 1, Math.floor((i / Math.max(1, l.tiers.length)) * STAGES.length))]);
        if (l.kind === 'kuudra-armor') st = laterStage(st, conditionStage(`kuudra:${KUUDRA_TIER[t.prefix || '']}`));
        return (prevStage = st);
      };
      const id = `item:${first}`; // ступень = вещь справочника (у Kuudra — часть первого семейства с префиксом тира)
      milestones[id] = {
        title: t.name, titleEn: t.name, branch: BRANCH(l.id),
        stage: stageOf(),
        check: { ladderTier: [l.id, i] }, note: t.note, ladder: l.id,
        item: first || undefined,
        items: t.ids || (t.set ? ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'].map(x => `${t.set}_${x}`) : []),
        ...(isSet(t) ? { set: true } : {}),
        ...(isSet(t) && t.altSets?.length ? { altItems: t.altSets.map(x => SLOTS.map(sl => `${x}_${sl}`)) } : {}), // другие сеты той же ступени (Unstable и Young Dragon)
        // броня Kuudra: сет — все четыре части, а какого семейства — решает класс игрока (advisor kuudraDeal, feasible.js setsOf)
        ...(l.kind === 'kuudra-armor' ? (([own, ...rest]) => ({ set: true, byClass: true, items: own, altItems: rest }))(l.families.map(f => SLOTS.map(sl => `${t.prefix || ''}${f}_${sl}`))) : {}),
      };
      // условия вещей тира из данных игры (для набора брони — по его частям)
      const items = t.ids || (t.set ? ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'].map(x => `${t.set}_${x}`) : []);
      const data = items.map(needsFromItem).filter(Boolean).map(n => n.filter(c => !c.startsWith('collection:')));
      const dataSet = new Set(data.flat());
      const mine = needsOf(t.req);
      const flat = mine.flatMap(n => (typeof n === 'string' ? [n] : n.any));
      const src = tx`core catalog/gear.js (GEAR_LADDERS), лестница ${l.id}, тир ${i + 1}`;
      if (!mine.length && dataSet.size) {
        requires.push({ to: id, needs: [...dataSet], src: `Hypixel resources items (${items[0]}), снимок ${ITEMS_CHECKED}`, checked: ITEMS_CHECKED, derived: true });
      } else if (mine.length && flat.every(c => dataSet.has(c))) {
        requires.push({ to: id, needs: mine, src: `${src}; совпадает с Hypixel resources items, снимок ${ITEMS_CHECKED}`, checked: ITEMS_CHECKED });
      } else if (mine.length) {
        requires.push({ to: id, needs: mine, src, checked: null, note: tx`условие из лестницы старого движка${dataSet.size ? tx`; данные игры дают: ${[...dataSet].join(', ')}` : '; в данных игры у вещи условия нет (вещь падает из этажа/босса — сверить с вики)'}` });
      }
      opens.push(prev
        ? { from: prev, to: id, why: tx`следующий тир: ${t.name}`.slice(0, 100), by: BY }
        : { from: 'island:hub', to: id, why: tx`доступно с нуля: лестница «${l.titleRu}»`.slice(0, 100), by: BY, optionalStart: true });
      prev = id;
    });
  }
  classGoals(milestones, requires, opens);
  return { milestones, requires, opens };
}

/** Оружие классов для Dungeons: каждая вещь ступени, которую советуем (ids), — своя цель, и у каждой свои условия — из требований вещи
 * (этаж, слеер, а внутри Dungeons и Catacombs): Juju Shortbow открывает Enderman Slayer 5, Mosquito Shortbow той же ступени — Spider Slayer 7.
 * Одна вещь бывает в нескольких лестницах (Terminator — вершина у лучника и у берсерка): классы складываются, а взятой она считается по
 * любой из них. Что показать игроку, решает plan/view.js по его пути (advisor weaponSkips). */
function weaponGoals(l, milestones, requires, opens) {
  let prev = null, prevStage = null;
  l.tiers.forEach((t, i) => {
    const check = { ladderTier: [l.id, i] }, classes = t.classes || l.classes;
    let next = prevStage;
    t.ids.forEach((item, k) => {
      const id = `item:${item}`, had = milestones[id], name = k ? String(getCatalog()?.items?.[item]?.name || englishName(item)).replace(/§./g, '') : t.name;
      const stage = stepStage([item], prevStage, STAGES[Math.min(STAGES.length - 1, Math.floor((i / l.tiers.length) * STAGES.length))]);
      if (!k) next = stage;
      if (had) {
        had.classes = [...new Set([...had.classes, ...classes])];
        had.check = { any: [...(had.check.any || [had.check]), check] };
      } else {
        milestones[id] = { title: name, titleEn: name, branch: BRANCH(l.id), stage, check, note: t.notes?.[item] || t.note, ladder: l.id, item, items: [item], classes, classWeapon: true };
        const needs = needsFromItem(item, { dungeon: true }) || [];
        if (needs.length) requires.push({ to: id, needs, src: `Hypixel resources items (${item}), снимок ${ITEMS_CHECKED}`, checked: ITEMS_CHECKED, derived: true });
      }
      if (prev !== id) opens.push(prev
        ? { from: prev, to: id, why: tx`следующий тир: ${name}`.slice(0, 100), by: BY }
        : { from: 'island:hub', to: id, why: tx`доступно с нуля: лестница «${l.titleRu}»`.slice(0, 100), by: BY, optionalStart: true });
    });
    // вершины разных классов (Dark Claymore у берсерка, Astraea у танка) растут из одной ступени — после Bouquet of Lies, а не друг за другом
    if (!t.classes) { prev = `item:${t.ids[0]}`; prevStage = next; }
  });
}

/** Броня для данжей по классу (справочник armor-facts.json → classes; вики Tutorial: <класс> Guide). Ступени лестниц помечены классами,
 * которым они по пути (`classes`): Shadow Assassin и Necron's — лучнику, Berserk и Healer; Strong Dragon — Berserk и Healer; Superior
 * Dragon — ни одному (только игроку без класса). Сет класса без своей ступени — отдельная цель (`classOnly`): лучнику Unstable Dragon
 * (а не «Strong / Unstable / Young» с ценой Strong), магу Wise Dragon и Storm's, танку Old Dragon, Necromancer Lord и Goldor's.
 * Что показать игроку, решает plan/view.js по его классу; взят ли сет — state.js (`classSet`, путь класса из advisor classLadder) */
function classGoals(milestones, requires, opens) {
  const dl = LADDERS.ladders.find(l => l.id === 'dungeon-armor');
  if (!dl) return;
  for (const [cls, c] of Object.entries(CLASS_GEAR_FACTS)) {
    let prev = null;
    const before = new Map(); // нагрудник сета пути → цель перед ним (откуда открывается сет наравне)
    const goal = (chest, name, where, from) => {
      const set = chest.replace(/_CHESTPLATE$/, ''), id = `item:${set}_HELMET`;
      // у сета уже есть своя ступень (основной сет ступени или сет другого класса) — помечаем её классом
      if (milestones[id]) { if (!(milestones[id].classes ||= []).includes(cls)) milestones[id].classes.push(cls); return id; }
      const items = SLOTS.map(x => `${set}_${x}`);
      if (getCatalog()?.items && !items.every(x => getCatalog().items[x])) return null; // цель-вещь — только из справочника
      milestones[id] = {
        title: name, titleEn: name, branch: BRANCH(dl.id), stage: stepStage(items, null, 'mid'),
        check: { classSet: set }, note: ru`Броня для твоего класса, ${where}`, ladder: dl.id, item: `${set}_HELMET`, items, set: true, classes: [cls], classOnly: true,
      };
      const needs = [...new Set(items.map(needsFromItem).filter(Boolean).flatMap(n => n.filter(x => !x.startsWith('collection:'))))];
      if (needs.length) requires.push({ to: id, needs, src: `Hypixel resources items (${items[0]}), снимок ${ITEMS_CHECKED}`, checked: ITEMS_CHECKED, derived: true });
      opens.push(from
        ? { from, to: id, why: tx`следующий тир: ${name}`.slice(0, 100), by: BY }
        : { from: 'island:hub', to: id, why: tx`доступно с нуля: лестница «${dl.titleRu}»`.slice(0, 100), by: BY, optionalStart: true });
      return id;
    };
    for (const [chest, name, where] of c.armor) {
      before.set(chest, prev);
      prev = goal(chest, name, where, prev) || prev;
    }
    // сеты, которые вики советует классу наравне с сетом пути (armorAlt: танку Holy Dragon вместо Old Dragon, лекарю на пути живучести
    // Superior Dragon и Necromancer Lord) — тоже цели класса. На ступени «Путь» показывает один сет — тот, что выбрал советчик
    // (advisor armorSkips по tierPick), остальные прячет
    for (const [chest, name, where, host] of c.armorAlt || []) goal(chest, name, where, before.get(host) || null);
  }
  // ступень лестницы данжей не по пути ни одного класса (Superior Dragon) — только игроку без класса
  for (const t of dl.tiers) { const k = `item:${t.set}_HELMET`; if (t.set && milestones[k] && !milestones[k].classes) milestones[k].classes = []; }
}
