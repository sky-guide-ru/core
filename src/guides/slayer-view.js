// «Шаблон гайда v1» для гайдов Slayer: карточки вместо таблиц. Данные о вещах и дропе — из справочника
// (catalog-kit.js), механика тиров — из combat/data.js. Без справочника — только то, что можно собрать без него.
import { tx } from '../../i18n/msg.js';
import { num, fmtCoins, plural, nice } from './combat/util.js';
import { spawnedMobs, tierDrops, dropsView, levelUnlocks, dropUses, stagesView, hereByLevel, branchesOf, nameOf, card } from './catalog-kit.js';

// как называется слеер в требованиях рецептов («Requires: Zombie Slayer 5»)
export const REQ_LABEL = { zombie: 'Zombie', spider: 'Spider', wolf: 'Wolf', enderman: 'Enderman', blaze: 'Blaze', vampire: 'Vampire' };
// «ты здесь» по уровню слеера — те же пороги, что в вики
const HERE_STEPS = [2, 4, 6, 7];
const BRANCH_RU = { combat: 'Combat', dungeons: 'Dungeons', slayer: 'Slayers', mining: 'Mining', farming: 'Farming', fishing: 'Fishing', foraging: 'Foraging', hunting: 'Hunting', rift: 'Rift', misc: 'Разное' };
const GEAR_KINDS = new Set(['weapon', 'armor', 'accessory', 'equipment', 'pet']);

/** «В цифрах»: кольцо уровня, лучший тир, победы, сколько боссов до уровня */
export function statsView({ info, lvl, maxLvl, xp, xpNext, prevXp, top, kills, bosses, farm, cost, vamp }) {
  const total = Object.values(kills || {}).reduce((a, b) => a + b, 0);
  const progress = xpNext > prevXp ? Math.max(0, Math.min(1, (xp - prevXp) / (xpNext - prevXp))) : 0;
  return {
    type: 'stats', label: tx`${info.ru}-слеер`,
    level: { value: lvl, max: maxLvl, progress },
    facts: [[tx`Опыт`, xpNext ? tx`${num(xp)} / ${num(xpNext)}` : num(xp)]],
    rods: [],
    tiles: [
      { key: 'top', icon: info.icon, label: tx`лучший тир`, text: top ? tx`T${top}` : '—', sub: tx`побед всего: ${num(total)}` },
      ...(lvl < maxLvl && bosses ? [{ key: 'left', label: tx`до уровня ${lvl + 1}`, text: tx`~${num(bosses)}`, sub: tx`${plural(bosses, 'босс', 'босса', 'боссов')} T${farm}${cost ? tx` · квесты ~${vamp ? tx`${num(cost)} Motes` : fmtCoins(cost)}` : ''}` }] : []),
    ],
  };
}

/** Тиры босса карточками: HP, механика, цена квеста, опыт, требование, твои победы */
export function tiersView({ info, key, costs, bossXp, kills, top, tierLevel, lvl, vamp, hpOf }) {
  return {
    type: 'tiles', size: 'sm',
    items: info.tiers.map((t, i) => {
      const T = i + 1, k = kills?.[T] || 0, need = tierLevel?.[T];
      const locked = (need && lvl < need) || T > top + 1;
      return {
        key: `t${T}`, name: tx`T${T}`, icon: info.icon,
        chip: k ? { text: tx`побед ${num(k)}`, tone: 'good' } : T === top + 1 && !locked ? { text: 'следующий', tone: 'warn' } : locked ? { text: 'закрыт', tone: 'muted' } : null,
        state: k ? 'done' : T === top + 1 && !locked ? 'next' : locked ? 'off' : undefined,
        sub: t.mech,
        facts: [[tx`HP`, hpOf(i)], [tx`Квест`, vamp ? tx`${num(costs[i])} Motes` : fmtCoins(costs[i])], [tx`Опыт`, String(bossXp[i])], ...(need ? [[tx`Нужно`, tx`${info.ru}-слеер ${need}`]] : [])],
      };
    }),
  };
}

