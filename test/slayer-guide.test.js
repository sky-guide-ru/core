import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildGuide } from '../src/guides/index.js';
import { levelUnlocks, tierDrops, spawnedMobs, stagesView, dropUses, dropUsesBy } from '../src/guides/catalog-kit.js';
import { ownercatMember, PRICES } from './fixtures/ownercat.js';
import { moneyView } from '../src/guides/slayer-view.js';
import { ownsItem } from '../src/advisor/lib/util.js';

// Маленький справочник: два тира босса, дроп с требованием уровня, рецепт за уровень, вещь Dungeons из дропа
const st = from => ({ stage: { from }, branch: ['slayer'] });
const CAT = {
  items: {
    REVENANT_FLESH: { id: 'REVENANT_FLESH', name: 'Revenant Flesh', kind: 'material', rarity: 'UNCOMMON', sources: ['d1'] },
    SCYTHE_BLADE: { id: 'SCYTHE_BLADE', name: 'Scythe Blade', kind: 'material', rarity: 'LEGENDARY', sources: ['d2'] },
    REVENANT_SWORD: { id: 'REVENANT_SWORD', name: 'Revenant Falchion', kind: 'weapon', rarity: 'RARE', sources: ['c1'], labels: st('mid') },
    REAPER_SCYTHE: { id: 'REAPER_SCYTHE', name: 'Reaper Scythe', kind: 'weapon', rarity: 'LEGENDARY', sources: ['c2'], labels: { stage: { from: 'late' }, branch: ['combat', 'dungeons', 'slayer'] } },
    REVENANT_CHESTPLATE: { id: 'REVENANT_CHESTPLATE', name: 'Revenant Chestplate', kind: 'armor', set: 'REVENANT', rarity: 'EPIC', sources: ['c3'], labels: st('mid') },
    REVENANT_BOOTS: { id: 'REVENANT_BOOTS', name: 'Revenant Boots', kind: 'armor', set: 'REVENANT', rarity: 'EPIC', sources: ['c4'], labels: st('mid') },
  },
  sources: {
    d1: { kind: 'drop', output: 'REVENANT_FLESH', by: 'REV_1', chance: 1, extra: ['Drop Count: x1-2'] },
    d1b: { kind: 'drop', output: 'REVENANT_FLESH', by: 'REV_2', chance: 1, extra: ['Drop Count: x4-8'] },
    d2: { kind: 'drop', output: 'SCYTHE_BLADE', by: 'REV_2', chance: 0.002, req: 'Zombie Slayer 7' },
    c1: { kind: 'craft', output: 'REVENANT_SWORD', inputs: [{ id: 'REVENANT_FLESH', count: 64 }], req: 'Requires: Zombie Slayer 3' },
    c2: { kind: 'craft', output: 'REAPER_SCYTHE', inputs: [{ id: 'SCYTHE_BLADE', count: 1 }], req: 'Requires: Zombie Slayer VII' },
    c3: { kind: 'craft', output: 'REVENANT_CHESTPLATE', inputs: [{ id: 'REVENANT_FLESH', count: 64 }], req: 'Requires: Zombie Slayer 5' },
    c4: { kind: 'craft', output: 'REVENANT_BOOTS', inputs: [{ id: 'REVENANT_FLESH', count: 64 }] },
  },
  nodes: {},
  edges: [
    { from: 'slayer_boss:zombie:1', to: 'mob:REV_1', type: 'spawns' },
    { from: 'slayer_boss:zombie:2', to: 'mob:REV_2', type: 'spawns' },
    { from: 'slayer:zombie:4', to: 'item:REVENANT_CHESTPLATE', type: 'requires' },
  ],
};

