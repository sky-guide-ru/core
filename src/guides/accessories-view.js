// «Шаблон гайда v1» для гайда Accessories: Accessory Power, линейки, откуда брать, Powers, Tuning и слоты сумки.
// Аксессуары, линейки, редкости, этапы и способы добычи — из справочника; свои аксессуары и шаги — из разбора
// профиля (analysis.acc, parse/gear.js), Powers — analysis/maxwell.js. Правила механики сверены с вики (04.12.2026).
import { tx } from '../../i18n/msg.js';
import { num, fmtCoins, plural } from './combat/util.js';
import { card, nameOf, noMarket, stagesView, hereByLevel } from './catalog-kit.js';
import { powerScale } from '../analysis/maxwell.js';
import { TUNING_PER_POINT, TUNING_RU } from '../analysis/wealth-data.js';

export const AP_BY_RARITY = { COMMON: 3, UNCOMMON: 5, RARE: 8, EPIC: 12, LEGENDARY: 16, MYTHIC: 22, SPECIAL: 3, VERY_SPECIAL: 5 };
const RARITIES = ['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY', 'MYTHIC', 'SPECIAL', 'VERY_SPECIAL'];
const RARITY_NAME = { COMMON: 'Common', UNCOMMON: 'Uncommon', RARE: 'Rare', EPIC: 'Epic', LEGENDARY: 'Legendary', MYTHIC: 'Mythic', SPECIAL: 'Special', VERY_SPECIAL: 'Very Special' };
const rk = r => String(r || '').replace(' ', '_');
const n = v => Number(v || 0);
const one = v => String(Math.round(v * 10) / 10).replace('.', ',');

/** Сколько Accessory Power даёт аксессуар: по редкости, Hegemony Artifact — вдвое */
export const apOf = c => (AP_BY_RARITY[rk(c?.rarity)] || 0) * (c?.id === 'HEGEMONY_ARTIFACT' ? 2 : 1);

const memo = new WeakMap();
/**
 * Аксессуары справочника по линейкам (Talisman → Ring → Artifact → Relic).
 * → { all: Map id → card, families: [{ ids[] от младшего к старшему, top }], familyOf: Map id → family, max }
 * В Rift свои аксессуары: Accessory Power они не дают и в линейки не идут.
 */
export function accIndex(cat) {
  if (!cat?.items) return null;
  let ix = memo.get(cat);
  if (ix) return ix;
  const all = new Map();
  for (const c of Object.values(cat.items)) {
    if (c.kind !== 'accessory' || c.rarity === 'UNOBTAINABLE' || /^TEST_/.test(c.id) || !apOf(c)) continue;
    if (c.flags?.origin === 'RIFT' && !c.flags?.riftTransfer) continue;
    all.set(c.id, c);
  }
  const ups = id => (all.get(id)?.labels?.upgradesTo || []).map(x => x.replace(/^item:/, '')).filter(x => all.has(x));
  const parent = new Map([...all.keys()].map(id => [id, id]));
  const find = id => { let r = id; while (parent.get(r) !== r) r = parent.get(r); parent.set(id, r); return r; };
  for (const id of all.keys()) for (const u of ups(id)) parent.set(find(id), find(u));
  // глубина — сколько ступеней выше (цветные варианты Abicase ссылаются друг на друга: глубину ограничиваем)
  const above = (id, seen = new Set()) => { if (seen.has(id) || seen.size > 12) return 0; seen.add(id); return Math.max(0, ...ups(id).map(u => 1 + above(u, seen))); };
  const groups = new Map();
  for (const id of all.keys()) { const r = find(id); (groups.get(r) || groups.set(r, []).get(r)).push(id); }
  const families = [], familyOf = new Map();
  for (const ids of groups.values()) {
    const d = new Map(ids.map(id => [id, above(id)]));
    ids.sort((a, b) => d.get(b) - d.get(a) || apOf(all.get(a)) - apOf(all.get(b)) || a.localeCompare(b));
    // варианты одной вещи (одна редкость, взаимные ссылки) — не ступени: считаем линейку одной вещью
    const peers = ids.length > 1 && ids.every(id => ups(id).length && ups(id).every(u => ups(u).includes(id)));
    const f = { ids: peers ? [ids[0]] : ids, variants: peers ? ids : null, top: ids.reduce((m, id) => Math.max(m, apOf(all.get(id))), 0) };
    families.push(f);
    for (const id of ids) familyOf.set(id, f);
  }
  ix = { all, families, familyOf, max: families.reduce((s, f) => s + f.top, 0) };
  memo.set(cat, ix);
  return ix;
}

