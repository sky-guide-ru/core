// Быстрые победы, скиллы, добыча, Foraging (Galatea), Garden, Rift.
import { hotmPowderRemaining } from '../hotm.js';
import { commissionState, commissionsToNextHotm } from '../../../guides/commissions.js';
import { fmtCoins, fmtNum, plural, isEarly } from '../util.js';
import { hotfLevel } from '../../../parse/leveling.js';
import { ru } from '../../../../i18n/msg.js';
import { tx } from '../../../../i18n/msg.js';
// Что даёт обмен у Tia — из справочника (catalog/data/npc-facts.json), а не по памяти
import { TIA_BACKPACK, TIA_XP } from '../../../guides/collectibles-view.js';
import { profileMode } from '../../../lib/profile-mode.js';
import { placeClosed } from '../../../catalog/modes.js';

// Stranded: только Private Island и Garden (вики Stranded); мобы — свои варианты острова (вики Stranded/Mobs),
// Maddox и Odger вызываются через Island NPCs (вики Stranded/NPCs). Камень и Obsidian — генераторы на своём острове,
// брёвна — деревья из саженцев (вики Stranded/Collections, сверено 24.12.2026); вёдра и саженцы — меню /trades (вики Stranded#Trades_Menu).
// Как качать Hunting на Stranded, вики не пишет — советов нет, чтобы не слать туда, куда режим не пускает
const SKILL_HOWTO_STRANDED = {
  combat: ['Мобы своего острова: появляются в темноте, у многих уровень равен твоему уровню Combat', 'Slayer-боссы: Maddox вызывается через SkyBlock Menu → Island NPCs (с Combat 15)', 'Zealot на острове появляется сам с Combat 16'],
  fishing: ['Вода своего острова; лава — со Starter Lava Rod от Odger (Island NPCs, с Fishing 20)'],
  mining: ['Генератор булыжника из материалов сундука на острове с Jerry: камень копается без конца', 'Obsidian — генератор из лавы и воды, нужна кирка с Breaking Power 4; вёдра продаются в /trades'],
  foraging: ['Деревья своего острова: Oak Sapling падают с листвы, остальные саженцы — обмен в /trades с Foraging 2–10', 'Stranded Treecapitator (крафт из Treecapitator) рубит много брёвен за удар'],
  hunting: [],
};
const SKILL_HOWTO = {
  combat: ['Slayers T4–T5 и Master Mode дают больше всего опыта боя', 'Мини-боссы Crimson Isle и Kuudra', 'Зелье опыта боя и питомец с бонусом к Combat XP'],
  foraging: ['Galatea: рубка новых пород деревьев одновременно качает Foraging и Heart of the Forest', 'Топоры Galatea (Fig Axe → Figstone Splitter → Helix Chopper) и питомец Sloth', 'Foraging-зелье и Booster Cookie (+25% опыта скиллов)'],
  fishing: ['До 27 — вода (Backwater Bayou, Moonglade Marsh на Galatea, Хотспоты), с 27 — лава Crimson Isle', 'Sea Creatures во время Spooky Festival и Fishing Festival', 'Trophy Fishing параллельно даёт трофеи'],
  enchanting: ['Experimentation Table: Superpairs и Chronomatron каждый день', 'Зачарование на Enchantment Table и книги на наковальне (до 500 тыс. XP в день)'],
  alchemy: ['Варка зелий с усилителями (Enchanted Sugar Cane, Enchanted Blaze Rod)', 'Ингредиенты дешевле купить на Bazaar, чем добывать'],
  taming: ['Опыт Taming идёт с любого опыта скиллов через активного питомца', 'Сначала подними кап до 60 (шаг в «Питомцах»)'],
  carpentry: ['Крафт на верстаке: самый дешёвый путь — массовый крафт из Bazaar-материалов'],
  mining: ['Commissions в Dwarven Mines и Glacite Tunnels', 'Gemstone mining в Crystal Hollows'],
  farming: ['Garden: культура с максимальной Farming Fortune', 'Контесты Jacob за медали и опыт'],
  hunting: ['Охота и ловушки на животных (Galatea, Backwater Bayou)'],
};
// Ранние уровни: Slayers T4–T5, Master Mode и Kuudra новичку ещё не по силам
const SKILL_HOWTO_EARLY = {
  combat: [24, ['Мобы Spider\'s Den и The End дают быстрый опыт на первых уровнях', 'Revenant Horror T1–T2 (Zombie Slayer): опыт боя и первые предметы', 'Зелье опыта боя и питомец с бонусом к Combat XP']],
  mining: [12, ['Golemforge и Deep Caverns: обычная руда и Lapis', 'Кирка с Efficiency копает заметно быстрее']],
};
// Без рынка (Ironman, Stranded, Bingo) — свои советы там, где обычный совет «купи на Bazaar»
const SKILL_HOWTO_NO_MARKET = {
  alchemy: ['Варка зелий с усилителями (Enchanted Sugar Cane, Enchanted Blaze Rod)', 'Ингредиенты копи заранее: миньоны сахарного тростника и Blaze'],
  carpentry: ['Крафт на верстаке: массовый крафт из своих материалов (миньоны, мешки Sacks)'],
};
// Приоритет скилла в общей прогрессии (на этапе позднего мидгейма)
const SKILL_WEIGHT = { combat: 1.3, foraging: 1.1, fishing: 1.0, taming: 1.2, alchemy: 0.8, carpentry: 0.7, enchanting: 0.9, mining: 0.9, farming: 0.8, hunting: 0.6 };
const GARDEN_PLOTS = 24;

