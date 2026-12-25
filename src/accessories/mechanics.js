// Механика аксессуаров для раздела «Аксессуары» (карточка с вкладками под планом): Powers и Tuning у Maxwell,
// слоты Accessory Bag, правила Accessory Power. Раньше это был гайд Accessories; план покупок, линейки и список
// остались в самом разделе (parse/gear.js, parse/acc-meta.js). Свои аксессуары — из разбора профиля (analysis.acc),
// Powers — analysis/maxwell.js. Правила механики сверены с вики (04.12.2026).
import { tx } from '../../i18n/msg.js';
import { num, fmtCoins, plural } from '../guides/combat/util.js';
import { noMarket } from '../guides/catalog-kit.js';
import { guideCtx, linkTiles } from '../guides/index.js';
import { collTier } from '../collections/index.js';
import { powerScale, maxwellAnalysis } from '../analysis/maxwell.js';
import { TUNING_RU } from '../analysis/wealth-data.js';
import { TUNING_PER_POINT } from '../catalog/tuning.js';

export const AP_BY_RARITY = { COMMON: 3, UNCOMMON: 5, RARE: 8, EPIC: 12, LEGENDARY: 16, MYTHIC: 22, SPECIAL: 3, VERY_SPECIAL: 5 };
const RARITIES = ['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY', 'MYTHIC', 'SPECIAL', 'VERY_SPECIAL'];
const RARITY_NAME = { COMMON: 'Common', UNCOMMON: 'Uncommon', RARE: 'Rare', EPIC: 'Epic', LEGENDARY: 'Legendary', MYTHIC: 'Mythic', SPECIAL: 'Special', VERY_SPECIAL: 'Very Special' };
const rk = r => String(r || '').replace(' ', '_');
const n = v => Number(v || 0);
const one = v => String(Math.round(v * 10) / 10).replace('.', ',');

const priceOf = (ctx, id) => (noMarket(ctx) ? 0 : ctx.price(id) || 0);
const hidden = ctx => !!ctx.m?.guest || !!ctx.analysis?.acc?.hidden;
/** Accessory Power, от которого игра считает Power и Tuning: значение профиля, без него — сумма по сумке */
export const powerAp = ctx => n(ctx.m?.magicalPower) || n(ctx.analysis?.acc?.calculatedMp);

/** Очки по редкости и сколько своих аксессуаров каждой редкости считается */
export function rarityView(ctx) {
  const list = (ctx.analysis?.acc?.list || []).filter(a => a.active);
  const guest = hidden(ctx);
  return {
    type: 'tiles', size: 'sm',
    items: RARITIES.map(r => {
      const mine = list.filter(a => rk(a.rarity) === r);
      return {
        key: r, name: RARITY_NAME[r], value: tx`+${AP_BY_RARITY[r]}`,
        ...(guest ? {} : { facts: [[tx`У тебя`, mine.length ? tx`${mine.length} шт. · ${num(mine.reduce((s, a) => s + n(a.mp), 0))} Accessory Power` : tx`нет`]], state: mine.length ? undefined : 'off' }),
      };
    }),
  };
}

// Правила механики — вики: Accessory Power, Accessories, Accessory Bag, Accessory Enrichment (04.12.2026)
export const AP_RULES = [
  ['Считается только в сумке', 'Accessory Power дают аксессуары в Accessory Bag. В инвентаре аксессуар работает своим эффектом, но очков не добавляет.'],
  ['Одна линейка — один аксессуар', 'Из Talisman, Ring, Artifact и Relic одной линейки считается только старший. Младший кладут в тот же слот до улучшения.'],
  ['Recombobulator 3000', 'Поднимает редкость аксессуара на одну ступень, вместе с ней растёт и Accessory Power. На вещь действует один раз и переходит на старшую версию при улучшении.'],
  ['Accessory Enrichment', 'Ставится в Anvil на Legendary или Mythic аксессуар и даёт +1 Tuning Point. Продаёт Elizabeth за 5 000 Bits, на один аксессуар — один раз.'],
  ['Hegemony Artifact', 'Единственный аксессуар с двойным Accessory Power: 32 вместо 16.'],
  ['Abicase', 'Даёт +1 Accessory Power за каждые 2 контакта в Abiphone.'],
  ['Rift Prism', 'Не кладётся в сумку: его употребляют один раз и получают +11 Accessory Power навсегда.'],
  ['Аксессуары Dungeons', 'Внутри Dungeons данж-аксессуары дают вдвое больше Accessory Power.'],
  ['SkyBlock XP', 'Каждое очко Accessory Power даёт 1 SkyBlock XP.'],
];
export const rulesView = () => ({ type: 'tiles', size: 'sm', items: AP_RULES.map(([name, text], i) => ({ key: `r${i}`, name, text })) });

