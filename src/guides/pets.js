// Питомцы по этапам для гайдов: лестница «дёшево → средне → эндгейм» по каждому занятию.
// Цена — живая с аукциона (ctx.price), шанс выпадения — у питомцев, которых только выбивают.
// Уже имеющихся питомцев учитываем: если у игрока есть питомец не хуже для той же цели, младший не советуем.
// Источники (сверено 28.11.2026): лор и рецепты Kat/Forge — NEU-REPO (items/*;N.json), способы получения и шансы —
// hypixel-skyblock.fandom.com (разделы Obtaining страниц «X Pet», Scatha, Worm, Bal).
import { tx } from '../../i18n/msg.js';
import { bestPet, cell } from './gathering-util.js';
import { fmtCoins } from '../advisor/lib/util.js';
import { sourcesFor } from '../catalog/modes.js';
import { checkCrafttext } from '../market/requirements.js';
import { nameOf } from './catalog-kit.js';
import { durText } from './forge-view.js';
import PET_FACTS from '../catalog/data/pet-facts.json' with { type: 'json' };

export const RARITY = ['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY', 'MYTHIC'];
export const RARITY_NAME = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary', 'Mythic'];
export const STAGES = { 1: 'Старт', 2: 'Средний', 3: 'Эндгейм' };
const EVENT = 'Событие';
export const AT_100 = 'Числа — на 100 уровне питомца.';

/**
 * Ступень лестницы.
 * type — id питомца, tier — какую редкость советуем (0–5): самую дешёвую, у которой уже есть перк ради этого занятия; stage — 1 старт / 2 средний / 3 эндгейм,
 * use — для чего (питомцы с одним use заменяют друг друга: старший закрывает младшего, на одном этапе — от слабого к сильному),
 * why — что даёт (числа — на 100 уровне), how — где взять, odds — шанс для выбиваемых (реалистичная оценка),
 * Редкость поднимает Kat (проверено по рецептам katgrade в NEU); kat: false — у Kat не поднять.
 * boss — только для этого слеера; cls — только для этих классов Dungeons.
 * at — остров, ради которого нужен питомец: пока он закрыт, план питомца не советует; xp — берут ради опыта этого скилла: на максимуме не нужен.
 * event — нужен только в событие или особом месте (не советуем шагом плана); onlyOwned — строку видно, только если питомец уже есть.
 * stageBy(ctx) / whyBy(ctx) — этап и «что даёт» по профилю (Ammonite — по уровню HotM).
 * coins — сколько монет просит NPC (для Ironman и др. без рынка вместо цены аукциона).
 * how/odds заменяет petWay() из справочника, если он знает цепочку; way: false — справочник по этому питомцу отстаёт, берём текст лестницы
 * (Megalodon: в NEU ещё дроп Epic/Legendary с Tiger Shark, а с 0.28 — Common 2,5% только с Great White Shark, вики Megalodon Pet).
 */
const hotmLevel = ctx => Number(ctx?.m?.mining?.hotm?.level || 0);
// Ammonite: Forge с HotM 4; с HotM 7 его Sea Creature Chance (5 + HotM) обгоняет всех рыболовных питомцев
function ammoniteStage(ctx) {
  const h = hotmLevel(ctx);
  return h >= 7 ? 3 : h >= 4 ? 2 : 1;
}
// Без рынка Ammonite только из Forge, а Forge его делает с HotM 4: до этого ступень не советуем
const ammoniteLock = ctx => ctx?.m?.mode?.market === false && hotmLevel(ctx) < 4;
function ammoniteWhy(ctx) {
  const h = hotmLevel(ctx);
  if (!h) return null;
  return tx`+${5 + h}% Sea Creature Chance на 100 уровне (у тебя HotM ${h}), ещё Double Hook Chance в Crystal Hollows`;
}

const pct = s => String(s.chanceText || `${+(s.chance * 100).toFixed(4)}%`).replace('.', ',');
const npcName = (cat, id) => String(cat.nodes?.[`npc:${id}`]?.title || id).replace(/\s*\(NPC\)$/, '');
const mobName = (cat, s) => s.mobName || cat.nodes?.[`mob:${s.by}`]?.name || s.by;

/**
 * Где взять питомца нужной редкости — по справочнику (с патча 0.28 почти все выбиваемые питомцы падают Common,
 * редкость поднимает Kat). Идём от нужной редкости вниз по шагам Kat до первой редкости, у которой есть свой способ
 * (дроп, NPC, крафт, Forge). → { how, odds, coins } или null, если справочник цепочку не знает (тогда текст лестницы).
 */
