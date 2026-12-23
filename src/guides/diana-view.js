// Блоки гайда Diana (Mythological Ritual) на справочнике (Шаблон гайда v1). Из справочника: уровни мобов, их дроп
// с шансами по ступеням, рецепты лопат, камней Griffin и вещей ивента, цена и срок улучшений у Kat, эффекты вещей.
// По вики (сверено 05.12.2026, «Mythological Ritual» правка 03.12.2026): с какой редкости Griffin выходит моб и его вес,
// сокровища нор по лопатам, источники Tracking.
import { tx } from '../../i18n/msg.js';
import { fmtCoins, plural, num } from './combat/util.js';
import { card, nameOf, stageOf, catIndex, dropUsesBy, stagesView, chainsView, STAGES, STAGE_RU } from './catalog-kit.js';

export const RARITY = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary', 'Mythic'];
// Приставка мобов по редкости Griffin
export const PREFIX = ['', 'Blessed', 'Stalwart', 'Venerable', 'Exalted', 'Empyrean'];

// Мобы нор: from — с какой редкости Griffin (индекс), weight — вес выхода, main — главный дроп, elusive — шанс поднимает Tracking
export const MYTH_MOBS = [
  { key: 'MINOS_HUNTER', name: 'Minos Hunter', from: 0, weight: 1000, main: ['HILT_OF_REVELATIONS'] },
  { key: 'SIAMESE_LYNXES', name: 'Siamese Lynxes', from: 0, weight: 1000, main: ['CROCHET_TIGER_PLUSHIE'] },
  { key: 'STRANDED_NYMPH', name: 'Stranded Nymph', from: 1, weight: 800, main: ['WASHED_UP_SOUVENIR'] },
  { key: 'CRETAN_BULL', name: 'Cretan Bull', from: 1, weight: 800, main: ['CRETAN_URN'] },
  { key: 'HARPY', name: 'Harpy', from: 2, weight: 600, main: ['ANTIQUE_REMEDIES'] },
  { key: 'GAIA_CONSTRUCT', name: 'Gaia Construct', from: 2, weight: 600, main: ['DWARF_TURTLE_SHELMET'] },
  { key: 'MINOTAUR', name: 'Minotaur', from: 3, weight: 400, main: ['DAEDALUS_STICK'] },
  { key: 'MINOS_CHAMPION', name: 'Minos Champion', from: 3, weight: 400, main: ['MINOS_RELIC'] },
  { key: 'SPHINX', name: 'Sphinx', from: 4, weight: 75, main: ['BRAIN_FOOD', 'LOOTING_NEW;7'], elusive: true },
  { key: 'MINOS_INQUISITOR', name: 'Minos Inquisitor', from: 4, weight: 75, main: ['ULTIMATE_CHIMERA;1'], elusive: true },
  { key: 'MANTICORE', name: 'Manticore', from: 5, weight: 15, main: ['FATEFUL_STINGER', 'MANTI_CORE'], elusive: true },
  { key: 'KING_MINOS', name: 'King Minos', from: 5, weight: 15, main: ['CROWN_OF_GREED', 'SHIMMERING_WOOL'], elusive: true },
];

// Сокровища нор. Первая нора цепочки — только стрелка к следующей, в остальных 75% моб и 25% сокровище
// (вики Griffin_Burrows, сверено 23.12.2026). chain — нор в цепочке без Erudite. coins — монет в среднем с одного сокровища, остальное — шанс вещи (вики, веса)
export const SPADES = [
  { id: 'ANCESTRAL_SPADE', chain: 4, coins: 1953, feather: 0.6667, fragment: 0, braided: 0, top: 25_000 },
  { id: 'ARCHAIC_SPADE', chain: 6, coins: 4899, feather: 0.6334, fragment: 0.0676, braided: 0, top: 250_000 },
  { id: 'DEIFIC_SPADE', chain: 8, coins: 13583, feather: 0.6271, fragment: 0.0931, braided: 0.00031, top: 1_000_000 },
];
export const TREASURE = 0.25;
/** Доля нор с добычей: первая нора цепочки пустая (стрелка), значит (chain − 1) из chain */
export const filledShare = sp => ((sp?.chain || 4) - 1) / (sp?.chain || 4);

