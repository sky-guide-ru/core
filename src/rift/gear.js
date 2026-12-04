// Снаряжение и статы игрока в Rift: что надето и лежит в инвентаре Rift (profile.rift.inventory),
// статы вещей — из справочника (catalog). В Rift свои статы: Rift Time, Hearts, Rift Damage,
// Intelligence, Mana Regen, Speed. Чистые функции без сети.

export const RIFT_BASE_TIME = 480;   // 8:00 (вики, Rift Time)
export const RIFT_BASE_HEARTS = 10;  // вики, Hearts
const EYE_TIME = 40;                  // 7 глаз Porhtal → +280
const VAMPIRE_TIME = [20, 30, 45, 60, 80];
const BURGER_TIME = 12;               // McGrubber's Burger, до 5 штук
const CLOAK_PER_SOUL = 20;            // Enigma Cloak, до 52 душ
const MONTEZUMA_BASE = 10, MONTEZUMA_PIECE = 15;

export const RIFT_SLOTS = ['helmet', 'chest', 'legs', 'boots', 'necklace', 'cloak', 'belt', 'gloves'];
const ZERO = () => ({ time: 0, hearts: 0, dmg: 0, vsVampire: 0, int: 0, regen: 0, speed: 0 });
const add = (a, b) => { for (const k of Object.keys(a)) a[k] += b[k] || 0; return a; };

const card = (cat, id) => cat?.items?.[id] || null;
const isRift = c => c?.flags?.origin === 'RIFT' || Object.keys(c?.stats || {}).some(k => /^rift_|^hearts$/.test(k));
const real = c => c && c.rarity !== 'UNOBTAINABLE' && !/^TEST_/.test(c.id);

/** Статы вещи в Rift. Rift Necklace растёт от таймчармов в галерее, Enigma Cloak — от найденных душ. */
export function riftItemStats(c, { charms = 0, souls = 0 } = {}) {
  const o = ZERO();
  if (!c) return o;
  if (c.id === 'ENIGMA_CLOAK') { o.time = Math.min(52, souls) * CLOAK_PER_SOUL; return o; }
  const tiers = c.itemSpecific?.scaling?.tiers;
  const s = tiers ? (tiers[Math.min(charms, tiers.length) - 1]?.stats || {}) : (c.stats || {});
  const g = k => Number(s[k] ?? s[k.toUpperCase()] ?? 0) || 0;
  o.time = g('rift_time');
  o.hearts = Math.max(g('hearts'), g('rift_health'));
  o.dmg = g('rift_damage');
  o.int = g('rift_intelligence');
  o.regen = Math.max(g('rift_mana_regen'), tiers ? 0 : g('mana_regen'));
  o.speed = g('rift_walk_speed');
  o.vsVampire = Number(c.itemSpecific?.bonus_rift_damage_vs_vampire) || 0;
  return o;
}

const list = v => (v || []).filter(i => i?.id);

/**
 * Разбор снаряжения Rift.
 * → { api, worn{slot: {id, stats}}, bag[], chest[], accessories[], weapon, finisher, melon, ice, stats, time{…} }
 * api=false — Hypixel не отдал инвентарь Rift (API выключен или игрок там не был).
 */
export function riftLoadout(m, cat) {
  const inv = m?.inv?.rift || null;
  const rift = m?.rift || {};
  const charms = (rift.trophies || []).length;
  const souls = Math.max(rift.enigmaSouls || 0, (rift.foundSouls || []).length);
  const opt = { charms, souls };
  const st = id => riftItemStats(card(cat, id), opt);
  const wornItems = [...list(inv?.armor), ...list(inv?.equipment)];
  const bag = list(inv?.inventory);
  const chest = list(inv?.enderChest);
  const worn = {};
  for (const it of wornItems) { const c = card(cat, it.id); if (c?.slot) worn[c.slot] = { id: it.id, stats: st(it.id) }; }

  // Аксессуары действуют из инвентаря Rift; из одной линейки считается старший
  const accIds = [...new Set(bag.filter(i => card(cat, i.id)?.kind === 'accessory').map(i => i.id))];
  const have = new Set(accIds);
  const superseded = id => { let cur = id; for (let n = 0; n < 12; n++) { const up = card(cat, cur)?.labels?.upgradesTo?.[0]?.replace(/^item:/, ''); if (!up) return false; if (have.has(up)) return true; cur = up; } return false; };
  const accessories = accIds.filter(id => !superseded(id)).map(id => ({ id, stats: st(id) })).filter(a => Object.values(a.stats).some(Boolean));

  const pick = (pool, score) => pool.map(i => ({ id: i.id, c: card(cat, i.id) })).filter(x => x.c && score(x.c) > 0).sort((a, b) => score(b.c) - score(a.c))[0] || null;
  const carried = [...bag, ...chest];
  const inChest = id => !bag.some(i => i.id === id) && chest.some(i => i.id === id);
  const dmgOf = c => (c.kind === 'weapon' ? (Number(c.stats?.rift_damage) || 0) + (Number(c.itemSpecific?.bonus_rift_damage_vs_vampire) || 0) : 0);
  const w = pick(carried, dmgOf);
  const fin = pick(carried, c => (/STEAK_STAKE$/.test(c.id) ? (c.id === 'SHARP_STEAK_STAKE' ? 2 : 1) : 0));
  const melon = pick(carried, c => (/HEALING_MELON$/.test(c.id) ? Number(c.itemSpecific?.heal) || 1 : 0));
  const ice = pick(carried, c => (c.id === 'HOLY_ICE' ? 1 : 0));
  const tool = x => (x ? { id: x.id, inChest: inChest(x.id), stats: st(x.id), heal: Number(x.c.itemSpecific?.heal) || 0 } : null);

  const gear = ZERO();
  for (const x of Object.values(worn)) add(gear, x.stats);
  const acc = ZERO();
  for (const a of accessories) add(acc, a.stats);

  const eyes = (rift.eyes || []).length;
  const vampLevel = m?.slayers?.vampire?.level || 0;
  const burgers = Math.min(5, Number(rift.quests?.grubberStacks ?? rift.grubberStacks ?? 0) || 0);
  const mont = rift.montezuma;
  const cats = (rift.cats || []).length;
  const time = {
    base: RIFT_BASE_TIME,
    eyes: eyes * EYE_TIME,
    vampire: VAMPIRE_TIME.slice(0, vampLevel).reduce((a, b) => a + b, 0),
    burgers: burgers * BURGER_TIME,
    montezuma: mont ? MONTEZUMA_BASE + cats * MONTEZUMA_PIECE : 0,
    armor: Object.entries(worn).filter(([s]) => ['helmet', 'chest', 'legs', 'boots'].includes(s)).reduce((n, [, x]) => n + x.stats.time, 0),
    equipment: Object.entries(worn).filter(([s]) => !['helmet', 'chest', 'legs', 'boots'].includes(s)).reduce((n, [, x]) => n + x.stats.time, 0),
    accessories: acc.time,
  };
  time.total = Object.values(time).reduce((a, b) => a + b, 0);
  const weapon = tool(w);
  const stats = {
    time: time.total,
    hearts: RIFT_BASE_HEARTS + gear.hearts + acc.hearts,
    dmg: (weapon?.stats.dmg || 0) + gear.dmg + acc.dmg,
    vsVampire: (weapon?.stats.dmg || 0) + (weapon?.stats.vsVampire || 0) + gear.dmg + acc.dmg,
    int: gear.int + acc.int, regen: gear.regen + acc.regen, speed: gear.speed + acc.speed + (weapon?.stats.speed || 0),
  };
  return {
    api: !!inv && !m?.inv?.apiDisabled, charms, souls, burgers, vampLevel,
    worn, bag, chest, accessories, weapon, finisher: tool(fin), melon: tool(melon), ice: tool(ice), stats, time,
    has: id => carried.some(i => i.id === id) || wornItems.some(i => i.id === id),
  };
}

