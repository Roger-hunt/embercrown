#!/usr/bin/env node
'use strict';
// Durable, sequential follow-up: frozen baseline -> frozen candidate -> current-tree regressions.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { readExperiment, renderMarkdown } = require('./report-realtime-paired');
const ROOT = path.resolve(__dirname, '..');
const ORIGINAL = path.join(ROOT, 'data/autoplay-realtime-paired-20261121');
const SOURCE = path.join(ORIGINAL, 'source');
const OUT = path.join(ROOT, 'data/autoplay-followup-20261201');
const DOC = path.join(ROOT, 'docs/AUTOPLAY-PAIRED-20261201.md');
const STATE = path.join(OUT, 'workflow.json');
const sourceFiles = ['public/index.html', 'tests/tools/autoplay-policy.js', 'tests/tools/autoplay.js'];
const frozenHash = () => {
  const hash = crypto.createHash('sha256');
  for (const file of sourceFiles) hash.update(fs.readFileSync(path.join(SOURCE, file)));
  return hash.digest('hex');
};
const atomic = (file, value) => {
  fs.writeFileSync(file + '.tmp', typeof value === 'string' ? value : JSON.stringify(value, null, 2) + '\n');
  fs.renameSync(file + '.tmp', file);
};
const state = { schemaVersion: 1, pid: process.pid, startedAt: new Date().toISOString(),
  status: 'running', phase: 'prepare', newRuns: 16, reusedRuns: 4, stages: [], regressions: [] };
