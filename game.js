/* 单词开黑 · 单机试玩版
 * 三种「认出单词 = 放技能」的玩法：快斩 quick / 弹反 parry / 连斩 chain
 * 不用框架、不用外部资源，微信内置浏览器能直接开。
 */
(function () {
  'use strict';

  var WORDS = window.WORDS;
  var $ = function (id) { return document.getElementById(id); };
  var reduceMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------------- 数值（改手感先改这里） ----------------
  var CFG = {
    dur: 180,            // 一局秒数
    deckSize: 10,        // 每局抽几个词
    heroMax: 120,
    enemyDmg: 9,         // 敌人蓄满一次打多少
    chargeTime: [10, 8.5, 7], // 三个形态各多少秒蓄满
    push: { perfect: 0.3, good: 0.22, hit: 0.15, weak: 0 }, // 认对把敌人的蓄力往回推多少
    mult: { perfect: 1.5, good: 1.2, hit: 1.0, weak: 0.4 },
    ultEvery: 10,        // 连对几个放大招
    modes: {
      quick: { name: '快斩', enemyMax: 3500, base: 42, fast: function () { return 1.3; }, ok: function () { return 2.4; } },
      parry: { name: '弹反', enemyMax: 4200, base: 58, fast: function () { return 1.6; }, ok: function () { return 2.8; },
        fall: [5, 4.4, 3.8], hintAt: 2.0 },
      chain: { name: '连斩', enemyMax: 5000, base: 0, baseFor: function (n) { return 40 + 12 * n; },
        fast: function (n) { return 0.9 + 0.55 * n; }, ok: function (n) { return 1.9 + 0.9 * n; } }
    }
  };

  // ---------------- 小工具 ----------------
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function restartAnim(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
  function fmtTime(s) { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }
  function buzz(ms) { if (navigator.vibrate) { try { navigator.vibrate(ms); } catch (e) {} } }
  var hasPointer = !!window.PointerEvent;
  function onPress(el, fn) {
    if (hasPointer) el.addEventListener('pointerdown', function (e) { if (e.button > 0) return; e.preventDefault(); fn(e); });
    else { el.addEventListener('touchstart', function (e) { e.preventDefault(); fn(e); }, { passive: false }); el.addEventListener('mousedown', fn); }
  }
  function onTap(el, fn) { el.addEventListener('click', fn); }

  // 视口高度：微信里 100vh 会算上被工具栏挡住的部分
  function setVH() { document.documentElement.style.setProperty('--vh', (window.innerHeight * 0.01) + 'px'); resizeFx(); }
  window.addEventListener('resize', setVH);
  // 挡住微信里下拉露出「网页由…提供」和回弹
  document.addEventListener('touchmove', function (e) { if (!e.target.closest || !e.target.closest('.word-list')) e.preventDefault(); }, { passive: false });

  // ---------------- 声音 ----------------
  var AC = window.AudioContext || window.webkitAudioContext;
  var ac = null, master = null, noiseBuf = null, buffers = {};
  var soundOn = store.get('sound', true);

  function unlockAudio() {
    if (!AC) return;
    if (!ac) {
      try { ac = new AC(); } catch (e) { return; }
      master = ac.createGain(); master.gain.value = soundOn ? 0.9 : 0; master.connect(ac.destination);
      WORDS.forEach(function (w) {
        fetch(w.audio).then(function (r) { return r.arrayBuffer(); })
          .then(function (ab) { return new Promise(function (res, rej) { ac.decodeAudioData(ab, res, rej); }); })
          .then(function (buf) { buffers[w.en] = buf; })
          .catch(function () {});
      });
    }
    if (ac.state === 'suspended') ac.resume();
    var b = ac.createBuffer(1, 1, 22050), s = ac.createBufferSource(); s.buffer = b; s.connect(master); s.start(0);
  }
  function setSound(on) { soundOn = on; store.set('sound', on); if (master) master.gain.value = on ? 0.9 : 0; $('btn-sound').textContent = '声音：' + (on ? '开' : '关'); }

  function playWord(w) {
    if (!soundOn) return false;
    if (ac && buffers[w.en]) {
      var s = ac.createBufferSource(); s.buffer = buffers[w.en];
      var g = ac.createGain(); g.gain.value = 1.3; s.connect(g); g.connect(master); s.start(0);
      return true;
    }
    try { var a = new Audio(w.audio); a.play(); return true; } catch (e) { return false; }
  }

  function env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  function osc(type, f0, f1, t, dur, peak) {
    var o = ac.createOscillator(), g = ac.createGain(); o.type = type;
    o.frequency.setValueAtTime(f0, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    env(g, t, 0.005, peak, dur); o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
  }
  function noise(t, dur, peak, ftype, f0, f1, q) {
    if (!noiseBuf) { noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.6, ac.sampleRate); var d = noiseBuf.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    var s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noiseBuf; f.type = ftype; f.Q.value = q || 1; f.frequency.setValueAtTime(f0, t); if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    env(g, t, 0.004, peak, dur); s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + dur + 0.05);
  }
  function sfx(type, k) {
    if (!ac || !soundOn) return;
    var t = ac.currentTime;
    switch (type) {
      case 'slash': noise(t, 0.14, 0.5, 'bandpass', 5000, 700, 1.4); break;
      case 'hit': osc('sine', 160, 45, t, 0.18, 0.8); noise(t, 0.08, 0.35, 'lowpass', 1800, 300); break;
      case 'crit': osc('sine', 170, 40, t, 0.22, 0.9); noise(t, 0.1, 0.45, 'lowpass', 2400, 300); osc('triangle', 1320, 0, t + 0.02, 0.25, 0.12); osc('triangle', 1980, 0, t + 0.05, 0.3, 0.08); break;
      case 'wrong': osc('square', 150, 110, t, 0.12, 0.06); break;
      case 'warn': osc('sine', 660, 0, t, 0.06, 0.08); break;
      case 'enemy': noise(t, 0.35, 0.6, 'lowpass', 700, 120); osc('sawtooth', 95, 38, t, 0.3, 0.18); break;
      case 'parry': osc('triangle', 900, 1800, t, 0.12, 0.22); noise(t, 0.08, 0.2, 'highpass', 3000); break;
      case 'tile': osc('triangle', 520 * Math.pow(1.19, k || 0), 0, t, 0.08, 0.12); break;
      case 'ult': osc('sawtooth', 180, 1400, t, 0.4, 0.12); noise(t, 0.4, 0.3, 'bandpass', 400, 6000, 0.8); break;
      case 'tick': osc('sine', 880, 0, t, 0.06, 0.12); break;
      case 'go': osc('triangle', 1320, 0, t, 0.18, 0.16); break;
      case 'phase': osc('sawtooth', 80, 60, t, 0.6, 0.2); noise(t, 0.5, 0.3, 'lowpass', 400, 100); break;
      case 'win': [523, 659, 784, 1047].forEach(function (f, i) { osc('triangle', f, 0, t + i * 0.09, 0.3, 0.14); }); break;
      case 'lose': [392, 330, 262].forEach(function (f, i) { osc('triangle', f, 0, t + i * 0.14, 0.35, 0.12); }); break;
    }
  }

  // ---------------- 特效画布 ----------------
  var fx = $('fx'), ctx = fx.getContext('2d'), DPR = Math.min(window.devicePixelRatio || 1, 2);
  var parts = [], slashes = [], rings = [];
  function resizeFx() {
    var r = $('arena').getBoundingClientRect();
    fx.width = Math.max(1, r.width * DPR); fx.height = Math.max(1, r.height * DPR);
  }
  function burst(x, y, n, color, speed) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, v = (0.4 + Math.random()) * (speed || 260);
      parts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: 0, max: 0.35 + Math.random() * 0.3, color: color, size: 1.5 + Math.random() * 2.5 });
    }
  }
  function slash(x, y, angle, len, color, width) { slashes.push({ x: x, y: y, a: angle, len: len, life: 0, max: 0.22, color: color, w: width || 10 }); }
  function ring(x, y, color, r1) { rings.push({ x: x, y: y, r: 6, r1: r1 || 90, life: 0, max: 0.35, color: color }); }
  function drawFx(dt) {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, fx.width, fx.height);
    ctx.globalCompositeOperation = 'lighter';
    for (var i = slashes.length - 1; i >= 0; i--) {
      var s = slashes[i]; s.life += dt; var p = s.life / s.max; if (p >= 1) { slashes.splice(i, 1); continue; }
      var grow = Math.min(1, p * 3), fade = 1 - Math.max(0, (p - 0.3) / 0.7);
      var dx = Math.cos(s.a) * s.len / 2, dy = Math.sin(s.a) * s.len / 2;
      var x0 = s.x - dx, y0 = s.y - dy, x1 = s.x - dx + dx * 2 * grow, y1 = s.y - dy + dy * 2 * grow;
      ctx.lineCap = 'round';
      ctx.strokeStyle = s.color; ctx.globalAlpha = 0.5 * fade; ctx.lineWidth = s.w * 1.8; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      ctx.strokeStyle = '#fff'; ctx.globalAlpha = fade; ctx.lineWidth = s.w * 0.35; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    }
    for (i = rings.length - 1; i >= 0; i--) {
      var r = rings[i]; r.life += dt; p = r.life / r.max; if (p >= 1) { rings.splice(i, 1); continue; }
      ctx.globalAlpha = 1 - p; ctx.strokeStyle = r.color; ctx.lineWidth = 3 * (1 - p) + 1;
      ctx.beginPath(); ctx.arc(r.x, r.y, r.r + (r.r1 - r.r) * (1 - Math.pow(1 - p, 3)), 0, Math.PI * 2); ctx.stroke();
    }
    for (i = parts.length - 1; i >= 0; i--) {
      var q = parts[i]; q.life += dt; p = q.life / q.max; if (p >= 1) { parts.splice(i, 1); continue; }
      q.vx *= 0.9; q.vy = q.vy * 0.9 + 400 * dt; q.x += q.vx * dt; q.y += q.vy * dt;
      ctx.globalAlpha = 1 - p; ctx.fillStyle = q.color; ctx.fillRect(q.x - q.size / 2, q.y - q.size / 2, q.size, q.size);
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }

  // ---------------- 页面切换 ----------------
  function show(id) {
    ['home', 'battle', 'result'].forEach(function (s) { $(s).classList.toggle('is-active', s === id); });
  }

  var mode = store.get('mode', 'quick');
  var modeBtns = document.querySelectorAll('.mode');
  function pickMode(m) {
    mode = m; store.set('mode', m);
    for (var i = 0; i < modeBtns.length; i++) modeBtns[i].setAttribute('aria-checked', modeBtns[i].getAttribute('data-mode') === m ? 'true' : 'false');
  }
  for (var mi = 0; mi < modeBtns.length; mi++) (function (b) { onTap(b, function () { pickMode(b.getAttribute('data-mode')); }); })(modeBtns[mi]);
  pickMode(mode);

  function refreshHomeNote() {
    var prev = store.get('wrongWords', []);
    $('home-note').textContent = prev.length
      ? '上局错的 ' + prev.length + ' 个词，这局会多出几次'
      : '临时词表：初一上 16 个词，每局抽 10 个，约 3 分钟';
  }
  refreshHomeNote();

  // ---------------- 战斗状态 ----------------
  var S = null;
  var arena = $('arena'), enemyEl = $('enemy'), heroEl = $('hero');

  function newState() {
    var M = CFG.modes[mode];
    var prev = store.get('wrongWords', []);
    var prevWords = WORDS.filter(function (w) { return prev.indexOf(w.en) >= 0; }).slice(0, 5);
    var rest = shuffle(WORDS.filter(function (w) { return prevWords.indexOf(w) < 0; }));
    var deck = prevWords.concat(rest).slice(0, CFG.deckSize);
    // 上局错的词：多放一份进牌堆，出现得更多
    return {
      M: M, mode: mode, t: 0, running: false, paused: false, over: false,
      enemyHp: M.enemyMax, heroHp: CFG.heroMax, charge: 0, phase: 0, windup: false,
      combo: 0, maxCombo: 0, hitstop: 0, shake: null, tasks: [],
      deck: deck, extra: prevWords.slice(), bag: [], retry: [], last: null,
      prompts: 0, rightFirst: 0, wrong: {}, cur: null
    };
  }
  function later(sec, fn) { S.tasks.push({ at: S.t + sec, fn: fn }); }

  function nextWord() {
    for (var i = 0; i < S.retry.length; i++) S.retry[i].due--;
    for (i = 0; i < S.retry.length; i++) {
      if (S.retry[i].due <= 0 && S.retry[i].w !== S.last) { var r = S.retry.splice(i, 1)[0]; S.last = r.w; return r.w; }
    }
    if (!S.bag.length) S.bag = shuffle(S.deck.concat(S.extra));
    var w = S.bag.shift();
    if (w === S.last && S.bag.length) { S.bag.push(w); w = S.bag.shift(); }
    S.last = w; return w;
  }
  function others(w, n) { return shuffle(WORDS.filter(function (x) { return x !== w; })).slice(0, n); }
  function markWrong(w) {
    if (S.cur && S.cur.missed) return;
    if (S.cur) S.cur.missed = true;
    S.wrong[w.en] = (S.wrong[w.en] || 0) + 1;
    S.retry.push({ w: w, due: 3 });
    if (S.combo) { S.combo = 0; renderCombo(); }
    sfx('wrong'); buzz(20);
  }
  function rating(rt, n) {
    var M = S.M;
    if (rt <= M.fast(n)) return 'perfect';
    if (rt <= M.ok(n)) return 'good';
    return 'hit';
  }

  // ---------------- 位置 ----------------
  function centerOf(el) { return { x: el.offsetLeft + el.offsetWidth / 2, y: el.offsetTop + el.offsetHeight / 2 }; }
  function enemyPos() { var c = centerOf(enemyEl); return { x: c.x, y: c.y + 4 }; }
  function heroPos() { var c = centerOf(heroEl); return { x: c.x + 6, y: c.y - 10 }; }

  // ---------------- 显示 ----------------
  function renderBars() {
    var e = clamp(S.enemyHp / S.M.enemyMax, 0, 1), h = clamp(S.heroHp / CFG.heroMax, 0, 1);
    $('enemy-fill').style.transform = 'scaleX(' + e + ')'; $('enemy-ghost').style.transform = 'scaleX(' + e + ')';
    $('hero-fill').style.transform = 'scaleX(' + h + ')'; $('hero-ghost').style.transform = 'scaleX(' + h + ')';
    $('enemy-hp-num').textContent = Math.max(0, Math.ceil(S.enemyHp));
    $('hero-hp-num').textContent = Math.max(0, Math.ceil(S.heroHp));
  }
  function renderCombo(pop) {
    $('combo-n').textContent = S.combo;
    $('combo').classList.toggle('is-on', S.combo >= 2);
    if (pop && S.combo >= 2) restartAnim($('combo-n'), 'pop');
  }
  var lastSec = -1;
  function renderTimer() {
    var left = CFG.dur - S.t, sec = Math.ceil(left);
    if (sec !== lastSec) { lastSec = sec; $('timer').textContent = fmtTime(left); $('timer').classList.toggle('is-low', left <= 30); }
  }
  function floater(x, y, html, cls) {
    var d = document.createElement('div'); d.className = 'dmg ' + (cls || '');
    d.innerHTML = html; d.style.left = (x + (Math.random() * 30 - 15)) + 'px'; d.style.top = y + 'px';
    $('floaters').appendChild(d);
    setTimeout(function () { d.remove(); }, 800);
  }
  var toastTimer = 0;
  function toast(html, ms) {
    var t = $('toast'); t.innerHTML = html; t.classList.add('is-on');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove('is-on'); }, ms || 1100);
  }
  function reveal(w) { toast('<b>' + w.en + '</b><span>' + w.zh + '</span>', 1200); }
  function shake(mag, dur) { if (reduceMotion) return; S.shake = { mag: mag, t: 0, dur: dur }; }
  function flash() { if (!reduceMotion) restartAnim($('flash'), 'is-on'); }

  // ---------------- 出招和伤害 ----------------
  var LABEL = { perfect: '神速', good: '迅捷', hit: '', weak: '' };

  // 认对之后统一走这里：算伤害、推回敌人蓄力、连击、大招
  function landHit(rt, n, opts) {
    opts = opts || {};
    var r = opts.weak ? 'weak' : rating(rt, n);
    if (opts.capGood && r === 'perfect') r = 'good';
    var base = S.M.baseFor ? S.M.baseFor(n) : S.M.base;
    if (!opts.weak) {
      S.combo++; S.maxCombo = Math.max(S.maxCombo, S.combo); renderCombo(true);
      if (S.cur && !S.cur.missed) S.rightFirst++;
    }
    var dmg = base * CFG.mult[r] * (1 + Math.min(S.combo, 10) * 0.03) * (0.92 + Math.random() * 0.16);
    S.charge = Math.max(0, S.charge - CFG.push[r]);
    return { dmg: Math.round(dmg), r: r, ult: !opts.weak && S.combo > 0 && S.combo % CFG.ultEvery === 0 };
  }

  function damageEnemy(dmg, r, label, x, y) {
    if (S.over) return;
    var p = enemyPos(); x = x == null ? p.x : x; y = y == null ? p.y : y;
    S.enemyHp -= dmg; renderBars();
    var crit = r === 'perfect' || r === 'ult';
    var cls = r === 'ult' ? 'ult' : crit ? 'crit' : r === 'weak' ? 'weak' : '';
    floater(x, y - 20, (label ? '<small>' + label + '</small>' : '') + dmg, cls);
    restartAnim(enemyEl, 'hurt');
    burst(x, y, crit ? 26 : 14, crit ? '#FFC84A' : '#FF4D6A', crit ? 340 : 240);
    burst(x, y, 8, '#34D1BF', 180);
    ring(x, y, crit ? '#FFC84A' : '#FF4D6A', crit ? 110 : 70);
    S.hitstop = crit ? 0.09 : 0.05;
    shake(crit ? 10 : 6, crit ? 0.22 : 0.16);
    sfx(crit ? 'crit' : 'hit'); buzz(crit ? 30 : 12);
    checkPhase();
    if (S.enemyHp <= 0) finish(true);
  }

  function heroDash() { restartAnim(heroEl, 'dash'); sfx('slash'); }

  function castUlt() {
    var p = enemyPos(), dmg = Math.round((S.M.baseFor ? S.M.baseFor(2) : S.M.base) * 5);
    later(0.25, function () {
      flash(); sfx('ult'); toast('<b>落羽</b><span>连对 ' + S.combo + ' 个</span>', 900);
      S.heroHp = Math.min(CFG.heroMax, S.heroHp + 15); renderBars();
      for (var i = 0; i < 5; i++) (function (i) {
        later(0.08 * i, function () { slash(p.x + (Math.random() * 40 - 20), p.y + (Math.random() * 40 - 20), Math.random() * Math.PI, 170, i % 2 ? '#FFC84A' : '#FF4D6A', 12); sfx('slash'); });
      })(i);
      later(0.45, function () { damageEnemy(dmg, 'ult', '落羽'); });
    });
  }

  function enemyAttack() {
    S.charge = 0; setWindup(false);
    var h = heroPos(), e = enemyPos();
    ring(e.x, e.y, '#34D1BF', 60);
    later(0.12, function () {
      hurtHero(CFG.enemyDmg, h);
    });
    sfx('enemy');
  }
  function hurtHero(dmg, h) {
    if (S.over) return;
    h = h || heroPos();
    S.heroHp -= dmg; renderBars();
    restartAnim(heroEl, 'hurt'); restartAnim($('vignette'), 'is-on');
    floater(h.x, h.y - 30, '-' + dmg, 'hurt');
    burst(h.x, h.y, 12, '#34D1BF', 220); ring(h.x, h.y, '#34D1BF', 80);
    shake(12, 0.26); buzz(60);
    if (S.heroHp <= 0) finish(false);
  }
  function setWindup(on) {
    if (S.windup === on) return;
    S.windup = on; enemyEl.classList.toggle('windup', on); $('charge-fill').parentNode.classList.toggle('is-hot', on);
    if (on) sfx('warn');
  }
  function checkPhase() {
    var ratio = S.enemyHp / S.M.enemyMax, ph = ratio <= 0.33 ? 2 : ratio <= 0.66 ? 1 : 0;
    if (ph > S.phase && S.enemyHp > 0) {
      S.phase = ph;
      enemyEl.classList.add('phase-' + (ph + 1));
      $('enemy-phase').textContent = ph === 1 ? '发狂' : '濒死反扑';
      later(0.3, function () { flash(); sfx('phase'); toast('<b>' + (ph === 1 ? '它发狂了' : '最后一口气') + '</b><span>蓄力变快</span>', 1200); shake(8, 0.3); });
    }
  }

  // ======================== 玩法一：快斩 ========================
  var qSkills = $('q-skills');
  var Quick = {
    next: function () {
      var w = nextWord(), opts = shuffle([w].concat(others(w, 3)));
      S.cur = { w: w, at: S.t, missed: false, done: false };
      var zh = $('q-zh'); zh.textContent = w.zh; restartAnim(zh, 'in');
      qSkills.innerHTML = '';
      opts.forEach(function (o) {
        var b = document.createElement('button'); b.className = 'skill'; b.textContent = o.en;
        onPress(b, function () { Quick.pick(o, b); });
        qSkills.appendChild(b);
      });
      qSkills.classList.remove('is-locked'); restartAnim(qSkills, 'in');
      S.prompts++;
    },
    pick: function (o, b) {
      var c = S.cur; if (!c || c.done || S.paused || !S.running) return;
      var w = c.w, rt = S.t - c.at;
      c.done = true; qSkills.classList.add('is-locked');
      if (o === w) {
        b.classList.add('is-right');
        var h = landHit(rt, 1); heroDash(); playWord(w);
        var p = enemyPos();
        later(0.1, function () { slash(p.x, p.y, -0.7 + Math.random() * 0.3, 150, '#FF4D6A', 12); damageEnemy(h.dmg, h.r, LABEL[h.r]); });
        if (h.ult) castUlt();
        later(h.ult ? 0.9 : 0.34, Quick.next);
      } else {
        b.classList.add('is-wrong');
        var kids = qSkills.children; for (var i = 0; i < kids.length; i++) if (kids[i].textContent === w.en) kids[i].classList.add('is-answer');
        markWrong(w); reveal(w); playWord(w);
        later(1.0, Quick.next);
      }
    },
    update: function () {
      var c = S.cur; if (!c || c.done) return;
      var rt = S.t - c.at, M = S.M, f = $('q-speed');
      f.style.transform = 'scaleX(' + clamp(1 - rt / M.ok(1), 0, 1) + ')';
      f.className = 'speed-fill ' + (rt <= M.fast(1) ? '' : rt <= M.ok(1) ? 't-good' : 't-hit');
    },
    clear: function () { qSkills.innerHTML = ''; }
  };

  // ======================== 玩法二：弹反 ========================
  var orbsEl = $('orbs');
  var Parry = {
    orbs: [],
    next: function () {
      var w = nextWord(), set = shuffle([w].concat(others(w, 2)));
      S.cur = { w: w, at: S.t, missed: false, done: false, hinted: !soundOn, stunUntil: 0 };
      var W = arena.clientWidth, laneW = (W - 16) / 3, e = enemyPos();
      Parry.clear();
      set.forEach(function (o, i) {
        var el = document.createElement('div'); el.className = 'orb'; el.textContent = o.en;
        el.style.width = (laneW - 8) + 'px'; if (o.en.length > 8) el.style.fontSize = '16px';
        var orb = { w: o, el: el, x: 8 + laneW * i + 4, y0: 8 + Math.random() * 28, sx: e.x - (laneW - 8) / 2, sy: e.y - 24, y: 0, state: 'fly' };
        onPress(el, function () { Parry.pick(orb); });
        orbsEl.appendChild(el); Parry.orbs.push(orb);
      });
      $('p-hint').innerHTML = S.cur.hinted ? w.zh + '<small>声音关着，看中文</small>' : '&nbsp;';
      later(0.15, function () { if (S.cur && S.cur.w === w) Parry.say(); });
      S.prompts++;
    },
    say: function () {
      if (!S.cur) return;
      playWord(S.cur.w);
      var b = $('p-listen'); b.classList.add('is-playing'); setTimeout(function () { b.classList.remove('is-playing'); }, 700);
    },
    pick: function (orb) {
      var c = S.cur; if (!c || c.done || S.paused || !S.running || orb.state !== 'fall' && orb.state !== 'fly') return;
      if (S.t < c.stunUntil) return;
      if (orb.w === c.w) {
        c.done = true; orb.state = 'back'; orb.bt = 0; orb.bx = orb.x; orb.by = orb.y;
        orb.el.classList.add('is-right');
        Parry.orbs.forEach(function (o) { if (o !== orb) { o.state = 'gone'; o.el.classList.add('is-gone'); } });
        var h = landHit(S.t - c.at, 1, { weak: c.missed, capGood: c.hinted && !soundOn ? false : c.hinted });
        sfx('parry'); heroDash();
        var p = enemyPos(), hx = orb.x + orb.el.offsetWidth / 2, hy = orb.y + 24;
        ring(hx, hy, '#FF4D6A', 50);
        later(0.2, function () { slash(p.x, p.y, 0.6, 120, '#FF4D6A', 10); damageEnemy(h.dmg, h.r, LABEL[h.r]); });
        if (h.ult) castUlt();
        later(h.ult ? 1.0 : 0.6, Parry.next);
      } else {
        orb.state = 'gone'; orb.el.classList.add('is-wrong');
        setTimeout(function () { orb.el.classList.add('is-gone'); }, 240);
        markWrong(c.w);
        c.stunUntil = S.t + 0.45; restartAnim(heroEl, 'stun'); setTimeout(function () { heroEl.classList.remove('stun'); }, 450);
        if (!c.hinted) { c.hinted = true; $('p-hint').textContent = c.w.zh; }
      }
    },
    update: function (dt) {
      var c = S.cur; if (!c) return;
      var el = S.t - c.at, fall = S.M.fall[S.phase], H = arena.clientHeight, bottom = H - 48 - 8;
      if (!c.done && !c.hinted && el >= S.M.hintAt) { c.hinted = true; $('p-hint').textContent = c.w.zh; }
      for (var i = 0; i < Parry.orbs.length; i++) {
        var o = Parry.orbs[i];
        if (o.state === 'fly' || o.state === 'fall') {
          if (el < 0.3) { var k = 1 - Math.pow(1 - el / 0.3, 3); o.y = o.sy + (o.y0 - o.sy) * k; var x = o.sx + (o.x - o.sx) * k; o.el.style.transform = 'translate(' + x + 'px,' + o.y + 'px) scale(' + (0.5 + 0.5 * k) + ')'; continue; }
          o.state = 'fall';
          var p = clamp((el - 0.3) / fall, 0, 1);
          o.y = o.y0 + (bottom - o.y0) * p * p * (3 - 2 * p) * 0.35 + (bottom - o.y0) * p * 0.65;
          o.el.style.transform = 'translate(' + o.x + 'px,' + o.y + 'px)';
          if (p >= 1 && !c.done) { Parry.timeout(); return; }
        } else if (o.state === 'back') {
          o.bt += dt; var q = clamp(o.bt / 0.2, 0, 1), e = enemyPos(), tx = e.x - o.el.offsetWidth / 2, ty = e.y - 24;
          o.el.style.transform = 'translate(' + (o.bx + (tx - o.bx) * q) + 'px,' + (o.by + (ty - o.by) * q) + 'px) scale(' + (1 - 0.5 * q) + ')';
          if (q >= 1) { o.state = 'gone'; o.el.classList.add('is-gone'); }
        }
      }
    },
    timeout: function () {
      var c = S.cur; c.done = true;
      Parry.orbs.forEach(function (o) {
        o.state = 'gone'; o.el.classList.add('is-gone');
        burst(o.x + o.el.offsetWidth / 2, o.y + 40, 8, '#34D1BF', 160);
      });
      markWrong(c.w); reveal(c.w);
      hurtHero(6);
      later(1.1, Parry.next);
    },
    clear: function () { Parry.orbs = []; orbsEl.innerHTML = ''; }
  };
  onTap($('p-listen'), function () { if (S && S.running && !S.paused) Parry.say(); });

  // ======================== 玩法三：连斩 ========================
  var tilesEl = $('c-tiles'), lineEl = $('c-line').querySelector('polyline');
  var Chain = {
    path: [], dragging: false, finger: null,
    next: function () {
      var w = nextWord(), n = w.chunks.length;
      var pool = [];
      shuffle(WORDS).forEach(function (o) { if (o !== w) o.chunks.forEach(function (ch) { if (w.chunks.indexOf(ch) < 0 && pool.indexOf(ch) < 0) pool.push(ch); }); });
      var chunks = w.chunks.map(function (ch, i) { return { text: ch, idx: i }; })
        .concat(shuffle(pool).slice(0, 6 - n).map(function (ch) { return { text: ch, idx: -1 }; }));
      S.cur = { w: w, at: S.t, missed: false, done: false, n: n };
      var zh = $('c-zh'); zh.textContent = w.zh; restartAnim(zh, 'in');
      Array.prototype.slice.call(tilesEl.querySelectorAll('.tile')).forEach(function (t) { t.remove(); });
      shuffle(chunks).forEach(function (ch) {
        var t = document.createElement('div'); t.className = 'tile'; t.textContent = ch.text; t._ch = ch;
        tilesEl.appendChild(t);
      });
      restartAnim(tilesEl, 'in');
      Chain.reset();
      S.prompts++;
    },
    reset: function () {
      Chain.path.forEach(function (t) { t.classList.remove('is-on'); });
      Chain.path = []; Chain.finger = null; Chain.renderBuilt(); Chain.renderLine();
    },
    renderBuilt: function () {
      var c = S.cur, html = '';
      if (!c) { $('c-built').innerHTML = ''; return; }
      for (var i = 0; i < c.n; i++) html += Chain.path[i] ? '<span>' + Chain.path[i]._ch.text + '</span>' : '<span class="ph"></span>';
      $('c-built').innerHTML = html;
    },
    renderLine: function () {
      var pts = Chain.path.map(function (t) { return (t.offsetLeft + t.offsetWidth / 2) + ',' + (t.offsetTop + t.offsetHeight / 2); });
      if (Chain.finger && Chain.dragging && pts.length) pts.push(Chain.finger.x + ',' + Chain.finger.y);
      lineEl.setAttribute('points', pts.join(' '));
    },
    tileAt: function (x, y) { var el = document.elementFromPoint(x, y); return el && el.closest ? el.closest('.tile') : null; },
    add: function (t) {
      var c = S.cur; if (!c || c.done || Chain.path.indexOf(t) >= 0) return;
      Chain.path.push(t); t.classList.add('is-on'); sfx('tile', Chain.path.length - 1); buzz(8);
      Chain.renderBuilt();
      var s = Chain.path.map(function (x) { return x._ch.text; }).join('');
      if (s === c.w.en) Chain.success();
      else if (c.w.en.indexOf(s) !== 0) Chain.fail(t);
    },
    success: function () {
      var c = S.cur; c.done = true; Chain.dragging = false; Chain.renderLine();
      var h = landHit(S.t - c.at, c.n, { weak: c.missed });
      heroDash(); playWord(c.w);
      var p = enemyPos(), each = Math.round(h.dmg / c.n);
      for (var i = 0; i < c.n; i++) (function (i) {
        later(0.08 + 0.11 * i, function () {
          slash(p.x + (Math.random() * 30 - 15), p.y + (Math.random() * 30 - 15), (i % 2 ? 0.8 : -0.8) + Math.random() * 0.3, 140, i === c.n - 1 ? '#FFC84A' : '#FF4D6A', 11);
          if (i > 0) sfx('slash');
          var last = i === c.n - 1;
          damageEnemy(last ? h.dmg - each * (c.n - 1) : each, last ? h.r : (h.r === 'weak' ? 'weak' : 'hit'), last ? LABEL[h.r] : '');
        });
      })(i);
      if (h.ult) castUlt();
      later((h.ult ? 0.9 : 0.35) + 0.11 * c.n, Chain.next);
    },
    fail: function (t) {
      var c = S.cur;
      t.classList.add('is-wrong');
      markWrong(c.w);
      Chain.dragging = false;
      // 把正确顺序标出来，让她照着划完，这一下伤害很低
      var tiles = tilesEl.querySelectorAll('.tile');
      for (var i = 0; i < tiles.length; i++) if (tiles[i]._ch.idx >= 0) {
        var s = document.createElement('span'); s.className = 'order'; s.textContent = tiles[i]._ch.idx + 1; tiles[i].appendChild(s);
      }
      Chain.reset();
      setTimeout(function () { t.classList.remove('is-wrong'); }, 260);
    },
    update: function () {},
    clear: function () { Array.prototype.slice.call(tilesEl.querySelectorAll('.tile')).forEach(function (t) { t.remove(); }); lineEl.setAttribute('points', ''); }
  };
  (function bindChain() {
    function local(x, y) { var r = tilesEl.getBoundingClientRect(); return { x: x - r.left, y: y - r.top }; }
    function down(x, y) {
      if (!S || !S.running || S.paused || !S.cur || S.cur.done || S.mode !== 'chain') return;
      Chain.dragging = true; var t = Chain.tileAt(x, y); if (t) Chain.add(t);
      Chain.finger = local(x, y); Chain.renderLine();
    }
    function move(x, y) {
      if (!Chain.dragging || !S.cur || S.cur.done) return;
      var t = Chain.tileAt(x, y); if (t) Chain.add(t);
      Chain.finger = local(x, y); Chain.renderLine();
    }
    function up() { Chain.dragging = false; Chain.finger = null; Chain.renderLine(); }
    if (hasPointer) {
      tilesEl.addEventListener('pointerdown', function (e) { e.preventDefault(); try { tilesEl.releasePointerCapture(e.pointerId); } catch (er) {} down(e.clientX, e.clientY); });
      window.addEventListener('pointermove', function (e) { move(e.clientX, e.clientY); });
      window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    } else {
      tilesEl.addEventListener('touchstart', function (e) { e.preventDefault(); var p = e.touches[0]; down(p.clientX, p.clientY); }, { passive: false });
      tilesEl.addEventListener('touchmove', function (e) { e.preventDefault(); var p = e.touches[0]; move(p.clientX, p.clientY); }, { passive: false });
      tilesEl.addEventListener('touchend', up);
    }
  })();

  var MODES = { quick: Quick, parry: Parry, chain: Chain };

  // ---------------- 一局的流程 ----------------
  function startBattle() {
    unlockAudio();
    if (S) MODES[S.mode].clear();
    S = newState(); lastSec = -1;
    parts = []; slashes = []; rings = [];
    $('battle').setAttribute('data-mode', mode);
    enemyEl.className = 'enemy'; heroEl.className = 'hero';
    $('enemy-phase').textContent = ''; $('charge-fill').style.transform = 'scaleX(0)';
    $('charge-fill').parentNode.classList.remove('is-hot');
    $('q-zh').textContent = ''; $('c-zh').textContent = ''; $('p-hint').innerHTML = '&nbsp;'; $('c-built').innerHTML = '';
    renderBars(); renderCombo(); renderTimer();
    show('battle');
    requestAnimationFrame(function () { setVH(); });
    var ready = $('ready'), txt = $('ready-txt');
    txt.className = ''; txt.textContent = '准备'; ready.classList.add('is-on'); sfx('tick');
    setTimeout(function () { txt.textContent = '开打'; txt.className = 'go'; sfx('go'); }, 700);
    setTimeout(function () {
      ready.classList.remove('is-on');
      if (!S) return;
      S.running = true; MODES[S.mode].next();
    }, 1150);
  }

  function finish(win) {
    if (S.over) return;
    S.over = true; S.running = false; setWindup(false);
    var prev = Object.keys(S.wrong).sort(function (a, b) { return S.wrong[b] - S.wrong[a]; });
    store.set('wrongWords', prev.slice(0, 5));
    if (win) { enemyEl.classList.add('dead'); flash(); var p = enemyPos(); burst(p.x, p.y, 60, '#FFC84A', 420); burst(p.x, p.y, 30, '#34D1BF', 300); }
    var me = S;
    setTimeout(function () { if (S !== me) return; sfx(win ? 'win' : 'lose'); showResult(win); }, win ? 1100 : 900);
  }

  function showResult(win) {
    var t = $('res-title');
    $('res-mode').textContent = S.M.name + ' · 试玩';
    t.textContent = win ? '胜利' : '没打过'; t.classList.toggle('win', win);
    var heroDead = S.heroHp <= 0;
    $('res-sub').textContent = win
      ? '噬词魇被打散了，剩下 ' + Math.ceil(S.heroHp) + ' 点血'
      : heroDead ? '被它打倒了。认得快一点，它就蓄不满力' : '时间到，它还剩 ' + Math.round(S.enemyHp / S.M.enemyMax * 100) + '% 的血';
    $('res-time').textContent = fmtTime(Math.min(S.t, CFG.dur));
    $('res-combo').textContent = S.maxCombo;
    $('res-acc').textContent = S.prompts ? Math.round(S.rightFirst / S.prompts * 100) + '%' : '—';
    var list = $('res-list'); list.innerHTML = '';
    var keys = Object.keys(S.wrong).sort(function (a, b) { return S.wrong[b] - S.wrong[a]; });
    $('res-words-title').textContent = keys.length ? '错了 ' + keys.length + ' 个词' : '错的词';
    if (!keys.length) {
      list.innerHTML = '<li class="res-empty">这局一个都没错</li>';
      $('res-words-note').textContent = '';
    } else {
      keys.forEach(function (en) {
        var w = WORDS.filter(function (x) { return x.en === en; })[0];
        var li = document.createElement('li');
        li.innerHTML = '<button class="w-play" aria-label="听 ' + w.en + '"><span class="ico-sound"></span></button><span class="w-en">' + w.en + '</span><span class="w-zh">' + w.zh + '</span><span class="w-n">错 ' + S.wrong[en] + ' 次</span>';
        onTap(li.querySelector('.w-play'), function () { unlockAudio(); playWord(w); });
        list.appendChild(li);
      });
      $('res-words-note').textContent = '前 ' + Math.min(5, keys.length) + ' 个下一局会多出几次';
    }
    show('result');
    refreshHomeNote();
  }

  // ---------------- 主循环 ----------------
  var lastTs = 0;
  function loop(ts) {
    var dt = Math.min(0.05, (ts - (lastTs || ts)) / 1000); lastTs = ts;
    if (S && S.running && !S.paused) {
      if (S.hitstop > 0) S.hitstop -= dt;
      else update(dt);
    }
    if (S && S.shake && !(S.paused)) {
      S.shake.t += dt; var k = 1 - S.shake.t / S.shake.dur;
      $('shake').style.transform = k > 0 ? 'translate(' + ((Math.random() * 2 - 1) * S.shake.mag * k).toFixed(1) + 'px,' + ((Math.random() * 2 - 1) * S.shake.mag * k).toFixed(1) + 'px)' : '';
      if (k <= 0) S.shake = null;
    }
    if (!S || !S.paused) drawFx(dt);
    requestAnimationFrame(loop);
  }
  function update(dt) {
    S.t += dt;
    for (var i = S.tasks.length - 1; i >= 0; i--) if (S.tasks[i].at <= S.t) { var task = S.tasks.splice(i, 1)[0]; task.fn(); if (!S.running) return; }
    S.charge += dt / CFG.chargeTime[S.phase];
    setWindup(S.charge >= 0.8);
    $('charge-fill').style.transform = 'scaleX(' + clamp(S.charge, 0, 1) + ')';
    if (S.charge >= 1) enemyAttack();
    if (!S.running) return;
    MODES[S.mode].update(dt);
    renderTimer();
    if (S.t >= CFG.dur && !S.over) finish(false);
  }
  requestAnimationFrame(loop);

  // ---------------- 暂停 ----------------
  function pause() {
    if (!S || !S.running || S.paused) return;
    S.paused = true; $('pause-sheet').classList.add('is-on'); $('pause-sheet').setAttribute('aria-hidden', 'false');
  }
  function resume() { if (!S) return; S.paused = false; $('pause-sheet').classList.remove('is-on'); $('pause-sheet').setAttribute('aria-hidden', 'true'); }
  onTap($('btn-pause'), pause);
  onTap($('btn-resume'), resume);
  onTap($('btn-restart'), function () { resume(); S.running = false; S.over = true; startBattle(); });
  onTap($('btn-quit'), function () { resume(); S.running = false; S.over = true; MODES[S.mode].clear(); show('home'); });
  onTap($('btn-sound'), function () { setSound(!soundOn); });
  document.addEventListener('visibilitychange', function () { if (document.hidden) pause(); });

  onTap($('btn-start'), startBattle);
  onTap($('btn-again'), startBattle);
  onTap($('btn-switch'), function () { show('home'); });

  setSound(soundOn);
  setVH();

  // 给自测脚本用：读状态，不影响正常玩
  // step(dt)：自测时快进时间（比真实时间快几十倍打完一局），正常游戏不会调用
  window.__game = { get S() { return S; }, CFG: CFG, step: function (dt) { if (S && S.running && !S.paused) { if (S.hitstop > 0) S.hitstop -= dt; else update(dt); } } };
})();
