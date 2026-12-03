// Игрок для отметок «у тебя» на странице вики: уровни из разобранного профиля (parse/profile.js → member).
const SLAYER = { zombie: 'zombie', spider: 'spider', wolf: 'wolf', enderman: 'enderman', blaze: 'blaze', vampire: 'vampire' };

/** member → { skills, catacombs, slayers, floors, hotm, intelligence? } (чего нет в профиле — не кладём) */
export function playerFromMember(m, { intelligence = null } = {}) {
  if (!m) return null;
  const skills = Object.fromEntries(Object.entries(m.skills || {}).map(([k, s]) => [k, s?.level ?? 0]));
  const slayers = {};
  for (const [k, s] of Object.entries(m.slayers || {})) slayers[SLAYER[k] || k] = s?.level ?? 0;
  const done = (o, p) => Object.entries(o || {}).filter(([f, n]) => n > 0 && /^\d+$/.test(f) && +f > 0).map(([f]) => `${p}${f}`);
  const floors = [...done(m.dungeons?.floors, 'F'), ...done(m.dungeons?.masterFloors, 'M')];
  return {
    skills, slayers, floors,
    catacombs: m.dungeons?.catacombs?.level ?? null,
    hotm: m.mining?.hotm?.level ?? null,
    ...(intelligence != null ? { intelligence } : {}),
  };
}
