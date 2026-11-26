/**
 * test_astar.js - Verification suite for astar.js
 */
const assert = require('assert');
const astar = require('./astar.js');

console.log('--- RUNNING A* SUITE TESTS ---\n');

// 1. Basic 4-directional Manhattan Test
console.log('Test 1: Simple 4x4 Grid - 4-directional Manhattan');
const grid1 = [
  [0, 0, 0, 0],
  [1, 1, 0, 1],
  [0, 0, 0, 0],
  [0, 1, 1, 0]
];
const res1 = astar(grid1, [0, 0], [3, 3], { heuristic: 'manhattan' });
console.log('Found:', res1.found);
console.log('Path:', JSON.stringify(res1.path));
console.log('Metrics:', res1.metrics);
assert.strictEqual(res1.found, true);
assert.deepStrictEqual(res1.path[0], [0, 0]);
assert.deepStrictEqual(res1.path[res1.path.length - 1], [3, 3]);
assert.strictEqual(res1.metrics.totalCost, 6);
assert.strictEqual(res1.metrics.pathLength, 7);
assert(res1.visitedOrder.length > 0);
assert(res1.visitedOrder[0].g !== undefined);
assert(res1.visitedOrder[0].h !== undefined);
assert(res1.visitedOrder[0].f !== undefined);
console.log('✓ Passed!\n');

// 2. 8-directional Diagonal Movement with Euclidean Heuristic
console.log('Test 2: 8-directional Movement with Euclidean Heuristic');
const grid2 = [
  [0, 0, 0],
  [0, 0, 0],
  [0, 0, 0]
];
const res2 = astar(grid2, [0, 0], [2, 2], {
  heuristic: 'euclidean',
  allowDiagonal: true
});
console.log('Found:', res2.found);
console.log('Path:', JSON.stringify(res2.path));
console.log('Metrics:', res2.metrics);
assert.strictEqual(res2.found, true);
assert.deepStrictEqual(res2.path, [[0, 0], [1, 1], [2, 2]]);
assert.strictEqual(res2.metrics.pathLength, 3);
// Cost should be 2 * sqrt(2) ≈ 2.8284
assert(Math.abs(res2.metrics.totalCost - 2 * Math.SQRT2) < 0.001);
console.log('✓ Passed!\n');

// 3. Edge Case: Start equals Goal
console.log('Test 3: Start equals Goal');
const res3 = astar(grid1, [2, 2], [2, 2]);
console.log('Found:', res3.found);
console.log('Path:', JSON.stringify(res3.path));
console.log('Metrics:', res3.metrics);
assert.strictEqual(res3.found, true);
assert.deepStrictEqual(res3.path, [[2, 2]]);
assert.strictEqual(res3.metrics.pathLength, 1);
assert.strictEqual(res3.metrics.totalCost, 0);
assert.strictEqual(res3.metrics.nodesExpanded, 1);
console.log('✓ Passed!\n');

// 4. Edge Case: Start surrounded by walls
console.log('Test 4: Start surrounded by walls');
const gridBlockedStart = [
  [0, 1, 0],
  [1, 0, 1],
  [0, 1, 0]
];
const res4 = astar(gridBlockedStart, [1, 1], [0, 0]);
console.log('Found:', res4.found);
console.log('Path:', res4.path);
console.log('Nodes expanded:', res4.metrics.nodesExpanded);
assert.strictEqual(res4.found, false);
assert.deepStrictEqual(res4.path, []);
assert.strictEqual(res4.metrics.totalCost, 0);
assert.strictEqual(res4.metrics.nodesExpanded, 1); // Only start node popped
console.log('✓ Passed!\n');

