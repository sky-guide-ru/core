// Гайд Mining по «Шаблону гайда v1» (docs/guide-template.md): у секций поле view = { type, ... } для блоков сайта
// (web/src/guides/blocks/Blocks.jsx). rows/text/items секций остаются запасным видом для SEO-страниц и старых клиентов.
import { tx } from '../../i18n/msg.js';
import { fmt, short, plural, hasItem, howText } from './gathering-util.js';

const TAG = {
  best: { text: 'лучшее', tone: 'good' },
  swap: { text: 'сменить', tone: 'warn' },
  wear: { text: 'взять', tone: 'warn' },
  later: { text: 'позже', tone: 'muted' },
};

// ---------- «Mining в цифрах» ----------
export function statsView({ mi, lvl, potm, skill, drill, gem, armorRows, cm, nucleusRuns, shafts, corpsesTotal, ctx }) {
  const pw = mi.powder || {};
  const tile = (key, label, total, avail, icon) => ({
    key, label, value: total || 0, icon,
    parts: [['', total || 0], ['не вложено', avail || 0]],
  });
  const bestDrill = drill.have || gem.have;
  const set = [...armorRows].reverse().find(a => a.n >= 2) || null;
  const st = cm.state;
  const commText = st.completions != null ? fmt(st.completions) : st.claimed ? tx`веха ${['I', 'II', 'III', 'IV', 'V', 'VI'][st.claimed - 1]}` : '—';
  return {
    type: 'stats', label: 'Heart of the Mountain',
    level: { value: lvl, max: 10, progress: Number(mi.hotm?.progress || 0) },
    facts: [
      skill ? [tx`Mining`, tx`${skill.level}`] : null,
      ['Core of the Mountain', tx`${potm}/10`],
    ].filter(Boolean),
    rods: [
      { label: 'Бур', id: bestDrill || null, name: bestDrill ? ctx.name(bestDrill) : null, none: 'нет бура' },
      { label: 'Броня', id: set ? (set.ids?.[1] || tx`${set.base}_CHESTPLATE`) : null, name: set ? tx`${set.name} ${set.n}/4` : null, none: 'нет сета' },
    ],
    tiles: [
      tile('mithril', 'Mithril Powder', pw.mithril, pw.mithrilAvail, 'MITHRIL_ORE'),
      tile('gemstone', 'Gemstone Powder', pw.gemstone, pw.gemstoneAvail, 'ROUGH_AMBER_GEM'),
      tile('glacite', 'Glacite Powder', pw.glacite, pw.glaciteAvail, 'GLACITE'),
      { key: 'comm', label: 'Commissions', text: commText, icon: 'ROYAL_PIGEON', sub: tx`слотов ${st.slots} из 4` },
      { key: 'nucleus', label: 'Crystal Nucleus', value: nucleusRuns, icon: 'JADE_CRYSTAL', sub: 'прохождений' },
      { key: 'shafts', label: 'Mineshafts', value: shafts, icon: 'TUNGSTEN_KEY', sub: tx`трупов: ${fmt(corpsesTotal)}` },
    ],
  };
}

