// Блоки гайдов Dragons и Diana на справочнике: дроп мобов по ступеням, заработок, броня драконов, источники глаз.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mythIndex, mobsView, dianaMoney, moneyView, griffinView, spadesView, MYTH_MOBS, SPADES, filledShare } from '../src/guides/diana-view.js';
import { armorView, eyeSourcesView, lootView, dragonStages } from '../src/guides/dragons-view.js';
import { MAJOR, PEARLS, RECOMB_SUPERIOR, ALTAR } from '../src/guides/dragons-data.js';

const drop = (id, by, chance, count = 1) => ({ id, kind: 'drop', output: by && id.split('#')[0].replace('drop:', ''), by, chance, count });
function catalog() {
  const sources = {
    'drop:HILT_OF_REVELATIONS': drop('drop:HILT_OF_REVELATIONS', 'MINOS_HUNTER_MONSTER', 0.005),
    'drop:HILT_OF_REVELATIONS#2': drop('drop:HILT_OF_REVELATIONS#2', 'WIKI_EMPYREAN_MINOS_HUNTER', 0.05),
    'drop:ANCIENT_CLAW': drop('drop:ANCIENT_CLAW', 'MINOS_HUNTER_MONSTER', 1, 1),
    'drop:ANCIENT_CLAW#2': drop('drop:ANCIENT_CLAW#2', 'WIKI_EMPYREAN_MINOS_HUNTER', 1, 8),
    'drop:ULTIMATE_CHIMERA;1': drop('drop:ULTIMATE_CHIMERA;1', 'MINOS_INQUISITOR_MONSTER', 0.02),
    'drop:ULTIMATE_CHIMERA;1#2': drop('drop:ULTIMATE_CHIMERA;1#2', 'WIKI_EMPYREAN_MINOS_INQUISITOR', 0.025),
    'kat:GRIFFIN;1': { id: 'kat:GRIFFIN;1', kind: 'kat', output: 'GRIFFIN;1', coins: 100, duration: 60, reqNode: 'skill:taming:1', inputs: [{ id: 'GRIFFIN_UPGRADE_STONE_UNCOMMON', count: 1 }] },
    'craft:ARCHAIC_SPADE': { id: 'craft:ARCHAIC_SPADE', kind: 'craft', output: 'ARCHAIC_SPADE', inputs: [{ id: 'ANCESTRAL_SPADE', count: 1 }, { id: 'GRIFFIN_FEATHER', count: 32 }] },
    'drop:SUMMONING_EYE': drop('drop:SUMMONING_EYE', 'ZEALOT_SPECIAL_MONSTER', 1),
    'drop:SUMMONING_EYE#2': drop('drop:SUMMONING_EYE#2', 'VOIDLING_EXTREMIST_MONSTER', 0.0008),
    'craft:SUPERIOR_DRAGON_HELMET': { id: 'craft:SUPERIOR_DRAGON_HELMET', kind: 'craft', output: 'SUPERIOR_DRAGON_HELMET', inputs: [{ id: 'SUPERIOR_FRAGMENT', count: 50 }] },
  };
  const item = (id, name, kind, extra = {}) => [id, { id, name, kind, sources: Object.keys(sources).filter(k => sources[k].output === id), labels: { stage: { from: 'mid' } }, ...extra }];
  const items = Object.fromEntries([
    item('HILT_OF_REVELATIONS', 'Hilt of Revelations', 'material'), item('ULTIMATE_CHIMERA;1', 'Chimera I', 'enchant_book'), item('ANCIENT_CLAW', 'Ancient Claw', 'material'),
    item('GRIFFIN;1', 'Griffin', 'pet'), item('ANCESTRAL_SPADE', 'Ancestral Spade', 'tool'), item('ARCHAIC_SPADE', 'Archaic Spade', 'tool'), item('DEIFIC_SPADE', 'Deific Spade', 'tool'),
    item('GRIFFIN_FEATHER', 'Griffin Feather', 'material'), item('SUMMONING_EYE', 'Summoning Eye', 'material'),
    item('SUPERIOR_DRAGON_HELMET', 'Superior Dragon Helmet', 'armor', { set: 'SUPERIOR_DRAGON', stats: { health: 90, defense: 130 }, abilities: [{ kind: 'full_set', name: 'Superior Blood', desc: 'x' }], requires: [{ text: 'Combat 20' }] }),
    item('SUPERIOR_FRAGMENT', 'Superior Dragon Fragment', 'material'),
  ]);
  const mob = (id, name, level) => [`mob:${id}`, { id: `mob:${id}`, kind: 'mob', name, title: name, level, zones: ['Griffin Burrows'] }];
  const nodes = Object.fromEntries([
    mob('MINOS_HUNTER_MONSTER', 'Minos Hunter', 20), mob('WIKI_EMPYREAN_MINOS_HUNTER', 'Empyrean Minos Hunter', 211),
    mob('MINOS_INQUISITOR_MONSTER', 'Exalted Minos Inquisitor', 264), mob('WIKI_EMPYREAN_MINOS_INQUISITOR', 'Empyrean Minos Inquisitor', 290),
    mob('ZEALOT_SPECIAL_MONSTER', 'Special Zealot', 73), mob('VOIDLING_EXTREMIST_MONSTER', 'Voidling Extremist', 305),
  ]);
  return { items, sources, nodes, edges: [] };
}
const PRICES = { HILT_OF_REVELATIONS: 100_000, 'ULTIMATE_CHIMERA;1': 100_000_000, ANCIENT_CLAW: 1000, GRIFFIN_FEATHER: 10_000, SUMMONING_EYE: 1_000_000, SUPERIOR_FRAGMENT: 100_000, SUPERIOR_DRAGON_HELMET: 6_000_000 };
const ctx = (own = []) => ({ catalog: catalog(), price: id => PRICES[id] || 0, has: id => own.includes(id), m: {} });

