// Кликабельные предметы в ответах советчика. Модель пишет [[ID|Название]]; здесь проверяем каждую ссылку по базе
// предметов: неизвестный ID пробуем найти по названию, не нашли — оставляем просто жирное название.
// Модель часто забывает про [[…]], поэтому названия предметов в обычном тексте тоже ищем сами по базе NEU:
// с апострофами и точками (L.A.S.R.'s Eye), скобками (Necron's Blade (Unrefined)), множественным числом,
// после «8×». Сайт рисует [[ID|Название]] кнопкой, которая открывает карточку предмета.
import { STOP } from '../../guides/refs.js';

const LINK = /\[\[([^\]|\n]{1,80})(?:\|([^\]\n]{1,80}))?\]\]/g;
const BOLD = /\*\*([^*\n]{2,60})\*\*/g;
const strip = s => String(s || '').replace(/§./g, '').trim();
const norm = s => strip(s).replace(/[’`]/g, '\'').replace(/\s+/g, ' ').toLowerCase();
// Мобы, боссы и NPC в базе NEU — тоже «предметы» (их головы): «Shadow Assassin (MINIBOSS)», «Barbarian Duke X (Rift NPC)». Это не карточка предмета
const ENTITY = /\(((Rift|Event|Retired|Disgraced Special) )?(NPC|Monster|Sea Creature|Boss|Miniboss|Creature|Mayor|Animal)\)$/i;
const ENTITY_ID = /_(NPC|MONSTER|SC|MINIBOSS|BOSS)$/;
export const isEntity = (id, name) => ENTITY_ID.test(String(id || '')) || ENTITY.test(strip(name));
// Слова, которые в ответе почти всегда значат не предмет («Hot» Kuudra, «Combat», «Rift», сундук данжа — не Chest)
const EXTRA_STOP = new Set(['Hot', 'Rift', 'Garden', 'Dungeon', 'Master', 'Slayer', 'Kuudra', 'Catacombs', 'Bazaar', 'Auction', 'Power', 'Essence', 'Recipe', 'Reforge', 'Booster Cookie Menu', 'Mage', 'Archer', 'Tank', 'Healer', 'Berserk', 'Chest']);
const PET = /^\[Lvl \{LVL\}\]\s*/;
const PIECE = / (helmet|chestplate|leggings|boots)$/;

/** Индекс названий: норм. название → { id, name, words }. Строится один раз на базу NEU. */
const indexCache = new WeakMap();
export function nameIndex(items) {
  if (!items) return null;
  if (indexCache.has(items)) return indexCache.get(items);
  const byName = new Map();
  const better = (a, b) => {
    // одно название у нескольких id: обычный предмет лучше звёздного/варианта, питомец — высшей редкости
    const score = x => (x.id.includes(';') ? 10 - Number(x.id.split(';')[1] || 0) : 0) + (/^STARRED_|_SKIN|^PET_SKIN/.test(x.id) ? 50 : 0) + x.id.length / 100;
    return score(a) < score(b) ? a : b;
  };
  const put = (name, id, alias = false) => {
    const n = norm(name);
    if (n.length < 3) return;
    const cur = byName.get(n);
    if (cur && (alias ? !cur.alias : false)) return; // псевдоним не перебивает настоящее название
    const v = { id, name: strip(name), alias, single: !/[\s'.\-]/.test(strip(name)) };
    byName.set(n, cur && cur.alias === alias ? better(cur, v) : v);
  };
  for (const [id, it] of items) {
    let name = strip(it?.name);
    if (!name || isEntity(id, name) || /^Enchanted Book$|Skin$|^\d+$/.test(name) || id.startsWith('PET_SKIN')) continue;
    const pet = /^\[Lvl \{LVL\}\]\s*(.+)$/.exec(name);
    if (pet) name = pet[1];
    else if (name.startsWith('[')) continue;
    // питомец из одного слова (Blaze, Wolf, Spider) в тексте почти всегда моб или Slayer, а не питомец
    if (pet && !/\s/.test(name)) continue;
    if (STOP.has(name) || EXTRA_STOP.has(name)) continue;
    put(name, id);
    // «Necron's Blade (Unrefined)» → и «Necron's Blade», если так не называется другой предмет
    const base = /^(.*\S)\s*\([^)]*\)$/.exec(name)?.[1];
    if (base && !STOP.has(base)) put(base, id, true);
    // сет: «Necron's Chestplate» → «Necron's Armor» ведёт на нагрудник (как в гайдах)
    if (/_CHESTPLATE$/.test(id) && / Chestplate$/.test(name)) put(name.replace(/ Chestplate$/, ' Armor'), id, true);
  }
  for (const [n, v] of byName) if (v.single && (v.name.length < 4 || !/^[A-Z]/.test(v.name))) byName.delete(n);
  // Поиск без огромного регулярного выражения: кандидаты по первому слову, длинные названия первыми
  const byFirst = new Map();
  for (const [n, v] of byName) {
    const k = FIRST.exec(n)?.[0];
    if (!k) continue;
    if (!byFirst.has(k)) byFirst.set(k, []);
    byFirst.get(k).push({ n, v });
  }
  for (const list of byFirst.values()) list.sort((a, b) => b.n.length - a.n.length);
  const idx = { byName, byFirst };
  indexCache.set(items, idx);
  return idx;
}

const FIRST = /^[\p{L}\p{N}]+/u;
const WORDCH = /[\p{L}\p{N}_]/u;
// Нижний регистр и прямой апостроф без изменения длины строки (позиции совпадают с исходным текстом)
const lowerSame = s => Array.from(s, c => { const l = c === '’' || c === '`' ? '\'' : c.toLowerCase(); return l.length === c.length ? l : c; }).join('');

