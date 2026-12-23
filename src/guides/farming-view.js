// «Шаблон гайда v1» для гайдов Farming и Garden: общий разбор профиля (farmState) и блоки Farming —
// Farming Fortune по источникам, культуры и инструменты, броня, уровни, Jacob и Anita, деньги с культур.
// Вещи, требования, этапы и цены — из справочника (catalog), своё — из профиля (Garden, Jacob, инвентарь),
// механика (сколько даёт каждый источник) сверена с вики 04.12.2026. Блоки Garden — garden-view.js.
import { tx } from '../../i18n/msg.js';
import { num, fmtCoins } from './combat/util.js';
import { card, nameOf, noMarket, stagesView, hereByLevel, catIndex } from './catalog-kit.js';
import { ladderPos, howText, constants } from './gathering-util.js';
import { cropFortunes, CROP_UPG_MAX } from '../market/crop-fortune.js';
import { cropProfits } from '../market/crops.js';
import { npcOnlyCtx } from '../market/methods.js';
import { gardenLevel, GARDEN_EXP_FALLBACK, GARDEN_PLOTS } from '../parse/extras-view.js';

// Культура: id в API Garden, ключ вех (crop_milestones в NEU), id для расчёта Fortune и денег, уровень Garden (вики), инструменты
export const CROPS = [
  { id: 'WHEAT', name: 'Wheat', ms: 'WHEAT', garden: 1, tools: ['THEORETICAL_HOE_WHEAT_1', 'THEORETICAL_HOE_WHEAT_2', 'THEORETICAL_HOE_WHEAT_3'] },
  { id: 'CARROT_ITEM', name: 'Carrot', ms: 'CARROT', garden: 2, tools: ['THEORETICAL_HOE_CARROT_1', 'THEORETICAL_HOE_CARROT_2', 'THEORETICAL_HOE_CARROT_3'] },
  { id: 'POTATO_ITEM', name: 'Potato', ms: 'POTATO', garden: 3, tools: ['THEORETICAL_HOE_POTATO_1', 'THEORETICAL_HOE_POTATO_2', 'THEORETICAL_HOE_POTATO_3'] },
  { id: 'PUMPKIN', name: 'Pumpkin', ms: 'PUMPKIN', garden: 4, tools: ['PUMPKIN_DICER', 'PUMPKIN_DICER_2', 'PUMPKIN_DICER_3'] },
  { id: 'SUGAR_CANE', name: 'Sugar Cane', ms: 'SUGAR_CANE', garden: 5, tools: ['THEORETICAL_HOE_CANE_1', 'THEORETICAL_HOE_CANE_2', 'THEORETICAL_HOE_CANE_3'] },
  { id: 'MELON', name: 'Melon', ms: 'MELON', garden: 6, tools: ['MELON_DICER', 'MELON_DICER_2', 'MELON_DICER_3'] },
  { id: 'CACTUS', name: 'Cactus', ms: 'CACTUS', garden: 7, tools: ['CACTUS_KNIFE', 'CACTUS_KNIFE_2', 'CACTUS_KNIFE_3'] },
  { id: 'INK_SACK:3', name: 'Cocoa Beans', ms: 'COCOA_BEANS', garden: 8, tools: ['COCO_CHOPPER', 'COCO_CHOPPER_2', 'COCO_CHOPPER_3'] },
  { id: 'MUSHROOM_COLLECTION', fid: 'RED_MUSHROOM', name: 'Mushroom', ms: 'MUSHROOM', garden: 9, tools: ['FUNGI_CUTTER', 'FUNGI_CUTTER_2', 'FUNGI_CUTTER_3'] },
  { id: 'NETHER_STALK', name: 'Nether Wart', ms: 'NETHER_WART', garden: 10, tools: ['THEORETICAL_HOE_WARTS_1', 'THEORETICAL_HOE_WARTS_2', 'THEORETICAL_HOE_WARTS_3'] },
  { id: 'DOUBLE_PLANT', name: 'Sunflower', ms: 'SUNFLOWER', garden: 11, tools: ['THEORETICAL_HOE_SUNFLOWER_1', 'THEORETICAL_HOE_SUNFLOWER_2', 'THEORETICAL_HOE_SUNFLOWER_3'] },
  { id: 'MOONFLOWER', name: 'Moonflower', ms: 'MOONFLOWER', garden: 11, tools: ['THEORETICAL_HOE_SUNFLOWER_1', 'THEORETICAL_HOE_SUNFLOWER_2', 'THEORETICAL_HOE_SUNFLOWER_3'] },
  { id: 'WILD_ROSE', name: 'Wild Rose', ms: 'WILD_ROSE', garden: 12, tools: ['THEORETICAL_HOE_WILD_ROSE_1', 'THEORETICAL_HOE_WILD_ROSE_2', 'THEORETICAL_HOE_WILD_ROSE_3'] },
];
// Старые ключи Crop Upgrades (до перехода на id предметов)
const UPG_ALIAS = { CARROT_ITEM: ['CARROT'], POTATO_ITEM: ['POTATO'], 'INK_SACK:3': ['COCOA_BEANS'], NETHER_STALK: ['NETHER_WART'], MUSHROOM_COLLECTION: ['MUSHROOM', 'RED_MUSHROOM'], DOUBLE_PLANT: ['SUNFLOWER'] };
export const CROP_UPG_COPPER = [5, 10, 20, 50, 100, 500, 1000, 2000, 4000];
// Уровень Garden, с которого доступен уровень Crop Upgrade (вики, The Garden → Crop Upgrades)
export const CROP_UPG_GARDEN = [2, 4, 6, 8, 10, 12, 13, 14, 15];
export const VACUUMS = ['SKYMART_VACUUM', 'SKYMART_TURBO_VACUUM', 'SKYMART_HYPER_VACUUM', 'INFINI_VACUUM', 'INFINI_VACUUM_HOOVERIUS'];
export const PLOT_TIERS = [['beginner', 1], ['intermediate', 3], ['advanced', 5], ['expert', 7]];
export const COMPOSTER_KEYS = ['speed', 'multi_drop', 'fuel_cap', 'organic_matter_cap', 'cost_reduction'];
export const FARMING_CAP = 60, ANITA_FF_MAX = 15, MILESTONE_MAX = 46;
const MK = ['Mk. I', 'Mk. II', 'Mk. III'];
const n = v => Number(v || 0);

