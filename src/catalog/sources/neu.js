// Разбор базы NEU (уже загруженной ядром, src/neu.js) в поля карточек, источники и служебные узлы (мобы, NPC).
// Чистые функции: на входе Map id → предмет NEU в том виде, как его разбирает src/neu.js (parseItem).
import { itemStats } from '../../calc/stats.js';

const SLOTS = ['A1', 'A2', 'A3', 'B1', 'B2', 'B3', 'C1', 'C2', 'C3'];
const strip = s => String(s || '').replace(/§./g, '').trim();

/** "ENCHANTED_DIAMOND:32" → { id, count } */
export function parseCount(s) {
  const str = String(s || '');
  const i = str.lastIndexOf(':');
  if (i <= 0) return { id: str, count: 1 };
  const n = Number(str.slice(i + 1));
  return Number.isFinite(n) ? { id: str.slice(0, i), count: n } : { id: str, count: 1 };
}

/** «5%», «0.00004%», «1/100» → доля 0..1 (или null) */
export function chanceOf(s) {
  const t = String(s ?? '').replace(',', '.').trim();
  let m = /^([\d.]+)\s*%$/.exec(t);
  if (m) return Number(m[1]) / 100;
  m = /^1\s*\/\s*([\d.]+)$/.exec(t);
  if (m) return 1 / Number(m[1]);
  return null;
}

/** Служебная запись NEU, а не вещь: моб (есть дроп) или NPC */
export const isNpc = it => /_NPC$/.test(it.id);
export const isMob = it => !isNpc(it) && (it.recipes || []).some(r => r.type === 'drops') && /(_SC|_MONSTER|_BOSS|_MINIBOSS|_ANIMAL|_MOB|_CREATURE|_GIFTS)$|^SKYBLOCK_CORPSE_/.test(it.id);
export const isPseudo = it => isNpc(it) || isMob(it);

/** Поля карточки из NEU (то, чего может не быть у Hypixel) */
export function fromNeu(it) {
  const c = {};
  if (it.name) c.name = strip(it.name);
  if (it.rarity) c.rarity = it.rarity;
  // Тип — из последней строки лора («LEGENDARY SWORD»), только если там действительно редкость, иначе это обрывок описания
  if (it.rarity && it.type && /^[A-Z][A-Z _-]{1,30}$/.test(it.type)) c.type = it.type;
  const st = itemStats(it.lore || []).world;
  if (Object.keys(st).length) c.stats = st;
  const wiki = (it.info || []).find(u => /^https?:/.test(u));
  if (wiki) c.wiki = wiki;
  if (it.crafttext) c.craftReqText = strip(it.crafttext);
  if (it.slayer_req) c.slayerReq = it.slayer_req;
  const ability = [];
  for (const raw of it.lore || []) {
    const l = strip(raw);
    let m = /^(?:Item )?Ability: (.+?)\s+(RIGHT CLICK|LEFT CLICK|SNEAK|RIGHT CLICK TWICE|SNEAK RIGHT CLICK|HOLD RIGHT CLICK)?$/.exec(l);
    if (m) { ability.push({ name: m[1].trim(), trigger: m[2] || null }); continue; }
    const a = ability[ability.length - 1];
    if (!a) continue;
    if ((m = /^Mana Cost: ([\d,]+)/.exec(l))) a.manaCost = Number(m[1].replace(/,/g, ''));
    else if ((m = /^Cooldown: ([\d.]+)s/.exec(l))) a.cooldown = Number(m[1]);
    else if ((m = /^Soulflow Cost: ([\d,]+)/.exec(l))) a.soulflow = Number(m[1].replace(/,/g, ''));
  }
  if (ability.length) c.abilities = ability;
  const set = (it.lore || []).map(strip).find(l => /^Full Set Bonus: /.test(l));
  if (set) c.setBonus = set.replace(/^Full Set Bonus: /, '').replace(/\s+\(\d\/\d\)$/, '');
  return c;
}

/**
 * Все источники и служебные узлы из базы NEU.
 * @param {Map<string, object>} items
 * @returns {{ sources: object[], mobs: Map<string, object>, npcs: Map<string, object> }}
 */
export function neuSources(items) {
  const sources = [], mobs = new Map(), npcs = new Map();
  const add = s => { s.from = 'neu'; sources.push(s); };
  const grid = r => {
    const cnt = new Map();
    for (const k of SLOTS) if (r[k]) { const c = parseCount(r[k]); cnt.set(c.id, (cnt.get(c.id) || 0) + c.count); }
    return [...cnt].map(([id, count]) => ({ id, count }));
  };
  for (const it of items.values()) {
    if (isNpc(it)) npcs.set(it.id, { id: it.id, name: strip(it.name), island: it.island || null, x: it.x, y: it.y, z: it.z });
    const crafts = [];
    if (it.recipe) crafts.push(it.recipe);
    const seen = new Set();
    for (const r of it.recipes || []) {
      if (r.type === 'crafting') crafts.push(r);
      else if (r.type === 'forge') add({ kind: 'forge', output: r.overrideOutputId || it.id, count: r.count || 1, inputs: (r.inputs || []).map(parseCount), duration: r.duration || 0 });
      else if (r.type === 'npc_shop') {
        const res = parseCount(r.result);
        const cost = (r.cost || []).map(parseCount);
        add({ kind: 'npc_shop', output: res.id, count: res.count || 1, by: it.id, inputs: cost.filter(x => x.id !== 'SKYBLOCK_COIN'), coins: cost.find(x => x.id === 'SKYBLOCK_COIN')?.count || 0 });
      } else if (r.type === 'trade') {
        const res = parseCount(r.result);
        add({ kind: 'trade', output: res.id, count: res.count || 1, by: isNpc(it) ? it.id : null, inputs: [parseCount(r.cost)] });
      } else if (r.type === 'katgrade') {
        add({ kind: 'kat', output: r.output, count: 1, inputs: [parseCount(r.input), ...(r.items || []).map(parseCount)], coins: r.coins || 0, duration: r.time || 0 });
      } else if (r.type === 'drops') {
        const mob = { id: it.id, name: strip(r.name) || strip(it.name), level: r.level || null, coins: r.coins || 0, xp: r.xp || 0, combatXp: r.combat_xp || 0, fishingXp: r.fishing_xp || 0, extra: (r.extra || []).map(strip), panorama: r.panorama || null };
        if (!mobs.has(it.id)) mobs.set(it.id, mob);
        for (const d of [...(r.drops || []), ...(r.drops || []).flatMap(x => x.alternatives || [])]) {
          const p = parseCount(d.id);
          add({ kind: 'drop', output: p.id, count: p.count || 1, by: it.id, chance: chanceOf(d.chance), chanceText: d.chance || null, extra: (d.extra || []).map(strip) });
        }
      }
    }
    for (const r of crafts) {
      const out = r.overrideOutputId || it.id;
      const inputs = grid(r);
      const key = out + JSON.stringify(inputs);
      if (!inputs.length || seen.has(key)) continue;
      seen.add(key);
      add({ kind: 'craft', output: out, count: r.count || 1, inputs, req: out === it.id && it.crafttext ? strip(it.crafttext) : undefined });
    }
  }
  return { sources, mobs, npcs };
}
