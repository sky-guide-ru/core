// Временные баффы, измеренный темп способов и ежедневный жемчуг The Matriarch. Числа — data/feature-facts.json → buffs, paces, matriarch (вики,
// со ссылкой на патч); здесь только чтение.
import F from './data/feature-facts.json' with { type: 'json' };

/** Booster Cookie: { days, wisdom, magicFind, bits — сколько Bits даёт до множителя Fame } */
export const COOKIE_BUFF = F.buffs.BOOSTER_COOKIE;
/** Перк Pathfinder (мэр или министр Aatrox): { magicFind — на любых мобах, slayerMagicFind — на боссах Slayer } */
export const PATHFINDER_BUFF = F.buffs.PATHFINDER;
/** Dungeon item внутри Dungeons: { cata: [% к статам вещи по уровню Catacombs 0–50], star, masterStar — % за звезду, starOther — % за звезду у обычной вещи;
 * noCata — статы, которые Catacombs не растит, noStars — и звёзды тоже (Vitality, Health Regen) } */
export const DUNGEON_ITEM_BUFF = F.buffs.DUNGEON_ITEM;
/** На сколько процентов уровень Catacombs усиливает статы Dungeon item внутри Dungeons: 14 → 125 (звёзды — сверх этого) */
export const cataItemBonus = level => DUNGEON_ITEM_BUFF.cata[Math.min(DUNGEON_ITEM_BUFF.cata.length - 1, Math.max(0, Math.floor(level || 0)))];
/** Темп по чужим сессиям, не темп игрока: { range: [мин, макс] в час, estimate: true, src } */
export const DIANA_PACE = F.paces.DIANA_BURROWS;
/** Темп Slayer, Catacombs и Kuudra в час: [осторожно, хорошо]; источники и что из этого оценка — в самих данных. */
export const SLAYER_PACE = F.paces.SLAYERS;
export const DUNGEON_PACE = F.paces.DUNGEONS;
export const KUUDRA_PACE = F.paces.KUUDRA;
/** Ивенты без строки в календаре: Year of the Witch (раз в everyYears лет, считая от anchorYear) и извержение вулкана Crimson Isle. */
export const RARE_EVENTS = F.rareEvents;
/** The Matriarch (Crimson Isle) и её Heavy Pearl: { item, perReset — штук за сброс, perfume: { id, gives, usesPerDay } } */
export const MATRIARCH = F.matriarch;
/** Последний сброс The Matriarch, мс: после него жемчуг снова можно забрать. Сброс раз в сутки по UTC, а не в полночь по Нью-Йорку, как почти всё в игре */
export function matriarchReset(now = Date.now()) {
  const day = 86400_000, at = MATRIARCH.resetUtcHour * 3600_000;
  return Math.floor((now - at) / day) * day + at;
}
