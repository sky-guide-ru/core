// «Шаблон гайда v1» для гайда Foraging: деревья Galatea, откуда Sweep и Foraging Fortune, топоры, броня,
// осколки для Foraging, Starlyn Contests и лавки, Tree Gifts, уровни, путь по этапам и деньги с брёвен.
// Вещи, статы, требования, рецепты, лавки NPC, шансы Tree Gifts, этапы и цены — из справочника (catalog),
// своё — из профиля (уровень, HotF, инвентарь, коллекции, рекорды). Механика (Toughness, пороги Sweep, брекеты
// контестов, сколько даёт каждый источник) — вики, сверено 05.12.2026.
import { tx } from '../../i18n/msg.js';
import { num, fmtCoins } from './combat/util.js';
import { card, nameOf, noMarket, coinCostOf, stagesView, hereByLevel, catIndex, dropsView } from './catalog-kit.js';
import { hasItem, howText, bestPet } from './gathering-util.js';
import { collTier } from '../collections/index.js';
import { unlockItems, notable, nm } from './farming-view.js';
import { cloakProgress, catalog as shardCatalog, attrLevel } from './hunting.js';
import { ladderSetName } from '../catalog/gear.js';

export const FORAGING_CAP = 57; // вики, Foraging: 50 обычных уровней и 7 за коллекции и вехи контестов
const n = v => Number(v || 0);
const bar = (a, b) => (b ? Math.max(0, Math.min(1, a / b)) : 0);
const priceOf = (ctx, id) => (noMarket(ctx) ? 0 : ctx.price(id) || 0);
const SLOTS = ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'];
/** Имя NPC: карточка справочника, а если её нет, то из id (AGATHA_NPC → Agatha) */
export const npcName = (cat, id) => (card(cat, id) ? nameOf(cat, id).replace(/ \(NPC\)$/, '') : String(id || '').replace(/_NPC$/, '').split('_').map(w => w[0] + w.slice(1).toLowerCase()).join(' '));
/** Текст эффекта без значков статов из игры */
export const plain = t => String(t || '').replace(/[\u2190-\u2BFF\u2E00-\u2E7F\uA000-\uABFF\uE000-\uF8FF]/g, '').replace(/\s{2,}/g, ' ').trim();

// Деревья Galatea (вики: Sweep, Sweep/Values, Foraging). need[i] — Sweep, чтобы за удар ломать i+1 брёвен ствола.
export const TREES = [
  {
    key: 'fig', name: 'Fig', log: 'FIG_LOG', ench: 'ENCHANTED_FIG_LOG', mat: 'FIGSTONE', gift: 'SKYBLOCK_FIG_TREE_GIFTS', giftKey: 'FIG', zone: 'Moonglade Marsh',
    tough: 10, branch: 5, xp: 15, whisper: 'Forest Whispers', sharp: 'fig_sharpening', sharpMax: 50,
    need: [7, 9, 11, 16, 21, 26, 34, 42, 50, 62, 74, 86, 102, 118, 134, 154, 174, 194, 214, 234],
  },
  {
    key: 'mangrove', name: 'Mangrove', log: 'MANGROVE_LOG', ench: 'ENCHANTED_MANGROVE_LOG', mat: 'MANGCORE', gift: 'SKYBLOCK_MANGROVE_TREE_GIFTS', giftKey: 'MANGROVE', zone: 'Moonglade Marsh',
    tough: 50, branch: 25, xp: 20, whisper: 'Forest Whispers', sharp: 'mangrove_sharpening', sharpMax: 100,
    need: [50, 55, 60, 75, 90, 105, 130, 155, 180, 230, 280, 330, 405, 480, 555, 655, 755, 855, 955, 1055],
  },
  {
    key: 'helix', name: 'Helix', log: 'HELIX_LOG', ench: 'ENCHANTED_HELIX_LOG', mat: 'HELIXIS', gift: 'SKYBLOCK_HELIX_TREE_GIFTS', giftKey: 'HELIX', zone: 'Torrhus Canyon',
    tough: 150, branch: 0, xp: 25, whisper: 'Desert Whispers', sharp: 'helix_sharpening', sharpMax: 150,
    need: [150, 160, 170, 200, 230, 260, 320, 380, 440, 540, 640, 740, 890, 1040, 1190, 1390, 1590, 1790, 1990, 2190],
  },
];
/** Сколько брёвен ствола ломает удар при таком Sweep (0 — дерево не поддаётся) */
export const logsAt = (sweep, tree) => tree.need.filter(x => sweep >= x).length;

const frenzyOf = c => {
  const a = (c.abilities || []).find(x => /Frenzy/.test(x.name || ''));
  const m = a && /every ([\d,]+) Logs.*?max (\d+)/i.exec(a.desc || '');
  return m ? { name: a.name, per: Number(m[1].replace(/,/g, '')), max: Number(m[2]) } : null;
};
const reqText = c => (c?.requires || []).map(r => r.text).join(', ');
const reqLevel = c => Number(/Foraging (\d+)/.exec(reqText(c))?.[1] || 0);

