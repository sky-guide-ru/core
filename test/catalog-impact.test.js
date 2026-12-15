// Пересчёт контрольных профилей: сравнение итогов, объяснение фактами, проблемы советов, циклы требований
import test from 'node:test';
import assert from 'node:assert/strict';
import { diffOutputs, factDiff, requireCycles, checkProblems, impactReport, refsIn, textLines } from '../src/catalog/impact.js';
import { CONTROL_PROFILES } from '../src/catalog/control-profiles.js';

const cat = (over = {}) => ({
  items: {
    SWORD: { id: 'SWORD', name: 'Sword', rarity: 'RARE', sources: ['craft:SWORD'], requires: [{ node: 'slayer:wolf:3', text: 'Wolf 3' }] },
    OLD: { id: 'OLD', name: 'Old Rod', noSource: 'legacy' },
    HOLE: { id: 'HOLE', name: 'Hole' },
    ...over,
  },
  nodes: { 'slayer:wolf:3': { id: 'slayer:wolf:3', kind: 'slayer_level' }, 'a:1': { id: 'a:1' }, 'a:2': { id: 'a:2' } },
  sources: { 'craft:SWORD': { kind: 'craft', inputs: [{ id: 'IRON', count: 3 }] } },
  edges: [{ from: 'a:1', to: 'a:2', type: 'requires' }, { from: 'a:2', to: 'a:1', type: 'requires' }],
});
const out = (o = {}) => ({
  plan: { stage: 'mid', directions: [{ id: 'combat', title: 'Combat', count: 3, first: 'Sword' }], now: { combat: [{ id: 'item:SWORD', title: 'Sword', refs: ['SWORD'] }] }, extras: [], next: [] },
  roadmap: [], gear: { loadouts: [] }, greenhouse: null,
  money: [{ id: 'm1', title: 'Метод', available: true, perHour: 100_000, refs: ['SWORD'] }],
  guides: { g: { title: 'Гайд', hash: 'a', summary: 's', lines: ['x'], refs: ['SWORD'] } },
  ...o,
});

test('контрольные профили: шесть этапов и режимов, без имён', () => {
  assert.deepEqual(CONTROL_PROFILES.map(p => p.id), ['early', 'mid', 'late', 'ironman', 'stranded', 'bingo']);
  for (const p of CONTROL_PROFILES) {
    const m = p.member();
    assert.equal(m.profileName, 'Control');
    assert.match(m.uuid, /^0+$/);
    assert.ok(Array.isArray(m.inv.armor), 'инвентарь полный: расчёт снаряжения не падает');
  }
  const mode = id => CONTROL_PROFILES.find(p => p.id === id).member().mode;
  assert.equal(mode('stranded').id, 'island');
  assert.equal(mode('bingo').market, false);
  assert.equal(mode('ironman').darkAuction, true);
});

test('одинаковые итоги — изменений нет; доход меньше 5% — не изменение', () => {
  assert.deepEqual(diffOutputs(out(), out()), []);
  const b = out({ money: [{ id: 'm1', title: 'Метод', available: true, perHour: 103_000, refs: [] }] });
  assert.deepEqual(diffOutputs(out(), b), []);
});

test('изменения: шаг, доход, текст гайда', () => {
  const after = out({
    plan: { ...out().plan, now: { combat: [{ id: 'item:SHIELD', title: 'Shield', refs: [] }] } },
    money: [{ id: 'm1', title: 'Метод', available: true, perHour: 80_000, refs: ['SWORD'] }],
    guides: { g: { title: 'Гайд', hash: 'b', summary: 's', lines: ['y'], refs: ['SWORD'] } },
  });
  const d = diffOutputs(out(), after);
  assert.ok(d.some(c => c.kind === 'plan' && c.change === 'added' && c.id === 'item:SHIELD'));
  assert.ok(d.some(c => c.kind === 'plan' && c.change === 'removed' && c.id === 'item:SWORD'));
  const m = d.find(c => c.kind === 'money');
  assert.equal(m.pct, -20);
  const g = d.find(c => c.kind === 'guide');
  assert.deepEqual(g.text, { gone: ['x'], new: ['y'] });
});

test('объяснение: факт справочника, сменившийся у вещи рекомендации', () => {
  const prev = cat(), next = cat({ SWORD: { ...cat().items.SWORD, requires: [{ node: 'slayer:wolf:3', text: 'Wolf 4' }] } });
  assert.deepEqual(factDiff(prev, next, ['SWORD']).map(f => f.field), ['requires']);
  const after = out({ money: [{ id: 'm1', title: 'Метод', available: false, perHour: 100_000, refs: ['SWORD'] }] });
  const rep = impactReport({ mid: out() }, { mid: after }, [{ id: 'mid', label: 'Середина' }], { prev, next });
  const c = rep.profiles[0].changes[0];
  assert.equal(c.explained, true);
  assert.equal(c.because[0].id, 'SWORD');
});

