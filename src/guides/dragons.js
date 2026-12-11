// Гайд «Драконы и Zealots» (The End): Special Zealot → Summoning Eye → призыв дракона, вклад (Dragon Weight),
// дроп и выгода по ценам, бои игрока из API. Факты — dragons-data.js (сверено по fandom-вики 28.11.2026).
import { fmtCoins, plural, num, sortNext, nice } from './combat/util.js';
import { DRAGONS, SLOTS, FRAGS_PER, PLACE_WEIGHT, MAJOR, FRAG_WEIGHT, FRAG_MAX, ZEALOT, EYE_SOURCES } from './dragons-data.js';
import { tx } from '../../i18n/msg.js';
import { equipSection, equipNextStep } from './equipment.js';
import { statSheet } from '../calc/stats.js';
import { petLevel } from '../parse/leveling.js';
import { checklistTiles } from './gathering-util.js';
import { linesView } from './dungeon-view.js';
import { dragonMobs, dragonStatsView, lootView, extraLootView, eyeSourcesView, superiorView, luckView, zealotView, armorView, dragonUsesView, dragonStages, fightView, altarView } from './dragons-view.js';

const pct = x => `${(Math.round(x * 1000) / 10).toLocaleString('ru-RU')}%`;
const fragId = key => `${key.toUpperCase()}_FRAGMENT`;
const majorId = (mj, d) => mj.id || `${d.set}_${mj.slot}`;
const majorLabel = (ctx, mj) => mj.label || (mj.slot ? tx`Dragon ${{ HELMET: 'Helmet', CHESTPLATE: 'Chestplate', LEGGINGS: 'Leggings', BOOTS: 'Boots' }[mj.slot]}` : nice(ctx, mj.id));

/**
 * Средний дроп с одного дракона при данном вкладе (luck — Magic Find и Pet Luck игрока): главная вещь по порядку порогов,
 * остаток вклада — в фрагменты (до 32), Enchanted Ender Pearl (до 4) и Ender Pearl (до 16).
 * @returns {{ value: number, rows: [{ id, p }] }}  value — монеты, rows — шанс каждой главной вещи
 */
export function lootFor(d, eyes, weight, price, luck = {}) {
  const mf = 1 + (luck.mf || 0) / 100, pet = 1 + ((luck.mf || 0) + (luck.pl || 0)) / 100;
  let none = 1, value = 0;
  const rows = [];
  const rest = w => {
    const frags = Math.min(FRAG_MAX, Math.floor(Math.max(0, w) / FRAG_WEIGHT));
    let left = w - frags * FRAG_WEIGHT;
    const eep = Math.min(4, Math.floor(Math.max(0, left) / 15)); left -= eep * 15;
    const pearls = Math.min(16, Math.floor(Math.max(0, left) / 5));
    return frags * price(fragId(d.key)) + eep * price('ENCHANTED_ENDER_PEARL') + pearls * price('ENDER_PEARL');
  };
  for (const mj of MAJOR) {
    if (weight < mj.req) continue;
    const c = Math.min(1, mj.chance(eyes, d.key) * (mj.pet ? pet : mf));
    if (c <= 0) continue;
    const p = none * c;
    const id = majorId(mj, d);
    value += p * (price(id) + rest(weight - mj.req));
    rows.push({ id, p });
    none -= p;
  }
  value += none * rest(weight);
  // Dragon Essence падает всегда: 5 с любого дракона, 10 с Superior (вики, Additional Loot)
  value += (d.key === 'superior' ? 10 : 5) * price('ESSENCE_DRAGON');
  return { value, rows };
}

/** Средний дроп по всем вариантам дракона (с их шансами появления). */
export function averageLoot(eyes, weight, price, luck) {
  return DRAGONS.reduce((s, d) => s + d.chance * lootFor(d, eyes, weight, price, luck).value, 0);
}

// Типичные расклады: свои глаза + место по урону (доля урона от лидера — примерно)
export const SCENARIOS = [
  { label: 'Без глаз, 1 место по урону', eyes: 0, weight: 300 + 100 },
  { label: '2 глаза, 2 место', eyes: 2, weight: 200 + 250 + 60 },
  { label: '4 глаза, урон хоть какой-то', eyes: 4, weight: 400 + 70 + 10 },
  { label: '8 глаз, 1 место (соло)', eyes: 8, weight: 800 + 300 + 100 },
];

