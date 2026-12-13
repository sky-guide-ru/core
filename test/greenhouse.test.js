import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { config } from '../src/config.js';
import { greenhouseData, plantingList, greenhouseStages, verifyLayout, prune, simulate, checkGrid, planGrid, spots, profitRows, growthCycleHours, greenhousePage, greenhouseCheck, greenhousePlan, greenhouseProfit, greenhouseList, getGreenhouseState, setGreenhouseState, cleanGreenhouseState } from '../src/greenhouse/index.js';
import { _resetGreenhouseState } from '../src/greenhouse/state.js';

const item = (id, name, rarity = 'COMMON', kind = 'mutation') => ({ id, name, kind, rarity });
const src = (output, inputs, more = {}) => ({ kind: 'mutation', output, inputs, surface: 'Farmland', stages: 4, chance: 25, spreads: 8, drops: [{ id: 'WHEAT', count: 100 }], ...more });
// Маленький справочник: две мутации от культур, одна от мутаций с полным кольцом, одна 2×2 и одна с соседом 2×2
const CAT = {
  items: {
    WHEAT: item('WHEAT', 'Wheat', 'COMMON', 'material'), CARROT_ITEM: item('CARROT_ITEM', 'Carrot', 'COMMON', 'material'),
    ALPHA: item('ALPHA', 'Alpha'), BETA: item('BETA', 'Beta'), RING: item('RING', 'Ring', 'RARE'), BIG: item('BIG', 'Big', 'EPIC'), NEAR: item('NEAR', 'Near', 'LEGENDARY'), ALONE: item('ALONE', 'Alone'),
  },
  sources: {
    a: src('ALPHA', [{ id: 'WHEAT', count: 2 }]),
    b: src('BETA', [{ id: 'CARROT_ITEM', count: 1 }, { id: 'WHEAT', count: 1 }]),
    r: src('RING', [{ id: 'ALPHA', count: 4 }, { id: 'BETA', count: 4 }], { stages: 8, chance: 20 }),
    g: src('BIG', [{ id: 'ALPHA', count: 6 }, { id: 'BETA', count: 6 }], { size: 2 }),
    n: src('NEAR', [{ id: 'BIG', count: 4, plants: 2 }, { id: 'RING', count: 2 }]),
    l: src('ALONE', [], { condition: '0 adjacent crops', chance: 6 }),
  },
};
const data = greenhouseData(CAT);
const grid = rows => rows.map(r => r.padEnd(10, '.')).join('').split('').map(c => ({ w: 'WHEAT', c: 'CARROT_ITEM', a: 'ALPHA', b: 'BETA', B: 'BIG' }[c] || null)).concat(new Array(100).fill(null)).slice(0, 100);

test('данные: клетки и растения, ступени, размер', () => {
  assert.equal(data.mutations.length, 6);
  assert.deepEqual(data.byId.NEAR.inputs.map(i => [i.id, i.cells, i.plants]), [['BIG', 4, 2], ['RING', 2, 2]]);
  assert.equal(data.byId.BIG.size, 2);
  assert.deepEqual(['ALPHA', 'RING', 'BIG', 'NEAR'].map(id => data.byId[id].tier), [1, 2, 2, 3]);
  assert.ok(data.plants.some(p => p.id === 'WHEAT'));
});

test('что посадить: каждая мутация один раз, изученная ветка не раскрывается', () => {
  const all = plantingList(data, 'NEAR');
  assert.deepEqual(all.steps.map(s => s.id), ['ALPHA', 'BETA', 'BIG', 'RING', 'NEAR']);
  assert.deepEqual(Object.fromEntries(all.seeds.map(s => [s.id, s.count])), { WHEAT: 3, CARROT_ITEM: 1 });
  assert.equal(all.stages, 4 + 8 + 4);
  const part = plantingList(data, 'NEAR', new Set(['BIG', 'RING']));
  assert.deepEqual(part.steps.map(s => s.id).sort(), ['BIG', 'NEAR', 'RING']);
  assert.equal(part.seeds.length, 0);
  assert.equal(part.stages, 4);
});

