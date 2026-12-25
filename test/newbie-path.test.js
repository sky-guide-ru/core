// «Путь» новичка: первая броня и первый меч, на которые деньги уже есть, — первыми в направлении, дешёвое раньше; самую первую броню крафтят и без
// денег, из накопанных алмазов. На что надо копить или не хватает уровня — на своём месте. Цены — порядок величин 24.12.2026 (Hardened Diamond
// Armor — крафт из 24 Enchanted Diamond, сеты дракона и Aspect of the End — аукцион); коллекции рецептов — Diamond V и Ender Pearl VIII
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { setCatalog, planView } from '../src/plan/index.js';
import { buildRoadmap } from '../src/advisor/index.js';
import { makeCtx } from '../src/advisor/lib/util.js';
import { CONTROL_PROFILES } from '../src/catalog/control-profiles.js';

const cat = JSON.parse(fs.readFileSync(new URL('./fixtures/plan-catalog.json', import.meta.url), 'utf8'));
setCatalog(cat);
const PRICE = { ENCHANTED_DIAMOND: 1300, ENCHANTED_EYE_OF_ENDER: 9700, ASPECT_OF_THE_END: 4e5 };
for (const [set, each] of Object.entries({ HARDENED_DIAMOND: 114e3, STRONG_DRAGON: 680e3, UNSTABLE_DRAGON: 440e3, YOUNG_DRAGON: 480e3, SUPERIOR_DRAGON: 1.1e6 })) for (const sl of ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS']) PRICE[`${set}_${sl}`] = each;
const price = id => PRICE[id] || 0;

/** Ранний игрок без брони и меча: шаги направления Combat, как их видит страница (советы передаёт сервер). coll — его коллекции; null — закрыты в API */
function steps({ purse, combat, coll = null, mode = 'normal', catalog = cat }) {
  setCatalog(catalog);
  const m = CONTROL_PROFILES.find(p => p.id === 'early').member();
  m.gameMode = mode; m.collections = coll;
  m.skills = { ...m.skills, combat: { ...m.skills.combat, level: combat } };
  m.inv = { inventory: [], armor: [], equipment: [], wardrobeSets: [] };
  m.purse = purse; m.bank = 0; m.personalBank = 0; if (m.banking) m.banking.balance = 0;
  const opts = { price: mode === 'normal' ? price : () => 0 };
  return planView(makeCtx(m, null, null, { ...opts, itemName: id => cat.items[id]?.name }), { focus: 'combat', max: 60, legacy: buildRoadmap(m, null, null, opts) }).now;
}
const path = o => steps(o).map(s => s.id);

test('200 тыс.: Hardened Diamond Armor за ~31 тыс. — первым шагом, а меч за 400 тыс. ждёт', () => {
  const ids = path({ purse: 2e5, combat: 17 });
  assert.equal(ids[0], 'item:HARDENED_DIAMOND_HELMET', ids.slice(0, 6).join());
  assert.ok(ids.indexOf('item:ASPECT_OF_THE_END') !== 0);
  assert.equal(path({ purse: 5e4, combat: 8 })[0], 'item:HARDENED_DIAMOND_HELMET', 'и до Combat 15 броня первая');
});

test('денег нет и на крафт брони — она всё равно первая: алмазы копают сами, ни боя, ни рынка для неё не нужно', () => {
  const [armor, ...rest] = steps({ purse: 2e4, combat: 8 });
  assert.deepEqual([armor.id, armor.how, armor.time], ['item:HARDENED_DIAMOND_HELMET', 'farm', 'часы']);
  assert.notEqual(rest[0].id, 'item:ASPECT_OF_THE_END', 'меч не по карману — на своём месте');
  const iron = steps({ purse: 0, combat: 8, mode: 'ironman' }), sword = iron.find(x => x.id === 'item:ASPECT_OF_THE_END');
  assert.equal(iron[0].id, 'item:HARDENED_DIAMOND_HELMET');
  assert.equal(sword.time, 'дни', 'рецепт меча открывает 25 000 Ender Pearl');
});

test('время шага: купить готовое — минуты, скрафтить — минуты с открытой коллекцией, а пока её открываешь — часы', () => {
  const at = (coll, id, purse = 1e6) => { const s = steps({ purse, combat: 17, coll }).find(x => x.id === `item:${id}`); return [s.how, s.time, s.cost]; };
  // Diamond V — 2 500 алмазов, а на весь сет их уходит 3 840: коллекция откроется, пока копишь материалы
  assert.deepEqual(at({ DIAMOND: 100 }, 'HARDENED_DIAMOND_HELMET'), ['farm-or-buy', 'часы', 31200]);
  assert.deepEqual(at({ DIAMOND: 2500 }, 'HARDENED_DIAMOND_HELMET'), ['farm-or-buy', 'минуты', 31200]);
  // Ender Pearl VIII — 25 000, а на меч уходит 10 240: пока рецепт закрыт, меч покупают, и это минуты
  assert.deepEqual(at({ ENDER_PEARL: 16000 }, 'ASPECT_OF_THE_END'), ['farm-or-buy', 'минуты', 4e5]);
  assert.deepEqual(at(null, 'ASPECT_OF_THE_END'), ['farm-or-buy', 'минуты', 4e5]);
  assert.deepEqual(at({ ENDER_PEARL: 25000 }, 'ASPECT_OF_THE_END'), ['farm-or-buy', 'минуты', 32 * 9700 + 1300]);
});

test('5 млн и Combat 17: сет дракона в «Пути» есть, хотя по этапу он «Середина игры»', () => {
  const late = structuredClone(cat);
  for (const [id, it] of Object.entries(late.items)) if (/^(STRONG|UNSTABLE|YOUNG)_DRAGON_(HELMET|CHESTPLATE|LEGGINGS|BOOTS)$/.test(id)) it.labels = { ...it.labels, stage: { from: 'mid' } };
  const ids = path({ purse: 5e6, combat: 17, catalog: late }).slice(0, 4);
  assert.ok(ids.some(id => /^item:(STRONG|UNSTABLE|YOUNG)_DRAGON_/.test(id)), ids.join());
  setCatalog(cat);
});
