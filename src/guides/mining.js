// Гайд по добыче: Heart of the Mountain, Powder, Crystal Hollows, Glacite Tunnels и Mineshafts, снаряжение, заработок.
import { drillGuideData } from './drill-upgrades.js';
import { treePerks } from '../advisor/lib/hotm.js';
import { hotmTreeSection, treeNext, treeOpens, hotmTokens } from './trees/index.js';
import { petLadderSection, petNextStep } from './pets.js';
import { equipSection, equipNextStep } from './equipment.js';
import { fmt, short, plural, hasItem, ladderPos, howText, constants, cell, tone, topNext, lc } from './gathering-util.js';
import { tx } from '../../i18n/msg.js';
import { noMarket } from './catalog-kit.js';
import { fossilSections } from './fossil.js';
import { NUCLEUS_CRYSTALS, OTHER_CRYSTALS } from './crystals.js';
import { corpseGuide } from './corpses.js';
import { MINING_EVENTS } from '../calendar/mining.js';
import PROGRESS_FACTS from '../catalog/data/progress-facts.json' with { type: 'json' };

// Вход в Crystal Hollows — требования из справочника (progress-facts: island:crystal_hollows → Mining 12 и HotM 4)
const CH_NEEDS = (PROGRESS_FACTS.requires.find(r => r.to === 'island:crystal_hollows')?.needs || []).reduce((o, n) => {
  const x = /^(?:skill:mining|hotm):(\d+)$/.exec(n); if (x) o[n.startsWith('hotm') ? 'hotm' : 'mining'] = Number(x[1]); return o;
}, { hotm: 0, mining: 0 });
import { fetchurPuzzlerSection, liveCtx } from '../analysis/daily-npcs.js';
import { commissionGuide } from './commissions.js';
import { unlockLevelsView, branchStagesView } from './branch-view.js';
import { petLadder } from './pets.js';
import { petsBlock, methodsBlock } from './fishing-view.js';
import { collectionsResource } from '../collections/index.js';
import { statsView, earlyCollectionsView, pathItems, gearView, nucleusView, otherCrystalsView, eventsView, MINING_PET_GOALS, MINING_PETS_TIP } from './mining-view.js';

const POWDER = { MITHRIL: 'Mithril', GEMSTONE: 'Gemstone', GLACITE: 'Glacite' };

// Ключевые перки и зачем они нужны (остальные показываем в общей таблице)
const KEY_PERKS = {
  mining_speed: 'Mining Speed везде: основа всего дерева',
  mining_fortune: 'Mining Fortune везде',
  quick_forge: 'Forge работает до 30% быстрее: больше крафтов в сутки',
  professional: 'Скорость при добыче гемов',
  gem_lover: 'Gemstone Fortune',
  great_explorer: 'Больше сундуков в Crystal Hollows и меньше замков на них',
  powder_buff: '+% ко всему Powder',
  speedy_mineman: 'Mining Speed везде',
  fortunate_mineman: 'Mining Fortune везде',
  front_loaded: 'Первые 2 500 гемов за день: ×3 Gemstone Powder, Fortune и скорость',
  daily_powder: 'Ежедневный бонус Powder за первую руду',
  daily_grind: 'Ежедневный бонус Powder за первое задание на каждом острове',
  strong_arm: 'Скорость по Dwarven Metals (Mithril, Titanium, Umber и др.)',
  metal_head: 'Dwarven Metal Fortune',
  steady_hand: 'Gemstone Spread в Mineshafts',
  mining_master: 'Pristine: чаще сразу выпадают Flawed-гемы',
  gifts_from_the_departed: 'Шанс на лишний предмет с Frozen Corpse',
  dead_mans_chest: 'Шанс на лишний Frozen Corpse в Mineshaft',
  surveyor: 'Mineshaft попадается чаще',
  core_of_the_mountain: 'Core of the Mountain: уровень способности кирки, слот заданий, токены и бонусы ко всем видам Powder',
  sky_mall: 'Случайный бафф добычи каждый день',
};



