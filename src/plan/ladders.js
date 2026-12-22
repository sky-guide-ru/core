// Цели-тиры лестниц снаряжения (`catalog/gear.js (GEAR_LADDERS)`): каждый тир — цель «получить вещь», порядок тиров — рёбра.
// Условия тира (`req`) переводятся в условия графа. Лестницы старого движка не сверялись с вики в этом PR, поэтому checked: null.
import { GEAR_LADDERS as LADDERS } from '../catalog/gear.js';
import { needsFromItem, ITEMS_CHECKED } from './derive.js';
import { tx } from '../../i18n/msg.js';
import { stepStage, conditionStage, laterStage, getCatalog } from './catalog-link.js';

const BRANCH = id => /^dungeon-/.test(id) ? 'dungeons' : /slayer/.test(id) ? 'slayers' : /^kuudra/.test(id) ? 'kuudra' : /^mining/.test(id) ? 'mining' : /^farming/.test(id) ? 'farming' : /^fishing/.test(id) ? 'fishing' : 'combat';
const SKIP = new Set();
const STAGES = ['early', 'mid', 'late', 'endgame'];
const KUUDRA_TIER = { '': 'basic', HOT_: 'hot', BURNING_: 'burning', FIERY_: 'fiery', INFERNAL_: 'infernal' };
const tierItems = (l, t) => t.ids || (t.set ? ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'].map(x => `${t.set}_${x}`) : l.kind === 'kuudra-armor' ? l.families.map(f => `${t.prefix || ''}${f}_CHESTPLATE`) : []);
// вещи, которые есть и в лестницах вне Dungeons (Superior Dragon Armor — вершина первой брони): условие Catacombs у них только для данжей, шаг его не требует
const OUTSIDE_DUNGEONS = new Set(LADDERS.ladders.filter(l => BRANCH(l.id) !== 'dungeons').flatMap(l => l.tiers.flatMap(t => tierItems(l, t))));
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
    let prev = null, prevStage = null;
    l.tiers.forEach((t, i) => {
      const first = (t.ids || [])[0] || (t.set ? `${t.set}_HELMET` : null) || (l.kind === 'kuudra-armor' ? `${t.prefix}${l.families[0]}_CHESTPLATE` : null);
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
      };
      // условия вещей тира из данных игры (для набора брони — по его частям)
      const items = t.ids || (t.set ? ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'].map(x => `${t.set}_${x}`) : []);
      const data = items.map(needsFromItem).filter(Boolean).map(n => n.filter(c => !c.startsWith('collection:')));
      // оружие и броня для Dungeons: условие Catacombs из справочника (dungeonRequires действует только в данжах — для лестницы данжей это и есть условие;
      // кроме вещей, которые носят и вне данжей)
      if (BRANCH(l.id) === 'dungeons') for (const x of items.filter(x => !OUTSIDE_DUNGEONS.has(x))) for (const r of getCatalog()?.items?.[x]?.dungeonRequires || []) if (/^catacombs:\d+$/.test(r.node)) data.push([r.node]);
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
  return { milestones, requires, opens };
}