const MATS = ['GRIFFIN_FEATHER', 'ANCIENT_CLAW', 'ENCHANTED_ANCIENT_CLAW', 'MYTHOS_FRAGMENT', 'BRAIDED_GRIFFIN_FEATHER', 'HILT_OF_REVELATIONS', 'DAEDALUS_STICK', 'MANTI_CORE', 'SHIMMERING_WOOL', 'CROWN_OF_GREED', 'AVARICIOUS_CHALICE', 'BASE_GRIFFIN_UPGRADE_STONE'];
const SLOTS8 = ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS', 'NECKLACE', 'CLOAK', 'BELT', 'BRACELET'];
const PET_ITEMS = [['WASHED_UP_SOUVENIR', 'HEPHAESTUS_SOUVENIR'], ['CRETAN_URN', 'HEPHAESTUS_URN'], ['CROCHET_TIGER_PLUSHIE', 'HEPHAESTUS_PLUSHIE'], ['ANTIQUE_REMEDIES', 'HEPHAESTUS_REMEDIES'], ['DWARF_TURTLE_SHELMET', 'HEPHAESTUS_SHELMET'], ['MINOS_RELIC', 'HEPHAESTUS_RELIC']];
const GEAR = new Set(['weapon', 'armor', 'accessory', 'equipment', 'pet', 'tool']);

const pct = x => `${(Math.round(x * 100000) / 1000).toLocaleString('ru-RU', { maximumFractionDigits: 3 })}%`;
const coins = v => (v > 0 ? fmtCoins(Math.round(v)) : '—');
const about = v => (v > 0 ? `~${fmtCoins(Math.round(v))}` : '—');
const share = x => `${(Math.round(x * 1000) / 10).toLocaleString('ru-RU')}%`;
const uniq = a => [...new Set(a)];
const memo = new WeakMap();

/**
 * Мобы ивента из справочника: уровни по ступеням и дроп каждой ступени.
 * → Map(key → { levels: [..], tiers: [{ prefix, drops: [{ id, count, chance }] }] }), ступень 0 — самая слабая у этого моба
 */
export function mythIndex(cat) {
  if (!cat?.nodes || !catIndex(cat)) return null;
  if (memo.has(cat)) return memo.get(cat);
  const { dropsBy } = catIndex(cat);
  const out = new Map();
  for (const mob of MYTH_MOBS) {
    const re = new RegExp(`${mob.name.replace(/ /g, '[ _]')}$`, 'i');
    const nodes = Object.values(cat.nodes).filter(n => n.kind === 'mob' && (re.test(n.name || '') || n.id === `mob:${mob.key}_MONSTER`));
    if (!nodes.length) continue;
    const levels = uniq(nodes.map(n => n.level).filter(Boolean)).sort((a, b) => a - b);
    const byItem = new Map();
    for (const n of nodes) for (const s of dropsBy.get(n.id.replace(/^mob:/, '')) || []) {
      if (!(s.chance > 0)) continue;
      const list = byItem.get(s.output) || byItem.set(s.output, []).get(s.output);
      if (!list.some(x => x.count === s.count && x.chance === s.chance)) list.push({ count: s.count || 1, chance: s.chance });
    }
    const n = 6 - mob.from;
    const tiers = Array.from({ length: n }, (_, k) => ({
      prefix: PREFIX[mob.from + k],
      drops: [...byItem].map(([id, list]) => {
        const sorted = [...list].sort((a, b) => a.count - b.count || a.chance - b.chance);
        const x = sorted[n > 1 ? Math.round(k * (sorted.length - 1) / (n - 1)) : sorted.length - 1];
        return { id, count: x.count, chance: x.chance };
      }),
    }));
    out.set(mob.key, { levels, tiers });
  }
  const res = out.size ? out : null;
  memo.set(cat, res);
  return res;
}

