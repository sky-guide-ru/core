// Гайд Chocolate Factory по «Шаблону гайда v1»: блоки плитками.
// Из справочника: предметы Chocolate Shop (название, эффект текстом игры, этап, карточка по нажатию), кролики фракций и их цена.
// Из NEU constants/hoppity.json: кролики по редкостям, бонус за кролика, особые бонусы Mythic, множитель престижа, аксессуары.
// Из SkyHanni (analysis/data/chocolate.json): резиденты, места яиц, вехи фабрики и магазина, цены слотов Rabbit Hitman.
// По вики (сверено 05.12.2026, hypixelskyblock.minecraft.wiki/w/Chocolate_Factory, /Chocolate_Rabbits, /Chocolate_Eggs,
// /Hoppity's_Hunt): престижи, цены улучшений, цены и лимиты Chocolate Shop, бродячие и золотые кролики, расписание яиц,
// Chocolate за повтор, тиры фракций, Chocobits, что ещё ускоряет фабрику.
import { tx } from '../../i18n/msg.js';
import { card, nameOf, stageOf, STAGE_RU } from './catalog-kit.js';
import { fmt, short, plural, hasItem } from './gathering-util.js';
import { PRESTIGES, TIME_TOWER_MAX, SHRINE_COSTS, COACH_COSTS, HITMAN_SLOTS, CF, employeeCostTo, towerCost } from '../analysis/chocolate.js';

const bar = (a, b) => (b ? Math.max(0, Math.min(1, a / b)) : 0);
const snake = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
const mult = x => tx`${String(Math.round(x * 1000) / 1000).replace('.', ',')}×`;
const B = 1e9, MLN = 1e6;

