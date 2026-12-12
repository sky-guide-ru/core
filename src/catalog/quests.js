// Квесты с наградой за каждый шаг (data/quest-facts.json, вики): по вещи-награде отдаёт сам шаг — кто, где, что просит.
// Факты игры лежат в справочнике; «Что делать» только читает их отсюда.
import fs from 'node:fs';
import { ru } from '../../i18n/msg.js';

const FACTS = JSON.parse(fs.readFileSync(new URL('./data/quest-facts.json', import.meta.url), 'utf8'));
const BY_REWARD = new Map();
for (const [id, q] of Object.entries(FACTS)) if (q?.steps) for (const s of q.steps) BY_REWARD.set(s.reward, { id, quest: q, step: s });
const xyz = c => (c ? ru` (X ${c[0]}, Y ${c[1]}, Z ${c[2]})` : '');

/**
 * Шаг квеста, который даёт эту вещь.
 * @param {string} itemId
 * @returns {{ quest: string, title: string, step: number, of: number, prev: string|null, lines: string[], src: string } | null}
 *   lines — готовые строки «что сделать» по порядку; prev — вещь-награда предыдущего шага (её нужно иметь)
 */
export function questStep(itemId) {
  const hit = BY_REWARD.get(itemId);
  if (!hit) return null;
  const { quest: q, step: s } = hit;
  const prev = q.steps.find(x => x.n === s.n - 1) || null;
  const lines = [];
  if (s.n === 1) lines.push(ru`Поговори с ${q.start.npc}: ${q.start.island}, ${q.start.place}${xyz(q.start.coords)}. Без этого ${q.giver} не появится.`);
  lines.push(ru`Найди ${q.giver}: ${s.island}, ${s.place}${xyz(s.coords)}.`);
  lines.push(s.hint ? ru`Он просит: ${s.ask} (${s.hint}).` : ru`Он просит: ${s.ask}.`);
  lines.push(ru`Взамен он даст «${s.gift}»: отнеси его ${q.start.npc} (${q.start.island}, ${q.start.place}${xyz(q.start.coords)}), держа предмет в руке.`);
  return { quest: hit.id, title: q.title, step: s.n, of: q.steps.length, prev: prev?.reward || null, lines: lines.map(String), src: q.src };
}
