// Dungeons, слееры, Crimson Isle и Kuudra.
import { GEAR_LADDERS as LADDERS, isClassWeapon } from '../../../catalog/gear.js';
import { KUUDRA_TIERS, KUUDRA_EMISSARY, floorAccessoryPower } from '../../../catalog/armor.js';
import { MASTER_REQ, FLOOR_REQ } from '../../../catalog/nodes/progress.js';
import { fmtCoins, fmtNum, plural, hasItem, accPower } from '../util.js';
import { BELTS, dojoState } from '../../../guides/crimson-data.js';
import { masterReadiness } from '../../../calc/power.js';
import { slayerPlan, VERDICT_RU, secText, fightText, lateText, lackText, timesText, daggersFor, daggerNames, pairTooEarly, DAGGER_PAIRS } from '../../../calc/slayer-ready.js';
import { QUEST_COST, SLAYER_BOSSES, slayerDamageRule, DAGGER_LINES } from '../../../calc/slayer-bosses.js';
import { kitText, kitUse } from '../../../calc/kit.js';
import { timecharmStatus, riftItems } from '../../../rift/index.js';
import { ownKuudraSet, kuudraSetName } from './kuudra-upgrade.js';
import { weaponRoute, classLadder, malikFirst, firstWeaponLine } from './gear.js';
import { needsFromItem } from '../../../plan/derive.js';
import { ru } from '../../../../i18n/msg.js';
import { tx } from '../../../../i18n/msg.js';

// Уровни Catacombs для этажей — справочник (catalog/nodes/progress.js); этаж открывается и победой на предыдущем
export { MASTER_REQ, FLOOR_REQ };
export { KUUDRA_TIERS };
// Полный опыт идёт выбранному классу, за классы сокомандников — по сниженной ставке (вики Dungeoneering); класс меняют в стартовой комнате (вики Catacombs)
const CLASS_XP = 'В стартовой комнате выбери класс, который качаешь: полный опыт получает только он';
const SLAYER_ORDER = ['zombie', 'spider', 'wolf', 'enderman', 'blaze', 'vampire'];
const SLAYER_WHERE = {
  zombie: 'Hub → Graveyard или Crypts',
  spider: "Spider's Den → Arachne's Burrow",
  wolf: 'Hub → Ruins или Howling Cave в Парке',
  enderman: 'The End → Dragon\'s Nest / Void Sepulture',
  blaze: 'Crimson Isle → Smoldering Tomb и Stronghold',
  vampire: 'Rift → Stillgore Château',
};
// Дорога к Stillgore Château (вики: Barrier Street, Photon Pathway, Stillgore Château)
const CASTLE_WAY = 'Barrier Street (нужно от 10:00 Rift Time) → паркур Photon Pathway (или 150 000 Motes у Phaser) → поговори с Deer';
const CASTLE_ROUTE = ru`Путь: ${CASTLE_WAY}`;
// Таймчармы по порядку до Globulate: он открывает Barrier Street, дорогу к замку и Vampire Slayer
const CASTLE_CHAIN = ['wyldly_supreme', 'mirrored', 'chicken_n_egg', 'citizen', 'lazy_living', 'slime'];

/** Шаг Vampire Slayer, пока уровень 0: сам квест, если замок открыт, иначе — что сделать в Rift, чтобы до него дойти */
function vampireStart(ctx, sl, add) {
  const charms = timecharmStatus(ctx.m.rift || {}, riftItems(ctx.m));
  const chain = CASTLE_CHAIN.map(t => charms.find(c => c.type === t)).filter(Boolean);
  const left = chain.filter(c => !c.secured);
  // Maddox в замке не даст квест без победы над Sven Packmaster T3
  const svenT3 = Object.entries(ctx.m.slayers?.wolf?.kills || {}).some(([t, k]) => Number(t) >= 3 && k > 0);
  const svenLine = svenT3 ? [] : ['Сначала убей Sven Packmaster T3: без него Maddox не даст квест вампира'];
  if (!left.length) {
    add({
      id: 'slayer-vampire', cat: 'Slayers', priority: 68, effort: 'часы',
      title: ru`Начни ${sl.name} (${sl.ru}): сейчас уровень 0`,
      why: 'Вампир-слеер (Rift) даёт постоянные статы и предметы Rift. Пять уровней качаются за пару вечеров и добавляют SkyBlock XP.',
      how: [...svenLine, CASTLE_ROUTE, 'Квест у Maddox в Stillgore Château, стоит Motes, а не монеты: 2 000 за T1', 'Нужен Steak Stake, чтобы добить босса'],
      payoff: 'Статы и SkyBlock XP',
      items: ['STEAK_STAKE'],
      link: 'slayers',
    });
    return;
  }
  const first = left[0];
  add({
    id: 'slayer-vampire', cat: 'Rift', priority: 52, effort: 'долго',
    title: ru`Vampire Slayer: сначала открой Stillgore Château в Rift`,
    why: ru`Вампиры живут в замке Stillgore, а дорогу к нему открывает Globulate Timecharm. До него ${left.length === 1 ? 'остался 1 таймчарм' : ru`осталось ${left.length} ${plural(left.length, 'таймчарм', 'таймчарма', 'таймчармов')}`}: ${left.map(c => c.name).join(' → ')}.`,
    how: [
      first.inBag ? ru`${first.name} уже у тебя: поставь его в Rift Gallery у Elise` : ru`Сейчас: ${first.name} (${first.areaName}). ${first.how}`,
      'Таймчарм засчитывается, когда стоит в Rift Gallery (телепорт в Wizard Tower Rift)',
      ru`После Globulate Timecharm: ${CASTLE_WAY}`,
      ...svenLine,
    ],
    payoff: 'Доступ к Vampire Slayer, новые зоны Rift',
    link: 'rift',
    guide: { id: 'rift', title: 'Rift' },
  });
}

