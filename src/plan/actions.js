// Действия графа (grind/kill/run/collect/craft/buy/quest) ссылаются на инструкции «как это делать» из guides/howto.js.
// Пока действий в графе нет (появятся в следующем куске PR 2); проверка валидатора уже работает.
import { HOWTO } from '../guides/howto.js';

export const HOWTO_ACTIONS = new Set(Object.keys(HOWTO));
