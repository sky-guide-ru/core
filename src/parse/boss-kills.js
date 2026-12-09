// Убийства боссов этажей Catacombs из player_stats.kills — то, из чего игра считает Boss Collection (Bonzo, Scarf, …).
// Ключи сверены по публичным профилям Hypixel (kills_watcher_bonzo, kills_master_watcher_bonzo, kills_thorn, kills_master_thorn,
// kills_professor, kills_sadan, kills_master_sadan, kills_watcher_livid, kills_master_livid): босс этажа лежит либо под именем босса,
// либо под «watcher_<босс>». Помощники босса (scarf_mage, professor_guardian_summon, livid_clone, sadan_giant) не считаются.
// Если встретились оба имени, берём большее (это один и тот же босс, а не два), обычный и Master Mode складываем.
const BOSS = { 1: 'bonzo', 2: 'scarf', 3: 'professor', 4: 'thorn', 5: 'livid', 6: 'sadan' };

/** @returns {Record<number, number>} этаж → убийства босса; этажа без ключей в результате нет (Necron: в данных ключей не нашли) */
export function bossKills(kills = {}) {
  const out = {};
  for (const [floor, boss] of Object.entries(BOSS)) {
    const one = master => Math.max(0, ...[boss, `watcher_${boss}`].map(id => Number(kills[`${master ? 'master_' : ''}${id}`]) || 0));
    const has = [boss, `watcher_${boss}`, `master_${boss}`, `master_watcher_${boss}`].some(k => kills[k] != null);
    if (has) out[floor] = one(false) + one(true);
  }
  return out;
}