const memo = new WeakMap();
/** Топоры, комплекты брони и Equipment для Foraging из справочника */
export function forGear(cat) {
  if (!cat?.items) return { axes: [], main: [], side: [], sets: [], equip: [] };
  let out = memo.get(cat);
  if (out) return out;
  const ok = c => !['UNOBTAINABLE', 'SPECIAL'].includes(c.rarity) && (n(c.stats?.sweep) > 0 || n(c.stats?.foraging_fortune) > 0);
  const all = Object.values(cat.items).filter(ok);
  const axes = all.filter(c => c.kind === 'tool').map(c => ({ id: c.id, sweep: n(c.stats.sweep), fortune: n(c.stats.foraging_fortune), frenzy: frenzyOf(c), req: reqLevel(c), reqText: reqText(c) }))
    .sort((a, b) => a.sweep + a.fortune - b.sweep - b.fortune);
  const by = new Map();
  for (const c of all) {
    const m = c.kind === 'armor' && /^(.*)_(HELMET|CHESTPLATE|LEGGINGS|BOOTS)$/.exec(c.id);
    if (m) (by.get(m[1]) || by.set(m[1], []).get(m[1])).push(c);
  }
  const sets = [...by.entries()].filter(([, v]) => v.length === 4).map(([base, v]) => {
    const chest = v.find(c => /_CHESTPLATE$/.test(c.id)) || v[0];
    return { base, ids: SLOTS.map(s => `${base}_${s}`), chest, sweep: v.reduce((s, c) => s + n(c.stats.sweep), 0), fortune: v.reduce((s, c) => s + n(c.stats.foraging_fortune), 0), req: reqLevel(chest), reqText: reqText(chest) };
  }).sort((a, b) => a.sweep * 3 + a.fortune - b.sweep * 3 - b.fortune);
  const equip = all.filter(c => c.kind === 'equipment').map(c => ({ id: c.id, slot: c.slot || 'equipment', sweep: n(c.stats.sweep), fortune: n(c.stats.foraging_fortune), req: reqLevel(c) }))
    .sort((a, b) => a.sweep + a.fortune - b.sweep - b.fortune);
  out = { axes, main: axes.filter(a => a.frenzy), side: axes.filter(a => !a.frenzy), sets, equip };
  memo.set(cat, out);
  return out;
}

/** Разбор профиля: уровень, свои топор, броня и Equipment, Sweep и Fortune от снаряжения, David's Cloak, коллекции */
export function forState(m, ctx) {
  const cat = ctx.catalog;
  const guest = !!m.guest;
  const gear = forGear(cat);
  const level = n(m.skills?.foraging?.level);
  const own = id => !guest && hasItem(ctx, id);
  const myAxes = gear.axes.filter(a => own(a.id));
  const axe = myAxes[myAxes.length - 1] || null;
  const mainTop = gear.main.reduce((mx, a, i) => (own(a.id) ? i : mx), -1);
  const setHave = gear.sets.map(s => s.ids.filter(own).length);
  const setTop = setHave.reduce((mx, k, i) => (k >= 2 ? i : mx), -1);
  let armorSweep = 0, armorFortune = 0;
  for (const slot of SLOTS) {
    const best = [...gear.sets].reverse().map(s => card(cat, `${s.base}_${slot}`)).find(c => c && own(c.id));
    if (best) { armorSweep += n(best.stats.sweep); armorFortune += n(best.stats.foraging_fortune); }
  }
  const eqBest = new Map();
  for (const e of gear.equip) if (own(e.id)) eqBest.set(e.slot, e);
  const eqSweep = [...eqBest.values()].reduce((s, e) => s + e.sweep, 0), eqFortune = [...eqBest.values()].reduce((s, e) => s + e.fortune, 0);
  const x = m.extras || {};
  const stacks = new Map((x.attributes || []).map(a => [String(a.id).toUpperCase(), a.n]));
  let cloak = { sweep: 0, fortune: 0, has: false };
  if (!guest) {
    try {
      const rows = cloakProgress(x.shardHunts || {}, stacks);
      cloak = { has: own('DAVIDS_CLOAK'), sweep: rows.reduce((s, r) => s + (r.now.Sweep || 0), 0), fortune: rows.reduce((s, r) => s + (r.now['Foraging Fortune'] || 0), 0) };
    } catch { /* нет данных охоты */ }
  }
  const sweep = (axe?.sweep || 0) + armorSweep + eqSweep + (cloak.has ? cloak.sweep : 0);
  const fortune = level * 4 + (axe?.fortune || 0) + armorFortune + eqFortune + (cloak.has ? cloak.fortune : 0);
  return {
    guest, gear, level, cap: FORAGING_CAP, own, axe, mainTop, setHave, setTop, stacks,
    parts: { axe: { sweep: axe?.sweep || 0, fortune: axe?.fortune || 0 }, armor: { sweep: armorSweep, fortune: armorFortune }, equip: { sweep: eqSweep, fortune: eqFortune }, cloak },
    sweep, fortune, coll: id => collTier(m, id), gifts: m.gather?.treeGifts || {},
    pb: { agatha: n(m.gather?.starlyn?.personal_bests?.agatha), miria: n(m.gather?.starlyn?.personal_bests?.miria) },
    hunting: n(m.skills?.hunting?.level),
  };
}

/** «В цифрах»: уровень и кап, Heart of the Forest, Sweep и Fortune от снаряжения, Tree Gifts */
export function forStatsView(ctx, st, { hl, taken = 0, perks = 0 }) {
  const gifts = TREES.reduce((s, t) => s + n(st.gifts[t.giftKey]), 0);
  return {
    type: 'stats', label: 'Foraging',
    level: { value: st.level, max: st.cap, progress: bar(st.level, st.cap), hint: tx`50 уровней обычных, с 51 по 57 открывают коллекции и вехи контестов` },
    facts: [], rods: [],
    tiles: [
      { key: 'hotf', icon: 'SAPLING', label: 'Heart of the Forest', text: `${hl.level}/${hl.max}`, sub: perks ? tx`перков взято: ${taken} из ${perks}` : tx`дерево перков Galatea` },
      { key: 'sweep', icon: st.axe?.id || 'FIG_AXE', label: tx`Sweep от снаряжения`, text: num(st.sweep), sub: tx`топор, броня, Equipment и David's Cloak` },
      { key: 'ff', icon: 'ENCHANTED_FIG_LOG', label: tx`Foraging Fortune от уровня и снаряжения`, text: num(st.fortune), sub: tx`+4 за уровень Foraging и статы вещей` },
      { key: 'gifts', icon: 'TENDER_WOOD', label: 'Tree Gifts', text: num(gifts), sub: tx`Fig ${num(st.gifts.FIG)} · Mangrove ${num(st.gifts.MANGROVE)} · Helix ${num(st.gifts.HELIX)}` },
    ],
  };
}

