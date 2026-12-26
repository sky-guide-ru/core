import { test } from 'node:test';
import assert from 'node:assert/strict';
import { weaponTypeBonus, wornGear, setName, buildKit, bestKit, kitText, bowProps, bowShotsPerSecond, fight } from '../src/calc/kit.js';
import { slayerPlan, daggersFor, lateText, fightText } from '../src/calc/slayer-ready.js';
import { SLAYER_BOSSES, slayerDamageRule } from '../src/calc/slayer-bosses.js';
import { combatKitView } from '../src/calc/power.js';
import { slayerRules } from '../src/advisor/lib/rules/combat.js';
import { makeCtx } from '../src/advisor/lib/util.js';
import { pieceDetail, upgradeHints } from '../src/calc/kit-detail.js';
import { guideFor } from '../src/advisor/index.js';

const piece = (id, slot, lore) => ({ id: `${id}_${slot}`, name: `${id} ${slot}`, lore: [...lore, `§6§lLEGENDARY ${slot}`] });
const set = (id, lore) => ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'].map(s => piece(id, s, lore));
const sword = (id, damage, extra = [], type = 'SWORD') => ({ id, uuid: id, name: id, lore: [`§7Damage: §c+${damage}`, ...extra, `§6§lLEGENDARY ${type}`], enchants: {} });

// Игрок в фермерской броне, а в Wardrobe лежит боевой сет; оружие — меч и кинжал
function member(o = {}) {
  return {
    skills: { combat: { level: 50 } },
    dungeons: { catacombs: { level: 30 }, floors: { 6: 1, 7: 1 } },
    crimson: { kuudra: { hot: 1 } },
    slayers: o.slayers || (o.daggers ? { blaze: { level: 2 } } : {}),
    pets: [],
    inv: {
      armor: set('FARM', ['§7Health: §a+10']),
      equipment: [],
      wardrobeSets: [
        { slot: 1, names: [], equipped: true, worn: true, items: set('FARM', ['§7Health: §a+10']) },
        { slot: 2, names: [], equipped: false, items: set('HOT_CRIMSON', ['§7Health: §a+300', '§7Defense: §a+200', '§7Strength: §c+60']) },
      ],
      equipmentSets: [],
      loadouts: [{ id: 1, name: 'atack', armorSlot: 2, equipmentSlot: null, pet: null, power: null }],
      inventory: [sword('GIANTS_SWORD', 500, ['§7Strength: §c+100']), ...(o.daggers ? [sword('FIREDUST_DAGGER', 90, ['§7Deal §c1.2x §7damage to §cInfernal mobs.'], 'DAGGER'), sword('MAWDUST_DAGGER', 90, [], 'DAGGER')] : [])],
      enderChest: [], backpacks: {},
    },
  };
}

test('бонус оружия против типа мобов из лора', () => {
  assert.deepEqual(weaponTypeBonus(['§7Deal §a+300% §7damage to Endermen.']), { ender: 3 });
  near(weaponTypeBonus(['§7Deal §c1.2x §7damage to  §cInfernal mobs.']).infernal, 0.2);
  assert.deepEqual(weaponTypeBonus(['§7Take -20% damage from Animal mobs']), {});
});

function near(a, b, eps = 1e-9) { assert.ok(Math.abs(a - b) <= eps, `${a} ≈ ${b}`); }

test('сетовый бонус Final Destination и Bulwark — против Endermen', () => {
  const fd = ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'].map(s => ({ id: `FINAL_DESTINATION_${s}`, lore: ['§7Piece Bonus: Enderman Bulwark', '§7Kill Endermen to accumulate defense', '§7Piece Bonus: §a+120'] }));
  const bulwark = n => Array(n).fill({ name: 'Enderman Bulwark', vs: ['ender'], stats: { defense: 120 } });
  const [any, full, ...pieces] = wornGear(fd).fx;
  assert.deepEqual([any.name, any.vs, any.stats.strength], ['Vivacious Darkness', undefined, 30]);
  assert.deepEqual([full.name, full.vs, full.add, full.stats.ferocity], ['Vivacious Darkness', ['ender'], 100, 200]);
  assert.deepEqual(pieces, bulwark(4));
  assert.deepEqual(wornGear(fd.slice(0, 3)).fx, bulwark(3), 'без полного сета — только Bulwark');
});

