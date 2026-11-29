// «Весь сет» в карточке куска брони: все куски, что есть, цены, бонус, требования надеть, крафт, улучшение.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildObtainGuide } from '../src/analysis/obtain.js';
import { setPieces, setBonus, wearReqs } from '../src/analysis/armor-set.js';

const piece = (id, name, slot, extra = {}) => ({ id, name, type: slot, recipes: [], lore: [
  '§7Defense: §a+100', '', '§6Full Set Bonus: Superior Blood §7(0/4)', '§7Increases all Combat Stats by §a5%', '§7and §6Aspect of the Dragons §7ability', '§7deals §a+50% §7damage.', '',
  '§4❣ §cRequires §aCombat Skill 20§c.', `§6§lLEGENDARY ${slot}`], ...extra });
const frag = n => ({ recipe: { A1: `SUPERIOR_FRAGMENT:${n}` } });
const items = new Map(Object.entries({
  SUPERIOR_DRAGON_HELMET: piece('SUPERIOR_DRAGON_HELMET', 'Superior Dragon Helmet', 'HELMET', frag(50)),
  SUPERIOR_DRAGON_CHESTPLATE: piece('SUPERIOR_DRAGON_CHESTPLATE', 'Superior Dragon Chestplate', 'CHESTPLATE', frag(80)),
  SUPERIOR_DRAGON_LEGGINGS: piece('SUPERIOR_DRAGON_LEGGINGS', 'Superior Dragon Leggings', 'LEGGINGS', frag(70)),
  SUPERIOR_DRAGON_BOOTS: piece('SUPERIOR_DRAGON_BOOTS', 'Superior Dragon Boots', 'BOOTS', frag(40)),
  SUPERIOR_FRAGMENT: { id: 'SUPERIOR_FRAGMENT', name: 'Superior Dragon Fragment', recipes: [], lore: [] },
  // улучшение: из нагрудника крафтится нагрудник другого сета
  NEXT_CHESTPLATE: { id: 'NEXT_CHESTPLATE', name: 'Next Chestplate', type: 'CHESTPLATE', lore: [], recipes: [], recipe: { A1: 'SUPERIOR_DRAGON_CHESTPLATE:1', A2: 'SUPERIOR_FRAGMENT:10' } },
  NEXT_BOOTS: { id: 'NEXT_BOOTS', name: 'Next Boots', type: 'BOOTS', lore: [], recipes: [] },
  HYPERION: { id: 'HYPERION', name: 'Hyperion', type: 'SWORD', lore: [], recipes: [] },
}));
const prices = { SUPERIOR_DRAGON_HELMET: 9e6, SUPERIOR_DRAGON_CHESTPLATE: 14e6, SUPERIOR_DRAGON_LEGGINGS: 11e6, SUPERIOR_DRAGON_BOOTS: 8e6, SUPERIOR_FRAGMENT: 1e5 };
const buy = id => prices[id] ? { price: prices[id], market: 'ah' } : null;

