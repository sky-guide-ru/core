// Разбор базы NEU (уже загруженной ядром, src/neu.js) в поля карточек, источники и служебные узлы (мобы, NPC).
// Чистые функции: на входе Map id → предмет NEU в том виде, как его разбирает src/neu.js (parseItem).
import { itemStats } from '../../calc/stats.js';
import { wikiDropAmount, dropAmount } from '../drop-counts.js';
import { SERVICE_LINE, SOULBOUND_MARK } from '../watch-diff.js';
import { toolEnchant } from '../tool-enchants.js';
import { dropRemoved, isRepair } from '../neu-fixes.js';
import { recipeText } from '../../items-ru/lib/glossary.js';

// строка редкости внизу лора: «MYTHIC», «LEGENDARY DUNGEON SWORD» — вся строка заглавными; «MYTHIC rarity.» — это текст описания
const RARITY_FOOTER = /^(?:VERY SPECIAL|COMMON|UNCOMMON|RARE|EPIC|LEGENDARY|MYTHIC|DIVINE|ULTIMATE|SPECIAL|ADMIN)(?: [A-Z][A-Z0-9 _-]*)?$/;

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

/** Боссы этажей Catacombs (их «дроп» в NEU — лут сундуков награды) → номер этажа */
export const BOSS_FLOOR = { BONZO_BOSS: 1, SCARF_BOSS: 2, PROFESSOR_BOSS: 3, THORN_BOSS: 4, LIVID_BOSS: 5, SADAN_BOSS: 6, NECRON_BOSS: 7 };
// Сундук, если NEU его не назвал ни у одной вещи этажа (у Necron пометок «Found in» нет): ценный лут F5–F7 — в Bedrock Chest
export const CHEST_FALLBACK = { 1: 'Obsidian Chest', 2: 'Obsidian Chest', 3: 'Obsidian Chest', 4: 'Obsidian Chest', 5: 'Bedrock Chest', 6: 'Bedrock Chest', 7: 'Bedrock Chest' };

/** Пометки NEU у лута сундука: «Found in: Bedrock Chest», «Chest Price: 25,000,000 coins» → { chest, cost } или null */
export function chestNote(extra = []) {
  let chest = null, cost = null, seen = false;
  for (const raw of extra || []) {
    const l = strip(raw);
    let m = /^Found in:\s*(.+)$/i.exec(l); if (m) { chest = m[1].trim(); seen = true; }
    m = /^Chest Price:\s*([\d,]+)/i.exec(l); if (m) { cost = Number(m[1].replace(/,/g, '')); seen = true; }
  }
  return seen ? { chest, cost } : null;
}

/** Служебная запись NEU, а не вещь: моб (есть дроп) или NPC */
export const isNpc = it => /_NPC$/.test(it.id);
export const isMob = it => !isNpc(it) && (it.recipes || []).some(r => r.type === 'drops') && /(_SC|_MONSTER|_BOSS|_MINIBOSS|_ANIMAL|_MOB|_CREATURE|_GIFTS)$|^SKYBLOCK_CORPSE_/.test(it.id);
export const isPseudo = it => isNpc(it) || isMob(it);

// Слова, которыми лор заканчивает строку способности: «Ability: Dragon Rage RIGHT CLICK»
const TRIGGER_WORDS = new Set(['RIGHT', 'LEFT', 'MIDDLE', 'CLICK', 'SNEAK', 'HOLD', 'DOUBLE', 'TAP', 'JUMP', 'ON', 'SHOOT', 'DIG', 'SMASH', 'HEAD', 'TWICE', 'HIT']);
const num = t => { const m = /^([\d,.]+)\s*([kKmM])?$/.exec(String(t).trim()); return m ? Number(m[1].replace(/,/g, '')) * ({ k: 1e3, m: 1e6 }[String(m[2] || '').toLowerCase()] || 1) : null; };