test('название сета по id частей, Wither вперемешку', () => {
  assert.equal(setName(set('HOT_CRIMSON', [])), 'Hot Crimson');
  assert.equal(setName([{ id: 'POWER_WITHER_HELMET' }, { id: 'SPEED_WITHER_BOOTS' }]), 'Necron + Maxor');
});

test('боевой набор берётся из Wardrobe, а не из надетой фермерской брони', () => {
  const m = member();
  const kit = buildKit(m, {});
  const r = bestKit(kit, { hp: 1e6, dps: 500, types: [] });
  assert.equal(r.best.armor.slot, 2);
  assert.equal(r.best.weapon.id, 'GIANTS_SWORD');
  assert.equal(r.saved[0].loadout.name, 'atack');
  assert.match(kitText(r.best), /Hot Crimson/);
  const view = combatKitView(m, {}, 50);
  assert.equal(view.worn, false);
  assert.equal(view.loadout, 'atack');
  assert.ok(view.world.defense >= 200);
});

test('Blaze T2+ — только кинжалами и со 2 уровня', () => {
  const kit = buildKit(member(), {});
  const p = slayerPlan(member({ slayers: { enderman: { level: 5, kills: { 3: 10 } }, blaze: { level: 0, kills: {} } } }), 'blaze', kit, [5, 25, 100, 500]);
  assert.equal(p.tiers[1].verdict, 'no-weapon');
  assert.equal(p.tiers[1].needLevel, 2);
  const withDaggers = buildKit(member({ daggers: true }), {});
  const p2 = slayerPlan(member({ daggers: true, slayers: { enderman: { level: 5, kills: { 3: 10 } }, blaze: { level: 2, kills: { 1: 6 } } } }), 'blaze', withDaggers, [5, 25, 100, 500]);
  assert.equal(p2.tiers[1].best.weapon.type, 'DAGGER');
  assert.equal(p2.tiers[0].verdict, 'proven');
});

test('Blaze закрыт без Voidgloom T3', () => {
  const p = slayerPlan(member({ slayers: { enderman: { level: 3, kills: { 2: 5 } } } }), 'blaze', buildKit(member(), {}), [5, 25, 100, 500]);
  assert.deepEqual(p.prereq, { slayer: 'enderman', tier: 3 });
  assert.equal(p.farm, null);
});

test('тир с победами — «уже проходишь», провалы на следующем не дают обещать «легко»', () => {
  const sl = { level: 7, kills: { 1: 1, 2: 2, 3: 11, 4: 117 }, attempts: { 4: 126, 5: 2 } };
  const m = member({ slayers: { zombie: { level: 7, kills: { 2: 5 } }, spider: sl } });
  const p = slayerPlan(m, 'spider', buildKit(m, {}), [5, 25, 100, 500, 1500]);
  assert.equal(p.tiers[3].verdict, 'proven');
  assert.equal(p.tiers[0].verdict, 'proven', 'тиры ниже пройденного тоже');
  assert.ok(['hard', 'no'].includes(p.tiers[4].verdict));
  assert.equal(p.farm.tier, 4);
  assert.ok(p.tiers[4].ttk > p.tiers[3].ttk, 'время боя — рядом с временем пройденного тира');
  assert.deepEqual([p.tiers[4].ratio.vs, p.tiers[4].ratio.survive < 1], [4, true], 'живучесть сравнивается с пройденным T4');
});

test('таблица боссов: у каждого тира есть HP и урон', () => {
  for (const [k, b] of Object.entries(SLAYER_BOSSES)) for (const t of b.tiers) assert.ok(t.hp > 0 && t.dps > 0, k);
});