function milestone(collected, steps) {
  let lvl = 0, acc = 0;
  for (const need of steps || []) { if (collected >= acc + need) { acc += need; lvl++; } else break; }
  return { level: lvl, max: (steps || []).length };
}

/** Разбор профиля для обоих гайдов: Farming, Anita, Garden, культуры, участки, Composter, Visitors */
export function farmState(m, ctx) {
  const c = constants(ctx).garden || {};
  const g = m.garden || {};
  const guest = !!m.guest;
  const gl = gardenLevel(n(g.experience), c.garden_exp || GARDEN_EXP_FALLBACK);
  const upgCost = c.crop_upgrades || CROP_UPG_COPPER;
  const maxUpg = upgCost.length;
  const cu = g.cropUpgrades || {};
  const upgOf = id => n(cu[id] ?? (UPG_ALIAS[id] || []).map(k => cu[k]).find(v => v != null));
  const msOf = cr => milestone(n(g.resources?.[cr.id] ?? g.resources?.[cr.fid]), c.crop_milestones?.[cr.ms]);
  let fort = null;
  // вехи нужны расчёту Fortune: Dedication у инструментов из Farming Toolkit (у них нет описания с цифрами)
  if (!guest) { try { fort = cropFortunes(m, CROPS.map(cr => cr.fid || cr.id), { milestones: Object.fromEntries(CROPS.map(cr => [cr.fid || cr.id, msOf(cr).level])) }); } catch { fort = null; } }
  const crops = CROPS.map(cr => {
    const lvl = Math.min(maxUpg, upgOf(cr.id));
    return {
      ...cr, upg: lvl, copperLeft: upgCost.slice(lvl).reduce((s, v) => s + v, 0), nextCopper: upgCost[lvl] || 0,
      ms: msOf(cr),
      tool: ladderPos(ctx, cr.tools), pb: n(m.jacob?.personalBests?.[cr.id]), ff: fort?.crops?.[cr.fid || cr.id] || null,
    };
  });
  const plotIds = new Set(g.plotIds || []);
  const plotsHave = Math.min(GARDEN_PLOTS, g.unlockedPlots ?? plotIds.size);
  const tiers = PLOT_TIERS.map(([key, garden]) => {
    const costs = c.plot_costs?.[key] || [];
    const have = [...plotIds].filter(p => p.startsWith(key)).length;
    return { key, garden, total: costs.length, have, next: costs[have] || null, costs };
  });
  const compUp = c.composter_upgrades || {};
  const comp = COMPOSTER_KEYS.map(k => {
    const lvl = n(g.composter?.[k]);
    return { k, lvl, max: Object.keys(compUp[k] || {}).length || 25, next: compUp[k]?.[String(lvl + 1)] || null };
  });
  return {
    c, g, guest, gl, crops, upgCost, maxUpg, fort, copper: n(g.copper),
    level: n(m.skills?.farming?.level), capPerk: n(m.jacob?.perks?.farming_level_cap), ddPerk: n(m.jacob?.perks?.double_drops),
    medals: m.jacob?.medals || {},
    notMax: crops.filter(r => r.upg < maxUpg), copperAll: crops.reduce((s, r) => s + r.copperLeft, 0),
    plots: { have: plotsHave, total: GARDEN_PLOTS, tiers, known: tiers.some(t => t.have > 0) },
    comp, compLow: comp.filter(r => r.lvl < r.max),
    visitors: (g.activeVisitors || []).map(v => ({ npc: v.npc, wants: v.items || [] })),
    visitorsTotal: Object.keys(c.visitors || {}).length || null,
    chips: m.extras?.gardenChips || {},
  };
}

