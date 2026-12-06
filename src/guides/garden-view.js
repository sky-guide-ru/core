// «Шаблон гайда v1» для гайда Garden: уровни и что они открывают, участки, Crop Upgrades, Visitors, Composter,
// Pests и пылесосы, Greenhouse и мутации, Garden Chips. Вещи по уровням Garden, мутации с рецептами и чипы —
// из справочника (catalog); уровень, участки, Copper, Composter, Visitors и чипы игрока — из профиля;
// цены участков и улучшений — константы NEU; правила механики сверены с вики 04.12.2026.
import fs from 'node:fs';
import { tx } from '../../i18n/msg.js';
import { num, fmtCoins, plural } from './combat/util.js';
import { card, nameOf, noMarket } from './catalog-kit.js';
import { ladderPos, howText } from './gathering-util.js';
import { CROPS, CROP_UPG_GARDEN, VACUUMS, unlockItems, notable, prettyNpc, nm } from './farming-view.js';

const n = v => Number(v || 0);
const bar = (a, b) => (b ? Math.max(0, Math.min(1, a / b)) : 0);
const priceOf = (ctx, id) => (noMarket(ctx) ? 0 : ctx.price(id) || 0);
const RARITY_NAME = { COMMON: 'Common', UNCOMMON: 'Uncommon', RARE: 'Rare', EPIC: 'Epic', LEGENDARY: 'Legendary', MYTHIC: 'Mythic', SPECIAL: 'Special' };
const RANK = Object.keys(RARITY_NAME);

const nameMemo = new WeakMap();
/** id предмета справочника по английскому названию (для таблиц вики, где вещи названы словами) */
export function idByName(cat, name) {
  if (!cat?.items) return null;
  let ix = nameMemo.get(cat);
  if (!ix) {
    ix = new Map();
    for (const c of Object.values(cat.items)) { const k = String(c.name || '').replace(/§./g, '').toLowerCase(); if (k && !ix.has(k)) ix.set(k, c.id); }
    nameMemo.set(cat, ix);
  }
  return ix.get(String(name).toLowerCase()) || null;
}

/** «В цифрах»: уровень Garden, участки, Copper, Visitors, Compost */
export function gardenStatsView(ctx, st) {
  const cd = st.g.composterData;
  return {
    type: 'stats', label: 'Garden',
    level: { value: st.gl.level, max: st.gl.max, progress: st.gl.level >= st.gl.max ? 1 : st.gl.progress, hint: st.gl.toNext ? tx`до следующего уровня ${num(st.gl.toNext)} Garden XP` : tx`максимальный уровень` },
    facts: [], rods: [],
    tiles: [
      { key: 'plots', icon: 'COMPOST', label: tx`участков открыто`, text: `${st.plots.have}/${st.plots.total}`, sub: tx`+${st.plots.have * 3} Farming Fortune` },
      { key: 'copper', icon: 'SKYBLOCK_COPPER', label: 'Copper', text: num(st.copper), sub: st.copperAll ? tx`на все Crop Upgrades нужно ещё ${num(st.copperAll)}` : tx`все Crop Upgrades куплены` },
      { key: 'visitors', icon: 'GREEN_THUMB;1', label: tx`обслужено Visitors`, text: num(st.g.visitorsServed), sub: tx`уникальных ${num(st.g.uniqueVisitors)}${st.visitorsTotal ? tx` из ${st.visitorsTotal}` : ''}` },
      { key: 'compost', icon: 'ENCHANTED_COMPOST', label: tx`Compost в Composter`, text: num(cd?.compost), sub: cd ? tx`органики ${num(cd.organic)}, топлива ${num(cd.fuel)}` : '' },
    ],
  };
}

