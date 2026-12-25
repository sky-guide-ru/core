// Бонус отдельной части брони, вычитанный из лора NEU (card.effects). Нужен гайдам Dungeons: части, у которых есть своя польза
// без полного сета (Skeleton Master Chestplate), и Golden/Diamond Head, которые удваивают статы шлема на своём этаже.
import fs from 'node:fs';

// Boss Collection: сколько убийств босса открывает Golden Head (награда коллекции) и рецепт Diamond Head. Таблица снята с вики
// (Module:Collection/Data); в API Hypixel и NEU чисел убийств нет, NEU пишет только «Requires: Bonzo III».
const { heads: BOSS, rewards: REWARDS } = JSON.parse(fs.readFileSync(new URL('./data/boss-collections.json', import.meta.url), 'utf8'));

/** @returns {{ boss: string, tier: number, kills: number }|null} */
export const bossCollection = id => BOSS[id] || null;

/** Способы «награда Boss Collection»: вещь за победы над боссом этажа, без шанса и без платы за сундук, но один раз (вики Collections#Boss Collections) */
export const bossCollectionSources = cards => Object.entries(REWARDS).flatMap(([boss, { floor, items }]) => items.filter(([, , id]) => cards.has(id))
  .map(([tier, kills, id]) => ({ kind: 'boss_collection', output: id, count: 1, from: 'wiki', where: `floor:${floor}`, boss, tier, kills, once: true })));

const ROMAN = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7 };

/** @returns {{ arrowPct?: number, noArrowCost?: true, doubleFloor?: number, inDungeons?: { mending?: number, vitality?: number } }|null} */
export function pieceBonus(c) {
  if (c?.kind !== 'armor' || !c.effects?.length) return null;
  const t = c.effects.join(' ');
  const out = {};
  // «Increase the damage you deal with arrows by 5%», «increases your arrow damage by 5%»
  const a = /(?:damage you deal with arrows|your arrow damage|arrow damage) by (\d+(?:\.\d+)?)%/i.exec(t);
  if (a) out.arrowPct = Number(a[1]);
  if (/bows? don'?t consume arrows/i.test(t)) out.noArrowCost = true;
  // «Grants 2x stats on The Catacombs Floor VII»
  const f = /Grants 2x stats on (?:The )?Catacombs Floor ([IVX]+)/i.exec(t);
  if (f && ROMAN[f[1].toUpperCase()]) out.doubleFloor = ROMAN[f[1].toUpperCase()];
  // «Grants +80 Mending and Vitality while in Dungeons» (Mender Crown): в статах карточки этого нет; звёзды растят её, как обычный стат вещи
  // (вики Mending, примечание к таблице), — Mending 80 → 120 с пятью
  const h = /Grants \+(\d+) (Mending|Vitality)(?: and (Mending|Vitality))? while in Dungeons/i.exec(t);
  if (h) out.inDungeons = Object.fromEntries([h[2], h[3]].filter(Boolean).map(s => [s.toLowerCase(), Number(h[1])]));
  return Object.keys(out).length ? out : null;
}