const statsText = s => Object.entries(s || {}).filter(([, v]) => v).map(([k, v]) => tx`${v > 0 ? '+' : ''}${one(v)} ${k}`).join(' · ');
/** Powers из Power Stones: статы при своём Accessory Power, требование Combat, цена девяти камней */
export function powersView(ctx, mx) {
  if (!mx?.powers?.length) return null;
  const guest = hidden(ctx);
  return {
    type: 'tiles', size: 'sm', show: 6,
    items: mx.powers.map((p, i) => {
      const price = priceOf(ctx, p.stone) * 9;
      return {
        open: p.stone, key: p.power, icon: p.stone, name: p.power, sub: p.stoneName,
        chip: guest ? { text: tx`Combat ${p.reqCombat}`, tone: 'muted' }
          : p.selected ? { text: 'выбрана', tone: 'good' } : p.unlocked ? { text: 'открыта', tone: 'good' }
            : !p.combatOk ? { text: tx`нужен Combat ${p.reqCombat}`, tone: 'muted' } : i === 0 ? { text: tx`лучшая для твоего стиля`, tone: 'warn' } : null,
        state: guest ? undefined : p.selected ? 'done' : !p.combatOk ? 'off' : i === 0 ? 'next' : undefined,
        facts: [
          [guest ? tx`При 250 Accessory Power` : tx`При твоём Accessory Power`, statsText(guest ? p.stats250 : p.statsNow) || '—'],
          ...(Object.keys(p.unique || {}).length ? [[tx`Постоянный бонус`, statsText(p.unique)]] : []),
          [tx`9 камней`, price ? tx`~${fmtCoins(price)}` : tx`нет на рынке`],
        ],
      };
    }),
  };
}

/** Tuning Points: сколько есть, куда вложены и сколько даёт одно очко */
export function tuningView(ctx, mx) {
  const guest = hidden(ctx);
  const spent = new Map((mx?.tuning?.dist || mx?.dist || []).map(d => [d.key, d.points]));
  return {
    type: 'tiles', size: 'sm',
    items: Object.entries(TUNING_PER_POINT).map(([k, per]) => {
      const pts = n(spent.get(k));
      return {
        key: k, name: TUNING_RU[k] || k, value: tx`+${one(per)}`, sub: tx`за одно очко`,
        ...(guest ? {} : { state: pts ? 'done' : undefined, facts: pts ? [[tx`Вложено`, tx`${pts} · +${one(pts * per)}`]] : [] }),
      };
    }),
  };
}

// Слоты Accessory Bag — вики Accessory Bag (04.12.2026)
const REDSTONE = [[2, 250, 6], [3, 750, 12], [4, 1500, 18], [5, 2500, 24], [6, 5000, 30], [7, 25000, 36], [8, 100000, 42], [9, 250000, 48]];
/** Цена следующего улучшения у Jacobus: +2 слота за покупку, с 22-й — по 10 млн */
export const jacobusCost = k => (k < 1 ? 0 : k === 1 ? 100_000 : k === 2 ? 250_000 : k === 3 ? 500_000 : Math.min(10_000_000, 1_000_000 + (k - 4) * 500_000));
export function slotsView(ctx) {
  const m = ctx.m || {};
  const guest = hidden(ctx);
  const seenRed = guest ? null : collTier(m, 'REDSTONE'); // null — API коллекций закрыт: личных цифр нет
  const red = seenRed || { tier: 0 };
  const tier = REDSTONE.filter(t => red.tier >= t[0]).at(-1) || null;
  const nextTier = REDSTONE.find(t => red.tier < t[0]) || null;
  const bought = n(m.bagUpgrades);
  const count = n(ctx.analysis?.acc?.count);
  const known = 18 + (tier ? tier[2] : 0) + bought * 2;
  return {
    type: 'tiles', size: 'sm',
    ...(guest ? {} : { head: [{ label: tx`Слотов точно есть`, value: tx`${known}` }, { label: tx`Аксессуаров в сумке`, value: tx`${count}`, tone: count >= known ? 'warn' : 'good' }] }),
    items: [
      { key: 'base', name: tx`С самого начала`, value: '18' },
      {
        key: 'redstone', icon: 'REDSTONE', name: tx`Коллекция Redstone`, value: tx`до +48`,
        ...(!seenRed ? {} : { chip: tier ? { text: tx`+${tier[2]}`, tone: nextTier ? 'muted' : 'good' } : { text: 'нет', tone: 'muted' }, state: nextTier ? undefined : 'done', bar: (tier ? tier[2] : 0) / 48 }),
        facts: !seenRed || !nextTier ? [[tx`Redstone 9`, tx`250 000 Redstone`]] : [[tx`Следующие +6`, red.seen ? tx`Redstone ${nextTier[0]}: ${num(red.amount)} из ${num(nextTier[1])}` : tx`Redstone ${nextTier[0]}`]],
        text: tx`По +6 слотов за уровни коллекции со 2-го по 9-й.`,
      },
      {
        key: 'jacobus', name: 'Jacobus', value: tx`до +198`,
        ...(guest ? {} : { chip: { text: tx`+${bought * 2}`, tone: bought >= 99 ? 'good' : 'muted' }, state: bought >= 99 ? 'done' : undefined, bar: bought / 99 }),
        facts: guest || bought >= 99 ? [[tx`Всё целиком`, tx`~875 млн монет`]] : [[tx`Следующие +2`, fmtCoins(jacobusCost(bought + 1))]],
        text: tx`Продаёт по +2 слота за монеты: от 100 тыс., с 22-й покупки по 10 млн.`,
      },
      { key: 'miner', name: 'Redstone Miner', value: '+4', text: tx`С Redstone 2 просит 128, 256, 512 и 1 024 Redstone: по +1 слоту за каждую сдачу.` },
      { key: 'elizabeth', name: 'Elizabeth', value: tx`до +12`, text: tx`Улучшение профиля, бесплатное: шесть ступеней по +2 слота, всего 60 дней ожидания.` },
      { key: 'shard', name: 'Accessory Size', value: tx`до +10`, text: tx`Атрибут из Hideonring Shard: 48 осколков до максимума.` },
    ],
  };
}