function eyesOwned(m, ctx) {
  return Number(m.inv?.sacks?.SUMMONING_EYE || 0) + (ctx.owned?.get('SUMMONING_EYE') || []).reduce((s, it) => s + (it.count || 1), 0);
}

// Bestiary «Dragon» (NEU constants/bestiary: bracket 6, cap 250). С уровня 15/20/25 — +45/60/75 Magic Find на драконов (реворк MF 0.27.3)
const DRAGON_BRACKET = [1, 2, 3, 5, 7, 9, 12, 16, 20, 25, 50, 80, 125, 175, 250];
export function dragonBestiary(m, constants) {
  const kills = Object.entries(m.bestiaryKills || {}).filter(([k]) => /_dragon_100$/.test(k) && !/^(master_|reindrake)/.test(k)).reduce((s, [, v]) => s + (Number(v) || 0), 0);
  const br = (constants?.bestiary?.brackets?.['6'] || DRAGON_BRACKET).filter(x => x <= 250);
  const tier = br.filter(x => kills >= x).length;
  const mf = 3 * tier; // вики Bestiary: Magic Find = 3 × Tier (с 0.27.3)
  return { kills, tier, max: br.length, mf, next: br[tier] ?? null };
}

/**
 * Личный шанс Special Zealot: база 1/420 × Enderman Legendary 100 (×1,25) × Zealuck (+2% за уровень) × Tracking (+1% за очко).
 * Удары и счётчик «420 без Special» в API нет — их не учитываем.
 */
export function zealotChance(m, tracking = 0) {
  const ender = (m.pets || []).find(p => p.type === 'ENDERMAN' && ['LEGENDARY', 'MYTHIC'].includes(p.tier) && petLvl(p) >= 100);
  const zealuck = Math.min(5, Number(m.perks?.inc_zealots_odds || 0));
  const mult = (ender ? 1.25 : 1) * (1 + zealuck * 0.02) * (1 + Math.max(0, tracking) / 100);
  return { base: ZEALOT.base, mult, oneIn: ZEALOT.base / mult, ender: !!ender, zealuck, tracking };
}
function petLvl(p) {
  if (p.level) return p.level;
  try { return petLevel(p.type, p.tier, p.exp || 0).level || 0; } catch { return 0; }
}

function zealotKills(m) {
  return Object.entries(m.bestiaryKills || {}).filter(([k]) => /^zealot_(enderman|bruiser)/.test(k)).reduce((s, [, v]) => s + (Number(v) || 0), 0);
}

const BOWS = ['TERMINATOR', 'JUJU_SHORTBOW', 'MOSQUITO_BOW', 'DRAGON_SHORTBOW'];

