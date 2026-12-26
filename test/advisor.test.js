import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildRoadmap, buildProgressMap, advise, diffRoadmaps, collectionTiersFromResources } from '../src/advisor/index.js';
import { ownercatMember, PRICES } from './fixtures/ownercat.js';
import { setCatalog as setMuseumCatalog } from '../src/plan/catalog-link.js';
import MUSEUM_CATALOG from './fixtures/museum-catalog.json' with { type: 'json' };
setMuseumCatalog(MUSEUM_CATALOG);

const price = id => PRICES[id] || 0;
const ACC = { highestMp: 1009, steps: [{ kind: 'buy', id: 'X_RING', name: 'X Ring', gain: 8, cost: 400_000 }], notRecombCount: 3, recombPrice: 6.5e6, recombGain: 15 };
const GEAR = { topItems: [{ name: 'Old Sword', where: 'Рюкзак 2', value: 30e6 }] };
const byId = steps => new Map(steps.map(s => [s.id, s]));

test('шаги корректной формы, отсортированы, на русском и без мусора', () => {
  const steps = buildRoadmap(ownercatMember(), ACC, GEAR, { price });
  assert.ok(steps.length > 20);
  const ids = new Set();
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i];
    for (const k of ['id', 'cat', 'priority', 'effort', 'title', 'why', 'how']) assert.ok(s[k] !== undefined, `${s.id}: нет ${k}`);
    assert.ok(Array.isArray(s.how));
    assert.ok(s.priority >= 0 && s.priority <= 100);
    assert.ok(!ids.has(s.id), `дубль ${s.id}`); ids.add(s.id);
    if (i) assert.ok(steps[i - 1].priority >= s.priority, 'не отсортировано');
    const text = [s.title, s.why, ...s.how].join(' ');
    assert.match(text, /[а-яё]/i, `${s.id}: нет русского текста`);
    assert.doesNotMatch(text, /undefined|NaN|\[object/, `${s.id}: мусор в тексте: ${text}`);
    assert.notEqual(s.cat, 'Служебное', `правило упало: ${s.why}`);
  }
});

test('ключевые дыры профиля OwnerCat попадают в roadmap', () => {
  const s = byId(buildRoadmap(ownercatMember(), ACC, GEAR, { price }));
  for (const id of ['dungeon-master', 'dungeon-cata', 'slayer-blaze', 'slayer-vampire', 'kuudra', 'pets-taming-cap', 'hotf', 'skill-foraging', 'rift-souls', 'fairy-collect', 'mp-cheap', 'gear-equipment', 'money-idle']) {
    assert.ok(s.has(id), `нет шага ${id}`);
  }
  // M2 открывается только после победы на M1, даже при Catacombs 26+
  assert.match(s.get('dungeon-master').title, /Начни Master Mode с M1$/);
  assert.match(s.get('fairy-collect').title, /44 из 289/);
  assert.match(s.get('pets-taming-cap').title, /50 → 60/);
  assert.ok(s.get('slayer-blaze').priority > s.get('slayer-wolf').priority, 'блейз важнее волка 7→8');
  assert.ok(!s.has('fairy-exchange'), 'нечего обменивать');
  assert.ok(!s.has('cookie'), 'куки активна');
});

test('Master Mode: следующий этаж открывается победой на предыдущем', () => {
  const m = ownercatMember();
  m.dungeons.masterFloors = { 1: 3 };
  const s = byId(buildRoadmap(m, ACC, GEAR, { price }));
  assert.match(s.get('dungeon-master').title, /Пройди M2/);
  assert.match(s.get('dungeon-cata').how[0], /M2/);
});

