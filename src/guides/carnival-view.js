// Гайд Carnival по «Шаблону гайда v1»: блоки плитками.
// Из справочника: маски Carnival (цена в Carnival Tokens у Doug, статы и способность текстом игры, карточка по нажатию),
// мобы, с которых падает Carnival Ticket. Из NEU constants/carnivalshops.json: перки Events Shop и цены тиров.
// По вики (сверено 05.12.2026, hypixelskyblock.minecraft.wiki/w/Carnival, /Doug, /Carnival_Ticket): правила и очки
// мини-игр, цели Chantelle и награды, откуда берутся Carnival Tickets, что даёт каждый тир перка.
import { tx } from '../../i18n/msg.js';
import { card, nameOf } from './catalog-kit.js';
import { fmt, plural, hasItem } from './gathering-util.js';

export const TICKETS_PER_GAME = 5;
export const POINTS_PER_TOKEN = 100;

/** Вики: мини-игры */
export const GAMES = [
  { key: 'fruit', name: 'Fruit Digging', npc: 'Carnival Pirateman', tool: 'CARNIVAL_SHOVEL', time: '5 минут, 15 копков',
    text: 'Поле песка 7×7: 34 фрукта, 10 бомб и 5 Rum. Лопата подсказывает одним из трёх режимов: Mines, Anchor или Treasure.' },
  { key: 'fish', name: 'Catch a Fish', npc: 'Carnival Fisherman', tool: 'CARNIVAL_FISHING_ROD', time: '100 секунд',
    text: 'Зацепи рыбу и держи правую кнопку, пока полоска не заполнится. Серия без промахов даёт до +50 очков за рыбу.' },
  { key: 'zombie', name: 'Zombie Shootout', npc: 'Carnival Cowboy', tool: 'CARNIVAL_DART_TUBE', time: '100 секунд',
    text: 'Стреляй по зомби на двух платформах и по загоревшимся Redstone Lamp. Патроны не кончаются.' },
];
/** Вики: очки. [название, очки, подпись, пояснение] */
const SCORES = {
  fruit: [
    ['Dragonfruit', 1200, '1 на поле', ''], ['Durian', 800, '2 на поле', 'Следующий копок приносит вдвое меньше очков.'],
    ['Mango', 300, '10 на поле', ''], ['Cherry', 200, '2 на поле', '+300 очков за каждую Cherry, найденную раньше.'],
    ['Pomegranate', 200, '4 на поле', 'Следующий копок приносит в 1,5 раза больше очков.'], ['Coconut', 200, '3 на поле', 'Следующая бомба не взорвётся.'],
    ['Watermelon', 100, '4 на поле', 'Открывает случайный соседний фрукт за половину его очков и не тратит копок.'],
    ['Apple', 0, '8 на поле', '+100 очков за каждое Apple, найденное раньше.'],
    ['Bomb', null, '10 на поле', 'Уничтожает ещё не открытые фрукты в квадрате 3×3.'], ['Rum', null, '5 на поле', 'Следующий копок без подсказки лопаты.'],
  ],
  fish: [
    ['Yellow Fish', 200, '10% рыб', 'Полоска заполняется медленнее всего.'], ['Blue Fish', 100, '30% рыб', ''], ['Red Fish', 50, '60% рыб', 'Полоска заполняется быстрее всего.'],
    ['Catch Streak', null, 'до +50 за рыбу', '+5 очков за каждую рыбу подряд и шанс 10% на двойные очки. Сбрасывается после промаха или 3 секунд без рыбы.'],
  ],
  zombie: [
    ['Diamond Zombie', 120, 'живёт 4 с', ''], ['Redstone Lamp', 100, 'горит 6 с', 'Очки ×1,2 на следующие 6 секунд.'], ['Gold Zombie', 80, 'живёт 5 с', ''],
    ['Iron Zombie', 50, 'живёт 6 с', ''], ['Leather Zombie', 30, 'живёт 7 с', ''], ['Baby Zombie', null, 'шанс 10%', 'Любой зомби может появиться маленьким: бежит быстрее и даёт вдвое больше очков.'],
  ],
};
/** Вики: цели Chantelle — [игра, цель, Carnival Tokens]; за каждую ещё 5 Carnival Tickets */
export const GOALS = [
  ['fruit', 'Сыграть 3 игры', 50], ['fruit', 'Набрать 3 000 очков за игру', 50], ['fruit', 'Выкопать 3 Apple за игру', 100], ['fruit', 'Выкопать 5 разных фруктов за игру', 100], ['fruit', 'Выкопать Dragonfruit', 100],
  ['fish', 'Сыграть 3 игры', 50], ['fish', 'Набрать 3 000 очков за игру', 50], ['fish', 'Поймать 30 рыб за игру', 100], ['fish', 'Поймать 5 Yellow Fish за игру', 100], ['fish', 'Серия Catch Streak из 5 рыб', 100],
  ['zombie', 'Сыграть 3 игры', 50], ['zombie', 'Набрать 3 000 очков за игру', 50], ['zombie', 'Подстрелить 60 зомби за игру', 100], ['zombie', 'Подстрелить 5 Diamond Zombie за игру', 100], ['zombie', 'Попасть в 5 Redstone Lamp за игру', 100],
];
export const GOAL_TOKENS = GOALS.reduce((s, g) => s + g[2], 0);
export const GOAL_TICKETS = GOALS.length * 5;
/** Вики: откуда Carnival Ticket — [что, сколько, пояснение] */
const TICKETS = [
  ['Carnival Leader', '25 в день', 'Бесплатно раз в реальные сутки, пока идёт Carnival.'],
  ['Цели Chantelle', '5 за цель', 'До 75 за год Carnival.'],
  ["Jacob's Farming Contest", '1–3 за медаль', 'Bronze и Silver дают 1, Gold и Platinum 2, Diamond 3.'],
  ['Spooky Festival', '5–50 за место', 'По итоговому рангу: от 5 за Wood до 35 за Emerald, топ-50 получает 50.'],
  ['Harvest Feast', '5 за веху', 'За каждую веху Harvest Feast.'],
  ['Chantelle на Garden', '5 за визит', 'Награда посетителя Garden.'],
  ['Party Chest', '2–4 броска', 'С перком Foxy A Time for Giving: шанс 20,7% на билет за бросок.'],
];
const EVENT_NAME = { Fishing_Festival: 'Fishing Festival', Mining_Fiesta: 'Mining Fiesta', Mythological_Ritual: 'Mythological Ritual', Spooky_Festival: 'Spooky Festival', Season_of_Jerry: 'Season of Jerry', Harvest_Feast: 'Harvest Feast' };
const EVENT_ORDER = Object.keys(EVENT_NAME);
/** Вики: что даёт перк и значения по тирам */
const PERK = {
  'Fishing Prodigy': ['Fishing Wisdom на Fishing Festival', ['+2', '+4', '+6', '+8', '+10']],
  'Shark Sonar': ['шанс поймать акулу на Fishing Festival', ['+1%', '+2%', '+3%', '+4%', '+5%']],
  'Denture Collector': ['Magic Find по акулам', ['+1', '+2', '+3']],
  'Elasmobranchii Affinity': ['шанс на +1 Shark Fin с акулы', ['+50%', '+100%']],
  'Refined Mind': ['шанс Refined Mineral и Glossy Gemstone на Mining Fiesta', ['+2%', '+4%', '+6%', '+8%', '+10%']],
  'Fortunate Festivity': ['Mining Fortune на Mining Fiesta', ['+5', '+10', '+15', '+20', '+25']],
  'Powder Hoarder': ['Mithril, Gemstone и Glacite Powder на Mining Fiesta', ['+2%', '+4%', '+6%']],
  'Titanium Tenacity': ['шанс Titanium на Mining Fiesta', ['+3%', '+6%']],
  'Storied Stinger': ['урон по Mythological-мобам', ['+5%', '+10%', '+15%', '+20%', '+25%']],
  'Deadly Greed': ['монеты из Griffin Burrows', ['+2%', '+4%', '+6%', '+8%', '+10%']],
  "Diana's Favor": ['Magic Find по Mythological-мобам', ['+1', '+2', '+3']],
  'Elusive Hunter': ['Tracking при раскопке Griffin Burrows', ['+2,5', '+5']],
  'Candy Scavenger': ['Candy из всех источников на Spooky Festival', ['+2%', '+4%', '+6%', '+8%', '+10%']],
  'Spooky Savant': ['шанс Spooky Sea Creatures на Spooky Festival', ['+1%', '+2%', '+3%', '+4%', '+5%']],
  'Purple Vogue': ['шанс, что Green Candy выпадет как Purple Candy', ['+1%', '+2%', '+3%']],
  'Trick or Treat Enthusiast': ['шанс Trick or Treat Chest и Party Chest', ['+0,5%', '+1%']],
  'Icy Hook': ["Sea Creature Chance на Jerry's Workshop", ['+0,5', '+1', '+1,5', '+2', '+2,5']],
  'Present Connoisseur': ['Gifts из всех источников в Season of Jerry', ['+2%', '+4%', '+6%', '+8%', '+10%']],
  'Professional Gifter': ['монеты и опыт скиллов из Gifts', ['+5%', '+10%']],
  'Red Fad': ['шанс, что Gift выпадет как Red Gift', ['+1%', '+2%', '+3%']],
  'Natural Talent': ['шанс Seasoning на Harvest Feast', ['+1%', '+2%', '+3%', '+4%', '+5%']],
  'Fortunate Feasting': ['Farming Fortune на Harvest Feast', ['+5', '+10', '+15', '+20', '+25']],
  'Feast Crashers': ['Bonus Pest Chance на Harvest Feast', ['+2', '+4', '+6']],
  Leftovers: ['Feast Flask за последний Donation Tier Harvest Feast', ['+1', '+2']],
};
const STAT = { health: 'Health', foraging_fortune: 'Foraging Fortune', walk_speed: 'Speed', intelligence: 'Intelligence', accessory_power: 'Accessory Power', defense: 'Defense', strength: 'Strength' };
const sum = a => a.reduce((s, x) => s + x, 0);

