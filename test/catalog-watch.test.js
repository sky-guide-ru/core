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
import { loreBlocks, fromNeu } from '../src/catalog/sources/neu.js';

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
  assert.notEqual(classify({ field: 'effects', before: ['one line', 'two line'], after: ['two line', 'one line'] }).category, 'cosmetic', 'порядок строк лора значим');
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
  const d = watchDiff(p, n);
  assert.deepEqual(d.other.map(c => c.id), ['R']);
  assert.equal(d.cosmetic.length, 4, 'все в списке — для истории');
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

// ── После независимой проверки ──
import { doubledPhrase, SERVICE_LINE, truncated } from '../src/catalog/watch-diff.js';

test('массовое удаление служебных строк — косметика, а не «пропало у N вещей»', () => {
  const p = { items: {} }, n = { items: {} };
  for (let i = 0; i < 20; i++) { p.items[`E${i}`] = { effects: ['Wear it.', 'Right-click to equip!'], from: { effects: 'neu' } }; n.items[`E${i}`] = { effects: ['Wear it.'], from: { effects: 'neu' } }; }
  const d = watchDiff(p, n);
  assert.equal(d.other.length, 0);
  assert.equal(d.cosmetic.length, 20);
});

test('всё, что ждёт проверки, придерживается целиком, даже сверх max', () => {
  const p = { items: {} }, n = { items: {} };
  for (let i = 0; i < 8; i++) { p.items[`R${i}`] = { effects: [`Deals +${i}% damage.`], from: { effects: 'neu' } }; n.items[`R${i}`] = { effects: [`Deals +${i + 10}% damage.`], from: { effects: 'neu' } }; }
  const d = watchDiff(p, n);
  assert.equal(d.other.length, 8);
  holdUnreviewed(n, p, d.other, {});
  assert.deepEqual(n.items.R7.effects, ['Deals +7% damage.']);
});

test('отклонённая владельцем косметика не входит сама', () => {
  const p = { items: { X: { effects: ['A.', 'Right-click to equip!'], from: { effects: 'neu' } } } };
  const n = { items: { X: { effects: ['A.'], from: { effects: 'neu' } } } };
  const key = changeId('X', 'effects', ['A.']);
  const d = watchDiff(p, n, { decisions: { [key]: 'rejected' } });
  assert.equal(d.other.length, 1);
  assert.equal(d.cosmetic.length, 0);
});

test('служебные строки — только точный список; описание с «Right-click to consume and gain…» остаётся', () => {
  assert.ok(SERVICE_LINE.test('Right-click to equip!'));
  assert.ok(SERVICE_LINE.test('Right-click to send to Hunting Box! Shift Right-click to move all!'));
  assert.ok(!SERVICE_LINE.test('Right-click to consume and gain the Jerry Effect (20:00): +100 Health +20 Strength'));
  assert.ok(!SERVICE_LINE.test('Right-click to consume! (Requires active Booster Cookie)'));
  assert.deepEqual(loreBlocks(['§eRight-click to consume and gain the Jerry Effect (20:00): +20 Strength']).effects, ['Right-click to consume and gain the Jerry Effect (20:00): +20 Strength']);
  const c = classify({ field: 'effects', before: ['Right-click to consume and gain +20 Strength'], after: ['Right-click to consume and gain +30 Strength'] });
  assert.equal(c.category, 'critical');
});

test('звёзды (массив массивов) и способности 2→2: изменение, а не потеря', () => {
  const p = { items: {} }, n = { items: {} };
  for (let i = 0; i < 6; i++) { p.items[`S${i}`] = { stars: [[{ essence: 'WITHER', amount: 20 }]], from: { stars: 'hypixel' } }; n.items[`S${i}`] = { stars: [[{ essence: 'WITHER', amount: 25 }]], from: { stars: 'hypixel' } }; }
  const d = watchDiff(p, n);
  assert.equal(d.hypixel.length, 6);
  assert.equal(d.other.length, 0);
  const ops = diffValue([ab('A', 'a'), ab('B', 'b')], [ab('C', 'c'), ab('D', 'd')], { field: 'abilities' });
  assert.deepEqual(ops.map(o => o.op), ['changed', 'changed']);
  assert.equal(classify({ field: 'abilities', before: [ab('A', 'a'), ab('B', 'b')], after: [ab('B', 'b'), ab('A', 'a')] }).category, 'cosmetic');
});