/**
 * Способности из лора: «Ability: Dragon Rage RIGHT CLICK», описание, Mana Cost, Cooldown.
 * name, trigger (как в игре, null — пассивная), button (right|left|middle|sneak|jump|shoot|dig|passive),
 * text — строки описания, damage — базовый урон из описания, manaCost (или manaPct), cooldown (с), soulflow.
 */
export function abilitiesFromLore(lore = []) {
  const out = [];
  let a = null;
  for (const raw of lore) {
    const l = strip(raw).trim();
    // бонусы набора и пассивки — те же блоки, но без кнопки
    const b = /^(Full Set Bonus|Piece Bonus|Tiered Bonus|Passive|Spirit Ability|Shortbow|Extra Bonus): ?(.*)$/.exec(l);
    if (b) {
      const kind = { 'Full Set Bonus': 'full_set', 'Piece Bonus': 'piece', 'Tiered Bonus': 'tiered', Passive: 'passive', 'Spirit Ability': 'spirit', Shortbow: 'shortbow', 'Extra Bonus': 'extra' }[b[1]];
      const nm = b[2].replace(/\s*\(\d\/\d\)$/, '').trim();
      a = { kind, name: kind === 'shortbow' ? 'Shortbow' : nm || b[1], trigger: null, button: 'passive', text: kind === 'shortbow' && nm ? [nm] : [] };
      out.push(a);
      continue;
    }
    const h = /^(?:Item )?Ability: (.+)$/.exec(l);
    if (h) {
      const words = h[1].trim().split(/\s+/);
      let k = words.length;
      while (k > 1 && TRIGGER_WORDS.has(words[k - 1])) k--;
      const trigger = k < words.length ? words.slice(k).join(' ') : null;
      const button = !trigger ? 'passive' : /MIDDLE/.test(trigger) ? 'middle' : /RIGHT/.test(trigger) ? 'right' : /LEFT/.test(trigger) ? 'left'
        : /SNEAK/.test(trigger) ? 'sneak' : /JUMP/.test(trigger) ? 'jump' : /SHOOT/.test(trigger) ? 'shoot' : /DIG/.test(trigger) ? 'dig' : 'other';
      a = { kind: 'ability', name: words.slice(0, k).join(' '), trigger, button, text: [] };
      out.push(a);
      continue;
    }
    if (!a) continue;
    if (!l) { if (a.text.length || a.manaCost != null || a.cooldown != null) a = null; continue; }
    let m;
    if ((m = /^Mana Cost: ([\d,.]+)(%)?/.exec(l))) { if (m[2]) a.manaPct = Number(m[1]); else a.manaCost = Number(m[1].replace(/,/g, '')); }
    else if ((m = /^Cooldown: ([\d.]+)s/.exec(l))) a.cooldown = Number(m[1]);
    else if ((m = /^Soulflow Cost: ([\d,]+)/.exec(l))) a.soulflow = Number(m[1].replace(/,/g, ''));
    else if (/^(This item can be reforged|Gemstones?:|❣|Requires )/.test(l) || RARITY_FOOTER.test(l)) a = null;
    else a.text.push(l);
  }
  for (const x of out) {
    const t = tidy(x.text.join(' '));
    if (t) x.desc = t;
    delete x.text;
    // «take 12,000 damage», «dealing 100,000 damage», «deals 15k damage»
    const d = /(?:deal(?:s|ing)?|take|takes|inflict(?:s|ing)?|for)\s+(?:up to\s+)?([\d,.]+\s*[kKmM]?)\s+(?:\w+\s+)?damage/i.exec(t);
    if (d && num(d[1]) >= 1) x.damage = num(d[1]);
  }
  return out;
}

