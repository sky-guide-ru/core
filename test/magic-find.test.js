import test from 'node:test';
import assert from 'node:assert/strict';
import { combatMf, combatNext, slayerMf, petScoreMf, cinderbatLevel, loreMf, loreMfOn, bestiaryTiers, magicFind, mfAgainstSlayer, chargePlan, MF_CAP } from '../src/calc/magic-find.js';
import { MAGIC_FIND } from '../src/catalog/magic-find.js';

test('Combat: +20 MF к 60 уровню, по брекетам', () => {
  assert.equal(combatMf(0), 0);
  assert.equal(combatMf(10), 1);
  assert.equal(combatMf(47), 13.5);
  assert.equal(combatMf(60), 20);
  assert.equal(combatNext(47), 0.5);
  assert.equal(combatNext(60), 0);
});

test('Slayers: +1 за уровень до 8, на 9-м +2; Vampire — до 4 и +2 на 5-м', () => {
  assert.equal(slayerMf('zombie', 8), 8);
  assert.equal(slayerMf('zombie', 9), 10);
  assert.equal(slayerMf('vampire', 4), 4);
  assert.equal(slayerMf('vampire', 5), 6);
});

test('Pet Score и Cinderbat', () => {
  const t = { 0: { magic_find: 0 }, 10: { magic_find: 1 }, 130: { magic_find: 6 }, 175: { magic_find: 7 } };
  assert.equal(petScoreMf(166, t), 6);
  assert.equal(cinderbatLevel(0), 0);
  assert.equal(cinderbatLevel(3), 3);
  assert.equal(cinderbatLevel(24), 10);
});

test('MF из лора: значок стата и цвета не мешают', () => {
  assert.equal(loreMf(['§7Magic Find: §b+1.5']), 1.5);
  assert.deepEqual(loreMfOn(['§7Grants §b+5 Magic Find §7on §9Sharks§7.']), { mf: 5, on: 'Sharks' });
  assert.deepEqual(loreMfOn(['§6Undead Fortune I', '§7Grants §b+0.5  Magic Find §7against §2', '§2Undead §7mobs.']), { mf: 0.5, on: 'Undead' });
  assert.deepEqual(loreMfOn(['§7Grants §b+0.5  Magic Find §7while on', '§bFishing Islands§7.']), { mf: 0.5, on: 'Fishing Islands' });
  assert.equal(loreMfOn(['§7Strength: §c+10']), null);
});

test('Bestiary: tier по брекетам NEU с потолком', () => {
  const br = Array.from({ length: 25 }, (_, i) => (i + 1) * 10);
  const b = { brackets: { 1: br }, hub: { mobs: [{ name: '§aA', cap: 250, mobs: ['a_1'], bracket: 1 }, { name: '§aB', cap: 250, mobs: ['b_1', 'b_2'], bracket: 1 }] } };
  const r = bestiaryTiers({ a_1: 250, b_1: 70, b_2: 70 }, b);
  assert.equal(r.t15, 1);
  assert.equal(r.t25, 1);
  assert.deepEqual(r.near[0], { name: 'B', tier: 14, kills: 140, need: 150 });
});

