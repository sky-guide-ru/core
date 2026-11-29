// Весь сет брони для карточки предмета: открыли один кусок (например, из совета в гайде) —
// видно все 4 куска, что уже есть у игрока, цену каждого и сумму, бонус сета, что нужно, чтобы надеть
// (скилл, этаж, Kuudra, слеер, коллекция — с проверкой по профилю), где взять и из чего скрафтить каждый кусок
// и во что сет улучшается дальше.
// Чистая функция над базой NEU: buildArmorSet(id, ctx, pieceGuide) → { name, bonus, pieces[], total, left, wear[], upgrades[] } | null.
// ctx — тот же, что у buildObtainGuide (analysis/obtain.js); pieceGuide(id) → «Как получить» одного куска.

import { checkCrafttext, roman } from '../market/requirements.js';
import { ownedPool } from '../lib/owned.js';
import { translateParagraph } from '../items-ru/lib/lore.js';
import { tx } from '../../i18n/msg.js';

const strip = s => String(s || '').replace(/§./g, '').trim();
const SLOT_ORDER = ['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'];
const SLOT_RU = { HELMET: 'Шлем', CHESTPLATE: 'Нагрудник', LEGGINGS: 'Поножи', BOOTS: 'Ботинки' };
// последнее слово ID — слот: у части сетов шлем называется HAT/HOOD/MASK…, у ботинок SLIPPERS/SHOES…
const SLOT_WORD = /_(HELMET|CHESTPLATE|LEGGINGS|BOOTS|HAT|HOOD|CAP|MASK|HEAD|CROWN|TUNIC|PANTS|TROUSERS|SLIPPERS|SHOES|GALOSHES|SANDALS)$/;
const NAME_WORD = /\s+(Helmet|Chestplate|Leggings|Boots|Hat|Hood|Cap|Mask|Head|Crown|Tunic|Pants|Trousers|Slippers|Shoes|Galoshes|Sandals)$/;
const SLAYER_KEYS = { zombie: 'zombie', revenant: 'zombie', spider: 'spider', tarantula: 'spider', wolf: 'wolf', sven: 'wolf', enderman: 'enderman', voidgloom: 'enderman', blaze: 'blaze', inferno: 'blaze', vampire: 'vampire', riftstalker: 'vampire' };
const KUUDRA_KEYS = { basic: 'basic', hot: 'hot', burning: 'burning', fiery: 'fiery', infernal: 'infernal' };

// ---------- сеты по базе NEU (индекс строится один раз на загрузку базы) ----------
const cache = new WeakMap();
function setIndex(items) {
  if (cache.has(items)) return cache.get(items);
  const byBase = new Map();
  for (const it of items.values()) {
    if (!SLOT_ORDER.includes(it.type)) continue;
    const m = SLOT_WORD.exec(it.id || '');
    if (!m) continue;
    const base = it.id.slice(0, m.index);
    if (!byBase.has(base)) byBase.set(base, {});
    const g = byBase.get(base);
    if (!g[it.type]) g[it.type] = it.id; // при двух вариантах одного слота берём первый
  }
  // сет — от двух разных слотов
  for (const [k, g] of byBase) if (Object.keys(g).length < 2) byBase.delete(k);
  cache.set(items, byBase);
  return byBase;
}

/** Куски сета, в который входит предмет: [{ id, slot }] по порядку шлем → ботинки, или null. */
export function setPieces(id, items) {
  const it = items.get(id);
  const m = SLOT_WORD.exec(id || '');
  if (!it || !m || !SLOT_ORDER.includes(it.type)) return null;
  const g = setIndex(items).get(id.slice(0, m.index));
  if (!g) return null;
  return SLOT_ORDER.filter(s => g[s]).map(s => ({ id: g[s], slot: s }));
}

/** Бонус сета из лора: «Full Set Bonus: Superior Blood (0/4)» и строки описания до пустой строки. */
export function setBonus(lore = []) {
  const lines = lore.map(strip);
  const i = lines.findIndex(l => /^(Full Set Bonus|Tiered Bonus):/.test(l));
  if (i < 0) return null;
  const m = /^(Full Set Bonus|Tiered Bonus): (.+?)(?:\s+\(\d+\/\d+\))?$/.exec(lines[i]);
  const text = [];
  for (let j = i + 1; j < lines.length && lines[j]; j++) text.push(lines[j]);
  // в лоре NEU счётчики для не надетого сета («wearing 0 pieces», «Grants 0 Farming Fortune») — такие предложения убираем
  const en = text.join(' ').replace(/\s{2,}/g, ' ').trim().split(/(?<=[.!?])\s+/).filter(t => !/\b0 pieces\b|\bGrants \+?0\b/.test(t)).join(' ');
  // описание — по-русски тем же словарём, что и лор карточки; если перевод неполный — как в игре
  return { kind: m[1], name: m[2].trim(), text: (en && translateParagraph(en)) || en, textEn: en };
}

