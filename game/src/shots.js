// Screenshot scenes behind ?shot=cover|deep|clear|title. Each one plays
// the real rules forward — the keeper walks click-to-walk paths through
// the actual maze, burns real oil, counts real steps and fills the real
// map — so every frame is a moment a player could reach, and the same
// seed always stages the same frame.
import { SCREEN, confirm, dropChalk, fireFlare, startLevel, update, walkTo } from './game.js';
import { cellCentre } from './maze.js';

const DT = 1 / 30;
const IDLE = { dx: 0, dy: 0, dash: false };

/** Walk to a tile through the game's own pathfinding, step by step. */
function walk(state, tx, ty, { maxSeconds = 240, stopWithin = 0, chalkEvery = 0 } = {}) {
  if (!walkTo(state, tx, ty)) return;
  let chalkedAt = state.levelSteps;
  for (let t = 0; t < maxSeconds && state.screen === SCREEN.PLAY; t += DT) {
    const goal = { x: tx + 0.5, y: ty + 0.5 };
    if (stopWithin && Math.hypot(goal.x - state.player.x, goal.y - state.player.y) <= stopWithin) break;
    if (!state.walkPath || !state.walkPath.length) break;
    update(state, DT, IDLE);
    if (chalkEvery && state.levelSteps - chalkedAt >= chalkEvery && state.chalks > 2) {
      dropChalk(state);
      chalkedAt = state.levelSteps;
    }
  }
  state.walkPath = null;
}

function walkToCell(state, cell, options) {
  walk(state, cell.x * 2 + 1, cell.y * 2 + 1, options);
}

/** Set `state` to the named scene, ready to draw exactly one frame. */
export function stageShot(name, state) {
  if (name === 'title') return; // a fresh game already sits on its title
  if (name === 'clear') {
    confirm(state); // light the lantern in grove I
    walkToCell(state, state.maze.key, { chalkEvery: 14 });
    walkToCell(state, state.maze.exit, {});
    return; // the gate opens and the clear card is up
  }
  if (name === 'deep') {
    startLevel(state, 3); // Thornlight Deep: three wisps, loops everywhere
    state.screen = SCREEN.PLAY;
    walkToCell(state, state.maze.key, { chalkEvery: 11 });
    const exit = cellCentre(state.maze.exit);
    walkToCell(state, state.maze.exit, { stopWithin: 9, chalkEvery: 13 });
    void exit;
    fireFlare(state); // fog burned off the map, wisps scattering
    for (let t = 0; t < 0.5; t += DT) update(state, DT, IDLE);
    return;
  }
  // cover: mid-run in Wisp Hollow, key in hand, gate in sight, map inked
  // along the whole route walked so far.
  startLevel(state, 1);
  state.screen = SCREEN.PLAY;
  walkToCell(state, state.maze.key, { chalkEvery: 12 });
  walkToCell(state, state.maze.exit, { stopWithin: 4.6, chalkEvery: 16 });
  for (let t = 0; t < 0.9; t += DT) update(state, DT, IDLE);
}
