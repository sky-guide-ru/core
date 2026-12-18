// Опрос «Этапы прогресса» (страница по ссылке /#/progress-survey): данные для будущего движка плана «Что делать».
// Текст и смысл вопросов — /mnt/project-files/docs/progress-survey-draft.md (у каждого вопроса там «→ что даёт движку»).
// Проходится один раз на ник: анкета отправляется целиком, вместе со снимком профиля из API (snapshotOf),
// чтобы ответы новичков и профи можно было разделить по цифрам, а не со слов (tierOf).
// id вопросов, строк и вариантов НЕ менять после выкладки: по ним считаются итоги. Игровые термины — по-английски.
import { summarizeForCompare } from '../compare.js';

export const SURVEY_ID = 'progress-2026-11';
export const TEXT_MAX = 600;
export const OTHER_MAX = 120;

const DK = ['dk', 'Не знаю'];
const OTHER = ['other', 'Другое'];
const STAGES = [['start', 'Старт'], ['early', 'Ранний'], ['mid', 'Средний'], ['late', 'Поздний'], ['end', 'Эндгейм']];
const SLAYER_OPTS = [['zombie', 'Revenant Horror'], ['spider', 'Tarantula Broodfather'], ['wolf', 'Sven Packmaster'], ['enderman', 'Voidgloom Seraph'], ['blaze', 'Inferno Demonlord'], ['vampire', 'Riftstalker Bloodfiend']];
const ARMOR = [['dchest', 'Броня из сундуков данжей (Zombie Soldier, Skeleton Grunt и т. п.)'], ['dragon', 'Young, Strong или Unstable Dragon'], ['superior', 'Superior Dragon'], ['sa', 'Shadow Assassin'], ['wither', 'Necron, Storm, Goldor или Maxor'], ['slayer', 'Броня слееров'], OTHER, ['nr', 'Не помню']];
const SLAYER_ARMOR = [...ARMOR.slice(0, 5), ['revenant', 'Revenant'], ['tarantula', 'Tarantula'], ['fd', 'Final Destination'], OTHER, ['nr', 'Не помню']];
const WEAPON = [['aotd', 'Aspect of the Dragons'], ['livid', 'Livid Dagger'], ['sceptre', 'Spirit Sceptre'], ['giant', "Giant's Sword"], ['bow', 'Juju Shortbow или Terminator'], ['wither', 'Hyperion, Valkyrie, Astraea или Scylla'], OTHER, ['nr', 'Не помню']];
const HELP = [['mp', 'Accessories (поднять Accessory Power)'], ['pet', 'Питомец получше'], ['reforge', 'Reforges и Enchantments'], ['armor', 'Следующий сет брони'], ['weapon', 'Оружие получше'], ['levels', 'Уровень Catacombs и класса (походить ниже этажом)'], ['slayer', 'Вещи со слееров'], ['potions', 'Зелья'], ['carry', 'Кэрри'], OTHER, DK];
const NOT_LEVELED = ['none', 'Не качал'];

// Профили для экрана «Совет новичку»: игрок видит один, не выше своей ступени (T1 — только A)
export const ARCHETYPES = {
  A: {
    title: 'Профиль A — ранний этап',
    lines: ['SkyBlock Level 40', 'Combat 14 · Mining 10 · Farming 15', 'Catacombs 0 · Слееров нет', 'Броня Leaflet', '1,5 млн монет · Accessory Power 60'],
    rows: [['a1', 'Combat до 15 и сходить в Catacombs Entrance'], ['a2', 'Mining до 12 и попасть в Dwarven Mines'], ['a3', 'Первый Revenant Horror (T1–T2)'], ['a4', 'Собрать дешёвые аксессуары'], ['a5', 'Больше Minions и их улучшение'], ['a6', 'Купить драконью броню'], ['a7', 'Начать Garden'], ['a8', 'Качать Fishing'], ['a9', 'Копить на оружие за 100+ млн']],
  },
  B: {
    title: 'Профиль B — средний этап',
    lines: ['SkyBlock Level 150', 'Combat 26 · Catacombs 12 (пройден F4)', 'Slayer LVL: Revenant 5 · Tarantula 3 · Sven 3', 'Mining 25 · HOTM 4', 'Strong Dragon + Aspect of the Dragons', '40 млн монет · Accessory Power 300'],
    rows: [['b1', 'Catacombs до 14 и пройти F5'], ['b2', 'Купить Superior Dragon'], ['b3', 'Пройти Sven T4 и начать Voidgloom Seraph'], ['b4', 'Фармить Revenant T4 до LVL 7 (откроет T5)'], ['b5', 'Accessories до Accessory Power 500'], ['b6', 'HOTM 5–7 и гемы в Crystal Hollows'], ['b7', 'Kuudra (Basic) на Crimson Isle'], ['b8', 'Копить на Hyperion'], ['b9', 'Поднять Garden']],
  },
  C: {
    title: 'Профиль C — поздний этап',
    lines: ['SkyBlock Level 260', 'Catacombs 26 (пройден F7)', 'Voidgloom LVL 3 · HOTM 7 · Garden 9', 'Shadow Assassin + Livid Dagger', '400 млн монет · Accessory Power 800'],
    rows: [['c1', 'Master Mode M1–M3'], ['c2', 'Броня Necron, Storm или Goldor'], ['c3', 'Terminator или Hyperion'], ['c4', 'Accessory Power 1 000+'], ['c5', 'Voidgloom T4'], ['c6', 'Kuudra Hot и выше'], ['c7', 'Garden 12+ и Farming Fortune'], ['c8', 'HOTM 9–10 и Glacite'], ['c9', 'Начать Inferno Demonlord']],
  },
};