test('повтор фразы: две разные вещи и названия мест не считаются повтором', () => {
  assert.equal(doubledPhrase('applied to Reaper Mask and Reaper Mask.'), 'Reaper Mask and Reaper Mask');
  assert.equal(doubledPhrase('applied to Reaper Mask, Reaper Mask.'), 'Reaper Mask, Reaper Mask');
  assert.equal(doubledPhrase('applied to Rekindled Ember Helmet and Ember Helmet.'), null);
  assert.equal(doubledPhrase('Found in West Village and Village Plaza.'), null);
  assert.equal(doubledPhrase('Use Ice and Ice Spray Wand.'), null);
});

test('обрезка: только если старое кончалось точкой, а новое оборвано', () => {
  assert.ok(truncated('Use at Kat to upgrade Rat Pets to Mythic rarity.', 'Use at Kat to upgrade Rat Pets to'));
  assert.ok(!truncated('First sentence. Second sentence.', 'First sentence.'));
});

test('пустое → пустое и разница только в §-кодах', () => {
  assert.deepEqual(diffValue([], null), []);
  const ops = diffValue(['§aGreen text'], ['§bGreen text'], { field: 'effects' });
  assert.ok(ops.length === 0 || ops.every(o => o.op === 'format'));
});

// ── Ревью Codex 15.12: исчезновение вещей и графа, новая версия core ──
import { watchGuard, ITEM } from '../src/catalog/index.js';

const many = (n, f) => { const items = {}; for (let i = 0; i < n; i++) items[`I${i}`] = f(i); return items; };

test('600 вещей пропали: не ноль правок, а держатся на сайте и сборка отклоняется защитой', () => {
  const p = { items: many(600, i => ({ name: `Item ${i}`, rarity: 'RARE', sources: ['x'], from: { name: 'hypixel' } })), sources: { x: {} }, edges: [1, 2], nodes: { a: 1 } };
  const n = { items: {}, sources: {}, edges: [], nodes: {} };
  const d = watchDiff(p, n);
  assert.equal(d.other.length, 600);
  assert.ok(d.other.every(c => c.field === ITEM && c.category === 'suspicious'));
  holdUnreviewed(n, p, d.other, {});
  assert.equal(Object.keys(n.items).length, 600, 'пропавшие вещи остаются до решения');
  const g = watchGuard(p, { items: {}, sources: {}, edges: [], nodes: {} });
  assert.equal(g.block, true);
  assert.match(g.reasons.join(' '), /пропало вещей: 600 из 600/);
});

test('одна пропавшая вещь — на проверке, после «принять» уходит', () => {
  const p = { items: { A: { name: 'A' }, B: { name: 'B' } } };
  const n = { items: { A: { name: 'A' } } };
  const d = watchDiff(p, n);
  assert.deepEqual(d.other.map(c => [c.id, c.field, c.category]), [['B', ITEM, 'critical']]);
  const held = { items: { A: { name: 'A' } } };
  holdUnreviewed(held, p, d.other, {});
  assert.ok(held.items.B);
  const gone = { items: { A: { name: 'A' } } };
  holdUnreviewed(gone, p, d.other, { [d.other[0].key]: 'accepted' });
  assert.equal(gone.items.B, undefined);
  assert.equal(watchGuard(p, n).block, false);
});

