// «Шаблон гайда v1» для гайда The Forge: слоты и ускорение, все рецепты кузницы по группам, путь по этапам.
// Рецепты, время, требования и этапы — из справочника (catalog, источники kind: 'forge'); своё — из профиля
// (HotM, перк Quick Forge, вещи). Механика (слоты, ускорение, Fred) — вики The Forge, сверено 05.12.2026.
import { tx } from '../../i18n/msg.js';
import { num, fmtCoins } from './combat/util.js';
import { activeNodes, disabledNodes } from './trees/index.js';
import { card, nameOf, stagesView, hereByLevel } from './catalog-kit.js';
import { hotmOf, forgeSlots, quickForgeOf, hotmReq, FORGE_SLOTS_MAX } from '../market/forge.js';

const bar = (a, b) => (b ? Math.max(0, Math.min(1, a / b)) : 0);
const FORGING = new Set(['BEJEWELED_HANDLE', 'DRILL_ENGINE', 'FUEL_TANK', 'GEMSTONE_MIXTURE', 'GLACITE_AMALGAMATION', 'GOLDEN_PLATE', 'MITHRIL_PLATE', 'TUNGSTEN_PLATE', 'UMBER_PLATE', 'PERFECT_PLATE']);
const PART = /DRILL_ENGINE$|FUEL_TANK$|^GOBLIN_OMELETTE/;

/** Группы рецептов, как в меню кузницы и на вики */
export const FORGE_GROUPS = [
  { key: 'refine', title: 'Refining: переработка руды', note: 'Refined-металлы идут почти во все остальные рецепты. Время указано с учётом твоего Quick Forge.' },
  { key: 'forging', title: 'Forging: детали для снаряжения', note: 'Пластины, смеси и моторы — заготовки для буров, брони и деталей.' },
  { key: 'tools', title: 'Буры и инструменты', note: 'Бур улучшается в кузнице из предыдущего и сохраняет reforge, чары и детали.' },
  { key: 'parts', title: 'Детали бура', note: 'Двигатель, топливный бак и модуль ставит и снимает Jotraeline Greatforge в кузнице.' },
  { key: 'gear', title: 'Броня, Equipment и аксессуары', note: 'Улучшение аксессуара в кузнице снимает с него Enrichment и Recombobulator 3000.' },
  { key: 'stones', title: 'Reforge Stones', note: 'Камни для reforges у Malik. Какой reforge что даёт — в гайде Reforges.' },
  { key: 'gems', title: 'Perfect Gemstones', note: 'Perfect куётся из пяти Flawless и кристалла из Crystal Hollows.' },
  { key: 'pets', title: 'Питомцы', note: 'Питомцы из кузницы и предмет для питомца.' },
  { key: 'other', title: 'Остальное', note: 'Свитки перемещения, ключи, маяки и расходники.' },
];

export function forgeGroup(c) {
  const id = c?.id || '';
  if (id.startsWith('REFINED_')) return 'refine';
  if (FORGING.has(id)) return 'forging';
  if (PART.test(id)) return 'parts';
  if (c?.kind === 'gemstone') return 'gems';
  if (c?.kind === 'pet' || c?.kind === 'pet_item') return 'pets';
  if (c?.kind === 'reforge_stone') return 'stones';
  if (c?.kind === 'tool' || c?.kind === 'deployable') return 'tools';
  if (c?.kind === 'armor' || c?.kind === 'equipment' || c?.kind === 'accessory') return 'gear';
  return 'other';
}

/** Время ковки словами: 30 с, 45 мин, 6 ч, 1 д 6 ч */
export function durText(sec) {
  const s = Math.round(sec);
  if (s < 60) return tx`${s} с`;
  if (s < 3600) return tx`${Math.round(s / 60)} мин`;
  const h = Math.round(s / 360) / 10;
  if (h < 24) return tx`${String(h).replace('.', ',')} ч`;
  const d = Math.floor(h / 24), r = Math.round(h - d * 24);
  return r ? tx`${d} д ${r} ч` : tx`${d} д`;
}

/** Все рецепты кузницы из справочника: { id, group, hotm, extra (коллекция), duration, inputs, coins } */
export function forgeRecipes(cat) {
  if (!cat?.sources) return [];
  return Object.values(cat.sources).filter(s => s.kind === 'forge' && card(cat, s.output)).map(s => {
    const req = String(s.req || '').replace(/^Requires:\s*/, '');
    const extra = req.split('&').map(x => x.trim()).filter(x => x && !/^HotM \d+$/.test(x));
    return { id: s.output, group: forgeGroup(card(cat, s.output)), hotm: Math.max(2, hotmReq(s.req) || 0), extra, duration: s.duration || 0, inputs: s.inputs || [], coins: s.coins || 0, count: s.count || 1 };
  }).sort((a, b) => a.hotm - b.hotm || a.duration - b.duration || nameOf(cat, a.id).localeCompare(nameOf(cat, b.id)));
}

export function forgeState(m, ctx) {
  const guest = !!m.guest;
  const hotm = guest ? 0 : hotmOf(m);
  const recipes = forgeRecipes(ctx.catalog);
  return {
    guest, hotm, recipes,
    slots: guest ? 0 : hotm >= 2 ? forgeSlots(m) : 0,
    qf: guest ? 0 : quickForgeOf(m),
    qfOff: !guest && disabledNodes(m?.mining?.nodes).includes('quick_forge'),
    qfLevel: guest ? 0 : activeNodes(m?.mining?.nodes).quick_forge || 0,
    open: recipes.filter(r => hotm >= r.hotm).length,
    own: id => !guest && !!ctx.has?.(id.split(';')[0]),
  };
}

