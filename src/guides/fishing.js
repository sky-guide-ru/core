// Гайд по рыбалке: уровень, удочки и броня, Sea Creatures, Trophy Fish, события, заработок и что делать дальше.
import { petLadder, petLadderSection, petNextStep } from './pets.js';
import { equipSection, equipNextStep } from './equipment.js';
import {
  RODS, ARMOR, armorIds, armorTier, onArmorPath, CREATURES, ZONES, TROPHY_FISH, TIERS, TROPHY_RANKS,
  DROPS, FISHING_PETS, COLLECTIONS, trophyTierCounts,
  ROD_REFORGE, SC_WEAPON,
} from './fishing-data.js';
import { PET_ITEMS } from './taming.js';
import { fmtCoins, fmtNum } from '../advisor/lib/util.js';
import { tx } from '../../i18n/msg.js';
import { lc, ladderStep } from './gathering-util.js';
import { ladderNext } from '../advisor/lib/rules/gear.js';
import { sellerOpen } from '../plan/feasible.js';
import { placeClosed } from '../catalog/modes.js';
import { eventWindow } from '../calendar/events.js';
import { rodBlock, armorBlock, trophyBlock, creaturesBlock, petsBlock, eventsBlock, marketBlock, methodsBlock, collectionsBlock, seaDropsView } from './fishing-view.js';
import { unlockLevelsView, branchStagesView } from './branch-view.js';
import { analyzeCollections, collTier } from '../collections/index.js';

// ---------- календарь SkyBlock ----------
// Год 1 начался 11.06.2019 17:55 UTC; день = 20 минут, месяц = 31 день, год = 12 месяцев.
const SB_EPOCH = 1560275700000, DAY = 20 * 60_000, MONTH = 31 * DAY, YEAR = 12 * MONTH;
const MONTHS = ['Early Spring', 'Spring', 'Late Spring', 'Early Summer', 'Summer', 'Late Summer', 'Early Autumn', 'Autumn', 'Late Autumn', 'Early Winter', 'Winter', 'Late Winter'];

/** Дата SkyBlock: { year, month (0..11), day (1..31) } */
export function sbDate(t = Date.now()) {
  const d = t - SB_EPOCH;
  return { year: Math.floor(d / YEAR) + 1, month: Math.floor((d % YEAR) / MONTH), day: Math.floor((d % MONTH) / DAY) + 1 };
}
/** Начало дня SkyBlock (мс) */
const sbTime = (year, month, day) => SB_EPOCH + (year - 1) * YEAR + month * MONTH + (day - 1) * DAY;

/** Ближайшее окно события: { active, start, end } */
function nextWindow(t, month, fromDay, toDay) {
  const { year } = sbDate(t);
  for (const y of [year, year + 1]) {
    const start = sbTime(y, month, fromDay), end = sbTime(y, month, toDay) + DAY;
    if (t < end) return { active: t >= start, start, end };
  }
  return null;
}

function inHours(ms) {
  const h = ms / 3600_000;
  if (h < 1) return tx`через ${Math.max(1, Math.round(h * 60))} мин`;
  if (h < 48) return tx`через ${Math.round(h)} ч`;
  return tx`через ${Math.round(h / 24)} дн.`;
}

// ---------- разбор профиля ----------
function trophyState(tf = {}) {
  const fish = TROPHY_FISH.map(f => {
    const tiers = Object.fromEntries(TIERS.map(t => [t, Number(tf[tx`${f.key}_${t}`] || 0)]));
    const total = Number(tf[f.key] || 0) || TIERS.reduce((s, t) => s + tiers[t], 0);
    // «Серебро или выше» — есть хоть одна рыба этого тира или старше
    const atLeast = Object.fromEntries(TIERS.map((t, i) => [t, TIERS.slice(i).some(x => tiers[x] > 0)]));
    const best = [...TIERS].reverse().find(t => tiers[t] > 0) || null;
    return { ...f, tiers, total, atLeast, best };
  });
  const count = t => fish.filter(f => f.atLeast[t]).length;
  const rewards = Array.isArray(tf.rewards) ? tf.rewards.map(Number) : null; // null — API не отдал поле
  const ranks = TROPHY_RANKS.map(r => {
    const have = r.need === 'diamond' ? fish.filter(f => TIERS.every(t => f.tiers[t] > 0)).length : count(r.need);
    const claimed = rewards ? rewards.includes(r.n) : null;
    return { ...r, have, ready: have >= r.count, claimed };
  });
  return { fish, ranks, total: Number(tf.total_caught || 0) || fish.reduce((s, f) => s + f.total, 0), lastCaught: tf.last_caught || null, rewardsKnown: !!rewards };
}

