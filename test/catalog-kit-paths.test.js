import test from 'node:test';
import assert from 'node:assert/strict';
import { inBranch, stagesView, dropUses, dropUsesBy, ownDrops } from '../src/guides/catalog-kit.js';

const item = (id, o = {}) => ({ id, name: o.name || id, kind: o.kind || 'armor', rarity: 'RARE', labels: { branch: o.branch || [], role: o.role || [], stage: { from: o.stage || 'mid' } }, ...o.extra });
const cat = (...cards) => ({ items: Object.fromEntries(cards.map(c => [c.id, c])), sources: {}, edges: [], nodes: {} });

test('inBranch: вещь чужого дела не попадает в путь ветки', () => {
  const net = item('TURBO_FISHING_NET', { kind: 'tool', branch: ['fishing', 'foraging', 'hunting'], role: ['fisher'], extra: { category: 'FISHING_NET' } });
  const diver = item('DIVER_BOOTS', { branch: ['fishing', 'foraging'], role: ['tank'] });
  const axe = item('NEX_TITANUM', { kind: 'tool', branch: ['foraging', 'hunting'], role: ['forager'], extra: { category: 'AXE' } });
  const leaflet = item('LEAFLET_BOOTS', { branch: ['foraging'], role: ['forager'] });
  assert.equal(inBranch(net, 'foraging'), false, 'сеть — Hunting');
  assert.equal(inBranch(net, 'fishing'), false);
  assert.equal(inBranch(net, 'hunting'), true);
  assert.equal(inBranch(diver, 'foraging'), false, 'броня Fishing без роли forager');
  assert.equal(inBranch(axe, 'foraging'), true, 'Huntaxe — и лес, и охота');
  assert.equal(inBranch(leaflet, 'foraging'), true);
});

test('stagesView: Starred-версия — не второй комплект, «ты здесь» не стоит на пустом этапе', () => {
  const c = cat(
    item('REAPER_BOOTS', { extra: { set: 'REAPER' }, stage: 'late' }),
    item('STARRED_REAPER_BOOTS', { extra: { set: 'STARRED_REAPER' }, stage: 'late' }),
    item('FIREDUST_DAGGER', { kind: 'weapon', stage: 'mid' }),
  );
  const v = stagesView({ catalog: c, has: () => false }, ['REAPER_BOOTS', 'STARRED_REAPER_BOOTS', 'FIREDUST_DAGGER'], { here: 'novice' });
  assert.equal(v.total, 2);
  assert.equal(v.stages.find(s => s.key === 'late').items.length, 1);
  assert.equal(v.here, 'mid', 'novice пуст — ближайший этап с вещами');
});

test('dropUses: вещи Rift не попадают в чужие гайды, в гайде Rift — попадают', () => {
  const c = cat(item('LEGGINGS_OF_THE_PACK', { kind: 'armor', branch: ['slayer'] }), item('LEGGINGS_OF_THE_COVEN', { branch: ['slayer', 'rift'] }));
  c.sources = { a: { kind: 'craft', output: 'LEGGINGS_OF_THE_COVEN', inputs: [{ id: 'LEGGINGS_OF_THE_PACK', count: 1 }] } };
  assert.equal(dropUses(c, ['LEGGINGS_OF_THE_PACK']).length, 0);
  assert.equal(dropUses(c, ['LEGGINGS_OF_THE_PACK'], { rift: true }).length, 1);
  assert.equal(dropUsesBy(c, ['LEGGINGS_OF_THE_PACK']).length, 0);
  assert.equal(dropUsesBy(c, ['LEGGINGS_OF_THE_PACK'], { rift: true }).length, 1);
});

test('ownDrops: гемы и то, что крафтят из обычных ресурсов, — не дроп места', () => {
  const c = cat(item('FIRE_TALISMAN', { kind: 'accessory' }), item('DEMON_CORE', { kind: 'material' }));
  c.items.FIRE_TALISMAN.sources = ['craft:FIRE_TALISMAN'];
  c.sources = { 'craft:FIRE_TALISMAN': { kind: 'craft', output: 'FIRE_TALISMAN', inputs: [{ id: 'BLAZE_POWDER', count: 1 }] } };
  assert.deepEqual(ownDrops(c, ['FIRE_TALISMAN', 'DEMON_CORE']), ['DEMON_CORE']);
});
