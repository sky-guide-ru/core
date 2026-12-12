// Питомцы целей плана: откуда берётся первая редкость каждого питомца из лестниц guides/pets.js (NEU: крафт после коллекции, Forge по HotM, дроп с моба) → src/plan/data/pets.json.
import fs from 'node:fs';
import { loadNeu, neu } from '../src/neu.js';
import { neuSources } from '../src/catalog/sources/neu.js';
import { PET_LADDERS } from '../src/guides/pets.js';
import COLL from '../src/collections/data/resource.json' with { type: 'json' };

await loadNeu();
const { sources } = neuSources(neu.items);
const ROMAN = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9, X: 10, XI: 11, XII: 12 };
const byName = new Map();
for (const c of Object.values(COLL.collections)) for (const [id, v] of Object.entries(c.items)) byName.set(v.name.toLowerCase(), id.replace(':', '-'));
const pets = {};
for (const [activity, list] of Object.entries(PET_LADDERS)) for (const p of list) {
  if (p.event) continue;
  const cur = pets[p.type];
  if (cur && cur.stage <= p.stage) continue;
  const rec = { activity, stage: p.stage, tier: p.tier };
  for (let r = 0; r <= 4; r++) for (const s of sources.filter(x => x.output === `${p.type};${r}`)) {
    if (s.kind === 'craft' && /Requires:? (\w+) Slayer (\d+)$/.exec(s.req || '')) { const m = /Requires:? (\w+) Slayer (\d+)$/.exec(s.req); rec.slayer = { boss: m[1].toLowerCase(), level: +m[2] }; }
    else if (s.kind === 'craft' && /Requires:? (.+) ([IVX]+)$/.exec(s.req || '')) {
      const m = /Requires:? (.+) ([IVX]+)$/.exec(s.req); const id = byName.get(m[1].toLowerCase());
      if (id && ROMAN[m[2]]) rec.coll = { id, tier: ROMAN[m[2]], req: s.req };
    } else if (s.kind === 'dungeon_chest' && /^floor:[FM]\d$/.test(s.where || '')) rec.floor ||= s.where;
    else if (s.kind === 'npc_shop' && s.by) rec.npc = s.by.replace(/_NPC$/, ''); else if (s.kind === 'forge') { const h = /HotM (\d+)/.exec(s.req || ''); if (h) rec.hotm = +h[1]; }
    else if (s.kind === 'drop' && s.by) rec.mob = s.by;
  }
  const it = neu.items.get(`${p.type};0`) || neu.items.get(`${p.type};4`);
  rec.icon = [0, 1, 2, 3, 4].map(r => `${p.type};${r}`).find(id => neu.items.has(id)) || null;
  const nice = p.type.toLowerCase().split('_').map(w => w[0].toUpperCase() + w.slice(1)).join(' ');
  rec.name = it ? String(it.name).replace(/^\[Lvl [^\]]*\]\s*/, '').replace(/§./g, '').replace(/ Pet$/, '') : nice;
  pets[p.type] = rec;
}
const sorted = Object.fromEntries(Object.entries(pets).sort(([a], [b]) => a.localeCompare(b)));
fs.writeFileSync(new URL('../src/plan/data/pets.json', import.meta.url), JSON.stringify({ source: 'NEU + guides/pets.js', generated: new Date().toISOString().slice(0, 10), pets: sorted }, null, 1) + '\n');
console.log('без источника:', Object.entries(sorted).filter(([, p]) => !p.coll && !p.hotm && !p.mob && !p.slayer && !p.floor && !p.npc).map(([k]) => k).join(' '));
console.log(Object.keys(sorted).length, 'питомцев;', Object.values(sorted).filter(p => p.coll).length, 'с коллекцией,', Object.values(sorted).filter(p => p.hotm).length, 'с HotM,', Object.values(sorted).filter(p => p.mob).length, 'с мобом');
