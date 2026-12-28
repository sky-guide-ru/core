// Описание NEU без строк одной копии (src/neu.js dropCopyLines): ник, номер копии, аукцион, место в таблице — не про вещь
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { dropCopyLines, loadNeuDir } from '../src/neu.js';

const R = '§6§lLEGENDARY';

test('dropCopyLines: абзац копии уходит целиком, текст вещи и редкость остаются', () => {
  assert.deepEqual(dropCopyLines(['§7Once used to poison a beast.', '', '§7Discoverer: §b[MVP§c+§b] Nick', '§8Edition #543', '§8April 20th, 2023', '', R]),
    ['§7Once used to poison a beast.', '', R]);
  // абзац копии в начале описания — без пустой строки сверху
  assert.deepEqual(dropCopyLines(['§7Leaderboard Position: §6#169', '§7Awarded to: Nick', '', '§7A quote.', '', R]), ['§7A quote.', '', R]);
  for (const block of [
    ['§7Purchased by: §b[MVP§c+§b] Nick', '§7Purchased for: §6666,666,666 coins'], ['§7Purchased b: §b[MVP§c+§b] Nick'], ['§8Auction #1', '§8Bid #1', '§8July 2022'],
    ['§7Player: Nick', '§7Position: §6#10', '§7Score: §e5,175'], ['§7Player: Nick', '§7Playtime: §a15h', '§7Placement: §a1'],
    ['§7To: §c[ADMIN] Nick', '§7From: Nick', '§8Edition #1'], ['§7Awarded To: Nick', '§7From: Nick', '§7Date: 1st January 1970'],
    ['§7Earned by: §b[MVP§c+§b] Nick', '§7Total Contributions: §a20', '§8Edition #10'], ['§7Earned by §b[MVP§c+§b] Nick', '§7in the 1st event.'],
    ['§7Hunter: §c[ADMIN] Nick', '§8Edition #1'], ['§7Found by: Nick', '§7Date: 1111-11-ee'], ['§8Edition: #???'], ['§8Edition 1', '§8May 28th 2023'],
  ]) assert.deepEqual(dropCopyLines(['§7Item text.', '', ...block, '', R]), ['§7Item text.', '', R], block[0]);
});

test('dropCopyLines: обычный текст вещи не трогает', () => {
  for (const lore of [
    ['§7Gains +1 Damage per Fear.', '', R], ['§6Hunter', '§7Increases damage.', '', R], ["§7Hunter's Fang", '', R], ['§7Edition.', '', R],
    ["§7From the Factory's secret", '§7reserves.', '', R], ['§7To become a ghost, one must', '', R], ['§7Awarded to those who participated', '', R],
    ['§7Found by placing bait in a trap', '', R], ['§7Purchased from Ant in Torrhus', '', R], ['§7Players with Sirius as a contact', '', R],
    ['§7Earned from perfecting Pachelbel', '', R], ['§7Applied To:', '§7- Aspect of the Jerry, Signature Edition', '', R], ['§7between #048F95 and #088D97!', '', R],
  ]) assert.equal(dropCopyLines(lore), lore, lore[0]);
  // строку редкости не убирает, даже если абзац копии стоит вплотную к ней
  assert.deepEqual(dropCopyLines(['§7Text.', '', '§8Edition #3', R]), ['§7Text.', '', R]);
});

test('dropCopyLines: копия, которую узнают по самой вещи, — ник посреди фразы и статы от Fear', () => {
  // Letter of Recommendation: ник без ранга посреди фразы — уходят только слова с ним, фраза остаётся целой
  assert.deepEqual(dropCopyLines(['§7A letter of recommendation from', '§7Dean advocating for §bNick', '§b§7to join the §5Mage §7faction!', '', '§9§lRARE'], 'DEAN_LETTER_OF_RECOMMENDATION'),
    ['§7A letter of recommendation from', '§7Dean', '§b§7to join the §5Mage §7faction!', '', '§9§lRARE']);
  // Great Spook Sword: Damage и Strength в описании — от Fear той копии, базовых статов нет (вики Great_Spook_Sword)
  const sword = ['§7Damage: §c+6', '§7Strength: §c+6', '', '§7Gains §c+1 Damage §7and §c+1 Strength', '§7for every §5Fear §7you have.', '', `${R} SWORD`];
  assert.deepEqual(dropCopyLines(sword, 'GREAT_SPOOK_SWORD'), sword.slice(3));
  // у других вещей такие строки — их собственные статы
  assert.equal(dropCopyLines(sword, 'ASPECT_OF_THE_END'), sword);
  assert.deepEqual(dropCopyLines(['§7Text.', '', '§7Gifted by §d[INNIT] Nick', '', R]), ['§7Text.', '', R]);
});

test('dropCopyLines: своя пустая строка в начале описания остаётся, лишние на месте убранного — нет', () => {
  assert.deepEqual(dropCopyLines(['', '§7Full Set Bonus: Follower', '', '§7Hunter: §c[ADMIN] Nick', '', '§8Edition #1', '', R]), ['', '§7Full Set Bonus: Follower', '', R]);
});

test('разбор NEU: Crag вместо Kuudra Gatekeeper и его место по вики, описание без ника', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'neu-'));
  try {
    fs.mkdirSync(path.join(dir, 'items')); fs.mkdirSync(path.join(dir, 'constants'));
    const put = j => fs.writeFileSync(path.join(dir, 'items', `${j.internalname}.json`), JSON.stringify(j));
    put({ internalname: 'KUUDRA_GATEKEEPER_NPC', displayname: '§9Kuudra Gatekeeper (NPC)', itemid: 'minecraft:skull', lore: [''], island: 'crimson_isle', x: -371, y: 114, z: -1038 });
    put({ internalname: 'DEAN_LETTER_OF_RECOMMENDATION', displayname: '§9Letter of Recommendation', itemid: 'minecraft:paper', lore: ['§7A letter of recommendation from', '§7Dean advocating for §bNick', '§b§7to join the §5Mage §7faction!', '', '§9§lRARE'] });
    const { items } = loadNeuDir(dir), crag = items.get('KUUDRA_GATEKEEPER_NPC');
    // вики Crag, History: переименован 4.11.2025 и перенесён с -1037.5 на -1042
    assert.equal(crag.name, 'Crag (NPC)');
    assert.equal(crag.rawName, '§9Crag (NPC)');
    assert.deepEqual([crag.x, crag.y, crag.z], [-371, 114, -1042]);
    assert.ok(!items.get('DEAN_LETTER_OF_RECOMMENDATION').lore.join(' ').includes('Nick'));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
