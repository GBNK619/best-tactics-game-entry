// Saltcinder Tactics — rendering: canvas board + DOM HUD/panels. Reads state, never mutates rules.
(function () {
  'use strict';
  var D = window.SALT_DATA;
  var TILE = D.TILE, COLS = D.COLS, ROWS = D.ROWS;

  function el(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  function key(x, y) { return x + ',' + y; }
  function unitAt(state, x, y) {
    for (var i = 0; i < state.units.length; i++) {
      var u = state.units[i];
      if (u.alive && u.x === x && u.y === y) return u;
    }
    return null;
  }
  function selected(state) {
    for (var i = 0; i < state.units.length; i++) {
      if (state.units[i].id === state.selectedId) return state.units[i];
    }
    return null;
  }
  function terrainAt(state, x, y) { return D.TERRAIN[state.map[y].charAt(x)]; }

  /* ---------------- canvas board ---------------- */

  function drawTerrain(ctx, state, now) {
    for (var y = 0; y < ROWS; y++) {
      for (var x = 0; x < COLS; x++) {
        var ch = state.map[y].charAt(x);
        var t = D.TERRAIN[ch];
        var px = x * TILE, py = y * TILE;
        ctx.fillStyle = t.fill;
        ctx.fillRect(px, py, TILE, TILE);
        if ((x + y) % 2 === 0) { ctx.fillStyle = 'rgba(255,255,255,0.035)'; ctx.fillRect(px, py, TILE, TILE); }
        ctx.strokeStyle = 'rgba(10,15,24,0.55)';
        ctx.lineWidth = 1;
        ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);

        ctx.save();
        ctx.translate(px + TILE / 2, py + TILE / 2);
        if (ch === 'F') {                       // ashwood pines
          ctx.fillStyle = '#2f7d63';
          [[-16, 10, 15], [2, -4, 19], [17, 12, 13]].forEach(function (p) {
            ctx.beginPath();
            ctx.moveTo(p[0], p[1] - p[2]);
            ctx.lineTo(p[0] - p[2] * 0.62, p[1] + p[2] * 0.55);
            ctx.lineTo(p[0] + p[2] * 0.62, p[1] + p[2] * 0.55);
            ctx.closePath(); ctx.fill();
          });
          ctx.fillStyle = '#5eead4';
          ctx.font = '900 12px sans-serif'; ctx.textAlign = 'center';
          ctx.fillText('COVER', 0, 33);
        } else if (ch === 'R') {                // ruins blocks
          ctx.fillStyle = '#6d5f86';
          ctx.fillRect(-24, 2, 20, 22); ctx.fillRect(-2, -14, 18, 38); ctx.fillRect(14, 8, 14, 16);
          ctx.fillStyle = '#a78bfa';
          ctx.font = '900 12px sans-serif'; ctx.textAlign = 'center';
          ctx.fillText('COVER', 0, 33);
        } else if (ch === 'H') {                // high ground peak
          ctx.fillStyle = '#a8842f';
          ctx.beginPath();
          ctx.moveTo(0, -24); ctx.lineTo(-26, 20); ctx.lineTo(26, 20); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#fde68a';
          ctx.beginPath();
          ctx.moveTo(0, -24); ctx.lineTo(-9, -8); ctx.lineTo(9, -8); ctx.closePath(); ctx.fill();
          ctx.font = '900 12px sans-serif'; ctx.textAlign = 'center';
          ctx.fillText('HIGH +1', 0, 33);
        } else if (ch === 'W') {                // brine pool
          ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 3; ctx.lineCap = 'round';
          [-14, 0, 14].forEach(function (dy, i) {
            ctx.beginPath();
            for (var wx = -26; wx <= 26; wx += 4) {
              var wy = dy + Math.sin((wx + i * 14) / 9) * 3.4;
              if (wx === -26) ctx.moveTo(wx, wy); else ctx.lineTo(wx, wy);
            }
            ctx.stroke();
          });
        } else if (ch === 'E') {                // ember vent, pulsing
          var pulse = 0.72 + 0.28 * Math.sin(now / 260 + x * 1.7 + y);
          var g = ctx.createRadialGradient(0, 4, 2, 0, 4, 30);
          g.addColorStop(0, 'rgba(254,215,170,' + (0.95 * pulse) + ')');
          g.addColorStop(0.45, 'rgba(249,115,22,' + (0.85 * pulse) + ')');
          g.addColorStop(1, 'rgba(124,45,18,0)');
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(0, 4, 30, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#ffedd5';
          ctx.font = '900 15px sans-serif'; ctx.textAlign = 'center';
          ctx.fillText('♨ −2', 0, 33);
        } else if (ch === 'B') {                // beacon
          var bp = 0.7 + 0.3 * Math.sin(now / 320);
          ctx.strokeStyle = 'rgba(74,222,128,' + bp + ')'; ctx.lineWidth = 4;
          ctx.beginPath(); ctx.arc(0, 0, 26, 0, Math.PI * 2); ctx.stroke();
          ctx.fillStyle = '#bbf7d0';
          ctx.font = '900 30px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText('✺', 0, -2);
          ctx.font = '900 12px sans-serif';
          ctx.fillText('BEACON', 0, 33);
        }
        ctx.restore();
      }
    }
  }

  function drawHighlights(ctx, state) {
    var k, parts, x, y;
    // movement range (teal)
    for (k in state.moveTiles) {
      parts = k.split(','); x = +parts[0]; y = +parts[1];
      ctx.fillStyle = 'rgba(45,212,191,0.30)';
      ctx.fillRect(x * TILE + 2, y * TILE + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(94,234,212,0.85)'; ctx.lineWidth = 2;
      ctx.strokeRect(x * TILE + 3, y * TILE + 3, TILE - 6, TILE - 6);
      ctx.fillStyle = 'rgba(204,251,241,0.95)';
      ctx.font = '900 13px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(String(state.moveTiles[k]), x * TILE + TILE / 2, y * TILE + 16);
    }
    // attackable foe tiles (rust brackets)
    state.attackTiles.forEach(function (kk) {
      var p = kk.split(','); var ax = +p[0], ay = +p[1];
      ctx.strokeStyle = '#f97316'; ctx.lineWidth = 4; ctx.lineCap = 'round';
      var x0 = ax * TILE + 4, y0 = ay * TILE + 4, x1 = ax * TILE + TILE - 4, y1 = ay * TILE + TILE - 4, L = 15;
      ctx.beginPath();
      ctx.moveTo(x0, y0 + L); ctx.lineTo(x0, y0); ctx.lineTo(x0 + L, y0);
      ctx.moveTo(x1 - L, y0); ctx.lineTo(x1, y0); ctx.lineTo(x1, y0 + L);
      ctx.moveTo(x1, y1 - L); ctx.lineTo(x1, y1); ctx.lineTo(x1 - L, y1);
      ctx.moveTo(x0 + L, y1); ctx.lineTo(x0, y1); ctx.lineTo(x0, y1 - L);
      ctx.stroke();
    });
    // mage splash footprint (magenta)
    state.splashTiles.forEach(function (kk) {
      var p = kk.split(','); var sx = +p[0], sy = +p[1];
      ctx.fillStyle = 'rgba(232,121,249,0.42)';
      ctx.fillRect(sx * TILE + 2, sy * TILE + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = '#f0abfc'; ctx.lineWidth = 3;
      ctx.strokeRect(sx * TILE + 3, sy * TILE + 3, TILE - 6, TILE - 6);
    });
    // keyboard cursor (yellow corners)
    var cx = state.cursor.x * TILE, cy = state.cursor.y * TILE;
    ctx.strokeStyle = '#facc15'; ctx.lineWidth = 3;
    ctx.strokeRect(cx + 1.5, cy + 1.5, TILE - 3, TILE - 3);
  }

  function drawUnits(ctx, state, now) {
    state.units.forEach(function (u) {
      if (!u.alive) return;
      var cx = u.x * TILE + TILE / 2, cy = u.y * TILE + TILE / 2 - 3;
      var isSel = u.id === state.selectedId;
      var isHero = u.side === 'hero';
      var r = u.type === 'captain' ? 29 : 26;

      ctx.save();
      // drop shadow + token
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath(); ctx.ellipse(cx, cy + r - 2, r * 0.85, 8, 0, 0, Math.PI * 2); ctx.fill();
      var grad = ctx.createRadialGradient(cx - 8, cy - 10, 4, cx, cy, r + 4);
      grad.addColorStop(0, '#2b3a55');
      grad.addColorStop(1, isHero ? '#0b2e2a' : '#3a1608');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = isSel ? 5 : 3.5;
      ctx.strokeStyle = isSel ? '#facc15' : (isHero ? '#2dd4bf' : '#f97316');
      if (u.type === 'captain') ctx.strokeStyle = isSel ? '#facc15' : '#facc15';
      ctx.stroke();
      if (isSel) {
        ctx.strokeStyle = 'rgba(250,204,21,' + (0.45 + 0.3 * Math.sin(now / 200)) + ')';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(cx, cy, r + 6, 0, Math.PI * 2); ctx.stroke();
      }
      // glyph portrait
      ctx.fillStyle = u.color;
      ctx.font = '900 ' + (u.type === 'captain' ? 34 : 30) + 'px sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(u.glyph, cx, cy + 1);
      // spent marker for heroes with no AP
      if (isHero && u.ap <= 0 && state.phase === 'player') {
        ctx.fillStyle = 'rgba(8,12,20,0.55)';
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#cbd5e1'; ctx.font = '900 13px sans-serif';
        ctx.fillText('DONE', cx, cy);
      }
      // HP bar + number
      var bw = 56, bx = cx - bw / 2, by = u.y * TILE + TILE - 15;
      ctx.fillStyle = 'rgba(8,12,20,0.85)';
      ctx.fillRect(bx - 1, by - 1, bw + 2, 11);
      var frac = Math.max(0, u.hp / u.maxHp);
      ctx.fillStyle = frac < 0.32 ? '#ef4444' : (isHero ? '#2dd4bf' : '#fb923c');
      ctx.fillRect(bx, by, bw * frac, 9);
      ctx.fillStyle = '#f8fafc';
      ctx.font = '900 11px sans-serif';
      ctx.fillText(u.hp + '/' + u.maxHp, cx, by + 5);
      // AP pips for heroes
      if (isHero) {
        for (var i = 0; i < 2; i++) {
          ctx.fillStyle = i < u.ap ? '#facc15' : 'rgba(148,163,184,0.4)';
          ctx.beginPath();
          ctx.arc(cx - 8 + i * 16, u.y * TILE + 11, 5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    });
  }

  function drawFloaters(ctx, state, now) {
    state.floaters.forEach(function (f) {
      var age = now - f.t0;
      if (age < 0 || age > 1600) return;
      var rise = age / 1600 * 34;
      ctx.save();
      ctx.globalAlpha = age > 1150 ? 1 - (age - 1150) / 450 : 1;
      ctx.font = '900 26px sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(5,9,16,0.9)';
      var fx = f.x * TILE + TILE / 2, fy = f.y * TILE + 26 - rise;
      ctx.strokeText(f.text, fx, fy);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, fx, fy);
      ctx.restore();
    });
  }

  function drawEmbers(ctx, now) {
    ctx.save();
    for (var i = 0; i < 26; i++) {
      var speed = 9 + (i % 5) * 4;
      var ex = (i * 173 + now / speed) % (COLS * TILE);
      var ey = (i * 97 + Math.sin(now / 700 + i) * 16 + ROWS * TILE) % (ROWS * TILE);
      ctx.fillStyle = 'rgba(251,146,60,' + (0.10 + (i % 4) * 0.05) + ')';
      ctx.beginPath(); ctx.arc(ex, ey, 1.6 + (i % 3), 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function draw(state) {
    var canvas = el('board');
    var ctx = canvas.getContext('2d');
    var now = performance.now();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawTerrain(ctx, state, now);
    drawHighlights(ctx, state);
    drawUnits(ctx, state, now);
    drawFloaters(ctx, state, now);
    drawEmbers(ctx, now);
  }

  /* ---------------- DOM panels ---------------- */

  function buildLegend() {
    var items = [
      ['F', 'Ashwood −2 dmg'], ['R', 'Ruins −2 dmg'],
      ['H', 'High · +1 range, +2 dmg'], ['W', 'Brine · impassable'],
      ['E', 'Ember −2 HP'], ['B', 'Beacon · hold']
    ];
    el('legend').innerHTML = items.map(function (it) {
      var t = D.TERRAIN[it[0]];
      return '<span class="sw"><span class="box" style="background:' + t.fill + '">' + t.glyph +
        '</span>' + esc(it[1]) + '</span>';
    }).join('');
  }

  function panels(state) {
    var mission = D.MISSIONS[state.missionIdx];
    var heroesAlive = state.units.filter(function (u) { return u.side === 'hero' && u.alive; }).length;
    var foesLeft = state.units.filter(function (u) { return u.side === 'foe' && u.alive; }).length;

    el('hud-mission').textContent = (state.missionIdx + 1) + '/4';
    el('hud-turn').textContent = String(state.turn);
    el('hud-heroes').textContent = heroesAlive + '/5';
    el('hud-foes').textContent = String(foesLeft);
    el('hud-score').textContent = String(state.score);
    el('hud-seed').textContent = 'seed ' + state.seed;

    el('objective-title').textContent =
      'MISSION ' + (state.missionIdx + 1) + ' — ' + mission.name.toUpperCase();
    var extra = '';
    if (mission.kind === 'seize') extra = ' Beacon charge: ' + state.beaconCharge + '/2.';
    if (mission.kind === 'survive') extra = ' Wave ' + Math.min(3, state.wave) + '/3.';
    el('objective-text').textContent = mission.objective + extra;
    var phase = el('phase-line');
    if (state.phase === 'player') {
      phase.textContent = '▶ YOUR TURN — 2 AP per hero: move, attack, heal, in any order.';
      phase.className = '';
    } else if (state.phase === 'enemy') {
      phase.textContent = '▶ FOE TURN — the cinder host is moving…';
      phase.className = 'foe';
    } else {
      phase.textContent = '▶ ' + (state.overText || 'Mission over.');
      phase.className = '';
    }
    phase.id = 'phase-line';

    // turn-order strip, initiative high → low
    var order = state.units.slice().sort(function (a, b) {
      return b.init - a.init || (a.side === b.side ? 0 : a.side === 'hero' ? -1 : 1);
    });
    el('turnstrip').innerHTML = '<span class="strip-label">ORDER</span>' + order.map(function (u) {
      var cls = 'chip ' + u.side + (u.alive ? '' : ' dead') +
        (u.id === state.selectedId || u.id === state.actingId ? ' active' : '');
      return '<span class="' + cls + '" title="' + esc(u.name) + '" style="color:' + u.color + '">' +
        u.glyph + '<span class="chip-hp">' + Math.max(0, u.hp) + '</span></span>';
    }).join('');

    // selected unit card (falls back to unit under cursor, then first living hero)
    var u = selected(state) || unitAt(state, state.cursor.x, state.cursor.y) ||
      state.units.filter(function (x) { return x.side === 'hero' && x.alive; })[0];
    if (u) {
      var terr = terrainAt(state, u.x, u.y);
      var frac = Math.max(0, u.hp / u.maxHp);
      var pips = u.side === 'hero'
        ? '<span class="ap-pips">' + '●'.repeat(Math.min(2, u.ap)) + '○'.repeat(Math.max(0, 2 - u.ap)) + '</span> AP ' + u.ap
        : '<span>FOE</span>';
      el('unit-card').innerHTML =
        '<div class="unit-head">' +
          '<div class="portrait" style="background:' + u.color + '">' + u.glyph + '</div>' +
          '<div><div class="unit-name">' + esc(u.name) + '</div>' +
          '<div class="unit-role">' + esc(u.role) + ' · on ' + esc(terr.name) + '</div></div>' +
        '</div>' +
        '<div class="hpbar"><div class="hpfill' + (u.side === 'foe' ? ' foe' : '') +
          (frac < 0.32 ? ' low' : '') + '" style="width:' + Math.round(frac * 100) + '%"></div></div>' +
        '<div class="unit-stats">' +
          '<span>HP <b>' + Math.max(0, u.hp) + '/' + u.maxHp + '</b></span>' +
          '<span>MOVE <b>' + u.move + '</b></span>' +
          '<span>RANGE <b>' + u.range[0] + (u.range[1] > u.range[0] ? '–' + u.range[1] : '') + '</b></span>' +
          '<span>DMG <b>' + u.dmg + '</b></span>' +
          '<span>' + pips + '</span>' +
        '</div>' +
        '<div class="unit-special">' + esc(u.special || u.note || '') + '</div>';
    }

    el('forecast-body').innerHTML = state.forecastHtml;
    el('log-body').innerHTML = state.log.slice(-7).map(function (line) {
      return '<div class="' + (line.cls || '') + '">' + esc(line.text) + '</div>';
    }).join('');

    el('btn-confirm').disabled = !state.pending || state.phase !== 'player';
    el('btn-confirm').textContent = state.pending
      ? (state.pending.kind === 'heal' ? '✔ Confirm Heal' : '✔ Confirm Attack')
      : '✔ Confirm';
    var sel = selected(state);
    el('btn-dash').disabled = !(sel && sel.type === 'scout' && sel.alive &&
      !state.dashUsed && state.phase === 'player');
    el('btn-end').disabled = state.phase !== 'player';
    el('btn-mute').textContent = window.SALT_SOUND.isMuted() ? '✕ Muted' : '♪ Sound';

    var overlay = el('overlay');
    if (state.overlayHtml) {
      if (state._overlayCache !== state.overlayHtml) {
        overlay.innerHTML = state.overlayHtml;
        state._overlayCache = state.overlayHtml;
      }
      overlay.hidden = false;
    } else {
      overlay.hidden = true;
      state._overlayCache = null;
    }
  }

  window.SALT_RENDER = { draw: draw, panels: panels, buildLegend: buildLegend, esc: esc };
})();