export function build(m, ctx) {
  const noMarket = m.mode?.market === false;
  const price = id => (noMarket ? 0 : ctx.price(id) || 0);
  const coins = v => (v > 0 ? fmtCoins(v) : '—');
  const combat = m.skills?.combat?.level || 0;
  const fight = m.extras?.dragonFight || null;
  const kills = fight?.kills || {};
  const totalKills = Object.values(kills).reduce((s, v) => s + v, 0);
  const summoned = fight?.summoned?.total ?? (typeof m.extras?.dragons === 'number' ? m.extras.dragons : m.extras?.dragons?.total) ?? 0;
  const placed = fight?.eyesPlaced?.total || 0;
  const bestDmg = fight?.mostDamage?.best || Math.max(0, ...Object.values(fight?.mostDamage || {}));
  const specials = m.extras?.zealotLoot || 0;
  const zk = zealotKills(m);
  const eyes = eyesOwned(m, ctx);
  const eyeP = price('SUMMONING_EYE');
  const bow = BOWS.find(id => ctx.has(id));
  const hunter = Math.max(0, ...BOWS.flatMap(id => (ctx.owned?.get(id) || []).map(it => Number(it.enchants?.dragon_hunter || 0))));
  const edrag = (m.pets || []).filter(p => p.type === 'ENDER_DRAGON').sort((a, b) => (b.tier === 'LEGENDARY') - (a.tier === 'LEGENDARY'))[0];
  const zealuck = Number(m.perks?.inc_zealots_odds || 0);
  const supSets = SLOTS.filter(s => ctx.has(`SUPERIOR_DRAGON_${s}`)).length;
  // ---------- личная удача: Magic Find (со «Снаряжения») + Bestiary драконов, Pet Luck, шанс Special Zealot ----------
  const best = dragonBestiary(m, ctx.constants);
  const mfGear = Number(ctx.analysis?.gear?.mf?.total) || 0;
  let pl = 0;
  try { pl = Math.max(0, Math.round(statSheet(m, { neu: { petnums: ctx.constants?.petnums, bonuses: ctx.constants?.bonuses } })?.total?.pet_luck || 0)); } catch { pl = 0; }
  const luck = { mf: mfGear + best.mf, pl };
  const zc = zealotChance(m);
  const next = [];

  // ---------- выгода раскладов ----------
  const scen = SCENARIOS.map(s => {
    const loot = averageLoot(s.eyes, s.weight, price, luck);
    const cost = s.eyes * eyeP;
    return { ...s, loot, cost, net: loot - cost };
  });
  const four = scen.find(s => s.eyes === 4);
  const zero = scen[0];

  // ---------- Что делать дальше ----------
  if (combat < 12) {
    next.push({ priority: 60, title: tx`Combat 12 — вход в The End (сейчас ${combat})`, why: 'Zealot, драконы и Voidgloom Seraph — всё в The End. Пока качай Combat на других островах.' });
  } else {
    if (!bow) next.push({ priority: 55, title: 'Возьми лук с Dragon Tracer: Dragon Shortbow', why: 'Драконы летают, по ним бьют луком. Dragon Shortbow уже с Dragon Tracer V; дальше Juju Shortbow и Terminator.' });
    if (!eyes && !noMarket) {
      next.push({ priority: 45, title: 'Без глаз тоже есть лут: бей драконов, которых зовут другие', why: tx`Даже без своих глаз за 1 место по урону вклад ~400: шлем, поножи, ботинки Dragon Armor и фрагменты. В среднем ~${coins(zero.loot)} за дракона.` });
    }
    if (eyes > 0 && !noMarket && eyeP > 0) {
      next.push(four.net < 0
        ? { priority: 50, title: tx`Summoning Eye выгоднее продать: ${num(eyes)} шт. × ${fmtCoins(eyeP)}`, why: tx`Расклад «4 глаза» в среднем приносит ~${fmtCoins(four.loot)}, а 4 глаза стоят ${fmtCoins(four.cost)}. Призыв окупается только удачей (Ender Dragon, Aspect of the Dragons).` }
        : { priority: 50, title: tx`Клади 4 глаза с другом: в среднем +${fmtCoins(four.net)}`, why: '4 своих глаза и любой урон дают вклад 450+: вам обоим открыт весь главный дроп.' });
    }
    if (noMarket) next.push({ priority: 40, title: 'Фарми Zealot: Summoning Eye только из Special Zealot', why: 'Без рынка глаза не купить. Один Special Zealot примерно на 420 Zealot, глаз с него — 100%.' });
    if (edrag && edrag.tier === 'EPIC') {
      next.push({ priority: 30, title: tx`Ender Dragon: Epic → Legendary у Kat (8 Summoning Eye и 400 млн)`, why: tx`Legendary добавляет «Superior!»: +0,1% к большинству статов за уровень. Улучшение идёт 20 дней.${eyes ? tx` Глаз у тебя: ${num(eyes)}/8.` : ''}` });
    }
    if (best.tier < 15 && best.kills >= 50) next.push({ priority: 20, title: tx`Bestiary драконов: ${num(best.kills)}/250 убийств → +45 Magic Find`, why: 'С 15 уровня Bestiary «Dragon» +45 Magic Find ко всему дропу с драконов: броня, Aspect of the Dragons, Ender Dragon.' });
    if (zealuck < 5) next.push({ priority: 15, title: tx`Перк Zealuck ${zealuck ? tx`${zealuck} → ${zealuck + 1}` : 'I'} за Dragon Essence`, why: 'Каждый уровень +2% к шансу Special Zealot. Покупается за Dragon Essence в магазине эссенции.' });
  }

  // ---------- Таблицы ----------
  const eyesPerHour = [500, 900].map(z => z / zc.oneIn);
  const luckRows = [
    ['Magic Find (страница «Снаряжение»)', num(mfGear), tx`×${(1 + mfGear / 100).toLocaleString('ru-RU', { maximumFractionDigits: 2 })} к шансам`],
    ['Bestiary «Dragon»', tx`уровень ${best.tier} из ${best.max} (${num(best.kills)} убийств)`, best.mf ? tx`+${best.mf} Magic Find на драконов` : tx`+45 Magic Find с 15 уровня${best.next ? tx`, следующий уровень на ${num(best.next)}` : ''}`],
    [{ text: 'Итого Magic Find на драконов', tone: 'good' }, num(luck.mf), tx`броня, Aspect of the Dragons, Claw, Horn: ×${(1 + luck.mf / 100).toLocaleString('ru-RU', { maximumFractionDigits: 2 })}`],
    ['Pet Luck', num(pl), tx`Ender Dragon: ×${(1 + (luck.mf + pl) / 100).toLocaleString('ru-RU', { maximumFractionDigits: 2 })}`],
    [{ text: 'Special Zealot', item: 'SUMMONING_EYE' }, tx`1 из ${num(zc.oneIn)}`, [zc.ender ? 'Enderman 100 ×1,25' : 'без Enderman 100', zc.zealuck ? tx`Zealuck ${zc.zealuck} +${zc.zealuck * 2}%` : 'без Zealuck'].join(', ')],
    ['Summoning Eye с Zealot', tx`~${eyesPerHour[0].toLocaleString('ru-RU', { maximumFractionDigits: 1 })}–${eyesPerHour[1].toLocaleString('ru-RU', { maximumFractionDigits: 1 })} в час`, 'при 500–900 Zealot в час'],
  ];

  const typeRows = DRAGONS.map(d => {
    const setP = SLOTS.reduce((s, sl) => s + price(`${d.set}_${sl}`), 0);
    return [
      { text: d.name, tone: kills[d.key] ? 'good' : undefined },
      pct(d.chance),
      tx`${(d.hp / 1e6).toLocaleString('ru-RU')} млн HP, ${d.note}`,
      { text: nice(ctx, fragId(d.key)), item: fragId(d.key) },
      coins(price(fragId(d.key))),
      tx`${coins(setP)} · ${d.bonus}`,
      d.only ? { text: nice(ctx, d.only), item: d.only } : '—',
    ];
  });

  const sampleW = 480; // 4 глаза и любой урон — эталон для таблицы шансов
  const lootRows = MAJOR.map(mj => {
    const ex = DRAGONS.find(d => mj.chance(4, d.key) > 0) || DRAGONS[0];
    const id = majorId(mj, mj.slot ? DRAGONS[6] : ex);
    const p = mj.slot ? DRAGONS.reduce((s, d) => s + d.chance * price(`${d.set}_${mj.slot}`), 0) : price(id);
    return [
      { text: majorLabel(ctx, mj), item: id },
      num(mj.req),
      mj.text,
      coins(p),
    ];
  });

  const scenRows = scen.map(s => [
    s.label,
    tx`~${num(s.weight)}`,
    coins(s.loot),
    s.eyes ? coins(s.cost) : '0',
    noMarket || !eyeP ? '—' : { text: tx`${s.net >= 0 ? '+' : '−'}${fmtCoins(Math.abs(s.net))}`, tone: s.net >= 0 ? 'good' : 'bad' },
  ]);

  const mobs = dragonMobs(ctx.catalog);
  const myRows = DRAGONS.map(d => [
    d.name,
    num(kills[d.key] || 0),
    fight?.mostDamage?.[d.key] ? num(fight.mostDamage[d.key]) : '—',
    fight?.fastestKill?.[d.key] ? tx`${Math.round(fight.fastestKill[d.key] / 1000)} с` : '—',
  ]);

  // ---------- для своей страницы (web/src/guides/Dragons.jsx): карточки драконов и калькулятор вклада ----------
  const grid = Array.from({ length: 9 }, (_, e) => PLACE_WEIGHT.map(pl => {
    const weight = e * 100 + pl.w + pl.share;
    const loot = averageLoot(e, weight, price, luck);
    const cost = e * eyeP;
    const open = MAJOR.map((mj, i) => (weight >= mj.req && DRAGONS.some(d => mj.chance(e, d.key) > 0) ? i : -1)).filter(i => i >= 0);
    // Твой шанс получить вещь за одного дракона (с учётом шансов вариантов, порядка проверки и твоей удачи)
    const chance = MAJOR.map(mj => DRAGONS.reduce((sum, d) => {
      const id = majorId(mj, d);
      return sum + d.chance * (lootFor(d, e, weight, () => 0, luck).rows.find(r => r.id === id)?.p || 0);
    }, 0));
    return { weight, loot: Math.round(loot), cost: Math.round(cost), net: Math.round(loot - cost), open, chance };
  }));
  const extra = { dragons: {
    noMarket, eyePrice: eyeP, eyes, combat,
    stats: fight ? { total: totalKills, superior: kills.superior || 0, bestDmg, placed, summoned, crystals: fight.crystals || 0 } : null,
    zealots: { kills: zk, specials, oneIn: Math.round(zc.oneIn), ender: zc.ender, zealuck: zc.zealuck },
    luck: { mf: Math.round(luck.mf * 10) / 10, mfGear: Math.round(mfGear * 10) / 10, bestiary: best, pl },
    variants: DRAGONS.map(d => ({
      key: d.key, name: d.name, chance: d.chance, hp: d.hp, note: d.note, bonus: d.bonus, level: mobs[d.key]?.level || null, combatXp: mobs[d.key]?.combatXp || null,
      icon: `${d.set}_HELMET`, frag: fragId(d.key), fragName: nice(ctx, fragId(d.key)), fragPrice: price(fragId(d.key)),
      setPrice: SLOTS.reduce((s, sl) => s + price(`${d.set}_${sl}`), 0),
      only: d.only || null, onlyName: d.only ? nice(ctx, d.only) : null,
      kills: kills[d.key] || 0, bestDmg: fight?.mostDamage?.[d.key] || 0, fastest: fight?.fastestKill?.[d.key] || 0,
    })),
    places: PLACE_WEIGHT.map(x => ({ label: x.place, w: x.w })),
    major: MAJOR.map(mj => {
      const id = majorId(mj, mj.slot ? DRAGONS[6] : (DRAGONS.find(d => mj.chance(4, d.key) > 0) || DRAGONS[0]));
      return { id, label: majorLabel(ctx, mj), req: mj.req, text: mj.text };
    }),
    grid,
  } };

  // ---------- Шаблон v1: карточки на справочнике (dragons-view.js). rows и text остаются для SEO и старых клиентов ----------
  const v1 = !!ctx.catalog?.items;
  const guest = !!m.guest;
  const chance4 = MAJOR.map(mj => DRAGONS.reduce((sum, d) => sum + d.chance * (lootFor(d, 4, sampleW, () => 0, luck).rows.find(r => r.id === majorId(mj, d))?.p || 0), 0));
  const V = v1 ? {
    stats: dragonStatsView({ best, totalKills, superior: kills.superior || 0, eyes, placed, zc, luck, bestDmg, guest }),
    loot: lootView(ctx, { price, luck, chance4 }),
    extraLoot: extraLootView(ctx, { price }),
    eyes: eyeSourcesView(ctx, { zc, eyePrice: eyeP }),
    armor: armorView(ctx, { price, kills, guest }),
    uses: dragonUsesView(ctx),
    stages: dragonStages(ctx, { combat, guest }),
    altar: altarView(ctx, { price }),
  } : {};
  const view = (sec, v) => (v ? { ...sec, view: v } : sec);
  const tileRows = v => (v?.items || []).map(t => [t.name, [t.value, (t.facts || []).map(f => tx`${f[0]}: ${f[1]}`).join('; '), t.text].filter(Boolean).join('. ')]);

  const status = combat < 12 ? 'locked' : totalKills ? 'progress' : 'start';
  const summary = combat < 12
    ? tx`The End откроется с Combat 12 (сейчас ${combat}).`
    : totalKills
      ? tx`Убито драконов: ${num(totalKills)}${kills.superior ? tx`, из них Superior ${num(kills.superior)}` : ''}. Summoning Eye: ${num(eyes)}${placed ? tx`, положено ${num(placed)}` : ''}.`
      : tx`Драконов пока не убивал. Summoning Eye: ${num(eyes)}${specials ? tx`, Special Zealot: ${num(specials)}` : ''}.`;

  const eqStep = combat >= 12 ? equipNextStep(ctx, 'dragons', 35) : null;
  if (eqStep) next.push(eqStep);

  const howText = [
  'Zealot — эндермены в Dragon\'s Nest, внизу острова The End. После убийства Zealot примерно 1 раз из 420 рядом появляется Special Zealot с порталом в руках: с него всегда падает Summoning Eye.',
  '8 Summoning Eye в рамки Ender Altar в центре Dragon\'s Nest — и вылупляется дракон. Положенный глаз становится Sleeping Eye: до появления дракона его можно забрать. После появления он превращается в Remnant of the Eye — один раз спасает от смерти в The End.',
  'Дракон — один из 7 вариантов. Вокруг гнезда встают 6 Ender Crystal: пока целы, лечат дракона на 0,3% HP в секунду. Разбитый кристалл даёт Crystal Fragment и 1 000 урона в зачёт.',
  'Урон по дракону режется: всё, что выше 0,4% его HP за удар, почти не засчитывается. Поэтому важнее частые попадания (Ferocity, шортбоу), чем один огромный удар.',
  'Не путать с Dragon\'s Lair в Crystal Hollows: там продают Golden Dragon, драконов там не призывают.',
  ];
  const gearList = [
  { text: 'Лук с Dragon Tracer: Dragon Shortbow → Juju Shortbow → Terminator', done: !!bow, item: bow || 'DRAGON_SHORTBOW', hint: bow ? ctx.name(bow) : 'лука нет' },
  { text: 'Dragon Hunter на луке: больше урона по драконам', done: hunter > 0, hint: hunter ? tx`Dragon Hunter ${hunter}` : undefined },
  { text: 'Remnant of the Eye в инвентаре — один раз спасёт от смерти в The End', done: ctx.has('REMNANT_OF_THE_EYE'), item: 'REMNANT_OF_THE_EYE', hint: price('REMNANT_OF_THE_EYE') ? tx`аукцион ~${fmtCoins(price('REMNANT_OF_THE_EYE'))}, Pearl Dealer 200 тыс.` : 'Pearl Dealer, 200 тыс.' },
  { text: 'Superior Dragon Armor: +5% к статам и +50% урона Aspect of the Dragons', done: supSets >= 4, item: 'SUPERIOR_DRAGON_CHESTPLATE', hint: tx`${supSets}/4` },
  { text: 'Ender Dragon: +урон по эндер-мобам, Legendary — ко всем статам', done: !!edrag, item: edrag?.tier === 'LEGENDARY' ? 'ENDER_DRAGON;4' : 'ENDER_DRAGON;3', hint: edrag ? (edrag.tier === 'LEGENDARY' ? 'Legendary' : 'Epic') : 'нет' },
  { text: 'Перк Zealuck (эссенция Dragon) — чаще Special Zealot', done: zealuck >= 5, hint: tx`${zealuck}/5` },
  ];
  const tips = [
  'Самый частый расклад — «4 глаза»: двое кладут по 4 глаза, и любого урона хватает на вклад 450+ (весь главный дроп).',
  'Без своих глаз бей чужих драконов: 1 место по урону даёт вклад ~400 — это шлем, поножи или ботинки Dragon Armor (нагруднику нужно 410).',
  tx`Фрагменты: ${Object.entries(FRAGS_PER).map(([s, n]) => tx`${n} на ${{ HELMET: 'шлем', CHESTPLATE: 'нагрудник', LEGGINGS: 'поножи', BOOTS: 'ботинки' }[s]}`).join(', ')} — броню любого дракона можно скрафтить.`,
  'Ненужную драконью броню и Aspect of the Dragons можно отдать Draconic Altar в Void Slate: Dragon Essence, фрагменты и 4,82% на Summoning Eye.',
  zk ? tx`Твоих Zealot по Bestiary: ${num(zk)}${specials ? tx`, Special Zealot: ${num(specials)} (в среднем 1 на ${num(Math.round(zk / Math.max(1, specials)))})` : ''}.` : 'Zealot по Bestiary в профиле пока нет.',
  ];

  return {
    summary,
    status,
    next: sortNext(next),
    extra,
    sections: [
      ...(v1 ? [{ kind: 'table', title: 'Драконы в цифрах', columns: ['', ''], rows: V.stats.tiles.map(t => [t.label, String(t.text ?? t.value)]), view: V.stats }] : []),
      view({ kind: 'text', news: 'how', title: 'Как это устроено', text: howText }, v1 && linesView(howText, ['Zealot и Special Zealot', 'Призыв', 'Варианты и кристаллы', 'Потолок урона', 'Не путать'])),
      equipSection(ctx, 'dragons'),
      { kind: 'table', title: 'Варианты дракона', card: 'variants', note: 'Шанс — с каким вариантом вылупится дракон. Фрагменты падают того же вида. Цена брони — полный сет на аукционе.',
        columns: ['Дракон', 'Шанс', 'Особенность', 'Фрагмент', 'Цена', 'Броня: сет и бонус', 'Только с него'], rows: typeRows },
      ...(v1 ? [
        { kind: 'table', news: 'fight', title: 'Атаки дракона и кристаллы', columns: ['Атака', 'Что делает'], rows: tileRows(fightView()), view: { ...fightView(), note: 'По вики. Весь урон дракона идёт как True Damage, Defense его не режет: спасают Health, True Defense и уклонение.' } },
        { kind: 'table', news: 'superior', title: 'Как поднять шанс Superior', columns: ['Глаза', 'Шанс Superior'], rows: tileRows(superiorView()), view: { ...superiorView(), note: 'Глаз с Recombobulator 3000 в алтаре поднимает шанс Superior. Перк Dragon Piper у Tyzzo и атрибут Special Upgrades дают до 10% на то, что глаз со Special Zealot выпадет уже рекомбобулированным.' } },
      ] : []),
      { kind: 'table', title: 'Вклад (Dragon Weight)', card: 'weight', note: 'Вклад = 100 за каждый свой Summoning Eye + бонус за место по урону + до 100 за долю урона от лидера. Максимум с глаз — 800.',
        columns: ['Место по урону', 'Бонус'], rows: PLACE_WEIGHT.map(x => [x.place, `+${x.w}`]) },
      view({ kind: 'table', news: 'loot', title: 'Дроп: порог вклада и шанс', note: 'Вещи проверяются сверху вниз. Выпала одна — остальные главные уже не выпадут, а порог вычитается из вклада. Остаток вклада идёт в фрагменты (22 за штуку, до 32), затем в Enchanted Ender Pearl. Magic Find и Pet Luck повышают шансы.',
        columns: ['Вещь', 'Нужно вклада', 'Шанс', 'Цена'], rows: lootRows },
        V.loot && { ...V.loot, note: 'Вещи проверяются сверху вниз: выпала одна, и остальные главные в этом бою уже не выпадут. «У тебя при 4 глазах» посчитано с твоим Magic Find и Pet Luck, с шансами вариантов дракона и порядком проверки.' }),
      ...(V.extraLoot ? [{ kind: 'table', news: 'extra', title: 'Что падает всегда', columns: ['Что', 'Сколько'], rows: tileRows(V.extraLoot), view: { ...V.extraLoot, note: 'Сверх главной вещи. Остаток вклада после неё превращается во фрагменты и жемчуг.' } }] : []),
      { kind: 'table', title: 'Выгода: сколько глаз класть', card: 'profit', news: 'profit', note: noMarket
        ? 'В этом режиме профиля рынка нет: глаза только из Special Zealot, броня и фрагменты — для себя.'
        : tx`Средний дроп с дракона по нынешним ценам, с твоим Magic Find. Summoning Eye сейчас ${coins(eyeP)}. Цифра — среднее за много боёв: обычно в минус, плюс дают редкие Ender Dragon и Aspect of the Dragons.`,
        columns: ['Расклад', 'Вклад', 'Средний дроп', 'Свои глаза', 'Итог'], rows: scenRows },
      view({ kind: 'table', news: 'eyes', title: 'Откуда Summoning Eye', columns: ['Источник', 'Шанс', 'Условие'], rows: EYE_SOURCES.map(r => [...r]) },
        V.eyes && { ...V.eyes, note: 'Мобы и шансы из справочника. Magic Find на Special Zealot не влияет: глаз с него падает всегда.' }),
      view({ kind: 'table', news: 'luck', title: 'Твоя удача на драконах', note: 'Шансы дропа множатся на (1 + Magic Find / 100), у питомца Ender Dragon — ещё и с Pet Luck. Калькулятор вклада уже считает с твоими цифрами.',
        columns: ['Что', 'У тебя', 'Что даёт'], rows: luckRows }, v1 && luckView({ luck, mfGear, best, zc, eyesPerHour })),
      view({ kind: 'table', news: 'zealot', title: 'Special Zealot: что повышает шанс', note: tx`У тебя примерно 1 из ${num(zc.oneIn)}. Базово 1 из ${ZEALOT.base} (с Zealot Bruiser 1 из ${ZEALOT.bruiser}), Magic Find не влияет. Глаз получает тот, кто вызвал Special Zealot, даже если добил другой.`,
        columns: ['Что', 'Эффект'], rows: ZEALOT.boosts.map(r => [...r]) }, v1 && zealotView({ zc, guest })),
      ...(V.armor ? [{ kind: 'table', news: 'armor', title: 'Броня драконов', columns: ['Сет', 'Что даёт'], rows: tileRows(V.armor), view: { ...V.armor, note: noMarket ? 'Статы, бонус сета и рецепт из справочника. Часть брони падает с дракона или крафтится из его фрагментов.' : 'Статы, бонус сета, рецепт и цены из справочника. Часть брони падает с дракона или крафтится из его фрагментов: выбирай, что дешевле.' } }] : []),
      { kind: 'table', title: 'Твои бои с драконами', card: 'mine', note: fight
        ? tx`Всего призвано при тебе: ${num(summoned)}. Своих глаз положено: ${num(placed)}. Разбито Ender Crystal: ${num(fight.crystals)}.${bestDmg ? tx` Лучший урон за бой: ${num(bestDmg)}.` : ''}`
        : 'В профиле пока нет боёв с драконами.',
        columns: ['Дракон', 'Убито', 'Лучший урон', 'Быстрее всего'], rows: myRows },
      view({ kind: 'checklist', news: 'gear', title: 'Снаряжение для драконов', items: gearList }, v1 && checklistTiles(gearList, { size: 'sm' })),
      ...(V.stages ? [{ kind: 'table', news: 'dragons-path', title: 'Путь по этапам', columns: ['Этап', 'Вещи'], rows: V.stages.stages.filter(x => x.count).map(x => [x.key, x.items.map(i => i.name).join(', ')]), view: { ...V.stages, note: 'Броня драконов, оружие и аксессуары из их дропа, луки и питомцы для The End. Этап вещи считается по полному пути добычи.' } }] : []),
      ...(V.uses ? [{ kind: 'table', news: 'uses', title: 'Куда идёт дроп', columns: ['Материал', 'Что из него делают'], rows: tileRows(V.uses), view: { ...V.uses, note: 'На каждый материал — что из него крафтят и сколько нужно. Нажми на плитку, чтобы открыть материал в вики.' } }] : []),
      ...(V.altar ? [{ kind: 'table', news: 'altar', title: 'Draconic Altar: куда деть лишнюю броню', columns: ['Часть', 'Что даёт'], rows: tileRows(V.altar), view: { ...V.altar, note: 'Алтарь в Void Slate забирает броню драконов и даёт Dragon Essence. За части Superior и Aspect of the Dragons Essence вдвое больше (Aspect of the Dragons — 80).' } }] : []),
      view({ kind: 'text', title: 'Советы', text: tips }, v1 && linesView(tips, ['Расклад «4 глаза»', 'Без своих глаз', 'Фрагменты', 'Лишняя броня', 'Твои Zealot'])),
    ],
  };
}

export default { id: 'dragons', title: 'Драконы и Zealots', icon: 'SUMMONING_EYE', group: 'combat', build };
