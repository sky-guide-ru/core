import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chocolateAdvice, PRESTIGES } from '../src/analysis/chocolate.js';
import { factorySpeed, waitText, shopView, prestigeView, milestonesView, rabbitsView, SHOP, FACTION_TIERS } from '../src/guides/chocolate-view.js';
import guide from '../src/guides/chocolate.js';

const HOP = { rarities: {
  common: { rabbits: ['able', 'baby'], chocolate: 1, multiplier: 0.002 }, uncommon: { rabbits: ['abi'], chocolate: 2, multiplier: 0.003 },
  rare: { rabbits: [], chocolate: 4, multiplier: 0.004 }, epic: { rabbits: [], chocolate: 10, multiplier: 0.005 },
  legendary: { rabbits: ['apollo'], chocolate: 0, multiplier: 0.02 }, mythic: { rabbits: ['dante', 'sigma', 'zeta'], chocolate: 0, multiplier: 0 },
  divine: { rabbits: ['vega'], chocolate: 0, multiplier: 0.025 },
}, special: { dante: { chocolate: 50, multiplier: 0 }, sigma: { chocolate: 0, multiplier: 0 } }, prestigeMultipliers: { 1: 0, 2: 0.1, 3: 0.25 }, talisman: { NIBBLE_CHOCOLATE_STICK: 10 } };
const ctx = { catalog: null, m: {}, has: () => false, adv: { opts: { constants: { hoppity: { hoppity: HOP } } } } };

test('шоколад: потолок Chocolate по уровням как на вики (сентябрь 2026)', () => {
  assert.deepEqual(Object.values(PRESTIGES).map(p => p.maxChocolate), [500e6, 1.2e9, 5e9, 25e9, 50e9, 100e9]);
  assert.equal(FACTION_TIERS.length, 5);
  assert.equal(SHOP.find(x => x[0] === 'DARK_CACAO_TRUFFLE')[4], 3);
});

test('шоколад: скорость фабрики складывается из сотрудников, кроликов, Mythic и Coach', () => {
  const ch = { prestige: 2, employees: { rabbit_bro: 100, rabbit_cousin: 50 }, found: ['able', 'abi', 'apollo', 'dante', 'sigma'], rabbits: 5, coach: 10 };
  const a = chocolateAdvice(ch);
  const sp = factorySpeed(ctx, ch, a, HOP);
  assert.equal(sp.known, true);
  // 100 + 100 сотрудники, +1 +2 кролики, +50 Dante, Sigma: 5 × 2 Mythic
  assert.equal(sp.base, 263);
  assert.ok(Math.abs(sp.mult - (1 + 0.1 + 0.002 + 0.003 + 0.02 + 0.1)) < 1e-9);
  assert.equal(sp.byRarity.mythic.found, 2);
  assert.equal(waitText(3600 * 10, 1), '10 ч');
  assert.equal(waitText(100, 0), '');
});

test('шоколад: имена кроликов не совпали со списком — скорость не показываем', () => {
  const ch = { prestige: 1, employees: {}, found: ['r1', 'r2'], rabbits: 2 };
  assert.equal(factorySpeed(ctx, ch, chocolateAdvice(ch), HOP).known, false);
});

test('шоколад: блоки отмечают своё место и закрытое по уровню', () => {
  const ch = { prestige: 2, employees: {}, found: ['able'], rabbits: 1, sincePrestige: 5e8, total: 6e8, chocolate: 1e8 };
  const a = chocolateAdvice(ch);
  const sp = factorySpeed(ctx, ch, a, HOP);
  const pv = prestigeView(ch, a);
  assert.equal(pv.items[1].chip.text, 'ты здесь');
  assert.equal(pv.items[2].state, 'next');
  const shop = shopView(ctx, ch, a, sp);
  assert.equal(shop.items.find(i => i.key === 'ZORROS_CAPE').state, 'off');
  assert.equal(shop.items.find(i => i.key === 'EGGLOCATOR').state, undefined);
  const ms = milestonesView([{ amount: 1e8, rabbit: 'A' }, { amount: 1e9, rabbit: 'B' }], 6e8, sp);
  assert.deepEqual(ms.items.map(i => i.state), ['done', 'next']);
  const rv = rabbitsView(a, sp, HOP);
  assert.equal(rv.items[0].value, '1 / 2');
  assert.equal(rv.items.find(i => i.key === 'divine').state, 'off');
});

test('шоколад: гайд без фабрики показывает справочные блоки без личных отметок', () => {
  const g = guide.build({ extras: {} }, ctx);
  assert.equal(g.status, 'start');
  const news = g.sections.map(s => s.news);
  for (const k of ['how', 'prestige', 'employees', 'upgrades', 'rabbits', 'hunt', 'stray', 'cf-milestones', 'shop', 'boosts']) assert.ok(news.includes(k), k);
  assert.ok(!news.includes('cf-stats'));
  assert.ok(g.sections.find(s => s.news === 'prestige').view.items.every(i => !i.state && !i.chip));
  assert.ok(g.sections.find(s => s.news === 'shop').view.items.every(i => i.state !== 'off'));
});

test('шоколад: гайд с фабрикой собирает все блоки', () => {
  const ch = { prestige: 6, employees: { rabbit_bro: 220 }, found: ['able', 'rogue'], rabbits: 2, total: 3e11, chocolate: 9e10, sincePrestige: 4e10, timeTower: 15, shopSpent: 1e9, coach: 20, shrine: 20, hitmanSlots: 28, barn: 30, clickUpgrades: 40 };
  const g = guide.build({ extras: { chocolate: ch } }, ctx);
  assert.equal(g.level.value, 6);
  assert.ok(g.sections.every(s => s.view && s.news), 'у каждой секции плитки и якорь новости');
  assert.equal(g.sections.find(s => s.news === 'upgrades').view.items.find(i => i.key === 'click').value, '10 / 10');
});
