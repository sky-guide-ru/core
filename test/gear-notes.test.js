// Тексты лестниц снаряжения (catalog/data/gear-ladders.json, note и from) — против карточек тех же вещей: каждое число должно найтись в статах,
// способностях или эффектах, стат — называться своим именем, а ступени — идти от слабой к сильной. Раньше тексты врали: у Sorrow Armor обещали
// Mining Wisdom, которого у неё нет, а лестница удочек начиналась с Rod of the Sea
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GEAR_LADDERS, tierGearIds, tierSets, isPieces } from '../src/catalog/gear.js';
import { statName } from '../src/wiki/item.js';
import { RODS, ARMOR, armorTier, armorIds, onArmorPath } from '../src/guides/fishing-data.js';

const cat = JSON.parse(fs.readFileSync(new URL('./fixtures/plan-catalog.json', import.meta.url), 'utf8'));
const ladder = id => GEAR_LADDERS.ladders.find(l => l.id === id);
const pieces = set => ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'].map(s => `${set}_${s}`);
const statsById = id => cat.items[id]?.stats || {};
const sumOf = ids => {
  const all = {};
  for (const id of ids) for (const [k, v] of Object.entries(statsById(id))) all[k] = Math.round(((all[k] || 0) + v) * 100) / 100;
  return all;
};
const itemsOf = t => [...tierGearIds(t), ...tierSets(t).flatMap(pieces)];
/** Статы, которыми подтверждается текст ступени: каждая вещь и каждый сет целиком; части разных мобов — тоже вместе */
const statsOf = t => [...itemsOf(t).map(statsById), ...tierSets(t).map(s => sumOf(pieces(s))), ...(isPieces(t) ? [sumOf(t.ids)] : [])];
const loreOf = t => itemsOf(t).flatMap(id => [...(cat.items[id]?.effects || []), ...(cat.items[id]?.abilities || []).flatMap(a => [a.desc, a.manaCost, a.cooldown])]).filter(x => x != null).join(' ');
const NUM = '\\d+(?:[ \\u00a0]\\d{3})*(?:,\\d+)?';
const num = s => Number(s.replace(/[ \u00a0]/g, '').replace(',', '.'));
const enNums = s => (s.match(/\d[\d,]*(?:\.\d+)?/g) || []).map(x => Number(x.replace(/,/g, '')));
/** Все тексты: note ступени и from — вариант для того, у кого уже есть вещь или сет was; stats — чьи числа тексту можно называть */
const texts = GEAR_LADDERS.ladders.flatMap(l => l.tiers.flatMap((t, i) => [[null, t.note], ...Object.entries(t.from || {})].filter(x => x[1]).map(([was, note]) => {
  const named = Object.values(cat.items).filter(x => x.stats && note.includes(x.name)).map(x => x.stats); // «у Starter Lava Rod только Fishing Speed 10»
  return { t, note, at: `${l.id}[${i}]: ${note}`, lore: loreOf(t), stats: [...statsOf(t), ...named, ...(was ? [statsById(was), sumOf(pieces(was))] : [])] };
})));

// выводы, которых в карточке нет дословно: Crit Chance делится на 4 — до верных 100% нужно 400; Enderman Bulwark — до +400 Defense за часть, за сет
// 1 600 (вики Final_Destination_Armor)
const DERIVED = { 400: /Divides your Crit Chance by 4/, 1600: /Kill Endermen to accumulate defense/ };

test('числа в текстах лестниц — из карточек вещей этой ступени', () => {
  assert.ok(texts.length > 50);
  const bad = [];
  for (const { t, note, at, lore, stats } of texts) {
    const names = itemsOf(t).map(id => cat.items[id]?.name || '').join(' ');
    const known = new Set([t.req?.level, t.req?.floor, ...stats.flatMap(Object.values), ...enNums(lore), ...enNums(names)]);
    const text = note.replace(/\b[FM][1-7]\b/g, '').replace(/Recombobulator 3000/g, ''); // этажи — совет, а не стат
    for (const n of (text.match(new RegExp(NUM, 'g')) || []).map(num)) if (!known.has(n) && !DERIVED[n]?.test(lore)) bad.push(`${n} — ${at}`);
  }
  assert.deepEqual(bad, []);
});