/** Требования, чтобы надеть: строки лора «❣ Requires Combat Skill 22.» → [{ raw, text, ok?, have? }]. */
export function wearReqs(lore, member, collections) {
  const out = [];
  for (const l of (lore || []).map(strip)) {
    const m = /^[❣☠✖]\s*Requires\s+(.+?)\.?$/.exec(l);
    if (m) out.push(wearReq(m[1].trim(), member, collections));
  }
  return out;
}

function wearReq(raw, member, collections) {
  let m, text = raw, ok = null, have = null;
  if ((m = /^(\w+) Skill (\d+)$/.exec(raw))) {
    const key = m[1].toLowerCase(), need = Number(m[2]);
    text = tx`${m[1]} ${need}`;
    const lv = key === 'catacombs' ? member?.dungeons?.catacombs?.level : member?.skills?.[key]?.level;
    if (member && lv != null) { ok = lv >= need; have = tx`у тебя ${Math.floor(lv)}`; }
  } else if ((m = /^The Catacombs (Master Mode )?Floor ([IVX]+) Completion$/.exec(raw))) {
    const f = roman(m[2]);
    text = m[1] ? tx`пройти Master Mode Floor ${m[2]}` : tx`пройти Catacombs Floor ${m[2]}`;
    const floors = m[1] ? member?.dungeons?.masterFloors : member?.dungeons?.floors;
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

// ---------- кусок сета: цена, где взять, крафт ----------
const VIA_RU = { market: 'рынок', npc: 'NPC', craft: 'крафт', forge: 'Forge', drop: 'дроп', kat: 'Kat', 'dark-auction': 'Dark Auction', rift: 'Rift', trade: 'обмен' };

function pieceInfo(p, ctx, pieceGuide, pool) {
  const it = ctx.items.get(p.id);
  const g = pieceGuide(p.id);
  const methods = g?.methods || [];
  const market = methods.find(m => m.kind === 'market');
  // самый дешёвый способ, которым можно взять кусок прямо сейчас: аукцион без лотов (цена — по прошлым продажам)
  // и NPC ивента, которого сейчас нет, уступают NPC и крафту (Angler: «продают за 23» на аукционе, а у NPC — 100 монет всегда)
  const now = methods.filter(m => m.total > 0 && m.kind !== 'trade' && !m.noLots && m.place?.event?.active !== false);
  const best = now.sort((a, b) => (a.total - (a.fromStock || 0)) - (b.total - (b.fromStock || 0)))[0] || methods.find(m => m.best) || null;
  const craft = methods.find(m => m.kind === 'craft' || m.kind === 'forge') || null;
  const tree = craft?.steps?.find(s => s.tree)?.tree || [];
  const first = best || market || methods[0] || null;
  const owned = pool?.get(p.id);
  return {
    id: p.id, name: it?.name || p.id, slot: p.slot.toLowerCase(), slotRu: SLOT_RU[p.slot],
    ...(owned ? { have: owned.n > 0, where: owned.where.map(([w]) => w) } : {}),
    price: best?.total ?? market?.total ?? null,
    ...(market ? { market: market.market } : {}),
    // купить готовым прямо сейчас (Bazaar или BIN-лот; аукцион без лотов не в счёт)
    buy: market && !market.noLots ? market.total : null,
    how: first ? { kind: first.kind, title: first.title, viaRu: VIA_RU[first.kind] || '', ...(placeOf(first) ? { where: placeOf(first) } : {}) } : null,
    wear: wearReqs(it?.lore, ctx.member, ctx.collections),
    craft: craft ? {
      kind: craft.kind, total: craft.total ?? null,
      ...(craft.req ? { req: { text: craft.req.text, ...(craft.req.ok != null ? { ok: craft.req.ok } : {}) } } : {}),
      // сначала прошлый кусок брони (из него улучшают), потом самое дорогое
      inputs: tree.slice().sort((a, b) => (ctx.items.get(b.id)?.type === p.slot) - (ctx.items.get(a.id)?.type === p.slot) || (b.total ?? 0) - (a.total ?? 0)).map(n => ({ id: n.id, name: n.name, count: n.count, total: n.total ?? null, via: n.via, viaRu: n.viaRu || '', ...(n.have ? { have: n.have } : {}) })),
    } : null,
  };
}

// где стоит NPC: «Hub · /warp hub»
function placeOf(m) {
  const pl = m.place;
  if (!pl?.islandRu) return null;
  return pl.warp?.warp ? tx`${pl.islandRu} · /warp ${pl.warp.warp}` : pl.islandRu;
}

// во что кусок улучшается: рецепт (крафт или Forge), где он — ингредиент, а результат — броня того же слота
function upgradesOf(pieces, ctx, idx) {
  const ids = new Set(pieces.map(p => p.id));
  const found = new Map();
  for (const [out, list] of [...idx.craft, ...idx.forge]) {
    if (ids.has(out)) continue;
    const o = ctx.items.get(out);
    if (!o || !SLOT_ORDER.includes(o.type)) continue;
    for (const r of list) {
      const from = r.inputs.find(c => ids.has(c.id) && ctx.items.get(c.id)?.type === o.type);
      if (!from) continue;
      const set = setPieces(out, ctx.items);
      const key = set ? set.map(s => s.id).join() : out;
      if (!found.has(key)) found.set(key, { id: set?.find(s => s.slot === 'CHESTPLATE')?.id || out, name: setName(set?.find(s => s.slot === 'CHESTPLATE')?.id || out, ctx.items) });
    }
  }
  return [...found.values()].slice(0, 3);
}

/** «Superior Dragon Chestplate» → «Superior Dragon Armor»; «Storm's Chestplate» → «Storm's Armor». */
export function setName(id, items) {
  const n = items.get(id)?.name || id;
  return NAME_WORD.test(n) ? n.replace(NAME_WORD, ' Armor') : n;
}

/**
 * Итог по кускам, которых нет (или по всему сету): сколько всего материалов на крафт и во что обойдётся
 * скрафтить всё, купить всё готовым и самый дешёвый способ по каждому куску.
 */
export function setTotals(pieces) {
  const mats = new Map();
  for (const p of pieces) for (const n of p.craft?.inputs || []) {
    const m = mats.get(n.id) || { id: n.id, name: n.name, count: 0, total: 0, via: n.via, viaRu: n.viaRu, priced: true };
    m.count += n.count;
    if (n.total == null) m.priced = false; else m.total += n.total;
    mats.set(n.id, m);
  }
  const sum = key => (pieces.every(p => p[key] != null) ? pieces.reduce((s, p) => s + p[key], 0) : null);
  const craftAll = pieces.every(p => p.craft?.total != null) ? pieces.reduce((s, p) => s + p.craft.total, 0) : null;
  return {
    pieces: pieces.length,
    materials: [...mats.values()].map(({ priced, ...m }) => ({ ...m, total: priced ? m.total : null })).sort((a, b) => (b.total ?? 0) - (a.total ?? 0)),
    craft: craftAll, buy: sum('buy'), cheapest: sum('price'),
  };
}

/**
 * @param {string} id   любой кусок сета
 * @param {object} ctx  как у buildObtainGuide: items, buy, member?, collections?
 * @param {(id: string) => object} pieceGuide  «Как получить» для одного куска (buildObtainGuide без сета)
 * @param {object} idx  indexNeu(items) — для «во что улучшается»
 */
export function buildArmorSet(id, ctx, pieceGuide, idx) {
  const list = setPieces(id, ctx.items);
  if (!list) return null;
  const pool = ctx.member ? ownedPool(ctx.member) : null;
  const pieces = list.map(p => ({ ...pieceInfo(p, ctx, pieceGuide, pool), ...(p.id === id ? { current: true } : {}) }));
  const chest = list.find(p => p.slot === 'CHESTPLATE')?.id || id;
  const bonus = setBonus(ctx.items.get(chest)?.lore) || setBonus(ctx.items.get(id)?.lore);
  // требования к сету целиком: одинаковые у всех кусков — одной строкой
  const wear = [];
  for (const p of pieces) for (const w of p.wear) if (!wear.some(x => x.raw === w.raw)) wear.push(w);
  const priced = pieces.filter(p => p.price != null);
  const total = priced.length === pieces.length ? priced.reduce((s, p) => s + p.price, 0) : null;
  const missing = pieces.filter(p => !p.have);
  const left = pool && missing.every(p => p.price != null) ? missing.reduce((s, p) => s + p.price, 0) : null;
  return {
    name: setName(chest, ctx.items), bonus, pieces, wear, totals: setTotals(missing.length ? missing : pieces),
    total, ...(pool ? { haveCount: pieces.filter(p => p.have).length, left } : {}),
    upgrades: upgradesOf(list, ctx, idx),
  };
}