// Типы: one — один вариант; multi — несколько (max; ordered — порядок выбора важен); text — свободный ответ;
// grid — строки × столбцы, в строке один столбец (или до max); form — несколько полей, при rows — набор полей на каждую строку.
// other: true — у варианта «Другое» поле для своего текста.
export const SCREENS = [
  {
    id: 'stages', icon: '🗺', title: 'Этапы игры',
    questions: [
      {
        id: 'st_stage_map', type: 'grid', text: 'К какому этапу игры ты бы отнёс каждый рубеж?', hint: 'Старт — первые дни, дальше на твоё усмотрение.',
        cols: [...STAGES, DK],
        rows: [['minions', 'Первый набор Minions на острове'], ['entrance', 'Первый поход в Catacombs (Entrance)'], ['dwarven', 'Доступ в Dwarven Mines'], ['slayer3', 'Первый Slayer T3 (любой)'], ['f3', 'Пройден F3'], ['garden10', 'Garden 10'], ['hotm7', 'HOTM 7'], ['kuudra', 'Первый Kuudra (Basic)'], ['f7', 'Пройден F7'], ['mp1000', 'Accessory Power 1 000'], ['weapon500', 'Первое оружие от 500 млн (Hyperion, Terminator)']],
        shuffleRows: true,
      },
      { id: 'st_self', type: 'one', text: 'На каком этапе ты сам сейчас?', options: STAGES, ordinal: true },
      {
        id: 'st_branch_order', type: 'multi', max: 3, ordered: true,
        text: 'Новый игрок без предпочтений. В каком порядке ты бы вёл его по направлениям?', hint: 'Выбери первые три по порядку.',
        options: [['combat', 'Combat и Slayers'], ['dungeons', 'Dungeons'], ['mining', 'Mining'], ['farming', 'Farming и Garden'], ['fishing', 'Fishing'], ['foraging', 'Foraging'], ['money', 'Деньги (Minions, Bazaar)'], ['acc', 'Accessories (Accessory Power)']],
      },
      { id: 'st_stuck_free', type: 'text', text: 'Где ты дольше всего застревал за всю игру и что в итоге помогло?' },
    ],
  },
  {
    id: 'dungeons', icon: '⚔', title: 'Бой и данжи',
    questions: [
      {
        id: 'dg_clear_gear', type: 'form', text: 'В чём ты впервые прошёл этот этаж?', hint: 'Броня и главное оружие.',
        rows: [['f3', 'F3'], ['f5', 'F5'], ['f7', 'F7'], ['m3', 'M3']],
        fields: [{ id: 'armor', label: 'Броня', options: ARMOR, other: true }, { id: 'weapon', label: 'Оружие', options: WEAPON, other: true }],
      },
      {
        id: 'dg_stuck', type: 'form', text: 'Какой следующий этаж у тебя не получается и что мешает?',
        fields: [
          { id: 'floor', label: 'Этаж', options: [['f1', 'F1'], ['f2', 'F2'], ['f3', 'F3'], ['f4', 'F4'], ['f5', 'F5'], ['f6', 'F6'], ['f7', 'F7'], ['none', 'Ещё не пробовал']] },
          { id: 'why', label: 'Что мешает (до 2)', max: 2, options: [['dmg', 'Мало урона'], ['die', 'Быстро умираю'], ['cata', 'Не хватает уровня Catacombs'], ['party', 'Не собирается группа'], ['mech', 'Не понимаю механики этажа'], ['time', 'Ничего, просто не дошли руки']] },
        ],
      },
      { id: 'dg_bypass', type: 'multi', max: 3, other: true, text: 'Когда на следующий этаж не хватает сил, что помогает быстрее всего?', hint: 'До трёх.', options: HELP },
      { id: 'dg_mistake_free', type: 'text', text: 'Какая самая частая ошибка новичков в бою или в данжах?' },
    ],
  },
  {
    id: 'slayers', icon: '🗡', title: 'Слееры',
    questions: [
      { id: 'sl_order', type: 'multi', max: 3, ordered: true, text: 'В каком порядке новичку брать слееров?', hint: 'Выбери первых трёх по порядку.', options: SLAYER_OPTS },
      {
        id: 'sl_wall', type: 'form', text: 'Какой босс и тир был (или сейчас) для тебя самой тяжёлой стеной?',
        fields: [
          { id: 'boss', label: 'Босс', options: SLAYER_OPTS },
          { id: 'tier', label: 'Тир', options: [['t1', 'T1'], ['t2', 'T2'], ['t3', 'T3'], ['t4', 'T4'], ['t5', 'T5']] },
          { id: 'status', label: 'Статус', options: [['done', 'Уже прошёл'], ['stuck', 'Пока не получается']] },
          { id: 'armor', label: 'В какой броне прошёл', options: SLAYER_ARMOR, other: true, when: ['status', 'done'] },
          { id: 'help', label: 'Что помогло или помогло бы (до 2)', max: 2, options: HELP, other: true },
        ],
      },
      { id: 'sl_start', type: 'one', text: 'Когда новичку пора начинать слееров?', options: [['unlock', 'Сразу, как только откроются'], ['armor', 'После первой нормальной брони'], ['floors', 'После первых этажей Catacombs'], ['weapon', 'Когда есть хорошее оружие'], DK] },
      { id: 'sl_loot_free', type: 'text', text: 'Какие вещи со слееров реально стоит добывать, а какие — пустая трата времени?' },
    ],
  },
  {
    id: 'gathering', icon: '⛏', title: 'Майнинг, фарм, рыбалка',
    questions: [
      { id: 'mn_wall', type: 'one', skill: 'mining', text: 'Где в Mining было тяжелее всего продвинуться?', options: [['powder', 'Набрать Powder и токены HOTM'], ['speed', 'Mining Speed для гемов'], ['hollows', 'Попасть в Crystal Hollows'], ['drill', 'Купить и улучшить Drill'], ['glacite', 'Glacite Tunnels и холод'], ['shafts', 'Mineshafts и Corpses'], ['nowall', 'Стены не было'], NOT_LEVELED] },
      { id: 'fm_wall', type: 'one', skill: 'farming', text: 'Где в Farming было тяжелее всего продвинуться?', options: [['garden', 'Поднять уровень Garden'], ['tool', 'Инструмент получше'], ['fortune', 'Набрать Farming Fortune'], ['pests', 'Pests'], ['jacob', "Медали Jacob's Contests"], ['nowall', 'Стены не было'], NOT_LEVELED] },
      { id: 'fs_wall', type: 'one', skill: 'fishing', text: 'Где в Fishing было тяжелее всего продвинуться?', options: [['level', 'Уровень Fishing'], ['rod', 'Удочка получше'], ['scc', 'Sea Creature Chance'], ['kill', 'Убивать сильных морских мобов'], ['lava', 'Рыбалка в лаве на Crimson Isle'], ['trophy', 'Trophy Fish'], ['nowall', 'Стены не было'], NOT_LEVELED] },
      { id: 'gather_pays_free', type: 'text', text: 'С какого момента Mining, Farming или Fishing начинает приносить нормальные деньги?', hint: 'Назови уровень, вещь или число.' },
    ],
  },
  {
    id: 'money', icon: '💰', title: 'Деньги и аксессуары',
    questions: [
      {
        id: 'mo_by_stage', type: 'grid', max: 2, text: 'Как лучше всего зарабатывать на каждом этапе?', hint: 'В каждой строке до двух.',
        rows: [['u10', 'До 10 млн'], ['u300', '10–300 млн'], ['o300', 'Больше 300 млн']],
        cols: [['minions', 'Minions'], ['flip', 'Перепродажа на Bazaar'], ['crops', 'Фарм культур'], ['mining', 'Mining (гемы, Powder)'], ['dungeons', 'Dungeons'], ['slayers', 'Slayers'], ['kuudra', 'Kuudra'], ['fishing', 'Fishing'], ['forge', 'Forge'], DK],
      },
      { id: 'mp_start', type: 'one', text: 'Когда стоит всерьёз собирать Accessory Bag?', options: [['start', 'С самого начала, дешёвые аксессуары'], ['armor', 'После первой нормальной брони'], ['dungeons', 'Когда начинаешь Dungeons'], ['late', 'Только на позднем этапе'], DK] },
      {
        id: 'mo_traps', type: 'multi', max: 3, other: true, text: 'На что новички чаще всего тратят деньги зря?', hint: 'До трёх.',
        options: [['weapon', 'Дорогое оружие, которое скоро заменят'], ['armor', 'Броня «на вырост», которую ещё не потянуть'], ['minions', 'Высокие тиры Minions'], ['enchants', 'Дорогие Enchantments на временные вещи'], ['pets', 'Питомцы не по этапу'], ['flip', 'Перепродажа на Bazaar без опыта'], ['gems', 'Камни и reforges на старте'], OTHER, DK],
      },
      { id: 'mo_best_free', type: 'text', text: 'Какая покупка окупилась у тебя сильнее всего и на каком этапе?' },
    ],
  },
  {
    id: 'advice', icon: '🧭', title: 'Совет новичку',
    questions: [
      { id: 'adv_matrix', type: 'grid', star: true, text: 'Что этому игроку делать сейчас, что позже, а что вообще не нужно?', hint: 'Отметь звездой самое первое.', cols: [['now', 'Сейчас'], ['later', 'Позже'], ['no', 'Не нужно']], rows: [] },
      { id: 'adv_missing_free', type: 'text', text: 'Чего не хватает в списке для этого игрока?' },
      { id: 'adv_self_free', type: 'text', text: 'Один совет, который ты дал бы себе в начале игры.' },
    ],
  },
];

