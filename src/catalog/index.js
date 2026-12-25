// Единый справочник предметов Sky Guide: сборка, отчёт о покрытии, живые цены. Описание схемы — docs/catalog.md.
export { buildCatalog, SCHEMA } from './build.js';
export { sourcesFor, OWN_SOURCES } from './modes.js';
export { coverage, FIELDS } from './coverage.js';
export { validateFacts, applyFacts, patchEdges, edgeKey, edgeFingerprint } from './facts.js';
export { priceCard } from './price.js';
export { createResolver } from './ids.js';
export { applyLabels, labelsReport, nodeLabel, rolesFromStats, STAGES, BRANCHES, ROLES, GAME_STAGE } from './labels.js';
export { watchDiff, watchGuard, holdUnreviewed, changeId, fingerprint, decisionOf, WATCH_FIELDS, ITEM, GUARD } from './watch.js';
export { annotate, classify, diffValue, textDiff, summarize, canonical, movedOps, groupKey, CATEGORIES, FIELD_LABEL, SERVICE_LINE } from './watch-diff.js';
export { listDisputes, applyDisputeDecisions, validateDecision, disputeKey, healthReport, healthItems, findItems, notApplicable, HEALTH } from './disputes.js';