// ---------- путь по HotM ----------
export function pathItems(lvl, nucleusRuns) {
  // title — для SEO и старого вида (с уровнями), short — заголовок карточки (уровни показывает сам блок)
  const st = (from, to, done, current, short, text, items) => ({ from, to, short, title: to > from ? tx`${short}: HotM ${from || 1}–${to}` : tx`${short}: HotM ${from}`, text, items, done, current });
  return [
    // 0.28 (Mining Remastered): первые шаги теперь на Golemforge и в Deep Caverns, а не в Gold Mine. Источник: вики Golemforge, Deep Caverns, Chapters/*
    { from: 0, to: 0, short: 'Golemforge и Deep Caverns', title: tx`Golemforge и Deep Caverns: до HotM 1`, done: lvl >= 1, current: lvl < 1,
      text: 'Golemsmith Gabriel даёт три Chapters: Copper Mine открыта сразу, Iron Mine — после Chapter I, Gold Mine — после Chapter II, а Chapter III открывает Deep Caverns. Chapter IV в Deep Caverns открывает Dwarven Mines. Golemheart Ripper даёт Copper Ingot II, Golemheart Extractor — Gold Ingot II.',
      items: [] },
    st(0, 3, lvl >= 3, lvl < 3, 'Dwarven Mines', 'Задания у King и Emissary (до 4 за раз), Mithril и Titanium. Первый бур Mithril Drill, затем Titanium Drill. Forge открывается с HotM 2.', ['MITHRIL_DRILL_1', 'TITANIUM_DRILL_1']),
    st(3, 7, lvl >= 6 && nucleusRuns > 0, lvl >= 3 && lvl < 7 && !(lvl >= 6 && nucleusRuns > 0), 'Crystal Hollows', 'Пропуск в Crystal Hollows, задания и гемы. Собери 5 кристаллов и проходи Crystal Nucleus ради частей Divan и Gemstone Powder.', ['GEMSTONE_DRILL_1', 'DIVAN_FRAGMENT']),
    st(7, 10, lvl >= 10, lvl >= 7 && lvl < 10 || (lvl === 6 && nucleusRuns > 0), 'Glacite Tunnels', 'Dwarven Base Camp → Glacite Tunnels: Umber, Tungsten, Glacite и гемы Onyx, Aquamarine, Citrine, Peridot. Отсюда Glacite Powder и вход в Mineshafts.', ['UMBER', 'TUNGSTEN', 'GLACITE']),
    st(10, 10, false, lvl >= 10, 'Mineshafts и Divan', 'Frozen Corpse, Dwarven Handwarmers, Divan’s Drill и броня Divan. Дальше — фарм гемов и Glacite ради денег.', ['DIVAN_DRILL', 'DIVAN_CHESTPLATE']),
  ];
}

// ---------- снаряжение: бур, бур для гемов, броня ----------
function ladderSlot(ctx, { key, ico, name, ladder, pos, nowWhy, maxText, skip }) {
  const state = skip ? 'best' : !pos.next ? 'best' : pos.have ? 'swap' : 'wear';
  return {
    key, ico, name, state, tag: skip ? { text: 'не нужен', tone: 'muted' } : TAG[state],
    now: pos.have ? { id: pos.have, name: ctx.name(pos.have), why: nowWhy || null, where: null } : null,
    upgrades: !pos.next && maxText ? [{ item: null, label: 'Дальше', text: maxText }] : [],
    next: !skip && pos.next ? { id: pos.next, name: ctx.name(pos.next), why: null, req: null, reqOk: true, how: howText(ctx, pos.next), price: ctx.price(pos.next) || null } : null,
    ladder: ladder.map((id, i) => ({
      id, name: ctx.name(id), state: i === pos.best ? 'have' : i === pos.best + 1 && !skip ? 'next' : i < pos.best ? 'past' : 'ahead',
      why: null, req: null, reqOk: true, made: ctx.price(id) ? tx`Цена сейчас ${short(ctx.price(id))}` : null,
    })),
  };
}

export function gearView(ctx, { DRILLS, GEM_DRILLS, drill, gem, armorRows }) {
  const divan = hasItem(ctx, 'DIVAN_DRILL');
  const slots = [
    ladderSlot(ctx, { key: 'drill', ico: '⛏', name: 'Бур', ladder: DRILLS, pos: drill, maxText: 'Максимум. Дальше гемы в слоты, Perfect-гемы и reforge Fleet/Auspicious.' }),
    ladderSlot(ctx, { key: 'gemdrill', ico: '💎', name: 'Бур для гемов', ladder: GEM_DRILLS, pos: gem, skip: divan, nowWhy: divan ? 'Не нужен, если есть Divan’s Drill' : null }),
  ];
  // Броня: сет «твой» с 2 частей, следующий — первый выше текущего, который ещё не собран
  const have = [...armorRows].reverse().find(a => a.n >= 2) || null;
  const hi = have ? armorRows.indexOf(have) : -1;
  const next = armorRows.find((a, i) => i > hi && a.n < 4) || null;
  const chest = a => a.ids?.[1] || tx`${a.base}_CHESTPLATE`;
  const ids = a => a.ids || ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'].map(s => tx`${a.base}_${s}`);
  const upgrades = [];
  if (have && have.n < 4) {
    const miss = ids(have).filter(id => !hasItem(ctx, id));
    upgrades.push({ item: miss[0], label: tx`Дособрать ${have.n}/4`, text: tx`Нет: ${miss.map(id => ctx.name(id)).join(', ')}.` });
  }
  const state = !next ? 'best' : have ? 'swap' : 'wear';
  slots.push({
    key: 'armor', ico: '🛡', name: 'Броня майнера', state, tag: TAG[state],
    now: have ? { id: chest(have), name: tx`${have.name} ${have.n}/4`, why: have.why, where: null } : null,
    upgrades,
    next: next ? { id: chest(next), name: next.name, why: next.why, req: null, reqOk: true, how: next.n ? tx`Уже есть ${next.n}/4 частей.` : null, price: null } : null,
    ladder: armorRows.map((a, i) => ({
      id: chest(a), name: a.name, state: a === have ? 'have' : a === next ? 'next' : i < hi ? 'past' : 'ahead',
      why: a.why, req: null, reqOk: true, made: tx`${a.n}/4 частей у тебя`,
    })),
  });
  return { type: 'gear', slots };
}

