// Свой меч не из списка оружия классов (Felthorn Reaper с F6, Atomsplit Katana): в Dungeons его сравнивают со ступенями по удару, поэтому сайт
// не зовёт менять его на меч слабее. Статы — справочник (данные Hypixel, сборка 24.12.2026), формула — вики Damage Calculation и Dungeon Items
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { setCatalog } from '../src/plan/index.js';
import { makeCtx } from '../src/advisor/lib/util.js';
import { GEAR_LADDERS, isClassWeapon } from '../src/catalog/gear.js';
import { ladderRules, replacedSets } from '../src/advisor/lib/rules/gear.js';
import { getTranslator } from '../i18n/lang.js';

const cat = JSON.parse(fs.readFileSync(new URL('./fixtures/plan-catalog.json', import.meta.url), 'utf8'));
cat.nodes['npc:OPHELIA_NPC'].title = 'Ophelia';
const native = { dungeon: { item: true } }, sword = (id, name, damage, strength, critical_damage, more = {}) => {
  cat.items[id] = { ...(cat.items[id] || { id, name, sources: [] }), category: 'SWORD', stats: { damage, strength, critical_damage }, ...more };
};
sword('SUPER_CLEAVER', 'Super Cleaver', 105, 20, 20, native);
sword('HYPER_CLEAVER', 'Hyper Cleaver', 175, 100, 100, native);
sword('GIANT_CLEAVER', 'Giant Cleaver', 235, 120, 120, native);
sword('BOUQUET_OF_LIES', 'Bouquet of Lies', 220, 300, 50, native);
sword('FELTHORN_REAPER', 'Felthorn Reaper', 275, 0, 115, { ...native, category: 'LONGSWORD', requires: [{ type: 'floor', node: 'floor:F6', text: 'Catacombs Floor VI' }] });
sword('ATOMSPLIT_KATANA', 'Atomsplit Katana', 305, 100, 50, { requires: [{ type: 'slayer', node: 'slayer:enderman:6', text: 'Enderman Slayer 6' }] });
setCatalog(cat);

const PRICE = { CLEAVER: 8e3, SUPER_CLEAVER: 208e3, HYPER_CLEAVER: 1.5e6, GIANT_CLEAVER: 6.5e6, BOUQUET_OF_LIES: 14.7e6, FELTHORN_REAPER: 26e6, ATOMSPLIT_KATANA: 30e6 };
const WEAPONS = GEAR_LADDERS.ladders.filter(isClassWeapon);
const ctxOf = ({ cls = 'berserk', f = 6, cata = 24, own = [], purse = 6e6, str = 400, cd = 300 } = {}) => Object.assign(makeCtx({
  gameMode: 'normal', purse, skills: { combat: { name: 'Combat', level: 40 } }, pets: [], slayers: { enderman: { name: 'enderman', level: 6 } },
  dungeons: { selectedClass: cls, catacombs: { level: cata }, classes: {}, floors: Object.fromEntries(Array.from({ length: f }, (_, i) => [i + 1, 5])), masterFloors: {} },
  inv: { inventory: own.map(id => ({ id, name: cat.items[id].name, count: 1, lore: [] })), armor: [], equipment: [], wardrobeSets: [] },
}, null, null, { price: id => PRICE[id] || 0, itemName: id => cat.items[id]?.name }), { power: { dungeon: { strength: str, crit_damage: cd } } });
const step = o => { let s = null; ladderRules(ctxOf(o), x => { s = x; }, { ladders: WEAPONS }); return s; };

test('Felthorn Reaper сильнее Hyper Cleaver: шаг ведёт от него к Giant Cleaver, а не «начни с Hyper Cleaver»', () => {
  const s = step({ own: ['FELTHORN_REAPER'] });
  assert.equal(s.title.replace(/^.*: /, ''), 'Felthorn Reaper → Giant Cleaver');
  assert.match(s.why, /В Dungeons бьёт сильнее, чем Felthorn Reaper\./);
  assert.doesNotMatch(s.how.join('\n'), /Felthorn Reaper[^\n]*можно продать/, 'свой меч может быть для слееров');
  assert.match(getTranslator().tr(s.why), /Hits harder in Dungeons than the Felthorn Reaper\./);
  // денег только на Hyper Cleaver — он слабее своего меча: дальше Giant Cleaver, на который надо копить
  const poor = step({ own: ['FELTHORN_REAPER'], purse: 1e6 });
  assert.ok(!poor || !/Hyper Cleaver/.test(poor.title), poor?.title);
  // а без него Hyper Cleaver — первый
  assert.match(step({ purse: 1e6 }).title, /начни с Hyper Cleaver/);
});

test('Atomsplit Katana не Dungeon item: на первых этажах бьёт сильнее Super Cleaver, а с ростом Catacombs — слабее Hyper Cleaver', () => {
  const first = step({ f: 1, cata: 5, own: ['ATOMSPLIT_KATANA'], purse: 1e6, str: 150, cd: 100 });
  assert.ok(!first || !/Super Cleaver/.test(first.title), first?.title);
  assert.match(step({ f: 5, cata: 20, own: ['ATOMSPLIT_KATANA'], purse: 2e6 }).title, /Atomsplit Katana → Hyper Cleaver/);
});

test('магу и лучнику чужой меч в счёт не идёт', () => {
  assert.doesNotMatch(step({ cls: 'archer', own: ['FELTHORN_REAPER'] })?.title || '', /Felthorn/);
  assert.doesNotMatch(step({ cls: 'mage', own: ['FELTHORN_REAPER'] })?.title || '', /Felthorn/);
});

test('в свой меч не из списка не вкладываемся, когда смена по карману', () => {
  assert.ok(replacedSets(ctxOf({ own: ['FELTHORN_REAPER'], purse: 7e6 })).has('FELTHORN_REAPER'));
  assert.ok(!replacedSets(ctxOf({ own: ['FELTHORN_REAPER'], purse: 1e6 })).has('FELTHORN_REAPER'), 'на Giant Cleaver ещё копить');
});
