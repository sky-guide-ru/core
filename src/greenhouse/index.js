// Раздел «Greenhouse»: данные мутаций, проверка и подбор посадки, прибыль
export { greenhouseData, plantingList, CONDITION, FIRE } from './data.js';
export { checkGrid, planGrid, planOne, prune, spots, SIZE } from './grid.js';
export { profitRows, layoutProfit, plantsOf, sideEffects, growthCycleHours, VINE, VINE_CHANCE } from './profit.js';
export { greenhousePage, greenhousePersonal, greenhouseList, greenhouseProfit, greenhouseCheck, greenhousePlan, greenhouseLayoutProfit, START_CELLS } from './view.js';
export { getGreenhouseState, setGreenhouseState, cleanGreenhouseState } from './state.js';
export { greenhouseStages } from './stages.js';
export { verifyLayout } from './verify.js';
export { simulate, simulateMany } from './sim.js';
