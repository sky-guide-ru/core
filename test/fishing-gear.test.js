// Рыбалка в советах, «Пути» и гайде: одна лестница брони, отдельные лестницы удочек для воды и для лавы, вещи NPC — по цене NPC, а чего сейчас не
// добыть (акулы только на Fishing Festival, Torrhus Canyon закрыт) — не шаг «сейчас». Порядок и числа — вики Tutorial:Fishing_Guide, 26.12.2026;
// цены — порядок величин того же дня
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { setCatalog, planView } from '../src/plan/index.js';
import { feasibility, itemPath } from '../src/plan/feasible.js';
import { makeCtx, setPieces } from '../src/advisor/lib/util.js';
import { ladderRules, ladderNext, ladderState, npcDeal, setNeeds } from '../src/advisor/lib/rules/gear.js';
import { playerPets } from '../src/advisor/lib/key-pets.js';
import { GEAR_LADDERS } from '../src/catalog/gear.js';
import { npcTrade } from '../src/catalog/price.js';
import { mobContext } from '../src/analysis/obtain.js';
import { obtainHint } from '../src/lib/npc-shop.js';
import { buildGuide } from '../src/guides/index.js';
import { hotfLevel } from '../src/parse/leveling.js';
import { newbieMember } from './fixtures/newbie.js';

const cat = JSON.parse(fs.readFileSync(new URL('./fixtures/plan-catalog.json', import.meta.url), 'utf8'));
setCatalog(cat);
const SLOTS = ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'];
const set = (id, end = '') => SLOTS.map(s => `${id}_${s}${end}`);
const all = (id, total) => Object.fromEntries(set(id).map(x => [x, total / 4]));
const LAVA = ['TAURUS_HELMET', 'FLAMING_CHESTPLATE', 'MOOGMA_LEGGINGS', 'SLUG_BOOTS'];
const PRICE = { ...all('SPONGE', 15.3e6), ...all('SHARK_SCALE', 17.1e6), ...all('THUNDER', 16.6e6), ...all('MAGMA_LORD', 112.5e6), ...all('DIVER', 4.5e6), ...all('ABYSSAL', 35e6),
  SLUG_BOOTS: 20e3, MOOGMA_LEGGINGS: 100e3, FLAMING_CHESTPLATE: 200e3, TAURUS_HELMET: 350e3, THUNDER_SHARDS: 54e3, MAGMA_LORD_FRAGMENT: 3.8e6, ENCHANTED_WET_SPONGE: 518e3, ENCHANTED_SHARK_FIN: 33e3,
  RUSTY_COIN: 31.9e3, ENCHANTED_WATER_LILY: 5e3, CHALLENGE_ROD: 1e6, CHAMP_ROD: 1.38e6, LEGEND_ROD: 2.8e6, GREAT_WHITE_SHARK_TOOTH: 5.2e6, ROD_OF_THE_SEA: 27e6, MAGMA_ROD: 379e3, INFERNO_ROD: 8e6, HELLFIRE_ROD: 44e6,
  POLISHED_TOPAZ_ROD: 8.2e6 };
