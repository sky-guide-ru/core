import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AREAS, TIMECHARMS } from '../src/rift/data.js';
import FACTS from '../src/catalog/data/rift-facts.json' with { type: 'json' };

test('Rift: условия входа в зоны берутся из справочника (вики)', () => {
  const gate = id => AREAS.find(a => a.id === id).gate;
  assert.match(gate('dreadfarm'), /Supreme Timecharm/);
  assert.doesNotMatch(gate('dreadfarm'), /West Village/);
  assert.match(gate('mountaintop'), /Vampiric Timecharm/);
  assert.match(gate('mountaintop'), /9:00/);
  for (const z of Object.values(FACTS.zones)) for (const c of z.charms) assert.ok(TIMECHARMS.some(t => t.type === c), c);
});
