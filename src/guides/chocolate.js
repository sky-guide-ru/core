// Гайд Chocolate Factory по «Шаблону гайда v1»: уровень фабрики, сотрудники, улучшения, кролики по редкостям и Mythic,
// Hoppity's Hunt, бродячие и золотые кролики, резиденты, места яиц, вехи, Chocolate Shop, фракции, прочие ускорения.
// Профиль — events.easter (parse/profile.js), советы — analysis/chocolate.js, блоки и источники чисел — chocolate-view.js.
import { chocolateAdvice, PRESTIGES, CF } from '../analysis/chocolate.js';
import { fmt, constants } from './gathering-util.js';
import { noMarket } from './catalog-kit.js';
import { linesView } from './dungeon-view.js';
import { neu } from '../neu.js';
import {
  factorySpeed, chocolateStatsView, prestigeView, employeesView, upgradesView, rabbitsView, huntView, strayView,
  residentsView, eggSpotsView, milestonesView, shopView, factionsView, boostsView, SHOP, RARITIES,
} from './chocolate-view.js';
import { tx } from '../../i18n/msg.js';

const tileRows = v => (v?.items || []).map(t => [t.name, t.value || t.text || t.sub || '']);
const comma = x => String(x).replace('.', ',');

function build(m, ctx) {
  const ch = m.extras?.chocolate || null;
  const guest = !ch;
  const hop = (constants(ctx).hoppity || neu.constants?.hoppity)?.hoppity || null;
  // Без фабрики: справочные блоки без личных отметок (уровень 7 — ничего не закрыто)
  const a = ch ? chocolateAdvice(ch) : { ...chocolateAdvice({}), prestige: 7 };
  const C = ch || {};
  const sp = factorySpeed(ctx, C, ch ? a : { ...a, prestige: 1 }, hop);
  if (guest) sp.known = false;
  const market = !noMarket(ctx);
  const price = id => { try { return market ? ctx.price(id) || 0 : 0; } catch { return 0; } };
  const P = ch ? a.prestige : 0;

  const V = {
    stats: ch ? chocolateStatsView(ch, a, sp) : null,
    prestige: prestigeView(C, a, { guest }),
    employees: employeesView(a, sp, { guest }),
    upgrades: upgradesView(C, a),
    rabbits: rabbitsView(a, sp, hop),
    hunt: huntView(),
    stray: strayView(a),
    residents: ch ? residentsView(a) : null,
    eggs: ch ? eggSpotsView(a) : null,
    factory: milestonesView(CF.factoryMilestones, C.total || 0, sp, { guest }),
    shopMs: guest || C.shopSpent != null ? milestonesView(CF.shopMilestones, C.shopSpent || 0, sp, { earn: false, guest }) : null,
    shop: shopView(ctx, C, a, sp),
    factions: factionsView(ctx, a, sp, { price }),
    boosts: boostsView(ctx),
  };

  const howText = [
    'Chocolate Factory открывается командой /cf. Первые 50 Chocolate накликиваются вручную: на них нанимается Rabbit Bro, дальше Chocolate копится сам.',
    'Chocolate в секунду = (сотрудники + кролики + прибавки) × множитель. Множитель складывается из уровня фабрики, кроликов, Coach Jackrabbit и временных ускорений.',
    'Chocolate тратится на сотрудников, улучшения и Chocolate Shop. Chocolate за всё время открывает вехи-кроликов, траты в магазине — свои вехи.',
    'Когда с прошлого повышения накопится нужная сумма, уровень фабрики можно поднять (до 6). Chocolate, сотрудники и улучшения обнуляются, остаются кролики и Rabbit Barn.',
    tx`Всего кроликов ${fmt(CF.maxRabbits)}. Их дают яйца Hoppity's Hunt, Hoppity в Hub, бродячие кролики в окне фабрики, вехи, резиденты на островах и фракции.`,
  ];
  const huntText = [
    'Событие идёт каждый игровой год с Early Spring 1 почти три игровых месяца. За час появляется 9 яиц, за всё событие 279.',
    'Яйца появляются на всех островах в одних и тех же местах. Одновременно живут 6 яиц, новое вытесняет самое старое. Одно появление даёт одного кролика: на другом острове то же яйцо уже не сработает.',
    'Повтор кролика или полный Rabbit Barn превращают находку в Chocolate: от 150 секунд производства за Common до 15 000 за Divine, +10% за каждый повтор (до +100%).',
    'Удобнее всего искать в Crystal Hollows: все места рядом с Crystal Nucleus. Без HOTM 4 подойдёт Gold Mine. Egglocator из Chocolate Shop показывает ближайшее яйцо.',
    'У каждого острова есть кролики-резиденты, они выпадают только из яиц этого острова. Hotspot: случайный кролик на случайном острове выпадает там на 50% чаще.',
    'Hoppity в Hub продаёт до 7 случайных кроликов за монеты, набор зависит от уровня фабрики. Покупка повтора тоже даёт Chocolate.',
  ];
  const view = (v, note) => (note ? { ...v, note } : v);
  const sections = [
    ...(V.stats ? [{ kind: 'table', news: 'cf-stats', title: 'Фабрика в цифрах', columns: ['Что', 'Сколько'], rows: V.stats.tiles.map(t => [t.label, t.text]), view: V.stats }] : []),
    { kind: 'text', news: 'how', title: 'Как устроена фабрика', text: howText, view: linesView(howText, ['Старт', 'Скорость', 'На что тратить', 'Уровень фабрики', 'Кролики']) },
    { kind: 'table', news: 'prestige', title: 'Уровни фабрики', columns: ['Уровень', 'Множитель'], rows: tileRows(V.prestige),
      view: view(V.prestige, 'По вики, сверено 05.12.2026. Повышение уровня обнуляет Chocolate, сотрудников и улучшения, кроме Rabbit Barn. Найденные кролики остаются.') },
    { kind: 'table', news: 'employees', title: 'Сотрудники', columns: ['Сотрудник', 'Уровень'], rows: tileRows(V.employees),
      view: view(V.employees, guest
        ? 'Кап уровня: 120 на уровне фабрики 1 и +20 за каждый следующий, +1 за Divine-кролика. Следующий сотрудник появляется, когда предыдущий дойдёт до 20 уровня.'
        : sp.known ? 'Цена по формуле с вики, без скидки Zeta. Время — при твоей скорости фабрики. Следующий сотрудник появляется, когда предыдущий дойдёт до 20 уровня.'
          : 'Цена по формуле с вики, без скидки Zeta. Следующий сотрудник появляется, когда предыдущий дойдёт до 20 уровня.') },
    { kind: 'table', news: 'upgrades', title: 'Улучшения', columns: ['Улучшение', 'Уровень'], rows: tileRows(V.upgrades), view: view(V.upgrades, 'Цены по вики, сверено 05.12.2026.') },
    ...(V.rabbits ? [{ kind: 'table', news: 'rabbits', title: 'Кролики по редкостям', columns: ['Редкость', 'Найдено'], rows: tileRows(V.rabbits),
      view: view(V.rabbits, 'Списки кроликов и бонус за кролика — данные игры, бонусы Mythic и Chocolate за повтор — по вики.') }] : []),
    { kind: 'text', news: 'hunt-how', title: "Hoppity's Hunt: яйца и кролики", text: huntText, view: linesView(huntText, ['Когда', 'Яйца', 'Повторы', 'Где искать', 'Резиденты и Hotspot', 'Hoppity']) },
    { kind: 'table', news: 'hunt', title: 'Расписание яиц и цены Hoppity', columns: ['Что', 'Когда или цена'], rows: tileRows(V.hunt),
      view: view(V.hunt, 'Время появления — минуты и секунды каждого реального часа. По вики, сверено 05.12.2026.') },
    { kind: 'table', news: 'stray', title: 'Бродячие и золотые кролики', columns: ['Кролик', 'Шанс'], rows: tileRows(V.stray),
      view: view(V.stray, 'Раз в 30 секунд с шансом 20% в окне фабрики появляется бродячий кролик и ждёт 15 секунд. После яйца он приходит не позже чем через 30 секунд и с шансом 10% (20% с Omega) оказывается золотым. В Hoppity\'s Hunt Chocolate с бродячих удвоен.') },
    ...(V.residents ? [{ kind: 'table', news: 'residents', title: 'Резиденты по островам', columns: ['Остров', 'Найдено'], rows: tileRows(V.residents),
      view: view(V.residents, 'Резидент выпадает только из яиц своего острова, либо из яйца Rabbit Hitman и золотого кролика Side Dish.') }] : []),
    ...(V.eggs ? [{ kind: 'table', news: 'eggs', title: 'Места яиц, где ты ещё не брал яйцо', columns: ['Остров', 'Собрано'], rows: tileRows(V.eggs),
      view: view(V.eggs, 'За яйца в 15 разных местах острова дают отдельного Common-кролика, таких островов 10.') }] : []),
    { kind: 'table', news: 'cf-milestones', title: 'Вехи фабрики', columns: ['Rabbit', 'Chocolate за всё время'], rows: tileRows(V.factory),
      view: view(V.factory, 'Кролик за Chocolate за всё время. Если Rabbit Barn полон, кролика с вехи не забрать.') },
    ...(V.shopMs ? [{ kind: 'table', news: 'shop-milestones', title: 'Вехи Chocolate Shop', columns: ['Rabbit', 'Потратить в магазине'], rows: tileRows(V.shopMs),
      view: view(V.shopMs, 'Кролик за Chocolate, потраченный в Chocolate Shop. Среди них Mythic: Zeta, Mu, Sigma и Omega.') }] : []),
    { kind: 'table', news: 'shop', title: 'Chocolate Shop', columns: ['Предмет', 'Цена'], rows: tileRows(V.shop),
      view: view(V.shop, sp.known
        ? 'Эффект предмета — текстом игры из справочника, цена и годовой лимит по вики (05.12.2026). «Копить» — при твоей скорости фабрики.'
        : 'Эффект предмета — текстом игры из справочника, цена и годовой лимит по вики (05.12.2026).') },
    ...(V.factions ? [{ kind: 'table', news: 'factions', title: 'Фракции кроликов', columns: ['Что', 'Цена'], rows: tileRows(V.factions),
      view: view(V.factions, (market ? 'С уровня фабрики 5. Кролик фракции выпадает предметом: его можно добавить в коллекцию или продать на Bazaar. Тиры покупаются за Chocolate, смена фракции стоит 1 млрд и обнуляет тиры.' : 'С уровня фабрики 5. Кролик фракции выпадает предметом: его можно добавить в коллекцию. Тиры покупаются за Chocolate, смена фракции стоит 1 млрд и обнуляет тиры.')) }] : []),
    { kind: 'table', news: 'boosts', title: 'Что ещё ускоряет фабрику', columns: ['Что', 'Сколько'], rows: tileRows(V.boosts), view: view(V.boosts, 'По вики, сверено 05.12.2026. В расчёт скорости выше эти ускорения не входят, кроме аксессуара.') },
  ];

  if (guest) {
    return { summary: 'Фабрика ещё не открыта: зайди в /cf и накликай 50 Chocolate на Rabbit Bro.', status: 'start', sections };
  }
  const next = a.tips.map(t => ({ title: t.title, why: t.text, priority: t.prio, item: t.icon }));
  // Самая дорогая доступная покупка магазина, на которую уже хватает Chocolate
  const afford = SHOP.filter(([id, lvl, cost, need]) => lvl <= P && cost <= (ch.chocolate || 0) && !need).sort((x, y) => y[2] - x[2])[0];
  if (afford && (ch.chocolate || 0) >= (PRESTIGES[P]?.maxChocolate || Infinity) * 0.5) {
    next.push({ title: tx`Chocolate Shop: хватает на ${ctx.name ? ctx.name(afford[0]) : afford[0]}`, priority: 40, item: afford[0],
      why: 'Траты в Chocolate Shop идут в вехи магазина: это отдельные кролики, среди них Mythic Zeta, Mu, Sigma и Omega.' });
  }
  const tt = ch.timeTower || 0;
  const done = P >= CF.maxPrestige && a.maxedEmployees && tt >= 15 && (ch.rabbits || 0) >= CF.maxRabbits;
  const found = sp.known ? RARITIES.reduce((s, r) => s + sp.byRarity[r].found, 0) : ch.rabbits || 0;
  return {
    summary: tx`Уровень фабрики ${P} из ${CF.maxPrestige}, множитель ${comma(a.mult)}×, кроликов ${fmt(Math.max(found, ch.rabbits || 0))} из ${fmt(CF.maxRabbits)}${a.maxedEmployees ? ', сотрудники на капе' : ''}.`,
    status: done ? 'done' : 'progress',
    level: { label: 'Уровень фабрики', value: P, max: CF.maxPrestige },
    next: next.sort((x, y) => y.priority - x.priority),
    sections,
  };
}

export default { id: 'chocolate', title: 'Chocolate Factory', icon: 'PRESTIGE_CHOCOLATE_REALM', group: 'other', build };
