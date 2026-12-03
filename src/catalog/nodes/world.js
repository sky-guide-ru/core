// Мир: острова и зоны, warp и переходы между островами, NPC и где они стоят, именованные точки (SkyHanni island_graphs).
// Источники: NEU constants/islands, NPC-записи NEU, SkyHanni. Чистые функции.

/** @returns {{ nodes: object[], edges: object[] }} */
export function worldNodes(islands = {}, npcs = new Map(), pois = []) {
  const nodes = [], edges = [];
  const ids = new Set();
  for (const [id, name] of Object.entries(islands.area_names || {})) {
    if (id === 'dynamic') continue;
    nodes.push({ id: `island:${id}`, kind: 'island', island: id, title: typeof name === 'string' ? name.replace(/§./g, '') : id });
    ids.add(id);
  }
  for (const t of islands.teleporters || []) {
    if (!t?.from || !t?.to) continue;
    edges.push({ from: `island:${t.from}`, to: `island:${t.to}`, type: 'travel', via: 'portal', x: t.x, y: t.y, z: t.z });
  }
  for (const w of Object.values(islands.island_warps || {})) {
    if (!w?.mode) continue;
    nodes.push({ id: `warp:${w.warp}`, kind: 'warp', warp: w.warp, island: w.mode, title: `/warp ${w.warp}`, x: w.x, y: w.y, z: w.z });
    edges.push({ from: `warp:${w.warp}`, to: `island:${w.mode}`, type: 'located_in' });
  }
  for (const n of npcs.values()) {
    nodes.push({ id: `npc:${n.id}`, kind: 'npc', title: n.name, island: n.island, x: n.x, y: n.y, z: n.z });
    if (n.island) edges.push({ from: `npc:${n.id}`, to: `island:${n.island}`, type: 'located_in' });
  }
  for (const p of pois) nodes.push({ ...p, kind: 'poi', title: p.name || p.tags.join(', ') });
  return { nodes, edges };
}
