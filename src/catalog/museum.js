// Музей из справочника: записи (предмет или сет брони целиком), SkyBlock XP, высшие тиры и синонимы.
// Источник — museum_data из Hypixel items API (карточка предмета: museum { category, donationXp, sets, parent, mapped }),
// предмет с museum без категории — Special Items. Раньше то же самое читалось из NEU constants/museum.json
// и его копии museum/data/museum-neu.json (удалена): это был второй граф того же.
//
// Форма результата та же, что у constants/museum.json: items (по категориям), itemToXp, sets_to_items,
// children (высший тир → низший), mapped_ids (синоним → предмет).

import FACTS from './data/museum-facts.json' with { type: 'json' };

const CAT_KEY = { COMBAT: 'combat', FARMING: 'farming', MINING: 'mining', FISHING: 'fishing', FORAGING: 'foraging', DUNGEONEERING: 'dungeoneering', HUNTING: 'hunting' };
const memo = new WeakMap();

/** @param {{items?: Object}} cat справочник (buildCatalog) */
export function museumData(cat) {
  if (!cat?.items) return null;
  if (memo.has(cat)) return memo.get(cat);
  const items = Object.fromEntries([...Object.values(CAT_KEY), 'special'].map(k => [k, []]));
  const itemToXp = {}, sets = {}, parent = {}, mapped = {};
  const seen = new Set();
  for (const c of Object.values(cat.items)) {
    const m = c.museum;
    if (!m) continue;
    const key = CAT_KEY[m.category];
    if (!key) { items.special.push(c.id); continue; }
    // вещь — запись сама или кусок одного-двух сетов брони (каждый сет — своя запись со своим XP)
    // справочник, собранный до правки чтения (core ≤0.5.85) из выгрузки Hypixel после 18.12.2026: сеты лежат в donationXp объектом
    const setsOf = m.sets || (m.donationXp && typeof m.donationXp === 'object' ? m.donationXp : null);
    for (const [id, xp] of Object.entries(setsOf || { [c.id]: m.donationXp })) {
      if (FACTS.sets[id]) continue; // сет с ручным составом (museum-facts.json): museum_data у него путает сеты
      if (setsOf) (sets[id] ||= []).push(c.id);
      if (!seen.has(id)) { seen.add(id); items[key].push(id); }
      if (xp != null) itemToXp[id] = xp;
    }
    for (const [k, v] of Object.entries(m.parent || {})) parent[k] = v;
    for (const a of m.mapped || []) mapped[a] = c.id;
  }
  // Сеты с ручным составом: вещи Equipment в них приходят без museum_data (museum: true) и не должны попасть в Special Items
  const inFacts = new Set();
  for (const [id, f] of Object.entries(FACTS.sets)) {
    const key = CAT_KEY[String(f.category).toUpperCase()] || f.category;
    sets[id] = [...f.pieces];
    itemToXp[id] = f.xp;
    if (!seen.has(id)) { seen.add(id); items[key].push(id); }
    if (!f.alsoSpecial) for (const x of f.pieces) inFacts.add(x);
  }
  items.special = items.special.filter(x => !inFacts.has(x));
  for (const k of Object.keys(items)) items[k].sort();
  for (const k of Object.keys(sets)) sets[k].sort();
  // children: ключ (высший тир) засчитывает значение (низший)
  const children = {};
  for (const [lo, hi] of Object.entries(parent)) children[hi] = lo;
  const out = { items, itemToXp, sets_to_items: sets, children, mapped_ids: mapped };
  memo.set(cat, out);
  return out;
}
