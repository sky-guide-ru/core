// Первая вещь лестницы — на те деньги, что есть: новичку Hardened Diamond Armor крафтом (~31 тыс.), а не «накопи 2,7 млн на Strong Dragon»;
// цель побольше шаг называет словами «Дальше». Цены — порядок величин 24.12.2026
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { setCatalog, MILESTONES } from '../src/plan/index.js';
import { setCost } from '../src/plan/feasible.js';
import { makeCtx } from '../src/advisor/lib/util.js';
import { GEAR_LADDERS } from '../src/catalog/gear.js';
import { ladderRules, armorSkips, replacedSets, craftCollection } from '../src/advisor/lib/rules/gear.js';
import { dungeonRules } from '../src/advisor/lib/rules/combat.js';
import { obtainHint } from '../src/lib/npc-shop.js';
import { planView } from '../src/plan/index.js';
import { checkDone } from '../src/plan/state.js';
import { CONTROL_PROFILES } from '../src/catalog/control-profiles.js';
import { build as dungeonsGuide } from '../src/guides/dungeons.js';

const cat = JSON.parse(fs.readFileSync(new URL('./fixtures/plan-catalog.json', import.meta.url), 'utf8'));
setCatalog(cat);
const SLOTS = ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'];
const set = (id, each) => Object.fromEntries(SLOTS.map(s => [`${id}_${s}`, each]));
const PRICE = { ...set('HARDENED_DIAMOND', 114e3), ENCHANTED_DIAMOND: 1300, ...set('STRONG_DRAGON', 680e3), ...set('UNSTABLE_DRAGON', 440e3), ...set('YOUNG_DRAGON', 450e3), ...set('SUPERIOR_DRAGON', 5e6),
  ...set('WISE_DRAGON', 1.1e6), ...set('WISE_WITHER', 22e6), MAGMA_ROD: 44e3, INFERNO_ROD: 5.7e6, HELLFIRE_ROD: 34e6 };
const player = ({ cls = null, purse = 0, armor = null, mode = 'normal', skills = {}, f = 0, cata = 0, coll = null } = {}) => ({
  gameMode: mode, purse, collections: coll, skills: { combat: { name: 'Combat', level: 20 }, ...Object.fromEntries(Object.entries(skills).map(([k, level]) => [k, { name: k, level }])) }, slayers: {}, pets: [],
  dungeons: { selectedClass: cls, catacombs: { level: cata }, classes: {}, floors: Object.fromEntries(Array.from({ length: f }, (_, i) => [i + 1, 5])), masterFloors: {} },
  inv: { inventory: [], armor: armor ? SLOTS.map(s => ({ id: `${armor}_${s}`, name: armor, count: 1, lore: [] })) : [], equipment: [], wardrobeSets: [] },
});
const ctxOf = o => makeCtx(player(o), null, null, { price: id => PRICE[id] || 0, itemName: id => cat.items[id]?.name, obtain: o?.obtain });
const step = (id, o) => { let s = null; ladderRules(ctxOf(o), x => { s = x; }, { ladders: GEAR_LADDERS.ladders.filter(l => l.id === id) }); return s; };

