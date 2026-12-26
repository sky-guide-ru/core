// Где искать русский текст для английской версии и что не переводим.
// Пути — от папки core; api и web лежат рядом (../api, ../web), как в рабочей папке из CONTRIBUTING.md
export const SOURCES = ['src', '../api/src', '../web/src'];
export const EXCLUDE = [
  // Перевод описаний предметов на русский: в английской версии — оригинал из игры
  'src/items-ru/lib/lore.js', 'src/items-ru/lib/glossary.js', 'src/items-ru/lib/search.js', 'src/items-ru/lib/terms.js', 'src/items-ru/scripts',
  'i18n/lang.js', 'i18n/ru.js',
  // Только для владельца сайта: панели, почта
  '../api/src/monitor/', '../api/src/lib/mailer.js', '../web/src/pages/StatusMonitor.jsx', '../web/src/pages/FeedbackAdmin.jsx', '../web/src/pages/SurveyAdmin.jsx',
  // ИИ-советчик: промпт, сводка и инструменты читает только модель (на /en/ ей велено отвечать по-английски)
  'src/live-advisor/lib/', 'src/live-advisor/scripts/', '../api/src/live-advisor/integration/',
];
/** Файл словаря для исходника: ../web/src/pages/Money.jsx → client-pages-Money, src/x.js и ../api/src/x.js → server-x */
export const groupOf = file => file.replace(/^\.\.\/web\/src\//, 'client/').replace(/^(\.\.\/api\/)?src\//, 'server/').replace(/\.(m?js|jsx)$/, '').replace(/[\\/]/g, '-');

// Данные в JSON, которые сайт показывает как есть: русские строки из них тоже идут в словарь (поля _comment — нет)
export const DATA = ['src/catalog/data/gear-ladders.json', 'src/catalog/data/equipment-ladders.json', 'src/catalog/data/armor-facts.json', 'src/catalog/data/stage-facts.json', 'src/catalog/data/trophy-facts.json', 'src/catalog/data/tool-enchant-facts.json', 'src/catalog/data/gear-enchant-facts.json'];
// Данные, из которых сайт показывает только часть полей (остальное — источники и заметки для сверки): файл → поля
export const DATA_FIELDS = {
  'src/plan/data/route.json': ['title', 'why', 'note'], // «Что делать»: название цели, «зачем», первое предложение заметки
  'src/catalog/data/feature-facts.json': ['title', 'gives', 'note', 'skillHowto', 'spawn', 'seaSeason', 'also', 'how'], // «Что делать»: направления и дополнительные занятия; как качать скиллы в режиме (Stranded); где появляется моб и что ещё добывается на своём острове (Stranded, «где взять»)
  'src/catalog/data/pet-facts.json': ['how', 'npcWhere'], // «Что делать»: откуда питомец
  'src/catalog/data/npc-facts.json': ['condition', 'place'], // «Продаёт не всегда: …», где стоит NPC
  'src/catalog/data/quest-facts.json': ['place', 'ask', 'hint'], // шаги квеста Romero and Juliette
  'src/catalog/data/rift-facts.json': ['extra'], // гайд Rift: условия входа в зону
  'src/catalog/data/mutation-facts.json': ['text'], // Greenhouse: особые правила мутаций
  'src/catalog/data/mob-facts.json': ['event'], // «появляется только …»: акулы, существа Spooky Festival, мобы мэра Jerry
  'src/catalog/data/slayer-facts.json': ['t5', 'note'], // план: чем T5 отличается от прежних тиров; гайд: чем бить босса
};
/** Русские строки JSON-данных; fields — только строки под этими ключами (на любой глубине) */
export function dataStrings(json, fields = null) {
  const out = [];
  const walk = (v, k, on) => {
    if (typeof v === 'string') { if (on && /[А-Яа-яЁё]/.test(v) && !/^[_$]/.test(k || '')) out.push(v); }
    else if (Array.isArray(v)) for (const x of v) walk(x, k, on);
    else if (v && typeof v === 'object') for (const kk in v) walk(v[kk], kk, on || !!fields?.includes(kk));
  };
  walk(json, null, !fields);
  return out;
}
/** Все файлы данных со своими полями: [путь, поля или null] */
export const dataFiles = () => [...DATA.map(f => [f, null]), ...Object.entries(DATA_FIELDS)];
