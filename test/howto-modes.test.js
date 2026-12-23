// «Как это делать» по типу профиля: без рынка (Ironman, Stranded, Bingo) нет шагов с Bazaar и аукционом,
// на Bingo нет God Potion за Bits (вики Booster_Cookie: Bits у Elizabeth на Bingo не тратятся)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HOWTO, howtoSection } from '../src/guides/howto.js';
import { profileMode } from '../src/lib/profile-mode.js';

const market = /Bazaar|аукцион/;
test('без рынка шаги «Как это делать» не советуют Bazaar и аукцион', () => {
  for (const mode of ['ironman', 'island', 'bingo']) {
    for (const id of Object.keys(HOWTO)) {
      const s = howtoSection(id, profileMode(mode));
      for (const i of s.items) assert.ok(!market.test(i.title + i.text), `${mode}/${id}: ${i.title}`);
      assert.ok(s.items.every(i => !('noMarket' in i) && !('bingo' in i)));
    }
  }
  assert.ok(howtoSection('essence', profileMode('normal')).items.some(i => /Bazaar/.test(i.title)));
});

test('God Potion за Bits — везде, кроме Bingo', () => {
  const god = mode => howtoSection('alchemy', profileMode(mode)).items.some(i => /God Potion за Bits/.test(i.title));
  assert.equal(god('normal'), true);
  assert.equal(god('ironman'), true);
  assert.equal(god('bingo'), false);
});