/** Что открывают уровни: рецепты и вещи, которые можно носить с этого уровня */
export function levelsView(ctx, { key, lvl, maxLvl, xpTable, fallback }) {
  const cat = ctx.catalog;
  const un = cat ? levelUnlocks(cat, { node: `slayer:${key}`, label: REQ_LABEL[key], fallback }) : Object.fromEntries(Object.entries(fallback).map(([L, ids]) => [L, { recipes: ids, wear: [] }]));
  const nm = id => (cat ? nameOf(cat, id) : nice(ctx, id));
  const items = [];
  for (let L = 1; L <= maxLvl; L++) {
    const u = un[L] || { recipes: [], wear: [] };
    const got = L <= lvl;
    const facts = [];
    if (u.recipes.length) facts.push([tx`Рецепты`, u.recipes.map(nm).join(', ')]);
    if (u.wear.length) facts.push([tx`Носить`, u.wear.map(nm).join(', ')]);
    items.push({
      key: `l${L}`, name: tx`Уровень ${L}`, state: got ? 'done' : L === lvl + 1 ? 'next' : undefined,
      chip: got ? { text: '✓', tone: 'good' } : L === lvl + 1 ? { text: 'следующий', tone: 'warn' } : null,
      value: xpTable[L - 1] != null ? tx`${num(xpTable[L - 1])} опыта` : null,
      facts: facts.length ? facts : [[tx`Открывает`, 'постоянные статы']],
      items: [...u.recipes, ...u.wear].filter(id => !cat || GEAR_KINDS.has(card(cat, id)?.kind) || card(cat, id)).slice(0, 8),
    });
  }
  return { view: { type: 'tiles', items, size: 'sm' }, unlocks: un };
}

/** Дроп босса всех тиров одной таблицей: с какого тира, шанс, цена, RNG Meter */
export function bossDrops(ctx, key, rng, lvl = 0) {
  const cat = ctx.catalog;
  if (!cat) return null;
  const mobs = spawnedMobs(cat, `slayer_boss:${key}:`);
  if (!mobs.length) return null;
  const rows = tierDrops(cat, mobs);
  const top = mobs[mobs.length - 1].mob;
  // «Zombie Slayer 7» — дроп падает только с этого уровня; у вошедшего игрока ✓ или ✕
  const reqOk = ctx.m?.guest ? null : r => { const n = Number(new RegExp(`${REQ_LABEL[key]} Slayer (\\d+)`).exec(r)?.[1]); return Number.isFinite(n) ? lvl >= n : undefined; };
  return { mobs, rows, view: { ...dropsView(ctx, rows, { rng, mobLink: top, reqOk }), slayer: true } };
}

/** Путь по этапам: вещи этого слеера (за уровни, из дропа и из его материалов) от Начала до Endgame */
export function slayerStages(ctx, { key, lvl, unlocks, dropIds }) {
  const cat = ctx.catalog;
  if (!cat) return null;
  const ids = new Set(Object.values(unlocks).flatMap(u => [...u.recipes, ...u.wear]));
  for (const id of dropIds) ids.add(id);
  for (const u of dropUses(cat, dropIds)) ids.add(u.id);
  const here = lvl > 0 ? hereByLevel(lvl, HERE_STEPS) : null;
  return stagesView(ctx, [...ids], { here, hereLabel: here ? tx`${REQ_LABEL[key]} Slayer ${lvl}` : '' });
}

/** Куда идёт дроп в другие ветки: снаряжение Dungeons, Combat и т. д. из материалов босса */
export function crossView(ctx, { dropIds }) {
  const cat = ctx.catalog;
  if (!cat) return null;
  const byBranch = new Map();
  for (const u of dropUses(cat, dropIds)) {
    for (const b of branchesOf(cat, u.id)) if (b !== 'slayer' && b !== 'combat') (byBranch.get(b) || byBranch.set(b, []).get(b)).push(u);
  }
  if (!byBranch.size) return null;
  const items = [...byBranch].sort((a, b) => b[1].length - a[1].length).map(([b, list]) => ({
    key: b, name: BRANCH_RU[b] || b, chip: { text: tx`${list.length} ${plural(list.length, 'вещь', 'вещи', 'вещей')}`, tone: 'muted' },
    text: list.slice(0, 6).map(u => tx`${nameOf(cat, u.id)} ← ${nameOf(cat, u.via)}`).join('; '),
    items: list.slice(0, 8).map(u => u.id),
  }));
  return { type: 'tiles', items };
}
