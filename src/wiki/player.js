// Игрок для отметок «у тебя» на странице вики: уровни из разобранного профиля (parse/profile.js → member).
import { ownedIds } from '../market/methods.js';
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

const PET_TIERS = ['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY', 'MYTHIC'];

/**
 * Личный слой вики: что у игрока есть, уровни и Magic Find — одним небольшим куском (/api/part/wiki).
 * Pet Luck в 0.28 убран из игры (вики Pet_Luck: «Historical article, update 0.28»): petLuck всегда 0, поле — для старой страницы.
 * owned — id карточек справочника (питомцы как TYPE;N, N — редкость 0…5), включая Accessory Bag.
 * mf — из magicFind() («Снаряжение»): итог, источники и баффы на время (активные прибавляются к шансу); slayers — MF только против своего босса.
 */
export function wikiMe(m, { mf = null } = {}) {
  if (!m) return null;
  const owned = new Set([...ownedIds(m)].filter(x => !x.startsWith('PET_')));
  for (const t of m.inv?.talismans || []) if (typeof t?.id === 'string') owned.add(t.id);
  for (const p of m.pets || []) { const n = PET_TIERS.indexOf(p?.tier); if (p?.type && n >= 0) owned.add(`${p.type};${n}`); }
  const temp = (mf?.temp || []).map(t => ({ key: t.key, label: t.label, mf: t.mf, active: !!t.active }));
  return {
    sb: m.sbLevel != null ? Math.floor(m.sbLevel) : null,
    player: playerFromMember(m),
    owned: [...owned].sort(),
    mf: mf ? { total: mf.total, cap: mf.cap, sources: (mf.sources || []).map(s => ({ key: s.key, label: s.label, mf: s.mf })), temp, slayers: mf.slayers || {} } : null,
    petLuck: 0,
  };
}
