import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { FAIRY_SNAPSHOT, WARPS_SNAPSHOT } from '../src/collectibles/data.js';
import { analyzeFairy } from '../src/collectibles/index.js';
import { inLang, translateDeep } from '../i18n/lang.js';

// Captured from main 0770db8 BEFORE the hint change: hashes cover ID order,
// not hints. Counts cross-checked with NEU and Wiki (docs/fairy-souls-audit.md).
const baseline = JSON.parse(fs.readFileSync(new URL('./fixtures/fairy-baseline.json', import.meta.url)));
const sha = ids => createHash('sha256').update(JSON.stringify(ids)).digest('hex');
const closePair = ['hub:36,66,-35', 'hub:38,67,-36'];

test('Fairy data: exact duplicates are forbidden; every pair within 3 blocks needs review', () => {
  const close = [];
  for (const [island, coords] of Object.entries(FAIRY_SNAPSHOT)) {
    if (!Array.isArray(coords)) continue;
    assert.equal(new Set(coords).size, coords.length, `${island}: duplicate coordinates`);
    const points = coords.map(c => c.split(',').map(Number));
    for (let i = 0; i < points.length; i++) {
      assert.equal(points[i].length, 3);
      assert.ok(points[i].every(Number.isFinite));
      for (let j = i + 1; j < points.length; j++) {
        if (Math.hypot(...points[i].map((v, axis) => v - points[j][axis])) <= 3) {
          close.push([`${island}:${coords[i]}`, `${island}:${coords[j]}`].sort());
        }
      }
    }
  }
  // Both listed separately by NEU and Wiki; proximity alone is not deletion evidence.
  assert.deepEqual(close, [closePair]);
});

test('Fairy data: all island counts, existing IDs and route numbers are preserved', () => {
  for (const constants of [undefined, { fairy_souls: FAIRY_SNAPSHOT, islands: { island_warps: WARPS_SNAPSHOT } }]) {
    const f = analyzeFairy({}, { constants });
    assert.equal(f.max, 289);
    assert.equal(f.listed, 271); // Fixed locations only, not miscellaneous souls.
    assert.deepEqual(f.islands.map(i => i.id), Object.keys(baseline));
    for (const island of f.islands) {
      assert.equal(island.total, baseline[island.id].count, island.id);
      assert.equal(sha(island.souls.map(s => s.id)), baseline[island.id].routeSha256, island.id);
      assert.deepEqual(island.souls.map(s => s.n), Array.from({ length: island.total }, (_, i) => i + 1));
    }
    const hub = f.islands.find(i => i.id === 'hub');
    assert.equal(hub.total, 80); // Do not include Alpha-only Flower House soul.
    assert.deepEqual(hub.souls.slice(1, 3).map(s => s.id), closePair);
  }
});

test('Fairy marks: each existing ID still selects exactly its own soul, including the close pair', () => {
  const ids = analyzeFairy({}).islands.flatMap(i => i.souls.map(s => s.id));
  for (const id of ids) {
    const marks = { [id]: true };
    const f = analyzeFairy({ fairySouls: { collected: 1 } }, { marks });
    const marked = f.islands.flatMap(i => i.souls).filter(s => s.marked);
    assert.deepEqual(marked.map(s => s.id), [id]);
    assert.equal(marked[0].status, 'found');
    assert.equal(f.marked, 1);
    assert.equal(f.unmarkedFound, 0);
    assert.deepEqual(marks, { [id]: true });
  }
});

test('Fairy hints distinguish the close pair in RU and EN, including cached RU responses', () => {
  const ru = analyzeFairy({}).islands.find(i => i.id === 'hub').souls.slice(1, 3);
  assert.match(ru[0].hint, /внутри Fashion Shop/);
  assert.match(ru[1].hint, /наружным настилом/);
  const en = inLang('en', () => analyzeFairy({})).islands.find(i => i.id === 'hub').souls.slice(1, 3);
  for (const souls of [en, translateDeep(ru)]) {
    assert.match(souls[0].hint, /inside the Fashion Shop/);
    assert.match(souls[1].hint, /outdoor deck/);
    assert.deepEqual(souls.map(s => s.id), closePair);
    assert.ok(souls.every(s => !/[А-Яа-яЁё]/.test(s.hint)), JSON.stringify(souls));
  }
});