test('защита: пропали рецепты или связи графа — сборка отклоняется', () => {
  const items = many(100, () => ({ name: 'x', sources: ['s'] }));
  const p = { items, sources: Object.fromEntries([...Array(100)].map((_, i) => [`s${i}`, {}])), edges: [...Array(100)].map((_, i) => i), nodes: {} };
  assert.equal(watchGuard(p, { ...p, edges: p.edges.slice(0, 90) }).block, true);
  assert.equal(watchGuard(p, { ...p, sources: Object.fromEntries(Object.entries(p.sources).slice(0, 90)) }).block, true);
  assert.equal(watchGuard(p, { ...p, edges: p.edges.slice(0, 98) }).block, false);
  const bare = { ...p, items: many(100, () => ({ name: 'x', sources: [] })) };
  assert.match(watchGuard(p, bare).reasons.join(' '), /потеряли все способы получения: 100/);
});

test('600 изменённых вещей — 600 правок на проверке (массовая правка видна целиком)', () => {
  const p = { items: many(600, i => ({ effects: [`Deals +${i}% damage.`], from: { effects: 'neu' } })) };
  const n = { items: many(600, i => ({ effects: [`Deals +${i + 1}% damage.`], from: { effects: 'neu' } })) };
  assert.equal(watchDiff(p, n).other.length, 600);
});

test('новая версия core: правки из неизменившегося NEU — от кода; обновившийся источник и вики — на проверке', () => {
  const p = { inputs: { neu: 'aaa', skyhanni: 'k1', hypixel: 1 }, items: {
    A: { effects: ['Deals +1 damage.'], from: { effects: 'neu' } }, B: { setBonus: 'Old', from: { setBonus: 'skyhanni' } }, C: { obtainment: 'x', from: { obtainment: 'wiki' } },
    D: { stats: { a: 1, b: 2, c: 3, d: 4 }, from: { stats: 'neu' } } } };
  const n = { inputs: { neu: 'aaa', skyhanni: 'k2', hypixel: 1 }, items: {
    A: { effects: ['Deals +2 damage.'], from: { effects: 'neu' } }, B: { setBonus: 'New', from: { setBonus: 'skyhanni' } }, C: { obtainment: 'y', from: { obtainment: 'wiki' } },
    D: { stats: { a: 1 }, from: { stats: 'neu' } } } };
  const d = watchDiff(p, n, { coreChanged: true });
  assert.deepEqual(d.code.map(c => c.id), ['A']);
  assert.deepEqual(d.other.map(c => c.id).sort(), ['B', 'C', 'D'], 'SkyHanni обновился, вики без отпечатка, подозрительное держится всегда');
  const same = watchDiff(p, n);
  assert.equal(same.code.length, 0, 'без смены core всё на проверке');
});

test('числа и смысл — никогда не косметика', () => {
  for (const [a, b] of [[['Grants +10 Strength'], ['Grants +15 Strength']], [['Right-click to equip!', 'Heals 5 HP.'], ['Heals 6 HP.']], [['Applies the Slippery reforge.'], ['Applies the Tangled reforge.']]]) {
    assert.notEqual(classify({ field: 'effects', before: a, after: b }).category, 'cosmetic', `${a} → ${b}`);
  }
  assert.equal(classify({ field: 'effects', before: ['Heals 5 HP.', 'Right-click to equip!'], after: ['Heals 5 HP'] }).category, 'cosmetic');
});

// ── Вторая независимая проверка 15.12 ──
test('правка, ждущая решения, не уходит «от кода» при следующем обновлении core', () => {
  const p = { inputs: { neu: 'b' }, items: { X: { abilities: [ab('A', 'Deals 100.')], from: { abilities: 'neu' } } } };
  const n = { inputs: { neu: 'b' }, items: { X: { abilities: [ab('A', 'Deals 900.')], from: { abilities: 'neu' } } } };
  const first = watchDiff({ ...p, inputs: { neu: 'a' } }, n);
  const held = new Set(first.other.map(c => c.key));
  const d = watchDiff(p, n, { coreChanged: true, held });
  assert.equal(d.code.length, 0);
  assert.equal(d.other.length, 1);
});

