// Saltcinder Tactics — tiny WebAudio synth. No assets, safe when audio is blocked.
(function () {
  'use strict';
  var ctx = null;
  var muted = false;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    } catch (e) { ctx = null; }
    return ctx;
  }

  function tone(freq, dur, type, vol, slideTo, delay) {
    if (muted) return;
    var ac = ensure();
    if (!ac) return;
    try {
      var t0 = ac.currentTime + (delay || 0);
      var osc = ac.createOscillator();
      var gain = ac.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
      gain.gain.setValueAtTime(vol || 0.12, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      osc.connect(gain); gain.connect(ac.destination);
      osc.start(t0); osc.stop(t0 + dur + 0.02);
    } catch (e) { /* audio is decoration; never break the game */ }
  }

  var SOUNDS = {
    select: function () { tone(660, 0.07, 'triangle', 0.08); },
    move:   function () { tone(220, 0.12, 'sine', 0.07, 330); },
    hit:    function () { tone(180, 0.16, 'square', 0.10, 70); tone(90, 0.2, 'sawtooth', 0.06, 50); },
    miss:   function () { tone(520, 0.14, 'sine', 0.06, 240); },
    heal:   function () { tone(523, 0.14, 'sine', 0.09); tone(784, 0.2, 'sine', 0.09, null, 0.1); },
    death:  function () { tone(300, 0.4, 'sawtooth', 0.08, 60); },
    turn:   function () { tone(392, 0.1, 'triangle', 0.08); tone(587, 0.14, 'triangle', 0.08, null, 0.09); },
    victory: function () {
      [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.28, 'triangle', 0.11, null, i * 0.13); });
    },
    defeat: function () {
      [392, 330, 262, 196].forEach(function (f, i) { tone(f, 0.32, 'triangle', 0.10, null, i * 0.16); });
    }
  };

  window.SALT_SOUND = {
    play: function (name) { if (SOUNDS[name]) SOUNDS[name](); },
    toggleMute: function () { muted = !muted; return muted; },
    isMuted: function () { return muted; },
    unlock: function () { ensure(); }
  };
})();
