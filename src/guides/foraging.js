// Гайд по Foraging: Galatea, Heart of the Forest, Tree Gifts, топоры и их улучшения, Fortune и Sweep,
// осколки Hunting, Agatha и Starlyn Contests, заработок по живым ценам и путь скилла.
// Данные (NEU-REPO, патч 0.27.x) — в foraging-data.js.
import { treePerks } from '../advisor/lib/hotm.js';
import { getItemRu } from '../items-ru/index.js';
import { petLadderSection } from './pets.js';
import { equipSection, equipNextStep } from './equipment.js';
import { fmt, short, hasItem, bestPet, ladderPos, howText, constants, cell, topNext, lc } from './gathering-util.js';
import { noMarket } from './catalog-kit.js';
import { petsView, stepsView } from './slayer-view.js';
import { FORAGING_CAP, TREES, forState, forStatsView, treesView, sourcesView, axesView, armorView, shardsView, contestsView, shopView, giftsView, giftDropsView, levelsView, forStages, logMoneyView } from './foraging-view.js';
import { AXES, SIDE_AXES, ARMOR, EQUIP, PETS, BOOSTS, SHARDS, AGATHA_SHOP, MIRIA_SHOP, GIFT_DROPS, SKILL_GATES, LOGS } from './foraging-data.js';
import { tx } from '../../i18n/msg.js';

// Интерактивное дерево HotF делает общий модуль деревьев (server/guides/trees). Пока его нет в ветке —
// показываем запасную таблицу перков.
const trees = await import('./trees/index.js').catch(() => null);

const HOTF_FALLBACK = [0, 3000, 9000, 25000, 60000, 100000, 150000, 200000];
const WHISPER = { FOREST_WHISPERS: 'Forest Whispers', DESERT_WHISPERS: 'Desert Whispers' };
const SKILL_CAP = FORAGING_CAP; // 50 обычных уровней и 7 за коллекции и вехи контестов (вики)

const KEY_PERKS = {
  sweep: 'Sweep: сколько брёвен ломается за удар',
  foraging_fortune: 'Foraging Fortune: +3 за уровень, больше брёвен',
  luck_of_the_forest: 'Больше лута из Tree Gifts',
  collector: 'Двойные ягоды и ресурсы острова',
  center_of_the_forest: 'Центр дерева: уровень способности топора, +5% Sweep, больше Whispers',
  foraging_madness: '+10 Sweep и +50 Foraging Fortune',
  early_bird: 'Первые 250 деревьев за день: +20 Sweep и +100 Fortune',
  '250_gifts': 'Первые 250 Tree Gifts за день: больше лута и Whispers',
  daily_wishes: 'Whispers за первый вид брёвен за день',
  efficient_forager: 'Foraging Wisdom: быстрее растёт скилл',
  two_for_one: 'Шанс срубить дерево целиком',
  timber: 'Timber',
  forest_strength: 'Foraging Fortune и Sweep от силы',
  forest_speed: 'Foraging Fortune и Sweep от скорости',
  tree_whisperer: '+200 Whispers с каждого Tree Gift',
  starlyn_supreme: 'Больше очков в Starlyn Contests',
};

// В NEU (leveling.HOTF) — опыт на каждый уровень, не накопленный: уровень 1 с нуля, дальше суммируем.
export function hotfLevel(xp, t) {
  let lvl = 0, acc = 0;
  for (const need of t) { if (xp >= acc + need) { acc += need; lvl++; } else break; }
  const nx = t[lvl];
  return { level: lvl, max: t.length, toNext: nx != null ? acc + nx - xp : 0 };
}

const stat = (id, key) => Number(getItemRu(id)?.stats?.[key] || 0);
const ownedItem = (ctx, id) => ctx.owned?.get?.(id)?.[0] || null;
const lvlOf = s => (s ? s.level : 0);