const dropPrice = (ctx, id) => Number(ctx.price(id)) || 0;
/** Средняя выручка с одного моба на ступени (Σ шанс × штук × цена), mf — Magic Find множит редкий дроп */
// Magic Find с патча 0.27.3 работает как Fortune: шанс × (1 + MF/100), перебор сверх 100% — лишняя копия, у дропа со 100% —
// шанс лишнего набора (вики Magic_Find, история 0.27.3). Поэтому ожидание любого дропа моба — × (1 + MF/100). Сокровищ нор MF не касается.
// «Редкий» дроп — базовый шанс 5% и ниже (порог сообщения RARE DROP, та же вики).
function mobParts(ctx, tier, mf = 0) {
  let steady = 0, rare = 0;
  for (const d of tier.drops) {
    const v = dropPrice(ctx, d.id) * d.count * d.chance * (1 + mf / 100);
    if (d.chance <= 0.05) rare += v; else steady += v;
  }
  return { steady, rare };
}


/** «Diana в цифрах»: кольцо — редкость Griffin, плитки — ивент, норы, мобы, лопата */
export function dianaStatsView(ctx, { g, ritualOn, when, stats, spade, guest }) {
  return {
    type: 'stats', label: 'Griffin',
    level: { value: Math.max(0, g + 1), max: 6, progress: 1, hint: g < 0 ? (guest ? tx`редкость Griffin решает, какие мобы выходят из нор` : tx`Griffin нет: продаёт Diana за 25 тыс.`) : g >= 5 ? '' : tx`${RARITY[g]}: следующая редкость откроет ещё 2 вида мобов` },
    facts: [], rods: [],
    tiles: [
      { key: 'on', label: tx`ивент`, text: ritualOn ? tx`идёт` : tx`не идёт`, sub: when },
      { key: 'burrows', label: tx`нор раскопано`, value: stats?.burrows || 0, sub: stats?.chains ? tx`цепочек закончено: ${num(stats.chains)}` : tx`первая нора — стрелка, дальше 75% моб и 25% сокровище` },
      { key: 'kills', label: tx`мифических мобов убито`, value: stats?.kills || 0, sub: tx`каждый даёт Ancient Claw` },
      { key: 'spade', label: tx`лопата`, text: spade ? nameOf(ctx.catalog, spade.id) : '—', sub: spade ? tx`цепочка до ${spade.chain} нор` : tx`Ancestral Spade у Diana: 5 тыс. и 32 Gold Ingot` },
    ],
  };
}

/** Шесть редкостей Griffin: приставка мобов, новые виды, цена и улучшение у Kat из справочника */
export function griffinView(ctx, { g, guest }) {
  const cat = ctx.catalog;
  const kat = new Map(Object.values(cat.sources || {}).filter(s => s.kind === 'kat' && /^GRIFFIN;/.test(s.output)).map(s => [Number(s.output.split(';')[1]), s]));
  // Taming для улучшения у Kat — из справочника (источник kat: reqNode skill:taming:N)
  const taming = k => Number(String(k?.reqNode || '').match(/^skill:taming:(\d+)$/)?.[1] || 0);
  const myTaming = ctx.m?.skills?.taming?.level || 0;
  const dur = sec => (sec >= 86400 ? tx`${Math.round(sec / 86400)} ${plural(Math.round(sec / 86400), 'день', 'дня', 'дней')}` : sec >= 3600 ? tx`${Math.round(sec / 3600)} ч` : tx`${Math.round(sec / 60)} мин`);
  const items = RARITY.map((r, i) => {
    const k = kat.get(i);
    const stone = k?.inputs?.find(x => /UPGRADE_STONE/.test(x.id));
    const recipe = stone ? (card(cat, stone.id)?.sources || []).map(x => cat.sources[x]).find(x => x?.kind === 'craft') : null;
    const cost = recipe ? recipe.inputs.reduce((s, x) => s + dropPrice(ctx, x.id) * x.count, 0) : 0;
    const p = dropPrice(ctx, `GRIFFIN;${i}`);
    return {
      key: `g${i}`, icon: `GRIFFIN;${i}`, open: `GRIFFIN;${i}`, name: tx`Griffin ${r}`,
      sub: PREFIX[i] ? tx`мобы с приставкой ${PREFIX[i]}` : tx`мобы без приставки`,
      ...(!guest && i === g ? { state: 'next', chip: { text: tx`ты здесь`, tone: 'good' } } : !guest && i < g ? { state: 'done' }
        : !guest && k && taming(k) > myTaming ? { chip: { text: tx`нужен Taming ${taming(k)}`, tone: 'warn' } } : {}),
      value: p > 0 ? coins(p) : i === 0 ? tx`25 тыс. у Diana` : undefined,
      facts: [
        [tx`Новые мобы`, MYTH_MOBS.filter(x => x.from === i).map(x => x.name).join(', ')],
        ...(k ? [[tx`Поднять до неё у Kat`, [tx`${fmtCoins(k.coins)}`, dur(k.duration), stone ? nameOf(cat, stone.id) : '', taming(k) ? tx`Taming ${taming(k)}` : ''].filter(Boolean).join(' · ')]] : []),
        ...(recipe ? [[tx`Камень`, recipe.inputs.filter(x => x.id !== 'BASE_GRIFFIN_UPGRADE_STONE').map(x => tx`${num(x.count)}× ${nameOf(cat, x.id)}`).join(', ') + (cost > 0 ? tx` · ${about(cost)}` : '')]] : []),
      ],
    };
  });
  return { type: 'tiles', size: 'sm', items };
}

