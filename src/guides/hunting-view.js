// «Шаблон гайда v1» для гайда Hunting: цифры, как устроен навык, способы охоты, инструменты цепочками,
// свои атрибуты, что качать первым, сколько осколков на уровень, фьюжн, все осколки по типам и дорогие осколки.
// Осколки, редкости, инструменты, рецепты, откуда осколок (охота, Huntrap, лавки, сундуки, Tree Gifts) и цены —
// из справочника (catalog); уровни атрибутов, Hunting Box и счётчики охот — из профиля. Рецепты фьюжна и механика
// (опыт, уровни извлечения, сколько осколков на уровень) — вики, сверено 05.12.2026.
import { tx } from '../../i18n/msg.js';
import { num, fmtCoins } from './combat/util.js';
import { card, nameOf, noMarket, stagesView, hereByLevel } from './catalog-kit.js';
import { hasItem, howText } from './gathering-util.js';
import { LEVEL_SHARDS, SYPHON_LEVEL, HUNT_XP, CATEGORY_RU, PRIORITY_FOCUS_RU, SOURCES, RENAMED } from './hunting-data.js';
import { shardWays, plain } from './foraging-view.js';

const RAR = ['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY'];
const RAR_NAME = { COMMON: 'Common', UNCOMMON: 'Uncommon', RARE: 'Rare', EPIC: 'Epic', LEGENDARY: 'Legendary' };
const RAR_ICON = { COMMON: 'IRON_INGOT', UNCOMMON: 'EMERALD', RARE: 'DIAMOND', EPIC: 'ENCHANTED_DIAMOND', LEGENDARY: 'GOLD_INGOT' };
const bar = (a, b) => (b ? Math.max(0, Math.min(1, a / b)) : 0);
const key = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]+/g, '_');
const shardPrice = (ctx, s) => (noMarket(ctx) ? 0 : ctx.price(`SHARD_${key(s.shard)}`) || ctx.price(s.id) || 0);

// Рецепт фьюжна из вики по имени осколка: «Lizard + вода Uncommon+»
const fusionByName = new Map();
for (const [name, code] of Object.entries(SOURCES)) {
  if (RENAMED[name]) continue;
  const u = code.split('|').find(t => t.startsWith('U:'));
  if (u) fusionByName.set(name, u.slice(2));
}

/** Где взять осколок: способы из справочника, рецепт фьюжна из вики */
export function whereOf(ctx, s) {
  const c = card(ctx.catalog, s.id);
  const ways = c ? shardWays(ctx, c).filter(w => w !== tx`фьюжн`) : [];
  const fusion = fusionByName.get(s.shard);
  const hasFusion = c ? (c.sources || []).some(x => x.startsWith('fusion:')) : !!fusion;
  if (fusion) ways.push(tx`фьюжн: ${fusion}`);
  else if (hasFusion && !ways.length) ways.push(tx`фьюжн, рецепт в меню Fusion Machine`);
  if (!ways.length && s.source) ways.push(s.source);
  return ways;
}

/** «В цифрах»: уровень Hunting, атрибуты, осколки в Hunting Box, охоты */
export function huntStatsView({ hl, total, opened, maxed, boxCount, boxKinds, hunts, canSyphon }) {
  const all = ['combat', 'fishing', 'forest', 'trap', 'salt'].reduce((s, k) => s + Number(hunts[k] || 0), 0);
  return {
    type: 'stats', label: 'Hunting',
    level: { value: hl, max: 50, progress: bar(hl, 50), hint: tx`+1 Hunter Fortune за уровень; Legendary извлекают с Hunting 20` },
    facts: [], rods: [],
    tiles: [
      { key: 'attrs', icon: 'HUNTING_TOOLKIT', label: tx`атрибутов открыто`, text: tx`${opened} из ${total}`, sub: tx`на максимуме: ${maxed}` },
      { key: 'box', icon: 'ENDER_CHEST', label: tx`осколков в Hunting Box`, text: num(boxCount), sub: canSyphon ? tx`можно извлечь сейчас: ${canSyphon} видов` : tx`видов: ${boxKinds}` },
      { key: 'hunts', icon: 'LEASH', label: tx`охот всего`, text: num(all), sub: tx`бой ${num(hunts.combat)} · вода ${num(hunts.fishing)} · лес ${num(hunts.forest)}` },
      { key: 'passive', icon: 'RETIA_BASICA', label: tx`ловушки и соль`, text: tx`${num(hunts.trap)} / ${num(hunts.salt)}`, sub: tx`осколки с Huntrap и под солью` },
    ],
  };
}