// Что открывает уровень Garden помимо вещей (вики, The Garden): Pests, Greenhouse, улучшения Composter, группы участков
const LEVEL_EXTRA = {
  1: ['Участки первой группы'], 2: ['Composter: Speed'], 3: ['Участки второй группы'], 4: ['Composter: Multi Drop'],
  5: ['Pests и пылесосы', 'Участки третьей группы'], 6: ['Composter: Fuel Cap'], 7: ['Greenhouse и мутации', 'Участки четвёртой группы'],
};
/** Уровни Garden: опыт до уровня, новая культура, уровень Crop Upgrades, Pests и вещи справочника с этим требованием */
export function gardenLevelsView(ctx, st) {
  const cat = ctx.catalog;
  const un = cat ? unlockItems(cat, 'garden') : {};
  const exp = st.c.garden_exp || [];
  return {
    type: 'tiles', size: 'sm', show: 6,
    items: Array.from({ length: st.gl.max }, (_, i) => i + 1).map(L => {
      const crops = CROPS.filter(c => c.garden === L).map(c => c.name);
      const tier = CROP_UPG_GARDEN.indexOf(L) + 1;
      const ids = cat ? notable(cat, un[L] || []) : [];
      const ok = !st.guest && st.gl.level >= L;
      const pests = PESTS.filter(p => p[2] === L && L > 5).map(p => p[0]);
      const list = [
        ...(crops.length ? [tx`Культура: ${crops.join(', ')}`] : []),
        ...(tier ? [tx`Crop Upgrades до уровня ${tier}`] : []),
        ...(LEVEL_EXTRA[L] || []),
        ...(pests.length ? [tx`Pests: ${pests.join(', ')}`] : []),
        ...(ids.length ? [tx`Вещи: ${ids.slice(0, 3).map(id => nm(ctx, id)).join(', ')}${(un[L] || []).length > 3 ? tx` и ещё ${(un[L] || []).length - 3}` : ''}`] : []),
      ];
      return {
        key: `g${L}`, name: tx`Garden ${L}`, sub: L > 1 && exp[L - 1] ? tx`${num(exp[L - 1])} Garden XP с прошлого уровня` : tx`сразу при входе в Garden`,
        ...(st.guest ? {} : { chip: ok ? { text: tx`открыт`, tone: 'good' } : L === st.gl.level + 1 ? { text: tx`следующий`, tone: 'good' } : null, state: ok ? 'done' : L === st.gl.level + 1 ? 'next' : undefined }),
        list, items: ids,
      };
    }),
  };
}

const TIER_NAME = { beginner: 'Первая группа', intermediate: 'Вторая группа', advanced: 'Третья группа', expert: 'Четвёртая группа' };
/** Участки: четыре группы, сколько открыто у игрока и цена следующего в Compost */
export function plotsView(ctx, st) {
  const cost = x => (x ? tx`${x.amount}× ${ctx.name(x.item)}${priceOf(ctx, x.item) ? tx` (~${fmtCoins(Math.round(priceOf(ctx, x.item) * x.amount))})` : ''}` : '');
  return {
    type: 'tiles', size: 'sm',
    head: st.guest ? [] : [{ label: tx`открыто участков`, value: `${st.plots.have}/${st.plots.total}`, tone: st.plots.have >= st.plots.total ? 'good' : undefined }, { label: 'Farming Fortune', value: tx`+${st.plots.have * 3} из ${st.plots.total * 3}` }],
    items: st.plots.tiers.filter(t => t.total).map(t => {
      const known = !st.guest && st.plots.known;
      const locked = !st.guest && st.gl.level < t.garden;
      return {
        key: t.key, icon: t.costs[t.costs.length - 1]?.item || 'COMPOST', name: TIER_NAME[t.key], sub: tx`Garden ${t.garden} · ${t.total} ${plural(t.total, 'участок', 'участка', 'участков')}`,
        ...(known ? { chip: { text: `${t.have}/${t.total}`, tone: t.have >= t.total ? 'good' : 'warn' }, bar: bar(t.have, t.total), state: t.have >= t.total ? 'done' : locked ? 'off' : undefined } : {}),
        facts: [
          [tx`Цена`, tx`от ${cost(t.costs[0])} до ${cost(t.costs[t.costs.length - 1])}`],
          ...(known && t.next ? [[tx`Следующий`, cost(t.next)]] : []),
        ],
      };
    }),
  };
}

