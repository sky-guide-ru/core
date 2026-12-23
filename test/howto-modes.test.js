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

// Stranded: только Private Island и Garden, NPC — через SkyBlock Menu → Island NPCs (вики Stranded, Stranded/NPCs)
test('Stranded: NPC из меню Island NPCs с условием из справочника, недоступные гайды — одной причиной', () => {
  const island = profileMode('island');
  const cat = { nodes: { 'npc:MADDOX_THE_SLAYER_NPC': { strandedMenu: 'Combat 15' } } };
  const slayer = howtoSection('slayer-zombie', island, cat).items[0];
  assert.match(slayer.text, /Island NPCs \(условие: Combat 15\)/);
  assert.ok(!('npc' in slayer) && !('island' in slayer));
  assert.match(howtoSection('slayer-zombie', profileMode('normal'), cat).items[0].text, /Maddox the Slayer в Hub/);
  for (const id of ['dungeons', 'kuudra', 'crimson', 'mining', 'rift', 'diana', 'museum', 'dragons']) {
    const s = howtoSection(id, island, cat);
    assert.equal(s.items.length, 1, id);
    assert.equal(s.items[0].title, 'На Stranded недоступно');
  }
  // нет шагов к NPC, которых нет в меню (Fann, Tia, Ophelia, Tyashoi, Vargul) и походов в Hub
  for (const id of Object.keys(HOWTO)) {
    for (const i of howtoSection(id, island, cat).items.filter(i => i.title !== 'На Stranded недоступно')) {
      assert.ok(!/\bFann\b|Tia в Hub|Ophelia|Поговори с Tyashoi|Vargul the|в Hub|\/warp (bayou|nether|park|wizard)/.test(i.title + i.text), `${id}: ${i.title}`);
      assert.equal(typeof i.text, 'string');
    }
  }
});

test('справочник знает условия вызова NPC на Stranded (data/npc-facts.json)', async () => {
  const facts = (await import('../src/catalog/data/npc-facts.json', { with: { type: 'json' } })).default;
  assert.equal(facts.MADDOX_THE_SLAYER_NPC.strandedMenu, 'Combat 15');
  assert.equal(facts.ODGER_NPC.strandedMenu, 'Fishing 20');
  assert.equal(facts.ZOG_NPC.strandedMenu, 'Taming 15');
  assert.ok(!facts.TIA_THE_FAIRY_NPC.strandedMenu && !facts.FANN_NPC);
});
