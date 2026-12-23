// Временные баффы и измеренный темп способов. Числа — data/feature-facts.json → buffs, paces (вики, со ссылкой на патч); здесь только чтение.
import F from './data/feature-facts.json' with { type: 'json' };

/** Booster Cookie: { days, wisdom, magicFind } */
export const COOKIE_BUFF = F.buffs.BOOSTER_COOKIE;
/** Перк Pathfinder (мэр или министр Aatrox): { magicFind — на любых мобах, slayerMagicFind — на боссах Slayer } */
export const PATHFINDER_BUFF = F.buffs.PATHFINDER;
/** Темп по чужим сессиям, не темп игрока: { range: [мин, макс] в час, estimate: true, src } */
export const DIANA_PACE = F.paces.DIANA_BURROWS;
/** Темп Slayer, Catacombs и Kuudra в час: [осторожно, хорошо]; источники и что из этого оценка — в самих данных. */
export const SLAYER_PACE = F.paces.SLAYERS;
export const DUNGEON_PACE = F.paces.DUNGEONS;
export const KUUDRA_PACE = F.paces.KUUDRA;
/** Ивенты без строки в календаре: Year of the Witch (раз в everyYears лет, считая от anchorYear) и извержение вулкана Crimson Isle. */
export const RARE_EVENTS = F.rareEvents;