export const RARITIES = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic', 'divine'];
const RAR_NAME = { common: 'Common', uncommon: 'Uncommon', rare: 'Rare', epic: 'Epic', legendary: 'Legendary', mythic: 'Mythic', divine: 'Divine' };
/** Вики: с какого уровня фабрики выпадает редкость, Chocolate за повтор (секунд производства), бродячий кролик (шанс, секунд) */
const RAR_WIKI = {
  common: { level: 1, dup: 150, stray: [60.38, 5] }, uncommon: { level: 1, dup: 300, stray: [24.83, 7] },
  rare: { level: 2, dup: 750, stray: [9.93, 10] }, epic: { level: 3, dup: 1500, stray: [2.98, 15] },
  legendary: { level: 4, dup: 4000, stray: [0.99, 20] }, mythic: { level: 5, dup: 8000, stray: [0.4, 30] },
  divine: { level: 6, dup: 15000, stray: [0.099, 50] },
};
/** Вики: потолок редкости по уровню фабрики и что открывает уровень */
const LEVEL_RARITY = { 1: 'Uncommon', 2: 'Rare', 3: 'Epic', 4: 'Legendary', 5: 'Mythic', 6: 'Divine и Chocobits' };
const LEVEL_UNLOCK = { 2: 'Time Tower', 3: 'Rabbit Shrine', 4: 'Coach Jackrabbit', 5: 'Rabbit Faction', 6: 'Divine-кролики и Chocobits' };
/** Вики: бонусы Mythic-кроликов */
const MYTHIC = {
  dante: '+50 Chocolate в секунду', einstein: 'Заряд Time Tower копится 7 часов вместо 8', galaxy: '+0,05× к множителю',
  king: 'Повторы кроликов дают на 30% больше Chocolate', mu: '+0,7× к множителю, пока работает Time Tower',
  napoleon: '+10% к шансу кроликов от Rare и выше', omega: 'Золотые кролики вдвое чаще', sigma: '+5 Chocolate в секунду за каждого Mythic-кролика',
  zest_zephyr: '+30 Chocolate в секунду и +0,03× к множителю', zeta: 'Улучшения сотрудников дешевле на 1%', zorro: "Открывает Zorro's Cape в Chocolate Shop",
};
const MYTHIC_FROM = { zest_zephyr: 'веха фабрики 700 млрд', zeta: 'веха Chocolate Shop 250 млн', mu: 'веха Chocolate Shop 25 млрд', sigma: 'веха Chocolate Shop 300 млрд', omega: 'веха Chocolate Shop 800 млрд' };
/** Вики: Chocolate Shop — [id, уровень фабрики, цена, нужен предмет, в год] */
export const SHOP = [
  ['SUPREME_CHOCOLATE_BAR', 1, 2 * MLN, null, 500], ['EGGLOCATOR', 1, 7.5 * MLN, null, 1],
  ['NIBBLE_CHOCOLATE_STICK', 2, 250 * MLN, null, 1], ['SMOOTH_CHOCOLATE_BAR', 2, B, 'NIBBLE_CHOCOLATE_STICK', 1],
  ['ATTRIBUTE_SHARD_HITMAN_COOLDOWN;1', 2, B, null, 24], ['RICH_CHOCOLATE_CHUNK', 3, 2 * B, 'SMOOTH_CHOCOLATE_BAR', 1],
  ['GANACHE_CHOCOLATE_SLAB', 3, 3 * B, 'RICH_CHOCOLATE_CHUNK', 1], ['ATTRIBUTE_SHARD_LEGENDARY_RABBIT_LUCK;1', 3, 4 * B, null, 18],
  ['PRESTIGE_CHOCOLATE_REALM', 4, 4.5 * B, 'GANACHE_CHOCOLATE_SLAB', 1], ['DARK_CACAO_TRUFFLE', 4, 2.5 * B, null, 3],
  ['ATTRIBUTE_SHARD_MYTHIC_RABBIT_LUCK;1', 4, 10 * B, null, 12], ['CHOCOLATE_FACTORY_BARN_SKIN', 5, 7 * B, null, 1],
  ['PET_ITEM_CHOCOLATE_SYRINGE', 5, 10 * B, null, 1], ['CHOCO_RABBIT_PERSONALITY', 5, 2.5 * B, null, 2],
  ['ATTRIBUTE_SHARD_DIVINE_RABBIT_LUCK;1', 5, 20 * B, null, 6], ['ZORROS_CAPE', 5, 20 * B, null, 1],
  ['DYE_CHOCOLATE', 6, 40 * B, null, 4], ['STEAMED_CHOCOLATE_FISH', 6, 50 * B, null, 1], ['HOT_CHOCOLATE_MIXIN', 6, 1.5 * B, null, 4],
];
/** В справочнике текст этих осколков оборван: эффект по вики */
const SHOP_TEXT = {
  'ATTRIBUTE_SHARD_LEGENDARY_RABBIT_LUCK;1': 'Атрибут Legendary Rabbit Luck: выше шанс найти Legendary-кролика.',
  'ATTRIBUTE_SHARD_MYTHIC_RABBIT_LUCK;1': 'Атрибут Mythic Rabbit Luck: выше шанс найти Mythic-кролика.',
  'ATTRIBUTE_SHARD_DIVINE_RABBIT_LUCK;1': 'Атрибут Divine Rabbit Luck: выше шанс найти Divine-кролика.',
};
const CHAIN = ['NIBBLE_CHOCOLATE_STICK', 'SMOOTH_CHOCOLATE_BAR', 'RICH_CHOCOLATE_CHUNK', 'GANACHE_CHOCOLATE_SLAB', 'PRESTIGE_CHOCOLATE_REALM'];
const SHOP_NOTE = { ZORROS_CAPE: 'нужен Mythic-кролик Zorro', STEAMED_CHOCOLATE_FISH: 'нужен кролик Rabbit the Fish' };
/** Вики: золотые кролики — [название, шанс %, уровень фабрики, что даёт] */
const GOLDEN = [
  ['Jackpot', 36.84, 1, 'Chocolate за 480 секунд производства'], ['Side Dish', 21.05, 1, 'Открывает яйцо, в нём может быть резидент другого острова'],
  ['Chocolate Mountain', 10.53, 2, 'Chocolate за 1500 секунд производства'], ['El Dorado', 10.53, 3, 'Chocolate за 10 секунд, на третий раз — Legendary-кролик El Dorado'],
  ['Stampede', 10.53, 1, '10 бродячих кроликов сразу'], ['Golden Click', 10.53, 4, '+5 Chocolate в секунду до конца игрового года, складывается'],
];
/** Вики: тиры фракции — [потолок редкости, цена] */
export const FACTION_TIERS = [['Common', B], ['Uncommon', 2.5 * B], ['Rare', 5 * B], ['Epic', 7.5 * B], ['Legendary', 10 * B]];
/** Вики: что ещё ускоряет фабрику, кроме сотрудников и кроликов */
const BOOSTS = [
  ['BOOSTER_COOKIE', 'Booster Cookie', '+0,25×', 'Пока действует Cookie Buff.'],
  ['HOT_CHOCOLATE_MIXIN', 'Hot Chocolate Mixin', '+0,05×', 'Добавляется в God Potion, 36 часов.'],
  ['RABBIT;5', 'Rabbit Pet (Mythic)', '+0,05×', 'И на 33% больше Chocolate за повторы кроликов. Mythic делает Kat с Chocolate Syringe.'],
  ['ATTRIBUTE_SHARD_CHOCOLATE_SPEED;1', 'Chocolate Speed X', '+0,025×', 'Атрибут Bunbun Shard, Hunting.'],
  ['ATTRIBUTE_SHARD_RABBIT_CREW;1', 'Rabbit Crew X', '+50 в секунду', 'Атрибут Carrot King Shard, Hunting.'],
  ['ATTRIBUTE_SHARD_RABBIT_YOUTH;1', 'Rabbit Youth X', '+10 уровней', 'Атрибут Chocobun Shard: только Rabbit Bro, Cousin и Sis.'],
  ['PRESTIGE_CHOCOLATE_REALM', 'Prestige Chocolate Realm', '+50 в секунду', 'Аксессуар из Chocolate Shop, младшие в цепочке дают от +10.'],
  [null, 'Chocobits', '+0,2× за каждого', 'Особые кролики с уровня фабрики 6, живут до конца игрового года; продление 1 млн монет.'],
];

