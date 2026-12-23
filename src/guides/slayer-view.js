// «Шаблон гайда v1» для гайдов Slayer: карточки вместо таблиц. Данные о вещах и дропе — из справочника
// (catalog-kit.js), механика тиров — из combat/data.js. Без справочника — только то, что можно собрать без него.
import { tx } from '../../i18n/msg.js';
import { num, fmtCoins, plural, nice } from './combat/util.js';
import { spawnedMobs, tierDrops, dropsView, levelUnlocks, dropUses, stagesView, hereByLevel, branchesOf, nameOf, card, noMarket, dropUsesBy, stageOf, STAGES, STAGE_RU, chainsView } from './catalog-kit.js';

// как называется слеер в требованиях рецептов («Requires: Zombie Slayer 5»)
export const REQ_LABEL = { zombie: 'Zombie', spider: 'Spider', wolf: 'Wolf', enderman: 'Enderman', blaze: 'Blaze', vampire: 'Vampire' };
// «ты здесь» по уровню слеера — те же пороги, что в вики
const HERE_STEPS = [2, 4, 6, 7];
const BRANCH_RU = { combat: 'Combat', dungeons: 'Dungeons', slayer: 'Slayers', mining: 'Mining', farming: 'Farming', fishing: 'Fishing', foraging: 'Foraging', hunting: 'Hunting', rift: 'Rift', misc: 'Разное' };
const GEAR_KINDS = new Set(['weapon', 'armor', 'accessory', 'equipment', 'pet']);

/** «В цифрах»: кольцо уровня, лучший тир, победы, сколько боссов до уровня */
export function statsView({ info, lvl, maxLvl, xp, xpNext, prevXp, top, kills, bosses, farm, cost, vamp }) {
  const total = Object.values(kills || {}).reduce((a, b) => a + b, 0);
  const progress = xpNext > prevXp ? Math.max(0, Math.min(1, (xp - prevXp) / (xpNext - prevXp))) : 0;
  return {
    type: 'stats', label: tx`${info.ru}-слеер`,
    level: { value: lvl, max: maxLvl, progress },
    facts: [[tx`Опыт`, xpNext ? tx`${num(xp)} / ${num(xpNext)}` : num(xp)]],
    rods: [],
    tiles: [
      { key: 'top', icon: info.icon, label: tx`лучший тир`, text: top ? tx`T${top}` : '—', sub: tx`побед всего: ${num(total)}` },
      ...(lvl < maxLvl && bosses ? [{ key: 'left', label: tx`до уровня ${lvl + 1}`, text: tx`~${num(bosses)}`, sub: tx`${plural(bosses, 'босс', 'босса', 'боссов')} T${farm}${cost ? tx` · квесты ~${vamp ? tx`${num(cost)} Motes` : fmtCoins(cost)}` : ''}` }] : []),
    ],
  };
}

/** Тиры босса карточками: HP, механика, цена квеста, опыт, требование, твои победы */
export function tiersView({ info, key, costs, bossXp, kills, top, needs, combat = 0, lvl, vamp, hpOf }) {
  return {
    type: 'tiles', size: 'sm',
    items: info.tiers.map((t, i) => {
      const T = i + 1, k = kills?.[T] || 0, nd = needs ? needs(T) : { combat: 0, slayer: 0 }, need = nd.slayer;
      const locked = (need && lvl < need) || (nd.combat && combat < nd.combat) || T > top + 1;
      return {
        key: `t${T}`, name: tx`T${T}`, icon: info.icon,
        chip: k ? { text: tx`побед ${num(k)}`, tone: 'good' } : T === top + 1 && !locked ? { text: 'следующий', tone: 'warn' } : locked ? { text: 'закрыт', tone: 'muted' } : null,
        state: k ? 'done' : T === top + 1 && !locked ? 'next' : locked ? 'off' : undefined,
        sub: t.mech,
        facts: [[tx`HP`, hpOf(i)], [tx`Квест`, vamp ? tx`${num(costs[i])} Motes` : fmtCoins(costs[i])], [tx`Опыт`, String(bossXp[i])], ...(nd.combat || need ? [[tx`Нужно`, [nd.combat ? tx`Combat ${nd.combat}` : '', need ? tx`${info.ru}-слеер ${need}` : ''].filter(Boolean).join(', ')]] : [])],
      };
    }),
  };
}

