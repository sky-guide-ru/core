// Общие помощники гайдов по добыче, Garden, Foraging и миньонам.
import { getItemRu } from '../items-ru/index.js';
import { tx, both, messageOf, remember } from '../../i18n/msg.js';
import { getTranslator } from '../../i18n/lang.js';
import { unitIndex } from '../lib/num-units.js';
import { obtainHint } from '../lib/npc-shop.js';

const SHORT_UNITS = [[1e3, 'тыс.', 1, 1e4], [1e6, 'млн', 1], [1e9, 'млрд', 2]];

export const M = 1_000_000;

export const fmt = n => Math.round(Number(n) || 0).toLocaleString('ru-RU');

/** 1 234 567 → «1,2 млн», 12 345 → «12,3 тыс.» */
export function short(n) {
  const v = Number(n) || 0;
  const i = unitIndex(v, SHORT_UNITS);
  if (i === 2) return tx`${(v / 1e9).toLocaleString('ru-RU', { maximumFractionDigits: 2 })} млрд`;
  if (i === 1) return tx`${(v / 1e6).toLocaleString('ru-RU', { maximumFractionDigits: 1 })} млн`;
  if (i === 0) return tx`${(v / 1e3).toLocaleString('ru-RU', { maximumFractionDigits: 1 })} тыс.`;
  return fmt(v);
}

export function plural(n, one, few, many) {
  const a = Math.abs(n) % 100, b = a % 10;
  if (a > 10 && a < 20) return many;
  if (b > 1 && b < 5) return few;
  if (b === 1) return one;
  return many;
}

/** Есть ли у игрока предмет (инвентарь, гардероб, сундуки, рюкзаки, экипировка в наборах). */
export function hasItem(ctx, id) {
  if (ctx.has(id)) return true;
  const inv = ctx.m?.inv || {};
  for (const k of ['wardrobeEquipment', 'backpackItems', 'sacksBag', 'equipment']) {
    for (const it of inv[k] || []) if (it?.id === id) return true;
  }
  return false;
}

/** Есть ли питомец этого типа; возвращает лучшего (по редкости и уровню) или null. */
export function bestPet(ctx, type) {
  const list = (ctx.m?.pets || []).filter(p => p.type === type);
  if (!list.length) return null;
  const T = ['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY', 'MYTHIC'];
  return list.sort((a, b) => T.indexOf(b.tier) - T.indexOf(a.tier) || (b.level || 0) - (a.level || 0) || b.exp - a.exp)[0];
}

/**
 * Лестница улучшений: самый высокий предмет, который уже есть, и следующий.
 * @param {string[]} ladder id по возрастанию
 */
export function ladderPos(ctx, ladder) {
  let best = -1;
  ladder.forEach((id, i) => { if (hasItem(ctx, id)) best = i; });
  return { best, have: best >= 0 ? ladder[best] : null, next: best + 1 < ladder.length ? ladder[best + 1] : null };
}

// В базе предметов скилл называется «Foraging»; в гайдах пишем Foraging, как в игре. Шанс NEU «2.5%» по-русски — «2,5%»;
// исправленной строке передаём ключ исходной, иначе английская версия её не найдёт
const fixRu = s => {
  const a = String(s || ''), b = a.replace(/«Foraging»/g, 'Foraging').replace(/(\d)\.(\d+)(?=%)/g, '$1,$2'), m = b === a ? null : messageOf(a);
  if (m) remember(b, m);
  return b;
};

/** Вещь из сундуков Dungeons: этаж, шанс за забег и цена сундука — из справочника, как в таблице сундуков; у базы NEU шансы другие
 * (Balloon Snake 3,774% против 7,69%). null — не из сундуков */
function chestWay(ctx, id) {
  const cat = ctx.catalog;
  if (!(cat?.items?.[id]?.sources || []).some(s => cat.sources[s]?.kind === 'dungeon_chest')) return null;
  const hint = obtainHint(ctx.items, id, { gameMode: ctx.m?.gameMode, cat });
  return hint.kind === 'drop' ? hint.text : null;
}

