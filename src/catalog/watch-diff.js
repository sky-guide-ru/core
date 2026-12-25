// Слежение справочника: структурное сравнение «Было → Стало» и категория правки (критическая, значимая, косметическая, подозрительная).
// Нужно странице «Владельцу → Справочник» и очереди проверки: показать, что именно поменялось (способность, стат, строка описания),
// не засорять очередь служебными строками лора и не пропускать на сайт битые данные источника.
// Чистые функции, без хранения и HTTP. Хранение решений — api src/catalog.js.

/** Строка JSON с ключами по алфавиту: порядок ключей не считается изменением */
export function canonical(v) {
  if (v === undefined) return 'null';
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  return `{${Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}`;
}
export const sameValue = (a, b) => canonical(a ?? null) === canonical(b ?? null);

/** Поля карточки по-русски (страница «Справочник» и очередь Claude) */
export const FIELD_LABEL = {
  name: 'название', rarity: 'редкость', category: 'тип', stats: 'статы', tieredStats: 'статы по уровням', requires: 'требования', gemSlots: 'слоты камней',
  stars: 'звёзды', abilities: 'способности', setBonus: 'бонус сета', npcSell: 'цена у NPC', museum: 'музей', obtainment: 'как получить', slayerReq: 'требование Slayer',
  gameStage: 'этап игры', effects: 'описание', '*item': 'вещь целиком', dungeonRequires: 'требования в Dungeons',
};
const KEY_LABEL = {
  desc: 'описание', name: 'название', trigger: 'кнопка', button: 'кнопка', kind: 'вид', manaCost: 'Mana Cost', manaPct: 'Mana Cost, %', cooldown: 'Cooldown',
  soulflow: 'Soulflow Cost', damage: 'урон', text: 'текст', node: 'узел', type: 'тип', amount: 'количество', category: 'категория', stage: 'этап',
};
const KIND_LABEL = { ability: 'способность', full_set: 'бонус сета', piece: 'бонус вещи', tiered: 'Tiered Bonus', passive: 'пассивка', spirit: 'Spirit Ability', shortbow: 'Shortbow', extra: 'доп. бонус' };
const statName = k => String(k).split('_').map(w => (w ? w[0].toUpperCase() + w.slice(1) : w)).join(' ');
const keyLabel = (field, k) => KEY_LABEL[k] || (/stats/i.test(field) || /_/.test(k) ? statName(k) : k);
const isObj = v => v != null && typeof v === 'object' && !Array.isArray(v);
const clean = s => String(s).replace(/§./g, '').replace(/\s+/g, ' ').trim();

/** Значение для показа: строка как есть, объект — «ключ: значение» через «; » */
export function show(v) {
  if (v == null) return '—';
  if (typeof v === 'string') return clean(v);
  if (typeof v !== 'object') return String(v);
  if (Array.isArray(v)) return v.map(show).join(' · ');
  if (v.kind && v.name) return `${v.name}${v.desc ? `: ${clean(v.desc)}` : ''}`;
  return Object.entries(v).filter(([, x]) => x != null).map(([k, x]) => `${k}: ${show(x)}`).join('; ');
}

// Имя элемента списка: способность по имени, требование по узлу; без имени — по месту в списке
const ident = x => (isObj(x) ? (x.kind && x.name ? `${x.kind}:${x.name}` : x.name ?? x.id ?? x.node ?? x.key ?? (x.type && x.text ? `${x.type}:${x.text}` : null)) : null);
const itemLabel = x => (isObj(x) ? (x.kind && x.name ? `${KIND_LABEL[x.kind] || x.kind} «${x.name}»` : `«${x.name ?? x.id ?? x.text ?? x.node ?? x.key ?? x.type ?? show(x)}»`) : `«${show(x)}»`);

