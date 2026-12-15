'use strict';
(async () => {
  const $ = id => document.getElementById(id);
  const names = { knight: '铁誓骑士', ranger: '翠林游侠', mage: '余烬法师' };
  const colors = { knight: '#e9b76a', ranger: '#8cceaa', mage: '#87bfea' };
  const seconds = n => n.toFixed(2) + 's';
  let runs;
  try {
    const res = await fetch('./boss-data.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    ({ runs } = await res.json());
    if (!Array.isArray(runs) || runs.length !== 18 || runs.some(r => !Number.isFinite(r.gameSeconds) || !Array.isArray(r.events))) throw new Error('Invalid results');
  } catch (e) {
    $('bossLoadError').hidden = false;
    $('bossLoadError').textContent = '首领测试数据暂时无法加载，请刷新重试。';
    return;
  }
  const get = (cls, wave, scenario) => runs.find(r => r.cls === cls && r.wave === wave && r.scenario === scenario);
  const rows = [];
  for (const cls of Object.keys(names)) for (const wave of [15, 20, 25]) {
    const n = get(cls, wave, 'normal'), e = get(cls, wave, 'enraged'), delta = e.gameSeconds - n.gameSeconds;
    rows.push(`<tr><th scope="row">${names[cls]}</th><td>W${wave}</td><td>${seconds(n.gameSeconds)}</td><td>${seconds(e.gameSeconds)}</td><td>${delta > 0 ? '+' : ''}${seconds(delta)}</td></tr>`);
  }
  $('bossRows').innerHTML = rows.join('');
  function render(wave) {
    const cases = runs.filter(r => r.wave === wave), max = Math.ceil(Math.max(...cases.map(r => r.gameSeconds)) / 5) * 5;
    const label = { combatStart: '开战', warning: '预警', enrage: '狂暴', kill: '击杀', dead: '死亡', timeout: '时限' };
    $('bossDetail').innerHTML = `<div class="boss-unit">事件时间从开战起算 · 本组图条上限 ${max} 游戏秒</div><div class="boss-cases">` + Object.keys(names).map(cls => `<article style="--c:${colors[cls]}"><h3>${names[cls]}</h3>` + ['normal', 'enraged'].map(scenario => {
      const r = get(cls, wave, scenario);
      return `<div class="boss-case"><header><b>${scenario === 'normal' ? '普通首领' : '直接狂暴'}</b><span class="mono">${seconds(r.gameSeconds)}</span></header><div class="boss-track ${scenario}" aria-hidden="true"><i style="width:${r.gameSeconds / max * 100}%"></i></div><div class="boss-events">` + r.events.map(e => `<b>${label[e.event] || '事件'}</b> ${seconds(e.seconds)}`).join(' → ') + `</div><div class="boss-unit">成功击杀 · 剩余 ${Math.round(r.hp)} / ${Math.round(r.minHp)} 最低 HP · 召唤物 ${r.summons}</div></div>`;
    }).join('') + '</article>').join('') + '</div>';
    document.querySelectorAll('[data-boss-wave]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.bossWave === wave)));
  }
  document.querySelectorAll('[data-boss-wave]').forEach(b => b.addEventListener('click', () => render(+b.dataset.bossWave)));
  render(15);
})();