test('отклонённая владельцем правка Hypixel (и косметика) не входит снова', () => {
  const p = { items: { X: { name: 'Aspect of the End', from: { name: 'hypixel' } } } };
  const n = { items: { X: { name: 'Aspect Of The End', from: { name: 'hypixel' } } } };
  const key = watchDiff(p, n).cosmetic[0].key;
  const d = watchDiff(p, n, { decisions: { [key]: 'rejected' } });
  assert.equal(d.other.length, 1);
  assert.equal(d.hypixel.length + d.cosmetic.length, 0);
});

test('ключ удаления зависит от прошлого значения: «принять» не действует на будущие удаления', () => {
  assert.notEqual(changeId('X', '*item', null, { name: 'A' }), changeId('X', '*item', null, { name: 'B' }));
  assert.notEqual(changeId('X', 'stats', null, { a: 1 }), changeId('X', 'stats', null, { a: 2 }));
});

test('порядок чисел, звёзд и регистр id — не косметика', () => {
  assert.notEqual(classify({ field: 'effects', before: ['Tier I:', '+5 Strength', 'Tier II:', '+10 Strength'], after: ['Tier I:', '+10 Strength', 'Tier II:', '+5 Strength'] }).category, 'cosmetic');
  assert.notEqual(classify({ field: 'tieredStats', before: { defense: [70, 80] }, after: { defense: [80, 70] } }).category, 'cosmetic');
  assert.notEqual(classify({ field: 'stars', before: [[{ essence: 'WITHER', amount: 15 }], [{ essence: 'WITHER', amount: 65 }]], after: [[{ essence: 'WITHER', amount: 65 }], [{ essence: 'WITHER', amount: 15 }]] }).category, 'cosmetic');
  assert.notEqual(classify({ field: 'requires', before: [{ type: 'skill', node: 'skill:combat:5' }], after: [{ type: 'skill', node: 'SKILL:COMBAT:5' }] }).category, 'cosmetic');
});

test('защита считает пропавшие ключи, а не сальдо; ловит медленную потерю от пика; без раздела — блок', () => {
  const e = n => [...Array(n)].map((_, i) => ({ from: `a${i}`, to: 'b', type: 't' }));
  const items = many(100, () => ({ name: 'x' }));
  const p = { items, sources: {}, edges: e(100), nodes: {} };
  const swapped = { ...p, edges: [...e(100).slice(50), ...[...Array(50)].map((_, i) => ({ from: `z${i}`, to: 'b', type: 't' }))] };
  assert.match(watchGuard(p, swapped).reasons.join(' '), /пропало связей графа: 50 из 100/);
  // то же число связей, другое содержимое: мелкая замена не блокирует, но видна; крупная — блок
  const few = { ...p, edges: [...e(100).slice(3), ...[...Array(3)].map((_, i) => ({ from: `z${i}`, to: 'b', type: 't' }))] };
  const gf = watchGuard(p, few);
  assert.equal(few.edges.length, 100);
  assert.equal(gf.block, false);
  assert.deepEqual([gf.lost.edges, gf.added.edges], [3, 3]);
  const retyped = { ...p, edges: e(100).map((x, i) => i < 10 ? { ...x, type: 'other' } : x) };
  assert.equal(watchGuard(p, retyped).block, true, 'сменился тип у 10% связей при том же числе');
  const slow = { ...p, edges: e(96) };
  assert.equal(watchGuard(p, slow).block, false);
  assert.equal(watchGuard(p, slow, undefined, { edges: 200 }).block, true);
  assert.equal(watchGuard(p, { edges: [], sources: {}, nodes: {} }).block, true);
});

