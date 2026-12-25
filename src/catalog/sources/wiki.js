// Разбор таблиц Hypixel SkyBlock Wiki (src/wiki.js): дроп мобов, которых нет в NEU, лут сундуков Catacombs, где живут мобы.
// Только факты (имена, шансы, этажи, места). Чистые функции.
import { chanceOf, BOSS_FLOOR } from './neu.js';

const RARITY_CODE = { c: 'COMMON', u: 'UNCOMMON', r: 'RARE', e: 'EPIC', l: 'LEGENDARY', m: 'MYTHIC', common: 'COMMON', uncommon: 'UNCOMMON', rare: 'RARE', epic: 'EPIC', legendary: 'LEGENDARY', mythic: 'MYTHIC' };
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
/** Разметка вики → текст: [[A|b]] → b, {{…}} и html — прочь */
export const clean = s => String(s ?? '').replace(/<[^>]+>/g, '').replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').replace(/\{\{[^}]*\}\}/g, '')
  .replace(/&#?\w+;/g, ' ').replace(/^\s*\*+\s*/gm, '').replace(/\s+/g, ' ').trim();
/** Разметка вики → предложение: шаблоны мобов, зон, вещей, шансов оставляют своё имя */
export const prose = s => clean(String(s ?? '').replace(/\{\{(?:MobSprite|Zone|zone|Item|item|NPCSprite|MobType|Skl|Skill|Coll|Catch)\|([^|}]+)(?:\|[^}]*)?\}\}/g, '$1')
  .replace(/\{\{Bits\|([^}]+)\}\}/g, '$1 Bits').replace(/\{\{Chance\|([^|}]+)[^}]*\}\}/g, '$1').replace(/'{2,3}/g, ''));
/** Стоимость, если вики её указала (цифры есть, в том числе «0»); иначе null — «нет данных», а не «бесплатно» */
export const costOf = s => (/\d/.test(String(s ?? '')) ? Number(String(s).replace(/,/g, '').match(/\d+(?:\.\d+)?/)[0]) : null);
const num = s => Number((String(s ?? '').replace(/,/g, '').match(/\d+(?:\.\d+)?/) || [0])[0]) || 0;
/** Названия ресурсов в карточках мест → id */
const ORE = {
  Coal: 'COAL', 'Coal Ore': 'COAL', 'Iron Ore': 'IRON_INGOT', Iron: 'IRON_INGOT', 'Gold Ore': 'GOLD_INGOT', Gold: 'GOLD_INGOT', Redstone: 'REDSTONE', Lapis: 'INK_SACK-4',
  'Lapis Lazuli': 'INK_SACK-4', Glowstone: 'GLOWSTONE_DUST', Wood: 'LOG', 'Oak Log': 'LOG', Mithril: 'MITHRIL_ORE', Titanium: 'TITANIUM_ORE', 'Hard Stone': 'HARD_STONE',
  Seeds: 'SEEDS', 'Cocoa Beans': 'INK_SACK-3', 'Nether Wart': 'NETHER_STALK', Stone: 'COBBLESTONE', 'Spruce Log': 'LOG:1', 'Birch Log': 'LOG:2', 'Jungle Log': 'LOG:3',
  'Acacia Log': 'LOG_2', 'Dark Oak Log': 'LOG_2:1', Melon: 'MELON', Flowers: 'YELLOW_FLOWER', Ice: 'ICE', Gravel: 'GRAVEL', Sand: 'SAND',
};
/** «Gemstone» в карточке места: какие гемы там добываются */
const GEMS = {
  crystal_hollows: ['ROUGH_RUBY_GEM', 'ROUGH_AMBER_GEM', 'ROUGH_SAPPHIRE_GEM', 'ROUGH_JADE_GEM', 'ROUGH_AMETHYST_GEM', 'ROUGH_TOPAZ_GEM'],
  mining_3: ['ROUGH_RUBY_GEM', 'ROUGH_ONYX_GEM', 'ROUGH_AQUAMARINE_GEM', 'ROUGH_CITRINE_GEM', 'ROUGH_PERIDOT_GEM'],
  mineshaft: ['ROUGH_ONYX_GEM', 'ROUGH_AQUAMARINE_GEM', 'ROUGH_CITRINE_GEM', 'ROUGH_PERIDOT_GEM', 'ROUGH_RUBY_GEM', 'ROUGH_JASPER_GEM', 'ROUGH_TOPAZ_GEM'],
};
const squash = s => String(s).toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '');

/** Остров SkyHanni (точки островов) → id острова NEU */
export const SH_ISLAND = {
  HUB: 'hub', GOLD_MINES: 'mining_1', DEEP_CAVERNS: 'mining_2', DWARVEN_MINES: 'mining_3', CRYSTAL_HOLLOWS: 'crystal_hollows', GLACITE_TUNNELS: 'mining_3',
  SPIDER_DEN: 'combat_1', THE_END: 'combat_3', CRIMSON_ISLE: 'crimson_isle', THE_FARMING_ISLANDS: 'farming_1', THE_PARK: 'foraging_1', WINTER: 'winter',
  THE_RIFT: 'rift', DUNGEON_HUB: 'dungeon_hub', BACKWATER_BAYOU: 'fishing_1', GALATEA: 'foraging_2', TORRHUS_CANYON: 'foraging_3', LOTUS_ATOLL: 'lotus_atoll', SAFARI: 'safari',
};
/** Зоны, которые вики пишет как остров целиком */
const ZONE_ISLAND = {
  'private island': 'dynamic', 'hub island': 'hub', hub: 'hub', "spider's den": 'combat_1', 'the end': 'combat_3', 'crimson isle': 'crimson_isle', 'dwarven mines': 'mining_3',
  'crystal hollows': 'crystal_hollows', 'deep caverns': 'mining_2', 'gold mine': 'mining_1', 'the park': 'foraging_1', 'the barn': 'farming_1', 'mushroom desert': 'farming_1',
  "jerry's workshop": 'winter', 'the rift': 'rift', 'the garden': 'garden', 'dungeon hub': 'dungeon_hub', 'backwater bayou': 'fishing_1', 'glacite tunnels': 'mining_3',
  'glacite mineshafts': 'mineshaft', "kuudra's hollow": 'kuudra', 'the catacombs': 'dungeon', anywhere: null,
};

