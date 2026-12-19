/* 单词开黑 · 局外养成（第三轮）
 * 只管数据和规则，不碰页面：英雄等级和经验、解锁表、单词图鉴、层、评级、每天第一局。
 * 全部存在这台手机浏览器的 localStorage（键 kh3），不注册、不上传。数值用 scripts/run-bot.js 模拟 7 天调过。
 */
(function () {
  'use strict';
  var KEY = 'kh3';

  // ======================== 数值 ========================
  var CFG = {
    need: function (lv) { return lv === 1 ? 120 : 200 + 80 * (lv - 1); }, // 从 lv 升到 lv+1 要的经验；1 级特别短，第一局打完就到 2 级
    hpPerLv: 3, dmgPerLv: 0.06,                        // 每升一级：生命 +3、伤害 +6%（要让手慢的人练几天也能打赢 boss）
    layerHp: 0.04, layerDmg: 0.12, layerXp: 0.1, layerCap: 30, // 每高一层：敌人血 +4%、伤害 +12%，经验 +10%（血加多了会磨到时间到，输得憋屈）
    xpRight: 0.5,                                       // 认对：词的档数加起来 × 0.5
    xpNew: 1, xpStar: 1,                                // 图鉴：新收一个词、升一星
    xpWave: 10, xpWin: 30, xpGrade: { S: 30, A: 20, B: 10 },
    firstToday: 2                                       // 每天第一局经验 ×2
  };

  // 两个原创英雄。perfect：「神速」伤害倍数；cWin：反斩时间窗（秒）；cMult：反斩伤害倍数
  var HEROES = {
    feiyu: { id: 'feiyu', name: '绯羽', tag: '念出的词就是她的刀', lv: 1, ult: '落羽', shape: '#hero-shape',
      style: '认得越快伤害越高', perfect: 1.5, cWin: 0.6, cMult: 2 },
    yeyuan: { id: 'yeyuan', name: '夜鸢', tag: '等它出手，再一箭反击', lv: 4, ult: '千矢', shape: '#hero2-shape',
      style: '反斩更好接，反斩伤害 ×3', perfect: 1.2, cWin: 1.0, cMult: 3 }
  };

  var BASE_CARDS = ['crit', 'leech', 'combo', 'ult', 'risk', 'guard'];
  // 解锁表：每级一个新东西，排满一周（第 1 天升得快，第 3～5 天也有新东西）
  var UNLOCKS = [
    { lv: 2, kind: 'card', id: 'focus', name: '新强化「专注」', desc: '神速、迅捷的时间更宽' },
    { lv: 3, kind: 'card', id: 'counter', name: '新强化「伺隙」', desc: '反斩更好接，伤害更高' },
    { lv: 4, kind: 'hero', id: 'yeyuan', name: '新英雄「夜鸢」', desc: '反斩的时间更宽，反斩伤害 ×3' },
    { lv: 5, kind: 'card', id: 'execute', name: '新强化「斩杀」', desc: '敌人残血时伤害更高' },
    { lv: 6, kind: 'ult', id: 'feiyu', name: '落羽强化', desc: '7 刀，砍完敌人 4 秒内多受 30% 伤害' },
    { lv: 7, kind: 'card', id: 'awake', name: '新强化「沸血」', desc: '觉醒更久、更疼' },
    { lv: 8, kind: 'ult', id: 'yeyuan', name: '千矢强化', desc: '钉住 6 秒，伤害更高' },
    { lv: 9, kind: 'card', id: 'echo', name: '新强化「回响」', desc: '认对时有几率多打一下' },
    { lv: 10, kind: 'perk', id: 'startPick', name: '开局先选一个强化', desc: '每局一开打就能选' },
    { lv: 11, kind: 'card', id: 'greed', name: '新强化「财运」', desc: '金币更多' },
    { lv: 12, kind: 'perk', id: 'awake8', name: '觉醒只要连对 8 个', desc: '原来要 10 个' },
    { lv: 13, kind: 'card', id: 'thorns', name: '新强化「反震」', desc: '挨打时反弹伤害' },
    { lv: 15, kind: 'perk', id: 'hp20', name: '开局多 20 点血', desc: '两个英雄都算' }
  ];

  // ======================== 存取 ========================
  function fresh() {
    return { v: 1, xp: 0, hero: 'feiyu', layer: 1, layerMax: 1, runs: 0, wins: 0, day: -1, best: '', words: {}, grudge: [] };
  }
  var P = load();
  function load() {
    var p = null;
    try { p = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
    var f = fresh();
    if (!p || typeof p !== 'object') return f;
    for (var k in f) if (!(k in p)) p[k] = f[k];
    return p;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(P)); } catch (e) {} }
  function reset() {
    P = fresh(); save();
    // 连教学提示一起清掉，清空后就跟第一次打开一样
    try { ['runR', 'wrongWords2', 'coach2', 'coachUlt', 'coachCast', 'coachCounter', 'coachAwake'].forEach(function (k) { localStorage.removeItem(k); }); } catch (e) {}
  }

  // 按本地日期算第几天；自动玩家可以用 window.__fakeDay 假装过了几天
  function today() {
    if (window.__fakeDay != null) return window.__fakeDay;
    var d = new Date();
    return Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 86400000);
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  // ======================== 等级 ========================
  function levelOf(xp) {
    var lv = 1, cur = xp;
    while (cur >= CFG.need(lv)) { cur -= CFG.need(lv); lv++; }
    return { lv: lv, cur: cur, need: CFG.need(lv), pct: cur / CFG.need(lv) };
  }
  function lv() { return levelOf(P.xp).lv; }
  function has(kind, id) {
    var L = lv();
    if (kind === 'hero' && HEROES[id] && HEROES[id].lv <= 1) return true;
    for (var i = 0; i < UNLOCKS.length; i++) { var u = UNLOCKS[i]; if (u.kind === kind && u.id === id) return u.lv <= L; }
    return false;
  }
  function cards() {
    var L = lv();
    return BASE_CARDS.concat(UNLOCKS.filter(function (u) { return u.kind === 'card' && u.lv <= L; }).map(function (u) { return u.id; }));
  }
  function heroHp() { return 100 + CFG.hpPerLv * (lv() - 1) + (has('perk', 'hp20') ? 20 : 0); }
  function dmgMult() { return 1 + CFG.dmgPerLv * (lv() - 1); }
  function nextUnlock() {
    var L = lv();
    for (var i = 0; i < UNLOCKS.length; i++) if (UNLOCKS[i].lv > L) return UNLOCKS[i];
    return null;
  }
  // 还差多少经验到某一级
  function xpTo(target) { var need = 0; for (var l = 1; l < target; l++) need += CFG.need(l); return Math.max(0, need - P.xp); }
  function unlocksBetween(a, b) { return UNLOCKS.filter(function (u) { return u.lv > a && u.lv <= b; }); }

  // ======================== 层 ========================
  function layerFx(L) { return { hp: 1 + CFG.layerHp * (L - 1), dmg: 1 + CFG.layerDmg * (L - 1), xp: 1 + CFG.layerXp * (L - 1) }; }
  function setLayer(L) { P.layer = clamp(L, 1, P.layerMax); save(); return P.layer; }
  function setHero(id) { if (HEROES[id] && has('hero', id)) { P.hero = id; save(); } return P.hero; }
  function hero() { return HEROES[P.hero] && has('hero', P.hero) ? HEROES[P.hero] : HEROES.feiyu; }

  // ======================== 图鉴 ========================
  // 第一次认对收进图鉴（1 星），之后哪天再认对、且跟上次升星不是同一天，就升一星，最多 3 星。星星只涨不掉。
  function hitWord(en) {
    var d = today(), w = P.words[en];
    if (!w) { P.words[en] = [1, d]; save(); return 'new'; }
    if (w[0] < 3 && d > w[1]) { w[0]++; w[1] = d; save(); return 'star'; }
    return null;
  }
  function stars(en) { var w = P.words[en]; return w ? w[0] : 0; }
  function dexCount(bank) {
    var out = { n: 0, total: bank.length, stars: 0, tiers: { 1: [0, 0], 2: [0, 0], 3: [0, 0], 4: [0, 0] } };
    bank.forEach(function (w) {
      var s = stars(w.en); out.tiers[w.t][1]++;
      if (s) { out.n++; out.stars += s; out.tiers[w.t][0]++; }
    });
    return out;
  }

  // ======================== 评级（打赢才评） ========================
  function grade(s) {
    if (!s.win) return null;
    var acc = s.answered ? s.correct / s.answered : 0;
    var a = clamp((acc - 0.6) / 0.35, 0, 1), sp = clamp(s.timeLeft / 60, 0, 1), h = clamp(s.hp / s.hpMax, 0, 1);
    var score = 50 + 20 * a + 15 * sp + 15 * h;
    var g = score >= 86 ? 'S' : score >= 72 ? 'A' : 'B', hint = '';
    if (g !== 'S') {
      var low = [[a, '少错几个'], [sp, '再快一点'], [h, '少挨几下']].sort(function (x, y) { return x[0] - y[0]; })[0];
      hint = '想拿 ' + (g === 'A' ? 'S' : 'A') + '：' + low[1];
    }
    return { g: g, score: Math.round(score), hint: hint };
  }
  var GRADE_RANK = { '': 0, B: 1, A: 2, S: 3 };

  // ======================== 一局打完 ========================
  // s：{ win, wave（打到第几波，从 1 算）, cleared（清掉几波）, correct, answered, rightSum（认对的词的档数加起来）,
  //      caps, starUps, timeLeft, hp, hpMax, layer, wrong: [英文…]（这局错的，错得多的在前）, avenged: [英文…] }
  function finishRun(s) {
    var before = levelOf(P.xp), d = today(), first = P.day !== d, L = s.layer || 1;
    var gr = grade(s);
    var parts = [
      { k: '认对', v: Math.round(s.rightSum * CFG.xpRight) },
      { k: '图鉴', v: s.caps * CFG.xpNew + s.starUps * CFG.xpStar },
      { k: '过关', v: s.cleared * CFG.xpWave + (s.win ? CFG.xpWin : 0) + (gr ? CFG.xpGrade[gr.g] : 0) }
    ];
    var raw = parts.reduce(function (a, p) { return a + p.v; }, 0);
    var fx = layerFx(L), total = Math.round(raw * fx.xp * (first ? CFG.firstToday : 1));
    P.xp += total; P.runs++; P.day = d;
    var layerUp = 0, newBest = false;
    if (s.win) {
      P.wins++;
      if (L >= P.layerMax && P.layerMax < CFG.layerCap) { P.layerMax = L + 1; layerUp = L + 1; }
      P.layer = Math.min(L + 1, P.layerMax);
      if (gr && GRADE_RANK[gr.g] > GRADE_RANK[P.best || '']) { newBest = !!P.best; P.best = gr.g; }
    }
    // 要报仇的词：这局错的 + 以前没报成的，最多 8 个
    var keep = P.grudge.filter(function (en) { return s.avenged.indexOf(en) < 0 && s.wrong.indexOf(en) < 0; });
    P.grudge = s.wrong.concat(keep).slice(0, 8);
    save();
    var after = levelOf(P.xp);
    return {
      xp: total, parts: parts, layerMult: fx.xp, first: first, before: before, after: after,
      unlocks: unlocksBetween(before.lv, after.lv), layerUp: layerUp, grade: gr, newBest: newBest
    };
  }

  window.META = {
    CFG: CFG, HEROES: HEROES, UNLOCKS: UNLOCKS,
    get P() { return P; },
    save: save, reset: reset, today: today,
    levelOf: levelOf, lv: lv, has: has, cards: cards, heroHp: heroHp, dmgMult: dmgMult,
    nextUnlock: nextUnlock, xpTo: xpTo, unlocksBetween: unlocksBetween,
    layerFx: layerFx, setLayer: setLayer, setHero: setHero, hero: hero,
    hitWord: hitWord, stars: stars, dexCount: dexCount, grade: grade, finishRun: finishRun
  };
})();
