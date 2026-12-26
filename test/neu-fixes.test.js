// Поправки к сырым данным NEU по вики (catalog/neu-fixes.js): справочник, русская база предметов (описание и «где взять» карточки)
// и подсказка «где взять» (indexNeu) берут одни и те же — проверка review-gal5 core#334 (С12, Н20): описание карточки спорило
// с путём Kat и способами справочника (Rock Legendary «50 млн», Megalodon Epic «выпадает с Tiger Shark»).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import DROP_FACTS from '../src/catalog/data/drop-facts.json' with { type: 'json' };
import PET_FACTS from '../src/catalog/data/pet-facts.json' with { type: 'json' };
import { dropRemoved, katCost } from '../src/catalog/neu-fixes.js';
import { factsFor } from '../src/catalog/stage.js';
import { indexNeu } from '../src/analysis/obtain.js';
import { buildDatabase } from '../src/items-ru/lib/build-db.js';

// убранный по вики дроп: output|by; «fishing» — улов SkyHanni, его убирает сборка справочника, а дроп с моба NEU держит в рецепте drops
const REMOVED = Object.entries(DROP_FACTS).filter(([, f]) => f?.removed).map(([k]) => k.split('|'));
const MOB_DROPS = REMOVED.filter(([, by]) => by !== 'fishing');
const KAT = Object.entries(PET_FACTS.katCosts || {}).filter(([k]) => /^[A-Z]/.test(k));

test('таблица поправок: каждый убранный дроп и каждая цена Kat по вики', () => {
  assert.ok(MOB_DROPS.length >= 2, 'Megalodon: Tiger Shark и Great White Shark Legendary');
  assert.ok(KAT.length >= 14, 'Frog, Rock, Silverfish, Squid, Zombie');
  for (const [out, by] of REMOVED) assert.equal(dropRemoved(out, by), true, `${out}|${by}`);
  assert.equal(dropRemoved('MEGALODON;0', 'GREAT_WHITE_SHARK_SC'), false, 'Common с Great White Shark остаётся (вики Megalodon_Pet)');
  const neu = { coins: 7, items: [{ id: 'NEU_ITEM', count: 1 }], duration: 9 };
  for (const [id, f] of KAT) {
    const k = katCost(id, neu);
    assert.equal(k.coins, f.coins ?? neu.coins, id);
    assert.deepEqual(k.items, f.items ?? neu.items, id);
    assert.equal(k.duration, f.duration || neu.duration, id);
  }
  assert.deepEqual(katCost('NOPE;1', neu), neu, 'без поправки — как в NEU');
});

// мини-NEU: моб убранного дропа роняет его вместе с обычной вещью; у питомцев с ценой по вики — старая цена NEU (50 млн и OLD_ITEM)
const raw = [];
const mobs = new Map();
for (const [out, by] of MOB_DROPS) mobs.set(by, [...(mobs.get(by) || []), out]);
for (const [by, outs] of mobs) raw.push({ internalname: by, displayname: `§c${by}`, itemid: 'minecraft:skull', lore: [], recipes: [{ type: 'drops', name: `§c${by}`, drops: [...outs.map(o => ({ id: `${o}:1`, chance: '1%' })), { id: 'CONTROL_DROP:1', chance: '5%' }] }] });
const katOf = new Map(KAT);
const pets = new Set([...MOB_DROPS.map(([o]) => o), ...katOf.keys()]);
for (const id of pets) {
  const [type, r] = id.split(';');
  raw.push({ internalname: id, displayname: `§6[Lvl {LVL}] ${type}`, itemid: 'minecraft:skull', lore: ['§6§lLEGENDARY'],
    recipes: katOf.has(id) ? [{ type: 'katgrade', input: `${type};${r - 1}`, output: id, coins: 50_000_000, time: 1, items: ['OLD_ITEM:3'] }] : [] });
}
raw.push({ internalname: 'CONTROL_DROP', displayname: '§fControl', itemid: 'minecraft:stone', lore: [] });

test('подсказка «где взять» (indexNeu): без убранного дропа и с ценой Kat по вики', () => {
  const idx = indexNeu(new Map(raw.map(i => [i.internalname, { id: i.internalname, name: i.displayname, recipes: i.recipes }])));
  for (const [out, by] of MOB_DROPS) assert.ok(!(idx.drops.get(out) || []).some(d => d.mob === by), `${out}|${by}`);
  assert.equal(idx.drops.get('CONTROL_DROP').length, mobs.size, 'обычный дроп тех же мобов остаётся');
  for (const [id, f] of KAT) {
    const k = idx.kat.get(id)[0];
    assert.equal(k.coins, f.coins ?? 50_000_000, id);
    assert.deepEqual(k.items, f.items ?? [{ id: 'OLD_ITEM', count: 3 }], id);
  }
});

