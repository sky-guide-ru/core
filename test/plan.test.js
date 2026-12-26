// План на графе: требования по профилю, этап игрока, источники фактов и паритет со старым движком.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { makeCtx } from '../src/advisor/lib/util.js';
import { isGoal, statusOf, stateOf, playerStage, REQUIRES, OPENS, unverified, requirementOf, setCatalog } from '../src/plan/index.js';
// справочник-срез: источники вещей целей берутся из его рёбер (в api подключается живой справочник)
setCatalog(JSON.parse(fs.readFileSync(new URL('./fixtures/plan-catalog.json', import.meta.url), 'utf8')));
import { PARITY, parityOf } from '../src/plan/parity.js';
import { essenceShops } from '../src/catalog/essence.js';
import { getCatalog } from '../src/plan/catalog-link.js';
import { ownercatMember } from './fixtures/ownercat.js';
import { newbieMember } from './fixtures/newbie.js';

const ctxOf = m => makeCtx(m, null, null, {});

test('новичок: Entrance закрыт Combat 15, Crimson Isle закрыт Combat 22, Kuudra дальше', () => {
  const ctx = ctxOf(newbieMember());
  assert.deepEqual(statusOf(ctx, 'floor:F0').blockers, ['skill:combat:15']);
  assert.equal(statusOf(ctx, 'floor:F0').ready, false);
  assert.deepEqual(statusOf(ctx, 'island:crimson_isle').blockers, ['skill:combat:22']);
  assert.ok(statusOf(ctx, 'kuudra:burning').blockers.includes('skill:combat:22'));
  assert.equal(stateOf(ctx, 'skill:combat:15').have, 12);
  assert.equal(stateOf(ctx, 'skill:combat:15').need, 15);
});

test('Combat 15 открывает Entrance: узел становится «можно сейчас»', () => {
  const m = newbieMember();
  m.skills.combat.level = 15;
  const s = statusOf(ctxOf(m), 'floor:F0');
  assert.equal(s.ready, true);
  assert.deepEqual(s.blockers, []);
});

test('этаж открывается победой на предыдущем, а не только уровнем Catacombs', () => {
  const m = ownercatMember();
  m.dungeons.floors = { 0: 1, 1: 1 };         // пройден только F1 при Catacombs 27
  const s = statusOf(ctxOf(m), 'floor:F3');
  assert.equal(s.ready, false);
  assert.deepEqual(s.blockers, ['floor:F2']);
});

test('профиль владельца (фикстура): M1 доступен, Burning ждёт репутацию', () => {
  const ctx = ctxOf(ownercatMember());
  assert.equal(statusOf(ctx, 'floor:M1').ready, true);
  const b = statusOf(ctx, 'kuudra:burning');
  assert.equal(b.ready, false);
  assert.deepEqual(b.blockers, ['rep:any:3000']);
  assert.equal(stateOf(ctx, 'rep:any:3000').have, 2400);
});

test('цепочка слееров по вики: Vampire открывает Sven T2, Blaze — Voidgloom T3', () => {
  const m = newbieMember();
  const ctx = ctxOf(m);
  // Vampire открывает Sven T2; у новичка путь к нему идёт через всю цепочку типов (Revenant → Tarantula → Sven)
  const vb = statusOf(ctx, 'slayer_boss:vampire:1').blockers;
  assert.ok(vb.includes('slayer_boss:zombie:2'), vb.join());
  assert.ok(requirementOf('slayer_boss:vampire:1').needs.includes('slayer_boss:wolf:2'));
  const ow = ctxOf(ownercatMember());
  assert.equal(statusOf(ow, 'slayer_boss:blaze:1').ready, true);
});

test('этап игрока: новичок и владелец', () => {
  assert.equal(playerStage(newbieMember()).id, 'novice');
  assert.equal(playerStage(ownercatMember()).id, 'late');
  const early = newbieMember();
  early.skillAverage = 18;
  assert.equal(playerStage(early).id, 'early');
});

test('каждый факт графа имеет источник, каждое решение — автора и «зачем»', () => {
  for (const r of REQUIRES) {
    assert.ok(r.src && r.src.length > 10, `${r.to}: нет src`);
    assert.ok(r.checked === null || /^\d{4}-\d{2}-\d{2}$/.test(r.checked), `${r.to}: checked не дата`);
    assert.ok(r.needs.length, `${r.to}: пустой needs`);
  }
  for (const o of OPENS) {
    assert.ok(o.by && o.why, `${o.from} → ${o.to}: нет by или why`);
    assert.ok(o.why.length <= 100, `${o.from} → ${o.to}: «зачем» длиннее 100 знаков`);
  }
  assert.equal(new Set(REQUIRES.map(r => r.to)).size, REQUIRES.length, 'узел описан дважды');
});

test('несверенные факты видны в отчёте, у каждого есть пометка; M4–M7 сверены (вики Catacombs/Floors, 24.12.2026)', () => {
  const list = unverified();
  const ids = list.map(u => u.to);
  assert.ok(list.length > 0, 'отчёт о несверенном не пустой');
  for (const f of ['floor:M1', 'floor:M3', 'floor:M4', 'floor:M7', 'floor:F7', 'island:crimson_isle', 'item:DIVAN_DRILL']) assert.ok(!ids.includes(f), `сверенное не в отчёте: ${f}`);
  for (const u of list) assert.ok(u.note, u.to);
});

test('граф без висячих ссылок: у каждого узла needs известный разбор', () => {
  const ctx = ctxOf(newbieMember());
  for (const r of REQUIRES) {
    for (const n of r.needs.flatMap(x => (typeof x === 'string' ? [x] : x.any))) {
      assert.notEqual(stateOf(ctx, n).kind, 'unknown', `${r.to}: неизвестный узел ${n}`);
    }
  }
  for (const o of OPENS) {
    assert.notEqual(stateOf(ctx, o.from).kind, 'unknown', `opens: ${o.from}`);
    assert.notEqual(stateOf(ctx, o.to).kind, 'unknown', `opens: ${o.to}`);
  }
});

