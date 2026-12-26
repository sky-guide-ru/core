import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildGuide } from '../src/guides/index.js';
import { sbDate } from '../src/guides/fishing.js';
import { parseFishing } from '../src/parse/fishing.js';
import { CREATURES, TROPHY_FISH } from '../src/guides/fishing-data.js';
import { ownercatMember, PRICES } from './fixtures/ownercat.js';

const deps = { priceOf: id => ({ ...PRICES, MAGMA_FISH: 1_000, HELLFIRE_ROD: 30_000_000 })[id] || 0 };

test('рыбалка: разбор сырого профиля — трофеи из members.trophy_fish, убийства из бестиария', () => {
  const r = parseFishing({
    player_stats: { items_fished: { total: 10 }, sea_creature_kills: 5, kills: { sea_walker_4: 3, zombie_knight: 9 } },
    bestiary: { kills: { sea_walker_4: 7, moogma_210: 2, pest_firefly_1: 100 } },
    trophy_fish: { blobfish: 1, blobfish_bronze: 1 },
  });
  assert.equal(r.seaCreatureKills, 5);
  assert.deepEqual(r.kills, { sea_walker_4: 7, moogma_210: 2 });
  assert.equal(r.trophyFish.blobfish, 1);
  assert.equal(parseFishing({ nether_island_player_data: { trophy_fish: { gusher: 2 } } }).trophyFish.gusher, 2);
});

test('рыбалка: гайд по профилю OwnerCat (Fishing 36, Inferno Rod, 16/18 трофеев)', () => {
  const g = buildGuide('fishing', ownercatMember(), {}, deps);
  assert.notEqual(g.status, 'error', g.summary);
  assert.match(g.summary, /Fishing 36\/50/);
  assert.match(g.summary, /16\/18/);
  assert.match(g.summary, /Inferno Rod/);
  const titles = g.next.map(n => n.title).join(' | ');
  assert.match(titles, /Hellfire Rod/);
  assert.match(titles, /Thunder Armor/);       // лавовый микс есть, следующий сет — Thunder
  assert.match(titles, /Obfuscated 3|Moldfin/); // два вида не пойманы
  assert.match(titles, /Adept/);
  const trophy = g.sections.find(s => s.title.startsWith('Trophy Fish'));
  assert.equal(trophy.rows.length, 18);
  assert.equal(trophy.view.fish.length, 18);
  const [novice, adept] = trophy.view.ranks;
  assert.equal(novice.ready, true);   // Novice: 16 видов ≥ 15
  assert.equal(adept.ready, false);   // Adept: серебра нет у 5 видов
  assert.equal(adept.goal, true);
  assert.deepEqual(adept.bring.map(b => b.name).sort(), ['Karate Fish', 'Moldfin', 'Obfuscated 3', 'Soul Fish', 'Steaming-Hot Flounder']);
  assert.deepEqual(adept.bring[0].missing, ['silver']);
  const sea = g.sections.find(s => s.title.startsWith('Sea Creatures'));
  assert.equal(sea.rows.length, CREATURES.length);
  assert.ok(sea.rows.some(r => r[1] === 'Sea Walker' && /674/.test(r[4].text)));
  const walker = sea.view.zones.find(z => z.key === 'water').items.find(c => c.name === 'Sea Walker');
  assert.equal(walker.kills, 674);
  assert.equal(walker.ok, true);
  const rods = g.sections.find(s => s.view?.type === 'gear' && s.news === 'setup');
  const lava = rods.view.slots.find(x => x.key === 'lava');
  assert.equal(lava.now.id, 'INFERNO_ROD');
  assert.equal(lava.next.id, 'HELLFIRE_ROD');
  assert.equal(rods.view.parts.length, 3);
});

test('рыбалка: справочник без дублей, календарь SkyBlock', () => {
  assert.equal(TROPHY_FISH.length, 18);
  assert.equal(new Set(CREATURES.map(c => c.name)).size, CREATURES.length);
  assert.deepEqual(sbDate(1560275700000), { year: 1, month: 0, day: 1 });
  assert.deepEqual(sbDate(1560275700000 + 31 * 20 * 60_000 + 20 * 60_000), { year: 1, month: 1, day: 2 });
});

test('трофеи: счётчик по тирам — «именно этот тир» и «этот или выше»', async () => {
  const { trophyTierCounts } = await import('../src/guides/fishing-data.js');
  const c = trophyTierCounts(ownercatMember().fishing.trophyFish);
  assert.equal(c.species, 16);
  assert.deepEqual(c.tiers.bronze, { exact: 13, atLeast: 16 });  // Flyfish, Vanille и Obfuscated 2 без бронзы
  assert.deepEqual(c.tiers.silver, { exact: 12, atLeast: 13 });
  assert.deepEqual(c.tiers.gold, { exact: 7, atLeast: 7 });
  assert.deepEqual(c.tiers.diamond, { exact: 1, atLeast: 1 });
  assert.equal(parseFishing({ trophy_fish: { moldfin_silver: 1 } }).trophyTiers.tiers.bronze.atLeast, 1);
});

