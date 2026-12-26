// Лестницы снаряжения не советуют вещи, которых в игре больше не получить (карточка справочника: noSource legacy/unreleased/admin).
// Такая вещь у игрока засчитывает тир (altIds), но в совет «что брать дальше» не идёт.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GEAR_LADDERS, tierOwnIds } from '../src/catalog/gear.js';
import { makeCtx } from '../src/advisor/lib/util.js';
import { ladderState, ladderRules } from '../src/advisor/lib/rules/gear.js';

const CAT = JSON.parse(fs.readFileSync(new URL('./fixtures/plan-catalog.json', import.meta.url), 'utf8'));
const gone = id => /^(legacy|unreleased|admin)$/.test(CAT.items[id]?.labels?.path?.none || '');

test('в ids лестниц нет вещей, убранных из игры; altIds — только такие вещи', () => {
  const bad = [], alt = [];
  for (const l of GEAR_LADDERS.ladders) for (const t of l.tiers) {
    for (const id of t.ids || []) if (gone(id)) bad.push(`${l.id}: ${id}`);
    for (const id of t.altIds || []) if (CAT.items[id] && !gone(id)) alt.push(`${l.id}: ${id}`);
  }
  assert.deepEqual(bad, [], 'убранная из игры вещь стоит в советуемых ids');
  assert.deepEqual(alt, [], 'в altIds стоит вещь, которую можно получить: ей место в ids');
  assert.ok(gone('AUGER_ROD'), 'в срезе справочника Auger Rod помечен как legacy');
});

const rod = id => ({ id, name: id, lore: [], requirements: [] });
const fisher = inv => ({ skills: { fishing: { level: 26 }, combat: { level: 10 } }, dungeons: { catacombs: { level: 0 }, classes: {}, floors: {}, masterFloors: {} },
  slayers: {}, pets: [], inv: { inventory: inv, armor: [], equipment: [], wardrobeSets: [] } });

test('удочки: Auger Rod у игрока засчитывает тир, но советом не идёт', () => {
  const l = GEAR_LADDERS.ladders.find(x => x.id === 'fishing-rod');
  const sea = l.tiers.findIndex(t => t.ids.includes('ROD_OF_THE_SEA'));
  assert.deepEqual(l.tiers[sea].ids, ['ROD_OF_THE_SEA']);
  assert.ok(tierOwnIds(l.tiers[sea]).includes('AUGER_ROD'));
  assert.equal(ladderState(makeCtx(fisher([rod('AUGER_ROD')])), l).best, sea, 'старая удочка того же уровня');
  assert.equal(ladderState(makeCtx(fisher([])), l).best, -1);
  const steps = [];
  ladderRules(makeCtx(fisher([])), s => steps.push(s));
  const s = steps.find(x => /Rod of the Sea/.test(JSON.stringify(x.title)));
  assert.ok(s, 'совет начать с Rod of the Sea есть');
  assert.ok(!JSON.stringify(s).includes('Auger'), JSON.stringify(s.title));
});