export function petWay(ctx, type, tier) {
  const cat = ctx?.catalog;
  if (!cat?.items) return null;
  const mode = (ctx.adv || ctx).mode?.id || ctx.m?.mode?.id || null;
  const srcOf = id => sourcesFor(id, cat, mode).sources;
  const kat = [];
  let id = `${type};${tier}`;
  for (let guard = 0; guard < 6; guard++) {
    const src = srcOf(id);
    const own = src.filter(s => ['drop', 'npc_shop', 'craft', 'forge'].includes(s.kind));
    if (own.length) {
      const t = Number(id.split(';')[1]);
      const rar = RARITY_NAME[t];
      const drops0 = own.filter(s => s.kind === 'drop' && s.chance != null);
      // мобы вики («Arachne Higher Tier») дублируют того же моба из NEU — берём их, только если NEU молчит
      const drops = drops0.some(s => !String(s.by).startsWith('WIKI_')) ? drops0.filter(s => !String(s.by).startsWith('WIKI_')) : drops0;
      const npc = own.find(s => s.kind === 'npc_shop');
      // крафт и Forge, а также NPC без шагов Kat лестница описывает сама точнее (коллекция, HotM, место) — их не трогаем
      if (!drops.length && !(npc && kat.length)) return null;
      let how, odds = null, coins = 0;
      if (drops.length) {
        const byMob = new Map(); // моб → [мин, макс] шанса
        for (const s of drops) { const n = mobName(cat, s); const r = byMob.get(n) || [s, s]; byMob.set(n, [r[0].chance <= s.chance ? r[0] : s, r[1].chance >= s.chance ? r[1] : s]); }
        const list = [...byMob].sort((a, b) => b[1][1].chance - a[1][1].chance).slice(0, 3);
        how = tx`дроп ${rar} с ${list.map(([n]) => n).join(', ')}`;
        odds = list.map(([n, [lo, hi]]) => tx`${lo.chance === hi.chance ? pct(hi) : `${pct(lo).replace('%', '')}–${pct(hi)}`} с ${n}`).join(', ');
      } else {
        coins = Number(npc.coins || 0);
        const extra = (npc.inputs || []).map(i => tx`${i.count > 1 ? `${i.count} ` : ''}${nameOf(cat, i.id)}`);
        how = tx`${rar} у ${npcName(cat, npc.by)}${coins ? tx` за ${fmtCoins(coins)}` : ''}${extra.length ? tx` + ${extra.join(', ')}` : ''}`;
      }
      if (kat.length) {
        const sum = { coins: 0, sec: 0, unknown: false, taming: 0, items: new Map() };
        for (const k of kat) {
          sum.coins += Number(k.coins || 0); sum.sec += Number(k.duration || 0); sum.unknown ||= !!k.coinsUnknown;
          sum.taming = Math.max(sum.taming, Number(String(k.reqNode || '').split(':')[2] || 0));
          for (const i of (k.inputs || []).slice(1)) sum.items.set(i.id, (sum.items.get(i.id) || 0) + Number(i.count || 1));
        }
        const parts = [sum.unknown || !sum.coins ? null : fmtCoins(sum.coins), ...[...sum.items].map(([iid, n]) => tx`${n} ${nameOf(cat, iid)}`), sum.sec ? tx`~${durText(sum.sec)}` : null,
          sum.taming ? tx`Taming ${sum.taming}` : null].filter(Boolean);
        how += tx`; до ${RARITY_NAME[tier]} — у Kat: ${parts.join(', ')}`;
        if (!sum.unknown) coins += sum.coins;
      }
      return { how, odds, coins };
    }
    const k = src.find(s => s.kind === 'kat');
    const prev = k?.inputs?.[0]?.id;
    if (!prev || !prev.startsWith(`${type};`)) return null;
    kat.unshift(k);
    id = prev;
  }
  return null;
}

/** Без рынка питомца делают сами: чего не хватает его рецепту (коллекции, HotM или Slayer из «Requires …» справочника) или null, если путь открыт или неизвестен */
function recipeLack(ctx, type, tier) {
  if (!ctx.catalog?.items || !ctx.collections) return null;
  const mode = (ctx.adv || ctx).mode?.id || null;
  const ways = Array.from({ length: tier + 1 }, (_, t) => sourcesFor(`${type};${t}`, ctx.catalog, mode).sources).flat().filter(s => s.kind !== 'kat')
    .map(s => (s.kind === 'craft' || s.kind === 'forge' ? checkCrafttext(s.req, ctx.m, ctx.collections).missing : []));
  return ways.length && ways.every(w => w.length) ? ways[0].join(', ') : null;
}