/** Какие предметы из лестниц открывает данный уровень слеера. Оружие для Dungeons — только своего пути и по требованию самой вещи: лучнику
 * Enderman Slayer 5 открывает Juju Shortbow, берсерку — нет */
function unlocksAt(ctx, slayer, level) {
  const out = [], route = weaponRoute(ctx);
  for (const l of LADDERS.ladders) {
    if (isClassWeapon(l)) {
      if (l.id === route) for (const id of classLadder(ctx, l).tiers.flatMap(t => t.ids)) if (needsFromItem(id)?.includes(`slayer:${slayer}:${level}`)) out.push(ctx.name(id));
    } else for (const t of l.tiers) if (t.req?.slayer === slayer && t.req.level === level) out.push(t.name);
  }
  return out;
}

// Master Stars падают только с боссов M3–M7: First — M3 (The Professor), … Fifth — M7 (Necron). На M1–M2 их нет.
const MASTER_STAR_IDS = { 3: 'FIRST_MASTER_STAR', 4: 'SECOND_MASTER_STAR', 5: 'THIRD_MASTER_STAR', 6: 'FOURTH_MASTER_STAR', 7: 'FIFTH_MASTER_STAR' };
const MASTER_STAR_BY_FLOOR = { 3: 'First Master Star', 4: 'Second Master Star', 5: 'Third Master Star', 6: 'Fourth Master Star', 7: 'Fifth Master Star' };

/** Accessory Power заметно ниже того, что вики советует на обычный этаж f, — строка об этом, иначе null */
export function floorPower(ctx, f) {
  const ap = floorAccessoryPower(f), mp = accPower(ctx);
  return ap && mp && mp < ap.mp * 0.9 ? ru`Accessory Power у тебя ${fmtNum(mp)}, а вики советует ${ap.at === f ? tx`на F${f}` : ru`уже на F${ap.at}`} около ${fmtNum(ap.mp)}: добери аксессуары` : null;
}
/** Чем готовиться к обычному этажу f: превращение своих вещей у Malik и Accessory Power */
const floorPrep = (ctx, f) => [malikFirst(ctx), floorPower(ctx, f)].filter(Boolean);

