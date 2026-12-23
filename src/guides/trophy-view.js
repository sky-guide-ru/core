// Гайд Trophy Fish по «Шаблону гайда v1» (docs/guide-template.md): сборщики блоков view.
// rows/text секций остаются для SEO, сайт рисует view.
import { TIERS, TIER_RU } from './fishing-data.js';
import { SPOTS, PITY, TFC_CAP, catchesPerHour } from './trophy-data.js';
import { fmtNum } from '../advisor/lib/util.js';
import { noMarket } from './catalog-kit.js';
import { tx } from '../../i18n/msg.js';
import { isEn } from '../../i18n/lang.js';

const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI'];
const fishId = (key, tier = 'bronze') => tx`${key.toUpperCase()}_${tier.toUpperCase()}`;
const bestTier = f => [...TIERS].reverse().find(t => f.tiers[t]) || 'bronze';
const pctTxt = p => tx`${String(+(p * 100).toFixed(p < 0.01 ? 2 : 1)).replace('.', ',')}%`;
const EN_LETTER = { bronze: 'B', silver: 'S', gold: 'G', diamond: 'D' };
const tierLetters = f => TIERS.map(t => `${isEn() ? EN_LETTER[t] : TIER_RU[t][0].toUpperCase()}${f.tiers[t] ? '✓' : '·'}`).join(' ');

/** «В цифрах»: кольцо — виды с алмазом, под ним тиры «этот или выше», удочка и Hunter Armor; плитки. */
export function statsView(ctx, { counts, tfc, total }) {
  const t = counts.tiers;
  const hunterId = tfc.hunter ? tx`${tfc.hunter.set}_CHESTPLATE` : null;
  return {
    type: 'stats', label: 'Видов с алмазом',
    level: { value: t.diamond.exact, max: 18, progress: 0, hint: t.diamond.exact >= 18 ? null : tx`ещё ${18 - t.diamond.exact} до Master` },
    facts: [['Бронза+', tx`${t.bronze.atLeast}/18`], ['Серебро+', tx`${t.silver.atLeast}/18`], ['Золото+', tx`${t.gold.atLeast}/18`]],
    rods: [
      { label: 'Лавовая удочка', id: tfc.rod, name: tfc.rod ? ctx.name(tfc.rod) : null, none: 'нет лавовой удочки' },
      { label: 'Hunter Armor', id: hunterId, name: hunterId ? tx`${ctx.name(hunterId).replace(/ Chestplate$/, '')} ${tfc.hunter.n}/4` : null, none: 'нет' },
    ],
    tiles: [
      { key: 'caught', label: 'Trophy Fish поймано', value: total, icon: 'GOLDEN_FISH_GOLD' },
      { key: 'tfc', label: 'Trophy Chance', text: tx`~${fmtNum(tfc.total)}`, sub: tx`шанс каждого вида ×${String(+(1 + tfc.total / 100).toFixed(2)).replace('.', ',')}`, icon: 'MAGMA_FISH' },
      { key: 'species', label: 'Видов поймано', text: tx`${counts.species}/18`, icon: 'BLOBFISH_BRONZE' },
      { key: 'charm', label: 'Charm на удочке', text: tfc.charm ? ROMAN[tfc.charm] || String(tfc.charm) : 'нет', sub: tfc.charm >= 5 ? null : noMarket(ctx) ? 'до V: книги с рыбалки + Anvil' : 'до V: книги на Bazaar', icon: 'ENCHANTED_BOOK' },
    ],
  };
}

