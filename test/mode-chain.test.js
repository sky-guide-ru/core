// Профили без рынка и Stranded: цепочки крафтов в лестницах снаряжения, «как получить» цели плана по режиму,
// «Заработок» без Bazaar и советы Blaze Slayer на своём острове (правки после проверки части 4, advice-audit-1224)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { setCatalog as setLinkCatalog } from '../src/plan/catalog-link.js';
import { ladderTarget, ladderRules } from '../src/advisor/lib/rules/gear.js';
import { GEAR_LADDERS } from '../src/catalog/gear.js';
import { makeCtx } from '../src/advisor/lib/util.js';
import { CONTROL_PROFILES } from '../src/catalog/control-profiles.js';
import { profileMode } from '../src/lib/profile-mode.js';

const profile = (id, gameMode) => {
  const m = CONTROL_PROFILES.find(p => p.id === id).member();
  return gameMode === undefined ? m : { ...m, gameMode, mode: profileMode(gameMode) };
};

test('без рынка ступень, которую крафтят из прошлой, не перескакивается', () => {
  // мини-справочник: часть BBB крафтится из части AAA (как Cropie Armor из Tater Armor), CCC — сама по себе
  const items = {}, sources = { 'craft:AAA': { kind: 'craft', inputs: [{ id: 'WHEAT', count: 64 }] } };
  for (const sl of ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS']) {
    items[`AAA_${sl}`] = { sources: ['craft:AAA'] };
    items[`BBB_${sl}`] = { sources: [`craft:BBB_${sl}`] };
    sources[`craft:BBB_${sl}`] = { kind: 'craft', inputs: [{ id: 'CROPIE', count: 20 }, { id: `AAA_${sl}`, count: 1 }] };
  }
  setLinkCatalog({ items, sources, nodes: {} });
  try {
    const ladder = { id: 'test-armor', cat: 'Garden', kind: 'armor', titleRu: 'Тест', tiers: [{ set: 'AAA', name: 'A', note: 'a' }, { set: 'BBB', name: 'B', note: 'b' }] };
    const iron = makeCtx(profile('early', 'ironman'), null, null, {});
    const normal = makeCtx(profile('early'), null, null, {});
    assert.equal(iron.market, false);
    assert.equal(ladderTarget(iron, ladder), 0, 'без рынка — сначала A: из неё крафтят B');
    assert.equal(ladderTarget(normal, ladder), 1, 'с рынком B можно купить сразу');
    // ступень, которую крафтят не из прошлой, без рынка доступна сразу
    const free = { ...ladder, tiers: [ladder.tiers[0], { set: 'CCC', name: 'C', note: 'c' }] };
    assert.equal(ladderTarget(iron, free), 1);
  } finally { setLinkCatalog(null); }
});