export function dungeonRules(ctx, add) {
  const d = ctx.m.dungeons;
  if (!d) return;
  const cata = d.catacombs.level;
  const mf = d.masterFloors || {};
  const f7 = Number(d.floors?.['7'] || 0);
  // M-этаж открыт, если хватает уровня Catacombs И пройден предыдущий этаж (M1 — после F7, M2 — после M1, …)
  const doneM = f => Number(mf[String(f)]) > 0;
  const unlocked = [];
  for (const [f, r] of Object.entries(MASTER_REQ).map(([f, r]) => [Number(f), r]).sort((a, b) => a[0] - b[0])) {
    if (cata < r || (f === 1 ? !(f7 > 0) : !doneM(f - 1))) break;
    unlocked.push(f);
  }
  const notDone = unlocked.filter(f => !doneM(f));

  if (f7 > 0 && notDone.length) {
    const next = notDone[0];
    const r = masterReadiness(ctx.m, next, ctx.power);
    const gaps = r.checks.filter(c => !c.ok).map(c => c.text);
    const ehpLine = r.ehp ? ru` EHP в данже примерно ${fmtNum(r.ehp)}.` : '';
    // M1 и M2 — ступенька: опыта меньше, чем на F7 (10k и 15k против 30k). Смысл в том, что они открывают M3, где начинаются
    // Master Stars и опыт больше, чем на F7. О деньгах не говорим: заход короче, и в час они не беднее F7 — это считает «Заработок»
    const stepping = next <= 2;
    const why = stepping
      ? ru`Catacombs ${cata}, F7 пройден ${f7} ${plural(f7, 'раз', 'раза', 'раз')}. M${next} даёт меньше опыта Catacombs, чем F7 (${next === 1 ? '10 000' : '15 000'} против 30 000). Его проходят ради доступа к M3: Master Stars падают начиная с M3, и опыта там уже больше, чем на F7.`
      : ru`Catacombs ${cata}, M${next - 1} пройден. M${next} даёт больше опыта Catacombs, чем F7, и ценный лут: ${MASTER_STAR_BY_FLOOR[next] ? tx`${MASTER_STAR_BY_FLOOR[next]}, ` : ''}Recombobulator 3000, дорогие книги.`;
    if (r.verdict === 'early') {
      add({
        id: 'dungeon-master-prep', cat: 'Dungeons', priority: 60, effort: 'долго',
        title: ru`Подготовься к M${next}: сейчас рано`,
        why: ru`Уровень Catacombs уже позволяет зайти на M${next}, но по снаряжению пока рано: мобы и боссы там намного крепче, чем на F${next}.${ehpLine} ${stepping ? 'Пока выгоднее фармить F7: он даёт больше опыта, чем M1 и M2.' : ru`Пока выгоднее фармить M${next - 1}, где ты уже проходишь.`}`,
        how: [malikFirst(ctx), ...gaps.map(g => ru`Не хватает: ${g}`), stepping ? 'Продолжай F7 на S+ и закрывай шаги по Accessory Power и снаряжению выше' : ru`Продолжай M${next - 1} и закрывай шаги по Accessory Power и снаряжению выше`].filter(Boolean),
        calc: ru`Готовность к M${next} примерно ${Math.round(r.score * 100)}%`,
        link: 'dungeons',
      });
    } else {
      add({
        id: 'dungeon-master', cat: 'Dungeons', priority: r.verdict === 'ready' ? (stepping ? 70 : 84) : (stepping ? 58 : 66), effort: 'часы',
        title: unlocked.some(doneM) ? ru`Пройди M${next}: следующий открытый этаж Master Mode` : ru`Начни Master Mode с M${next}`,
        why: why + ehpLine,
        how: [
          malikFirst(ctx), ...gaps.map(g => ru`Подтяни: ${g}`),
          ru`Dungeon Hub → Party Finder (или вход в Catacombs) → выбери Master Mode, этаж M${next}`,
          ru`Механики те же, что на F${next}, но мобы и боссы сильнее`,
          'На первых заходах помогает Kismet Feather для перекрутки сундука',
        ].filter(Boolean),
        calc: ru`Готовность к M${next} примерно ${Math.round(r.score * 100)}%${r.verdict === 'ready' ? ': снаряжение подходит' : ': почти готов'}`,
        items: [next >= 3 ? MASTER_STAR_IDS[next] : 'RECOMBOBULATOR_3000', 'KISMET_FEATHER'],
        payoff: stepping ? 'Доступ к M3 и Master Stars' : 'Больше опыта Catacombs и доход с сундуков',
        link: 'dungeons',
      });
    }
  }

  if (cata < 50 && f7 > 0) {
    const next = Object.entries(MASTER_REQ).find(([, r]) => r > cata);
    const target = next ? next[1] : Math.min(50, cata + 1);
    // один уровень этаж не откроет: на M4 нужна ещё победа на M3, и пока её нет, спешить с уровнем незачем
    const winFirst = next && +next[0] > 1 && !doneM(+next[0] - 1) ? +next[0] - 1 : 0;
    const left = Math.max(0, (d.catacombs.xpForNext || 0) - (d.catacombs.xpCurrent || 0));
    // фармить зовём на этаж, который уже пройден: открытый, но «рано» (шаг «Подготовься к M4» рядом) — не лучший опыт
    const farmM = [7, 6, 5, 4, 3].find(doneM);
    add({
      id: 'dungeon-cata', cat: 'Dungeons', priority: next && !winFirst ? 72 : 55, effort: 'долго',
      title: ru`Качай Catacombs до ${target}${!next ? '' : winFirst ? ru`: нужно для M${next[0]}` : ru`: откроет M${next[0]}`}`,
      why: ru`Сейчас ${cata} (${Math.round((d.catacombs.progress || 0) * 100)}% до ${cata + 1}, осталось ${fmtNum(left)} опыта). Каждый уровень Catacombs усиливает всё данж-снаряжение${!next ? '' : winFirst ? ru`, а для M${next[0]} нужны и уровень ${next[1]}, и победа на M${winFirst}` : ru`, а ${next[1]} открывает новый Master-этаж`}.`,
      how: [
        malikFirst(ctx),
        farmM ? ru`Лучший опыт сейчас: M${farmM} на S+ (если хватает снаряжения)` : 'Лучший опыт сейчас: F7 на S+ (M1 и M2 дают меньше опыта, чем F7)',
        CLASS_XP,
      ].filter(Boolean),
      payoff: next && !winFirst ? ru`Доступ к M${next[0]}` : 'Сильнее данж-снаряжение',
      link: 'dungeons',
    });
  } else if (!f7) {
    // До F7 — по одному этажу: следующий непройденный этаж и уровень Catacombs, который его открывает
    const doneF = Object.entries(d.floors || {}).filter(([f, n]) => Number(f) >= 1 && Number(n) > 0).map(([f]) => Number(f));
    const best = doneF.length ? Math.max(...doneF) : 0;
    const nextF = best + 1;
    const need = FLOOR_REQ[nextF];
    const combat = ctx.m.skills?.combat?.level ?? 99;
    const left = Math.max(0, (d.catacombs.xpForNext || 0) - (d.catacombs.xpCurrent || 0));
    const gearLine = 'Нужны броня и оружие под этаж: каждая смерть режет счёт (Score) и опыт';
    if (cata === 0 && !best && combat < 15) {
      // Вход в данжи закрыт: путь к нему — Combat 15 (шаг скилла), отдельный шаг Catacombs не нужен
    } else if (cata < need) {
      add({
        id: 'dungeon-cata', cat: 'Dungeons', priority: cata < 5 ? 48 : 56, effort: 'часы',
        title: ru`Качай Catacombs до ${need}: откроет F${nextF}`,
        why: ru`Сейчас Catacombs ${cata}, осталось ${fmtNum(left)} опыта до ${cata + 1}. ${best ? ru`Пройден F${best}` : 'Этажи ещё не пройдены'}: F${nextF} пускает с Catacombs ${need}.`,
        how: [
          best ? ru`Повторяй F${best}: чем выше ранг (S, S+), тем больше опыта`
            : ctx.mode?.id === 'bingo' ? 'Начни с Entrance: вход в Dungeon Hub, группа на Bingo не нужна'
              : 'Начни с Entrance: вход в Dungeon Hub, группа через Party Finder (в одиночку пускают после F3: Saul\'s Recommendation отдать Mort)',
          ...floorPrep(ctx, nextF),
          best ? '' : firstWeaponLine(ctx),
          gearLine,
          CLASS_XP,
        ].filter(Boolean),
        payoff: ru`Доступ к F${nextF}`,
        link: 'dungeons',
      });
    } else {
      add({
        id: 'dungeon-cata', cat: 'Dungeons', priority: 56, effort: 'часы',
        title: best ? ru`Пройди F${nextF}: следующий этаж Catacombs` : ru`Начни Dungeons: пройди F1`,
        why: ru`Catacombs ${cata} уже пускает на F${nextF}. Новый этаж даёт больше опыта Catacombs и новый лут.`,
        how: [
          ...floorPrep(ctx, nextF),
          ru`Dungeon Hub → Party Finder (или вход в Catacombs) → F${nextF}`,
          gearLine,
          CLASS_XP,
        ],
        payoff: ru`Опыт Catacombs и лут F${nextF}`,
        link: 'dungeons',
      });
    }
  }

  // выбранным классом игрок и так играет: «подтянуть» — про остальные
  const weak = Object.entries(d.classes || {}).filter(([k, c]) => c.level < cata - 8 && k !== d.selectedClass);
  if (weak.length) {
    add({
      id: 'dungeon-classes', cat: 'Dungeons', priority: 34, effort: 'долго',
      title: ru`Подтяни отстающие классы: ${weak.map(([, c]) => tx`${c.name} ${c.level}`).join(', ')}`,
      why: ru`Средний уровень классов ${d.classAverage.toLocaleString('ru-RU', { maximumFractionDigits: 1 })}. Он нужен для достижений и SkyBlock XP, а в группе иногда не хватает именно этого класса.`,
      how: [
        (() => { // этажи, которые игрок уже проходит: F5–F7 или M1 советовать тому, кто дальше F4 не был, нельзя
          const topF = [7, 6, 5, 4, 3, 2, 1].find(f => Number(d.floors?.[f] || 0) > 0);
          return topF ? ru`Играй отстающим классом на этажах, которые ты уже проходишь (до F${topF})` : 'Играй отстающим классом на этажах, которые ты уже проходишь';
        })(),
        'В Party Finder ищи группы, где нужен этот класс',
      ],
    });
  }
}

