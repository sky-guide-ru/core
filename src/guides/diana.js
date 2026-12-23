// Гайд по Diana (Mythological Ritual): Griffin, лопаты, мифические мобы и их дроп, снаряжение — по профилю игрока.
// Мобы, дроп с шансами, рецепты и цены — из справочника (diana-view.js). Вес мобов, сокровища нор и Tracking
// сверены 05.12.2026 по hypixelskyblock.minecraft.wiki «Mythological Ritual» (правка 03.12.2026).
// Идёт ли ивент сейчас — по мэру и министру (server/calendar).
import { calendarView, activePerks } from '../calendar/index.js';
import { fmtCoins, plural, num, sortNext, priceOfDrop, nice } from './combat/util.js';
import { tx } from '../../i18n/msg.js';

import { checklistTiles } from './gathering-util.js';
import { linesView } from './dungeon-view.js';
import { nameOf, coinCostOf, noMarket as marketClosed } from './catalog-kit.js';
import { obtainRu } from '../catalog/obtain-text.js';
import { MYTH_MOBS, SPADES as SPADE_DATA, RARITY as RARITY_RU, PREFIX as PREFIXES, mythIndex, dianaStatsView, griffinView, mobsView, spadesView, gearView, petItemsView, trackingView, dianaUsesView, dianaStages, moneyView, dianaMoney } from './diana-view.js';

const RARITIES = ['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY', 'MYTHIC'];
const PREFIX = PREFIXES.map(x => x || '(без приставки)');
export { MYTH_MOBS };

// Улучшение Griffin у Kat (запасная таблица без справочника): камень, монеты и время
const UPGRADES = [
  { to: 1, stone: 'GRIFFIN_UPGRADE_STONE_UNCOMMON', recipe: '8 Griffin Feather, 64 Enchanted Gold Ingot, 32 Ancient Claw', coins: 100, time: '1 мин' },
  { to: 2, stone: 'GRIFFIN_UPGRADE_STONE_RARE', recipe: '16 Griffin Feather, 4 Enchanted Gold Block, 64 Ancient Claw', coins: 10_000, time: '1 ч' },
  { to: 3, stone: 'GRIFFIN_UPGRADE_STONE_EPIC', recipe: '64 Griffin Feather, 4 Mythos Fragment, 4 Enchanted Ancient Claw, 16 Enchanted Gold Block', coins: 250_000, time: '1 день' },
  { to: 4, stone: 'GRIFFIN_UPGRADE_STONE_LEGENDARY', recipe: '16 Mythos Fragment, Braided Griffin Feather, 32 Enchanted Ancient Claw, 96 Enchanted Gold Block', coins: 500_000, time: '3 дня' },
  { to: 5, stone: 'GRIFFIN_UPGRADE_STONE_MYTHIC', recipe: '48 Mythos Fragment, 2 Braided Griffin Feather, 128 Enchanted Ancient Claw, 192 Enchanted Gold Block', coins: 1_000_000, time: '1 ч' },
];

const SPADE_TEXT = {
  ANCESTRAL_SPADE: { loot: 'мобы, Griffin Feather, монеты', how: 'Продаёт Diana в Hub во время ивента: 5 тыс. и 32 Gold Ingot' },
  ARCHAIC_SPADE: { loot: '+ Mythos Fragment', how: 'Крафт: Ancestral Spade, Hilt of Revelations, 8 Enchanted Ancient Claw, 32 Griffin Feather, 2 Enchanted Gold Block' },
  DEIFIC_SPADE: { loot: '+ Braided Griffin Feather', how: 'Крафт: Archaic Spade, Hilt of Revelations, Braided Griffin Feather, 16 Mythos Fragment, 128 Enchanted Ancient Claw, 128 Enchanted Gold Block' },
};
const SPADES = SPADE_DATA.map(x => ({ ...x, ...SPADE_TEXT[x.id] }));

const ARMOR = ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS', 'NECKLACE', 'CLOAK', 'BELT', 'BRACELET'];

function griffinOf(m) {
  let best = -1;
  for (const p of m.pets || []) if (p.type === 'GRIFFIN') best = Math.max(best, RARITIES.indexOf(p.tier));
  return best;
}

const left = ms => {
  const h = Math.max(0, Math.round(ms / 3600_000));
  return h < 24 ? tx`${h} ${plural(h, 'час', 'часа', 'часов')}` : tx`${Math.floor(h / 24)} д ${h % 24} ч`;
};

