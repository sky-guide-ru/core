// Питомцы под занятия игрока: советы, карта прогресса и «Путь» берут их из лестниц гайдов (guides/pets.js), поэтому везде назван один и тот же
// питомец одной редкости. Своей таблицы питомцев у советов нет.
import { petLadder, nextPet } from '../../guides/pets.js';
import { tx } from '../../../i18n/msg.js';
import { profileMode } from '../../lib/profile-mode.js';
import { placeClosed } from '../../catalog/modes.js';
import { getCatalog } from '../../plan/catalog-link.js';
import { petId } from '../../plan/pets.js';
import { feasibility } from '../../plan/feasible.js';
import { playerStage } from '../../plan/stage.js';
import { statusOf } from '../../plan/route.js';
import { SLAYER_BOSSES, slayerRole } from '../../calc/slayer-bosses.js';
import { weaponRoute, combatRoles } from './rules/gear.js';
import { LAVA_RODS } from '../../guides/trophy-data.js';
import { ownsItem } from './util.js';

/** Ловит ли игрок Trophy Fish: они только в лаве, поэтому нужна лавовая удочка (или уже есть улов). Без неё Slug и Spinosaurus ничего не дают */
const trophyFisher = (m, owned) => Object.keys(LAVA_RODS).some(id => ownsItem(owned || {}, id)) || (m.fishing?.trophyFish?.total_caught || m.crimson?.trophyFish?.total_caught || 0) > 0;

/**
 * Лестницы, которые касаются игрока: скиллы, Crimson Isle, Trophy Fish (кто их ловит), начатые слееры (под тот урон, который босс принимает), класс
 * Dungeons (без класса — только общие питомцы, кто там не был — никакие) и роли гайда Combat.
 * @param {{ market?: boolean }} [opts] market: false — игрок не покупает (режим без рынка или стиль «фармить»)
 * @returns {(ReturnType<typeof petLadder> & { key: string, boss?: string })[]}
 */
export function playerPets(ctx, { market = ctx.market !== false } = {}) {
  const m = ctx.m || ctx.member || ctx, price = typeof ctx.price === 'function' ? ctx.price : () => 0;
  const src = { m, price, catalog: getCatalog(), adv: { mode: profileMode(m.gameMode), market, liquid: Number(ctx.liquid) || 0 } };
  const cls = String(m.dungeons?.selectedClass || '').toLowerCase() || 'none', roles = combatRoles(ctx);
  const started = Object.entries(m.slayers || {}).filter(([, s]) => s?.level >= 1).map(([boss]) => ({ boss, cls: slayerRole(boss, roles.at(-1)) })).filter(o => o.cls);
  const mine = [...['mining', 'farming', 'foraging', 'fishing', ...(trophyFisher(m, ctx.owned) ? ['trophy'] : []), 'crimson'].map(key => [key]), ...started.map(o => ['slayers', o]),
    ...(weaponRoute(ctx) ? [['dungeons', { cls }]] : []), ...roles.map(role => ['combat', { cls: role }])];
  const closed = place => placeClosed(place, m.gameMode) || !statusOf(ctx, place).done;
  return mine.map(([key, opts]) => ({ key, boss: opts?.boss, ...petLadder(src, key, { ...opts, closed }) }));
}

/** Строки лестниц без повторов: один питомец на несколько занятий — одна строка, uses — для чего он */
function withUses(ladders, list) {
  // общий питомец не для всех начатых боссов — называем, для каких: магу Tyrannosaurus нужен только там, где магия не действует
  const bosses = ladders.filter(L => L.boss).length;
  const uses = same => {
    const forBoss = same.filter(({ L, r }) => L.boss && !r.boss).map(({ L }) => SLAYER_BOSSES[L.boss].name);
    return [...new Set(same.map(({ L, r }) => (L.key === 'dungeons' ? tx`Dungeons (${r.use})` : L.boss && !r.boss && forBoss.length < bosses ? tx`${r.use} (${forBoss.join(', ')})` : r.use)))];
  };
  return [...Map.groupBy(list, ({ r }) => petId(r.type, r.tier)).values()].map(same => ({ ...same[0].r, uses: uses(same) }));
}

/** Следующий питомец каждого занятия из тех, что игроку сейчас по силам (can) — так же выбирают гайды (guides/pets.js nextPet) */
export const nextPets = (ladders, can) => withUses(ladders, ladders.map(L => ({ L, r: nextPet(L, can) })).filter(x => x.r));

/** Занятия, до которых игрок дорос: остальным отдельный питомец пока ни к чему */
function busyWith(m) {
  const sk = k => m.skills?.[k]?.level || 0;
  return {
    combat: true, dungeons: (m.dungeons?.catacombs?.level || 0) >= 15, slayers: Object.values(m.slayers || {}).some(s => s.level >= 4), crimson: !!m.crimson?.faction,
    farming: sk('farming') >= 30, mining: sk('mining') >= 30, fishing: sk('fishing') >= 20, foraging: sk('foraging') < 50,
  };
}

/**
 * Ключевые питомцы игрока.
 * @returns {{ missing: object[], main: object[] }} missing — следующий питомец каждого занятия, который игроку по силам (как в «Пути»; uses — для
 *   чего), main — свои, которых никто из своих не заменяет
 */
export function keyPets(ctx) {
  const busy = busyWith(ctx.m), ladders = playerPets(ctx).filter(L => busy[L.key]);
  const fo = { market: ctx.market !== false, style: 'auto', price: ctx.price, liquid: Number(ctx.liquid) || 0, stage: playerStage(ctx.m) };
  const able = r => { const id = petId(r.type, r.tier); return statusOf(ctx, id).ready && feasibility(ctx, id, fo).ok; };
  return {
    missing: nextPets(ladders, able),
    main: withUses(ladders, ladders.flatMap(L => L.rows.filter(r => r.main && !r.maxed && !r.event).map(r => ({ L, r })))),
  };
}
