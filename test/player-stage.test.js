// Этап игрока — свой у каждого занятия; «по силам ли» считает весь путь; ступени лестниц — по порядку.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { makeCtx } from '../src/advisor/lib/util.js';
import { setCatalog, planView, playerStage, MILESTONES } from '../src/plan/index.js';
import { stageIn, combatStage } from '../src/plan/stage.js';
import { feasibility, farmHours, bidFor, waitDays, LONG_FARM_HOURS } from '../src/plan/feasible.js';
import { ladderGoals } from '../src/plan/ladders.js';
import { ladderSkips } from '../src/advisor/lib/rules/gear.js';
import { GEAR_LADDERS, tierGoalItem } from '../src/catalog/gear.js';
import { conditionStage } from '../src/plan/catalog-link.js';
import { mobDropHours } from '../src/catalog/stage.js';
import { profileMode } from '../src/lib/profile-mode.js';
import { newbieMember } from './fixtures/newbie.js';

const cat = JSON.parse(fs.readFileSync(new URL('./fixtures/plan-catalog.json', import.meta.url), 'utf8'));
setCatalog(cat);
const lvl = (m, o) => { for (const [k, level] of Object.entries(o)) m.skills[k] = { ...m.skills[k], level, maxLevel: 60 }; return m; };
/** Игрок: скиллы, слееры, этажи, HotM, деньги, вещи, режим */
const player = ({ skills = {}, slayers = {}, f = 0, hotm = 1, kuudra = {}, rep = 0, cata = 0, own = [], coins = 0, mode = 'normal', pets = [], ...rest } = {}) => {
  const m = lvl(newbieMember(), skills);
  for (const [k, level] of Object.entries(slayers)) m.slayers[k] = { ...m.slayers[k], level, kills: { 1: 20, 2: 50, 3: level >= 5 ? 100 : 0, 4: level >= 6 ? 100 : 0 } };
  Object.assign(m, { gameMode: mode, mode: profileMode(mode), purse: coins, personalBank: 0, bank: null, pets, ...rest });
  m.dungeons.floors = Object.fromEntries(Array.from({ length: f + 1 }, (_, i) => [i, 10])); if (!f) m.dungeons.floors = {};
  m.dungeons.catacombs = { ...m.dungeons.catacombs, level: cata };
  m.mining.hotm = { ...m.mining.hotm, level: hotm };
  m.crimson = { ...m.crimson, faction: rep ? 'mage' : null, mageRep: rep, kuudra };
  m.inv = { inventory: own.map(id => ({ id, name: id, count: 1, lore: [] })), armor: [], equipment: [], wardrobeSets: [] };
  return m;
};
const ctxOf = (o, price = {}) => makeCtx(player(o), null, null, { price: id => price[id] || 0, itemName: id => cat.items[id]?.name });
const O = (o = {}) => ({ market: true, style: 'auto', price: () => 0, liquid: 0, ...o });

test('этап — свой у каждого занятия: Farming 60 не делает серединой игры в бою, Slayer 7 — рыбаком', () => {
  const farmer = playerStage(player({ skills: { farming: 60, combat: 12 } }));
  assert.equal(farmer.id, 'novice'); assert.equal(farmer.branches.combat.id, 'novice');
  assert.ok(farmer.branches.farming.index >= 3, farmer.branches.farming.id);
  const slayer = playerStage(player({ skills: { combat: 40 }, slayers: { zombie: 7 } }));
  assert.equal(slayer.branches.combat.id, 'late', 'Slayer 7 — поздняя игра, как требования вещей за Slayer 7–9');
  assert.equal(slayer.branches.fishing.index, playerStage(player()).branches.fishing.index);
  const miner = playerStage(player({ skills: { mining: 12 }, hotm: 10 }));
  assert.ok(miner.branches.mining.index > miner.branches.combat.index && miner.branches.mining.index >= 3);
  assert.equal(playerStage(player({ skills: { farming: 3 } })).branches.farming.id, 'novice', 'пустой Garden этапа не поднимает');
});