test('защита не срабатывает на настоящем справочнике сама на себя', async () => {
  const zlib = await import('node:zlib');
  const f = '/mnt/project-files/catalog-snapshot/catalog.json.gz';
  if (!fs.existsSync(f)) return;
  const c = JSON.parse(zlib.gunzipSync(fs.readFileSync(f)));
  assert.equal(watchGuard(c, structuredClone(c)).block, false);
});

// ── Очередь 24.12: переезд значения — не пропажа (869 правок висели «подозрительными») ──
import { movedOps, groupKey } from '../src/catalog/index.js';

// настоящие значения из очереди 24.12 (сборка 20261224-541002)
const museumOld = { category: 'COMBAT', donationXp: { FINAL_DESTINATION: 8 }, parent: null, stage: 'EXPERT' };
const museumNew = { category: 'COMBAT', donationXp: null, mapped: ['STARRED_FINAL_DESTINATION_HELMET'], parent: null, sets: { FINAL_DESTINATION: 8 }, stage: 'EXPERT' };
const combat16 = { node: 'skill:combat:16', text: 'Combat 16', type: 'skill' };
const cata = n => ({ node: `catacombs:${n}`, text: `Catacombs ${n}`, type: 'catacombs' });

test('музей: donationXp → sets с теми же XP у 569 вещей — переезд, не «пропало у 569», правка Hypixel входит сама', () => {
  const p = { items: many(6, () => ({ name: 'x', museum: museumOld, from: { museum: 'hypixel' } })) };
  const n = { items: many(6, () => ({ name: 'x', museum: museumNew, from: { museum: 'hypixel' } })) };
  const d = watchDiff(p, n);
  assert.equal(d.other.length, 0);
  assert.equal(d.hypixel.length, 6);
  assert.notEqual(d.hypixel[0].category, 'suspicious');
  assert.match(d.hypixel[0].reasons[0], /перенос: donationXp → sets/);
});

test('требования: Catacombs переехал в dungeonRequires (часть и всё поле) — не пропажа; без dungeonRequires — подозрительно', () => {
  const mk = (req, dreq) => ({ name: 'x', requires: req, ...(dreq ? { dungeonRequires: dreq } : {}), from: { requires: 'hypixel', dungeonRequires: 'hypixel' } });
  const p = { items: { ...many(5, () => mk([combat16, cata(10)])), W1: mk([cata(9)]), W2: mk([cata(9)]), W3: mk([cata(9)]), W4: mk([cata(9)]), W5: mk([cata(9)]) } };
  const n = { items: { ...many(5, () => mk([combat16], [cata(10)])), W1: mk(null, [cata(9)]), W2: mk(null, [cata(9)]), W3: mk(null, [cata(9)]), W4: mk(null, [cata(9)]), W5: mk(null, [cata(9)]) } };
  const d = watchDiff(p, n);
  assert.equal(d.other.length, 0, d.other.map(c => c.reasons).join('; '));
  assert.equal(d.hypixel.length, 10);
  const part = d.hypixel.find(c => c.id === 'I0'), whole = d.hypixel.find(c => c.id === 'W1');
  assert.deepEqual(part.reasons, ['перенос: «Catacombs 10» → требования в Dungeons']);
  assert.deepEqual(whole.reasons, ['перенос: требования → требования в Dungeons']);
  assert.equal(whole.category, 'critical', 'смысл требования изменился: только в Dungeons');
  // то же без dungeonRequires: настоящая массовая потеря
  const lost = { items: { ...many(5, () => mk([combat16])), W1: mk(null), W2: mk(null), W3: mk(null), W4: mk(null), W5: mk(null) } };
  const dl = watchDiff(p, lost);
  assert.equal(dl.hypixel.length, 0);
  assert.ok(dl.other.every(c => c.category === 'suspicious'));
  assert.match(dl.other.find(c => c.id === 'I0').reasons[0], /сразу у 5 вещей пропало: «Catacombs 10»/);
  assert.match(dl.other.find(c => c.id === 'W1').reasons[0], /сразу у 5 вещей пропало: «Catacombs 9»/);
});

