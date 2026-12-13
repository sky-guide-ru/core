import test from 'node:test';
import assert from 'node:assert/strict';
import { createKeyed } from '../src/hypixel.js';

test('пауза 429 снимается, когда ключ сменили', async () => {
  let key = 'old-key';
  const g = createKeyed({
    apiKey: () => key,
    fetcher: async () => { const e = new Error('429'); e.status = 429; e.cause429 = 'Daily developer key throttle'; throw e; },
  });
  await assert.rejects(g.call('/counts'), { code: 'RATE' });
  assert.ok(g.paused()?.daily);
  key = 'new-key';
  assert.equal(g.paused(), null);
});