// Как сказать, во что одеться: сохранённый набор игры, если он почти не хуже лучшего, иначе — лучший набор целиком
function wearLine(t, inner = false) { // inner — продолжение фразы «Для T2: надень…»: своим шаблоном, чтобы у текста остался ключ перевода
  if (!t?.best) return null;
  const sv = t.saved?.[0];
  const rank = { easy: 3, ok: 2, hard: 1, no: 0 };
  if (sv?.loadout?.name && rank[sv.verdict] >= rank[t.best.verdict] && sv.f.ttk <= t.best.f.ttk * 1.25) {
    return inner ? ru`надень свой набор «${sv.loadout.name}» и возьми ${sv.weapon.name}` : ru`Надень свой набор «${sv.loadout.name}» и возьми ${sv.weapon.name}`;
  }
  return inner ? ru`надень: ${kitText(t.best)}` : ru`Надень: ${kitText(t.best)}`;
}
/** Что в этом наборе включать самому (Soulcry, бонус Final Destination, Enrage): без этого урон ниже расчётного */
function useLine(key, t) {
  const use = kitUse(t?.best, SLAYER_BOSSES[key]?.types);
  return use.length ? ru`В бою включай сам: ${use.join('; ')}` : null;
}
/** «С кинжалами T2 по твоим статам: тяжело, не хватает урона» — расчёт так, будто пара уже есть */
function t2Line(plan) {
  const h = plan?.tiers?.[1]?.hypo;
  if (!h) return null;
  const lack = h.lack?.length ? ru`, не хватает ${lackText(h.lack, true)}` : '';
  return ru`С кинжалами T2 по твоим статам: ${VERDICT_RU[h.verdict] || h.verdict}${lack}. Подробно по каждому тиру — в гайде`;
}
const DAGGERS_TEXT = 'Firedust Dagger (Ashen и Auric) и Twilight Dagger (Spirit и Crystal)';
const DAGGER_CRAFT = { FIREDUST_DAGGER: 'Firedust — 30 Silver Magmafish и 1 Molten Powder', MAWDUST_DAGGER: 'Twilight — 5 Enchanted Sulphur и 1 Molten Powder' };