test('Diana: ступени моба из справочника — шанс растёт от младшей к старшей', () => {
  const ix = mythIndex(ctx().catalog);
  const hunter = ix.get('MINOS_HUNTER');
  assert.equal(hunter.tiers.length, 6);
  assert.deepEqual(hunter.levels, [20, 211]);
  assert.equal(hunter.tiers[0].drops.find(d => d.id === 'HILT_OF_REVELATIONS').chance, 0.005);
  assert.equal(hunter.tiers[5].drops.find(d => d.id === 'HILT_OF_REVELATIONS').chance, 0.05);
  assert.equal(hunter.tiers[5].drops.find(d => d.id === 'ANCIENT_CLAW').count, 8);
  assert.equal(ix.get('MINOS_INQUISITOR').tiers.length, 2, 'Minos Inquisitor выходит только с Legendary и Mythic');
});

test('Diana: мобы плитками — закрытые редкостью Griffin приглушены, у открытых шанс игрока с Magic Find', () => {
  const v = mobsView(ctx(), { g: 0, guest: false, mf: 100 });
  const hunter = v.items.find(t => t.key === 'MINOS_HUNTER'), inq = v.items.find(t => t.key === 'MINOS_INQUISITOR');
  assert.equal(hunter.chip.tone, 'good');
  assert.match(hunter.facts[0][1], /у тебя 1%/);
  assert.equal(inq.state, 'off');
  assert.equal(v.items.length, MYTH_MOBS.length);
});

test('Diana: заработок растёт с редкостью Griffin, без цен блока нет', () => {
  const m = dianaMoney(ctx(), { g: 4, spade: null, mf: 0 });
  assert.ok(m.rows[4].per100 > m.rows[3].per100, 'с Legendary появляется Minos Inquisitor с Chimera');
  assert.equal(m.mine, m.rows[4]);
  assert.ok(moneyView(ctx(), { g: 4, spade: null }).items[4].state === 'next');
  assert.equal(moneyView({ ...ctx(), price: () => 0 }, { g: 4, spade: null }), null);
});

test('Diana: Griffin и лопаты — улучшение у Kat и рецепт из справочника, ✓ на своей лопате', () => {
  const g = griffinView(ctx(), { g: 1, guest: false });
  assert.equal(g.items[1].state, 'next');
  assert.ok(g.items[1].facts.some(f => /100/.test(f[1])));
  const s = spadesView(ctx(['ARCHAIC_SPADE']), { guest: false });
  assert.equal(s.items[1].state, 'done');
  assert.match(s.items[1].value, /320/);
});

test('Dragons: броня из справочника — статы, крафт из фрагментов и цена; глаза по мобам', () => {
  const c = ctx(['SUPERIOR_DRAGON_HELMET']);
  const a = armorView(c, { price: c.price });
  assert.equal(a.items.length, 1);
  assert.match(a.items[0].facts.find(f => f[0] === 'Крафт')[1], /50 Superior Dragon Fragment/);
  assert.equal(a.items[0].chip.text, '1 из 4');
  const e = eyeSourcesView(c, { zc: { oneIn: 420 }, eyePrice: 1_000_000 });
  assert.equal(e.items[0].key, 'ZEALOT_SPECIAL_MONSTER');
  assert.equal(e.items.at(-1).key, 'altar');
  assert.ok(dragonStages(c, { combat: 30 }).stages.some(s => s.count));
});

test('Dragons: главный дроп плитками и факты вики сходятся', () => {
  const c = ctx();
  const v = lootView(c, { price: c.price, luck: { mf: 0, pl: 0 }, chance4: MAJOR.map(() => 0.1) });
  assert.equal(v.items.length, MAJOR.length);
  assert.ok(v.items.every(t => t.chip.text.startsWith('вклад от')));
  assert.equal(PEARLS[0][1], 30);
  assert.equal(RECOMB_SUPERIOR.at(-1)[1], 1);
  assert.ok(Math.abs(ALTAR.rolls.reduce((s, r) => s + r[1], 0) - 1) < 1e-9, 'шансы бонуса Draconic Altar в сумме 100%');
});

test('Diana: первая нора цепочки пустая — доход с норы меньше на 1/цепочку (вики Griffin_Burrows)', () => {
  assert.deepEqual(SPADES.map(filledShare), [3 / 4, 5 / 6, 7 / 8]);
  const anc = dianaMoney(ctx(), { g: 4, spade: SPADES[0], mf: 0 }), dei = dianaMoney(ctx(), { g: 4, spade: SPADES[2], mf: 0 });
  assert.equal(anc.filled, 0.75);
  const full = r => 100 * (0.75 * r.mobEv + 0.25 * anc.treasure);
  assert.ok(Math.abs(anc.rows[4].per100 - 0.75 * full(anc.rows[4])) < 1e-6);
  assert.ok(dei.filled > anc.filled);
});

test('Diana: без Griffin мобы не «выходят у тебя», у Kat виден нужный Taming', () => {
  const v = mobsView(ctx(), { g: -1, guest: false, mf: 0 });
  assert.ok(v.items.every(x => x.chip.tone === 'warn' && x.state === 'off'));
  assert.ok(v.items.every(x => !x.facts.some(f => /у тебя/.test(f[1]))));
  const g = griffinView({ ...ctx(), m: { skills: { taming: { level: 0 } } } }, { g: 0, guest: false });
  assert.match(g.items[1].chip.text, /Taming 1/);
  assert.ok(g.items[1].facts.some(f => /Taming 1/.test(f[1])));
});