// ---- паритет со старым движком ----
const RULES_DIR = new URL('../src/advisor/lib/rules/', import.meta.url);
const legacyIds = () => {
  const ids = new Set();
  for (const f of fs.readdirSync(RULES_DIR)) {
    const src = fs.readFileSync(new URL(f, RULES_DIR), 'utf8');
    for (const m of src.matchAll(/\bid: (?:tx|ru)?([`'])([a-z0-9\-${}._]+)\1/g)) {
      // шаблоны `skill-${key}` → префикс до `${`: проверяем по примеру
      ids.add(m[2].replace(/\$\{[^}]*\}/g, 'x'));
    }
  }
  return [...ids];
};

test('паритет: у каждого шага старого движка есть судьба в плане', () => {
  const ids = legacyIds().filter(id => /^[a-z]+-/.test(id) || /^(hotf|hotm|kuudra|rift|cookie)$/.test(id));
  assert.ok(ids.length > 40, `нашёл слишком мало шагов: ${ids.length}`);
  const lost = ids.filter(id => !parityOf(id));
  assert.deepEqual(lost, [], `шаги без судьбы в PARITY: ${lost.join(', ')}`);
});

test('паритет: число неперенесённых шагов только падает', () => {
  const pending = PARITY.filter(p => p.status === 'pending').length;
  // Потолок: PR 1 = все 12 групп pending. Каждый следующий PR опускает число и потолок, последний — до 0 (старый движок удаляется)
  const MAX_PENDING = 12;
  assert.ok(pending <= MAX_PENDING, `неперенесённых групп ${pending}, потолок ${MAX_PENDING}`);
  assert.ok(PARITY.every(p => ['pending', 'done'].includes(p.status)));
});

import { planFor, branchSlice, branchOf } from '../src/plan/index.js';

test('planFor: по одному шагу на ветку, не больше пяти, у каждого есть «зачем»', () => {
  for (const m of [newbieMember(), ownercatMember()]) {
    const p = planFor(ctxOf(m));
    assert.ok(p.now.length <= 5);
    const branches = p.now.map(s => s.branch);
    assert.equal(new Set(branches).size, branches.length);
    for (const s of p.now) assert.equal(statusOf(ctxOf(m), s.id).ready, true);
  }
});

test('planFor: у новичка то, что закрыто, уходит в next с блокерами', () => {
  const p = planFor(ctxOf(newbieMember()));
  const kuudra = p.next.find(s => s.id === 'kuudra:basic');
  assert.ok(kuudra && kuudra.blockers.some(b => b.id === 'skill:combat:22'));
  assert.ok(!p.now.some(s => s.id === 'kuudra:basic'));
  assert.ok(!p.next.some(s => !isGoal(s.id)), 'условия без своей цели не бывают шагами маршрута');
});

test('branchSlice: срез ветки совпадает с шагом этой ветки на странице', () => {
  for (const m of [newbieMember(), ownercatMember()]) {
    const ctx = ctxOf(m);
    const page = planFor(ctx);
    for (const s of page.now) {
      const slice = branchSlice(ctx, s.branch);
      assert.equal(slice.now[0]?.id, s.id);
      assert.ok(slice.next.every(x => branchOf(x.id) === s.branch));
    }
  }
});

test('planFor отдаёт этап игрока', () => {
  assert.equal(planFor(ctxOf(newbieMember())).stage.id, 'novice');
  assert.equal(planFor(ctxOf(ownercatMember())).stage.id, 'late');
});

import { BASE, mergeGraph, setOverlay, validateGraph, validateOverlay } from '../src/plan/index.js';

test('граф лежит в JSON и проходит проверку (нет циклов, у всех есть источник и автор)', () => {
  assert.deepEqual(validateGraph(mergeGraph(BASE)), []);
});

test('правки владельца: добавить, изменить, выключить; автор, дата и причина обязательны', () => {
  const who = { by: 'владелец', at: '2026-12-12', why: 'проверка' };
  const ov = [
    { op: 'edit', kind: 'requires', key: 'floor:F0', value: { needs: ['skill:combat:16'] }, ...who },
    { op: 'disable', kind: 'opens', key: 'floor:F0>floor:F1', ...who },
    { op: 'add', kind: 'opens', key: 'floor:F1>floor:F2', value: { from: 'floor:F1', to: 'floor:F2', why: 'F2 открывается победой на F1', by: 'владелец' }, ...who },
  ];
  assert.deepEqual(validateOverlay(BASE, ov), []);
  const g = mergeGraph(BASE, ov);
  assert.deepEqual(g.requires.find(r => r.to === 'floor:F0').needs, ['skill:combat:16']);
  assert.ok(!g.opens.some(o => o.from === 'floor:F0' && o.to === 'floor:F1'));
  assert.ok(g.opens.some(o => o.from === 'floor:F1' && o.to === 'floor:F2'));
  assert.ok(validateOverlay(BASE, [{ op: 'disable', kind: 'opens', key: 'a>b' }]).some(e => /автор, дата и причина/.test(e)));
});

test('проверка ловит цикл и факт без источника', () => {
  const who = { by: 'владелец', at: '2026-12-12', why: 'проверка' };
  const loop = [{ op: 'add', kind: 'requires', key: 'floor:F0', value: { to: 'floor:F0', needs: ['floor:F2'], src: 'тест', checked: null }, ...who }];
  assert.ok(validateOverlay(BASE, loop).some(e => e.startsWith('цикл')));
  const nosrc = [{ op: 'add', kind: 'requires', key: 'x', value: { to: 'x', needs: ['skill:combat:1'], checked: null }, ...who }];
  assert.ok(validateOverlay(BASE, nosrc).some(e => /нет источника/.test(e)));
});

test('setOverlay подменяет граф для расчёта и возвращается назад', () => {
  const ctx = ctxOf(newbieMember());
  setOverlay([{ op: 'edit', kind: 'requires', key: 'floor:F0', value: { needs: ['skill:combat:1'] }, by: 'в', at: '2026-12-12', why: 'тест' }]);
  try { assert.equal(statusOf(ctx, 'floor:F0').ready, true); } finally { setOverlay(); }
  assert.equal(statusOf(ctx, 'floor:F0').ready, false);
});

import { describeNode, describeAll } from '../src/plan/index.js';

test('описание нод: название ru/en, тип, ветка, этап, ссылка на вики; статус сверки у фактов', () => {
  const f = describeNode('floor:F7');
  assert.equal(f.title.en, 'Floor VII: cleared');
  assert.equal(f.branch, 'dungeons');
  assert.ok(f.wiki.startsWith('https://hypixelskyblock.minecraft.wiki/'));
  assert.equal(f.verified, true);
  assert.equal(describeNode('item:HEAVY_PEARL').verified, false); assert.equal(describeNode('floor:M2').verified, true); // без даты сверки
  assert.equal(describeNode('item:JUJU_SHORTBOW').verified, true); // условия оружия классов — из данных Hypixel (снимок с датой)
  assert.equal(describeNode('floor:M5').verified, true); // M4–M7: вики Catacombs/Floors, сверено 24.12.2026
  assert.equal(describeNode('skill:combat:15').verified, null); // лист: фактов нет
  assert.equal(describeNode('slayer_boss:wolf:2').howto, 'slayer-wolf');
  assert.equal(describeNode('item:HARDENED_DIAMOND_HELMET').derived, false);
});

test('describeAll: у каждой ноды графа есть название и ветка, неизвестных видов нет', () => {
  const all = describeAll();
  assert.ok(all.length > 30);
  for (const n of all) { assert.ok(n.title.ru && n.title.en, n.id); assert.ok(n.branch, n.id); assert.notEqual(n.kind, 'unknown', n.id); }
});

import { nodeInfo } from '../src/plan/index.js';

test('nodeInfo: описание руками из `nodes` главнее выведенного; действие без инструкции не проходит проверку', () => {
  const who = { by: 'владелец', at: '2026-12-12', why: 'тест' };
  const ok = [{ op: 'add', kind: 'nodes', key: 'floor:F7', value: { title: 'Седьмой этаж', en: 'F7', icon: 'NECRON_HANDLE', itemId: 'NECRON_HANDLE', wiki: 'https://hypixelskyblock.minecraft.wiki/w/Floor_VII', branch: 'dungeons', stage: 'mid', action: 'dungeons' }, ...who }];
  assert.deepEqual(validateOverlay(BASE, ok), []);
  setOverlay(ok);
  try {
    const n = nodeInfo('floor:F7');
    assert.equal(n.title.ru, 'Седьмой этаж'); assert.equal(n.itemId, 'NECRON_HANDLE'); assert.equal(n.action, 'dungeons'); assert.equal(n.derived, false);
  } finally { setOverlay(); }
  assert.equal(nodeInfo('floor:F7').title.en, 'Floor VII: cleared');
  const bad = [{ ...ok[0], value: { ...ok[0].value, action: 'нет-такого' } }];
  assert.ok(validateOverlay(BASE, bad).some(e => /без инструкции/.test(e)));
});

import { goalTree, goalEdges, isCondition, roleOf } from '../src/plan/index.js';

test('роли: деньги и MP — условия; уровни и острова с записью в графе — ещё и свои цели; рёбра opens только между целями', () => {
  assert.equal(roleOf('money:1000'), 'condition');
  assert.equal(roleOf('mp:10'), 'condition');
  assert.equal(roleOf('skill:combat:15'), 'goal');
  assert.equal(roleOf('island:crimson_isle'), 'goal');
  assert.equal(roleOf('floor:F0'), 'goal');
  assert.equal(roleOf('item:HARDENED_DIAMOND_HELMET'), 'goal');
  for (const o of OPENS) assert.ok(isGoal(o.from) && isGoal(o.to), `${o.from}>${o.to}`);
  const bad = [{ op: 'add', kind: 'opens', key: 'money:1000>floor:F0', value: { from: 'money:1000', to: 'floor:F0', why: 'x', by: 'в' }, by: 'в', at: '2026-12-12', why: 'тест' }];
  assert.ok(validateOverlay(BASE, bad).some(e => /только между целями/.test(e)));
});

test('goalTree: сверху вниз, ветки расходятся, условия лежат на целях, а не нодами', () => {
  const t = goalTree();
  assert.deepEqual(t.roots, ['island:hub']); // одно дерево с одним входом
  assert.ok(t.nodes['island:hub'].children.includes('item:HARDENED_DIAMOND_HELMET') && t.nodes['island:hub'].children.includes('item:ASPECT_OF_THE_END'));
  assert.ok(!t.roots.some(r => isCondition(r) && r !== 'island:hub'));
  assert.ok(Object.keys(t.nodes).every(id => isGoal(id)));
  assert.ok(t.nodes['item:HARDENED_DIAMOND_HELMET'].children.includes('floor:F0'));
  assert.ok(t.nodes['floor:F0'].conditions.some(c => c.id === 'skill:combat:15'));
  // Crimson Isle раскрыт до своего условия
  const k = t.nodes['kuudra:basic'].conditions.find(c => c.id === 'island:crimson_isle');
  assert.ok(k.via.some(c => c.id === 'skill:combat:22'));
  // ветка расходится: M1 открывает M2, а F7 ведёт к M1
  assert.ok(t.nodes['floor:F7'].children.includes('floor:M1'));
  for (const e of t.edges) assert.ok(t.nodes[e.from] && t.nodes[e.to], `${e.from}>${e.to}`);
  assert.ok(goalEdges().some(e => e.kind === 'requires'));
});

test('новичок получает шаг «подтяни уровень» с цифрами (Mining 9 → 10)', () => {
  const ctx = ctxOf(newbieMember());
  // этап скилла — по справочнику (Alchemy 5, Carpentry 5 — этап «новичок»), поэтому Mining 10 не обязательно в первой пятёрке
  const p = planFor(ctx, { max: 10 });
  const t = p.now.find(s => s.id === 'skill:mining:10');
  assert.ok(t, 'нет шага про Mining 10: ' + p.now.map(s => s.id).join());
  assert.equal(t.have, 9); assert.equal(t.need, 10);
  assert.ok(t.title.ru.includes('Mining 10') && t.wiki);
  assert.equal(new Set(p.now.map(s => s.branch)).size, p.now.length);
});

test('goalTree с профилем: у нод есть state, у дерева этап; «Старт» выполнен всегда', () => {
  const ctx = ctxOf(newbieMember());
  const t = goalTree({ ctx });
  assert.equal(t.stage, 'novice');
  assert.equal(t.nodes['island:hub'].state.done, true);
  assert.equal(t.nodes['floor:F0'].state.ready, false);
  assert.deepEqual(t.nodes['floor:F0'].state.blockers, ['skill:combat:15']);
});

test('цепочки тиров слееров ведут от «Старта» без обрывов: у каждой цели есть путь из корня', () => {
  const t = goalTree();
  const reach = new Set(['island:hub']); const q = ['island:hub'];
  while (q.length) for (const c of t.nodes[q.shift()].children) if (!reach.has(c)) { reach.add(c); q.push(c); }
  assert.deepEqual(Object.keys(t.nodes).filter(id => !reach.has(id)), []);
});

test('каркас дерева покрывает все ветки сайта', () => {
  const t = goalTree();
  const branches = new Set(Object.values(t.nodes).map(n => n.branch));
  for (const b of ['combat', 'dungeons', 'slayers', 'kuudra', 'mining', 'fishing', 'foraging', 'farming', 'hunting', 'rift', 'taming', 'enchanting', 'alchemy', 'museum', 'bestiary']) assert.ok(branches.has(b), `нет ветки ${b}`);
});

test('каждая цель-рубеж отслеживается по профилю (tracked), проверка даёт разные ответы новичку и владельцу', () => {
  const nb = goalTree({ ctx: ctxOf(newbieMember()) }), ow = goalTree({ ctx: ctxOf(ownercatMember()) });
  assert.deepEqual(Object.values(nb.nodes).filter(n => !n.tracked).map(n => n.id), []);
  for (const id of ['island:crystal_hollows', 'feature:bestiary', 'feature:garden_plots']) {
    assert.equal(nb.nodes[id].state.done, false, `новичок: ${id}`);
    assert.equal(ow.nodes[id].state.done, true, `владелец: ${id}`);
  }
});

test('дерево углублено: тиры лестниц, рубежи HotM, HotF и Garden, всё отслеживается, всё достижимо из «Старта»', () => {
  const t = goalTree({ ctx: ctxOf(newbieMember()) });
  const ids = Object.keys(t.nodes);
  assert.ok(ids.length >= 150, String(ids.length));
  assert.ok(ids.includes('item:DIVAN_DRILL') && ids.includes('hotm:10') && ids.includes('hotf:8') && ids.includes('garden:15'));
  assert.deepEqual(ids.filter(i => !t.nodes[i].tracked), []);
  assert.deepEqual(t.roots, ['island:hub']);
  assert.deepEqual(validateGraph(mergeGraph(BASE)), []);
  assert.equal(ctxOf(ownercatMember()) && goalTree({ ctx: ctxOf(ownercatMember()) }).nodes['hotm:10'].state.done, true);
});

test('у каждой ноды дерева есть иконка; у этажей DUNGEON_STONE; меню HotM, HotF и Garden — с файлом значка на вики', () => {
  const t = goalTree();
  assert.deepEqual(Object.values(t.nodes).filter(n => !n.icon).map(n => n.id), []);
  assert.equal(nodeInfo('floor:F7').icon, 'DUNGEON_STONE');
  assert.equal(nodeInfo('hotm:5').iconWiki, 'Heart of the Mountain.png');
  assert.equal(nodeInfo('hotf:3').iconWiki, 'Heart of the Forest.png');
  assert.equal(nodeInfo('garden:4').iconWiki, 'The Garden.png');
});

test('со «Старта» идёт только то, что доступно с нуля; у остальных есть настоящий предок', async () => {
  const { goalEdges } = await import('../src/plan/tree.js');
  const edges = goalEdges();
  const fromStart = edges.filter(e => e.from === 'island:hub');
  assert.ok(fromStart.length <= 32, `со «Старта» слишком много рёбер: ${fromStart.length}`);
  for (const e of fromStart) assert.match(e.why || '', /^доступно с нуля/, `ребро Старт → ${e.to} без причины «доступно с нуля»`);
});

test('вещь из чужой ветки: у цели есть ребро-источник в ветку, где это добывают', async () => {
  const { goalEdges } = await import('../src/plan/tree.js');
  const { MILESTONES } = await import('../src/plan/graph.js');
  const edges = goalEdges();
  const cross = edges.filter(e => e.kind === 'source' && MILESTONES[e.from] && MILESTONES[e.to] && MILESTONES[e.from].branch !== MILESTONES[e.to].branch);
  assert.ok(cross.length >= 20, `межветочных источников мало: ${cross.length}`);
  const into = id => edges.some(e => e.to === id && e.from !== 'island:hub' && MILESTONES[e.from] && MILESTONES[e.from].branch !== MILESTONES[id].branch);
  const some = Object.keys(MILESTONES).filter(id => MILESTONES[id].ladder && /dungeon|kuudra|slayer|mining/.test(MILESTONES[id].ladder) && into(id));
  assert.ok(some.length >= 8, `лестниц с чужим источником мало: ${some.length}`);
});

test('значки целей есть в справочнике NEU (иначе на сайте барьер)', async (t) => {
  const { loadNeu, neu } = await import('../src/neu.js');
  const { neuIconId } = await import('../src/icons.js');
  const { describeAll } = await import('../src/plan/describe.js');
  const { validateGraph } = await import('../src/plan/validate.js');
  const { BASE, mergeGraph } = await import('../src/plan/graph.js');
  try { await loadNeu(); } catch { return t.skip('NEU не загрузилась'); }
  if (!neu.items.size) return t.skip('NEU пуста');
  const has = id => neu.items.has(neuIconId(id));
  const g = mergeGraph(BASE);
  assert.deepEqual(validateGraph(g, { hasIcon: has }).filter(e => /значка/.test(e)), []);
  const bad = describeAll({}).filter(n => n.icon && !n.iconWiki && !has(n.icon)).map(n => `${n.id}: ${n.icon}`);
  assert.deepEqual(bad, []);
});

test('питомцы — цели графа: родитель там, откуда питомец получается', async () => {
  const { goalEdges } = await import('../src/plan/tree.js');
  const { MILESTONES } = await import('../src/plan/graph.js');
  const petGoal = t => pets.find(id => MILESTONES[id].pet === t);
  const pets = Object.keys(MILESTONES).filter(id => MILESTONES[id].pet);
  assert.ok(pets.length >= 50, `питомцев в графе: ${pets.length}`);
  const edges = goalEdges();
  const from = (to, f) => edges.some(e => e.to === to && e.from === f);
  assert.ok(from(petGoal('MOOSHROOM_COW'), 'collection:MYCEL:1'), 'Mooshroom Cow — после коллекции Mycelium');
  assert.ok(from(petGoal('MOLE'), 'hotm:4'), 'Mole — Forge с HotM 4');
  assert.ok(from(petGoal('SCATHA'), 'island:crystal_hollows'), 'Scatha — Crystal Hollows');
  assert.ok(from(petGoal('SPIRIT'), 'floor:F4'), 'Spirit — сундук F4');
  for (const id of pets) assert.ok(edges.some(e => e.to === id), `у питомца ${id} нет родителя`);
});

test('Essence: цель на каждый магазин перков, у каждой есть источник в другой ветке', async () => {
  const { goalEdges } = await import('../src/plan/tree.js');
  const { MILESTONES } = await import('../src/plan/graph.js');
  const shops = essenceShops(getCatalog());
  const SKIPPED = new Set(['SAFARI']); // магазин Critter Safari (июль 2026): источников в справочнике пока нет
  const NO_ZONE = new Set(); // способ в справочнике описан текстом без острова: зона появится, когда факту допишут `where`
  let linked = 0;
  const edges = goalEdges();
  for (const k of Object.keys(shops)) {
    const type = k.replace(/^ESSENCE_/, '');
    if (SKIPPED.has(type)) continue;
    const id = `item:ESSENCE_${type}`;
    assert.ok(MILESTONES[id], `нет цели ${id}`);
    const has = edges.some(e => e.to === id && MILESTONES[e.from]?.branch !== 'essence');
    if (has) linked++; else assert.ok(NO_ZONE.has(type), `у ${id} нет источника в справочнике`);
  }
  assert.ok(linked >= 7, `источники Essence из справочника: ${linked}`);
  assert.ok(edges.some(e => e.from === 'kuudra:basic' && e.to === 'item:ESSENCE_CRIMSON'));
  assert.ok(edges.some(e => e.from === 'island:mineshaft' && e.to === 'item:ESSENCE_FOSSIL'));
});

test('Rift: вход с SkyBlock Level 12, зоны и таймчармы — узлы справочника (rift_zone:*, RIFT_TROPHY_*)', async () => {
  const { goalEdges } = await import('../src/plan/tree.js');
  const { requirementOf } = await import('../src/plan/graph.js');
  assert.deepEqual(requirementOf('feature:rift').needs, ['sb:12']);
  const edges = goalEdges();
  const has = (a, b) => edges.some(e => e.from === a && e.to === b);
  assert.ok(has('feature:rift', 'rift_zone:black_lagoon'));
  assert.ok(has('item:RIFT_TROPHY_VAMPIRIC', 'rift_zone:mountaintop'));
  assert.ok(has('item:RIFT_TROPHY_CITIZEN', 'rift_zone:living_cave'));
  assert.equal(edges.filter(e => e.kind === 'requires' && e.from.startsWith('item:RIFT_TROPHY_')).length >= 7, true);
});

test('Crimson Isle: фракция → титулы репутации → тиры Kuudra; Dojo и пояса по очкам', async () => {
  const { goalEdges } = await import('../src/plan/tree.js');
  const edges = goalEdges();
  const has = (a, b) => edges.some(e => e.from === a && e.to === b);
  assert.ok(has('island:crimson_isle', 'crimson:faction'));
  assert.ok(has('crimson:faction', 'rep:any:1000'));
  assert.ok(has('rep:any:1000', 'kuudra:hot'), 'Hot Kuudra требует 1000 репутации');
  assert.ok(has('rep:any:12000', 'kuudra:infernal'));
  assert.ok(has('dojo:belt:brown', 'dojo:belt:black'));
  const m = ownercatMember(); m.crimson = { ...(m.crimson || {}), dojo: { dojo_points_mob_kb: 1000, dojo_points_archer: 1200 } };
  const ctx = ctxOf(m);
  assert.equal(stateOf(ctx, 'dojo:belt:yellow').done, true);
  assert.equal(stateOf(ctx, 'dojo:belt:green').done, true);
  assert.equal(stateOf(ctx, 'dojo:belt:blue').done, false);
});

test('ступени лестниц и аксессуаров — вещи справочника (item:ID), проверка по своей цели', async () => {
  const { MILESTONES } = await import('../src/plan/graph.js');
  assert.ok(MILESTONES['item:DIVAN_DRILL'] && MILESTONES['item:DIVAN_DRILL'].ladder === 'mining-drill');
  assert.ok(Object.keys(MILESTONES).filter(id => id.startsWith('item:')).length >= 150);
  assert.ok(!Object.keys(MILESTONES).some(id => id.startsWith('acc:')));
  const st = stateOf(ctxOf(ownercatMember()), 'item:DIVAN_DRILL');
  assert.notEqual(st.kind, 'item'); // это проверка цели (лестница), а не «вещь лежит в инвентаре»
});

test('файл решений маршрута: только id справочника, у каждого opens есть «зачем» и автор', async () => {
  const fs = await import('node:fs');
  const route = JSON.parse(fs.readFileSync(new URL('../src/plan/data/route.json', import.meta.url), 'utf8'));
  const cat = JSON.parse(fs.readFileSync(new URL('./fixtures/plan-catalog.json', import.meta.url), 'utf8'));
  assert.deepEqual(Object.keys(route).sort(), ['$comment', 'milestones', 'nodes', 'opens']);
  const KNOWN = /^(item|mob|feature|island|hotm|hotf|garden|skill|catacombs|slayer|slayer_boss|floor|kuudra|collection|rift_zone|rep|dojo|crimson|trophy|sb|mp|money):/;
  const ids = new Set([...Object.keys(route.milestones), ...Object.keys(route.nodes), ...route.opens.flatMap(o => [o.from, o.to])]);
  for (const id of ids) {
    assert.match(id, KNOWN, `${id}: не id справочника`);
    if (/^item:/.test(id) && !/^item:ESSENCE_/.test(id)) assert.ok(cat.items[id.slice(5)] || Object.values(cat.items).length, `${id}: нет в справочнике`);
  }
  for (const id of Object.keys(route.milestones)) if (/^item:/.test(id)) assert.ok(cat.items[id.slice(5)], `${id}: вещи нет в справочнике`);
  for (const o of route.opens) { assert.ok(o.why && o.why.length <= 100, `opens ${o.from}>${o.to}: «зачем» пусто или длиннее 100`); assert.ok(o.by, `opens ${o.from}>${o.to}: нет автора`); }
});

test('редактор: goalTree, describeAll, nodeInfo и validateOverlay чистые — слой правок не меняет текущий граф', async () => {
  const { goalTree, describeAll, nodeInfo, validateOverlay: vo, OPENS: _o } = await import('../src/plan/index.js');
  const before = JSON.stringify((await import('../src/plan/graph.js')).OPENS);
  const ov = [{ op: 'add', kind: 'opens', key: 'item:SORROW_HELMET>feature:bestiary', value: { from: 'item:SORROW_HELMET', to: 'feature:bestiary', why: 'проба слоя правок', by: 'тест' }, by: 'тест', at: '2026-12-12', why: 'проверка' }];
  const t0 = goalTree(), t1 = goalTree({ overlay: ov });
  assert.ok(t1.edges.some(e => e.from === 'item:SORROW_HELMET' && e.to === 'feature:bestiary' && e.why === 'проба слоя правок'), 'правка видна в дереве с слоем');
  assert.ok(!t0.edges.some(e => e.why === 'проба слоя правок'), 'текущее дерево без слоя не изменилось');
  assert.ok(nodeInfo('item:SORROW_HELMET', { overlay: ov }).opens.some(o => o.to === 'feature:bestiary'));
  assert.ok(describeAll({ overlay: ov }).length > 0);
  assert.equal(JSON.stringify((await import('../src/plan/graph.js')).OPENS), before);
  assert.deepEqual(vo(ov).errors, []);
  assert.ok(vo([{ ...ov[0], kind: 'requires' }]).errors.some(e => /только opens и nodes/.test(e)));
});

test('planView: режим профиля и стиль; шаги только по выбранным направлениям', async () => {
  const { planView } = await import('../src/plan/index.js');
  const base = newbieMember();
  const a = planView(ctxOf(base));
  assert.equal(a.mode.id, 'normal'); assert.equal(a.style, 'auto');
  assert.equal(a.now.length, 0, 'без выбора направления сайт шаги не навязывает');
  assert.ok(a.directions.length >= 5 && a.directions.filter(d => d.hint).length === 1, 'направления на выбор, одна пометка «ближе всего»');
  assert.ok(!a.directions.some(d => ['slayers', 'dungeons', 'kuudra', 'dragons'].includes(d.id)), 'Slayers и Dungeons — не отдельные направления');
  assert.ok(a.directions.find(d => d.id === 'combat').branches.some(x => x.id === 'slayers'), 'Slayers внутри Combat, как в группах гайдов');
  const b = planView(ctxOf(base), { focus: 'combat' });
  assert.equal(b.focus, 'combat', 'направление одно');
  assert.ok(b.now.length >= 2 && b.now.every(s => ['combat', 'slayers', 'bestiary', 'dungeons', 'kuudra', 'dragons'].includes(s.branch) && s.branchTitle));
  assert.ok(new Set(b.now.map(s => s.branch)).size >= 2, 'по шагу из каждой ветки направления');
  assert.equal(planView(ctxOf(base), { focus: ['mining', 'combat'] }).focus, 'mining', 'из списка берётся первое');
  assert.equal(planView(ctxOf(base), { focus: 'нет-такого' }).focus, null);
  assert.ok(planView(ctxOf(base), { focus: 'mining' }).now.every(s => s.branch === 'mining'));
  assert.ok(!('more' in b), 'блока «другие направления» больше нет');
  const iron = planView(ctxOf({ ...base, gameMode: 'ironman' }), { style: 'buy', focus: 'combat' });
  assert.equal(iron.style, 'farm', 'без рынка стиль «покупать» невозможен');
  assert.ok(!iron.now.some(s => s.how === 'buy' || s.how === 'farm-or-buy'));
  const stranded = planView(ctxOf({ ...base, gameMode: 'island' }));
  assert.equal(stranded.mode.id, 'island');
  assert.ok(!stranded.directions.some(d => d.id === 'market'));
});

test('planView: слишком сильный босс Slayer не берётся в шаги, причина — в skipped и в «Усилить сначала»', async () => {
  const { planView } = await import('../src/plan/index.js');
  const m = newbieMember();
  const ok = planView(ctxOf(m), { branch: 'slayers', max: 6 });
  assert.ok(ok.now.some(s => s.id === 'slayer_boss:zombie:2'));
  const weak = planView(ctxOf(m), { branch: 'slayers', max: 6, slayerPlanFn: () => ({ tiers: [{ verdict: 'proven' }, { verdict: 'hard', lack: ['damage'] }] }) });
  assert.ok(!weak.now.some(s => s.id === 'slayer_boss:zombie:2'));
  assert.ok(weak.skipped.some(x => x.id === 'slayer_boss:zombie:2' && x.kind === 'power'));
  const g = weak.next.find(x => x.blocker.id === 'power:slayer_boss:zombie:2');
  assert.ok(g && g.blocker.power && /Усилить сначала/.test(g.blocker.title.ru));
  // причина — числами: сколько длится бой, какой срок у босса и свои попытки
  const reason = t => planView(ctxOf(m), { branch: 'slayers', max: 6, slayerPlanFn: () => ({ tiers: [{ verdict: 'proven' }, { verdict: 'hard', kills: 0, attempts: 0, best: { weapon: { name: 'Undead Sword' } }, ...t }] }) }).skipped.find(x => x.id === 'slayer_boss:zombie:2').reason;
  assert.equal(reason({ lack: ['damage'], ttk: 252, late: true, limit: 180 }), 'по расчёту не хватает урона: с Undead Sword бой ~4 мин 20 с, а босс исчезает через 3 мин');
  assert.equal(reason({ lack: ['damage', 'survive'], ttk: 100, attempts: 1 }), '0 побед из 1 попытки; по расчёту не хватает урона и живучести: с Undead Sword бой ~2 мин');
  assert.equal(reason({ failed: true, ttk: 40, attempts: 6 }), '0 побед из 6 попыток; по статам бой посильный (с Undead Sword бой ~40 с), но попытки пока неудачные: разбери механики босса в гайде');
  // Inferno Demonlord без кинжалов: одной покупки мало, если с парой не хватает и урона
  const dagger = verdict => ({ verdict: 'no-weapon', dagger: true, hypo: { verdict, lack: ['damage'] } });
  assert.equal(reason(dagger('no')), 'нужны кинжалы, но и с ними не хватает урона');
  assert.equal(reason(dagger('hard')), 'нужны кинжалы для этого тира');
});

test('«по силам»: редкий дракон, закрытый источник, этап и вход в ветку отсекают цель с причиной', async () => {
  const { planView } = await import('../src/plan/index.js');
  const { feasibility, itemPath } = await import('../src/plan/feasible.js');
  const price = id => ({ SUMMONING_EYE: 900000 }[id] || 0);
  const own = makeCtx(ownercatMember(), null, null, { price });
  const o = { market: true, style: 'auto', price, liquid: 75e6, me: 3 };
  const sup = feasibility(own, 'mob:SUPERIOR_ENDER_DRAGON_BOSS', o);
  assert.ok(!sup.ok && /4%/.test(sup.reason + '') || sup.kind === 'source', 'Superior: 4% призывов или сначала первый дракон');
  const v = planView(own, { focus: 'combat', allSkipped: true });
  assert.ok(!v.now.some(s => s.id === 'mob:SUPERIOR_ENDER_DRAGON_BOSS'), 'Superior Dragon не шаг «сейчас»');
  assert.ok(v.skipped.some(x => x.id === 'mob:SUPERIOR_ENDER_DRAGON_BOSS' && x.reason));
  assert.ok(v.skipped.some(x => x.id === 'item:TERMINATOR' && /Judgement Core/.test(x.reason)), 'Terminator: шанс дропа Judgement Core мал');
  assert.ok(![...v.now, ...v.skipped].some(x => /GIANTS_SWORD|LIVID_DAGGER/.test(x.id)), "Giant's Sword и Livid Dagger — не цели: их не советуем покупать, только узнаём в вещах");
  const nb = ctxOf(newbieMember());
  const n = planView(nb, { focus: 'combat', allSkipped: true });
  assert.ok(!n.directions.find(d => d.id === 'combat').branches.some(x => x.id === 'dungeons' || x.id === 'dragons'), 'новичку Dungeons и драконы не предлагаются');
  // вход в ветку: до Entrance оружие для Dungeons не предлагается, хотя Super Cleaver ничего не требует
  assert.match(feasibility(nb, 'item:SUPER_CLEAVER', { ...o, me: 1 }).reason + '', /Entrance/);
  assert.ok(![...n.now, ...n.skipped].some(x => /CLEAVER|BONZO_STAFF|MACHINE_GUN_BOW/.test(x.id)));
  assert.ok(n.skipped.some(x => x.id === 'island:combat_3' && x.kind === 'stage'));
  assert.ok(!n.now.some(s => /^slayer:(blaze|enderman|wolf):/.test(s.id)), 'уровни Slayer без победы над боссом не советуются');
  assert.equal(itemPath(nb, 'ASPECT_OF_THE_END', { ...o, market: false, liquid: 0 }).ok, true, 'крафт из коллекции доступен');
  for (const s of [...v.now, ...n.now]) assert.ok(s.title && s.branch);
});

test('«Дополнительные занятия»: нейтральные цели отдельным списком со строкой пользы из справочника', async () => {
  const { planView } = await import('../src/plan/index.js');
  const { buildRoadmap } = await import('../src/advisor/index.js');
  const v = planView(ctxOf(newbieMember()), { focus: 'mining', legacy: buildRoadmap(newbieMember(), {}, {}, {}) });
  const fs = v.extras.find(x => x.id === 'feature:fairy_souls');
  assert.ok(fs && /Backpack/.test(fs.gives) && /SkyBlock XP/.test(fs.gives));
  assert.ok(v.extras.some(x => x.id === 'feature:minion_slots'));
  assert.ok(v.extras.every(x => x.gives && x.gives.length > 20));
  assert.ok(!v.directions.some(d => ['misc', 'minions', 'museum', 'bestiary'].includes(d.id)), 'занятия не направления');
  assert.ok(Array.isArray(v.setup) && !v.now.some(s => s.id === 'feature:museum_api'));
});

test('branchView: срез ветки — ближайший шаг и блокеры только этой ветки', async () => {
  const { branchView } = await import('../src/plan/index.js');
  const v = branchView(ctxOf(newbieMember()), 'mining');
  assert.equal(v.branch, 'mining');
  assert.ok(v.step && v.step.branch === 'mining');
  for (const g of v.next) assert.ok(g.blocker.branch === 'mining' || g.unlocks.some(u => u.branch === 'mining'));
});

test('cookie и God Potion — советы «по карману», а не цели; в Dungeons совета нет', async () => {
  const { planView } = await import('../src/plan/index.js');
  const { adviceTips } = await import('../src/plan/view.js');
  const m = newbieMember();
  assert.ok(!planView(ctxOf(m)).now.some(s => /cookie|god_potion/i.test(s.id)));
  assert.ok(!Object.keys(goalTree({ ctx: ctxOf(m) }).nodes).some(id => /cookie|god_potion/.test(id)));
  const rich = { ...ctxOf({ ...m, purse: 100e6 }), liquid: 100e6 };
  const legacy = [{ id: 'cookie', cost: 13e6 }];
  const t = adviceTips(rich, { cookie: false, bits: 2000 }, legacy, 'mining');
  assert.deepEqual(t.map(x => x.id), ['cookie', 'god_potion'], 'Bits тратятся и без активного cookie');
  assert.deepEqual(adviceTips({ liquid: 20e6 }, { cookie: false }, legacy, 'mining'), [], 'без запаса денег совета нет');
  assert.deepEqual(adviceTips(rich, { cookie: false }, legacy, 'dungeons'), [], 'в Dungeons не советуем');
  assert.deepEqual(adviceTips({ liquid: 0 }, { cookie: true, bits: 2000, effects: {} }, [], 'mining').map(x => x.id), ['god_potion']);
  assert.deepEqual(adviceTips({ liquid: 0 }, { cookie: true, bits: 900 }, [], 'mining'), []);
});

test('«по силам»: требования вещи и её ингредиентов, события, шанс призыва, вещь только для Bingo', async () => {
  const { planView } = await import('../src/plan/index.js');
  const { feasibility, itemPath, requiresOk } = await import('../src/plan/feasible.js');
  const { eventOf } = await import('../src/catalog/modes.js');
  const o = { market: true, style: 'auto', price: () => 0, liquid: 8e6, me: 3 };
  const m = ownercatMember();
  m.crimson = { ...m.crimson, kuudra: { basic: 2, hot: 2, burning: 0, fiery: 0, infernal: 0 } };
  const own = ctxOf(m);
  // носить Fiery — Combat 37 и пройденный Kuudra Fiery (справочник, requires): купленная тоже не годится
  for (const id of ['item:FIERY_CRIMSON_CHESTPLATE', 'item:INFERNAL_CRIMSON_CHESTPLATE']) {
    const f = feasibility(own, id, { ...o, price: () => 1, liquid: 1e9 });
    assert.ok(!f.ok && f.kind === 'req' && /Kuudra/.test(f.reason), `${id}: ${JSON.stringify(f)}`);
  }
  assert.equal(stateOf(own, 'kuudra:basic').done, true);
  const m2 = ownercatMember(); m2.crimson = { ...m2.crimson, kuudra: { basic: 0, hot: 1 } };
  assert.equal(stateOf(ctxOf(m2), 'kuudra:basic').done, true, 'старший тир пройден — младший тоже');
  // Superior Dragon Armor: Catacombs 14 у самой вещи; фрагменты — с дракона, который выпадает в 4% призывов
  const iron = newbieMember(); iron.gameMode = 'ironman';
  const ic = ctxOf(iron);
  assert.equal(requiresOk(ic, 'SUPERIOR_DRAGON_HELMET').ok, false);
  const frag = itemPath(own, 'SUPERIOR_FRAGMENT', { ...o, market: false });
  assert.ok(frag.ok || /4%/.test(frag.reason), JSON.stringify(frag));
  // Frost Wisp: Wisp Upgrade Stone ← Kelvin Inverter с Inferno Demonlord (Blaze Slayer 3)
  const weak = ownercatMember(); weak.slayers = { ...weak.slayers, blaze: { level: 2, kills: { 1: 5 } } };
  const fw = itemPath(ctxOf(weak), 'FROST_WISP;2', { ...o, market: false });
  assert.ok(!fw.ok && /Blaze Slayer 3|Inferno/.test(fw.reason), JSON.stringify(fw));
  // Bingo Talisman обычному профилю не получить; на профиле Bingo запрета нет
  assert.ok(/Bingo/.test(itemPath(own, 'BINGO_TALISMAN', o).reason));
  // события: способ с меткой события шагом не считается; Dark Auction — расписание, не событие
  assert.equal(eventOf({ where: 'event:traveling_zoo' }), 'Traveling Zoo');
  assert.equal(eventOf({ refs: [{ kind: 'event', id: 'spooky_festival' }] }), 'Spooky Festival');
  assert.equal(eventOf({ where: 'event:dark_auction' }), null);
  // 10.11.2026 ни одно из них по календарю не идёт, а в реальном декабре открыт Jerry's Workshop — Einary продаёт White Gift Talisman
  own.now = ic.now = Date.parse('2026-11-10T12:00:00Z');
  assert.equal(itemPath({ ...own, now: Date.parse('2026-12-20T12:00:00Z') }, 'WHITE_GIFT_TALISMAN', o).ok, true);
  for (const id of ['CANDY_TALISMAN', 'WHITE_GIFT_TALISMAN', 'FRESHLY_BAKED_TALISMAN', 'BEASTMASTER_CREST_COMMON', 'REFINED_MINERAL', 'TIGER;4']) {
    const r = itemPath(own, id, o);
    assert.ok(!r.ok && r.kind === 'event', `${id}: ${JSON.stringify(r)}`);
  }
  // Kat: Legendary поднимается только с Taming 20 и за монеты
  const lion = itemPath(ic, 'LION;4', { ...o, market: false, liquid: 1e5 });
  assert.equal(lion.ok, false);
  const v = planView(ic, { focus: 'accessories', max: 12, allSkipped: true });
  assert.ok(!v.now.some(s => /BINGO_TALISMAN|CANDY_TALISMAN|WHITE_GIFT/.test(s.id)));
  // этап шага — по вещи справочника, а не по ступени лестницы питомцев
  const all = ['combat', 'fishing', 'mining'].flatMap(f => planView(own, { focus: f, max: 12 }).now);
  for (const s of all.filter(x => /^item:/.test(x.id))) assert.ok(s.stageRu, s.id);
  assert.ok(!all.some(s => s.id === 'mob:VANQUISHER_MONSTER' && s.branch === 'kuudra'));
});

test('«по силам»: NPC внутри этажа Dungeons (Zodd — Floor V и выше) ждёт, пока этаж откроется, но не победы на нём', async () => {
  const { itemPath } = await import('../src/plan/feasible.js');
  const cat = getCatalog(), id = 'GENERAL_MEDALLION', o = { market: false, style: 'farm', price: () => 0, liquid: 5e6 };
  const zodd = { id: 'zodd', kind: 'npc_shop', output: id, by: 'ZODD_NPC', inputs: [{ id: 'SKYBLOCK_COIN', count: 1e6 }], count: 1, req: 'Catacombs Floor V', reqNode: 'floor:F5' };
  setCatalog({ ...cat, items: { ...cat.items, [id]: { ...cat.items[id], id, sources: ['zodd'] } }, sources: { ...cat.sources, zodd } });
  try {
    const shut = itemPath(ctxOf(newbieMember()), id, o);
    assert.deepEqual([shut.ok, shut.need, shut.reason], [false, 'floor:F5', 'NPC стоит в Catacombs Floor V, а этот этаж ещё закрыт']);
    const m = ownercatMember(); // F4 пройден и Catacombs 14: F5 открыт, хотя ещё не пройден
    m.dungeons = { ...m.dungeons, catacombs: { level: 14 }, floors: { 0: 1, 1: 1, 2: 1, 3: 1, 4: 1 } };
    assert.equal(itemPath(ctxOf(m), id, o).ok, true);
  } finally { setCatalog(cat); }
});

test('старый шаг цепляется к цели, только когда он про неё: Pet Score не про Lion, «Пройди F2» не про Catacombs 9', async () => {
  const { planView } = await import('../src/plan/index.js');
  const legacy = [
    { id: 'pet-score', title: 'Pet Score 179 → 225', why: 'Magic Find', how: ['Купи 22 питомца'], cost: 10901486, items: ['LION;4', 'BLUE_WHALE;4', 'TIGER;4'] },
    { id: 'dungeon-cata', title: 'Пройди F2', why: 'Catacombs', how: ['Пройди F2 с группой'], effort: 'часы' },
  ];
  const m = ownercatMember();
  for (const f of ['combat', 'fishing', 'foraging']) for (const s of planView(makeCtx(m, null, null, {}), { focus: f, max: 12, legacy }).now) {
    if (/^item:\w+;\d$/.test(s.id)) assert.notEqual(s.legacy?.id, 'pet-score', s.id);
    if (/^catacombs:/.test(s.id)) assert.equal(s.legacy, null, s.id);
  }
});

test('«как выполнить»: шаг квеста из справочника и разбор «как получить» вместо сырой английской строки', async () => {
  const { planView } = await import('../src/plan/index.js');
  const { questStep } = await import('../src/catalog/quests.js');
  const { requiresOk } = await import('../src/plan/feasible.js');
  const q = questStep('WEDDING_RING_0');
  assert.equal(q.step, 1);
  assert.ok(/Juliette/.test(q.lines[0]) && /-456/.test(q.lines[1]) && /Yellow Rock/.test(q.lines[2]));
  assert.equal(questStep('WEDDING_RING_9').of, 10);
  assert.equal(questStep('ASPECT_OF_THE_END'), null);
  const nb = ctxOf(newbieMember());
  assert.equal(requiresOk(nb, 'WEDDING_RING_3').ok, false, 'шаг 4 квеста — на Crimson Isle');
  const obtain = id => ({ methods: [{ kind: 'trade', title: 'Stranded', steps: [{ text: 'x', warn: true }] }, { kind: 'npc', best: true, title: `Купить у NPC (${id})`, total: 10000, place: { name: 'Combat Merchant', islandRu: 'Hub', coords: [-50, 69, -67], warp: { warp: 'stonks' } }, steps: [{ text: 'Отправляйся: Hub' }, { text: 'Купи' }] }] });
  const v = planView(nb, { focus: 'accessories', max: 60, obtain });
  const ring = v.now.find(s => s.id === 'item:WEDDING_RING_0');
  if (ring) { assert.equal(ring.obtain.kind, 'quest'); assert.ok(ring.obtain.steps.length >= 4); }
  const other = v.now.find(s => /^item:/.test(s.id) && s.id !== 'item:WEDDING_RING_0');
  assert.equal(other.obtain.kind, 'npc');
  assert.deepEqual(other.obtain.place, { name: 'Combat Merchant', island: 'Hub', coords: [-50, 69, -67], warp: 'stonks' });
  assert.equal(other.obtain.steps.length, 2);
});


test('«как выполнить»: состав крафта раскрыт, способ дороже свободных монет уступает тому, что по карману', async () => {
  const { planView } = await import('../src/plan/index.js');
  const nb = ctxOf(newbieMember());
  const tree = [{ id: 'A', name: 'Enchanted Diamond', count: 8, total: 12800, via: 'bazaar', viaRu: 'Bazaar' }, { id: 'B', name: 'Stick', count: 1, total: null, via: 'none', viaRu: '' }];
  const obtain = () => ({ methods: [
    { kind: 'market', best: true, title: 'Купить на аукционе', total: 5e9, steps: [{ text: 'Купи.' }] },
    { kind: 'forge', title: 'Выковать в Forge', total: null, steps: [{ text: 'Собери ингредиенты:', tree }, { text: 'Жди 7 дн..' }] },
  ] });
  const v = planView(nb, { focus: 'accessories', max: 60, obtain });
  const st = v.now.find(s => s.obtain && s.obtain.kind !== 'quest');
  assert.ok(st);
  assert.equal(st.obtain.kind, 'forge');
  assert.deepEqual(st.obtain.steps, ['Собери ингредиенты:', '— 8× Enchanted Diamond: Bazaar, ~12,8 тыс. монет', '— Stick', 'Жди 7 дн.']);
});

test('«как выполнить»: без рынка источник ингредиента берётся из справочника, способ не по карману не показывается', async () => {
  const { planView } = await import('../src/plan/index.js');
  const im = newbieMember(); im.gameMode = 'ironman';
  const tree = [{ id: 'TITANIUM_TALISMAN', name: 'Titanium Talisman', count: 1, total: null, via: 'none', viaRu: 'выпадает с кого-то' }];
  const v = planView(ctxOf(im), { focus: 'accessories', max: 60, obtain: () => ({ methods: [{ kind: 'forge', best: true, title: 'Выковать в Forge', total: null, steps: [{ text: 'Собери ингредиенты:', tree }] }] }) });
  const st = v.now.find(s => s.obtain && s.obtain.kind === 'forge');
  assert.ok(st);
  assert.equal(st.obtain.steps[1], '— Titanium Talisman: сделать в Forge: Refined Titanium ×2 (нужно: Heart of the Mountain 2)');
  const poor = planView(ctxOf(newbieMember()), { focus: 'accessories', max: 60, obtain: () => ({ methods: [{ kind: 'market', best: true, title: 'Купить на аукционе', total: 5e9, steps: [{ text: 'Купи.' }] }] }) });
  assert.ok(poor.now.every(s => !s.obtain || s.obtain.kind === 'quest'));
});
test('описание Hypixel «как получить» показывается по-русски, названия — как в игре', async () => {
  const { obtainRu } = await import('../src/catalog/obtain-text.js');
  assert.equal(obtainRu('Purchased from Anita in Garden.'), 'Купить у Anita: Garden.');
  assert.equal(obtainRu('Earned upon completing Trial of Fire I.'), 'Награда за Trial of Fire I.');
  assert.equal(obtainRu('Dropped rarely from Kuudra - Burning Tier or higher.'), 'Редкий дроп: Kuudra - Burning Tier и выше.');
  assert.equal(obtainRu('Purchased at the Dark Auction.'), 'Купить на Dark Auction.');
  assert.equal(obtainRu('Something unknown.'), 'Something unknown.');
  assert.equal(obtainRu('Mining Fiesta: редкий дроп с руд'), 'Mining Fiesta: редкий дроп с руд');
});

test('аксессуары-цели: вещей вне игры нет, одиночные с путём добычи есть (по пометкам справочника)', () => {
  const ids = new Set(accessoryLines().flatMap(l => l.chain));
  for (const t of [4, 5, 6, 7]) assert.ok(!ids.has(`PERSONAL_COMPACTOR_${t}000`), `legacy Personal Compactor ${t}000 не цель`);
  for (const k of ['MINING', 'FARMING', 'FISHING', 'COMBAT', 'FORAGING', 'HUSBANDRY']) assert.ok(ids.has(`PERSONAL_COMPACTOR_${k}_4000`), k);
  assert.ok(ids.has('PERSONAL_DELETOR_4000'), 'Personal Deletor в игре остался');
});
import { accessoryLines } from '../src/plan/catalog-link.js';

test('справочник — истина для целей-вещей: каждая есть в справочнике и не помечена «вне игры»', async () => {
  const { MILESTONES } = await import('../src/plan/graph.js');
  const { getCatalog, goneFromGame } = await import('../src/plan/catalog-link.js');
  const items = getCatalog().items, bad = [];
  for (const [id, m] of Object.entries(MILESTONES)) for (const i of new Set([...(m.items || []), ...(m.item ? [m.item] : [])])) {
    if (!items[i]) bad.push(`${id}: ${i} нет в справочнике`);
    else if (goneFromGame(i)) bad.push(`${id}: ${i} вне игры (${items[i].labels.path.none})`);
  }
  assert.deepEqual(bad, []);
});

test('«как получить»: фразы Hypixel про ступени и рецепты аксессуаров по-русски', async () => {
  const { obtainRu } = await import('../src/catalog/obtain-text.js');
  assert.equal(obtainRu('Upgrade earned upon reaching Mutation Milestone IV.'), 'Следующая ступень. Награда за Mutation Milestone IV.');
  assert.equal(obtainRu('Purchased from Zodd, who can be found rarely in The Catacombs - Floor V or above.'), 'Купить у Zodd (встречается редко): Catacombs - Floor V и выше.');
  assert.equal(obtainRu("Crafted using Refined Mineral found rarely when mining Ores when Mayor Cole's Mining Fiesta perk is active."), 'Крафтится из: Refined Mineral, источник: добыча Ores, пока у мэра Cole перк Mining Fiesta.');
  assert.equal(obtainRu('Earned by speaking to all 7 Dwarven Kings in the Dwarven Mines.'), 'Награда за разговор со всеми Dwarven Kings (7): Dwarven Mines.');
  assert.equal(obtainRu('Crafted using Cropie found from farming while wearing Tater Armor.'), 'Крафтится из: Cropie, источник: Farming в Tater Armor.');
  assert.equal(obtainRu('Upgraded by reaching higher tiers of the Trial of Fire.'), 'Улучшается за следующие ступени испытания Trial of Fire.');
  assert.equal(obtainRu('Recipe unlocked from Speed Talisman.'), 'Рецепт открывает Speed Talisman.');
  assert.equal(obtainRu('Upgrade purchased from Fear Mongerer during Spooky Festivals.'), 'Следующая ступень. Купить у Fear Mongerer, когда идёт Spooky Festivals.');
  assert.match(obtainRu('Upgraded using Plasma and Sorrow dropped from Ghosts in the Deeper Caverns.'), /^Улучшается с помощью: Plasma и Sorrow, источник: Ghosts/);
});

test('стиль «покупать»: вещь дороже свободных монет не шаг; иначе цена покупки отдельно от цены шага', async () => {
  const { planView } = await import('../src/plan/view.js');
  const m = ownercatMember();
  // цель берём из самого плана: первый шаг-вещь направления, которую не крафтят и не продают NPC (их цену план знает и без рынка)
  const cat = getCatalog(), found = s => /^item:/.test(s.id) && !(cat.items[s.id.slice(5)]?.sources || []).some(x => /^(craft|forge|npc_shop|trade)$/.test(cat.sources[x]?.kind));
  const base = planView(makeCtx(m, null, null, {}), { focus: 'accessories', style: 'farm', max: 60 }).now.find(found);
  assert.ok(base, 'в Accessories есть шаг-вещь');
  const price = id => (`item:${id}` === base.id ? 19e6 : 0);
  const ctx = liquid => ({ ...makeCtx(m, null, null, {}), liquid, price });
  const buy = planView(ctx(8e6), { focus: 'accessories', style: 'buy', max: 60, allSkipped: true });
  assert.ok(!buy.now.some(s => s.id === base.id), 'при «покупать» дорогой вещи в шагах нет');
  const skip = buy.skipped.find(s => s.id === base.id);
  assert.equal(skip?.kind, 'cost');
  assert.match(skip.reason, /купить — ~19 млн монет/);
  const near = planView({ ...ctx(8e6), price: id => price(id) && 12.56e6 }, { focus: 'accessories', style: 'buy', max: 60, allSkipped: true }).skipped.find(s => s.id === base.id);
  assert.match(near.reason, /~12,56 млн монет/, 'дробь — с запятой');
  const st = planView(ctx(8e6), { focus: 'accessories', style: 'farm', max: 60 }).now.find(s => s.id === base.id);
  assert.ok(st, 'при «фармить» шаг остаётся');
  assert.equal(st.cost, null); assert.equal(st.buyPrice, 19e6);
});

test('«Путь» по аксессуарам: порядок и цена — как в советах, старшая ступень по карману — вместо младших', async () => {
  const { planView } = await import('../src/plan/index.js');
  const nb = newbieMember(), line = accessoryLines().find(l => l.chain[0] === 'COPPER_TALISMAN').chain;
  const row = (id, at, more = {}) => ({ id, name: id, gain: 8, price: 80_000, fullPrice: 80_000, perMp: 10_000, at, ...more });
  // в разделе «Аксессуары» — каждая ступень линии, которая добавит очков (parse/gear.js analyzeAccessories), младшая тоже
  const acc = { missing: [row(line[0], 'craft', { gain: 3, price: 20_000, fullPrice: 20_000, perMp: 6_667 }), row(line[1], 'craft'), row('PESTHUNTER_BADGE', 'npc'), row('COIN_TALISMAN', 'npc', { wait: 'только в Spooky Festival' })], steps: [] };
  const legacy = [{ id: 'mp-put', title: 'Положи в Accessory Bag', why: 'x', how: ['a'] }, { id: 'mp-cheap', title: 'Докупи', why: 'x', how: ['a'], items: ['PESTHUNTER_BADGE', line[1]] }];
  const view = liquid => planView({ ...makeCtx(nb, acc, null, { price: () => 5e6 }), liquid }, { focus: 'accessories', max: 60, legacy, allSkipped: true });
  const rich = view(200_000), at = id => rich.now.findIndex(s => s.id === `item:${id}`), step = id => rich.now[at(id)];
  assert.deepEqual([at('PESTHUNTER_BADGE'), at(line[1])], [0, 1], rich.now.slice(0, 4).map(s => s.id).join(' '));
  assert.equal(at(line[0]), -1, 'Brass Ring берут сразу — Brass Talisman шагом не нужен');
  assert.equal(step(line[1]).cost, 80_000, 'цена крафта, а не аукциона');
  assert.equal(step(line[1]).why[0].why.replace(/\s/g, ' '), '+8 Accessory Power, ~10 тыс. монет за 1 AP');
  // у NPC, который сейчас этого не продаёт, цена не его, а рыночная; она не по карману — цена материалов: 128 Emerald у NPC по 12 монет
  const able = view(6e6).now.find(s => s.id === 'item:COIN_TALISMAN');
  assert.equal(able.buyPrice ?? able.cost, 5e6);
  assert.equal(step('COIN_TALISMAN').buyPrice ?? step('COIN_TALISMAN').cost, 128 * 12);
  // денег на старшую нет — начинать с младшей
  const poor = view(100);
  assert.ok(poor.now.some(s => s.id === `item:${line[0]}`) && !poor.now.some(s => s.id === `item:${line[1]}`));
});

test('«как выполнить»: свой ингредиент — «уже есть», срок и условие NPC — рядом с его именем', async () => {
  const { planView } = await import('../src/plan/index.js');
  const tree = [{ id: 'A', name: 'Enchanted Diamond', count: 8, have: 8, need: 0, total: 0, via: 'bazaar', viaRu: 'Bazaar' },
    { id: 'B', name: 'New Year Cake Bag', count: 1, total: 250_000, via: 'npc', viaRu: 'NPC Baker за 250 тыс. монет', when: 'только в New Year Celebration', reqRu: 'Social 3' }, { id: 'C', name: 'Chest', count: 1, total: null, via: 'npc', viaRu: 'NPC Builder' }];
  const obtain = () => ({ methods: [{ kind: 'craft', best: true, title: 'Скрафтить', total: null, steps: [{ text: 'Собери ингредиенты:', tree }] }] });
  const st = planView(ctxOf(newbieMember()), { focus: 'accessories', max: 60, obtain }).now.find(s => s.obtain?.kind === 'craft');
  assert.deepEqual(st.obtain.steps.slice(1), ['— 8× Enchanted Diamond: уже есть', '— New Year Cake Bag: NPC Baker за 250 тыс. монет (только в New Year Celebration; нужно: Social 3), ~250 тыс. монет', '— Chest: NPC Builder']);
});
