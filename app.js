/**
 * app.js - Minecraft A* Pathfinding Visualizer Controller
 * Connects the 20x25 Minecraft voxel grid UI with astar.js
 */

(function () {
  'use strict';

  // Grid dimensions
  const ROWS = 20;
  const COLS = 25;

  // Default Entity Positions
  const DEFAULT_START = [10, 3];
  const DEFAULT_GOAL = [10, 21];

  // Application State
  let gridData = [];        // 2D Array: 0 = grass, 1 = wall
  let wallTypeGrid = [];    // 2D Array: 'cobble' | 'wood' | 'obsidian'
  let cellElements = [];    // 2D Array of DOM cell elements
  let startPos = [...DEFAULT_START];
  let goalPos = [...DEFAULT_GOAL];

  let activeTool = 'wall';   // 'wall', 'start', 'goal', 'wood', 'obsidian', 'eraser'
  let isMouseDown = false;
  let dragMode = 'place';    // 'place' (add wall) or 'mine' (remove wall)
  let isSolving = false;
  let animationTimeouts = [];

  // Live Score Map for Minecraft Tooltip: "r,c" => { g, h, f }
  const nodeScoreMap = new Map();

  // DOM Elements
  const gridEl = document.getElementById('grid');
  const heuristicSelect = document.getElementById('heuristic-select');
  const presetSelect = document.getElementById('preset-select');
  const speedSlider = document.getElementById('speed-slider');
  const speedLabel = document.getElementById('speed-label');
  const btnSolve = document.getElementById('btn-solve');
  const btnClearPath = document.getElementById('btn-clear-path');
  const btnReset = document.getElementById('btn-reset');
  const activeToolName = document.getElementById('active-tool-name');
  const hotbarEl = document.getElementById('hotbar');

  // Status Toast DOM
  const statusToast = document.getElementById('status-toast');
  const toastTitle = document.getElementById('toast-title');
  const toastDesc = document.getElementById('toast-desc');

  // Metrics DOM
  const metricExplored = document.getElementById('metric-explored');
  const metricPath = document.getElementById('metric-path');
  const metricCost = document.getElementById('metric-cost');
  const metricTime = document.getElementById('metric-time');
  const xpBarFill = document.getElementById('xp-bar-fill');
  const xpLevel = document.getElementById('xp-level');

  // Minecraft Tooltip DOM
  const tooltipEl = document.getElementById('cell-tooltip');
  const ttCoord = document.getElementById('tt-coord');
  const ttG = document.getElementById('tt-g');
  const ttH = document.getElementById('tt-h');
  const ttF = document.getElementById('tt-f');

  // Tool display names
  const TOOL_NAMES = {
    wall: 'COBBLESTONE WALL (CLICK/DRAG TO PLACE OR MINE)',
    start: 'STEVE SPAWN (CLICK CELL TO MOVE START)',
    goal: 'DIAMOND GEM (CLICK CELL TO MOVE GOAL)',
    wood: 'OAK PLANKS WALL (CLICK/DRAG TO PLACE OR MINE)',
    obsidian: 'OBSIDIAN WALL (CLICK/DRAG TO PLACE OR MINE)',
    eraser: 'WATER BUCKET (CLICK/DRAG TO ERASE WALLS)',
    torch: 'REDSTONE TORCH (A* FRONTIER PREVIEW)',
    gapple: 'GOLDEN APPLE (HEURISTIC SPEED BOOST)',
    book: 'ENCHANTED BOOK (f(n) = g(n) + h(n))'
  };

  /**
   * Application Entry Point
   */
  function init() {
    createGrid();
    setupEventListeners();
    loadPreset('labyrinth');
  }

  /**
   * Dynamically constructs the 20x25 Voxel Grid
   */
  function createGrid() {
    gridEl.innerHTML = '';
    gridData = [];
    wallTypeGrid = [];
    cellElements = [];

    for (let r = 0; r < ROWS; r++) {
      gridData[r] = [];
      wallTypeGrid[r] = [];
      cellElements[r] = [];

      for (let c = 0; c < COLS; c++) {
        gridData[r][c] = 0;
        wallTypeGrid[r][c] = 'cobble';

        const cell = document.createElement('div');
        cell.className = 'cell cell-grass';
        cell.dataset.row = r;
        cell.dataset.col = c;
        cell.setAttribute('role', 'gridcell');

        gridEl.appendChild(cell);
        cellElements[r][c] = cell;
      }
    }

    renderEntities();
  }

  /**
   * Sets up Mouse, Keyboard, and Control Event Listeners
   */
  function setupEventListeners() {
    // Grid interactive block placement / mining
    gridEl.addEventListener('mousedown', handleCellMouseDown);
    gridEl.addEventListener('mouseenter', handleCellMouseEnter, true);
    document.addEventListener('mouseup', () => { isMouseDown = false; });

    // Live Minecraft Tooltip Inspection
    gridEl.addEventListener('mousemove', handleCellMouseMove);
    gridEl.addEventListener('mouseleave', hideTooltip);

    // Speed Slider
    speedSlider.addEventListener('input', updateSpeedLabel);

    // Preset Dropdown
    presetSelect.addEventListener('change', (e) => {
      loadPreset(e.target.value);
    });

    // Control Buttons
    btnSolve.addEventListener('click', solveMaze);
    btnClearPath.addEventListener('click', () => {
      clearPathVisuals();
      hideToast();
    });
    btnReset.addEventListener('click', () => {
      presetSelect.value = 'plains';
      loadPreset('plains');
    });

    // Hotbar Tool Selection
    hotbarEl.addEventListener('click', (e) => {
      const slot = e.target.closest('.hotbar-slot');
      if (!slot) return;
      const tool = slot.dataset.tool;
      selectTool(tool, slot);
    });

    // Keyboard Shortcuts
    document.addEventListener('keydown', handleKeyboardShortcuts);
  }

  /**
   * Keyboard Shortcuts Handler
   */
  function handleKeyboardShortcuts(e) {
    if (e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT') return;

    const key = e.key.toLowerCase();
    if (['1', '2', '3', '4', '5', '6'].includes(key)) {
      const slots = document.querySelectorAll('.hotbar-slot');
      const idx = parseInt(key, 10) - 1;
      if (slots[idx]) {
        selectTool(slots[idx].dataset.tool, slots[idx]);
      }
    } else if (key === ' ' || key === 'enter') {
      e.preventDefault();
      solveMaze();
    } else if (key === 'c') {
      clearPathVisuals();
      hideToast();
    } else if (key === 'r') {
      presetSelect.value = 'plains';
      loadPreset('plains');
    }
  }

  /**
   * Select an active Hotbar tool
   */
  function selectTool(tool, slotElement) {
    activeTool = tool;

    // Update active highlight frame on hotbar
    document.querySelectorAll('.hotbar-slot').forEach(s => s.classList.remove('active'));
    if (slotElement) {
      slotElement.classList.add('active');
    }

    activeToolName.textContent = TOOL_NAMES[tool] || tool.toUpperCase();
  }

  /**
   * Handles Mouse Down on a grid cell
   */
  function handleCellMouseDown(e) {
    if (isSolving) return;
    const cell = e.target.closest('.cell');
    if (!cell) return;

    isMouseDown = true;
    const r = parseInt(cell.dataset.row, 10);
    const c = parseInt(cell.dataset.col, 10);

    const isStart = (r === startPos[0] && c === startPos[1]);
    const isGoal = (r === goalPos[0] && c === goalPos[1]);

    if (activeTool === 'start') {
      if (!isGoal) {
        clearPathVisuals();
        startPos = [r, c];
        gridData[r][c] = 0;
        renderEntities();
      }
      return;
    }

    if (activeTool === 'goal') {
      if (!isStart) {
        clearPathVisuals();
        goalPos = [r, c];
        gridData[r][c] = 0;
        renderEntities();
      }
      return;
    }

    if (activeTool === 'eraser') {
      dragMode = 'mine';
      applyMiningOrPlacement(r, c);
      return;
    }

    // Wall tools (wall / wood / obsidian):
    // Intelligent Toggle Drag:
    // If clicked on grass -> 'place' mode (adds walls as you drag)
    // If clicked on wall  -> 'mine' mode (mines walls back to grass as you drag)
    if (gridData[r][c] === 1) {
      dragMode = 'mine';
    } else {
      dragMode = 'place';
    }

    applyMiningOrPlacement(r, c);
  }

  /**
   * Handles Mouse Enter during drag
   */
  function handleCellMouseEnter(e) {
    if (!isMouseDown || isSolving) return;
    const cell = e.target.closest('.cell');
    if (!cell) return;

    const r = parseInt(cell.dataset.row, 10);
    const c = parseInt(cell.dataset.col, 10);

    const isStart = (r === startPos[0] && c === startPos[1]);
    const isGoal = (r === goalPos[0] && c === goalPos[1]);

    if (activeTool === 'start' && !isGoal) {
      clearPathVisuals();
      startPos = [r, c];
      gridData[r][c] = 0;
      renderEntities();
      return;
    }

    if (activeTool === 'goal' && !isStart) {
      clearPathVisuals();
      goalPos = [r, c];
      gridData[r][c] = 0;
      renderEntities();
      return;
    }

    applyMiningOrPlacement(r, c);
  }

  /**
   * Applies block placement or mining to cell [r, c]
   */
  function applyMiningOrPlacement(r, c) {
    const isStart = (r === startPos[0] && c === startPos[1]);
    const isGoal = (r === goalPos[0] && c === goalPos[1]);
    if (isStart || isGoal) return;

    clearPathVisuals();

    if (dragMode === 'mine' || activeTool === 'eraser') {
      // Mine wall back to grass
      gridData[r][c] = 0;
      updateCellVisual(r, c);
    } else {
      // Place wall
      gridData[r][c] = 1;
      if (activeTool === 'wood') wallTypeGrid[r][c] = 'wood';
      else if (activeTool === 'obsidian') wallTypeGrid[r][c] = 'obsidian';
      else wallTypeGrid[r][c] = 'cobble';

      updateCellVisual(r, c);
    }
  }

  /**
   * Updates visual class of cell [r, c] based on data
   */
  function updateCellVisual(r, c) {
    const cell = cellElements[r][c];
    cell.className = 'cell';

    if (r === startPos[0] && c === startPos[1]) {
      cell.classList.add('cell-start');
    } else if (r === goalPos[0] && c === goalPos[1]) {
      cell.classList.add('cell-goal');
    } else if (gridData[r][c] === 1) {
      cell.classList.add('cell-wall');
      const type = wallTypeGrid[r][c] || 'cobble';
      if (type === 'wood') cell.classList.add('cell-wall-wood');
      else if (type === 'obsidian') cell.classList.add('cell-wall-obsidian');
    } else {
      cell.classList.add('cell-grass');
    }
  }

  /**
   * Re-renders all entity and block visuals
   */
  function renderEntities() {
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        updateCellVisual(r, c);
      }
    }
  }

  /**
   * Updates speed label
   */
  function updateSpeedLabel() {
    const val = parseInt(speedSlider.value, 10);
    const labels = { 1: 'Instant', 2: 'Fast', 3: 'Normal', 4: 'Slow' };
    speedLabel.textContent = labels[val] || 'Normal';
  }

  /**
   * Live Minecraft Tooltip on Hover
   */
  function handleCellMouseMove(e) {
    const cell = e.target.closest('.cell');
    if (!cell) {
      hideTooltip();
      return;
    }

    const r = parseInt(cell.dataset.row, 10);
    const c = parseInt(cell.dataset.col, 10);
    const key = `${r},${c}`;
    const score = nodeScoreMap.get(key);

    ttCoord.textContent = `[${r}, ${c}]`;
    if (score) {
      ttG.textContent = score.g.toFixed(1);
      ttH.textContent = score.h.toFixed(1);
      ttF.textContent = score.f.toFixed(1);
    } else {
      ttG.textContent = '-';
      ttH.textContent = '-';
      ttF.textContent = '-';
    }

    const rect = cell.getBoundingClientRect();
    const viewportRect = gridEl.getBoundingClientRect();
    tooltipEl.style.left = `${rect.left - viewportRect.left + rect.width / 2}px`;
    tooltipEl.style.top = `${rect.top - viewportRect.top}px`;
    tooltipEl.classList.remove('hidden');
  }

  function hideTooltip() {
    tooltipEl.classList.add('hidden');
  }

  /**
   * Halts active animation timeouts and unlocks editing
   */
  function clearTimeouts() {
    animationTimeouts.forEach(t => clearTimeout(t));
    animationTimeouts = [];
    isSolving = false;
  }

  /**
   * Clears path, frontier, visited overlays, and walking sprite
   */
  function clearPathVisuals() {
    clearTimeouts();
    nodeScoreMap.clear();

    // Remove any active walking / shaking classes
    document.querySelectorAll('.cell-steve-walking, .steve-shake, .steve-celebrate').forEach(el => {
      el.classList.remove('cell-steve-walking', 'steve-shake', 'steve-celebrate');
    });

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const cell = cellElements[r][c];
        cell.classList.remove('cell-visited', 'cell-frontier', 'cell-path');
        if (gridData[r][c] === 0) {
          updateCellVisual(r, c);
        }
      }
    }

    metricExplored.textContent = '0';
    metricPath.textContent = '0';
    metricCost.textContent = '0.00';
    metricTime.textContent = '0.0 ms';
    xpBarFill.style.width = '100%';
    xpLevel.textContent = 'A*';
  }

  /**
   * Displays Achievement Toast or Warning Alert
   */
  function showToast(title, desc, type = 'success') {
    statusToast.className = `achievement-toast ${type}`;
    toastTitle.textContent = title;
    toastDesc.textContent = desc;
  }

  function hideToast() {
    statusToast.className = 'achievement-toast hidden';
  }

  /**
   * Solves the maze using astar.js and orchestrates animation
   */
  function solveMaze() {
    if (isSolving) return;

    clearPathVisuals();
    hideToast();
    isSolving = true;

    // Determine Heuristic & Movement options
    const selectedMode = heuristicSelect.value;
    let heuristic = 'manhattan';
    let allowDiagonal = false;

    if (selectedMode === 'euclidean-4') {
      heuristic = 'euclidean';
      allowDiagonal = false;
    } else if (selectedMode === 'euclidean-8') {
      heuristic = 'euclidean';
      allowDiagonal = true;
    }

    const solver = (typeof window.astar === 'function') ? window.astar : (window.AStar || null);
    if (!solver) {
      alert('Error: astar.js solver is not loaded.');
      isSolving = false;
      return;
    }

    // Execute A* Search
    const result = solver(gridData, startPos, goalPos, {
      heuristic,
      allowDiagonal,
      allowCornerCutting: false
    });

    // Populate live score map for hover tooltip inspection
    result.visitedOrder.forEach(item => {
      const key = `${item.row},${item.col}`;
      nodeScoreMap.set(key, { g: item.g, h: item.h, f: item.f });
    });

    // Animation Speed
    const speedVal = parseInt(speedSlider.value, 10);
    const delayMap = { 1: 0, 2: 8, 3: 22, 4: 55 };
    const stepDelay = delayMap[speedVal] ?? 22;

    if (stepDelay === 0) {
      renderInstant(result);
    } else {
      animateExploration(result, stepDelay);
    }
  }

  /**
   * Renders the pathfinding result instantly
   */
  function renderInstant(result) {
    // 1. Visited cells
    result.visitedOrder.forEach(node => {
      const isStart = (node.row === startPos[0] && node.col === startPos[1]);
      const isGoal = (node.row === goalPos[0] && node.col === goalPos[1]);
      if (!isStart && !isGoal) {
        cellElements[node.row][node.col].classList.add('cell-visited');
      }
    });

    // 2. Shortest Path or Blocked State
    if (result.found) {
      result.path.forEach(node => {
        const isStart = (node[0] === startPos[0] && node[1] === startPos[1]);
        const isGoal = (node[0] === goalPos[0] && node[1] === goalPos[1]);
        if (!isStart && !isGoal) {
          const cell = cellElements[node[0]][node[1]];
          cell.classList.remove('cell-visited');
          cell.classList.add('cell-path');
        }
      });
      showToast('Achievement Get!', `Optimal Path Found! Walked ${result.metrics.pathLength} blocks with cost ${result.metrics.totalCost}.`, 'success');
      cellElements[goalPos[0]][goalPos[1]].classList.add('steve-celebrate');
    } else {
      // Shake Steve slightly and show blocked warning
      cellElements[startPos[0]][startPos[1]].classList.add('steve-shake');
      showToast('Path Blocked!', 'The Goal cannot be reached behind walls.', 'blocked');
    }

    updateMetricsHUD(result);
    isSolving = false;
  }

  /**
   * Animates step-by-step water-ripple exploration
   */
  function animateExploration(result, stepDelay) {
    const visited = result.visitedOrder;
    let step = 0;

    function stepExploration() {
      const batchSize = stepDelay < 15 ? 3 : 1;

      for (let i = 0; i < batchSize && step < visited.length; i++, step++) {
        const node = visited[step];
        const isStart = (node.row === startPos[0] && node.col === startPos[1]);
        const isGoal = (node.row === goalPos[0] && node.col === goalPos[1]);

        if (!isStart && !isGoal) {
          cellElements[node.row][node.col].classList.add('cell-visited');
        }
      }

      metricExplored.textContent = step;

      if (step < visited.length) {
        const t = setTimeout(stepExploration, stepDelay);
        animationTimeouts.push(t);
      } else {
        // Visited exploration completed
        if (result.found) {
          animateGoldPath(result);
        } else {
          // Unreachable Goal: Shake Steve & trigger blocked warning toast
          updateMetricsHUD(result);
          cellElements[startPos[0]][startPos[1]].classList.add('steve-shake');
          showToast('Path Blocked!', 'The Goal cannot be reached behind walls.', 'blocked');
          isSolving = false;
        }
      }
    }

    stepExploration();
  }

  /**
   * Illuminates the optimal shortest path as glowing Gold Blocks
   */
  function animateGoldPath(result) {
    const path = result.path;
    let pStep = 0;

    function stepPath() {
      if (pStep < path.length) {
        const [pr, pc] = path[pStep];
        const isStart = (pr === startPos[0] && pc === startPos[1]);
        const isGoal = (pr === goalPos[0] && pc === goalPos[1]);

        if (!isStart && !isGoal) {
          const cell = cellElements[pr][pc];
          cell.classList.remove('cell-visited');
          cell.classList.add('cell-path');
        }

        metricPath.textContent = pStep + 1;
        pStep++;
        const t = setTimeout(stepPath, 35);
        animationTimeouts.push(t);
      } else {
        // Optimal path illuminated: Now smoothly animate Steve walking along the path!
        animateSteveWalking(result);
      }
    }

    stepPath();
  }

  /**
   * Smoothly animates Steve walking along the golden path from Start to Goal!
   */
  function animateSteveWalking(result) {
    const path = result.path;
    let walkIndex = 0;
    let lastCell = null;

    function stepWalk() {
      // Remove walking sprite from prior step
      if (lastCell) {
        lastCell.classList.remove('cell-steve-walking');
      }

      if (walkIndex < path.length) {
        const [wr, wc] = path[walkIndex];
        const currentCell = cellElements[wr][wc];
        currentCell.classList.add('cell-steve-walking');
        lastCell = currentCell;

        walkIndex++;
        const t = setTimeout(stepWalk, 90);
        animationTimeouts.push(t);
      } else {
        // Steve arrived at the Diamond!
        if (lastCell) {
          lastCell.classList.remove('cell-steve-walking');
        }

        cellElements[goalPos[0]][goalPos[1]].classList.add('steve-celebrate');
        showToast('Achievement Get!', `Steve reached the Diamond! Path Cost: ${result.metrics.totalCost}.`, 'success');
        updateMetricsHUD(result);
        isSolving = false;
      }
    }

    stepWalk();
  }

  /**
   * Updates Minecraft XP Bar and HUD Metrics
   */
  function updateMetricsHUD(result) {
    const m = result.metrics;
    metricExplored.textContent = m.nodesExpanded;
    metricPath.textContent = m.pathLength;
    metricCost.textContent = m.totalCost.toFixed(2);
    metricTime.textContent = `${m.executionTimeMs} ms`;

    // Calculate XP efficiency
    const totalCells = ROWS * COLS;
    const efficiency = Math.max(12, Math.min(100, Math.round(100 - (m.nodesExpanded / totalCells) * 60)));
    xpBarFill.style.width = `${efficiency}%`;
    xpLevel.textContent = result.found ? `LVL ${m.pathLength}` : 'BLOCKED';
  }

  /**
   * 4 World Presets Implementation
   */
  function loadPreset(presetName) {
    clearPathVisuals();

    // Reset grid matrix
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        gridData[r][c] = 0;
        wallTypeGrid[r][c] = 'cobble';
      }
    }

    startPos = [...DEFAULT_START];
    goalPos = [...DEFAULT_GOAL];

    if (presetName === 'plains') {
      // 1. Flat Grass Plains: Open field
      renderEntities();
      showToast('Flat Grass Plains', 'Open Overworld terrain with zero obstacles.', 'info');
      return;
    }

    if (presetName === 'labyrinth') {
      // 2. Oak & Stone Labyrinth: Classic solvable maze with winding corridors
      generateLabyrinth();
      showToast('Oak & Stone Labyrinth', 'Winding stone and oak maze corridors.', 'info');
    } else if (presetName === 'caves') {
      // 3. Random Cave Generation: Randomized solvable cave maze
      generateCaves();
      showToast('Random Cave Generated', 'Procedural cave terrain with 30% mineral boulders.', 'info');
    } else if (presetName === 'obsidian-trap') {
      // 4. Obsidian Trap: Surrounds Goal completely in Obsidian
      generateObsidianTrap();
      showToast('Obsidian Trap Active', 'The Diamond is completely sealed behind Obsidian walls!', 'blocked');
    }
  }

  /**
   * Preset 2: Oak & Stone Labyrinth (Classic Winding Maze)
   */
  function generateLabyrinth() {
    // Vertical columns with alternating pass-through gates
    for (let c = 4; c < COLS - 2; c += 4) {
      const isEven = (c / 4) % 2 === 0;
      const passRow1 = isEven ? 3 : ROWS - 4;
      const passRow2 = isEven ? 4 : ROWS - 5;

      for (let r = 1; r < ROWS - 1; r++) {
        if (r !== passRow1 && r !== passRow2) {
          gridData[r][c] = 1;
          wallTypeGrid[r][c] = (r % 3 === 0) ? 'wood' : 'cobble';
        }
      }
    }

    // Horizontal baffles
    for (let r = 6; r < ROWS - 4; r += 6) {
      for (let c = 2; c < COLS - 2; c++) {
        if (c % 4 !== 0 && (r + c) % 5 === 0) {
          gridData[r][c] = 1;
          wallTypeGrid[r][c] = 'cobble';
        }
      }
    }

    // Ensure clear start and goal runway
    gridData[startPos[0]][startPos[1]] = 0;
    gridData[startPos[0]][startPos[1] + 1] = 0;
    gridData[goalPos[0]][goalPos[1]] = 0;
    gridData[goalPos[0]][goalPos[1] - 1] = 0;

    renderEntities();
  }

  /**
   * Preset 3: Random Cave Generation (Guaranteed Solvable Maze)
   * Uses scatterBoulders helper with 30% density while guaranteeing a clear path
   */
  function generateCaves() {
    // Generate a random winding snake path from start to goal first
    const pathSet = new Set();
    let currR = startPos[0];
    let currC = startPos[1];
    pathSet.add(`${currR},${currC}`);

    while (currR !== goalPos[0] || currC !== goalPos[1]) {
      const moves = [];
      if (currR < goalPos[0]) moves.push([1, 0]);
      if (currR > goalPos[0]) moves.push([-1, 0]);
      if (currC < goalPos[1]) moves.push([0, 1]);
      if (currC > goalPos[1]) moves.push([0, -1]);

      // Add a little random meander
      if (Math.random() < 0.25 && currR > 1 && currR < ROWS - 2) {
        moves.push([Math.random() < 0.5 ? 1 : -1, 0]);
      }

      const move = moves[Math.floor(Math.random() * moves.length)];
      currR = Math.max(0, Math.min(ROWS - 1, currR + move[0]));
      currC = Math.max(0, Math.min(COLS - 1, currC + move[1]));
      pathSet.add(`${currR},${currC}`);
      // Add adjacent breathability buffer
      if (currR + 1 < ROWS) pathSet.add(`${currR + 1},${currC}`);
    }

    // Scatter boulders with ~30% density outside the protected path
    scatterBoulders(0.30, pathSet);

    renderEntities();
  }

  /**
   * Helper: Scatters boulders across the grid with a given density, avoiding protected cells
   */
  function scatterBoulders(density = 0.30, protectedSet = new Set()) {
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const key = `${r},${c}`;
        const isStart = (r === startPos[0] && c === startPos[1]);
        const isGoal = (r === goalPos[0] && c === goalPos[1]);

        if (isStart || isGoal || protectedSet.has(key)) {
          gridData[r][c] = 0;
          continue;
        }

        if (Math.random() < density) {
          gridData[r][c] = 1;
          wallTypeGrid[r][c] = Math.random() < 0.25 ? 'wood' : 'cobble';
        } else {
          gridData[r][c] = 0;
        }
      }
    }
  }

  /**
   * Preset 4: Obsidian Trap (Blocked Goal)
   * Surrounds the Goal completely in 8-directional Obsidian walls
   */
  function generateObsidianTrap() {
    const gr = goalPos[0];
    const gc = goalPos[1];

    // Build solid obsidian perimeter around the Goal
    for (let dr = -2; dr <= 2; dr++) {
      for (let dc = -2; dc <= 2; dc++) {
        const nr = gr + dr;
        const nc = gc + dc;
        if (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS) {
          // Perimeter wall at radius 2
          if (Math.abs(dr) === 2 || Math.abs(dc) === 2) {
            gridData[nr][nc] = 1;
            wallTypeGrid[nr][nc] = 'obsidian';
          }
        }
      }
    }

    // Scatter scattered exterior ruins across the Overworld
    for (let r = 2; r < ROWS - 2; r += 3) {
      for (let c = 2; c < COLS - 8; c += 4) {
        if (Math.random() < 0.45) {
          gridData[r][c] = 1;
          wallTypeGrid[r][c] = 'cobble';
        }
      }
    }

    renderEntities();
  }

  // Initialize once DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
