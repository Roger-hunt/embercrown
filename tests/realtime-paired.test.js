'use strict';
const assert = require('assert/strict');
const fs = require('fs/promises');
const os = require('os');
const path = require('path');
const { readExperiment, renderMarkdown } = require('../scripts/report-realtime-paired');
(async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'ec-paired-report-'));
  const write = async (file, value) => {
    await fs.mkdir(path.dirname(path.join(root, file)), { recursive: true });
    await fs.writeFile(path.join(root, file), JSON.stringify(value));
  };
  const raw = damage => ({
    sourceHash: 'fixture', policy: 'fixture-policy', clockMode: 'real', stopReason: 'death',
    options: { class: 'mage', seed: 1, until: 50, wave: 1, hp: 1, offense: 1, damage },
    wave: 50, elapsedSeconds: 100, errors: [], choices: ['力', '体'],
    waves: [
      { wave: 1, cleared: true, seconds: 10, startHp: 100, endHp: 90 },
      { wave: 2, cleared: true, seconds: 20, startHp: 90, endHp: 80 },
      { wave: 50, cleared: false, seconds: 30, startHp: 80, endHp: 0 },
    ],
    telemetry: [{ waves: [{ n: 1, dmg: 5, dur: 15, hpEnd: 88 }, { n: 2, dmg: 10, dur: 25, hpEnd: 77 }, { n: 50, dmg: 80, dur: 40, hpEnd: 0 }] }],
  });
  const manifest = { sourceHash: 'fixture', status: 'complete',
    jobs: [{ cls: 'mage', seed: 1, status: 'complete', file: 'mage-seed1.json' }] };
  try {
    for (const [arm, damage] of [['baseline', 1], ['damage095', 0.95]]) {
      await write(arm + '/manifest.json', manifest);
      await write(arm + '/mage-seed1.json', raw(damage));
    }
    let r = await readExperiment(root);
    assert(r.complete); assert.equal(r.arms.baseline.wins, 0);
    assert.deepEqual(r.pairs[0].commonClearedWaves, [1, 2]);
    assert.equal(r.pairs[0].baselineCommonSeconds, 30);
    assert.equal(r.pairs[0].baselineCommonDamage, 15);
    assert.equal(r.pairs[0].baseline.waves[0].endHp, 88, 'end HP comes from wave-clear telemetry');
    assert.deepEqual(r.pairs[0].baselineCheckpointBoons, { '力': 1 });
    assert(renderMarkdown(r).includes('死于W50'));
    const candidate = raw(0.95); candidate.stopReason = 'target'; candidate.wave = 51;
    await write('damage095/mage-seed1.json', candidate);
    r = await readExperiment(root);
    assert.equal(r.arms.damage095.wins, 1);
    assert.equal(r.pairs[0].damage095.wave, 50, 'exclude next-wave intro from target result');
    assert(!r.pairs[0].commonClearedWaves.includes(50), 'death cannot become a common cleared wave');
    candidate.errors = ['fixture error']; await write('damage095/mage-seed1.json', candidate);
    r = await readExperiment(root); assert(!r.complete); assert.equal(r.arms.damage095.completed, 0);
    assert.deepEqual(r.pairs[0].commonClearedWaves, []);
    candidate.errors = []; candidate.options.damage = 1;
    await write('damage095/mage-seed1.json', candidate);
    await assert.rejects(() => readExperiment(root), /parameter mismatch/);
    candidate.options.damage = 0.95; await write('damage095/mage-seed1.json', candidate);
    await write('damage095/manifest.json', { ...manifest, sourceHash: 'different-source' });
    await assert.rejects(() => readExperiment(root), /mismatch|different source/);
    await write('damage095/manifest.json', { ...manifest, jobs: [{ cls: 'mage', seed: 1, status: 'complete', file: '../../secret.json' }] });
    await assert.rejects(() => readExperiment(root), /filename/);
    await write('damage095/manifest.json', { ...manifest, status: 'running', jobs: [{ ...manifest.jobs[0], status: 'running' }] });
    r = await readExperiment(root); assert(!r.complete); assert.equal(r.arms.damage095.wins, 0);
    console.log('PASS paired evidence: death-at-50, common-wave boundaries, telemetry, blessing checkpoint, errors, provenance, paths and pending stages');
  } finally { await fs.rm(root, { recursive: true, force: true }); }
})().catch(e => { console.error(e); process.exitCode = 1; });
