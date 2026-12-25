// Требования предмета из официального ресурса Hypixel (`calc/data/item-requirements.json`) → условия графа.
// Так цели вида «получить предмет X» не вписываются руками: порог берётся из данных игры.
import DATA from '../calc/data/item-requirements.json' with { type: 'json' };

/** Дата снимка данных Hypixel — она же дата сверки выведенных фактов */
export const ITEMS_CHECKED = new Date(DATA.lastUpdated).toISOString().slice(0, 10);

const conds = r => {
  switch (r.type) {
    case 'SKILL': return [`skill:${String(r.skill).toLowerCase()}:${r.level}`];
    case 'HEART_OF_THE_MOUNTAIN': return [`hotm:${r.tier}`];
    case 'SLAYER': return [`slayer:${r.slayer_boss_type}:${r.level}`];
    case 'DUNGEON_TIER': return [`floor:${/MASTER/.test(r.dungeon_type) ? 'M' : 'F'}${r.tier}`]; // пройденный этаж
    case 'DUNGEON_SKILL': return [`catacombs:${r.level}`];
    case 'COLLECTION': return [`collection:${r.collection}:${r.tier}`];
    case 'ONE_OF': // вариант по типу профиля (остров) к обычному профилю не относится: берём остальные условия
    case 'ALL_OF': return (r.requirements || []).flatMap(conds);
    default: return []; // PROFILE_TYPE и прочее по профилю не видно
  }
};

/**
 * @param {string} itemId
 * @param {{ dungeon?: boolean }} [opts] dungeon — вещь берут в Dungeons: и условия, которые у обычной вещи действуют только там
 *   (Juju Shortbow — Catacombs 15 после превращения в Dungeon item)
 * @returns {string[]|null} условия для предмета или null, если предмета нет в данных
 */
export function needsFromItem(itemId, { dungeon = false } = {}) {
  const it = DATA.items[itemId];
  return it ? [...new Set([...(it.requirements || []), ...(dungeon ? it.catacombs_requirements || [] : [])].flatMap(conds))] : null;
}