test('проверка сетки: соседи считаются по 8 клеткам, закрытые клетки не в счёт', () => {
  const cells = grid(['w.w']);
  assert.deepEqual(spots(cells, data.byId.ALPHA), [[1, 0], [1, 1]]);
  const open = new Uint8Array(100); [0, 1, 2].forEach(i => { open[i] = 1; });
  assert.deepEqual(spots(cells, data.byId.ALPHA, { open }), [[1, 0]]);
  const r = checkGrid(cells, data.byId, { target: 'BETA' });
  assert.deepEqual(r.spawn[1], ['ALPHA']);
  assert.equal(r.target.spots.length, 0);
  assert.deepEqual(r.target.missing.need, [{ id: 'CARROT_ITEM', cells: 1 }]);
});

test('проверка сетки: место 2×2 и кольцо вокруг него', () => {
  const cells = grid(['aaab', 'a..b', 'a..b', 'abbb']);
  assert.deepEqual(spots(cells, data.byId.BIG), [[1, 1]]);
  cells[0] = null;
  assert.equal(spots(cells, data.byId.BIG).length, 0);
  assert.deepEqual(checkGrid(cells, data.byId, { target: 'BIG' }).target.missing.need, [{ id: 'ALPHA', cells: 1 }]);
});

test('подбор: одна цель, полное кольцо на маленьком участке, две цели вместе', () => {
  const one = planGrid(['ALPHA'], data.byId, { iters: 1500 });
  assert.ok(one.targets[0].spots.length >= 60, `мест ${one.targets[0].spots.length}`);
  const open = new Uint8Array(100); for (let y = 3; y < 6; y++) for (let x = 3; x < 6; x++) open[y * 10 + x] = 1;
  const ring = planGrid(['RING'], data.byId, { open, iters: 500 });
  assert.deepEqual(ring.targets[0].spots, [[4, 4]]);
  assert.ok(ring.cells.every((v, i) => !v || open[i]));
  const two = planGrid(['RING', 'ALPHA'], data.byId, { iters: 1500 });
  assert.ok(two.targets.every(t => t.spots.length > 0));
  // всё, что обещано, подтверждает проверка
  const chk = checkGrid(two.cells, data.byId, { target: 'RING' });
  assert.equal(chk.target.spots.length, two.targets.find(t => t.id === 'RING').spots.length);
});

test('подбор для страницы: нехватка клеток и пустая сетка, если цель не помещается', () => {
  const open = [44, 45, 46, 54, 55, 56];
  const r = greenhousePlan({ catalog: CAT, targets: ['RING'], open, iters: 500 });
  assert.equal(r.targets[0].spots.length, 0);
  assert.equal(r.targets[0].vinesShort, 3);
  assert.deepEqual(r.cells, {});
  const near = greenhousePlan({ catalog: CAT, targets: ['NEAR'], open, iters: 500 });
  assert.equal(near.targets[0].vinesShort, null);
  assert.equal(greenhousePlan({ catalog: CAT, targets: ['ALONE', 'NOPE'] }), null);
});

test('цикл роста и прибыль: ожидание по шансу, износ соседей по запасу', () => {
  assert.equal(growthCycleHours(), 4);
  assert.equal(growthCycleHours({ speed: 9, unique: 10 }), 4 / 1.75);
  const price = id => ({ WHEAT: 2, ALPHA: 800, BETA: 400, RING: 5000, ETHEREAL_VINE: 20000 }[id] || 0);
  const rows = profitRows(data, { price, ff: 100 });
  const ring = rows.find(r => r.id === 'RING');
  assert.equal(ring.hours, (100 / 20 + 8) * 4);
  assert.equal(ring.crops, 100 * 2 * 2);
  assert.equal(ring.vine, 0.25 * 20000);
  assert.equal(ring.wear, (800 * 4 + 400 * 4) / 8);
  assert.equal(ring.profit, ring.crops + 5000 + ring.vine - ring.wear);
  assert.ok(!rows.some(r => r.id === 'ALONE'));
  const big = rows.find(r => r.id === 'BIG');
  assert.equal(big.perHour, big.profit / big.hours / 4);
  const page = greenhouseProfit({ catalog: CAT, price, ff: 100, speed: 99, unique: 3 });
  assert.equal(page.speed, 9);
  assert.equal(page.rows.length, rows.length);
});