/** Что открывают уровни: рецепты и вещи, которые можно носить с этого уровня */
export function levelsView(ctx, { key, lvl, maxLvl, xpTable, fallback }) {
  const cat = ctx.catalog;
  const un = cat ? levelUnlocks(cat, { node: `slayer:${key}`, label: REQ_LABEL[key], fallback }) : Object.fromEntries(Object.entries(fallback).map(([L, ids]) => [L, { recipes: ids, wear: [] }]));
  const nm = id => (cat ? nameOf(cat, id) : nice(ctx, id));
  const items = [];
  for (let L = 1; L <= maxLvl; L++) {
    const u = un[L] || { recipes: [], wear: [] };
    const got = L <= lvl;
    const facts = [];
    if (u.recipes.length) facts.push([tx`Рецепты`, u.recipes.map(nm).join(', ')]);
    if (u.wear.length) facts.push([tx`Носить`, u.wear.map(nm).join(', ')]);
    items.push({
      key: `l${L}`, name: tx`Уровень ${L}`, state: got ? 'done' : L === lvl + 1 ? 'next' : undefined,
      chip: got ? { text: '✓', tone: 'good' } : L === lvl + 1 ? { text: 'следующий', tone: 'warn' } : null,
      value: xpTable[L - 1] != null ? tx`${num(xpTable[L - 1])} опыта` : null,
      facts: facts.length ? facts : [[tx`Открывает`, 'постоянные статы']],
      items: [...u.recipes, ...u.wear].filter(id => !cat || GEAR_KINDS.has(card(cat, id)?.kind) || card(cat, id)).slice(0, 8),
    });
  }
  return { view: { type: 'tiles', items, size: 'sm' }, unlocks: un };
}

/** Дроп босса всех тиров одной таблицей: с какого тира, шанс, цена, RNG Meter */
export function bossDrops(ctx, key, rng, lvl = 0) {
  const cat = ctx.catalog;
  if (!cat) return null;
  const mobs = spawnedMobs(cat, `slayer_boss:${key}:`);
  if (!mobs.length) return null;
  const rows = tierDrops(cat, mobs);
  const top = mobs[mobs.length - 1].mob;
  // «Zombie Slayer 7» — дроп падает только с этого уровня; у вошедшего игрока ✓ или ✕
  const reqOk = ctx.m?.guest ? null : r => { const n = Number(new RegExp(`${REQ_LABEL[key]} Slayer (\\d+)`).exec(r)?.[1]); return Number.isFinite(n) ? lvl >= n : undefined; };
  // «… Slayer 1» есть у каждого, кто вообще дошёл до T2: такое требование — шум
  for (const r of rows) if (/ Slayer 1$/.test(r.req || '')) r.req = null;
  return { mobs, rows, view: { ...dropsView(ctx, rows, { rng, mobLink: top, reqOk }), slayer: true, ...(key === 'vampire' ? { noMf: true } : {}) } };
}

/** Путь по этапам: вещи этого слеера (за уровни, из дропа и из его материалов) от Начала до Endgame */
/** Дропы, которые есть только у босса: без гемов и без вещей, что крафтят из обычных ресурсов (Enchanted Blaze Powder, Blaze Rod), — иначе в путь слеера попадают чужие вещи вроде Fire Talisman */
export function ownDrops(cat, ids) {
  const dropped = new Set(ids);
  const srcOf = id => (card(cat, id)?.sources || []).map(k => cat.sources?.[k]).filter(Boolean);
  return ids.filter(id => card(cat, id)?.kind !== 'gemstone' && !srcOf(id).some(x => x.kind === 'craft' && !(x.inputs || []).every(n => dropped.has(n.id))));
}