/** Деревья Galatea: Toughness, сколько брёвен ломает удар игрока, опыт, Whispers, цена и коллекция */
export function treesView(ctx, st) {
  const market = !noMarket(ctx);
  return {
    type: 'tiles', size: 'sm',
    items: TREES.map(t => {
      const sharpN = st.guest ? 0 : n(st.stacks.get(t.sharp.toUpperCase()));
      const sharp = sharpN ? attrLevel(sharpN, shardCatalog().byAttr.get(t.sharp.toUpperCase())?.rarity || 'COMMON').level * (t.sharpMax / 10) : 0;
      const sw = st.sweep + sharp;
      const logs = logsAt(sw, t);
      const nextNeed = t.need[logs] || null;
      const e = market ? priceOf(ctx, t.ench) : 0;
      const col = st.coll(t.log);
      return {
        open: t.log, key: t.key, icon: t.log, name: tx`${t.name} Tree`, sub: t.zone,
        ...(st.guest ? {} : { chip: logs ? { text: tx`${logs} ${logs === 1 ? tx`бревно` : logs < 5 ? tx`бревна` : tx`брёвен`} за удар`, tone: logs >= 5 ? 'good' : 'warn' } : { text: tx`мало Sweep`, tone: 'bad' } }),
        value: tx`Toughness ${t.tough}`,
        ...(st.guest ? {} : { bar: bar(logs, 20), state: logs >= 20 ? 'done' : undefined }),
        facts: [
          [tx`Sweep для 1 / 5 / 10 / 20 брёвен`, `${t.need[0]} / ${t.need[4]} / ${num(t.need[9])} / ${num(t.need[19])}`],
          ...(st.guest ? [] : [[tx`Твой Sweep здесь`, sharp ? tx`${num(sw)} (с осколком +${num(sharp)})` : num(sw)]]),
          ...(!st.guest && nextNeed ? [[tx`До следующего бревна`, tx`ещё ${num(Math.ceil(nextNeed - sw))} Sweep`]] : []),
          [tx`Опыт Foraging за бревно`, String(t.xp)],
          ['Tree Gift', t.whisper],
          ...(e ? [[tx`1 000 брёвен`, tx`~${fmtCoins(Math.round(e / 160 * 1000))}`]] : []),
          ...(!st.guest && col?.seen && col.amount ? [[tx`Коллекция`, num(col.amount)]] : []),
        ],
        ...(t.branch ? { hint: tx`Ветки вдвое мягче ствола: Toughness ${t.branch}.` } : {}),
      };
    }),
  };
}

const mine = (guest, v, max, unit) => (guest ? tx`до +${num(max)} ${unit}` : tx`+${num(v)} из ${num(max)} ${unit}`);
// Источники без личных данных в API: сколько дают самое большее (вики: Sweep, Foraging Fortune)
const SRC_STATIC = [
  ['SLOTH;4', 'Sloth', 'до +25 Sweep и +25 Fortune', 'Статы питомца на 100 уровне. Slow Start раз в 60 секунд усиливает следующий удар, с Winding Ivy ещё +10 Sweep.'],
  ['FROG;4', 'Frog', 'до +10 Sweep', 'Hop даёт до +80 Foraging Fortune на 20 секунд после каждого прыжка.'],
  ['JADE_DRAGON;4', 'Jade Dragon', '+4 Sweep за цифру коллекции', 'Jade Scale: +15 Foraging Fortune и +4 Sweep за каждую цифру коллекции Mangrove Log, до 10 млн.'],
  ['SWEEP_BOOSTER', 'Sweep Booster', '+5 топору', 'Броне +2, Equipment +1 за вещь. Uncommon-версия у Maxim: +10, +5 и +2.'],
  ['FORAGING_FORTUNE_BOOSTER', 'Foraging Fortune Booster', '+15 топору', 'Броне +8, Equipment +2 за вещь. Uncommon-версия у Maxim: +20, +10 и +5.'],
  ['WOOD_SINGULARITY', 'Wood Singularity', '+25 Fortune', 'Ставится на топор один раз.'],
  ['MOONGLADE_JEWEL', 'Reforge Moonglade', 'Fortune и Wisdom', 'На топор: Foraging Fortune и Foraging Wisdom, растут с редкостью топора.'],
  ['MANGROVE_GEM', 'Reforge Groovy', 'Fortune', 'На броню: Foraging Fortune, растёт с редкостью части.'],
  ['FOREST_PLEDGE;3', 'Forest Pledge III–V', 'от +6 до +10 Fortune', 'Чары брони. Третий уровень продаёт Agatha.'],
  ['ULTIMATE_FIRST_IMPRESSION;1', 'First Impression', 'от +2 до +10 Sweep', 'Чары топора: +1 Sweep в ближнем бою, первый удар по дереву сильнее. Книга падает из Tree Gifts.'],
  ['ESSENCE_FOREST', 'Forest Essence Shop', 'до +20 Fortune', 'Перк Lumberjack: от +2 до +20 Foraging Fortune.'],
  ['AGATHA_COUPON', 'Вехи Agatha и Miria', 'до +8 и +8 Fortune', 'Вехи контестов дают по +2 Foraging Fortune, до +8 у каждой.'],
  ['TENDER_WOOD', 'Вехи Tree Gifts', 'до +42 Sweep', 'Swoop выдаёт Sweep за число собранных Tree Gifts.'],
];