/** Маски из справочника: всё, что Doug продаёт за Carnival Tokens */
export function maskIndex(cat) {
  const out = [];
  for (const it of Object.values(cat?.items || {})) {
    const shop = (it.sources || []).map(s => cat.sources?.[s]).find(s => s?.kind === 'npc_shop' && s.by === 'DOUG_NPC');
    const tokens = shop?.inputs?.find(i => i.id === 'SKYBLOCK_CARNIVAL_POINT')?.count || 0;
    if (tokens) out.push({ id: it.id, tokens, bag: it.id === 'CARNIVAL_MASK_BAG', item: it });
  }
  return out.sort((a, b) => a.tokens - b.tokens || a.id.localeCompare(b.id));
}

/** Перки Events Shop из NEU: событие, название, цены тиров */
export function perkIndex(shops) {
  const src = shops?.carnivalTokenShops || {};
  const keys = [...EVENT_ORDER.filter(k => src[k]), ...Object.keys(src).filter(k => !EVENT_ORDER.includes(k))];
  return keys.map(k => ({ key: k, name: EVENT_NAME[k] || k.replace(/_/g, ' '), perks: Object.values(src[k]).map(p => ({ name: p.name, costs: p.costs || [], total: sum(p.costs || []) })) }));
}

/** «В цифрах»: маски, цена игры, Tokens за очки, цели за год, цена всего магазина */
export function carnivalStatsView(ctx, masks, perks, { guest = false } = {}) {
  const wear = masks.filter(x => !x.bag);
  const own = guest ? 0 : wear.filter(x => hasItem(ctx, x.id)).length;
  const maskCost = sum(masks.map(x => x.tokens));
  const perkCost = sum(perks.flatMap(e => e.perks.map(p => p.total)));
  return {
    type: 'stats', label: tx`Маски Carnival`,
    level: { value: own, max: wear.length || 6, progress: wear.length ? own / wear.length : 0, hint: guest ? tx`продаёт Doug за Carnival Tokens` : own >= wear.length && wear.length ? tx`все маски куплены` : tx`в инвентаре и хранилищах, без Carnival Mask Bag` },
    facts: [], rods: [],
    tiles: [
      { key: 'game', icon: 'CARNIVAL_TICKET', label: tx`Одна игра`, text: tx`${TICKETS_PER_GAME} Tickets`, sub: tx`1 Carnival Token за каждые ${POINTS_PER_TOKEN} очков` },
      { key: 'goals', icon: 'BOOK_AND_QUILL', label: tx`Цели за год`, text: tx`${fmt(GOAL_TOKENS)} Tokens`, sub: tx`${GOALS.length} целей и ещё ${GOAL_TICKETS} Carnival Tickets` },
      { key: 'masks', icon: 'CARNIVAL_MASK_BAG', label: tx`Все маски и сумка`, text: tx`${fmt(maskCost)} Tokens`, sub: tx`${wear.length} масок и Carnival Mask Bag` },
      { key: 'perks', icon: 'ENCHANTED_BOOK', label: tx`Все перки ивентов`, text: tx`${fmt(perkCost)} Tokens`, sub: tx`${sum(perks.map(e => e.perks.length))} ${plural(sum(perks.map(e => e.perks.length)), 'перк', 'перка', 'перков')} для ${perks.length} ивентов` },
    ],
  };
}