// ---------- кристаллы ----------
const CRYSTAL_ID = n => tx`${n.toUpperCase()}_CRYSTAL`;
export function nucleusView(list, cr, nucleusRuns) {
  const found = list.filter(([k]) => cr[k]?.state === 'FOUND' || cr[k]?.state === 'PLACED').length;
  return {
    type: 'tiles', size: 'sm',
    note: 'Кристаллы сбрасываются после каждого прохождения: «найден» — для текущего захода.',
    head: [
      { label: 'Nucleus пройден', value: tx`${fmt(nucleusRuns)} ${plural(nucleusRuns, 'раз', 'раза', 'раз')}`, tone: nucleusRuns ? 'good' : null },
      { label: 'Для захода', value: tx`${found}/5`, tone: found === 5 ? 'good' : 'warn' },
    ],
    items: list.map(([k, n, where]) => {
      const ok = cr[k]?.state === 'FOUND' || cr[k]?.state === 'PLACED';
      return {
        key: k, icon: CRYSTAL_ID(n), name: tx`${n} Crystal`,
        chip: ok ? { text: 'найден', tone: 'good' } : { text: 'искать', tone: 'warn' }, state: ok ? 'done' : '',
        sub: cr[k]?.placed ? tx`поставлен ${fmt(cr[k].placed)} ${plural(cr[k].placed, 'раз', 'раза', 'раз')}` : null,
        text: where,
      };
    }),
  };
}

export function otherCrystalsView(list, cr) {
  const found = list.filter(([k]) => cr[k]?.state === 'FOUND').length;
  return {
    type: 'tiles', size: 'sm',
    note: 'Для Crystal Nucleus не нужны. В Mineshaft нужного типа кристалл появляется с шансом 25%, забрать его может только тот, кто нашёл шахту.',
    head: [{ label: 'Найдено', value: tx`${found} из ${list.length}`, tone: found ? 'good' : null }, { label: 'Perfect-гем', value: '5 Flawless + Crystal · 20 ч · HotM 5' }],
    items: list.map(([k, n, where]) => {
      const ok = cr[k]?.state === 'FOUND';
      return {
        key: k, icon: tx`PERFECT_${n.toUpperCase()}_GEM`, name: tx`${n} Crystal`,
        chip: ok ? { text: 'есть', tone: 'good' } : { text: 'нет', tone: 'muted' }, state: ok ? 'done' : '',
        sub: cr[k]?.found ? tx`найден ${fmt(cr[k].found)} ${plural(cr[k].found, 'раз', 'раза', 'раз')}` : null,
        text: where,
      };
    }),
  };
}

// ---------- ивенты майнинга карточками ----------
const EVENT_ICON = {
  DOUBLE_POWDER: 'MITHRIL_ORE', BETTER_TOGETHER: 'MITHRIL_PICKAXE', GOBLIN_RAID: 'GOBLIN_EGG', RAFFLE: 'PAPER', MITHRIL_GOURMAND: 'COOKIE',
  FALLEN_STAR: 'NETHER_STAR', POWDER_GHAST: 'GHAST_TEAR', MINESHAFT_GOBLIN: 'GOBLIN_EGG',
};
export function eventsView(events) {
  return {
    type: 'events',
    items: [
      ...events.map(e => ({
        key: e.id, name: e.name, icon: EVENT_ICON[e.id] || 'COMPASS',
        when: e.min ? tx`${e.where} · ${e.min} мин` : tx`${e.where} · случайно`,
        status: e.hot ? { active: false, text: 'самый выгодный' } : null,
        text: e.gives, tip: e.todo, items: [],
      })),
      { key: 'wind', name: 'Gone with the Wind', icon: 'FEATHER', when: 'Убран в августе 2026', status: null,
        text: 'Вместо него погода: Breeze и Mist, каждый час с XX:35 до XX:55', tip: '', items: [] },
    ],
  };
}