/** «Откуда Sweep и Foraging Fortune»: источники, сколько у игрока и сколько самое большее */
export function sourcesView(ctx, st, { perks = [] } = {}) {
  const cat = ctx.catalog;
  const g = st.guest;
  const p = st.parts;
  const topAxe = st.gear.main[st.gear.main.length - 1];
  const topSet = st.gear.sets[st.gear.sets.length - 1];
  const perk = id => perks.find(x => x.id === id);
  const both = (s, f) => [s ? tx`+${num(s)} Sweep` : null, f ? tx`+${num(f)} Fortune` : null].filter(Boolean).join(', ') || tx`нет`;
  const own = (key, icon, name, s, f, text, extra = {}) => ({ key, icon, name, ...(g ? {} : { value: both(s, f), state: s || f ? undefined : 'off' }), text, ...extra });
  const pk = (id, icon, text) => {
    const x = perk(id);
    return x ? [{ key: `p-${id}`, icon, name: tx`Перк ${x.name}`, ...(g ? {} : { value: `${x.level}/${x.max}`, bar: bar(x.level, x.max), state: x.level >= x.max ? 'done' : x.level ? undefined : 'off' }), text }] : [];
  };
  return {
    type: 'tiles', size: 'sm', show: 9,
    ...(g ? {} : { head: [{ label: tx`Sweep от снаряжения`, value: num(st.sweep), tone: 'good' }, { label: tx`Foraging Fortune от уровня и снаряжения`, value: num(st.fortune) }] }),
    items: [
      { key: 'level', icon: 'JUNGLE_AXE', name: tx`Уровень Foraging`, value: mine(g, st.level * 4, st.cap * 4, 'Fortune'), text: tx`+4 Foraging Fortune за каждый уровень, до +228 на Foraging 57.`, ...(g ? {} : { bar: bar(st.level, st.cap), state: st.level >= st.cap ? 'done' : undefined }) },
      own('axe', st.axe?.id || topAxe?.id || 'FIG_AXE', tx`Топор`, p.axe.sweep, p.axe.fortune, st.axe ? tx`Считается ${nameOf(cat, st.axe.id)}.${topAxe && st.axe.id !== topAxe.id ? tx` У ${nameOf(cat, topAxe.id)} +${topAxe.sweep} Sweep и +${topAxe.fortune} Fortune.` : ''}` : topAxe ? tx`Лучший топор ${nameOf(cat, topAxe.id)}: +${topAxe.sweep} Sweep и +${topAxe.fortune} Fortune.` : tx`Статы топора.`),
      { key: 'frenzy', icon: topAxe?.id || 'HELIX_CHOPPER', name: 'Frenzy', value: topAxe?.frenzy ? tx`до +${topAxe.frenzy.max} Sweep` : tx`до +40 Sweep`, text: tx`Топоры Galatea копят +1 Sweep за срубленные ими брёвна. Счётчик у каждого топора свой.` },
      own('armor', topSet?.chest.id || 'HELIX_ARMOR_CHESTPLATE', tx`Броня`, p.armor.sweep, p.armor.fortune, topSet ? tx`Лучшая часть на каждый слот. У полного ${nameOf(cat, topSet.chest.id).replace(/ Chestplate$/, '')} Armor +${topSet.sweep} Sweep и +${topSet.fortune} Fortune.` : tx`Лучшая часть на каждый слот.`),
      own('equip', 'HONEYCOMB_NECKLACE', 'Equipment', p.equip.sweep, p.equip.fortune, tx`Лучшая вещь на каждый слот: ожерелье, перчатки или браслет, пояс.`),
      {
        key: 'cloak', icon: 'DAVIDS_CLOAK', open: 'DAVIDS_CLOAK', name: 'David\'s Cloak', value: g ? tx`до +100 Sweep и +50 Fortune` : p.cloak.has ? both(p.cloak.sweep, p.cloak.fortune) : tx`нет плаща`,
        text: tx`Sweep растёт с числом открытых атрибутов, Foraging Fortune с охотами в лесу.`, ...(g ? {} : { bar: bar(p.cloak.sweep, 100), state: p.cloak.has ? (p.cloak.sweep >= 100 ? 'done' : undefined) : 'off' }),
        link: { guide: 'hunting', label: tx`Вехи плаща в гайде Hunting` },
      },
      ...pk('sweep', 'SAPLING', tx`Перк Heart of the Forest: Sweep за каждый уровень.`),
      ...pk('foraging_fortune', 'SAPLING', tx`+3 Foraging Fortune за уровень, до +150.`),
      ...pk('foraging_madness', 'SAPLING', tx`+10 Sweep и +50 Foraging Fortune.`),
      ...pk('early_bird', 'SAPLING', tx`+20 Sweep и +100 Foraging Fortune на первые 250 деревьев за день.`),
      { key: 'shards', icon: 'ATTRIBUTE_SHARD_FIG_SHARPENING;1', name: tx`Осколки Sharpening`, value: tx`до +50, +100 и +150 Sweep`, text: tx`Crow по Fig, Heron по Mangrove, Vulture по Helix. На скорость рубки не влияют, только на число брёвен.` },
      ...SRC_STATIC.filter(([id]) => !cat || card(cat, id) || /;/.test(id) || id === 'ESSENCE_FOREST').map(([id, name, value, text]) => ({ key: id, icon: id, ...(card(cat, id) ? { open: id } : {}), name, value, text })),
    ],
  };
}

/** Топоры: цепочка топоров Galatea с Frenzy и запасные топоры с броском, статы и требования из справочника */
export function axesView(ctx, st) {
  const cat = ctx.catalog;
  const { main, side } = st.gear;
  if (!main.length) return null;
  const g = st.guest;
  const path = main.map((a, i) => ({ id: a.id, name: nameOf(cat, a.id), tag: tx`Foraging ${a.req}`, own: !g && i <= st.mainTop ? true : undefined }));
  const tile = (a, i, isMain) => {
    const have = st.own(a.id);
    const next = isMain && i === st.mainTop + 1;
    const price = priceOf(ctx, a.id);
    return {
      open: a.id, key: a.id, icon: a.id, name: nameOf(cat, a.id), sub: a.reqText || tx`без требований`,
      value: [a.sweep ? tx`+${a.sweep} Sweep` : null, a.fortune ? tx`+${a.fortune} Fortune` : null].filter(Boolean).join(', '),
      ...(g ? {} : { chip: have ? { text: tx`есть`, tone: 'good' } : next ? { text: st.level >= a.req ? tx`следующий` : tx`нужен Foraging ${a.req}`, tone: st.level >= a.req ? 'good' : 'warn' } : null, state: have ? 'done' : next ? 'next' : undefined }),
      facts: [
        ...(a.frenzy ? [[a.frenzy.name, tx`+1 Sweep за ${num(a.frenzy.per)} брёвен, до +${a.frenzy.max}`]] : [[tx`Бросок`, tx`рубит издалека, но ломает вдвое меньше брёвен`]]),
        ...(price ? [[tx`Цена`, tx`~${fmtCoins(Math.round(price))}`]] : []),
      ],
      hint: tx`${howText(ctx, a.id)}.`,
      ...(isMain && i === 0 ? { path } : {}),
    };
  };
  return { type: 'tiles', items: [...main.map((a, i) => tile(a, i, true)), ...side.map((a, i) => tile(a, i, false))] };
}