/** Имя вещи как в игре: из базы предметов, а для новых вещей, которых там ещё нет, — из справочника */
export const nm = (ctx, id) => { const v = ctx.name?.(id); return v && v !== id ? v : nameOf(ctx.catalog, id); };
export const prettyNpc = s => String(s || '').split('_').map(w => (w[0] || '').toUpperCase() + w.slice(1)).join(' ');
const priceOf = (ctx, id) => (noMarket(ctx) ? 0 : ctx.price(id) || 0);
const bar = (a, b) => (b ? Math.max(0, Math.min(1, a / b)) : 0);
const mine = (guest, v, max) => (guest ? tx`до +${num(max)}` : tx`+${num(v)} из ${num(max)}`);

/** «В цифрах»: уровень Farming и его кап, общий Farming Fortune, лучшая культура, медали */
export function farmStatsView(ctx, st) {
  const cap = 50 + st.capPerk;
  const best = st.crops.filter(r => r.ff).sort((a, b) => b.ff.total - a.ff.total)[0];
  const g = st.fort?.general;
  return {
    type: 'stats', label: 'Farming',
    level: { value: st.level, max: FARMING_CAP, progress: bar(st.level, FARMING_CAP), hint: tx`кап сейчас ${cap}, до ${FARMING_CAP} поднимает Anita` },
    facts: [], rods: [],
    tiles: [
      { key: 'ff', icon: 'THEORETICAL_HOE_WHEAT_3', label: tx`общий Farming Fortune`, text: g ? num(g.total) : '—', sub: tx`для всех культур: уровень, Anita, броня, Equipment, питомец` },
      { key: 'best', icon: best?.tool.have || best?.tools[2] || 'MELON_DICER_3', label: tx`лучшая культура`, text: best ? tx`${best.name}: ${num(best.ff.total)}` : '—', sub: tx`общий Fortune, инструмент и Crop Upgrade` },
      { key: 'anita', icon: 'JACOBS_TICKET', label: 'Extra Farming Fortune', text: `${st.ddPerk}/${ANITA_FF_MAX}`, sub: tx`перк Anita, +4 за уровень` },
      { key: 'medals', icon: 'GOLD_INGOT', label: tx`медали Jacob’s Contest`, text: tx`${num(st.medals.gold)} / ${num(st.medals.silver)} / ${num(st.medals.bronze)}`, sub: tx`золото / серебро / бронза` },
    ],
  };
}