export const PET_LADDERS = {
  mining: [
    { type: 'SILVERFISH', tier: 4, stage: 1, xp: 'mining', use: 'опыт Mining', why: 'Mining Wisdom, скорость и немного Fortune: быстрее качает скилл', how: 'крафт после Cobblestone III (яйцо), редкость у Kat' },
    { type: 'MITHRIL_GOLEM', tier: 4, stage: 1, at: 'island:mining_3', use: 'Mithril и коммишены', why: 'больше Mithril Powder, скорость по Mithril, боевые статы на шахтах', how: 'крафт после Mithril III: 256 Mithril + Enchanted Egg; Mythic у Kat за Pure Mithril Gem' },
    { type: 'ARMADILLO', tier: 4, stage: 1, at: 'island:crystal_hollows', use: 'гемы в Crystal Hollows', why: 'сам прокладывает туннель в Crystal Hollows, раз в несколько секунд гем падает вдвое', how: 'вылупляется из Prehistoric Egg: Legendary после 100 000 шагов' },
    { type: 'MOLE', tier: 4, stage: 2, at: 'island:crystal_hollows', use: 'Crystal Nucleus', why: 'шанс на лишний предмет с Crystal Nucleus, больше находок в Mines of Divan', how: 'Forge: Claw Fossil + 300 тыс., 3 дня, нужен HotM 4' },
    { type: 'BAL', tier: 4, stage: 2, at: 'island:crystal_hollows', use: 'гемы в Magma Fields', why: 'Pristine в Magma Fields и Mining Fortune, убийства мобов снижают жару', how: 'Common-питомец с босса Bal в Khazad-dûm (Crystal Hollows), дальше у Kat; Epic → Legendary за 256 Yoggie и 500 000 монет, 7 дней', odds: 'Common Bal Pet — 0,015% за удар по Bal, редкость поднимает Kat' },
    { type: 'GOBLIN', tier: 4, stage: 2, use: 'руды', why: 'Ore Fortune и скорость по рудам, Mining Spread в Mines of Divan', how: 'Forge: Flawless Amber + Ugly Fossil, 7 дней (после сдачи Ugly Fossil Dr. Stone), HotM 7' },
    { type: 'SNAIL', tier: 4, stage: 2, use: 'блоки', why: 'Mining Spread по блокам и Block Fortune за Speed выше 100', how: 'крафт после Red Sand III: Super Enchanted Egg, редкость у Kat' },
    { type: 'GLACITE_GOLEM', tier: 4, stage: 2, at: 'island:mineshaft', use: 'Glacite и Mineshafts', why: 'больше Glacite Powder, Fortune и Pristine в Glacite Mineshafts', how: 'крафт после Glacite IV, Legendary у Kat за Glacite Amalgamation' },
    { type: 'MAMMOTH', tier: 4, stage: 2, at: 'island:mineshaft', use: 'Frozen Corpse', why: 'лишний Glacite Powder с каждого Frozen Corpse, статы в Mineshaft', how: 'Forge: Flawless Onyx + Tusk Fossil, 7 дней (после сдачи Tusk Fossil Dr. Stone), нужен HotM 7' },
    { type: 'SCATHA', tier: 4, stage: 3, at: 'island:crystal_hollows', use: 'гемы в Crystal Hollows', why: 'Gemstone Fortune на бурах и больше Gemstone Powder', how: 'только дроп со Scatha в туннелях Crystal Hollows (с 8.12.2026 всегда Common); до Legendary у Kat: 60 Gemstone Mixture и 900 тыс., около 8 суток',
      odds: 'Scatha — 1 из ~3000 блоков туннеля; питомец падает только Common, с шансом 0,75% (1 из ~133 Scatha)' },
  ],
  farming: [
    { type: 'BEE', tier: 4, stage: 1, use: 'Fortune по культурам', why: 'по 60 Farming, Foraging и Mining Fortune: слабее Mooshroom Cow, зато один на три занятия', how: 'Bea в Hub, редкость у Kat' },
    { type: 'ELEPHANT', tier: 4, stage: 1, onlyOwned: true, use: 'Fortune по культурам', why: '+150 Farming Fortune, но без грибов: урожая больше, а монет меньше, чем с Mooshroom Cow', how: 'Oringo (Traveling Zoo)' },
    { type: 'MOOSHROOM_COW', tier: 3, stage: 1, use: 'Fortune по культурам', why: '+100 Farming Fortune, немного за Strength и гриб с каждой культуры: больше всего монет с фермы (Epic хватает)', how: 'крафт после Mycelium III: Super Enchanted Egg, редкость у Kat' },
    { type: 'RABBIT', tier: 3, stage: 1, xp: 'farming', use: 'опыт Farming', why: '+30 Farming Wisdom: быстрее растёт скилл (Epic хватает, Legendary ускоряет только фермерских миньонов)', how: 'крафт после Raw Rabbit III, редкость у Kat' },
    { type: 'HEDGEHOG', kat: false, tier: 4, stage: 2, at: 'island:garden', use: 'Pests', why: 'вдвое больше урона по Pests, +100 Farming Fortune и +35 Overbloom на добычу с них', how: 'Pesthunter Phillip на Garden за Pests' },
    { type: 'SLUG', tier: 3, stage: 2, at: 'island:garden', use: 'больше Pests', why: '+40 Bonus Pest Chance и +100 Farming Fortune на участке под Sprayonator (Epic хватает)', how: 'дроп с Pest Slug (с 8.12.2026 всегда Common), редкость — у Kat за Compost и Compost Bundle', odds: '2% за убитого Slug' },
    { type: 'ORCHID_MANTIS', tier: 4, stage: 2, use: 'Overbloom', why: 'Overbloom, Farming Fortune за Speed выше 100, больше опыта инструментов', how: 'крафт: 8 Floral Gelatin + Enchanted Egg; Floral Gelatin редко падает с Wild Rose на Harvest Feast, редкость у Kat за неё же' },
    { type: 'MOSQUITO', tier: 4, stage: 2, use: 'больше Pests', why: '+50 Bonus Pest Chance, Pest Vinyls в полтора раза сильнее; ещё Sugar Cane Fortune за посетителей Garden', how: 'крафт на Spider Slayer VII: Digested Mosquito, Tarantula Silk, Super Enchanted Egg' },
    { type: 'PIG', tier: 4, stage: 2, event: true, use: 'Potato', why: 'Potato Fortune, сильнее в Year of the Pig', how: 'Pig Shop в Year of the Pig: Shiny Shard + Enchanted Raw Porkchop' },
    { type: 'ROSE_DRAGON', tier: 4, stage: 3, use: 'Fortune по культурам', why: 'Farming Fortune за уровень Farming и каждую веху культур, Overbloom, больше Brass', coins: 500e6, how: 'яйцо у Ludleth: 500 млн + редкие культуры (Condensed Helianthus и др.)' },
  ],
  foraging: [
    { type: 'OCELOT', tier: 3, stage: 1, xp: 'foraging', use: 'опыт Foraging', why: 'Foraging Wisdom (Epic хватает) и ускорение миньонов-лесорубов', how: 'крафт после Jungle Log III: 256 Jungle Log + Enchanted Egg' },
    { type: 'MONKEY', tier: 3, stage: 1, use: 'Foraging Fortune', why: '+60 Foraging Fortune везде, скорость в The Park (Epic хватает: Legendary добавляет только Sweep в The Park)', coins: 1e6, how: 'Oringo (Traveling Zoo): 1 млн и 128 Enchanted Jungle Log за Epic' },
    { type: 'FROG', tier: 4, stage: 1, use: 'Foraging Fortune', why: 'Foraging Fortune после каждого прыжка, Sweep, шанс водных осколков', how: 'Agatha (Moonglade Marsh) за 20 Agatha\'s Coupon, редкость у Kat за Frog Treat' },
    { type: 'SLOTH', tier: 4, stage: 2, use: 'Foraging Fortune', why: 'лучший для Galatea: Sweep и Foraging Fortune, раз в 60 с удар сильнее, больше очков в Starlyn Contests', how: 'Miria (Torrhus Canyon) за 20 Miria\'s Coupon, редкость у Kat за Sloth Claw' },
    { type: 'JADE_DRAGON', tier: 4, stage: 3, use: 'Foraging Fortune', why: 'сила и скорость топорам, Fortune и Sweep за каждую цифру коллекции Mangrove', coins: 500e6, how: 'яйцо у дракона под Murkwater Depths: 500 млн + Shiniest + Figstone и Mangcore' },
  ],
  fishing: [
    // Sea Creature Chance: 5% на 100 уровне + 1% за уровень HotM (вики «Ammonite Pet»): при HotM 10 это 15%, больше всех рыболовных питомцев
    { type: 'AMMONITE', tier: 4, stage: 1, stageBy: ammoniteStage, whyBy: ammoniteWhy, lockBy: ammoniteLock, use: 'Sea Creature Chance', why: 'Sea Creature Chance за уровни HotM, Fishing Speed за уровни Mining и Fishing', how: 'Forge: Helix Fossil + 300 тыс., 3 дня, нужен HotM 4' },
    // 2,5% своих + 4% Echolocation (в Hub — 8%): вики Changelog/2026/December 8 (0.28) и NEU; на странице Dolphin Pet — 5%
    { type: 'DOLPHIN', tier: 4, stage: 1, use: 'Sea Creature Chance', why: '+6,5% Sea Creature Chance (в Hub 10,5%) и +20 Fishing Speed', how: 'Angler Marvin в Hub, редкость — у Kat за Dolphin Charm' },
    { type: 'SQUID', tier: 4, stage: 2, xp: 'fishing', use: 'опыт Fishing', why: 'Fishing Wisdom: быстрее растёт скилл', how: 'дроп с Inkling (с 8.12.2026 всегда Common), редкость — у Kat за Enchanted Ink Sac', odds: '0,5% за Inkling' },
    { type: 'HERMIT_CRAB', tier: 3, stage: 2, use: 'сокровища и Hotspot', why: '+40 Fishing Speed на 30 с после сокровища, находки на 10% чаще GREAT и OUTSTANDING (Epic хватает)', how: 'Junker Joel за 32 Rusty Coin, редкость у Kat' },
    { type: 'FLYING_FISH', tier: 4, stage: 2, use: 'Fishing Speed и урон', why: '+80 Fishing Speed, у воды +100 Strength и Defense, на 20% сильнее Diver и Abyssal Armor (Sea Creature Chance не даёт)', how: 'дроп с The Loch Emperor (с 8.12.2026 всегда Common), редкость — у Kat за Enchanted Raw Cod', odds: '5% за Loch Emperor' },
    { type: 'PENGUIN', tier: 4, stage: 2, at: 'island:mineshaft', use: 'Glacite Tunnels', why: 'Fishing Speed в Glacite Tunnels, каждый улов снижает холод', how: 'Forge: Flawless Aquamarine + Webbed Fossil, 7 дней (после сдачи Webbed Fossil Dr. Stone)' },
    { type: 'HERMIT_CRAB', tier: 5, stage: 3, use: 'сокровища и Hotspot', why: '+40 Fishing Speed на 30 с после сокровища, лучшие находки на 10% чаще, существа Hotspot — на 20%', how: 'Legendary → Mythic у Kat: Scuttler Shell + 1 млн', odds: 'Scuttler Shell — 0,33% с Fiery Scuttler' },
    { type: 'FLYING_FISH', tier: 5, stage: 3, use: 'Fishing Speed и урон', why: '+80 Fishing Speed, у воды и лавы +100 Strength и Defense, на 20% сильнее Diver, Abyssal и Magma Lord Armor', how: 'Legendary → Mythic у Kat: Radioactive Vial + 1 млн' },
    { type: 'MEGALODON', tier: 4, stage: 2, event: true, use: 'Fishing Festival', why: 'статы вдвое и больше акул во время Fishing Festival', way: false, how: 'дроп Common с Great White Shark (Fishing Festival), редкость — у Kat за зубы акул: 8 Great White Shark Tooth на Legendary', odds: '2,5% за Great White Shark' },
    { type: 'BABY_YETI', tier: 4, stage: 2, event: true, use: 'Jerry\'s Workshop', why: 'боевые и рыболовные статы на Jerry\'s Workshop, Magic Find по зимним существам', how: 'дроп с Yeti (рыбалка на Jerry\'s Workshop)' },
    { type: 'REINDEER', kat: false, tier: 4, stage: 1, event: true, use: 'Jerry\'s Workshop', why: 'Fishing Speed и Treasure Chance на Jerry\'s Workshop, двойной опыт питомца', how: 'Einary в Einary\'s Emporium (Jerry\'s Workshop)' },
    { type: 'BAT', tier: 4, stage: 2, event: true, use: 'Spooky Festival', why: 'чаще Spooky-существа и Green Candy во время Spooky Festival', how: 'крафт после Mushroom III: 256 Mushroom + Enchanted Egg' },
    { type: 'SEAL', tier: 4, stage: 2, event: true, use: 'сокровища', why: 'Fishing Speed, SCC и Treasure Chance, сильнее в Year of the Seal', how: 'Lukas the Aquarist в Year of the Seal' },
  ],
  trophy: [
    { type: 'SPINOSAURUS', tier: 4, stage: 2, at: 'island:crimson_isle', use: 'золото и алмаз', why: 'Trophy Chance, чаще золотые и алмазные Trophy Fish', how: 'Forge: Flawless Aquamarine + Spine Fossil, 7 дней (после сдачи Spine Fossil Dr. Stone)' },
    { type: 'SLUG', tier: 4, stage: 1, at: 'island:crimson_isle', use: 'Slugfish', why: 'на 100 уровне Slugfish клюёт через 10 секунд, а не через 20 (перк только у Legendary)', how: 'дроп с Pest Slug на Garden (с 8.12.2026 всегда Common), редкость — у Kat', odds: '2% за убитого Slug' },
    { type: 'KUUDRA', kat: false, tier: 4, stage: 2, onlyOwned: true, use: 'Crimson Isle', why: 'Trophy Chance и Mining Fortune на Crimson Isle, больше Crimson Essence', how: 'коллекция Kuudra, редкость — за Kuudra Chunks' },
  ],
  slayers: [
    { type: 'TIGER', tier: 3, stage: 1, cls: ['melee', 'archer'], use: 'урон по боссам', why: 'Crit Damage и Ferocity, удары в ближнем бою режут лечение цели на 55%', how: 'Oringo (Traveling Zoo) за Enchanted Raw Chicken' },
    { type: 'TIGER', tier: 4, stage: 2, cls: ['melee', 'archer'], use: 'урон по боссам', why: 'Crit Damage и Ferocity, удары режут лечение цели на 55%, урон вдвое больше, если в 15 блоках от неё нет других мобов', coins: 15e6, how: 'Epic → Legendary у Kat: около 15 млн + 1024 Enchanted Raw Chicken' },
    { type: 'TYRANNOSAURUS', tier: 4, stage: 2, cls: ['melee'], use: 'урон по боссам', why: 'вдвое больше урона по врагам не дальше 1,5 блока, статы от предмета питомца тоже вдвое', how: 'Forge: Flawless Onyx + Footprint Fossil, 7 дней (после сдачи Footprint Fossil Dr. Stone)' },
    { type: 'SHEEP', tier: 4, stage: 1, cls: ['mage'], use: 'урон по боссам', why: '+20% Ability Damage, способности на 20% дешевле по мане', how: 'крафт после Raw Mutton III: 256 Mutton + Enchanted Egg, редкость у Kat' },
    { type: 'CROW', tier: 4, stage: 2, cls: ['mage'], use: 'урон по боссам', why: '+20% Ability Damage, кулдаун способностей оружия на 15% короче, 15% шанс не тратить ману', how: 'крафт после Moonflower III: Enchanted Moonflower + Enchanted Egg, редкость у Kat' },
    { type: 'ENDER_DRAGON', tier: 4, stage: 3, cls: ['melee', 'archer'], use: 'урон по боссам', why: 'все боевые статы +10%, Strength, Crit Chance и Crit Damage', how: 'дроп с Ender Dragon (нужно 450 очков урона, Summoning Eye повышают шанс)' },
    { type: 'GOLDEN_DRAGON', tier: 4, stage: 3, cls: ['melee', 'archer', 'mage'], use: 'урон по боссам', why: 'на 200 уровне +0,25% урона за каждый млн монет в банке (до +250%), действует и на магию; ещё Strength за коллекцию Gold и Magic Find', coins: 500e6, how: 'яйцо в Dragon\'s Lair (Crystal Hollows): 500 млн + 50 Enchanted Gold Block + 5 Perfect гемов' },
    { type: 'TARANTULA', boss: 'spider', tier: 4, stage: 1, use: 'Tarantula Broodfather', why: 'Broodfather меньше режет Vitality, +50 Combat Wisdom против пауков', how: 'дроп с Arachne (с 8.12.2026 всегда Common), редкость — у Kat за Dark Queen\'s Soul', odds: '2,5–5% с Arachne' },
    { type: 'ENDERMAN', boss: 'enderman', tier: 3, stage: 1, use: 'Voidgloom Seraph', why: 'до 30% меньше урона от Ender-мобов, Crit Damage, после телепорта +50 к урону оружия (Epic хватает: Legendary добавляет только шанс особых Zealot)', how: 'дроп с Enderman в The End (с 8.12.2026 всегда Common), редкость — у Kat' },
    { type: 'GHOUL', boss: 'zombie', tier: 3, stage: 1, xp: 'combat', use: 'Revenant Horror', why: '+50 Combat Wisdom против зомби, Health, Ferocity и Vitality (Epic хватает: Legendary усиливает только призванных мобов)', how: 'дроп с Crypt Ghoul и Golden Ghoul (с 8.12.2026 всегда Common), редкость — у Kat за Golden Powder', odds: '0,025% с Crypt Ghoul, 0,1% с Golden Ghoul' },
    { type: 'DROPLET_WISP', boss: 'blaze', kat: false, tier: 1, stage: 1, use: 'Inferno Demonlord', why: 'лечение у огненных столбов, защита от Blaze и демонов, +30 Combat Wisdom против Blaze', how: 'крафт на Blaze Slayer 1: 8 Derelict Ashe + Omega Enchanted Egg' },
    { type: 'FROST_WISP', boss: 'blaze', kat: false, tier: 2, stage: 2, use: 'Inferno Demonlord', why: 'лечит у огненных столбов на 25% Health (Droplet Wisp — на 15%), защита от Blaze и демонов, True Defense', how: 'Droplet Wisp + Wisp Upgrade Stone (Rare), нужен Blaze Slayer 3; у Kat не улучшается' },
    { type: 'GLACIAL_WISP', boss: 'blaze', kat: false, tier: 3, stage: 2, use: 'Inferno Demonlord', why: 'лечит у огненных столбов на 40% Health (Frost Wisp — на 25%), защита от Blaze и демонов, True Defense', how: 'Frost Wisp + Wisp Upgrade Stone (Epic), нужен Blaze Slayer 5; у Kat не улучшается' },
    { type: 'SUBZERO_WISP', boss: 'blaze', kat: false, tier: 4, stage: 3, use: 'Inferno Demonlord', why: 'лечит у огненных столбов на 50% Health, защита от Blaze и демонов, True Defense, мана восстанавливается на 40% быстрее', how: 'Glacial Wisp + Wisp Upgrade Stone (Legendary), нужен Blaze Slayer 7; у Kat не улучшается' },
  ],
  dungeons: [
    { type: 'TIGER', tier: 3, stage: 1, cls: ['berserk', 'archer'], use: 'Berserk и Archer', why: 'Strength, Crit Damage и Ferocity', how: 'Oringo (Traveling Zoo) за Enchanted Raw Chicken' },
    { type: 'ENDER_DRAGON', tier: 4, stage: 3, cls: ['berserk', 'archer'], use: 'Berserk и Archer', why: 'все боевые статы +%', how: 'дроп с Ender Dragon' },
    { type: 'GOLDEN_DRAGON', tier: 4, stage: 3, cls: ['berserk', 'archer'], use: 'Berserk и Archer', why: 'Strength за Gold и Magic Find, урон за монеты в банке', coins: 500e6, how: 'яйцо в Dragon\'s Lair: 500 млн + Perfect гемы' },
    { type: 'SKELETON', tier: 4, stage: 2, cls: ['archer'], use: 'Archer', why: 'урон стрел, вдвое в данжах, Strength за попадания', how: 'крафт после Bone III: 256 Bone + Enchanted Egg, редкость у Kat' },
    { type: 'SHEEP', tier: 4, stage: 1, cls: ['mage'], use: 'Mage', why: 'способности дешевле по мане, больше маны в данжах', how: 'крафт после Raw Mutton III: 256 Mutton + Enchanted Egg, редкость у Kat' },
    { type: 'CROW', tier: 4, stage: 2, cls: ['mage'], use: 'Mage', why: 'короче кулдаун способностей оружия, шанс не тратить ману', how: 'крафт после Moonflower III: Enchanted Moonflower + Enchanted Egg, редкость у Kat' },
    { type: 'JELLYFISH', tier: 4, stage: 2, cls: ['healer'], use: 'Healer', why: 'сильнее Dungeon Potions, Wish перезаряжается быстрее от лечения', how: 'Dark Auction' },
    { type: 'TURTLE', tier: 4, stage: 2, cls: ['tank'], use: 'Tank', why: 'Defense себе и группе, нет отбрасывания', how: 'Dark Auction' },
    { type: 'ANKYLOSAURUS', tier: 4, stage: 2, cls: ['tank'], use: 'Tank', why: 'часть Defense переходит в Strength, сильнее Last Stand и Lifeline', how: 'Forge: Flawless Opal + Clubbed Fossil, 7 дней' },
    { type: 'SPIRIT', tier: 4, stage: 1, use: 'все классы', why: 'помогает, пока ты призрак, меньше штраф за первую смерть', how: 'сундуки Catacombs: Epic с Floor IV за 1 млн, Legendary из Emerald и Obsidian за 5 млн', odds: 'около 1% за сундук' },
  ],
  // Открытый мир по ролям (cls — роль гайда Combat). Вики: Tutorial:Berserk / Archer / Right-Click Mage / Tank Guide
  combat: [
    { type: 'TIGER', tier: 3, stage: 1, cls: ['melee'], use: 'ближний бой', why: 'Strength, Crit Damage и Ferocity', how: 'Oringo (Traveling Zoo) за Enchanted Raw Chicken' },
    { type: 'LION', tier: 4, stage: 2, cls: ['melee'], use: 'ближний бой', why: 'Damage и Strength, сильнее First Strike, Triple-Strike и Combo', how: 'Oringo (Traveling Zoo)' },
    { type: 'SKELETON', tier: 4, stage: 1, cls: ['archer'], use: 'лук', why: 'Crit Chance и Crit Damage, урон стрел, Strength за попадания', how: 'крафт после Bone III: 256 Bone + Enchanted Egg, редкость у Kat' },
    { type: 'SHEEP', tier: 4, stage: 1, cls: ['mage'], use: 'магия', why: 'способности дешевле по мане', how: 'крафт после Raw Mutton III: 256 Mutton + Enchanted Egg, редкость у Kat' },
    { type: 'CROW', tier: 4, stage: 2, cls: ['mage'], use: 'магия', why: 'короче кулдаун способностей оружия, шанс не тратить ману', how: 'крафт после Moonflower III: Enchanted Moonflower + Enchanted Egg, редкость у Kat' },
    { type: 'ENDER_DRAGON', tier: 4, stage: 3, cls: ['melee', 'archer'], use: 'ближний бой и лук', why: 'все боевые статы +10%, Strength, Crit Chance и Crit Damage', how: 'дроп с Ender Dragon (нужно 450 очков урона, Summoning Eye повышают шанс)' },
    { type: 'GOLDEN_DRAGON', tier: 4, stage: 3, cls: ['melee', 'archer', 'mage'], use: 'урон любой роли', why: 'на 200 уровне +0,25% урона за каждый млн монет в банке (до +250%), действует и на магию; ещё Strength за коллекцию Gold и Magic Find', coins: 500e6, how: 'яйцо в Dragon\'s Lair (Crystal Hollows): 500 млн + 50 Enchanted Gold Block + 5 Perfect гемов' },
    { type: 'BLUE_WHALE', tier: 4, stage: 1, cls: ['tank'], use: 'живучесть', why: '+200 Health и ещё +20% ко всему Health, Defense за каждые 20 Health', how: 'Oringo (Traveling Zoo)' },
    { type: 'TURTLE', tier: 4, stage: 2, cls: ['tank'], use: 'живучесть', why: 'Defense себе и игрокам рядом, нет отбрасывания', how: 'Dark Auction' },
    { type: 'ANKYLOSAURUS', tier: 4, stage: 3, cls: ['tank'], use: 'живучесть', why: 'половина Defense переходит в Strength', how: 'Forge: Flawless Opal + Clubbed Fossil, 7 дней' },
  ],
  crimson: [
    { type: 'BLAZE', tier: 4, stage: 1, at: 'island:crimson_isle', use: 'Crimson Isle', why: 'боевые статы на Crimson Isle, сильнее Blaze Armor, Hot Potato Book вдвое', how: 'крафт после Blaze Rod VI: Enchanted Blaze Powder + Super Enchanted Egg' },
    { type: 'KUUDRA', kat: false, tier: 4, stage: 2, at: 'island:crimson_isle', use: 'Kuudra', why: 'больше Crimson Essence, чаще Vanquisher, Fortune и Trophy Chance на Crimson Isle', how: 'коллекция Kuudra (после Kuudra I), редкость — за Kuudra Chunks' },
  ],
};

