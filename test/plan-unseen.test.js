// Чего в профиле не видно — «не знаем», а не «нет»: закрытый Inventory API и не пришедшие данные Garden. И порядок быстрых шагов в своей ветке.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { makeCtx } from '../src/advisor/lib/util.js';
import { ladderRules } from '../src/advisor/lib/rules/gear.js';
import { setCatalog, planView, stateOf } from '../src/plan/index.js';
import { CONTROL_PROFILES } from '../src/catalog/control-profiles.js';

const cat = JSON.parse(fs.readFileSync(new URL('./fixtures/plan-catalog.json', import.meta.url), 'utf8'));
setCatalog(cat);
const nameOf = id => cat.items[id]?.name || id;
const base = id => structuredClone(CONTROL_PROFILES.find(p => p.id === id).member());
/** Игрок, выключивший Inventory API: ни инвентаря, ни брони, ни сундуков, ни сумки аксессуаров — но уровни видны */
const closed = id => { const m = base(id); m.inv = { apiDisabled: true, inventory: [], armor: [], equipment: [], wardrobeSets: [], talismans: [], enderChest: [], backpacks: [] }; return m; };
const ctxOf = (m, o = {}) => makeCtx(m, null, null, { price: () => 1e6, itemName: nameOf, ...o });
const FOCUS = ['combat', 'mining', 'farming', 'fishing', 'foraging', 'accessories'];
const steps = (m, o = {}) => FOCUS.flatMap(focus => planView(ctxOf(m), { focus, max: 200, ...o }).now);

test('закрытый инвентарь: вещь не видна — это «не знаем», а не «ещё не взял»', () => {
  const m = closed('late'), ctx = ctxOf(m);
  for (const id of ['item:JASPER_DRILL_4', 'item:SORROW_HELMET', 'item:VOIDWALKER_KATANA', 'item:SPEED_TALISMAN', 'item:NECROMANCER_LORD_HELMET']) {
    const st = stateOf(ctx, id);
    assert.equal(st.done, false, id); assert.equal(st.kind, 'untracked', id);
    assert.notEqual(stateOf(ctxOf(base('late')), id).kind, 'untracked', `${id}: инвентарь открыт`);
  }
  // то, что видно и без инвентаря, проверяется как раньше
  assert.equal(stateOf(ctx, 'skill:combat:10').done, true);
  const shown = steps(m).filter(s => /^item:/.test(s.id) && !/;\d$/.test(s.id));
  assert.deepEqual(shown.map(s => s.id), [], 'вещей, которых не видно, «Путь» покупать не зовёт');
  assert.ok(steps(base('late')).some(s => /^item:/.test(s.id) && !/;\d$/.test(s.id)), 'у открытого инвентаря вещи в шагах есть');
});

test('закрытый инвентарь: в советах нет «начни с …», пока ни одной вещи линейки не видно', () => {
  const titles = m => { const out = []; ladderRules(ctxOf(m), x => out.push(x.title)); return out; };
  assert.ok(titles(base('mid')).some(t => /начни с/.test(t)), titles(base('mid')).join('\n'));
  assert.deepEqual(titles(closed('mid')).filter(t => /начни с/.test(t)), []);
});

test('Garden: уровень не пришёл, а Copper есть — Garden открыт, уровни не выдумываем', () => {
  const m = base('mid');
  m.garden = { copper: 4000 };
  assert.equal(stateOf(ctxOf(m), 'island:garden').done, true);
  assert.equal(stateOf(ctxOf(m), 'garden:2').kind, 'untracked');
  assert.ok(!steps(m, { focus: 'farming' }).some(s => /^garden:|garden_plots/.test(s.id)));
  m.garden = { copper: 0, experience: 0, unlockedPlots: 0 };
  assert.equal(stateOf(ctxOf(m), 'island:garden').done, false);
  assert.notEqual(stateOf(ctxOf(m), 'garden:2').kind, 'untracked');
});

