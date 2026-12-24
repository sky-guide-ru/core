import test from 'node:test';
import assert from 'node:assert/strict';
import { buildKit, bestKit } from '../src/calc/kit.js';
import { bestMelee } from '../src/calc/power.js';
import { itemAccess } from '../src/calc/item-access.js';
import { buildGuide } from '../src/guides/index.js';
import { makeCtx } from '../src/advisor/lib/util.js';
import { ladderState, upgradeRules, equipmentRules } from '../src/advisor/lib/rules/gear.js';
import { equipPlan } from '../src/guides/equipment.js';
import { inLang, translateDeep } from '../i18n/lang.js';

const sword = (id, damage, requirements = []) => ({ id, uuid: id, name: id, requirements, lore: [`Damage: +${damage}`, 'LEGENDARY SWORD'] });
const profile = () => ({ skills: { combat: { level: 10 }, fishing: { level: 5 } }, dungeons: { catacombs: { level: 0 }, classes: { mage: { level: 1 } }, floors: {}, masterFloors: {} }, slayers: { zombie: { level: 0, kills: {} } }, pets: [], inv: { inventory: [sword('AVAILABLE_SWORD', 50)], armor: [], equipment: [], wardrobeSets: [] } });
const cutlass = () => ({ ...sword('ZOMBIE_SOLDIER_CUTLASS', 500), requirements: undefined, name: 'Sharp Zombie Soldier Cutlass', lore: ['Damage: +500', '§c❣ §cRequires §aCatacombs Skill 9§c.', 'EPIC DUNGEON SWORD'] });

test('Zombie Soldier Cutlass cannot displace a usable weaker sword for ANY Zombie Slayer tier', () => {
  const m = profile(); m.inv.inventory.unshift(cutlass());
  const kit = buildKit(m);
  assert.equal(kit.weapons.length, 1); assert.equal(kit.weapons[0].id, 'AVAILABLE_SWORD');
  assert.equal(bestMelee(m, { crit_chance: 100 }, 10).id, 'AVAILABLE_SWORD');
  assert.deepEqual(kit.blocked.find(w => w.id === 'ZOMBIE_SOLDIER_CUTLASS').requirements, ['Catacombs 9']);
  const guide = buildGuide('slayer-zombie', m);
  const wear = guide.sections.find(s => s.news === 'wear');
  assert.equal(wear.rows.length, 5);
  assert.ok(wear.rows.every(r => r[3].item === 'AVAILABLE_SWORD'));
  const separate = guide.sections.find(s => s.title === 'Недоступные вещи');
  assert.equal(separate.rows[0][0].item, 'ZOMBIE_SOLDIER_CUTLASS');
  assert.equal(separate.rows[0][1], 'нужно: Catacombs 9');
  m.dungeons.catacombs.level = 9;
  assert.equal(bestKit(buildKit(m), { hp: 10000, dps: 0 }).best.weapon.id, 'ZOMBIE_SOLDIER_CUTLASS');
});

test('only locked weapons: no current or saved selection, with a separate explanation in RU and EN', () => {
  const m = profile(); m.inv.inventory = [cutlass()];
  const kit = buildKit(m), result = bestKit(kit, { hp: 100, dps: 0 });
  assert.equal(result.best, null); assert.deepEqual(result.saved, []);
  for (const lang of ['ru', 'en']) inLang(lang, () => {
    const raw = buildGuide('slayer-zombie', m), guide = lang === 'en' ? translateDeep(raw) : raw;
    const wear = guide.sections.find(s => s.news === 'wear');
    assert.ok(wear.rows.every(r => r[3] === '—'));
    const row = guide.sections.find(s => s.title === (lang === 'ru' ? 'Недоступные вещи' : 'Unavailable items')).rows[0];
    assert.equal(row[1], lang === 'ru' ? 'нужно: Catacombs 9' : 'requires: Catacombs 9');
  });
});

