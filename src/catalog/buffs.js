// Временные баффы и измеренный темп способов. Числа — data/feature-facts.json → buffs, paces (вики, со ссылкой на патч); здесь только чтение.
import F from './data/feature-facts.json' with { type: 'json' };

/** Booster Cookie: { days, wisdom, magicFind } */
export const COOKIE_BUFF = F.buffs.BOOSTER_COOKIE;
/** Перк Pathfinder (мэр или министр Aatrox): { magicFind — на любых мобах, slayerMagicFind — на боссах Slayer } */
export const PATHFINDER_BUFF = F.buffs.PATHFINDER;
/** Темп по чужим сессиям, не темп игрока: { range: [мин, макс] в час, estimate: true, src } */
export const DIANA_PACE = F.paces.DIANA_BURROWS;
