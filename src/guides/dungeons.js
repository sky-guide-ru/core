// Гайд по данжам (Catacombs): этажи, классы, Master Mode, снаряжение — по профилю игрока.
import { petLadderSection } from './pets.js';
import { equipSection, equipNextStep } from './equipment.js';
import { CLASSES } from '../../i18n/ru.js';
import { MASTER_REQ, FLOOR_REQ, FLOORS, CLASS_GEAR, DUNGEON_ESSENTIALS, CLASS_PARTS } from './combat/data.js';
import { fmtCoins, plural, num, priceText, methodText, sortNext, nice } from './combat/util.js';
import { dungeonLoadout, witherOwned, familiesLabel, offClassPieces, bestFamilyFor, witherFamily, WITHER_FAMILIES, SLOTS, SLOT_RU } from '../advisor/lib/loadouts.js';
import { weaponNext, armorNext, dungeonizeRules, replacedSets } from '../advisor/lib/rules/gear.js';
import { craftOf } from '../plan/catalog-link.js';
import { floorPower } from '../advisor/lib/rules/combat.js';
import { classWeaponPath } from '../catalog/armor.js';
import { planItemUpgrades } from '../analysis/item-upgrades.js';
import { masterReadiness } from '../calc/power.js';
import { itemAccess } from '../calc/item-access.js';
import { tx } from '../../i18n/msg.js';
import { arrowSwap } from '../calc/arrow-swap.js';
import { mainWeapon } from './combat-guide.js';
import { neuForCalc } from '../calc/power.js';
import { analyzeEssence } from '../stash/index.js';
import { constants } from './gathering-util.js';
import { petsView } from './slayer-view.js';
import { hereByLevel } from './catalog-kit.js';
import { cataStatsView, floorsView, chestMoneyView, dungeonStages, lootUsesView, cataLevelsView, classesView, essentialsView, setView, dungeonEssenceView, scoreView, blessingsView, linesView, stepsTiles, scoreFloorsView, chestsView, CHEST_RULES, FLOOR_TIPS, MASTER_TIPS, floorIndex } from './dungeon-view.js';
import { puzzlesSection, scoreTable, scoreSection, secretsSection, bloodSection, blessingSection, scoreNext, scoreCalcSection, puzzleToolsSection } from './dungeons-rooms.js';

// «8 раз» целиком одной строкой: английской версии нужен свой ключ на каждую форму (once / 8 times)
const times = n => (n === 1 ? 'один раз' : plural(n, 'раз', 'раза', 'раз') === 'раза' ? tx`${n} раза` : tx`${n} раз`);

const n = v => Number(v || 0);

