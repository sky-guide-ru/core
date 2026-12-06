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
    HYPERION: { id: 'HYPERION', name: 'Hyperion', kind: 'weapon', rarity: 'LEGENDARY', labels: L('endgame', ['mage'], ['dungeons']) },
    STRONG_DRAGON_CHESTPLATE: { id: 'STRONG_DRAGON_CHESTPLATE', name: 'Strong Dragon Chestplate', kind: 'armor', set: 'STRONG_DRAGON', rarity: 'LEGENDARY', labels: L('mid', ['tank']) },
    FARM_SUIT_CHESTPLATE: { id: 'FARM_SUIT_CHESTPLATE', name: 'Farm Suit Chestplate', kind: 'armor', set: 'FARM_SUIT', rarity: 'COMMON', labels: L('novice', ['farmer'], ['farming']) },
  },
  sources: {}, nodes: {}, edges: [],
};
const sword = (id, damage, extra = []) => ({ id, uuid: id, name: id, lore: [`§7Damage: §c+${damage}`, ...extra, '§6§lLEGENDARY SWORD'], enchants: {} });
const member = (o = {}) => ({
  skills: { combat: { level: 50, maxLevel: 60, progress: 0.5 } }, slayers: {}, pets: [], magicalPower: 500, dungeons: { catacombs: { level: 30 }, floors: { 6: 1, 7: 1 } },
  inv: { armor: [], equipment: [], wardrobeSets: [], equipmentSets: [], loadouts: [], inventory: o.noWeapon ? [] : [sword('GIANTS_SWORD', 500, ['§7Strength: §c+100'])], enderChest: [], backpacks: {} },
  ...o,
});
const sec = (g, title) => g.sections.find(s => s.title === title);

test('гайд Combat: числа игрока в статах, формуле и «что делать дальше»', () => {
  const g = buildGuide('combat', member(), {}, { catalog: CAT });
  assert.equal(g.status, 'progress');
  assert.match(g.summary, /средний удар ~/);
  const stats = sec(g, 'Статы: что они дают').view.items;
  assert.equal(stats.length, 9);
  assert.match(stats.find(x => x.key === 'strength').facts[0][1], /к среднему удару/);
  // базовый Crit Chance 30%: совет добрать до 100% и полоска
  assert.equal(stats.find(x => x.key === 'cc').chip.tone, 'warn');
  assert.ok(g.next.some(n => /Crit Chance до 100%/.test(n.title)));
  // удар: (5 + 500) × (1 + 100/100) × (1 + 2.0 за Combat 50) = 3030
  const crit = sec(g, 'Как считается удар').view.items.find(x => x.key === 'f3');
  assert.equal(crit.facts[0][1].replace(/\s/g, ''), '3030');
  // роль по оружию игрока и ✓ в цепочке
  assert.equal(sec(g, 'Роли: кем играть').view.items.find(x => x.key === 'melee').chip.tone, 'good');
  assert.equal(sec(g, 'Оружие по ролям').view.items[0].path.find(x => x.id === 'GIANTS_SWORD').own, true);
  // «всё оружие по этапам» — из справочника, по ролям; фермерская броня в боевую не попадает
  assert.equal(sec(g, 'Все луки по этапам').view.total, 1);
  assert.equal(sec(g, 'Вся боевая броня по этапам').view.total, 1);
  assert.ok(sec(g, 'Чем поднимать статы').view.items.find(x => x.key === 'acc').facts[0][1]);
});

test('гайд Combat: без оружия, гостю и без справочника', () => {
  const none = buildGuide('combat', member({ noWeapon: true }), {}, { catalog: CAT });
  assert.ok(none.next.some(n => /Возьми меч/.test(n.title)));
  const guest = buildGuide('combat', member({ guest: true }), {}, { catalog: CAT });
  assert.equal(guest.next.length, 0);
  assert.equal(sec(guest, 'Статы: что они дают').view.items[0].value, undefined); // чужих чисел гостю не показываем
  const bare = buildGuide('combat', member(), {}, {});
  assert.equal(bare.status, 'progress');
  assert.equal(sec(bare, 'Оружие по ролям'), undefined);
});

test('гайд Combat: броня лучника отдельно от ближнего боя, надетый Hot Terror отмечен в роли «Лучник»', () => {
  const piece = slot => ({ id: `HOT_TERROR_${slot}`, uuid: `t-${slot}`, name: `Hot Terror ${slot}`, lore: ['§6§lLEGENDARY'], enchants: {} });
  const m = member();
  m.inv.armor = ['BOOTS', 'LEGGINGS', 'CHESTPLATE', 'HELMET'].map(piece);
  const chains = sec(buildGuide('combat', m, {}, { catalog: CAT }), 'Броня по ролям').view.items;
  const by = k => chains.find(x => x.key === k);
  assert.deepEqual(chains.map(x => x.key), ['start', 'melee', 'archer', 'mage', 'tank']);
  // Terror — только у лучника, Crimson — только у ближнего боя
  assert.ok(by('archer').path.some(p => p.id === 'TERROR_CHESTPLATE') && !by('archer').path.some(p => p.id === 'CRIMSON_CHESTPLATE'));
  assert.ok(by('melee').path.some(p => p.id === 'CRIMSON_CHESTPLATE') && !by('melee').path.some(p => p.id === 'TERROR_CHESTPLATE'));
  const terror = by('archer').path.at(-1);
  assert.equal(terror.name, 'Hot Terror Armor');
  assert.equal(terror.tag, 'надето 4/4');
  assert.equal(terror.own, true);
  assert.equal(by('archer').chip.tone, 'good');
  assert.equal(by('melee').chip, undefined);
  assert.equal(by('melee').path.at(-1).own, undefined);
  // гость: без отметок
  const guest = sec(buildGuide('combat', { guest: true }, {}, { catalog: CAT }), 'Броня по ролям').view.items;
  assert.ok(guest.every(x => !x.chip && x.path.every(p => !p.own)));
});
