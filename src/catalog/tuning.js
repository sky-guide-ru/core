// Stats Tuning у Maxwell: сколько стата даёт очко, откуда берутся очки, цена шаблонов.
// Числа — data/feature-facts.json → tuning (вики Maxwell и changelog 0.27.3, ссылки там же); здесь только чтение.
import F from './data/feature-facts.json' with { type: 'json' };

/** Прибавка за одно очко: { health: 5, defense: 1, walk_speed: 1.5, strength: 1, critical_damage: 1, critical_chance: 0.2, attack_speed: 0.3, intelligence: 2 } (ключи — как в API) */
export const TUNING_PER_POINT = Object.freeze({ ...F.tuning.perPoint });
/** 1 очко за столько Accessory Power */
export const TUNING_AP_PER_POINT = F.tuning.apPerPoint;
/** Очков за каждый аксессуар с Accessory Enrichment */
export const TUNING_PER_ENRICHMENT = F.tuning.perEnrichment;
/** Шаблоны Tuning: { free: бесплатных, bits: цена каждого следующего } */
export const TUNING_TEMPLATES = Object.freeze({ ...F.tuning.templates });