/** Crop Upgrades: уровень каждой культуры, цена следующего в Copper и нужный уровень Garden */
export function cropUpgradesView(ctx, st) {
  if (st.guest) {
    let sum = 0;
    return {
      type: 'tiles', size: 'sm', show: 9,
      items: st.upgCost.map((c, i) => { sum += c; return { key: `t${i}`, icon: 'SKYBLOCK_COPPER', name: tx`Уровень ${i + 1}`, sub: tx`Garden ${CROP_UPG_GARDEN[i] || '—'}`, value: tx`${num(c)} Copper`, facts: [[tx`Всего с первого уровня`, tx`${num(sum)} Copper`], ['Crop Fortune', tx`+${(i + 1) * 5}`]] }; }),
    };
  }
  const done = st.crops.length - st.notMax.length;
  return {
    type: 'tiles', size: 'sm', show: 6,
    head: [{ label: 'Copper', text: num(st.copper) }, { label: tx`до максимума всех культур`, value: tx`${num(st.copperAll)} Copper`, tone: st.copperAll ? undefined : 'good' }, { label: tx`на максимуме`, value: tx`${done} из ${st.crops.length}` }],
    items: [...st.crops].sort((a, b) => (a.upg >= st.maxUpg) - (b.upg >= st.maxUpg) || a.nextCopper - b.nextCopper).map(r => {
      const need = CROP_UPG_GARDEN[r.upg];
      const max = r.upg >= st.maxUpg;
      const gate = !max && need > st.gl.level;
      return {
        key: r.id, icon: r.fid || r.id, name: r.name, chip: { text: `${r.upg}/${st.maxUpg}`, tone: max ? 'good' : r.upg >= 7 ? 'warn' : 'muted' }, bar: bar(r.upg, st.maxUpg),
        state: max ? 'done' : gate ? 'off' : st.copper >= r.nextCopper ? 'next' : undefined, value: tx`+${r.upg * 5} Crop Fortune`,
        facts: max ? [] : [[tx`Следующий уровень`, tx`${num(r.nextCopper)} Copper${gate ? tx`, нужен Garden ${need}` : ''}`], [tx`До максимума`, tx`${num(r.copperLeft)} Copper`]],
      };
    }),
  };
}

// Правила Visitors (вики, Garden Visitors)
const VISITOR_RULES = [
  ['Очередь', 'В Garden одновременно стоит до 5 Visitors, улучшение Max Occupancy поднимает предел до 10. Гость ждёт, пока его не обслужат или не откажут.'],
  ['Награда', 'За просьбу дают Farming XP, Garden XP, Copper и Bits, а редкие гости — особые вещи.'],
  ['Размер просьбы', 'Чем выше уровень Garden и редкость гостя, тем больше просят: у Rare в 1,5 раза, у Legendary и выше в 3 раза больше, чем у Uncommon.'],
  ['Вехи', 'Число принятых просьб и число уникальных гостей — две отдельные вехи: они дают Garden XP, Farming XP и SkyBlock XP.'],
];
/** Visitors: кто ждёт сейчас, что просит и сколько это стоит, плюс правила */
export function visitorsView(ctx, st) {
  const cat = ctx.catalog;
  const rules = VISITOR_RULES.map(([name, text], i) => ({ key: `r${i}`, name, text }));
  const rar = st.c.visitors || {};
  const now = st.guest ? [] : st.visitors.map(v => {
    const cost = v.wants.reduce((s, w) => s + priceOf(ctx, w.id) * w.amount, 0);
    const r = rar[v.npc];
    return {
      key: v.npc, icon: v.wants[0]?.id || null, name: prettyNpc(v.npc), chip: r ? { text: RARITY_NAME[r] || r, tone: RANK.indexOf(r) >= 3 ? 'good' : 'muted' } : null,
      value: cost ? tx`~${fmtCoins(Math.round(cost))}` : null,
      list: v.wants.map(w => tx`${num(w.amount)}× ${cat ? nameOf(cat, w.id) : ctx.name(w.id)}`), items: v.wants.map(w => w.id), state: 'next',
    };
  });
  return {
    type: 'tiles', size: 'sm',
    ...(st.guest ? {} : { head: [{ label: tx`ждут сейчас`, value: String(now.length), tone: now.length ? 'good' : undefined }, { label: tx`обслужено`, value: num(st.g.visitorsServed) }, { label: tx`уникальных`, value: tx`${num(st.g.uniqueVisitors)}${st.visitorsTotal ? tx` из ${st.visitorsTotal}` : ''}` }] }),
    items: [...now, ...rules],
  };
}