export function slayerStages(ctx, { key, lvl, unlocks, dropIds }) {
  const cat = ctx.catalog;
  if (!cat) return null;
  const ids = new Set(Object.values(unlocks).flatMap(u => [...u.recipes, ...u.wear]));
  const own = ownDrops(cat, dropIds);
  for (const id of own) ids.add(id);
  for (const u of dropUses(cat, own)) ids.add(u.id);
  const here = lvl > 0 ? hereByLevel(lvl, HERE_STEPS) : null;
  return stagesView(ctx, [...ids], { here, hereLabel: here ? tx`${REQ_LABEL[key]} Slayer ${lvl}` : '' });
}

/** Куда идёт дроп в другие ветки: снаряжение Dungeons, Combat и т. д. из материалов босса */
export function crossView(ctx, { dropIds }) {
  const cat = ctx.catalog;
  if (!cat) return null;
  const byBranch = new Map();
  for (const u of dropUses(cat, ownDrops(cat, dropIds))) {
    for (const b of branchesOf(cat, u.id)) if (b !== 'slayer' && b !== 'combat') (byBranch.get(b) || byBranch.set(b, []).get(b)).push(u);
  }
  if (!byBranch.size) return null;
  const items = [...byBranch].sort((a, b) => b[1].length - a[1].length).map(([b, list]) => ({
    key: b, name: BRANCH_RU[b] || b, chip: { text: tx`${list.length} ${plural(list.length, 'вещь', 'вещи', 'вещей')}`, tone: 'muted' },
    text: list.slice(0, 6).map(u => tx`${nameOf(cat, u.id)} ← ${nameOf(cat, u.via)}`).join('; '),
    items: list.slice(0, 8).map(u => u.id),
  }));
  return { type: 'tiles', items };
}

/** Питомцы карточками: кто, для чего, что даёт, где взять и что с ним у игрока (из petLadderSection) */
export function petsView(sec) {
  const items = (sec?.groups || []).flatMap(g => g.items.map(p => {
    const st = p.status?.text ?? String(p.status || '');
    const tone = p.status?.tone || 'muted';
    return {
      open: p.id, key: p.id, icon: p.id, name: p.name, sub: tx`${p.tier} · ${p.stage} · ${g.use}`,
      chip: st ? { text: st, tone } : null,
      state: tone === 'good' ? 'done' : p.next ? 'next' : undefined,
      text: p.why || '', // без правки регистра: строка переводится по словарю целиком
      facts: [[tx`Где взять`, p.how], ...(p.odds ? [[tx`Шанс`, p.odds]] : []), ...(p.price ? [[tx`Аукцион`, tx`от ${fmtCoins(p.price)}`]] : [])],
    };
  }));
  return items.length ? { type: 'tiles', items } : null;
}

const cellText = c => (c && typeof c === 'object' ? c.text : c) || '';
/** «Что надеть»: карточка на тир — оценка, броня, оружие, питомец и что подтянуть (из строк wearRows) */
export function wearView(rows, farmTier, more = []) {
  const items = rows.map(([tier, verdict, armor, weapon, pet, need], i) => {
    const facts = [[tx`Броня`, armor], [tx`Оружие`, weapon], [tx`Питомец`, pet], [tx`Подтянуть`, need]].map(([k, v]) => [k, cellText(v)]).filter(([, v]) => v && v !== '—');
    const tone = verdict?.tone || 'muted';
    return {
      key: `w${i}`, name: cellText(tier), icon: weapon?.item || undefined,
      chip: { text: cellText(verdict), tone },
      state: i + 1 === farmTier ? 'next' : tone === 'good' ? 'done' : tone === 'bad' ? 'off' : undefined,
      ...(facts.length ? { facts } : tone === 'good' ? { hint: tx`Победы уже есть: подбирать набор не нужно` } : {}),
      ...(more[i]?.parts?.length ? { more: { label: tx`Набор по частям`, note: more[i].note, parts: more[i].parts } } : {}),
    };
  });
  return { type: 'tiles', size: 'sm', items };
}