test('ветка → её этап: слееры, Kuudra и драконы — боевой, у питомцев и аксессуаров — общий', () => {
  const s = playerStage(player({ skills: { farming: 60, combat: 40 }, slayers: { zombie: 7 } }));
  for (const b of ['combat', 'slayers', 'dungeons', 'kuudra', 'dragons', 'bestiary']) assert.equal(stageIn(s, b), s.branches.combat, b);
  assert.equal(stageIn(s, 'farming'), s.branches.farming);
  for (const b of ['accessories', 'taming', 'rift']) assert.equal(stageIn(s, b), s, b);
  assert.equal(combatStage(player({ f: 5, cata: 15 })).id, 'early'); assert.equal(combatStage(player({ f: 6, cata: 20 })).id, 'mid');
});

test('этап босса Slayer, репутации и HotM — из справочника, а не своей шкалой плана', async () => {
  const { nodeInfo } = await import('../src/plan/index.js');
  for (const id of ['slayer_boss:zombie:5', 'slayer_boss:blaze:3', 'slayer_boss:enderman:4', 'hotm:7']) assert.equal(nodeInfo(id).stage, conditionStage(id), id);
  assert.equal(nodeInfo('rep:any:3000').stage, conditionStage('reputation:any:3000'));
});

test('лестницы: ступени ниже цели игрока — не шаги, следующая цель остаётся', () => {
  const drills = GEAR_LADDERS.ladders.find(l => l.id === 'mining-drill'), items = drills.tiers.map(t => tierGoalItem(drills, t));
  const own = items[2], skip = ladderSkips(ctxOf({ skills: { mining: 45 }, hotm: 7, own: [own], coins: 50e6 }));
  for (const id of items.slice(0, 2)) assert.ok(skip.has(id), `${id}: бур слабее своего ${own}`);
  assert.ok(items.slice(3).some(id => !skip.has(id)), 'дальше своего бура путь не обрывается');
  // у каждой ступени одна цель «Пути», и её вещь — та же, по которой ступень пропускают
  const goals = new Set(Object.values(ladderGoals().milestones || ladderGoals()).map(x => x.item).filter(Boolean));
  assert.ok(goals.has(items.at(-2)) || MILESTONES[`item:${items.at(-2)}`]);
});

test('обычный моб — часами, а не числом убийств: 1 на 1 000 у Zealot не «шанс мал»', () => {
  const zealot = { id: 'mob:ZEALOT_MONSTER', kind: 'mob', level: 55, island: 'combat_3' };
  assert.ok(mobDropHours(zealot, 1 / 1000) <= 2);
  assert.equal(mobDropHours({ ...zealot, condition: 'призыв' }, 1 / 1000), null, 'призванный — свой темп');
  assert.equal(mobDropHours({ ...zealot, id: 'mob:REVENANT_HORROR_3_BOSS' }, 1 / 1000), null);
});