test('карточка вики (items-ru): «где взять» и описание — без убранного дропа, Kat по вики, у Megalodon Epic — факт справочника', () => {
  const { items } = buildDatabase(raw, {});
  for (const [out, by] of MOB_DROPS) {
    assert.ok(!items[out].whereToGet.some(w => w.source === by), `${out}|${by}`);
    assert.ok(!items[out].descriptionRu.includes(by), `${out}: ${items[out].descriptionRu}`);
  }
  for (const [id, f] of KAT) {
    const w = items[id].whereToGet.find(x => x.subkind === 'kat');
    assert.equal(w.cost.find(c => c.id === 'SKYBLOCK_COIN')?.count || 0, f.coins ?? 50_000_000, id);
    assert.deepEqual(w.cost.filter(c => c.id !== 'SKYBLOCK_COIN'), f.items ?? [{ id: 'OLD_ITEM', count: 3 }], id);
    if (f.coins === 0) assert.doesNotMatch(w.textRu, /монет/, `${id}: без «0 монет»`);
  }
  // Rock Legendary по вики — Giant Andesite Chunk без монет, а не 50 млн
  assert.doesNotMatch(items['ROCK;4'].whereToGet.find(x => x.subkind === 'kat').textRu, /50 000 000|50 млн/);
  // Megalodon Epic: дропа больше нет, другого способа в NEU нет — карточка называет сверенный факт справочника (stage-facts how)
  const how = factsFor()('MEGALODON;3')?.how;
  assert.match(how, /Great White Shark/);
  assert.deepEqual(items['MEGALODON;3'].whereToGet.map(w => [w.subkind, w.textRu]), [['fact', how]]);
  assert.match(items['MEGALODON;3'].descriptionRu, /Как получить: Common падает с Great White Shark/);
  assert.doesNotMatch(items['MEGALODON;3'].descriptionRu, /Tiger Shark \(/);
});

test('справочник: строки, сверенные по вики 0.28, на месте (таблицы выше их не заметят, если строку удалить)', () => {
  // вики Megalodon_Pet, Squid_Pet, Flying_Fish_Pet, Guardian_Pet, Fish_Affinity_Talisman (History 0.28 и 2025)
  const want = ['MEGALODON;3|TIGER_SHARK_SC', 'MEGALODON;4|GREAT_WHITE_SHARK_SC', 'FISH_AFFINITY_TALISMAN|fishing',
    ...[1, 2, 3, 4].map(r => `SQUID;${r}|fishing`), ...[2, 3, 4].map(r => `FLYING_FISH;${r}|fishing`), ...[0, 1, 2, 3, 4].map(r => `GUARDIAN;${r}|fishing`),
    // Dark Auction после 0.27.2 и суда над Scorpius (7.12.2026): вики Protection, Sharpness, The_Trial_of_Scorpius
    'PROTECTION;6|lore:Dark Auction', 'SHARPNESS;6|lore:Dark Auction', 'POWER;7|lore:Scorpius',
    // текст Hypixel «как получить» отстал от игры: аксессуар теперь крафт (History на страницах вики), это починка или одно «Found in Rift»
    ...['FISH_AFFINITY_TALISMAN', 'MINE_TALISMAN', 'SCAVENGER_TALISMAN', 'INTIMIDATION_RELIC', 'CRACKED_PIGGY_BANK', 'BROKEN_PIGGY_BANK', 'RIFT_PRISM', 'KUUDRA_FOLLOWER_RELIC'].map(id => `${id}|obtainment`)];
  assert.deepEqual(REMOVED.map(x => x.join('|')).sort(), want.sort());
  // питомцы, которые с 0.28 падают с мобов только Common (страницы питомцев, History 0.28)
  assert.deepEqual(Object.keys(PET_FACTS.commonOnly).filter(k => /^[A-Z]/.test(k)).sort(), ['GHOUL', 'HOUND', 'TARANTULA']);
  // способы без NEU: Megalodon Epic — с Great White Shark и Kat, Guardian — награда Superpairs
  const f = factsFor();
  assert.match(f('MEGALODON;3').how, /^Common падает с Great White Shark .* до Epic — у Kat/);
  assert.match(f('GUARDIAN;0').how, /Superpairs/);
  // цены Kat по странице питомца: Frog, Rock, Silverfish, Squid, Zombie
  assert.deepEqual(KAT.map(([k]) => k).sort(), ['FROG;3', 'FROG;4', 'ROCK;1', 'ROCK;2', 'ROCK;3', 'ROCK;4', 'SILVERFISH;2', 'SQUID;1', 'SQUID;2', 'SQUID;3', 'SQUID;4', 'ZOMBIE;2', 'ZOMBIE;3', 'ZOMBIE;4']);
});

test('карточка вики (items-ru): остров mining_1 — Golemforge, а не Gold Mine (вики Golemforge, Old_Man_Limestone; review-gal6 Н27)', () => {
  // с 0.28 Gold Mine — часть Golemforge; Old Man Limestone стоит в Rock Petting Zoo (Golemforge); справочник зовёт island:mining_1 так же
  const db = [
    { internalname: 'OLD_MAN_LIMESTONE_NPC', displayname: '§fOld Man Limestone (NPC)', itemid: 'minecraft:skull', lore: [], island: 'mining_1',
      recipes: [{ type: 'npc_shop', cost: ['SKYBLOCK_COIN:500'], result: 'ROCK;0' }] },
    { internalname: 'ROCK;0', displayname: '§f[Lvl {LVL}] Rock', itemid: 'minecraft:skull', lore: ['§f§lCOMMON'] },
  ];
  const { items } = buildDatabase(db, {});
  const w = items['ROCK;0'].whereToGet.find(x => x.kind === 'npc');
  assert.match(w.textRu, /Old Man Limestone \(Golemforge\)/);
  assert.doesNotMatch(w.textRu, /Gold Mine/);
});