/** Odger: ранги, что принести на следующий, сетка 18 видов (тот же блок, что в гайде Fishing). */
export function odgerView(fish, ranks, counts, rewardsKnown) {
  const goal = ranks.find(r => !r.ready) || null;
  const lacks = (f, r) => (r.need === 'diamond' ? !TIERS.every(t => f.tiers[t] > 0) : !f.atLeast[r.need]);
  return {
    type: 'trophy', counts, rewardsKnown,
    ranks: ranks.map(r => ({
      n: r.n, name: r.name, need: r.need, have: Math.min(r.have, r.count), count: r.count, ready: r.ready, claimed: r.claimed, reward: r.reward,
      needRu: r.need === 'bronze' ? tx`${r.count} видов на бронзу+` : r.need === 'diamond' ? 'все 4 тира у всех 18' : tx`${TIER_RU[r.need]}+ у всех 18`,
      item: tx`${r.armor}_CHESTPLATE`, goal: goal === r,
      bring: r.ready ? [] : fish.filter(f => lacks(f, r)).map(f => ({
        key: f.key, name: f.name, how: f.spot, best: f.best,
        missing: r.need === 'diamond' ? TIERS.filter(t => !f.tiers[t]) : [r.need],
        item: fishId(f.key, r.need === 'diamond' ? TIERS.find(t => !f.tiers[t]) : r.need),
      })),
    })),
    fish: fish.map(f => ({ key: f.key, name: f.name, rarity: f.rarity, how: f.spot, tiers: f.tiers, total: f.total, best: f.best })),
  };
}

const GOAL_TONE = { bronze: 'warn', silver: 'muted', gold: 'warn', master: 'good' };
const GOAL_SHORT = { bronze: 'новый вид', silver: 'серебро', gold: 'золото', master: 'все тиры' };

/** Личный план: плитка на каждый шаг, сверху — сколько осталось до каждой награды. */
export function planView(steps, goals, hoursText, { totals = null, pace = null, rod = null } = {}) {
  const head = goals.map(g => {
    const list = steps.filter(s => s.goal === g.goal);
    const h = totals?.[g.goal] ?? list.reduce((a, s) => Math.max(a, s.hours), 0);
    return { label: g.title.split(':')[0], value: list.length ? tx`${list.length} · ${hoursText(h)}` : '✓', tone: list.length ? undefined : 'good' };
  });
  return {
    type: 'tiles', head, show: 9, size: 'sm',
    note: tx`Сначала новые виды, потом серебро, золото и все тиры; внутри — от быстрого к долгому. Сверху — время до цели целиком${pace ? tx`, ${rod ? tx`с ${rod} ` : ''}при Fishing Speed ${pace.speed} (~${fmtNum(Math.round(catchesPerHour(pace.speed)))} уловов в час)` : ''}.`,
    items: steps.map((s, i) => ({
      key: tx`${s.goal}-${s.key}`, icon: fishId(s.key, s.goal === 'master' ? 'diamond' : s.goal === 'bronze' ? 'bronze' : s.goal), name: s.name,
      chip: { text: GOAL_SHORT[s.goal], tone: GOAL_TONE[s.goal] }, sub: tx`${s.spot} · сейчас ${tierLetters(s.fish)}`, state: i === 0 ? 'next' : '',
      value: hoursText(s.hours), valueTone: s.hours > 50 ? 'warn' : undefined,
      facts: [
        ...(s.need > 1.5 ? [['Нужно этого вида', tx`~${fmtNum(Math.ceil(s.need))}`]] : []),
        ...(s.catches ? [['Всего уловов', tx`~${fmtNum(Math.ceil(s.catches))}`]] : []),
      ],
      hint: s.chain ? tx`Цепочка: ~${fmtNum(s.chain.corrupted)} Corrupted Bait → ${fmtNum(s.chain.obf1)} Obfuscated 1${s.chain.obf2 ? tx` → ${fmtNum(s.chain.obf2)} Obfuscated 2` : ''}` : null,
    })),
  };
}