/** Как получить предмет: текст из русской базы NEU (сундуки Dungeons — из справочника) + требования + оценка стоимости по рынку. */
export function howToGet(ctx, id) {
  let r = null;
  try { r = getItemRu(id); } catch { r = null; }
  const ways = (r?.whereToGet || []).map(w => fixRu(w.textRu)).filter(Boolean);
  const chest = r?.whereToGet?.[0]?.kind === 'drop' ? chestWay(ctx, id) : null;
  if (chest) ways[0] = chest;
  const req = (r?.requirementsRu || []).map(fixRu);
  let cost = 0;
  const w0 = r?.whereToGet?.[0];
  if (w0?.cost?.length && w0.kind !== 'npc') {
    for (const c of w0.cost) cost += c.id === 'SKYBLOCK_COIN' ? c.count : ctx.price(c.id) * (c.count || 1);
  }
  const market = ctx.price(id);
  return { name: r?.nameEn || ctx.name(id), ways, req, craftCost: cost, market, wiki: r?.wikiUrl || null };
}

/** Строка «как получить» одной строкой для шага. */
export function howText(ctx, id) {
  const h = howToGet(ctx, id);
  const parts = [];
  if (h.ways[0]) parts.push(h.ways[0]);
  if (h.req.length) parts.push(h.req.join(' ').replace(/\.$/, ''));
  const price = h.market || h.craftCost;
  if (price) parts.push(tx`${h.market ? 'На рынке' : 'Ингредиенты'} ~${short(price)} монет`);
  // части уже могут кончаться точкой («…DR-X655.»), поэтому склеиваем без двойных точек
  const glue = list => list.map(p => String(p).trim().replace(/[.。]+$/, '')).filter(Boolean).join('. ');
  const ru = glue(parts);
  if (!ru) return 'Подробности в карточке предмета.';
  // склейка и срезанная точка теряют ключи частей: английский собираем из переведённых частей и отдаём парой
  const { tr } = getTranslator();
  const en = glue(parts.map(p => tr(String(p).trim())));
  return en !== ru ? both(ru, en) : ru;
}

/**
 * Шаг лестницы снаряжения для «Что делать» гайда — тот же, что в «Что делать» сайта (advisor ladderNext): по своим вещам, требованиям и деньгам.
 * g — ответ ladderNext; требований ещё нет — null. Без рынка ценой остаются только монеты NPC
 */
export function ladderStep(ctx, g) {
  const s = g?.ok ? g.step : null;
  if (!s) return null;
  return { title: s.title, why: tx`${s.why}${s.way ? tx` ${s.way}.` : ''}`, item: s.items[0], cost: (ctx.m?.mode?.market === false && !s.npc ? null : s.cost) || null, named: true };
}

/** Константы NEU (hotmlayout, hotflayout, garden, misc), если ядро их передало. */
export const constants = ctx => ctx.adv?.opts?.constants || {};

export const cell = (text, extra = {}) => ({ text: String(text), ...extra });
export const tone = (ok, warn = false) => (ok ? 'good' : warn ? 'warn' : 'bad');

// «257,7 тыс.. Начни» → «257,7 тыс. Начни». Исправленной строке передаём ключ исходной, иначе английская версия её не найдёт
function tidyDots(s) {
  const c = s.replace(/\.\.(?!\.)/g, '.').replace(/\s+\./g, '.');
  if (c !== s) { const m = messageOf(s); if (m) remember(c, m); }
  return c;
}

/** Сортирует шаги по priority и обрезает до n. */
export const topNext = (list, n = 8) => list.filter(Boolean)
  .map(x => ({ ...x, why: tidyDots(String(x.why || '')) }))
  .sort((a, b) => b.priority - a.priority).slice(0, n);

