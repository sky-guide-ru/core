// «Путь» новичка: первая броня и первый меч, на которые деньги уже есть, — первыми в направлении, дешёвое раньше; на что надо копить или не хватает
// уровня — на своём месте. Цены — порядок величин 24.12.2026 (Hardened Diamond Armor — крафт из 24 Enchanted Diamond, сеты дракона — аукцион)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { setCatalog, planView } from '../src/plan/index.js';
import { buildRoadmap } from '../src/advisor/index.js';
import { makeCtx } from '../src/advisor/lib/util.js';
import { CONTROL_PROFILES } from '../src/catalog/control-profiles.js';

const cat = JSON.parse(fs.readFileSync(new URL('./fixtures/plan-catalog.json', import.meta.url), 'utf8'));
setCatalog(cat);
const PRICE = { ENCHANTED_DIAMOND: 1300, ASPECT_OF_THE_END: 4e5 };
for (const [set, each] of Object.entries({ HARDENED_DIAMOND: 114e3, STRONG_DRAGON: 680e3, UNSTABLE_DRAGON: 440e3, YOUNG_DRAGON: 480e3, SUPERIOR_DRAGON: 1.1e6 })) for (const sl of ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS']) PRICE[`${set}_${sl}`] = each;
const price = id => PRICE[id] || 0;

/** Ранний игрок без брони и меча: порядок целей направления Combat, как его видит страница (советы передаёт сервер) */
function path({ purse, combat, catalog = cat }) {
  setCatalog(catalog);
  const m = CONTROL_PROFILES.find(p => p.id === 'early').member();
  m.skills = { ...m.skills, combat: { ...m.skills.combat, level: combat } };
  m.inv = { inventory: [], armor: [], equipment: [], wardrobeSets: [] };
  m.purse = purse; m.bank = 0; m.personalBank = 0; if (m.banking) m.banking.balance = 0;
  const v = planView(makeCtx(m, null, null, { price, itemName: id => cat.items[id]?.name }), { focus: 'combat', max: 60, legacy: buildRoadmap(m, null, null, { price }) });
  return v.now.map(s => s.id);
}

test('200 тыс.: Hardened Diamond Armor за ~31 тыс. — первым шагом, а меч за 400 тыс. ждёт', () => {
  const ids = path({ purse: 2e5, combat: 17 });
  assert.equal(ids[0], 'item:HARDENED_DIAMOND_HELMET', ids.slice(0, 6).join());
  assert.ok(ids.indexOf('item:ASPECT_OF_THE_END') !== 0);
  assert.equal(path({ purse: 5e4, combat: 8 })[0], 'item:HARDENED_DIAMOND_HELMET', 'и до Combat 15 броня первая');
});

test('денег нет и на крафт брони — она на своём месте, а не первой', () => {
  assert.notEqual(path({ purse: 2e4, combat: 8 })[0], 'item:HARDENED_DIAMOND_HELMET');
});

test('5 млн и Combat 17: сет дракона в «Пути» есть, хотя по этапу он «Середина игры»', () => {
  const late = structuredClone(cat);
  for (const [id, it] of Object.entries(late.items)) if (/^(STRONG|UNSTABLE|YOUNG)_DRAGON_(HELMET|CHESTPLATE|LEGGINGS|BOOTS)$/.test(id)) it.labels = { ...it.labels, stage: { from: 'mid' } };
  const ids = path({ purse: 5e6, combat: 17, catalog: late }).slice(0, 4);
  assert.ok(ids.some(id => /^item:(STRONG|UNSTABLE|YOUNG)_DRAGON_/.test(id)), ids.join());
  setCatalog(cat);
});
