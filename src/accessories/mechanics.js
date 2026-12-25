// Механика аксессуаров для раздела «Аксессуары» (карточка с вкладками под планом): Powers и Tuning у Maxwell,
// слоты Accessory Bag, правила Accessory Power. Раньше это был гайд Accessories; план покупок, линейки и список
// остались в самом разделе (parse/gear.js, parse/acc-meta.js). Свои аксессуары — из разбора профиля (analysis.acc),
// Powers — analysis/maxwell.js. Числа — справочник: catalog/powers.js, catalog/tuning.js, catalog/accessory-bag.js.
import { tx } from '../../i18n/msg.js';
import { num, fmtCoins, plural } from '../guides/combat/util.js';
import { noMarket } from '../guides/catalog-kit.js';
import { guideCtx, linkTiles } from '../guides/index.js';
import { maxwellAnalysis } from '../analysis/maxwell.js';
import { stoneToOpen } from '../advisor/lib/rules/economy.js';
import { TUNING_PER_POINT } from '../catalog/tuning.js';
import { apOfRarity, powerMultiplier, STONES_PER_POWER } from '../catalog/powers.js';
import { ACCESSORY_BAG } from '../catalog/accessory-bag.js';
import { bagSlots } from '../calc/bag-slots.js';
import { RARITY, STAT_KEYS } from '../items-ru/lib/glossary.js';

// Редкости, которые бывают у аксессуаров в игре: Special очков не дают с 0.27.3, Divine не получить
const RARITIES = ['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY', 'MYTHIC'];
const n = v => Number(v || 0);
const one = v => String(Math.round(v * 10) / 10).replace('.', ',');

// цена покупки девяти камней — та же, что в шаге плана «Открой Power»
const stonesPrice = (ctx, id) => (noMarket(ctx) ? 0 : (ctx.adv?.buy?.(id) || ctx.price(id) || 0) * STONES_PER_POWER);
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
      const mine = list.filter(a => a.rarity === r);
      return {
        key: r, name: RARITY[r], value: tx`+${apOfRarity(r)}`,
        ...(guest ? {} : { facts: [[tx`У тебя`, mine.length ? tx`${mine.length} шт. · ${num(mine.reduce((s, a) => s + n(a.mp), 0))} Accessory Power` : tx`нет`]], state: mine.length ? undefined : 'off' }),
      };
    }),
  };
}

// Правила механики — вики: Accessory Power, Accessories, Accessory Bag, Accessory Enrichment, Rift Prism, Hegemony Artifact, Abicases (25.12.2026)
export const AP_RULES = [
  ['Считается только в сумке', 'Accessory Power дают аксессуары в Accessory Bag. В инвентаре аксессуар работает своим эффектом, но очков не добавляет.'],
  ['Одна линейка — один аксессуар', 'Из Talisman, Ring, Artifact и Relic одной линейки считается только старший. Младший кладут в тот же слот до улучшения.'],
  ['Recombobulator 3000', 'Поднимает редкость аксессуара на одну ступень, вместе с ней растёт и Accessory Power. На вещь действует один раз и переходит на старшую версию при улучшении.'],
  ['Accessory Enrichment', 'Ставится в Anvil на Legendary или Mythic аксессуар и даёт +1 Tuning Point. Продаёт Elizabeth за 5 000 Bits, на один аксессуар — один раз.'],
  ['Hegemony Artifact', 'Единственный аксессуар с двойным Accessory Power: 32 вместо 16, а после Recombobulator 3000 — 44.'],
  ['Abicase', 'Чехол даёт 8 Accessory Power и ещё +1 за каждые 2 контакта в Abiphone. Работает только один чехол, модель на очки не влияет.'],
  ['Rift Prism', 'Обычный Rare аксессуар: лежит в сумке, даёт 8 Accessory Power и бесплатный вход в Rift. Навсегда употребить его, как раньше, нельзя.'],
  ['Аксессуары Dungeons', 'Внутри Dungeons данж-аксессуары дают вдвое больше Accessory Power.'],
  ['SkyBlock XP', 'Каждое очко Accessory Power даёт 1 SkyBlock XP.'],
];
export const rulesView = () => ({ type: 'tiles', size: 'sm', items: AP_RULES.map(([name, text], i) => ({ key: `r${i}`, name, text })) });