test('catalog-kit: тиры босса, дроп с требованием, рецепты за уровни, куда идёт дроп', () => {
  const mobs = spawnedMobs(CAT, 'slayer_boss:zombie:');
  assert.deepEqual(mobs.map(m => m.tier), [1, 2]);
  const drops = tierDrops(CAT, mobs);
  const blade = drops.find(d => d.id === 'SCYTHE_BLADE');
  assert.equal(blade.from, 2);
  assert.equal(blade.req, 'Zombie Slayer 7');
  assert.equal(drops.find(d => d.id === 'REVENANT_FLESH').from, 1);
  const un = levelUnlocks(CAT, { node: 'slayer:zombie', label: 'Zombie', fallback: { 1: ['WAND_OF_HEALING'] } });
  assert.deepEqual(un[3].recipes, ['REVENANT_SWORD']);
  assert.deepEqual(un[7].recipes, ['REAPER_SCYTHE']);   // римские цифры
  assert.deepEqual(un[5].recipes, ['REVENANT_CHESTPLATE']);
  assert.deepEqual(un[4].wear, ['REVENANT_CHESTPLATE']); // носить — с 4, крафт — с 5
  assert.deepEqual(un[1].recipes, ['WAND_OF_HEALING']);  // ручные данные, когда справочник не знает
  assert.ok(dropUses(CAT, ['SCYTHE_BLADE']).some(u => u.id === 'REAPER_SCYTHE'));
});

test('catalog-kit: путь по этапам — броня одним комплектом, своё отмечено', () => {
  const ctx = { catalog: CAT, has: id => id === 'REVENANT_BOOTS' };
  const v = stagesView(ctx, ['REVENANT_SWORD', 'REVENANT_CHESTPLATE', 'REVENANT_BOOTS', 'REAPER_SCYTHE'], { here: 'mid' });
  const mid = v.stages.find(s => s.key === 'mid');
  assert.equal(mid.count, 2);
  assert.equal(mid.items.find(i => i.kind === 'armor').own, true);
  assert.equal(v.here, 'mid');
});

test('catalog-kit: путь по этапам — Fragged-версия (STARRED_X) не повторяет вещь и не делает из шлема «комплект»', () => {
  const helm = (id, from) => ({ id, name: 'Warden Helmet', kind: 'armor', rarity: 'LEGENDARY', sources: [], labels: st(from) });
  const boots = (id, set) => ({ ...CAT.items.REVENANT_BOOTS, id, set });
  const C = { ...CAT, items: { ...CAT.items,
    WARDEN_HELMET: helm('WARDEN_HELMET', 'endgame'), STARRED_WARDEN_HELMET: helm('STARRED_WARDEN_HELMET', 'late'),
    STARRED_REVENANT_CHESTPLATE: { ...CAT.items.REVENANT_CHESTPLATE, id: 'STARRED_REVENANT_CHESTPLATE', set: 'STARRED_REVENANT' },
    STARRED_REVENANT_BOOTS: boots('STARRED_REVENANT_BOOTS', 'STARRED_REVENANT'),
  } };
  // своё: у игрока только Fragged-шлем, а он считается той же вещью (guides/index.js, has → ownsItem)
  const owned = new Set(['STARRED_WARDEN_HELMET']);
  const ctx = { catalog: C, has: id => ownsItem(owned, id) };
  const ids = ['REVENANT_CHESTPLATE', 'REVENANT_BOOTS', 'STARRED_REVENANT_CHESTPLATE', 'STARRED_REVENANT_BOOTS', 'WARDEN_HELMET', 'STARRED_WARDEN_HELMET'];
  const v = stagesView(ctx, ids);
  const all = v.stages.flatMap(s => s.items.map(i => ({ ...i, stage: s.key })));
  assert.equal(all.filter(i => i.name === 'Revenant (комплект)').length, 1, 'комплект Fragged-брони второй раз не показан');
  const w = all.filter(i => i.id === 'WARDEN_HELMET');
  assert.equal(w.length, 1);
  assert.equal(w[0].name, 'Warden Helmet', 'шлем и его Fragged-версия — не «комплект»');
  assert.equal(w[0].more, undefined);
  assert.equal(w[0].stage, 'endgame', 'этап — самой вещи, а не её Fragged-версии');
  assert.equal(w[0].own, true);
  assert.equal(v.total, 2);
  // без X в списке Fragged-версия остаётся
  const only = stagesView({ catalog: C }, ['STARRED_WARDEN_HELMET']);
  assert.deepEqual(only.stages.flatMap(s => s.items.map(i => i.id)), ['STARRED_WARDEN_HELMET']);
  // X в списке, но сам в путь не попадает (нет этапа или другой вид) — Fragged-версия остаётся
  const C2 = { ...C, items: { ...C.items, WARDEN_HELMET: { ...C.items.WARDEN_HELMET, labels: { stage: null } } } };
  assert.deepEqual(stagesView({ catalog: C2 }, ['WARDEN_HELMET', 'STARRED_WARDEN_HELMET']).stages.flatMap(s => s.items.map(i => i.id)), ['STARRED_WARDEN_HELMET']);
  const C3 = { ...C, items: { ...C.items, STARRED_WARDEN_HELMET: { ...C.items.STARRED_WARDEN_HELMET, kind: 'weapon' }, WARDEN_HELMET: { ...C.items.WARDEN_HELMET, kind: 'tool' } } };
  assert.deepEqual(stagesView({ catalog: C3 }, ['WARDEN_HELMET', 'STARRED_WARDEN_HELMET']).stages.flatMap(s => s.items.map(i => i.id)), ['STARRED_WARDEN_HELMET']);
});