/** Броня Foraging: комплекты справочника от слабого к сильному, сколько частей у игрока, требование и цена */
export function armorView(ctx, st) {
  const cat = ctx.catalog;
  const sets = st.gear.sets;
  if (!sets.length) return null;
  const g = st.guest;
  return {
    type: 'tiles', size: 'sm',
    items: sets.map((s, i) => {
      const price = s.ids.map(id => { const own = [priceOf(ctx, id), coinCostOf(ctx, id)?.coins].filter(Boolean); return own.length ? Math.min(...own) : 0; }); // Canopy Armor у Amaury вчетверо дешевле, чем на аукционе
      const full = price.every(Boolean) ? price.reduce((a, b) => a + b, 0) : 0;
      const have = st.setHave[i];
      const next = i === st.setTop + 1 && s.req > 0;
      return {
        open: s.chest.id, key: s.base, icon: s.chest.id, name: tx`${forSetName(cat, s)} Armor`, sub: s.reqText || tx`без требований`,
        value: [s.sweep ? tx`+${s.sweep} Sweep` : null, s.fortune ? tx`+${s.fortune} Fortune` : null].filter(Boolean).join(', '),
        ...(g ? {} : { chip: have === 4 ? { text: '4/4', tone: 'good' } : have ? { text: `${have}/4`, tone: 'warn' } : next ? { text: tx`следующий`, tone: 'good' } : null, state: have === 4 ? 'done' : next ? 'next' : undefined }),
        facts: [
          [tx`За часть`, [s.sweep ? tx`+${s.sweep / 4} Sweep` : null, s.fortune ? tx`+${s.fortune / 4} Fortune` : null].filter(Boolean).join(', ')],
          ...(full ? [[tx`Цена комплекта`, tx`~${fmtCoins(Math.round(full))}`]] : []),
        ],
        hint: tx`${howText(ctx, s.chest.id)}.`,
        items: s.ids,
      };
    }),
  };
}
/** Имя комплекта без «Armor»: Canopy, Fig, Helix */
export const forSetName = (cat, s) => (ladderSetName(s.base) || nameOf(cat, s.chest.id)).replace(/ (Armor|Chestplate|Tunic|Shirt)$/, '');

// Осколки, которые работают на Foraging: по словам в эффекте из справочника
const SHARD_RE = /Sweep|Foraging Fortune|Foraging Wisdom|Fig Fortune|Mangrove Fortune|Helix Fortune|Tree Gifts|your Axe|Timber|Chop an extra|Toughness|Frog Pet/i;
const SHARD_GROUPS = [
  ['sweep', 'Sweep', /Sweep/i],
  ['fortune', 'Fortune и брёвна', /Fortune|Chop an extra|Timber|Toughness|Frog Pet/i],
  ['gifts', 'Tree Gifts', /Tree Gifts/i],
  ['other', 'Опыт и бросок', /./],
];
const RAR = ['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY'];

/** Откуда осколок: способы из справочника коротко */
export function shardWays(ctx, c) {
  const cat = ctx.catalog;
  const out = [];
  const seen = new Set();
  const push = (k, t) => { if (!seen.has(k)) { seen.add(k); out.push(t); } };
  for (const sid of c.sources || []) {
    const s = cat.sources?.[sid];
    if (!s) continue;
    if (s.kind === 'npc_shop') push('npc', tx`${npcName(cat, s.by)}: ${(s.inputs || []).map(i => tx`${i.count}× ${nameOf(cat, i.id)}`).join(', ') || tx`${fmtCoins(s.coins)} монет`}`);
    else if (s.kind === 'craft') push('craft', tx`крафт: ${(s.inputs || []).map(i => tx`${i.count}× ${nameOf(cat, i.id)}`).join(', ')}${s.req ? tx` (${s.req.replace(/^Requires: /, '')})` : ''}`);
    else if (s.kind === 'drop' && /TREE_GIFTS$/.test(s.by || '')) push('gift:' + s.by, tx`${s.by.replace(/^SKYBLOCK_/, '').replace(/_TREE_GIFTS$/, '').replace(/^(.)(.*)$/, (_, a, b) => a + b.toLowerCase())} Tree Gift${s.chance ? tx` (${pct(s.chance)})` : ''}`);
    else if (s.kind === 'hunt' && s.method === 'kill') push('kill:' + s.mob, tx`охота: ${s.mob || nameOf(cat, s.by)}`);
    else if (s.kind === 'hunt' && s.method === 'huntrap') push('trap:' + s.zone, tx`Huntrap: ${s.zone}`);
    else if (s.kind === 'hunt' && s.method === 'tree_gifts') push('gift', 'Tree Gifts');
    else if (s.kind === 'hunt') push('hunt:' + s.method, HUNT_METHOD[s.method] || s.method);
    else if (s.kind === 'fishing') push('fish', tx`рыбалка`);
    else if (s.kind === 'kuudra_chest') push('kuudra', tx`сундук Kuudra`);
    else if (s.kind === 'dungeon_chest') push('dung:' + s.where, tx`сундук ${String(s.where || '').replace(/^floor:/, '')}`);
    else if (s.kind === 'event') push('event', tx`событие ${String(s.where || '').replace(/^event:/, '') === 'diana' ? 'Mythological Ritual' : String(s.where || '').replace(/^event:/, '')}`);
    else if (s.kind === 'fusion') push('fusion', tx`фьюжн`);
  }
  return out;
}
const HUNT_METHOD = { kuudra: 'сундук Kuudra', beacon_tuning: 'настройка Moonglade Beacon', fishing: 'рыбалка', honeyhive: 'улей с Honeycomb', safari_bells: 'Safari Bells', greenhouse: 'Greenhouse' };
export const pct = ch => (ch == null ? '' : `${(ch * 100 >= 1 ? Math.round(ch * 1000) / 10 : Number((ch * 100).toPrecision(2))).toString().replace('.', ',')}%`);

