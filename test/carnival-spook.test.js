import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GAMES, GOALS, GOAL_TOKENS, GOAL_TICKETS, maskIndex, perkIndex, goalsView } from '../src/guides/carnival-view.js';
import { fearCooldown, shopOf, playerFear, cooldownView, FEARS, ALCHEMIST } from '../src/guides/spook-view.js';
import carnival from '../src/guides/carnival.js';
import spook from '../src/guides/spook.js';

const item = (id, extra = {}) => ({ id, name: id, sources: [`s:${id}`], ...extra });
const CAT = {
  items: {
    MASK_A: item('MASK_A', { kind: 'accessory' }), CARNIVAL_MASK_BAG: item('CARNIVAL_MASK_BAG'), OTHER: item('OTHER'),
    GREAT_SPOOK_HELMET: item('GREAT_SPOOK_HELMET', { kind: 'armor', stats: { fear: 5 } }),
    GREAT_SPOOK_RING: item('GREAT_SPOOK_RING', { kind: 'accessory', stats: { fear: 4 } }),
    GREAT_SPOOK_ARTIFACT: item('GREAT_SPOOK_ARTIFACT', { kind: 'accessory', stats: { fear: 6 } }),
  },
  sources: {
    's:MASK_A': { kind: 'npc_shop', by: 'DOUG_NPC', output: 'MASK_A', inputs: [{ id: 'SKYBLOCK_CARNIVAL_POINT', count: 500 }] },
    's:CARNIVAL_MASK_BAG': { kind: 'npc_shop', by: 'DOUG_NPC', output: 'CARNIVAL_MASK_BAG', inputs: [{ id: 'SKYBLOCK_CARNIVAL_POINT', count: 100 }] },
    's:OTHER': { kind: 'npc_shop', by: 'DOUG_NPC', output: 'OTHER', coins: 10 },
    's:GREAT_SPOOK_HELMET': { kind: 'npc_shop', by: ALCHEMIST, output: 'GREAT_SPOOK_HELMET', inputs: [{ id: 'WET_PUMPKIN', count: 1 }] },
    's:GREAT_SPOOK_RING': { kind: 'npc_shop', by: ALCHEMIST, output: 'GREAT_SPOOK_RING', inputs: [] },
    's:GREAT_SPOOK_ARTIFACT': { kind: 'npc_shop', by: ALCHEMIST, output: 'GREAT_SPOOK_ARTIFACT', inputs: [] },
  },
  nodes: {},
};
const ctxOf = (owned = []) => ({ catalog: CAT, items: {}, has: id => owned.includes(id), price: () => 0, name: id => id, adv: { opts: { constants: {} } } });

test('carnival: цели Chantelle — 15 целей, 1200 Tokens и 75 Tickets за год', () => {
  assert.equal(GOALS.length, 15);
  assert.equal(GOAL_TOKENS, 1200);
  assert.equal(GOAL_TICKETS, 75);
  for (const g of GAMES) assert.equal(GOALS.filter(x => x[0] === g.key).length, 5);
  const v = goalsView();
  assert.equal(v.items.filter(x => x.group).length, GAMES.length);
});

test('carnival: маски берутся из справочника по цене в Carnival Tokens', () => {
  const masks = maskIndex(CAT);
  assert.deepEqual(masks.map(x => x.id), ['CARNIVAL_MASK_BAG', 'MASK_A']);
  assert.equal(masks[0].bag, true);
  assert.equal(masks[1].tokens, 500);
});

test('carnival: перки Events Shop считаются из constants', () => {
  const perks = perkIndex({ carnivalTokenShops: { some_event: { a: { name: 'A', costs: [1, 2, 3] } } } });
  assert.equal(perks[0].perks[0].total, 6);
  assert.deepEqual(perkIndex(null), []);
});

test('spook: ожидание Primal Fear — 360 с минус 3 за Fear, минимум 15', () => {
  assert.equal(fearCooldown(0), 360);
  assert.equal(fearCooldown(56), 192);
  assert.equal(fearCooldown(115), 15);
  assert.equal(fearCooldown(500), 15);
  assert.equal(FEARS.length, 6);
});

test('spook: Fear игрока — вещи плюс лучший из аксессуаров', () => {
  const alch = shopOf(CAT, ALCHEMIST);
  assert.equal(alch.length, 3);
  assert.equal(playerFear(ctxOf([]), alch).fear, 0);
  assert.equal(playerFear(ctxOf(['GREAT_SPOOK_HELMET', 'GREAT_SPOOK_RING', 'GREAT_SPOOK_ARTIFACT']), alch).fear, 11);
  const v = cooldownView({ fear: 45 });
  assert.equal(v.items.find(x => x.state === 'next').key, 'f40');
  assert.equal(cooldownView({ fear: 45 }, { guest: true }).items.some(x => x.state), false);
});

test('carnival и spook: гайды собираются для гостя и игрока', () => {
  for (const g of [carnival, spook]) {
    for (const m of [{ guest: true }, { skills: { combat: 20 } }]) {
      const out = g.build(m, ctxOf());
      assert.ok(out.summary);
      assert.ok(out.sections.length >= 5);
      for (const s of out.sections) assert.ok(s.news && s.title && s.view, `${g.id}: ${s.news}`);
    }
  }
});