test('без прямой причины — explained: false и факты рядом', () => {
  const prev = cat(), next = cat({ OLD: { ...cat().items.OLD, name: 'Old Rod 2' } });
  const before = out({ guides: { g: { title: 'Гайд', hash: 'a', summary: 's', lines: [], refs: ['OLD'] } } });
  const after = out({ money: [{ id: 'm1', title: 'Метод', available: false, perHour: 100_000, refs: [] }], guides: before.guides });
  const c = impactReport({ p: before }, { p: after }, [{ id: 'p', label: 'P' }], { prev, next }).profiles[0].changes[0];
  assert.equal(c.explained, false);
  assert.equal(c.maybe[0].id, 'OLD');
});

test('проблемы: убрано из игры, нет способа, требование в пустоту, цикл', () => {
  const c = cat({ SWORD: { ...cat().items.SWORD, requires: [{ node: 'slayer:ghost:9', text: 'Ghost 9' }] } });
  const o = out({ plan: { ...out().plan, now: { combat: [{ id: 's', title: 'Шаг', refs: ['OLD', 'HOLE', 'SWORD', 'a:1'] }] } } });
  const kinds = [...new Set(checkProblems(o, c).map(p => p.kind))].sort();
  assert.deepEqual(kinds, ['broken_requirement', 'cycle', 'impossible', 'no_source']);
  assert.equal(requireCycles(c).length, 1);
});

test('ссылки на вещи и узлы и строки текста', () => {
  assert.deepEqual(refsIn({ a: 'SWORD и slayer:wolf:3, NOPE, item:OLD' }, cat()).sort(), ['OLD', 'SWORD', 'slayer:wolf:3']);
  assert.deepEqual(textLines([{ title: 'Заголовок', icon: 'SWORD', n: 5 }]), ['Заголовок', 'n: 5']);
});

test('совет про вещь, которой нет в справочнике, и покупки в режиме без рынка', () => {
  const o = out({
    mode: { market: false, darkAuction: false },
    roadmap: [{ id: 'buy', title: 'Купи на Bazaar', market: true, refs: [] }, { id: 'da', title: 'Dark Auction', dark: true, refs: [] }],
    plan: { ...out().plan, now: { combat: [{ id: 'item:GHOST', title: 'Ghost', refs: refsIn(['item:GHOST'], cat()) }] } },
  });
  const kinds = checkProblems(o, cat()).map(p => `${p.kind}:${p.ref}`).sort();
  assert.ok(kinds.includes('missing:missing:GHOST'));
  assert.ok(kinds.includes('impossible:market'));
  assert.ok(kinds.includes('impossible:dark_auction'));
});

test('вики: изменившаяся карточка советуемой вещи — отдельной строкой; Заработок находит вещи по названию', () => {
  const prev = cat({ BIG: { id: 'BIG', name: 'Giant Sword Of Doom', sources: ['craft:SWORD'] } });
  const next = cat({ BIG: { id: 'BIG', name: 'Giant Sword Of Doom', sources: ['craft:SWORD'], rarity: 'EPIC' } });
  assert.deepEqual(refsIn({ desc: 'Фарм с Giant Sword Of Doom в руке' }, prev, 10, { names: true }), ['BIG']);
  const o = out({ money: [{ id: 'm1', title: 'Метод', available: true, perHour: 1, refs: ['BIG'] }] });
  const rep = impactReport({ p: o }, { p: o }, [{ id: 'p', label: 'P' }], { prev, next });
  const w = rep.profiles[0].changes.find(c => c.kind === 'wiki');
  assert.equal(w.id, 'BIG');
  assert.equal(w.because[0].field, 'rarity');
});

test('одно название у двух вещей: берётся та, у которой есть способ получения', () => {
  const cat = { items: {
    NETHER_STAR: { name: 'Nether Star', sources: [] },
    CORRUPTED_NETHER_STAR: { name: 'Nether Star', sources: ['drop:CORRUPTED_NETHER_STAR'] },
    TWIN_A: { name: 'Twin Thing', sources: ['a'] }, TWIN_B: { name: 'Twin Thing', sources: ['b'] },
  } };
  const refs = refsIn({ text: 'С Vanquisher падают Nether Star; Twin Thing' }, cat, 300, { names: true });
  assert.ok(refs.includes('CORRUPTED_NETHER_STAR'), refs.join(','));
  assert.ok(!refs.includes('NETHER_STAR') && !refs.includes('TWIN_A') && !refs.includes('TWIN_B'), refs.join(','));
});