/** Страницы, которые описывают сам остров (их требования — требования входа на остров) */
const CANON = new Set(['hub island', 'gold mine', 'deep caverns', 'dwarven mines', 'crystal hollows', 'glacite mineshafts', "spider's den", 'the end', 'crimson isle', "kuudra's hollow",
  'the barn', 'the park', "jerry's workshop", 'the garden', 'rift dimension', 'dungeon hub', 'backwater bayou', 'galatea', 'lotus atoll', 'critter safari']);
/** Верхние места вики (страница без «location») → id острова */
const TOP_ISLAND = {
  'hub island': 'hub', 'gold mine': 'mining_1', 'deep caverns': 'mining_2', 'dwarven mines': 'mining_3', 'crystal hollows': 'crystal_hollows', 'glacite mineshafts': 'mineshaft',
  "spider's den": 'combat_1', "arachne's burrow": 'combat_1', 'the end': 'combat_3', 'crimson isle': 'crimson_isle', 'blazing fortress': 'crimson_isle', "kuudra's hollow": 'kuudra', "kuudra's end": 'kuudra',
  'blazing fortress': null, 'the barn': 'farming_1', 'mushroom desert': 'farming_1', 'the park': 'foraging_1', "jerry's workshop": 'winter', 'the garden': 'garden', 'rift dimension': 'rift', 'dungeon hub': 'dungeon_hub',
  'backwater bayou': 'fishing_1', 'galatea': 'foraging_2', 'lotus atoll': 'lotus_atoll', 'private island': 'dynamic', 'critter safari': 'safari', 'hub well': 'hub', 'floating islands': 'hub',
  "dragon's lair (crystal hollows)": 'crystal_hollows', 'golemforge': 'foraging_2', 'pale citadel': 'foraging_2', 'desecrated shrine': 'foraging_2', 'reflective pond': 'foraging_2',
};
const RN = { I: 1, V: 5, X: 10, L: 50 };
const toNum = t => (/^\d+$/.test(t) ? +t : [...String(t).toUpperCase()].reduce((a, ch, i, arr) => a + ((RN[ch] || 0) < (RN[arr[i + 1]] || 0) ? -(RN[ch] || 0) : (RN[ch] || 0)), 0));
/** Поле «level» карточки места → требования (узлы графа) */
/** «Bedrock» у вики — «Bedrock Chest», как в игре и у NEU */
const chestName = c => { const t = clean(c || ''); return !t ? null : /chest$/i.test(t) ? t : `${t} Chest`; };

export function locationReqs(raw) {
  const t = String(raw || ''), out = [];
  for (const m of t.matchAll(/\{\{(?:Skl|Skill)\|([A-Za-z]+)[| ]([0-9IVXL]+)\}\}|\[\[([A-Za-z]+)\]\] [Ll]evel ([0-9IVXL]+)/gi)) {
    const sk = (m[1] || m[3]).toLowerCase(), n = toNum(m[2] || m[4]);
    if (n > 0) out.push({ type: 'skill', node: `skill:${sk}:${n}`, text: `${sk[0].toUpperCase()}${sk.slice(1)} ${n}` });
  }
  for (const m of t.matchAll(/\{\{HotM\|(\d+)\}\}|Heart of the Mountain\]\] Tier (\d+)/g)) out.push({ type: 'hotm', node: `hotm:${m[1] || m[2]}`, text: `HOTM ${m[1] || m[2]}` });
  for (const m of t.matchAll(/Heart of the Forest\]\] Tier (\d+)/g)) out.push({ type: 'hotf', node: `hotf:${m[1]}`, text: `HOTF ${m[1]}` });
  for (const m of t.matchAll(/\{\{SkyBlock Level\|(\d+)\}\}/g)) out.push({ type: 'sblevel', node: `sblevel:${m[1]}`, text: `SkyBlock Level ${m[1]}` });
  return out;
}
/** Места вики: остров, требования (с учётом мест выше по цепочке), ресурсы */
export function locationModel(locs = {}) {
  const page = new Map(Object.entries(locs).map(([k, v]) => [k.toLowerCase(), { title: k, ...v }]));
  const parent = t => { const l = page.get(t)?.location; return l ? clean(String(l).split('\n')[0]).toLowerCase() : null; };
  const island = (t, seen = new Set()) => { t = String(t || '').toLowerCase(); if (!t || seen.has(t)) return null; seen.add(t); if (TOP_ISLAND[t] !== undefined) return TOP_ISLAND[t]; return island(parent(t), seen); };
  const reqs = (t, seen = new Set()) => { t = String(t || '').toLowerCase(); if (!t || seen.has(t) || !page.has(t)) return []; seen.add(t); return [...locationReqs(page.get(t).level), ...reqs(parent(t), seen)]; };
  return { page, island, reqs };
}

/** «Зона» → остров: по названию острова, по местам вики или по именованным точкам SkyHanni */
export function zoneResolver(pois = [], loc = locationModel()) {
  const byName = new Map();
  for (const p of pois) if (p.name && SH_ISLAND[p.island] && !byName.has(p.name.toLowerCase())) byName.set(p.name.toLowerCase(), SH_ISLAND[p.island]);
  return zone => {
    const z = clean(zone).toLowerCase();
    if (!z) return null;
    if (/^the catacombs/.test(z)) return 'dungeon';
    if (z in ZONE_ISLAND) return ZONE_ISLAND[z];
    return loc.island(z) || byName.get(z) || null;
  };
}