/** Осколки Hunting для Foraging: эффект, уровень игрока, где взять и цена, группами */
export function shardsView(ctx, st) {
  const cat = ctx.catalog;
  if (!cat?.items) return null;
  const ru = shardCatalog();
  const list = Object.values(cat.items).filter(c => c.kind === 'shard' && SHARD_RE.test((c.effects || [])[0] || '') && !/Hunting Axes/i.test(c.effects[0]));
  if (!list.length) return null;
  const groups = SHARD_GROUPS.map(([key, title]) => ({ key, title, items: [] }));
  for (const c of list.sort((a, b) => RAR.indexOf(a.rarity) - RAR.indexOf(b.rarity) || a.name.localeCompare(b.name))) {
    const eff = c.effects[0];
    const gi = SHARD_GROUPS.findIndex(([, , re]) => re.test(eff));
    const r = ru.byId.get(c.id);
    const attr = c.id.replace(/^ATTRIBUTE_SHARD_/, '').replace(/;\d+$/, '');
    const have = st.guest ? 0 : n(st.stacks.get(attr));
    const L = attrLevel(have, c.rarity);
    const price = noMarket(ctx) ? 0 : ctx.price(`SHARD_${String(c.name).replace(/ Shard$/, '').toUpperCase().replace(/[^A-Z0-9]+/g, '_')}`) || ctx.price(c.id) || 0;
    const ways = shardWays(ctx, c);
    groups[gi].items.push({
      open: c.id, key: c.id, icon: c.id, name: nameOf(cat, c.id), sub: r?.name || eff.replace(/ I .*$/, ''),
      ...(st.guest ? {} : { chip: L.level >= 10 ? { text: 'X', tone: 'good' } : have ? { text: `${L.level}/10`, tone: 'warn' } : null, state: L.level >= 10 ? 'done' : undefined, ...(have ? { bar: bar(L.level, 10) } : {}) }),
      text: plain(r?.effect || eff.replace(/^.*? I /, '')),
      facts: [
        [tx`Где взять`, ways.slice(0, 3).join(' · ') || tx`фьюжн`],
        ...(price ? [[tx`Цена`, tx`~${fmtCoins(Math.round(price))}`]] : []),
        ...(!st.guest && have && L.left ? [[tx`До X`, tx`ещё ${L.left}`]] : []),
      ],
    });
  }
  const items = groups.flatMap(gp => gp.items.map((it, i) => (i === 0 ? { ...it, group: gp.title } : it)));
  return { type: 'tiles', size: 'sm', show: 9, items, count: list.length };
}

// Starlyn Contests (вики, Starlyn Contest): очки на брекет, купоны, шанс Prize
const BRACKETS = [
  ['Common', 25, 50, 10, null], ['Uncommon', 250, 250, 15, null], ['Rare', 1000, 1000, 20, null], ['Epic', 2000, 2500, 25, '10%'], ['Legendary', 3000, 5000, 30, '20%'],
  ['Mythic', 5000, 10000, 35, '20%'], ['Divine', 8000, 15000, 40, '20%'], ['Special', 12000, 20000, 45, '20%'],
];
const BR_ICON = ['IRON_INGOT', 'EMERALD', 'DIAMOND', 'ENCHANTED_DIAMOND', 'GOLD_INGOT', 'ENCHANTED_GOLD', 'NETHER_STAR', 'DRAGON_EGG'];

/** Starlyn Contests: как идут, брекеты Agatha и Miria, рекорды игрока */
export function contestsView(ctx, st) {
  const g = st.guest;
  const brOf = (pb, col) => BRACKETS.reduce((mx, b, i) => (pb >= b[col] ? i : mx), -1);
  const a = brOf(st.pb.agatha, 1), mi = brOf(st.pb.miria, 2);
  return {
    type: 'tiles', size: 'sm', show: 9,
    ...(g ? {} : { head: [{ label: tx`рекорд у Agatha`, value: st.pb.agatha ? num(st.pb.agatha) : tx`нет`, tone: st.pb.agatha ? 'good' : undefined }, { label: tx`рекорд у Miria`, value: st.pb.miria ? num(st.pb.miria) : tx`нет` }] }),
    items: [
      { key: 'rule', icon: 'WATCH', name: tx`Когда проходит`, value: tx`каждый SkyBlock-день`, text: tx`Contest идёт 20 минут. Agatha проводит его в Moonglade Marsh, Miria в Torrhus Canyon.` },
      { key: 'daily', icon: 'SAPLING', name: tx`Первые 3 контеста за день`, value: tx`+1 200 опыта HotF`, text: tx`На HotF 8 вместо опыта дают 1 200 Forest Whispers.` },
      { key: 'pa', icon: 'FIG_LOG', name: tx`Очки у Agatha`, value: tx`10 за Tree Gift`, text: tx`100 Fig Log дают 3 очка, 100 Mangrove Log дают 6. Ещё очки за охоту, рыбалку, мобов, Lushlilac и Sea Lumies.` },
      { key: 'pm', icon: 'HELIX_LOG', name: tx`Очки у Miria`, value: tx`10 за Tree Gift`, text: tx`100 Helix Log дают 9 очков. Осколки: Common 9, Uncommon 25 и больше за редкие.` },
      ...BRACKETS.map(([name, pa, pm, coupons, prize], i) => ({
        key: `b${i}`, icon: BR_ICON[i], name: i > 4 ? tx`${name} (скрытый)` : name, value: tx`${coupons} купонов`,
        ...(g ? {} : { chip: a >= i && mi >= i ? { text: tx`взят у обеих`, tone: 'good' } : a >= i ? { text: tx`взят у Agatha`, tone: 'good' } : mi >= i ? { text: tx`взят у Miria`, tone: 'good' } : null, state: a >= i && mi >= i ? 'done' : undefined }),
        facts: [[tx`Очки у Agatha`, num(pa)], [tx`Очки у Miria`, num(pm)], ...(prize ? [['Prize', tx`шанс ${prize}`]] : [])],
      })),
    ],
  };
}

