// Описание NEU без строк одной копии (src/neu.js dropCopyLines): ник, номер копии, аукцион, место в таблице — не про вещь
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dropCopyLines } from '../src/neu.js';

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