test('трофеи: гайд — пропавшие виды названы, план до алмаза от быстрого к долгому', async () => {
  const { tierOdds, expectedCatches } = await import('../src/guides/trophy.js');
  const o = tierOdds(0);
  assert.ok(Math.abs(o.exact.gold - 0.01996) < 1e-6);
  assert.ok(Math.abs(o.exact.bronze - 0.73353) < 1e-5);
  assert.ok(Math.abs(tierOdds(5).exact.diamond - 0.0022) < 1e-9);
  assert.equal(expectedCatches(0.5, 599, 600), 1);             // 600-й улов гарантирован
  assert.ok(expectedCatches(0.002, 0, 600) < 600);

  const g = buildGuide('trophy', ownercatMember(), {}, deps);
  assert.notEqual(g.status, 'error', g.summary);
  assert.match(g.summary, /бронза 13\/18 · серебро 12\/18 · золото 7\/18 · алмаз 1\/18/);
  const titles = g.next.map(n => n.title).join(' | ');
  assert.match(titles, /Moldfin/);
  assert.match(titles, /Obfuscated 3/);
  assert.match(titles, /Novice/);                              // Bronze Hunter Armor в профиле нет
  const plan = g.sections.find(s => s.title.startsWith('Личный план'));
  const goals = plan.rows.map(r => r[0]);
  assert.equal(goals[0], 'Новые виды');
  assert.ok(goals.indexOf('Master: все 4 тира у всех 18') > goals.lastIndexOf('Adept: серебро у всех 18'));
  // Внутри цели — по возрастанию времени, Obfuscated 3 до алмаза — самый долгий
  assert.equal(plan.rows.at(-1)[1].text, 'Obfuscated 3');
  const all = g.sections.find(s => s.title.startsWith('Все 18 видов'));
  assert.equal(all.rows.length, 18);
  assert.ok(g.sections.find(s => s.title.startsWith('Твой Trophy Chance')).title.includes('~20'));   // Inferno Rod
});

test('трофеи: Radiant Fisher и Midas Lure множат броски алмаза и золота (+2% за уровень)', async () => {
  const { tierOdds } = await import('../src/guides/trophy.js');
  const o = tierOdds(0, { radiant: 10, midas: 10 });
  assert.ok(Math.abs(o.exact.diamond - 0.0024) < 1e-9);
  assert.ok(Math.abs(o.exact.gold - (1 - 0.0024) * 0.024) < 1e-9);
  assert.ok(Math.abs(tierOdds(5, { radiant: 10 }).exact.diamond - 0.002 * 1.1 * 1.2) < 1e-9);
});