test('страница: числа игрока, мутации из Sacks считаются изученными', () => {
  const member = { uuid: 'u1', garden: { upgrades: { GROWTH_SPEED: 4, YIELD: 2 } }, inv: { sacks: { ALPHA: 12, WHEAT: 500 } } };
  const p = greenhousePage({ catalog: CAT, member, state: { known: ['BETA', 'GONE'], open: null, cells: null }, price: id => (id === 'ALPHA' ? 800 : 0) });
  assert.equal(p.personal.speed, 4);
  assert.equal(p.personal.cycleHours, 4 / 1.2);
  assert.deepEqual(p.state.known.sort(), ['ALPHA', 'BETA']);
  assert.equal(p.state.open.length, 12);
  assert.deepEqual(p.fromGame, { known: false, open: false });
  assert.deepEqual(p.prices, { ALPHA: 800 });
  // игра отдаёт изученные мутации и клетки, открытые за Ethereal Vine: они важнее отметок, 12 стартовых клеток добавляются
  const game = { uuid: 'u1', garden: { upgrades: {}, analyzedMutations: ['ring', 'dead_plant'], discoveredMutations: ['ring', 'big'], greenhouseSlots: [{ x: 0, z: 0 }, { x: 9, z: 1 }, { x: 4, z: 4 }, { x: 99, z: 0 }] }, inv: { sacks: {} } };
  const gp = greenhousePage({ catalog: CAT, member: game, state: { known: ['BETA'], open: [1, 2, 3], cells: null } });
  assert.deepEqual(gp.state.known.sort(), ['BETA', 'RING']);
  assert.deepEqual(gp.personal.discovered, ['RING', 'BIG']);
  assert.equal(gp.state.open.length, 14);
  assert.ok(gp.state.open.includes(0) && gp.state.open.includes(19) && gp.state.open.includes(44));
  assert.deepEqual(gp.fromGame, { known: true, open: true });
  const guest = greenhousePage({ catalog: CAT });
  assert.equal(guest.personal.guest, true);
  assert.deepEqual(guest.state.known, []);
  assert.equal(greenhousePage({ catalog: null }), null);
  assert.equal(greenhouseList({ catalog: CAT, target: 'NEAR', have: ['BIG'] }).steps.length, 5);
  const chk = greenhouseCheck({ catalog: CAT, cells: { 0: 'WHEAT', 2: 'WHEAT', 5: 'HACK' }, target: 'ALPHA' });
  assert.equal(chk.used, 2);
  assert.equal(chk.target.spots.length, 2);
});

