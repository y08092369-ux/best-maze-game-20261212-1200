// The rules of Emberlight Labyrinth: one state object, advanced by
// update(state, dt, wish). Rendering and input live elsewhere, so the
// screenshot scenes can play these exact rules forward headlessly.
//
// The run: cross five hedge groves with a lantern. Each grove hides a
// brass key that unlocks its glowing exit gate. Oil burns with time and
// with every step, so a wrong turn is never free; flasks refill it,
// ember shards are score, chalk marks your turns, flares burn the fog
// off the map, and gloom-wisps drink oil on touch.
import { LEVELS } from './levels.js';
import { buildMaze, cellCentre, findPath, isFloor, scatterCells } from './maze.js';
import { makeRng } from './rng.js';
import { sfx } from './audio.js';

export const SCREEN = { TITLE: 'title', PLAY: 'play', CLEAR: 'clear', OVER: 'over', VICTORY: 'victory' };
const PLAYER_SPEED = 4.6;      // tiles per second
const DASH_MULTIPLIER = 1.65;
const PLAYER_RADIUS = 0.30;
const STEP_OIL = 0.045;        // oil per new cell entered: wrong turns cost
const WISP_TOUCH_OIL = 11;

export function newGame(seed) {
  const state = {
    seed, rng: makeRng(seed), screen: SCREEN.TITLE, paused: false,
    levelIndex: 0, score: 0, totalTime: 0, totalSteps: 0, shardsFound: 0,
    message: '', messageUntil: 0, clock: 0, lastClear: null, best: loadBest(),
  };
  startLevel(state, 0);
  return state;
}

function loadBest() {
  try { return JSON.parse(localStorage.getItem('emberlight-best') || 'null'); } catch { return null; }
}
function saveBest(state) {
  const record = { score: state.score, time: Math.round(state.totalTime) };
  if (!state.best || record.score > state.best.score) {
    state.best = record;
    try { localStorage.setItem('emberlight-best', JSON.stringify(record)); } catch { /* private mode */ }
  }
}

export function startLevel(state, index) {
  const def = LEVELS[index];
  const maze = buildMaze(state.rng, def.cols, def.rows, def.braid);
  const start = cellCentre(maze.start);
  const keepOut = [maze.start, maze.exit, maze.key];
  const flaskCells = scatterCells(state.rng, maze, def.flasks, keepOut);
  const shardCells = scatterCells(state.rng, maze, def.shards, [...keepOut, ...flaskCells]);
  const wispCells = scatterCells(state.rng, maze, def.wisps, keepOut);
  Object.assign(state, {
    levelIndex: index, def, maze,
    player: { x: start.x, y: start.y, face: 1, moving: 0, cellX: maze.start.x, cellY: maze.start.y },
    camera: { x: start.x, y: start.y },
    explored: new Set(), chalkMarks: [], particles: [], floaters: [],
    oil: def.oil, oilMax: def.oil, hasKey: false, gateOpen: false,
    chalks: def.chalks, flares: def.flares, flareUntil: 0,
    levelTime: 0, levelSteps: 0, levelShards: 0, hurtUntil: 0, lockedUntil: 0,
    walkPath: null, stepPhase: 0,
    pickups: [
      { kind: 'key', ...cellCentre(maze.key), taken: false },
      ...flaskCells.map((c) => ({ kind: 'flask', ...cellCentre(c), taken: false })),
      ...shardCells.map((c) => ({ kind: 'shard', ...cellCentre(c), taken: false })),
    ],
    wisps: wispCells.map((c) => {
      const p = cellCentre(c);
      return { x: p.x, y: p.y, path: null, repath: 0, phase: state.rng() * 6.28 };
    }),
  });
  revealAround(state, start.x, start.y, 3.4);
  say(state, def.note, 5);
}

export function say(state, text, seconds = 3) {
  state.message = text;
  state.messageUntil = state.clock + seconds;
}