/** Насколько вырастут статы Power, если добавить Accessory Power */
export function scaleView(ctx) {
  const mp = powerAp(ctx) || 250;
  const base = powerScale(mp);
  return {
    type: 'tiles', size: 'sm',
    items: [50, 100, 250, 500].map(d => ({ key: `d${d}`, name: tx`+${d} Accessory Power`, value: tx`+${one((powerScale(mp + d) / base - 1) * 100)}%`, sub: tx`к статам Power`, facts: [[tx`Tuning Points`, tx`+${Math.floor((mp + d) / 10) - Math.floor(mp / 10)}`]] })),
  };
}

const RAR = [['Common', 3], ['Uncommon', 5], ['Rare', 8], ['Epic', 12], ['Legendary', 16], ['Mythic', 22], ['Special', 3], ['Very Special', 5]];
export const MECH_TABS = [['powers', 'Powers'], ['tuning', 'Tuning Points'], ['slots', 'Слоты сумки'], ['rules', 'Как считается Accessory Power']];

/**
 * Блоки механики для раздела «Аксессуары»: { guest, tabs: [{ id, label }], sections: [{ tab, …секция гайда }], tips: [{ tab, title, why, item? }] }.
 * Секции — того же вида, что в гайдах (view.type 'tiles'), сайт рисует их общим компонентом. Гостю — без личных цифр.
 */