/**
 * @param {{ mob_drops?: object[], catacombs_loot?: object[], mob_stats?: object[] }} data  таблицы вики
 * @param {Map<string, object>} cards  карточки (имя → все id с таким именем, например питомец во всех редкостях)
 * @param {Map<string, object>} mobs  мобы NEU (дополняются мобами вики)
 * @param {object[]} pois  точки островов SkyHanni
 */
// короткие названия вики → id (ресурсы мест: «Amber» — это Rough Amber Gemstone)
const ALIAS = {
  Amber: 'ROUGH_AMBER_GEM', Jasper: 'ROUGH_JASPER_GEM', 'Enchanted Clay': 'ENCHANTED_CLAY_BALL', Wool: 'WOOL',
  // «Nether Star» в игре — CORRUPTED_NETHER_STAR (дроп Vanquisher, ключи Kuudra); NETHER_STAR — ванильная вещь с тем же именем
  'Nether Star': 'CORRUPTED_NETHER_STAR',
  'Cave Frog': 'CAVE_FROG_BRONZE', 'Highlands Frog': 'HIGHLANDS_FROG_BRONZE', 'Puddle Jumper Trophy Frog': 'PUDDLE_JUMPER_BRONZE',
};
// мобы, которых вики и NEU зовут по-разному: без этого моб двоится, а у копии вики нет места
// (уровень, монеты и опыт у пар совпадают): Glacite Caver — GLACITE_CAVER_200, в NEU «Glacite Mage» (вики Glacite_Caver, Glacite Mineshafts);
// Empyrean Manticore — Manticore с приставкой за Mythic Griffin (вики Manticore, Griffin Burrows); Wetwing — WETWING_CHICKEN, в NEU «Wet Wing» (вики Wetwing, Moonglade Marsh)
const MOB_ALIAS = { 'Atoned Horror Tier V': 'REVENANT_HORROR_5_BOSS', 'Frozen Adventurer': 'FROZEN_ADVENTURER_MINIBOSS', 'Woke Golem': 'GOLEM_MONSTER', 'Angry Archaeologist': 'ANGRY_ARCHEOLOGIST_MINIBOSS',
  'Glacite Caver': 'GLACITE_CAVER_MONSTER', 'Empyrean Manticore': 'MANTICORE_MONSTER', 'Wetwing': 'WETWING_SC' };
