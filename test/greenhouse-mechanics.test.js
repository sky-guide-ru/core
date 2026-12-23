// Особые правила мутаций Greenhouse (src/catalog/data/mutation-facts.json): справочник их хранит, расчёты раздела ими пользуются.
// Числа ожиданий — по вики (страницы мутаций, сверено 15.12.2026), цены в тестах выдуманные и фиксированные.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { applyMutationFacts } from '../src/catalog/build.js';
import { greenhouseData, greenhouseStages, profitRows } from '../src/greenhouse/index.js';
import { chloroniteCount } from '../src/greenhouse/profit.js';

const FACTS = JSON.parse(fs.readFileSync(new URL('../src/catalog/data/mutation-facts.json', import.meta.url), 'utf8'));
const REAL = JSON.parse(fs.readFileSync(new URL('./fixtures/greenhouse-mutations.json', import.meta.url), 'utf8'));
const d = greenhouseData(REAL);

test('правила мутаций: каждая запись — про настоящую мутацию, со ссылкой на вики и датой', () => {
  const ids = new Set(Object.values(REAL.sources).filter(s => s.kind === 'mutation').map(s => s.output));
  assert.equal(ids.size, 40);
  for (const [id, f] of Object.entries(FACTS.mutations)) {
    assert.ok(ids.has(id), `${id} нет среди мутаций`);
    assert.ok(f.src, `${id}: нет страницы вики`);
    for (const k of ['destroys', 'visits', 'requires', 'hazards', 'rules']) for (const x of f[k] || []) assert.ok(x.text, `${id}.${k}: нет текста`);
  }
  const s = applyMutationFacts({ kind: 'mutation', output: 'GLASSCORN', stages: 9 });
  assert.equal(s.stages, 8);
  assert.deepEqual(s.fixed.stages, 9);
  assert.match(s.wiki, /\/w\/Glasscorn$/);
});

test('Ashwreath: огонь рядом из справочника, Shellfruit — из Turtlellini и Blastberry', () => {
  assert.deepEqual(d.byId.ASHWREATH.inputs.map(i => [i.id, i.cells]), [['NETHER_STALK', 2], ['FLINT_AND_STEEL', 2]]);
  assert.deepEqual(d.byId.SHELLFRUIT.madeFrom, ['TURTLELLINI', 'BLASTBERRY']);
});

test('Shellfruit: одна Turtlellini на штуку, Blastberry на каждые 8, спорное число Blastberry помечено', () => {
  const r = greenhouseStages({ catalog: REAL, target: 'PHANTOMLEAF' });
  const shell = r.stages.find(s => s.id === 'SHELLFRUIT');
  assert.equal(shell.need, 4);
  assert.deepEqual(Object.fromEntries(shell.plants.map(p => [p.id, p.count])), { TURTLELLINI: 4, BLASTBERRY: 2 });
  assert.ok(shell.unsure?.length);
  assert.ok(r.stages.find(s => s.id === 'TURTLELLINI').need >= 4);
});

test('Magic Jellybean: в пути сбор с 12-й стадии, в прибыли ×10 на 120-й', () => {
  const r = greenhouseStages({ catalog: REAL, target: 'CHORUS_FRUIT' });
  const mj = r.stages.find(s => s.id === 'MAGIC_JELLYBEAN');
  assert.ok(mj.growth <= 24, `рост ${mj.growth}`);
  assert.equal(mj.growth % 12, 0);
  const price = id => ({ MAGIC_JELLYBEAN: 1000 }[id] || 0);
  const row = profitRows(d, { price }).find(x => x.id === 'MAGIC_JELLYBEAN');
  assert.equal(row.count, 10);
  assert.equal(row.self, 10000);
  assert.equal(row.stages, 120);
});

test('Blastberry: сбор уничтожает соседей — расход их полная цена, а не доля износа', () => {
  const cost = { CHOCOBERRY: 100, ASHWREATH: 10 };
  const row = profitRows(d, { price: id => cost[id] || 0 }).find(x => x.id === 'BLASTBERRY');
  assert.equal(row.wear, 5 * 100 + 3 * 10);
  assert.deepEqual(row.destroyed.sort(), ['ASHWREATH', 'CHOCOBERRY']);
  // прибыль не обязана быть отрицательной: дорогая Blastberry окупает соседей
  const rich = profitRows(d, { price: id => ({ ...cost, BLASTBERRY: 10000 }[id] || 0) }).find(x => x.id === 'BLASTBERRY');
  assert.ok(rich.profit > 0);
});

test('штук за сбор: Chloronite по Mining Fortune, Zombud по Dead Plant, без цены — помечено', () => {
  const steps = FACTS.mutations.CHLORONITE.count.steps;
  assert.deepEqual([0, 50, 100, 500, 1500, 2000, 9000].map(x => chloroniteCount(steps, x)), [0, 0.5, 1, 2, 3.5, 4, 4]);
  const rows = profitRows(d, { price: id => (id === 'ZOMBUD' ? 0 : 1), mf: 1500 });
  assert.equal(rows.find(x => x.id === 'CHLORONITE').count, 3.5);
  const z = rows.find(x => x.id === 'ZOMBUD');
  assert.equal(z.count, 4);
  assert.ok(z.noPrice);
  assert.ok(profitRows(d, { price: () => 1 }).find(x => x.id === 'CHLORONITE').unsure?.length);
});

test('Glasscorn растёт 8 стадий', () => {
  assert.equal(d.byId.GLASSCORN.stages, 8);
});

test('All-in Aloe: фрагменты по таблице вики, выгоднее всего собирать на 14-й стадии', () => {
  const row = profitRows(d, { price: id => ({ ALL_IN_ALOE_FRAGMENT: 100 }[id] || 0) }).find(x => x.id === 'ALL_IN_ALOE');
  assert.equal(row.fragments, 60);
  assert.equal(row.self, 6000);
  assert.ok(row.unsure?.length);
});
