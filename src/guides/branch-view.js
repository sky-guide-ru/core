// Общие блоки «шаблона гайда v1» для веток-скиллов на данных справочника: что открывают уровни ветки и путь по этапам.
// Вещи, требования и этапы — из справочника (catalog); своё — уровень игрока и его вещи.
import { tx } from '../../i18n/msg.js';
import { stagesView, hereByLevel } from './catalog-kit.js';
import { unlockItems, notable, nm } from './farming-view.js';

/** Что открывают уровни ветки: вещи справочника с требованием «node:N» (skill:mining, skill:fishing, hotm) */
export function unlockLevelsView(ctx, { node, label, level = 0, guest = false, show = 6 }) {
  const cat = ctx.catalog;
  const un = unlockItems(cat, node);
  const levels = Object.keys(un).map(Number).filter(L => L > 0).sort((a, b) => a - b);
  if (!levels.length) return null;
  return {
    type: 'tiles', size: 'sm', show,
    items: levels.map(L => {
      const ids = notable(cat, un[L]);
      const ok = !guest && level >= L;
      return {
        key: `l${L}`, name: `${label} ${L}`,
        ...(guest ? {} : { chip: ok ? { text: tx`открыто`, tone: 'good' } : { text: tx`ещё ${L - level} ур.`, tone: 'muted' }, state: ok ? 'done' : undefined }),
        list: [tx`${ids.slice(0, 4).map(id => nm(ctx, id)).join(', ')}${un[L].length > 4 ? tx` и ещё ${un[L].length - 4}` : ''}`],
        items: ids,
      };
    }),
  };
}

/** «Путь по этапам» ветки: вещи справочника с меткой ветки, ✓ на своих и «ты здесь» по уровню */
export function branchStagesView(ctx, { branch, level = null, steps = [9, 19, 29, 44], hereLabel = '', kinds = ['tool', 'armor', 'equipment', 'accessory', 'pet'], skip = null }) {
  const cat = ctx.catalog;
  if (!cat?.items) return null;
  const ids = Object.values(cat.items).filter(c => (c.labels?.branch || []).includes(branch) && c.rarity !== 'UNOBTAINABLE' && !(skip && skip(c))).map(c => c.id);
  return stagesView(ctx, ids, { here: level == null ? null : hereByLevel(level, steps), hereLabel, kinds });
}