test('гайд Revenant: со справочником — карточки, без него — старые секции', () => {
  const m = ownercatMember();
  const deps = { priceOf: id => PRICES[id] || 0 };
  const types = g => g.sections.map(s => s.view?.type).filter(Boolean);
  const old = buildGuide('slayer-zombie', m, {}, deps);
  assert.ok(!types(old).includes('drops'));
  assert.ok(types(old).includes('stats') && types(old).includes('tiles'));
  const g = buildGuide('slayer-zombie', m, {}, { ...deps, catalog: CAT });
  assert.ok(types(g).includes('drops') && types(g).includes('stages'));
  const drops = g.sections.find(s => s.view?.type === 'drops').view;
  assert.equal(drops.items.find(i => i.id === 'SCYTHE_BLADE').need, 'Zombie Slayer 7');
  // у секций с карточками остаются строки для SEO
  for (const s of g.sections) if (s.view && s.kind === 'table') assert.ok(Array.isArray(s.rows));
});

test('гайд Revenant: «Куда идёт дроп» по материалам и «Деньги» расчётом с босса', () => {
  const uses = dropUsesBy(CAT, ['SCYTHE_BLADE', 'REVENANT_FLESH']);
  assert.deepEqual(uses.find(u => u.id === 'SCYTHE_BLADE').uses, [{ id: 'REAPER_SCYTHE', count: 1, through: null }]);
  assert.equal(uses.find(u => u.id === 'REVENANT_FLESH').uses.find(u => u.id === 'REVENANT_SWORD').count, 64);
  const ctx = { catalog: CAT, price: id => ({ REVENANT_FLESH: 100, SCYTHE_BLADE: 1e7 })[id] || 0 };
  const rows = tierDrops(CAT, spawnedMobs(CAT, 'slayer_boss:zombie:'));
  const v = moneyView(ctx, { rows, tier: 2, questCost: 1000 });
  // Flesh: 6 шт. × 100 = 600; Blade: 0,002 × 10 млн = 20 000
  assert.equal(v.items[0].key, 'SCYTHE_BLADE');
  assert.match(v.head[0].value, /20,6/);
  assert.equal(moneyView({ ...ctx, m: { gameMode: 'ironman' } }, { rows, tier: 2, questCost: 0 }), null); // без рынка цен нет
  // Magic Find +100 удваивает весь дроп (0.27.3): Blade 40 000 + Flesh 1 200
  const mine = moneyView(ctx, { rows, tier: 2, questCost: 1000, mf: 100, mine: true, compare: { rows, tier: 2, questCost: 0 } });
  assert.match(mine.head[0].value, /41,2/);
  assert.equal(mine.head.length, 5); // дроп, квест, чистыми, сравнение с другим тиром, Magic Find
});

// ---------- «Что надеть» и шаги по своим вещам: оружие — тексты игры (NEU), броня — с нужными числами ----------
const LORE = JSON.parse(fs.readFileSync(new URL('./fixtures/neu-combat.json', import.meta.url))).weapons;
const NAME = { HEARTFIRE_DAGGER: 'Pyrochaos Dagger', HEARTMAW_DAGGER: 'Deathripper Dagger', REAPER_SWORD: 'Reaper Falchion', ASPECT_OF_THE_DRAGON: 'Aspect of the Dragons' };
const BLADE = id => ({ id, uuid: id, name: NAME[id] || id, lore: LORE[id] || LORE.HEARTMAW_DAGGER, enchants: {} });
const WEAR = ([health, defense, strength, crit]) => ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS']
  .map(s => ({ id: `TEST_${s}`, name: `Test ${s}`, lore: [`§7Health: §a+${health}`, `§7Defense: §a+${defense}`, `§7Strength: §c+${strength}`, `§7Crit Damage: §c+${crit}%`, `§6§lLEGENDARY ${s}`] }));
