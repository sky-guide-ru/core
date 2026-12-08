import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildGuide } from '../src/guides/index.js';
import { ownercatMember, PRICES } from './fixtures/ownercat.js';

const deps = { priceOf: id => PRICES[id] || 0 };

// Профиль середины игры: HotM 5, часть кристаллов найдена, немного трупов, 212 заданий
function midMember() {
  const m = ownercatMember();
  m.mining = {
    hotm: { level: 5, progress: 0.3 },
    powder: { mithril: 1_570_000, gemstone: 4_040_000, glacite: 45_000, mithrilAvail: 420_000, gemstoneAvail: 1_800_000, glaciteAvail: 45_000 },
    nodes: { mining_speed: 50, mining_fortune: 35, core_of_the_mountain: 3 }, potm: 3,
    crystals: { jade: { state: 'FOUND', found: 4, placed: 3 }, amber: { state: 'NOT_FOUND', found: 3, placed: 3 }, ruby: { state: 'FOUND', found: 1, placed: 0 } },
    mineshafts: 9, corpses: { lapis: 18, umber: 2, tungsten: 1 }, nucleusRuns: 3, commissionsDone: 212, commissionMilestone: 3,
  };
  return m;
}

const byView = (g, type) => g.sections.filter(s => s.view?.type === type);
const byTitle = (g, re) => g.sections.find(s => re.test(s.title));

test('Mining по шаблону гайда v1: у секций есть блоки, старые rows для SEO на месте', () => {
  const g = buildGuide('mining', midMember(), {}, deps);
  assert.notEqual(g.status, 'error', g.summary);

  // «Пошагово» карточками, затем цифры и путь по HotM
  assert.equal(g.sections[0].view?.type, 'howto');
  const stats = byView(g, 'stats')[0];
  assert.equal(stats.view.level.value, 5);
  assert.equal(stats.view.tiles.find(t => t.key === 'gemstone').parts[1][1], 1_800_000);
  assert.ok(stats.rows.length >= 8);
  const path = byView(g, 'path')[0];
  assert.equal(path.items.length, 5);
  assert.ok(path.items.every(x => x.from != null && x.to != null));
  assert.equal(path.items.find(x => x.current).short, 'Crystal Hollows');

  // Вехи заданий: III забрана, IV следующая, прогресс по числу заданий
  const cm = byTitle(g, /^Commission Milestones/);
  assert.equal(cm.view.type, 'milestones');
  assert.deepEqual(cm.view.items.map(x => x.state), ['got', 'got', 'got', 'next', 'later', 'later']);
  assert.equal(cm.view.items[3].need[0].have, 212);
  assert.ok(cm.rows.length === 6);

  // Вехи трупов: I пройдена, II следующая, Lapis 18/25
  const fc = byTitle(g, /^Frozen Corpse Milestones/);
  assert.equal(fc.view.items[0].state, 'got');
  assert.equal(fc.view.items[1].state, 'next');
  assert.deepEqual(fc.view.items[1].need.find(x => x.label === 'Lapis'), { label: 'Lapis', have: 18, need: 25 });

  // Кристаллы карточками
  const nuc = byTitle(g, /Crystal Nucleus$/);
  assert.equal(nuc.view.type, 'tiles');
  assert.equal(nuc.view.items.length, 5);
  assert.equal(nuc.view.items.find(x => x.key === 'jade').state, 'done');
  assert.equal(nuc.items.length, 5);

  // Снаряжение: бур, бур для гемов, броня — карточки как у Equipment
  const gear = byTitle(g, /^Снаряжение майнера/);
  assert.deepEqual(gear.view.slots.map(s => s.key), ['drill', 'gemdrill', 'armor']);
  assert.ok(gear.view.slots[0].ladder.length > 5);

  // Питомцы по задачам, ивенты, Fetchur, заработок
  const pets = byView(g, 'pets')[0];
  assert.ok(pets.view.goals.some(x => x.key === 'gems' && x.path.some(p => p.type === 'SCATHA')));
  assert.ok(byView(g, 'events')[0].view.items.some(e => e.key === 'DOUBLE_POWDER'));
  const fetchur = byTitle(g, /Fetchur/);
  assert.equal(fetchur.view.items[0].chip.text, 'сегодня');
  assert.ok(fetchur.view.items.some(x => x.key === 'puzzler'));
  assert.ok(byView(g, 'methods').length === 1);

  // У блоков с длинным пояснением — короткое view.note, полное note остаётся
  for (const s of g.sections.filter(x => x.view?.note)) assert.ok(s.view.note.length < s.note.length, s.title);
});
