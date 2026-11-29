// Фон шапки «Обзора» у игрока. data/hero-bg.json: { byUuid: { uuid: { preset, presetAt, custom?, customAt? } } }
// Правило владельца сайта:
// - фон из готовых (preset) сохраняется в профиле и виден всем, кто открывает этого игрока;
// - свою картинку (custom) видит только сам игрок, остальные — последний выбранный им фон с сайта (или остров по умолчанию).
// Пишет только вошедший владелец ника; гость выбирает фон у себя в браузере (web/src/heroBg.js). Без модерации.
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';

/** Готовые фоны: id → подпись. Рисунки — в web (components/HeroScene.jsx, классы hs-p-<id>). */
export const HERO_PRESETS = [
  { id: 'night', name: 'Ночь' },
  { id: 'dawn', name: 'Рассвет' },
  { id: 'day', name: 'День' },
  { id: 'winter', name: 'Зима' },
  { id: 'crimson', name: 'Crimson Isle' },
  { id: 'end', name: 'The End' },
];
export const DEFAULT_PRESET = 'night';
const IDS = new Set(HERO_PRESETS.map(p => p.id));
// Своя картинка уже сжата на стороне сайта (до 1600 px по ширине, WebP/JPEG): 700 КБ хватает с запасом
export const MAX_CUSTOM = 700_000;
const DATA_URL = /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$/;
const UUID = /^[0-9a-f]{32}$/;

const FILE = () => path.join(config.dataDir, 'hero-bg.json');
let cache = null;
function load() {
  if (cache) return cache;
  try { cache = JSON.parse(fs.readFileSync(FILE(), 'utf8')) || {}; } catch { cache = {}; }
  if (!cache.byUuid) cache = { byUuid: {} };
  return cache;
}
function save() {
  try { fs.mkdirSync(config.dataDir, { recursive: true }); fs.writeFileSync(FILE(), JSON.stringify(cache)); } catch { /* останется в памяти до перезапуска */ }
}
export function _resetHeroBg() { cache = null; }

export const validPreset = id => IDS.has(id);
/** Проверка своей картинки: data-URL картинки не больше MAX_CUSTOM. Возвращает текст ошибки или ''. */
export function customError(data) {
  if (typeof data !== 'string' || !DATA_URL.test(data)) return 'Нужна картинка WebP, JPEG или PNG';
  if (data.length > MAX_CUSTOM) return 'Картинка слишком большая';
  return '';
}

/**
 * Фон игрока глазами смотрящего. self — смотрит сам игрок (вошёл под своим ником): тогда видна и своя картинка.
 * @returns {{ preset: string, custom: string|null }}
 */
export function getHeroBg(uuid, { self = false } = {}) {
  const r = (uuid && load().byUuid[String(uuid).replace(/-/g, '')]) || {};
  return { preset: validPreset(r.preset) ? r.preset : DEFAULT_PRESET, custom: self && r.custom ? r.custom : null };
}

/**
 * Поменять фон. { preset } — готовый фон (виден всем); { custom: dataURL } — своя картинка; { custom: null } — убрать свою.
 * Бросает Error с понятным текстом при неверных данных.
 */
export function setHeroBg(uuid, { preset, custom } = {}, now = Date.now()) {
  const id = String(uuid || '').replace(/-/g, '');
  if (!UUID.test(id)) throw new Error('Нет игрока');
  const d = load();
  const r = { ...(d.byUuid[id] || {}) };
  if (preset !== undefined) {
    if (!validPreset(preset)) throw new Error('Такого фона нет');
    r.preset = preset; r.presetAt = now;
  }
  if (custom !== undefined) {
    if (custom === null) { delete r.custom; delete r.customAt; } else {
      const err = customError(custom);
      if (err) throw new Error(err);
      r.custom = custom; r.customAt = now;
    }
  }
  if (!r.custom && (!r.preset || r.preset === DEFAULT_PRESET)) delete d.byUuid[id]; else d.byUuid[id] = r;
  save();
  return getHeroBg(id, { self: true });
}
