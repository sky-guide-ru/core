// Гайд по миньонам по «Шаблону гайда v1»: слоты за уникальные крафты, самые дешёвые следующие крафты, все типы
// по скиллам с коллекцией рецепта, Tier XII, улучшения и топливо из справочника, прочие ускорения, доход своих тиров.
// Расчёт — minions/index.js (общий со страницей «Миньоны»), блоки — minions-view.js.
import { neu } from '../neu.js';
import { short, plural, constants, topNext } from './gathering-util.js';
import { SLOT_STEPS, COMMUNITY_SLOTS_MAX, minionSlots, analyzeMinions, roman } from '../minions/index.js';
import { card, noMarket } from './catalog-kit.js';
import { linesView } from './dungeon-view.js';
import {
  minionIndex, minionStatsView, ladderView, cheapestView, typesView, tierTwelveView, modifiersView, speedView, profitView, TIER_SBXP,
} from './minions-view.js';
import { collTier } from '../collections/index.js';
import { tx } from '../../i18n/msg.js';
export { SLOT_STEPS, minionSlots };

const tileRows = v => (v?.items || []).map(t => [t.name, t.value || t.text || '']);

export default {
  id: 'minions', title: 'Миньоны', icon: 'WHEAT_GENERATOR_12', group: 'other',
  build(m, ctx) {
    const cat = ctx.catalog;
    const guest = !!m.guest;
    const market = !noMarket(ctx);
    const a = analyzeMinions(m, {
      items: ctx.items || neu.items, constants: constants(ctx), price: ctx.price, name: ctx.name,
      npcSell: id => Number(card(cat, id)?.npcSell || 0),
    });
    const list = minionIndex(cat);
    const price = id => { try { return market ? ctx.price(id) || 0 : 0; } catch { return 0; } };
    const maxSlots = SLOT_STEPS[SLOT_STEPS.length - 1][1] + COMMUNITY_SLOTS_MAX;

    // ── Что делать: слоты, слоты у Elizabeth, ближайшие закрытые рецепты, топливо
    const next = [];
    if (a.nextAt != null) {
      const cheap = a.toNext.slice(0, 6).map(c => tx`${c.name} ${roman(c.tier)} (~${short(c.cost)})`).join(', ');
      next.push({
        title: tx`${a.left} ${plural(a.left, 'новый крафт', 'новых крафта', 'новых крафтов')} до ${a.totalSlots + 1}-го слота миньона`, priority: a.left <= 5 ? 74 : 56,
        why: a.toNextCost != null
          ? tx`Уникальных крафтов: ${a.unique}, следующий слот на ${a.nextAt}. Дешевле всего добрать: ${cheap}${a.toNext.length > 6 ? ' и др.' : ''} — всего ~${short(a.toNextCost)}${a.npcOnly ? ' по ценам NPC' : ''}.`
          : tx`Уникальных крафтов: ${a.unique}, следующий слот на ${a.nextAt}. Самые дешёвые следующие тиры — в блоке ниже.`,
      });
    }
    if (!guest && a.community < a.communityMax) {
      next.push({
        title: tx`Слот миньона у Elizabeth: ${a.community} из ${a.communityMax}`, priority: 44,
        why: 'Community Shop, раздел Account & Profile Upgrades: слот бесплатный, открывается временем (1, 4, 8, 16 и 24 дня на уровень), общий на кооп и не зависит от крафтов.',
      });
    }
    if (!guest) {
      // Закрытые рецепты, до которых ближе всего по коллекции
      const near = list.filter(t => t.coll && !(a.types.find(x => x.type === t.type)?.top)).map(t => ({ t, have: collTier(m, t.coll.item) }))
        .filter(x => x.have?.seen && x.have.tier < x.t.coll.tier && x.t.coll.amount > 0)
        .map(x => ({ ...x, left: Math.max(0, x.t.coll.amount - x.have.amount) })).sort((x, y) => x.left - y.left).slice(0, 3);
      if (near.length) {
        next.push({
          title: tx`Открыть рецепт: ${near[0].t.name}`, priority: 38,
          why: tx`Новый тип миньона даёт сразу несколько дешёвых уникальных крафтов. Ближе всего: ${near.map(x => tx`${x.t.name} (${x.t.reqText}, осталось ${short(x.left)})`).join(', ')}.`,
        });
      }
    }
    next.push({ title: 'Топливо навсегда вместо угля', priority: 30, why: 'Enchanted Lava Bucket, Magma Bucket или Plasma Bucket кладутся один раз и ускоряют миньона на 25–35% без расхода.' });

    // ── Блоки
    const V = {
      stats: minionStatsView(ctx, a),
      ladder: ladderView(a),
      cheapest: cheapestView(ctx, a),
      types: typesView(ctx, list, a, { guest }),
      twelve: tierTwelveView(ctx, list, a),
      mods: modifiersView(ctx, { price, guest }),
      speed: speedView(ctx, { guest }),
      profit: profitView(ctx, a),
    };
    const coop = m.coop?.members?.length > 1;
    const howText = [
      tx`Слот даёт набор уникальных крафтов: каждый тир каждого миньона считается один раз. Всего слотов до ${maxSlots}: 5 на старте, ${SLOT_STEPS.length - 1} за крафты и ${COMMUNITY_SLOTS_MAX} у Elizabeth.`,
      coop ? 'В коопе уникальные крафты всех участников складываются: здесь посчитаны крафты всего кооператива.' : 'В коопе уникальные крафты всех участников складываются, слоты общие.',
      tx`Первый крафт тира даёт SkyBlock XP: 1 за тиры I–VI, затем ${TIER_SBXP.slice(7).join(', ')} за VII–XII.`,
      'Самый дешёвый способ добрать слоты — низкие тиры тех миньонов, которых ещё нет. Скрафченный миньон можно сразу улучшать дальше: тиры ниже уже засчитаны.',
      'Миньон работает всегда, даже когда остров не загружен. В нём 1 слот топлива, 1 слот отгрузки и 2 слота улучшений. Время действия = базовое / (1 + сумма всех ускорений).',
      'Опыт скилла приходит, когда забираешь дроп из миньона, и растёт от Wisdom.',
    ];
    const sections = [
      { kind: 'table', news: 'minions-stats', title: 'Миньоны в цифрах', columns: ['Что', 'Сколько'], rows: V.stats.tiles.map(t => [t.label, t.text]), view: V.stats },
      { kind: 'text', news: 'how', title: 'Как работают миньоны и слоты', text: howText, view: linesView(howText, ['Слоты', 'Кооп', 'SkyBlock XP', 'Как добирать', 'Что в миньоне', 'Опыт']) },
      { kind: 'table', news: 'ladder', title: 'Лестница слотов', columns: ['Слотов', 'Уникальных крафтов'], rows: tileRows(V.ladder), view: { ...V.ladder, note: 'Слоты за крафты, без пяти слотов Elizabeth. Сверено с вики 05.12.2026: последний слот на 700 крафтах.' } },
      ...(V.cheapest ? [{ kind: 'table', news: 'cheapest', title: 'Самые дешёвые новые крафты', columns: ['Миньон', 'Цена'], rows: tileRows(V.cheapest),
        view: { ...V.cheapest, note: a.npcOnly ? 'Цена материалов по продаже NPC, без миньона прошлого тира. Подсвечены крафты, которых хватит до следующего слота.' : 'Цена материалов прямо сейчас, без миньона прошлого тира. Подсвечены крафты, которых хватит до следующего слота.' } }] : []),
      ...(V.types ? [{ kind: 'table', news: 'types', title: 'Все миньоны по скиллам', columns: ['Миньон', 'Тир'], rows: tileRows(V.types),
        view: { ...V.types, note: guest ? 'Типы, тиры и коллекция рецепта из справочника.' : 'Типы, тиры и коллекция рецепта из справочника. «Рецепт закрыт» — коллекция ещё не дошла до нужного тира.' },
        link: { href: '#/minions', text: 'Страница «Миньоны»: все тиры и доходность' } }] : []),
      ...(V.twelve ? [{ kind: 'table', news: 'tier12', title: 'Tier XII: у кого купить', columns: ['NPC', 'Миньоны'], rows: V.twelve.items.map(t => [t.name, t.facts[0][1]]),
        view: { ...V.twelve, note: 'Tier XII не крафтится из материалов, но считается уникальным крафтом. Продавцы и цены из справочника.' } }] : []),
      ...(V.mods ? [{ kind: 'table', news: 'mods', title: 'Улучшения, топливо и отгрузка', columns: ['Предмет', 'Что даёт'], rows: V.mods.items.map(t => [t.name, t.text]),
        view: { ...V.mods, note: market ? 'Список и эффект из справочника, эффект текстом игры. Цена прямо сейчас. Топливо Inferno Minion здесь не показано: оно работает только в нём.' : 'Список и эффект из справочника, эффект текстом игры. Топливо Inferno Minion здесь не показано: оно работает только в нём.' } }] : []),
      { kind: 'table', news: 'speed', title: 'Что ещё ускоряет миньонов', columns: ['Что', 'Сколько'], rows: tileRows(V.speed),
        view: { ...V.speed, note: 'По вики, сверено 05.12.2026. Все ускорения складываются между собой, с топливом и улучшениями.' } },
      ...(V.profit ? [{ kind: 'table', news: 'profit', title: 'Доход твоих миньонов', columns: ['Миньон', 'В сутки'], rows: tileRows(V.profit),
        view: { ...V.profit, note: a.npcOnly ? 'С одного миньона на твоём тире по ценам NPC, без топлива и улучшений. Миньоны с редким дропом не считаются.' : 'С одного миньона на твоём тире по текущим ценам, без топлива и улучшений. Миньоны с редким дропом не считаются.' },
        link: { href: '#/minions', text: 'Страница «Миньоны»: доходность всех типов' } }] : []),
    ];

    return {
      summary: tx`${a.totalSlots} ${plural(a.totalSlots, 'слот', 'слота', 'слотов')} · ${a.unique} уникальных крафтов${a.nextAt ? tx` · до следующего слота ${a.left}` : ''}`,
      status: a.nextAt == null ? 'done' : 'progress',
      level: { label: 'Слоты миньонов', value: a.totalSlots, max: maxSlots },
      next: topNext(next),
      sections,
    };
  },
};
