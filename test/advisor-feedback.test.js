// Отзыв игрока о плане «Что делать» (29.11.2026): нужные по ситуации вещи, кинжалы Blaze, неподъёмные покупки
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildRoadmap } from '../src/advisor/index.js';
import { ownercatMember } from './fixtures/ownercat.js';

const run = (m, gear, prices = {}) => buildRoadmap(m, null, gear, { price: id => prices[id] || 0, constants: {}, itemName: id => id.toLowerCase() });

test('«Без дела лежит»: Summoning Ring, Power Orb и топор не считаются лишними', () => {
  const m = ownercatMember();
  const topItems = [
    { id: 'SUMMONING_RING', name: 'Summoning Ring', type: 'ACCESSORY', where: 'Backpack 1', value: 11_670_000 },
    { id: 'MANA_FLUX_POWER_ORB', name: 'Mana Flux Power Orb', type: 'DEPLOYABLE', where: 'Backpack 10', value: 10_840_000 },
    { id: 'HELIX_CHOPPER', name: 'Moonglade Helix Chopper', type: 'AXE', where: 'Backpack 11', value: 10_650_000 },
    { id: 'NECRON_HANDLE', name: 'Necron\'s Handle', type: '', where: 'Backpack 2', value: 300_000_000 },
  ];
  const s = run(m, { topItems }).find(x => x.id === 'money-idle');
  assert.ok(s, 'материал без дела остаётся в совете');
  assert.equal(s.how.length, 1, s.how.join('\n'));
  assert.match(s.how[0], /Necron/);
});

test('Blaze: есть победы на T2+ — кинжалы Firedust / Twilight купить не советуем', () => {
  const m = ownercatMember();
  m.slayers.blaze = { ...(m.slayers.blaze || {}), level: 3, xp: 1000, maxLevel: 9, kills: { 1: 10, 2: 20, 3: 4 } };
  const steps = run(m, { topItems: [] }, { FIREDUST_DAGGER: 500_000, MAWDUST_DAGGER: 500_000 });
  const g = steps.find(x => x.id === 'gear-blaze-slayer-weapon');
  assert.ok(!g || !/Firedust/.test(g.title), g?.title);
});

test('Drill: Divan\'s Drill за 2 млрд при 7 млн на руках не советуем — следующий доступный тир', () => {
  const m = ownercatMember();
  m.purse = 2_000_000; m.bank = 5_000_000; m.personalBank = 0;
  m.inv.enderChest = (m.inv.enderChest || []).filter(i => i?.id !== 'DIVAN_DRILL');
  m.inv.inventory = [...(m.inv.inventory || []), { id: 'TITANIUM_DRILL_1', name: 'Titanium Drill DR-X355', rarity: 'RARE' }];
  const prices = { DIVAN_DRILL: 2_170_000_000, TITANIUM_DRILL_3: 15_000_000, GEMSTONE_DRILL_3: 12_000_000 };
  const g = run(m, { topItems: [], networth: { total: 4_000_000_000 } }, prices).find(x => x.id === 'gear-mining-drill');
  assert.ok(g, 'шаг про бур есть');
  assert.ok(!/Divan/.test(g.title), g.title);
});