/** Рыбак: skills — уровни сверх новичка, own — вещи в инвентаре */
function fisher({ fishing = 20, own = [], purse = 1e6, mode = 'normal', skills = {}, trophies = null } = {}) {
  const m = newbieMember(), lvl = (name, level) => ({ name, level, maxLevel: 50, progress: 0 });
  return { ...m, gameMode: mode, mode: { id: mode, label: mode, market: mode === 'normal' }, purse, personalBank: 0, skills: { ...m.skills, fishing: lvl('Fishing', fishing), combat: lvl('Combat', 24), ...Object.fromEntries(Object.entries(skills).map(([k, v]) => [k, lvl(k, v)])) },
    pets: [], inv: { inventory: own.map(id => ({ id, name: cat.items[id]?.name || id, count: 1, lore: [], requirements: [] })), armor: [], equipment: [], wardrobeSets: [] },
    ...(trophies ? { fishing: { trophyFish: { total_caught: trophies } } } : {}) };
}
const ctxOf = o => makeCtx(fisher(o), null, null, { price: id => PRICE[id] || 0, itemName: id => cat.items[id]?.name });
const ladder = id => GEAR_LADDERS.ladders.find(l => l.id === id);
const steps = (o, ids = ['fishing-armor', 'fishing-rod', 'fishing-lava-rod']) => { const out = []; ladderRules(ctxOf(o), s => out.push(s), { ladders: ids.map(ladder) }); return Object.fromEntries(out.map(s => [s.id.replace(/^gear-/, ''), s])); };
const plain = s => s.replace(/[\u00a0\u202f]/g, ' ');
const route = o => planView(ctxOf(o), { focus: 'fishing', max: 200, allSkipped: true });

test('броня: одна лестница на воду и лаву — с Fishing 36 Thunder Armor из фрагментов, а не Shark Scale; хуже своей не советуем', () => {
  const thunder = steps({ fishing: 36, own: set('SPONGE'), purse: 5e6 })['fishing-armor'];
  assert.match(thunder.title, /Sponge Armor → Thunder Armor/);
  assert.equal(thunder.cost, 24 * 54e3, 'крафт из 24 Thunder Fragment, а не 16,6 млн на аукционе');
  // Backwater — Sea Creature Chance 8: Salmon (6), Sponge и Diver's (по 8) за ней не идут, следующая — Shark Scale (10) с Fishing 24
  assert.equal(steps({ fishing: 20, own: set('BACKWATER'), purse: 20e6 })['fishing-armor'], undefined, 'Sponge Armor за 15,3 млн к улову ничего не прибавит');
  const next = steps({ fishing: 24, own: set('BACKWATER'), purse: 20e6 })['fishing-armor'];
  assert.match(next.title, /Backwater Armor → Shark Scale Armor/);
  assert.ok(next.how.some(x => /Backwater Armor не продавай: .*Treasure Chance/.test(x)), next.how.join('\n'));
  // своя Sponge Armor уходит в крафт: платить остаётся за 8 Enchanted Shark Fin
  const own = steps({ fishing: 24, own: set('SPONGE'), purse: 5e6 })['fishing-armor'];
  assert.equal(own.cost, 8 * 33e3);
  assert.ok(own.how.some(x => /В крафт идёт твоя броня: Sponge Armor/.test(x)), own.how.join('\n'));
  // Salmon Armor — нынешняя (SALMON_HELMET_NEW) и прежняя: ниже Backwater, поэтому дальше — Backwater
  for (const end of ['', '_NEW']) {
    const ctx = ctxOf({ fishing: 14, own: set('SALMON', end) });
    assert.equal(setPieces(ctx, 'SALMON'), 4);
    assert.equal(ladderNext(ctx, 'fishing-armor').next.set, 'BACKWATER', end);
  }
});

test('броня с лавовых существ: части — с того уровня, с какого их можно надеть, цена — за все нужные', () => {
  const at = fishing => steps({ fishing, own: set('SHARK_SCALE'), purse: 5e6 })['fishing-armor'];
  assert.equal(at(26), undefined, 'до Fishing 27 надеть нечего');
  assert.match(at(27).title, /добери Slug Boots$/);
  assert.equal(at(27).cost, 20e3);
  assert.match(at(28).title, /добери Slug Boots и Moogma Leggings$/);
  assert.match(at(28).how.join('\n'), /Остальные части — позже: Flaming Chestplate — Fishing 33; Taurus Helmet — Fishing 35/);
  assert.equal(at(35).cost, 670e3, 'четыре части, а не одни Slug Boots');
  assert.deepEqual([...at(35).items].sort(), [...LAVA].sort());
  // две части из двух доступных — ступень взята; на 33 к ним добавится ещё одна
  const l = ladder('fishing-armor'), i = l.tiers.findIndex(t => t.ids), best = fishing => ladderState(ctxOf({ fishing, own: ['SLUG_BOOTS', 'MOOGMA_LEGGINGS'] }), l).best;
  assert.equal(best(28), i);
  assert.ok(best(33) < i);
  assert.deepEqual(setNeeds(ctxOf({ fishing: 33, own: ['SLUG_BOOTS', 'MOOGMA_LEGGINGS'] }), l.tiers[i].ids), ['FLAMING_CHESTPLATE']);
});