/** 12 мобов: уровни, с какого Griffin, доля среди мобов при Griffin игрока, главный дроп с шансом по ступеням и ценой */
export function mobsView(ctx, { g, guest, mf = 0 }) {
  const cat = ctx.catalog;
  const ix = mythIndex(cat);
  if (!ix) return null;
  const gi = guest || g < 0 ? 5 : g;
  // Без Griffin мобы из нор не выходят: показываем, с какой редкости Griffin идёт моб, без «у тебя»
  const none = !guest && g < 0;
  const total = MYTH_MOBS.filter(x => x.from <= gi).reduce((s, x) => s + x.weight, 0);
  const items = MYTH_MOBS.map((mob, n) => {
    const d = ix.get(mob.key);
    const open = mob.from <= gi;
    const mine = d && open && !none ? d.tiers[gi - mob.from] : null;
    const range = id => {
      const list = (d?.tiers || []).map(t => t.drops.find(x => x.id === id)?.chance).filter(Boolean);
      return list.length ? uniq([Math.min(...list), Math.max(...list)]).map(pct).join(' → ') : '';
    };
    const claws = (d?.tiers || []).map(t => t.drops.find(x => x.id === 'ANCIENT_CLAW')?.count).filter(Boolean);
    const best = mob.main.map(id => dropPrice(ctx, id)).reduce((a, b) => Math.max(a, b), 0);
    return {
      key: mob.key, icon: mob.main[0], open: mob.main[0], name: mob.name, ...(MYTH_MOBS[n - 1]?.from !== mob.from ? { group: tx`Griffin ${RARITY[mob.from]}` } : {}),
      sub: d?.levels.length ? tx`ур. ${d.levels[0]}${d.levels.length > 1 ? `–${d.levels[d.levels.length - 1]}` : ''}` : undefined,
      chip: guest ? { text: tx`с ${RARITY[mob.from]}`, tone: 'muted' } : none ? { text: tx`нужен Griffin ${RARITY[mob.from]}`, tone: 'warn' } : open ? { text: tx`выходит у тебя`, tone: 'good' } : { text: tx`нужен ${RARITY[mob.from]}`, tone: 'warn' },
      ...(!guest && (!open || none) ? { state: 'off' } : {}),
      value: best > 0 ? coins(best) : undefined,
      facts: [
        ...mob.main.map(id => [nameOf(cat, id), [range(id), mine && mine.drops.find(x => x.id === id) ? tx`у тебя ${pct(Math.min(1, mine.drops.find(x => x.id === id).chance * (1 + mf / 100)))}` : ''].filter(Boolean).join(' · ')]),
        [tx`Как часто`, open ? tx`${share(mob.weight / total)} мобов из нор${mob.elusive ? tx`, Tracking поднимает` : ''}` : tx`вес ${num(mob.weight)}${mob.elusive ? tx`, Tracking поднимает` : ''}`],
        ...(claws.length ? [['Ancient Claw', uniq([Math.min(...claws), Math.max(...claws)]).join('–')]] : []),
      ],
      items: mob.main,
    };
  });
  return { type: 'tiles', items, show: 12 };
}