const COMP_NAME = { speed: 'Composter Speed', multi_drop: 'Multi Drop', fuel_cap: 'Fuel Cap', organic_matter_cap: 'Organic Matter Cap', cost_reduction: 'Cost Reduction' };
// Что делает улучшение Composter (вики, Composter)
const COMP_TEXT = {
  speed: '+20% скорости за уровень, на максимуме Compost делается в 6 раз быстрее. Открывается с Garden 2.',
  multi_drop: '+3% шанса получить лишний Compost за уровень, на максимуме 75%. Открывается с Garden 4.',
  fuel_cap: 'Больше топлива помещается в Composter. Открывается с Garden 6.',
  organic_matter_cap: 'Больше органики помещается в Composter: без улучшений предел 40 000.',
  cost_reduction: 'Каждый Compost требует меньше органики и топлива.',
};
/** Composter: пять улучшений, уровень игрока и цена следующего */
export function composterView(ctx, st) {
  const cd = st.g.composterData;
  return {
    type: 'tiles', size: 'sm',
    head: [{ label: tx`1 Compost`, value: tx`10 минут, 4 000 органики и 2 000 топлива` }, ...(!st.guest && cd ? [{ label: tx`готово Compost`, value: num(cd.compost), tone: cd.compost ? 'good' : undefined }] : []), ...(priceOf(ctx, 'COMPOST') ? [{ label: tx`Compost на Bazaar`, value: tx`~${fmtCoins(Math.round(priceOf(ctx, 'COMPOST')))}` }] : [])],
    items: st.comp.map(r => ({
      key: r.k, icon: r.k === 'speed' ? 'SUGAR' : r.k === 'multi_drop' ? 'COMPOST' : r.k === 'fuel_cap' ? 'BIOFUEL' : r.k === 'organic_matter_cap' ? 'ENCHANTED_COMPOST' : 'SKYBLOCK_COPPER',
      name: COMP_NAME[r.k], text: COMP_TEXT[r.k],
      ...(st.guest ? { value: tx`${r.max} уровней` } : {
        chip: { text: `${r.lvl}/${r.max}`, tone: r.lvl >= r.max ? 'good' : r.lvl ? 'warn' : 'muted' }, bar: bar(r.lvl, r.max), state: r.lvl >= r.max ? 'done' : undefined,
        facts: r.next ? [[tx`Следующий уровень`, tx`${num(r.next.copper)} Copper + ${Object.entries(r.next.items || {}).map(([i, k]) => tx`${k}× ${ctx.name(i.toUpperCase())}`).join(', ')}`]] : [],
      }),
    })),
  };
}