// Источники без личных данных в API: сколько дают самое большее (вики, Farming Fortune)
const FF_STATIC = [
  ['Account Upgrade: Garden Farming Fortune', 'до +40', '+4 за уровень, 10 уровней. Покупается у Elizabeth в Community Shop и действует только в Garden.'],
  ['Crop Analyzer', 'до +30', '+5 за каждую веху Crop Analyzer в Greenhouse, всего 6 вех.'],
  ['Garden Bestiary', 'до +100', 'Растёт с Bestiary по Pests, максимум при 15 уровне.'],
  ['Чары инструмента', 'до +95', 'Harvesting VI даёт +75, Cultivating X даёт +20. Своей культуре ещё Turbo-Crop до +35 и Dedication IV до +92.'],
  ['Чары брони и Equipment', 'до +194', 'Pesterminator VI на четырёх частях брони даёт +48, Green Thumb V на четырёх частях Equipment до +146: по 0,05 за каждого уникального Visitor.'],
  ['Reforge инструмента', 'до +20', 'Blessed из камня Blessed Fruit: от +5 на Common до +20 на Mythic. Bountiful даёт до +10 и монеты за каждый блок.'],
  ['Временные бонусы', 'по ситуации', 'Pesthunter Phillip меняет пойманных Pests на временный Farming Fortune, чары Crop Fever изредка дают +100 на 60 секунд.'],
];

/** «Откуда берётся Farming Fortune»: каждый источник, сколько у игрока и сколько самое большее */
export function ffSourcesView(ctx, st) {
  const g = st.fort?.general || {};
  const guest = st.guest;
  const bestTool = st.crops.filter(r => r.ff).sort((a, b) => (b.ff.tool + b.ff.toolFF) - (a.ff.tool + a.ff.toolFF))[0];
  const cropshot = n(st.chips.cropshot);
  const maxed = st.crops.length - st.notMax.length;
  const src = (key, icon, name, v, max, text, extra = {}) => ({
    key, icon, name, value: mine(guest, v, max), text,
    ...(guest ? {} : { bar: bar(v, max), state: v >= max ? 'done' : undefined }), ...extra,
  });
  const own = (key, icon, name, v, text, extra = {}) => ({ key, icon, name, ...(guest ? {} : { value: tx`+${num(v)}`, state: v ? undefined : 'off' }), text, ...extra });
  return {
    type: 'tiles', size: 'sm', show: 9,
    ...(guest || !g.total ? {} : { head: [{ label: tx`общий Farming Fortune`, value: num(g.total), tone: 'good' }, { label: tx`лучшая культура`, value: bestTool ? num(bestTool.ff.total) : '—' }] }),
    items: [
      src('level', 'GOLD_HOE', tx`Уровень Farming`, st.level * 4, FARMING_CAP * 4, tx`+4 за каждый уровень Farming. С 51 по 60 уровень открывает Anita.`),
      src('anita', 'JACOBS_TICKET', 'Anita: Extra Farming Fortune', st.ddPerk * 4, ANITA_FF_MAX * 4, tx`+4 за уровень перка, 15 уровней за медали Jacob’s Contest.`),
      src('plots', 'COMPOST', tx`Участки Garden`, st.plots.have * 3, GARDEN_PLOTS * 3, tx`+3 за каждый открытый участок, всего ${GARDEN_PLOTS}.`, { link: { guide: 'garden', label: tx`Участки в гайде Garden` } }),
      {
        key: 'upg', icon: 'SKYBLOCK_COPPER', name: 'Crop Upgrades', value: guest ? tx`до +${CROP_UPG_MAX * 5}` : tx`${maxed} из ${st.crops.length} культур на +${CROP_UPG_MAX * 5}`,
        text: tx`+5 своей культуре за уровень, ${CROP_UPG_MAX} уровней за Brass.`, ...(guest ? {} : { bar: bar(st.crops.reduce((s, r) => s + r.upg, 0), st.crops.length * st.maxUpg), state: maxed === st.crops.length ? 'done' : undefined }),
      },
      {
        key: 'tool', icon: bestTool?.ff.toolId || 'THEORETICAL_HOE_WARTS_3', name: tx`Инструмент культуры`,
        value: guest ? tx`до +200` : bestTool?.ff.toolId ? tx`+${num(bestTool.ff.tool + bestTool.ff.toolFF)}` : tx`нет`, ...(guest || bestTool?.ff.toolId ? {} : { state: 'off' }),
        text: tx`У каждой культуры свой инструмент: от +4 у Mk. I до +200 у Mk. III на 50 уровне. Уровень инструмента растёт от фарма.${!guest && bestTool?.ff.toolName ? tx` Лучший у тебя: ${bestTool.ff.toolName}.` : ''}`,
      },
      own('armor', 'HELIANTHUS_CHESTPLATE', tx`Броня`, n(g.armor), tx`Лучшая часть на каждый слот из всех твоих хранилищ. Helianthus Armor даёт до +225 с бонусом комплекта.`),
      own('equip', 'BLOSSOM_NECKLACE', 'Equipment', n(g.equipment), tx`Blossom: от +7 до +29,5 за часть, максимум после 2 500 обслуженных Visitors. Zorro’s Cape +10, в Jacob’s Contest вдвое.`),
      own('acc', 'FERMENTO_ARTIFACT', tx`Аксессуары`, n(g.accessories), tx`Аксессуары с Farming Fortune работают из Accessory Bag.`),
      own('pet', 'PET_ITEM_FARMING_SKILL_BOOST_EPIC', tx`Питомец`, n(g.pet), g.petName ? tx`Считается ${g.petName}.` : tx`Elephant и Mooshroom Cow дают Farming Fortune за каждый уровень.`),
      {
        key: 'cropshot', icon: 'CROPSHOT_GARDEN_CHIP', open: 'CROPSHOT_GARDEN_CHIP', name: 'Cropshot Chip', value: guest ? tx`до +100` : tx`уровень ${cropshot} из 20`,
        text: tx`Garden Chip: от +3 на первом уровне до +100 на двадцатом.`, ...(guest ? {} : { bar: bar(cropshot, 20), state: cropshot >= 20 ? 'done' : cropshot ? undefined : 'off' }),
      },
      ...FF_STATIC.map(([name, value, text], i) => ({ key: `s${i}`, name, value, text })),
    ],
  };
}