// Зачем вещь из лавки: одно предложение на вещь, которой нет смысла объяснять статами
const SHOP_WHY = {
  'FROG;0': 'Питомец Frog.', 'SLOTH;0': 'Питомец Sloth, главный для Galatea.', MOONGLADE_JEWEL: 'Reforge Moonglade на топор.', SHINIEST: 'Нужен для Jade Dragon.',
  WINDING_IVY: 'Предмет питомца: +10 Sweep. Нужна веха Miria IV.', VIAL_OF_SPRING_WATER: 'Для Honeycomb Necklace и Veilshroom Bracelet.', 'FOREST_PLEDGE;3': 'Чары брони: Foraging Fortune.',
  FIGHTING_BOOSTER: 'Booster для боя.', FORAGING_FORTUNE_BOOSTER: 'Booster на топор, броню или Equipment.', RUBBER_SNORKEL: 'Для брони Snorkeling.', EXTREMELY_MILD_ADHESIVE: 'Материал для крафта.',
  'PETALFALL;1': 'Книга чар.',
};
const TREAT = /^(SMALL|MEDIUM|LARGE|GIANT)_(FROG_TREAT|SLOTH_CLAW)$/;

/** Лавка NPC из справочника: что продаёт и за сколько; ступени одной вещи собраны в одну плитку */
export function shopView(ctx, st, npcs) {
  const cat = ctx.catalog;
  if (!cat?.sources) return null;
  const rows = Object.values(cat.sources).filter(s => s.kind === 'npc_shop' && npcs.includes(s.by));
  if (!rows.length) return null;
  const costOf = s => [...(s.inputs || []).filter(i => !rows.some(r => r.output === i.id)).map(i => tx`${i.count}× ${nameOf(cat, i.id)}`), ...(s.coins ? [tx`${fmtCoins(s.coins)} монет`] : [])].join(' + ');
  const items = [];
  const seen = new Set();
  const chain = id => { // Talisman → Ring → Artifact и ступени Treat / Claw
    const up = rows.find(r => (r.inputs || []).some(i => i.id === id));
    return up ? [id, ...chain(up.output)] : [id];
  };
  for (const s of rows.sort((a, b) => npcs.indexOf(a.by) - npcs.indexOf(b.by))) {
    if (seen.has(s.output)) continue;
    const npc = npcName(cat, s.by);
    const tm = TREAT.exec(s.output);
    let ids = [s.output];
    if (tm) ids = ['SMALL', 'MEDIUM', 'LARGE', 'GIANT'].map(x => `${x}_${tm[2]}`).filter(id => rows.some(r => r.output === id));
    else if ((s.inputs || []).some(i => rows.some(r => r.output === i.id))) continue; // появится в цепочке своей первой ступени
    else ids = chain(s.output);
    ids.forEach(id => seen.add(id));
    const c = card(cat, s.output);
    const eff = c?.kind === 'shard' ? plain(shardCatalog().byId.get(s.output)?.effect) : null;
    const have = !st.guest && ids.some(id => st.own(id.split(';')[0]) || st.own(id));
    items.push({
      open: s.output, key: s.output, icon: s.output, name: tm ? nameOf(cat, s.output).replace(/^Small /, '') : nameOf(cat, s.output).replace(/^\[Lvl \{LVL\}\] /, ''), sub: npc,
      value: ids.length > 1 ? ids.map(id => costOf(rows.find(r => r.output === id))).map(x => x.replace(/× .*$/, '')).join(' / ') + ' × ' + nameOf(cat, s.inputs[0].id) : costOf(s),
      ...(have ? { chip: { text: tx`есть`, tone: 'good' } } : {}),
      text: tm ? tx`Четыре размера повышают редкость питомца у Kat.` : eff || (SHOP_WHY[s.output] ? SHOP_WHY[s.output] : ids.length > 1 ? tx`Аксессуар улучшается по ступеням за ту же цену.` : ''),
      ...(ids.length > 1 && !tm ? { path: ids.map(id => ({ id, name: nameOf(cat, id), own: !st.guest && st.own(id) ? true : undefined })) } : {}),
    });
  }
  return { type: 'tiles', size: 'sm', show: 9, items };
}

/** Tree Gifts: как считается награда и сколько подарков у игрока */
export function giftsView(ctx, st) {
  return {
    type: 'tiles', size: 'sm',
    items: [
      { key: 'r0', icon: 'BARRIER', name: tx`Срублено меньше 10% дерева`, value: tx`без награды`, text: tx`Доля считается по брёвнам, которые сломал ты.` },
      { key: 'r1', icon: 'TENDER_WOOD', name: tx`От 10%`, value: tx`обычная награда`, text: tx`Гарантированное и шанс на редкое.` },
      { key: 'r2', icon: 'TENDER_WOOD', name: tx`От 20%`, value: tx`на 50% больше`, text: tx`Больше гарантированного и выше шанс редкого.` },
      { key: 'r3', icon: 'TENDER_WOOD', name: tx`От 33%`, value: tx`двойная награда`, text: tx`Максимум. Размер дерева умножает награду ещё от 1 до 20 раз.`, state: 'next' },
      ...TREES.map(t => ({ key: t.key, icon: t.log, name: tx`${t.name} Tree Gifts`, value: st.guest ? t.whisper : num(st.gifts[t.giftKey]), text: tx`${t.zone}. Всегда Forest Essence и ${t.whisper}.`, ...(st.guest ? {} : { state: n(st.gifts[t.giftKey]) ? undefined : 'off' }) })),
    ],
  };
}

/** Дроп одного Tree Gift из справочника: одна строка на вещь, количество диапазоном */
export function giftDropRows(cat, tree) {
  const ix = catIndex(cat);
  const by = new Map();
  for (const s of ix?.dropsBy.get(tree.gift) || []) {
    const d = by.get(s.output) || { id: s.output, chance: s.chance ?? null, min: s.count || 1, max: s.count || 1, extra: s.extra || [], from: 1 };
    d.min = Math.min(d.min, s.count || 1); d.max = Math.max(d.max, s.count || 1);
    by.set(s.output, d);
  }
  return [...by.values()].map(d => ({ ...d, count: d.max, extra: d.max > d.min ? [`Drop Count: x${d.min}-${d.max}`] : [] }));
}
// Magic Find на Tree Gifts не действует: прибавку от него не показываем
export const giftDropsView = (ctx, tree) => { const rows = giftDropRows(ctx.catalog, tree); return rows.length ? { ...dropsView(ctx, rows), noMf: true } : null; };

