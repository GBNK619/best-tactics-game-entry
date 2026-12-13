// Saltcinder Tactics — game state, rules, enemy AI, input, screenshot poses.
// Vanilla classic script; deterministic seeded RNG; works offline from file://.
(function () {
  'use strict';
  var D = window.SALT_DATA;
  var R = window.SALT_RENDER;
  var SND = window.SALT_SOUND;
  var COLS = D.COLS, ROWS = D.ROWS;

  var params = new URLSearchParams(window.location.search);
  var SEED = parseInt(params.get('seed') || '7', 10);
  if (isNaN(SEED)) SEED = 7;
  var SHOT = params.get('shot') || '';

  /* ---------- deterministic RNG (mulberry32) ---------- */
  function makeRng(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------- state ---------- */
  var state = {
    missionIdx: 0, turn: 1, phase: 'player', score: 0, seed: SEED,
    map: D.MISSIONS[0].map.slice(), units: [], selectedId: null, actingId: null,
    cursor: { x: 0, y: 3 }, moveTiles: {}, attackTiles: [], splashTiles: [],
    pending: null, forecastHtml: '', log: [], floaters: [],
    beaconCharge: 0, wave: 1, dashUsed: false,
    overlayHtml: null, overText: '', helpOpen: false, prevOverlay: null,
    mods: { hp: 0, dmg: 0, move: 0, heal: 0, hit: 0, armor: 0 },
    carry: null, snapshot: null, pendingUpgrades: [],
    stats: { kills: 0, damage: 0, heroesLost: 0, turnsTotal: 0 },
    rng: makeRng(SEED), shot: SHOT, _overlayCache: null
  };
  var nextId = 1;

  function key(x, y) { return x + ',' + y; }
  function inBounds(x, y) { return x >= 0 && x < COLS && y >= 0 && y < ROWS; }
  function terrainAt(x, y) { return D.TERRAIN[state.map[y].charAt(x)]; }
  function dist(ax, ay, bx, by) { return Math.abs(ax - bx) + Math.abs(ay - by); }
  function unitAt(x, y) {
    for (var i = 0; i < state.units.length; i++) {
      var u = state.units[i];
      if (u.alive && u.x === x && u.y === y) return u;
    }
    return null;
  }
  function byId(id) {
    for (var i = 0; i < state.units.length; i++) if (state.units[i].id === id) return state.units[i];
    return null;
  }
  function heroes() { return state.units.filter(function (u) { return u.side === 'hero'; }); }
  function foes() { return state.units.filter(function (u) { return u.side === 'foe'; }); }
  function alive(list) { return list.filter(function (u) { return u.alive; }); }
  function selected() { return byId(state.selectedId); }
  function log(text, cls) { state.log.push({ text: text, cls: cls || '' }); }
  function floater(x, y, text, color) {
    state.floaters.push({ x: x, y: y, text: text, color: color, t0: performance.now() });
    if (state.floaters.length > 14) state.floaters.shift();
  }
  function sleep(ms) { return new Promise(function (res) { setTimeout(res, ms); }); }

  /* ---------- unit + mission construction ---------- */
  function makeHero(tpl, x, y) {
    var maxHp = tpl.hp + state.mods.hp * 2;
    var hp = maxHp;
    if (state.carry && state.carry[tpl.type] != null) {
      hp = Math.max(1, Math.min(maxHp, state.carry[tpl.type]));
    }
    return {
      id: nextId++, side: 'hero', type: tpl.type, name: tpl.name, role: tpl.role,
      glyph: tpl.glyph, color: tpl.color, x: x, y: y, hp: hp, maxHp: maxHp,
      move: tpl.move + ((tpl.type === 'scout' || tpl.type === 'blade') ? state.mods.move : 0),
      range: tpl.range.slice(), dmg: tpl.dmg, init: tpl.init, ap: 2, alive: true,
      special: tpl.special, splash: !!tpl.splash,
      heal: tpl.heal ? tpl.heal + state.mods.heal * 3 : 0,
      healRange: tpl.healRange || 0
    };
  }
  function makeFoe(type, x, y) {
    var tpl = D.FOES[type];
    return {
      id: nextId++, side: 'foe', type: tpl.type, name: tpl.name, role: 'Cinder Host',
      glyph: tpl.glyph, color: tpl.color, x: x, y: y, hp: tpl.hp, maxHp: tpl.hp,
      move: tpl.move, range: tpl.range.slice(), dmg: tpl.dmg, init: tpl.init,
      ap: 2, alive: true, note: tpl.note, splash: false, heal: 0, healRange: 0
    };
  }

  function loadMission(idx) {
    var m = D.MISSIONS[idx];
    state.missionIdx = idx;
    state.map = m.map.slice();
    state.turn = 1; state.phase = 'player'; state.overText = '';
    state.beaconCharge = 0; state.wave = 1; state.dashUsed = false;
    state.pending = null; state.overlayHtml = null; state.helpOpen = false;
    state.floaters = []; state.actingId = null;
    state.rng = makeRng(SEED * 1000 + idx * 131 + 17);
    state.units = [];
    m.heroes.forEach(function (pos, i) { state.units.push(makeHero(D.HEROES[i], pos[0], pos[1])); });
    m.foes.forEach(function (f) { state.units.push(makeFoe(f[0], f[1], f[2])); });
    state.snapshot = {
      score: state.score,
      carry: state.carry ? JSON.parse(JSON.stringify(state.carry)) : null,
      stats: JSON.parse(JSON.stringify(state.stats))
    };
    var first = heroes()[0];
    state.selectedId = first.id;
    state.cursor = { x: first.x, y: first.y };
    log('— Mission ' + (idx + 1) + ': ' + m.name + ' —', 'sys');
    log(m.intro, '');
    log(m.objective, 'good');
    refresh();
  }

  /* ---------- movement BFS (terrain costs, occupied tiles block) ---------- */
  function reachable(unit) {
    var distMap = {}, parent = {}, queue = [[unit.x, unit.y]];
    distMap[key(unit.x, unit.y)] = 0;
    while (queue.length) {
      // small grid: simple Dijkstra by scanning for the cheapest queued tile
      var bi = 0;
      for (var i = 1; i < queue.length; i++) {
        if (distMap[key(queue[i][0], queue[i][1])] < distMap[key(queue[bi][0], queue[bi][1])]) bi = i;
      }
      var cur = queue.splice(bi, 1)[0];
      var cd = distMap[key(cur[0], cur[1])];
      var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (var d = 0; d < 4; d++) {
        var nx = cur[0] + dirs[d][0], ny = cur[1] + dirs[d][1];
        if (!inBounds(nx, ny)) continue;
        var t = terrainAt(nx, ny);
        if (t.cost >= 99) continue;
        var occ = unitAt(nx, ny);
        if (occ && occ.id !== unit.id) continue;
        var nd = cd + t.cost;
        var k = key(nx, ny);
        if (distMap[k] == null || nd < distMap[k]) {
          distMap[k] = nd; parent[k] = key(cur[0], cur[1]);
          queue.push([nx, ny]);
        }
      }
    }
    return { dist: distMap, parent: parent };
  }
  function pathTo(reach, unit, tx, ty) {
    var path = [], k = key(tx, ty), guard = 0;
    while (k && k !== key(unit.x, unit.y) && guard++ < 60) {
      var p = k.split(',');
      path.unshift([+p[0], +p[1]]);
      k = reach.parent[k];
    }
    return path;
  }

  /* ---------- combat maths ---------- */
  function maxRange(unit) {
    var bonus = (unit.range[1] > 1 && terrainAt(unit.x, unit.y).key === 'high') ? 1 : 0;
    return unit.range[1] + bonus;
  }
  function inRange(unit, tx, ty) {
    var d = dist(unit.x, unit.y, tx, ty);
    return d >= unit.range[0] && d <= maxRange(unit);
  }
  function calcHit(attacker, defender) {
    var highBonus = (attacker.range[1] > 1 && terrainAt(attacker.x, attacker.y).key === 'high') ? 2 : 0;
    var cover = terrainAt(defender.x, defender.y).cover;
    var armor = defender.side === 'hero' ? state.mods.armor : 0;
    var base = attacker.dmg + (attacker.side === 'hero' ? state.mods.dmg : 0);
    var dmg = Math.max(1, base + highBonus - cover - armor);
    var hit = (attacker.side === 'hero' ? 88 + state.mods.hit * 5 : 85)
      - cover * 7 - (terrainAt(defender.x, defender.y).key === 'high' ? 5 : 0);
    hit = Math.max(55, Math.min(97, hit));
    return { dmg: dmg, hit: hit, base: base, highBonus: highBonus, cover: cover, armor: armor };
  }
  function counterForecast(attacker, defender) {
    if (!defender.alive || defender.splash) return null;
    if (!inRange(defender, attacker.x, attacker.y)) return null;
    var c = calcHit(defender, attacker);
    return { dmg: Math.max(1, Math.ceil(c.dmg / 2)), hit: Math.max(40, c.hit - 10) };
  }
  function splashFootprint(x, y) {
    return [[x, y], [x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]
      .filter(function (p) { return inBounds(p[0], p[1]); });
  }

  /* ---------- highlights + forecast ---------- */
  function defaultForecast() {
    var u = selected();
    if (state.phase === 'enemy') return '<span class="big">Foe turn…</span><br><span class="muted">Watch the log — cover and high ground decide who lives.</span>';
    if (!u || u.side !== 'hero') return '<span class="muted">Select a hero (click, Tab, or 1–5).</span>';
    if (u.ap <= 0) return '<span class="big">' + R.esc(u.name) + ' is spent.</span><br><span class="muted">Tab to the next hero, or press E to end the turn.</span>';
    var extra = u.splash ? ' Click a tile in range to aim the Cinder Nova splash.'
      : u.heal ? ' Click a wounded ally within 2 tiles to heal.'
      : ' Click a rust-bracketed foe to aim.';
    return '<span class="big">' + u.glyph + ' ' + R.esc(u.name) + ' — ' + u.ap + ' AP</span><br>' +
      'Teal tiles: move (number = terrain cost).' + extra +
      '<br><span class="muted">Forecast appears here before you confirm. Esc cancels.</span>';
  }

  function refresh() {
    state.moveTiles = {}; state.attackTiles = []; state.splashTiles = [];
    var u = selected();
    if (state.phase === 'player' && u && u.side === 'hero' && u.alive && u.ap > 0) {
      var reach = reachable(u);
      for (var k in reach.dist) {
        if (k !== key(u.x, u.y) && reach.dist[k] <= u.move) state.moveTiles[k] = reach.dist[k];
      }
      alive(foes()).forEach(function (f) {
        if (inRange(u, f.x, f.y)) state.attackTiles.push(key(f.x, f.y));
      });
    }
    if (state.pending && state.pending.kind === 'splash') {
      state.splashTiles = splashFootprint(state.pending.x, state.pending.y)
        .map(function (p) { return key(p[0], p[1]); });
    }
    if (!state.pending) state.forecastHtml = defaultForecast();
    R.panels(state);
  }

  function setPendingAttack(attacker, defender) {
    var c = calcHit(attacker, defender);
    var counter = counterForecast(attacker, defender);
    state.pending = { kind: 'attack', x: defender.x, y: defender.y, targetId: defender.id };
    var mods = [];
    if (c.highBonus) mods.push('+' + c.highBonus + ' high ground');
    if (c.cover) mods.push('−' + c.cover + ' cover (' + terrainAt(defender.x, defender.y).name + ')');
    state.forecastHtml =
      '<span class="big">' + attacker.glyph + ' ' + R.esc(attacker.name) + ' → ' +
      defender.glyph + ' ' + R.esc(defender.name) + '</span><br>' +
      '<span class="dmg">' + c.dmg + ' damage</span> · <b>' + c.hit + '% hit</b>' +
      (mods.length ? ' <span class="muted">(' + c.base + ' base, ' + mods.join(', ') + ')</span>' : '') +
      '<br>Target HP ' + defender.hp + '/' + defender.maxHp +
      (c.dmg >= defender.hp ? ' — <span class="dmg">lethal if it lands!</span>' : '') +
      (attacker.type === 'blade' ? '<br><span class="muted">Cleave: foes beside the target take 3.</span>' : '') +
      (counter ? '<br><span class="muted">Counterattack: ' + counter.dmg + ' dmg at ' + counter.hit + '% if it survives.</span>'
               : '<br><span class="muted">No counterattack — out of its range.</span>') +
      '<br><b>Confirm ✔ / Enter / click again</b> · Esc cancels';
    SND.play('select');
    refresh();
  }

  function setPendingSplash(mage, tx, ty) {
    var targets = splashFootprint(tx, ty)
      .map(function (p) { return unitAt(p[0], p[1]); })
      .filter(function (u) { return u && u.side === 'foe'; });
    state.pending = { kind: 'splash', x: tx, y: ty };
    var total = 0;
    var rows = targets.map(function (f) {
      var c = calcHit(mage, f);
      total += c.dmg;
      return '<li>' + f.glyph + ' ' + R.esc(f.name) + ' — <span class="dmg">' + c.dmg +
        ' dmg</span> · ' + c.hit + '% · HP ' + f.hp + '/' + f.maxHp + '</li>';
    }).join('');
    state.forecastHtml =
      '<span class="big">✦ Cinder Nova — ' + targets.length + ' foes in blast</span>' +
      '<ul>' + rows + '</ul>' +
      'Total <span class="dmg">' + total + ' damage</span> across the plus-shaped splash.' +
      '<br><b>Confirm ✔ / Enter / click again</b> · Esc cancels';
    SND.play('select');
    refresh();
  }

  function setPendingHeal(medic, ally) {
    var amount = Math.min(medic.heal, ally.maxHp - ally.hp);
    state.pending = { kind: 'heal', x: ally.x, y: ally.y, targetId: ally.id };
    state.forecastHtml =
      '<span class="big">✚ ' + R.esc(medic.name) + ' → ' + ally.glyph + ' ' + R.esc(ally.name) + '</span><br>' +
      '<span class="heal">+' + amount + ' HP</span> (' + ally.hp + ' → ' + (ally.hp + amount) +
      ' of ' + ally.maxHp + '), always lands.' +
      '<br><b>Confirm ✔ / Enter / click again</b> · Esc cancels';
    SND.play('select');
    refresh();
  }

  /* ---------- resolving actions ---------- */
  function applyDamage(attacker, defender, amount) {
    defender.hp -= amount;
    floater(defender.x, defender.y, '−' + amount, defender.side === 'foe' ? '#fdba74' : '#fca5a5');
    if (attacker && attacker.side === 'hero') state.stats.damage += amount;
    if (defender.hp <= 0 && defender.alive) {
      defender.alive = false; defender.hp = 0;
      floater(defender.x, defender.y, '✕ DOWN', '#f8fafc');
      SND.play('death');
      if (defender.side === 'foe') {
        state.stats.kills++;
        state.score += defender.type === 'captain' ? 500 : 100;
        log(defender.glyph + ' ' + defender.name + ' is destroyed! +' +
          (defender.type === 'captain' ? 500 : 100) + ' score', 'good');
      } else {
        state.stats.heroesLost++;
        log(defender.glyph + ' ' + defender.name + ' has fallen!', 'bad');
      }
      return true;
    }
    return false;
  }

  function resolveHit(attacker, defender) {
    var c = calcHit(attacker, defender);
    var roll = state.rng() * 100;
    if (roll < c.hit) {
      SND.play('hit');
      log(attacker.glyph + ' ' + attacker.name + ' hits ' + defender.name +
        ' for ' + c.dmg + ' (' + c.hit + '%).', attacker.side === 'hero' ? 'good' : 'bad');
      applyDamage(attacker, defender, c.dmg);
    } else {
      SND.play('miss');
      floater(defender.x, defender.y, 'MISS', '#94a3b8');
      log(attacker.glyph + ' ' + attacker.name + ' misses ' + defender.name +
        ' (' + c.hit + '% to hit).', '');
    }
    // counterattack at half damage
    var counter = counterForecast(attacker, defender);
    if (counter && attacker.alive && state.phase !== 'over') {
      if (state.rng() * 100 < counter.hit) {
        log('↩ ' + defender.name + ' counters ' + attacker.name + ' for ' + counter.dmg + '.',
          defender.side === 'hero' ? 'good' : 'bad');
        applyDamage(defender, attacker, counter.dmg);
      } else {
        floater(attacker.x, attacker.y, 'MISS', '#94a3b8');
        log('↩ ' + defender.name + ' counter misses ' + attacker.name + '.', '');
      }
    }
  }

  function afterHeroAction() {
    if (checkEnd()) { refresh(); return; }
    var u = selected();
    if (!u || !u.alive || u.ap <= 0) {
      var next = alive(heroes()).filter(function (h) { return h.ap > 0; })[0];
      if (next) { state.selectedId = next.id; state.cursor = { x: next.x, y: next.y }; }
    }
    refresh();
  }

  function confirmPending() {
    var p = state.pending;
    var u = selected();
    if (!p || !u || u.ap <= 0 || state.phase !== 'player') return;
    state.pending = null;
    u.ap--;
    if (p.kind === 'attack') {
      var target = byId(p.targetId);
      if (target && target.alive) {
        resolveHit(u, target);
        if (u.type === 'blade') {
          [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) {
            var adj = unitAt(p.x + d[0], p.y + d[1]);
            if (adj && adj.side === 'foe' && adj.alive) {
              log('⚔ Cleave splashes ' + adj.name + ' for 3.', 'good');
              applyDamage(u, adj, 3);
            }
          });
        }
      }
    } else if (p.kind === 'splash') {
      SND.play('hit');
      log('✦ ' + u.name + ' detonates a Cinder Nova!', 'good');
      splashFootprint(p.x, p.y).forEach(function (tile) {
        var f = unitAt(tile[0], tile[1]);
        if (f && f.side === 'foe' && f.alive) {
          var c = calcHit(u, f);
          if (state.rng() * 100 < c.hit) {
            log('✦ Nova burns ' + f.name + ' for ' + c.dmg + '.', 'good');
            applyDamage(u, f, c.dmg);
          } else {
            floater(f.x, f.y, 'MISS', '#94a3b8');
            log('✦ ' + f.name + ' slips out of the Nova.', '');
          }
        }
      });
    } else if (p.kind === 'heal') {
      var ally = byId(p.targetId);
      if (ally && ally.alive) {
        var amount = Math.min(u.heal, ally.maxHp - ally.hp);
        ally.hp += amount;
        floater(ally.x, ally.y, '+' + amount + ' HP', '#4ade80');
        SND.play('heal');
        log('✚ ' + u.name + ' heals ' + ally.name + ' for ' + amount + '.', 'good');
        state.score += 10;
      }
    }
    afterHeroAction();
  }

  function moveHero(u, tx, ty) {
    u.x = tx; u.y = ty; u.ap--;
    state.cursor = { x: tx, y: ty };
    SND.play('move');
    var t = terrainAt(tx, ty);
    if (t.key === 'beacon') log('✺ ' + u.name + ' stands on the Beacon — hold it to end of turn!', 'sys');
    else if (t.key === 'ember') log('♨ ' + u.name + ' ends on an ember vent (−2 HP at turn end).', 'bad');
    else if (t.cover) log(u.glyph + ' ' + u.name + ' takes cover in ' + t.name + ' (−2 damage taken).', '');
    else if (t.key === 'high') log('▲ ' + u.name + ' claims high ground (+1 range, +2 ranged dmg).', '');
    afterHeroAction();
  }

  /* ---------- mission end, overlays, upgrades ---------- */
  function squadCardsHtml() {
    return '<div class="squad-row">' + heroes().map(function (h) {
      return '<div class="squad-card' + (h.alive ? '' : ' down') + '">' +
        '<div class="g" style="color:' + h.color + '">' + h.glyph + '</div>' +
        '<div class="n">' + R.esc(h.name) + '</div>' +
        '<div class="h">' + (h.alive ? 'HP ' + h.hp + '/' + h.maxHp : 'DOWN — recovering') + '</div></div>';
    }).join('') + '</div>';
  }
  function statGridHtml(cells) {
    return '<div class="stat-grid">' + cells.map(function (c) {
      return '<div class="stat-cell"><div class="v">' + c[0] + '</div><div class="k">' + c[1] + '</div></div>';
    }).join('') + '</div>';
  }

  function completeMission() {
    state.phase = 'over';
    state.pending = null;
    var standing = alive(heroes()).length;
    var bonus = 250 + standing * 50;
    state.score += bonus;
    state.stats.turnsTotal += state.turn;
    SND.play('victory');
    // partial heal between missions; fallen heroes recover to half
    state.carry = {};
    heroes().forEach(function (h) {
      h.hp = h.alive
        ? Math.min(h.maxHp, h.hp + Math.ceil(h.maxHp * 0.4))
        : Math.ceil(h.maxHp * 0.5);
      h.alive = true;
      state.carry[h.type] = h.hp;
    });
    var m = D.MISSIONS[state.missionIdx];
    log('★ Mission complete: ' + m.name + ' (+' + bonus + ' bonus).', 'sys');

    if (state.missionIdx >= D.MISSIONS.length - 1) {
      var grade = state.score >= 4200 && standing >= 4 ? 'S'
        : state.score >= 3400 ? 'A' : state.score >= 2600 ? 'B' : 'C';
      state.overText = 'Campaign victory — grade ' + grade + '!';
      state.overlayHtml =
        '<div class="sheet"><h2>CAMPAIGN <span class="accent">VICTORY</span></h2>' +
        '<div class="sub">Captain Vey is ash. The salt shore is yours, Commander.</div>' +
        '<div class="grade">' + grade + '</div>' +
        statGridHtml([
          ['4/4', 'MISSIONS CLEARED'], [state.stats.turnsTotal, 'TOTAL TURNS'],
          [state.stats.kills, 'FOES DEFEATED'], [standing + '/5', 'HEROES STANDING']
        ]) +
        statGridHtml([
          [state.score, 'FINAL SCORE'], [state.stats.damage, 'DAMAGE DEALT'],
          [state.stats.heroesLost, 'HEROES LOST'], ['seed ' + state.seed, 'CAMPAIGN SEED']
        ]) +
        squadCardsHtml() +
        '<button class="cta" data-act="new-campaign" type="button">↺ New Campaign</button></div>';
      return;
    }

    state.overText = 'Mission ' + (state.missionIdx + 1) + ' complete!';
    var picks = [0, 2, 4].map(function (off) {
      return D.UPGRADES[(state.missionIdx * 2 + off) % D.UPGRADES.length];
    });
    state.pendingUpgrades = picks;
    state.overlayHtml =
      '<div class="sheet"><h2>MISSION <span class="accent">COMPLETE</span></h2>' +
      '<div class="sub">' + R.esc(m.name) + ' cleared in ' + state.turn + ' turns · squad rested (+40% HP) · pick 1 upgrade</div>' +
      statGridHtml([
        [state.score, 'SCORE'], [state.turn, 'TURNS USED'],
        [state.stats.kills, 'FOES DEFEATED'], [standing + '/5', 'HEROES STANDING']
      ]) +
      squadCardsHtml() +
      '<div class="upgrade-row">' + picks.map(function (up, i) {
        return '<button data-act="upgrade" data-i="' + i + '" type="button">' +
          '<div class="ut">' + R.esc(up.title) + '</div>' +
          '<div class="ux">' + R.esc(up.text) + '</div></button>';
      }).join('') + '</div></div>';
  }

  function defeat() {
    state.phase = 'over';
    state.pending = null;
    state.overText = 'Squad wiped out.';
    SND.play('defeat');
    log('✕ The squad has fallen on ' + D.MISSIONS[state.missionIdx].name + '.', 'bad');
    state.overlayHtml =
      '<div class="sheet"><h2>SQUAD <span class="accent">FALLEN</span></h2>' +
      '<div class="sub">The cinder host holds ' + R.esc(D.MISSIONS[state.missionIdx].name) +
      '. Use cover, high ground, and Ana\'s healing — then try again.</div>' +
      statGridHtml([
        [state.score, 'SCORE'], [state.turn, 'TURN REACHED'],
        [state.stats.kills, 'FOES DEFEATED'], [(state.missionIdx + 1) + '/4', 'MISSION']
      ]) +
      squadCardsHtml() +
      '<button class="cta" data-act="restart-mission" type="button">↺ Retry Mission</button> ' +
      '<button class="cta" data-act="new-campaign" type="button">New Campaign</button></div>';
  }

  function checkEnd() {
    if (state.phase === 'over') return true;
    if (alive(heroes()).length === 0) { defeat(); return true; }
    var kind = D.MISSIONS[state.missionIdx].kind;
    if ((kind === 'rout' || kind === 'boss') && alive(foes()).length === 0) {
      completeMission(); return true;
    }
    if (kind === 'survive' && state.wave >= 3 && alive(foes()).length === 0) {
      completeMission(); return true;
    }
    return false;
  }

  function applyUpgrade(up) {
    state.mods[up.id]++;
    if (up.id === 'hp' && state.carry) {
      D.HEROES.forEach(function (h) { state.carry[h.type] += 2; });
    }
    log('⬆ Upgrade taken: ' + up.title, 'sys');
    SND.play('victory');
    loadMission(state.missionIdx + 1);
  }

  function restartMission() {
    if (state.snapshot) {
      state.score = state.snapshot.score;
      state.carry = state.snapshot.carry
        ? JSON.parse(JSON.stringify(state.snapshot.carry)) : null;
      state.stats = JSON.parse(JSON.stringify(state.snapshot.stats));
    }
    log('↺ Mission restarted.', 'sys');
    loadMission(state.missionIdx);
  }
  function newCampaign() {
    state.score = 0; state.carry = null;
    state.mods = { hp: 0, dmg: 0, move: 0, heal: 0, hit: 0, armor: 0 };
    state.stats = { kills: 0, damage: 0, heroesLost: 0, turnsTotal: 0 };
    state.log = [];
    loadMission(0);
  }

  /* ---------- enemy AI ---------- */
  function foeTarget(foe) {
    var best = null, bestScore = Infinity;
    alive(heroes()).forEach(function (h) {
      var s = dist(foe.x, foe.y, h.x, h.y) * 2 + h.hp * 0.35
        - (h.type === 'medic' ? 6 : 0) - (h.hp <= 8 ? 5 : 0);
      if (s < bestScore) { bestScore = s; best = h; }
    });
    return best;
  }
  function foeAttackChoice(foe) {
    var inReach = alive(heroes()).filter(function (h) { return inRange(foe, h.x, h.y); });
    if (!inReach.length) return null;
    inReach.sort(function (a, b) {
      return (a.hp - (a.type === 'medic' ? 6 : 0)) - (b.hp - (b.type === 'medic' ? 6 : 0));
    });
    return inReach[0];
  }
  async function foeMove(foe, target) {
    var reach = reachable(foe);
    var ranged = foe.range[1] > 1;
    var bestKey = key(foe.x, foe.y), bestScore = Infinity;
    for (var k in reach.dist) {
      if (reach.dist[k] > foe.move) continue;
      var p = k.split(','), x = +p[0], y = +p[1];
      var d = dist(x, y, target.x, target.y);
      var score = ranged ? Math.abs(d - 3) * 3 + (d < foe.range[0] ? 8 : 0) : d * 3;
      var t = terrainAt(x, y);
      if (t.cover) score -= 2;
      if (ranged && t.key === 'high') score -= 2;
      if (t.key === 'ember') score += 6;
      score += reach.dist[k] * 0.05;
      if (score < bestScore) { bestScore = score; bestKey = k; }
    }
    var bp = bestKey.split(',');
    var path = pathTo(reach, foe, +bp[0], +bp[1]);
    for (var i = 0; i < path.length; i++) {
      foe.x = path[i][0]; foe.y = path[i][1];
      refresh();
      await sleep(95);
    }
    if (path.length) log(foe.glyph + ' ' + foe.name + ' advances toward ' + target.name + '.', '');
  }

  async function enemyPhase() {
    var order = alive(foes()).sort(function (a, b) { return b.init - a.init; });
    for (var i = 0; i < order.length; i++) {
      var foe = order[i];
      if (state.phase !== 'enemy') return;
      if (!foe.alive) continue;
      state.actingId = foe.id;
      state.cursor = { x: foe.x, y: foe.y };
      refresh();
      await sleep(240);
      var guard = 0;
      while (foe.ap > 0 && foe.alive && state.phase === 'enemy' && guard++ < 3) {
        var victim = foeAttackChoice(foe);
        if (victim) {
          foe.ap--;
          resolveHit(foe, victim);
          refresh();
          await sleep(420);
          if (checkEnd()) { state.actingId = null; refresh(); return; }
        } else {
          var target = foeTarget(foe);
          if (!target) break;
          foe.ap--;
          await foeMove(foe, target);
          refresh();
          await sleep(160);
        }
      }
    }
    state.actingId = null;
  }

  function emberDamage(side) {
    alive(state.units.filter(function (u) { return u.side === side; })).forEach(function (u) {
      if (terrainAt(u.x, u.y).key === 'ember') {
        log('♨ Ember vent burns ' + u.name + ' for 2.', side === 'hero' ? 'bad' : 'good');
        applyDamage(null, u, 2);
      }
    });
  }

  async function endTurn() {
    if (state.phase !== 'player') return;
    state.pending = null;
    emberDamage('hero');
    if (checkEnd()) { refresh(); return; }
    var m = D.MISSIONS[state.missionIdx];
    if (m.kind === 'seize') {
      var holder = alive(heroes()).filter(function (h) {
        return terrainAt(h.x, h.y).key === 'beacon';
      })[0];
      if (holder) {
        state.beaconCharge++;
        state.score += 150;
        log('✺ Beacon charge ' + state.beaconCharge + '/2 — ' + holder.name + ' holds it!', 'sys');
        if (state.beaconCharge >= 2) { completeMission(); refresh(); return; }
      }
    }
    state.phase = 'enemy';
    alive(foes()).forEach(function (f) { f.ap = 2; });
    log('— Foe turn ' + state.turn + ' —', 'sys');
    SND.play('turn');
    refresh();
    await enemyPhase();
    if (state.phase === 'over') { refresh(); return; }
    emberDamage('foe');
    if (checkEnd()) { refresh(); return; }

    state.turn++;
    if (m.kind === 'survive') {
      if (state.turn > 3) { completeMission(); refresh(); return; }
      if (state.turn === 2 || state.turn === 3) {
        state.wave = state.turn;
        m.waves[state.turn - 2].forEach(function (f) {
          if (!unitAt(f[1], f[2])) state.units.push(makeFoe(f[0], f[1], f[2]));
        });
        log('⚠ Wave ' + state.wave + '/3 lands on the causeway!', 'bad');
        SND.play('turn');
      }
    }
    state.phase = 'player';
    state.dashUsed = false;
    alive(heroes()).forEach(function (h) { h.ap = 2; });
    var first = alive(heroes())[0];
    if (first) { state.selectedId = first.id; state.cursor = { x: first.x, y: first.y }; }
    log('— Your turn ' + state.turn + ' —', 'sys');
    SND.play('turn');
    refresh();
  }

  /* ---------- input ---------- */
  function selectHero(h) {
    state.selectedId = h.id;
    state.cursor = { x: h.x, y: h.y };
    state.pending = null;
    SND.play('select');
    refresh();
  }

  function tileAction(x, y) {
    if (state.phase !== 'player' || state.overlayHtml) return;
    state.cursor = { x: x, y: y };
    var u = selected();
    var clicked = unitAt(x, y);

    if (state.pending && state.pending.x === x && state.pending.y === y) {
      confirmPending(); return;
    }
    if (clicked && clicked.side === 'hero') {
      if (u && u.heal && u.ap > 0 && clicked.hp < clicked.maxHp &&
          dist(u.x, u.y, x, y) <= u.healRange) {
        setPendingHeal(u, clicked); return;
      }
      selectHero(clicked); return;
    }
    if (!u || u.side !== 'hero' || !u.alive || u.ap <= 0) { refresh(); return; }
    if (clicked && clicked.side === 'foe') {
      if (u.splash && inRange(u, x, y)) { setPendingSplash(u, x, y); return; }
      if (inRange(u, x, y)) { setPendingAttack(u, clicked); return; }
      state.forecastHtml = '<span class="big">' + clicked.glyph + ' ' + R.esc(clicked.name) +
        ' — HP ' + clicked.hp + '/' + clicked.maxHp + '</span><br>' + R.esc(clicked.note || '') +
        '<br><span class="muted">Out of ' + R.esc(u.name) + '\'s range (' + u.range[0] + '–' +
        maxRange(u) + '). Move closer or pick another hero.</span>';
      refresh(); return;
    }
    if (u.splash && inRange(u, x, y)) {
      var anyFoe = splashFootprint(x, y).some(function (p) {
        var t = unitAt(p[0], p[1]);
        return t && t.side === 'foe';
      });
      if (anyFoe) { setPendingSplash(u, x, y); return; }
    }
    if (state.moveTiles[key(x, y)] != null) {
      state.pending = null;
      moveHero(u, x, y); return;
    }
    refresh();
  }

  function cycleHero() {
    var hs = alive(heroes());
    if (!hs.length) return;
    var idx = hs.findIndex(function (h) { return h.id === state.selectedId; });
    for (var i = 1; i <= hs.length; i++) {
      var cand = hs[(idx + i) % hs.length];
      if (cand.ap > 0 || i === hs.length) { selectHero(cand); return; }
    }
  }

  function toggleHelp(force) {
    if (state.helpOpen || force === false) {
      state.helpOpen = false;
      state.overlayHtml = state.prevOverlay;
      state.prevOverlay = null;
    } else {
      state.prevOverlay = state.overlayHtml;
      state.helpOpen = true;
      state.overlayHtml =
        '<div class="sheet"><h2>HOW TO <span class="accent">PLAY</span></h2>' +
        '<div class="sub">2 AP per hero: move, attack or heal, in any order. Forecast first, then confirm.</div>' +
        '<table class="help-table">' +
        '<tr><td>Click / Enter</td><td>Move to teal tile · aim at rust-bracketed foe · confirm</td></tr>' +
        '<tr><td>Arrows / WASD</td><td>Move the yellow cursor</td></tr>' +
        '<tr><td>Tab · 1–5</td><td>Cycle / pick a hero</td></tr>' +
        '<tr><td>E</td><td>End turn (foes then move and attack)</td></tr>' +
        '<tr><td>Esc</td><td>Cancel aim / close help</td></tr>' +
        '<tr><td>H · M · R</td><td>Help · mute · restart mission</td></tr>' +
        '</table>' +
        '<div class="sub">Ashwood &amp; ruins: cover −2 damage. High ground: +1 range, +2 ranged damage.<br>' +
        'Brine is impassable. Ember vents burn for 2 at turn end. Foes hunt your Medic — guard Ana!</div>' +
        '<button class="cta" data-act="close-help" type="button">Back to battle</button></div>';
    }
    refresh();
  }

  function bindInput() {
    var canvas = document.getElementById('board');
    canvas.addEventListener('click', function (ev) {
      SND.unlock();
      var rect = canvas.getBoundingClientRect();
      var x = Math.floor((ev.clientX - rect.left) / rect.width * COLS);
      var y = Math.floor((ev.clientY - rect.top) / rect.height * ROWS);
      if (inBounds(x, y)) tileAction(x, y);
    });
    document.getElementById('btn-confirm').addEventListener('click', function () { SND.unlock(); confirmPending(); });
    document.getElementById('btn-end').addEventListener('click', function () { SND.unlock(); endTurn(); });
    document.getElementById('btn-dash').addEventListener('click', function () {
      var u = selected();
      if (u && u.type === 'scout' && !state.dashUsed && state.phase === 'player') {
        state.dashUsed = true; u.ap++;
        floater(u.x, u.y, 'DASH +1 AP', '#fde68a');
        log('➤ Fen Lark dashes — +1 AP!', 'good');
        SND.play('move');
        refresh();
      }
    });
    document.getElementById('btn-help').addEventListener('click', function () { toggleHelp(); });
    document.getElementById('btn-mute').addEventListener('click', function () { SND.toggleMute(); refresh(); });
    document.getElementById('btn-restart').addEventListener('click', function () {
      if (state.phase !== 'enemy') restartMission();
    });
    document.getElementById('overlay').addEventListener('click', function (ev) {
      var btn = ev.target.closest ? ev.target.closest('[data-act]') : null;
      if (!btn) return;
      SND.unlock();
      var act = btn.getAttribute('data-act');
      if (act === 'upgrade') applyUpgrade(state.pendingUpgrades[+btn.getAttribute('data-i')]);
      else if (act === 'restart-mission') restartMission();
      else if (act === 'new-campaign') newCampaign();
      else if (act === 'close-help') toggleHelp(false);
    });
    document.addEventListener('keydown', function (ev) {
      var k = ev.key.toLowerCase();
      if (k === 'tab') { ev.preventDefault(); if (state.phase === 'player') cycleHero(); return; }
      if (k === 'h') { toggleHelp(); return; }
      if (k === 'm') { SND.toggleMute(); refresh(); return; }
      if (state.helpOpen) { if (k === 'escape') toggleHelp(false); return; }
      if (k === 'escape') { state.pending = null; refresh(); return; }
      if (state.phase !== 'player' || state.overlayHtml) return;
      var c = state.cursor;
      if (k === 'arrowleft' || k === 'a') c.x = Math.max(0, c.x - 1);
      else if (k === 'arrowright' || k === 'd') c.x = Math.min(COLS - 1, c.x + 1);
      else if (k === 'arrowup' || k === 'w') c.y = Math.max(0, c.y - 1);
      else if (k === 'arrowdown' || k === 's') c.y = Math.min(ROWS - 1, c.y + 1);
      else if (k === 'enter' || k === ' ') { ev.preventDefault(); tileAction(c.x, c.y); return; }
      else if (k === 'e') { endTurn(); return; }
      else if (k === 'r') { restartMission(); return; }
      else if (k >= '1' && k <= '5') {
        var h = heroes()[+k - 1];
        if (h && h.alive) selectHero(h);
        return;
      } else return;
      ev.preventDefault();
      refresh();
    });
  }

  /* ---------- deterministic screenshot poses ---------- */
  function place(unit, x, y, hp, ap) {
    unit.x = x; unit.y = y;
    if (hp != null) unit.hp = hp;
    if (ap != null) unit.ap = ap;
    unit.alive = unit.hp > 0;
  }
  function poseLog(lines) {
    state.log = lines.map(function (l) { return { text: l[0], cls: l[1] || '' }; });
  }

  function setupPose(name) {
    if (name === 'start') {
      // COVER: mission 2 mid-battle, Archer on high ground aiming at a Lancer,
      // Scout holding the beacon, move + attack highlights and forecast all live.
      loadMission(1);
      state.turn = 3; state.score = 1240; state.beaconCharge = 1;
      state.stats = { kills: 8, damage: 96, heroesLost: 0, turnsTotal: 4 };
      var h = heroes(), f = foes();
      place(h[0], 4, 3, 26, 2);          // Mara by the beacon
      place(h[1], 5, 0, 19, 2);          // Ilya on high ground
      place(h[2], 3, 5, 20, 1);          // Sable
      place(h[3], 2, 4, 24, 2);          // Ana
      place(h[4], 5, 3, 17, 0);          // Fen ON the beacon
      place(f[0], 8, 1, 11);             // lancer (target, dist 4 = 3+1 high)
      place(f[1], 10, 2, 12);            // hexer
      place(f[2], 7, 3, 24);             // bulwark in ashwood cover
      place(f[3], 8, 5, 14);             // husk
      place(f[4], 9, 6, 16);             // lancer
      place(f[5], 10, 4, 9);             // hexer, wounded
      place(f[6], 9, 0, 14);             // husk
      state.selectedId = h[1].id;
      state.cursor = { x: 8, y: 1 };
      poseLog([
        ['— Your turn 3 —', 'sys'],
        ['✺ Beacon charge 1/2 — Fen Lark holds it!', 'sys'],
        ['⚔ Mara Voss hits Bulwark for 6 (74%).', 'good'],
        ['✚ Ana Pell heals Fen Lark for 7.', 'good'],
        ['† Lancer hits Fen Lark for 5 (85%).', 'bad'],
        ['▲ Ilya Quill claims high ground (+1 range).', '']
      ]);
      floater(7, 3, '−6', '#fdba74');
      floater(5, 3, '+7 HP', '#4ade80');
      refresh();
      setPendingAttack(h[1], f[0]);
    } else if (name === 'play') {
      // Mage Cinder Nova aimed into a pack of 4 foes on mission 3, wave 2.
      loadMission(2);
      state.turn = 2; state.wave = 2; state.score = 1680;
      state.stats = { kills: 13, damage: 171, heroesLost: 0, turnsTotal: 9 };
      var hh = heroes(), ff = foes();
      place(hh[0], 4, 2, 28, 2);
      place(hh[1], 3, 1, 22, 2);
      place(hh[2], 5, 3, 16, 2);         // Sable in the ruins
      place(hh[3], 3, 5, 21, 2);
      place(hh[4], 5, 5, 24, 1);
      place(ff[0], 8, 2, 10);            // wraith in blast
      place(ff[1], 8, 3, 19);            // brute, blast centre
      place(ff[2], 9, 3, 12);            // spitter in blast
      place(ff[3], 8, 4, 8);             // stinger in blast
      state.units.push(makeFoe('hexer', 10, 3));
      state.units.push(makeFoe('husk', 9, 6));
      state.units.push(makeFoe('stinger', 10, 0));
      state.selectedId = hh[2].id;
      state.cursor = { x: 8, y: 3 };
      poseLog([
        ['⚠ Wave 2/3 lands on the causeway!', 'bad'],
        ['◐ Wraith hits Sable Rook for 7 (85%).', 'bad'],
        ['⚔ Mara Voss hits Brute for 7 (88%).', 'good'],
        ['➶ Ilya Quill misses Spitter (74% to hit).', ''],
        ['✚ Ana Pell heals Mara Voss for 4.', 'good'],
        ['✦ Sable Rook aims a Cinder Nova…', 'sys']
      ]);
      floater(8, 3, '−7', '#fdba74');
      floater(5, 3, '−7', '#fca5a5');
      refresh();
      setPendingSplash(hh[2], 8, 3);
    } else if (name === 'return') {
      // Mission 2 complete: upgrade choices, squad cards, stats.
      loadMission(1);
      state.turn = 5; state.score = 1710; state.beaconCharge = 2;
      state.stats = { kills: 11, damage: 148, heroesLost: 0, turnsTotal: 4 };
      var hr = heroes(), fr = foes();
      place(hr[0], 4, 3, 22); place(hr[1], 5, 0, 15); place(hr[2], 3, 5, 12);
      place(hr[3], 2, 4, 24); place(hr[4], 5, 3, 9);
      fr.forEach(function (foe, i) { place(foe, 9, i % 7, i < 4 ? 0 : 6); });
      state.selectedId = hr[4].id;
      state.cursor = { x: 5, y: 3 };
      poseLog([
        ['✺ Beacon charge 2/2 — Fen Lark holds it!', 'sys'],
        ['★ Mission complete: Seize the Beacon.', 'sys']
      ]);
      completeMission();
      refresh();
    } else if (name === 'end') {
      // Campaign victory summary over the mission 4 board.
      loadMission(3);
      state.turn = 6; state.score = 4380;
      state.stats = { kills: 27, damage: 402, heroesLost: 1, turnsTotal: 12 };
      var he = heroes(), fe = foes();
      place(he[0], 7, 3, 18); place(he[1], 5, 0, 14); place(he[2], 6, 5, 0);
      place(he[3], 6, 2, 20); place(he[4], 8, 4, 11);
      fe.forEach(function (foe, i) { place(foe, 9, i, 0); });
      state.selectedId = he[0].id;
      state.cursor = { x: 7, y: 3 };
      poseLog([
        ['♛ Captain Vey is destroyed! +500 score', 'good'],
        ['★ Campaign victory!', 'sys']
      ]);
      completeMission();
      refresh();
    }
  }

  /* ---------- boot ---------- */
  function fitStage() {
    var s = Math.min(window.innerWidth / 1280, window.innerHeight / 800);
    document.getElementById('stage').style.transform =
      'translate(-50%, -50%) scale(' + s + ')';
  }
  function loop() {
    R.draw(state);
    requestAnimationFrame(loop);
  }

  R.buildLegend();
  bindInput();
  if (SHOT === 'start' || SHOT === 'play' || SHOT === 'return' || SHOT === 'end') {
    setupPose(SHOT);
  } else {
    loadMission(0);
  }
  fitStage();
  window.addEventListener('resize', fitStage);
  refresh();
  requestAnimationFrame(loop);
})();