/** Культуры: Fortune игрока по культуре, цепочка инструмента Mk. I → Mk. III, Crop Upgrade, веха, рекорд */
export function cropsView(ctx, st) {
  const cat = ctx.catalog;
  const guest = st.guest;
  return {
    type: 'tiles', show: 6,
    items: st.crops.map(r => {
      const locked = !guest && st.gl.level < r.garden;
      const nextTool = r.tool.next;
      return {
        key: r.id, icon: r.fid || r.id, name: r.name, sub: tx`Garden ${r.garden}`,
        ...(guest ? {} : { chip: locked ? { text: tx`закрыта`, tone: 'muted' } : r.tool.best >= 2 ? { text: 'Mk. III', tone: 'good' } : { text: r.tool.best >= 0 ? MK[r.tool.best] : tx`нет инструмента`, tone: 'warn' }, state: locked ? 'off' : r.tool.best >= 2 && r.upg >= st.maxUpg ? 'done' : undefined }),
        // инструмент из Farming Toolkit приходит без описания: его Fortune — оценка по уровню и чарам (без реформы)
        ...(r.ff ? { value: r.ff.toolApprox ? tx`≈ ${num(r.ff.total)} Farming Fortune` : tx`${num(r.ff.total)} Farming Fortune` } : {}),
        facts: guest ? [[tx`Инструмент`, cat ? nameOf(cat, r.tools[2]).replace(/ Mk\. III$/, '') : ctx.name(r.tools[2])]] : [
          ['Crop Upgrade', tx`${r.upg}/${st.maxUpg}`],
          [tx`Веха`, r.ms.max ? tx`${r.ms.level}/${r.ms.max}` : '—'],
          ...(r.pb ? [[tx`Рекорд Jacob’s Contest`, num(r.pb)]] : []),
          ...(r.ff?.toolApprox ? [[tx`Инструмент`, tx`в Toolkit, Fortune без реформы`]] : []),
        ],
        ...(!guest && nextTool ? { hint: tx`Следующий инструмент: ${howText(ctx, nextTool)}.` } : {}),
        path: r.tools.map((id, i) => ({ id, name: (cat ? nameOf(cat, id) : ctx.name(id)), tag: MK[i], own: !guest && r.tool.best >= i ? true : undefined })),
      };
    }),
  };
}

