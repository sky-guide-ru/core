import { test } from 'node:test';
import assert from 'node:assert/strict';
import { forgeGroup, durText, forgeRecipes, forgeState, forgeStatsView, speedView, recipesView, forgeStages } from '../src/guides/forge-view.js';
import { unlockLevelsView, branchStagesView } from '../src/guides/branch-view.js';
import { seaDropsView } from '../src/guides/fishing-view.js';
import { catalogChance, trophyChance } from '../src/guides/trophy.js';
import { tierBoostsView } from '../src/guides/trophy-view.js';

const H = 3600;
const it = (id, name, kind = 'material', more = {}) => ({ id, name, kind, rarity: 'RARE', sources: [], labels: { branch: ['mining'], stage: { from: 'early' }, upgradesTo: [] }, ...more });
const CAT = {
  items: {
    REFINED_MITHRIL: it('REFINED_MITHRIL', 'Refined Mithril', 'material', { labels: { branch: ['mining'], stage: { from: 'early' }, unlocks: ['item:MITHRIL_DRILL_1'] } }),
    ENCHANTED_MITHRIL: it('ENCHANTED_MITHRIL', 'Enchanted Mithril'),
    MITHRIL_DRILL_1: it('MITHRIL_DRILL_1', 'Mithril Drill SX-R226', 'tool', { labels: { branch: ['mining'], stage: { from: 'mid' } } }),
    DIVAN_DRILL: it('DIVAN_DRILL', 'Divan\'s Drill', 'tool', { rarity: 'MYTHIC', labels: { branch: ['mining'], stage: { from: 'endgame' } } }),
    'AMMONITE;4': it('AMMONITE;4', '[Lvl {LVL}] Ammonite', 'pet', { labels: { branch: ['fishing'], stage: { from: 'mid' } } }),
    HELLFIRE_ROD: it('HELLFIRE_ROD', 'Hellfire Rod', 'tool', { stats: { trophy_fish_chance: 25 }, labels: { branch: ['fishing'], stage: { from: 'late' } } }),
    PHD_GRIMOIRE: it('PHD_GRIMOIRE', 'PhD\'s Grimoire', 'accessory', { stats: { trophy_fish_chance: 4 } }),
    STUDENT_STUDIES: it('STUDENT_STUDIES', 'Student\'s Studies', 'accessory', { stats: { trophy_fish_chance: 2 } }),
    SPONGE_BELT: it('SPONGE_BELT', 'Sponge Belt', 'equipment', { stats: { trophy_fish_chance: 1 } }),
    ODGERS_GOLD_TOOTH: it('ODGERS_GOLD_TOOTH', 'Odger\'s Gold Tooth', 'accessory', { stats: { trophy_fish_chance: 3 } }),
    DIAMOND_HUNTER_HELMET: it('DIAMOND_HUNTER_HELMET', 'Diamond Hunter Helmet', 'armor', { stats: { trophy_fish_chance: 1 } }),
    FLAMING_HEART: it('FLAMING_HEART', 'Flaming Heart'),
    MAGMA_LORD_FRAGMENT: it('MAGMA_LORD_FRAGMENT', 'Magma Lord Fragment'),
    LUMP_OF_MAGMA: it('LUMP_OF_MAGMA', 'Lump of Magma'),
    'ENCHANTMENT_FLASH_1': it('ENCHANTMENT_FLASH_1', 'Flash I', 'enchant_book'),
  },
  nodes: {
    'mob:LORD_JAWBUS_SC': { id: 'mob:LORD_JAWBUS_SC', kind: 'sea_creature', name: 'Lord Jawbus', fishing: { areas: ['crimson_isle'] }, fishingXp: 3215 },
    'mob:SEA_WALKER_SC': { id: 'mob:SEA_WALKER_SC', kind: 'sea_creature', name: 'Sea Walker', fishing: { areas: ['water'] }, fishingXp: 68 },
  },
  edges: [{ from: 'hotm:2', to: 'item:REFINED_MITHRIL', type: 'requires' }, { from: 'hotm:10', to: 'item:DIVAN_DRILL', type: 'requires' }, { from: 'skill:fishing:35', to: 'item:HELLFIRE_ROD', type: 'requires' }],
  sources: {
    f1: { id: 'f1', kind: 'forge', output: 'REFINED_MITHRIL', inputs: [{ id: 'ENCHANTED_MITHRIL', count: 160 }], duration: 6 * H, req: 'Requires: HotM 2' },
    f2: { id: 'f2', kind: 'forge', output: 'MITHRIL_DRILL_1', inputs: [{ id: 'REFINED_MITHRIL', count: 3 }], coins: 50000, duration: 30 * H, req: 'Requires: HotM 4 & Mithril VI' },
    f3: { id: 'f3', kind: 'forge', output: 'DIVAN_DRILL', inputs: [], duration: 60 * H, req: 'Requires: HotM 10' },
    f4: { id: 'f4', kind: 'forge', output: 'AMMONITE;4', inputs: [], duration: 288 * H, req: 'Requires: HotM 3' },
    f5: { id: 'f5', kind: 'forge', output: 'NO_SUCH_ITEM', inputs: [], duration: H },
    d1: { id: 'd1', kind: 'drop', output: 'MAGMA_LORD_FRAGMENT', by: 'LORD_JAWBUS_SC', chance: 0.25 },
    d2: { id: 'd2', kind: 'drop', output: 'FLAMING_HEART', by: 'LORD_JAWBUS_SC', chance: 0.05 },
    d3: { id: 'd3', kind: 'drop', output: 'LUMP_OF_MAGMA', by: 'LORD_JAWBUS_SC', chance: 1 },
    d4: { id: 'd4', kind: 'drop', output: 'ENCHANTMENT_FLASH_1', by: 'LORD_JAWBUS_SC', chance: 0.4 },
    d5: { id: 'd5', kind: 'drop', output: 'LUMP_OF_MAGMA', by: 'SEA_WALKER_SC', chance: 1 },
  },
};
const ctx = (own = []) => ({ catalog: CAT, has: id => own.includes(id), name: id => id, price: () => 0, owned: new Map(own.map(id => [id, [{ enchants: { charm: 5 } }]])), m: {} });
const member = (hotm, qf = 0) => ({ mining: { hotm: { level: hotm }, nodes: { quick_forge: qf } } });