/** «Где и как»: три карточки вместо абзацев */
export function whereView({ info, vamp }) {
  return {
    type: 'tiles', items: [
      { key: 'where', name: tx`Где`, text: info.where },
      { key: 'unlock', name: tx`Как открыть`, text: info.unlock },
      { key: 'quest', name: tx`Квест`, icon: vamp ? undefined : 'AATROX_BATPHONE', text: vamp ? tx`Квесты оплачиваются Motes (валюта Rift).` : tx`Берётся у Maddox the Slayer в Hub или по Maddox Batphone (открывается Wolf Slayer 3).` },
    ],
  };
}

// Общий совет на босса: цепочки вещей «от простого к лучшему» вместо текста. path — [id, название]; этап и «есть» — из справочника и профиля
const GEAR_TIPS = {
  zombie: [
    { name: 'Броня', path: [['REVENANT_CHESTPLATE', 'Revenant Armor'], ['REAPER_CHESTPLATE', 'Reaper Armor'], ['WARDEN_HELMET', 'Warden Helmet']], hint: 'Вместо них подойдёт любая сильная броня ближнего боя: Crimson, Necron.' },
    { name: 'Оружие', path: [['REAPER_SWORD', 'Reaper Falchion'], ['REAPER_SCYTHE', 'Reaper Scythe'], ['AXE_OF_THE_SHREDDED', 'Halberd of the Shredded']], hint: 'Hyperion и Livid Dagger тоже подходят.' },
    { name: 'Зачарование', ord: true, path: [['SMITE;6', 'Smite VI'], ['SMITE;7', 'Smite VII']], hint: 'Большой бонус к урону по нежити. Книга Smite VI падает с самого босса.' },
    { name: 'Питомец', ord: true, path: [['TIGER;4', 'Tiger'], ['ENDER_DRAGON;4', 'Ender Dragon'], ['GOLDEN_DRAGON;4', 'Golden Dragon']], hint: 'Подробнее — в блоке «Питомцы для слееров» выше.' },
  ],
  spider: [
    { name: 'Броня', path: [['TARANTULA_CHESTPLATE', 'Tarantula Armor'], ['PRIMORDIAL_CHESTPLATE', 'Primordial Armor']], hint: 'Tarantula Armor открывается на 4 уровне, Primordial Armor — на 7.' },
    { name: 'Оружие', path: [['RECLUSE_FANG', 'Recluse Fang'], ['SCORPION_FOIL', 'Scorpion Foil'], ['STING', 'Sting']], hint: 'Лучникам: Spider Shortbow, потом Mosquito Shortbow.' },
    { name: 'Зачарование', ord: true, path: [['BANE_OF_ARTHROPODS;6', 'Bane of Arthropods VI'], ['BANE_OF_ARTHROPODS;7', 'Bane of Arthropods VII']], hint: 'Бонус к урону по паукам. Книга Bane of Arthropods VI падает с самого босса.' },
    { name: 'Питомец', ord: true, path: [['TIGER;4', 'Tiger'], ['ENDER_DRAGON;4', 'Ender Dragon'], ['GOLDEN_DRAGON;4', 'Golden Dragon']], hint: 'Подробнее — в блоке «Питомцы для слееров» выше.' },
  ],
  wolf: [
    { name: 'Броня', path: [['HELMET_OF_THE_PACK', 'Armor of the Pack'], ['MASTIFF_CHESTPLATE', 'Mastiff Armor'], ['WOLFHOUND_CHESTPLATE', 'Wolfhound Armor']], hint: 'С 0.28 Armor of the Pack — младшая версия Mastiff (уровень 3), Mastiff — уровень 5, Wolfhound — уровень 7. Босс бьёт истинным уроном: важны Health и True Defense.' },
    { name: 'Оружие', path: [['EDIBLE_MACE', 'Edible Mace'], ['SHAMAN_SWORD', 'Shaman Sword'], ['POOCH_SWORD', 'Pooch Sword']], hint: 'Edible Mace — уровень 2, Shaman Sword — 4, Pooch Sword — 6. Все три бьют по Bloodfrenzy босса. Подойдёт и любой сильный меч ближнего боя, например Hyperion.' },
    { name: 'Питомец', ord: true, path: [['TIGER;4', 'Tiger'], ['ENDER_DRAGON;4', 'Ender Dragon'], ['GOLDEN_DRAGON;4', 'Golden Dragon']], hint: 'Подробнее — в блоке «Питомцы для слееров» выше.' },
  ],
  enderman: [
    { name: 'Броня', path: [['FINAL_DESTINATION_CHESTPLATE', 'Final Destination Armor']], hint: 'Открывается на 3 уровне и становится сильнее с каждым убитым эндерменом.' },
    { name: 'Оружие', path: [['VOIDEDGE_KATANA', 'Voidedge Katana'], ['VORPAL_KATANA', 'Vorpal Katana'], ['ATOMSPLIT_KATANA', 'Atomsplit Katana']], hint: 'Щит босса ломается числом ударов, а не уроном: быстрее всего его сбивают Atomsplit Katana и Terminator.' },
    { name: 'Питомец', ord: true, path: [['ENDER_DRAGON;4', 'Ender Dragon'], ['GOLDEN_DRAGON;4', 'Golden Dragon']], hint: 'Подробнее — в блоке «Питомцы для слееров» выше.' },
  ],
  blaze: [
    { name: 'Кинжал Ashen и Auric', path: [['FIREDUST_DAGGER', 'Firedust Dagger'], ['BURSTFIRE_DAGGER', 'Kindlebane Dagger'], ['HEARTFIRE_DAGGER', 'Pyrochaos Dagger']], hint: 'Босса бьют только кинжалы этого слеера. Нужны оба кинжала: щит требует то один, то другой.' },
    { name: 'Кинжал Spirit и Crystal', path: [['MAWDUST_DAGGER', 'Twilight Dagger'], ['BURSTMAW_DAGGER', 'Mawdredge Dagger'], ['HEARTMAW_DAGGER', 'Deathripper Dagger']], hint: 'Против щита переключай аттюнмент кинжала правой кнопкой, чтобы цвет совпал.' },
    { name: 'Броня', path: [['CRIMSON_CHESTPLATE', 'Crimson Armor']], hint: 'Dominus у Crimson Armor бьёт сквозь Hellion Shield (Crimson Swipes), а способности и магия режутся на 99%: Aurora и маг-сеты здесь не нужны. Тир Kuudra — любой, что надет по ношению; на старте хватит любой сильной брони ближнего боя.' },
    { name: 'Питомец', ord: true, path: [['DROPLET_WISP;1', 'Droplet Wisp'], ['FROST_WISP;2', 'Frost Wisp'], ['GLACIAL_WISP;3', 'Glacial Wisp'], ['SUBZERO_WISP;4', 'Subzero Wisp']], hint: 'Wisp лечит у огненных столбов и защищает от Blaze. Каждый следующий — улучшение прошлого.' },
  ],
  vampire: [
    { name: 'Оружие', path: [['SILVER_LACED_KARAMBIT', 'Silver-Laced Karambit'], ['SILVERTWIST_KARAMBIT', 'Silver-Twist Karambit']], hint: 'В Rift своё снаряжение: решают Hearts и Rift-статы, а не броня основного мира.' },
    { name: 'Добивание', path: [['STEAK_STAKE', 'Steak Stake'], ['SHARP_STEAK_STAKE', "Super Sharp 'n Stabby Steak Stake"]], hint: 'Колом добивают босса, когда у него осталось мало здоровья.' },
    { name: 'Броня', path: [['ANTI_BITE_SCARF', 'Anti-Bite Scarf'], ['LEGGINGS_OF_THE_COVEN', 'Leggings of the Coven'], ['LIVELY_SEPULTURE_CHESTPLATE', 'Lively Sepulture Chestplate']], hint: 'Все три вещи открывают уровни этого слеера.' },
  ],
};
/** «Снаряжение»: общий совет на босса цепочками вещей (Броня / Оружие / Зачарование / Питомец) вместо списка строк */
export function gearTipsView(ctx, key, lines) {
  const tips = GEAR_TIPS[key];
  const note = key === 'vampire' ? 'Что берут на этого босса: сверху вниз от простого к лучшему. ✓ — вещь уже есть у тебя.' : 'Что обычно берут на этого босса: сверху вниз от простого к лучшему. Что подходит из твоих вещей — в блоке «Что надеть» выше.';
  if (tips) return chainsView(ctx, tips, note);
  return { type: 'tiles', size: 'sm', items: lines.map((line, i) => ({ key: `g${i}`, name: tx`Совет ${i + 1}`, text: line })), note };
}

