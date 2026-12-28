// Поправки к NPC из базы NEU. Сверено с hypixelskyblock.minecraft.wiki 29.11.2026.
// 1) NPC_COORDS — где NPC стоит сейчас. В январе 2026 Hub перестроили, а NEU у части NPC
//    ещё держит старые места (на вики в истории страницы: «Moved … from <как в NEU> to <как здесь>»).
//    Координаты блока (как в F3): дробные с вики округлены вниз.
// 2) NPC_EVENTS — NPC, которые стоят не всегда (ивент, мэр, условие). NEU пишет это в описании
//    («Only appears during …»), здесь — по-русски и, где можно, с расчётом, когда ивент будет.
import { tx } from '../../i18n/msg.js';
import { sbDate, sbStart } from '../calendar/time.js';

export const NPC_COORDS = {
  // перестройка Hub (30.01.2026)
  FISHERMAN_NPC: [118, 71, -33],          // Fisherman Gerald
  GERALD_NPC: [118, 71, -33],
  CAPTAIN_BAHA_NPC: [162, 69, -66],
  ANGLER_ANGUS_NPC: [125, 70, -68],
  GRUMBLEFOOT_NPC: [44, 113, 99],
  WIZARD_NPC: [48, 119, 99],
  DAMIA_NPC: [-17, 55, -11],
  SHENS_AGENT_NPC: [6, 53, -16],
  GUY_NPC: [51, 78, 20],
  HUB_SELECTOR_NPC: [-6, 69, -23],
  SALESMAN_NPC: [-10, 71, -16],
  FARMER_NPC: [61, 72, -148],             // теперь Farmer Rigby
  BAKER_NPC: [-38, 69, 16],
  LUDLETH_NPC: [81, 59, -113],
  HOOTIE_NPC: [9, 73, -63],               // теперь Fann
  CURATOR_NPC: [27, 68, 33],
  MADAME_ELEANOR_Q_GOLDSWORTH_III_NPC: [33, 73, 11],
  // Carnival
  DOUG_NPC: [-79, 70, 22],
  CARNIVAL_LEADER_NPC: [-90, 71, 11],
  CARNIVAL_COWBOY_NPC: [-104, 70, 38],
  CARNIVAL_FISHERMAN_NPC: [-82, 72, 29],
  CARNIVAL_PIRATEMAN_NPC: [-107, 73, 28],
  CHANTELLE_NPC: [-84, 71, 11],
  // The Park и Dungeon Hub (2025)
  MASTER_TACTICIAN_NPC: [-453, 110, 29],  // Master Tactician Funk
  VANESSA_NPC: [-305, 76, -80],
  GUSTAVE_NPC: [-364, 89, 44],
  ADVENTURER_SAUL_NPC: [-55, 119, -4],
  // Crimson Isle, Forgotten Skull: Crag (в NEU — Kuudra Gatekeeper) перенесён 4.11.2025 (вики Crag, History)
  KUUDRA_GATEKEEPER_NPC: [-371, 114, -1042],
};

// Ивенты «Year of the …»: раз в 12 лет SkyBlock, длятся весь год (≈ 5 суток). first — год SkyBlock первого раза.
const YEARLY = {
  seal: { name: 'Year of the Seal', first: 486 },
  pig: { name: 'Year of the Pig', first: 479 },
  witch: { name: 'Year of the Witch', first: 476 },
};

const yearly = key => ({ yearly: key, short: tx`только в ${YEARLY[key].name}`, text: tx`Стоит в Hub только в ${YEARLY[key].name}: этот ивент идёт целый год SkyBlock (≈ 5 суток) раз в 12 лет SkyBlock (≈ 62 дня).` });
const carnival = { short: 'только во время Carnival', text: 'Стоит только во время Carnival — пока мэр Foxy.' };
const cult = { text: 'Появляется только на собраниях Cult of the Fallen Star в Dwarven Mines.' };
const spook = { short: 'только в октябре', text: 'Стоит только во время The Great Spook — в реальном октябре.' };
const bingo = { short: 'только в дни Bingo', text: 'Стоит только во время Bingo — первые 7 дней каждого месяца.' };

