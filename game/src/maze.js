// Maze generation and pathfinding. A maze is a grid of cells joined by
// carved passages, then "braided" (some dead ends knocked through into
// loops) so later groves can genuinely turn you around. Everything the
// game moves through is the expanded tile grid: odd tiles are cell
// floors, even tiles are hedge walls unless a passage was carved.
import { shuffle } from './rng.js';

export const DIRS = [
  { x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 },
];

/**
 * Build one maze. Returns the tile grid (1 = hedge, 0 = floor), the start
 * and exit cells, a key cell far from both, and the solution length in
 * cells, which the scoring uses as the par for the grove.
 */
export function buildMaze(rng, cols, rows, braid) {
  const cells = Array.from({ length: cols * rows }, () => ({ seen: false, open: [false, false, false, false] }));
  const at = (x, y) => cells[y * cols + x];
  // Recursive-backtracker carve, iterative so big groves cannot overflow.
  const stack = [[0, rows - 1]];
  at(0, rows - 1).seen = true;
  while (stack.length) {
    const [cx, cy] = stack[stack.length - 1];
    const options = [];
    DIRS.forEach((d, i) => {
      const nx = cx + d.x; const ny = cy + d.y;
      if (nx >= 0 && ny >= 0 && nx < cols && ny < rows && !at(nx, ny).seen) options.push(i);
    });
    if (!options.length) { stack.pop(); continue; }
    const i = options[Math.floor(rng() * options.length)];
    const nx = cx + DIRS[i].x; const ny = cy + DIRS[i].y;
    at(cx, cy).open[i] = true;
    at(nx, ny).open[i ^ 1] = true;
    at(nx, ny).seen = true;
    stack.push([nx, ny]);
  }
  // Braid: knock through a share of dead ends so routes loop.
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      const cell = at(x, y);
      const degree = cell.open.filter(Boolean).length;
      if (degree !== 1 || rng() > braid) continue;
      const closed = DIRS.map((d, i) => i).filter((i) => {
        const nx = x + DIRS[i].x; const ny = y + DIRS[i].y;
        return !cell.open[i] && nx >= 0 && ny >= 0 && nx < cols && ny < rows;
      });
      if (!closed.length) continue;
      const i = closed[Math.floor(rng() * closed.length)];
      cell.open[i] = true;
      at(x + DIRS[i].x, y + DIRS[i].y).open[i ^ 1] = true;
    }
  }
  // Expand cells to tiles.
  const tw = cols * 2 + 1; const th = rows * 2 + 1;
  const tiles = new Uint8Array(tw * th).fill(1);
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      tiles[(2 * y + 1) * tw + (2 * x + 1)] = 0;
      DIRS.forEach((d, i) => {
        if (at(x, y).open[i]) tiles[(2 * y + 1 + d.y) * tw + (2 * x + 1 + d.x)] = 0;
      });
    }
  }
  const start = { x: 0, y: rows - 1 };
  const fromStart = cellDistances(cells, cols, rows, start);
  // The exit is the farthest cell from the start; the key sits far from
  // both, so the run is a real detour rather than a straight walk.
  let exit = start; let best = -1;
  for (let y = 0; y < rows; y += 1) for (let x = 0; x < cols; x += 1) {
    const d = fromStart[y * cols + x];
    if (d > best) { best = d; exit = { x, y }; }
  }
  const fromExit = cellDistances(cells, cols, rows, exit);
  let key = start; best = -1;
  for (let y = 0; y < rows; y += 1) for (let x = 0; x < cols; x += 1) {
    const score = Math.min(fromStart[y * cols + x], fromExit[y * cols + x]);
    if (score > best) { best = score; key = { x, y }; }
  }
  return { cols, rows, tw, th, tiles, cells, start, exit, key, par: fromStart[exit.y * cols + exit.x] };
}

function cellDistances(cells, cols, rows, from) {
  const dist = new Int32Array(cols * rows).fill(-1);
  const queue = [from.y * cols + from.x];
  dist[queue[0]] = 0;
  for (let head = 0; head < queue.length; head += 1) {
    const idx = queue[head];
    const x = idx % cols; const y = (idx / cols) | 0;
    DIRS.forEach((d, i) => {
      if (!cells[idx].open[i]) return;
      const n = (y + d.y) * cols + (x + d.x);
      if (dist[n] === -1) { dist[n] = dist[idx] + 1; queue.push(n); }
    });
  }
  return dist;
}

export const isFloor = (maze, tx, ty) =>
  tx >= 0 && ty >= 0 && tx < maze.tw && ty < maze.th && maze.tiles[ty * maze.tw + tx] === 0;

/** Cell centre in tile coordinates. */
export const cellCentre = (cell) => ({ x: cell.x * 2 + 1.5, y: cell.y * 2 + 1.5 });

/**
 * Shortest tile path from one tile to another (breadth-first), returned
 * as tile centres to walk through. Powers click-to-walk, the wisps'
 * hunting and the screenshot autopilot, so all three obey the same walls.
 */
export function findPath(maze, sx, sy, gx, gy) {
  const { tw, th, tiles } = maze;
  const prev = new Int32Array(tw * th).fill(-2);
  const queue = [sy * tw + sx];
  prev[queue[0]] = -1;
  for (let head = 0; head < queue.length; head += 1) {
    const idx = queue[head];
    if (idx === gy * tw + gx) break;
    const x = idx % tw; const y = (idx / tw) | 0;
    for (const d of DIRS) {
      const nx = x + d.x; const ny = y + d.y;
      if (nx < 0 || ny < 0 || nx >= tw || ny >= th) continue;
      const n = ny * tw + nx;
      if (prev[n] !== -2 || tiles[n] === 1) continue;
      prev[n] = idx;
      queue.push(n);
    }
  }
  if (prev[gy * tw + gx] === -2) return null;
  const path = [];
  for (let idx = gy * tw + gx; idx !== -1; idx = prev[idx]) {
    path.push({ x: (idx % tw) + 0.5, y: ((idx / tw) | 0) + 0.5 });
  }
  return path.reverse();
}

/** Pick `count` spread-out floor cells away from the given keep-outs. */
export function scatterCells(rng, maze, count, keepOut) {
  const spots = [];
  for (let y = 0; y < maze.rows; y += 1) for (let x = 0; x < maze.cols; x += 1) {
    if (keepOut.some((k) => Math.abs(k.x - x) + Math.abs(k.y - y) < 3)) continue;
    spots.push({ x, y });
  }
  shuffle(rng, spots);
  const picked = [];
  for (const spot of spots) {
    if (picked.length >= count) break;
    if (picked.some((p) => Math.abs(p.x - spot.x) + Math.abs(p.y - spot.y) < 3)) continue;
    picked.push(spot);
  }
  return picked;
}