/** Три мини-игры: NPC, инструмент, время */
export function gamesView(ctx) {
  const cat = ctx.catalog;
  return {
    type: 'tiles', size: 'sm',
    items: GAMES.map(g => ({
      key: g.key, name: g.name, value: g.time, text: g.text,
      ...(!cat?.items || card(cat, g.tool) ? { icon: g.tool, open: g.tool } : {}),
      facts: [[tx`NPC`, g.npc], [tx`Инструмент`, cat?.items ? nameOf(cat, g.tool) : g.tool]],
    })),
  };
}

/** Очки по играм */
export function scoresView() {
  const items = [];
  for (const g of GAMES) {
    SCORES[g.key].forEach(([name, pts, sub, text], i) => items.push({
      key: `${g.key}-${name}`, name, sub, ...(pts != null ? { value: tx`${fmt(pts)} очков` } : {}), ...(text ? { text } : {}),
      ...(i === 0 ? { group: g.name } : {}),
    }));
  }
  return { type: 'tiles', size: 'sm', items };
}

/** Цели Chantelle по играм */
export function goalsView() {
  const items = [];
  for (const g of GAMES) {
    GOALS.filter(x => x[0] === g.key).forEach(([, goal, tokens], i) => items.push({
      key: `${g.key}-${i}`, name: goal, value: tx`${tokens} Tokens`, sub: tx`и 5 Carnival Tickets`, ...(i === 0 ? { group: g.name } : {}),
    }));
  }
  return { type: 'tiles', size: 'sm', head: [{ label: tx`Все цели`, value: tx`${fmt(GOAL_TOKENS)} Tokens и ${GOAL_TICKETS} Tickets`, tone: 'good' }], items };
}