export function build(m, ctx) {
  const name = id => nice(ctx, id);
  const d = m.dungeons || {};
  const cataL = d.catacombs || { level: 0 };
  const cata = cataL.level || 0;
  const cls = d.selectedClass || null;
  const clsName = cls ? CLASSES[cls] || cls : 'не выбран';
  const clsLvl = cls ? d.classes?.[cls]?.level ?? 0 : 0;
  const floors = d.floors || {};
  const mf = d.masterFloors || {};
  const f7 = n(floors['7']);
  const mDone = [1, 2, 3, 4, 5, 6, 7].filter(f => n(mf[f]) > 0);
  // M1 открывается после F7 и Catacombs 24; каждый следующий M-этаж — после победы на предыдущем и своего уровня Catacombs
  const mIsOpen = f => cata >= MASTER_REQ[f] && (f === 1 ? f7 > 0 : n(mf[f - 1]) > 0);
  const mOpen = [1, 2, 3, 4, 5, 6, 7].filter(mIsOpen);
  const nextM = [1, 2, 3, 4, 5, 6, 7].find(f => !n(mf[f]));
  // этаж, который закрыт уровнем Catacombs: до победы на F7 — обычный (F6 — Catacombs 19), Master Mode — после неё
  const nextReq = Object.entries(f7 ? MASTER_REQ : FLOOR_REQ).find(([, r]) => r > cata);
  const xpLeft = Math.max(0, (cataL.xpForNext || 0) - (cataL.xpCurrent || 0));
  const highestF = [7, 6, 5, 4, 3, 2, 1, 0].find(f => n(floors[f]) > 0);
  const next = [];

  // --- Что делать дальше
  // Перед этажом — то же, что велит «Что делать»: превратить свои вещи у Malik и дотянуть Accessory Power
  const adv = !m.guest && ctx.adv ? ctx.adv : null;
  if (adv) dungeonizeRules(adv, s => next.push({ priority: s.priority + 22, title: s.title, why: s.why, cost: s.cost, item: s.items[0] }));
  if (!f7) {
    const power = adv && highestF != null ? floorPower(adv, highestF + 1) : null;
    next.push({ priority: 90, title: highestF == null ? 'Начни данжи: Entrance и F1 через Party Finder в Dungeon Hub' : tx`Дойди до F7: сейчас лучший этаж F${highestF}`,
      why: tx`${power ? tx`${power}. ` : ''}${'Master Mode открывается только после F7 и Catacombs 24.'}` });
  } else if (nextM && mOpen.includes(nextM) && masterReadiness(m, nextM).verdict === 'early') {
    const r = masterReadiness(m, nextM);
    next.push({ priority: 85, title: tx`Подготовься к M${nextM}: по снаряжению пока рано`,
      why: tx`Не хватает: ${r.checks.filter(c => !c.ok).map(c => c.text).join('; ')}. ${nextM <= 2 ? 'Пока F7 выгоднее: он даёт больше опыта, чем M1 и M2.' : tx`Пока выгоднее M${nextM - 1}.`}` });
  } else if (nextM && mOpen.includes(nextM)) {
    next.push({ priority: 92, title: mDone.length ? tx`Переходи на M${nextM}: он тебе уже открыт` : tx`Начни Master Mode с M1 (открыты: M${mOpen.join(', M')})`,
      why: tx`F7 пройден ${times(f7)}. M1 и M2 дают меньше опыта, чем F7, но открывают M3: там начинают падать Master Stars и опыта уже больше, чем на F7.` });
  }
  if (nextReq && cata < 50) {
    const kind = f7 ? 'M' : 'F', gate = kind + nextReq[0], before = Number(nextReq[0]) - 1, prev = kind + before;
    next.push({ priority: 80, title: tx`Catacombs ${cata} → ${nextReq[1]}: откроет ${gate}`,
      why: tx`До ${cata + 1} уровня осталось ${num(xpLeft)} опыта.${before > 0 && !n((f7 ? mf : floors)[before]) ? tx` Ещё нужна победа на ${prev}.` : ''} Быстрее всего — ${mDone.some(f => f >= 3) ? tx`M${mDone[mDone.length - 1]}` : highestF ? tx`F${highestF}` : 'Entrance'} на S+ своим классом.` });
  }
  // без класса — Berserk: вики советует начинать с него (Tutorial:Archer Guide: лучником — с Juju Shortbow)
  const cg = CLASS_GEAR[cls] || CLASS_GEAR.berserk;
  // Оружие класса — тот же шаг, что в «Что делать»: по своим вещам, требованиям и деньгам. Закрыто слеером или уровнем — что его откроет
  const weapon = adv ? weaponNext(adv) : null;
  if (weapon?.step) next.push({ priority: Math.min(78, weapon.step.priority), title: weapon.step.title, why: tx`${weapon.step.why}${weapon.where ? tx` ${weapon.where}.` : ''}`, cost: weapon.step.cost, item: weapon.id });
  else if (weapon) next.push({ priority: 70, title: tx`Следующее оружие — ${weapon.name}: ${weapon.text}`, why: tx`${weapon.note}.` });
  // Броня класса — тоже тот же шаг, что в «Что делать»: сет, недостающая часть или ничего, если менять нечего
  const armor = adv ? armorNext(adv) : null;
  if (armor) next.push({ priority: Math.min(74, armor.priority), title: armor.title, why: tx`${armor.why}${armor.way ? tx` ${armor.way}.` : ''}`, cost: armor.cost, item: armor.items[0] });
  // Броня Wither: смотрим не на «сколько частей Necron/Maxor по отдельности», а на сет, в котором игрок
  // реально ходит (надетый или слот гардероба). Бонус Witherborn общий для всех семейств Wither.
  const lo = dungeonLoadout(m);
  const wo = witherOwned(ctx.owned);
  const setPlan = lo ? loadoutPlan(lo, ctx) : null;
  const famName = f => WITHER_FAMILIES[f]?.name || f;
  const loName = lo ? tx`${lo.label}${lo.families.length ? tx` (${familiesLabel(lo.families)})` : ''}` : '';
  const off = lo ? offClassPieces(lo, cls) : [];
  if (lo?.witherborn && !(adv && lo.families.some(f => replacedSets(adv).has(f)))) { // сет, который шаг брони велит сменить сейчас, не доводим
    const top = setPlan.rows.filter(r => r.next).slice(0, 3);
    next.push({ priority: 68,
      title: tx`Прокачай свой сет Wither — ${loName}${setPlan.cost ? tx`: ~${fmtCoins(setPlan.cost)}` : ''}`,
      why: tx`Бонус Witherborn 4/4 уже работает: он считается по любой смеси частей Necron, Storm, Goldor, Maxor и Wither.${armor && armor.items.some(witherFamily) ? ' Звёзды, reforge, книги и чары останутся, когда переделаешь эти части в новые.' : ''}${top.length ? tx` Дальше: ${top.map(r => tx`${r.short} — ${r.next}`).join('; ')}.` : ' Все части уже доведены.'}` });
  } else if (!lo?.witherborn && wo.slotsCovered === SLOTS.length && !(lo?.wither === 3 && lo.pieces.length === 4)) { // три части и своя вещь в четвёртом слоте (Reaper Mask) — так и задумано
    next.push({ priority: 68,
      title: tx`Собери 4 части Wither в один слот гардероба (сейчас в лучшем слоте ${lo?.wither || 0}/4)`,
      why: 'Шлем, нагрудник, поножи и ботинки Wither у тебя есть, но лежат в разных местах. Бонус Witherborn включается, только когда все 4 части надеты вместе — смешивать семейства можно.' });
  }
  if (off.length && cls && !armor) {
    // часть другого семейства не выбрасывают: её переделывают в часть своего рецептом (своя часть и реликвии), улучшения остаются (вики,
    // Wither Armor — witherSwap в armor-facts.json)
    const best = bestFamilyFor(cls), relics = off.map(p => craftOf(`${best}_${p.slot}`)?.inputs.find(x => !witherFamily(x.id))).filter(Boolean);
    const cost = adv?.market && relics.length === off.length ? relics.reduce((sum, r) => sum + r.count * (adv.buy || ctx.price)(r.id), 0) : 0;
    const fams = [...new Set(off.map(p => p.family))], whole = off.length === SLOTS.length && fams.length === 1;
    next.push({ priority: off.length >= 3 ? 66 : 40, cost,
      title: whole ? tx`Для класса «${clsName}» лучше ${famName(best)}: переделай в неё свою ${famName(fams[0])}`
        : tx`Для класса «${clsName}» лучше ${famName(best)}: переделай ${off.map(p => tx`${SLOT_RU[p.slot]} ${WITHER_FAMILIES[p.family].short}`).join(', ')}`,
      why: tx`${WITHER_FAMILIES[best].short} — это ${WITHER_FAMILIES[best].stats}, а ${fams.map(f => tx`${WITHER_FAMILIES[f].short} — ${WITHER_FAMILIES[f].stats}`).join(', ')}. Бонус сета общий.${relics.length ? tx` На каждую часть уйдёт ${relics[0].count} × ${relics[0].name}${cost ? tx` (всего ~${fmtCoins(cost)})` : ''}, а звёзды, reforge и чары останутся.` : ''}` });
  }
  const missEss = DUNGEON_ESSENTIALS.filter(e => !ctx.has(e.id) && !(e.alt || []).some(a => ctx.has(a)));
  if (missEss.length) {
    // Сначала то, чем игрок уже может пользоваться (требования вещи — данные Hypixel, calc/item-access: Wither Cloak Sword — победа на F7,
    // Ice Spray Wand — Catacombs 20, Spirit Mask — M4), среди них — дешёвое; у вещи с дешёвым вариантом — он сам (Spirit Leap, а не InfiniLeap)
    const pick = e => [e.id, ...(e.alt || [])].map(id => ({ id, ok: itemAccess({ id }, m).ok, cost: ctx.price(id) || Infinity }))
      .sort((a, b) => b.ok - a.ok || a.cost - b.cost)[0];
    const essNext = missEss.map(pick).sort((a, b) => b.ok - a.ok || a.cost - b.cost);
    next.push({ priority: 55, title: tx`Добери данж-предметы: ${essNext.slice(0, 3).map(v => name(v.id)).join(', ')}${missEss.length > 3 ? tx` и ещё ${missEss.length - 3}` : ''}`,
      why: 'Они не дают урона, но сильно ускоряют и упрощают заходы.' });
  }
  next.push(...scoreNext(d));
  const weak = Object.entries(d.classes || {}).filter(([k, c]) => k !== cls && c.level < cata - 10);
  if (weak.length) {
    next.push({ priority: 30, title: tx`Подтяни классы: ${weak.map(([, c]) => tx`${c.name} ${c.level}`).join(', ')}`,
      why: 'Средний уровень классов даёт SkyBlock XP и награды. Невыбранный класс растёт медленно: понемногу и только если им играет кто-то из группы.' });
  }

  // --- Секции
  const floorRows = FLOORS.map(fl => {
    const done = n(floors[fl.f]);
    let mcell = '—';
    if (fl.f > 0) {
      const md = n(mf[fl.f]);
      mcell = md ? { text: times(md), tone: 'good' }
        : mIsOpen(fl.f) ? { text: 'открыт, не пройден', tone: 'warn' }
        : cata >= MASTER_REQ[fl.f] ? { text: fl.f === 1 ? 'сначала F7' : tx`сначала M${fl.f - 1}`, tone: 'muted' }
        : { text: tx`нужен Catacombs ${MASTER_REQ[fl.f]}`, tone: 'muted' };
    }
    const loot = [...(fl.loot || []), ...(fl.mloot || [])].map(id => name(id)).join(', ');
    return [fl.f ? tx`F${fl.f}` : 'Entrance', fl.boss, done ? { text: String(done), tone: 'good' } : { text: '0', tone: 'muted' }, mcell, loot || '—'];
  });
  const curRow = nextM && f7 ? nextM : highestF == null ? 0 : Math.min(7, highestF + 1);

  const classRows = Object.entries(d.classes || {}).sort((a, b) => b[1].level - a[1].level)
    .map(([k, c]) => [k === cls ? { text: tx`${c.name} (выбран)`, tone: 'good' } : c.name, String(c.level), CLASS_GEAR[k]?.note || '']);

  const mPath = [1, 2, 3, 4, 5, 6, 7].map(f => {
    const fl = FLOORS[f];
    const done = n(mf[f]) > 0;
    const open = mIsOpen(f);
    return {
      title: tx`M${f} — ${fl.boss}${done ? tx` · пройден ${times(n(mf[f]))}` : open ? ' · открыт' : cata >= MASTER_REQ[f] ? tx` · сначала ${f === 1 ? 'F7' : tx`M${f - 1}`}` : tx` · нужен Catacombs ${MASTER_REQ[f]}`}`,
      done, current: f === nextM && open,
      items: fl.mloot,
      text: [
        f === 1 ? 'Механики как на F1, но мобы и босс заметно сильнее. Отличный первый шаг после F7.' : null,
        f === 3 ? 'С M3 начинают падать Master Stars: First Master Star поднимает данж-предмет до 6 звёзд.' : null,
        f === 5 ? 'Livid: найди настоящего среди копий. Здесь Third Master Star и Shadow Fury.' : null,
        f === 6 ? 'Sadan: нужна приличная броня и урон. Fourth Master Star, Giant\'s Sword.' : null,
        f === 7 ? 'Wither Lords и Wither King. Fifth Master Star, Dark Claymore, Necron\'s Handle. Нужна полностью улучшенная броня Wither и топ-оружие.' : null,
      ].filter(Boolean),
    };
  });

  const gearChecks = [
    ...cg.weapons.map(id => ({ text: name(id), item: id, done: ctx.has(id), hint: ctx.has(id) ? 'есть' : priceText(ctx, id) })),
    lo?.witherborn
      ? { text: tx`Сет Wither: ${loName}`, item: lo.pieces.find(p => p.family)?.item.id, done: true, hint: tx`Witherborn 4/4${lo.mixed ? ', части смешаны — бонус всё равно работает' : ''}` }
      : { text: tx`Сет Wither: ${lo?.wither || 0}/4 в одном слоте`, item: tx`${bestFamilyFor(cls)}_CHESTPLATE`, done: false, hint: wo.total ? tx`частей Wither всего ${wo.total}; любые 4 вместе дают бонус` : 'падает с F7/M7' },
    ...DUNGEON_ESSENTIALS.map(e => {
      const have = ctx.has(e.id) || (e.alt || []).some(a => ctx.has(a));
      return { text: name(e.id), item: e.id, done: have, hint: e.hint };
    }),
  ];

  const income = (ctx.analysis?.methods || []).filter(x => x.tag === 'Dungeons').map(methodText).filter(Boolean);

  // Самый высокий этаж, куда игрок уже ходит: загадки выше него — приглушены
  const topFloor = highestF == null ? null : f7 ? 7 : Math.min(7, highestF + 1);
  const eqStep = equipNextStep(ctx, 'dungeons', 45);
  if (eqStep) next.push(eqStep);
  const status = cata >= 50 && n(mf[7]) > 0 ? 'done' : highestF == null ? 'start' : 'progress';
  const summary = tx`Catacombs ${cata}, ${clsName} ${clsLvl}. F7 пройден ${times(f7)}; Master Mode: ${mDone.length ? tx`пройдены M${mDone.join(', M')}` : 'ещё не начат'}.`;

  // Шаблон v1: карточки и данные справочника (dungeon-view.js). rows/text остаются для SEO и старых клиентов
  const v1 = !!floorIndex(ctx.catalog);
  // Удар лучника до и после замены нагрудника на Skeleton Master Chestplate (только для лучника с этим нагрудником и данж-сетом)
  let archerSwap = null;
  if (v1 && !m.guest && cls === 'archer' && ctx.adv?.power?.world) {
    try {
      const w = mainWeapon(m, ctx.catalog, ctx.adv.power.world, m.skills?.combat?.level || 0);
      if (w?.role === 'archer') archerSwap = arrowSwap(m, ctx.catalog, neuForCalc(constants(ctx)), { owned: ctx.owned, weapon: w, combatLevel: m.skills?.combat?.level || 0 });
    } catch { archerSwap = null; }
  }
  const guest = !!m.guest;
  const topM = [7, 6, 5, 4, 3, 2, 1].find(f => n(mf[f]) > 0);
  const topLabel = topM ? tx`M${topM}` : highestF == null ? null : highestF === 0 ? 'Entrance' : tx`F${highestF}`;
  const runs = Object.values(floors).reduce((a, b) => a + n(b), 0) + Object.values(mf).reduce((a, b) => a + n(b), 0);
  const fOpen = f => (f === 0 ? (m.skills?.combat?.level || 0) >= 15 || n(floors[0]) > 0 : n(floors[f - 1]) > 0 || n(floors[f]) > 0);
  const nextF = [0, 1, 2, 3, 4, 5, 6, 7].find(f => !n(floors[f]));
  const mTips = { ...MASTER_TIPS, ...Object.fromEntries(mPath.map((x, i) => [i + 1, x.text[0]]).filter(([, t]) => t)) };
  // этаж, на котором игрок сейчас: лучший пройденный (Master Mode выше обычных)
  const myFloor = topM ? `M${topM}` : highestF ? `F${highestF}` : 'F1';
  const cmpFloor = topM ? (topM < 7 ? `M${topM + 1}` : null) : highestF && highestF < 7 ? `F${highestF + 1}` : highestF === 7 ? 'M1' : 'F7';
  // «ты здесь»: этап вещей с лучшего пройденного этажа (F1–F3 ранние, F4–F6 середина, F7 и Master Mode поздние)
  const here = guest || highestF == null ? null : topM === 7 ? 'endgame' : topM || highestF >= 7 ? 'late' : hereByLevel(highestF, [0, 3, 6]);
  let ess = null;
  if (v1) { try { ess = analyzeEssence(m, { catalog: ctx.catalog, price: ctx.price, name: ctx.name, owned: ctx.owned }); } catch { ess = null; } }
  const V = v1 ? {
    stats: cataStatsView({ d, cata, cataL, cls, clsName, clsLvl, topLabel, runs }),
    floors: floorsView(ctx, { d, cata, bosses: FLOORS.map(x => x.boss), icons: FLOORS.map(x => x.loot?.[0]), isOpen: fOpen, nextFloor: nextF, tips: FLOOR_TIPS }),
    master: floorsView(ctx, { d, cata, master: true, bosses: FLOORS.map(x => x.boss), icons: FLOORS.map(x => x.mloot?.[0]), isOpen: mIsOpen, nextFloor: nextM, tips: mTips, readiness: guest ? null : f => masterReadiness(m, f) }),
    stages: dungeonStages(ctx, { here, hereLabel: here ? tx`Catacombs ${cata}, лучший этаж ${topLabel}` : '' }),
    levels: cataLevelsView(ctx, { cata }),
    uses: lootUsesView(ctx),
    money: chestMoneyView(ctx, { floor: myFloor, mine: !guest && highestF != null, compare: cmpFloor }),
    essence: dungeonEssenceView(ctx, { ess, floor: myFloor }),
  } : {};
  const petSec = petLadderSection(ctx, 'dungeons', { cls, title: cls ? tx`Питомцы: ${clsName}` : 'Питомцы по классам' });
  const petV = v1 && petsView(petSec);
  const blood = bloodSection(d);
  const secrets = secretsSection(d);
  const fastText = [
    'Играй на S+ (300 очков): из чего складывается счёт — в блоке «Как набрать 300 очков» ниже.',
    lo?.witherborn ? tx`Твой сет для данжей — ${loName}: бонус Witherborn 4/4 активен. Смешивать части Necron/Storm/Goldor/Maxor можно, бонус у них общий.`
      : wo.total ? tx`Частей Wither у тебя ${wo.total}; в лучшем слоте ${lo?.wither || 0}/4. Бонус Witherborn включается, когда надеты 4 любые части Wither.`
      : 'Брони Wither пока нет: она падает с F7/M7 и улучшается за Wither Essence.',
    'Kismet Feather перекручивает содержимое сундука после захода, а Dungeon Chest Key позволяет открыть ещё один сундук.',
  ];
  const view = (sec, v) => (v ? { ...sec, view: v } : sec);

  return {
    summary, status,
    level: { label: 'Catacombs', value: cata, max: 50 },
    next: sortNext(next),
    sections: [
      ...(v1 ? [{ kind: 'table', title: 'Dungeons в цифрах', columns: ['', ''], rows: V.stats.facts, view: V.stats }] : []),
      view({ kind: 'table', news: 'floors', title: v1 ? 'Этажи Catacombs' : 'Этажи и Master Mode', note: 'Ценный лут — заметные дропы из сундуков этажа (по RNG-метру NEU).', columns: ['Этаж', 'Босс', 'Пройдено', 'Master Mode', 'Ценный лут'], rows: floorRows, current: curRow },
        V.floors && { ...V.floors, note: 'Вход, Essence за заход и лут сундуков — из справочника; что нового на этаже — по вики. Нажми «Лут сундуков», чтобы увидеть шансы и цены.' }),
      view({ kind: 'steps', news: 'master', title: v1 ? 'Master Mode: M1 → M7' : 'Путь M1 → M7', note: tx`Каждый Master-этаж открывается победой на предыдущем (M1 — после F7) и уровнем Catacombs: M1 — 24, M2 — 26, M3 — 28, M4 — 30, M5 — 32, M6 — 34, M7 — 36. У тебя ${cata}.`, items: mPath },
        V.master && { ...V.master, note: guest ? 'Master Mode открывается после F7. Каждый этаж требует победы на предыдущем и своего уровня Catacombs.' : tx`Master Mode открывается после F7. Каждый этаж требует победы на предыдущем и своего уровня Catacombs: у тебя ${cata}. «По твоим вещам» — чего не хватает для следующего этажа.` }),
      ...(V.stages ? [{ kind: 'table', news: 'dungeon-path', title: 'Путь по этапам', columns: ['Этап', 'Вещи'], rows: V.stages.stages.filter(x => x.count).map(x => [x.key, x.items.map(i => i.name).join(', ')]), view: { ...V.stages, note: 'Снаряжение из сундуков Catacombs и то, что крафтят из их материалов. Этап — по полному пути добычи, как в вики. Нажми на вещь — откроется её карточка.' } }] : []),
      view({ kind: 'table', news: 'classes', title: 'Классы', note: 'Опыт в полной мере получает только выбранный класс, остальные — понемногу и только если этим классом играет кто-то из группы.', columns: ['Класс', 'Уровень', 'Роль'], rows: classRows },
        v1 && { ...classesView(ctx, { d, cls, gear: guest ? CLASS_GEAR : Object.fromEntries(Object.entries(CLASS_GEAR).map(([k, g]) => [k, { ...g, weapons: classWeaponPath(k, ctx.has).reverse() }])), names: CLASSES, parts: CLASS_PARTS, swap: archerSwap, floor: highestF == null ? 1 : f7 ? 7 : Math.min(7, highestF + 1) }), note: 'Выбери класс: его оружие, броня и отдельные части для Catacombs от первых этажей до F7. ✓ — уже есть у тебя. Опыт в полной мере получает только выбранный класс, остальные — понемногу и только если этим классом играет кто-то из группы.' }),
      view({ kind: 'checklist', title: v1 ? 'Вещи для заходов' : tx`Снаряжение: ${clsName}`, note: cg.note, items: gearChecks },
        v1 && { ...essentialsView(ctx, DUNGEON_ESSENTIALS), note: 'Урона эти вещи не дают, но спасают от смерти и ускоряют заход. Нажми на вещь — откроется её карточка в вики.' }),
      equipSection(ctx, 'dungeons'),
      view(petSec, petV),
      ...(setPlan ? [view({ kind: 'table', news: 'wear', title: tx`Твой сет: ${loName}`,
        note: tx`${lo.witherborn ? 'Бонус Witherborn 4/4 активен' : tx`Частей Wither в этом слоте: ${lo.wither}/4`}. Что улучшить в каждой части — по тому же движку, что карточка предмета${setPlan.cost ? tx`; всё вместе ~${fmtCoins(setPlan.cost)}` : ''}.`,
        columns: ['Часть', 'Предмет', 'Звёзды', 'Прокачано', 'Что дальше'],
        rows: setPlan.rows.map(r => [SLOT_RU[r.slot], { text: r.name, item: r.id }, r.stars, r.score == null ? '—' : { text: tx`${r.score}%`, tone: r.score >= 90 ? 'good' : r.score >= 60 ? 'warn' : 'bad' }, r.nextList || (r.score == null ? '—' : { text: 'доведено', tone: 'good' })]) },
        v1 && { ...setView({ plan: setPlan, lo, slotRu: SLOT_RU }), note: 'Сет, в котором ты ходишь в данжи: надетый или из Wardrobe. Бонус Witherborn общий для Necron, Storm, Goldor, Maxor и Wither, части можно смешивать.' })] : []),
      ...(V.levels ? [{ kind: 'table', title: 'Что открывают уровни Catacombs', columns: ['Уровень', 'Открывает'], rows: V.levels.items.map(t => [t.name, t.facts.map(f => tx`${f[0]}: ${f[1]}`).join('; ')]), view: { ...V.levels, note: 'Этажи и вещи, которые можно носить с этого уровня Catacombs. Требования — из справочника.' } }] : []),
      view({ kind: 'text', title: 'Как быстрее качать Catacombs', text: fastText }, v1 && linesView(fastText, ['Счёт', 'Сет', 'Сундуки'])),
      view(scoreTable(d), v1 && { ...scoreFloorsView(ctx, d), note: 'Секреты — какая доля секретов этажа даёт полные 40 очков Explore. Время — сколько можно идти без потери очков Speed.' }),
      scoreCalcSection(d),
      view(scoreSection(), v1 && { ...scoreView(), note: 'Оценки: S+ — 300 и больше, S — от 270, A — от 230, B — от 160, C — от 100. Если остальное по максимуму, S+ выдерживает до 2 смертей на F1–F5 и до 3 на F6–F7.' }),
      puzzleToolsSection(),
      puzzlesSection(topFloor),
      view(secrets, v1 && linesView(secrets.text, ['Твои секреты', 'Виды секретов', 'Очки Explore', 'Что падает', 'На карте', 'Как достать'])),
      view(blood, v1 && stepsTiles(blood)),
      view(blessingSection(), v1 && { ...blessingsView(), note: 'Усиление всей команды до конца захода. Загадки и мобы дают уровень V, секреты — I–II, одинаковые складываются.' }),
      ...(v1 ? [{ kind: 'table', news: 'chests', title: 'Сундуки награды', columns: ['Сундук', 'Когда появляется', 'Базовая цена'], rows: chestsView().items.map(t => [t.name, t.facts[0][1], t.facts[1][1]]), view: { ...chestsView(), note: CHEST_RULES.join(' ') } }] : []),
      ...(V.uses ? [{ kind: 'table', title: 'Куда идёт лут', columns: ['Материал', 'Что из него делают'], rows: V.uses.items.map(t => [{ text: t.name, item: t.key }, t.facts.map(f => tx`${f[0]} (${f[1]})`).join('; ')]), view: { ...V.uses, note: 'На каждый материал из сундуков — что из него крафтят, сколько его нужно и на каком этапе игры вещь пригодится.' } }] : []),
      ...(V.essence ? [{ kind: 'table', news: 'essence', title: 'Essence из данжей', columns: ['Essence', 'Куда тратить'], rows: V.essence.items.map(t => [t.name, t.text]), view: { ...V.essence, note: 'Essence лежит в каждом сундуке награды: чем дороже сундук и выше этаж, тем её больше. Тратится на звёзды и на перки у Malik в Dungeon Hub.' } }] : []),
      ...(income.length || V.money ? [{ kind: 'text', news: 'money', title: 'Заработок в данжах', text: income.length ? income : ['Доход считается по сундукам награды.'], ...(V.money ? { view: { ...V.money, note: 'Забрать можно один сундук, поэтому «чистыми за заход» — если каждый раз на S+ брать самый выгодный: вещи и Essence по ценам прямо сейчас минус цена открытия. В плитке — сколько из этой суммы приносит сундук: его открывают, когда он выгоднее остальных. Редкие вещи падают не каждый раз: на короткой дистанции выйдет меньше.' } } : {}) }] : []),
    ],
  };
}

