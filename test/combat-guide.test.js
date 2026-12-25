import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildGuide } from '../src/guides/index.js';

// Маленький справочник: оружие трёх ролей и один боевой сет
const L = (from, role, branch = ['combat']) => ({ stage: { from }, role, branch });
const CAT = {
  items: {
    UNDEAD_SWORD: { id: 'UNDEAD_SWORD', name: 'Undead Sword', kind: 'weapon', rarity: 'COMMON', labels: L('novice', ['melee']) },
    GIANTS_SWORD: { id: 'GIANTS_SWORD', name: "Giant's Sword", kind: 'weapon', rarity: 'LEGENDARY', labels: L('late', ['melee'], ['dungeons']) },
    JUJU_SHORTBOW: { id: 'JUJU_SHORTBOW', name: 'Juju Shortbow', kind: 'weapon', rarity: 'EPIC', labels: L('mid', ['archer'], ['slayer']) },
    TERMINATOR: { id: 'TERMINATOR', name: 'Terminator', kind: 'weapon', rarity: 'LEGENDARY', labels: L('endgame', ['archer'], ['slayer']) },
    HYPERION: { id: 'HYPERION', name: 'Hyperion', kind: 'weapon', rarity: 'LEGENDARY', labels: L('endgame', ['mage'], ['dungeons']) },
    STRONG_DRAGON_CHESTPLATE: { id: 'STRONG_DRAGON_CHESTPLATE', name: 'Strong Dragon Chestplate', kind: 'armor', set: 'STRONG_DRAGON', rarity: 'LEGENDARY', labels: L('mid', ['tank']) },
    FARM_SUIT_CHESTPLATE: { id: 'FARM_SUIT_CHESTPLATE', name: 'Farm Suit Chestplate', kind: 'armor', set: 'FARM_SUIT', rarity: 'COMMON', labels: L('novice', ['farmer'], ['farming']) },
  },
  sources: {}, edges: [],
  nodes: [{ id: 'mob:ZEALOT_MONSTER', kind: 'mob', name: 'Zealot', level: 73, combatXp: 109, panorama: 'combat_3' }, { id: 'mob:VOIDGLOOM_SERAPH_4_BOSS', kind: 'mob', name: 'Voidgloom Seraph IV', level: 655, combatXp: 0 }],
};
const sword = (id, damage, extra = []) => ({ id, uuid: id, name: id, lore: [`§7Damage: §c+${damage}`, ...extra, '§6§lLEGENDARY SWORD'], enchants: {} });
const member = (o = {}) => ({
  skills: { combat: { level: 50, maxLevel: 60, progress: 0.5 } }, slayers: {}, pets: [], magicalPower: 500, dungeons: { catacombs: { level: 30 }, floors: { 6: 1, 7: 1 } },
  inv: { armor: [], equipment: [], wardrobeSets: [], equipmentSets: [], loadouts: [], inventory: o.noWeapon ? [] : [sword('GIANTS_SWORD', 500, ['§7Strength: §c+100'])], enderChest: [], backpacks: {} },
  ...o,
});
const sec = (g, title) => g.sections.find(s => s.title === title);

const bow = (id, damage, extra = []) => ({ id, uuid: id, name: id, lore: [`§7Damage: §c+${damage}`, ...extra, '§5§lEPIC BOW'], enchants: {} });

test('гайд Combat: удар мечом, роль по оружию и «что делать дальше»', () => {
  const g = buildGuide('combat', member(), {}, { catalog: CAT });
  assert.equal(g.status, 'progress');
  assert.match(g.summary, /ближний бой, средний удар ~/);
  const now = sec(g, 'Твой бой сейчас').view.items;
  // удар: (5 + 500) × (1 + 100/100) × (1 + 2.0 за Combat 50) = 3030
  const role = now.find(x => x.key === 'role');
  assert.match(role.name, /Ближний бой/);
  assert.equal(role.facts[0][1].replace(/\s/g, ''), '3030');
  // базовый Crit Chance 30%: совет добрать до 100%
  assert.equal(now.find(x => x.key === 'cc').chip.tone, 'warn');
  assert.ok(g.next.some(n => /Crit Chance до 100%/.test(n.title)));
  assert.match(now.find(x => x.key === 'as').text, /82%/);
  // переключатель ролей: роль игрока первой, ✓ у его меча
  const opts = sec(g, 'Роль и снаряжение').view.options;
  assert.deepEqual(opts.map(o => o.key), ['melee', 'archer', 'mage', 'tank']);
  assert.equal(opts[0].view.items[0].path.find(x => x.id === 'GIANTS_SWORD').own, true);
  assert.ok(opts.every(o => o.view.items.length === 3 && o.view.items[2].path.length));
  // слеерских сетов в броне нет
  assert.ok(opts.every(o => o.view.items[1].path.every(x => !/REVENANT|TARANTULA|MASTIFF|FINAL_DESTINATION/.test(x.id))));
  // пороги Combat пройдены, зоны — из мобов справочника
  assert.equal(sec(g, 'Combat в цифрах').view.tiles.find(x => x.key === 'gate').text, 'все открыты');
  const zones = sec(g, 'Где качать Combat').view.items;
  assert.deepEqual(zones.map(z => z.key), ['end']);
  assert.match(zones[0].facts[0][1], /109/);
  assert.ok(sec(g, 'Куда дальше').view.items.find(x => x.key === 'dg').facts.length);
});