export function quickRules(ctx, add) {
  const m = ctx.m;
  const fs = m.fairySouls || {};
  const unspent = fs.unspent ?? Math.max(0, (fs.collected || 0) - (fs.exchanges || 0) * 5);
  // Stranded: собираются только рыболовные Fairy Souls, обменять их у Tia нельзя (вики Stranded, Fishing)
  const stranded = profileMode(m.gameMode).id === 'island';
  if (unspent >= 5 && !stranded) {
    const ex = Math.floor(unspent / 5);
    const done = fs.exchanges || 0;
    const slots = TIA_BACKPACK.filter(n => n > done && n <= done + ex).length;
    add({
      id: 'fairy-exchange', cat: 'Быстрые победы', priority: 96, effort: 'минуты',
      title: ru`Обменяй феи у Tia the Fairy: ${ex} ${plural(ex, 'обмен', 'обмена', 'обменов')}`,
      why: ru`Свободных фей ${unspent}: каждые 5 меняются у неё на +${TIA_XP} SkyBlock XP${slots ? ru`, а этот обмен ещё откроет ${slots} ${plural(slots, 'слот', 'слота', 'слотов')} Backpack` : ''}.`,
      how: ['Hub → Tia the Fairy (координаты 119 65 147)', 'Нажми на неё — обмен произойдёт автоматически'],
      payoff: ru`+${ex * TIA_XP} SkyBlock XP${slots ? ru`, +${slots} ${plural(slots, 'слот', 'слота', 'слотов')} Backpack` : ''}`,
    });
  }
  const left = Math.max(0, ctx.data.fairySoulsMax - (fs.collected || 0));
  if (left > 0 && !stranded) {
    add({
      id: 'fairy-collect', cat: 'Быстрые победы', priority: isEarly(m) ? 30 : left >= 20 ? 62 : 35, effort: 'часы',
      title: isEarly(m) ? (() => { const n = Math.min(left, 5 - ((fs.collected || 0) % 5)); return ru`Найди ещё ${n} ${plural(n, 'фею', 'феи', 'фей')}: следующий обмен у Tia`; })() : ru`Собери оставшиеся феи: осталось ${left} из ${ctx.data.fairySoulsMax}`,
      why: ru`Собрано ${fs.collected || 0} из ${ctx.data.fairySoulsMax}. Каждые 5 новых фей — ещё один обмен у Tia: SkyBlock XP, а на некоторых обменах слот Backpack.`,
      how: ['Гайды → «Души и коллекции»: все феи по островам с маршрутом, подсказкой «от какого варпа идти» и координатами', 'Отмечай найденные — останутся только недостающие', 'Мод с вэйпоинтами (SkyHanni, Skytils, NEU) покажет точку по координатам'],
      payoff: ru`до ${Math.floor(left / 5)} обменов у Tia`,
      link: 'fairy-souls',
    });
  }
  // Bingo: Bazaar, Gem Shop и Community Shop закрыты — купить Booster Cookie негде (вики Bingo)
  if (m.cookie === false && profileMode(m.gameMode).id !== 'bingo') {
    add({
      id: 'cookie', cat: 'Быстрые победы', priority: isEarly(m) ? 30 : 92, effort: 'минуты',
      title: 'Активируй Booster Cookie',
      why: ctx.market ? '+25 к Wisdom всех скиллов (≈+25% опыта), +10 Magic Find, Bits для магазина Elizabeth, монеты не теряются при смерти, /ah и /bazaar откуда угодно.'
        : '+25 к Wisdom всех скиллов (≈+25% опыта), +10 Magic Find, Bits для магазина Elizabeth, монеты не теряются при смерти.',
      // Ironman и Stranded: Special Bazaar продаёт только Booster Cookie (вики Ironman, Bazaar#Special_Bazaar);
      // на Stranded Bazaar вызывается через Island NPCs с SkyBlock Level 7 (вики Stranded/NPCs)
      how: !ctx.market ? [profileMode(m.gameMode).id === 'island' ? 'Купи Booster Cookie на Bazaar (SkyBlock Menu → Island NPCs, с SkyBlock Level 7: там продаётся только он) и съешь' : 'Купи Booster Cookie на Bazaar (в этом режиме там продаётся только он) и съешь'] : [ru`Купи Booster Cookie на Bazaar${ctx.price('BOOSTER_COOKIE') ? ru` (сейчас ~${fmtCoins(ctx.price('BOOSTER_COOKIE'))})` : ''} и съешь`],
      items: ['BOOSTER_COOKIE'],
      cost: ctx.price('BOOSTER_COOKIE') || undefined,
    });
  }
}

