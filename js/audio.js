/* ============================================================
 * Pixel Sudoku Quest - 8-bit 音效引擎
 * 使用 Web Audio API 实时合成，零外部音频资源
 * ============================================================ */
(function (root) {
  'use strict';

  var ctx = null;
  var enabled = true;
  var master = null;

  function ensureCtx() {
    if (ctx) return ctx;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.16;
      master.connect(ctx.destination);
    } catch (e) { ctx = null; }
    return ctx;
  }

  function tone(freq, duration, type, volume, delay, slideTo) {
    if (!enabled) return;
    var ac = ensureCtx();
    if (!ac) return;
    if (ac.state === 'suspended') ac.resume();
    var t0 = ac.currentTime + (delay || 0);
    var osc = ac.createOscillator();
    var gain = ac.createGain();
    osc.type = type || 'square';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t0 + duration);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(volume || 0.5, t0 + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain); gain.connect(master);
    osc.start(t0); osc.stop(t0 + duration + 0.02);
  }

  function noise(duration, volume, delay) {
    if (!enabled) return;
    var ac = ensureCtx();
    if (!ac) return;
    var t0 = ac.currentTime + (delay || 0);
    var len = Math.floor(ac.sampleRate * duration);
    var buffer = ac.createBuffer(1, len, ac.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = ac.createBufferSource(); src.buffer = buffer;
    var gain = ac.createGain(); gain.gain.value = volume || 0.35;
    src.connect(gain); gain.connect(master);
    src.start(t0);
  }

  var SFX = {
    click: function () { tone(620, 0.05, 'square', 0.25); },
    select: function () { tone(880, 0.04, 'square', 0.18); },
    correct: function () { tone(660, 0.07, 'square', 0.4); tone(990, 0.11, 'square', 0.35, 0.06); },
    combo: function (n) {
      var base = 520 + Math.min(n, 12) * 55;
      tone(base, 0.07, 'square', 0.4);
      tone(base * 1.5, 0.1, 'square', 0.35, 0.055);
    },
    error: function () { tone(200, 0.22, 'sawtooth', 0.45, 0, 90); noise(0.12, 0.2); },
    slash: function () { noise(0.14, 0.3); tone(1200, 0.1, 'square', 0.25, 0, 300); },
    coin: function () { tone(988, 0.06, 'square', 0.35); tone(1319, 0.12, 'square', 0.3, 0.05); },
    hint: function () { tone(523, 0.08, 'triangle', 0.35); tone(784, 0.1, 'triangle', 0.3, 0.07); tone(1047, 0.14, 'triangle', 0.3, 0.15); },
    bomb: function () { noise(0.35, 0.5); tone(160, 0.4, 'sawtooth', 0.5, 0, 40); },
    freeze: function () { tone(1200, 0.3, 'sine', 0.3, 0, 400); tone(900, 0.35, 'triangle', 0.25, 0.05, 200); },
    note: function () { tone(740, 0.05, 'triangle', 0.25); },
    win: function () {
      [523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(f, 0.18, 'square', 0.4, i * 0.11); });
    },
    lose: function () {
      [392, 330, 262, 196].forEach(function (f, i) { tone(f, 0.28, 'sawtooth', 0.4, i * 0.16); });
    },
    star: function () { tone(1047, 0.1, 'square', 0.4); tone(1568, 0.16, 'square', 0.35, 0.08); },
    achieve: function () {
      [659, 784, 988, 1319].forEach(function (f, i) { tone(f, 0.14, 'triangle', 0.4, i * 0.09); });
    },
    levelup: function () {
      [440, 554, 659, 880].forEach(function (f, i) { tone(f, 0.12, 'square', 0.35, i * 0.08); });
    }
  };

  root.Sound = {
    play: function (name, arg) { if (SFX[name]) SFX[name](arg); },
    setEnabled: function (v) { enabled = !!v; if (enabled) ensureCtx(); },
    isEnabled: function () { return enabled; },
    unlock: function () { var ac = ensureCtx(); if (ac && ac.state === 'suspended') ac.resume(); }
  };
})(window);