for (const [label, requirement, unlock] of [
  ['Combat', { type: 'SKILL', skill: 'COMBAT', level: 20 }, m => { m.skills.combat.level = 20; }],
  ['Fishing', { type: 'SKILL', skill: 'FISHING', level: 10 }, m => { m.skills.fishing.level = 10; }],
  ['Catacombs', { type: 'DUNGEON_SKILL', dungeon_type: 'CATACOMBS', level: 5 }, m => { m.dungeons.catacombs.level = 5; }],
  ['class', { type: 'DUNGEON_CLASS', dungeon_class: 'MAGE', level: 10 }, m => { m.dungeons.classes.mage.level = 10; }],
  ['slayer', { type: 'SLAYER', slayer_boss_type: 'zombie', level: 7 }, m => { m.slayers.zombie.level = 7; }],
  ['floor', { type: 'DUNGEON_TIER', dungeon_type: 'CATACOMBS', tier: 6 }, m => { m.dungeons.floors[6] = 1; }],
  ['master floor', { type: 'DUNGEON_TIER', dungeon_type: 'MASTER_CATACOMBS', tier: 3 }, m => { m.dungeons.masterFloors[3] = 1; }],
  ['Kuudra', { type: 'KUUDRA_COMPLETION', kuudra_tier: 'HOT' }, m => { m.crimson = { kuudra: { hot: 1 } }; }],
  ['collection', { type: 'COLLECTION', collection: 'IRON_INGOT', tier: 3 }, m => { m.unlockedCollTiers = ['IRON_INGOT_3']; }],
]) test(`${label}: structured requirements exclude locked gear and accept it after unlocking`, () => {
  const m = profile(), it = sword('STRONG_SWORD', 1000, [requirement]);
  m.inv.inventory.push(it);
  assert.equal(itemAccess(it, m).ok, false);
  assert.equal(buildKit(m).weapons.length, 1);
  unlock(m);
  assert.equal(itemAccess(it, m).ok, true);
  assert.equal(bestKit(buildKit(m), { hp: 1000, dps: 0 }).best.weapon.id, it.id);
});

test('Hypixel fallback and NEU lore are checked even when the instance omits its warning', () => {
  const m = profile(), it = { ...sword('ZOMBIE_SOLDIER_CUTLASS', 200), requirements: undefined };
  assert.equal(itemAccess(it, m).ok, false, 'public Hypixel fallback: Catacombs 5');
  const unknown = sword('NEU_WEAPON', 500); delete unknown.requirements;
  const items = new Map([[unknown.id, { lore: ['Requires Combat Skill 30.'] }]]);
  assert.equal(itemAccess(unknown, m, { items }).ok, false);
  m.skills.combat.level = 30;
  assert.equal(itemAccess(unknown, m, { items }).ok, true);
  // Per-instance dungeon-drop levels override generic NEU and Hypixel levels.
  m.dungeons.catacombs.level = 6;
  it.lore.splice(1, 0, 'Requires Catacombs Skill 6.');
  assert.equal(itemAccess(it, m, { items: new Map([[it.id, { lore: ['Requires Catacombs Skill 9.'] }]]) }).ok, true);
});

test('partial armor/equipment sets and saved loadouts never contribute blocked pieces or pets', () => {
  const m = profile(), req = [{ type: 'SKILL', skill: 'COMBAT', level: 30 }];
  const locked = { id: 'LOCKED_HELMET', name: 'Locked Helmet', requirements: req, lore: ['Health: +10000', 'LEGENDARY HELMET'] };
  const boots = { id: 'AVAILABLE_BOOTS', name: 'Boots', lore: ['Health: +100', 'LEGENDARY BOOTS'] };
  m.inv.wardrobeSets = [{ slot: 1, items: [locked, null, null, boots] }];
  m.inv.equipment = [{ ...locked, id: 'LOCKED_NECKLACE' }];
  m.inv.loadouts = [{ name: 'Saved', armorSlot: 1, pet: 'locked' }];
  m.pets = [{ type: 'LOCKED', uid: 'locked', active: true, tier: 'LEGENDARY', requirements: req }];
  const kit = buildKit(m), r = bestKit(kit, { hp: 1000, dps: 0 });
  assert.equal(r.best.armor.items[0], null); assert.equal(r.saved[0].armor.items[0], null);
  assert.equal(r.best.armor.items[3].id, 'AVAILABLE_BOOTS');
  assert.equal(r.best.equip.key, 'none'); assert.deepEqual(r.best.equip.stats, {}); assert.equal(r.best.pet.pet, null);
  assert.equal(kit.blocked.length, 3);
});

test('dungeon-conversion requirements only apply inside dungeons; native dungeon requirements always apply', () => {
  const m = profile(), it = sword('CONVERTED', 100);
  const items = new Map([[it.id, { requirements: [{ type: 'SKILL', skill: 'COMBAT', level: 10 }], catacombs_requirements: [{ type: 'DUNGEON_SKILL', level: 20 }] }]]);
  assert.equal(itemAccess(it, m, { items }).ok, true);
  assert.equal(itemAccess(it, m, { items, where: 'dungeon' }).ok, true, 'not converted yet');
  it.dungeonized = true;
  assert.equal(itemAccess(it, m, { items, where: 'dungeon' }).ok, false);
  assert.equal(itemAccess(cutlass(), m).ok, false);
});

test('unknown requirements and hidden profile levels are unverified, never assumed available', () => {
  assert.equal(itemAccess(sword('UNKNOWN', 100, [{ type: 'FUTURE_CONDITION' }]), profile()).ok, false);
  assert.equal(itemAccess(cutlass(), {}).ok, false);
});

