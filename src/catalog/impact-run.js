// Отдельный процесс (сайт не ждёт): пересчитать контрольные профили на одном справочнике (catalog/impact.js).
//   node impact-run.js --catalog <next.json.gz> --out <итог.json> --now <мс> [--neu <neu-repo.zip>] [--prices <prices.json>]
//   + сравнение с прошлой сборкой: --prev <prev.json.gz> --before <итог прошлой.json> --report <отчёт.json>
// Обе версии считаются на одних входных данных: те же профили (control-profiles.js), тот же снимок цен (--prices),
// тот же архив NEU (--neu) и те же часы (--now). Сеть не нужна.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { config } from '../config.js';

const arg = k => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : null; };
const catFile = arg('catalog'), outFile = arg('out');
if (!catFile || !outFile) { console.error('нужны --catalog и --out'); process.exit(2); }
// одни часы для обеих версий: расчёты зависят от даты (мэр, события, «сегодня»)
const NOW = Number(arg('now')) || 0;
if (NOW) {
  const RealDate = Date;
  globalThis.Date = class extends RealDate {
    constructor(...a) { super(...(a.length ? a : [NOW])); }
    static now() { return NOW; }
  };
}
const t0 = performance.now();
const readGz = f => JSON.parse(zlib.gunzipSync(fs.readFileSync(f)).toString('utf8'));
const { neu, loadNeuZip, itemName } = await import('../neu.js');
loadNeuZip(arg('neu') || path.join(config.dataDir, 'neu-repo.zip'));
const { prices, priceOf, buyPriceOf } = await import('../prices.js');
if (arg('prices')) {
  const p = JSON.parse(fs.readFileSync(arg('prices'), 'utf8'));
  for (const [id, v] of p.bazaar || []) prices.bazaar.set(id, v);
  for (const [id, v] of p.bin || []) prices.bin.set(id, v);
  prices.bazaarAt = prices.binAt = p.at || NOW || 1;
}
const cat = readGz(catFile);
const plan = await import('../plan/index.js');
const { setMoneyCatalog, moneyMethods } = await import('../analysis/money.js');
const { analyzeAccessories, analyzeGear } = await import('../parse/gear.js');
const { advise } = await import('../analysis/roadmap.js');
const { makeCtx } = await import('../advisor/lib/util.js');
const { armorLoadouts } = await import('../advisor/lib/loadouts.js');
const { buildGuides } = await import('../guides/index.js');
const { greenhousePage } = await import('../greenhouse/index.js');
const { CONTROL_PROFILES } = await import('./control-profiles.js');
const { profileOutputs, impactReport } = await import('./impact.js');
plan.setCatalog(cat);
setMoneyCatalog(() => cat);
const x = {
  cat, analyzeAccessories, analyzeGear, moneyMethods, advise, makeCtx, armorLoadouts, planView: plan.planView, buildGuides, greenhousePage,
  price: id => buyPriceOf(id) || priceOf(id) || 0,
  guideDeps: { catalog: cat, priceOf, itemName, constants: neu.constants, items: neu.items },
};
const profiles = {}, errors = {};
for (const p of CONTROL_PROFILES) {
  try { profiles[p.id] = profileOutputs(p.member(), x); } catch (e) { errors[p.id] = String(e?.message || e); }
}
const core = JSON.parse(fs.readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).version;
const result = { version: cat.version, core, now: NOW || null, neuAt: neu.fetchedAt || null, ms: Math.round(performance.now() - t0), profiles, errors };
fs.writeFileSync(outFile, JSON.stringify(result));
if (arg('report') && arg('before') && arg('prev')) {
  const before = JSON.parse(fs.readFileSync(arg('before'), 'utf8'));
  const rep = impactReport(before.profiles, profiles, CONTROL_PROFILES, { prev: readGz(arg('prev')), next: cat });
  // входные данные двух прогонов: обязаны совпасть (одни часы, NEU и код расчётов); иначе сравнение нечестное — так и пишем
  const same = before.core === core && before.now === result.now && before.neuAt === result.neuAt;
  const errs = { ...Object.fromEntries(Object.entries(before.errors || {}).map(([k, v]) => [k, `на прошлой сборке: ${v}`])), ...errors };
  fs.writeFileSync(arg('report'), JSON.stringify({ from: before.version, to: cat.version, core, now: NOW || null, sameInputs: same, ms: Math.round(performance.now() - t0), errors: errs, ...rep }));
}
