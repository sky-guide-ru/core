// Гайд «Подключить профиль к сайту»: как новичку открыть профиль для сайтов — зайти в SkyBlock,
// включить пять переключателей API Settings и (по желанию) Banking API. Личный слой: что сайт видит у игрока сейчас.
// Меню, значки, команды — официальная вики (проверено 23.12.2026):
//   https://hypixelskyblock.minecraft.wiki/w/Settings#API_Settings (переключатели, «only apply to the current profile»,
//   Island Settings «shared with your co-op partners», только на Private Island и в Garden),
//   https://hypixelskyblock.minecraft.wiki/w/SkyBlock_Menu (Nether Star в последней ячейке, /sbmenu),
//   https://hypixelskyblock.minecraft.wiki/w/Commands (/skyblock, /viewsettings, /settings — общие настройки Hypixel, /is).
// Факты игры здесь только о меню настроек: в справочнике (catalog) их нет — это не предметы и не механики.
import { tx } from '../../i18n/msg.js';
import { API_SWITCHES } from '../parse/api-access.js';

/** Шаги по порядку. key — для вида на сайте (схема меню, ролик), cmds — команды чата. */
export const STEPS = [
  { key: 'join', title: 'Зайди в SkyBlock', cmds: ['/skyblock'],
    text: 'На сервере mc.hypixel.net открой чат (клавиша T) и напиши команду ниже. Сайт видит только тех, кто хотя бы раз заходил в SkyBlock.' },
  { key: 'menu', title: 'Открой настройки SkyBlock', cmds: ['/viewsettings', '/sbmenu'],
    text: 'Напиши /viewsettings. Или открой SkyBlock Menu: нажми 9 (Nether Star в последней ячейке) и правую кнопку мыши, либо напиши /sbmenu. В меню выбери Settings (Redstone Torch).',
    warn: 'Не путай с /settings: там тоже есть пункт API Settings, но это настройки всего Hypixel, а не SkyBlock.' },
  { key: 'api', title: 'API Settings: все пять зелёные',
    text: 'В Settings нажми API Settings (Comparator). Под каждым значком лежит краска: серая — выключено, зелёная — включено. Проверь, что все пять зелёные, а серые нажми.',
    note: 'Настройки действуют только на текущий профиль. Если профилей несколько, проверь каждый.' },
  { key: 'bank', title: 'Банк — по желанию', cmds: ['/is'],
    text: 'Монеты в банке включаются отдельно и только на своём острове: /is, затем Settings → Island Settings (Redstone Repeater) → Banking API. Без него сайт считает только монеты в кошельке.',
    note: 'В коопе эта настройка общая на всех. Personal Bank Vault из прошлого шага — хранилище вещей, а не монеты.' },
  { key: 'check', title: 'Вернись на сайт',
    text: 'Введи ник и нажми «Обновить». Hypixel обновляет данные не сразу: если профиль всё ещё неполный, проверь ещё раз чуть позже.' },
];

/** Частые проблемы: что видно на сайте → что делать. */
export const TROUBLE = [
  { name: 'Игрока нет в Minecraft', text: 'В нике опечатка. Ник пишется латиницей, цифрами и _, как в игре. Если ник меняли, введи новый.' },
  { name: 'Нет профиля SkyBlock', text: 'Игрок ещё не заходил в SkyBlock. Зайди туда (шаг 1) и через некоторое время проверь снова.' },
  { name: 'Открыт не тот профиль', text: 'Сайт открывает профиль, в котором играли последним. Другой выбирается в списке под ником вверху.' },
  { name: 'Скиллы на нуле, снаряжения нет', text: 'Выключены переключатели из шага 3. Если профиль совсем новый, там и правда пока пусто — это нормально.' },
];

const STATE_TEXT = { on: 'видно', off: 'выключено', unknown: 'пока нет данных' };

export function build(m) {
  const guest = !!m?.guest;
  const acc = !guest ? m?.apiAccess : null;
  const off = acc ? API_SWITCHES.filter(s => acc[s.key] === 'off') : [];
  const unknown = acc ? API_SWITCHES.filter(s => acc[s.key] === 'unknown') : [];
  const sections = [];
  if (acc) {
    sections.push({
      kind: 'checklist', id: 'mine', news: 'mine', title: 'Что сайт видит в твоём профиле',
      note: unknown.length ? '«Пока нет данных» — раздел выключен или в нём ещё пусто: у нового профиля так бывает.' : undefined,
      items: [
        ...API_SWITCHES.map(s => ({ key: s.key, text: tx`${s.name}: ${STATE_TEXT[acc[s.key]]}`, done: acc[s.key] === 'on', state: acc[s.key] })),
        { key: 'banking', text: tx`Banking API: ${STATE_TEXT[acc.banking]}`, done: acc.banking === 'on', state: acc.banking, hint: 'по желанию' },
      ],
    });
  }
  sections.push({
    kind: 'steps', id: 'how', news: 'how', title: 'Как открыть профиль для сайта',
    items: STEPS.map(s => ({ key: s.key, title: s.title, text: [s.text, s.warn, s.note].filter(Boolean).join(' '), cmds: s.cmds || [], warn: s.warn, note: s.note, main: s.text })),
  });
  sections.push({ kind: 'cards', id: 'trouble', title: 'Профиль всё ещё не виден?', items: TROUBLE.map(t => ({ name: t.name, text: t.text })) });

  const summary = !acc ? 'Пять переключателей в настройках SkyBlock решают, что сайт видит в профиле. Проверить их — пара шагов.'
    : off.length ? tx`Сайт не видит: ${off.map(s => s.name).join(', ')}. Ниже — как включить.`
      : unknown.length ? tx`Пока нет данных: ${unknown.map(s => s.name).join(', ')}. У нового профиля это нормально.`
        : 'Сайт видит все пять разделов профиля.';
  return {
    summary,
    status: acc ? (off.length ? 'progress' : 'done') : 'start',
    next: off.map((s, i) => ({ title: tx`Включи API: ${s.name}`, why: 'SkyBlock Menu → Settings → API Settings', priority: 90 - i })),
    sections,
  };
}

export default { id: 'setup', title: 'Подключить профиль к сайту', icon: 'REDSTONE_COMPARATOR', group: 'other', build };