const DRILLS = ['MITHRIL_PICKAXE', 'REFINED_MITHRIL_PICKAXE', 'TITANIUM_PICKAXE', 'REFINED_TITANIUM_PICKAXE', 'MITHRIL_DRILL_1', 'MITHRIL_DRILL_2', 'TITANIUM_DRILL_1', 'TITANIUM_DRILL_2', 'TITANIUM_DRILL_3', 'TITANIUM_DRILL_4', 'DIVAN_DRILL'];
const GEM_DRILLS = ['GEMSTONE_DRILL_1', 'GEMSTONE_DRILL_2', 'GEMSTONE_DRILL_3', 'GEMSTONE_DRILL_4'];
const ARMOR = [
  { base: 'MINERAL', name: 'Mineral', why: 'стартовый сет для Hard Stone' },
  { base: 'GLOSSY_MINERAL', name: 'Glossy Mineral', why: 'Block Fortune для Hard Stone' },
  { base: 'SORROW', name: 'Sorrow', why: 'скорость и Fortune, крафт из Sorrow (дроп Ghost в Dwarven Mines)' },
  { base: 'DIVAN', name: 'Divan', why: 'лучший сет для гемов, делается в Forge из Divan Fragment', ids: ['DIVAN_HELMET', 'DIVAN_CHESTPLATE', 'DIVAN_LEGGINGS', 'DIVAN_BOOTS'] },
];

