// Паритет со старым движком: каждый id шага из `advisor/lib/rules/*` обязан иметь судьбу в новом плане.
//   graph     — переезжает в узлы и рёбра `plan/graph.js`;
//   evaluator — остаётся расчётом (оценщик), граф лишь вызывает его и ставит в нужную ветку;
//   kind 'later' (мелочи без рёбер `opens`) — идут в «Потом».
// status: 'pending' — ещё не перенесено (старый движок отвечает за шаг), 'done' — перенесено и покрыто тестом.
// Тест `plan-parity` следит, чтобы число 'pending' только падало; в последнем PR перехода оно равно 0 и старый движок удаляется.
export const PARITY = [
  // боевая ветка: граф
  { re: /^dungeon-(cata|master|master-prep|classes)$/, kind: 'graph', to: 'floor:*, catacombs:*; capability masterReadiness', status: 'pending' },
  { re: /^slayer-(blaze|vampire)$|^slayer-/, kind: 'graph', to: 'slayer_boss:*; capability slayerPlan', status: 'pending' },
  { re: /^kuudra$|^crimson-(rep|faction|dojo)$|^rift$/, kind: 'graph', to: 'kuudra:*, rep:*, island:crimson', status: 'pending' },
  { re: /^gear-(x|starter|dungeon|ender|zombie|blaze|kuudra|mining|farming|fishing)/, kind: 'graph', to: 'ms:* по лестницам ladders.json', status: 'pending' },
  { re: /^skill-/, kind: 'graph', to: 'skill:*:N, рубежи skillTarget', status: 'pending' },
  { re: /^(hotm|hotf)$|^hotm-powder$/, kind: 'graph', to: 'hotm:*, hotf:*; сборки Powder — оценщик', status: 'pending' },
  // расчёты, которые граф вызывает
  { re: /^mp-/, kind: 'evaluator', to: 'оптимизатор Magical Power (analyzeAccessories)', status: 'pending' },
  { re: /^gear-(gems|upgrades|equipment|equipment-wear)$/, kind: 'evaluator', to: 'gems, item-upgrades, equipment', status: 'pending' },
  { re: /^pets-/, kind: 'evaluator', to: 'оценщик питомцев, Pet Score', status: 'pending' },
  { re: /^money-/, kind: 'evaluator', to: 'moneyMethods («Заработок»)', status: 'pending' },
  { re: /^chocolate-next$|^bingo-goals$/, kind: 'evaluator', to: 'chocolate, bingo', status: 'pending' },
  // мелочи: «Потом», пока не доказана связь `opens`
  { re: /^(museum-|fairy-|rift-souls$|cookie$|garden-|collections-near$|minions-slots$)/, kind: 'later', to: 'ветка «мелочи» без opens', status: 'pending' },
];

/** Судьба старого id шага или null */
export const parityOf = id => PARITY.find(p => p.re.test(id)) || null;