/** Лопаты: длина цепочки и сокровища по вики, рецепт и цена из справочника */
export function spadesView(ctx, { guest }) {
  const cat = ctx.catalog;
  const items = SPADES.map((s, i) => {
    const c = card(cat, s.id);
    const recipe = (c?.sources || []).map(x => cat.sources[x]).find(x => x?.kind === 'craft');
    const cost = recipe ? recipe.inputs.reduce((a, x) => a + dropPrice(ctx, x.id) * x.count, 0) : 0;
    const own = !guest && ctx.has?.(s.id);
    return {
      key: s.id, icon: s.id, open: s.id, name: nameOf(cat, s.id),
      sub: tx`цепочка ${s.chain} нор, с Erudite ${s.chain + 2}`,
      ...(own ? { state: 'done', chip: { text: tx`есть`, tone: 'good' } } : {}),
      value: i === 0 ? tx`5 тыс. + 32 Gold Ingot` : cost > 0 ? about(cost) : undefined,
      facts: [
        [tx`Монет с сокровища`, tx`в среднем ${fmtCoins(s.coins)}, до ${fmtCoins(s.top)}`],
        ['Griffin Feather', pct(s.feather)],
        ...(s.fragment ? [['Mythos Fragment', pct(s.fragment)]] : []),
        ...(s.braided ? [['Braided Griffin Feather', pct(s.braided)]] : []),
        [tx`Где взять`, recipe ? recipe.inputs.map(x => tx`${num(x.count)}× ${nameOf(cat, x.id)}`).join(', ') : tx`продаёт Diana, пока она мэр или министр`],
      ],
    };
  });
  return { type: 'tiles', items, head: [{ label: tx`В норе`, value: tx`75% моб, 25% сокровище, первая — стрелка` }, { label: tx`Самая длинная цепочка`, value: tx`10 нор` }] };
}

/** Оружие, броня и вещи ивента цепочками от простого к лучшему */
export function gearView(ctx) {
  const cat = ctx.catalog;
  const p = (...ids) => ids.filter(id => card(cat, id)).map(id => [id, nameOf(cat, id)]);
  const tips = [
    { name: tx`Оружие`, path: p('SWORD_OF_REVELATIONS', 'DAEDALUS_AXE'), hint: tx`Daedalus Blade: +4 урона за уровень Taming и статы активного питомца.` },
    { name: tx`Броня`, path: p('CHALLENGER_CHESTPLATE', 'MYTHOS_CHESTPLATE'), hint: tx`Challenger из когтей и перьев, Mythos из Mythos Fragment. Обе усиливаются в Hub во время ритуала.` },
    { name: tx`Снаряжение`, path: p('CHALLENGER_NECKLACE', 'MYTHOS_NECKLACE'), hint: tx`Necklace, Cloak, Belt и Bracelet считаются в бонус сета вместе с бронёй: до 8 частей.` },
    { name: tx`Шлем на монеты`, path: p('CROWN_OF_GREED', 'CROWN_OF_AVARICE'), hint: tx`Crown of Greed падает с King Minos, Crown of Avarice крафтится из неё.` },
    { name: tx`С мификов Mythic Griffin`, path: p('MANTICORE_CLAW', 'GOLDEN_FLEECE'), hint: tx`Manticore Claw из Manti-core, Golden Fleece из Shimmering Wool: +15 Tracking на норах.` },
    { name: tx`Лопата`, path: p(...SPADES.map(s => s.id)), hint: tx`Длиннее цепочка и богаче сокровища.` },
  ].filter(t => t.path.length);
  return tips.length ? chainsView(ctx, tips) : null;
}

