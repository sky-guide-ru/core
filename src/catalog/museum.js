// Музей из справочника: записи (предмет или сет брони целиком), SkyBlock XP, высшие тиры и синонимы.
// Источник — museum_data из Hypixel items API (карточка предмета: museum { category, donationXp, sets, parent, mapped }),
// предмет с museum без категории — Special Items. Раньше то же самое читалось из NEU constants/museum.json
// и его копии museum/data/museum-neu.json (удалена): это был второй граф того же.
//
// Форма результата та же, что у constants/museum.json: items (по категориям), itemToXp, sets_to_items,
// children (высший тир → низший), mapped_ids (синоним → предмет).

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
    for (const [id, xp] of Object.entries(m.sets || { [c.id]: m.donationXp })) {
      if (m.sets) (sets[id] ||= []).push(c.id);
      if (!seen.has(id)) { seen.add(id); items[key].push(id); }
      if (xp != null) itemToXp[id] = xp;
    }
    for (const [k, v] of Object.entries(m.parent || {})) parent[k] = v;
    for (const a of m.mapped || []) mapped[a] = c.id;
  }
  for (const k of Object.keys(items)) items[k].sort();
  for (const k of Object.keys(sets)) sets[k].sort();
  // children: ключ (высший тир) засчитывает значение (низший)
  const children = {};
  for (const [lo, hi] of Object.entries(parent)) children[hi] = lo;
  const out = { items, itemToXp, sets_to_items: sets, children, mapped_ids: mapped };
  memo.set(cat, out);
  return out;
}