// Уровни 51–57 (вики, Foraging): что открывает каждый. Коллекция IX — 150 000 брёвен.
const COLL_IX = 150000; // тир IX, Fig/Mangrove/Helix Log
const CAP_STEPS = [
  ['FIG_LOG', 'Коллекция Fig Log IX.'], ['MANGROVE_LOG', 'Коллекция Mangrove Log IX.'], ['HELIX_LOG', 'Коллекция Helix Log IX.'],
  ['AGATHA_COUPON', 'Веха Agatha IV: 250 купонов и 2 Prize.'], ['AGATHA_COUPON', 'Веха Agatha V: 500 купонов и 5 Prize.'],
  ['MIRIA_COUPON', 'Веха Miria IV: 250 купонов и 2 Prize.'], ['MIRIA_COUPON', 'Веха Miria V: 500 купонов и 5 Prize.'],
];

/** Что открывают уровни Foraging: вещи справочника по требованию уровня и семь шагов капа 51–57 */
export function levelsView(ctx, st) {
  const cat = ctx.catalog;
  const un = unlockItems(cat, 'skill:foraging');
  const levels = Object.keys(un).map(Number).sort((a, b) => a - b);
  if (!levels.length) return null;
  return {
    type: 'tiles', size: 'sm', show: 9,
    items: [
      ...levels.map(L => {
        const ids = notable(cat, un[L]);
        const ok = !st.guest && st.level >= L;
        return {
          key: `l${L}`, name: tx`Foraging ${L}`, sub: tx`+${L * 4} Foraging Fortune от уровня`,
          ...(st.guest ? {} : { chip: ok ? { text: tx`открыто`, tone: 'good' } : { text: tx`ещё ${L - st.level} ур.`, tone: 'muted' }, state: ok ? 'done' : undefined }),
          list: [tx`${ids.slice(0, 4).map(id => nm(ctx, id)).join(', ')}${un[L].length > 4 ? tx` и ещё ${un[L].length - 4}` : ''}`],
          items: ids,
        };
      }),
      ...CAP_STEPS.map(([icon, text], i) => {
        const col = i < 3 && !st.guest ? st.coll(icon) : null; // null — API коллекций закрыт
        const done = !!col && (col.tier >= 9 || col.amount >= COLL_IX);
        return {
          key: `cap${i}`, icon, name: tx`Кап +1`, sub: tx`уровни с 51 по 57`, text, ...(i === 0 ? { group: tx`Кап Foraging: с 50 до 57` } : {}),
          ...(!col || (!done && !col.seen) ? {} : { value: tx`${num(done ? COLL_IX : col.amount)} из ${num(COLL_IX)}`, bar: done ? 1 : bar(col.amount, COLL_IX), state: done ? 'done' : undefined }),
        };
      }),
    ],
  };
}

/** «Путь по этапам»: топоры, броня, Equipment, питомцы и аксессуары ветки Foraging из справочника */
export function forStages(ctx, st) {
  const cat = ctx.catalog;
  if (!cat?.items) return null;
  const ids = Object.values(cat.items).filter(c => (c.labels?.branch || []).includes('foraging') && c.rarity !== 'UNOBTAINABLE' && c.kind !== 'shard').map(c => c.id);
  // этап по уровню Foraging: требования вещей справочника (12–15 ранний, 20–25 средний, 30 поздний)
  const here = st.guest ? null : hereByLevel(st.level, [11, 19, 29, 49]);
  return stagesView(ctx, ids, { here, hereLabel: tx`ты здесь · Foraging ${st.level}`, kinds: ['tool', 'armor', 'equipment', 'pet', 'accessory'] });
}

/** Деньги с брёвен: цена 1 000 брёвен каждого дерева и выгодна ли переработка 160× Enchanted в материал; null без рынка */
export function logMoneyView(ctx) {
  if (noMarket(ctx)) return null;
  const rows = TREES.map(t => {
    const e = ctx.price(t.ench) || 0, mat = ctx.price(t.mat) || 0;
    return { t, e, mat, per1k: e ? e / 160 * 1000 : (ctx.price(t.log) || 0) * 1000, craft: e && mat ? mat - 160 * e : null };
  }).filter(r => r.per1k > 0);
  if (!rows.length) return null;
  const top = Math.max(...rows.map(r => r.per1k));
  const best = rows.find(r => r.per1k === top);
  return {
    type: 'tiles', size: 'sm',
    head: [{ label: tx`дороже всех сейчас`, value: tx`${best.t.name}: ~${fmtCoins(Math.round(top))} за 1 000 брёвен`, tone: 'good' }],
    items: rows.map(r => ({
      open: r.t.ench, key: r.t.key, icon: r.t.ench, name: tx`${r.t.name} Log`, value: tx`~${fmtCoins(Math.round(r.per1k))} за 1 000`, bar: r.per1k / top, state: r === best ? 'next' : undefined,
      facts: [
        [nameOf(ctx.catalog, r.t.ench) || 'Enchanted', r.e ? tx`~${fmtCoins(Math.round(r.e))}` : '—'],
        [nameOf(ctx.catalog, r.t.mat) || r.t.mat, r.mat ? tx`~${fmtCoins(Math.round(r.mat))}` : '—'],
        ...(r.craft == null ? [] : [[tx`Переработка 160× Enchanted`, r.craft > 0 ? tx`выгодна: +${fmtCoins(Math.round(r.craft))}` : tx`в убыток: ${fmtCoins(Math.round(r.craft))}`]]),
      ],
    })),
  };
}

/** Лучший питомец Foraging у игрока: для шага «что дальше» */
export const slothOf = ctx => bestPet(ctx, 'SLOTH');
