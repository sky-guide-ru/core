// Личная калибровка: игрок записывает свои сессии, и доход в час считается по его реальным результатам
/** @typedef {{ method: string, minutes: number, coins: number, ts: number, note?: string }} Session */

const WINDOW = 30 * 24 * 3600_000;

/** Проверка и нормализация новой сессии. Бросает ошибку с русским текстом при неверных данных. */
export function makeSession({ method, minutes, coins, note }, now = Date.now()) {
  const min = Number(minutes), c = Number(coins);
  if (!method || typeof method !== 'string') throw new Error('Не указан метод заработка');
  if (!(min > 0 && min <= 24 * 60)) throw new Error('Длительность должна быть от 1 минуты до 24 часов');
  if (!Number.isFinite(c)) throw new Error('Заработок должен быть числом');
  return { method, minutes: min, coins: c, ts: now, note: note ? String(note).slice(0, 200) : undefined };
}

/**
 * Доход в час по сессиям метода за последние 30 дней (нужно минимум 30 минут игры).
 * Запись может быть суммой нескольких сессий (count) и нести число действий (actions: червей, ранов, боссов) —
 * тогда есть и свой темп actionsPerHour: по нему способы на удаче считаются без «везло — не везло» в монетах.
 */
export function personalRate(sessions, method, now = Date.now()) {
  if (!sessions?.length) return null;
  const list = sessions.filter(s => s.method === method && s.ts >= now - WINDOW);
  const minutes = list.reduce((s, x) => s + x.minutes, 0);
  if (minutes < 30) return null;
  const coins = list.reduce((s, x) => s + x.coins, 0);
  const withActions = list.filter(x => x.actions > 0);
  const actMin = withActions.reduce((s, x) => s + x.minutes, 0);
  const actions = withActions.reduce((s, x) => s + x.actions, 0);
  return { coinsPerHour: coins / (minutes / 60), sessions: list.reduce((s, x) => s + (x.count || 1), 0), minutes,
    actionsPerHour: actMin >= 30 ? actions / (actMin / 60) : null, actionMinutes: actMin };
}

const METHOD_ID = /^[a-z0-9-]{1,40}$/;
/**
 * Свои сессии игрока из строки запроса: «id:минуты:монеты[:сессий[:действий]],…» — суммы по способу за 30 дней, которые хранит браузер
 * игрока (на сервере ничего не сохраняем). Неверные куски молча отбрасываются; не больше 100 способов.
 * @returns {Session[]}
 */
export function parseSessionsQuery(str, now = Date.now()) {
  if (typeof str !== 'string' || !str) return [];
  const out = [];
  if (str.length > 4000) return [];
  for (const part of str.split(',')) {
    const [method, m, c, n, a, extra] = part.split(':');
    if (extra != null || !/^\d+(\.\d+)?$/.test(m || '') || !/^-?\d+(\.\d+)?$/.test(c || '')) continue;
    if ((n != null && !/^\d{1,4}$/.test(n)) || (a != null && !/^\d{1,7}$/.test(a))) continue;
    const minutes = Number(m), coins = Number(c), count = n != null ? Number(n) : 1, actions = a != null ? Number(a) : 0;
    if (!(count >= 1)) continue;
    if (!METHOD_ID.test(method || '') || !(minutes > 0 && minutes <= 30 * 24 * 60) || !Number.isFinite(coins) || Math.abs(coins) > 1e11) continue;
    if (out.some(s => s.method === method)) continue;
    // метка времени — начало часа: одинаковый запрос в течение часа даёт тот же ключ кэша расчёта
    out.push({ method, minutes, coins, count, ...(actions > 0 ? { actions } : {}), ts: Math.floor(now / 3600_000) * 3600_000 });
    if (out.length >= 100) break;
  }
  return out;
}

/** Проверка строки ?sessions= для /v1: null — всё в порядке, иначе текст ошибки. */
export function sessionsQueryError(str) {
  if (str == null || str === '') return null;
  const parts = String(str).split(',');
  if (parts.length > 100 || String(str).length > 4000) return 'sessions — не больше 100 способов';
  return new Set(parts.map(p => p.split(':')[0])).size === parts.length && parseSessionsQuery(String(str)).length === parts.length ? null : 'sessions — список «id:минуты:монеты[:сессий[:действий]]» через запятую (минуты 1–43200)';
}