// Бонус комплекта сверх суммы частей (вики, Farming Fortune → Armor: число комплекта минус статы четырёх частей)
const SET_BONUS = { MELON: 30, CROPIE: 45, SQUASH: 60, FERMENTO: 75, HELIANTHUS: 75 };
const SLOTS = ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'];
// Отдельные части с Farming Fortune от уровня Farming (вики)
const ODD_ARMOR = [
  ['FARMER_BOOTS', 'до +60', 'Farming Fortune растёт с уровнем Farming: +60 на Farming 60.'],
  ['RANCHERS_BOOTS', 'до +60', 'Farming Fortune растёт с уровнем Farming, скорость настраивается: удобно под схему фермы.'],
  ['LANTERN_HELMET', 'до +60', 'Работает с топором в руке: +60 на Farming 60. Под Pumpkin и Melon.'],
];

const armorMemo = new WeakMap();
/** Фермерские комплекты справочника: 4 части с Farming Fortune, от слабого к сильному */
export function farmArmorSets(cat) {
  if (!cat?.items) return [];
  let out = armorMemo.get(cat);
  if (out) return out;
  const by = new Map();
  for (const c of Object.values(cat.items)) {
    const m = c.kind === 'armor' && n(c.stats?.farming_fortune) > 0 && /^(.*)_(HELMET|CHESTPLATE|LEGGINGS|BOOTS)$/.exec(c.id);
    if (!m || c.rarity === 'UNOBTAINABLE') continue;
    (by.get(m[1]) || by.set(m[1], []).get(m[1])).push(c);
  }
  out = [...by.entries()].filter(([, v]) => v.length === 4).map(([base, v]) => {
    const chest = v.find(c => /_CHESTPLATE$/.test(c.id)) || v[0];
    return { base, ids: SLOTS.map(s => `${base}_${s}`), chest, ff: v.reduce((s, c) => s + n(c.stats.farming_fortune), 0), bonus: SET_BONUS[base] || 0, req: (chest.requires || []).map(r => r.text).join(', ') };
  }).sort((a, b) => a.ff + a.bonus - b.ff - b.bonus);
  armorMemo.set(cat, out);
  return out;
}

/** Броня фермера: комплекты из справочника, сколько частей у игрока, требование и цена */
export function armorView(ctx, st) {
  const cat = ctx.catalog;
  const sets = farmArmorSets(cat);
  if (!sets.length) return null;
  const guest = st.guest;
  const have = sets.map(s => s.ids.filter(id => ctx.has?.(id)).length);
  const top = have.reduce((mx, k, i) => (k >= 2 ? i : mx), -1);
  const setName = s => nameOf(cat, s.chest.id).replace(/ Chestplate$/, '') + ' Armor';
  return {
    type: 'tiles', size: 'sm',
    items: [
      ...sets.map((s, i) => {
        const price = s.ids.map(id => priceOf(ctx, id));
        const full = price.every(Boolean) ? price.reduce((a, b) => a + b, 0) : 0;
        return {
          open: s.chest.id, key: s.base, icon: s.chest.id, name: setName(s), sub: s.req || null,
          value: tx`+${s.ff + s.bonus} Farming Fortune`,
          ...(guest ? {} : { chip: have[i] === 4 ? { text: '4/4', tone: 'good' } : have[i] ? { text: `${have[i]}/4`, tone: 'warn' } : i === top + 1 ? { text: tx`следующий`, tone: 'good' } : null, state: have[i] === 4 ? 'done' : i === top + 1 ? 'next' : undefined }),
          facts: [
            [tx`Статы частей`, tx`+${s.ff}`],
            ...(s.bonus ? [[tx`Бонус комплекта`, tx`+${s.bonus}`]] : []),
            ...(full ? [[tx`Цена комплекта`, tx`~${fmtCoins(Math.round(full))}`]] : []),
          ],
          ...(!guest && have[i] < 4 && i === top + 1 ? { hint: tx`${howText(ctx, s.chest.id)}.` } : {}),
        };
      }),
      ...ODD_ARMOR.filter(([id]) => card(cat, id)).map(([id, value, text]) => ({ open: id, key: id, icon: id, name: nameOf(cat, id), value, text, ...(guest ? {} : ctx.has?.(id) ? { chip: { text: tx`есть`, tone: 'good' } } : {}) })),
    ],
  };
}