const STAR = n => (n > 5 ? tx`${'★'.repeat(5)} +${n - 5} master` : n ? '★'.repeat(n) : '—');

/** Чек-лист улучшений по каждой части сета (движок карточки предмета, если есть константы NEU). */
function loadoutPlan(lo, ctx) {
  const constants = ctx.adv?.opts?.constants;
  const engine = constants?.enchants && constants?.essencecosts;
  let cost = 0;
  const rows = lo.pieces.map(p => {
    const it = p.item;
    const name = ctx.name(it.id);
    const short = tx`${p.family ? WITHER_FAMILIES[p.family].short : name} ${SLOT_RU[p.slot]}`;
    const row = { slot: p.slot, id: it.id, name, short, stars: STAR(it.stars || 0), score: null, next: null, nextList: null };
    if (!engine) {
      const fixes = [];
      if (!it.recomb) fixes.push('Recombobulator');
      if ((it.hpb || 0) < 15) fixes.push(tx`книги Potato ${it.hpb || 0}/15`);
      if ((it.stars || 0) < 10) fixes.push(tx`звёзды ${it.stars || 0}/10`);
      row.next = fixes.join(', ') || null;
      row.nextList = row.next;
      return row;
    }
    let plan = null;
    try { plan = planItemUpgrades(it, { constants, getItem: () => null, priceOf: ctx.price, petPriceOf: () => 0, member: ctx.m }); } catch { plan = null; }
    if (!plan) return row;
    row.score = plan.score;
    const top = plan.todo.filter(st => !st.locked).slice(0, 3);
    for (const st of top) cost += st.cost || 0;
    row.next = top.map(st => st.title).join(', ') || null;
    row.nextList = top.length ? top.map(st => tx`${st.title}${st.cost ? tx` ~${fmtCoins(st.cost)}` : ''}`).join('; ') : null;
    return row;
  });
  return { rows, cost };
}

export default { id: 'dungeons', title: 'Dungeons', icon: 'NECRON_HANDLE', group: 'combat', build };
