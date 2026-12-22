// Шаг-сет брони: цена — сумма недостающих частей; вещь с Catacombs только в данжах — условие на карточке и шаг после рубежа
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { makeCtx } from '../src/advisor/lib/util.js';
import { setCatalog, MILESTONES } from '../src/plan/index.js';
import { setCost } from '../src/plan/feasible.js';
import { newbieMember } from './fixtures/newbie.js';

const cat = JSON.parse(fs.readFileSync(new URL('./fixtures/plan-catalog.json', import.meta.url), 'utf8'));
// справочник: у Superior Dragon Armor Catacombs 14 действует только в Dungeons (вики Superior_Dragon_Armor)
// (как в нынешнем справочнике: в requires только Combat 20, Catacombs — в dungeonRequires; срез в fixtures старше)
for (const s of ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS']) {
  const it = cat.items[`SUPERIOR_DRAGON_${s}`];
  it.requires = (it.requires || []).filter(r => !/^catacombs:/.test(r.node));
  it.dungeonRequires = [{ type: 'catacombs', node: 'catacombs:14', text: 'Catacombs 14' }];
}
setCatalog(cat);
const PRICE = { SUPERIOR_DRAGON_HELMET: 1.2e6, SUPERIOR_DRAGON_CHESTPLATE: 2.2e6, SUPERIOR_DRAGON_LEGGINGS: 2e6, SUPERIOR_DRAGON_BOOTS: 1e6 };

test('сет брони: цена шага — сумма частей, которых нет; без цены части — null', () => {
  const ms = MILESTONES['item:SUPERIOR_DRAGON_HELMET'];
  assert.equal(ms.set, true);
  const none = { owned: new Map() };
  assert.equal(setCost(none, ms, id => PRICE[id] || 0), 6.4e6);
  const two = { owned: new Map([['SUPERIOR_DRAGON_HELMET', 1], ['SUPERIOR_DRAGON_BOOTS', 1]]) };
  assert.equal(setCost(two, ms, id => PRICE[id] || 0), 4.2e6);
  assert.equal(setCost(none, ms, id => (id === 'SUPERIOR_DRAGON_BOOTS' ? 0 : PRICE[id])), null);
  assert.equal(setCost(none, { items: ['A', 'B'] }, () => 1), null, 'альтернативы — не сет');
});

test('Superior Dragon Armor при Catacombs ниже 14: на карточке условие для Dungeons, цена за весь сет', async () => {
  const { planView } = await import('../src/plan/index.js');
  const m = newbieMember();
  m.skills.combat = { ...m.skills.combat, level: 26 };
  m.dungeons.catacombs = { ...m.dungeons.catacombs, level: 12 };
  m.inv = { armor: ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'].map(x => ({ id: `STRONG_DRAGON_${x}`, name: `Strong Dragon ${x}`, count: 1 })) };
  m.dungeons.floors = { 0: 5, 1: 5, 2: 5, 3: 5, 4: 3 };
  const ctx = { ...makeCtx(m, null, null, { price: id => PRICE[id] || 0 }), liquid: 50e6 };
  const views = planView(ctx, { max: 200 }).directions.map(d => planView(ctx, { focus: d.id, max: 200 }));
  const v = views.find(x => x.now.some(y => y.id === 'item:SUPERIOR_DRAGON_HELMET')) || views[0];
  const s = v.now.find(x => x.id === 'item:SUPERIOR_DRAGON_HELMET');
  assert.ok(s, 'шаг Superior Dragon Armor: ' + JSON.stringify(views.flatMap(x => x.skipped).filter(x => /SUPERIOR/.test(x.id))));
  assert.match(String(s.note?.ru ?? s.note), /Catacombs 14/);
  assert.equal(s.cost ?? s.buyPrice, 6.4e6, 'цена сета, а не шлема');
  const c = v.now.findIndex(x => /^catacombs:1[34]$/.test(x.id));
  if (c >= 0) assert.ok(v.now.indexOf(s) > c, 'шаг после рубежа Catacombs');
});
