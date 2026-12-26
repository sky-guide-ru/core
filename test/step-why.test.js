// «Зачем» у шага плана отвечает на вопрос «что даст этот шаг», числами справочника, а не «следующий тир: …» и не рассказом о следующем уровне
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { setCatalog, planView, MILESTONES } from '../src/plan/index.js';
import { makeCtx } from '../src/advisor/lib/util.js';
import { CONTROL_PROFILES } from '../src/catalog/control-profiles.js';
import { GEAR_LADDERS, tierGoalItem } from '../src/catalog/gear.js';
import { gardenOpens } from '../src/guides/garden-view.js';
import { tierPerks } from '../src/guides/trees/index.js';
import { TREES } from '../src/guides/trees/data.js';
import { newbieMember } from './fixtures/newbie.js';

const cat = JSON.parse(fs.readFileSync(new URL('./fixtures/plan-catalog.json', import.meta.url), 'utf8'));
setCatalog(cat);
const ctxOf = m => makeCtx(m, null, null, { price: () => 0, itemName: id => cat.items[id]?.name });
const whyOf = s => (s.why || []).map(w => w.why).join(' ');

test('уровень Garden и Heart of the Forest: «зачем» — то, что открывает он сам', () => {
  assert.deepEqual(gardenOpens(5), { crops: ['Sugar Cane'], tier: 0, extra: ['Pests и пылесосы', 'Участки третьей группы'], pests: [] });
  assert.deepEqual(gardenOpens(12), { crops: ['Wild Rose'], tier: 6, extra: [], pests: ['Praying Mantis'] });
  for (const kind of ['hotf', 'hotm']) { // каждый перк дерева — ровно в одном ряду
    const rows = Array.from({ length: 10 }, (_, i) => tierPerks(kind, i + 1)).flat();
    assert.deepEqual([...rows].sort(), Object.values(TREES[kind]).map(p => p.name).sort(), kind);
  }
  assert.deepEqual(tierPerks('hotf', 5), ['Tree Whisperer', 'Center of the Forest', 'Free Trial']);
  const m = newbieMember();
  m.skills.foraging = { ...m.skills.foraging, level: 20 }; m.sbLevel = 30; m.garden = { ...m.garden, xp: 0 };
  const steps = ['farming', 'foraging'].flatMap(focus => planView(ctxOf(m), { focus, max: 200 }).now), by = id => steps.find(s => s.id === id);
  assert.match(whyOf(by('garden:2')), /^Откроет: Carrot, Crop Upgrades до уровня 1, Composter: Speed/);
  assert.match(whyOf(by('hotf:3')), /^\+2 Token of the Forest и новые перки: Deep Waters, Hunters Luck, Galatea's Might/);
  assert.match(whyOf(steps.find(s => /^item:(FIG_AXE|FIGSTONE_AXE|HELIX_CHOPPER)$/.test(s.id))), /Sweep \d+ и Foraging Fortune \d+, а с (Super |Mega )?Frenzy ещё \+1 Sweep/);
});

test('ни одно «зачем» не говорит только о следующей ступени, заметки лестниц не обрезаны', () => {
  const notes = new Map(GEAR_LADDERS.ladders.flatMap(l => l.tiers.map(t => [`item:${tierGoalItem(l, t)}`, t])));
  let seen = 0;
  for (const p of CONTROL_PROFILES.filter(x => ['mid', 'ironman'].includes(x.id))) {
    const ctx = ctxOf(p.member());
    // аксессуаров здесь нет: их «зачем» — прирост Accessory Power из расчёта аксессуаров (plan-accessories.test.js)
    for (const focus of ['combat', 'mining', 'farming', 'fishing', 'foraging']) for (const s of planView(ctx, { focus, max: 200 }).now) {
      const why = whyOf(s), at = `${p.id} ${s.id}: ${why}`;
      assert.doesNotMatch(why, /следующ(ий|ая) (тир|рубеж|уровень|топор|ступень)/, at);
      const t = MILESTONES[s.id]?.ladder && notes.get(s.id);
      // начало заметки есть — значит, и вся она: раньше «зачем» обрывалось на полуслове на 150-м знаке
      for (const note of t ? [t.note, ...Object.values(t.from || {})] : []) if (why.toLowerCase().includes(note.slice(0, 40).toLowerCase())) { seen++; assert.ok(why.toLowerCase().includes(note.toLowerCase()), at); }
    }
  }
  assert.ok(seen > 5, `проверено ${seen}`);
});

test('«Откроет» — только то, до чего без этого шага не дойти; у этажа без своих вещей — что откроет следующий', () => {
  const m = structuredClone(CONTROL_PROFILES.find(p => p.id === 'mid').member()), d = m.dungeons;
  m.dungeons = { ...d, catacombs: { ...d.catacombs, level: 6 }, floors: { 0: 3, 1: 5, 2: 5 }, masterFloors: {} };
  const f3 = planView(ctxOf(m), { focus: 'combat', max: 200 }).now.find(s => s.id === 'floor:F3');
  assert.ok(f3, 'победа на Floor III — в шагах');
  assert.doesNotMatch(whyOf(f3), /Essence (Wither|Gold)/, 'эти Essence добывают и без Floor III');
  assert.match(whyOf(f3), /^Откроет на Floor IV: /);
});

test('уровень Slayer: сколько боссов осталось — с верным окончанием, один босс — без «всего … по одному»', () => {
  const left = n => { const m = structuredClone(CONTROL_PROFILES.find(p => p.id === 'mid').member()), z = m.slayers.zombie; m.slayers.zombie = { ...z, level: 5, xp: 0, xpForNext: n, kills: { 1: 50, 2: 50, 3: 50, 4: 50 } }; return m; };
  const why = n => { const s = planView({ ...ctxOf(left(n)), kit: () => ({}) }, { focus: 'combat', max: 200, slayerPlanFn: (_m, key) => (key === 'zombie' ? { farm: { tier: 4, xp: 500 }, tiers: [] } : null) }).now.find(x => x.id === 'slayer:zombie:6'); return whyOf(s || {}); };
  assert.match(why(400), /хватит одного босса T4, квест у Maddox ~50\D?000 монет$/);
  assert.match(why(1000), /~2 босса T4, квесты у Maddox по ~50\D?000 монет за бой \(всего ~100\D?000, платятся по одному\)/);
  assert.match(why(10000), /~20 боссов T4/);
});

test('Blaze Slayer без кинжалов: сначала кинжалы, а цена и время уровня — это бои, а не покупка', () => {
  const m = structuredClone(CONTROL_PROFILES.find(p => p.id === 'late').member());
  m.purse = 50e6; m.slayers.blaze = { level: 2, maxLevel: 9, xp: 30, xpForNext: 250, kills: { 1: 6 }, attempts: {} };
  const t = (tier, o) => ({ tier, open: tier < 3, dagger: tier > 1, xp: [5, 25, 100, 500][tier - 1], kills: 0, attempts: 0, verdict: 'no-weapon', ...o });
  const tiers = [t(1, { verdict: 'proven', kills: 6 }), t(2, { hypo: { verdict: 'ok' } }), t(3, { hypo: { verdict: 'ok' } }), t(4, { hypo: { verdict: 'hard' } })];
  const view = o => planView({ ...makeCtx(m, null, null, { price: () => 2e6, itemName: id => cat.items[id]?.name }), kit: () => ({}) }, { focus: 'combat', max: 200, slayerPlanFn: (_, key) => ({ farm: key === 'blaze' ? tiers[0] : null, tiers: key === 'blaze' ? tiers : [] }), ...o });
  const legacy = [{ id: 'slayer-blaze', title: 'Возьми кинжалы для Inferno Demonlord T2+', effort: 'минуты', cost: 4e6, items: ['FIREDUST_DAGGER', 'MAWDUST_DAGGER'], how: [], why: 'Кинжалы открыты с Blaze Slayer 2' }];
  const lane = view({ legacy }).now.filter(s => s.branch === 'slayers'), level = lane.find(s => s.id === 'slayer:blaze:3'), dagger = lane.find(s => /DAGGER/.test(s.id));
  assert.match(level.why[0].why, /Сначала возьми кинжалы.*~9 боссов T2, квесты у Maddox по ~25\s000 монет/);
  assert.equal(level.cost, 9 * 25000); assert.equal(level.time, 'часы');
  assert.ok(dagger && lane.indexOf(dagger) < lane.indexOf(level), 'кинжалы — раньше уровня, для которого они нужны');
  // тир с кинжалами не посчитать (босс закрыт победой над Voidgloom) — причина из совета, но не его цена и не «минуты»
  for (const x of tiers) x.open = false;
  const blocked = view({ legacy, slayerPlanFn: () => ({ farm: null, tiers }) }).now.find(s => s.id === 'slayer:blaze:3');
  assert.match(blocked.why[0].why, /Кинжалы открыты/); assert.equal(blocked.time, 'часы'); assert.ok(!(blocked.cost > 0));
});