/** Сколько ждать Chocolate при скорости cps: «3 ч», «2 дн.» */
export function waitText(amount, cps) {
  if (!(cps > 0) || !(amount > 0)) return '';
  const h = amount / cps / 3600;
  if (h < 1) return tx`${Math.max(1, Math.round(h * 60))} мин`;
  if (h < 48) return tx`${Math.round(h)} ч`;
  return tx`${Math.round(h / 24)} дн.`;
}

/**
 * Скорость фабрики по профилю: сотрудники, найденные кролики (бонус по редкости из NEU), особые Mythic, аксессуар,
 * множитель престижа и Coach Jackrabbit. Без Booster Cookie, питомца, атрибутов, Chocobits и Time Tower: их нет в профиле.
 */
export function factorySpeed(ctx, ch, a, hop) {
  const found = new Set((ch.found || []).map(snake));
  const byRarity = {};
  let base = a.baseCps, m = 1 + (hop?.prestigeMultipliers?.[a.prestige] ?? (PRESTIGES[a.prestige]?.mult || 1) - 1), matched = 0, mythics = 0;
  for (const r of RARITIES) {
    const R = hop?.rarities?.[r];
    const list = R?.rabbits || [];
    const have = list.filter(n => found.has(n));
    byRarity[r] = { total: list.length, found: have.length, chocolate: R?.chocolate || 0, multiplier: R?.multiplier || 0, have: new Set(have) };
    matched += have.length;
    base += have.length * (R?.chocolate || 0);
    m += have.length * (R?.multiplier || 0);
    if (r === 'mythic') mythics = have.length;
  }
  for (const [n, s] of Object.entries(hop?.special || {})) if (found.has(n)) { base += s.chocolate || 0; m += s.multiplier || 0; }
  if (found.has('sigma')) base += 5 * mythics;
  let talisman = 0;
  for (const [id, v] of Object.entries(hop?.talisman || {})) if (v > talisman && hasItem(ctx, id)) talisman = v;
  base += talisman;
  m += 0.01 * (ch.coach || 0);
  // Имена кроликов в профиле не совпали со списком NEU — скорость по редкостям не посчитать
  const known = matched > 0 || !(ch.rabbits > 0);
  return { known: !!hop?.rarities && known, base, mult: m, cps: base * m, byRarity, found, talisman };
}

