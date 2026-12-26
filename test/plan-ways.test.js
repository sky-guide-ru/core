// «Путь»: цена, время и «Как» шага-вещи — об одном и том же способе (готовое на рынке, крафт, Forge, Kat, NPC), второй — одной строкой под ним
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { makeCtx } from '../src/advisor/lib/util.js';
import { setCatalog, planView } from '../src/plan/index.js';
import { goodsWay } from '../src/advisor/lib/rules/gear.js';
import { profileMode } from '../src/lib/profile-mode.js';
import { newbieMember } from './fixtures/newbie.js';

const cat = JSON.parse(fs.readFileSync(new URL('./fixtures/plan-catalog.json', import.meta.url), 'utf8'));
setCatalog(cat);
const H = 3600, DAY = 24 * H;
const market = total => ({ kind: 'market', best: false, title: 'Купить на аукционе', total, steps: [{ text: 'Найди лот.' }, { sell: true, text: 'Продать сразу: 1 монета.' }] });
const kat = (total, duration, o = {}) => ({ kind: 'kat', best: true, title: 'Повысить редкость питомца у Kat', total, duration, steps: [{ text: 'Отдай питомца.', ...(o.req ? { req: o.req } : {}) }], ...o.x });
const forge = (total, duration, req) => ({ kind: 'forge', best: true, title: 'Выковать в Forge', total, duration, req, steps: [{ text: 'Жди.' }] });

/** Шаг-вещь id из «Пути» игрока с монетами coins: ways — способы разбора «как получить» */
function step(id, { coins = 2e7, price = {}, ways = [], style, pets = [], focus = 'foraging', rows = [], mode = 'normal' } = {}) {
  const m = { ...newbieMember(), gameMode: mode, mode: profileMode(mode), purse: coins, personalBank: 0, bank: null, sbLevel: 30, pets };
  for (const k of ['combat', 'mining', 'farming', 'fishing', 'foraging', 'taming']) m.skills[k] = { ...m.skills[k], level: 24 };
  const acc = { list: [], missing: rows, steps: rows.map(r => ({ kind: 'buy', id: r.id, target: r.id, cost: r.price, gain: r.gain, at: r.at })), slots: { used: 5, known: 5, max: 20, free: 15, next: null }, free: [] };
  const v = planView(makeCtx(m, acc, null, { price: x => price[x] || 0, itemName: x => cat.items[x]?.name || x }), { focus, max: 200, style, allSkipped: true, obtain: x => (x === id ? { methods: ways } : null) });
  const s = v.now.find(x => x.id === `item:${id}`);
  assert.ok(s, `${id}: ${JSON.stringify(v.skipped.find(x => x.id === `item:${id}`) || v.now.map(x => x.id).slice(0, 12))}`);
  return { cost: s.cost, buy: s.buyPrice, time: s.time, how: s.how, kind: s.obtain?.kind, steps: s.obtain?.steps || [], last: s.obtain?.steps?.at(-1), title: s.title.ru };
}
const OCELOT = 'OCELOT;3';

test('питомец: Kat за час втрое дешевле готового — цена, время и «Как» про Kat, готовый — второй строкой', () => {
  const s = step(OCELOT, { price: { [OCELOT]: 2.7e6 }, ways: [market(2.7e6), kat(2.6e5, H)] });
  assert.deepEqual([s.cost, s.time, s.how, s.kind], [2.6e5, 'часы', 'make', 'kat']);
  assert.match(s.last, /^Или купить готовое: ~2,7\sмлн, без ожидания$/);
});

test('питомца держать у Kat или ковать несколько дней, а на готового деньги есть — готовый, дешёвый способ — строкой со сроком', () => {
  const s = step(OCELOT, { price: { [OCELOT]: 1.5e6 }, ways: [market(1.5e6), forge(3.4e5, 3 * DAY)] });
  assert.deepEqual([s.cost, s.time, s.kind], [1.5e6, 'минуты', 'market']);
  assert.match(s.last, /^Дешевле выковать в Forge: материалы ~340\sтыс\., 3\sдн\.$/);
  assert.ok(!s.steps.some(x => /Продать/.test(x)), 'как продать лишнее — не про «как получить»');
});

test('своего питомца младшей редкости поднимают у Kat, даже если это дни', () => {
  const pets = [{ type: 'OCELOT', tier: 'RARE', name: 'Ocelot', level: 40, exp: 1e5 }];
  const s = step(OCELOT, { pets, price: { [OCELOT]: 2.7e6 }, ways: [market(2.7e6), kat(3e5, 2 * DAY)] });
  assert.deepEqual([s.cost, s.time, s.kind], [3e5, 'дни', 'kat']);
  assert.match(s.title, /^Подними Ocelot/);
});