/** Названия предметов в обычном тексте → [[ID|как написано]]. Готовые ссылки и `код` не трогаем. */
export function linkPlainNames(text, idx) {
  if (!idx?.byFirst || !text) return text;
  return text.split(/(\[\[[^\]\n]*\]\]|`[^`\n]*`)/).map((part, pi) => {
    if (pi % 2) return part;
    const low = lowerSame(part);
    let out = '', last = 0;
    for (let i = 0; i < part.length; i++) {
      if (!WORDCH.test(part[i]) || (i > 0 && (WORDCH.test(part[i - 1]) || part[i - 1] === '\'' || part[i - 1] === '’'))) continue;
      const key = FIRST.exec(low.slice(i, i + 40))?.[0];
      const cands = key && idx.byFirst.get(key);
      if (!cands) continue;
      for (const { n, v } of cands) {
        if (!low.startsWith(n, i)) continue;
        let end = i + n.length;
        const pl = /^(e?s)(?![\p{L}\p{N}_])/u.exec(low.slice(end, end + 3));
        if (pl) end += pl[1].length;
        if (end < part.length && WORDCH.test(part[end])) continue;
        if (v.single && part[i] !== v.name[0]) continue; // одно слово — только с заглавной, как в базе
        out += part.slice(last, i) + `[[${v.id}|${part.slice(i, end).replace(/[[\]|]/g, '')}]]`;
        last = end; i = end - 1;
        break;
      }
    }
    return out + part.slice(last);
  }).join('');
}

/** Подпись без звёзд, количества и пометок в скобках: «Terminator (5★)» → «terminator», «8× Hot Potato Book» → «hot potato book» */
const cleanLabel = s => norm(String(s || '').replace(/\([^)]*\)/g, ' ').replace(/[★✪➊➋➌➍➎]/g, ' ').replace(/^\s*\d+\s*[×x]\s*/i, '').replace(/\s+\d+\s*[★]?\s*$/, ''));
const plainName = s => norm(String(s || '').replace(PET, '')).replace(/\s*\([^)]*\)\s*$/, '');

/**
 * Подходит ли подпись ссылки к предмету: то же название (или во множественном числе), с приставкой перековки («Heroic Aspect of the Void»),
 * сет вместо части («Necron's Armor» → нагрудник), начало названия («Juju», «Hype»), сокращение по первым буквам (AOTE, HPB), русская подпись.
 * Иначе модель поставила чужой ID: «[[THEORETICAL_HOE_SUNFLOWER_3|Blessed]]» — перековка, а не мотыга.
 */
export function labelFits(itemName, label) {
  const raw = String(label || '').trim();
  if (!raw) return true;
  if (/[А-Яа-яЁё]/.test(raw)) return true; // русское прозвище («Терма») проверяется отдельно по поиску
  const n = plainName(itemName), l = cleanLabel(raw);
  if (!n || !l) return false;
  if (l === n || l === `${n}s` || l === `${n}es` || n === `${l}s`) return true;
  const lw = l.split(' '), nw = n.split(' ');
  if (l.endsWith(` ${n}`) && lw.length - nw.length <= 3) return true;
  if (PIECE.test(n) && / armor$/.test(l) && l.replace(/ armor$/, '') === n.replace(PIECE, '')) return true;
  if (l.length >= 4 && n.startsWith(l)) return true;
  if (/^[A-Z]{2,6}$/.test(raw) && nw.map(w => w.replace(/[^a-z]/g, '')[0] || '').join('') === l) return true;
  return false;
}

/**
 * Ссылки в ответе: проверяет каждую [[ID|Название]], жирные и обычные названия. unknown — подписи ссылок и жирные названия вида
 * «… Chestplate», «… Artifact», которых нет в базе предметов; badIds — ссылки с id, которого нет ни в базе, ни в NEU
 * ([[SKELETON_DRAGON;4|Skeleton Dragon]]). И то и другое досматривает проверка ответа (check.js): сеты, мобы, NPC.
 * @param {string} text
 * @param {{ getItemRu?: (id: string) => any, searchItems?: (q: string, o?: object) => any[], neuItems?: () => Map }} deps
 * @returns {{ text: string, unknown: string[], badIds: { id: string, label: string }[] }}
 */
// Последние разборы: проверка ответа (check.js) и показ (linkItems) разбирают один и тот же текст
const recent = new WeakMap();
export function resolveLinks(text, deps = {}) {
  if (!text || typeof text !== 'string') return { text, unknown: [], badIds: [] };
  const memo = recent.get(deps) || new Map();
  if (memo.has(text)) { const r = memo.get(text); return { text: r.text, unknown: [...r.unknown], badIds: [...r.badIds] }; }
  const r = resolveLinksNow(text, deps);
  memo.set(text, r);
  if (memo.size > 8) memo.delete(memo.keys().next().value);
  recent.set(deps, memo);
  return { text: r.text, unknown: [...r.unknown], badIds: [...r.badIds] };
}

function resolveLinksNow(text, deps) {
  const unknown = [];
  const badIds = [];
  const idx = (() => { try { return nameIndex(deps.neuItems?.()); } catch { return null; } })();
  const neuName = id => { try { return deps.neuItems?.()?.get(id)?.name || null; } catch { return null; } };
  const byId = id => {
    try {
      const nn = neuName(id);
      if (isEntity(id, nn)) return null;
      const it = deps.getItemRu?.(id);
      if (it) return { id: it.id || id, nameEn: it.nameEn || strip(nn || '').replace(PET, '') || id };
      return nn ? { id, nameEn: strip(nn).replace(PET, '') } : null;
    } catch { return null; }
  };
  // Точное совпадение названия: «Maddox» не должен стать «Maddox Badphone»
  const seen = new Map();
  const byName = name => {
    const n = norm(name);
    if (!n) return null;
    const hit = idx?.byName.get(n) || idx?.byName.get(n.replace(/e?s$/, ''));
    if (hit) return { id: hit.id, nameEn: hit.name };
    // Поиск медленный (десятки мс): только для латинского названия, один раз на название.
    // «**13,1M**», «**Что тянет вниз:**» точным английским названием предмета быть не могут
    if (!/^[A-Za-z][A-Za-z0-9' .&()-]*$/.test(strip(name))) return null;
    if (seen.has(n)) return seen.get(n);
    // питомец из одного слова (Blaze, Wolf) по одному названию не угадываем: это почти всегда моб или Slayer
    let r = null;
    try { r = (deps.searchItems?.(name, { limit: 3 }) || []).find(x => norm(x.nameEn) === n && !isEntity(x.id, x.nameEn) && !(String(x.id).includes(';') && !/\s/.test(n))) || null; } catch { r = null; }
    seen.set(n, r);
    return r;
  };
  // Русская подпись: если поиск знает предмет с ровно таким русским названием, ссылка ведёт на него
  const byRu = label => { try { return (deps.searchItems?.(label, { limit: 5 }) || []).find(x => x.nameRu && norm(x.nameRu) === norm(label)) || null; } catch { return null; } };
  const generic = it => STOP.has(strip(it.nameEn)) || EXTRA_STOP.has(strip(it.nameEn));
  const link = (it, label) => `[[${it.id}|${(label || it.nameEn || it.id).replace(/[[\]|]/g, '')}]]`;
  const ITEMISH = / (Helmet|Chestplate|Leggings|Boots|Armor|Sword|Bow|Shortbow|Longbow|Staff|Wand|Sceptre|Scepter|Blade|Axe|Pickaxe|Drill|Hoe|Rod|Talisman|Ring|Artifact|Relic|Necklace|Cloak|Belt|Gloves|Gauntlet|Bracelet|Dagger|Katana|Cleaver|Claymore|Mask|Crown|Goggles)$/;
  const miss = label => { const l = strip(label).replace(/\s*\([^)]*\)\s*$/, ''); if (ITEMISH.test(l) && !unknown.includes(l)) unknown.push(l); };
  // ****X**** → **X**: модель иногда удваивает выделение
  let out = text.replace(/\*{3,}([^*\n]{1,80}?)\*{3,}/g, '**$1**');
  out = out.replace(LINK, (m, rawId, label, off, all) => {
    const id = rawId.trim().toUpperCase().replace(/\s+/g, '_');
    const lab = label?.trim();
    // питомец-однословка перед «Slayer»: [[BLAZE;4|Blaze]] Slayer — это босс, а не питомец
    const slayerNext = /^\s*(Slayer|слеер|слэер|босс)/i.test(all.slice(off + m.length, off + m.length + 12));
    let it = /^[A-Z0-9_:;-]+$/.test(id) ? byId(id) : null;
    if (it && (generic(it) || (slayerNext && id.includes(';')))) it = null;
    if (it && lab && /[А-Яа-яЁё]/.test(lab)) { const ru = byRu(lab); if (ru && ru.id !== it.id) it = ru; }
    if (it && labelFits(it.nameEn, lab)) return link(it, lab);
    const guess = slayerNext ? null : byName(lab || rawId);
    if (guess && !generic(guess)) return link(guess, lab);
    miss(lab || rawId);
    // id в виде id предмета, которого нет ни в базе, ни в NEU: модель могла его выдумать (кто это — решает check.js)
    if (idx && /^[A-Z0-9_]+(?:;\d+)?$/.test(id) && !neuName(id)) badIds.push({ id, label: (lab || rawId).trim() });
    return `**${(lab || rawId).trim()}**`;
  });
  // Жирное точное название → ссылка целиком (без звёздочек)
  out = out.replace(BOLD, (m, name) => { const it = byName(name); if (it && !generic(it)) return link(it, name.trim()); miss(name); return m; });
  // Остальные названия в тексте
  return { text: linkPlainNames(out, idx), unknown, badIds };
}

/** Ответ советчика с кликабельными предметами (см. resolveLinks) */
export function linkItems(text, deps = {}) {
  return resolveLinks(text, deps).text;
}