/** «В цифрах»: уровень фабрики, кролики, скорость, Chocolate за всё время, запас до потолка */
export function chocolateStatsView(ch, a, sp) {
  const P = PRESTIGES[a.prestige] || PRESTIGES[1];
  const next = PRESTIGES[a.prestige + 1];
  const since = ch.sincePrestige || 0;
  return {
    type: 'stats', label: tx`Уровень фабрики`,
    level: { value: a.prestige, max: CF.maxPrestige, progress: next ? bar(since, next.need) : 1,
      hint: next ? (since >= next.need ? tx`можно поднять до ${a.prestige + 1}` : tx`до уровня ${a.prestige + 1} ещё ${short(next.need - since)}`) : tx`максимальный уровень` },
    facts: [], rods: [],
    tiles: [
      { key: 'rabbits', icon: 'RABBIT_FOOT', label: tx`Кролики`, text: tx`${fmt(ch.rabbits || 0)} из ${fmt(CF.maxRabbits)}`, sub: tx`каждый новый навсегда ускоряет фабрику` },
      sp.known
        ? { key: 'cps', icon: 'COOKIE', label: tx`Chocolate в секунду`, text: fmt(sp.cps), sub: tx`${fmt(sp.base)} × ${mult(sp.mult)}, без временных ускорений` }
        : { key: 'mult', icon: 'COOKIE', label: tx`Множитель уровня`, text: mult(P.mult), sub: tx`сотрудники дают ${fmt(a.baseCps)} Chocolate в секунду` },
      { key: 'total', icon: 'INK_SACK-3', label: tx`Chocolate за всё время`, text: short(ch.total || 0), sub: tx`открывает кроликов-вехи` },
      { key: 'now', icon: 'CHEST', label: tx`Chocolate сейчас`, text: short(ch.chocolate || 0), sub: tx`потолок фабрики ${short(P.maxChocolate)}` },
    ],
  };
}

/** Уровни фабрики: сколько нужно, множитель, кап сотрудников, потолок Chocolate, редкость кроликов */
export function prestigeView(ch, a, { guest = false } = {}) {
  const since = ch.sincePrestige || 0;
  return {
    type: 'tiles', size: 'sm',
    items: Object.entries(PRESTIGES).map(([k, p]) => {
      const lvl = Number(k);
      const isNext = lvl === a.prestige + 1;
      return {
        key: `p${lvl}`, name: tx`Уровень ${lvl}`, value: mult(p.mult),
        sub: LEVEL_UNLOCK[lvl] ? tx`открывает: ${LEVEL_UNLOCK[lvl]}` : tx`стартовый уровень`,
        ...(guest ? {} : lvl === a.prestige ? { state: 'done', chip: { text: tx`ты здесь`, tone: 'good' } } : lvl < a.prestige ? { state: 'done' } : isNext ? { state: 'next', bar: bar(since, p.need) } : {}),
        facts: [
          ...(p.need ? [[tx`Нужно Chocolate`, isNext && since < p.need ? tx`${short(p.need)}, осталось ${short(p.need - since)}` : short(p.need)]] : []),
          [tx`Кап сотрудников`, String(p.cap)], [tx`Потолок Chocolate`, short(p.maxChocolate)], [tx`Кролики до`, LEVEL_RARITY[lvl]],
        ],
      };
    }),
  };
}

