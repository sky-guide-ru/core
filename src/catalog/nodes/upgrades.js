// Что надевается на вещь и что её улучшает: чары, рефоржи (и камни), эссенции и их магазины, питомцы, миньоны, семьи аксессуаров.
// Источники: NEU constants (enchants, reforges, reforgestones, essenceshops, pets, parents, misc.talisman_upgrades), карточки справочника. Чистые функции.
import ESSENCE_FACTS from '../data/essence-facts.json' with { type: 'json' };
import { rarityKey } from '../card.js';
import { buildUpgrades, nextUpgrade } from '../../lib/acc-upgrades.js';

const lower = s => String(s || '').toLowerCase();
const RARITIES = ['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY', 'MYTHIC', 'DIVINE', 'SPECIAL', 'VERY_SPECIAL'];
/** Виды, у которых семья NEU бывает цепочкой улучшений */
export const FAMILY_KINDS = new Set(['accessory', 'pet', 'minion', 'enchant_book', 'rune', 'armor', 'weapon', 'tool', 'equipment', 'sack', 'pet_item']);
const PREFIX = { SMALL: 1, MEDIUM: 2, LARGE: 3, EXTRA_LARGE: 4, HOT: 1, BURNING: 2, FIERY: 3, INFERNAL: 4 };
/** Уровень вещи в семье: [редкость, приставка (мешки, тиры Kuudra), номер (тир, уровень)] */
export function familyRank(id, card) {
  const r = RARITIES.indexOf(rarityKey(card?.rarity));
  const pre = /^(EXTRA_LARGE|SMALL|MEDIUM|LARGE|HOT|BURNING|FIERY|INFERNAL)_/.exec(id);
  const num = /[_;](\d+)$/.exec(id);
  return [r, pre ? PREFIX[pre[1]] : 0, num ? +num[1] : 0];
}
const cmpRank = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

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
    const type = ess.replace(/^ESSENCE_/, '');
    const { perks = {}, ...facts } = ESSENCE_FACTS[type] || {};
    nodes.push({ id: `essence:${type}`, kind: 'essence', item: ess, title: type + ' Essence', ...facts, shop: Object.entries(shop).map(([k, v]) => ({ id: k, name: v.name, costs: v.costs, ...perks[k] })) });
    if (cards.has(ess)) edges.push({ from: `item:${ess}`, to: `essence:${ess.replace(/^ESSENCE_/, '')}`, type: 'is' });
  }
  // Питомцы: вид → предметы питомца по редкости (NEU id «ВИД;редкость»)
  for (const type of Object.keys(constants.pets?.pet_types || {})) {
    nodes.push({ id: `pet:${type}`, kind: 'pet', pet: type, skill: lower(constants.pets.pet_types[type]), title: constants.pets.id_to_display_name?.[type] || type });
    for (let r = 0; r <= 5; r++) if (cards.has(`${type};${r}`)) edges.push({ from: `item:${type};${r}`, to: `pet:${type}`, type: 'is' });
  }
  // Семьи вещей. NEU parents.json только группирует варианты одной вещи для списка (порядок любой, а красители, скины,
  // цвета шерсти, Wither → Necron/Storm — просто соседи). Улучшение — только там, где растёт редкость или тир. Прежняя версия вещи, которой
  // больше не получить (старый Salmon Helmet, Epic), — не ступень для нынешней.
  const gone = id => cards.get(id)?.noSource === 'legacy';
  for (const [parent, kids] of Object.entries(constants.parents || {})) {
    const all = [parent, ...(kids || [])].filter(id => FAMILY_KINDS.has(cards.get(id)?.kind)), group = all.every(gone) ? all : all.filter(id => !gone(id));
    const ranked = group.map(id => ({ id, r: familyRank(id, cards.get(id)) })).sort((a, b) => cmpRank(a.r, b.r));
    for (let i = 1; i < ranked.length; i++) {
      if (cmpRank(ranked[i - 1].r, ranked[i].r) === 0) continue;   // тот же уровень — вариант, не улучшение
      edges.push({ from: `item:${ranked[i - 1].id}`, to: `item:${ranked[i].id}`, type: 'upgrades_to', via: 'family' });
    }
  }
  // Линейки аксессуаров, которых нет в parents.json (Fish Affinity, Wolf Artifact): те же, по которым считаются слоты и очки сумки
  const up = buildUpgrades(constants.misc?.talisman_upgrades), rank = id => familyRank(id, cards.get(id));
  const linked = new Set(edges.filter(e => e.via === 'family').flatMap(e => [`<${e.to}`, `>${e.from}`]));
  for (const id of Object.keys(up)) {
    const next = nextUpgrade(id, up);
    if (cards.get(id)?.kind !== 'accessory' || cards.get(next)?.kind !== 'accessory' || cmpRank(rank(id), rank(next)) >= 0) continue;
    if (linked.has(`>item:${id}`) || linked.has(`<item:${next}`)) continue;
    edges.push({ from: `item:${id}`, to: `item:${next}`, type: 'upgrades_to', via: 'family' });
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
