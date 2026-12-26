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
  assert.match(whyOf(steps.find(s => s.id === 'item:FIG_AXE')), /^Топор: Sweep 15 и Foraging Fortune 20/);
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