/** Как устроен Hunting: четыре плитки вместо абзацев */
export function basicsView() {
  return {
    type: 'tiles', size: 'sm',
    items: [
      { key: 'box', icon: 'ENDER_CHEST', name: 'Hunting Box', value: '/huntingbox', text: tx`Каждый пойманный осколок попадает сюда. Центр навыка стоит в Tangleburg на Galatea.` },
      { key: 'syphon', icon: 'PRISMARINE_SHARD', name: 'Syphon', value: tx`до X уровня`, text: tx`Извлечённый осколок растит свой атрибут. Атрибут работает всегда, в меню атрибутов его можно выключить.` },
      { key: 'types', icon: 'ABYSMAL_LASSO', name: tx`Три типа осколков`, value: tx`лес, вода, бой`, text: tx`Лесные ловит Lasso, водные Fishing Net, боевые Huntaxe вместе с Black Hole. Ещё есть ловушки, соли и фьюжн.` },
      { key: 'xp', icon: 'EXP_BOTTLE', name: tx`Опыт Hunting`, value: tx`от ${HUNT_XP.COMMON} до ${num(HUNT_XP.LEGENDARY)}`, text: tx`За пойманный осколок по редкости. Charming даёт в 10 раз больше, фьюжн в 4 раза меньше.` },
      { key: 'charm', icon: 'LEASH', name: 'Charming', value: tx`шанс с любого моба`, text: tx`Каждый уровень Hunting даёт +1 Hunter Fortune и шанс получить осколок моба при обычном убийстве.` },
    ],
  };
}

/** Способы охоты: чем ловить, как и сколько раз ловил игрок */
export function methodsView(ctx, { hunts = {}, guest = false }) {
  const m = (k, icon, name, value, text) => ({ key: k, icon, name, value, text, ...(guest ? {} : { facts: [[tx`У тебя`, num(hunts[k])]], state: Number(hunts[k]) ? undefined : 'off' }) });
  return {
    type: 'tiles', size: 'sm',
    items: [
      m('combat', 'VENATOR_GENESIS', tx`Бой`, 'Huntaxe + Black Hole', tx`Бей моба Huntaxe: он не добивает. Ниже 10% здоровья ставь Black Hole. Huntaxe берёт часть статов вставленного оружия.`),
      m('fishing', 'BASIC_FISHING_NET', tx`Вода`, 'Fishing Net', tx`Часть существ ловится сразу, у части есть здоровье: урон сети зависит от Pull.`),
      m('forest', 'ABYSMAL_LASSO', tx`Лес`, 'Lasso', tx`Брось лассо и держи взгляд на мобе, пока не кончится выносливость. Жми ПКМ на REEL. У некоторых мобов несколько полосок.`),
      m('trap', 'RETIA_BASICA', tx`Ловушка`, 'Huntrap', tx`Поставь у места появления мобов с осколками: примерно через сутки в ней будет осколок.`),
      m('salt', 'LUSHLILAC', tx`Соль`, 'Lushlilac', tx`Съешь соль и убивай мобов как обычно: маленький шанс получить их осколок. Время соли не идёт, пока ты не в игре.`),
    ],
  };
}

