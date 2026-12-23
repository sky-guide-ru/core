// Временные баффы: сколько действуют и что дают. Числа — data/feature-facts.json → buffs (вики, со ссылкой на патч); здесь только чтение.
import F from './data/feature-facts.json' with { type: 'json' };

/** Booster Cookie: { days, wisdom, magicFind } */
export const COOKIE_BUFF = F.buffs.BOOSTER_COOKIE;
/** Перк Pathfinder (мэр или министр Aatrox): { magicFind — на любых мобах, slayerMagicFind — на боссах Slayer } */
export const PATHFINDER_BUFF = F.buffs.PATHFINDER;