// Где младших питомцев перестаём советовать, как только есть хоть один средний (одна общая цель — добыча).
// В боевых лестницах цели разные (класс, конкретный босс), там стартовый питомец для своей цели нужен всегда.
const ACROSS = new Set(['mining', 'farming', 'foraging', 'fishing']);

const tierName = t => RARITY_NAME[t] || '';
export const petLabel = (ctx, type) => String(ctx.name(tx`${type};4`) || type).replace(/^\[Lvl \{LVL\}\] /, '');

/** Цель, в которой питомцы заменяют друг друга: в бою — роль или класс (cls), если они известны, иначе «для чего» */
const petGoalOf = (r, cls) => (r.cls && cls ? cls : r.use);

/**
 * Следующий питомец лестницы. Цели идут по порядку строк, из питомцев одной цели нужен один — самый сильный из тех, что по силам: с рынком — на кого
 * уйдёт не больше трети денег (кому по карману Glacial Wisp, тому не нужен Droplet Wisp), в плане — кого можно добыть (can). Гайд без рынка этого
 * не проверяет и называет младшего.
 * @param {ReturnType<typeof petLadder>} L разбор лестницы
 * @param {((r: object) => boolean)|null} [can] по силам ли питомец сейчас (advisor/lib/key-pets.js nextPets)
 */