/** Свои аксессуары: id из разбора Accessory Bag, без него — всё, что нашлось у игрока */
function ownedSet(ctx, ix) {
  const acc = ctx.analysis?.acc;
  const own = new Set((acc?.list || []).map(a => a.id));
  if (!own.size) for (const id of ix.all.keys()) if (ctx.has?.(id)) own.add(id);
  return own;
}
/** Старшая своя ступень линейки: индекс в family.ids или -1 */
const ownedStep = (f, own) => { let k = -1; (f.variants || f.ids).forEach((id, i) => { if (own.has(id)) k = f.variants ? 0 : Math.max(k, i); }); return k; };
const priceOf = (ctx, id) => (noMarket(ctx) ? 0 : ctx.price(id) || 0);
const hidden = ctx => !!ctx.m?.guest || !!ctx.analysis?.acc?.hidden;
/** Accessory Power, от которого игра считает Power и Tuning: значение профиля, без него — сумма по сумке */
export const powerAp = ctx => n(ctx.m?.magicalPower) || n(ctx.analysis?.acc?.calculatedMp);

/** «В цифрах»: Accessory Power, сколько линеек собрано, Recombobulator, Tuning */
export function accStatsView(ctx) {
  const ix = accIndex(ctx.catalog);
  if (!ix) return null;
  const acc = ctx.analysis?.acc || {};
  const mp = Math.round(n(acc.calculatedMp) || n(ctx.m?.magicalPower));
  const own = ownedSet(ctx, ix);
  const fam = ix.families.filter(f => ownedStep(f, own) >= 0).length;
  const power = ctx.m?.selectedPower ? ctx.m.selectedPower[0].toUpperCase() + ctx.m.selectedPower.slice(1) : null;
  return {
    type: 'stats', label: 'Accessory Power',
    level: { value: mp, max: ix.max, progress: ix.max ? Math.min(1, mp / ix.max) : 0, hint: tx`из ${num(ix.max)} без Recombobulator 3000` },
    facts: n(acc.highestMp) > mp ? [[tx`Рекорд профиля`, num(acc.highestMp)]] : [],
    rods: [],
    tiles: [
      { key: 'fam', icon: 'HEGEMONY_ARTIFACT', label: tx`линеек собрано`, text: tx`${fam} из ${ix.families.length}` },
      { key: 'power', icon: 'MANDRAA', label: 'Power', text: power || '—', sub: power ? tx`статы ×${one(powerScale(powerAp(ctx)))} к значениям при 250 Accessory Power` : tx`выбирается у Maxwell` },
      { key: 'tuning', label: 'Tuning Points', value: Math.floor(powerAp(ctx) / 10), sub: tx`1 очко за каждые 10 Accessory Power` },
      { key: 'recomb', icon: 'RECOMBOBULATOR_3000', label: tx`аксессуаров без Recombobulator 3000`, value: n(acc.notRecombCount), sub: acc.recombGain ? tx`ещё +${acc.recombGain} Accessory Power` : '' },
    ],
  };
}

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

const STEP_CHIP = { buy: 'купить', tier: 'улучшить', recomb: 'Recombobulator 3000', enrich: 'Accessory Enrichment' };
/** «Что сделать дальше»: шаги из разбора профиля, от дешёвого за 1 Accessory Power */
export function stepsView(ctx, { limit = 12 } = {}) {
  const steps = (ctx.analysis?.acc?.steps || []).filter(s => s.cost || s.gain);
  if (!steps.length || hidden(ctx)) return null;
  return {
    type: 'tiles', size: 'sm', show: 6,
    items: steps.slice(0, limit).map((s, i) => {
      const id = s.target || s.id;
      return {
        open: id, key: `${s.kind}:${id}:${i}`, icon: s.kind === 'recomb' ? 'RECOMBOBULATOR_3000' : s.kind === 'enrich' ? 'ACCESSORY_ENRICHMENT' : id,
        name: s.name, chip: { text: STEP_CHIP[s.kind] || s.kind, tone: i === 0 ? 'good' : 'muted' }, state: i === 0 ? 'next' : undefined,
        value: s.gain ? tx`+${s.gain} Accessory Power` : tx`+${s.tuning || 1} Tuning Point`,
        facts: [
          [tx`Цена`, s.cost ? tx`~${fmtCoins(Math.round(s.cost))}` : tx`нет цены`],
          ...(s.cost && s.gain > 0 ? [[tx`За 1 Accessory Power`, tx`~${fmtCoins(Math.round(s.cost / s.gain))}`]] : []),
          ...(s.from ? [[tx`Из чего`, s.from]] : []),
          ...(s.req ? [[tx`Сначала`, s.req]] : []),
        ],
      };
    }),
  };
}

