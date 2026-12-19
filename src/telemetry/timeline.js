'use strict';
const { waveEndHp } = require('./wave-report');
// Read-only public projection of local simulator reports. Never expose raw files.
const fs = require('fs/promises');
const path = require('path');
const {project,combine} = require('./campaign');
const CLASSES = ['knight', 'ranger', 'mage'];
const STAGES = ['baseline', 'validation', 'realtime-validation'];
const pick = (o, keys) => Object.fromEntries(keys.filter(k => o && o[k] !== undefined).map(k => [k, o[k]]));
async function readJson(file) {
  try { return JSON.parse(await fs.readFile(file, 'utf8')); }
  catch (e) { if (e.code === 'ENOENT') return null; throw e; }
}
function createTimelineReader(directory, { cacheMs = 2000, campaignFile, comparisonFile } = {}) {
  const root = path.resolve(directory); let cached, expiry = 0, pending;
  async function build() {
    const stages = {};
    for (const stage of STAGES) {
      const base = path.join(root, stage), manifest = await readJson(path.join(base, 'manifest.json')), jobs = [];
      for (const j of (Array.isArray(manifest?.jobs) ? manifest.jobs.slice(0, 150) : [])) {
        if (!CLASSES.includes(j.cls) || !new RegExp('^' + j.cls + '-seed[0-9]+\\.json$').test(j.file)) continue;
        const row = pick(j, ['cls', 'seed', 'status', 'wave', 'stopReason']);
        if (['complete', 'incomplete'].includes(j.status)) {
          const raw = await readJson(path.join(base, j.file));
          if (raw) {
            Object.assign(row, pick(raw, ['policy', 'clockMode', 'stopReason', 'hp', 'kills', 'elitesKilled', 'elapsedSeconds']));
            row.errorCount = Array.isArray(raw.errors) ? raw.errors.length : 0;
            row.sourceHash = String(raw.sourceHash || '').slice(0, 12); row.wave = raw.wave;
            const waves = Array.isArray(raw.waves) ? raw.waves.slice(0, 1000) : [], until = raw.options?.until === 'death' ? Infinity : Number(raw.options?.until || 50);
            const telemetry = new Map((raw.telemetry || []).flatMap(session => session.waves || []).map(w => [w.n, w]));
            row.lastCleared = Math.max(0, ...waves.filter(w => w.cleared).map(w => w.wave));
            let cumulative = 0;
            row.points = waves.filter(w => w.wave <= until).map(w => {
              cumulative += Number(w.seconds) || 0;
              return { ...pick(w, ['wave', 'seconds', 'startHp', 'cleared', 'dead']), endHp: waveEndHp(w, telemetry.get(w.wave)), cumulative: Math.round(cumulative * 100) / 100 };
            });
            row.gameSeconds = Math.round(cumulative * 100) / 100;
            // Old probes could poll during the next intro, after healing and a boon.
            if (raw.stopReason === 'target' && Number.isFinite(until)) {
              row.wave = row.lastCleared = until;
              const final = row.points.find(point => point.wave === until);
              if (final) {
                final.cleared = true;
                if (Number.isFinite(final.endHp)) row.hp = final.endHp;
              }
            }
          }
        } else if (j.status === 'running') {
          const file = path.join(base, j.file.replace(/\.json$/, '.live.json'));
          // Writers may replace the file between these reads; mtime remains a conservative freshness hint.
          try {
            const live = await readJson(file);
            if (live) { row.live = pick(live, ['wave', 'phase', 'hp', 'kills', 'gameSeconds', 'wallSeconds']); row.liveUpdatedAt = (await fs.stat(file)).mtime.toISOString(); }
          } catch (e) { if (e.code !== 'ENOENT' && !(e instanceof SyntaxError)) throw e; }
        }
        jobs.push(row);
      }
      stages[stage] = { status: manifest?.status || 'pending', clock: manifest?.options?.clock || (stage === 'realtime-validation' ? 'real' : 'virtual'), jobs };
    }
    const rawModel = await readJson(path.join(root, 'model/model.json')); let model = null;
    if (rawModel) {
      const models = {}, wholeSeedValidation = {};
      for (const cls of CLASSES) {
        if (rawModel.models?.[cls]) models[cls] = pick(rawModel.models[cls], ['runs', 'observedWaveRange', 'observedCompletionRate']);
        if (rawModel.wholeSeedValidation?.[cls]) wholeSeedValidation[cls] = pick(rawModel.wholeSeedValidation[cls], ['heldOutSeed', 'trainRuns', 'testRuns', 'timeMedianAPE', 'damageRateMAE', 'testedWaves', 'trainWaveRange', 'heldOutOutsideTrainRange']);
      }
      model = { sourceHash: String(rawModel.sourceHash || '').slice(0, 12), clockMode: rawModel.clockMode, models, wholeSeedValidation };
    }
    const scan = [];
    try {
      const lines = (await fs.readFile(path.join(root, 'model/scan.csv'), 'utf8')).trim().split(/\r?\n/), keys = lines.shift().split(',');
      const numeric = ['enemyHp', 'enemyDamage', 'playerDamage', 'timeRatioMedian', 'hpMarginChangeMedian', 'negativeConditionalMargins', 'observedEntries'];
      for (const line of lines.slice(0, 1000)) {
        const cells = line.split(','), values = Object.fromEntries(keys.map((k, i) => [k, cells[i]]));
        if (CLASSES.includes(values.class) && numeric.every(k => values[k] !== undefined && Number.isFinite(Number(values[k])))) scan.push({ class: values.class, ...Object.fromEntries(numeric.map(k => [k, Number(values[k])])) });
      }
    } catch (e) { if (e.code !== 'ENOENT') throw e; }
    const rawValidation = await readJson(path.join(root, 'validation/validation.json')); let validation = null;
    if (rawValidation) {
      validation = { candidate: 'enemy damage x0.95 (test response only)', classes: {} };
      for (const cls of CLASSES) if (rawValidation.classes?.[cls]) validation.classes[cls] = pick(rawValidation.classes[cls], ['baselineEndWave', 'baselineStop', 'candidateEndWave', 'candidateStop', 'commonClearedWaves', 'damageRateMedianRatio', 'localSensitivityDamageRateMAE']);
    }
    const base=campaignFile?project(await readJson(campaignFile)):null;
    const campaign=comparisonFile?combine(base,project(await readJson(comparisonFile))):base;
    return { schemaVersion: 1, campaign, dataSource: 'backend-files', generatedAt: new Date().toISOString(), batch: '2026-11-21 / 三职业 × 5 个种子 / 目标 50 波', rules: { from: 15, enrageSeconds: 90, enrageDamage: 1.2, bossWaveMobs: true }, stages, model, scan, validation };
  }
  return async () => {
    if (cached && Date.now() < expiry) return cached;
    if (!pending) pending = build().then(value => { cached = value; expiry = Date.now() + cacheMs; return value; }).finally(() => { pending = null; });
    return pending;
  };
}
module.exports = { createTimelineReader };
