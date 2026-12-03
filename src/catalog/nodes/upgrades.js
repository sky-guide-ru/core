// Что надевается на вещь и что её улучшает: чары, рефоржи (и камни), эссенции и их магазины, питомцы, миньоны, семьи аксессуаров.
// Источники: NEU constants (enchants, reforges, reforgestones, essenceshops, pets, parents), карточки справочника. Чистые функции.

const lower = s => String(s || '').toLowerCase();

export function upgradeNodes(constants = {}, cards = new Map()) {
  const nodes = [], edges = [];
  // Чары: на какие типы вещей ставятся
  const byEnchant = new Map();
  for (const [type, list] of Object.entries(constants.enchants?.enchants || {})) for (const e of list) {
    const k = lower(e);
    if (!byEnchant.has(k)) byEnchant.set(k, new Set());
    byEnchant.get(k).add(type);
  }
  for (const [e, types] of byEnchant) {
    nodes.push({ id: `enchant:${e}`, kind: 'enchant', enchant: e, appliesTo: [...types], title: e.replace(/_/g, ' ') });
    for (let lvl = 1; lvl <= 10; lvl++) {
      const book = `${e.toUpperCase()};${lvl}`;
      if (cards.has(book)) edges.push({ from: `item:${book}`, to: `enchant:${e}`, type: 'applies' });
    }
  }
  // Рефоржи: статы по редкости, камень и цена
  const stoneOf = new Map(Object.values(constants.reforgestones || {}).map(s => [lower(s.reforgeName), s]));
  for (const r of Object.values(constants.reforges || {})) {
    const k = lower(r.reforgeName);
    nodes.push({ id: `reforge:${k}`, kind: 'reforge', title: r.reforgeName, appliesTo: r.itemTypes, stats: r.reforgeStats || null, rarities: r.requiredRarities || null });
  }
  for (const s of stoneOf.values()) {
    const k = lower(s.reforgeName);
    if (!nodes.some(n => n.id === `reforge:${k}`)) nodes.push({ id: `reforge:${k}`, kind: 'reforge', title: s.reforgeName, appliesTo: s.itemTypes, stats: s.reforgeStats || null, rarities: s.requiredRarities || null });
    edges.push({ from: `item:${s.internalName}`, to: `reforge:${k}`, type: 'applies', costs: s.reforgeCosts || null });
  }
  // Эссенции и что за них покупается
  for (const [ess, shop] of Object.entries(constants.essenceshops || {})) {
    nodes.push({ id: `essence:${ess.replace(/^ESSENCE_/, '')}`, kind: 'essence', item: ess, title: ess.replace(/^ESSENCE_/, '') + ' Essence', shop: Object.entries(shop).map(([k, v]) => ({ id: k, name: v.name, costs: v.costs })) });
    if (cards.has(ess)) edges.push({ from: `item:${ess}`, to: `essence:${ess.replace(/^ESSENCE_/, '')}`, type: 'is' });
  }
  // Питомцы: вид → предметы питомца по редкости (NEU id «ВИД;редкость»)
  for (const type of Object.keys(constants.pets?.pet_types || {})) {
    nodes.push({ id: `pet:${type}`, kind: 'pet', pet: type, skill: lower(constants.pets.pet_types[type]), title: constants.pets.id_to_display_name?.[type] || type });
    for (let r = 0; r <= 5; r++) if (cards.has(`${type};${r}`)) edges.push({ from: `item:${type};${r}`, to: `pet:${type}`, type: 'is' });
  }
  // Семьи аксессуаров: родитель → улучшение
  for (const [parent, kids] of Object.entries(constants.parents || {})) {
    const chain = [parent, ...(kids || [])];
    for (let i = 1; i < chain.length; i++) if (cards.has(chain[i - 1]) && cards.has(chain[i])) edges.push({ from: `item:${chain[i - 1]}`, to: `item:${chain[i]}`, type: 'upgrades_to', via: 'family' });
  }
  // Миньоны: тип → тиры
  const minions = new Map();
  for (const c of cards.values()) if (c.minion) {
    const t = c.minion.type;
    if (!minions.has(t)) { minions.set(t, true); nodes.push({ id: `minion:${t}`, kind: 'minion', minion: t, title: `${t.replace(/_/g, ' ').toLowerCase()} minion` }); }
    edges.push({ from: `item:${c.id}`, to: `minion:${t}`, type: 'is', tier: c.minion.tier });
  }
  return { nodes, edges };
}