const killsOf = (c, kills) => c.keys.reduce((s, k) => s + Number(kills?.[k] || 0), 0);

/**
 * Где игрок рыбачит на деле: по убитым Sea Creatures (зона lava против остальных) и пойманным Trophy Fish.
 * Мало данных — по удочкам и уровню. 'lava' | 'water' | 'both'.
 */
export function fishingStyle({ kills = {}, trophies = 0, lvl = 0, hasLava = false, hasWater = false } = {}) {
  let lava = Number(trophies) || 0, water = 0;
  for (const c of CREATURES) {
    const k = killsOf(c, kills);
    if (c.zone === 'lava') lava += k; else water += k;
  }
  // За всю игру воды у всех больше, поэтому лаву считаем живой уже по удочке или заметному улову, а не по доле
  const lavaActive = (hasLava && lvl >= 27) || lava >= 50;
  if (!lavaActive) return 'water';
  if (!hasWater && water < 50) return 'lava';
  return lava / (lava + water) >= 0.65 ? 'lava' : 'both';
}
const TRACK_TITLE = { lava: t => tx`Лава: ${t}`, water: t => tx`Вода: ${t}`, trophy: t => tx`Trophy Fish: ${t}` };
/** Шаги чужого места рыбалки уходят вниз, из них остаётся по одному; у каждого шага в заголовке видно, для какой он рыбалки (named — уже сказано в нём самом). */
export function arrangeFishingSteps(next, style) {
  const off = t => (style === 'water' && (t === 'lava' || t === 'trophy')) || (style === 'lava' && t === 'water');
  const seen = new Set();
  return next
    .map(n => ({ ...n, priority: n.priority - (off(n.track) ? 60 : 0) }))
    .sort((a, b) => b.priority - a.priority)
    .filter(n => !off(n.track) || (!seen.has(n.track) && seen.add(n.track)))
    .map(({ named, ...n }) => (TRACK_TITLE[n.track] && !named ? { ...n, title: TRACK_TITLE[n.track](lc(n.title)) } : n));
}

function ownedRod(ctx) {
  return RODS.filter(r => ctx.has(r.id));
}
function armorOwned(ctx, a) {
  return armorIds(a).filter(id => ctx.has(id) || ctx.has(id.replace(/_NEW$/, ''))).length; // старая Salmon Armor (Epic, больше не добыть) — тот же сет
}

// Самая сильная удочка из имеющихся (лава важнее воды) и её экземпляр с наибольшим числом чар
function bestRodItem(ctx) {
  const rod = [...RODS].sort((a, b) => (b.kind === 'lava') - (a.kind === 'lava') || b.lvl - a.lvl).find(r => ctx.has(r.id));
  if (!rod) return null;
  const list = ctx.owned.get(rod.id) || [];
  const item = [...list].sort((a, b) => Object.keys(b.enchants || {}).length - Object.keys(a.enchants || {}).length)[0] || null;
  return { rod, item };
}
const FISH_PET_ITEMS = PET_ITEMS.filter(i => i.group === 'Fishing');
const SCC_PET_ITEMS = new Set(['WASHED_UP_SOUVENIR', 'HEPHAESTUS_SOUVENIR']);