const pct = v => String(Math.round(v * 1000) / 10).replace('.', ',');

export function forgeStatsView(ctx, st) {
  return {
    type: 'stats', label: 'Heart of the Mountain',
    level: { value: st.hotm, max: 10, progress: bar(st.hotm, 10), hint: tx`кузница открывается с HotM 2, последние рецепты — на HotM 10` },
    facts: [], rods: [],
    tiles: [
      { key: 'slots', icon: 'FURNACE', label: tx`Слоты кузницы`, text: tx`${st.slots} из ${FORGE_SLOTS_MAX}`, sub: tx`+1 за каждый тир HotM до седьмого` },
      { key: 'qf', icon: 'DRILL_ENGINE', label: 'Quick Forge', text: st.qf ? tx`−${pct(st.qf)}%` : st.qfOff ? tx`выключен` : tx`не взят`, sub: st.qf ? tx`уровень перка ${st.qfLevel} из 20` : tx`перк HotM, до −30% времени` },
      { key: 'open', icon: 'REFINED_MITHRIL', label: tx`Рецептов открыто`, text: tx`${st.open} из ${st.recipes.length}`, sub: tx`по уровню HotM` },
    ],
  };
}

/** Слоты и всё, что ускоряет ковку (вики The Forge) */
export function speedView(ctx, st) {
  const g = st.guest;
  return {
    type: 'tiles', size: 'sm',
    items: [
      { key: 'slots', icon: 'FURNACE', name: tx`Слоты`, value: g ? tx`от 2 до ${FORGE_SLOTS_MAX}` : tx`${st.slots} из ${FORGE_SLOTS_MAX}`, ...(g ? {} : { bar: bar(st.slots, FORGE_SLOTS_MAX), state: st.slots >= FORGE_SLOTS_MAX ? 'done' : undefined }), text: tx`Два слота на HotM 2, дальше по одному за каждый тир до HotM 7.` },
      { key: 'qf', icon: 'DRILL_ENGINE', name: 'Quick Forge', value: g || !st.qf ? tx`до −30%` : tx`−${pct(st.qf)}%`, ...(g ? {} : { bar: bar(st.qfLevel, 20), state: st.qfLevel >= 20 ? 'done' : undefined }), text: tx`Перк HotM 3: −10,5% времени на первом уровне и −30% на двадцатом. Действует и на то, что уже лежит в слотах.` },
      { key: 'cole', icon: 'DIAMOND_PICKAXE', name: 'Molten Forge', value: tx`−25%`, text: tx`Перк мэра Cole. Считается для ковки, начатой после начала его срока, и складывается с Quick Forge.` },
      { key: 'kinetic', icon: 'GEMSTONE_GAUNTLET', open: 'GEMSTONE_GAUNTLET', name: 'Gemstone Gauntlet', value: tx`−0,5 с за убийство`, text: tx`Способность Kinetic: каждое убийство на Mining-островах снимает по 0,5 с за каждый Perfect Gemstone в перчатке.` },
      { key: 'fred', icon: 'ABIPHONE_X_PLUS', name: 'Fred', value: tx`кузница по Abiphone`, text: tx`Контакт Fred открывает кузницу с любого острова. Маленькая кузница есть и в Crystal Hollows.` },
      { key: 'rules', icon: 'BARRIER', name: tx`Отменить нельзя`, value: tx`ковка идёт без тебя`, text: tx`Запущенный рецепт не отменить. Время идёт в реальном времени, даже когда ты не в игре.` },
    ],
  };
}

/** Плитки рецептов одной группы: время с Quick Forge игрока, что нужно, открыт ли по HotM */
export function recipesView(ctx, st, group) {
  const cat = ctx.catalog;
  const list = st.recipes.filter(r => r.group === group);
  if (!list.length) return null;
  const items = list.map(r => {
    const c = card(cat, r.id);
    const open = !st.guest && st.hotm >= r.hotm;
    const have = st.own(r.id);
    const cost = [...r.inputs.map(i => tx`${num(i.count)}× ${nameOf(cat, i.id)}`), ...(r.coins ? [tx`${fmtCoins(r.coins)} монет`] : [])].join(' + ');
    const uses = (c?.labels?.unlocks || []).map(x => x.replace(/^item:/, '')).filter(id => card(cat, id)).slice(0, 3).map(id => nameOf(cat, id));
    return {
      open: r.id, key: r.id, icon: r.id, name: nameOf(cat, r.id).replace(/^\[Lvl \{LVL\}\] /, ''),
      sub: [tx`HotM ${r.hotm}`, ...r.extra].join(' · '),
      value: durText(r.duration * (1 - st.qf)),
      ...(have ? { chip: { text: tx`есть`, tone: 'good' }, state: 'done' } : st.guest ? {} : open ? { chip: { text: tx`открыт`, tone: 'good' } } : { chip: { text: tx`нужен HotM ${r.hotm}`, tone: 'bad' }, state: 'off' }),
      facts: [[tx`Нужно`, cost], ...(uses.length ? [[tx`Идёт в`, uses.join(', ')]] : [])],
    };
  });
  return { type: 'tiles', size: 'sm', show: 6, items };
}

/** Путь по этапам: всё, что делает кузница и что носят или держат в руках */
export function forgeStages(ctx, st) {
  if (!ctx.catalog?.items) return null;
  const here = st.guest ? null : hereByLevel(st.hotm, [1, 4, 6, 10]);
  return stagesView(ctx, st.recipes.map(r => r.id), { here, hereLabel: tx`ты здесь · HotM ${st.hotm}`, kinds: ['tool', 'armor', 'equipment', 'accessory', 'pet', 'deployable'] });
}