export function accessoryMechanics(member, analysis = {}, deps = {}) {
  const m = member || { guest: true, inv: {} };
  const ctx = guideCtx(m, analysis, deps);
  const guest = hidden(ctx);
  const mx = maxwellAnalysis(m, { power: analysis?.power, constants: deps.constants, items: deps.items, kit: guest ? null : ctx.adv?.kit?.() });
  const sections = [];
  const add = (tab, sec, view) => { if (view) sections.push({ tab, ...sec, view }); else if (sec.rows?.length || sec.text) sections.push({ tab, ...sec }); };

  add('powers', {
    kind: 'table', news: 'powers', title: 'Powers: какую выбрать',
    note: tx`Power выбирают у Maxwell (Accessory Bag → Thaumaturgy). Чтобы открыть Power из камня, Maxwell нужно отдать 9 одинаковых Power Stones.${guest ? '' : tx` Порядок — по пользе для твоего стиля: ${mx?.roleLabel || ''}.`}`,
    columns: ['Power', 'Камень', 'Combat'], rows: (mx?.powers || []).map(p => [p.power, p.stoneName, String(p.reqCombat)]),
  }, powersView(ctx, mx));
  if (mx?.starter?.length) sections.push({ tab: 'powers', kind: 'text', title: 'Стартовые Powers', text: [tx`Без камней доступны: ${mx.starter.join(', ')}. Часть открывается с Combat 15. Powers из камней обычно сильнее.`] });

  const tv = tuningView(ctx, mx);
  sections.push({
    tab: 'tuning', kind: 'table', news: 'tuning', title: 'Tuning Points',
    note: tx`Каждые 10 Accessory Power дают 1 Tuning Point, ещё по одному — Accessory Enrichment на Legendary и Mythic аксессуарах. Очки бесплатно перекладываются у Maxwell.${!guest && mx?.tuning ? tx` У тебя ${mx.tuning.points}${mx.tuning.spent > 0 ? tx`, свободно ${mx.tuning.free}` : ''}.${mx.tuning.plan ? ' Раскладки под твоё оружие — ниже.' : tx` ${mx.tuning.advice}`}` : ''}`,
    columns: ['Стат', 'За одно очко'], rows: tv.items.map(t => [t.name, t.value]), view: tv,
    ...(!guest && mx?.tuning?.plan ? { tuning: mx.tuning.plan } : {}),
  });

  const sv = slotsView(ctx);
  sections.push({
    tab: 'slots', kind: 'table', news: 'slots', title: 'Слоты Accessory Bag',
    note: 'Когда слоты кончаются, новый аксессуар в сумку не положить. Максимум в игре — 290 слотов.',
    columns: ['Источник', 'Слоты'], rows: sv.items.map(t => [t.name, t.value]), view: sv,
  });

  add('rules', {
    kind: 'table', news: 'ap', title: 'Сколько Accessory Power даёт редкость',
    note: 'Очки считаются по редкости аксессуара в Accessory Bag. Recombobulator 3000 поднимает редкость на ступень.',
    columns: ['Редкость', 'Accessory Power'], rows: RAR.map(([r, v]) => [r, tx`+${v}`]),
  }, rarityView(ctx));
  add('rules', { kind: 'table', title: 'Правила Accessory Power', note: 'Сверено с вики 04.12.2026.', columns: ['Правило', 'Что значит'], rows: AP_RULES.map(r => [...r]) }, rulesView());
  const sc = scaleView(ctx);
  sections.push({
    tab: 'rules', kind: 'table', title: 'Что даёт рост Accessory Power',
    note: tx`Статы выбранной Power растут вместе с Accessory Power, но всё медленнее: каждые следующие 100 очков дают меньше прежних.${guest ? '' : tx` Считается от твоих ${num(powerAp(ctx))}.`}`,
    columns: ['Прибавка', 'К статам Power'], rows: sc.items.map(t => [t.name, t.value]), view: sc,
  });

  const tips = [];
  if (!guest && mx && !mx.selected) tips.push({ tab: 'powers', title: 'Выбери Power у Maxwell', why: 'Без выбранной Power очки Accessory Power не дают статов. Maxwell стоит в Hub, меню открывается и из Accessory Bag.' });
  const bestP = mx?.powers?.[0];
  if (!guest && mx?.selected && mx.now) tips.push({ tab: 'powers', title: tx`Смени Power на ${mx.now.power}`, why: tx`Из открытых она сильнее всех: удар мечом примерно +${Math.round(mx.now.hitGain * 100)}%.`, ...(mx.now.stone ? { item: mx.now.stone } : {}) });
  if (!guest && mx?.selected && mx.later) tips.push({ tab: 'powers', title: tx`Открой Power ${mx.later.power}`, why: tx`Удар мечом примерно +${Math.round(mx.later.hitGain * 100)}% к нынешней силе. Нужно 9 ${mx.later.stoneName}.`, item: mx.later.stone });
  // Маг: урон от Intelligence, сравнение по сумме статов
  if (!guest && mx?.role === 'mage' && bestP && mx.selected && !bestP.selected && bestP.combatOk) {
    const cur = mx.powers.find(p => p.selected);
    if (!cur || bestP.score > cur.score * 1.05) tips.push({ tab: 'powers', title: tx`Смени Power на ${bestP.power}`, why: tx`Для твоего стиля (${mx.roleLabel}) она даёт больше${cur ? tx`, чем ${cur.power}` : ''}. ${bestP.unlocked ? 'Она уже открыта.' : tx`Нужно 9 ${bestP.stoneName}.`}`, item: bestP.stone });
  }
  // Пустое распределение чаще значит, что Hypixel его не отдал, а не что все очки свободны: подсказка — только когда часть уже вложена
  if (!guest && mx?.tuning?.free > 0 && mx.tuning.spent > 0) tips.push({ tab: 'tuning', title: tx`Распредели ${mx.tuning.free} ${plural(mx.tuning.free, 'очко', 'очка', 'очков')} Tuning`, why: 'Это бесплатные статы: очки вкладывают у Maxwell в Stats Tuning.' });

  linkTiles(sections, ctx.catalog);
  return { guest, tabs: MECH_TABS.map(([id, label]) => ({ id, label })), sections, tips };
}