export function slayerRules(ctx, add) {
  const s = ctx.m.slayers || {};
  const { slayerBossXp, slayerBossXpType, slayerHighestTier } = ctx.data;
  const kit = typeof ctx.kit === 'function' ? ctx.kit() : null;
  const aatrox = (ctx.mayorPerks || []).includes('Slayer XP Buff');

  for (const key of SLAYER_ORDER) {
    const sl = s[key];
    if (!sl) continue;
    if (sl.level >= sl.maxLevel) continue;
    const bossXp = slayerBossXpType[key] || slayerBossXp;
    const maxTier = slayerHighestTier[key] || 4;
    const costs = QUEST_COST[key] || QUEST_COST.default;
    let plan = null;
    if (key !== 'vampire') { try { plan = slayerPlan(ctx.m, key, kit, bossXp); } catch { plan = null; } }
    const doneTiers = Object.entries(sl.kills || {}).filter(([, k]) => k > 0).map(([t]) => Number(t));
    const top = doneTiers.length ? Math.max(...doneTiers) : 0;
    const left = Math.max(0, (sl.xpForNext || 0) - (sl.xp || 0));
    const unlocks = unlocksAt(ctx, key, sl.level + 1);

    // Blaze до 2 уровня: T2+ без кинжалов не пробить, а кинжалы берутся в руки только со 2 уровня
    if (key === 'blaze' && sl.level < 2) {
      if (plan?.prereq) continue; // Blaze ещё закрыт: сначала Voidgloom T3 — это шаг Enderman
      const xp2 = (ctx.data.slayerXp?.blaze || [])[1] || 30;
      const need = Math.max(1, Math.ceil((xp2 - (sl.xp || 0)) / bossXp[0]));
      const t1 = plan?.tiers?.[0];
      const calc = !t1?.best || t1.verdict === 'proven' ? '' // уже проходит — оценка не нужна
        : ['easy', 'ok'].includes(t1.verdict) ? ru` По твоим статам T1 ${VERDICT_RU[t1.verdict]}: босс с демонами умирает примерно за ${secText(t1.ttk)}.`
          : ru` По твоим статам T1 ${VERDICT_RU[t1.verdict]}: подтяни урон или Health.`;
      const daggers = ['FIREDUST_DAGGER', 'MAWDUST_DAGGER'];
      const daggerCost = daggers.reduce((sum, id) => sum + ctx.price(id), 0), early = pairTooEarly(plan?.tiers?.[1]);
      add({
        id: 'slayer-blaze', cat: 'Slayers', priority: 82, effort: 'часы',
        title: ru`Inferno Demonlord (Blaze): ${need} ${plural(need, 'босс', 'босса', 'боссов')} T1 до 2 уровня`,
        why: ru`Blaze-слеер у тебя ${sl.level} уровня. С T2 у босса Hellion Shield: без кинжала с нужной Attunement урон режется на 99%, а кинжалы открываются на 2 уровне.${calc}`,
        how: [
          wearLine(t1), useLine(key, t1),
          ctx.mode?.id === 'island' ? ru`Квест T1 у Maddox the Slayer (${fmtCoins(costs[0])}), бой на своём острове` : ru`Квест T1 у Maddox the Slayer (${fmtCoins(costs[0])}), бой в ${SLAYER_WHERE.blaze}`,
          early ? ru`На 2 уровне откроются ${DAGGERS_TEXT}, но T2 и с ними пока не потянуть: сначала подтяни ${lackText(early.lack)}, потом бери пару${ctx.market && daggerCost ? ru` (сейчас ~${fmtCoins(daggerCost)} за оба)` : ''}`
            : !ctx.market ? ru`На 2 уровне скрафти ${DAGGERS_TEXT}: два кинжала закрывают все четыре Attunement` : ru`На 2 уровне купи на Auction House или скрафти ${DAGGERS_TEXT}: два кинжала закрывают все четыре Attunement${daggerCost ? ru` (сейчас ~${fmtCoins(daggerCost)} за оба)` : ''}`,
          early ? null : t2Line(plan),
          'Крафт: Firedust — 30 Silver Magmafish и 1 Molten Powder, Twilight — 5 Enchanted Sulphur и 1 Molten Powder; ПКМ меняет Attunement, цвет должен совпадать со щитом',
        ].filter(Boolean),
        payoff: 'Кинжалы для T2+, статы, SkyBlock XP',
        items: daggers,
        link: 'slayers',
      });
      continue;
    }

    if (sl.level === 0 && key === 'vampire') { vampireStart(ctx, sl, add); continue; }
    if (plan?.prereq && sl.level === 0) continue; // босс ещё закрыт: его откроет шаг предыдущего слеера

    // Blaze 2+ без кинжалов: главное — кинжалы. Уже есть (любая ступень по своему уровню, в любом хранилище), T2 не потянуть и с ними или оружия не видно — совет лишний
    const t2 = key === 'blaze' && plan?.tiers[1]?.verdict === 'no-weapon' && plan.tiers[1].hypo && !pairTooEarly(plan.tiers[1]) ? plan.tiers[1].hypo : null;
    const { pair, need: noDagger } = t2 ? daggersFor(2, id => hasItem(ctx, id), sl.level, DAGGER_PAIRS.indexOf(t2.pair)) : { need: [] };
    if (noDagger.length) {
      const one = noDagger.length === 1 ? ctx.name(noDagger[0]) : null, simple = pair === DAGGER_PAIRS[0], [ashen, spirit] = daggerNames(pair);
      add({
        id: 'slayer-blaze', cat: 'Slayers', priority: 80, effort: 'минуты',
        title: one ? ru`Возьми второй кинжал для Inferno Demonlord T2+: ${one}` : 'Возьми кинжалы для Inferno Demonlord T2+',
        why: one ? ru`Щит босса по очереди требует все четыре Attunement, а с одним кинжалом половину боя проходит только 1% урона. Не хватает ${one}: он закрывает ${DAGGER_LINES.find(l => l.ids.includes(noDagger[0])).attune.join(' и ')}.`
          : ru`Кинжалы открыты с Blaze Slayer ${pair.level}, а без них по T2+ проходит только 1% урона. Нужны оба: ${ashen} (Ashen и Auric) и ${spirit} (Spirit и Crystal).`,
        how: [tx`${ctx.market ? 'Купи на Auction House или скрафти' : 'Скрафти'}: ${simple ? noDagger.map(id => DAGGER_CRAFT[id]).join(', ') : pair.craft}`, simple ? null : 'С парой послабее T2 пока не потянуть', 'ПКМ меняет Attunement, щит босса меняется каждые 8 ударов', t2Line(plan)].filter(Boolean),
        payoff: 'Доступ к T2–T4',
        items: noDagger, ...(ctx.market ? { cost: noDagger.reduce((n, id) => n + ctx.price(id), 0) } : {}),
        link: 'slayers',
      });
      continue;
    }

    const farm = plan?.farm || null;
    const tier = Math.min(maxTier, farm?.tier || Math.max(1, top));
    const bosses = Math.ceil(left / bossXp[tier - 1]);
    const questCost = bosses * (costs[tier - 1] || 0);
    // Stranded: босса зовут на своём острове — Maddox вызывается через Island NPCs (вики Stranded/NPCs)
    const how = [ctx.mode?.id === 'island' ? 'Где: свой остров — Maddox the Slayer вызывается через SkyBlock Menu → Island NPCs' : ru`Где: ${SLAYER_WHERE[key]}`];
    if (farm && farm.verdict !== 'proven') how.push(...[wearLine(farm), useLine(key, farm)].filter(Boolean));
    else if (farm?.saved?.[0]?.loadout?.name) how.push(ru`Из твоих наборов сюда лучше всего подходит «${farm.saved[0].loadout.name}»`);
    const nx = plan?.next;
    let nextNote = '';
    if (nx && nx.tier <= maxTier) {
      const mult = bossXp[nx.tier - 1] / bossXp[tier - 1];
      const nb = Math.ceil(left / bossXp[nx.tier - 1]);
      const bossesText = ru`~${fmtNum(nb)} ${plural(nb, 'босс', 'босса', 'боссов')}`;
      // Опыт в час, если побеждать стабильно, и с нынешним шансом победы (с учётом своих попыток)
      const ifWin = farm?.xpHour && nx.xpHourIfWin ? nx.xpHourIfWin / farm.xpHour : null;
      const late = lateText(nx);
      const worthNow = !late && farm?.xpHour && nx.xpHour && nx.xpHour > farm.xpHour * 1.1;
      const cl = ctx.m.skills?.combat?.level || 0;
      if (!nx.open && nx.needLevel > sl.level) nextNote = ru` T${nx.tier} откроется на ${nx.needLevel} уровне.`;
      else if (!nx.open && nx.needCombat > cl) nextNote = ru` T${nx.tier} откроется на Combat ${nx.needCombat}.`;
      // тир выше открыт, но бой на нём не оценить (оружия под босса в профиле не видно): сказать, сколько он сэкономит
      else if (pairTooEarly(nx)) {
        nextNote = ru` T${nx.tier} даёт ${timesText(mult)} больше опыта за босса, но и с парой кинжалов его пока не потянуть: не хватает ${lackText(nx.hypo.lack, true)}.`;
        const { need } = nx.hypo, cost = ctx.market ? need.reduce((n, id) => n + ctx.price(id), 0) : 0;
        how.push(ru`Для T${nx.tier} сначала подтяни ${lackText(nx.hypo.lack)}, потом бери ${need.map(id => ctx.name(id)).join(' и ')}${cost ? ru` (сейчас ~${fmtCoins(cost)})` : ''}`);
      } else if (nx.verdict === 'no-weapon' && nx.tier > tier && nb < bosses) nextNote = ru` T${nx.tier} уже открыт: ${bossesText} вместо ${fmtNum(bosses)}, если потянешь его по урону.`;
      else if (nx.verdict === 'hard' || nx.verdict === 'no') {
        const perBoss = ru`${timesText(mult)} больше опыта за босса`, gain = ifWin && ifWin >= 1.2 ? ru`примерно ${timesText(ifWin)} больше опыта в час` : perBoss;
        const tries = nx.attempts ? ru`на T${nx.tier} пока ${nx.kills} ${plural(nx.kills, 'победа', 'победы', 'побед')} из ${nx.attempts} ${plural(nx.attempts, 'попытки', 'попыток', 'попыток')}` : null;
        const now = tries || ru`по твоим статам пока ${nx.verdict === 'hard' ? 'тяжело' : 'рано'}`;
        const but = late || (ifWin != null && ifWin < 1 ? ru`бой пока слишком долгий: по опыту в час T${tier} выгоднее` : null);
        nextNote = worthNow ? ru` Попробуй T${nx.tier}: ${gain} (${bossesText}), и даже с риском проиграть выходит быстрее.`
          : but ? ru` T${nx.tier} даёт ${perBoss}, но ${but}.${tries ? ru` Сейчас ${tries}.` : ''}`
            : ru` T${nx.tier} выгоднее, как только будешь побеждать стабильно: ${gain} (${bossesText}), но ${now}.`;
        if (nx.lack) {
          const { dps, trueDps } = SLAYER_BOSSES[key].tiers[nx.tier - 1], hits = trueDps ? ru`${fmtNum(dps)} урона и ${fmtNum(trueDps)} True Damage в секунду` : ru`${fmtNum(dps)} урона в секунду`;
          const lack = nx.lack.map(l => (l === 'damage' ? ru`урон (${fightText(nx.ttk)})` : ru`живучесть (без лечения продержишься около ${secText(nx.best.f.survive)}, у босса ${hits})`));
          how.push(ru`Для T${nx.tier} не хватает: ${lack.length > 1 ? ru`${lack[0]} и ${lack[1]}` : lack[0]}`);
        }
        // статов хватает, а попытки неудачные: дело не в вещах
        if (nx.failed) how.push(ru`Статов для T${nx.tier} хватает: разбери механики босса в гайде`);
        const w = nx.best ? wearLine(nx) : null;
        if (w && w !== wearLine(farm)) how.push(...[ru`Для T${nx.tier}: ${wearLine(nx, true)}`, useLine(key, nx)].filter(x => x && !how.includes(x)));
      }
    }
    const t5 = (tier === 5 || nx?.tier === 5) && sl.level >= 7 && slayerDamageRule(key)?.t5;
    if (t5) how.push(t5);
    how.push(doneTiers.length ? ru`Твои победы: ${doneTiers.map(t => tx`T${t}: ${sl.kills[t]}`).join(', ')}` : 'Начни с T1–T2, потом поднимай тир');
    if (aatrox) how.push('Сейчас мэр Aatrox: перк Slayer XP Buff даёт +25% опыта слееров');
    const tierWord = top > 0 && farm && farm.tier > top ? ru` T${tier} ты ещё не проходил, но по твоим статам это ${VERDICT_RU[farm.verdict]}, а опыта за босса больше.` : '';
    add({
      id: tx`slayer-${key}`, cat: 'Slayers', priority: 38 + (sl.maxLevel - sl.level) * 3 + (unlocks.length ? 10 : 0) + (aatrox ? 6 : 0), effort: bosses > 60 ? 'долго' : 'часы',
      title: tx`${sl.name} (${sl.ru}) ${sl.level} → ${sl.level + 1}: ~${fmtNum(bosses)} ${plural(bosses, 'босс', 'босса', 'боссов')} T${tier}`,
      why: ru`Осталось ${fmtNum(left)} опыта слеера${key === 'vampire' ? '' : ru`, квесты ~${fmtCoins(questCost)}`}.${tierWord}${unlocks.length ? ru` Откроет: ${unlocks.join(', ')}.` : ' Новый уровень даёт постоянные статы.'}${nextNote}`,
      how,
      payoff: unlocks.length ? ru`Новое снаряжение: ${unlocks.join(', ')}` : 'Постоянные статы',
      link: 'slayers',
    });
  }
}

