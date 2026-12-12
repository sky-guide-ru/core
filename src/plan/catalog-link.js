// Связь графа плана со справочником (`catalog/`): откуда берётся вещь, считается по рёбрам справочника, а не по своей копии.
// Справочник подключает тот, у кого он есть (api — живой, тесты — срез `test/fixtures/plan-catalog.json`): `setCatalog(cat)`.
// Без справочника источников у целей нет (план по уровням и этажам работает), но и межветочных рёбер от вещей тоже.
import COLL from '../collections/data/resource.json' with { type: 'json' };

let CAT = null;
let BY_OUT = null;
/** Подключить справочник (результат buildCatalog) и пересобрать граф плана; null — отключить. */
export function setCatalog(cat) { CAT = cat || null; BY_OUT = null; }
export const getCatalog = () => CAT;

const norm = id => String(id).replace(':', '-');
const colOf = new Map(); // id вещи → категория коллекции
for (const [cat, c] of Object.entries(COLL.collections)) for (const id of Object.keys(c.items)) colOf.set(norm(id), cat);

const BOSS = { REVENANT_HORROR: 'zombie', TARANTULA_BROODFATHER: 'spider', SVEN_PACKMASTER: 'wolf', VOIDGLOOM_SERAPH: 'enderman', INFERNO_DEMONLORD: 'blaze', RIFTSTALKER_BLOODFIEND: 'vampire' };
// моб справочника → цель маршрута, где его встречают (решение о маршруте, не факт о вещи)
const MOB_GOAL = { THUNDER_SC: 'ms:fishing-thunder', LORD_JAWBUS_SC: 'ms:fishing-jawbus', GHOST_MONSTER: 'ms:mining-dwarven', SUPERIOR_ENDER_DRAGON_BOSS: 'ms:dragons-superior', SUPERIOR_LOST_ADVENTURER_MINIBOSS: 'ms:dragons-superior',
  SCARED_SKELETON_MONSTER: 'floor:F0', MAGMA_SLUG_SC: 'ms:fishing-lava-rod', MOOGMA_SC: 'ms:fishing-lava-rod', LAVA_FLAME_SC: 'ms:fishing-lava-rod', TAURUS_SC: 'ms:fishing-lava-rod',
  LAVA_BLAZE_SC: 'ms:fishing-lava-rod', LAVA_PIGMAN_SC: 'ms:fishing-lava-rod' };
// ВРЕМЕННО (кусок B): факты вики о добыче, которых нет в справочнике; переезжают в catalog/data/drop-facts.json
const WIKI_LEAF = { TITANIUM_ORE: 'ms:mining-dwarven', DIVAN_ALLOY: 'ms:mining-hollows', DIVAN_FRAGMENT: 'ms:mining-hollows',
  GIANT_FRAGMENT_BIGFOOT: 'floor:F7', GIANT_FRAGMENT_BOULDER: 'floor:F7', GIANT_FRAGMENT_DIAMOND: 'floor:F7', GIANT_FRAGMENT_LASER: 'floor:F7' };
const WIKI_ITEM = {
  STARTER_LAVA_ROD: [{ from: 'ms:crimson-isle', kind: 'npc_shop' }],
  MIDAS_STAFF: [{ from: 'ms:dark-auction', kind: 'auction' }],
  ...Object.fromEntries(['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'].map(x => [`SALMON_${x}`, [{ from: 'col:RAW_FISH-1', kind: 'collection' }]])),
};
const LEGACY = new Set(['AUGER_ROD']);

const sourcesOf = id => {
  if (!CAT) return [];
  if (!BY_OUT) BY_OUT = new Map();
  if (!BY_OUT.has(id)) BY_OUT.set(id, (CAT.items[id]?.sources || []).map(s => CAT.sources[s]).filter(Boolean));
  return BY_OUT.get(id);
};

function trace(id, depth, seen, out, via) {
  if (seen.has(id) || depth > 5) return;
  seen.add(id);
  const list = sourcesOf(id);
  for (const s of list) {
    if (s.kind === 'dungeon_chest' && /^floor:[FM]\d$/.test(s.where || '')) out.push({ from: s.where, kind: 'dungeon_chest', via });
    else if (s.kind === 'drop') {
      const m = /^([A-Z_]+?)_(\d)_BOSS$/.exec(s.by || '');
      if (m && BOSS[m[1]]) out.push({ from: `slayer_boss:${BOSS[m[1]]}:${m[2]}`, kind: 'slayer_drop', via });
      else if (MOB_GOAL[s.by]) out.push({ from: MOB_GOAL[s.by], kind: 'mob_drop', via: via || id });
    } else if (s.kind === 'craft' || s.kind === 'forge') {
      const h = s.kind === 'forge' && /HotM (\d+)/.exec(s.req || '');
      if (h) out.push({ from: `ms:hotm-${h[1]}`, kind: 'forge', via: via || id });
      for (const inp of s.inputs || []) trace(inp.id, depth + 1, seen, out, via || inp.id);
    }
  }
  if (WIKI_LEAF[id] && depth > 0) out.push({ from: WIKI_LEAF[id], kind: 'wiki_drop', via: via || id });
  if (colOf.has(norm(id)) && depth > 0) out.push({ from: `col:${norm(id)}`, kind: 'collection', via });
}

/**
 * Откуда берётся вещь цели: список { from (цель-поставщик), kind, via }.
 * @param {string} id id вещи справочника
 * @param {string[]} [skip] вещи, в которые не заходим (своя линия аксессуаров)
 */
export function itemSources(id, skip = []) {
  if (!CAT || LEGACY.has(id)) return [];
  const out = [...(WIKI_ITEM[id] || []).map(o => ({ ...o, via: id }))];
  trace(id, 0, new Set(skip), out, null);
  const seenKey = new Set();
  const key = o => (o.kind === 'slayer_drop' ? o.from.replace(/:\d$/, '') : o.from); // у босса одного типа — самый низкий тир
  const uniq = out.sort((a, b) => a.from.localeCompare(b.from)).filter(o => { const k = key(o); if (seenKey.has(k)) return false; seenKey.add(k); return true; });
  const hot = uniq.filter(o => o.kind === 'forge'); // нужен только самый высокий HotM: нижние идут по цепочке HotM
  const top = hot.sort((a, b) => +b.from.slice(8) - +a.from.slice(8))[0];
  for (const o of hot) if (o !== top) uniq.splice(uniq.indexOf(o), 1);
  return skip.length ? uniq.slice(0, 6) : uniq;
}
