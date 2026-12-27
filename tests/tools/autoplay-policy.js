'use strict';
// Browser-side policy shared by full-wave and boss probes.
module.exports = (manual = false) => {
      const a = window.__arena, g = a.game, ctl = window.__arenaCtl;
      const seen = new Set();
      window.__botReport = { waves: [], bosses: [], elitesSpawned: 0, elitesKilled: 0, choices: [] };
      const report = window.__botReport;
      let lastWave = 0, row, since = g.time, nextUlt = 0, health, lastHit;
      const press = code => {
        window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
        window.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }));
      };
      const clearMove = () => { for (const k of ['KeyW', 'KeyS', 'KeyA', 'KeyD']) a.keys[k] = false; };
      const decide = () => {
        const p = a.player;
        if (!p) return;
        if (g.phase === 'opening' && g.state === 'upgrade') {
          if (window.__bossMode) return;
          const index = p.def.id === 'mage' ? 2 : 0;
          report.choices.push(g.boonPicks[index].name);
          document.getElementById('boon-' + index).click();
          return;
        }
        if (lastWave !== g.wave) {
          if (row && !row.cleared) { row.seconds = +(g.time - since).toFixed(2); row.endHp = p.hp; }
          lastWave = g.wave; since = g.time;
          row = { wave: g.wave, startHp: p.hp, startStats: Object.fromEntries(['maxHp','armor','dmgMul','atkMul','crit','cdr','mastery','speed'].map(k=>[k,p[k]])), cleared: false }; report.waves.push(row);
        }
        for (const e of g.enemies) {
          if (!seen.has(e)) {
            seen.add(e);
            if (e.elite) report.elitesSpawned++;
            if (e.boss) report.bosses.push({ wave: g.wave, type: e.type, start: g.time, entity: e });
          }
        }
        for (const e of seen) if (e.dead) { if (e.elite && !e.__botCounted) { report.elitesKilled++; e.__botCounted = true; } seen.delete(e); }
        for (const b of report.bosses) {
          const e = b.entity;
          if (e.enraged && b.enragedAt === undefined) b.enragedAt = +(g.time - b.start).toFixed(2);
          if (e.dead && b.killedAt === undefined) b.killedAt = +(g.time - b.start).toFixed(2);
          b.hpLeft = Math.max(0, Math.round(e.hp));
        }
        if (!row.cleared) {
          row.seconds = +(g.time - since).toFixed(2);
          row.endHp = Math.max(0, Math.round(p.hp));
        }
        clearMove(); a.keys.Digit1 = false; a.keys.Digit2 = false; a.keys.Digit3 = false;
        // The outer browser poll runs less often than this timer. Leave the
        // target wave in place so the report cannot include the next intro.
        if (g.wave === window.__botUntil && g.phase === 'cleared') {
          row.cleared = true;
          return;
        }
        if (g.state !== 'playing' || p.dead) return;
        if (g.phase === 'cleared') { if (window.__bossMode) return; row.cleared = true; document.getElementById('btnSkipWait').click(); return; }
        if (g.phase !== 'fight') return;
        const foes = g.enemies.filter(e => !e.dead && !e.cine);
        const target = foes.find(e=>e.messenger) || foes.filter(e=>!e.immune).sort((x, y) => Math.hypot(x.x - p.x, x.z - p.z) - Math.hypot(y.x - p.x, y.z - p.z))[0];
        if (!target) return;
        ctl.target = target; ctl.yaw = Math.atan2(target.x - p.x, target.z - p.z);
        a.aim.x = target.x; a.aim.z = target.z;
        const warning = g.boss?.special;
        if (warning?.gaze) {
          ctl.yaw = Math.atan2(p.x-warning.x,p.z-warning.z);
          if (p.cast) { ctl.camYaw = ctl.yaw; a.keys.KeyW = true; }
          return;
        }
        const distance = Math.hypot(target.x - p.x, target.z - p.z);
        // Close with an isolated foe for twin strikes, avoid diving into a crowd.
        const ambush = p.def.id==='ranger' && p.talents?.[1]===4 && distance<7 &&
          foes.filter(e=>Math.hypot(e.x-target.x,e.z-target.z)<5).length<=2;
        const melee = p.def.id === 'knight'||ambush, mage = p.def.id === 'mage';
        // Break out of a stand-off with a ranged foe or a pillar.
        const remaining = foes.reduce((n,e)=>n+e.hp,0);
        if (health !== remaining) { health = remaining; lastHit = g.time; }
        if (!warning && g.time - lastHit > 5) {
          a.keys.KeyW = true;
          a.keys.KeyD = (g.time - lastHit) % 4 < 1.2;
          a.keys.Digit1 = true;
          if (p.def.id === 'knight' && distance > 4 && p.cds.dodge <= 0) press('Digit5');
          return;
        }
        // Evaluate candidate movement against projected hostile shots and ground AoEs.
        const speed = p.def.speed || 6.6;
        const shots = g.projectiles.filter(q => q.team === 1);
        const zones = g.zones.filter(z => z.team === 1 && !z.mp);
        const risk = (vx, vz) => {
          let score = 0;
          for (const dt of [0.15, 0.35, 0.6]) {
            const x = p.x + vx * speed * dt, z = p.z + vz * speed * dt;
            if (warning && ArenaBoss.danger(warning,{x,z})) score += 140 * dt;
            const radius = Math.hypot(x, z);
            if (radius > 21) score += (radius - 21) * 40;
            for (let i = 0; i < 4; i++) {
              const angle = i * Math.PI / 2 + Math.PI / 4;
              if (Math.hypot(x - Math.sin(angle) * 12, z - Math.cos(angle) * 12) < 2.2) score += 60;
            }
            for (const q of shots) {
              if (q.life < dt) continue;
              const d = Math.hypot(x - q.x - q.vx * dt, z - q.z - q.vz * dt);
              if (d < p.r + q.r + 1) score += (p.r + q.r + 1 - d) * 100;
            }
            for (const zone of zones) {
              if (zone.t + dt < zone.delay) continue;
              const d = Math.hypot(x - zone.x, z - zone.z);
              if (d < zone.r + p.r + 0.7) score += (zone.r + p.r + 0.7 - d) * 70;
            }
            for (const e of foes) {
              const d = Math.hypot(x - e.x, z - e.z);
              if (d < e.r + p.r + (melee ? 0.3 : mage ? 4 : 2)) score += mage ? 70 : 20;
            }
          }
          return score;
        };
        const stationaryRisk = risk(0, 0);
        // Arena Inferno no longer channels. It can be placed in a short opening.
        if (mage ? distance<19 && stationaryRisk<70 : stationaryRisk<10) {
          if (p.cast) return;
          if (ctl.aiming || (g.time >= nextUlt && p.cds.u <= 0 && p.res >= p.def.cost[3] && !p.air && !(p.dashT > 0))) {
            press('Digit4'); if (!ctl.aiming) nextUlt = g.time + 2; return;
          }
        }
        let best = null;
        const ux = Math.sin(ctl.yaw), uz = Math.cos(ctl.yaw);
        for (let i = 0; i < 8; i++) {
          const angle = i * Math.PI / 4, vx = Math.sin(angle), vz = Math.cos(angle);
          const futureDistance = Math.hypot(target.x - p.x - vx * speed * 0.6, target.z - p.z - vz * speed * 0.6);
          const rangeCost = Math.abs(futureDistance - (melee ? 2.5 : 10)) * 3;
          let score = risk(vx, vz) + rangeCost;
          if (mage) {
            // Prefer lateral kiting; do not backpedal slowly toward the arena edge.
            score += Math.abs(vx * ux + vz * uz) * 2;
            if (p.hp / p.maxHp < 0.8 && g.pickups.length) {
              const nearestPotion = Math.min(...g.pickups.map(k => Math.hypot(k.x - p.x - vx * speed * 0.6, k.z - p.z - vz * speed * 0.6)));
              score += nearestPotion * 4;
            }
          }
          if (!best || score < best.score) best = { vx, vz, score };
        }
        // The curve probe also considers holding position, unlike the always-moving baseline.
        if(window.__curveHold&&stationaryRisk<10&&distance<(melee?3.3+target.r:18)&&
            (melee||distance>6)&&(!mage||p.hp>.55*p.maxHp))best={vx:0,vz:0};
        const forward = best.vx * ux + best.vz * uz, right = -best.vx * uz + best.vz * ux;
        a.keys.KeyW = forward > 0.35; a.keys.KeyS = forward < -0.35;
        a.keys.KeyD = right > 0.35; a.keys.KeyA = right < -0.35;
        if (mage && distance < 6.2 && p.cds.q <= 0 && p.res >= p.def.cost[1]) press('Digit2');
        if ((stationaryRisk > 100 || (mage && distance < 4)) && p.cds.dodge <= 0) press('Digit5');
        a.keys.Digit1 = true;
        a.keys.Digit2 = !mage || distance < 6.2;
        a.keys.Digit3 = !mage || p.res >= p.def.cost[2] + 20;
      };
      if (manual) return decide;
      window.__botTimer = setInterval(decide, 100);
    };
