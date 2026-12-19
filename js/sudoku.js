/* ============================================================
 * Pixel Sudoku Quest - 数独核心引擎
 * 支持 4x4 / 6x6 / 9x9，回溯生成 + 唯一解挖空 + 校验
 * 浏览器与 Node.js 双环境可用（便于自动化测试）
 * ============================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SudokuCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var LEVELS = {
    village: { size: 4, boxRows: 2, boxCols: 2, clues: 10, label: '新手村' },
    trial:   { size: 6, boxRows: 2, boxCols: 3, clues: 16, label: '试炼之森' },
    easy:    { size: 9, boxRows: 3, boxCols: 3, clues: 42, label: '地牢一层' },
    medium:  { size: 9, boxRows: 3, boxCols: 3, clues: 34, label: '地牢二层' },
    hard:    { size: 9, boxRows: 3, boxCols: 3, clues: 28, label: '地牢三层' },
    expert:  { size: 9, boxRows: 3, boxCols: 3, clues: 24, label: '魔王之城' }
  };

  function makeRng(seed) {
    if (seed === undefined || seed === null) return Math.random;
    var s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function shuffle(arr, rng) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  function boxOf(row, col, boxRows, boxCols) {
    return Math.floor(row / boxRows) * boxCols + Math.floor(col / boxCols);
  }

  /** 返回某格所有合法候选数字 */
  function candidatesFor(grid, idx, cfg) {
    var size = cfg.size;
    var row = Math.floor(idx / size), col = idx % size;
    var used = {};
    for (var i = 0; i < size; i++) {
      used[grid[row * size + i]] = true;
      used[grid[i * size + col]] = true;
    }
    var br = Math.floor(row / cfg.boxRows) * cfg.boxRows;
    var bc = Math.floor(col / cfg.boxCols) * cfg.boxCols;
    for (var r = br; r < br + cfg.boxRows; r++) {
      for (var c = bc; c < bc + cfg.boxCols; c++) used[grid[r * size + c]] = true;
    }
    var out = [];
    for (var n = 1; n <= size; n++) if (!used[n]) out.push(n);
    return out;
  }

  /** 回溯填充一个完整解；rng 使每次生成的盘面不同 */
  function fillGrid(grid, cfg, rng) {
    var best = -1, bestList = null;
    for (var idx = 0; idx < grid.length; idx++) {
      if (grid[idx] !== 0) continue;
      var list = candidatesFor(grid, idx, cfg);
      if (list.length === 0) return false;
      if (best === -1 || list.length < bestList.length) {
        best = idx; bestList = list;
        if (list.length === 1) break;
      }
    }
    if (best === -1) return true;
    shuffle(bestList, rng);
    for (var k = 0; k < bestList.length; k++) {
      grid[best] = bestList[k];
      if (fillGrid(grid, cfg, rng)) return true;
      grid[best] = 0;
    }
    return false;
  }

  /** 统计解的数量，最多数到 limit 即提前返回（用于唯一解校验） */
  function countSolutions(grid, cfg, limit) {
    var count = 0;
    function search(g) {
      if (count >= limit) return;
      var best = -1, bestList = null;
      for (var idx = 0; idx < g.length; idx++) {
        if (g[idx] !== 0) continue;
        var list = candidatesFor(g, idx, cfg);
        if (list.length === 0) return;
        if (best === -1 || list.length < bestList.length) {
          best = idx; bestList = list;
          if (list.length === 1) break;
        }
      }
      if (best === -1) { count++; return; }
      for (var k = 0; k < bestList.length; k++) {
        g[best] = bestList[k];
        search(g);
        g[best] = 0;
        if (count >= limit) return;
      }
    }
    search(grid.slice());
    return count;
  }

  /**
   * 生成一局数独
   * @param {string} levelKey LEVELS 中的键
   * @param {number} [seed] 可选随机种子，便于复现
   * @returns {{size,boxRows,boxCols,level,label,clues,puzzle,solution,given}}
   */
  function generate(levelKey, seed) {
    var cfg = LEVELS[levelKey] || LEVELS.easy;
    var rng = makeRng(seed);
    var solution = new Array(cfg.size * cfg.size).fill(0);
    fillGrid(solution, cfg, rng);

    var puzzle = solution.slice();
    var order = shuffle(Array.from({ length: puzzle.length }, function (_, i) { return i; }), rng);
    var clues = cfg.clues;
    var removed = 0;
    var target = puzzle.length - clues;

    for (var i = 0; i < order.length && removed < target; i++) {
      var idx = order[i];
      var backup = puzzle[idx];
      if (backup === 0) continue;
      puzzle[idx] = 0;
      if (countSolutions(puzzle, cfg, 2) !== 1) {
        puzzle[idx] = backup; // 挖空会导致多解，撤销
      } else {
        removed++;
      }
    }

    return {
      size: cfg.size,
      boxRows: cfg.boxRows,
      boxCols: cfg.boxCols,
      level: levelKey,
      label: cfg.label,
      clues: puzzle.filter(function (v) { return v !== 0; }).length,
      puzzle: puzzle,
      solution: solution,
      given: puzzle.map(function (v) { return v !== 0; })
    };
  }

  /** 检查在 board 的 idx 位置填入 num 是否与当前盘面冲突 */
  function isValidPlacement(board, idx, num, cfg) {
    var size = cfg.size;
    var row = Math.floor(idx / size), col = idx % size;
    for (var i = 0; i < size; i++) {
      var ri = row * size + i, ci = i * size + col;
      if (ri !== idx && board[ri] === num) return false;
      if (ci !== idx && board[ci] === num) return false;
    }
    var br = Math.floor(row / cfg.boxRows) * cfg.boxRows;
    var bc = Math.floor(col / cfg.boxCols) * cfg.boxCols;
    for (var r = br; r < br + cfg.boxRows; r++) {
      for (var c = bc; c < bc + cfg.boxCols; c++) {
        var bi = r * size + c;
        if (bi !== idx && board[bi] === num) return false;
      }
    }
    return true;
  }

  /** 找出所有与 idx 同行/列/宫冲突的格子下标 */
  function findConflicts(board, idx, cfg) {
    var size = cfg.size;
    var num = board[idx];
    if (!num) return [];
    var conflicts = [];
    var row = Math.floor(idx / size), col = idx % size;
    for (var i = 0; i < size; i++) {
      var ri = row * size + i, ci = i * size + col;
      if (ri !== idx && board[ri] === num) conflicts.push(ri);
      if (ci !== idx && board[ci] === num) conflicts.push(ci);
    }
    var br = Math.floor(row / cfg.boxRows) * cfg.boxRows;
    var bc = Math.floor(col / cfg.boxCols) * cfg.boxCols;
    for (var r = br; r < br + cfg.boxRows; r++) {
      for (var c = bc; c < bc + cfg.boxCols; c++) {
        var bi = r * size + c;
        if (bi !== idx && board[bi] === num) conflicts.push(bi);
      }
    }
    return conflicts.filter(function (v, i, a) { return a.indexOf(v) === i; });
  }

  /** 完整校验：返回 {solved, errors:Set下标数组} */
  function validate(board, cfg) {
    var errors = [];
    var size = cfg.size;
    for (var idx = 0; idx < board.length; idx++) {
      if (!board[idx]) continue;
      if (findConflicts(board, idx, cfg).length > 0) errors.push(idx);
    }
    var solved = board.every(function (v) { return v !== 0; }) && errors.length === 0;
    return { solved: solved, errors: errors.filter(function (v, i, a) { return a.indexOf(v) === i; }) };
  }

  /** 某个行/列/宫是否刚被填满且正确 */
  function completedUnits(board, cfg) {
    var size = cfg.size, out = [];
    function full(cells) {
      var seen = {};
      for (var i = 0; i < cells.length; i++) {
        var v = board[cells[i]];
        if (!v || seen[v]) return false;
        seen[v] = true;
      }
      return true;
    }
    for (var r = 0; r < size; r++) {
      var cells = [];
      for (var c = 0; c < size; c++) cells.push(r * size + c);
      if (full(cells)) out.push({ type: 'row', index: r, cells: cells });
    }
    for (var c2 = 0; c2 < size; c2++) {
      var cells2 = [];
      for (var r2 = 0; r2 < size; r2++) cells2.push(r2 * size + c2);
      if (full(cells2)) out.push({ type: 'col', index: c2, cells: cells2 });
    }
    var boxCount = (size / cfg.boxRows) * (size / cfg.boxCols);
    for (var b = 0; b < boxCount; b++) {
      var br2 = Math.floor(b / (size / cfg.boxCols)) * cfg.boxRows;
      var bc2 = (b % (size / cfg.boxCols)) * cfg.boxCols;
      var cells3 = [];
      for (var rr = br2; rr < br2 + cfg.boxRows; rr++)
        for (var cc = bc2; cc < bc2 + cfg.boxCols; cc++) cells3.push(rr * size + cc);
      if (full(cells3)) out.push({ type: 'box', index: b, cells: cells3 });
    }
    return out;
  }

  return {
    LEVELS: LEVELS,
    generate: generate,
    validate: validate,
    isValidPlacement: isValidPlacement,
    findConflicts: findConflicts,
    completedUnits: completedUnits,
    countSolutions: countSolutions,
    boxOf: boxOf
  };
});