/** Лучший свой комплект и следующий — для шага «что дальше» */
export function armorNext(ctx) {
  const sets = farmArmorSets(ctx.catalog);
  const top = sets.reduce((mx, s, i) => (s.ids.filter(id => ctx.has?.(id)).length >= 2 ? i : mx), -1);
  return { sets, top, cur: sets[top] || null, next: sets[top + 1] || null };
}

/** Что открывает уровень ветки: вещи справочника с требованием «node:N» (skill:farming, garden) */
export function unlockItems(cat, node) {
  const ix = catIndex(cat);
  const out = {};
  if (!ix) return out;
  for (const [from, list] of ix.edgesFrom) {
    if (!from.startsWith(node + ':')) continue;
    const L = Number(from.split(':').pop());
    for (const e of list) if (e.type === 'requires' && e.to.startsWith('item:')) (out[L] ||= []).push(e.to.slice(5));
  }
  return out;
}
const RANK = ['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY', 'MYTHIC', 'DIVINE', 'SPECIAL', 'VERY_SPECIAL'];
/** Самое заметное из списка: снаряжение раньше материалов, редкое раньше обычного, без повторов комплекта */
export function notable(cat, ids, limit = 8) {
  const KIND = ['tool', 'armor', 'equipment', 'weapon', 'accessory', 'pet', 'garden_chip'];
  const seen = new Set();
  return ids.map(id => card(cat, id)).filter(Boolean)
    .sort((a, b) => (KIND.indexOf(a.kind) < 0 ? 99 : KIND.indexOf(a.kind)) - (KIND.indexOf(b.kind) < 0 ? 99 : KIND.indexOf(b.kind)) || RANK.indexOf(b.rarity) - RANK.indexOf(a.rarity) || a.id.localeCompare(b.id))
    .filter(c => { const k = c.kind === 'armor' ? c.id.replace(/_(HELMET|CHESTPLATE|LEGGINGS|BOOTS)$/, '') : c.id; if (seen.has(k)) return false; seen.add(k); return true; })
    .slice(0, limit).map(c => c.id);
}

/** Что открывают уровни Farming: вещи справочника, которые можно носить с этого уровня */
export function farmLevelsView(ctx, st) {
  const cat = ctx.catalog;
  const un = unlockItems(cat, 'skill:farming');
  const levels = Object.keys(un).map(Number).sort((a, b) => a - b);
  if (!levels.length) return null;
  return {
    type: 'tiles', size: 'sm', show: 6,
    items: levels.map(L => {
      const ids = notable(cat, un[L]);
      const ok = !st.guest && st.level >= L;
      return {
        key: `l${L}`, name: tx`Farming ${L}`, sub: tx`+${L * 4} Farming Fortune от уровня`,
        ...(st.guest ? {} : { chip: ok ? { text: tx`открыто`, tone: 'good' } : { text: tx`ещё ${L - st.level} ур.`, tone: 'muted' }, state: ok ? 'done' : undefined }),
        list: [tx`${ids.slice(0, 4).map(id => nm(ctx, id)).join(', ')}${un[L].length > 4 ? tx` и ещё ${un[L].length - 4}` : ''}`],
        items: ids,
      };
    }),
  };
}

/** «Путь по этапам»: инструменты, броня, Equipment, питомцы и аксессуары ветки Farming из справочника */
export function farmStages(ctx, st) {
  const cat = ctx.catalog;
  if (!cat?.items) return null;
  const ids = Object.values(cat.items).filter(c => (c.labels?.branch || []).includes('farming') && c.rarity !== 'UNOBTAINABLE').map(c => c.id);
  // этап по уровню Farming: требования комплектов справочника (Farming 10 → ранний, 20 → средний, 30–40 → поздний, 50 → Endgame)
  const here = st.guest ? null : hereByLevel(st.level, [9, 19, 29, 49]);
  return stagesView(ctx, ids, { here, hereLabel: tx`ты здесь · Farming ${st.level}`, kinds: ['tool', 'armor', 'equipment', 'pet', 'accessory'] });
}