function hunter(key, slayer, weapons, o = {}) {
  const done = { zombie: 2, spider: 2, wolf: 4, enderman: 3 }; // победы, которые открывают следующего босса
  return {
    skills: { combat: { level: 50 } }, gameMode: o.mode || 'normal', pets: [], collections: {}, dungeons: { catacombs: { level: 30 }, floors: { 7: 1 } },
    slayers: { ...Object.fromEntries(Object.entries(done).map(([k, t]) => [k, { level: 9, kills: { [t]: 9 } }])), [key]: { maxLevel: 9, xp: 1000, xpForNext: 20000, attempts: { ...slayer.kills }, ...slayer } },
    inv: { armor: WEAR(o.stats || [300, 200, 50, 0]), equipment: [], wardrobeSets: [], equipmentSets: [], loadouts: [], inventory: weapons.map(BLADE), enderChest: [], backpacks: { 0: (o.owned || []).map(id => ({ id, name: id, lore: [], enchants: {} })) } },
  };
}
const read = (key, m, deps = {}) => {
  const g = buildGuide(`slayer-${key}`, m, {}, { priceOf: () => 0, ...deps }), part = t => g.sections.find(s => s.title.startsWith(t)), text = c => c?.text ?? c;
  return { step: re => g.next.find(n => re.test(n.title)), wear: T => part('Что надеть').rows[T - 1].map(text), hints: part('Что улучшить'), daggers: part('Кинжалы')?.items, all: JSON.stringify([g.next, part('Что надеть'), part('Что улучшить'), part('Кинжалы')]) };
};

test('гайд слеера: бой длиннее срока босса — время и срок рядом, пройденные тиры без оценок', () => {
  const g = read('wolf', hunter('wolf', { level: 6, kills: { 3: 10 } }, ['ASPECT_OF_THE_DRAGON']));
  assert.deepEqual([g.wear(3)[1], g.wear(3)[5]], ['уже проходишь', '—']);
  assert.equal(g.wear(4)[1], 'пока не потянуть', 'время боя сказано один раз — в последней колонке');
  assert.match(g.wear(4)[5], /^урон: бой ~\d+ мин, а босс исчезает через 4 мин$/);
  assert.match(g.step(/^T4 по твоим статам: пока не потянуть/).why, /не хватает урона.* По расчёту бой ~\d+ мин, а босс исчезает через 4 мин\./);
  assert.match(g.step(/боссов T3$/).title, /6 → 7/, 'фармить — тир, который проходится');
});

test('гайд слеера: статов хватает, а попытки неудачные — дело в механиках, а не в вещах', () => {
  const g = read('zombie', hunter('zombie', { level: 7, kills: { 3: 10, 4: 40 }, attempts: { 4: 40, 5: 6 } }, ['REAPER_SWORD'], { stats: [900, 400, 400, 200] }));
  assert.match(g.wear(5)[1], /^тяжело · бой ~\d+ с$/);
  assert.equal(g.wear(5)[5], 'статов хватает, но побед 0 из 6 попыток: разбери механики босса');
  const s = g.step(/^T5: статов хватает, разбери механики/);
  assert.match(s.why, /^На T5 пока побед 0 из 6 попыток\..*TNT/, 'и какие механики — из таблицы тиров');
  assert.match(g.hints.note, /^Статов на T5 хватает, дело в механиках босса/);
  assert.match(g.step(/боссов T4$/).why, /T4 даёт 500/);
});

const PAIR = { FIREDUST_DAGGER: ['Firedust Dagger', 1.2e6], MAWDUST_DAGGER: ['Twilight Dagger', 1e6], BURSTFIRE_DAGGER: ['Kindlebane Dagger', 7e6], BURSTMAW_DAGGER: ['Mawdredge Dagger', 9e6], HEARTFIRE_DAGGER: ['Pyrochaos Dagger', 5e7], HEARTMAW_DAGGER: ['Deathripper Dagger', 4e7] };
const DAGGER_DEPS = { priceOf: id => PAIR[id]?.[1] || 0, itemName: id => PAIR[id]?.[0] || id };