// ---------- питомцы по задачам (раскладка для petsBlock из fishing-view.js) ----------
export const MINING_PET_GOALS = [
  { key: 'gems', kit: true, title: 'Гемы в Crystal Hollows', when: 'Gemstone Fortune и Powder на бурах', icon: 'ROUGH_AMBER_GEM',
    path: [['ARMADILLO', 4], ['SCATHA', 4]], side: [['BAL', 'в Magma Fields: Pristine и меньше жары']], items: [] },
  { key: 'glacite', kit: true, title: 'Glacite и Mineshafts', when: 'Glacite Powder, Fortune и Pristine в шахтах', icon: 'GLACITE',
    path: [['GLACITE_GOLEM', 4]], side: [['MAMMOTH', 'лишний Glacite Powder с каждого Frozen Corpse']], items: [] },
  { key: 'mithril', kit: true, title: 'Mithril и задания', when: 'Dwarven Mines: Mithril Powder и коммишены', icon: 'MITHRIL_ORE',
    path: [['MITHRIL_GOLEM', 4]], items: [] },
  { key: 'nucleus', title: 'Crystal Nucleus', when: 'лишний предмет из сундука Nucleus', icon: 'JADE_CRYSTAL', path: [['MOLE', 4]], items: [] },
  { key: 'ore', title: 'Руды и блоки', when: 'Ore Fortune, Mining Spread в Mines of Divan', icon: 'IRON_ORE',
    path: [['GOBLIN', 4]], side: [['SNAIL', 'для блоков: Mining Spread и Block Fortune']], items: [] },
  { key: 'xp', title: 'Быстро поднять Mining', when: 'когда важен только опыт скилла', icon: 'EXP_BOTTLE', path: [['SILVERFISH', 4]], items: [] },
];
export const MINING_PETS_TIP = 'Хватает 2–3 питомцев: один на гемы, второй на Glacite или задания. Меняй в Pets menu, а Autopet Rules в нём ставят нужного сами при входе на остров.';

// ---------- ранние коллекции Mining (0.28: Mining Remastered) ----------
// Коллекции и их награды берём из ресурса Hypixel (живой при работе сервера, снимок до его прихода), чтобы тиры и вещи не писать руками.
export const EARLY_COLLECTIONS = ['COPPER_INGOT', 'IRON_INGOT', 'GOLD_INGOT', 'COAL', 'COBBLESTONE', 'INK_SACK:4', 'REDSTONE', 'DIAMOND', 'EMERALD'];
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
const cleanUnlock = u => u.replace(/ Recipes?$/, '').replace(/^\+6 Accessory Bag Slots$/, '+6 Accessory Bag').trim();

export function earlyCollectionsView(res, m, guest) {
  const items = res?.collections?.MINING?.items || {};
  const own = m?.collections || {};
  const unlocked = {};
  for (const x of m?.unlockedCollTiers || []) { const r = /^(.+)_(\d+)$/.exec(x); if (r) unlocked[r[1]] = Math.max(unlocked[r[1]] || 0, Number(r[2])); }
  const out = [];
  for (const id of EARLY_COLLECTIONS) {
    const c = items[id];
    if (!c?.tiers?.length) continue;
    const tiers = c.tiers.slice().sort((a, b) => a.tier - b.tier);
    const amount = Number(own[id] || 0);
    let tier = unlocked[id] || 0;
    for (const t of tiers) if (amount >= t.amountRequired) tier = Math.max(tier, t.tier);
    const max = c.maxTiers || tiers.length;
    const lines = tiers.map(t => {
      const names = t.unlocks.filter(u => !/SkyBlock XP/.test(u) && !/Minion Recipes?$/.test(u)).map(cleanUnlock);
      return names.length ? `${ROMAN[t.tier] || t.tier} · ${names.join(', ')}` : null;
    }).filter(Boolean);
    out.push({
      key: id, name: c.name,
      ...(guest ? {} : { chip: { text: tx`тир ${tier} из ${max}`, tone: tier >= max ? 'good' : 'muted' }, state: tier >= max ? 'done' : undefined }),
      list: lines,
    });
  }
  return out.length ? { type: 'tiles', size: 'sm', show: 9, items: out } : null;
}