// Pests: культура, уровень Garden, приманка для Sprayonator, редкий дроп (вики, Pests)
export const PESTS = [
  ['Fly', 'Wheat', 5, 'Dung', 'Beady Eyes'], ['Cricket', 'Carrot', 5, 'Honey Jar', 'Chirping Stereo'], ['Locust', 'Potato', 5, 'Plant Matter', 'Locust Larva'],
  ['Rat', 'Pumpkin', 5, 'Tasty Cheese', 'Rat Pet'], ['Mosquito', 'Sugar Cane', 5, 'Compost', 'Clipped Wings'], ['Earthworm', 'Melon', 6, 'Compost', 'Bookworm\'s Favorite Book'],
  ['Mite', 'Cactus', 7, 'Tasty Cheese', 'Atmospheric Filter'], ['Moth', 'Cocoa Beans', 8, 'Honey Jar', 'Wriggling Larva'], ['Slug', 'Mushroom', 9, 'Plant Matter', 'Slug Pet'],
  ['Beetle', 'Nether Wart', 10, 'Dung', 'Pesterminator I'], ['Dragonfly', 'Sunflower', 11, 'Jelly', 'Vermin Vaporizer Chip'], ['Firefly', 'Moonflower', 11, 'Jelly', 'Fire in a Bottle'],
  ['Praying Mantis', 'Wild Rose', 12, 'Jelly', 'Mantid Claw'], ['Lunar Moth', 'Sunflower, Moonflower, Wild Rose', 5, 'Moondew', 'Sunset I'], ['Field Mouse', 'любая', 5, null, 'Squeaky Toy, Squeaky Mousemat'],
];
const PEST_DROP_ID = { 'Rat Pet': 'RAT;4', 'Slug Pet': 'SLUG;4', 'Pesterminator I': 'PESTERMINATOR;1', 'Sunset I': 'SUNSET;1', 'Vermin Vaporizer Chip': 'VERMIN_VAPORIZER_GARDEN_CHIP' };
// Правила Pests (вики, Pests)
const PEST_RULES = [
  ['Когда появляются', 'С Garden 5: шанс 0,2% за каждую сломанную культуру, затем перерыв 5 минут. Pest садится на участок, где идёт фарм, или на соседний.'],
  ['Чем опасны', 'Когда в Garden 4 и больше Pests, Farming Fortune падает, сильнее всего при 8. Bonus Pest Chance спасает от штрафа и даёт больше Pests за раз.'],
  ['Как ловить', 'Pests бьются только пылесосом. За каждого дают 1 Pest: это валюта Pesthunter Phillip, она же меняется на временный Farming Fortune.'],
  ['Приманка', 'Sprayonator с нужным материалом делает своего Pest в 11 раз вероятнее остальных, а Salty Sprayonator ещё и поднимает шанс появления до трёх раз.'],
  ['Без игрока', 'Пока в Garden никого нет, появляется 1 Pest в час. Ловушки Pest Trap, Mouse Trap и Vermin Trap с приманкой ловят примерно 1 Pest за 15 минут.'],
  ['Перерыв короче', 'Pesthunter’s Necklace, Cloak, Belt и Gloves дают по -10%, Pest Vest -15%, Squeaky на Equipment по -2,5%. Меньше 2 минут 10 секунд перерыв не станет, с Finnegan — 1 минуты 10 секунд.'],
];
/** Pests: правила и лестница пылесосов */
export function pestsView(ctx, st) {
  const cat = ctx.catalog;
  const vac = ladderPos(ctx, VACUUMS);
  return {
    type: 'tiles', size: 'sm',
    items: [
      ...PEST_RULES.map(([name, text], i) => ({ key: `r${i}`, name, text })),
      {
        key: 'vac', icon: vac.have || VACUUMS[0], name: tx`Пылесосы`, text: tx`Чем старше пылесос, тем больше урон по Pests и дальше достаёт. Первый продаёт SkyMart.${!st.guest && vac.next ? ' ' + tx`Следующий: ${howText(ctx, vac.next)}.` : ''}`,
        path: VACUUMS.map((id, i) => ({ id, name: nm(ctx, id), tag: card(cat, id)?.stats?.damage ? tx`урон ${num(card(cat, id).stats.damage)}` : '', own: !st.guest && vac.best >= i ? true : undefined })),
      },
    ],
  };
}

/** Виды Pests: культура, уровень Garden, приманка, редкий дроп с ценой */
export function pestKindsView(ctx, st) {
  const cat = ctx.catalog;
  return {
    type: 'tiles', size: 'sm', show: 9,
    items: PESTS.map(([name, crop, lvl, bait, drop]) => {
      const first = drop.split(', ')[0];
      const id = PEST_DROP_ID[first] && (card(cat, PEST_DROP_ID[first]) || !cat) ? PEST_DROP_ID[first] : idByName(cat, first);
      const price = id ? priceOf(ctx, id) : 0;
      return {
        key: name, icon: id, open: id && card(cat, id) ? id : undefined, name, sub: tx`${crop} · Garden ${lvl}`, state: !st.guest && st.gl.level < lvl ? 'off' : undefined,
        facts: [[tx`Редкий дроп`, drop], ...(bait ? [[tx`Приманка`, bait]] : []), ...(price ? [[tx`Цена дропа`, tx`~${fmtCoins(Math.round(price))}`]] : [])],
      };
    }),
  };
}