test('гайд Blaze: не хватает одного кинжала из пары — сказано какого, для каждого тира', () => {
  const deps = DAGGER_DEPS, strong = { stats: [2000, 1500, 600, 500] };
  const one = read('blaze', hunter('blaze', { level: 7, kills: { 1: 10 } }, ['HEARTFIRE_DAGGER', 'ASPECT_OF_THE_DRAGON'], strong), deps);
  assert.match(one.wear(2)[1], /^нет второго кинжала · с ним: /);
  assert.equal(one.wear(2)[3], 'Pyrochaos Dagger и Twilight Dagger (Blaze 2)');
  assert.match(one.wear(4)[5], /^сначала Deathripper Dagger: ~40 млн/);
  assert.ok(one.step(/^Возьми второй кинжал: Twilight Dagger$/));
  assert.deepEqual(one.daggers.map(d => [d.current, d.text.at(-1).match(/Не хватает ([A-Z]\w+)/)?.[1]]), [[true, 'Twilight'], [true, 'Mawdredge'], [true, 'Deathripper']]);
  // тир не потянуть и с парой — сначала статы, кинжал потом
  const weak = read('blaze', hunter('blaze', { level: 7, kills: { 1: 10 } }, ['HEARTFIRE_DAGGER', 'ASPECT_OF_THE_DRAGON']), deps);
  assert.equal(weak.wear(4)[5], 'сначала урон и живучесть, потом Deathripper Dagger: ~40 млн');
  assert.ok(weak.step(/^T2 пока рано: сначала урон, потом второй кинжал$/) && !weak.step(/^Возьми/));
  // пара из разных ступеней тоже пара: младшие не нужны, а до T4 не хватает только старшего
  const mixed = read('blaze', hunter('blaze', { level: 7, kills: { 1: 10 } }, ['HEARTFIRE_DAGGER', 'BURSTMAW_DAGGER']), deps);
  assert.ok(!mixed.step(/^Возьми/) && !/нет (пары|второго)/.test(mixed.wear(2)[1]));
  assert.deepEqual(mixed.daggers.map(d => d.done), [true, true, false]);
  // до 2 уровня кинжалы в руки не взять
  const early = read('blaze', hunter('blaze', { level: 1, kills: { 1: 5 } }, ['ASPECT_OF_THE_DRAGON'], strong), deps);
  assert.ok(early.step(/^На 2 уровне возьми Firedust и Twilight Dagger$/));
  assert.deepEqual(early.daggers.map(d => d.current), [false, false, false]);
});

test('гайд Blaze: T2 не потянуть и с парой кинжалов — сначала урон, а не покупка', () => {
  const at = (level, stats) => { const m = hunter('blaze', { level, kills: { 1: 10 } }, ['ASPECT_OF_THE_DRAGON'], { stats }); m.purse = 5e7; return read('blaze', m, DAGGER_DEPS); };
  for (const level of [1, 3]) {
    const g = at(level, [500, 300, 50, 50]);
    assert.match(g.wear(2)[1], /с ней: пока не потянуть$/);
    assert.equal(g.wear(2)[5], 'сначала урон, потом кинжалы: ~2,2 млн за пару');
    assert.match(g.step(/^T2 пока рано: сначала урон, потом кинжалы$/).why, /^И с парой Firedust Dagger и Twilight Dagger T2 .*не хватает урона/);
    assert.ok(!g.step(/возьми/i));
  }
  // хватает уже с первой парой — её и советуем, с ценой шага
  const ready = at(3, [500, 300, 400, 300]).step(/^Возьми Firedust и Twilight Dagger$/);
  assert.equal(ready.cost, 2.2e6);
  assert.match(ready.why, /T2 с ними по твоим статам — (легко|посильно|тяжело)/);
  // с первой парой не потянуть, а открытая уровнем посильнее тянет: дело в кинжалах, а не в статах
  const better = at(4, [500, 300, 100, 100]);
  assert.match(better.step(/^Возьми Kindlebane Dagger и Mawdredge Dagger$/).why, /С парой послабее T2 пока не потянуть/);
  assert.equal(better.wear(2)[3], 'Kindlebane Dagger и Mawdredge Dagger (Blaze 4)');
});