/** Mark tiles near a point as seen; this is what fills the map. */
export function revealAround(state, x, y, radius) {
  const { maze, explored } = state;
  const r = Math.ceil(radius);
  for (let ty = Math.floor(y) - r; ty <= Math.floor(y) + r; ty += 1) {
    for (let tx = Math.floor(x) - r; tx <= Math.floor(x) + r; tx += 1) {
      if (tx < 0 || ty < 0 || tx >= maze.tw || ty >= maze.th) continue;
      const dx = tx + 0.5 - x; const dy = ty + 0.5 - y;
      if (dx * dx + dy * dy <= radius * radius) explored.add(ty * maze.tw + tx);
    }
  }
}

export function exploredShare(state) {
  return state.explored.size / (state.maze.tw * state.maze.th);
}

/** Click-to-walk: pathfind to a tile and follow it until a key interrupts. */
export function walkTo(state, tx, ty) {
  if (!isFloor(state.maze, tx, ty)) return false;
  const p = state.player;
  const path = findPath(state.maze, Math.floor(p.x), Math.floor(p.y), tx, ty);
  if (!path || path.length < 2) return false;
  state.walkPath = path.slice(1);
  return true;
}

export function dropChalk(state) {
  if (state.screen !== SCREEN.PLAY || state.chalks <= 0) return;
  const p = state.player;
  if (state.chalkMarks.some((m) => Math.hypot(m.x - p.x, m.y - p.y) < 0.8)) {
    say(state, 'Already chalked here.');
    return;
  }
  state.chalks -= 1;
  state.chalkMarks.push({ x: p.x, y: p.y });
  sfx.chalk();
  say(state, `Chalk mark left. ${state.chalks} chalk left.`, 2);
}

export function fireFlare(state) {
  if (state.screen !== SCREEN.PLAY || state.flares <= 0) return;
  state.flares -= 1;
  state.flareUntil = state.clock + 2.2;
  revealAround(state, state.player.x, state.player.y, 11);
  for (const wisp of state.wisps) { wisp.path = null; wisp.repath = 2.5; }
  burst(state, state.player.x, state.player.y, '#ffd98a', 42, 3.4);
  sfx.flare();
  say(state, 'Flare! The map burns clear and wisps scatter.', 2.5);
}

function burst(state, x, y, colour, count, speed) {
  for (let i = 0; i < count; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const v = speed * (0.3 + Math.random() * 0.7);
    state.particles.push({
      x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - 0.6,
      life: 0.5 + Math.random() * 0.7, age: 0, colour, size: 0.05 + Math.random() * 0.07,
    });
  }
}

function floater(state, x, y, text, colour) {
  state.floaters.push({ x, y, text, colour, age: 0 });
}

/** Can a circle of PLAYER_RADIUS stand at (x, y) without entering hedge? */
function canStand(maze, x, y) {
  const r = PLAYER_RADIUS;
  for (let ty = Math.floor(y - r); ty <= Math.floor(y + r); ty += 1) {
    for (let tx = Math.floor(x - r); tx <= Math.floor(x + r); tx += 1) {
      if (isFloor(maze, tx, ty)) continue;
      const nearX = Math.max(tx, Math.min(x, tx + 1));
      const nearY = Math.max(ty, Math.min(y, ty + 1));
      if ((x - nearX) ** 2 + (y - nearY) ** 2 < r * r) return false;
    }
  }
  return true;
}

export function update(state, dt, wish) {
  state.clock += dt;
  updateParticles(state, dt);
  if (state.screen !== SCREEN.PLAY || state.paused) return;
  state.levelTime += dt;
  state.totalTime += dt;
  state.oil -= state.def.burn * dt;
  movePlayer(state, dt, wish);
  moveWisps(state, dt);
  checkPickups(state);
  checkExit(state);
  revealAround(state, state.player.x, state.player.y, state.clock < state.flareUntil ? 6.5 : 3.4);
  // Camera trails the lantern, easing so turns feel soft, not snappy.
  const ease = Math.min(1, dt * 6);
  state.camera.x += (state.player.x - state.camera.x) * ease;
  state.camera.y += (state.player.y - state.camera.y) * ease;
  if (state.oil <= 0) {
    state.oil = 0;
    state.screen = SCREEN.OVER;
    sfx.dark();
  }
}

function updateParticles(state, dt) {
  for (const p of state.particles) {
    p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 2.2 * dt;
  }
  state.particles = state.particles.filter((p) => p.age < p.life);
  for (const f of state.floaters) { f.age += dt; f.y -= dt * 0.55; }
  state.floaters = state.floaters.filter((f) => f.age < 1.4);
}