/** Линейки, где у игрока есть младшая ступень: цепочка со своими отметками и цена следующей */
export function familiesView(ctx, { limit = 18 } = {}) {
  const cat = ctx.catalog;
  const ix = accIndex(cat);
  if (!ix) return null;
  const own = ownedSet(ctx, ix);
  const guest = hidden(ctx);
  const rows = [];
  for (const f of ix.families) {
    if (f.ids.length < 2) continue;
    const k = ownedStep(f, own);
    if (!guest && (k < 0 || k >= f.ids.length - 1)) continue;
    if (guest && f.ids.length < 4) continue;
    const next = f.ids[Math.max(0, k) + (guest ? 0 : 1)];
    const cur = k >= 0 ? f.ids[k] : null;
    const gain = apOf(ix.all.get(next)) - (cur ? apOf(ix.all.get(cur)) : 0);
    const price = priceOf(ctx, next);
    rows.push({ f, k, next, gain, price, per: price && gain > 0 ? price / gain : Infinity });
  }
  if (!rows.length) return null;
  rows.sort((a, b) => a.per - b.per || b.f.ids.length - a.f.ids.length);
  return {
    type: 'tiles', size: 'sm', show: 6,
    items: rows.slice(0, limit).map(r => {
      const top = r.f.ids.at(-1);
      return {
        open: guest ? top : r.next, key: r.f.ids[0], icon: guest ? top : r.next,
        name: nameOf(cat, guest ? top : r.next),
        chip: guest ? { text: tx`${r.f.ids.length} ${plural(r.f.ids.length, 'ступень', 'ступени', 'ступеней')}`, tone: 'muted' } : { text: tx`+${r.gain} Accessory Power`, tone: 'good' },
        path: r.f.ids.map((id, i) => ({ id, name: nameOf(cat, id), tag: RARITY_NAME[rk(ix.all.get(id).rarity)] || '', own: !guest && i <= r.k ? true : undefined })),
        facts: guest ? [[tx`Старшая ступень`, tx`${apOf(ix.all.get(top))} Accessory Power`]] : [
          [tx`Цена`, r.price ? tx`~${fmtCoins(r.price)}` : tx`нет на рынке`],
          ...(Number.isFinite(r.per) ? [[tx`За 1 Accessory Power`, tx`~${fmtCoins(Math.round(r.per))}`]] : []),
        ],
      };
    }),
  };
}

const WAY = [
  ['craft', 'Крафт', ['craft']],
  ['npc', 'Покупка у NPC', ['npc_shop']],
  ['drop', 'Дроп с мобов', ['drop']],
  ['chest', 'Сундуки Dungeons и Kuudra', ['dungeon_chest', 'kuudra_chest']],
  ['forge', 'The Forge', ['forge']],
  ['other', 'Квесты, события и награды', []],
];
/** Откуда берутся аксессуары: главный способ добычи из справочника, сколько уже есть и что добрать дёшево */
export function waysView(ctx) {
  const cat = ctx.catalog;
  const ix = accIndex(cat);
  if (!ix) return null;
  const own = ownedSet(ctx, ix);
  const guest = hidden(ctx);
  const by = new Map(WAY.map(w => [w[0], []]));
  for (const f of ix.families) {
    const c = ix.all.get(f.ids[0]);
    const how = c.labels?.path?.how || '';
    const key = (WAY.find(w => w[2].includes(how)) || WAY.at(-1))[0];
    by.get(key).push({ f, c, have: ownedStep(f, own) >= 0, price: priceOf(ctx, c.id) });
  }
  const items = WAY.map(([key, name]) => {
    const list = by.get(key);
    if (!list.length) return null;
    const have = list.filter(x => x.have).length;
    const miss = list.filter(x => !x.have || guest).sort((a, b) => (a.price || Infinity) - (b.price || Infinity) || apOf(b.c) - apOf(a.c));
    return {
      key, name, icon: (miss[0] || list[0]).c.id,
      chip: guest ? { text: tx`${list.length} ${plural(list.length, 'линейка', 'линейки', 'линеек')}`, tone: 'muted' } : { text: tx`${have} из ${list.length}`, tone: have === list.length ? 'good' : 'muted' },
      state: guest ? undefined : have === list.length ? 'done' : undefined,
      ...(guest ? {} : { bar: have / list.length }),
      facts: guest || !miss.length ? [] : [[tx`Не хватает`, tx`${miss.length} · до +${num(miss.reduce((s, x) => s + x.f.top, 0))} Accessory Power`]],
      items: miss.slice(0, 7).map(x => x.c.id),
      ...(miss.length ? { more: { label: guest ? tx`Аксессуары (${miss.length})` : tx`Чего не хватает (${miss.length})`, parts: miss.slice(0, 14).map(x => ({ items: [x.c.id], title: nameOf(cat, x.c.id), text: [RARITY_NAME[rk(x.c.rarity)], tx`+${apOf(x.c)} Accessory Power`, x.price ? tx`~${fmtCoins(x.price)}` : ''].filter(Boolean).join(' · ') })) } } : {}),
    };
  }).filter(Boolean);
  return { type: 'tiles', size: 'sm', items };
}

