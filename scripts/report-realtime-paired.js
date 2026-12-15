#!/usr/bin/env node
'use strict';
const { waveEndHp } = require('../src/telemetry/wave-report');
// Keep frozen-source cohorts separate; compare only jointly cleared waves.
const fs = require('fs/promises');
const path = require('path');
const { formatTime } = require('../public/lab/evidence');
const CLASSES = ['knight', 'ranger', 'mage'];
const NAMES = { knight: '铁誓骑士', ranger: '翠林游侠', mage: '余烬法师' };
const ARMS = ['baseline', 'damage095'];
const round = n => Math.round(n * 100) / 100;
const measured = n => Number.isFinite(n) ? round(n) : null;
async function readJson(file) {
  try { return JSON.parse(await fs.readFile(file, 'utf8')); }
  catch (e) { if (e.code === 'ENOENT') return null; throw e; }
}
const sum = values => round(values.reduce((a, b) => a + b, 0));
function waveRows(raw) {
  const telemetry = new Map((raw.telemetry || []).flatMap(r => r.waves || []).map(w => [w.n, w]));
  return (raw.waves || []).filter(w => w.wave >= 1 && w.wave <= 50).map(w => ({
    wave: w.wave, cleared: w.cleared === true || (raw.stopReason === 'target' && w.wave === 50),
    seconds: measured(w.seconds),
    startHp: measured(w.startHp), endHp: measured(waveEndHp(w, telemetry.get(w.wave))), maxHp: measured(w.startStats?.maxHp),
    damageTaken: telemetry.get(w.wave)?.dmg ?? null, telemetrySeconds: telemetry.get(w.wave)?.dur ?? null,
  }));
}
function boonCounts(choices) {
  const counts = {};
  for (const name of choices) if (typeof name === 'string') counts[name] = (counts[name] || 0) + 1;
  return counts;
}
async function readExperiment(directory) {
  const root = path.resolve(directory), arms = {}, hashes = new Set();
  for (const arm of ARMS) {
    const manifest = await readJson(path.join(root, arm, 'manifest.json'));
    const jobs = manifest?.jobs || [], rows = [];
    if (manifest?.sourceHash) hashes.add(manifest.sourceHash);
    for (const job of jobs) {
      if (!CLASSES.includes(job.cls) || !Number.isInteger(job.seed) ||
          job.file !== job.cls + '-seed' + job.seed + '.json') throw Error('Invalid paired report filename');
      const row = { cls: job.cls, seed: job.seed, status: job.status };
      if (job.status === 'complete') {
        const raw = await readJson(path.join(root, arm, job.file));
        if (!raw) { row.status = 'missing'; rows.push(row); continue; }
        const o = raw.options || {};
        if (raw.sourceHash !== manifest.sourceHash || o.class !== job.cls || o.seed !== job.seed ||
            raw.clockMode !== 'real' || Number(o.until) !== 50 || o.wave !== 1 ||
            o.hp !== 1 || o.offense !== 1 || o.damage !== (arm === 'baseline' ? 1 : 0.95))
          throw Error('Source or parameter mismatch: ' + arm + '/' + job.file);
        Object.assign(row, {
          stopReason: raw.stopReason, wave: raw.stopReason === 'target' ? Number(o.until) : raw.wave, errorCount: Array.isArray(raw.errors) ? raw.errors.length : null,
          elapsedSeconds: raw.elapsedSeconds, sourceHash: raw.sourceHash, policy: raw.policy,
          waves: waveRows(raw), choices: raw.choices || [],
        });
        if (row.errorCount !== 0 || raw.interrupted || !['target', 'death'].includes(raw.stopReason))
          row.status = 'incomplete';
        row.gameSeconds = sum(row.waves.map(w => w.seconds || 0));
      }
      rows.push(row);
    }
    const complete = rows.filter(r => r.status === 'complete');
    arms[arm] = { status: manifest?.status || 'pending', total: jobs.length, completed: complete.length,
      wins: complete.filter(r => r.stopReason === 'target').length, rows };
  }
  if (hashes.size > 1) throw Error('Paired arms use different source hashes');
  const keys = new Map();
  for (const arm of ARMS) for (const row of arms[arm].rows) keys.set(row.cls + '/' + row.seed, [row.cls, row.seed]);
  const pairs = [...keys.values()].sort((a, b) => CLASSES.indexOf(a[0]) - CLASSES.indexOf(b[0]) || a[1] - b[1]).map(([cls, seed]) => {
    const baseline = arms.baseline.rows.find(r => r.cls === cls && r.seed === seed);
    const candidate = arms.damage095.rows.find(r => r.cls === cls && r.seed === seed);
    const both = baseline?.status === 'complete' && candidate?.status === 'complete';
    if (both && baseline.policy !== candidate.policy) throw Error('Paired policies differ');
    const b = new Map((baseline?.waves || []).map(w => [w.wave, w]));
    const c = new Map((candidate?.waves || []).map(w => [w.wave, w]));
    const common = both ? [...b.keys()].filter(w => b.get(w).cleared && c.get(w)?.cleared) : [];
    const observed = [...new Set([...b.keys(), ...c.keys()])].sort((a, z) => a - z)
      .map(wave => ({ wave, baseline: b.get(wave) || null, damage095: c.get(wave) || null }));
    const damage = map => common.every(w => Number.isFinite(map.get(w).damageTaken))
      ? sum(common.map(w => map.get(w).damageTaken)) : null;
    const checkpoint = common.length ? Math.max(...common) : 0;
    return { cls, seed, baseline: baseline || null, damage095: candidate || null,
      commonClearedWaves: common, baselineCommonSeconds: sum(common.map(w => b.get(w).seconds || 0)),
      candidateCommonSeconds: sum(common.map(w => c.get(w).seconds || 0)),
      baselineCommonDamage: common.length ? damage(b) : null,
      candidateCommonDamage: common.length ? damage(c) : null, boonCheckpoint: checkpoint,
      baselineCheckpointBoons: boonCounts((baseline?.choices || []).slice(0, Math.max(0, checkpoint - 1))),
      candidateCheckpointBoons: boonCounts((candidate?.choices || []).slice(0, Math.max(0, checkpoint - 1))),
      observedWaves: observed };
  });
  return { schemaVersion: 1, generatedAt: new Date().toISOString(), batch: path.basename(root),
    sourceHash: [...hashes][0] || null, arms, pairs,
    complete: ARMS.every(arm => arms[arm].total > 0 && arms[arm].status === 'complete' &&
      arms[arm].completed === arms[arm].total) };
}
function outcome(row) {
  if (!row || row.status !== 'complete') return row?.status || 'pending';
  return row.stopReason === 'target' ? '通过50波' : '死于W' + row.wave;
}
function renderMarkdown(report) {
  const lines = ['# 正常时钟成对实验：' + report.batch, '',
    '报告生成：' + report.generatedAt + '。源码标识：' + (report.sourceHash || '等待采样') + '。',
    '', '状态：' + (report.complete ? '两组均已完成' : '进行中或尚未完成；只统计已结束且无浏览器错误的对局') + '。',
    '', '两组均从第1波开始，目标50波；正常时钟，怪物生命与玩家输出倍率为1。候选组仅将怪物伤害倍率设为0.95。',
    '', '| 职业 / 种子 | 原参数结果 | 降伤结果 | 共同清波数 | 原参数共同耗时 | 降伤共同耗时 | 共同波承伤：原 / 降伤 |',
    '|---|---|---|---:|---:|---:|---:|'];
  for (const p of report.pairs) lines.push('| ' + NAMES[p.cls] + ' / ' + p.seed + ' | ' +
    outcome(p.baseline) + ' | ' + outcome(p.damage095) + ' | ' + p.commonClearedWaves.length + ' | ' +
    (p.commonClearedWaves.length ? formatTime(p.baselineCommonSeconds) : '—') + ' | ' +
    (p.commonClearedWaves.length ? formatTime(p.candidateCommonSeconds) : '—') + ' | ' +
    (p.baselineCommonDamage ?? '—') + ' / ' + (p.candidateCommonDamage ?? '—') + ' |');
  lines.push('', '## 分职业完成情况', '', '| 职业 | 原参数通过 / 已结束 | 降伤通过 / 已结束 |', '|---|---:|---:|');
  for (const cls of CLASSES.filter(cls => report.pairs.some(p => p.cls === cls))) {
    const counts = arm => { const rows = report.arms[arm].rows.filter(r => r.cls === cls && r.status === 'complete');
      return rows.filter(r => r.stopReason === 'target').length + ' / ' + rows.length; };
    lines.push('| ' + NAMES[cls] + ' | ' + counts('baseline') + ' | ' + counts('damage095') + ' |');
  }
  lines.push('', '## 死亡波诊断', '', '| 组别 | 职业 / 种子 | 死亡波 | 开场生命 / 上限 | 波内游戏秒 | 遥测累计承伤 |',
    '|---|---|---:|---:|---:|---:|');
  for (const arm of ARMS) for (const r of report.arms[arm].rows.filter(r => r.status === 'complete' && r.stopReason === 'death')) {
    const w = r.waves.find(w => w.wave === r.wave);
    lines.push('| ' + arm + ' | ' + NAMES[r.cls] + ' / ' + r.seed + ' | W' + r.wave + ' | ' +
      (w?.startHp ?? '—') + ' / ' + (w?.maxHp ?? '—') + ' | ' + (w?.seconds ?? '—') + ' | ' + (w?.damageTaken ?? '—') + ' |');
  }
  lines.push('', '## 共同检查点的祝福', '', '仅比较共同最后清波开始时已取得的祝福；不将不同终止波的全局祝福总量直接比较。');
  for (const p of report.pairs.filter(p => p.boonCheckpoint)) {
    const show = counts => Object.entries(counts).map(([name, count]) => name + '×' + count).join('、') || '无';
    lines.push('', '- ' + NAMES[p.cls] + ' / ' + p.seed + ' / W' + p.boonCheckpoint + '：原参数 ' +
      show(p.baselineCheckpointBoons) + '；降伤 ' + show(p.candidateCheckpointBoons) + '。');
  }
  lines.push('', '## 结论边界与决策', '',
    '相同种子不能固定浏览器帧时序、随机数调用次数、祝福路线或战斗轨迹。两组差异是观测结果，不能直接解释为降伤的因果效果。',
    '', '共同耗时仅累加双方均已清除的相同波次，死亡波不计清波耗时；承伤取遥测的dmg，既不是净血量损失，也不与不同采集边界的dur混算伤害率。',
    '', '旧21局使用源码107fba815086，本成对批次独立统计。扩样复用的种子1不算新增独立样本。第50波死亡不算通过。',
    '', report.complete && report.pairs.some(p => p.seed > 1)
      ? '种子2–5扩样已结束。正式平衡参数保持不变；以上表保留的全部死亡与通关样本为依据，结合共同波耗时、承伤、生命和祝福差异作后续判断。'
      : '正式平衡参数保持不变。待种子2–5扩样完成，保留死亡样本，综合共同波耗时、逐波承伤、开场生命和祝福差异再作判断。', '');
  return lines.join('\n');
}
async function main() {
  const args = process.argv.slice(2), opts = {};
  for (let i = 0; i < args.length; i += 2) {
    if (!['--source', '--output'].includes(args[i]) || !args[i + 1]) throw Error('Use --source DIRECTORY --output FILE');
    opts[args[i].slice(2)] = args[i + 1];
  }
  const root = path.resolve(__dirname, '..');
  const source = path.resolve(opts.source || path.join(root, 'data/autoplay-realtime-paired-20261121'));
  const output = path.resolve(opts.output || path.join(root, 'docs/AUTOPLAY-PAIRED-20261121.md'));
  const report = await readExperiment(source);
  for (const [file, data] of [[output, renderMarkdown(report)], [path.join(source, 'paired-summary.json'), JSON.stringify(report, null, 2) + '\n']]) {
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file + '.tmp', data); await fs.rename(file + '.tmp', file);
  }
  console.log(JSON.stringify({ report: path.relative(root, output), complete: report.complete,
    baseline: report.arms.baseline.completed, damage095: report.arms.damage095.completed }));
}
module.exports = { readExperiment, renderMarkdown };
if (require.main === module) main().catch(e => { console.error(e.message); process.exitCode = 1; });
