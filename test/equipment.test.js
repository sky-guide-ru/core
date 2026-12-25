import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { EQUIP, SLOTS, equipPlan, equipSection, equipNextStep, reqCheck } from '../src/guides/equipment.js';
import { howToGet } from '../src/guides/gathering-util.js';

const ctx = (o = {}) => {
  const m = {
    skills: { fishing: { level: o.fishing ?? 36 }, foraging: { level: 24 }, combat: { level: 47 }, farming: { level: 60 } },
    mining: { hotm: { level: o.hotm ?? 10 } }, slayers: { spider: { level: 7 }, blaze: { level: 0 } },
    dungeons: { floors: { 4: 3, 5: 2 } }, garden: { level: 15 }, purse: 0,
    inv: { equipment: o.worn || [], wardrobeEquipment: o.wardrobe || [], sacks: o.sacks || {} },
  };
  const owned = new Map();
  return {
    m, owned, items: o.items || null,
    adv: { market: o.market ?? true, liquid: o.liquid ?? 60e6 },
    price: id => (o.prices || {})[id] || 0, name: id => id,
  };
};
const it = (id, extra = {}) => ({ id, rarity: 'RARE', enchants: {}, ...extra });

test('equipment: у каждой ступени есть id и польза, слоты все четыре', () => {
  for (const [k, def] of Object.entries(EQUIP)) {
    assert.ok(def.title, k);
    const variants = def.roles ? Object.values(def.roles).map(r => ({ reforge: r.reforge || def.reforge, slots: r.slots || def.slots, label: r.label })) : [def];
    for (const v of variants) {
      assert.ok(v.reforge?.stone, `${k} reforge`);
      assert.ok(v.slots, `${k} slots`);
      if (def.roles) assert.ok(v.label, `${k} label`);
      for (const s of SLOTS) for (const st of v.slots[s.key] || []) assert.ok(st.id && st.why, `${k} ${st.id}`);
    }
  }
});

test('equipment: пустой слот — сразу сильнейшая доступная вещь, а не стартовая', () => {
  const P = equipPlan(ctx({ prices: { THUNDERBOLT_NECKLACE: 4e5 } }), 'fishing');
  assert.equal(P.slots[0].next.id, 'THUNDERBOLT_NECKLACE');
  const low = equipPlan(ctx({ fishing: 10 }), 'fishing');
  assert.equal(low.slots[0].next.id, 'BACKWATER_NECKLACE', 'Thunderbolt нужен Fishing 36');
});

test('equipment: что есть, что улучшить и шаг плана', () => {
  const c = ctx({ worn: [it('MANGROVE_LOCKET', { reforge: 'blooming' }), it('DAVIDS_CLOAK')], wardrobe: [it('MANGROVE_VINE')], prices: { TORRHUS_BELT: 30e6 }, liquid: 200e6 });
  const P = equipPlan(c, 'foraging');
  const neck = P.slots[0], belt = P.slots[2];
  assert.ok(neck.best.worn);
  assert.equal(neck.next.id, 'HONEYCOMB_NECKLACE');
  assert.equal(neck.next.req.ok, false, 'Honeycomb — Foraging 30');
  assert.equal(neck.upgrades[0].label, 'Reforge Marshy');
  assert.match(neck.upgrades[0].text, /Вместо Blooming/);
  assert.equal(belt.next.id, 'TORRHUS_BELT');
  const step = equipNextStep(c, 'foraging');
  assert.equal(step.item, 'TORRHUS_BELT');
  assert.match(step.title, /смени MANGROVE_VINE на TORRHUS_BELT/);
  const sec = equipSection(c, 'foraging');
  assert.equal(sec.kind, 'equip');
  assert.equal(sec.slots.length, 4);
  assert.equal(sec.slots[0].tag.text, 'позже');
  assert.ok(sec.mix && sec.intro);
  assert.deepEqual(sec.slots[2].ladder.map(x => x.state), ['have', 'next']);
});

test('equipment: Recombobulator советуем только после верного reforge, Green Thumb — в Farming', () => {
  const c = ctx({ wardrobe: [it('BLOSSOM_BELT', { reforge: 'rooted' })], prices: { RECOMBOBULATOR_3000: 9e6 } });
  const belt = equipPlan(c, 'farming').slots[2];
  assert.equal(belt.next, null);
  assert.ok(belt.upgrades.some(u => u.kind === 'recomb'));
  assert.ok(belt.upgrades.some(u => /Green Thumb V/.test(u.label)));
});

