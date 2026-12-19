/* ============================================================
 * Pixel Sudoku Quest - 游戏主逻辑
 * 战斗 / 连击 / HP / 道具 / 关卡 / 成就 / 存档 / 特效
 * ============================================================ */
(function () {
  'use strict';

  var LEVEL_ORDER = ['village', 'trial', 'easy', 'medium', 'hard', 'expert'];
  var LEVEL_META = {
    village: { sprite: 'spr-slime', desc: '2×2 宫格 · 熟悉挥剑的感觉', hp: 5, time: 0, reward: 30 },
    trial:   { sprite: 'spr-bat',   desc: '2×3 宫格 · 森林里的试炼', hp: 5, time: 0, reward: 50 },
    easy:    { sprite: 'spr-skeleton', desc: '3×3 宫格 · 地牢守卫', hp: 4, time: 0, reward: 80 },
    medium:  { sprite: 'spr-ghost', desc: '3×3 宫格 · 更少的线索', hp: 4, time: 0, reward: 120 },
    hard:    { sprite: 'spr-knight', desc: '3×3 宫格 · 精英敌人', hp: 3, time: 600, reward: 180 },
    expert:  { sprite: 'spr-boss', desc: '魔王关 · 10 分钟限时决战', hp: 3, time: 600, reward: 300 }
  };
  var ACHIEVEMENTS = [
    { id: 'firstBlood', icon: '⚔', name: '初出茅庐', desc: '完成第一次远征' },
    { id: 'noHint', icon: '✦', name: '独立推理', desc: '不用提示通关任意关卡' },
    { id: 'combo10', icon: '⚡', name: '连击大师', desc: '达成 10 连击' },
    { id: 'speed', icon: '⏱', name: '速通者', desc: '5 分钟内通关 9×9 关卡' },
    { id: 'fullHealth', icon: '♥', name: '毫发无伤', desc: '满血通关任意关卡' },
    { id: 'allClear', icon: '★', name: '地牢征服者', desc: '通关全部 6 个关卡' },
    { id: 'rich', icon: '◈', name: '富甲一方', desc: '累计获得 500 金币' },
    { id: 'bossSlayer', icon: '☠', name: '弑魔者', desc: '击败魔王（专家关）' }
  ];
  var COST = { hint: 20, freeze: 30, bomb: 40 };

  // ---------- 状态 ----------
  var save = loadSave();
  var game = null;
  var timerId = null;
  var currentView = 'menu';

  // ---------- DOM 快捷 ----------
  function $(id) { return document.getElementById(id); }
  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html !== undefined) e.innerHTML = html;
    return e;
  }
  function showView(name) {
    currentView = name;
    document.querySelectorAll('.view').forEach(function (v) { v.classList.remove('active'); });
    $('view-' + name).classList.add('active');
  }

  // ---------- 存档 ----------
  function defaultSave() {
    return {
      coins: 0,
      unlocked: 1,
      stars: {},
      achievements: {},
      totalCoinsEarned: 0,
      cleared: [],
      soundOn: true,
      lastLevel: 0
    };
  }
  function loadSave() {
    try {
      var raw = localStorage.getItem('pixel-sudoku-quest-save');
      if (!raw) return defaultSave();
      var data = JSON.parse(raw);
      var d = defaultSave();
      for (var k in d) if (!(k in data)) data[k] = d[k];
      return data;
    } catch (e) { return defaultSave(); }
  }
  function persist() {
    try { localStorage.setItem('pixel-sudoku-quest-save', JSON.stringify(save)); } catch (e) {}
  }

  // ---------- 视图渲染 ----------
  function renderMenu() {
    var clearedCount = save.cleared.length;
    var starTotal = 0;
    for (var k in save.stars) starTotal += save.stars[k];
    $('menuStats').innerHTML =
      '<div class="stat-chip">◈ 金币 <b>' + save.coins + '</b></div>' +
      '<div class="stat-chip">★ 星星 <b>' + starTotal + '/' + (LEVEL_ORDER.length * 3) + '</b></div>' +
      '<div class="stat-chip">⚔ 通关 <b>' + clearedCount + '/' + LEVEL_ORDER.length + '</b></div>' +
      '<div class="stat-chip">✦ 成就 <b>' + Object.keys(save.achievements).length + '/' + ACHIEVEMENTS.length + '</b></div>';
    $('btnContinue').style.display = clearedCount > 0 || save.unlocked > 1 ? '' : 'none';
  }

  function renderMap() {
    $('mapCoins').textContent = save.coins;
    var wrap = $('mapPath');
    wrap.innerHTML = '';
    LEVEL_ORDER.forEach(function (key, i) {
      var cfg = SudokuCore.LEVELS[key];
      var meta = LEVEL_META[key];
      var unlocked = i < save.unlocked;
      var stars = save.stars[key] || 0;
      var node = el('div', 'map-node' + (unlocked ? '' : ' locked') + (save.cleared.indexOf(key) >= 0 ? ' cleared' : '') + (i === LEVEL_ORDER.length - 1 ? ' boss' : ''));
      var starHtml = '';
      for (var s = 0; s < 3; s++) starHtml += '<svg class="' + (s < stars ? '' : 'empty') + '"><use href="#spr-star"/></svg>';
      node.innerHTML =
        '<svg class="map-sprite"><use href="#' + meta.sprite + '"/></svg>' +
        '<div class="map-info"><h3>' + cfg.label + ' · ' + cfg.size + '×' + cfg.size + (meta.time ? ' ⏱' : '') + '</h3>' +
        '<p>' + meta.desc + '</p><div class="map-stars">' + starHtml + '</div></div>' +
        '<div class="map-status ' + (unlocked ? (save.cleared.indexOf(key) >= 0 ? 'done' : 'open') : 'lock') + '">' +
        (unlocked ? (save.cleared.indexOf(key) >= 0 ? '已通关' : '挑战') : '未解锁') + '</div>';
      if (unlocked) node.addEventListener('click', function () { Sound.play('click'); startLevel(i); });
      wrap.appendChild(node);
    });
  }

  function renderAchievements() {
    var grid = $('achGrid');
    grid.innerHTML = '';
    ACHIEVEMENTS.forEach(function (a) {
      var got = !!save.achievements[a.id];
      var card = el('div', 'ach-card ' + (got ? 'unlocked' : 'locked'));
      card.innerHTML =
        '<div class="ach-icon">' + (got ? a.icon : '?') + '</div>' +
        '<div><h4>' + a.name + '</h4><p>' + a.desc + '</p></div>';
      grid.appendChild(card);
    });
    $('achCount').textContent = Object.keys(save.achievements).length + ' / ' + ACHIEVEMENTS.length;
  }

  // ---------- 游戏流程 ----------
  function startLevel(index) {
    var key = LEVEL_ORDER[index];
    var cfg = SudokuCore.LEVELS[key];
    var meta = LEVEL_META[key];
    var data = SudokuCore.generate(key);

    game = {
      index: index,
      key: key,
      cfg: { size: cfg.size, boxRows: cfg.boxRows, boxCols: cfg.boxCols },
      meta: meta,
      puzzle: data.puzzle,
      solution: data.solution,
      given: data.given,
      board: data.puzzle.slice(),
      notes: {},
      hp: meta.hp,
      maxHp: meta.hp,
      combo: 0,
      maxCombo: 0,
      score: 0,
      hintUsed: false,
      errorMade: false,
      selected: -1,
      noteMode: false,
      undoStack: [],
      solvedUnits: {},
      seconds: 0,
      timeLimit: meta.time,
      frozen: false,
      busy: false,
      finished: false,
      freezeCount: 0
    };

    buildBoard();
    buildNumpad();
    updateHUD();
    showView('game');
    $('boardStatus').textContent = '击败敌人：填对所有数字！';
    $('boardStatus').className = 'board-status';
    startTimer();
    Sound.unlock();
  }

  function buildBoard() {
    var board = $('board');
    var n = game.cfg.size;
    board.style.gridTemplateColumns = 'repeat(' + n + ', 1fr)';
    board.innerHTML = '';
    for (var i = 0; i < n * n; i++) {
      var cell = el('div', 'cell');
      cell.dataset.index = i;
      if (game.given[i]) cell.classList.add('given');
      // 宫格粗线
      if ((i % n) % game.cfg.boxCols === game.cfg.boxCols - 1 && (i % n) !== n - 1) cell.classList.add('box-right');
      if (Math.floor(i / n) % game.cfg.boxRows === game.cfg.boxRows - 1 && Math.floor(i / n) !== n - 1) cell.classList.add('box-bottom');
      cell.addEventListener('click', onCellClick);
      board.appendChild(cell);
    }
    renderBoard();
  }

  function buildNumpad() {
    var pad = $('numpad');
    pad.innerHTML = '';
    var n = game.cfg.size;
    for (var num = 1; num <= n; num++) {
      var b = el('button', 'num-btn', String(num));
      b.dataset.num = num;
      b.addEventListener('click', function () { inputNumber(parseInt(this.dataset.num, 10)); });
      pad.appendChild(b);
    }
  }

  function onCellClick(e) {
    if (!game || game.busy || game.finished) return;
    var idx = parseInt(e.currentTarget.dataset.index, 10);
    game.selected = idx;
    Sound.play('select');
    renderBoard();
  }

  function renderBoard() {
    if (!game) return;
    var cells = $('board').children;
    var n = game.cfg.size;
    var sel = game.selected;
    var selRow = sel >= 0 ? Math.floor(sel / n) : -1;
    var selCol = sel >= 0 ? sel % n : -1;
    var selVal = sel >= 0 ? game.board[sel] : 0;
    var errors = SudokuCore.validate(game.board, game.cfg).errors;

    for (var i = 0; i < cells.length; i++) {
      var c = cells[i];
      var row = Math.floor(i / n), col = i % n;
      var v = game.board[i];
      c.className = 'cell';
      if (game.given[i]) c.classList.add('given');
      if ((i % n) % game.cfg.boxCols === game.cfg.boxCols - 1 && (i % n) !== n - 1) c.classList.add('box-right');
      if (Math.floor(i / n) % game.cfg.boxRows === game.cfg.boxRows - 1 && Math.floor(i / n) !== n - 1) c.classList.add('box-bottom');
      if (sel >= 0 && (row === selRow || col === selCol)) c.classList.add('peer');
      if (sel >= 0 && selVal && v === selVal && i !== sel) c.classList.add('same-num');
      if (i === sel) c.classList.add('selected');
      if (errors.indexOf(i) >= 0) c.classList.add('error');

      c.innerHTML = '';
      if (v) c.textContent = v;
      else if (game.notes[i] && Object.keys(game.notes[i]).length) {
        var nd = el('div', 'notes');
        for (var num = 1; num <= n; num++) {
          nd.appendChild(el('span', 'note-num', game.notes[i][num] ? num : ''));
        }
        c.appendChild(nd);
      }
    }
    updateNumpad();
  }

  function updateNumpad() {
    if (!game) return;
    var n = game.cfg.size;
    var counts = {};
    for (var i = 0; i < game.board.length; i++) if (game.board[i]) counts[game.board[i]] = (counts[game.board[i]] || 0) + 1;
    document.querySelectorAll('.num-btn').forEach(function (b) {
      var num = parseInt(b.dataset.num, 10);
      b.classList.toggle('used', counts[num] >= n);
    });
    $('notesState').textContent = game.noteMode ? '开' : '关';
    document.querySelector('[data-tool="notes"]').classList.toggle('active', game.noteMode);
    $('numpadNote').textContent = game.noteMode ? '笔记模式' : '填数';
  }

  function updateHUD() {
    if (!game) return;
    $('hudLevel').textContent = game.cfg.size + '×' + game.cfg.size + ' ' + SudokuCore.LEVELS[game.key].label;
    var hearts = '';
    for (var i = 0; i < game.maxHp; i++) hearts += '<svg class="' + (i < game.hp ? '' : 'empty') + '"><use href="#spr-heart"/></svg>';
    $('hudHearts').innerHTML = hearts;
    var cb = $('hudCombo');
    cb.querySelector('b').textContent = 'x' + Math.max(1, game.combo);
    cb.classList.toggle('hot', game.combo >= 5);
    $('hudCoins').textContent = save.coins;
    $('mapCoins').textContent = save.coins;
    $('costHint').textContent = COST.hint;
    $('costFreeze').textContent = COST.freeze;
    $('costBomb').textContent = COST.bomb;
    updateTimerDisplay();
  }

  // ---------- 输入 ----------
  function inputNumber(num) {
    if (!game || game.busy || game.finished) return;
    var idx = game.selected;
    if (idx < 0) { toast('先选择一个格子', 'warn'); return; }
    if (game.given[idx]) { Sound.play('error'); toast('这是提示数字，不能修改', 'warn'); return; }

    if (game.noteMode) {
      game.notes[idx] = game.notes[idx] || {};
      game.notes[idx][num] = !game.notes[idx][num];
      if (!game.notes[idx][num]) delete game.notes[idx][num];
      Sound.play('note');
      renderBoard();
      return;
    }

    // 记录撤销
    game.undoStack.push({ idx: idx, value: game.board[idx], notes: game.notes[idx] ? JSON.parse(JSON.stringify(game.notes[idx])) : null });

    var correct = game.solution[idx] === num;
    if (correct) {
      game.board[idx] = num;
      delete game.notes[idx];
      game.combo++;
      game.maxCombo = Math.max(game.maxCombo, game.combo);
      game.score += 10 * Math.max(1, game.combo);
      Sound.play(game.combo >= 3 ? 'combo' : 'correct', game.combo);
      flashCell(idx, 'correct-pop');
      spawnParticles(idx, game.combo >= 5 ? '#ff4757' : '#ffd93d', 6);
      if (game.combo >= 10) unlockAchievement('combo10');
      if (game.combo >= 3) floatText(idx, 'x' + game.combo + ' COMBO!');

      // 检查单元完成奖励
      checkUnits();
      // 清除同行同列的相同笔记
      clearPeerNotes(idx, num);
      if (SudokuCore.validate(game.board, game.cfg).solved) {
        winGame();
        return;
      }
    } else {
      game.board[idx] = num;
      game.combo = 0;
      game.hp--;
      game.errorMade = true;
      Sound.play('error');
      flashCell(idx, 'error');
      Sound.play('slash');
      slashFX();
      floatText(idx, '-1 ♥');
      if (game.hp <= 0) { loseGame(); return; }
    }
    updateHUD();
    renderBoard();
  }

  function clearPeerNotes(idx, num) {
    var n = game.cfg.size;
    var row = Math.floor(idx / n), col = idx % n;
    var br = Math.floor(row / game.cfg.boxRows) * game.cfg.boxRows;
    var bc = Math.floor(col / game.cfg.boxCols) * game.cfg.boxCols;
    for (var i = 0; i < game.board.length; i++) {
      var r = Math.floor(i / n), c = i % n;
      var peer = r === row || c === col || (r >= br && r < br + game.cfg.boxRows && c >= bc && c < bc + game.cfg.boxCols);
      if (peer && game.notes[i] && game.notes[i][num]) {
        delete game.notes[i][num];
      }
    }
  }

  function checkUnits() {
    var units = SudokuCore.completedUnits(game.board, game.cfg);
    units.forEach(function (u) {
      var key = u.type + u.index;
      if (game.solvedUnits[key]) return;
      game.solvedUnits[key] = true;
      game.score += 50;
      addCoins(10);
      Sound.play('coin');
      u.cells.forEach(function (idx) { spawnParticles(idx, '#7bed9f', 3); });
      floatText(u.cells[Math.floor(u.cells.length / 2)], 'CLEAR! +10◈');
    });
  }

  function erase() {
    if (!game || game.busy || game.finished) return;
    var idx = game.selected;
    if (idx < 0 || game.given[idx]) return;
    game.undoStack.push({ idx: idx, value: game.board[idx], notes: game.notes[idx] ? JSON.parse(JSON.stringify(game.notes[idx])) : null });
    game.board[idx] = 0;
    delete game.notes[idx];
    Sound.play('click');
    renderBoard();
  }

  // ---------- 道具 ----------
  function useTool(tool) {
    if (!game || game.busy || game.finished) return;
    if (tool === 'notes') {
      game.noteMode = !game.noteMode;
      Sound.play('note');
      updateNumpad();
      return;
    }
    if (tool === 'undo') {
      var last = game.undoStack.pop();
      if (!last) { toast('没有可撤销的操作', 'warn'); return; }
      game.board[last.idx] = last.value;
      if (last.notes) game.notes[last.idx] = last.notes; else delete game.notes[last.idx];
      Sound.play('click');
      renderBoard();
      return;
    }
    var cost = COST[tool];
    if (!cost) return;
    if (save.coins < cost) { toast('金币不足，需要 ' + cost + ' ◈', 'warn'); Sound.play('error'); return; }

    if (tool === 'hint') {
      var target = game.selected;
      if (target < 0 || game.given[target] || game.board[target] === game.solution[target]) {
        // 选中格不需要提示，自动找一个尚未填对的格子
        target = -1;
        for (var i = 0; i < game.board.length; i++) if (!game.given[i] && game.board[i] !== game.solution[i]) { target = i; break; }
        if (target < 0) { toast('没有可提示的格子', 'warn'); return; }
        game.selected = target;
      }
      spendCoins(cost);
      game.hintUsed = true;
      game.board[target] = game.solution[target];
      delete game.notes[target];
      game.combo = 0;
      Sound.play('hint');
      flashCell(target, 'hint-flash');
      checkUnits();
      if (SudokuCore.validate(game.board, game.cfg).solved) { updateHUD(); winGame(); return; }
      toast('神谕指引了一格', 'gold');
    } else if (tool === 'freeze') {
      if (game.timeLimit === 0) { toast('本关没有倒计时', 'warn'); return; }
      if (game.frozen) { toast('时间已被冻结', 'warn'); return; }
      spendCoins(cost);
      game.frozen = true;
      game.freezeCount++;
      Sound.play('freeze');
      toast('时间冻结 30 秒！', 'gold');
      setTimeout(function () { if (game) game.frozen = false; }, 30000);
    } else if (tool === 'bomb') {
      // 清除所有错误数字
      var errors = SudokuCore.validate(game.board, game.cfg).errors;
      if (!errors.length) { toast('当前没有错误', 'warn'); return; }
      spendCoins(cost);
      errors.forEach(function (idx) {
        game.board[idx] = 0;
        delete game.notes[idx];
        flashCell(idx, 'bomb-flash');
        spawnParticles(idx, '#ff4757', 8);
      });
      Sound.play('bomb');
      slashFX();
      toast('炸弹清除了 ' + errors.length + ' 个错误', 'gold');
    }
    updateHUD();
    renderBoard();
  }

  function addCoins(n) {
    save.coins += n;
    save.totalCoinsEarned += n;
    if (save.totalCoinsEarned >= 500) unlockAchievement('rich');
    persist();
    updateHUD();
  }
  function spendCoins(n) { save.coins -= n; persist(); updateHUD(); }

  // ---------- 胜负 ----------
  function winGame() {
    if (game.finished) return;
    game.finished = true;
    stopTimer();
    Sound.play('win');

    var stars = 1;
    if (!game.errorMade) stars++;
    if (!game.hintUsed) stars++;
    stars = Math.max(1, Math.min(3, stars));

    var timeBonus = game.timeLimit ? Math.max(0, Math.floor((game.timeLimit - game.seconds) / 10)) : Math.max(0, 60 - Math.floor(game.seconds / 10));
    var reward = game.meta.reward + timeBonus + game.score;
    addCoins(reward);

    if (save.cleared.indexOf(game.key) < 0) save.cleared.push(game.key);
    save.stars[game.key] = Math.max(save.stars[game.key] || 0, stars);
    if (game.index + 1 >= save.unlocked && game.index + 1 < LEVEL_ORDER.length) {
      save.unlocked = game.index + 2;
    }
    save.lastLevel = game.index;
    persist();

    // 成就判定
    unlockAchievement('firstBlood');
    if (!game.hintUsed) unlockAchievement('noHint');
    if (game.hp === game.maxHp) unlockAchievement('fullHealth');
    if (game.cfg.size === 9 && game.seconds <= 300) unlockAchievement('speed');
    if (game.key === 'expert') unlockAchievement('bossSlayer');
    if (save.cleared.length >= LEVEL_ORDER.length) unlockAchievement('allClear');

    showResult(true, stars, reward, timeBonus);
  }

  function loseGame() {
    if (game.finished) return;
    game.finished = true;
    stopTimer();
    Sound.play('lose');
    showResult(false, 0, 0, 0);
  }

  function showResult(win, stars, reward, timeBonus) {
    var starsHtml = '';
    for (var i = 0; i < 3; i++) starsHtml += '<svg class="' + (i < stars ? '' : 'empty') + '"><use href="#spr-star"/></svg>';
    var sprite = win ? (game.key === 'expert' ? 'spr-trophy' : 'spr-knight') : game.meta.sprite;
    var title = win ? (game.key === 'expert' ? '魔王已被击败！' : '关卡通过！') : '挑战失败…';
    var html =
      '<h2 class="' + (win ? 'win' : 'lose') + '">' + title + '</h2>' +
      '<div class="modal-sprites"><svg><use href="#' + sprite + '"/></svg></div>' +
      (win ? '<div class="modal-stars">' + starsHtml + '</div>' : '') +
      '<p>' + (win ? '你用推理斩断了 ' + SudokuCore.LEVELS[game.key].label + ' 的敌人！' : '生命值耗尽了。整理思路，再战一次！') + '</p>' +
      '<div class="modal-rewards">' +
      '<span>用时 <b>' + fmtTime(game.seconds) + '</b></span>' +
      (win ? '<span>最高连击 <b>x' + game.maxCombo + '</b></span>' +
             '<span>奖励 <b>+' + reward + ' ◈</b></span>' : '') +
      '</div>' +
      '<div class="modal-actions">' +
      '<button class="px-btn" onclick="closeModal()">返回地图</button>' +
      '<button class="px-btn primary" id="modalAgain">' + (win ? '再玩一次' : '重新挑战') + '</button>' +
      (win && game.index + 1 < LEVEL_ORDER.length ? '<button class="px-btn" id="modalNext">下一关 ▶</button>' : '') +
      '</div>';
    openModal(html);
    $('modalAgain').addEventListener('click', function () { closeModal(); startLevel(game.index); });
    if ($('modalNext')) $('modalNext').addEventListener('click', function () { closeModal(); startLevel(game.index + 1); });
  }

  function unlockAchievement(id) {
    if (save.achievements[id]) return;
    save.achievements[id] = true;
    persist();
    var a = ACHIEVEMENTS.filter(function (x) { return x.id === id; })[0];
    if (a) {
      Sound.play('achieve');
      toast('成就解锁：' + a.name + ' ' + a.icon, 'gold');
    }
  }

  // ---------- 特效 ----------
  function flashCell(idx, cls) {
    var c = $('board').children[idx];
    if (!c) return;
    c.classList.remove(cls);
    void c.offsetWidth;
    c.classList.add(cls);
    setTimeout(function () { c.classList.remove(cls); }, 700);
  }
  function spawnParticles(idx, color, count) {
    var cell = $('board').children[idx];
    var layer = $('fxLayer');
    if (!cell || !layer) return;
    var cr = cell.getBoundingClientRect();
    var lr = layer.getBoundingClientRect();
    for (var i = 0; i < count; i++) {
      var p = el('div', 'particle');
      p.style.background = color;
      p.style.left = (cr.left - lr.left + cr.width / 2) + 'px';
      p.style.top = (cr.top - lr.top + cr.height / 2) + 'px';
      var ang = Math.random() * Math.PI * 2;
      var dist = 20 + Math.random() * 30;
      p.style.setProperty('--dx', Math.cos(ang) * dist + 'px');
      p.style.setProperty('--dy', Math.sin(ang) * dist + 'px');
      layer.appendChild(p);
      (function (node) { setTimeout(function () { node.remove(); }, 750); })(p);
    }
  }
  function floatText(idx, text) {
    var cell = $('board').children[idx];
    var layer = $('fxLayer');
    if (!cell || !layer) return;
    var cr = cell.getBoundingClientRect(), lr = layer.getBoundingClientRect();
    var f = el('div', 'float-text', text);
    f.style.left = (cr.left - lr.left) + 'px';
    f.style.top = (cr.top - lr.top) + 'px';
    layer.appendChild(f);
    setTimeout(function () { f.remove(); }, 850);
  }
  function slashFX() {
    var layer = $('fxLayer');
    var s = el('div', 'slash');
    s.style.top = (20 + Math.random() * 60) + '%';
    s.style.width = '120%';
    layer.appendChild(s);
    setTimeout(function () { s.remove(); }, 400);
  }
  function toast(msg, type) {
    var t = el('div', 'toast ' + (type || ''), msg);
    $('toastWrap').appendChild(t);
    setTimeout(function () { t.remove(); }, 2600);
  }

  // ---------- 弹窗 ----------
  function openModal(html) {
    $('modalBox').innerHTML = html;
    $('modal').classList.add('show');
  }
  function closeModal() { $('modal').classList.remove('show'); }
  window.closeModal = closeModal;

  function showHelp() {
    openModal(
      '<h2>玩法说明</h2>' +
      '<ul class="help-list">' +
      '<li><b>⚔ 战斗：</b>填对数字 = 挥剑攻击，连续正确触发 COMBO 加倍得分。</li>' +
      '<li><b>♥ 生命：</b>填错扣 1 点生命并中断连击，生命归零则失败。</li>' +
      '<li><b>◈ 金币：</b>填满行/列/宫获得金币，通关还有额外奖励。</li>' +
      '<li><b>道具：</b>提示(20) / 冻结时间(30) / 炸弹清除错误(40) / 笔记与撤销免费。</li>' +
      '<li><b>⌨ 操作：</b>点击格子后用数字键填数，方向键移动，N 切笔记，退格擦除。</li>' +
      '</ul>' +
      '<div class="modal-actions"><button class="px-btn primary" onclick="closeModal()">明白了</button></div>'
    );
  }

  function showResetConfirm() {
    openModal(
      '<h2 class="lose">重置存档？</h2>' +
      '<p>这会清空所有金币、关卡进度、星星与成就，且无法恢复。</p>' +
      '<div class="modal-actions">' +
      '<button class="px-btn" onclick="closeModal()">取消</button>' +
      '<button class="px-btn danger" id="confirmReset">确认重置</button></div>'
    );
    $('confirmReset').addEventListener('click', function () {
      save = defaultSave();
      persist();
      closeModal();
      renderMenu();
      toast('存档已重置', 'warn');
    });
  }

  // ---------- 计时 ----------
  function startTimer() {
    stopTimer();
    timerId = setInterval(function () {
      if (!game || game.finished || game.frozen) return;
      game.seconds++;
      if (game.timeLimit && game.seconds >= game.timeLimit) { loseGame(); return; }
      updateTimerDisplay();
    }, 1000);
  }
  function stopTimer() { if (timerId) { clearInterval(timerId); timerId = null; } }
  function updateTimerDisplay() {
    if (!game) return;
    var t = $('hudTimer');
    if (game.timeLimit) {
      var left = Math.max(0, game.timeLimit - game.seconds);
      t.textContent = '⏱ ' + fmtTime(left);
      t.classList.toggle('danger', left <= 60);
    } else {
      t.textContent = fmtTime(game.seconds);
      t.classList.remove('danger');
    }
  }
  function fmtTime(s) {
    var m = Math.floor(s / 60), sec = s % 60;
    return (m < 10 ? '0' : '') + m + ':' + (sec < 10 ? '0' : '') + sec;
  }

  // ---------- 键盘 ----------
  function onKey(e) {
    if (!game || currentView !== 'game' || game.finished) return;
    var n = game.cfg.size;
    if (e.key >= '1' && e.key <= String(n)) { inputNumber(parseInt(e.key, 10)); e.preventDefault(); }
    else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') { erase(); e.preventDefault(); }
    else if (e.key.toLowerCase() === 'n') { game.noteMode = !game.noteMode; updateNumpad(); Sound.play('note'); }
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      var idx = game.selected < 0 ? 0 : game.selected;
      var r = Math.floor(idx / n), c = idx % n;
      if (e.key === 'ArrowUp') r = Math.max(0, r - 1);
      if (e.key === 'ArrowDown') r = Math.min(n - 1, r + 1);
      if (e.key === 'ArrowLeft') c = Math.max(0, c - 1);
      if (e.key === 'ArrowRight') c = Math.min(n - 1, c + 1);
      game.selected = r * n + c;
      renderBoard();
      e.preventDefault();
    }
  }

  // ---------- 事件绑定 ----------
  function bindEvents() {
    $('brandHome').addEventListener('click', function () { stopTimer(); renderMenu(); showView('menu'); });
    $('btnContinue').addEventListener('click', function () { renderMap(); showView('map'); });
    $('btnNewGame').addEventListener('click', function () { renderMap(); showView('map'); });
    $('btnAchievements').addEventListener('click', function () { renderAchievements(); showView('achievements'); });
    document.querySelectorAll('[data-back]').forEach(function (b) {
      b.addEventListener('click', function () {
        if (b.dataset.back === 'menu') { renderMenu(); showView('menu'); }
        else { renderMap(); showView('map'); }
      });
    });
    $('btnHelp').addEventListener('click', showHelp);
    $('btnReset').addEventListener('click', showResetConfirm);
    $('btnSound').addEventListener('click', function () {
      save.soundOn = !save.soundOn;
      Sound.setEnabled(save.soundOn);
      this.classList.toggle('off', !save.soundOn);
      this.textContent = save.soundOn ? '♪' : '✕';
      persist();
      if (save.soundOn) Sound.play('click');
    });
    $('btnErase').addEventListener('click', erase);
    document.querySelectorAll('.tool-btn').forEach(function (b) {
      b.addEventListener('click', function () { useTool(b.dataset.tool); });
    });
    document.addEventListener('keydown', onKey);
    $('modal').addEventListener('click', function (e) { if (e.target === $('modal')) closeModal(); });
    document.addEventListener('pointerdown', function () { Sound.unlock(); }, { once: true });
  }

  // ---------- 初始化 ----------
  function init() {
    Sound.setEnabled(save.soundOn);
    $('btnSound').classList.toggle('off', !save.soundOn);
    $('btnSound').textContent = save.soundOn ? '♪' : '✕';
    bindEvents();
    renderMenu();
    showView('menu');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
