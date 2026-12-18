// У вещи с парой лотов самый дешёвый BIN скачет (Lore Paper: обычно ~3 тыс., 18.12 — 3 млн за штуку),
// и «Состояние» игрока росло на сотни миллионов — миллиарды. Оценка срезает такой выброс до обычного уровня.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prices, priceOf } from '../src/prices.js';

const H = 3600_000;
const hours = (n, price) => Array.from({ length: n }, (_, i) => [Date.now() - (n - i) * H, price]);

test('priceOf: разовый выброс BIN срезается до обычной цены за неделю', () => {
  const save = { bin: prices.bin, binHistory: prices.binHistory, binAt: prices.binAt };
  try {
    prices.binAt = Date.now();
    prices.bin = new Map([['LORE_X', { price: 3_000_000, count: 1 }], ['CALM_X', { price: 3_500, count: 9 }]]);
    prices.binHistory = { LORE_X: [...hours(100, 3_200), [Date.now(), 3_000_000]], CALM_X: hours(100, 3_000) };
    assert.equal(priceOf('LORE_X'), 3_200, 'выброс в ~1000 раз — берём обычную цену');
    assert.equal(priceOf('CALM_X'), 3_500, 'обычное колебание не трогаем');
  } finally { Object.assign(prices, save); }
});

test('priceOf: без истории (меньше суток) BIN не трогаем', () => {
  const save = { bin: prices.bin, binHistory: prices.binHistory, binAt: prices.binAt };
  try {
    prices.binAt = Date.now() + 1;
    prices.bin = new Map([['NEW_X', { price: 5_000_000, count: 1 }]]);
    prices.binHistory = { NEW_X: hours(5, 1_000) };
    assert.equal(priceOf('NEW_X'), 5_000_000);
  } finally { Object.assign(prices, save); }
});