test('magicFind: источники, советы по цене за 1 MF, потолок', () => {
  const m = {
    inv: {
      talismans: [{ id: 'ANGUISH_RING', name: 'Anguish Ring', lore: ['§7Magic Find: §b+1'] }],
      inventory: [{ id: 'TERMINATOR', name: 'Terminator ✪✪✪✪✪', enchants: { looting_new: 6 }, lore: [] }],
    },
    skills: { combat: { level: 60 } },
    slayers: { zombie: { name: 'Revenant Horror', level: 9 }, spider: { name: 'Tarantula Broodfather', level: 7 } },
    extras: { leveling: { petScore: 0 }, attributes: [{ id: 'magic_find', n: 3 }] },
    effects: { active: [{ id: 'magic_find', level: 4, roman: 'IV' }] },
    cookie: true,
  };
  const P = { ANGUISH_ARTIFACT: 2e6, ENCHANTMENT_LOOTING_NEW_7: 40e6, SHARD_CINDER_BAT: 50e3 };
  const r = magicFind(m, { price: id => P[id] });
  const by = Object.fromEntries(r.sources.map(s => [s.key, s.mf]));
  assert.equal(by.combat, 20);
  assert.equal(by.accessories, 1);
  assert.equal(by.looting, 20);
  assert.equal(by.cinderbat, 1.5);
  // уровни Slayer — только против своего босса: в итог не входят, показаны отдельно (вики Magic_Find)
  assert.equal(by.slayers, undefined);
  assert.deepEqual(r.slayers, { zombie: 10, spider: 7 });
  assert.deepEqual(r.situational.map(s => [s.label, s.mf, s.on]), [['Zombie Slayer 9', 10, 'Revenant Horror'], ['Spider Slayer 7', 7, 'Tarantula Broodfather']]);
  assert.equal(r.total, 42.5);
  assert.equal(mfAgainstSlayer(r.total, 'zombie', 9), 52.5);
  assert.equal(mfAgainstSlayer(495, 'zombie', 9), MF_CAP);
  assert.equal(r.cap, MF_CAP);
  // Combat, Pet Score, Looting, Cinderbat; Anguish, Pulse, Clover, Codex; Account Upgrades, Divine Gift, Beacon, Necron's Ladder, Diana's Bookshelf (вики Magic_Find)
  assert.equal(r.goal, 20 + 13 + 25 + 5 + (1.5 + 2 + 4 + 1) + (5 + 5 + 2.5 + 1 + 1));
  assert.match(r.sources.find(s => s.key === 'looting').label, /Looting VI на Terminator$/);
  // Дешевле за 1 MF — выше; бесплатные уровни — в конце
  assert.deepEqual(r.next.map(n => n.key), ['cinderbat', 'ANGUISH_ARTIFACT', 'looting']);
  assert.deepEqual(r.temp.map(t => [t.key, t.mf, t.active]), [['cookie', 10, true], ['potion', 10, true], ['cake', 1, false]]);
  assert.equal(magicFind(null), null);
});