/** Цена шарда: на Bazaar шарды лежат как SHARD_<ИМЯ>, в базе предметов — ATTRIBUTE_SHARD_<АТРИБУТ>;1 */
const shardPrice = (ctx, s) => ctx.price(tx`SHARD_${s.shard.toUpperCase()}`) || ctx.price(tx`ATTRIBUTE_SHARD_${s.attr.toUpperCase()};1`);

export default {
  id: 'foraging', title: 'Foraging: Galatea и Heart of the Forest', icon: 'HELIX_CHOPPER', group: 'foraging',
  build(m, ctx) {
    const C = constants(ctx);
    const skill = m.skills?.foraging;
    const sLvl = lvlOf(skill);
    const cap = Math.max(skill?.maxLevel || 0, SKILL_CAP);
    const guest = !!m.guest;
    const st = forState(m, ctx);
    const xp = Number(m.hotfXp || 0);
    const hl = hotfLevel(xp, C.leveling?.HOTF || ctx.adv?.data?.hotf || HOTF_FALLBACK);
    const nodes = m.hotfNodes || {};
    const ga = m.gather || {};
    const perks = treePerks(nodes, C.hotflayout?.hotf);
    const taken = perks.filter(p => p.level > 0);
    const open = perks.filter(p => p.tier <= hl.level);
    const notTaken = open.filter(p => p.level === 0);
    const wh = ga.whispers || {};
    const gifts = ga.treeGifts || {};
    const giftMs = gifts.milestone_tier_claimed || {};
    const hina = ga.hina || {};
    const starlynPb = ga.starlyn?.personal_bests?.agatha || 0;
    const attrs = new Map((m.extras?.attributes || []).map(a => [String(a.id).toLowerCase(), a.n]));
    const next = [];
    const sections = [];
    const hasTree = typeof trees?.hotfTreeSection === 'function';

    // ---------- Снаряжение игрока ----------
    const axe = ladderPos(ctx, AXES.map(a => a.id));
    const axeInfo = axe.best >= 0 ? AXES[axe.best] : null;
    const axeNext = axe.best + 1 < AXES.length ? AXES[axe.best + 1] : null;
    const axeItem = axe.have ? ownedItem(ctx, axe.have) : null;
    const sideAxe = SIDE_AXES.filter(id => hasItem(ctx, id));
    const armor = ARMOR.map(a => ({ ...a, have: a.ids.map(id => hasItem(ctx, id)) })).map(a => ({ ...a, n: a.have.filter(Boolean).length }));
    const topArmor = armor.reduce((mx, a, i) => (a.n >= 2 ? i : mx), -1);
    const eq = EQUIP.map(e => ({ ...e, pos: ladderPos(ctx, e.ladder) }));
    const pets = PETS.map(p => ({ ...p, pet: bestPet(ctx, p.type) }));

    // Sweep и Fortune от снаряжения: топор + лучшая часть брони в каждом слоте + снаряжение
    let gearSweep = 0, gearFortune = 0;
    if (axe.have) { gearSweep += stat(axe.have, 'Sweep'); gearFortune += stat(axe.have, 'Foraging Fortune'); }
    for (let slot = 0; slot < 4; slot++) {
      const best = [...armor].reverse().find(a => a.have[slot]);
      if (best) { gearSweep += stat(best.ids[slot], 'Sweep'); gearFortune += stat(best.ids[slot], 'Foraging Fortune'); }
    }
    for (const e of eq) if (e.pos.have) { gearSweep += stat(e.pos.have, 'Sweep'); gearFortune += stat(e.pos.have, 'Foraging Fortune'); }

    // ================= Что делать =================
    // План дерева HotF (рекомендуемая сборка): какие перки взять или переставить — те же шаги, что в блоке дерева
    let hotfSec = null;
    if (hasTree) { try { hotfSec = trees.hotfTreeSection(m, ctx); } catch (e) { console.warn('[foraging] дерево HotF:', e.message); } }
    const recB = hotfSec?.builds?.find(x => x.id === hotfSec.recommended);
    const tn = hotfSec ? trees.treeNext(hotfSec) : [];
    if (tn.length) next.push(...tn);
    else if (!hotfSec && hl.level > 0 && !taken.length) {
      next.push({
        title: 'Открой дерево Heart of the Forest: ни одного перка не взято', priority: 88,
        why: tx`У тебя HotF ${hl.level}, а токены ещё не потрачены. Начни с ${notTaken.filter(p => KEY_PERKS[p.id]).slice(0, 4).map(p => p.name).join(', ') || 'перков нижнего ряда'}: это сразу больше брёвен и Tree Gifts.`,
      });
    } else if (!hotfSec && notTaken.length) {
      next.push({ title: tx`Не взято перков HotF: ${notTaken.length}`, priority: 60, why: notTaken.slice(0, 6).map(p => tx`${p.name}${KEY_PERKS[p.id] ? tx` (${lc(KEY_PERKS[p.id])})` : ''}`).join('; ') + '.' });
    }
    // Whispers: докачка перков сборки (сколько Whispers есть, API не отдаёт — поэтому без «хватит до»)
    const unfinished = taken.filter(p => p.level < p.max && (!recB || recB.perks.includes(p.id)));
    if (unfinished.length) {
      const tg = id => recB?.targets?.[id]?.target;
      next.push({ title: tx`Вкладывай Whispers: ${unfinished.slice(0, 3).map(p => p.name).join(', ')}`, priority: 62, why: tx`${recB ? tx`Перки сборки «${recB.title}», которые ещё не докачаны: ` : ''}${unfinished.slice(0, 5).map(p => tx`${p.name} ${p.level}/${tg(p.id) || p.max}`).join(', ')}. Forest Whispers — с Fig и Mangrove, Desert Whispers — с Helix.` });
    }
    if (hl.level < hl.max) {
      const opens = hotfSec ? trees.treeOpens(hotfSec) : [];
      next.push({
        title: opens.length ? tx`Подними Heart of the Forest до ${hl.level + 1}: откроет ${opens.slice(0, 3).join(', ')}${opens.length > 3 ? ' и др.' : ''}` : tx`Подними Heart of the Forest: ${hl.level} → ${hl.max}`, priority: 70,
        why: tx`${opens.length ? tx`Это перки сборки «${recB.title}» на следующем ряду, плюс 2 токена. ` : ''}До следующего уровня ${fmt(hl.toNext)} опыта HotF. Опыт дают Tree Gifts на Galatea и Starlyn Contests (Agatha и Miria).`,
      });
    }

    // Топор
    if (!axeInfo) {
      const a = AXES[0];
      next.push({
        title: sLvl >= a.req ? tx`Скрафти первый топор Galatea: ${ctx.name(a.id)}` : tx`Foraging ${sLvl} → ${a.req}, чтобы взять ${ctx.name(a.id)}`, priority: 80,
        why: tx`${sideAxe.length ? tx`Сейчас у тебя только ${sideAxe.map(id => ctx.name(id)).join(', ')} — без Frenzy и с малым Fortune. ` : ''}${ctx.name(a.id)}: +${a.sweep} Sweep, +${a.fortune} Foraging Fortune и Frenzy (+1 Sweep за каждые ${fmt(a.frenzy[0])} брёвен, до +${a.frenzy[1]}). ${howText(ctx, a.id)}.`,
        item: a.id,
      });
    } else if (axeNext) {
      const can = sLvl >= axeNext.req;
      next.push({
        title: can ? tx`Улучши топор: ${ctx.name(axe.have)} → ${ctx.name(axeNext.id)}` : tx`Foraging ${sLvl} → ${axeNext.req} для ${ctx.name(axeNext.id)}`, priority: can ? 64 : 50,
        why: tx`+${axeNext.sweep - axeInfo.sweep} Sweep и +${axeNext.fortune - axeInfo.fortune} Fortune к топору. ${howText(ctx, axeNext.id)}. Счётчик брёвен (Frenzy) при апгрейде начинается заново, так что не тяни.`,
        item: axeNext.id,
      });
    }
    if (axeItem) {
      const fix = [];
      if (axeItem.reforge !== 'moonglade') fix.push('Reforge Moonglade (Moonglade Jewel у Agatha за 50 купонов)');
      if (!(axeItem.upgrades || []).some(u => u.id === 'WOOD_SINGULARITY')) fix.push(tx`Wood Singularity (+25 Fortune, ~${short(ctx.price('WOOD_SINGULARITY'))})`);
      if (fix.length) next.push({ title: tx`Докрути топор ${ctx.name(axe.have)}`, priority: 52, why: tx`Не хватает: ${fix.join('; ')}. Плюс бустеры Foraging Fortune или Sweep (Sawyer, 50 тыс.).`, item: axe.have });
    }

    // Броня
    if (topArmor < ARMOR.length - 1) {
      const nx = ARMOR[topArmor + 1];
      const can = sLvl >= nx.req;
      const cost = nx.mat ? nx.craft.reduce((s, n) => s + n, 0) * ctx.price(nx.mat) : nx.npcCoins;
      next.push({
        title: can ? tx`Броня Foraging: ${nx.name}` : tx`Foraging ${sLvl} → ${nx.req} для брони ${nx.name}`, priority: topArmor < 0 ? 58 : 46,
        why: tx`+${nx.sweep} Sweep${nx.fortune ? tx` и +${nx.fortune} Fortune` : ''} за каждую часть. ${nx.how[0].toUpperCase() + nx.how.slice(1)}${cost ? tx`, весь сет ~${short(cost)} монет` : ''}. Нужен Foraging ${nx.req}.`,
        item: nx.ids[1],
      });
    }
    const eqStep = equipNextStep(ctx, 'foraging', 40);
    if (eqStep) next.push(eqStep);

    // Питомец
    const sloth = pets.find(p => p.type === 'SLOTH');
    if (!sloth.pet) next.push({ title: 'Возьми питомца Sloth', priority: 55, why: tx`Лучший питомец для Galatea: ${sloth.why}. Где взять: ${sloth.how}.`, item: 'SLOTH;4' });
    else if (sloth.pet.tier !== 'LEGENDARY') next.push({ title: tx`Подними редкость Sloth (${sloth.pet.tier.toLowerCase()})`, priority: 38, why: 'Kat в Hub повышает редкость за Sloth Claw — их продаёт Miria за купоны. Legendary открывает все способности.', item: 'GIANT_SLOTH_CLAW' });

    // Осколки
    const shardHave = SHARDS.filter(s => attrs.get(s.attr));
    if (shardHave.length < 2) {
      next.push({ title: 'Осколки Hunting для Foraging', priority: 34, why: tx`Атрибуты дают Sweep и Fortune по конкретным деревьям: ${SHARDS.slice(0, 3).map(s => tx`${s.shard} — ${lc(s.what)}`).join('; ')}. Первые два продаёт Agatha за купоны конкурсов.`, item: 'ATTRIBUTE_SHARD_FIG_SHARPENING;1' });
    }

    // Skill
    if (sLvl >= 50 && sLvl < cap) {
      next.push({ title: tx`Открой уровни Foraging с 51 по ${cap}`, priority: 42, why: 'Обычный кап 50. По одному уровню открывают коллекции Fig Log IX, Mangrove Log IX и Helix Log IX (150 000 брёвен каждая) и вехи IV и V у Agatha и Miria. Каждый уровень даёт +4 Foraging Fortune.' });
    } else if (sLvl < 50) {
      const gate = SKILL_GATES.find(([lv]) => lv > sLvl);
      next.push({
        title: tx`Foraging ${sLvl} → ${gate ? gate[0] : 50}`, priority: sLvl < 25 ? 66 : 42,
        why: tx`${gate ? tx`На ${gate[0]} открывается: ${gate[1]}. ` : ''}${skill?.xpForNext ? tx`До следующего уровня ${short(skill.xpForNext - (skill.xpCurrent || 0))} опыта. ` : ''}Быстрее всего — рубить Fig и Mangrove с перком Efficient Forager, Reforge Moonglade и Ocelot.`,
      });
    }

    // Hina и контесты
    if ((hina.tier_claimed || 0) < 3) {
      next.push({ title: tx`Задания Hina: тир ${hina.tier_claimed || 0}, выполнено ${fmt(hina.completed_tasks_count || 0)}`, priority: 50, why: 'Hina в Moonglade Marsh — главный источник заданий на Galatea: её задачи открывают зоны и дают опыт HotF и Whispers. Забирай награды за тиры.' });
    }
    next.push({ title: starlynPb ? tx`Starlyn Contest у Agatha: побей рекорд ${fmt(starlynPb)}` : 'Сыграй Starlyn Contest у Agatha', priority: 36, why: 'Конкурс по рубке: очки за брёвна, награда — Agatha\'s Coupons (Frog, шарды Crow/Heron, Moonglade Jewel). Очки поднимают Sloth, Torrhus Belt (+10%) и перк Starlyn Supreme.' });

    // Заработок: какие брёвна дороже и выгодна ли переработка
    const logRows = LOGS.map(l => {
      const e = ctx.price(l.ench), mat = ctx.price(l.mat);
      return { l, e, mat, per1k: e ? e / 160 * 1000 : ctx.price(l.id) * 1000, craft: e && mat ? mat - 160 * e : null };
    });
    const bestLog = [...logRows].sort((x, y) => y.per1k - x.per1k)[0];
    if (bestLog?.per1k && !noMarket(ctx)) {
      const crafty = logRows.filter(r => r.craft > 0).sort((x, y) => y.craft - x.craft)[0];
      next.push({ title: tx`Заработок: ${bestLog.l.name} сейчас дороже всех`, priority: 30, why: tx`1000 брёвен ${bestLog.l.name} ≈ ${short(bestLog.per1k)} монет на Bazaar.${crafty ? tx` ${ctx.name(crafty.l.mat)} выгоднее продавать, чем 160× ${ctx.name(crafty.l.ench)}: +${short(crafty.craft)} за штуку.` : ' Переработка в Figstone/Mangcore/Helixis сейчас не окупается — продавай Enchanted брёвна.'}`, item: bestLog.l.ench });
    }

    // ================= Секции =================
    const v1 = !!ctx.catalog?.items;
    const view = (sec, v) => (v ? { ...sec, view: v } : sec);
    const tileRows = v => (v?.items || []).map(t => [t.name, [t.value, ...(t.facts || []).map(f => tx`${f[0]}: ${f[1]}`)].filter(Boolean).join('; ') || t.text || '']);
    const add = (sec, v) => { if (v) sections.push({ ...sec, columns: sec.columns || ['Что', 'Сколько'], rows: sec.rows || tileRows(v), view: v }); else if (sec.rows?.length || sec.text || sec.items?.length) sections.push(sec.kind === 'table' ? { ...sec, columns: sec.columns || ['Что', 'Сколько'] } : sec); };

    if (v1 && !guest) {
      const stv = forStatsView(ctx, st, { hl, taken: taken.length, perks: perks.length });
      sections.push({ kind: 'table', title: 'Foraging в цифрах', columns: ['', ''], rows: stv.tiles.map(t => [t.label, String(t.text ?? '')]), view: stv });
    } else if (!guest) {
      sections.push({
        kind: 'table', title: 'Где ты сейчас', columns: ['Что', 'Сейчас'],
        rows: [['Foraging', `${sLvl}/${cap}`], ['Heart of the Forest', `${hl.level}/${hl.max}`], ['Перки HotF', taken.length ? tx`${taken.length} взято` : 'не взяты'], ['Sweep от снаряжения', fmt(gearSweep)], ['Fortune от снаряжения', fmt(gearFortune)]],
      });
    }

    const pathSec = {
      kind: 'steps', news: 'galatea', title: 'Путь по Galatea',
      items: [
        { title: 'Задания Hina', text: 'Hina в Moonglade Marsh выдаёт задания острова: они открывают зоны и дают опыт Heart of the Forest.', done: (hina.tier_claimed || 0) >= 3, current: (hina.tier_claimed || 0) < 3 },
        { title: 'Fig Hew и Canopy (Foraging 12)', text: 'Первый топор — крафт из Enchanted Fig Log и Stretching Sticks (падают из Fig Tree Gifts). Броню Canopy продаёт Amaury.', done: axe.best >= 0 && armor[0].n + armor[1].n + armor[2].n >= 4, items: ['FIG_AXE', 'CANOPY_CHESTPLATE'] },
        { title: 'Heart of the Forest', text: 'Токены — на Sweep, Foraging Fortune и Luck of the Forest; Whispers — на уровни перков и Center of the Forest.', done: taken.length > 0 && hl.level >= hl.max, current: !taken.length },
        { title: 'Sloth и купоны контестов', text: 'Sloth — у Miria (Torrhus Canyon), Frog и шарды Crow/Heron — у Agatha. Купоны дают Starlyn Contests.', done: !!sloth.pet, items: ['SLOTH;4'] },
        { title: 'Figstone (Foraging 15)', text: 'Figstone Splitter и броня Fig: 160× Enchanted Fig Log = 1 Figstone (или дроп с Hewver).', done: axe.best >= 1 && topArmor >= 1, items: ['FIGSTONE_AXE', 'FIG_CHESTPLATE'] },
        { title: 'Helix (Foraging 20–25)', text: 'Helix Chopper и броня Helix из Helixis (160× Enchanted Helix Log). Деревья Helix дают Desert Whispers для верхних рядов HotF.', done: axe.best >= 2 && topArmor >= 2, items: ['HELIX_CHOPPER', 'HELIX_ARMOR_CHESTPLATE'] },
        { title: 'Эндгейм', text: 'Honeycomb Necklace и Veilshroom Bracelet (Foraging 30), атрибуты Hunting на максимум, Jade Dragon.', done: eq.every(e => !e.pos.next) },
      ].map(x => (guest ? { ...x, done: false, current: false } : x)),
    };
    sections.push(view(pathSec, v1 && stepsView(pathSec)));

    add({
      kind: 'table', news: 'trees', title: 'Деревья Galatea',
      note: guest ? 'Sweep решает, сколько брёвен ломает один удар, а Toughness дерева этому мешает. Бросок топора ломает вдвое меньше, рубка не по порядку ещё вдвое меньше.'
        : 'Sweep решает, сколько брёвен ломает один удар, а Toughness дерева этому мешает. «Твой Sweep» считается по топору, броне, Equipment, David\'s Cloak и осколку Sharpening; перки HotF и питомец добавят сверху. Бросок топора ломает вдвое меньше, рубка не по порядку ещё вдвое меньше.',
    }, v1 && treesView(ctx, st));

    if (hasTree) {
      if (hotfSec) sections.push(hotfSec);
    } else if (perks.length) {
      sections.push({
        kind: 'table', title: 'Дерево Heart of the Forest',
        note: tx`HotF ${hl.level}/${hl.max}: открыты ряды 1–${hl.level}. Токенов потрачено: ${fmt(ga.tokensForest || 0)}. Зелёный — на максимуме, жёлтый — взят, красный — доступен, но не взят.`,
        columns: ['Перк', 'Ряд', 'Уровень', 'Ресурс', 'Зачем'],
        rows: perks.filter(p => p.tier <= Math.max(hl.level, 1) + 1).map(p => [
          cell(p.name, { tone: p.level >= p.max ? 'good' : p.level > 0 ? 'warn' : p.tier <= hl.level ? 'bad' : 'muted' }),
          p.tier, `${p.level}/${p.max}`, WHISPER[p.powder] || '—', KEY_PERKS[p.id] || '',
        ]),
      });
    }

    add({
      kind: 'table', news: 'sweep', title: 'Откуда Sweep и Foraging Fortune',
      note: guest ? 'Каждые 100 Foraging Fortune дают ещё одно бревно с каждого сломанного. Источники складываются.'
        : 'Каждые 100 Foraging Fortune дают ещё одно бревно с каждого сломанного. Полоса показывает, сколько из источника уже взято. Числа сверху считаются по вещам во всех твоих хранилищах; перки HotF, питомец, чары и бустеры в сумму не входят.',
      rows: v1 ? undefined : BOOSTS.map(b => [b.what, [b.fortune, b.sweep].filter(Boolean).join(' / ') || '—']),
    }, v1 && sourcesView(ctx, st, { perks }));

    add({
      kind: 'table', news: 'axes', title: 'Топоры',
      note: 'Топоры Galatea улучшаются по цепочке и копят Sweep через Frenzy. Счётчик брёвен при улучшении начинается заново. Запасные топоры годятся для броска, пока нет Fig Hew. Нажми на плитку, чтобы открыть карточку.',
      rows: v1 ? undefined : AXES.map(x => [ctx.name(x.id), tx`+${x.sweep} Sweep, +${x.fortune} Fortune`]),
    }, v1 && axesView(ctx, st));

    add({
      kind: 'table', news: 'armor', title: 'Броня Foraging',
      note: 'Комплекты из справочника от слабого к сильному. Число на плитке — статы четырёх частей. Каждый следующий комплект Galatea крафтится из предыдущего.',
      rows: v1 ? undefined : armor.map(x => [tx`Броня ${x.name}`, tx`+${x.sweep} Sweep${x.fortune ? tx`, +${x.fortune} Fortune` : ''} за часть`]),
    }, v1 && armorView(ctx, st));

    sections.push(equipSection(ctx, 'foraging'));
    const petSec = petLadderSection(ctx, 'foraging');
    sections.push(view(petSec, v1 && petsView(petSec)));

    const shv = v1 && shardsView(ctx, st);
    add({
      kind: 'table', news: 'shards', title: 'Осколки Hunting для Foraging',
      note: guest ? 'Осколок извлекают в Hunting Box, и его атрибут работает всегда. Здесь все осколки справочника, которые дают Sweep, Fortune, лут Tree Gifts или помогают с топором.'
        : tx`Осколок извлекают в Hunting Box, и его атрибут работает всегда. Здесь все осколки справочника, которые дают Sweep, Fortune, лут Tree Gifts или помогают с топором. У тебя Hunting ${st.hunting}: Uncommon извлекают с 5 уровня, Rare с 10, Epic с 15, Legendary с 20.`,
      rows: v1 ? undefined : SHARDS.map(x => [x.shard, x.what]),
      link: { href: '#/guides/hunting', text: 'Как ловить осколки и что такое фьюжн — в гайде Hunting →' },
    }, shv);

    add({
      kind: 'table', news: 'contests', title: 'Starlyn Contests',
      note: 'Очки за 20 минут решают брекет. Купоны тратятся в лавках Agatha и Miria, Prize нужен для редких покупок. Рекорд поднимают Sloth, Torrhus Belt и перк Starlyn Supreme.',
      rows: v1 ? undefined : [['Agatha', starlynPb ? tx`рекорд ${fmt(starlynPb)}` : 'не играл']],
    }, v1 && contestsView(ctx, st));

    add({
      kind: 'table', news: 'shops', title: 'Лавки Agatha и Miria',
      note: 'Товары и цены из справочника. Agatha стоит в Moonglade Marsh, Miria в Torrhus Canyon. Ступени одной вещи собраны в одну плитку.',
      rows: v1 ? undefined : [...AGATHA_SHOP, ...MIRIA_SHOP].map(([id, price, why]) => [ctx.name(id), tx`${price}: ${why}`]),
    }, v1 && shopView(ctx, st, ['AGATHA_NPC', 'MIRIA_NPC']));

    add({
      kind: 'table', news: 'galatea-shops', title: 'Другие лавки Galatea',
      note: 'Amaury продаёт первую броню и запасные топоры, Sawyer продаёт Booster, Maxim улучшает Booster до Uncommon.',
    }, v1 && shopView(ctx, st, ['AMAURY_NPC', 'SAWYER_NPC', 'MAXIM_NPC']));

    add({
      kind: 'table', news: 'gifts', title: 'Tree Gifts',
      note: 'Tree Gift выдают за полностью срубленное дерево Galatea. Награда зависит от того, какую долю дерева срубил ты.',
      rows: v1 ? undefined : GIFT_DROPS.map(d => [ctx.name(d.id), tx`${d.from}: ${d.chance}`]),
    }, v1 && giftsView(ctx, st));
    if (v1) for (const t of TREES) {
      const gv = giftDropsView(ctx, t);
      if (gv) sections.push({ kind: 'table', news: `gift-${t.key}`, title: tx`${t.name} Tree Gift: что падает`, note: 'Шансы из справочника для обычной награды. Осколки Piranha и Stingray поднимают шанс редкого до +20%, чары Karma и осколок Puck дают шанс на двойной лут.', columns: ['Предмет', 'Шанс'], rows: gv.items.map(i => [i.name, i.chance == null ? '—' : tx`${Number((i.chance * 100).toPrecision(3))}%`]), view: gv });
    }

    add({
      kind: 'text', news: 'levels', title: 'Что открывают уровни Foraging',
      note: 'Вещи справочника, которые можно носить с этого уровня Foraging. Обычный кап 50; ещё семь уровней дают три коллекции брёвен и четыре вехи контестов.',
      text: ['Требования к уровню Foraging стоят на топорах, броне и Equipment Galatea.'],
    }, v1 && levelsView(ctx, st));

    const stages = v1 && forStages(ctx, st);
    if (stages) sections.push({ kind: 'text', news: 'foraging-path', title: 'Путь по этапам', note: 'Топоры, броня, Equipment, питомцы и аксессуары Foraging из справочника по этапам игры. Этап — по полному пути добычи, как в вики. Нажми на вещь — откроется её карточка.', text: [tx`Вещей в справочнике: ${stages.total}.`], view: stages });

    const mv = v1 && logMoneyView(ctx);
    add({
      kind: 'table', news: 'log-money', title: 'Заработок с Galatea',
      note: mv ? 'Цены Bazaar прямо сейчас. Материал — это 160 Enchanted брёвен: плитка показывает, выгодно ли перерабатывать или лучше продать Enchanted. Ещё деньги дают редкий лут Tree Gifts и осколки.'
        : 'В этом режиме Bazaar закрыт: брёвна идут на своё снаряжение, а не на продажу.',
      columns: ['Брёвна', '1000 брёвен'],
      rows: logRows.filter(r => r.per1k && !noMarket(ctx)).map(r => [r.l.name, short(r.per1k)]),
      text: undefined,
    }, mv);

    const done = hl.level >= hl.max && axe.best >= 2 && topArmor >= 2;
    const status = done ? 'done' : sLvl ? 'progress' : 'start';
    return {
      summary: guest ? tx`Деревья Galatea и Sweep, топоры и броня, Heart of the Forest, осколки, Starlyn Contests, Tree Gifts и деньги с брёвен` : [skill ? tx`Foraging ${sLvl}` : null, tx`HotF ${hl.level}/${hl.max}`, taken.length ? tx`перков ${taken.length}` : 'перки HotF не взяты', axe.have ? ctx.name(axe.have) : 'нет топора Galatea'].filter(Boolean).join(' · '),
      status,
      level: { label: 'Heart of the Forest', value: hl.level, max: hl.max },
      next: guest ? [] : topNext(next),
      sections,
    };
  },
};