test('forge-view: рецепты из справочника — группа, HotM, прочие требования, порядок', () => {
  const r = forgeRecipes(CAT);
  assert.deepEqual(r.map(x => x.id), ['REFINED_MITHRIL', 'AMMONITE;4', 'MITHRIL_DRILL_1', 'DIVAN_DRILL'], 'по HotM; рецепт без карточки не берём');
  assert.deepEqual(r[2].extra, ['Mithril VI']);
  assert.equal(r[2].hotm, 4);
  assert.equal(forgeGroup(CAT.items['AMMONITE;4']), 'pets');
  assert.equal(forgeRecipes(null).length, 0);
  assert.ok(durText(30 * H).length > 0);
  assert.notEqual(durText(6 * H), durText(30 * H));
});

test('forge-view: слоты, Quick Forge и «открыто» у игрока; гостю личного нет', () => {
  const st = forgeState(member(5, 20), ctx(['REFINED_MITHRIL']));
  assert.equal(st.slots, 5);
  assert.equal(st.qf, 0.3);
  assert.equal(st.open, 3, 'HotM 5: всё, кроме рецепта на HotM 10');
  const stats = forgeStatsView(ctx(), st);
  assert.equal(stats.type, 'stats');
  assert.match(stats.tiles.find(t => t.key === 'slots').text, /5/);
  assert.match(stats.tiles.find(t => t.key === 'qf').text, /30/);
  const tiles = recipesView(ctx(['REFINED_MITHRIL']), st, forgeGroup(CAT.items.REFINED_MITHRIL)).items;
  const rm = tiles.find(t => t.key === 'REFINED_MITHRIL');
  assert.equal(rm.state, 'done', 'своя вещь отмечена');
  assert.equal(rm.value, durText(6 * H * 0.7), 'время уже с Quick Forge игрока');
  assert.match(rm.facts[0][1], /160× Enchanted Mithril/);
  assert.match(rm.facts[1][1], /Mithril Drill/, '«Идёт в» из меток справочника');
  const drill = recipesView(ctx(), st, forgeGroup(CAT.items.DIVAN_DRILL)).items.find(t => t.key === 'DIVAN_DRILL');
  assert.equal(drill.state, 'off');
  assert.match(drill.chip.text, /HotM 10/);

  const g = forgeState({ guest: true }, ctx());
  assert.equal(g.slots, 0);
  const gt = recipesView(ctx(), g, forgeGroup(CAT.items.DIVAN_DRILL)).items[0];
  assert.equal(gt.chip, undefined, 'гостю без «открыт/закрыт»');
  assert.equal(gt.value, durText(CAT.sources[Object.keys(CAT.sources).find(k => CAT.sources[k].output === gt.key)].duration));
  assert.equal(speedView(ctx(), g).items[0].bar, undefined);
  assert.equal(recipesView(ctx(), st, 'нет-такой-группы'), null);
  assert.equal(forgeStages(ctx(), st).type, 'stages');
});