/** Предметы питомцев с мобов ивента и их улучшения на Hephaestus Anvil */
export function petItemsView(ctx) {
  const cat = ctx.catalog;
  const ix = mythIndex(cat);
  const from = id => MYTH_MOBS.find(m => m.main.includes(id));
  const eff = id => (card(cat, id)?.effects || []).find(e => !/^(Consumed on use|Pet Item|Right-click|This item)/.test(e)) || '';
  const items = PET_ITEMS.filter(([a]) => card(cat, a)).map(([a, b]) => {
    const mob = from(a);
    const list = (ix?.get(mob?.key)?.tiers || []).map(t => t.drops.find(x => x.id === a)?.chance).filter(Boolean);
    const pa = dropPrice(ctx, a), pb = dropPrice(ctx, b);
    return {
      key: a, icon: a, open: a, name: nameOf(cat, a), sub: mob ? tx`с ${mob.name}` : undefined,
      value: pa > 0 ? coins(pa) : undefined,
      text: eff(a),
      facts: [
        ...(list.length ? [[tx`Шанс`, uniq([Math.min(...list), Math.max(...list)]).map(pct).join(' → ')]] : []),
        ...(card(cat, b) ? [[nameOf(cat, b), [eff(b), pb > 0 ? about(pb) : ''].filter(Boolean).join(' · ')]] : []),
      ],
      items: card(cat, b) ? [a, b] : [a],
    };
  });
  return items.length ? { type: 'tiles', size: 'sm', items } : null;
}

/** Tracking: что его даёт на норах, ✓ на своих вещах */
export function trackingView(ctx, { g, guest }) {
  const rows = [
    { key: 'food', id: 'BRAIN_FOOD', value: '+5', text: tx`По +1 навсегда за каждый съеденный, не больше 5. Падает со Sphinx.` },
    { key: 'fleece', id: 'GOLDEN_FLEECE', value: '+15', text: tx`На норах. Крафт из Shimmering Wool с King Minos.`, own: !guest && ctx.has?.('GOLDEN_FLEECE') },
    { key: 'griffin', id: 'GRIFFIN;5', value: '+1–10', text: tx`Перк Ancient Earth у Mythic Griffin: +1 Tracking за каждую раскопанную нору в текущей цепочке.`, own: !guest && g >= 5 },
    { key: 'shard', id: 'ATTRIBUTE_SHARD_BIG_GAME_HUNTER;1', name: 'Sphinx Shard', value: '+5', text: tx`Атрибут Mythological Tracker, на норах.` },
  ];
  return { type: 'tiles', size: 'sm', items: rows.map(r => ({ key: r.key, icon: r.id, ...(card(ctx.catalog, r.id) ? { open: r.id } : {}), name: r.name || nameOf(ctx.catalog, r.id), value: r.value, text: r.text, ...(r.own ? { state: 'done', chip: { text: tx`есть`, tone: 'good' } } : {}) })) };
}

/** «Куда идёт дроп»: карточка на материал ивента */
export function dianaUsesView(ctx) {
  const cat = ctx.catalog;
  if (!catIndex(cat)) return null;
  const items = dropUsesBy(cat, MATS).map(({ id, uses }) => {
    const list = uses.map(u => ({ ...u, st: stageOf(cat, u.id) })).sort((a, b) => STAGES.indexOf(a.st) - STAGES.indexOf(b.st) || nameOf(cat, a.id).localeCompare(nameOf(cat, b.id)));
    const p = dropPrice(ctx, id);
    return {
      key: id, icon: id, open: id, name: nameOf(cat, id), value: p > 0 ? coins(p) : undefined,
      facts: list.slice(0, 6).map(u => [nameOf(cat, u.id), [tx`нужно ${num(u.count)}`, u.through ? tx`через ${nameOf(cat, u.through)}` : '', STAGE_RU[u.st] || ''].filter(Boolean).join(' · ')]),
      hint: list.length > 6 ? tx`и ещё ${list.length - 6}` : '',
      items: list.slice(0, 8).map(u => u.id),
    };
  });
  return items.length ? { type: 'tiles', items, show: 9 } : null;
}

