// Гайд Bestiary по «Шаблону гайда v1»: блоки на данных справочника.
// Из справочника: мобы семейства (узлы mob: уровень, Combat XP, зона) и их дроп с шансами (sources вида drop), цены.
// Своё: убийства и уровень семейства, бонус Magic Find против него сейчас и на максимуме.
// Семейства и пороги — NEU constants/bestiary.json (calc/bestiary.js).
import { tx } from '../../i18n/msg.js';
import { card, nameOf } from './catalog-kit.js';
import { fmt, short, plural } from './gathering-util.js';
import { placeOf, spotOf, tierBonus } from '../calc/bestiary.js';

const SFX = /_(MONSTER|SC|CREATURE|BOSS|ANIMAL|NPC|MINIBOSS)$/;
const norm = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '');
const pct = p => {
  const v = p * 100;
  return tx`${v.toLocaleString('ru-RU', { maximumFractionDigits: v >= 1 ? 1 : v >= 0.01 ? 2 : 4 })}%`;
};

/**
 * Связь семейств Bestiary со справочником: по id моба из NEU (zealot_55 → ZEALOT_MONSTER) и по имени.
 * Возвращает find(f) → { keys, nodes, drops }.
 */
export function bestiaryIndex(cat) {
  if (!cat?.nodes || !cat?.sources) return null;
  const drops = new Map();
  for (const s of Object.values(cat.sources)) {
    if (s.kind !== 'drop' || !s.by) continue;
    if (!drops.has(s.by)) drops.set(s.by, []);
    drops.get(s.by).push(s);
  }
  const nodes = new Map(), byBase = new Map(), byName = new Map();
  const add = (map, k, v) => { if (!map.has(k)) map.set(k, new Set()); map.get(k).add(v); };
  for (const n of Object.values(cat.nodes)) {
    if (n.kind !== 'mob') continue;
    const key = n.id.slice(4);
    nodes.set(key, n);
    add(byName, norm(n.name), key);
  }
  for (const key of new Set([...drops.keys(), ...nodes.keys()])) add(byBase, key.replace(SFX, ''), key);
  const find = f => {
    const keys = new Set([...(byBase.get(norm(f.name)) || []), ...(byName.get(norm(f.name)) || [])]);
    for (const id of f.mobs || []) {
      const base = String(id).replace(/_\d+$/, '').toUpperCase();
      for (const k of byBase.get(base) || []) keys.add(k);
      for (const k of byBase.get(base.replace(/_DRAGON$/, '_ENDER_DRAGON')) || []) keys.add(k); // драконы The End
    }
    const list = [...keys];
    const ns = list.map(k => nodes.get(k)).filter(Boolean);
    return { keys: list, nodes: ns, drops: list.flatMap(k => drops.get(k) || []) };
  };
  return { find };
}

/** Уровни мобов семейства словами: «ур. 55» или «ур. 20–211» */
function levelText(ns) {
  const lv = ns.map(n => Number(n.level) || 0).filter(Boolean);
  if (!lv.length) return '';
  const a = Math.min(...lv), b = Math.max(...lv);
  return a === b ? tx`ур. ${a}` : tx`ур. ${a}–${b}`;
}