const QUESTIONS = SCREENS.flatMap(s => s.questions);

// ---------- Профиль игрока ----------

/** Ступень по SkyBlock Level (стартовые границы, уточняются по ответам «На каком этапе ты сам») */
export function tierOf(sb) {
  const n = Number(sb) || 0;
  return n >= 330 ? 4 : n >= 240 ? 3 : n >= 100 ? 2 : 1;
}

/** Снимок профиля к анкете: только цифры для разбора ответов (без инвентаря и ников друзей) */
export function snapshotOf(v) {
  const s = summarizeForCompare(v);
  const d = v.member?.dungeons || {};
  const counts = (o, p) => Object.fromEntries(Object.entries(o || {}).filter(([, n]) => Number(n) > 0).map(([k, n]) => [p + k, Number(n)]));
  const names = list => (list || []).filter(Boolean).map(it => it.rawName || it.name || it.id).filter(Boolean);
  return {
    nick: s.player.name || null, profile: s.profile || null, mode: s.gameMode || 'normal',
    sb: Math.floor(s.sbLevel || 0), tier: tierOf(s.sbLevel),
    skills: Object.fromEntries(Object.entries(s.skills).map(([k, x]) => [k, x.level])),
    skillAverage: Math.round((s.skillAverage || 0) * 10) / 10,
    cata: s.dungeons.level, classes: Object.fromEntries(Object.entries(s.dungeons.classes).map(([k, c]) => [k, c.level])),
    floors: { ...counts(d.floors, 'f'), ...counts(d.masterFloors, 'm') },
    slayers: Object.fromEntries(Object.entries(s.slayers).map(([k, x]) => [k, x.level])),
    hotm: s.mining.hotm, garden: s.garden.level, mp: s.accessories.mp,
    networth: s.networth?.total ?? null, coins: Math.round((s.purse || 0) + (s.bank || 0)),
    armor: names(s.gear.armor), weapons: names(s.gear.weapons),
    apiOff: !!v.member?.apiDisabled,
  };
}

