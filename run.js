/* 单词开黑 · 快斩（第三轮）
 * 一局约 3 分钟，三波敌人：影兵（快、血少）→ 棘甲（护盾，连对 3 个破）→ 噬词魇（读条放技能，读条时认对就打断）
 * 每次给两个词：左「稳」右「险」，险词伤害高、错了挨打；认对攒金币换三选一强化；又快又准自动升档。
 * 第三轮加的刺激：敌人出手那一瞬间认对 = 反斩（慢镜头、伤害翻倍、这一下不挨打）；连对 10 个觉醒；
 *   噬词魇剩 30% 血放「归墟」，连对 4 个才打得断；打赢评 S/A/B。
 * 第三轮加的养成（规则和存档在 meta.js）：英雄等级和解锁、第二个英雄夜鸢、单词图鉴、层。
 * 不用框架、不用外部资源，微信内置浏览器能直接开。
 */
(function () {
  'use strict';

  var BANK = window.BANK, META = window.META;
  var $ = function (id) { return document.getElementById(id); };
  var reduceMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ======================== 数值（调手感先改这里；养成的数值在 meta.js） ========================
  var CFG = {
    dur: 180,
    base: 30,                                   // 第 1 档、普通速度的一刀
    tierMult: [0, 1, 1.4, 1.9, 2.5],            // 词越难伤害越高
    speedMult: { good: 1.2, hit: 1 },           // 「神速」的倍数看英雄（绯羽 1.5、夜鸢 1.2）
    push: { perfect: 0.12, good: 0.05, hit: 0 }, // 认对只把敌人蓄力往回推一点：躲敌人出手主要靠反斩
    fast: function (t) { return 1.2 + 0.25 * (t - 1); }, // 「神速」秒数，难词多给点时间
    ok: function (t) { return 2.3 + 0.35 * (t - 1); },   // 「迅捷」秒数
    counter: function (t) { return 3 + 2 * t; },          // 险词答错被反打
    riskBonus: 1.2,                              // 险词本身就多 20% 伤害（最高档两边同档时靠这个拉开）
    hpPerLevel: 0.3,                             // 敌人血量跟着档位涨：档越高词越难、伤害越高，敌人也更厚
    rStart: 1.6,                                 // 第一次玩从第 1 档偏上开始
    rUp: { perfect: 0.22, good: 0.12, hit: -0.02 },
    rDownSafe: 0.5, rDownRisk: 0.2,              // 稳词错了降得多，险词错了降得少
    ultNeed: [8, 6, 5, 4], ultMult: 6,
    costs: [14, 22, 30, 36, 42, 48, 54, 60],
    warn: 0.8,                                   // 蓄力到 80% 头上出「!」；满了就出手，出手的那一下就是反斩的机会（多长看英雄）
    slow: 0.3,                                   // 慢镜头时的游戏速度
    awake: { need: 10, dur: 8, mult: 1.5 },      // 连对 10 个觉醒 8 秒，伤害 ×1.5，错一个就断
    finale: { at: 0.3, dur: 11, need: 4, dmg: 38 }, // 噬词魇剩 30% 血放归墟：11 秒内连对 4 个打断，打不断挨 38
    grudge: 1.5,                                 // 上局错的词这局认对 = 报仇，伤害 ×1.5
    waves: [
      { kind: 'minion', name: '影兵', tip: '成群冲上来，伤害溢出会穿透到下一个', count: 7, field: 3, hp: 100, charge: 6, dmg: 3 },
      { kind: 'elite', name: '棘甲', tip: '有护盾，连对 3 个才能破', hp: 1300, charge: 7.5, dmg: 10, pips: 3, broken: 6, block: 0.25, brokenMult: 1.6 },
      { kind: 'boss', name: '噬词魇', tip: '会读条放技能，剩三成血时放归墟', hp: 2600, charge: 8, dmg: 12, castEvery: [9, 7], castTime: 3 }
    ]
  };
  var SKILLS = {
    scramble: { name: '乱序', hint: '选项字母打乱' },
    mask: { name: '遮蔽', hint: '中文遮住一半' },
    more: { name: '增殖', hint: '选项变多' },
    smash: { name: '重击', hint: '打你一大下' }
  };
  function ultNeed() { return CFG.ultNeed[lv('ult')]; }
  function guardCd(l) { return [0, 18, 14, 10][l]; }
  function trim(n) { return String(+n.toFixed(2)); }
  // 强化卡。一开始能抽到的 6 张在 meta.js 的 BASE_CARDS，其余按英雄等级解锁
  var UPS = [
    { id: 'crit', ch: '暴', name: '锋刃', desc: function (l) { return '暴击率 ' + 15 * l + '%，暴击伤害 ×1.8'; } },
    { id: 'leech', ch: '吸', name: '饮血', desc: function (l) { return '每次认对回 ' + (1 + 2 * l) + ' 点血'; } },
    { id: 'combo', ch: '连', name: '连势', desc: function (l) { return '连击每多 1 下，伤害 +' + (3 + 3 * l) + '%（现在 +' + (3 * l) + '%）'; } },
    { id: 'ult', ch: '招', name: '蓄锐', desc: function (l) { return '大招只要攒 ' + CFG.ultNeed[l] + ' 次，伤害 +' + 30 * l + '%'; } },
    { id: 'risk', ch: '险', name: '孤注', desc: function (l) { return '险词伤害 +' + 35 * l + '%'; } },
    { id: 'guard', ch: '护', name: '护体', desc: function (l) { return '每 ' + guardCd(l) + ' 秒挡下一次攻击'; } },
    { id: 'focus', ch: '专', name: '专注', desc: function (l) { return '「神速」「迅捷」各多给 ' + trim(0.4 * l) + ' 秒'; } },
    { id: 'counter', ch: '隙', name: '伺隙', desc: function (l) { return '反斩的时间多 ' + trim(0.15 * l) + ' 秒，反斩伤害 +' + 40 * l + '%'; } },
    { id: 'execute', ch: '斩', name: '斩杀', desc: function (l) { return '敌人血量低于 30% 时伤害 +' + 40 * l + '%'; } },
    { id: 'awake', ch: '醒', name: '沸血', desc: function (l) { return '觉醒多 ' + 2 * l + ' 秒，觉醒时伤害再 +' + 20 * l + '%'; } },
    { id: 'echo', ch: '双', name: '回响', desc: function (l) { return '认对时 ' + 12 * l + '% 几率多打一下（半伤）'; } },
    { id: 'greed', ch: '金', name: '财运', desc: function (l) { return '金币 +' + 50 * l + '%'; } },
    { id: 'thorns', ch: '反', name: '反震', desc: function (l) { return '挨打时反弹 ' + 20 * l + ' 点伤害'; } }
  ];
  var UPMAP = {}; UPS.forEach(function (u) { UPMAP[u.id] = u; });
  var LABEL = { perfect: '神速', good: '迅捷', hit: '' };

  // ======================== 小工具 ========================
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
  function scramble(s) {
    if (s.length <= 3) return s;
    var mid = s.slice(1, -1).split(''), out = s;
    for (var k = 0; k < 8 && out === s; k++) { mid = shuffle(mid); out = s[0] + mid.join('') + s[s.length - 1]; }
    return out;
  }

  function setVH() { document.documentElement.style.setProperty('--vh', (window.innerHeight * 0.01) + 'px'); lastArena = ''; relayout(); }
  // 底部词卡高度会变（老板放「增殖」多一行），场地跟着变，敌人和特效画布要重新摆
  var lastArena = '';
  function relayout() {
    var a = $('arena'), k = a.clientWidth + 'x' + a.clientHeight;
    if (k === lastArena) return;
    lastArena = k; resizeFx(); if (S && S.foes) layoutFoes();
  }
  window.addEventListener('resize', setVH);
  document.addEventListener('touchmove', function (e) { if (!e.target.closest || !e.target.closest('.res-scroll, .dex-list')) e.preventDefault(); }, { passive: false });

  // ======================== 声音 ========================
  var AC = window.AudioContext || window.webkitAudioContext;
  var ac = null, master = null, noiseBuf = null, buffers = {}, loading = {};
  var soundOn = store.get('sound', true);

  function unlockAudio() {
    if (!AC) return;
    if (!ac) {
      try { ac = new AC(); } catch (e) { return; }
      master = ac.createGain(); master.gain.value = soundOn ? 0.9 : 0; master.connect(ac.destination);
    }
    if (ac.state === 'suspended') ac.resume();
    var b = ac.createBuffer(1, 1, 22050), s = ac.createBufferSource(); s.buffer = b; s.connect(master); s.start(0);
  }
  function loadWord(w) {
    if (!ac || buffers[w.en] || loading[w.en]) return;
    loading[w.en] = true;
    fetch(w.audio).then(function (r) { return r.arrayBuffer(); })
      .then(function (ab) { return new Promise(function (res, rej) { ac.decodeAudioData(ab, res, rej); }); })
      .then(function (buf) { buffers[w.en] = buf; })
      .catch(function () { loading[w.en] = false; });
  }
  function playWord(w) {
    if (!soundOn) return;
    if (ac && buffers[w.en]) {
      var s = ac.createBufferSource(), g = ac.createGain(); s.buffer = buffers[w.en]; g.gain.value = 1.3;
      s.connect(g); g.connect(master); s.start(0); return;
    }
    loadWord(w);
    try { var a = new Audio(w.audio), p = a.play(); if (p && p.catch) p.catch(function () {}); } catch (e) {}
  }
  function setSound(on) { soundOn = on; store.set('sound', on); if (master) master.gain.value = on ? 0.9 : 0; $('btn-sound').textContent = '声音：' + (on ? '开' : '关'); }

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
  function chord(fs, t, gap, dur, peak) { fs.forEach(function (f, i) { osc('triangle', f, 0, t + i * gap, dur, peak); }); }
  function sfx(type) {
    if (!ac || !soundOn) return;
    var t = ac.currentTime;
    switch (type) {
      case 'slash': noise(t, 0.14, 0.5, 'bandpass', 5000, 700, 1.4); break;
      case 'arrow': noise(t, 0.1, 0.35, 'bandpass', 2600, 7000, 3); osc('triangle', 1900, 950, t, 0.06, 0.05); break;
      case 'hit': osc('sine', 160, 45, t, 0.18, 0.8); noise(t, 0.08, 0.35, 'lowpass', 1800, 300); break;
      case 'crit': osc('sine', 170, 40, t, 0.22, 0.9); noise(t, 0.1, 0.45, 'lowpass', 2400, 300); osc('triangle', 1320, 0, t + 0.02, 0.25, 0.12); osc('triangle', 1980, 0, t + 0.05, 0.3, 0.08); break;
      case 'block': osc('triangle', 520, 380, t, 0.12, 0.18); noise(t, 0.06, 0.2, 'highpass', 2500); break;
      case 'wrong': osc('square', 150, 110, t, 0.12, 0.06); break;
      case 'warn': osc('sine', 660, 0, t, 0.06, 0.08); break;
      case 'lunge': osc('sawtooth', 240, 960, t, 0.16, 0.07); noise(t, 0.18, 0.22, 'bandpass', 1200, 3200, 2); break;
      case 'counter': osc('square', 2600, 900, t, 0.08, 0.12); noise(t, 0.16, 0.5, 'highpass', 5000); osc('sine', 110, 40, t, 0.3, 0.7); chord([1568, 2349], t + 0.05, 0.05, 0.4, 0.12); break;
      case 'enemy': noise(t, 0.35, 0.6, 'lowpass', 700, 120); osc('sawtooth', 95, 38, t, 0.3, 0.18); break;
      case 'ult': osc('sawtooth', 180, 1400, t, 0.4, 0.12); noise(t, 0.4, 0.3, 'bandpass', 400, 6000, 0.8); break;
      case 'rain': for (var k = 0; k < 7; k++) noise(t + k * 0.05, 0.09, 0.28, 'bandpass', 3000, 7500, 3); osc('sawtooth', 160, 900, t, 0.35, 0.08); break;
      case 'coin': osc('triangle', 1568, 0, t, 0.06, 0.08); osc('triangle', 2093, 0, t + 0.05, 0.08, 0.07); break;
      case 'cast': osc('sawtooth', 110, 220, t, 0.9, 0.08); osc('sine', 330, 660, t, 0.9, 0.06); break;
      case 'interrupt': osc('square', 1800, 600, t, 0.1, 0.12); noise(t, 0.12, 0.4, 'highpass', 4000); osc('triangle', 1320, 0, t + 0.06, 0.25, 0.12); break;
      case 'break': noise(t, 0.3, 0.5, 'highpass', 3000, 8000); osc('triangle', 2400, 900, t, 0.3, 0.12); break;
      case 'shield': osc('sine', 300, 600, t, 0.3, 0.12); break;
      case 'awake': chord([523, 659, 784, 1047, 1319], t, 0.05, 0.3, 0.12); noise(t, 0.5, 0.25, 'bandpass', 600, 5000, 0.7); osc('sawtooth', 110, 220, t, 0.5, 0.08); break;
      case 'awakeEnd': osc('triangle', 880, 330, t, 0.3, 0.08); break;
      case 'finale': osc('sawtooth', 70, 40, t, 1.4, 0.22); osc('sine', 55, 35, t, 1.4, 0.5); noise(t, 1.2, 0.3, 'lowpass', 900, 100); break;
      case 'beat': osc('sine', 75, 38, t, 0.12, 0.7); osc('sine', 70, 36, t + 0.16, 0.12, 0.5); break;
      case 'spell': noise(t, 0.5, 0.6, 'highpass', 2000, 9000); chord([1760, 2217, 2637, 3520], t, 0.04, 0.4, 0.1); osc('sine', 140, 40, t, 0.4, 0.8); break;
      case 'kill': osc('sine', 130, 30, t, 0.7, 0.9); noise(t, 0.6, 0.5, 'lowpass', 3000, 200); chord([523, 784, 1047], t + 0.1, 0.07, 0.5, 0.1); break;
      case 'pick': chord([784, 988, 1175], t, 0.05, 0.18, 0.1); break;
      case 'lvup': chord([659, 880, 1319], t, 0.07, 0.22, 0.12); break;
      case 'unlock': chord([784, 988, 1175, 1568], t, 0.08, 0.35, 0.13); break;
      case 'grade': osc('sine', 90, 40, t, 0.3, 0.8); noise(t, 0.2, 0.4, 'lowpass', 2000, 200); break;
      case 'wave': osc('sawtooth', 70, 140, t, 0.5, 0.15); noise(t, 0.5, 0.25, 'lowpass', 300, 1200); break;
      case 'tick': osc('sine', 880, 0, t, 0.06, 0.12); break;
      case 'go': osc('triangle', 1320, 0, t, 0.18, 0.16); break;
      case 'win': chord([523, 659, 784, 1047], t, 0.09, 0.3, 0.14); break;
      case 'lose': [392, 330, 262].forEach(function (f, i) { osc('triangle', f, 0, t + i * 0.14, 0.35, 0.12); }); break;
    }
  }

  // ======================== 特效画布 ========================
  var fx = $('fx'), ctx = fx.getContext('2d'), DPR = Math.min(window.devicePixelRatio || 1, 2);
  var parts = [], slashes = [], rings = [], arrows = [];
  function resizeFx() { var r = $('arena').getBoundingClientRect(); fx.width = Math.max(1, r.width * DPR); fx.height = Math.max(1, r.height * DPR); }
  function burst(x, y, n, color, speed) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, v = (0.4 + Math.random()) * (speed || 260);
      parts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: 0, max: 0.35 + Math.random() * 0.3, color: color, size: 1.5 + Math.random() * 2.5 });
    }
  }
  function slash(x, y, angle, len, color, width) { slashes.push({ x: x, y: y, a: angle, len: len, life: 0, max: 0.22, color: color, w: width || 10 }); }
  function ring(x, y, color, r1) { rings.push({ x: x, y: y, r: 6, r1: r1 || 90, life: 0, max: 0.35, color: color }); }
  function arrow(x0, y0, x1, y1, color) { arrows.push({ x0: x0, y0: y0, x1: x1, y1: y1, life: 0, max: 0.24, color: color }); }
  function line(x0, y0, x1, y1, color, w, a) {
    ctx.strokeStyle = color; ctx.globalAlpha = a * 0.5; ctx.lineWidth = w * 1.8; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    ctx.strokeStyle = '#fff'; ctx.globalAlpha = a; ctx.lineWidth = w * 0.35; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  }
  function drawFx(dt) {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, fx.width, fx.height);
    ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
    var i, p;
    for (i = slashes.length - 1; i >= 0; i--) {
      var s = slashes[i]; s.life += dt; p = s.life / s.max; if (p >= 1) { slashes.splice(i, 1); continue; }
      var grow = Math.min(1, p * 3), fade = 1 - Math.max(0, (p - 0.3) / 0.7);
      var dx = Math.cos(s.a) * s.len / 2, dy = Math.sin(s.a) * s.len / 2;
      var x0 = s.x - dx, y0 = s.y - dy;
      line(x0, y0, x0 + dx * 2 * grow, y0 + dy * 2 * grow, s.color, s.w, fade);
    }
    for (i = arrows.length - 1; i >= 0; i--) {
      var A = arrows[i]; A.life += dt; p = A.life / A.max; if (p >= 1) { arrows.splice(i, 1); continue; }
      var head = Math.min(1, A.life / 0.09), tail = Math.max(0, head - 0.45 - Math.max(0, p - 0.4) * 1.5), af = p < 0.4 ? 1 : 1 - (p - 0.4) / 0.6;
      line(A.x0 + (A.x1 - A.x0) * tail, A.y0 + (A.y1 - A.y0) * tail, A.x0 + (A.x1 - A.x0) * head, A.y0 + (A.y1 - A.y0) * head, A.color, 6, af);
    }
    for (i = rings.length - 1; i >= 0; i--) {
      var r = rings[i]; r.life += dt; p = r.life / r.max; if (p >= 1) { rings.splice(i, 1); continue; }
      ctx.globalAlpha = 1 - p; ctx.strokeStyle = r.color; ctx.lineWidth = 3 * (1 - p) + 1;
      ctx.beginPath(); ctx.arc(r.x, r.y, r.r + (r.r1 - r.r) * (1 - Math.pow(1 - p, 3)), 0, Math.PI * 2); ctx.stroke();
    }
    // 敌人出手：一圈青色往英雄身上收，收到底就挨打。这时认对就是反斩
    if (S && S.lunge && !S.over) {
      var h = heroPos(), k = clamp(S.lunge.t / S.lunge.dur, 0, 1);
      ctx.globalAlpha = 0.4 + 0.5 * k; ctx.strokeStyle = '#34D1BF'; ctx.lineWidth = 2 + 2 * k;
      ctx.beginPath(); ctx.arc(h.x, h.y, 28 + 78 * (1 - k), 0, Math.PI * 2); ctx.stroke();
    }
    for (i = parts.length - 1; i >= 0; i--) {
      var q = parts[i]; q.life += dt; p = q.life / q.max; if (p >= 1) { parts.splice(i, 1); continue; }
      q.vx *= 0.9; q.vy = q.vy * 0.9 + 400 * dt; q.x += q.vx * dt; q.y += q.vy * dt;
      ctx.globalAlpha = 1 - p; ctx.fillStyle = q.color; ctx.fillRect(q.x - q.size / 2, q.y - q.size / 2, q.size, q.size);
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }

  // ======================== 敌人的样子（原创剪影） ========================
  var SVG = {
    minion: '<svg viewBox="0 0 80 80"><path class="f-body" d="M40 8 L48 24 L66 18 L60 36 L74 46 L56 52 L58 70 L42 60 L28 72 L26 54 L8 50 L20 38 L10 22 L30 24 Z"/><ellipse class="f-eye" cx="42" cy="42" rx="9" ry="6"/><path class="f-pupil" d="M42 37 L44 42 L42 47 L40 42 Z"/></svg>',
    elite: '<svg viewBox="0 0 140 140"><path class="f-spike" d="M70 10 L63 -2 L77 -2 Z M124 70 L136 63 L136 77 Z M16 70 L4 63 L4 77 Z M70 130 L63 142 L77 142 Z"/><path class="f-body" d="M70 10 L104 30 L124 70 L104 110 L70 130 L36 110 L16 70 L36 30 Z"/><path class="f-plate" d="M70 24 L95 39 L109 70 L95 101 L70 116 L45 101 L31 70 L45 39 Z M70 24 L70 52 M109 70 L86 70 M70 116 L70 88 M31 70 L54 70"/><circle class="f-eye" cx="70" cy="70" r="14"/><path class="f-pupil" d="M70 58 L75 70 L70 82 L65 70 Z"/></svg>',
    boss: '<svg viewBox="0 0 160 160"><g class="b-shards"><path class="f-spike" d="M14 30 L24 22 L22 38 Z"/><path class="f-spike" d="M138 20 L150 30 L136 34 Z"/><path class="f-spike" d="M146 128 L136 144 L130 130 Z"/></g><path class="f-body" d="M80 16 L97 40 L126 28 L117 60 L146 74 L119 90 L130 124 L98 112 L84 144 L70 112 L36 128 L46 94 L14 82 L42 66 L30 34 L62 42 Z"/><circle class="f-eye" cx="80" cy="78" r="17"/><path class="f-pupil" d="M80 64 C86 72 86 84 80 92 C74 84 74 72 80 64 Z"/></svg>'
  };
  var SHIELD_SVG = '<svg class="foe-shield" viewBox="0 0 140 140"><polygon points="70,4 127,37 127,103 70,136 13,103 13,37"/></svg>';

  // ======================== 页面 ========================
  function show(id) { ['home', 'dex', 'battle', 'result'].forEach(function (s) { $(s).classList.toggle('is-active', s === id); }); }
  function startR(last) { return last == null ? CFG.rStart : clamp(last - 0.5, 1, 4.5); }

  // ======================== 状态 ========================
  var S = null;
  var arena = $('arena'), foesEl = $('foes'), heroEl = $('hero'), duel = $('duel'), battleEl = $('battle'), panelEl = $('panel');

  function newState() {
    var r = startR(store.get('runR', null)), P = META.P, L = P.layer, lf = META.layerFx(L);
    var s = {
      t: 0, running: false, paused: false, picking: false, over: false, win: false,
      H: META.hero(), layer: L, ehp: lf.hp, edmg: lf.dmg, pmult: META.dmgMult(), heroMax: META.heroHp(),
      heroHp: 0, coins: 0, costIdx: 0, ups: {}, upOrder: [], pendingUp: false, freePick: false, pickOpts: [],
      ult: 0, r: r, maxTier: Math.floor(r), combo: 0, maxCombo: 0, answered: 0, correct: 0, rightSum: 0, wrong: {},
      wave: -1, foes: [], reserve: 0, charge: 0, windup: false, stunUntil: 0, bannerUntil: 0, pairAt: 0,
      cast: null, castCd: 4, lastSkill: '', rage: false, fx: { scramble: 0, mask: 0, more: 0 },
      pips: 0, brokenUntil: 0, guardAt: 0, guardOn: false,
      lunge: null, slow: 0, awakeUntil: 0, awakeOn: false, finale: null, finaleDone: false,
      pinUntil: 0, pinOn: false, exposeUntil: 0,
      cur: null, retry: [], recent: [], bags: { 1: [], 2: [], 3: [], 4: [] },
      grudge: P.grudge.slice(), avenged: [], caps: 0, starUps: 0,
      tasks: [], hitstop: 0, shake: null, dealt: 0, interrupts: 0, breaks: 0, counters: 0, awakes: 0, ults: 0, spell: 0, fhit: 0, res: null
    };
    s.heroHp = s.heroMax;
    // 上局错的词（要报仇的）排在前几题出
    s.grudge.map(function (en) { return BANK.filter(function (w) { return w.en === en; })[0]; }).filter(Boolean)
      .forEach(function (w, i) { s.retry.push({ w: w, due: 2 + i * 3 }); });
    return s;
  }
  function later(sec, fn) { S.tasks.push({ at: S.t + sec, fn: fn }); }
  function queuePair(sec) { S.pairAt = S.t + sec; }
  function lv(id) { return (S && S.ups[id]) || 0; }
  function wave() { return CFG.waves[Math.max(0, S.wave)]; }
  function level() { return Math.min(4, Math.floor(S.r)); }
  function counterWin() { return S.H.cWin + 0.15 * lv('counter'); }
  function counterMult() { return S.H.cMult * (1 + 0.4 * lv('counter')); }
  function awakeNeed() { return META.has('perk', 'awake8') ? 8 : CFG.awake.need; }
  function awakeOn() { return S.awakeUntil > S.t; }
  function awakeMult() { return CFG.awake.mult + 0.2 * lv('awake'); }
  function power() { var n = 0; for (var k in S.ups) n += S.ups[k]; return n; }
  function slashCount() { return Math.min(4, 1 + Math.floor(power() / 3)) + (awakeOn() ? 1 : 0); } // 强化越多，每下刀光越多

  // ======================== 显示 ========================
  var lastSec = -1;
  function renderTimer() {
    var left = CFG.dur - S.t, sec = Math.ceil(left);
    if (sec !== lastSec) { lastSec = sec; $('timer').textContent = fmtTime(left); $('timer').classList.toggle('is-low', left <= 30); }
  }
  function renderHero() {
    var h = clamp(S.heroHp / S.heroMax, 0, 1);
    $('hero-fill').style.transform = 'scaleX(' + h + ')'; $('hero-ghost').style.transform = 'scaleX(' + h + ')';
    $('hero-hp-num').textContent = Math.max(0, Math.ceil(S.heroHp));
  }
  function renderCombo(pop) {
    var on = awakeOn(), need = awakeNeed();
    $('combo-n').textContent = S.combo; $('combo').classList.toggle('is-on', S.combo >= 2 || on);
    $('combo-label').textContent = on ? '觉醒' : S.combo % need === need - 1 ? '再 1 个觉醒' : '连击';
    $('awake-fill').style.transform = 'scaleX(' + (on ? clamp((S.awakeUntil - S.t) / CFG.awake.dur, 0, 1) : (S.combo % need) / need) + ')';
    if (pop && S.combo >= 2) restartAnim($('combo-n'), 'pop');
  }
  function renderCoins(pop) {
    $('coin-n').textContent = S.coins; $('coin-cost').textContent = '/' + cost();
    $('coins').classList.toggle('is-full', S.coins >= cost());
    if (pop) restartAnim($('coin-n'), 'pop');
  }
  function renderUlt() {
    var need = ultNeed(), ready = S.ult >= need, b = $('ult');
    $('ult-fill').style.transform = 'scaleX(' + clamp(S.ult / need, 0, 1) + ')';
    if (ready && !b.classList.contains('is-ready')) {
      b.classList.add('is-ready'); sfx('coin');
      if (!store.get('coachUlt', false)) { store.set('coachUlt', true); coach('大招攒满了，点右下角的<b>' + S.H.ult + '</b>放出来，还能打断读条', 3200); }
    }
    if (!ready) b.classList.remove('is-ready');
  }
  function renderLv(anim) { var el = $('lv'); el.textContent = '第 ' + level() + ' 档'; if (anim) restartAnim(el, 'up'); else el.classList.remove('up'); }
  function renderPower() {
    // 强化越多，英雄身上的光越亮
    var p = Math.min(power(), 10);
    heroEl.style.setProperty('--glow-r', (10 + p * 1.6) + 'px');
    heroEl.style.setProperty('--glow-c', 'rgba(255, 77, 106, ' + (0.2 + p * 0.06).toFixed(2) + ')');
  }
  function renderFoeBar() {
    if (S.wave < 0) return;
    var W = wave(), cur = 0, max = S.waveHp, state = '';
    if (W.kind === 'minion') {
      max = W.count * S.waveHp;
      S.foes.forEach(function (f) { cur += Math.max(0, f.hp); }); cur += S.reserve * S.waveHp;
      state = '还剩 ' + (S.foes.length + S.reserve) + ' 个';
    } else {
      cur = S.foes[0] ? Math.max(0, S.foes[0].hp) : 0;
      if (W.kind === 'elite') {
        if (S.pips > 0) { state = '护盾'; for (var i = 0; i < W.pips; i++) state += '<i class="pip' + (i < S.pips ? '' : ' off') + '"></i>'; }
        else if (S.brokenUntil) state = '破盾 ' + Math.max(0, Math.ceil(S.brokenUntil - S.t)) + ' 秒';
      } else if (S.rage) state = '发狂';
    }
    if (S.t < S.pinUntil) state += (state ? ' · ' : '') + '钉住 ' + Math.ceil(S.pinUntil - S.t) + ' 秒';
    var e = clamp(cur / max, 0, 1);
    $('foe-fill').style.transform = 'scaleX(' + e + ')'; $('foe-ghost').style.transform = 'scaleX(' + e + ')';
    $('foe-hp-num').textContent = Math.ceil(cur);
    if ($('foe-state').innerHTML !== state) $('foe-state').innerHTML = state;
  }
  function renderCast() {
    var c = S.cast, F = S.finale, on = !!(c || F);
    $('cast').classList.toggle('is-on', on); $('cast').classList.toggle('is-finale', !!F);
    $('charge').style.opacity = on ? '0' : '1';
    if (F) {
      $('cast-name').textContent = '归墟 · 读完重伤';
      $('cast-fill').style.transform = 'scaleX(' + clamp(F.t / F.dur, 0, 1) + ')';
    } else if (c) {
      $('cast-name').textContent = '读条 · ' + SKILLS[c.k].name + '：' + SKILLS[c.k].hint;
      $('cast-fill').style.transform = 'scaleX(' + clamp(c.t / c.dur, 0, 1) + ')';
    }
  }
  function renderFinale() {
    var F = S.finale;
    $('finale').classList.toggle('is-on', !!F);
    if (!F) return;
    var html = '';
    for (var i = 0; i < F.need; i++) html += '<i' + (i < F.n ? ' class="on"' : '') + '></i>';
    $('finale-pips').innerHTML = html;
  }
  function renderFxTags() {
    var html = '';
    ['scramble', 'mask', 'more'].forEach(function (k) { if (S.fx[k] > 0) html += '<div class="fx-tag">' + SKILLS[k].name + '<small>×' + S.fx[k] + '</small></div>'; });
    $('fx-tags').innerHTML = html;
  }
  function renderBuild() {
    var html = '';
    S.upOrder.forEach(function (id) { var u = UPMAP[id]; html += '<span class="chip"><span class="badge">' + u.ch + '</span>' + u.name + '<small>Lv' + lv(id) + '</small></span>'; });
    $('pause-build').innerHTML = html;
  }
  function floater(x, y, html, cls, size) {
    var d = document.createElement('div'); d.className = 'dmg ' + (cls || '');
    d.innerHTML = html; d.style.left = (x + (Math.random() * 24 - 12)) + 'px'; d.style.top = y + 'px';
    if (size) d.style.fontSize = size + 'px';
    $('floaters').appendChild(d);
    setTimeout(function () { d.remove(); }, 800);
  }
  var toastTimer = 0, coachTimer = 0;
  function toast(html, ms) {
    var t = $('toast'); t.innerHTML = html; t.classList.add('is-on');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove('is-on'); }, ms || 1100);
  }
  function coach(html, ms) {
    var c = $('coach'); c.innerHTML = html; c.classList.add('is-on');
    clearTimeout(coachTimer); coachTimer = setTimeout(function () { c.classList.remove('is-on'); }, ms || 3000);
  }
  // 屏幕中间的喊招字：反斩、觉醒、破咒、终结、大招名
  function callout(big, small, cls) {
    var el = $('callout');
    el.innerHTML = '<b>' + big + '</b>' + (small ? '<small>' + small + '</small>' : '');
    el.className = 'callout ' + (cls || ''); void el.offsetWidth; el.classList.add('is-on');
  }
  function reveal(w) { toast('<b>' + w.en + '</b><span>' + w.zh + '</span>', 1200); }
  function shake(mag, dur) { if (reduceMotion) return; S.shake = { mag: mag, t: 0, dur: dur }; }
  function flash(cls) { if (reduceMotion) return; var f = $('flash'); f.className = 'flash ' + (cls || ''); void f.offsetWidth; f.classList.add('is-on'); }
  function slowmo(sec) { S.slow = Math.max(S.slow, sec); if (!reduceMotion) arena.classList.add('is-slow'); }
  function heroPos() { return { x: heroEl.offsetLeft + heroEl.offsetWidth / 2 + 6, y: heroEl.offsetTop + heroEl.offsetHeight / 2 - 10 }; }

  // ======================== 出词 ========================
  function tiersNow() { var L = level(); return L >= 4 ? [4, 4] : [L, L + 1]; }
  function hpScale() { return (1 + CFG.hpPerLevel * Math.max(0, level() - 2)) * S.ehp; } // 1、2 档一样厚，免得慢的人掉档后反而好打；再乘上层数
  function takeWord(tier, avoid) {
    for (var tries = 0; tries < 2; tries++) {
      var bag = S.bags[tier];
      if (!bag.length) bag = S.bags[tier] = shuffle(BANK.filter(function (w) { return w.t === tier; }));
      for (var i = 0; i < bag.length; i++) {
        var w = bag[i];
        if (avoid.indexOf(w) < 0 && S.recent.indexOf(w) < 0) { bag.splice(i, 1); return w; }
      }
      S.bags[tier] = [];
    }
    var pool = BANK.filter(function (w) { return w.t === tier && avoid.indexOf(w) < 0; });
    return pool[Math.floor(Math.random() * pool.length)];
  }
  function distractors(w, n, avoid) {
    return shuffle(BANK.filter(function (x) {
      return x.t === w.t && x !== w && (!w.g || x.g !== w.g) && avoid.indexOf(x) < 0;
    })).slice(0, n);
  }
  function isGrudge(w) { return S.grudge.indexOf(w.en) >= 0; }
  function previewDmg(col) {
    return Math.round(CFG.base * CFG.tierMult[col.w.t] * S.pmult * (col.risk ? CFG.riskBonus * (1 + 0.35 * lv('risk')) : 1) * (isGrudge(col.w) ? CFG.grudge : 1));
  }

  function nextPair() {
    if (!S || S.over) return;
    if (S.pendingUp) { openPicker(); return; }
    // 老板技能的效果按「题数」算
    ['scramble', 'mask', 'more'].forEach(function (k) { if (S.fx[k] > 0) S.fx[k]--; });
    var flags = { scramble: S.fx.scramble > 0, mask: S.fx.mask > 0 }, more = S.fx.more > 0;
    renderFxTags();

    var tiers = tiersNow(), cols = [null, null];
    S.retry.forEach(function (r) { r.due--; });
    for (var i = 0; i < S.retry.length; i++) {
      var r = S.retry[i];
      if (r.due > 0) continue;
      var ci = r.w.t <= tiers[0] ? 0 : 1;
      if (!cols[ci] && cols[1 - ci] !== r.w) { cols[ci] = r.w; S.retry.splice(i, 1); break; }
    }
    if (!cols[0]) cols[0] = takeWord(tiers[0], [cols[1]]);
    if (!cols[1]) cols[1] = takeWord(tiers[1], [cols[0]]);
    var used = cols.slice();
    S.cur = {
      at: S.t, done: false, fx: flags, more: more,
      cols: cols.map(function (w, j) {
        var d = distractors(w, more ? 3 : 2, used); used = used.concat(d);
        return { w: w, risk: j === 1, opts: shuffle([w].concat(d)), scr: {} };
      })
    };
    S.recent = cols.concat(S.recent).slice(0, 8);
    loadWord(cols[0]); loadWord(cols[1]);
    renderDuel(true);
    if (!store.get('coach2', false)) { store.set('coach2', true); coach('左边<b>稳</b>，右边<b>险</b>：伤害高，但错了会挨打。挑一个，点它的英文', 4200); }
  }

  function renderDuel(anim) {
    var c = S.cur; duel.innerHTML = '';
    duel.classList.toggle('more', !!c.more);
    c.cols.forEach(function (col, i) {
      var box = document.createElement('div'), n = col.w.zh.length, g = isGrudge(col.w);
      box.className = 'col' + (col.risk ? ' is-risk' : '') + (g ? ' is-grudge' : '');
      box.innerHTML = '<div class="col-head"><div class="col-tag"><b>' + (col.risk ? '险' : '稳') + '</b>' +
        (g ? '<span class="grudge-tag">报仇</span>' : '<span>第 ' + col.w.t + ' 档</span>') + '<em>伤害 ' + previewDmg(col) + '</em></div>' +
        '<div class="col-zh' + (n >= 6 ? ' len-l' : n >= 5 ? ' len-m' : '') + (c.fx.mask ? ' is-masked' : '') + '">' + col.w.zh + '</div>' +
        '<div class="col-speed"><i></i></div></div><div class="col-opts"></div>';
      var optsEl = box.querySelector('.col-opts');
      col.btns = [];
      col.opts.forEach(function (o) {
        var b = document.createElement('button');
        b.className = 'opt' + (o.en.length > 11 ? ' len-xl' : '') + (c.fx.scramble ? ' is-scr' : '');
        b.textContent = c.fx.scramble ? (col.scr[o.en] || (col.scr[o.en] = scramble(o.en))) : o.en;
        onPress(b, function () { answer(i, o, b); });
        optsEl.appendChild(b); col.btns.push({ o: o, b: b });
      });
      col.el = box; col.speed = box.querySelector('.col-speed i');
      duel.appendChild(box);
    });
    duel.classList.remove('is-wait', 'is-locked');
    if (anim) restartAnim(duel, 'in');
    relayout();
  }
  // 开局还没出词时先放一副空架子，免得词出来那一下整个场地往上跳
  function renderSkeleton() {
    var html = '';
    for (var i = 0; i < 2; i++) {
      html += '<div class="col' + (i ? ' is-risk' : '') + '"><div class="col-head"><div class="col-tag"><b>' + (i ? '险' : '稳') + '</b></div><div class="col-zh"></div><div class="col-speed"><i></i></div></div><div class="col-opts">';
      for (var j = 0; j < 3; j++) html += '<span class="opt"></span>';
      html += '</div></div>';
    }
    duel.innerHTML = html; duel.className = 'duel is-wait';
  }

  function rating(rt, t) {
    var f = lv('focus') * 0.4;
    if (rt <= CFG.fast(t) + f) return 'perfect';
    if (rt <= CFG.ok(t) + f) return 'good';
    return 'hit';
  }
  function adjustR(delta) {
    var before = level();
    S.r = clamp(S.r + delta, 1, 4.99);
    var L = level();
    if (L !== before) {
      S.maxTier = Math.max(S.maxTier, L); renderLv(L > before);
      if (L > before) { toast('<b>升到第 ' + L + ' 档</b><span>词更难，伤害更高</span>', 1300); sfx('lvup'); }
    }
  }
  function markWrong(w) {
    S.wrong[w.en] = (S.wrong[w.en] || 0) + 1;
    if (!S.retry.some(function (r) { return r.w === w; })) S.retry.push({ w: w, due: 3 });
    if (S.combo) { S.combo = 0; renderCombo(); }
    sfx('wrong'); buzz(20);
  }

  function answer(ci, o, b) {
    var c = S && S.cur;
    if (!c || c.done || !S.running || S.paused || S.picking || S.over || !S.foes.length || S.t < S.bannerUntil) return;
    var col = c.cols[ci], w = col.w, rt = S.t - c.at, W = wave();
    c.done = true; duel.classList.add('is-locked');
    c.cols.forEach(function (x, j) { if (j !== ci) x.el.classList.add('is-dim'); });
    S.answered++;
    if (o === w) {
      b.classList.add('is-right');
      var r = rating(rt, w.t);
      S.correct++; S.rightSum += w.t; S.combo++; S.maxCombo = Math.max(S.maxCombo, S.combo);
      var got = META.hitWord(w.en);
      if (got === 'new') { S.caps++; b.classList.add('is-new'); } else if (got === 'star') S.starUps++;
      adjustR(CFG.rUp[r] * (w.t >= level() ? 1 : 0.5));
      addCoins(w.t + (r === 'perfect' ? 1 : 0));
      S.ult = Math.min(ultNeed(), S.ult + (w.t >= 3 ? 2 : 1) + (awakeOn() ? 1 : 0)); renderUlt();
      if (lv('leech')) healHero(1 + 2 * lv('leech'));
      S.charge = Math.max(0, S.charge - CFG.push[r]);
      var d = CFG.base * CFG.tierMult[w.t] * (r === 'perfect' ? S.H.perfect : CFG.speedMult[r]) * S.pmult *
        (1 + Math.min(S.combo, 10) * (0.03 + 0.03 * lv('combo')));
      if (col.risk) d *= CFG.riskBonus * (1 + 0.35 * lv('risk'));
      var kind = r, label = LABEL[r];
      if (Math.random() < 0.15 * lv('crit')) { d *= 1.8; kind = 'crit'; label = '暴击'; }
      if (awakeOn()) d *= awakeMult();
      if (isGrudge(w)) { S.grudge.splice(S.grudge.indexOf(w.en), 1); S.avenged.push(w.en); d *= CFG.grudge; if (kind !== 'crit') kind = 'perfect'; label = '报仇'; }
      if (S.cast) { d *= 1.5; interrupt(); }
      if (S.lunge) { d *= counterMult(); kind = 'counter'; label = '反斩'; counterHit(); }
      if (S.finale) {
        S.finale.n++;
        if (S.finale.n >= S.finale.need) { d *= 3; kind = 'ult'; label = '破咒'; breakFinale(); } else { renderFinale(); sfx('tick'); }
      }
      if (W.kind === 'elite' && S.pips > 0) {
        S.pips--;
        if (S.pips === 0) breakShield();
        else { sfx('block'); renderFoeBar(); }
      }
      renderCombo(true);
      if (S.combo % awakeNeed() === 0) awaken();
      heroAttack(); playWord(w);
      var dd = Math.round(d * (0.92 + Math.random() * 0.16)), gold = col.risk || kind === 'crit' || kind === 'counter' || kind === 'ult';
      var n = slashCount(), echo = Math.random() < 0.12 * lv('echo');
      later(0.1, function () {
        var f = S.foes[0];
        if (f) attackFx(f, n, gold);
        strike(dd, kind, label);
        if (echo) later(0.16, function () { var f2 = S.foes[0]; if (f2) attackFx(f2, 1, false); strike(Math.round(dd * 0.5), 'pierce', '回响'); });
      });
      queuePair(0.36);
    } else {
      b.classList.add('is-wrong');
      col.btns.forEach(function (x) { if (x.o === w) x.b.classList.add('is-answer'); });
      markWrong(w);
      adjustR(-(col.risk ? CFG.rDownRisk : CFG.rDownSafe));
      if (W.kind === 'elite' && S.pips > 0 && S.pips < W.pips) {
        S.pips = W.pips; renderFoeBar(); sfx('shield');
        var f0 = S.foes[0]; if (f0) floater(f0.x, f0.y - f0.size * 0.4, '<small>护盾回满</small>', 'weak');
      }
      if (S.finale && S.finale.n) { S.finale.n = 0; renderFinale(); }
      if (S.awakeOn) endAwake(true);
      if (col.risk) later(0.15, function () { hurtHero(CFG.counter(w.t) * S.edmg, '反打'); });
      reveal(w); playWord(w);
      queuePair(1.0);
    }
  }

  // 出招的样子：绯羽砍、夜鸢射。强化越多一下的刀光 / 箭越多，觉醒再多一道
  function heroAttack() { if (S.H.id === 'yeyuan') { restartAnim(heroEl, 'shoot'); sfx('arrow'); } else heroDash(); }
  function attackFx(f, n, gold) {
    var color = gold ? '#FFC84A' : '#FF4D6A', archer = S.H.id === 'yeyuan', h = heroPos();
    for (var i = 0; i < n; i++) (function (i) {
      var go = function () {
        if (archer) { var o = (i - (n - 1) / 2) * 9; arrow(h.x + 24, h.y - 8 + o, f.x - f.size * 0.1, f.y + o * 0.6, color); }
        else slash(f.x + (i ? Math.random() * 30 - 15 : 0), f.y + (i ? Math.random() * 24 - 12 : 0), -0.7 + Math.random() * 0.3 + i * 0.55, f.size * (1.3 - i * 0.1), color, gold ? 14 : 11);
      };
      if (i === 0) go(); else setTimeout(go, i * 45);
    })(i);
  }

  // ======================== 敌人 ========================
  var SLOTS = [[0.58, 0.56], [0.8, 0.3], [0.82, 0.76]];
  function makeFoe(kind, hp) {
    var el = document.createElement('div'); el.className = 'foe foe-' + kind;
    el.innerHTML = '<div class="float">' + SVG[kind] + '</div>' + (kind === 'elite' ? SHIELD_SVG : '') + '<div class="foe-hp"><i></i></div><div class="foe-warn">!</div>';
    foesEl.appendChild(el);
    var f = { kind: kind, hp: hp, max: hp, el: el, hpEl: el.querySelector('.foe-hp i'), x: 0, y: 0, size: 60, fresh: true };
    S.foes.push(f);
    if (S.windup) el.classList.add('windup');
    if (S.t < S.pinUntil) el.classList.add('pinned');
    return f;
  }
  function layoutFoes() {
    var AW = arena.clientWidth, AH = arena.clientHeight;
    S.foes.forEach(function (f, i) {
      var size, p;
      if (f.kind === 'minion') { size = Math.round(Math.min(68, AH * 0.3)); p = SLOTS[Math.min(i, 2)]; }
      else if (f.kind === 'elite') { size = Math.round(Math.min(AW * 0.42, AH * 0.7)); p = [0.7, 0.46]; }
      else { size = Math.round(Math.min(AW * 0.5, AH * 0.78)); p = [0.7, 0.45]; }
      f.size = size; f.el.style.width = size + 'px'; f.el.style.height = size + 'px'; f.el.style.zIndex = 10 - i;
      f.x = p[0] * AW; f.y = clamp(p[1] * AH, size * 0.5 + 8, AH - size * 0.5 - 12);
      var tx = f.x - size / 2, ty = f.y - size / 2;
      if (f.fresh) {
        f.fresh = false; f.el.style.transition = 'none';
        f.el.style.transform = 'translate(' + (AW + 10) + 'px,' + ty + 'px)'; void f.el.offsetWidth; f.el.style.transition = '';
      }
      f.el.style.transform = 'translate(' + tx + 'px,' + ty + 'px)';
    });
  }

  function startWave(i) {
    if (S.over) return;
    S.wave = i; var W = CFG.waves[i];
    foesEl.innerHTML = ''; S.foes = []; S.reserve = 0;
    clearLunge(); S.charge = 0; S.cast = null; S.castCd = 4; S.rage = false; S.pips = 0; S.brokenUntil = 0; S.stunUntil = 0;
    S.waveHp = Math.round(W.hp * hpScale());
    if (W.kind === 'minion') { S.reserve = W.count - W.field; for (var k = 0; k < W.field; k++) makeFoe('minion', S.waveHp); }
    else {
      var f = makeFoe(W.kind, S.waveHp);
      if (W.kind === 'elite') { S.pips = W.pips; f.el.classList.add('shielded'); }
    }
    relayout(); layoutFoes(); renderFoeBar(); renderCast(); setWindup(false);
    $('wave-tag').textContent = (i + 1) + '/3'; $('foe-name').textContent = W.name;
    $('banner-t').textContent = '第 ' + (i + 1) + ' 波';
    $('banner-s').textContent = W.name + (W.kind === 'minion' ? ' ×' + W.count : '') + (S.layer > 1 ? ' · 第 ' + S.layer + ' 层' : '');
    $('banner-tip').textContent = W.tip;
    restartAnim($('banner'), 'is-on'); sfx('wave');
    S.bannerUntil = S.t + 1.8;
    S.cur = null; duel.classList.add('is-wait');
    // 解锁了「开局先选一个强化」：第一波横幅过完先选
    if (i === 0 && META.has('perk', 'startPick')) { S.freePick = true; S.pendingUp = true; }
    queuePair(1.8);
  }

  function strike(dmg, kind, label) {
    if (S.over || !S.foes.length) return;
    var W = wave(), f = S.foes[0];
    var blocked = W.kind === 'elite' && S.pips > 0 && kind !== 'ult' && kind !== 'thorns' && kind !== 'counter';
    dmg = modDmg(f, dmg, kind);
    if (blocked) { kind = 'blocked'; label = '护盾'; }
    var left = dmg, first = true, n = 0;
    while (left > 0 && S.foes.length && n++ < 6) {
      f = S.foes[0];
      var d = W.kind === 'minion' ? Math.min(left, Math.max(1, Math.ceil(f.hp))) : left;
      showHit(f, first ? dmg : d, first ? kind : 'pierce', first ? label : '穿透');
      applyDamage(f, d);
      left -= d; first = false;
      if (W.kind !== 'minion') break;
    }
  }
  function modDmg(f, dmg, kind) {
    var W = wave();
    if (W.kind === 'elite' && kind !== 'thorns') {
      if (S.pips > 0 && kind !== 'ult' && kind !== 'counter') dmg *= W.block;
      else if (S.t < S.brokenUntil) dmg *= W.brokenMult;
    }
    var ex = lv('execute'); if (ex && f.hp / f.max < 0.3) dmg *= 1 + 0.4 * ex;
    if (S.t < S.exposeUntil) dmg *= 1.3;
    return Math.max(1, Math.round(dmg));
  }
  // 伤害越高字越大：局内越打越强看得见
  function dmgSize(n, big) { return Math.round(clamp(30 + 9 * Math.log(n / 40) / Math.LN2, 24, 52) * (big ? 1.18 : 1)); }
  function showHit(f, n, kind, label) {
    var big = kind === 'crit' || kind === 'perfect' || kind === 'ult' || kind === 'counter';
    var cls = kind === 'ult' || kind === 'counter' ? 'ult' : big ? 'crit' : (kind === 'blocked' || kind === 'pierce' || kind === 'thorns') ? 'weak' : '';
    var size = cls === 'weak' ? 0 : kind === 'ult' || kind === 'counter' ? Math.max(48, dmgSize(n, true)) : dmgSize(n, big);
    floater(f.x, f.y - f.size * 0.25, (label ? '<small>' + label + '</small>' : '') + n, cls, size);
    restartAnim(f.el, 'hurt');
    burst(f.x, f.y, big ? 24 : 12, big ? '#FFC84A' : '#FF4D6A', big ? 320 : 220);
    burst(f.x, f.y, 6, '#34D1BF', 160);
    ring(f.x, f.y, big ? '#FFC84A' : '#FF4D6A', f.size * (big ? 0.75 : 0.5));
    if (kind !== 'pierce') {
      S.hitstop = big ? 0.08 : 0.045;
      shake(big ? 9 : 5, big ? 0.2 : 0.14);
      sfx(big ? 'crit' : kind === 'blocked' ? 'block' : 'hit'); buzz(big ? 25 : 10);
    }
  }
  function applyDamage(f, d) {
    f.hp -= d; S.dealt += d;
    f.hpEl.style.transform = 'scaleX(' + clamp(f.hp / f.max, 0, 1) + ')';
    if (f.kind === 'boss' && f.hp > 0) {
      if (!S.rage && f.hp / f.max < 0.5) {
        S.rage = true; f.el.classList.add('rage');
        later(0.3, function () { flash(); toast('<b>它发狂了</b><span>读条更勤</span>', 1300); shake(8, 0.3); });
      }
      if (!S.finaleDone && f.hp / f.max <= CFG.finale.at) { S.finaleDone = true; later(0.35, startFinale); }
    }
    renderFoeBar();
    if (f.hp <= 0) killFoe(f);
  }
  function killFoe(f) {
    var idx = S.foes.indexOf(f); if (idx < 0) return;
    S.foes.splice(idx, 1);
    f.el.classList.remove('windup', 'casting', 'shielded', 'lunging', 'finale'); f.el.classList.add('dead');
    burst(f.x, f.y, f.kind === 'minion' ? 18 : 50, '#34D1BF', f.kind === 'minion' ? 220 : 400);
    setTimeout(function () { f.el.remove(); }, 520);
    var W = wave();
    if (W.kind === 'minion') {
      addCoins(1);
      if (S.reserve > 0) { S.reserve--; makeFoe('minion', S.waveHp); }
      layoutFoes(); renderFoeBar();
      if (!S.foes.length) waveClear();
    } else {
      if (S.cast) { S.cast = null; renderCast(); }
      if (f.kind === 'boss') { slowmo(0.9); callout('终结', '', 'gold'); sfx('kill'); buzz(60); }
      waveClear();
    }
  }
  function waveClear() {
    S.cast = null; S.finale = null; clearLunge(); renderCast(); renderFinale(); setWindup(false); S.charge = 0; $('charge-fill').style.transform = 'scaleX(0)';
    battleEl.classList.remove('is-finale');
    S.fx = { scramble: 0, mask: 0, more: 0 }; renderFxTags();
    S.cur = null; S.pairAt = 0; duel.classList.add('is-wait');
    if (S.wave >= CFG.waves.length - 1) { finish(true); return; }
    S.bannerUntil = S.t + 0.9;
    later(0.9, function () { startWave(S.wave + 1); });
  }

  // 棘甲的护盾
  function breakShield() {
    var W = wave(), f = S.foes[0]; if (!f) return;
    S.pips = 0; S.brokenUntil = S.t + W.broken; S.breaks++;
    f.el.classList.remove('shielded');
    floater(f.x, f.y - f.size * 0.45, '<small>破盾</small>', 'crit');
    burst(f.x, f.y, 30, '#34D1BF', 360); ring(f.x, f.y, '#34D1BF', f.size);
    sfx('break'); shake(8, 0.22); addCoins(3);
    S.charge = Math.max(0, S.charge - 0.3);
    renderFoeBar();
  }
  function reformShield() {
    var W = wave(), f = S.foes[0]; if (!f) return;
    S.pips = W.pips; S.brokenUntil = 0;
    f.el.classList.add('shielded'); sfx('shield');
    floater(f.x, f.y - f.size * 0.45, '<small>护盾回来了</small>', 'weak');
    renderFoeBar();
  }

  // 噬词魇读条
  function castEvery() { return CFG.waves[2].castEvery[S.rage ? 1 : 0]; }
  function startCast() {
    var pool = ['scramble', 'mask', 'more', 'smash'].filter(function (k) { return k !== S.lastSkill; });
    var k = pool[Math.floor(Math.random() * pool.length)]; S.lastSkill = k;
    S.cast = { k: k, t: 0, dur: CFG.waves[2].castTime };
    if (S.foes[0]) S.foes[0].el.classList.add('casting');
    renderCast(); sfx('cast');
    if (!store.get('coachCast', false)) { store.set('coachCast', true); coach('它在<b>读条</b>。读完之前认对一个词就能打断，大招也行', 3000); }
  }
  function interrupt() {
    if (!S.cast) return;
    var f = S.foes[0];
    S.cast = null; renderCast(); S.castCd = castEvery(); S.interrupts++;
    S.stunUntil = S.t + 1.5;
    if (f) {
      f.el.classList.remove('casting'); f.el.classList.add('stunned');
      later(1.5, function () { f.el.classList.remove('stunned'); });
      floater(f.x, f.y - f.size * 0.5, '<small>打断</small>', 'crit');
    }
    sfx('interrupt'); flash(); addCoins(3);
  }
  function castDone() {
    var k = S.cast.k, f = S.foes[0];
    S.cast = null; renderCast(); S.castCd = castEvery();
    if (f) { f.el.classList.remove('casting'); floater(f.x, f.y - f.size * 0.5, '<small>' + SKILLS[k].name + '</small>', 'hurt'); }
    if (k === 'smash') { hurtHero(16 * S.edmg, '重击'); return; }
    var c = S.cur;
    if (c && !c.done) {
      // 正在答的这一题马上生效，算在 3 题里
      S.fx[k] = 3;
      if (k === 'more' && !c.more) {
        c.more = true;
        var used = []; c.cols.forEach(function (col) { used = used.concat(col.opts); });
        c.cols.forEach(function (col) { var d = distractors(col.w, 1, used); used = used.concat(d); col.opts = shuffle(col.opts.concat(d)); });
      } else c.fx[k] = true;
      renderDuel(false);
    } else S.fx[k] = 4;
    renderFxTags(); sfx('enemy'); shake(6, 0.2);
  }

  // 噬词魇的最后大招「归墟」：剩 30% 血时放，连对几个才打得断，打不断重伤
  function startFinale() {
    var f = S.foes[0];
    if (S.over || !f || f.kind !== 'boss') return;
    if (S.cast) { S.cast = null; f.el.classList.remove('casting'); }
    clearLunge(); S.charge = 0; setWindup(false);
    S.finale = { t: 0, dur: CFG.finale.dur, need: CFG.finale.need, n: 0, beat: 0.6 };
    f.el.classList.add('finale');
    battleEl.classList.add('is-finale');
    renderFinale(); renderCast();
    $('coach').classList.remove('is-on'); // 读条的教学说「认对一个就打断」，归墟要连对，别让它挂着误导
    callout('归墟', '连对 ' + CFG.finale.need + ' 个打断它', 'foe');
    sfx('finale'); shake(10, 0.4); buzz(80);
  }
  function endFinale() {
    var f = S.foes[0];
    S.finale = null; renderFinale(); renderCast();
    battleEl.classList.remove('is-finale');
    if (f) f.el.classList.remove('finale');
  }
  function breakFinale() {
    var f = S.foes[0];
    endFinale(); S.spell++;
    S.stunUntil = S.t + 3; S.charge = 0; S.castCd = castEvery();
    if (f) { f.el.classList.add('stunned'); later(3, function () { f.el.classList.remove('stunned'); }); }
    slowmo(0.6); flash('gold'); callout('破咒', '它晕了 3 秒', 'gold'); sfx('spell'); addCoins(5); buzz(50);
  }
  function finaleHit() {
    endFinale(); S.fhit++;
    sfx('enemy'); shake(14, 0.4); flash('foe');
    later(0.15, function () { hurtHero(CFG.finale.dmg * S.edmg, '归墟', true); });
  }

  // 敌人出手：蓄力满了不马上打，先有一小段出手的时间（多长看英雄），这时认对就是反斩
  function setWindup(on) {
    if (S.windup === on) return;
    S.windup = on;
    S.foes.forEach(function (f) { f.el.classList.toggle('windup', on); });
    $('charge').classList.toggle('is-hot', on);
    if (on) sfx('warn');
  }
  function startLunge() {
    var first = !store.get('coachCounter', false);
    S.lunge = { t: 0, dur: counterWin() };
    S.foes.forEach(function (f) { f.el.classList.add('lunging'); });
    panelEl.classList.add('is-danger'); sfx('lunge');
    if (first) {
      // 第一次见到：放慢一些，让她看清这一下能反斩
      store.set('coachCounter', true);
      slowmo(S.lunge.dur / CFG.slow * 0.8);
      coach('它要出手了！这一下认对就是<b>反斩</b>：不挨打，伤害 ×' + S.H.cMult, 3600);
    }
  }
  function clearLunge() {
    if (!S.lunge) return;
    S.lunge = null;
    S.foes.forEach(function (f) { f.el.classList.remove('lunging'); });
    panelEl.classList.remove('is-danger');
  }
  function counterHit() {
    clearLunge(); S.charge = 0; setWindup(false); S.counters++;
    slowmo(0.35); flash('gold'); callout('反斩', '', 'gold'); sfx('counter'); addCoins(2); buzz(30);
    var h = heroPos(); ring(h.x, h.y, '#FFC84A', 90);
  }
  function enemyAttack() {
    S.charge = 0; setWindup(false);
    var W = wave(), f = S.foes[0];
    // 小兵是热身：层数加的伤害只算一半，免得高层死在第一波
    var dmg = W.kind === 'minion' ? W.dmg * S.foes.length * (1 + (S.edmg - 1) / 2) : (W.dmg + (S.rage ? 3 : 0)) * S.edmg;
    if (f) ring(f.x, f.y, '#34D1BF', f.size * 0.7);
    sfx('enemy');
    later(0.12, function () { hurtHero(dmg); });
  }

  // ======================== 主角 ========================
  var hurtT = 0;
  function heroDash() { restartAnim(heroEl, 'dash'); sfx('slash'); }
  function hurtHero(dmg, label, unblockable) {
    if (S.over) return;
    dmg = Math.round(dmg);
    var h = heroPos(), g = lv('guard');
    if (g && !unblockable && S.t >= S.guardAt) {
      S.guardAt = S.t + guardCd(g); renderGuard();
      floater(h.x, h.y - 40, '<small>护体</small>挡下', 'weak'); sfx('block'); ring(h.x, h.y, '#FFC84A', 70);
      return;
    }
    S.heroHp -= dmg; renderHero();
    restartAnim(heroEl, 'hurt'); restartAnim($('vignette'), 'is-on');
    clearTimeout(hurtT); hurtT = setTimeout(function () { heroEl.classList.remove('hurt'); }, 300); // 闪一下就收，不然挨过一次打之后英雄一直发白
    floater(h.x, h.y - 30, (label ? '<small>' + label + '</small>' : '') + '-' + dmg, 'hurt');
    burst(h.x, h.y, 12, '#34D1BF', 220); ring(h.x, h.y, '#34D1BF', 80);
    shake(11, 0.24); buzz(60);
    var th = lv('thorns');
    if (th && S.foes.length) later(0.2, function () { strike(20 * th, 'thorns', '反震'); });
    if (S.heroHp <= 0) finish(false);
  }
  function healHero(n) {
    if (S.heroHp >= S.heroMax) return;
    S.heroHp = Math.min(S.heroMax, S.heroHp + n); renderHero();
    var h = heroPos(); floater(h.x - 20, h.y - 10, '+' + n, 'weak');
  }
  function renderGuard() {
    var on = lv('guard') > 0 && S.t >= S.guardAt;
    if (on !== S.guardOn) { S.guardOn = on; $('guard-ring').classList.toggle('is-on', on); }
  }

  // 觉醒：连对够数进入，几秒内伤害更高、刀光多一道；错一个就断
  function awaken() {
    var was = S.awakeOn;
    S.awakeUntil = S.t + CFG.awake.dur + 2 * lv('awake'); S.awakeOn = true;
    battleEl.classList.add('is-awake');
    if (!was) {
      S.awakes++;
      callout('觉醒', '伤害 ×' + trim(awakeMult()), 'gold'); sfx('awake'); flash('gold'); buzz(40);
      if (!store.get('coachAwake', false)) { store.set('coachAwake', true); coach('连对 ' + awakeNeed() + ' 个进入<b>觉醒</b>：几秒内伤害更高，错一个就断', 3200); }
    } else { callout('觉醒', '续上了', 'gold small'); sfx('lvup'); }
    renderCombo();
  }
  function endAwake(broken) {
    S.awakeUntil = 0; S.awakeOn = false;
    battleEl.classList.remove('is-awake');
    if (broken) { var h = heroPos(); floater(h.x, h.y - 50, '<small>觉醒断了</small>', 'weak'); }
    sfx('awakeEnd'); renderCombo();
  }

  // ======================== 金币和强化 ========================
  function cost() { return CFG.costs[Math.min(S.costIdx, CFG.costs.length - 1)]; }
  function addCoins(n) {
    n = Math.max(1, Math.round(n * (1 + 0.5 * lv('greed'))));
    S.coins += n; renderCoins(true); sfx('coin');
    if (S.coins >= cost()) S.pendingUp = true;
  }
  function openPicker() {
    S.picking = true; S.pendingUp = false;
    var pool = META.cards();
    var opts = shuffle(UPS.filter(function (u) { return pool.indexOf(u.id) >= 0 && lv(u.id) < 3; })).slice(0, 3);
    if (!opts.length) { S.picking = false; S.freePick = false; nextPair(); return; }
    S.pickOpts = opts;
    $('pick-sub').textContent = S.freePick ? '开局先选一个，选完开打' : '金币攒够了，选完接着打。选的时候时间停着';
    var box = $('pick-cards'); box.innerHTML = '';
    opts.forEach(function (u, i) {
      var l = lv(u.id) + 1, b = document.createElement('button');
      b.className = 'card';
      b.innerHTML = '<span class="badge">' + u.ch + '</span><span class="card-txt"><span class="card-name">' + u.name +
        '<small>' + (l === 1 ? '新' : 'Lv' + l) + '</small></span><span class="card-desc">' + u.desc(l) + '</span></span>';
      onTap(b, function () { choose(i); });
      box.appendChild(b);
    });
    $('pick').classList.add('is-on'); $('pick').setAttribute('aria-hidden', 'false');
    sfx('pick');
  }
  function choose(i) {
    var u = S && S.pickOpts[i]; if (!u || !S.picking) return;
    S.ups[u.id] = lv(u.id) + 1;
    if (S.upOrder.indexOf(u.id) < 0) S.upOrder.push(u.id);
    if (u.id === 'guard' && S.ups.guard === 1) S.guardAt = S.t;
    if (S.freePick) S.freePick = false;
    else { S.coins -= cost(); S.costIdx++; }
    $('pick').classList.remove('is-on'); $('pick').setAttribute('aria-hidden', 'true');
    S.picking = false;
    renderCoins(); renderBuild(); renderUlt(); renderGuard(); renderPower();
    if (S.coins >= cost()) S.pendingUp = true;
    nextPair();
  }

  // ======================== 大招 ========================
  function useUlt() {
    if (!S || !S.running || S.paused || S.picking || S.over) return;
    if (S.ult < ultNeed() || !S.foes.length || S.t < S.bannerUntil) { restartAnim($('ult'), 'nope'); return; }
    S.ult = 0; renderUlt(); S.ults++;
    if (S.H.id === 'yeyuan') ultArrows(); else ultBlades();
  }
  // 大招打在归墟上也算数：一次顶 2 个连对
  function ultOnFinale() {
    if (!S.finale) return;
    S.finale.n += 2;
    if (S.finale.n >= S.finale.need) breakFinale(); else renderFinale();
  }
  // 绯羽「落羽」：几刀砍一个，破盾、打断读条。Lv6 强化：7 刀，砍完敌人 4 秒内多受 30% 伤害
  function ultBlades() {
    var W = wave(), plus = META.has('ult', 'feiyu'), n = plus ? 7 : 5;
    var dmg = Math.round(CFG.base * CFG.ultMult * (1 + 0.3 * lv('ult')) * (plus ? 1.25 : 1) * S.pmult);
    flash(); sfx('ult'); heroDash(); callout('落羽', '', 'gold');
    if (S.cast) interrupt();
    if (W.kind === 'elite' && S.pips > 0) breakShield();
    for (var i = 0; i < n; i++) (function (i) {
      later(0.07 * i, function () {
        var f = S.foes[i % Math.max(1, S.foes.length)]; if (!f) return;
        slash(f.x + (Math.random() * 30 - 15), f.y + (Math.random() * 30 - 15), Math.random() * Math.PI, f.size * 1.6, i % 2 ? '#FFC84A' : '#FF4D6A', 12);
        sfx('slash');
      });
    })(i);
    later(0.07 * n + 0.07, function () {
      if (S.cast) interrupt(); // 按下时还没读条、落刀时刚开读，也算打断
      if (W.kind === 'minion') S.foes.slice().forEach(function (f) { if (S.foes.indexOf(f) < 0) return; showHit(f, dmg, 'ult', '落羽'); applyDamage(f, Math.min(dmg, Math.max(1, Math.ceil(f.hp)))); });
      else strike(dmg, 'ult', '落羽');
      if (plus && S.foes.length) { S.exposeUntil = S.t + 4; var f0 = S.foes[0]; floater(f0.x, f0.y - f0.size * 0.55, '<small>破绽 4 秒</small>', 'weak'); }
      ultOnFinale();
    });
  }
  // 夜鸢「千矢」：箭雨打全体，钉住敌人几秒（蓄力停住），打断读条。Lv8 强化：钉 6 秒、伤害更高
  function ultArrows() {
    var plus = META.has('ult', 'yeyuan'), pin = plus ? 6 : 4, W = wave();
    var dmg = Math.round(CFG.base * 4 * (1 + 0.3 * lv('ult')) * (plus ? 1.25 : 1) * S.pmult);
    flash(); sfx('rain'); restartAnim(heroEl, 'shoot'); callout('千矢', '钉住 ' + pin + ' 秒', 'gold');
    if (S.cast) interrupt();
    S.foes.forEach(function (f) {
      for (var k = 0; k < 6; k++) (function (k) {
        setTimeout(function () { arrow(f.x + Math.random() * 70 - 35, -10, f.x + Math.random() * 24 - 12, f.y + Math.random() * 20 - 10, k % 2 ? '#FFC84A' : '#FF4D6A'); }, k * 40);
      })(k);
    });
    later(0.32, function () {
      if (S.cast) interrupt();
      S.pinUntil = S.t + pin; S.pinOn = true;
      clearLunge(); S.charge = Math.min(S.charge, 0.5); setWindup(false);
      S.foes.forEach(function (f) { f.el.classList.add('pinned'); });
      if (W.kind === 'minion') S.foes.slice().forEach(function (f) { if (S.foes.indexOf(f) < 0) return; showHit(f, dmg, 'ult', '千矢'); applyDamage(f, Math.min(dmg, Math.max(1, Math.ceil(f.hp)))); });
      else strike(dmg, 'ult', '千矢');
      ultOnFinale();
    });
  }
  onPress($('ult'), useUlt);

  // ======================== 一局的流程 ========================
  function resetUI() {
    foesEl.innerHTML = ''; renderSkeleton();
    parts = []; slashes = []; rings = []; arrows = [];
    heroEl.className = 'hero'; $('guard-ring').classList.remove('is-on');
    battleEl.classList.remove('is-awake', 'is-finale'); arena.classList.remove('is-slow'); panelEl.classList.remove('is-danger');
    $('charge-fill').style.transform = 'scaleX(0)'; $('charge').classList.remove('is-hot');
    $('fx-tags').innerHTML = ''; $('foe-state').innerHTML = ''; $('coach').classList.remove('is-on'); $('toast').classList.remove('is-on');
    $('finale').classList.remove('is-on'); $('callout').className = 'callout';
    lastSec = -1;
  }
  function startRun() {
    unlockAudio();
    S = newState(); resetUI();
    $('hero-use').setAttribute('href', S.H.shape); $('hero-name').textContent = S.H.name;
    $('ult-name').textContent = S.H.ult; $('ult').setAttribute('aria-label', '大招 ' + S.H.ult);
    renderHero(); renderCombo(); renderCoins(); renderUlt(); renderLv(); renderTimer(); renderBuild(); renderCast(); renderPower();
    show('battle');
    requestAnimationFrame(setVH);
    var ready = $('ready'), txt = $('ready-txt'), me = S;
    txt.className = ''; txt.textContent = '准备'; ready.classList.add('is-on'); sfx('tick');
    setTimeout(function () { if (S !== me) return; txt.textContent = '开打'; txt.className = 'go'; sfx('go'); }, 700);
    setTimeout(function () {
      ready.classList.remove('is-on');
      if (S !== me) return;
      S.running = true; startWave(0);
    }, 1150);
  }

  function finish(win) {
    if (S.over) return;
    S.over = true; S.running = false; S.win = win;
    clearLunge(); setWindup(false); S.cast = null; S.finale = null; renderCast(); renderFinale(); duel.classList.add('is-locked');
    battleEl.classList.remove('is-awake', 'is-finale'); S.awakeOn = false;
    var keys = Object.keys(S.wrong).sort(function (a, b) { return S.wrong[b] - S.wrong[a]; });
    store.set('runR', Math.round(S.r * 100) / 100);
    S.res = META.finishRun({
      win: win, wave: S.wave + 1, cleared: win ? CFG.waves.length : Math.max(0, S.wave), correct: S.correct, answered: S.answered,
      rightSum: S.rightSum, caps: S.caps, starUps: S.starUps, timeLeft: Math.max(0, CFG.dur - S.t),
      hp: Math.max(0, S.heroHp), hpMax: S.heroMax, layer: S.layer, wrong: keys, avenged: S.avenged
    });
    if (win) { var f = arena.querySelector('.foe-boss'); if (f) f.classList.add('dead'); flash(); burst(arena.clientWidth * 0.7, arena.clientHeight * 0.45, 60, '#FFC84A', 420); }
    var me = S;
    setTimeout(function () { if (S !== me) return; sfx(win ? 'win' : 'lose'); showResult(); }, win ? 1300 : 900);
  }

  // ======================== 结算 ========================
  var xpTimers = [];
  function showResult() {
    var W = wave(), R = S.res, t = $('res-title');
    $('res-mode').textContent = '快斩 · 第 ' + S.layer + ' 层 · 最高第 ' + S.maxTier + ' 档';
    t.textContent = S.win ? '胜利' : '没打过'; t.classList.toggle('win', S.win);
    var sub;
    if (S.win) sub = '三波全清，还剩 ' + Math.ceil(S.heroHp) + ' 点血';
    else if (S.heroHp <= 0) sub = '倒在第 ' + (S.wave + 1) + ' 波的' + W.name + '手里';
    else {
      var left = 0;
      if (W.kind === 'minion') { S.foes.forEach(function (f) { left += Math.max(0, f.hp); }); left = (left + S.reserve * S.waveHp) / (W.count * S.waveHp); }
      else left = S.foes[0] ? Math.max(0, S.foes[0].hp) / S.waveHp : 0;
      sub = '时间到，' + W.name + '还剩 ' + Math.round(left * 100) + '% 的血';
    }
    $('res-sub').textContent = sub;
    // 评级（打赢才有）
    var g = R.grade, ge = $('res-grade');
    ge.hidden = !g; ge.className = 'grade' + (g ? ' g-' + g.g : '');
    $('grade-l').textContent = g ? g.g : '';
    $('grade-tag').textContent = g && R.newBest ? '新纪录' : '';
    $('grade-hint').textContent = g ? (g.hint || '又快又准，没怎么挨打') : S.layer > 1 ? '卡关了可以先回第 ' + (S.layer - 1) + ' 层练练，首页能换层' : '输了也有经验，图鉴里收的词也都留着';
    $('res-time').textContent = fmtTime(Math.min(S.t, CFG.dur));
    $('res-combo').textContent = S.maxCombo;
    $('res-acc').textContent = S.answered ? Math.round(S.correct / S.answered * 100) + '%' : '—';
    $('res-counter').textContent = S.counters;
    // 经验
    $('gain-hero').textContent = S.H.name;
    $('gain-xp').textContent = '+' + R.xp;
    var ps = R.parts.filter(function (p) { return p.v > 0; }).map(function (p) { return p.k + ' ' + p.v; });
    if (R.layerMult > 1) ps.push('第 ' + S.layer + ' 层 ×' + trim(R.layerMult));
    if (R.first) ps.push('今天第一局 ×2');
    $('gain-parts').textContent = ps.join(' · ');
    $('res-dex-txt').textContent = S.caps || S.starUps ? '图鉴：新收 ' + S.caps + ' 个' + (S.starUps ? '，升星 ' + S.starUps + ' 个' : '') : '图鉴：这局没有新收的词';
    // 错的词：下局报仇
    var list = $('res-list'); list.innerHTML = '';
    var keys = Object.keys(S.wrong).sort(function (a, b) { return S.wrong[b] - S.wrong[a]; });
    $('res-words-title').textContent = keys.length ? '错了 ' + keys.length + ' 个词 · 下局报仇' : '错的词';
    if (!keys.length) list.innerHTML = '<li class="res-empty">这局一个都没错</li>';
    keys.forEach(function (en) {
      var w = BANK.filter(function (x) { return x.en === en; })[0];
      var li = document.createElement('li');
      li.innerHTML = '<button class="w-play" aria-label="听 ' + w.en + '"><span class="ico-sound"></span></button><span class="w-en">' + w.en +
        '</span><span class="w-zh">' + w.zh + '</span><span class="w-n">错 ' + S.wrong[en] + ' 次</span><span class="w-tier">' + w.t + ' 档</span>';
      onTap(li.querySelector('.w-play'), function () { unlockAudio(); playWord(w); });
      list.appendChild(li);
    });
    var up = S.win && META.P.layer > S.layer;
    $('btn-again').textContent = up ? '挑战第 ' + META.P.layer + ' 层' : '再打一局';
    show('result'); $('res-scroll').scrollTop = 0;
    if (g && !reduceMotion) { restartAnim(ge, 'slam'); setTimeout(function () { sfx('grade'); }, 380); }
    animateXp(R);
  }
  function unlockRow(ch, name, desc) {
    var li = document.createElement('li'); li.className = 'unlock';
    li.innerHTML = '<span class="badge">' + ch + '</span><span class="unlock-txt"><b>' + name + '</b><small>' + desc + '</small></span>';
    $('res-unlocks').appendChild(li);
  }
  function unlockCh(u) { return u.kind === 'card' ? UPMAP[u.id].ch : u.kind === 'hero' ? '鸢' : u.kind === 'ult' ? '招' : '升'; }
  // 经验条一段段涨：每升一级停一下，金色闪，解锁的东西一条条出来
  function animateXp(R) {
    xpTimers.forEach(clearTimeout); xpTimers = [];
    var fill = $('xp-fill'), lvEl = $('gain-lv'), bar = fill.parentNode;
    $('res-unlocks').innerHTML = '';
    function setBar(p, anim) { fill.style.transition = anim ? '' : 'none'; fill.style.transform = 'scaleX(' + p + ')'; }
    function levelUp(L) {
      lvEl.textContent = 'Lv ' + L; restartAnim(lvEl, 'pop'); restartAnim(bar, 'lvflash');
      var us = R.unlocks.filter(function (u) { return u.lv === L; });
      us.forEach(function (u) { unlockRow(unlockCh(u), 'Lv ' + L + ' 解锁 · ' + u.name, u.desc); });
      if (!us.length) unlockRow('升', '升到 Lv ' + L, '生命 +' + META.CFG.hpPerLv + '，伤害 +' + Math.round(META.CFG.dmgPerLv * 100) + '%');
      sfx(us.some(function (u) { return u.kind === 'hero'; }) ? 'unlock' : 'lvup');
    }
    function layerRow() { if (R.layerUp) unlockRow('层', '第 ' + R.layerUp + ' 层开了', '敌人更厚、打人更疼，经验也更多'); }
    lvEl.textContent = 'Lv ' + R.before.lv;
    setBar(R.before.pct, false);
    if (reduceMotion) {
      for (var L = R.before.lv + 1; L <= R.after.lv; L++) levelUp(L);
      setBar(R.after.pct, false); layerRow(); return;
    }
    var at = 450;
    for (var l = R.before.lv + 1; l <= R.after.lv; l++) (function (L) {
      xpTimers.push(setTimeout(function () { setBar(1, true); }, at));
      xpTimers.push(setTimeout(function () { setBar(0, false); levelUp(L); }, at + 650));
      at += 950;
    })(l);
    xpTimers.push(setTimeout(function () { setBar(R.after.pct, true); }, at));
    xpTimers.push(setTimeout(layerRow, at + 400));
  }

  // ======================== 首页 ========================
  function refreshHome() {
    var P = META.P, info = META.levelOf(P.xp), H = META.hero(), first = P.runs === 0, dc = META.dexCount(BANK);
    $('home-hero-use').setAttribute('href', H.shape);
    $('home-hero-name').textContent = H.name; $('home-hero-tag').textContent = H.tag;
    Array.prototype.forEach.call(document.querySelectorAll('.hero-tab'), function (b) {
      var id = b.getAttribute('data-hero'), ok = META.has('hero', id), on = id === H.id;
      b.classList.toggle('is-locked', !ok); b.setAttribute('aria-checked', on ? 'true' : 'false');
      b.querySelector('small').textContent = ok ? (on ? '出战' : '') : 'Lv' + META.HEROES[id].lv + ' 解锁';
    });
    $('hero-style').textContent = H.style + ' · 大招「' + H.ult + '」';
    $('home-rules').hidden = !first; $('home-prog').hidden = first;
    $('prog-lv').textContent = 'Lv ' + info.lv;
    $('prog-fill').style.transform = 'scaleX(' + info.pct + ')';
    var nx = META.nextUnlock();
    $('prog-next').textContent = nx ? '再 ' + META.xpTo(nx.lv) + ' 经验：' + nx.name : '再 ' + (info.need - info.cur) + ' 经验升 Lv ' + (info.lv + 1);
    // 层：打赢过才出现
    $('layer-row').hidden = P.layerMax < 2;
    var fx = META.layerFx(P.layer);
    $('layer-n').textContent = '第 ' + P.layer + ' 层' + (P.layer === P.layerMax ? '' : ' / ' + P.layerMax);
    $('layer-eff').textContent = P.layer === 1 ? '最开始的一层' : '敌人血 +' + Math.round((fx.hp - 1) * 100) + '% · 伤害 +' + Math.round((fx.dmg - 1) * 100) + '% · 经验 +' + Math.round((fx.xp - 1) * 100) + '%';
    $('layer-down').disabled = P.layer <= 1; $('layer-up').disabled = P.layer >= P.layerMax;
    $('dex-n').textContent = dc.n; $('dex-total').textContent = '/' + dc.total;
    var note = [], r = store.get('runR', null);
    if (first) note.push('三波：影兵、棘甲、噬词魇，约 3 分钟');
    else {
      if (P.day !== META.today()) note.push('今天第一局经验 ×2');
      if (P.grudge.length) note.push(P.grudge.length + ' 个词等你报仇');
      if (note.length < 2 && r != null) note.push('从第 ' + Math.floor(startR(r)) + ' 档开始');
    }
    $('home-note').textContent = note.join(' · ');
  }
  var styleTimer = 0;
  Array.prototype.forEach.call(document.querySelectorAll('.hero-tab'), function (b) {
    onTap(b, function () {
      var id = b.getAttribute('data-hero'), H = META.HEROES[id];
      if (!META.has('hero', id)) {
        var el = $('hero-style'); el.textContent = H.name + '：Lv' + H.lv + ' 解锁，还差 ' + META.xpTo(H.lv) + ' 经验'; el.classList.add('is-hint');
        restartAnim(b, 'nope'); clearTimeout(styleTimer);
        styleTimer = setTimeout(function () { el.classList.remove('is-hint'); refreshHome(); }, 2200);
        return;
      }
      if (META.P.hero === id) return;
      META.setHero(id); refreshHome();
      var art = $('home-hero-use').parentNode;
      if (art.animate && !reduceMotion) art.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'cubic-bezier(0.2, 0, 0, 1)' });
    });
  });
  onTap($('layer-down'), function () { META.setLayer(META.P.layer - 1); refreshHome(); });
  onTap($('layer-up'), function () { META.setLayer(META.P.layer + 1); refreshHome(); });

  // ======================== 图鉴 ========================
  var dexTier = 0, dexFrom = 'home';
  function openDex(from) {
    dexFrom = from;
    // 默认打开收得最多的那一档（一样多取高档），第一眼看到的是收获，不是一排灰格子
    if (!dexTier) { var dc0 = META.dexCount(BANK), best = 0; dexTier = 1; for (var t = 4; t >= 1; t--) if (dc0.tiers[t][0] > best) { best = dc0.tiers[t][0]; dexTier = t; } }
    renderDex(); show('dex'); $('dex-list').scrollTop = 0;
  }
  function renderDex() {
    var dc = META.dexCount(BANK), P = META.P;
    $('dex-count').textContent = '已收 ' + dc.n + '/' + dc.total;
    var tabs = '';
    for (var t = 1; t <= 4; t++) {
      tabs += '<button class="dex-tab" role="tab" data-t="' + t + '" aria-selected="' + (t === dexTier) + '">第 ' + t + ' 档<small>' + dc.tiers[t][0] + '/' + dc.tiers[t][1] + '</small></button>';
    }
    $('dex-tabs').innerHTML = tabs;
    Array.prototype.forEach.call($('dex-tabs').children, function (b) {
      onTap(b, function () { dexTier = +b.getAttribute('data-t'); renderDex(); $('dex-list').scrollTop = 0; });
    });
    var list = $('dex-list'); list.innerHTML = '';
    BANK.filter(function (w) { return w.t === dexTier; }).forEach(function (w) {
      var s = META.stars(w.en), li = document.createElement('li'), g = P.grudge.indexOf(w.en) >= 0;
      li.className = 'dx' + (s ? '' : ' is-locked') + (g ? ' is-grudge' : '');
      var st = '<span class="dx-stars" aria-label="' + s + ' 星">' + [1, 2, 3].map(function (k) { return '<i' + (k <= s ? ' class="on"' : '') + '></i>'; }).join('') + '</span>';
      if (s) {
        li.innerHTML = '<button class="dx-btn" aria-label="听 ' + w.en + '"><span class="dx-en">' + w.en + '</span><span class="dx-zh">' + w.zh + '</span>' + st + (g ? '<span class="grudge-tag">报仇</span>' : '') + '</button>';
        onTap(li.firstChild, function () { unlockAudio(); playWord(w); restartAnim(li.firstChild, 'tap'); });
      } else {
        li.innerHTML = '<div class="dx-btn"><span class="dx-en">' + w.en[0] + '<em>' + new Array(w.en.length).join('·') + '</em></span><span class="dx-zh">' +
          (g ? '上局错过' : '还没收服') + '</span>' + st + (g ? '<span class="grudge-tag">报仇</span>' : '') + '</div>';
      }
      list.appendChild(li);
    });
  }
  onTap($('btn-dex'), function () { openDex('home'); });
  onTap($('res-dex'), function () { openDex('result'); });
  onTap($('dex-back'), function () { if (dexFrom === 'home') refreshHome(); show(dexFrom); });
  function sheet(id, on) { $(id).classList.toggle('is-on', on); $(id).setAttribute('aria-hidden', on ? 'false' : 'true'); }
  onTap($('dex-reset'), function () { sheet('reset-sheet', true); });
  onTap($('reset-no'), function () { sheet('reset-sheet', false); });
  onTap($('reset-yes'), function () { META.reset(); sheet('reset-sheet', false); dexTier = 0; refreshHome(); show('home'); });

  // ======================== 主循环 ========================
  var lastTs = 0;
  function tick(dt) {
    var g = dt;
    if (S.slow > 0) { S.slow -= dt; g = dt * CFG.slow; if (S.slow <= 0) { S.slow = 0; arena.classList.remove('is-slow'); } }
    if (S.hitstop > 0) S.hitstop -= dt; else update(g);
  }
  function loop(ts) {
    var dt = Math.min(0.05, (ts - (lastTs || ts)) / 1000); lastTs = ts;
    if (S && S.running && !S.paused && !S.picking) tick(dt);
    if (S && S.shake && !S.paused) {
      S.shake.t += dt; var k = 1 - S.shake.t / S.shake.dur;
      $('shake').style.transform = k > 0 ? 'translate(' + ((Math.random() * 2 - 1) * S.shake.mag * k).toFixed(1) + 'px,' + ((Math.random() * 2 - 1) * S.shake.mag * k).toFixed(1) + 'px)' : '';
      if (k <= 0) S.shake = null;
    }
    if (!S || (!S.paused && !S.picking)) drawFx(S && S.slow > 0 ? dt * CFG.slow : dt);
    requestAnimationFrame(loop);
  }
  function update(dt) {
    S.t += dt;
    for (var i = S.tasks.length - 1; i >= 0; i--) {
      if (S.tasks[i].at <= S.t) { var task = S.tasks.splice(i, 1)[0]; task.fn(); if (!S.running) return; }
    }
    if (S.over) return;
    var W = wave();
    if (S.awakeOn && S.t >= S.awakeUntil) endAwake(false);
    if (S.pinOn && S.t >= S.pinUntil) { S.pinOn = false; S.foes.forEach(function (f) { f.el.classList.remove('pinned'); }); renderFoeBar(); }
    if (S.t >= S.bannerUntil && S.foes.length) {
      if (W.kind === 'elite' && S.pips === 0 && S.brokenUntil) {
        if (S.t >= S.brokenUntil) reformShield(); else renderFoeBar();
      }
      if (S.finale) {
        var F = S.finale; F.t += dt; F.beat -= dt; renderCast();
        if (F.beat <= 0) { sfx('beat'); F.beat = 1 - 0.55 * (F.t / F.dur); }
        if (F.t >= F.dur) finaleHit();
      } else if (W.kind === 'boss') {
        if (S.cast) { S.cast.t += dt; renderCast(); if (S.cast.t >= S.cast.dur) castDone(); }
        else if (S.t >= S.stunUntil && !S.lunge) { S.castCd -= dt; if (S.castCd <= 0) startCast(); }
      }
      if (S.pinOn) renderFoeBar();
      var calm = S.cast || S.finale || S.pinOn || S.t < S.stunUntil || (W.kind === 'elite' && S.t < S.brokenUntil);
      if (S.lunge) {
        S.lunge.t += dt;
        if (S.lunge.t >= S.lunge.dur) { clearLunge(); enemyAttack(); }
      } else {
        if (!calm) S.charge += dt / W.charge;
        if (S.charge >= 1) { S.charge = 1; startLunge(); }
      }
      setWindup(!!S.lunge || S.charge >= CFG.warn);
      $('charge-fill').style.transform = 'scaleX(' + clamp(S.charge, 0, 1) + ')';
      if (!S.running) return;
    }
    if (S.pairAt && S.t >= S.pairAt && S.t >= S.bannerUntil && S.foes.length && !S.picking) { S.pairAt = 0; nextPair(); }
    var c = S.cur;
    if (c && !c.done) {
      var rt = S.t - c.at, f = lv('focus') * 0.4;
      c.cols.forEach(function (col) {
        var t = col.w.t;
        col.speed.style.transform = 'scaleX(' + clamp(1 - rt / (CFG.ok(t) + f), 0, 1) + ')';
        col.speed.className = rt <= CFG.fast(t) + f ? '' : rt <= CFG.ok(t) + f ? 't-good' : 't-hit';
      });
    }
    if (S.awakeOn) renderCombo();
    renderGuard();
    renderTimer();
    if (S.t >= CFG.dur && !S.over) finish(false);
  }
  requestAnimationFrame(loop);

  // ======================== 按钮 ========================
  function pause() {
    if (!S || !S.running || S.paused || S.picking) return;
    S.paused = true; renderBuild(); sheet('pause-sheet', true);
  }
  function resume() { if (!S) return; S.paused = false; sheet('pause-sheet', false); }
  onTap($('btn-pause'), pause);
  onTap($('btn-resume'), resume);
  onTap($('btn-restart'), function () { resume(); S.running = false; S.over = true; startRun(); });
  onTap($('btn-quit'), function () { resume(); S.running = false; S.over = true; refreshHome(); show('home'); });
  onTap($('btn-sound'), function () { setSound(!soundOn); });
  document.addEventListener('visibilitychange', function () { if (document.hidden) pause(); });
  onTap($('btn-start'), startRun);
  onTap($('btn-again'), function () { xpTimers.forEach(clearTimeout); startRun(); });
  onTap($('btn-home'), function () { xpTimers.forEach(clearTimeout); refreshHome(); show('home'); });

  setSound(soundOn);
  refreshHome();
  setVH();

  // 自测用：快进时间、替玩家选强化、放大招。正常游戏不会调用
  window.__run = {
    get S() { return S; }, CFG: CFG, META: META,
    step: function (dt) { if (S && S.running && !S.paused && !S.picking) tick(dt); },
    choose: function (i) { choose(i); }, ult: function () { useUlt(); },
    home: function () { xpTimers.forEach(clearTimeout); refreshHome(); show('home'); }
  };
})();