export function crimsonRules(ctx, add) {
  const c = ctx.m.crimson;
  if (!c) return;
  const rep = Math.max(c.barbarianRep || 0, c.mageRep || 0);
  const k = c.kuudra || {};
  const total = KUUDRA_TIERS.reduce((s, t) => s + (k[t.key] || 0), 0);
  const unlocked = KUUDRA_TIERS.filter(t => rep >= t.rep);
  const highestDone = [...KUUDRA_TIERS].reverse().find(t => (k[t.key] || 0) > 0);
  const nextLocked = KUUDRA_TIERS.find(t => rep < t.rep);
  const farmTier = unlocked.filter(t => KUUDRA_TIERS.indexOf(t) <= (highestDone ? KUUDRA_TIERS.indexOf(highestDone) + 1 : 0)).pop() || KUUDRA_TIERS[0];

  if (!c.faction) {
    // Остров открывается с Combat 22: до него ведёт шаг Combat («Combat … → 22: откроет Crimson Isle»)
    if ((ctx.m.skills?.combat?.level ?? 99) < 22) return;
    add({
      id: 'crimson-faction', cat: 'Crimson Isle и Kuudra', priority: 60, effort: 'часы',
      title: 'Открой Crimson Isle и выбери фракцию',
      why: 'Фракция открывает Kuudra: Basic — по её сюжету, Hot и выше — за репутацию из её квестов.',
      how: ['На Crimson Isle ведёт лаунчпад в глубине Spider\'s Den (нужен Combat 22)', 'Поговори с Elle и начни её сюжет: он приведёт к Mages (Scarleton) или Barbarians (Dragontail)', 'На тиры Kuudra засчитывается репутация любой фракции. Сменить её можно у Elle, репутация у каждой своя'],
    });
    return;
  }

  const em = KUUDRA_EMISSARY[c.faction] || KUUDRA_EMISSARY.barbarians;

  // Своя броня Kuudra: следующий тир можно надеть только после прохождения Kuudra этого тира.
  // Пока тир не пройден, шаг улучшения брони не показываем — говорим здесь, что сначала нужно пройти тир
  const kl = LADDERS.ladders.find(x => x.kind === 'kuudra-armor');
  const own = kl ? ownKuudraSet(ctx, kl.families) : null;
  const nextArmor = own && own.tier < KUUDRA_TIERS.length - 1 ? KUUDRA_TIERS[own.tier + 1] : null;
  const armorWait = nextArmor && !(k[nextArmor.key] > 0)
    ? (rep >= nextArmor.rep
      ? ru`Пройди Kuudra ${nextArmor.name}: после этого ${kuudraSetName(own.fam, own.tier)} можно улучшить до ${kuudraSetName(own.fam, own.tier + 1)} и надеть`
      : ru`Броню ${kuudraSetName(own.fam, own.tier)} улучшать пока рано: ${kuudraSetName(own.fam, own.tier + 1)} надевается после Kuudra ${nextArmor.name}, а для неё нужно ${fmtNum(nextArmor.rep)} репутации`)
    : null;

  // Тир для прогресса и тир для денег — разные вещи: доход берём из «Заработка», чтобы разделы не спорили
  const incomeOf = t => (ctx.market && ctx.opts?.moneyMethods || []).find(x => x.id === `kuudra-${t.key}` && x.coinsPerHour > 0)?.coinsPerHour || 0;
  const richest = KUUDRA_TIERS.filter(t => (k[t.key] || 0) > 0 && incomeOf(t)).sort((a, b) => incomeOf(b) - incomeOf(a))[0];
  const moneyLine = richest && incomeOf(farmTier) && incomeOf(richest) > incomeOf(farmTier)
    ? ru`Ради монет сейчас выгоднее ${richest.name}: ~${fmtCoins(incomeOf(richest))}/ч (раздел «Заработок»)` : null;

  add({
    id: 'kuudra', cat: 'Crimson Isle и Kuudra', priority: total < 20 ? 74 : 55, effort: 'часы',
    title: total < 20
      ? ((k[farmTier.key] || 0) > 0 ? ru`Kuudra: всего ${total} ${plural(total, 'заход', 'захода', 'заходов')}, фарми ${farmTier.name}` : ru`Kuudra: всего ${total} ${plural(total, 'заход', 'захода', 'заходов')}, пройди ${farmTier.name}`)
      : ((k[farmTier.key] || 0) >= 10 ? ru`Kuudra: фарми ${farmTier.name}` : ru`Kuudra: переходи на ${farmTier.name}`),
    why: ru`Репутация фракции ${fmtNum(rep)}: открыты ${unlocked.map(t => t.name).join(', ')}.${nextLocked ? ru` Для ${nextLocked.name} нужно ${fmtNum(nextLocked.rep)} репутации.` : ''} Из сундуков идут броня, Attribute Shards, Kuudra Teeth и Crimson Essence: ${ctx.market ? 'на продажу и на улучшение брони Kuudra' : 'на улучшение брони Kuudra'}.`,
    how: [
      // у каждой фракции свой Emissary и своя вещь (catalog/armor.js); 4 ключа → 1 ключ тира выше, Basic и Hot падают
      // с мини-боссов Crimson Isle, все тиры — GREAT CATCH лавовой рыбалки там же (вики Kuudra_Keys)
      ru`Платный сундук открывается Kuudra Key своего тира. Его продаёт ${em.name}: монеты (за репутацию дешевле до 20%), ${ctx.name?.(em.item) || em.item} и 2 Nether Star. Лут видно до оплаты: ${ctx.market ? 'открывай, только если он дороже ключа' : 'открывай, только если в нём есть нужное'}`,
      'Ключ ещё крафтится из 4 ключей тира ниже; Basic и Hot падают с мини-боссов Crimson Isle, любой тир — редкий улов лавовой рыбалки там же',
      ...(moneyLine ? [moneyLine] : []),
      ru`Прохождения по тирам: ${KUUDRA_TIERS.map(t => tx`${t.name} ${k[t.key] || 0}`).join(', ')}`,
      nextLocked ? ru`Репутацию проще всего добрать ежедневными квестами фракции (${fmtNum(nextLocked.rep - rep)} до ${nextLocked.name})` : 'Все тиры открыты — фарми максимальный тир, который проходишь стабильно',
      ...(armorWait && rep >= nextArmor.rep ? [armorWait] : []),
    ],
    items: ['KUUDRA_TEETH', 'ESSENCE_CRIMSON'],
    payoff: ctx.market ? 'Регулярный доход и материалы для брони Kuudra' : 'Материалы для брони Kuudra',
    link: 'crimson',
  });

  if (nextLocked && rep < nextLocked.rep) {
    // Деньги — довод, только если «Заработок» считает следующий тир выгоднее всех открытых: так только у Infernal
    const bestOpen = Math.max(0, ...unlocked.map(incomeOf)), ahead = incomeOf(nextLocked);
    add({
      id: 'crimson-rep', cat: 'Crimson Isle и Kuudra', priority: armorWait && rep < nextArmor.rep ? 60 : 46, effort: 'часы',
      title: ru`Добери репутацию до ${fmtNum(nextLocked.rep)}: откроет Kuudra ${nextLocked.name}`,
      why: ru`Сейчас ${fmtNum(rep)} репутации (${c.faction === 'mages' ? 'Mages' : 'Barbarians'}). Броню Kuudra тира ${nextLocked.name} можно надеть только после победы на нём.${bestOpen && ahead > bestOpen * 1.1 ? ru` Денег он приносит больше открытых: ~${fmtCoins(ahead)}/ч против ~${fmtCoins(bestOpen)}/ч (раздел «Заработок»).` : ''}`,
      how: ['До 5 квестов фракции в день на доске в Community Center своего города', 'Типы квестов: мини-босс, принести предметы, рыбалка, спасение, Dojo, Kuudra', ...(armorWait && rep < nextArmor.rep ? [armorWait] : [])],
      link: 'crimson',
    });
  }

  const dojo = dojoState(c.dojo), nextBelt = BELTS.find(b => b.points > dojo.total);
  if (dojo.tried > 0 && dojo.tried < 7) {
    add({
      id: 'crimson-dojo', cat: 'Crimson Isle и Kuudra', priority: 22, effort: 'минуты',
      title: ru`Пройди все испытания Dojo (${dojo.tried}/7)`,
      why: 'Пояс Dojo — отдельный слот экипировки, а квесты фракции «Dojo» требуют минимальный ранг.',
      how: [ru`Не пройдены: ${dojo.tests.filter(t => !t.tried).map(t => t.name).join(', ')}`, 'Перед испытанием сними броню и убери всё из инвентаря, питомцы в Dojo отключены'],
      link: 'crimson',
    });
  } else if (dojo.tried === 7 && nextBelt) {
    // Пояс дают за сумму лучших результатов, очки сверх 1 000 тоже считаются (вики Dojo): S во всех испытаниях не нужен
    const w = [...dojo.tests].sort((a, b) => a.points - b.points)[0];
    add({
      id: 'crimson-dojo', cat: 'Crimson Isle и Kuudra', priority: 18, effort: 'минуты',
      title: ru`Dojo: подтяни ${w.name} (${fmtNum(w.points)}, ранг ${w.rank})`,
      why: ru`В сумме ${fmtNum(dojo.total)} очков, до ${nextBelt.name} Belt ещё ${fmtNum(nextBelt.points - dojo.total)}. Он даёт ${nextBelt.stats}.`,
      how: [w.tip],
      link: 'crimson',
    });
  }
}

