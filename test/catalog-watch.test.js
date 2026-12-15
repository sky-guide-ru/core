// Слежение справочника (src/catalog/watch.js): правки из Hypixel входят сразу, остальные ждут проверки.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { watchDiff, holdUnreviewed, changeId } from '../src/catalog/index.js';

const prev = { items: { A: { name: 'A', rarity: 'RARE', stats: { S: 1 }, from: { rarity: 'hypixel', stats: 'neu' } }, B: { name: 'B', setBonus: 'x', from: { setBonus: 'neu' } } } };
const next = () => ({ items: {
  A: { name: 'A', rarity: 'EPIC', stats: { S: 2 }, from: { rarity: 'hypixel', stats: 'neu' } },
  B: { name: 'B', setBonus: 'y', from: { setBonus: 'neu' } },
  C: { name: 'C', rarity: 'COMMON', from: { rarity: 'hypixel' } },
} });

test('разносит правки по источнику', () => {
  const d = watchDiff(prev, next());
  assert.deepEqual(d.hypixel.map(c => `${c.id}.${c.field}`), ['A.rarity']);
  assert.deepEqual(d.other.map(c => `${c.id}.${c.field}:${c.from}`), ['A.stats:neu', 'B.setBonus:neu']);
  assert.equal(watchDiff(null, next()).other.length, 0);
});

test('непроверенная и отклонённая правка держится на прошлом значении, принятая входит', () => {
  const cat = next();
  const d = watchDiff(prev, cat);
  const keyB = changeId('B', 'setBonus', 'y');
  const out = holdUnreviewed(cat, prev, d.other, { [keyB]: 'accepted', [changeId('A', 'stats', { S: 2 })]: 'rejected' });
  assert.deepEqual(cat.items.A.stats, { S: 1 });
  assert.equal(cat.items.A.rarity, 'EPIC');
  assert.equal(cat.items.B.setBonus, 'y');
  assert.deepEqual(out.map(c => c.status), ['rejected', 'accepted']);
});

test('новое значение — новая проверка', () => {
  assert.notEqual(changeId('A', 'stats', { S: 2 }), changeId('A', 'stats', { S: 3 }));
});

// ── Сравнение «Было → Стало» и категории (src/catalog/watch-diff.js) ──
import fs from 'node:fs';
import { diffValue, classify, annotate, textDiff, canonical, decisionOf, fingerprint } from '../src/catalog/index.js';
import { loreBlocks } from '../src/catalog/sources/neu.js';

const ab = (name, desc, kind = 'ability') => ({ kind, name, trigger: 'RIGHT CLICK', button: 'right', desc });

test('массив способностей: без [object Object], замена способности — замена, а не «изменён порядок»', () => {
  const ops = diffValue([ab('Wither Impact', 'Teleports 10 blocks.')], [ab('Shadow Fury', 'Rapidly teleports to 5 enemies.')], { field: 'abilities' });
  assert.equal(ops.length, 1);
  assert.equal(ops[0].op, 'changed');
  assert.equal(ops[0].replaced, true);
  assert.match(ops[0].path.join(' '), /способность «Wither Impact» → способность «Shadow Fury»/);
  assert.match(ops[0].before, /Wither Impact: Teleports 10 blocks/);
  assert.ok(!JSON.stringify(ops).includes('[object Object]'));
  const c = classify({ field: 'abilities', before: [ab('Wither Impact', 'x')], after: [ab('Shadow Fury', 'y')] });
  assert.equal(c.category, 'critical');
});

test('способность: изменилось описание и Mana Cost — видно поле и слова', () => {
  const a = [{ ...ab('Wither Impact', 'Deals 10,000 damage.'), manaCost: 300 }, ab('Other', 'same')];
  const b = [ab('Other', 'same'), { ...ab('Wither Impact', 'Deals 12,000 damage.'), manaCost: 250 }];
  const ops = diffValue(a, b, { field: 'abilities' });
  assert.deepEqual(ops.map(o => o.path.join(' · ')).sort(), ['способность «Wither Impact» · Mana Cost', 'способность «Wither Impact» · описание']);
  const d = ops.find(o => o.words);
  assert.deepEqual(d.words.filter(w => w.t !== 'same').map(w => `${w.t}:${w.s}`), ['del:10,000', 'add:12,000']);
});

test('порядок ключей объекта — не изменение; перестановка строк — «другой порядок»', () => {
  assert.deepEqual(diffValue({ strength: 10, crit_damage: 5 }, { crit_damage: 5, strength: 10 }), []);
  assert.equal(canonical({ b: 1, a: [{ d: 1, c: 2 }] }), canonical({ a: [{ c: 2, d: 1 }], b: 1 }));
  assert.equal(fingerprint({ b: 1, a: 2 }), fingerprint({ a: 2, b: 1 }));
  const ops = diffValue(['one line', 'two line'], ['two line', 'one line'], { field: 'effects' });
  assert.deepEqual(ops.map(o => o.op), ['moved']);
  assert.equal(classify({ field: 'effects', before: ['one line', 'two line'], after: ['two line', 'one line'] }).category, 'cosmetic');
});

test('статы: изменение по имени стата', () => {
  const ops = diffValue({ strength: 10, crit_damage: 5 }, { strength: 12, crit_damage: 5 }, { field: 'stats' });
  assert.deepEqual(ops.map(o => `${o.path.join('')} ${o.before} → ${o.after}`), ['Strength 10 → 12']);
  assert.equal(classify({ field: 'stats', before: { strength: 10 }, after: { strength: 12 } }).category, 'critical');
});