test('план: Blaze 0 — путь к кинжалам с расчётом по статам, Aatrox только при мэре', () => {
  const m = member({ slayers: { enderman: { level: 7, maxLevel: 9, name: 'Voidgloom Seraph', ru: 'Enderman', xp: 100569, xpForNext: 400000, kills: { 3: 32, 4: 152 } }, blaze: { level: 0, maxLevel: 9, name: 'Inferno Demonlord', ru: 'Blaze', xp: 0, xpForNext: 10, kills: {} } } });
  const ctx = makeCtx(m, null, null, {});
  const steps = [];
  slayerRules(ctx, s => steps.push(s));
  const blaze = steps.find(s => s.id === 'slayer-blaze');
  assert.match(blaze.title, /6 боссов T1 до 2 уровня/);
  assert.match(blaze.how.join(' '), /Twilight Dagger/);
  assert.match(blaze.how[0], /atack/, 'советует сохранённый набор');
  const ender = steps.find(s => s.id === 'slayer-enderman');
  assert.match(ender.title, /T4/);
  assert.ok(!ender.how.some(h => /Aatrox/.test(h)), 'Aatrox — только когда он мэр');
  const steps2 = [];
  slayerRules(makeCtx(m, null, null, { mayorPerks: ['Slayer XP Buff'] }), s => steps2.push(s));
  assert.ok(steps2.find(s => s.id === 'slayer-enderman').how.some(h => /Aatrox/.test(h)));
});

test('Blaze T2 без кинжала: расчёт с парой кинжалов и путь к ним', () => {
  const m = member({ slayers: { enderman: { level: 5, kills: { 3: 10 } }, blaze: { level: 0, kills: {} } } });
  const p = slayerPlan(m, 'blaze', buildKit(m, {}), [5, 25, 100, 500]);
  assert.equal(p.tiers[1].verdict, 'no-weapon');
  assert.ok(p.tiers[1].hypo?.best, 'есть расчёт с кинжалом');
  assert.equal(p.tiers[1].hypo.pair.ids[0], 'FIREDUST_DAGGER');
  assert.equal(p.tiers[1].hypo.best.armor.slot, 2, 'броня под кинжал — боевой сет');
  // пара — ступени тира, но не выше своего уровня: в руки её иначе не взять
  assert.deepEqual(p.tiers.slice(1).map(t => t.hypo.pair.level), [2, 2, 2], 'Blaze 0–3: только первая пара');
  const none = () => false, has = (...ids) => id => ids.includes(id);
  assert.deepEqual([5, 7].map(level => [2, 3, 4].map(T => daggersFor(T, none, level).pair.level)), [[2, 4, 4], [2, 4, 6]]);
  // второй кинжал может быть любой ступени, а кинжал выше своего уровня не считается
  assert.deepEqual(daggersFor(4, has('FIREDUST_DAGGER'), 7).need, ['HEARTMAW_DAGGER']);
  assert.deepEqual(daggersFor(2, has('HEARTFIRE_DAGGER', 'MAWDUST_DAGGER'), 3).need, ['FIREDUST_DAGGER']);
  assert.deepEqual(daggersFor(3, has('STARRED_X', 'BURSTFIRE_DAGGER', 'HEARTMAW_DAGGER'), 6).need, []);
});

test('время боя словами: секунды, минуты и срок босса', () => {
  assert.deepEqual([12, 89, 95, 1500, 4000, Infinity].map(fightText), ['бой ~12 с', 'бой ~89 с', 'бой ~2 мин', 'бой ~25 мин', 'бой больше получаса', 'бой больше получаса']);
  const late = (ttk, limit = 240) => lateText({ late: true, ttk, limit });
  assert.deepEqual([late(287), late(300), late(900), late(5000, 180)],
    ['бой ~4 мин 50 с, а босс исчезает через 4 мин', 'бой ~5 мин, а босс исчезает через 4 мин', 'бой ~15 мин, а босс исчезает через 4 мин', 'бой больше получаса, а босс исчезает через 3 мин']);
  assert.equal(lateText({ late: false, ttk: 100, limit: 240 }), null);
  assert.equal(lateText(null), null);
});