/** Сотрудники: уровень из капа, Chocolate до капа и прибавка */
export function employeesView(a, sp, { guest = false } = {}) {
  if (guest) {
    return { type: 'tiles', size: 'sm', items: a.employees.map(e => ({ key: e.key, name: e.name, value: tx`+${e.cps}`, sub: tx`Chocolate в секунду за уровень` })) };
  }
  return {
    type: 'tiles', size: 'sm',
    head: [{ label: tx`Кап сейчас`, value: String(a.cap) }, { label: tx`Сотрудники дают`, value: tx`${fmt(a.baseCps)} в секунду`, tone: 'good' }],
    items: a.employees.map(e => {
      const cost = e.left ? employeeCostTo(e.n, e.level, e.cap, a.prestige) : 0;
      const wait = e.left && sp.known ? waitText(cost, sp.cps) : '';
      return {
        key: e.key, name: e.name, value: tx`${e.level} / ${e.cap}`, bar: bar(e.level, e.cap), sub: tx`+${e.cps} Chocolate в секунду за уровень`,
        ...(e.left ? (e.hired ? {} : { state: 'off' }) : { state: 'done' }),
        ...(e.left ? { facts: [[tx`До капа`, tx`${short(cost)} Chocolate${wait ? tx`, ~${wait}` : ''}`], [tx`Прибавка`, tx`+${fmt(e.gain)} в секунду`]] } : {}),
      };
    }),
  };
}

/** Улучшения фабрики: уровень, цена следующего, что даёт */
export function upgradesView(ch, a) {
  const P = a.prestige, tt = ch.timeTower || 0;
  const lock = n => ({ state: 'off', chip: { text: tx`с уровня фабрики ${n}`, tone: 'muted' } });
  const row = (key, icon, name, text, { level, max, next, need = 1, nextLabel = tx`Следующий уровень` }) => ({
    key, icon, name, text,
    ...(level != null ? { value: max ? tx`${level} / ${max}` : tx`ур. ${level}` } : {}),
    ...(max && level != null ? { bar: bar(level, max) } : {}),
    ...(P < need ? lock(need) : max && level >= max ? { state: 'done' } : {}),
    ...(next && P >= need ? { facts: [[nextLabel, next]] } : {}),
  });
  const barn = ch.barn || 0;
  return {
    type: 'tiles', size: 'sm',
    items: [
      row('tower', 'WATCH', 'Time Tower', tx`+0,1× к множителю за уровень, пока башня работает. Заряд копится 8 часов, до 3 зарядов, каждый даёт час ускорения.`,
        { level: tt, max: TIME_TOWER_MAX, need: 2, next: tt < TIME_TOWER_MAX ? tx`${short(towerCost(tt + 1, P))} Chocolate` : null }),
      row('coach', 'LEATHER_BOOTS', 'Coach Jackrabbit', tx`+0,01× к множителю за уровень, действует всегда. Все 20 уровней стоят 3,35 млрд Chocolate.`,
        { level: ch.coach, max: COACH_COSTS.length, need: 4, next: ch.coach != null && ch.coach < COACH_COSTS.length ? tx`${short(COACH_COSTS[ch.coach])} Chocolate` : null }),
      row('shrine', 'RABBIT_FOOT', 'Rabbit Shrine', tx`+2% к шансу более редкого кролика в Hoppity's Hunt за уровень. Все 20 уровней стоят 5,56 млрд Chocolate.`,
        { level: ch.shrine, max: SHRINE_COSTS.length, need: 3, next: ch.shrine != null && ch.shrine < SHRINE_COSTS.length ? tx`${short(SHRINE_COSTS[ch.shrine])} Chocolate` : null }),
      row('barn', 'FENCE', 'Rabbit Barn', tx`Сколько разных кроликов вмещает коллекция: сверх лимита новые кролики пропадают. Единственное улучшение, которое остаётся после повышения уровня фабрики.`,
        { level: barn || null, next: barn ? tx`${short(Math.round(5000 * Math.pow(1.05, barn)))} Chocolate` : null }),
      row('click', 'COOKIE', 'Hand-Baked Chocolate', tx`+1 Chocolate за клик за уровень, до 10 за клик. Все уровни стоят 22 500 Chocolate.`,
        { level: ch.clickUpgrades ? Math.min(10, ch.clickUpgrades) : null, max: 10 }),
      row('hitman', 'IRON_SWORD', 'Rabbit Hitman', tx`Подбирает пропущенные яйца Hoppity, пока тебя нет. После выдачи яйца слот остывает 20 минут, слоты остывают по очереди.`,
        { level: ch.hitmanSlots, max: HITMAN_SLOTS, nextLabel: tx`Следующий слот`, next: ch.hitmanSlots != null && CF.hitmanCosts[ch.hitmanSlots] ? tx`${short(CF.hitmanCosts[ch.hitmanSlots])} монет` : tx`все 28 слотов стоят 292 млн монет` }),
    ],
  };
}

