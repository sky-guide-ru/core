// Расход ключа Hypixel по дням: сколько запросов с ключом ушло сегодня, на что (профили, Garden, музей, ранг)
// и чьи (свой профиль владельца или чужие). Ключ разработчика Hypixel ограничен и за 5 минут, и за сутки —
// по этим цифрам на странице «Сервер» видно, что съедает суточный лимит. Хранится в data/hypixel-usage.json,
// последние 14 дней. Ники и uuid не пишем — только счётчики.
// По часам (UTC) и пик за любые 5 минут подряд — для заявки на ключ Hypixel: сколько уходит в тихий час и в самый людный.
import fs from 'node:fs';
import path from 'node:path';

const DAYS = 14;
const WINDOW_MS = 5 * 60_000;
const dayOf = t => new Date(t).toISOString().slice(0, 10); // сутки по UTC

export function createKeyUsage({ file = null, clock = () => Date.now(), saveDelayMs = 30_000 } = {}) {
  let days = {};
  if (file) { try { days = JSON.parse(fs.readFileSync(file, 'utf8')).days || {}; } catch { /* первый запуск */ } }
  let timer = null;
  let last5m = []; // время запросов за последние 5 минут — в памяти, для пика

  function save() {
    timer = null;
    if (!file) return;
    try { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify({ days })); } catch { /* не критично */ }
  }
  function later() { if (file && !timer) { timer = setTimeout(save, saveDelayMs); timer.unref?.(); } }
  function day(t = clock()) {
    const k = dayOf(t);
    if (!days[k]) {
      days[k] = { total: 0, kind: {}, who: {}, limited: 0, deduped: 0, hours: Array(24).fill(0), peak5m: { n: 0, at: null } };
      const keys = Object.keys(days).sort();
      for (const old of keys.slice(0, Math.max(0, keys.length - DAYS))) delete days[old];
    }
    return days[k];
  }

  return {
    /** Запрос ушёл в Hypixel: kind — profiles | garden | museum | player | guild, who — own | others */
    count(kind, who = 'others') {
      const now = clock();
      const d = day(now);
      d.total++;
      // Дни из файла до 0.5.144 — без часов и пика: заводим с нуля
      if (!Array.isArray(d.hours)) d.hours = Array(24).fill(0);
      d.hours[new Date(now).getUTCHours()]++;
      last5m = last5m.filter(t => now - t < WINDOW_MS);
      last5m.push(now);
      if (!d.peak5m || last5m.length > d.peak5m.n) d.peak5m = { n: last5m.length, at: now };
      d.kind[kind] = (d.kind[kind] || 0) + 1;
      d.who[who] = (d.who[who] || 0) + 1;
      later();
    },
    /** Запрос не ушёл: ждал такой же уже летящий (deduped) или ключ на паузе после 429 (limited) */
    skipped(why) { const d = day(); d[why] = (d[why] || 0) + 1; later(); },
    today() { return { day: dayOf(clock()), ...day() }; },
    /** Последние дни, новые сверху */
    recent(n = 7) { return Object.keys(days).sort().reverse().slice(0, n).map(k => ({ day: k, ...days[k] })); },
    /**
     * Сводка по дням для владельца (коннектор Claude): всего, пик за 5 минут, по часам UTC, самый людный и самый тихий час.
     * Тихий час — с наименьшим числом среди часов, которые уже прошли (сегодняшние будущие часы не считаются).
     */
    summary(n = 14) {
      const now = clock(), today = dayOf(now), hourNow = new Date(now).getUTCHours();
      return Object.keys(days).sort().reverse().slice(0, n).map(k => {
        const d = days[k];
        const hours = Array.isArray(d.hours) ? d.hours : null;
        const seen = hours ? hours.map((c, h) => ({ h, c })).filter(x => k !== today || x.h < hourNow) : [];
        const pick = better => seen.reduce((a, x) => (!a || better(x.c, a.c) ? x : a), null);
        const busy = pick((x, y) => x > y), quiet = pick((x, y) => x < y);
        return { day: k, total: d.total, peak5m: d.peak5m?.n ? { n: d.peak5m.n, at: new Date(d.peak5m.at).toISOString() } : null,
          busiestHourUtc: busy ? { hour: busy.h, calls: busy.c } : null, quietestHourUtc: quiet ? { hour: quiet.h, calls: quiet.c } : null,
          hoursUtc: hours, limited: d.limited || 0 };
      });
    },
    flush() { if (timer) { clearTimeout(timer); save(); } },
  };
}