// ---------- сам гайд ----------
export default {
  id: 'fishing', title: 'Fishing', icon: 'FISHING_ROD', group: 'fishing',
  build(m, ctx) {
    const sk = m.skills?.fishing || { level: 0, maxLevel: 50, progress: 0 };
    const lvl = sk.level || 0;
    const f = m.fishing || {};
    const kills = f.kills || {};
    const tf = trophyState(f.trophyFish || m.crimson?.trophyFish || {});
    const now = ctx.now || Date.now();
    const price = id => ctx.price(id);
    // цена шага для поправки «по карману» (guides/index.js → budgetStep); Ironman покупает не за монеты — без цены
    const cost = id => (m.mode?.market === false ? 0 : price(id) || 0);
    const name = id => ctx.name(id);

    // Удочки
    const rods = ownedRod(ctx);
    const bestWater = [...RODS].reverse().find(r => r.kind === 'water' && ctx.has(r.id));
    const bestLava = [...RODS].reverse().find(r => r.kind === 'lava' && ctx.has(r.id));
    // Что дальше — по лестницам справочника, как в «Что делать» (advisor ladderNext)
    const gear = { water: ladderNext(ctx.adv, 'fishing-rod'), lava: ladderNext(ctx.adv, 'fishing-lava-rod'), armor: ladderNext(ctx.adv, 'fishing-armor') };
    // лавовая лестница начинается с Magma Rod (Fishing 27): до неё — бесплатная Starter Lava Rod
    const starter = !bestLava && !gear.lava.ok ? RODS.find(r => r.kind === 'lava') : null;
    // цена — из шага: у Angler Armor это 400 монет у NPC; без рынка — только монеты NPC. Ступень ещё закрыта, шага нет — цена аукциона
    const costOf = (g, ids) => {
      if (m.mode?.market === false) return (g.ok && g.step?.npc && g.step.cost) || null;
      if (g.ok) return g.step?.cost || null;
      const all = ids.map(price);
      return all.length && all.every(Boolean) ? all.reduce((a, b) => a + b, 0) : null;
    };
    const rodGoal = g => (g.next ? { id: g.next.ids[0], cost: costOf(g, [g.next.ids[0]]) } : null);
    const rodGoals = { water: rodGoal(gear.water), lava: starter ? { id: starter.id } : rodGoal(gear.lava) };

    // Броня
    const armor = ARMOR.map(a => ({ ...a, owned: armorOwned(ctx, a) }));
    const armorGoal = armor.find(a => onArmorPath(a) && armorTier(a) === gear.armor.i) || null;
    const style = fishingStyle({ kills, trophies: tf.fish.reduce((n, x) => n + (x.total || 0), 0), lvl, hasLava: !!bestLava && bestLava.lvl >= 27, hasWater: !!bestWater });

    // Существа, которых можно ловить сейчас, и ближайшие разблокировки
    const unlockNext = CREATURES.filter(c => c.lvl && c.lvl > lvl).sort((a, b) => a.lvl - b.lvl);

    // События
    const spooky = nextWindow(now, 7, 29, 31);      // Autumn 29–31
    const spookyFish = nextWindow(now, 7, 26, 34);  // существа ловятся ещё час до фестиваля и час после (вики Sea_Creatures)
    const ws = eventWindow('jerry_workshop', now), jerry = { active: ws.open, start: ws.at, end: ws.until };
    const sb = sbDate(now);

    // ---------- что делать дальше ----------
    const next = [];
    const novice = tf.ranks[0], adept = tf.ranks[1], expert = tf.ranks[2];
    for (const r of tf.ranks) {
      if (r.ready && r.claimed === false) next.push({ title: tx`Забери награду «${r.name}» у Odger`, why: tx`Условие выполнено (${r.have}/${r.count}). Награда: ${r.reward}.`, track: 'trophy', priority: 95 });
    }
    if (!tf.rewardsKnown && novice.ready) {
      next.push({ title: 'Проверь награды Trophy Fisher у Odger', why: tx`Для Novice хватает (${novice.have} видов на бронзу+), а API не показал, забрана ли награда. Без неё не ловится Thunder.`, track: 'trophy', priority: 70 });
    }
    if (starter && lvl >= starter.lvl && sellerOpen(ctx.adv, 'ODGER_NPC', starter.id)) {
      next.push({ title: tx`Возьми ${name(starter.id)}`, why: placeClosed('island:crimson_isle', m.gameMode) ? tx`Первая удочка для лавы: ${ctx.adv.obtain(starter.id)?.text || ''}.` : 'Первая удочка для лавы: Odger на Crimson Isle даёт её бесплатно. Vanille клюёт только на неё, без зачарований.', track: 'lava', priority: 80, item: starter.id });
    }
    // Удочки и броня — те же шаги, что в «Что делать»: по своим вещам, требованиям и деньгам. Лавовая удочка — без цены «копить»: на Hellfire Rod
    // идут Inferno Rod и 80 Gold Magmafish (справочник), их ловят сами
    const gearStep = (g, o) => { const s = ladderStep(ctx, g); if (s) next.push({ ...s, ...o }); };
    gearStep(gear.lava, { track: 'lava', priority: 85, cost: 0 });
    gearStep(gear.water, { track: 'water', priority: 82 });
    gearStep(gear.armor, { priority: 80 });
    const missBronze = tf.fish.filter(x => !x.atLeast.bronze);
    if (missBronze.length) {
      const names = missBronze.map(x => x.name);
      next.push({ title: tx`Поймай ${names.length > 3 ? tx`ещё ${names.length} видов трофеев` : tx`недостающие трофеи: ${names.join(', ')}`}`, why: missBronze.map(x => tx`${x.name} — ${x.how}`).join('; ') + '.', track: 'trophy', priority: 75 });
    }
    if (novice.ready && !adept.ready) {
      const miss = tf.fish.filter(x => !x.atLeast.silver).map(x => x.name);
      next.push({ title: tx`Adept Trophy Fisher: серебро ещё у ${miss.length} видов`, why: tx`Нужно серебро или выше у всех 18. Не хватает: ${miss.join(', ')}. Награда открывает Lord Jawbus.`, track: 'trophy', priority: 65 });
    } else if (adept.ready && !expert.ready) {
      const miss = tf.fish.filter(x => !x.atLeast.gold).map(x => x.name);
      next.push({ title: tx`Expert Trophy Fisher: золото ещё у ${miss.length} видов`, why: tx`Не хватает: ${miss.join(', ')}.`, track: 'trophy', priority: 50 });
    }
    if (lvl < 45) {
      const u = unlockNext[0];
      const where = style === 'water'
        ? tx`В воде быстрее всего Backwater Bayou, Moonglade Marsh на Galatea и Хотспоты.${lvl >= 27 ? ' Лава Crimson Isle даёт больше опыта, но это другое снаряжение.' : ''}`
        : lvl >= 27 ? 'Основной опыт — лава Crimson Isle.' : 'До 27 — вода: Backwater Bayou, Moonglade Marsh на Galatea и Хотспоты; с 27 — лава Crimson Isle.';
      next.push({ title: `Качай Fishing до 45`, why: tx`Сейчас ${lvl}. ${u ? tx`Следующее существо: ${u.name} на ${u.lvl}. ` : ''}На 45 открываются Lord Jawbus и Magma Lord Armor. ${where}`, priority: 60 });
    } else if (lvl < sk.maxLevel) {
      next.push({ title: tx`Качай Fishing до ${sk.maxLevel}`, why: 'Уровни Fishing дают здоровье и Treasure Chance, а также опыт SkyBlock.', priority: 30 });
    }
    if (spookyFish?.active) next.push({ title: spooky?.active ? 'Идёт Spooky Festival — лови Spooky существ' : 'Лови Spooky существ: они уже в воде', why: 'Phantom Fisher и Grim Reaper ловятся весь Spooky Festival, за час до него и час после; Spooky Bait и Spooky Hook повышают шанс.', track: 'event', priority: 90 });
    if (jerry?.active) next.push({ title: "Открыт Jerry's Workshop — зимняя рыбалка", why: 'Yeti и Reindrake ловятся только там. Ice Bait и Frozen Bait на других островах не работают.', track: 'event', priority: 88 });
    // Довести сетап: reforge удочки, предмет питомцу, оружие против существ
    const rodBest = bestRodItem(ctx);
    if (lvl >= 30 && rodBest?.item && rodBest.item.reforge !== ROD_REFORGE.reforge) {
      next.push({ title: tx`Перекуй ${name(rodBest.rod.id)} на ${ROD_REFORGE.name}`, why: tx`${ROD_REFORGE.what}. ${ROD_REFORGE.how}.`, priority: 40, item: ROD_REFORGE.stone });
    }
    const fishPets = (m.pets || []).filter(p => FISHING_PETS.includes(p.type) && (p.level || 0) >= 50);
    if (lvl >= 30 && fishPets.length && !fishPets.some(p => SCC_PET_ITEMS.has(p.heldItem))) {
      const pet = fishPets.find(p => p.active) || fishPets.sort((a, b) => (b.level || 0) - (a.level || 0))[0];
      const souv = FISH_PET_ITEMS.find(i => i.id === 'WASHED_UP_SOUVENIR');
      next.push({ title: tx`Дай питомцу ${name(tx`${pet.type};4`) || pet.type} Washed-up Souvenir`, why: tx`${souv.what}. ${souv.how}.`, priority: 35, item: 'WASHED_UP_SOUVENIR' });
    }
    if (lvl >= SC_WEAPON.lvl && !ctx.has(SC_WEAPON.id)) {
      next.push({ title: 'Возьми Flaming Flay против Sea Creatures', why: tx`Fishing ${lvl} ≥ ${SC_WEAPON.lvl}. ${SC_WEAPON.what[0].toUpperCase()}${SC_WEAPON.what.slice(1)}: ${SC_WEAPON.how}.${price(SC_WEAPON.id) ? tx` Цена сейчас около ${fmtCoins(price(SC_WEAPON.id))}.` : ''}`, track: 'lava', priority: 38, item: SC_WEAPON.id, cost: cost(SC_WEAPON.id) });
    }
    const petStep = petNextStep(ctx, 'fishing', FISHING_PETS.some(t => m.pets?.some(p => p.type === t)) ? 30 : 55);
    if (petStep) next.push(petStep);
    const eqStep = equipNextStep(ctx, 'fishing', 42);
    if (eqStep) next.push(eqStep);
    const steps = arrangeFishingSteps(next, style);

    // ---------- секции ----------
    const sections = [];
    const fished = f.itemsFished || {};
    sections.push({
      kind: 'table', title: 'Твоя рыбалка в цифрах', columns: ['Показатель', 'Значение'],
      rows: [
        ['Уровень Fishing', tx`${lvl} из ${sk.maxLevel}${lvl < sk.maxLevel ? tx` (${Math.round((sk.progress || 0) * 100)}% до ${lvl + 1})` : ''}`],
        ['Всего выловлено', fmtNum(fished.total)],
        ['Сокровища (обычные / крупные / outstanding)', tx`${fmtNum(fished.treasure)} / ${fmtNum(fished.large_treasure)} / ${fmtNum(fished.outstanding)}`],
        ['Убито Sea Creatures', fmtNum(f.seaCreatureKills)],
        ['Trophy Fish поймано', fmtNum(tf.total)],
        ['Лучшая удочка для воды', bestWater ? { text: name(bestWater.id), item: bestWater.id } : { text: 'нет', tone: 'warn' }],
        ['Лучшая удочка для лавы', bestLava ? { text: name(bestLava.id), item: bestLava.id } : { text: 'нет', tone: 'warn' }],
      ],
      view: {
        type: 'stats',
        level: { value: lvl, max: sk.maxLevel || 50, progress: sk.progress || 0 },
        tiles: [
          { key: 'fished', label: 'Всего выловлено', value: fished.total || 0, icon: 'RAW_FISH' },
          { key: 'sc', label: 'Убито Sea Creatures', value: f.seaCreatureKills || 0, icon: 'PRISMARINE_SHARD' },
          { key: 'trophy', label: 'Trophy Fish поймано', value: tf.total || 0, icon: 'GOLDEN_FISH_GOLD' },
          { key: 'treasure', label: 'Сокровища', value: fished.treasure || 0, parts: [['обычные', fished.treasure || 0], ['крупные', fished.large_treasure || 0], ['outstanding', fished.outstanding || 0]], icon: 'CHEST' },
        ],
        rods: [
          { label: 'Вода', id: bestWater?.id || null, name: bestWater ? name(bestWater.id) : null },
          { label: 'Лава', id: bestLava?.id || null, name: bestLava ? name(bestLava.id) : null },
        ],
      },
    });

    // Прогрессия по уровням: шаги
    const stage = (from, to) => lvl >= to ? 'done' : lvl >= from ? 'current' : '';
    const st = (from, to, title, text, items) => { const s = stage(from, to); return { title, text, items, from, to, done: s === 'done', current: s === 'current' }; };
    sections.push({
      kind: 'steps', title: 'Путь по уровням', view: { type: 'path', lvl, max: sk.maxLevel || 50 },
      note: 'Отмечено по твоему уровню Fishing. Клик по значку открывает рецепт и цену.',
      items: [
        st(0, 10, '1–10: вода, первые существа', 'Вода у Fishing Outpost в Hub. Angler Armor у Fishing Merchant — 400 монет за сет. С 5 уровня — Backwater Bayou: за все Chapters в Fishing Outpost дают Rusty Ship Engine, отдай его Captain Baha и плыви на корабле. Там у Junker Joel — Challenging Rod и Backwater Armor.', ['ANGLER_CHESTPLATE', 'CHALLENGE_ROD', 'BACKWATER_CHESTPLATE']),
        st(10, 20, '10–20: Rod of Champions', 'Sea Witch, Rider of the Deep, Catfish. Rod of Champions с 15. Броня та же, Backwater Armor: следующая, Shark Scale Armor, — с 24. Fishing Festival: акулы с 5 уровня.', ['CHAMP_ROD', 'BACKWATER_CHESTPLATE']),
        st(20, 27, '20–27: Rod of the Sea, Shark Scale, Spooky', 'The Loch Emperor на 20 (Moonglade Marsh, Galatea). Rod of Legends с 20, из неё — Rod of the Sea (24). Shark Scale Armor (24) делают из Sponge Armor (24 Enchanted Wet Sponge) и 8 Enchanted Shark Fin. На Spooky Festival: Phantom Fisher (21), Grim Reaper (26).', ['ROD_OF_THE_SEA', 'SHARK_SCALE_CHESTPLATE']),
        st(27, 36, '27–36: лава Crimson Isle', 'Magma Rod (27) → Inferno Rod (30) → Hellfire Rod (35). Броню собираешь по частям с лавовых существ: Slug Boots, Moogma Leggings, Flaming Chestplate, Taurus Helmet. Параллельно Trophy Fish у Odger.', ['MAGMA_ROD', 'INFERNO_ROD', 'HELLFIRE_ROD']),
        st(36, 45, '36–45: Thunder и Thunder Armor', 'Thunder ловится после награды Novice Trophy Fisher. Из Thunder Fragment — Thunder Armor (36). Цель — 45 и награда Adept, чтобы открыть Lord Jawbus.', ['THUNDER_CHESTPLATE', 'THUNDER_SHARDS']),
        st(45, 50, '45–50: Lord Jawbus и Magma Lord', 'Magma Lord Armor (45) из Magma Lord Fragment. Radioactive Vial — самый дорогой дроп. Дальше бестиарий и Expert/Master Trophy Fisher.', ['MAGMA_LORD_CHESTPLATE', 'MAGMA_LORD_FRAGMENT']),
      ],
    });

    // Удочка: вода и лава, детали Roddy, reforge и чары — одним блоком
    sections.push(rodBlock(ctx, lvl, RODS.map(r => [
      { text: name(r.id), item: r.id },
      r.kind === 'lava' ? 'лава' : 'вода',
      { text: String(r.lvl), tone: lvl >= r.lvl ? 'good' : 'bad' },
      r.note,
      price(r.id) ? fmtCoins(price(r.id)) : '—',
      ctx.has(r.id) ? { text: 'есть', tone: 'good' } : { text: 'нет', tone: 'muted' },
    ]), rodGoals));

    // Броня
    sections.push(armorBlock(ctx, lvl, armor, armor.map(a => [
      { text: a.name, item: armorIds(a)[1] },
      { text: String(a.lvl || '—'), tone: lvl >= a.lvl ? 'good' : 'bad' },
      a.note || '—',
      { text: `${a.owned}/4`, tone: a.owned >= 4 ? 'good' : a.owned ? 'warn' : 'muted' },
    ]), armorGoal, armorGoal && costOf(gear.armor, armorIds(armorGoal))));

    sections.push(equipSection(ctx, 'fishing'));
    sections.push(petsBlock(ctx, petLadderSection(ctx, 'fishing'), FISH_PET_ITEMS, FISHING_PETS,
      [...petLadder(ctx, 'fishing').rows, ...petLadder(ctx, 'trophy').rows]));

    // Trophy Fish и награды Odger — одним блоком: что принести на следующую награду и сетка 18 видов
    sections.push(trophyBlock(ctx, tf, f.trophyTiers || trophyTierCounts(f.trophyFish || {}), tf.fish.map(x => [
      { text: x.name, item: tx`${x.key.toUpperCase()}_${(x.best || 'bronze').toUpperCase()}` },
      x.how,
      ...TIERS.map(t => x.tiers[t] ? { text: fmtNum(x.tiers[t]), tone: 'good' } : { text: '—', tone: 'muted' }),
      x.total ? fmtNum(x.total) : { text: 'не поймана', tone: 'bad' },
    ])));

    // Sea Creatures
    const zoneRows = Object.keys(ZONES).flatMap(z => CREATURES.filter(c => c.zone === z).map(c => {
      const k = killsOf(c, kills);
      return [
        ZONES[z],
        c.name,
        c.lvl ? { text: String(c.lvl), tone: lvl >= c.lvl ? 'good' : 'bad' } : { text: '—', tone: 'muted' },
        c.where,
        c.cap ? { text: tx`${fmtNum(k)} / ${fmtNum(c.cap)}`, tone: k >= c.cap ? 'good' : k ? undefined : 'muted' } : fmtNum(k),
      ];
    }));
    sections.push(creaturesBlock(ctx, lvl, CREATURES, ZONES, c => killsOf(c, kills), zoneRows));

    // блоки на данных справочника: редкий дроп существ, что открывают уровни, путь по этапам
    const guestF = !!m.guest;
    const sdv = seaDropsView(ctx, guestF ? null : lvl, ZONES, CREATURES);
    if (sdv) sections.push({ kind: 'table', news: 'sea-drops', title: 'Редкий дроп Sea Creatures', note: 'Шансы из справочника, без прибавки Magic Find. Крупно — главная редкая вещь существа, ниже остальной редкий дроп. Нажми на плитку, чтобы открыть карточку вещи.', columns: ['Существо', 'Редкий дроп'], rows: sdv.items.map(t => [t.name, t.value]), view: sdv });
    const ulv = unlockLevelsView(ctx, { node: 'skill:fishing', label: 'Fishing', level: lvl, guest: guestF });
    if (ulv) sections.push({ kind: 'table', news: 'fishing-levels', title: 'Что открывают уровни Fishing', note: 'Вещи справочника, которые можно использовать с этого уровня Fishing: удочки, броня, Equipment и наживки.', columns: ['Уровень', 'Вещи'], rows: ulv.items.map(t => [t.name, t.list[0]]), view: ulv });
    const fst = branchStagesView(ctx, { branch: 'fishing', level: guestF ? null : lvl, steps: [9, 19, 29, 44], hereLabel: tx`ты здесь · Fishing ${lvl}`, skip: c => c.kind === 'shard' });
    if (fst) sections.push({ kind: 'text', news: 'fishing-path', title: 'Путь по этапам', note: 'Удочки, броня, Equipment, аксессуары и питомцы Fishing из справочника по этапам игры. Этап — по полному пути добычи, как в вики. Нажми на вещь — откроется её карточка.', text: [tx`Вещей в справочнике: ${fst.total}.`], view: fst });

    // События
    const ev = (w, title) => w ? (w.active ? tx`${title}: идёт сейчас, закончится ${inHours(w.end - now)}` : tx`${title}: начнётся ${inHours(w.start - now)}`) : null;
    const evText = [
        ev(spooky, 'Spooky Festival (Autumn 29–31)') + '. Scarecrow (9), Nightmare (14), Werewolf (17), Phantom Fisher (21), Grim Reaper (26) — в любой воде, а ещё за час до фестиваля и час после него. Бери Spooky Bait и Spooky Hook.',
        ev(jerry, "Jerry's Workshop (Late Winter и реальный декабрь)") + '. Frozen Steve, Frosty, Grinch, Yeti (25), Reindrake (35). Ice Bait и Frozen Bait работают только там.',
        'Fishing Festival — первые 3 дня каждого месяца SkyBlock, когда мэр Marina; у Foxy бывает дополнительный (Extra Event). Акулы: Nurse (5), Blue (10), Tiger (18), Great White (24); Shark Bait +20% к шансу акул.',
        'Хотспоты — светящиеся места на воде и лаве: в них свои существа и бонусы. Hotspot Bait, Hotspot Hook и Hotspot Sinker усиливают.',
    ];
    sections.push(eventsBlock(ctx, lvl, CREATURES, { now, inHours, spooky, jerry, note: tx`Сейчас в SkyBlock: ${sb.day} ${MONTHS[sb.month]}, год ${sb.year}.`, text: evText }));

    // Заработок
    const dropRows = DROPS.map(d => [{ text: name(d.id), item: d.id }, d.from, price(d.id) ? fmtCoins(price(d.id)) : '—', d.note || '']);
    const magma = price('MAGMA_FISH');
    const filletValue = magma ? tf.fish.reduce((s, x) => s + TIERS.reduce((a, t, i) => a + x.tiers[t] * x.fillet[i], 0), 0) * magma : 0;
    const methods = (ctx.analysis?.methods || []).filter(x => x.tag === 'Fishing');
    sections.push(marketBlock(ctx, DROPS, dropRows));
    const moneyText = [
      'Лава Crimson Isle (с Fishing 36 и 45): Thunder → Thunder Fragment, Lord Jawbus → Magma Lord Fragment и редкий Radioactive Vial. Двойной крючок (Titan Line, Double Hook Chance) удваивает дроп.',
      tx`Trophy Fishing: трофеи разделывают у Odger на Magmafish.${filletValue ? tx` Все твои пойманные трофеи по сегодняшней цене Magmafish стоили бы около ${fmtCoins(filletValue)} (если бы их разделали).` : ''}`,
      'Spooky Festival: дропы Phantom Fisher и Grim Reaper; Fishing Festival: зубы и плавники акул, особенно Great White Shark Tooth.',
      ...methods.map(x => tx`${x.title}: ${x.coinsPerHour ? tx`около ${fmtCoins(x.coinsPerHour)} в час` : 'доход зависит от удачи'} (${x.sourceText})${x.ready || !x.missing?.length ? '' : tx`; не хватает: ${x.missing.join(', ')}`}.`),
    ];
    sections.push(methodsBlock(ctx, methods, moneyText, [
      { title: 'Лава Crimson Isle', icon: 'MAGMA_LORD_FRAGMENT', text: 'С Fishing 36 и 45: Thunder → Thunder Fragment, Lord Jawbus → Magma Lord Fragment и редкий Radioactive Vial. Двойной крючок (Titan Line, Double Hook Chance) удваивает дроп.' },
      { title: 'Trophy Fishing', icon: 'MAGMA_FISH', text: 'Трофеи разделывают у Odger на Magmafish.', value: filletValue || null },
      { title: 'События', icon: 'GREAT_WHITE_SHARK_TOOTH', text: 'Spooky Festival: дропы Phantom Fisher и Grim Reaper; Fishing Festival: зубы и плавники акул, особенно Great White Shark Tooth.' },
    ]));

    // Коллекции
    sections.push(collectionsBlock(ctx, COLLECTIONS, analyzeCollections, COLLECTIONS.map(([id, n]) => [{ text: n, item: id }, (c => (c?.seen ? fmtNum(c.amount) : '—'))(collTier(m, id))])));

    const tiers = f.trophyTiers || trophyTierCounts(f.trophyFish || {});
    const summary = tx`Fishing ${lvl}/${sk.maxLevel} · трофеи: видов ${tiers.species}/18, алмаз ${tiers.tiers.diamond.exact}/18 · удочка для лавы: ${bestLava ? name(bestLava.id) : 'нет'} · чаще ловишь: ${style === 'lava' ? 'лава' : style === 'water' ? 'вода' : 'вода и лава'}`;
    return {
      summary,
      status: lvl >= sk.maxLevel && tf.ranks[3].ready ? 'done' : lvl > 0 ? 'progress' : 'start',
      level: { label: 'Fishing', value: lvl, max: sk.maxLevel || 50 },
      next: steps.slice(0, 7),
      sections,
      // Для своего компонента страницы
      extra: { tierCounts: tiers, trophy: tf.fish.map(x => ({ key: x.key, name: x.name, rarity: x.rarity, tiers: x.tiers, how: x.how })), ranks: tf.ranks, rods: rods.map(r => r.id) },
    };
  },
};
