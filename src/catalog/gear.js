// Лестницы снаряжения: какие вещи и сеты идут по ступеням брони/оружия/инструментов и что нужно для каждой (уровень скилла, слеера, HotM, этаж),
// и ступени Equipment (Necklace, Cloak, Belt, Gloves) по занятиям и ролям. Данные — data/gear-ladders.json и data/equipment-ladders.json
// (вики и NEU, сверено 23–28.11.2026). Здесь только чтение; порядок «что покупать дальше» решают advisor/ и guides/equipment.js.
import RAW from './data/gear-ladders.json' with { type: 'json' };
import EQUIP from './data/equipment-ladders.json' with { type: 'json' };
import { KUUDRA_TIERS } from './armor.js';

const raw = RAW;
// Лестница брони Kuudra: префиксы тиров берутся из armor.js (одна таблица Kuudra); в файле — подписи ступеней и порядок семейств
// (при равенстве частей и тира побеждает семейство раньше в списке — это решение, а не факт; набор семейств сверяет test/armor-facts.test.js)
export const GEAR_LADDERS = {
  ...raw,
  ladders: raw.ladders.map(l => {
    if (l.kind !== 'kuudra-armor') return l;
    const { tiers, ...head } = l;
    return { ...head, tiers: tiers.map((t, i) => ({ prefix: KUUDRA_TIERS[i].prefix, ...t })) };
  }),
};

/**
 * Вещи, по которым тир лестницы считается полученным: ids (их и советуем) и altIds — старые вещи того же уровня,
 * которых в игре больше не получить (у карточки noSource legacy). Есть у игрока — тир засчитан, но советом они не идут.
 */
export const tierOwnIds = t => [...(t.ids || []), ...(t.altIds || [])];

/** Ступени Equipment по занятиям: { mining: { reforge, enchant?, slots | roles, … } } — без заголовков и пояснений (они в guides/equipment.js) */
export const EQUIPMENT_LADDERS = EQUIP;
