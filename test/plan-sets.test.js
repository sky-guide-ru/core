// Шаг-сет брони: цена — сумма недостающих частей; вещь с Catacombs только в данжах — условие на карточке и шаг после рубежа
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { makeCtx } from '../src/advisor/lib/util.js';
import { setCatalog, MILESTONES } from '../src/plan/index.js';
import { setCost } from '../src/plan/feasible.js';
import { newbieMember } from './fixtures/newbie.js';

const cat = JSON.parse(fs.readFileSync(new URL('./fixtures/plan-catalog.json', import.meta.url), 'utf8'));
// справочник: Superior Dragon Armor для Dungeons превращает Malik, и Catacombs 14 нужен только превращённой (вики Superior_Dragon_Armor)
// (как в нынешнем справочнике: в requires только Combat 20, Catacombs — в dungeonRequires; срез в fixtures старше)
for (const s of ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS']) {
  const it = cat.items[`SUPERIOR_DRAGON_${s}`];
  it.requires = (it.requires || []).filter(r => !/^catacombs:/.test(r.node));
  it.dungeonRequires = [{ type: 'catacombs', node: 'catacombs:14', text: 'Catacombs 14' }];
  it.dungeon = { conversion: { essence: 'DRAGON', amount: { HELMET: 70, CHESTPLATE: 100, LEGGINGS: 85, BOOTS: 60 }[s] } }; // данные Hypixel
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
  const plan = (cata, floors) => {
    const m = newbieMember();
    m.skills.combat = { ...m.skills.combat, level: 26 };
    m.dungeons.catacombs = { ...m.dungeons.catacombs, level: cata };
    m.inv = { armor: ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'].map(x => ({ id: `STRONG_DRAGON_${x}`, name: `Strong Dragon ${x}`, count: 1 })) };
    m.dungeons.floors = floors;
    const ctx = { ...makeCtx(m, null, null, { price: id => PRICE[id] || 0 }), liquid: 50e6 };
    return planView(ctx, { max: 200 }).directions.map(d => planView(ctx, { focus: d.id, max: 200 }));
  };
  const views = plan(12, { 0: 5, 1: 5, 2: 5, 3: 5, 4: 3 });
  const v = views.find(x => x.now.some(y => y.id === 'item:SUPERIOR_DRAGON_HELMET')) || views[0];
  const s = v.now.find(x => x.id === 'item:SUPERIOR_DRAGON_HELMET');
  assert.ok(s, 'шаг Superior Dragon Armor: ' + JSON.stringify(views.flatMap(x => x.skipped).filter(x => /SUPERIOR/.test(x.id))));
  const how = x => [...(x.howSteps || []), ...(x.legacy?.how || [])].join('\n'); // строки «Как» на странице
  assert.match(how(s), /[Сс] Catacombs 14[^\n]* преврати [^\n]*в Dungeon item у Malik[^\n]*315 Dragon Essence/);
  assert.equal(s.cost ?? s.buyPrice, 6.4e6, 'цена сета, а не шлема');
  const c = v.now.findIndex(x => /^catacombs:1[34]$/.test(x.id));
  if (c >= 0) assert.ok(v.now.indexOf(s) > c, 'шаг после рубежа Catacombs');
  // в Dungeons ещё не ходил: про Malik рано
  const none = plan(0, {}).flatMap(x => x.now).filter(x => x.id === 'item:SUPERIOR_DRAGON_HELMET');
  assert.ok(none.every(x => !/Malik/.test(how(x))), none.map(how).join('\n'));
});

test('броня Kuudra в «Пути»: сет класса, цена за весь сет, у чужого сета и у одной части цену не берёт', async () => {
  const { planView } = await import('../src/plan/index.js');
  const SLOTS = ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'], set = (base, price) => Object.fromEntries(SLOTS.map(x => [`${base}_${x}`, price]));
  const step = (cls, prices, own = []) => {
    const m = newbieMember();
    m.skills.combat = { ...m.skills.combat, level: 30 };
    m.dungeons.selectedClass = cls;
    m.crimson = { ...m.crimson, faction: 'mages', mageRep: 1500, kuudra: { none: 5, hot: 2 } };
    m.inv = { armor: own.map(id => ({ id, name: id, count: 1 })) };
    const ctx = { ...makeCtx(m, null, null, { price: id => prices[id] || 0, itemName: id => cat.items[id]?.name }), liquid: 500e6 };
    return planView(ctx, { focus: 'combat', max: 200 }).now.find(x => x.id === 'item:HOT_CRIMSON_CHESTPLATE');
  };
  const prices = { ...set('HOT_CRIMSON', 17e6), ...set('HOT_TERROR', 10.5e6) }, bow = step('archer', prices), melee = step('berserk', prices);
  assert.ok(bow && melee, 'шаг Hot-брони есть');
  assert.deepEqual([bow.cost, melee.cost], [42e6, 68e6], 'сет целиком, а не один нагрудник');
  assert.match(bow.title.ru, /^Hot Terror Armor/);
  assert.deepEqual([bow.item, bow.icon], ['HOT_TERROR_CHESTPLATE', 'HOT_TERROR_CHESTPLATE'], 'картинка и карточка предмета — своего сета');
  assert.equal(String(bow.left), '0/4 части');
  assert.equal(String(step('archer', prices, ['HOT_TERROR_HELMET', 'HOT_CRIMSON_BOOTS']).left), '1/4 части', 'части чужого сета не считаем');
  // сета лучника в продаже нет: цена чужого сета не подставляется
  assert.ok(!(step('archer', set('HOT_CRIMSON', 17e6))?.cost > 0));
});

test('сет брони: «как получить» — про часть, которой ещё нет, и её имя в заголовке', async () => {
  const { planView } = await import('../src/plan/index.js');
  const goal = Object.entries(MILESTONES).find(([id, ms]) => ms.set && !ms.byClass && !ms.altItems?.length && id === 'item:SUPERIOR_DRAGON_HELMET')[0];
  const view = own => {
    const m = newbieMember();
    m.skills.combat = { ...m.skills.combat, level: 26 };
    m.dungeons.catacombs = { ...m.dungeons.catacombs, level: 20 };
    m.dungeons.floors = { 0: 5, 1: 5, 2: 5, 3: 5, 4: 3 };
    m.inv = { armor: own.map(id => ({ id, name: id, count: 1 })) };
    const obtain = id => ({ methods: [{ kind: 'craft', title: 'Скрафтить', best: true, total: 1000, steps: [{ text: `рецепт ${id}` }] }] });
    const ctx = { ...makeCtx(m, null, null, { price: id => PRICE[id] || 0, itemName: id => cat.items[id]?.name }), liquid: 50e6 };
    return planView(ctx, { max: 200 }).directions.flatMap(d => planView(ctx, { focus: d.id, max: 200, obtain }).now).find(x => x.id === goal);
  };
  const none = view([]), two = view(['SUPERIOR_DRAGON_HELMET', 'SUPERIOR_DRAGON_CHESTPLATE']);
  assert.equal(none.obtain.title, 'Скрафтить (Superior Dragon Helmet; остальные части так же)');
  assert.equal(two.obtain.title, 'Скрафтить (Superior Dragon Leggings; остальные части так же)', 'шлем и нагрудник уже есть');
});