export const NPC_EVENTS = {
  LUKAS_THE_AQUARIST_NPC: yearly('seal'),
  PIG_SHOP_NPC: yearly('pig'),
  AGNES_NPC: yearly('witch'),
  ALCINA_NPC: yearly('witch'),
  BINGO_NPC: bingo,
  ALIXER_NPC: bingo,
  DOUG_NPC: carnival, CARNIVAL_LEADER_NPC: carnival, CARNIVAL_COWBOY_NPC: carnival,
  CARNIVAL_FISHERMAN_NPC: carnival, CARNIVAL_PIRATEMAN_NPC: carnival, CHANTELLE_NPC: carnival,
  FEAST_BAKER_SCOTT_NPC: { short: 'только в Grand Feast', text: 'Стоит только во время Grand Feast — пока у власти Finnegan с этим перком.' },
  FEAST_CHEF_TED_NPC: { text: 'Стоит только во время ивента Harvest Feast.' },
  TYASHOI_ALCHEMIST_NPC: spook,
  VARGUL_NPC: spook,
  BRARNAS_NPC: cult, DALIR_NPC: cult, THONDIN_NPC: cult,
  GREGORY_NPC: { text: 'Появляется только во время боя с Ender Dragon в Dragon\'s Nest (и у Jerry Pond, когда поймали Reindrake).' },
  LUDLETH_NPC: { text: 'Появляется в Hub только после его заказа в Garden: нужен Garden 15 и 100 разных посетителей.' },
  SIRIUS_NPC: { text: 'Появляется на время Dark Auction: раз в 3 дня SkyBlock, в :55 каждого часа.' },
};

const days = ms => Math.max(1, Math.round(ms / 86_400_000));
/** «79 ч», «5 дн.» — сколько ждать события */
export const waitText = ms => (ms < 48 * 3_600_000 ? tx`${Math.max(1, Math.round(ms / 3_600_000))} ч` : tx`${days(ms)} дн.`);

/** Когда будет ивент «Year of the …»: { active, text } на момент now */
export function yearlyStatus(key, now = Date.now()) {
  const y = YEARLY[key];
  if (!y) return null;
  const { year } = sbDate(now);
  const since = ((year - y.first) % 12 + 12) % 12;
  if (since === 0) {
    const end = sbStart(year + 1, 0, 1);
    return { active: true, text: tx`Сейчас ${y.name} идёт: осталось ≈ ${days(end - now)} дн.` };
  }
  const start = sbStart(year + 12 - since, 0, 1);
  return { active: false, text: tx`Сейчас ${y.name} нет, ближайший начнётся примерно через ${days(start - now)} дн.`, startsAt: start, wait: waitText(start - now) };
}

/**
 * Когда NPC доступен: { text, short?: string, active?: boolean, when?: string, wait?: string } или null, если стоит всегда; wait — сколько ждать.
 * lore — описание NPC из NEU: на случай нового ивентового NPC, которого нет в таблице.
 */
export function npcEvent(id, lore, now = Date.now()) {
  const e = NPC_EVENTS[id];
  if (e) {
    if (!e.yearly) return { text: e.text, short: e.short };
    const st = yearlyStatus(e.yearly, now);
    return { text: e.text, short: e.short, active: st.active, when: st.text, ...(st.wait ? { wait: st.wait } : {}) };
  }
  const line = (lore || []).map(s => String(s).replace(/§./g, '')).join(' ').trim();
  if (/\bOnly appears\b|\bonly appears\b/.test(line)) return { text: tx`Стоит не всегда. В игре: «${line}»` };
  return null;
}

/** Поправить координаты NPC на месте (объект предмета NEU с x, y, z) */
export function fixNpcCoords(item) {
  const c = item && NPC_COORDS[item.id || item.internalname];
  if (c) [item.x, item.y, item.z] = c;
  return item;
}

