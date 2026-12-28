// Споры источников и показатели достоверности (src/catalog/disputes.js, card.alt из catalog/card.js)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeCard, rarityKey } from '../src/catalog/card.js';
import { listDisputes, applyDisputeDecisions, validateDecision, healthReport, healthItems, findItems, notApplicable } from '../src/catalog/index.js';

const hy = (id, tier, stats) => ({ id, name: id, tier, category: 'CLOAK', stats });

test('редкость: разное написание одной редкости спором не считается', () => {
  assert.equal(rarityKey('VERY SPECIAL'), rarityKey('VERY_SPECIAL'));
  assert.equal(rarityKey('SUPREME'), rarityKey('DIVINE'));
  assert.equal(rarityKey('UNOBTAINABLE'), rarityKey('ADMIN'));
  assert.notEqual(rarityKey('RARE'), rarityKey('EPIC'));
});

const card = (id, extra) => ({ id, name: id, in: ['hypixel', 'neu'], from: { rarity: 'hypixel', stats: 'hypixel' }, sources: ['s'], kind: 'equipment', ...extra });
const cat = () => ({
  items: {
    A: card('A', { rarity: 'RARE', stats: { treasure_chance: 0.1 }, alt: { rarity: { neu: 'EPIC' }, stats: { neu: { treasure_chance: 0.5 } } } }),
    B: card('B', { rarity: 'COMMON', stats: { strength: 5 } }),
    C: card('C', { rarity: 'RARE', in: ['neu'], from: { rarity: 'neu' }, sources: [], noSource: 'not_in_api', why: { noSource: 'rule' } }),
    D: card('D', { rarity: 'RARE', sources: [], noSource: 'legacy', why: { noSource: 'fact' } }),
    E: card('E', { sources: [] }),
    F: card('F', { kind: 'cosmetic', sources: [], noSource: 'cosmetic' }),
  },
  edges: [{ from: 'item:A', to: 'item:B', type: 'ingredient_of' }, { from: 'mob:X', to: 'item:A', type: 'drops' }],
});

test('споры: из card.alt, с ключом, текущим значением и влиянием', () => {
  const d = listDisputes(cat());
  assert.deepEqual(d.map(x => `${x.id}.${x.field}${x.stat ? '.' + x.stat : ''}:${x.hypixel}/${x.neu}`), ['A.rarity:RARE/EPIC', 'A.stats.treasure_chance:0.1/0.5']);
  assert.deepEqual(d[0].impact, { recipes: 0, usedIn: 1, unlocks: 0, obtain: 1 });
  assert.equal(d[0].stale, false);
  assert.equal(listDisputes(cat(), { hypixelStale: true })[0].stale, true);
});

test('решения: NEU, своё значение, отложить; спор остаётся виден с тем же ключом', () => {
  const c = cat();
  const [r, s] = listDisputes(c);
  const out = applyDisputeDecisions(c, { [r.key]: { act: 'neu' }, [s.key]: { act: 'own', value: 0.4, reason: 'вики, ревизия 1' } });
  assert.deepEqual(out, { applied: 2, own: 1 });
  assert.equal(c.items.A.rarity, 'EPIC');
  assert.equal(c.items.A.from.rarity, 'neu');
  assert.equal(c.items.A.stats.treasure_chance, 0.4);
  assert.equal(c.items.A.decided['stats.treasure_chance'], 'owner');
  assert.equal(c.items.A.why['stats.treasure_chance'], 'вики, ревизия 1');
  const again = listDisputes(c, { decisions: { [r.key]: { act: 'neu' } } });
  assert.deepEqual(again.map(x => x.key), [r.key, s.key], 'ключи не меняются после применения');
  assert.equal(again[0].hypixel, 'RARE');
  assert.equal(again[0].now, 'EPIC');
  // передумал: «оставить Hypixel» возвращает значения Hypixel и снимает отметки
  applyDisputeDecisions(c, { [r.key]: { act: 'hypixel' }, [s.key]: { act: 'defer' } });
  assert.equal(c.items.A.rarity, 'RARE'); assert.equal(c.items.A.stats.treasure_chance, 0.1);
  assert.equal(c.items.A.decided, undefined); assert.equal(c.items.A.from.rarity, 'hypixel');
  assert.deepEqual(listDisputes(c).map(x => x.key), [r.key, s.key]);
  const c2 = cat();
  assert.deepEqual(applyDisputeDecisions(c2, { [r.key]: { act: 'defer' }, [s.key]: { act: 'hypixel' } }), { applied: 0, own: 0 });
  assert.equal(c2.items.A.rarity, 'RARE');
});