test('equipment: рецепт следующей вещи с запасами из Sacks', () => {
  const items = new Map([['GILLSPLASH_CLOAK', { id: 'GILLSPLASH_CLOAK', recipe: { A1: 'DIAMOND_MAGMAFISH:2', A2: 'LAVA_SHELL:4', A3: 'FINWAVE_CLOAK:1' } }]]);
  const c = ctx({ wardrobe: [it('FINWAVE_CLOAK')], items, sacks: { LAVA_SHELL: 10, DIAMOND_MAGMAFISH: 1 }, market: false });
  const cloak = equipPlan(c, 'fishing').slots[1];
  assert.equal(cloak.next.id, 'GILLSPLASH_CLOAK');
  const shell = cloak.recipe.inputs.find(x => x.id === 'LAVA_SHELL');
  assert.deepEqual([shell.have, shell.need], [4, 4]);
  const card = equipSection(c, 'fishing').slots[1];
  const fish = card.recipe.inputs.find(x => x.id === 'DIAMOND_MAGMAFISH');
  assert.deepEqual([fish.have, fish.need, fish.cost], [1, 2, undefined]);
  assert.equal(card.next.price, null, 'без рынка — без цен');
});

test('equipment: Starred-версия считается следующей ступенью, требования этажей и слееров', () => {
  const P = equipPlan(ctx({ wardrobe: [it('STARRED_BONE_NECKLACE')] }), 'dungeons');
  assert.equal(P.slots[0].best.id, 'STARRED_BONE_NECKLACE');
  assert.equal(P.slots[0].next, null);
  assert.equal(reqCheck(ctx(), { floor: 6 }).ok, false);
  assert.equal(reqCheck(ctx(), { slayer: 'spider', lvl: 7 }).ok, true);
  const blaze = equipPlan(ctx(), 'slayers', { boss: 'blaze' }).slots[3].rows.map(r => r.id);
  assert.ok(blaze.includes('DEMONLORD_GAUNTLET'));
  assert.ok(!equipPlan(ctx(), 'slayers', { boss: 'zombie' }).slots[3].rows.some(r => r.id === 'DEMONLORD_GAUNTLET'));
});

test('equipment: путь слота — из чего делается каждая ступень', () => {
  const items = new Map([
    ['MITHRIL_BELT', { id: 'MITHRIL_BELT', recipes: [{ type: 'forge', inputs: ['ENCHANTED_MITHRIL:3.0'], duration: 3600 }] }],
    ['TITANIUM_BELT', { id: 'TITANIUM_BELT', recipes: [{ type: 'forge', inputs: ['REFINED_TITANIUM:1.0', 'MITHRIL_BELT:1.0', 'REFINED_MINERAL:16.0'], duration: 16200 }] }],
    ['JADE_BELT', { id: 'JADE_BELT', recipes: [{ type: 'forge', inputs: ['GLOSSY_GEMSTONE:32.0', 'FLAWLESS_JADE_GEM:2.0'], duration: 86400 }] }],
  ]);
  const belt = equipSection(ctx({ items, wardrobe: [it('MITHRIL_BELT')] }), 'mining').slots[2];
  const [m, t, j] = belt.ladder;
  assert.equal(t.from, 'MITHRIL_BELT');
  assert.match(t.made, /^The Forge, 4.5 ч, только во время Mining Fiesta: 1× MITHRIL_BELT/);
  assert.equal(j.fresh, true);
  assert.equal(j.zone, 'Crystal Hollows');
  assert.ok(!m.from && !m.fresh);
});

test('equipment: Gemstone только в Mining Fiesta, Powder Coating на Pendant of Divan', () => {
  const sec = equipSection(ctx({ wardrobe: [it('DIVAN_PENDANT')] }), 'mining');
  const neck = sec.slots[0];
  assert.ok(neck.upgrades.some(u => u.item === 'DIVAN_POWDER_COATING'));
  const done = equipSection(ctx({ wardrobe: [it('DIVAN_PENDANT', { upgrades: [{ id: 'DIVAN_POWDER_COATING', count: 1 }] })] }), 'mining').slots[0];
  assert.ok(!done.upgrades.some(u => u.item === 'DIVAN_POWDER_COATING'));
  assert.match(neck.ladder.find(x => x.id === 'AMBER_NECKLACE').made, /Mining Fiesta/);
});