/** Куда идёт дроп: карточка на материал босса — что из него делают, сколько нужно, для какой ветки и этапа */
export function dropUsesView(ctx, { rows }) {
  const cat = ctx.catalog;
  if (!cat) return null;
  const byId = new Map(rows.map(r => [r.id, r]));
  const dropped = new Set(rows.map(r => r.id));
  const srcOf = id => (card(cat, id)?.sources || []).map(k => cat.sources?.[k]).filter(Boolean);
  // не материал босса: гемы и то, что крафтят из обычных ресурсов (Enchanted Blaze Powder) — их добывают и без слеера
  const own = id => card(cat, id)?.kind !== 'gemstone' && !srcOf(id).some(x => x.kind === 'craft' && !(x.inputs || []).every(n => dropped.has(n.id)));
  const items = dropUsesBy(cat, rows.filter(r => own(r.id)).map(r => r.id)).map(({ id, uses: all }) => {
    const seen = new Set();
    const uses = all.filter(u => { const n = nameOf(cat, u.id); if (seen.has(n)) return false; seen.add(n); return true; });
    const d = byId.get(id);
    // сначала ранние вещи, потом поздние: так видно, когда материал пригодится
    const list = uses.map(u => ({ ...u, st: stageOf(cat, u.id), br: branchesOf(cat, u.id) }))
      .sort((a, b) => STAGES.indexOf(a.st) - STAGES.indexOf(b.st) || nameOf(cat, a.id).localeCompare(nameOf(cat, b.id)));
    const where = [...new Set(list.flatMap(u => u.br).filter(b => b !== 'slayer'))].map(b => BRANCH_RU[b] || b);
    return {
      open: id, key: id, icon: id, name: nameOf(cat, id),
      sub: [d?.chance != null && d.chance < 1 ? tx`шанс ${String(+(d.chance * 100).toFixed(2)).replace('.', ',')}%` : d?.chance >= 1 ? tx`падает всегда` : '', d?.from > 1 ? tx`с T${d.from}` : ''].filter(Boolean).join(' · '),
      chip: { text: tx`${list.length} ${plural(list.length, 'вещь', 'вещи', 'вещей')}`, tone: 'muted' },
      facts: list.slice(0, 8).map(u => [nameOf(cat, u.id), [tx`нужно ${num(u.count)}`, u.through ? tx`через ${nameOf(cat, u.through)}` : '', STAGE_RU[u.st] || ''].filter(Boolean).join(' · ')]),
      hint: [where.length ? tx`Пригодится в: ${where.join(', ')}` : '', list.length > 8 ? tx`и ещё ${list.length - 8}` : ''].filter(Boolean).join(' · '),
      items: list.slice(0, 8).map(u => u.id),
    };
  });
  return items.length ? { type: 'tiles', items } : null;
}