/** Откуда Carnival Ticket: вики и мобы из справочника */
export function ticketsView(ctx) {
  const cat = ctx.catalog;
  const items = TICKETS.map(([name, value, text]) => ({ key: name, name, value, text }));
  const mobs = [...new Set((card(cat, 'CARNIVAL_TICKET')?.sources || []).map(s => cat.sources?.[s]).filter(s => s?.kind === 'drop' && s.by)
    .map(s => String(cat.nodes?.[`mob:${s.by}`]?.name || '').trim()).filter(Boolean))];
  if (mobs.length) items.push({ key: 'mobs', name: tx`Мобы`, value: tx`дроп`, text: mobs.join(', ') });
  return { type: 'tiles', size: 'sm', items };
}

/** Маски: цена, статы, способность текстом игры */
export function masksView(ctx, masks, { guest = false } = {}) {
  if (!masks.length) return null;
  const cat = ctx.catalog;
  return {
    type: 'tiles', size: 'sm',
    items: masks.map(x => {
      const it = x.item;
      const ab = (it.abilities || [])[0];
      const stats = Object.entries(it.stats || {}).map(([k, v]) => tx`+${v} ${STAT[k] || k}`).join(', ');
      const fx = x.bag ? (it.effects || []).filter(e => /^Holds/.test(e)).join(' ') : ab ? tx`${ab.name}: ${ab.desc}` : (it.effects || [])[0] || '';
      return {
        key: x.id, icon: x.id, open: x.id, name: nameOf(cat, x.id), value: tx`${fmt(x.tokens)} Tokens`, text: fx,
        ...(!guest && hasItem(ctx, x.id) ? { state: 'done', chip: { text: tx`есть`, tone: 'good' } } : {}),
        ...(stats ? { facts: [[tx`Статы`, stats]] } : {}),
      };
    }),
  };
}

/** Перки Events Shop по ивентам: что даёт тир и сколько стоит */
export function perksView(perks) {
  if (!perks.length) return null;
  const items = [];
  for (const e of perks) {
    e.perks.forEach((p, i) => {
      const [what, vals] = PERK[p.name] || ['', []];
      const top = vals[vals.length - 1] || '';
      items.push({
        key: `${e.key}-${p.name}`, name: p.name, value: tx`${fmt(p.total)} Tokens`, sub: tx`${p.costs.length} ${plural(p.costs.length, 'тир', 'тира', 'тиров')}`,
        ...(what ? { text: tx`До ${top}: ${what}.` } : {}),
        ...(i === 0 ? { group: tx`${e.name}: ${fmt(sum(e.perks.map(x => x.total)))} Tokens` } : {}),
        facts: [[tx`Цена тиров`, p.costs.map(fmt).join(' / ')], ...(vals.length ? [[tx`По тирам`, vals.join(' / ')]] : [])],
      });
    });
  }
  return { type: 'tiles', size: 'sm', show: 12, items };
}
