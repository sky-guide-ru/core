// Время: текущий мэр и перки (Hypixel election), цели Bingo (Hypixel bingo), события (SkyHanni Events, наш календарь).
// Меняются часто, поэтому в справочник попадает снимок на момент сборки. Чистые функции.

export function timeNodes({ election = null, bingo = null, events = null } = {}) {
  const nodes = [], edges = [];
  const m = election?.mayor;
  if (m?.key) {
    nodes.push({ id: `mayor:${m.key}`, kind: 'mayor', title: m.name, current: true, perks: (m.perks || []).map(p => ({ name: p.name, minister: !!p.minister, text: String(p.description || '').replace(/§./g, '') })) });
    if (m.minister?.key) nodes.push({ id: `mayor:${m.minister.key}`, kind: 'mayor', title: m.minister.name, minister: true, perks: m.minister.perk ? [{ name: m.minister.perk.name, text: String(m.minister.perk.description || '').replace(/§./g, '') }] : [] });
  }
  if (bingo?.goals) {
    nodes.push({ id: `bingo:${bingo.id}`, kind: 'bingo', title: bingo.name, start: bingo.start, end: bingo.end, modifier: bingo.modifier || null });
    for (const g of bingo.goals) {
      nodes.push({ id: `bingo_goal:${bingo.id}:${g.id}`, kind: 'bingo_goal', title: g.name, text: String(g.lore || '').replace(/§./g, ''), tiers: g.tiers || null });
      edges.push({ from: `bingo_goal:${bingo.id}:${g.id}`, to: `bingo:${bingo.id}`, type: 'part_of' });
    }
  }
  for (const [k, v] of Object.entries(events || {})) nodes.push({ id: `event:${k}`, kind: 'event', title: k.replace(/_/g, ' '), start: v.start_time ?? null, end: v.end_time ?? null });
  return { nodes, edges };
}