test('переезд — только объекты и списки: совпавшее число в другом поле не спасает пропажу', () => {
  const c = { field: 'stats', before: { strength: 5 }, after: null };
  const ops = diffValue(c.before, c.after, { field: 'stats' });
  assert.equal(movedOps(c, ops, { stats: null, npcSell: 5, gameStage: 'strength' }).size, 0);
  assert.equal(classify(c, ops, movedOps(c, ops, { npcSell: 5 })).category, 'suspicious');
  // служебные поля карточки (from, labels, sources) — не место переезда
  const r = { field: 'requires', before: [cata(9)], after: null };
  const rops = diffValue(r.before, r.after, { field: 'requires' });
  assert.equal(movedOps(r, rops, { labels: { req: [cata(9)] }, sources: [cata(9)] }).size, 0);
  assert.equal(movedOps(r, rops, { dungeonRequires: [cata(9)] }).size, 1);
});

test('одна группа — одна и та же правка у многих вещей без учёта чисел', () => {
  const mk = (id, n) => ({ id, name: id, field: 'requires', from: 'hypixel', before: [combat16, cata(n)], after: [combat16] });
  const list = [mk('A', 10), mk('B', 14), { ...mk('C', 10), field: 'effects', before: ['Deals +10 damage.'], after: ['Deals +12 damage.'] }];
  annotate(list, { cardOf: id => ({ dungeonRequires: [cata(id === 'A' ? 10 : 14)] }) });
  assert.equal(groupKey(list[0]), groupKey(list[1]));
  assert.notEqual(groupKey(list[0]), groupKey(list[2]));
});

test('группа: добавленное или убранное целиком сравнивается по тексту, числа не в счёт', () => {
  // 25.12 на сайте: «добавлено «Stats added when shot!»» у стрел и «Works while in Accessory Bag!» у аксессуаров попали в одну группу
  const mk = (id, before, after) => ({ id, name: id, field: 'effects', from: 'neu', before, after });
  const list = [mk('REDSTONE_TIPPED_ARROW', null, ['Stats added when shot!']), mk('GOLD_TIPPED_ARROW', null, ['Stats added when shot!']),
    mk('HEALING_RING', null, ['Works while in Accessory Bag!']), mk('A', null, ['Heals 5 Health per second.']), mk('B', null, ['Heals 12 Health per second.']),
    mk('C', ['Old line.'], null), mk('D', ['Other line.'], null)];
  annotate(list, { cardOf: () => null });
  const [arrow1, arrow2, ring, a, b, c, d] = list.map(groupKey);
  assert.equal(arrow1, arrow2);
  assert.notEqual(arrow1, ring);
  assert.equal(a, b);
  assert.notEqual(c, d);
});

test('NEU 24.12: «❣ Requires…» после статов не обрывает описание; значок Fragged (U+E068) — слово, а не повтор', () => {
  const arrow = loreBlocks(['§7Damage: §c+40', '§7Crit Chance: §c+10%', '', '§c❣ Requires §aCombat Skill 25§c.', '§8Stats added when shot!', '§5§lEPIC ARROW']);
  assert.deepEqual(arrow.effects, ['Stats added when shot!']);
  assert.equal(arrow.stats.damage, 40);
  // требование после текста по-прежнему конец блока
  assert.deepEqual(loreBlocks(['§7Some text.', '§c❣ Requires §aCombat Skill 25§c.', '§7Other text.', '§5§lEPIC']).effects, ['Some text.']);
  const skin = loreBlocks(['§7This skin can be applied to §6Reaper', '§6Mask§7 and §6\uE068 Reaper Mask§7.', '', '§9§lRARE COSMETIC']);
  assert.deepEqual(skin.effects, ['This skin can be applied to Reaper Mask and Fragged Reaper Mask.']);
  assert.equal(doubledPhrase(skin.effects[0]), null);
});