test('удочки для воды и для лавы — разные: с Magma Rod удочку для воды не советуем и продать не велим', () => {
  const water = steps({ fishing: 24, own: ['LEGEND_ROD'], purse: 60e6 });
  assert.match(water['fishing-rod'].title, /Rod of Legends → Rod of the Sea/);
  assert.equal(water['fishing-rod'].cost, 4 * 33e3 + 4 * 5.2e6, 'своя Rod of Legends уходит в рецепт и в цену не входит');
  assert.equal(water['fishing-lava-rod'], undefined, 'лавовая лестница — с Fishing 27');
  const lava = steps({ fishing: 30, own: ['ROD_OF_THE_SEA', 'MAGMA_ROD'], purse: 60e6 });
  assert.equal(lava['fishing-rod'], undefined);
  assert.match(lava['fishing-lava-rod'].title, /Magma Rod → Inferno Rod/);
  assert.doesNotMatch(JSON.stringify(lava), /Rod of the Sea[^"]*можно продать/);
  // цели «Пути»: с лавовой удочкой — ни удочек для воды, ни бесплатной Starter Lava Rod
  const ids = route({ fishing: 30, own: ['MAGMA_ROD'], purse: 60e6 }).now.map(s => s.id);
  assert.ok(ids.includes('item:INFERNO_ROD'), ids.join(' '));
  for (const id of ['CHALLENGE_ROD', 'CHAMP_ROD', 'LEGEND_ROD', 'ROD_OF_THE_SEA', 'STARTER_LAVA_ROD', 'MAGMA_ROD']) assert.ok(!ids.includes(`item:${id}`), id);
});

test('вещи NPC: Angler Armor — 400 монет, Backwater Armor и Challenging Rod — обмен у Junker Joel, и цена их, а не аукциона', () => {
  const angler = npcDeal(ctxOf({ fishing: 3 }), set('ANGLER'));
  assert.equal(angler.cost, 400);
  assert.ok(angler.steps.every(s => s.npc === 'FISHING_MERCHANT_NPC'));
  const back = npcDeal(ctxOf({ fishing: 5 }), set('BACKWATER'));
  assert.equal(back.cost, 400 + 16 * 31.9e3);
  assert.equal(npcDeal(ctxOf({ fishing: 5, own: set('ANGLER') }), set('BACKWATER')).cost, 16 * 31.9e3, 'своя Angler Armor уходит в обмен');
  // Junker Joel стоит на Backwater Bayou, а туда пускают с Fishing 5
  assert.equal(npcDeal(ctxOf({ fishing: 4 }), set('BACKWATER')), null);
  const rod = ladderNext(ctxOf({ fishing: 5 }), 'fishing-rod');
  assert.deepEqual([rod.next.ids[0], rod.ok, rod.step.npc, rod.step.cost], ['CHALLENGE_ROD', true, true, 50 + 8 * 31.9e3]);
  assert.equal(plain(rod.step.way), 'Купить у Fishing Merchant в Hub: Fishing Rod — 50 монет. Обменять у Junker Joel в Backwater Bayou: Fishing Rod + Rusty Coin ×8 (~255,2 тыс.) → Challenging Rod. Всего ~255,3 тыс.; готовое на Auction House ~1 млн', 'Fishing Rod — в Hub за 50 монет, а не за 20 на Lotus Atoll');
  // без рынка — только монеты: Rusty Coin не купить, цены нет
  assert.equal(npcDeal(ctxOf({ fishing: 5, mode: 'ironman' }), set('ANGLER')).cost, 400);
  assert.equal(npcDeal(ctxOf({ fishing: 5, mode: 'ironman' }), set('BACKWATER')), null);
  // Stranded: Fishing Merchant к себе не позвать
  assert.equal(npcDeal(ctxOf({ fishing: 5, mode: 'island' }), set('ANGLER')), null);
});

test('подсказка «где взять» у сета — на все четыре части: монеты и обмен', () => {
  const shop = (id, name, offers) => ({ id, name: `${name} (NPC)`, recipes: offers.map(([result, ...cost]) => ({ type: 'npc_shop', result: `${result}:1`, cost })) });
  const neu = new Map([shop('FISHING_MERCHANT_NPC', 'Fishing Merchant', set('ANGLER').map(id => [id, 'SKYBLOCK_COIN:100'])),
    shop('JUNKER_JOEL_NPC', 'Junker Joel', set('BACKWATER').map((id, i) => [id, `${set('ANGLER')[i]}:1`, 'RUSTY_COIN:4'])),
    { id: 'RUSTY_COIN', name: 'Rusty Coin' }, ...[...set('ANGLER'), ...set('BACKWATER')].map(id => ({ id, name: cat.items[id].name }))].map(x => [x.id, x]));
  const angler = obtainHint(neu, set('ANGLER'), { gameMode: 'ironman', cat });
  assert.deepEqual([angler.kind, angler.npcName, angler.coins], ['npc', 'Fishing Merchant', 400]);
  assert.match(obtainHint(neu, set('BACKWATER'), { gameMode: 'ironman', cat }).text, /^обменять у NPC Junker Joel: .*Rusty Coin ×16/);
  // хотя бы одной части у NPC нет — это не покупка сета
  neu.get('FISHING_MERCHANT_NPC').recipes.pop();
  assert.notEqual(obtainHint(new Map(neu), set('ANGLER'), { gameMode: 'ironman', cat }).kind, 'npc');
});

test('Torrhus Canyon открывается с Heart of the Forest 4: то, что продаёт Miria, до него — не шаг «сейчас»', () => {
  const at = hotf => { const c = ctxOf({ skills: { foraging: 25 } }); while (hotfLevel(c.m.hotfXp).level < hotf) c.m.hotfXp += 500; return itemPath(c, 'TORRHUS_TALISMAN', { market: false, price: () => 0, npc: () => 0, liquid: 1e9, stage: { index: 3, branches: {} } }); };
  assert.match(at(3).reason || '', /Miria — на острове Torrhus Canyon, он откроется с Heart of the Forest 4/);
  assert.doesNotMatch(at(4).reason || '', /Torrhus Canyon/);
});

test('npcTrade: закрытый продавец — не в счёт, продавец из Hub лучше того, что на 30 монет дешевле, но на другом острове', () => {
  const own = () => false;
  assert.equal(npcTrade('FISHING_ROD', cat, { own }).steps[0].npc, 'FISHING_MERCHANT_NPC');
  assert.equal(npcTrade('FISHING_ROD', cat, { own, open: npc => npc !== 'FISHING_MERCHANT_NPC' }).steps[0].npc, 'RESEARCHER_RIBERY_NPC');
  assert.equal(npcTrade('FISHING_ROD', cat, { own, open: () => false }), null);
});

test('Ironman: Backwater Armor — раньше Shark Scale (Sponge Armor для неё — 614 тыс. Sponge), Sorrow Armor на HotM 6 — раньше более долгой Divan\'s', () => {
  const armor = steps({ fishing: 20, mode: 'ironman' })['fishing-armor'];
  assert.match(armor.title, /Backwater Armor/);
  assert.equal(armor.cost, undefined, 'цены аукциона у Ironman нет');
  const m = fisher({ mode: 'ironman', skills: { mining: 45 }, own: set('GLACITE') });
  m.mining = { ...m.mining, hotm: { ...m.mining.hotm, level: 6 } };
  const out = [];
  ladderRules(makeCtx(m, null, null, { price: () => 0, itemName: id => cat.items[id]?.name }), s => out.push(s), { ladders: [ladder('mining-armor')] });
  assert.match(out[0].title, /Divan/);
});

test('акулы — только на Fishing Festival: Ironman не получает Rod of the Sea шагом «сейчас», а причина названа', () => {
  const own = [...set('SPONGE'), 'LEGEND_ROD'], o = { style: 'smart', liquid: 5e6, stage: { branches: { fishing: { index: 2 } }, index: 2 }, price: () => 0, npc: () => 0 };
  const iron = feasibility(ctxOf({ fishing: 24, own, mode: 'ironman', purse: 5e6 }), 'item:ROD_OF_THE_SEA', { ...o, market: false });
  assert.equal(iron.ok, false);
  assert.match(iron.reason, /Shark Fin: \S+ \S+( \S+)? появляется только во время Fishing Festival/);
  const v = route({ fishing: 24, own, mode: 'ironman', purse: 5e6 });
  assert.ok(!v.now.some(s => s.id === 'item:ROD_OF_THE_SEA'));
  // с рынком: в стоимость материалов своя Rod of Legends не входит
  const rich = feasibility(ctxOf({ fishing: 24, own, purse: 5e6 }), 'item:ROD_OF_THE_SEA', { ...o, market: true, price: id => PRICE[id] || 0 });
  assert.match(plain(rich.reason), /материалы стоят ~20,93 млн монет, сейчас столько нет; купить — ~27 млн/);
  // «откуда» берёт условие из справочника — своих списков мобов нет
  assert.match(mobContext('GREAT_WHITE_SHARK_SC', 'Great White Shark').event, /Только во время Fishing Festival/);
  assert.match(mobContext('GRIM_REAPER_SC', 'Grim Reaper').event, /Spooky Festival и по часу до и после/);
  assert.equal(mobContext('MAGMA_SLUG_SC', 'Magma Slug').event, undefined);
});

test('«Путь»: удочка — не место дропа, готовая вещь не дороже материалов — одна цена, заметка ступени — целиком', () => {
  const v = route({ fishing: 28, own: [...set('SPONGE'), 'LEGEND_ROD', 'STARTER_LAVA_ROD'], mode: 'ironman', purse: 5e6 });
  const slug = v.now.find(s => s.id === 'item:SLUG_BOOTS');
  assert.match(JSON.stringify(slug.acquire), /Дроп: /);
  assert.doesNotMatch(JSON.stringify(slug.acquire), /Starter Lava Rod/);
  const why = [...v.now, ...v.skipped].flatMap(s => (s.why || []).map(w => w.why)).filter(Boolean);
  for (const l of ['fishing-armor', 'fishing-rod', 'fishing-lava-rod'].map(ladder)) for (const t of l.tiers) {
    const s = v.now.find(x => x.id === `item:${t.ids?.[0] || `${t.set}_HELMET`}`);
    if (s) assert.ok(why.some(w => w.toLowerCase().includes((Object.values(t.from || {}).find(f => w.toLowerCase().includes(f.toLowerCase())) || t.note).toLowerCase())), `${s.id}: ${s.why.map(w => w.why)}`);
  }
});

test('«Путь»: удочка и броня по карману — раньше уровней и званий, дешёвое первым; Starter Lava Rod дарит Odger — цены нет', () => {
  const order = (o, ...ids) => { const now = route(o).now.map(s => s.id), at = ids.map(id => now.findIndex(x => x === id || x.replace(/:\d+$/, '') === id)); assert.ok(at.every(i => i >= 0), `${ids} — ${now}`); return at; };
  const inOrder = at => assert.deepEqual(at, [...at].sort((a, b) => a - b));
  inOrder(order({ fishing: 12, purse: 5e6 }, 'item:STARTER_LAVA_ROD', 'item:CHALLENGE_ROD', 'item:BACKWATER_HELMET', 'skill:fishing'));
  inOrder(order({ fishing: 40, purse: 60e6 }, 'item:STARTER_LAVA_ROD', 'item:HELLFIRE_ROD', 'trophy:novice'));
  const rod = route({ fishing: 12, purse: 5e6 }).now.find(s => s.id === 'item:STARTER_LAVA_ROD');
  assert.deepEqual([rod.cost, rod.how, rod.time], [null, 'gift', 'минуты']);
  // на Stranded Odger приходит через Island NPCs и удочку продаёт: бесплатная — только на Crimson Isle
  cat.nodes['npc:ODGER_NPC'].strandedMenu = 'Fishing 20'; // npc-facts.json; в срезе справочника этого поля нет
  const alone = route({ fishing: 20, purse: 5e6, mode: 'island' }).now.find(s => s.id === 'item:STARTER_LAVA_ROD');
  assert.deepEqual([alone.cost, alone.how], [10000, 'buy']);
});

test('питомцы Trophy Fishing — только тем, кто ловит Trophy Fish: нужна лавовая удочка или улов', () => {
  const has = o => playerPets(ctxOf(o)).some(l => l.key === 'trophy');
  assert.equal(has({ fishing: 30, own: ['ROD_OF_THE_SEA'] }), false);
  assert.equal(has({ fishing: 30, own: ['STARTER_LAVA_ROD'] }), true);
  assert.equal(has({ fishing: 30, trophies: 12 }), true);
});

test('гайд Fishing: те же шаги, что в «Что делать»; Topaz Rod целью не ставит, Starter Lava Rod — когда до Odger можно дойти, у Ironman без цен аукциона', () => {
  const guide = (o, price = PRICE) => buildGuide('fishing', fisher(o), {}, { priceOf: id => price[id] || 0, catalog: cat, itemName: id => cat.items[id]?.name });
  const block = (g, key) => g.sections.flatMap(s => s.view?.slots || []).find(x => x.key === key);
  const rich = guide({ fishing: 36, own: [...set('SPONGE'), 'STARTER_LAVA_ROD'], purse: 5e6 });
  assert.notEqual(rich.status, 'error', rich.summary);
  assert.equal(block(rich, 'armor').next.id, 'THUNDER_CHESTPLATE');
  assert.equal(block(rich, 'lava').next.id, 'MAGMA_ROD');
  assert.ok(rich.next.some(n => /Thunder Armor/.test(n.title)));
  // Fishing 20 и Backwater: дальше Shark Scale, а не Salmon, Sponge или Diver's
  assert.equal(block(guide({ fishing: 20, own: set('BACKWATER') }), 'armor').next.id, 'SHARK_SCALE_CHESTPLATE');
  // Topaz Rod — необязательная: своя Topaz Rod на Fishing 20 цель не двигает — это Magma Rod
  assert.equal(block(guide({ fishing: 28, own: ['POLISHED_TOPAZ_ROD'] }), 'lava').next.id, 'MAGMA_ROD');
  // Combat 24 — Crimson Isle открыт, Odger рядом; с Combat 10 до него не дойти
  const starter = g => g.next.some(n => n.item === 'STARTER_LAVA_ROD');
  assert.equal(starter(guide({ fishing: 12 })), true);
  assert.equal(starter(guide({ fishing: 12, skills: { combat: 10 } })), false);
  const iron = guide({ fishing: 30, own: [...set('SPONGE'), 'MAGMA_ROD'], mode: 'ironman' });
  for (const key of ['armor', 'lava', 'water']) assert.ok(!(block(iron, key)?.next?.price > 0), `${key}: ${JSON.stringify(block(iron, key)?.next)}`);
});