test('Dungeons с нуля: на Bingo группа не нужна (вики Catacombs), обычному профилю — Party Finder', () => {
  const how = gameMode => {
    const m = ownercatMember();
    Object.assign(m, { gameMode });
    Object.assign(m.dungeons, { floors: {}, masterFloors: {}, catacombs: { ...m.dungeons.catacombs, level: 0 } });
    return byId(buildRoadmap(m, ACC, GEAR, { price })).get('dungeon-cata').how;
  };
  assert.match(how('normal')[0], /Party Finder.*Saul's Recommendation/);
  assert.match(how('bingo')[0], /группа на Bingo не нужна/);
  assert.ok(how('normal').some(x => /выбери класс, который качаешь/.test(x)) && how('normal').every(x => !/вики/.test(x)));
});

test('Kuudra Key в совете — у Emissary своей фракции и за её вещь', () => {
  const how = faction => {
    const m = ownercatMember();
    Object.assign(m.crimson, { faction });
    return byId(buildRoadmap(m, ACC, GEAR, { price })).get('kuudra').how.join('\n');
  };
  assert.match(how('barbarians'), /Barbarian Emissary.*(ENCHANTED_RED_SAND|Enchanted Red Sand)/);
  assert.match(how('mages'), /Mage Emissary.*(ENCHANTED_MYCELIUM|Enchanted Mycelium)/);
});

test('Master Mode не советуется без F7, обмен фей — при 5+ несданных', () => {
  const m = ownercatMember();
  m.dungeons.floors['7'] = 0;
  m.fairySouls.unspent = 12;
  const s = byId(buildRoadmap(m, ACC, GEAR, { price }));
  assert.ok(!s.has('dungeon-master'));
  assert.match(s.get('fairy-exchange').title, /2 обмена/);
  assert.match(s.get('fairy-exchange').why, /12/);
});

test('лестницы: цель — самый высокий тир с выполненными требованиями', () => {
  const s = byId(buildRoadmap(ownercatMember(), ACC, GEAR, { price }));
  assert.match(s.get('gear-ender-slayer-weapon').title, /Atomsplit Katana/);
  // Лук и ближний бой — разные стили: при Juju катана против Voidgloom Seraph не обязательна. Revenant Horror к стрелам иммунен (slayer-facts.json
  // damage, https://hypixelskyblock.minecraft.wiki/w/Revenant_Horror) — против него меч нужен и с луком
  assert.match(s.get('gear-ender-slayer-weapon').how.at(-1), /лук — свой стиль игры/);
  assert.doesNotMatch(s.get('gear-zombie-slayer-weapon').how.join('\n'), /лук — свой стиль игры/);
  assert.match(s.get('gear-dungeon-archer-weapon').title, /Juju Shortbow → Terminator/);
  assert.match(s.get('gear-kuudra-armor').title, /(→|начни с) Hot /, 'броня Kuudra под открытый тир');
  assert.match(s.get('gear-farming-armor').title, /Fermento Armor → Helianthus Armor/, 'после Fermento — Helianthus');
  assert.ok(!s.has('gear-mining-drill'), "Divan's Drill уже есть");
});

test('Master Stars обещаются только с M3: на M1–M2 их нет', () => {
  const m = ownercatMember();
  let st = byId(buildRoadmap(m, ACC, GEAR, { price })).get('dungeon-master');
  assert.match(st.title, /M1$/);
  assert.doesNotMatch(st.why, /лут: Master Stars/);
  assert.match(st.why, /Master Stars падают начиная с M3/);
  assert.ok(!st.items.includes('FIRST_MASTER_STAR'));
  m.dungeons.catacombs.level = 30;
  m.dungeons.masterFloors = { 1: 2, 2: 1 };
  st = byId(buildRoadmap(m, ACC, GEAR, { price })).get('dungeon-master');
  assert.match(st.title, /M3/);
  assert.match(st.why, /First Master Star/);
  assert.ok(st.items.includes('FIRST_MASTER_STAR'));
});

test('оружие следующего тира не советуется до нужного уровня слеера', () => {
  const m = ownercatMember();
  m.slayers.zombie = { ...(m.slayers.zombie || {}), level: 7, name: 'Revenant Horror' };
  const own = { id: 'REAPER_SWORD', name: 'Reaper Falchion', count: 1 };
  m.inv = { ...(m.inv || {}), inventory: [...(m.inv?.inventory || []), own] };
  const steps = buildRoadmap(m, ACC, GEAR, { price });
  const s = byId(steps);
  assert.ok(!s.has('gear-zombie-slayer-weapon'), s.get('gear-zombie-slayer-weapon')?.title);
  const node = buildProgressMap(m, ACC, GEAR, { price }).branches.flatMap(b => b.nodes).find(n => n.id === 'ladder:zombie-slayer-weapon');
  if (node) assert.equal(node.stepId, 'slayer-zombie');
  m.slayers.zombie.level = 8;
  assert.match(byId(buildRoadmap(m, ACC, GEAR, { price })).get('gear-zombie-slayer-weapon').title, /Halberd of the Shredded/);
});

test('цены: дорогие шаги помечаются needsSaving и опускаются', () => {
  const withP = byId(buildRoadmap(ownercatMember(), ACC, GEAR, { price }));
  const noP = byId(buildRoadmap(ownercatMember(), ACC, GEAR));
  const t = withP.get('gear-dungeon-archer-weapon');
  assert.equal(t.cost, PRICES.TERMINATOR);
  assert.equal(t.needsSaving, true);
  assert.ok(t.priority < noP.get('gear-dungeon-archer-weapon').priority);
  assert.equal(noP.get('gear-dungeon-archer-weapon').cost, undefined);
  const rich = ownercatMember(); rich.bank = 3e9;
  assert.ok(!byId(buildRoadmap(rich, ACC, GEAR, { price })).get('gear-dungeon-archer-weapon').needsSaving);
});

test('методы заработка из модуля prices и план покупок', () => {
  const r = advise(ownercatMember(), ACC, GEAR, { price, moneyMethods: [
    { id: 'a', title: 'Фарм', mode: 'active', available: true, ready: true, coinsPerHour: 20e6, desc: 'Сад' },
    { id: 'b', title: 'Kuudra Infernal', mode: 'active', available: false, coinsPerHour: 90e6 },
    // открыт, но оружия нет: «лучшим сейчас» не выбирается (так же считает «Сейчас» на странице «Заработок»)
    { id: 'c', title: 'Фарм Zealot', mode: 'active', available: true, ready: false, coinsPerHour: 40e6, missing: ['Оружие по площади'] },
  ] });
  const best = r.roadmap.find(s => s.id === 'money-best');
  assert.match(best.title, /Лучший заработок сейчас: Фарм \(/);
  const near = advise(ownercatMember(), ACC, GEAR, { price, moneyMethods: [{ id: 'c', title: 'Фарм Zealot', mode: 'active', available: true, ready: false, coinsPerHour: 40e6, missing: ['Оружие по площади'] }] }).roadmap.find(s => s.id === 'money-best');
  assert.match(near.title, /подготовься к «Фарм Zealot»/);
  assert.match(near.why, /не хватает: Оружие по площади/);
  assert.ok(r.plan.length > 0);
  assert.ok(r.plan.every((p, i) => !i || p.cumulative >= r.plan[i - 1].cumulative));
  const term = r.plan.find(p => p.stepId === 'gear-dungeon-archer-weapon');
  assert.equal(term.affordableNow, false);
  assert.ok(term.hoursOfFarming > 0);
});

test('карта прогрессии', () => {
  const map = buildProgressMap(ownercatMember(), ACC, GEAR, { price });
  const b = Object.fromEntries(map.branches.map(x => [x.id, x]));
  for (const id of ['dungeons', 'slayers', 'kuudra', 'accessories', 'gear', 'skills', 'pets', 'minions', 'mining', 'foraging', 'rift', 'general']) assert.ok(b[id], `нет ветки ${id}`);
  const st = new Set(['done', 'current', 'available', 'locked']);
  for (const br of map.branches) for (const n of br.nodes) {
    assert.ok(st.has(n.status), `${n.id}: ${n.status}`);
    assert.ok(n.progress === undefined || (n.progress >= 0 && n.progress <= 1), `${n.id}: progress ${n.progress}`);
  }
  const node = id => map.branches.flatMap(x => x.nodes).find(n => n.id === id);
  assert.equal(node('dungeon:f7').status, 'done');
  assert.equal(node('dungeon:m1').status, 'current');
  assert.equal(node('dungeon:m3').status, 'locked');
  assert.equal(node('kuudra:hot').status, 'done');
  assert.equal(node('kuudra:burning').status, 'locked');
  assert.equal(node('mp:1100').status, 'current');
  assert.equal(node('hotf:3').status, 'current');
  assert.ok(map.overall.progress > 0 && map.overall.progress < 1);
  // stepId на карте ссылаются на существующие шаги (там, где шаг есть)
  const ids = new Set(buildRoadmap(ownercatMember(), ACC, GEAR, { price }).map(s => s.id));
  assert.ok(ids.has(node('dungeon:m1').stepId));
});

test('пустой/неполный профиль не роняет движок', () => {
  const steps = buildRoadmap({ skills: {}, pets: [], inv: {} });
  assert.ok(Array.isArray(steps));
  assert.ok(!steps.some(s => s.cat === 'Служебное'), 'ни одно правило не должно падать');
  const map = buildProgressMap({ skills: {}, pets: [], inv: {} });
  assert.ok(Array.isArray(map.branches));
});

test('diffRoadmaps и collectionTiersFromResources', () => {
  const a = [{ id: 'x', priority: 10 }, { id: 'y', priority: 10 }];
  const b = [{ id: 'y', priority: 10 }, { id: 'z', priority: 5 }];
  const d = diffRoadmaps(a, b);
  assert.deepEqual(d.completed.map(s => s.id), ['x']);
  assert.deepEqual(d.added.map(s => s.id), ['z']);
  const tiers = collectionTiersFromResources({ collections: { FARMING: { items: { WHEAT: { tiers: [{ tier: 2, amountRequired: 100 }, { tier: 1, amountRequired: 50 }] } } } } });
  assert.deepEqual(tiers, { WHEAT: [50, 100] });
  const s = byId(buildRoadmap(ownercatMember(), ACC, GEAR, { collectionTiers: { LOG: [100, 50_000, 100_000] } }));
  assert.match(s.get('collections-near').how[0], /до тира 2 из 3/);
});

test('в советах нет сырых id: питомцы и миньоны названы по-человечески', () => {
  const m = ownercatMember();
  m.minions = ['WHEAT_1', 'WHEAT_2', 'CAVESPIDER_1'];
  const steps = buildRoadmap(m, ACC, GEAR, { price });
  const text = steps.flatMap(s => [s.title, s.why, ...(s.how || [])]).join('\n');
  assert.doesNotMatch(text, /\b[A-Z]{3,}_[A-Z_]{3,}\b/, 'сырой id вида GOLDEN_DRAGON');
  { const bad = text.split('\n').find(l => /\b(GOLDEN DRAGON|BLACK CAT|GRIFFIN)\b/.test(l)); assert.ok(!bad, 'имя питомца капсом: ' + bad); }
  assert.doesNotMatch(text, /\bcavespider\b|шаг\(ов\)/);
});

test('план для игрока без F7 и Master Mode: не советует Necron и не пишет «после Master Mode»', async () => {
  const { ownercatMember: mkm } = await import('./fixtures/ownercat.js');
  const m = mkm();
  m.dungeons.catacombs.level = 15;
  m.dungeons.floors = { 0: 3, 1: 5, 2: 4, 3: 2, 4: 1 };
  m.dungeons.masterFloors = {};
  m.slayers.blaze = { ...(m.slayers.blaze || {}), level: 0, xp: 0, kills: {} };
  const { advise: adv } = await import('../src/advisor/index.js');
  const r = adv(m, null, null, { price: () => 1000 });
  const armor = r.roadmap.find(s => s.id === 'gear-dungeon-armor');
  // Necron советуется только с пометкой, что сначала нужен F7 (у фикстуры уже есть Shadow Assassin)
  if (armor && /Necron/.test(armor.title)) assert.match(armor.why, /пройди F7/);
  const blaze = r.roadmap.find(s => s.id === 'slayer-blaze');
  assert.ok(blaze, 'шаг блейза есть');
  assert.ok(!/после Master Mode/.test(blaze.why), blaze.why);
});

test('«Главное сейчас» — не покупка, на которую нужно копить: сначала дешёвый прогресс', () => {
  const m = ownercatMember();
  const L = (level, maxLevel, name) => ({ ...m.skills.fishing, level, maxLevel, name, xpForNext: 1e6, xpCurrent: 3e5 });
  Object.assign(m.skills, { fishing: L(20, 50, 'Fishing'), foraging: L(26, 54, 'Foraging'), farming: L(28, 60, 'Farming') });
  m.skillAverage = 44.5; m.bank = 2.91e9;
  m.museum = { status: 'ok', keys: ['FANCY_SWORD'], borrowing: [], special: [], value: 0, appraisal: false };
  m.inv.inventory = [...(m.inv.inventory || []), { id: 'ROGUE_SWORD' }];
  const acc = { highestMp: 1948, steps: [
    ['BURSTSTOPPER_TALISMAN', 8, 46.3e6], ['COIN_ARTIFACT', 3, 84.9e6], ['BINGO_RING', 5, 410e6], ['ARTIFACT_OF_CONTROL', 16, 1.98e9], ['RIFT_PRISM', 8, 1.5e9],
  ].map(([id, gain, cost]) => ({ kind: 'buy', id, name: id, gain, cost })).sort((a, b) => a.cost / a.gain - b.cost / b.gain) };
  const cheapPrice = id => ({ ROGUE_SWORD: 5000, ZOMBIE_PICKAXE: 3, SWORD_OF_BAD_HEALTH: 50_000, ICY_SINKER: 30_000 })[id] || 20_000;
  const r = advise(m, acc, null, { price: cheapPrice });
  const s = byId(r.roadmap);
  // Дорогие аксессуары — отдельным шагом в конце плана, выгодные — наверху
  assert.deepEqual(s.get('mp-cheap').items, ['BURSTSTOPPER_TALISMAN']);
  assert.ok(s.get('mp-expensive').needsSaving && s.get('mp-expensive').items.includes('ARTIFACT_OF_CONTROL'));
  assert.ok(!r.roadmap[0].needsSaving, `первым стоит шаг, на который надо копить: ${r.roadmap[0].title}`);
  const p = id => s.get(id).priority;
  for (const id of ['skill-fishing', 'skill-foraging', 'slayer-vampire', 'hotf', 'museum-cheap']) {
    assert.ok(p(id) > p('mp-expensive'), `${id} ниже дорогих аксессуаров`);
    assert.ok(p(id) > p('museum-donate-owned'), `${id} ниже «пожертвуй, что есть»`);
  }
  assert.match(s.get('skill-fishing').why, /отстаёт/);
});

test('дорогие покупки не попадают в «Быстрые победы»: Rift Prism — обычный дорогой аксессуар, пустой и развитый профиль', () => {
  const PRISM = { ...ACC, steps: [...ACC.steps, { kind: 'buy', id: 'RIFT_PRISM', name: 'Rift Prism', gain: 8, cost: 1.35e9 }] };
  const P = { ...PRICES, RIFT_PRISM: 1.35e9, BOOSTER_COOKIE: 4e6, PET_ITEM_ALL_SKILLS_BOOST_COMMON: 60e3, MOLTEN_BELT: 3e6 };
  const pr = id => P[id] || 0;
  const fresh = {
    uuid: 'x', skills: {}, slayers: {}, dungeons: { catacombs: { level: 0 }, floors: {}, masterFloors: {} }, purse: 0, bank: 0,
    fairySouls: { collected: 0 }, cookie: false, riftPrism: false, magicalPower: 0,
    pets: [{ type: 'BEE', tier: 'COMMON', active: true, exp: 0 }], inv: { equipment: [] }, rift: {}, garden: {}, museum: {},
  };
  const cases = [
    ['новый профиль', fresh, { highestMp: 0, steps: [] }],
    ['развитый без призмы', { ...ownercatMember(), riftPrism: false }, PRISM],
  ];
  for (const [name, m, acc] of cases) {
    const st = buildRoadmap(m, acc, GEAR, { price: pr });
    const liquid = (m.purse || 0) + (m.bank || 0) + (m.personalBank || 0);
    for (const s of st) {
      if (s.cat === 'Быстрые победы') assert.ok(!(s.cost > liquid * 0.5), `${name}: «${s.title}» стоит ${s.cost} при ${liquid}`);
      if (s.needsSaving) assert.doesNotMatch(s.effort, /минут/, `${name}: «${s.title}» — «минуты», а надо копить`);
    }
    assert.ok(!st.some(s => s.priority >= 50 && s.items?.includes('RIFT_PRISM')), `${name}: Rift Prism за 1,35 млрд — не из первых шагов`);
    assert.ok(!st.some(s => /Употреби|\+11/.test([s.title, s.why, ...s.how].join(' '))), `${name}: призму больше не употребляют`);
  }
  // Новый профиль: печенье за 4 млн при 0 монет — уже не «быстрая победа»
  const cookie = buildRoadmap(fresh, { highestMp: 0, steps: [] }, GEAR, { price: pr }).find(s => s.id === 'cookie');
  assert.equal(cookie.cat, 'Покупки');
  // Богатый игрок: призма — среди дорогих аксессуаров «на потом», а не «минуты»
  const rich = byId(buildRoadmap({ ...ownercatMember(), riftPrism: false, purse: 3e9 }, PRISM, GEAR, { price: pr })).get('mp-expensive');
  assert.equal(rich.cat, 'Аксессуары и Accessory Power');
  assert.deepEqual([rich.items, rich.cost], [['RIFT_PRISM'], 1.35e9]);
  assert.ok(rich.priority < 50);
  // Свой аксессуар лежит в инвентаре — положить в сумку бесплатно: быстрая победа
  const put = byId(buildRoadmap(ownercatMember(), { ...ACC, outside: [{ id: 'RIFT_PRISM', name: 'Rift Prism', where: 'Инвентарь', gain: 8 }, { id: 'LOCKED', name: 'Locked', where: 'Инвентарь', gain: 5, locked: 'Zombie Slayer 7' }] }, GEAR, { price: pr })).get('mp-put');
  assert.equal(put.cat, 'Быстрые победы');
  assert.deepEqual([put.items, put.cost, put.payoff], [['RIFT_PRISM'], undefined, '+8 AP'], 'с невыполненным требованием — не советуем');
});

test('имена питомцев без шаблона «[Lvl {LVL}]»: у своих — уровень, у покупок — редкость', () => {
  const m = ownercatMember();
  m.pets = [...m.pets, { id: 'GOLEM_X;4', type: 'GOLEM_X', tier: 'LEGENDARY', level: 96, maxLevel: 100, exp: 0 }];
  const steps = buildRoadmap(m, ACC, GEAR, { price: id => price(id) || (id.includes(';') ? 1e5 : 0), itemName: id => (id.includes(';') ? `[Lvl {LVL}] ${id.split(';')[0]}` : null) });
  const ps = steps.find(s => s.id === 'pets-score');
  assert.ok(ps.how.some(h => /^Докачай GOLEM_X Pet \(Lvl 96 → 100\)/.test(h)), ps.how.join(' | '));
  assert.ok(ps.how.some(h => /^Купить: \S+ Pet \((Common|Uncommon|Rare|Epic|Legendary|Mythic)\) — /.test(h)), ps.how.join(' | '));
  assert.ok(!ps.how.some(h => /^Купить:.*Lvl/.test(h)), 'в покупках нет уровня');
  for (const s of steps) {
    const text = [s.title, s.why, ...s.how, ...Object.values(s.itemNames || {})].join(' ');
    assert.doesNotMatch(text, /\{LVL\}/, `${s.id}: ${text}`);
  }
});

test('Master Mode: не готов по снаряжению — шаг подготовки, а не «начни M1»', () => {
  const m = ownercatMember();
  m.magicalPower = 355;
  for (const it of m.inv.armor) it.stars = 0;
  const s = byId(buildRoadmap(m, { ...ACC, highestMp: 355 }, GEAR, { price }));
  assert.ok(!s.has('dungeon-master'), 'рано советовать M1');
  const prep = s.get('dungeon-master-prep');
  assert.match(prep.title, /Подготовься к M1/);
  assert.ok(prep.how.some(h => /Accessory Power 355/.test(h)));
  assert.match(prep.why, /F7/);
  assert.ok(prep.priority < 86);
});

test('Master Mode: M1 честно описан как ступенька к M3', () => {
  const s = byId(buildRoadmap(ownercatMember(), ACC, GEAR, { price }));
  const st = s.get('dungeon-master');
  assert.match(st.why, /меньше опыта Catacombs, чем F7/);
  assert.doesNotMatch(st.why, /намного больше опыта/);
  assert.match(st.calc, /Готовность к M1/);
});

test('боевая сводка и расчёты у шагов', () => {
  const m = ownercatMember();
  const bow = m.inv.inventory.find(i => i.id === 'JUJU_SHORTBOW');
  bow.lore = ['§7Damage: §c+310', '§7Strength: §c+40', '§7Crit Chance: §c+10%', '§7Crit Damage: §c+110%', ...bow.lore];
  const r = advise(m, ACC, GEAR, { price });
  assert.ok(r.power?.world?.health > 100, 'лист статов посчитан');
  assert.ok(r.power.ehp.world.normal >= r.power.world.health);
  const cheap = r.roadmap.find(x => x.id === 'mp-cheap');
  assert.match(cheap.calc, /^Примерно \+\d+ Crit Damage от Power Silky: урон с Juju Shortbow примерно \+[\d,]+%/);
  assert.equal(byId(buildRoadmap(ownercatMember(), ACC, GEAR, { price })).get('mp-cheap').calc, undefined, 'статов оружия не видно — цифру не выдумываем');
  for (const st of r.roadmap) if (st.calc) assert.doesNotMatch(st.calc, /undefined|NaN/);
});

test('advisor: пустые слоты Equipment при вещах в Wardrobe — «надень», а не Molten', async () => {
  const { equipmentRules } = await import('../src/advisor/lib/rules/gear.js');
  const steps = [];
  const ctx = {
    m: { skills: { combat: { level: 22 } }, dungeons: { floors: { 4: 1, 5: 1 } }, inv: { equipment: [null, null, { id: 'MOLTEN_BELT' }, null] } },
    gear: { equipment: [
      { id: 'STARRED_BONE_NECKLACE', type: 'NECKLACE', where: 'Wardrobe (Equipment)' },
      { id: 'STARRED_SHADOW_ASSASSIN_CLOAK', type: 'CLOAK', where: 'Wardrobe (Equipment)' },
    ] },
    price: () => 1e6, market: true,
  };
  equipmentRules(ctx, s => steps.push(s));
  const wear = steps.find(s => s.id === 'gear-equipment-wear');
  const buy = steps.find(s => s.id === 'gear-equipment');
  assert.deepEqual(wear.items, ['STARRED_BONE_NECKLACE', 'STARRED_SHADOW_ASSASSIN_CLOAK']);
  assert.deepEqual(buy.items, ['MOLTEN_BRACELET'], 'Molten — только на слот, для которого ничего нет');
  assert.equal(buy.cost, 1e6);
});

test('пустые слоты Equipment: Molten — купить, Ender — добыть, на Stranded — с мобов своего острова', async () => {
  const { equipmentRules } = await import('../src/advisor/lib/rules/gear.js');
  const drop = (by, chance, more = {}) => ({ kind: 'drop', by, chance, ...more });
  setMuseumCatalog({
    items: { ...Object.fromEntries(['NECKLACE', 'CLOAK', 'BELT', 'GLOVES'].map(x => [`ARACHNE_${x}`, { name: `Arachne's ${x}`, sources: ['k'] }])), ENDER_NECKLACE: { name: 'Ender Necklace', sources: ['n', 'ns'] }, ENDER_CLOAK: { name: 'Ender Cloak', sources: ['c'] }, ENDER_GAUNTLET: { name: 'Ender Gauntlet', sources: ['g'] } },
    sources: { n: drop('ENDERMAN_MONSTER', 0.025), ns: drop('WIKI_ENDERMAN_STRANDED', 0.005, { modes: ['island'] }), c: drop('SEER_MONSTER', 0.025), g: { kind: 'obtainment', text: 'Ender Nodes в The End: ~3%' }, k: drop('ARACHNES_KEEPER_MINIBOSS', 0.05) },
    nodes: { 'island:combat_1': { name: 'Spider\'s Den' }, 'mob:ARACHNES_KEEPER_MINIBOSS': { name: 'Arachne\'s Keeper', island: 'combat_1' }, 'island:combat_3': { name: 'The End' }, 'mob:ENDERMAN_MONSTER': { name: 'Enderman', island: 'combat_3' }, 'mob:SEER_MONSTER': { name: 'Seer', island: 'combat_3' }, 'mob:WIKI_ENDERMAN_STRANDED': { name: 'Enderman (Stranded)' } }, edges: [],
  });
  try {
    const step = (gameMode, combat, dojoSlot = true) => {
      const steps = [], market = gameMode === 'normal';
      equipmentRules({ m: { gameMode, skills: { combat: { level: combat } }, inv: { equipment: [null, null, dojoSlot ? null : { id: 'DOJO_WHITE_BELT' }, null] } }, gear: { equipment: [] }, market, price: () => 1e6 }, s => steps.push(s));
      return steps[0];
    };
    const early = step('normal', 8);
    assert.deepEqual([early.items, early.cost], [['ARACHNE_NECKLACE', 'ARACHNE_CLOAK', 'ARACHNE_BELT', 'ARACHNE_GLOVES'], undefined], 'до Combat 12 — набор без требований');
    assert.match(early.how[0], /стрелы и магия на него не действуют/);
    assert.equal(early.how[1], 'ARACHNE_NECKLACE, ARACHNE_CLOAK, ARACHNE_BELT, ARACHNE_GLOVES — Arachne\'s Keeper, 5% на каждую');
    assert.match(early.how[2], /С Combat 12 — Ender/);
    const ender = step('normal', 15);
    assert.deepEqual(ender.items.slice(0, 2), ['ENDER_NECKLACE', 'ENDER_CLOAK']);
    assert.equal(ender.cost, undefined, 'дроп, а не покупка');
    assert.ok(ender.how.includes('ENDER_NECKLACE — Enderman, 2,5%') && ender.how.includes('ENDER_GAUNTLET — Ender Nodes в The End: ~3%'), ender.how.join('; '));
    const molten = step('normal', 24);
    assert.deepEqual([molten.items, molten.cost], [['MOLTEN_NECKLACE', 'MOLTEN_CLOAK', 'MOLTEN_BELT', 'MOLTEN_BRACELET'], 4e6]);
    assert.ok(molten.how.some(x => /White Belt/.test(x)));
    assert.ok(!step('normal', 24, false).how.some(x => /White Belt/.test(x)), 'пояс уже есть');
    assert.deepEqual(step('ironman', 24).items[0], 'ENDER_NECKLACE', 'без рынка Molten не купить');
    // Stranded: The End и Crimson Isle закрыты, Enderman — свой, со своим шансом; Seer появляется и на своём острове
    // (End Biome, вики Stranded/Mobs → feature-facts modeAccess.island.mobs), Ender Nodes — только в The End
    const island = step('island', 24);
    assert.deepEqual(island.items, ['ENDER_NECKLACE', 'ENDER_CLOAK']);
    assert.deepEqual(island.how.slice(0, 2), ['ENDER_NECKLACE — Enderman, 0,5%', 'ENDER_CLOAK — Seer, 2,5%']);
    assert.doesNotMatch(island.how.join(' '), /End Island|White Belt|Dungeons|Ender Nodes/);
    assert.equal(step('island', 8), undefined, 'добыть нечего — шага нет');
  } finally { setMuseumCatalog(MUSEUM_CATALOG); }
});

test('Dojo: пояс — за сумму очков, с Black Belt шага нет', () => {
  const step = pts => {
    const m = ownercatMember();
    m.crimson.dojo = Object.fromEntries(['mob_kb', 'wall_jump', 'archer', 'sword_swap', 'snake', 'lock_head', 'fireball'].map((k, i) => [`dojo_points_${k}`, pts[i]]));
    return byId(buildRoadmap(m, ACC, GEAR, { price })).get('crimson-dojo');
  };
  const s = step([1000, 1000, 900, 1000, 1000, 1000, 600]);
  assert.match(s.title, /\(600, ранг/);
  assert.match(s.why.replace(/\s/g, ' '), /В сумме 6 500 очков, до Black Belt ещё 500\. Он даёт \+35 ❤/);
  assert.equal(step([1200, 1200, 1200, 1200, 1200, 600, 600]), undefined, '7 200 в сумме: Black Belt уже дают, хотя S не везде');
});

test('репутация Kuudra: про деньги — только если следующий тир и правда выгоднее', () => {
  const why = next => {
    const moneyMethods = [{ id: 'kuudra-basic', coinsPerHour: 5e6 }, { id: 'kuudra-hot', coinsPerHour: 6e6 }, { id: 'kuudra-burning', coinsPerHour: next }];
    return byId(buildRoadmap(ownercatMember(), ACC, GEAR, { price, moneyMethods })).get('crimson-rep').why;
  };
  assert.match(why(4e6), /Броню Kuudra тира Burning можно надеть только после победы на нём\.$/);
  assert.match(why(9e6), /Денег он приносит больше открытых: ~9 млн\/ч против ~6 млн\/ч/);
});

test('рыболовная броня: Diver’s Armor в инвентаре — следующий шаг выше неё, а не «начни с Sponge»', () => {
  const m = ownercatMember();
  m.skills.fishing = { ...m.skills.fishing, level: 30, name: 'Fishing' };
  // чистим рыболовную броню из всех хранилищ, потом кладём только Diver’s
  const FISH = /^(ANGLER|BACKWATER|SALMON|SPONGE|DIVER|ABYSSAL|SHARK_SCALE|SLUG_|MOOGMA_|FLAMING_|TAURUS_|THUNDER_|MAGMA_LORD_)/;
  const clean = v => Array.isArray(v) ? v.filter(it => !(it?.id && FISH.test(it.id))).map(it => (it?.items ? { ...it, items: clean(it.items) } : it)) : v;
  m.inv = Object.fromEntries(Object.entries(m.inv || {}).map(([k, v]) => [k, clean(v)]));
  const diver = ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'].map(p => ({ id: `DIVER_${p}`, name: `Diver ${p}`, count: 1 }));
  m.inv.inventory = [...(m.inv.inventory || []), ...diver];
  const s = byId(buildRoadmap(m, ACC, GEAR, { price })).get('gear-fishing-armor');
  assert.ok(s, 'шаг про рыболовную броню есть');
  // с Fishing 30 из частей с лавовых существ можно надеть две: Slug Boots (27) и Moogma Leggings (28)
  assert.match(s.title, /добери Slug Boots и Moogma Leggings/);
  assert.doesNotMatch(JSON.stringify(s), /начни с|Sponge/);
  const n = buildProgressMap(m, ACC, GEAR, { price }).branches.flatMap(b => b.nodes).find(x => x.id === 'ladder:fishing-armor');
  assert.match(n?.detail || '', /Diver's Armor/);
});