test('новое значение у источника открывает спор заново', () => {
  const c = cat(); const [r] = listDisputes(c);
  c.items.A.alt.rarity.neu = 'LEGENDARY';
  applyDisputeDecisions(c, { [r.key]: { act: 'neu' } });
  assert.equal(c.items.A.rarity, 'RARE');
});

test('своё значение — только с обоснованием', () => {
  const [r, s] = listDisputes(cat());
  assert.match(validateDecision(r, { act: 'own', value: 'EPIC' }), /обоснован/);
  assert.equal(validateDecision(r, { act: 'own', value: 'EPIC', reason: 'вики' }), null);
  assert.match(validateDecision(s, { act: 'own', value: 'много', reason: 'x' }), /числом/);
  assert.match(validateDecision(s, { act: 'yes' }), /одно из/);
  assert.equal(validateDecision(s, { act: 'defer' }), null);
});

test('показатели: пробелы, правило и факт, неприменимые — отдельно, у каждого список вещей', () => {
  const c = cat();
  const h = healthReport(c);
  const m = Object.fromEntries(h.metrics.map(x => [x.key, x]));
  assert.equal(h.total, 6); assert.equal(h.applicable, 5);
  assert.deepEqual([m.holes.n, m.reason_rule.n, m.reason_fact.n, m.not_applicable.n, m.neu_only.n, m.disputes.n], [1, 1, 1, 1, 1, 1]);
  assert.equal(m.rarity_hypixel.n, 3);
  assert.deepEqual(healthItems(c, 'holes').items.map(x => x.id), ['E']);
  assert.deepEqual(healthItems(c, 'not_applicable').items, [{ id: 'F', name: 'F', detail: 'косметика' }]);
  assert.equal(healthItems(c, 'нет такого'), null);
  assert.equal(notApplicable(c.items.A), null);
});

test('поиск по id и названию', () => {
  const c = cat(); c.items.B.name = 'Backwater Cloak';
  assert.deepEqual(findItems(c, 'a').map(x => x.id), []);
  assert.deepEqual(findItems(c, 'backwater').map(x => x.id), ['B']);
  assert.equal(findItems(c, 'B')[0], undefined);
  c.items.AB = card('AB', {});
  assert.deepEqual(findItems(c, 'ab').map(x => x.id), ['AB']);
});

test('makeCard: спор Hypixel и NEU попадает в card.alt, совпадение — нет', () => {
  const n = (rarity, line) => ({ id: 'X', displayname: 'X', rarity, lore: [line, '', `§5§l${rarity} CLOAK`] });
  const c = makeCard('X', hy('X', 'RARE', { STRENGTH: 10 }), n('EPIC', '§7Strength: §c+20'));
  assert.equal(c.rarity, 'RARE');
  assert.deepEqual(c.alt, { rarity: { neu: 'EPIC' }, stats: { neu: { strength: 20 } } });
  assert.equal(makeCard('X', hy('X', 'RARE', { STRENGTH: 10 }), n('RARE', '§7Strength: §c+10')).alt, undefined);
  assert.equal(makeCard('X', hy('X', 'RARE', { STRENGTH: 10 }), null).alt, undefined);
});

test('makeCard: Great Spook Sword без базовых статов (вики, stat-facts) — +6 из описания NEU не стат и не спор', async () => {
  const { statList } = await import('../src/wiki/item.js');
  const neu = { id: 'GREAT_SPOOK_SWORD', displayname: 'Great Spook Sword', lore: ['§7Damage: §c+6', '§7Strength: §c+6', '', '§6§lLEGENDARY SWORD'] };
  const c = makeCard('GREAT_SPOOK_SWORD', { id: 'GREAT_SPOOK_SWORD', name: 'Great Spook Sword', tier: 'LEGENDARY', category: 'SWORD', stats: { DAMAGE: 0 } }, neu);
  assert.deepEqual(c.stats, { damage: 0, strength: 0 });
  assert.equal(c.alt, undefined);
  assert.deepEqual(statList(c.stats), []);
});

test('своё значение: редкость из словаря, стат — число (запятая — тоже), пусто — нельзя', async () => {
  const { validateDecision } = await import('../src/catalog/disputes.js');
  const r = { field: 'rarity' }, st = { field: 'stats' };
  assert.equal(validateDecision(r, { act: 'own', value: 'Legendary', reason: 'вики' }), null);
  assert.match(validateDecision(r, { act: 'own', value: 'LEGENDAR', reason: 'вики' }), /одна из/);
  assert.equal(validateDecision(st, { act: 'own', value: '1,5', reason: 'вики' }), null);
  assert.match(validateDecision(st, { act: 'own', value: '', reason: 'вики' }), /числом/);
});