// Уровни скилла, которые что-то открывают: цель шага — ближайший такой рубеж, а не максимум.
// Третье — место (узел справочника): если режим профиля туда не пускает (Stranded), рубеж ничего не открывает
const SKILL_UNLOCKS = {
  combat: [[15, 'Catacombs (Entrance)', 'island:dungeon_hub'], [22, 'Crimson Isle', 'island:crimson_isle']],
  mining: [[12, 'Dwarven Mines', 'island:mining_3']],
};

/** Ближайшая цель скилла: рубеж с открытием (если до него ≤ 12 уровней) или следующий круглый уровень (кратный 5). */
export function skillTarget(key, level, maxLevel, gameMode) {
  const unlock = (SKILL_UNLOCKS[key] || []).find(([lv, , place]) => lv > level && lv <= maxLevel && !placeClosed(place, gameMode));
  if (unlock && unlock[0] - level <= 12) return { level: unlock[0], unlock: unlock[1] };
  return { level: Math.min(maxLevel, (Math.floor(level / 5) + 1) * 5), unlock: null };
}

export function skillRules(ctx, add) {
  const m = ctx.m;
  for (const [key, s] of Object.entries(m.skills || {})) {
    if (key === 'social' || key === 'runecrafting' || s.apiMissing) continue;
    if (s.level >= s.maxLevel) continue;
    const t = skillTarget(key, s.level, s.maxLevel, m.gameMode);
    const gap = t.level - s.level;
    const w = SKILL_WEIGHT[key] ?? 0.8;
    const left = Math.max(0, (s.xpForNext || 0) - (s.xpCurrent || 0));
    // Skill, сильно отстающий от среднего, — самый дешёвый прогресс: первые уровни быстрые и стоят только времени.
    // Сам по себе уровень — не первая цель: он растёт по дороге, пока добываешь вещи и проходишь контент
    const lag = Math.max(0, (m.skillAverage || 0) - s.level);
    add({
      id: tx`skill-${key}`, cat: 'Skills', priority: Math.round(Math.min(62, (30 + lag * 1.4) * w + (t.unlock ? 10 : 0))), effort: gap > 10 ? 'долго' : 'часы',
      title: t.unlock ? ru`${s.name} ${s.level} → ${t.level}: откроет ${t.unlock}` : tx`${s.name} ${s.level} → ${t.level}`,
      why: ru`До ${s.level + 1} — ${fmtNum(left)} опыта. Каждый уровень даёт статы и SkyBlock XP; Skill Average сейчас ${(m.skillAverage || 0).toFixed(1)}.${t.unlock ? ru` На ${t.level} открывается ${t.unlock}.` : ''}${lag >= 10 ? (s.level < 20 ? ' Этот скилл сильно отстаёт от остальных: первые уровни идут быстро и стоят только времени, а не монет.' : ' Этот скилл сильно отстаёт от остальных.') : ''}`,
      how: (profileMode(m.gameMode).id === 'island' && SKILL_HOWTO_STRANDED[key]) || (s.level < (SKILL_HOWTO_EARLY[key]?.[0] || 0) && SKILL_HOWTO_EARLY[key][1]) || (!ctx.market && SKILL_HOWTO_NO_MARKET[key]) || SKILL_HOWTO[key] || [],
      link: 'skills',
    });
  }
  // Кап Farming 50 → 60 поднимается у Anita за медали Jacob's Farming Contest
  const f = m.skills?.farming;
  const cap = m.farmingCap || 50;
  if (f && !f.apiMissing && cap < 60 && f.level >= cap - 2) {
    add({
      id: 'skill-farming-cap', cat: 'Skills', priority: f.level >= cap ? 58 : 45, effort: 'часы',
      title: ru`Подними кап Farming: ${cap} → 60`,
      why: ru`Farming ${f.level} упирается в кап ${cap}. Каждый уровень выше 50 даёт ещё Farming Fortune, статы и SkyBlock XP.`,
      how: ['NPC Anita (рядом с Jacob) → Farming Level Cap, оплата медалями Jacob\'s Farming Contest', 'Медали дают за места в Jacob\'s Contest: участвуй в контестах по своим культурам'],
      link: 'skills',
    });
  }
}