// 5. Edge Case: Completely blocked maze (no infinite loops)
console.log('Test 5: Completely blocked maze');
const gridBlocked = [
  [0, 0, 1, 0, 0],
  [0, 0, 1, 0, 0],
  [1, 1, 1, 1, 1],
  [0, 0, 1, 0, 0],
  [0, 0, 1, 0, 0]
];
const res5 = astar(gridBlocked, [0, 0], [4, 4]);
console.log('Found:', res5.found);
console.log('Path:', res5.path);
console.log('Nodes expanded:', res5.metrics.nodesExpanded);
assert.strictEqual(res5.found, false);
assert.deepStrictEqual(res5.path, []);
assert.strictEqual(res5.metrics.totalCost, 0);
console.log('✓ Passed!\n');

// 6. Edge Case: Start or Goal is obstacle wall
console.log('Test 6: Start or Goal is an obstacle wall');
const res6a = astar(grid1, [1, 0], [0, 0]); // start is 1
assert.strictEqual(res6a.found, false);
const res6b = astar(grid1, [0, 0], [1, 0]); // goal is 1
assert.strictEqual(res6b.found, false);
console.log('✓ Passed!\n');

// 7. Edge Case: Out of bounds
console.log('Test 7: Out of bounds coordinates');
const res7 = astar(grid1, [-1, 0], [5, 5]);
assert.strictEqual(res7.found, false);
assert.deepStrictEqual(res7.path, []);
console.log('✓ Passed!\n');

// 8. VisitedOrder structure test (array destructuring, properties, and JSON serialization)
console.log('Test 8: VisitedOrder properties and compatibility');
const sampleVisited = res1.visitedOrder[0];
const [r, c] = sampleVisited;
assert.strictEqual(r, sampleVisited.row);
assert.strictEqual(c, sampleVisited.col);
assert(typeof sampleVisited.g === 'number');
assert(typeof sampleVisited.h === 'number');
assert(typeof sampleVisited.f === 'number');
assert.deepStrictEqual(sampleVisited.coord, [r, c]);
const jsonString = JSON.stringify(res1.visitedOrder.slice(0, 2));
console.log('Serialized visited order sample:', jsonString);
assert(jsonString.includes('"row":'));
assert(jsonString.includes('"g":'));
console.log('✓ Passed!\n');

// 9. Coordinate format flexibility
console.log('Test 9: Object coordinate input {row, col} and {x, y}');
const res9a = astar(grid1, { row: 0, col: 0 }, { row: 3, col: 3 });
assert.strictEqual(res9a.found, true);
const res9b = astar(grid1, { y: 0, x: 0 }, { y: 3, x: 3 });
assert.strictEqual(res9b.found, true);
console.log('✓ Passed!\n');

// 10. Corner Cutting prevention test
console.log('Test 10: Diagonal Corner Cutting prevention');
const gridCorner = [
  [0, 1],
  [1, 0]
];
// (0,0) to (1,1) diagonally should be blocked if cutting corners is disabled
const res10NoCut = astar(gridCorner, [0, 0], [1, 1], { allowDiagonal: true, allowCornerCutting: false });
assert.strictEqual(res10NoCut.found, false);
// With cutting corners allowed:
const res10Cut = astar(gridCorner, [0, 0], [1, 1], { allowDiagonal: true, allowCornerCutting: true });
assert.strictEqual(res10Cut.found, true);
console.log('✓ Passed!\n');

// 11. Custom heuristic support
console.log('Test 11: Custom Heuristic function');
const customHeuristic = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) * 2;
const res11 = astar(grid1, [0, 0], [3, 3], { heuristic: customHeuristic });
assert.strictEqual(res11.found, true);
console.log('✓ Passed!\n');

// 12. Export checks
console.log('Test 12: Export properties');
assert(typeof astar === 'function');
assert(typeof astar.astar === 'function');
assert(typeof astar.AStar === 'function');
assert(typeof astar.Heuristics === 'object');
assert(typeof astar.MinHeap === 'function');
console.log('✓ Passed!\n');

console.log('ALL TESTS PASSED SUCCESSFULLY! 🎉');