// ---------- Анкета под игрока ----------

const hash = s => [...String(s || '')].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

/** Какой профиль показать на экране «Совет новичку»: не выше ступени игрока, выбор постоянный для ника */
export function archetypeFor(snap) {
  const allowed = ['A', 'B', 'C'].slice(0, Math.min(3, snap?.tier || 1));
  return allowed[hash(String(snap?.nick || '').toLowerCase()) % allowed.length];
}

/**
 * Вопросы для этого игрока: строки «в чём прошёл этаж» — только пройденные этажи, «где застрял» — только без F7,
 * «самая тяжёлая стена у слееров» — только с опытом слееров. Без профиля (snap = null) — всё, кроме строк этажей.
 */
export function formFor(snap) {
  const floors = snap?.floors || {};
  const slayerXp = Object.values(snap?.slayers || {}).some(l => l > 0);
  const arch = archetypeFor(snap);
  const screens = SCREENS.map(sc => ({
    ...sc,
    questions: sc.questions.map(q => {
      if (q.id === 'dg_clear_gear') {
        const rows = q.rows.filter(([id]) => floors[id] > 0);
        return rows.length ? { ...q, rows } : null;
      }
      if (q.id === 'dg_stuck' && floors.f7 > 0) return null;
      if (q.id === 'sl_wall' && snap && !slayerXp) return null;
      if (q.id === 'adv_matrix') return { ...q, rows: ARCHETYPES[arch].rows, profile: { id: arch, title: ARCHETYPES[arch].title, lines: ARCHETYPES[arch].lines } };
      // «Не качал» — первым у тех, у кого скилл ниже 15
      if (q.skill && snap && (snap.skills?.[q.skill] ?? 0) < 15) return { ...q, options: [NOT_LEVELED, ...q.options.filter(o => o[0] !== 'none')] };
      return q;
    }).filter(Boolean),
  }));
  return { id: SURVEY_ID, archetype: arch, screens };
}