export function foragingRules(ctx, add) {
  const m = ctx.m;
  const f = m.skills?.foraging;
  if (m.hotfXp == null && !f) return;
  const lvl = hotfLevel(m.hotfXp || 0, ctx.data.hotf).level;
  const max = ctx.data.hotf.length;
  if (lvl < max) {
    add({
      id: 'hotf', cat: 'Foraging и Galatea', priority: isEarly(m) ? 36 : lvl < 5 ? 64 : 46, effort: 'часы',
      title: tx`Heart of the Forest ${lvl} → ${lvl + 1}`,
      why: ru`HotF — дерево перков для Galatea: скорость и удача рубки, новые способности. Сейчас уровень ${lvl}${f ? tx`, Foraging ${f.level}` : ''}. Прокачка идёт параллельно со скиллом.`,
      how: ['Задания Hina в Moonglade Marsh дают опыт HotF', 'Рубка Fig, Mangrove и Helix и Tree Gifts дают Forest и Desert Whispers на перки HotF', 'Вкладывай Whispers в Sweep и Foraging Fortune в первую очередь'],
      payoff: 'Быстрее Foraging и доход с древесины Galatea',
      link: 'foraging',
    });
  }
}

// Как качать HotM: задания (Commissions) — сколько до следующего уровня, слоты, вехи (guides/commissions.js)
function hotmHow(m) {
  const to = commissionsToNextHotm(m.mining?.hotm);
  const st = commissionState(m);
  const how = [to
    ? ru`Commissions: ≈${fmtNum(to.count)} до HotM ${m.mining.hotm.level + 1} (${fmtNum(to.per)} опыта за задание в ${to.area})`
    : 'Commissions в Dwarven Mines и Glacite Tunnels — основной опыт HotM'];
  how.push('Первые 4 задания каждый день дают ещё +900 опыта HotM — больше, чем само задание');
  if (st.slots < 4) how.push(ru`Слотов заданий ${st.slots} из 4: третий — за 100 заданий, четвёртый — Core of the Mountain 3`);
  return how;
}

export function miningRules(ctx, add) {
  const mi = ctx.m.mining;
  if (!mi) return;
  if (mi.hotm.level < 10) {
    add({
      id: 'hotm', cat: 'Mining', priority: isEarly(ctx.m) ? 34 : 44, effort: 'часы',
      title: tx`Heart of the Mountain ${mi.hotm.level} → ${mi.hotm.level + 1}`,
      why: 'HotM открывает перки скорости и Mining Fortune и Core of the Mountain — основа дохода с гемов и Glacite.',
      how: hotmHow(ctx.m),
      link: 'mining',
    });
  }
  const avail = { MITHRIL: mi.powder?.mithrilAvail || 0, GEMSTONE: mi.powder?.gemstoneAvail || 0, GLACITE: mi.powder?.glaciteAvail || 0 };
  // Сколько ещё можно вложить: не больше, чем стоит докачать оставшиеся перки (иначе powder некуда тратить)
  const remaining = hotmPowderRemaining(mi.nodes, ctx.opts.constants?.hotmlayout);
  const spendable = remaining
    ? Object.fromEntries(Object.entries(avail).map(([k, v]) => [k, Math.min(v, remaining[k])]))
    : avail;
  const total = spendable.MITHRIL + spendable.GEMSTONE + spendable.GLACITE;
  if (total > 500_000) {
    const parts = [['Mithril', 'MITHRIL'], ['Gemstone', 'GEMSTONE'], ['Glacite', 'GLACITE']]
      .filter(([, k]) => spendable[k] > 0)
      .map(([n, k]) => tx`${n} ${fmtNum(spendable[k])}${remaining && avail[k] > spendable[k] ? ru` (на руках ${fmtNum(avail[k])}, но перкам до максимума нужно только ${fmtNum(remaining[k])})` : ''}`);
    add({
      id: 'hotm-powder', cat: 'Mining', priority: 42, effort: 'минуты',
      title: ru`Вложи powder в перки HotM: ~${fmtNum(total)}`,
      why: ru`Можно вложить: ${parts.join('; ')}. Пока powder лежит неистраченным, он ничего не даёт.`,
      how: ['Меню HotM → докачай перки Mining Speed / Mining Fortune, затем перки под твой способ добычи'],
      link: 'mining',
    });
  }
}