test('гайд Combat: лучник — выстрел считается по луку, Terminator просит 400% Crit Chance', () => {
  const inv = w => ({ slayers: { enderman: { level: 7 } }, inv: { armor: [], equipment: [], wardrobeSets: [], equipmentSets: [], loadouts: [], inventory: [sword('UNDEAD_SWORD', 30), w], enderChest: [], backpacks: {} } });
  const juju = buildGuide('combat', member(inv(bow('JUJU_SHORTBOW', 310, ['§7Strength: §c+40']))), {}, { catalog: CAT });
  assert.match(juju.summary, /лучник, средний выстрел ~/);
  const now = sec(juju, 'Твой бой сейчас').view.items;
  assert.match(now.find(x => x.key === 'role').name, /Лучник/);
  // (5 + 310) × (1 + 40/100) × (1 + 2.0) = 1323
  assert.equal(now.find(x => x.key === 'role').facts[0][1].replace(/\s/g, ''), '1323');
  assert.match(now.find(x => x.key === 'as').text, /Shortbow/);
  assert.equal(sec(juju, 'Роль и снаряжение').view.options[0].key, 'archer');
  assert.equal(sec(juju, 'Combat в цифрах').view.tiles[0].label, 'средний выстрел');
  const term = buildGuide('combat', member(inv(bow('TERMINATOR', 310))), {}, { catalog: CAT });
  assert.ok(term.next.some(n => /Crit Chance до 400%/.test(n.title)));
  // Свободные Tuning Points: шаг говорит, сколько очков вложить в Crit Chance (0,2% за очко)
  const tm = member({ ...inv(bow('TERMINATOR', 310, ['§7Crit Chance: §9+350%'])), magicalPower: 1000, tuning: {} });
  const tstep = buildGuide('combat', tm, {}, { catalog: CAT }).next.find(n => /Crit Chance до 400%/.test(n.title));
  assert.match(tstep.why, /\d+ очк\S* Tuning Points в Crit Chance/);
  assert.match(sec(term, 'Твой бой сейчас').view.items.find(x => x.key === 'cc').chip.text, /400%/);
});

test('гайд Combat: маг, без оружия, гостю и без справочника', () => {
  const mage = buildGuide('combat', member({ inv: { armor: [], equipment: [], wardrobeSets: [], equipmentSets: [], loadouts: [], inventory: [sword('HYPERION', 260)], enderChest: [], backpacks: {} } }), {}, { catalog: CAT });
  assert.equal(sec(mage, 'Твой бой сейчас').view.items.find(x => x.key === 'role').facts, undefined); // удар мага не считаем
  const none = buildGuide('combat', member({ noWeapon: true }), {}, { catalog: CAT });
  assert.ok(none.next.some(n => /Возьми меч/.test(n.title)));
  assert.ok(sec(none, 'Как считается удар'));
  const low = buildGuide('combat', member({ skills: { combat: { level: 10, maxLevel: 60, progress: 0 } } }), {}, { catalog: CAT });
  assert.equal(sec(low, 'Combat в цифрах').view.tiles.find(x => x.key === 'gate').text, 'Combat 12');
  assert.equal(sec(low, 'Где качать Combat').view.items[0].state, 'off');
  const guest = buildGuide('combat', member({ guest: true }), {}, { catalog: CAT });
  assert.equal(guest.next.length, 0);
  assert.equal(sec(guest, 'Твой бой сейчас'), undefined); // чужих чисел гостю не показываем
  assert.equal(sec(guest, 'Combat в цифрах').view.tiles.length, 0);
  assert.ok(sec(guest, 'Роль и снаряжение').view.options.every(o => o.view.items.every(i => i.path.every(x => !x.own))));
  const bare = buildGuide('combat', member(), {}, {});
  assert.equal(bare.status, 'progress');
  assert.equal(sec(bare, 'Роль и снаряжение'), undefined);
});