export function build(m, ctx) {
  const now = Date.now();
  const cal = calendarView(now);
  const ritualOn = activePerks().includes('Mythological Ritual');
  const dianaIs = cal.mayor?.name === 'Diana' ? 'мэр' : cal.minister?.name === 'Diana' ? 'министр' : null;
  const dianaCand = cal.election?.candidates?.find(c => c.name === 'Diana');
  const g = griffinOf(m);
  const spade = [...SPADES].reverse().find(s => ctx.has(s.id));
  const stats = m.extras?.mythos || null;
  const taming = m.skills?.taming?.level || 0;
  const hasBlade = ctx.has('DAEDALUS_AXE'), hasSword = ctx.has('SWORD_OF_REVELATIONS');
  const mythosPieces = ARMOR.filter(s => ctx.has(`MYTHOS_${s}`)).length;
  const challPieces = ARMOR.filter(s => ctx.has(`CHALLENGER_${s}`) || ctx.has(`MYTHOS_${s}`)).length;
  const crown = ctx.has('CROWN_OF_AVARICE') ? 'CROWN_OF_AVARICE' : ctx.has('CROWN_OF_GREED') ? 'CROWN_OF_GREED' : null;
  const p = id => priceOfDrop(ctx, id);
  const next = [];

  // ---------- Что делать дальше ----------
  if (ritualOn) {
    next.push({ priority: g >= 0 && spade ? 95 : 88, title: tx`Ивент идёт: копай норы грифонов, осталось ${left(cal.termEnd - now)}`,
      why: tx`Diana сейчас ${dianaIs || 'в правительстве'}. Ивент бывает только при ней, следующий раз может быть нескоро.${g < 0 || !spade ? ' Сначала купи то, чего не хватает (ниже).' : ''}` });
  } else if (dianaCand) {
    next.push({ priority: 40, title: tx`Diana на выборах: ${dianaCand.pct ?? '?'}% голосов`,
      why: 'Если победит или станет второй с перком «Мифологический ритуал», ивент начнётся при смене мэра. Подготовь Griffin и лопату заранее.' });
  }
  if (g < 0) {
    const gNpc = coinCostOf(ctx, 'GRIFFIN;0'), nm = marketClosed(ctx);
    let gCost;
    // Без рынка (Ironman, Stranded, Bingo) Legendary не купить: Diana продаёт Common, редкость поднимает Kat
    next.push({ priority: ritualOn ? 92 : 50, title: nm ? 'Купи Griffin у Diana' : 'Купи Griffin (лучше Legendary)',
      why: tx`Без активного Griffin Pet мобы из нор не появляются, а на Common доступны только 2 вида. Minos Inquisitor (Chimera) появляется с Legendary Griffin.${nm ? ' Редкость потом поднимает Kat.' : ''}${gNpc ? tx` Где взять: ${obtainRu(gNpc.text)}.` : ''}${!nm && p('GRIFFIN;4') ? tx` Legendary на аукционе ~${fmtCoins(p('GRIFFIN;4'))}.` : ''}`,
      // цена — самый дешёвый Common: у Diana (справочник GRIFFIN;0) или на аукционе
      ...((gCost = Math.min(...[gNpc?.coins, nm ? 0 : p('GRIFFIN;0')].filter(x => x > 0))) && Number.isFinite(gCost) ? { cost: gCost } : {}) });
  } else if (g < 4) {
    const u = UPGRADES[g];
    next.push({ priority: ritualOn ? 70 : 45, title: tx`Улучши Griffin: ${RARITY_RU[g]} → ${RARITY_RU[g + 1]}`,
      why: tx`Откроет мобов: ${MYTH_MOBS.filter(x => x.from === g + 1).map(x => x.name).join(', ')}. Нужен ${ctx.name(u.stone)} и ${fmtCoins(u.coins)} у Kat.${g + 1 < 4 ? ' Цель — Legendary: с ним появляется Minos Inquisitor с Chimera.' : ''}`,
      cost: u.coins + (marketClosed(ctx) ? 0 : p(u.stone) || 0) });
  }
  if (g === 4) {
    next.push({ priority: ritualOn ? 48 : 28, title: 'Griffin Legendary → Mythic: откроет Manticore и King Minos',
      why: tx`Нужен ${ctx.name('GRIFFIN_UPGRADE_STONE_MYTHIC') || 'Mythic Griffin Upgrade Stone'} и ${fmtCoins(1_000_000)} у Kat. Мобы станут Empyrean с лучшими шансами дропа, а перк Ancient Earth даёт Tracking за каждую нору цепочки.` });
  }
  if (!spade) {
    next.push({ priority: ritualOn ? 90 : 35, title: 'Возьми Ancestral Spade у Diana', why: 'Без лопаты норы не найти: ПКМ (Echo) показывает путь к следующей норе.' });
  } else if (spade.id === 'ANCESTRAL_SPADE' && (stats?.burrows || 0) >= 300) {
    next.push({ priority: 30, title: 'Собери Archaic Spade', why: 'Цепочка 6 нор вместо 4, сокровища богаче, и из нор начнут падать Mythos Fragment (нужны для камней Griffin).' });
  }
  if (!hasBlade && !hasSword) {
    next.push({ priority: 34, title: taming >= 40 ? tx`Daedalus Blade: при Taming ${taming} это сильное оружие` : 'Sword of Revelations — оружие на мифических мобов',
      why: taming >= 40 ? tx`Daedalus Blade даёт +4 урона за каждый уровень Taming (у тебя ${taming}) и копирует боевые статы питомца. Нужны 2 Daedalus Stick (с Minotaur) и Sword of Revelations.` : 'Урон ×1,5 по мифическим мобам и +5 Magic Find. Крафт: Hilt of Revelations (с Minos Hunter), 12 Griffin Feather, 8 Enchanted Ancient Claw.' });
  }
  if (challPieces < 4) {
    next.push({ priority: 25, title: 'Броня Challenger или Mythos на время ивента', why: 'В Hub во время ритуала статы этой брони удваиваются, а бонус Unearthed (до 8 частей с аксессуарами снаряжения) усиливает против мифических мобов.' });
  }

  // ---------- Таблицы ----------
  const ix = mythIndex(ctx.catalog);
  const pctRu = x => `${(Math.round(x * 100000) / 1000).toLocaleString('ru-RU')}%`;
  const mobRows = MYTH_MOBS.map(x => {
    const d = ix?.get(x.key);
    const ch = (d?.tiers || []).map(t => t.drops.find(y => y.id === x.main[0])?.chance).filter(Boolean);
    return [
      x.name,
      { text: RARITY_RU[x.from], tone: g >= x.from ? 'good' : 'muted' },
      num(x.weight),
      { text: nice(ctx, x.main[0]) || x.main[0], item: x.main[0] },
      ch.length ? [...new Set([Math.min(...ch), Math.max(...ch)])].map(pctRu).join(' → ') : '—',
      p(x.main[0]) ? fmtCoins(p(x.main[0])) : '—',
    ];
  });
  const griffinRows = RARITIES.map((r, i) => [
    { text: RARITY_RU[i], item: tx`GRIFFIN;${i}`, tone: i === g ? 'good' : undefined },
    PREFIX[i],
    tx`${(i + 1) * 2}: ${MYTH_MOBS.filter(x => x.from === i).map(x => x.name).join(', ')}`,
    p(tx`GRIFFIN;${i}`) ? fmtCoins(p(tx`GRIFFIN;${i}`)) : '—',
  ]);
  const upgRows = UPGRADES.map(u => [
    tx`${RARITY_RU[u.to - 1]} → ${RARITY_RU[u.to]}`,
    { text: ctx.name(u.stone) || u.stone, item: u.stone },
    u.recipe,
    tx`${fmtCoins(u.coins)}, ${u.time}`,
  ]);
  const spadeRows = SPADES.map(s => [
    { text: ctx.name(s.id) || s.id, item: s.id, tone: ctx.has(s.id) ? 'good' : undefined },
    tx`до ${s.chain} нор в цепочке`,
    s.loot,
    s.how,
  ]);

  const status = ritualOn ? (g >= 4 && spade ? 'progress' : 'start') : 'locked';
  const summary = ritualOn
    ? tx`Ивент идёт (Diana — ${dianaIs}), ещё ${left(cal.termEnd - now)}. ${g >= 0 ? tx`Твой Griffin: ${RARITY_RU[g]}` : 'Griffin нет'}${spade ? tx`, лопата ${ctx.name(spade.id)}` : ', лопаты нет'}.`
    : tx`Сейчас ивента нет: Diana не мэр и не министр${cal.mayor ? tx` (мэр ${cal.mayor.name})` : ''}.${dianaCand ? tx` На выборах у Diana ${dianaCand.pct ?? '?'}%.` : ''}`;

  // ---------- Шаблон v1: карточки на справочнике (diana-view.js). rows и text остаются для SEO и старых клиентов ----------
  const cat = ctx.catalog;
  const v1 = !!ix;
  const guest = !!m.guest;
  const noMarket = m.mode?.market === false;
  const mf = Number(ctx.analysis?.gear?.mf?.total) || 0;
  const when = ritualOn ? tx`до смены мэра ${left(cal.termEnd - now)}` : dianaCand ? tx`Diana на выборах: ${dianaCand.pct ?? '?'}%` : cal.mayor ? tx`мэр сейчас ${cal.mayor.name}` : '';
  const V = v1 ? {
    stats: dianaStatsView(ctx, { g, ritualOn, when, stats, spade, guest }),
    griffin: griffinView(ctx, { g, guest }),
    mobs: mobsView(ctx, { g, guest, mf }),
    spades: spadesView(ctx, { guest }),
    gear: gearView(ctx),
    petItems: petItemsView(ctx),
    tracking: trackingView(ctx, { g, guest }),
    stages: dianaStages(ctx, { g, guest }),
    uses: dianaUsesView(ctx),
    money: noMarket ? null : moneyView(ctx, { g: guest ? -1 : g, spade, mf }),
  } : {};
  const money = v1 && !noMarket ? dianaMoney(ctx, { g, spade, mf }) : null;
  if (ritualOn && money?.mine && g >= 0 && g < 5 && money.rows[g + 1].per100 > money.mine.per100 * 1.2) {
    next.push({ priority: 60, title: tx`Griffin ${RARITY_RU[g + 1]} поднимет доход со 100 нор до ~${fmtCoins(Math.round(money.rows[g + 1].per100))}`,
      why: tx`Сейчас с ${RARITY_RU[g]} выходит ~${fmtCoins(Math.round(money.mine.per100))} со 100 нор. Расчёт по текущим ценам, с лопатой ${nameOf(cat, money.spade.id)}.` });
  }
  const view = (sec, v) => (v ? { ...sec, view: v } : sec);
  const tileRows = v => (v?.items || []).map(t => [t.name, [t.value, (t.facts || []).map(f => tx`${f[0]}: ${f[1]}`).join('; '), t.text, t.hint].filter(Boolean).join('. ')]);
  const eventText = [
    'Мифологический ритуал (в игре Mythological Ritual) — ивент Diana: он идёт весь срок, пока у Diana этот перк (она мэр, или министр с этим перком). Ancestral Spade находит в Hub норы грифонов (Griffin Burrows), которые идут цепочкой.',
    'В каждой норе с шансом 75% сидит мифический моб, с шансом 25% лежит сокровище: монеты, Griffin Feather, с лопатами получше — Mythos Fragment. Какие мобы и насколько сильные, решает редкость Griffin: с каждой редкостью добавляются 2 новых вида, а все мобы становятся сильнее (приставки Blessed → Empyrean) и дают редкий дроп чаще.',
    'С каждого мифического моба падает Ancient Claw (100%), с крупных — ещё Enchanted Ancient Claw. Перья, когти и фрагменты идут на камни Griffin, лопаты, броню и оружие ивента.',
    ritualOn ? tx`Сейчас ивент идёт: до смены мэра ${left(cal.termEnd - now)}.` : 'Сейчас ивента нет. Календарь и выборы — на странице «События».',
  ];
  const gearList = [
    { text: 'Griffin Legendary или выше (Minos Inquisitor и Chimera)', done: g >= 4, item: 'GRIFFIN;4', hint: g >= 0 ? tx`сейчас ${RARITY_RU[g]}` : 'нет Griffin' },
    { text: 'Лопата: Ancestral → Archaic → Deific', done: !!spade, item: spade?.id || 'ANCESTRAL_SPADE', hint: spade ? ctx.name(spade.id) : 'нет лопаты' },
    { text: 'Daedalus Blade (урон растёт с Taming) или Sword of Revelations', done: hasBlade || hasSword, item: hasBlade ? 'DAEDALUS_AXE' : 'SWORD_OF_REVELATIONS', hint: hasBlade ? 'есть Daedalus Blade' : hasSword ? 'есть Sword of Revelations' : tx`Taming ${taming}` },
    { text: 'Броня Challenger / Mythos (×2 статы в Hub во время ивента)', done: challPieces >= 4, item: 'MYTHOS_LEGGINGS', hint: tx`${challPieces}/8 частей${mythosPieces ? tx`, из них Mythos ${mythosPieces}` : ''}` },
    { text: 'Crown of Greed: ×2 монет из нор и +5 Magic Find (но урон по тебе ×1,25)', done: !!crown, item: crown || 'CROWN_OF_GREED' },
    { text: 'Daedalus Notes на лопату (Reforge Erudite: +2 норы в цепочке)', done: false, item: 'DAEDALUS_NOTES' },
    { text: 'Beastmaster Crest: аксессуар, который растёт от убитых мифических мобов', done: ['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY'].some(r => ctx.has(`BEASTMASTER_CREST_${r}`)) || ctx.has('BEASTMASTER_CREST'), item: 'BEASTMASTER_CREST_LEGENDARY' },
  ];
  const tips = [
    'Цепочка: копай нору, на которую указывает Echo, и сразу следующую. Чем длиннее цепочка (лопата, Erudite), тем больше нор за раз.',
    'Minos Inquisitor и King Minos — самые ценные. Убивай их сам: бей быстро, их могут добить другие игроки.',
    'Brain Food (со Sphinx) навсегда даёт +1 Tracking, съесть можно 5 штук. Tracking поднимает шанс Sphinx, Minos Inquisitor, Manticore и King Minos.',
    taming >= 40 ? tx`У тебя Taming ${taming}: Daedalus Blade с сильным боевым питомцем бьёт очень хорошо.` : 'Daedalus Blade сильнее с высоким Taming: качай Taming, пока Diana мэр (Frenzied Growth: +25 Pet Growth).',
    stats ? tx`Твоя статистика: ${num(stats.kills)} мифических мобов, ${num(stats.burrows)} нор${stats.chains ? tx`, ${num(stats.chains)} законченных цепочек` : ''}.` : 'Статистики по ивенту в профиле пока нет.',
  ];

  return {
    summary,
    status,
    level: g >= 0 ? { label: 'Griffin', value: g + 1, max: 6 } : undefined,
    // Stranded: Mythological Ritual недоступен (вики Stranded, Mayor Events): ритуал идёт в Hub, а профиль живёт только
    // на Private Island и в Garden. Голосовать там нельзя, но многие перки мэров действуют (вики Stranded, Mayors)
    next: m.mode?.id === 'island' ? [{ title: 'На Stranded Mythological Ritual недоступен', why: 'Ритуал идёт только в Hub, а профиль Stranded живёт на Private Island и в Garden.', priority: 40 }] : sortNext(next),
    sections: [
      ...(v1 ? [{ kind: 'table', title: 'Diana в цифрах', columns: ['', ''], rows: V.stats.tiles.map(t => [t.label, String(t.text ?? t.value)]), view: V.stats }] : []),
      view({ kind: 'text', news: 'event', title: 'Что это за ивент', text: eventText }, v1 && linesView(eventText, ['Когда идёт', 'Что в норах', 'Что падает с мобов', 'Сейчас'])),
      view({ kind: 'table', news: 'griffin', title: 'Редкость Griffin → какие мобы', note: 'Уровни мобов идут шестью ступенями, ровно по редкостям Griffin. Цена Griffin — аукцион.',
        columns: ['Griffin', 'Ступень мобов', 'Видов мобов (новые)', 'Цена'], rows: griffinRows, ...(g >= 0 ? { current: g } : {}) },
        V.griffin && { ...V.griffin, note: 'Цена и срок улучшения у Kat, рецепт камня и цены из справочника. К каждому камню нужен ещё Base Griffin Upgrade Stone.' }),
      view({ kind: 'table', news: 'mobs', title: 'Мифические мобы и ценный дроп', note: 'Шанс: на младшей ступени → на старшей (Empyrean, Mythic Griffin). Magic Find повышает шансы. Вес — как часто моб выходит из норы относительно других: 1000 против 15 у King Minos и Manticore. Из нор: 75% — моб, 25% — сокровище.',
        columns: ['Моб', 'С Griffin', 'Вес', 'Редкий дроп', 'Шанс', 'Цена'], rows: mobRows },
        V.mobs && { ...V.mobs, note: 'Уровни и шансы дропа из справочника: от младшей ступени моба к старшей. «У тебя» посчитано для твоего Griffin и Magic Find. «Как часто» — доля среди мобов, которые выходят при твоём Griffin.' }),
      ...(V.money ? [{ kind: 'table', news: 'money', title: 'Заработок: что даёт редкость Griffin', columns: ['Griffin', 'Со 100 нор'], rows: tileRows(V.money), view: { ...V.money, note: 'В среднем со 100 нор по текущим ценам: 75 мобов по их весам и 25 сокровищ. Редкий дроп (Chimera, Daedalus Stick) приходит не каждый день, поэтому за короткий заход выйдет меньше.' } }] : []),
      view({ kind: 'table', news: 'spades', title: 'Лопаты', columns: ['Лопата', 'Цепочка', 'Что ещё в норах', 'Где взять'], rows: spadeRows },
        V.spades && { ...V.spades, note: 'Длина цепочки и сокровища по вики, рецепты и цены из справочника. Daedalus Notes (reforge Erudite) добавляет к цепочке ещё 2 норы.' }),
      { kind: 'table', title: 'Улучшение Griffin у Kat', note: 'Камень улучшения крафтится из Base Griffin Upgrade Stone (8 Griffin Feather, 16 Enchanted Gold Ingot, 8 Enchanted Cobblestone) и материалов ниже.',
        columns: ['Улучшение', 'Камень', 'Материалы камня', 'У Kat'], rows: upgRows, ...(g >= 0 && g < 5 ? { current: g } : {}), ...(v1 ? { view: { type: 'tiles', size: 'sm', items: upgRows.map((r, i) => ({ key: `u${i}`, icon: UPGRADES[i].stone, open: UPGRADES[i].stone, name: r[0], sub: r[3], text: r[2], ...(g === i ? { state: 'next', chip: { text: 'твой следующий шаг', tone: 'good' } } : g > i ? { state: 'done' } : {}) })) } } : {}) },
      ...(V.gear ? [{ kind: 'table', news: 'gear', title: 'Оружие, броня и вещи ивента', columns: ['Что', 'Цепочка'], rows: V.gear.items.map(t => [t.name, t.path.map(x => x.name).join(' → ')]), view: { ...V.gear, note: 'От простого к лучшему. ✓ — вещь уже есть. Нажми на вещь, чтобы открыть карточку с рецептом и ценой.' } }] : []),
      view({ kind: 'checklist', news: 'ready', title: 'Снаряжение для ивента', items: gearList }, v1 && checklistTiles(gearList, { size: 'sm' })),
      ...(V.petItems ? [{ kind: 'table', news: 'petitems', title: 'Предметы питомцев с мобов', columns: ['Предмет', 'Что даёт'], rows: tileRows(V.petItems), view: { ...V.petItems, note: 'Эффект — текстом игры. Каждый улучшается на Hephaestus Anvil, а обычные предметы питомцев усиливает Zog Anvil.' } }] : []),
      ...(V.tracking ? [{ kind: 'table', news: 'tracking', title: 'Tracking: чаще редкие мобы', columns: ['Источник', 'Сколько'], rows: tileRows(V.tracking), view: { ...V.tracking, note: 'Tracking поднимает шанс Sphinx, Minos Inquisitor, Manticore и King Minos.' } }] : []),
      ...(V.stages ? [{ kind: 'table', news: 'diana-path', title: 'Путь по этапам', columns: ['Этап', 'Вещи'], rows: V.stages.stages.filter(x => x.count).map(x => [x.key, x.items.map(i => i.name).join(', ')]), view: { ...V.stages, note: 'Всё снаряжение ивента: лопаты, оружие, броня Challenger и Mythos, Griffin. Этап вещи считается по полному пути добычи.' } }] : []),
      ...(V.uses ? [{ kind: 'table', news: 'uses', title: 'Куда идёт дроп', columns: ['Материал', 'Что из него делают'], rows: tileRows(V.uses), view: { ...V.uses, note: 'На каждый материал — что из него крафтят и сколько нужно.' } }] : []),
      view({ kind: 'text', title: 'Советы', text: tips }, v1 && linesView(tips, ['Цепочка', 'Ценные мобы', 'Tracking', 'Daedalus Blade', 'Твоя статистика'])),
    ],
  };
}

export default { id: 'diana', title: 'Diana (мифологический ритуал)', icon: 'GRIFFIN_FEATHER', group: 'events', build };