/** Кролики по редкостям: найдено, бонус за кролика, Chocolate за повтор; ниже — Mythic с их особыми бонусами */
export function rabbitsView(a, sp, hop) {
  if (!hop?.rarities) return null;
  const items = RARITIES.map((r, i) => {
    const R = sp.byRarity[r], W = RAR_WIKI[r];
    const mul = R.multiplier ? String(R.multiplier).replace('.', ',') : null;
    const bonus = R.chocolate && mul ? tx`+${R.chocolate} в секунду и +${mul}× к множителю` : R.chocolate ? tx`+${R.chocolate} в секунду` : mul ? tx`+${mul}× к множителю` : '';
    return {
      key: r, name: RAR_NAME[r], value: sp.known ? tx`${R.found} / ${R.total}` : tx`${R.total} кроликов`,
      ...(i === 0 ? { group: tx`По редкостям` } : {}),
      ...(sp.known ? { bar: bar(R.found, R.total) } : {}),
      ...(sp.known && R.found >= R.total ? { state: 'done' } : a.prestige < W.level ? { state: 'off', chip: { text: tx`с уровня фабрики ${W.level}`, tone: 'muted' } } : {}),
      facts: [
        [tx`За кролика`, r === 'mythic' ? tx`особый бонус` : r === 'divine' ? tx`${bonus}, +1 к капу сотрудников` : bonus],
        [tx`За повтор`, tx`Chocolate за ${fmt(W.dup)} с производства`],
      ],
    };
  });
  (hop.rarities.mythic?.rabbits || []).forEach((n, i) => {
    const name = n.split('_').map(w => w[0].toUpperCase() + w.slice(1)).join(' ');
    items.push({
      key: `m-${n}`, name, text: MYTHIC[n] || '',
      ...(i === 0 ? { group: tx`Mythic-кролики` } : {}),
      ...(sp.known && sp.found.has(n) ? { state: 'done', chip: { text: tx`есть`, tone: 'good' } } : {}),
      ...(MYTHIC_FROM[n] ? { sub: MYTHIC_FROM[n] } : {}),
    });
  });
  return { type: 'tiles', size: 'sm', items };
}

/** Яйца Hoppity's Hunt по времени и цены кроликов у Hoppity */
export function huntView() {
  const egg = (key, name, game, real, group) => ({ key, name, value: game, sub: tx`каждый час в ${real}`, ...(group ? { group } : {}) });
  const shop = [['Common', 250e3], ['Uncommon', 500e3], ['Rare', MLN], ['Epic', 2.5 * MLN], ['Legendary', 5 * MLN]];
  return {
    type: 'tiles', size: 'sm',
    items: [
      egg('breakfast', 'Breakfast и Brunch', '7 AM', 'XX:00:50, XX:20:50, XX:40:50', tx`Когда появляются яйца`),
      egg('lunch', 'Lunch и Déjeuner', '2 PM', 'XX:06:40, XX:26:40, XX:46:40'),
      egg('dinner', 'Dinner и Supper', '9 PM', 'XX:12:30, XX:32:30, XX:52:30'),
      ...shop.map(([r, c], i) => ({ key: `h-${r}`, name: r, value: tx`${short(c)} монет`, ...(i === 0 ? { group: tx`Кролики у Hoppity в Hub` } : {}) })),
    ],
  };
}

