// Журнал замираний: первые минуты после запуска (перезапуск при обновлении сайта) не считаются замираниями в работе
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStalls } from '../src/lib/stalls.js';

test('долгий ответ при запуске помечен startup и не идёт в счёт за час', () => {
  let now = 1_000_000;
  const st = createStalls({ clock: () => now, tickMs: 3600_000, slowMs: 100, warmupMs: 60_000 });
  try {
    let end = st.begin('/api/state', true); now += 5000; end();
    let s = st.summary();
    assert.equal(s.slow[0].startup, true);
    assert.equal(s.lastHour.slow, 0);
    assert.equal(s.lastHour.maxRequestMs, 0);
    assert.equal(s.lastHour.requests, 1);
    now += 60_000;
    end = st.begin('/api/state'); now += 300; end();
    s = st.summary();
    assert.equal(s.slow[0].startup, undefined);
    assert.equal(s.lastHour.slow, 1);
    assert.equal(s.lastHour.maxRequestMs, 300);
  } finally { st.stop(); }
});

test('замирание при запуске — отдельным счётом startupStalls', async () => {
  const st = createStalls({ tickMs: 10, stallMs: 80 });
  try {
    await new Promise(r => setTimeout(r, 30));
    const until = Date.now() + 150; while (Date.now() < until); // держим поток
    await new Promise(r => setTimeout(r, 40));
    const s = st.summary();
    assert.ok(s.stalls.length >= 1);
    assert.equal(s.stalls[0].startup, true);
    assert.equal(s.lastHour.stalls, 0);
    assert.ok(s.lastHour.startupStalls >= 1);
  } finally { st.stop(); }
  const st2 = createStalls({ tickMs: 10, stallMs: 80, warmupMs: 0 });
  try {
    await new Promise(r => setTimeout(r, 30));
    const until = Date.now() + 150; while (Date.now() < until);
    await new Promise(r => setTimeout(r, 40));
    assert.ok(st2.summary().lastHour.stalls >= 1);
  } finally { st2.stop(); }
});