function save() { state.updatedAt = new Date().toISOString(); atomic(STATE, state); }
async function refresh() {
  const report = await readExperiment(OUT);
  atomic(DOC, renderMarkdown(report));
  atomic(path.join(OUT, 'paired-summary.json'), report);
  return report;
}
function run(label, executable, args, cwd = ROOT) {
  return new Promise(resolve => {
    const entry = { label, executable, args, status: 'running', startedAt: new Date().toISOString() };
    state.stages.push(entry); state.phase = label; save();
    console.log(entry.startedAt + ' START ' + label);
    const logFile = path.join(OUT, label + '.log'), log = fs.openSync(logFile, 'a');
    const env = { ...process.env }; delete env.EC_ROOT;
    const child = spawn(executable, args, { cwd, env, stdio: ['ignore', log, log] });
    state.childPid = child.pid; save();
    child.once('error', e => { entry.error = e.message; });
    child.once('close', (code, signal) => {
      fs.closeSync(log); delete state.childPid;
      Object.assign(entry, { exitCode: code, signal, finishedAt: new Date().toISOString(),
        status: code === 0 ? 'complete' : code === 77 ? 'skipped' : 'failed' });
      if (label === 'full-regression' && code === 0 && /跳过 [1-9]/.test(fs.readFileSync(logFile, 'utf8')))
        entry.status = 'skipped';
      save(); console.log(entry.finishedAt + ' END ' + label + ' ' + entry.status); resolve(entry);
    });
  });
}
function currentFingerprints() {
  return Object.fromEntries(['public/index.html', 'public/vendor/gltf-lite.js', 'server.js', 'src/sim/combat.js',
    'tests/lib.js', 'tests/run.sh'].map(file => [file,
    crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, file))).digest('hex')]));
}
function completionNote(report) {
  const rows = state.stages.map(s => '| ' + s.label + ' | ' + s.status + ' | ' + (s.exitCode ?? '—') + ' |');
  return ['# 2026-12-01 扩样与回归执行记录', '', '更新时间：' + new Date().toISOString(),
    '', '流程状态：' + state.status + '。源码快照：' + state.sourceHash + '。',
    '', '新增16局计划：骑士、法师 × 种子2–5 × 原参数/降伤5%；种子1复用4局，不算新增独立样本。',
    '', '实验结果见[独立扩样报告](AUTOPLAY-PAIRED-20261201.md)。原始阶段日志与流程状态保存在data/autoplay-followup-20261201/。',
    '', '| 阶段 | 状态 | 退出码 |', '|---|---|---:|', ...rows, '',
    '已结束报告：原参数 ' + report.arms.baseline.completed + '/' + report.arms.baseline.total +
    '，降伤组 ' + report.arms.damage095.completed + '/' + report.arms.damage095.total + '。',
    '', !state.regressionSourceAfter ? '完整回归尚未执行结束，未比较前后核心源码指纹。'
      : '回归前后核心源码指纹' + (state.sourceChangedDuringRegression ? '发生变化；本次结果不能代表当前工作区。' : '一致。'),
    '', '流程只整理报告与测试证据，正式游戏平衡参数未改动；现有工作区改动未自动提交或推送。', ''].join('\n');
}
async function main() {
  if (fs.existsSync(STATE)) throw Error('Follow-up workflow already exists; inspect its state before starting another');
  const original = await readExperiment(ORIGINAL);
  if (!original.complete || frozenHash() !== original.sourceHash) throw Error('Original reports or frozen source failed validation');
  state.sourceHash = original.sourceHash;
  fs.mkdirSync(OUT, { recursive: true });
  atomic(path.join(OUT, 'provenance.json'), { sourceHash: original.sourceHash,
    sourceExperiment: path.basename(ORIGINAL), reusedSeeds: [1], newSeeds: [2, 3, 4, 5],
    classes: ['knight', 'mage'], createdAt: state.startedAt });
  for (const [arm, damage] of [['baseline', 1], ['damage095', 0.95]]) {
    const target = path.join(OUT, arm); fs.mkdirSync(target, { recursive: true });
    const jobs = [];
    for (let seed = 1; seed <= 5; seed++) for (const cls of ['knight', 'mage']) {
      const file = cls + '-seed' + seed + '.json';
      if (seed === 1) fs.copyFileSync(path.join(ORIGINAL, arm, file), path.join(target, file), fs.constants.COPYFILE_EXCL);
      jobs.push({ cls, seed, file, status: seed === 1 ? 'complete' : 'pending', ...(seed === 1 ? { resumed: true } : {}) });
    }
    const options = { runs: 5, concurrency: 2, out: target, clock: 'real', until: 50,
      seconds: 7200, hp: 1, damage, offense: 1, label: 'realtime-followup-' + arm, classes: 'knight,mage' };
    atomic(path.join(target, 'manifest.json'), { sourceHash: original.sourceHash, schemaVersion: 1,
      options, startedAt: state.startedAt, status: 'pending', jobs });
  }
  save(); await refresh();
  for (const [arm, damage] of [['baseline', 1], ['damage095', 0.95]]) {
    if (frozenHash() !== state.sourceHash) throw Error('Frozen source changed');
    const entry = await run(arm, process.execPath, [path.join(SOURCE, 'tests/tools/autoplay-batch.js'),
      '--runs', '5', '--classes', 'knight,mage', '--concurrency', '2', '--clock', 'real', '--until', '50',
      '--seconds', '7200', '--hp', '1', '--damage', String(damage), '--offense', '1',
      '--label', 'realtime-followup-' + arm, '--out', path.join(OUT, arm)], SOURCE);
    await refresh();
    if (entry.status !== 'complete') throw Error('Sampling did not complete: ' + arm + '; inspect its log');
  }
  const report = await refresh();
  if (!report.complete || frozenHash() !== state.sourceHash) throw Error('Completed experiment failed validation');
  await run('update-main-report', process.execPath, [path.join(ROOT, 'scripts/report-autoplay-conclusions.js')]);
  state.regressionSourceBefore = currentFingerprints(); save();
  const checks = [
    ['syntax', 'npm', ['run', 'check']],
    ['animation-sync', 'python3', ['scripts/sync-timeline-animation.py', '--check']],
    ['paired-evidence', process.execPath, ['tests/realtime-paired.test.js']],
    ['timeline-evidence', process.execPath, ['tests/timeline-evidence.test.js']],
    ['calibration-model', 'python3', ['tests/calibration_model.test.py']],
    ['explosive-volley', process.execPath, ['tests/explosive-volley.test.js']],
    ['volley-input', process.execPath, ['tests/volley-input.test.js']],
    ['joystick-input', process.execPath, ['tests/joystick-input.test.js']],
    ['hero-clearance', process.execPath, ['tests/hero-clearance.test.js']],
    ['model-color', process.execPath, ['tests/model-color.test.js']],
    ['timeline-status', process.execPath, ['tests/timeline-status.test.js']],
    ['timeline-ui', process.execPath, ['tests/timeline-ui.test.js']],
    ['full-regression', 'bash', ['tests/run.sh']],
    ['diff-check', 'git', ['diff', '--check']],
  ];
  for (const [label, executable, args] of checks) state.regressions.push(await run(label, executable, args));
  state.regressionSourceAfter = currentFingerprints();
  state.sourceChangedDuringRegression = JSON.stringify(state.regressionSourceBefore) !== JSON.stringify(state.regressionSourceAfter);
  state.status = state.stages.every(s => s.status === 'complete') && !state.sourceChangedDuringRegression ? 'complete' : 'needs-review';
  state.phase = 'finished'; state.finishedAt = new Date().toISOString(); save();
  atomic(path.join(ROOT, 'docs/FOLLOWUP-20261201.md'), completionNote(report));
}
main().catch(async e => {
  console.error(e.stack || e);
  if (fs.existsSync(OUT) && !fs.existsSync(STATE) || state.stages.length) {
    state.status = 'failed'; state.error = e.message; state.finishedAt = new Date().toISOString(); save();
    try { const report = await refresh(); atomic(path.join(ROOT, 'docs/FOLLOWUP-20261201.md'), completionNote(report)); } catch (_) {}
  }
  process.exitCode = 1;
});