test('Pet Score в Magic Find — по нынешним питомцам, как в плане, а не рекорд игры', () => {
  const pets = [{ type: 'BEE', tier: 'EPIC', level: 100, maxLevel: 100 }, { type: 'WOLF', tier: 'LEGENDARY', level: 1, maxLevel: 100 }];
  const label = m => JSON.stringify(magicFind({ skills: {}, slayers: {}, inv: {}, ...m }));
  assert.match(label({ pets, extras: { leveling: { petScore: 30 } } }), /Pet Score 10"/);
  assert.match(label({ pets: [], extras: { leveling: { petScore: 30 } } }), /Pet Score 30"/);
});

const lore = mf => [`§7Magic Find: §b+${mf}`];
const base = { skills: { combat: { level: 60 } }, slayers: {}, inv: {} };

test('Аксессуар с Magic Find лежит не в сумке — совет «положи», а не «купи»; из инвентаря он уже работает', () => {
  const P = { ANGUISH_TALISMAN: 7e6, ANGUISH_RING: 24e6, ANGUISH_ARTIFACT: 49e6, PULSE_RING: 2e6 };
  const o = { price: id => P[id], outside: [{ id: 'ANGUISH_RING', where: 'Backpack 3' }] };
  const ring = { id: 'ANGUISH_RING', name: 'Anguish Ring', lore: lore(1) };
  // содержимое рюкзаков — inv.backpacks (backpackItems — сами рюкзаки)
  const r = magicFind({ ...base, inv: { backpacks: { 2: [ring] } } }, o);
  assert.equal(r.sources.find(s => s.key === 'accessories'), undefined);
  assert.deepEqual([r.next[0].key, r.next[0].mf, r.next[0].cost, r.next[0].put], ['put-ANGUISH_RING', 1, 0, true]);
  assert.match(r.next[0].how, /лежит: Backpack 3\. Положи в Accessory Bag/);
  // дальше по линейке — от того, что уже есть
  assert.deepEqual(r.next.filter(n => /^ANGUISH/.test(n.key)).map(n => [n.key, n.mf]), [['ANGUISH_ARTIFACT', 0.5]]);
  const inv = magicFind({ ...base, inv: { inventory: [ring] } }, o);
  assert.equal(inv.sources.find(s => s.key === 'accessories').mf, 1);
  assert.ok(!inv.next.some(n => n.put));
  // оружие с Looting в рюкзаке тоже видно
  const sword = { id: 'HYPERION', name: 'Hyperion', enchants: { looting_new: 6 }, lore: [] };
  assert.equal(magicFind({ ...base, inv: { backpacks: { 0: [sword] } } }, o).sources.find(s => s.key === 'looting').mf, 20);
});

test('Что не по карману — в конце списка, после бесплатного', () => {
  const o = { price: id => (id === 'FOUR_LEAF_CLOVER' ? 5.5e9 : 1e6) };
  const last = coins => magicFind({ ...base, skills: { combat: { level: 30 } } }, { ...o, coins }).next.map(n => n.key).slice(-2);
  assert.deepEqual(last(25e6), ['combat', 'FOUR_LEAF_CLOVER']);
  assert.deepEqual(last(9e9), ['FOUR_LEAF_CLOVER', 'combat']);
});

test('Inventory API выключен — не советуем купить то, что, может быть, уже есть', () => {
  const o = { price: () => 1e6 };
  const keys = inv => magicFind({ ...base, skills: { combat: { level: 30 } }, inv }, o).next.map(n => n.key);
  assert.ok(keys({}).includes('looting') && keys({}).includes('PULSE_RING'));
  assert.deepEqual(keys({ apiDisabled: true }), ['cinderbat', 'combat']);
  assert.equal(magicFind({ ...base, inv: { apiDisabled: true } }, o).closed, true);
});

test('Pulse Ring: следующая ступень — самой дешёвой зарядкой', () => {
  const { bottles } = MAGIC_FIND.accessories.find(l => l.id === 'PULSE_RING');
  const P = { THUNDER_IN_A_BOTTLE: 0.7e6, STORM_IN_A_BOTTLE: 6.6e6, HURRICANE_IN_A_BOTTLE: 44.4e6, PULSE_RING: 2e6 }, price = id => P[id] || 0;
  // 850 000 заряда: 1 Storm и 7 Thunder дешевле 17 Thunder; 4 000 000 — один Hurricane
  assert.deepEqual(chargePlan(850_000, bottles, price).picks, [{ id: 'STORM_IN_A_BOTTLE', n: 1 }, { id: 'THUNDER_IN_A_BOTTLE', n: 7 }]);
  assert.deepEqual(chargePlan(4_000_000, bottles, price).picks, [{ id: 'HURRICANE_IN_A_BOTTLE', n: 1 }]);
  assert.equal(chargePlan(50_000, bottles, () => 0), null);
  const pulse = n => ({ id: 'PULSE_RING', name: 'Pulse', rarity: 'LEGENDARY', upgrades: n ? [{ id: 'THUNDER_IN_A_BOTTLE', count: n }] : [], lore: [] });
  const row = (n, o = {}) => magicFind({ ...base, inv: { talismans: n == null ? [] : [pulse(n)] } }, { price, ...o }).next.find(x => x.key === 'PULSE_RING');
  assert.deepEqual([row(null).label, row(null).mf, row(null).cost], ['PULSE_RING', 0.5, 2e6]);
  // редкость с Recombobulator выше ступени: ступень — по заряду, а не по редкости
  assert.deepEqual([row(3).label, row(3).mf, row(3).cost], ['Pulse Relic', 0.5, 6.6e6 + 7 * 0.7e6]);
  assert.equal(row(20).label, 'Pulse Heirloom');
  assert.equal(row(100), undefined);
  // Ironman: без цен — сколько бутылок добыть
  assert.match(row(0, { price: () => 0, noMarket: true }).how, /3 × THUNDER_IN_A_BOTTLE/);
});

test('Ironman: «бесплатно» — только своё; ставки на аукционе Shen — после всего, осколок Cinderbat — охотой', () => {
  const HINT = { FOUR_LEAF_CLOVER: { kind: 'other', fact: true, text: "Shen's Auction: ставка монетами" }, 'LOOTING_NEW;6': { kind: 'shop', text: 'обменять у NPC Einary: North Star ×25' }, 'ATTRIBUTE_SHARD_MAGIC_FIND;1': { kind: 'drop', text: 'охота: Cinderbat' } };
  const talisman = { id: 'ANGUISH_TALISMAN', name: 'Anguish Talisman', lore: lore(0.5) };
  const r = magicFind({ ...base, skills: { combat: { level: 30 } }, inv: { backpacks: { 0: [talisman] } } }, { price: () => 0, noMarket: true, obtain: id => HINT[id] || { kind: 'other', text: 'добыть самому' } });
  const by = Object.fromEntries(r.next.map(n => [n.key, n]));
  assert.deepEqual(r.next.filter(n => n.free).map(n => n.key), ['put-ANGUISH_TALISMAN']);
  assert.equal(r.next[0].key, 'put-ANGUISH_TALISMAN');
  assert.equal(r.next.at(-1).key, 'FOUR_LEAF_CLOVER');
  assert.equal(by.looting.how, 'обменять у NPC Einary: North Star ×25');
  assert.equal(by.cinderbat.how, 'охота: Cinderbat');
  // Stranded: туда, где живёт Cinderbat, режим не пускает — такого совета нет
  const st = magicFind(base, { price: () => 0, noMarket: true, obtain: id => (id === 'ATTRIBUTE_SHARD_MAGIC_FIND;1' ? { kind: 'other', closed: true, text: 'не добыть' } : null) });
  assert.ok(!st.next.some(n => n.key === 'cinderbat'));
});

test("Beastslayer's Codex: Magic Find только у Mythic, показываем за одну ступень до него", () => {
  const codex = rarity => ({ id: 'BEASTSLAYERS_CODEX', name: "Beastslayer's Codex", rarity, lore: rarity === 'MYTHIC' ? lore(1) : [] });
  const row = (ms, items = []) => magicFind({ ...base, bestiaryMilestone: ms, inv: { talismans: items } }, { price: () => 0 }).next.find(n => n.key === 'BEASTSLAYERS_CODEX');
  assert.equal(row(180, [codex('RARE')]), undefined);
  assert.match(row(262, [codex('LEGENDARY')]).how, /Bestiary Milestone 300, сейчас 262/);
  assert.match(row(305, [codex('LEGENDARY')]).how, /подержи в инвентаре/);
  assert.match(row(305).how, /забери у Bramass Beastslayer/);
  assert.match(row(262).how, /забери у Bramass Beastslayer: Mythic он станет на Bestiary Milestone 300, сейчас 262/);
  // бесплатно — только когда веха уже есть
  assert.deepEqual([row(262).free, row(262, [codex('LEGENDARY')]).free, row(305).free, row(305, [codex('LEGENDARY')]).free], [undefined, undefined, true, true]);
  assert.equal(row(305, [codex('MYTHIC')]), undefined);
});

test('Чего нет в профиле: с условием и полной ценой; Bucket of Dye Magic Find не даёт', () => {
  const r = magicFind(base, { price: id => ({ NECRONS_LADDER: 139e6 })[id] });
  const by = Object.fromEntries(r.hidden.map(h => [h.key, h]));
  assert.deepEqual(Object.keys(by), ['account', 'divine_gift', 'beacon', 'necron_ladder', 'dianas_bookshelf']);
  // Divine Gift не продают на аукционе: цена — Regalia Room, за все пять
  assert.equal(by.divine_gift.cost, 5 * 20e6);
  assert.match(by.divine_gift.note, /^\+1 за каждый съеденный, до 5\. Regalia Room: 20 млн за штуку, вход с Shen's Regalia$/);
  assert.equal(by.account.cost, 0);
  assert.match(by.account.note, /бесплатно у Elizabeth: 5 уровней, всего 31 дн\./);
  assert.match(by.necron_ladder.note, /3 Necron's Handle/);
  assert.match(by.dianas_bookshelf.note, /6 книг Chimera I с Minos Inquisitor/);
  assert.equal(r.hiddenMf, 14.5);
});

test('Looting (Legacy) Magic Find не даёт; торт, атрибуты на мобов и порог Pet Score видны', () => {
  const m = { ...base, inv: { enderChest: [{ id: 'LIVID_DAGGER', name: 'Livid Dagger', enchants: { looting: 3, luck: 5 }, lore: [] }] },
    effects: { active: [], cakes: [{ key: 'cake_magic_find', stat: 'magic_find', amount: 1 }] },
    extras: { attributes: [{ id: 'humanoid_ruler', n: 6 }] } };
  const items = new Map([['ATTRIBUTE_SHARD_HUMANOID_RULER;1', { rarity: 'RARE', lore: ['§6Undead Fortune I', '§7Grants §b+0.5  Magic Find §7against §2', '§2Undead §7mobs.'] }]]);
  const petScore = { mf: 6, next: { need: 175, mf: 7, left: 9 }, plan: { enough: true, cost: 5e6, picks: ['Bee', 'Rock', 'Wolf', 'Bat'].map(name => ({ name })) } };
  const r = magicFind(m, { price: id => ({ ENCHANTMENT_LOOTING_NEW_6: 3e5 })[id], items, petScore });
  assert.equal(r.sources.find(s => s.key === 'looting'), undefined);
  assert.equal(r.next.find(n => n.key === 'looting').mf, 20);
  assert.equal(r.temp.find(t => t.key === 'cake').active, true);
  assert.deepEqual(r.situational, [{ id: 'ATTRIBUTE_SHARD_HUMANOID_RULER;1', icon: 'ATTRIBUTE_SHARD_HUMANOID_RULER;1', label: 'Undead Fortune III', mf: 1.5, on: 'Undead' }]);
  const ps = r.next.find(n => n.key === 'pet_score');
  assert.deepEqual([ps.label, ps.mf, ps.cost, ps.how], ['Pet Score 175', 1, 5e6, 'купить питомцев: Bee, Rock, Wolf и ещё 1']);
});
