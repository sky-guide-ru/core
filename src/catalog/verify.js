// Сверка чисел справочника с вики привязана к самим значениям: у записи хранится хеш проверенных данных,
// и если вики (или выгрузка) поменяла число, старая отметка «сверено» у этой записи не действует.
import crypto from 'node:crypto';

/** Ключ записи сундука в data/verification.json */
export const chestRowKey = s => `${s.output}|${s.where}`;
/** Хеш значений записи: сундук, цена, шанс без бонусов, шанс с максимальными бонусами */
export function chestRowHash(s) {
  const rows = (s.chests || []).map(c => [c.chest, c.coins ?? null, c.chance ?? null, c.chanceMax ?? null]).sort((a, b) => String(a[0]).localeCompare(String(b[0])));
  return crypto.createHash('sha1').update(JSON.stringify(rows)).digest('hex').slice(0, 12);
}
/** Дата сверки записи: только если проверялись именно эти значения */
export function verifiedAtFor(V, s) {
  return V?.rows?.[chestRowKey(s)] === chestRowHash(s) ? V.verifiedAt || null : null;
}
