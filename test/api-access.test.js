// Какие переключатели API Settings видны сайту: плашка «Сайт видит профиль не целиком» и гайд setup
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseMember } from '../src/parse/profile.js';
import { apiAccess, apiOff } from '../src/parse/api-access.js';
import { buildGuide } from '../src/guides/index.js';

const raw = (mem, profile = {}) => ({ profile_id: 'p', cute_name: 'Banana', members: { u1: { player_data: {}, profile: {}, ...mem } }, ...profile });

test('наигранный профиль без скиллов и коллекций: эти два выключены, Inventory выключен, банка нет', async () => {
  const m = await parseMember(raw({ leveling: { experience: 4000 } }), 'u1', {});
  assert.deepEqual(m.apiAccess, { skills: 'off', collections: 'off', inventory: 'off', vault: 'unknown', museum: 'unknown', banking: 'off' });
  assert.deepEqual(apiOff(m.apiAccess).map(s => s.key), ['skills', 'collections', 'inventory']);
});

test('новый профиль (уровень 0): пустые скиллы и коллекции — «пока нет данных», а не «выключено»', async () => {
  const m = await parseMember(raw({}), 'u1', {});
  assert.equal(m.apiAccess.skills, 'unknown');
  assert.equal(m.apiAccess.collections, 'unknown');
});

test('всё включено: опыт, коллекции, хранилище, музей и банк видны', () => {
  const a = apiAccess({
    m: { player_data: { experience: { SKILL_FARMING: 10 } }, collection: { WHEAT: 5 }, inventory: { personal_vault_contents: { data: '' } } },
    profile: { banking: { balance: 0 } }, inv: { apiDisabled: false }, museum: { status: 'ok' }, sbLevel: 20,
  });
  assert.deepEqual(a, { skills: 'on', collections: 'on', inventory: 'on', vault: 'on', museum: 'on', banking: 'on' });
  assert.equal(apiOff(a).length, 0);
});

test('музей без ответа или пустой — не знаем (его могли ещё не открывать)', () => {
  assert.equal(apiAccess({ museum: { status: 'off' }, sbLevel: 100 }).museum, 'unknown');
  assert.equal(apiAccess({ museum: null, sbLevel: 100 }).museum, 'unknown');
});

test('гайд setup: гостю общий вид, игроку — что выключено и шаг «Включи»', () => {
  const guest = buildGuide('setup', { guest: true });
  assert.ok(guest.sections[0].howto, 'короткие шаги «как делать» первыми');
  assert.ok(guest.sections.some(s => s.id === 'how'), 'подробные шаги с командами');
  const m = { apiAccess: { skills: 'on', collections: 'on', inventory: 'off', vault: 'on', museum: 'on', banking: 'off' } };
  const g = buildGuide('setup', m);
  assert.equal(g.status, 'progress');
  assert.match(g.summary, /Inventory/);
  assert.equal(g.next[0].title, 'Включи API: Inventory');
  assert.equal(g.sections.find(s => s.id === 'mine').items.find(i => i.key === 'inventory').state, 'off');
});