/** Первая буква строчная, если строка начинается с русского слова (для «Имя: описание» внутри фразы). */
// строка со строчной буквы сохраняет ключ перевода (tx`Возьми ${x}` → «возьми …» на /en/ переводится по тому же ключу)
export const lc = s => {
  if (!/^[А-ЯЁ][а-яё]/.test(String(s))) return String(s);
  const out = s[0].toLowerCase() + s.slice(1), m = messageOf(s);
  if (m) remember(out, m);
  return out;
};

/** Чек-лист секции (items[{ text, done, item, hint }]) → плитки «Шаблона гайда v1» (view.type 'tiles'). */
export function checklistTiles(items, { yes = 'есть', no = 'нет', size } = {}) {
  return {
    type: 'tiles', ...(size ? { size } : {}),
    items: (items || []).map((x, i) => ({
      key: String(i), icon: x.item || null, name: x.text, state: x.done ? 'done' : '',
      chip: x.done ? { text: yes, tone: 'good' } : { text: no, tone: 'warn' }, text: x.hint || null,
    })),
  };
}

const cellText = c => (c && typeof c === 'object' ? c.text : c == null ? '' : String(c));

/**
 * Таблица секции → плитки «Шаблона гайда v1». Имя — столбец name, крупное значение — столбец value,
 * подпись — столбец sub, остальные столбцы идут фактами «заголовок: значение». Тон первой ячейки:
 * good — плитка отмечена, muted — приглушена. current — индекс строки «ты здесь».
 */
export function tableTiles(sec, { name = 0, value = 1, sub = null, show = null, size = 'sm', skip = [], here = 'ты здесь' } = {}) {
  const cols = sec.columns || [];
  return {
    type: 'tiles', size, ...(show ? { show } : {}),
    items: (sec.rows || []).map((row, i) => {
      const head = row[name];
      const item = head && typeof head === 'object' ? head.item : null;
      const tone = head && typeof head === 'object' ? head.tone : null;
      const facts = row.map((c, j) => [cols[j] || '', cellText(c)]).filter(([k, v], j) => j !== name && j !== value && j !== sub && !skip.includes(j) && k && v && v !== '—');
      return {
        key: String(i), icon: item || null, ...(item ? { open: item } : {}), name: cellText(head),
        ...(sub != null && cellText(row[sub]) ? { sub: cellText(row[sub]) } : {}),
        ...(value != null && cellText(row[value]) && cellText(row[value]) !== '—' ? { value: cellText(row[value]) } : {}),
        ...(sec.current === i ? { chip: { text: here, tone: 'good' }, state: 'next' } : tone === 'good' ? { state: 'done' } : tone === 'muted' ? { state: 'off' } : {}),
        ...(facts.length ? { facts } : {}),
      };
    }),
  };
}

/** Абзацы секции → плитки с коротким заголовком: names[i] — заголовок i-го абзаца, icons[i] — значок. */
export function textTiles(text, names = [], icons = []) {
  return { type: 'tiles', size: 'sm', items: (text || []).map((t, i) => ({ key: String(i), name: names[i] || '', text: t, icon: icons[i] || null })) };
}

/**
 * Дорисовывает view секциям, у которых его нет: чек-лист и таблица — плитками, текст — плитками, если у секции есть tile.names.
 * Настройки плиток секция несёт в поле tile (оно убирается): { value, sub, show, skip, names, icons }.
 */
export function autoViews(sections) {
  for (const s of sections) {
    const o = s.tile || {};
    delete s.tile;
    if (s.view) continue;
    if (s.kind === 'checklist') s.view = checklistTiles(s.items, { size: 'sm' });
    else if (s.kind === 'table' && s.rows?.length) s.view = tableTiles(s, o);
    else if (s.kind === 'text' && o.names) s.view = textTiles(s.text, o.names, o.icons);
  }
  return sections;
}