test('рыбалка: «Довести сетап» — reforge, чары удочки, предмет питомцу, Flaming Flay', () => {
  const m = ownercatMember();
  const inv = { ...(m.inv || {}) };
  const rod = { id: 'HELLFIRE_ROD', name: 'Hellfire Rod', reforge: 'salty', enchants: { angler: 6, expertise: 10 } };
  inv.inventory = [...(inv.inventory || []), rod];
  const me = { ...m, inv, skills: { ...m.skills, fishing: { ...m.skills.fishing, level: 48 }, mining: { ...m.skills.mining, level: 30 } }, // Pitchin' — с Mining 18
    pets: [{ type: 'AMMONITE', tier: 'LEGENDARY', level: 100, active: true, heldItem: null }] };
  const g = buildGuide('fishing', me, {}, deps);
  assert.notEqual(g.status, 'error', g.summary);
  const s = g.sections.find(x => x.news === 'setup');
  assert.ok(s, 'блок удочки есть');
  const lava = s.view.slots.find(x => x.key === 'lava');
  const up = lava.upgrades.map(u => u.item);
  assert.ok(up.includes('PITCHIN_KOI'), 'reforge Pitchin\' в улучшениях');
  assert.ok(lava.upgrades.find(u => u.item === 'PITCHIN_KOI').text.includes('salty'));
  assert.ok(!up.includes('EXPERTISE;1'), 'Expertise 10 уже максимум');
  assert.ok(up.includes('LURE;5') && up.includes('CHARM;6'), 'Lure до V (VI с 0.28 не добыть), Charm до VI');
  assert.ok(s.view.extras.some(x => x.id === 'GIANT_FISHING_ROD') && s.view.extras.some(x => x.id === 'FLAMING_FLAY'));
  const pets = g.sections.find(x => x.view?.type === 'pets');
  assert.ok(pets.view.goals.find(g => g.key === 'sc').items.some(x => x.id === 'WASHED_UP_SOUVENIR'));
  assert.equal(pets.view.goals.find(g => g.key === 'sc').pick.type, 'AMMONITE');
  assert.deepEqual(pets.view.goals.find(g => g.key === 'sc').path.map(x => x.state), ['past', 'have']);
  const armor = g.sections.find(x => x.title === 'Броня');
  assert.deepEqual(armor.view.slots.map(x => x.key), ['armor'], 'броня одна и для воды, и для лавы: Sea Creature Chance от них не зависит');
  assert.ok(g.next.some(n => /на Pitchin'/.test(n.title)), 'шаг: перековать удочку');
});

test('рыбалка: «Заработок: как» — без пустого «не хватает: .», требования карточками; головы мобов из NEU', async () => {
  const methods = [
    { id: 'a', tag: 'Fishing', title: 'Spooky', coinsPerHour: 3e6, ready: false, available: false, missing: [], reqText: ['✅ Fishing 26+', '❔ идёт Spooky Festival'], sourceText: 'расчёт' },
    { id: 'b', tag: 'Fishing', title: 'Лава', coinsPerHour: 3e5, ready: false, available: false, missing: ['Fishing 45+'], reqText: ['❌ Fishing 45+'], sourceText: 'расчёт' },
  ];
  const g = buildGuide('fishing', ownercatMember(), { methods }, deps);
  const s = g.sections.find(x => x.title === 'Заработок: как');
  assert.ok(!s.text.some(t => /не хватает: \./.test(t)), s.text.join('\n'));
  assert.ok(s.text.some(t => /не хватает: Fishing 45\+/.test(t)));
  assert.deepEqual(s.view.items[0].reqs, [{ state: 'ok', text: 'Fishing 26+' }, { state: 'unk', text: 'идёт Spooky Festival' }]);
  const { mobHeads } = await import('../src/guides/fishing-view.js');
  const tex = Buffer.from(JSON.stringify({ textures: { SKIN: { url: 'http://textures.minecraft.net/texture/abc123' } } })).toString('base64');
  const h = mobHeads({ fishing: { mobs: [{ texture: tex, mobs: ['sea_walker_4'] }, { item: 'minecraft:pumpkin', mobs: ['scarecrow_9'] }] } });
  assert.deepEqual(h.get('sea_walker_4'), { skin: 'abc123' });
  assert.deepEqual(h.get('scarecrow_9'), { item: 'PUMPKIN' });
});

test('трофеи: Radiant Fisher советуется, только когда хватает Diamond Essence, и с остатком до X', () => {
  const m = ownercatMember();
  const radiant = g => g.next.find(n => /Radiant Fisher/.test(n.title));
  assert.equal(radiant(buildGuide('trophy', { ...m, essence: { DIAMOND: 150 } }, {}, deps)), undefined);
  const r = radiant(buildGuide('trophy', { ...m, essence: { DIAMOND: 5000 }, perks: { radiant_fisher: 9 } }, {}, deps));
  assert.match(r.title, /9 → 10: перк для Trophy Fish/);
  assert.match(r.why, /Crystal Hollows\), но работает на рыбалке/);
  assert.match(r.why, /стоит 2[  ]?000 Diamond Essence/);
  assert.match(r.why, /до X нужно ещё 2[  ]?000/);
});

test('трофеи: блоки шаблона v1 (view) и сжатые шаги «новые виды»', () => {
  const g = buildGuide('trophy', ownercatMember(), {}, deps);
  const types = g.sections.map(s => s.view?.type || s.kind);
  for (const t of ['howto', 'stats', 'trophy', 'tiles', 'equip', 'pets']) assert.ok(types.includes(t), t);
  const stats = g.sections.find(s => s.view?.type === 'stats').view;
  assert.equal(stats.level.max, 18);
  assert.equal(stats.tiles.length, 4);
  const odger = g.sections.find(s => s.view?.type === 'trophy').view;
  assert.equal(odger.fish.length, 18);
  assert.ok(odger.ranks.find(r => r.goal).bring.length > 0);
  const fishTiles = g.sections.find(s => s.title.startsWith('Все 18 видов')).view;
  assert.equal(fishTiles.items.length, 18);
  assert.ok(fishTiles.items[0].chip.text !== 'все тиры', 'сначала виды, где не хватает тиров');
  assert.ok(g.next.filter(n => /^Поймай/.test(n.title)).length <= 2);
});

test('рыбалка: Pitchin\' не советуется до Mining 18', () => {
  const m = ownercatMember();
  const inv = { ...(m.inv || {}), inventory: [...(m.inv?.inventory || []), { id: 'HELLFIRE_ROD', name: 'Hellfire Rod', reforge: 'salty', enchants: {} }] };
  const me = { ...m, inv, skills: { ...m.skills, fishing: { ...m.skills.fishing, level: 48 }, mining: { ...m.skills.mining, level: 10 } } };
  const lava = buildGuide('fishing', me, {}, deps).sections.find(x => x.news === 'setup').view.slots.find(x => x.key === 'lava');
  assert.ok(!lava.upgrades.some(u => u.item === 'PITCHIN_KOI'));
});