const FAMILIES = [
  ['lasso', 'Lasso', 'лесные осколки', c => /_LASSO$/.test(c.id)],
  ['net', 'Fishing Net', 'водные осколки', c => /_FISHING_NET$/.test(c.id)],
  ['axe', 'Huntaxe', 'боевые осколки', c => /Huntaxe/.test(c.name || '')],
  ['hole', 'Pocket Black Hole', 'добивает моба для Huntaxe', c => /POCKET_BLACK_HOLE$/.test(c.id)],
  ['trap', 'Huntrap', 'ловит сама за 8–24 часа', c => c.kind === 'trap'],
  ['salt', 'Соли', 'шанс осколка с обычных мобов', c => c.kind === 'salt'],
];
const tierOf = c => { const r = /\b(I{1,3}|IV|V|VI{0,3}|IX|X)$/.exec(c.craftReqText || ''); return r ? ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'].indexOf(r[1]) + 1 : 0; };
const SIZE = ['SMALL', 'BASIC', 'ABYSMAL', 'MEDIUM', 'LARGE', 'TURBO', 'GIGANTIC'];
const SALTS = ['LUSHLILAC', 'LUSHLILAC_BONBON', 'PRIME_LUSHLILAC_BONBON', 'EXALTED_LUSHLILAC_BONBON'];
const saltPos = id => (SALTS.indexOf(id) < 0 ? 99 : SALTS.indexOf(id));

const toolMemo = new WeakMap();
/** Инструменты охоты из справочника по семействам, от первого к лучшему */
export function huntTools(cat) {
  if (!cat?.items) return [];
  let out = toolMemo.get(cat);
  if (out) return out;
  const all = Object.values(cat.items).filter(c => c.rarity !== 'UNOBTAINABLE');
  out = FAMILIES.map(([k, name, what, test]) => ({
    key: k, name, what,
    ids: all.filter(test).sort((a, b) => (k === 'salt' ? saltPos(a.id) - saltPos(b.id) : 0) || RAR.indexOf(a.rarity) - RAR.indexOf(b.rarity) || tierOf(a) - tierOf(b) || SIZE.findIndex(x => a.id.startsWith(x)) - SIZE.findIndex(x => b.id.startsWith(x)) || a.id.localeCompare(b.id)).map(c => c.id),
  })).filter(f => f.ids.length);
  toolMemo.set(cat, out);
  return out;
}

/** Инструменты: плитка на семейство, цепочка от первого к лучшему, ✓ на своих, как получить следующий */
export function toolsView(ctx, { guest = false }) {
  const cat = ctx.catalog;
  const fams = huntTools(cat);
  if (!fams.length) return null;
  return {
    type: 'tiles',
    items: fams.map(f => {
      const own = f.ids.map(id => !guest && hasItem(ctx, id));
      const top = own.lastIndexOf(true);
      const nextId = f.ids[top + 1];
      const chain = f.key !== 'salt';
      return {
        key: f.key, icon: f.ids[Math.max(0, top)], name: f.name, sub: f.what,
        ...(guest ? {} : { chip: top < 0 ? { text: tx`нет`, tone: 'bad' } : top === f.ids.length - 1 && chain ? { text: tx`лучший`, tone: 'good' } : { text: chain ? tx`${top + 1} из ${f.ids.length}` : tx`есть`, tone: chain ? 'warn' : 'good' }, state: top === f.ids.length - 1 && chain ? 'done' : undefined }),
        ...(nextId && chain ? { hint: tx`${guest ? tx`Первый` : tx`Следующий`}: ${nameOf(cat, guest ? f.ids[0] : nextId)}. ${howText(ctx, guest ? f.ids[0] : nextId)}.` } : {}),
        path: f.ids.map((id, i) => ({ id, name: nameOf(cat, id), tag: (card(cat, id)?.craftReqText || '').replace(/^Requires: /, '') || undefined, own: own[i] ? true : undefined })),
      };
    }),
  };
}

/** Свои атрибуты не на максимуме: уровень, сколько ещё осколков, сколько лежит в Hunting Box, где взять */
export function myAttrsView(ctx, rows) {
  if (!rows.length) return null;
  return {
    type: 'tiles', size: 'sm', show: 9,
    items: rows.map(r => {
      const p = shardPrice(ctx, r.s);
      return {
        open: r.s.id, key: r.s.id, icon: r.s.id, name: r.s.name, sub: tx`${r.s.shard} Shard · ${RAR_NAME[r.s.rarity] || r.s.rarity}`,
        chip: r.inBox ? { text: tx`в коробке ×${r.inBox}`, tone: 'good' } : { text: `${r.L.level}/10`, tone: 'warn' },
        value: tx`ещё ${num(r.L.left)} до X`, bar: bar(r.L.level, 10), state: r.inBox ? 'next' : undefined,
        text: plain(r.s.effect),
        facts: [[tx`Где взять`, whereOf(ctx, r.s).slice(0, 3).join(' · ') || tx`фьюжн`], ...(p ? [[tx`До X на Bazaar`, tx`~${fmtCoins(Math.round(p * r.L.left))}`]] : [])],
      };
    }),
  };
}

/** Что качать первым: атрибут, зачем, кому, уровень игрока и где взять */
export function priorityView(ctx, prio, { focus, levelOf, guest = false }) {
  return {
    type: 'tiles', size: 'sm', show: 9,
    items: prio.map(p => {
      const L = levelOf(p.sh);
      const mine = focus.has(p.focus);
      const price = shardPrice(ctx, p.sh);
      return {
        open: p.sh.id, key: p.sh.id, icon: p.sh.id, name: p.sh.name, sub: tx`${p.sh.shard} Shard · ${PRIORITY_FOCUS_RU[p.focus]}`,
        ...(guest ? {} : { chip: L.level >= 10 ? { text: 'X', tone: 'good' } : L.level ? { text: `${L.level}/10`, tone: 'warn' } : mine ? { text: tx`твоё направление`, tone: 'good' } : null, state: L.level >= 10 ? 'done' : mine ? undefined : 'off', ...(L.level ? { bar: bar(L.level, 10) } : {}) }),
        facts: [[tx`Зачем`, p.why], [tx`Где взять`, whereOf(ctx, p.sh).slice(0, 2).join(' · ') || tx`фьюжн`], ...(price ? [[tx`Цена`, tx`~${fmtCoins(Math.round(price))}`]] : [])],
      };
    }),
  };
}

/** Сколько осколков на уровень: плитка на редкость, с какого Hunting извлекают и сколько нужно до X */
export function levelsView({ hl = 0, guest = false }) {
  return {
    type: 'tiles', size: 'sm',
    items: RAR.map(r => {
      const steps = LEVEL_SHARDS[r];
      const ok = hl >= SYPHON_LEVEL[r];
      return {
        key: r, icon: RAR_ICON[r], name: RAR_NAME[r], sub: SYPHON_LEVEL[r] ? tx`извлекать с Hunting ${SYPHON_LEVEL[r]}` : tx`извлекать сразу`,
        ...(guest ? {} : { chip: ok ? { text: tx`открыто`, tone: 'good' } : { text: tx`ещё ${SYPHON_LEVEL[r] - hl} ур.`, tone: 'bad' }, state: ok ? 'done' : undefined }),
        value: tx`${steps.reduce((a, b) => a + b, 0)} осколков до X`,
        facts: [[tx`Уровни I–V`, steps.slice(0, 5).join(' · ')], [tx`Уровни VI–X`, steps.slice(5).join(' · ')], [tx`Опыт за пойманный`, num(HUNT_XP[r])]],
      };
    }),
  };
}

/** Фьюжн: правила Fusion Machine плитками */
export function fusionView() {
  return {
    type: 'tiles', size: 'sm',
    items: [
      { key: 'where', icon: 'HUNTING_TOOLKIT', name: 'Fusion Machine', value: 'Fusion House', text: tx`Стоит в Tangleburg. Удалённо работает через Kysha по Abiphone.` },
      { key: 'how', icon: 'PRISMARINE_SHARD', name: tx`Как работает`, value: tx`2 вида осколков`, text: tx`Кладёшь два вида и выбираешь один из результатов, их бывает до трёх.` },
      { key: 'cost', icon: 'PAPER', name: tx`Сколько нужно`, value: tx`по 5 каждого вида`, text: tx`Рептилии, амфибии и Elemental идут по 2. Chameleon нужен один, и он даёт три следующих ID второго осколка.` },
      { key: 'bonus', icon: 'DIAMOND', name: tx`Двойной результат`, value: tx`шанс от 2% до 20%`, text: tx`Особые рецепты дают 2 осколка за раз. Атрибут Pure Reptile удваивает результат у рептилий.` },
      { key: 'why', icon: 'GOLD_INGOT', name: tx`Что только фьюжном`, value: 'Hunter Fortune', text: tx`Цепочка Newt, Salamander, Lizard King, Leviathan, Megalith и Hideonring для слотов Accessory Bag.` },
    ],
  };
}

/** Все осколки одного типа: плитки по редкости, уровень игрока, эффект, где взять и цена */
export function shardListView(ctx, list, { levelOf, mine, guest = false }) {
  if (!list.length) return null;
  const items = [];
  for (const r of RAR) {
    const part = list.filter(s => s.rarity === r);
    part.forEach((s, i) => {
      const n = guest ? 0 : mine(s.id);
      const L = levelOf(s);
      const p = shardPrice(ctx, s);
      items.push({
        open: s.id, key: s.id, icon: s.id, name: tx`${s.shard} Shard`, sub: s.name,
        ...(i === 0 ? { group: tx`${RAR_NAME[r]}: ${part.length}` } : {}),
        ...(guest ? {} : { chip: L.level >= 10 ? { text: 'X', tone: 'good' } : n ? { text: `${L.level}/10`, tone: 'warn' } : null, state: L.level >= 10 ? 'done' : undefined, ...(n ? { bar: bar(L.level, 10) } : {}) }),
        text: plain(s.effect),
        facts: [[tx`Где взять`, whereOf(ctx, s).slice(0, 3).join(' · ') || tx`нет данных`], ...(p ? [[tx`Цена`, tx`~${fmtCoins(Math.round(p))}`]] : [])],
      });
    });
  }
  return { type: 'tiles', size: 'sm', show: 9, items };
}

/** Дорогие осколки сейчас: что выгодно ловить на продажу; null без рынка или цен */
export function shardMoneyView(ctx, list, { limit = 12 } = {}) {
  if (noMarket(ctx)) return null;
  const rows = list.map(s => ({ s, p: shardPrice(ctx, s), ways: whereOf(ctx, s).filter(w => !/^фьюжн|^fusion/i.test(w)) })).filter(r => r.p > 0 && r.ways.length).sort((a, b) => b.p - a.p).slice(0, limit);
  if (!rows.length) return null;
  const top = rows[0].p;
  return {
    type: 'tiles', size: 'sm', show: 6,
    head: [{ label: tx`дороже всех сейчас`, value: tx`${rows[0].s.shard} Shard: ~${fmtCoins(Math.round(top))}`, tone: 'good' }],
    items: rows.map((r, i) => ({
      open: r.s.id, key: r.s.id, icon: r.s.id, name: tx`${r.s.shard} Shard`, sub: tx`${RAR_NAME[r.s.rarity] || r.s.rarity} · ${CATEGORY_RU[r.s.category] || ''}`,
      value: tx`~${fmtCoins(Math.round(r.p))}`, bar: r.p / top, state: i === 0 ? 'next' : undefined,
      facts: [[tx`Где взять`, r.ways.slice(0, 3).join(' · ')], [tx`Опыт Hunting`, num(HUNT_XP[r.s.rarity] || 0)]],
    })),
  };
}

/** «Путь по этапам»: инструменты охоты и Equipment ветки Hunting из справочника */
export function huntStages(ctx, { hl = 0, guest = false }) {
  const cat = ctx.catalog;
  if (!cat?.items) return null;
  const ids = Object.values(cat.items).filter(c => (c.labels?.branch || []).includes('hunting') && c.kind !== 'shard' && c.rarity !== 'UNOBTAINABLE').map(c => c.id);
  // этап по уровню Hunting: пороги извлечения осколков (5, 10, 15, 20)
  const here = guest ? null : hereByLevel(hl, [4, 9, 14, 19]);
  return stagesView(ctx, ids, { here, hereLabel: tx`ты здесь · Hunting ${hl}`, kinds: ['tool', 'trap', 'deployable', 'equipment', 'salt'] });
}
