// Контрольные профили для проверки «что изменит новая сборка справочника» (impact.js): закреплённые, обезличенные, разных этапов.
// Ников, uuid и названий профилей нет. Профили не меняются от сборки к сборке: разница расчётов до/после — только от справочника.
// early — синтетический новичок (test/fixtures/newbie.js); late — профиль позднего игрока по снимку 22.11.2026 без имени (test/fixtures/ownercat.js);
// mid — синтетическая середина игры; ironman — тот же поздний профиль в режиме Ironman (без рынка: другие расчёты Заработка и плана);
// stranded — середина игры в режиме Stranded (свой остров, без рынка и Dark Auction); bingo — новичок в профиле Bingo (без рынка и Dark Auction).
import { newbieMember } from '../../test/fixtures/newbie.js';
import { ownercatMember } from '../../test/fixtures/ownercat.js';
import { profileMode } from '../lib/profile-mode.js';
import { PET_TIERS } from '../nbt.js';

const INV = { inventory: [], armor: [], equipment: [], wardrobe: [], wardrobeSets: [], equipmentSets: [], wardrobeEquipment: [], loadouts: [], backpackItems: [], enderChest: [], vault: [], talismans: [], quiver: [], potions: [], fishingBag: [], sacksBag: [], toolkit: [], sacks: {}, rift: [], apiDisabled: false };
// питомец — с id «TYPE;редкость», как у живого профиля (parse/profile.js): по нему «Как получить» и план находят своего питомца
const petId = p => (p.id ? p : { ...p, id: `${p.type};${PET_TIERS.indexOf(p.tier)}` });
const anon = m => ({ ...m, mode: profileMode(m.gameMode), uuid: '00000000000000000000000000000000', profileId: '00000000000000000000000000000000', profileName: 'Control', coopMembers: 1, inv: { ...INV, ...(m.inv || {}) }, ...(Array.isArray(m.pets) ? { pets: m.pets.map(petId) } : {}) });
const lvl = (level, maxLevel) => ({ level, maxLevel, xp: 0, xpCurrent: 0, xpForNext: level >= maxLevel ? 0 : 100_000, progress: level >= maxLevel ? 1 : 0.3, apiMissing: false });

/** Середина игры (синтетика): скиллы ~25, Catacombs 15, Slayer 3–5, ~20 млн монет, HOTM 5, Garden 6 участков */
function midMember() {
  const m = newbieMember();
  const skills = Object.fromEntries(Object.entries(m.skills).map(([k, s]) => [k, { ...s, ...lvl({ farming: 30, mining: 28, combat: 26, foraging: 22, fishing: 20, enchanting: 28, alchemy: 22, carpentry: 18, runecrafting: 10, taming: 24, social: 6, hunting: 10 }[k] ?? s.level, s.maxLevel) }]));
  const sl = (s, level) => ({ ...s, level, kills: { 1: 5, 2: 10, 3: level >= 3 ? 30 : 0, 4: level >= 5 ? 20 : 0 } });
  return {
    ...m, sbLevel: 120, purse: 2_000_000, personalBank: 18_000_000, cookie: true,
    fairySouls: { collected: 180, exchanges: 36, unspent: 0 },
    skills, skillAverage: 24.3,
    slayers: { zombie: sl(m.slayers.zombie, 5), spider: sl(m.slayers.spider, 4), wolf: sl(m.slayers.wolf, 3), enderman: sl(m.slayers.enderman, 0), blaze: sl(m.slayers.blaze, 0) },
    dungeons: { ...m.dungeons, catacombs: lvl(15, 50), selectedClass: 'mage', classAverage: 12, floors: { 0: 5, 1: 10, 2: 10, 3: 15, 4: 10, 5: 3 } },
    mining: { ...m.mining, hotm: lvl(5, 10), powder: { mithril: 400_000, gemstone: 150_000 } },
    magicalPower: 420,
    pets: [{ type: 'ENDERMAN', tier: 'EPIC', exp: 5_000_000, active: true, level: 70, maxLevel: 100 }, { type: 'ELEPHANT', tier: 'EPIC', exp: 3_000_000, active: false, level: 62, maxLevel: 100 }],
    minions: Array.from({ length: 220 }, (_, i) => `FILLER${Math.floor(i / 11)}_${(i % 11) + 1}`),
    garden: { unlockedPlots: 6, copper: 5_000, cropUpgrades: { WHEAT: 3, CARROT: 2 } },
  };
}

/** Список контрольных профилей: id, подпись для панели, этап, профиль */
export const CONTROL_PROFILES = [
  { id: 'early', label: 'Новичок', member: () => anon(newbieMember()) },
  { id: 'mid', label: 'Середина игры', member: () => anon(midMember()) },
  { id: 'late', label: 'Поздняя игра', member: () => anon(ownercatMember()) },
  { id: 'ironman', label: 'Поздняя игра, Ironman', member: () => anon({ ...ownercatMember(), gameMode: 'ironman' }) },
  { id: 'stranded', label: 'Середина игры, Stranded', member: () => anon({ ...midMember(), gameMode: 'island' }) },
  { id: 'bingo', label: 'Новичок, Bingo', member: () => anon({ ...newbieMember(), gameMode: 'bingo' }) },
];