for (const gameMode of ['normal', 'ironman', 'bingo', 'island']) test(`${gameMode}: access does not depend on market availability; alternative profile-type requirements work`, () => {
  const m = { ...profile(), gameMode };
  assert.equal(itemAccess(cutlass(), m).ok, false);
  const req = { type: 'ANY_OF', requirements: [{ type: 'PROFILE_TYPE', profile_type: 'ISLAND' }, { type: 'HEART_OF_THE_MOUNTAIN', tier: 5 }] };
  assert.equal(itemAccess(sword('ALTERNATIVE', 100, [req]), m).ok, gameMode === 'island');
});

test('gear ladders and Equipment plans cannot call a locked owned item the current choice', () => {
  const m = profile(), locked = sword('LOCKED_SWORD', 500, [{ type: 'SKILL', skill: 'COMBAT', level: 30 }]);
  m.inv.inventory.push(locked);
  const ctx = makeCtx(m);
  assert.equal(ladderState(ctx, { tiers: [{ ids: [locked.id] }] }).best, -1);
  const cloak = { id: 'SHADOW_ASSASSIN_CLOAK', lore: [], name: 'Cloak' };
  m.inv.equipment = [cloak];
  const p = equipPlan({ m, owned: new Map(), name: id => id, price: () => 0 }, 'slayers', { boss: 'zombie', role: 'dmg' });
  assert.equal(p.slots.find(s => s.key === 'cloak').best, null);
  assert.ok(p.slots.find(s => s.key === 'cloak').rows.find(r => r.id === cloak.id).has);
});

test('wrapped lore, Garden requirements, dungeon classes and alternative requirements remain usable when met', () => {
  const m = profile(); m.dungeons.catacombs.level = 9; m.dungeons.classes.mage.level = 10; m.garden = { level: 7 };
  for (const lore of [['Requires Catacombs Skill', '9.'], ['Requires Garden Level 7.'], ['Requires Mage Class 10.']]) {
    assert.equal(itemAccess({ id: 'X', lore }, m).ok, true, lore.join(' '));
  }
  m.dungeons.masterFloors[4] = 1;
  assert.equal(itemAccess({ id: 'X', lore: ['❣ Requires Master Mode The Catacombs Floor IV', 'Completion.'] }, m).ok, true);
  m.gameMode = 'island';
  const any = { type: 'ANY_OF', requirements: [{ type: 'PROFILE_TYPE', profile_type: 'ISLAND' }, { type: 'HEART_OF_THE_MOUNTAIN', tier: 5 }] };
  assert.equal(itemAccess({ id: 'X', lore: ['❣ Requires Any of the following:', 'HotM 5 or Stranded'], requirements: [any] }, m).ok, true);
});


test('What to do never recommends upgrading or wearing locked inventory equipment', () => {
  const m = profile(), requirement = [{ type: 'SKILL', skill: 'COMBAT', level: 30 }];
  const armor = { id: 'LOCKED_HELMET', name: 'Locked Helmet', requirements: requirement, lore: ['Health: +1000', 'LEGENDARY HELMET'] };
  m.inv.armor = [armor];
  let steps = [];
  upgradeRules(makeCtx(m), step => steps.push(step));
  assert.equal(steps.length, 0);
  m.inv.armor = [{ id: 'AVAILABLE_HELMET', name: 'Available Helmet', lore: ['Health: +10', 'COMMON HELMET'] }];
  m.inv.wardrobeSets = [{ slot: 2, items: ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'].map(slot => ({ id: `POWER_WITHER_${slot}`, name: `Locked ${slot}`, lore: ['Health: +1000', `LEGENDARY DUNGEON ${slot}`] })) }];
  steps = [];
  upgradeRules(makeCtx(m), step => steps.push(step));
  assert.ok(steps[0].how.every(line => !line.includes('Locked')));
  assert.ok(steps[0].how.some(line => line.includes('Available Helmet')));
  steps = [];
  const equipment = { ...armor, id: 'LOCKED_NECKLACE', type: 'NECKLACE', where: 'Wardrobe' };
  equipmentRules(makeCtx(m, null, { equipment: [equipment] }), step => steps.push(step));
  assert.ok(!steps.some(step => step.id === 'gear-equipment-wear'));
  // до Combat 12 — набор без требований, Ender только упомянут
  const start = steps.find(step => step.id === 'gear-equipment');
  assert.deepEqual(start.items, ['ARACHNE_NECKLACE', 'ARACHNE_CLOAK', 'ARACHNE_BELT', 'ARACHNE_GLOVES']);
  assert.ok(start.items.every(id => itemAccess({ id }, m).ok) && !itemAccess({ id: 'ENDER_NECKLACE' }, m).ok);
  assert.ok(start.how.some(line => /С Combat 12 — Ender/.test(line)));
  m.skills.combat.level = 30;
  steps = [];
  equipmentRules(makeCtx(m, null, { equipment: [equipment] }), step => steps.push(step));
  assert.deepEqual(steps.find(step => step.id === 'gear-equipment-wear').items, ['LOCKED_NECKLACE']);
});