test('текст: разница по словам', () => {
  assert.deepEqual(textDiff('Grants +10 Pet Growth', 'Grants +15 Pet Growth').map(w => w.t), ['same', 'del', 'add', 'same']);
});

test('очередь 15.12: Right-click — косметика, повтор/обрезка/массовая потеря — подозрительно, числа — критично', () => {
  const list = JSON.parse(fs.readFileSync(new URL('./fixtures/watch-queue-1215.json', import.meta.url), 'utf8')).changes;
  annotate(list);
  const cat = (id, f) => list.find(c => c.id === id && c.field === f);
  assert.equal(cat('ANGLER_BELT', 'effects').category, 'cosmetic');
  assert.match(cat('ANGLER_BELT', 'effects').reasons[0], /Right-click to equip!/);
  assert.equal(cat('ANGLER_HELMET', 'abilities').category, 'suspicious');
  assert.match(cat('ANGLER_HELMET', 'abilities').reasons[0], /сразу у 8 вещей пропало: Tiered Bonus «Deepness Within»/);
  assert.equal(cat('RAT_JETPACK', 'effects').category, 'suspicious');
  assert.match(cat('RAT_JETPACK', 'effects').reasons[0], /обрезан/);
  assert.equal(cat('REAPER_ONI_MASK', 'effects').category, 'suspicious');
  assert.match(cat('REAPER_ONI_MASK', 'effects').reasons[0], /Reaper Mask and Reaper Mask/);
  assert.equal(cat('PRIMORDIAL_HUNTER', 'effects').category, 'suspicious');
  assert.equal(cat('PET_ITEM_COMBAT_SKILL_BOOST_COMMON', 'effects').category, 'critical');
  assert.match(cat('PET_ITEM_COMBAT_SKILL_BOOST_COMMON', 'effects').summary, /\+10 Pet Growth.*→.*\+15 Pet Growth/);
  assert.equal(cat('BLADE_OIL', 'effects').category, 'critical');
  for (const c of list) assert.ok(!c.summary.includes('[object Object]') && !c.summary.includes('изменён порядок'), c.summary);
});

test('описание без чисел — значимая правка', () => {
  assert.equal(classify({ field: 'effects', before: ['Applies the Slippery reforge.'], after: ['Applies the Tangled reforge.'] }).category, 'significant');
});

test('подозрительная правка Hypixel не входит сама, ждёт проверки', () => {
  const p = { items: { X: { name: 'X', stats: { a: 1, b: 2, c: 3, d: 4 }, from: { stats: 'hypixel' } } } };
  const n = { items: { X: { name: 'X', stats: { a: 1 }, from: { stats: 'hypixel' } } } };
  const d = watchDiff(p, n);
  assert.equal(d.hypixel.length, 0);
  assert.equal(d.other[0].category, 'suspicious');
  holdUnreviewed(n, p, d.other, {});
  assert.deepEqual(n.items.X.stats, { a: 1, b: 2, c: 3, d: 4 });
});

test('косметика входит сразу отдельным списком и не занимает очередь', () => {
  const p = { items: {} }, n = { items: {} };
  for (let i = 0; i < 4; i++) { p.items[`C${i}`] = { effects: ['Use it.', 'Right-click to equip!'], from: { effects: 'neu' } }; n.items[`C${i}`] = { effects: ['Use it.'], from: { effects: 'neu' } }; }
  p.items.R = { effects: ['Deals +10% damage.'], from: { effects: 'neu' } }; n.items.R = { effects: ['Deals +20% damage.'], from: { effects: 'neu' } };
  const d = watchDiff(p, n, { max: 2 });
  assert.deepEqual(d.other.map(c => c.id), ['R']);
  assert.equal(d.cosmetic.length, 2);
  holdUnreviewed(n, p, d.other, {});
  assert.deepEqual(n.items.C0.effects, ['Use it.']);
});

test('решение по старому ключу (до канонического отпечатка) находится', () => {
  const p = { items: { X: { name: 'X', stats: { s: 1 }, from: { stats: 'neu' } } } };
  const n = { items: { X: { name: 'X', stats: { z: 2, a: 1 }, from: { stats: 'neu' } } } };
  const [ch] = watchDiff(p, n).other;
  assert.ok(ch.legacyKey);
  assert.equal(decisionOf(ch, { [ch.legacyKey]: 'rejected' }), 'rejected');
  holdUnreviewed(n, p, [ch], { [ch.legacyKey]: 'accepted' });
  assert.deepEqual(n.items.X.stats, { z: 2, a: 1 });
});

test('NEU: служебные строки не попадают в описание, «MYTHIC rarity.» не обрезает текст', () => {
  assert.deepEqual(loreBlocks(['§7Fishing Speed: §b+1', '', '§eRight-click to equip!', '', '§8This item can be reforged!', '§f§lCOMMON BELT']).effects, []);
  assert.deepEqual(loreBlocks(['§7Use at §bKat §7to upgrade §eRat Pets §7to', '§d§lMYTHIC §7rarity.', '', '§d§lMYTHIC']).effects, ['Use at Kat to upgrade Rat Pets to MYTHIC rarity.']);
  assert.deepEqual(loreBlocks(['§7Some text.', '', '§6§lLEGENDARY DUNGEON SWORD']).effects, ['Some text.']);
});
