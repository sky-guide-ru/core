import { test } from 'node:test';
import assert from 'node:assert/strict';
import guide, { FAIRY_TIPS } from '../src/guides/collectibles.js';
import { analyzeFairy } from '../src/collectibles/index.js';
import { FAIRY_SOURCES, FAIRY_OTHER_TOTAL } from '../src/collectibles/sources.js';
import { translateDeep } from '../i18n/lang.js';

test('Fairy sources reconcile 271 coordinate points with all 289 souls; Catacombs differs from Dungeon Hub', () => {
  const f = guide.build({}).collect.fairy;
  assert.equal(f.listed, 271);
  assert.equal(f.otherTotal, 18);
  assert.equal(f.listed + f.otherTotal, f.max);
  assert.deepEqual(Object.fromEntries(f.otherSources.map(s => [s.key, s.total])), {
    fishing: 3, grotto: 2, catacombs: 8, garden: 2, placeable: 1, mineshaft: 1, rift: 1,
  });
  assert.equal(f.islands.find(i => i.id === 'dungeon_hub').total, 7);
  assert.ok(f.otherSources.every(s => s.where && s.how && /^https:\/\/hypixelskyblock.minecraft.wiki\//.test(s.url)));
  assert.ok(f.otherSources.every(s => !('status' in s) && !('found' in s) && !('id' in s)), 'source totals must not pretend to be personal marks');
  assert.equal(f.otherSources.find(s => s.key === 'catacombs').details.length, 8);
});

test('All coordinate points marked with 13 overall souls left does not attribute a source or lose existing marks', () => {
  const before = analyzeFairy({});
  const marks = Object.fromEntries(before.islands.flatMap(i => i.souls.map(s => [s.id, true])));
  const after = analyzeFairy({ fairySouls: { collected: 276 } }, { marks });
  assert.equal(after.left, 13);
  assert.equal(after.marked, 271);
  assert.equal(after.islands.flatMap(i => i.souls).filter(s => s.status !== 'found').length, 0);
  assert.deepEqual(after.islands.map(i => i.souls.map(s => [s.id, s.n])), before.islands.map(i => i.souls.map(s => [s.id, s.n])));
  assert.equal(Object.keys(marks).length, 271);
  assert.equal(FAIRY_OTHER_TOTAL, 18);
});

test('Fairy source instructions and current Tia rewards have complete English translations', () => {
  const en = translateDeep({ sources: FAIRY_SOURCES, tips: FAIRY_TIPS });
  assert.doesNotMatch(JSON.stringify(en), /[А-Яа-яЁё]/);
  assert.match(en.tips.join(' '), /10 SkyBlock XP/);
  assert.match(en.tips.join(' '), /no longer grant permanent combat stats/);
  assert.match(en.sources.find(s => s.key === 'fishing').how, /treasure catches/);
  assert.match(en.sources.find(s => s.key === 'rift').how, /not an Enigma Soul/);
});

test('Fairy next step with every island complete points to additional sources, never an undefined island', () => {
  // A fully collected profile also auto-completes coordinate rows without manual marks.
  const g = guide.build({ fairySouls: { collected: 289, unspent: 5 } });
  assert.ok(!g.next.some(n => /Собери Fairy Souls/.test(n.title)));
  assert.match(g.next.find(n => /Tia the Fairy/.test(n.title)).why, /10 SkyBlock XP/);
});