// Jacob’s Contest: доля участников для медали и награды (вики, Jacob's Farming Contest)
const BRACKETS = [
  ['Bronze', '60%', 'GOLD_NUGGET', '10 Jacob’s Ticket, 1 бронзовая медаль'],
  ['Silver', '30%', 'IRON_INGOT', '15 Jacob’s Ticket, 1 серебряная медаль'],
  ['Gold', '10%', 'GOLD_INGOT', '25 Jacob’s Ticket, 1 золотая медаль'],
  ['Platinum', '5%', 'PRISMARINE_CRYSTALS', '30 Jacob’s Ticket, золотая и бронзовая медали'],
  ['Diamond', '2%', 'DIAMOND', '35 Jacob’s Ticket, золотая и серебряная медали'],
];
/** Jacob’s Contest и Anita: кап Farming, перк Fortune, медали игрока и что нужно для каждой медали */
export function jacobView(ctx, st) {
  const guest = st.guest;
  const cap = 50 + st.capPerk;
  return {
    type: 'tiles', size: 'sm',
    items: [
      { key: 'cap', icon: 'GOLD_HOE', name: 'Farming Level Cap', value: guest ? '50 → 60' : `${cap}/60`, text: tx`Каждый уровень перка у Anita открывает ещё один уровень Farming: это +4 Farming Fortune и статы.`, ...(guest ? {} : { bar: bar(st.capPerk, 10), state: st.capPerk >= 10 ? 'done' : undefined }) },
      { key: 'ff', icon: 'JACOBS_TICKET', name: 'Extra Farming Fortune', value: guest ? tx`до +60` : `${st.ddPerk}/${ANITA_FF_MAX}`, text: tx`Перк Anita: +4 Farming Fortune за уровень для всех культур.`, ...(guest ? {} : { bar: bar(st.ddPerk, ANITA_FF_MAX), state: st.ddPerk >= ANITA_FF_MAX ? 'done' : undefined }) },
      { key: 'rule', icon: 'WATCH', name: tx`Когда проходит`, value: tx`раз в час`, text: tx`Contest идёт 20 минут, в нём три случайные культуры. Нужен Farming 10 и хотя бы 100 собранных культур, чтобы получить награду.` },
      ...BRACKETS.map(([name, top, icon, reward]) => {
        const k = name.toLowerCase();
        const have = ['bronze', 'silver', 'gold'].includes(k) ? n(st.medals[k]) : null;
        return { key: k, icon, name, value: tx`топ ${top}`, text: reward, ...(guest || have == null ? {} : { facts: [[tx`У тебя`, num(have)]] }) };
      }),
    ],
  };
}

/** Доход с часа по культурам: живые цены и Fortune игрока; в режимах без рынка — продажа NPC. [] — цен нет. */
export function cropMoneyRows(ctx, st) {
  if (!ctx.market?.bazaar) return [];
  try {
    const fortune = st.fort ? Object.fromEntries(Object.entries(st.fort.crops).map(([id, f]) => [id, f.total])) : TYPICAL_FF;
    return cropProfits(noMarket(ctx) ? npcOnlyCtx(ctx.market) : ctx.market, fortune).filter(r => r.perHour > 0);
  } catch { return []; }
}
const TYPICAL_FF = 1000;
const CROP_NAME = Object.fromEntries(CROPS.map(c => [c.fid || c.id, c.name]));

/** Заработок с культур плитками, от самой выгодной; null, если цен нет */
export function cropMoneyView(ctx, st, rows = cropMoneyRows(ctx, st)) {
  if (!rows.length) return null;
  const top = rows[0].perHour;
  return {
    type: 'tiles', size: 'sm', show: 6,
    head: [{ label: st.fort ? tx`лучшая культура сейчас` : tx`лучшая при ${num(TYPICAL_FF)} Farming Fortune`, value: tx`${CROP_NAME[rows[0].id] || rows[0].id}: ~${fmtCoins(Math.round(top))} в час`, tone: 'good' }],
    items: rows.map((r, i) => ({
      key: r.id, icon: r.id, name: CROP_NAME[r.id] || r.id, value: tx`~${fmtCoins(Math.round(r.perHour))} в час`, bar: r.perHour / top, state: i === 0 ? 'next' : undefined,
      facts: [[tx`Продавать как`, tx`${r.sellAsName || r.sellAs} (${r.market})`], ['Farming Fortune', num(r.fortune)], ...(r.volumeWarning ? [[tx`Рынок`, tx`объём мал, цена может просесть`]] : [])],
    })),
  };
}
