// Что бывает на Dark Auction (вики «Dark Auction», проверено 25.12.2026). API у Dark Auction нет: ни текущих лотов, ни цен
// сайт не получит, поэтому здесь только список предметов и минимальная ставка — для способа «Как получить».
// Darker Auctions мэра Scorpius убраны 7.12.2026 (вики «The Trial of Scorpius»): Midas Staff и Hegemony Artifact перешли сюда,
// остальное — в другие места (Power VII — Superior Dragon, Plasma Nucleus — Sven Packmaster…), их знает справочник.
// Каждый лот выпадает случайно: в один аукцион выходит 5 предметов из списка.

const M = 1_000_000;
const ITEMS = {
  ENDER_ARTIFACT: { minBid: 20 * M }, WITHER_ARTIFACT: { minBid: 10 * M }, NETHER_ARTIFACT: { minBid: 10 * M },
  MIDAS_SWORD: { minBid: 100_000 }, MAGIC_8_BALL: { minBid: 20 * M }, SIRIUS_PERSONAL_PHONE_NUMBER: { minBid: M },
  HOCUS_POCUS_CIPHER: { minBid: 10 * M }, HUB_DA_TRAVEL_SCROLL: { minBid: M }, ECCENTRIC_PAINTING_BUNDLE: { minBid: 20 * M },
  DYE_DARK_PURPLE: { minBid: 20 * M, rare: true }, FLOWER_GENERATOR_1: { minBid: 2.5 * M },
  'TURTLE;3': { minBid: 500_000 }, 'PARROT;3': { minBid: M }, 'JELLYFISH;3': { minBid: 10 * M },
  'TURTLE;4': { minBid: M }, 'PARROT;4': { minBid: M }, 'JELLYFISH;4': { minBid: 10 * M },
  MIDAS_STAFF: { minBid: 100_000 }, HEGEMONY_ARTIFACT: { minBid: 100 * M },
  'EXECUTE;6': { minBid: 500_000 }, 'GIANT_KILLER;6': { minBid: 500_000 }, 'POWER;6': { minBid: 500_000 },
  'PROSECUTE;6': { minBid: 500_000 }, 'GROWTH;6': { minBid: 500_000 }, 'VICIOUS;5': { minBid: 10 * M },
};

/** Бывает ли предмет на Dark Auction: { minBid, rare } или null. Принимает и Bazaar-ID книги (ENCHANTMENT_POWER_6). */
export function darkAuctionOf(id) {
  const s = String(id || '');
  const b = /^ENCHANTMENT_(.+)_(\d+)$/.exec(s);
  return ITEMS[b ? `${b[1]};${b[2]}` : s] || null;
}

export const DARK_AUCTION_IDS = Object.keys(ITEMS);