/** Разница слов: [{ t: 'same'|'del'|'add', s }] (LCS по словам; длинный текст — целиком «было/стало») */
export function textDiff(a, b) {
  const A = String(a ?? '').split(/(\s+)/).filter(Boolean), B = String(b ?? '').split(/(\s+)/).filter(Boolean);
  if (A.length * B.length > 160_000) return [...(A.length ? [{ t: 'del', s: A.join('') }] : []), ...(B.length ? [{ t: 'add', s: B.join('') }] : [])];
  const L = Array.from({ length: A.length + 1 }, () => new Uint16Array(B.length + 1));
  for (let i = A.length - 1; i >= 0; i--) for (let j = B.length - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out = [];
  const push = (t, s) => { const last = out[out.length - 1]; if (last && last.t === t) last.s += s; else out.push({ t, s }); };
  let i = 0, j = 0;
  while (i < A.length && j < B.length) {
    if (A[i] === B[j]) { push('same', A[i]); i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) push('del', A[i++]); else push('add', B[j++]);
  }
  while (i < A.length) push('del', A[i++]);
  while (j < B.length) push('add', B[j++]);
  return out;
}

// похожесть строк по общим словам (0…1): «Grants +10 Pet Growth» ~ «Grants +15 Pet Growth» — одна строка, изменённая
function similar(a, b) {
  const wa = clean(a).toLowerCase().split(' '), wb = new Set(clean(b).toLowerCase().split(' '));
  const common = wa.filter(w => wb.has(w)).length;
  return common / Math.max(wa.length, wb.size, 1);
}

/**
 * Структурное сравнение двух значений поля.
 * @returns {Op[]} Op = { op: 'added'|'removed'|'changed'|'moved'|'format', path: string[], before?, after?, words? }
 *  path — подписи по-русски («способность «Wither Impact»», «описание»); before/after — для показа; words — разница слов у текста.
 */
export function diffValue(a, b, { field = '', path = [] } = {}) {
  if (sameValue(a, b)) return [];
  const none = v => v == null || (Array.isArray(v) && !v.length) || (isObj(v) && !Object.keys(v).length);
  if (none(a) && none(b)) return [];
  if (none(a)) return [{ op: 'added', path, after: show(b), value: b }];
  if (none(b)) return [{ op: 'removed', path, before: show(a), value: a }];
  if (typeof a === 'string' && typeof b === 'string') return [{ op: 'changed', path, before: clean(a), after: clean(b), words: textDiff(clean(a), clean(b)) }];
  if (Array.isArray(a) && Array.isArray(b)) return diffList(a, b, field, path);
  if (isObj(a) && isObj(b)) {
    const out = [];
    for (const k of [...new Set([...Object.keys(a), ...Object.keys(b)])]) out.push(...diffValue(a[k], b[k], { field, path: [...path, keyLabel(field, k)] }));
    return out;
  }
  return [{ op: 'changed', path, before: show(a), after: show(b), ...(typeof a === 'string' || typeof b === 'string' ? { words: textDiff(show(a), show(b)) } : {}) }];
}

function diffList(a, b, field, path) {
  const out = [];
  const objs = [...a, ...b].every(isObj) && [...a, ...b].every(x => ident(x) != null);
  const idA = a.map(x => (objs ? ident(x) : canonical(typeof x === 'string' ? clean(x) : x)));
  const idB = b.map(x => (objs ? ident(x) : canonical(typeof x === 'string' ? clean(x) : x)));
  const uniq = l => new Set(l).size === l.length;
  if (!uniq(idA) || !uniq(idB)) {
    // повторы в списке: сравнение по месту
    const n = Math.max(a.length, b.length);
    for (let i = 0; i < n; i++) out.push(...diffValue(a[i], b[i], { field, path: [...path, `${i + 1}-я строка`] }));
    return out;
  }
  const gone = [], fresh = [];
  idA.forEach((id, i) => { const j = idB.indexOf(id); if (j < 0) gone.push(i); else if (objs) out.push(...diffValue(a[i], b[j], { field, path: [...path, itemLabel(a[i])] })); });
  idB.forEach((id, j) => { if (!idA.includes(id)) fresh.push(j); });
  // строки, похожие друг на друга, — одна изменённая строка, а не «убрали + добавили»
  if (!objs) {
    for (const i of [...gone]) {
      if (typeof a[i] !== 'string') continue;
      let best = -1, score = 0.5;
      for (const j of fresh) { if (typeof b[j] !== 'string') continue; const s = similar(a[i], b[j]); if (s > score) { score = s; best = j; } }
      if (best >= 0) {
        out.push({ op: 'changed', path: [...path, `строка ${i + 1}`], before: clean(a[i]), after: clean(b[best]), words: textDiff(clean(a[i]), clean(b[best])) });
        gone.splice(gone.indexOf(i), 1); fresh.splice(fresh.indexOf(best), 1);
      }
    }
  }
  // замена элемента другим (способность A → способность B, звезда {WITHER,20} → {WITHER,25}, одна строка → другая):
  // при равном числе убранных и добавленных — пары по порядку, это изменение, а не потеря
  if (gone.length && gone.length === fresh.length) {
    gone.forEach((i, n) => {
      const [x, y] = [a[i], b[fresh[n]]];
      if (typeof x === 'string' && typeof y === 'string') out.push({ op: 'changed', path: [...path, `строка ${i + 1}`], before: clean(x), after: clean(y), words: textDiff(clean(x), clean(y)) });
      else out.push({ op: 'changed', path: [...path, objs ? `${itemLabel(x)} → ${itemLabel(y)}` : `${i + 1}-й элемент`], before: show(x), after: show(y), words: textDiff(show(x), show(y)), replaced: true });
    });
    gone.length = 0; fresh.length = 0;
  }
  for (const i of gone) out.push({ op: 'removed', path: [...path, itemLabel(a[i])], before: show(a[i]), value: a[i] });
  for (const j of fresh) out.push({ op: 'added', path: [...path, itemLabel(b[j])], after: show(b[j]), value: b[j] });
  // всё совпало по составу, но значения не равны: только порядок
  if (!out.length) {
    const sorted = l => l.map(canonical).sort().join('|');
    if (sorted(a.map(x => (typeof x === 'string' ? clean(x) : x))) === sorted(b.map(x => (typeof x === 'string' ? clean(x) : x)))) {
      // тот же порядок — значит разница только в оформлении (§-коды, пробелы)
      const sameOrder = a.map(x => clean(show(x))).join('\n') === b.map(x => clean(show(x))).join('\n');
      out.push(sameOrder ? { op: 'format', path, before: a.map(show).join(' · '), after: b.map(show).join(' · ') } : { op: 'moved', path, before: a.map(show).join(' · '), after: b.map(show).join(' · ') });
    }
  }
  return out;
}

// ── Категории ─────────────────────────────────────────────────────────────────────────────

/** Категории правки: что пропускать, что смотреть первым */
export const CATEGORIES = {
  critical: 'критическая', significant: 'значимая', cosmetic: 'косметическая', suspicious: 'подозрительная',
};
// цифры игры: статы, способности, рецепты, требования, шансы, цены
const CRITICAL_FIELDS = new Set(['*item', 'stats', 'tieredStats', 'requires', 'abilities', 'setBonus', 'gemSlots', 'stars', 'slayerReq', 'rarity', 'npcSell']);
// поля, исчезновение которых целиком — потеря данных, а не правка
const LOSS_FIELDS = new Set(['stats', 'tieredStats', 'requires', 'abilities', 'setBonus', 'gemSlots', 'museum', 'obtainment', 'effects']);
/**
 * Служебные строки лора — не факты игры: подсказки («Right-click to equip!») и пометка «* Soulbound *» / «* Co-op Soulbound *»
 * (на карточке это флаг soulbound, на странице вещи — метка «Soulbound»)
 */
export const SERVICE_LINE = /^(?:(?:(?:Right|Left)[- ]?[Cc]lick (?:to (?:equip|open|consume|configure|view recipes|view rarity scaling|add this pet to your pet menu)|on your summoned pet to (?:apply this skin|give it this item|feed it)|to send to Hunting Box! Shift Right-click to move all)|Click to (?:consume|open|view recipes))!?|\* (?:Co-op )?Soulbound \*)$/;
// пометка Soulbound внутри абзаца: в лоре NEU она бывает в одном абзаце со следующей строкой — «* Soulbound * Works while in Accessory Bag!»
export const SOULBOUND_MARK = /\* (?:Co-op )?Soulbound \*/;
const unmark = s => clean(s.replace(new RegExp(SOULBOUND_MARK.source, 'g'), ' '));
const numbers = s => (clean(s).match(/[+-]?\d[\d,]*(?:\.\d+)?%?/g) || []).join(' ');
const strings = v => (v == null ? [] : typeof v === 'string' ? [v] : Array.isArray(v) ? v.flatMap(strings) : isObj(v) ? Object.values(v).flatMap(strings) : []);
// без служебных строк, регистра, пробелов, точки в конце и порядка строк
// Порядок строк лора, чисел, звёзд значим («Tier I: +5», «Tier II: +10») — не сортируем. Без порядка сравниваются только
// именованные способности и бонусы (их порядок в лоре смысла не несёт). Регистр не важен только в тексте (TEXT_FIELDS), не в id.
const TEXT_FIELDS = new Set(['name', 'effects', 'obtainment', 'setBonus', 'abilities']);
const norm = (v, text) => {
  if (v == null || (Array.isArray(v) && !v.length)) return null;
  if (typeof v === 'string') { const t = (text ? unmark(clean(v)) : clean(v)).replace(/[.!]+$/, ''); return text ? t.toLowerCase() : t; }
  if (Array.isArray(v)) {
    const l = v.filter(x => !(typeof x === 'string' && SERVICE_LINE.test(clean(x)))).map(x => norm(x, text));
    if (!l.length) return null;
    return l.every(x => isObj(x) && x.kind && x.name) ? l.sort((x, y) => (canonical(x) < canonical(y) ? -1 : 1)) : l;
  }
  if (isObj(v)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === 'node' || k === 'id' ? x : norm(x, text)]));
  return v;
};
const q = s => `«${s.length > 70 ? `${s.slice(0, 67)}…` : s}»`;