/** Лучшие вещи Rift на слот из справочника: сначала Hearts (focus='boss') или Rift Time (focus='time'). */
export function riftSlotOptions(cat, slot, { focus = 'time', charms = 8, souls = 52 } = {}) {
  const out = [];
  for (const c of Object.values(cat?.items || {})) {
    if (c.slot !== slot || !isRift(c) || !real(c) || !['armor', 'equipment'].includes(c.kind)) continue;
    const s = riftItemStats(c, { charms, souls });
    if (!Object.values(s).some(v => v > 0)) continue;
    out.push({ id: c.id, stats: s, req: (c.requires || []).map(r => r.text).join(', ') || null });
  }
  const score = x => (focus === 'boss' ? x.stats.hearts * 10000 + x.stats.time : x.stats.time * 10 + x.stats.hearts);
  // при равных статах — по цепочке крафта: Wizard Face → Warm Wizard Face → Warmer Wizard Face
  const ids = new Set(out.map(x => x.id));
  const depth = (id, n = 0) => { if (n > 6) return n; const cr = (cat.items[id]?.sources || []).map(k => cat.sources?.[k]).find(s => s?.kind === 'craft'); const up = (cr?.inputs || []).map(i => i.id).filter(i => ids.has(i)); return up.length ? 1 + Math.max(...up.map(i => depth(i, n + 1))) : 0; };
  // Golden Belt при тех же +100 ещё и умножает весь Rift Time на 1,05
  const extra = id => (id === 'GOLDEN_BELT' ? 1 : 0);
  return out.sort((a, b) => score(b) - score(a) || extra(b.id) - extra(a.id) || depth(b.id) - depth(a.id));
}

/** Оружие Rift из справочника по урону по вампирам (или просто по Rift Damage). */
export function riftWeapons(cat, { vampire = true } = {}) {
  const out = [];
  for (const c of Object.values(cat?.items || {})) {
    if (c.kind !== 'weapon' || !isRift(c) || !real(c) || !(c.stats?.rift_damage > 0) || /PICKAXE/.test(c.id)) continue;
    const s = riftItemStats(c);
    out.push({ id: c.id, stats: s, dmg: s.dmg + (vampire ? s.vsVampire : 0), req: (c.requires || []).map(r => r.text).join(', ') || null });
  }
  return out.sort((a, b) => b.dmg - a.dmg);
}

/** Сколько Motes даст Motes Grubber за вещи из инвентаря и Ender Chest Rift (каждый McGrubber's Burger +5%). */
export function riftSellable(m, cat) {
  const inv = m?.inv?.rift || {};
  const burgers = Math.min(5, Number(m?.rift?.quests?.grubberStacks ?? m?.rift?.grubberStacks ?? 0) || 0);
  const k = 1 + burgers * 0.05;
  const by = new Map();
  for (const it of [...list(inv.inventory), ...list(inv.enderChest)]) {
    const c = card(cat, it.id);
    if (!c?.motesSell) continue;
    const row = by.get(it.id) || { id: it.id, count: 0, each: Math.round(c.motesSell * k) };
    row.count += it.count || 1;
    by.set(it.id, row);
  }
  const rows = [...by.values()].map(r => ({ ...r, total: r.each * r.count })).sort((a, b) => b.total - a.total);
  return { rows, total: rows.reduce((n, r) => n + r.total, 0), burgers, bonus: k };
}