// Greenhouse (вики, Greenhouse)
const GREENHOUSE_RULES = [
  ['Как открыть', 'Нужен Garden 7: Carpenter приходит как Visitor и за выполненную просьбу отдаёт Greenhouse Blueprint.'],
  ['Растёт без игрока', 'Растения в Greenhouse поливают, и они растут даже офлайн. Обычные культуры в Garden растут только пока игрок в Garden.'],
  ['Эффекты соседей', 'Каждое растение действует на четыре соседние клетки по сторонам: Harvest Boost даёт +20% урожая, Harvest Loss отнимает 20%. Wheat, Mushroom и Nether Wart усиливают урожай, Sugar Cane и Cactus режут.'],
  ['Мутации', 'Мутация вырастает сама, когда рядом стоят нужные растения на нужной почве. Собранную мутацию изучают в Crop Analyzer.'],
  ['Ethereal Vine', 'Падает с мутаций с шансом от 15% у Common до 40% у Legendary. Открывает клетки: 90 штук на весь первый Greenhouse.'],
  ['Второй и третий Greenhouse', 'Второй стоит 100 Ethereal Vine и 10 Compost Bundle, третий — 150 и 20. В них все клетки открыты сразу.'],
];
export const greenhouseView = (ctx, st) => ({
  type: 'tiles', size: 'sm',
  items: [
    ...GREENHOUSE_RULES.map(([name, text], i) => ({ key: `r${i}`, name, text })),
    ...(st.guest ? [] : Object.entries(st.g.upgrades || {}).map(([k, v]) => ({ key: `u:${k}`, icon: 'GREENHOUSE_BLUEPRINT', name: prettyNpc(String(k).toLowerCase()), chip: { text: tx`уровень ${n(v)}`, tone: 'good' }, text: tx`Твоё улучшение Greenhouse.` }))),
  ],
});

/** Мутации справочника: редкость, из чего вырастает, почва, цена. Простые сначала. */
// Схемы посадки мутаций (вики, Mutations/Layout/*, сверено 05.12.2026): сетка клеток, '' — пустая клетка,
// название мутации — куда она вырастет, остальное — что посадить рядом. Соседей можно менять местами.
const LAYOUTS = JSON.parse(fs.readFileSync(new URL('../catalog/data/mutation-layouts.json', import.meta.url), 'utf8'));
const SOIL = { 'Soul Sand': ['soul_sand', 'SOUL_SAND'], Farmland: ['farmland', 'DIRT'], Mycelium: ['mycelium', 'MYCEL'], Sand: ['sand', 'SAND'], 'End Stone': ['end_stone', 'ENDER_STONE'] };
/** Схема посадки одной мутации: клетки с id предметов, роль out (вырастет здесь) или in (посадить), почва под мутацией */
export function mutationGrid(cat, name, surface) {
  const g = LAYOUTS[name];
  if (!g) return null;
  const [soil, soilIcon] = SOIL[surface] || [];
  return {
    cols: g[0].length, ...(soil ? { soil, soilIcon, soilName: surface } : {}),
    cells: g.flat().map(c => (!c ? {} : c === 'Fire' ? { id: 'FLINT_AND_STEEL', name: 'Fire', role: 'in' } : { id: idByName(cat, c) || undefined, name: c, role: c === name ? 'out' : 'in' })),
  };
}

