// Гайд по Rift: зоны по порядку, Enigma Souls (найдено / где искать остальные), таймчармы,
// глаза Porhtal, Montezuma, Motes, Vampire Slayer, механика Rift Time. Расчёт — server/rift/.
import { analyzeRift, AREAS } from '../rift/index.js';
import { getMarks } from '../rift/marks.js';
import { petLevel } from '../parse/leveling.js';
import { tx } from '../../i18n/msg.js';
import { riftLoadout } from '../rift/gear.js';
import { riftGearView, riftTimeView, riftSellView, riftStatsView, riftAreasView, riftCharmsView, riftEyesView, riftCatsView, riftShopView, riftEarnView, riftExportView, textTiles, clock } from './rift-view.js';

const fmt = n => Math.round(n || 0).toLocaleString('ru-RU');
const posText = p => p ? p.split(':').join(' ') : '—';

export const MECHANICS = [
  'Вход: с SkyBlock Level 12, Dimensional Infusion у Wizard в Wizard Tower (Hub), потом портал за горой. Бесплатный Infusion — раз в 4 часа (копятся до 3), иначе 32 Grand Experience Bottle или 200 Bits. Rift Prism делает вход всегда бесплатным.',
  'Rift Time (ф) — главный ресурс: база 8:00, тикает 1 ф в секунду, некоторые мобы и эффекты отнимают ещё. На нуле тебя выкидывает в Wizard Tower, прогресс квестов остаётся.',
  'Что поднимает максимум: Enigma Cloak +20 с за каждую душу (до +1040 за все 52), Rift Necklace от таймчармов, уровни Vampire Slayer (+235 с суммарно), глаза Porhtal (до +280 с), Montezuma (+10 с и ещё +15 за каждую часть), пояса Leech / Vermin, линейка Crux-аксессуаров, Wyld-броня (+15 с за часть).',
  'Respiration-аксессуары (Talisman → Ring → Artifact) задерживают начало потери времени на 10 / 20 / 30 с при входе.',
  'В замке Stillgore монстры бьют по ❤ здоровью — для этого нужен Healing Melon (крафт из 12 Vampiric Melon; Juicy и Luscious открываются на Vampire Slayer 2 и 4).',
  'Обычное снаряжение в Rift не берётся, кроме помеченного «Rift-Transferable». Переносить предметы между мирами можно через эндер-сундук у Inverted Sirius (за Dark Auction).',
  'Каждый таймчарм в галерее Elise даёт +100 SkyBlock XP и усиливает Rift Necklace — он работает и вне Rift (в Hub скажи Elise «CARAMEL»).',
];

export const MOTES_TIPS = [
  'Motes — валюта Rift. Розовые шарики на карте дают по 25 Motes и +2 с Rift Time — собирай их по пути.',
  'Мобы и боссы: Leech Supreme ≈3 тыс., Bacte ≈6 тыс. Motes за убийство (оценки игроков). Vampire Slayer окупает следующий квест.',
  'Rift-предметы продавай Motes Grubber (Wyld Woods, West Village, замок Stillgore, The Mountaintop). Перед продажей съешь McGrubber\'s Burger: каждый +5% к выплатам, до +25% за пять.',
  'Dr. Emmett один раз платит 60 000 Motes после Mirrorverse.',
  'Тратить Motes в первую очередь на прогресс: Enigma Cloak (100), Wyld-броня, Rift Bucket, покупаемые души, квесты Vampire Slayer.',
];

