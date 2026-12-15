'use strict';

function waveEndHp(wave, sample) {
  return Number.isFinite(sample?.hpEnd) ? sample.hpEnd : wave.endHp;
}

function reconcileWaveEndHp(waves, samples) {
  const ends = new Map(samples.map(sample => [sample.n, sample]));
  for (const wave of waves) wave.endHp = waveEndHp(wave, ends.get(wave.wave));
  return waves;
}

module.exports = { waveEndHp, reconcileWaveEndHp };