test('пометка «* Soulbound *» — не описание: флаг остаётся, убрать её из описания — косметика', () => {
  // Survivor Cube (NEU 25.12): пометка стоит в одном абзаце с «Works while in Accessory Bag!»
  const lore = ['§7Accessory Power: §6+8', '§7Vitality: §4+3', '', '§4☠ §cRequires §5Spider Slayer 7§c.', '§8§l* §8Soulbound §8§l*', '§8Works while in Accessory Bag!', '§9§lRARE ACCESSORY'];
  const cube = fromNeu({ id: 'SURVIVOR_CUBE', name: '§9Survivor Cube', rarity: 'RARE', lore });
  assert.deepEqual(cube.effects, ['Works while in Accessory Bag!']);
  assert.equal(cube.soulbound, 'SOLO');
  assert.deepEqual(loreBlocks(['§7Bring to Alcina in the Hub.', '', '§8§l* §8Co-op Soulbound §8§l*', '§f§lCOMMON']).effects, ['Bring to Alcina in the Hub.']);
  assert.ok(SERVICE_LINE.test('* Soulbound *') && SERVICE_LINE.test('* Co-op Soulbound *'));
  assert.ok(!SERVICE_LINE.test('* Soulbound * Works while in Accessory Bag!'));
  const alone = classify({ field: 'effects', before: ['Bring to Alcina in the Hub.', '* Co-op Soulbound *'], after: ['Bring to Alcina in the Hub.'] });
  assert.deepEqual(alone, { category: 'cosmetic', reasons: ['только служебная строка «* Co-op Soulbound *»'] });
  const inside = classify({ field: 'effects', before: ['* Soulbound * Works while in Accessory Bag!'], after: ['Works while in Accessory Bag!'] });
  assert.deepEqual(inside, { category: 'cosmetic', reasons: ['только пометка «* Soulbound *»'] });
  // только пометка и была: поле пустеет, но это не «пропало целиком»
  assert.equal(classify({ field: 'effects', before: ['* Soulbound *'], after: null }).category, 'cosmetic');
  // текст рядом с пометкой — по-прежнему правка
  assert.equal(classify({ field: 'effects', before: null, after: ['* Soulbound * Works while in Accessory Bag!'] }).category, 'significant');
  assert.notEqual(classify({ field: 'effects', before: ['* Soulbound * Deals +5 damage.'], after: ['Deals +8 damage.'] }).category, 'cosmetic');
  // у полей не-текста (id, числа) пометку не трогаем
  assert.notEqual(classify({ field: 'category', before: '* Soulbound * ORE', after: 'ORE' }).category, 'cosmetic');
});

test('заготовки лора питомцев NEU, которые были и раньше, — не «битый текст»; новая заготовка — битый', () => {
  // Megalodon 0.28 (MEGALODON;4): Magic Find ушёл из статов, перки переписаны — заготовки те же
  const before = ['Fishing Pet', 'Strength: +{STRENGTH} Ferocity: +{FEROCITY} Magic Find: +{MAGIC_FIND} Fishing Speed: +{FISHING_SPEED}', 'Blood Scent Deal up to +{0}% Damage based on the enemy\'s missing health'];
  const after = ['Fishing Pet', 'Strength: +{STRENGTH} Ferocity: +{FEROCITY} Fishing Speed: +{FISHING_SPEED}', 'Blood Scent Grants +{1} Magic Find on Sharks.'];
  assert.notEqual(classify({ field: 'effects', before, after }).category, 'suspicious');
  const broken = classify({ field: 'effects', before, after: [...after, 'Grants +{INTELLIGENCE} Intelligence.'] });
  assert.equal(broken.category, 'suspicious');
  assert.match(broken.reasons[0], /битый текст/);
  assert.equal(classify({ field: 'effects', before: ['Deals +5 damage.'], after: ['Deals +undefined damage.'] }).category, 'suspicious');
});