test('гайд Blaze: инвентарь закрыт в API — кинжалы могут и быть, купить их не советуем', () => {
  const m = { ...hunter('blaze', { level: 7, kills: { 1: 10 } }, []), inv: { apiDisabled: true } };
  const g = buildGuide('slayer-blaze', m, {}, DAGGER_DEPS);
  assert.ok(g.next.length && !g.next.some(s => /кинжал|Dagger/.test(s.title)), JSON.stringify(g.next.map(s => s.title)));
});

test('гайд Vampire: T4 открывает и Combat 15 — до него не зовём пробовать', () => {
  const at = combat => { const m = hunter('vampire', { level: 3, maxLevel: 5, kills: { 1: 5, 2: 5, 3: 8 } }, []); m.skills.combat.level = combat; return buildGuide('slayer-vampire', m, {}, { priceOf: () => 0 }).next.map(s => s.title); };
  assert.ok(!at(12).some(t => /T4/.test(t)), JSON.stringify(at(12)));
  assert.ok(at(15).some(t => /^Пробуй T4: в 2 раза больше опыта за босса$/.test(t)), JSON.stringify(at(15)));
});

test('гайд слеера без рынка (Ironman): цен и Auction House нет, вместо них — как добыть', () => {
  const recipe = { kind: 'craft', output: 'REAPER_CHESTPLATE', inputs: [{ id: 'REVENANT_CHESTPLATE', count: 1 }, { id: 'REVENANT_VISCERA', count: 64 }], req: 'Requires: Zombie Slayer 7' };
  const cat = { ...CAT, items: { ...CAT.items, REAPER_CHESTPLATE: { id: 'REAPER_CHESTPLATE', name: 'Reaper Chestplate', kind: 'armor', set: 'REAPER', rarity: 'LEGENDARY', sources: ['c5'], labels: st('late') } }, sources: { ...CAT.sources, c5: recipe } };
  const neu = (id, name, o = {}) => [id, { id, name, nameEn: name, lore: [], ...o }];
  const items = new Map([neu('REVENANT_CHESTPLATE', 'Revenant Chestplate'), neu('REVENANT_VISCERA', 'Revenant Viscera'),
    neu('REAPER_CHESTPLATE', 'Reaper Chestplate', { crafttext: 'Requires: Zombie Slayer 7', recipe: { B2: 'REVENANT_CHESTPLATE:1', C2: 'REVENANT_VISCERA:64' } })]);
  const deps = { priceOf: () => 1e6, catalog: cat, items }, sl = { level: 7, kills: { 3: 10, 4: 40 } };
  const iron = read('zombie', hunter('zombie', sl, ['REAPER_SWORD'], { mode: 'ironman' }), deps), normal = read('zombie', hunter('zombie', sl, ['REAPER_SWORD']), deps);
  assert.match(normal.step(/^Уже открыто 7 уровнем/).why, /^Цена на рынке: .*1 млн/);
  const s = iron.step(/^Уже открыто 7 уровнем/);
  assert.match(s.why, /Reaper Chestplate — скрафтить: .*Revenant Viscera ×64 \(нужно: Zombie Slayer 7\)/);
  assert.ok(!s.cost && !/рынк/.test(s.why));
  assert.ok(normal.hints.items.some(i => /~1 млн/.test(i.title)) && !iron.hints.items.some(i => /~|млн/.test(i.title)), 'в подсказках тоже');
  const blaze = read('blaze', hunter('blaze', { level: 3, kills: { 1: 10 } }, ['ASPECT_OF_THE_DRAGON'], { mode: 'ironman' }), deps);
  assert.ok(!/Auction House|за пару/.test(blaze.all));
  // Revenant Chestplate уже ушла в Reaper Chestplate: взять её «заново» не предлагаем
  assert.ok(normal.step(/^Уже открыто 5 уровнем: .*Revenant Chestplate/));
  const has = read('zombie', hunter('zombie', sl, ['REAPER_SWORD'], { owned: ['REAPER_CHESTPLATE'] }), deps);
  assert.ok(!has.step(/^Уже открыто 5 уровнем: .*Revenant Chestplate/));
});