// Цикл роста Greenhouse (вики, Growth Cycles): 4 часа, быстрее от Growth Speed (5% за уровень, 9-й даёт 50%) и Unique Crops (2,5% за вид, до 10)
export function growthCycleHours({ speed = 0, unique = 0 } = {}) {
  return 4 / (1 + (speed >= 9 ? 0.5 : 0.05 * Math.max(0, speed)) + 0.025 * Math.min(10, Math.max(0, unique)));
}
function growTime(stages, cycle) {
  const h = stages * cycle;
  return h >= 48 ? tx`~${Math.round(h / 24 * 10) / 10} дн.` : tx`~${Math.round(h)} ч`;
}

export function mutationsView(ctx, st) {
  const cat = ctx.catalog;
  const up = st?.g?.upgrades || {};
  const cycle = growthCycleHours({ speed: n(up.GROWTH_SPEED ?? up.growth_speed) });
  if (!cat?.sources) return null;
  const rows = Object.values(cat.sources).filter(s => s.kind === 'mutation' && card(cat, s.output));
  if (!rows.length) return null;
  const outs = new Set(rows.map(s => s.output));
  const items = rows.map(s => {
    const c = card(cat, s.output);
    const price = priceOf(ctx, s.output) || n(c.npcSell);
    const fromMut = (s.inputs || []).filter(i => outs.has(i.id));
    const grid = mutationGrid(cat, String(c.name || '').replace(/§./g, ''), s.surface);
    return {
      rank: RANK.indexOf(c.rarity), deep: fromMut.length,
      tile: {
        open: s.output, key: s.output, icon: s.output, name: nameOf(cat, s.output), chip: { text: RARITY_NAME[c.rarity] || c.rarity, tone: RANK.indexOf(c.rarity) >= 3 ? 'good' : 'muted' },
        facts: [
          [(s.inputs || []).length ? tx`Растения рядом` : tx`Условие`, (s.inputs || []).length ? s.inputs.map(i => (i.plants ? tx`${i.plants}× ${nameOf(cat, i.id)} (${i.count} кл.)` : tx`${i.count}× ${nameOf(cat, i.id)}`)).join(', ') : CONDITION[s.condition] || s.condition || tx`особые условия, см. карточку`],
          [tx`Почва`, s.size ? tx`${s.surface || '—'}, место ${s.size}×${s.size}` : s.surface || '—'],
          ...(s.stages != null ? [[tx`Рост`, s.stages ? tx`${s.stages} стадий, ${growTime(s.stages, cycle)}` : tx`готова сразу`]] : []),
          ...(price ? [[tx`Цена`, tx`~${fmtCoins(Math.round(price))}`]] : []),
        ],
        ...(grid ? { grid } : fromMut.length ? { items: fromMut.map(i => i.id) } : {}),
      },
    };
  }).sort((a, b) => a.rank - b.rank || a.deep - b.deep || a.tile.name.localeCompare(b.tile.name));
  const by = r => items.filter(x => RANK[x.rank] === r).length;
  return {
    type: 'tiles', size: 'sm', show: 9,
    head: [{ label: tx`мутаций в справочнике`, value: String(items.length) }, ...['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY'].filter(by).map(r => ({ label: RARITY_NAME[r], value: String(by(r)) }))],
    items: items.map(x => x.tile),
  };
}