/** Бродячие кролики по редкостям и золотые кролики */
export function strayView(a) {
  const items = RARITIES.map((r, i) => {
    const W = RAR_WIKI[r];
    return {
      key: `s-${r}`, name: RAR_NAME[r], value: tx`${String(W.stray[0]).replace('.', ',')}%`, sub: tx`Chocolate за ${W.stray[1]} с производства`,
      ...(i === 0 ? { group: tx`Бродячий кролик` } : {}),
      ...(a.prestige < W.level ? { state: 'off', chip: { text: tx`с уровня фабрики ${W.level}`, tone: 'muted' } } : {}),
    };
  });
  GOLDEN.forEach(([name, chance, level, text], i) => items.push({
    key: `g-${name}`, name, value: tx`${String(chance).replace('.', ',')}%`, text,
    ...(i === 0 ? { group: tx`Золотой кролик` } : {}),
    ...(a.prestige < level ? { state: 'off', chip: { text: tx`с уровня фабрики ${level}`, tone: 'muted' } } : {}),
  }));
  return { type: 'tiles', size: 'sm', items };
}

/** Резиденты по островам: кого ещё нет */
export function residentsView(a) {
  const R = a.residents;
  if (!R?.byIsland?.length) return null;
  return {
    type: 'tiles', size: 'sm',
    head: [{ label: tx`Найдено`, value: tx`${R.found} из ${R.total}`, tone: R.found >= R.total ? 'good' : undefined }],
    items: R.byIsland.map(r => ({
      key: r.island, name: r.islandRu, value: tx`${r.found.length} / ${r.found.length + r.missing.length}`, bar: bar(r.found.length, r.found.length + r.missing.length),
      ...(r.missing.length ? { text: tx`Не найдены: ${r.missing.join(', ')}` } : { state: 'done' }),
    })),
  };
}

/** Места яиц по островам, где ещё не брал яйцо */
export function eggSpotsView(a) {
  if (!a.eggs?.length) return null;
  return {
    type: 'tiles', size: 'sm',
    items: a.eggs.map(e => ({ key: e.island, name: e.islandRu, value: tx`${e.total - e.missing} / ${e.total}`, bar: bar(e.total - e.missing, e.total), sub: tx`осталось ${e.missing} ${plural(e.missing, 'место', 'места', 'мест')}` })),
  };
}

/** Вехи: кролик за порог, с отметкой пройденных и ожиданием до следующей */
export function milestonesView(list, have, sp, { earn = true, guest = false } = {}) {
  if (guest) return { type: 'tiles', size: 'sm', show: 12, items: list.map(x => ({ key: String(x.amount), name: x.rabbit, value: short(x.amount) })) };
  const next = list.find(x => x.amount > have);
  return {
    type: 'tiles', size: 'sm', show: 12,
    head: [{ label: tx`Сейчас`, value: short(have) }, ...(next ? [{ label: tx`Следующий кролик`, value: tx`${next.rabbit}, ещё ${short(next.amount - have)}` }] : [{ label: tx`Вехи`, value: tx`все пройдены`, tone: 'good' }])],
    items: list.map(x => {
      const wait = earn && x === next && sp.known ? waitText(x.amount - have, sp.cps) : '';
      return {
        key: String(x.amount), name: x.rabbit, value: short(x.amount),
        ...(have >= x.amount ? { state: 'done' } : x === next ? { state: 'next', bar: bar(have, x.amount), sub: wait ? tx`ещё ${short(x.amount - have)}, ~${wait}` : tx`ещё ${short(x.amount - have)}` } : {}),
      };
    }),
  };
}

