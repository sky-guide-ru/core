// «Путь» и «Как получить» (advice-audit-1224, Foraging/Galatea): у питомца Kat не обрывается на «Нужен питомец … Epic» —
// видно, с какой редкости начать (самый дешёвый путь целиком), где взять материалы, какой Taming нужен;
// на Stranded не советуем закрытое режимом; шаг за вещь засчитан, если у игрока её улучшение (Fig Hew → Figstone Splitter)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildObtainGuide } from '../src/analysis/obtain.js';
import { checkDone } from '../src/plan/state.js';
import { setCatalog as setLinkCatalog } from '../src/plan/catalog-link.js';
import { sourcesFor } from '../src/catalog/modes.js';
import { buildCatalog } from '../src/catalog/index.js';

// мини-база NEU: Sloth Common у Miria за купоны, дальше Kat по одной редкости (как у Sloth в NEU после 0.28)
const kat = (out, input, coins, items = []) => ({ type: 'katgrade', output: out, input, coins, time: 3600, items });
const items = new Map(Object.entries({
  MIRIA_NPC: { id: 'MIRIA_NPC', name: 'Miria (NPC)', recipes: [
    { type: 'npc_shop', cost: ['MIRIA_COUPON:20'], result: 'SLOTH;0' },
    { type: 'npc_shop', cost: ['MIRIA_COUPON:60'], result: 'GIANT_SLOTH_CLAW' },
  ] },
  MIRIA_COUPON: { id: 'MIRIA_COUPON', name: "Miria's Coupon", recipes: [] },
  GIANT_SLOTH_CLAW: { id: 'GIANT_SLOTH_CLAW', name: 'Giant Sloth Claw', recipes: [] },
  'SLOTH;0': { id: 'SLOTH;0', name: '§f[Lvl {LVL}] Sloth', recipes: [] },
  'SLOTH;1': { id: 'SLOTH;1', name: '§a[Lvl {LVL}] Sloth', recipes: [kat('SLOTH;1', 'SLOTH;0', 25000)] },
  'SLOTH;2': { id: 'SLOTH;2', name: '§9[Lvl {LVL}] Sloth', recipes: [kat('SLOTH;2', 'SLOTH;1', 100000)] },
  'SLOTH;3': { id: 'SLOTH;3', name: '§5[Lvl {LVL}] Sloth', recipes: [kat('SLOTH;3', 'SLOTH;2', 250000)] },
  'SLOTH;4': { id: 'SLOTH;4', name: '§6[Lvl {LVL}] Sloth', recipes: [kat('SLOTH;4', 'SLOTH;3', 1000000, ['GIANT_SLOTH_CLAW:1'])] },
}));
const katOf = g => g.methods.find(m => m.kind === 'kat');
const stepOf = (m, re) => m.steps.find(s => re.test(s.text));

