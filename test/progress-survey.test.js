import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SCREENS, ARCHETYPES, formFor, snapshotOf, tierOf, archetypeFor, cleanAnswers, statsOf, toCsv } from '../src/survey/progress.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const { ownercatMember } = await import(pathToFileURL(path.join(here, 'fixtures', 'ownercat.js')).href);
const all = SCREENS.flatMap(s => s.questions);

test('опрос прогресса: 6 экранов, ~23 вопроса, id уникальны, варианты без повторов', () => {
  assert.equal(SCREENS.length, 6);
  assert.ok(all.length >= 20 && all.length <= 25, `вопросов ${all.length}`);
  assert.equal(new Set(all.map(q => q.id)).size, all.length);
  for (const q of all) {
    for (const list of [q.options, q.rows, q.cols, ...(q.fields || []).map(f => f.options)].filter(Boolean)) {
      assert.equal(new Set(list.map(o => o[0])).size, list.length, q.id);
    }
  }
  for (const A of Object.values(ARCHETYPES)) assert.equal(A.rows.length, 9);
});

test('опрос прогресса: ступени и профиль на последнем экране не выше ступени', () => {
  assert.deepEqual([tierOf(40), tierOf(100), tierOf(240), tierOf(400)], [1, 2, 3, 4]);
  assert.equal(archetypeFor({ nick: 'x', tier: 1 }), 'A');
  for (const nick of ['a', 'bb', 'ccc', 'dddd']) assert.ok(['A', 'B'].includes(archetypeFor({ nick, tier: 2 })));
  assert.equal(archetypeFor({ nick: 'Steve', tier: 4 }), archetypeFor({ nick: 'steve', tier: 4 }), 'выбор постоянный для ника');
});

test('опрос прогресса: анкета под игрока — этажи только пройденные, «где застрял» без F7', () => {
  const newbie = formFor({ nick: 'n', tier: 1, floors: {}, slayers: {}, skills: { mining: 3 } });
  const ids = newbie.screens.flatMap(s => s.questions.map(q => q.id));
  assert.ok(!ids.includes('dg_clear_gear'));
  assert.ok(ids.includes('dg_stuck'));
  assert.ok(!ids.includes('sl_wall'), 'без опыта слееров');
  const mn = newbie.screens[3].questions.find(q => q.id === 'mn_wall');
  assert.equal(mn.options[0][0], 'none', '«Не качал» первым');
  const adv = newbie.screens[5].questions[0];
  assert.equal(adv.profile.id, 'A');
  assert.equal(adv.rows.length, 9);

  const pro = formFor({ nick: 'p', tier: 4, floors: { f3: 5, f5: 2, f7: 10 }, slayers: { zombie: 9 }, skills: { mining: 50 } });
  const gear = pro.screens[1].questions.find(q => q.id === 'dg_clear_gear');
  assert.deepEqual(gear.rows.map(r => r[0]), ['f3', 'f5', 'f7']);
  assert.ok(!pro.screens[1].questions.some(q => q.id === 'dg_stuck'));
  assert.ok(pro.screens[2].questions.some(q => q.id === 'sl_wall'));
});

test('опрос прогресса: ответы чистятся — чужие варианты, лимиты, скрытые вопросы и условие поля', () => {
  const form = formFor({ nick: 'p', tier: 2, floors: { f3: 1 }, slayers: { zombie: 3 }, skills: {} });
  const { answers, answered } = cleanAnswers(form, {
    st_self: { o: ['mid', 'end'] },
    st_branch_order: { o: ['mining', 'combat', 'fishing', 'acc'] },
    st_stage_map: { f3: ['mid'], f7: ['end', 'late'], bogus: ['mid'] },
    dg_clear_gear: { f3: { armor: { o: ['other'], other: '  Lapis‮  ' }, weapon: { o: ['nope'] } }, f7: { armor: { o: ['wither'] } } },
    sl_wall: { boss: { o: 'zombie' }, tier: { o: ['t4'] }, status: { o: ['stuck'] }, armor: { o: ['fd'] } },
    dg_bypass: { o: ['mp', 'pet', 'armor', 'weapon'] },
    adv_matrix: { a1: ['now'], a9: ['no'], star: 'a1' },
    st_stuck_free: 'x'.repeat(5000),
    hacked: { o: ['x'] },
  });
  assert.deepEqual(answers.st_self, { o: ['mid'] });
  assert.deepEqual(answers.st_branch_order.o, ['mining', 'combat', 'fishing']);
  assert.deepEqual(answers.st_stage_map, { f3: ['mid'], f7: ['end'] });
  assert.deepEqual(answers.dg_clear_gear, { f3: { armor: { o: ['other'], other: 'Lapis' } } });
  assert.equal(answers.sl_wall.armor, undefined, 'броня — только при «Уже прошёл»');
  assert.equal(answers.dg_bypass.o.length, 3);
  assert.equal(answers.st_stuck_free.length, 600);
  assert.equal(answers.hacked, undefined);
  assert.ok(answered >= 7);
});

test('опрос прогресса: снимок профиля и CSV', () => {
  const m = ownercatMember();
  const snap = snapshotOf({ player: { name: 'OwnerCat', uuid: 'u1' }, member: m, analysis: { gear: { networth: { total: 1e9 }, worn: { armor: [{ id: 'A', name: 'Superior Dragon Helmet' }], equipment: [] }, weapons: [{ id: 'W', name: 'Hyperion' }], topItems: [], topPets: [] } } });
  assert.equal(snap.nick, 'OwnerCat');
  assert.equal(snap.tier, tierOf(snap.sb));
  assert.equal(typeof snap.cata, 'number');
  assert.deepEqual(snap.weapons, ['Hyperion']);
  const form = formFor(snap);
  const r = { at: 1, lang: 'ru', nick: 'OwnerCat', snap, archetype: form.archetype, answers: cleanAnswers(form, { st_self: { o: ['late'] }, mo_by_stage: { u10: ['minions', 'flip'] }, adv_matrix: { [form.screens[5].questions[0].rows[0][0]]: ['now'] } }).answers, seconds: 300 };
  const csv = toCsv([r]);
  assert.ok(csv.startsWith('﻿'));
  const [head, row] = csv.slice(1).split('\r\n');
  assert.match(row, /Поздний/);
  assert.match(row, /Minions \+ Перепродажа на Bazaar/);
  assert.match(row, /Сейчас/);
  assert.deepEqual(statsOf([r]).byTier[snap.tier], 1);
});