test('совет по слееру: тир, который не уложить в срок босса, не зовём «попробовать», хоть опыта и впятеро больше', () => {
  const step = (weapon, wolf) => { const m = member({ slayers: { spider: { level: 7, kills: { 2: 9 } }, wolf: { level: 6, maxLevel: 9, name: 'Sven Packmaster', ru: 'Wolf', xp: 40000, xpForNext: 100000, ...wolf } } }); m.inv.inventory = [weapon]; const out = []; slayerRules(makeCtx(m, null, null, {}), s => out.push(s)); return out.find(s => s.id === 'slayer-wolf'); };
  const slow = step(sword('WEAK_SWORD', 300), { kills: { 3: 10 }, attempts: { 3: 10 } });
  assert.match(slow.title, /боссов T3$/);
  assert.match(slow.why, / T4 даёт в 5 раз больше опыта за босса, но бой (~|больше).*, а босс исчезает через 4 мин\./);
  assert.ok(slow.how.some(h => /^Для T4 не хватает: урон \(бой/.test(h)), slow.how.join(' | '));
  assert.doesNotMatch(slow.why, /Попробуй|ещё не проходил/);
  // Soulcry и бонус Final Destination игрок включает сам: без них расчёт не сойдётся
  const katana = { ...sword('ATOMSPLIT_KATANA', 700), lore: ['§7Damage: §c+700', '§6Ability: Soulcry §e§lRIGHT CLICK', '§7Gain §c+400 Ferocity §7against Endermen', '§7for §a4s§7.', '§8Mana Cost: §3200', '§8Soulflow Cost: §32', '§8Cooldown: §a4s', '§6§lLEGENDARY SWORD'] };
  const m = member({ slayers: { wolf: { level: 7, kills: { 4: 9 } }, enderman: { level: 6, maxLevel: 9, name: 'Voidgloom Seraph', ru: 'Enderman', xp: 40000, xpForNext: 100000, kills: { 1: 1 } } } });
  m.inv.inventory = [katana]; const out = []; slayerRules(makeCtx(m, null, null, {}), s => out.push(s));
  assert.ok(out.find(s => s.id === 'slayer-enderman').how.some(h => /^В бою включай сам: Soulcry: ПКМ раз в 4 с, это 200 маны и 2 Soulflow/.test(h)), out.map(s => s.how.join(' | ')).join('\n'));
});

test('срок босса: пройденный тир и даже одна победа значат, что игрок успевает', () => {
  const run = (kills, attempts = kills) => { const m = member({ slayers: { spider: { level: 7, kills: { 2: 9 } }, wolf: { level: 7, kills, attempts } } }); return slayerPlan(m, 'wolf', buildKit(m, {}), [5, 25, 100, 500, 1500]).tiers; };
  const [fresh, once, solid] = [{ 1: 9 }, { 1: 9, 2: 9, 3: 9, 4: 1 }, { 1: 9, 2: 9, 3: 9, 4: 9 }].map(k => run(k));
  assert.ok(fresh[3].late && fresh[3].ttk > 240, 'без побед расчёт говорит: не успеть');
  assert.deepEqual([once[3].late, once[3].ttk], [false, 240], 'победа есть — бой уложился в срок');
  assert.deepEqual([solid[3].verdict, solid[3].late, solid[3].ttk], ['proven', false, 240]);
  // T5 оценивается от пройденного T4: во столько же раз быстрее голого расчёта
  near(solid[4].ttk, fresh[4].best.f.ttk * 240 / fresh[3].best.f.ttk, 1e-6);
});

test('Blaze: кинжалы, которых ещё нет, считаются с тем же, что вложено в своё оружие; без оружия в API — не считаются', () => {
  const m = member({ slayers: { enderman: { level: 5, kills: { 3: 10 } }, blaze: { level: 3, kills: {} } } });
  // Giant's Sword с книгами Potato (+20 Damage), Reforge (+50 Strength) и One For All (+500% Damage в лоре): One For All на кинжал не переносится
  const own = { ...sword('GIANTS_SWORD', 3120, ['§7Strength: §c+150', '§7Crit Damage: §c+30%']), hpb: 10, enchants: { sharpness: 6 } };
  m.inv.inventory = [own];
  const items = new Map([['GIANTS_SWORD', sword('GIANTS_SWORD', 500, ['§7Strength: §c+100'])]]);
  const [ashen, spirit] = slayerPlan(m, 'blaze', buildKit(m, { items }), [5, 25, 100, 500]).tiers[1].hypo.best.weapon.pair;
  assert.deepEqual([ashen.damage, ashen.stats.strength, ashen.stats.crit_damage, ashen.enchants.sharpness], [90 + 20, 45 + 50, 15 + 30, 6]);
  assert.deepEqual([spirit.damage, spirit.vs.infernal], [110, 0.5]);
  const closed = { ...m, inv: { apiDisabled: true } };
  assert.ok(slayerPlan(closed, 'blaze', buildKit(closed, {}), [5, 25, 100, 500]).tiers.every(t => !t.hypo));
});

test('план: Blaze T2 не потянуть и с парой кинжалов — сначала урон, пара потом; по силам — бери пару', () => {
  const blaze = level => ({ level, maxLevel: 9, name: 'Inferno Demonlord', ru: 'Blaze', xp: 0, xpForNext: 1000, kills: { 1: 10 } });
  const advice = (level, armor) => {
    const m = member({ slayers: { enderman: { level: 7, maxLevel: 9, kills: { 3: 32, 4: 152 } }, blaze: blaze(level) } }), steps = [];
    if (armor) m.inv.wardrobeSets[1].items = set('HOT_CRIMSON', armor);
    slayerRules(makeCtx(m, null, null, { price: id => (/DAGGER/.test(id) ? 1e6 : 0) }), s => steps.push(s));
    return steps.find(s => s.id === 'slayer-blaze');
  };
  assert.ok(advice(1).how.some(h => /T2 и с ними пока не потянуть: сначала подтяни урон, потом бери пару \(сейчас ~2 млн за оба\)/.test(h)));
  const early = advice(3);
  assert.match(early.title, /3 → 4: ~200 боссов T1$/);
  assert.match(early.why, /T2 даёт в 5 раз больше опыта за босса, но и с парой кинжалов его пока не потянуть: не хватает урона\./);
  assert.ok(early.how.includes('Для T2 сначала подтяни урон, потом бери Firedust Dagger и Twilight Dagger (сейчас ~2 млн)'), early.how.join('\n'));
  const ready = advice(3, ['§7Health: §a+300', '§7Defense: §a+200', '§7Strength: §c+200', '§7Crit Damage: §c+200%', '§7Crit Chance: §c+20%']);
  assert.match(ready.title, /^Возьми кинжалы/);
  assert.equal(ready.cost, 2e6, 'цена пары, а не одного кинжала');
  // первой пары мало, а открытая 6 уровнем тянет: советуем её
  const better = advice(6);
  assert.match(better.why, /Blaze Slayer 6.*Pyrochaos Dagger \(Ashen и Auric\) и Deathripper Dagger \(Spirit и Crystal\)/);
  assert.ok(better.how.includes('С парой послабее T2 пока не потянуть'));
});

test('Blaze: победы на T4 засчитывают T2, даже если кинжалов не видно', () => {
  const m = member({ slayers: { enderman: { level: 7, kills: { 3: 10, 4: 50 } }, blaze: { level: 7, kills: { 1: 20, 2: 3, 3: 40, 4: 120 } } } });
  const p = slayerPlan(m, 'blaze', buildKit(m, {}), [5, 25, 100, 500]);
  assert.deepEqual(p.tiers.map(t => t.verdict), ['proven', 'proven', 'proven', 'proven']);
  assert.equal(p.farm.tier, 4);
});

test('подробности вещи и дешёвые улучшения', () => {
  const it = { id: 'HOT_CRIMSON_HELMET', name: '§6Fierce Hot Crimson Helmet §6✪✪✪', stars: 3, reforge: 'fierce', recomb: false, hpb: 4, enchants: { protection: 5 }, lore: [] };
  const d = pieceDetail(it);
  assert.equal(d.slot, 'шлем');
  assert.match(d.text, /3 звезды · Reforge Fierce · 4 Hot Potato Book · Protection V/);
  const hints = upgradeHints({ armor: { items: [it, { ...it, id: 'HOT_CRIMSON_BOOTS', reforge: 'mossy' }] } }, {});
  assert.match(hints[0], /Reforge на ботинки/);
  assert.match(hints[1], /Hot Potato Book: 12 шт/);
  assert.match(hints[2], /Growth V/);
  const done = { ...it, stars: 5, reforge: 'ancient', recomb: true, hpb: 15, enchants: { protection: 5, growth: 5 } };
  assert.deepEqual(upgradeHints({ armor: { items: [done] } }, { lack: ['survive'] }).length, 1, 'всё прокачано — совет сверх вещей');
});

test('шаги плана ведут в свои гайды', () => {
  assert.deepEqual(guideFor('slayer-blaze'), { id: 'slayer-blaze', anchor: 'wear', title: 'Inferno Demonlord' });
  assert.equal(guideFor('dungeon-master').id, 'dungeons');
  assert.equal(guideFor('hotm-powder').id, 'mining');
  assert.equal(guideFor('mp-cheap'), null);
});

test('Vampire Slayer: без Globulate Timecharm — шаги до Stillgore Château, с ним — сам квест', () => {
  const vamp = { level: 0, maxLevel: 5, name: 'Riftstalker Bloodfiend', ru: 'Vampire', xp: 0, xpForNext: 20, kills: {} };
  const closed = { ...member({ slayers: { vampire: vamp } }), rift: { trophies: ['wyldly_supreme', 'mirrored', 'chicken_n_egg', 'citizen'] } };
  const steps = []; slayerRules(makeCtx(closed, null, null, {}), s => steps.push(s));
  const s = steps.find(x => x.id === 'slayer-vampire');
  assert.match(s.title, /Stillgore Château/);
  assert.match(s.why, /Living Timecharm → Globulate Timecharm/);
  assert.match(s.how[0], /Living Timecharm/);
  assert.equal(s.guide.id, 'rift');
  const open = { ...closed, rift: { trophies: [...closed.rift.trophies, 'lazy_living', 'slime'] } };
  const steps2 = []; slayerRules(makeCtx(open, null, null, {}), s2 => steps2.push(s2));
  const s2 = steps2.find(x => x.id === 'slayer-vampire');
  assert.match(s2.title, /Начни Riftstalker Bloodfiend/);
  assert.ok(s2.how.some(h => /Barrier Street/.test(h)));
});

test('Revenant 7: T5 по опыту в час, свои попытки уточняют шанс победы', () => {
  const zombie = (k5, a5) => ({ level: 7, maxLevel: 9, name: 'Revenant Horror', ru: 'Zombie', xp: 100843, xpForNext: 400000, kills: { 3: 62, 4: 189, 5: k5 }, attempts: { 4: 191, 5: a5 } });
  const run = z => { const m = member({ slayers: { zombie: z } }); const steps = []; slayerRules(makeCtx(m, null, null, {}), s => steps.push(s)); return { m, step: steps.find(s => s.id === 'slayer-zombie') }; };
  // Ни одной победы из 6: T4, но T5 назван выгоднее при стабильных победах, без «6 попыток без победы»
  const lost = run(zombie(0, 6));
  assert.match(lost.step.title, /T4$/);
  assert.match(lost.step.why, /T5 .*(выгоднее|опыта)/);
  assert.match(lost.step.why, /0 побед из 6 попыток/);
  assert.doesNotMatch(lost.step.why, /без победы/);
  assert.ok(lost.step.how.some(h => /Atoned Horror/.test(h)));
  // у каждого слеера своя подсказка к T5 — из справочника; ниже 7 уровня её нет
  const tips = (key, level = 7) => { const z = { ...zombie(0, 6), level }; const m = member({ slayers: { zombie: z, spider: z, wolf: z, enderman: z } }); const out = []; slayerRules(makeCtx(m, null, null, {}), s => out.push(s)); return out.find(s => s.id === `slayer-${key}`).how.join(' '); };
  assert.match(tips('spider'), /Conjoined Brood/);
  assert.match(tips('wolf'), /Alpha Chiefs/);
  for (const [key, level] of [['enderman', 7], ['spider', 6], ['wolf', 6]]) assert.doesNotMatch(tips(key, level), /Horror|Brood|Alpha/, key);
  // 4 победы из 5 — уже фармит T5
  const won = run(zombie(4, 5));
  assert.match(won.step.title, /T5$/);
  const p = slayerPlan(won.m, 'zombie', buildKit(won.m, {}), [5, 25, 100, 500, 1500]);
  assert.ok(p.tiers[4].xpHour > p.tiers[3].xpHour * 0.9, 'T5 по опыту в час не хуже T4');
});

// Луки: сильный Terminator рядом со слабым мечом — выбор оружия зависит от того, принимает ли босс стрелы (справочник, slayer-facts.json damage)
const TERMINATOR = { id: 'TEST_ENDER_SHORTBOW', uuid: 'term', name: 'Terminator', enchants: { power: 7 }, lore: ['§7Damage: §c+900', '§7Strength: §c+200', '§7Shot Cooldown: §a0.5s', '', '§6Shortbow: Instantly shoots!', '§7Shoots §b3 §7arrows at once.', '§7Can damage endermen.', '§cDivides your §9☣ Crit Chance §cby 4!', '§d§lMYTHIC DUNGEON BOW'] };
const PLAIN_BOW = { id: 'BIG_BOW', uuid: 'run', name: 'Big Bow', enchants: {}, lore: ['§7Damage: §c+2000', '§7Strength: §c+300', '§6§lLEGENDARY BOW'] };
function archer(extra = []) {
  const m = member();
  m.inv.inventory = [sword('WEAK_SWORD', 50), TERMINATOR, ...extra];
  return m;
}

test('лук: свойства из лора и темп стрельбы', () => {
  assert.deepEqual(bowProps(TERMINATOR.lore), { short: true, cooldown: 0.5, critDiv: 4, ender: true });
  assert.deepEqual(bowProps(PLAIN_BOW.lore), { short: false, cooldown: 0.5, critDiv: 1, ender: false });
  assert.equal(bowShotsPerSecond({ short: true, cooldown: 0.5 }, 0), 2);
  assert.equal(bowShotsPerSecond({ short: true, cooldown: 0.5 }, 100), 4);
  assert.equal(bowShotsPerSecond({ short: false }, 100), 1);
});

test('пауза Shortbow — из карточки предмета: в лоре своей вещи она уже ускорена Attack Speed', () => {
  const lore = pause => TERMINATOR.lore.map(l => l.replace('0.5s', pause));
  const m = member();
  m.inv.inventory = [{ ...TERMINATOR, lore: lore('0.25s') }]; // так выглядит лук при 100 Attack Speed
  const bow = items => buildKit(m, { items }).weapons[0].bow;
  assert.equal(bow(new Map([[TERMINATOR.id, { lore: lore('0.5s') }]])).cooldown, 0.5);
  assert.equal(bow(new Map([[TERMINATOR.id, { lore: lore('0.75s') }]])).cooldown, 0.75, 'Spirit Shortbow медленнее обычного');
  assert.equal(bow(undefined).cooldown, 0.5, 'карточки нет — обычная пауза Shortbow');
});

test('факты урона боссов лежат в справочнике со ссылкой на вики', () => {
  for (const key of Object.keys(SLAYER_BOSSES)) {
    const r = slayerDamageRule(key);
    assert.ok(['none', 'ender', 'all'].includes(r.arrows), key);
    assert.match(r.wiki, /^https:\/\/hypixelskyblock\.minecraft\.wiki\/w\//);
    assert.match(r.checked, /^\d{4}-\d{2}-\d{2}$/);
  }
  assert.equal(slayerDamageRule('zombie').arrows, 'none');
  assert.equal(slayerDamageRule('wolf').arrows, 'none');
  assert.equal(slayerDamageRule('enderman').arrows, 'ender');
  assert.equal(slayerDamageRule('enderman').ferocityMult, 0.25);
});

test('оружие под босса: Revenant и Sven — только ближний бой, Tarantula — лук, Voidgloom — только лук против Endermen', () => {
  const all = { zombie: { level: 7, kills: { 1: 1, 2: 1, 3: 1 } }, spider: { level: 7, kills: { 1: 1, 2: 1, 3: 1 } }, wolf: { level: 7, kills: { 1: 1, 2: 1, 3: 1, 4: 1 } }, enderman: { level: 3, kills: { 1: 1 } } };
  const m = archer([PLAIN_BOW]); m.slayers = all;
  const kit = buildKit(m);
  assert.deepEqual(kit.weapons.map(w => w.kind).sort(), ['bow', 'bow', 'melee']);
  const pick = key => slayerPlan(m, key, kit, []).tiers[1].best.weapon;
  assert.equal(pick('zombie').id, 'WEAK_SWORD');
  assert.equal(pick('wolf').id, 'WEAK_SWORD');
  assert.equal(pick('spider').kind, 'bow');
  // обычный лук сильнее по цифрам, но Endermen не бьёт
  assert.equal(pick('enderman').id, 'TEST_ENDER_SHORTBOW');
  assert.equal(slayerPlan(m, 'zombie', kit, []).rule.arrows, 'none');
  // без поля arrows (остальные расчёты) луки не участвуют
  assert.equal(bestKit(kit, { hp: 1000, dps: 1, types: [] }).best.weapon.id, 'WEAK_SWORD');
});

test('Ferocity вне Hitshield у Voidgloom делится на 4, Crit Chance у Terminator — на 4', () => {
  const kit = { combatLevel: 50 };
  const st = { strength: 100, crit_damage: 100, crit_chance: 100, attack_speed: 0, ferocity: 100, health: 1000, defense: 0 };
  const w = { damage: 100, kind: 'melee', enchants: {} };
  const full = fight(kit, st, w, { hp: 1e6, dps: 1 });
  const cut = fight(kit, st, w, { hp: 1e6, dps: 1, ferocityMult: 0.25 });
  near(cut.dps / full.dps, 1.25 / 2, 0.01);
  const bow = fight(kit, st, { damage: 100, kind: 'bow', bow: { short: true, cooldown: 0.5, critDiv: 4 }, enchants: {} }, { hp: 1e6, dps: 1 });
  // крит только в четверти выстрелов: средний удар = 0.75 × обычный + 0.25 × крит (×2) = 1.25 обычного, у меча — 2
  near(bow.avg / full.avg, 1.25 / 2, 0.01);
});

test('Smite под Undead-босса советуется и при Sharpness на мече (вики: не взаимоисключающие)', () => {
  const w = { id: 'TEST_SWORD', name: 'Sword', reforge: 'fabled', hpb: 10, enchants: { sharpness: 7 } };
  const hints = upgradeHints({ weapon: { item: w } }, { types: ['undead'] });
  assert.ok(hints.some(h => /^Smite VI/.test(h)), hints.join(' | '));
});