export default {
  id: 'rift', title: 'Rift', icon: 'RIFT_PRISM', group: 'rift',
  build(m, ctx = {}) {
    const r = analyzeRift(m, { marks: getMarks(m.uuid), petLevel });
    const vctx = { ...ctx, m };
    const cat = ctx.catalog || null;
    const L = riftLoadout(m, cat);
    const mine = !m.guest && L.api;
    const s = r.souls;
    const charmsDone = r.charms.filter(c => c.secured).length;
    const status = s.found >= s.total && charmsDone === r.charms.length ? 'done' : s.found > 0 ? 'progress' : 'start';

    const sections = [];
    const st = riftStatsView(vctx, r, L);
    sections.push({ kind: 'table', title: 'Rift в цифрах', columns: ['', ''], rows: st.tiles.map(t => [t.label, t.text]), view: st });
    sections.push({
      kind: 'steps', title: 'Зоны по порядку прохождения', view: { ...riftAreasView(vctx, r), note: 'Девять зон открываются по очереди. В каждой плитке — что там есть, как открыть и недостающие души с координатами.' },
      note: 'Отмечено, где ты уже был и сколько душ найдено в каждой зоне.',
      items: r.areas.map(a => ({
        title: tx`${a.name} — ${a.ru} · души ${a.souls.found}${a.souls.maybe ? tx` (+${a.souls.maybe}?)` : ''}/${a.souls.total}`,
        text: [a.about, !a.visited && a.gate ? tx`Как открыть: ${a.gate}` : null].filter(Boolean),
        done: a.souls.found >= a.souls.total && a.charms.every(c => c.secured) && a.eyes.every(e => e.done),
        current: a.id === r.current,
      })),
    });
    const missing = s.list.filter(x => x.status !== 'found');
    sections.push({
      kind: 'table', title: tx`Недостающие Enigma Souls: ${s.total - s.found}`,
      note: s.unexplained
        ? tx`${s.unexplained} из найденных душ Hypixel записал кодами, которые не удаётся сопоставить. Помеченные «возможно» — кандидаты; отметь их вручную на странице.`
        : 'Координаты x y z — для мода с вэйпоинтами (SkyHanni, Skytils) или команды в чате.',
      columns: ['Душа', 'Зона', 'Где', 'Координаты', 'Статус'],
      rows: missing.map(x => [x.name, x.areaName, x.hint, posText(x.pos), x.status === 'maybe' ? { text: 'возможно найдена', tone: 'warn' } : { text: 'не найдена', tone: 'bad' }]),
    });
    sections.push({
      kind: 'checklist', title: tx`Таймчармы: ${charmsDone} из ${r.charms.length}`, news: 'charms', view: { ...riftCharmsView(vctx, r), note: 'Таймчарм засчитывается, когда его ставят в Rift Gallery у Elise. Каждый открывает следующую зону и усиливает Rift Necklace.' },
      note: 'Таймчарм засчитывается, когда его ставят в Rift Gallery у Elise.',
      items: r.charms.map(c => ({ text: tx`${c.name} (${c.areaName})`, done: c.secured, hint: c.secured ? 'в галерее' : c.inBag ? 'уже скрафчен — отнеси Elise' : c.how, item: c.id })),
    });
    const gearV = cat ? riftGearView(vctx, L, { focus: 'time' }) : null;
    if (gearV) sections.push({ kind: 'table', news: 'wear', title: 'Что надеть: твои вещи Rift', columns: ['Слот', 'Сейчас', 'Дальше'], rows: gearV.items.map(t => [t.name, t.sub || '—', t.hint || '—']),
      view: { ...gearV, note: mine
        ? 'Обычное снаряжение в Rift не действует: здесь свои вещи и свои статы. Надетое и лежащее в инвентаре Rift — из твоего профиля, статы вещей — из справочника. Лесенка в каждой плитке — от простой вещи к лучшей по Rift Time, ✓ — уже есть.'
        : (m.guest ? 'Обычное снаряжение в Rift не действует: здесь свои вещи и свои статы. Лесенка в каждой плитке — от простой вещи к лучшей по Rift Time. После входа на сайт здесь будут твои вещи из Rift.' : 'Обычное снаряжение в Rift не действует: здесь свои вещи и свои статы. Лесенка в каждой плитке — от простой вещи к лучшей по Rift Time. Hypixel не отдал твой инвентарь Rift: включи Inventory API в настройках SkyBlock или зайди в Rift, и здесь появятся твои вещи.') } });
    const timeV = riftTimeView(vctx, L);
    sections.push({ kind: 'table', news: 'rift-time', title: mine ? tx`Rift Time: у тебя ${clock(L.time.total)}` : 'Rift Time: из чего складывается', columns: ['Источник', 'Rift Time'], rows: timeV.items.map(t => [t.name, t.value || '—']),
      view: { ...timeV, note: 'Rift Time — сколько секунд можно пробыть в Rift за один визит. Здесь всё, что его даёт: сколько уже набрано и сколько можно набрать.' } });
    sections.push({
      kind: 'checklist', view: riftEyesView(vctx, r), title: tx`Глаза Porhtal: ${r.eyes.filter(e => e.done).length} из ${r.eyes.length}`,
      note: 'Каждый глаз добавляет Rift Time: до +280 с за все семь.',
      items: r.eyes.map(e => ({ text: tx`${e.name} — ${e.areaName}`, done: e.done, hint: e.done ? null : tx`${e.hint} (${posText(e.pos)})` })),
    });
    const mont = r.montezuma;
    sections.push({
      kind: 'checklist', title: tx`Montezuma: ${r.cats.filter(c => c.done).length} из 9 частей`, view: { ...riftCatsView(vctx, r), note: mont ? tx`Montezuma уже у тебя. Опытом он не качается: каждая часть души даёт +15 Rift Time, а 6 частей делают его Epic.` : 'Квест Sad Jacquelle в Wyld Woods и первая часть души дают питомца Montezuma. Части ищут с Dead Cat Detector.' },
      note: mont
        ? tx`Montezuma уже у тебя (${mont.tier === 'EPIC' ? 'Epic' : 'Rare'}). Он не качается опытом: каждая часть души даёт +15 с Rift Time, а 6 частей делают его Epic.`
        : 'Начни квест Sad Jacquelle в Wyld Woods и найди первую часть — получишь питомца Montezuma. Части ищи с Dead Cat Detector.',
      items: r.cats.map(c => ({ text: tx`Часть ${c.n} — ${c.areaName}`, done: c.done, hint: c.done ? null : c.hint })),
    });
    sections.push({
      kind: 'table', title: tx`Что купить за Motes (у тебя ${fmt(r.motes)})`, view: { ...riftShopView(vctx, r), note: 'Покупки, которые двигают прогресс. Цены — из лавок NPC в справочнике.' },
      columns: ['Предмет', 'Цена', 'Где', 'Зачем'],
      rows: r.shop.map(x => [
        { text: x.name, item: x.id, tone: x.owned ? 'muted' : undefined },
        { text: tx`${fmt(x.motes)} Motes${x.extra ? tx` + ${x.extra}` : ''}`, tone: x.owned ? 'muted' : x.affordable ? 'good' : undefined },
        tx`${x.npc}${x.areaName ? tx`, ${x.areaName}` : ''}`,
        x.owned ? 'уже есть' : x.why,
      ]),
    });
    sections.push({ kind: 'text', news: 'motes', title: 'Motes: как зарабатывать', text: MOTES_TIPS, view: { ...riftEarnView(vctx, r, { burgers: L.burgers, mirrorverse: !!m.rift?.quests?.mirrorverse }), note: 'Способы по порядку прохождения: чем дальше открыт Rift, тем больше Motes за то же время. Продавать вещи выгоднее после всех пяти McGrubber\'s Burger.' } });
    const sellV = cat ? riftSellView(vctx) : null;
    if (sellV) sections.push({ kind: 'table', title: 'Что у тебя можно продать Motes Grubber', columns: ['Вещь', 'Motes'], rows: sellV.items.map(t => [{ text: t.name, item: t.key }, t.value]),
      view: { ...sellV, note: 'Вещи из твоего инвентаря и Ender Chest в Rift, которые берёт Motes Grubber, по его цене с учётом съеденных McGrubber\'s Burger. Нужное для крафта сначала отложи.' } });
    const v = r.vamp;
    sections.push({
      kind: 'text', title: tx`Vampire Slayer: ${v.level} из ${v.max}`,
      view: { type: 'tiles', items: [
        { key: 'vs', icon: 'COVEN_SEAL', name: 'Riftstalker Bloodfiend', sub: tx`уровень ${v.level} из ${v.max}`, ...(m.guest ? {} : { bar: v.level / v.max }), text: 'Slayer-босс Rift в Stillgore Château. Квесты и награды — в Motes, бой идёт на Hearts и Rift Damage.', facts: [['Открывается', 'Globulate Timecharm и Sven Packmaster T3'], ['Квесты', 'T1 2 000 · T2 4 000 · T3 5 000 · T4 7 000 · T5 10 000 Motes'], ['Уровни дают', '+20, +30, +45, +60 и +80 Rift Time']], link: { guide: 'slayer-vampire', label: 'Гайд Riftstalker: что надеть, тиры, дроп, Motes' } },
        { key: 'vs3', icon: 'BLOODBADGE', name: 'Уровень 3', text: 'Bloodbadge, Vampiric Timecharm и Leggings of the Coven (+1 Hearts).', state: m.guest ? undefined : v.level >= 3 ? 'done' : undefined },
        { key: 'vs5', icon: 'VAMPIRE_DENTIST_RELIC', name: 'Уровень 5', text: 'Vampire Dentist Relic: работает и вне Rift. Lively Sepulture Chestplate и McGrubber\'s Burger с босса.', state: m.guest ? undefined : v.level >= 5 ? 'done' : undefined },
      ] },
      text: [
        'Квест берётся у Maddox в замке Stillgore Château (потом — по Maddox Badphone). Открывается после Globulate Timecharm и победы над Sven Packmaster T3. Босс — Riftstalker Bloodfiend.',
        'Цена квеста в Motes: T1 2 000 · T2 4 000 · T3 5 000 · T4 7 000 · T5 10 000. Уровни 1–5 дают +20 / +30 / +45 / +60 / +80 с Rift Time.',
        v.level < v.max ? tx`Опыт: ${fmt(v.xp)} из ${fmt(v.nextXp)} до уровня ${v.level + 1}.` : 'Максимальный уровень — готово.',
        'Уровень 3 открывает Bloodbadge и Vampiric Timecharm, уровень 5 — Vampire Dentist Relic (Bloodbadge + Unfanged Vampire Part, работает и вне Rift) и McGrubber\'s Burger.',
        'Perma-Jelled Garlic-Flavored Re-Heated Gummy Polar Bear (нужен Vampire Slayer 3) даёт +5 опыта Combat за убийства в Rift.',
      ],
    });
    const exp = riftExportView(vctx);
    if (exp) sections.push({ kind: 'table', title: 'Что вынести из Rift', columns: ['Аксессуар', 'Как получить'], rows: exp.items.map(t => [{ text: t.name, item: t.key }, t.hint || '—']),
      view: { ...exp, note: 'Аксессуары Rift, которые работают и в обычном мире: каждый добавляет Accessory Power. Выносят их через сундук у Inverted Sirius за Dark Auction.' } });
    sections.push({ kind: 'text', title: 'Как устроено время в Rift', text: MECHANICS, view: textTiles(MECHANICS, ['Вход', 'Rift Time', 'Что поднимает максимум', 'Respiration', 'Hearts', 'Перенос вещей', 'Таймчармы']) });

    return {
      summary: tx`Enigma Souls ${s.found}/${s.total} · таймчармы ${charmsDone}/${r.charms.length} · Motes ${fmt(r.motes)}`,
      status,
      level: { label: 'Enigma Souls', value: s.found, max: s.total },
      next: r.next.slice(0, 8),
      sections,
      rift: {
        motes: r.motes, current: r.current, riftTimeFromSouls: r.riftTimeFromSouls,
        souls: s.list.map(({ id, name, area, areaName, pos, hint, status, marked }) => ({ id, name, area, areaName, pos, hint, status, marked })),
        unexplained: s.unexplained, found: s.found, total: s.total,
        areas: r.areas.map(({ id, name, ru, visited, souls }) => ({ id, name, ru, visited, souls })),
        charms: r.charms, eyes: r.eyes.map(({ name, areaName, done }) => ({ name, areaName, done })),
        cats: r.cats.filter(c => c.done).length, montezuma: r.montezuma, vamp: r.vamp,
      },
    };
  },
};

export { AREAS };
