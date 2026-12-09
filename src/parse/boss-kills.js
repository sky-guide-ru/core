// Убийства боссов этажей Catacombs из player_stats.kills — то, из чего игра считает Boss Collection (Bonzo, Scarf, …).
// Ключи сверены по живому профилю (09.12): босс этажа лежит под своим именем (bonzo, scarf, professor, thorn, livid, sadan),
// Master Mode — master_<босс>. «watcher_<босс>» — это счётчик Watcher, он больше числа побед и боссом не считается,
// как и помощники (scarf_mage, professor_guardian_summon, livid_clone, sadan_giant). Обычный и Master Mode складываем.
const BOSS = { 1: 'bonzo', 2: 'scarf', 3: 'professor', 4: 'thorn', 5: 'livid', 6: 'sadan' };

/** @returns {Record<number, number>} этаж → убийства босса; этажа без ключей в результате нет (Necron: в данных ключей не нашли) */
export function bossKills(kills = {}) {
  const out = {};
  for (const [floor, boss] of Object.entries(BOSS)) {
    const has = [boss, `master_${boss}`].some(k => kills[k] != null);
    if (has) out[floor] = (Number(kills[boss]) || 0) + (Number(kills[`master_${boss}`]) || 0);
  }
  return out;
}

/**
 * Все ключи player_stats.kills про боссов и их помощников — для сверки названий по живому профилю (какие ключи реально приходят,
 * например у Necron и Livid). Только счётчики убийств, ничего личного.
 */
export function bossKillKeys(kills = {}) {
  return Object.fromEntries(Object.entries(kills).filter(([k, v]) => /bonzo|scarf|professor|thorn|livid|sadan|necron|maxor|storm|goldor|wither_king|watcher/.test(k) && Number(v) > 0).map(([k, v]) => [k, Number(v)]));
}