export function nextPet(L, can = null) {
  const [goal] = Map.groupBy(L.rows.filter(r => r.open && r.fits && (!can || can(r))), r => petGoalOf(r, L.cls)).values();
  return goal?.reduce((a, b) => ((L.market || can) && b.stage >= a.stage ? b : a)) || null;
}

/**
 * Разбирает лестницу для игрока: что есть, что уже не нужно, что следующее и по карману ли.
 * @param {{ cls?: string, boss?: string, closed?: (place: string) => boolean }} [opts] closed — закрыт ли игроку остров, ради которого нужен питомец (at)
 * @returns {{ rows: object[], next: object|null, best: object|null }}
 */
export function petLadder(ctx, key, opts = {}) {
  // В гайдах режим профиля, деньги и «есть ли рынок» лежат в ctx.adv (ctx.market там — цены The Forge, не флаг)
  const src = ctx.adv || ctx;
  const market = src.market !== false;
  const bingo = src.mode?.id === 'bingo';
  const liquid = Number(src.liquid || 0);
  // Bingo живёт недолго: эндгейм не советуем; onlyOwned показываем только владельцу
  const ladder = (PET_LADDERS[key] || []).filter(r => !(bingo && r.stage === 3) && (!r.onlyOwned || bestPet(ctx, r.type))
    && (!r.boss || r.boss === opts.boss) && (!r.cls || !opts.cls || r.cls.includes(opts.cls)));
  const rows = ladder.map((r0, i) => {
    const r1 = r0.stageBy || r0.whyBy ? { ...r0, stage: r0.stageBy?.(ctx) ?? r0.stage, why: r0.whyBy?.(ctx) || r0.why } : r0;
    // «Где взять» и шанс — из справочника, текст лестницы — только если справочник цепочку не знает
    const way = r1.way === false ? null : petWay(ctx, r1.type, r1.tier);
    const r = way ? { ...r1, how: way.how, odds: way.odds, coins: r1.coins ?? (way.coins || undefined) } : r1;
    const own = bestPet(ctx, r.type);
    const ownTier = own ? RARITY.indexOf(own.tier) : -1;
    const price = market ? ctx.price(tx`${r.type};${r.tier}`) : 0;
    return { ...r, i, own, ownTier, price, has: ownTier >= r.tier };
  });
  // Этап мог смениться по профилю (stageBy): держим таблицу по порядку этапов, питомцы событий — в конце
  if (ladder.some(r => r.stageBy)) rows.sort((a, b) => Number(!!a.event) - Number(!!b.event) || a.stage - b.stage || a.i - b.i);
  // Ступень «закрыта», если для той же цели уже есть питомец сильнее: этапом выше или ниже по списку на том же этапе (или тот же питомец старшей редкости)
  rows.forEach((r, at) => {
    const better = rows.find((o, i) => o !== r && o.has && petGoalOf(o, opts.cls) === petGoalOf(r, opts.cls) && (o.stage > r.stage || (o.stage === r.stage && i > at) || (o.type === r.type && o.tier > r.tier)));
    r.covered = !r.has && better ? better : null;
    r.main = r.has && !better; // самый сильный из своих для этой цели
  });
  // Кто уже дошёл до средних питомцев, тому стартовые (и их редкость) не советуем: польза мала
  const top = ACROSS.has(key) ? Math.max(0, ...rows.filter(r => r.has && !r.event).map(r => r.stage)) : 0;
  for (const r of rows) if (!r.has && !r.covered && !r.event && top >= 2 && r.stage === 1) r.late = true;
  const cost = r => (market ? r.price : r.coins || 0);
  for (const r of rows) {
    const skill = ctx.m?.skills?.[r.xp], slayer = PET_FACTS.wiki[r.type]?.slayer;
    r.maxed = !!skill?.maxLevel && skill.level >= skill.maxLevel;
    // у Wisp Pet без нужного уровня Slayer перки не работают, даже если питомца купить (справочник, pet-facts.json)
    r.need = slayer?.perks && !(ctx.m?.slayers?.[slayer.boss]?.level >= slayer.level) ? tx`Blaze Slayer ${slayer.level}` : market || r.has ? null : recipeLack(ctx, r.type, r.tier);
    r.fits = !cost(r) || cost(r) <= liquid * 0.3;
    r.open = !r.has && !r.covered && !r.late && !r.maxed && !r.need && !r.event && !r.onlyOwned && !r.lockBy?.(ctx) && !(r.at && opts.closed?.(r.at));
  }
  const best = rows.filter(r => r.has).sort((a, b) => b.stage - a.stage || b.tier - a.tier)[0] || null;
  const L = { rows, best, market, liquid, cls: opts.cls };
  return { ...L, next: nextPet(L) };
}

