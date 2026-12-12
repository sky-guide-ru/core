// План «Что делать» на графе (слой 2). Сейчас: узлы, требования, этап игрока и доступность.
// Выбор шагов, раскрытие до действий, стили и блокировки добавляются следующими PR (см. docs/progress-engine.md).
export { REQUIRES, OPENS, MILESTONES, requirementOf, unverified } from './graph.js';
export { stateOf, needDone } from './state.js';
export { statusOf, opensOf } from './route.js';
export { playerStage, combatStage } from './stage.js';
export * from './planner.js';