// Особые условия мутаций без соседей (справочник хранит их по-английски)
const CONDITION = {
  '0 adjacent crops': 'рядом нет ни одного растения',
  'Explode a Turtlellini with a Blastberry.': 'взорвать Turtlellini с помощью Blastberry',
  'All positive crop effects': 'на клетке все полезные эффекты культур сразу',
  'Grow the Jerryseed': 'вырастить Jerryseed',
};
// Эффект чипа от первого уровня Rare до двадцатого уровня Legendary (вики, Garden Chips)
const CHIP_EFFECT = {
  CROPSHOT: 'Farming Fortune: от +3 до +100.',
  VERMIN_VAPORIZER: 'Bonus Pest Chance: от +3 до +100.',
  SYNTHESIS: 'Больше Copper от Crop Analyzer: от +1% до +40%.',
  SOWLEDGE: 'Farming Wisdom: от +1 до +30.',
  MECHAMIND: 'Больше опыта инструментам культур: от +1,5% до +50%.',
  HYPERCHARGE: 'Временные бонусы Farming Fortune сильнее: от +3% до +100%.',
  EVERGREEN: 'Больше базового урожая в Greenhouse: от +2% до +60%.',
  OVERDRIVE: 'Crop Fortune культуре конкурса во время Jacob’s Contest: от +5 до +140.',
  QUICKDRAW: 'Visitors приходят быстрее, пока идёт фарм: от 1,5% до 50%.',
  RAREFINDER: 'Overbloom: от +1,5 до +50.',
};
const SHOP = { SKYMART_NPC: 'SkyMart', ANITA_NPC: 'Anita' };
const COIN = { SKYBLOCK_COPPER: 'Copper', SKYBLOCK_GOLD_MEDAL: 'Gold Medal', SKYBLOCK_SILVER_MEDAL: 'Silver Medal', SKYBLOCK_BRONZE_MEDAL: 'Bronze Medal' };
// Стоимость уровней Garden Chip в Sowdust (вики, Garden Chips): уровень 2 стоит 100 тыс., полный чип — 25 млн
const CHIP_RULES = [
  ['Как работают', 'Чип включают один раз, и он действует всегда. Меню — у Jeff в Garden, в меню Farming или по команде /chips.'],
  ['Редкость', 'Лишние чипы того же вида поднимают редкость: Epic за 5 чипов, Legendary за 21. С редкостью растёт предел уровня, максимум 20.'],
  ['Уровни', 'Уровень поднимают за Sowdust: второй стоит 100 000, двадцатый 2 650 000. Один чип до 20 уровня — 25 млн Sowdust, все десять — 250 млн.'],
];
/** Garden Chips: чипы справочника с эффектом и способом добычи, уровень игрока */
export function chipsView(ctx, st) {
  const cat = ctx.catalog;
  const chips = Object.values(cat?.items || {}).filter(c => c.kind === 'garden_chip' && !/^TUTORIAL_/.test(c.id));
  if (!chips.length) return null;
  const lvl = id => n(st.chips[id.replace(/_GARDEN_CHIP$/, '').toLowerCase()]);
  const total = chips.reduce((s, c) => s + lvl(c.id), 0);
  return {
    type: 'tiles', size: 'sm',
    ...(st.guest ? {} : { head: [{ label: tx`уровней чипов`, value: tx`${total} из ${chips.length * 20}`, tone: total ? 'good' : undefined }] }),
    items: [
      ...chips.sort((a, b) => lvl(b.id) - lvl(a.id) || a.id.localeCompare(b.id)).map(c => {
        const src = cat.sources?.[c.sources?.[0]];
        const key = c.id.replace(/_GARDEN_CHIP$/, '');
        const from = src?.kind === 'npc_shop' ? tx`${SHOP[src.by] || prettyNpc(String(src.by || '').replace(/_NPC$/, '').toLowerCase())}: ${(src.inputs || []).map(i => tx`${num(i.count)} ${COIN[i.id] || nameOf(cat, i.id)}`).join(', ')}`
          : src?.kind === 'drop' ? tx`дроп: ${prettyNpc(String(src.by || '').replace(/_CREATURE$/, '').toLowerCase())}${src.chanceText ? tx`, шанс ${src.chanceText}` : ''}`
            : src?.text || c.labels?.path?.why?.[0] || '—';
        const L = lvl(c.id);
        return {
          open: c.id, key: c.id, icon: c.id, name: nameOf(cat, c.id), text: CHIP_EFFECT[key] || String(c.abilities?.[0]?.desc || '').replace(/§./g, ''),
          ...(st.guest ? {} : { chip: { text: tx`${L}/20`, tone: L >= 20 ? 'good' : L ? 'warn' : 'muted' }, bar: bar(L, 20), state: L >= 20 ? 'done' : L ? undefined : 'off' }),
          facts: [[tx`Откуда`, from]],
        };
      }),
      ...CHIP_RULES.map(([name, text], i) => ({ key: `r${i}`, name, text })),
    ],
  };
}
