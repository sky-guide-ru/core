import { test } from 'node:test';
import assert from 'node:assert/strict';
import guide, { FAIRY_TIPS } from '../src/guides/collectibles.js';
import { analyzeFairy } from '../src/collectibles/index.js';
import { FAIRY_SOURCES, FAIRY_OTHER_TOTAL, fairyOtherProgress } from '../src/collectibles/sources.js';
import { translateDeep } from '../i18n/lang.js';

test('Fairy sources reconcile 271 coordinate points with all 289 souls; Catacombs differs from Dungeon Hub', () => {
  const f = guide.build({}).collect.fairy;
  assert.equal(f.listed, 271);
  assert.deepEqual(f.otherSources.map(source => source.label), ['Рыбалка', 'Fairy Grotto', 'Catacombs', 'Garden', 'Placeable Fairy Soul', 'Fairy Mineshaft', 'Rift']);
  assert.equal(f.otherTotal, 18);
  assert.equal(f.listed + f.otherTotal, f.max);
  assert.deepEqual(Object.fromEntries(f.otherSources.map(s => [s.key, s.total])), {
    fishing: 3, grotto: 2, catacombs: 8, garden: 2, placeable: 1, mineshaft: 1, rift: 1,
  });
  assert.equal(f.islands.find(i => i.id === 'dungeon_hub').total, 7);
  assert.ok(f.otherSources.every(s => s.where && s.how && /^https:\/\/hypixelskyblock.minecraft.wiki\//.test(s.url)));
  assert.ok(f.otherSources.every(s => s.found === 0 && s.souls.every(soul => soul.status === 'unknown' && !soul.marked)), 'aggregate count must not identify a collected source');
  assert.equal(f.otherSources.find(s => s.key === 'catacombs').souls.length, 8);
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

const EXTRA_IDS = [
  'extra:fishing:treasure-2', 'extra:fishing:treasure-9', 'extra:fishing:treasure-24',
  'extra:grotto:first', 'extra:grotto:second',
  'extra:catacombs:diagonal', 'extra:catacombs:tomioka', 'extra:catacombs:raccoon', 'extra:catacombs:stairs',
  'extra:catacombs:leaves', 'extra:catacombs:mossy', 'extra:catacombs:super-tall', 'extra:catacombs:admin',
  'extra:garden:tia', 'extra:garden:bruuh', 'extra:placeable:island', 'extra:mineshaft:fairy', 'extra:rift:fairylosopher',
];

test('All 18 additional souls have frozen unique IDs; each mark selects only its own soul', () => {
  assert.deepEqual(FAIRY_SOURCES.flatMap(s => s.souls.map(soul => soul.id)), EXTRA_IDS);
  assert.equal(new Set(EXTRA_IDS).size, 18);
  for (const id of EXTRA_IDS) {
    const marks = { [id]: true, 'hub:36,66,-35': true, 'extra:unknown': true };
    const f = fairyOtherProgress(marks, 276);
    assert.equal(f.marked, 1);
    assert.equal(f.found, 1);
    assert.deepEqual(f.sources.flatMap(s => s.souls.filter(soul => soul.marked).map(soul => soul.id)), [id]);
    assert.deepEqual(marks, { [id]: true, 'hub:36,66,-35': true, 'extra:unknown': true });
    assert.equal(fairyOtherProgress({ [id]: false }, 276).marked, 0);
  }
});

test('A partial Hypixel aggregate never checks additional souls; a complete profile confirms all', () => {
  assert.equal(fairyOtherProgress({}, 276).found, 0);
  assert.equal(fairyOtherProgress(Object.fromEntries(EXTRA_IDS.map(id => [id, true])), 276).found, 18);
  const all = fairyOtherProgress({}, 289);
  assert.equal(all.found, 18);
  assert.equal(all.marked, 0);
  const f = guide.build({ fairySouls: { collected: 289 } }).collect.fairy;
  assert.equal(f.trackable, 289);
  assert.equal(f.otherFound, 18);
  assert.equal(f.unmarkedFound, 0);
});