// Культуры — как в игре, по-английски (правило сайта про игровые термины)
const CROP_RU = { WHEAT: 'Wheat', CARROT_ITEM: 'Carrot', POTATO_ITEM: 'Potato', PUMPKIN: 'Pumpkin', MELON: 'Melon', SUGAR_CANE: 'Sugar Cane', CACTUS: 'Cactus', 'INK_SACK:3': 'Cocoa Beans', NETHER_STALK: 'Nether Wart', MUSHROOM_COLLECTION: 'Mushroom', DOUBLE_PLANT: 'Sunflower', MOONFLOWER: 'Moonflower', WILD_ROSE: 'Wild Rose' };
const CROP_KEY = { CARROT: 'CARROT_ITEM', POTATO: 'POTATO_ITEM', COCOA_BEANS: 'INK_SACK:3', NETHER_WART: 'NETHER_STALK', MUSHROOM: 'MUSHROOM_COLLECTION', SUNFLOWER: 'DOUBLE_PLANT' };

export function gardenRules(ctx, add) {
  const g = ctx.m.garden || {};
  // Ключи API бывают старыми (CARROT) и новыми (CARROT_ITEM): сводим к одной культуре и пишем по-русски
  const byCrop = {};
  for (const [k, v] of Object.entries(g.cropUpgrades || {})) {
    const id = CROP_KEY[k] || k;
    byCrop[id] = Math.max(byCrop[id] ?? 0, Number(v) || 0);
  }
  const low = Object.entries(byCrop).filter(([, v]) => v < 9).map(([c, v]) => [CROP_RU[c] || c, v]);
  if (low.length) {
    add({
      id: 'garden-crops', cat: 'Garden', priority: 48, effort: 'минуты',
      title: ru`Улучши Crop Upgrades: ${low.length} ${plural(low.length, 'культура', 'культуры', 'культур')} не на максимуме`,
      why: ru`Каждый уровень +5 Farming Fortune для своей культуры. Brass: ${fmtNum(g.copper || 0)}.`,
      how: ['Garden → Desk → Crop Upgrades', ...low.map(([c, v]) => tx`${c}: ${v}/9`)],
      link: 'garden',
    });
  }
  if (g.unlockedPlots != null && g.unlockedPlots < GARDEN_PLOTS) {
    add({
      id: 'garden-plots', cat: 'Garden', priority: 30, effort: 'монеты',
      title: ru`Открой участки Garden: ${g.unlockedPlots}/${GARDEN_PLOTS}`,
      why: 'Больше участков — больше места под культуры и Pests, а значит больше дохода с Garden.',
      how: ['Garden → Desk → Configure Plots; оплата Compost'],
      items: ['COMPOST'],
    });
  }
}

export function riftRules(ctx, add) {
  const r = ctx.m.rift || {};
  if (r.enigmaSouls != null && r.enigmaSouls < 52) {
    const left = 52 - r.enigmaSouls;
    add({
      id: 'rift-souls', cat: 'Rift', priority: left > 20 ? 38 : 26, effort: 'часы',
      title: ru`Собери Enigma Souls: ${r.enigmaSouls}/52`,
      why: ru`Осталось ${left}. Enigma Souls увеличивают время в Rift и открывают апгрейды за Motes; они же нужны для полного прохождения Rift.`,
      how: ['Вход в Rift — через Wizard Tower в Hub', 'Включи маршрут Enigma Souls в моде (NEU/Skytils) или пользуйся картой на вики'],
      link: 'rift',
    });
  }
}
