// Боссы слееров для расчёта готовности: HP, урон в секунду, особые механики.
// Источник — вики hypixelskyblock.minecraft.wiki (страницы боссов, ?action=raw); Spider и Enderman сверены 11.12.2026.
// hp — сколько всего урона нужно нанести за бой (у Inferno Demonlord вместе с демонами Quazii и Typhoeus).
// dps — обычный урон босса в секунду (режется Defense), trueDps — true damage в секунду (режется True Defense),
// shieldHits — удары по Hitshield у Voidgloom (щит встаёт трижды за бой, урон в это время не идёт).
// dagger — урон проходит только кинжалами Blaze-слеера с нужной Attunement (Hellion Shield −99%), Ferocity не работает.

import SLAYER_FACTS from '../catalog/data/slayer-facts.json' with { type: 'json' };
import PROGRESS_FACTS from '../catalog/data/progress-facts.json' with { type: 'json' };
// Как босс принимает урон и сколько есть времени — факты справочника: catalog/data/slayer-facts.json, раздел damage
const DAMAGE_FACTS = SLAYER_FACTS.damage || {};
/** Правила боя с боссом из справочника: { arrows: 'none'|'ender'|'all', ferocityMult?, daggerFromTier?, timeLimit?, levels, immune?: { тир: сек }, windows?: { тир: { share, sec, cost } }, place?, note, wiki } */
export const slayerDamageRule = key => DAMAGE_FACTS[key] || null;

/**
 * Чем игрок бьёт босса слеера: своей ролью (archer, mage), если босс такой урон принимает, иначе ближним боем. Под неё нужны питомцы.
 * null — обычное снаряжение и питомцы там не действуют (Vampire в Rift) или роль неизвестна (гость).
 */
export function slayerRole(key, role) {
  const d = slayerDamageRule(key);
  if (!d) return null;
  const shut = d.daggerFromTier || (role === 'archer' ? d.arrows === 'none' : role === 'mage' && d.ability === 'none' && d.abilityFromTier === 1);
  return shut ? 'melee' : role || null;
}

export const SLAYER_BOSSES = {
  zombie: {
    name: 'Revenant Horror', types: ['undead'],
    tiers: [
      { hp: 500, dps: 15 },
      { hp: 20_000, dps: 25 },
      { hp: 400_000, dps: 120 },
      { hp: 1_500_000, dps: 400 },
      { hp: 10_000_000, dps: 2400 },
    ],
  },
  spider: {
    name: 'Tarantula Broodfather', types: ['arthropod'],
    tiers: [
      { hp: 2_500, dps: 40 },
      { hp: 50_000, dps: 80 },
      { hp: 1_000_000, dps: 300 },
      { hp: 2_500_000, dps: 600 },
      // T5: 10M (2 200 в секунду), затем Conjoined Brood 20M (4 400) — среднее по времени боя: (2 200 × 1 + 4 400 × 2) / 3
      { hp: 30_000_000, dps: 3667 },
    ],
  },
  wolf: {
    name: 'Sven Packmaster', types: ['animal'],
    // 0.28: HP и урон по вики hypixelskyblock.minecraft.wiki (раздел Alpha страницы Sven Packmaster, правка 06.12). Урон T3/T4: пост Hypixel от 01.12 повторяет значения от 18.11 (800 и 1200),
    // а история вики за 25.11 фиксирует их снижение до 600 и 800 (Alpha-патч, позже поста по смыслу правок), поэтому берём 600 и 800.
    // Maul растёт со стаками Bloodfrenzy, поэтому цифра ниже — нижняя оценка.
    tiers: [
      { hp: 10_000, dps: 200 },
      { hp: 500_000, dps: 400, trueDps: 10 },
      { hp: 2_500_000, dps: 600, trueDps: 50 },
      { hp: 10_000_000, dps: 800, trueDps: 200 },
      { hp: 60_000_000, dps: 1500, trueDps: 400 },
    ],
  },
  enderman: {
    name: 'Voidgloom Seraph', types: ['ender'],
    tiers: [
      { hp: 300_000, dps: 800, shieldHits: 15 },
      { hp: 12_000_000, dps: 2720, shieldHits: 30 },
      { hp: 50_000_000, dps: 7650, shieldHits: 60 },
      { hp: 210_000_000, dps: 11_000, shieldHits: 100 },
    ],
  },
  blaze: {
    name: 'Inferno Demonlord', types: ['infernal'],
    tiers: [
      // Сверено с вики Inferno_Demonlord 23.12.2026: hp = босс + демоны (Quazii и Typhoeus; на T1–T2 один раз,
      // на T3–T4 дважды — при 2/3 и 1/3 HP: 45M + 4 × 5M, 150M + 4 × 10M);
      // dps — удар демонов (2 500 / 8 000 / 12 000 / 25 000); trueDps — Immolate в последней фазе (33% HP босса):
      // по фазам 45/65/115, 65/130/190, 80/160/320, 385/575/955 в секунду (с 10.06.2026 числа, а не доля Health).
      { hp: 3_500_000, dps: 2500, trueDps: 115 },
      { hp: 13_500_000, dps: 8000, trueDps: 190, dagger: true },
      { hp: 65_000_000, dps: 12_000, trueDps: 320, dagger: true },
      { hp: 190_000_000, dps: 25_000, trueDps: 955, dagger: true },
    ],
  },
};

/** Две линейки кинжалов Blaze-слеера по ступеням и их Attunement (вики, страницы кинжалов): под щит босса нужен кинжал из каждой */
export const DAGGER_LINES = [
  { attune: ['Ashen', 'Auric'], ids: ['FIREDUST_DAGGER', 'BURSTFIRE_DAGGER', 'HEARTFIRE_DAGGER'] },
  { attune: ['Spirit', 'Crystal'], ids: ['MAWDUST_DAGGER', 'BURSTMAW_DAGGER', 'HEARTMAW_DAGGER'] },
];

/**
 * Требования тира кроме «пройди предыдущий»: уровень Combat и уровень этого слеера.
 * Факты справочника: catalog/data/progress-facts.json (requires → slayer_boss:<key>:<tier>, источник — вики Slayer).
 * @returns {{ combat: number, slayer: number }}
 */
export function tierNeeds(key, tier) {
  const f = PROGRESS_FACTS.requires.find(r => r.to === `slayer_boss:${key}:${tier}`);
  const lvl = re => Number((f?.needs || []).map(n => n.match(re)?.[1]).find(Boolean) || 0);
  return { combat: lvl(/^skill:combat:(\d+)$/), slayer: lvl(new RegExp(`^slayer:${key}:(\\d+)$`)) };
}

/** Цена квеста за тир (вики): у Blaze свои цены, у остальных общие */
export const QUEST_COST = {
  default: [2000, 7500, 20_000, 50_000, 100_000],
  blaze: [10_000, 25_000, 60_000, 150_000],
};
