// Гайд Carnival (перк Foxy «Chivalrous Carnival») по «Шаблону гайда v1»: мини-игры и очки, цели Chantelle,
// Carnival Tickets, маски и перки ивентов у Doug. Идёт ли Carnival сейчас — по перкам мэра (calendar).
// Блоки и источники чисел — carnival-view.js. Счёт игр и Carnival Tokens в API Hypixel не видны.
import { calendarView, activePerks } from '../calendar/index.js';
import { neu } from '../neu.js';
import { constants, fmt, topNext, hasItem } from './gathering-util.js';
import { linesView } from './dungeon-view.js';
import {
  maskIndex, perkIndex, carnivalStatsView, gamesView, scoresView, goalsView, ticketsView, masksView, perksView,
  GOAL_TOKENS, GOAL_TICKETS, TICKETS_PER_GAME, POINTS_PER_TOKEN,
} from './carnival-view.js';
import { tx } from '../../i18n/msg.js';

const tileRows = v => (v?.items || []).map(t => [t.name, t.value || t.text || t.sub || '']);

function build(m, ctx) {
  const guest = !!m.guest;
  const cat = ctx.catalog;
  const masks = maskIndex(cat);
  const perks = perkIndex(constants(ctx).carnivalshops || neu.constants?.carnivalshops);
  let on = false, cal = null, foxyCand = null;
  try { cal = calendarView(Date.now()); on = activePerks().includes('Chivalrous Carnival'); foxyCand = cal.election?.candidates?.find(c => c.name === 'Foxy') || null; } catch { /* календарь ещё не загружен */ }

  const wear = masks.filter(x => !x.bag);
  const missing = guest ? [] : wear.filter(x => !hasItem(ctx, x.id));
  const bag = masks.find(x => x.bag);
  const next = [];
  if (on) {
    next.push({ title: 'Carnival открыт: забери 25 Carnival Tickets', priority: 80, item: 'CARNIVAL_TICKET',
      why: tx`Carnival Leader выдаёт 25 билетов раз в реальные сутки: это 5 игр. Сначала закрой цели Chantelle: ${fmt(GOAL_TOKENS)} Carnival Tokens и ${GOAL_TICKETS} билетов за год.` });
  } else {
    next.push({ title: foxyCand ? tx`Foxy на выборах: ${foxyCand.pct ?? '?'}%` : 'Carnival закрыт: копи Carnival Tickets', priority: 40, item: 'CARNIVAL_TICKET',
      why: tx`Carnival работает, только когда у Foxy (мэр или министр) есть перк Chivalrous Carnival${cal?.mayor ? tx` (мэр сейчас ${cal.mayor.name})` : ''}. Билеты копятся заранее: Jacob's Farming Contest, Spooky Festival, Harvest Feast, Chantelle на Garden.` });
  }
  if (!guest && bag && !hasItem(ctx, bag.id)) {
    next.push({ title: tx`Первая покупка: Carnival Mask Bag за ${fmt(bag.tokens)} Tokens`, priority: 55, item: bag.id,
      why: 'Сумка лежит в Accessory Bag и даёт +1 Intelligence за каждую разную маску внутри. Без неё маски занимают инвентарь.' });
  }
  if (missing.length) {
    const cheap = missing[0];
    next.push({ title: tx`Маски: не хватает ${missing.length} из ${wear.length}`, priority: 45, item: cheap.id,
      why: tx`Дешевле всего ${ctx.name ? ctx.name(cheap.id) : cheap.id} за ${fmt(cheap.tokens)} Tokens. Все недостающие: ${fmt(missing.reduce((s, x) => s + x.tokens, 0))} Tokens.` });
  }
  next.push({ title: 'Перки ивентов бери под свой ивент', priority: 30,
    why: 'Перк работает только на своём ивенте. Первые тиры дешёвые: 50 или 100 Tokens. Последний тир перков из двух тиров стоит 1 000.' });

  const V = {
    stats: carnivalStatsView(ctx, masks, perks, { guest }),
    games: gamesView(ctx),
    scores: scoresView(),
    goals: goalsView(),
    tickets: ticketsView(ctx),
    masks: masksView(ctx, masks, { guest }),
    perks: perksView(perks),
  };
  const howText = [
    'Carnival появляется в Hub, когда мэром выбрана Foxy с перком Chivalrous Carnival. Попасть можно через /warp carnival.',
    tx`Каждая игра стоит ${TICKETS_PER_GAME} Carnival Tickets. За каждые ${POINTS_PER_TOKEN} очков дают 1 Carnival Token: игра на 3 000 очков приносит 30.`,
    'Для игры нужен свободный слот хотбара: NPC выдаёт инструмент. Во время игры не работают способности, Storage, Ender Chest и Backpacks.',
    'Chantelle у входа показывает счёт за год и за всё время и выдаёт награды за цели. Цели обновляются каждый Carnival.',
    'Carnival закрывается за 15 минут до конца срока Foxy: новую игру уже не начать. Doug остаётся ещё на 5 минут, так что Tokens лучше потратить заранее.',
    'Билеты из Events Sack тратятся прямо из мешка, доставать их не нужно.',
  ];
  const sections = [
    { kind: 'table', news: 'carnival-stats', title: 'Carnival в цифрах', columns: ['Что', 'Сколько'], rows: V.stats.tiles.map(t => [t.label, t.text]), view: V.stats },
    { kind: 'text', news: 'how', title: 'Как устроен Carnival', text: howText, view: linesView(howText, ['Когда открыт', 'Цена и награда', 'Перед игрой', 'Chantelle', 'Закрытие', 'Events Sack']) },
    { kind: 'table', news: 'games', title: 'Мини-игры', columns: ['Игра', 'Время'], rows: tileRows(V.games), view: { ...V.games, note: 'По вики, сверено 05.12.2026. Инструмент выдаёт NPC игры.' } },
    { kind: 'table', news: 'scores', title: 'За что дают очки', columns: ['Цель', 'Очки'], rows: tileRows(V.scores), view: { ...V.scores, note: 'По вики, сверено 05.12.2026.' } },
    { kind: 'table', news: 'goals', title: 'Цели Chantelle', columns: ['Цель', 'Награда'], rows: tileRows(V.goals),
      view: { ...V.goals, note: 'Цели даются раз за Carnival. Выполненные цели в API Hypixel не видны, поэтому отметок здесь нет.' } },
    { kind: 'table', news: 'tickets', title: 'Где взять Carnival Tickets', columns: ['Источник', 'Сколько'], rows: tileRows(V.tickets),
      view: { ...V.tickets, note: 'По вики, сверено 05.12.2026. Билеты привязаны к коопу и не продаются.' } },
    ...(V.masks ? [{ kind: 'table', news: 'masks', title: 'Маски у Doug', columns: ['Маска', 'Цена'], rows: tileRows(V.masks),
      view: { ...V.masks, note: guest ? 'Цена, статы и способность из справочника.' : 'Цена, статы и способность из справочника. «Есть» — маска лежит в инвентаре или хранилищах; маски внутри Carnival Mask Bag в API не видны.' } }] : []),
    ...(V.perks ? [{ kind: 'table', news: 'perks', title: 'Перки ивентов у Doug', columns: ['Перк', 'Цена'], rows: tileRows(V.perks),
      view: { ...V.perks, note: 'Список и цены тиров из данных игры, эффект по вики (05.12.2026). Купленные тиры в API Hypixel не видны.' } }] : []),
  ];
  const own = wear.length - missing.length;
  return {
    summary: on ? tx`Carnival открыт. Игра стоит ${TICKETS_PER_GAME} Carnival Tickets, цели за год дают ${fmt(GOAL_TOKENS)} Tokens.`
      : tx`Carnival закрыт${cal?.mayor ? tx`: мэр сейчас ${cal.mayor.name}` : ''}. Открывается при Foxy с перком Chivalrous Carnival.`,
    status: guest ? 'start' : wear.length && own >= wear.length ? 'done' : 'progress',
    ...(guest ? {} : { level: { label: 'Маски Carnival', value: own, max: wear.length || 6 } }),
    next: topNext(next),
    sections,
  };
}

export default { id: 'carnival', title: 'Carnival', icon: 'CARNIVAL_TICKET', group: 'events', build };