test('equipment: боевые роли — своя лестница и reforge, роль по умолчанию из класса Dungeons', () => {
  const c = ctx({ worn: [it('MOLTEN_NECKLACE')] });
  c.m.dungeons.selectedClass = 'mage';
  const sec = equipSection(c, 'combat');
  assert.equal(sec.role, 'mage');
  assert.deepEqual(sec.roles.map(r => r.key), ['dmg', 'surv', 'mage']);
  assert.equal(sec.byRole.mage.slots[0].next.id, 'RIFT_NECKLACE_OUTSIDE', 'Rift Necklace бесплатный — сразу он');
  assert.ok(sec.byRole.surv.slots[0].ladder.some(x => x.id === 'TERA_SHELL_NECKLACE'));
  assert.ok(sec.byRole.surv.slots[0].upgrades.some(u => /Fortified/.test(u.label)));
  c.m.dungeons.selectedClass = 'tank';
  assert.equal(equipSection(c, 'dungeons').role, 'surv');
  assert.match(equipNextStep(c, 'combat').title, /Выживаемость/);
});

test('equipment: The End — Ender ×2 и Dragonfade в пути, роли лук и Mage', () => {
  const c = ctx();
  const sec = equipSection(c, 'dragons');
  assert.deepEqual(sec.roles.map(r => r.key), ['dmg', 'mage']);
  assert.ok(sec.byRole.dmg.slots[1].ladder.some(x => x.id === 'DRAGONFADE_CLOAK'));
  assert.equal(sec.byRole.mage.slots[0].ladder[0].id, 'ENDER_NECKLACE');
  assert.equal(equipSection(c, 'trophy').slots[2].next.id, 'SPONGE_BELT');
});

test('equipment: данжевые вещи вне данжей считаются, Molten не советуется поверх более сильного', () => {
  const wardrobe = [it('STARRED_SHADOW_ASSASSIN_CLOAK'), it('STARRED_ADAPTIVE_BELT'), it('SOULWEAVER_GLOVES'), it('STARRED_BONE_NECKLACE')];
  const c = ctx({ wardrobe, prices: { MOLTEN_CLOAK: 9e5, MOLTEN_BELT: 1.9e6, SHRIVELED_BRACELET: 3e6, MANTICORE_CLAW: 5e8 } });
  c.m.dungeons.floors[2] = 1; // Adaptive Belt requires F2.
  c.m.dungeons.floors[6] = 1; // Soulweaver Gloves require an F6 completion.
  const P = equipPlan(c, 'slayers', { boss: 'zombie', role: 'dmg' });
  const [neck, cloak, belt, gloves] = P.slots;
  assert.equal(cloak.best.id, 'STARRED_SHADOW_ASSASSIN_CLOAK');
  assert.equal(cloak.next.id, 'DESTRUCTION_CLOAK', 'дальше — плащ за Inferno, а не Molten');
  assert.equal(belt.best.id, 'STARRED_ADAPTIVE_BELT');
  assert.equal(belt.next.id, 'THE_PRIMORDIAL');
  assert.equal(gloves.best.id, 'SOULWEAVER_GLOVES');
  assert.equal(gloves.next.id, 'SHRIVELED_BRACELET', 'Spider 7 уже есть');
  assert.equal(neck.best.id, 'STARRED_BONE_NECKLACE');
  // Данжевые вещи сами шагом не советуются
  const empty = equipPlan(ctx(), 'slayers', { boss: 'zombie', role: 'dmg' });
  for (const s of empty.slots) assert.ok(!String(s.next?.id).includes('SHADOW_ASSASSIN') && !String(s.next?.id).includes('ADAPTIVE'), s.key);
});

test('equipment: Trophy Fish — не советует Fisherman поверх надетой вещи Fishing и надетое повторно', () => {
  const step = o => equipNextStep(ctx({ prices: { PRISMARINE_NECKLACE: 1.5e5, CLOWNFISH_CLOAK: 3e5, SPONGE_BELT: 3e5, CLAY_BRACELET: 2e5 }, ...o }), 'trophy');
  assert.match(step().title, /надень/);
  const finwave = [it('BACKWATER_NECKLACE'), it('FINWAVE_CLOAK'), it('FINWAVE_BELT'), it('FINWAVE_GLOVES')];
  assert.equal(step({ worn: finwave }), null, 'Backwater/Finwave уже в слотах — менять на Fisherman ради +1% не надо');
  assert.equal(step({ wardrobe: [it('MAGMA_LORD_GAUNTLET'), it('GILLSPLASH_CLOAK'), it('GILLSPLASH_BELT'), it('GILLSPLASH_GLOVES')] }), null);
  const s = step({ worn: [it('PRISMARINE_NECKLACE')] });
  assert.doesNotMatch(s.title, /Prismarine/, 'надетое ожерелье не советуем');
});

