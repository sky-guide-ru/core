// Dwarven Kings: очередь по числу месяца SkyBlock (calendar/kings.js) и карточка King Talisman (wiki/item.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { KINGS, kingAt, kingsView } from '../src/calendar/kings.js';
import { DAY, sbStart } from '../src/calendar/time.js';
import { itemPage } from '../src/wiki/item.js';

const nameOn = (year, month, day) => KINGS.names[kingAt(sbStart(year, month, day) + 1000)];

test('каждый месяц начинается с одного короля, дальше — по порядку мест за столом', () => {
  assert.equal(new Set(KINGS.names).size, 7);
  for (const month of [0, 5, 11]) assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8].map(d => nameOn(488, month, d)),
    ['Grandan', 'Brammor', 'Emkam', 'Redros', 'Erren', 'Thormyr', 'Emmor', 'Grandan']);
});

test('формула та же, что в SkyHanni: (число месяца + 5) % 7; после 31-го круг перескакивает', () => {
  for (let day = 1; day <= 31; day++) assert.equal(kingAt(sbStart(400, 3, day)), (day + 5) % 7);
  assert.deepEqual([nameOn(488, 11, 31), nameOn(489, 0, 1)], ['Emkam', 'Grandan'], 'и на стыке годов');
});

test('король меняется ровно в начале дня SkyBlock', () => {
  const t = sbStart(488, 4, 10);
  assert.notEqual(kingAt(t - 1), kingAt(t));
  assert.equal(kingAt(t), kingAt(t + DAY - 1));
});

test('очередь для карточки: с текущего дня, все семь — в пределах 10 дней даже через конец месяца', () => {
  for (let day = 1; day <= 31; day++) {
    const now = sbStart(488, 11, day) + 7 * 60_000, v = kingsView('KING_TALISMAN', now);
    assert.equal(v.start, sbStart(488, 11, day));
    assert.equal(v.step, DAY);
    assert.deepEqual(v.rebuy, { npc: 'Rusty', coins: 500000 });
    assert.equal(+v.order[0], kingAt(now));
    assert.equal(+v.order[40], kingAt(now + 40 * DAY));
    assert.equal(new Set(v.order.slice(0, 11)).size, 7);
  }
  assert.equal(kingsView('CANDY_TALISMAN'), null);
});

test('карточка King Talisman: очередь королей и точка дворца на схеме; у других вещей их нет', () => {
  const text = 'Earned by speaking to all 7 Dwarven Kings in the Dwarven Mines.';
  const cat = {
    items: { KING_TALISMAN: { id: 'KING_TALISMAN', name: 'King Talisman', sources: ['k'] }, OTHER: { id: 'OTHER', name: 'Other', sources: ['o'] } },
    sources: { k: { kind: 'obtainment', text, from: 'hypixel' }, o: { kind: 'obtainment', text: 'Earned by luck.', from: 'hypixel' } },
    nodes: {}, edges: [], maps: { mining_3: { box: [0, 0, 1, 1] } },
  };
  const now = sbStart(488, 2, 5), p = itemPage('KING_TALISMAN', cat, { now });
  assert.equal(p.kings.names[p.kings.order[0]], 'Erren');
  assert.deepEqual(p.ways[0].coords, [{ x: KINGS.x, y: KINGS.y, z: KINGS.z, kind: 'npc' }]);
  assert.equal(p.ways[0].map, 'mining_3');
  assert.equal(p.ways[0].zone, 'Royal Palace');
  assert.equal(itemPage('KING_TALISMAN', { ...cat, maps: {} }, { now }).ways[0].map, undefined, 'нет схемы — нет точки');
  const other = itemPage('OTHER', cat, { now });
  assert.equal(other.kings, null);
  assert.equal(other.ways[0].coords, undefined);
});