/** Chocolate Shop: предметы из справочника, цена и лимит по вики, сколько копить при своей скорости */
export function shopView(ctx, ch, a, sp, { fortune = true } = {}) {
  const cat = ctx.catalog;
  const items = [];
  // Аксессуары улучшаются по цепочке: старший в руках значит, что младшие уже куплены
  const top = CHAIN.reduce((best, id, i) => (hasItem(ctx, id) ? i : best), -1);
  const owned = id => (CHAIN.includes(id) ? CHAIN.indexOf(id) <= top : hasItem(ctx, id));
  for (const [id, level, cost, need, stock] of SHOP) {
    const c = card(cat, id);
    if (cat?.items && !c) continue;
    const stage = id.includes(';') ? null : stageOf(cat, id);
    const fx = SHOP_TEXT[id] || (c?.effects || []).filter(e => !/^(Works while|Right-click|You can Syphon|Right click|Combinable)/.test(e)).slice(0, 2).join(' ');
    const wait = sp.known && a.prestige >= level && !(CHAIN.includes(id) && owned(id)) ? waitText(cost, sp.cps) : '';
    items.push({
      key: id, icon: id, open: id, name: nameOf(cat, id), value: short(cost), text: fx,
      ...(a.prestige < level ? { state: 'off', chip: { text: tx`с уровня фабрики ${level}`, tone: 'muted' } } : owned(id) ? { state: 'done', chip: { text: tx`есть`, tone: 'good' } } : stage ? { chip: { text: STAGE_RU[stage] || stage, tone: 'muted' } } : {}),
      facts: [
        [tx`В год`, String(stock)],
        ...(need ? [[tx`Нужен`, nameOf(cat, need)]] : []),
        ...(SHOP_NOTE[id] ? [[tx`Условие`, SHOP_NOTE[id]]] : []),
        ...(wait ? [[tx`Копить`, tx`~${wait}`]] : []),
      ],
    });
  }
  if (fortune) {
    items.push({
      key: 'fortune', icon: 'INK_SACK-3', name: 'Chocolate Fortune', value: short(2 * B), text: tx`+1 Cocoa Beans Fortune навсегда за покупку.`,
      ...(a.prestige < 6 ? { state: 'off', chip: { text: tx`с уровня фабрики 6`, tone: 'muted' } } : {}),
      facts: [[tx`Всего`, tx`25 покупок, без годового лимита`]],
    });
  }
  return { type: 'tiles', size: 'sm', show: 12, ...(ch.shopSpent != null ? { head: [{ label: tx`Потрачено в магазине`, value: short(ch.shopSpent) }] } : {}), items };
}

/** Фракции: тиры (вики) и кролики фракций из справочника с ценой */
export function factionsView(ctx, a, sp, { price = null } = {}) {
  const cat = ctx.catalog;
  if (!cat?.items) return null;
  const by = {};
  for (const it of Object.values(cat.items)) {
    if (!/^FACTION_RABBIT_/.test(it.id)) continue;
    const f = /This is an? (\w+) Faction Rabbit/.exec((it.effects || []).join(' '))?.[1];
    if (f) (by[f] ||= []).push(it);
  }
  const names = Object.keys(by).sort();
  if (!names.length) return null;
  const rank = r => RARITIES.indexOf(String(r || '').toLowerCase());
  const items = FACTION_TIERS.map(([r, cost], i) => ({
    key: `t${i}`, name: tx`Тир ${i + 1}`, value: short(cost), sub: tx`кролики фракции до ${r}`,
    ...(i === 0 ? { group: tx`Тиры фракции` } : {}),
    ...(a.prestige < 5 ? { state: 'off' } : {}),
  }));
  for (const f of names) {
    by[f].sort((x, y) => rank(x.rarity) - rank(y.rarity) || x.name.localeCompare(y.name)).forEach((it, i) => {
      const p = price ? price(it.id) : 0;
      const have = sp.known && sp.found.has(snake(it.name));
      items.push({
        key: it.id, icon: it.id, open: it.id, name: it.name, sub: RAR_NAME[String(it.rarity || '').toLowerCase()] || '',
        ...(p ? { value: short(p) } : {}),
        ...(i === 0 ? { group: tx`Фракция ${f}` } : {}),
        ...(have ? { state: 'done', chip: { text: tx`есть`, tone: 'good' } } : {}),
      });
    });
  }
  return { type: 'tiles', size: 'sm', show: 11, items };
}

/** Что ещё ускоряет фабрику (вики), с карточкой предмета из справочника */
export function boostsView(ctx) {
  const cat = ctx.catalog;
  return {
    type: 'tiles', size: 'sm',
    items: BOOSTS.map(([id, name, value, text]) => ({
      key: name, name, value, text,
      ...(id && (!cat?.items || card(cat, id)) ? { icon: id, open: id } : {}),
      ...(id && !id.includes(';') && hasItem(ctx, id) ? { state: 'done', chip: { text: tx`есть`, tone: 'good' } } : {}),
    })),
  };
}