test('equipment: Trophy Fish — надетая вещь Fishing видна в слоте, замена Fisherman «по желанию»', () => {
  const sec = equipSection(ctx({ worn: [it('BACKWATER_NECKLACE')] }), 'trophy');
  assert.equal(sec.slots[0].now.id, 'BACKWATER_NECKLACE');
  assert.equal(sec.slots[0].tag.text, 'по желанию');
  assert.equal(sec.slots[1].now, null);
});

test('equipment: надетый Peony-набор виден, Garden считается по опыту, требования без повторов', () => {
  const worn = ['LOTUS_NECKLACE', 'LOTUS_CLOAK', 'LOTUS_BELT', 'LOTUS_BRACELET'].map(id => it(id));
  const c = ctx({ worn });
  c.m.garden = { copper: 100, experience: 20000 }; // как в разобранном профиле: уровня нет, только опыт
  const P = equipPlan(c, 'farming');
  for (const s of P.slots) {
    assert.ok(s.best, `${s.key}: надетая вещь считается текущей`);
    assert.equal(s.best.worn, true);
    assert.equal(s.best.req.ok, true, s.best.req.text);
    const parts = s.best.req.text.split(', ');
    assert.equal(new Set(parts).size, parts.length, s.best.req.text);
  }
  // Garden не хватает: «Garden 4 (у тебя 1)» один раз, без второго «Garden 4»
  const low = ctx();
  low.m.garden = { experience: 70 };
  const neck = equipPlan(low, 'farming').slots.find(s => s.key === 'necklace').rows.find(r => r.id === 'LOTUS_NECKLACE');
  assert.equal(neck.req.ok, false);
  assert.equal(neck.req.text.match(/Garden 4/g).length, 1, neck.req.text);
});

test('equipment: лучшая вещь лежит в рюкзаке, а надето другое — «сейчас» это надетое, лежащую предлагаем надеть', () => {
  const c = ctx({ worn: [it('STARRED_BONE_NECKLACE')] });
  c.m.inv.backpackItems = [it('RIFT_NECKLACE_OUTSIDE')];
  const P = equipPlan(c, 'slayers', { boss: 'blaze' });
  const neck = P.slots.find(s => s.key === 'necklace');
  assert.equal(neck.best.id, 'STARRED_BONE_NECKLACE');
  assert.equal(neck.best.worn, true);
  assert.equal(neck.next.id, 'RIFT_NECKLACE_OUTSIDE');
  assert.match(neck.how, /Backpack/);
  assert.equal(neck.recipe, null);
});

test('item-access: награда Odger из trophy_fish.rewards закрывает требование Hunter Armor', async () => {
  const { itemAccess } = await import('../src/calc/item-access.js');
  const it = { id: 'BRONZE_HUNTER_HELMET' };
  const mk = rewards => ({ fishing: { trophyFish: rewards ? { rewards } : {} } });
  assert.equal(itemAccess(it, mk([1, 2])).ok, true);
  assert.equal(itemAccess(it, mk([2])).ok, false);
  assert.equal(itemAccess(it, mk(null)).ok, false); // награды неизвестны — не подтверждено
});

test('equipment: вещь из сундука Dungeons — этаж, шанс и цена из справочника, как в таблице сундуков; шанс базы NEU — с запятой', () => {
  const cat = JSON.parse(fs.readFileSync(new URL('./fixtures/plan-catalog.json', import.meta.url), 'utf8'));
  cat.nodes = { ...cat.nodes, 'mob:LIVID_BOSS': { id: 'mob:LIVID_BOSS', name: 'Livid' } }; // мобов в срезе нет
  const how = (id, o = {}) => howToGet({ ...ctx(), items: new Map([[id, { id, name: id }]]), catalog: cat, ...o }, id).ways[0];
  assert.match(how('SHADOW_ASSASSIN_CLOAK'), /^в сундуке Bedrock Chest на F5: шанс 2% за забег на S\+, сундук стоит 2,5 млн монет, есть и на M5$/);
  assert.match(how('SHADOW_ASSASSIN_CLOAK', { catalog: null }), /^Выпадает с Livid.*шанс 1,\d+%$/);
  assert.match(how('ENDER_NECKLACE'), /^Выпадает с Enderman.*шанс 2,5%$/);
});