test('отметки игрока: чистка и сохранение по частям', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gh-'));
  const was = config.dataDir; config.dataDir = dir; _resetGreenhouseState();
  try {
    assert.deepEqual(cleanGreenhouseState({ known: ['ALPHA', 'bad id', 'ALPHA'], open: [5, 5, 100, -1, 'x', 3], cells: { 7: 'WHEAT', 200: 'WHEAT', 8: '<b>' } }), { known: ['ALPHA'], open: [3, 5], cells: { 7: 'WHEAT' } });
    assert.throws(() => setGreenhouseState(null, { known: [] }));
    setGreenhouseState('u1', { known: ['ALPHA'] });
    setGreenhouseState('u1', { cells: { 1: 'WHEAT' } });
    _resetGreenhouseState();
    assert.deepEqual(getGreenhouseState('u1'), { known: ['ALPHA'], open: null, cells: { 1: 'WHEAT' } });
    assert.deepEqual(getGreenhouseState('u2'), { known: null, open: null, cells: null });
  } finally { config.dataDir = was; _resetGreenhouseState(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('готовые лучшие посадки: каждая читается и даёт обещанное число мест', () => {
  const best = JSON.parse(fs.readFileSync(new URL('../src/catalog/data/mutation-best.json', import.meta.url), 'utf8'));
  for (const [id, l] of Object.entries(best.layouts)) {
    assert.equal(l.grid.length, 100, id);
    assert.ok([...l.grid].every(ch => ch === '.' || parseInt(ch, 36) < l.legend.length), id);
  }
});

// Все схемы, которые сайт предлагает игроку, на настоящих правилах мутаций: готовые лучшие, подбор под одну и под три цели,
// каждый этап пути до цели — на всех клетках, на 12 стартовых и на части сетки. Проверяет независимый счёт соседей (verify.js).
test('схемы посадки: каждая честная — соседи, блоки 2×2 и 3×3, открытые клетки, без лишних растений', () => {
  const REAL = JSON.parse(fs.readFileSync(new URL('./fixtures/greenhouse-mutations.json', import.meta.url), 'utf8'));
  const d = greenhouseData(REAL);
  const arr = map => { const c = new Array(100).fill(null); for (const [k, v] of Object.entries(map || {})) c[+k] = v; return c; };
  const opens = { all: undefined, start: [34, 35, 43, 44, 45, 46, 53, 54, 55, 56, 64, 65], part: [...Array(100).keys()].filter(i => i % 10 < 7 && i < 70) };
  const muts = d.mutations.filter(m => m.inputs.length);
  assert.ok(muts.length >= 30);
  const bad = [];
  const check = (what, cells, ids, open, claimed) => { const e = verifyLayout(cells, ids, d.byId, { open, claimed }); if (e.length) bad.push(`${what}: ${e.slice(0, 2).join('; ')}`); };
  for (const m of muts) {
    if (m.best) check(`лучшая ${m.id}`, m.best.cells, [m.id], undefined, { [m.id]: m.best.spots });
    for (const [on, open] of Object.entries(opens)) {
      const r = greenhousePlan({ catalog: REAL, targets: [m.id], open, iters: 600 });
      check(`подбор ${m.id} (${on})`, arr(r.cells), [m.id], open, { [m.id]: r.targets[0].spots.length });
      const path = greenhouseStages({ catalog: REAL, target: m.id, open });
      assert.equal(path.stages.at(-1).id, m.id);
      // подпись о сопернике: на снимке правил он один — Witherbloom в местах Zombud (те же 4 Dead Plant)
      if (on === 'all') assert.deepEqual((path.stages.at(-1).rivals || []).map(x => x.id), m.id === 'ZOMBUD' ? ['WITHERBLOOM'] : [], `соперники ${m.id}`);
      for (const s of path.stages) if (s.cells) check(`этап ${s.id} пути к ${m.id} (${on})`, arr(s.cells), [s.id], open, { [s.id]: s.spots });
    }
  }
  for (let i = 0; i < muts.length; i += 5) {
    const ids = [muts[i].id, muts[(i + 7) % muts.length].id, muts[(i + 13) % muts.length].id];
    const r = greenhousePlan({ catalog: REAL, targets: ids, open: opens.part, iters: 600 });
    check(`подбор ${ids.join('+')}`, arr(r.cells), r.targets.map(t => t.id), opens.part, Object.fromEntries(r.targets.map(t => [t.id, t.spots.length])));
  }
  assert.deepEqual(bad, []);
});

test('путь по этапам: соседи-мутации выращиваются раньше, запас из Sacks пропускает этап', () => {
  const p = greenhouseStages({ catalog: CAT, target: 'NEAR' });
  const order = p.stages.map(s => s.id);
  assert.equal(order.at(-1), 'NEAR');
  for (const s of p.stages) for (const pl of s.plants || []) if (pl.mutation) assert.ok(order.indexOf(pl.id) < order.indexOf(s.id), `${pl.id} до ${s.id}`);
  // каждому этапу хватает урожая прошлых: нужно не меньше, чем сажает любой следующий этап
  for (const s of p.stages) for (const pl of s.plants || []) if (pl.mutation) assert.ok(p.stages.find(x => x.id === pl.id).need >= pl.count);
  const rich = greenhouseStages({ catalog: CAT, target: 'NEAR', stock: { BIG: 99, RING: 99 } });
  assert.deepEqual(rich.stages.filter(s => !s.skip).map(s => s.id), ['NEAR']);
  assert.equal(greenhouseStages({ catalog: CAT, target: 'NOPE' }), null);
});

test('убрать лишнее: растение без пользы уходит, число мест не падает', () => {
  const cells = grid(['ww........', '..........', '.......w..']);
  const out = prune(cells, ['ALPHA'], data.byId);
  assert.equal(out[27], null);
  assert.equal(spots(out, data.byId.ALPHA).length, spots(cells, data.byId.ALPHA).length);
  assert.deepEqual(verifyLayout(out, ['ALPHA'], data.byId), []);
  assert.ok(verifyLayout(cells, ['ALPHA'], data.byId).some(e => e.startsWith('junk')));
});

test('песочница: сосед считается только взрослым, мутация появляется и собирается, запас соседей убывает', () => {
  const REAL = JSON.parse(fs.readFileSync(new URL('./fixtures/greenhouse-mutations.json', import.meta.url), 'utf8'));
  const d = greenhouseData(REAL);
  // Dustgrain: 2 клетки Wheat рядом; Wheat растёт 8 стадий — до 8-го цикла мутации быть не может
  const cells = new Array(100).fill(null); cells[44] = 'WHEAT'; cells[46] = 'WHEAT';
  const r = simulate(d, { cells, cycles: 80, seed: 3 });
  assert.ok(r.first.DUSTGRAIN >= 8, `первое появление на цикле ${r.first.DUSTGRAIN}`);
  assert.ok(r.harvested.DUSTGRAIN >= 1);
  assert.equal(r.frames.length, 81);
  assert.deepEqual(r.frames[0].young[44], [0, 8]);
  assert.ok(r.frames.every(f => f.events.every(e => e.t !== 'spawn' || e.id === 'DUSTGRAIN' || e.id === 'LONELILY')));
  // одинаковое зерно — одинаковый прогон
  assert.deepEqual(simulate(d, { cells, cycles: 80, seed: 3 }).harvested, r.harvested);
  // закрытые клетки: мутация на них не появляется
  const open = new Uint8Array(100); open[44] = open[46] = 1;
  assert.deepEqual(simulate(d, { cells, open, cycles: 60 }).spawned, {});
  // Wheat увядает: запас 12, срок 3 дня — на долгом прогоне появляется Dead Plant
  const long = simulate(d, { cells, cycles: 240, seed: 5 });
  assert.ok(long.frames.some(f => f.events.some(e => e.t === 'decay' && e.id === 'WHEAT')));
});

test('песочница на всех готовых посадках: цель появляется на каждой', () => {
  const REAL = JSON.parse(fs.readFileSync(new URL('./fixtures/greenhouse-mutations.json', import.meta.url), 'utf8'));
  const d = greenhouseData(REAL);
  const never = [];
  for (const m of d.mutations.filter(x => x.best)) {
    const grow = Math.max(0, ...[...new Set(m.best.cells.filter(Boolean))].map(t => (d.byId[t] ? d.byId[t].stages || 0 : 15)));
    const r = simulate(d, { cells: m.best.cells, cycles: Math.min(240, grow + 40), seed: 11, frames: false });
    if (!r.spawned[m.id]) never.push(m.id);
  }
  assert.deepEqual(never, []);
});
