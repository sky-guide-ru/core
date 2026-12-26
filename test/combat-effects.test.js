// Бонусы боя: тексты игры (NEU, fixtures/neu-combat.json) и факты справочника → прибавки → удар и бой.
// Ожидаемые числа посчитаны вручную по вики Damage Calculation, рядом — откуда каждое.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { armorEffects, enchantEffects, petEffects, petStatParts, reforgeEffects, enchantVs, mobTypeOf } from '../src/catalog/combat-effects.js';
import { applyEffects, petStats, statSheet } from '../src/calc/stats.js';
import { enchantBonus, enchantProc } from '../src/calc/damage.js';
import { weaponTypeBonus, weaponEffects, wornGear, comboStats, fight, bestKit, buildKit, verdict, isLate, needSurvive } from '../src/calc/kit.js';
import { slayerPlan } from '../src/calc/slayer-ready.js';
import { upgradeHints } from '../src/calc/kit-detail.js';
import { makeCtx } from '../src/advisor/lib/util.js';
import { neu as loaded } from '../src/neu.js';

const NEU = JSON.parse(fs.readFileSync(new URL('./fixtures/neu-combat.json', import.meta.url)));
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} ≈ ${b}`);
const set = (id, slots = ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS']) => slots.map(s => ({ id: `${id}_${s}` }));
const names = l => l.map(e => e.name);

test('бонус оружия против своего типа мобов — из текста игры', () => {
  const vs = id => Object.fromEntries(Object.entries(weaponTypeBonus(NEU.weapons[id])).map(([k, v]) => [k, Math.round(v * 100) / 100]));
  assert.deepEqual(vs('UNDEAD_SWORD'), { undead: 1 });
  assert.deepEqual(vs('REAPER_SWORD'), { undead: 2 }, 'Reaper Falchion ×3');
  assert.deepEqual(vs('AXE_OF_THE_SHREDDED'), { undead: 2.5 }, 'Halberd of the Shredded ×3,5');
  assert.deepEqual(vs('TARANTULA_FANG'), { arthropod: 2 });
  assert.deepEqual(vs('STING'), { arthropod: 3 });
  assert.deepEqual(vs('ATOMSPLIT_KATANA'), { ender: 3 });
  assert.deepEqual(vs('HEARTFIRE_DAGGER'), { infernal: 1, wither: 0.5 }, 'Pyrochaos: ×2 по Infernal, ×1,5 по Wither');
  assert.deepEqual(vs('HEARTMAW_DAGGER'), { infernal: 2.5, skeletal: 1 }, 'Deathripper: ×3,5 и ×2');
  assert.deepEqual(vs('LIVID_DAGGER'), {});
  assert.deepEqual(vs('ASPECT_OF_THE_DRAGON'), {});
});

test('прочие свойства оружия: Soulcry, меньше урона от Endermen, всегда крит, Pack Mentality', () => {
  const katana = weaponEffects(NEU.weapons.ATOMSPLIT_KATANA);
  assert.deepEqual(katana.find(e => e.taken), { name: 'Weapon', vs: ['ender'], taken: 12 });
  // +400 Ferocity на 4 с раз в 4 с, 200 маны — 50 маны в секунду
  assert.deepEqual(katana.find(e => e.name === 'Soulcry'), { name: 'Soulcry', vs: ['ender'], stats: { ferocity: 400 }, mana: 50, use: 'Soulcry: ПКМ раз в 4 с, это 200 маны и 2 Soulflow' });
  assert.ok(weaponEffects(NEU.weapons.STING).some(e => e.stats?.crit_chance === 100));
  const pack = weaponEffects(NEU.weapons.POOCH_SWORD).find(e => e.name === 'Pack Mentality');
  assert.equal(pack.wearing, 'Bite Proof');
  assert.deepEqual(weaponEffects(NEU.weapons.LIVID_DAGGER), []);
});

test('чары: по типу босса, по Health и средняя доля молний', () => {
  assert.deepEqual(['undead', 'arthropod', 'ender', 'infernal', 'animal'].map(enchantVs), ['smite', 'bane_of_arthropods', 'ender_slayer', 'smoldering', 'butcher']);
  near(enchantBonus({ sharpness: 6, smite: 7 }, { types: ['undead'] }), 0.9);
  near(enchantBonus({ sharpness: 6, smite: 7 }, { types: ['ender'] }), 0.4);
  // чара типа работает и на луке, Sharpness — только на мече
  near(enchantBonus({ power: 7, ender_slayer: 6, sharpness: 7 }, { types: ['ender'] }, 'bow'), 1.05);
  // Giant Killer VI: 0,9% за каждый % Health сверх твоего, не больше 45%; без цели не считается
  near(enchantBonus({ giant_killer: 6 }, { hp: 1e6 }, 'melee', 2000), 0.45);
  near(enchantBonus({ giant_killer: 6 }, { hp: 2200 }, 'melee', 2000), 0.09);
  assert.equal(enchantBonus({ giant_killer: 6 }), 0);
  // Execute V: 1% за каждый % потерянного Health — в среднем за бой 50%
  near(enchantBonus({ execute: 5 }, { hp: 1e6 }), 0.5);
  near(enchantProc({ thunderlord: 6 }), 0.5 / 3);
  assert.equal(mobTypeOf('Endermen'), 'ender');
});

test('бонусы сетов: полный сет, часть сета, чужой моб, младший тир', () => {
  // Final Destination: часть бонуса действует в любом бою, часть — только против Endermen (вики, Final Destination Armor)
  const [any, ender] = armorEffects(set('FINAL_DESTINATION'));
  assert.deepEqual([any.vs, any.stats, any.pct], [undefined, { strength: 30, attack_speed: 20, speed: 10 }, { intelligence: 25 }]);
  assert.match(any.use, /крадись/);
  assert.deepEqual([ender.vs, ender.add, ender.stats], [['ender'], 100, { ferocity: 200 }]);
  assert.deepEqual(armorEffects(set('FINAL_DESTINATION').slice(0, 3)), [], 'три части — бонуса нет');
  assert.equal(armorEffects(set('REAPER', ['CHESTPLATE', 'LEGGINGS', 'BOOTS'])).find(e => e.others)?.others, 0.01, 'Reaper Armor: по остальным мобам 1% урона');
  // Primordial: бонус с двух частей, за каждую часть (раз в 3 удара +50%)
  near(armorEffects(set('PRIMORDIAL').slice(1, 3)).find(e => e.name === 'Octodexterity').add, 2 * 50 / 3, 1e-9);
  // Terror: проценты за стак — по младшему тиру (вики Terror Armor): 3 части, Hot и Burning → Hot 5,5% × 10
  const mixed = [{ id: 'HOT_TERROR_HELMET' }, { id: 'BURNING_TERROR_CHESTPLATE' }, { id: 'BURNING_TERROR_LEGGINGS' }];
  assert.deepEqual(armorEffects(mixed).map(e => [e.name, e.with, e.add]), [['Hydra Strike', 'bow', 55]]);
  // Dominus: Ferocity и взмах вторым ударом — по числу частей (Burning: 0,75 / 1,5 / 2,25 за стак, стаков 100)
  assert.deepEqual([2, 3, 4].map(n => armorEffects(set('BURNING_CRIMSON').slice(0, n))[0]).map(e => [e.stats.ferocity, e.swipe]), [[10, 75], [10, 150], [10, 225]]);
});

test('reforge: прибавка за уровень Catacombs и проценты', () => {
  const by = (reforge, cata) => reforgeEffects([{ id: 'X', reforge }], NEU.reforgestones, cata);
  assert.deepEqual(by('ancient', 40), [{ name: 'Ancient', stats: { crit_damage: 40 } }]);
  assert.deepEqual(by('withered', 24), [{ name: 'Withered', stats: { strength: 24 } }]);
  assert.deepEqual(by('renowned', 0), [{ name: 'Renowned', boost: 1 }]);
  assert.deepEqual(by('perfect', 0), [{ name: 'Perfect', pct: { defense: 2 } }]);
  assert.deepEqual(by('fabled', 0), [{ name: 'Fabled', crit: 7.5 }], 'крит сильнее на 0–15%, в среднем на 7,5%');
  assert.deepEqual(by('fierce', 40), [], 'без способности');
  assert.deepEqual(by('coldfused', 40), [], 'только с питомцем Wisp — не считаем');
});

test('питомцы: перк по числам petnums, вещь на питомце, яйцо Golden Dragon', () => {
  const pet = (type, level, o = {}) => ({ type, tier: 'LEGENDARY', level, ...o });
  const dragon = petEffects(pet('ENDER_DRAGON', 100), NEU.petnums);
  assert.deepEqual(dragon.map(e => e.name), ['End Strike', 'One With The Dragon', 'Superior']);
  assert.equal(dragon[0].add, 200);
  assert.deepEqual(names(petEffects(pet('ENDER_DRAGON', 100, { tier: 'EPIC' }), NEU.petnums)), ['End Strike', 'One With The Dragon'], 'у Epic нет Superior');
  // Crochet Tiger Plushie: +35 Attack Speed игроку
  assert.equal(petStats(pet('TIGER', 100, { heldItem: 'CROCHET_TIGER_PLUSHIE' }), NEU.petnums).attack_speed, 35);
  // Golden Dragon: до 100 уровня — яйцо без статов; дальше уровни 101–200, +15 Strength за цифру Gold Collection, Antique Remedies ×1,8 к Strength питомца
  assert.deepEqual(petStats(pet('GOLDEN_DRAGON', 99), NEU.petnums), {});
  assert.deepEqual(petEffects(pet('GOLDEN_DRAGON', 99), NEU.petnums), []);
  const rich = { collections: { GOLD_INGOT: 250_000_000 }, bank: 300_000_000 };
  const parts = petStatParts(pet('GOLDEN_DRAGON', 200, { heldItem: 'ANTIQUE_REMEDIES' }), NEU.petnums, rich);
  assert.deepEqual(parts.own, { attack_speed: 50, strength: 50 + 9 * 15 }, 'цифр не больше 9 (100 млн)');
  near(parts.held.strength, 185 * 0.8);
  near(petEffects(pet('GOLDEN_DRAGON', 200), NEU.petnums, rich).find(e => e.name === 'Legendary Treasure').add, 300 * 0.25);
});

test('порядок прибавок: статы, затем проценты вместе, затем стат из стата', () => {
  const s = { strength: 100, crit_damage: 100, defense: 500, health: 1000, speed: 100 };
  const m = applyEffects(s, { lists: [[{ name: 'A', stats: { strength: 20 } }, { name: 'B', boost: 5 }], [{ name: 'C', boost: 1 }], [{ name: 'D', boost: 10, vs: ['ender'] }], [{ name: 'E', times: 1.05 }, { name: 'F', add: 30 }]], target: { types: ['ender'], hp: 1 }, kind: 'melee' });
  near(s.strength, 120 * 1.16); // проценты складываются: 5 + 1 + 10
  assert.equal(s.speed, 100, 'Speed не входит в Combat Stats');
  near(m.times, 1.05); assert.equal(m.add, 30);
  // Mastiff: Defense не выше 300, каждые 2 Defense — 1 Crit Damage, каждые 20 Crit Damage — 1% Health, до 40%
  const w = { crit_damage: 200, defense: 500, health: 1000 };
  applyEffects(w, { lists: [armorEffects(set('MASTIFF'))], target: { types: ['undead'], hp: 1 }, kind: 'melee' });
  assert.deepEqual([w.defense, w.crit_damage], [300, 350]); near(w.health, 1000 * 1.175);
});

test('статы против своего моба: проценты их не растят (вики, Stats)', () => {
  const pet = type => petEffects({ type, tier: 'LEGENDARY', level: 100 }, NEU.petnums);
  const with_ = (s, ...lists) => { applyEffects(s, { lists, target: { types: ['ender', 'undead'], hp: 1e6, dps: 1 }, kind: 'melee' }); return s; };
  // Tiger +30% Ferocity: 50 × 1,3 = 65, а +200 Final Destination против Endermen — сверху целиком
  assert.equal(with_({ ferocity: 50 }, armorEffects(set('FINAL_DESTINATION')), pet('TIGER')).ferocity, 265);
  // Turtle +30% Defense: 500 × 1,3 = 650, а +100 Reaper Armor против Undead — сверху
  assert.equal(with_({ defense: 500 }, armorEffects(set('REAPER', ['CHESTPLATE', 'LEGGINGS', 'BOOTS'])), pet('TURTLE')).defense, 750);
  // Fatal Tempo утраивает свою Ferocity, но не ту, что против одного моба
  assert.equal(with_({ ferocity: 50 }, armorEffects(set('FINAL_DESTINATION')), enchantEffects({ ultimate_fatal_tempo: 1 })).ferocity, 50 * 3 + 200);
});

test('Warden Helmet: половина Speed идёт в урон, предел Speed поднимают Black Cat и Unalloyed Speed', () => {
  const helmet = armorEffects([{ id: 'WARDEN_HELMET' }]), cat = heldItem => petEffects({ type: 'BLACK_CAT', tier: 'LEGENDARY', level: 100, heldItem }, NEU.petnums);
  const gain = (speed, pet = []) => applyEffects({ speed }, { lists: [helmet, [], pet], target: { types: [], hp: 1 }, kind: 'melee' }).add;
  // 20 × (Speed ÷ 2) ÷ 25 + 1: при 400 Speed — 161, при 500 — 201, при 550 — 221 (вики, Warden Helmet и Additive Sources)
  assert.deepEqual([gain(400), gain(900), gain(900, cat()), gain(900, cat('UNALLOYED_SPEED'))], [161, 161, 201, 221]);
});

test('Giant Slayer у Pigman: +50% по боссам от 50 уровня, +75% от 100', () => {
  const fx = tier => petEffects({ type: 'PIGMAN', tier, level: 100 }, NEU.petnums), gain = (level, tier = 'LEGENDARY') => applyEffects({}, { lists: [fx(tier)], target: { types: ['undead'], hp: 1, level }, kind: 'melee' }).add;
  // Revenant Horror T1–T5 — уровни 7, 44, 137, 217, 377
  assert.deepEqual([7, 44, 137, 217, 377].map(l => gain(l)), [0, 0, 75, 75, 75]);
  assert.deepEqual([gain(79), gain(undefined), gain(377, 'EPIC')], [50, 0, 0]);
});

test('Sven T5 уязвим окнами, Voidgloom T4 часть боя неуязвим', () => {
  const kit = { combatLevel: 50 }, st = { strength: 0, crit_damage: 0, crit_chance: 0, attack_speed: 0, ferocity: 0, health: 1000, defense: 0 }, w = { damage: 995, kind: 'melee', enchants: {} };
  const run = t => fight(kit, st, w, { hp: 6e6, dps: 0, ...t }), { dps, ttk } = run({});
  near(ttk, 6e6 / dps, 1e-9);
  near(run({ immune: 18 }).ttk, ttk + 18, 1e-9);
  // первые 2/3 Health снимаются только за 5 с после каждого 1 млн урона по волку: 4 млн по dps × 5 за окно
  const windows = Math.ceil(4e6 / (dps * 5));
  near(run({ windows: { share: 2 / 3, sec: 5, cost: 1e6 } }).ttk, (6e6 + windows * 1e6) / dps, 1e-6);
});

test('лист статов: постоянные бонусы входят, а средние по бою и бонусы против мобов — нет', () => {
  const lore = ['§7Strength: §c+100', '§6§lLEGENDARY BOOTS'];
  const m = (id, extra = {}) => ({ dungeons: { catacombs: { level: 30 } }, inv: { armor: ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'].map(s => ({ id: `${id}_${s}`, lore, ...extra })) } });
  near(statSheet(m('SUPERIOR_DRAGON')).total.strength, 420);
  near(statSheet(m('REAPER')).total.strength, 400, 1e-9);
  // Dominus: 10 Ferocity копятся ударами — в бою есть, в листе и в меню игры нет
  const sword = { id: 'X', lore: ['§7Damage: §c+100', '§6§lLEGENDARY SWORD'] };
  assert.equal(statSheet(m('BURNING_CRIMSON'), { weapon: sword }).total.ferocity, 0);
  const ancient = statSheet(m('NONE', { reforge: 'ancient' }), { neu: { reforgestones: NEU.reforgestones } });
  near(ancient.total.crit_damage, 50 + 4 * 30);
  assert.ok(ancient.sources.some(s => s.key === 'bonus:Ancient' && s.stats.crit_damage === 120));
});

// Игрок с оружием на каждого босса: статы вещей — как в игре
const SL = ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'];
const gear = (id, rows) => SL.map(s => ({ id: `${id}_${s}`, name: `${id} ${s}`, lore: [...rows, `§6§lLEGENDARY ${s}`] }));
const weapon = (id, enchants = {}) => ({ id, uuid: id, name: id, lore: NEU.weapons[id], enchants });
function fighter(weapons, o = {}) {
  return {
    skills: { combat: { level: 50 } }, dungeons: { catacombs: { level: 40 }, floors: { 7: 1 } }, crimson: { kuudra: { infernal: 1 } },
    slayers: Object.fromEntries(['zombie', 'spider', 'wolf', 'enderman', 'blaze'].map(k => [k, { level: 9, kills: {}, attempts: {} }])), pets: o.pets || [],
    inv: { armor: o.armor || gear('NONE', ['§7Health: §a+300', '§7Defense: §a+200', '§7Strength: §c+50']), equipment: [], wardrobeSets: [], equipmentSets: [], loadouts: [], inventory: weapons, enderChest: [], backpacks: {} },
  };
}
const neu = { petnums: NEU.petnums, reforgestones: NEU.reforgestones };
const pick = (m, key, T) => slayerPlan(m, key, buildKit(m, neu), []).tiers[T - 1];

test('у каждого босса своё оружие, а не один меч на всех', () => {
  const E = { sharpness: 6, smite: 6, bane_of_arthropods: 6, ender_slayer: 6 };
  const m = fighter(['ASPECT_OF_THE_DRAGON', 'AXE_OF_THE_SHREDDED', 'STING', 'POOCH_SWORD', 'ATOMSPLIT_KATANA'].map(id => weapon(id, E)));
  assert.deepEqual(['zombie', 'spider', 'wolf', 'enderman'].map(k => pick(m, k, 4).best.weapon.id), ['AXE_OF_THE_SHREDDED', 'STING', 'POOCH_SWORD', 'ATOMSPLIT_KATANA']);
});

test('Blaze T2+: половина ударов каждым кинжалом, одного кинжала мало', () => {
  const both = fighter([weapon('HEARTFIRE_DAGGER'), weapon('HEARTMAW_DAGGER'), weapon('ASPECT_OF_THE_DRAGON')]);
  const t = pick(both, 'blaze', 2), c = t.best;
  assert.deepEqual(c.weapon.pair.map(w => w.id), ['HEARTFIRE_DAGGER', 'HEARTMAW_DAGGER']);
  // одинаковые статы, множители ×2 и ×3,5 — средний ×2,75
  const kit = buildKit(both, neu), one = id => { const w = kit.weapons.find(x => x.id === id), tg = { hp: 1e6, dps: 1, types: ['infernal'], dagger: true }; return fight(kit, comboStats(kit, c.armor, c.equip, c.pet, w, tg), w, tg); };
  near(c.f.avg / one('HEARTFIRE_DAGGER').avg, 2.75 / 2, 0.001);
  assert.equal(t.hypo, null);
  const single = pick(fighter([weapon('HEARTFIRE_DAGGER'), weapon('ASPECT_OF_THE_DRAGON')]), 'blaze', 2);
  assert.equal(single.verdict, 'no-weapon');
  assert.equal(single.hypo.pair.ids[1], 'MAWDUST_DAGGER');
  // подсказка чары — по обоим кинжалам: у второго Smoldering VI нет
  const done = (id, enchants) => ({ item: { ...weapon(id, enchants), reforge: 'fabled', hpb: 10 } });
  const hints = second => upgradeHints({ weapon: { pair: [done('HEARTFIRE_DAGGER', { smoldering: 6 }), done('HEARTMAW_DAGGER', second)] } }, { types: ['infernal'] });
  assert.ok(hints({}).some(h => /^Smoldering VI/.test(h)));
  assert.ok(!hints({ smoldering: 6 }).some(h => /^Smoldering VI/.test(h)));
});

test('босс исчезает через 3–4 минуты: более долгий бой — не победа', () => {
  // Расчёт не видит зелий: пока бой длиннее срока не больше чем вдвое, он «тяжёлый», но помечен как не укладывающийся в срок
  const at = (ttk, timeLimit) => [verdict({ ttk, survive: 100 }, { timeLimit }), isLate(ttk, { timeLimit })];
  assert.deepEqual([at(80, 180), at(170, 180), at(200, 180), at(370, 180)], [['ok', false], ['hard', false], ['hard', true], ['no', true]]);
  assert.deepEqual([at(200, 240), at(500, undefined), at(700, undefined)], [['hard', false], ['hard', false], ['no', false]], 'Inferno Demonlord: срок на вики не указан');
  // «10 минут и 6 секунд живучести» — не посильно: чем дольше бой, тем больше держаться
  assert.deepEqual([needSurvive(30), needSurvive(90)], [6, 9]);
  assert.equal(verdict({ ttk: 88, survive: 7 }, {}), 'hard');
});

test('набор выбирают без порогов: сколько боя выдержишь, а не «3,1 с лучше 2,9»', () => {
  // удар 200 × (1 + Strength/100) × 2, два удара в секунду; живучесть — Health ÷ 1 000 урона в секунду
  const kit = (...armors) => ({ base: { crit_chance: 100, crit_damage: 100 }, combatLevel: 0, saved: [], equips: [{ key: 'none', stats: {}, fx: [] }], pets: [{ pet: null, stats: {}, fx: [] }],
    armors: armors.map(([sec, dps]) => ({ key: `${sec} с`, stats: { health: sec * 1000, strength: dps / 8 - 100 }, fx: [] })), weapons: [{ id: 'W', name: 'W', kind: 'melee', damage: 195, stats: {}, enchants: {}, fx: [] }] });
  const run = (target, ...armors) => bestKit(kit(...armors), { hp: 480_000, dps: 1000, ...target }), pick = (...a) => run(...a).best.armor.key;
  const r = run({}, [2.9, 8000], [3.1, 4000]);
  assert.deepEqual([r.best.armor.key, r.best.f.ttk], ['2.9 с', 60], 'вдвое быстрее и почти такой же живучий');
  // и раз с медленным набором бой «тяжёлый», с быстрым он не «пока не потянуть»
  assert.deepEqual([r.best.verdict, r.verdict], ['no', 'hard']);
  assert.equal(pick({}, [3, 8000], [6, 6000]), '6 с', 'вдвое живучее и на треть медленнее — лучше');
  assert.equal(pick({}, [9, 8000], [30, 7500]), '9 с', 'запас сверх 9 с ничего не даёт');
  // срок босса 60 с: на 1 с дольше, но в 9 раз живучее — лучше; вдвое дольше срока — нет
  assert.equal(pick({ timeLimit: 60 }, [1, 8100], [9, 7870]), '9 с');
  assert.equal(pick({ timeLimit: 60 }, [2, 8100], [9, 4000]), '2 с');
  assert.equal(pick({ hp: 1, dps: 1 }, [2, 8000], [9, 9000], [9, 4000]), '9 с', 'манекен: только урон');
});

test('новая вещь не ухудшает набор: с танковым сетом и питомцем на Health против Voidgloom остаётся Final Destination', () => {
  const rank = { no: 0, hard: 1, ok: 2, easy: 3, proven: 4 };
  const run = f => {
    const m = fighter([weapon('ATOMSPLIT_KATANA', { sharpness: 6, ender_slayer: 7, giant_killer: 6, execute: 5, thunderlord: 6 })],
      { armor: gear('FINAL_DESTINATION', ['§7Health: §a+300', '§7Defense: §a+100', '§7Intelligence: §b+100', '§7Crit Damage: §c+60']), pets: [{ type: 'ENDER_DRAGON', tier: 'LEGENDARY', level: 100, active: true, uid: 'd' }] });
    f(m);
    return pick(m, 'enderman', 4);
  };
  const was = run(() => {});
  const tank = m => { m.inv.wardrobeSets = [{ slot: 1, names: [], equipped: true, worn: true, items: m.inv.armor }, { slot: 2, names: [], equipped: false, items: gear('TANK', ['§7Health: §a+400', '§7Defense: §a+300', '§7Crit Damage: §c+60']) }]; };
  const whale = m => m.pets.push({ type: 'BLUE_WHALE', tier: 'LEGENDARY', level: 100, active: false, uid: 'w' });
  assert.equal(was.best.armor.set, 'Final Destination');
  for (const [name, f] of [['сет', tank], ['питомец', whale], ['оба', m => { tank(m); whale(m); }]]) {
    const now = run(f);
    assert.deepEqual([now.best.armor.set, now.best.pet.pet.type], ['Final Destination', 'ENDER_DRAGON'], name);
    assert.ok(now.ttk <= was.ttk && rank[now.verdict] >= rank[was.verdict], `${name}: ${was.verdict} → ${now.verdict}`);
  }
});

test('Attack Speed и лук: пауза берётся из карточки, а не из лора своей вещи', () => {
  const fast = NEU.weapons.TERMINATOR.map(l => l.replace(/0\.5s/, '0.25s')); // своя вещь при 100 Attack Speed
  const m = fighter([{ id: 'TERMINATOR', uuid: 't', name: 'Terminator', enchants: {}, lore: fast }]);
  const bow = items => buildKit(m, { ...neu, items }).weapons[0].bow;
  assert.equal(bow(new Map([['TERMINATOR', { lore: NEU.weapons.TERMINATOR }]])).cooldown, 0.5);
  assert.equal(bow(undefined).cooldown, 0.5, 'карточки нет — обычная пауза Shortbow');
});

test('бой с Voidgloom T4 вручную: Atomsplit Katana, Final Destination, Ender Dragon', () => {
  const m = fighter([weapon('ATOMSPLIT_KATANA', { sharpness: 6, ender_slayer: 7, giant_killer: 6, execute: 5, thunderlord: 6 })],
    { armor: gear('FINAL_DESTINATION', ['§7Health: §a+300', '§7Defense: §a+100', '§7Intelligence: §b+100']), pets: [{ type: 'ENDER_DRAGON', tier: 'LEGENDARY', level: 100, active: true, uid: 'd' }] });
  const c = pick(m, 'enderman', 4).best, W = 305, up = 1.1; // Atomsplit: 305 Damage, 100 Strength, 50 Crit Damage, 300 Intelligence; Superior +10% к своим статам
  const strength = (100 + 50 + 30) * up, cd = (50 + 50 + 50) * up, cc = (30 + 10) * up / 100; // питомец +50 Strength, +50 Crit Damage, +10 Crit Chance; сет +30 Strength
  const sum = 1 + 0.04 * 50 + 0.4 + 0.5 + 0.45 + 0.5 /* Execute */ + 1 /* Vivacious Darkness */ + 2 /* End Strike */;
  const hit = (5 + W) * (1 + strength / 100) * sum * 4 * (1 - cc + cc * (1 + cd / 100)) * (1 + 0.5 / 3);
  near(c.f.avg / hit, 1, 1e-4);
  near(c.stats.intelligence, (buildKit(m, neu).base.intelligence + 400 + 300) * 1.35, 1e-9); // Final Destination +25% и Superior +10% складываются
  // Attack Speed 20 × 1,1 = 22 → round(10 / 1,22) = 8 тиков. Ferocity против Endermen процентами не растёт: сет 200 и Soulcry 400 — на долю времени, на которую
  // хватает маны (50 в секунду; есть 2% запаса в секунду и сам запас на 240 с, дольше босса нет). Вне щита Ferocity ÷4, щит — 300 ударов по 7 кликов в секунду,
  // ещё 18 с босс неуязвим
  const ferocity = sec => (200 + 400 * Math.min(1, (100 + c.stats.intelligence) * (0.02 + 1 / sec) / 50)) / 100;
  const dps = hit * 20 / 8 * (1 + ferocity(240) / 4);
  near(c.f.dps / dps, 1, 1e-4);
  near(c.f.ttk / (210e6 / dps + 300 / (7 * (1 + ferocity(240))) + 18), 1, 1e-4);
  // короткому бою запаса маны хватает на Soulcry целиком: 200 + 400, а потолок Ferocity — 500
  const at = sec => comboStats(buildKit(m, neu), c.armor, c.equip, c.pet, c.weapon, { types: ['ender', 'slayer'], hp: 1e6, sec }).ferocity;
  assert.equal(at(20), 500);
  near(at(120), ferocity(120) * 100, 1e-6);
});

test('надетое целиком: статы частей и бонусы; бонус по чужому мобу не даёт урона', () => {
  const g = wornGear(gear('REAPER', ['§7Strength: §c+10']), neu, 0);
  assert.equal(g.stats.strength, 40);
  const kit = buildKit(fighter([weapon('ASPECT_OF_THE_DRAGON')], { armor: gear('REAPER', ['§7Strength: §c+10']) }), neu);
  const dps = types => bestKit(kit, { hp: 1e6, dps: 1, types }).best.f.dps;
  assert.ok(dps(['ender']) < dps(['undead']) * 0.01, 'Reaper Armor: не Undead — 1% урона');
});

test('«Что делать», советы и гайд считают бой по одним данным: контекст без констант берёт загруженные', t => {
  const was = { constants: loaded.constants, items: loaded.items };
  t.after(() => Object.assign(loaded, was));
  Object.assign(loaded, { constants: neu, items: new Map([['TERMINATOR', { lore: NEU.weapons.TERMINATOR }]]) });
  const m = fighter([weapon('ATOMSPLIT_KATANA')], { armor: gear('NONE', ['§7Health: §a+300']).map(it => ({ ...it, reforge: 'ancient' })), pets: [{ type: 'ENDER_DRAGON', tier: 'LEGENDARY', level: 100, active: true, uid: 'd' }] });
  const [page, advice] = [{ price: () => 0 }, { constants: neu, items: loaded.items }].map(o => makeCtx(m, null, null, o));
  const best = ctx => slayerPlan(m, 'enderman', ctx.kit(), []).tiers[3].best;
  assert.deepEqual(page.power.world, advice.power.world);
  near(best(page).f.dps, best(advice).f.dps);
  assert.ok(best(page).stats.crit_damage > 50 + 50 + 4 * 40, 'питомец +50 и Ancient +40 за часть учтены и на странице плана');
});