/** Путь по этапам: все аксессуары справочника, ✓ на своих; «ты здесь» — по Accessory Power */
export function accStages(ctx, { hereLabel = '' } = {}) {
  const ix = accIndex(ctx.catalog);
  if (!ix) return null;
  const mp = n(ctx.analysis?.acc?.calculatedMp) || n(ctx.m?.magicalPower);
  return stagesView(ctx, [...ix.all.keys()], { kinds: ['accessory'], perStage: 8, here: hidden(ctx) ? null : hereByLevel(mp, [100, 300, 600, 1000]), hereLabel });
}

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
    items: Object.entries({ ...TUNING_PER_POINT, attack_speed: 0.3 }).map(([k, per]) => {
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
  const red = n(m.collections?.REDSTONE);
  const tier = REDSTONE.filter(t => red >= t[1]).at(-1) || null;
  const nextTier = REDSTONE.find(t => red < t[1]) || null;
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
        ...(guest ? {} : { chip: tier ? { text: tx`+${tier[2]}`, tone: nextTier ? 'muted' : 'good' } : { text: 'нет', tone: 'muted' }, state: nextTier ? undefined : 'done', bar: (tier ? tier[2] : 0) / 48 }),
        facts: guest || !nextTier ? [[tx`Redstone 9`, tx`250 000 Redstone`]] : [[tx`Следующие +6`, tx`Redstone ${nextTier[0]}: ${num(red)} из ${num(nextTier[1])}`]],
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

const RECOMB_STEPS = [['COMMON', 'UNCOMMON'], ['UNCOMMON', 'RARE'], ['RARE', 'EPIC'], ['EPIC', 'LEGENDARY'], ['LEGENDARY', 'MYTHIC']];
/** Сколько стоит 1 Accessory Power разными способами: недостающие, старшие ступени, Recombobulator 3000 по редкостям */
export function apMoneyView(ctx) {
  const acc = ctx.analysis?.acc;
  if (!acc || noMarket(ctx)) return null;
  const rows = [];
  const per = s => s.cost / s.gain;
  const cheap = kind => (acc.steps || []).filter(s => s.kind === kind && s.cost && s.gain > 0).sort((a, b) => per(a) - per(b));
  const pack = (key, name, list, icon) => {
    if (!list.length) return;
    const top = list.slice(0, 10);
    const cost = top.reduce((s, x) => s + x.cost, 0), gain = top.reduce((s, x) => s + x.gain, 0);
    rows.push({ key, name, icon: icon || top[0].target || top[0].id, per: cost / gain, facts: [[tx`Первые ${top.length}`, tx`+${gain} Accessory Power за ~${fmtCoins(Math.round(cost))}`], [tx`Всего таких шагов`, tx`${list.length}`]], items: top.slice(0, 6).map(x => x.target || x.id) });
  };
  pack('buy', tx`Купить недостающие`, cheap('buy'));
  pack('tier', tx`Улучшить свои до старшей ступени`, cheap('tier'));
  const rp = n(acc.recombPrice);
  if (rp) {
    const mine = (acc.list || []).filter(a => a.canRecomb);
    for (const [from, to] of RECOMB_STEPS) {
      const gain = AP_BY_RARITY[to] - AP_BY_RARITY[from];
      const cnt = mine.filter(a => rk(a.rarity) === from).length;
      rows.push({ key: `recomb:${from}`, name: tx`Recombobulator 3000: ${RARITY_NAME[from]} → ${RARITY_NAME[to]}`, icon: 'RECOMBOBULATOR_3000', per: rp / gain, off: !cnt, facts: [[tx`Прирост`, tx`+${gain} Accessory Power`], [tx`Твоих таких`, tx`${cnt}`]] });
    }
  }
  if (!rows.length) return null;
  rows.sort((a, b) => a.per - b.per);
  const best = rows.find(r => !r.off) || rows[0];
  const max = Math.max(...rows.map(r => r.per));
  return {
    type: 'tiles', size: 'sm',
    head: [{ label: tx`Дешевле всего`, value: best.name }, { label: tx`За 1 Accessory Power`, value: tx`~${fmtCoins(Math.round(best.per))}`, tone: 'good' }, ...(rp ? [{ label: 'Recombobulator 3000', value: tx`~${fmtCoins(rp)}` }] : [])],
    items: rows.map(r => ({
      key: r.key, name: r.name, icon: r.icon, value: tx`~${fmtCoins(Math.round(r.per))}`,
      chip: r === best ? { text: 'выгоднее всего', tone: 'good' } : r.off ? { text: 'нет таких аксессуаров', tone: 'muted' } : null,
      state: r === best ? 'next' : r.off ? 'off' : undefined, bar: max ? 1 - r.per / max * 0.9 : 0, facts: r.facts, ...(r.items ? { items: r.items } : {}),
    })),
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