/** Питомец есть, но редкостью ниже нужной: что с ним делать */
export const petRaise = r => tx`есть ${tierName(r.ownTier)}${r.kat === false ? tx`, нужен ${tierName(r.tier)}` : tx` → ${tierName(r.tier)} у Kat`}`;

function statusCell(r, next, market, liquid) {
  if (r.has) return cell(tx`есть: ${tierName(r.ownTier)}${r.own.level ? tx`, ур. ${r.own.level}` : ''}`, { tone: 'good' });
  if (r.covered) return cell(tx`не нужен: есть ${r.covered.label}`, { tone: 'muted' });
  if (r.maxed) return cell('не нужен: скилл на максимуме', { tone: 'muted' });
  if (r.need) return cell(tx`рано: сначала ${r.need}`, { tone: 'muted' });
  if (r.late) return cell(r.own ? tx`есть ${tierName(r.ownTier)}, хватит` : 'не нужен на твоём этапе', { tone: 'muted' });
  if (r.own) return cell(petRaise(r), { tone: r === next ? 'warn' : 'muted' });
  if (r === next) return cell('следующий', { tone: 'warn' });
  if (market && r.price && r.price > liquid) return cell('дорого: копить', { tone: 'bad' });
  return cell('нет', { tone: 'muted' });
}