test('первая броня: на 200 тыс. — Hardened Diamond крафтом, дальше Strong Dragon; хватает на дракона — сразу он', () => {
  const poor = step('starter-armor', { purse: 200e3 });
  assert.match(poor.title, /начни с Hardened Diamond Armor/);
  assert.equal(poor.cost, 24 * 1300);
  assert.match(poor.why, /Дальше — Strong[^(]*\(~1,76 млн\), когда хватит денег/);
  assert.match(poor.how[0], /Скрафтить: Hardened Diamond Armor/);
  assert.match(step('starter-armor', { purse: 2e6 }).title, /начни с Strong/);
  // до дракона недалеко (1,2 млн из 1,76): Hardened Diamond стоит 2% цели и копить не мешает
  assert.match(step('starter-armor', { purse: 1.2e6 }).title, /начни с Hardened Diamond/);
  // план не прячет ступень, с которой советы велят начать
  assert.ok(!armorSkips(ctxOf({ purse: 200e3 })).has('HARDENED_DIAMOND'));
});

test('первая броня: уже есть броня не хуже — цель прежняя; без рынка — Hardened Diamond сразу', () => {
  for (const s of SLOTS) { cat.items[`REVENANT_${s}`] ||= { id: `REVENANT_${s}`, name: `Revenant ${s}`, sources: [] }; Object.assign(cat.items[`REVENANT_${s}`], { category: s, labels: { stage: { from: 'early' }, role: ['melee'] }, stats: { health: 180, defense: 90 } }); }
  for (const s of SLOTS) Object.assign(cat.items[`HARDENED_DIAMOND_${s}`], { category: s, stats: { health: 0, defense: 110 } });
  assert.doesNotMatch(step('starter-armor', { purse: 200e3, armor: 'REVENANT' })?.title || '', /Hardened Diamond/);
  const iron = step('starter-armor', { mode: 'ironman' });
  assert.match(iron.title, /начни с Hardened Diamond Armor/);
  assert.match(iron.why, /Дальше — Superior Dragon Armor\.$/); // без цены: рынка нет
});

test('рецепт открывает коллекция: крафт советуют, только если она открыта или откроется, пока копишь материалы', () => {
  Object.assign(PRICE, { ASPECT_OF_THE_END: 4e5, ENCHANTED_EYE_OF_ENDER: 9700 }); // крафт — 32 Enchanted Eye of Ender и Enchanted Diamond, ~311,7 тыс.
  const how = (id, coll, purse = 1e6) => step(id, { purse, coll }).how[0].replace(/\s/g, ' ');
  assert.match(how('starter-weapon', { ENDER_PEARL: 25000 }), /^Скрафтить: Aspect of the End — Enchanted Eye of Ender ×32, Enchanted Diamond ×1, всего ~311,7 тыс\.; готовая на Auction House ~400 тыс/);
  // Ender Pearl VIII — 25 000, а на меч уходит 10 240: до рецепта 9 000 или неизвестно сколько — купить готовый, крафт не упоминать
  for (const coll of [{ ENDER_PEARL: 5000 }, { ENDER_PEARL: 16000 }, null]) assert.equal(how('starter-weapon', coll), 'Купить: Aspect of the End — ~400 тыс. на Auction House', JSON.stringify(coll));
  // Diamond V — 2 500, а на сет уходит 3 840: материалы сами откроют рецепт, и крафт вчетверо дешевле аукциона
  assert.match(how('starter-armor', { DIAMOND: 100 }), /^Скрафтить: Hardened Diamond Armor — материалы ~31,2 тыс\. \(нужна коллекция Diamond V, осталось собрать 2 400\)/);
  assert.match(how('starter-armor', { DIAMOND: 2500 }), /^Скрафтить: Hardened Diamond Armor — материалы ~31,2 тыс\.; готовая/);
  delete PRICE.ASPECT_OF_THE_END; delete PRICE.ENCHANTED_EYE_OF_ENDER;
  // сколько копать самому, чтобы открыть рецепт (dig), и сколько сырья уйдёт на вещи (raw)
  const need = (ids, coll) => craftCollection(ctxOf({ coll }), ids), diamond = SLOTS.map(s => `HARDENED_DIAMOND_${s}`);
  assert.deepEqual(need(diamond, { DIAMOND: 100 }), { ok: true, left: 2400, dig: 2400, raw: 3840 });
  assert.deepEqual(need(diamond, null), { ok: true, left: null, dig: 2500, raw: 3840 });
  assert.deepEqual(need(diamond, { DIAMOND: 9000 }), { ok: true, left: 0, dig: 0, raw: 3840 });
  assert.deepEqual(need(['ASPECT_OF_THE_END'], { ENDER_PEARL: 16000 }), { ok: true, left: 9000, dig: 9000, raw: 10240 });
  assert.deepEqual(need(['ASPECT_OF_THE_END'], { ENDER_PEARL: 5000 }), { ok: false, left: 20000, dig: 20000, raw: 10240 });
  assert.equal(need(['STRONG_DRAGON_HELMET'], null), null, 'рецепт коллекции не просит');
});

test('без рынка: сначала сет дракона, который прилетает чаще, а Superior (4% призывов) — потом', () => {
  // доли призывов — вики Ender Dragon, Spawning: Superior 4%, остальные драконы по 16%
  for (const [t, spawnChance] of [['STRONG', 0.16], ['UNSTABLE', 0.16], ['YOUNG', 0.16], ['SUPERIOR', 0.04]]) cat.nodes[`mob:${t}_ENDER_DRAGON_BOSS`] = { id: `mob:${t}_ENDER_DRAGON_BOSS`, kind: 'mob', name: t, panorama: 'combat_3', spawnChance };
  const iron = armor => step('starter-armor', { mode: 'ironman', armor });
  // из сетов ступени — тот, что добывается не только с дракона: Unstable Dragon Fragment падает и с Unstable Lost Adventurer в Catacombs
  // (вики Lost Adventurer: Drops — 4 шт., Spawning — на любом этаже), Strong Dragon Fragment — только со Strong Ender Dragon (16% призывов)
  const hd = iron('HARDENED_DIAMOND');
  assert.match(hd.title, /Hardened Diamond Armor → Unstable Dragon Armor$/);
  assert.match(hd.why, /Strong Dragon Armor — долгий дроп: на весь сет Strong Dragon Fragment ×240 [^]*16% призывов[^]*Дальше — Superior Dragon Armor\./);
  assert.match(hd.how[0], /^Добыть: Unstable Dragon Armor — скрафтить весь сет: Unstable Dragon Fragment ×240/);
  assert.match(iron('UNSTABLE_DRAGON').title, /→ Superior Dragon Armor/);
  for (const t of ['STRONG', 'UNSTABLE', 'YOUNG', 'SUPERIOR']) delete cat.nodes[`mob:${t}_ENDER_DRAGON_BOSS`];
});

test('свой сет дракона не из лестницы (Old Dragon) засчитан по статам: не «начни с Hardened Diamond», а «Old Dragon Armor → …»', () => {
  // статы частей — справочник (Hypixel resources items): Old Dragon — 450 Health и 500 Defense на сет, Hardened Diamond — 0 и 330 (вики
  // Old_Dragon_Armor, Hardened_Diamond_Armor); роль и место — как в справочнике
  const stats = {
    HARDENED_DIAMOND: [60, 120, 95, 55].map(defense => ({ defense })),
    STRONG_DRAGON: [[110, 70], [160, 120], [140, 100], [90, 60]].map(([defense, health]) => ({ defense, health, strength: 25 })),
    OLD_DRAGON: [[110, 90], [160, 150], [140, 130], [90, 80]].map(([defense, health]) => ({ defense, health })),
  };
  // доли призывов — как в тесте выше (вики Ender Dragon): без них Ironman и без брони не начинает с Hardened Diamond
  for (const [t, spawnChance] of [['STRONG', 0.16], ['UNSTABLE', 0.16], ['YOUNG', 0.16], ['SUPERIOR', 0.04]]) cat.nodes[`mob:${t}_ENDER_DRAGON_BOSS`] = { id: `mob:${t}_ENDER_DRAGON_BOSS`, kind: 'mob', name: t, panorama: 'combat_3', spawnChance };
  const saved = [];
  for (const [s, list] of Object.entries(stats)) SLOTS.forEach((sl, k) => {
    const it = cat.items[`${s}_${sl}`];
    saved.push([it, { category: it.category, stats: it.stats, labels: it.labels }]);
    Object.assign(it, { category: sl, stats: list[k], labels: { ...it.labels, role: ['tank'] } });
  });
  try {
    assert.match(step('starter-armor', { mode: 'ironman', f: 1, cata: 5 }).title, /начни с Hardened Diamond Armor$/); // брони нет — как было
    // Ironman без класса на F1 (Old Dragon нет в ступени Strong / Unstable / Young, но по Health и Defense он не слабее): ступень дракона
    // взята, дальше — Superior Dragon; Hardened Diamond (0 Health) — шаг назад
    const iron = step('starter-armor', { mode: 'ironman', armor: 'OLD_DRAGON', f: 1, cata: 5 });
    assert.doesNotMatch(iron?.title || '', /Hardened Diamond/);
    assert.match(iron.title, /: Old Dragon Armor → Superior Dragon Armor$/);
    assert.ok(armorSkips(ctxOf({ mode: 'ironman', armor: 'OLD_DRAGON', f: 1, cata: 5 })).has('HARDENED_DIAMOND'), '«Путь» не зовёт в Hardened Diamond');
    // лучник: Old Dragon засчитан за первую ступень, дальше — сет класса; «начни с» не пишем — броня есть
    const archer = step('starter-armor', { mode: 'ironman', cls: 'archer', armor: 'OLD_DRAGON', f: 1, cata: 5 });
    assert.match(archer.title, /: Old Dragon Armor → Unstable Dragon Armor$/);
    // с рынком цель та же, что была («начни с Superior Dragon Armor»), но шаг называет свой сет; продать его не зовёт — сет не из лестницы
    const rich = step('starter-armor', { purse: 30e6, armor: 'OLD_DRAGON', f: 1, cata: 5 });
    assert.match(rich.title, /: Old Dragon Armor → Superior Dragon Armor$/);
    assert.ok(!rich.how.some(h => /можно продать/.test(h)), rich.how.join(' | '));
    // берсерку дальше — сет класса, и «Путь» его не закрывает: Old Dragon засчитан у класса только за Hardened Diamond, как в совете.
    // Без класса та же цель — ступень сетов дракона, она взята
    const bers = { cls: 'berserk', purse: 30e6, armor: 'OLD_DRAGON', f: 1, cata: 5 }, strong = 'item:STRONG_DRAGON_HELMET';
    assert.match(step('starter-armor', bers).title, /: Old Dragon Armor → Strong Dragon Armor$/);
    assert.equal(checkDone(ctxOf(bers), MILESTONES[strong].check, strong), false, '«Путь»: Strong Dragon берсерку ещё не взят');
    assert.equal(checkDone(ctxOf({ ...bers, cls: null }), MILESTONES[strong].check, strong), true, 'без класса ступень сетов дракона взята');
  } finally {
    for (const [it, was] of saved) Object.assign(it, was);
    for (const t of ['STRONG', 'UNSTABLE', 'YOUNG', 'SUPERIOR']) delete cat.nodes[`mob:${t}_ENDER_DRAGON_BOSS`];
  }
});

test('маг после F7 и рыбак: сначала то, на что хватает, а дорогая цель — «дальше»', () => {
  const mage = step('dungeon-armor', { cls: 'mage', f: 7, cata: 28, purse: 38e6 });
  assert.match(mage.title, /начни с Wise Dragon Armor/);
  assert.match(mage.why, /Дальше — Storm's Armor \(~88 млн\), когда хватит денег/);
  const rod = step('fishing-lava-rod', { purse: 3e6, skills: { fishing: 30, combat: 30 } });
  assert.match(rod.title, /начни с Magma Rod/);
  assert.match(rod.why, /Дальше — Inferno Rod \(~5,7 млн\)/);
});

test('ступень из нескольких равных сетов: шаг называет сет, к которому относится цена, — самый дешёвый из тех, что уже можно надеть', () => {
  const dragon = step('starter-armor', { purse: 2e6 });
  assert.match(dragon.how[0], /^Купить: Unstable Dragon Armor — ~1,76 млн/);
  assert.deepEqual(dragon.items, SLOTS.map(s => `UNSTABLE_DRAGON_${s}`));
  // у класса сет свой: берсерку Strong Dragon, хоть он и дороже
  assert.match(step('starter-armor', { cls: 'berserk', purse: 3e6 }).how[0], /^Купить: Strong Dragon Armor — ~2,72 млн/);
  // Young Dragon Armor ещё дешевле, но её пока не надеть: называем самый дешёвый сет из открытых
  const cheapYoung = id => (/^YOUNG_DRAGON_/.test(id) ? 100e3 : PRICE[id] || 0), items = new Map(SLOTS.map(s => [`YOUNG_DRAGON_${s}`, { requirements: [{ type: 'SKILL', skill: 'COMBAT', level: 40 }] }]));
  const buy = more => { let s = null; ladderRules(makeCtx(player({ purse: 2e6 }), null, null, { price: cheapYoung, itemName: id => cat.items[id]?.name, ...more }), x => { s = x; }, { ladders: GEAR_LADDERS.ladders.filter(l => l.id === 'starter-armor') }); return s.how[0]; };
  assert.match(buy({ items }), /^Купить: Unstable Dragon Armor — ~1,76 млн/);
  assert.match(buy(), /^Купить: Young Dragon Armor — ~400 тыс/);
});

test('цена ступени из нескольких сетов в плане — самого дешёвого, как в совете; у брони по классу — сета класса', () => {
  const goal = id => MILESTONES[`item:${id}_HELMET`], price = id => PRICE[id] || 0;
  const cost = (id, cls = null, m = {}) => setCost({ owned: new Map(), m: { ...player({ cls }), ...m } }, goal(id), price);
  assert.equal(cost('STRONG_DRAGON'), 4 * 440e3);
  assert.equal(cost('STRONG_DRAGON', 'berserk'), 4 * 680e3);
  Object.assign(PRICE, set('MINERAL', 1e6), set('GLACITE', 11e3));
  // броня для добычи от класса Dungeons не зависит
  assert.equal(cost('MINERAL', 'archer'), 4 * 11e3);
});

test('без рынка: материалы — на весь сет, а не на шлем', () => {
  // рецепты подсказка читает из базы NEU
  const grid = n => Object.fromEntries(Array.from({ length: n }, (_, i) => [`${'ABC'[Math.floor(i / 3)]}${i % 3 + 1}`, 'ENCHANTED_DIAMOND:1']));
  const neu = new Map([{ id: 'ENCHANTED_DIAMOND', name: 'Enchanted Diamond' }, ...Object.entries({ HELMET: 5, CHESTPLATE: 8, LEGGINGS: 7, BOOTS: 4 })
    .map(([slot, n]) => ({ id: `HARDENED_DIAMOND_${slot}`, name: `Hardened Diamond ${slot}`, crafttext: 'Requires: Diamond V', recipe: grid(n) }))].map(x => [x.id, x]));
  const obtain = ids => obtainHint(neu, ids, { gameMode: 'ironman', cat }), hint = ids => obtain(ids).text;
  assert.match(hint(SLOTS.map(s => `HARDENED_DIAMOND_${s}`)), /^скрафтить весь сет: Enchanted Diamond ×24/);
  assert.match(hint('HARDENED_DIAMOND_HELMET'), /^скрафтить: Enchanted Diamond ×5/);
  assert.ok(step('starter-armor', { mode: 'ironman', obtain }).how.some(x => /скрафтить весь сет: Enchanted Diamond ×24/.test(x)));
});

test('в броню, которую вот-вот сменят, не вкладываемся: на следующую хватает или не хватает меньше пятой части', () => {
  Object.assign(PRICE, set('SHADOW_ASSASSIN', 2.2e6));
  const old = purse => replacedSets(ctxOf({ cls: 'berserk', f: 5, cata: 20, purse, armor: 'STRONG_DRAGON' })).has('STRONG_DRAGON');
  assert.deepEqual([20e6, 7.5e6, 3e6].map(old), [true, true, false]);
  for (const s of SLOTS) delete PRICE[`SHADOW_ASSASSIN_${s}`];
});

test('готовый сет по карману, но крафт дешевле: шаг называет обе цены', () => {
  const armor = purse => step('dungeon-armor', { cls: 'berserk', f: 7, cata: 27, purse }).how[0];
  const parts = { GIANT_FRAGMENT_DIAMOND: 100e3, WITHER_HELMET: 11.7e6, WITHER_CHESTPLATE: 11.7e6, WITHER_LEGGINGS: 11.7e6, WITHER_BOOTS: 11.7e6 };
  Object.assign(PRICE, set('POWER_WITHER', 14e6), parts);
  assert.match(armor(60e6), /^Купить: Necron's Armor — ~56 млн на Auction House или скрафтить: материалы ~50 млн/);
  assert.match(armor(52e6), /^Скрафтить: Necron's Armor.*~50 млн/);
  for (const id of [...Object.keys(parts), ...SLOTS.map(s => `POWER_WITHER_${s}`)]) delete PRICE[id];
});

test('«Качай Catacombs до 30»: M4 открывает не один уровень — нужна победа на M3', () => {
  const cata = mf => { let s = null; const c = ctxOf({ cls: 'berserk', f: 7, cata: 28 }); c.m.dungeons.masterFloors = mf; dungeonRules(c, x => { if (x.id === 'dungeon-cata') s = x; }); return s; };
  const early = cata({}), ready = cata({ 1: 3, 2: 3, 3: 1 });
  assert.match(early.title, /до 30: нужно для M4$/);
  assert.match(early.why, /для M4 нужны и уровень 30, и победа на M3/);
  assert.match(ready.title, /до 30: откроет M4$/);
  assert.ok(ready.priority > early.priority);
});

test('«Путь»: броня по карману — до следующего этажа, а причина — только про то, что ещё впереди', () => {
  const route = ({ cls, f, cata, purse, combat }) => {
    const m = CONTROL_PROFILES.find(x => x.id === 'early').member();
    m.dungeons = { ...m.dungeons, selectedClass: cls, floors: Object.fromEntries(Array.from({ length: f + 1 }, (_, i) => [i, 5])), masterFloors: {}, catacombs: { ...m.dungeons?.catacombs, level: cata } };
    m.skills = { ...m.skills, combat: { ...m.skills?.combat, name: 'Combat', level: combat } };
    m.inv = { ...m.inv, inventory: [], armor: [], wardrobeSets: [] }; m.purse = purse; m.bank = 0; m.personalBank = 0; if (m.banking) m.banking.balance = 0;
    return planView(makeCtx(m, null, null, { price: id => PRICE[id] || 0, itemName: id => cat.items[id]?.name }), { focus: 'combat', max: 60 }).now;
  };
  Object.assign(PRICE, set('OLD_DRAGON', 43e4), { ASPECT_OF_THE_END: 4e5 });
  const tank = route({ cls: 'tank', f: 2, cata: 10, purse: 3e6, combat: 17 }), at = re => tank.findIndex(x => re.test(x.id));
  assert.ok(at(/OLD_DRAGON/) >= 0 && at(/OLD_DRAGON/) < at(/^floor:F3$/), tank.map(x => x.id).join(' '));
  assert.equal(at(/ASPECT_OF_THE_END/), -1, 'деньги — на броню и оружие класса');
  // «пройти Entrance» — не причина для того, кто его прошёл
  const why = o => route(o).find(x => /HARDENED_DIAMOND/.test(x.id))?.why?.[0]?.why || '';
  assert.match(why({ cls: 'berserk', f: -1, cata: 0, purse: 1e5, combat: 8 }), /пройти Entrance/);
  const later = why({ cls: 'berserk', f: 1, cata: 6, purse: 1e5, combat: 16 });
  assert.ok(later && !/Entrance|следующий тир/.test(later), later);
});