test('Kat без рынка: нужной редкости нет — с какой начать, все ступени Kat с ценой и где взять материал', () => {
  const m = katOf(buildObtainGuide('SLOTH;4', { items, constants: {}, buy: () => null, noMarket: true, member: { pets: [] } }));
  assert.ok(m, 'способ Kat есть');
  assert.equal(m.steps[0].text, "Нужен питомец Sloth редкости Epic. Начни с Common: NPC Miria за 20× Miria's Coupon. "
    + 'Дальше Kat по одной редкости (~3 ч): Uncommon — 25 тыс. монет, Rare — 100 тыс. монет, Epic — 250 тыс. монет.');
  assert.deepEqual(m.steps[0].items.map(x => x.id), ['SLOTH;0', 'SKYBLOCK_COIN', 'SKYBLOCK_COIN', 'SKYBLOCK_COIN'], 'в карточке — старт и монеты ступеней');
  assert.match(stepOf(m, /^Отдай питомца/).text, /^Отдай питомца и заплати 1 млн монет \+ 1× Giant Sloth Claw\. Где взять: Giant Sloth Claw — NPC Miria за 60× Miria's Coupon\.$/);
  assert.equal(m.total, null, 'купоны без цены — полная цена неизвестна, одни монеты Kat её занижали бы');
  assert.ok(!m.best, 'неполная цена не делает способ «лучшим»');
  // свой коготь в мешках — «где взять» не нужен
  const mine = katOf(buildObtainGuide('SLOTH;4', { items, constants: {}, buy: () => null, noMarket: true, member: { pets: [], inv: { sacks: { GIANT_SLOTH_CLAW: 1 } } } }));
  assert.equal(stepOf(mine, /^Отдай питомца/).text, 'Отдай питомца и заплати 1 млн монет + 1× Giant Sloth Claw.');
});

test('Kat: своя редкость пониже — с неё, ступени только выше неё', () => {
  const m = katOf(buildObtainGuide('SLOTH;4', { items, constants: {}, buy: () => null, noMarket: true, member: { pets: [{ id: 'SLOTH;2' }] } }));
  assert.equal(m.steps[0].text, 'Нужен питомец Sloth редкости Epic. У тебя есть Rare. Дальше Kat по одной редкости (~1 ч): Epic — 250 тыс. монет.');
  assert.doesNotMatch(m.steps[0].text, /Где взять/, 'своего питомца «где взять» не спрашиваем');
});

test('Kat с рынком: старт — самый дешёвый путь целиком (NPC за монеты дешевле Rare и Epic на аукционе), цена — весь путь', () => {
  const bee = new Map(Object.entries({
    BEA_NPC: { id: 'BEA_NPC', name: 'Bea (NPC)', recipes: [{ type: 'npc_shop', cost: ['SKYBLOCK_COIN:5000'], result: 'BEE;0' }] },
    'BEE;0': { id: 'BEE;0', name: 'Bee', recipes: [] },
    'BEE;1': { id: 'BEE;1', name: 'Bee', recipes: [kat('BEE;1', 'BEE;0', 10000)] },
    'BEE;2': { id: 'BEE;2', name: 'Bee', recipes: [kat('BEE;2', 'BEE;1', 50000)] },
    'BEE;3': { id: 'BEE;3', name: 'Bee', recipes: [kat('BEE;3', 'BEE;2', 100000)] },
    'BEE;4': { id: 'BEE;4', name: 'Bee', recipes: [kat('BEE;4', 'BEE;3', 200000)] },
  }));
  const ah = { 'BEE;2': 3e6, 'BEE;3': 10e6, 'BEE;4': 3.81e6 };
  const g = buildObtainGuide('BEE;4', { items: bee, constants: {}, buy: id => (ah[id] ? { market: 'ah', price: ah[id] } : null) });
  const m = katOf(g);
  assert.equal(m.steps[0].text, 'Нужен питомец Bee редкости Epic. Начни с Common: NPC Bea за 5 тыс. монет. '
    + 'Дальше Kat по одной редкости (~3 ч): Uncommon — 10 тыс. монет, Rare — 50 тыс. монет, Epic — 100 тыс. монет.');
  assert.equal(m.total, 5000 + 10000 + 50000 + 100000 + 200000, 'старт + все ступени + последняя');
  assert.equal(g.methods.find(x => x.best)?.kind, 'kat', 'Kat дешевле аукциона — в сравнении он лучший');
  // нужная редкость на аукционе дешевле всего пути снизу — она и в строке, без цепочки
  const cheap = katOf(buildObtainGuide('BEE;4', { items: bee, constants: {}, buy: id => (id === 'BEE;3' ? { market: 'ah', price: 100000 } : null) }));
  assert.equal(cheap.steps[0].text, 'Нужен питомец Bee редкости Epic (на аукционе от 100 тыс.).');
  assert.equal(cheap.total, 300000);
});

test('Kat без монет: «заплати 0 монет» не пишем', () => {
  const free = new Map(items);
  free.set('SLOTH;1', { id: 'SLOTH;1', name: 'Sloth', recipes: [kat('SLOTH;1', 'SLOTH;0', 0, ['GIANT_SLOTH_CLAW:1'])] });
  const m = katOf(buildObtainGuide('SLOTH;1', { items: free, constants: {}, buy: () => null, noMarket: true }));
  const pay = stepOf(m, /^Отдай питомца/).text;
  assert.doesNotMatch(pay, /0 монет/);
  assert.match(pay, /^Отдай питомца и заплати 1× Giant Sloth Claw\./);
});

// ---- то же по справочнику: условия покупки у NPC (вехи Miria), Taming у Kat, режим профиля ----
const names = new Map(Object.entries({
  MIRIA_NPC: { id: 'MIRIA_NPC', name: 'Miria (NPC)' }, KAT_NPC: { id: 'KAT_NPC', name: 'Kat (NPC)' }, BEA_NPC: { id: 'BEA_NPC', name: 'Bea (NPC)' },
  MIRIA_COUPON: { id: 'MIRIA_COUPON', name: "Miria's Coupon" }, GIANT_SLOTH_CLAW: { id: 'GIANT_SLOTH_CLAW', name: 'Giant Sloth Claw' },
  GOLDEN_POWDER: { id: 'GOLDEN_POWDER', name: 'Golden Powder' },
  ...Object.fromEntries([0, 1, 2, 3, 4].flatMap(r => [[`SLOTH;${r}`, { id: `SLOTH;${r}`, name: 'Sloth' }], [`FLYING_FISH;${r}`, { id: `FLYING_FISH;${r}`, name: 'Flying Fish' }],
    [`GHOUL;${r}`, { id: `GHOUL;${r}`, name: 'Ghoul' }]])),
}));
const neu = (id, s) => [id, { id, from: 'neu', count: 1, ...s }];
const katSrc = (id, output, input, coins, taming, extra = []) => neu(id, { kind: 'kat', output, inputs: [{ id: input, count: 1 }, ...extra], coins, duration: 3600, req: `Requires Taming ${taming}` });
const SOURCES = Object.fromEntries([
  neu('s0', { kind: 'npc_shop', output: 'SLOTH;0', by: 'MIRIA_NPC', inputs: [{ id: 'MIRIA_COUPON', count: 20 }], req: 'Miria Milestone I' }),
  neu('c5', { kind: 'npc_shop', output: 'GIANT_SLOTH_CLAW', by: 'MIRIA_NPC', inputs: [{ id: 'MIRIA_COUPON', count: 60 }], req: 'Miria Milestone V' }),
  katSrc('k1', 'SLOTH;1', 'SLOTH;0', 25000, 1), katSrc('k2', 'SLOTH;2', 'SLOTH;1', 100000, 5),
  katSrc('k3', 'SLOTH;3', 'SLOTH;2', 250000, 10), katSrc('k4', 'SLOTH;4', 'SLOTH;3', 1000000, 20, [{ id: 'GIANT_SLOTH_CLAW', count: 1 }]),
  // Flying Fish: Rare падает с морского существа Galatea (на Stranded его не ловят), дальше Kat
  neu('d2', { kind: 'drop', output: 'FLYING_FISH;2', by: 'THE_LOCH_EMPEROR_SC', chance: 0.05 }),
  katSrc('f3', 'FLYING_FISH;3', 'FLYING_FISH;2', 250000, 10), katSrc('f4', 'FLYING_FISH;4', 'FLYING_FISH;3', 1000000, 20),
  // Ghoul: Common — у NPC за монеты, до Epic — одним способом вики в 3 шага (pet-facts katChains), дальше NEU
  neu('g0', { kind: 'npc_shop', output: 'GHOUL;0', by: 'BEA_NPC', inputs: [{ id: 'SKYBLOCK_COIN', count: 1000 }] }),
  ['g3', { id: 'g3', from: 'wiki', kind: 'kat', output: 'GHOUL;3', inputs: [{ id: 'GHOUL;0', count: 1 }, { id: 'GOLDEN_POWDER', count: 7 }], coins: 400000, duration: 111600, steps: ['UNCOMMON', 'RARE', 'EPIC'], req: 'Requires Taming 10' }],
  katSrc('g4', 'GHOUL;4', 'GHOUL;3', 1000000, 20),
]);
const CAT = {
  sources: SOURCES,
  items: Object.fromEntries(Object.values(SOURCES).map(s => [s.output, { sources: [] }])),
  nodes: {
    'npc:MIRIA_NPC': { island: 'foraging_3' }, 'npc:KAT_NPC': { island: 'hub', strandedMenu: 'Taming 10' }, 'npc:BEA_NPC': { island: 'hub', strandedMenu: 'Combat 8' },
    'island:foraging_2': {}, 'island:foraging_3': {}, 'island:hub': {}, 'island:fishing_1': {},
    'mob:THE_LOCH_EMPEROR_SC': { name: 'The Loch Emperor', fishingXp: 4000, panorama: 'foraging_2' },
    'mob:BAYOU_SLUDGE_SC': { name: 'Bayou Sludge', fishingXp: 500, island: 'fishing_1' },
    'mob:SEA_WALKER_SC': { name: 'Sea Walker', fishingXp: 100, island: 'hub' },
  },
  edges: [],
};
for (const s of Object.values(SOURCES)) CAT.items[s.output].sources.push(s.id);
const withCat = fn => { setLinkCatalog(CAT); try { return fn(); } finally { setLinkCatalog(null); } };

test('Kat по справочнику: вехи магазина Miria у старта и материала, нужный Taming — по самой высокой ступени пути', () => withCat(() => {
  const m = katOf(buildObtainGuide('SLOTH;4', { items: names, constants: {}, buy: () => null, noMarket: true, member: { pets: [], skills: { taming: { level: 5 } } } }));
  assert.match(m.steps[0].text, /Начни с Common: NPC Miria за 20× Miria's Coupon \(нужно: Miria Milestone I\)\./);
  assert.match(stepOf(m, /^Отдай питомца/).text, /Где взять: Giant Sloth Claw — NPC Miria за 60× Miria's Coupon \(нужно: Miria Milestone V\)\./);
  const t = stepOf(m, /^Нужен Taming/);
  assert.equal(t.text, 'Нужен Taming 20.', 'Legendary у Kat — Taming 20');
  assert.deepEqual({ ok: t.req.ok, have: t.req.have }, { ok: false, have: 'у тебя: Taming 5' });
  // поднять только Rare → Epic: Taming 10, а не 20
  const own = katOf(buildObtainGuide('SLOTH;3', { items: names, constants: {}, buy: () => null, noMarket: true, member: { pets: [{ id: 'SLOTH;2' }], skills: { taming: { level: 12 } } } }));
  assert.equal(stepOf(own, /^Нужен Taming/).text, 'Нужен Taming 10.');
  assert.equal(stepOf(own, /^Нужен Taming/).req.ok, true);
}));

test('Kat: ступени вики одним способом (Ghoul с Common до Epic) — «за 3 шага» и их цена', () => withCat(() => {
  const m = katOf(buildObtainGuide('GHOUL;4', { items: names, constants: {}, buy: () => null, noMarket: true, member: { pets: [] } }));
  assert.equal(m.steps[0].text, 'Нужен питомец Ghoul редкости Epic. Начни с Common: NPC Bea за 1 тыс. монет. '
    + 'Дальше Kat по одной редкости (~1 дн. 7 ч): Epic за 3 шага — 400 тыс. монет + 7× Golden Powder.');
}));

test('Stranded: старт, закрытый режимом (морское существо Galatea), не советуем; Kat — через Island NPCs', () => withCat(() => {
  const ctx = gameMode => ({ items: names, constants: {}, buy: () => null, noMarket: true, member: { pets: [], gameMode } });
  const iron = katOf(buildObtainGuide('FLYING_FISH;4', ctx('ironman')));
  assert.match(iron.steps[0].text, /Начни с Rare: выпадает с The Loch Emperor/, 'Ironman ловит его как обычно');
  const st = katOf(buildObtainGuide('FLYING_FISH;4', ctx('island')));
  assert.doesNotMatch(st.steps[0].text, /Loch Emperor|Начни с/, 'на Stranded морских существ Galatea не ловят');
  assert.match(st.steps[0].text, /В режиме Stranded этого питомца не добыть/, 'и так и сказано, а не тупик «Нужен питомец»');
  assert.ok(st.steps.some(s => s.text === 'Позови NPC Kat на свой остров: SkyBlock Menu → Island NPCs (условие: Taming 10).'), 'к Kat — через Island NPCs');
}));

// ---- старт без цены: Dark Auction (Ironman), моб и житель своего острова (Stranded), «не добыть», если режим закрыл всё ----
const names2 = new Map(Object.entries({
  KAT_NPC: { id: 'KAT_NPC', name: 'Kat (NPC)' }, PIG_SHOP_NPC: { id: 'PIG_SHOP_NPC', name: 'Pig Shop (NPC)' },
  WEAK_WOLF_CATALYST: { id: 'WEAK_WOLF_CATALYST', name: 'Weak Wolf Catalyst' }, ENCHANTED_EMERALD: { id: 'ENCHANTED_EMERALD', name: 'Enchanted Emerald' },
  ...Object.fromEntries([0, 1, 2, 3, 4].flatMap(r => [[`HOUND;${r}`, { id: `HOUND;${r}`, name: 'Hound' }], [`PIG;${r}`, { id: `PIG;${r}`, name: 'Pig' }],
    [`JELLYFISH;${r}`, { id: `JELLYFISH;${r}`, name: 'Jellyfish' }], [`GRIFFIN;${r}`, { id: `GRIFFIN;${r}`, name: 'Griffin' }],
    [`SQUID;${r}`, { id: `SQUID;${r}`, name: 'Squid' }]])),
}));
const SOURCES2 = Object.fromEntries([
  // Hound: Common — с волков Hub, Epic на Stranded — с волков своего острова (вики Stranded/Mobs, modes island); Weak Wolf Catalyst — в Hub
  neu('h0', { kind: 'drop', output: 'HOUND;0', by: 'OLD_WOLF_MONSTER', chance: 0.01 }),
  ['h3w', { id: 'h3w', from: 'wiki', kind: 'drop', output: 'HOUND;3', by: 'WIKI_WOLF_STRANDED', chance: 0.00001, chanceText: '0.001%', modes: ['island'] }],
  katSrc('hk1', 'HOUND;1', 'HOUND;0', 50000, 1), katSrc('hk2', 'HOUND;2', 'HOUND;1', 100000, 5), katSrc('hk3', 'HOUND;3', 'HOUND;2', 250000, 10),
  katSrc('hk4', 'HOUND;4', 'HOUND;3', 500000, 20, [{ id: 'WEAK_WOLF_CATALYST', count: 8 }]),
  neu('wc', { kind: 'drop', output: 'WEAK_WOLF_CATALYST', by: 'SOUL_OF_THE_ALPHA_MONSTER', chance: 0.005 }),
  // Pig: Common — только у NPC Hub, которого на Stranded не позвать
  neu('p0', { kind: 'npc_shop', output: 'PIG;0', by: 'PIG_SHOP_NPC', inputs: [{ id: 'SKYBLOCK_COIN', count: 100 }] }),
  katSrc('pk1', 'PIG;1', 'PIG;0', 10000, 1), katSrc('pk2', 'PIG;2', 'PIG;1', 50000, 5),
  // Jellyfish: Epic — Dark Auction (факт справочника) или обмен у жителя на Stranded
  ['j3f', { id: 'j3f', from: 'facts', kind: 'obtainment', output: 'JELLYFISH;3', text: 'Dark Auction, ставка от 10M' }],
  neu('j3t', { kind: 'trade', output: 'JELLYFISH;3', inputs: [{ id: 'ENCHANTED_EMERALD', count: 312 }], modes: ['island'] }),
  katSrc('jk4', 'JELLYFISH;4', 'JELLYFISH;3', 15000000, 20),
  // Griffin: Common — у Diana в Mythological Ritual (факт справочника, вики Griffin_Pet); у Stranded мэров нет (вики Stranded#Mayors)
  ['g0f', { id: 'g0f', from: 'facts', kind: 'obtainment', output: 'GRIFFIN;0', text: 'Diana: 25 000 coins во время Mythological Ritual' }],
  katSrc('gk1', 'GRIFFIN;1', 'GRIFFIN;0', 100, 1),
  // Squid: Common — с морского существа Backwater Bayou (на Stranded закрыто), Rare — улов SkyHanni в воде (открыт везде)
  neu('q0', { kind: 'drop', output: 'SQUID;0', by: 'BAYOU_SLUDGE_SC', chance: 0.01 }),
  ['q2f', { id: 'q2f', from: 'skyhanni', kind: 'fishing', output: 'SQUID;2', where: 'water' }],
  katSrc('qk1', 'SQUID;1', 'SQUID;0', 0, 1), katSrc('qk2', 'SQUID;2', 'SQUID;1', 0, 5), katSrc('qk3', 'SQUID;3', 'SQUID;2', 0, 10),
]);
const CAT2 = {
  sources: SOURCES2,
  items: Object.fromEntries(Object.values(SOURCES2).map(s => [s.output, { sources: [] }])),
  nodes: {
    'npc:KAT_NPC': { island: 'hub', strandedMenu: 'Taming 10' }, 'npc:PIG_SHOP_NPC': { island: 'hub' }, 'island:hub': {}, 'island:dynamic': {},
    'mob:OLD_WOLF_MONSTER': { name: 'Old Wolf', island: 'hub' }, 'mob:SOUL_OF_THE_ALPHA_MONSTER': { name: 'Soul of the Alpha', island: 'hub' },
    'mob:WIKI_WOLF_STRANDED': { name: 'Wolf (Stranded)', island: 'dynamic' }, 'island:fishing_1': {},
    'mob:BAYOU_SLUDGE_SC': { name: 'Bayou Sludge', fishingXp: 500, island: 'fishing_1' },
  },
  edges: [],
};
for (const s of Object.values(SOURCES2)) CAT2.items[s.output].sources.push(s.id);
const guide2 = (id, gameMode, darkAuction) => {
  setLinkCatalog(CAT2);
  try { return katOf(buildObtainGuide(id, { items: names2, constants: {}, buy: () => null, noMarket: true, darkAuction, member: { pets: [], gameMode } })); } finally { setLinkCatalog(null); }
};

test('Stranded: Epic с моба своего острова, материал из Hub — «не добыть»; Ironman — Common с волков Hub', () => {
  const st = guide2('HOUND;4', 'island');
  assert.equal(st.steps[0].text, 'Нужен питомец Hound редкости Epic. Где взять: выпадает с Wolf (0,001%).');
  assert.equal(stepOf(st, /^Отдай питомца/).text, 'Отдай питомца и заплати 500 тыс. монет + 8× Weak Wolf Catalyst. '
    + 'Где взять: Weak Wolf Catalyst — в режиме Stranded не добыть: все способы — там, куда режим не пускает.');
  assert.equal(st.total, null);
  const iron = guide2('HOUND;4', 'ironman', true);
  assert.match(iron.steps[0].text, /^Нужен питомец Hound редкости Epic\. Начни с Common: выпадает с Old Wolf/);
  assert.match(stepOf(iron, /^Отдай питомца/).text, /Weak Wolf Catalyst — выпадает с Soul of the Alpha/);
});

test('Stranded: ни одной редкости не добыть — так и сказано; Ironman — старт у NPC', () => {
  const st = guide2('PIG;2', 'island');
  assert.equal(st.steps[0].text, 'Нужен питомец Pig редкости Uncommon. В режиме Stranded этого питомца не добыть: все способы — там, куда режим не пускает.');
  assert.equal(st.steps[0].warn, true);
  const iron = guide2('PIG;2', 'ironman', true);
  assert.match(iron.steps[0].text, /Начни с Common: NPC Pig Shop за 100 монет\./);
  assert.equal(iron.steps[0].warn, undefined);
});

test('старт без цены: Dark Auction у Ironman, обмен у жителя на Stranded, у Bingo без Dark Auction — «не добыть»', () => {
  assert.equal(guide2('JELLYFISH;4', 'ironman', true).steps[0].text, 'Нужен питомец Jellyfish редкости Epic. Где взять: Dark Auction, ставка от 10 млн.');
  assert.equal(guide2('JELLYFISH;4', 'island', false).steps[0].text,
    'Нужен питомец Jellyfish редкости Epic. Где взять: обменять у жителя (Villager) своего острова: Enchanted Emerald ×312.');
  const bingo = guide2('JELLYFISH;4', 'bingo', false);
  assert.equal(bingo.steps[0].text, 'Нужен питомец Jellyfish редкости Epic. В режиме Bingo этого питомца не добыть: все способы — там, куда режим не пускает.');
  // справочник: текст способа «Dark Auction» — место Dark Auction, «Mythological Ritual» — Diana (feature-facts.json obtainText)
  const cat = { items: { A: { sources: ['a'] }, B: { sources: ['b'] } }, nodes: {},
    sources: { a: { kind: 'obtainment', text: 'Purchased at the Dark Auction.' }, b: { kind: 'obtainment', text: 'Diana: 25 000 coins во время Mythological Ritual' } } };
  const open = (id, gm) => sourcesFor(id, cat, gm).sources.length > 0;
  assert.deepEqual([open('A', 'ironman'), open('A', 'bingo'), open('A', 'island'), open('B', 'bingo'), open('B', 'island')], [true, false, false, true, false]);
});

test('старт по факту справочника (Griffin у Diana) — не на Stranded; источник открыт, но без способа — не «не добыть»', () => {
  assert.equal(guide2('GRIFFIN;1', 'ironman', true).steps[0].text, 'Нужен питомец Griffin редкости Common. Где взять: Diana: 25 000 coins во время Mythological Ritual.');
  assert.match(guide2('GRIFFIN;1', 'island').steps[0].text, /В режиме Stranded этого питомца не добыть/, 'Mythological Ritual на Stranded нет');
  // Squid Rare ловится и на Stranded (по справочнику), просто цены и подсказки нет: молчим, а не пишем «не добыть»
  const sq = guide2('SQUID;3', 'island');
  assert.equal(sq.steps[0].text, 'Нужен питомец Squid редкости Rare.');
  assert.equal(sq.steps[0].warn, undefined);
});

test('Stranded: морские существа Backwater Bayou и Galatea закрыты (вики Stranded, 0.25), остальные ловятся на своём острове', () => {
  const cat = {
    items: { A: { sources: ['a'] }, B: { sources: ['b'] }, C: { sources: ['c'] } },
    sources: { a: { kind: 'drop', by: 'BAYOU_SLUDGE_SC' }, b: { kind: 'drop', by: 'THE_LOCH_EMPEROR_SC' }, c: { kind: 'drop', by: 'SEA_WALKER_SC' } },
    nodes: CAT.nodes,
  };
  const open = id => sourcesFor(id, cat, 'island').sources.length > 0;
  assert.deepEqual([open('A'), open('B'), open('C')], [false, false, true]);
  assert.equal(sourcesFor('A', cat, 'ironman').sources.length, 1, 'вне Stranded — как было');
});

test('шаг за вещь засчитан, если у игрока её улучшение того же вида снаряжения (Fig Hew → Figstone Splitter → Helix Chopper)', () => {
  const it = (category) => ({ category });
  setLinkCatalog({
    items: { FIG_AXE: it('AXE'), FIGSTONE_AXE: it('AXE'), HELIX_CHOPPER: it('AXE'), ENCHANTED_FIG_LOG: it(null), FIGSTONE: it(null),
      PET_ITEM_LUCKY_CLOVER: it('PET_ITEM'), FOUR_EYED_FISH: it('PET_ITEM'), COBBLESTONE: it('BLOCK'), ENCHANTED_COBBLESTONE: it('BLOCK'),
      ACCRETION_TALISMAN: it('ACCESSORY'), ACCRETION_RING: it('ACCESSORY'), INFERNO_ROD: it('FISHING_ROD'), HELLFIRE_ROD: it('FISHING_ROD') },
    edges: [
      { from: 'item:ENCHANTED_FIG_LOG', to: 'item:FIG_AXE', type: 'ingredient_of' },
      { from: 'item:FIG_AXE', to: 'item:FIGSTONE_AXE', type: 'ingredient_of' },
      { from: 'item:FIGSTONE', to: 'item:FIGSTONE_AXE', type: 'ingredient_of' },
      { from: 'item:FIGSTONE_AXE', to: 'item:HELIX_CHOPPER', type: 'ingredient_of' },
      { from: 'item:PET_ITEM_LUCKY_CLOVER', to: 'item:FOUR_EYED_FISH', type: 'ingredient_of' },
      { from: 'item:COBBLESTONE', to: 'item:ENCHANTED_COBBLESTONE', type: 'ingredient_of' },
      { from: 'item:ACCRETION_TALISMAN', to: 'item:ACCRETION_RING', type: 'ingredient_of' },
      { from: 'item:INFERNO_ROD', to: 'item:HELLFIRE_ROD', type: 'ingredient_of' },
    ],
    sources: {}, nodes: {},
  });
  try {
    const ctx = owned => ({ m: {}, owned: new Set(owned) });
    assert.equal(checkDone(ctx(['FIGSTONE_AXE']), { owned: ['FIG_AXE'] }), true, 'Figstone Splitter сделан из Fig Hew');
    assert.equal(checkDone(ctx(['HELIX_CHOPPER']), { owned: ['FIG_AXE'] }), true, 'через две ступени');
    assert.equal(checkDone(ctx(['STARRED_HELIX_CHOPPER']), { owned: ['FIGSTONE_AXE'] }), true, 'звёздная версия тоже');
    assert.equal(checkDone(ctx(['FIG_AXE']), { owned: ['FIGSTONE_AXE'] }), false, 'обратно не работает');
    assert.equal(checkDone(ctx(['FIG_AXE']), { owned: ['ENCHANTED_FIG_LOG'] }), false, 'материал другого вида шаг не закрывает');
    assert.equal(checkDone(ctx(['ACCRETION_RING']), { owned: ['ACCRETION_TALISMAN'] }), true, 'Talisman → Ring');
    assert.equal(checkDone(ctx(['HELLFIRE_ROD']), { owned: ['INFERNO_ROD'] }), true, 'удочка (FISHING_ROD) — тоже снаряжение');
    assert.equal(checkDone(ctx(['FOUR_EYED_FISH']), { owned: ['PET_ITEM_LUCKY_CLOVER'] }), false, 'предмет питомца из другого — не улучшение');
    assert.equal(checkDone(ctx(['ENCHANTED_COBBLESTONE']), { owned: ['COBBLESTONE'] }), false, 'материал не снаряжение');
  } finally { setLinkCatalog(null); }
});

test('справочник: цены Kat по странице питомца на вики (Frog, Rock), вехи магазина Miria, Taming у Kat', () => {
  const neuItems = new Map(Object.entries({
    MIRIA_NPC: { id: 'MIRIA_NPC', name: 'Miria (NPC)', recipes: [{ type: 'npc_shop', cost: ['MIRIA_COUPON:20'], result: 'SLOTH;0' }] },
    'SLOTH;0': { id: 'SLOTH;0', name: 'Sloth', recipes: [] },
    'FROG;4': { id: 'FROG;4', name: 'Frog', recipes: [kat('FROG;4', 'FROG;3', 200000, ['GIANT_FROG_TREAT:1'])] },
    'ROCK;4': { id: 'ROCK;4', name: 'Rock', recipes: [kat('ROCK;4', 'ROCK;3', 50000000, ['ENCHANTED_COBBLESTONE:64'])] },
  }));
  const c = buildCatalog({ hypixel: { items: [] }, neu: { items: neuItems, constants: {} }, now: Date.UTC(2026, 11, 25) });
  const one = (id, kind) => c.items[id].sources.map(s => c.sources[s]).find(s => s.kind === kind);
  const frog = one('FROG;4', 'kat'), rock = one('ROCK;4', 'kat');
  assert.equal(frog.coins, 1000000, 'Frog Legendary — 1 млн (вики), не 200 тыс. (NEU)');
  assert.deepEqual(frog.inputs.map(i => i.id), ['FROG;3', 'GIANT_FROG_TREAT'], 'материалы NEU, которых вики не меняет, остаются');
  assert.equal(frog.req, 'Requires Taming 20');
  assert.deepEqual({ coins: rock.coins, items: rock.inputs.slice(1), duration: rock.duration },
    { coins: 0, items: [{ id: 'GIANT_ANDESITE_CHUNK', count: 1 }], duration: 345600 }, 'Rock с 0.28 — только Andesite Chunk');
  assert.equal(one('SLOTH;0', 'npc_shop').req, 'Miria Milestone I');
});