/** Все семейства по разделам Bestiary: уровень семейства, убийства, бонус, место, уровень и Combat XP моба */
export function familiesView(ctx, s, ix, { guest = false, bonusText = () => '' } = {}) {
  const items = [];
  let prev = null;
  const order = new Map(s.islands.map((r, i) => [r.key, i]));
  const list = [...s.progress].sort((a, b) => (order.get(a.cat.split('/')[0]) ?? 99) - (order.get(b.cat.split('/')[0]) ?? 99) || b.kills - a.kills || a.name.localeCompare(b.name));
  for (const f of list) {
    const sec = f.cat.split('/')[0];
    // Мобы своего острова (раздел dynamic) в справочнике совпадают по имени с мобами других островов: их не берём
    const found = (sec !== 'dynamic' && ix?.find(f)) || { nodes: [], drops: [] };
    const zone = found.nodes.flatMap(n => n.zones || [])[0] || spotOf(f).where;
    const xp = Math.max(0, ...found.nodes.map(n => Number(n.combatXp) || 0));
    const facts = [];
    if (guest) facts.push([tx`На максимум`, tx`${fmt(f.cap)} убийств`]);
    else facts.push([tx`Убито`, tx`${fmt(f.kills)} из ${fmt(f.cap)}`]);
    if (!guest && !f.done) facts.push([tx`До следующего уровня`, tx`${fmt(f.next - f.kills)} ${plural(f.next - f.kills, 'убийство', 'убийства', 'убийств')}`]);
    const now = bonusText(tierBonus(f)), top = bonusText(tierBonus(f, f.max));
    if (!guest && f.tier > 0 && now !== '—') facts.push([tx`Бонус сейчас`, now]);
    else facts.push([tx`Бонус на максимуме`, top]);
    if (xp) facts.push([tx`Combat XP за убийство`, fmt(xp)]);
    items.push({
      key: `${f.cat}:${f.name}`, name: f.name, ...(sec !== prev ? { group: placeOf(sec).where } : {}),
      value: guest ? tx`${f.max} ${plural(f.max, 'уровень', 'уровня', 'уровней')}` : tx`${f.tier} / ${f.max}`,
      sub: [zone, levelText(found.nodes)].filter(Boolean).join(' · '),
      ...(guest ? {} : f.done ? { state: 'done' } : f.kills === 0 ? { state: 'off' } : {}),
      ...(guest || f.done || !f.max ? {} : { bar: Math.max(0, Math.min(1, f.kills / f.cap)) }),
      facts,
    });
    prev = sec;
  }
  return items.length ? { type: 'tiles', size: 'sm', show: 12, items } : null;
}

/**
 * Редкий дроп, которому помогает Magic Find семейства: базовый шанс из справочника, с бонусом Bestiary сейчас
 * и на максимуме. Берём у каждого семейства самый дорогой редкий дроп (шанс до 5%).
 */
export function rareDropsView(ctx, s, ix, { guest = false, price = () => 0, limit = 18 } = {}) {
  if (!ix) return null;
  const cat = ctx.catalog;
  const rows = [];
  for (const f of s.progress) {
    if (f.reward !== 'mob') continue;
    const best = new Map();
    for (const d of ix.find(f).drops) {
      const ch = Number(d.chance) || 0;
      if (!(ch > 0.00001 && ch <= 0.05) || /^DYE_/.test(d.output) || !card(cat, d.output)) continue;
      if (!best.has(d.output) || ch > best.get(d.output).chance) best.set(d.output, { id: d.output, chance: ch, price: price(d.output) || 0 });
    }
    const top = [...best.values()].sort((a, b) => b.price - a.price || a.chance - b.chance)[0];
    if (top) rows.push({ f, ...top });
  }
  if (!rows.length) return null;
  const priced = rows.some(r => r.price);
  // С ценами оставляем дроп от 50 тыс.: мелочь вроде Potato бонусом не окупается
  const worth = rows.filter(r => r.price >= 50_000);
  if (worth.length >= 6) rows.splice(0, rows.length, ...worth);
  // С ценами — самое дорогое; без цен — где у игрока больше убийств (там бонус уже работает)
  rows.sort((a, b) => (priced ? b.price - a.price : 0) || b.f.kills - a.f.kills || a.chance - b.chance);
  const items = rows.slice(0, limit).map(r => {
    const mfNow = tierBonus(r.f).mf || 0, mfMax = tierBonus(r.f, r.f.max).mf || 0;
    const facts = [[tx`Базовый шанс`, pct(r.chance)]];
    if (!guest && mfNow) facts.push([tx`С твоим уровнем`, tx`${pct(r.chance * (1 + mfNow / 100))} (+${mfNow} Magic Find)`]);
    if (guest || !r.f.done) facts.push([tx`На максимуме`, tx`${pct(r.chance * (1 + mfMax / 100))} (+${mfMax} Magic Find)`]);
    return {
      key: `${r.f.cat}:${r.f.name}`, icon: r.id, open: r.id, name: nameOf(cat, r.id), sub: tx`с ${r.f.name} · ${spotOf(r.f).where}`,
      ...(r.price ? { value: tx`~${short(r.price)}` } : {}),
      ...(guest ? {} : r.f.done ? { state: 'done', chip: { text: tx`максимум`, tone: 'good' } } : { chip: { text: tx`уровень ${r.f.tier} из ${r.f.max}`, tone: 'muted' } }),
      facts,
    };
  });
  return { type: 'tiles', size: 'sm', items };
}
