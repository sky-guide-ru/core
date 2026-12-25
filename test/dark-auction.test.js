// Dark Auction после суда над Scorpius (7.12.2026): Darker Auctions больше нет, их вещи — в обычном аукционе или в других местах.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { darkAuctionOf } from '../src/analysis/dark-auction.js';
import { buildObtainGuide } from '../src/analysis/obtain.js';
import { fromHypixel } from '../src/catalog/sources/hypixel.js';
import { dropRemoved } from '../src/catalog/neu-fixes.js';
import { obtainmentOf, setItemsResource } from '../src/lib/item-props.js';
import { obtainRu } from '../src/catalog/obtain-text.js';

const OLD = 'Purchased from the Darker Auction when Mayor Scorpius is in office.';

test('Dark Auction: Midas Staff и Hegemony Artifact — обычные лоты, остальное с Darker Auctions — не отсюда', () => {
  assert.deepEqual(darkAuctionOf('HEGEMONY_ARTIFACT'), { minBid: 100e6, chance: 0.0302 });
  assert.deepEqual(darkAuctionOf('MIDAS_STAFF'), { minBid: 100_000, chance: 0.172 });
  for (const id of ['PLASMA_NUCLEUS', 'POWER;7', 'ENCHANTMENT_SHARPNESS_7', 'GROWTH;7', 'ENCHANTED_BOOK_BUNDLE_VICIOUS']) assert.equal(darkAuctionOf(id), null, id);
  // с 0.27.2 Protection VI там нет, Growth VI есть
  assert.equal(darkAuctionOf('PROTECTION;6'), null);
  assert.equal(darkAuctionOf('ENCHANTMENT_GROWTH_6').minBid, 500_000);
  const items = new Map([['HEGEMONY_ARTIFACT', { id: 'HEGEMONY_ARTIFACT', name: 'Hegemony Artifact', lore: [], info: [] }]]);
  const da = buildObtainGuide('HEGEMONY_ARTIFACT', { items, constants: {}, buy: () => null }).methods.find(m => m.kind === 'dark-auction');
  assert.equal(da.minBid, 100e6);
  assert.doesNotMatch(JSON.stringify(da), /Scorpius|Darker/);
});

test('Текст Hypixel и строка Sources книги, отставшие от игры, исправлены в справочнике и карточке', () => {
  const card = fromHypixel({ id: 'HEGEMONY_ARTIFACT', name: 'Hegemony Artifact', tier: 'LEGENDARY', category: 'ACCESSORY', obtainment: OLD });
  assert.equal(obtainRu(card.obtainment.text), 'Купить на Dark Auction.');
  assert.deepEqual(card.obtainment.refs, [{ kind: 'zone', id: 'dark_auction' }]);
  setItemsResource([{ id: 'HEGEMONY_ARTIFACT', obtainment: OLD }, { id: 'MAGIC_8_BALL', obtainment: 'Purchased at the {zone:dark_auction}.' }]);
  try {
    assert.equal(obtainmentOf('HEGEMONY_ARTIFACT'), 'Purchased at the Dark Auction.');
    assert.equal(obtainmentOf('MAGIC_8_BALL'), 'Purchased at the Dark Auction.');
    assert.equal(obtainmentOf('HYPERION'), null);
  } finally { setItemsResource([]); }
  assert.ok(dropRemoved('PROTECTION;6', 'lore:Dark Auction') && dropRemoved('POWER;7', 'lore:Scorpius'));
  assert.ok(!dropRemoved('GROWTH;6', 'lore:Dark Auction'));
});