const pieces = (ctx, a) => (a.ids || ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'].map(s => tx`${a.base}_${s}`)).filter(id => hasItem(ctx, id)).length;

export default {
  id: 'mining', title: 'Mining', icon: 'DIVAN_DRILL', group: 'mining',
  build(m, ctx) {
    const mi = m.mining || {};
    const lvl = mi.hotm?.level || 0;
    const nodes = mi.nodes || {};
    const potm = Number(mi.potm || 0);
    const skill = m.skills?.mining;
    const layout = constants(ctx).hotmlayout?.hotm;
    const perks = treePerks(nodes, layout);
    const next = [];
    const sections = [];
    // Commissions и вехи (commissions.js): шаги, секции и подсказка «сколько заданий до следующего HotM»
    const cm = commissionGuide(m, ctx);

    // ---- Powder: сколько есть и куда вложить ----
    const avail = { MITHRIL: mi.powder?.mithrilAvail || 0, GEMSTONE: mi.powder?.gemstoneAvail || 0, GLACITE: mi.powder?.glaciteAvail || 0 };
    const leftOpen = { MITHRIL: 0, GEMSTONE: 0, GLACITE: 0 };   // докачать уже открытые перки
    const leftAll = { MITHRIL: 0, GEMSTONE: 0, GLACITE: 0 };    // всё дерево до максимума
    for (const p of perks) {
      if (leftAll[p.powder] == null) continue;
      leftAll[p.powder] += p.left;
      if (p.level > 0 && p.tier <= lvl) leftOpen[p.powder] += p.left;
    }
    const locked = perks.filter(p => p.level === 0 && p.tier <= lvl);
    const unfinished = perks.filter(p => p.level > 0 && p.level < p.max && p.left > 0);

    // План дерева HotM (рекомендуемая сборка): верхний блок берёт из него конкретные перки — что взять, переставить, докачать
    const tree = hotmTreeSection(m, ctx);
    const recB = tree?.builds?.find(b => b.id === tree.recommended);
    const opens = treeOpens(tree);
    if (lvl < 10) {
      next.push({
        title: opens.length ? tx`Подними Heart of the Mountain до ${lvl + 1}: откроет ${opens.slice(0, 3).join(', ')}${opens.length > 3 ? ' и др.' : ''}` : tx`Подними Heart of the Mountain: ${lvl} → 10`, priority: 80,
        why: tx`${opens.length ? tx`Это перки сборки «${recB.title}» на следующем ряду, плюс ${hotmTokens(lvl + 1, 0) - hotmTokens(lvl, 0)} ${plural(hotmTokens(lvl + 1, 0) - hotmTokens(lvl, 0), 'токен', 'токена', 'токенов')}. ` : 'Каждый уровень открывает новый ряд перков и токены. '}Опыт HotM дают задания (commissions) в Dwarven Mines, Crystal Hollows и Glacite Tunnels. ${cm.hotmHow || 'Первые 4 задания за день дают больше.'} Подробнее — блок «Commission Milestones» ниже.`,
      });
    }
    const tn = treeNext(tree);
    next.push(...tn);
    // Powder, который сборке уже не нужен: в перки «по желанию», что уже взяты
    for (const [k, n] of Object.entries(POWDER)) {
      if (tn.some(x => x.title.includes(tx`${n} Powder`))) continue;
      const opt = new Set(recB?.optional || []);
      const rank = id => { const i = recB?.optional?.indexOf(id) ?? -1; return i < 0 ? 99 : i; };
      // по порядку «по желанию» сборки (полезнее первыми), а не по цене
      const what = unfinished.filter(p => p.powder === k && p.tier <= lvl && (!recB || opt.has(p.id))).sort((a, b) => rank(a.id) - rank(b.id)).slice(0, 4);
      // перки «по желанию» на свободные токены (шаг выше), которые качаются этим же Powder, — первыми
      const fresh = (recB?.spareFor || []).map(id => perks.find(p => p.id === id)).filter(p => p && p.powder === k);
      const canSpend = Math.min(avail[k], [...fresh, ...what].reduce((x, p) => x + p.left, 0));
      if (canSpend > 50_000 && (what.length || fresh.length)) {
        next.push({
          title: tx`Лишний ${n} Powder: ${short(avail[k])}`, priority: 60,
          why: [
            recB ? tx`Сборке «${recB.title}» он больше не нужен.` : '',
            fresh.length ? tx`Сначала — ${fresh.map(p => p.name).join(', ')}: ${fresh.length > 1 ? 'взять на свободные токены' : 'взять на свободный токен'} и качать.` : '',
            what.length ? tx`${fresh.length ? 'Потом' : 'Можно вложить'} в уже взятые перки по желанию: ${what.map(p => tx`${p.name} ${p.level}/${p.max}`).join(', ')}.` : '',
          ].filter(Boolean).join(' '),
        });
      }
    }
    next.push(...cm.next);
    if (layout && potm < 10) {
      next.push({ title: tx`Core of the Mountain: ${potm} → 10`, priority: 62, why: 'Даёт уровень способности кирки, слот заданий, токены HotM и бонусы к Powder. Уровни 1–3 стоят Mithril Powder, 4–7 Gemstone, 8–10 Glacite.' });
    }

    // ---- Crystal Hollows ----
    const cr = mi.crystals || {};
    const nucleusRuns = Math.min(...NUCLEUS_CRYSTALS.map(([k]) => cr[k]?.placed || 0));
    const missing = NUCLEUS_CRYSTALS.filter(([k]) => cr[k]?.state !== 'FOUND' && cr[k]?.state !== 'PLACED');
    // Stranded не попадает в Crystal Hollows (только Private Island и Garden, вики Stranded)
    const chOpen = m.mode?.id !== 'island' && lvl >= CH_NEEDS.hotm && (skill?.level || 0) >= CH_NEEDS.mining;
    if (nucleusRuns < 1 && chOpen) {
      next.push({ title: 'Пройди первый Crystal Nucleus', priority: 58, why: 'Собери 5 кристаллов и поставь их в Crystal Nucleus в центре Crystal Hollows: это открывает сундук с частями Divan, гемами и Powder. Где искать: в разделе «Crystal Hollows».' });
    }

    // ---- Glacite: Frozen Corpse, вехи Grandpa Wolf и RNG Meter (corpses.js) ----
    const corpses = mi.corpses || {};
    const shafts = Number(mi.mineshafts || 0);
    const cg = corpseGuide(ctx, { corpses, shafts, perks, active: lvl >= 7 || skill?.level >= 30 || shafts > 0 });
    next.push(...cg.next);

    // ---- Снаряжение ----
    const drill = ladderPos(ctx, DRILLS);
    const gem = ladderPos(ctx, GEM_DRILLS);
    if (drill.next) {
      next.push({ title: tx`Следующий бур: ${ctx.name(drill.next)}`, priority: drill.best < 9 ? 60 : 48, why: tx`${drill.have ? tx`Сейчас лучший: ${ctx.name(drill.have)}. ` : ''}${howText(ctx, drill.next)}.` });
    }
    const armorRows = ARMOR.map(a => ({ ...a, n: pieces(ctx, a) }));
    const divan = armorRows.find(a => a.base === 'DIVAN');
    if (divan.n < 4 && lvl >= 6) {
      next.push({ title: tx`Броня Divan: ${divan.n}/4`, priority: 50, why: 'Лучший сет для гемов. Части делаются в Forge из Divan Fragment (падает только из наград Crystal Nucleus, шанс 1,96%), Gemstone Mixture и Flawless Ruby.' });
    }
    const eqStep = lvl >= 2 ? equipNextStep(ctx, 'mining', 44) : null;
    if (eqStep) next.push(eqStep);
    const petStep = petNextStep(ctx, 'mining');
    if (petStep) next.push(petStep);

    // ================= Секции =================
    const corpsesTotal = Object.values(corpses).reduce((x, v) => x + (Number(v) || 0), 0);
    const sv = statsView({ mi, lvl, potm, skill, drill, gem, armorRows, cm, nucleusRuns, shafts, corpsesTotal, ctx });
    sections.push({
      kind: 'table', title: 'Твоя добыча в цифрах', columns: ['Показатель', 'Значение'],
      rows: [
        ['Heart of the Mountain', tx`${lvl} из 10`],
        ['Core of the Mountain', tx`${potm} из 10`],
        ...sv.tiles.slice(0, 3).map(t => [t.label, tx`${fmt(t.value)} (не вложено ${fmt(t.parts[1][1])})`]),
        ...sv.tiles.slice(3).map(t => [t.label, tx`${t.text ?? fmt(t.value)} · ${t.sub}`]),
        ...sv.rods.map(r => [r.label, r.name ? { text: r.name, item: r.id } : { text: r.none, tone: 'warn' }]),
      ],
      view: sv,
    });
    sections.push({
      kind: 'steps', title: 'Путь по Heart of the Mountain',
      note: 'Отмечено по твоему уровню HotM. Клик по значку открывает рецепт и цену.',
      view: { type: 'path', label: 'HotM', lvl, max: 10 },
      items: pathItems(lvl, nucleusRuns),
    });

    // Порядок блоков: цифры → путь → дерево HotM → задания → Fetchur/Puzzler → снаряжение и питомцы → кристаллы → трупы → ивенты → Fossil → заработок
    if (tree) sections.push({ ...tree, news: 'hotm' });   // ссылка из новостей: guides/mining#hotm

    sections.push(...cm.sections);

    // Fetchur и Puzzler: бесплатный Mithril Powder каждый день (ссылка из новостей: guides/mining#fetchur)
    sections.push({ ...fetchurPuzzlerSection(m, liveCtx(ctx.items, ctx.adv?.market === false)), news: 'fetchur' });

    const bestDrill = [drill.have, gem.have].filter(Boolean);
    sections.push({
      kind: 'table', title: 'Снаряжение майнера',
      columns: ['Что', 'Есть', 'Следующий шаг'],
      view: gearView(ctx, { DRILLS, GEM_DRILLS, drill, gem, armorRows }),
      rows: [
        [cell('Бур', { item: drill.have || DRILLS[0] }), cell(drill.have ? ctx.name(drill.have) : 'нет', { tone: tone(drill.best >= 9, drill.best >= 5) }), drill.next ? tx`${ctx.name(drill.next)}: ${howText(ctx, drill.next)}` : 'Максимум. Дальше гемы в слоты, Perfect-гемы и Reforge Fleet/Auspicious'],
        [cell('Бур для гемов', { item: gem.have || GEM_DRILLS[0] }), gem.have ? ctx.name(gem.have) : 'нет', gem.next && !hasItem(ctx, 'DIVAN_DRILL') ? tx`${ctx.name(gem.next)}: ${howText(ctx, gem.next)}` : 'Не нужен, если есть Divan’s Drill'],
        ...armorRows.map(a => [cell(tx`Броня ${a.name}`, { item: (a.ids?.[1]) || tx`${a.base}_CHESTPLATE` }), cell(`${a.n}/4`, { tone: a.n === 4 ? 'good' : a.n ? 'warn' : 'muted' }), a.why]),
      ],
    });
    if (!bestDrill.length) sections[sections.length - 1].note = 'Буров не нашлось в инвентаре, сундуках и рюкзаках. Если бур лежит в Storage на острове, API его не видит.';

    sections.push({ kind: 'drillUpgrades', title: 'Улучшить бур', news: 'forge-drill', data: drillGuideData(m, ctx) });
    sections.push(equipSection(ctx, 'mining'));
    const ladder = petLadder(ctx, 'mining').rows;
    sections.push(petsBlock(ctx, petLadderSection(ctx, 'mining'), [], ladder.map(r => r.type), ladder, { goals: MINING_PET_GOALS, tip: MINING_PETS_TIP }));

    // блоки на данных справочника: что открывают уровни HotM и Mining, путь по этапам
    const guestM = !!m.guest;
    const hlv = unlockLevelsView(ctx, { node: 'hotm', label: 'HotM', level: lvl, guest: guestM, show: 9 });
    if (hlv) sections.push({ kind: 'table', news: 'hotm-levels', title: 'Что открывают уровни HotM', note: 'Вещи справочника с требованием Heart of the Mountain: буры, броня, детали и рецепты кузницы. Все рецепты — в гайде The Forge.', columns: ['Уровень', 'Вещи'], rows: hlv.items.map(t => [t.name, t.list[0]]), view: hlv, link: { href: '#/guides/forge', text: 'Все рецепты кузницы — в гайде The Forge →' } });
    const mlv = unlockLevelsView(ctx, { node: 'skill:mining', label: 'Mining', level: skill?.level || 0, guest: guestM });
    if (mlv) sections.push({ kind: 'table', news: 'mining-levels', title: 'Что открывают уровни Mining', note: 'Вещи справочника, которые можно использовать с этого уровня Mining.', columns: ['Уровень', 'Вещи'], rows: mlv.items.map(t => [t.name, t.list[0]]), view: mlv });
    const mst = branchStagesView(ctx, { branch: 'mining', level: guestM ? null : lvl, steps: [1, 4, 6, 10], hereLabel: tx`ты здесь · HotM ${lvl}` });
    if (mst) sections.push({ kind: 'text', news: 'mining-path', title: 'Путь по этапам', note: 'Кирки и буры, броня, Equipment, аксессуары и питомцы Mining из справочника по этапам игры. Этап — по полному пути добычи, как в вики. Нажми на вещь — откроется её карточка.', text: [tx`Вещей в справочнике: ${mst.total}.`], view: mst });

    // 0.28 (Mining Remastered): ранние коллекции открывают вещи и новые острова — награды из ресурса Hypixel
    const early = earlyCollectionsView(collectionsResource(), m, guestM);
    if (early) sections.push({ kind: 'table', news: 'early-collections', title: 'Ранние коллекции: что открывает каждый тир',
      note: 'С 0.28 коллекции Mining сокращены до 9 тиров и перераспределены: Copper Ingot ведёт к Golemheart Ripper, Gold Ingot II даёт Golemheart Extractor, Coal I — Smelting Talisman, Iron IV — броню Golem, Diamond II — Speckled-экипировку. Рецепты Minion не показаны.',
      view: early, columns: ['Коллекция', 'Тир'], rows: early.items.map(i => [i.name, i.chip?.text || '—']) });
    sections.push({ kind: 'table', news: 'remastered', title: 'Что изменилось в ранней добыче (0.28)',
      note: 'Сверено с вики и ресурсом Hypixel 0.28.0.0. Строки про Pure Ore и цены NPC взяты из Alpha-поста: на релизе числа могли сдвинуться, страница Pure Ore на вики ещё не обновлена.',
      columns: ['Что', 'Как теперь'],
      rows: [
        ['Golemforge', 'Бывшая Gold Mine: Copper, Iron и Gold Mine открываются по Chapters у Golemsmith Gabriel, Chapter III даёт доступ в Deep Caverns'],
        ['Deep Caverns', 'Четыре слоя: Lapis Quarry, Redstone Caverns, Slimehill, Diamond Reserve. Chapter IV открывает Dwarven Mines без требования по Mining'],
        ['Gunpowder Mines', 'Убраны; коллекция Gunpowder остаётся'],
        ['Smelting Talisman', 'Заменил чары Smelting Touch: сам плавит руду, включается и выключается; нужен до перехода на Golemforge'],
        ['Golemheart', 'Ripper (Copper Ingot II) и Extractor (Gold Ingot II) добывают Golemheart Chamber; 9 штук собираются в Reassembled Golemheart для магазина Golemforge'],
        ['Pure Ore', 'Alpha: Pure Coal, Iron, Gold, Emerald и Diamond по 4 вместо 5; Pure Redstone 16–20 Redstone Dust, Pure Lapis 16–36 Lapis Lazuli'],
        ['Цены NPC', 'Alpha: Iron Ingot 3, Emerald 6, Lapis Lazuli 0,5 монеты'],
        ['Mining Speed', 'Ванильные кирки: Wooden +25, Stone +50, Iron +80, Gold +150, Diamond +100. Prospector Armor получил Mining Fortune +5 и Mining Speed +5; Reforge Stones требуют Mining V'],
      ] });

    sections.push({
      kind: 'checklist', title: 'Crystal Hollows: кристаллы для Crystal Nucleus',
      view: nucleusView(NUCLEUS_CRYSTALS, cr, nucleusRuns),
      note: tx`Nucleus пройден ${fmt(nucleusRuns)} ${plural(nucleusRuns, 'раз', 'раза', 'раз')}. Кристаллы сбрасываются после каждого прохождения, поэтому «найден» — это текущий заход.`,
      items: NUCLEUS_CRYSTALS.map(([k, n, where]) => ({
        text: tx`${n} Crystal${cr[k]?.placed ? tx` · поставлен ${fmt(cr[k].placed)} ${plural(cr[k].placed, 'раз', 'раза', 'раз')}` : ''}`,
        done: cr[k]?.state === 'FOUND' || cr[k]?.state === 'PLACED',
        hint: where,
      })),
    });
    if (missing.length && nucleusRuns > 0) sections[sections.length - 1].note += tx` Для следующего захода не хватает: ${missing.map(x => x[1]).join(', ')}.`;
    const otherFound = OTHER_CRYSTALS.filter(([k]) => cr[k]?.state === 'FOUND').length;
    sections.push({
      kind: 'checklist', news: 'crystals', title: 'Другие кристаллы: для Perfect-гемов',
      view: otherCrystalsView(OTHER_CRYSTALS, cr),
      note: tx`Найдено ${otherFound} из ${OTHER_CRYSTALS.length}. Для Crystal Nucleus они не нужны: каждый кристалл уходит в Forge на один Perfect-гем (5 Flawless + 1 Crystal, 20 ч, HotM 5). В Mineshaft нужного типа кристалл появляется с шансом 25%, забрать его может только тот, кто нашёл шахту.`,
      items: OTHER_CRYSTALS.map(([k, n, where]) => ({
        text: tx`${n} Crystal${cr[k]?.found ? tx` · найден ${fmt(cr[k].found)} ${plural(cr[k].found, 'раз', 'раза', 'раз')}` : ''}`,
        done: cr[k]?.state === 'FOUND',
        hint: where,
        item: `PERFECT_${n.toUpperCase()}_GEM`,
      })),
    });

    sections.push(...cg.sections);

    // Ивенты майнинга: живой блок (сайт сам берёт /v1/mining-events) и что даёт каждый ивент
    sections.push({ kind: 'miningEvents', news: 'events', title: 'Ивенты майнинга сейчас',
      note: 'Ивенты идут каждые 20 минут, у каждого лобби своё расписание. Цифры — по лобби, где сейчас есть игроки с модами.' });
    sections.push({
      kind: 'table', title: 'Что дают ивенты и что делать',
      columns: ['Ивент', 'Где · сколько', 'Что даёт', 'Что делать'],
      view: eventsView(MINING_EVENTS),
      rows: [
        ...MINING_EVENTS.map(e => [e.name, e.min ? tx`${e.where} · ${e.min} мин` : tx`${e.where} · случайно`, e.gives, e.todo]),
        [cell('Gone with the Wind', { tone: 'muted' }), cell('Убран в августе 2026', { tone: 'muted' }), cell('Вместо него погода: Breeze и Mist, каждый час с XX:35 до XX:55', { tone: 'muted' }), cell('—', { tone: 'muted' })],
      ],
      note: 'Предметы с ивентов: Mining Exp Boost, книга Flowstate I, Dwarven O\'s Ore Oats, Dwarven Treasure и Titanium Minecart. Mining Fiesta — событие мэра Cole: идёт ли она и будет ли в следующий срок, видно в блоке выше.',
    });

    // Fossil Excavator: открытие Suspicious Scrap, формы окаменелостей, выгода
    const fossil = fossilSections(m, ctx);
    sections.push(...fossil.sections);
    next.push(...fossil.next);

    // Заработок: методы из модуля цен с тегом «Добыча»
    const methods = (ctx.analysis?.methods || []).filter(x => x.tag === 'Mining' || /gem|forge|mining/i.test(x.id || ''));
    // Доход считается продажей на Bazaar и аукционе: Ironman, Stranded и Bingo туда не продают — блок не показываем
    if (!noMarket(ctx)) sections.push({
      kind: 'table', title: 'Заработок добычей',
      note: 'Доход по живым ценам Bazaar и аукциона, если модуль цен уже посчитал. Ориентиры — при хорошей экипировке.',
      columns: ['Способ', 'Монет в час', 'Как'],
      view: methodsBlock(ctx, methods, [], [
        ...(!methods.length ? [
          { title: 'Гемы в Crystal Hollows', icon: 'FLAWLESS_JADE_GEM', text: '5–12 млн/ч: Divan’s Drill + броня Divan, жилы Jade/Amber/Topaz, продажа Flawless на Bazaar.' },
          { title: 'Forge', icon: 'DRILL_ENGINE', text: 'Пассивно: все слоты Forge заняты выгодным рецептом (см. «Заработок» → Forge).' },
        ] : []),
        { title: 'Glacite и Umber/Tungsten', icon: 'GLACITE', text: 'Glacite Tunnels с Glacite Golem; продавай Enchanted-формы на Bazaar. Доход зависит от цен.' },
        { title: 'Mineshafts', icon: 'TUNGSTEN_KEY', text: 'Frozen Corpse: гемы, Suspicious Scrap, Plate, ключи и Caged Wisp; Shattered Locket не продаётся.' },
      ]).view,
      rows: [
        ...methods.map(x => [x.title, x.coinsPerHour ? short(x.coinsPerHour) : x.range ? tx`${x.range[0]}–${x.range[1]} млн` : '—', x.detail || x.desc || '']),
        ...(!methods.length ? [
          ['Гемы в Crystal Hollows', '5–12 млн', 'Divan’s Drill + броня Divan, жилы Jade/Amber/Topaz, продажа Flawless на Bazaar'],
          ['Forge', 'пассивно', 'Все слоты Forge заняты выгодным рецептом (см. «Заработок» → Forge)'],
        ] : []),
        ['Glacite и Umber/Tungsten', 'зависит от цен', 'Glacite Tunnels с Glacite Golem; продавай Enchanted-формы на Bazaar'],
        ['Mineshafts', 'зависит от цен', 'Frozen Corpse: гемы, Suspicious Scrap, Plate, ключи и Caged Wisp; Shattered Locket не продаётся'],
      ],
    });

    const status = lvl >= 10 && potm >= 10 && !locked.length && unfinished.length === 0 ? 'done' : lvl === 0 ? 'start' : 'progress';
    const sumParts = [tx`HotM ${lvl}/10`, tx`Core ${potm}/10`];
    if (skill) sumParts.unshift(tx`Mining ${skill.level}`);
    const free = avail.MITHRIL + avail.GEMSTONE + avail.GLACITE;
    if (free > 1_000_000) sumParts.push(tx`${short(free)} Powder не вложено`);
    return {
      summary: sumParts.join(' · '),
      status,
      level: { label: 'Heart of the Mountain', value: lvl, max: 10 },
      next: topNext(next),
      sections,
    };
  },
};