/** «Путь по этапам»: всё снаряжение ивента */
export function dianaStages(ctx, { g, guest }) {
  const cat = ctx.catalog;
  if (!cat?.items) return null;
  const made = dropUsesBy(cat, MATS).flatMap(x => x.uses.map(u => u.id)).filter(id => GEAR.has(card(cat, id)?.kind));
  const ids = [...SLOTS8.flatMap(s => [`CHALLENGER_${s}`, `MYTHOS_${s}`]), 'SWORD_OF_REVELATIONS', 'DAEDALUS_AXE', 'CROWN_OF_GREED', 'CROWN_OF_AVARICE', 'MANTICORE_CLAW', 'GOLDEN_FLEECE', ...SPADES.map(s => s.id), ...RARITY.map((_, i) => `GRIFFIN;${i}`), ...made];
  const here = guest || g < 0 ? null : ['early', 'early', 'mid', 'mid', 'late', 'endgame'][g];
  return stagesView(ctx, ids, { here, hereLabel: here ? tx`по Griffin ${RARITY[g]}` : '', kinds: ['weapon', 'tool', 'armor', 'equipment', 'accessory', 'pet'] });
}

/**
 * Заработок: в среднем со 100 нор при каждой редкости Griffin и лопате игрока.
 * Первая нора цепочки пустая (стрелка), в остальных 75% — моб (выручка по весам открытых мобов),
 * 25% — сокровище (монеты, перья, фрагменты). Erudite (+2 норы в цепочке) не учитываем.
 */
export function dianaMoney(ctx, { g, spade, mf = 0 }) {
  const ix = mythIndex(ctx.catalog);
  if (!ix) return null;
  const sp = spade || SPADES[0];
  const filled = filledShare(sp);
  const treasure = sp.coins + sp.feather * dropPrice(ctx, 'GRIFFIN_FEATHER') + sp.fragment * dropPrice(ctx, 'MYTHOS_FRAGMENT') + sp.braided * dropPrice(ctx, 'BRAIDED_GRIFFIN_FEATHER');
  const rows = RARITY.map((r, gi) => {
    const open = MYTH_MOBS.filter(x => x.from <= gi && ix.get(x.key));
    const total = open.reduce((s, x) => s + x.weight, 0) || 1;
    const parts = open.map(x => { const pp = mobParts(ctx, ix.get(x.key).tiers[gi - x.from], mf); return { mob: x, share: x.weight / total, value: pp.steady + pp.rare, rare: pp.rare }; })
      .map(x => ({ ...x, ev: x.share * x.value, evRare: x.share * x.rare }));
    const mobEv = parts.reduce((s, x) => s + x.ev, 0);
    const mobRare = parts.reduce((s, x) => s + x.evRare, 0);
    // rare100 — часть дохода со 100 нор от редких дропов (шанс ≤ 5%): в среднем за долгий срок, не каждый час
    return { gi, name: r, mobEv, per100: 100 * filled * ((1 - TREASURE) * mobEv + TREASURE * treasure), rare100: 100 * filled * (1 - TREASURE) * mobRare, parts: parts.sort((a, b) => b.ev - a.ev) };
  });
  return { rows, treasure, filled, spade: sp, mine: g >= 0 ? rows[g] : null };
}

export function moneyView(ctx, opts) {
  const m = dianaMoney(ctx, opts);
  if (!m || !m.rows.some(r => r.mobEv > 0)) return null;
  const max = Math.max(1, ...m.rows.map(r => r.per100));
  return {
    type: 'tiles', size: 'sm',
    head: [
      ...(m.mine ? [{ label: tx`У тебя со 100 нор`, value: about(m.mine.per100), tone: 'good' }] : []),
      { label: tx`Сокровище в среднем`, value: about(m.treasure) },
      { label: tx`Лопата в расчёте`, value: nameOf(ctx.catalog, m.spade.id) },
    ],
    items: m.rows.map(r => ({
      key: `m${r.gi}`, icon: `GRIFFIN;${r.gi}`, name: tx`Griffin ${r.name}`,
      ...(m.mine === r ? { state: 'next', chip: { text: tx`твой Griffin`, tone: 'warn' } } : {}),
      value: about(r.per100), bar: r.per100 / max,
      facts: [[tx`С одного моба`, about(r.mobEv)], ...r.parts.slice(0, 3).map(x => [x.mob.name, tx`${share(x.share)} мобов · ${about(x.value)} с моба`])],
    })),
  };
}
