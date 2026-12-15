// Боссы Slayer: ключ слеера ↔ префикс id босса в справочнике (REVENANT_HORROR_4_BOSS → zombie). Одна таблица на весь код:
// раньше те же строки были скопированы в catalog/nodes/progress.js, plan/catalog-link.js, plan/feasible.js и analysis/obtain.js.
/** ключ слеера → префикс босса */
export const SLAYER_BOSS_BY_KEY = { zombie: 'REVENANT_HORROR', spider: 'TARANTULA_BROODFATHER', wolf: 'SVEN_PACKMASTER', enderman: 'VOIDGLOOM_SERAPH', blaze: 'INFERNO_DEMONLORD', vampire: 'RIFTSTALKER_BLOODFIEND' };
/** префикс босса → ключ слеера */
export const SLAYER_KEY_BY_BOSS = Object.fromEntries(Object.entries(SLAYER_BOSS_BY_KEY).map(([k, b]) => [b, k]));
/** ключ слеера → id гайда на сайте */
export const SLAYER_GUIDE_BY_KEY = Object.fromEntries(Object.keys(SLAYER_BOSS_BY_KEY).map(k => [k, `slayer-${k}`]));