test('setPieces: 4 куска по порядку, у оружия и одиночных вещей сета нет', () => {
  assert.deepEqual(setPieces('SUPERIOR_DRAGON_LEGGINGS', items).map(p => p.slot), ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS']);
  assert.equal(setPieces('HYPERION', items), null);
  assert.deepEqual(setPieces('NEXT_BOOTS', items).map(p => p.id), ['NEXT_CHESTPLATE', 'NEXT_BOOTS']); // сет из двух кусков — тоже сет
});

test('карточка куска: весь сет, что есть, цены, бонус по-русски, требование с проверкой, крафт и улучшение', () => {
  const member = { inv: { wardrobe: [{ id: 'SUPERIOR_DRAGON_BOOTS' }] }, skills: { combat: { level: 18 } } };
  const g = buildObtainGuide('SUPERIOR_DRAGON_LEGGINGS', { items, constants: {}, buy, member });
  const s = g.set;
  assert.equal(s.name, 'Superior Dragon Armor');
  assert.equal(s.pieces.length, 4);
  assert.equal(s.pieces.find(p => p.current).id, 'SUPERIOR_DRAGON_LEGGINGS');
  assert.equal(s.haveCount, 1);
  assert.deepEqual(s.pieces[3].where, ['гардероб']);
  assert.equal(s.total, 24e6); // самый дешёвый способ: крафт из фрагментов дешевле аукциона
  assert.equal(s.pieces[0].how.title, 'Скрафтить');
  assert.equal(s.left, 20e6);
  assert.equal(s.bonus.name, 'Superior Blood');
  assert.match(s.bonus.text, /боевые характеристики/);
  assert.match(s.bonus.textEn, /Combat Stats/);
  assert.deepEqual(s.wear.map(w => [w.text, w.ok]), [['Combat 20', false]]);
  const helm = s.pieces[0];
  assert.equal(helm.craft.inputs[0].id, 'SUPERIOR_FRAGMENT');
  assert.equal(helm.craft.inputs[0].count, 50);
  assert.equal(helm.craft.total, 5e6);
  assert.deepEqual(s.upgrades.map(u => u.id), ['NEXT_CHESTPLATE']);
  // у кусков сета своего вложенного сета нет
  assert.equal(buildObtainGuide('SUPERIOR_DRAGON_HELMET', { items, constants: {}, buy, noSet: true }).set, undefined);
  // без игрока — без «есть» и без проверки
  const g0 = buildObtainGuide('SUPERIOR_DRAGON_HELMET', { items, constants: {}, buy });
  assert.equal(g0.set.haveCount, undefined);
  assert.equal(g0.set.wear[0].ok, undefined);
  assert.equal(buildObtainGuide('HYPERION', { items, constants: {}, buy }).set, undefined);
});

test('требования надеть: скилл, Catacombs, этаж, Kuudra, слеер', () => {
  const member = { skills: { farming: { level: 41 } }, dungeons: { catacombs: { level: 8 }, floors: { 7: 3 }, masterFloors: {} },
    crimson: { kuudra: { basic: 0, hot: 2 } }, slayers: { spider: { level: 4 } } };
  const lore = ['❣ Requires Farming Skill 40.', '❣ Requires Catacombs Skill 9.', '❣ Requires The Catacombs Floor VII Completion.',
    '❣ Requires Kuudra Basic Tier Completion.', '❣ Requires Kuudra Hot Tier Completion.', '☠ Requires Spider Slayer 4.', '❣ Requires Something Odd.'];
  assert.deepEqual(wearReqs(lore, member).map(w => [w.text, w.ok]), [
    ['Farming 40', true], ['Catacombs 9', false], ['пройти Catacombs Floor VII', true],
    ['пройти Kuudra Basic', false], ['пройти Kuudra Hot', true], ['Spider Slayer 4', true], ['Something Odd', undefined],
  ]);
});

test('бонус сета: счётчики не надетого сета не показываем', () => {
  const b = setBonus(['Tiered Bonus: Feast (0/4)', 'Some text here. Also combines the Tiered Bonuses of wearing 0 pieces of the Tater Armor. Grants 0 Farming Fortune.', '']);
  assert.equal(b.kind, 'Tiered Bonus');
  assert.equal(b.textEn, 'Some text here.');
});

test('кусок у NPC: аукцион без лотов не «дешевле всего», виден остров NPC', () => {
  const lore = slot => ['§7Defense: §a+20', '', `§f§lCOMMON ${slot}`];
  const its = new Map(Object.entries({
    ANGLER_HELMET: { id: 'ANGLER_HELMET', name: 'Angler Helmet', type: 'HELMET', lore: lore('HELMET'), recipes: [] },
    ANGLER_BOOTS: { id: 'ANGLER_BOOTS', name: 'Angler Boots', type: 'BOOTS', lore: lore('BOOTS'), recipes: [] },
    FISH_MERCHANT_NPC: { id: 'FISH_MERCHANT_NPC', name: 'Fishing Merchant', island: 'hub', x: 1, y: 2, z: 3, lore: [], recipes: [
      { type: 'npc_shop', result: 'ANGLER_HELMET', cost: ['SKYBLOCK_COIN:100'] }, { type: 'npc_shop', result: 'ANGLER_BOOTS', cost: ['SKYBLOCK_COIN:100'] }] },
  }));
  const buyNoLots = id => (/^ANGLER/.test(id) ? { price: 23, market: 'ah', noLots: true, sold7: 5 } : null);
  const constants = { islands: { islands: { hub: 'Hub' }, warps: [{ name: 'hub', mode: 'hub', x: 0, z: 0 }] } };
  const s = buildObtainGuide('ANGLER_HELMET', { items: its, constants, buy: buyNoLots }).set;
  assert.equal(s.pieces[0].how.kind, 'npc');
  assert.equal(s.pieces[0].price, 100);
  assert.match(s.pieces[0].how.where || '', /Hub/);
});

test('итог по сету: материалы на крафт, скрафтить всё, купить всё, дешевле всего — по кускам, которых нет', () => {
  const member = { inv: { wardrobe: [{ id: 'SUPERIOR_DRAGON_BOOTS' }] }, skills: { combat: { level: 30 } } };
  const t = buildObtainGuide('SUPERIOR_DRAGON_HELMET', { items, constants: {}, buy, member }).set.totals;
  assert.equal(t.pieces, 3);
  assert.deepEqual(t.materials.map(m => [m.id, m.count, m.total]), [['SUPERIOR_FRAGMENT', 200, 20e6]]);
  assert.equal(t.craft, 20e6);
  assert.equal(t.buy, 34e6);
  assert.equal(t.cheapest, 20e6);
});
