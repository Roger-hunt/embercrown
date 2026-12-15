'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// The normal telemetry payload retains only the most recent 60 waves. Keep a
// compact copy at collection time for long probes and the live W100 checkpoint.
function captureWaveEnds(html) {
  const anchor = 'tp.waves.push(c);';
  if (!html.includes(anchor)) throw Error('Missing wave telemetry anchor');
  return html.replace(anchor, anchor + ' (window.__waveEnds ||= []).push({ n: c.n, hpEnd: c.hpEnd });');
}

function autoplaySourceHash() {
  const hash = crypto.createHash('sha256');
  for (const file of ['../../public/index.html', 'autoplay-policy.js', 'autoplay.js', 'wave-report.js', '../../src/telemetry/wave-report.js']) {
    hash.update(fs.readFileSync(path.join(__dirname, file)));
  }
  return hash.digest('hex');
}
module.exports = { captureWaveEnds, autoplaySourceHash };