export function wikiSources(data = {}, cards = new Map(), mobs = new Map(), pois = []) {
  const byName = new Map();
  const norm = x => String(x || '').replace(/§./g, '').replace(/^◆\s*/, '').replace(/[’']/g, "'").trim().toLowerCase();
  for (const c of cards.values()) { const k = norm(c.name); if (!k) continue; if (!byName.has(k)) byName.set(k, []); byName.get(k).push(c.id); }
  const names = { all: n => byName.get(norm(n)) || null, rarity: id => cards.get(id)?.rarity };
  const sources = [], unresolved = [];
  const add = s => { s.from = 'wiki'; sources.push(s); };
  const item = (raw, quiet = false) => {
    let n = clean(raw).replace(/^Enchanted Lapis$/, 'Enchanted Lapis Lazuli');
    // «$r$ Enderman Pet», «$Rare$ Fishing Exp Boost» — редкость впереди
    let rar = null;
    const pr = /^\$(\w+)\$\s*(.+)$/.exec(n);
    if (pr) { rar = RARITY_CODE[pr[1].toLowerCase()] || pr[1].toUpperCase(); n = pr[2]; }
    const b = /^Enchanted Book\s*[&(]\s*(.+?)\s+(\d+|[IVX]+)\s*[&)]$/.exec(n);
    let ids;
    if (b) { const lv = /^\d+$/.test(b[2]) ? ROMAN[+b[2]] || b[2] : b[2]; ids = names.all(`${b[1]} ${lv}`) || names.all(`Ultimate ${b[1]} ${lv}`); }
    else if (ALIAS[n] && cards.has(ALIAS[n])) ids = [ALIAS[n]];
    else ids = names.all(n) || names.all(n.replace(/ Pet$/, '')) || names.all(`${n} I`);
    if (!ids?.length) { if (!quiet) unresolved.push(clean(raw)); return null; }
    // питомец редкости, которой нет среди карточек, — не другая редкость: Megalodon Common после 0.28 (в NEU только Epic и Legendary)
    // иначе дроп Common с Great White Shark садился на Epic
    if (rar && ids.every(i => /;\d+$/.test(i))) { const hit = ids.find(i => names.rarity(i) === rar); if (!hit && !quiet) unresolved.push(clean(raw)); return hit || null; }
    if (ids.length > 1 && rar) return ids.find(i => names.rarity(i) === rar) || ids[0];
    // «Shadow Assassin Cloak» — и обычная вещь, и STARRED_ (вариант за Essence): вики пишет про обычную
    return ids.find(i => !i.startsWith('STARRED_')) || ids[0];
  };
  const loc = locationModel(data.locations || {});
  const zone = zoneResolver(pois, loc);
  // где живут мобы
  const where = new Map();
  for (const r of data.mob_stats || []) {
    // место бывает только в условии появления: «Floor III–VII» у мобов Watcher в Blood Room
    const zs = String(r.spawn_location || r.spawn_condition || '').split(/\n|,/).map(clean).filter(Boolean);
    const isl = zs.map(zone).find(Boolean) || null;
    if (r.mob && !where.has(r.mob.toLowerCase())) where.set(r.mob.toLowerCase(), { zones: zs, island: isl, condition: clean(r.spawn_condition) || null });
  }
  const neuByName = new Map([...mobs.values()].map(m => [String(m.name || '').toLowerCase(), m]));
  // дроп мобов: моба NEU дополняем местом, новых мобов добавляем
  for (const row of data.mob_drops || []) {
    let j; try { j = JSON.parse(row.json); } catch { continue; }
    const name = clean(j.source);
    const full = j.variant ? `${name} ${clean(j.variant)}` : name;
    // моб только для админов (Crypt Undead (Admin)) игроку не встретится
    if (/\(Admin\)$/.test(full)) continue;
    const w = where.get(name.toLowerCase());
    // «Revenant Horror Tier I» у вики — «Revenant Horror I» у NEU; «Lost Adventurer (Young)» — «Young Lost Adventurer»; «Old Dragon» — «Old Ender Dragon»
    const flip = /^(.+) \(([^)]+)\)$/.exec(full);
    let mob = (MOB_ALIAS[full] && mobs.get(MOB_ALIAS[full])) || neuByName.get(full.toLowerCase()) || neuByName.get(full.replace(/\s+Tier\s+/i, ' ').toLowerCase())
      || (flip && neuByName.get(`${flip[2]} ${flip[1]}`.toLowerCase())) || neuByName.get(full.replace(/ Dragon$/, ' Ender Dragon').toLowerCase())
      || (!j.variant && neuByName.get(name.toLowerCase()));
    if (!mob) {
      mob = { id: `WIKI_${squash(full)}`, name: full, level: num(j.level) || null, coins: num(j.coins), combatXp: num(j.combat_xp), from: 'wiki' };
      mobs.set(mob.id, mob); neuByName.set(full.toLowerCase(), mob);
    }
    // «Crypt Ghoul (Stranded)», «Magma Cube Stranded» — мобы режима Stranded: их дроп только для профиля Stranded (game_mode island)
    const stranded = /(?:\(Stranded\)|\sStranded)$/.test(full);
    if (stranded) mob.modes = ['island'];
    if (w && !mob.island) { mob.island = w.island; mob.zones = w.zones; if (w.condition) mob.condition = w.condition; }
    // этаж Catacombs: «The Catacombs - Floor VI» (Master Mode — тоже)
    // «Floor III-VII» — все этажи диапазона
    const fl = (w?.zones || []).map(z => /Catacombs - (Master Mode )?Floor ([IVX]+)(?:\s*-\s*(?:The Catacombs - (?:Master Mode )?Floor )?([IVX]+))?/.exec(z)).find(Boolean);
    if (fl && !mob.floor) {
      const a = ROMAN.indexOf(fl[2]), b = fl[3] ? ROMAN.indexOf(fl[3]) : a, m = fl[1] ? 'M' : 'F';
      mob.floor = `${m}${a}`;
      if (b > a) mob.floors = Array.from({ length: b - a + 1 }, (_, i) => `${m}${a + i}`);
      if (!mob.panorama && !mob.island) mob.island = 'dungeon';
    }
    if (mob.from === 'wiki' && !mob.panorama && mob.island) mob.panorama = mob.island;
    for (const d of j.drops || []) {
      const id = item(d.name);
      if (!id) continue;
      const ch = (d.chance || []).map(x => clean(x));
      // босс этажа Catacombs: его «дроп» — лут сундука награды, он уже есть в таблице сундуков
      // requirement — уровень, без которого вещь не падает («Zombie Slayer 7»)
      // «16-32» — диапазон: как у NEU, в count нижняя граница, а пределы в «Drop Count: x16-32»
      const rng = /^(\d[\d,]*)\s*-\s*(\d[\d,]*)$/.exec(clean((d.count || [])[0]));
      if (!BOSS_FLOOR[mob.id]) add({ ...(stranded ? { modes: ['island'] } : {}), kind: 'drop', output: id, count: (rng ? num(rng[1]) : num((d.count || [])[0])) || 1, by: mob.id, chance: chanceOf(ch[0]), chanceText: ch[0] || null, extra: rng ? [`Drop Count: x${num(rng[1])}-${num(rng[2])}`] : [], ...(d.requirement ? { req: clean(d.requirement) } : {}) });
    }
  }
  // лут сундуков Catacombs: одна запись на вещь и этаж — сундук с лучшим шансом, остальные сундуки в chests
  const loot = new Map();
  const BOSS = Object.fromEntries(Object.entries(BOSS_FLOOR).map(([m, f]) => [f, m]));
  for (const row of data.catacombs_loot || []) {
    let j; try { j = JSON.parse(row.json); } catch { continue; }
    const id = item(row.entry);
    if (!id) continue;
    const n = num(j.floor);
    const floor = `${j.master_mode && j.master_mode !== 'false' ? 'M' : 'F'}${n}`;
    const chance = chanceOf((clean(j.average_chance_no_bonuses).match(/[\d.]+%/) || [])[0]);
    // «с максимальными бонусами» (S+, Treasure Talisman/Accessory и т.п.) — отдельное число, с базовым не смешивается
    const chanceMax = chanceOf((clean(j.average_chance_max_bonuses).match(/[\d.]+%/) || [])[0]);
    const k = `${id}|${floor}`;
    if (!loot.has(k)) loot.set(k, { kind: 'dungeon_chest', output: id, count: 1, where: `floor:${floor}`, ...(BOSS[n] ? { by: BOSS[n] } : {}), chests: [] });
    const g = loot.get(k);
    // «50% (if not rolled, Power Dragon Shard drops instead)»: в сундуке всегда одна из двух вещей
    const swap = /if not rolled.*\[\[([^\]|]+)[^\]]*\]\]\s*drops instead/s.exec(j.average_chance_no_bonuses || '');
    const orElse = swap ? item(swap[1]) : null;
    if (!g.chests.some(c => c.chest === chestName(j.chest))) g.chests.push({ chest: chestName(j.chest), coins: costOf(j.cost), chance, chanceMax, ...(orElse ? { orElse } : {}) });
  }
  for (const s of loot.values()) {
    s.chests.sort((a, b) => (b.chance || 0) - (a.chance || 0));
    Object.assign(s, { chest: s.chests[0].chest, coins: s.chests[0].coins, chance: s.chests[0].chance });
  }
  for (const s of loot.values()) add(s);
  // что добывается или находится в месте: ресурсы карточек мест вики («Gemstone» — все гемы зоны)
  const found = new Map();
  for (const p of loc.page.values()) {
    const isl = loc.island(p.title);
    if (!p.resources || isl == null) continue;
    for (const raw of String(p.resources).split(/\n|\*/).map(x => clean(x).replace(/%\w+%/g, '').trim()).filter(Boolean)) {
      const list = raw === 'Gemstone' ? (GEMS[isl] || []) : [ORE[raw] || item(raw)].filter(Boolean);
      for (const id of list) {
        const k = `${id}|${p.title}`;
        if (found.has(k)) continue;
        found.set(k, { kind: 'found', output: id, count: 1, where: isl, zone: p.title, req: loc.reqs(p.title).map(r => r.node) });
      }
    }
  }
  // одна запись на вещь и остров: зона с самыми простыми требованиями
  const best = new Map();
  for (const s of found.values()) { const k = `${s.output}|${s.where}`; const o = best.get(k); if (!o || s.req.length < o.req.length) best.set(k, s); }
  for (const s of best.values()) add(s);
  // требования входа на острова и в зоны
  const islandReqs = [];
  for (const p of loc.page.values()) {
    const isl = loc.island(p.title);
    if (!isl || !p.level) continue;
    const top = CANON.has(p.title.toLowerCase());
    for (const r of locationReqs(p.level)) islandReqs.push({ ...r, island: isl, zone: top ? null : p.title });
  }
  // лут сундуков Kuudra по тирам (страница Kuudra/Loot): лучший шанс на тир
  const kl = data.pages?.['Kuudra/Loot'];
  if (kl) for (const [tier, part] of String(kl).split(/\|-\|/).slice(1).map(x => [x.split('=')[0].trim().toLowerCase(), x])) {
    const seen = new Map();
    // «Paid Chest Guaranteed» разбирается отдельно ниже: в общий цикл не идёт, иначе Kraken Shard получает шанс Tentacle Dye из приписки под таблицей
    const tables = part.split(/\n\|\+\s*/);
    const sure = tables.slice(1).filter(t => /^Paid Chest Guaranteed/.test(t));
    const slots = [tables[0], ...tables.slice(1).filter(t => !/^Paid Chest Guaranteed/.test(t))].join('\n|+ ');
    // слот платного сундука: строки до «Second Slot» — первый слот, после — второй (каждый слот выпадает отдельно)
    let slot = 1, paid = false;
    const bySlot = new Map();
    // заголовки таблиц («|+ Paid Chest», «First Slot», «Second Slot») стоят после строки с предметом: читаем их после неё
    const heads = t => {
      if (/\|\+\s*Free Chest/.test(t)) paid = false; else if (/\|\+\s*Paid Chest/.test(t)) paid = true;
      if (/Second Slot/.test(t)) slot = 2; else if (/First Slot/.test(t)) slot = 1;
    };
    for (const row of slots.split(/\n\|-/)) {
      const [body, ...after] = row.split(/\n\|\}/);
      const nm = /\{\{Item\|([^|}]+)/.exec(body) || /\{\{RD\|(?:\d+\s+)?([^%|}]+)/.exec(body);
      if (!nm) { heads(row); continue; }
      // книга: {{Item|Enchanted Book|enchant=Fatal Tempo I}} — это книга чар, а не пустая Enchanted Book; без уровня — I
      const en = /^Enchanted Book$/i.test(nm[1].trim()) && /enchant=([^|}]+)/.exec(body);
      const ename = en && en[1].trim();
      const id = en ? item(`Enchanted Book (${/\s[IVX]+$/.test(ename) ? ename : `${ename} I`})`) : item(nm[1].trim());
      if (id) {
        const ch = chanceOf((/\{\{(?:Chance|Green)\|([\d.]+%)/.exec(body) || [])[1]);
        // количество — из строки с лучшим шансом (Kuudra Teeth ×5, Heavy Pearl ×3)
        const am = /\|amount=(\d[\d,]*)/.exec(body);
        if (ch != null && paid) (bySlot.get(id) || bySlot.set(id, []).get(id)).push({ slot, chance: ch, count: (am && num(am[1])) || 1 });
        if (!seen.has(id) || (ch || 0) > (seen.get(id).chance || 0)) seen.set(id, { kind: 'kuudra_chest', output: id, count: (am && num(am[1])) || 1, where: `kuudra:${tier}`, chance: ch });
      }
      heads(after.join('\n|}'));
    }
    // все строки платного сундука по слотам: ожидаемое число штук за заход = Σ шанс × количество
    for (const [id, rows] of bySlot) if (seen.get(id)?.chance != null) seen.get(id).slots = rows;
    // Гарантированное в платном сундуке (Infernal: Kuudra Teeth 3–4, Kraken Shard 1–2) и приписка под таблицей («Tentacle Dye has a 0.005% chance»)
    for (const t of sure) {
      const [body, tail = ''] = t.split(/\n\|\}/);
      for (const m of body.matchAll(/\{\{Item\|([^|}]+)\|amount=(\d+)(?:-(\d+))?/g)) {
        if (/ Essence$/.test(m[1].trim())) continue;
        const id = item(m[1].trim(), true), amount = { count: +m[2], ...(m[3] ? { countMax: +m[3] } : {}) };
        // Kuudra Teeth на Infernal лежат всегда и ещё выпадают во втором слоте: нужны обе части. Строка без slot — гарантированная
        if (id) seen.set(id, { kind: 'kuudra_chest', output: id, ...amount, where: `kuudra:${tier}`, chance: 1, ...(bySlot.has(id) ? { slots: [{ chance: 1, ...amount }, ...bySlot.get(id)] } : {}) });
      }
      const extra = /\{\{Item\|([^|}]+)\}\}\s+has a \{\{Chance\|([\d.]+%)/.exec(tail);
      const xid = extra && item(extra[1].trim(), true);
      if (xid && !seen.has(xid)) seen.set(xid, { kind: 'kuudra_chest', output: xid, count: 1, where: `kuudra:${tier}`, chance: chanceOf(extra[2]) });
    }
    // Essence: Free Chest даёт её всегда (Basic 1–2 … Infernal 200), Infernal Paid Chest — ещё 2000 гарантированно (поле paid)
    const amounts = [];
    for (const t of part.split(/\n\|\+\s*/).slice(1).filter(t => /^(Free Chest|Paid Chest Guaranteed)/.test(t))) {
      const tbl = t.split(/\n\|\}/)[0];
      for (const m of tbl.matchAll(/\{\{(?:RD\|(\d[\d,]*)\s+|Item\|)([^|}%]+? Essence)(?:\|amount=(\d[\d,]*))?/g)) {
        const id = item(m[2].trim(), true);
        if (id) amounts.push({ id, n: num(m[1] || m[3]), paid: /^Paid/.test(t) });
      }
    }
    for (const id of new Set(amounts.map(a => a.id))) {
      const free = amounts.filter(a => a.id === id && !a.paid).map(a => a.n), paid = amounts.filter(a => a.id === id && a.paid).reduce((x, a) => x + a.n, 0);
      if (!free.length) continue;
      seen.set(id, { kind: 'kuudra_chest', output: id, count: Math.min(...free), countMax: Math.max(...free) + paid, ...(paid ? { paid } : {}), where: `kuudra:${tier}`, chance: 1, perRun: true, ...(bySlot.has(id) ? { slots: bySlot.get(id) } : {}) });
    }
    for (const x of seen.values()) add(x);
  }
  // Essence из сундуков награды Catacombs (страницы «Floor N/Loot»): у каждого сундука своё гарантированное количество
  for (const [title, text] of Object.entries(data.pages || {})) {
    const fm = /Floor ([IVX]+)\/(Master Mode )?Loot$/.exec(title);
    if (!fm) continue;
    const floor = `${fm[2] ? 'M' : 'F'}${toNum(fm[1])}`;
    const per = new Map(); // id → { chest → гарантировано }
    for (const m of String(text).matchAll(/\{\{Catacombs Chest Loot Table Entry([\s\S]*?)\n\}\}/g)) {
      const p = Object.fromEntries([...m[1].matchAll(/\n\|\s*([a-z_]+)\s*=\s*([^\n]*)/g)].map(x => [x[1], x[2].trim()]));
      const e = /^(\d+)\s+(.+ Essence)$/.exec(p.entry || '');
      if (!e || !/guaranteed/i.test(p.average_chance_no_bonuses || '')) continue;
      const id = item(e[2], true);
      if (!id) continue;
      if (!per.has(id)) per.set(id, new Map());
      const ch = chestName(p.chest);
      per.get(id).set(ch, (per.get(id).get(ch) || 0) + +e[1]);
    }
    for (const [id, m] of per) {
      const chests = [...m].map(([chest, count]) => ({ chest, count })).sort((a, b) => a.count - b.count);
      add({ kind: 'dungeon_chest', output: id, count: chests[0].count, countMax: chests[chests.length - 1].count, where: `floor:${floor}`, chance: 1, perRun: true, chests });
    }
  }
  // Salvage (страница Salvaging): какие вещи разбираются на Essence и сколько дают; одна запись на вид Essence
  const sv = data.pages?.Salvaging;
  if (sv) {
    const body = String(sv).split(/=== Crafted Items ===/)[0];
    for (const tab of body.split(/\n\|-\|/).slice(1)) {
      const out = new Map();
      // часть вещей разбирается не у NPC, а на Draconic Altar или в меню Archie
      let place = null;
      for (const line of tab.split('\n')) {
        const pl = /^Items below can only be salvaged (?:on|in) (?:the )?(?:\[\[)?([^\]'{]+?)(?:\]\])?(?:'s menu)?\./.exec(line.replace(/\{\{NPCSprite\|([^}]+)\}\}/, '$1'));
        if (pl) { place = pl[1].trim(); continue; }
        const r = /^\|\s*\{\{Item\|([^|}]+)[^}]*\}\}\s*\|\|\s*\{\{Item\|([^|}]+ Essence)\|amount=(\d[\d,]*)/.exec(line);
        if (!r) continue;
        const ess = item(r[2], true), from = item(r[1].trim(), true);
        if (!ess || !from) continue;
        if (!out.has(ess)) out.set(ess, { inputs: [], places: new Set() });
        const g = out.get(ess);
        if (!g.inputs.some(i => i.id === from)) g.inputs.push({ id: from, count: 1, essence: num(r[3]) });
        g.places.add(place || 'npc');
      }
      for (const [id, g] of out) add({ kind: 'salvage', output: id, count: 1, inputs: g.inputs.sort((a, b) => b.essence - a.essence), places: [...g.places] });
    }
  }
  // события: дроп Diana (раскопки Griffin Burrow) — список SkyHanni передаётся как data.events.diana
  for (const raw of data.events?.diana || []) if (cards.has(raw)) add({ kind: 'event', output: raw, count: 1, where: 'event:diana' });
  // Spooky Festival: Green и Purple Candy падают с любых мобов во время события
  for (const raw of ['GREEN_CANDY', 'PURPLE_CANDY']) if (cards.has(raw)) add({ kind: 'event', output: raw, count: 1, where: 'event:spooky' });
  // Jacob's Farming Contest: медали и Jacob's Ticket
  for (const raw of ['JACOBS_TICKET', 'SKYBLOCK_BRONZE_MEDAL', 'SKYBLOCK_SILVER_MEDAL', 'SKYBLOCK_GOLD_MEDAL']) if (cards.has(raw)) add({ kind: 'event', output: raw, count: 1, where: 'event:jacob' });
  // редкие урожаи в Garden (SkyHanni ArmorDrops): Cropie — в Tater Armor, Squash — в Cropie, Fermento — в Squash.
  // SkyHanni зовёт сет по id (MELON), а в игре он Tater: имя — со шлема из базы (MELON_HELMET — Tater Helmet)
  const setName = armor => clean(cards.get(`${armor.toUpperCase()}_HELMET`)?.name || '').replace(/§./g, '').replace(/ Helmet$/, '') || armor;
  for (const [raw, armor, stage] of (data.specialCrops || [])) if (cards.has(raw)) add({ kind: 'found', output: raw, count: 1, where: 'garden', zone: `${setName(armor)} Armor`, req: [], stage });
  // мутации Greenhouse (страница Mutations): что должно расти рядом, на какой почве; вещи-соседи не тратятся
  const mt = data.pages?.Mutations;
  if (mt) for (const row of String(mt).split(/\n\|-\n/)) {
    const nm = /^\|\s*\[\[([^\]|]+)/m.exec(row.split('\n').slice(1).join('\n')) || /\n\|\s*\[\[([^\]|]+)/.exec(row);
    const cond = /Spreading Conditions:'''\s*([^\n]*)/.exec(row);
    if (!nm || !cond) continue;
    const output = item(nm[1].trim(), true);
    if (!output) continue;
    // число у соседа — клетки вокруг; большое растение (2x2, 3x3) закрывает несколько клеток сразу,
    // тогда вики в сноске пишет, сколько растений хватит: «can be achieved using {{Item|Snoozling|amount=2}}»
    const text = cond[1].replace(/<ref[^>]*\/>/g, '');
    const inputs = [];
    for (const part of text.split(/\s+\/\s+(?=\{\{Item|\d+x )/)) {
      const m = /\{\{Item\|([^|}]+)(?:\|amount=(\d+))?\}\}|(\d+)x \[\[([^\]|]+)/.exec(part);
      if (!m) continue;
      // «Melon» на странице мутаций — культура (Melon Slice), а не блок Builder's Melon
      const nm2 = (m[1] || m[4]).trim();
      const id = item(nm2 === 'Melon' ? 'Melon Slice' : nm2, true);
      const cells = +(m[2] || m[3]) || 1;
      const pl = /achieved using \{\{Item\|[^|}]+\|amount=(\d+)/.exec(part);
      if (id) inputs.push({ id, count: cells, ...(pl && +pl[1] !== cells ? { plants: +pl[1] } : {}) });
    }
    // «∞» в таблице вики (Magic Jellybean не увядает): число, которое в расчётах ведёт себя как бесконечность
    const FOREVER = 1e6;
    const surface = /Growth Surface:'''\s*\{\{Item\|([^|}]+)/.exec(row);
    // у части мутаций подходят два блока («Farmland, Dirt»): первый — основной, остальные — в surfaceAlt
    const surfLine = /Growth Surface:'''([^\n]*)/.exec(row);
    const surfAlt = surfLine ? [...surfLine[1].matchAll(/\{\{Item\|([^|}]+)/g)].map(x => x[1].trim()).slice(1) : [];
    const size = /Size:'''\s*(\d)x\d/.exec(row);
    // после редкости идут: вес (и шанс за цикл), запас мутаций до увядания, число стадий роста
    const tail = row.slice(row.search(/\{\{(?:Common|Uncommon|Rare|Epic|Legendary)\}\}/));
    const nums = [...tail.slice(0, tail.indexOf('Size:')).matchAll(/^\|(?: class="ct" \|)? *(\d+|∞|\{\{bc\}\}) *$/gm)].map(x => (x[1] === '{{bc}}' ? null : x[1] === '∞' ? FOREVER : +x[1]));
    const chance = /\{\{Chance\|([\d.]+)%/.exec(tail);
    const s = { kind: 'mutation', output, count: 1, where: 'garden', inputs, surface: surface ? surface[1].trim() : null, ...(surfAlt.length ? { surfaceAlt: surfAlt } : {}),
      ...(size && +size[1] > 1 ? { size: +size[1] } : {}), ...(nums.length >= 3 && nums[2] != null ? { stages: nums[2] } : {}),
      ...(nums.length >= 3 && nums[1] != null ? { spreads: nums[1] } : {}), ...(chance ? { chance: +chance[1] } : {}) };
    // эффекты на соседей и урожай при сборе (культуры и опыт Farming) — для расчёта прибыли Greenhouse
    const eff = /Effects:'''\s*([^\n]*)/.exec(row);
    const effects = eff ? [...eff[1].matchAll(/\{\{(Green|Red)\|([^}]+)\}\}/g)].map(x => ({ name: x[2].trim(), good: x[1] === 'Green' })) : [];
    if (effects.length) s.effects = effects;
    const dl = row.lastIndexOf('{{Item List|');
    const drops = [];
    if (dl > row.indexOf('Size:')) for (const d of row.slice(dl).matchAll(/\{\{Item\|([^|}]+)\|amount=(\d+)\}\}/g)) {
      const dn = d[1].trim();
      const id = item(dn === 'Melon' ? 'Melon Slice' : dn, true);
      if (id) drops.push({ id, count: +d[2] });
    }
    if (drops.length) s.drops = drops;
    const xp = /\{\{Skill XP\|(\d+) Farming/.exec(row.slice(Math.max(0, dl)));
    if (xp) s.xp = +xp[1];
    // особые условия (взорвать Turtlellini, все положительные эффекты) — текстом
    if (!inputs.length) s.condition = clean(text.replace(/\[\[(?:[^\]|]*\|)?([^\]]+)\]\]/g, '$1').replace(/\{\{[^|}]+\|([^}]+)\}\}/g, '$1'));
    add(s);
  }
  // рецепты верстака из вики (только действующие, без legacy): нужны там, где у NEU рецепта нет
  for (const row of data.crafting_recipes || []) {
    let j; try { j = JSON.parse(row.json); } catch { continue; }
    if (j.legacy) continue;
    const grid = ['A1', 'A2', 'A3', 'B1', 'B2', 'B3', 'C1', 'C2', 'C3'].map(k => j[k]).filter(Boolean);
    if (!grid.length || !j.Output) continue;
    // ячейка: «Enchanted Emerald, 9 ; Enchanted Emerald» — варианты через «;», берём первый
    const cellOf = c => String(c).split(';').map(x => x.trim()).find(Boolean) || '';
    const [oname, ocount] = cellOf(j.Output).split(/,\s*(?=\d+$)/);
    const output = item(oname, true);
    if (!output) continue;
    const inputs = new Map();
    let ok = true;
    for (const cell of grid) {
      const [nm, cnt] = cellOf(cell).split(/,\s*(?=\d+$)/);
      const id = item(nm, true);
      if (!id) { ok = false; break; }
      inputs.set(id, (inputs.get(id) || 0) + (+cnt || 1));
    }
    if (!ok) continue;
    // «[[Raw Porkchop#IX|…]]» — рецепт открывает тир коллекции
    const rq = /\[\[([^#\]|]+)#([IVXL]+)\|/.exec(String(j.requirement || ''));
    const col = rq && item(rq[1], true);
    add({ kind: 'craft', output, count: +ocount || 1, inputs: [...inputs].map(([id, count]) => ({ id, count })), ...(col ? { unlock: `collection:${col}:${toNum(rq[2])}` } : {}) });
  }
  // шарды (страницы шардов вики, раздел Obtaining): охота на моба, Huntrap, рыбалка, Fusion и прочие места
  const shardRow = new Map((data.shards || []).map(r => [clean(r.name).toLowerCase(), r]));
  // сколько шардов уходит в Fusion: Chameleon — 1, Reptile/Amphibian/Elemental — 2, остальные — 5
  const fuseCount = nm => /^chameleon/i.test(nm) ? 1 : /Reptile|Amphibian|Elemental/i.test([].concat(shardRow.get(nm.toLowerCase())?.families || []).join(' ')) ? 2 : 5;
  const mobByName = new Map([...mobs.values()].map(m => [String(m.name || '').toLowerCase(), m]));
  for (const [title, text] of Object.entries(data.shardPages || {})) {
    if (!text) continue;
    const output = item(title, true);
    if (!output) continue;
    const ob = (String(text).split(/==\s*Obtaining\s*==/)[1] || '').split(/\n==[^=]/)[0];
    for (const part of ob.split(/^===\s*/m).slice(1)) {
      const nl = part.indexOf('\n');
      const head = (nl < 0 ? part : part.slice(0, nl)).replace(/=+\s*$/, '').trim(), body = nl < 0 ? '' : part.slice(nl + 1);
      // эти способы уже приходят из таблиц вики (рецепты, дроп, сундуки) и магазинов
      if (/^(Crafting|Mob Drops|Dungeon Reward Chest|Floor Drops|Shop Purchase)$/.test(head)) continue;
      if (head === 'Fusion') {
        const pair = /First:\s*\{\{Item\|([^|}]+)\}\}\s*\n\*\s*Second:\s*\{\{Item\|([^|}]+)\}\}/.exec(body);
        const types = ['Special', 'Chameleon', 'ID'].filter(t => new RegExp(`${t} Fusion`).test(body)).map(t => t.toLowerCase());
        const inputs = pair ? [pair[1], pair[2]].map(n => ({ id: item(n.trim(), true), count: fuseCount(n.trim()) })).filter(i => i.id) : [];
        const cond = !pair && /First:/.test(body) ? prose(body.split('\n').filter(l => /First:|Second:/.test(l)).join('; ')) : null;
        add({ kind: 'fusion', output, count: types.includes('special') ? 2 : 1, inputs, where: 'foraging_2', zone: 'Fusion House', types, ...(cond ? { condition: cond } : {}) });
        continue;
      }
      const mob = /\{\{MobSprite\|([^|}]+)/.exec(body)?.[1]?.trim();
      const zn = /\{\{Zone\|([^|}]+)/i.exec(body)?.[1]?.trim();
      const method = head === 'Hunting' ? 'kill' : head === 'Huntraps' ? 'huntrap' : squash(head).toLowerCase();
      // имя вики, которое NEU пишет иначе (Wetwing — WETWING_SC «Wet Wing»): MOB_ALIAS, как у дропа
      const by = method === 'kill' && mob ? mobs.get(MOB_ALIAS[mob])?.id || mobByName.get(mob.toLowerCase())?.id : undefined;
      // только факты: моб, зона, шанс, нужная вещь (наживка, Huntrap) — без текста вики
      const ch = /\{\{Chance\|([\d.]+%)/.exec(body)?.[1];
      const need = [...body.matchAll(/\{\{Item\|([^|}]+)/g)].map(m => item(m[1].trim(), true)).filter(Boolean);
      const npc = /\{\{NPCSprite\|([^|}]+)/.exec(body)?.[1]?.trim();
      add({ kind: 'hunt', output, count: 1, method, ...(by ? { by } : {}), ...(mob ? { mob } : {}), ...(zn ? { zone: zn, where: zone(zn) } : {}), ...(npc ? { npc } : {}),
        ...(ch ? { chance: chanceOf(ch), chanceText: ch } : {}), ...(need.length ? { need: [...new Set(need)] } : {}) });
    }
  }
  // зелья: что варится на Brewing Stand и какой тир коллекции открывает рецепт (страница Potions/Brewable Potions)
  const bp = data.pages?.['Potions/Brewable Potions'];
  if (bp) for (const row of String(bp).split('{{PotionPageRow').slice(1)) {
    const nm = /\|name=\s*([^\n|]+)/.exec(row)?.[1]?.trim();
    if (!nm) continue;
    const un = /\{\{CollectionLink\|([^|}]+?)\s*(?:\|([IVXL]+)|\s([IVXL]+))\}\}/.exec(row);
    const col = un && item(un[1].trim(), true);
    for (let lv = 1; lv <= 10; lv++) {
      const id = names.all(`${nm} ${ROMAN[lv]} Potion`)?.[0];
      if (id) add({ kind: 'brew', output: id, count: 1, inputs: [], where: 'brewing_stand', ...(col ? { unlock: `collection:${col}:${toNum(un[2] || un[3])}` } : {}) });
    }
  }
  return { sources, unresolved: [...new Set(unresolved)], islandReqs };
}
