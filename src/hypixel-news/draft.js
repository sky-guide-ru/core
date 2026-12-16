// Пересказ поста Hypixel для вкладки «Новости Hypixel»: запрос к Claude, проверка черновика и вид для сайта.
// Текст Hypixel целиком не копируем: модель пишет короткий пересказ своими словами на русском и английском,
// а checkDraft сверяет каждое число пересказа с оригиналом. Публикует черновик владелец.
import { NEWS_LINK } from '../news/links.js';
import { postSource } from './wiki.js';

export const STAGES = ['live', 'alpha', 'shop', 'info'];
export const STAGE_RU = { live: 'В игре', alpha: 'Тест на Alpha', shop: 'Магазин и акции', info: 'Анонс' };
export const DRAFT_MODEL = 'claude-sonnet-5-5';

/**
 * Ярлык поста по оригиналу: метка вики и заголовок поста главнее ответа модели (suggested).
 * Упоминание прошлой Alpha в тексте релиза пост в тесты не переводит: смотрим только заголовок.
 * Ярлык, выбранный владельцем вручную (stageEdited), не трогаем.
 */
export function postStage(p, suggested) {
  if (p.stageEdited) return p.stage;
  const title = p.srcTitle || '';
  if (p.alpha || /\b(?:alpha (?:network|test(?:ing)?|update|patch)|on (?:the )?alpha)\b|^\[?alpha\b/i.test(title)) return 'alpha';
  if (/\b(?:fire sale|sale|bundles?|store|discounts?)\b/i.test(title)) return 'shop';
  if (/\b(?:preview|teaser|upcoming|maintenance|announc(?:ing|ement))\b/i.test(title)) return 'info';
  if (/\b(?:skyblock v?\d+\.\d+|patch notes|hotfix(?:es)?|now live)\b/i.test(title)) return 'live';
  if (p.announcement && suggested !== 'shop') return 'info';
  return STAGES.includes(suggested) ? suggested : 'info';
}
const MAX_SOURCE = 60_000;

const BODY = {
  type: 'object', additionalProperties: false, required: ['title', 'lead', 'top', 'sections'],
  properties: {
    title: { type: 'string' }, lead: { type: 'string' },
    top: { type: 'array', items: { type: 'string' } },
    sections: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['title', 'items'],
      properties: { title: { type: 'string' }, items: { type: 'array', items: { type: 'string' } } } } },
  },
};
export const DRAFT_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['skyblock', 'stage', 'ru', 'en'],
  properties: { skyblock: { type: 'boolean' }, stage: { type: 'string', enum: STAGES }, ru: BODY, en: BODY },
};

export const DRAFT_SYSTEM = `Ты пишешь раздел «Новости Hypixel» сайта Sky Guide (гид по Hypixel SkyBlock). На входе — пост администрации Hypixel на английском. Нужен короткий пересказ своими словами на русском (ru) и тот же пересказ на английском (en). Это не перевод: фразы поста не копируй, длинных цитат не делай.

Что вернуть:
- skyblock: false, если пост вообще не про SkyBlock (другие режимы Hypixel); иначе true.
- stage: live — изменения уже в игре; alpha — тест на Alpha Network, Release Candidate; shop — магазин, наборы, скидки, косметика; info — анонс, планы, ответы разработчиков.
- title: до 7 слов, главное изменение, без даты и без слов «Alpha Testing».
- lead: 1–2 предложения: что это за пост и что из него важно знать. Для alpha — что изменения пока только тестируются, если это не ясно из остального.
- top: 3–5 самых важных для игрока изменений (для маленького поста 2–3). Один пункт — одно предложение до 140 знаков с точными числами «стало вместо было».
- sections: остальное заметное по темам (0–5 разделов по 1–6 пунктов). Мелкие исправления багов, внешний вид, диалоги NPC и опечатки пропускай. Не повторяй пункты из top.

Правила текста:
- Только факты из поста. Ничего не добавляй от себя, не оценивай и не давай советов. Каждое число бери из поста без округления.
- Игровые термины, названия предметов, мобов, NPC, островов, статов, редкостей — по-английски, как в игре (Pet Growth, Wolf Slayer, Enchanted Ink Sac, Common). По-русски — только объясняющий текст.
- Русский текст нейтральный: без «ты» и «мы», без канцелярита, без восклицаний. Десятичные дроби в русском тексте через запятую (0,5%), тысячи как в игре (10,000 Coins).
- Ссылка на раздел сайта — только из списка разделов ниже, в виде [текст](путь), не больше двух на пост и только когда раздел прямо по теме. Других ссылок и адресов не ставь.
- en — тот же состав пунктов, что и ru, естественным английским.`;

