// Shared, browser-safe lore requirement parser.
import { checkCrafttext, roman } from '../market/requirements.js';
import { tx } from '../../i18n/msg.js';
import { memberGardenLevel } from './garden-level.js';
const strip = s => String(s || '').replace(/§./g, '').trim();
const SLAYER_KEYS = { zombie: 'zombie', revenant: 'zombie', spider: 'spider', tarantula: 'spider', wolf: 'wolf', sven: 'wolf', enderman: 'enderman', voidgloom: 'enderman', blaze: 'blaze', inferno: 'blaze', vampire: 'vampire', riftstalker: 'vampire' };
const KUUDRA_KEYS = { basic: 'basic', hot: 'hot', burning: 'burning', fiery: 'fiery', infernal: 'infernal' };

export function wearReqs(lore, member, collections) {
  const out = [];
  const lines = (lore || []).map(strip);
  for (let i = 0; i < lines.length; i++) {
    const m = /^(?:[❣☠✖✔✓]\s*)?Requires\s+(.+?)$/i.exec(lines[i]);
    if (!m) continue;
    let raw = m[1];
    // Hypixel wraps long requirements over multiple lore lines.
    while (!/[.!:]$/.test(raw) && lines[i + 1] && !/Requires|(?:COMMON|RARE|EPIC|LEGENDARY|MYTHIC)/.test(lines[i + 1]) && i + 1 < lines.length) raw += ' ' + lines[++i];
    out.push(wearReq(raw.replace(/\.$/, '').trim(), member, collections));
  }
  return out;
}

function wearReq(raw, member, collections) {
  let m, text = raw, ok = null, have = null;
  if ((m = /^((?!Garden\b)\w+) (?:Skill |Level )?([IVXLC]+|\d+)$/i.exec(raw))) {
    const key = m[1].toLowerCase(), need = roman(m[2]);
    text = tx`${m[1]} ${need}`;
    const lv = key === 'catacombs' ? member?.dungeons?.catacombs?.level : member?.skills?.[key]?.level;
    if (member && lv != null) { ok = lv >= need; have = tx`у тебя ${Math.floor(lv)}`; }
  } else if ((m = /^Garden Level (\d+)$/i.exec(raw))) {
    const need = Number(m[1]), lv = memberGardenLevel(member);
    text = `Garden ${need}`;
    if (lv != null) ok = lv >= need;
  } else if ((m = /^(?:Dungeon )?(\w+) Class (\d+)$/i.exec(raw))) {
    const key = m[1].toLowerCase().replace('berserker', 'berserk'), need = Number(m[2]);
    text = tx`${m[1]} ${need}`;
    const lv = member?.dungeons?.classes?.[key]?.level;
    if (lv != null) { ok = lv >= need; have = tx`у тебя ${Math.floor(lv)}`; }
  } else if ((m = /^(?:Master Mode )?The Catacombs (Master Mode )?Floor ([IVX]+) Completion$/.exec(raw))) {
    const f = roman(m[2]), master = /Master Mode/.test(raw);
    text = master ? tx`пройти Master Mode Floor ${m[2]}` : tx`пройти Catacombs Floor ${m[2]}`;
    const floors = master ? member?.dungeons?.masterFloors : member?.dungeons?.floors;
    if (member && floors) ok = Number(floors[f] || floors[String(f)] || 0) > 0;
  } else if ((m = /^Kuudra (\w+) Tier Completion$/.exec(raw))) {
    const key = KUUDRA_KEYS[m[1].toLowerCase()];
    text = tx`пройти Kuudra ${m[1]}`;
    if (member?.crimson?.kuudra && key) ok = Number(member.crimson.kuudra[key] || 0) > 0;
  } else if ((m = /^(\w+) Slayer (?:LVL )?(\d+)$/.exec(raw))) {
    const key = SLAYER_KEYS[m[1].toLowerCase()], need = Number(m[2]);
    text = tx`${m[1]} Slayer ${need}`;
    const lv = member?.slayers?.[key]?.level;
    if (member && key && lv != null) { ok = lv >= need; have = tx`у тебя ${lv}`; }
  } else if ((m = /^(.+) Collection ([IVXLC]+)$/.exec(raw))) {
    text = tx`коллекция ${m[1]} ${m[2]}`;
    if (member) ok = checkCrafttext(`${m[1]} ${m[2]}`, member, collections || null).ok;
  } else if ((m = /^Heart of the (Mountain|Forest) Tier (\d+)$/.exec(raw))) {
    text = tx`Heart of the ${m[1]} ${m[2]}`;
    if (m[1] === 'Mountain' && member?.mining?.hotm) ok = Number(member.mining.hotm.level || 0) >= Number(m[2]);
  }
  return { raw, text, ...(ok != null ? { ok } : {}), ...(have ? { have } : {}) };
}

