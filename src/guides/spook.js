// Гайд The Great Spook (ивент на реальный Хэллоуин) по «Шаблону гайда v1»: Fear, Primal Fear и воплощения,
// магазин Tyashoi Alchemist с тем, как добыть каждый предмет, магазин Vargul за Dark Candy, максимум Fear.
// Блоки и источники чисел — spook-view.js. Ход квестов и число убитых Primal Fear в API Hypixel не видны.
import { topNext, fmt, hasItem } from './gathering-util.js';
import { noMarket } from './catalog-kit.js';
import { linesView } from './dungeon-view.js';
import {
  shopOf, playerFear, spookStatsView, cooldownView, alchemistView, fearsView, vargulView, maxFearView,
  ALCHEMIST, VARGUL, fearCooldown, BASE_COOLDOWN, EMBLEM_CANDY,
} from './spook-view.js';
import { tx } from '../../i18n/msg.js';

const tileRows = v => (v?.items || []).map(t => [t.name, t.value || t.text || t.sub || '']);

function build(m, ctx) {
  const guest = !!m.guest;
  const cat = ctx.catalog;
  const alch = shopOf(cat, ALCHEMIST);
  const vargul = shopOf(cat, VARGUL);
  const market = !noMarket(ctx);
  const price = id => { try { return market ? ctx.price(id) || 0 : 0; } catch { return 0; } };
  const combat = m.skills?.combat?.level || 0;
  const pf = guest ? { fear: 0, parts: [] } : playerFear(ctx, alch);
  const fearItems = alch.filter(x => Number(x.item.stats?.fear) > 0 && x.item.kind !== 'accessory');
  const missing = guest ? [] : fearItems.filter(x => !hasItem(ctx, x.id));

  const next = [];
  if (!guest && combat < 10) {
    next.push({ title: tx`Combat 10 для квестов Alchemist: у тебя ${combat}`, priority: 70, why: 'Tyashoi Alchemist даёт задания только с Combat 10 и 10 часами игры на профиле.' });
  }
  if (!guest && missing.length && fearItems.length) {
    const first = missing[0];
    next.push({ title: tx`Вещи с Fear: не хватает ${missing.length} из ${fearItems.length}`, priority: 60, item: first.id,
      why: tx`Каждый Fear сокращает ожидание Primal Fear на 3 секунды: сейчас раз в ${Math.round(fearCooldown(pf.fear))} с вместо ${BASE_COOLDOWN}. Вещи продаёт Tyashoi Alchemist только во время ивента.` });
  }
  next.push({ title: 'Потрать Dark Candy у Vargul', priority: 45, item: 'DARK_CANDY',
    why: 'За вехи Vargul (траты Dark Candy) дают Great Spook Emblem для SkyBlock Level; сколько конфет нужно, вики не называет. Сами конфеты падают с Primal Fear и каждого воплощения.' });
  next.push({ title: 'Eerie Pet: 2 Ephemeral Gratitude', priority: 35, item: 'EERIE;0',
    why: 'Питомец сохраняет Fear с брони Great Spook из Wardrobe, даже когда она не надета, и усиливает урон по Primal Fear.' });

  const V = {
    stats: spookStatsView(ctx, alch, { guest, combat }),
    cooldown: cooldownView(pf, { guest }),
    alchemist: alchemistView(ctx, alch, { guest }),
    fears: fearsView(ctx),
    vargul: vargulView(ctx, vargul, { price }),
    max: maxFearView(),
  };
  const howText = [
    'The Great Spook проходит раз в год в реальном октябре и длится около двух недель. В это время чаще идут Spooky Festival и появляются особые NPC и мобы.',
    'Tyashoi Alchemist стоит у Alchemy Shop на Farm в Hub. Он меняет странные предметы на вещи Great Spook: каждая даёт стат Fear.',
    tx`Primal Fear появляется с шансом 10% при убийстве любого моба, не чаще раза в ${BASE_COOLDOWN / 60} минут. Каждый Fear сокращает ожидание на 3 секунды, минимум 15 секунд.`,
    'У Primal Fear и воплощений 5 HP, любой удар снимает 1. Looting на них не работает. В Rift они не появляются.',
    'Dark Candy падает и с Primal Fear, и с воплощения. Конфеты меняет Vargul the Unearthed в Ruins в Hub, меню открывается и командой /openvargulmenu.',
    'Fear с бронёй Great Spook ещё и отпугивает мобов, чей уровень ниже твоего Fear. С Intimidation Talisman этот эффект не складывается.',
  ];
  const sections = [
    { kind: 'table', news: 'spook-stats', title: 'The Great Spook в цифрах', columns: ['Что', 'Сколько'], rows: V.stats.tiles.map(t => [t.label, t.text]), view: V.stats },
    { kind: 'text', news: 'how', title: 'Как устроен ивент', text: howText, view: linesView(howText, ['Когда', 'Tyashoi Alchemist', 'Primal Fear', 'Бой', 'Dark Candy', 'Что ещё даёт Fear']) },
    { kind: 'table', news: 'cooldown', title: 'Fear и ожидание Primal Fear', columns: ['Fear', 'Ожидание'], rows: tileRows(V.cooldown),
      view: { ...V.cooldown, note: 'По вики: 6 минут минус 3 секунды за каждый Fear, не меньше 15 секунд. Сверено 05.12.2026.' } },
    ...(V.alchemist ? [{ kind: 'table', news: 'alchemist', title: 'Магазин Tyashoi Alchemist', columns: ['Предмет', 'Fear'], rows: tileRows(V.alchemist),
      view: { ...V.alchemist, note: 'Товары, цена и Fear из справочника, способ добыть предмет для обмена по вики (05.12.2026).' } }] : []),
    { kind: 'table', news: 'fears', title: 'Primal Fear и воплощения', columns: ['Моб', 'Как победить'], rows: tileRows(V.fears),
      view: { ...V.fears, note: 'Дроп из справочника, поведение по вики (05.12.2026).' } },
    ...(V.vargul ? [{ kind: 'table', news: 'vargul', title: 'Магазин Vargul the Unearthed', columns: ['Предмет', 'Цена'], rows: tileRows(V.vargul),
      view: { ...V.vargul, note: market ? 'Товары и цена из справочника. «За одну конфету» — цена предмета прямо сейчас минус доплата, делённая на Dark Candy.' : 'Товары и цена из справочника.' } }] : []),
    { kind: 'table', news: 'max-fear', title: 'Как собрать максимум Fear', columns: ['Что', 'Fear'], rows: tileRows(V.max), view: { ...V.max, note: 'По вики, сверено 05.12.2026.' } },
  ];
  return {
    summary: guest ? tx`Ивент на реальный Хэллоуин: Fear, Primal Fear и Dark Candy на эмблему.`
      : tx`Fear с вещей ${fmt(pf.fear)}: Primal Fear раз в ${Math.round(fearCooldown(pf.fear))} с. Ивент идёт в реальном октябре.`,
    status: guest ? 'start' : fearItems.length && !missing.length ? 'done' : 'progress',
    ...(guest ? {} : { level: { label: 'Fear с вещей', value: pf.fear, max: V.stats.level.max } }),
    next: topNext(next),
    sections,
  };
}

export default { id: 'spook', title: 'The Great Spook', icon: 'DARK_CANDY', group: 'events', build };