test('стат в тексте назван верно: «Fishing Speed 80» — это Fishing Speed вещи, а не её урон', () => {
  const keys = [...new Set(Object.values(cat.items).flatMap(x => Object.keys(x.stats || {})))], byName = new Map(keys.map(k => [statName(k), k]));
  for (const x of ['Ferocity', 'Magic Find']) byName.set(x, byName.get(x) || x); // у вещей лестниц их дают только способности
  const names = [...byName.keys()].sort((a, b) => b.length - a.length).join('|');
  const after = new RegExp(`(${names}) (\\+?)(${NUM})`, 'g'), before = new RegExp(`(?<![\\w-])(\\+?)(${NUM}) (${names})`, 'g'); // не «DR-X555 Breaking Power»
  const bad = [];
  let seen = 0;
  for (const { note, at, lore, stats } of texts) {
    const found = [...[...note.matchAll(after)].map(m => [m[1], m[2], num(m[3])]), ...[...note.matchAll(before)].map(m => [m[3], m[1], num(m[2])])];
    for (const [name, plus, n] of found) {
      seen++;
      if (stats.some(s => s[byName.get(name)] === n)) continue;
      // «+800 Mining Speed на гемах», «+10 Magic Find за сет», «+1 Sweep за каждые 2 000 брёвен» — из текста способности: у вещи или у каждой из
      // четырёх частей
      const said = plus && [n, n / 4].some(v => ['+', 'Gains '].some(x => lore.includes(`${x}${v.toLocaleString('en-US')} ${name}`)));
      if (!said && !(name === 'Health' && lore.includes(`Heal ${n}❤`))) bad.push(`${name} ${n} — ${at}`);
    }
  }
  assert.ok(seen > 45, `проверено ${seen}`);
  assert.deepEqual(bad, []);
});

test('ступени идут от слабой к сильной', () => {
  const best = (t, k) => Math.max(...statsOf(t).map(s => s[k] || 0));
  for (const [id, ...stats] of [['fishing-armor', 'sea_creature_chance'], ['fishing-rod', 'sea_creature_chance', 'fishing_speed'], ['fishing-lava-rod', 'sea_creature_chance', 'fishing_speed'],
    ['farming-armor', 'farming_fortune'], ['foraging-axe', 'sweep', 'foraging_fortune'], ['foraging-armor', 'sweep', 'foraging_fortune'], ['mining-armor', 'mining_speed', 'mining_fortune'], ['mining-drill', 'breaking_power']]) {
    for (const k of stats) { const row = ladder(id).tiers.map(t => best(t, k)); assert.deepEqual(row, [...row].sort((a, b) => a - b), `${id}: ${k} ${row}`); assert.ok(row.at(-1) > 0, id); }
  }
  for (const l of GEAR_LADDERS.ladders) {
    const row = l.tiers.map(t => t.req?.level).filter(Boolean);
    assert.deepEqual(row, [...row].sort((a, b) => a - b), `${l.id}: уровни ${row}`);
  }
});

test('уровень ступени — тот, что просит сама вещь', () => {
  const bad = [];
  let seen = 0;
  for (const l of GEAR_LADDERS.ladders) for (const t of l.tiers) {
    const node = t.req?.skill ? `skill:${t.req.skill}:${t.req.level}` : t.req?.slayer ? `slayer:${t.req.slayer}:${t.req.level}` : t.req?.hotm ? `hotm:${t.req.hotm}` : null;
    if (!node) continue;
    // у частей разных мобов уровень свой у каждой, ступень открывает первая
    for (const id of isPieces(t) ? [t.ids[0]] : t.ids || pieces(t.set)) { seen++; if (!(cat.items[id]?.requires || []).some(r => r.node === node)) bad.push(`${l.id} ${id}: в лестнице ${node}, в карточке ${(cat.items[id]?.requires || []).map(r => r.node)}`); }
  }
  assert.ok(seen > 40, `проверено ${seen}`);
  assert.deepEqual(bad, []);
});

test('удочки и броня в гайде Fishing — те же, в том же порядке и с теми же уровнями, что в лестницах', () => {
  for (const [kind, id] of [['water', 'fishing-rod'], ['lava', 'fishing-lava-rod']]) {
    const own = ladder(id).tiers.map(t => [t.ids[0], t.req.level]), all = RODS.filter(r => r.kind === kind).map(r => [r.id, r.lvl]);
    assert.deepEqual(all.filter(([x]) => own.some(([y]) => x === y)), own, id);
    assert.deepEqual(all.map(x => x[1]), all.map(x => x[1]).sort((a, b) => a - b), `${kind}: по уровням`);
  }
  const at = ARMOR.map(armorTier).filter(i => i >= 0), tiers = ladder('fishing-armor').tiers;
  assert.deepEqual([...new Set(at)], tiers.map((t, i) => i), 'каждая ступень лестницы есть в гайде');
  for (const a of ARMOR.filter(onArmorPath)) {
    const t = tiers[armorTier(a)];
    assert.equal(a.lvl, t.req?.level || 0, a.name);
    assert.deepEqual([...armorIds(a)].sort(), [...(t.ids || pieces(t.set))].sort(), a.name);
  }
});
