// «Шаблон гайда v1» для гайда Reforges: все reforges по виду вещи из справочника (узлы reforge:*, рёбра applies
// от Reforge Stone с ценой применения), цена и этап камня, reforges на своих вещах и совет под роль вещи.
// Правила механики сверены с вики Reforging и Reforge Stones (04.12.2026).
import { tx } from '../../i18n/msg.js';
import { fmtCoins } from './combat/util.js';
import { card, nameOf, noMarket } from './catalog-kit.js';
import { classify, bestReforge } from '../analysis/item-upgrades.js';

const n = v => Number(v || 0);
const STAGE_RU = { novice: 'Начало', early: 'Ранняя', mid: 'Середина', late: 'Поздняя', endgame: 'Endgame' };
const STAGE_ORDER = ['novice', 'early', 'mid', 'late', 'endgame'];
const STAT = { crit_chance: 'Crit Chance', crit_damage: 'Crit Damage', bonus_attack_speed: 'Attack Speed', attack_speed: 'Attack Speed', walk_speed: 'Speed', speed: 'Speed' };
const statName = k => STAT[k] || k.split('_').map(w => w[0].toUpperCase() + w.slice(1)).join(' ');
export const statsText = s => Object.entries(s || {}).filter(([, v]) => v).map(([k, v]) => `${v > 0 ? '+' : ''}${String(v).replace('.', ',')} ${statName(k)}`).join(' · ');
const modKey = s => String(s || '').toLowerCase().replace(/['’]/g, '').replace(/[\s-]+/g, '_');

/** Виды вещей: ключ, заголовок, какие appliesTo из справочника сюда идут */
export const GROUPS = [
  ['sword', 'Swords', ['SWORD', 'SWORD/ROD']],
  ['bow', 'Bows', ['BOW']],
  ['armor', 'Armor', ['ARMOR', 'HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS']],
  ['equipment', 'Equipment', ['EQUIPMENT', 'CLOAK', 'BELT', 'NECKLACE', 'GLOVES', 'BRACELET']],
  ['pickaxe', 'Pickaxes и Drills', ['PICKAXE']],
  ['axe', 'Axes', ['AXE']],
  ['farming', 'Farming Tools', ['FARMING_TOOL']],
  ['rod', 'Fishing Rods', ['ROD', 'SWORD/ROD', 'FISHING_NET']],
  ['misc', 'Только для отдельных вещей', []],
];
const PART = { HELMET: 'только шлем', CHESTPLATE: 'только нагрудник', LEGGINGS: 'только поножи', BOOTS: 'только ботинки', CLOAK: 'только плащ', BELT: 'только пояс', FISHING_NET: 'Fishing Net', VACUUM: 'Vacuum' };

const memo = new WeakMap();
/**
 * Reforges справочника. → [{ key, title, appliesTo, only[] (id вещей, если reforge для отдельных вещей), stats{RARITY: {...}},
 *   stone (id камня или null — тогда её даёт Blacksmith), applyCost, groups[] }]
 */
export function reforgeIndex(cat) {
  if (!cat?.nodes) return null;
  let list = memo.get(cat);
  if (list) return list;
  const stoneOf = new Map();
  for (const e of cat.edges || []) if (e.type === 'applies' && /^reforge:/.test(e.to)) stoneOf.set(e.to, { id: e.from.replace(/^item:/, ''), cost: Math.max(0, ...Object.values(e.costs || {}).map(n)) });
  list = [];
  for (const v of Object.values(cat.nodes)) {
    if (v.kind !== 'reforge') continue;
    const st = stoneOf.get(v.id) || null;
    const only = v.appliesTo && typeof v.appliesTo === 'object' ? v.appliesTo.internalName || [] : null;
    const at = only ? '' : String(v.appliesTo || '');
    const groups = only ? ['misc'] : GROUPS.filter(g => g[2].includes(at)).map(g => g[0]);
    list.push({ key: v.id.slice(8), title: v.title, appliesTo: at, only, stats: v.stats || {}, stone: st?.id || null, applyCost: st?.cost || 0, groups: groups.length ? groups : ['misc'] });
  }
  memo.set(cat, list);
  return list;
}

const bestRarity = r => ['LEGENDARY', 'MYTHIC', 'EPIC', 'RARE', 'UNCOMMON', 'COMMON'].find(x => r.stats[x] && Object.keys(r.stats[x]).length) || null;
const price = (ctx, id) => (noMarket(ctx) ? 0 : ctx.price(id) || 0);

/** Свои вещи с reforge: надетая броня и снаряжение, оружие и инструменты из хотбара */
export function myItems(ctx) {
  const inv = ctx.m?.inv || {};
  const out = [];
  const seen = new Set();
  const push = (it, where) => { if (it?.id && !seen.has(it.id)) { seen.add(it.id); out.push({ it, where }); } };
  for (const it of inv.armor || []) push(it, 'armor');
  for (const it of inv.equipment || []) push(it, 'equipment');
  for (const it of (inv.inventory || []).slice(0, 9)) if (it?.id && ['weapon', 'tool'].includes(card(ctx.catalog, it.id)?.kind)) push(it, 'hotbar');
  return out;
}

/** «В цифрах»: сколько своих вещей с reforge, сколько reforges и камней в справочнике */
export function reforgeStatsView(ctx) {
  const list = reforgeIndex(ctx.catalog);
  if (!list) return null;
  const mine = ctx.m?.guest ? [] : myItems(ctx);
  const with_ = mine.filter(x => x.it.reforge).length;
  const stones = list.filter(r => r.stone).length;
  return {
    type: 'stats', label: 'Reforges',
    level: { value: with_, max: mine.length || 1, progress: mine.length ? with_ / mine.length : 0, hint: tx`твоих вещей с reforge` },
    facts: [], rods: [],
    tiles: [
      { key: 'all', icon: 'DRAGON_CLAW', label: tx`reforges в справочнике`, value: list.length },
      { key: 'stones', icon: 'WITHER_BLOOD', label: tx`из Reforge Stones`, value: stones },
      { key: 'basic', label: tx`случайных у Blacksmith`, value: list.length - stones },
    ],
  };
}

// Правила — вики Reforging и Reforge Stones (04.12.2026; цена и Mining V сверены 24.12.2026: «Basic Reforges will cost the player 500 coins», 10 Coal — только до 0.28)
export const REFORGE_RULES = [
  ['Одна reforge на вещь', 'Новая reforge заменяет прежнюю. Статы работают, только пока вещь надета или в руке, и растут с редкостью вещи.'],
  ['Blacksmith: случайная', 'Blacksmith ставит случайную reforge из набора для этого вида вещи, шансы равны. Какая выпала, видно только после оплаты. Попытка стоит 500 монет, перековка открывается с Mining V.'],
  ['Reforge Stones: нужная', 'Камень даёт свою reforge, которой нет у Blacksmith. Ставится в Anvil: вещь слева, камень справа. То же меню есть в The Hex.'],
  ['Цена применения', 'Зависит от редкости камня, а не вещи: Common 5 тыс., Uncommon 25 тыс., Rare 100 тыс., Epic 250 тыс., Legendary 500 тыс., Mythic 1 млн.'],
  ['Требование скилла', 'У многих камней для применения нужен уровень Mining, у Salt Cube и Rusty Anchor — Fishing.'],
  ['Special как Mythic', 'Вещи Special и Very Special получают те же статы reforge, что и Mythic.'],
  ['Улучшение вещи', 'При крафте старшей версии reforge обычно остаётся: наведи на результат в верстаке и проверь.'],
  ['Accessories', 'Аксессуары reforge не получают: вместо этого у Maxwell выбирают Power.'],
  ['Reforge Guide', 'Команда /reforges в игре показывает все reforges и их статы. По правому клику камень показывает свои статы на каждой редкости.'],
];
export const reforgeRulesView = () => ({ type: 'tiles', size: 'sm', items: REFORGE_RULES.map(([name, text], i) => ({ key: `r${i}`, name, text })) });

/** Reforges одного вида вещи карточками: статы на Legendary, камень, цена камня и применения, этап камня */
export function groupView(ctx, group) {
  const cat = ctx.catalog;
  const list = reforgeIndex(cat);
  if (!list) return null;
  const mine = new Map();
  if (!ctx.m?.guest) for (const { it } of myItems(ctx)) if (it.reforge) mine.set(modKey(it.reforge), it);
  const rows = list.filter(r => r.groups.includes(group)).map(r => {
    const c = r.stone ? card(cat, r.stone) : null;
    return { r, c, stage: STAGE_ORDER.indexOf(c?.labels?.stage?.from), p: r.stone ? price(ctx, r.stone) : 0 };
  });
  if (!rows.length) return null;
  rows.sort((a, b) => Number(!!b.r.stone) - Number(!!a.r.stone) || b.stage - a.stage || b.p - a.p || a.r.title.localeCompare(b.r.title));
  return {
    type: 'tiles', size: 'sm', show: 6,
    items: rows.map(({ r, c, p }) => {
      const rar = bestRarity(r);
      const own = mine.get(modKey(r.title)) || mine.get(r.key);
      const part = PART[r.appliesTo];
      const req = (c?.requires || []).map(x => x.text).filter(Boolean).join(', ');
      return {
        ...(r.stone ? { open: r.stone, icon: r.stone } : {}), key: r.key, name: r.title,
        sub: r.stone ? nameOf(cat, r.stone) : 'Blacksmith',
        chip: own ? { text: tx`стоит на ${own.name || nameOf(cat, own.id)}`, tone: 'good' } : part ? { text: part, tone: 'muted' } : r.stone ? null : { text: 'случайная', tone: 'muted' },
        state: own ? 'done' : undefined,
        facts: [
          ...(rar ? [[tx`На вещи ${rar[0] + rar.slice(1).toLowerCase()}`, statsText(r.stats[rar])]] : []),
          ...(r.stone ? [[tx`Камень`, p ? tx`~${fmtCoins(p)}` : tx`нет на рынке`], [tx`Применить`, fmtCoins(r.applyCost)]] : []),
          ...(c?.labels?.stage?.from ? [[tx`Этап`, STAGE_RU[c.labels.stage.from]]] : []),
          ...(req ? [[tx`Нужно`, req]] : []),
        ],
        ...(r.only?.length ? { items: r.only.filter(id => card(cat, id)).slice(0, 7) } : {}),
      };
    }),
  };
}

const ROLE_RU = { melee: 'ближний бой', archer: 'лук', mage: 'маг', tank: 'танк', mining: 'Mining', farming: 'Farming', fishing: 'Fishing', foraging: 'Foraging' };
/** Reforges на своих вещах: что стоит сейчас и что лучше под роль вещи (расчёт — analysis/item-upgrades.js) */
export function myReforgesView(ctx) {
  if (ctx.m?.guest || !ctx.constants?.reforgestones) return null;
  const items = [];
  for (const { it } of myItems(ctx)) {
    const cls = classify(it, ctx.items?.get?.(it.id), ctx.m);
    if (!cls || !['weapon', 'armor', 'equipment', 'tool'].includes(cls.kind)) continue;
    const r = bestReforge(it, cls, { constants: ctx.constants, member: ctx.m, priceOf: id => price(ctx, id) });
    if (!r) continue;
    const ok = r.current && r.current.score >= r.best.score * 0.97;
    items.push({
      open: it.id, key: it.id, icon: it.id, name: it.name || nameOf(ctx.catalog, it.id), sub: ROLE_RU[cls.role] || '',
      chip: ok ? { text: 'лучшая под роль', tone: 'good' } : r.currentName ? { text: 'есть лучше', tone: 'warn' } : { text: 'без reforge', tone: 'warn' },
      state: ok ? 'done' : 'next',
      facts: [
        [tx`Сейчас`, r.currentName || '—'],
        ...(ok ? [] : [[tx`Лучше`, tx`${r.best.name}${r.best.cost ? tx` · ~${fmtCoins(Math.round(r.best.cost))}` : ''}`], ...(r.alternatives.length ? [[tx`Или`, r.alternatives.map(a => a.name).join(', ')]] : [])]),
      ],
      ...(!ok && r.best.stone ? { items: [r.best.stone] } : {}),
    });
  }
  if (!items.length) return null;
  items.sort((a, b) => Number(a.state === 'done') - Number(b.state === 'done'));
  const todo = items.filter(i => i.state !== 'done').length;
  return { type: 'tiles', size: 'sm', items, head: [{ label: tx`Вещей проверено`, value: tx`${items.length}` }, { label: tx`Можно улучшить`, value: tx`${todo}`, tone: todo ? 'warn' : 'good' }], todo };
}

/** Камни по этапам: сколько стоит камень вместе с применением, от дешёвых */
export function stonesMoneyView(ctx) {
  const cat = ctx.catalog;
  const list = reforgeIndex(cat);
  if (!list || noMarket(ctx)) return null;
  const rows = list.filter(r => r.stone && card(cat, r.stone)).map(r => ({ r, p: price(ctx, r.stone) })).filter(x => x.p > 0);
  if (!rows.length) return null;
  rows.sort((a, b) => b.p + b.r.applyCost - (a.p + a.r.applyCost));
  const max = rows[0].p + rows[0].r.applyCost;
  return {
    type: 'tiles', size: 'sm', show: 6,
    head: [{ label: tx`Камней с ценой`, value: tx`${rows.length}` }, { label: tx`Самый дорогой`, value: tx`${nameOf(cat, rows[0].r.stone)} · ~${fmtCoins(max)}` }],
    items: rows.map(({ r, p }) => ({
      open: r.stone, key: r.key, icon: r.stone, name: nameOf(cat, r.stone), sub: tx`reforge ${r.title}`, value: tx`~${fmtCoins(p + r.applyCost)}`, bar: (p + r.applyCost) / max,
      facts: [[tx`Камень`, tx`~${fmtCoins(p)}`], [tx`Применить`, fmtCoins(r.applyCost)]],
    })),
  };
}

export const groupTitle = key => GROUPS.find(g => g[0] === key)?.[1] || key;
