// Факты справочника, на которых стоят «по силам ли» и часы добычи: сундуки Kuudra, способ рядом с рецептом, линии аксессуаров.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import DROPS from '../src/catalog/data/drop-facts.json' with { type: 'json' };
import STAGES from '../src/catalog/data/stage-facts.json' with { type: 'json' };
import { ACCESSORY_BAG } from '../src/catalog/accessory-bag.js';
import { setCatalog } from '../src/plan/index.js';
import { accessoryLines } from '../src/plan/catalog-link.js';

const cat = JSON.parse(fs.readFileSync(new URL('./fixtures/plan-catalog.json', import.meta.url), 'utf8'));
setCatalog(cat);
const ways = id => cat.items[id].sources.map(s => cat.sources[s]);

test('Kuudra Teeth — в платном сундуке каждого тира, с Basic: старшие тиры дают больше', () => {
  const tiers = ['basic', 'hot', 'burning', 'fiery', 'infernal'];
  const n = tiers.map(t => (DROPS.items || DROPS)[`KUUDRA_TEETH|kuudra:${t}`]?.sure).filter(Boolean);
  assert.deepEqual(n, [...n].sort((a, b) => a - b)); assert.equal(n[0], 1);
  assert.deepEqual(new Set(ways('KUUDRA_TEETH').map(s => s.where)), new Set(tiers.map(t => `kuudra:${t}`)));
});

test('способ рядом с рецептом (also): Inferno Vertex копится у Inferno Minion, поэтому кинжалы из него не «0 часов»', () => {
  assert.equal(STAGES.INFERNO_VERTEX.also, true); assert.ok(STAGES.INFERNO_VERTEX.hours > 1);
  assert.deepEqual(new Set(ways('INFERNO_VERTEX').map(s => s.kind)), new Set(['craft', 'obtainment']));
  for (const id of ['BURSTFIRE_DAGGER', 'BURSTMAW_DAGGER']) assert.ok(cat.items[id].labels.path.hours > 1, `${id}: ${cat.items[id].labels.path.hours}`);
});

test('линии аксессуаров: чего NEU не знает — из справочника, каждая вещь только в одной линии', () => {
  const lines = accessoryLines().map(l => l.chain), all = lines.flat();
  assert.equal(new Set(all).size, all.length, 'повтор');
  for (const want of ACCESSORY_BAG.lines) {
    const known = want.filter(id => all.includes(id)), l = lines.find(x => x.includes(known[0]));
    assert.ok(known.length > 1, want.join()); assert.deepEqual(l.filter(id => want.includes(id)), known, want.join());
  }
});