const statsText = s => Object.entries(s || {}).filter(([, v]) => v).map(([k, v]) => tx`${v > 0 ? '+' : ''}${one(v)} ${k}`).join(' · ');
const signed = x => tx`${x > 0 ? '+' : x < 0 ? '−' : ''}${one(Math.abs(x) * 100)}%`;
/** Powers: статы при своём Accessory Power, урон и живучесть против нынешней Power, требование Combat; у тех, что из Power Stones, — цена девяти камней */
export function powersView(ctx, mx, list = mx?.powers) {
  if (!list?.length) return null;
  const guest = hidden(ctx);
  const goal = !guest && mx.choice?.goal;
  return {
    type: 'tiles', size: 'sm', show: 6,
    items: list.map((p, i) => {
      const price = p.stone ? stonesPrice(ctx, p.stone) : 0;
      const best = goal && p.stone && i === 0 && p.fits !== false && !p.selected;
      return {
        key: p.power, name: p.power, ...(p.stone ? { open: p.stone, icon: p.stone, sub: p.stoneName } : {}),
        chip: guest ? (p.reqCombat ? { text: tx`Combat ${p.reqCombat}`, tone: 'muted' } : null)
          : p.selected ? { text: 'выбрана', tone: 'good' } : p.unlocked ? { text: 'открыта', tone: 'good' }
            : !p.combatOk ? { text: tx`нужен Combat ${p.reqCombat}`, tone: 'muted' } : best ? { text: goal === 'ehp' ? 'лучшая живучесть' : 'лучшая под твоё оружие', tone: 'warn' } : null,
        state: guest ? undefined : p.selected ? 'done' : !p.combatOk ? 'off' : best ? 'next' : undefined,
        facts: [
          ...(goal && !p.selected && p.ehpGain != null ? [[mx.selected ? 'К нынешней Power' : 'Против игры без Power', [p.hitGain != null ? tx`урон ${signed(p.hitGain)}` : null, tx`живучесть ${signed(p.ehpGain)}`].filter(Boolean).join(', ')]] : []),
          [guest ? tx`При 250 Accessory Power` : tx`При твоём Accessory Power`, statsText(guest ? p.stats250 : p.statsNow) || '—'],
          ...(Object.keys(p.unique || {}).length ? [[tx`Постоянный бонус`, statsText(p.unique)]] : []),
          ...(p.stone ? [[tx`9 камней`, price ? tx`~${fmtCoins(price)}` : tx`нет на рынке`]] : []),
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
        key: k, name: STAT_KEYS[k] || k, value: tx`+${one(per)}`, sub: tx`за одно очко`,
        ...(guest ? {} : { state: pts ? 'done' : undefined, facts: pts ? [[tx`Вложено`, tx`${pts} · +${one(pts * per)}`]] : [] }),
      };
    }),
  };
}

/** Слоты Accessory Bag: сколько уже есть и откуда взять ещё */
export function slotsView(ctx) {
  const m = ctx.m || {};
  const guest = hidden(ctx);
  const B = ACCESSORY_BAG, maxRed = B.redstone.at(-1)[2];
  const s = guest ? null : bagSlots(m);
  const red = s?.red || null; // null — API коллекций закрыт: личных цифр нет
  const nextTier = B.redstone.find(t => (red?.tier || 0) < t[0]) || null;
  const bought = s?.bought || 0, all = bought >= B.jacobus.purchases;
  const count = n(ctx.analysis?.acc?.count);
  return {
    type: 'tiles', size: 'sm',
    ...(guest ? {} : { head: [{ label: tx`Слотов точно есть`, value: tx`${s.known}` }, { label: tx`Аксессуаров в сумке`, value: tx`${count}`, tone: count >= s.known ? 'warn' : 'good' }] }),
    items: [
      { key: 'base', name: tx`С самого начала`, value: String(B.start) },
      {
        key: 'redstone', icon: 'REDSTONE', name: tx`Коллекция Redstone`, value: tx`до +${maxRed}`,
        ...(!red ? {} : { chip: red.slots ? { text: tx`+${red.slots}`, tone: nextTier ? 'muted' : 'good' } : { text: 'нет', tone: 'muted' }, state: nextTier ? undefined : 'done', bar: red.slots / maxRed }),
        facts: !red || !nextTier ? [[tx`Redstone 9`, tx`250 000 Redstone`]] : [[tx`Следующие +6`, red.seen ? tx`Redstone ${nextTier[0]}: ${num(red.amount)} из ${num(nextTier[1])}` : tx`Redstone ${nextTier[0]}`]],
        text: tx`По +6 слотов за уровни коллекции со 2-го по 9-й.`,
      },
      {
        key: 'jacobus', name: 'Jacobus', value: tx`до +${B.jacobus.slots * B.jacobus.purchases}`,
        ...(guest ? {} : { chip: { text: tx`+${bought * B.jacobus.slots}`, tone: all ? 'good' : 'muted' }, state: all ? 'done' : undefined, bar: bought / B.jacobus.purchases }),
        facts: guest || all ? [[tx`Всё целиком`, tx`~875 млн монет`]] : [[tx`Следующие +2`, fmtCoins(s.next.cost)]],
        text: tx`Продаёт по +2 слота за монеты: от 100 тыс., с 22-й покупки по 10 млн.`,
      },
      { key: 'miner', name: 'Redstone Miner', value: tx`+${B.redstoneMiner.slots}`, text: tx`С Redstone 2 просит 128, 256, 512 и 1 024 Redstone: по +1 слоту за каждую сдачу.` },
      { key: 'elizabeth', name: 'Elizabeth', value: tx`до +${B.elizabeth.slots}`, text: 'Бесплатное улучшение в Community Shop: шесть ступеней по +2 слота, всего 60 дней ожидания.' },
      {
        key: 'shard', name: 'Accessory Size', value: tx`до +${B.shard.slots}`,
        ...(s?.shard ? { chip: { text: tx`+${s.shard}`, tone: s.shard >= B.shard.slots ? 'good' : 'muted' }, state: s.shard >= B.shard.slots ? 'done' : undefined, bar: s.shard / B.shard.slots } : {}),
        text: tx`Атрибут из Hideonring Shard: 48 осколков до максимума.`,
      },
    ],
  };
}

/** Насколько вырастут статы Power, если добавить Accessory Power */
export function scaleView(ctx) {
  const mp = powerAp(ctx) || 250;
  const base = powerMultiplier(mp);
  return {
    type: 'tiles', size: 'sm',
    items: [50, 100, 250, 500].map(d => ({ key: `d${d}`, name: tx`+${d} Accessory Power`, value: tx`+${one((powerMultiplier(mp + d) / base - 1) * 100)}%`, sub: tx`к статам Power`, facts: [[tx`Tuning Points`, tx`+${Math.floor((mp + d) / 10) - Math.floor(mp / 10)}`]] })),
  };
}

export const MECH_TABS = [['powers', 'Powers'], ['tuning', 'Tuning Points'], ['slots', 'Слоты сумки'], ['rules', 'Как считается Accessory Power']];

/**
 * Блоки механики для раздела «Аксессуары»: { guest, tabs: [{ id, label }], sections: [{ tab, …секция гайда }], tips: [{ tab, title, why, item? }] }.
 * Секции — того же вида, что в гайдах (view.type 'tiles'), сайт рисует их общим компонентом. Гостю — без личных цифр.
 */
export function accessoryMechanics(member, analysis = {}, deps = {}) {
  const m = member || { guest: true, inv: {} };
  const ctx = guideCtx(m, analysis, deps);
  const guest = hidden(ctx);
  const mx = maxwellAnalysis(m, { constants: deps.constants, items: deps.items, kit: guest ? null : ctx.adv?.kit?.(), stone: c => stoneToOpen(ctx.adv, c) });
  const sections = [];
  const add = (tab, sec, view) => { if (view) sections.push({ tab, ...sec, view }); else if (sec.rows?.length || sec.text) sections.push({ tab, ...sec }); };

  add('powers', {
    kind: 'table', news: 'powers', title: 'Powers: какую выбрать',
    note: tx`Power выбирают у Maxwell (Accessory Bag → Thaumaturgy). Чтобы открыть Power из камня, Maxwell нужно отдать 9 одинаковых Power Stones.${!guest && mx?.unknown ? tx` Сейчас выбрана ${mx.unknown}: её статов на сайте ещё нет, поэтому сравнения с ней нет.` : guest || !mx?.choice ? '' : mx.choice.goal === 'ehp'
      ? ' Порядок — по живучести (Tank и Healer). Powers, с которыми урон падает больше чем на 10%, — в конце.'
      : tx` Порядок — по урону: ${mx.choice.kit || mx.choice.weapon}. Powers, с которыми живучесть падает больше чем на 10%, — в конце.`}`,
    columns: ['Power', 'Камень', 'Combat'], rows: (mx?.powers || []).map(p => [p.power, p.stoneName, String(p.reqCombat)]),
  }, powersView(ctx, mx));
  const gated = (mx?.starters || []).filter(p => p.reqCombat > 0);
  add('powers', {
    kind: 'table', title: 'Стартовые Powers', note: tx`Эти Powers бесплатные, камни не нужны.${gated.length ? tx` ${gated.map(p => p.power).join(', ')} — с Combat ${gated[0].reqCombat}.` : ''}`,
    columns: ['Power', 'Combat'], rows: (mx?.starters || []).map(p => [p.power, String(p.reqCombat || '—')]),
  }, powersView(ctx, mx, mx?.starters));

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
    note: tx`Когда слоты кончаются, новый аксессуар в сумку не положить. Максимум в игре — ${ACCESSORY_BAG.max} слотов.`,
    columns: ['Источник', 'Слоты'], rows: sv.items.map(t => [t.name, t.value]), view: sv,
  });

  add('rules', {
    kind: 'table', news: 'ap', title: 'Сколько Accessory Power даёт редкость',
    note: 'Очки считаются по редкости аксессуара в Accessory Bag. Recombobulator 3000 поднимает редкость на ступень.',
    columns: ['Редкость', 'Accessory Power'], rows: RARITIES.map(r => [RARITY[r], tx`+${apOfRarity(r)}`]),
  }, rarityView(ctx));
  add('rules', { kind: 'table', title: 'Правила Accessory Power', note: 'Сверено с вики 25.12.2026.', columns: ['Правило', 'Что значит'], rows: AP_RULES.map(r => [...r]) }, rulesView());
  const sc = scaleView(ctx);
  sections.push({
    tab: 'rules', kind: 'table', title: 'Что даёт рост Accessory Power',
    note: tx`Статы выбранной Power растут вместе с Accessory Power, но всё медленнее: каждые следующие 100 очков дают меньше прежних.${guest ? '' : tx` Считается от твоих ${num(powerAp(ctx))}.`}`,
    columns: ['Прибавка', 'К статам Power'], rows: sc.items.map(t => [t.name, t.value]), view: sc,
  });

  const tips = [];
  if (!guest && mx && !mx.selected) tips.push({ tab: 'powers', title: 'Выбери Power у Maxwell', why: 'Без выбранной Power очки Accessory Power не дают статов. Maxwell стоит в Hub, меню открывается и из Accessory Bag.' });
  if (!guest && mx?.now) tips.push({ tab: 'powers', title: mx.selected ? tx`Смени Power на ${mx.now.power}` : tx`Возьми Power ${mx.now.power}`, why: tx`Из открытых она сильнее всех: ${mx.now.text}. Смена бесплатная.`, ...(mx.now.stone ? { item: mx.now.stone } : {}) });
  if (!guest && mx?.later) {
    const price = stonesPrice(ctx, mx.later.stone);
    tips.push({ tab: 'powers', title: tx`Открой Power ${mx.later.power}`, why: tx`${mx.selected ? 'К нынешней Power' : 'Против игры без Power'}: ${mx.later.text}. Нужно ${STONES_PER_POWER} ${mx.later.stoneName}${price ? tx`, ~${fmtCoins(price)}` : ''}.`, item: mx.later.stone });
  }
  // Пустое распределение чаще значит, что Hypixel его не отдал, а не что все очки свободны: подсказка — только когда часть уже вложена
  if (!guest && mx?.tuning?.free > 0 && mx.tuning.spent > 0) tips.push({ tab: 'tuning', title: tx`Распредели ${mx.tuning.free} ${plural(mx.tuning.free, 'очко', 'очка', 'очков')} Tuning`, why: 'Это бесплатные статы: очки вкладывают у Maxwell в Stats Tuning.' });

  linkTiles(sections, ctx.catalog);
  return { guest, tabs: MECH_TABS.map(([id, label]) => ({ id, label })), sections, tips };
}
