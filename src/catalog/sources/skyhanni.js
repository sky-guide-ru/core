// Разбор SkyHanni-REPO (MIT, © SkyHanni contributors): улов рыбалки, морские мобы, Trophy Fish, точки островов.
// Чистые функции: на входе { constants: { ИмяФайла: json }, islandGraphs: { ОСТРОВ: граф } }.

const strip = s => String(s || '').replace(/§./g, '').trim();
const key = s => strip(s).toLowerCase().replace(/^\[lv\d+\]\s*/, '').replace(/[^a-z0-9]/g, '');

/** Где ловится: категория FishingProfitItems → понятное место */
const WHERE = {
  General: 'any', Water: 'water', Lava: 'lava', 'Fishing Festival': 'event:fishing_festival', 'Winter Island': 'island:winter',
  'Spooky Festival': 'event:spooky_festival', 'Dwarven Mines': 'island:mining_3', 'Crystal Hollows': 'island:crystal_hollows',
  'Trophy Fish': 'island:crimson_isle', Junk: 'water', 'Backwater Bayou': 'island:fishing_1', 'Lotus Atoll': 'island:lotus_atoll',
  'Trophy Frog': 'island:fishing_1', 'Torrhus Canyon': 'island:torrhus_canyon',
};
const TIERS = ['BRONZE', 'SILVER', 'GOLD', 'DIAMOND'];

/**
 * @param {{ constants?: object, islandGraphs?: object }} sh
 * @param {(raw: string) => string|null} resolve  id SkyHanni → id справочника
 * @param {Map<string, object>} mobs  мобы из NEU (дополняются данными о рыбалке)
 */
export function skyhanniData(sh = {}, resolve, mobs = new Map()) {
  const C = sh.constants || {};
  const sources = [], unresolved = [], seaCreatures = [], pois = [];
  const add = s => { s.from = 'skyhanni'; sources.push(s); };

  // Улов рыбалки
  for (const [cat, list] of Object.entries(C.FishingProfitItems?.categories || {})) {
    for (const raw of list) {
      if (raw === 'SKYBLOCK_COIN') continue;
      const id = resolve(raw);
      if (!id) { unresolved.push({ from: 'FishingProfitItems', raw }); continue; }
      add({ kind: 'fishing', output: id, count: 1, where: WHERE[cat] || cat, category: cat });
    }
  }

  // Trophy Fish: каждая рыба в 4 тирах, условие поимки — текстом
  for (const [k, t] of Object.entries(C.TrophyFish?.trophy_fish || {})) {
    const name = strip(t.displayName);
    for (const tier of TIERS) {
      const guess = [`${name.toUpperCase().replace(/[^A-Z0-9]+/g, '_')}_${tier}`, `${k.toUpperCase()}_${tier}`, `${k.replace(/(\d+)$/, 'fish$1').replace(/fishfish/, 'fish')}_${tier}`];
      const id = guess.map(g => (resolve.loose || resolve)(g)).find(Boolean) || null;
      if (!id) { if (tier === 'BRONZE') unresolved.push({ from: 'TrophyFish', raw: name }); continue; }
      add({ kind: 'fishing', output: id, count: 1, where: 'island:crimson_isle', category: 'Trophy Fish', condition: strip(t.description), rate: t.rate ?? null, fillet: t.fillet?.[tier.toLowerCase()] ?? null });
    }
  }

  // Морские мобы: дополняем мобов NEU (по названию), неизвестных добавляем
  const byName = new Map([...mobs.values()].map(m => [key(m.name), m]));
  for (const [area, v] of Object.entries(C.SeaCreatures || {})) {
    for (const [name, sc] of Object.entries(v.sea_creatures || {})) {
      let m = byName.get(key(name));
      if (!m) { m = { id: `SH_${name.toUpperCase().replace(/[^A-Z0-9]+/g, '_')}`, name, from: 'skyhanni' }; mobs.set(m.id, m); byName.set(key(name), m); }
      m.fishing ||= { areas: [], xp: sc.fishing_experience ?? null, rarity: sc.rarity || null, rare: !!sc.rare };
      if (!m.fishing.areas.includes(area)) m.fishing.areas.push(area);
      seaCreatures.push(m.id);
    }
  }

  // Именованные точки на островах (NPC, warp, зоны, места фарма, Fairy Souls…). Полный граф ходьбы — отдельно, для мода.
  const navigation = {};
  for (const [island, g] of Object.entries(sh.islandGraphs || {})) {
    let n = 0;
    for (const [idx, p] of Object.entries(g || {})) {
      n++;
      if (!p?.Name && !(p?.Tags || []).length) continue;
      const pos = String(p.Position || '').split(':').map(Number);
      pois.push({ id: `poi:${island}:${idx}`, island, name: p.Name ? strip(p.Name) : null, tags: p.Tags || [], x: pos[0], y: pos[1], z: pos[2] });
    }
    navigation[island] = n;
  }
  // Одна вещь в одном месте — один источник: Trophy Fish есть и в FishingProfitItems, и в TrophyFish (там подробнее)
  const uniq = new Map();
  for (const x of sources) { const k = `${x.output}|${x.where}`; const old = uniq.get(k); if (!old || (x.condition && !old.condition)) uniq.set(k, x); }
  return { sources: [...uniq.values()], unresolved, seaCreatures: [...new Set(seaCreatures)], pois, navigation };
}
