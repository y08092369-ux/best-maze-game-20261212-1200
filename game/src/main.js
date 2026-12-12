// Boot and the frame loop: gather input, advance the rules, draw.
// ?seed=<n> replays a run; ?shot=<scene> stages a screenshot scene and
// draws one still frame (see shots.js).
import {
  SCREEN, confirm, dropChalk, fireFlare, newGame, restartRun, update, walkTo,
} from './game.js';
import { createInput } from './input.js';
import { VIEW, buttons, draw, toTile } from './render.js';
import { stageShot } from './shots.js';
import { toggleMute, wakeAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || ((Math.random() * 1e9) >>> 0);
const state = newGame(seed >>> 0);

const input = createInput(canvas, (x, y) => {
  wakeAudio();
  for (const button of buttons(state)) {
    if (x >= button.x && x <= button.x + button.w && y >= button.y && y <= button.y + button.h) {
      confirm(state);
      return;
    }
  }
  if (state.screen === SCREEN.PLAY && !state.paused
      && x >= VIEW.x && x <= VIEW.x + VIEW.w && y >= VIEW.y && y <= VIEW.y + VIEW.h) {
    const tile = toTile(state, x, y);
    walkTo(state, tile.x, tile.y);
  }
});

function handleActions() {
  for (const action of input.takeActions()) {
    wakeAudio();
    if (action === 'confirm') confirm(state);
    else if (action === 'pause' && state.screen === SCREEN.PLAY) state.paused = !state.paused;
    else if (action === 'mute') toggleMute();
    else if (action === 'restart') restartRun(state);
    else if (action === 'chalk') dropChalk(state);
    else if (action === 'flare') fireFlare(state);
  }
}

const shot = params.get('shot');
if (shot) {
  stageShot(shot, state);
  draw(ctx, state);
} else {
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    handleActions();
    update(state, dt, input.wish());
    draw(ctx, state);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

// A small handle for play-testing in the console; not used by the game.
window.__emberlight = { state, confirm, walkTo, dropChalk, fireFlare };