// «* Soulbound *» — флаг вещи (c.soulbound в neuCard), а не описание. Пропускаем строкой, а не абзацем: в одном абзаце
// с ней бывает текст — «* Soulbound * Works while in Accessory Bag!» у Survivor Cube
const SOULBOUND_LINE = new RegExp(`^${SOULBOUND_MARK.source}$`);
const STAT_SKIP = /^(Gear Score|Gemstones?|Teleport|Island|Mob Types|Specialty|Fuel Tank|Drill Engine|Upgrade Module|Tier|Counter|Duration)$/;
/**
 * Верхний блок лора: статы («Shot Cooldown: 0.5s», «Hunting Fortune: +5») и строки-эффекты описания
 * («Deals +50% damage to Wither mobs.») — до первой способности, бонуса набора или строки про reforge.
 */
export function loreBlocks(lore = []) {
  const stats = {}, effects = [];
  let para = [];
  const flush = () => { if (para.length) { const t = tidy(para.join(' ')); if (t && !NOT_EFFECT(t)) effects.push(t); } para = []; };
  for (const raw of lore) {
    const l = strip(raw).trim();
    if (!l) { flush(); continue; }
    if (SOULBOUND_LINE.test(l)) continue;
    // требование сразу после статов — ещё не конец блока: у стрел за «❣ Requires Combat Skill 25.» идёт «Stats added when shot!» (NEU 24.12)
    if (/^(❣|☠|Requires )/.test(l) && !effects.length && !para.length) continue;
    if (/^((?:Item )?Ability|Full Set Bonus|Piece Bonus|Tiered Bonus|Passive|Spirit Ability|Shortbow|Extra Bonus):|^(This item can be reforged|❣|☠|Requires |Right-click to use your class ability)/.test(l) || RARITY_FOOTER.test(l)) {
      if (effects.length || para.length || Object.keys(stats).length) break; else continue;
    }
    const m = /^([A-Z][A-Za-z' ]{1,30}): ([+-]?[\d,]+(?:\.\d+)?)(%|s)?(?:\s|$)/.exec(l);
    if (m && !STAT_SKIP.test(m[1]) && !effects.length && !para.length) { const k = m[1].trim().toLowerCase().replace(/[^a-z]+/g, '_'); if (stats[k] == null) stats[k] = Number(m[2].replace(/,/g, '')); continue; }
    if (/^Gemstones?:|^Gear Score:/.test(l)) continue;
    para.push(l);
  }
  flush();
  return { stats, effects };
}
const STAT_ALIAS = { speed: 'walk_speed', crit_chance: 'critical_chance', crit_damage: 'critical_damage', health_regen: 'health_regeneration', trophy_chance: 'trophy_fish_chance', ability_damage: 'ability_damage_percent', bonus_attack_speed: 'attack_speed' };
// не описание: служебные подсказки лора («Right-click to equip!», «Click to view recipes!») и пометки
const NOT_EFFECT = t => /^(Collection Item|Brewing Ingredient)$/.test(t) || SERVICE_LINE.test(t);
// значки статов в лоре — символы из личной области Unicode (U+E000…): убираем, иначе «from  Animal mobs».
// U+E068 — значок Fragged-версии вещи (STARRED_*, вики: Template:Fragged): «Reaper Mask and \uE068 Reaper Mask» — две разные
// вещи, поэтому значок становится словом, иначе выходит «Reaper Mask and Reaper Mask»
const tidy = t => t.replace(/\uE068\s*/g, 'Fragged ').replace(/[\uE000-\uF8FF]/g, '').replace(/\s+/g, ' ').replace(/\s+([.,!?%])/g, '$1').trim();

/** Поля карточки из NEU (то, чего может не быть у Hypixel) */
export function fromNeu(it) {
  const c = {};
  if (it.name) c.name = strip(it.name).replace(/^\[Lvl \{LVL\}\]\s*/, '');
  if (/^\[Lvl \{LVL\}\]/.test(strip(it.name))) c.isPet = true;
  // книга чар: в названии NEU просто «Enchanted Book», настоящее имя — первая строка лора вида «Sharpness VII»
  if (c.name === 'Enchanted Book' && /;\d+$/.test(it.id)) {
    const t = (it.lore || []).map(strip).find(l => /^[A-Z][A-Za-z' -]+ [IVX]+$/.test(l));
    if (t) c.name = t;
  }
  if (it.rarity) c.rarity = it.rarity;
  // Тип — из последней строки лора («LEGENDARY SWORD»), только если там действительно редкость, иначе это обрывок описания
  if (it.rarity && it.type && /^[A-Z][A-Z _-]{1,30}$/.test(it.type)) c.type = it.type;
  const lb = loreBlocks(it.lore || []);
  // имена статов — как у Hypixel (critical_damage, walk_speed…), чтобы статы из двух источников складывались
  const st = Object.fromEntries(Object.entries({ ...lb.stats, ...itemStats(it.lore || []).world }).map(([k, v]) => [STAT_ALIAS[k] || k, v]));
  if (Object.keys(st).length) c.stats = st;
  if (lb.effects.length) c.effects = lb.effects;
  const wiki = (it.info || []).find(u => /^https?:/.test(u));
  if (wiki) c.wiki = wiki;
  if (it.crafttext) c.craftReqText = strip(it.crafttext);
  if (it.slayer_req) c.slayerReq = it.slayer_req;
  const ability = abilitiesFromLore(it.lore || []);
  if (ability.length) c.abilities = ability;
  const lines = (it.lore || []).map(strip);
  if (lines.includes('* Co-op Soulbound *')) c.soulbound = 'COOP'; else if (lines.includes('* Soulbound *')) c.soulbound = 'SOLO';
  // «Requires Ender Slayer VI!» — требование слеера, которого нет в данных Hypixel
  const sl = lines.map(l => /^Requires (\w+) Slayer ([IVX]+)!?$/.exec(l)).find(Boolean);
  const SLAYER = { zombie: 'zombie', revenant: 'zombie', spider: 'spider', tarantula: 'spider', wolf: 'wolf', sven: 'wolf', ender: 'enderman', enderman: 'enderman', voidgloom: 'enderman', blaze: 'blaze', inferno: 'blaze', vampire: 'vampire', riftstalker: 'vampire' };
  if (sl && SLAYER[sl[1].toLowerCase()]) c.requires = [{ type: 'slayer', node: `slayer:${SLAYER[sl[1].toLowerCase()]}:${roman(sl[2])}`, text: `${sl[1]} Slayer ${roman(sl[2])}` }];
  const set = lines.find(l => /^Full Set Bonus: /.test(l));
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
      else if (r.type === 'forge') {
        const all = (r.inputs || []).map(parseCount);
        add({ kind: 'forge', output: r.overrideOutputId || it.id, count: r.count || 1, inputs: all.filter(x => x.id !== 'SKYBLOCK_COIN'), coins: all.find(x => x.id === 'SKYBLOCK_COIN')?.count || 0, coinsAt: all.findIndex(x => x.id === 'SKYBLOCK_COIN'), duration: r.duration || 0, req: it.crafttext ? strip(it.crafttext) : undefined });
      }
      else if (r.type === 'npc_shop') {
        const res = parseCount(r.result);
        const cost = (r.cost || []).map(parseCount);
        add({ kind: 'npc_shop', output: res.id, count: res.count || 1, by: it.id, inputs: cost.filter(x => x.id !== 'SKYBLOCK_COIN'), coins: cost.find(x => x.id === 'SKYBLOCK_COIN')?.count || 0, coinsAt: cost.findIndex(x => x.id === 'SKYBLOCK_COIN') });
      } else if (r.type === 'trade') {
        const res = parseCount(r.result);
        // обмен без NPC — жители (Villagers) на острове режима Stranded: в других режимах их нет (вики Stranded#Villager Trades)
        add({ kind: 'trade', output: res.id, count: res.count || 1, by: isNpc(it) ? it.id : undefined, inputs: [parseCount(r.cost)], ...(isNpc(it) ? {} : { modes: ['island'] }) });
      } else if (r.type === 'katgrade') {
        add({ kind: 'kat', output: r.output, count: 1, inputs: [parseCount(r.input), ...(r.items || []).map(parseCount)], coins: r.coins || 0, duration: r.time || 0 });
      } else if (r.type === 'drops') {
        // имя из рецепта дропа бывает с опечаткой цветового кода («§cfutcracker»): тогда берём имя самой карточки
        const rn = strip(r.name);
        const mob = { id: it.id, name: (rn && !/^[a-z]/.test(rn) ? rn : strip(it.name).replace(/\s*\([^)]*\)\s*$/, '')) || rn, level: r.level || null, coins: r.coins || 0, xp: r.xp || 0, combatXp: r.combat_xp || 0, fishingXp: r.fishing_xp || 0, extra: (r.extra || []).map(strip), panorama: r.panorama || null };
        if (!mobs.has(it.id)) mobs.set(it.id, mob);
        const all = [...(r.drops || []), ...(r.drops || []).flatMap(x => x.alternatives || [])];
        // босс этажа Catacombs: NEU пишет лут сундуков награды как «дроп» босса — это сундук этажа, а не убийство
        const floor = BOSS_FLOOR[it.id];
        const chests = floor ? all.map(d => chestNote(d.extra)) : [];
        // сундук без пометки — тот, что назван у большинства вещей этого босса
        const cnt = new Map();
        for (const c of chests) if (c?.chest) cnt.set(c.chest, (cnt.get(c.chest) || 0) + 1);
        const usual = [...cnt].sort((a, b) => b[1] - a[1])[0]?.[0] || null;
        all.forEach((d, i) => {
          const p = parseCount(d.id);
          const ch = chests[i];
          if (ch) add({ kind: 'dungeon_chest', output: p.id, count: p.count || 1, by: it.id, where: `floor:${/Master Mode/i.test(strip(r.name)) ? 'M' : 'F'}${floor}`, chest: ch.chest || usual || CHEST_FALLBACK[floor], coins: ch.cost, chance: chanceOf(d.chance), chanceText: d.chance || null, from: 'neu' });
          else add({ kind: 'drop', output: p.id, count: p.count || 1, by: it.id, chance: chanceOf(d.chance), chanceText: d.chance || null, extra: (d.extra || []).map(strip), level: r.level || null, mobName: rn || null, amount: dropAmount(d) || wikiDropAmount(it, items.get(p.id)?.name) });
        });
      }
    }
    // починка — после обычного рецепта: первый рецепт вещи везде и называют
    const repair = r => isRepair(r.overrideOutputId || it.id, grid(r));
    for (const r of [...crafts.filter(r => !repair(r)), ...crafts.filter(repair)]) {
      const out = r.overrideOutputId || it.id;
      const inputs = grid(r);
      const key = out + JSON.stringify(inputs);
      if (!inputs.length || seen.has(key)) continue;
      seen.add(key);
      // slots — положение ингредиентов в сетке 3×3 (по нему рисуется верстак), slayerReq — слеер, нужный для рецепта: у части вещей он записан
      // только этим полем, а этап и «по силам ли» читают req
      const slots = Object.fromEntries(SLOTS.filter(k => k in r).map(k => [k, r[k]]));
      add({ kind: 'craft', output: out, count: r.count || 1, inputs, slots, req: (out === it.id && recipeText(it)) || undefined, ...(out === it.id && it.slayer_req ? { slayerReq: it.slayer_req } : {}) });
    }
  }
  sources.push(...bookSources(items));
  return { sources, mobs, npcs };
}

const ROMAN = { I: 1, V: 5, X: 10 };
/** «VII» → 7 */
export function roman(s) {
  let n = 0;
  const t = String(s || '').toUpperCase();
  for (let i = 0; i < t.length; i++) { const v = ROMAN[t[i]] || 0, nx = ROMAN[t[i + 1]] || 0; n += v < nx ? -v : v; }
  return n;
}
/** «I-V» / «VII» → [от, до] */
const range = s => { const [a, b] = String(s).split(/\s*-\s*/); return [roman(a), roman(b || a)]; };
/** Рынок — это не способ получения (в Ironman его нет), цена берётся отдельно */
const MARKET = /^(Bazaar|Auction House)$/i;

/**
 * Способ получения прямо в лоре вещи: Dark Auction (Midas' Sword), дроп во время Year of the Witch («Drops sometimes from Animal mobs»).
 * @returns {object[]} источники kind 'event'
 */
export function loreEventSources(items) {
  const out = [];
  for (const it of items.values()) {
    if (isPseudo(it)) continue;
    const t = tidy((it.lore || []).map(strip).join(' '));
    if (/\bat the Dark Auction\b/.test(t)) out.push({ kind: 'event', output: it.id, count: 1, where: 'event:dark_auction', from: 'neu' });
    const w = /Drops? sometimes from (\w+) mobs during the Year of the Witch/.exec(t);
    if (w) out.push({ kind: 'event', output: it.id, count: 1, where: 'event:witch', condition: `${w[1]} mobs`, from: 'neu' });
  }
  return out;
}

/**
 * Книги чар: список «Sources» в лоре NEU (с уровнями: «Enchantment Table (I-V)») и объединение двух одинаковых книг на Anvil.
 * @returns {object[]} источники kind 'lore' (текст места) и 'anvil'
 */
export function bookSources(items) {
  const out = [];
  for (const it of items.values()) {
    const m = /^([A-Z0-9_]+);(\d+)$/.exec(it.id);
    if (!m || /_RUNE$|^POTION_|^ATTRIBUTE_SHARD_/.test(m[1])) continue;
    const lore = (it.lore || []).map(strip);
    if (!lore.some(l => /^(Applied To|Combinable in Anvil)/.test(l))) continue;
    const lvl = +m[2];
    const k = lore.findIndex(l => /^Sources?:$/.test(l));
    let tableMax = 0;   // до какого уровня даёт стол зачарований: на Anvil две книги этого уровня не дают следующую
    if (k >= 0) {
      for (let i = k + 1; i < lore.length; i++) {
        const l = lore[i];
        if (!l || /^[A-Z][A-Za-z ]+:$/.test(l)) break;
        let where = null, lv = null, r;
        if ((r = /^-\s*(.+?)\s*\(([IVX]+(?:\s*-\s*[IVX]+)?)\)$/.exec(l))) { where = r[1]; lv = range(r[2]); }
        else if ((r = /^([IVX]+(?:\s*-\s*[IVX]+)?):\s*(.+?),?$/.exec(l))) { where = r[2]; lv = range(r[1]); }
        else if ((r = /^-?\s*([^()]+?),?$/.exec(l)) && !/^Applied/.test(l)) { where = r[1]; lv = null; }
        if (where && /^Enchantment Table$/i.test(where) && lv) tableMax = Math.max(tableMax, lv[1]);
        if (!where || MARKET.test(where)) continue;
        if (lv && (lvl < lv[0] || lvl > lv[1])) continue;
        if (dropRemoved(it.id, `lore:${where}`)) continue; // текст книги отстал от игры
        out.push({ kind: 'lore', output: it.id, count: 1, where, from: 'neu' });
      }
    }
    const prev = `${m[1]};${lvl - 1}`;
    // Факты справочника (tool/gear-enchant-facts): выше combineMax книги на Anvil не объединяются, а уровень-Endcap
    // даёт свой предмет (вики Charm: книги до V, VI — Chain of the End Times; Sharpness VII — только готовой книгой)
    const fact = toolEnchant(m[1].toLowerCase());
    const noAnvil = (fact?.combineMax != null && lvl > fact.combineMax) || (fact?.endcaps || []).some(e => e.level === lvl);
    if (lvl > 1 && !noAnvil && items.has(prev) && (lvl <= tableMax || lvl - 1 > tableMax)) out.push({ kind: 'anvil', output: it.id, count: 1, inputs: [{ id: prev, count: 2 }], from: 'neu' });
  }
  return out;
}