test('что делается за минуты — первым в своей ветке: powder в перки, пустые слоты Equipment по карману', () => {
  const m = base('mid'), legacy = [
    { id: 'hotm-powder', cat: 'Mining', title: 'Вложи powder в перки HotM: ~1 000 000', why: 'Пока powder лежит, он ничего не даёт', effort: 'минуты' },
    { id: 'gear-equipment', cat: 'Снаряжение', title: 'Заполни пустые слоты экипировки: 4 из 4', why: 'Статы так же, как у брони', effort: 'минуты', cost: 4e6 },
  ];
  const lane = (focus, branch, liquid) => { m.purse = liquid; m.personalBank = 0; m.bank = null; return planView(ctxOf(m), { focus, max: 200, legacy }).now.filter(s => s.branch === branch).map(s => s.id); };
  assert.equal(lane('mining', 'mining', 5e6)[0], 'feature:hotm_powder');
  assert.equal(lane('combat', 'combat', 5e6)[0], 'feature:equipment_slots', 'не в Accessories, а в Combat');
  assert.notEqual(lane('combat', 'combat', 1e6)[0], 'feature:equipment_slots', 'не по карману — не первым');
});

test('вещь по карману и победа над T5 — раньше сотен боссов T4 до следующего уровня Slayer', () => {
  const tiers = [1, 2, 3, 4, 5].map(tier => ({ tier, open: true, verdict: tier < 5 ? 'proven' : 'ok', kills: tier < 5 ? 50 : 0, attempts: 0 }));
  const lane = (cls, bow) => {
    const m = base('late');
    m.purse = 50e6; m.personalBank = 0; m.bank = null; m.dungeons.selectedClass = cls;
    m.inv = { ...m.inv, inventory: bow ? [{ id: bow, name: bow, lore: [], enchants: {} }] : [] };
    for (const k of ['spider', 'enderman']) m.slayers[k] = { ...m.slayers[k], level: 7, xp: 1e5, xpForNext: 4e5, kills: { 1: 20, 2: 20, 3: 50, 4: 100 } };
    return planView({ ...ctxOf(m, { price: () => 2e6 }), kit: () => ({}) }, { focus: 'combat', max: 200, slayerPlanFn: () => ({ farm: { tier: 4, xp: 500 }, tiers }) }).now.filter(s => s.branch === 'slayers');
  };
  const l = lane('berserk'), at = (list, id) => list.findIndex(s => s.id === id), grind = l.findIndex(s => /^slayer:/.test(s.id) && s.time === 'долго');
  assert.ok(grind > 0 && at(l, 'slayer:spider:8') >= grind, l.map(s => `${s.id} ${s.time}`).join('\n'));
  assert.ok(at(l, 'slayer_boss:spider:5') >= 0 && at(l, 'slayer_boss:spider:5') < grind, 'T5 даёт втрое больше опыта, чем T4');
  const bought = l.filter(s => /^item:/.test(s.id) && s.time === 'минуты');
  assert.ok(bought.length > 0 && bought.every(s => l.indexOf(s) < grind), 'что можно купить сейчас — до фарма');
  // лучнику с Terminator катана против Voidgloom Seraph не нужна, а меч против Revenant Horror нужен: босс к стрелам иммунен
  const archer = lane('archer', 'TERMINATOR'), slayer = archer.findIndex(s => /^slayer:/.test(s.id) && s.time === 'долго');
  assert.ok(at(archer, 'item:AXE_OF_THE_SHREDDED') >= 0 && at(archer, 'item:AXE_OF_THE_SHREDDED') < slayer, archer.map(s => s.id).join(' '));
  assert.ok(at(archer, 'item:ATOMSPLIT_KATANA') > slayer);
  const noBow = lane('archer', 'JUNGLE_AXE');
  assert.ok(at(noBow, 'item:ATOMSPLIT_KATANA') < noBow.findIndex(s => /^slayer:/.test(s.id) && s.time === 'долго'), 'без Juju Shortbow и Terminator стрелы на Voidgloom не действуют');
});

test('совет «меч можно не брать, есть лук» — только про босса, которого лук ранит', () => {
  const m = base('late'), out = [];
  m.inv = { ...m.inv, inventory: [{ id: 'TERMINATOR', name: 'Terminator', lore: [], enchants: {} }] };
  ladderRules(ctxOf(m), s => out.push(s), { all: true });
  const has = id => /лук — свой стиль/.test(JSON.stringify(out.find(s => s.id === `gear-${id}`) || assert.fail(id)));
  assert.equal(has('ender-slayer-weapon'), true, 'Voidgloom Seraph: стрелы Terminator действуют');
  assert.equal(has('zombie-slayer-weapon'), false, 'Revenant Horror к стрелам иммунен');
});