/** Повтор вида «Reaper Mask and Reaper Mask», «Primordial Helmet and Primordial Helmet» */
export function doubledPhrase(s) {
  // первая фраза не продолжает чужое имя слева, вторая не продолжается справа: «Rekindled Ember Helmet and Ember Helmet» — две вещи
  const m = /(?<![A-Z][\w']* )\b([A-Z][\w']*(?: [A-Z][\w']*){0,4})(?: and| or|,) \1\b(?! [A-Z])/.exec(clean(s));
  return m ? m[0] : null;
}
/** Обрезанный текст: новое — начало старого («…upgrade Rat Pets to» вместо «…to Mythic rarity.») */
export function truncated(before, after) {
  const a = clean(before), b = clean(after);
  return b.length >= 3 && a.length - b.length >= 4 && a.startsWith(b) && /[.!?)]$/.test(a) && !/[.!?)]$/.test(b);
}
const GARBAGE = /\{[A-Z_]{2,}\}|\[object Object\]|\bundefined\b|\bNaN\b|\bLevel 00\b|�/;
const GARBAGE_ALL = new RegExp(GARBAGE.source, 'g');

// ── Переезд значения ─────────────────────────────────────────────────────────────────────
// поля карточки, где переехавшее значение не ищем: откуда взято, метки, служебные списки
const NOT_DATA = new Set(['from', 'in', 'labels', 'sources', 'id', 'name', 'wiki']);
const structured = v => (isObj(v) && Object.keys(v).length > 0) || (Array.isArray(v) && v.length > 0);

/**
 * Убранное, которое не пропало, а переехало: то же значение (canonical) есть в новой карточке — под другим ключом
 * этого же поля (museum: donationXp → sets, выгрузка Hypixel 18.12) или в другом поле (requires → dungeonRequires, core 0.5.83).
 * Только объекты и списки: совпавшее число или строка — не переезд. Поле целиком — каждый его элемент в одном другом поле.
 * @param {{ field: string }} ch правка
 * @param {Op[]} ops diffValue этой правки
 * @param {object} [card] новая карточка вещи (watchDiff: cat.items[id]); без неё — только переезд внутри поля
 * @returns {Map<Op, string>} убранная часть → куда переехала (подпись)
 */
export function movedOps(ch, ops, card) {
  const out = new Map();
  for (const o of ops) {
    if (o.op !== 'removed' || !structured(o.value)) continue;
    const k = canonical(o.value);
    const same = ops.find(x => x !== o && x.op === 'added' && canonical(x.value) === k);
    if (same) { out.set(o, same.path.join(' · ') || FIELD_LABEL[ch.field] || ch.field); continue; }
    if (!isObj(card)) continue;
    const need = !o.path.length && Array.isArray(o.value) ? o.value.map(canonical) : [k];
    for (const [f, v] of Object.entries(card)) {
      if (f === ch.field || NOT_DATA.has(f) || !structured(v)) continue;
      const have = new Set([canonical(v), ...(Array.isArray(v) ? v : Object.values(v)).map(canonical)]);
      if (need.every(x => have.has(x))) { out.set(o, FIELD_LABEL[f] || f); break; }
    }
  }
  return out;
}

/**
 * Категория одной правки и почему.
 * @param {{ field, before, after, from? }} ch
 * @param {Op[]} [ops] diffValue(before, after)
 * @param {Map<Op, string>} [moved] movedOps: убранное, которое переехало (не потеря)
 * @returns {{ category: keyof CATEGORIES, reasons: string[] }}
 */
export function classify(ch, ops = diffValue(ch.before, ch.after, { field: ch.field }), moved = new Map()) {
  const { field, before, after } = ch;
  const sus = [];
  for (const o of ops) {
    if (o.op === 'changed' && typeof o.before === 'string' && typeof o.after === 'string' && truncated(o.before, o.after)) sus.push(`текст обрезан: ${q(o.after)}`);
  }
  const was = new Set(strings(before).map(doubledPhrase).filter(Boolean));
  for (const s of strings(after)) { const d = doubledPhrase(s); if (d && !was.has(d)) sus.push(`повтор в тексте: ${q(d)}`); }
  // битый текст — новый мусор, которого не было в прошлом значении. Заготовки в лоре питомцев NEU ({STRENGTH}, {MAGIC_FIND})
  // были и раньше: изменённая строка с теми же заготовками не поломка (Megalodon 0.28)
  const junk = s => clean(s).match(GARBAGE_ALL) || [];
  const wasJunk = new Set(strings(before).flatMap(junk));
  for (const s of strings(after)) if (GARBAGE.test(s) && !strings(before).some(x => x === s) && junk(s).some(t => !wasJunk.has(t))) sus.push(`битый текст: ${q(clean(s))}`);
  const cosmetic = sameValue(norm(before, TEXT_FIELDS.has(field)), norm(after, TEXT_FIELDS.has(field)));
  const empty = v => v == null || (Array.isArray(v) && !v.length) || (isObj(v) && !Object.keys(v).length);
  // поле пропало целиком — потеря данных, если в нём было что-то кроме служебных строк и оно не переехало в другое поле
  const wholeMoved = ops.some(o => o.op === 'removed' && !o.path.length && moved.has(o));
  if (!cosmetic && LOSS_FIELDS.has(field) && !empty(before) && empty(after) && !wholeMoved) sus.push(`поле «${FIELD_LABEL[field] || field}» пропало целиком`);
  else if (isObj(before) && isObj(after) && Object.keys(before).length >= 3 && Object.keys(after).length <= Object.keys(before).length / 2) sus.push(`поле «${FIELD_LABEL[field] || field}»: пропала половина и больше`);
  if (sus.length) return { category: 'suspicious', reasons: sus };

  // косметика: то же самое без служебных строк, регистра, пробелов и порядка
  if (cosmetic) {
    const svc = [...strings(after), ...strings(before)].map(clean).filter(s => SERVICE_LINE.test(s));
    const mark = !svc.length && [...strings(after), ...strings(before)].some(s => SOULBOUND_MARK.test(clean(s)));
    const why = svc.length ? `только служебная строка ${q(svc[0])}` : mark ? 'только пометка «* Soulbound *»' : ops.length && ops.every(o => o.op === 'moved') ? 'только порядок' : 'только оформление (пробелы, регистр, точка)';
    return { category: 'cosmetic', reasons: [why] };
  }
  const nb = numbers(strings(before).join(' ')), na = numbers(strings(after).join(' '));
  if (field === '*item') return { category: 'critical', reasons: ['вещь пропала из источника целиком'] };
  // переезд: значение то же, другое место — причина говорит, куда
  const mv = [...moved].map(([o, to]) => `перенос: ${o.path.length ? o.path.at(-1) : FIELD_LABEL[field] || field} → ${to}`);
  if (CRITICAL_FIELDS.has(field)) {
    const removed = ops.filter(o => o.op === 'removed' && !moved.has(o)).map(o => o.path.at(-1));
    return { category: 'critical', reasons: [...mv, ...(removed.length ? [`убрано: ${removed.slice(0, 3).join(', ')}`] : mv.length ? [] : [`${FIELD_LABEL[field] || field}: значения изменились`])] };
  }
  if (nb !== na) return { category: 'critical', reasons: [...mv, `числа в тексте: ${nb || '—'} → ${na || '—'}`] };
  return { category: 'significant', reasons: mv.length ? mv : [`${FIELD_LABEL[field] || field}: текст изменился`] };
}

/** Сколько вещей должно потерять одно и то же в одной сборке, чтобы это считалось массовым исчезновением */
export const MASS = 5;

/**
 * Дописать к правкам diff (ops), category, reasons и summary. Массовое исчезновение одного и того же поля
 * (≥ MASS вещей за сборку) — подозрительно, даже если по одной вещи выглядит правдоподобно.
 * Переехавшее (movedOps) — не исчезновение: тот же смысл в другом месте карточки.
 * cardOf(id) — новая карточка вещи (watchDiff); без неё переезд ищется только внутри поля.
 * Меняет список на месте и возвращает его.
 */
export function annotate(list, { cardOf } = {}) {
  const lost = new Map();
  for (const c of list) {
    c.diff = diffValue(c.before, c.after, { field: c.field });
    const moved = movedOps(c, c.diff, cardOf?.(c.id));
    Object.assign(c, classify(c, c.diff, moved));
    if (c.category === 'cosmetic') continue;
    // потеря данных: поле целиком, способность или требование по имени, стат по ключу. Строки описания не считаются:
    // их убирают и переписывают обычные правки
    for (const o of c.diff.filter(x => x.op === 'removed' && !moved.has(x))) {
      const named = !o.path.length || isObj(o.value) || (c.field.includes('tats') && o.path.length === 1);
      if (!named) continue;
      const what = o.path.length ? o.path.at(-1) : Array.isArray(o.value) && o.value.every(isObj) ? o.value.map(itemLabel).join(', ') : `поле «${FIELD_LABEL[c.field] || c.field}»`;
      const k = `${c.field}|${what}`;
      lost.set(k, [...(lost.get(k) || []), c]);
    }
  }
  for (const [k, l] of lost) {
    if (l.length < MASS) continue;
    const what = k.slice(k.indexOf('|') + 1);
    for (const c of l) {
      const why = k.startsWith('*item|') ? `пропало сразу ${l.length} вещей` : `сразу у ${l.length} вещей пропало: ${what}`;
      // «пропало целиком» у каждой вещи — то же самое, что общая причина
      c.reasons = c.category === 'suspicious' ? c.reasons.filter(r => !/пропало целиком$/.test(r)) : [];
      c.category = 'suspicious';
      if (!c.reasons.includes(why)) c.reasons.unshift(why);
    }
  }
  for (const c of list) c.summary = summarize(c.diff);
  return list;
}

/**
 * Отпечаток «такой же правки» у многих вещей: поле, источник, категория, причины и что именно поменялось, без чисел
 * («Catacombs 10» и «Catacombs 14», «ID C48» и «ID C12» — одна группа). Странице — одна строка и одно решение на группу.
 * Нужны diff, category и reasons (annotate).
 */
export function groupKey(ch) {
  const mask = s => String(s ?? '').replace(/\d[\d,.]*/g, '#');
  // что добавлено или убрано — часть правки: у поля, добавленного целиком, путь пустой, и без текста
  // «Stats added when shot!» у стрел и «Works while in Accessory Bag!» у аксессуаров были одной группой
  const what = o => (o.op === 'changed' ? `:${mask(o.before)}→${mask(o.after)}` : o.op === 'added' ? `:${mask(o.after)}` : o.op === 'removed' ? `:${mask(o.before)}` : '');
  const ops = (ch.diff || []).map(o => `${o.op}:${mask(o.path.join(' · '))}${what(o)}`);
  return [ch.field, ch.from, ch.category, ...(ch.reasons || []).map(mask), ...ops].join('|');
}

/** Коротко одной строкой: «Tiered Bonus «Deepness Within»: убрано; описание: «…» → «…»» */
export function summarize(ops, max = 3) {
  const part = o => {
    const at = o.path.length ? `${o.path.join(' · ')}: ` : '';
    const cut = s => (String(s).length > 60 ? `${String(s).slice(0, 57)}…` : s);
    if (o.op === 'added') return `${at}добавлено «${cut(o.after)}»`;
    if (o.op === 'removed') return `${at}убрано «${cut(o.before)}»`;
    if (o.op === 'moved') return `${at}другой порядок`;
    if (o.op === 'format') return `${at}только оформление`;
    return `${at}${cut(o.before)} → ${cut(o.after)}`;
  };
  if (!ops.length) return 'без изменений';
  return ops.slice(0, max).map(part).join('; ') + (ops.length > max ? ` и ещё ${ops.length - max}` : '');
}