const avgCount = d => { const r = (d.extra || []).map(x => /Drop Count: x(\d+)-(\d+)/.exec(x)).find(Boolean); return r ? (Number(r[1]) + Number(r[2])) / 2 : d.count || 1; };
const pctText = ch => tx`${String(+(ch * 100).toFixed(2)).replace('.', ',')}%`;
/**
 * «Деньги»: средний доход с одного босса верхнего тира по живым ценам (шанс × количество × цена),
 * минус квест, и вещи, которые дают основную часть. Без рынка (Ironman и т. п.) — null.
 */
/** Дроп одного тира босса (а не верхнего): для расчёта денег под тир, который игрок фармит */
export const tierDropRows = (ctx, mobs, tier) => tierDrops(ctx.catalog, mobs.filter(x => x.tier === tier));
// Magic Find работает только на дроп с шансом ниже 5%
const withMf = (ch, mf) => Math.min(1, ch < 0.05 ? ch * (1 + mf / 100) : ch);
const tierIncome = (ctx, rows, tier, mf) => rows.filter(d => d.chance != null && d.top === tier).map(d => {
  const price = ctx.price(d.id) || 0, n = avgCount(d), chance = withMf(d.chance, mf);
  return { d, price, n, chance, ev: price * n * chance };
}).filter(x => x.ev > 0).sort((a, b) => b.ev - a.ev);

