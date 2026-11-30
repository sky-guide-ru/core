// Refresh the public item-usage requirements shipped with the pure calculation layer.
import fs from 'node:fs/promises';
const source = 'https://api.hypixel.net/v2/resources/skyblock/items';
const response = await fetch(source, { signal: AbortSignal.timeout(30_000) });
if (!response.ok) throw new Error(`Hypixel item resource: HTTP ${response.status}`);
const data = await response.json();
if (!data.success || !Array.isArray(data.items) || !data.items.some(it => it.id === 'ZOMBIE_SOLDIER_CUTLASS')) throw new Error('Invalid Hypixel item resource');
const items = Object.fromEntries(data.items.filter(it => it.requirements?.length || it.catacombs_requirements?.length).map(it => [it.id, Object.fromEntries(['requirements', 'catacombs_requirements'].filter(k => it[k]?.length).map(k => [k, it[k]]))]).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0));
const rows = Object.entries(items).map(([id, value]) => `    ${JSON.stringify(id)}: ${JSON.stringify(value)}`);
await fs.writeFile(new URL('../src/calc/data/item-requirements.json', import.meta.url), `{
  "source": ${JSON.stringify(source)},
  "lastUpdated": ${JSON.stringify(data.lastUpdated)},
  "items": {\n${rows.join(',\n')}\n  }\n}\n`);