/** Параметры запроса messages.create. pages — [{ path, title }] разделов сайта, на которые можно ссылаться */
export function draftRequest(post, { pages = [], model = DRAFT_MODEL } = {}) {
  const list = pages.map(p => `${p.path} — ${p.title}`).join('\n');
  const head = [`Заголовок поста: ${post.srcTitle}`, `Дата: ${post.date}`, post.alpha ? 'Метка вики: пост об Alpha Network' : '', post.announcement ? 'Метка вики: анонс или магазин' : '',
    post.partial ? 'Вики сохранила только часть поста, касающуюся SkyBlock.' : ''].filter(Boolean).join('\n');
  return {
    model, max_tokens: 8000,
    output_config: { effort: 'medium', format: { type: 'json_schema', schema: DRAFT_SCHEMA } },
    system: [{ type: 'text', text: DRAFT_SYSTEM }, { type: 'text', text: `Разделы сайта для ссылок:\n${list || '(нет)'}`, cache_control: { type: 'ephemeral' } }],
    messages: [{ role: 'user', content: `${head}\n\nТекст поста:\n${String(post.text || '').slice(0, MAX_SOURCE)}` }],
  };
}

const str = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
/** Тело пересказа в порядке: только строки, без пустого, с разумными пределами */
export function cleanBody(b) {
  return {
    title: str(b?.title, 120), lead: str(b?.lead, 500),
    top: (Array.isArray(b?.top) ? b.top : []).map(t => str(t, 300)).filter(Boolean).slice(0, 8),
    sections: (Array.isArray(b?.sections) ? b.sections : []).map(s => ({ title: str(s?.title, 80), items: (Array.isArray(s?.items) ? s.items : []).map(t => str(t, 300)).filter(Boolean).slice(0, 12) }))
      .filter(s => s.title && s.items.length).slice(0, 8),
  };
}
const lines = b => [b.title, b.lead, ...b.top, ...b.sections.flatMap(s => [s.title, ...s.items])];

/** Ссылки на несуществующие разделы → просто текст */
export function fixLinks(body, allowed) {
  const ok = new Set(allowed);
  const fix = t => t.replace(NEWS_LINK, (all, label, path) => (ok.has(path) ? all : label));
  return { title: fix(body.title).replace(NEWS_LINK, '$1'), lead: fix(body.lead), top: body.top.map(fix), sections: body.sections.map(s => ({ title: s.title.replace(NEWS_LINK, '$1'), items: s.items.map(fix) })) };
}

// Число как в тексте → варианты записи: «1,800» = 1800, «0,5» = 0.5, «22.5»
const NUM = /\d[\d.,]*\d|\d/g;
function forms(tok) {
  const t = tok.replace(/[.,]+$/, '');
  return new Set([t, t.replace(/,/g, ''), t.replace(/,/g, '.'), t.replace(/[.,]/g, '')]);
}
export function numbersOf(text) {
  const all = new Set();
  for (const m of String(text || '').matchAll(NUM)) for (const f of forms(m[0])) all.add(f);
  return all;
}

/**
 * Проверка черновика по оригиналу: числа, которых в посте нет, слишком длинные пункты, пустые части.
 * @returns {string[]} замечания владельцу (пусто — всё сошлось)
 */