test('без рынка бур — по цепочке Forge: ступень берётся сразу, только если у неё есть вариант с нуля', () => {
  // рецепты Forge по справочнику (NEU): Divan's Drill — из Titanium Drill DR-X655, DR-X655 — из DR-X555 и т. д.; Titanium Drill DR-X355,
  // Ruby Drill TX-15 и Mithril Drill SX-R226 — без бура; Topaz Drill KGR-12 — из Gemstone Drill LT-522
  const F = {
    MITHRIL_DRILL_1: ['Mithril Drill SX-R226'], MITHRIL_DRILL_2: ['Mithril Drill SX-R326', 'MITHRIL_DRILL_1'],
    GEMSTONE_DRILL_1: ['Ruby Drill TX-15'], GEMSTONE_DRILL_2: ['Gemstone Drill LT-522', 'GEMSTONE_DRILL_1'], GEMSTONE_DRILL_3: ['Topaz Drill KGR-12', 'GEMSTONE_DRILL_2'],
    TITANIUM_DRILL_1: ['Titanium Drill DR-X355'], TITANIUM_DRILL_2: ['Titanium Drill DR-X455', 'TITANIUM_DRILL_1'], TITANIUM_DRILL_3: ['Titanium Drill DR-X555', 'TITANIUM_DRILL_2'],
    GEMSTONE_DRILL_4: ['Jasper Drill X', 'GEMSTONE_DRILL_3'], TITANIUM_DRILL_4: ['Titanium Drill DR-X655', 'TITANIUM_DRILL_3'], DIVAN_DRILL: ["Divan's Drill", 'TITANIUM_DRILL_4'],
  };
  const items = {}, sources = {};
  for (const [id, [name, from]] of Object.entries(F)) {
    items[id] = { name, sources: [`forge:${id}`] };
    sources[`forge:${id}`] = { kind: 'forge', inputs: [{ id: 'REFINED_MITHRIL', count: 3 }, ...(from ? [{ id: from, count: 1 }] : [])] };
  }
  setLinkCatalog({ items, sources, nodes: {} });
  try {
    const l = GEAR_LADDERS.ladders.find(x => x.id === 'mining-drill');
    const m = profile('mid', 'ironman');
    m.mining = { ...m.mining, hotm: { ...m.mining.hotm, level: 7 } };
    m.skills = { ...m.skills, mining: { ...m.skills.mining, level: 30 } }; // шаг про бур — с Mining 30 (gear.js relevant)
    const ctx = makeCtx(m, null, null, { itemName: id => items[id]?.name });
    assert.equal(ctx.market, false);
    assert.ok(![...ctx.owned.keys()].some(id => /DRILL/.test(id)), 'у профиля нет бура');
    const at = i => l.tiers[i].ids;
    assert.ok(at(3).includes('TITANIUM_DRILL_1') && at(5).includes('DIVAN_DRILL'));
    assert.equal(ladderTarget(ctx, l), 3, 'Divan\'s Drill и DR-X655 куют из прошлого бура — цель ступень с DR-X355');
    const steps = [];
    ladderRules(ctx, s => steps.push(s));
    const st = steps.find(s => s.id === 'gear-mining-drill');
    assert.match(st.title, /начни с Titanium Drill DR-X355$/);
    assert.match(st.why, /Дальше по цепочке крафтов — до Divan's Drill/);
    // свой Titanium Drill DR-X555: следующий — DR-X655 из него (а не Jasper Drill из Topaz Drill); крафт съедает старый бур — «продать» не пишем
    const own = makeCtx(m, null, null, { itemName: id => items[id]?.name });
    own.owned.set('TITANIUM_DRILL_3', [{ id: 'TITANIUM_DRILL_3' }]);
    assert.equal(ladderTarget(own, l), 4);
    const up = [];
    ladderRules(own, s => up.push(s));
    const st2 = up.find(s => s.id === 'gear-mining-drill');
    assert.match(st2.title, /→ Titanium Drill DR-X655$/);
    assert.doesNotMatch(st2.how.join(' | '), /можно продать/);
    // с рынком Divan's Drill можно купить сразу (цены нет — по карману)
    assert.equal(ladderTarget(makeCtx({ ...m, gameMode: 'normal', mode: profileMode('normal') }, null, null, {}), l), 5);
  } finally { setLinkCatalog(null); }
});

test('«Что делать» на Stranded: «как получить» без закрытых островов, NPC — через Island NPCs', async () => {
  const plan = await import('../src/plan/index.js');
  const { placeOf, placeClosed } = await import('../src/catalog/modes.js');
  const cat = JSON.parse(fs.readFileSync(new URL('./fixtures/plan-catalog.json', import.meta.url), 'utf8'));
  // вики Stranded/NPCs: Odger вызывается через Island NPCs с Fishing 20 (в справочнике — npc-facts.json strandedMenu)
  cat.nodes['npc:ODGER_NPC'].strandedMenu = 'Fishing 20';
  plan.setCatalog(cat);
  const m = profile('stranded');
  const v = plan.planView(makeCtx(m, null, null, {}), { focus: 'fishing' });
  const rod = v.now.find(s => s.id === 'item:STARTER_LAVA_ROD');
  assert.ok(rod, 'цель Starter Lava Rod в ветке Fishing');
  assert.deepEqual(rod.acquire.map(a => a.title.ru), ['Odger: SkyBlock Menu → Island NPCs (условие: Fishing 20)']);
  for (const d of v.directions || []) {
    for (const s of plan.planView(makeCtx(m, null, null, {}), { focus: d.id }).now) {
      for (const a of s.acquire || []) assert.ok(!placeClosed(placeOf(a.from) || a.from, 'island', cat), `${s.id}: ${a.from}`);
    }
  }
  // обычный профиль: Odger на Crimson Isle, первая удочка — в подарок
  const norm = plan.planView(makeCtx(profile('stranded', 'normal'), null, null, {}), { focus: 'fishing' }).now.find(s => s.id === 'item:STARTER_LAVA_ROD');
  if (norm) assert.match(norm.acquire[0].title.ru, /^Odger на Crimson Isle даёт первую удочку бесплатно/);
});

test('Blaze Slayer на Stranded: совет не прячется, бой — на своём острове', async () => {
  const { buildRoadmap } = await import('../src/advisor/index.js');
  const m = profile('stranded');
  // Voidgloom T3 пройден — Blaze открыт; на Stranded Inferno Demonlord бьют на своём острове (вики Stranded/Collections, Chili Pepper)
  m.slayers.enderman = { ...m.slayers.enderman, level: 5, kills: { 1: 5, 2: 5, 3: 10, 4: 0, 5: 0 } };
  m.slayers.blaze = { ...m.slayers.blaze, level: 0, xp: 0, xpForNext: 10, kills: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } };
  const blaze = buildRoadmap(m, null, null, []).find(s => s.id === 'slayer-blaze');
  assert.ok(blaze, 'шаг Blaze Slayer есть');
  assert.match(blaze.how.join(' | '), /бой на своём острове/);
  assert.doesNotMatch(blaze.how.join(' | '), /Crimson Isle/);
});

test('Заработок без рынка: осколков «на Bazaar» нет; Zealot на Stranded — со своей причиной', async () => {
  const { moneyMethods } = await import('../src/analysis/money.js');
  const ctx = { bazaar: new Map(), bin: new Map(), items: new Map(), npc: new Map(), sold: null, history: {}, binHistory: {}, tax: 0, now: Date.now() };
  const ids = m => moneyMethods(m, ctx).map(x => x.id);
  for (const gm of ['ironman', 'island', 'bingo']) {
    const list = ids({ gameMode: gm, skills: { combat: { level: 30 } } });
    assert.ok(!list.includes('hunting-shards') && !list.includes('shards-combat'), gm);
  }
  assert.ok(ids({ skills: { combat: { level: 30 } } }).includes('hunting-shards'), 'с рынком — есть');
  const z = moneyMethods({ gameMode: 'island', skills: { combat: { level: 30 } } }, ctx).find(x => x.id === 'mobs-zealot');
  assert.equal(z.available, false);
  assert.ok(z.reqs.some(r => /Zealot появляются на своём острове с Combat 16/.test(r.text)));
});