/** Trophy Chance: что уже даёт стат и что можно добавить. */
export function boostsView(tfc, extra, cat = null) {
  // Карточка открывает предмет или питомца, если он есть в справочнике
  const link = id => (id && cat?.items?.[id] ? { icon: id, open: id } : { icon: id && !id.includes(';') && id !== 'HELLSTORM' ? id : null });
  return {
    type: 'tiles', size: 'sm',
    head: [{ label: 'Сейчас', value: tx`~${fmtNum(tfc.total)}`, tone: 'good' }, { label: 'Предел', value: String(TFC_CAP) }],
    note: tx`Итог шанса вида = база × (1 + стат/100). Golden Fish стат не касается.`,
    items: [
      ...tfc.parts.map((p, i) => ({ key: tx`have-${i}`, ...link(p.what), name: p.label, value: tx`+${fmtNum(p.value)}`, chip: { text: 'есть', tone: 'good' }, state: 'done' })),
      ...extra.map(([id, label, v, have, hint], i) => ({
        key: tx`add-${i}`, ...link(id), name: label, value: v, hint,
        chip: have ? { text: 'есть', tone: 'good' } : have === null ? { text: 'не видно', tone: 'muted' } : { text: 'можно добавить', tone: 'warn' },
        state: have ? 'done' : '',
      })),
    ],
    unknown: tfc.unknown,
  };
}

/** Что поднимает шанс золотого и алмазного тира. */
export function tierBoostsView(rows) {
  return {
    type: 'tiles', size: 'sm',
    note: 'Меняют тир пойманного трофея, а не шанс поймать вид.',
    items: rows.map(([id, name, tier, value, hint, have], i) => ({
      key: tx`tier-${i}`, icon: id.includes(';') || id === 'HELLSTORM' ? null : id, name, sub: tier, value, hint,
      chip: have ? { text: 'есть', tone: 'good' } : have === null ? null : { text: 'можно добавить', tone: 'warn' },
      state: have ? 'done' : '',
    })),
  };
}

const num = n => String(n).replace('-', '−');
/** «−244 77 −729 (Mystic Marsh)»; у гейзера точек девять — первые три и сколько ещё */
export function coordsText(coords, max = 3) {
  const one = c => tx`${num(c.x)} ${num(c.y)} ${num(c.z)}`;
  const zones = new Set(coords.map(c => c.zone));
  const list = coords.slice(0, max).map(c => (zones.size > 1 && c.zone ? tx`${one(c)} (${c.zone})` : one(c))).join(' · ');
  return coords.length > max ? tx`${list} и ещё ${coords.length - max}` : list;
}

/** Все 18 видов: условие, шанс, гарантия, разделка. Сначала те, где не хватает тиров. */
export function fishView(fish, tfcTotal, fishP) {
  const left = (f, t, at) => (f.tiers[t] ? '✓' : f.total >= at ? 'скоро' : fmtNum(at - f.total));
  const sorted = [...fish].sort((a, b) => TIERS.filter(t => !b.tiers[t]).length - TIERS.filter(t => !a.tiers[t]).length);
  return {
    type: 'tiles', show: 6,
    note: tx`«Твой шанс» — за улов при выполненном условии, с Trophy Chance ~${fmtNum(tfcTotal)}. 100-й улов вида — золото, 600-й — алмаз, если их ещё не было.`,
    items: sorted.map(f => {
      const missing = TIERS.filter(t => !f.tiers[t]);
      const p = fishP(f, tfcTotal);
      return {
        key: f.key, icon: fishId(f.key, bestTier(f)), name: f.name, sub: f.spot,
        chip: !f.total ? { text: 'не поймана', tone: 'bad' } : missing.length ? { text: tx`нет: ${missing.map(t => TIER_RU[t]).join(', ')}`, tone: 'warn' } : { text: 'все тиры', tone: 'good' },
        state: missing.length ? '' : 'done',
        facts: [
          ['Твой шанс', f.golden ? '1 за 8–12 мин' : f.mana ? 'мана ÷ 1000 %' : tx`${pctTxt(p)} (база ${pctTxt(f.base)})`],
          ...(f.golden ? [] : [['До гарантии', tx`золото ${left(f, 'gold', PITY.gold)} · алмаз ${left(f, 'diamond', PITY.diamond)}`]]),
          ...(f.total ? [['Поймано', fmtNum(f.total)]] : []),
          ['Разделка', tx`${f.fillet.join(' / ')} Magmafish`],
          ...(f.coords?.length ? [[f.coords[0].kind === 'geyser' ? 'Гейзер (x y z)' : 'Координаты (x y z)', coordsText(f.coords)]] : []),
        ],
        ...(f.map && (f.zones?.length || f.coords?.length) ? { map: { island: f.map, zones: f.zones || [], coords: f.coords || [] } } : {}),
        text: f.cond,
        hint: f.hard ? tx`Трудный: ${f.hard}.` : null,
      };
    }),
  };
}