test('branch-view: уровни ветки и путь по этапам берутся из справочника', () => {
  const v = unlockLevelsView(ctx(), { node: 'hotm', label: 'HotM', level: 5 });
  assert.deepEqual(v.items.map(t => t.name), ['HotM 2', 'HotM 10']);
  assert.equal(v.items[0].state, 'done');
  assert.match(v.items[1].chip.text, /5/);
  assert.equal(unlockLevelsView(ctx(), { node: 'hotm', label: 'HotM', guest: true }).items[0].chip, undefined);
  assert.equal(unlockLevelsView(ctx(), { node: 'skill:carpentry', label: 'Carpentry' }), null);
  const s = branchStagesView(ctx(), { branch: 'mining', level: 25, hereLabel: 'ты здесь' });
  assert.equal(s.type, 'stages');
  assert.equal(branchStagesView({ catalog: null }, { branch: 'mining' }), null);
});

test('fishing-view: редкий дроп Sea Creatures — без 100% лута, снаряжение раньше материалов', () => {
  const zones = { water: 'Вода', lava: 'Лава Crimson Isle' };
  const v = seaDropsView(ctx(), 20, zones, [{ name: 'Lord Jawbus', lvl: 45 }]);
  assert.equal(v.items.length, 1, 'существо только с обычным лутом в блок не идёт');
  const t = v.items[0];
  assert.equal(t.name, 'Lord Jawbus');
  assert.match(t.value, /Flash I/, 'книга раньше материалов, имя из справочника');
  assert.deepEqual(t.facts.map(f => f[0]), ['Flaming Heart', 'Magma Lord Fragment'], 'материалы по редкости, 100% лут не показан');
  assert.equal(t.state, 'off');
  assert.match(t.chip.text, /45/);
  assert.equal(seaDropsView(ctx(), null, zones, [{ name: 'Lord Jawbus', lvl: 45 }]).items[0].chip, undefined);
  assert.equal(seaDropsView({ catalog: {} }, 1, zones, []), null);
});

test('trophy: Trophy Chance добирает аксессуары и Equipment из справочника', () => {
  const list = catalogChance(CAT);
  assert.deepEqual(list.map(x => x.id).sort(), ['ODGERS_GOLD_TOOTH', 'PHD_GRIMOIRE', 'SPONGE_BELT', 'STUDENT_STUDIES'], 'удочки и Hunter Armor считаются отдельно');
  const tfc = trophyChance({ pets: [] }, ctx(['HELLFIRE_ROD', 'PHD_GRIMOIRE', 'STUDENT_STUDIES', 'SPONGE_BELT']));
  assert.equal(tfc.total, 25 + 4 + 1, 'из линейки аксессуаров считается старший');
  assert.equal(tfc.charm, 5);
  const tv = tierBoostsView([['LOTUS_CROWN', 'Lotus Crown', 'алмаз', '+10%', 'предмет питомца', true], ['HELLSTORM', 'Hellstorm', 'золото', '+5%', '', null]]);
  assert.equal(tv.items[0].state, 'done');
  assert.equal(tv.items[1].icon, null);
  assert.equal(tv.items[1].chip, null);
});
