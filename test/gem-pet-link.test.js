import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Питомец в «Посчитано с…» должен вести на карточку справочника «ТИП;редкость», а не на PET_ТИП
test('gemMiningStats: питомец открывается по id справочника', () => {
  const src = readFileSync(new URL('../src/market/activity-stats.js', import.meta.url), 'utf8');
  assert.match(src, /item: tx?`\$\{(pet\.pet|best\.petObj)\.type\};\$\{PET_TIERS\.indexOf\((pet\.pet|best\.petObj)\.tier\)\}`/);
  assert.doesNotMatch(src, /PET_\$\{(pet\.pet|best\.petObj)\.type\}/);
});