test('награда за заход в Crystal Nucleus: Divan’s Alloy — «в среднем» и «наверняка», а не «добыть · дни»', () => {
  const r = feasibility(ctxOf({ skills: { mining: 60 }, hotm: 10 }), 'item:DIVAN_DRILL', O({ liquid: 100e6 }));
  assert.equal(r.ok, false); assert.equal(r.kind, 'odds'); assert.match(r.reason, /Divan's Alloy.*Crystal Nucleus.*наверняка/);
});

test('Dark Auction: купить ставкой — деньги и доля аукционов; за Motes и раз в год — не шаг', () => {
  const iron = ctxOf({ mode: 'ironman', coins: 80e6 });
  const o = { price: id => ({ WITHER_ARTIFACT: 66e6 })[id] || 0 };
  const bid = bidFor(iron, 'WITHER_ARTIFACT', o);
  assert.equal(bid.coins, 66e6); assert.ok(Math.abs(bid.hours - 1 / 0.3211) < 0.01, 'выходит в трети аукционов');
  assert.equal(bidFor(iron, 'WITHER_ARTIFACT', { price: () => 0 }).coins, 10e6, 'цены нет — не меньше первой ставки');
  assert.equal(bidFor(iron, 'SPEED_TALISMAN', o), null, 'крафт — не аукцион');
  assert.equal(feasibility(ctxOf({ mode: 'ironman', coins: 1e5 }), 'item:WITHER_ARTIFACT', O({ market: false, style: 'farm', liquid: 1e5, price: o.price })).kind, 'cost');
  const cloth = feasibility(ctxOf({ mode: 'ironman', coins: 80e6 }), 'item:PUNCHCARD_ARTIFACT', O({ market: false, style: 'farm', liquid: 80e6 }));
  assert.equal(cloth.ok, false);
});

test('ожидание — днями: значок Voter’s Badge ждёт мэров, Chocolate — за вычетом накопленного', () => {
  assert.equal(waitDays(ctxOf({}), 'VOTER_BADGE_VIP'), 10);
  assert.equal(waitDays(ctxOf({}), 'SPEED_TALISMAN'), null);
  const [id, w] = Object.entries(cat.items).map(([k, c]) => [k, c.labels?.path?.wait]).find(([, x]) => x?.chocolate) || [];
  assert.ok(id, 'в срезе есть аксессуар из Chocolate Shop');
  assert.equal(waitDays(ctxOf({}), id), w.days);
  assert.equal(waitDays(ctxOf({ extras: { chocolate: { chocolate: w.chocolate / 2 } } }), id), w.days / 2);
  assert.equal(waitDays(ctxOf({ extras: { chocolate: { chocolate: w.chocolate } } }), id), 0);
});

test('время добычи: купленные и свои части вычтены, на 256 штук денег должно хватить на все', () => {
  const via = cat.sources[cat.items.TITANIUM_DRILL_4.labels.path.via], main = via.inputs.find(i => /DRILL/.test(i.id));
  const full = farmHours(ctxOf({}), 'TITANIUM_DRILL_4', O()), mine = farmHours(ctxOf({ own: [main.id] }), 'TITANIUM_DRILL_4', O());
  assert.ok(full > LONG_FARM_HOURS && mine < full, `${full} → ${mine}`);
  const cheap = Object.fromEntries(via.inputs.map(i => [i.id, 10]));
  assert.ok(farmHours(ctxOf({}), 'TITANIUM_DRILL_4', O({ price: id => cheap[id] || 0, liquid: 1e6 })) < full);
  assert.equal(farmHours(ctxOf({}), 'TITANIUM_DRILL_4', O({ price: id => cheap[id] || 0, liquid: 5 })), full, 'денег меньше, чем на все части');
});

test('остров моба или NPC закрыт — так и сказано, с тем, что его откроет', () => {
  const r = feasibility(ctxOf({ skills: { combat: 10, fishing: 20 }, coins: 1e6 }), 'item:STARTER_LAVA_ROD', O({ liquid: 1e6 }));
  assert.equal(r.ok, false); assert.match(r.reason, /Crimson Isle.*Combat 22/);
  assert.equal(feasibility(ctxOf({ skills: { combat: 30, fishing: 20 }, coins: 1e6 }), 'item:STARTER_LAVA_ROD', O({ liquid: 1e6 })).ok, true);
});

test('рецепт, который открывает Slayer: без уровня — не шаг (Voidwalker Katana — Enderman Slayer 1)', () => {
  const of = enderman => feasibility(ctxOf({ skills: { combat: 15 }, slayers: { enderman } }), 'item:VOIDWALKER_KATANA', O({ me: 1 }));
  assert.equal(of(0).kind, 'req'); assert.equal(of(0).need, 'slayer:enderman:1');
  assert.ok(of(1).ok, of(1).reason);
});