export function moneyView(ctx, { rows, tier, questCost, mf = 0, mine = false, compare = null }) {
  if (!ctx.catalog || noMarket(ctx)) return null;
  const list = tierIncome(ctx, rows, tier, mf);
  if (!list.length) return null;
  const total = list.reduce((a, x) => a + x.ev, 0);
  const net = total - (questCost || 0);
  const coins = v => tx`${v < 0 ? '−' : ''}${fmtCoins(Math.abs(Math.round(v)))}`;
  const other = compare ? tierIncome(ctx, compare.rows, compare.tier, mf).reduce((a, x) => a + x.ev, 0) - (compare.questCost || 0) : null;
  const items = list.slice(0, 8).map(x => ({
    open: x.d.id, key: x.d.id, icon: x.d.id, name: nameOf(ctx.catalog, x.d.id),
    sub: x.chance >= 1 ? tx`падает всегда · ~${num(Math.round(x.n))} шт.` : tx`шанс ${pctText(x.chance)}${x.n > 1 ? tx` · ${num(Math.round(x.n))} шт.` : ''}`,
    chip: { text: tx`${Math.round(x.ev / total * 100)}% дохода`, tone: x.ev / total >= 0.2 ? 'good' : 'muted' },
    value: tx`~${fmtCoins(Math.round(x.ev))} за босса`,
    bar: x.ev / list[0].ev,
    facts: [[tx`Цена`, fmtCoins(x.price)], ...(x.chance < 1 ? [[tx`Падает раз в`, tx`~${num(Math.round(1 / x.chance))} ${plural(Math.round(1 / x.chance), 'босс', 'босса', 'боссов')}`]] : [])],
  }));
  return {
    type: 'tiles', size: 'sm', items,
    head: [
      { label: mine ? tx`Твой тир: дроп с босса T${tier}` : tx`Дроп с босса T${tier}`, value: tx`~${fmtCoins(Math.round(total))}` },
      { label: tx`Квест`, value: tx`−${fmtCoins(questCost || 0)}` },
      { label: tx`В среднем чистыми`, value: coins(net), tone: net >= 0 ? 'good' : 'warn' },
      ...(other != null ? [{ label: tx`Для сравнения: T${compare.tier} чистыми`, value: coins(other), tone: other > net ? 'good' : 'muted' }] : []),
      ...(mf > 0 ? [{ label: tx`Твой Magic Find`, value: tx`+${num(Math.round(mf))}` }] : []),
    ],
  };
}

/** Секция-список шагов (Кинжалы по тирам) карточками: заголовок шага, пояснение, значки вещей */
export function stepsView(sec) {
  return { type: 'tiles', items: (sec.items || []).map((x, i) => ({ key: `s${i}`, name: x.title, icon: x.items?.[0], state: x.done ? 'done' : x.current ? 'next' : undefined, text: Array.isArray(x.text) ? x.text[0] : x.text || '', hint: Array.isArray(x.text) ? x.text.slice(1).join(' ') : '', items: x.items || [] })) };
}