/** Секция гайда «Питомцы по этапам» (таблица). */
export function petLadderSection(ctx, key, opts = {}) {
  const L = petLadder(ctx, key, opts);
  for (const r of L.rows) r.label = petLabel(ctx, r.type);
  const where = r => {
    const parts = [r.how];
    if (r.odds) parts.push(tx`Шанс: ${r.odds}`);
    if (L.market && r.price) parts.push(tx`На аукционе от ${fmtCoins(r.price)}`);
    return parts.join('. ').replace(/\.?$/, '.');
  };
  const note = [
    'Питомец одной цели заменяет другого: если есть питомец старше, младшего покупать не нужно.',
    AT_100,
    L.market ? 'Цены — самый дешёвый лот на аукционе (обычно 1 уровень).' : 'Без рынка: только то, что можно скрафтить, выбить или купить у NPC.',
  ];
  return {
    kind: 'table', title: opts.title || 'Питомцы по этапам', news: 'pets',
    note: note.join(' '),
    link: { href: '#/guides/taming', text: 'Как быстро прокачать питомца и какой предмет ему дать →' },
    columns: ['Этап', 'Питомец', 'Для чего', 'Что даёт', 'Где взять', 'У тебя'],
    rows: L.rows.map(r => [
      r.event ? EVENT : STAGES[r.stage],
      cell(tx`${r.label} (${tierName(r.tier)})`, { item: tx`${r.type};${r.tier}` }),
      r.use,
      r.why,
      where(r),
      statusCell(r, L.next, L.market, L.liquid),
    ]),
    current: L.next ? L.rows.indexOf(L.next) : undefined,
    // Для карточек: питомцы по назначению («для чего»), внутри — по этапам
    groups: [...new Set(L.rows.map(r => r.use))].map(use => ({
      use,
      event: L.rows.filter(r => r.use === use).every(r => r.event),
      items: L.rows.filter(r => r.use === use).map(r => ({
        id: tx`${r.type};${r.tier}`, name: r.label, tier: tierName(r.tier), stage: r.event ? EVENT : STAGES[r.stage],
        why: r.why, how: r.how, odds: r.odds || null, price: L.market ? r.price || null : null,
        status: statusCell(r, L.next, L.market, L.liquid), next: r === L.next,
      })),
    })),
  };
}