function movePlayer(state, dt, wish) {
  const p = state.player;
  let { dx, dy } = wish;
  if (dx || dy) state.walkPath = null; // a key press always wins over a click
  if (!dx && !dy && state.walkPath && state.walkPath.length) {
    const target = state.walkPath[0];
    const vx = target.x - p.x; const vy = target.y - p.y;
    if (Math.hypot(vx, vy) < 0.09) state.walkPath.shift();
    else { dx = vx; dy = vy; }
  }
  const length = Math.hypot(dx, dy);
  p.moving = length > 0 ? 1 : 0;
  if (!length) return;
  const speed = PLAYER_SPEED * (wish.dash ? DASH_MULTIPLIER : 1);
  if (wish.dash && Math.random() < dt * 18) burst(state, p.x, p.y + 0.25, '#ffb45e', 1, 0.7);
  const stepX = (dx / length) * speed * dt;
  const stepY = (dy / length) * speed * dt;
  const beforeX = p.x; const beforeY = p.y;
  // Slide along hedges axis by axis; a dead stop reads as a soft bump.
  if (canStand(state.maze, p.x + stepX, p.y)) p.x += stepX;
  if (canStand(state.maze, p.x, p.y + stepY)) p.y += stepY;
  if (p.x === beforeX && p.y === beforeY && (dx || dy)) {
    if (state.clock > (state.bumpUntil || 0)) { sfx.bump(); state.bumpUntil = state.clock + 0.35; }
    state.walkPath = null;
  }
  if (dx) p.face = dx > 0 ? 1 : -1;
  state.stepPhase += speed * dt;
  if (state.stepPhase > 1.15) { state.stepPhase = 0; sfx.step(); }
  // Count a step (and its oil) each time a new cell is entered.
  const cellX = Math.floor(p.x / 2); const cellY = Math.floor(p.y / 2);
  if (cellX !== p.cellX || cellY !== p.cellY) {
    p.cellX = cellX; p.cellY = cellY;
    state.levelSteps += 1;
    state.totalSteps += 1;
    state.oil -= STEP_OIL;
  }
}

function moveWisps(state, dt) {
  const p = state.player;
  for (const wisp of state.wisps) {
    wisp.phase += dt * 3;
    wisp.repath -= dt;
    const dist = Math.hypot(p.x - wisp.x, p.y - wisp.y);
    if (wisp.repath <= 0) {
      // Hunt when the lantern is near, otherwise drift to a far corner.
      const hunting = dist < 7 && state.clock >= state.flareUntil;
      const goal = hunting
        ? { x: Math.floor(p.x), y: Math.floor(p.y) }
        : scatterCells(state.rng, state.maze, 1, [state.maze.start])[0] || state.maze.exit;
      const gx = hunting ? goal.x : goal.x * 2 + 1;
      const gy = hunting ? goal.y : goal.y * 2 + 1;
      const path = findPath(state.maze, Math.floor(wisp.x), Math.floor(wisp.y), gx, gy);
      wisp.path = path ? path.slice(1) : null;
      wisp.repath = hunting ? 0.7 : 3.5;
    }
    if (wisp.path && wisp.path.length) {
      const target = wisp.path[0];
      const vx = target.x - wisp.x; const vy = target.y - wisp.y;
      const d = Math.hypot(vx, vy);
      const speed = dist < 7 ? 2.55 : 1.7; // slower than the keeper: escapable
      if (d < 0.08) wisp.path.shift();
      else { wisp.x += (vx / d) * speed * dt; wisp.y += (vy / d) * speed * dt; }
    }
    if (dist < 0.62 && state.clock > state.hurtUntil) {
      state.hurtUntil = state.clock + 1.6;
      state.oil -= WISP_TOUCH_OIL;
      burst(state, p.x, p.y, '#9fd8ff', 26, 2.6);
      floater(state, p.x, p.y - 0.6, `-${WISP_TOUCH_OIL} OIL`, '#9fd8ff');
      say(state, 'A gloom-wisp drank your oil! Dash away (Shift).', 3);
      sfx.wisp();
      wisp.path = null; wisp.repath = 2;
    }
  }
}