// ---------- Проверка ответов ----------

const clip = (s, n) => String(s ?? '').replace(/[\u0000-\u0008\u000b-\u001f\u007f‪-‮⁦-⁩]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);

/** Выбор из списка: массив id (или один id) → разрешённые, без повторов, не больше max */
function pick(v, options, max) {
  const allowed = new Set(options.map(o => o[0]));
  const list = [...new Set([].concat(v ?? []).map(String))].filter(x => allowed.has(x));
  return list.slice(0, max || 1);
}

function cleanSel(a, { options, max, other }) {
  const o = pick(a?.o, options, max);
  const out = o.length ? { o } : null;
  if (out && other && o.includes('other')) { const t = clip(a?.other, OTHER_MAX); if (t) out.other = t; }
  return out;
}

function cleanFields(a, fields) {
  const out = {};
  for (const f of fields) {
    if (f.when && out[f.when[0]]?.o?.[0] !== f.when[1]) continue;
    const v = cleanSel(a?.[f.id], f);
    if (v) out[f.id] = v;
  }
  return Object.keys(out).length ? out : null;
}

/** Один ответ под вопрос анкеты. null — пусто */
export function cleanAnswer(q, a) {
  if (a == null) return null;
  switch (q.type) {
    case 'text': { const t = clip(a, TEXT_MAX); return t || null; }
    case 'one': return cleanSel(a, { ...q, max: 1 });
    case 'multi': return cleanSel(a, q);
    case 'grid': {
      const out = {};
      for (const [rid] of q.rows) { const o = pick(a?.[rid], q.cols, q.max || 1); if (o.length) out[rid] = o; }
      if (q.star && typeof a?.star === 'string' && q.rows.some(r => r[0] === a.star)) out.star = a.star;
      return Object.keys(out).length ? out : null;
    }
    case 'form': {
      if (!q.rows) return cleanFields(a, q.fields);
      const out = {};
      for (const [rid] of q.rows) { const v = cleanFields(a?.[rid], q.fields); if (v) out[rid] = v; }
      return Object.keys(out).length ? out : null;
    }
    default: return null;
  }
}

/** Вся анкета: только вопросы, которые этот игрок видел. Возвращает { answers, answered } */
export function cleanAnswers(form, raw) {
  const answers = {};
  for (const sc of form.screens) for (const q of sc.questions) {
    const v = cleanAnswer(q, raw?.[q.id]);
    if (v != null) answers[q.id] = v;
  }
  return { answers, answered: Object.keys(answers).length };
}