/** Точки, где ловится несколько видов разом. */
export function spotsView(fish) {
  return {
    type: 'tiles',
    note: 'Все виды, чьи условия выполнены, бросаются в одном улове.',
    items: Object.entries(SPOTS).map(([k, s]) => {
      const here = fish.filter(x => x.group === k);
      const left = here.filter(x => !x.tiers.diamond);
      return {
        key: k, name: s.title, text: s.text, items: here.map(x => fishId(x.key, bestTier(x))),
        chip: left.length ? { text: tx`без алмаза: ${left.length}`, tone: 'warn' } : { text: 'всё собрано', tone: 'good' },
        state: left.length ? '' : 'done',
      };
    }),
  };
}

/** Механика короткими карточками. */
export function factsView(items) {
  return { type: 'tiles', size: 'sm', items: items.map(([name, text, icon], i) => ({ key: String(i), name, text, icon: icon || null })) };
}

/** Улучшения удочки: плитка на каждое, сверху — удочка, её Trophy Chance и Fishing Speed, время до Master. */
export function rodView(ups, { rod, rodName, tfc, pace, master, hoursText, fmtCoins }) {
  const rodPart = tfc.parts.filter(p => ['Удочка', 'Trophy Line на удочке'].includes(p.label) || p.what === 'ESSENCE_CRIMSON').reduce((s, p) => s + p.value, 0);
  const firstOpen = ups.find(u => !u.have && !u.locked && !u.side && !u.part);
  return {
    type: 'tiles', size: 'sm',
    head: [
      { label: rodName, value: tx`+${fmtNum(rodPart)} Trophy Chance` },
      { label: 'Fishing Speed', value: String(pace.speed) },
      ...(master ? [{ label: 'До Master', value: hoursText(master) }] : []),
    ],
    note: tx`Считается для ${rodName}: с ней Master ближе всего. «Быстрее» — на сколько сократится личный план до Master, если добавить только это улучшение.`,
    items: ups.map(u => ({
      key: u.key, icon: u.id, open: u.key === 'charm' || u.key === 'stars' ? undefined : u.id, name: u.name, sub: u.gives,
      chip: u.warn ? { text: u.warn, tone: 'bad' } : u.have ? { text: u.haveText || 'есть', tone: 'good' } : u.locked ? { text: u.locked, tone: 'muted' } : u.free ? { text: 'не важен', tone: 'muted' } : { text: u.side ? 'нужна' : u.part ? 'для Хотспотов' : 'можно взять', tone: u.part ? 'muted' : 'warn' },
      state: u.warn ? 'warn' : u.have ? 'done' : u === firstOpen ? 'next' : '',
      value: !u.have && u.saved >= 0.5 ? tx`Master быстрее на ${hoursText(u.saved)}` : null, valueTone: 'good',
      facts: u.have ? [] : [
        ...(u.price ? [['Цена', tx`${u.from ? 'от ' : ''}${fmtCoins(u.price)}${u.unit ? tx` ${u.unit}` : ''}`]] : []),
        ...(u.req ? [['Нужно', u.req]] : []),
      ],
      text: u.text, link: u.link || undefined,
    })),
  };
}