function checkPickups(state) {
  const p = state.player;
  for (const item of state.pickups) {
    if (item.taken || Math.hypot(item.x - p.x, item.y - p.y) > 0.62) continue;
    item.taken = true;
    if (item.kind === 'key') {
      state.hasKey = true;
      burst(state, item.x, item.y, '#ffd166', 30, 2.4);
      floater(state, item.x, item.y - 0.6, 'BRASS KEY!', '#ffd166');
      say(state, 'Brass key found — the exit gate will open. Follow the EXIT marker.', 4);
      sfx.key();
    } else if (item.kind === 'flask') {
      state.oil = Math.min(state.oilMax, state.oil + 40);
      floater(state, item.x, item.y - 0.6, '+40 OIL', '#ffb45e');
      burst(state, item.x, item.y, '#ffb45e', 18, 1.8);
      sfx.flask();
    } else {
      state.levelShards += 1;
      state.shardsFound += 1;
      state.score += 150;
      floater(state, item.x, item.y - 0.6, '+150', '#7ef0c1');
      burst(state, item.x, item.y, '#7ef0c1', 14, 1.6);
      sfx.shard();
    }
  }
}

function checkExit(state) {
  const exit = cellCentre(state.maze.exit);
  const p = state.player;
  if (Math.hypot(exit.x - p.x, exit.y - p.y) > 0.72) return;
  if (!state.hasKey) {
    if (state.clock > state.lockedUntil) {
      state.lockedUntil = state.clock + 2.5;
      say(state, 'The gate is locked. Find the brass key first — it glints on your map.', 3.5);
      sfx.locked();
    }
    return;
  }
  if (!state.gateOpen) {
    state.gateOpen = true;
    burst(state, exit.x, exit.y, '#ff8a5c', 46, 3);
    sfx.gate();
  }
  finishLevel(state);
}

function finishLevel(state) {
  const par = state.maze.par * 2; // key detour roughly doubles the direct route
  const timeBonus = Math.max(0, Math.round(900 - state.levelTime * 4));
  const stepBonus = Math.max(0, Math.round((par * 1.6 - state.levelSteps) * 6));
  const oilBonus = Math.round(state.oil) * 5;
  const gained = 1000 + timeBonus + stepBonus + oilBonus;
  state.score += gained;
  state.lastClear = {
    level: state.def.name, time: state.levelTime, steps: state.levelSteps, par,
    shards: state.levelShards, oilLeft: Math.round(state.oil),
    timeBonus, stepBonus, oilBonus, gained, score: state.score,
    mapped: Math.round(exploredShare(state) * 100),
  };
  if (state.levelIndex === LEVELS.length - 1) {
    state.screen = SCREEN.VICTORY;
    saveBest(state);
    sfx.victory();
  } else {
    state.screen = SCREEN.CLEAR;
    sfx.clear();
  }
}

/** Advance from a clear screen, or restart after the lantern dies. */
export function confirm(state) {
  if (state.screen === SCREEN.TITLE) {
    state.screen = SCREEN.PLAY;
    say(state, state.def.note, 5);
  } else if (state.screen === SCREEN.CLEAR) {
    startLevel(state, state.levelIndex + 1);
    state.screen = SCREEN.PLAY;
  } else if (state.screen === SCREEN.OVER) {
    state.oil = state.oilMax; // retry the same grove, score kept, clock kept
    const start = cellCentre(state.maze.start);
    state.player.x = start.x; state.player.y = start.y;
    state.camera.x = start.x; state.camera.y = start.y;
    state.walkPath = null;
    state.screen = SCREEN.PLAY;
    say(state, 'The lantern is relit. The map you drew still holds.', 4);
  } else if (state.screen === SCREEN.VICTORY) {
    const fresh = newGame((state.seed + 1) >>> 0);
    Object.assign(state, fresh);
    state.screen = SCREEN.PLAY;
  }
}

export function restartRun(state) {
  const fresh = newGame((Math.random() * 1e9) >>> 0);
  Object.assign(state, fresh);
  state.screen = SCREEN.PLAY;
}

export function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}