// ---------- Итоги для владельца ----------

const TIER_NAMES = { 1: 'Новичок', 2: 'Средний', 3: 'Опытный', 4: 'Эндгейм' };

/** Счётчик: всего, по ступеням, по языку, последняя анкета */
export function statsOf(list) {
  const byTier = { 1: 0, 2: 0, 3: 0, 4: 0 }, byLang = { ru: 0, en: 0 };
  let last = 0;
  for (const r of list) { byTier[r.snap?.tier || 1]++; byLang[r.lang === 'en' ? 'en' : 'ru']++; last = Math.max(last, r.at || 0); }
  return { total: list.length, byTier, tierNames: TIER_NAMES, byLang, last };
}

const label = (opts, id) => (opts.find(o => o[0] === id) || [id, id])[1];
const sel = (a, opts) => (a ? a.o.map(id => label(opts, id)).join(' > ') + (a.other ? ` (${a.other})` : '') : '');

/** Столбцы CSV: по столбцу на вопрос, строку таблицы, поле формы */
function columns() {
  const cols = [];
  for (const q of QUESTIONS) {
    const push = c => cols.push({ ...c, qid: q.id });
    if (q.type === 'text' || q.type === 'one' || q.type === 'multi') push({ head: q.id, get: a => (q.type === 'text' ? a || '' : sel(a, q.options)) });
    else if (q.type === 'grid' && q.id === 'adv_matrix') {
      for (const [k, A] of Object.entries(ARCHETYPES)) for (const [rid, rl] of A.rows) push({ head: `adv_${k}:${rid} ${rl}`, get: (a, r) => (r.archetype === k && a?.[rid] ? label(q.cols, a[rid][0]) + (a.star === rid ? ' ★' : '') : '') });
    } else if (q.type === 'grid') {
      for (const [rid, rl] of q.rows) push({ head: `${q.id}:${rid} ${rl}`, get: a => (a?.[rid] || []).map(id => label(q.cols, id)).join(' + ') });
    } else if (q.type === 'form') {
      const rows = q.rows || [[null, '']];
      for (const [rid, rl] of rows) for (const f of q.fields) push({ head: `${q.id}:${rid ? rid + '.' : ''}${f.id}${rl ? ' ' + rl : ''} ${f.label}`, get: a => sel((rid ? a?.[rid] : a)?.[f.id], f.options) });
    }
  }
  return cols;
}

/** Все анкеты таблицей: ник, ступень и цифры профиля, затем ответы. BOM — чтобы Excel сразу открыл кириллицу */
export function toCsv(list) {
  const cell = v => { const s = String(v ?? ''); return /[",;\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const qcols = columns();
  const SK = ['combat', 'mining', 'farming', 'fishing', 'foraging', 'enchanting', 'alchemy', 'taming'];
  const SL = SLAYER_OPTS.map(o => o[0]);
  const head = ['n', 'at', 'lang', 'nick', 'mode', 'sb', 'tier', 'cata', ...SK, ...SL.map(k => `slayer_${k}`), 'hotm', 'garden', 'mp', 'networth', 'floors', 'armor', 'weapons', 'seconds', 'archetype', ...qcols.map(c => c.head)];
  const rows = [head];
  [...list].sort((a, b) => (a.at || 0) - (b.at || 0)).forEach((r, i) => {
    const s = r.snap || {};
    rows.push([i + 1, r.at ? new Date(r.at).toISOString().slice(0, 16).replace('T', ' ') : '', r.lang || 'ru', r.nick || s.nick || '', s.mode || '', s.sb ?? '', s.tier ?? '', s.cata ?? '',
      ...SK.map(k => s.skills?.[k] ?? ''), ...SL.map(k => s.slayers?.[k] ?? ''), s.hotm ?? '', s.garden ?? '', s.mp ?? '', s.networth != null ? Math.round(s.networth) : '',
      Object.entries(s.floors || {}).map(([k, n]) => `${k}:${n}`).join(' '), (s.armor || []).join('; '), (s.weapons || []).join('; '), r.seconds ?? '', r.archetype || '',
      ...qcols.map(c => c.get(r.answers?.[c.qid], r))]);
  });
  return '﻿' + rows.map(x => x.map(cell).join(',')).join('\r\n');
}
