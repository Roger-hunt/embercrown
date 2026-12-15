'use strict';
const assert = require('assert/strict');
const { reconcileWaveEndHp } = require('../src/telemetry/wave-report');
const { captureWaveEnds } = require('./tools/wave-report');

const waves = [{ wave: 1, endHp: 254 }, { wave: 2, endHp: 75 }, { wave: 3, endHp: 48 }, { wave: 4, endHp: 61 }];
const result = reconcileWaveEndHp(waves, [
  { n: 1, hpEnd: 100 }, { n: 2, hpEnd: null }, { n: 3, hpEnd: 0 }, { n: 4, hpEnd: 'bad' },
]);
assert.deepEqual(result.map(w => w.endHp), [100, 75, 0, 61]);

// Reproduce the 60-wave retention boundary without running a 100-wave game.
const record = new Function('window', 'tp', 'c', captureWaveEnds('tp.waves.push(c);'));
const browser = {}, tp = { waves: [] };
const longRun = Array.from({length: 100}, (_, i) => ({ wave: i + 1, endHp: 215 }));
for (const { wave } of longRun) record(browser, tp, { n: wave, hpEnd: 200 - wave });
tp.waves = tp.waves.slice(-60);
assert.equal(tp.waves[0].n, 41);
reconcileWaveEndHp(longRun, browser.__waveEnds);
assert(longRun.every(w => w.endHp === 200 - w.wave));
assert.throws(() => captureWaveEnds(''), /Missing wave telemetry/);
console.log('PASS wave reports use clear-time HP across 100 waves and preserve fallback values');

// Simulate the faster policy timer running several times before the browser polls.
const vm = require('node:vm');
const game = { wave: 2, time: 10, phase: 'intro', state: 'playing', enemies: [] };
const player = { hp: 100 };
const window = { __botUntil: 2, __arena: { game, player, keys: {} } };
let tick;
vm.runInNewContext('(' + require('./tools/autoplay-policy').toString() + ')()', {
  window, setInterval(fn) { tick = fn; },
});
tick();
Object.assign(game, { phase: 'cleared', time: 15 });
player.hp = 62;
tick();
game.time = 15.8;
player.hp = 90;
tick();
const row = window.__botReport.waves[0];
assert.equal(row.cleared, true);
assert.equal(row.endHp, 62);
assert.equal(row.seconds, 5);
assert.equal(window.__botReport.choices.length, 0);

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'wow-resume-'));
try {
  const file = path.join(dir, 'knight-seed1.json');
  const manifest = path.join(dir, 'manifest.json');
  const resume = () => spawnSync(process.execPath, [path.join(__dirname, 'tools/autoplay-batch.js'),
    '--classes', 'knight', '--runs', '1', '--until', '2', '--out', dir], { encoding: 'utf8', timeout: 5000 });
  const r = { sourceHash: require('./tools/wave-report').autoplaySourceHash(), errors: [],
    options: { class: 'knight', seed: 1, wave: 1, until: 2, damage: 1, offense: 1, hp: 1 },
    wave: 3, clockMode: 'virtual', stopReason: 'target',
    waves: [{ wave: 1, seconds: 8.98 }, { wave: 2, seconds: 13.39 }, { wave: 3, seconds: 0.7 }] };
  fs.writeFileSync(file, JSON.stringify(r));
  const run = resume();
  assert.equal(run.status, 0, run.stderr);
  const saved = fs.readFileSync(manifest, 'utf8');
  const job = JSON.parse(saved).jobs[0];
  assert.equal(job.resumed, true);
  assert.equal(job.wave, 2);
  assert.equal(job.stopReason, 'target');
  assert.equal(job.gameSeconds, 22.37);
  for (const incompatible of [{ ...r, sourceHash: 'old' }, { ...r, options: { ...r.options, damage: 0.95 } }]) {
    fs.writeFileSync(file, JSON.stringify(incompatible));
    assert.match(resume().stderr, /Incompatible report/);
    assert.equal(fs.readFileSync(manifest, 'utf8'), saved);
  }
  fs.writeFileSync(manifest, JSON.stringify({ ...JSON.parse(saved), sourceHash: 'old' }));
  const previous = fs.readFileSync(manifest, 'utf8');
  assert.match(resume().stderr, /Source changed/);
  assert.equal(fs.readFileSync(manifest, 'utf8'), previous);
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log('PASS target wave timing, batch resume and preservation of incompatible reports');