/** «Что даёт» питомец — предложением для шага; level — напомнить, что числа лестниц стоят на 100 уровне (в списке это одна строка на всех) */
export const petGives = (r, level = true) => tx`${r.why[0].toUpperCase() + r.why.slice(1)}.${level && /\d/.test(r.why) && !/уровн/.test(r.why) ? tx` ${AT_100}` : ''}`;

/** Шаг «Что делать» про следующего питомца (или null, если всё нужное есть). */
export function petNextStep(ctx, key, priority = 30, opts = {}) {
  const L = petLadder(ctx, key, opts);
  const r = L.next;
  if (!r) return null;
  const name = petLabel(ctx, r.type);
  const upgrade = r.own && r.ownTier < r.tier && r.kat !== false;
  const cost = L.market && r.price ? tx` На аукционе от ${fmtCoins(r.price)}`.replace(/\.?$/, '.') : '';
  return {
    title: upgrade ? tx`Подними ${name} до ${tierName(r.tier)}` : tx`Питомец ${name}${r.own ? tx` ${tierName(r.tier)}` : ''}: ${r.use}`,
    why: tx`${petGives(r)} Где взять: ${r.how}.${r.odds ? tx` Шанс: ${r.odds}.` : ''}${cost}`,
    priority, item: tx`${r.type};${r.tier}`,
  };
}
