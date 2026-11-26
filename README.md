Minecraft A* Pathfinder — Interactive Maze Solver

An interactive, voxel-styled 2D Maze Solver and Pathfinding Visualizer powered by the A (A-Star) Search Algorithm*. Built with vanilla HTML, CSS, and JavaScript in a classic Minecraft Overworld theme, this application lets you craft obstacle walls, reposition Steve (Start) and the Diamond Treasure (Goal), compare admissible heuristics, and watch A* compute and animate the shortest path in real time.

Project Objectives

2D Grid Representation: Models a configurable 2D voxel world (20 × 25 cells) with walkable grass blocks (0), obstacle walls (1), Start (S), and Goal (G) nodes.

Informed Heuristic Search: Implements A* Search using selectable Manhattan Distance and Euclidean Distance heuristics.

Real-Time Path Visualization: Animates the frontier (open set), explored blocks (closed set), optimal golden path reconstruction, and Steve's traversal from Start to Goal.

Graceful Unreachable Handling: Detects when the priority queue (open set) is exhausted without reaching the goal and alerts the user when a path is completely blocked.

Algorithm & Mathematical Formulation

A* is an informed best-first graph traversal algorithm that guarantees an optimal shortest path when paired with an admissible and consistent heuristic function. At each step, A* selects the node n in the open set that minimizes the evaluation function:

f(n) = g(n) + h(n)

Where:

g(n) - Exact path cost from the Start node to node n.

h(n)- Heuristic estimated cost from node n to the Goal node.

f(n) - Estimated total cost of the cheapest solution path passing through node n.

Supported Heuristics

Heuristic

Formula

Movement Rules

Best Used For

Manhattan Distance

|x₁ − x₂| + |y₁ − y₂|

4-Directional (Up, Down, Left, Right; step cost = 1)

Standard orthogonal grid mazes

Euclidean Distance (4-Way)

√((x₁ − x₂)² + (y₁ − y₂)²)

4-Directional (step cost = 1)

Comparing straight-line underestimation on 4-way grids

Euclidean Distance (8-Way)

√((x₁ − x₂)² + (y₁ − y₂)²)

8-Directional (Orthogonal = 1, Diagonal = √2)

Open terrain with diagonal movement

Key Features

Minecraft Hotbar Tool System:

Cobblestone Block: Click and drag across the grid to build or mine obstacle walls.

Steve Spawn: Click anywhere on walkable grass to relocate the Start position.

Diamond Treasure: Click anywhere on walkable grass to relocate the Goal position.

Built-In World Presets:

Flat Grass Plains — Open canvas for custom maze building.

Oak & Stone Labyrinth — Pre-built winding corridor puzzle.

Random Cave Generation — Procedural solvable maze generator.

Obsidian Trap (Blocked Goal) — Demonstrates graceful failure handling when the goal is sealed off.

Live HUD & Cell Inspector: Tracks Blocks Explored, Path Length, Total Cost, and Execution Time (ms), with hover tooltips displaying exact g(n), h(n), and f(n) values on explored blocks.

Adjustable Animation Speed: Switch between Instant, Fast, Normal, and Slow playback speeds.

Project Structure

maze-solver-astar/
├── index.html      # Main Minecraft Overworld UI, HUD metrics, and hotbar controls
├── style.css       # Voxel pixel-art textures, beveled stone GUI panels, and animations
├── astar.js        # Modular A* Search engine with Manhattan & Euclidean heuristics
├── app.js          # Interactive grid painting, preset generators, and animation loop
└── README.md       # Project documentation