// «Шаблон гайда v1» для гайда Essence: запас, где взять (способы из справочника), перки и звёзды — карточками.
// Расчёт запаса, перков и звёзд — stash/index.js (analyzeEssence); этажи и сундуки — dungeon-view.js (floorIndex).
import { tx } from '../../i18n/msg.js';
import { fmt, short, plural } from './gathering-util.js';
import { noMarket } from './catalog-kit.js';
import { waysFor } from '../wiki/ways.js';
import { floorIndex } from './dungeon-view.js';

/**
 * Где взять Essence: способы из справочника (сундуки Catacombs и Kuudra, Salvage, находки, дроп мобов),
 * в конце — покупка на Bazaar, если рынок открыт. Без справочника — прежний ручной список.
 */
export function essenceWays(ctx, t) {
  const cat = ctx.catalog;
  if (!cat?.items?.[t.id]) return t.info.get;
  const lines = [], mobs = [];
  for (const w of waysFor(t.id, cat) || []) {
    if (w.text) lines.push(w.text);
    // Fig Tree Gift, Lapis Corpse и White Gift — не мобы (wiki/ways.js, what): срубленные деревья уже названы строкой выше
    else if (w.kind === 'drop') for (const st of (w.steps || []).filter(x => !x.what)) for (const mob of st.mobs || []) if (mob.name && !mobs.includes(mob.name)) mobs.push(mob.name);
  }
  if (mobs.length) lines.push(tx`Дроп с мобов: ${mobs.slice(0, 6).join(', ')}${mobs.length > 6 ? tx` и ещё ${mobs.length - 6}` : ''}.`);
  if (!noMarket(ctx)) lines.push(...t.info.get.filter(g => /^Bazaar\b/.test(g)));
  return lines.length ? lines : t.info.get;
}

/** «В цифрах»: сколько перков доведено до конца, стоимость запаса, что можно купить сейчас */
export function essenceStatsView(ctx, e) {
  const done = e.types.reduce((s, t) => s + t.perkDone, 0), all = e.types.reduce((s, t) => s + t.perks.length, 0);
  const owned = e.types.filter(t => t.amount > 0).length;
  const buyable = e.types.reduce((s, t) => s + t.buyable, 0);
  const stars = e.types.reduce((s, t) => s + t.stars.filter(x => x.affordable).length, 0);
  return {
    type: 'stats', label: tx`Перки Essence`,
    level: { value: done, max: all || 1, progress: 0, hint: tx`перков доведено до конца` },
    facts: e.total ? [[tx`Запас стоит`, short(e.total)]] : [],
    rods: [],
    tiles: [
      { key: 'kinds', icon: 'ESSENCE_WITHER', label: tx`видов Essence в запасе`, text: tx`${owned} из ${e.types.length}` },
      { key: 'buy', icon: 'ESSENCE_UNDEAD', label: tx`уровней перков можно купить`, value: buyable },
      { key: 'stars', icon: 'ESSENCE_DRAGON', label: tx`звёзд можно поставить`, value: stars },
    ],
  };
}

/** «Твои Essence»: карточка на вид — запас, цена, перки, звёзды и совет «продать или тратить» */
export function essenceTypesView(ctx, e) {
  const guest = !!ctx.m?.guest;
  return {
    type: 'tiles', size: 'sm',
    items: e.types.map(t => ({
      open: t.id, key: t.type, icon: t.id, name: tx`${t.ru} Essence`, sub: t.area || '',
      ...(guest ? {} : { value: tx`${fmt(t.amount)} шт.` }),
      chip: guest ? null : t.buyable ? { text: tx`хватает на ${t.buyable} ${plural(t.buyable, 'уровень', 'уровня', 'уровней')}`, tone: 'good' } : t.amount ? null : { text: 'нет', tone: 'muted' },
      state: guest ? undefined : t.buyable || t.stars.some(x => x.affordable) ? 'next' : t.amount ? undefined : 'off',
      facts: [
        ...(t.value ? [[tx`Стоит`, short(t.value)]] : t.price ? [[tx`Цена за штуку`, short(t.price)]] : []),
        ...(t.perks.length ? [[tx`Перки`, tx`${t.perkDone} из ${t.perks.length} до конца`], ...(t.perkLeft ? [[tx`Осталось на перки`, fmt(t.perkLeft)]] : [])] : [[tx`Перки`, tx`магазина нет`]]),
        [tx`Звёзды`, t.itemsUsing ? tx`на ${t.itemsUsing} ${plural(t.itemsUsing, 'предмет', 'предмета', 'предметов')}` : tx`не ставятся`],
      ],
      ...(!guest && t.sellNote ? { hint: t.sellNote } : {}),
    })),
  };
}