export function checkDraft(draft, post) {
  const warn = [];
  const src = numbersOf(`${post.srcTitle}\n${post.date}\n${post.text}`);
  for (const [lang, name] of [['ru', 'русский'], ['en', 'английский']]) {
    const b = draft[lang];
    if (!b?.title || !b.top?.length) { warn.push(`${name} текст: нет заголовка или главных пунктов`); continue; }
    const seen = new Set();
    for (const t of lines(b)) {
      const plain = t.replace(NEWS_LINK, '$1');
      for (const m of plain.matchAll(NUM)) {
        const f = forms(m[0]);
        if (![...f].some(x => src.has(x)) && !seen.has(m[0])) { seen.add(m[0]); warn.push(`${name} текст: числа «${m[0]}» нет в оригинале — «${plain.slice(0, 90)}»`); }
      }
      if (plain.length > 220) warn.push(`${name} текст: длинный пункт (${plain.length} знаков) — «${plain.slice(0, 60)}…»`);
    }
    if (lang === 'ru' && /(?<![\p{L}])(ты|тебе|тебя|твой|мы|нам)(?![\p{L}])/iu.test(lines(b).join('\n'))) warn.push('русский текст: обращение на «ты» или «мы»');
  }
  if (draft.ru && draft.en && draft.ru.top.length !== draft.en.top.length) warn.push('в русском и английском тексте разное число главных пунктов');
  if (String(post.text || '').length > MAX_SOURCE) warn.push('пост очень длинный: в пересказ попало только его начало');
  return warn;
}

/** Ответ модели → { skyblock, stage, ru, en } или ошибка */
export function parseDraft(resp, { allowed = [] } = {}) {
  if (resp?.stop_reason === 'refusal') throw new Error('модель отказалась отвечать');
  if (resp?.stop_reason === 'max_tokens') throw new Error('ответ обрезан по длине');
  const text = (resp?.content || []).filter(b => b.type === 'text').map(b => b.text).join('').trim();
  let j;
  try { j = JSON.parse(text); } catch { throw new Error('не удалось разобрать ответ модели'); }
  return { skyblock: j.skyblock !== false, stage: STAGES.includes(j.stage) ? j.stage : 'info', ru: fixLinks(cleanBody(j.ru), allowed), en: fixLinks(cleanBody(j.en), allowed) };
}

/** Черновик поста: один запрос к Claude. client — клиент @anthropic-ai/sdk (или подмена в тестах) */
export async function writeDraft(client, post, { pages = [], model = DRAFT_MODEL } = {}) {
  const resp = await client.messages.create(draftRequest(post, { pages, model }));
  const draft = parseDraft(resp, { allowed: pages.map(p => p.path) });
  return { ...draft, warnings: checkDraft(draft, post), usage: { in: resp.usage?.input_tokens || 0, out: resp.usage?.output_tokens || 0 }, model: resp.model || model };
}

// Правка владельцем — одним текстом: «# Заголовок», абзац-вступление, «- пункт», «## Раздел», «- пункт»
export function bodyToText(b) {
  const out = [`# ${b.title}`, b.lead, ...b.top.map(t => `- ${t}`)];
  for (const s of b.sections) out.push('', `## ${s.title}`, ...s.items.map(t => `- ${t}`));
  return out.filter((l, i) => l !== '' || i).join('\n');
}
export function textToBody(text) {
  const b = { title: '', lead: '', top: [], sections: [] };
  let cur = null;
  for (const raw of String(text || '').split(/\r?\n/)) {
    const l = raw.trim();
    if (!l) continue;
    if (/^##\s+/.test(l)) { cur = { title: l.replace(/^##\s+/, ''), items: [] }; b.sections.push(cur); }
    else if (/^#\s+/.test(l)) b.title = l.replace(/^#\s+/, '');
    else if (/^[-*•]\s+/.test(l)) (cur ? cur.items : b.top).push(l.replace(/^[-*•]\s+/, ''));
    else if (!cur && !b.top.length) b.lead = b.lead ? `${b.lead} ${l}` : l;
    else (cur ? cur.items : b.top).push(l);
  }
  return cleanBody(b);
}

/** Пост для сайта на нужном языке (без оригинала и служебного) */
export function publicPost(p, lang = 'ru') {
  const b = (lang === 'en' ? p.en : p.ru) || p.ru;
  return { id: p.id, date: p.date, stage: p.stage, title: b.title, lead: b.lead, top: b.top, sections: b.sections, source: postSource(p) };
}
/** Опубликованные посты, новые первыми */
export function publicPosts(posts, lang = 'ru', max = 30) {
  return posts.filter(p => p.status === 'published' && p.ru?.title).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.id < b.id ? 1 : -1)).slice(0, max).map(p => publicPost(p, lang));
}
