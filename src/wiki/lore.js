// Описание способности из переведённого лора (items-ru getLoreRu / getLoreEn): строки после «Способность: X» / «Ability: X»
// до Mana Cost / Cooldown / пустой строки.
const strip = s => String(s || '').replace(/§./g, '').trim();
const HEAD = /^(?:Item )?(?:Ability|Способность)\s*:\s*(.+?)(?:\s+\(.*\)|\s+(?:RIGHT|LEFT|SNEAK|HOLD|MIDDLE)\b.*)?$/i;
const STOP = /^(?:Mana Cost|Cooldown|Soulflow Cost|Стоимость маны|Перезарядка|Затраты маны)\b/i;

/** @returns {string|null} */
export function abilityTextFromLore(lore, name) {
  if (!Array.isArray(lore) || !name) return null;
  const lines = lore.map(strip);
  const i = lines.findIndex(l => { const m = HEAD.exec(l); return m && m[1].trim().toLowerCase() === String(name).toLowerCase(); });
  if (i < 0) return null;
  const out = [];
  for (const l of lines.slice(i + 1)) { if (!l || STOP.test(l) || HEAD.test(l)) break; out.push(l); }
  return out.length ? out.join(' ').replace(/\s+/g, ' ') : null;
}