test('способ, до которого игрок не дорос, — только второй строкой, если он хотя бы вдвое дешевле, и с условием', () => {
  const req = { text: 'Taming 30', ok: false }, at = total => step(OCELOT, { price: { [OCELOT]: 2.7e6 }, ways: [market(2.7e6), kat(total, H, { req })] });
  assert.deepEqual([at(2.6e5).kind, at(2.6e5).cost], ['market', 2.7e6]);
  assert.match(at(2.6e5).last, /^Дешевле взять младшую редкость и поднять у Kat: ~260\sтыс\. за всё, 1 ч \(нужно: Taming 30\)$/);
  assert.equal(at(2e6).last, 'Найди лот.');
});

test('стиль: «покупать» — готовое, «фармить» — без рынка в «Как»', () => {
  const o = { price: { [OCELOT]: 2.7e6 }, ways: [market(2.7e6), kat(2.6e5, H)] };
  assert.deepEqual([step(OCELOT, { ...o, style: 'buy' }).kind, step(OCELOT, { ...o, style: 'buy' }).cost], ['market', 2.7e6]);
  assert.equal(step(OCELOT, { ...o, style: 'farm' }).kind, 'kat');
});

test('аксессуар из материалов: цена шага — готовые материалы с Bazaar, «из сырья» — в скобках; ковка 14 часов — не минуты', () => {
  const id = 'EXPERIENCE_RING', row = (o = {}) => ({ id, name: 'Experience Ring', rarity: 'UNCOMMON', gain: 5, price: 61e3, fullPrice: 61e3, perMp: 12200, upgradeFrom: null, family: [id], tier: [1, 1], how: 'craft', at: 'craft', req: null, ...o });
  const tree = [{ id: 'ENCHANTED_LAPIS_LAZULI', name: 'Enchanted Lapis Lazuli', count: 72, unit: 160, total: 11520, via: 'craft', viaRu: 'крафт', alt: { via: 'bazaar', unit: 850, viaRu: 'Bazaar' } }];
  const craft = { kind: 'craft', best: true, title: 'Скрафтить', total: 11520, steps: [{ text: 'Собери ингредиенты:', tree }] };
  const s = step(id, { focus: 'accessories', rows: [row()], price: { [id]: 2e5 }, ways: [market(2e5), craft] });
  assert.deepEqual([s.cost, s.time, s.how, s.kind], [61e3, 'минуты', 'make', 'craft']);
  assert.match(s.steps[1], /^— 72× Enchanted Lapis Lazuli: Bazaar, ~61,2\sтыс\. монет \(самому из сырья — ~11,5\sтыс\.\)$/);
  assert.match(s.last, /^Или купить готовое: ~200\sтыс\.$/);
  const slow = step(id, { focus: 'accessories', rows: [row({ forge: true, duration: 14 * H })], price: { [id]: 2e5 }, ways: [market(2e5), forge(61e3, 14 * H)] });
  assert.deepEqual([slow.time, slow.kind], ['часы', 'forge']);
});

test('без рынка способ один — тот, что даёт разбор', () => {
  const id = 'EXPERIENCE_RING', row = { id, name: 'Experience Ring', rarity: 'UNCOMMON', gain: 5, price: 0, fullPrice: 0, perMp: null, upgradeFrom: null, family: [id], tier: [1, 1], how: 'craft', at: null, req: null };
  const s = step(id, { mode: 'ironman', focus: 'accessories', rows: [row], ways: [{ kind: 'craft', title: 'Скрафтить', total: null, steps: [{ text: 'Скрафти.' }] }] });
  assert.deepEqual([s.cost, s.how, s.kind, s.last], [null, 'farm', 'craft', 'Скрафти.']);
});

test('снаряжение без шага советов: goodsWay называет выбранный способ и крафт, даже если выбран не он', () => {
  const m = newbieMember(), price = { FIG_AXE: 0, FIGSTONE_AXE: 3.23e6, FIGSTONE: 3.9e5, ENCHANTED_FIG_LOG: 2000, STRETCHING_STICKS: 1500 };
  m.skills.foraging = { ...m.skills.foraging, level: 20 };
  const ctx = coins => ({ ...makeCtx(m, null, null, { price: x => price[x] || 0, itemName: x => cat.items[x]?.name || x }), liquid: coins });
  const rich = goodsWay(ctx(1e8), ['FIGSTONE_AXE']), none = goodsWay(ctx(1e8), ['NO_SUCH_ITEM']);
  assert.equal(none, null);
  assert.equal(rich.ah, 3.23e6);
  assert.ok(rich.kind === 'ah' ? rich.cost === rich.ah : rich.craft.cost === rich.cost);
});