/** Один вид Essence: где взять, куда тратить, где магазин перков */
export function essenceInfoView(ctx, t) {
  const ways = essenceWays(ctx, t);
  const sp = t.info.shopPlace;
  const place = sp ? [sp.island, sp.coords ? tx`координаты ${sp.coords.join(', ')}` : '', sp.warp ? tx`ближайший /warp ${sp.warp}` : ''].filter(Boolean).join(' · ') : '';
  return {
    type: 'tiles',
    items: [
      { key: 'get', name: tx`Где взять`, icon: t.id, list: ways },
      { key: 'use', name: tx`Куда тратить`, list: t.info.use },
      { key: 'shop', name: tx`Магазин перков`, text: t.info.shop || tx`Открой меню перков в игре: вики этот магазин пока не описывает.`, ...(place ? { hint: place } : {}), ...(sp?.note ? { facts: [[tx`Когда`, sp.note]] } : {}) },
    ],
  };
}

/** Перки одного магазина карточками: уровень, цена следующего, сколько до конца и что даёт */
export function perksView(ctx, t) {
  const guest = !!ctx.m?.guest;
  return {
    type: 'tiles', size: 'sm', show: 9,
    items: t.perks.map(p => ({
      key: p.key, name: p.name,
      chip: guest ? { text: tx`уровней ${p.max}`, tone: 'muted' } : { text: tx`${p.level} / ${p.max}`, tone: p.level >= p.max ? 'good' : p.affordable ? 'warn' : 'muted' },
      state: guest ? undefined : p.level >= p.max ? 'done' : p.affordable ? 'next' : undefined,
      ...(guest ? {} : { bar: p.max ? p.level / p.max : 0 }),
      facts: guest ? [[tx`Весь перк`, fmt(p.total)]] : p.next == null ? [] : [[tx`Следующий уровень`, fmt(p.next)], [tx`До конца`, fmt(p.left)]],
      ...(p.ru ? { text: p.ru } : {}),
    })),
  };
}

/** Звёзды на своих предметах: что можно поставить уже сейчас и сколько нужно до максимума */
export function starsView(ctx, stars) {
  return {
    type: 'tiles', size: 'sm', show: 12,
    items: stars.map((s, i) => ({
      open: s.id, key: `${s.id}:${i}`, icon: s.id, name: s.name, sub: s.where || '',
      chip: { text: tx`звёзд ${s.stars} из ${s.max}`, tone: s.affordable ? 'good' : 'muted' },
      state: s.affordable ? 'next' : undefined,
      bar: s.max ? s.stars / s.max : 0,
      facts: [[tx`Следующая`, tx`${fmt(s.next)} ${s.t.ru} Essence`], [tx`До максимума`, tx`${fmt(s.need)} ${s.t.ru} Essence`]],
    })),
  };
}

/** Сколько Wither и Undead Essence лежит в сундуках каждого этажа (справочник) */
export function floorEssenceView(ctx, { myFloor = null } = {}) {
  const ix = floorIndex(ctx.catalog);
  if (!ix) return null;
  const rank = x => (x[0] === 'M' ? 10 : 0) + Number(x.slice(1));
  const items = [...ix.values()].filter(f => f.essence.WITHER || f.essence.UNDEAD).sort((a, b) => rank(a.id) - rank(b.id)).map(f => ({
    key: f.id, name: f.boss ? tx`${f.id} · ${f.boss}` : f.id,
    chip: f.id === myFloor ? { text: 'твой этаж', tone: 'good' } : null,
    state: f.id === myFloor ? 'next' : undefined,
    facts: ['WITHER', 'UNDEAD'].filter(t => f.essence[t]).map(t => [t === 'WITHER' ? 'Wither' : 'Undead', tx`${f.essence[t].min}–${f.essence[t].max}`]),
  }));
  return items.length ? { type: 'tiles', size: 'sm', items, show: 7 } : null;
}
