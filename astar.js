/**
 * astar.js - Clean, modular A* Search Algorithm for a 2D Grid Maze
 *
 * Grid representation:
 *   0 = Open path / walkable
 *   1 = Obstacle / wall
 *
 * Supported Heuristics:
 *   - Manhattan Distance: |x1 - x2| + |y1 - y2| (4-directional movement)
 *   - Euclidean Distance: sqrt((x1 - x2)^2 + (y1 - y2)^2) (4- or 8-directional movement)
 */

(function (root, factory) {
  if (typeof module === 'object' && typeof module.exports === 'object') {
    // CommonJS / Node.js
    module.exports = factory();
  } else if (typeof define === 'function' && define.amd) {
    // AMD
    define([], factory);
  } else {
    // Browser globals / globalThis
    const exports = factory();
    root.astar = exports;
    root.AStar = exports;
    if (typeof globalThis !== 'undefined') {
      globalThis.astar = exports;
      globalThis.AStar = exports;
    }
  }
})(typeof window !== 'undefined' ? window : this, function () {
  'use strict';

  /**
   * High-resolution timer helper that works in both Node.js and Browser environments.
   * @returns {number} Timestamp in milliseconds
   */
  const now = () => {
    if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
      return performance.now();
    }
    return Date.now();
  };

  /**
   * Helper to normalize coordinate inputs into [row, col] format.
   * Supports: [row, col], { row, col }, or { x, y } (where y=row, x=col).
   * @param {Array|Object} point
   * @returns {[number, number]|null}
   */
  function normalizeCoord(point) {
    if (!point) return null;
    if (Array.isArray(point) && point.length >= 2) {
      const r = Number(point[0]);
      const c = Number(point[1]);
      return Number.isFinite(r) && Number.isFinite(c) ? [r, c] : null;
    }
    if (typeof point === 'object') {
      if ('row' in point && 'col' in point) {
        const r = Number(point.row);
        const c = Number(point.col);
        return Number.isFinite(r) && Number.isFinite(c) ? [r, c] : null;
      }
      if ('y' in point && 'x' in point) {
        const r = Number(point.y);
        const c = Number(point.x);
        return Number.isFinite(r) && Number.isFinite(c) ? [r, c] : null;
      }
    }
    return null;
  }

  /**
   * Heuristic Functions for 2D Grid
   * Each receives two [row, col] points and returns estimated distance.
   */
  const Heuristics = {
    /**
     * Manhattan Distance: |r1 - r2| + |c1 - c2| (|x1 - x2| + |y1 - y2|)
     * Standard heuristic for 4-directional grid movement.
     */
    manhattan: function (a, b) {
      return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);
    },

    /**
     * Euclidean Distance: sqrt((r1 - r2)^2 + (c1 - c2)^2)
     * Straight-line distance supporting 4- and 8-directional movement.
     */
    euclidean: function (a, b) {
      const dr = a[0] - b[0];
      const dc = a[1] - b[1];
      return Math.hypot ? Math.hypot(dr, dc) : Math.sqrt(dr * dr + dc * dc);
    },

    /**
     * Chebyshev Distance: max(|r1 - r2|, |c1 - c2|)
     * Uniform diagonal distance (diagonal cost = 1).
     */
    chebyshev: function (a, b) {
      return Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
    },

    /**
     * Octile Distance: (L - S) + sqrt(2) * S where L = max(dr, dc), S = min(dr, dc)
     * Exact distance for 8-directional movement where diagonal cost = sqrt(2).
     */
    octile: function (a, b) {
      const dr = Math.abs(a[0] - b[0]);
      const dc = Math.abs(a[1] - b[1]);
      const F = Math.SQRT2 - 1;
      return dr < dc ? F * dr + dc : F * dc + dr;
    }
  };

  /**
   * Binary Min-Heap Priority Queue for optimal A* performance.
   * Compares items primarily by fScore.
   * Uses hScore (lower is preferred) as tie-breaker to reduce plateau exploration.
   */
  class MinHeap {
    constructor(comparator) {
      this.heap = [];
      this.comparator = comparator || ((a, b) => {
        if (a.f !== b.f) return a.f - b.f;
        return a.h - b.h; // Tie-breaker: prefer node closer to goal
      });
    }

    get size() {
      return this.heap.length;
    }

    isEmpty() {
      return this.heap.length === 0;
    }

    peek() {
      return this.heap[0] || null;
    }

    push(item) {
      this.heap.push(item);
      this._bubbleUp(this.heap.length - 1);
    }

    pop() {
      if (this.isEmpty()) return null;
      const top = this.heap[0];
      const bottom = this.heap.pop();
      if (this.heap.length > 0) {
        this.heap[0] = bottom;
        this._sinkDown(0);
      }
      return top;
    }

    _bubbleUp(index) {
      const item = this.heap[index];
      while (index > 0) {
        const parentIndex = (index - 1) >> 1;
        const parent = this.heap[parentIndex];
        if (this.comparator(item, parent) >= 0) break;
        this.heap[index] = parent;
        index = parentIndex;
      }
      this.heap[index] = item;
    }

    _sinkDown(index) {
      const length = this.heap.length;
      const halfLength = length >> 1;
      const item = this.heap[index];

      while (index < halfLength) {
        let leftChildIndex = (index << 1) + 1;
        let rightChildIndex = leftChildIndex + 1;
        let bestChildIndex = leftChildIndex;

        if (
          rightChildIndex < length &&
          this.comparator(this.heap[rightChildIndex], this.heap[leftChildIndex]) < 0
        ) {
          bestChildIndex = rightChildIndex;
        }

        if (this.comparator(this.heap[bestChildIndex], item) >= 0) break;

        this.heap[index] = this.heap[bestChildIndex];
        index = bestChildIndex;
      }
      this.heap[index] = item;
    }

    clear() {
      this.heap.length = 0;
    }
  }

  /**
   * Formats a visited node entry.
   * Creates an array [row, col] with attached row, col, coord, g, h, f properties
   * so it works seamlessly with destructuring ([r, c]), object access (.g, .h, .f),
   * and JSON serialization.
   *
   * @param {number} row
   * @param {number} col
   * @param {number} g
   * @param {number} h
   * @param {number} f
   * @returns {Array}
   */
  function createVisitedNode(row, col, g, h, f) {
    const entry = [row, col];
    entry.row = row;
    entry.col = col;
    entry.coord = [row, col];
    entry.g = Number(g.toFixed(4));
    entry.h = Number(h.toFixed(4));
    entry.f = Number(f.toFixed(4));
    entry.toJSON = function () {
      return {
        coord: [this.row, this.col],
        row: this.row,
        col: this.col,
        g: this.g,
        h: this.h,
        f: this.f
      };
    };
    return entry;
  }

  /**
   * Main A* Search Algorithm
   *
   * @param {Array<Array<number>>} grid - 2D grid where 0 = open path, 1 = obstacle wall
   * @param {Array<number>|Object} start - Starting coordinate [row, col] or {row, col}
   * @param {Array<number>|Object} goal - Goal coordinate [row, col] or {row, col}
   * @param {Object} [options] - Solver options
   * @param {string|Function} [options.heuristic='manhattan'] - 'manhattan', 'euclidean', or custom (a, b) => number
   * @param {boolean} [options.allowDiagonal=false] - If true, enables 8-directional movement with diagonal cost sqrt(2)
   * @param {boolean} [options.diagonal=false] - Alias for allowDiagonal
   * @param {boolean} [options.allowCornerCutting=false] - If true, permits diagonal traversal even if adjacent orthogonal cells are walls
   * @param {number} [options.weight=1.0] - Heuristic weighting factor (default 1.0 for standard optimal A*)
   * @param {number} [options.maxNodes=Infinity] - Safety limit for expanded nodes to prevent excessive execution
   *
   * @returns {Object} Result object containing:
   *   - found: boolean (true if path exists, false if blocked/unreachable)
   *   - path: Array of [row, col] coordinates from start to goal (empty if unreachable)
   *   - visitedOrder: Array of [row, col] nodes in exact expansion order with g, h, f scores
   *   - metrics: { nodesExpanded, pathLength, totalCost, executionTimeMs }
   */
  function astar(grid, start, goal, options = {}) {
    const startTime = now();

    // Default result template for failure/edge returns
    const makeResult = (found, path, visitedOrder, nodesExpanded, totalCost) => {
      const endTime = now();
      const executionTimeMs = Number((endTime - startTime).toFixed(3));
      return {
        found,
        path,
        visitedOrder,
        metrics: {
          nodesExpanded,
          pathLength: path.length,
          totalCost: Number(totalCost.toFixed(4)),
          executionTimeMs
        }
      };
    };

    // 1. Grid validation
    if (!grid || !Array.isArray(grid) || grid.length === 0 || !Array.isArray(grid[0]) || grid[0].length === 0) {
      return makeResult(false, [], [], 0, 0);
    }

    const numRows = grid.length;
    const numCols = grid[0].length;

    // 2. Coordinate normalization
    const startCoord = normalizeCoord(start);
    const goalCoord = normalizeCoord(goal);

    if (!startCoord || !goalCoord) {
      return makeResult(false, [], [], 0, 0);
    }

    const [startRow, startCol] = startCoord;
    const [goalRow, goalCol] = goalCoord;

    // Bounds checking
    const inBounds = (r, c) => r >= 0 && r < numRows && c >= 0 && c < numCols;

    if (!inBounds(startRow, startCol) || !inBounds(goalRow, goalCol)) {
      return makeResult(false, [], [], 0, 0);
    }

    // Obstacle checking on start or goal
    if (grid[startRow][startCol] === 1 || grid[goalRow][goalCol] === 1) {
      return makeResult(false, [], [], 0, 0);
    }

    // 3. Select Heuristic Function
    let heuristicFn = Heuristics.manhattan;
    const selectedHeuristic = typeof options === 'string' ? options : options.heuristic;

    if (typeof selectedHeuristic === 'function') {
      heuristicFn = selectedHeuristic;
    } else if (typeof selectedHeuristic === 'string') {
      const key = selectedHeuristic.toLowerCase().trim();
      if (Heuristics[key]) {
        heuristicFn = Heuristics[key];
      }
    }

    const heuristicWeight = typeof options.weight === 'number' && options.weight >= 0 ? options.weight : 1.0;
    const allowDiagonal = Boolean(options.allowDiagonal || options.diagonal);
    const allowCornerCutting = Boolean(options.allowCornerCutting);
    const maxNodes = typeof options.maxNodes === 'number' && options.maxNodes > 0 ? options.maxNodes : Infinity;

    // 4. Edge Case: Start equals Goal
    if (startRow === goalRow && startCol === goalCol) {
      const h0 = heuristicFn(startCoord, goalCoord);
      const visited = [createVisitedNode(startRow, startCol, 0, h0, h0 * heuristicWeight)];
      return makeResult(true, [[startRow, startCol]], visited, 1, 0);
    }

    // 5. Direction vectors & step costs
    // 4-directional: Up, Down, Left, Right (cost = 1.0)
    const orthogonalMoves = [
      [-1, 0, 1.0], // Up
      [1, 0, 1.0],  // Down
      [0, -1, 1.0], // Left
      [0, 1, 1.0]   // Right
    ];

    // 8-directional: add diagonals (cost = sqrt(2) ≈ 1.4142)
    const diagonalMoves = [
      [-1, -1, Math.SQRT2], // Up-Left
      [-1, 1, Math.SQRT2],  // Up-Right
      [1, -1, Math.SQRT2],  // Down-Left
      [1, 1, Math.SQRT2]    // Down-Right
    ];

    const moves = allowDiagonal ? [...orthogonalMoves, ...diagonalMoves] : orthogonalMoves;

    // 6. Data structures
    // Flat index helper: key = r * numCols + c
    const toIndex = (r, c) => r * numCols + c;
    const totalCells = numRows * numCols;

    // gScores: Float64Array initialized to Infinity
    const gScore = new Float64Array(totalCells);
    gScore.fill(Infinity);

    // closedSet: Uint8Array (0 = not closed, 1 = closed)
    const closedSet = new Uint8Array(totalCells);

    // cameFrom: tracks parent coordinates [parentRow, parentCol] by flat index
    const cameFrom = new Map();

    const openHeap = new MinHeap();
    const visitedOrder = [];

    // Initialize start node
    const startIndex = toIndex(startRow, startCol);
    gScore[startIndex] = 0;
    const initialH = heuristicFn(startCoord, goalCoord);
    const initialF = initialH * heuristicWeight;

    openHeap.push({
      r: startRow,
      c: startCol,
      index: startIndex,
      g: 0,
      h: initialH,
      f: initialF
    });

    let nodesExpanded = 0;
    let found = false;

    // 7. Main A* Search Loop
    while (!openHeap.isEmpty()) {
      if (nodesExpanded >= maxNodes) {
        break; // Guard against runaway execution
      }

      const current = openHeap.pop();
      const currIndex = current.index;

      // Lazy heap invalidation: skip if already finalized with a better path
      if (closedSet[currIndex]) {
        continue;
      }

      // Mark current node as visited / closed
      closedSet[currIndex] = 1;
      nodesExpanded++;

      // Record for step-by-step visualization
      visitedOrder.push(createVisitedNode(current.r, current.c, current.g, current.h, current.f));

      // Goal check
      if (current.r === goalRow && current.c === goalCol) {
        found = true;
        break;
      }

      // Expand neighbors
      for (let i = 0; i < moves.length; i++) {
        const [dr, dc, moveCost] = moves[i];
        const nr = current.r + dr;
        const nc = current.c + dc;

        // In-bounds check
        if (!inBounds(nr, nc)) continue;

        // Obstacle check (0 = open, 1 = wall)
        if (grid[nr][nc] === 1) continue;

        const neighborIndex = toIndex(nr, nc);

        // Skip if already in closed set
        if (closedSet[neighborIndex]) continue;

        // Optional corner cutting check for diagonal moves
        if (dr !== 0 && dc !== 0 && !allowCornerCutting) {
          // If cutting corners is prohibited, neither adjacent orthogonal tile may be a wall
          const adjacent1 = grid[current.r + dr][current.c];
          const adjacent2 = grid[current.r][current.c + dc];
          if (adjacent1 === 1 || adjacent2 === 1) {
            continue; // Cannot cut through diagonal corners
          }
        }

        const tentativeG = current.g + moveCost;

        if (tentativeG < gScore[neighborIndex]) {
          gScore[neighborIndex] = tentativeG;
          cameFrom.set(neighborIndex, [current.r, current.c]);

          const neighborH = heuristicFn([nr, nc], goalCoord);
          const neighborF = tentativeG + neighborH * heuristicWeight;

          openHeap.push({
            r: nr,
            c: nc,
            index: neighborIndex,
            g: tentativeG,
            h: neighborH,
            f: neighborF
          });
        }
      }
    }

    // 8. Path reconstruction
    if (found) {
      const path = [];
      let curr = [goalRow, goalCol];
      let currIdx = toIndex(goalRow, goalCol);
      const totalCost = gScore[currIdx];

      while (curr) {
        path.push([curr[0], curr[1]]);
        if (curr[0] === startRow && curr[1] === startCol) {
          break;
        }
        currIdx = toIndex(curr[0], curr[1]);
        curr = cameFrom.get(currIdx) || null;
      }

      path.reverse();
      return makeResult(true, path, visitedOrder, nodesExpanded, totalCost);
    }

    // Unreachable / blocked maze
    return makeResult(false, [], visitedOrder, nodesExpanded, 0);
  }

  // Attach helpers to astar function
  astar.astar = astar;
  astar.AStar = astar;
  astar.findPath = astar;
  astar.Heuristics = Heuristics;
  astar.MinHeap = MinHeap;

  return astar;
});
