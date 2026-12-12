// План «Что делать» на графе (слой 2). Сейчас: узлы, требования, этап игрока и доступность.
// Выбор шагов, раскрытие до действий, стили и блокировки добавляются следующими PR (см. docs/progress-engine.md).
export { REQUIRES, OPENS, MILESTONES, requirementOf, unverified, BASE, mergeGraph, setOverlay, setCatalog } from './graph.js';
export { validateGraph, validateOverlay } from './validate.js';
export { stateOf, needDone } from './state.js';
export { statusOf, opensOf } from './route.js';
export { planView, branchView, STYLES } from './view.js';
export { playerStage, combatStage } from './stage.js';
export * from './planner.js';
export { nodeInfo, describeNode, describeAll } from './describe.js';
export { goalTree, goalEdges, conditionsOf } from './tree.js';
export { isCondition, isGoal, roleOf } from './roles.js';
